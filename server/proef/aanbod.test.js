'use strict';

// Tests voor "Toegang & aanbod": gratis lessen, pakketten, tijdelijke acties, gratis accounts en de controle op de server.
// De nummers 2 tot en met 6 zijn de situaties uit de opdracht. Situatie 1 (een cijfer berekenen) staat in cijfer.test.js.

const { start } = require('./admin-omgeving');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const website = path.join(__dirname, '../..');
const UUR = 3600000, DAG = 24 * UUR, echt = Date.now;
let hub, D, R, ik, red, a, b, c, essential, professional, premium, zonder, noor, vreemd, klas, les, les2, leerblad, docentblad, bezoeker, school;

// Een andere tijd op de server, zonder te wachten. De inlogsessies merken hier niets van.
const opTijd = async (t, werk) => { Date.now = () => t; try { return await werk(); } finally { Date.now = echt; } };
const lokaal = (t) => require('../tijd').naarLokaal(t, 'Europe/Amsterdam');
const regelVan = (sleutel) => ik.haal(`aanbod/onderdeel?${new URLSearchParams({ sleutel })}`);
const wijzig = async (sleutel, regel, extra = {}) => { const { regel: nu } = await regelVan(sleutel); return ik.handel('toegang-wijzigen', { sleutel, regel: { ...nu, ...regel }, revisie: nu.revisie, ...extra }); };
const herstel = async (sleutel, nr) => ik.handel('toegang-herstellen', { sleutel, ...(nr && { nr }) });
const stand = async (mens, adres) => (await mens.vraag('GET', adres)).status;
const pagina = async (mens, adres) => { const uit = await fetch(hub.adres + adres, { redirect: 'manual', headers: { cookie: [...(mens?.koekjes ?? [])].map(([n, w]) => `${n}=${w}`).join('; ') } }); return { status: uit.status, tekst: await uit.text(), bewaar: uit.headers.get('cache-control'), etag: uit.headers.get('etag'), naar: uit.headers.get('location') }; };
const gratis = async (mens = bezoeker) => (await mens.doe('GET', '/api/gratis')).onderdelen;
const vraag = (goed, i) => ({ id: `v-${i}`, soort: 'kies', vraag: `Question number ${i} about the ferry?`, opties: ['One.', 'Two.', 'Three.'], goed, uitleg: `Look at sentence ${i}.`, punten: 1, doel: 'Finding information' });
const WERK = { vorm: 'lezen', leerdoel: 'I can find details in a short text.', instructie: 'Read the text and answer the questions.', vaardigheden: ['Lezen'], onderwerp: 'A trip by ferry', docent: 'GEHEIM VOOR DE DOCENT', tekst: { kop: 'The early ferry', genre: 'Story', inhoud: 'Mina takes the first ferry.\n\nIt is still dark outside.' }, vragen: [vraag(1, 1), vraag(2, 2), vraag(0, 3)], punten: 3 };

async function upload(naam, doelgroep) {
  const bron = path.join(website, 'werkbladen/a1/a-an/01-regelkaart.pdf');
  const antwoord = await fetch(`${hub.adres}/api/beheer/bestanden?${new URLSearchParams({ naam, doelgroep })}`, { method: 'POST', body: Buffer.concat([fs.readFileSync(bron), Buffer.from('')]), headers: { 'content-type': 'application/octet-stream', 'x-english-hub': '1', cookie: [...ik.koekjes].map(([n, w]) => `${n}=${w}`).join('; ') } });
  return (await antwoord.json());
}
async function maakLes(titel, werk = {}) {
  const { categorieen } = await ik.haal('bibliotheek-keuzes'), { id } = await ik.maak('bibliotheek', { titel, categorie: categorieen[0].id, niveau: 'B1', vorm: 'lezen' }), nu = await ik.haal(`bibliotheek/${id}`);
  await ik.zet(`bibliotheek/${id}`, { titel, categorie: nu.categorieId, niveau: 'B1', volgorde: 0, werk: { ...nu.werk, ...WERK, ...werk }, revisie: nu.revisie });
  return id;
}
const versieVan = (id) => D.rij('SELECT versie_id AS v FROM bibliotheek WHERE id = ?', id).v;
const zetKlaar = async (docent, klasId, versie) => {
  const m = await docent.doe('POST', '/api/materiaal', { module: 'library', versie });
  const l = await docent.doe('POST', '/api/lessen', { titel: 'The early ferry', leerdoel: 'I can read.', instructie: 'Read.', niveau: 'B1', varianten: [{ naam: 'Everyone', niveau: 'B1', onderdelen: [{ materiaalId: m.id, verplicht: true }] }] });
  return docent.doe('POST', `/api/lessen/${l.id}/klaarzetten`, { doelen: [{ variant: l.varianten[0].id, klasId, soort: 'klas' }], wanneer: 'nu', vrijgave: 'direct' });
};

