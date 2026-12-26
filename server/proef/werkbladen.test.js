'use strict';

// Toegang per bestand: een gratis werkblad naast betaalde bestanden, de controle van een pdf, en het beheer daarvan.
// Alles is verzonnen. De "geheime" woorden in deze bestanden mogen nooit bij een bezoeker zonder aankoop komen.

const { start, inZip } = require('./winkel-omgeving');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let hub, ik, D, C, Keuring, Keur, ids;
const slug = (id) => D.rij('SELECT slug FROM winkel_aanbod WHERE les_id = ?', id).slug;
const versie = (id) => D.rij('SELECT versie_id AS v FROM bibliotheek WHERE id = ?', id).v;
const zipVan = (id, soort = 'pakket') => `/download/${versie(id)}/${soort}.zip`;
const bestand = (id, rol) => C.opId(id).bestanden.find((b) => b.rol === rol);
const los = (id, b) => `/download/${versie(id)}/${b.id}`;
const zet = (les, rol, toegang) => ik.handel('bestand-toegang', { les, bestand: bestand(les, rol).id, toegang });

// Een kleine pdf waar je van alles in kunt verstoppen
function pdf(bladen, { top = '', info = '', blad = '', extra = [] } = {}) {
  const n = bladen.length, delen = [`<< /Type /Catalog /Pages 2 0 R ${top} >>`, `<< /Type /Pages /Kids [${bladen.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] /Count ${n} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Producer (Proef) ${info} >>`];
  bladen.forEach((inhoud, i) => { const s = inhoud.startsWith('!') ? inhoud.slice(1) : `BT /F1 14 Tf 60 760 Td (${inhoud}) Tj ET`; delen.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${6 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> ${i ? '' : blad} >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`); });
  delen.push(...extra);
  let uit = '%PDF-1.4\n'; const plek = delen.map((d, i) => { const p = uit.length; uit += `${i + 1} 0 obj\n${d}\nendobj\n`; return p; }), begin = uit.length;
  uit += `xref\n0 ${delen.length + 1}\n0000000000 65535 f \n${plek.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${delen.length + 1} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${begin}\n%%EOF\n`;
  return Buffer.from(uit, 'latin1');
}

before(async () => {
  hub = await start(); ({ ik } = hub);
  D = require('../database'); C = require('../winkel/catalogus'); Keuring = require('../winkel/keuring'); Keur = require('../winkel/pdfkeur');
  ids = { haven: await hub.maakPakket('Harbour Lights'), trein: await hub.maakPakket('Night Train'), toets: await hub.maakPakket('Leestoets Unit Two') };
});
after(() => hub.sluit());

test('De pdf-controle vindt antwoorden en alles wat je niet ziet', () => {
  const kijk = (...a) => Keur.keur(pdf(...a)), fout = (naam, code, ...a) => { const u = kijk(...a); assert.equal(u.goed, false, naam); assert.ok(u.redenen.includes(code), `${naam}: ${u.redenen.join()}`); }, ZIN = 'Fill in the past simple of the verb';
  assert.deepEqual([kijk([ZIN]).goed, kijk([ZIN]).soort], [true, 'leerling']);
  assert.equal(kijk([ZIN, 'Antwoorden: 1 was 2 were']).soort, 'gemengd'); assert.equal(kijk(['Voor de docent']).soort, 'docent');
  fout('een blad met antwoorden', 'docentblad', [ZIN, 'Antwoorden: 1 was 2 were']);
  fout('lagen', 'lagen', [ZIN], { top: '/OCProperties << /OCGs [] >>' });
  fout('formulier', 'formulier', [ZIN], { top: '/AcroForm << /Fields [] >>' });
  fout('opmerking', 'opmerkingen', [ZIN], { blad: '/Annots [<< /Type /Annot /Subtype /Text /Rect [0 0 9 9] /Contents (kijk hier) >>]' });
  fout('bijlage', 'bijlage', [ZIN], { top: '/Names << /EmbeddedFiles << /Names [] >> >>' });
  fout('eigenschappen', 'eigenschappen', [ZIN], { info: '/Title (Answers unit 2)' });
  fout('programma', 'programma', [ZIN], { top: '/OpenAction << /S /JavaScript /JS (x) >>' });
  fout('oude resten', 'resten', [ZIN], { extra: ['<< /Length 30 >>\nstream\nBT /F1 9 Tf (was, were) Tj ET \nendstream'] });
  fout('witte tekst', 'papierkleur', [`!BT /F1 14 Tf 60 760 Td (${ZIN}) Tj ET 1 1 1 rg BT /F1 14 Tf 60 700 Td (was were) Tj ET`]);
  fout('onzichtbare tekst', 'onzichtbaar', [`!BT /F1 14 Tf 60 760 Td (${ZIN}) Tj ET BT 3 Tr /F1 14 Tf 60 700 Td (was were) Tj ET`]);
  fout('tekst achter een vlak', 'erachter', [`!BT /F1 14 Tf 60 760 Td (${ZIN}) Tj ET BT /F1 14 Tf 60 700 Td (was were) Tj ET 0 0 0 rg 50 690 200 30 re f`]);
  fout('tekst naast het blad', 'buiten', [`!BT /F1 14 Tf 60 760 Td (${ZIN}) Tj ET BT /F1 14 Tf 60 -200 Td (was were) Tj ET`]);
  assert.equal(Keur.keur(Buffer.from('%PDF-1.4 kapot')).goed, false, 'wat we niet kunnen lezen, is nooit goed');
});

test('Een nieuwe les is helemaal dicht. Ook het werkblad gaat pas open als de eigenaar dat zegt', async () => {
  const b = hub.bezoeker(), item = C.opId(ids.haven);
  assert.equal(item.werkblad, null); assert.equal((await b.pak(`/werkblad/${item.slug}.pdf`)).status, 404);
  for (const x of item.bestanden) assert.equal((await b.pak(los(ids.haven, x))).status, 403, x.naam);
  assert.doesNotMatch((await b.pagina(`/lesmateriaal/${item.slug}`)).tekst, /\/werkblad\/|\/download\//);
});

test('Gratis kan alleen een goedgekeurde pdf voor leerlingen', async () => {
  const wil = async (rol) => (await ik.kijk('bestand-toegang', { les: ids.haven, bestand: bestand(ids.haven, rol).id, toegang: 'gratis' }));
  for (const [rol, waarom] of [['antwoorden', /voor de docent/], ['handleiding', /voor de docent/], ['werkblad-docx', /Alleen een pdf/], ['dias', /Alleen een pdf/]]) { const v = await wil(rol); assert.equal(v.kan, false, rol); assert.match(v.waarom, waarom); await assert.rejects(zet(ids.haven, rol, 'gratis')); }
  // Een pdf met antwoorden die als leerlingblad is ingedeeld, komt er ook niet door
  const id = await hub.maakConcept('Wrong Sheet'), l = await ik.haal(`lespakketten/${id}`), oud = l.bestanden.find((x) => l.pakket.rollen[x.id] === 'werkblad-pdf').id, nieuw = await hub.upload('blad.pdf', 'leerling', pdf(['Fill in the verb', 'Antwoorden: 1 was']));
  const rollen = { ...l.pakket.rollen, [nieuw.id]: 'werkblad-pdf' }; delete rollen[oud];
  await ik.zet(`lespakketten/${id}`, { titel: l.titel, revisie: l.revisie, bestanden: l.bestanden.map((x) => (x.id === oud ? nieuw.id : x.id)), pakket: { ...l.pakket, rollen } });
  const v = await ik.kijk('bestand-toegang', { les: id, bestand: nieuw.id, toegang: 'gratis' }); assert.equal(v.kan, false); assert.match(v.waarom, /bladzijden voor de docent/);
  const rij = (await ik.haal('winkel/werkbladen/lijst?zoek=Wrong')).rijen[0]; assert.equal(rij.uitkomst[0], 'gemengd');
  // Zelfs als iemand het rechtstreeks in de database zet, blijft het bestand dicht
  await ik.handel('les-publiceren', { les: id }); Keuring.zet(id, nieuw.id, { toegang: 'gratis' }, null); Keuring.zet(id, bestand(id, 'antwoorden').id, { toegang: 'gratis' }, null); C.online();
  assert.equal((await hub.bezoeker().pak(`/werkblad/${slug(id)}.pdf`)).status, 404); assert.equal((await hub.bezoeker().pak(los(id, bestand(id, 'antwoorden')))).status, 403);
  await ik.handel('les-archiveren', { les: id });
});

test('Een gratis werkblad gaat open zonder account. In hetzelfde antwoord zit niets van het betaalde deel', async () => {
  const b = hub.bezoeker(), v = await ik.kijk('bestand-toegang', { les: ids.haven, bestand: bestand(ids.haven, 'werkblad-pdf').id, toegang: 'gratis' });
  assert.match(v.gevolgen.join(' '), /ook leerlingen.*geldt meteen op de website/); await zet(ids.haven, 'werkblad-pdf', 'gratis');
  const s = slug(ids.haven), a = await b.pak(`/werkblad/${s}.pdf`); assert.deepEqual([a.status, a.koppen.get('content-type'), b.koekjes.size], [200, 'application/pdf', 0]);
  assert.match(a.koppen.get('content-disposition') ?? 'inline', /^inline/); assert.ok(a.inhoud.toString('latin1').includes('Harbour Lights worksheet')); assert.ok(!a.inhoud.includes('GEHEIM'));
  const les = await b.pagina(`/lesmateriaal/${s}`), lijst = await b.pagina('/lesmateriaal?soort=pakket&toegang=gratis'); assert.match(les.tekst, new RegExp(`/werkblad/${s}\\.pdf`)); assert.match(les.tekst, /Koop dit lespakket voor/);
  for (const x of C.opId(ids.haven).bestanden.filter((y) => y.rol !== 'werkblad-pdf')) {
    assert.ok(!les.tekst.includes(x.id) && !lijst.tekst.includes(x.id), `${x.naam} staat niet als adres in de pagina`); assert.equal((await b.pak(los(ids.haven, x))).status, 403, x.naam);
    for (const pad of [`/werkblad/${s}/${x.id}.pdf`, `/voorbeeld/${x.id}`, `/api/bestanden/${x.id}`, `/bestanden/${x.id}`]) assert.equal((await b.pak(pad)).status, 404, pad);
  }
  for (const soort of ['pakket', 'leerling', 'docent']) assert.equal((await b.pak(zipVan(ids.haven, soort))).status, 403, `${soort}.zip`);
  assert.equal((await b.pak(`/download/${versie(ids.haven)}/${bestand(ids.haven, 'werkblad-pdf').id}`)).status, 200, 'het gratis bestand zelf mag ook op het gewone adres');
  // Bij een andere les verandert er niets
  assert.equal((await b.pak(`/werkblad/${slug(ids.trein)}.pdf`)).status, 404);
});

test('Losse koop, abonnement en intern: elk bestand heeft zijn eigen grens, en een koper houdt wat is afgesproken', async () => {
  const eerder = hub.bezoeker(); await eerder.koop('los', slug(ids.haven), 'eerder@voorbeeld.nl');
  await zet(ids.haven, 'dias', 'abonnement'); await zet(ids.haven, 'handleiding', 'intern');
  const later = hub.bezoeker(), abonnee = hub.bezoeker(), niets = hub.bezoeker(); await later.koop('los', slug(ids.haven), 'later@voorbeeld.nl'); await abonnee.koop('maand', null, 'maand@voorbeeld.nl');
  const mag = async (wie) => { const uit = {}; for (const rol of ['werkblad-pdf', 'werkblad-docx', 'antwoorden', 'dias', 'handleiding']) uit[rol] = (await wie.pak(los(ids.haven, bestand(ids.haven, rol)))).status; return uit; };
  assert.deepEqual(await mag(niets), { 'werkblad-pdf': 200, 'werkblad-docx': 403, antwoorden: 403, dias: 403, handleiding: 403 });
  assert.equal((await niets.pak(`/download/${versie(ids.haven)}/bestaat-niet`)).status, 403, 'zonder recht zie je geen verschil tussen een intern bestand en een bestand dat niet bestaat');
  assert.deepEqual(await mag(later), { 'werkblad-pdf': 200, 'werkblad-docx': 200, antwoorden: 200, dias: 403, handleiding: 404 });
  assert.deepEqual(await mag(abonnee), { 'werkblad-pdf': 200, 'werkblad-docx': 200, antwoorden: 200, dias: 200, handleiding: 404 });
  assert.deepEqual(await mag(eerder), { 'werkblad-pdf': 200, 'werkblad-docx': 200, antwoorden: 200, dias: 200, handleiding: 200 }, 'wie eerder kocht, houdt alles van toen');
  // In de zip zit precies hetzelfde als op de knoppen
  assert.equal(inZip((await eerder.pak(zipVan(ids.haven))).inhoud).filter((n) => !/LEES|lees/.test(n)).length > inZip((await later.pak(zipVan(ids.haven))).inhoud).filter((n) => !/LEES|lees/.test(n)).length, true);
  assert.ok(!inZip((await later.pak(zipVan(ids.haven))).inhoud).some((n) => /dias|handleiding/.test(n)));
  // De naam van een intern bestand staat nergens, en vóór het betalen is te lezen wat alleen bij het abonnement hoort
  const { tekst } = await niets.pagina(`/lesmateriaal/${slug(ids.haven)}`); assert.doesNotMatch(tekst, /Docentenhandleiding/); assert.match(tekst, /PowerPoint met notities[^<]*\(PowerPoint\), alleen met het abonnement/);
  assert.doesNotMatch((await niets.pagina(`/afrekenen?soort=los&les=${slug(ids.haven)}`)).tekst.split('</main>')[0], /Docentenhandleiding/);
  await zet(ids.haven, 'dias', 'los'); await zet(ids.haven, 'handleiding', 'los');
});

test('Een vervangen bestand is altijd eerst dicht, ook als het oude gratis was', async () => {
  const l = await ik.haal(`lespakketten/${ids.haven}`), oud = l.bestanden.find((x) => l.pakket.rollen[x.id] === 'werkblad-pdf'); assert.deepEqual([oud.toegang, oud.keuring.goed, oud.doelgroep], ['gratis', true, 'leerling']);
  const nieuw = await hub.upload('nieuw.pdf', 'leerling', pdf(['Fill in the new verb']), oud.groep), rollen = { ...l.pakket.rollen, [nieuw.id]: 'werkblad-pdf' }; delete rollen[oud.id];
  await ik.zet(`lespakketten/${ids.haven}`, { titel: l.titel, revisie: l.revisie, bestanden: l.bestanden.map((x) => (x.id === oud.id ? nieuw.id : x.id)), pakket: { ...l.pakket, rollen } });
  assert.equal((await hub.bezoeker().pak(`/werkblad/${slug(ids.haven)}.pdf`)).status, 200, 'tot je publiceert, blijft het oude werkblad staan');
  await ik.handel('les-publiceren', { les: ids.haven }); assert.equal((await hub.bezoeker().pak(`/werkblad/${slug(ids.haven)}.pdf`)).status, 404);
  assert.equal((await hub.bezoeker().pak(`/download/${versie(ids.haven)}/${nieuw.id}`)).status, 403);
  await zet(ids.haven, 'werkblad-pdf', 'gratis'); assert.match((await hub.bezoeker().pak(`/werkblad/${slug(ids.haven)}.pdf`)).inhoud.toString('latin1'), /new verb/);
});

test('Alles in één keer: eerst bekijken, dan gratis, met uitzonderingen, en terug te zetten', async () => {
  const stand = async () => Object.fromEntries((await ik.haal('winkel/werkbladen/lijst')).rijen.map((r) => [r.titel, r.uitkomst[0]]));
  assert.deepEqual(await stand(), { 'Harbour Lights': 'gratis', 'Leestoets Unit Two': 'toets', 'Night Train': 'nakijken' });
  assert.equal((await ik.kijk('werkbladen-gratis', { groep: 'pakket' })).kan, false, 'eerst nakijken');
  await ik.maak('winkel/werkbladen/nakijken', {}); for (let i = 0; i < 100 && (await ik.haal('winkel/werkbladen/stand')).bezig; i += 1) await new Promise((r) => setTimeout(r, 30));
  assert.equal((await stand())['Night Train'], 'klaar');
  const v = await ik.kijk('werkbladen-gratis', { groep: 'pakket' }), tekst = v.gevolgen.join(' '); assert.deepEqual(v.aantallen.map(([, n]) => n), [1, 1, 0, 1]); assert.match(tekst, /“Night Train” \(A2\)/); assert.match(tekst, /antwoorden, de PowerPoint, het Word-bestand en de rest blijven betaald/); assert.match(tekst, /“Leestoets Unit Two”/);
  assert.equal((await stand())['Night Train'], 'klaar', 'kijken verandert niets');
  await ik.handel('werkbladen-gratis', { groep: 'pakket' }); const b = hub.bezoeker();
  assert.deepEqual([(await b.pak(`/werkblad/${slug(ids.trein)}.pdf`)).status, (await b.pak(`/werkblad/${slug(ids.toets)}.pdf`)).status], [200, 404], 'een toets gaat nooit mee');
  // Een eigen keuze bij één les wordt bij de volgende keer overgeslagen
  await zet(ids.trein, 'werkblad-pdf', 'intern'); const { waarom, kan } = await ik.kijk('werkbladen-gratis', { groep: 'alles' }); assert.equal(kan, false); assert.match(waarom, /geen werkblad dat nog gratis kan worden/); assert.equal((await stand())['Night Train'], 'keuze');
  let { historie } = await ik.haal('winkel/werkbladen'); assert.equal((await ik.kijk('werkbladen-herstellen', { nr: historie.find((h) => h.wat === 'Gratis gemaakt').nr })).kan, false, 'intussen veranderd, dus niet terug te zetten');
  await ik.handel('werkbladen-herstellen', { nr: historie[0].nr }); assert.equal((await stand())['Night Train'], 'gratis');
  await ik.handel('werkbladen-betaald', { groep: 'alles' }); assert.equal((await b.pak(`/werkblad/${slug(ids.haven)}.pdf`)).status, 404); assert.equal((await b.pak(zipVan(ids.trein))).status, 403);
  ({ historie } = await ik.haal('winkel/werkbladen')); await ik.handel('werkbladen-herstellen', { nr: historie[0].nr }); assert.equal((await b.pak(`/werkblad/${slug(ids.haven)}.pdf`)).status, 200);
  await assert.rejects(ik.handel('werkbladen-herstellen', { nr: historie[0].nr }), /al teruggezet/);
  const csv = await ik.probeer.GET('winkel/werkbladen/csv?groep=pakket'); assert.equal(csv.status, 200); assert.match(csv.tekst, /Harbour Lights/); assert.match(csv.tekst, /Lijkt op een toets/); assert.doesNotMatch(csv.tekst, /@/);
});

test('Wat iemand straks niet meer kan kopen, zeggen we vooraf. Alleen de eigenaar mag dit veranderen', async () => {
  for (const rol of ['werkblad-docx', 'dias', 'handleiding']) await zet(ids.trein, rol, 'intern');
  const v = await ik.kijk('bestand-toegang', { les: ids.trein, bestand: bestand(ids.trein, 'antwoorden').id, toegang: 'abonnement' }); assert.match(v.gevolgen.join(' '), /niets meer te koop.*koopknop verdwijnt/); await zet(ids.trein, 'antwoorden', 'abonnement');
  const b = hub.bezoeker(), { tekst } = await b.pagina(`/lesmateriaal/${slug(ids.trein)}`); assert.doesNotMatch(tekst, /Koop dit lespakket/); assert.match(tekst, /abonnement/);
  assert.notEqual((await b.bestel('los', slug(ids.trein), 'niets@voorbeeld.nl', { prijs: 395 })).status, 200, 'een les met alleen een gratis pdf is niet te koop');
  const vreemd = hub.maakBrowser(); for (const [m, pad] of [['GET', 'winkel/werkbladen'], ['GET', 'winkel/generator'], ['POST', 'winkel/werkbladen/nakijken'], ['POST', 'handeling/werkbladen-gratis']]) assert.ok([401, 403, 404].includes((await vreemd.vraag(m, `/api/beheer/${pad}`, m === 'POST' ? {} : undefined)).status), pad);
  for (const rol of ['werkblad-docx', 'dias', 'handleiding', 'antwoorden']) await zet(ids.trein, rol, 'los');
});

test('Het voorbeeld bij een bestand kiest de eigenaar uit de openbare plaatjes van die les', async () => {
  const id = bestand(ids.trein, 'dias').id, [plaat] = C.opId(ids.trein).voorbeelden;
  await ik.zet(`lespakketten/${ids.trein}/voorbeeld`, { bestand: id, plaat: plaat.id }); assert.equal(bestand(ids.trein, 'dias').voorbeeld.id, plaat.id);
  assert.equal(bestand(ids.trein, 'dias').toegang, 'los', 'een plaatje kiezen maakt niets gratis');
  assert.equal((await ik.probeer.PUT(`lespakketten/${ids.trein}/voorbeeld`, { bestand: id, plaat: bestand(ids.trein, 'antwoorden').id })).status, 400);
  await ik.zet(`lespakketten/${ids.trein}/voorbeeld`, { bestand: id, plaat: '' }); assert.equal(bestand(ids.trein, 'dias').voorbeeld, null);
});
