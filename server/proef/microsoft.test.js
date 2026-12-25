'use strict';

// Test: "Sign in with Microsoft" en het beheerprogramma.
// We praten niet met de echte Microsoft. Deze test maakt een eigen, kleine inlogserver die zich net zo gedraagt.
// Zo weten we dat onze kant klopt. Of de school alles goed heeft ingesteld, moet je daarna nog met een echt schoolaccount proberen.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');

const TENANT = '11111111-2222-4333-8444-555555555555', ANDERE = '99999999-2222-4333-8444-555555555555';
const poort = crypto.randomInt(45001, 60000);
const nep = `http://127.0.0.1:${poort}`;
Object.assign(process.env, { MS_CLIENT_ID: 'proef-app', MS_CLIENT_SECRET: 'proef-geheim', MS_TENANT_ID: TENANT, MS_AUTHORITY: nep });
const { startServer } = require('./omgeving');

const sleutels = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const codes = new Map();
function maakBewijs(profiel, nonce) {
  const nu = Math.floor(Date.now() / 1000);
  const deel = `${b64({ alg: 'RS256', typ: 'JWT', kid: 'proef' })}.${b64({ aud: 'proef-app', iss: `${nep}/${profiel.tid}/v2.0`, iat: nu, nbf: nu, exp: nu + 600, sub: `sub-${profiel.oid}`, ver: '2.0', ...(nonce && { nonce }), ...profiel })}`;
  return `${deel}.${crypto.sign('RSA-SHA256', Buffer.from(deel), sleutels.privateKey).toString('base64url')}`;
}
const inlogserver = http.createServer((vraag, antwoord) => {
  let tekst = '';
  vraag.on('data', (d) => { tekst += d; }).on('end', () => {
    antwoord.setHeader('content-type', 'application/json');
    if (vraag.url.endsWith('/discovery/v2.0/keys')) return antwoord.end(JSON.stringify({ keys: [{ ...sleutels.publicKey.export({ format: 'jwk' }), kid: 'proef', alg: 'RS256', use: 'sig' }] }));
    const velden = new URLSearchParams(tekst), wat = codes.get(velden.get('code'));
    const goed = wat && crypto.createHash('sha256').update(velden.get('code_verifier') ?? '').digest('base64url') === wat.uitdaging;
    if (!goed) return antwoord.writeHead(400).end('{"error":"invalid_grant"}');
    codes.delete(velden.get('code'));
    antwoord.end(JSON.stringify({ token_type: 'Bearer', expires_in: 3600, access_token: 'geheime-sleutel-van-microsoft', id_token: maakBewijs(wat.profiel, wat.nonce) }));
  });
});

let hub, school;
const persoon = (nummer, naam, tid = TENANT) => ({ tid, oid: `aaaaaaaa-0000-4000-8000-00000000000${nummer}`, name: naam, preferred_username: `leerling${nummer}@school.example`, email: `leerling${nummer}@school.example` });

// Doet wat een browser doet: naar Microsoft, daar inloggen, en weer terug
async function viaMicrosoft(browser, profiel, pad = '/api/microsoft', body = {}) {
  const { url } = await browser.doe('POST', pad, body);
  const naar = new URL(url), vraag = naar.searchParams;
  assert.equal(naar.origin + naar.pathname, `${nep}/${TENANT}/oauth2/v2.0/authorize`);
  assert.deepEqual(vraag.get('scope').split(' ').sort(), ['openid', 'profile']);   // we vragen niet om mail of bestanden
  const code = crypto.randomUUID();
  codes.set(code, { profiel, uitdaging: vraag.get('code_challenge'), nonce: vraag.get('nonce') });
  return browser.vraag('GET', `/api/auth/callback/microsoft?${new URLSearchParams({ code, state: vraag.get('state') })}`);
}

test.before(async () => {
  await new Promise((klaar) => inlogserver.listen(poort, '127.0.0.1', klaar));
  hub = await startServer();
  school = await hub.maakSchool('Testschool');
  await require('../beheer').voerUit(['microsoft', TENANT]);
});
test.after(async () => { await hub.sluit(); inlogserver.closeAllConnections(); inlogserver.close(); });

test('eerste keer inloggen maakt vanzelf een leerling, en altijd dezelfde', async () => {
  const { rijen } = require('../database');
  const browser = hub.maakBrowser();
  const terug = await viaMicrosoft(browser, persoon(1, 'Mila Proef'));
  assert.equal(terug.status, 302);
  assert.ok(terug.koppen.get('location').endsWith('/inloggen.html#klaar'), terug.koppen.get('location'));
  const { ik } = await browser.doe('GET', '/api/ik');
  assert.deepEqual([ik.naam, ik.rol, ik.school, 'schoolId' in ik], ['Mila Proef', 'leerling', 'Testschool', false]);
  // Op een ander apparaat: hetzelfde account
  const thuis = hub.maakBrowser();
  await viaMicrosoft(thuis, persoon(1, 'Mila Anders'));
  assert.equal((await thuis.doe('GET', '/api/ik')).ik.id, ik.id);
  // We bewaren geen e-mailadres van school en geen sleutels van Microsoft
  const alles = JSON.stringify([rijen('SELECT * FROM user'), rijen('SELECT * FROM account'), rijen('SELECT * FROM session'), rijen('SELECT * FROM verification')]);
  for (const geheim of ['school.example', 'geheime-sleutel', 'eyJ']) assert.ok(!alles.includes(geheim), geheim);
});

