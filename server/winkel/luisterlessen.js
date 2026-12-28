'use strict';

// Docentenbibliotheek: een lesmap met luisterlessen inlezen.
//
// Er zijn meer lesmappen: English-Hub-Listening-3BK, English-Hub-Listening-A2-19-21, en later misschien nog meer. Ze werken allemaal hetzelfde.
// In elke map staat manifest.json. Dat is de lijst met lessen. Bij elke les horen zeven bestanden: de opname, het werkblad en de
// docentenhandleiding (elk in pdf en Word), en twee lijsten met gegevens: de vragen voor de leerling, en apart daarvan de antwoorden.
// Een map zoals English-Hub-A1-Lang heeft geen manifest.json, maar twee lijsten voor alle lessen samen. Die zet luisterset.js eerst om.
//
//   1. kijk    controleert alles en zegt wat er niet klopt. Er verandert niets.
//   2. lees    zet de lessen die er nog niet zijn klaar als concept.
//
// Staat een les er al? Dan zetten we er alleen bij wat we nog nooit hebben ingelezen. Wat jij zelf hebt veranderd, blijft altijd staan.
// We nemen kopieën van de bestanden over, naast de database. Daarna mag de map weg of ergens anders staan.
// Staat er een oud logo op, of ontbreekt het? Dan zetten we op de kopie het logo van de website (logo.js). Lessen die er al waren voordat dit
// kon, krijgen het logo met "zetLogos". Dat start je met: node hulp/luisterlessen-lezen.js --logo
// De map blijft buiten de website en buiten GitHub. Een verwijzing die buiten de map wijst, lezen we nooit.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { website } = require('../instellingen');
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
const Logo = require('./logo');
const Luisterset = require('./luisterset');
const Mp3 = require('./mp3');
const Pakket = require('./pakket');
const { inMap, gewonePlekken, kap } = require('./startset');

const NAAM = 'English-Hub-Listening-3BK', LIJST = 'manifest.json', SCHEMA = 'english-hub-listening-3bk-v1', GROOTST = 20 * 1024 * 1024;

// Elk bestand in de lijst: in welke map het hoort, wat voor bestand het is, en wat het in de bibliotheek wordt
const DELEN = {
  audio: ['audio', 'mp3', 'de opname', 'audio', 'Opname.mp3'],
  worksheetPdf: ['leerling', 'pdf', 'het werkblad (pdf)', 'werkblad-pdf', 'Werkblad.pdf'],
  editableWorksheet: ['docent', 'docx', 'het werkblad (Word)', 'werkblad-docx', 'Werkblad.docx'],
  teacherPdf: ['docent', 'pdf', 'de docentenhandleiding (pdf)', 'handleiding', 'Docentenhandleiding.pdf'],
  editableTeacherGuide: ['docent', 'docx', 'de docentenhandleiding (Word)', 'handleiding-docx', 'Docentenhandleiding.docx'],
  studentData: ['leerling', 'json', 'de vragen', null], teacherData: ['docent', 'json', 'de antwoorden en de luistertekst', null],
};
const RICHTING = { basis: 'vmbo-bb', kader: 'vmbo-kb', gl: 'vmbo-gt', tl: 'vmbo-gt', 'gl/tl': 'vmbo-gt' };
// Het lesverloop is bij elke les hetzelfde. In de handleiding staat het uitgebreider, met tips bij deze opname.
const FASEN = [['Vooraf', 3, 'Praat over de startvraag en voorspel een paar Engelse woorden.'], ['Eerste keer luisteren', 4, 'Luister naar de hele opname en maak vraag 1.'], ['Tweede keer luisteren', 6, 'Luister nog een keer en maak vraag 2 tot en met 10.'], ['Samen nabespreken', 5, 'Vergelijk de antwoorden en luister moeilijke stukjes terug.'], ['Samen oefenen', 7, 'Speel zelf een kort gesprek en sluit af met de slotvraag.']];
const STEMMEN = 'Zelf ontwikkeld lesmateriaal. De gesprekken en de geluiden zijn met de computer gemaakt. Het zijn geen opnames van echte mensen.';


// ==================== DE MAP VINDEN ====================

