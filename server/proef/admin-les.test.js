'use strict';

// Tests voor het Admin Dashboard: lessen, versies, bestanden en generators (deel E van het schoolvoorbeeld).

const { start, nummer } = require('./admin-omgeving');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const website = path.join(__dirname, '../..');
let hub, D, ik, red, geld, a, b, docent, noor, sem, buiten, klas, les, blad, sleutelblad, uitgave, onderdeel, noorWerk, versie1;

const VRAGEN = [
  { id: 'v-een', soort: 'kies', vraag: 'Where does Ella find the suitcase?', opties: ['On the bus.', 'At the station.', 'In a shop.'], goed: 1, uitleg: 'Look at the first sentence.', punten: 1, doel: 'Finding information' },
  { id: 'v-twee', soort: 'waar', vraag: 'The suitcase is heavy.', goed: 0, uitleg: 'She cannot lift it.', punten: 1, doel: 'Understanding details' },
  { id: 'v-drie', soort: 'typ', vraag: 'What colour is the label?', goed: ['yellow'], uitleg: 'The label is yellow.', punten: 2, doel: 'Finding information' },
];
const WERK = { vorm: 'lezen', leerdoel: 'I can find details in a short story.', instructie: 'Read the story and answer the questions.', vaardigheden: ['Lezen'], onderwerp: 'A lost suitcase', pakket: 'professional', docent: 'GEHEIM VOOR DE DOCENT: ask who lost something last week.', tekst: { kop: 'The brown suitcase', genre: 'Short story', inhoud: 'Ella finds a brown suitcase at the station.\n\nIt is so heavy that she cannot lift it. There is a yellow label on the handle, but the name is gone.' }, vragen: VRAGEN, punten: 4 };

async function upload(mens, bestand, naam, doelgroep, groep = '') {
  const antwoord = await fetch(`${hub.adres}/api/beheer/bestanden?${new URLSearchParams({ naam, doelgroep, ...(groep && { groep }) })}`, { method: 'POST', body: bestand, headers: { 'content-type': 'application/octet-stream', 'x-english-hub': '1', cookie: [...mens.koekjes].map(([n, w]) => `${n}=${w}`).join('; ') } });
  return { status: antwoord.status, uit: await antwoord.json() };
}
const bewaar = async (mens, id, extra = {}, werk = {}) => { const nu = await mens.haal(`bibliotheek/${id}`); return mens.zet(`bibliotheek/${id}`, { titel: nu.titel, categorie: nu.categorieId, niveau: nu.niveau, volgorde: nu.volgorde, toegewezen: nu.toegewezen, werk: { ...nu.werk, ...werk }, revisie: nu.revisie, ...extra }); };
const zetKlaar = async (versie, extra = {}) => {
  const m = await docent.doe('POST', '/api/materiaal', { module: 'library', versie });
  const l = await docent.doe('POST', '/api/lessen', { titel: 'The brown suitcase', leerdoel: 'I can read.', instructie: 'Read.', niveau: 'B1', varianten: [{ naam: 'Everyone', niveau: 'B1', onderdelen: [{ materiaalId: m.id, verplicht: true }] }] });
  return docent.doe('POST', `/api/lessen/${l.id}/klaarzetten`, { doelen: [{ variant: l.varianten[0].id, klasId: klas, soort: 'klas' }], wanneer: 'nu', vrijgave: 'direct', ...extra });
};

before(async () => {
  hub = await start();
  D = require('../database');
  ik = await hub.maakEigenaar('eigenaar');
  red = await hub.maakMedewerker('rowan', 'redacteur', [{ recht: 'redactie' }]);
  geld = await hub.maakMedewerker('fenna', 'financieel', [{ recht: 'financien' }]);
  const { vandaag, plusDagen } = require('../admin/basis');
  for (const naam of ['School A (verzonnen)', 'School B (verzonnen)']) {
    const { id } = await ik.maak('scholen', { naam, plaats: 'Oefenstad', soort: 'vmbo', tochNieuw: true });
    const { id: pilot } = await ik.maak('pilots', { school: id, pakket: 'professional', plaatsen: 10, start: vandaag(), eind: plusDagen(vandaag(), 60), groep: '3K' });
    await ik.handel('contract-activeren', { contract: pilot });
    if (a) b = id; else a = id;
  }
  docent = await hub.maakMens('docenta', 'docent', a);
  klas = (await ik.maak('klassen', { school: a, naam: '3K', schooljaar: '2026-2027', docent: docent.id })).id;
  [noor, sem, buiten] = [await hub.maakMens('noor', 'leerling', a), await hub.maakMens('sem', 'leerling', a), await hub.maakMens('buiten', 'leerling', b)];
  for (const l of [noor, sem]) require('../klassen').zetLid(klas, l.id, 'lid');
});
after(() => hub.sluit());

