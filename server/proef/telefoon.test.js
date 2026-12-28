'use strict';

// De kijkversie voor je telefoon (telefoon-starten): een bezoeker kan alles bekijken, en de rest is dicht.
// In de testomgeving staan verzonnen accounts met hun codes. Die mogen nooit via het wifi te zien zijn.

const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./winkel-omgeving');
const { maakServer, vindWifi, magDoor } = require('../telefoon');

const DAG = 24 * 3600000, HIER = { ip: '127.0.0.1', masker: '255.0.0.0' };
let hub, ik, tel, D, vrij, betaald, concept, bezoeken = 0;
const aan = (server) => new Promise((goed) => { server.listen(0, '127.0.0.1', () => goed(server)); });
// Een aanvraag zoals hij echt over het netwerk gaat. Niets wordt opgeruimd, dus ook een raar adres komt zo aan.
const vraag = (server, pad, { method = 'GET', headers = {}, body } = {}) => new Promise((goed, mis) => {
  const { port } = server.address(), v = http.request({ host: '127.0.0.1', port, path: pad, method, headers: { host: `127.0.0.1:${port}`, ...headers } }, (a) => {
    const delen = []; a.on('data', (d) => delen.push(d)); a.on('end', () => { const inhoud = Buffer.concat(delen); goed({ status: a.statusCode, koppen: a.headers, inhoud, tekst: inhoud.toString('utf8') }); }); a.on('error', mis);
  });
  v.on('error', mis); v.end(body);
});
const pak = (pad, opties) => vraag(tel, pad, opties);
const slug = (id) => D.rij('SELECT slug FROM winkel_aanbod WHERE les_id = ?', id).slug;
const versie = (id) => D.rij('SELECT versie_id AS v FROM bibliotheek WHERE id = ?', id).v;

before(async () => {
  hub = await start(); ({ ik } = hub); D = require('../database');
  vrij = await hub.maakPakket('The Lost Umbrella', { gratis: true });
  betaald = await hub.maakPakket('A Quiet Street', { vaardigheden: ['Reading'] });
  concept = await hub.maakConcept('Nobody Knows Yet');
  tel = await aan(maakServer({ ...HIER, bron: hub.adres, bijBezoek: () => { bezoeken++; } }));
});
after(() => { tel?.close(); tel?.closeAllConnections(); return hub.sluit(); });

test('Een telefoon ziet wat een bezoeker ziet, met de balk van de kijkversie', async () => {
  const thuis = await pak('/');
  assert.equal(thuis.status, 200); assert.match(thuis.tekst, /Plan less\. Teach more\./);
  assert.match(thuis.tekst, /Kijkversie op je telefoon/); assert.doesNotMatch(thuis.tekst, /Testomgeving|proefpost/);
  assert.ok(!thuis.tekst.includes(hub.adres), 'het adres van de computer zelf staat nergens');
  const lijst = await pak('/lesmateriaal?zoek=umbrella'); assert.match(lijst.tekst, /The Lost Umbrella/);
  const les = await pak(`/lesmateriaal/${slug(vrij)}`); assert.equal(les.status, 200);
  const zip = await pak(`/download/${versie(vrij)}/pakket.zip`), zelf = await hub.bezoeker().pak(`/download/${versie(vrij)}/pakket.zip`);
  assert.equal(zip.status, 200); assert.ok(zip.inhoud.equals(zelf.inhoud), 'een download komt heel aan'); assert.match(zip.koppen['content-disposition'], /The_Lost_Umbrella/);
  assert.equal((await pak('/', { method: 'HEAD' })).status, 200);
});