const heeftManifest = (map) => { try { return fs.statSync(path.join(map, LIJST)).isFile(); } catch { return false; } };
const heeftLijst = (map) => heeftManifest(map) || Luisterset.lijsten(map) !== null;
// Uitpakken in Windows geeft soms een map in een map met dezelfde naam
const echteMap = (map) => [map, path.join(map, path.basename(map)), path.join(map, NAAM)].find(heeftLijst) ?? null;
function plekken() {
  const uit = new Set();
  for (const map of gewonePlekken()) {
    let namen = []; try { namen = fs.readdirSync(map, { withFileTypes: true }).filter((d) => d.isDirectory() && /^English-Hub-(?:Listening|[ABC][12]-)/i.test(d.name)).map((d) => d.name); } catch { continue; }
    for (const n of namen) { const m = echteMap(path.join(map, n)); if (m && !inMap(m, website)) uit.add(m); }
  }
  return [...uit];
}
const advies = () => path.join(path.dirname(website), NAAM);
function leesMap(invoer) {
  const tekst = String(invoer ?? '').trim().replace(/^"(.*)"$/, '$1');
  if (!tekst || tekst.length > 400 || tekst.includes('\0') || !path.isAbsolute(tekst)) throw mis(`Vul het hele adres van de map in. Bijvoorbeeld: ${advies()}`);
  // Je mag ook de lijst zelf aanwijzen, zoals manifest.json, of de map Leerlingen of Docent
  const vanaf = path.resolve(/\.json$/i.test(tekst) ? path.dirname(tekst) : tekst), map = [Luisterset.LEERLING, Luisterset.DOCENT].includes(path.basename(vanaf)) ? path.dirname(vanaf) : vanaf, echt = echteMap(map);
  if (!echt) throw mis(`In deze map staan geen luisterlessen. Is de zip al uitgepakt? Kies de map waar ${LIJST} in staat, of de map waar Leerlingen en Docent in staan.`);
  const vast = fs.realpathSync(echt);
  if (inMap(vast, fs.realpathSync(website))) throw mis('Deze map staat in de map van de website. Dan kan iedereen bij de antwoorden. Zet de map ernaast en kies hem opnieuw.');
  return vast;
}


// ==================== DE LESSEN CONTROLEREN ====================

const hash = (inhoud) => crypto.createHash('sha256').update(inhoud).digest('hex');
const alsJson = (inhoud) => JSON.parse(inhoud.toString('utf8').replace(/^\ufeff/, ''));
function leesBestand(map, pad, [plek, soort, wat]) {
  if (typeof pad !== 'string' || !pad) throw new Error(`Dit ontbreekt: ${wat}.`);
  if (!/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:json|mp3|pdf|docx)$/.test(pad) || !pad.startsWith(`${plek}/`) || !pad.endsWith(`.${soort}`)) throw new Error(`Bij ${wat} staat een verwijzing die niet klopt: “${pad.slice(0, 80)}”.`);
  let echt; try { echt = fs.realpathSync(path.join(map, pad)); } catch { throw new Error(`Dit bestand staat niet in de map: “${pad}”.`); }
  if (!inMap(echt, map)) throw new Error(`“${pad}” wijst naar een plek buiten de map.`);
  const staat = fs.statSync(echt);
  if (!staat.isFile() || !staat.size) throw new Error(`“${pad}” is leeg.`);
  if (staat.size > GROOTST) throw new Error(`“${pad}” is groter dan 20 MB.`);
  let inhoud = fs.readFileSync(echt), logo = false; const kaal = hash(inhoud);
  if (['pdf', 'docx'].includes(soort)) try { const met = Logo.zet(inhoud, soort); logo = met.aantal > 0; inhoud = met.inhoud; } catch { /* kunnen we het bestand niet lezen, dan blijft het zoals het is. De controle hieronder meldt het */ }
  if (soort !== 'json') { const open = Bestanden.opent(inhoud, soort); if (open && open.goed === false) throw new Error(`“${pad}” opent niet goed: ${open.uitleg}`); }
  return { pad, op: echt, soort, inhoud, logo, kaal, afdruk: hash(inhoud) };
}

