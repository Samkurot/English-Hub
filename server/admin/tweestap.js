'use strict';

// Beheer: inloggen in twee stappen. Eerst je wachtwoord, daarna een code uit een app op je telefoon.
//
// Het rekenwerk doet de inlogbibliotheek (Better Auth, onderdeel "two-factor"). Die bewaart het geheim versleuteld.
// Werkt je telefoon niet? Dan gebruik je één van de herstelcodes die je bij het instellen hebt gekregen.

const instellingen = require('../instellingen');
const { rij, doe, samen } = require('../database');
const { nieuwId, nu, stempel, maakCode, leesCode } = require('../hulp');
const { magNog, telFout, vergeetFouten } = require('../toegang');
const { auth, vraagAuth, kloptWachtwoord } = require('../inloggen');
const { haalPakket } = require('../pakketten');
const { weiger, mis } = require('./basis');
const crypto = require('node:crypto');

const isAan = (id) => rij('SELECT twoFactorEnabled AS aan FROM user WHERE id = ?', id)?.aan === 1;
const heeftWachtwoord = (id) => Boolean(rij("SELECT 1 FROM account WHERE userId = ? AND providerId = 'credential'", id));
const zesCijfers = (code) => String(code ?? '').replace(/\D/g, '').slice(0, 6);
const foutCode = () => weiger(400, 'code', 'Deze code klopt niet. Kijk in je app: een code werkt 30 seconden.');

// Onthoudt dat deze sessie de tweede stap heeft gedaan
const onthoud = (ik, sessieId) => doe('INSERT INTO beheersessies (sessie_id, gebruiker_id, bevestigd_op) VALUES (?, ?, ?) ON CONFLICT (sessie_id) DO UPDATE SET bevestigd_op = excluded.bevestigd_op', sessieId, ik.id, nu());

// Telt foute pogingen mee. Na acht fouten moet je een kwartier wachten.
async function metGrens(sleutel, werk) {
  magNog(sleutel, 8);
  try { const uit = await werk(); vergeetFouten(sleutel); return uit; } catch (fout) { if (fout.code === 'code' || fout.code === 'wachtwoord') telFout(sleutel); throw fout; }
}

// Stap 1 van het instellen: een geheim maken. Dat komt als QR-code op het scherm.
async function begin(ik, koppen, wachtwoord) {
  if (isAan(ik.id)) throw mis('Tweestapsverificatie staat al aan bij dit account.');
  if (!heeftWachtwoord(ik.id)) throw mis('Dit account heeft nog geen eigen wachtwoord. Stel dat eerst in met een activatiecode.');
  return metGrens(`tweestap:${ik.id}`, async () => {
    const antwoord = await vraagAuth('/two-factor/enable', koppen, { password: String(wachtwoord ?? '') });
    if (!antwoord.ok) throw weiger(400, 'wachtwoord', 'Dit wachtwoord klopt niet.');
    const { totpURI, backupCodes } = await antwoord.json();
    return { adres: totpURI.replace(/^otpauth:\/\/totp\/[^?]*/, `otpauth://totp/${encodeURIComponent(`English Hub:${ik.gebruikersnaam}`)}`), geheim: new URL(totpURI).searchParams.get('secret'), herstelcodes: backupCodes };
  });
}

// Stap 2, en daarna elke keer als je het beheer opent: de code van dit moment
async function bevestig(ik, koppen, { code, herstelcode }) {
  return metGrens(`tweestap:${ik.id}`, async () => {
    const antwoord = herstelcode ? await vraagAuth('/two-factor/verify-backup-code', koppen, { code: String(herstelcode).trim() }) : await vraagAuth('/two-factor/verify-totp', koppen, { code: zesCijfers(code) });
    if (!antwoord.ok) throw foutCode();
    // De bibliotheek maakt soms een nieuwe sessie. Daarom zoeken we op welke sessie er nu bij de cookie hoort.
    const cookies = antwoord.headers.getSetCookie();
    const nieuw = new Headers(koppen);
    if (cookies.length) nieuw.set('cookie', [...new Map([...String(koppen.get('cookie') ?? '').split('; '), ...cookies.map((c) => c.split(';')[0])].filter(Boolean).map((c) => [c.split('=')[0], c])).values()].join('; '));
    const stand = await auth.api.getSession({ headers: nieuw });
    if (!stand) throw weiger(401, 'niet-ingelogd', 'Log opnieuw in.');
    onthoud(ik, stand.session.id);
    return { cookies };
  });
}

