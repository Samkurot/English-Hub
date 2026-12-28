'use strict';

// Docentenbibliotheek: de bestaande lessen van de website inlezen.
//
// De lessen op de website blijven precies zoals ze zijn. We maken er een les in de bibliotheek bij, met een eigen kopie van
// de bestanden. Die kopie staat naast de database, nooit in een map van de website.
//
//   - Elke bron heeft een vaste sleutel. Lees je de collectie nog een keer in, dan komt er geen enkele les dubbel in.
//   - Is een bron veranderd? Dan krijgt dezelfde les een nieuwe werkversie. Wat al is gepubliceerd of verkocht, blijft zoals het was.
//   - In de testomgeving staan de lessen meteen online. Op een echte server komen ze binnen als concept.
//
// Sommige bestanden maken we van tevoren klaar, omdat een server dat niet zelf kan. Die staan in <map met gegevens>/collectie:
//   voorbeelden/   plaatjes van echte bladzijden en dia's     leerling/   de handouts van Writing zonder antwoorden

const fs = require('node:fs');
const path = require('node:path');
const { rij, rijen, doe, samen } = require('../database');
const { nu } = require('../hulp');
const instellingen = require('../instellingen');
const { tel } = require('../admin/basis');
const { leg } = require('../admin/logboek');
const Bestanden = require('../admin/bestanden');
const Bibliotheek = require('../admin/bibliotheek');
const Bronnen = require('./bronnen');
const Pakket = require('./pakket');
const C = require('./catalogus');

const MAP = path.join(instellingen.hoofdmap, 'collectie');
let klaargezet = null;
const lijstje = () => { if (!klaargezet) try { klaargezet = JSON.parse(fs.readFileSync(path.join(MAP, 'collectie.json'), 'utf8')); } catch { klaargezet = {}; } return klaargezet; };
const vergeet = () => { klaargezet = null; Bronnen.vergeet(); };
const extra = (naam) => { try { return fs.readFileSync(path.join(MAP, naam)); } catch { return null; } };

// ==================== DE BESTANDEN VAN ÉÉN LES ====================

