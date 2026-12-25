'use strict';

// Beheer: het beschermde logboek. Wie deed wat, bij welke school, waarom, en is het gelukt?
//
// In het logboek staan nooit wachtwoorden, codes, namen van leerlingen of teksten. Alleen nummers en de waarde die veranderde.
// De database laat niet toe dat een regel verandert of verdwijnt. Elke regel heeft ook een afdruk die over de vorige
// regel gaat. Knoeit iemand buiten het programma om met het bestand, dan klopt de rij afdrukken niet meer.

const { rij, rijen, doe, samen } = require('../database');
const { afdruk, blader, beginVan, eindVan } = require('./basis');

const HOORT_NIET = /wachtwoord|password|code|sleutel|token|geheim|secret|cookie/i;
const netjes = (waarde) => (waarde && typeof waarde === 'object' ? JSON.stringify(Object.fromEntries(Object.entries(waarde).filter(([naam, w]) => !HOORT_NIET.test(naam) && w !== undefined))).slice(0, 4000) : null);

function leg(ik, { handeling, soort, id = null, school = null, reden = '', resultaat = 'gelukt', voor = null, na = null }) {
  return samen(() => {
    const vorige = rij('SELECT nr, afdruk FROM beheerlogboek ORDER BY nr DESC LIMIT 1');
    const regel = [Date.now(), ik?.id ?? null, school, soort, id, handeling, String(reden).slice(0, 500), resultaat, netjes(voor), netjes(na)];
    doe('INSERT INTO beheerlogboek (nr, op, wie, school_id, soort, object_id, handeling, reden, resultaat, voor, na, afdruk) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      (vorige?.nr ?? 0) + 1, ...regel, afdruk([vorige?.afdruk ?? '', ...regel]));
  });
}

// Rekent alle afdrukken na. Geeft het nummer van de eerste regel die niet klopt.
function controleer() {
  let vorige = '', aantal = 0;
  for (const r of rijen('SELECT * FROM beheerlogboek ORDER BY nr')) {
    aantal += 1;
    if (r.nr !== aantal || r.afdruk !== afdruk([vorige, r.op, r.wie, r.school_id, r.soort, r.object_id, r.handeling, r.reden, r.resultaat, r.voor, r.na])) return { goed: false, aantal, vanaf: r.nr };
    vorige = r.afdruk;
  }
  return { goed: true, aantal };
}

// "grens" zegt welke scholen iemand mag zien (zie rechten.js)
function lijst(grens, vraag, vast = {}) {
  const waar = [grens.sql('l.school_id')], waarden = [...grens.waarden];
  const filter = (sql, waarde) => { if (waarde) { waar.push(sql); waarden.push(waarde); } };
  filter('l.school_id = ?', vast.school ?? vraag.school);
  filter('l.object_id = ?', vast.object);
  filter('l.resultaat = ?', vraag.resultaat);
  filter('l.soort = ?', vraag.soort);
  if (vraag.vanaf) filter('l.op >= ?', beginVan(vraag.vanaf));
  if (vraag.tot) filter('l.op <= ?', eindVan(vraag.tot));
  const uit = blader(vraag, {
    kies: 'l.nr, l.op, l.soort, l.object_id AS object, l.handeling, l.reden, l.resultaat, l.voor, l.na, l.school_id AS schoolId, s.naam AS school, u.name AS wie, l.wie AS wieId',
    van: 'beheerlogboek l LEFT JOIN scholen s ON s.id = l.school_id LEFT JOIN user u ON u.id = l.wie', waar, waarden,
    zoekIn: ['l.handeling', 'l.reden', 's.naam', 'u.name', 'l.object_id'], sorteer: { op: 'l.nr', school: 's.naam COLLATE NOCASE', handeling: 'l.handeling' }, standaard: 'op af',
  });
  return { ...uit, rijen: uit.rijen.map((r) => ({ ...r, wie: r.wie ?? (r.wieId ? 'Verwijderd account' : 'Serveropdracht'), voor: r.voor && JSON.parse(r.voor), na: r.na && JSON.parse(r.na) })) };
}

module.exports = { leg, controleer, lijst };
