'use strict';

// Docentenbibliotheek: de startcollectie inlezen.
//
// De startcollectie staat in een map naast de database, dus nooit in de map van de website en nooit op GitHub:
//   <map met gegevens>/startcollectie/<naam van de les>/pakket.json, met de bestanden en de map voorbeelden
//
// In de testomgeving komen de lessen er bij de eerste start vanzelf in, zodat je meteen iets kunt bekijken.
// Op een echte server lees jij ze zelf in, met een knop in het beheer. Ze komen dan binnen als concept.

const fs = require('node:fs');
const path = require('node:path');
const { rij, doe } = require('../database');
const instellingen = require('../instellingen');
const { vandaag } = require('../admin/basis');
const Rechten = require('../admin/rechten');
const Bestanden = require('../admin/bestanden');
const Bibliotheek = require('../admin/bibliotheek');
const Pakket = require('./pakket');
const C = require('./catalogus');

const MAP = path.join(instellingen.hoofdmap, 'startcollectie'), herkomst = (map) => `startcollectie: ${map}`;

function pakketten() {
  let mappen = [];
  try { mappen = fs.readdirSync(MAP).filter((m) => fs.existsSync(path.join(MAP, m, 'pakket.json'))); } catch { /* er is geen startcollectie */ }
  return mappen.map((m) => ({ ...JSON.parse(fs.readFileSync(path.join(MAP, m, 'pakket.json'), 'utf8')), map: m })).sort((a, b) => a.nr - b.nr);
}
const alIngelezen = (map) => rij('SELECT id FROM bibliotheek WHERE herkomst = ?', herkomst(map));
const stand = () => pakketten().map((p) => ({ map: p.map, titel: p.titel, bestanden: p.bestanden.length, les: alIngelezen(p.map)?.id ?? null }));

// Leest één pakket in. Alles gaat langs dezelfde controles als wanneer je het zelf uploadt.
function leesIn(ik, p) {
  const upload = (pad, naam, doelgroep) => Bestanden.upload(ik, new URLSearchParams({ naam, doelgroep }), fs.readFileSync(path.join(MAP, p.map, pad))).id;
  const rollen = {}, bestanden = p.bestanden.map(({ naam, rol }) => { const id = upload(naam, naam, Pakket.ROLLEN[rol][1]); rollen[id] = rol; return id; });
  const voorbeelden = p.voorbeelden.map(({ bestand, tekst }) => ({ id: upload(path.join('voorbeelden', bestand), `${p.map}-${bestand}`, 'docent'), tekst }));
  const werk = { ...Bibliotheek.LEEG, vorm: 'pakket', bestanden, pakket: Pakket.lees({ ...p.pakket, rollen, voorbeelden }, bestanden) };
  const { id } = Bibliotheek.zetNieuw(ik, { titel: p.titel, categorie: Bibliotheek.eersteCategorie('Worksheets'), niveau: p.pakket.erk[0], werk, herkomst: herkomst(p.map) });
  C.aanbodVan(id);
  return id;
}
// De knop in het beheer: alles wat er nog niet is, komt erbij als concept
function leesAlles(ik) {
  const nieuw = pakketten().filter((p) => !alIngelezen(p.map));
  for (const p of nieuw) leesIn(ik, p);
  return { nieuw: nieuw.map((p) => p.titel) };
}

// Alleen in de testomgeving, en alleen de eerste keer: vijf lessen online, waarvan drie gratis.
function zetKlaar() {
  const [eigenaar] = instellingen.proef ? Rechten.eigenaren() : [], ik = eigenaar && { id: eigenaar, beheer: Rechten.laad({ id: eigenaar }) };
  if (!ik) return 0;
  const n = rij(`SELECT 1 FROM bibliotheek b WHERE ${Bibliotheek.IS_PAKKET}`) ? 0 : zetPakketten(ik);
  require('./collectie').zetKlaar(ik);   // de losse lessen van de website, op de achtergrond
  return n;
}
function zetPakketten(ik) {
  const alle = pakketten();
  for (const p of alle) {
    const id = leesIn(ik, p), b = rij('SELECT * FROM bibliotheek WHERE id = ?', id), werk = JSON.parse(b.werk);
    // Eerlijk erbij: dit is nog niet door de eigenaar nagekeken
    werk.pakket.nagekeken = { op: vandaag(), door: 'Voorlopige controle. De eigenaar kijkt nog na.' };
    const fout = Bibliotheek.keur(b.titel, werk, id).fout;
    if (fout.length) { console.log(`“${b.titel}” blijft een concept: ${fout[0]}`); continue; }
    doe('UPDATE bibliotheek SET werk = ? WHERE id = ?', JSON.stringify(werk), id);
    Bibliotheek.maakVersie(rij('SELECT * FROM bibliotheek WHERE id = ?', id), ik.id, 'Startcollectie voor de testomgeving');
    if (p.gratis) doe('UPDATE winkel_aanbod SET gratis = 1, plek = ? WHERE les_id = ?', p.nr, id);
  }
  return alle.length;
}

module.exports = { stand, leesAlles, zetKlaar, MAP };
