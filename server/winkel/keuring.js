'use strict';

// Docentenbibliotheek: de uitslagen van de pdf-controle (pdfkeur.js), en de keuze per bestand wie het mag openen.
//
//   gratis       iedereen mag dit openen. Dat kan alleen bij een pdf voor leerlingen die door de controle komt, en bij de opname van een luisterles.
//   los          voor wie de les of het pakket kocht, en voor abonnees
//   abonnement   alleen voor abonnees
//   intern       voor niemand op de website, bijvoorbeeld een toets die geheim moet blijven

const { rij, rijen, doe } = require('../database');
const { nu } = require('../hulp');
const Bestanden = require('../admin/bestanden');
const Pakket = require('./pakket');
const Keur = require('./pdfkeur');

const TOEGANG = { gratis: 'Gratis leerling-pdf', los: 'Los gekocht of abonnement', abonnement: 'Alleen abonnement', intern: 'Intern' };

// De opname van een luisterles is geluid voor leerlingen. Daar hoeft geen pdf-controle bij, dus de eigenaar mag hem zelf gratis maken.
const isOpname = (b) => b.soort === 'mp3' && b.rol === 'audio' && Pakket.isVeilig(b);
// Wat geldt er zolang de eigenaar niets koos? Een bestand hoort dan bij het docentpakket. Alleen de opname van een luisterles blijft intern.
const standaard = (b, p) => (p?.luister && b.soort === 'mp3' && b.rol === 'audio' ? 'intern' : 'los');

const uitslag = (afdruk) => { const r = rij('SELECT * FROM winkel_pdfkeuring WHERE afdruk = ? AND regels = ?', afdruk, Keur.REGELS); return r ? { ...JSON.parse(r.uitslag), op: r.op } : null; };
const goede = () => new Set(rijen('SELECT afdruk FROM winkel_pdfkeuring WHERE goed = 1 AND regels = ?', Keur.REGELS).map((r) => r.afdruk));
const isGoed = (afdruk) => Boolean(rij('SELECT 1 FROM winkel_pdfkeuring WHERE afdruk = ? AND goed = 1 AND regels = ?', afdruk, Keur.REGELS));

// Kijkt één pdf na, en vergelijkt hem met de antwoordbestanden van dezelfde les. "les" is { bestanden: [id], rollen: { id: rol } }
function kijk(b, les) {
  const al = uitslag(b.afdruk);
  if (al) return al;
  const inhoud = Bestanden.lees(b.afdruk), anders = new Set();
  if (!inhoud) return { goed: false, soort: 'onbekend', paginas: null, docent: [], redenen: ['onleesbaar'], vondst: ['het bestand staat niet op de schijf'], titel: '' };
  for (const id of les?.bestanden ?? []) { const x = id !== b.id && ['antwoorden', 'handleiding', 'extra-docent'].includes(les.rollen[id]) ? Pakket.bestandRij(id) : null; if (x?.soort === 'pdf') { const d = Bestanden.lees(x.afdruk); if (d) for (const t of Keur.docentbladen(d)) anders.add(t); } }
  const uit = Keur.keur(inhoud, { anders });
  doe('INSERT INTO winkel_pdfkeuring (afdruk, regels, goed, uitslag, op) VALUES (?, ?, ?, ?, ?) ON CONFLICT (afdruk) DO UPDATE SET regels = excluded.regels, goed = excluded.goed, uitslag = excluded.uitslag, op = excluded.op', b.afdruk, Keur.REGELS, uit.goed ? 1 : 0, JSON.stringify(uit), nu());
  return { ...uit, op: nu() };
}
const redenen = (u) => (u?.redenen ?? []).map((r) => Keur.TEKST[r] ?? r);

// ---------- Alle pdf's nakijken, op de achtergrond ----------

