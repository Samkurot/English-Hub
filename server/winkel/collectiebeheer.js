'use strict';

// Docentenbibliotheek, beheer: "Collectie controleren".
//
// Klopt de verzameling losse lessen? We vergelijken drie dingen met elkaar:
//   1. de bron       wat er op de website of in de lesmap staat
//   2. de les        wat er in de bibliotheek staat
//   3. de telling    hoeveel lessen de eigenaar verwacht
//
// Alle aantallen komen uit de database en de mappen van nu. We verzinnen niets: ontbreekt er iets, dan staat dat er gewoon.
// Een handeling voor een hele collectie laat eerst zien wat er gebeurt, en is daarna terug te zetten.

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { rij, rijen, doe } = require('../database');
const { nietGevonden, nu } = require('../hulp');
const { proef, website } = require('../instellingen');
const { mis, veld, centen, tel, dag, vandaag, maakCsv } = require('../admin/basis');
const Rechten = require('../admin/rechten');
const { leg } = require('../admin/logboek');
const { voegToe } = require('../admin/handelingen');
const Bestanden = require('../admin/bestanden');
const Bibliotheek = require('../admin/bibliotheek');
const Bronnen = require('./bronnen');
const Collectie = require('./collectie');
const Startset = require('./startset');
const Luisterlessen = require('./luisterlessen');
const Spreeklessen = require('./spreeklessen');
const Oefening = require('./oefening');
const Pakket = require('./pakket');
const Instel = require('./instel');
const Keuring = require('./keuring');
const C = require('./catalogus');

// Deze lessen lees je in uit een eigen map. Ze staan dus niet op de website zelf.
const uitMap = (collectie) => Boolean(Bronnen.COLLECTIES[collectie]?.los);
const { euro } = Instel, NAMEN = Object.fromEntries(Object.entries(Bronnen.COLLECTIES).map(([s, c]) => [s, c.naam]));
const eis = (ik) => Rechten.eis(ik, 'winkel');
const PUNTEN = {
  nieuw: 'Nog niet in de bibliotheek', bron: 'Er ontbreekt iets in de bron', veranderd: 'De bron is veranderd', download: 'Probleem met een download', voorbeeld: 'Geen voorbeeldplaatjes', dubbel: 'Lijkt op een andere les',
  rechten: 'Rechten niet bevestigd', beoordelen: 'Inhoud nog niet nagekeken', punten: 'Geen puntentotaal bekend',
};
const STAND = { online: 'Online', wijziging: 'Online, met wijzigingen', concept: 'Concept', ingepland: 'Ingepland', ingetrokken: 'Ingetrokken', archief: 'In het archief', geen: 'Nog niet ingelezen' };


// ==================== ELKE LES, MET WAT ER NOG AANDACHT VRAAGT ====================

// Mogelijke doublures. Twee keer dezelfde lessen vergelijken heeft geen zin, dus we onthouden de uitkomst tot er iets wordt ingelezen.
let paren = null;
const doublures = () => (paren ??= Bronnen.doublures()).map((p) => ({ ...p, oordeel: rij('SELECT * FROM winkel_doublures WHERE paar = ?', p.paar) }));
const vergeet = () => { paren = null; Bronnen.vergeet(); };

