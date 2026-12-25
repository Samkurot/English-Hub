'use strict';

// Voor de tests: kunnen we dit onderdeel klaarzetten, en kijkt de server het goed na?

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { maakOmgeving } = require('./omgeving');

maakOmgeving();
const Materiaal = require('../materiaal');
const Nakijken = require('../nakijken');
const website = path.join(__dirname, '..', '..');
const lees = (pad) => JSON.parse(fs.readFileSync(path.join(website, pad), 'utf8'));

// Een goed antwoord bij een vraag, gemaakt uit de sleutel
function goedAntwoord(vraag, sleutel, nummer = 0) {
  if (vraag.type === 'kies' || vraag.type === 'woord') return sleutel.goed;
  if (vraag.type === 'volgorde') return sleutel.goed[nummer];
  if (vraag.type === 'typ') return sleutel.goed[nummer];
  const over = vraag.woorden.map((_, i) => i);
  return sleutel.goed[nummer].slice(0, -1).replaceAll(',', '').split(' ').map((woord) => {
    const plek = over.findIndex((i) => vraag.woorden[i].replaceAll(',', '').toLowerCase() === woord.toLowerCase());
    assert.notEqual(plek, -1, `${woord} staat niet bij de losse woorden: ${vraag.woorden.join(' ')}`);
    return over.splice(plek, 1)[0];
  });
}

function keur(bron) {
  const m = Materiaal.maak(bron);
  assert.ok(m.titel && m.ondertitel && m.niveau, JSON.stringify(bron));
  if (m.soort === 'schrijven') return m;
  assert.equal(m.aantal, m.inhoud.vragen.length);
  const waar = JSON.stringify(bron);

  // Alles goed ingevuld geeft alle punten
  const goede = Object.fromEntries(m.inhoud.vragen.map((v) => [v.id, goedAntwoord(v, m.sleutel.vragen[v.id])]));
  const netjes = Nakijken.keurAntwoorden(m, goede);
  assert.deepEqual(netjes, goede, `${waar}: een goed antwoord wordt geweigerd`);
  const uit = Nakijken.kijkNa(m, netjes);
  assert.equal(uit.score, uit.max, `${waar}: ${JSON.stringify(Object.entries(uit.vragen).filter(([, v]) => !v.goed).map(([id]) => [m.inhoud.vragen[id - 1], m.sleutel.vragen[id]]))}`);
  assert.equal(uit.max, m.punten);
  assert.ok(m.inhoud.vragen.every((v) => Nakijken.isBeantwoord(v, goede[v.id])), waar);
  // Niets ingevuld geeft nul punten
  assert.equal(Nakijken.kijkNa(m, {}).score, 0);

  for (const v of m.inhoud.vragen) {
    const s = m.sleutel.vragen[v.id];
    // Elk ander goed antwoord telt ook
    if (Array.isArray(s.goed)) s.goed.forEach((_, i) => assert.ok(Nakijken.puntenVoor(v, s, goedAntwoord(v, s, i)) > 0, `${waar} ${v.id}: ook goed`));
    // Foute antwoorden die in de les staan, zijn echt fout
    if (v.type === 'typ' && s.bijFout) for (const fout of Object.keys(s.bijFout)) if (!['anders', 'begintMet'].includes(fout)) assert.equal(Nakijken.puntenVoor(v, s, fout), 0, `${waar} ${v.id}: "${fout}" telt als goed`);
    if (v.type === 'kies') { assert.ok(s.goed >= 0 && s.goed < v.opties.length, `${waar} ${v.id}`); assert.equal(new Set(v.opties).size, v.opties.length, `${waar} ${v.id}: twee dezelfde keuzes`); }
    // In wat de leerling krijgt, zit geen antwoord
    for (const veld of ['goed', 'uitleg', 'toon', 'waarom', 'antwoord', 'bijFout', 'juist']) assert.ok(!(veld in v), `${waar} ${v.id}: ${veld} gaat mee naar de leerling`);
  }
  return m;
}

// Een kwart van alle grammaticalessen. De vier delen draaien tegelijk, zodat de test kort duurt.
function keurGrammatica(deel) {
  const lessen = lees('lessen/overzicht.json').flatMap((n) => n.groepen.flatMap((g) => g.lessen.map((l) => `${n.map}/${l.id}`)));
  let vragen = 0;
  for (const les of lessen.filter((_, i) => i % 4 === deel)) {
    const { oefeningen } = lees(`lessen/${les}.json`);
    oefeningen.forEach((o, nr) => { vragen += keur({ module: 'grammar', les, oefening: nr, slides: o.slides.map((_, i) => i) }).aantal; });
  }
  assert.ok(vragen > 40000, `maar ${vragen} vragen`);
}

module.exports = { keur, keurGrammatica, lees, website, Materiaal };
