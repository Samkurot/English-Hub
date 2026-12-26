'use strict';

// Grade Studio: klopt het rekenen? De voorbeelden komen uit de opdracht van de eigenaar.

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Cijfer = require('../../js/cijfer.js');

const norm = (max, procent, grens) => Cijfer.maakNorm({ max: String(max), procent: String(procent), grens });
const reken = (n, score) => { const u = Cijfer.bereken(n, String(score)); return [u.lineair.cijfer, u.nietlineair.cijfer]; };

test('De voorbeelden uit de opdracht: 70% voor een 5,5 en 60% voor een 6,0', () => {
  const veertien = norm(14, 70, '5,5'), veertig = norm(40, 70, '5,5'), twintig = norm(20, 60, '6,0');
  assert.deepEqual(reken(veertien, 7), ['2,5', '4,2']);
  assert.deepEqual(reken(veertien, 10), ['5,7', '5,7']);
  assert.deepEqual(reken(veertig, 28), ['5,5', '5,5']);
  assert.deepEqual(reken(veertig, 34), ['7,8', '7,8']);
  assert.deepEqual(reken(twintig, 12), ['6,0', '6,0']);
  assert.equal(Cijfer.bereken(twintig, '12').voldoende, true);
});

test('Nul punten, het maximum, halve punten, en een komma of een punt', () => {
  const n = norm(20, 55, '5,5');
  assert.deepEqual(reken(n, 0), ['1,0', '1,0']); assert.deepEqual(reken(n, 20), ['10,0', '10,0']);
  assert.deepEqual(reken(n, '10,5'), reken(n, '10.5')); assert.equal(Cijfer.bereken(n, '10,5').voldoende, false); assert.equal(Cijfer.bereken(n, '11').voldoende, true);
  assert.deepEqual(Object.keys(norm(20, 55, '5,5')).includes('fouten'), false);
});

test('Een leeg vak is geen nul, en onzin geeft een uitleg in plaats van een cijfer', () => {
  const n = norm(20, 55, '5,5');
  assert.equal(Cijfer.bereken(n, '').leeg, true); assert.equal(Cijfer.bereken(n, '  ').leeg, true);
  for (const fout of ['1,2,3', '1.2.3', '-1', '21', 'tien', '1e3', '٣']) { const u = Cijfer.bereken(n, fout); assert.ok(u.fout && !u.lineair, fout); }
  assert.ok(norm('', 55, '5,5').fouten); assert.ok(norm(0, 55, '5,5').fouten); assert.ok(norm(20, 0, '5,5').fouten); assert.ok(norm(20, 100, '5,5').fouten); assert.ok(norm(20, 120, '5,5').fouten);
});

test('Voldoende komt van de exacte grens, niet van het afgeronde cijfer', () => {
  // Bij 70% van 33 punten ligt de grens op 23,1. Met 23 punten is het cijfer afgerond 5,5, maar de grens is niet gehaald.
  const u = Cijfer.bereken(norm(33, 70, '5,5'), '23'); assert.equal(u.nietlineair.cijfer, '5,5'); assert.equal(u.voldoende, false); assert.equal(u.let_op.nietlineair, true);
});

test('De tabel gaat van nul tot het maximum, en het cijfer daalt nooit', () => {
  for (const [max, stap, aantal] of [[40, '1', 41], [10, '0,5', 21], [5, '0,25', 21]]) {
    const { rijen } = Cijfer.tabel(norm(max, 55, '5,5'), stap); assert.equal(rijen.length, aantal); assert.equal(rijen[0].punten, '0'); assert.equal(rijen.at(-1).lineair, '10,0');
    for (const m of ['lineair', 'nietlineair']) { const g = rijen.map((r) => Number(r[m].replace(',', '.'))); assert.ok(g.every((x, i) => !i || x >= g[i - 1]), `${m} ${max}`); }
  }
});

test('Grade Studio stuurt en bewaart niets', () => {
  for (const naam of ['cijfer.js', 'cijferstudio.js']) { const code = fs.readFileSync(path.join(__dirname, '../../js', naam), 'utf8').replace(/^\s*\/\/.*$/gm, ''); assert.doesNotMatch(code, /\bfetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|history\.|location\s*=|WebSocket/, naam); }
});
