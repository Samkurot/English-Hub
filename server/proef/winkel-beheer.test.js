'use strict';

// Het beheer van de docentenbibliotheek: materiaal, gratis en betaald, prijzen, bestellingen, terugbetalen, cijfers en rechten.

const { start, inZip, pdf, docx, pptx } = require('./winkel-omgeving');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let hub, ik, D, C, Instel, ids, red, support;
const versie = (id) => D.rij('SELECT versie_id AS v FROM bibliotheek WHERE id = ?', id).v, slug = (id) => D.rij('SELECT slug FROM winkel_aanbod WHERE les_id = ?', id).slug;
const zipVan = (id, soort = 'pakket') => `/download/${versie(id)}/${soort}.zip`, status = async (b, pad) => (await b.pak(pad)).status;
const bewaar = async (id, verander) => { const l = await ik.haal(`lespakketten/${id}`), b = { titel: l.titel, revisie: l.revisie, bestanden: l.bestanden.map((x) => x.id), pakket: l.pakket }; await verander(b, l); return ik.zet(`lespakketten/${id}`, b); };
const opId = async (nummer) => (await ik.haal(`winkel/bestellingen?zoek=${nummer}`)).rijen[0];

before(async () => {
  hub = await start(); ({ ik } = hub);
  D = require('../database'); C = require('../winkel/catalogus'); Instel = require('../winkel/instel');
  red = await hub.maakMedewerker('rowan', 'redacteur', [{ recht: 'redactie' }]); support = await hub.maakMedewerker('bobo', 'support', [{ recht: 'support' }]);
  ids = {}; for (const [k, titel, gratis] of [['een', 'Lesson One', true], ['twee', 'Lesson Two', true], ['drie', 'Lesson Three', true], ['vier', 'Lesson Four', false], ['vijf', 'Lesson Five', false]]) ids[k] = await hub.maakPakket(titel, { gratis });
});
after(() => hub.sluit());

test('Een pakket gaat pas online als alles klopt', async () => {
  const id = await hub.maakConcept('Half Finished'), keur = async (verander) => { const uit = await bewaar(id, verander); return uit.keur.fout.join(' '); };
  assert.equal(await keur(() => {}), '');
  const l = await ik.haal(`lespakketten/${id}`), rolVan = (rol) => l.bestanden.find((b) => l.pakket.rollen[b.id] === rol).id;
  assert.match(await keur((b) => { b.bestanden = b.bestanden.filter((x) => x !== rolVan('antwoorden')); }), /ontbreekt: antwoordmodel/);
  assert.equal(await keur((b) => { b.pakket.uitzondering = 'Bij deze les is er geen goed antwoord.'; }), '', 'met een uitleg mag het');
  assert.match(await keur((b) => { b.pakket.uitzondering = ''; b.bestanden.push(rolVan('antwoorden')); b.pakket.rollen[rolVan('antwoorden')] = 'antwoorden'; b.pakket.rechten.akkoord = false; }), /mag verspreiden/);
  assert.match(await keur((b) => { b.pakket.rechten.akkoord = true; b.pakket.nagekeken = { op: '', door: '' }; }), /nagekeken/);
  assert.match(await keur((b) => { b.pakket.nagekeken = { op: '2026-12-02', door: 'De test' }; b.pakket.fasen[0].min = 5; }), /samen 40 minuten, maar de les duurt 45/);
  await assert.rejects(ik.handel('les-publiceren', { les: id }), /Los eerst dit op/);
  await bewaar(id, (b) => { b.pakket.fasen[0].min = 10; });
  // Verborgen notities in een bestand voor leerlingen, en een antwoordmodel dat bij de leerling staat
  const dia = await hub.upload('dia-leerling.pptx', 'leerling', pptx('Slide', 'Het antwoord is B.')), fout = await hub.upload('answer-key.pdf', 'leerling', pdf('answers')), link = await hub.upload('blad.docx', 'leerling', docx('Tekst', { 'word/_rels/document.xml.rels': '<Relationships><Relationship Type="http://x/hyperlink" Target="htp:/kapot" TargetMode="External"/></Relationships>' }));
  const klacht = await keur((b) => { b.bestanden.push(dia.id, fout.id, link.id); Object.assign(b.pakket.rollen, { [dia.id]: 'dias-leerling', [fout.id]: 'extra-leerling', [link.id]: 'extra-leerling' }); });
  assert.match(klacht, /verborgen in: .*notities/); assert.match(klacht, /lijkt op een antwoordmodel/); assert.match(klacht, /kapotte link/);
  await assert.rejects(hub.upload('kapot.pdf', 'docent', Buffer.from('%PDF-1.4 en dan niets')), /niet open/);
  // Staat hetzelfde bestand gratis op de website? Dan kun je het niet verkopen.
  const pad = path.join(__dirname, '../../werkbladen/a1/a-an/01-regelkaart.pdf'), openbaar = await hub.upload('regelkaart.pdf', 'leerling', fs.readFileSync(pad));
  assert.match(await keur((b) => { b.bestanden = [...b.bestanden.filter((x) => ![dia.id, fout.id, link.id].includes(x)), openbaar.id]; b.pakket.rollen[openbaar.id] = 'extra-leerling'; }), /openbare map van de website \(werkbladen\/a1\/a-an\/01-regelkaart\.pdf\)/);
  // Is het pakket gratis, dan is dat geen probleem. Daarna betaald maken kan niet.
  await ik.handel('winkel-toegang', { les: id, gratis: true }); await ik.handel('les-publiceren', { les: id });
  await assert.rejects(ik.handel('winkel-toegang', { les: id, gratis: false }), /openbare map/);
  await ik.handel('les-archiveren', { les: id });
});

