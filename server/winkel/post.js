'use strict';

// Docentenbibliotheek: de mails aan kopers.
//
//   1. zetKlaar   zet een bericht in de wachtrij. "sleutel" zorgt dat hetzelfde bericht nooit twee keer gaat.
//   2. verstuur   maakt de mail en stuurt hem weg. Mislukt dat, dan blijft hij staan en proberen we het later opnieuw.
//
// Een mislukte mail verandert nooit iets aan de betaling of aan de toegang.
//
// In de testomgeving gaat er niets naar buiten. De mails staan dan in de testpostbus (/proefpost). In het echt vul je bij de
// instellingen van de server in: MAIL_SERVER, MAIL_POORT (465), MAIL_NAAM, MAIL_WACHTWOORD en MAIL_AFZENDER.

const tls = require('node:tls');
const crypto = require('node:crypto');
const { rij, rijen, doe } = require('../database');
const { nieuwId } = require('../hulp');
const instellingen = require('../instellingen');
const { toonDag, dagVan, EMAIL } = require('../admin/basis');
const Instel = require('./instel');

const { env } = process, HOOGST = 6;
const MAIL = ['MAIL_SERVER', 'MAIL_NAAM', 'MAIL_WACHTWOORD', 'MAIL_AFZENDER'];
const mist = () => MAIL.filter((n) => !env[n]);

// ==================== DE TEKSTEN ====================

const dag = (moment) => toonDag(dagVan(moment)), { euro } = Instel, site = instellingen.adres;
const afzender = () => { const { mail } = Instel.contact(), { naam } = Instel.winkel().bedrijf; return ['Met vriendelijke groet,', naam || 'English Hub', ...(mail ? [`Vragen? Mail naar ${mail}.`] : [`Vragen? Kijk op ${site}/contact.`])]; };
const opening = ['Open de link hieronder. Klik daarna op “Open mijn materiaal”.', '{link}', 'De link werkt 30 minuten en één keer. Daarna kun je altijd een nieuwe link aanvragen.'];
const besteldeel = (b) => { const a = JSON.parse(b.afspraken); return [`Bestelnummer: ${b.nummer}`, `Besteld op: ${dag(b.gemaakt)}`, `Product: ${b.titel}`, `Betaald: ${euro(b.bedrag)}${a.btw ? ` (${a.btw})` : ''}`]; };
// Dit hoort bij een aankoop op internet: alle afspraken nog een keer op papier, met de tekst van dat moment.
const afspraken = (b) => { const a = JSON.parse(b.afspraken); return ['---', 'Wat je hebt afgesproken', ...a.regels.map((r) => `- ${r}`), ...(a.voorwaarden ? ['', 'De verkoopvoorwaarden van het moment dat je bestelde:', a.voorwaarden] : [])]; };