// De gegevens moeten precies kloppen, want de pagina op het scherm gebruikt ze zonder ze te veranderen
const VERBODEN = ['answers', 'correctchoice', 'explanation', 'modelanswer', 'acceptedanswers', 'transcript', 'teachernotes', 'solution', 'solutions'];
const namenIn = (x) => (x && typeof x === 'object' ? [...(Array.isArray(x) ? [] : Object.keys(x)), ...Object.values(x).flatMap(namenIn)] : []);
const isTekst = (x) => typeof x === 'string' && x.trim() !== '';
const isStuk = (x, einde) => Number.isInteger(x?.startMs) && Number.isInteger(x?.endMs) && x.startMs >= 0 && x.startMs < x.endMs && x.endMs <= einde;
function keurVragen(l, s, d) {
  const fout = [], eis = (goed, tekst) => { if (!goed) fout.push(tekst); }, vragen = Array.isArray(s.questions) ? s.questions : [], nummers = vragen.map((q) => q?.number), ids = vragen.map((q) => q?.id), antwoorden = Array.isArray(d.answers) ? d.answers : [], tekst = Array.isArray(d.transcript) ? d.transcript : [];
  eis(s.lessonId === l.id && d.lessonId === l.id, 'De gegevens horen bij een andere les.');
  eis(!namenIn(s).some((k) => VERBODEN.includes(k.toLowerCase())), 'In de gegevens voor de leerling staan ook antwoorden.');
  eis(vragen.length > 0 && nummers.every((n, i) => n === i + 1) && new Set(ids).size === vragen.length, 'De nummers van de vragen kloppen niet.');
  eis(Array.isArray(s.instructions) && s.instructions.length > 0 && s.instructions.every((r) => Number.isInteger(r?.round) && isTekst(r.text) && Array.isArray(r.questionNumbers)) && JSON.stringify(s.instructions.flatMap((r) => r.questionNumbers)) === JSON.stringify(nummers), 'De luisterrondes passen niet bij de vragen.');
  // Na het luisteren: een gesprek op twee niveaus met een slotvraag, of een zin met een korte spreektaak (luisterset.js)
  eis(isTekst(s.before) && (s.after?.target ? ['target', 'meaning', 'task', 'tone'] : ['title', 'task', 'help', 'extra', 'exitQuestion', 'reflection']).every((k) => isTekst(s.after?.[k])) && (!s.after.target || isStuk(s.after.toneReplay, l.audioDurationMs)), 'Er ontbreekt een tekst voor of na het luisteren.');
  eis(tekst.length > 1 && tekst.every((r) => isTekst(r?.speaker) && isTekst(r.text) && isStuk(r, l.audioDurationMs)), 'De luistertekst of de tijden daarin kloppen niet.');
  eis(d.teacherNotes && typeof d.teacherNotes === 'object' && !Array.isArray(d.teacherNotes) && Object.entries(d.teacherNotes).every(([k, v]) => (k.endsWith('Seconds') ? Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) : typeof v === 'string')), 'De tips voor de docent kloppen niet.');
  eis(antwoorden.length === vragen.length, `Er zijn ${tel(vragen.length, 'vraag', 'vragen')} en ${tel(antwoorden.length, 'antwoord', 'antwoorden')}.`);
  for (const [i, q] of vragen.entries()) {
    const nr = `Vraag ${i + 1}`, x = antwoorden.filter((a) => a?.questionId === q?.id);
    if (!q || !isTekst(q.question) || !isTekst(q.id) || !['single-choice', 'short-answer'].includes(q.kind)) { fout.push(`${nr} is niet compleet.`); continue; }
    eis([q.note, q.placeholder].every((t) => t === undefined || isTekst(t)), `${nr}: de aanwijzing ontbreekt.`);
    eis(q.points === 1, `${nr} is geen 1 punt waard.`);
    eis(isStuk(q.replay, l.audioDurationMs), `${nr} heeft geen goede tijd om terug te luisteren.`);
    if (x.length !== 1 || !isTekst(x[0].explanation)) { fout.push(`${nr} heeft geen antwoord met uitleg.`); continue; }
    if (q.kind === 'single-choice') eis(q.options && Object.keys(q.options).length > 1 && Object.entries(q.options).every(([k, t]) => /^[A-F]$/.test(k) && isTekst(t)) && Object.hasOwn(q.options, x[0].correctChoice ?? ''), `${nr}: het goede antwoord staat niet bij de keuzes.`);
    else eis(isTekst(x[0].modelAnswer) && Array.isArray(x[0].acceptedAnswers) && x[0].acceptedAnswers.every(isTekst), `${nr}: het voorbeeldantwoord ontbreekt.`);
  }
  eis(l.maxScore === vragen.reduce((n, q) => n + (q?.points ?? 0), 0), 'Het puntentotaal klopt niet met de vragen.');
  return fout;
}