// Het lespakket met alle spreekopdrachten is geen losse les. Dat telt hier dus niet mee.
const lesRijen = () => new Map(rijen('SELECT s.sleutel, s.collectie, s.afdruk AS merk, s.bestanden AS bron, s.gezien, b.*, v.nummer, a.slug, a.gratis, a.prijs, a.ingetrokken_op FROM winkel_bronnen s JOIN bibliotheek b ON b.id = s.les_id LEFT JOIN bibliotheekversies v ON v.id = b.versie_id LEFT JOIN winkel_aanbod a ON a.les_id = b.id WHERE s.collectie <> ?', Spreeklessen.BUNDEL).map((r) => [r.sleutel, r]));
const standVan = (b) => (!b ? 'geen' : b.status === 'gearchiveerd' ? 'archief' : b.ingetrokken_op ? 'ingetrokken' : b.status === 'gepubliceerd' ? (Bibliotheek.isVeranderd(b) ? 'wijziging' : 'online') : b.status === 'ingepland' ? 'ingepland' : 'concept');
// Staan de bestanden echt op de schijf, en gingen ze open bij de controle?
function stuk(werk) {
  const p = werk.pakket, uit = [];
  for (const id of [...werk.bestanden, ...p.voorbeelden.map((v) => v.id)]) { const b = Pakket.bestandRij(id); if (!b) uit.push('een bestand is weg'); else if (!Bestanden.staatEr(b.afdruk)) uit.push(`${b.naam} staat niet op de schijf`); else if (!JSON.parse(b.controle).goed) uit.push(`${b.naam} opent niet goed`); }
  for (const merk of Object.values(p.oefening?.data ?? {})) if (!Bestanden.staatEr(merk)) uit.push('de oefening op het scherm is niet compleet');
  if (p.luister && ![p.luister.leerling, p.luister.docent].every(Bestanden.staatEr)) uit.push('de luisterles op het scherm is niet compleet');
  if (p.spreek && ![p.spreek.a, p.spreek.b, p.spreek.docent].every(Bestanden.staatEr)) uit.push('de rolkaarten op het scherm zijn niet compleet');
  return [...new Set(uit)];
}
function alles() {
  const er = lesRijen(), bronnen = Bronnen.alle(), open = doublures().filter((d) => d.oordeel?.oordeel !== 'verschillend'), uit = [];
  const maak = (sleutel, collectie, bron, b) => {
    const werk = b && JSON.parse(b.werk), p = werk ? { ...Pakket.LEEG, ...werk.pakket } : null, punten = {}, zet = (soort, tekst) => { (punten[soort] ??= []).push(tekst); };
    if (!b) zet('nieuw', 'Deze les staat nog niet in de bibliotheek.');
    if (bron) for (const m of Bronnen.mist(bron)) zet('bron', `In de bron ontbreekt ${m}.`); else if (!uitMap(collectie)) zet('bron', 'De bron staat niet meer op de website.');
    if (b && bron && b.merk !== Collectie.merkVan(bron)) zet('veranderd', 'De bron is anders dan toen deze les werd ingelezen.');
    if (p) {
      for (const s of stuk({ ...werk, pakket: p })) zet('download', `Let op: ${s}.`);
      if (!p.voorbeelden.length && !p.spreek) zet('voorbeeld', 'Er zijn nog geen voorbeeldplaatjes.');
      if (!p.rechten.akkoord || !p.rechten.maker) zet('rechten', 'Nog niet bevestigd dat je dit mag verspreiden en verkopen.');
      if (!p.nagekeken.op || !p.nagekeken.door) zet('beoordelen', 'Nog niet opgeschreven wie de inhoud heeft nagekeken.');
      if (p.punten === null && !p.spreek) zet('punten', p.puntenOpgegeven ? 'Het puntentotaal in de bron klopt niet met de vragen.' : 'Zonder puntentotaal komt er geen knop “Bereken cijfer”.');
    }
    for (const d of open) if (d.a === sleutel || d.b === sleutel) zet('dubbel', `${d.oordeel ? 'Jij noemde dit dubbel' : 'Lijkt dubbel'}: ${d.a === sleutel ? d.b : d.a} (${d.waarom}).`);
    uit.push({ sleutel, collectie, titel: b?.titel ?? bron?.titel ?? sleutel, niveau: p?.erk[0] ?? bron?.erk ?? '', les: b?.id ?? null, slug: b?.slug ?? null, stand: standVan(b), versie: b?.nummer ?? null, gratis: Boolean(b?.gratis), prijs: b ? (b.gratis ? 0 : b.prijs ?? Instel.standaard(p)) : null, eigenPrijs: b?.prijs ?? null, bestanden: werk?.bestanden.length ?? 0, puntentotaal: p?.punten ?? null, rechten: Boolean(p?.rechten.akkoord), nagekeken: p?.nagekeken ?? null, punten, bron: bron ? Bronnen.paden(bron) : [] });
  };
  const bekend = new Set();
  for (const b of bronnen) { bekend.add(b.sleutel); maak(b.sleutel, b.collectie, b, er.get(b.sleutel)); }
  for (const [sleutel, b] of er) if (!bekend.has(sleutel)) maak(sleutel, b.collectie, null, b);
  return uit;
}
// Een lijst van 360 lessen nakijken kost even tijd. Binnen een halve minuut gebruiken we dezelfde uitkomst, tenzij er iets is veranderd.
let bewaard = null;
const teken = () => { const x = rij('SELECT (SELECT COUNT(*) FROM winkel_bronnen) AS a, (SELECT COALESCE(MAX(gezien), 0) FROM winkel_bronnen) AS b, (SELECT COALESCE(SUM(revisie), 0) FROM bibliotheek) AS c, (SELECT COALESCE(SUM(revisie), 0) FROM winkel_aanbod) AS d, (SELECT COALESCE(MAX(op), 0) FROM winkel_doublures) AS e, (SELECT COUNT(*) FROM winkel_prijzen) AS f'); return JSON.stringify(x); };
function haalAlles() { const t = teken(); if (!bewaard || bewaard.teken !== t || bewaard.op < Date.now() - 30000) bewaard = { teken: t, op: Date.now(), rijen: alles() }; return bewaard.rijen; }


