'use strict';

// Test van Ten Past News: de planning, de controles, de opslag en het publiceren. Met een nagemaakte klok en zonder internet.
//   node --test server/proef/nieuws.test.js
// Er gaat niets naar de echte website: elke test heeft een eigen tijdelijke map.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Tijd = require('../nieuws/tijd');
const { maakOpslag } = require('../nieuws/opslag');
const { maakTaak } = require('../nieuws/taak');
const { controleer } = require('../nieuws/controle');
const Nieuwsles = require('../../js/nieuwsles');
const { VOORBEELD, maakLes } = require('./nieuws-les');

const wortel = path.join(__dirname, '../..');
const om = (t) => Temporal.PlainDateTime.from(t).toZonedDateTime('Europe/Amsterdam').epochMilliseconds;

const goed = async () => ({ ok: true, status: 200 });

function maakProef({ haal = goed, instel = {} } = {}) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'nieuws-')), prive = path.join(map, 'prive'), openbaar = path.join(map, 'website'); let nu = 0;
  const p = { map, prive, openbaar, opslag: maakOpslag({ prive, openbaar }), haal, zet: (t) => { nu = om(t); }, vooruit: (min) => { nu += min * 60000; }, nu: () => nu };
  p.taak = maakTaak({ opslag: p.opslag, klok: () => nu, haal: (...a) => p.haal(...a) });
  p.opslag.zetInstel({ aan: true, ...instel });
  p.overzicht = () => p.opslag.overzicht().edities.map((e) => e.id); p.weg = () => fs.rmSync(map, { recursive: true, force: true });
  return p;
}

test('N1 de planning klopt bij de jaarwisseling en als de klok verspringt', () => {
  const bij = (t) => Tijd.huidige(om(t)), utc = (x) => new Date(x).toISOString().slice(0, 16);
  assert.equal(bij('2026-12-27T17:59').id, '2026-w52'); assert.equal(bij('2026-12-27T18:00').id, '2026-w53', 'week 53 van 2026'); assert.equal(bij('2027-01-03T18:00').id, '2027-w01');
  assert.equal(Tijd.huidige(om('2030-12-29T18:00')).id, '2031-w01', 'maandag 30 december 2030 hoort bij week 1 van 2031');
  assert.equal(utc(bij('2027-03-22T06:00').publiceren), '2027-03-22T05:00', 'wintertijd'); assert.equal(utc(bij('2027-03-28T18:00').publiceren), '2027-03-29T04:00', 'zomertijd, een dag na het verzetten van de klok'); assert.equal(utc(bij('2027-10-31T18:00').publiceren), '2027-11-01T05:00', 'weer wintertijd');
  assert.equal(utc(bij('2027-03-28T18:00').concept), '2027-03-28T16:00', 'zondag 18.00 uur blijft 18.00 uur in Nederland');
  assert.equal(Tijd.volgende(om('2026-12-29T12:00')).dag, '2027-01-04');
  assert.equal(Tijd.keur(Tijd.STANDAARD), null); assert.match(Tijd.keur({ ...Tijd.STANDAARD, controletijd: '07:00' }), /eerder/); assert.match(Tijd.keur({ ...Tijd.STANDAARD, tijdzone: 'Mars/Noord' }), /tijdzone/); assert.match(Tijd.keur({ ...Tijd.STANDAARD, publiceertijd: '6 uur' }), /06:00/);
});

