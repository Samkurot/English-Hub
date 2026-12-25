'use strict';

// Tests voor het Admin Dashboard: overzicht, zoeken, exports, support, website, privacy, systeem, rapporten en foutafhandeling (deel I).

const { start, nummer } = require('./admin-omgeving');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

let hub, D, ik, geld, sam, privacy, a, b, docent, collega, noor, klas, contractB, ticket, vandaag, plusDagen;

before(async () => {
  hub = await start();
  D = require('../database');
  ({ vandaag, plusDagen } = require('../admin/basis'));
  ik = await hub.maakEigenaar('eigenaar');
  geld = await hub.maakMedewerker('fenna', 'financieel', [{ recht: 'financien' }]);
  sam = await hub.maakMedewerker('sam', 'support', [{ recht: 'support' }]);
  for (const naam of ['School A (verzonnen)', 'School B (verzonnen)']) { const { id } = await ik.maak('scholen', { naam, plaats: 'Oefenstad', soort: 'vmbo', tochNieuw: true }); if (a) b = id; else a = id; }
  privacy = await hub.maakMedewerker('priva', 'beheerder', [{ recht: 'logboek', school: a }]);
  // School A: een pilot die over 5 dagen afloopt. School B: een contract dat over 50 dagen afloopt, met een factuur die te laat is.
  const { id: pilot } = await ik.maak('pilots', { school: a, pakket: 'professional', plaatsen: 3, start: vandaag(), eind: plusDagen(vandaag(), 5), groep: '2K' });
  await ik.handel('contract-activeren', { contract: pilot });
  const offerte = (await ik.maak('offertes', { school: b, pakket: 'premium', gevraagd: 100, start: vandaag(), eind: plusDagen(vandaag(), 50) })).id;
  await ik.maak(`offertes/${offerte}/status`, { status: 'verstuurd', revisie: 1 });
  await ik.maak(`offertes/${offerte}/status`, { status: 'akkoord', door: 'Kim Proef', revisie: 2 });
  contractB = (await ik.maak(`offertes/${offerte}/contract`)).id;
  await ik.handel('contract-activeren', { contract: contractB });
  await ik.maak('facturen', { contract: contractB, nummer: 'F-1', bedrag: '1.795,00', datum: plusDagen(vandaag(), -40), verval: plusDagen(vandaag(), -10) });
  docent = await hub.maakMens('docenta', 'docent', a);
  collega = await hub.maakMens('docentb', 'docent', b);
  klas = (await ik.maak('klassen', { school: a, naam: '2K', schooljaar: '2026-2027', docent: docent.id })).id;
  noor = await hub.maakMens('noor', 'leerling', a);
  require('../klassen').zetLid(klas, noor.id, 'lid');
});
after(() => hub.sluit());

const tegel = async (sleutel, mens = ik, school = '') => (await mens.haal(`overzicht${school && `?school=${school}`}`)).tegels.find((t) => t.sleutel === sleutel);