//   set   alleen bij een map met twee lijsten: de vragen en de antwoorden die luisterset.js al heeft omgezet
function leesLes(map, x, set = null) {
  const l = x && typeof x === 'object' ? x : {}, id = String(l.id ?? ''), titel = String(l.title ?? '').trim(), fout = [...(set?.fout ?? [])], vak = {};
  const eis = (goed, tekst) => { if (!goed) fout.push(tekst); };
  eis(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length <= 100, 'Het ID van deze les klopt niet.');
  eis(titel && titel.length <= 140, 'De titel ontbreekt of is te lang.');
  eis(l.skill === 'listening', 'Dit is geen luisterles.');
  eis(Pakket.ERK.includes(l.cefr), 'Het ERK-niveau ontbreekt.');
  if (set && !set.docent) return { id: id.slice(0, 100) || 'zonder ID', titel, l, fout, vak };
  eis(l.schoolType === 'vmbo' && Array.isArray(l.tracks) && l.tracks.length > 0 && l.tracks.every((t) => Object.hasOwn(RICHTING, t)) && (set ? l.year === null : [1, 2, 3, 4].includes(l.year)), 'De schoolsoort of de klas klopt niet.');
  eis(l.language === 'nl' && l.audioLanguage === 'en', 'De taal van de les of de opname klopt niet.');
  eis(Number.isInteger(l.durationMinutes) && l.durationMinutes > 0 && l.durationMinutes <= 240 && Number.isInteger(l.audioDurationMs) && l.audioDurationMs >= 1000, 'De lestijd of de lengte van de opname ontbreekt.');
  eis(isTekst(l.summary) && isTekst(l.objective), 'De samenvatting of het leerdoel ontbreekt.');
  for (const [soort, deel] of Object.entries(set ? Luisterset.DELEN : DELEN)) try { vak[soort] = leesBestand(map, l.files?.[soort], deel); } catch (f) { fout.push(f.message); }
  if (vak.audio) { const ms = Math.round(Mp3.duur(vak.audio.inhoud) ?? 0); if (Math.abs(ms - l.audioDurationMs) > 500) fout.push(`De opname duurt ${C.klok(ms)}, maar in de lijst staat ${C.klok(l.audioDurationMs || 0)}.`); }
  if (set) {
    if (namenIn(set.bron).some((k) => VERBODEN.includes(k.toLowerCase()))) fout.push('In de gegevens voor de leerling staan ook antwoorden.');
    for (const [soort, gegevens_] of [['studentData', set.leerling], ['teacherData', set.docent]]) { const inhoud = Buffer.from(JSON.stringify(gegevens_), 'utf8'); vak[soort] = { pad: `${id}/${soort}`, op: null, soort: 'json', inhoud, afdruk: hash(inhoud) }; }
  }
  if (vak.studentData && vak.teacherData) { let s, d; try { s = alsJson(vak.studentData.inhoud); d = alsJson(vak.teacherData.inhoud); } catch { fout.push('De vragen of de antwoorden zijn beschadigd.'); } if (s && d) fout.push(...keurVragen(l, s, d)); }
  return { id: id.slice(0, 100) || 'zonder ID', titel, l, fout, vak };
}
function haalLijst(map, pad) {
  const op = fs.realpathSync(path.join(map, pad)), naam = path.basename(pad);
  if (!inMap(op, map)) throw mis(`${naam} wijst naar een plek buiten de map.`);
  if (fs.statSync(op).size > 2 * 1024 * 1024) throw mis(`${naam} is te groot. Dit is niet de lijst die we verwachten.`);
  try { return alsJson(fs.readFileSync(op)); } catch { throw mis(`${naam} is beschadigd. De computer kan de lijst niet lezen.`); }
}
function leesLijst(map) {
  const paar = heeftManifest(map) ? null : Luisterset.lijsten(map), bron = haalLijst(map, paar ? paar[0] : LIJST), set = paar && Luisterset.lees(bron, haalLijst(map, paar[1]));
  if (paar ? !set : bron?.schema !== SCHEMA || !Array.isArray(bron.lessons) || !bron.lessons.length) throw mis(`Dit is geen lesmap met luisterlessen. In ${paar ? path.basename(paar[0]) : LIJST} staan andere gegevens dan we verwachten.`);
  const lessen = set ? set.slice(0, 60).map((x) => leesLes(map, x.l, x)) : bron.lessons.slice(0, 60).map((x) => leesLes(map, x)), ids = lessen.map((l) => l.id), paden = lessen.flatMap((l) => Object.values(l.vak).map((b) => b.pad));
  for (const l of lessen) {
    if (ids.filter((x) => x === l.id).length > 1) l.fout.push('Dit ID staat twee keer in de lijst.');
    if (Object.values(l.vak).some((b) => paden.filter((p) => p === b.pad).length > 1)) l.fout.push('Een bestand van deze les hoort ook bij een andere les.');
  }
  return lessen;
}