// ==================== HET OVERZICHT ====================

const ZICHTBAAR = ['online', 'wijziging'];
function overzicht(ik) {
  eis(ik);
  const lessen = haalAlles(), eigen = new Map(rijen('SELECT paar, oordeel FROM winkel_doublures').map((d) => [d.paar, d.oordeel]));
  const collecties = Object.entries(Bronnen.COLLECTIES).map(([sleutel, c]) => {
    const hier = lessen.filter((l) => l.collectie === sleutel), gevonden = uitMap(sleutel) ? hier.length : Bronnen.alle().filter((b) => b.collectie === sleutel).length;
    return { sleutel, naam: c.naam, verwacht: c.verwacht, gevonden, verschil: gevonden - c.verwacht, ingelezen: hier.filter((l) => l.les).length, online: hier.filter((l) => ZICHTBAAR.includes(l.stand)).length, concept: hier.filter((l) => ['concept', 'ingepland'].includes(l.stand)).length, punten: Object.fromEntries(Object.keys(PUNTEN).map((p) => [p, hier.filter((l) => l.punten[p]).length])) };
  });
  const oud = collecties.filter((c) => !uitMap(c.sleutel)), los = collecties.filter((c) => uitMap(c.sleutel)), som = (lijst, wat) => lijst.reduce((n, c) => n + c[wat], 0), dubbel = [...eigen.values()].filter((o) => o === 'dubbel').length;
  const telling = { oud: som(oud, 'gevonden') - dubbel, oudVerwacht: som(oud, 'verwacht'), nieuw: som(los, 'ingelezen'), nieuwVerwacht: som(los, 'verwacht'), los: los.map((c) => ({ naam: c.naam, er: c.ingelezen, verwacht: c.verwacht })), online: som(collecties, 'online'), pakketten: C.pakketten().length };
  return {
    collecties, puntnamen: PUNTEN, standen: STAND, telling: { ...telling, klopt: telling.oud === telling.oudVerwacht && telling.nieuw === telling.nieuwVerwacht, totaal: telling.oud + telling.nieuw },
    doublures: doublures().map((d) => ({ paar: d.paar, waarom: d.waarom, oordeel: d.oordeel?.oordeel ?? null, lessen: [d.a, d.b].map((s) => { const l = lessen.find((x) => x.sleutel === s); return { sleutel: s, titel: l?.titel ?? s, niveau: l?.niveau ?? '', les: l?.les ?? null }; }) })),
    los: Bronnen.wees(), opdrachten: Oefening.zonderLes(), stand: { ...Collectie.stand, fouten: Collectie.stand.fouten.slice(0, 20) }, startset: proef ? Startset.stand() : null, luisterlessen: proef ? Luisterlessen.stand() : null, spreeklessen: proef ? Spreeklessen.stand() : null, proef,
    historie: rijen("SELECT w.*, u.name AS wie FROM winkel_wijzigingen w LEFT JOIN user u ON u.id = w.door WHERE w.sleutel LIKE 'collectie:%' ORDER BY w.nr DESC LIMIT 20").map((w) => { const v = JSON.parse(w.voor); return { nr: w.nr, op: w.gemaakt, wie: w.wie, wat: WAT[w.wat] ?? w.wat, collectie: NAMEN[w.sleutel.slice(10)] ?? w.sleutel.slice(10), aantal: v.lessen.length, terug: !v.terug && !JSON.parse(w.na).teruggezet }; }),
    prijs: Instel.prijs('les'),
  };
}
function kiesUit(vraag) {
  const zoek = String(vraag.zoek ?? '').trim().toLowerCase().slice(0, 80);
  return haalAlles().filter((l) => (!vraag.collectie || l.collectie === vraag.collectie) && (!vraag.niveau || l.niveau === vraag.niveau) && (!vraag.stand || l.stand === vraag.stand) && (!vraag.punt || (vraag.punt === 'geen' ? !Object.keys(l.punten).some((p) => p !== 'punten') : l.punten[vraag.punt])) && (!zoek || l.titel.toLowerCase().includes(zoek) || l.sleutel.includes(zoek)));
}
function lijst(ik, vraag) {
  eis(ik);
  const goed = kiesUit(vraag), [, wat, af] = String(vraag.sorteer ?? '').match(/^([a-z]+)(-af)?$/) ?? [], per = 25, blad = Math.min(Math.max(Number(vraag.blad) || 1, 1), Math.max(1, Math.ceil(goed.length / per)));
  if (['titel', 'niveau'].includes(wat)) goed.sort((a, b) => a[wat].localeCompare(b[wat], 'en', { numeric: true }) * (af ? -1 : 1));
  return { totaal: goed.length, blad, per, rijen: goed.slice((blad - 1) * per, blad * per).map((l) => ({ ...l, id: l.sleutel, bron: l.bron.length, collectie: NAMEN[l.collectie], stand: [l.stand, STAND[l.stand]], punten: Object.entries(l.punten).map(([s, t]) => [PUNTEN[s], t[0], s]) })) };
}
function csv(ik, vraag) {
  eis(ik);
  const ja = (x) => (x ? 'ja' : 'nee'), regels = kiesUit(vraag).map((l) => [l.sleutel, l.les ?? '', l.titel, NAMEN[l.collectie], l.niveau, STAND[l.stand], l.versie ?? '', l.les ? (l.gratis ? 'gratis' : 'betaald') : '', l.prijs === null ? '' : (l.prijs / 100).toFixed(2).replace('.', ','), l.bestanden, l.puntentotaal ?? '', ja(l.rechten), l.nagekeken?.door ?? '', l.nagekeken?.op ?? '', Object.entries(l.punten).map(([s]) => PUNTEN[s]).join(' | '), Object.values(l.punten).flat().join(' | '), l.slug ? `/lesmateriaal/${l.slug}` : '', l.bron.join(' | ')]);
  const inhoud = Buffer.from(maakCsv(['Bron', 'Les-ID', 'Titel', 'Collectie', 'Niveau', 'Status', 'Versie', 'Toegang', 'Prijs', 'Bestanden', 'Puntentotaal', 'Rechten bevestigd', 'Nagekeken door', 'Nagekeken op', 'Controlepunten', 'Uitleg', 'Webadres', 'Bestanden in de bron'], regels), 'utf8');
  return { bestand: { naam: `collectie-${vandaag()}.csv`, soort: 'text/csv; charset=utf-8', inhoud } };
}
// Alleen de eigenaar beslist of twee lessen hetzelfde zijn. We voegen nooit vanzelf iets samen.
function oordeel(ik, { paar, oordeel: keuze }) {
  eis(ik);
  if (!doublures().some((d) => d.paar === String(paar))) throw nietGevonden();
  if (!keuze) doe('DELETE FROM winkel_doublures WHERE paar = ?', paar);
  else if (!['verschillend', 'dubbel'].includes(keuze)) throw mis('Kies “Twee verschillende lessen” of “Dit is dubbel”.');
  else doe('INSERT INTO winkel_doublures (paar, oordeel, op, door) VALUES (?, ?, ?, ?) ON CONFLICT (paar) DO UPDATE SET oordeel = excluded.oordeel, op = excluded.op, door = excluded.door', paar, keuze, nu(), ik.id);
  bewaard = null;
  leg(ik, { handeling: 'mogelijke doublure beoordeeld', soort: 'winkel', id: paar.slice(0, 120), na: { oordeel: keuze || 'geen' } });
  return { ok: true };
}


