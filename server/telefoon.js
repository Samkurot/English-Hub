'use strict';

// De docentenbibliotheek op je telefoon bekijken, via je eigen wifi thuis. Je start dit met telefoon-starten.cmd.
//
// De bibliotheek zelf blijft dicht: alleen deze computer kan erbij. Dit programma staat ertussen, als een doorgeefluik:
//
//   telefoon  ->  dit programma (poort 3001)  ->  de bibliotheek (poort 3000, alleen deze computer)
//
// Het geeft alleen pagina's door die een gewone bezoeker mag zien. Alles wat niet in de lijst hieronder staat, blijft dicht.
//   - Alleen bekijken: formulieren, inloggen, kopen en het beheer gaan nooit door.
//   - Koekjes (cookies) gaan nooit door. Voor de bibliotheek is elke telefoon dus een onbekende bezoeker.
//   - Alleen apparaten op hetzelfde wifi kunnen erbij. Er gaat niets naar internet.
//
// We laden instellingen.js hier met opzet niet: daar zit het geheim van de server in, en dat heeft dit programma niet nodig.

const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { exec, spawn } = require('node:child_process');
const { pipeline } = require('node:stream');
const QR = require('../js/qr');

const { env } = process;
const UITLEGPAGINA = '/telefoon', MERK = 'x-english-hub-telefoon';


// ==================== WAT GAAT ER DOOR? ====================

const PAGINAS = new Set(['/', '/lesmateriaal', '/lespakketten', '/powerpoints', '/werkbladen', '/gratis', '/c1-c2', '/c1-c2/c1-advanced', '/c1-c2/c2-proficiency', '/losse-lessen',
  '/grade-studio', '/taaldorp', '/taaldorp-docent', '/isk', '/isk-docent', '/vocational', '/vocational-docent', '/grammaticagenerator', '/prijzen', '/bewaard', '/over', '/fotos', '/vragen', '/contact', '/gebruiksvoorwaarden', '/verkoopvoorwaarden', '/privacy', '/icoon.svg']);
// Bij deze adressen beslist de bibliotheek zelf nog of het mag. Een betaald bestand blijft dus ook hier dicht.
const MAPPEN = ['/lesmateriaal/', '/luisterles/', '/spreekles/', '/oefening/', '/werkblad/', '/voorbeeld/', '/download/', '/css/', '/js/', '/lettertype/', '/fotos/klein/', '/taaldorp/', '/isk/', '/vocational/'];
const DICHT = ['/js/admin/'];

// Een adres met een vreemd teken gaat nooit door. Zo kan niemand met een truc als /css/../admin langs de lijst.
const gewoon = (pad) => /^\/[\w./-]*$/.test(pad) && !pad.includes('//') && !pad.includes('/.') && !pad.includes('..');
const magDoor = (pad) => gewoon(pad) && (PAGINAS.has(pad) || (MAPPEN.some((m) => pad.startsWith(m)) && !DICHT.some((m) => pad.toLowerCase().startsWith(m))));

// Van de kopregels gaat alleen door wat nodig is. Koekjes staan er dus niet bij, in beide richtingen.
const HEEN = ['accept', 'accept-language', 'range', 'if-range', 'if-none-match', 'if-modified-since'];
const TERUG = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'content-disposition', 'cache-control', 'etag', 'last-modified', 'content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy'];


// ==================== HET EIGEN WIFI ====================

const getal = (ip) => ip.split('.').reduce((som, deel) => som * 256 + Number(deel), 0);
const zelfdeNet = (a, b, masker) => (getal(a) & getal(masker)) === (getal(b) & getal(masker));
// Deze reeksen zijn afgesproken voor netwerken in huis of op school. Van buiten kun je er niet bij.
const isThuis = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);

