'use strict';

// Beheer: "Gratis materiaal controleren".
//
// Het echte werk doet hulp/inhoudscontrole.js. Dat script leest honderden lesbestanden. Daarom draait het in een eigen
// proces: intussen kan iedereen gewoon verder op de website. De uitkomst blijft even bewaard, zodat bladeren snel is.
// Deze pagina kijkt alleen. Er wordt niets veranderd, gepubliceerd of weggehaald.

const path = require('node:path');
const { execFile } = require('node:child_process');
const { website } = require('../instellingen');
const { mis, vandaag, maakCsv } = require('./basis');
const Rechten = require('./rechten');

const RECHT = ['redactie', 'publicatie', 'winkel'], BEWAAR = 60000;
let bewaard = null, bezig = null;

function meet() {
  bezig ??= new Promise((goed, fout) => execFile(process.execPath, [path.join(website, 'hulp/inhoudscontrole.js'), '--json'], { cwd: website, maxBuffer: 32 * 1024 * 1024, timeout: 60000, windowsHide: true }, (e, uit) => {
    bezig = null;
    // Vindt het script een fout in een les, dan stopt het met code 1. De uitkomst is dan wel compleet.
    try { bewaard = { op: Date.now(), uit: JSON.parse(uit) }; goed(bewaard.uit); } catch { fout(e ?? new Error('leeg')); }
  }));
  return bezig;
}
async function haal(opnieuw) {
  if (!opnieuw && bewaard && Date.now() - bewaard.op < BEWAAR) return bewaard.uit;
  try { return await meet(); } catch { throw mis('De controle is nu niet gelukt. Probeer het over een minuut nog een keer.'); }
}
const kies = (uit, vraag) => uit.punten.filter((p) => (!vraag.soort || p.soort === vraag.soort) && (!vraag.ernst || p.ernst === vraag.ernst));

async function overzicht(ik, vraag = {}) {
  Rechten.eisEen(ik, RECHT);
  const uit = await haal(vraag.opnieuw === '1'), goed = kies(uit, vraag);
  return { op: uit.op, soorten: uit.soorten, telling: uit.telling, totaal: goed.length, punten: goed.slice(0, 100) };
}
async function csv(ik, vraag) {
  Rechten.eisEen(ik, RECHT);
  const uit = await haal(), regels = kies(uit, vraag).map((p) => [p.ernst === 'fout' ? 'onvolledig' : 'let op', uit.soorten[p.soort].naam, p.titel, p.id, p.wat, p.bestand]);
  return { bestand: { naam: `controle-gratis-materiaal-${vandaag()}.csv`, soort: 'text/csv; charset=utf-8', inhoud: Buffer.from(maakCsv(['Oordeel', 'Soort', 'Titel', 'Nummer', 'Wat is er?', 'Bestand'], regels), 'utf8') } };
}

module.exports = { overzicht, csv };