const TEKST = {
  'bevestiging-los': ({ b }) => ['Je bestelling staat klaar', ['Bedankt voor je bestelling.', '', ...besteldeel(b), '', 'Je kunt de bestanden downloaden in de browser waarin je hebt besteld:', `${site}/lesmateriaal/${b.slug}`, '', 'Zit je op een ander apparaat? Vraag dan een toegangslink aan bij “Mijn toegang”:', `${site}/mijn-toegang`, '', 'Dit is een eenmalige betaling. Er wordt niets vanzelf verlengd.', '', ...afspraken(b)]],
  'bevestiging-maand': ({ b, a }) => ['Je abonnement is gestart', ['Bedankt voor je bestelling. Je kunt nu alle losse lessen en lespakketten downloaden, en de Grammaticagenerator gebruiken.', '', ...besteldeel(b), `Het abonnement wordt elke maand vanzelf verlengd voor ${euro(a.bedrag)}.`, `Volgende betaling: ${dag(a.stand.tot)}.`, '', `Naar het lesmateriaal: ${site}/lesmateriaal`, `Naar de Grammaticagenerator: ${site}/grammaticagenerator`, `Abonnement bekijken of opzeggen: ${site}/abonnement`, 'Opzeggen kan elke dag. Je houdt toegang tot het einde van de maand die je hebt betaald.', '', ...afspraken(b)]],
  toegangslink: () => ['Je toegangslink voor English Hub', ['Je hebt een link aangevraagd om je materiaal te openen.', '', ...opening, '', 'Heb je dit niet zelf gevraagd? Dan hoef je niets te doen. Zonder deze mail kan niemand bij je aankopen.']],
  dubbel: ({ g }) => ['Je hebt dit al gekocht', [`Er is net geprobeerd om “${g.titel}” te bestellen met dit e-mailadres. Je hebt hier al toegang toe. Er is niets afgeschreven.`, '', ...opening, '', 'Was jij dit niet? Dan hoef je niets te doen.']],
  verlengd: ({ b, a, p }) => ['Je abonnement is verlengd', [`We hebben ${euro(p.bedrag)} ontvangen voor je abonnement.`, '', `Bestelnummer: ${b.nummer}`, `Periode: ${dag(p.van)} tot ${dag(p.tot)}`, ...(a.status === 'loopt' ? [`Volgende betaling: ${dag(p.tot)}.`] : []), '', `Abonnement bekijken of opzeggen: ${site}/abonnement`]],
  'verlengen-mislukt': ({ b, a }) => ['De betaling van je abonnement is niet gelukt', ['We konden de nieuwe maand van je abonnement niet afschrijven. Daarom staat de toegang tot het betaalde materiaal nu stil.', '', `Bestelnummer: ${b.nummer}`, `Bedrag: ${euro(a.bedrag)}`, '', 'Lessen die je los hebt gekocht, blijven gewoon werken.', 'Lukt een nieuwe poging van de betaaldienst? Dan gaat de toegang vanzelf weer open. Je hoeft niet opnieuw te bestellen.', `Wil je stoppen? Dat kan op ${site}/abonnement`]],
  opgezegd: ({ b, a }) => ['Je abonnement is opgezegd', ['We hebben je opzegging verwerkt. Er wordt niets meer afgeschreven.', '', `Bestelnummer: ${b.nummer}`, `Opgezegd op: ${dag(a.opgezegd_op)}`, ...(a.stand.tot > Instel.tijd() ? [`Je kunt nog alles downloaden tot ${dag(a.stand.tot)}.`] : []), '', 'Bestanden die je al hebt gedownload, blijven van jou. Lessen die je los hebt gekocht, kun je opnieuw blijven downloaden.']],
  terugbetaald: ({ b, g }) => ['Je krijgt geld terug', [`We hebben ${euro(g.bedrag)} terugbetaald voor bestelling ${b.nummer} (${b.titel}).`, '', g.alles ? 'De toegang die bij deze betaling hoorde, is gestopt.' : 'Je houdt toegang tot wat je hebt gekocht.', 'Andere aankopen veranderen niet. Het kan een paar dagen duren voor het bedrag op je rekening staat.']],
  herroeping: ({ b, g }) => ['We hebben je herroeping ontvangen', ['Je hebt ons laten weten dat je de koop ongedaan wilt maken.', '', `Bestelnummer: ${b.nummer}`, `Product: ${b.titel}`, `Ontvangen op: ${g.moment}`, '', 'We bekijken je verzoek en sturen je bericht over de uitkomst. Bewaar deze mail als bewijs.']],
  'herroeping-klaar': ({ b, g }) => ['De uitkomst van je herroeping', [`We hebben je herroeping van bestelling ${b.nummer} bekeken.`, '', g.uitkomst]],
};
const MET_LINK = ['toegangslink', 'dubbel'];

// ---------- Klaarzetten ----------

const zetKlaar = (koperId, soort, gegevens = {}, sleutel = `${soort}:${nieuwId()}`) => {
  if (!Object.hasOwn(TEKST, soort)) throw new Error(`Onbekend bericht ${soort}`);
  const nieuw = doe("INSERT OR IGNORE INTO winkel_post (id, sleutel, koper_id, soort, gegevens, status, gemaakt) VALUES (?, ?, ?, ?, ?, 'wacht', ?)", nieuwId(), sleutel, koperId, soort, JSON.stringify(gegevens), Instel.tijd());
  if (nieuw) setImmediate(() => verstuur().catch((fout) => console.error(`Mail: ${fout.message}`)));   // het antwoord aan de bezoeker wacht hier niet op
  return Boolean(nieuw);
};
function maakBericht(p) {
  const g = JSON.parse(p.gegevens), Toegang = require('./toegang');
  const b = g.bestelling && rij('SELECT b.*, x.slug FROM winkel_bestellingen b LEFT JOIN winkel_aanbod x ON x.les_id = b.les_id WHERE b.id = ?', g.bestelling), rauw = b && rij('SELECT * FROM winkel_abonnementen WHERE bestelling_id = ?', b.id);
  const [titel, regels] = TEKST[p.soort]({ g, b, a: rauw && { ...rauw, stand: Toegang.abonnementStand(rauw) }, p: g.betaling && rij('SELECT * FROM winkel_betalingen WHERE ref = ?', g.betaling) });
  const link = MET_LINK.includes(p.soort) ? Toegang.maakLink(p.koper_id, g.terug) : '';
  return { titel, tekst: ['Hallo,', '', ...regels, '', ...afzender(), '', 'English Hub. Plan less. Teach more.'].join('\n').replace('{link}', link) };
}

// ---------- Versturen ----------