// Zoekt het adres van deze computer op het wifi. Netwerken van andere programma's, zoals een VPN, slaan we over.
function vindWifi(kaarten = os.networkInterfaces()) {
  const punten = (naam) => (/\*/.test(naam) ? 1 : /wi-?fi|wlan|draadloos|wireless/i.test(naam) ? 4 : /ethernet/i.test(naam) ? 3 : 2);
  const over = /vethernet|virtual|vmware|vmnet|hyper-v|wsl|docker|vpn|tailscale|zerotier|wireguard|\btap\b|\btun\b|bluetooth/i;
  return Object.entries(kaarten).filter(([naam]) => !over.test(naam))
    .flatMap(([naam, adressen]) => adressen.filter((a) => a.family === 'IPv4' && !a.internal && isThuis(a.address)).map((a) => ({ ip: a.address, masker: a.netmask, punten: punten(naam) })))
    .sort((a, b) => b.punten - a.punten)[0] ?? null;
}


// ==================== DE EIGEN PAGINA'S ====================

const blad = (titel, inhoud) => `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${titel} | English Hub</title>
  <link rel="icon" href="/icoon.svg">
  <link rel="stylesheet" href="/css/huisstijl.css">
  <style>
    body { margin: 0; }
    main { max-width: 62rem; margin: 0 auto; padding: 2rem 1.25rem 3rem; }
    h1 { margin: 0 0 0.75rem; }
    h2 { margin: 2rem 0 0.5rem; }
    p, li { max-width: 40rem; line-height: 1.6; }
    ol, ul { margin: 0; padding-left: 1.5rem; list-style: disc; }
    ol { list-style: decimal; }
    li::marker { font-weight: 700; }
    li + li { margin-top: 0.6rem; }
    .scan { display: grid; gap: 1.5rem 2.5rem; margin-top: 1.5rem; padding: 1.5rem; border: 1px solid #dce4ef; border-radius: 16px; background: #fff; }
    .scan svg { display: block; width: 100%; max-width: 18rem; height: auto; margin: 0 auto; }
    .scan b.adres { display: inline-block; font-size: 1.35rem; overflow-wrap: anywhere; }
    .terug { margin-top: 1.5rem; }
    @media (min-width: 48rem) { .scan { grid-template-columns: 18rem 1fr; align-items: center; } }
  </style>
</head>
<body>
  <main>
${inhoud}
  </main>
</body>
</html>`;

const nietHier = () => blad('Dit kan niet op je telefoon', `    <h1>Dit kan niet op je telefoon</h1>
    <p>Je bekijkt English Hub in de kijkversie. Inloggen, kopen en het beheer staan hier uit. Dat doe je op de computer.</p>
    <p class="terug"><a class="knop" href="/">Naar de homepage</a></p>`);
const staatUit = () => blad('English Hub staat uit', `    <h1>English Hub staat uit</h1>
    <p>De telefoon krijgt geen antwoord van de computer. Sluit op de computer het zwarte venster. Dubbelklik daarna opnieuw op <b>telefoon-starten</b>.</p>
    <p class="terug"><a class="knop" href="/">Probeer het opnieuw</a></p>`);

