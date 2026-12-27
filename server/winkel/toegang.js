'use strict';

// Docentenbibliotheek: wie mag wat downloaden? Zonder account en zonder wachtwoord.
//
//   apparaat   Na een bestelling krijgt de browser een cookie met een willekeurige code. In de database staat alleen een
//              afdruk van die code. Een apparaat hoort bij de bestelling die daar is gedaan, en bij niets anders.
//   koper      Pas als iemand een link uit zijn eigen mail opent, hoort het apparaat bij de koper. Dan zijn alle aankopen te zien
//              en kan het abonnement worden beheerd.
//
// Het recht zelf staat nergens als "ja" of "nee". We rekenen het bij elke download opnieuw uit, met de bevestigde betalingen.

const crypto = require('node:crypto');
const { rij, rijen, doe, samen } = require('../database');
const instellingen = require('../instellingen');
const { weiger, mis, EMAIL } = require('../admin/basis');
const { winkel, tijd } = require('./instel');

const DAG = 24 * 60 * 60 * 1000, PROEF = instellingen.proef ? 1 : 0;
const COOKIE = instellingen.adres.startsWith('https://') ? '__Host-eh_apparaat' : 'eh_apparaat';
const LANG = 180 * DAG, KORT = DAG / 2, LINK_GELDIG = 30 * 60 * 1000;
const afdruk = (geheim) => crypto.createHash('sha256').update(String(geheim)).digest('hex');
const nieuwGeheim = () => crypto.randomBytes(32).toString('base64url');

// ---------- Het apparaat ----------