// ==================== WAT STAAT ER AL? ====================

const sleutelVan = (id) => `listening/${id}`, bronVan = Collectie.bronRij, bron = (id) => bronVan(sleutelVan(id));
const net = (l) => `${Collectie.naamDeel(l.titel)} (${l.l.cefr})`;
const delenVan = (l) => Object.entries(DELEN).filter(([soort, d]) => d[3] && l.vak[soort]).map(([soort, [, , , rol, naam]]) => ({ sleutel: `${rol}:${naam}`, rol, naam: `${net(l)} - ${naam}`, inhoud: l.vak[soort].inhoud }));
// De voorbeelden horen bij het werkblad. Is dat veranderd, dan gebruiken we de oude plaatjes niet.
const platenVan = (l) => { const v = Collectie.klaar(sleutelVan(l.id)); return v && v.van.pdf === l.vak.worksheetPdf.afdruk ? v.platen.map((p, i) => ({ sleutel: `voorbeeld:${i + 1}`, naam: `${l.id}-${i + 1}.jpg`, tekst: p.tekst, inhoud: Collectie.extra(`voorbeelden/${p.bestand}`) })).filter((p) => p.inhoud) : []; };
const merkMet = (l, van) => hash(JSON.stringify([l.l, Object.entries(l.vak).map(([soort, b]) => [soort, van(b)])])).slice(0, 32), merk = (l) => merkMet(l, (b) => b.afdruk);
// Is de lesmap nog dezelfde als toen we hem inlazen? Een les van voordat wij het logo erop zetten, heeft het merk van de bestanden zonder logo.
const zelfdeBron = (l, er) => [merk(l), merkMet(l, (b) => b.kaal ?? b.afdruk)].includes(er.afdruk);