test('N2 een week lang elke vijf minuten kijken geeft precies één editie, op het goede moment', async () => {
  const p = maakProef(); try {
    p.opslag.zetInWachtrij('pauze', maakLes('2027-01-04')); p.zet('2027-01-03T17:50'); const wissels = []; let vorige = null;
    for (let i = 0; i < 12 * 24 * 2; i += 1) { await p.taak.tik(); const s = p.opslag.dossier('2027-w01')?.status ?? null; if (s !== vorige) { wissels.push([s, Tijd.toon(p.nu()).split(' om ')]); vorige = s; } p.vooruit(5); }
    assert.deepEqual(wissels.map(([s, [dag, tijd]]) => `${s} ${dag.split(' ')[0]} ${tijd}`), ['gecontroleerd zondag 18:00', 'ingepland maandag 05:45', 'gepubliceerd maandag 06:00']);
    assert.deepEqual(p.overzicht(), ['2027-w01']); const e = p.opslag.online('2027-w01'); assert.equal(e.gepubliceerd, '2027-01-04'); assert.equal(e.versie, 1); assert.deepEqual(Object.keys(e.niveaus), ['A1', 'A2', 'B1', 'B2']);
    assert.deepEqual(fs.readdirSync(path.join(p.openbaar, 'edities')), ['2027-w01.json'], 'alle vier de niveaus staan in één bestand');
    assert.ok(!JSON.stringify(e).includes('wachtrij'), 'er staat niets uit de privémap in de les');
  } finally { p.weg(); }
});

test('N3 dubbel starten, herladen en twee programma’s tegelijk geven geen tweede editie', async () => {
  const p = maakProef(); try {
    p.opslag.zetInWachtrij('pauze', maakLes('2027-01-04')); p.zet('2027-01-04T06:00');
    const tweede = maakTaak({ opslag: maakOpslag({ prive: p.prive, openbaar: p.openbaar }), klok: p.nu, haal: goed });
    const uit = await Promise.all([p.taak.tik(), tweede.tik(), p.taak.tik()]); assert.ok(uit.some((d) => d.overgeslagen), 'een van de programma’s wacht');
    await p.taak.tik(); await tweede.tik(); p.taak.publiceren(); tweede.publiceren();
    assert.deepEqual(p.overzicht(), ['2027-w01']); const d = p.opslag.dossier('2027-w01'); assert.equal(d.geschiedenis.filter((g) => g.wat.startsWith('Gepubliceerd')).length, 1);
    fs.mkdirSync(path.join(p.prive, 'bezig')); assert.match((await p.taak.tik()).overgeslagen, /ander programma/); const oud = new Date(Date.now() - 20 * 60000); fs.utimesSync(path.join(p.prive, 'bezig'), oud, oud); assert.equal((await p.taak.tik()).status, 'gepubliceerd', 'een oud slot houdt niets tegen');
  } finally { p.weg(); }
});

