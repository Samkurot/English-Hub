'use strict';

// Docentenbibliotheek: de lesmap met C1- en C2-lessen inlezen (English-Hub-Startset).
//
// In die map staat catalogus.json, met zes lessen. Bij elke les horen vier bestanden: voor de leerling en voor de docent, elk in Word en pdf.
// De map blijft waar hij is: buiten de website en buiten GitHub. We nemen alleen een kopie van de bestanden over, naast de database.
//
//   1. kijk    controleert alles en zegt wat er niet klopt. Er verandert niets.
//   2. lees    zet de goede lessen klaar als concept. Nog een keer inlezen geeft nooit een dubbele les.
//
// Een verwijzing die buiten de gekozen map wijst, lezen we nooit.
// Start.html in die map is alleen voor de eigenaar. Dat bestand gaat niet naar de server.

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { website, hoofdmap } = require('../instellingen');
const { rij } = require('../database');
const { mis, tel, veld } = require('../admin/basis');
const { leg } = require('../admin/logboek');
const Bestanden = require('../admin/bestanden');
const Collectie = require('./collectie');

const NAAM = 'English-Hub-Startset', LIJST = 'catalogus.json', GROOTST = 20 * 1024 * 1024;

// ==================== WAT WETEN WE AL VAN DE ZES LESSEN? ====================

// Dit zijn de gegevens uit de opdracht van de eigenaar. Zegt catalogus.json iets anders, dan melden we dat en kiezen we niet zelf.
const LESSEN = {
  'EH-C1-U01': { titel: 'The night market', erk: 'C1', vaardigheid: 'Use of English', deel: 4, punten: 12 },
  'EH-C1-R01': { titel: 'A library after dark', erk: 'C1', vaardigheid: 'Reading', deel: 6, punten: 8 },
  'EH-C1-W01': { titel: 'Who gets a say?', erk: 'C1', vaardigheid: 'Writing', deel: 1, punten: 20 },
  'EH-C2-U01': { titel: 'The unsigned report', erk: 'C2', vaardigheid: 'Use of English', deel: 4, punten: 12 },
  'EH-C2-R01': { titel: 'What the archive keeps', erk: 'C2', vaardigheid: 'Reading', deel: 7, punten: 10 },
  'EH-C2-W01': { titel: 'Can a city be too quiet?', erk: 'C2', vaardigheid: 'Writing', deel: 1, punten: 20 },
};
const EXAMEN = { C1: 'C1 Advanced', C2: 'C2 Proficiency' }, LETTER = { U: 'Use of English', R: 'Reading', W: 'Writing' };
// Wat vraagt dit onderdeel van een leerling? C1 en C2 hebben hun eigen eisen.
const VORM = {
  'C1 Use of English 4': { taak: 'Zinnen herschrijven met een sleutelwoord, in 3 tot 6 woorden', doel: 'Je kunt een zin herschrijven met een sleutelwoord, zonder dat de betekenis verandert.', zoek: ['key word transformations', 'sentence transformation'] },
  'C2 Use of English 4': { taak: 'Zinnen herschrijven met een sleutelwoord, in 3 tot 8 woorden', doel: 'Je kunt een zin herschrijven met een sleutelwoord, zonder dat de betekenis verandert.', zoek: ['key word transformations', 'sentence transformation'] },
  'C1 Reading 6': { taak: 'Meningen in verschillende teksten vergelijken', doel: 'Je kunt meningen van verschillende schrijvers met elkaar vergelijken.', zoek: ['cross-text multiple matching', 'multiple matching'] },
  'C2 Reading 7': { taak: 'Bij elke vraag het goede stuk tekst zoeken', doel: 'Je kunt in een lange tekst snel vinden waar iets staat.', zoek: ['multiple matching'] },
  'C1 Writing 1': { taak: 'Een essay waarin je een keuze maakt en die uitlegt', doel: 'Je kunt in een essay een keuze maken en die met argumenten uitleggen.', zoek: ['essay', 'betoog'], woorden: [220, 260], genre: 'essay', register: 'Formeel' },
  'C2 Writing 1': { taak: 'Een essay over twee korte teksten: samenvatten, beoordelen en je eigen mening', doel: 'Je kunt twee korte teksten samenvatten en beoordelen, en er je eigen mening bij geven.', zoek: ['essay', 'summary', 'samenvatting'], woorden: [240, 280], genre: 'essay', register: 'Formeel' },
};
const kenmerk = (id) => LESSEN[id] ?? (/^EH-C[12]-[URW]\d{2}$/.test(id) ? { titel: null, erk: id.slice(3, 5), vaardigheid: LETTER[id[6]], deel: null, punten: null } : null);


