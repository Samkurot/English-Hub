'use strict';

// Proef: de website voor docenten. Eén balk met vijf delen, zoeken in al het materiaal en oude links die blijven werken.
// Starten: node --test server/proef/docentensite.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const website = path.join(__dirname, '..', '..');
const lees = (bestand) => fs.readFileSync(path.join(website, bestand), 'utf8');
const Lijst = require('../../hulp/materiaal-lijst.js');
const Zoeken = require('../../js/zoeken.js');
const Kop = require('../../js/kop.js');
const { GRAMMATICA, GRAMMATICAGROEPEN } = require('../../js/onderwerpen.js');

const materiaal = JSON.parse(lees('materiaal.json')), index = Zoeken.maakIndex(materiaal, GRAMMATICA);
const vind = (tekst) => Zoeken.zoek(index, tekst).gevonden;
const past = (filters) => materiaal.filter((x) => Zoeken.past(x, filters));
const links = Kop.MENU.flatMap((deel) => (deel.kolommen ?? []).flatMap((kolom) => kolom.links));

// De pagina's van de schoolserver houden hun eigen menu. Daar werken klassen met een account.
const VAARDIGHEDEN = ['grammar', 'reading', 'listening', 'speaking', 'writing', 'vocabulary'];
const SCHOOLSERVER = ['admin', 'beheer', 'bibliotheek', 'gratis-account', 'gratis-les', 'help', 'inloggen', 'klassen', 'lesmaker', 'meedoen', 'mijn-lessen', 'speler'];
const VERHUISD = ['teacher', 'student', 'lezen', 'luisteren', 'schrijven'];   // deze sturen op de openbare website door
const LESBALK = ['les', 'leesles', 'luisterles', 'schrijfles', 'schrijfopdracht', 'schrijven-presentatie', 'present'];   // rustige pagina's voor op het bord
const paginas = fs.readdirSync(website).filter((n) => n.endsWith('.html') && !/^(voorstel|nakijken)/.test(n)).map((n) => n.slice(0, -5));

test('D1. De lijst met materiaal is nieuw en klopt', () => {
  const nieuw = Lijst.maakLijst(materiaal);
  assert.deepEqual(Lijst.controleer(nieuw), []);
  for (const x of materiaal.filter((m) => m.soort === 'grammar')) assert.ok(fs.existsSync(path.join(website, 'lessen', `${x.adres.split('les=')[1]}.json`)), x.id);
  assert.equal(lees('materiaal.json'), Lijst.alsTekst(nieuw), 'De lijst is oud. Start: node hulp/materiaal-lijst.js');
});

test('D2. In de lijst staan geen antwoorden en geen transcripten', () => {
  const velden = new Set(['id', 'soort', 'titel', 'titeltaal', 'nl', 'zin', 'zintaal', 'voorbeeld', 'onderdeel', 'niveaus', 'onderwerpen', 'minuten', 'lesuren', 'werkvormen', 'doelgroepen', 'leerjaren', 'printer', 'apparaat', 'steun', 'punten', 'themas', 'feiten', 'vraagtypen', 'delen', 'plek', 'familie', 'zoek', 'adres', 'sinds', 'land', 'groep', 'kijktijd', 'gevoelig', 'toegang', 'desk']);
  for (const x of materiaal) for (const veld of Object.keys(x)) assert.ok(velden.has(veld), `${x.id}: ${veld}`);
  // World Desk: alleen de twee landen en het thema, niets uit de opdracht zelf
  for (const x of materiaal.filter((y) => y.desk || y.soort === 'worlddesk')) { assert.deepEqual(Object.keys(x.desk), ['landen', 'thema'], x.id); assert.equal(x.desk.landen.length, 2, x.id); }
  const tekst = lees('materiaal.json');
  for (const x of materiaal) for (const deel of x.delen ?? []) { assert.equal(deel.length, 3, x.id); assert.ok(deel[1].length < 40, `${x.id}: ${deel[1]}`); }
  // Wat een spreker zegt en wat het goede antwoord is, staat er nergens in
  for (const bestand of fs.readdirSync(path.join(website, 'isk/lessen'))) for (const [, zin] of lees(`isk/lessen/${bestand}`).matchAll(/"(?:zin|tekst)":\s*"([A-Z][^"]{25,})"/g)) assert.ok(!tekst.includes(zin), `${bestand}: ${zin}`);
  for (const naam of ['uk/windrush-day/a2', 'usa/martin-luther-king-day/a1']) for (const [, uitleg] of lees(`teksten/${naam}.json`).matchAll(/"uitleg":\s*"([^"]{25,})"/g)) assert.ok(!tekst.includes(uitleg), naam);
});

