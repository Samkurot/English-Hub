'use strict';

// Beheer: de zoekbalk bovenaan. Zoekt op school, vestiging, nummer, gebruikers-ID en lestitel.
// Elke groep gebruikt de gewone lijst van dat onderdeel. Wat je daar niet mag zien, vind je hier dus ook niet.

const { rijen } = require('../database');
const { grens, heeft } = require('./rechten');
const { alsPatroon } = require('./basis');
const Scholen = require('./scholen');
const Gebruikers = require('./gebruikers');
const Verkoop = require('./verkoop');
const Geld = require('./geld');
const Bibliotheek = require('./bibliotheek');
const Support = require('./support');

const PER = 6;
const groep = (naam, mag, werk) => ({ naam, mag, werk });
const GROEPEN = [
  groep('Scholen', (ik) => !grens(ik, ...Scholen.KIJKEN).leeg, (ik, zoek) => Scholen.lijst(ik, { zoek, stand: 'alle' }).rijen.map((s) => ({ titel: s.naam, extra: [s.plaats, s.stand === 'open' ? '' : s.stand].filter(Boolean).join(', '), naar: { pagina: 'school', id: s.id } }))),
  groep('Vestigingen', (ik) => !grens(ik, ...Scholen.KIJKEN).leeg, (ik, zoek) => { const g = grens(ik, ...Scholen.KIJKEN); return rijen(`SELECT v.id, v.naam, v.plaats, s.naam AS school, s.id AS schoolId FROM vestigingen v JOIN scholen s ON s.id = v.school_id WHERE (v.naam LIKE ? ESCAPE '\\' OR v.plaats LIKE ? ESCAPE '\\') AND ${g.sql('v.school_id', 'v.id')} ORDER BY v.naam LIMIT ${PER}`, alsPatroon(zoek), alsPatroon(zoek), ...g.waarden).map((v) => ({ titel: v.naam, extra: v.school, naar: { pagina: 'school', id: v.schoolId, deel: 'vestigingen' } })); }),
  groep('Gebruikers', (ik) => heeft(ik, 'gebruikers'), (ik, zoek) => Gebruikers.lijst(ik, { zoek, stand: 'alle' }).rijen.map((g) => ({ titel: `${g.naam} (${g.gebruikersnaam ?? g.id})`, extra: `${g.rol}, ${g.school}`, naar: { pagina: 'gebruiker', id: g.id } }))),
  groep('Meldingen', (ik) => heeft(ik, 'support'), (ik, zoek) => Support.lijst(ik, { zoek, status: 'alle' }).rijen.map((t) => ({ titel: `${t.nummer} ${t.onderwerp}`, extra: t.school ?? 'geen school', naar: { pagina: 'melding', id: t.id } }))),
  groep('Aanvragen', (ik) => heeft(ik, 'financien') || heeft(ik, 'licenties'), (ik, zoek) => Verkoop.aanvragen(ik, { zoek, status: 'alle' }).rijen.map((a) => ({ titel: a.nummer, extra: a.schoolNaam, naar: { pagina: 'aanvraag', id: a.id } }))),
  groep('Offertes', (ik) => heeft(ik, 'financien'), (ik, zoek) => Verkoop.offertes(ik, { zoek }).rijen.map((o) => ({ titel: `${o.nummer}, versie ${o.versie}`, extra: o.school, naar: { pagina: 'offerte', id: o.id } }))),
  groep('Contracten en pilots', (ik) => ['licenties', 'financien', 'schoolzicht', 'scholen'].some((r) => heeft(ik, r)), (ik, zoek) => Verkoop.contracten(ik, { zoek }).rijen.map((c) => ({ titel: c.nummer, extra: `${c.school}, ${c.pakket}`, naar: { pagina: 'contract', id: c.id } }))),
  groep('Facturen', (ik) => heeft(ik, 'financien'), (ik, zoek) => Geld.facturen(ik, { zoek }).rijen.map((f) => ({ titel: f.nummer, extra: f.school, naar: { pagina: 'factuur', id: f.id } }))),
  groep('Lessen', (ik) => heeft(ik, 'redactie') || heeft(ik, 'publicatie'), (ik, zoek) => Bibliotheek.lijst(ik, { zoek, status: 'alle' }).rijen.map((b) => ({ titel: b.titel, extra: `${b.niveau}, ${Bibliotheek.STATUS[b.status]}`, naar: { pagina: 'les', id: b.id } }))),
];
function zoek(ik, woord) {
  const kaal = String(woord ?? '').trim().slice(0, 80);
  if (kaal.length < 2) return { groepen: [] };
  return { groepen: GROEPEN.filter((g) => g.mag(ik)).map((g) => ({ naam: g.naam, resultaten: g.werk(ik, kaal).slice(0, PER) })).filter((g) => g.resultaten.length) };
}

module.exports = { zoek };
