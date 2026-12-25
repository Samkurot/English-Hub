'use strict';

// Docentenbibliotheek: welke lespakketten staan er online, en wat laten we ervan zien?
//
// Alles op de website komt hiervandaan: de homepage, de kaarten, de filters, de lespagina, de prijzen en de zip.
// Verandert er iets in het beheer, dan klopt het dus overal tegelijk.

const { rij, rijen, doe } = require('../database');
const { IS_PAKKET } = require('../admin/bibliotheek');
const { nietGevonden } = require('../hulp');
const { mis } = require('../admin/basis');
const Pakket = require('./pakket');
const Instel = require('./instel');

// ---------- Een vast, leesbaar webadres ----------

const alsSlug = (titel) => String(titel).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '') || 'les';
const bezet = (slug, lesId) => Boolean(rij('SELECT 1 FROM winkel_aanbod WHERE slug = ? AND les_id <> ? UNION SELECT 1 FROM winkel_adressen WHERE slug = ? AND les_id <> ?', slug, lesId, slug, lesId));
function vrijeSlug(titel, lesId) { const basis = alsSlug(titel); for (let i = 1; ; i++) { const slug = i === 1 ? basis : `${basis}-${i}`; if (!bezet(slug, lesId)) return slug; } }

// Elk lespakket krijgt één rij in het aanbod. Nieuw materiaal is altijd betaald, tot jij het gratis maakt.
function aanbodVan(lesId) {
  const er = rij('SELECT * FROM winkel_aanbod WHERE les_id = ?', lesId);
  if (er) return er;
  const les = rij(`SELECT b.titel FROM bibliotheek b WHERE b.id = ? AND ${IS_PAKKET}`, lesId);
  if (!les) throw nietGevonden();
  doe('INSERT INTO winkel_aanbod (les_id, slug, gewijzigd) VALUES (?, ?, ?)', lesId, vrijeSlug(les.titel, lesId), Date.now());
  return rij('SELECT * FROM winkel_aanbod WHERE les_id = ?', lesId);
}
// Is de les nog nooit online geweest, dan mag het webadres nog mee veranderen met de titel. Daarna staat het vast.
function naPublicatie(lesId) {
  const a = aanbodVan(lesId);
  if (!a.online_op) doe('UPDATE winkel_aanbod SET online_op = ?, slug = ? WHERE les_id = ?', Instel.tijd(), vrijeSlug(rij('SELECT titel FROM bibliotheek WHERE id = ?', lesId).titel, lesId), lesId);
}
function zetSlug(lesId, slug) {
  const oud = aanbodVan(lesId), nieuw = alsSlug(slug);
  if (nieuw === oud.slug) return;
  if (bezet(nieuw, lesId)) throw mis('Dit webadres is al in gebruik.');
  if (oud.online_op) doe('INSERT OR IGNORE INTO winkel_adressen (slug, les_id) VALUES (?, ?)', oud.slug, lesId);
  doe('DELETE FROM winkel_adressen WHERE slug = ? AND les_id = ?', nieuw, lesId);
  doe('UPDATE winkel_aanbod SET slug = ? WHERE les_id = ?', nieuw, lesId);
}
const nieuwAdres = (slug) => rij('SELECT a.slug FROM winkel_adressen x JOIN winkel_aanbod a ON a.les_id = x.les_id WHERE x.slug = ?', slug)?.slug ?? null;


// ==================== VAN EEN VERSIE NAAR WAT JE LAAT ZIEN ====================

