'use strict';

// ISK English: de map isk, met isk.html (voor leerlingen) en isk-docent.html (voor docenten).
// Klopt de inhoud, vindt de controle echt fouten, werkt het nakijken goed, en is de toegang goed geregeld?

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./winkel-omgeving');
const { controleer } = require('../../hulp/isk-controle');
const Script = require('../../hulp/isk-opnamescript');
const N = require('../../js/isk-nakijken');

const website = path.join(__dirname, '../..'), lees = (naam) => fs.readFileSync(path.join(website, naam), 'utf8'), leesJson = (naam) => JSON.parse(lees(`isk/${naam}`));
const overzicht = leesJson('overzicht.json'), { woorden } = leesJson('woorden.json'), lesIds = overzicht.themas.flatMap((th) => th.lessen), lessen = lesIds.map((id) => leesJson(`lessen/${id}.json`));
let hub, ik; const tijdelijk = [];

before(async () => { hub = await start(); ({ ik } = hub); });
after(async () => { for (const map of tijdelijk) fs.rmSync(map, { recursive: true, force: true }); await hub.sluit(); });

// Een kopie van alles wat de controle leest, in een tijdelijke map
function kopie() {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'eh-isk-')); tijdelijk.push(map);
  for (const naam of ['isk', 'js/isk-taal.js', 'lessen/overzicht.json', 'taaldorp/overzicht.json', 'les.html', 'taaldorp.html']) fs.cpSync(path.join(website, naam), path.join(map, naam), { recursive: true });
  const wijzig = (naam, doe) => { const bestand = path.join(map, 'isk', naam), d = JSON.parse(fs.readFileSync(bestand, 'utf8')); doe(d); fs.writeFileSync(bestand, JSON.stringify(d)); };
  return { map, wijzig };
}

test('I1. De inhoud klopt: 6 thema\'s, 18 lessen, 26 letters en 6 talen', () => {
  const { fouten, telling } = controleer(); assert.deepEqual(fouten, []);
  assert.deepEqual([telling.themas, telling.lessen, telling.letters, telling.talen], [6, 18, 26, 6]);
  assert.ok(telling.oefeningen >= 18 * 5, 'minstens vijf oefeningen per les'); assert.ok(telling.extra === telling.oefeningen, 'bij elke oefening hoort een extra oefening');
  assert.deepEqual(overzicht.themas.map((th) => th.en), ['My classroom', 'Meeting people', 'My timetable', 'At the canteen', 'Finding my way', 'I need help']);
});

test('I2. De controle vindt ook echt fouten', () => {
  const { map, wijzig } = kopie(); assert.deepEqual(controleer(map).fouten, [], 'de kopie is eerst goed');
  const probeer = (naam, bestand, doe, patroon) => { const plek = path.join(map, 'isk', bestand), oud = fs.readFileSync(plek, 'utf8'); wijzig(bestand, doe); const { fouten } = controleer(map); fs.writeFileSync(plek, oud); assert.ok(fouten.some((f) => patroon.test(f)), `${naam}: ${fouten.slice(0, 3).join(' | ') || 'geen fout gevonden'}`); };
  const kies = (d) => d.stappen.find((s) => s.soort === 'kies'), taal = 'talen/fa-AF.json';
  probeer('verkeerd antwoord', 'lessen/classroom-a1.json', (d) => { kies(d).goed = 'bestaat-niet'; }, /is geen keuze/);
  probeer('leeg antwoord', 'lessen/people-a1.json', (d) => { d.stappen.flatMap((s) => s.opties ?? []).find((o) => o.tekst).tekst = ''; }, /ontbreekt tekst/);
  probeer('dubbel id', 'lessen/way-a2.json', (d) => { d.stappen[2].id = d.stappen[1].id; }, /staat er twee keer/);
  probeer('verwijzing naar niets', 'lessen/canteen-pre-a1.json', (d) => { d.stappen.find((s) => s.hoor).hoor = ['weg/r9']; }, /bestaat niet/);
  probeer('plaatje weg', 'woorden.json', (d) => { d.woorden.pencil.beeld = 'geen-plaatje'; }, /plaatje "geen-plaatje" bestaat niet/);
  probeer('geen eindtaak', 'lessen/help-a1.json', (d) => { d.stappen = d.stappen.filter((s) => s.soort !== 'taak'); }, /geen eindtaak/);
  probeer('vertaling weg', taal, (d) => { delete d.knoppen.volgende; }, /fa-AF\.json, volgende/);
  probeer('getal weg in een vertaling', taal, (d) => { d.knoppen.stap = d.knoppen.stap.replace('{n}', ''); }, /tussen \{ \}/);
  probeer('een letter te weinig', 'letters.json', (d) => { d.letters.pop(); }, /26 letters/);
  probeer('typen op Pre-A1', 'lessen/classroom-pre-a1.json', (d) => { d.stappen.find((s) => s.soort === 'taak').vorm = 'schrijven'; }, /niets te typen/);
  fs.renameSync(path.join(map, 'isk/lessen/help-a2.json'), path.join(map, 'isk/help-a2.json')); assert.ok(controleer(map).fouten.some((f) => /help-a2\.json: dit bestand ontbreekt/.test(f)));
});

