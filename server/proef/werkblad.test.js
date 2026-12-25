'use strict';

// Test: kunnen we werkbladen uit de generator klaarzetten?
// Bij elke grammaticales maken we van elke gewone soort een werkblad, en kijken we het na.

const test = require('node:test');
const assert = require('node:assert/strict');
const { keur, lees, Materiaal } = require('./keur');

test('werkbladen uit de generator bij alle grammaticalessen', () => {
  const lessen = lees('lessen/overzicht.json').flatMap((n) => n.groepen.flatMap((g) => g.lessen.map((l) => `${n.map}/${l.id}`)));
  lessen.forEach((les, i) => ['mix', 'kies', 'vul-in', 'zinnen-bouwen', 'zoek-de-fout'].forEach((soort, j) => {
    const bron = { module: 'worksheet', les, soort, code: `B7K4R2M9-${1 + (i * 3 + j) % 40}` };
    const m = keur(bron);
    assert.ok(m.aantal >= 4, JSON.stringify(bron));
    if (i % 10 === 0) assert.deepEqual(Materiaal.maak(bron).inhoud, m.inhoud);   // dezelfde code geeft dezelfde vragen
  }));
});

test('puzzels, spellen en vreemde codes worden geweigerd', () => {
  for (const bron of [{ soort: 'bingo', code: 'B7K4R2M9-1' }, { soort: 'kies', code: 'x' }, { soort: '__proto__', code: 'B7K4R2M9-1' }, { soort: 'kies', code: 'B7K4R2M9-1', les: '../x' }]) assert.throws(() => Materiaal.maak({ module: 'worksheet', les: 'a2/will', ...bron }), (fout) => fout.code !== undefined);
});
