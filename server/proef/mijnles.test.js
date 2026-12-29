'use strict';

// Proef: Mijn les. Kloppen de tijden, en wat gebeurt er met een vreemd, oud of kapot lesbestand?
// Starten: node --test server/proef/mijnles.test.js

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Een nagemaakte browseropslag. Met "dicht" doen we alsof de browser niets wil bewaren.
let opslag = new Map(), dicht = false;
globalThis.localStorage = { getItem: (k) => { if (dicht) throw new Error('dicht'); return opslag.has(k) ? opslag.get(k) : null; }, setItem: (k, v) => { if (dicht) throw new Error('dicht'); opslag.set(k, String(v)); }, removeItem: (k) => { if (dicht) throw new Error('dicht'); opslag.delete(k); } };
const laad = () => { const m = { exports: {} }; new Function('module', fs.readFileSync(path.join(__dirname, '../../js/mijnles.js'), 'utf8'))(m); return m.exports; };
let M; beforeEach(() => { opslag = new Map(); dicht = false; M = laad(); });

test('De tijden: onderdelen na elkaar, wisseltijd, en groepjes tegelijk tellen één keer mee', () => {
  const les = M.schoonLes({ delen: [{ eigen: 'Start', min: 5, wissel: 1 }, { id: 'starter/odd-one-out-a2', min: 10, groep: 'A', wissel: 2 }, { eigen: 'Lezen', min: 15, groep: 'A' }, { eigen: 'Eigen werk', min: 12, groep: 'B' }, { eigen: 'Slot', min: 4 }] }), t = M.tijdlijn(les);
  assert.equal(t.totaal, 5 + 1 + 15 + 2 + 12 + 4); assert.deepEqual(t.rij.map((r) => [r.van, r.tot, r.samen]), [[0, 5, false], [6, 16, true], [6, 21, true], [23, 35, false], [35, 39, false]]);
  assert.equal(M.tijdlijn({ delen: [] }).totaal, 0); assert.equal(t.wissels, 3);
  // Een les van 45 minuten past precies in een lesuur van 45: na het laatste onderdeel telt er geen wisseltijd meer
  const een = M.schoonLes({ delen: [{ id: 'les/technology-everyday-life', min: 45, wissel: 1 }] }); assert.deepEqual([M.tijdlijn(een).totaal, M.tijdlijn(een).wissels], [45, 0]);
  assert.equal(M.tijdlijn(M.schoonLes({ delen: [{ eigen: 'Een', min: 10, groep: 'A', wissel: 2 }, { eigen: 'Twee', min: 8, groep: 'A', wissel: 5 }] })).totaal, 10);
});

test('Een lesbestand gaat heen en weer zonder verlies, en krijgt een eigen nummer', () => {
  const les = M.nieuw({ titel: 'Technology', klas: '3 vmbo-kb', doel: 'Vertellen over apps', tijd: 50, delen: [{ id: 'les/technology-everyday-life', min: 20, wissel: 2, route: 20, hulp: 'support', noot: 'Begin met de foto' }, { id: 'project/plan-a-trip-to-london', min: 45, les: 3, kern: true }] });
  const uit = M.uitBestand(M.naarBestand(les)); assert.equal(uit.weg, 0); assert.notEqual(uit.les.id, les.id); assert.deepEqual({ ...uit.les, id: 0 }, { ...les, id: 0 });
  assert.deepEqual(Object.keys(JSON.parse(M.naarBestand(les))).sort(), ['delen', 'doel', 'id', 'klas', 'soort', 'tijd', 'titel', 'versie']);
});