test('E1. een redacteur maakt een les; de controle vindt fouten; publiceren is een apart recht', async () => {
  const keuzes = await red.haal('bibliotheek-keuzes');
  assert.ok(keuzes.categorieen.some((c) => c.naam === 'Reading & Citizenship'));
  assert.equal(keuzes.magPubliceren, false);
  les = (await red.maak('bibliotheek', { titel: 'The brown suitcase', categorie: keuzes.categorieen[0].id, niveau: 'B1', vorm: 'lezen' })).id;
  // Een halve les met een dubbele vraag, een verkeerd totaal en een kapotte link
  const kapot = await bewaar(red, les, {}, { ...WERK, vragen: [...VRAGEN, { ...VRAGEN[0], id: 'v-vier', goed: 7 }], punten: 99, leerdoel: '', links: [{ naam: 'Weg', adres: 'bestaat-niet.html' }, { naam: 'Buiten de map', adres: '../../geheim.html' }] });
  const fouten = kapot.keur.fout.join(' ');
  for (const stuk of ['Het leerdoel ontbreekt', 'Vraag 4 is dezelfde vraag als vraag 1', 'Vraag 4: het goede antwoord is niet aangewezen', 'Het puntentotaal klopt niet', '“Weg” verwijst naar een pagina die niet bestaat', '“Buiten de map” verwijst']) assert.ok(fouten.includes(stuk), `${stuk} ontbreekt in: ${fouten}`);
  await red.maak(`bibliotheek/${les}/controle`);
  assert.equal((await ik.haal('overzicht')).tegels.find((t) => t.sleutel === 'controle').aantal, 1);
  assert.equal((await red.probeer.POST('handeling/les-publiceren/kijk', { gegevens: { les } })).status, 404);
  const kijk = await ik.kijk('les-publiceren', { les });
  assert.equal(kijk.kan, false);
  assert.match(kijk.waarom, /Los eerst dit op/);
  // Een redacteur komt niet bij prijzen, scholen of lessen van een ander
  for (const pad of ['prijzen', 'scholen', 'gebruikers', 'financieel', 'logboek']) assert.equal((await red.probeer.GET(pad)).status, 404, pad);
  const ander = (await ik.maak('bibliotheek', { titel: 'Les van de eigenaar', categorie: keuzes.categorieen[1].id, niveau: 'A2', vorm: 'vragen' })).id;
  assert.equal((await red.probeer.GET(`bibliotheek/${ander}`)).status, 404);
  assert.equal((await red.haal('bibliotheek?status=alle')).totaal, 1);
  assert.equal((await geld.probeer.GET('bibliotheek')).status, 404);
});

test('E2. een bestand moet echt open kunnen, en krijgt een doelgroep', async () => {
  const pptx = fs.readFileSync(path.join(website, 'powerpoints/a1/a-an.pptx'));
  const pdfMap = path.join(website, 'werkbladen/a1'), pdfNaam = fs.readdirSync(pdfMap, { recursive: true }).find((n) => n.endsWith('.pdf')), pdf = fs.readFileSync(path.join(pdfMap, pdfNaam));
  const goed = await upload(red, pptx, 'Suitcase answers.pptx', 'docent');
  assert.equal(goed.status, 200, JSON.stringify(goed.uit));
  assert.match(goed.uit.controle.uitleg, /dia/);
  sleutelblad = goed.uit.id;
  blad = (await upload(red, pdf, 'Suitcase worksheet.pdf', 'leerling')).uit.id;
  assert.ok(blad);
  // Kapot, verkeerd soort, leeg, of een tekst die zich voordoet als pdf
  assert.equal((await upload(red, pptx.subarray(0, pptx.length - 400), 'half.pptx', 'docent')).status, 400);
  const beschadigd = Buffer.from(pptx); beschadigd[Math.floor(beschadigd.length / 2)] ^= 0xff;
  assert.equal((await upload(red, beschadigd, 'beschadigd.pptx', 'docent')).status, 400);
  assert.equal((await upload(red, Buffer.from('MZ dit is een programma dat zich verstopt'), 'virus.exe', 'docent')).status, 400);
  assert.equal((await upload(red, Buffer.from('<html>geen pdf</html>'), 'nep.pdf', 'leerling')).status, 400);
  assert.equal((await upload(red, pptx, 'pptx als docx.docx', 'docent')).status, 400);
  assert.equal((await upload(red, pdf, 'zonder doelgroep.pdf', 'iedereen')).status, 400);
  assert.equal((await upload(geld, pdf, 'x.pdf', 'leerling')).status, 404);
  assert.equal((await upload(docent, pdf, 'x.pdf', 'leerling')).status, 404);
  assert.equal((await red.haal('bestanden')).totaal, 2);
});

