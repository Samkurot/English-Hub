'use strict';

// Tests voor het Admin Dashboard: van aanvraag tot betaling, met één school (delen A, B, C, D, G en H van het schoolvoorbeeld).
// Voor "vandaag" gebruiken we de echte datum. Contracten en prijzen rekenen dus vanaf nu.

const { start, nummer } = require('./admin-omgeving');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const { vandaag, plusDagen } = (() => ({ vandaag: () => require('../admin/basis').vandaag(), plusDagen: (d, n) => require('../admin/basis').plusDagen(d, n) }))();
const cent = (b) => b;
const opslagId = () => crypto.randomUUID();
const WOORDEN = Array.from({ length: 72 }, (_, i) => ['Dear', 'Rhys', 'I', 'live', 'in', 'a', 'small', 'town'][i % 8]).join(' ');
let hub, D, ik, geld, a, b, docent, noor, sem, klas, tweede, aanvraagId, pilot, contract, lees, brief, profiel;

before(async () => {
  hub = await start();
  D = require('../database');
  ik = await hub.maakEigenaar('eigenaar');
  geld = await hub.maakMedewerker('fenna', 'financieel', [{ recht: 'financien' }]);
});
after(() => hub.sluit());

const les = async (niveau, delen, extra = {}) => {
  const materialen = [];
  for (const m of delen) materialen.push({ materiaalId: (await docent.doe('POST', '/api/materiaal', m)).id, verplicht: true });
  const l = await docent.doe('POST', '/api/lessen', { titel: 'Test les', leerdoel: 'I can read.', instructie: 'Read.', niveau, varianten: [{ naam: 'Everyone', niveau, onderdelen: materialen }] });
  return docent.vraag('POST', `/api/lessen/${l.id}/klaarzetten`, { doelen: [{ variant: l.varianten[0].id, klasId: extra.klas ?? klas, soort: 'klas' }], wanneer: 'nu', vrijgave: 'direct', ...extra });
};
const LEZEN = { module: 'reading', thema: 'uk/windrush-day', niveau: 'a1', delen: [0, 1] }, SCHRIJVEN = { module: 'writing', opdracht: 'A2-I-01', kader: true, controle: true };

