'use strict';

// Schoolserver: hier begint het. Dit programma
//   1. zet de inlogbibliotheek en de database klaar,
//   2. laat alle pagina's van English Hub zien,
//   3. beantwoordt de aanvragen die met /api/ beginnen, zoals "sla dit op".

const http = require('node:http');
const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');
const { exec, execFileSync } = require('node:child_process');

// In een container start alles als hoofdgebruiker. Dat is meer dan nodig. We geven de map met gegevens aan
// de gewone gebruiker "node", en gaan zelf ook als die gebruiker verder.
if (require.main === module && process.env.ENGLISH_HUB_CONTAINER === '1' && process.getuid?.() === 0 && fs.existsSync(process.env.ENGLISH_HUB_DATA)) {
  execFileSync('chown', ['-R', 'node:node', process.env.ENGLISH_HUB_DATA]);
  process.setgroups([]);
  process.setgid('node');
  process.setuid('node');
}
const instellingen = require('./instellingen');

const SOORTEN = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

// Deze regels krijgt elke bladzijde mee. De browser mag alleen dingen van onze eigen server laden.
const VEILIG = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  // Het echte adres begint met https. Dan mag de browser nooit meer zonder beveiliging verbinden.
  ...(instellingen.adres.startsWith('https://') && { 'Strict-Transport-Security': 'max-age=31536000' }),
};
const { website, adres } = instellingen;


// ==================== DE PAGINA'S ====================

// Teksten sturen we ingepakt, als de browser dat kan. Dat scheelt veel als een hele klas tegelijk begint.
// Een ingepakt bestand onthouden we. Verandert het bestand, dan verandert het merk en pakken we het opnieuw in.
const ingepakt = new Map();
const isTekst = (soort) => /^(text|application\/json|image\/svg)/.test(soort);
function stuurTekst(vraag, antwoord, koppen, sleutel, inhoud) {
  koppen.Vary = 'Accept-Encoding';
  const verstuur = (blok, extra = {}) => { antwoord.writeHead(200, { ...koppen, ...extra, 'Content-Length': blok.length }); antwoord.end(vraag.method === 'HEAD' ? undefined : blok); };
  if (inhoud.length < 1400 || !/\bgzip\b/.test(vraag.headers['accept-encoding'] ?? '')) return verstuur(inhoud);
  if (ingepakt.has(sleutel)) return verstuur(ingepakt.get(sleutel), { 'Content-Encoding': 'gzip' });
  zlib.gzip(inhoud, (fout, klein) => {
    if (fout) return verstuur(inhoud);
    if (ingepakt.size >= 300) ingepakt.delete(ingepakt.keys().next().value);
    ingepakt.set(sleutel, klein);
    verstuur(klein, { 'Content-Encoding': 'gzip' });
  });
}