test('Een bestand vervangen maakt een nieuwe versie. Een koper houdt de versie die is gekocht', async () => {
  const b = hub.bezoeker(); await b.koop('los', slug(ids.vier), 'versie@voorbeeld.nl');
  const v1 = versie(ids.vier), l = await ik.haal(`lespakketten/${ids.vier}`), oud = l.bestanden.find((x) => x.soort === 'docx'), nieuw = await hub.upload('lesson-four-beter.docx', 'leerling', docx('Een betere versie'), oud.groep);
  assert.equal(nieuw.versie, 2);
  await bewaar(ids.vier, (x) => { x.bestanden = x.bestanden.map((y) => (y === oud.id ? nieuw.id : y)); x.pakket.rollen[nieuw.id] = 'werkblad-docx'; });
  assert.ok((await ik.haal(`lespakketten/${ids.vier}`)).keur.let_op.some((t) => /datum van de controle/.test(t)));
  assert.equal(versie(ids.vier), v1, 'bewaren verandert de website nog niet');
  const v = await ik.kijk('les-publiceren', { les: ids.vier }); assert.ok(v.gevolgen.some((g) => /1 koper houdt/.test(g)), v.gevolgen.join());
  await ik.handel('les-publiceren', { les: ids.vier });
  assert.notEqual(versie(ids.vier), v1);
  assert.equal(await status(b, `/download/${v1}/pakket.zip`), 200); assert.equal(await status(b, zipVan(ids.vier)), 403);
  assert.match((await b.pagina(`/lesmateriaal/${slug(ids.vier)}`)).tekst, /Je hebt versie 1 van dit pakket gekocht/);
  assert.equal(await status(hub.bezoeker(), `/download/${v1}/pakket.zip`), 404);
  // Proefzip, voorvertoning en een oude versie terugzetten
  const zip = await ik.vraag('GET', `/api/beheer/lespakketten/${ids.vier}/zip?wat=leerling`); assert.equal(zip.status, 200); assert.match(zip.koppen.get('content-disposition'), /_v3_concept\.zip/);
  const eigen = await ik.vraag('GET', `/voorvertoning/${ids.vier}`); assert.equal(eigen.status, 200); assert.match(eigen.tekst, /Voorvertoning van versie 3/);
  for (const mens of [hub.bezoeker(), support]) assert.equal((await mens.vraag('GET', `/voorvertoning/${ids.vier}`)).status, 404);
  await ik.handel('versie-herstellen', { les: ids.vier, versie: v1 });
  assert.equal((await ik.haal(`lespakketten/${ids.vier}`)).versies[0].nummer, 3);
  // Terugtrekken en archiveren laten een koper met rust. Intrekken niet.
  await ik.handel('les-terugtrekken', { les: ids.vier }); assert.equal(await status(b, `/download/${v1}/pakket.zip`), 200); assert.equal((await b.pagina(`/lesmateriaal/${slug(ids.vier)}`)).status, 404);
  await ik.handel('les-publiceren', { les: ids.vier });
  await ik.handel('winkel-intrekken', { les: ids.vier, tekst: 'We kijken de rechten van een foto na.' });
  const weg = await b.pagina(`/download/${v1}/pakket.zip`); assert.equal(weg.status, 410); assert.match(weg.tekst, /rechten van een foto/); assert.match(weg.tekst, /\/contact/);
  await assert.rejects(ik.handel('les-publiceren', { les: ids.vier }), /ingetrokken|niets veranderd/);
  await ik.handel('winkel-vrijgeven', { les: ids.vier }); assert.equal(await status(b, `/download/${v1}/pakket.zip`), 200);
  // Een kopie is een nieuw concept, en de rechten bevestig je opnieuw
  const { id } = await ik.maak(`lespakketten/${ids.vier}/kopie`), kopie = await ik.haal(`lespakketten/${id}`);
  assert.deepEqual([kopie.status, kopie.pakket.rechten.akkoord, kopie.aanbod.gratis], ['concept', false, false]);
});