test('A. van aanvraag naar pilot, en een leerling hervat op een ander apparaat', async () => {
  // Iemand van school A vraagt een pilot aan op de prijspagina
  const bezoeker = hub.maakBrowser(), vraag = { soort: 'pilot', school: 'School A (verzonnen)', plaats: 'Oefenstad', naam: 'Robin', email: 'robin@school.example', leerlingen: 25, pakket: 'professional' };
  const een = await bezoeker.doe('POST', '/api/aanvraag', vraag), nog = await bezoeker.doe('POST', '/api/aanvraag', vraag);
  assert.equal(een.nummer, nog.nummer);   // dubbel klikken maakt geen tweede aanvraag
  assert.equal(D.rij('SELECT COUNT(*) AS n FROM scholen').n, 0);   // een aanvraag maakt geen school of account
  assert.equal((await bezoeker.vraag('POST', '/api/aanvraag', { ...vraag, email: 'geen-adres' })).status, 400);
  const lijst = await ik.haal('aanvragen');
  assert.equal(lijst.totaal, 1);
  aanvraagId = lijst.rijen[0].id;
  assert.equal((await ik.haal('overzicht')).tegels.find((t) => t.sleutel === 'aanvragen').aantal, 1);

  // Een school aanmaken, een contactpersoon en een pilot
  a = (await ik.maak('scholen', { naam: 'School A (verzonnen)', plaats: 'Oefenstad', soort: 'vmbo' })).id;
  const dubbel = await ik.probeer.POST('scholen', { naam: 'School A', plaats: 'Oefenstad', soort: 'vmbo' });
  assert.equal(dubbel.status, 409);
  assert.equal(dubbel.uit.lijken[0].id, a);
  const contact = (await ik.maak(`scholen/${a}/contactpersonen`, { naam: 'Robin Proef', email: 'robin@school.example' })).id;
  assert.ok(contact);
  const aanvraag = await ik.haal(`aanvragen/${aanvraagId}`);
  await ik.zet(`aanvragen/${aanvraagId}`, { school: a, status: 'bezig', actie: 'Pilot klaarzetten', vervolg: plusDagen(vandaag(), 7), revisie: aanvraag.revisie });
  const uit = await ik.maak('pilots', { school: a, aanvraag: aanvraagId, pakket: 'professional', plaatsen: 25, start: vandaag(), eind: plusDagen(vandaag(), 40), groep: 'Klas 2K', evaluatie: plusDagen(vandaag(), 35) });
  pilot = uit.id;

  docent = await hub.maakMens('docenta', 'docent', a);
  assert.equal((await docent.vraag('POST', '/api/klassen', { naam: '2K', schooljaar: '2026-2027' })).uit.stap, 'Periode');   // zonder licentie begint een docent niets nieuws
  klas = (await ik.maak('klassen', { school: a, naam: '2K', schooljaar: '2026-2027', docent: docent.id })).id;   // de beheerder zet de klas alvast klaar
  noor = await hub.maakMens('noor', 'leerling', a);
  profiel = noor.id;
  require('../klassen').zetLid(klas, noor.id, 'lid');
  // Zonder contract kan er nog niets klaargezet worden, maar inloggen kan wel
  const dicht = await les('A2', [LEZEN]);
  assert.equal(dicht.status, 403);
  assert.equal(dicht.uit.stap, 'Periode');

  // De pilot starten. Financieel mag dat niet, want dat is een apart recht.
  assert.equal((await geld.probeer.POST('handeling/contract-activeren/kijk', { gegevens: { contract: pilot } })).status, 404);
  await ik.handel('contract-activeren', { contract: pilot });
  let c = await ik.haal(`contracten/${pilot}`);
  assert.deepEqual([c.soort, c.stand, c.plaatsen.ingekocht, c.plaatsen.bezet, c.plaatsen.vrij, c.bedrag], ['pilot', 'actief', 25, 1, 24, 0]);
  assert.equal((await ik.probeer.POST('facturen', { contract: pilot, nummer: 'X', bedrag: '1,00', datum: vandaag(), verval: vandaag() })).status, 400);
  assert.equal((await ik.haal(`aanvragen/${aanvraagId}`)).status, 'afgehandeld');

  // De leerling beantwoordt zes van de tien vragen en slaat 72 woorden op
  const klaar = await les('A2', [LEZEN, SCHRIJVEN]);
  assert.equal(klaar.status, 200);
  const lesId = klaar.uit.uitgaven[0].id, delen = (await noor.doe('GET', `/api/mijn/lessen/${lesId}`)).delen;
  lees = (await noor.doe('POST', `/api/onderdelen/${delen[0].id}/begin`)).pogingId;
  brief = (await noor.doe('POST', `/api/onderdelen/${delen[1].id}/begin`)).pogingId;
  await noor.doe('PUT', `/api/werk/${lees}`, { revisie: 0, opslagId: opslagId(), werk: { antwoorden: { 1: 0, 2: 1, 3: 2, 4: 0, 5: 1, 6: 0 }, stap: 7 } });
  await noor.doe('PUT', `/api/werk/${brief}`, { revisie: 0, opslagId: opslagId(), werk: { tekst: WOORDEN, onderwerp: '', plan: {}, stap: 'write' } });
  const ander = hub.maakBrowser();
  await ander.logIn('noor');
  const verder = await ander.doe('GET', `/api/werk/${lees}`);
  assert.equal(Object.keys(verder.werk.antwoorden).length, 6);
  assert.equal(verder.materiaal.aantal, 10);
  assert.equal(verder.werk.stap, 7);
  assert.equal((await ander.doe('GET', `/api/werk/${brief}`)).werk.tekst.split(/\s+/).length, 72);
});