test('E3. publiceren, klaarzetten, en een leerling ziet geen antwoorden of docentbestand', async () => {
  await bewaar(red, les, {}, { ...WERK, bestanden: [sleutelblad, blad], links: [{ naam: 'Oefenen', adres: 'lezen.html' }] });
  const eerst = await ik.kijk('les-publiceren', { les });
  assert.equal(eerst.kan, true, eerst.waarom);
  await ik.handel('les-publiceren', { les });
  const lijst = (await docent.doe('GET', '/api/bibliotheek')).lessen, gevonden = lijst.find((l) => l.id === les);
  assert.equal(gevonden.open, true);
  assert.match(gevonden.docent, /GEHEIM/);
  versie1 = gevonden.versie;
  uitgave = (await zetKlaar(versie1)).uitgaven[0].id;
  onderdeel = (await noor.doe('GET', `/api/mijn/lessen/${uitgave}`)).delen[0].id;
  noorWerk = (await noor.doe('POST', `/api/onderdelen/${onderdeel}/begin`)).pogingId;
  await noor.doe('PUT', `/api/werk/${noorWerk}`, { revisie: 0, opslagId: crypto.randomUUID(), werk: { antwoorden: { 1: 1, 3: 'yelow' }, stap: 2 } });
  const zicht = await noor.vraag('GET', `/api/werk/${noorWerk}`);
  assert.doesNotMatch(zicht.tekst, /GEHEIM|cannot lift it\.",|"goed"|"uitleg"|Suitcase answers/);
  assert.deepEqual(zicht.uit.materiaal.bestanden.map((x) => x.naam), ['Suitcase worksheet.pdf']);
  // De leerling mag het werkblad, niet het docentbestand. Een ander mag niets.
  const pdf = await noor.vraag('GET', `/api/bestand/${blad}`);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.koppen.get('content-type'), 'application/pdf');
  assert.match(pdf.koppen.get('content-disposition'), /attachment/);
  assert.equal((await noor.vraag('GET', `/api/bestand/${sleutelblad}`)).status, 404);
  assert.equal((await noor.vraag('GET', `/api/beheer/bestanden/${sleutelblad}/download`)).status, 404);
  assert.equal((await buiten.vraag('GET', `/api/bestand/${blad}`)).status, 404);
  assert.equal((await hub.maakBrowser().vraag('GET', `/api/bestand/${blad}`)).status, 401);
  assert.equal((await docent.vraag('GET', `/api/bestand/${sleutelblad}`)).status, 200);
  // Een voorbeeld van de beheerder is geen gebruik
  const n = () => D.rij('SELECT (SELECT COUNT(*) FROM pogingen) + (SELECT COUNT(*) FROM verbruik) + (SELECT COUNT(*) FROM plaatsen) AS n').n, eerder = n();
  const alsLeerling = await ik.haal(`bibliotheek/${les}/voorbeeld?wie=leerling`), alsDocent = await ik.haal(`bibliotheek/${les}/voorbeeld?wie=docent`);
  assert.equal(alsLeerling.sleutel, undefined);
  assert.equal(alsDocent.sleutel.vragen['1'].goed, 1);
  assert.equal(n(), eerder);
});

