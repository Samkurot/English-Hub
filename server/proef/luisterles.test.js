'use strict';

// Luisterlessen: de lesmap inlezen, de les op het scherm, en wie welk deel mag openen.
// De drie lessen in deze test zijn verzonnen, met dezelfde bestanden als de echte lesmap. De opnames zijn stil.
// In alles wat alleen voor de docent is, staat het woord GEHEIM. Zo zien we meteen of er iets lekt.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, pdf, docx, png } = require('./winkel-omgeving');
const Mp3 = require('../winkel/mp3');

let hub, ik, D, C, L, Lessen, Bestanden, Keuring, wie, plek, map;
const LES = ['camping', 'dierenwinkel', 'kapper'].map((w, i) => ({ woord: w, id: `eh-proef-a2-${w}`, titel: ['Op de camping', 'In de dierenwinkel', 'Bij de kapper'][i], nr: `0${i + 1}` }));

// ---------- Een verzonnen lesmap ----------

// Een stille mp3. Elk stukje duurt 1152 van de 44.100 tellen in een seconde.
function stilte(seconden, extra = 0) {
  const blok = Buffer.alloc(104); blok.set([0xff, 0xfb, 0x10, 0xc0]); blok[60] = extra;   // extra staat in de lege ruimte: zo is elke opname anders
  return Buffer.concat(Array(Math.round(seconden * 44100 / 1152)).fill(blok));
}
const DUUR = 20000;
function maakMap(doel, verander = {}, lessen = LES) {
  for (const m of ['audio', 'leerling', 'docent']) fs.mkdirSync(path.join(doel, m), { recursive: true });
  const lessons = lessen.map((l, n) => {
    const naam = `${l.nr}-bij-${l.woord}`, schrijf = (pad, inhoud) => { fs.writeFileSync(path.join(doel, pad), inhoud); return pad; };
    const vragen = Array.from({ length: 10 }, (_, i) => ({ id: `${l.id}-q${i + 1}`, number: i + 1, round: i ? 2 : 1, points: 1, replay: { startMs: i * 1500 + 250, endMs: i * 1500 + 1750 }, question: `Wat hoor je over de ${l.woord}? (${i + 1})`, ...(i === 3 || i === 6 ? { kind: 'short-answer' } : { kind: 'single-choice', options: { A: 'Een hond', B: 'Een tent', C: 'Een schaar' } }) }));
    const leerling = { lessonId: l.id, before: `Wat kun je horen bij ${l.titel.toLowerCase()}?`, instructions: [{ round: 1, questionNumbers: [1], text: 'Luister naar alles. Maak vraag 1.' }, { round: 2, questionNumbers: [2, 3, 4, 5, 6, 7, 8, 9, 10], text: 'Luister nog een keer. Maak vraag 2 tot en met 10.' }], questions: vragen, after: { title: 'Speel het na', task: 'Speel een kort gesprek.', help: 'Gebruik je werkblad.', extra: 'Bedenk een ander einde.', exitQuestion: 'Wat weet je nu?', reflection: 'Wat hielp je?' } };
    const docent = { lessonId: l.id, answers: vragen.map((q) => ({ questionId: q.id, explanation: `GEHEIM uitleg ${q.number}`, ...(q.kind === 'single-choice' ? { correctChoice: 'ABC'[q.number % 3] } : { modelAnswer: 'GEHEIM veertien', acceptedAnswers: ['GEHEIM veertien', '14', 'fourteen'] }) })), transcript: [{ startMs: 0, endMs: 9000, speaker: 'Kim', text: `GEHEIM Hello from the ${l.woord}.` }, { startMs: 9000, endMs: 19000, speaker: 'Lou', text: 'GEHEIM Good morning.' }], teacherNotes: { focus: 'GEHEIM doel', support: 'GEHEIM hulp', tips: 'GEHEIM tip', slot: 'GEHEIM slot', sample: 'GEHEIM sample', replaySeconds: [2, 5] } };
    verander.leerling?.(leerling, n); verander.docent?.(docent, n);
    const les = { id: l.id, title: l.titel, skill: 'listening', cefr: 'A2', schoolType: 'vmbo', tracks: ['basis', 'kader'], year: 3, durationMinutes: 25, audioDurationMs: DUUR, durationLabel: '0:20', language: 'nl', audioLanguage: 'en', accentLabel: 'Brits Engels', audioType: 'synthetic-dialogue', searchTerms: [l.woord, 'proefwoord'], summary: `Twee mensen praten met elkaar. Luister wat er gebeurt (${l.woord}).`, objective: `Ik kan horen wat er gebeurt bij de ${l.woord}.`, maxScore: 10,
      files: { studentData: schrijf(`leerling/${naam}.json`, JSON.stringify(leerling)), worksheetPdf: schrijf(`leerling/${naam}-werkblad.pdf`, pdf(`Werkblad ${l.woord}`)), audio: schrijf(`audio/${l.nr}-Sound-${l.woord}.mp3`, stilte(20, l.woord === LES[n]?.woord ? n + 1 : Number(l.nr) + 100)), teacherData: schrijf(`docent/${naam}.json`, JSON.stringify(docent)), teacherPdf: schrijf(`docent/${naam}-handleiding.pdf`, pdf(`GEHEIM handleiding ${l.woord}`)), editableWorksheet: schrijf(`docent/${naam}-werkblad.docx`, docx(`Werkblad ${l.woord}`)), editableTeacherGuide: schrijf(`docent/${naam}-handleiding.docx`, docx(`GEHEIM handleiding ${l.woord}`)) } };
    verander.les?.(les, n);
    return les;
  });
  fs.writeFileSync(path.join(doel, 'manifest.json'), JSON.stringify({ schema: 'english-hub-listening-3bk-v1', defaults: { publication: 'draft' }, lessons }));
  return doel;
}

const lesId = (l) => D.rij('SELECT les_id FROM winkel_bronnen WHERE sleutel = ?', `listening/${l.id}`)?.les_id ?? null;
const werkVan = (l) => JSON.parse(D.rij('SELECT werk FROM bibliotheek WHERE id = ?', lesId(l)).werk);
const bestandVan = (l, rol) => { const w = werkVan(l); return w.bestanden.find((id) => w.pakket.rollen[id] === rol); };
const slug = (l) => D.rij('SELECT slug FROM winkel_aanbod WHERE les_id = ?', lesId(l)).slug;
const versie = (l) => D.rij('SELECT versie_id AS v FROM bibliotheek WHERE id = ?', lesId(l)).v;
const telling = () => ['bibliotheek', 'bibliotheekversies', 'bestanden', 'winkel_bronnen', 'winkel_aanbod', 'winkel_bestandstoegang'].map((t) => D.rij(`SELECT COUNT(*) AS n FROM ${t}`).n).join();
const kaarten = (tekst, begin = '/lesmateriaal/') => [...tekst.split('</main>')[0].matchAll(new RegExp(`<h2[^>]*><a href="${begin}([^"?]+)`, 'g'))].map((m) => m[1]);
const metKop = (mens, pad, koppen = {}, method = 'GET') => fetch(hub.adres + pad, { method, redirect: 'manual', headers: { cookie: [...mens.koekjes].map(([n, w]) => `${n}=${w}`).join('; '), ...koppen } }).then(async (a) => ({ status: a.status, koppen: a.headers, naar: a.headers.get('location'), inhoud: Buffer.from(await a.arrayBuffer()) }));
const publiceer = async (l) => {
  const id = lesId(l), nu = await ik.haal(`lespakketten/${id}`), plaat = await hub.upload(`plaat-${l.woord}.png`, 'docent', png());
  await ik.zet(`lespakketten/${id}`, { titel: nu.titel, revisie: nu.revisie, bestanden: nu.bestanden.map((b) => b.id), pakket: { ...nu.pakket, voorbeelden: [{ id: plaat.id, tekst: 'Het werkblad' }], rechten: { maker: 'English Hub', bron: 'Verzonnen voor de test.', akkoord: true }, nagekeken: { op: '2026-01-05', door: 'Robin Proef' } } });
  await ik.handel('les-publiceren', { les: id });
};