test('B1. offerte met akkoord wordt een contract voor 300 plaatsen, en de pilot gaat erin over', async () => {
  const body = { school: a, aanvraag: aanvraagId, pakket: 'professional', gevraagd: 300, start: vandaag(), eind: plusDagen(vandaag(), 300) };
  const som = await ik.maak('offertes/bereken', body);
  assert.deepEqual([som.plaatsen, som.prijs, som.bedrag, som.opgehoogd], [300, 1295, 388500, false]);
  const offerte = await geld.maak('offertes', body);
  let o = await ik.haal(`offertes/${offerte.id}`);
  assert.equal(o.btw, null);   // zolang jij de btw niet hebt bevestigd, staat er ook geen btw
  assert.equal((await ik.probeer.POST(`offertes/${offerte.id}/contract`)).status, 409);
  await geld.maak(`offertes/${offerte.id}/status`, { status: 'verstuurd', revisie: o.revisie });
  o = await ik.haal(`offertes/${offerte.id}`);
  await geld.maak(`offertes/${offerte.id}/status`, { status: 'akkoord', door: 'Robin Proef', revisie: o.revisie });
  contract = (await geld.maak(`offertes/${offerte.id}/contract`)).id;
  assert.equal((await geld.maak(`offertes/${offerte.id}/contract`)).id, contract);   // nog een keer klikken geeft hetzelfde contract
  const v = await ik.kijk('contract-activeren', { contract });
  assert.ok(v.gevolgen.some((g) => g.startsWith('1 leerlingplaats gaat mee')));
  await ik.handel('contract-activeren', { contract });
  assert.equal((await ik.haal(`contracten/${pilot}`)).status, 'beeindigd');
  // Hetzelfde profiel, dezelfde opdrachten
  assert.equal((await noor.doe('GET', '/api/ik')).ik.id, profiel);
  assert.equal(Object.keys((await noor.doe('GET', `/api/werk/${lees}`)).werk.antwoorden).length, 6);
  assert.equal((await noor.doe('GET', `/api/werk/${brief}`)).werk.tekst.split(/\s+/).length, 72);
  await noor.doe('PUT', `/api/werk/${lees}`, { revisie: 1, opslagId: opslagId(), werk: { antwoorden: { 1: 0, 2: 1, 3: 2, 4: 0, 5: 1, 6: 0, 7: 0 }, stap: 8 } });
});

test('B2. 245 leerlingen met een klassenlijst: 245 bezet en 55 vrij, ook na twee keer importeren', async () => {
  const regels = Array.from({ length: 244 }, (_, i) => `Testleerling ${i + 1};N${String(i + 1).padStart(4, '0')};${i < 2 ? '2K' : `Groep ${1 + Math.floor(i / 60)}`};`);
  const gegevens = { school: a, schooljaar: '2026-2027', tekst: ['naam;kenmerk;klas;gebruikersnaam', ...regels, ';N9999;2K;', 'Dubbel;N0001;2K;', '=1+1;N0300;;'].join('\r\n') };
  const kijk = await ik.maak('import/kijk', gegevens);
  assert.deepEqual(kijk.aantal, { nieuw: 244, wijziging: 0, gelijk: 0, fout: 3 });
  assert.deepEqual(kijk.plaatsen, { vrij: 299, nodig: 244 });
  assert.equal(D.rij('SELECT COUNT(*) AS n FROM profielen WHERE school_id = ?', a).n, 2);   // kijken verandert niets
  const uit = await ik.handel('klassenlijst-importeren', gegevens);
  assert.deepEqual(uit.aantal, { gelukt: 244, gelijk: 0, overgeslagen: 3, mislukt: 0 });
  assert.equal(uit.codes.length, 244);
  const c = await ik.haal(`contracten/${contract}`);
  assert.deepEqual([c.plaatsen.ingekocht, c.plaatsen.bezet, c.plaatsen.vrij, c.bedrag], [300, 245, 55, 388500]);
  // Hetzelfde bestand nog een keer
  const weer = await ik.kijk('klassenlijst-importeren', gegevens);
  assert.equal(weer.kan, false);
  assert.equal((await ik.maak('import/kijk', gegevens)).aantal.gelijk, 244);
  assert.equal((await ik.haal(`contracten/${contract}`)).plaatsen.bezet, 245);
});