before(async () => {
  hub = await start();
  D = require('../database');
  R = require('../admin/toegangsregels');
  ik = await hub.maakEigenaar('eigenaar');
  red = await hub.maakMedewerker('rowan', 'redacteur', [{ recht: 'redactie' }, { recht: 'publicatie' }]);
  const { vandaag, plusDagen } = require('../admin/basis');
  const maakSchool = async (naam, pakket) => {
    const { id } = await ik.maak('scholen', { naam, plaats: 'Oefenstad', soort: 'vmbo', tochNieuw: true });
    if (pakket) { const { id: pilot } = await ik.maak('pilots', { school: id, pakket, plaatsen: 10, start: vandaag(), eind: plusDagen(vandaag(), 60), groep: '3K' }); await ik.handel('contract-activeren', { contract: pilot }); }
    return id;
  };
  [a, b, c, school] = [await maakSchool('School Essential (verzonnen)', 'essential'), await maakSchool('School Professional (verzonnen)', 'professional'), await maakSchool('School Premium (verzonnen)', 'premium'), await maakSchool('School zonder licentie (verzonnen)')];
  [essential, professional, premium, zonder] = [await hub.maakMens('docent.een', 'docent', a), await hub.maakMens('docent.twee', 'docent', b), await hub.maakMens('docent.drie', 'docent', c), await hub.maakMens('docent.vier', 'docent', school)];
  [noor, vreemd] = [await hub.maakMens('noor', 'leerling', b), await hub.maakMens('vreemd', 'leerling', a)];
  klas = (await ik.maak('klassen', { school: b, naam: '3K', schooljaar: '2026-2027', docent: professional.id })).id;
  require('../klassen').zetLid(klas, noor.id, 'lid');
  [leerblad, docentblad] = [await upload('Ferry worksheet.pdf', 'leerling'), await upload('Ferry answers.pdf', 'docent')];
  les = await maakLes('The early ferry', { bestanden: [leerblad.id, docentblad.id] });
  les2 = await maakLes('The late ferry', { onderwerp: 'Another trip' });
  for (const id of [les, les2]) await ik.handel('les-publiceren', { les: id });
  bezoeker = hub.maakBrowser();
});
after(() => { Date.now = echt; return hub.sluit(); });

test('A1. Grade Studio: de naam is te veranderen, rekenen kan zonder account, en wat er nog niet is, krijgt geen knop', async () => {
  const [g] = await gratis();
  assert.deepEqual([g.sleutel, g.naam, g.toegang, g.nog, g.knop], ['tool:grade-berekenen', 'Grade Studio', 'open', false, 'Bereken je cijfer']);
  assert.equal((await gratis()).find((x) => x.sleutel === 'tool:grade-normering')?.nog, true);
  await wijzig('tool:grade-berekenen', { naam: 'Cijferstudio' });
  assert.equal((await gratis())[0].naam, 'Cijferstudio');
  assert.equal((await bezoeker.doe('GET', '/api/website')).gradeStudio, 'Cijferstudio');
  await herstel('tool:grade-berekenen');
  assert.equal((await bezoeker.doe('GET', '/api/website')).gradeStudio, 'Grade Studio');
  assert.deepEqual([(await pagina(null, '/tools/grade-studio')).naar, (await pagina(null, '/grade-studio.html')).status], ['/grade-studio.html', 200]);
  // Berekenen en bewaren zijn twee aparte instellingen
  await wijzig('tool:grade-normering', { normaal: 'professional' });
  assert.equal((await gratis()).some((x) => x.sleutel === 'tool:grade-normering'), false);
  assert.equal((await gratis())[0].toegang, 'open');
  await herstel('tool:grade-normering');
});