// Lijkt deze les op een les die er al staat, maar die niet uit deze lijst komt? Dan melden we dat en laten we alles zoals het is.
function lijktOp(l) {
  const zelfde = (t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim(), eigen = bron(l.id)?.les_id ?? '', delen = delenVan(l).map((d) => d.inhoud);
  const titel = rijen("SELECT id, titel, niveau FROM bibliotheek WHERE status <> 'gearchiveerd' AND niveau = ? AND id <> ?", l.l.cefr, eigen).find((b) => zelfde(b.titel) === zelfde(l.titel));
  if (titel) return { ...titel, waarom: `Er staat al een les “${titel.titel}” (${titel.niveau}) in de bibliotheek.` };
  for (const inhoud of delen) {
    const b = rij("SELECT b.id, b.titel, b.niveau FROM bibliotheek b, json_each(b.werk, '$.bestanden') j JOIN bestanden f ON f.id = j.value WHERE b.status <> 'gearchiveerd' AND b.id <> ? AND f.afdruk = ? LIMIT 1", eigen, Bestanden.merkVan(inhoud));
    if (b) return { ...b, waarom: `Een bestand van deze les zit al bij “${b.titel}” (${b.niveau}).` };
  }
  return null;
}
// Bepaalt voor één les wat er gaat gebeuren
function stap(l) {
  if (l.fout.length) return { stand: 'fout', les: null, let_op: [] };
  const er = bron(l.id);
  if (!er) { const op = lijktOp(l); return op ? { stand: 'dubbel', les: op.id, let_op: [`${op.waarom} We lezen deze les niet in, en we laten de andere les staan.`] } : { stand: 'nieuw', les: null, let_op: [] }; }
  const had = JSON.parse(er.bestanden), mist = [...delenVan(l), ...platenVan(l)].filter((d) => !Object.hasOwn(had, d.sleutel)), anders = !zelfdeBron(l, er) ? ['De bron is anders dan toen je deze les inlas. Je les in de bibliotheek blijft zoals hij is.'] : [];
  return { stand: mist.length ? 'aanvullen' : anders.length ? 'veranderd' : 'zelfde', les: er.les_id, let_op: anders };
}
function kijk(invoer) {
  const map = leesMap(invoer), lessen = leesLijst(map);
  Collectie.vergeet();
  const uit = lessen.map((l) => ({ id: l.id, titel: l.titel, voor: [l.l.cefr, l.l.schoolType, l.l.tracks?.length < 3 && l.l.tracks.join('/'), l.l.year && `klas ${l.l.year}`].filter(Boolean).join(', '), opname: l.l.audioDurationMs ? C.klok(l.l.audioDurationMs) : '', bestanden: Object.values(l.vak).filter((b) => b.op).length, vragen: l.fout.length ? 0 : l.l.maxScore, fout: l.fout, ...stap(l) }));
  return { map, rijen: uit, bestanden: uit.reduce((n, r) => n + r.bestanden, 0), goed: uit.filter((r) => r.stand !== 'fout').length, logos: lessen.flatMap((l) => Object.values(l.vak)).filter((b) => b.logo).length };
}


// ==================== INLEZEN ====================

const gegevens = ({ l }) => ({
  soort: 'les', erk: [l.cefr], vaardigheden: ['Listening'], schoolsoorten: [...new Set(l.tracks.map((t) => RICHTING[t]))], leerjaren: l.year ? [l.year] : [], lessen: 1, duur: l.durationMinutes, punten: l.maxScore,
  samenvatting: kap(l.summary.trim(), 220), doelen: [kap(l.objective.trim(), 200)], zoekwoorden: [...(Array.isArray(l.searchTerms) ? l.searchTerms : []).filter(isTekst).map((t) => kap(t.trim(), 200)), 'luisteren', 'luisterles', 'dialogue'].slice(0, 20),
  fasen: FASEN.reduce((n, [, min]) => n + min, 0) === l.durationMinutes ? FASEN.map(([naam, min, wat]) => ({ naam, min, wat, les: 1 })) : [], werkvormen: l.werkvormen ?? ['Tweetallen', 'Klassikaal', 'Rollenspel'],
  nodig: 'Geluid in de klas. Een werkblad per leerling, of de vragen op het scherm.', rechten: { maker: 'English Hub', bron: STEMMEN, akkoord: false },
});
// Na publicatie is het werkblad gratis voor leerlingen, maar alleen als de pdf door de controle komt. Voor de rest zetten we niets: dan blijft de
// opname intern tot de eigenaar kiest wie hem mag horen, en hoort al het andere bij het docentpakket (zie "standaard" in keuring.js).
function zetToegang(ik, lesId, delen) {
  const er = JSON.parse(rij('SELECT bestanden FROM winkel_bronnen WHERE les_id = ?', lesId).bestanden), werk = JSON.parse(rij('SELECT werk FROM bibliotheek WHERE id = ?', lesId).werk), plek = { bestanden: werk.bestanden, rollen: werk.pakket.rollen, p: werk.pakket }, let_op = [];
  for (const d of delen) {
    const b = Pakket.bestandRij(er[d.sleutel]);
        if (d.rol === 'werkblad-pdf') { const waarom = Keuring.waaromNiet(b, plek); if (waarom) let_op.push(`Het werkblad staat nog niet op gratis. ${waarom}`); else Keuring.zet(lesId, b.id, { toegang: 'gratis' }, ik.id); }
  }
  return let_op;
}
function lees(ik, invoer) {
  const map = leesMap(invoer), lessen = leesLijst(map), uit = { map, nieuw: [], aangevuld: [], zelfde: [], conflicten: [], fouten: [], zonderVoorbeeld: [] };
  Collectie.vergeet();
  for (const l of lessen) {
    const { stand: wat, les, let_op } = stap(l), kort = { id: l.id, titel: l.titel, les, let_op };
    if (wat === 'fout') { uit.fouten.push({ ...kort, fout: l.fout[0] }); continue; }
    if (wat === 'dubbel') { uit.conflicten.push(kort); continue; }
    const delen = delenVan(l), platen = platenVan(l);
    if (!platen.length) uit.zonderVoorbeeld.push(l.id);
    if (wat !== 'nieuw') {
      const had = JSON.parse(bron(l.id).bestanden), erbij = Collectie.vulAan(ik, sleutelVan(l.id), delen, platen, 'ontbrekende bestanden van een luisterles toegevoegd');
      if (erbij) let_op.push(...zetToegang(ik, les, delen.filter((d) => !Object.hasOwn(had, d.sleutel))));
      if (wat === 'veranderd') uit.conflicten.push(kort); else uit[erbij ? 'aangevuld' : 'zelfde'].push({ ...kort, erbij });
      continue;
    }
    // Alles van één les gaat samen, of helemaal niet. Zo staat er nooit een halve les, of een opname zonder slot.
    uit.nieuw.push(samen(() => {
      const luister = { id: l.id, leerling: Bestanden.bewaarInhoud(l.vak.studentData.inhoud), docent: Bestanden.bewaarInhoud(l.vak.teacherData.inhoud), duur: l.l.audioDurationMs, accent: l.l.accentLabel ?? '' };
      const { id } = Collectie.zetLes(ik, { sleutel: sleutelVan(l.id), collectie: 'listening', afdruk: merk(l), titel: veld(l.titel, 'titel', { max: 140 }), erk: l.l.cefr, delen, platen, gegevens: gegevens(l), luister, herkomst: `lesmap: ${l.id}`, online: false });
      return { ...kort, les: id, let_op: zetToegang(ik, id, delen) };
    }));
  }
  leg(ik, { handeling: 'luisterlessen ingelezen', soort: 'winkel', id: 'listening', na: { nieuw: uit.nieuw.length, aangevuld: uit.aangevuld.length, zelfde: uit.zelfde.length, conflicten: uit.conflicten.length, fouten: uit.fouten.length } });
  return uit;
}

// ==================== HET LOGO OP LESSEN DIE ER AL ZIJN ====================

// Welke luisterlessen in de bibliotheek hebben bestanden waar het logo nog op moet? Er verandert niets.
//   klaar   er staat verder geen wijziging open. Alleen dan zetten we de nieuwe bestanden ook meteen online.
function zonderLogo() {
  return rijen("SELECT s.sleutel, b.* FROM winkel_bronnen s JOIN bibliotheek b ON b.id = s.les_id WHERE s.collectie = 'listening' AND b.status <> 'gearchiveerd' ORDER BY b.titel").map((b) => {
    const { bestanden, pakket } = JSON.parse(b.werk), delen = [];
    for (const id of bestanden) {
      const f = Pakket.bestandRij(id), inhoud = ['pdf', 'docx'].includes(f?.soort) ? Bestanden.lees(f.afdruk) : null;
      if (!inhoud) continue;
      const met = Logo.zet(inhoud, f.soort);
      if (met.aantal) delen.push({ id, naam: f.naam, doelgroep: f.doelgroep, rol: pakket.rollen[id], inhoud: met.inhoud, afdruk: hash(met.inhoud) });
    }
    return { les: b.id, sleutel: b.sleutel, titel: b.titel, online: b.status === 'gepubliceerd', klaar: !Bibliotheek.isVeranderd(b), delen };
  }).filter((l) => l.delen.length);
}
// Zet op die bestanden het logo. Elk bestand wordt een nieuwe versie van hetzelfde bestand, en wie het mag openen verandert niet. Een les die
// online staat, komt opnieuw online. Kopers houden de versie die ze hebben gekocht.
function zetLogos(ik) {
  const uit = [];
  Collectie.vergeet();
  for (const l of zonderLogo()) uit.push(samen(() => {
    const b = rij('SELECT * FROM bibliotheek WHERE id = ?', l.les), werk = JSON.parse(b.werk), regels = Keuring.regelsVan(l.les), had = JSON.parse(bronVan(l.sleutel).bestanden), nieuw = new Map();
    const neem = (oud, naam, doelgroep, inhoud) => { const { id } = Bestanden.neem(ik, { naam, doelgroep, inhoud, groep: rij('SELECT groep_id FROM bestanden WHERE id = ?', oud).groep_id }); nieuw.set(oud, id); };
    for (const d of l.delen) neem(d.id, d.naam, d.doelgroep, d.inhoud);
    // De voorbeeldplaatjes laten het werkblad zien. Zijn er nieuwe klaargezet voor dit werkblad, dan nemen we die ook.
    const blad = l.delen.find((d) => d.rol === 'werkblad-pdf'), v = Collectie.klaar(l.sleutel);
    if (blad && v?.van.pdf === blad.afdruk) for (const [i, p] of v.platen.entries()) { const oud = had[`voorbeeld:${i + 1}`], inhoud = Collectie.extra(`voorbeelden/${p.bestand}`); if (inhoud && werk.pakket.voorbeelden.some((x) => x.id === oud)) neem(oud, p.bestand, 'docent', inhoud); }
    const naar = (id) => nieuw.get(id) ?? id;
    werk.bestanden = werk.bestanden.map(naar);
    werk.pakket = Pakket.lees({ ...werk.pakket, rollen: Object.fromEntries(Object.entries(werk.pakket.rollen).map(([id, rol]) => [naar(id), rol])), voorbeelden: werk.pakket.voorbeelden.map((x) => ({ ...x, id: naar(x.id) })) }, werk.bestanden);
    doe('UPDATE bibliotheek SET werk = ?, gewijzigd = ?, revisie = revisie + 1 WHERE id = ?', JSON.stringify(werk), nu(), l.les);
    doe('UPDATE winkel_bronnen SET bestanden = ? WHERE sleutel = ?', JSON.stringify(Object.fromEntries(Object.entries(had).map(([k, id]) => [k, naar(id)]))), l.sleutel);
    const plek = { bestanden: werk.bestanden, rollen: werk.pakket.rollen, p: werk.pakket };
    for (const [oud, id] of nieuw) {
      const r = regels.get(oud); if (!r) continue;
      const waarom = r.toegang === 'gratis' ? Keuring.waaromNiet(Pakket.bestandRij(id), plek) : ''; if (waarom) throw mis(`${l.titel}: ${waarom}`);
      Keuring.zet(l.les, id, { toegang: r.toegang, voorbeeld: r.voorbeeld }, ik.id);
    }
    const online = l.online && l.klaar;
    if (online) Bibliotheek.maakVersie(rij('SELECT * FROM bibliotheek WHERE id = ?', l.les), ik.id, 'Het logo van de website staat nu op het werkblad en de docentenhandleiding');
    leg(ik, { handeling: 'logo op een luisterles gezet', soort: 'les', id: l.les, na: { bestanden: l.delen.length, online } });
    return { les: l.les, titel: l.titel, bestanden: l.delen.length, platen: nieuw.size - l.delen.length, online, open: l.online && !l.klaar };
  }));
  return uit;
}

// Van welke werkbladen zijn er nog geen plaatjes? Dit gebruikt hulp/luisterlessen-lezen.js.
const voorVoorbeelden = (invoer) => leesLijst(leesMap(invoer)).filter((l) => !l.fout.length && !platenVan(l).length).map((l) => ({ sleutel: sleutelVan(l.id), id: l.id, titel: l.titel, pad: l.vak.worksheetPdf.op, met: l.vak.worksheetPdf.logo ? l.vak.worksheetPdf.inhoud : null, afdruk: l.vak.worksheetPdf.afdruk }));
// Zijn er meer lesmappen? Dan staat de map met de meeste nieuwe lessen vooraan.
const aantalNieuw = (map) => { try { const paar = heeftManifest(map) ? null : Luisterset.lijsten(map), lijst = haalLijst(map, paar ? paar[0] : LIJST); return (paar ? Luisterset.ids(lijst) : lijst.lessons.map((l) => l?.id)).filter((id) => !bron(id)).length; } catch { return 0; } };
const stand = () => ({ plekken: plekken().map((map) => [map, aantalNieuw(map)]).sort((a, b) => b[1] - a[1]).map(([map]) => map), advies: advies(), aantal: rij("SELECT COUNT(*) AS n FROM winkel_bronnen WHERE collectie = 'listening'").n, verwacht: Bronnen.COLLECTIES.listening.verwacht });
const zin = (uit) => [uit.nieuw.length && `${tel(uit.nieuw.length, 'luisterles', 'luisterlessen')} erbij als concept`, uit.aangevuld.length && `${tel(uit.aangevuld.length, 'les', 'lessen')} aangevuld`, uit.zelfde.length && `${tel(uit.zelfde.length, 'les was', 'lessen waren')} er al`, uit.conflicten.length && `${tel(uit.conflicten.length, 'les', 'lessen')} met rust gelaten, want de les in de bibliotheek is anders`, uit.fouten.length && `${tel(uit.fouten.length, 'les', 'lessen')} niet ingelezen`].filter(Boolean).join(', ');

module.exports = { NAAM, LIJST, stand, kijk, lees, voorVoorbeelden, zonderLogo, zetLogos, zin };
