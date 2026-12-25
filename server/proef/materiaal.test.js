'use strict';

// Test: kunnen we al het lesmateriaal klaarzetten, en kijkt de server het goed na?
// Dit loopt alle leesteksten, schrijflessen en schrijfopdrachten langs. De grammatica staat in grammatica-1 tot en met 4.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { keur, lees, website, Materiaal } = require('./keur');

test('lezen: alle thema\u2019s en niveaus', () => {
  for (const thema of lees('teksten/overzicht.json').themas) for (const niveau of Object.keys(thema.lessen ?? {})) {
    const m = keur({ module: 'reading', thema: `${thema.land}/${thema.id}`, niveau });
    assert.equal(m.aantal, thema.lessen[niveau].vragen);
    assert.equal(m.punten, thema.lessen[niveau].punten);
  }
});

test('teksten uit de generator: dezelfde code geeft hetzelfde', () => {
  const Tekstmaker = require('../../js/tekstmaker.js');
  for (const niveau of ['a1', 'a2', 'b1', 'b2']) for (let i = 0; i < 25; i++) {
    const { code } = Tekstmaker.maakNieuw(lees(`teksten/generator/${niveau}.json`), niveau, '');
    const m = keur({ module: 'text', code });
    assert.deepEqual(Materiaal.maak({ module: 'text', code }).inhoud, m.inhoud);
  }
});

test('schrijven: alle lessen en opdrachten', () => {
  let gesloten = 0, open = 0;
  for (const n of ['a1', 'a2', 'b1', 'b2']) {
    for (const soort of ['formeel', 'semiformeel', 'informeel', 'uitdaging']) {
      if (!fs.existsSync(path.join(website, `schrijven/${n}/${soort}.json`))) continue;
      const les = `${n}-${soort}`;
      Materiaal.keuzes({ module: 'writing-practice', id: les }).onderdelen.forEach((_, onderdeel) => { if (keur({ module: 'writing-practice', les, onderdeel }).soort === 'vragen') gesloten += 1; else open += 1; });
    }
    for (const { id } of lees(`schrijven/${n}/opdrachten.json`)) {
      const met = Materiaal.maak({ module: 'writing', opdracht: id, kader: true, controle: true });
      const zonder = Materiaal.maak({ module: 'writing', opdracht: id });
      assert.ok(met.inhoud.steun && !zonder.inhoud.steun && !zonder.inhoud.controle, id);
      assert.ok(met.sleutel.model?.length, `${id}: geen modeltekst`);
      const inhoud = JSON.stringify(met.inhoud);
      const langste = met.sleutel.model.map((d) => d.t).sort((a, b) => b.length - a.length)[0];
      assert.ok(!inhoud.includes(JSON.stringify(langste).slice(1, -1)), `${id}: de modeltekst gaat mee naar de leerling`);
    }
  }
  assert.ok(gesloten > 60 && open > 30, `${gesloten} gesloten, ${open} open`);
});

test('vreemde verzoeken worden geweigerd', () => {
  for (const bron of [null, {}, { module: 'x' }, { module: 'grammar', les: '../server/geheim', oefening: 0 }, { module: 'reading', thema: '../../x', niveau: 'a1' }, { module: 'reading', thema: 'uk/windrush-day', niveau: 'a1', delen: [99] },
    { module: 'writing', opdracht: '../x' }, { module: 'writing-practice', les: 'a1-../../x', onderdeel: 0 }, { module: 'text', code: 'A1-ZZ-000000' }]) assert.throws(() => Materiaal.maak(bron), (fout) => fout.status === 404 || fout.status === 400, JSON.stringify(bron));
});