test('D3. In het menu staat alleen wat er echt is', () => {
  assert.deepEqual(Kop.MENU.map((deel) => deel.naam), ['Lesmateriaal', 'Lespakketten', 'Ten Past News', 'Tools', 'Prijzen']);
  for (const deel of Kop.MENU.filter((d) => d.adres)) assert.ok(paginas.includes(deel.adres.slice(0, -5)), deel.adres);
  for (const { naam, adres, niveaus = [] } of links) {
    const [bestand, rest = ''] = adres.split(/[?#]/); assert.ok(fs.existsSync(path.join(website, bestand)), adres);
    const onderdeel = VAARDIGHEDEN.find((o) => bestand === `${o}.html`);
    for (const niveau of niveaus) assert.ok(past({ onderdeel: [onderdeel], niveau: [niveau.toLowerCase()] }).length > 0, `${naam} ${niveau} is leeg`);
    const filters = [...new URLSearchParams(adres.split('?')[1]?.split('#')[0] ?? '')].filter(([k]) => Zoeken.FILTERS.some((f) => f.id === k)); if (bestand === 'resources.html') assert.ok(past(Object.fromEntries(filters.map(([k, w]) => [k, w.split(',')]))).length > 0, `${naam} is leeg`);
    if (adres.includes('?materiaal=')) assert.ok(past({ materiaal: [rest.split('=')[1]] }).length > 0, `${naam} is leeg`);
    if (adres.startsWith('grammar.html#')) assert.ok(GRAMMATICAGROEPEN.some((g) => (g.id ?? g) === rest || (g.naam ?? g).toLowerCase().replace(/[^a-z]+/g, '-') === rest), adres);
  }
  // Andersom: is er een niveau met inhoud, dan staat het ook in het menu
  for (const onderdeel of VAARDIGHEDEN) { const link = links.find((l) => l.adres === `${onderdeel}.html`); if (!link) { assert.ok(!paginas.includes(onderdeel), `${onderdeel}.html staat niet in het menu`); continue; } assert.deepEqual(link.niveaus, ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].filter((n) => past({ onderdeel: [onderdeel], niveau: [n.toLowerCase()] }).length), onderdeel); }
  // Elke verzamelpagina die er is, staat ook in het menu
  for (const naam of ['inval', 'starters', 'spellen', 'projecten', 'film', 'kalender', 'examens', 'landen', 'literatuur', 'tools', 'vocabulary']) assert.equal(paginas.includes(naam), links.some((l) => l.adres === `${naam}.html`), naam);
});

test('D4. De cijferrekenaar staat bovenaan bij Tools en gaat meteen open', () => {
  const [eerste] = Kop.MENU.find((d) => d.naam === 'Tools').kolommen[0].links;
  assert.equal(eerste.naam, 'Grade Studio'); assert.equal(eerste.adres, 'grade-studio.html'); assert.match(lees('grade-studio.html'), /src="js\/cijfer\.js"/);
  assert.match(lees('index.html'), /href="grade-studio\.html"/);
});

test('D5. Elke openbare pagina heeft de nieuwe balk of een rustige lesbalk', () => {
  for (const naam of paginas) {
    if (SCHOOLSERVER.includes(naam)) continue;
    const html = lees(`${naam}.html`);
    if (VERHUISD.includes(naam)) { assert.match(html, /<body[^>]*>\s*(?:<!--[^>]*-->\s*)?<script src="js\/verhuisd\.js"><\/script>/, naam); continue; }
    if (LESBALK.includes(naam)) { assert.doesNotMatch(html, /class="zij /, naam); continue; }
    assert.match(html, /<header class="kop donker" id="kop">/, naam); assert.match(html, /<script src="js\/kop\.js"><\/script>/, naam); assert.match(html, /href="css\/(?:kop|docent)\.css"/, naam);
    assert.doesNotMatch(html, /class="(?:zij|telkop|onderbalk|gordijn|top) ?/, naam);
  }
});

test('D6. De website spreekt de docent aan: geen rolkeuze, geen inloggen, geen leerlingroute', () => {
  for (const naam of paginas) {
    if (SCHOOLSERVER.includes(naam) || VERHUISD.includes(naam) || naam.startsWith('handleiding')) continue;
    const html = lees(`${naam}.html`);
    assert.doesNotMatch(html, /href="(?:student|teacher|inloggen|meedoen|mijn-lessen|klassen)\.html/, naam); assert.doesNotMatch(html, /Student Hub|Teacher Hub|Ben je docent/, naam);
  }
  for (const naam of ['index', 'grammar', 'resources', 'reading', 'listening', 'writing', 'speaking', 'materiaal', 'present']) assert.doesNotMatch(lees(`${naam}.html`), /badge|punten verdienen|je score|spelcode|klascode|leerlingnaam/i, naam);
});

test('D7. Zoeken begrijpt Nederlands en Engels, los en door elkaar', () => {
  for (const tekst of ['A2 luisteren', 'listening A2', 'luisteren a2']) { const r = vind(tekst); assert.ok(r.length >= 3, tekst); assert.ok(r.every((x) => x.niveaus.includes('A2') && x.onderdeel.includes('listening')), tekst); assert.equal(r[0].soort, 'listening', tekst); }
  for (const tekst of ['verleden tijd', 'past simple']) { const r = vind(tekst); assert.ok(r.length, tekst); assert.equal(r[0].soort, 'grammar', tekst); assert.match(`${r[0].titel} ${r[0].nl}`, /past simple|verleden tijd/i, tekst); }
  const praat = vind('spreekopdracht tweetallen'); assert.ok(praat.length && praat.every((x) => x.onderdeel.includes('speaking') && x.werkvormen.includes('tweetallen')));
  const brief = vind('informele brief'); assert.ok(brief.length); assert.ok(brief.slice(0, 3).every((x) => x.onderdeel.includes('writing')));
  for (const tekst of ['cijfer berekenen', 'grade calculator', 'cijferrekenaar', 'normering']) assert.equal(vind(tekst)[0].id, 'tool/grade-calculator', tekst);
  assert.deepEqual(vind('xyzzy'), []);
});

test('D8. Een exacte titel staat bovenaan', () => {
  for (const x of materiaal.filter((_, i) => i % 23 === 0)) { const [eerste] = vind(x.titel); assert.equal(eerste?.titel, x.titel); }
});

test('D9. Filters uit verschillende groepen gelden allemaal tegelijk', () => {
  const een = past({ niveau: ['a2'] }), twee = past({ niveau: ['a2'], materiaal: ['audio'] }), beide = past({ niveau: ['a2'], materiaal: ['audio', 'transcript'] });
  assert.ok(een.length > twee.length && twee.length >= beide.length && beide.length > 0);
  assert.equal(past({ niveau: ['a1', 'a2'] }).length, materiaal.filter((x) => x.niveaus?.some((n) => ['A1', 'A2'].includes(n))).length);
  assert.ok(past({ doelgroep: ['vmbo-kb'] }).every((x) => x.doelgroepen.includes('vmbo-kb')));
  for (const x of past({ doelgroep: ['havo'], hulp: ['printvrij', 'geenapparaat'] })) assert.ok(x.doelgroepen.includes('havo') && x.printer === 'nee' && x.apparaat === 'nee', x.id);
  for (const x of past({ doelgroep: ['vmbo'], leerjaar: ['3'] })) assert.ok(x.leerjaren.includes(3), x.id);
});

test('D10. Oude links sturen door naar de goede plek, en op de schoolserver juist niet', () => {
  const ga = (adres, school = false) => {
    const url = new URL(adres, 'https://voorbeeld.nl/map/'); let naar = null;
    const location = { pathname: url.pathname, search: url.search, hash: url.hash, replace: (a) => { naar = a; } };
    vm.runInNewContext(lees('js/verhuisd.js'), { location, URLSearchParams, document: { querySelector: () => (school ? {} : null), documentElement: {} } });
    return naar;
  };
  assert.equal(ga('teacher.html'), 'index.html'); assert.equal(ga('teacher.html#grammatica'), 'grammar.html');
  assert.equal(ga('teacher.html?les=pre-a1/to-be'), 'materiaal.html?id=grammar/a1/to-be'); assert.equal(ga('teacher.html?les=a2/past-questions'), 'materiaal.html?id=grammar/a2/past-questions');
  assert.equal(ga('student.html?niveau=b1'), 'resources.html?niveau=b1'); assert.equal(ga('lezen.html?niveau=a2'), 'reading.html?niveau=a2'); assert.equal(ga('luisteren.html'), 'listening.html'); assert.equal(ga('schrijven.html?niveau=<b>'), 'writing.html');
  for (const naam of VERHUISD) assert.equal(ga(`${naam}.html`, true), null, naam);
  for (const x of materiaal.filter((m) => m.soort === 'grammar')) { const id = ga(`teacher.html?les=${x.adres.split('=')[1]}`).split('id=')[1]; assert.equal(id, x.id); }
});

test('D11. Bij de luisterlessen staan geen antwoorden en geen transcript op de openbare website', () => {
  const lessen = materiaal.filter((x) => x.soort === 'listening'); assert.ok(lessen.length > 0);
  for (const x of lessen) { assert.ok(!x.delen.some(([soort]) => ['antwoorden', 'transcript'].includes(soort)), x.id); const les = lees(`luisteren/${x.id.split('/')[1]}.json`); assert.doesNotMatch(les, /"(?:antwoord|goed|transcript|juist)":/, x.id); }
});

test('D12. Een los bestand toevoegen werkt, en een fout krijgt een duidelijke melding', () => {
  const goed = { naam: 'past-simple-quiz', titel: 'Past simple quiz', zin: 'De klas maakt tien zinnen af.', onderdeel: ['grammar'], niveaus: ['A2'], minuten: [15], werkvormen: ['tweetallen'], bestanden: [{ soort: 'werkblad', bestand: 'quiz.pdf' }] };
  const lijst = Lijst.maakLijst(materiaal, [goed]), x = lijst.find((m) => m.id === 'eigen/past-simple-quiz');
  assert.equal(x.adres, 'eigen/quiz.pdf'); assert.deepEqual(x.delen, [['werkblad', 'Werkblad', 'eigen/quiz.pdf']]);
  assert.deepEqual(new Set(Lijst.controleer(lijst)), new Set(['eigen/past-simple-quiz: het bestand eigen/quiz.pdf is er niet']));
  assert.ok(Zoeken.zoek(Zoeken.maakIndex(lijst, GRAMMATICA), 'past simple quiz').gevonden[0].id === x.id);
  for (const [stuk, melding] of [[{ zin: '' }, /"zin" ontbreekt/], [{ niveaus: ['A7'] }, /A7/], [{ bestanden: [{ soort: 'werkblad', bestand: '../geheim.pdf' }] }, /bestandsnaam/], [{ naam: 'Met Spatie' }, /kleine letters/], [{ prijs: 5 }, /kent de website niet/]]) assert.throws(() => Lijst.maakLijst(materiaal, [{ ...goed, ...stuk }]), (fout) => fout.fouten.some((f) => melding.test(f)));
});
