'use strict';

// Docentenbibliotheek: de verbinding met Mollie.
//
// De sleutel staat alleen bij de instellingen van de server: MOLLIE_KEY. Hij begint met test_ of live_.
//   testomgeving op je computer   alleen een sleutel met test_
//   echte server                  alleen een sleutel met live_
// Kies je een verkeerde sleutel, dan staat de verkoop uit.
//
// Gemaakt met de documentatie van Mollie, gelezen op 25 december 2026: create-payment, webhooks, recurring payments,
// create-subscription, cancel-subscription en create-refund. Nog niet geprobeerd met een echt Mollie-account.

const { proef, adres } = require('../instellingen');

const sleutel = () => (process.env.MOLLIE_KEY ?? '').trim();
const past = () => (proef ? /^test_\w{10,}$/ : /^live_\w{10,}$/).test(sleutel());
const geld = (cent, valuta) => ({ currency: valuta, value: (cent / 100).toFixed(2) });
const centen = (b) => (b ? Math.round(Number(b.value) * 100) : 0);
const STATUS = { open: 'open', pending: 'bezig', authorized: 'bezig', paid: 'betaald', canceled: 'geannuleerd', expired: 'verlopen', failed: 'mislukt' };

let basis = 'https://api.mollie.com/v2';
async function vraag(methode, pad, body = null, eenKeer = null) {
  if (!past()) throw new Error('De sleutel van Mollie ontbreekt of past niet bij deze server');
  const r = await fetch(`${basis}${pad}`, { method: methode, signal: AbortSignal.timeout(15000), headers: { Authorization: `Bearer ${sleutel()}`, ...(body && { 'Content-Type': 'application/json' }), ...(eenKeer && { 'Idempotency-Key': eenKeer }) }, ...(body && { body: JSON.stringify(body) }) });
  if (r.status === 404 && methode === 'GET') return null;
  const uit = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`Mollie antwoordt met code ${r.status}`), { mollie: r.status });   // nooit het hele antwoord in het logboek
  return uit;
}
// Mollie kan alleen een echt internetadres bereiken. Op je eigen computer kijken we daarom zelf steeds wat de status is.
const melding = () => (adres.startsWith('https://') ? { webhookUrl: `${adres}/api/winkel/melding` } : {});

async function maakBetaling({ bestelling, omschrijving, eerste }) {
  const klant = eerste ? (await vraag('POST', '/customers', { metadata: { bestelling: bestelling.id } }, `klant-${bestelling.id}`)).id : null;
  const p = await vraag('POST', '/payments', {
    amount: geld(bestelling.bedrag, bestelling.valuta), description: omschrijving, redirectUrl: `${adres}/bestelling/${bestelling.id}`, cancelUrl: `${adres}/bestelling/${bestelling.id}`, ...melding(), locale: 'nl_NL', metadata: { bestelling: bestelling.id },
    ...(eerste ? { customerId: klant, sequenceType: 'first' } : { sequenceType: 'oneoff' }),
  }, `betaling-${bestelling.id}`);
  return { ref: p.id, adres: p._links.checkout.href, klant };
}
async function haalBetaling(ref) {
  if (!/^tr_\w{4,40}$/.test(ref)) return null;
  const p = await vraag('GET', `/payments/${ref}`);
  return p && { ref: p.id, status: STATUS[p.status] ?? 'bezig', bedrag: centen(p.amount), valuta: p.amount.currency, bestelling: p.metadata?.bestelling ?? null, klant: p.customerId ?? null, abonnement: p.subscriptionId ?? null, terugbetaald: centen(p.amountRefunded), teruggeboekt: centen(p.amountChargedBack), betaaldOp: p.paidAt ? Date.parse(p.paidAt) : null, gemaakt: Date.parse(p.createdAt), proef: p.mode === 'test' };
}
const maakAbonnement = async ({ klant, bedrag, valuta, start, omschrijving, sleutel: s }) => ({ ref: (await vraag('POST', `/customers/${klant}/subscriptions`, { amount: geld(bedrag, valuta), interval: '1 month', startDate: start, description: omschrijving, ...melding() }, `abonnement-${s}`)).id });
const haalAbonnement = async (klant, ref) => { const a = await vraag('GET', `/customers/${klant}/subscriptions/${ref}`); return a && { status: a.status }; };
const betalingenVan = async (klant, ref) => ((await vraag('GET', `/customers/${klant}/subscriptions/${ref}/payments?limit=50`))?._embedded?.payments ?? []).map((p) => p.id);
// Code 422 betekent: dit abonnement was al gestopt. Dat is precies wat we willen. We vragen het voor de zekerheid na.
async function stopAbonnement(klant, ref) { try { await vraag('DELETE', `/customers/${klant}/subscriptions/${ref}`); } catch (fout) { if (fout.mollie !== 422 || (await haalAbonnement(klant, ref))?.status !== 'canceled') throw fout; } }
const betaalTerug = (ref, bedrag, valuta, keer) => vraag('POST', `/payments/${ref}/refunds`, { amount: geld(bedrag, valuta), description: 'Terugbetaling English Hub' }, `terug-${ref}-${keer}-${bedrag}`);

module.exports = { naam: 'mollie', past, heeftSleutel: () => Boolean(sleutel()), maakBetaling, haalBetaling, maakAbonnement, haalAbonnement, betalingenVan, stopAbonnement, betaalTerug, zetBasis: (b) => { if (!proef) throw new Error('Alleen voor de automatische test'); basis = b; } };
