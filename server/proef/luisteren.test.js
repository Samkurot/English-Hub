'use strict';

// De gratis luisterlessen op de openbare website: de map luisteren, met luisteren.html en luisterles.html.
// Wat in die map staat, kan iedereen ophalen. Er mag dus nooit een antwoord, uitleg of luistertekst in komen.

const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./admin-omgeving');
const Mp3 = require('../winkel/mp3');

const website = path.join(__dirname, '../..'), map = path.join(website, 'luisteren');
const lees = (naam) => fs.readFileSync(path.join(map, naam)), leesJson = (naam) => JSON.parse(lees(naam));
const { lessen } = leesJson('overzicht.json');
let hub, ik;

before(async () => { hub = await start(); ik = await hub.maakEigenaar('eigenaar'); });
after(() => hub.sluit());

test('P1. In de openbare map staan alleen de vragen, de opname en het werkblad', () => {
  assert.ok(lessen.length > 0);
  const mag = ['overzicht.json', ...lessen.flatMap((l) => [`${l.id}.json`, `${l.id}.mp3`, `${l.id}-werkblad.pdf`])];
  assert.deepEqual(fs.readdirSync(map).sort(), mag.sort());
  for (const { id, titel, vragen } of lessen) {
    const les = leesJson(`${id}.json`);
    // Precies deze velden, en niets anders. Een antwoord kan er dan ook niet onder een andere naam in staan.
    assert.deepEqual(Object.keys(les), ['titel', 'niveau', 'voor', 'minuten', 'opname', 'doel', 'stemmen', 'vooraf', 'rondes', 'vragen', 'na'], id);
    assert.deepEqual(Object.keys(les.na), ['titel', 'basis', 'hulp', 'extra', 'slotvraag', 'terugblik'], id);
    for (const r of les.rondes) assert.deepEqual(Object.keys(r), ['opdracht', 'vragen'], id);
    for (const v of les.vragen) assert.deepEqual(Object.keys(v), ['nr', 'vraag', ...(v.keuzes ? ['keuzes'] : []), 'van', 'tot'], `${id}, vraag ${v.nr}`);
    assert.equal(les.titel, titel); assert.equal(les.vragen.length, vragen);
    assert.deepEqual(les.rondes.flatMap((r) => r.vragen), les.vragen.map((v) => v.nr), 'elke vraag hoort bij één ronde');
    // Elk stukje past in de opname, en de speler kan precies springen
    const duur = Mp3.duur(lees(`${id}.mp3`));
    for (const v of les.vragen) assert.ok(v.van >= 0 && v.van < v.tot && v.tot <= duur, `${id}, vraag ${v.nr}`);
    assert.ok(Mp3.maakGelijk(lees(`${id}.mp3`)).equals(lees(`${id}.mp3`)), `${id}: alle stukjes van de opname zijn even groot`);
  }
});

test('P2. Het werkblad komt door de controle voor leerlingen', () => {
  const Keur = require('../winkel/pdfkeur');
  for (const { id } of lessen) { const uit = Keur.keur(lees(`${id}-werkblad.pdf`)); assert.deepEqual([uit.goed, uit.soort, uit.redenen], [true, 'leerling', []], id); }
});

test('P2b. Op elke bladzijde van het werkblad staat het logo van de website', () => {
  const Knip = require('../winkel/pdfknip'), Logo = require('../winkel/logo');
  for (const { id } of lessen) {
    const blad = lees(`${id}-werkblad.pdf`), pdf = Knip.open(blad); let logos = 0;
    Knip.vervang(pdf, (tekst) => { logos += tekst.split('.145098 .376471 .768627 rg').length - 1; return tekst; });
    assert.equal(logos, pdf.paginas.length, id); assert.equal(Logo.zet(blad, 'pdf').aantal, 0, `${id}: er hoeft geen logo meer bij`);
  }
});

test('P3. De schoolserver stuurt een opname in stukken, zodat je kunt springen', async () => {
  const adres = `${hub.adres}/luisteren/${lessen[0].id}.mp3`, echt = lees(`${lessen[0].id}.mp3`), vraag = (range) => fetch(adres, { headers: range ? { range } : {} });
  const heel = await vraag(), stuk = await vraag('bytes=1000-1999'), eind = await vraag(`bytes=${echt.length - 10}-`), mis = await vraag(`bytes=${echt.length}-`);
  assert.deepEqual([heel.status, heel.headers.get('content-type'), heel.headers.get('accept-ranges')], [200, 'audio/mpeg', 'bytes']);
  assert.ok(Buffer.from(await heel.arrayBuffer()).equals(echt));
  assert.deepEqual([stuk.status, stuk.headers.get('content-range')], [206, `bytes 1000-1999/${echt.length}`]);
  assert.ok(Buffer.from(await stuk.arrayBuffer()).equals(echt.subarray(1000, 2000)));
  assert.deepEqual([eind.status, (await eind.arrayBuffer()).byteLength], [206, 10]);
  assert.equal(mis.status, 416);
  for (const pad of ['luisteren.html', `luisterles.html?les=${lessen[0].id}`, 'luisteren/overzicht.json', `luisteren/${lessen[0].id}-werkblad.pdf`]) assert.equal((await fetch(`${hub.adres}/${pad}`)).status, 200, pad);
});

test('P4. Zet de eigenaar de luisterlessen dicht, dan zijn de vragen en de opname ook echt dicht', async () => {
  const sleutel = 'verzameling:listening', status = async () => Promise.all(['.json', '.mp3', '-werkblad.pdf'].map(async (e) => (await fetch(`${hub.adres}/luisteren/${lessen[0].id}${e}`)).status));
  const nu = async () => (await ik.haal(`aanbod/onderdeel?${new URLSearchParams({ sleutel })}`)).regel;
  assert.deepEqual(await status(), [200, 200, 200]);
  const dicht = await nu(); await ik.handel('toegang-wijzigen', { sleutel, regel: { ...dicht, normaal: 'essential' }, revisie: dicht.revisie });
  assert.deepEqual(await status(), [403, 403, 403]);
  const open = await nu(); await ik.handel('toegang-wijzigen', { sleutel, regel: { ...open, normaal: 'open' }, revisie: open.revisie });
  assert.deepEqual(await status(), [200, 200, 200]);
});

test('P5. Het beheer merkt dat een opname al gratis op de website staat, ook in een andere verpakking', async () => {
  const Openbaar = require('../winkel/openbaar'), Pakket = require('../winkel/pakket'), openbaar = lees(`${lessen[0].id}.mp3`);
  const bewaar = async (naam, inhoud) => (await (await fetch(`${hub.adres}/api/beheer/bestanden?${new URLSearchParams({ naam, doelgroep: 'leerling' })}`, { method: 'POST', body: inhoud, headers: { 'content-type': 'application/octet-stream', 'x-english-hub': '1', cookie: [...ik.koekjes].map(([n, w]) => `${n}=${w}`).join('; ') } })).json()).id;
  // Hetzelfde geluid, met een lege kop ervoor. Het bestand is dan anders, maar de speler maakt er precies de openbare versie van.
  const anders = await bewaar('opname-uit-de-lesmap.mp3', Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]), openbaar]));
  assert.equal(Openbaar.plekVan(Pakket.bestandRij(anders)), `luisteren/${lessen[0].id}.mp3`);
  const kaal = await bewaar('andere-opname.mp3', openbaar.subarray(0, 104 * 400));
  assert.equal(Openbaar.plekVan(Pakket.bestandRij(kaal)), null);
});