// ==================== DE MAP VINDEN ====================

const heeftLijst = (map) => { try { return fs.statSync(path.join(map, LIJST)).isFile(); } catch { return false; } };
const inMap = (kind, ouder) => { const r = path.relative(ouder, kind); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
// Uitpakken in Windows geeft soms een map in een map met dezelfde naam
const echteMap = (map) => [map, path.join(map, NAAM)].find(heeftLijst) ?? null;
// Hier zoeken we vanzelf: naast de projectmap, bij de gegevens van English Hub, en op de gewone plekken in Windows
function gewonePlekken() {
  const thuis = os.homedir(), wolk = [process.env.OneDrive, path.join(thuis, 'OneDrive')].filter(Boolean);
  return [...new Set([path.dirname(website), hoofdmap, path.join(thuis, 'Downloads'), ...[thuis, ...wolk].flatMap((m) => ['Documents', 'Documenten', 'Desktop', 'Bureaublad'].map((n) => path.join(m, n)))])];
}
function plekken() {
  const uit = new Set();
  for (const map of gewonePlekken()) { let namen = []; try { namen = fs.readdirSync(map, { withFileTypes: true }).filter((d) => d.isDirectory() && /^English-Hub-Startset/i.test(d.name)).map((d) => d.name); } catch { continue; } for (const n of namen) { const m = echteMap(path.join(map, n)); if (m && !inMap(m, website)) uit.add(m); } }
  return [...uit];
}
const advies = () => path.join(path.dirname(website), NAAM);
function leesMap(invoer) {
  const tekst = String(invoer ?? '').trim().replace(/^"(.*)"$/, '$1');
  if (!tekst || tekst.length > 400 || tekst.includes('\0') || !path.isAbsolute(tekst)) throw mis(`Vul het hele adres van de map in. Bijvoorbeeld: ${advies()}`);
  // Je mag ook het bestand catalogus.json zelf aanwijzen
  const map = path.resolve(path.basename(tekst).toLowerCase() === LIJST ? path.dirname(tekst) : tekst), echt = echteMap(map);
  if (!echt) throw mis(`In deze map staat geen ${LIJST}. Is de zip al uitgepakt? Kies de map waar ${LIJST} in staat.`);
  const vast = fs.realpathSync(echt);
  if (inMap(vast, fs.realpathSync(website))) throw mis('Deze map staat in de map van de website. Dan kan iedereen bij de antwoorden. Zet de map ernaast en kies hem opnieuw.');
  return vast;
}


// ==================== DE LIJST CONTROLEREN ====================

const DOCENT = /teacher|docent|answer|antwoord|solution|tutor|\bkey\b/i, LEERLING = /student|leerling|pupil|learner|candidate/i;
// Zegt deze tekst voor wie het bestand is? Staat er allebei of geen van beide, dan weten we het niet.
const wie = (t) => (DOCENT.test(t) === LEERLING.test(t) ? null : DOCENT.test(t) ? 'docent' : 'leerling');
// "files" kan een lijstje zijn, of een lijst met namen erbij. We halen er alle paden uit, met de woorden die erbij stonden.
function padenUit(x, erbij = '') {
  if (typeof x === 'string') return [{ pad: x, erbij }];
  if (Array.isArray(x)) return x.flatMap((y) => padenUit(y, erbij));
  if (!x || typeof x !== 'object') return [];
  const sleutel = ['path', 'pad', 'file', 'bestand', 'src', 'href'].find((k) => typeof x[k] === 'string');
  if (sleutel) return [{ pad: x[sleutel], erbij: `${erbij} ${Object.entries(x).filter(([k, v]) => k !== sleutel && typeof v === 'string').map(([, v]) => v).join(' ')}` }];
  return Object.entries(x).flatMap(([k, v]) => padenUit(v, `${erbij} ${k}`));
}
// Leest één bestand. Alleen gewone bestanden binnen de map, en alleen Word en pdf.
function leesBestand(map, pad) {
  const net = String(pad).replaceAll('\\', '/');
  if (!net || net.length > 300 || net.includes('\0') || /^[a-z][a-z0-9+.-]*:/i.test(net) || net.startsWith('/') || net.split('/').includes('..')) throw new Error(`“${net.slice(0, 80)}” wijst naar een plek buiten de map`);
  const soort = path.extname(net).slice(1).toLowerCase(), op = path.join(map, net);
  if (!['pdf', 'docx'].includes(soort)) throw new Error(`“${net}” is geen Word-bestand of pdf`);
  let echt; try { echt = fs.realpathSync(op); } catch { throw new Error(`“${net}” staat niet in de map`); }
  if (!inMap(echt, map)) throw new Error(`“${net}” wijst naar een plek buiten de map`);
  const staat = fs.statSync(echt);
  if (!staat.isFile() || !staat.size) throw new Error(`“${net}” is leeg`);
  if (staat.size > GROOTST) throw new Error(`“${net}” is groter dan 20 MB`);
  const inhoud = fs.readFileSync(echt), open = Bestanden.opent(inhoud, soort);
  if (open && open.goed === false) throw new Error(`“${net}”: ${open.uitleg.replace(/\.$/, '').replace(/^D/, 'd')}`);
  return { pad: net, op: echt, soort, inhoud, afdruk: crypto.createHash('sha256').update(inhoud).digest('hex') };
}
// Staan er in de leerlingversie woorden die bij een antwoordblad horen? Dat kunnen we alleen in het Word-bestand goed lezen.
const VERKLAPT = /answer key|suggested answers?|model answers?|sample answers?|teacher['’]?s? (?:notes|version|copy)|antwoordmodel|docentversie|correctiemodel/i;
function verklapt(b) { try { const tekst = Bestanden.leesZip(b.inhoud).get('word/document.xml')().toString('utf8').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ''); return tekst.match(VERKLAPT)?.[0] ?? null; } catch { return null; } }

const eerste = (x, namen) => { for (const n of namen) if (x[n] !== undefined && x[n] !== null && x[n] !== '') return x[n]; return null; };
const alsLijst = (x) => (Array.isArray(x) ? x : typeof x === 'string' ? [x] : []).filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim());
const alsGetal = (x) => { const n = typeof x === 'number' ? x : Number(String(x ?? '').match(/^\s*(\d{1,3})\b/)?.[1] ?? NaN); return Number.isInteger(n) && n > 0 ? n : null; };
const kaal = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function leesLes(map, x) {
  const id = String(eerste(x, ['id', 'ID', 'code', 'lesson_id']) ?? '').trim().toUpperCase(), k = kenmerk(id), fout = [], let_op = [];
  if (!k) return { id: id.slice(0, 40) || 'zonder ID', titel: '', fout: ['Dit is geen ID dat bij de C1- en C2-lessen hoort.'], let_op, bestanden: [] };
  const eigenTitel = String(eerste(x, ['title', 'titel', 'name', 'naam']) ?? '').trim(), titel = eigenTitel || k.titel || '';
  if (!titel) fout.push('De titel ontbreekt.');
  if (k.titel && eigenTitel && kaal(eigenTitel) !== kaal(k.titel)) let_op.push(`In de lijst heet deze les “${eigenTitel}”. In je opdracht staat “${k.titel}”. We nemen de titel uit de lijst over.`);
  const niveau = String(eerste(x, ['level', 'niveau', 'cefr', 'erk']) ?? ''); if (niveau && !niveau.toUpperCase().includes(k.erk)) fout.push(`In de lijst staat niveau “${niveau.slice(0, 40)}”, maar bij dit ID hoort ${k.erk}.`);
  // Het puntentotaal gebruiken we alleen als de lijst en de opdracht hetzelfde zeggen, of als de lijst er niets over zegt
  const gezegd = alsGetal(eerste(x, ['points', 'punten', 'max_points', 'maxPoints', 'maximum', 'score', 'total_points'])); let punten = k.punten ?? gezegd;
  if (k.punten && gezegd && gezegd !== k.punten) { punten = null; let_op.push(`In de lijst staan ${gezegd} punten, in je opdracht ${k.punten}. Vul zelf het goede totaal in. Tot dan is er geen knop “Bereken cijfer”.`); }

  // Vier bestanden: leerling en docent, elk in Word en pdf
  const bestanden = [], vak = {};
  for (const { pad, erbij } of padenUit(x.files ?? x.bestanden)) {
    try {
      const b = leesBestand(map, pad), uitWoorden = wie(erbij), uitNaam = wie(path.basename(b.pad)) ?? wie(b.pad), voor = uitWoorden ?? uitNaam;
      if (uitWoorden && uitNaam && uitWoorden !== uitNaam) throw new Error(`bij “${b.pad}” is niet duidelijk of het voor de leerling of de docent is`);
      if (!voor) throw new Error(`bij “${b.pad}” staat niet of het voor de leerling of de docent is`);
      const plek = `${voor}-${b.soort}`; if (vak[plek]) throw new Error(`er zijn twee bestanden voor dezelfde plek: “${vak[plek].pad}” en “${b.pad}”`);
      vak[plek] = b; bestanden.push({ ...b, voor });
    } catch (f) { fout.push(`${f.message[0].toUpperCase()}${f.message.slice(1)}.`); }
  }
  const NODIG = { 'leerling-pdf': 'de pdf voor de leerling', 'leerling-docx': 'het Word-bestand voor de leerling', 'docent-pdf': 'de pdf voor de docent', 'docent-docx': 'het Word-bestand voor de docent' }, mist = Object.keys(NODIG).filter((p) => !vak[p]);
  if (mist.length) fout.push(`Dit ontbreekt: ${mist.map((p) => NODIG[p]).join(', ')}.`);
  for (const soort of ['pdf', 'docx']) if (vak[`leerling-${soort}`] && vak[`leerling-${soort}`].afdruk === vak[`docent-${soort}`]?.afdruk) fout.push(`Het ${soort === 'pdf' ? 'pdf' : 'Word'}-bestand voor de leerling is precies hetzelfde als dat voor de docent. Dan krijgt de leerling misschien de antwoorden.`);
  const woord = vak['leerling-docx'] && verklapt(vak['leerling-docx']); if (woord) let_op.push(`In het Word-bestand voor de leerling staat “${woord}”. Kijk na of er geen antwoorden in staan.`);
  return { id, k, titel, punten, x, fout, let_op, bestanden, vak };
}
function leesLijst(map) {
  const op = path.join(map, LIJST); let bron;
  if (fs.statSync(op).size > 2 * 1024 * 1024) throw mis(`${LIJST} is te groot. Dit is niet de lijst die we verwachten.`);
  try { bron = JSON.parse(fs.readFileSync(op, 'utf8').replace(/^\ufeff/, '')); } catch { throw mis(`${LIJST} is beschadigd. De computer kan de lijst niet lezen.`); }
  const lijst = Array.isArray(bron) ? bron : Object.values(bron ?? {}).find((v) => Array.isArray(v) && v.some((y) => y && typeof y === 'object' && (y.files || y.bestanden)));
  if (!lijst?.length) throw mis(`In ${LIJST} staan geen lessen met bestanden.`);
  return lijst.slice(0, 60).filter((y) => y && typeof y === 'object').map((y) => leesLes(map, y));
}