before(async () => {
  hub = await start(); ({ ik } = hub);
  D = require('../database'); C = require('../winkel/catalogus'); L = require('../winkel/luister'); Lessen = require('../winkel/luisterlessen'); Bestanden = require('../admin/bestanden'); Keuring = require('../winkel/keuring');
  const Rechten = require('../admin/rechten'), [baas] = Rechten.eigenaren(); wie = { id: baas, beheer: Rechten.laad({ id: baas }) };
  plek = fs.mkdtempSync(path.join(os.tmpdir(), 'eh-luister-')); map = maakMap(path.join(plek, 'goed'));
});
after(async () => { await hub.sluit(); fs.rmSync(plek, { recursive: true, force: true }); });

// ==================== INLEZEN ====================

test('L1. Eerst kijken: elke les wordt gecontroleerd en er verandert niets', async () => {
  const eerst = telling(), k = await ik.maak('winkel/luisterlessen/kijk', { map });
  assert.deepEqual(k.rijen.map((r) => [r.titel, r.stand, r.voor, r.opname, r.bestanden, r.vragen]), LES.map((l) => [l.titel, 'nieuw', 'A2, vmbo, basis/kader, klas 3', '0:20', 7, 10]));
  assert.equal(k.goed, 3); assert.equal(k.bestanden, 21); assert.equal(telling(), eerst);
  // Je mag ook het bestand manifest.json aanwijzen. Een map in de website kan nooit.
  assert.equal((await ik.maak('winkel/luisterlessen/kijk', { map: path.join(map, 'manifest.json') })).goed, 3);
  for (const fout of ['', 'lessen', path.join(plek, 'bestaat-niet'), path.join(__dirname, '..')]) assert.equal((await ik.probeer.POST('winkel/luisterlessen/kijk', { map: fout })).status, 400, fout);
});

test('L2. Twee keer inlezen geeft precies drie concepten, met alle opnames, werkbladen, vragen, antwoorden en tijden', () => {
  const een = Lessen.lees(wie, map); assert.equal(een.nieuw.length, 3); assert.deepEqual(een.nieuw.flatMap((x) => x.let_op), []); const eerst = telling();
  const twee = Lessen.lees(wie, map); assert.equal(twee.zelfde.length, 3); assert.equal(twee.nieuw.length + twee.aangevuld.length + twee.conflicten.length + twee.fouten.length, 0); assert.equal(telling(), eerst);
  const rijen = D.rijen("SELECT b.*, s.sleutel FROM winkel_bronnen s JOIN bibliotheek b ON b.id = s.les_id WHERE s.collectie = 'listening'");
  assert.deepEqual(rijen.map((r) => r.sleutel).sort(), LES.map((l) => `listening/${l.id}`).sort()); assert.ok(rijen.every((r) => r.status === 'concept' && !r.versie_id));
  let vragen = 0, keuze = 0, kort = 0, gekoppeld = 0, tijden = 0;
  for (const l of LES) {
    const w = werkVan(l), p = w.pakket; assert.deepEqual(Object.values(p.rollen).sort(), ['audio', 'handleiding', 'handleiding-docx', 'werkblad-docx', 'werkblad-pdf']);
    assert.deepEqual([p.erk, p.vaardigheden, p.schoolsoorten, p.leerjaren, p.duur, p.punten, p.luister.id, p.luister.duur], [['A2'], ['Listening'], ['vmbo-bb', 'vmbo-kb'], [3], 25, 10, l.id, DUUR]);
    assert.equal(p.fasen.reduce((n, f) => n + f.min, 0), 25); assert.equal(p.rechten.akkoord, false, 'de eigenaar bevestigt de rechten zelf');
    // De teksten zijn precies die uit de bron
    const o = JSON.parse(Bestanden.lees(p.luister.leerling)), d = JSON.parse(Bestanden.lees(p.luister.docent));
    assert.deepEqual(o, JSON.parse(fs.readFileSync(path.join(map, `leerling/${l.nr}-bij-${l.woord}.json`)))); assert.deepEqual(d, JSON.parse(fs.readFileSync(path.join(map, `docent/${l.nr}-bij-${l.woord}.json`))));
    assert.ok(Bestanden.lees(require('../winkel/pakket').bestandRij(bestandVan(l, 'audio')).afdruk).equals(fs.readFileSync(path.join(map, `audio/${l.nr}-Sound-${l.woord}.mp3`))), 'de opname zelf verandert niet');
    vragen += o.questions.length; keuze += o.questions.filter((q) => q.kind === 'single-choice').length; kort += o.questions.filter((q) => q.kind === 'short-answer').length;
    gekoppeld += o.questions.filter((q) => d.answers.filter((a) => a.questionId === q.id).length === 1).length; tijden += o.questions.filter((q) => q.replay.startMs < q.replay.endMs && q.replay.endMs <= p.luister.duur).length;
    // Het werkblad wordt gratis na publicatie. De opname blijft intern. De rest hoort bij het docentpakket.
    const t = Object.fromEntries(C.alsItem({ les_id: lesId(l), id: `proef-${l.id}`, nummer: 0, gemaakt: 0, gegevens: JSON.stringify({ titel: l.titel, ...w }) }, C.aanbodVan(lesId(l))).bestanden.map((b) => [b.rol, b.toegang]));
    assert.deepEqual(t, { audio: 'intern', 'werkblad-pdf': 'gratis', 'werkblad-docx': 'los', handleiding: 'los', 'handleiding-docx': 'los' });
  }
  assert.deepEqual([vragen, keuze, kort, gekoppeld, tijden], [30, 24, 6, 30, 30]);
  assert.ok(!JSON.stringify(rijen.map((r) => r.werk)).includes(plek.replaceAll('\\', '\\\\')), 'er staat geen adres van deze computer in de database');
});

test('L3. Wat je zelf verandert, blijft staan. Ook als de bron anders wordt', async () => {
  const [, l] = LES, id = lesId(l), nu = await ik.haal(`lespakketten/${id}`), weg = bestandVan(l, 'werkblad-docx');
  await ik.zet(`lespakketten/${id}`, { titel: 'In de dierenwinkel (mijn versie)', revisie: nu.revisie, bestanden: nu.bestanden.map((b) => b.id).filter((b) => b !== weg), pakket: { ...nu.pakket, samenvatting: 'Mijn eigen beschrijving van deze luisterles over dieren.' } });
  await ik.handel('bestand-toegang', { les: id, bestand: bestandVan(l, 'audio'), toegang: 'abonnement' });
  const vast = () => JSON.stringify([D.rij('SELECT titel, werk, revisie FROM bibliotheek WHERE id = ?', id), D.rijen('SELECT bestand_id, toegang FROM winkel_bestandstoegang WHERE les_id = ? ORDER BY bestand_id', id)]), eerst = vast(), geteld = telling();
  assert.equal(Lessen.lees(wie, map).zelfde.length, 3); assert.equal(vast(), eerst);
  assert.ok(werkVan(l).pakket.luister, 'de les op het scherm blijft bij de les als je de teksten bewaart');
  const anders = maakMap(path.join(plek, 'anders'), { leerling: (s, n) => { if (n === 1) s.before = 'Een nieuwe startvraag?'; } }), uit = Lessen.lees(wie, anders);
  assert.deepEqual([uit.zelfde.length, uit.conflicten.length], [2, 1]); assert.match(uit.conflicten[0].let_op[0], /blijft zoals hij is/); assert.equal(vast(), eerst); assert.equal(telling(), geteld);
  // Een les in het archief komt ook niet opnieuw binnen
  await ik.handel('les-archiveren', { les: id }); assert.equal(Lessen.lees(wie, map).nieuw.length, 0); await ik.handel('les-herstellen', { les: id });
});

