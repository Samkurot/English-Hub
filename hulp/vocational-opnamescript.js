'use strict';

// Vocational English: het script voor opnames in een studio.
//
//   node hulp/vocational-opnamescript.js            maakt vocational/opnames/studioscript.csv (opent in Excel)
//   node hulp/vocational-opnamescript.js koppel     zet alle mp3-bestanden uit vocational/opnames in lijst.json. Daarna hoor je ze in de lessen.
//
// In het script staat bij elke regel hoe het bestand moet heten. Alleen de kolom "Tekst" wordt uitgesproken.
// De naam van de spreker, de regie en de achtergrond zijn aanwijzingen. Die spreek je niet uit.

const fs = require('node:fs');
const path = require('node:path');
const { controleer } = require('./vocational-controle');

const MAP = path.join(__dirname, '../vocational/opnames');
const bestandVan = (id) => `${id.replaceAll('/', '-')}.mp3`;
// Alleen achter de gesprekken past een zacht achtergrondgeluid
const MET_GELUID = new Set(['Gesprek', 'Keuzegesprek', 'Zelf oefenen', 'Reactie van de klant']);

function maakScript({ regels }, lessen) {
  const vak = (tekst = '') => `"${`${tekst}`.replaceAll('"', '""')}"`, rijen = [['Bestand', 'Les', 'Soort', 'Spreker', 'Stem', 'Tekst', 'Regie (niet uitspreken)', 'Achtergrond (zacht, niet verplicht)']];
  for (const r of regels) { const les = lessen[r.les]; rijen.push([bestandVan(r.id), les.titel, r.soort, r.wie?.naam ?? 'verteller', r.wie ? (r.wie.stem === 'v' ? 'vrouw' : 'man') : 'vrij', r.tekst, r.regie, MET_GELUID.has(r.soort) ? les.achtergrond : '']); }
  return `\uFEFF${rijen.map((rij) => rij.map(vak).join(';')).join('\r\n')}\r\n`;
}
const maak = () => {
  const uit = controleer(), lessen = {}; for (const { les } of uit.regels) lessen[les] ??= JSON.parse(fs.readFileSync(path.join(MAP, `../lessen/${les}.json`), 'utf8'));
  return { ...uit, tekst: maakScript(uit, lessen) };
};

function koppel() {
  const { regels } = controleer(), er = new Set(fs.readdirSync(MAP).filter((n) => n.endsWith('.mp3'))), opnames = {};
  for (const { id } of regels) if (er.delete(bestandVan(id))) opnames[id] = bestandVan(id);
  fs.writeFileSync(path.join(MAP, 'lijst.json'), `${JSON.stringify({ versie: 1, opnames }, null, 2)}\n`); return { gekoppeld: Object.keys(opnames).length, over: [...er] };
}

if (require.main === module) {
  if (process.argv[2] === 'koppel') { const { gekoppeld, over } = koppel(); console.log(`${gekoppeld} opnames gekoppeld.`); for (const naam of over) console.log(` - ${naam} hoort nergens bij. Klopt de naam?`); }
  else { const { tekst, regels, fouten } = maak(); if (fouten.length) { console.log('Eerst moet alles kloppen. Start: node hulp/vocational-controle.js'); process.exitCode = 1; } else { fs.writeFileSync(path.join(MAP, 'studioscript.csv'), tekst); console.log(`vocational/opnames/studioscript.csv is klaar, met ${regels.length} regels.`); } }
}
module.exports = { maak, bestandVan };