test('Een vreemd bestand doet geen kwaad: onbekende velden, code, een te groot getal en een onbekende les', () => {
  const kwaad = { soort: 'english-hub-les', versie: 1, id: '../../x', titel: '<img src=x onerror=alert(1)>', klas: 'a\u0000b', tijd: 99999, geheim: 'nee', antwoorden: ['B'], delen: [{ id: 'javascript:alert(1)', min: 5 }, { id: '../server/start', min: 5 }, { id: 'les/bestaat-niet', min: -4, noot: 'x'.repeat(5000), sleutel: 'abc', groep: 'Z' }, 'tekst', null, { eigen: '<script>alert(1)</script>', min: 'tien' }] };
  const { les, weg } = M.uitBestand(JSON.stringify(kwaad)); assert.equal(weg, 4); assert.equal(les.delen.length, 2); assert.equal(les.tijd, 300); assert.equal(les.klas, 'ab'); assert.match(les.id, /^l[a-z0-9]+$/);
  assert.deepEqual(Object.keys(les).sort(), ['delen', 'doel', 'id', 'klas', 'tijd', 'titel', 'versie']); const [een, twee] = les.delen; assert.deepEqual([een.id, een.min, een.noot.length, een.groep], ['les/bestaat-niet', 0, 1000, '']); assert.ok(!('sleutel' in een)); assert.deepEqual([twee.eigen, twee.min], ['<script>alert(1)</script>', 10]);
  // De tekst blijft gewone tekst: de pagina zet hem er nergens als html in
  for (const f of ['mijnles.js', 'lesplanner.js', 'pakket.js']) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../../js', f), 'utf8').replace(/^\s*\/\/.*$/gm, ''), /innerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/, f);
  for (const [tekst, zin] of [['geen json', /geen les van English Hub/], ['{"soort":"iets anders"}', /geen les van English Hub/], ['{"soort":"english-hub-les","versie":2,"delen":[]}', /nieuwere versie/], ['{"soort":"english-hub-les","versie":1}', /geen les die we kunnen lezen/], [`{"a":"${'x'.repeat(200001)}"}`, /te groot/], ['null', /geen les van English Hub/]]) assert.match(M.uitBestand(tekst).fout, zin);
});

test('Wil de browser niets bewaren? Dan werkt alles tot je de pagina sluit, en de pagina weet het', () => {
  assert.equal(M.kanBewaren(), true); dicht = true; assert.equal(M.kanBewaren(), false);
  M.wijzig((l) => { l.titel = 'Zonder opslag'; }); M.voegToe({ id: 'starter/two-truths', min: 5 }); assert.equal(M.huidig().titel, 'Zonder opslag'); assert.equal(M.huidig().delen.length, 1); assert.match(M.naarBestand(M.huidig()), /Zonder opslag/);
  assert.equal(M.wisselFavoriet('starter/two-truths'), true); assert.equal(M.isFavoriet('starter/two-truths'), true); assert.equal(M.wisselFavoriet('starter/two-truths'), false);
});

test('Kapotte opslag van vroeger geeft een lege les, geen kapotte pagina. Oude lessen blijven staan', () => {
  opslag.set('eh-mijnles', '{kapot'); assert.equal(M.huidig().titel, 'Mijn les'); opslag.set('eh-mijnles', JSON.stringify({ lessen: [{ versie: 9, delen: [] }, { titel: 'Goed', delen: [] }, 5], nu: 'lx' })); assert.deepEqual(M.alles().lessen.map((l) => l.titel), ['Goed']);
  opslag.set('eh-favorieten', '"tekst"'); assert.deepEqual(M.favorieten(), []);
  M.nieuw({ titel: 'Tweede' }); assert.equal(M.alles().lessen.length, 2); M.verwijder(M.huidig().id); assert.deepEqual(M.alles().lessen.map((l) => l.titel), ['Goed']);
  M.nieuw({ titel: 'Veel' }); for (let i = 0; i < 50; i++) M.voegToe({ eigen: `Deel ${i}`, min: 1 }); assert.equal(M.huidig().delen.length, 40); assert.equal(new Set(M.huidig().delen.map((d) => d.k)).size, 40);
});

test('Laatst bekeken: nieuwste eerst, nooit dubbel, hooguit twaalf, en je kunt het wissen', () => {
  for (let i = 0; i < 15; i++) M.bekeken(`les/les-${i}`); M.bekeken('les/les-5'); const r = M.recent(); assert.equal(r.length, 12); assert.equal(r[0], 'les/les-5'); assert.equal(new Set(r).size, 12); M.wisRecent(); assert.deepEqual(M.recent(), []);
});