test('A2. een gratis account: geen klas, geen cijferlijst, geen rechten, geen leerlingplaats', async () => {
  const telling = () => ['plaatsen', 'contracten', 'offertes', 'facturen', 'profielen'].map((t) => D.rij(`SELECT COUNT(*) AS n FROM ${t}`).n).join();
  const voor = telling(), mens = hub.maakBrowser(), body = { gebruikersnaam: 'losse.docent', wachtwoord: 'mijn boot is blauw', soort: 'docent', akkoord: true };
  for (const [fout, code] of [[{ akkoord: false }, 400], [{ soort: 'beheerder' }, 400], [{ wachtwoord: 'kort' }, 400], [{ gebruikersnaam: 'noor' }, 409]]) assert.equal((await mens.vraag('POST', '/api/account', { ...body, ...fout })).status, code, JSON.stringify(fout));
  const { rol, code } = await mens.doe('POST', '/api/account', body);
  assert.deepEqual([rol, /^[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(code), telling()], ['persoonlijk', true, voor]);
  const { ik: wie } = await mens.doe('GET', '/api/ik');
  assert.deepEqual([wie.rol, wie.school, wie.beheer, wie.beheerder], ['persoonlijk', '', false, false]);
  for (const adres of ['/api/klassen', `/api/klassen/${klas}`, '/api/lessen', '/api/bibliotheek', '/api/mijn', '/api/mijn/voortgang', '/api/mededelingen', '/api/school', '/api/vragen', '/api/materiaal/keuzes?module=grammar&id=a2/as-as', '/api/beheer/start', '/api/beheer/aanbod']) assert.equal(await stand(mens, adres), 404, adres);
  assert.equal((await mens.vraag('POST', '/api/oefenen', { module: 'library', versie: versieVan(les) })).status, 404);

  // Favorieten: alleen wat gratis is
  assert.equal((await mens.vraag('PUT', '/api/favorieten', { sleutel: `les:${les}`, aan: true })).status, 404);
  await mens.doe('PUT', '/api/favorieten', { sleutel: 'verzameling:grammar', aan: true });
  assert.deepEqual((await mens.doe('GET', '/api/account')).favorieten.map((f) => f.sleutel), ['verzameling:grammar']);
  assert.equal((await noor.vraag('PUT', '/api/favorieten', { sleutel: 'verzameling:grammar', aan: true })).status, 404);

  // Wachtwoord vergeten: de herstelcode werkt één keer, en geeft meteen een nieuwe
  const ander = hub.maakBrowser(), nieuw = await ander.doe('POST', '/api/activeren', { gebruikersnaam: 'losse.docent', code, wachtwoord: 'mijn fiets is rood' });
  assert.ok(nieuw.code && nieuw.code !== code);
  assert.equal((await ander.vraag('POST', '/api/activeren', { gebruikersnaam: 'losse.docent', code, wachtwoord: 'nog een keer dan' })).status, 400);
  assert.equal(await stand(mens, '/api/account'), 401, 'op het andere apparaat ben je uitgelogd');

  // De eigenaar kan het account zien en blokkeren. Rechten geven kan niet.
  const { rijen: [rijtje] } = await ik.haal('gratis-accounts');
  assert.deepEqual([rijtje.gebruikersnaam, rijtje.soort], ['losse.docent', 'docent']);
  assert.equal((await ik.probeer.GET('medewerkers-zoeken?naam=losse.docent')).status, 404);
  await ik.handel('gratis-account-blokkeren', { gebruiker: rijtje.id });
  assert.equal(await stand(ander, '/api/account'), 401);
  assert.equal((await ander.vraag('POST', '/api/inloggen', { gebruikersnaam: 'losse.docent', wachtwoord: 'mijn fiets is rood' })).status, 403);
  await ik.handel('gratis-account-openen', { gebruiker: rijtje.id });
  await ander.doe('POST', '/api/inloggen', { gebruikersnaam: 'losse.docent', wachtwoord: 'mijn fiets is rood' });
  assert.equal((await ander.vraag('DELETE', '/api/account', { wachtwoord: 'fout' })).status, 400);
  await ander.doe('DELETE', '/api/account', { wachtwoord: 'mijn fiets is rood' });
  assert.equal(D.rij('SELECT COUNT(*) AS n FROM persoonlijk').n + D.rij('SELECT COUNT(*) AS n FROM favorieten').n, 0);
});

test('A3. één les gratis: alleen die les is open. Een tweede les, de antwoorden en de bijlage blijven dicht', async () => {
  assert.equal((await gratis()).some((x) => x.soort === 'les'), false);
  for (const id of [les, les2]) assert.equal((await bezoeker.vraag('GET', `/api/gratis/les/${id}`)).status, 403);
  const kijk = await ik.kijk('toegang-wijzigen', { sleutel: `les:${les}`, regel: { normaal: 'open' }, revisie: 0 });
  assert.ok(kijk.knop === 'Wijziging publiceren' && kijk.gevolgen.some((g) => g.includes('Iedereen op internet')) && kijk.gevolgen.some((g) => g.includes('gaan niet mee')));
  await wijzig(`les:${les}`, { normaal: 'open' });

  assert.deepEqual((await gratis()).filter((x) => x.soort === 'les').map((x) => [x.naam, x.toegang]), [['The early ferry', 'open']]);
  const uit = await bezoeker.vraag('GET', `/api/gratis/les/${les}`);
  assert.equal(uit.status, 200);
  assert.deepEqual(uit.uit.bestanden, []);
  assert.equal(/GEHEIM|"goed"|Look at sentence|sleutel/.test(uit.tekst), false, 'geen antwoorden, uitleg of docentnotities');
  assert.equal(uit.uit.inhoud.vragen.length, 3);
  assert.equal(await stand(bezoeker, `/api/gratis/les/${les2}`), 403);
  assert.equal(await stand(bezoeker, '/api/gratis/les/bestaat-niet'), 404);
  for (const id of [leerblad.id, docentblad.id]) assert.equal(await stand(bezoeker, `/api/bestand/${id}`), 401);
  const materiaal = D.rij("SELECT id FROM materiaal WHERE module = 'library'")?.id;
  if (materiaal) assert.equal(await stand(bezoeker, `/api/materiaal/${materiaal}`), 401);

  // Nakijken: alleen wat is ingevuld, en er wordt niets bewaard
  const tellen = () => ['pogingen', 'materiaal', 'beheerlogboek', 'tempo'].map((t) => D.rij(`SELECT COUNT(*) AS n FROM ${t}`).n).join(), voor = tellen();
  const na = await bezoeker.vraag('POST', `/api/gratis/les/${les}/nakijken`, { antwoorden: { 1: 1, 2: 0 } });
  assert.deepEqual([na.uit.vragen, na.uit.goed, na.uit.ingevuld, na.uit.totaal, tellen()], [{ 1: { goed: true, uitleg: ['Look at sentence 1.'] }, 2: { goed: false, uitleg: ['Look at sentence 2.'] } }, 1, 2, 3, voor]);

  // Een docent zonder licentie mag de les bekijken, maar krijgt geen antwoorden
  const l = (await zonder.doe('GET', '/api/bibliotheek')).lessen.find((x) => x.id === les);
  assert.deepEqual([l.open, l.docent, l.bestanden, l.dicht.map((d) => d.naam)], [true, undefined, [], ['Ferry worksheet.pdf']]);

  // Het leerlingbestand kun je los vrijgeven. Het docentbestand nooit.
  await wijzig(`bestand:${leerblad.groep}`, { normaal: 'open' });
  assert.equal((await fetch(`${hub.adres}/api/bestand/${leerblad.id}`)).status, 200);
  assert.deepEqual((await bezoeker.doe('GET', `/api/gratis/les/${les}`)).bestanden.map((x) => x.naam), ['Ferry worksheet.pdf']);
  assert.equal((await ik.probeer.POST('handeling/toegang-wijzigen/kijk', { gegevens: { sleutel: `bestand:${docentblad.groep}`, regel: { normaal: 'open' }, revisie: 0 } })).status, 400);
  await herstel(`bestand:${leerblad.groep}`);
  assert.equal(await stand(bezoeker, `/api/bestand/${leerblad.id}`), 401);

  // Niet in het menu is iets anders dan niet gratis
  await wijzig(`les:${les}`, { menu: false });
  assert.deepEqual([(await gratis()).some((x) => x.soort === 'les'), await stand(bezoeker, `/api/gratis/les/${les}`)], [false, 200]);
  // Een concept is nergens openbaar, ook niet met de regel "gratis"
  await ik.handel('les-terugtrekken', { les });
  assert.equal(await stand(bezoeker, `/api/gratis/les/${les}`), 404);
  await ik.handel('les-publiceren', { les });
  await wijzig(`les:${les}`, { normaal: 'essential', menu: true });
});

test('A4. een week gratis: het begin, het einde, terugdraaien, en wat er in de klas gebeurt', async () => {
  const nu = echt(), van = Math.ceil((nu + DAG) / 60000) * 60000, tot = van + 7 * DAG;
  await wijzig(`les:${les}`, { normaal: 'professional' });
  await wijzig(`les:${les}`, { tijdelijk: 'open', van: lokaal(van), tot: lokaal(tot) }, { notitie: 'Actieweek' });
  const open = (t) => opTijd(t, () => stand(bezoeker, `/api/gratis/les/${les}`));
  assert.deepEqual([await open(van - 1), await open(van), await open(tot - 1), await open(tot)], [403, 200, 200, 403]);
  assert.deepEqual([(await opTijd(van, () => gratis())).find((x) => x.soort === 'les')?.tot, (await opTijd(tot, () => gratis())).some((x) => x.soort === 'les')], [tot, false]);

  // De docent met een licentie heeft de les de hele tijd. Een leerling die ermee werkt, houdt zijn werk en zijn bestand.
  const { uitgaven: [uitgave] } = await zetKlaar(professional, klas, versieVan(les)), { delen } = (await noor.doe('GET', `/api/mijn/lessen/${uitgave.id}`)).les ?? await noor.doe('GET', `/api/mijn/lessen/${uitgave.id}`);
  const onderdeel = delen?.[0]?.id ?? D.rij('SELECT o.id FROM onderdelen o JOIN varianten v ON v.id = o.variant_id WHERE v.uitgave_id = ?', uitgave.id).id;
  const { pogingId } = await noor.doe('POST', `/api/onderdelen/${onderdeel}/begin`);
  await noor.doe('PUT', `/api/werk/${pogingId}`, { revisie: 0, opslagId: '11111111-1111-4111-8111-111111111111', werk: { antwoorden: { 1: 1 }, stap: 2 } });
  assert.equal(await stand(noor, `/api/bestand/${leerblad.id}`), 200);
  await wijzig(`les:${les}`, { normaal: 'premium', tijdelijk: null, van: null, tot: null });
  await wijzig(`bestand:${leerblad.groep}`, { normaal: 'premium' });
  await opTijd(tot + DAG, async () => {
    const werk = await noor.doe('GET', `/api/werk/${pogingId}`);
    assert.deepEqual([werk.werk.antwoorden[1], werk.materiaal.bestanden.length], [1, 1]);
    assert.equal(await stand(noor, `/api/bestand/${leerblad.id}`), 200);
    assert.equal(await stand(noor, `/api/bestand/${docentblad.id}`), 404);
    assert.equal(await stand(vreemd, `/api/bestand/${leerblad.id}`), 404);
  });
  // De les hoorde bij Professional toen het contract al liep. Die afspraak gaat voor. Een school met Essential had hem niet.
  assert.equal((await professional.doe('GET', '/api/bibliotheek')).lessen.find((x) => x.id === les).open, true);
  const uitleg = await ik.haal(`aanbod/controle?${new URLSearchParams({ sleutel: `les:${les}`, wie: 'docent.twee' })}`);
  assert.ok(uitleg.mag && uitleg.uitslag.includes('bestaande afspraak') && uitleg.stappen.some((s) => s.naam === 'Bestaande afspraak'));

  // Terugdraaien: één stap, en een oudere stap uit de geschiedenis
  const { geschiedenis } = await regelVan(`les:${les}`);
  assert.deepEqual([geschiedenis[1].notitie, geschiedenis[1].door, geschiedenis[1].verschil[0][0]], ['Actieweek', 'eigenaar Proef', 'Tijdelijk gratis']);
  await herstel(`les:${les}`);
  let r = await regelVan(`les:${les}`);
  assert.deepEqual([r.regel.normaal, r.regel.tijdelijk, r.regel.tot], ['professional', 'open', lokaal(tot)]);
  await herstel(`les:${les}`, geschiedenis.at(-1).nr);
  r = await regelVan(`les:${les}`);
  assert.deepEqual([r.regel.normaal, r.regel.tijdelijk, r.geschiedenis.length], ['essential', null, geschiedenis.length + 2]);
  await herstel(`bestand:${leerblad.groep}`);

  // Dit kan niet: een einde voor het begin, een einde in het verleden, of een actie die niets ruimer maakt
  for (const regel of [{ tijdelijk: 'open', van: lokaal(tot), tot: lokaal(van) }, { tijdelijk: 'open', van: '', tot: lokaal(nu - DAG) }, { tijdelijk: 'open', van: '', tot: '' }, { normaal: 'account', tijdelijk: 'account', van: '', tot: lokaal(tot) }]) assert.equal((await ik.probeer.POST('handeling/toegang-wijzigen/kijk', { gegevens: { sleutel: `les:${les}`, regel: { ...r.regel, ...regel }, revisie: r.regel.revisie } })).status, 400, JSON.stringify(regel));
});

test('A5. Essential, Professional en Premium: gewone oefenvragen, een toets en AI', async () => {
  const Functies = require('../admin/functies'), mag = (mens, functie) => Functies.loop(mens.id, functie, { alles: true });
  for (const functie of ['lessen', 'opdrachten', 'feedback', 'voortgang']) assert.equal(mag(essential, functie).stappen.find((s) => s.naam === 'Pakket').stand, 'goed', functie);
  assert.deepEqual([essential, professional, premium].map((m) => mag(m, 'toetsen').mag), [false, true, true]);
  assert.deepEqual([essential, professional, premium].map((m) => mag(m, 'ai_schrijven').stappen.find((s) => s.naam === 'Pakket').stand), ['fout', 'fout', 'goed']);
  // Een les vanaf Professional: Essential ziet alleen de titel. Een les alleen voor Premium: ook Professional niet.
  await wijzig(`les:${les2}`, { normaal: 'premium' });
  const nieuw = await maakLes('The first ferry', { onderwerp: 'A third trip' });
  await wijzig(`les:${nieuw}`, { normaal: 'premium' });
  await ik.handel('les-publiceren', { les: nieuw });
  const van = async (mens, id) => { const l = (await mens.doe('GET', '/api/bibliotheek')).lessen.find((x) => x.id === id); return [l.open, l.pakket ?? null, Boolean(l.docent)]; };
  assert.deepEqual([await van(essential, nieuw), await van(professional, nieuw), await van(premium, nieuw), await van(zonder, nieuw)], [[false, 'Premium', false], [false, 'Premium', false], [true, null, true], [false, 'Premium', false]]);
  assert.deepEqual(await van(essential, les2), [true, null, true], 'deze les hoorde al bij Essential toen hij verscheen');
  assert.equal((await professional.vraag('POST', '/api/materiaal', { module: 'library', versie: versieVan(nieuw) })).status, 403);
  // Bij AI is een hoger pakket nog niet genoeg: zonder limiet blijft het dicht
  assert.equal(mag(premium, 'ai_schrijven').mag, false);
  await herstel(`les:${les2}`);
});

test('A6. wie mag de regels veranderen, en blijven prijzen en contracten gelijk?', async () => {
  const beheerder = await hub.maakSchoolbeheerder('schoolbeheer', a), foto = () => ['prijslijsten', 'contracten', 'plaatsen', 'scholen', 'beoordelingen'].map((t) => JSON.stringify(D.rijen(`SELECT * FROM ${t}`))).join(), voor = foto();
  for (const mens of [hub.metBeheer(beheerder), red]) {
    for (const adres of ['aanbod', `aanbod/onderdeel?sleutel=les:${les}`, `aanbod/controle?sleutel=les:${les}`, 'startindeling', 'gratis-accounts']) assert.equal((await mens.probeer.GET(adres)).status, 404, adres);
    assert.equal((await mens.probeer.POST('handeling/toegang-wijzigen/kijk', { gegevens: { sleutel: `les:${les}`, regel: { normaal: 'open' }, revisie: 0 } })).status, 404);
    assert.equal((await mens.probeer.POST('aanbod/voorbeeld', { sleutel: `les:${les}`, regel: { normaal: 'open' } })).status, 404);
  }
  const gemachtigd = await hub.maakMedewerker('bobo', 'beheerder', [{ recht: 'aanbod' }]);
  assert.equal((await gemachtigd.haal('aanbod?soort=tool')).totaal >= 4, true);
  const { regel } = await gemachtigd.haal('aanbod/onderdeel?sleutel=verzameling:powerpoint');
  await gemachtigd.handel('toegang-wijzigen', { sleutel: 'verzameling:powerpoint', regel: { ...regel, normaal: 'professional' }, revisie: regel.revisie });
  assert.equal((await gemachtigd.probeer.POST('handeling/toegang-wijzigen/kijk', { gegevens: { sleutel: 'verzameling:powerpoint', regel: { ...regel, normaal: 'premium' }, revisie: regel.revisie } })).status, 409, 'een oude revisie telt niet');
  await herstel('verzameling:powerpoint');
  // Een andere school kan niets zien van de klas van Noor
  for (const adres of [`/api/klassen/${klas}`, `/api/uitgaven/${D.rij('SELECT id FROM uitgaven').id}`, `/api/nakijken/${D.rij('SELECT id FROM pogingen').id}`]) assert.deepEqual([await stand(essential, adres), await stand(premium, adres)], [404, 404], adres);
  assert.equal(foto(), voor);
});

test('A7. bestanden van de website: een rechtstreekse link, een oude kopie in de browser en vreemde paden', async () => {
  const pp = '/powerpoints/a2/as-as.pptx', json = '/lessen/a2/as-as.json', eerst = await pagina(null, json);
  assert.deepEqual([eerst.status, eerst.bewaar], [200, 'no-cache']);
  assert.equal((await wijzig('verzameling:powerpoint', { normaal: 'professional' })).ok, true);
  await wijzig('verzameling:grammar', { normaal: 'essential' });
  await wijzig('website:grammar/a2/as-as', { normaal: 'premium' });
  assert.deepEqual([(await pagina(null, pp)).status, (await pagina(essential, pp)).status, (await pagina(professional, pp)).status, (await pagina(noor, pp)).status], [403, 403, 200, 403]);
  const dicht = await pagina(null, pp);
  assert.ok(dicht.tekst.includes('Dit is nu niet open') && dicht.bewaar === 'no-store');
  // De browser had de les al. Toch komt er geen "nog steeds goed" terug.
  assert.equal((await fetch(hub.adres + json, { headers: { 'if-none-match': eerst.etag } })).status, 403);
  assert.deepEqual([(await pagina(essential, json)).status, (await pagina(premium, json)).status, (await pagina(essential, '/lessen/a2/past-simple.json')).status], [403, 200, fs.existsSync(path.join(website, 'lessen/a2/past-simple.json')) ? 200 : 404]);
  for (const vreemd2 of ['/powerpoints/a2//as-as.pptx', '/POWERPOINTS/A2/AS-AS.PPTX', '/powerpoints/x/../a2/as-as.pptx', '/powerpoints%5Ca2%5Cas-as.pptx', '/powerpoints/a2/as-as.pptx.', '/powerpoints/a2/as-as.pptx%20', '/powerpoints/a2/AS-AS~1.PPT', '/powerpoints/a2/as-as.pptx::$DATA', '/css/../powerpoints/a2/as-as.pptx', '/powerpoints/a2./as-as.pptx', '/%70owerpoints/a2/as-as.pptx']) assert.notEqual((await fetch(hub.adres + vreemd2)).status, 200, vreemd2);
  // Op een pagina die al open stond, kan een docent de les ook niet meer klaarzetten. Zelf oefenen kan een leerling dan ook niet.
  assert.equal((await essential.vraag('POST', '/api/materiaal', { module: 'grammar', les: 'a2/as-as', oefening: 0, slides: [0] })).status, 403);
  assert.equal((await vreemd.vraag('POST', '/api/oefenen', { module: 'grammar', les: 'a2/as-as', oefening: 0, slides: [0] })).status, 403);
  // Eén les gratis uit een verzameling die dicht is
  await wijzig('website:powerpoint/a2/as-as', { normaal: 'open' });
  const rijtje = await gratis();
  assert.deepEqual([rijtje.some((x) => x.sleutel === 'verzameling:powerpoint'), rijtje.find((x) => x.soort === 'website')?.adres], [false, 'powerpoints/a2/as-as.pptx']);
  assert.deepEqual([(await pagina(null, pp)).status, (await pagina(null, '/powerpoints/a2/adjectives-ed-ing.pptx')).status === 200], [200, false]);
  // De overzichten en de generatorpagina
  await wijzig('tool:generator-werkblad', { normaal: 'professional' });
  assert.deepEqual([(await pagina(null, '/generator.html')).status, (await pagina(null, '/js/generator.js')).status, (await pagina(professional, '/generator.html')).status, (await pagina(null, '/lessen/overzicht.json')).status], [403, 403, 200, 200]);
  for (const s of ['website:powerpoint/a2/as-as', 'verzameling:powerpoint', 'website:grammar/a2/as-as', 'verzameling:grammar', 'tool:generator-werkblad']) await herstel(s);
  assert.deepEqual([(await pagina(null, pp)).status, (await pagina(null, json)).status, (await pagina(null, '/generator.html')).status], [200, 200, 200]);
});

test('A8. antwoorden kunnen dicht, en daarna nooit meer openbaar worden', async () => {
  await wijzig('verzameling:antwoorden', { normaal: 'professional' });
  const { overzicht } = { overzicht: JSON.parse(fs.readFileSync(path.join(website, 'teksten/overzicht.json'), 'utf8')) }, t = overzicht.themas.find((x) => x.lessen), n = Object.keys(t.lessen)[0];
  assert.deepEqual([(await pagina(null, `/teksten/${t.land}/${t.id}/${n}-antwoorden.pdf`)).status, (await pagina(null, `/teksten/${t.land}/${t.id}/${n}-tekst.pdf`)).status], [403, 200]);
  const { regel, keuzes } = await regelVan('verzameling:antwoorden');
  assert.ok(keuzes.find(([s]) => s === 'open')[2]);
  assert.equal((await ik.probeer.POST('handeling/toegang-wijzigen/kijk', { gegevens: { sleutel: 'verzameling:antwoorden', regel: { ...regel, normaal: 'open' }, revisie: regel.revisie } })).status, 400);
  assert.equal((await ik.kijk('toegang-herstellen', { sleutel: 'verzameling:antwoorden' })).kan, false);
});

test('A9. de lijst, de voorvertoning en de uitleg bij "Controleer toegang"', async () => {
  const alles = await ik.haal('aanbod');
  assert.ok(alles.totaal >= 12 + 4 + 20, String(alles.totaal));
  assert.equal((await ik.haal('aanbod?soort=website')).totaal, 301 * 3 + 40 * 3 + 13 * 2);
  assert.deepEqual((await ik.haal('aanbod?zoek=early ferry')).rijen.map((r) => [r.naam, r.type, r.normaal]), [['The early ferry', 'Les', 'essential']], 'na A4 staat de les weer op Essential');
  for (const r of alles.rijen.filter((x) => !x.vast)) await regelVan(r.sleutel);
  const { voorvertoning, bijlagen } = await ik.maak('aanbod/voorbeeld', { sleutel: `les:${les}`, regel: { normaal: 'essential', tijdelijk: 'account', van: '', tot: lokaal(echt() + DAG) } });
  assert.deepEqual(voorvertoning.kolommen, ['Nu', 'Tijdens de actie', 'Na de actie']);
  const rijtje = (wie) => voorvertoning.rijen.find((r) => r.wie.startsWith(wie)).cellen.map((x) => x.mag);
  assert.deepEqual([rijtje('Bezoeker'), rijtje('Gratis account, leerling'), rijtje('Docent met Essential'), rijtje('Leerling met')], [[false, false, false], [false, true, false], [true, true, true], [true, true, true]]);
  assert.deepEqual(bijlagen.map((x) => x.mee), [false, false, false, false]);
  const controle = async (sleutel, wie = '') => { const u = await ik.haal(`aanbod/controle?${new URLSearchParams({ sleutel, wie })}`); return [u.mag, u.uitslag]; };
  assert.deepEqual((await controle(`les:${les}`))[0], false);
  assert.deepEqual(await controle(`les:${les}`, 'noor'), [true, 'Ja, via een klasopdracht.']);
  assert.deepEqual((await controle(`les:${les}`, 'docent.vier'))[0], false);
  assert.deepEqual((await controle(`bestand:${leerblad.groep}`, 'noor'))[0], true);
  assert.deepEqual(await controle('verzameling:grammar'), [true, 'Ja, dit is gratis zonder account.']);
  const s = await ik.haal('startindeling');
  assert.ok(s.onderdelen.find((x) => x.sleutel === 'verzameling:powerpoint').gelijk === false && s.functies.every((f) => f.gelijk));
});

test('A10. voorbeeldlessen zijn concepten. Pas na publiceren kan een bezoeker ze openen', async () => {
  const { lessen } = await ik.handel('voorbeeldlessen-maken', {});
  assert.equal(lessen.length, 2);
  for (const id of lessen) {
    assert.equal(await stand(bezoeker, `/api/gratis/les/${id}`), 404);
    assert.deepEqual((await ik.haal(`bibliotheek/${id}`)).keur.fout, []);
  }
  const kijk = await ik.kijk('les-publiceren', { les: lessen[0] });
  assert.ok(kijk.gevolgen[0].includes('Iedereen op internet'));
  await ik.handel('les-publiceren', { les: lessen[0] });
  const { inhoud } = await bezoeker.doe('GET', `/api/gratis/les/${lessen[0]}`);
  assert.equal(inhoud.vragen.length, 8);
  assert.equal((await ik.kijk('voorbeeldlessen-maken', {})).kan, false);
});

test('A11. de lijst in gratis.json klopt met wat er op de website staat', () => {
  const telMap = (map, patroon) => fs.readdirSync(path.join(website, map), { recursive: true }).filter((n) => patroon.test(n.replaceAll('\\', '/'))).length;
  const aantal = Object.fromEntries(R.VAST.filter((v) => v.aantal).map((v) => [v.sleutel.slice(12), v.aantal]));
  assert.deepEqual(aantal, { grammar: telMap('lessen', /\/[^/]+\.json$/), reading: telMap('teksten', /^(uk|usa)\/.+\/[abc]\d\.json$/), writing: telMap('schrijven', /-handout\.pdf$/), listening: telMap('luisteren', /\.mp3$/), taaldorp: telMap('taaldorp', /^(?!overzicht).+\.json$/), isk: telMap('isk/lessen', /\.json$/), vocational: telMap('vocational/lessen', /\.json$/), powerpoint: telMap('powerpoints', /\.pptx$/), werkbladen: telMap('werkbladen', /alle-werkbladen\.pdf$/), leesbladen: telMap('teksten', /-tekst\.pdf$/), schrijfbladen: telMap('schrijven', /-handout\.pdf$/), antwoorden: telMap('teksten', /-antwoorden\.pdf$/) });
  for (const v of R.VAST) assert.ok(fs.existsSync(path.join(website, v.adres)), v.adres);
});
