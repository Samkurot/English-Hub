'use strict';

// Kijkt het herstelpunt na. Verandert niets.
//   node hulp/herstelpunt.js
//
// Een herstelpunt is een map naast je Documenten, dus buiten de website en buiten Git:
//   C:\Users\<jouw naam>\English Hub herstelpunten\<datum en naam>
// Daarin staan alle projectbestanden, de Git-geschiedenis en een lijst met een controlegetal per bestand.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const project = path.join(__dirname, '..'), map = path.join(os.homedir(), 'English Hub herstelpunten');
const afdruk = (pad) => crypto.createHash('sha256').update(fs.readFileSync(pad)).digest('hex');
// Dit zijn jouw originelen: lessen, teksten, bladen, presentaties en foto's
const MATERIAAL = /^(lessen|teksten|schrijven|powerpoints|werkbladen|fotos)\//;

function kijkNa(naam) {
  const punt = path.join(map, naam), { bestanden, gemaakt } = JSON.parse(fs.readFileSync(path.join(punt, 'controlelijst.json'), 'utf8')), uit = { naam, gemaakt, aantal: 0, kapot: [], materiaal: 0, materiaalWeg: [], bundel: fs.existsSync(path.join(punt, 'git-geschiedenis.bundle')) };
  for (const [pad, merk] of Object.entries(bestanden)) {
    uit.aantal++;
    const kopie = path.join(punt, 'project', pad), klopt = fs.existsSync(kopie) && afdruk(kopie) === merk;
    if (!klopt) uit.kapot.push(pad);
    if (!MATERIAAL.test(pad)) continue;
    uit.materiaal++;
    const nu = path.join(project, pad);
    if (!fs.existsSync(nu) || afdruk(nu) !== merk) uit.materiaalWeg.push(pad);
  }
  return { ...uit, goed: uit.aantal > 0 && uit.bundel && !uit.kapot.length };
}
const punten = () => (fs.existsSync(map) ? fs.readdirSync(map).filter((n) => fs.existsSync(path.join(map, n, 'controlelijst.json'))).sort() : []);

module.exports = { punten, kijkNa, map };
if (require.main === module) {
  const alle = punten();
  if (!alle.length) { console.log(`Er is geen herstelpunt gevonden in: ${map}`); process.exitCode = 1; }
  for (const naam of alle) {
    const u = kijkNa(naam);
    console.log(`${u.goed ? 'GOED' : 'NIET GOED'}  ${naam}\n  ${u.aantal} bestanden nagekeken, ${u.kapot.length} kapot of weg. Git-geschiedenis: ${u.bundel ? 'aanwezig' : 'ontbreekt'}.`);
    console.log(`  Lesmateriaal: ${u.materiaal} bestanden. In het project ${u.materiaalWeg.length ? `zijn er ${u.materiaalWeg.length} anders of weg, bijvoorbeeld ${u.materiaalWeg.slice(0, 3).join(', ')}` : 'staan ze allemaal nog precies hetzelfde'}.`);
    if (!u.goed) process.exitCode = 1;
  }
}