test('L4. Lijkt een les op ander materiaal? Dan melden we het en blijft het andere materiaal staan', async () => {
  const eigen = { id: 'eh-proef-a2-ander', woord: 'zeilboot', nr: '09', titel: 'Op de zeilboot' };
  const zelfdeTitel = maakMap(path.join(plek, 'titel'), { les: (l, n) => { if (n === 0) { l.id = eigen.id; l.title = 'Bij de  Kapper'; } }, leerling: (s, n) => { if (n === 0) s.lessonId = eigen.id; }, docent: (d, n) => { if (n === 0) d.lessonId = eigen.id; } });
  const geteld = telling(), k = Lessen.kijk(zelfdeTitel); assert.equal(k.rijen[0].stand, 'dubbel'); assert.match(k.rijen[0].let_op[0], /al een les “Bij de kapper”/);
  assert.equal(Lessen.lees(wie, zelfdeTitel).conflicten.length, 1); assert.equal(telling(), geteld);
  // Een andere titel, maar wel een opname die al bij een andere les zit
  const zelfdeGeluid = maakMap(path.join(plek, 'geluid'), { les: (l, n) => { if (n === 0) { l.id = eigen.id; l.title = eigen.titel; } }, leerling: (s, n) => { if (n === 0) s.lessonId = eigen.id; }, docent: (d, n) => { if (n === 0) d.lessonId = eigen.id; } });
  assert.match(Lessen.kijk(zelfdeGeluid).rijen[0].let_op[0], /zit al bij “Op de camping”/);
});

test('L5. Een map met fouten: je ziet wat er mis is, en die les komt er niet in', () => {
  const geteld = telling(), stuk = (naam, verander, tekst) => { const r = Lessen.kijk(maakMap(path.join(plek, naam), verander)).rijen[0]; assert.equal(r.stand, 'fout', naam); assert.ok(r.fout.some((f) => tekst.test(f)), `${naam}: ${r.fout.join(' | ')}`); };
  const eerste = (doe) => (x, n) => { if (n === 0) doe(x); };
  stuk('buiten', { les: eerste((l) => { l.files.audio = '../goed/audio/01-Sound-camping.mp3'; }) }, /verwijzing die niet klopt/);
  stuk('plek', { les: eerste((l) => { l.files.worksheetPdf = l.files.teacherPdf; }) }, /verwijzing die niet klopt/);
  stuk('weg', { les: eerste((l) => { l.files.teacherData = 'docent/99.json'; }) }, /staat niet in de map/);
  stuk('lek', { leerling: eerste((s) => { s.questions[2].correctChoice = 'A'; }) }, /ook antwoorden/);
  stuk('duur', { les: eerste((l) => { l.audioDurationMs = 65000; }) }, /duurt 0:20, maar in de lijst staat 1:05/);
  stuk('tijd', { leerling: eerste((s) => { s.questions[9].replay.endMs = 99999; }) }, /Vraag 10 heeft geen goede tijd/);
  stuk('antwoord', { docent: eerste((d) => { d.answers[0].correctChoice = 'D'; }) }, /goede antwoord staat niet bij de keuzes/);
  stuk('mist', { docent: eerste((d) => { d.answers.pop(); }) }, /10 vragen en 9 antwoorden/);
  stuk('punten', { les: eerste((l) => { l.maxScore = 12; }) }, /puntentotaal klopt niet/);
  fs.writeFileSync(path.join(plek, 'punten', 'manifest.json'), '{"schema":"iets anders","lessons":[{}]}'); assert.throws(() => Lessen.kijk(path.join(plek, 'punten')), (f) => /geen lesmap met luisterlessen/.test(f.nl));
  assert.equal(telling(), geteld);
});

// ==================== CONCEPT: ALLEEN IN HET BEHEER ====================

test('L6. Een concept lekt nergens: niet in lijsten, niet met een direct adres en niet met een deelverzoek', async () => {
  const school = await hub.maakSchool('School Luister (verzonnen)'), [l] = LES, id = lesId(l), b = hub.bezoeker(), leerling = await hub.maakMens('luisterleerling', 'leerling', school), docent = await hub.maakMens('luisterdocent', 'docent', school), namen = werkVan(l).bestanden.map((x) => require('../winkel/pakket').bestandRij(x));
  for (const pad of ['/', '/lesmateriaal', '/lesmateriaal?vaardigheid=Listening', '/lesmateriaal?zoek=camping', '/lesmateriaal?zoek=proefwoord', '/gratis', '/prijzen', '/sitemap.xml', '/robots.txt']) {
    const { tekst } = await b.pagina(pad); assert.ok(!/GEHEIM|Op de camping|dierenwinkel|Sound-camping|eh-proef/i.test(tekst.replace(/value="camping"|“camping”/g, '')), pad); assert.ok(!tekst.includes(id), pad);
  }
  const s = slug(l), dicht = [`/luisterles/${s}`, `/luisterles/${s}/docent`, `/luisterles/${s}/opname.mp3`, `/luisterles/${l.id}`, `/luisterles/${id}/opname.mp3`, `/lesmateriaal/${s}`, '/voorvertoning/lesmateriaal', '/voorvertoning/lesmateriaal?zoek=camping', `/voorvertoning/${id}`, `/voorvertoning/${id}/luisterles`, `/voorvertoning/${id}/luisterles/docent`, `/voorvertoning/${id}/luisterles/opname.mp3`, `/voorvertoning/${id}/grade-studio`, ...namen.flatMap((x) => [`/api/beheer/bestanden/${x.id}/download`, `/download/${id}/${x.id}`, `/download/werk/${x.id}`, `/voorbeeld/${x.id}`, `/api/bibliotheek/bestanden/${x.id}`]), `/download/${id}/pakket.zip`, `/api/beheer/lespakketten/${id}`, '/api/beheer/winkel/collectie', '/server/winkel/luisterlessen.js'];
  for (const mens of [b, leerling, docent]) for (const pad of dicht) for (const [koppen, method] of [[{}, 'GET'], [{ range: 'bytes=0-99' }, 'GET'], [{}, 'HEAD']]) {
    const a = await metKop(mens, pad, koppen, method); assert.ok([301, 302, 303, 401, 403, 404, 405].includes(a.status), `${method} ${pad}: ${a.status}`); assert.ok(!/GEHEIM|Sound-|Een schaar/.test(a.inhoud.toString('latin1')), pad); assert.ok(!/audio|pdf/.test(a.koppen.get('content-type') ?? ''), pad);
  }
});