// Eén pdf kost een deel van een seconde. Tussendoor krijgt de website steeds even de tijd om bezoekers te helpen.
const stand = { bezig: false, klaar: 0, totaal: 0 };
function teDoen() {
  const er = new Set(rijen('SELECT afdruk FROM winkel_pdfkeuring WHERE regels = ?', Keur.REGELS).map((r) => r.afdruk)), uit = new Map();
  for (const r of rijen("SELECT b.werk, v.gegevens FROM bibliotheek b LEFT JOIN bibliotheekversies v ON v.id = b.versie_id WHERE json_extract(b.werk, '$.vorm') = 'pakket' AND b.status <> 'gearchiveerd'")) for (const t of [r.werk, r.gegevens]) if (t) { const w = JSON.parse(t), les = { bestanden: w.bestanden ?? [], rollen: w.pakket?.rollen ?? {} }; for (const id of les.bestanden) { const b = Pakket.bestandRij(id); if (b?.soort === 'pdf' && b.doelgroep === 'leerling' && !er.has(b.afdruk) && !uit.has(b.afdruk)) uit.set(b.afdruk, { b, les }); } }
  return [...uit.values()];
}
function start() {
  if (stand.bezig) return stand;
  const rij_ = teDoen();
  if (!rij_.length) return stand;
  Object.assign(stand, { bezig: true, klaar: 0, totaal: rij_.length });
  const volgende = () => { const x = rij_.shift(); if (!x) { stand.bezig = false; return; } try { kijk(x.b, x.les); } catch (fout) { console.error(`Pdf nakijken: ${fout.message}`); } stand.klaar++; setTimeout(volgende, 60).unref(); };
  setTimeout(volgende, 20).unref();
  return stand;
}

// ---------- De keuze per bestand ----------

// Een lege toegang betekent: de eigenaar koos nog niets. Dan geldt "standaard" van hierboven, en mag een handeling voor een hele collectie het veranderen.

const regelsVan = (lesId) => new Map(rijen('SELECT * FROM winkel_bestandstoegang WHERE les_id = ?', lesId).map((r) => [r.bestand_id, r]));
const alleRegels = () => { const uit = new Map(); for (const r of rijen('SELECT * FROM winkel_bestandstoegang')) { if (!uit.has(r.les_id)) uit.set(r.les_id, new Map()); uit.get(r.les_id).set(r.bestand_id, r); } return uit; };
function zet(lesId, bestandId, { toegang, voorbeeld }, door) {
  const oud = rij('SELECT * FROM winkel_bestandstoegang WHERE les_id = ? AND bestand_id = ?', lesId, bestandId), nieuw = { toegang: toegang === undefined ? oud?.toegang ?? null : toegang, voorbeeld: voorbeeld === undefined ? oud?.voorbeeld ?? null : voorbeeld };
  doe('INSERT INTO winkel_bestandstoegang (les_id, bestand_id, toegang, voorbeeld, gewijzigd, door) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (les_id, bestand_id) DO UPDATE SET toegang = excluded.toegang, voorbeeld = excluded.voorbeeld, gewijzigd = excluded.gewijzigd, door = excluded.door', lesId, bestandId, nieuw.toegang, nieuw.voorbeeld, nu(), door);
}
// Kan dit bestand gratis? Geeft een lege tekst als het kan, en anders de reden.
const VOLGT = 'De kaarten voor rol A en rol B horen bij het printblad. Kies bij het printblad wie het mag openen. De twee kaarten doen dan vanzelf mee.';
function waaromNiet(b, les) {
  if (isOpname({ soort: b.soort, voor: b.doelgroep, rol: les.rollen[b.id] })) return les.p?.luister ? '' : 'Alleen de opname van een luisterles kan gratis.';
  if (b.soort !== 'pdf') return 'Alleen een pdf kan gratis. Een Word- of PowerPoint-bestand hoort bij het docentpakket.';
  if (!Pakket.isVeilig({ voor: b.doelgroep, rol: les.rollen[b.id] })) return 'Dit bestand is voor de docent. Alleen een leerling-pdf kan gratis.';
  const u = kijk(b, les);
  return u.goed ? '' : redenen(u).join(' ') || 'De controle van deze pdf is niet goed.';
}

module.exports = { TOEGANG, isOpname, standaard, uitslag, goede, isGoed, kijk, redenen, stand, start, teDoen, regelsVan, alleRegels, zet, waaromNiet, VOLGT };
