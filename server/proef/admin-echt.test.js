'use strict';

// Tests voor het Admin Dashboard met een database op schijf: de testomgeving met voorbeelden, de eerste eigenaar,
// een back-up terugzetten en de database terugdraaien. Alles in een tijdelijke map. Jouw eigen gegevens doen niet mee.

require('./omgeving');   // zet eerst de veilige instellingen klaar
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { ADRES, map, startEcht, typ, opruimen } = require('./echt');

test.after(opruimen);
const nummer = () => crypto.randomBytes(16).toString('hex');
const goed = (a) => { assert.equal(a.status, 200, JSON.stringify(a.uit).slice(0, 400)); return a.uit; };
const PROEF = { ENGLISH_HUB_STAND: 'proef' };
async function logIn(s, gebruikersnaam) {
  const { wachtwoord, accounts } = goed(await s.vraag('GET', '/api/proef')), a = accounts.find((x) => x.gebruikersnaam === gebruikersnaam);
  assert.ok(a, `${gebruikersnaam} staat in de lijst`);
  const uit = goed(await s.vraag('POST', '/api/inloggen', { gebruikersnaam, wachtwoord }));
  if (uit.tweede) goed(await s.vraag('POST', '/api/inloggen/code', { code: a.code }));
  return accounts;
}
// De code die een app op je telefoon zou laten zien (RFC 6238)
function telefoon(geheim) {
  const bits = [...geheim.replace(/=+$/, '')].map((t) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(t).toString(2).padStart(5, '0')).join(''), sleutel = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const teller = Buffer.alloc(8); teller.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', sleutel).update(teller).digest(), plek = h[19] & 15;
  return String((h.readUInt32BE(plek) & 0x7fffffff) % 1000000).padStart(6, '0');
}

test('de testomgeving staat klaar met twee scholen, en een back-up terugzetten werkt', async () => {
  let s = await startEcht('voorbeeld', PROEF);
  const accounts = await logIn(s, 'eigenaar.proef');
  assert.equal(accounts.length, 15, s.uitvoer());
  assert.equal(new Set(accounts.map((a) => a.gebruikersnaam)).size, 15);
  const { tegels, lijst } = goed(await s.vraag('GET', '/api/beheer/overzicht')), n = Object.fromEntries(tegels.map((t) => [t.sleutel, t.aantal]));
  assert.deepEqual([n.aanvragen, n.support, n.eind7, n.eind30, n.telaat, n.controle], [1, 2, 0, 1, 1, 1]);
  assert.ok(lijst.acties.length >= 6);
  const scholen = goed(await s.vraag('GET', '/api/beheer/scholen')).rijen;
  assert.deepEqual([scholen.length, scholen.every((x) => x.fictief)], [2, true]);
  // De les van de redacteur klopt helemaal
  const les = goed(await s.vraag('GET', '/api/beheer/bibliotheek')).rijen[0], b = goed(await s.vraag('GET', `/api/beheer/bibliotheek/${les.id}`));
  assert.deepEqual([b.status, b.keur.fout, b.bestanden.length], ['controle', [], 2]);
  // "Controleer toegang" zegt waarom Zoe niet verder kan
  const zoe = goed(await s.vraag('GET', '/api/beheer/gebruikers?zoek=zoe')).rijen[0], uitleg = goed(await s.vraag('GET', `/api/beheer/toegang/${zoe.id}?functie=lezen`));
  assert.equal(uitleg.mag, false);
  assert.match(uitleg.oorzaak.uitleg, /Noord|vestiging/i);

  // Back-up maken, iets veranderen, en de back-up terugzetten in deze testomgeving
  const kopie = goed(await s.vraag('POST', '/api/beheer/taken', { verzoekId: nummer(), soort: 'back-up' }));
  assert.equal(kopie.goed, true, kopie.melding);
  const naam = kopie.melding.match(/englishhub-[\d-]+\.db/)[0];
  goed(await s.vraag('POST', '/api/beheer/besturen', { verzoekId: nummer(), naam: 'Na de back-up' }));
  assert.equal(goed(await s.vraag('POST', '/api/beheer/taken', { verzoekId: nummer(), soort: 'back-up-lezen' })).goed, true);
  assert.equal(goed(await s.vraag('GET', '/api/beheer/systeem')).onderdelen.find((o) => o.naam === 'Back-up').stand, 'goed');
  await s.stop();
  s = await startEcht('voorbeeld', { ...PROEF, ENGLISH_HUB_HERSTEL: naam });
  await logIn(s, 'eigenaar.proef');
  const besturen = goed(await s.vraag('GET', '/api/beheer/besturen')).besturen.map((x) => x.naam);
  assert.ok(!besturen.includes('Na de back-up') && besturen.length === 1);
  // Nog een keer starten maakt geen dubbele voorbeelden
  assert.equal(goed(await s.vraag('GET', '/api/beheer/scholen')).totaal, 2);
  await s.stop();
});

