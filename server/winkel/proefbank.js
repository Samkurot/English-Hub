'use strict';

// Docentenbibliotheek: de testbank. Een verzonnen betaaldienst, alleen voor de testomgeving op je eigen computer.
//
// Hij doet na wat Mollie doet: een betaalpagina, meldingen, een machtiging en elke maand een nieuwe afschrijving.
// Er gaat geen echt geld om. In de echte stand weigert alles hier, dus een testbetaling kan nooit een echte bestelling goedkeuren.

const crypto = require('node:crypto');
const { rij, rijen, doe } = require('../database');
const { proef } = require('../instellingen');
const { nietGevonden } = require('../hulp');
const Instel = require('./instel');

const eis = () => { if (!proef) throw new Error('De testbank bestaat alleen in de testomgeving'); };
const lees = (ref, soort) => { eis(); const r = rij('SELECT gegevens FROM winkel_testbank WHERE ref = ? AND soort = ?', String(ref), soort); return r ? JSON.parse(r.gegevens) : null; };
const zet = (ref, soort, g) => { eis(); doe('INSERT INTO winkel_testbank (ref, soort, gegevens, gemaakt) VALUES (?, ?, ?, ?) ON CONFLICT (ref) DO UPDATE SET gegevens = excluded.gegevens', ref, soort, JSON.stringify(g), Instel.tijd()); };
const nummer = (letters) => `${letters}_test${crypto.randomBytes(9).toString('base64url').replace(/[-_]/g, 'x')}`;

// ---------- Dezelfde vragen als bij Mollie ----------

async function maakBetaling({ bestelling, omschrijving, eerste }) {
  eis();
  const al = rijen("SELECT ref, gegevens FROM winkel_testbank WHERE soort = 'betaling'").find((r) => JSON.parse(r.gegevens).bestelling === bestelling.id);
  if (al) return { ref: al.ref, adres: `/proefbank/${al.ref}`, klant: JSON.parse(al.gegevens).klant };
  const ref = nummer('tr'), klant = eerste ? nummer('cst') : null;
  zet(ref, 'betaling', { status: 'open', bedrag: bestelling.bedrag, valuta: bestelling.valuta, bestelling: bestelling.id, omschrijving, klant, abonnement: null, terugbetaald: 0, teruggeboekt: 0, betaaldOp: null, gemaakt: Instel.tijd() });
  return { ref, adres: `/proefbank/${ref}`, klant };
}
async function haalBetaling(ref) { const g = lees(ref, 'betaling'); return g && { ref, ...g, proef: true }; }
async function maakAbonnement({ klant, bedrag, valuta, start, sleutel }) {
  eis();
  const al = rijen("SELECT ref, gegevens FROM winkel_testbank WHERE soort = 'abonnement'").find((r) => JSON.parse(r.gegevens).sleutel === sleutel);
  if (al) return { ref: al.ref };
  const ref = nummer('sub');
  zet(ref, 'abonnement', { klant, bedrag, valuta, volgende: Temporal.PlainDate.from(start).toZonedDateTime('Europe/Amsterdam').epochMilliseconds, begin: start, n: 0, status: 'active', sleutel, scenario: 'goed' });
  return { ref };
}
async function haalAbonnement(klant, ref) { const g = lees(ref, 'abonnement'); return g && g.klant === klant ? { status: g.status } : null; }
async function betalingenVan(klant, ref) { eis(); return rijen("SELECT ref, gegevens FROM winkel_testbank WHERE soort = 'betaling'").filter((r) => JSON.parse(r.gegevens).abonnement === ref).map((r) => r.ref); }
async function stopAbonnement(klant, ref) { const g = lees(ref, 'abonnement'); if (g && g.klant === klant) zet(ref, 'abonnement', { ...g, status: 'canceled' }); }
async function betaalTerug(ref, bedrag) { const g = lees(ref, 'betaling'); if (!g || g.status !== 'betaald' || g.terugbetaald + bedrag > g.bedrag) throw new Error('dit bedrag kan niet worden terugbetaald'); zet(ref, 'betaling', { ...g, terugbetaald: g.terugbetaald + bedrag }); }

// ---------- Alleen om te testen ----------

const KEUZES = { betaald: 'Betaald', bezig: 'De bank is nog bezig', geannuleerd: 'Geannuleerd', mislukt: 'Mislukt', verlopen: 'Verlopen' };
const LATER = { betaald: ['terugboeking'], bezig: ['betaald', 'mislukt'], open: Object.keys(KEUZES) };
// Wat doet de docent op de betaalpagina van de testbank?
function kies(ref, keuze) {
  const g = lees(ref, 'betaling');
  if (!g || !(LATER[g.status] ?? []).includes(keuze)) throw nietGevonden();
  zet(ref, 'betaling', keuze === 'terugboeking' ? { ...g, teruggeboekt: g.bedrag } : { ...g, status: keuze, betaaldOp: keuze === 'betaald' ? Instel.tijd() : null });
}
const zetScenario = (ref, scenario) => { const g = lees(ref, 'abonnement'); if (!g) throw nietGevonden(); zet(ref, 'abonnement', { ...g, scenario: ['goed', 'mislukt', 'bezig'].includes(scenario) ? scenario : 'goed' }); };
// Staat de testklok verder? Dan schrijft de testbank de maanden af die intussen aan de beurt zijn. Geeft de nummers terug.
function schrijfAf() {
  eis();
  const nieuw = [];
  for (const { ref } of rijen("SELECT ref FROM winkel_testbank WHERE soort = 'abonnement'")) {
    let g = lees(ref, 'abonnement');
    while (g.status === 'active' && g.volgende <= Instel.tijd()) {
      const betaling = nummer('tr'), op = g.volgende;
      zet(betaling, 'betaling', { status: { goed: 'betaald', mislukt: 'mislukt', bezig: 'bezig' }[g.scenario], bedrag: g.bedrag, valuta: g.valuta, bestelling: null, omschrijving: 'Verlenging', klant: g.klant, abonnement: ref, terugbetaald: 0, teruggeboekt: 0, betaaldOp: g.scenario === 'goed' ? op : null, gemaakt: op });
      nieuw.push(betaling);
      g = { ...g, n: g.n + 1 }; g.volgende = Temporal.PlainDate.from(g.begin).add({ months: g.n }).toZonedDateTime('Europe/Amsterdam').epochMilliseconds;
      zet(ref, 'abonnement', g);
    }
  }
  return nieuw;
}
const bekijk = (ref) => { const g = lees(ref, 'betaling'); return g && { ref, ...g, keuzes: LATER[g.status] ?? [] }; };
const alles = () => { eis(); return rijen('SELECT ref, soort, gegevens, gemaakt FROM winkel_testbank ORDER BY gemaakt DESC, rowid DESC LIMIT 80').map((r) => ({ ref: r.ref, soort: r.soort, gemaakt: r.gemaakt, ...JSON.parse(r.gegevens) })); };

module.exports = { naam: 'proefbank', KEUZES, maakBetaling, haalBetaling, maakAbonnement, haalAbonnement, betalingenVan, stopAbonnement, betaalTerug, kies, zetScenario, schrijfAf, bekijk, alles };