// ==================== INLEZEN ====================

const bestaat = (collectie) => { if (!Object.hasOwn(Bronnen.COLLECTIES, collectie ?? '')) throw nietGevonden(); return collectie; };
function leesIn(ik, { collectie }) {
  eis(ik);
  const lijst_ = collectie ? [bestaat(collectie)] : Collectie.WEBSITE;
  if (!lijst_.every((c) => Collectie.WEBSITE.includes(c))) throw mis('Deze lessen lees je in met een lesmap.');
  if (Collectie.stand.bezig) throw mis('Er wordt al een collectie ingelezen. Wacht tot dat klaar is.');
  vergeet();
  Collectie.leesCollectie(ik, lijst_, { online: proef }).then(vergeet).catch((fout) => console.error(`Collectie inlezen: ${fout.message}`));
  return { ok: true };
}
const stand = (ik) => { eis(ik); return { ...Collectie.stand, fouten: Collectie.stand.fouten.slice(0, 20) }; };

// Een lesmap op deze computer kiezen kan alleen in de testomgeving. Op een echte server is daar het commando voor: node hulp/startset-lezen.js en node hulp/luisterlessen-lezen.js
const alleenHier = () => { if (!proef) throw nietGevonden(); };
const kijkStartset = (ik, { map }) => { eis(ik); alleenHier(); return Startset.kijk(map); };
// De plaatjes maakt een apart programma, met de browser en de pdf-lezer van Windows. Lukt dat niet, dan komen de lessen er zonder plaatjes in.
const maakVoorbeelden = (map, script = 'startset-lezen.js') => new Promise((klaar) => {
  if (process.platform !== 'win32') return klaar(false);
  const p = spawn(process.execPath, [path.join(website, 'hulp', script), '--alleen-voorbeelden', map], { stdio: 'ignore', windowsHide: true, env: { ...process.env } }), klok = setTimeout(() => p.kill(), 120000);
  p.on('error', () => { clearTimeout(klok); klaar(false); }); p.on('exit', (code) => { clearTimeout(klok); klaar(code === 0); });
});
async function leesStartset(ik, { map }) {
  eis(ik); alleenHier();
  const { map: echt, goed } = Startset.kijk(map);
  if (!goed) throw mis('Er is geen les die we kunnen inlezen. Kijk bij elke les wat er niet klopt.');
  Collectie.vergeet();
  if (Startset.voorVoorbeelden(echt).length) await maakVoorbeelden(echt);
  const uit = Startset.lees(ik, echt); bewaard = null;
  return { ...uit, tekst: `${Startset.zin(uit)}.`.replace(/^./, (c) => c.toUpperCase()) };
}


