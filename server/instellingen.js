'use strict';

// Schoolserver: de instellingen.
//
// De server kan op twee manieren draaien:
//   proef    om te testen op je eigen computer. Er zijn verzonnen accounts. Alleen deze computer kan erbij.
//   school   voor het echt. Dan moet het adres zijn ingevuld. Klopt er iets niet, dan zegt de server wat er mist.
//
// Voor de echte stand vul je deze regels in bij de hosting (zie handleiding-schoolserver.html):
//   ENGLISH_HUB_ADRES       het adres van de server, bijvoorbeeld https://engels.jouwschool.nl
//   ENGLISH_HUB_STARTCODE   een eigen code van minstens 12 tekens. Daarmee maak je één keer de school en de beheerder.
// Alleen als het nodig is:
//   MS_CLIENT_ID, MS_CLIENT_SECRET, MS_TENANT_ID   voor inloggen met Microsoft
//   ENGLISH_HUB_HERSTEL     de naam van een back-up die je wilt terugzetten (zie herstel.js)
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
const poort = Number(env.ENGLISH_HUB_POORT || env.PORT || 3000);
const adres = (env.ENGLISH_HUB_ADRES || `http://127.0.0.1:${poort}`).trim().replace(/\/+$/, '');
const inContainer = env.ENGLISH_HUB_CONTAINER === '1';   // dat zet het bestand Dockerfile aan

// Wat klopt er nog niet? Met een probleem start de server wel, maar laat hij alleen deze lijst zien.
const problemen = [];
if (stand === 'school') {
  if (!/^https:\/\/[^/\s]+$/.test(adres)) problemen.push('Vul ENGLISH_HUB_ADRES in: het echte adres van deze server. Het begint met https:// en er staat niets achter, bijvoorbeeld https://engels.jouwschool.nl');
  if (env.ENGLISH_HUB_GEHEIM && env.ENGLISH_HUB_GEHEIM.length < 32) problemen.push('ENGLISH_HUB_GEHEIM is te kort. Maak het minstens 32 tekens lang, of laat het weg. Dan maakt de server zelf een geheim.');
  if (inContainer && !isVasteOpslag()) problemen.push(`Er is nog geen vaste opslag. Maak bij de hosting een volume en koppel het aan de map ${hoofdmap}. Anders is al het werk weg als de server opnieuw start.`);
}

// Een container begint elke keer leeg. Alleen een gekoppeld volume blijft bestaan. Dat herken je aan een ander schijfnummer.
function isVasteOpslag() {
  try { return fs.statSync(hoofdmap).dev !== fs.statSync('/').dev; } catch { return false; }
}

// Het geheim waarmee de server cookies en uitnodigingen maakt. Vul je niets in, dan maakt de server er zelf een.
// Het staat naast de database, dus nooit in de map van de website en nooit op GitHub.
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
  stand, proef: stand === 'proef', website, hoofdmap, datamap, poort, adres, problemen,
  startcode: (env.ENGLISH_HUB_STARTCODE ?? '').trim(),
  // Staat er een andere computer voor deze server, zoals bij een hosting? Die geeft dan door vanaf welk adres iemand komt.
  viaProxy: env.ENGLISH_HUB_PROXY === '1',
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