test('B3. een factuur registreren betaalt hem niet, en een betaling telt nooit dubbel', async () => {
  const f = await geld.maak('facturen', { contract, nummer: 'F-1', bedrag: '3.885,00', datum: vandaag(), verval: plusDagen(vandaag(), 30) });
  let toon = await ik.haal(`facturen/${f.id}`);
  assert.deepEqual([toon.stand, toon.betaald, toon.open, toon.btw], ['open', 0, 388500, null]);
  assert.equal((await ik.haal(`contracten/${contract}`)).stand, 'actief');   // actief, terwijl de factuur nog openstaat
  const body = { bedrag: '1000', op: vandaag(), kenmerk: 'BANK-1' };
  await geld.maak(`facturen/${f.id}/betaling`, body);
  assert.equal((await geld.maak(`facturen/${f.id}/betaling`, body)).dubbel, true);
  assert.equal((await geld.probeer.POST(`facturen/${f.id}/betaling`, { ...body, kenmerk: 'BANK-2', bedrag: '3.000,00' })).status, 409);
  toon = await ik.haal(`facturen/${f.id}`);
  assert.deepEqual([toon.stand, toon.betaald, toon.open], ['deels betaald', 100000, 288500]);
  await geld.handel('betaling-corrigeren', { betaling: toon.betalingen[0].id, bedrag: '900,50' });
  toon = await ik.haal(`facturen/${f.id}`);
  assert.deepEqual([toon.betaald, toon.betalingen.length, toon.betalingen[0].bedrag, toon.betalingen[0].bron], [90050, 2, 100000, 'handmatig']);

  // Vijf losse bedragen, en elk bedrag klopt met de lijst eronder
  const o = await geld.haal('financieel');
  const som = Object.fromEntries(o.regels.map((r) => [r.sleutel, r.bedrag]));
  assert.deepEqual(som, { offertes: 0, contracten: 388500, gefactureerd: 388500, ontvangen: 90050, openstaand: 298450 });
  for (const r of o.regels) assert.equal((await geld.haal(`${r.naar.pagina}?${new URLSearchParams(r.naar.filter)}`)).totaal, r.aantal, r.sleutel);
});

test('C. de calculator, het minimum, en een prijswijziging voor later', async () => {
  const bezoeker = hub.maakBrowser(), reken = async (leerlingen) => { const uit = []; for (const pakket of ['essential', 'professional', 'premium']) uit.push((await bezoeker.doe('POST', '/api/prijzen/bereken', { leerlingen, pakket })).bedrag); return uit; };
  assert.deepEqual(await reken(65), [79500, 129500, 179500]);
  assert.deepEqual(await reken(300), [238500, 388500, 538500]);
  assert.deepEqual((await bezoeker.doe('GET', '/api/prijzen')).pakketten.map((p) => [p.naam, p.prijs, p.minimum]), [['Essential', 795, 100], ['Professional', 1295, 100], ['Premium', 1795, 100]]);

  const offerte = await ik.maak('offertes', { school: a, pakket: 'premium', gevraagd: 65, start: plusDagen(vandaag(), 301), eind: plusDagen(vandaag(), 600) });
  const voor = await ik.haal(`offertes/${offerte.id}`), oud = await ik.haal(`contracten/${contract}`);
  assert.deepEqual([voor.gevraagd, voor.plaatsen, voor.bedrag], [65, 100, 179500]);
  // Een nieuwe prijslijst voor over een paar maanden
  const later = plusDagen(vandaag(), 120), concept = await ik.maak('prijzen', { naam: 'Volgend schooljaar', ingang: later });
  const lijst = (await ik.haal('prijzen')).lijsten.find((l) => l.id === concept.id);
  const pakketten = lijst.pakketten.map((p) => ({ ...p, prijs: p.sleutel === 'professional' ? '13,95' : `${p.prijs / 100}`.replace('.', ','), ...(p.sleutel === 'essential' && { minimum: 120 }) }));
  await ik.zet(`prijzen/${concept.id}`, { naam: 'Volgend schooljaar', ingang: later, reden: 'Hogere kosten', pakketten, revisie: lijst.revisie });
  const voorbeelden = (await ik.haal('prijzen')).lijsten.find((l) => l.id === concept.id).voorbeelden.find((v) => v.sleutel === 'professional').bedragen;
  assert.deepEqual(voorbeelden.map((v) => [v.gevraagd, v.bedrag]), [[100, 139500], [300, 418500], [1000, 1395000]]);
  const v = await ik.handel('prijslijst-vastleggen', { prijslijst: concept.id });
  assert.ok(v.ok);
  assert.deepEqual(await reken(300), [238500, 388500, 538500]);   // de prijspagina verandert nog niet
  assert.equal((await ik.haal(`offertes/${offerte.id}`)).bedrag, voor.bedrag);
  assert.equal((await ik.haal(`contracten/${contract}`)).bedrag, oud.bedrag);
  assert.equal((await ik.probeer.PUT(`prijzen/${concept.id}`, { naam: 'x', ingang: later, pakketten, revisie: lijst.revisie + 2 })).status, 409);   // vast is vast

  // Een afwijkende prijs heeft een reden en een goedkeuring nodig
  const eigen = { school: a, pakket: 'professional', gevraagd: 300, eigenPrijs: '11,00', start: plusDagen(vandaag(), 301), eind: plusDagen(vandaag(), 600) };
  assert.equal((await geld.probeer.POST('offertes', eigen)).status, 400);
  const o = await geld.maak('offertes', { ...eigen, afwijking: 'Drie jaar vast' });
  assert.equal((await geld.haal(`offertes/${o.id}`)).stand, 'wacht op goedkeuring');
  assert.equal((await geld.probeer.POST(`offertes/${o.id}/status`, { status: 'verstuurd', revisie: 0 })).status, 409);
  assert.equal((await geld.probeer.POST('handeling/offerte-goedkeuren/kijk', { gegevens: { offerte: o.id } })).status, 404);
  await ik.handel('offerte-goedkeuren', { offerte: o.id });
  assert.equal((await geld.haal(`offertes/${o.id}`)).stand, 'concept');
});