test('I3. Een eigen thema maken met het sjabloon werkt, zoals LEES-MIJ.md het uitlegt', () => {
  const { map, wijzig } = kopie(), sjabloon = leesJson('sjabloon.json');
  for (const niveau of ['pre-a1', 'a1', 'a2']) fs.writeFileSync(path.join(map, `isk/lessen/proef-${niveau}.json`), JSON.stringify({ ...sjabloon, id: `proef-${niveau}`, thema: 'proef', niveau }));
  wijzig('overzicht.json', (d) => { d.themas.push({ ...d.themas[0], id: 'proef', nr: '07', en: 'Test', lessen: ['proef-pre-a1', 'proef-a1', 'proef-a2'] }); });
  const taken = sjabloon.stappen.filter((s) => s.soort === 'taak').map((s) => s.id);
  for (const naam of fs.readdirSync(path.join(map, 'isk/talen'))) wijzig(`talen/${naam}`, (d) => { d.themas.proef = ['x', 'y']; for (const niveau of ['pre-a1', 'a1', 'a2']) for (const id of taken) d.taken[`proef-${niveau}/${id}`] = ['1', '2', '3']; });
  fs.copyFileSync(path.join(map, 'isk/docent/people.json'), path.join(map, 'isk/docent/proef.json'));
  const { fouten, telling } = controleer(map); assert.deepEqual(fouten, []); assert.equal(telling.lessen, 21);
});

test('I4. Nakijken: een tip na één fout, een voorbeeld na twee, en alleen echt luisteren telt als luisteren', () => {
  assert.deepEqual([N.uitkomst({}), N.uitkomst({ hulp: true }), N.uitkomst({ fouten: 1 }), N.uitkomst({ fouten: 2 }), N.uitkomst({ fouten: 9 })], ['zelf', 'hulp', 'hulp', 'oefenen', 'oefenen']);
  const luister = { hoor: ['woord:pen'] };
  assert.equal(N.manier(luister, { gehoord: true }), 'luisteren'); assert.equal(N.manier(luister, { gehoord: true, tekst: true }), 'samen');
  assert.equal(N.manier(luister, { tekst: true }), 'lezen'); assert.equal(N.manier(luister, { gehoord: true, docent: true }), 'docent'); assert.equal(N.manier(luister, {}), 'niets'); assert.equal(N.manier({ vraag: 'x' }, { gehoord: true }), 'geen');
  // Een zin mag op meer manieren goed zijn, en twee gelijke letters mag je wisselen
  const zin = { soort: 'zin', kaarten: ['E', 'm', 'm', 'a'].map((tekst, i) => ({ id: `${i + 1}`, tekst })), goed: ['1', '2', '3', '4'] };
  assert.ok(N.kijkNa(zin, ['1', '3', '2', '4']).goed); assert.deepEqual(N.kijkNa(zin, ['1', '4', '2', '3']), { goed: false, vast: 1, fout: ['4', '2', '3'] });
  // Bij elke oefening in elke les: het goede antwoord is goed, en elke andere keuze is fout
  for (const les of lessen) for (const stap of les.stappen.filter(N.isGesloten)) {
    const waar = `${les.id}/${stap.id}`;
    if (stap.opties && stap.soort !== 'geef') for (const o of stap.opties) { const id = o.id ?? o; assert.equal(N.kijkNa(stap, id).goed, id === stap.goed, waar); }
    if (stap.soort === 'geef') { assert.ok(N.kijkNa(stap, { ding: stap.goed, persoon: stap.aan }).goed, waar); assert.deepEqual(N.kijkNa(stap, { ding: 'x', persoon: 'x' }).fout, ['ding', 'persoon'], waar); }
    if (stap.kaarten && stap.goed) { assert.ok(N.kijkNa(stap, stap.goed).goed, waar); assert.ok(!N.kijkNa(stap, [...stap.goed].reverse()).goed, waar); }
    if (stap.soort === 'woordbank') { assert.ok(N.kijkNa(stap, stap.goed).goed, waar); assert.equal(N.kijkNa(stap, {}).fout.length, Object.keys(stap.goed).length, waar); }
  }
});

