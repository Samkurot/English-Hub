'use strict';

// Beheer: ingrijpende handelingen, altijd in dezelfde vier stappen.
//   1. kijk     laat zien wat er gaat gebeuren: bij welke school, met welke gevolgen en hoeveel gebruikers
//   2.          zegt of het te herstellen is, en wat je ook kunt doen
//   3.          vraagt een reden. Bij heel ingrijpende dingen vraagt de server opnieuw wie je bent.
//   4. voerUit  controleert je rechten en de gegevens nog een keer, doet het, en schrijft het in het logboek
//
// "kijk" geeft een merk mee: een afdruk van alles wat je op het scherm zag. Is er intussen iets veranderd?
// Dan klopt het merk niet meer en gebeurt er niets.
//
// Een ander bestand voegt handelingen toe met voegToe({ naam: { kijk, doe, opnieuw } }).

const { samen } = require('../database');
const { nietGevonden } = require('../hulp');
const { weiger, mis, afdruk, schoon } = require('./basis');
const { leg } = require('./logboek');

const HANDELINGEN = {};
const voegToe = (lijst) => { for (const [naam, h] of Object.entries(lijst)) { if (HANDELINGEN[naam]) throw new Error(`Handeling ${naam} bestaat al`); HANDELINGEN[naam] = h; } };

function kijk(ik, soort, gegevens) {
  const h = Object.hasOwn(HANDELINGEN, soort) && HANDELINGEN[soort];
  if (!h) throw nietGevonden();
  const v = { gevolgen: [], aantallen: [], herstel: '', alternatieven: [], school: null, reden: h.reden !== false, opnieuw: Boolean(h.opnieuw), kan: true, ...h.kijk(ik, gegevens ?? {}) };
  return { ...v, merk: afdruk(v) };
}

async function voerUit(ik, soort, { gegevens = {}, merk, reden, code, wachtwoord }, koppen, zetCookies) {
  const v = kijk(ik, soort, gegevens);
  if (!v.kan) throw mis(v.waarom ?? 'Dit kan nu niet.');
  if (merk !== v.merk) throw weiger(409, 'veranderd', 'Er is intussen iets veranderd. Er is niets gedaan. Bekijk de gevolgen opnieuw.', { nieuw: v });
  const waarom = schoon(reden).slice(0, 500);
  if (v.reden && waarom.length < 3) throw mis('Schrijf kort op waarom je dit doet.');
  if (v.opnieuw) { const uit = await require('./tweestap').bewijs(ik, koppen, { code, wachtwoord }); if (uit?.cookies?.length) zetCookies(uit.cookies); }
  const regel = { handeling: v.titel, soort: v.object?.soort ?? soort, id: v.object?.id ?? null, school: v.school?.id ?? null, reden: waarom };
  try {
    // Lukt één stap niet, dan gebeurt er niets. Ook het logboek hoort bij dezelfde stap.
    const h = HANDELINGEN[soort];
    if (h.wacht) { const uit = await h.doe(ik, gegevens, waarom, v); leg(ik, { ...regel, voor: uit.voor, na: uit.na }); return uit.uit ?? { ok: true }; }
    return samen(() => { const uit = h.doe(ik, gegevens, waarom, v) ?? {}; leg(ik, { ...regel, voor: uit.voor, na: uit.na }); return uit.uit ?? { ok: true }; });
  } catch (fout) {
    leg(ik, { ...regel, resultaat: 'mislukt', na: { fout: fout.nl ?? 'onverwachte fout' } });
    throw fout;
  }
}

module.exports = { voegToe, kijk, voerUit };