test('Inplannen, filteren en het webadres', async () => {
  const id = await hub.maakConcept('Tomorrow Morning', { schoolsoorten: ['vwo'], leerjaren: [5], erk: ['C1'], vaardigheden: ['Literature'] }), { naarLokaal } = require('../tijd'), echt = Date.now;
  await ik.handel('les-publiceren', { les: id, wanneer: naarLokaal(Date.now() + 86400000, 'Europe/Amsterdam') });
  const namen = async (filter) => (await ik.haal(`lespakketten?${new URLSearchParams(filter)}`)).rijen.map((r) => r.titel);
  assert.deepEqual(await namen({ status: 'ingepland' }), ['Tomorrow Morning']); assert.deepEqual(await namen({ niveau: 'vwo' }), ['Tomorrow Morning']); assert.deepEqual(await namen({ vaardigheid: 'Literature', leerjaar: '5' }), ['Tomorrow Morning']);
  assert.ok((await namen({ toegang: 'gratis' })).every((t) => /One|Two|Three/.test(t))); assert.deepEqual(await namen({ compleet: 'nee', status: 'gepubliceerd' }), []);
  assert.equal(C.opId(id), null);
  Date.now = () => echt() + 2 * 86400000; try { require('../admin/bibliotheek').werkBij(); } finally { Date.now = echt; }
  assert.equal(D.rij('SELECT status FROM bibliotheek WHERE id = ?', id).status, 'gepubliceerd');
  const oud = slug(id), { slug: nieuw } = await ik.zet(`lespakketten/${id}/adres`, { slug: 'Goed Begin!' }); assert.equal(nieuw, 'goed-begin');
  const door = await hub.bezoeker().pak(`/lesmateriaal/${oud}`); assert.deepEqual([door.status, door.naar], [301, '/lesmateriaal/goed-begin']);
  assert.equal((await ik.probeer.PUT(`lespakketten/${id}/adres`, { slug: slug(ids.een) })).status, 400);
  await ik.handel('les-archiveren', { les: id });
});