// Hetzelfde voor de luisterlessen. Wat er al staat, blijft altijd zoals het is.
const kijkLuister = (ik, { map }) => { eis(ik); alleenHier(); return Luisterlessen.kijk(map); };
async function leesLuister(ik, { map }) {
  eis(ik); alleenHier();
  const { map: echt, goed } = Luisterlessen.kijk(map);
  if (!goed) throw mis('Er is geen les die we kunnen inlezen. Kijk bij elke les wat er niet klopt.');
  Collectie.vergeet();
  if (Luisterlessen.voorVoorbeelden(echt).length) await maakVoorbeelden(echt, 'luisterlessen-lezen.js');
  const uit = Luisterlessen.lees(ik, echt); bewaard = null;
  return { ...uit, tekst: `${Luisterlessen.zin(uit)}.`.replace(/^./, (c) => c.toUpperCase()) };
}


// En voor de spreekopdrachten. Hier horen geen voorbeeldplaatjes bij: op zo'n plaatje zou je de betaalde kaarten kunnen lezen.
const kijkSpreek = (ik, { map }) => { eis(ik); alleenHier(); return Spreeklessen.kijk(map); };
function leesSpreek(ik, { map, online }) {
  eis(ik); alleenHier();
  const { map: echt, goed } = Spreeklessen.kijk(map);
  if (!goed) throw mis('Er is geen opdracht die we kunnen inlezen. Kijk bij elke opdracht wat er niet klopt.');
  const uit = Spreeklessen.lees(ik, echt, { online: online === true }); bewaard = null;
  return { ...uit, tekst: `${Spreeklessen.zin(uit)}.`.replace(/^./, (c) => c.toUpperCase()) };
}


// ==================== HANDELINGEN VOOR EEN HELE COLLECTIE ====================

const WAT = { publiceren: 'Online gezet', terugtrekken: 'Offline gehaald', nakijken: 'Rechten en controle bevestigd', prijs: 'Prijs veranderd', herstel: 'Teruggezet' };
const schrijf = (ik, collectie, wat, voor, na) => doe('INSERT INTO winkel_wijzigingen (sleutel, wat, voor, na, gemaakt, door) VALUES (?, ?, ?, ?, ?, ?)', `collectie:${collectie}`, wat, JSON.stringify(voor), JSON.stringify(na), nu(), ik.id);
const actie = (kijk, uitvoer, extra = {}) => ({ reden: false, ...extra, kijk(ik, g) { eis(ik); return kijk(g, ik); }, doe(ik, g, waarom, v) { eis(ik); const uit = uitvoer(ik, g, waarom, v); bewaard = null; return uit; } });
const lessenVan = (collectie) => rijen('SELECT b.*, a.gratis, a.prijs, a.ingetrokken_op FROM winkel_bronnen s JOIN bibliotheek b ON b.id = s.les_id LEFT JOIN winkel_aanbod a ON a.les_id = b.id WHERE s.collectie = ? ORDER BY b.rowid', collectie);
const lesRij = (id) => rij('SELECT * FROM bibliotheek WHERE id = ?', id);
const enkele = (lijst_, n = 5) => [...lijst_.slice(0, n).map((b) => `“${b.titel}” (${b.niveau})`), ...(lijst_.length > n ? [`en nog ${lijst_.length - n}`] : [])].join(', ');
const object = (c) => ({ soort: 'winkel', id: `collectie-${c}`, naam: NAMEN[c] });

