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

// ==================== REFERENTIE: ZO REKENT DE APP, EN DAT MOET ZO BLIJVEN ====================

test('Rond de grens: net eronder, precies erop en net erboven. Bij 14 punten en 70% ligt de grens op 9,8, niet op 10', () => {
  const n = norm(14, 70, '5,5'), kijk = (s) => { const u = Cijfer.bereken(n, s); return [u.lineair.cijfer, u.nietlineair.cijfer, u.voldoende]; };
  assert.equal(Cijfer.grensTekst(n), '9,8'); assert.equal(Cijfer.heelVanaf(n), '10');
  assert.deepEqual(kijk('0'), ['1,0', '1,0', false]); assert.deepEqual(kijk('9'), ['4,6', '5,1', false]); assert.deepEqual(kijk('9,79'), ['5,5', '5,5', false]); assert.deepEqual(kijk('9,8'), ['5,5', '5,5', true]); assert.deepEqual(kijk('9,81'), ['5,5', '5,5', true]);
  assert.deepEqual(kijk('10'), ['5,7', '5,7', true]); assert.deepEqual(kijk('14'), ['10,0', '10,0', true]);
  // Een 5,5 die net niet voldoende is: de app zegt het erbij en laat de docent beslissen
  assert.deepEqual(Cijfer.bereken(n, '9,79').let_op, { lineair: true, nietlineair: true }); assert.deepEqual(Cijfer.bereken(n, '9,8').let_op, { lineair: false, nietlineair: false });
  // Een hele grens krijgt geen extra zin, en een grens die niet precies te schrijven is krijgt "ongeveer"
  assert.equal(Cijfer.heelVanaf(norm(40, 70, '5,5')), null); assert.equal(Cijfer.heelVanaf(norm(33, 70, '5,5')), '24'); assert.equal(Cijfer.heelVanaf(norm('9,5', 99, '5,5')), null, 'een heel punt boven het maximum bestaat niet'); assert.match(Cijfer.grensTekst(norm(7, '33,33', '5,5')), /^ongeveer /);
});

test('Dezelfde formules, apart nagerekend voor veel normen: elke score, lineair en niet-lineair', () => {
  // Hier rekenen we met gewone kommagetallen. Ligt een uitkomst bijna precies op een halve tiende, dan slaan we hem over: daar is de app juist preciezer.
  let geteld = 0;
  for (const max of [5, 12, 14, 20, 33, 47, 60]) for (const procent of [45, 50, 55, 60, 70, 80]) for (const [grens, V] of [['5,5', 5.5], ['6,0', 6]]) {
    const n = norm(max, procent, grens), K = (max * procent) / 100;
    for (let s = 0; s <= max; s += 0.5) {
      const boven = V + ((10 - V) * (s - K)) / (max - K), u = Cijfer.bereken(n, String(s)), hoort = { lineair: Math.max(1, Math.min(10, boven)), nietlineair: s <= K ? 1 + ((V - 1) * s) / K : Math.min(10, boven) };
      for (const m of ['lineair', 'nietlineair']) { const rest = (hoort[m] * 10) % 1; if (Math.abs(rest - 0.5) < 1e-6) continue; geteld++; assert.equal(u[m].cijfer, (Math.round(hoort[m] * 10) / 10).toFixed(1).replace('.', ','), `${m}: ${s} van ${max} bij ${procent}% en ${grens}`); }
      assert.equal(u.voldoende, s >= K - 1e-9);
    }
  }
  assert.ok(geteld > 6000, `${geteld} uitkomsten nagerekend`);
});

test('Nul als maximum, te veel punten en rare invoer geven uitleg en nooit een cijfer', () => {
  assert.match(norm(0, 70, '5,5').fouten.max, /boven nul/); assert.match(norm('0,0', 70, '5,5').fouten.max, /boven nul/); assert.match(Cijfer.bereken(norm(14, 70, '5,5'), '14,5').fout, /Meer dan 14 punten kan niet/);
  assert.ok(norm(14, 70, '7,0').fouten.grens); for (const s of ['1 0', '10,', ',5', '+5', '5-', 'NaN', '1,00000']) assert.ok(Cijfer.bereken(norm(14, 70, '5,5'), s).fout, s);
});
