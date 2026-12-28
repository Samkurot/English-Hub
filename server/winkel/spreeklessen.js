'use strict';

// Docentenbibliotheek: een lesmap met spreekopdrachten inlezen, zoals English-Hub-Speaking-A2.
//
// In de map staan twee lijsten. catalogus.json heeft de gegevens die iedereen mag zien: titel, thema, leerdoel. prive/index.json zegt welke
// bestanden erbij horen: per opdracht de inhoud, het printblad en de twee rolkaarten. In prive/bundel staan de bestanden van het hele pakket.
//
//   1. kijk    controleert alles en zegt wat er niet klopt. Er verandert niets.
//   2. lees    zet de opdrachten in de bibliotheek, en maakt er één lespakket van.
//
// Een opdracht herkennen we aan het vaste ID uit de lijst. Lees je de map nog een keer in, dan komt er dus nooit iets dubbel in. Titel, teksten,
// prijs, toegang en status blijven altijd zoals jij ze hebt gezet. Is de bron veranderd, dan staat dat klaar als wijziging: jij publiceert die zelf.
// We nemen kopieën van de bestanden over, naast de database. De map blijft buiten de website en buiten GitHub.
// Op die kopieën zetten we het logo van de website. Dat doet logo.js. De bestanden in de map zelf veranderen niet.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { website, proef } = require('../instellingen');
const { rij, rijen, doe, samen } = require('../database');
const { nu } = require('../hulp');
const { mis, tel, veld } = require('../admin/basis');
const { leg } = require('../admin/logboek');
const Bestanden = require('../admin/bestanden');
const Bibliotheek = require('../admin/bibliotheek');
const Bronnen = require('./bronnen');
const C = require('./catalogus');
const Collectie = require('./collectie');
const Keuring = require('./keuring');
const Knip = require('./pdfknip');
const Logo = require('./logo');
const Pakket = require('./pakket');
const { inMap, gewonePlekken, kap } = require('./startset');

const NAAM = 'English-Hub-Speaking-A2', LIJST = 'catalogus.json', INDEX = 'prive/index.json', GROOTST = 20 * 1024 * 1024, BUNDEL = 'speaking-bundel';

// Elk bestand bij een opdracht: in welke map het hoort, wat voor bestand het is, en wat het in de bibliotheek wordt
const DELEN = {
  printblad: ['prive/print', 'pdf', 'het printblad', 'werkblad-pdf', 'Printblad voor twee.pdf'],
  rolA: ['prive/rollen', 'pdf', 'de kaart voor rol A', 'rol-a', 'Kaart rol A.pdf'], rolB: ['prive/rollen', 'pdf', 'de kaart voor rol B', 'rol-b', 'Kaart rol B.pdf'],
  inhoud: ['prive/lessen', 'json', 'de inhoud van de opdracht', null],
};
const BUNDELDELEN = {
  spreekkaarten: ['prive/bundel', 'pdf', 'het bestand met alle spreekkaarten (pdf)', 'werkblad-pdf', 'Alle spreekkaarten.pdf'], bewerkbareSpreekkaarten: ['prive/bundel', 'docx', 'het bestand met alle spreekkaarten (Word)', 'werkblad-docx', 'Alle spreekkaarten.docx'],
  docentenhandleiding: ['prive/bundel', 'pdf', 'de docentenhandleiding', 'handleiding', 'Docentenhandleiding.pdf'],
};
const RICHTING = { basis: 'vmbo-bb', kader: 'vmbo-kb', gl: 'vmbo-gt', tl: 'vmbo-gt', 'gl/tl': 'vmbo-gt' }, VORMEN = ['Gesprek', 'Kort vertellen'];
// De opbouw is bij elke opdracht hetzelfde: samen 12 minuten voor de hele activiteit
const FASEN = [['Voorbereiding', 2, 'Deel de kaarten uit. Ieder leest de eigen kaart en de woordhulp.'], ['Eerste poging', 3, 'De tweetallen doen de opdracht in het Engels.'], ['Feedback', 1, 'Geef één tip aan de klas.'], ['Tweede poging', 4, 'Nog een keer. Je kunt de tweede ronde uit de docentaanwijzingen gebruiken.'], ['Terugkijken', 2, 'Leerlingen beantwoorden samen de vraag “Gelukt?”.']];


// ==================== DE MAP VINDEN ====================

