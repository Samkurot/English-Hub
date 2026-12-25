'use strict';

// Schoolserver: haalt de inlogbibliotheek Better Auth op.
//
// De bibliotheek staat buiten de map van de website, want die map staat in OneDrive.
// De eerste keer zet de server hem klaar. Daar is internet voor nodig.
// In package-lock.json staat precies welke versie het is. Je krijgt dus altijd dezelfde.

const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { execSync } = require('node:child_process');
const { hoofdmap } = require('./instellingen');

const map = path.join(hoofdmap, 'pakketten');
const lees = (bestand) => { try { return fs.readFileSync(bestand, 'utf8'); } catch { return ''; } };

function zetKlaar() {
  if (fs.existsSync(path.join(__dirname, 'node_modules', 'better-auth'))) return;   // op een echte server staan ze hier
  const klaar = path.join(map, 'klaar.txt');
  const slot = lees(path.join(__dirname, 'package-lock.json'));
  if (lees(klaar) === slot && fs.existsSync(path.join(map, 'node_modules', 'better-auth'))) return;

  console.log('De eerste keer: ik haal de inlogbibliotheek op. Dit duurt ongeveer een minuut.');
  fs.mkdirSync(map, { recursive: true });
  for (const bestand of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(__dirname, bestand), path.join(map, bestand));
  execSync('npm ci --ignore-scripts --omit=dev --no-audit --no-fund', { cwd: map, stdio: 'inherit' });
  fs.writeFileSync(klaar, slot);
}

function haalPakket(naam) {
  for (const plek of [__dirname, map]) {
    try {
      return createRequire(path.join(plek, 'hier.js'))(naam);
    } catch (fout) {
      if (fout.code !== 'MODULE_NOT_FOUND') throw fout;
    }
  }
  throw new Error(`Het pakket ${naam} is niet gevonden. Start de server met klas-starten.cmd.`);
}

module.exports = { zetKlaar, haalPakket };