test('H. Gratis en betaald wisselen: kaart, filter, zip en betaalpagina veranderen samen, en een koper houdt zijn les', async () => {
  const koper = hub.bezoeker(), b = hub.bezoeker(); await koper.koop('los', slug(ids.vijf), 'wissel@voorbeeld.nl');
  const kijk = async () => ({ zip: await status(b, zipVan(ids.vijf)), koper: await status(koper, zipVan(ids.vijf)), gratisfilter: (await b.pagina('/lesmateriaal?toegang=gratis')).tekst.includes('Lesson Five'), home: (await b.pagina('/gratis')).tekst.includes('Lesson Five'), kopen: (await b.pagina(`/lesmateriaal/${slug(ids.vijf)}`)).tekst.includes('Koop dit lespakket'), bestel: (await b.bestel('los', slug(ids.vijf), 'nieuw@voorbeeld.nl')).uit.code ?? 'kan' });
  assert.deepEqual(await kijk(), { zip: 403, koper: 200, gratisfilter: false, home: false, kopen: true, bestel: 'kan' });
  const v = await ik.kijk('winkel-toegang', { les: ids.vijf, gratis: true }); assert.match(v.gevolgen.join(' '), /Homepage.*In de lijst en op de lespagina.*Zip.*Betaalpagina.*1 koper houdt.*Er zijn dan 4 gratis lessen\. Je wilde er 3/);
  await ik.handel('winkel-toegang', { les: ids.vijf, gratis: true });
  assert.deepEqual(await kijk(), { zip: 200, koper: 200, gratisfilter: true, home: true, kopen: false, bestel: 'gratis' });
  await ik.handel('winkel-toegang', { les: ids.vijf, gratis: false });
  assert.deepEqual(await kijk(), { zip: 403, koper: 200, gratisfilter: false, home: false, kopen: true, bestel: 'kan' });
  // De drie gratis lessen wisselen, het aantal, en terug met de geschiedenis
  assert.equal((await ik.kijk('winkel-gratis', { lessen: [ids.een, ids.twee], aantal: 3 })).kan, false);
  await ik.handel('winkel-gratis', { lessen: [ids.vier, ids.een], aantal: 2 });
  let nu = await ik.haal('winkel/aanbod'); assert.deepEqual([nu.gratis.map((x) => x.id), nu.aantal], [[ids.vier, ids.een], 2]);
  assert.equal(await status(b, zipVan(ids.twee)), 403);
  const { herstel } = nu.wijzigingen[0]; assert.equal(nu.wijzigingen[0].wie, 'eigenaar Proef'); await ik.handel(herstel.soort, herstel.gegevens);
  nu = await ik.haal('winkel/aanbod'); assert.deepEqual([nu.gratis.map((x) => x.id), nu.aantal], [[ids.een, ids.twee, ids.drie], 3]); assert.equal(await status(b, zipVan(ids.vier)), 403);
});

test('Een nieuwe prijs geldt alleen voor nieuwe bestellingen, vanaf de dag die je kiest', async () => {
  const oud = hub.bezoeker(); await oud.koop('maand', null, 'trouw@voorbeeld.nl');
  const bedragen = () => D.rijen('SELECT nummer, bedrag FROM winkel_bestellingen ORDER BY nummer'), voor = bedragen(), a = D.rij('SELECT * FROM winkel_abonnementen'), { vandaag, plusDagen } = require('../admin/basis');
  await ik.handel('winkel-prijs', { soort: 'los', bedrag: '4,50' }); await ik.handel('winkel-prijs', { soort: 'maand', bedrag: '12,95', vanaf: plusDagen(vandaag(), 20) });
  await ik.handel('winkel-toegang', { les: ids.vijf, gratis: false, prijs: '6,25' });
  assert.deepEqual(bedragen(), voor);
  const p = await hub.bezoeker().pagina(`/lesmateriaal/${slug(ids.vier)}`), q = await hub.bezoeker().pagina(`/lesmateriaal/${slug(ids.vijf)}`);
  assert.match(p.tekst, /Koop dit lespakket voor €\u00a04,50/); assert.match(q.tekst, /Koop dit lespakket voor €\u00a06,25/); assert.match(p.tekst, /€\u00a09,95 per maand/);
  await ik.maak('winkel/test/klok', { dagen: 32 });
  assert.match((await hub.bezoeker().pagina('/prijzen')).tekst, /€\u00a012,95/);
  const [laatste] = D.rijen('SELECT * FROM winkel_betalingen WHERE abonnement_id = ? ORDER BY van DESC', a.id); assert.equal(laatste.bedrag, 995, 'een lopend abonnement houdt zijn prijs');
  const { prijslijst } = await ik.haal('winkel/aanbod'); assert.deepEqual(prijslijst.filter((x) => x.soort === 'maand').map((x) => [x.bedrag, x.stand]), [[1295, 'nu'], [995, 'eerder']]);
  await assert.rejects(ik.handel('winkel-prijs', { soort: 'los', bedrag: '0,10' }), /dit bedrag kan niet/);
  await ik.handel('winkel-prijs', { soort: 'maand', bedrag: 995 }); await ik.handel('winkel-prijs', { soort: 'los', bedrag: 395 }); await ik.handel('winkel-toegang', { les: ids.vijf, gratis: false, prijs: '' });
});