test('L7. In de voorvertoning ziet de eigenaar alles: zoeken, filteren, de les, het docentgedeelte en Grade Studio', async () => {
  const [l] = LES, id = lesId(l), pagina = async (pad) => { const a = await metKop(ik, pad); assert.equal(a.status, 200, pad); assert.match(a.koppen.get('cache-control'), /no-store/); return a.inhoud.toString('utf8'); }, lijst = async (vraag) => kaarten(await pagina(`/voorvertoning/lesmateriaal?${new URLSearchParams(vraag)}`), '/voorvertoning/');
  const { concepten } = await ik.haal('winkel'); assert.deepEqual(concepten.map((x) => x.id).sort(), LES.map(lesId).sort()); assert.ok(concepten.every((x) => x.luister && x.titel), 'het overzicht wijst de weg naar de concepten');
  assert.deepEqual(await lijst({ zoek: 'camping' }), [id]); assert.equal((await lijst({ vaardigheid: 'Listening' })).length, 3);
  const ids = LES.map(lesId).sort(); assert.deepEqual((await lijst({ vaardigheid: 'Listening', erk: 'A2', schoolsoort: 'vmbo-bb', leerjaar: '3' })).sort(), ids); assert.deepEqual((await lijst({ vaardigheid: 'Listening', schoolsoort: 'vmbo-kb' })).sort(), ids); assert.equal((await lijst({ vaardigheid: 'Listening', erk: 'B2' })).length, 0); assert.equal((await lijst({ vaardigheid: 'Listening', schoolsoort: 'vwo' })).length, 0);
  const les = await pagina(`/voorvertoning/${id}`); assert.match(les, /0:20/); assert.match(les, /25 minuten/); assert.match(les, /vmbo basis\/kader/); assert.match(les, new RegExp(`/voorvertoning/${id}/luisterles"`));
  // De pagina voor de klas heeft alle vragen, en nergens een antwoord
  const klas = await pagina(`/voorvertoning/${id}/luisterles`); assert.ok(!/GEHEIM|Sound-camping|fourteen/.test(klas)); assert.equal([...klas.matchAll(/<input type="radio" name="vraag-/g)].length, 24); assert.equal([...klas.matchAll(/<input type="text" id="vraag-/g)].length, 2); assert.equal([...klas.matchAll(/Luister dit stukje terug/g)].length, 10); assert.ok(!/autoplay/.test(klas)); assert.match(klas, /data-van="250" data-tot="1750"/); assert.match(klas, /Werkblad downloaden/); assert.ok(klas.includes(`/api/beheer/bestanden/${bestandVan(l, 'werkblad-pdf')}/download`)); assert.match(klas, /nog|Intern/);
  const doc = await pagina(`/voorvertoning/${id}/luisterles/docent`); for (const t of ['GEHEIM uitleg 10', 'GEHEIM veertien', '14, fourteen', 'GEHEIM Hello', 'GEHEIM sample', 'Een spelfout'.slice(4)]) assert.ok(doc.includes(t), t); assert.equal([...doc.matchAll(/\/api\/beheer\/bestanden\/[\w-]+\/download/g)].length, 5);
  assert.match(await pagina(`/voorvertoning/${id}/grade-studio`), /data-max="10"/);
  // De opname, ook in stukken. Zo spoelt een speler door.
  const adres = `/voorvertoning/${id}/luisterles/opname.mp3`, heel = await metKop(ik, adres); assert.equal(heel.status, 200); assert.equal(heel.koppen.get('content-type'), 'audio/mpeg'); assert.match(heel.koppen.get('cache-control'), /no-store/); assert.ok(Math.abs(Mp3.duur(heel.inhoud) - DUUR) < 100);
  const stukje = await metKop(ik, adres, { range: 'bytes=500-899' }); assert.equal(stukje.status, 206); assert.equal(stukje.koppen.get('content-range'), `bytes 500-899/${heel.inhoud.length}`); assert.ok(stukje.inhoud.equals(heel.inhoud.subarray(500, 900)));
  assert.ok((await metKop(ik, adres, { range: 'bytes=-100' })).inhoud.equals(heel.inhoud.subarray(-100))); assert.equal((await metKop(ik, adres, { range: `bytes=${heel.inhoud.length}-` })).status, 416);
  const kop = await metKop(ik, adres, {}, 'HEAD'); assert.equal(kop.status, 200); assert.equal(kop.inhoud.length, 0); assert.equal(Number(kop.koppen.get('content-length')), heel.inhoud.length);
  // Na een blik in de voorvertoning ziet een bezoeker nog steeds niets
  assert.equal(kaarten((await hub.bezoeker().pagina('/lesmateriaal?vaardigheid=Listening')).tekst).length, 0);
});

// ==================== NA PUBLICATIE ====================

test('L8. Gepubliceerd: het werkblad is gratis, en de opname, de antwoorden en de luistertekst blijven dicht', async () => {
  const [l] = LES; await publiceer(l); const s = slug(l), v = versie(l), b = hub.bezoeker(), { tekst } = await b.pagina(`/lesmateriaal/${s}`);
  assert.deepEqual(kaarten((await b.pagina('/lesmateriaal?vaardigheid=Listening')).tekst), [s], 'de andere twee zijn nog een concept'); assert.ok(!/GEHEIM|Opname\.mp3/.test(tekst)); assert.ok(!tekst.includes(`/luisterles/${s}"`), 'geen knop naar een les die je niet mag horen');
  const blad = tekst.match(/href="(\/werkblad\/[^"]+)"/)?.[1]; assert.ok(blad); const pdf_ = await b.pak(blad); assert.equal(pdf_.status, 200); assert.equal(pdf_.koppen.get('content-type'), 'application/pdf'); assert.match(pdf_.inhoud.toString('latin1'), /Werkblad camping/);
  for (const deel of ['', '/docent']) { const a = await b.pak(`/luisterles/${s}${deel}`); assert.ok([302, 303].includes(a.status), `${deel} ${a.status}`); assert.match(a.naar, new RegExp(`^/lesmateriaal/${s}`)); }
  for (const naam of [s, v]) for (const koppen of [{}, { range: 'bytes=0-99' }]) assert.equal((await metKop(b, `/luisterles/${naam}/opname.mp3`, koppen)).status, 404);
  for (const rol of ['audio', 'handleiding', 'handleiding-docx', 'werkblad-docx']) { const a = await b.pak(`/download/${v}/${bestandVan(l, rol)}`); assert.ok([302, 303, 403, 404].includes(a.status), `${rol} ${a.status}`); assert.ok(!/GEHEIM/.test(a.inhoud.toString('latin1'))); }
  assert.deepEqual(L.toegang({ los: new Map(), abonnement: null }, C.opSlug(s)), { opname: false, opdracht: true, docent: false });
});

test('L9. Wie het docentpakket koopt, krijgt antwoorden en tips. De opname pas als jij die keuze maakt', async () => {
  const [l] = LES, id = lesId(l), s = slug(l), koper = hub.bezoeker(); await koper.koop('los', s, 'sam@voorbeeld.nl');
  const doc = await koper.pagina(`/luisterles/${s}/docent`); assert.equal(doc.status, 200); assert.match(doc.tekst, /GEHEIM uitleg 1/); assert.ok(!/<audio/.test(doc.tekst), 'de opname staat nog op Intern'); assert.match(doc.koppen.get('cache-control'), /no-store/); assert.match(doc.koppen.get('x-robots-tag') ?? doc.tekst, /noindex/);
  assert.equal((await koper.pak(`/luisterles/${s}/opname.mp3`)).status, 404); assert.ok(!(await koper.pagina(`/lesmateriaal/${s}`)).tekst.includes('Opname.mp3'));
  // Keuze 1: de opname hoort bij het docentpakket
  await ik.handel('bestand-toegang', { les: id, bestand: bestandVan(l, 'audio'), toegang: 'los' });
  const nieuw = hub.bezoeker(); await nieuw.koop('los', s, 'kim@voorbeeld.nl'); assert.equal((await nieuw.pak(`/luisterles/${s}/opname.mp3`)).status, 200); assert.match((await nieuw.pagina(`/luisterles/${s}`)).tekst, /<audio/); assert.match((await nieuw.pagina('/mijn-toegang')).tekst, new RegExp(`/luisterles/${versie(l)}`));
  const buiten = hub.bezoeker(); assert.equal((await buiten.pak(`/luisterles/${s}/opname.mp3`)).status, 404);
  const lid = hub.bezoeker(); await lid.koop('maand', null, 'noor@voorbeeld.nl'); assert.equal((await lid.pak(`/luisterles/${s}/opname.mp3`)).status, 200); assert.equal((await lid.pak(`/luisterles/${s}/docent`)).status, 200);
  // Keuze 2: iedereen mag de opname horen. De antwoorden blijven dicht.
  const k = await ik.kijk('bestand-toegang', { les: id, bestand: bestandVan(l, 'audio'), toegang: 'gratis' }); assert.equal(k.kan, true); assert.match(JSON.stringify(k.gevolgen), /Iedereen kan de opname horen/);
  await ik.handel('bestand-toegang', { les: id, bestand: bestandVan(l, 'audio'), toegang: 'gratis' });
  const les = await buiten.pagina(`/luisterles/${s}`); assert.equal(les.status, 200); assert.match(les.tekst, /<audio/); assert.ok(!/GEHEIM|fourteen|Voor de docent:/.test(les.tekst)); assert.equal((await metKop(buiten, `/luisterles/${s}/opname.mp3`, { range: 'bytes=0-9' })).status, 206);
  assert.ok([302, 303].includes((await buiten.pak(`/luisterles/${s}/docent`)).status)); assert.match((await buiten.pagina(`/lesmateriaal/${s}`)).tekst, new RegExp(`href="/luisterles/${s}"`));
  // En weer dicht: dat geldt meteen
  await ik.handel('bestand-toegang', { les: id, bestand: bestandVan(l, 'audio'), toegang: 'intern' }); assert.equal((await buiten.pak(`/luisterles/${s}/opname.mp3`)).status, 404); assert.ok([302, 303].includes((await buiten.pak(`/luisterles/${s}`)).status));
});

