'use strict';

// Proef: alle activiteiten in de map activiteiten. Starters, lessen, invallessen, spellen, projecten, landen, film, examens, woorden en literatuur.
// We kijken na of elke les compleet is, of de tijden kloppen en of er niets ontbreekt.
// Starten: node --test server/proef/inhoud.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const website = path.join(__dirname, '..', '..'), map = path.join(website, 'activiteiten'), lees = (b) => fs.readFileSync(path.join(website, b), 'utf8');
const { GRAMMATICA } = require('../../js/onderwerpen.js');
const soorten = fs.readdirSync(map, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const alles = soorten.flatMap((soort) => fs.readdirSync(path.join(map, soort)).filter((n) => n.endsWith('.json')).map((n) => ({ id: `${soort}/${n.slice(0, -5)}`, soort, ...JSON.parse(lees(`activiteiten/${soort}/${n}`)) })));
const van = (soort) => alles.filter((a) => a.soort === soort), lijst = JSON.parse(lees('materiaal.json'));
const paden = (a) => (a.lessen ?? a.routes ?? (a.stappen ? [a] : [])), minuten = (r) => r.stappen.reduce((s, x) => s + x.min, 0);
const teksten = (x) => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(teksten) : x && typeof x === 'object' ? Object.entries(x).filter(([k]) => !['adres', 'zoek', 'familie', 'onderwerpen'].includes(k)).flatMap(([, w]) => teksten(w)) : []);
const knopen = (x) => (Array.isArray(x) ? x.flatMap(knopen) : x && typeof x === 'object' ? [x, ...Object.values(x).flatMap(knopen)] : []);
const klacht = (fouten) => assert.equal(fouten.length, 0, `\n${fouten.slice(0, 25).join('\n')}`);

test('I1. Van elke soort is er genoeg', () => {
  const aantal = Object.fromEntries(soorten.map((s) => [s, van(s).length]));
  for (const [soort, n] of Object.entries({ starter: 48, inval: 8, spel: 15, project: 15, film: 3, woorden: 14, examen: 15 })) assert.equal(aantal[soort], n, soort);
  assert.equal(van('land').filter((a) => a.land).length, 10); assert.equal(aantal.land, 11);
  for (const n of ['A1', 'A2', 'B1', 'B2']) assert.ok(van('literatuur').some((a) => a.groep === 'verhaal' && a.niveaus.length === 1 && a.niveaus[0] === n), `verhaal ${n}`);
  for (const id of ['eight-twenty-nine', 'reading-journal', 'book-report', 'character-analysis', 'creative-tasks', 'book-club-cards', 'one-class-many-books', 'the-right-book']) assert.ok(alles.some((a) => a.id === `literatuur/${id}`), id);
});