// Een nette naam voor een bestand: "To be, negative (A1) - Worksheets.pdf"
const naamDeel = (titel) => titel.replace(/\s*:\s*/g, ', ').replace(/…/g, '...').replace(/[/\\]/g, '-').replace(/[?*"<>|“”]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const bestandsnaam = (b, wat) => `${naamDeel(b.titel)} (${b.erk}) - ${wat}`;

// Hoort wat er klaarstaat nog bij deze bron? Is de bron daarna veranderd, dan gebruiken we het niet: dan laat het iets anders zien dan je krijgt.
const klopt = (b) => { const v = lijstje()[b.sleutel]; return Boolean(v) && Object.entries(v.van).every(([pad, merk]) => Bronnen.is(pad) && Bronnen.afdrukVan(pad) === merk); };
function bestandenVan(b) {
  const uit = [], mist = [];
  for (const x of b.bestanden) {
    try {
      let inhoud;
      if (x.maak === 'leerling' && b.collectie === 'writing') { inhoud = klopt(b) ? extra(`leerling/${b.module}.${x.naam.split('.').pop()}`) : null; if (!inhoud) { mist.push('de leerlingversie zonder antwoorden'); continue; } }
      else { inhoud = fs.readFileSync(Bronnen.op(x.pad)); if (x.maak === 'leerling') inhoud = Bronnen.knipLeerling(inhoud, `${b.titel} (${b.erk}): worksheets`); }
      uit.push({ sleutel: `${x.rol}:${x.naam}`, rol: x.rol, naam: bestandsnaam(b, x.naam), inhoud });
    } catch (fout) { mist.push(`${x.naam}: ${fout.code === 'ENOENT' ? 'dit bestand is er niet' : fout.message}`); }
  }
  return { bestanden: uit, mist };
}
// De plaatjes die bij deze les zijn klaargezet
function voorbeeldenVan(b) {
  const v = lijstje()[b.sleutel];
  if (!v) return { platen: [], mist: ['de voorbeeldplaatjes'] };
  if (!klopt(b)) return { platen: [], mist: ['de voorbeeldplaatjes horen bij een oudere versie van deze les'] };
  const platen = v.platen.map((p, i) => ({ sleutel: `voorbeeld:${i + 1}`, naam: `${b.sleutel.replaceAll('/', '-')}-${i + 1}.jpg`, tekst: p.tekst, inhoud: extra(`voorbeelden/${p.bestand}`) }));
  return platen.every((p) => p.inhoud) ? { platen, mist: [] } : { platen: platen.filter((p) => p.inhoud), mist: ['een deel van de voorbeeldplaatjes'] };
}
// De les op het scherm. We bewaren de vragen bij de versie. Verandert de website later, dan houdt een koper de les die is gekocht.
function oefeningVan(b) {
  if (!b.adres) return null;
  const extraJson = b.collectie === 'writing' ? [`schrijven/${b.erk.toLowerCase()}/tekstsoorten.json`] : [], data = {};
  for (const pad of [...b.json, ...extraJson]) if (Bronnen.is(pad)) data[pad] = Bestanden.bewaarInhoud(fs.readFileSync(Bronnen.op(pad)));
  return { sleutel: b.sleutel, start: b.adres, data };
}


// ==================== EEN LES INLEZEN ====================

const bronRij = (sleutel) => rij('SELECT * FROM winkel_bronnen WHERE sleutel = ?', sleutel);
const CATEGORIE = { grammar: 'Grammar', reading: 'Reading & Citizenship', writing: 'Writing Academy', c1c2: 'Exam preparation', listening: 'Listening', speaking: 'Speaking' };

// Zet de bestanden van een bron in de bibliotheek. "had" is wat er de vorige keer is gemaakt: dan wordt iets nieuws een nieuwe versie daarvan.
function bewaarBestanden(ik, delen, platen, had = {}) {
  const na = {}, rollen = {}, ids = [], voorbeelden = [], groep = (id) => (id ? rij('SELECT groep_id FROM bestanden WHERE id = ?', id)?.groep_id ?? null : null);
  for (const d of delen) { const { id } = Bestanden.neem(ik, { naam: d.naam, doelgroep: Pakket.ROLLEN[d.rol][1], inhoud: d.inhoud, groep: groep(had[d.sleutel]) }); na[d.sleutel] = id; rollen[id] = d.rol; ids.push(id); }
  for (const p of platen) { const { id } = Bestanden.neem(ik, { naam: p.naam, doelgroep: 'docent', inhoud: p.inhoud, groep: groep(had[p.sleutel]) }); na[p.sleutel] = id; voorbeelden.push({ id, tekst: p.tekst }); }
  return { na, rollen, ids, voorbeelden };
}
// Maakt een nieuwe les, of een nieuwe werkversie van een les die er al was. Dit gebruiken ook de lessen uit de startset.
function zetLes(ik, { sleutel, collectie, afdruk, titel, erk, delen, platen, gegevens, oefening = null, luister = null, spreek = null, herkomst, online = false, notitie = 'Ingelezen uit de bron' }) {
  return samen(() => {
    const er = bronRij(sleutel), oud = er && rij('SELECT * FROM bibliotheek WHERE id = ?', er.les_id), had = er ? JSON.parse(er.bestanden) : {};
    const { na, rollen, ids, voorbeelden } = bewaarBestanden(ik, delen, platen, had);
    let id = oud?.id, gedaan = 'nieuw';
    if (oud) {
      // De teksten die de eigenaar in het beheer heeft veranderd, blijven staan. Alleen de bestanden, de oefening en het puntentotaal komen opnieuw uit de bron.
      const werk = JSON.parse(oud.werk), eigen = werk.bestanden.filter((x) => !Object.values(had).includes(x)), p = werk.pakket;
      werk.bestanden = [...ids, ...eigen];
      werk.pakket = Pakket.lees({ ...p, rollen: { ...Object.fromEntries(eigen.map((x) => [x, p.rollen[x]])), ...rollen }, voorbeelden: platen.length ? voorbeelden : p.voorbeelden, punten: gegevens.punten, oefening, ...(spreek && { spreek }), nagekeken: { op: null, door: '' } }, werk.bestanden);
      doe('UPDATE bibliotheek SET werk = ?, gewijzigd = ?, revisie = revisie + 1 WHERE id = ?', JSON.stringify(werk), nu(), id);
      gedaan = 'veranderd';
      leg(ik, { handeling: 'nieuwe werkversie uit een veranderde bron', soort: 'les', id, na: { bron: sleutel } });
    } else {
      const werk = { ...Bibliotheek.LEEG, vorm: 'pakket', bestanden: ids, pakket: Pakket.lees({ ...gegevens, rollen, voorbeelden, oefening, luister, spreek }, ids) };
      ({ id } = Bibliotheek.zetNieuw(ik, { titel, categorie: Bibliotheek.eersteCategorie(CATEGORIE[collectie]), niveau: erk, werk, herkomst }));
      C.aanbodVan(id);
      if (online) Bibliotheek.maakVersie(rij('SELECT * FROM bibliotheek WHERE id = ?', id), ik.id, notitie);
    }
    doe('INSERT INTO winkel_bronnen (sleutel, collectie, les_id, afdruk, bestanden, gemaakt, gezien) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (sleutel) DO UPDATE SET afdruk = excluded.afdruk, bestanden = excluded.bestanden, gezien = excluded.gezien', sleutel, collectie, id, afdruk, JSON.stringify(na), nu(), nu());
    return { id, gedaan };
  });
}
// Zet er alleen bij wat we van deze les nog nooit hebben ingelezen, zoals een voorbeeldplaatje dat later is gemaakt. Wat er al staat, blijft precies zo.
// Haalde de eigenaar zelf een bestand weg? Dan komt het niet terug, want dat hadden we al een keer ingelezen.
function vulAan(ik, sleutel, delen, platen, notitie) {
  return samen(() => {
    const er = bronRij(sleutel), les = rij('SELECT * FROM bibliotheek WHERE id = ?', er.les_id), had = JSON.parse(er.bestanden), nieuw = (x) => !Object.hasOwn(had, x.sleutel), erbij = { delen: delen.filter(nieuw), platen: platen.filter(nieuw) };
    if (!erbij.delen.length && !erbij.platen.length) return 0;
    const { na, rollen, ids, voorbeelden } = bewaarBestanden(ik, erbij.delen, erbij.platen), werk = JSON.parse(les.werk), p = werk.pakket;
    werk.bestanden = [...werk.bestanden, ...ids];
    werk.pakket = Pakket.lees({ ...p, rollen: { ...p.rollen, ...rollen }, voorbeelden: [...p.voorbeelden, ...voorbeelden] }, werk.bestanden);
    doe('UPDATE bibliotheek SET werk = ?, gewijzigd = ?, revisie = revisie + 1 WHERE id = ?', JSON.stringify(werk), nu(), les.id);
    doe('UPDATE winkel_bronnen SET bestanden = ?, gezien = ? WHERE sleutel = ?', JSON.stringify({ ...had, ...na }), nu(), sleutel);
    leg(ik, { handeling: notitie, soort: 'les', id: les.id, na: { bron: sleutel, bestanden: ids.length + voorbeelden.length } });
    return ids.length + voorbeelden.length;
  });
}
// Voorbeelden en leerlingversies die er de vorige keer nog niet waren, horen ook bij de afdruk. Zet je ze later klaar, dan komen ze er vanzelf bij.
const merkVan = (b) => { const v = lijstje()[b.sleutel]; return `${Bronnen.afdruk(b)}${v && klopt(b) ? `+${v.platen.length}${b.collectie === 'writing' ? '+l' : ''}` : ''}`; };

function leesLes(ik, b, { online = false } = {}) {
  const merk = merkVan(b), er = bronRij(b.sleutel);
  if (er?.afdruk === merk) { doe('UPDATE winkel_bronnen SET gezien = ? WHERE sleutel = ?', nu(), b.sleutel); return { gedaan: 'zelfde', id: er.les_id }; }
  // Had je van deze les al zelf een concept gemaakt met "Bestaand materiaal"? Dan hoort dat concept bij deze bron. We veranderen er niets aan.
  const herkomst = `website: ${b.sleutel}`, zelf = !er && rij('SELECT id FROM bibliotheek WHERE herkomst = ?', herkomst);
  if (zelf) { doe("INSERT INTO winkel_bronnen (sleutel, collectie, les_id, afdruk, bestanden, gemaakt, gezien) VALUES (?, ?, ?, ?, '{}', ?, ?)", b.sleutel, b.collectie, zelf.id, merk, nu(), nu()); return { gedaan: 'zelfde', id: zelf.id }; }
  const { bestanden, mist } = bestandenVan(b), { platen } = voorbeeldenVan(b);
  if (!bestanden.length) return { gedaan: 'fout', fout: mist[0] ?? 'er zijn geen bestanden' };
  const uit = zetLes(ik, { sleutel: b.sleutel, collectie: b.collectie, afdruk: merk, titel: b.titel, erk: b.erk, delen: bestanden, platen, gegevens: Bronnen.gegevens(b), oefening: oefeningVan(b), herkomst, online });
  return mist.length ? { ...uit, mist } : uit;
}


// ==================== DE HELE COLLECTIE, OP DE ACHTERGROND ====================

// Het inlezen duurt een paar minuten. De server blijft intussen gewoon werken: na elke les krijgt hij even de beurt.
const stand = { bezig: false, collectie: null, gedaan: 0, totaal: 0, nieuw: 0, veranderd: 0, zelfde: 0, fouten: [], begonnen: null, klaar: null };
const even = () => new Promise((r) => setTimeout(r, 4));
async function leesCollectie(ik, collecties, { online = false, vertel = () => {} } = {}) {
  if (stand.bezig) return stand;
  vergeet();
  const lijst = Bronnen.alle().filter((b) => collecties.includes(b.collectie));
  Object.assign(stand, { bezig: true, collectie: collecties.length === 1 ? collecties[0] : 'alles', gedaan: 0, totaal: lijst.length, nieuw: 0, veranderd: 0, zelfde: 0, fouten: [], begonnen: nu(), klaar: null });
  try {
    for (const b of lijst) {
      try { const uit = leesLes(ik, b, { online }); if (uit.gedaan === 'fout') stand.fouten.push({ sleutel: b.sleutel, fout: uit.fout }); else stand[uit.gedaan]++; } catch (fout) { stand.fouten.push({ sleutel: b.sleutel, fout: String(fout.nl ?? fout.message).slice(0, 200) }); }
      stand.gedaan++;
      if (stand.gedaan % 50 === 0) vertel(stand);
      await even();
      while (require('../database').db.isTransaction) await even();
    }
    leg(ik, { handeling: 'collectie ingelezen', soort: 'winkel', id: stand.collectie, na: { nieuw: stand.nieuw, veranderd: stand.veranderd, zelfde: stand.zelfde, fouten: stand.fouten.length } });
  } finally { Object.assign(stand, { bezig: false, klaar: nu() }); }
  return stand;
}
const WEBSITE = ['grammar', 'reading', 'writing'];
// In de testomgeving komt de collectie er bij de eerste start vanzelf in. Bij een tweede start gebeurt er niets meer, want alles is er al.
function zetKlaar(ik) {
  if (!instellingen.proef || instellingen.database === ':memory:' || !ik) return null;
  const er = rij("SELECT COUNT(*) AS n FROM winkel_bronnen WHERE collectie IN ('grammar', 'reading', 'writing')").n, verwacht = Bronnen.alle().length;
  if (er >= verwacht) return null;
  console.log(`  De ${verwacht} lessen van de website worden ingelezen. Dit duurt een paar minuten. Je kunt intussen gewoon verder.`);
  return leesCollectie(ik, WEBSITE, { online: true, vertel: (s) => console.log(`  Lessen ingelezen: ${s.gedaan} van ${s.totaal}`) }).then((s) => console.log(`  Klaar: ${tel(s.nieuw, 'les', 'lessen')} erbij${s.fouten.length ? `, ${s.fouten.length} niet gelukt` : ''}.`)).catch((fout) => console.error(`Collectie inlezen: ${fout.message}`));
}

module.exports = { MAP, WEBSITE, klaar: (sleutel) => lijstje()[sleutel] ?? null, extra, stand, leesLes, zetLes, vulAan, leesCollectie, zetKlaar, bestandenVan, voorbeeldenVan, bronRij, naamDeel, vergeet, merkVan };