test('L10. Zonder jouw keuze is een opname nooit open. Ook niet als je hem vervangt, of de hele les gratis maakt', async () => {
  const [, , l] = LES, id = lesId(l); await publiceer(l); await ik.handel('winkel-toegang', { les: id, gratis: true }); const b = hub.bezoeker(), s = slug(l);
  assert.equal((await b.pak(`/luisterles/${s}/opname.mp3`)).status, 404); assert.equal((await b.pak(`/luisterles/${s}/docent`)).status, 200, 'de les is helemaal gratis, dus ook de antwoorden');
  const nieuw = await hub.upload('Bij de kapper (A2) - Opname.mp3', 'leerling', stilte(20, 77)), nu = await ik.haal(`lespakketten/${id}`), oud = bestandVan(l, 'audio'), rollen = { ...nu.pakket.rollen, [nieuw.id]: 'audio' }; delete rollen[oud];
  await ik.zet(`lespakketten/${id}`, { titel: nu.titel, revisie: nu.revisie, bestanden: nu.bestanden.map((x) => (x.id === oud ? nieuw.id : x.id)), pakket: { ...nu.pakket, rollen } }); await ik.handel('les-publiceren', { les: id });
  assert.equal(C.opSlug(s).bestanden.find((x) => x.rol === 'audio').toegang, 'intern'); assert.equal((await b.pak(`/luisterles/${s}/opname.mp3`)).status, 404); assert.equal((await b.pak(`/download/${versie(l)}/${nieuw.id}`)).status, 404);
  assert.equal(Keuring.standaard({ soort: 'mp3', rol: 'audio' }, { luister: null }), 'los', 'bij andere lessen verandert er niets');
});

test('L11. De speler krijgt een kopie met hetzelfde geluid. Deelverzoeken worden goed gelezen', () => {
  const bron = stilte(20, 5), gelijk = Mp3.maakGelijk(bron); assert.equal(Mp3.duur(gelijk), Mp3.duur(bron)); assert.equal(Mp3.maakGelijk(Buffer.from('geen geluid')), null);
  // Een kleiner soort mp3 (MPEG 2), met een titel ervoor en een druk stukje dat ruimte leent van het stukje ervoor
  const klein = stilte2(20, 5), titel = Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 2, 0]), Buffer.alloc(256)]), kopie = Mp3.maakGelijk(Buffer.concat([titel, klein])); assert.equal(Mp3.duur(klein), 19992); assert.equal(Mp3.duur(kopie), 19992);
  const half = Buffer.from(klein); half[192 * 3 + 4] = 40; const m = Mp3.lees(half); assert.equal(m.stukken[3].begin, 3 * (192 - 13) - 40, 'acht bits zeggen hoeveel het leent'); assert.equal(Mp3.lees(Buffer.concat([klein.subarray(0, 192), stilte(1)])), null, 'twee soorten door elkaar lezen we niet');
  assert.deepEqual([L.deel('bytes=0-9', 100), L.deel('bytes=90-', 100), L.deel('bytes=-5', 100), L.deel('bytes=50-500', 100), L.deel(undefined, 100), L.deel('bytes=0-1,5-6', 100), L.deel('bytes=100-', 100), L.deel('bytes=9-3', 100)], [[0, 9], [90, 99], [95, 99], [50, 99], null, null, false, false]);
});

test('L12. Een tweede lesmap komt naast de eerste te staan. De eerste lessen veranderen niet, en een naam met een é werkt overal', async () => {
  const TWEE = [{ woord: 'cafe', id: 'eh-proef-a2-cafe', titel: 'Mila in het café', nr: '19' }, { woord: 'asiel', id: 'eh-proef-a2-asiel', titel: 'Sem in het asiel', nr: '20' }], vast = () => JSON.stringify(LES.map((l) => D.rij('SELECT * FROM bibliotheek WHERE id = ?', lesId(l)))), eerst = vast();
  // Windows pakt soms uit in een map met dezelfde naam. Ook dan vinden we de lijst.
  const buitenste = path.join(plek, 'English-Hub-Listening-A2-Proef'), tweede = maakMap(path.join(buitenste, 'English-Hub-Listening-A2-Proef'), { les: (x, n) => { if (!n) x.searchTerms = ['bijbaan']; }, leerling: (s, n) => { s.before = `Nieuwe startvraag ${n}?`; } }, TWEE);
  // De stille opnames zijn hier precies gelijk aan die van de eerste map. Maak ze anders, anders lijkt het dezelfde les.
  for (const [n, l] of TWEE.entries()) fs.writeFileSync(path.join(tweede, `audio/${l.nr}-Sound-${l.woord}.mp3`), stilte(20, 40 + n));
  const uit = Lessen.lees(wie, buitenste); assert.deepEqual([uit.nieuw.length, uit.fouten, uit.conflicten], [2, [], []]); assert.equal(Lessen.lees(wie, buitenste).zelfde.length, 2);
  assert.equal(vast(), eerst, 'de lessen uit de eerste map zijn precies hetzelfde gebleven'); assert.equal(D.rij("SELECT COUNT(*) AS n FROM winkel_bronnen WHERE collectie = 'listening'").n, LES.length + 2);
  assert.ok(TWEE.every((l) => D.rij('SELECT status FROM bibliotheek WHERE id = ?', lesId(l)).status === 'concept'));
  const [l] = TWEE, vind = async (woord, begin) => kaarten((await metKop(begin.startsWith('/voor') ? ik : hub.bezoeker(), `${begin}lesmateriaal?zoek=${encodeURIComponent(woord)}`)).inhoud.toString('utf8'), begin.startsWith('/voor') ? '/voorvertoning/' : '/lesmateriaal/');
  for (const woord of ['café', 'cafe', 'bijbaan']) assert.deepEqual(await vind(woord, '/voorvertoning/'), [lesId(l)], woord);
  await publiceer(l); assert.match(slug(l), /^mila-in-het-cafe/); assert.deepEqual(await vind('cafe', '/'), [slug(l)]);
  const b = await metKop(hub.bezoeker(), `/werkblad/${slug(l)}.pdf`); assert.equal(b.status, 200); assert.ok(b.koppen.get('content-disposition').includes(encodeURIComponent('Mila in het café')));
  for (const rol of ['audio', 'handleiding', 'handleiding-docx', 'werkblad-docx']) assert.ok((await metKop(hub.bezoeker(), `/download/${versie(l)}/${bestandVan(l, rol)}`)).status >= 300, rol);
});

// ==================== EEN MAP MET TWEE LIJSTEN ====================