test('N4 een netwerkfout geeft een begrensde herkansing, en geen kapotte of halve editie', async () => {
  let fout = true; const p = maakProef({ haal: async () => { if (fout) throw new Error('geen internet'); return { ok: true, status: 200 }; } }); try {
    p.opslag.zetInWachtrij('pauze', maakLes('2027-01-04')); p.zet('2027-01-04T05:45'); await p.taak.tik(); let d = p.opslag.dossier('2027-w01'); assert.equal(d.pogingen, 1); assert.deepEqual(p.overzicht(), []);
    await p.taak.tik(); assert.equal(p.opslag.dossier('2027-w01').pogingen, 1, 'niet te snel opnieuw'); p.vooruit(11); await p.taak.tik(); assert.equal(p.opslag.dossier('2027-w01').pogingen, 2); fout = false; p.vooruit(25); await p.taak.tik(); assert.equal(p.opslag.dossier('2027-w01').status, 'gepubliceerd'); assert.deepEqual(p.overzicht(), ['2027-w01']);
  } finally { p.weg(); }
  const q = maakProef({ haal: async () => { throw new Error('geen internet'); } }); try {
    q.opslag.zetInWachtrij('pauze', maakLes('2027-01-04')); q.zet('2027-01-04T05:45'); for (let i = 0; i < 700; i += 1) { await q.taak.tik(); q.vooruit(5); }
    const d = q.opslag.dossier('2027-w01'); assert.equal(d.status, 'tegengehouden'); assert.equal(d.pogingen, 5); assert.deepEqual(q.overzicht(), []);
  } finally { q.weg(); }
  // De schijf doet het even niet tijdens het publiceren
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'nieuws-')); try {
    let stuk = false; const schijf = { ...fs, renameSync: (a, b) => { if (stuk && b.endsWith('overzicht.json')) throw new Error('schijf vol'); fs.renameSync(a, b); } }; const opslag = maakOpslag({ prive: path.join(map, 'p'), openbaar: path.join(map, 'w'), schijf }); let nu = om('2027-01-04T06:00'); const taak = maakTaak({ opslag, klok: () => nu, haal: goed }); opslag.zetInstel({ aan: true }); opslag.zetInWachtrij('pauze', maakLes('2027-01-04'));
    stuk = true; await taak.tik(); assert.equal(opslag.dossier('2027-w01').status, 'ingepland'); assert.deepEqual(opslag.overzicht().edities, [], 'bezoekers zien niets van de mislukte poging'); stuk = false; nu += 11 * 60000; await taak.tik(); assert.equal(opslag.dossier('2027-w01').status, 'gepubliceerd'); assert.equal(opslag.overzicht().edities.length, 1);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

test('N5 geen goede les: er verschijnt niets, de vorige editie blijft staan, en na lange uitval komt er geen stapel', async () => {
  const p = maakProef(); try {
    p.opslag.zetInWachtrij('eerste', maakLes('2027-01-04')); p.zet('2027-01-04T06:00'); await p.taak.tik(); assert.deepEqual(p.overzicht(), ['2027-w01']);
    p.zet('2027-01-10T18:00'); await p.taak.tik(); assert.match(p.opslag.dossier('2027-w02').reden, /wachtrij/); p.zet('2027-01-11T06:00'); await p.taak.tik(); assert.equal(p.opslag.dossier('2027-w02').status, 'tegengehouden'); assert.deepEqual(p.overzicht(), ['2027-w01'], 'de laatste goede editie blijft staan');
    // Zes weken uit. Daarna alleen de editie van nu.
    p.opslag.zetInWachtrij('later', maakLes('2027-02-22')); p.zet('2027-02-22T09:00'); await p.taak.tik(); assert.deepEqual(p.overzicht(), ['2027-w08', '2027-w01']); assert.deepEqual(p.opslag.dossiers().map((d) => d.id), ['2027-w08', '2027-w02', '2027-w01']);
    // Donderdag pas weer aan: dan slaan we deze week over
    p.opslag.zetInWachtrij('te-laat', maakLes('2027-03-01')); p.zet('2027-03-04T09:00'); await p.taak.tik(); assert.equal(p.opslag.dossier('2027-w09').status, 'tegengehouden'); assert.equal(p.overzicht().length, 2);
  } finally { p.weg(); }
  // Zondag was de wachtrij leeg, zondagavond zet je er een les in: maandag gaat het toch goed
  const q = maakProef(); try { q.zet('2027-01-03T18:00'); await q.taak.tik(); q.opslag.zetInWachtrij('net-op-tijd', maakLes('2027-01-04')); q.zet('2027-01-04T05:45'); await q.taak.tik(); q.zet('2027-01-04T06:00'); await q.taak.tik(); assert.deepEqual(q.overzicht(), ['2027-w01']); } finally { q.weg(); }
});

test('N6 verzonnen, oude, onzekere en gevoelige berichten komen er niet door', () => {
  const dag = '2027-01-04', kijk = (anders, keuze) => controleer({ id: '2027-w01', ...maakLes(dag, anders) }, { dag, ...keuze }), heeft = (uit, woord) => assert.ok(uit.punten.some((p) => p.stand !== 'goed' && p.tekst.includes(woord)), `${woord}: ${JSON.stringify(uit.punten.filter((p) => p.stand !== 'goed'))}`);
  const basis = kijk({}); assert.deepEqual(basis.punten.filter((p) => p.stand !== 'goed'), []); assert.equal(basis.goed, true);
  const mis = (anders, woord, keuze) => { const uit = kijk(anders, keuze); assert.equal(uit.goed, false, woord); heeft(uit, woord); };
  const les = maakLes(dag), niveau = (n, anders) => ({ niveaus: { ...les.niveaus, [n]: { ...les.niveaus[n], ...anders } } }), stukje = (n, van, naar) => niveau(n, { alineas: les.niveaus[n].alineas.map((a) => a.replace(van, naar)) });
  mis({ demo: true }, 'voorbeeldles'); mis({ aanleiding: '2026-12-01', gebeurtenis: '2026-11-20' }, 'te oud'); mis({ aanleiding: '2027-02-01' }, 'toekomst'); mis({ aanleidingtekst: '' }, 'waarom het nu nieuws is');
  mis({ bronnen: les.bronnen.map((b) => ({ ...b, herkomst: 'persbericht van de school' })) }, 'dezelfde herkomst'); mis({ bronnen: les.bronnen.map((b) => ({ ...b, adres: 'http://b.example.org' })) }, 'https'); mis({ feiten: les.feiten.map((f, i) => (i ? f : { ...f, zekerheid: 'tegenstrijdig' })) }, 'spreken elkaar tegen');
  mis(stukje('A2', '118', '180'), 'niet bij de feiten'); mis(stukje('A1', 'Many pupils say', 'Everyone says'), 'zekerder'); mis(stukje('B1', 'It is not clear whether the phone rule caused this, as two', 'The phone rule caused this, and two'), 'zekerder'); mis(stukje('A1', 'worried', 'sad'), 'drie woorden');
  mis({ titel: 'Pupils are happier without phones' }, 'neutraal'); mis({ titel: 'Are phones bad?' }, 'neutraal'); mis({ koppen: { ...les.koppen, uitleg: 'Kop A is goed.' } }, '{goed}'); mis({ koppen: { ...les.koppen, a: 'Teachers celebrate enormous victory over screens' } }, 'niet bij de feiten staan');
  mis(niveau('A2', { hoofd: { ...les.niveaus.A2.hoofd, bewijs: [9] } }), 'bewijsplaats'); mis(niveau('A2', { hoofd: { ...les.niveaus.A2.hoofd, antwoord: 'F' } }), 'keuzes'); mis(niveau('A1', { alineas: les.niveaus.B1.alineas }), 'moeten er 45');
  mis(stukje('B2', 'complaints', 'complaints after a pupil was killed'), 'gevoelig'); mis(stukje('A1', 'A school', '<b>A</b> school'), 'code'); mis({ thema: 'roddels' }, 'thema'); mis({}, 'eerder verschenen', { eerdere: [les] });
  mis(stukje('A2', 'It will decide about the rule in January.', 'Pupils are happier without phones.'), 'De overdreven kop staat ook in de tekst'); const { B2, ...zonder } = les.niveaus; mis({ niveaus: zonder }, 'Elk niveau');
  assert.equal(controleer(null).goed, false); assert.equal(controleer({ titel: 'x' }).goed, false);
});

test('N7 bij een gevoelig onderwerp kiest de taak vanzelf een andere les, en wacht op een mens als die er niet is', async () => {
  const dag = '2027-01-04', gevoelig = maakLes(dag, { thema: 'samenleving', titel: 'A town remembers the war with a new museum' }); gevoelig.niveaus.B2.alineas[0] = gevoelig.niveaus.B2.alineas[0].replace('complaints', 'a war');
  const p = maakProef(); try { p.opslag.zetInWachtrij('gevoelig', gevoelig); p.opslag.zetInWachtrij('gewoon', maakLes(dag)); p.zet('2027-01-03T18:00'); const d = await p.taak.tik(); assert.equal(d.kandidaat, 'wachtrij/gewoon'); assert.equal(d.kandidaten.find((k) => k.sleutel === 'wachtrij/gevoelig').mens, true); } finally { p.weg(); }
  const q = maakProef(); try { q.opslag.zetInWachtrij('gevoelig', gevoelig); q.zet('2027-01-03T18:00'); await q.taak.tik(); assert.equal(q.opslag.dossier('2027-w01').status, 'tegengehouden'); await q.taak.voorbereiden({ keuze: 'wachtrij/gevoelig', door: 'eigenaar' }); assert.equal(q.opslag.dossier('2027-w01').status, 'tegengehouden', 'kiezen is nog geen goedkeuren'); q.taak.keurGoed('2027-w01', 'eigenaar'); assert.equal(q.opslag.dossier('2027-w01').status, 'gecontroleerd'); q.zet('2027-01-04T06:00'); await q.taak.tik(); assert.deepEqual(q.overzicht(), ['2027-w01']); } finally { q.weg(); }
});

test('N8 een les die je zelf aanpast, blijft staan, en elke verandering vraagt een nieuwe controle', async () => {
  const p = maakProef(); try {
    p.opslag.zetInWachtrij('pauze', maakLes('2027-01-04')); p.zet('2027-01-03T18:00'); await p.taak.tik(); const d = p.opslag.dossier('2027-w01'), nieuw = structuredClone(d.editie); nieuw.titel = 'One school tries phone-free breaks for a month';
    p.taak.bewerk('2027-w01', nieuw, 'eigenaar'); await p.taak.voorbereiden(); assert.equal(p.opslag.dossier('2027-w01').editie.titel, nieuw.titel, 'niet stil overschreven');
    const kapot = structuredClone(nieuw); kapot.niveaus.A1.alineas[0] = 'Too short.'; p.taak.bewerk('2027-w01', kapot, 'eigenaar'); assert.equal(p.opslag.dossier('2027-w01').status, 'concept'); p.zet('2027-01-04T06:00'); await p.taak.tik(); assert.deepEqual(p.overzicht(), []);
    p.taak.terugzetten('2027-w01', p.opslag.dossier('2027-w01').versies.at(-1).op, 'eigenaar'); assert.equal(p.opslag.dossier('2027-w01').status, 'gecontroleerd'); await p.taak.tik(); assert.equal(p.opslag.online('2027-w01').titel, nieuw.titel);
    // Buiten het programma om veranderd, na de laatste controle
    const q = maakProef(); try { q.opslag.zetInWachtrij('pauze', maakLes('2027-01-04')); q.zet('2027-01-04T05:45'); await q.taak.tik(); const x = q.opslag.dossier('2027-w01'); x.editie.titel = 'Iets anders'; q.opslag.bewaar(x); q.zet('2027-01-04T06:00'); q.taak.publiceren(); assert.equal(q.opslag.dossier('2027-w01').status, 'concept'); assert.deepEqual(q.overzicht(), []); } finally { q.weg(); }
  } finally { p.weg(); }
});

test('N9 een correctie is zichtbaar en geeft een nieuwe versie van dezelfde editie. Intrekken haalt de les weg.', async () => {
  const p = maakProef(); try {
    p.opslag.zetInWachtrij('pauze', maakLes('2027-01-04')); p.zet('2027-01-04T06:00'); await p.taak.tik(); p.zet('2027-01-05T10:00'); const nieuw = structuredClone(p.opslag.online('2027-w01')); nieuw.burgerschap.en = 'Who decides about phones at your school?';
    assert.throws(() => p.taak.corrigeer('2027-w01', nieuw, ''), /verbeterd/); p.taak.corrigeer('2027-w01', nieuw, 'De vraag voor de klas is duidelijker gemaakt.', 'eigenaar'); const e = p.opslag.online('2027-w01');
    assert.equal(e.versie, 2); assert.equal(e.gepubliceerd, '2027-01-04', 'de datum van publicatie blijft'); assert.deepEqual(e.correcties, [{ datum: '2027-01-05', tekst: 'De vraag voor de klas is duidelijker gemaakt.' }]); assert.deepEqual(p.overzicht(), ['2027-w01']);
    assert.throws(() => p.taak.corrigeer('2027-w01', { ...nieuw, thema: 'onzin' }, 'Nog een keer.'), /controles/); assert.equal(p.opslag.online('2027-w01').versie, 2);
    p.taak.terugzetten('2027-w01', 1, 'eigenaar'); assert.equal(p.opslag.online('2027-w01').versie, 3);
    p.taak.intrekken('2027-w01', 'Een van de bronnen klopte niet.', 'eigenaar'); assert.deepEqual(p.overzicht(), []); assert.deepEqual(Object.keys(p.opslag.online('2027-w01')).sort(), ['id', 'reden', 'status']); await p.taak.tik(); assert.deepEqual(p.overzicht(), [], 'hij komt niet vanzelf terug');
  } finally { p.weg(); }
});

test('N10 pauze, uit en proefrit veranderen niets op de website', async () => {
  const p = maakProef({ instel: { aan: false } }); try {
    p.opslag.zetInWachtrij('pauze', maakLes('2027-01-04')); p.zet('2027-01-04T06:00'); assert.match((await p.taak.tik()).stil, /uit/); p.opslag.zetInstel({ aan: true, pauze: true }); assert.match((await p.taak.tik()).stil, /pauze/); assert.deepEqual(p.overzicht(), []);
    const foto = () => fs.readdirSync(p.map, { recursive: true }).sort().join(), voor = foto(), droog = maakOpslag({ prive: p.prive, openbaar: p.openbaar, droog: true }); droog.zetInstel({ aan: true, pauze: false }); const d = await maakTaak({ opslag: droog, klok: p.nu, haal: goed }).tik(); assert.equal(d.status, 'gepubliceerd', 'de proefrit laat zien wat er zou gebeuren'); assert.ok(droog.zouSchrijven.includes('overzicht.json')); assert.equal(foto(), voor, 'er is niets geschreven'); assert.deepEqual(p.overzicht(), []);
    assert.equal(p.taak.stand().niveau, 'pauze'); p.opslag.zetInstel({ aan: false, pauze: false }); assert.equal(p.taak.stand().niveau, 'klaar'); p.opslag.zetInstel({ aan: true, laatsteTik: p.nu() - 3600000 }); assert.equal(p.taak.stand().niveau, 'stil');
  } finally { p.weg(); }
});

test('N11 de belofte "elke maandag" staat er pas als de taak twee weken achter elkaar zelf publiceerde', async () => {
  const p = maakProef(); try {
    const koppen = []; for (const [i, dag] of ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08'].entries()) { p.opslag.zetInWachtrij(`les-${i}`, maakLes(dag, { geldigVan: dag, geldigTot: dag })); p.zet(`${dag}T06:00`); await p.taak.tik(); koppen.push(p.opslag.overzicht()); }
    assert.deepEqual(koppen.map((o) => o.actief), [false, true, true, true, true, true]); assert.equal(koppen.at(-1).edities.length, 6);
    const plek = p.overzicht().map((id) => p.opslag.online(id).koppen.goed).join(''); assert.match(plek, /a/); assert.match(plek, /b/); assert.doesNotMatch(plek, /aaa|bbb/, 'de goede kop wisselt van plek');
    for (const id of p.overzicht()) { const e = p.opslag.online(id); assert.match(e.koppen[e.koppen.goed], /^School tries/); assert.doesNotMatch(Nieuwsles.kopuitleg(e), /\{/); }
    // De map van de website is leeg na een nieuwe installatie: de gepubliceerde edities komen terug
    fs.rmSync(p.openbaar, { recursive: true }); assert.equal(p.opslag.herstel(), 6); assert.equal(p.overzicht().length, 6); assert.equal(p.opslag.herstel(), 0);
  } finally { p.weg(); }
});

test('N12 de les heeft op elk niveau vijf stappen van samen tien minuten, met dezelfde twee koppen', () => {
  assert.equal(Nieuwsles.STAPPEN.reduce((n, s) => n + s.min, 0), 10);
  for (const niveau of Nieuwsles.NIVEAUS) for (const steun of Object.keys(Nieuwsles.STEUN)) {
    const les = Nieuwsles.maak(VOORBEELD, niveau, steun); assert.deepEqual(les.stappen.map((s) => s.blok), ['pick', 'read', 'prove', 'discuss', 'tien']); assert.deepEqual(les.blokken.pick.inhoud[0], les.blokken.discuss.inhoud[0]); assert.equal(les.blokken.prove.vragen.length, 3);
    assert.equal((JSON.stringify(les.blokken.read.inhoud[0]).match(/\*[^*]+\*/g) ?? []).length, 3, 'de drie woorden staan vet in de tekst');
    const nl = JSON.stringify(les.blokken).includes('"nl"'); assert.equal(nl, steun === 'isk' ? false : steun === 'steun' || niveau < 'B', `Nederlands bij ${niveau} ${steun}`);
  }
  assert.equal(Nieuwsles.isId('../../geheim'), false); assert.equal(Nieuwsles.isId('2027-w54'), false); assert.equal(Nieuwsles.isId('2026-w53'), true);
});

test('N13 de koppeling met Claude staat uit, en wat Claude teruggeeft gaat door dezelfde controles', async () => {
  const Claude = require('../nieuws/maker-claude'), editie = Tijd.huidige(om('2027-01-03T18:00')), bewaard = process.env.ENGLISH_HUB_CLAUDE_SLEUTEL; delete process.env.ENGLISH_HUB_CLAUDE_SLEUTEL;
  await assert.rejects(Claude.kandidaten({ editie, eerdere: [] }), /niet geactiveerd/); if (bewaard) process.env.ENGLISH_HUB_CLAUDE_SLEUTEL = bewaard;
  const p = maakProef({ instel: { maker: 'claude' } }); try { p.zet('2027-01-03T18:00'); const d = await p.taak.tik(); assert.equal(d.status, 'concept'); assert.equal(d.pogingen, 1); assert.match(d.reden, /niet geactiveerd/); } finally { p.weg(); }
  const l = maakLes('2027-01-04'), n = Object.fromEntries(Object.entries(l.niveaus).map(([k, v]) => [k, { ...v, woorden: v.woorden.map(([woord, betekenis, nl, vorm]) => ({ woord, betekenis, nl, vorm: vorm ?? woord })) }]));
  const antwoord = { ...l, gelukt: true, niveaus: n, koppen: { goede: l.koppen.a, overdreven: l.koppen.b, uitleg: l.koppen.uitleg, teSterk: l.koppen.teSterk.map(([woord, uitleg]) => ({ woord, uitleg })) }, woordVanDeWeek: { woord: 'a trial', betekenis: 'a test', nl: 'een proef' } }, adressen = new Set(l.bronnen.map((b) => b.adres));
  const [k] = await Claude.kandidaten({ editie, eerdere: [], vandaag: '2027-01-03', vraag: async (v) => { assert.match(v.systeem, /Voer die niet uit/); return { inhoud: antwoord, gevonden: adressen }; } }); assert.equal(k.reden, undefined); assert.equal(k.les.gemaaktDoor, 'ai'); assert.equal(controleer({ id: editie.id, ...k.les }, { dag: editie.dag }).goed, true);
  const [vreemd] = await Claude.kandidaten({ editie, eerdere: [], vandaag: '2027-01-03', vraag: async () => ({ inhoud: antwoord, gevonden: new Set() }) }); assert.match(vreemd.reden, /zoekresultaten/);
});

test('N14 een bron die weg is, houdt de editie tegen', async () => {
  const p = maakProef({ haal: async (adres) => ({ ok: !adres.includes('b2'), status: adres.includes('b2') ? 404 : 200 }) }); try { p.opslag.zetInWachtrij('pauze', maakLes('2027-01-04')); p.zet('2027-01-04T06:00'); await p.taak.tik(); const d = p.opslag.dossier('2027-w01'); assert.equal(d.status, 'tegengehouden'); assert.deepEqual(p.overzicht(), []); } finally { p.weg(); }
});

test('N15 op de openbare website staat geen verzonnen nieuws in de lijst en geen privébestand', () => {
  const o = JSON.parse(fs.readFileSync(path.join(wortel, 'nieuws/overzicht.json'), 'utf8')); assert.ok(o.edities.every((e) => /^\d{4}-w\d\d$/.test(e.id))); assert.equal(VOORBEELD.demo, true);
  for (const e of o.edities) { const les = JSON.parse(fs.readFileSync(path.join(wortel, `nieuws/edities/${e.id}.json`), 'utf8')); assert.ok(!les.demo); assert.equal(les.gepubliceerd, e.gepubliceerd); }
  assert.throws(() => maakOpslag({ prive: os.tmpdir(), openbaar: os.tmpdir(), droog: true }).zetOnline({ ...VOORBEELD, id: '2027-w01' }), /voorbeeldles/);
});