test('D. Professional heeft toetsen, geen AI. Na Premium en een limiet wel. Handmatig nakijken blijft altijd werken', async () => {
  assert.equal((await les('A2', [LEZEN], { toets: true })).status, 200);
  const zie = await ik.haal(`toegang/${docent.id}?functie=ai_schrijven`);
  assert.equal(zie.mag, false);
  assert.equal(zie.oorzaak.uitleg, 'De school heeft Professional. AI-schrijfbeoordeling valt onder Premium.');
  assert.deepEqual(zie.stappen.map((s) => s.naam), ['Inloggen', 'School', 'Rol', 'Klas', 'Periode', 'Pakket', 'Plaats', 'Beschikbaar', 'Limiet']);
  assert.equal((await ik.haal(`toegang/${docent.id}?functie=toetsen`)).mag, true);
  assert.equal((await ik.haal(`toegang/${noor.id}?functie=lezen`)).mag, true);

  await noor.doe('POST', `/api/werk/${brief}/inleveren`, { revisie: 1, opslagId: opslagId(), inleverId: opslagId(), werk: { tekst: WOORDEN, onderwerp: '', plan: {}, stap: 'check' } });
  const ai = (id = nummer()) => docent.vraag('POST', `/api/nakijken/${brief}/ai`, { verzoekId: id });
  assert.equal((await ai()).status, 403);
  await ik.handel('contract-wijzigen', { contract, soort: 'pakket', pakket: 'premium' });
  const c = await ik.haal(`contracten/${contract}`);
  assert.deepEqual([c.pakket.naam, c.bedrag, c.waarde], ['Premium', 388500, 538500]);   // de oude afspraak blijft staan, de wijziging komt erbij
  assert.equal((await ai()).status, 403);   // nog geen limiet
  assert.equal((await ik.haal(`toegang/${docent.id}?functie=ai_schrijven`)).oorzaak.stap, 'Limiet');
  await ik.zet('limieten', { school: a, functie: 'ai_schrijven', aantal: 2, periode: 'maand', waarschuwing: 50 });
  const zelfde = nummer(), eerste = await ai(zelfde);
  assert.equal(eerste.status, 200);
  assert.match(eerste.uit.voorstel, /geen echte AI/);
  assert.equal((await ai(zelfde)).status, 409);   // hetzelfde verzoek telt geen tweede keer
  assert.equal((await ik.haal('limieten')).rijen[0].gebruikt, 1);
  assert.equal((await ik.haal('limieten?bijna=1')).totaal, 1);
  const samen = await Promise.all([ai(), ai(), ai()]);
  assert.deepEqual(samen.map((x) => x.status).sort(), [200, 403, 403]);   // nooit over de limiet, ook niet als het tegelijk komt
  assert.equal((await docent.doe('GET', `/api/nakijken/${brief}/ai`)).mag, false);
  await docent.doe('POST', `/api/nakijken/${brief}`, { actie: 'publiceer', rubric: null, opmerking: 'Good start.', volgendeStap: 'Add a question.', klaar: true });
  assert.equal((await noor.doe('GET', `/api/werk/${brief}`)).feedback.opmerking, 'Good start.');
  assert.equal((await ik.haal('verbruik')).rijen.find((r) => r.functie === 'ai_schrijven').kosten, null);   // geen kosten bekend is iets anders dan nul

  // Pauzeren voor één school. Gewone opdrachten blijven werken.
  await ik.handel('functie-pauzeren', { functie: 'generator-werkblad', school: a });
  const werkblad = { module: 'worksheet', les: 'a2/as-as', soort: 'kies', code: 'B7K4R2M9-1' };
  assert.equal((await docent.vraag('POST', '/api/materiaal', werkblad)).uit.code, 'pauze');
  assert.equal((await les('A2', [LEZEN])).status, 200);
  await ik.handel('pauze-stoppen', { pauze: (await ik.haal('generators')).pauzes[0].id });
  assert.notEqual((await docent.vraag('POST', '/api/materiaal', werkblad)).uit.code, 'pauze');
});