// Bij een ingrijpende handeling vragen we opnieuw wie je bent
async function bewijs(ik, koppen, { code, wachtwoord }) {
  if (isAan(ik.id)) return void await bevestig(ik, koppen, { code });
  await metGrens(`tweestap:${ik.id}`, async () => {
    if (!await kloptWachtwoord(ik.id, wachtwoord)) throw weiger(400, 'wachtwoord', 'Dit wachtwoord klopt niet.');
  });
}

// ---------- De eerste eigenaar ----------
// Dit kan maar één keer. Iemand die bij de computer van de server kan, maakt een code voor één bestaand account.
// Daarna moet diezelfde persoon ook inloggen met dat account, en tweestapsverificatie aanzetten.

const afdruk = (gebruikerId, code) => stempel('eigenaar', `${gebruikerId}:${leesCode(code)}`);
// In de testomgeving telt de verzonnen eigenaar niet mee. Zo kun je daar oefenen om je eigen account eigenaar te maken.
const isEigenaar = () => Boolean(rij(`SELECT 1 FROM medewerkers m JOIN user u ON u.id = m.gebruiker_id WHERE m.eigenaar = 1 AND m.actief = 1${instellingen.proef ? " AND COALESCE(u.username, '') <> 'eigenaar.proef'" : ''}`));
function maakEigenaarcode(gebruikerId, vast = null) {
  if (isEigenaar()) throw mis('Er is al een eigenaar. Die kan het eigendom overdragen in het beheer.');
  const code = vast ?? maakCode(crypto.randomBytes(12), 12), verloopt = nu() + 30 * 60 * 1000;
  doe('INSERT INTO eigenaarcodes (gebruiker_id, afdruk, verloopt) VALUES (?, ?, ?) ON CONFLICT (gebruiker_id) DO UPDATE SET afdruk = excluded.afdruk, verloopt = excluded.verloopt', gebruikerId, afdruk(gebruikerId, code), verloopt);
  return { code: vast ?? `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`, verloopt };
}
const magWorden = (ik) => Boolean(ik && !isEigenaar() && rij('SELECT 1 FROM eigenaarcodes WHERE gebruiker_id = ? AND verloopt > ?', ik.id, nu()));
function wordEigenaar(ik, code) {
  const sleutel = `eigenaar:${ik.id}`;
  magNog(sleutel, 5);
  const open = rij('SELECT * FROM eigenaarcodes WHERE gebruiker_id = ? AND verloopt > ?', ik.id, nu());
  if (isEigenaar() || !open || !crypto.timingSafeEqual(open.afdruk, afdruk(ik.id, code))) { telFout(sleutel); throw weiger(400, 'code', 'Deze code klopt niet, of hij is verlopen. Maak op de server een nieuwe code.'); }
  if (!isAan(ik.id)) throw mis('Zet eerst tweestapsverificatie aan.');
  samen(() => {
    doe('DELETE FROM eigenaarcodes');
    doe("INSERT INTO medewerkers (gebruiker_id, functie, eigenaar, gemaakt) VALUES (?, 'eigenaar', 1, ?) ON CONFLICT (gebruiker_id) DO UPDATE SET functie = 'eigenaar', eigenaar = 1, actief = 1, revisie = revisie + 1", ik.id, nu());
    require('./logboek').leg(ik, { handeling: 'eigenaar geworden met een code van de server', soort: 'medewerker', id: ik.id });
  });
}

// ---------- Alleen voor de testomgeving ----------
// De verzonnen beheerders hebben geen telefoon. Daarom toont de inlogpagina hun code van dit moment.

const { symmetricEncrypt, symmetricDecrypt } = haalPakket('better-auth/crypto');
async function zetProef(gebruikerId) {
  if (!instellingen.proef) throw new Error('Dit kan alleen in de testomgeving');
  const { secretConfig } = await auth.$context;
  const geheim = maakCode(crypto.randomBytes(32), 32);
  doe('INSERT INTO twoFactor (id, secret, backupCodes, userId, verified, failedVerificationCount) VALUES (?, ?, ?, ?, 1, 0)', nieuwId(), await symmetricEncrypt({ key: secretConfig, data: geheim }), await symmetricEncrypt({ key: secretConfig, data: '[]' }), gebruikerId);
  doe('UPDATE user SET twoFactorEnabled = 1 WHERE id = ?', gebruikerId);
}
async function proefcode(gebruikerId) {
  const rijtje = instellingen.proef && rij('SELECT secret FROM twoFactor WHERE userId = ?', gebruikerId);
  if (!rijtje) return null;
  const { secretConfig } = await auth.$context;
  return (await auth.api.generateTOTP({ body: { secret: await symmetricDecrypt({ key: secretConfig, data: rijtje.secret }) } })).code;
}

module.exports = { isAan, begin, bevestig, bewijs, onthoud, isEigenaar, maakEigenaarcode, magWorden, wordEigenaar, zetProef, proefcode };