const heeftLijst = (map) => [LIJST, INDEX].every((naam) => { try { return fs.statSync(path.join(map, naam)).isFile(); } catch { return false; } });
// Uitpakken in Windows geeft soms een map in een map met dezelfde naam
const echteMap = (map) => [map, path.join(map, path.basename(map)), path.join(map, NAAM)].find(heeftLijst) ?? null;
function plekken() {
  const uit = new Set();
  for (const map of gewonePlekken()) {
    let namen = []; try { namen = fs.readdirSync(map, { withFileTypes: true }).filter((d) => d.isDirectory() && /^English-Hub-Speaking/i.test(d.name)).map((d) => d.name); } catch { continue; }
    for (const n of namen) { const m = echteMap(path.join(map, n)); if (m && !inMap(m, website)) uit.add(m); }
  }
  return [...uit];
}
const advies = () => path.join(path.dirname(website), NAAM);
function leesMap(invoer) {
  const tekst = String(invoer ?? '').trim().replace(/^"(.*)"$/, '$1');
  if (!tekst || tekst.length > 400 || tekst.includes('\0') || !path.isAbsolute(tekst)) throw mis(`Vul het hele adres van de map in. Bijvoorbeeld: ${advies()}`);
  // Je mag ook het bestand catalogus.json zelf aanwijzen
  const map = path.resolve(path.basename(tekst).toLowerCase() === LIJST ? path.dirname(tekst) : tekst), echt = echteMap(map);
  if (!echt) throw mis(`In deze map staat geen ${LIJST} met een map “prive” ernaast. Is de zip al uitgepakt? Kies de map waar ${LIJST} in staat.`);
  const vast = fs.realpathSync(echt);
  if (inMap(vast, fs.realpathSync(website))) throw mis('Deze map staat in de map van de website. Dan kan iedereen bij de betaalde opdrachten. Zet de map ernaast en kies hem opnieuw.');
  return vast;
}


// ==================== DE OPDRACHTEN CONTROLEREN ====================

const alsJson = (inhoud) => JSON.parse(inhoud.toString('utf8').replace(/^\ufeff/, ''));
function leesBestand(map, pad, [plek, soort, wat]) {
  if (typeof pad !== 'string' || !pad) throw new Error(`Dit ontbreekt: ${wat}.`);
  if (!/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:json|pdf|docx)$/.test(pad) || !pad.startsWith(`${plek}/`) || !pad.endsWith(`.${soort}`)) throw new Error(`Bij ${wat} staat een verwijzing die niet klopt: “${pad.slice(0, 80)}”.`);
  let echt; try { echt = fs.realpathSync(path.join(map, pad)); } catch { throw new Error(`Dit bestand staat niet in de map: “${pad}”.`); }
  if (!inMap(echt, map)) throw new Error(`“${pad}” wijst naar een plek buiten de map.`);
  const staat = fs.statSync(echt);
  if (!staat.isFile() || !staat.size) throw new Error(`“${pad}” is leeg.`);
  if (staat.size > GROOTST) throw new Error(`“${pad}” is groter dan 20 MB.`);
  const inhoud = fs.readFileSync(echt);
  if (soort !== 'json') { const open = Bestanden.opent(inhoud, soort); if (open && open.goed === false) throw new Error(`“${pad}” opent niet goed: ${open.uitleg}`); }
  // De afdruk is van het bestand zoals het in de map staat. Zo zien we later of de bron echt is veranderd.
  let met = { inhoud, aantal: 0 }; try { met = Logo.zet(inhoud, soort); } catch { /* kunnen we het bestand niet lezen, dan blijft het zoals het is. De controle hieronder meldt het */ }
  return { pad, inhoud: met.inhoud, logo: met.aantal > 0, afdruk: crypto.createHash('sha256').update(inhoud).digest('hex') };
}