test('E4. een verbetering is een nieuwe versie; wie bezig is houdt de eigen versie en antwoorden', async () => {
  // Andere volgorde, en een betere eerste vraag
  await bewaar(red, les, {}, { vragen: [VRAGEN[2], { ...VRAGEN[0], vraag: 'Where exactly does Ella find the suitcase?', opties: ['In a shop.', 'On the bus.', 'At the railway station.'], goed: 2 }, VRAGEN[1]] });
  const bekeken = await ik.haal(`bibliotheek/${les}`);
  assert.equal(bekeken.veranderd, true);
  const verschil = await ik.haal(`bibliotheek/${les}/vergelijk?van=${versie1}&naar=werk`);
  assert.ok(verschil.verschillen.some((v) => v.nieuw.includes('exactly')));
  const kijk = await ik.kijk('les-publiceren', { les });
  assert.ok(kijk.gevolgen.some((g) => g.includes('versie 2')) && kijk.gevolgen.some((g) => g.includes('1 klas')), kijk.gevolgen.join('\n'));
  await ik.handel('les-publiceren', { les });
  // Noor heeft nog steeds dezelfde vragen in dezelfde volgorde
  let zicht = await noor.doe('GET', `/api/werk/${noorWerk}`);
  assert.deepEqual(zicht.materiaal.inhoud.vragen.map((v) => v.vraag), VRAGEN.map((v) => v.vraag));
  assert.deepEqual(zicht.werk.antwoorden, { 1: 1, 3: 'yelow' });
  // De beheerder ziet welke klas een oude versie heeft, en voert de correctie door voor wie nog niet begon
  const { klassen } = await ik.haal(`bibliotheek/${les}`);
  assert.deepEqual([klassen.length, klassen[0].klas, klassen[0].leden, klassen[0].begonnen, klassen[0].versie], [1, '3K', 2, 1, 1]);
  assert.equal((await red.probeer.POST('handeling/correctie-doorvoeren/kijk', { gegevens: { les, onderdelen: [klassen[0].onderdeel] } })).status, 404);
  await ik.handel('correctie-doorvoeren', { les, onderdelen: [klassen[0].onderdeel] });
  const semWerk = (await sem.doe('POST', `/api/onderdelen/${onderdeel}/begin`)).pogingId;
  assert.equal((await sem.doe('GET', `/api/werk/${semWerk}`)).materiaal.inhoud.vragen[0].vraag, 'What colour is the label?');
  assert.equal((await noor.doe('POST', `/api/onderdelen/${onderdeel}/begin`)).pogingId, noorWerk);
  zicht = await noor.doe('GET', `/api/werk/${noorWerk}`);
  assert.equal(zicht.materiaal.inhoud.vragen[0].vraag, VRAGEN[0].vraag);
  // Noor levert in, en krijgt punten volgens de eigen versie
  await noor.doe('POST', `/api/werk/${noorWerk}/inleveren`, { revisie: zicht.poging.revisie, opslagId: crypto.randomUUID(), inleverId: crypto.randomUUID(), werk: { antwoorden: { 1: 1, 2: 0, 3: 'yellow' }, stap: 3 } });
  assert.equal(D.rij('SELECT score, max FROM beoordelingen WHERE poging_id = ?', noorWerk).score, 4);
});

test('E5. een eerdere versie terugzetten, terugtrekken, inplannen, archiveren en herstellen', async () => {
  await ik.handel('versie-herstellen', { les, versie: versie1 });
  const zicht = await ik.haal(`bibliotheek/${les}`);
  assert.deepEqual(zicht.versies.map((v) => v.nummer), [3, 2, 1]);
  assert.equal(zicht.werk.vragen[0].vraag, VRAGEN[0].vraag);
  assert.equal(zicht.versies[0].nu, true);
  await ik.handel('les-terugtrekken', { les });
  assert.ok(!(await docent.doe('GET', '/api/bibliotheek')).lessen.some((l) => l.id === les));
  assert.equal((await noor.vraag('GET', `/api/bestand/${blad}`)).status, 200);   // in de klas staat de les nog klaar
  assert.equal((await docent.vraag('POST', '/api/materiaal', { module: 'library', versie: versie1 })).status, 404);   // niets nieuws met een ingetrokken les
  // Inplannen op een tijd in het verleden kan niet. Daarna verschijnt de les vanzelf.
  assert.equal((await ik.probeer.POST('handeling/les-publiceren/kijk', { gegevens: { les, wanneer: '2020-01-01T10:00' } })).status, 400);
  await ik.handel('les-publiceren', { les, wanneer: '2030-01-01T10:00' });
  assert.equal((await ik.haal(`bibliotheek/${les}`)).status, 'ingepland');
  assert.ok(!(await docent.doe('GET', '/api/bibliotheek')).lessen.some((l) => l.id === les));
  D.doe('UPDATE bibliotheek SET gepland_op = ? WHERE id = ?', Date.now() - 1000, les);
  assert.equal((await ik.haal(`bibliotheek/${les}`)).status, 'gepubliceerd');
  await ik.handel('les-archiveren', { les });
  assert.equal((await ik.haal('bibliotheek?status=gearchiveerd')).totaal, 1);
  await ik.handel('les-herstellen', { les });
  assert.equal((await ik.haal(`bibliotheek/${les}`)).status, 'concept');
  assert.equal(D.rij('SELECT COUNT(*) AS n FROM bibliotheekversies WHERE les_id = ?', les).n, 4);
});