let bezig = null;
const verstuur = () => (bezig ??= werk().finally(() => { bezig = null; }));
async function werk() {
  for (const p of rijen("SELECT p.*, k.email FROM winkel_post p JOIN winkel_kopers k ON k.id = p.koper_id WHERE p.status = 'wacht' ORDER BY p.gemaakt LIMIT 50")) {
    if (doe("UPDATE winkel_post SET status = 'bezig' WHERE id = ? AND status = 'wacht'", p.id) !== 1) continue;
    try {
      const bericht = maakBericht(p);
      if (storing.aan) throw new Error('de testpostbus staat op storing');
      if (!instellingen.proef) await stuurEcht(p.email, bericht);
      doe("UPDATE winkel_post SET status = 'verstuurd', verstuurd_op = ?, proefbericht = ?, melding = '' WHERE id = ?", Instel.tijd(), instellingen.proef ? JSON.stringify(bericht) : null, p.id);
    } catch (fout) {
      const n = p.pogingen + 1;
      doe('UPDATE winkel_post SET status = ?, pogingen = ?, melding = ? WHERE id = ?', 'mislukt', n, String(fout.message).slice(0, 200), p.id);
    }
  }
}
// Elk uur proberen we een mislukte mail nog een keer. Na zes keer moet de beheerder kijken.
function opnieuw(id = null) {
  const nog = id ? doe("UPDATE winkel_post SET status = 'wacht' WHERE id = ? AND status = 'mislukt'", id) : doe("UPDATE winkel_post SET status = 'wacht' WHERE status = 'mislukt' AND pogingen < ?", HOOGST);
  return nog ? verstuur() : Promise.resolve();
}
const herstelNaStart = () => doe("UPDATE winkel_post SET status = 'mislukt', melding = 'De server stopte tijdens het versturen.' WHERE status = 'bezig'");
const storing = { aan: false };   // alleen om te testen wat er gebeurt als de mail het niet doet
function zetStoring(aan) { if (!instellingen.proef) throw new Error('Alleen in de testomgeving'); storing.aan = Boolean(aan); }

// ==================== EEN ECHTE MAIL ====================

const mime = (t) => `=?UTF-8?B?${Buffer.from(t, 'utf8').toString('base64')}?=`;
function alsMail(naar, { titel, tekst }) {
  const van = env.MAIL_AFZENDER, inhoud = Buffer.from(tekst.replace(/\r?\n/g, '\r\n'), 'utf8').toString('base64').replace(/.{76}/g, '$&\r\n');
  return [`From: ${mime('English Hub')} <${van}>`, `To: <${naar}>`, `Subject: ${mime(titel)}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${crypto.randomUUID()}@${van.split('@')[1]}>`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', 'Auto-Submitted: auto-generated', '', inhoud].join('\r\n');
}
// Praat met de mailserver, altijd versleuteld. "opties" is er voor de automatische test.
async function stuurEcht(naar, bericht, opties = {}) {
  if (mist().length) throw new Error(`Mail is nog niet ingesteld: ${mist().join(', ')}`);
  if (!EMAIL.test(naar) || !EMAIL.test(env.MAIL_AFZENDER) || /[\r\n<>]/.test(naar)) throw new Error('het adres klopt niet');
  const lijn = tls.connect({ host: env.MAIL_SERVER, port: Number(env.MAIL_POORT || 465), servername: env.MAIL_SERVER, ...opties });
  lijn.setTimeout(20000, () => lijn.destroy(new Error('de mailserver antwoordt niet')));
  let rest = '', wacht = null;
  const klaar = [];
  const kijk = () => { const m = rest.match(/^(?:\d{3}-[^\n]*\n)*(\d{3}) [^\n]*\n/); if (m) { rest = rest.slice(m[0].length); klaar.push(Number(m[1])); } if (wacht && klaar.length) { const w = wacht; wacht = null; w.goed(klaar.shift()); } };
  lijn.on('data', (d) => { rest += d; kijk(); }); lijn.on('error', (f) => { wacht?.fout(f); lijn.stuk = f; }); lijn.on('close', () => wacht?.fout(new Error('de mailserver verbrak de verbinding')));
  const antwoord = () => new Promise((goed, fout) => { if (lijn.stuk) return fout(lijn.stuk); wacht = { goed, fout }; kijk(); });
  const zeg = async (regel, verwacht, naam) => { if (regel !== null) lijn.write(`${regel}\r\n`); const code = await antwoord(); if (code !== verwacht) throw new Error(`de mailserver weigert (${naam}, code ${code})`); };
  try {
    await zeg(null, 220, 'begin'); await zeg('EHLO english-hub', 250, 'begin');
    await zeg(`AUTH PLAIN ${Buffer.from(`\0${env.MAIL_NAAM}\0${env.MAIL_WACHTWOORD}`).toString('base64')}`, 235, 'inloggen');
    await zeg(`MAIL FROM:<${env.MAIL_AFZENDER}>`, 250, 'afzender'); await zeg(`RCPT TO:<${naar}>`, 250, 'ontvanger'); await zeg('DATA', 354, 'inhoud');
    await zeg(`${alsMail(naar, bericht)}\r\n.`, 250, 'versturen'); lijn.write('QUIT\r\n');
  } finally { lijn.end(); }
}

const testbus = () => (instellingen.proef ? rijen("SELECT p.id, p.soort, p.proefbericht, p.verstuurd_op, k.email FROM winkel_post p JOIN winkel_kopers k ON k.id = p.koper_id WHERE p.status = 'verstuurd' ORDER BY p.verstuurd_op DESC, p.rowid DESC LIMIT 60").map((p) => ({ ...p, ...JSON.parse(p.proefbericht) })) : []);
module.exports = { mist, zetKlaar, verstuur, opnieuw, herstelNaStart, zetStoring, storing, testbus, stuurEcht, HOOGST };
