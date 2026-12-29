'use strict';

// Proef: de rekenregels van de hulpmiddelen en de spellen. Alles wat een docent invult, moet een goed antwoord of een duidelijke melding geven.
// Starten: node --test server/proef/tools.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const website = path.join(__dirname, '..', '..');
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const Reken = require('../../js/tools/reken.js');
const Qr = require('../../js/tools/qr.js');
const Woordenlijst = require('../../js/woordenlijst.js');
const KENNIS = fs.readFileSync(path.join(website, 'js/spel/kennis.js'), 'utf8'), Getal = new Function('module', `${KENNIS.slice(KENNIS.indexOf('const Getal = ('))}; return Getal;`)({});   // alleen het deel dat getallen uitschrijft
const { TOOLGROEPEN, TOOLLIJST } = require('../../js/tools/lijst.js');
const kans = (n = 7) => Reken.toeval(n);
const WOORDEN = 'apple bread cheese door elephant flower garden house island jacket kitchen lemon mountain needle orange pencil queen river summer table umbrella village window yellow zebra'.split(' ');

test('T1. Alle hulpmiddelen staan in de lijst en op een pagina', () => {
  assert.equal(TOOLLIJST[0].naam ?? TOOLLIJST[0].titel, 'Grade Studio'); assert.ok(TOOLLIJST.length >= 16, `${TOOLLIJST.length} hulpmiddelen`);
  assert.equal(new Set(TOOLLIJST.map((t) => t.id)).size, TOOLLIJST.length); assert.ok(TOOLGROEPEN.every((g) => g.naam && g.tools.length));
  const code = fs.readdirSync(path.join(website, 'js/tools')).map((n) => fs.readFileSync(path.join(website, 'js/tools', n), 'utf8')).join('\n');
  for (const t of TOOLLIJST) { const [bestand, rest] = t.adres.split(/[?#]/); assert.ok(fs.existsSync(path.join(website, bestand)), t.adres); if (bestand === 'tool.html') assert.ok(new RegExp(`['"\`]?${rest.split('=')[1]}['"\`]?\\s*[:,(]`).test(code), `${t.id} heeft geen eigen code`); }
});

test('T2. Woorden tellen en leestijd', () => {
  assert.deepEqual(Reken.leestijd('', 100), { aantal: 0, seconden: 0 });
  assert.deepEqual(Reken.leestijd('It’s a well-known café. Don’t panic!', 60), { aantal: 6, seconden: 6 });
  assert.equal(Reken.leestijd('one two three', 0).seconden, 0);
});

test('T3. Gatentekst: elk zoveelste woord, een eigen lijst en een hele eerste zin', () => {
  const tekst = 'My name is Sam. I live in a small town near the sea and I like it a lot.', gaten = Reken.kiesGaten(tekst, { regel: 'elke', n: 5 });
  assert.ok(gaten.size > 0); assert.ok([...gaten].every((nr) => nr >= 4), 'de eerste zin blijft heel');
  assert.equal(Reken.stukken(tekst).map((s) => s.woord ?? s.tekst).join(''), tekst, 'er gaat geen teken verloren');
  assert.equal(Reken.kiesGaten(tekst, { regel: 'lijst', lijst: ['SEA', 'town'] }).size, 2); assert.equal(Reken.kiesGaten(tekst, { regel: 'lijst', lijst: ['moon'] }).size, 0);
});

test('T4. Zinnen husselen: nooit dezelfde volgorde, geen verklapte hoofdletter', () => {
  for (let i = 1; i < 60; i += 1) { const u = Reken.husselZin('She is going to the shop.', kans(i)); assert.notEqual(u.delen.join(' ').toLowerCase(), 'she is going to the shop'); assert.ok(u.delen.includes('she')); assert.deepEqual([...u.delen].sort(), ['going', 'is', 'she', 'shop', 'the', 'to']); }
  assert.ok(Reken.husselZin('Go!', kans()).fout); assert.equal(Reken.husselZin('Tom / is going / to school', kans()).delen.length, 3);
});

test('T5. Bingo: genoeg woorden, geen dubbele kaart, elk woord op de afroeplijst', () => {
  assert.match(Reken.bingo(WOORDEN.slice(0, 8), { maat: 3 }, kans()).fout, /9 verschillende/);
  assert.match(Reken.bingo([...WOORDEN.slice(0, 8), 'APPLE'], { maat: 3 }, kans()).fout, /8/, 'dubbele woorden tellen één keer');
  const b = Reken.bingo(WOORDEN, { maat: 4, aantal: 30 }, kans()); assert.equal(b.kaarten.length, 30); assert.equal(new Set(b.kaarten.map((k) => k.join('|'))).size, 30);
  for (const kaart of b.kaarten) { assert.equal(new Set(kaart).size, 16); assert.ok(kaart.every((w) => b.afroep.includes(w))); }
  assert.equal(Reken.bingo(WOORDEN, { maat: 5, aantal: 3, vrij: true }, kans()).kaarten[0][12], null);
});

test('T6. Kruiswoord: elk woord staat er echt, en elke kruising klopt', () => {
  for (const zaad of [1, 2, 3, 99]) {
    const k = Reken.kruiswoord(WOORDEN.slice(0, 14).map((w) => [w, `tip ${w}`]), kans(zaad)); assert.ok(!k.fout);
    for (const [rij, dx, dy] of [[k.across, 1, 0], [k.down, 0, 1]]) for (const w of rij) { assert.equal([...w.letters].map((_, i) => k.rooster[w.y + dy * i][w.x + dx * i].letter).join(''), w.letters); assert.equal(k.rooster[w.y][w.x].nr, w.nr); assert.equal(w.tip, `tip ${w.woord}`); }
    // Lees elke rij en kolom: elk stuk van twee of meer letters moet een echt woord zijn
    const echt = new Set([...k.across, ...k.down].map((w) => w.letters)), regels = [...k.rooster.map((r) => r.map((v) => v?.letter ?? ' ').join('')), ...k.rooster[0].map((_, x) => k.rooster.map((r) => r[x]?.letter ?? ' ').join(''))];
    for (const stuk of regels.flatMap((r) => r.split(/ +/)).filter((s) => s.length > 1)) assert.ok(echt.has(stuk), `${stuk} is geen woord uit de lijst`);
    assert.equal(k.across.length + k.down.length + k.weg.length, 14);
  }
  assert.ok(Reken.kruiswoord([['a', 'x']], kans()).fout); assert.ok(Reken.kruiswoord([['cat', 'x'], ['dog', 'y']], kans()).fout, 'geen gedeelde letter');
  assert.equal(Reken.letters('to go'), 'GO'); assert.equal(Reken.letters('Café-crème'), 'CAFECREME');
});

test('T7. Woordzoeker: elk woord staat op precies één plek', () => {
  for (const richting of ['eenvoudig', 'schuin', 'alles']) { const z = Reken.woordzoeker(WOORDEN.slice(0, 12), { maat: 14, richting }, kans(5)); assert.ok(!z.fout); assert.equal(z.rooster.length, 14); assert.ok(z.rooster.flat().every((l) => /^[A-Z]$/.test(l))); for (const l of z.ligt) assert.equal(Reken.vindIn(z.rooster, l.w).length, 1, l.w); }
  const z = Reken.woordzoeker(['cat', 'cats', 'at', 'extraordinarily'], { maat: 10 }, kans()); assert.ok(z.weg.length >= 3); assert.ok(z.weg.every(([, waarom]) => waarom));
});

test('T8. Groepjes: niemand valt weg en groepen schelen hoogstens één', () => {
  for (const n of [1, 5, 23, 28, 31]) for (const per of [2, 3, 4]) { const wie = Array.from({ length: n }, (_, i) => i + 1), u = Reken.verdeel(wie, { per }, kans()); assert.deepEqual(u.groepen.flat().sort((a, b) => a - b), wie); const maten = u.groepen.map((g) => g.length); assert.ok(Math.max(...maten) - Math.min(...maten) <= 1, `${n} per ${per}: ${maten}`); }
  assert.ok(Reken.verdeel([], { per: 4 }, kans()).fout); assert.ok(Reken.verdeel([1, 2], { groepen: 5 }, kans()).fout);
});

test('T9. Toetsversies: het goede antwoord blijft bij de goede vraag', () => {
  const vragen = Array.from({ length: 12 }, (_, i) => ({ vraag: `Q${i}`, keuzes: [`a${i}`, `b${i}`, `c${i}`], antwoord: 'ABC'[i % 3], goed: `${'abc'[i % 3]}${i}`, opdracht: i < 6 ? 'x' : 'y' }));
  for (let z = 1; z < 30; z += 1) { const v = Reken.versie(vragen, kans(z)); assert.equal(v.length, 12); assert.deepEqual(v.map((x) => x.nr), Array.from({ length: 12 }, (_, i) => i + 1)); for (const x of v) assert.equal(x.keuzes['ABC'.indexOf(x.antwoord)], x.goed); assert.ok(v.slice(0, 6).every((x) => x.opdracht === 'x'), 'dezelfde opdracht blijft bij elkaar'); }
  assert.notDeepEqual(Reken.versie(vragen, kans(1)).map((x) => x.vraag), Reken.versie(vragen, kans(2)).map((x) => x.vraag));
});

test('T10. Rubric: leeg is niet nul, en de weging telt', () => {
  assert.equal(Reken.rubricScore([{ gewicht: 1, punten: 3 }, { gewicht: 2, punten: null }], 3).score, null);
  const r = Reken.rubricScore([{ gewicht: 1, punten: 0 }, { gewicht: 2, punten: 3 }], 3); assert.equal(r.vol, 9); assert.equal(r.score, 6); assert.equal(r.open, 0);
});

test('T11. Antwoorden vergelijken: hoofdletters en leestekens maken niet uit, een ander woord wel', () => {
  assert.ok(Reken.klopt('  look behind the green door. ', ['Look behind the green door'])); assert.ok(Reken.klopt("don't", ['don’t'])); assert.ok(!Reken.klopt('look behind the blue door', ['Look behind the green door'])); assert.ok(!Reken.klopt('', ['Thursday']));
});

test('T12. QR: de code geeft dezelfde link terug, en een onveilige link wordt geweigerd', () => {
  for (const link of ['https://a.nl/', 'https://samkurot.github.io/English-Hub/materiaal.html?id=land/jamaica', `https://voorbeeld.nl/${'lang/'.repeat(30)}`]) assert.equal(Qr.lees(Qr.maak(link)), link);
  for (const fout of ['', 'C:\\Users\\les.pdf', 'file:///les.html', 'javascript:alert(1)', 'http://localhost:3000/les', 'http://192.168.1.4/les', 'https://a.nl/les?token=abc', 'https://jan:geheim@a.nl/', 'hallo']) assert.ok(Qr.keur(fout).fout, fout || '(leeg)');
  assert.equal(Qr.keur('voorbeeld.nl/les').link, 'https://voorbeeld.nl/les');
});

test('T13. Een eigen woordenlijst: scheidingstekens, accenten, dubbele woorden en foutregels', () => {
  for (const teken of ['\t', ';', ',', '=', ' - ']) assert.deepEqual(Woordenlijst.lees(`cat${teken}kat\ndog${teken}hond`).woorden.map((w) => w.slice(0, 2)), [['cat', 'kat'], ['dog', 'hond']], JSON.stringify(teken));
  const l = Woordenlijst.lees('Engels;Nederlands;Voorbeeld\ncafé;café;"Hello; bye"\ncat;kat\nCat;kat\ncat;poes\n;leeg\nalone'); assert.equal(l.woorden.length, 2); assert.deepEqual(l.woorden[0], ['café', 'café', 'Hello; bye']); assert.equal(l.woorden[1][1], 'kat / poes'); assert.equal(l.dubbel.length, 2); assert.deepEqual(l.fouten.map(([nr]) => nr), [6, 7]);
  const veel = Woordenlijst.lees(Array.from({ length: Woordenlijst.MAX + 5 }, (_, i) => `w${i};n${i}`).join('\n')); assert.equal(veel.woorden.length, Woordenlijst.MAX); assert.equal(veel.fouten.length, 1);
  const csv = Woordenlijst.alsCsv({ woorden: [['=1+1', 'som', ''], ['a "b"', 'c;d', '']] }); assert.ok(csv.includes("'=1+1")); assert.ok(csv.includes('"a ""b"""')); assert.deepEqual(Woordenlijst.lees(csv).woorden[1].slice(0, 2), ['a "b"', 'c;d']);
  assert.deepEqual(Woordenlijst.lees('').woorden, []);
});

test('T14. Getallen in het Engels', () => {
  for (const [n, t] of [[0, 'zero'], [21, 'twenty-one'], [100, 'one hundred'], [115, 'one hundred and fifteen'], [1005, 'one thousand and five'], [12340, 'twelve thousand three hundred and forty'], [2.5, 'two point five']]) assert.equal(Getal.inWoorden(n), t);
});

test('T15. Vijftien spellen met kloppende inhoud', () => {
  const map = path.join(website, 'activiteiten/spel'), alle = fs.readdirSync(map); assert.equal(alle.length, 15);
  for (const naam of alle) {
    const { spel } = JSON.parse(fs.readFileSync(path.join(map, naam), 'utf8')); assert.ok(spel.sets.length >= 2, naam);
    for (const s of spel.sets) {
      if (spel.vorm === 'sloten') { for (const slot of s.sloten) { assert.ok(slot.hints.length >= 2 && slot.antwoord.length, slot.naam); assert.ok(slot.antwoord.every((a) => Reken.klopt(a, slot.antwoord))); } assert.equal([...s.deur.code].sort().join(''), s.sloten.map((x) => x.cijfer).sort().join(''), `${naam}: de code van de deur`); }
      if (spel.vorm === 'letters') for (const [letter, rij] of Object.entries(s.letters)) { assert.equal(rij.length, s.vakken.length); for (const w of rij) assert.equal(w[0].toUpperCase(), letter, w); }
      if (spel.vorm === 'vlaggen') for (const [code] of s.items) assert.ok(fs.existsSync(path.join(website, 'fotos/vlaggen', `${code}.svg`)), code);
      if (spel.vorm === 'hints') for (const [woord, hints] of s.items) { assert.equal(hints.length, 5, woord); assert.ok(!hints.join(' ').toLowerCase().includes(woord.replace(/^(a|an|the) /, '').toLowerCase()), `${woord} staat in een hint`); }
      if (naam === 'no-go-words.json') for (const [woord, verboden] of s.items) { assert.ok(verboden.length >= 4, woord); assert.ok(!verboden.includes(woord)); }
      if (spel.vorm === 'zinnen') for (const [zin, goed, uitleg] of s.items) { assert.ok(uitleg, zin); assert.notEqual(zin, goed); }
      if (spel.vorm === 'getallen') for (const [vraag, getal] of s.items) assert.ok(Number.isFinite(getal), vraag);
    }
  }
});