test('E6. toegang tot een les, kopie van een websiteles, dubbele lessen en categorieën', async () => {
  const kopie = (await ik.maak(`bibliotheek/${les}/kopie`)).id;
  const { keur } = await bewaar(ik, kopie), zet = async (regel) => ik.handel('toegang-wijzigen', { sleutel: `les:${kopie}`, regel, revisie: (await ik.haal(`aanbod/onderdeel?sleutel=les:${kopie}`)).regel.revisie });
  await zet({ normaal: 'premium' });
  assert.ok(keur.lijkt.some((l) => l.id === les), 'de dubbele les wordt gemeld');
  await ik.handel('les-publiceren', { les: kopie });
  let l = (await docent.doe('GET', '/api/bibliotheek')).lessen.find((x) => x.id === kopie);
  assert.deepEqual([l.open, l.pakket, l.docent, l.bestanden], [false, 'Premium', undefined, undefined]);
  const m = await docent.vraag('POST', '/api/materiaal', { module: 'library', versie: l.versie });
  if (m.status === 200) { const gemaakt = await docent.doe('POST', '/api/lessen', { titel: 'x', leerdoel: '', instructie: '', niveau: 'B1', varianten: [{ naam: 'Everyone', niveau: 'B1', onderdelen: [{ materiaalId: m.uit.id, verplicht: true }] }] }); assert.equal((await docent.vraag('POST', `/api/lessen/${gemaakt.id}/klaarzetten`, { doelen: [{ variant: gemaakt.varianten[0].id, klasId: klas, soort: 'klas' }], wanneer: 'nu', vrijgave: 'direct' })).status, 403); }
  await zet({ normaal: 'account' });
  l = (await docent.doe('GET', '/api/bibliotheek')).lessen.find((x) => x.id === kopie);
  assert.deepEqual([l.open, l.dicht], [true, []]);

  const site = await ik.haal('websitelessen?soort=Lezen&niveau=A2');
  assert.ok(site.totaal >= 10);
  const eigen = (await ik.maak('websitelessen/kopie', { sleutel: site.rijen[0].sleutel })).id, w = await ik.haal(`bibliotheek/${eigen}`);
  assert.equal(w.status, 'concept');
  assert.ok(w.werk.vragen.length >= 5 && w.werk.tekst.inhoud.length > 200);
  assert.deepEqual(w.keur.fout, []);
  assert.equal((await ik.probeer.POST('websitelessen/kopie', { sleutel: 'reading/../../server/x/a1' })).status, 400);

  const { categorieen } = await ik.haal('bibliotheek-keuzes');
  assert.equal((await ik.probeer.PUT('categorieen', { lijst: categorieen.slice(1) })).status, 400);   // daar staan nog lessen in
  const nieuw = await ik.zet('categorieen', { lijst: [...categorieen.map((c) => (c.naam === 'Themes' ? { ...c, naam: 'Seasons and themes' } : c)), { naam: 'Projects' }] });
  assert.ok(nieuw.categorieen.some((c) => c.naam === 'Projects') && nieuw.categorieen.some((c) => c.naam === 'Seasons and themes'));
  assert.equal((await red.probeer.PUT('categorieen', { lijst: categorieen })).status, 404);
});

