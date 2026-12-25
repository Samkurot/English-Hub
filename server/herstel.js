'use strict';

// Schoolserver: een back-up terugzetten.
//
// Bij veel hostingbedrijven kun je geen opdrachten typen. Daarom gaat het met een instelling:
//   1. Zet ENGLISH_HUB_HERSTEL op de naam van de back-up, bijvoorbeeld englishhub-2027-01-15.db
//   2. Start de server opnieuw.
//   3. Haal de instelling weer weg.
// De database van nu wordt niet weggegooid. Die komt in de map met back-ups te staan, met "voor-herstel" in de naam.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { datamap, database } = require('./instellingen');

const kopieMap = path.join(datamap, 'back-ups');

function zetTerug(naam = process.env.ENGLISH_HUB_HERSTEL) {
  if (!naam || database === ':memory:') return false;
  const gedaan = path.join(datamap, 'herstel-gedaan.txt');
  if (fs.existsSync(gedaan) && fs.readFileSync(gedaan, 'utf8') === naam) return false;   // dit is al gebeurd: niet nog een keer
  const bron = path.join(kopieMap, naam);
  if (!/^englishhub-[\d-]+\.db$/.test(naam) || !fs.existsSync(bron)) throw new Error(`De back-up "${naam}" bestaat niet. Kijk op de pagina School hoe de back-ups heten, of haal ENGLISH_HUB_HERSTEL weg.`);

  const proef = new DatabaseSync(bron, { readOnly: true });
  const oordeel = proef.prepare('PRAGMA quick_check').get().quick_check;
  proef.close();
  if (oordeel !== 'ok') throw new Error(`De back-up "${naam}" is beschadigd. Er is niets veranderd. Kies een andere.`);

  const oud = path.join(kopieMap, `voor-herstel-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
  for (const eind of ['', '-wal', '-shm']) if (fs.existsSync(database + eind)) fs.renameSync(database + eind, oud + eind);
  fs.copyFileSync(bron, database);
  fs.writeFileSync(gedaan, naam);
  console.log(`De back-up ${naam} is teruggezet. De database van daarvoor staat in ${path.basename(oud)}.`);
  return true;
}

module.exports = { zetTerug, kopieMap };