// ==================== LAAT ZIEN WAT ER GAAT GEBEUREN ====================

const sleutelVan = (id) => `c1c2/${id}`, bron = (id) => Collectie.bronRij(sleutelVan(id));
// De voorbeelden horen bij de pdf voor de leerling. Is die veranderd, dan gebruiken we de oude plaatjes niet.
const platenVan = (l) => { const v = Collectie.klaar(sleutelVan(l.id)); return v && v.van.pdf === l.vak['leerling-pdf'].afdruk ? v.platen.map((p, i) => ({ sleutel: `voorbeeld:${i + 1}`, naam: `${l.id.toLowerCase()}-${i + 1}.jpg`, tekst: p.tekst, inhoud: Collectie.extra(`voorbeelden/${p.bestand}`) })).filter((p) => p.inhoud) : []; };
const merk = (l) => `${crypto.createHash('sha256').update(JSON.stringify([l.titel, l.punten, l.x, l.bestanden.map((b) => [b.voor, b.soort, b.afdruk])])).digest('hex').slice(0, 32)}+${platenVan(l).length}`;
function kijk(invoer) {
  const map = leesMap(invoer), lessen = leesLijst(map), ids = lessen.map((l) => l.id), dubbel = ids.filter((x, i) => ids.indexOf(x) !== i);
  for (const l of lessen) if (dubbel.includes(l.id)) l.fout.push('Dit ID staat twee keer in de lijst.');
  const rijen = lessen.map((l) => { const er = l.fout.length ? null : bron(l.id); return { id: l.id, titel: l.titel, niveau: l.k?.erk ?? '', vaardigheid: l.k?.vaardigheid ?? '', punten: l.punten ?? null, bestanden: l.bestanden.map((b) => ({ naam: path.basename(b.pad), voor: b.voor, soort: b.soort })), fout: l.fout, let_op: l.let_op, stand: l.fout.length ? 'fout' : !er ? 'nieuw' : er.afdruk === merk(l) ? 'zelfde' : 'veranderd', les: er?.les_id ?? null }; });
  return { map, start: fs.existsSync(path.join(map, 'Start.html')) ? path.join(map, 'Start.html') : null, rijen, mist: Object.keys(LESSEN).filter((id) => !ids.includes(id)).map((id) => ({ id, titel: LESSEN[id].titel })), bestanden: lessen.reduce((n, l) => n + l.bestanden.length, 0), goed: rijen.filter((r) => !r.fout.length).length };
}