const isTekst = (x) => typeof x === 'string' && x.trim() !== '' && x.length <= 1000, isLijst = (x, van, tot = van) => Array.isArray(x) && x.length >= van && x.length <= tot;
const isVlak = (x, past) => isLijst(x, 3) && x.every((r) => isLijst(r, 3) && r.every(past));
const ROLDELEN = ['rol', 'rolnaam', 'informatie', 'stappen', 'taalsteun', 'woordenhulp', 'tabel', 'logo', 'spel'], LESDELEN = ['id', 'nummer', 'titel', 'situatie', 'startvolgorde', 'succescriterium', 'afspraak', 'hulpvraag', 'rollen', 'docent'], DOCENTDELEN = ['werkvorm', 'basis', 'controle', 'ronde2', 'kader'];
const PIJL = { '↑': [-1, 0], '↓': [1, 0], '←': [0, -1], '→': [0, 1] };
// Loopt een route over een letterveld, van de stip linksonder. Geeft de letters waar je na elke pijl staat, of null als je van het veld af loopt.
function volgRoute(route, veld_) {
  const stappen = [...String(route).matchAll(/(\d)\s*([↑↓←→])/g)], uit = []; let [r, k] = [2, 0];
  if (!stappen.length || String(route).replace(/\d\s*[↑↓←→]/g, '').trim()) return null;
  for (const [, n, p] of stappen) { r += PIJL[p][0] * Number(n); k += PIJL[p][1] * Number(n); const letter = veld_[r]?.[k]; if (!letter || letter === '•') return null; uit.push(letter); }
  return uit;
}
// Klopt de inhoud van één kaart? De pagina op het scherm gebruikt die zonder hem te veranderen.
function keurRol(r, letter) {
  const fout = [], eis = (goed, tekst) => { if (!goed) fout.push(`Rol ${letter}: ${tekst}`); };
  if (!r || typeof r !== 'object') return [`Rol ${letter} ontbreekt.`];
  const vreemd = Object.keys(r).filter((k) => !ROLDELEN.includes(k));
  eis(!vreemd.length, `er staat iets bij wat niet op een leerlingkaart hoort: “${vreemd.join(', ').slice(0, 60)}”.`);
  eis(r.rol === letter && isTekst(r.rolnaam), 'de naam van de rol klopt niet.');
  eis(isLijst(r.informatie, 0, 8) && r.informatie.every(isTekst) && (r.informatie.length > 0 || r.tabel || r.logo || r.spel), 'de informatie ontbreekt.');
  eis(isLijst(r.stappen, 3) && r.stappen.every(isTekst), 'er moeten precies drie stappen zijn.');
  eis(isLijst(r.taalsteun, 4) && r.taalsteun.every(isTekst), 'er moeten precies vier Engelse zinnen zijn.');
  eis(isLijst(r.woordenhulp, 1, 12) && r.woordenhulp.every((w) => isTekst(w?.nl) && isTekst(w?.en)), 'de woordhulp klopt niet.');
  if (r.tabel !== undefined) eis(isLijst(r.tabel?.kolommen, 2, 6) && r.tabel.kolommen.every(isTekst) && isLijst(r.tabel.rijen, 1, 12) && r.tabel.rijen.every((x) => isLijst(x, r.tabel.kolommen.length) && x.every(isTekst)), 'de tabel klopt niet.');
  if (r.logo !== undefined) eis(isVlak(r.logo?.voorbeeld, (x) => x === null || ['cirkel', 'driehoek', 'vierkant'].includes(x)) && r.logo.voorbeeld.flat().some(Boolean) && isVlak(r.logo.leegTekenrooster, (x) => x === null) && isTekst(r.logo.tekstalternatief), 'het logo of het lege tekenvak klopt niet.');
  if (r.spel !== undefined) eis(isVlak(r.spel?.letterveld, (x) => typeof x === 'string' && /^[A-Z•]$/.test(x)) && r.spel.letterveld[2][0] === '•' && r.spel.letterveld.flat().filter((x) => x === '•').length === 1 && isTekst(r.spel.routeVoorDeAnder) && isTekst(r.spel.uitlegPijlen) && Number.isInteger(r.spel.aantalLegeAntwoordvakjes) && r.spel.aantalLegeAntwoordvakjes > 0 && r.spel.aantalLegeAntwoordvakjes <= 8, 'het speelveld klopt niet.');
  return fout;
}
const plat = (t) => String(t).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const tekstVan = (inhoud) => { const pdf = Knip.open(inhoud), letters = new Map(); return { bladen: pdf.paginas.length, tekst: plat(pdf.paginas.map((p) => Knip.tekstVan(pdf, p, letters)).join(' ')) }; };
// Hoort elke pdf bij deze opdracht, en staat er op een kaart alleen de eigen rol?
function keurPdfs(l, x, vak) {
  const fout = [], { A, B } = x.rollen, uniek = (r, ander) => [r.rolnaam, ...r.informatie, ...r.stappen].map(plat).filter((t) => t.length > 14 && ![ander.rolnaam, ...ander.informatie, ...ander.stappen].map(plat).includes(t));
  const kijk_ = (deel, wel, niet) => {
    if (!vak[deel]) return;
    const wat = DELEN[deel][2]; let blad; try { blad = tekstVan(vak[deel].inhoud); } catch { fout.push(`De tekst van ${wat} kunnen we niet lezen.`); return; }
    if (blad.bladen !== 1) fout.push(`Bij ${wat} horen niet ${blad.bladen} bladzijden, maar 1.`);
    if (!blad.tekst.includes(plat(l.titel))) fout.push(`Op ${wat} staat de titel van een andere opdracht.`);
    if (!wel.every((r) => blad.tekst.includes(plat(r.rolnaam)))) fout.push(`Op ${wat} staat niet de goede rol.`);
    if (niet && uniek(niet, wel[0]).some((t) => blad.tekst.includes(t))) fout.push(`Op ${wat} staat ook informatie van de andere rol.`);
    if (DOCENTDELEN.some((k) => blad.tekst.includes(plat(x.docent[k])))) fout.push(`Op ${wat} staan aanwijzingen voor de docent.`);
  };
  kijk_('printblad', [A, B], null); kijk_('rolA', [A], B); kijk_('rolB', [B], A);
  return fout;
}
function leesLes(map, x, index) {
  const l = x && typeof x === 'object' ? x : {}, id = String(l.id ?? ''), titel = String(l.titel ?? '').trim(), fout = [], vak = {}, i = index.filter((y) => y?.id === id), eis = (goed, tekst) => { if (!goed) fout.push(tekst); };
  let inhoud = null;
  eis(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length <= 100, 'Het ID van deze opdracht klopt niet.');
  eis(/^\d{2,3}$/.test(l.nummer ?? '') && Number(l.nummer) > 0, 'Het nummer klopt niet.');
  eis(titel && titel.length <= 140, 'De titel ontbreekt of is te lang.');
  eis(l.vaardigheid === 'Speaking', 'Dit is geen spreekopdracht.');
  eis(Pakket.ERK.includes(l.erk), 'Het ERK-niveau ontbreekt.');
  eis(l.schoolsoort === 'vmbo' && isLijst(l.leerwegen, 1, 6) && l.leerwegen.every((t) => Object.hasOwn(RICHTING, t)) && [1, 2, 3, 4].includes(l.leerjaar), 'De schoolsoort of de klas klopt niet.');
  eis(isTekst(l.thema) && isTekst(l.leerdoel) && isTekst(l.omschrijving), 'Het thema, het leerdoel of de omschrijving ontbreekt.');
  eis(VORMEN.includes(l.werkvorm) && l.groepsgrootte === 2 && ['A', 'B'].includes(l.begint), 'De werkvorm of wie er begint, klopt niet.');
  eis(Number.isInteger(l.richttijdMinuten) && l.richttijdMinuten > 0 && l.richttijdMinuten <= 240 && (l.werkvorm === 'Kort vertellen' ? Number.isInteger(l.spreekbeurtSecondenPerLeerling) && l.spreekbeurtSecondenPerLeerling > 0 && l.spreekbeurtSecondenPerLeerling <= 600 : l.spreekbeurtSecondenPerLeerling === null), 'De richttijd of de spreektijd klopt niet.');
  eis(['gratis', 'betaald'].includes(l.toegangBijEersteImport), 'Er staat niet bij of deze opdracht gratis of betaald is.');
  if (i.length !== 1 || i[0].nummer !== l.nummer) fout.push(`In ${INDEX} staat deze opdracht niet, of het nummer is anders.`);
  else for (const [soort, deel] of Object.entries(DELEN)) try { vak[soort] = leesBestand(map, i[0][soort], deel); } catch (f) { fout.push(f.message); }
  if (vak.inhoud) {
    try { inhoud = alsJson(vak.inhoud.inhoud); } catch { fout.push('De inhoud van de opdracht is beschadigd.'); }
    if (inhoud) {
      const x_ = inhoud, d = x_.docent ?? {}, voor = fout.length;
      eis(x_.id === l.id && x_.nummer === l.nummer && x_.titel === l.titel, 'De inhoud hoort bij een andere opdracht.');
      eis(Object.keys(x_).every((k) => LESDELEN.includes(k)) && LESDELEN.slice(3, 8).every((k) => isTekst(x_[k])) && String(x_.startvolgorde).startsWith(l.begint), 'De situatie, de volgorde of de vraag “Gelukt?” klopt niet.');
      eis(DOCENTDELEN.every((k) => isTekst(d[k])), 'De docentaanwijzingen zijn niet compleet.');
      eis(Object.keys(x_.rollen ?? {}).sort().join() === 'A,B', 'Er moeten precies twee rollen zijn.');
      fout.push(...keurRol(x_.rollen?.A, 'A'), ...keurRol(x_.rollen?.B, 'B'));
      if (fout.length === voor) {
        // Bij de spelcode leest de ene speler een route voor over het veld van de andere speler. Dan moet je ook echt op letters uitkomen.
        const { A, B } = x_.rollen;
        for (const [van, naar, letter] of [[A, B, 'A'], [B, A, 'B']]) if (van.spel || naar.spel) { const w = van.spel && naar.spel ? volgRoute(van.spel.routeVoorDeAnder, naar.spel.letterveld) : null; if (!w || w.length !== naar.spel.aantalLegeAntwoordvakjes) fout.push(`Rol ${letter}: de route past niet op het speelveld van de ander.`); }
        eis(Boolean(A.logo) === Boolean(B.logo), 'Alleen één rol heeft een logo.');
        fout.push(...keurPdfs(l, x_, vak));
      }
    }
  }
  return { id: id.slice(0, 100) || 'zonder ID', titel, l, x: inhoud, fout, vak };
}
function leesLijst(map) {
  const haal = (naam) => { const op = path.join(map, naam); if (fs.statSync(op).size > 2 * 1024 * 1024) throw mis(`${naam} is te groot. Dit is niet de lijst die we verwachten.`); try { return alsJson(fs.readFileSync(op)); } catch { throw mis(`${naam} is beschadigd. De computer kan de lijst niet lezen.`); } };
  const bron = haal(LIJST), index = haal(INDEX);
  if (bron?.versie !== 1 || !/^english-hub-speaking-[a-z0-9-]{2,60}$/.test(bron.collectieId ?? '') || !isTekst(bron.titel) || !isLijst(bron.lessen, 1, 60)) throw mis(`Dit is geen lesmap met spreekopdrachten. In ${LIJST} staan andere gegevens dan we verwachten.`);
  if (index?.collectieId !== bron.collectieId || !Array.isArray(index.lessen)) throw mis(`${INDEX} hoort niet bij ${LIJST}.`);
  const lessen = bron.lessen.map((x) => leesLes(map, x, index.lessen)), telt = (lijst, x) => lijst.filter((y) => y === x).length, ids = lessen.map((l) => l.id), nummers = lessen.map((l) => l.l.nummer), paden = lessen.flatMap((l) => Object.values(l.vak).map((b) => b.pad)), wees = index.lessen.filter((y) => !ids.includes(y?.id));
  for (const l of lessen) {
    if (telt(ids, l.id) > 1) l.fout.push('Dit ID staat twee keer in de lijst.');
    if (telt(nummers, l.l.nummer) > 1) l.fout.push('Dit nummer staat twee keer in de lijst.');
    if (Object.values(l.vak).some((b) => telt(paden, b.pad) > 1)) l.fout.push('Een bestand van deze opdracht hoort ook bij een andere opdracht.');
  }
  lessen.sort((a, b) => Number(a.l.nummer) - Number(b.l.nummer));
  const bundel = { id: bron.collectieId, titel: bron.titel.trim().slice(0, 140), fout: [], vak: {} };
  for (const [soort, deel] of Object.entries(BUNDELDELEN)) try { bundel.vak[soort] = leesBestand(map, index.bundel?.[soort], deel); } catch (f) { bundel.fout.push(f.message); }
  return { lessen, bundel, wees: wees.map((y) => String(y?.id ?? 'zonder ID').slice(0, 100)) };
}


