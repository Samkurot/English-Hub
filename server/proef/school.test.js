'use strict';

// Test: de echte stand van de server, en de pagina School.
// De echte stand draait hier in een eigen programma, met een tijdelijke map. Daarna is er niets meer van over.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { startServer } = require('./omgeving');

const ADRES = 'https://engels.school.example';
const STARTCODE = 'blauwe fiets in Zwolle';
const BEGIN = { startcode: STARTCODE, school: 'Proefschool', naam: 'Kim Proef', gebruikersnaam: 'kim.proef', wachtwoord: 'een lang geheim 5' };


// ==================== DE ECHTE STAND ====================

const map = fs.mkdtempSync(path.join(os.tmpdir(), 'englishhub-proef-'));
const pakketten = require('../instellingen').hoofdmap;
const draait = new Set();
let poort = 46000 + (process.pid % 2000);

// Start de server zoals bij een hosting. "extra" zijn de instellingen.
async function startEcht(naam, extra) {
  const data = path.join(map, naam);
  fs.mkdirSync(data, { recursive: true });
  // De inlogbibliotheek hoeft niet voor elke test opnieuw te worden opgehaald
  if (fs.existsSync(path.join(pakketten, 'pakketten')) && !fs.existsSync(path.join(data, 'pakketten'))) fs.symlinkSync(path.join(pakketten, 'pakketten'), path.join(data, 'pakketten'), 'junction');
  const mijn = poort++;
  const schoon = Object.fromEntries(Object.entries(process.env).filter(([n]) => !/^(ENGLISH_HUB|MS_|PORT$|NODE_TEST)/.test(n)));
  const programma = spawn(process.execPath, [path.join(__dirname, '..', 'start.js')], { env: { ...schoon, ENGLISH_HUB_STAND: 'school', ENGLISH_HUB_DATA: data, ENGLISH_HUB_PROXY: '1', PORT: String(mijn), ...extra } });
  let uitvoer = '';
  for (const kant of [programma.stdout, programma.stderr]) kant.on('data', (d) => { uitvoer += d; });
  const klaar = new Promise((goed) => programma.on('exit', (code) => { draait.delete(programma); goed(code); }));
  draait.add(programma);
  const koekjes = new Map();
  // Vraagt iets zoals een browser dat via de hosting doet
  const vraag = (methode, pad, inhoud, { host = 'engels.school.example', ip = '203.0.113.7', koppen = {} } = {}) => new Promise((goed, mis) => {
    const lijf = methode === 'GET' ? null : JSON.stringify(inhoud ?? {});
    const q = http.request({ port: mijn, host: '127.0.0.1', method: methode, path: pad, headers: { host, 'x-forwarded-for': ip, cookie: [...koekjes].map(([n, w]) => `${n}=${w}`).join('; '), ...(lijf && { 'content-type': 'application/json', 'content-length': Buffer.byteLength(lijf), 'x-english-hub': '1', origin: ADRES }), ...koppen } }, (a) => {
      const stukken = [];
      a.on('data', (d) => stukken.push(d));
      a.on('end', () => {
        for (const koek of a.headers['set-cookie'] ?? []) { const [, n, w] = koek.match(/^([^=]+)=([^;]*)/); if (w) koekjes.set(n, w); else koekjes.delete(n); }
        const blok = Buffer.concat(stukken);
        let uit = blok.toString('utf8');
        try { uit = JSON.parse(uit); } catch { /* geen JSON */ }
        goed({ status: a.statusCode, koppen: a.headers, uit, blok });
      });
    });
    q.on('error', mis);
    q.end(lijf);
  });
  for (let i = 0; i < 200 && draait.has(programma); i++) { try { await vraag('GET', '/gezond'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  return { vraag, koekjes, data, klaar, uitvoer: () => uitvoer, stop: async () => { programma.kill(); await klaar; } };
}
test.after(async () => {
  for (const programma of draait) programma.kill();
  await new Promise((r) => setTimeout(r, 300));
  for (const naam of fs.readdirSync(map)) try { fs.unlinkSync(path.join(map, naam, 'pakketten')); } catch { /* geen koppeling */ }
  fs.rmSync(map, { recursive: true, force: true, maxRetries: 5 });
});

test('mist er een instelling, dan zegt de server precies welke', async () => {
  const [zonderAdres, zonderCode] = await Promise.all([startEcht('leeg', { ENGLISH_HUB_GEHEIM: 'kort' }), startEcht('zondercode', { ENGLISH_HUB_ADRES: `${ADRES}/`, ENGLISH_HUB_STARTCODE: 'kort' })]);
  const pagina = await zonderAdres.vraag('GET', '/inloggen.html', null, { host: 'wat-dan-ook' });
  assert.equal(pagina.status, 200);
  assert.match(pagina.uit, /Bijna klaar[\s\S]*ENGLISH_HUB_ADRES[\s\S]*ENGLISH_HUB_GEHEIM is te kort/);
  assert.deepEqual((await zonderAdres.vraag('GET', '/gezond')).uit, { goed: false, nogDoen: 2 });
  assert.equal((await zonderAdres.vraag('GET', '/api/ik')).status, 503);
  assert.equal((await zonderAdres.vraag('GET', '/css/huisstijl.css')).status, 200);
  const code = await zonderCode.vraag('GET', '/');
  assert.match(code.uit, /ENGLISH_HUB_STARTCODE/);
  assert.doesNotMatch(code.uit, /ENGLISH_HUB_ADRES/);   // een schuine streep achter het adres mag
  await Promise.all([zonderAdres.stop(), zonderCode.stop()]);
});

test('de eerste keer: school en beheerder maken, en daarna nooit meer', async () => {
  const instellingen = { ENGLISH_HUB_ADRES: ADRES, ENGLISH_HUB_STARTCODE: STARTCODE };
  const s = await startEcht('school', instellingen);
  assert.deepEqual((await s.vraag('GET', '/gezond', null, { host: '10.0.0.4:3000' })).uit, { goed: true });
  const ik = await s.vraag('GET', '/api/ik');
  assert.deepEqual([ik.uit.ik, ik.uit.proef, ik.uit.begin], [null, false, true]);
  assert.equal((await s.vraag('GET', '/api/proef')).status, 404);   // geen testaccounts

  // Zonder goede startcode lukt het niet. Na tien keer moet dit internetadres wachten, en een ander adres niet.
  for (let i = 0; i < 10; i++) assert.equal((await s.vraag('POST', '/api/begin', { ...BEGIN, startcode: `fout ${i}` }, { ip: `198.51.100.${i}, 203.0.113.9` })).status, 401);
  assert.equal((await s.vraag('POST', '/api/begin', BEGIN, { ip: '198.51.100.99, 203.0.113.9' })).status, 429);
  assert.equal((await s.vraag('POST', '/api/begin', { ...BEGIN, wachtwoord: 'te kort' })).status, 400);
  assert.equal((await s.vraag('GET', '/api/ik')).uit.begin, true);

  const gelukt = await s.vraag('POST', '/api/begin', BEGIN);
  assert.deepEqual([gelukt.status, gelukt.uit.rol], [200, 'docent']);
  const koek = gelukt.koppen['set-cookie'].join('\n');
  assert.match(koek, /__Secure-englishhub/); assert.match(koek, /HttpOnly/i); assert.match(koek, /Secure/); assert.match(koek, /SameSite=Lax/i);
  const nu = (await s.vraag('GET', '/api/ik')).uit;
  assert.deepEqual([nu.ik.naam, nu.ik.beheerder, nu.begin], ['Kim Proef', true, false]);
  assert.equal((await s.vraag('POST', '/api/begin', { ...BEGIN, gebruikersnaam: 'ander.proef' })).status, 404);

  // Beveiliging en snelheid
  const les = await s.vraag('GET', '/lessen/overzicht.json', null, { koppen: { 'accept-encoding': 'gzip, br' } });
  assert.equal(les.koppen['content-encoding'], 'gzip');
  assert.match(les.koppen['strict-transport-security'], /max-age/);
  assert.ok(les.blok.length < 20000, `ingepakt: ${les.blok.length}`);
  assert.equal((await s.vraag('GET', '/lessen/overzicht.json', null, { koppen: { 'if-none-match': les.koppen.etag } })).status, 304);
  const gewoon = await s.vraag('GET', '/lessen/overzicht.json');
  assert.equal(gewoon.koppen['content-encoding'], undefined);
  assert.ok(Array.isArray(gewoon.uit));
  const elders = await s.vraag('GET', '/klassen.html', null, { host: 'ander.example' });
  assert.deepEqual([elders.status, elders.koppen.location], [302, `${ADRES}/klassen.html`]);
  assert.equal((await s.vraag('GET', '/server/start.js')).status, 404);
  assert.equal((await s.vraag('POST', '/api/klassen', { naam: '1A' }, { koppen: { origin: 'https://ergens-anders.example' } })).status, 403);

  // Een back-up maken, iets veranderen, en de back-up terugzetten
  await s.vraag('POST', '/api/klassen', { naam: 'Van voor de back-up', schooljaar: '2026-2027' });
  const { kopie } = (await s.vraag('POST', '/api/school/back-up')).uit;
  assert.match(kopie.naam, /^englishhub-\d{4}-\d\d-\d\d\.db$/);
  await s.vraag('POST', '/api/klassen', { naam: 'Van na de back-up', schooljaar: '2026-2027' });
  await s.stop();
  const klassen = async (server) => { for (const [n, w] of s.koekjes) server.koekjes.set(n, w); return (await server.vraag('GET', '/api/klassen')).uit.klassen.map((k) => k.naam).sort(); };
  const terug = await startEcht('school', { ...instellingen, ENGLISH_HUB_HERSTEL: kopie.naam });
  assert.deepEqual(await klassen(terug), ['Van voor de back-up']);
  await terug.vraag('POST', '/api/klassen', { naam: 'Nieuw werk', schooljaar: '2026-2027' });
  await terug.stop();
  // Staat de instelling er nog? Dan mag nieuw werk niet verdwijnen.
  const nogEens = await startEcht('school', { ...instellingen, ENGLISH_HUB_HERSTEL: kopie.naam });
  assert.deepEqual(await klassen(nogEens), ['Nieuw werk', 'Van voor de back-up']);
  assert.ok(fs.readdirSync(path.join(nogEens.data, 'school', 'back-ups')).some((n) => n.startsWith('voor-herstel-')));
  await nogEens.stop();
  const fout = await startEcht('school', { ...instellingen, ENGLISH_HUB_HERSTEL: '../geheim.txt' });
  assert.equal(await fout.klaar, 1);
  assert.match(fout.uitvoer(), /bestaat niet/);
  for (const tekst of [s.uitvoer(), terug.uitvoer()]) assert.doesNotMatch(tekst, /een lang geheim|blauwe fiets|Van voor|kim/i);   // niets persoonlijks in het verslag
});


// ==================== DE PAGINA SCHOOL ====================

test('de pagina School: alleen voor de beheerder, en alleen voor de eigen school', async () => {
  const hub = await startServer();
  const { rij, doe } = require('../database');
  const [eigen, ander] = [await hub.maakSchool('Eigen school'), await hub.maakSchool('Andere school')];
  const baas = await hub.maakMens('baas.proef', 'docent', eigen);
  const collega = await hub.maakMens('collega.proef', 'docent', eigen);
  const vreemd = await hub.maakMens('vreemd.proef', 'docent', ander);
  const noor = await hub.maakMens('noor.proef', 'leerling', eigen);
  const ver = await hub.maakMens('ver.proef', 'leerling', ander);
  doe('UPDATE profielen SET beheerder = 1 WHERE gebruiker_id IN (?, ?)', baas.id, vreemd.id);

  const WEGEN = [['GET', '/api/school'], ['PUT', '/api/school'], ['POST', '/api/school/opruimen'], ['POST', '/api/school/back-up'], ['POST', '/api/school/docenten'], ['POST', '/api/school/zoeken'], ...['code', 'docent', 'beheerder', 'stop', 'inzage'].map((x) => ['POST', `/api/school/accounts/${noor.id}/${x}`]), ['PUT', `/api/school/accounts/${noor.id}`], ['DELETE', `/api/school/accounts/${noor.id}`]];
  for (const [m, pad] of WEGEN) {
    assert.equal((await collega.vraag(m, pad)).status, 404, `docent: ${m} ${pad}`);
    assert.equal((await noor.vraag(m, pad)).status, 404, `leerling: ${m} ${pad}`);
    assert.equal((await hub.maakBrowser().vraag(m, pad)).status, 401, `gast: ${m} ${pad}`);
  }
  for (const [m, pad] of WEGEN.slice(6)) assert.equal((await vreemd.vraag(m, pad, { naam: 'X', aan: true })).status, 404, `andere school: ${m} ${pad}`);
  doe('UPDATE profielen SET beheerder = 1 WHERE gebruiker_id = ?', noor.id);
  assert.equal((await noor.vraag('GET', '/api/school')).status, 404);   // een leerling is nooit beheerder
  doe('UPDATE profielen SET beheerder = 0 WHERE gebruiker_id = ?', noor.id);

  // Zoeken geeft alleen de eigen school, en nooit een lijst met iedereen
  assert.deepEqual((await baas.doe('POST', '/api/school/zoeken', { woord: 'proef' })).accounts.map((a) => a.gebruikersnaam).sort(), ['baas.proef', 'collega.proef', 'noor.proef']);
  for (const woord of ['', 'n', '%%', '__']) assert.deepEqual((await baas.doe('POST', '/api/school/zoeken', { woord })).accounts, [], woord);

  // Een docent erbij: met een code, en met een langer wachtwoord dan een leerling
  const nieuw = await baas.doe('POST', '/api/school/docenten', { naam: 'Sam Nieuw' });
  const sam = hub.maakBrowser();
  assert.equal((await sam.vraag('POST', '/api/activeren', { gebruikersnaam: nieuw.gebruikersnaam, code: nieuw.code, wachtwoord: 'kort geh' })).status, 400);
  assert.equal((await sam.doe('POST', '/api/activeren', { gebruikersnaam: nieuw.gebruikersnaam, code: nieuw.code, wachtwoord: 'een lang geheim 6' })).rol, 'docent');
  assert.equal((await baas.vraag('POST', '/api/school/docenten', { naam: 'Dubbel', gebruikersnaam: 'NOOR.proef' })).status, 409);

  // Een collega stopt: een ander neemt de klas over, en het account gaat dicht
  const { id: klas } = await sam.doe('POST', '/api/klassen', { naam: '2K', schooljaar: '2026-2027' });
  assert.equal((await baas.vraag('POST', `/api/school/accounts/${baas.id}/stop`)).status, 400);   // niet jezelf
  assert.equal((await baas.vraag('POST', `/api/school/accounts/${nieuw.id}/stop`, { naar: vreemd.id })).status, 404);
  assert.equal((await baas.vraag('POST', `/api/school/accounts/${nieuw.id}/stop`, { naar: noor.id })).status, 400);
  assert.equal((await baas.doe('POST', `/api/school/accounts/${nieuw.id}/stop`, { naar: collega.id })).klassen, 1);
  assert.equal((await sam.doe('GET', '/api/ik')).ik, null);
  assert.equal((await hub.maakBrowser().vraag('POST', '/api/inloggen', { gebruikersnaam: nieuw.gebruikersnaam, wachtwoord: 'een lang geheim 6' })).status, 401);
  assert.equal((await collega.vraag('GET', `/api/klassen/${klas}`)).status, 200);
  assert.equal((await baas.vraag('POST', `/api/school/accounts/${nieuw.id}/code`)).status, 400);

  // Beheerder maken, leerling docent maken
  assert.equal((await baas.doe('POST', `/api/school/accounts/${collega.id}/beheerder`, { aan: true })).beheerder, true);
  assert.equal((await collega.vraag('GET', '/api/school')).status, 200);
  assert.equal((await baas.vraag('POST', `/api/school/accounts/${noor.id}/beheerder`, { aan: true })).status, 400);
  assert.equal((await baas.doe('PUT', `/api/school/accounts/${noor.id}`, { naam: 'Noor Anders' })).naam, 'Noor Anders');

  // Inzage, opruimen en verwijderen
  const { pogingId } = await noor.doe('POST', '/api/oefenen', { module: 'grammar', les: 'a2/will', oefening: 0, slides: [0] });
  await noor.doe('PUT', `/api/werk/${pogingId}`, { revisie: 0, opslagId: 'een-lang-nummer-1', werk: { antwoorden: { 1: 0 }, stap: 2 } });
  const inzage = await baas.doe('POST', `/api/school/accounts/${noor.id}/inzage`);
  assert.equal(inzage.werk.length, 1);
  assert.doesNotMatch(JSON.stringify(inzage), /password|afdruk/);
  await baas.doe('PUT', '/api/school', { naam: 'Eigen school', maanden: 6 });
  assert.equal((await baas.vraag('PUT', '/api/school', { naam: 'Eigen school', maanden: 0 })).status, 400);
  assert.equal((await baas.doe('GET', '/api/school')).oud, 0);
  doe('UPDATE pogingen SET opgeslagen_op = 1, gemaakt = 1');
  assert.equal((await baas.doe('GET', '/api/school')).oud, 1);
  assert.equal((await vreemd.doe('POST', '/api/school/opruimen')).aantal, 0);
  assert.equal((await baas.doe('POST', '/api/school/opruimen')).aantal, 1);
  assert.equal((await baas.doe('DELETE', `/api/school/accounts/${noor.id}`)).naam, 'Noor Anders');
  assert.equal(rij('SELECT 1 FROM user WHERE id = ?', noor.id), undefined);
  assert.equal((await baas.vraag('DELETE', `/api/school/accounts/${ver.id}`)).status, 404);
  assert.equal((await noor.doe('GET', '/api/ik')).ik, null);

  // Elk uur: verlopen sessies en oude internetadressen gaan weg, de rest blijft
  doe("INSERT INTO tempo (sleutel, aantal, tot) VALUES ('oud', 1, 1), ('nieuw', 1, ?)", Date.now() + 60000);
  doe("UPDATE session SET expiresAt = '2020-01-01T00:00:00.000Z' WHERE userId = ?", collega.id);
  require('../kopie').ruimTijdelijk();
  assert.deepEqual([rij("SELECT COUNT(*) AS n FROM tempo WHERE sleutel IN ('oud', 'nieuw')").n, rij('SELECT COUNT(*) AS n FROM session WHERE userId = ?', collega.id).n], [1, 0]);
  assert.equal((await baas.vraag('GET', '/api/school')).status, 200);
  await hub.sluit();
});
