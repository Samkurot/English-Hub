'use strict';

// Schoolserver: de instellingen.
//
// De server kan op twee manieren draaien:
//   proef    om te testen op je eigen computer. Er zijn verzonnen accounts. Alleen deze computer kan erbij.
//   school   voor het echt. Dan moeten het adres en het geheim zijn ingevuld, anders start de server niet.
//
// De database staat NOOIT in de map van de website. Die map staat namelijk in OneDrive en op GitHub.
// Op Windows is de plek: C:\Users\<jouw naam>\AppData\Local\EnglishHub

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const { env } = process;
const stand = env.ENGLISH_HUB_STAND === 'school' ? 'school' : 'proef';
const website = path.join(__dirname, '..');
const hoofdmap = env.ENGLISH_HUB_DATA || path.join(env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share'), 'EnglishHub');
const datamap = path.join(hoofdmap, stand);
const poort = Number(env.ENGLISH_HUB_POORT || 3000);
const adres = env.ENGLISH_HUB_ADRES || `http://127.0.0.1:${poort}`;

if (stand === 'school') {
  if (!adres.startsWith('https://')) throw new Error('Zet ENGLISH_HUB_ADRES op het echte adres van de school. Dat begint met https://');
  if ((env.ENGLISH_HUB_GEHEIM ?? '').length < 32) throw new Error('Zet ENGLISH_HUB_GEHEIM op een lang, willekeurig geheim van minstens 32 tekens.');
}

// Het geheim waarmee de server cookies en uitnodigingen maakt. Bij het testen maakt de server er zelf een.
function haalGeheim() {
  if (env.ENGLISH_HUB_GEHEIM) return env.ENGLISH_HUB_GEHEIM;
  fs.mkdirSync(datamap, { recursive: true });
  const bestand = path.join(datamap, 'geheim.txt');
  if (!fs.existsSync(bestand)) fs.writeFileSync(bestand, crypto.randomBytes(48).toString('base64url'), { mode: 0o600 });
  return fs.readFileSync(bestand, 'utf8').trim();
}

// De automatische tests gebruiken een database in het geheugen. Daarna is er niets meer van over.
function haalDatabase() {
  if (env.ENGLISH_HUB_DATABASE === ':memory:') return ':memory:';
  fs.mkdirSync(datamap, { recursive: true });
  return path.join(datamap, 'englishhub.db');
}

module.exports = {
  stand, proef: stand === 'proef', website, hoofdmap, datamap, poort, adres,
  // Tijdens het testen luistert de server alleen naar deze computer
  luisterOp: stand === 'proef' ? '127.0.0.1' : (env.ENGLISH_HUB_LUISTER || '127.0.0.1'),
  geheim: haalGeheim(),
  database: haalDatabase(),
  tijdzone: 'Europe/Amsterdam',
  // Inloggen met Microsoft staat pas aan als de school deze drie gegevens heeft ingevuld
  microsoft: env.MS_CLIENT_ID && env.MS_CLIENT_SECRET && env.MS_TENANT_ID
    ? { clientId: env.MS_CLIENT_ID, clientSecret: env.MS_CLIENT_SECRET, tenantId: env.MS_TENANT_ID, authority: env.MS_AUTHORITY }
    : null,
};