test('I1. elk getal op het overzicht opent precies die lijst', async () => {
  const PAD = { aanvragen: 'aanvragen', meldingen: 'tickets', contracten: 'contracten', facturen: 'facturen', bibliotheek: 'bibliotheek', limieten: 'limieten', taken: 'taken', privacy: 'privacy' };
  const { tegels, lijst } = await ik.haal('overzicht');
  for (const t of tegels.filter((x) => PAD[x.naar.pagina])) assert.equal((await ik.haal(`${PAD[t.naar.pagina]}?${new URLSearchParams(t.naar.filter)}`)).totaal, t.aantal, t.naam);
  const n = Object.fromEntries(tegels.map((t) => [t.sleutel, t.aantal]));
  assert.deepEqual([n.eind7, n.eind30, n.eind60, n.telaat, n.plaatsen], [1, 1, 2, 1, 1]);
  // Nul, onbekend en niet gekoppeld zijn drie verschillende dingen
  assert.equal(tegels.find((t) => t.sleutel === 'aanvragen').aantal, 0);
  assert.deepEqual([tegels.find((t) => t.sleutel === 'downloads').aantal, tegels.find((t) => t.sleutel === 'downloads').stand], [null, 'onbekend']);
  assert.ok((await ik.haal('systeem')).koppelingen.some((k) => k.stand === 'niet gekoppeld'));
  // Per school, en per persoon
  assert.equal((await tegel('eind60', ik, b)).aantal, 1);
  assert.equal(await tegel('support', geld), undefined);
  // Uitstellen en afhandelen. De factuur zelf verandert daar niet door.
  const actie = lijst.acties.find((x) => x.soort === 'Betaling');
  assert.equal(actie.telaat, true);
  assert.ok(actie.school && actie.reden && actie.datum && actie.actie && actie.naar.id);
  await ik.maak('overzicht/actie', { sleutel: actie.sleutel, keuze: 'later', tot: plusDagen(vandaag(), 3) });
  let nu = (await ik.haal('overzicht')).lijst;
  assert.ok(!nu.acties.some((x) => x.sleutel === actie.sleutel) && nu.aantallen.later === 1);
  await ik.maak('overzicht/actie', { sleutel: actie.sleutel, keuze: 'open' });
  await ik.maak('overzicht/actie', { sleutel: actie.sleutel, keuze: 'klaar' });
  nu = (await ik.haal('overzicht?toon=klaar')).lijst;
  assert.equal(nu.acties[0].sleutel, actie.sleutel);
  assert.equal((await tegel('telaat')).aantal, 1);
  assert.equal((await ik.probeer.POST('overzicht/actie', { sleutel: 'factuur:verzonnen:x', keuze: 'klaar' })).status, 404);
  assert.equal((await sam.probeer.POST('overzicht/actie', { sleutel: actie.sleutel, keuze: 'klaar' })).status, 404);
});

test('I1b. een schoolbeheerder heeft een eigen actielijst', async () => {
  const kim = await hub.maakSchoolbeheerder('kim', b), eind = async (mens) => (await mens.haal('overzicht')).lijst.acties.find((x) => x.sleutel.startsWith('contract-eind:') && x.reden.includes('C-'));
  const bijKim = await eind(kim), bijMij = await eind(ik);
  assert.match(bijKim.actie, /Overleg met English Hub/);   // vastleggen mag een school niet zelf
  assert.match(bijMij.actie, /Leg een verlenging vast/);
  assert.equal(bijKim.sleutel, bijMij.sleutel);
  await kim.maak('overzicht/actie', { sleutel: bijKim.sleutel, keuze: 'klaar' });
  assert.equal(await eind(kim), undefined);
  assert.equal((await eind(ik)).sleutel, bijMij.sleutel);   // bij de eigenaar blijft hij staan
  assert.equal((await kim.haal('gebruikers?alles=1')).rijen.length <= 25, true);
});

test('I2. zoeken op naam, nummer en gebruikers-ID, alleen wat je mag zien', async () => {
  const namen = async (mens, zoek) => (await mens.haal(`zoeken?zoek=${encodeURIComponent(zoek)}`)).groepen.map((g) => g.naam);
  assert.deepEqual(await namen(ik, 'School A'), ['Scholen', 'Contracten en pilots']);
  assert.ok((await namen(ik, noor.id)).includes('Gebruikers'));
  assert.ok((await namen(ik, 'F-1')).includes('Facturen'));
  assert.deepEqual(await namen(sam, 'School'), []);
  assert.deepEqual(await namen(geld, noor.id), []);
  assert.deepEqual(await namen(ik, '%'), []);
  assert.deepEqual(await namen(ik, '%%'), []);   // een procentteken is gewone tekst, geen "alles"
});

