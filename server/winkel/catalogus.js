'use strict';

// Docentenbibliotheek: welke losse lessen en lespakketten staan er online, en wat laten we ervan zien?
//
// Alles op de website komt hiervandaan: de homepage, de kaarten, de filters, de lespagina, de prijzen en de zip.
// Verandert er iets in het beheer, dan klopt het dus overal tegelijk.

const { rij, rijen, doe } = require('../database');
const { IS_PAKKET } = require('../admin/bibliotheek');
const { nietGevonden } = require('../hulp');
const { mis } = require('../admin/basis');
const Pakket = require('./pakket');
const Instel = require('./instel');
const Keuring = require('./keuring');

// ---------- Een vast, leesbaar webadres ----------

const alsSlug = (titel) => String(titel).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '') || 'les';
const bezet = (slug, lesId) => Boolean(rij('SELECT 1 FROM winkel_aanbod WHERE slug = ? AND les_id <> ? UNION SELECT 1 FROM winkel_adressen WHERE slug = ? AND les_id <> ?', slug, lesId, slug, lesId));
function vrijeSlug(titel, lesId) { const basis = alsSlug(titel); for (let i = 1; ; i++) { const slug = i === 1 ? basis : `${basis}-${i}`; if (!bezet(slug, lesId)) return slug; } }

// Bij een losse les staat het niveau in het webadres, want sommige titels bestaan op meer niveaus: formal-letters-b1
const basisVoorSlug = (les) => { const p = JSON.parse(les.werk).pakket ?? {}, n = p.erk?.[0]; return Pakket.isLespakket(p) || !n || new RegExp(`\\b${n}\\b`, 'i').test(les.titel) ? les.titel : `${les.titel} ${n}`; };