// Een luisterles waarvan de eigenaar nog niet koos wie de opname mag horen
function stil(lessen) {
  const n = lessen.filter((b) => { const w = JSON.parse(b.werk), regels = Keuring.regelsVan(b.id); return w.pakket.luister && w.bestanden.some((id) => w.pakket.rollen[id] === 'audio' && [undefined, null, 'intern'].includes(regels.get(id)?.toegang)); });
  return n.length ? [`Let op: bij ${enkele(n)} staat de opname nog op “Intern”. Niemand kan die dan horen. Kies eerst bij de les, op het tabblad “Bestanden”, wie de opname mag horen.`] : [];
}
function voorPubliceren(g) {
  const collectie = bestaat(g.collectie), klaar = [], niet = [];
  for (const b of lessenVan(collectie)) {
    if (b.ingetrokken_op || ['gearchiveerd', 'ingepland'].includes(b.status) || (b.status === 'gepubliceerd' && !Bibliotheek.isVeranderd(b))) continue;
    const { fout } = Bibliotheek.keur(b.titel, JSON.parse(b.werk), b.id);
    if (fout.length) niet.push({ ...b, fout: fout[0] }); else klaar.push(b);
  }
  return { collectie, klaar, niet };
}
function leesPrijs(g) { const t = String(g.prijs ?? '').trim(); return t === '' ? null : centen(t, 'Prijs', { min: 50, max: 50000 }); }
const teBevestigen = (collectie) => lessenVan(collectie).filter((b) => { const p = JSON.parse(b.werk).pakket; return b.status !== 'gearchiveerd' && (!p.rechten.akkoord || !p.rechten.maker || !p.nagekeken.op || !p.nagekeken.door); });
const zetWerk = (b, werk) => doe('UPDATE bibliotheek SET werk = ?, gewijzigd = ?, revisie = revisie + 1 WHERE id = ?', JSON.stringify(werk), nu(), b.id);

function vanWijziging(g) {
  const w = rij("SELECT * FROM winkel_wijzigingen WHERE nr = ? AND sleutel LIKE 'collectie:%'", Number(g.nr) || 0);
  if (!w) throw nietGevonden();
  const voor = JSON.parse(w.voor), na = JSON.parse(w.na), kan = [], anders = [];
  for (const oud of voor.lessen) {
    const b = lesRij(oud.id), a = b && rij('SELECT * FROM winkel_aanbod WHERE les_id = ?', oud.id), p = b && JSON.parse(b.werk).pakket;
    // Alleen terugzetten wat sindsdien niet door iemand anders is veranderd
    const zelfde = b && (w.wat === 'prijs' ? a?.prijs === na.prijs : w.wat === 'nakijken' ? p.nagekeken.door === na.door && p.nagekeken.op === na.op : b.status === na.status && (na.status !== 'gepubliceerd' || b.versie_id === na.versies[oud.id]));
    (zelfde ? kan : anders).push({ ...oud, b });
  }
  return { w, voor, na, kan, anders, collectie: w.sleutel.slice(10) };
}