test('de eerste eigenaar: alleen met een code van de server, een wachtwoord en een tweede stap', async () => {
  const instellingen = { ENGLISH_HUB_ADRES: ADRES, ENGLISH_HUB_STARTCODE: 'blauwe fiets in Zwolle' }, wachtwoord = 'een lang geheim 5';
  const s = await startEcht('echt', instellingen);
  goed(await s.vraag('POST', '/api/begin', { startcode: 'blauwe fiets in Zwolle', school: 'Proefschool', naam: 'Kim Proef', gebruikersnaam: 'kim.proef', wachtwoord }));
  goed(await s.vraag('POST', '/api/klassen', { naam: '3K', schooljaar: '2026-2027' }));
  const post = (pad, body = {}) => s.vraag('POST', `/api/beheer/${pad}`, { verzoekId: nummer(), ...body }), stap = async () => goed(await s.vraag('GET', '/api/beheer/begin')).stap;
  // Kim is schoolbeheerder van de eigen school. Daarmee is Kim nog geen eigenaar van het platform.
  assert.equal(await stap(), 'klaar');
  assert.equal((await s.vraag('GET', '/api/beheer/prijzen')).status, 404);
  assert.equal((await post('eigenaar', { code: 'AAAA-AAAA-AAAA' })).status >= 400, true);
  assert.equal((await post('tweestap/begin', { wachtwoord: 'fout wachtwoord' })).status, 400);

  // Op de server: een eenmalige code
  assert.equal((await typ('echt', ['eigenaar', 'bestaat.niet'], instellingen)).gelukt, false);
  const uit = await typ('echt', ['eigenaar', 'kim.proef'], instellingen), code = uit.tekst.match(/[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/)[0];
  assert.ok(uit.gelukt, uit.tekst);
  assert.equal(await stap(), 'instellen');
  const { adres, geheim, herstelcodes } = goed(await post('tweestap/begin', { wachtwoord }));
  assert.match(adres, /^otpauth:\/\/totp\//);
  assert.ok(herstelcodes.length >= 8);
  assert.equal((await post('eigenaar', { code })).status, 403);   // eerst de tweede stap
  goed(await post('tweestap/bevestig', { code: telefoon(geheim) }));
  assert.equal(await stap(), 'eigenaar');
  assert.equal((await post('eigenaar', { code: 'AAAA-AAAA-AAAA' })).status, 400);
  goed(await post('eigenaar', { code }));
  assert.equal(await stap(), 'klaar');
  assert.equal(goed(await s.vraag('GET', '/api/beheer/start')).ik.eigenaar, true);
  assert.equal(goed(await s.vraag('GET', '/api/beheer/start')).proef, false);
  assert.equal((await post('eigenaar', { code })).status, 400);   // de code werkt maar één keer
  assert.match((await typ('echt', ['eigenaar', 'kim.proef'], instellingen)).tekst, /Er is al een eigenaar/);
  // Handelingen voor het testen bestaan hier niet, en er staan geen testaccounts
  assert.equal((await post('handeling/proef-vullen/kijk', { gegevens: {} })).status, 404);
  assert.equal((await s.vraag('GET', '/api/proef')).status, 404);

  // Uitloggen en weer inloggen: nu vraagt de server de code. Een herstelcode werkt één keer.
  await s.vraag('POST', '/api/uitloggen');
  assert.equal(goed(await s.vraag('POST', '/api/inloggen', { gebruikersnaam: 'kim.proef', wachtwoord })).tweede, true);
  assert.equal((await s.vraag('GET', '/api/beheer/begin')).uit.stap, 'inloggen');
  goed(await s.vraag('POST', '/api/inloggen/code', { herstelcode: herstelcodes[0] }));
  assert.equal(await stap(), 'klaar');
  assert.equal(goed(await s.vraag('GET', '/api/klassen')).klassen.length, 1);   // de eigen docentenomgeving werkt gewoon

  // Telefoon kwijt: op de server zet je de tweede stap uit. Daarna moet je hem eerst weer instellen.
  assert.match((await typ('echt', ['tweestap-uit', 'kim.proef'], instellingen)).tekst, /staat uit/);
  assert.equal(await stap(), 'inloggen');
  goed(await s.vraag('POST', '/api/inloggen', { gebruikersnaam: 'kim.proef', wachtwoord }));
  assert.equal(await stap(), 'instellen');
  assert.equal((await s.vraag('GET', '/api/beheer/scholen')).status, 403);
  await s.stop();

  // Terugdraaien: eerst alleen kijken, dan echt. Scholen, klassen en accounts blijven staan.
  const lees = (sql) => { const db = new DatabaseSync(path.join(map, 'echt', 'school', 'englishhub.db'), { readOnly: true }); try { return db.prepare(sql).get(); } finally { db.close(); } };
  assert.equal(lees('PRAGMA user_version').user_version, 10);
  assert.match((await typ('echt', ['terugdraaien', '2'], instellingen)).tekst, /nog niets veranderd/);
  assert.equal(lees('PRAGMA user_version').user_version, 10);
  const terug = await typ('echt', ['terugdraaien', '2', '--echt'], instellingen);
  assert.ok(terug.gelukt && /back-up gemaakt/.test(terug.tekst), terug.tekst);
  assert.equal(lees('PRAGMA user_version').user_version, 2);
  assert.equal(lees("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('contracten', 'medewerkers', 'beheerlogboek', 'toegangsregels')").n, 0);
  assert.deepEqual([lees('SELECT COUNT(*) AS n FROM scholen').n, lees('SELECT COUNT(*) AS n FROM klassen').n, lees('SELECT COUNT(*) AS n FROM user').n], [1, 1, 1]);
  // En weer vooruit: de docent logt in en ziet de klas
  const s2 = await startEcht('echt', instellingen);
  goed(await s2.vraag('POST', '/api/inloggen', { gebruikersnaam: 'kim.proef', wachtwoord }));
  assert.equal(goed(await s2.vraag('GET', '/api/klassen')).klassen[0].naam, '3K');
  assert.equal(goed(await s2.vraag('GET', '/api/ik')).ik.beheerder, true);
  await s2.stop();
});