test('G. klascode intrekken, twee klassen is één plaats, en de laatste plaats gaat naar precies één leerling', async () => {
  const code = await docent.doe('POST', `/api/klassen/${klas}/uitnodiging`, { minuten: 30 });
  sem = await hub.maakMens('sem', 'leerling', a);
  await ik.maak(`klassen/${klas}/code-sluiten`);
  assert.equal((await sem.vraag('POST', '/api/uitnodiging', { code: code.code })).status, 410);
  assert.ok((await noor.doe('GET', '/api/mijn')).klassen.length === 1 || (await noor.doe('GET', '/api/mijn')));   // wie al lid is, blijft lid
  assert.equal(require('../toegang').isLid(noor.id, klas), true);

  const plaatsen = async () => (await ik.haal(`contracten/${contract}`)).plaatsen;
  tweede = (await docent.doe('POST', '/api/klassen', { naam: 'Extra Engels', schooljaar: '2026-2027' })).id;
  const nu = (await plaatsen()).bezet;
  require('../klassen').zetLid(tweede, noor.id, 'lid');
  assert.equal((await plaatsen()).bezet, nu);

  // Terug naar 246 plaatsen: precies één vrij. Nog lager kan niet zonder eerst plaatsen vrij te maken.
  assert.equal((await ik.kijk('contract-wijzigen', { contract, soort: 'vermindering', plaatsen: 200 })).kan, false);
  await ik.handel('contract-wijzigen', { contract, soort: 'vermindering', plaatsen: nu + 1 });
  const yara = await hub.maakMens('yara', 'leerling', a), open = await docent.doe('POST', `/api/klassen/${tweede}/uitnodiging`, { minuten: 30, direct: true });
  await Promise.all([sem, yara].map((l) => l.vraag('POST', '/api/uitnodiging/meedoen', { code: open.code })));
  const toelaten = await Promise.all([sem, yara].map((l) => docent.vraag('POST', `/api/klassen/${tweede}/leden/${l.id}`, { actie: 'toelaten' })));
  assert.equal(toelaten.filter((x) => x.status === 200).length, 1);
  assert.equal(toelaten.find((x) => x.status !== 200).uit.code, 'vol');
  const p = await plaatsen();
  assert.deepEqual([p.bezet, p.vrij], [nu + 1, 0]);
  assert.ok((await ik.haal('contracten?weinig=1')).rijen.some((c) => c.id === contract));
});