function stuurBestand(vraag, antwoord, pad) {
  const nietGevonden = () => { antwoord.writeHead(404, { ...VEILIG, 'Content-Type': 'text/plain; charset=utf-8' }); antwoord.end('Niet gevonden'); };
  if (pad.endsWith('/')) pad += 'index.html';
  const bestand = path.join(website, pad);
  const soort = SOORTEN[path.extname(bestand).toLowerCase()];
  // Alleen bestanden van de website. Dus niets uit de map server, en geen verborgen bestanden.
  if (!soort || !bestand.startsWith(website + path.sep) || /[\\/]\./.test(pad) || /^[\\/]+server([\\/]|$)/i.test(path.normalize(pad))) return nietGevonden();
  fs.stat(bestand, (fout, info) => {
    if (fout || !info.isFile()) return nietGevonden();
    const isPagina = soort.startsWith('text/html');
    const merk = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
    // Een pagina bewaart de browser nooit. Zo zie je na het uitloggen niets meer terug.
    const koppen = { ...VEILIG, 'Content-Type': soort, 'Cache-Control': isPagina ? 'no-store' : 'no-cache', ...(!isPagina && { ETag: merk }) };
    if (!isPagina && vraag.headers['if-none-match'] === merk) { antwoord.writeHead(304, koppen); return antwoord.end(); }
    if (!isPagina && !isTekst(soort)) { antwoord.writeHead(200, { ...koppen, 'Content-Length': info.size }); return vraag.method === 'HEAD' ? antwoord.end() : fs.createReadStream(bestand).pipe(antwoord); }
    fs.readFile(bestand, (leesfout, inhoud) => {
      if (leesfout) return nietGevonden();
      if (!isPagina) return stuurTekst(vraag, antwoord, koppen, `${bestand} ${merk}`, inhoud);
      const html = inhoud.toString('utf8');
      // Op de schoolserver krijgt elke gewone pagina er één bestand bij: js/school.js. Dat voegt de knoppen voor klassen toe.
      // Op de openbare website gebeurt dit niet. Daar staan dus geen knoppen die niets kunnen.
      const klaar = html.includes('js/school.js') ? html : html.replace('</head>', '  <link rel="stylesheet" href="/css/school.css">\n  <script src="/js/school.js" defer></script>\n</head>');
      stuurTekst(vraag, antwoord, koppen, `${bestand} ${merk}`, Buffer.from(klaar));
    });
  });
}


// ==================== DE AANVRAGEN ====================

const GROOTST = 256 * 1024;
function leesInhoud(vraag) {
  return new Promise((klaar, mis) => {
    const stukken = [];
    let grootte = 0;
    vraag.on('data', (stuk) => {
      grootte += stuk.length;
      if (grootte > GROOTST) { mis(Object.assign(new Error('te groot'), { status: 413 })); vraag.destroy(); } else stukken.push(stuk);
    });
    vraag.on('end', () => { try { const uit = JSON.parse(Buffer.concat(stukken).toString('utf8') || '{}'); klaar(uit && typeof uit === 'object' && !Array.isArray(uit) ? uit : {}); } catch { mis(Object.assign(new Error('geen JSON'), { status: 400 })); } });
    vraag.on('error', mis);
  });
}

// Komt een aanvraag echt van onze eigen pagina's? Een andere website mag niets namens jou doen.
function isEigen(vraag) {
  const { origin, 'sec-fetch-site': van, 'content-type': soort = '' } = vraag.headers;
  return (origin === undefined || origin === adres) && (van === undefined || van === 'same-origin') && soort.startsWith('application/json') && vraag.headers['x-english-hub'] === '1';
}

const stuurJson = (antwoord, status, inhoud, cookies = []) => {
  antwoord.writeHead(status, { ...VEILIG, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(cookies.length && { 'Set-Cookie': cookies }) });
  antwoord.end(JSON.stringify(inhoud));
};

// Vanaf welk internetadres komt iemand? Dat hebben we alleen nodig om te veel foute pogingen te tellen.
// De computer van de hosting zet het echte adres achteraan in de rij. Wat ervoor staat, kan iemand zelf verzinnen.
function internetadres(vraag) {
  const rij = instellingen.viaProxy ? String(vraag.headers['x-forwarded-for'] ?? '').split(',').map((stuk) => stuk.trim()).filter(Boolean) : [];
  return rij.at(-1) ?? vraag.socket.remoteAddress ?? '';
}

const alsKoppen = (vraag) => {
  const uit = new Headers();
  for (const [naam, waarde] of Object.entries(vraag.headers)) if (waarde !== undefined) uit.set(naam, Array.isArray(waarde) ? waarde.join(', ') : waarde);
  return uit;
};