test('Bestellingen, een nieuwe link, terugbetalen, een terugboeking en een herroeping', async () => {
  const mail = 'service@voorbeeld.nl', b = hub.bezoeker(), { id } = await b.koop('los', slug(ids.vijf), mail), { nummer } = D.rij('SELECT nummer FROM winkel_bestellingen WHERE id = ?', id);
  assert.equal((await opId(nummer)).id, id); assert.equal((await ik.haal(`winkel/bestellingen?zoek=${encodeURIComponent('service@')}`)).totaal, 1);
  await ik.handel('winkel-link', { bestelling: id }); const code = await hub.codeUit(mail); assert.ok(code);
  const scherm = JSON.stringify(await ik.haal(`winkel/bestellingen/${id}`)); assert.ok(!scherm.includes(code) && !scherm.includes('/open#'), 'de geheime link staat niet in het beheer'); assert.ok(scherm.includes('Toegangslink'));
  assert.ok(!JSON.stringify(D.rijen('SELECT * FROM beheerlogboek')).includes(code) && !JSON.stringify(D.rijen('SELECT * FROM beheerlogboek')).includes(mail));
  // Een deel terug: toegang blijft. Alles terug: toegang stopt, en andere aankopen blijven werken.
  await b.koop('los', slug(ids.vier), mail); const { betalingen: [p] } = await ik.haal(`winkel/bestellingen/${id}`);
  await ik.handel('winkel-terugbetalen', { betaling: p.ref, bedrag: '1,00' }); assert.equal(await status(b, zipVan(ids.vijf)), 200);
  assert.equal((await ik.kijk('winkel-terugbetalen', { betaling: p.ref, bedrag: '3,00' })).kan, false);
  await ik.handel('winkel-terugbetalen', { betaling: p.ref }); assert.equal(await status(b, zipVan(ids.vijf)), 403); assert.equal(await status(b, zipVan(ids.vier)), 200);
  assert.deepEqual((await opId(nummer)).stand[0], 'Terugbetaald');
  assert.equal((await hub.post(mail)).filter((x) => x.soort === 'terugbetaald').length, 2);
  // Terugboeking via de bank
  const c = hub.bezoeker(), k = await c.koop('los', slug(ids.vijf), 'bank@voorbeeld.nl'); await ik.maak('winkel/test/betaling', { ref: k.ref, keuze: 'terugboeking' });
  assert.equal(await status(c, zipVan(ids.vijf)), 403); assert.ok((await ik.haal('winkel')).signalen.some((s) => s.soort === 'Terugboeking'));
  // Herroepen van een abonnement: geld terug en meteen gestopt
  const d = hub.bezoeker(), m = await d.koop('maand', null, 'spijt@voorbeeld.nl'), n = D.rij('SELECT nummer FROM winkel_bestellingen WHERE id = ?', m.id).nummer;
  await d.doe('POST', '/api/winkel/herroep', { naam: 'Robin', nummer: n, email: 'spijt@voorbeeld.nl' }); const [h] = (await ik.haal(`winkel/bestellingen/${m.id}`)).herroepingen;
  assert.ok((await ik.haal('overzicht/tegels').catch(() => ik.haal('winkel').then((w) => w.signalen))).length > 0);
  await ik.handel('winkel-herroeping', { herroeping: h.id, keuze: 'ja', tekst: 'We hebben de koop ongedaan gemaakt.' });
  assert.equal(await status(d, zipVan(ids.vijf)), 403); assert.equal(D.rij('SELECT status FROM winkel_abonnementen WHERE bestelling_id = ?', m.id).status, 'gestopt');
  assert.ok((await hub.post('spijt@voorbeeld.nl')).some((x) => x.tekst.includes('We hebben de koop ongedaan gemaakt.')));
  // Cijfers: elke betaling één keer
  const { totaal, lessen, proef } = await ik.haal(`winkel/cijfers?van=2026-01-01&tot=2027-12-31`);
  assert.equal(proef, true); assert.equal(totaal.losSom, D.rij("SELECT SUM(p.bedrag) AS s FROM winkel_betalingen p JOIN winkel_bestellingen b ON b.id = p.bestelling_id WHERE b.soort = 'los' AND p.status = 'betaald'").s);
  assert.equal(totaal.terugSom, 395 + 995); assert.equal(totaal.bankSom, 395); assert.equal(totaal.over, totaal.losSom + totaal.maandSom - totaal.terugSom - totaal.bankSom); assert.ok(lessen.length);
});