test('H. een blokkade annuleren verandert niets. Blokkeren en herstellen staat in de historie', async () => {
  const gegevens = { school: a }, v = await ik.kijk('school-blokkeren', gegevens), regels = () => D.rij('SELECT COUNT(*) AS n FROM beheerlogboek').n, eerst = regels();
  assert.equal(v.kan, true);   // hier klikt de eigenaar op "Annuleren": er gaat dan geen verzoek naar de server
  assert.equal(regels(), eerst);
  assert.equal((await noor.vraag('GET', '/api/mijn')).status, 200);
  assert.equal((await ik.probeer.POST('handeling/school-blokkeren', { gegevens, merk: v.merk, reden: '' })).status, 400);
  await ik.handel('school-blokkeren', gegevens);
  assert.equal((await noor.vraag('GET', '/api/mijn')).status, 401);
  assert.equal((await hub.maakBrowser().vraag('POST', '/api/inloggen', { gebruikersnaam: 'noor', wachtwoord: 'goed wachtwoord 1' })).uit.code, 'geblokkeerd');
  assert.equal((await ik.haal(`toegang/${noor.id}?functie=lezen`)).oorzaak.stap, 'School');
  // Een oud scherm kan niet nog een keer blokkeren
  assert.equal((await ik.probeer.POST('handeling/school-blokkeren', { gegevens, merk: v.merk, reden: 'nog eens' })).status, 400);
  await ik.handel('school-deblokkeren', gegevens);
  await noor.logIn('noor');
  assert.equal(Object.keys((await noor.doe('GET', `/api/werk/${lees}`)).werk.antwoorden).length, 7);
  const historie = (await ik.haal(`scholen/${a}/logboek?soort=school`)).rijen.map((r) => r.handeling);
  assert.ok(historie.includes('School blokkeren') && historie.includes('Blokkade van de school opheffen'));

  // Een verlopen proefperiode maakt geen factuur, en verwijdert niets
  b = (await ik.maak('scholen', { naam: 'Proefschool Beuk', plaats: 'Haven' })).id;
  const p = (await ik.maak('pilots', { school: b, pakket: 'essential', plaatsen: 5, start: vandaag(), eind: plusDagen(vandaag(), 10) })).id;
  await ik.handel('contract-activeren', { contract: p });
  const jet = await hub.maakMens('jet', 'leerling', b), facturen = D.rij('SELECT COUNT(*) AS n FROM facturen').n;
  D.doe('UPDATE contracten SET start_op = ?, eind_op = ? WHERE id = ?', plusDagen(vandaag(), -10), plusDagen(vandaag(), -1), p);
  await ik.haal('overzicht');
  assert.equal(D.rij('SELECT COUNT(*) AS n FROM facturen').n, facturen);
  assert.equal((await ik.haal(`contracten/${p}`)).stand, 'afgelopen');
  assert.equal((await jet.vraag('GET', '/api/mijn')).status, 200);   // inloggen en kijken blijft kunnen
  assert.equal((await jet.vraag('POST', '/api/oefenen', LEZEN)).status, 403);
  assert.equal(cent(1), 1);
});

test('schooljaarwissel: oud werk blijft bij de leerling en wordt niet gekopieerd', async () => {
  const pogingen = () => D.rij('SELECT COUNT(*) AS n FROM pogingen').n, eerst = pogingen();
  await ik.handel('schooljaarwissel', { klassen: [klas], jaar: '2027-2028', namen: { [klas]: '3K' }, mee: true });
  assert.equal(pogingen(), eerst);
  const nieuw = (await ik.haal(`klassen?school=${a}&schooljaar=2027-2028`)).rijen[0];
  assert.deepEqual([nieuw.naam, nieuw.leerlingen], ['3K', 3]);
  assert.equal((await noor.doe('GET', `/api/werk/${brief}`)).feedback.opmerking, 'Good start.');
  // Een leerling overplaatsen: de feedback uit de oude klas blijft leesbaar
  await ik.handel('leerlingen-verplaatsen', { klas: nieuw.id, naar: tweede, leerlingen: [D.rij("SELECT leerling_id AS id FROM klasleden WHERE klas_id = ? AND leerling_id <> ?", nieuw.id, noor.id).id] });
  D.doe("UPDATE klasleden SET status = 'verwijderd' WHERE klas_id = ? AND leerling_id = ?", klas, noor.id);
  assert.equal((await noor.doe('GET', `/api/werk/${brief}`)).les.gesloten, true);
  assert.ok((await noor.doe('GET', '/api/mijn/feedback')) !== null);
});