test('I2. Elke activiteit is compleet', () => {
  const fouten = [], onderwerpen = new Set(GRAMMATICA.map((o) => o.id));
  for (const a of alles) {
    for (const veld of ['titel', 'nl', 'zin', 'printer', 'apparaat']) if (typeof a[veld] !== 'string' || !a[veld].trim()) fouten.push(`${a.id}: ${veld} ontbreekt`);
    for (const veld of ['onderdeel', 'niveaus', 'doelgroepen', 'leerjaren', 'werkvormen', 'doelen']) if (!a[veld]?.length) fouten.push(`${a.id}: ${veld} is leeg`);
    if (a.niveaus.some((n) => !['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(n))) fouten.push(`${a.id}: vreemd niveau`);
    for (const o of a.onderwerpen ?? []) if (!onderwerpen.has(o)) fouten.push(`${a.id}: onderwerp ${o} bestaat niet`);
    if (!lijst.some((x) => x.id === a.id)) fouten.push(`${a.id} staat niet in materiaal.json`);
    if (!paden(a).length && !a.spel) fouten.push(`${a.id}: geen stappen`);
  }
  klacht(fouten);
});

test('I3. De stappen passen bij de blokken, en de tijden kloppen', () => {
  const fouten = [];
  for (const a of alles) for (const [i, r] of paden(a).entries()) {
    const t = minuten(r); if (!(t > 0 && t <= 90)) fouten.push(`${a.id} route ${i + 1}: ${t} minuten`); if (a.lessen && t !== 45) fouten.push(`${a.id} les ${i + 1}: ${t} minuten in plaats van 45`);
    for (const s of r.stappen) { if (!(s.min > 0) || !s.kop || !s.doe) fouten.push(`${a.id}: stap ${s.kop} is niet compleet`); for (const b of [s.blok ?? []].flat()) if (!a.blokken?.[b] && !(a.spel && (['regels', 'spel'].includes(b) || /^set-\d+$/.test(b)))) fouten.push(`${a.id}: blok ${b} ontbreekt`); }
  }
  klacht(fouten);
});

test('I4. Elke vraag heeft een antwoord, en elke keuze bestaat', () => {
  const fouten = [];
  for (const a of alles) for (const [naam, blok] of Object.entries(a.blokken ?? {})) for (const v of blok.vragen ?? []) {
    if (v.antwoord === undefined || v.antwoord === '') fouten.push(`${a.id} ${naam}: geen antwoord bij “${v.vraag ?? v.nl}”`);
    if (v.keuzes && /^[A-H]$/.test(v.antwoord) && !v.keuzes['ABCDEFGH'.indexOf(v.antwoord)]) fouten.push(`${a.id} ${naam}: keuze ${v.antwoord} bestaat niet`);
    if (/^\d+[.)] /.test(v.vraag ?? v.nl ?? '')) fouten.push(`${a.id} ${naam}: “${v.vraag ?? v.nl}” heeft zelf een nummer. De website zet dat er al bij.`);
    if (v.keuzes && new Set(v.keuzes).size !== v.keuzes.length) fouten.push(`${a.id} ${naam}: dubbele keuze bij “${v.vraag}”`);
  }
  klacht(fouten);
});

test('I5. Teksten zijn af: sterretjes in paren, geen resten, Britse spelling', () => {
  const fouten = [], amerikaans = /\b(color|colors|favorite|favorites|neighbor|neighbors|neighborhood|behavior|gray|theater|traveling|traveled|canceled|jewelry|aluminum|realize[ds]?|organize[ds]?|apologize[ds]?|recognize[ds]?)\b/i, mag = new Set(['woorden/british-american', 'woorden/spelling', 'land/united-states']);
  for (const a of alles) for (const t of teksten({ ...a, id: '', bron: [] })) {
    if ((t.match(/\*/g)?.length ?? 0) % 2) fouten.push(`${a.id}: los sterretje in “${t.slice(0, 80)}”`);
    if (/TODO|lorem|undefined|\[object|XXX/.test(t) || /[a-z] {2,}[a-z]/.test(t)) fouten.push(`${a.id}: rest in “${t.slice(0, 80)}”`);
    if (!mag.has(a.id) && amerikaans.test(t)) fouten.push(`${a.id}: Amerikaanse spelling “${t.match(amerikaans)[0]}”`);
    if (/<\/?[a-z][^>]*>/i.test(t)) fouten.push(`${a.id}: html in “${t.slice(0, 60)}”`);
  }
  klacht(fouten);
});

test('I6. Beelden, bronnen en links bestaan', () => {
  const fouten = [];
  for (const a of alles) {
    for (const k of knopen(a)) if (k.beeld?.adres) { if (!fs.existsSync(path.join(website, k.beeld.adres))) fouten.push(`${a.id}: ${k.beeld.adres} ontbreekt`); if (!k.beeld.alt) fouten.push(`${a.id}: beeld zonder tekst`); }
    for (const b of a.bron ?? []) if (!b.naam || (b.adres && !/^https:\/\//.test(b.adres))) fouten.push(`${a.id}: bron ${b.naam ?? '?'}`);
  }
  klacht(fouten);
});

test('I7. De projecten hebben de juiste lengte, rollen, een voorbeeld en een rubric', () => {
  const uren = { 'design-a-theme-park': 4, 'create-your-own-country': 5, 'travel-agency': 3, 'murder-mystery': 2, 'shark-tank': 4 }, aantallen = van('project').map((a) => a.lessen.length);
  assert.ok(aantallen.every((n) => n >= 1 && n <= 6)); assert.ok(aantallen.includes(1) && aantallen.includes(6));
  for (const [id, n] of Object.entries(uren)) { const a = alles.find((x) => x.id === `project/${id}`); if (a) assert.equal(a.lessen.length, n, id); }
  for (const a of van('project')) { for (const b of ['teamrollen', 'voorbeeld', 'logboek', 'rubric']) assert.ok(a.blokken[b], `${a.id}: ${b}`); assert.ok(a.rubricpunten > 0 && a.rubricpunten % 3 === 0, a.id); for (const l of a.lessen) assert.ok(l.product && l.controle, `${a.id}: ${l.naam}`); assert.ok(a.nakijken.some((n) => n.kop === 'Beoordelen')); }
});

test('I8. De landen hebben elf onderdelen, een kaart en een quiz met antwoorden', () => {
  const koppen = ['The place', 'The past', 'Culture', 'Food', 'School', 'Places to visit', 'Traditions', 'Language', 'Did you know?'];
  const pagina = lees('js/landen.js'), wereld = lees('fotos/kaart/wereld.svg');
  for (const a of van('land').filter((x) => x.land)) {
    const kort = a.id.slice(5), gezien = knopen(a.blokken).map((k) => k.kop).filter((k) => typeof k === 'string'); for (const k of koppen) assert.ok(gezien.includes(k), `${kort}: ${k}`);
    assert.equal(a.blokken.quiz.vragen.length, 8, kort); assert.ok(a.blokken.onderzoek, kort); assert.ok(a.bron.length >= 3, kort);
    for (const v of ['hoofdstad', 'inwoners', 'talen', 'geld']) assert.ok(a.land[v], `${kort}: ${v}`); assert.match(a.land.inwoners, /\(.*20\d\d\)/, `${kort}: jaartal bij de inwoners`);
    for (const b of [`fotos/vlaggen/${a.land.vlag}.svg`, `fotos/kaart/${kort}.svg`]) assert.ok(fs.existsSync(path.join(website, b)), b);
    assert.ok(new RegExp(`['"]?${kort}['"]?: \\{ x:`).test(pagina), `${kort} staat niet op de kaart`); if (!['singapore', 'jamaica'].includes(kort)) assert.ok(wereld.includes(`data-land="${kort}"`), kort);
  }
});

test('I9. De filmlessen: kijktijd apart, gevoelige onderwerpen, geen tijdcodes en één les zonder scherm', () => {
  for (const a of van('film')) { assert.ok(a.gevoelig && a.toegang, a.id); assert.ok(!teksten(a).some((t) => /\b\d{1,2}:\d{2}(:\d{2})?\b/.test(t)), `${a.id}: tijdcode`); const les = paden(a); assert.ok(les.length); if (a.kijktijd) { assert.equal(les.length, 2); assert.ok(a.blokken.kijkblad && a.blokken.woorden && a.blokken.schrijven && a.blokken.discussie, a.id); } }
  assert.equal(van('film').filter((a) => !a.kijktijd).length, 1);
});

test('I10. De woordenlijsten hebben elk minstens tien items', () => {
  for (const a of van('woorden')) { const items = a.lijst?.items ?? a.lijst?.woorden ?? a.lijst; assert.ok(Array.isArray(items) && items.length >= 10, `${a.id}: ${items?.length}`); const en = items.map((i) => JSON.stringify(Array.isArray(i) ? i[0] : i.en ?? i.woord ?? i)); assert.equal(new Set(en).size, en.length, `${a.id}: dubbel`); }
});

test('I11. De kalender: elk thema uit de opdracht, met een echte les, en datums die bestaan', () => {
  const { KALENDER, Kalender } = new Function(`${lees('js/kalendergegevens.js')};${lees('js/kalender.js')};return { KALENDER, Kalender };`)();
  const nodig = { 9: ['Back to School', 'Introductions'], 10: ['Halloween', 'Black History Month UK'], 11: ['Guy Fawkes Night', 'Thanksgiving in de VS'], 12: ['Christmas', 'New Year’s Traditions'], 1: ['New Year’s Resolutions'], 2: ['Valentine’s Day', 'Black History Month US'], 3: ['St Patrick’s Day', 'World Book Day UK'], 4: ['Earth Day', 'April Fools’ Day'], 5: ['Exam Preparation', 'Eurovision'], 6: ['Summer Holidays', 'Environment'], 7: ['End-of-Year Activities'], 8: ['International Youth Day', 'Travel'] };
  for (const [maand, namen] of Object.entries(nodig)) for (const naam of namen) { const t = KALENDER.find((k) => k.naam === naam && k.maand === Number(maand)); assert.ok(t, naam); for (const nr of t.lessen) assert.equal(Kalender.lessenVan({ lessen: [nr] }, lijst).length, 1, `${naam}: ${nr}`); }
  for (const t of KALENDER) { assert.ok(['maand', 'vast', 'wissel'].includes(t.soort)); if (t.soort === 'vast') assert.ok(!Number.isNaN(Date.parse(`2028-${String(t.maand).padStart(2, '0')}-${String(t.dag).padStart(2, '0')}`))); for (const [jaar, d] of Object.entries(t.data ?? {})) { assert.ok(d.startsWith(`${jaar}-${String(t.maand).padStart(2, '0')}-`), `${t.naam} ${d}`); assert.ok(t.bron && t.nagekeken, t.naam); } }
  const dank = KALENDER.find((t) => t.regel); assert.deepEqual([2026, 2027, 2028].map((j) => Kalender.datumIn(dank, j)), ['2026-11-26', '2027-11-25', '2028-11-23']);
  assert.equal(Kalender.vandaag(new Date('2026-12-31T23:30:00Z')), '2027-01-01', 'de Nederlandse tijd telt'); assert.equal(Kalender.vandaag(new Date('2026-07-31T21:59:00Z')), '2026-07-31');
  for (let i = 0; i < 731; i += 1) { const d = new Date(Date.UTC(2026, 11, 29 + i, 12)).toISOString().slice(0, 10), tip = Kalender.tip(lijst, d); assert.ok(tip?.les, `geen tip op ${d}`); }
  assert.equal(Kalender.tip(lijst, '2027-10-30').thema.naam, 'Halloween'); assert.equal(Kalender.volgende(KALENDER.find((t) => t.naam === 'Eurovision'), '2028-01-01'), null, 'een onbekende datum verzinnen we niet');
});

test('I12. De boekenlijst: volledig, met eigen vragen en een eerlijke schatting', () => {
  const BOEKEN = new Function(`${lees('js/boeken.js')};return BOEKEN;`)(); assert.ok(BOEKEN.length >= 20);
  for (const b of BOEKEN) { for (const v of ['titel', 'door', 'vorm', 'voor', 'waarom', 'taak']) assert.ok(b[v], `${b.titel}: ${v}`); assert.equal(b.vragen.length, 3); assert.ok(b.vragen.every((v) => v.length > 15 && /[.?]$/.test(v)), b.titel); }
  for (const n of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) assert.ok(BOEKEN.some((b) => b.niveaus.includes(n)), n); assert.match(lees('literatuur.html'), /eigen schatting/);
});

test('I13. Elk blok en elk antwoordblad laat zich tekenen, met elke route, elke les en elke steun', () => {
  // Een klein nagemaakt scherm: genoeg om te zien of er iets op het blad komt
  const el = (soort, kinderen) => ({ soort, kinderen: [...kinderen], classList: { add() {} }, addEventListener() {}, setAttribute() {}, replaceChildren(...k) { this.kinderen = k; } });
  const tekst = (x) => (x?.soort ? x.kinderen.map(tekst).join('') : String(x)), beeld = (x) => Boolean(x?.soort) && (['img', 'i'].includes(x.soort) || x.kinderen.some(beeld));
  const Blad = new Function('maak', 'module', `${lees('js/blad.js')};return Blad;`)((soort, kenmerken, ...kinderen) => el(soort, kinderen), {});
  const fouten = []; let aantal = 0;
  const kijk = (waar, vul) => { aantal += 1; try { const vak = el('div', vul()), t = tekst(vak); if (!t.trim() && !beeld(vak)) fouten.push(`${waar}: leeg`); if (/undefined|\[object|NaN/.test(t)) fouten.push(`${waar}: ${t.match(/.{0,30}(undefined|\[object|NaN)/)[0]}`); } catch (e) { fouten.push(`${waar}: ${e.message}`); } };
  for (const a of alles) for (const hulp of ['support', 'standard', 'challenge']) for (const les of a.lessen ? [...a.lessen.map((_, i) => i + 1), 'alles'] : [undefined]) for (const r of Blad.routes(a, les)) {
    const klaar = Blad.maak(a, { tijd: r.minuten, hulp, les });
    for (const b of klaar.blokken) if (b.vragen) for (const v of b.vragen(0)) { kijk(`${a.id} ${b.sleutel} vraag ${v.nr}`, v.maak); if (v.antwoord) { kijk(`${a.id} ${b.sleutel} antwoord ${v.nr}`, v.antwoord); v.uitleg(); } } else kijk(`${a.id} ${b.sleutel} (${hulp})`, b.maak);
    for (const n of klaar.nakijken) kijk(`${a.id} nakijken ${n.kop} (${hulp})`, n.maak);
  }
  assert.ok(aantal > 5000, `${aantal}`); klacht([...new Set(fouten)]);
});

test('I15. De sitemap: alle openbare lessen, elk één keer, en geen beheer of besloten pagina', () => {
  const { maak, ADRES, VAST } = require('../../hulp/sitemap'), tekst = lees('sitemap.xml'), adressen = [...tekst.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(tekst, maak(lijst), 'de sitemap is oud: start node hulp/materiaal-lijst.js'); assert.equal(new Set(adressen).size, adressen.length); assert.ok(adressen.length >= lijst.length); assert.ok(adressen.every((a) => a.startsWith(ADRES)));
  assert.deepEqual(adressen.filter((a) => /admin|beheer|bibliotheek|present\.html|mijn-les|voorstel|nakijken|inloggen|klassen/.test(a)), []);
  for (const f of VAST) { const t = lees(f); assert.doesNotMatch(t, /noindex/, f); }
  for (const f of ['admin.html', 'beheer.html', 'present.html', 'mijn-les.html', 'teacher.html', 'student.html', 'inloggen.html']) assert.match(lees(f), /<meta name="robots" content="noindex/, f);
});

test('I14. Het controlescript vindt geen fout in het echte materiaal, en vindt wel alles wat wij expres kapotmaken', () => {
  const os = require('node:os'), { controleer, SOORTEN } = require('../../hulp/inhoudscontrole');
  const echt = controleer(website); klacht(echt.punten.filter((p) => p.ernst === 'fout').map((p) => `${p.id}: ${p.wat}`)); assert.equal(echt.telling.onvolledig, 0); assert.equal(echt.telling.klaar, echt.telling.materiaal); assert.ok(echt.telling.vragen > 200000);
  // Over twee jaar moeten de bronnen en de feestdagen opnieuw bekeken worden
  const later = controleer(website, { nu: new Date('2028-12-29T12:00:00Z') }); assert.ok(later.punten.some((p) => p.id === 'kalender' && /nieuwe datum/.test(p.wat))); assert.ok(later.soorten.bron.aantal > echt.soorten.bron.aantal);
  // Een kleine nagemaakte website met in elk onderdeel één fout
  const plek = fs.mkdtempSync(path.join(os.tmpdir(), 'eh-controle-')), zet = (f, d) => { fs.mkdirSync(path.dirname(path.join(plek, f)), { recursive: true }); fs.writeFileSync(path.join(plek, f), typeof d === 'string' ? d : JSON.stringify(d)); };
  try {
    zet('les.html', '<!DOCTYPE html><html lang="nl"><head><title>Les</title><meta name="viewport" content="x"><meta name="description" content="Een les met genoeg woorden erin."></head><body><p id="a">les</p></body></html>'); zet('leeg.pdf', '');
    zet('stuk.html', '<html><head><title></title></head><body><p id="a"></p><p id="a"></p><a href="weg.html">x</a><img src="leeg.pdf"></body></html>'); zet('voorstel.html', '<p>schets</p>');
    zet('materiaal.json', [{ id: 'les/een', titel: 'Een', adres: 'les.html?les=een' }, { id: 'les/een', titel: 'Een', adres: 'les.html' }, { id: 'les/twee', titel: 'Twee', delen: [['werkblad', 'Werkblad', 'weg.pdf'], ['antwoorden', 'Antwoorden', 'leeg.pdf']] }, { id: 'listening/water', titel: 'Water', adres: 'les.html' }, { id: 'les/goed', titel: 'Goed', adres: 'les.html' }]);
    zet('activiteiten/les/een.json', { blokken: { a: { vragen: [{ vraag: 'Q1', antwoord: '' }, { vraag: 'Q2', keuzes: ['x', 'y'], antwoord: 'C' }, { vraag: 'Q3' }] } }, stappen: [{ min: 5 }, { kop: 'zonder tijd' }], bron: [{ naam: 'Oud', adres: 'https://voorbeeld.nl', bij: 'bekeken op 3 maart 2025' }, { naam: 'Zonder', adres: 'https://voorbeeld.nl' }] });
    zet('activiteiten/les/goed.json', { gelezen: '30 december 2026', blokken: { a: { vragen: [{ vraag: 'Q1', keuzes: ['x', 'y'], antwoord: 'B' }] } }, bron: [{ naam: 'Nieuw', adres: 'https://voorbeeld.nl', bij: 'bekeken op 1 december 2026' }] });
    zet('luisteren/water.json', { opname: '0:10', rondes: [{ vragen: [1, 9] }], vragen: [{ nr: 1, van: 0, tot: 5000 }, { nr: 1, van: 6000, tot: 4000 }, { nr: 2, van: 1000, tot: 99000 }] });
    zet('isk/talen/ar.json', { code: 'ar', status: 'concept' });
    zet('activiteiten/spel/dubbel.json', { blokken: { a: { vragen: [{ vraag: 'Q1', keuzes: ['same ', 'same', 'z'], antwoord: 'A' }] } } });
    const uit = controleer(plek, { nu: new Date('2026-12-29T12:00:00Z'), openbaar: ['les.html', 'server/winkel/generator/bank.js', '.env', 'server/data/school.db', 'luisteren/water-transcript.pdf', 'voortgang/plan.md', 'js/hulp.js'] }), van = (s, id) => uit.punten.filter((p) => p.soort === s && p.id === id).length;
    assert.deepEqual([van('dubbel', 'les/een'), van('bestand', 'les/twee'), van('antwoord', 'les/een'), van('bron', 'les/een'), van('tijd', 'listening/water'), van('dubbel', 'listening/water'), van('bestand', 'listening/water'), van('concept', 'isk')], [1, 2, 3, 2, 2, 2, 1, 1]);
    assert.deepEqual([van('som', 'les/een'), van('pagina', 'stuk.html') >= 5, van('dubbel', 'stuk.html'), van('bestand', 'stuk.html'), van('pagina', 'voorstel.html'), van('antwoord', 'activiteiten/spel/dubbel.json'), van('vakdocent', 'les'), uit.soorten.openbaar.aantal], [1, true, 1, 2, 0, 1, 1, 5]);
    assert.match(uit.punten.find((p) => p.soort === 'vakdocent' && p.id === 'les').wat, /^1 van de 2 /);
    assert.equal(uit.punten.filter((p) => p.id === 'les/goed').length, 0); assert.ok(Object.keys(SOORTEN).every((s) => uit.soorten[s].aantal > 0), 'elke soort fout is een keer gevonden'); assert.ok(uit.telling.onvolledig >= 3);
  } finally { fs.rmSync(plek, { recursive: true, force: true }); }
});