const maakCookie = (waarde, seconden) => `${COOKIE}=${waarde}; Path=/; HttpOnly; SameSite=Lax${COOKIE.startsWith('__Host-') ? '; Secure' : ''}${seconden === null ? '' : `; Max-Age=${seconden}`}`;
const leesCookie = (koppen) => String(koppen?.get?.('cookie') ?? koppen?.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '';
function apparaatVan(koppen) {
  const geheim = leesCookie(koppen);
  return /^[\w-]{43}$/.test(geheim) ? rij('SELECT * FROM winkel_apparaten WHERE merk = ? AND verloopt > ?', afdruk(geheim), tijd()) : null;
}
// Geeft het apparaat van deze browser, of maakt een nieuw. "cookie" is dan wat de browser moet bewaren.
function maakApparaat(koppen) {
  const er = apparaatVan(koppen);
  if (er) return { apparaat: er, cookie: null };
  const geheim = nieuwGeheim(), merk = afdruk(geheim);
  doe('INSERT INTO winkel_apparaten (merk, gemaakt, verloopt) VALUES (?, ?, ?)', merk, tijd(), tijd() + LANG);
  return { apparaat: rij('SELECT * FROM winkel_apparaten WHERE merk = ?', merk), cookie: maakCookie(geheim, LANG / 1000) };
}
const koppelBestelling = (apparaat, bestellingId) => doe('INSERT OR IGNORE INTO winkel_apparaat_bestellingen (apparaat, bestelling_id) VALUES (?, ?)', apparaat.merk, bestellingId);
// "Toegang op dit apparaat beëindigen". Het abonnement en de aankopen blijven gewoon bestaan.
function vergeet(koppen) { const er = apparaatVan(koppen); if (er) doe('DELETE FROM winkel_apparaten WHERE merk = ?', er.merk); return maakCookie('', 0); }


// ==================== WAT IS ER BETAALD? ====================

// Een betaling telt als de betaaldienst hem heeft bevestigd, en het geld niet helemaal terug is
const GELDT = "p.status = 'betaald' AND p.teruggeboekt = 0 AND p.terugbetaald < p.bedrag";
const losGeldig = (bestellingId) => Boolean(rij(`SELECT 1 FROM winkel_betalingen p JOIN winkel_bestellingen b ON b.id = p.bestelling_id AND b.betaal_ref = p.ref WHERE b.id = ? AND b.soort = 'los' AND b.status = 'betaald' AND b.proef = ${PROEF} AND ${GELDT}`, bestellingId));

// Tot wanneer loopt een abonnement? Elke betaalde maand is een eigen periode.
function abonnementStand(a, moment = tijd()) {
  const maanden = rijen('SELECT p.* FROM winkel_betalingen p WHERE p.abonnement_id = ? ORDER BY p.van', a.id), geldig = maanden.filter((p) => p.status === 'betaald' && !p.teruggeboekt && p.terugbetaald < p.bedrag);
  const nu = geldig.find((p) => p.van <= moment && moment < p.tot), tot = geldig.length ? Math.max(...geldig.map((p) => p.tot)) : null, laatste = maanden.at(-1);
  // Een afschrijving duurt soms een paar dagen. Zolang de bank bezig is, blijft een lopend abonnement even open. Is de betaling mislukt, dan niet.
  const uitstel = !nu && tot !== null && moment >= tot && a.status === 'loopt' && laatste.status !== 'mislukt' && !laatste.teruggeboekt && laatste.terugbetaald < laatste.bedrag && moment < tot + winkel().uitstelDagen * DAG;
  return { actief: a.status !== 'gestopt' && Boolean(nu || uitstel), uitstel, tot, volgende: a.status === 'loopt' ? tot : null, mislukt: a.status === 'loopt' && laatste?.status === 'mislukt' && laatste.van >= (tot ?? 0) };
}

const inPakket = (versieId) => { const C = require('./catalogus'), item = C.versie(versieId); return item ? C.bevat(item) : []; };
const NIETS = { apparaat: null, koper: null, los: new Map(), abonnement: null, bestellingen: [] };
function rechtenVan(koppen) {
  const apparaat = apparaatVan(koppen);
  if (!apparaat) return { ...NIETS, los: new Map() };
  const bestellingen = rijen('SELECT * FROM winkel_bestellingen b WHERE (b.koper_id = ? OR b.id IN (SELECT bestelling_id FROM winkel_apparaat_bestellingen WHERE apparaat = ?)) AND b.proef = ? ORDER BY b.gemaakt DESC', apparaat.koper_id, apparaat.merk, PROEF);
  const los = new Map();
  // Bij een koop staat vast welke bestanden erbij horen. Een oude bestelling zonder die lijst houdt alle bestanden.
  const inhoudVan = (id) => { const r = rij('SELECT bestanden FROM winkel_bestelinhoud WHERE bestelling_id = ?', id); return r ? JSON.parse(r.bestanden) : null; };
  for (const b of bestellingen) if (b.soort === 'los' && losGeldig(b.id)) los.set(b.versie_id, { ...b, inhoud: inhoudVan(b.id) });
  // Wie een lespakket kocht, heeft ook recht op de losse lessen die erin zitten. Precies op de versies van toen.
  for (const b of [...los.values()]) for (const les of inPakket(b.versie_id)) if (!los.has(les.versie)) los.set(les.versie, { ...b, versie_id: les.versie, les_id: les.id, via: b.versie_id });
  const lopend = bestellingen.filter((b) => b.soort === 'maand').map((b) => rij('SELECT * FROM winkel_abonnementen WHERE bestelling_id = ?', b.id)).filter(Boolean).map((a) => ({ ...a, stand: abonnementStand(a) }));
  return { apparaat, koper: apparaat.koper_id ? rij('SELECT * FROM winkel_kopers WHERE id = ?', apparaat.koper_id) : null, los, abonnement: lopend.find((a) => a.stand.actief) ?? null, abonnementen: lopend, bestellingen };
}

// Het besluit. "item" is een versie van een lespakket (catalogus.js), "nu" is de versie die nu online staat.
//   gratis       voor iedereen, alleen de versie die nu online staat
//   los          de versie die is gekocht, ook als er een nieuwere is of als de les niet meer wordt verkocht
//   abonnement   alles wat nu online staat
function beoordeel(rechten, item) {
  if (!item) return { mag: false, reden: 'onbekend' };
  if (item.ingetrokken) return { mag: false, reden: 'ingetrokken' };
  const nu = require('./catalogus').opId(item.id), isNu = nu?.versie === item.versie;
  if (isNu && item.gratis) return { mag: true, reden: 'gratis' };
  if (rechten.los.has(item.versie)) return { mag: true, reden: rechten.los.get(item.versie).via ? 'pakket' : 'los' };
  if (isNu && rechten.abonnement) return { mag: true, reden: 'abonnement' };
  return { mag: false, reden: isNu ? 'betaald' : 'onbekend' };
}
// Welke bestanden van deze versie mag deze bezoeker openen? Geeft een lijst met bij elk bestand de reden. Staat een bestand er niet in, dan
// blijft het dicht. Dit is de enige plek waar we dat beslissen: voor elke download, elke zip en elke knop.
//   alsDeel   de reden van het lespakket, als deze les in een pakket zit dat iemand mag openen
function bestandenVoor(rechten, item, alsDeel = null) {
  const uit = new Map();
  if (!item || item.ingetrokken) return uit;
  const isNu = alsDeel !== null || require('./catalogus').opId(item.id)?.versie === item.versie, koop = rechten.los.get(item.versie), inhoud = koop?.inhoud ? koop.inhoud[item.versie] ?? [] : null;
  const vrij = alsDeel ? alsDeel === 'gratis' : item.gratis, abonnee = alsDeel ? alsDeel === 'abonnement' : Boolean(rechten.abonnement);
  for (const b of item.bestanden) {
    if (isNu && (b.toegang === 'gratis' || (vrij && b.toegang === 'los'))) uit.set(b.id, 'gratis');
    else if (koop && (!inhoud || inhoud.includes(b.id))) uit.set(b.id, koop.via ? 'pakket' : 'los');
    else if (isNu && abonnee && b.toegang !== 'intern') uit.set(b.id, 'abonnement');
  }
  return uit;
}
// Kocht iemand een oudere versie? Dan geven we die, tenzij de nieuwe versie ook mag.
function besteVersie(rechten, item) {
  if (beoordeel(rechten, item).mag) return item;
  const gekocht = [...rechten.los.values()].filter((b) => b.les_id === item.id).at(0);
  return gekocht ? require('./catalogus').versie(gekocht.versie_id) : null;
}


// ==================== EEN TOEGANGSLINK VIA DE MAIL ====================

const netEmail = (waarde) => { const uit = String(waarde ?? '').trim().toLowerCase(); if (uit.length > 200 || !EMAIL.test(uit)) throw mis('Dit is geen geldig e-mailadres. Een voorbeeld: naam@school.nl.'); return uit; };

// Te vaak? We tellen per kwartier. Van een internetadres en een mailadres bewaren we alleen een afdruk.
const KWARTIER = 15 * 60 * 1000, korter = (wie) => crypto.createHmac('sha256', instellingen.geheim).update(`winkel:${wie}`).digest('hex').slice(0, 24);
function telPoging(wat, wie, grens) {
  const w = korter(wie), sinds = Date.now() - KWARTIER;
  const { n } = rij('SELECT COUNT(*) AS n FROM winkel_pogingen WHERE wat = ? AND wie = ? AND op > ?', wat, w, sinds);
  if (n >= grens) return false;
  doe('INSERT INTO winkel_pogingen (wat, wie, op) VALUES (?, ?, ?)', wat, w, Date.now());
  if (Math.random() < 0.05) doe('DELETE FROM winkel_pogingen WHERE op < ?', sinds);
  return true;
}
const teVaak = () => weiger(429, 'te-vaak', 'Dit is te vaak geprobeerd. Wacht een kwartier en probeer het dan nog een keer.');

// Het antwoord is altijd hetzelfde, ook als we dit adres niet kennen. Zo kan niemand uitzoeken wie hier klant is.
const NEUTRAAL = 'Hoort er een aankoop bij dit e-mailadres? Dan krijg je binnen een paar minuten een mail met een link. Kijk ook bij de ongewenste mail.';
const padTerug = (pad) => (/^\/(lesmateriaal(\/[a-z0-9-]{1,80})?|lespakketten|grammaticagenerator|grade-studio|mijn-toegang|c1-c2(\/[a-z0-9-]{1,20})?)$/.test(String(pad ?? '')) ? String(pad) : '');
const heeftBetaald = (koperId) => Boolean(rij("SELECT 1 FROM winkel_bestellingen WHERE koper_id = ? AND status = 'betaald' AND proef = ?", koperId, PROEF));
function vraagLink({ email, terug }, ip) {
  const adres = netEmail(email);
  if (!telPoging('link-ip', ip, 10)) throw teVaak();
  const koper = telPoging('link-mail', adres, 3) ? rij('SELECT * FROM winkel_kopers WHERE email = ?', adres) : null;
  if (koper && heeftBetaald(koper.id)) require('./post').zetKlaar(koper.id, 'toegangslink', { terug: padTerug(terug) });
  return { ok: true, tekst: NEUTRAAL };
}
// De geheime code maken we pas op het moment dat de mail weggaat. In de database komt alleen de afdruk.
function maakLink(koperId, terug = '') {
  const geheim = nieuwGeheim();
  doe('INSERT INTO winkel_links (merk, koper_id, terug, gemaakt, verloopt) VALUES (?, ?, ?, ?, ?)', afdruk(geheim), koperId, padTerug(terug), tijd(), tijd() + LINK_GELDIG);
  doe('DELETE FROM winkel_links WHERE verloopt < ?', tijd() - 30 * DAG);
  return `${instellingen.adres}/open#${geheim}`;   // achter een # gaat de code nooit mee naar een server of een andere website
}
const linkVan = (code) => (/^[\w-]{43}$/.test(String(code ?? '')) ? rij('SELECT * FROM winkel_links WHERE merk = ?', afdruk(code)) : null);
const VERLOPEN = () => weiger(410, 'link-verlopen', 'Deze link is verlopen of al een keer gebruikt. Vraag een nieuwe link aan.');
// De echte stap: iemand klikt op "Open mijn materiaal". Vanaf dan werkt de link niet meer.
function openLink({ code, onthoud }, koppen, ip) {
  if (!telPoging('open-ip', ip, 30)) throw teVaak();
  return samen(() => {
    const link = linkVan(code);
    if (!link || link.gebruikt_op || link.verloopt < tijd()) throw VERLOPEN();
    doe('UPDATE winkel_links SET gebruikt_op = ? WHERE koper_id = ? AND gebruikt_op IS NULL', tijd(), link.koper_id);
    // Altijd een nieuwe code voor het apparaat. Wat hier eerder is gekocht, verhuist mee.
    const oud = apparaatVan(koppen), geheim = nieuwGeheim(), merk = afdruk(geheim), duur = onthoud === true ? LANG : KORT;
    doe('INSERT INTO winkel_apparaten (merk, koper_id, gemaakt, verloopt) VALUES (?, ?, ?, ?)', merk, link.koper_id, tijd(), tijd() + duur);
    if (oud) { doe('INSERT OR IGNORE INTO winkel_apparaat_bestellingen (apparaat, bestelling_id) SELECT ?, bestelling_id FROM winkel_apparaat_bestellingen WHERE apparaat = ?', merk, oud.merk); doe('DELETE FROM winkel_apparaten WHERE merk = ?', oud.merk); }
    return { uit: { ok: true, naar: link.terug || '/mijn-toegang' }, cookie: maakCookie(geheim, onthoud === true ? LANG / 1000 : null) };
  });
}
function ruimOp() { doe('DELETE FROM winkel_apparaten WHERE verloopt < ?', tijd()); require('./generatorkoppeling').ruimOp(); }

module.exports = { PROEF, DAG, GELDT, COOKIE, afdruk, apparaatVan, maakApparaat, koppelBestelling, vergeet, losGeldig, inPakket, abonnementStand, rechtenVan, beoordeel, bestandenVoor, besteVersie, netEmail, telPoging, teVaak, NEUTRAAL, padTerug, heeftBetaald, vraagLink, maakLink, openLink, ruimOp };