test('I5. Nog een keer oefenen: niets dubbel, hoogstens vijf, en daarna de volgende les', () => {
  let lijst = []; for (const begrip of ['pen', 'book', 'pen', 'bag', 'desk', 'door', 'chair']) lijst = N.zetMoeilijk(lijst, { les: 'classroom-a1', stap: 's', begrip });
  assert.equal(lijst.length, 6); assert.equal(lijst.filter((x) => x.begrip === 'pen').length, 1); assert.equal(N.kiesHerhaling(lijst).length, 5); assert.equal(N.haalWeg(lijst, lijst[0]).length, 5);
  // Een extra oefening is echt anders dan de eerste
  for (const les of lessen) for (const stap of les.stappen.filter(N.isGesloten)) { const nog = N.maakNog(stap, les, woorden); assert.notDeepEqual([nog.hoor, nog.vraag, nog.opties, nog.kaarten, nog.goed], [stap.hoor, stap.vraag, stap.opties, stap.kaarten, stap.goed], `${les.id}/${stap.id}`); }
  assert.equal(N.volgendeLes(overzicht, {}, 'classroom-pre-a1').id, 'people-pre-a1'); assert.equal(N.volgendeLes(overzicht, {}, 'help-pre-a1').id, 'classroom-a1');
  assert.equal(N.volgendeLes(overzicht, { 'people-a1': { klaar: true } }, 'classroom-a1').id, 'timetable-a1');
  // Continue: alleen als er een les openstaat
  assert.equal(N.openLes(overzicht, {}), null); assert.equal(N.openLes(overzicht, { 'way-a1': { plek: 'terugblik', af: true, klaar: true } }), null);
  assert.equal(N.openLes(overzicht, { 'way-a1': { plek: 'kijk', laatst: 3 }, 'help-a1': { plek: 'zin', laatst: 7 } }).id, 'help-a1');
});

test('I6. Het script voor de studio is bij, en bevat alleen wat iemand mag uitspreken', () => {
  assert.equal(lees('isk/opnames/studioscript.csv').replace(/\r/g, ''), Script.maak().tekst.replace(/\r/g, ''), 'start node hulp/isk-opnamescript.js');
  const namen = Object.values(leesJson('beelden.json').personen).map((p) => p.naam);
  for (const { id, tekst } of controleer().regels) { assert.ok(!namen.some((naam) => tekst.startsWith(`${naam}:`)), id); assert.doesNotMatch(tekst, /[[\]()*]/, id); }
});

test('I7. De tekeningen zijn veilig, en de website haalt niets van buiten', () => {
  for (const naam of fs.readdirSync(path.join(website, 'isk/plaatjes'))) { const svg = lees(`isk/plaatjes/${naam}`); assert.match(svg, /^<svg [^>]*viewBox=/, naam); assert.doesNotMatch(svg, /<script|<image|\son\w+=|https?:\/\/(?!www\.w3\.org)/, naam); }
  for (const naam of ['isk.html', 'isk-docent.html', ...fs.readdirSync(path.join(website, 'js')).filter((n) => /^isk/.test(n)).map((n) => `js/${n}`)]) assert.doesNotMatch(lees(naam).replaceAll('http://www.w3.org/2000/svg', ''), /https?:\/\/(?!localhost)|getUserMedia|MediaRecorder/, naam);
});