// ==================== INLEZEN ====================

const kap = (t, n) => (t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : t);
function gegevens({ k, x, punten }) {
  const vorm = VORM[`${k.erk} ${k.vaardigheid} ${k.deel}`] ?? {}, onderdeel = k.deel ? `${k.vaardigheid}, deel ${k.deel}` : k.vaardigheid, eigen = alsLijst(eerste(x, ['goals', 'objectives', 'doelen', 'learning_goals', 'leerdoelen', 'goal', 'doel'])).map((t) => kap(t, 200)).slice(0, 6);
  const tekst = String(eerste(x, ['summary', 'samenvatting', 'description', 'beschrijving']) ?? '').trim(), minuten = alsGetal(eerste(x, ['duration', 'duur', 'minutes', 'minuten', 'duration_minutes', 'lesduur', 'time']));
  return {
    soort: 'les', erk: [k.erk], vaardigheden: [...new Set([k.vaardigheid, 'Exam Preparation'])], examen: EXAMEN[k.erk], onderdeel, taak: vorm.taak ?? '', woorden: vorm.woorden ?? null, genre: vorm.genre ?? '', register: vorm.register ?? '', punten,
    samenvatting: kap(tekst.length >= 40 ? tekst : `Oefenles voor ${EXAMEN[k.erk]}: ${onderdeel}. ${vorm.taak ? `${vorm.taak}. ` : ''}Met een aparte versie voor de docent.`, 220), doelen: eigen.length ? eigen : [vorm.doel].filter(Boolean), duur: minuten, lessen: 1,
    onderwerpen: alsLijst(eerste(x, ['topics', 'topic', 'onderwerpen', 'onderwerp', 'theme', 'thema'])).map((t) => kap(t, 60)).slice(0, 6), zoekwoorden: [EXAMEN[k.erk], ...(k.erk === 'C2' ? ['CPE'] : ['CAE']), 'Cambridge', 'British English', ...(vorm.zoek ?? [])],
    rechten: { maker: 'English Hub', bron: `Zelf ontwikkeld oefenmateriaal in Brits Engels, uit ${NAAM}. Het hoort niet bij Cambridge.`, akkoord: false },
  };
}
const ROL = { 'leerling-pdf': ['werkblad-pdf', 'Student.pdf'], 'leerling-docx': ['werkblad-docx', 'Student.docx'], 'docent-pdf': ['antwoorden', 'Teacher.pdf'], 'docent-docx': ['antwoorden-docx', 'Teacher.docx'] };
function lees(ik, invoer) {
  const map = leesMap(invoer), lessen = leesLijst(map), ids = lessen.map((l) => l.id), uit = { map, nieuw: [], veranderd: [], zelfde: [], fouten: [], zonderVoorbeeld: [] };
  Collectie.vergeet();
  for (const l of lessen) {
    const kort = { id: l.id, titel: l.titel };
    if (l.fout.length || ids.filter((x) => x === l.id).length > 1) { uit.fouten.push({ ...kort, fout: l.fout[0] ?? 'Dit ID staat twee keer in de lijst.' }); continue; }
    const afdruk = merk(l), er = bron(l.id), platen = platenVan(l);
    if (!platen.length) uit.zonderVoorbeeld.push(l.id);
    if (er?.afdruk === afdruk) { uit.zelfde.push({ ...kort, les: er.les_id }); continue; }
    const net = `${Collectie.naamDeel(l.titel)} (${l.k.erk})`, delen = l.bestanden.map((b) => { const [rol, naam] = ROL[`${b.voor}-${b.soort}`]; return { sleutel: `${rol}:${naam}`, rol, naam: `${net} - ${naam}`, inhoud: b.inhoud }; });
    const { id, gedaan } = Collectie.zetLes(ik, { sleutel: sleutelVan(l.id), collectie: 'c1c2', afdruk, titel: veld(l.titel, 'titel', { max: 140 }), erk: l.k.erk, delen, platen, gegevens: gegevens(l), herkomst: `startset: ${l.id}`, online: false });
    uit[gedaan].push({ ...kort, les: id });
  }
  leg(ik, { handeling: 'C1- en C2-lessen ingelezen', soort: 'winkel', id: 'c1c2', na: { nieuw: uit.nieuw.length, veranderd: uit.veranderd.length, zelfde: uit.zelfde.length, fouten: uit.fouten.length } });
  return uit;
}
// Welke pdf's hebben nog voorbeeldplaatjes nodig? Dit gebruikt hulp/startset-lezen.js.
const voorVoorbeelden = (invoer) => leesLijst(leesMap(invoer)).filter((l) => !l.fout.length && !platenVan(l).length).map((l) => ({ sleutel: sleutelVan(l.id), id: l.id, titel: l.titel, pad: l.vak['leerling-pdf'].op, afdruk: l.vak['leerling-pdf'].afdruk }));
const stand = () => ({ plekken: plekken(), advies: advies(), aantal: rij("SELECT COUNT(*) AS n FROM winkel_bronnen WHERE collectie = 'c1c2'").n, verwacht: Object.keys(LESSEN).length });
const zin = (uit) => [uit.nieuw.length && `${tel(uit.nieuw.length, 'les', 'lessen')} erbij als concept`, uit.veranderd.length && `${tel(uit.veranderd.length, 'les', 'lessen')} met een nieuwe werkversie`, uit.zelfde.length && `${tel(uit.zelfde.length, 'les was', 'lessen waren')} er al`, uit.fouten.length && `${tel(uit.fouten.length, 'les', 'lessen')} niet ingelezen`].filter(Boolean).join(', ');

module.exports = { NAAM, LIJST, LESSEN, inMap, gewonePlekken, kap, stand, kijk, lees, voorVoorbeelden, zin };