// Een ander soort pakket, zoals English-Hub-A1-Lang: geen manifest.json, maar één lijst met vragen en één lijst met antwoorden.
// De opnames zijn van het kleinere soort mp3 (MPEG 2). In de pdf's staat het oude logo.
const SET = [{ nr: '01', titel: 'Een nieuwe kat?', soorten: ['choice', 'short', 'choice'] }, { nr: '02', titel: 'De zolder', soorten: ['choice', 'match', 'match', 'match'] }, { nr: '03', titel: 'Soep maken', soorten: ['choice', 'order', 'order'] }].map((l) => ({ ...l, id: `a1-proef-${l.nr}`, map: `${l.nr}-${l.titel.replace(/[^a-z]+/gi, '-').replace(/-$/, '')}` }));
const BAK = ['Onder het raam', 'Op de kast', 'In de doos', 'Naast de deur'];
function stilte2(seconden, extra) { const blok = Buffer.alloc(192); blok.set([0xff, 0xf3, 0x84, 0xc0]); blok[60] = extra; return Buffer.concat(Array(Math.round(seconden * 24000 / 576)).fill(blok)); }
const VORM = 'n\n1 2 m\n9 2 l\n9.5 2 10 2.5 10 3 c\nh\n', OUD_LOGO = `q\n.098039 .298039 .619608 rg\n${VORM}f*\nQ\nq\n0 .423529 .388235 rg\n1 1 1 RG\n1 w\n${VORM}B*\nQ\nq\n1 1 1 RG\n1.3 w\nn 3 4 m 8 4 l S\nQ\n.066667 .176471 .278431 rg\nBT 1 0 0 1 56 780 Tm /F1 12.4 Tf 14.88 TL (English Hub) Tj T* ET\n`;
const pdfMetLogo = (tekst) => pdf(`${tekst}) Tj ET\n${OUD_LOGO}BT /F1 9 Tf 60 40 Td (einde`);
function maakSet(doel, verander = {}) {
  const lessen = SET.map((l, n) => {
    const vragen = l.soorten.map((kind, i) => ({ number: i + 1, prompt: `Proefvraag ${l.nr}.${i + 1}`, kind, options: kind === 'choice' ? ['Een kat', 'Een vis', 'Het regent.'] : [] }));
    const zinnen = Array.from({ length: 6 }, (_, i) => ({ speaker: i % 2 ? 'Kim' : 'Sam', text: `GEHEIM line ${i + 1} of ${l.nr}.`, begin: 1.64 + i * 3, end: 3.8 + i * 3 }));
    const s = { number: l.nr, id: `A1-Proef-${l.nr}`, title: l.titel, aim: 'Ik herken een plek in een kort gesprek.', tactic: 'Let op de plek.', starter: 'Wat zie je op zolder?', target: 'Can you help me?', help: 'Kun je me helpen?', transfer: 'Vraag je buur om hulp.', tonePrompt: 'Hoe klinkt Sam?', audio: `${l.map}/A1-Proef-${l.nr}.mp3`, worksheet: `${l.map}/A1-Proef-${l.nr}-Werkblad.pdf`, durationSeconds: 20.02, questions: vragen, ...(l.soorten.includes('match') && { bank: BAK }), ...(l.soorten.includes('order') && { order: 'Schrijf bij vraag 2 en 3 een 1 of 2.' }) };
    const d = { id: s.id, title: l.titel, teacherSheet: `Per-gesprek/A1-Proef-${l.nr}-Docent.pdf`, tone: { prompt: s.tonePrompt, time: 1.64, example: 'GEHEIM Sam klinkt blij.' }, transcript: zinnen, answers: vragen.map((q, i) => ({ number: q.number, startSeconds: zinnen[i].begin, solution: q.kind === 'choice' ? (i ? 'C. Het regent.' : 'B. Een vis') : q.kind === 'match' ? `${'DAC'[i - 1]}. ${BAK['DAC'.charCodeAt(i - 1) - 65]}.` : 'GEHEIM drie. Ook goed is 3.' })) };
    verander.leerling?.(s, n); verander.docent?.(d, n);
    for (const m of [`Leerlingen/${l.map}`, 'Docent/Per-gesprek']) fs.mkdirSync(path.join(doel, m), { recursive: true });
    fs.writeFileSync(path.join(doel, 'Leerlingen', l.map, `A1-Proef-${l.nr}.mp3`), stilte2(20, n + 1)); fs.writeFileSync(path.join(doel, 'Leerlingen', l.map, `A1-Proef-${l.nr}-Werkblad.pdf`), pdfMetLogo(`Werkblad proef ${l.nr}`)); fs.writeFileSync(path.join(doel, 'Docent/Per-gesprek', `A1-Proef-${l.nr}-Docent.pdf`), pdfMetLogo(`GEHEIM blad ${l.nr}`));
    return [s, d];
  });
  const kop = { level: 'A1', skill: 'listening', audioLanguage: 'en', instructionLanguage: 'nl' };
  fs.writeFileSync(path.join(doel, 'Leerlingen/Listening-A1-opdrachten.json'), JSON.stringify({ ...kop, lessons: lessen.map(([s]) => s) })); fs.writeFileSync(path.join(doel, 'Docent/Listening-A1-antwoorden.json'), JSON.stringify({ ...kop, lessons: lessen.map(([, d]) => d) }));
  return doel;
}
const setLes = (l) => ({ id: l.id });

test('L13. Een map met twee lijsten wordt omgezet naar gewone luisterlessen. Er komt niets bij en er valt niets weg', async () => {
  const set = maakSet(path.join(plek, 'English-Hub-A1-Proef')), geteld = telling(), k = await ik.maak('winkel/luisterlessen/kijk', { map: set });
  assert.deepEqual(k.rijen.map((r) => [r.titel, r.stand, r.voor, r.opname, r.bestanden, r.vragen]), SET.map((l) => [l.titel, 'nieuw', 'A1, vmbo', '0:20', 3, l.soorten.length])); assert.equal(k.logos, 6); assert.equal(telling(), geteld);
  // Je mag ook een van de lijsten aanwijzen, of de map Leerlingen of Docent
  for (const pad of ['Leerlingen', 'Docent', 'Leerlingen/Listening-A1-opdrachten.json']) assert.equal(Lessen.kijk(path.join(set, pad)).goed, 3, pad);
  const uit = Lessen.lees(wie, set); assert.deepEqual([uit.nieuw.length, uit.fouten, uit.conflicten, uit.nieuw.flatMap((x) => x.let_op)], [3, [], [], []]); const na = telling(); assert.equal(Lessen.lees(wie, set).zelfde.length, 3); assert.equal(telling(), na);
  const les = (l) => { const w = werkVan(setLes(l)), p = w.pakket; return { w, p, o: JSON.parse(Bestanden.lees(p.luister.leerling)), d: JSON.parse(Bestanden.lees(p.luister.docent)) }; };
  for (const [n, l] of SET.entries()) {
    const { p, o, d } = les(l), s = JSON.parse(fs.readFileSync(path.join(set, 'Leerlingen/Listening-A1-opdrachten.json'))).lessons[n], a = JSON.parse(fs.readFileSync(path.join(set, 'Docent/Listening-A1-antwoorden.json'))).lessons[n];
    assert.deepEqual([p.erk, p.schoolsoorten, p.leerjaren, p.punten, p.fasen, p.rechten.akkoord], [['A1'], ['vmbo-bb', 'vmbo-kb', 'vmbo-gt'], [], l.soorten.length, [], false], 'de klas staat niet in de bron, dus vullen we die niet in');
    assert.deepEqual(Object.values(p.rollen).sort(), ['audio', 'handleiding', 'werkblad-pdf']); assert.deepEqual(p.doelen, [s.aim]);
    assert.deepEqual([o.before, o.after.target, o.after.meaning, o.after.task, o.after.tone], [s.starter, s.target, s.help, s.transfer, s.tonePrompt]); assert.deepEqual(o.questions.map((q) => [q.number, q.question]), s.questions.map((q) => [q.number, q.prompt]));
    assert.deepEqual(d.transcript, a.transcript.map((r) => ({ speaker: r.speaker, text: r.text, startMs: Math.round(r.begin * 1000), endMs: Math.round(r.end * 1000) })));
    for (const [i, q] of o.questions.entries()) { const x = d.answers[i], bron = a.answers[i].solution; assert.equal(x.explanation, `Je hoort: “${a.transcript[i].text}”`); assert.deepEqual(q.replay, { startMs: 1640 + i * 3000, endMs: 4100 + i * 3000 }); if (q.options) assert.equal(`${x.correctChoice}. ${q.options[x.correctChoice]}`.replace(/\.$/, ''), bron.replace(/\.$/, '')); else assert.equal(x.modelAnswer, bron); }
    assert.ok(!/GEHEIM|solution|correctChoice|transcript/.test(JSON.stringify(o)), 'bij de vragen zit geen antwoord');
  }
  const [een, twee, drie] = SET.map((l) => les(l).o.questions);
  assert.deepEqual(Object.values(een[0].options), ['Een kat', 'Een vis', 'Het regent.']); assert.ok(twee.slice(1).every((q) => JSON.stringify(Object.values(q.options)) === JSON.stringify(BAK))); assert.deepEqual(drie.map((q) => [q.kind, q.note]), [['single-choice', undefined], ['short-answer', 'Schrijf bij vraag 2 en 3 een 1 of 2.'], ['short-answer', undefined]]);
});