// Elk materiaal krijgt één rij in het aanbod. Nieuw materiaal is altijd betaald, tot jij het gratis maakt.
function aanbodVan(lesId) {
  const er = rij('SELECT * FROM winkel_aanbod WHERE les_id = ?', lesId);
  if (er) return er;
  const les = rij(`SELECT b.titel, b.werk FROM bibliotheek b WHERE b.id = ? AND ${IS_PAKKET}`, lesId);
  if (!les) throw nietGevonden();
  doe('INSERT INTO winkel_aanbod (les_id, slug, gewijzigd) VALUES (?, ?, ?)', lesId, vrijeSlug(basisVoorSlug(les), lesId), Date.now());
  return rij('SELECT * FROM winkel_aanbod WHERE les_id = ?', lesId);
}
// Is de les nog nooit online geweest, dan mag het webadres nog mee veranderen met de titel. Daarna staat het vast.
function naPublicatie(lesId) {
  const a = aanbodVan(lesId);
  if (!a.online_op) doe('UPDATE winkel_aanbod SET online_op = ?, slug = ? WHERE les_id = ?', Instel.tijd(), vrijeSlug(basisVoorSlug(rij('SELECT titel, werk FROM bibliotheek WHERE id = ?', lesId)), lesId), lesId);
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

// Bij spreekopdrachten zeggen we preciezer wat het bestand is
const SPREEKNAAM = { les: { 'werkblad-pdf': 'Printblad voor twee' }, pakket: { 'werkblad-pdf': 'Alle spreekkaarten om te printen', 'werkblad-docx': 'Alle spreekkaarten om aan te passen' } };
const spreeksoort = (p) => (p.spreek ? 'les' : Pakket.isLespakket(p) && p.werkvormen.includes('Kort vertellen') ? 'pakket' : null);
const bestandInfo = (id, rollen, spreek = null) => {
  const b = Pakket.bestandRij(id);
  if (!b) return null;
  const { paginas, dias } = Pakket.kijkIn(b);
  return { id: b.id, naam: b.naam, soort: b.soort, grootte: b.grootte, afdruk: b.afdruk, voor: b.doelgroep, rol: rollen[id] ?? null, wat: SPREEKNAAM[spreek]?.[rollen[id]] ?? Pakket.ROLLEN[rollen[id]]?.[0] ?? '', paginas, dias, bewerkbaar: ['docx', 'pptx'].includes(b.soort) };
};
const maat = (id) => { const b = Pakket.bestandRij(id); return { breed: 800, hoog: 600, ...(b && Pakket.kijkIn(b).maat) }; };
// Wat in een versie zit, verandert nooit meer. Dat rekenen we dus één keer uit. De prijs en het webadres kunnen wel veranderen.
const vaste = new Map();
function vast(v) {
  if (vaste.has(v.id)) return vaste.get(v.id);
  const g = JSON.parse(v.gegevens), p = { ...Pakket.LEEG, ...g.pakket };
  const uit = { id: v.les_id, versie: v.id, nummer: v.nummer, titel: g.titel, p, bestanden: g.bestanden.map((id) => bestandInfo(id, p.rollen, spreeksoort(p))).filter(Boolean), voorbeelden: p.voorbeelden.map((x) => ({ ...x, ...maat(x.id) })), gewijzigd: v.gemaakt, duur: Pakket.totaleDuur(p), pakket: Pakket.isLespakket(p), taal: p.luister || p.spreek ? 'nl' : 'en' };   // "taal" is de taal van de titel, voor een schermlezer
  // Sommige titels bestaan op meer niveaus. Op een bestelling en in een bestandsnaam staat het niveau er daarom bij.
  uit.naam = uit.pakket || !p.erk.length || new RegExp(`\\b${p.erk[0]}\\b`).test(uit.titel) ? uit.titel : `${uit.titel} (${niveauVan(p)})`;
  if (v.id !== 'werk') { if (vaste.size > 5000) vaste.clear(); vaste.set(v.id, uit); }   // een werkversie verandert juist wel
  return uit;
}
// Welk plaatje hoort bij welk bestand? Dat kies je in het beheer. Koos je niets, dan zegt de tekst bij het plaatje het.
const PLAATJE = { dias: /powerpoint|\bdia\b/i, 'werkblad-pdf': /werkbladen|leesles|handout/i };
const plaatjeBij = (g, b, keuze) => (keuze === '' ? null : keuze ? g.voorbeelden.find((v) => v.id === keuze) : PLAATJE[b.rol] && g.voorbeelden.find((v) => PLAATJE[b.rol].test(v.tekst))) ?? null;
// Per bestand staat er wie het mag openen. De belangrijkste drie voor de website:
//   werkblad    de pdf die iedereen gratis mag openen, of null
//   extra       de bestanden die je krijgt als je de les koopt
//   teKoop      valt er los iets te kopen? Een les met alleen een gratis pdf verkopen we niet.
// Bij een spreekopdracht horen de twee rolkaarten bij het printblad. Er is dus maar één keuze: die van het printblad. De docentaanwijzingen
// op het scherm horen bij de les zelf. Die zijn alleen gratis als de hele les gratis is.
const KAART = ['rol-a', 'rol-b'];
function alsItem(v, aanbod, prijzen = Instel.standaard, regels = Keuring.regelsVan(v.les_id), goed = Keuring.isGoed) {
  const g = vast(v), gratis = aanbod.gratis === 1;
  // Een gratis pdf moet altijd voor leerlingen zijn en door de controle zijn gekomen. Klopt dat niet meer, dan gaat hij vanzelf weer dicht.
  const blad = g.p.spreek && g.bestanden.find((b) => b.rol === 'werkblad-pdf'), kan = (b) => (b.soort === 'pdf' && Pakket.isVeilig(b) && goed(b.afdruk)) || Boolean(g.p.luister && Keuring.isOpname(b));
  const bestanden = g.bestanden.map((b) => { const volgt = blad && KAART.includes(b.rol), keuze = regels.get(volgt ? blad.id : b.id)?.toegang, mag = keuze !== 'gratis' || (kan(b) && (!volgt || kan(blad))); return { ...b, toegang: mag ? keuze ?? Keuring.standaard(b, g.p) : 'los', voorbeeld: plaatjeBij(g, b, regels.get(b.id)?.voorbeeld) }; });
  const open = bestanden.filter((b) => b.soort === 'pdf' && Pakket.isVeilig(b) && (b.toegang === 'gratis' || (gratis && b.toegang === 'los'))), extra = bestanden.filter((b) => b.toegang === 'los');
  return { ...g, bestanden, werkblad: open.find((b) => b.rol === 'werkblad-pdf') ?? open[0] ?? null, open, extra, teKoop: !gratis && (extra.length > 0 || g.p.bevat.length > 0 || Boolean(blad && bestanden.find((b) => b.id === blad.id).toegang === 'gratis')), slug: aanbod.slug, gratis: aanbod.gratis === 1, plek: aanbod.plek, prijs: aanbod.gratis ? 0 : aanbod.prijs ?? prijzen(g.p), eigenPrijs: aanbod.prijs, ingetrokken: Boolean(aanbod.ingetrokken_op), intrekreden: aanbod.intrekreden, sinds: aanbod.online_op };
}
// Alles wat nu gepubliceerd is. We rekenen het pas opnieuw uit als er iets in de database is veranderd.
let bewaard = { merk: null, items: [], slug: new Map(), id: new Map(), versie: new Map(), plaat: new Set() };
// De voorbeeldweergave in het beheer: dezelfde pagina's, maar dan tellen de concepten mee. "werk" maakt in één keer een hele pagina. Er kan dus
// nooit een andere bezoeker tussendoor komen, en daarna is alles meteen weer zoals het was.
let concepten = null;
function metConcepten(items, werk) { concepten = items; try { return werk(); } finally { concepten = null; } }
const isVoorbeeldweergave = () => concepten !== null;
function online() { const echt = watOnlineStaat(); return concepten ? [...concepten, ...echt] : echt; }
function watOnlineStaat() {
  const merk = `${rij('SELECT total_changes() AS n').n}-${Math.floor(Instel.tijd() / 60000)}`;
  if (bewaard.merk === merk) return bewaard.items;
  const items = rijen(`SELECT v.*, a.slug, a.gratis, a.plek, a.prijs, a.online_op, a.ingetrokken_op, a.intrekreden FROM bibliotheek b JOIN bibliotheekversies v ON v.id = b.versie_id JOIN winkel_aanbod a ON a.les_id = b.id WHERE ${IS_PAKKET} AND b.status <> 'gearchiveerd' AND a.ingetrokken_op IS NULL ORDER BY a.online_op DESC, b.titel`);
  const les = Instel.prijs('les'), los = Instel.prijs('los'), regels = Keuring.alleRegels(), goede = Keuring.goede(), leeg = new Map();
  const alle = items.map((r) => alsItem(r, r, (p) => (Pakket.isLespakket(p) ? los : les), regels.get(r.les_id) ?? leeg, (afdruk) => goede.has(afdruk)));
  bewaard = { merk, items: alle, slug: new Map(alle.map((x) => [x.slug, x])), id: new Map(alle.map((x) => [x.id, x])), versie: new Map(alle.map((x) => [x.versie, x])), plaat: new Set(alle.flatMap((x) => x.p.voorbeelden.map((v) => v.id))) };
  return alle;
}
const opSlug = (slug) => (online(), bewaard.slug.get(slug) ?? null);
const opId = (id) => (online(), bewaard.id.get(id) ?? null);
const isVoorbeeld = (id) => (online(), bewaard.plaat.has(id));
const lessen = () => online().filter((x) => !x.pakket), pakketten = () => online().filter((x) => x.pakket);
// De les die bij een bron hoort, bijvoorbeeld grammar/a2/state-verbs. Zo blijven oude links naar een les werken.
const opBron = (sleutel) => { const r = rij('SELECT les_id FROM winkel_bronnen WHERE sleutel = ?', sleutel); return r ? opId(r.les_id) : null; };
// Welke losse lessen zitten er in een pakket, en in welke pakketten zit een losse les?
const bevat = (item) => (online(), item.p.bevat).map((id) => bewaard.versie.get(id) ?? versie(id)).filter(Boolean);
const ookIn = (item) => pakketten().filter((x) => x.p.bevat.some((id) => id === item.versie || versie(id)?.id === item.id));
const metGratis = () => online().filter((x) => x.gratis || x.werkblad);   // er is iets gratis bij, al is het maar één werkblad
const gratisLessen = () => online().filter((x) => x.gratis).sort((a, b) => a.plek - b.plek || a.titel.localeCompare(b.titel));
// Een versie die iemand kocht. Die blijft te downloaden, ook als er een nieuwe versie is of als de les uit de winkel is.
function versie(id) { const v = rij('SELECT * FROM bibliotheekversies WHERE id = ?', String(id ?? '')), a = v && rij('SELECT * FROM winkel_aanbod WHERE les_id = ?', v.les_id); return v && a ? alsItem(v, a) : null; }

const lijstje = (delen) => delen.length < 2 ? delen.join('') : `${delen.slice(0, -1).join(', ')} en ${delen.at(-1)}`;
// "vmbo-kb, klas 3" of "ISK en vmbo-gl/tl, klas 1 en 2"
const VMBO = { 'vmbo-bb,vmbo-kb': 'vmbo basis/kader', 'vmbo-bb,vmbo-kb,vmbo-gt': 'vmbo' };
const scholen = (p) => ((p.luister || p.spreek || p.werkvormen.includes('Kort vertellen')) && VMBO[p.schoolsoorten.join()]) || lijstje(p.schoolsoorten.map((s) => Pakket.KORT[s]));
const voorWie = (p) => [scholen(p), p.leerjaren.length && `klas ${lijstje(p.leerjaren.map(String))}`].filter(Boolean).join(', ');
const hoeLang = (p) => (!p.duur ? '' : p.lessen > 1 ? `${p.lessen} lessen van ${p.duur} minuten` : `${p.duur} minuten`);
const niveauVan = (p) => (p.erk.length > 1 ? `${p.erk[0]}–${p.erk.at(-1)}` : p.erk[0] ?? '');
const NAAM = { pdf: 'pdf', docx: 'Word', pptx: 'PowerPoint', mp3: 'audio', png: 'afbeelding', jpg: 'afbeelding' };
const types = (bestanden) => [...new Set(bestanden.map((b) => NAAM[b.soort]))];
const klok = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };   // 134879 wordt 2:15
const mb = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1000))} kB`);

// Voor het venster "Les publiceren" in het beheer
function wieZietDit(lesId) {
  const a = aanbodVan(lesId), p = JSON.parse(rij('SELECT werk FROM bibliotheek WHERE id = ?', lesId).werk).pakket, geld = Instel.euro(a.prijs ?? Instel.standaard(p)), wat = Pakket.woorden(p), zicht = Instel.isBibliotheek() ? 'Iedereen op internet ziet de lespagina en de voorbeeldplaatjes.' : 'De docentenbibliotheek staat nu uit. Bezoekers zien dit pas als je die aanzet.';
  if (a.gratis) return `${zicht} ${wat.Deze} is gratis: iedereen kan alle bestanden downloaden, ook het antwoordmodel.`;
  const regels = Keuring.regelsVan(lesId), nu = JSON.parse(rij('SELECT werk FROM bibliotheek WHERE id = ?', lesId).werk).bestanden, vrij = nu.filter((id) => regels.get(id)?.toegang === 'gratis').map((id) => Pakket.bestandRij(id)?.naam);
  // Zat er een gratis werkblad in dat nu is vervangen? Het nieuwe bestand is dan nog niet gratis. Dat zeggen we erbij.
  const online_ = opId(lesId), weg = online_?.bestanden.filter((b) => b.toegang === 'gratis' && !nu.includes(b.id)) ?? [];
  if (p.spreek && vrij.length) return `${zicht} Gratis voor iedereen: de hele leerlingopdracht, met het printblad en de kaarten voor rol A en rol B. De docentaanwijzingen kosten ${geld}, of horen bij het maandabonnement van ${Instel.euro(Instel.prijs('maand'))}.`;
  return `${zicht} ${vrij.length ? `Gratis voor iedereen: ${lijstje(vrij)}. De andere bestanden` : 'De bestanden zelf'} kosten ${geld}, of horen bij het maandabonnement van ${Instel.euro(Instel.prijs('maand'))}.${weg.length ? ` Let op: ${lijstje(weg.map((b) => b.naam))} was gratis en zit niet meer in deze versie. Een nieuw bestand is niet vanzelf gratis: dat kies je bij het tabblad Bestanden.` : ''}${p.luister && nu.some((id) => p.rollen[id] === 'audio' && [undefined, null, 'intern'].includes(regels.get(id)?.toegang)) ? ' Let op: de opname staat nog op “Intern”. Bezoekers kunnen hem dan niet horen. Wie hem mag horen, kies je bij het tabblad Bestanden.' : ''}`;
}

module.exports = { metConcepten, isVoorbeeldweergave, klok, alsItem, alsSlug, aanbodVan, naPublicatie, zetSlug, nieuwAdres, online, opSlug, opId, opBron, isVoorbeeld, lessen, pakketten, bevat, ookIn, gratisLessen, metGratis, versie, voorWie, hoeLang, niveauVan, types, NAAM, mb, wieZietDit, lijstje };