// De QR-code, als tekening in de pagina. De witte rand hoort erbij: zonder die rand kan een telefoon hem niet lezen.
function qr(tekst) {
  const veld = QR.maakVeld(tekst), maat = veld.length + 8;
  const zwart = veld.flatMap((rij, r) => rij.map((aan, k) => (aan ? `M${k + 4} ${r + 4}h1v1h-1z` : ''))).join('');
  return `<svg viewBox="0 0 ${maat} ${maat}" role="img" aria-label="QR-code met het adres ${tekst}" shape-rendering="crispEdges"><rect width="${maat}" height="${maat}" fill="#fff"/><path fill="#000" d="${zwart}"/></svg>`;
}
const uitleg = (adres) => blad('Op je telefoon bekijken', `    <h1>English Hub op je telefoon</h1>
    <p>Je bekijkt de docentenbibliotheek van deze computer op je telefoon.</p>
    <div class="scan">
      ${qr(adres)}
      <ol>
        <li>Zet je telefoon op <b>hetzelfde wifi</b> als deze computer.</li>
        <li>Open de camera van je telefoon en richt hem op de code. Tik op de link.</li>
        <li>Lukt scannen niet? Typ dan dit adres in de browser van je telefoon:<br><b class="adres">${adres}</b></li>
      </ol>
    </div>
    <h2>Wat kan er op je telefoon?</h2>
    <ul>
      <li>Wel: lessen zoeken, gratis werkbladen openen en luisterlessen afspelen.</li>
      <li>Niet: inloggen, kopen en het beheer. Dat doe je op de computer.</li>
    </ul>
    <h2>Werkt het niet?</h2>
    <ul>
      <li>Kijk of je telefoon echt op wifi zit, en niet op 4G of 5G. Een gastnetwerk werkt meestal ook niet.</li>
      <li>Vroeg Windows of Node.js mag werken op je netwerk? Dan moet je dat toestaan.</li>
      <li>Laat de computer aan en laat het zwarte venster open.</li>
      <li>Zegt je telefoon ‘niet beveiligd’? Dat klopt. De pagina’s gaan alleen over je eigen wifi. Je hoeft nergens iets in te vullen.</li>
      <li>Gebruik dit alleen op je wifi thuis. Op school of in een café kunnen anderen op hetzelfde wifi ook meekijken, en vaak werkt het daar niet.</li>
    </ul>
    <h2>Klaar?</h2>
    <p>Sluit het zwarte venster. Dan kan je telefoon er niet meer bij.</p>`);


// ==================== HET DOORGEEFLUIK ====================

