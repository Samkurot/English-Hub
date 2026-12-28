'use strict';

// Het taaldorp: de map taaldorp, met taaldorp.html (voor leerlingen) en taaldorp-docent.html (om te printen).
// Klopt de inhoud van elke plek, staat het kopje overal in het menu, en is de toegang goed geregeld?

const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./winkel-omgeving');

const website = path.join(__dirname, '../..'), map = path.join(website, 'taaldorp');
const lees = (naam) => fs.readFileSync(path.join(website, naam), 'utf8'), leesJson = (naam) => JSON.parse(lees(`taaldorp/${naam}`));
const { straten } = leesJson('overzicht.json'), plekken = straten.flatMap((s) => s.plekken);
let hub, ik;

before(async () => { hub = await start(); ({ ik } = hub); });
after(() => hub.sluit());

test('T1. Er zijn 15 plekken, en bij elke plek hoort een gesprek en twee tekeningen', () => {
  assert.equal(plekken.length, 15);
  assert.deepEqual(plekken.map((p) => p.nr), plekken.map((_, i) => i + 1), 'de nummers lopen door');
  assert.equal(new Set(plekken.map((p) => p.id)).size, 15);
  const hoort = ['overzicht.json', 'townhall.svg', ...plekken.flatMap(({ id }) => [`${id}.json`, `${id}.svg`, `${id}-mens.svg`])];
  assert.deepEqual(fs.readdirSync(map).sort(), hoort.sort());
  for (const naam of hoort.filter((n) => n.endsWith('.svg'))) {
    const svg = lees(`taaldorp/${naam}`);
    assert.match(svg, /^<svg [^>]*viewBox=/, naam); assert.doesNotMatch(svg, /<script|\son\w+=|https?:\/\/(?!www\.w3\.org)/, naam);
  }
});

test('T2. Elk gesprek is compleet: zes beurten, één goede zin, twee andere zinnen met uitleg', () => {
  const vol = (tekst, waar) => { assert.equal(typeof tekst, 'string', waar); assert.ok(tekst && tekst === tekst.trim(), waar); };
  for (const { id } of plekken) {
    const les = leesJson(`${id}.json`);
    assert.deepEqual(Object.keys(les), ['id', 'niveau', 'wie', 'werk', 'situatie', 'kaart', 'woorden', 'gesprek', 'slot', 'slotNl', 'extra'], id);
    assert.equal(les.id, id); assert.equal(les.niveau, 'A2');
    for (const t of [les.wie, les.werk, les.situatie, les.kaart.titel, les.kaart.nl, les.slot, les.slotNl, les.extra.nl, les.extra.en]) vol(t, id);
    assert.ok(les.kaart.regels.length >= 3, id); assert.equal(les.woorden.length, 8, id); assert.equal(les.gesprek.length, 6, id);
    for (const paar of [...les.kaart.regels, ...les.woorden]) { assert.equal(paar.length, 2, id); paar.forEach((t) => vol(t, `${id}: ${paar}`)); }
    les.gesprek.forEach((b, i) => {
      const waar = `${id}, zin ${i + 1}`;
      for (const t of [b.zegt, b.zegtNl, b.taak, b.goed, b.goedNl, b.begin]) vol(t, waar);
      assert.match(b.begin, /…$/, waar); assert.ok(b.goed.startsWith(b.begin.slice(0, -1).trim()), `${waar}: de hulp past bij de goede zin`);
      assert.equal(b.fout.length, 2, waar); for (const f of b.fout) { vol(f.zin, waar); vol(f.uitleg, waar); }
      assert.equal(new Set([b.goed, ...b.fout.map((f) => f.zin)]).size, 3, `${waar}: drie verschillende zinnen`);
      for (const t of [b.zegt, b.goed, ...b.fout.map((f) => f.zin)]) assert.match(t, /^[A-Z£].*[.?!]$/s, `${waar}: ${t}`);
    });
  }
});

test('T3. Het menu wijst de weg naar Taaldorp', () => {
  let leerling = 0, docent = 0;
  for (const naam of fs.readdirSync(website).filter((n) => n.endsWith('.html'))) {
    const nav = lees(naam).match(/<nav aria-label="Menu van de (?:Student|Teacher) Hub"[\s\S]*?<\/nav>/)?.[0]; if (!nav) continue;
    if (/href="taaldorp-docent\.html"/.test(nav)) docent += 1; else if (/href="taaldorp\.html#paspoort"/.test(nav)) leerling += 1;
    assert.match(nav, />Taaldorp</, naam); assert.match(nav, /href="taaldorp\.html"/, naam);
  }
  // De pagina's van de schoolserver hebben een zijmenu. Alle andere pagina's hebben de balk van js/kop.js.
  assert.ok(leerling >= 5 && docent >= 6, `${leerling} pagina's voor leerlingen, ${docent} voor docenten`);
  assert.ok(JSON.stringify(require('../../js/kop.js').MENU).includes('"adres":"taaldorp-docent.html"')); assert.match(lees('index.html'), /href="taaldorp-docent\.html"/);
});

test('T4. In de docentenbibliotheek werkt het dorp ook, met dezelfde tekst als op de website', async () => {
  const b = hub.bezoeker(), dorp = await b.pagina('/taaldorp'), print = await b.pagina('/taaldorp-docent');
  assert.equal(dorp.status, 200); assert.equal(print.status, 200);
  assert.match(dorp.tekst, /<div id="taaldorp"><\/div>/); assert.match(dorp.tekst, /src="\/js\/taaldorp\.js/);
  for (const id of ['plekken', 'soorten', 'bladen', 'print', 'alles', 'niets', 'voorbeeld', 'aantal', 'aantal-plekken']) assert.match(print.tekst, new RegExp(`id="${id}"`), id);
  assert.match(print.tekst, /href="\/taaldorp"/); assert.doesNotMatch(print.tekst, /href="taaldorp/);
  assert.equal((print.tekst.match(/<h1/g) ?? []).length, 1);
  for (const pad of ['overzicht.json', 'airport.json', 'airport.svg', 'airport-mens.svg', 'townhall.svg']) assert.equal((await b.pak(`/taaldorp/${pad}`)).status, 200, pad);
  // Een oude link of een link van de website komt op de goede plek uit
  const oud = await b.pak('/taaldorp.html?plek=train'); assert.equal(oud.status, 301); assert.equal(oud.naar, '/taaldorp?plek=train');
});

test('T5. Het dorp is gratis. Zet de eigenaar het dicht, dan zijn de gesprekken ook echt dicht', async () => {
  const [regel] = JSON.parse(lees('gratis.json')).filter((x) => x.sleutel === 'verzameling:taaldorp');
  assert.equal(regel.aantal, plekken.length); assert.equal(regel.adres, 'taaldorp.html');
  const sleutel = regel.sleutel, b = hub.bezoeker(), status = async () => Promise.all(['airport.json', 'study.json', 'overzicht.json', 'airport.svg'].map(async (n) => (await b.pak(`/taaldorp/${n}`)).status));
  const zet = async (normaal) => { const nu = (await ik.haal(`aanbod/onderdeel?${new URLSearchParams({ sleutel })}`)).regel; await ik.handel('toegang-wijzigen', { sleutel, regel: { ...nu, normaal }, revisie: nu.revisie }); };
  assert.deepEqual(await status(), [200, 200, 200, 200]);
  await zet('essential'); assert.deepEqual(await status(), [403, 403, 200, 200]);
  await zet('open'); assert.deepEqual(await status(), [200, 200, 200, 200]);
});