test('I8. Het menu wijst de weg naar ISK English', () => {
  let leerling = 0, docent = 0;
  for (const naam of fs.readdirSync(website).filter((n) => n.endsWith('.html'))) {
    const nav = lees(naam).match(/<nav aria-label="Menu van de (?:Student|Teacher) Hub"[\s\S]*?<\/nav>/)?.[0]; if (!nav) continue;
    if (/href="isk-docent\.html"/.test(nav)) docent += 1; else if (/href="isk\.html\?les=letters"/.test(nav)) leerling += 1;
    assert.match(nav, />ISK English</, naam); assert.match(nav, /href="isk\.html"/, naam);
  }
  // De pagina's van de schoolserver hebben een zijmenu. Alle andere pagina's hebben de balk van js/kop.js.
  assert.ok(leerling >= 5 && docent >= 6, `${leerling} pagina's voor leerlingen, ${docent} voor docenten`);
  assert.ok(JSON.stringify(require('../../js/kop.js').MENU).includes('"adres":"isk-docent.html"')); assert.match(lees('index.html'), /href="isk-docent\.html"/);
  for (const naam of ['index.html', 'student.html']) for (const code of ['en', 'nl', 'ar', 'fa-AF', 'tr', 'uk']) assert.match(lees(naam), new RegExp(`href="isk\\.html\\?taal=${code}" lang="${code}"`), naam);
});

test('I9. In de docentenbibliotheek werkt ISK English ook', async () => {
  const b = hub.bezoeker(), les = await b.pagina('/isk'), docent = await b.pagina('/isk-docent'); assert.equal(les.status, 200); assert.equal(docent.status, 200);
  assert.match(les.tekst, /<div id="isk" lang="en"><\/div>/); assert.match(docent.tekst, /<div id="isk-docent"><\/div>/); assert.match(docent.tekst, /href="\/isk"/); assert.doesNotMatch(docent.tekst, /href="isk/); assert.equal((docent.tekst.match(/<h1/g) ?? []).length, 1);
  // Elk script en elke opmaak die de pagina noemt, bestaat ook
  for (const pagina of [les, docent]) for (const [, adres] of pagina.tekst.matchAll(/(?:src|href)="(\/(?:js|css)\/[^"]+)"/g)) assert.equal((await b.pak(adres)).status, 200, adres);
  for (const pad of ['overzicht.json', 'lessen/classroom-a1.json', 'talen/fa-AF.json', 'docent/way.json', 'plaatjes/ingang.svg', 'opnames/lijst.json', 'opnames/studioscript.csv']) assert.equal((await b.pak(`/isk/${pad}`)).status, 200, pad);
  const oud = await b.pak('/isk.html?les=letters'); assert.equal(oud.status, 301); assert.equal(oud.naar, '/isk?les=letters');
});

test('I10. ISK English is gratis. Zet de eigenaar het dicht, dan zijn de lessen ook echt dicht', async () => {
  const [regel] = JSON.parse(lees('gratis.json')).filter((x) => x.sleutel === 'verzameling:isk'); assert.equal(regel.aantal, lesIds.length); assert.equal(regel.adres, 'isk.html');
  const { sleutel } = regel, b = hub.bezoeker(), status = async () => Promise.all(['lessen/way-a2.json', 'docent/way.json', 'overzicht.json', 'plaatjes/ingang.svg'].map(async (n) => (await b.pak(`/isk/${n}`)).status));
  const zet = async (normaal) => { const nu = (await ik.haal(`aanbod/onderdeel?${new URLSearchParams({ sleutel })}`)).regel; await ik.handel('toegang-wijzigen', { sleutel, regel: { ...nu, normaal }, revisie: nu.revisie }); };
  assert.deepEqual(await status(), [200, 200, 200, 200]); await zet('essential'); assert.deepEqual(await status(), [403, 403, 200, 200]); await zet('open'); assert.deepEqual(await status(), [200, 200, 200, 200]);
});