test('L14. Op de kopieën staat het logo van de website. De lesmap zelf verandert niet, en de opname is precies dezelfde', () => {
  const Logo = require('../winkel/logo'), set = path.join(plek, 'English-Hub-A1-Proef'), [l] = SET, vak = path.join(set, 'Leerlingen', l.map), haal = (rol) => Bestanden.lees(require('../winkel/pakket').bestandRij(bestandVan(setLes(l), rol)).afdruk), blad = fs.readFileSync(path.join(vak, `A1-Proef-${l.nr}-Werkblad.pdf`));
  assert.match(blad.toString('latin1'), /\.098039 \.298039/, 'in de lesmap staat het oude logo nog'); assert.equal(Logo.zet(blad, 'pdf').aantal, 1);
  for (const rol of ['werkblad-pdf', 'handleiding']) assert.equal(Logo.zet(haal(rol), 'pdf').aantal, 0, rol); assert.ok(haal('werkblad-pdf').equals(Logo.zet(blad, 'pdf').inhoud));
  assert.ok(haal('audio').equals(fs.readFileSync(path.join(vak, `A1-Proef-${l.nr}.mp3`))));
  // Heeft iemand het logo al in de lesmap zelf vervangen? Dan is het nog steeds dezelfde les.
  const zelf = maakSet(path.join(plek, 'English-Hub-A1-Zelf')); for (const x of SET) for (const pad of [`Leerlingen/${x.map}/A1-Proef-${x.nr}-Werkblad.pdf`, `Docent/Per-gesprek/A1-Proef-${x.nr}-Docent.pdf`]) { const op = path.join(zelf, pad); fs.writeFileSync(op, Logo.zet(fs.readFileSync(op), 'pdf').inhoud); }
  const k = Lessen.kijk(zelf); assert.deepEqual([k.logos, ...k.rijen.map((r) => r.stand)], [0, 'zelfde', 'zelfde', 'zelfde']);
});