test('I3. een export: dezelfde selectie, geen formules, kort geldig, en je recht telt opnieuw', async () => {
  await ik.maak('scholen', { naam: '=HYPERLINK("http://kwaad.example";"klik")', plaats: '+31', soort: 'vmbo' });
  const csv = async (mens, soort, filter) => { const { download } = await mens.handel('export-maken', { soort, filter }); return { id: download, ...(await mens.probeer.GET(`download/${download}`)) }; };
  const s = await csv(ik, 'scholen', { zoek: 'HYPERLINK' });
  assert.match(s.koppen.get('content-type'), /text\/csv/);
  const regels = s.tekst.replace(/^\uFEFF/, '').trim().split(/\r?\n/).filter((r) => !r.startsWith('sep='));
  assert.equal(regels.length, 2);
  assert.ok(!/(^|;)"?[=+\-@]/m.test(regels[1]), regels[1]);
  // Alleen voor wie hem maakte
  assert.equal((await geld.probeer.GET(`download/${s.id}`)).status, 404);
  const f = await csv(geld, 'facturen', { stand: 'telaat' });
  assert.ok(f.tekst.includes('F-1') && f.tekst.includes('1795,00'));
  assert.equal((await geld.probeer.POST('handeling/export-maken/kijk', { gegevens: { soort: 'gebruikers', filter: {} } })).status, 404);
  // Recht weg: ook een klaarstaande download is weg
  const { download } = await geld.handel('export-maken', { soort: 'betalingen', filter: {} }).catch(() => ({})), open = download ?? f.id;
  D.doe("DELETE FROM medewerker_rechten WHERE gebruiker_id = ?", geld.id);
  assert.equal((await geld.probeer.GET(`download/${open}`)).status, 404);
  require('../admin/rechten').zetRechten(geld.id, [{ recht: 'financien', school: '*', vestiging: '*' }]);
  assert.equal((await geld.probeer.GET(`download/${open}`)).status, 200);
  D.doe('UPDATE downloads SET verloopt = 1 WHERE id = ?', open);
  assert.equal((await geld.probeer.GET(`download/${open}`)).status, 400);
  // Persoonsgegevens vragen om een reden
  assert.equal((await ik.kijk('export-maken', { soort: 'gebruikers', filter: {} })).reden, true);
});

test('I4. support: vraag, interne notitie, antwoord, en gevoelige gegevens zijn afgeschermd', async () => {
  const vraag = await docent.doe('POST', '/api/vragen', { categorie: 'toegang', onderwerp: 'Noor cannot log in', tekst: 'Her password is: Geheim123 and her code is ABCDE-23456. Mail robin@school.example or call 06 12345678.' });
  ticket = vraag.id;
  assert.equal((await tegel('support')).aantal, 1);
  const t = await ik.haal(`tickets/${ticket}`);
  assert.doesNotMatch(JSON.stringify(t.berichten), /Geheim123|ABCDE-23456|robin@school|12345678/);
  // Sam ziet de vraag pas als die is toegewezen
  assert.equal((await sam.haal('tickets')).totaal, 0);
  assert.equal((await sam.probeer.GET(`tickets/${ticket}`)).status, 404);
  await ik.zet(`tickets/${ticket}`, { categorie: 'toegang', prioriteit: 'hoog', status: 'bezig', behandelaar: sam.id, vervolg: plusDagen(vandaag(), 1), revisie: t.revisie });
  assert.equal((await sam.haal('tickets')).totaal, 1);
  await sam.maak(`tickets/${ticket}/bericht`, { tekst: 'INTERN: eerst de plaats bekijken', intern: true });
  assert.equal((await tegel('support')).aantal, 1);   // een notitie is geen antwoord
  await sam.maak(`tickets/${ticket}/bericht`, { tekst: 'Noor has a seat now. Please try again.', intern: false });
  assert.equal((await tegel('support')).aantal, 0);
  const mijn = await docent.vraag('GET', '/api/vragen');
  assert.ok(mijn.tekst.includes('has a seat now') && !mijn.tekst.includes('INTERN'));
  assert.equal((await collega.doe('GET', '/api/vragen')).vragen.length, 0);
  assert.equal((await collega.vraag('POST', `/api/vragen/${ticket}`, { tekst: 'Hi' })).status, 404);
  assert.equal((await noor.vraag('GET', '/api/vragen')).status, 404);
  // Een supportmedewerker verandert geen prijzen of rollen
  for (const [m, pad] of [['POST', 'prijzen'], ['POST', 'gebruikers'], ['GET', 'gebruikers'], ['GET', 'medewerkers']]) assert.equal((await sam.probeer[m](pad)).status, 404, pad);
  assert.equal((await sam.probeer.POST('handeling/rol-wijzigen/kijk', { gegevens: { gebruiker: docent.id, rol: 'leerling' } })).status, 404);
  // Twee mensen tegelijk: de tweede krijgt een duidelijke melding
  assert.equal((await ik.probeer.PUT(`tickets/${ticket}`, { categorie: 'les', prioriteit: 'laag', status: 'bezig', revisie: t.revisie })).status, 409);
});

test('I5. mededelingen: juiste doelgroep, en nooit reclame bij leerlingen', async () => {
  const m = { titel: 'Onderhoud', tekst: 'Vrijdag om 18.00 uur is de server tien minuten weg.', soort: 'service', taal: 'nl', voor: 'iedereen', school: a, start: vandaag(), eind: plusDagen(vandaag(), 2) };
  assert.equal((await ik.probeer.POST('mededelingen', { ...m, soort: 'aanbod' })).status, 400);
  assert.equal((await ik.probeer.POST('mededelingen', { ...m, eind: plusDagen(vandaag(), -2) })).status, 400);
  const { id } = await ik.maak('mededelingen', m);
  assert.equal((await noor.doe('GET', '/api/mededelingen')).mededelingen.length, 0);   // een concept ziet niemand
  const kijk = await ik.kijk('mededeling-plaatsen', { mededeling: id });
  assert.deepEqual(kijk.aantallen, [['Ontvangers', 2], ['Scholen', 1]]);
  await ik.handel('mededeling-plaatsen', { mededeling: id });
  for (const [mens, n] of [[noor, 1], [docent, 1], [collega, 0]]) assert.equal((await mens.doe('GET', '/api/mededelingen')).mededelingen.length, n);
  const aanbod = (await ik.maak('mededelingen', { ...m, titel: 'Premium proberen', soort: 'aanbod', voor: 'docenten', school: null, pakket: 'premium' })).id;
  await ik.handel('mededeling-plaatsen', { mededeling: aanbod });
  assert.equal((await collega.doe('GET', '/api/mededelingen')).mededelingen.length, 1);   // school B heeft Premium
  assert.equal((await docent.doe('GET', '/api/mededelingen')).mededelingen.length, 1);
  await ik.handel('mededeling-stoppen', { mededeling: id });
  assert.equal((await noor.doe('GET', '/api/mededelingen')).mededelingen.length, 0);
  // Een taal die bij Instellingen uit staat, kun je niet kiezen
  const { algemeen } = await ik.haal('instellingen');
  await ik.zet('instellingen/algemeen', { ...algemeen, talen: ['nl'] });
  assert.equal((await ik.probeer.POST('mededelingen', { ...m, taal: 'en' })).status, 400);
  await ik.zet('instellingen/algemeen', { ...algemeen, revisie: algemeen.revisie + 1 });
});

test('I6. website: concept, publiceren en terugzetten; bedragen komen uit de prijslijst', async () => {
  const bezoeker = hub.maakBrowser(), eerst = await bezoeker.doe('GET', '/api/website');
  const { id } = await ik.zet('website/home', { ...eerst.home, kop: 'Een nieuwe kop' });
  assert.equal((await bezoeker.doe('GET', '/api/website')).home.kop, eerst.home.kop);
  await ik.handel('website-publiceren', { versie: id });
  assert.equal((await bezoeker.doe('GET', '/api/website')).home.kop, 'Een nieuwe kop');
  await ik.zet('website/home', { ...eerst.home });
  const terug = (await ik.haal('website')).onderdelen.find((o) => o.sleutel === 'home').versies.find((v) => v.status === 'concept');
  await ik.handel('website-publiceren', { versie: terug.id });
  assert.equal((await bezoeker.doe('GET', '/api/website')).home.kop, eerst.home.kop);
  await ik.handel('website-publiceren', { versie: id });   // een oudere versie terugzetten
  assert.equal((await bezoeker.doe('GET', '/api/website')).home.kop, 'Een nieuwe kop');
  assert.equal((await ik.probeer.PUT('website/onderhoud', { aan: true, nl: '', en: '' })).status, 400);
  assert.equal((await ik.probeer.PUT('website/__proto__', {})).status, 404);
  const prijzen = await bezoeker.doe('GET', '/api/prijzen');
  assert.deepEqual(prijzen.pakketten.map((p) => p.prijs), [795, 1295, 1795]);
});

test('I7. instellingen: foute invoer, twee beheerders tegelijk, en geen geheimen', async () => {
  const i = await ik.haal('instellingen');
  assert.equal((await ik.probeer.PUT('instellingen/algemeen', { ...i.algemeen, tijdzone: 'Mars/Noord' })).status, 400);
  assert.equal((await ik.probeer.PUT('instellingen/schooljaren', { jaren: [{ naam: '2026-2027', start: '2026-08-01', eind: '2027-07-31' }, { naam: '2027-2028', start: '2027-07-01', eind: '2028-07-31' }], revisie: 0 })).status, 400);
  await ik.zet('instellingen/algemeen', { ...i.algemeen, contactmail: 'info@englishhub.example', plaatsenGrens: 5 });
  assert.equal((await ik.probeer.PUT('instellingen/algemeen', { ...i.algemeen })).status, 409);
  assert.equal((await ik.haal('instellingen')).algemeen.plaatsenGrens, 5);
  assert.equal((await geld.probeer.GET('instellingen')).status, 404);
  const alles = JSON.stringify([await ik.haal('instellingen'), await ik.haal('systeem'), await ik.haal('start'), await ik.haal('logboek')]);
  for (const geheim of [process.env.ENGLISH_HUB_GEHEIM, 'goed wachtwoord 1', D.rij('SELECT secret FROM twoFactor WHERE userId = ?', ik.id).secret, D.rij('SELECT password FROM account WHERE userId = ?', ik.id).password]) assert.ok(!alles.includes(geheim));
});

test('I8. privacy: export en inzage alleen met een doel, kort, en concepten blijven privé', async () => {
  // Noor heeft een concept van een brief
  const { pogingId } = await noor.doe('POST', '/api/oefenen', { module: 'writing', opdracht: 'A2-I-01', kader: true, controle: true });
  await noor.doe('PUT', `/api/werk/${pogingId}`, { revisie: 0, opslagId: crypto.randomUUID(), werk: { tekst: 'MIJN GEHEIME CONCEPT', onderwerp: '', plan: {}, stap: 'write' } });
  // Zonder verzoek geen export
  assert.equal((await privacy.kijk('gegevens-exporteren', { gebruiker: noor.id })).kan, false);
  await privacy.maak('privacy', { school: a, soort: 'export', gebruiker: noor.id, toelichting: 'Verzoek van de ouders, via de school' });
  assert.equal((await privacy.probeer.POST('privacy', { school: b, soort: 'export' })).status, 404);
  const kijk = await privacy.kijk('gegevens-exporteren', { gebruiker: noor.id });
  assert.deepEqual([kijk.kan, kijk.opnieuw], [true, true]);
  assert.equal((await privacy.probeer.POST('handeling/gegevens-exporteren', { gegevens: { gebruiker: noor.id }, merk: kijk.merk, reden: 'Verzoek', code: '123456' })).status, 400);
  const { download } = await privacy.handel('gegevens-exporteren', { gebruiker: noor.id });
  assert.ok((await privacy.probeer.GET(`download/${download}`)).tekst.includes(noor.id));
  assert.equal((await ik.probeer.GET(`download/${download}`)).status, 404);
  // Bij uitzondering meekijken: alleen met toestemming van de school, en alleen ingeleverd werk
  D.doe('UPDATE tickets SET over_id = ? WHERE id = ?', noor.id, ticket);
  assert.equal((await ik.kijk('inzage-starten', { ticket, minuten: 10 })).kan, false);
  assert.equal((await sam.probeer.POST('handeling/inzage-starten/kijk', { gegevens: { ticket, minuten: 10, toestemming: 'Robin' } })).status, 404);
  const { inzage } = await ik.handel('inzage-starten', { ticket, minuten: 10, toestemming: 'Robin Proef, teamleider' });
  const zicht = await ik.probeer.GET(`inzage/${inzage}`);
  assert.equal(zicht.uit.werk.length, 1);
  assert.ok(!zicht.tekst.includes('GEHEIME CONCEPT'));
  D.doe('UPDATE inzagen SET verloopt = 1 WHERE id = ?', inzage);
  assert.equal((await ik.probeer.GET(`inzage/${inzage}`)).status, 410);
  const log = await ik.haal('logboek?zoek=bij uitzondering');
  assert.equal(log.totaal, 1);
  assert.equal(log.rijen[0].reden, 'Reden uit de test');
  // Afspraken met de school
  await ik.zet(`afspraken/${a}`, { status: 'getekend', getekend: vandaag(), kenmerk: 'VO-1', afspraken: '', revisie: 0 });
  assert.equal((await ik.haal('afspraken?stand=getekend')).totaal, 1);
});

test('I9. systeem: taken, storingen en een logboek dat niet te veranderen is', async () => {
  const uit = await ik.maak('taken', { soort: 'downloads' });
  const t = (await ik.haal('taken?soort=downloads')).rijen[0];
  assert.ok(t.uitkomst.aantal > 100, t.melding);
  assert.deepEqual(t.uitkomst.kapot, [], uit.melding);
  assert.equal((await tegel('downloads')).aantal, 0);   // nu is het echt nul, en niet onbekend
  assert.equal((await ik.maak('taken', { soort: 'logboek-narekenen' })).goed, true);
  assert.equal((await ik.maak('taken', { soort: 'back-up' })).goed, false);   // in het geheugen is er niets te bewaren, en dat zegt hij eerlijk
  assert.equal((await tegel('taken')).aantal, 1);
  assert.equal((await ik.probeer.POST('taken', { soort: 'les publiceren' })).status, 400);
  assert.throws(() => D.doe("UPDATE beheerlogboek SET handeling = 'niets gebeurd' WHERE nr = 1"), /logboek/i);
  assert.throws(() => D.doe('DELETE FROM beheerlogboek WHERE nr = 1'), /logboek/i);
  // Een onverwachte fout: de bezoeker krijgt een eerlijke melding, het beheer ziet welk soort aanvraag het was, zonder inhoud
  require('../admin/systeem').telStoring('PUT', '/api/werk/:id');
  require('../admin/systeem').telStoring('PUT', '/api/werk/:id');
  const s = (await ik.haal('taken?soort=opslaan')).rijen;
  assert.deepEqual([s.length, s[0].herhaal, s[0].uitkomst.keer], [1, false, 2]);
  assert.equal((await ik.haal('systeem')).onderdelen.find((o) => o.naam === 'Opslaan van werk').stand, 'fout');
});

test('I10. rapporten: tellingen kloppen met elkaar, en kleine groepen blijven verborgen', async () => {
  const m = await docent.doe('POST', '/api/materiaal', { module: 'reading', thema: 'uk/windrush-day', niveau: 'a1', delen: [0, 1] }), l = await docent.doe('POST', '/api/lessen', { titel: 'Test', leerdoel: '', instructie: '', niveau: 'A2', varianten: [{ naam: 'Everyone', niveau: 'A2', onderdelen: [{ materiaalId: m.id, verplicht: true }] }] });
  const { uitgaven: [u] } = await docent.doe('POST', `/api/lessen/${l.id}/klaarzetten`, { doelen: [{ variant: l.varianten[0].id, klasId: klas, soort: 'klas' }], wanneer: 'nu', vrijgave: 'direct' });
  const deel = (await noor.doe('GET', `/api/mijn/lessen/${u.id}`)).delen[0].id, { pogingId } = await noor.doe('POST', `/api/onderdelen/${deel}/begin`);
  await noor.doe('POST', `/api/werk/${pogingId}/inleveren`, { revisie: 0, opslagId: crypto.randomUUID(), inleverId: crypto.randomUUID(), werk: { antwoorden: { 1: 0, 2: 1, 3: 1, 4: 2, 5: 0, 6: 0, 7: 0, 8: 1, 9: 1, 10: 0 }, stap: 11 } });
  const r = await ik.haal('rapport'), c = Object.fromEntries(r.cijfers.map((x) => [x.sleutel, x.waarde])), per = (await ik.haal('rapport/scholen')).rijen, som = (k) => per.reduce((n, x) => n + x[k], 0);
  assert.deepEqual([c.scholen, c.docenten, c.leerlingen, c.klaargezet, c.inzendingen], [1, 1, 1, 1, 1]);
  assert.deepEqual([som('docenten'), som('leerlingen'), som('klaargezet'), som('inzendingen'), som('inlog')], [c.docenten, c.leerlingen, c.klaargezet, c.inzendingen, c.inlog]);
  assert.deepEqual([c.ingekocht, c.bezet, c.bezetting, c.pilots], [100, 0, 0, 1]);   // de pilot staat apart
  assert.ok(r.cijfers.every((x) => x.definitie.length > 20));
  // Eén leerling is geen groep: er staat geen gemiddelde
  assert.deepEqual([r.resultaten.groepen.length, r.resultaten.verborgen], [0, 1]);
  assert.equal((await geld.probeer.GET('rapport')).status, 404);
  const leeg = await ik.haal('rapport?periode=eigen&van=2020-01-01&tot=2020-02-01');
  assert.equal(leeg.cijfers.find((x) => x.sleutel === 'inzendingen').waarde, 0);
  assert.equal((await ik.probeer.GET('rapport?periode=eigen&van=gisteren&tot=x')).status, 400);
});

test('I11. dubbel klikken, een verouderd scherm en foute invoer', async () => {
  // Hetzelfde verzoek twee keer, ook tegelijk: het gebeurt één keer
  const verzoekId = nummer(), body = { verzoekId, naam: 'School Dubbel', plaats: 'Nergens', soort: 'vmbo' };
  const [x, y] = await Promise.all([ik.vraag('POST', '/api/beheer/scholen', body), ik.vraag('POST', '/api/beheer/scholen', body)]);
  assert.ok([x.status, y.status].includes(200) && [200, 409].includes(Math.max(x.status, y.status)), `${x.status} ${y.status}`);
  assert.equal(D.rij("SELECT COUNT(*) AS n FROM scholen WHERE naam = 'School Dubbel'").n, 1);
  const nog = await ik.vraag('POST', '/api/beheer/scholen', body);
  assert.deepEqual([nog.status, nog.uit.id], [200, (x.status === 200 ? x : y).uit.id]);
  // Zonder nummer gebeurt er niets
  assert.equal((await ik.vraag('POST', '/api/beheer/scholen', { naam: 'Zonder nummer', soort: 'vmbo' })).status, 400);
  // De gevolgen zijn veranderd sinds je keek
  const id = nog.uit.id, v = await ik.kijk('school-blokkeren', { school: id });
  await hub.maakMens('nieuweling', 'docent', id);
  const oud = await ik.probeer.POST('handeling/school-blokkeren', { gegevens: { school: id }, merk: v.merk, reden: 'Test' });
  assert.deepEqual([oud.status, oud.uit.code], [409, 'veranderd']);
  assert.ok(oud.uit.nieuw.aantallen.length);
  assert.equal((await ik.haal(`scholen/${id}`)).stand, 'open');
  assert.equal((await ik.probeer.POST('handeling/school-blokkeren', { gegevens: { school: id }, merk: (await ik.kijk('school-blokkeren', { school: id })).merk, reden: '' })).status, 400);
  // Een fout halverwege: alles blijft zoals het was, en het logboek zegt "mislukt"
  const H = require('../admin/handelingen');
  H.voegToe({ 'proef-stuk': { kijk: () => ({ titel: 'Kapotte handeling', knop: 'x' }), doe: () => { D.doe("UPDATE scholen SET naam = 'STUK' WHERE id = ?", id); throw new Error('stroom weg'); } } });
  assert.equal((await ik.probeer.POST('handeling/proef-stuk', { gegevens: {}, merk: (await ik.kijk('proef-stuk', {})).merk, reden: 'Test' })).status, 500);
  assert.equal((await ik.haal(`scholen/${id}`)).naam, 'School Dubbel');
  assert.equal((await ik.haal('logboek?resultaat=mislukt&zoek=Kapotte')).totaal, 1);
  // Onzin in de invoer geeft een nette melding, geen storing
  for (const [pad, fout] of [['offertes', { school: a, pakket: 'goud', gevraagd: 10 }], ['offertes', { school: a, pakket: 'essential', gevraagd: -5, start: 'x', eind: 'y' }], ['pilots', { school: a }], ['facturen', { contract: contractB, nummer: 'Z', bedrag: 'gratis', datum: '2026-13-45', verval: '' }], ['besturen', { naam: '' }], ['privacy', { school: a, soort: 'x' }], ['tickets', { categorie: 'x' }]]) { const uit = await ik.probeer.POST(pad, fout); assert.equal(uit.status, 400, `${pad}: ${uit.tekst}`); assert.ok(uit.uit.nl.length > 10); }
  for (const pad of ['scholen/x', 'gebruikers/x', 'contracten/x', 'offertes/x', 'facturen/x', 'aanvragen/x', 'tickets/x', 'bibliotheek/x', 'bestanden/x', 'klassen/x', 'inzage/x', 'download/x', 'toegang/x?functie=lezen', 'generators/__proto__']) assert.equal((await ik.probeer.GET(pad)).status, 404, pad);
  assert.equal((await ik.vraag('POST', '/api/beheer/handeling/__proto__/kijk', {})).status, 404);
  for (const pad of ['scholen?blad=-4&sorteer=;DROP', 'gebruikers?blad=99999', 'contracten?aflopend=abc', 'logboek?vanaf=zomer']) assert.ok([200, 400].includes((await ik.probeer.GET(pad)).status), pad);
});

test('I12. limieten: instellen, waarschuwen, en geen extra kosten vanzelf', async () => {
  await ik.zet('limieten', { school: b, functie: 'ai_schrijven', aantal: 4, periode: 'maand', waarschuwing: 75 });
  assert.equal((await tegel('limieten')).aantal, 0);
  for (let i = 0; i < 3; i++) D.doe("INSERT INTO verbruik (id, school_id, gebruiker_id, functie, status, kosten, schatting, gemaakt) VALUES (?, ?, ?, 'ai_schrijven', 'gelukt', NULL, 0, ?)", crypto.randomUUID(), b, collega.id, Date.now());
  assert.equal((await tegel('limieten')).aantal, 1);
  const [l] = (await ik.haal('limieten?bijna=1')).rijen;
  assert.deepEqual([l.gebruikt, l.over, l.kosten], [3, 1, null]);   // kosten onbekend, dus geen bedrag
  assert.equal((await ik.probeer.PUT('limieten', { school: b, functie: 'ai_schrijven', aantal: 9, periode: 'maand', revisie: 99 })).status, 409);
  assert.equal((await ik.probeer.PUT('limieten', { school: b, functie: 'generator-tekst', aantal: 9, periode: 'maand' })).status, 400);
  const v = (await ik.haal(`verbruik?school=${b}`)).rijen;
  assert.deepEqual([v.length, v[0].ai, v[0].kosten], [1, true, null]);
});
