'use strict';

// Docentenbibliotheek: het kleine plaatje vooraan in de lijst.
//
// Grammar en Reading hebben al een foto op de website. In fotos/klein staat van elke foto een uitsnede van 128 bij 128 beeldpunten.
// Heeft een les geen foto, dan komt er een icoontje. We zoeken nooit een foto die er niets mee te maken heeft.

const fs = require('node:fs');
const path = require('node:path');
const { website } = require('../instellingen');

const lees = (pad) => JSON.parse(fs.readFileSync(path.join(website, pad), 'utf8'));
const ICOON = { Grammar: 'grammatica', Reading: 'lezen', Writing: 'schrijven', Speaking: 'spreken', Listening: 'luisteren', Vocabulary: 'woorden' };

// Bij welke les hoort welke foto? De sleutel is die van de les op het scherm, bijvoorbeeld grammar/a2/state-verbs.
let bak = null;
function kaart() {
  if (bak) return bak;
  bak = new Map();
  const zet = (sleutel, naam) => { if (fs.existsSync(path.join(website, 'fotos', 'klein', `${naam}.webp`))) bak.set(sleutel, `/fotos/klein/${naam}.webp`); };
  try { for (const n of lees('lessen/overzicht.json')) for (const g of n.groepen) for (const l of g.lessen) zet(`grammar/${n.map}/${l.id}`, `${n.naam.slice(0, 2).toLowerCase()}-${g.id}`); } catch { /* dan alleen icoontjes */ }
  try { for (const t of lees('teksten/overzicht.json').themas) if (t.foto) for (const niveau of Object.keys(t.lessen ?? {})) zet(`reading/${t.land}/${t.id}/${niveau}`, `lezen-${t.foto}`); } catch { /* dan alleen icoontjes */ }
  return bak;
}
// Geeft { foto } of { icoon }. Een lespakket heeft geen foto, wel een echte eerste dia. Daar laten we een stukje van zien.
function van(item) {
  const foto = item.p.oefening && kaart().get(item.p.oefening.sleutel);
  if (foto) return { foto };
  const dia = item.voorbeelden.find((v) => v.breed > v.hoog);
  return item.pakket && dia ? { foto: `/voorbeeld/${dia.id}` } : { icoon: ICOON[item.p.vaardigheden[0]] ?? 'werkblad' };
}

// Wie maakte de foto's? Alleen de foto's die de bibliotheek echt gebruikt.
function makers() {
  const uit = [];
  try { for (const r of fs.readFileSync(path.join(website, 'fotos', 'bronnen.txt'), 'utf8').split(/\r?\n/)) { const [bestand, maker, bron, adres] = r.split('|').map((x) => x.trim()); if (adres && fs.existsSync(path.join(website, 'fotos', 'klein', bestand))) uit.push({ naam: bestand.replace('.webp', ''), klein: `/fotos/klein/${bestand}`, maker, licentie: bron, adres }); } } catch { /* geen lijst */ }
  try { const { fotos } = lees('teksten/overzicht.json'); for (const [naam, f] of Object.entries(fotos ?? {})) if (fs.existsSync(path.join(website, 'fotos', 'klein', `lezen-${naam}.webp`))) uit.push({ naam: f.bijschrift, klein: `/fotos/klein/lezen-${naam}.webp`, maker: f.maker, licentie: f.licentie, licentieadres: f.licentieadres, adres: f.adres }); } catch { /* geen lijst */ }
  return uit;
}

module.exports = { van, makers };
