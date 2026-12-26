'use strict';

// English Hub: de lesmap met de C1- en C2-lessen inlezen (English-Hub-Startset).
//
//   node hulp/startset-lezen.js                       zoekt de map zelf, naast de projectmap en op de gewone plekken in Windows
//   node hulp/startset-lezen.js "C:\pad\naar\de\map"  leest precies deze map
//   node hulp/startset-lezen.js --alleen-kijken       controleert alles en verandert niets
//
// De lessen komen binnen als concept. Niemand ziet ze, tot jij ze in het beheer publiceert.
// Nog een keer starten geeft nooit een dubbele les. De map zelf verandert niet.

const fs = require('node:fs');
const path = require('node:path');

const woorden = process.argv.slice(2), vlag = (naam) => woorden.includes(naam), invoer = woorden.find((w) => !w.startsWith('--')) ?? null;
const Startset = require('../server/winkel/startset');

// ---------- Plaatjes van de eerste twee bladzijden van de leerlingversie ----------

async function maakVoorbeelden(map) {
  const { MAP, LIJST, browser, maakPlaten, alsJpg } = require('./collectie-maken'), werk = Startset.voorVoorbeelden(map);
  if (!werk.length || process.platform !== 'win32') return 0;
  fs.mkdirSync(path.join(MAP, 'voorbeelden'), { recursive: true });
  const { kijkInInhoud } = require('../server/winkel/pakket'), regels = [], nieuw = [];
  for (const l of werk) {
    const aantal = kijkInInhoud(fs.readFileSync(l.pad), 'pdf').paginas ?? 1, platen = [];
    for (let n = 1; n <= Math.min(2, aantal); n++) { const bestand = `c1c2-${l.id.toLowerCase()}-${n}.jpg`; regels.push(`${path.win32.normalize(l.pad)}|${n}|${path.join(MAP, 'voorbeelden', bestand)}`); platen.push({ bestand, tekst: `${n === 1 ? 'De eerste' : 'De tweede'} bladzijde voor de leerling` }); }
    nieuw.push([l.sleutel, { van: { pdf: l.afdruk }, platen }]);
  }
  await maakPlaten(regels);
  const scherm = await browser();
  try { for (const r of regels) { const pad = r.split('|')[2]; fs.writeFileSync(pad, Buffer.from(await scherm.js(alsJpg(fs.readFileSync(pad), 'jpeg', 760, 0.74)), 'base64')); } } finally { await scherm.sluit(); }
  let klaar = {}; try { klaar = JSON.parse(fs.readFileSync(LIJST, 'utf8')); } catch { /* er was nog geen lijst */ }
  for (const [sleutel, v] of nieuw) klaar[sleutel] = v;
  fs.writeFileSync(LIJST, JSON.stringify(klaar, null, 1));
  return regels.length;
}

(async () => {
  if (vlag('--alleen-voorbeelden')) { await maakVoorbeelden(invoer); return; }
  const gevonden = invoer ? [invoer] : Startset.stand().plekken;
  if (!gevonden.length) { console.log(`Er is geen lesmap gevonden.\nPak de zip uit, zodat dit bestand bestaat:\n  ${path.join(Startset.stand().advies, Startset.LIJST)}\nOf geef de plek mee: node hulp/startset-lezen.js "C:\\pad\\naar\\${Startset.NAAM}"`); process.exitCode = 1; return; }
  if (gevonden.length > 1) { console.log(`Er zijn meer lesmappen gevonden. Kies er zelf een:\n${gevonden.map((m) => `  node hulp/startset-lezen.js "${m}"`).join('\n')}`); process.exitCode = 1; return; }

  const k = Startset.kijk(gevonden[0]);
  console.log(`Lesmap: ${k.map}`);
  for (const l of k.rijen) { console.log(`  ${l.fout.length ? 'NIET GOED' : 'goed'}  ${l.id}  ${l.titel}  (${l.bestanden.length} bestanden)`); for (const f of [...l.fout, ...l.let_op.map((t) => `Let op: ${t}`)]) console.log(`             ${f}`); }
  for (const m of k.mist) console.log(`  ONTBREEKT  ${m.id}  ${m.titel}`);
  if (vlag('--alleen-kijken')) { console.log('Er is niets veranderd.'); return; }
  if (!k.goed) { console.log('Er is geen les die we kunnen inlezen.'); process.exitCode = 1; return; }

  // Dezelfde database als de server. Die moet al een keer gestart zijn, anders is er nog geen eigenaar.
  const Rechten = require('../server/admin/rechten');
  let eigenaar = null; try { eigenaar = Rechten.eigenaren()[0]; } catch { /* de database is nog leeg */ }
  if (!eigenaar) { console.log('Start eerst een keer de schoolserver. Dan is er een eigenaar bij wie de lessen horen.'); process.exitCode = 1; return; }
  try { const n = await maakVoorbeelden(k.map); if (n) console.log(`${n} voorbeeldplaatjes gemaakt.`); } catch (fout) { console.log(`De voorbeeldplaatjes zijn niet gelukt (${fout.message.slice(0, 120)}). Je kunt ze zelf toevoegen in het beheer.`); }
  const uit = Startset.lees({ id: eigenaar }, k.map);
  console.log(`Klaar: ${Startset.zin(uit)}.${uit.nieuw.length || uit.veranderd.length ? ' Kijk ze na in het beheer, bij “Collectie controleren”.' : ''}`);
  if (uit.fouten.length) process.exitCode = 1;
})().catch((fout) => { console.error(fout.nl ?? fout.message); process.exitCode = 1; });