async function beantwoord(vraag, antwoord, pad, { wegen, inloggen, db }) {
  // Deze ene deur hoort bij de inlogbibliotheek: hier komt iemand terug van Microsoft
  if (pad === '/api/auth/callback/microsoft' && instellingen.microsoft && vraag.method === 'GET') {
    const terug = await inloggen.auth.handler(new Request(adres + vraag.url, { headers: alsKoppen(vraag) }));
    // Lukt het niet, bijvoorbeeld bij een account van een andere school? Dan legt de inlogpagina uit wat je kunt doen.
    const gelukt = terug.status === 302 && !terug.headers.get('location')?.includes('error=');
    antwoord.writeHead(302, { ...VEILIG, 'Cache-Control': 'no-store', Location: gelukt ? terug.headers.get('location') : '/inloggen.html?error=microsoft', 'Set-Cookie': terug.headers.getSetCookie() });
    return antwoord.end();
  }
  const weg = wegen.find(vraag.method, pad);
  if (!weg) return stuurJson(antwoord, 404, { code: 'niet-gevonden', en: 'This page does not exist, or you do not have access.', nl: 'Deze pagina bestaat niet, of je hebt geen toegang.' });
  let cookies = [];
  try {
    if (vraag.method !== 'GET' && !isEigen(vraag)) return stuurJson(antwoord, 403, { code: 'geweigerd', en: 'This request is not allowed.', nl: 'Deze aanvraag mag niet.' });
    const body = vraag.method === 'GET' ? {} : await leesInhoud(vraag);
    const koppen = alsKoppen(vraag);
    const wie = await inloggen.wieIsDit(koppen);
    cookies = wie.cookies;
    while (db.isTransaction) await new Promise(setImmediate);   // de inlogbibliotheek is nog even bezig met de database
    wegen.eis(wie.ik, weg.rol);
    const uit = await weg.doe({ ik: wie.ik, body, deel: weg.deel, zoek: new URL(vraag.url, adres).searchParams, koppen, ip: internetadres(vraag), zetCookies: (nieuwe) => { cookies = nieuwe; } });
    stuurJson(antwoord, 200, uit, cookies);
  } catch (fout) {
    if (fout.code && fout.status) return stuurJson(antwoord, fout.status, { code: fout.code, en: fout.message, nl: fout.nl, ...fout.extra }, cookies);
    if (fout.status) return antwoord.destroyed ? undefined : stuurJson(antwoord, fout.status, { code: 'ongeldig', en: 'This request is not correct.', nl: 'Deze aanvraag klopt niet.' });
    console.error(`${vraag.method} ${weg.pad}: ${fout.stack}`);   // alleen het soort aanvraag, nooit wat iemand heeft getypt
    stuurJson(antwoord, 500, { code: 'fout', en: 'Something went wrong on the server. Please try again.', nl: 'Er ging iets mis op de server. Probeer het nog een keer.' });
  }
}


// ==================== STARTEN ====================