// ==================== WAT STAAT ER AL? ====================

const sleutelVan = (id) => `speaking/${id}`, bundelSleutel = (id) => `${BUNDEL}/${id}`, bron = (id) => Collectie.bronRij(sleutelVan(id)), hash = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 32);
const maakDelen = (soorten, vak, naam) => Object.entries(soorten).filter(([, d]) => d[3]).map(([soort, [, , , rol, eind]]) => ({ sleutel: `${rol}:${eind}`, rol, naam: `${naam} - ${eind}`, inhoud: vak[soort].inhoud }));
const delenVan = (l) => maakDelen(DELEN, l.vak, `${Collectie.naamDeel(l.titel)} (${l.l.erk})`), bundelNaam = (b) => Collectie.naamDeel(b.titel.replace(/\s*•\s*/g, ', ')), bundelDelen = (b) => maakDelen(BUNDELDELEN, b.vak, bundelNaam(b));
const afdrukken = (vak) => Object.entries(vak).map(([soort, b]) => [soort, b.afdruk, ...(b.logo ? [Logo.VERSIE] : [])]), merk = (l) => hash([l.l, afdrukken(l.vak)]), bundelMerk = (b) => hash([b.titel, afdrukken(b.vak)]);
const lesRij = (id) => rij('SELECT * FROM bibliotheek WHERE id = ?', id);