const VEILIG = { 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Cache-Control': 'no-store', [MERK]: '1' };
const KIJKVERSIE = '<p class="proefstrook"><strong>Kijkversie op je telefoon.</strong> <span>Inloggen en kopen staan uit.</span></p>';

// "bron" is het adres van de bibliotheek op deze computer. "bijBezoek" hoort het als er een telefoon langskomt.
function maakServer({ ip, masker, bron, bijBezoek = () => {} }) {
  const naar = new URL(bron);
  let eigen = '';   // het adres dat de telefoon gebruikt, met de poort erbij
  const server = http.createServer((vraag, antwoord) => {
    const kop = vraag.method === 'HEAD';
    const stuur = (status, tekst, soort = 'text/html; charset=utf-8') => { antwoord.writeHead(status, { ...VEILIG, 'Content-Type': soort, 'Content-Length': Buffer.byteLength(tekst) }); antwoord.end(kop ? undefined : tekst); };
    const wie = vraag.socket.remoteAddress ?? '';
    // Alleen apparaten op hetzelfde wifi, en alleen met het adres van de QR-code
    if (!/^[\d.]+$/.test(wie) || !zelfdeNet(wie, ip, masker)) return vraag.socket.destroy();
    if (vraag.headers.host !== eigen) return stuur(421, 'Dit adres klopt niet.', 'text/plain; charset=utf-8');

    const plek = vraag.url.indexOf('?'), pad = plek < 0 ? vraag.url : vraag.url.slice(0, plek);
    if (!['GET', 'HEAD'].includes(vraag.method) || pad.startsWith('/api/')) {
      vraag.resume();   // wat er is ingevuld, lezen we niet en bewaren we niet
      return stuur(403, JSON.stringify({ code: 'kijkversie', nl: 'Dit kan niet op je telefoon. Dit is een kijkversie. Doe het op de computer.' }), 'application/json; charset=utf-8');
    }
    if (pad === UITLEGPAGINA) return stuur(200, uitleg(`http://${eigen}`));
    if (!magDoor(pad)) return stuur(403, nietHier());
    if (wie !== ip) bijBezoek();

    const koppen = { host: naar.host };
    for (const naam of HEEN) if (vraag.headers[naam]) koppen[naam] = vraag.headers[naam];
    const door = http.request({ host: naar.hostname, port: naar.port, method: vraag.method, path: vraag.url, headers: koppen }, (komt) => {
      const terug = { [MERK]: '1' };
      for (const naam of TERUG) if (komt.headers[naam]) terug[naam] = komt.headers[naam];
      // Een doorverwijzing blijft op de telefoon. Het adres van de computer zelf zou daar niet werken.
      if (komt.headers.location) terug.location = komt.headers.location.replace(bron, '') || '/';
      if (!/^text\/html/.test(komt.headers['content-type'] ?? '') || kop) {
        if (kop && /^text\/html/.test(komt.headers['content-type'] ?? '')) delete terug['content-length'];   // de pagina zelf krijgt een andere lengte
        antwoord.writeHead(komt.statusCode, terug);
        return pipeline(komt, antwoord, () => {});   // stopt de telefoon halverwege, dan stopt alles netjes
      }
      // In een pagina komt de balk "Kijkversie" op de plek van de balk "Testomgeving"
      const delen = [];
      komt.on('data', (d) => delen.push(d));
      komt.on('error', () => antwoord.destroy());
      komt.on('end', () => {
        const pagina = Buffer.concat(delen).toString('utf8').replace(/<p class="proefstrook">[\s\S]*?<\/p>/, KIJKVERSIE).replaceAll(bron, `http://${eigen}`);
        terug['content-length'] = Buffer.byteLength(pagina);
        antwoord.writeHead(komt.statusCode, terug); antwoord.end(pagina);
      });
    });
    door.on('error', () => { if (antwoord.headersSent) antwoord.destroy(); else if (!antwoord.destroyed) stuur(502, staatUit()); });
    antwoord.on('close', () => door.destroy());
    door.end();
  });
  server.maxConnections = 100;
  server.on('listening', () => { eigen = `${ip}:${server.address().port}`; });
  return server;
}


// ==================== STARTEN ====================

const wacht = (ms) => new Promise((klaar) => { setTimeout(klaar, ms); });
const haal = async (adres) => { try { return await fetch(adres, { redirect: 'manual', signal: AbortSignal.timeout(4000) }); } catch { return null; } };
// Is dit echt de bibliotheek in de testomgeving? Een ander programma op dezelfde poort telt niet mee.
async function draaitAl(bron) { const a = await haal(`${bron}/api/proef`); try { return Boolean(a?.ok) && Array.isArray((await a.json()).accounts); } catch { return false; } }

// Zet de bibliotheek aan, op dezelfde manier als klas-starten. Sluit je dit venster, dan gaat hij ook weer uit.
async function zetAan(bron, poort) {
  console.log('\nEnglish Hub gaat aan. Even geduld...');
  const kind = spawn(process.execPath, [path.join(__dirname, 'start.js'), '--geen-browser'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...env, ENGLISH_HUB_STAND: 'proef', ENGLISH_HUB_POORT: String(poort), ENGLISH_HUB_ADRES: '' } });
  let zegt = '', dood = false;
  for (const kant of [kind.stdout, kind.stderr]) kant.on('data', (d) => { zegt = (zegt + d).slice(-4000); });
  kind.on('exit', () => { dood = true; });
  process.on('exit', () => kind.kill());
  process.once('SIGTERM', () => process.exit(0));   // op Linux stopt een programma anders zonder op te ruimen
  for (let i = 0; !await draaitAl(bron); i++) {
    if (dood) { console.log(zegt.trim()); return null; }
    if (i === 20) console.log('Dit duurt wat langer. De allereerste keer kan het een paar minuten duren.');
    await wacht(400);
  }
  kind.stderr.pipe(process.stderr);
  return kind;
}