test('Een storing bij de mail raakt de koop niet, en de mail gaat later alsnog', async () => {
  await ik.maak('winkel/test/storing', { aan: true });
  const b = hub.bezoeker(), { id } = await b.koop('los', slug(ids.vier), 'storing@voorbeeld.nl'); await require('../winkel/post').verstuur();
  assert.equal(await status(b, zipVan(ids.vier)), 200);
  const [p] = (await ik.haal(`winkel/bestellingen/${id}`)).post; assert.deepEqual([p.status, p.naam], ['mislukt', 'Bevestiging van de koop']);
  assert.equal((await ik.maak(`winkel/post/${p.id}`)).gelukt, false);
  await ik.maak('winkel/test/storing', { aan: false }); assert.equal((await hub.post('storing@voorbeeld.nl')).length, 1);
});

test('Homepage, vragen en goedkeuren', async () => {
  let w = await ik.haal('winkel/instellingen');
  await ik.zet('winkel/instellingen/vragen', { revisie: w.revisie, vragen: [{ vraag: 'Werkt dit op een tablet?', antwoord: 'Ja <b>echt</b>.' }] });
  assert.match((await hub.bezoeker().pagina('/vragen')).tekst, /Werkt dit op een tablet\?[\s\S]*Ja &lt;b&gt;echt&lt;\/b&gt;\./);
  assert.equal((await ik.probeer.PUT('winkel/instellingen/vragen', { revisie: w.revisie, vragen: [] })).status, 409);
  await assert.rejects(ik.handel('winkel-keuren', { wat: 'privacy' }), /CONCEPT/);
  w = await ik.haal('winkel/instellingen'); const tekst = 'We bewaren je e-mailadres en je bestelling. Die gebruiken we alleen om je materiaal te geven. '.repeat(3);
  await ik.zet('winkel/instellingen/winkelteksten', { revisie: w.revisie, over: w.over, gebruik: w.gebruik, voorwaarden: w.voorwaarden, privacy: tekst }); await ik.handel('winkel-keuren', { wat: 'privacy' });
  w = await ik.haal('winkel/instellingen'); assert.ok(w.goedgekeurd.privacy); await ik.zet('winkel/instellingen/winkelteksten', { revisie: w.revisie, over: w.over, gebruik: w.gebruik, voorwaarden: w.voorwaarden, privacy: `${tekst} Nieuw.` });
  assert.equal((await ik.haal('winkel/instellingen')).goedgekeurd.privacy, null, 'een andere tekst keur je opnieuw goed');
  await ik.handel('winkel-pauze', { aan: true }); const b = hub.bezoeker(); assert.equal((await b.bestel('los', slug(ids.vier), 'pauze@voorbeeld.nl')).uit.code, 'dicht'); assert.equal(await status(b, zipVan(ids.een)), 200);
  await ik.handel('winkel-pauze', { aan: false });
});