// Klopt er iets niet in de instellingen? Dan laat de server alleen zien wat er nog moet gebeuren.
function maakLijstje(problemen) {
  for (const probleem of problemen) console.log(`Nog doen: ${probleem}`);
  const html = `<!DOCTYPE html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Bijna klaar - English Hub</title>
<link rel="stylesheet" href="/css/huisstijl.css"><link rel="stylesheet" href="/css/school.css"></head>
<body class="poort"><header class="poortkop donker"><p class="merk">English Hub</p><div class="poorttekst"><p class="groot">De server draait.</p><p>Er moeten nog een paar dingen worden ingevuld.</p></div></header>
<main id="inhoud"><div class="poortvak"><section class="kaart"><h1>Bijna klaar</h1><p>Doe dit bij de instellingen van je hosting. Start de server daarna opnieuw.</p><ol class="handstappen">${problemen.map((p) => `<li>${p}</li>`).join('')}</ol></section></div></main></body></html>`;
  const server = http.createServer((vraag, antwoord) => {
    const pad = vraag.url.split('?')[0];
    if (/^\/(css|lettertype)\/[\w.-]+$/.test(pad)) return stuurBestand(vraag, antwoord, pad);
    if (pad === '/gezond') return stuurJson(antwoord, 200, { goed: false, nogDoen: problemen.length });
    antwoord.writeHead(pad.startsWith('/api/') ? 503 : 200, { ...VEILIG, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    antwoord.end(html);
  });
  server.alleenLijstje = true;
  return server;
}

async function maakServer() {
  if (instellingen.problemen.length) return maakLijstje(instellingen.problemen);
  require('./pakketten').zetKlaar();
  const inloggen = require('./inloggen');
  await inloggen.zetTabellenKlaar();
  const { db, werkBij } = require('./database');
  werkBij();
  const School = require('./school');
  School.koppelMicrosoft();
  const wegen = require('./wegen');
  if (!instellingen.proef && School.isLeeg() && instellingen.startcode.length < 12) {
    db.close();
    return maakLijstje(['Vul ENGLISH_HUB_STARTCODE in: een eigen code van minstens 12 tekens. Daarmee maak je straks de school en je eigen account.']);
  }
  if (instellingen.proef && !process.argv.includes('--zonder-voorbeeld')) await require('./voorbeeld').zetKlaar();

  const eigenHost = new URL(adres).host;
  return http.createServer((vraag, antwoord) => {
    let pad;
    try { pad = decodeURIComponent(new URL(vraag.url, adres).pathname); } catch { antwoord.writeHead(400); return antwoord.end(); }
    // Hiermee kijkt de hosting elke minuut of de server het nog doet
    if (pad === '/gezond') {
      let goed = false;
      try { goed = db.prepare('SELECT 1 AS n').get().n === 1; } catch { /* de database doet het niet */ }
      return stuurJson(antwoord, goed ? 200 : 503, { goed });
    }
    // Kom je binnen met een ander adres, zoals localhost? Dan sturen we je door naar het goede adres.
    const host = (instellingen.viaProxy && vraag.headers['x-forwarded-host']) || vraag.headers.host;
    if (host !== eigenHost) { antwoord.writeHead(pad.startsWith('/api/') ? 421 : 302, { Location: adres + vraag.url }); return antwoord.end(); }
    if (pad.startsWith('/api/')) return beantwoord(vraag, antwoord, pad, { wegen, inloggen, db });
    if (!['GET', 'HEAD'].includes(vraag.method)) { antwoord.writeHead(405); return antwoord.end(); }
    stuurBestand(vraag, antwoord, pad);
  });
}

async function start() {
  const server = await maakServer();
  server.on('error', (fout) => {
    console.log(fout.code === 'EADDRINUSE' ? `Poort ${instellingen.poort} is al bezet. Staat de schoolserver misschien al aan in een ander venster?` : `De server kan niet starten: ${fout.message}`);
    process.exitCode = 1;
  });
  if (!server.alleenLijstje) require('./kopie').houdBij();

  // Zet de hosting de server uit? Dan ronden we de laatste aanvragen af en sluiten we de database netjes.
  for (const sein of ['SIGTERM', 'SIGINT']) process.once(sein, () => {
    server.close(() => { try { require('./database').db.close(); } catch { /* al dicht */ } process.exit(0); });
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 5000).unref();
  });
  server.listen(instellingen.poort, instellingen.luisterOp, () => {
    console.log(`\nDe schoolserver van English Hub draait. Adres: ${adres}/`);
    if (instellingen.proef) {
      console.log('Dit is de TESTOMGEVING, met verzonnen accounts. Gebruik hier geen echte namen van leerlingen.');
      console.log('Alleen deze computer kan erbij. De testaccounts staan op de inlogpagina.');
    }
    console.log(`De database staat in: ${instellingen.datamap}`);
    if (instellingen.proef) console.log('\nLaat dit venster open. Klaar? Sluit dan dit venster.');
    if (instellingen.proef && !process.argv.includes('--geen-browser') && process.platform === 'win32') exec(`start "" "${adres}/inloggen.html"`);
  });
}

module.exports = { maakServer };
if (require.main === module) start().catch((fout) => { console.error('De server kan niet starten:', fout.message); process.exitCode = 1; });