const stop = (tekst) => { console.log(`\n${tekst}`); process.exitCode = 1; };
async function start() {
  const poort = Number(env.ENGLISH_HUB_POORT || env.PORT || 3000), eigenPoort = Number(env.ENGLISH_HUB_TELEFOONPOORT || poort + 1), bron = `http://127.0.0.1:${poort}`;
  if (env.ENGLISH_HUB_STAND === 'school') return stop('Dit werkt alleen in de testomgeving op je eigen computer.');
  const wifi = vindWifi();
  if (!wifi) return stop('Deze computer zit niet op een wifi-netwerk. Zet het wifi aan en dubbelklik daarna opnieuw op telefoon-starten.');
  const adres = `http://${wifi.ip}:${eigenPoort}`;
  const openUitleg = () => { if (!process.argv.includes('--geen-browser') && process.platform === 'win32') exec(`start "" "${adres}${UITLEGPAGINA}"`); };

  let bezocht = false;
  const server = maakServer({ ...wifi, bron, bijBezoek: () => { if (!bezocht) { bezocht = true; console.log('\nGelukt: je telefoon heeft English Hub geopend.'); } } });
  // Eerst de eigen poort. Is die bezet, dan hoeft de bibliotheek ook niet aan.
  const fout = await new Promise((klaar) => { server.once('error', klaar); server.listen(eigenPoort, wifi.ip, () => klaar(null)); });
  if (fout) {
    if ((await haal(`${adres}${UITLEGPAGINA}`))?.headers.get(MERK)) { console.log(`\nDe kijkversie voor je telefoon staat al aan. We openen de pagina met de code.\nHet adres voor je telefoon: ${adres}\n\nDit venster sluit zo meteen vanzelf.`); return openUitleg(); }
    return stop(fout.code === 'EADDRINUSE' ? `Poort ${eigenPoort} is bezet door een ander programma. Vraag Claude om hulp.` : `De kijkversie kan niet starten: ${fout.message}`);
  }
  server.on('error', (f) => console.error(`Er ging iets mis: ${f.message}`));

  const dicht = (tekst) => { server.close(); server.closeAllConnections(); stop(tekst); };
  let kind = null, klaar = false;
  if (!await draaitAl(bron)) {
    kind = await zetAan(bron, poort);
    if (!kind) return dicht('English Hub kan niet starten. Laat de tekst hierboven aan Claude zien.');
    // Ctrl + C: de bibliotheek krijgt even tijd om de database netjes te sluiten
    process.once('SIGINT', () => { klaar = true; setTimeout(() => process.exit(0), 3000).unref(); server.close(); server.closeAllConnections(); });
    kind.on('exit', () => { if (!klaar) dicht('English Hub is gestopt. Sluit dit venster en dubbelklik opnieuw op telefoon-starten.'); });
  }
  if ((await haal(`${bron}/lesmateriaal`))?.status !== 200) { klaar = true; kind?.kill(); return dicht('De docentenbibliotheek staat uit in het beheer. Zet hem daar eerst aan.'); }

  console.log(`\nJe kunt English Hub nu op je telefoon bekijken.\n\n  1. Zet je telefoon op hetzelfde wifi als deze computer.\n  2. Scan de code in je browser. Of typ op je telefoon: ${adres}\n`);
  console.log('Je telefoon ziet alleen wat een bezoeker ziet. Inloggen, kopen en het beheer staan uit.\nGebruik dit alleen op je eigen wifi thuis.\n\nLaat dit venster open. Klaar? Sluit dan dit venster.');
  openUitleg();
  // Ga je met je laptop naar een ander wifi? Dan werkt het oude adres niet meer. Op het nieuwe wifi zetten we niets vanzelf open.
  let gemeld = false;
  setInterval(() => {
    const nu = vindWifi();
    if (nu && nu.ip !== wifi.ip && !gemeld) { gemeld = true; console.log('\nDeze computer zit nu op een ander wifi. Je telefoon kan er niet meer bij.\nWil je dat wel? Sluit dan dit venster en dubbelklik opnieuw op telefoon-starten.'); }
    if (nu?.ip === wifi.ip) gemeld = false;
  }, 10000).unref();
}

module.exports = { maakServer, vindWifi, magDoor };
if (require.main === module) start().catch((fout) => { console.error('De kijkversie kan niet starten:', fout.message); process.exit(1); });