test('Bestaand materiaal wordt een concept dat je niet kunt verkopen, en wie geen recht heeft ziet niets', async () => {
  const { rijen, totaal } = await ik.haal('lespakketten-bestaand?soort=Grammatica'); assert.ok(totaal > 250); assert.ok(rijen[0].bestanden === 2 && rijen[0].mist.includes('antwoordmodel'));
  const { id } = await ik.maak('lespakketten-bestaand', { sleutel: rijen[0].sleutel }), l = await ik.haal(`lespakketten/${id}`);
  assert.equal(l.status, 'concept'); assert.ok(l.keur.fout.some((f) => /openbare map/.test(f))); assert.ok(l.keur.fout.some((f) => /mag verspreiden/.test(f)));
  assert.equal((await ik.maak('lespakketten-bestaand', { sleutel: rijen[0].sleutel })).id, id, 'geen tweede kopie');
  for (const pad of ['winkel', 'winkel/aanbod', 'winkel/bestellingen', 'winkel/abonnementen', 'winkel/cijfers', 'winkel/instellingen', 'winkel/weergave', 'winkel/test']) for (const mens of [red, support]) assert.equal((await mens.probeer.GET(pad)).status, 404, pad);
  for (const soort of ['winkel-prijs', 'winkel-gratis', 'winkel-terugbetalen', 'winkel-weergave']) assert.equal((await red.probeer.POST(`handeling/${soort}/kijk`, { gegevens: {} })).status, 404, soort);
  assert.equal((await red.haal('lespakketten')).totaal, 0, 'een redacteur ziet alleen eigen lessen'); assert.equal((await support.probeer.GET('lespakketten')).status, 404);
  assert.equal((await red.probeer.GET(`lespakketten/${id}`)).status, 404);
  const gast = hub.bezoeker(); assert.equal((await gast.vraag('GET', '/api/beheer/winkel')).status, 401);
});

test('Gratis materiaal controleren: de telling, een filter en een csv. Wie geen recht heeft, ziet niets', async () => {
  const o = await ik.haal('inhoud'); assert.equal(o.telling.klaar, o.telling.materiaal); assert.equal(o.telling.onvolledig, 0); assert.deepEqual(Object.keys(o.soorten), ['bestand', 'dubbel', 'antwoord', 'tijd', 'som', 'pagina', 'openbaar', 'vakdocent', 'bron', 'concept']);
  for (const soort of ['bestand', 'dubbel', 'antwoord', 'tijd', 'som', 'pagina', 'openbaar']) assert.equal(o.soorten[soort].aantal, 0, soort);
  const concept = await ik.haal('inhoud?soort=concept'); assert.equal(concept.totaal, o.soorten.concept.aantal); assert.ok(concept.punten.every((p) => p.soort === 'concept'));
  const csv = await ik.vraag('GET', '/api/beheer/inhoud/csv?soort=concept'); assert.equal(csv.status, 200); assert.match(csv.koppen.get('content-type'), /text\/csv/);
  assert.ok([401, 403, 404].includes((await hub.bezoeker().pak('/api/beheer/inhoud')).status)); assert.ok([401, 403, 404].includes((await hub.bezoeker().pak('/api/beheer/inhoud/csv')).status));
});

test('De voorvertoning laat een les zien als bezoeker en als koper. Er wordt niets gekocht en niemand anders ziet hem', async () => {
  const id = await hub.maakConcept('Two Views', { erk: ['B1'] }), telt = () => D.rij('SELECT COUNT(*) AS a FROM winkel_bestellingen').a, voor = telt(), kijk = async (wie_, extra) => { const a = await fetch(`${hub.adres}/voorvertoning/${id}${extra}`, { redirect: 'manual', headers: { cookie: [...wie_.koekjes].map(([n, w]) => `${n}=${w}`).join('; ') } }); return [a.status, await a.text()]; };
  const [s1, bezoeker] = await kijk(ik, ''), [s2, koper] = await kijk(ik, '?als=koper'); assert.deepEqual([s1, s2], [200, 200]);
  assert.match(bezoeker, /nog niets heeft gekocht/); assert.match(bezoeker, /Bekijk als koper/); assert.doesNotMatch(bezoeker, /Je hebt toegang|Kan dit downloaden/);
  assert.match(koper, /die deze les heeft gekocht/); assert.match(koper, /Je hebt toegang/); assert.match(koper, /Kan dit downloaden/); assert.match(koper, /<aside[^>]* inert/);
  for (const wie_ of [hub.bezoeker()]) for (const extra of ['', '?als=koper']) assert.equal((await kijk(wie_, extra))[0], 404); assert.equal(telt(), voor);
});