test('E7. een bestand vervangen: eerst zien waar het wordt gebruikt, oude lessen houden hun bestand', async () => {
  const oud = await ik.haal(`bestanden/${blad}`);
  assert.ok(oud.gebruik.length >= 2, JSON.stringify(oud.gebruik));
  const map = path.join(website, 'werkbladen/a1'), [, tweede] = fs.readdirSync(map, { recursive: true }).filter((n) => n.endsWith('.pdf')), nieuw = await upload(ik, fs.readFileSync(path.join(map, tweede)), 'Suitcase worksheet.pdf', 'leerling', oud.groep);
  assert.equal(nieuw.uit.versie, 2);
  const w = await ik.haal(`bibliotheek/${les}`);
  assert.equal(w.bestanden.find((x) => x.id === blad).nieuwer, nieuw.uit.id);
  assert.equal((await noor.vraag('GET', `/api/bestand/${blad}`)).status, 200);
  assert.equal((await noor.vraag('GET', `/api/bestand/${nieuw.uit.id}`)).status, 404);
  const kijk = await ik.kijk('bestand-archiveren', { bestand: nieuw.uit.id });
  assert.ok(kijk.gevolgen.some((g) => g.includes('Het wordt nog gebruikt in')));
  await ik.handel('bestand-archiveren', { bestand: nieuw.uit.id });
  assert.equal((await ik.haal('bestanden?stand=archief')).totaal, 1);
  await ik.handel('bestand-herstellen', { bestand: nieuw.uit.id });
});

