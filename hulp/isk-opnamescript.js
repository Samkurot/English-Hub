'use strict';

// ISK English: het script voor opnames in een studio.
//
//   node hulp/isk-opnamescript.js            maakt isk/opnames/studioscript.csv (opent in Excel)
//   node hulp/isk-opnamescript.js koppel     zet alle mp3-bestanden uit isk/opnames in lijst.json. Daarna hoor je ze in de lessen.
//
// In het script staat bij elke regel hoe het bestand moet heten. Alleen de kolom "Tekst" wordt uitgesproken.
// De naam van de spreker en de regie zijn aanwijzingen. Die spreek je niet uit.

const fs = require('node:fs');
const path = require('node:path');
const { controleer } = require('./isk-controle');

const MAP = path.join(__dirname, '../isk/opnames');
const bestandVan = (id) => `${id.replaceAll('/', '-')}.mp3`;
const SOORT = { gesprek: 'Gesprek', woord: 'Woord', letternaam: 'Letternaam', vraag: 'Vraag', keuze: 'Keuze', zin: 'Zin', hulpzin: 'Hulpzin', voorbeeld: 'Voorbeeld', opdracht: 'Opdracht in het Engels' };

function maakScript({ regels }, personen) {
  const vak = (tekst = '') => `"${`${tekst}`.replaceAll('"', '""')}"`, rijen = [['Bestand', 'Soort', 'Spreker', 'Stem', 'Tekst', 'Regie (niet uitspreken)']];
  for (const r of regels) { const p = personen[r.wie]; rijen.push([bestandVan(r.id), SOORT[r.soort], p?.naam ?? 'verteller', p ? (p.stem === 'v' ? 'vrouw' : 'man') : 'vrij', r.tekst, [r.regie, r.tempo > 1 ? 'snel' : ''].filter(Boolean).join(', ')]); }
  return `\uFEFF${rijen.map((rij) => rij.map(vak).join(';')).join('\r\n')}\r\n`;
}
const maak = () => { const uit = controleer(), { personen } = JSON.parse(fs.readFileSync(path.join(MAP, '../beelden.json'), 'utf8')); return { ...uit, tekst: maakScript(uit, personen) }; };

function koppel() {
  const { regels } = controleer(), er = new Set(fs.readdirSync(MAP).filter((n) => n.endsWith('.mp3'))), opnames = {};
  for (const { id } of regels) if (er.delete(bestandVan(id))) opnames[id] = bestandVan(id);
  fs.writeFileSync(path.join(MAP, 'lijst.json'), `${JSON.stringify({ versie: 1, opnames }, null, 2)}\n`); return { gekoppeld: Object.keys(opnames).length, over: [...er] };
}

if (require.main === module) {
  if (process.argv[2] === 'koppel') { const { gekoppeld, over } = koppel(); console.log(`${gekoppeld} opnames gekoppeld.`); for (const naam of over) console.log(` - ${naam} hoort nergens bij. Klopt de naam?`); }
  else { const { tekst, regels, fouten } = maak(); if (fouten.length) { console.log('Eerst moet alles kloppen. Start: node hulp/isk-controle.js'); process.exitCode = 1; } else { fs.writeFileSync(path.join(MAP, 'studioscript.csv'), tekst); console.log(`isk/opnames/studioscript.csv is klaar, met ${regels.length} regels.`); } }
}
module.exports = { maak, bestandVan };