test('L15. Op het scherm: alle soorten vragen, een toonvraag met een stukje geluid, en alleen bij de docent de antwoorden', async () => {
  const pagina = async (pad) => { const a = await metKop(ik, pad); assert.equal(a.status, 200, pad); return a.inhoud.toString('utf8'); }, id = (n) => lesId(setLes(SET[n]));
  const zolder = await pagina(`/voorvertoning/${id(1)}/luisterles`); assert.ok(!/GEHEIM/.test(zolder)); assert.equal([...zolder.matchAll(/<input type="radio" name="vraag-/g)].length, 3 + 3 * 4); assert.match(zolder, /Can you help me\?/); assert.match(zolder, /Hoe klinkt Sam\?/); assert.match(zolder, /data-van="1640" data-tot="4100" data-wat="de extra vraag"/); assert.ok(!/undefined|Extra uitdaging|Tot slot/.test(zolder));
  const soep = await pagina(`/voorvertoning/${id(2)}/luisterles`); assert.equal([...soep.matchAll(/class="ltip"/g)].length, 1); assert.equal([...soep.matchAll(/placeholder="Nummer"/g)].length, 2);
  const doc = await pagina(`/voorvertoning/${id(0)}/luisterles/docent`); assert.match(doc, /GEHEIM drie\. Ook goed is 3\./); assert.match(doc, /GEHEIM Sam klinkt blij/); assert.match(doc, /\(0:04 tot 0:07\)/, 'net als op het docentenblad: 0:04,6 is daar 0:04'); assert.ok(!/undefined|Ook goed:<|oefenvoorbeelden/.test(doc));
  assert.equal([...doc.matchAll(/\/api\/beheer\/bestanden\/[\w-]+\/download/g)].length, 3); assert.match(await pagina(`/voorvertoning/${id(0)}`), /<dd[^>]*>vmbo<|>vmbo</);
  // Voor een bezoeker bestaat de les nog niet
  for (const deel of ['', '/docent', '/opname.mp3']) assert.ok((await metKop(hub.bezoeker(), `/voorvertoning/${id(0)}/luisterles${deel}`)).status >= 300, deel);
  // De opname van dit kleinere soort mp3 springt ook precies
  const geluid = await metKop(ik, `/voorvertoning/${id(0)}/luisterles/opname.mp3`); assert.equal(geluid.koppen.get('content-type'), 'audio/mpeg'); assert.ok(Math.abs(Mp3.duur(geluid.inhoud) - 20000) < 100); const m = Mp3.lees(geluid.inhoud); assert.ok(m.info, 'de kopie is gemaakt'); assert.equal(m.hz, 24000);
});

test('L16. Klopt er iets niet in de twee lijsten? Dan komt die les er niet in', () => {
  const geteld = telling(), stuk = (naam, verander, tekst) => { const r = Lessen.kijk(maakSet(path.join(plek, `set-${naam}`), verander)).rijen[0]; assert.equal(r.stand, 'fout', naam); assert.ok(r.fout.some((f) => tekst.test(f)), `${naam}: ${r.fout.join(' | ')}`); }, eerste = (doe) => (x, n) => { if (n === 0) doe(x); };
  stuk('mist', { docent: eerste((d) => { d.id = 'A1-Proef-99'; }) }, /niet in de lijst met antwoorden/);
  stuk('titel', { docent: eerste((d) => { d.title = 'Iets anders'; }) }, /andere titel/);
  stuk('letter', { docent: eerste((d) => { d.answers[0].solution = 'A. Een vis'; }) }, /past niet bij de keuzes/);
  stuk('tijd', { docent: eerste((d) => { d.answers[1].startSeconds = 3.3; }) }, /tijd hoort niet bij een zin/);
  stuk('toon', { docent: eerste((d) => { d.tone.time = 99; }) }, /toon klopt niet/);
  stuk('lek', { leerling: eerste((s) => { s.questions[1].solution = 'drie'; }) }, /ook antwoorden/);
  stuk('soort', { leerling: eerste((s) => { s.questions[1].kind = 'essay'; }) }, /soort vraag die we niet kennen/);
  stuk('duur', { leerling: eerste((s) => { s.durationSeconds = 65; }) }, /duurt 0:20, maar in de lijst staat 1:05/);
  stuk('buiten', { leerling: eerste((s) => { s.audio = '../../goed/audio/01-Sound-camping.mp3'; }) }, /verwijzing die niet klopt/);
  stuk('bak', { leerling: (s, n) => { if (n === 1) s.bank = BAK.slice(0, 2); if (n === 0) s.title = ''; } }, /titel/); assert.match(Lessen.kijk(path.join(plek, 'set-bak')).rijen[1].fout.join(' '), /past niet bij de keuzes/);
  fs.writeFileSync(path.join(plek, 'set-bak/Docent/Listening-A1-antwoorden.json'), '{"level":"A2","lessons":[]}'); assert.throws(() => Lessen.kijk(path.join(plek, 'set-bak')), (f) => /geen lesmap met luisterlessen/.test(f.nl));
  assert.equal(telling(), geteld);
});

// ==================== HET LOGO OP LESSEN DIE ER AL ZIJN ====================

// Zo ziet de kop van de luisterlessen op A2 eruit: alleen woorden, zonder logo
const KOP_PDF = 'q 0.0666666667 0.1843137255 0.3137254902 rg\nBT\n51.1 803.039 Td /F1 14 Tf[<01>1<0203040506>2<07>-2<08>1<09>-1<0A0B>]TJ\nET\nQ\nq 0.031372549 0.4196078431 0.3960784314 rg\nBT\n119.05 803.039 Td /F1 10.5 Tf (Luisteren) Tj\nET\nQ\n';
const KOP_WORD = '<w:hdr><w:p><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:i w:val="0"/><w:color w:val="112F50"/><w:sz w:val="28"/></w:rPr><w:t>English Hub</w:t></w:r></w:p></w:hdr>';
const kopPdf = (tekst) => pdf(`${tekst}) Tj ET\n${KOP_PDF}BT /F1 9 Tf 60 40 Td (einde`), kopWord = (tekst) => docx(tekst, { 'word/header1.xml': KOP_WORD, 'word/_rels/document.xml.rels': '<Relationships></Relationships>' });

test('L17. Lessen die er al waren, krijgen het logo in een nieuwe versie. Wie een bestand mag openen, blijft hetzelfde', async () => {
  const Logo = require('../winkel/logo'), Pakket = require('../winkel/pakket'), echt = Logo.zet, WERF = ['manege', 'molen'].map((woord, i) => ({ woord, id: `eh-proef-a2-${woord}`, titel: ['Op de manege', 'Bij de molen'][i], nr: `3${i + 1}` })), doel = maakMap(path.join(plek, 'zonder-logo'), {}, WERF), [m, molen] = WERF;
  for (const l of WERF) { const naam = `${l.nr}-bij-${l.woord}`, geheim = (s) => `GEHEIM handleiding ${s}`; for (const [pad, inhoud] of [[`leerling/${naam}-werkblad.pdf`, kopPdf(`Werkblad ${l.woord}`)], [`docent/${naam}-handleiding.pdf`, kopPdf(geheim(l.woord))], [`docent/${naam}-werkblad.docx`, kopWord(`Werkblad ${l.woord}`)], [`docent/${naam}-handleiding.docx`, kopWord(geheim(l.woord))]]) fs.writeFileSync(path.join(doel, pad), inhoud); }
  // Zo ging het inlezen voordat we het logo erop konden zetten
  Logo.zet = (inhoud) => ({ inhoud, aantal: 0 }); try { const u = Lessen.lees(wie, doel); assert.equal(u.nieuw.length, 2, JSON.stringify([u.conflicten, u.fouten])); } finally { Logo.zet = echt; }
  await publiceer(m); Keuring.zet(lesId(m), bestandVan(m, 'audio'), { toegang: 'gratis' }, wie.id);
  const afdruk = (l, rol) => Pakket.bestandRij(bestandVan(l, rol)).afdruk, toegang = (l) => Object.fromEntries(Object.entries(werkVan(l).pakket.rollen).map(([id, rol]) => [rol, Keuring.regelsVan(lesId(l)).get(id)?.toegang ?? null])), ROL = ['werkblad-pdf', 'werkblad-docx', 'handleiding', 'handleiding-docx'];
  const eerst = { ...werkVan(m), v: versie(m), mag: toegang(m), geluid: bestandVan(m, 'audio'), blad: Bestanden.lees(afdruk(m, 'werkblad-pdf')) }; assert.equal(eerst.mag['werkblad-pdf'], 'gratis');
  // De lesmap is nog dezelfde map, ook al zetten we nu bij het inlezen een logo op de kopie
  assert.deepEqual(Lessen.kijk(doel).rijen.map((r) => [r.stand, r.let_op.length]), [['zelfde', 0], ['zelfde', 0]]);
  const klaar = Lessen.zonderLogo(); assert.deepEqual(klaar.map((l) => [l.titel, l.online, l.klaar, l.delen.length]), [['Bij de molen', false, true, 4], ['Op de manege', true, true, 4]]);
  const uit = Lessen.zetLogos(wie); assert.deepEqual(uit.map((l) => [l.titel, l.bestanden, l.online]), [['Bij de molen', 4, false], ['Op de manege', 4, true]]);
  const na = werkVan(m); assert.deepEqual(toegang(m), eerst.mag); assert.equal(bestandVan(m, 'audio'), eerst.geluid, 'de opname blijft precies hetzelfde bestand'); assert.notEqual(versie(m), eerst.v); assert.equal(versie(molen), null, 'een concept blijft een concept');
  assert.deepEqual({ ...na.pakket, rollen: 0, voorbeelden: 0 }, { ...eerst.pakket, rollen: 0, voorbeelden: 0 }); assert.deepEqual(na.bestanden.map((id) => [na.pakket.rollen[id], Pakket.bestandRij(id).naam]), eerst.bestanden.map((id) => [eerst.pakket.rollen[id], Pakket.bestandRij(id).naam]), 'zelfde volgorde en zelfde namen');
  for (const l of WERF) for (const rol of ROL) { const b = Bestanden.lees(afdruk(l, rol)); assert.equal(Logo.zet(b, rol.endsWith('docx') ? 'docx' : 'pdf').aantal, 0, rol); assert.ok(rol.endsWith('docx') ? Bestanden.leesZip(b).has('word/media/english-hub-logo.png') && Bestanden.leesZip(b).get('word/_rels/header1.xml.rels')().toString().includes('media/english-hub-logo.png') : b.toString('latin1').includes('0.5625 0 0 -0.5625 51.1 816.539 cm') || !b.equals(eerst.blad), rol); }
  // Een bezoeker krijgt het nieuwe werkblad, en nog steeds niets van de docent
  const bezoeker = hub.bezoeker(), a = await metKop(bezoeker, `/werkblad/${slug(m)}.pdf`); assert.equal(a.status, 200); assert.ok(a.inhoud.equals(Bestanden.lees(afdruk(m, 'werkblad-pdf')))); assert.ok(!a.inhoud.equals(eerst.blad));
  for (const rol of ['handleiding', 'handleiding-docx', 'werkblad-docx']) assert.ok((await metKop(bezoeker, `/download/${versie(m)}/${bestandVan(m, rol)}`)).status >= 300, rol);
  // Nog een keer: er is niets meer te doen. En de lesmap opnieuw inlezen geeft geen dubbele les.
  const geteld = telling(); assert.deepEqual([Lessen.zonderLogo(), Lessen.zetLogos(wie)], [[], []]); assert.equal(Lessen.lees(wie, doel).zelfde.length, 2); assert.equal(telling(), geteld);
});

test('L18. Staat er nog een wijziging van de eigenaar open? Dan zetten we de les niet zelf online', async () => {
  const Logo = require('../winkel/logo'), echt = Logo.zet, [l] = [{ woord: 'veerpont', id: 'eh-proef-a2-veerpont', titel: 'Op de veerpont', nr: '35' }], doel = maakMap(path.join(plek, 'zonder-logo-2'), {}, [l]);
  fs.writeFileSync(path.join(doel, `leerling/${l.nr}-bij-${l.woord}-werkblad.pdf`), kopPdf(`Werkblad ${l.woord}`));
  Logo.zet = (inhoud) => ({ inhoud, aantal: 0 }); try { Lessen.lees(wie, doel); } finally { Logo.zet = echt; }
  await publiceer(l); const nu = await ik.haal(`lespakketten/${lesId(l)}`), v = versie(l);
  await ik.zet(`lespakketten/${lesId(l)}`, { titel: 'Op de veerpont, nieuw', revisie: nu.revisie, bestanden: nu.bestanden.map((b) => b.id), pakket: nu.pakket });
  assert.deepEqual(Lessen.zetLogos(wie).map((x) => [x.bestanden, x.online, x.open]), [[1, false, true]]); assert.equal(versie(l), v, 'bezoekers zien nog de oude versie'); assert.equal(D.rij('SELECT titel FROM bibliotheek WHERE id = ?', lesId(l)).titel, 'Op de veerpont, nieuw');
});