test('E8. generators: concept, vergelijken, publiceren, afdwingen, pauzeren en terugzetten', async () => {
  const werkblad = (niveau) => ({ module: 'worksheet', les: niveau === 'A2' ? 'a2/as-as' : 'pre-a1/there-is', soort: 'kies', code: 'B7K4R2M9-1' });
  const probeer = (bron) => docent.vraag('POST', '/api/materiaal', bron);
  assert.equal((await probeer(werkblad('A2'))).status, 200);
  const g = await ik.haal('generators/generator-werkblad'), nu = g.versies.find((v) => v.status === 'gepubliceerd');
  const { id } = await ik.zet('generators/generator-werkblad', { ...nu.gegevens, niveaus: ['B1', 'B2'] });
  assert.equal((await probeer(werkblad('A2'))).status, 200);   // een concept verandert nog niets
  const kijk = await ik.kijk('generator-publiceren', { versie: id });
  assert.ok(kijk.gevolgen.some((x) => x.includes('B1, B2')), kijk.gevolgen.join('\n'));
  await ik.handel('generator-publiceren', { versie: id });
  assert.equal((await probeer(werkblad('A2'))).uit.code, 'uitgezet');
  await ik.handel('generator-publiceren', { versie: nu.id });
  assert.equal((await probeer(werkblad('A2'))).status, 200);
  // Voorbeelden tellen niet mee
  const n = () => D.rij('SELECT COUNT(*) AS n FROM verbruik').n, eerder = n();
  const v = await ik.maak('generators/generator-werkblad/voorbeeld', nu.gegevens), t = await ik.maak('generators/generator-tekst/voorbeeld', (await ik.haal('generators/generator-tekst')).versies[0].gegevens), ai = await ik.maak('generators/ai_schrijven/voorbeeld', (await ik.haal('generators/ai_schrijven')).versies[0].gegevens);
  assert.ok(v.regels.length > 4 && t.regels.length > 4 && ai.regels.join(' ').includes('geen echte AI'));
  assert.ok(![...v.regels, ...t.regels].some((r) => /undefined|\[object/.test(r)), JSON.stringify([v.regels, t.regels]));
  assert.equal(n(), eerder);
  // Pauzeren voor één school, en daarna voor alle scholen (met de code uit de app)
  await ik.handel('functie-pauzeren', { functie: 'generator-werkblad', school: b });
  assert.equal((await probeer(werkblad('A2'))).status, 200);
  await ik.handel('functie-pauzeren', { functie: 'generator-werkblad', school: null });
  assert.equal((await probeer(werkblad('A2'))).uit.code, 'pauze');
  assert.equal((await probeer({ module: 'reading', thema: 'uk/windrush-day', niveau: 'a1', delen: [0, 1] })).status, 200);   // gewone lessen blijven werken
  const { pauzes } = await ik.haal('generators');
  assert.equal(pauzes.length, 2);
  await ik.handel('pauze-stoppen', { pauze: pauzes.find((p) => p.schoolId === '*').id });
  assert.equal((await probeer(werkblad('A2'))).status, 200);
  // Een gemaakte tekst komt pas na jouw controle in de bibliotheek
  const uit = await ik.maak('generator-tekst/bibliotheek', { code: t.bewaar });
  assert.equal((await ik.haal(`bibliotheek/${uit.id}`)).status, 'controle');
  assert.equal((await ik.probeer.POST('generator-tekst/bibliotheek', { code: 'ONZIN' })).status, 400);
  const c = await ik.haal('casussen');
  assert.ok(c.casussen.length > 20);
});

test('E9. privélessen van docenten komen nooit vanzelf in de bibliotheek', async () => {
  const n = D.rij('SELECT COUNT(*) AS n FROM bibliotheek').n;
  await docent.doe('POST', '/api/lessen', { titel: 'Mijn privéles', leerdoel: '', instructie: '', niveau: 'A2', varianten: [{ naam: 'Everyone', niveau: 'A2', onderdelen: [] }] });
  assert.equal(D.rij('SELECT COUNT(*) AS n FROM bibliotheek').n, n);
  assert.equal((await ik.haal('zoeken?zoek=priv')).groepen.some((g) => g.naam === 'Lessen'), false);
  assert.equal((await ik.haal('zoeken?zoek=suitcase')).groepen.find((g) => g.naam === 'Lessen').resultaten.length, 2);
  assert.ok(nummer().length === 32);
});

test('E10. instellingen doen echt iets: een module uit, en het aantal opdrachten uit een generator per les', async () => {
  // Zet Lezen uit. Iets nieuws klaarzetten kan dan niet, en "Controleer toegang" noemt dezelfde reden.
  const bewaarModules = async (aan) => { const nu = await ik.haal('instellingen'); await ik.zet('instellingen/modules', { aan, revisie: nu.modules.revisie }); };
  const lezen = await docent.doe('POST', '/api/materiaal', { module: 'reading', thema: 'uk/windrush-day', niveau: 'a1', delen: [0] });
  const maakLes = (ids) => docent.vraag('POST', '/api/lessen', { titel: 'Proef', leerdoel: '', instructie: '', niveau: 'A1', varianten: [{ naam: 'Everyone', niveau: 'A1', onderdelen: ids.map((materiaalId) => ({ materiaalId, verplicht: true })) }] });
  const { uit: l } = await maakLes([lezen.id]), klaar = () => docent.vraag('POST', `/api/lessen/${l.id}/klaarzetten`, { doelen: [{ variant: l.varianten[0].id, klasId: klas, soort: 'klas' }], wanneer: 'nu', vrijgave: 'direct', bevestigd: true });
  const alles = (await ik.haal('instellingen')).modules.aan;
  assert.equal((await klaar()).status, 200);
  await bewaarModules(alles.filter((m) => m !== 'reading'));
  assert.equal((await klaar()).status, 403);
  assert.equal((await noor.vraag('POST', '/api/oefenen', { module: 'reading', thema: 'uk/windrush-day', niveau: 'a2', delen: [0] })).status, 403);
  // Wat al klaarstaat, gaat gewoon door
  const mijn = (await noor.doe('GET', '/api/mijn')).lessen.find((x) => x.titel === 'Proef');
  assert.equal((await noor.vraag('POST', `/api/onderdelen/${mijn.delen[0].id}/begin`)).status, 200);
  await bewaarModules(alles);
  assert.equal((await klaar()).status, 200);

  // Hoeveel werkbladen uit de generator passen er in een les?
  const ids = []; for (const n of [1, 2, 3]) ids.push((await docent.doe('POST', '/api/materiaal', { module: 'worksheet', les: 'a2/as-as', soort: 'kies', code: `B7K4R2M9-${n}` })).id);
  assert.equal((await maakLes(ids)).status, 200);
  const g = await ik.haal('generators/generator-werkblad'), nu = g.versies.find((v) => v.status === 'gepubliceerd'), { id } = await ik.zet('generators/generator-werkblad', { ...nu.gegevens, perKeer: 2 });
  await ik.handel('generator-publiceren', { versie: id });
  assert.equal((await maakLes(ids)).uit.code, 'te-veel');
  assert.equal((await maakLes(ids.slice(0, 2))).status, 200);
});
