'use strict';

// Schoolserver: elke dag een back-up van de database, en elk uur wat kleine dingen opruimen.
//
// De back-ups staan naast de database, in de map back-ups. De laatste 14 blijven staan.
// Ze helpen als er iets misgaat met de gegevens. Gaat de hele schijf stuk? Dan heb je een kopie op een andere
// plek nodig. Spreek met de hosting af dat die ook elke dag een kopie van het volume maakt.

const fs = require('node:fs');
const path = require('node:path');
const { db, doe } = require('./database');
const { database, tijdzone } = require('./instellingen');
const { kopieMap } = require('./herstel');

const AANTAL = 14;
const UUR = 60 * 60 * 1000;
const NAAM = /^englishhub-\d{4}-\d{2}-\d{2}\.db$/;
const vandaag = () => `englishhub-${Temporal.Now.plainDateISO(tijdzone)}.db`;

function lijst() {
  if (!fs.existsSync(kopieMap)) return [];
  return fs.readdirSync(kopieMap).filter((naam) => NAAM.test(naam)).sort().reverse().map((naam) => { const { size, mtimeMs } = fs.statSync(path.join(kopieMap, naam)); return { naam, grootte: size, tijd: Math.round(mtimeMs) }; });
}

// Maakt de back-up van vandaag. Was er al een, dan komt de nieuwe daarvoor in de plaats.
function maakKopie() {
  if (database === ':memory:') return null;
  if (db.isTransaction) throw new Error('De database is nog bezig');
  fs.mkdirSync(kopieMap, { recursive: true });
  const doel = path.join(kopieMap, vandaag());
  const nieuw = `${doel}.nieuw`;
  fs.rmSync(nieuw, { force: true });
  doe('VACUUM INTO ?', nieuw);   // een hele en kloppende kopie, ook als er net iemand werkt
  fs.renameSync(nieuw, doel);
  for (const { naam } of lijst().slice(AANTAL)) fs.rmSync(path.join(kopieMap, naam));
  // Een database van vóór een herstel blijft 30 dagen staan
  for (const naam of fs.readdirSync(kopieMap)) if (naam.startsWith('voor-herstel-') && Date.now() - fs.statSync(path.join(kopieMap, naam)).mtimeMs > 30 * 24 * UUR) fs.rmSync(path.join(kopieMap, naam));
  return lijst()[0];
}

// Verlopen sessies, en internetadressen van foute inlogpogingen, hoeven we niet te bewaren
function ruimTijdelijk() {
  if (db.isTransaction) return;
  const nu = new Date().toISOString();
  for (const tabel of ['session', 'verification']) doe(`DELETE FROM ${tabel} WHERE expiresAt < ?`, nu);
  doe('DELETE FROM tempo WHERE tot < ?', Date.now());
}

// Kijkt elk uur of de back-up van vandaag er al is
function houdBij() {
  const kijk = () => { try { if (lijst()[0]?.naam !== vandaag()) maakKopie(); } catch (fout) { console.error(`De back-up is niet gelukt: ${fout.message}`); } try { ruimTijdelijk(); } catch (fout) { console.error(`Opruimen is niet gelukt: ${fout.message}`); } };
  setTimeout(kijk, 10000).unref();
  setInterval(kijk, UUR).unref();
}

module.exports = { lijst, maakKopie, houdBij, ruimTijdelijk };