test('een andere school of een vals bewijs komt niet binnen', async () => {
  const browser = hub.maakBrowser();
  const terug = await viaMicrosoft(browser, persoon(2, 'Vreemd', ANDERE));
  assert.equal(terug.koppen.get('location'), '/inloggen.html?error=microsoft');
  assert.equal((await browser.doe('GET', '/api/ik')).ik, null);
  assert.equal(require('../database').rij('SELECT COUNT(*) AS n FROM user').n, 1);
  // Zelf een antwoord van Microsoft verzinnen werkt ook niet
  const vals = await browser.vraag('GET', '/api/auth/callback/microsoft?code=x&state=verzonnen');
  assert.ok(vals.status >= 300);
  assert.equal((await browser.doe('GET', '/api/ik')).ik, null);
});

test('overstappen naar Microsoft: hetzelfde account en hetzelfde werk', async () => {
  const noor = await hub.maakMens('noor', 'leerling', school);
  const { pogingId } = await noor.doe('POST', '/api/oefenen', { module: 'grammar', les: 'a2/will', oefening: 0, slides: [0] });
  await noor.doe('PUT', `/api/werk/${pogingId}`, { revisie: 0, opslagId: crypto.randomUUID(), werk: { antwoorden: { 1: 0 }, stap: 2 } });
  // Koppelen kan alleen als je al bent ingelogd
  assert.equal((await hub.maakBrowser().vraag('POST', '/api/microsoft/koppelen')).status, 401);
  const terug = await viaMicrosoft(noor, persoon(3, 'Noor Proef'), '/api/microsoft/koppelen');
  assert.ok(terug.koppen.get('location').endsWith('/inloggen.html#gekoppeld'), terug.koppen.get('location'));
  const thuis = hub.maakBrowser();
  await viaMicrosoft(thuis, persoon(3, 'Noor Proef'));
  assert.equal((await thuis.doe('GET', '/api/ik')).ik.id, noor.id);
  assert.deepEqual((await thuis.doe('GET', `/api/werk/${pogingId}`)).werk.antwoorden, { 1: 0 });
  // Het Microsoft-account van een ander kun je niet inpikken
  const sem = await hub.maakMens('sem', 'leerling', school);
  await viaMicrosoft(sem, persoon(3, 'Noor Proef'), '/api/microsoft/koppelen');
  const weer = hub.maakBrowser();
  await viaMicrosoft(weer, persoon(3, 'Noor Proef'));
  assert.equal((await weer.doe('GET', '/api/ik')).ik.id, noor.id);
});

test('beheer: docent maken, rechten intrekken, bewaren en verwijderen', async () => {
  const { voerUit } = require('../beheer');
  const { rij, doe } = require('../database');
  const echteLog = console.log;
  const lees = async (...woorden) => { const regels = []; console.log = (r) => regels.push(String(r)); try { await voerUit(woorden); } finally { console.log = echteLog; } return regels.join('\n'); };

  assert.match(await lees(), /activatiecode/);
  assert.match(await lees('docent', 'jan.proef', 'Jan Proef'), /Activatiecode: [A-Z2-9]{5}-[A-Z2-9]{5}/);
  const code = (await lees('code', 'jan.proef')).match(/Activatiecode: (\S+)/)[1];
  const jan = hub.maakBrowser();
  assert.equal((await jan.doe('POST', '/api/activeren', { gebruikersnaam: 'jan.proef', code, wachtwoord: 'mijn eigen geheim 4' })).rol, 'docent');
  await jan.doe('POST', '/api/klassen', { naam: '1A', schooljaar: '2026-2027' });
  await lees('trek-in', 'jan.proef');
  assert.equal((await jan.doe('GET', '/api/ik')).ik, null);
  await jan.logIn('jan.proef', 'mijn eigen geheim 4');
  assert.equal((await jan.vraag('GET', '/api/klassen')).status, 404);
  await lees('maak-docent', 'jan.proef');
  assert.equal((await jan.doe('GET', '/api/ik')).ik, null);   // nieuwe rechten: eerst opnieuw inloggen
  await jan.logIn('jan.proef', 'mijn eigen geheim 4');
  assert.equal((await jan.vraag('GET', '/api/klassen')).status, 200);

  // Een andere naam verandert niets aan het werk
  await lees('naam', 'noor', 'Noor Nieuw');
  assert.equal(rij("SELECT name FROM user WHERE username = 'noor'").name, 'Noor Nieuw');
  assert.equal(rij("SELECT COUNT(*) AS n FROM pogingen p JOIN user u ON u.id = p.leerling_id WHERE u.username = 'noor'").n, 1);

  // Verwijderen en opruimen gebeurt alleen met --echt
  assert.match(await lees('verwijder', 'noor'), /nog niets verwijderd/);
  assert.equal(rij('SELECT COUNT(*) AS n FROM pogingen').n, 1);
  await lees('bewaartermijn', '12');
  doe('UPDATE pogingen SET opgeslagen_op = ?, gemaakt = ?', Date.now() - 400 * 86400000, Date.now() - 400 * 86400000);
  assert.match(await lees('opruimen'), /1 stuk werk/);
  assert.equal(rij('SELECT COUNT(*) AS n FROM pogingen').n, 1);
  await lees('opruimen', '--echt');
  assert.equal(rij('SELECT COUNT(*) AS n FROM pogingen').n, 0);
  await lees('verwijder', 'noor', '--echt');
  assert.equal(rij("SELECT 1 FROM user WHERE username = 'noor'"), undefined);
  assert.equal(rij("SELECT COUNT(*) AS n FROM account a LEFT JOIN user u ON u.id = a.userId WHERE u.id IS NULL").n, 0);
});