const bestandInfo = (id, rollen) => {
  const b = Pakket.bestandRij(id);
  if (!b) return null;
  const { paginas, dias } = Pakket.kijkIn(b);
  return { id: b.id, naam: b.naam, soort: b.soort, grootte: b.grootte, voor: b.doelgroep, rol: rollen[id] ?? null, wat: Pakket.ROLLEN[rollen[id]]?.[0] ?? '', paginas, dias, bewerkbaar: ['docx', 'pptx'].includes(b.soort) };
};
// Hoe groot is een plaatje? Dan houdt de pagina alvast ruimte vrij en verspringt er niets.
const maten = new Map();
function maat(id) {
  if (maten.has(id)) return maten.get(id);
  const r = Pakket.bestandRij(id), b = r && require('../admin/bestanden').lees(r.afdruk);
  let uit = { breed: 800, hoog: 600 };
  if (b && r.soort === 'png') uit = { breed: b.readUInt32BE(16), hoog: b.readUInt32BE(20) };
  else if (b) for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) break; if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) { uit = { breed: b.readUInt16BE(i + 7), hoog: b.readUInt16BE(i + 5) }; break; } i += 2 + b.readUInt16BE(i + 2); }
  maten.set(id, uit);
  return uit;
}
function alsItem(v, aanbod) {
  const g = JSON.parse(v.gegevens), p = { ...Pakket.LEEG, ...g.pakket };
  return {
    id: v.les_id, versie: v.id, nummer: v.nummer, titel: g.titel, p, bestanden: g.bestanden.map((id) => bestandInfo(id, p.rollen)).filter(Boolean), slug: aanbod.slug, gratis: aanbod.gratis === 1, plek: aanbod.plek,
    prijs: aanbod.gratis ? 0 : aanbod.prijs ?? Instel.prijs('los'), eigenPrijs: aanbod.prijs, ingetrokken: Boolean(aanbod.ingetrokken_op), intrekreden: aanbod.intrekreden, sinds: aanbod.online_op, voorbeelden: p.voorbeelden.map((x) => ({ ...x, ...maat(x.id) })), gewijzigd: v.gemaakt, duur: Pakket.totaleDuur(p),
  };
}
// Alles wat nu gepubliceerd is. We rekenen het pas opnieuw uit als er iets in de database is veranderd.
let bewaard = { merk: null, items: [] };
function online() {
  const merk = `${rij('SELECT total_changes() AS n').n}-${Math.floor(Instel.tijd() / 60000)}`;
  if (bewaard.merk === merk) return bewaard.items;
  const items = rijen(`SELECT v.*, a.slug, a.gratis, a.plek, a.prijs, a.online_op, a.ingetrokken_op, a.intrekreden FROM bibliotheek b JOIN bibliotheekversies v ON v.id = b.versie_id JOIN winkel_aanbod a ON a.les_id = b.id WHERE ${IS_PAKKET} AND b.status <> 'gearchiveerd' AND a.ingetrokken_op IS NULL ORDER BY a.online_op DESC, b.titel`).map((r) => alsItem(r, r));
  bewaard = { merk, items };
  return items;
}
const opSlug = (slug) => online().find((x) => x.slug === slug) ?? null;
const opId = (id) => online().find((x) => x.id === id) ?? null;
const gratisLessen = () => online().filter((x) => x.gratis).sort((a, b) => a.plek - b.plek || a.titel.localeCompare(b.titel));
// Een versie die iemand kocht. Die blijft te downloaden, ook als er een nieuwe versie is of als de les uit de winkel is.
function versie(id) { const v = rij('SELECT * FROM bibliotheekversies WHERE id = ?', String(id ?? '')), a = v && rij('SELECT * FROM winkel_aanbod WHERE les_id = ?', v.les_id); return v && a ? alsItem(v, a) : null; }

const lijstje = (delen) => delen.length < 2 ? delen.join('') : `${delen.slice(0, -1).join(', ')} en ${delen.at(-1)}`;
// "vmbo-kb, klas 3" of "ISK en vmbo-gl/tl, klas 1 en 2"
const voorWie = (p) => [lijstje(p.schoolsoorten.map((s) => Pakket.KORT[s])), p.leerjaren.length && `klas ${lijstje(p.leerjaren.map(String))}`].filter(Boolean).join(', ');
const hoeLang = (p) => (!p.duur ? '' : p.lessen > 1 ? `${p.lessen} lessen van ${p.duur} minuten` : `${p.duur} minuten`);
const niveauVan = (p) => (p.erk.length > 1 ? `${p.erk[0]}–${p.erk.at(-1)}` : p.erk[0] ?? '');
const NAAM = { pdf: 'pdf', docx: 'Word', pptx: 'PowerPoint', mp3: 'audio', png: 'afbeelding', jpg: 'afbeelding' };
const types = (bestanden) => [...new Set(bestanden.map((b) => NAAM[b.soort]))];
const mb = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1000))} kB`);

// Voor het venster "Les publiceren" in het beheer
function wieZietDit(lesId) {
  const a = aanbodVan(lesId), geld = Instel.euro(a.prijs ?? Instel.prijs('los')), zicht = Instel.isBibliotheek() ? 'Iedereen op internet ziet de lespagina en de voorbeeldplaatjes.' : 'De docentenbibliotheek staat nu uit. Bezoekers zien dit pas als je die aanzet.';
  return a.gratis ? `${zicht} Dit pakket is gratis: iedereen kan alle bestanden downloaden, ook het antwoordmodel.` : `${zicht} De bestanden zelf kosten ${geld}, of horen bij het maandabonnement van ${Instel.euro(Instel.prijs('maand'))}.`;
}

module.exports = { alsItem, alsSlug, aanbodVan, naPublicatie, zetSlug, nieuwAdres, online, opSlug, opId, gratisLessen, versie, voorWie, hoeLang, niveauVan, types, NAAM, mb, wieZietDit, lijstje };