// Lijkt deze opdracht op een les die er al staat, maar die niet uit deze lijst komt? Dan melden we dat en laten we alles zoals het is.
function lijktOp(l) {
  const zelfde = (t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim(), titel = rijen("SELECT id, titel, niveau FROM bibliotheek WHERE status <> 'gearchiveerd' AND niveau = ?", l.l.erk).find((b) => zelfde(b.titel) === zelfde(l.titel));
  if (titel) return { ...titel, waarom: `Er staat al een les “${titel.titel}” (${titel.niveau}) in de bibliotheek.` };
  for (const { inhoud } of delenVan(l)) {
    const b = rij("SELECT b.id, b.titel, b.niveau FROM bibliotheek b, json_each(b.werk, '$.bestanden') j JOIN bestanden f ON f.id = j.value WHERE b.status <> 'gearchiveerd' AND f.afdruk = ? LIMIT 1", Bestanden.merkVan(inhoud));
    if (b) return { ...b, waarom: `Een bestand van deze opdracht zit al bij “${b.titel}” (${b.niveau}).` };
  }
  return null;
}
// Bepaalt voor één opdracht wat er gaat gebeuren
function stap(l) {
  if (l.fout.length) return { stand: 'fout', les: null, let_op: [] };
  const er = bron(l.id);
  if (!er) { const op = lijktOp(l); return op ? { stand: 'dubbel', les: op.id, let_op: [`${op.waarom} We lezen deze opdracht niet in, en we laten de andere les staan.`] } : { stand: 'nieuw', les: null, let_op: [] }; }
  if (er.afdruk === merk(l)) return { stand: 'zelfde', les: er.les_id, let_op: [] };
  if (lesRij(er.les_id).status === 'gearchiveerd') return { stand: 'zelfde', les: er.les_id, let_op: ['De bron is veranderd, maar deze opdracht staat in het archief. We laten hem daar staan.'] };
  return { stand: 'veranderd', les: er.les_id, let_op: ['De bron is veranderd. De nieuwe kaarten komen klaar te staan als wijziging. Bezoekers zien ze pas als jij de opdracht opnieuw publiceert.'] };
}
function stapBundel(b) {
  if (b.fout.length) return { stand: 'fout', les: null, let_op: [] };
  const er = Collectie.bronRij(bundelSleutel(b.id));
  return { stand: !er ? 'nieuw' : er.afdruk === bundelMerk(b) || lesRij(er.les_id).status === 'gearchiveerd' ? 'zelfde' : 'veranderd', les: er?.les_id ?? null, let_op: [] };
}
function kijk(invoer) {
  const map = leesMap(invoer), { lessen, bundel, wees } = leesLijst(map);
  const uit = lessen.map((l) => ({ id: l.id, nummer: l.l.nummer, titel: l.titel, voor: [l.l.erk, l.l.schoolsoort, Array.isArray(l.l.leerwegen) && l.l.leerwegen.join('/'), l.l.leerjaar && `klas ${l.l.leerjaar}`].filter(Boolean).join(', '), vorm: l.l.werkvorm, start: l.l.toegangBijEersteImport, bestanden: Object.keys(l.vak).length, fout: l.fout, ...stap(l) }));
  const pak = stapBundel(bundel), komt = (s) => ['nieuw', 'veranderd'].includes(s), logos = [...lessen.filter((l, n) => komt(uit[n].stand)), ...(komt(pak.stand) ? [bundel] : [])].flatMap((x) => Object.values(x.vak)).filter((b) => b.logo).length;
  return { map, rijen: uit, bundel: { titel: bundel.titel, fout: bundel.fout, bestanden: Object.keys(bundel.vak).length, ...pak }, wees, goed: uit.filter((r) => r.stand !== 'fout').length, logos };
}


// ==================== INLEZEN ====================

const NODIG = (l) => `Eén printblad per tweetal, enkelzijdig geprint.${l.x.rollen.A.logo || l.x.rollen.A.spel ? ' Een potlood per leerling.' : ''}`;
const gegevens = (l) => ({
  soort: 'les', erk: [l.l.erk], vaardigheden: ['Speaking'], schoolsoorten: [...new Set(l.l.leerwegen.map((t) => RICHTING[t]))], leerjaren: [l.l.leerjaar], lessen: 1, duur: l.l.richttijdMinuten, onderwerpen: [kap(l.l.thema.trim(), 60)],
  samenvatting: kap(l.l.omschrijving.trim(), 220), doelen: [kap(l.l.leerdoel.trim(), 200)], zoekwoorden: ['spreekopdracht', 'rolkaarten', l.l.werkvorm === 'Gesprek' ? 'gespreksvaardigheid' : 'korte presentatie'], werkvormen: ['Tweetallen', l.l.werkvorm],
  fasen: FASEN.reduce((n, [, min]) => n + min, 0) === l.l.richttijdMinuten ? FASEN.map(([naam, min, wat]) => ({ naam, min, wat, les: 1 })) : [], nodig: NODIG(l), rechten: { maker: 'English Hub', bron: '', akkoord: false },
});
// De kaarten en de docentaanwijzingen bewaren we in drie aparte bestanden. Op kaart A staat niets van rol B, en op geen van beide iets voor de docent.
function bewaarSpreek({ l, x }) {
  const samen_ = { id: x.id, nummer: x.nummer, titel: x.titel, begint: l.begint, situatie: x.situatie, startvolgorde: x.startvolgorde, succescriterium: x.succescriterium, afspraak: x.afspraak, hulpvraag: x.hulpvraag }, zet = (w) => Bestanden.bewaarInhoud(Buffer.from(JSON.stringify(w), 'utf8'));
  return { id: x.id, nummer: Number(x.nummer), vorm: l.werkvorm, begint: l.begint, spreektijd: l.spreekbeurtSecondenPerLeerling, a: zet({ ...samen_, letter: 'A', rol: x.rollen.A }), b: zet({ ...samen_, letter: 'B', rol: x.rollen.B }), docent: zet({ id: x.id, nummer: x.nummer, titel: x.titel, ...Object.fromEntries(DOCENTDELEN.map((k) => [k, x.docent[k]])) }) };
}
const NAMEN = { 'werkblad-pdf': 'het printblad', 'rol-a': 'de kaart voor rol A', 'rol-b': 'de kaart voor rol B' };
const plekVan = (lesId) => { const werk = JSON.parse(lesRij(lesId).werk); return { bestanden: werk.bestanden, rollen: werk.pakket.rollen, p: werk.pakket }; };
// Laat de computer de pdf's nakijken, en zet de keuze "gratis of betaald" bij het printblad. De twee rolkaarten volgen die keuze.
function zetToegang(ik, lesId, na, toegang) {
  const plek = plekVan(lesId), let_op = [];
  for (const [sleutel, id] of Object.entries(na)) {
    const rol = sleutel.split(':')[0], waarom = Object.hasOwn(NAMEN, rol) && plek.bestanden.includes(id) ? Keuring.waaromNiet(Pakket.bestandRij(id), plek) : '';
    if (waarom && toegang === 'gratis') let_op.push(`${NAMEN[rol].replace(/^./, (c) => c.toUpperCase())} staat nog niet op gratis. ${waarom}`);
    if (rol === 'werkblad-pdf' && toegang && !(waarom && toegang === 'gratis')) Keuring.zet(lesId, id, { toegang }, ik.id);
  }
  return let_op;
}
const bewaardVan = (lesId) => JSON.parse(rij('SELECT bestanden FROM winkel_bronnen WHERE les_id = ?', lesId).bestanden);
const onthoud = (sleutel, extra) => { const er = Collectie.bronRij(sleutel); doe('UPDATE winkel_bronnen SET bestanden = ?, gezien = ? WHERE sleutel = ?', JSON.stringify({ ...JSON.parse(er.bestanden), ...extra }), nu(), sleutel); };

// Een bestaande les of het pakket bijwerken met een veranderde bron. Een bestand dat jij zelf hebt weggehaald of vervangen, laten we zo.
function werkBij(ik, { sleutel, collectie, afdruk, erk, delen, spreek = null }) {
  const er = Collectie.bronRij(sleutel), les = lesRij(er.les_id), had = JSON.parse(er.bestanden), { bestanden, pakket } = JSON.parse(les.werk), regels = Keuring.regelsVan(les.id), eigen = delen.filter((d) => had[d.sleutel] && !bestanden.includes(had[d.sleutel])), mee = delen.filter((d) => !eigen.includes(d));
  Collectie.zetLes(ik, { sleutel, collectie, afdruk, titel: les.titel, erk, delen: mee, platen: [], gegevens: { punten: pakket.punten }, spreek, herkomst: les.herkomst });
  const na = bewaardVan(les.id);
  onthoud(sleutel, { ...had, ...na });
  // Wie het bestand mag openen, verhuist mee naar het nieuwe bestand
  const plek = plekVan(les.id), let_op = eigen.length ? [`Dit heb je zelf vervangen of weggehaald, dus dat blijft zo: ${C.lijstje(eigen.map((d) => NAMEN[d.rol] ?? d.naam))}.`] : [];
  for (const d of mee) {
    const oud = regels.get(had[d.sleutel])?.toegang, id = na[d.sleutel], b = Pakket.bestandRij(id), waarom = b.soort === 'pdf' && b.doelgroep === 'leerling' ? Keuring.waaromNiet(b, plek) : '';
    if (!oud || id === had[d.sleutel]) continue;
    if (oud === 'gratis' && waarom) let_op.push(`Het nieuwe bestand is nog niet gratis: ${d.naam}. ${waarom}`); else Keuring.zet(les.id, id, { toegang: oud }, ik.id);
  }
  return let_op;
}

// Het hele pakket: alle kaarten in één pdf, dezelfde kaarten in Word, en de docentenhandleiding. Het verwijst naar dezelfde opdrachten, dus er komt
// geen tweede kopie. Een pakket verwijst naar versies die online staan. Staat een opdracht nog niet online, dan komt hij er bij een volgende keer bij.
const pakketgegevens = (b, lessen) => ({
  soort: 'reeks', erk: [...new Set(lessen.map((l) => l.l.erk))], vaardigheden: ['Speaking'], schoolsoorten: [...new Set(lessen.flatMap((l) => l.l.leerwegen.map((t) => RICHTING[t])))], leerjaren: [...new Set(lessen.map((l) => l.l.leerjaar))].sort(), lessen: 1, duur: 12, onderwerpen: ['Spreekopdrachten'],
  samenvatting: 'Spreekopdrachten voor tweetallen, met alle kaarten in één pdf, een versie in Word om aan te passen en de docentenhandleiding.', doelen: ['Een kort gesprek in het Engels voeren over een bekend onderwerp', 'In het Engels kort iets vertellen, uitleggen of beschrijven'],
  zoekwoorden: ['spreekopdrachten', 'spreekkaarten', 'rolkaarten'], werkvormen: ['Tweetallen', ...VORMEN], fasen: FASEN.map(([naam, min, wat]) => ({ naam, min, wat, les: 1 })), voorbereiding: 'Kies een opdracht en print per tweetal één blad, enkelzijdig. Knip op de stippellijn.', nodig: 'Eén printblad per tweetal. Bij sommige opdrachten ook een potlood.',
  steun: 'In de docentenhandleiding staat bij elke opdracht hulp voor basis.', uitdaging: 'In de docentenhandleiding staat bij elke opdracht een extra uitdaging voor kader.', uitzondering: 'Bij spreekopdrachten hoort geen PowerPoint. De controlepunten staan in de docentenhandleiding.', rechten: { maker: 'English Hub', bron: '', akkoord: false },
});
function leesBundel(ik, b, lessen, online) {
  const { stand: wat, les } = stapBundel(b), sleutel = bundelSleutel(b.id), uit = { titel: b.titel, les, stand: wat, erbij: 0, let_op: [] };
  if (wat === 'fout') return { ...uit, let_op: b.fout };
  return samen(() => {
    if (wat === 'nieuw') uit.les = Collectie.zetLes(ik, { sleutel, collectie: BUNDEL, afdruk: bundelMerk(b), titel: veld(b.titel, 'titel', { max: 140 }), erk: lessen[0].l.erk, delen: bundelDelen(b), platen: [], gegevens: pakketgegevens(b, lessen), herkomst: `lesmap: ${b.id}` }).id;
    else if (wat === 'veranderd') uit.let_op.push(...werkBij(ik, { sleutel, collectie: BUNDEL, afdruk: bundelMerk(b), erk: lessen[0].l.erk, delen: bundelDelen(b) }));
    const er = lesRij(uit.les), had = bewaardVan(uit.les), werk = JSON.parse(er.werk);
    if (er.status === 'gearchiveerd') return uit;
    // Welke opdrachten zijn er nog nooit in gezet? Haalde jij er zelf een uit, dan komt die niet terug.
    const erbij = lessen.map((l) => [l.id, C.opId(bron(l.id)?.les_id)]).filter(([id, x]) => x && !Object.hasOwn(had, `bevat:${id}`));
    if (erbij.length) {
      const nummer = (versie) => C.versie(versie)?.p.spreek?.nummer ?? 999, bevat = [...new Set([...werk.pakket.bevat, ...erbij.map(([, x]) => x.versie)])].sort((x, y) => nummer(x) - nummer(y));
      werk.pakket = Pakket.lees({ ...werk.pakket, bevat }, werk.bestanden);
      doe('UPDATE bibliotheek SET werk = ?, gewijzigd = ?, revisie = revisie + 1 WHERE id = ?', JSON.stringify(werk), nu(), uit.les);
      onthoud(sleutel, Object.fromEntries(erbij.map(([id, x]) => [`bevat:${id}`, x.versie])));
      uit.erbij = erbij.length;
    }
    const mist = lessen.filter((l) => !Object.hasOwn(bewaardVan(uit.les), `bevat:${l.id}`)).length;
    if (mist) uit.let_op.push(`${tel(mist, 'opdracht zit', 'opdrachten zitten')} nog niet in het pakket, want ${mist === 1 ? 'die staat' : 'die staan'} nog niet online. Publiceer eerst de opdrachten. Lees de map daarna nog een keer in.`);
    if (online && wat === 'nieuw' && !mist) Bibliotheek.maakVersie(lesRij(uit.les), ik.id, 'Ingelezen uit de lesmap');
    return uit;
  });
}
//   online   alleen in de testomgeving: zet nieuwe opdrachten meteen online, net als de lessen van de website. Op een echte server komt alles
//            binnen als concept, en publiceer jij het zelf.
function lees(ik, invoer, { online = false } = {}) {
  const map = leesMap(invoer), { lessen, bundel } = leesLijst(map), meteen = online && proef, uit = { map, online: meteen, nieuw: [], veranderd: [], zelfde: [], conflicten: [], fouten: [], bundel: null };
  for (const l of lessen) {
    const { stand: wat, les, let_op } = stap(l), kort = { id: l.id, nummer: l.l.nummer, titel: l.titel, les, let_op };
    if (wat === 'fout') { uit.fouten.push({ ...kort, fout: l.fout[0] }); continue; }
    if (wat === 'dubbel') { uit.conflicten.push(kort); continue; }
    if (wat === 'zelfde') { doe('UPDATE winkel_bronnen SET gezien = ? WHERE sleutel = ?', nu(), sleutelVan(l.id)); uit.zelfde.push(kort); continue; }
    // Alles van één opdracht gaat samen, of helemaal niet. Zo staat er nooit een halve opdracht, of een betaalde kaart zonder slot.
    uit[wat].push(samen(() => {
      const basis = { sleutel: sleutelVan(l.id), collectie: 'speaking', afdruk: merk(l), erk: l.l.erk, delen: delenVan(l), spreek: bewaarSpreek(l) };
      if (wat === 'veranderd') return { ...kort, let_op: [...let_op, ...werkBij(ik, basis)] };
      const { id } = Collectie.zetLes(ik, { ...basis, titel: veld(l.titel, 'titel', { max: 140 }), platen: [], gegevens: gegevens(l), herkomst: `lesmap: ${l.id}`, online: meteen, notitie: 'Ingelezen uit de lesmap' });
      return { ...kort, les: id, let_op: zetToegang(ik, id, bewaardVan(id), l.l.toegangBijEersteImport === 'gratis' ? 'gratis' : 'los') };
    }));
  }
  const goed = lessen.filter((l) => !l.fout.length && bron(l.id));
  if (goed.length) uit.bundel = leesBundel(ik, bundel, goed, meteen && goed.length === lessen.length);
  leg(ik, { handeling: 'spreekopdrachten ingelezen', soort: 'winkel', id: 'speaking', na: { nieuw: uit.nieuw.length, veranderd: uit.veranderd.length, zelfde: uit.zelfde.length, conflicten: uit.conflicten.length, fouten: uit.fouten.length, online: meteen } });
  return uit;
}
// Zijn er meer lesmappen? Dan staat de map met de meeste nieuwe opdrachten vooraan.
const aantalNieuw = (map) => { try { return alsJson(fs.readFileSync(path.join(map, LIJST))).lessen.filter((l) => !bron(l?.id)).length; } catch { return 0; } };
const stand = () => ({ plekken: plekken().map((map) => [map, aantalNieuw(map)]).sort((a, b) => b[1] - a[1]).map(([map]) => map), advies: advies(), aantal: rij("SELECT COUNT(*) AS n FROM winkel_bronnen WHERE collectie = 'speaking'").n, verwacht: Bronnen.COLLECTIES.speaking.verwacht, pakket: rij('SELECT les_id FROM winkel_bronnen WHERE collectie = ?', BUNDEL)?.les_id ?? null });
const zin = (uit) => [uit.nieuw.length && `${tel(uit.nieuw.length, 'spreekopdracht', 'spreekopdrachten')} erbij ${uit.online ? 'en online' : 'als concept'}`, uit.veranderd.length && `${tel(uit.veranderd.length, 'opdracht heeft', 'opdrachten hebben')} een wijziging die klaarstaat`, uit.zelfde.length && `${tel(uit.zelfde.length, 'opdracht was', 'opdrachten waren')} er al`, uit.conflicten.length && `${tel(uit.conflicten.length, 'opdracht lijkt', 'opdrachten lijken')} op een andere les en ${uit.conflicten.length === 1 ? 'is' : 'zijn'} niet ingelezen`, uit.fouten.length && `${tel(uit.fouten.length, 'opdracht', 'opdrachten')} niet ingelezen`, uit.bundel?.stand === 'nieuw' && 'het lespakket is gemaakt'].filter(Boolean).join(', ');

module.exports = { NAAM, LIJST, BUNDEL, stand, kijk, lees, zin, volgRoute };
