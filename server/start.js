'use strict';

// Schoolserver: hier begint het. Dit programma
//   1. zet de inlogbibliotheek en de database klaar,
//   2. laat alle pagina's van English Hub zien,
//   3. beantwoordt de aanvragen die met /api/ beginnen, zoals "sla dit op".

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { exec } = require('node:child_process');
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
};
const { website, adres } = instellingen;


// ==================== DE PAGINA'S ====================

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
    if (!isPagina) { antwoord.writeHead(200, { ...koppen, 'Content-Length': info.size }); return vraag.method === 'HEAD' ? antwoord.end() : fs.createReadStream(bestand).pipe(antwoord); }
    fs.readFile(bestand, 'utf8', (leesfout, html) => {
      if (leesfout) return nietGevonden();
      // Op de schoolserver krijgt elke gewone pagina er één bestand bij: js/school.js. Dat voegt de knoppen voor klassen toe.
      // Op de openbare website gebeurt dit niet. Daar staan dus geen knoppen die niets kunnen.
      const klaar = html.includes('js/school.js') ? html : html.replace('</head>', '  <link rel="stylesheet" href="/css/school.css">\n  <script src="/js/school.js" defer></script>\n</head>');
      antwoord.writeHead(200, koppen);
      antwoord.end(vraag.method === 'HEAD' ? undefined : klaar);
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
    const uit = await weg.doe({ ik: wie.ik, body, deel: weg.deel, zoek: new URL(vraag.url, adres).searchParams, koppen, ip: vraag.socket.remoteAddress ?? '', zetCookies: (nieuwe) => { cookies = nieuwe; } });
    stuurJson(antwoord, 200, uit, cookies);
  } catch (fout) {
    if (fout.code && fout.status) return stuurJson(antwoord, fout.status, { code: fout.code, en: fout.message, nl: fout.nl, ...fout.extra }, cookies);
    if (fout.status) return antwoord.destroyed ? undefined : stuurJson(antwoord, fout.status, { code: 'ongeldig', en: 'This request is not correct.', nl: 'Deze aanvraag klopt niet.' });
    console.error(`${vraag.method} ${weg.pad}: ${fout.stack}`);   // alleen het soort aanvraag, nooit wat iemand heeft getypt
    stuurJson(antwoord, 500, { code: 'fout', en: 'Something went wrong on the server. Please try again.', nl: 'Er ging iets mis op de server. Probeer het nog een keer.' });
  }
}


// ==================== STARTEN ====================

async function maakServer() {
  require('./pakketten').zetKlaar();
  const inloggen = require('./inloggen');
  await inloggen.zetTabellenKlaar();
  const { db, werkBij } = require('./database');
  werkBij();
  const wegen = require('./wegen');
  if (instellingen.proef && !process.argv.includes('--zonder-voorbeeld')) await require('./voorbeeld').zetKlaar();

  const eigenHost = new URL(adres).host;
  return http.createServer((vraag, antwoord) => {
    let pad;
    try { pad = decodeURIComponent(new URL(vraag.url, adres).pathname); } catch { antwoord.writeHead(400); return antwoord.end(); }
    // Kom je binnen met een ander adres, zoals localhost? Dan sturen we je door naar het goede adres.
    if (vraag.headers.host !== eigenHost) { antwoord.writeHead(pad.startsWith('/api/') ? 421 : 302, { Location: adres + vraag.url }); return antwoord.end(); }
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
  server.listen(instellingen.poort, instellingen.luisterOp, () => {
    console.log(`\nDe schoolserver van English Hub draait. Adres: ${adres}/`);
    if (instellingen.proef) {
      console.log('Dit is de TESTOMGEVING, met verzonnen accounts. Gebruik hier geen echte namen van leerlingen.');
      console.log('Alleen deze computer kan erbij. De testaccounts staan op de inlogpagina.');
    }
    console.log(`De database staat in: ${instellingen.datamap}`);
    console.log('\nLaat dit venster open. Klaar? Sluit dan dit venster.');
    if (instellingen.proef && !process.argv.includes('--geen-browser') && process.platform === 'win32') exec(`start "" "${adres}/inloggen.html"`);
  });
}

module.exports = { maakServer };
if (require.main === module) start().catch((fout) => { console.error('De server kan niet starten:', fout.message); process.exitCode = 1; });