voegToe({
  'collectie-publiceren': actie((g) => {
    const { collectie, klaar, niet } = voorPubliceren(g), nieuw = klaar.filter((b) => b.status !== 'gepubliceerd'), vernieuwd = klaar.length - nieuw.length, gratis = klaar.filter((b) => b.gratis).length;
    return { titel: `${NAMEN[collectie]} online zetten`, knop: `Zet ${tel(klaar.length, 'les', 'lessen')} online`, object: object(collectie),
      gevolgen: [...(nieuw.length ? [`${tel(nieuw.length, 'les komt', 'lessen komen')} in de bibliotheek: ${enkele(nieuw)}.`] : []), ...stil(klaar), ...(vernieuwd ? [`${tel(vernieuwd, 'les krijgt', 'lessen krijgen')} een nieuwe versie. Wie de oude kocht, houdt die.`] : []), ...(klaar.length > gratis ? [`Bezoekers betalen ${euro(Instel.prijs('les'))} per losse les, tenzij een les een eigen prijs heeft. Met een abonnement zijn ze inbegrepen.`] : []), ...(gratis ? [`${tel(gratis, 'les is', 'lessen zijn')} gratis.`] : []), ...(niet.length ? [`${tel(niet.length, 'les blijft', 'lessen blijven')} een concept, want er klopt nog iets niet. Bijvoorbeeld bij “${niet[0].titel}”: ${niet[0].fout}`] : [])],
      aantallen: [['Komt online', nieuw.length], ['Krijgt een nieuwe versie', vernieuwd], ['Blijft een concept', niet.length]], herstel: 'Ja. In de geschiedenis hieronder staat een knop om dit in één keer terug te zetten.', kan: klaar.length > 0, waarom: niet.length ? `Geen enkele les is klaar. Dit is het eerste punt: ${niet[0].fout}` : 'Alle lessen van deze collectie staan al online.' };
  }, (ik, g, waarom) => {
    const { collectie, klaar } = voorPubliceren(g), lessen = klaar.map((b) => ({ id: b.id, status: b.status, versie: b.versie_id })), versies = {};
    for (const b of klaar) versies[b.id] = Bibliotheek.maakVersie(lesRij(b.id), ik.id, waarom || `Collectie ${NAMEN[collectie]} online gezet`).id;
    schrijf(ik, collectie, 'publiceren', { lessen }, { status: 'gepubliceerd', versies });
    return { na: { lessen: klaar.length }, uit: { ok: true, aantal: klaar.length } };
  }),
  'collectie-terugtrekken': actie((g) => {
    const collectie = bestaat(g.collectie), online = lessenVan(collectie).filter((b) => b.status === 'gepubliceerd');
    return { titel: `${NAMEN[collectie]} offline halen`, knop: `Haal ${tel(online.length, 'les', 'lessen')} offline`, object: object(collectie), gevolgen: ['De lessen verdwijnen uit de bibliotheek. Er wordt niets verwijderd.', 'Wie een les al kocht, kan hem blijven downloaden.', 'De oude pagina’s van de website blijven werken.'], aantallen: [['Gaat offline', online.length]], herstel: 'Ja. In de geschiedenis hieronder staat een knop om dit in één keer terug te zetten.', kan: online.length > 0, waarom: 'Er staat niets van deze collectie online.' };
  }, (ik, g) => {
    const collectie = bestaat(g.collectie), online = lessenVan(collectie).filter((b) => b.status === 'gepubliceerd');
    for (const b of online) doe("UPDATE bibliotheek SET status = 'concept', versie_id = NULL, gewijzigd = ?, revisie = revisie + 1 WHERE id = ?", nu(), b.id);
    schrijf(ik, collectie, 'terugtrekken', { lessen: online.map((b) => ({ id: b.id, status: b.status, versie: b.versie_id })) }, { status: 'concept' });
    return { na: { lessen: online.length } };
  }, { reden: true }),
  'collectie-nakijken': actie((g) => {
    const collectie = bestaat(g.collectie), open = teBevestigen(collectie), door = veld(g.door, 'wie de lessen heeft nagekeken', { max: 80 }), op = dag(g.op, 'Datum'), online = open.filter((b) => b.status === 'gepubliceerd').length;
    return { titel: `${NAMEN[collectie]}: rechten en controle bevestigen`, knop: 'Bevestig', object: object(collectie), gevolgen: [`Bij ${tel(open.length, 'les', 'lessen')} komt te staan dat je dit materiaal mag verspreiden en verkopen.`, `Ook komt erbij: nagekeken door ${door}, op ${op}.`, 'Doe dit alleen als het echt zo is. De computer controleert de rechten en de inhoud niet.', ...(online ? [`${tel(online, 'les staat', 'lessen staan')} al online. Bezoekers merken niets, tot je een nieuwe versie publiceert.`] : [])], aantallen: [['Lessen', open.length]], herstel: 'Ja. In de geschiedenis hieronder staat een knop om dit terug te zetten.', kan: g.akkoord === true && open.length > 0, waarom: g.akkoord === true ? 'Alle lessen van deze collectie zijn al bevestigd.' : 'Zet eerst het vinkje dat je dit materiaal mag verspreiden en verkopen.' };
  }, (ik, g) => {
    const collectie = bestaat(g.collectie), open = teBevestigen(collectie), door = veld(g.door, 'wie de lessen heeft nagekeken', { max: 80 }), op = dag(g.op, 'Datum'), lessen = [];
    for (const b of open) { const werk = JSON.parse(b.werk), p = werk.pakket; lessen.push({ id: b.id, rechten: p.rechten, nagekeken: p.nagekeken }); werk.pakket = { ...p, rechten: { ...p.rechten, maker: p.rechten.maker || 'English Hub', akkoord: true }, nagekeken: { op, door } }; zetWerk(b, werk); }
    schrijf(ik, collectie, 'nakijken', { lessen }, { door, op });
    return { na: { lessen: open.length } };
  }),
  'collectie-prijs': actie((g) => {
    const collectie = bestaat(g.collectie), prijs = leesPrijs(g), nodig = lessenVan(collectie).filter((b) => (b.prijs ?? null) !== prijs), standaard = Instel.prijs('les');
    return { titel: `${NAMEN[collectie]}: prijs veranderen`, knop: 'Verander de prijs', object: object(collectie), gevolgen: [prijs === null ? `${tel(nodig.length, 'les krijgt', 'lessen krijgen')} weer de standaardprijs van ${euro(standaard)}.` : `${tel(nodig.length, 'les krijgt', 'lessen krijgen')} een eigen prijs van ${euro(prijs)}. De standaardprijs is ${euro(standaard)}.`, 'Dit geldt voor nieuwe bestellingen. Gratis lessen blijven gratis.', 'Lopende abonnementen veranderen niet.', ...(prijs !== null && prijs >= Instel.prijs('maand') ? ['Let op: één losse les is dan duurder dan een hele maand abonnement.'] : [])], aantallen: [['Lessen', nodig.length]], herstel: 'Ja. In de geschiedenis hieronder staat een knop om dit terug te zetten.', kan: nodig.length > 0, waarom: 'Alle lessen van deze collectie hebben deze prijs al.' };
  }, (ik, g) => {
    const collectie = bestaat(g.collectie), prijs = leesPrijs(g), nodig = lessenVan(collectie).filter((b) => (b.prijs ?? null) !== prijs);
    for (const b of nodig) { C.aanbodVan(b.id); doe('UPDATE winkel_aanbod SET prijs = ?, gewijzigd = ?, door = ?, revisie = revisie + 1 WHERE les_id = ?', prijs, nu(), ik.id, b.id); }
    schrijf(ik, collectie, 'prijs', { lessen: nodig.map((b) => ({ id: b.id, prijs: b.prijs ?? null })) }, { prijs });
    return { na: { lessen: nodig.length, prijs } };
  }),
  'collectie-herstellen': actie((g) => {
    const { w, na, kan, anders, collectie } = vanWijziging(g), klaar = na.teruggezet || w.wat === 'herstel';
    return { titel: `Terugzetten: ${WAT[w.wat].toLowerCase()}`, knop: 'Zet terug', object: object(collectie), gevolgen: [{ publiceren: `${tel(kan.length, 'les gaat', 'lessen gaan')} terug naar hoe het was voordat je ze online zette. Kopers houden hun les.`, terugtrekken: `${tel(kan.length, 'les komt', 'lessen komen')} weer online, in dezelfde versie als eerst.`, nakijken: `Bij ${tel(kan.length, 'les', 'lessen')} gaat de bevestiging er weer af.`, prijs: `${tel(kan.length, 'les krijgt', 'lessen krijgen')} de prijs van eerst.` }[w.wat] ?? '', ...(anders.length ? [`${tel(anders.length, 'les is', 'lessen zijn')} intussen door iemand veranderd. Die blijven zoals ze nu zijn.`] : [])], aantallen: [['Teruggezet', kan.length], ['Blijft zoals het is', anders.length]], herstel: 'Ja. Je kunt de handeling zelf opnieuw doen.', kan: !klaar && kan.length > 0, waarom: klaar ? 'Dit is al teruggezet.' : 'Alle lessen zijn intussen veranderd. Er is niets om terug te zetten.' };
  }, (ik, g) => {
    const { w, na, kan, collectie } = vanWijziging(g);
    for (const { b, ...oud } of kan) {
      if (w.wat === 'prijs') doe('UPDATE winkel_aanbod SET prijs = ?, gewijzigd = ?, door = ?, revisie = revisie + 1 WHERE les_id = ?', oud.prijs, nu(), ik.id, oud.id);
      else if (w.wat === 'nakijken') { const werk = JSON.parse(b.werk); werk.pakket = { ...werk.pakket, rechten: oud.rechten, nagekeken: oud.nagekeken }; zetWerk(b, werk); } else doe('UPDATE bibliotheek SET status = ?, versie_id = ?, gewijzigd = ?, revisie = revisie + 1 WHERE id = ?', oud.status, oud.versie, nu(), oud.id);
    }
    doe('UPDATE winkel_wijzigingen SET na = ? WHERE nr = ?', JSON.stringify({ ...na, teruggezet: true }), w.nr);
    schrijf(ik, collectie, 'herstel', { terug: w.nr, lessen: kan.map((x) => ({ id: x.id })) }, { teruggezet: true });
    return { na: { lessen: kan.length } };
  }),
});

module.exports = { overzicht, lijst, csv, oordeel, leesIn, stand, kijkStartset, leesStartset, kijkLuister, leesLuister, kijkSpreek, leesSpreek, vergeet };