test('Elke link en elk plaatje op de bezoekerspagina’s werkt, of is met opzet dicht', async () => {
  const MET_OPZET = /^\/(mijn-toegang|abonnement|herroepen|afrekenen|al-betaald)(\?|$)/;
  const gezien = new Set(), rij = ['/', '/grade-studio', '/prijzen', '/gratis', `/lesmateriaal/${slug(vrij)}`, `/lesmateriaal/${slug(betaald)}`], fout = [], dicht = new Set();
  while (rij.length) {
    const pad = rij.shift(); if (gezien.has(pad)) continue; gezien.add(pad);
    const a = await pak(pad);
    if (a.status === 403) { if (MET_OPZET.test(pad)) dicht.add(pad.split('?')[0]); else fout.push(`${pad} 403`); continue; }
    if (a.status >= 300 && a.status < 400) { rij.push(a.koppen.location); continue; }
    if (a.status !== 200) { fout.push(`${pad} ${a.status}`); continue; }
    if (!/html/.test(a.koppen['content-type']) || gezien.size > 400) continue;
    for (const [, naar] of a.tekst.matchAll(/(?:href|src)="(\/[^"#]*)/g)) rij.push(naar.replaceAll('&amp;', '&'));
  }
  assert.deepEqual(fout, []); assert.ok(gezien.size > 40, `maar ${gezien.size} adressen`); assert.ok(dicht.has('/mijn-toegang'));
});

test('Inloggen, kopen, het beheer en de testaccounts zijn dicht', async () => {
  const gewoon = await hub.bezoeker().pagina('/api/proef'); assert.match(gewoon.tekst, /accounts/, 'op de computer zelf zijn de testaccounts er wel');
  const DICHT = ['/api/proef', '/api/ik', '/api/winkel/bestelling/x', '/api/beheer/lessen', '/api', '/inloggen.html', '/meedoen.html', '/admin', '/admin/', '/admin.html', '/index.html', '/proefpost', '/proefbank/x', '/voorvertoning/lesmateriaal', `/voorvertoning/${concept}`,
    '/afrekenen', '/al-betaald', '/open', '/mijn-toegang', '/bestelling/x', '/abonnement', '/herroepen', '/oefenblad/x', '/gezond', '/server/start.js', '/js/admin/winkel.js', '/JS/admin/winkel.js', '/js/Admin/winkel.js'];
  const TRUC = ['//api/proef', '/css/../api/proef', '/css/..%2fapi/proef', '/css/%2e%2e/api/proef', '/%61pi/proef', '/api%2fproef', '/css\\..\\api\\proef', '/css//../api/proef', '/js/./admin/winkel.js', '/js/%61dmin/winkel.js', '/API/proef', '/inloggen%2ehtml', '/css/x;/../../api/proef', '/lesmateriaal/../admin.html',
    `${hub.adres}/api/proef`, `http://127.0.0.1:${tel.address().port}/api/proef`, '*'];
  for (const pad of [...DICHT, ...TRUC]) {
    const a = await pak(pad, { headers: { cookie: [...ik.koekjes].map(([n, w]) => `${n}=${w}`).join('; ') } });
    assert.ok([400, 403].includes(a.status), `${pad} gaf ${a.status}`); assert.doesNotMatch(a.tekst, /accounts|gebruikersnaam/, pad);
  }
});

test('Wie is ingelogd, is op de telefoon toch een gewone bezoeker, en er komt nooit een koekje mee terug', async () => {
  const cookie = [...ik.koekjes].map(([n, w]) => `${n}=${w}`).join('; '); assert.ok(cookie.length > 20);
  for (const pad of [`/download/${versie(betaald)}/pakket.zip`, `/download/${versie(betaald)}/leerling.zip`]) assert.equal((await pak(pad, { headers: { cookie, authorization: 'Bearer x' } })).status, 403, pad);
  const lijst = await pak('/lesmateriaal', { headers: { cookie } }); assert.doesNotMatch(lijst.tekst, /Nobody Knows Yet/);
  for (const pad of ['/', '/lesmateriaal', '/bewaard', '/css/winkel.css']) assert.equal((await pak(pad)).koppen['set-cookie'], undefined, pad);
});

test('Versturen kan niet: er verandert niets in de bibliotheek', async () => {
  // Telt de regels in elke tabel van de database
  const tellen = () => Object.fromEntries(D.rijen("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").map(({ name }) => [name, D.rij(`SELECT COUNT(*) AS n FROM "${name}"`).n]));
  const voor = tellen(); assert.ok(Object.keys(voor).length > 50);
  for (const [method, pad] of [['POST', '/api/winkel/link'], ['POST', '/api/winkel/bestel'], ['POST', '/api/winkel/melding'], ['POST', '/api/inloggen'], ['POST', '/'], ['PUT', '/lesmateriaal'], ['DELETE', '/lesmateriaal'], ['PATCH', '/'], ['OPTIONS', '/']]) {
    const a = await pak(pad, { method, headers: { 'content-type': 'application/json', 'x-english-hub': '1' }, body: method === 'OPTIONS' ? undefined : '{"email":"docent@example.com"}' });
    assert.equal(a.status, 403, `${method} ${pad}`); assert.match(JSON.parse(a.tekst).nl, /kijkversie/); assert.equal(a.koppen['access-control-allow-origin'], undefined);
  }
  assert.deepEqual(tellen(), voor); assert.equal((await hub.post('docent@example.com')).length, 0);
});

test('Alleen het adres van de QR-code werkt, en alleen op hetzelfde wifi', async () => {
  for (const host of ['kwaad.example.com', '127.0.0.1', 'localhost:3000', new URL(hub.adres).host]) assert.equal((await pak('/', { headers: { host } })).status, 421, host);
  // Deze kijkversie denkt dat haar wifi 192.168.1.x is. Een aanvraag van een ander netwerk krijgt geen antwoord.
  const ander = await aan(maakServer({ ip: '192.168.1.20', masker: '255.255.255.0', bron: hub.adres }));
  await assert.rejects(vraag(ander, '/')); ander.close();
});

test('Geluid, plaatjes en doorverwijzingen komen goed over', async () => {
  const gevraagd = [], geluid = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));
  const nep = await aan(http.createServer((v, a) => {
    gevraagd.push(v.headers);
    if (v.url.startsWith('/losse-lessen')) { a.writeHead(301, { Location: `http://${v.headers.host}/lesmateriaal?vaardigheid=Reading` }); return a.end(); }
    if (v.headers['if-none-match'] === '"a"') { a.writeHead(304, { ETag: '"a"' }); return a.end(); }
    const [, van, tot] = /bytes=(\d+)-(\d+)/.exec(v.headers.range ?? '') ?? [];
    a.writeHead(van ? 206 : 200, { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', ETag: '"a"', 'Set-Cookie': 'geheim=1', 'X-Intern': 'geheim', ...(van && { 'Content-Range': `bytes ${van}-${tot}/5000` }) });
    a.end(van ? geluid.subarray(+van, +tot + 1) : geluid);
  }));
  const t = await aan(maakServer({ ...HIER, bron: `http://127.0.0.1:${nep.address().port}` }));
  const deel = await vraag(t, '/luisterles/x/opname.mp3', { headers: { range: 'bytes=100-299', cookie: 'a=b', 'x-forwarded-for': '8.8.8.8', origin: 'http://kwaad.example.com' } });
  assert.equal(deel.status, 206); assert.equal(deel.koppen['content-range'], 'bytes 100-299/5000'); assert.ok(deel.inhoud.equals(geluid.subarray(100, 300)));
  assert.equal(deel.koppen['set-cookie'], undefined); assert.equal(deel.koppen['x-intern'], undefined);
  assert.deepEqual(Object.keys(gevraagd[0]).sort(), ['connection', 'host', 'range'], 'alleen wat nodig is, gaat door naar de bibliotheek');
  assert.equal((await vraag(t, '/luisterles/x/opname.mp3', { headers: { 'if-none-match': '"a"' } })).status, 304);
  const door = await vraag(t, '/losse-lessen'); assert.equal(door.status, 301); assert.equal(door.koppen.location, '/lesmateriaal?vaardigheid=Reading');
  // Gaat de bibliotheek uit, dan zegt de telefoon wat je kunt doen
  await new Promise((goed) => { nep.close(goed); nep.closeAllConnections(); });
  const uit = await vraag(t, '/'); assert.equal(uit.status, 502); assert.match(uit.tekst, /telefoon-starten/);
  t.close(); t.closeAllConnections();
});

test('De uitlegpagina laat de code en het adres zien', async () => {
  const a = await pak('/telefoon'), adres = `http://127.0.0.1:${tel.address().port}`;
  assert.equal(a.status, 200); assert.ok(a.tekst.includes(`<b class="adres">${adres}</b>`)); assert.match(a.tekst, /<svg [^>]*aria-label="QR-code/); assert.doesNotMatch(a.tekst, /<script/);
});

test('De computer kiest het echte wifi, en nooit een adres op internet', () => {
  const kaart = (address, meer = {}) => [{ family: 'IPv6', address: 'fe80::1', internal: false }, { family: 'IPv4', address, netmask: '255.255.255.0', internal: false, ...meer }];
  assert.equal(vindWifi({ 'vEthernet (WSL)': kaart('172.20.0.1'), 'VirtualBox Host-Only Network': kaart('192.168.56.1'), Ethernet: kaart('192.168.2.7'), 'Wi-Fi': kaart('192.168.1.20') }).ip, '192.168.1.20');
  assert.equal(vindWifi({ 'LAN-verbinding* 2': kaart('192.168.137.1'), Ethernet: kaart('10.0.0.8') }).ip, '10.0.0.8');
  assert.equal(vindWifi({ 'Wi-Fi': kaart('8.8.8.8'), Los: kaart('169.254.3.4'), 'Loopback Pseudo-Interface 1': kaart('127.0.0.1', { internal: true }), 'Mijn VPN': kaart('10.8.0.2') }), null);
  assert.ok(magDoor('/lesmateriaal/the-lost-umbrella')); assert.ok(!magDoor('/api/proef'));
});

// Het echte programma, zoals het startbestand het opent
test('telefoon-starten zet de bibliotheek zelf aan, en weer uit', { skip: !vindWifi() && 'deze computer heeft nu geen wifi' }, async () => {
  const twee = await Promise.all([1, 2].map(() => aan(http.createServer()))), [poort, eigen] = twee.map((s) => s.address().port); for (const s of twee) s.close();
  const omgeving = { ...process.env, ENGLISH_HUB_STAND: 'proef', ENGLISH_HUB_DATABASE: ':memory:', ENGLISH_HUB_POORT: String(poort), ENGLISH_HUB_TELEFOONPOORT: String(eigen), ENGLISH_HUB_ADRES: '' };
  const begin = (meer = {}) => { const p = spawn(process.execPath, [path.join(__dirname, '..', 'telefoon.js'), '--geen-browser'], { env: { ...omgeving, ...meer }, stdio: ['ignore', 'pipe', 'pipe'] }); let uit = ''; for (const k of [p.stdout, p.stderr]) k.on('data', (d) => { uit += d; }); const klaar = new Promise((goed) => p.on('exit', (code) => goed({ code, uit }))); return { p, klaar, uit: () => uit }; };
  const een = begin(), tot = Date.now() + DAG / 1440;
  while (!/Laat dit venster open/.test(een.uit())) { assert.ok(Date.now() < tot && een.p.exitCode === null, een.uit()); await new Promise((g) => { setTimeout(g, 200); }); }
  const { ip } = vindWifi(), adres = `http://${ip}:${eigen}`; assert.ok(een.uit().includes(adres));
  const thuis = await fetch(`${adres}/`); assert.equal(thuis.status, 200); assert.match(await thuis.text(), /Kijkversie op je telefoon/);
  assert.equal((await fetch(`${adres}/api/proef`)).status, 403);
  await assert.rejects(fetch(`http://${ip}:${poort}/`), 'de bibliotheek zelf is via het wifi niet te bereiken');
  // Nog een keer klikken: er komt geen tweede bij
  const nog = await begin().klaar; assert.equal(nog.code, 0, nog.uit); assert.match(nog.uit, /staat al aan/);
  // In de echte schoolstand doet dit programma niets
  const school = await begin({ ENGLISH_HUB_STAND: 'school' }).klaar; assert.equal(school.code, 1); assert.match(school.uit, /alleen in de testomgeving/);
  // Gaat het venster dicht, dan gaat ook de bibliotheek uit
  een.p.kill(); await een.klaar;
  let nogAan = true; for (let i = 0; i < 25 && nogAan; i++) { nogAan = await fetch(`http://127.0.0.1:${poort}/gezond`).then(() => true, () => false); if (nogAan) await new Promise((g) => { setTimeout(g, 200); }); }
  assert.equal(nogAan, false, 'de bibliotheek blijft niet aan staan');
});
