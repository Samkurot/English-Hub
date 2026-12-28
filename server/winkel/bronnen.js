'use strict';

// Docentenbibliotheek: welke lessen staan er al op de website, en wat hoort er bij elke les?
//
// Dit bestand leest alleen. Het verandert niets aan de lessen en niets in de database.
//   Grammar   lessen/<map>/<les>.json, met werkbladen en een PowerPoint
//   Reading   teksten/<land>/<thema>/<niveau>.json, met vier pdf's
//   Writing   schrijven/<niveau>/<soort>.json, met een handout en een PowerPoint
//
// Eén les is één bron, hoeveel bestanden er ook bij horen. De sleutel van een bron (grammar/a2/state-verbs) verandert nooit.
// Daaraan herkennen we een les als we de collectie later nog een keer inlezen.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { website } = require('../instellingen');
const Knip = require('./pdfknip');

// Hoeveel lessen verwachten we? Dit is de telling van de eigenaar, niet van de computer. Klopt het niet, dan zie je dat in het beheer.
const COLLECTIES = {
  grammar: { naam: 'Grammar', verwacht: 301 }, reading: { naam: 'Reading', verwacht: 40 }, writing: { naam: 'Writing', verwacht: 13 },
  // Deze drie komen uit een eigen map van de eigenaar, niet van de website. Listening: twee lesmappen met elk drie lessen op A2, en een map met vijftien lessen op A1.
  listening: { naam: 'Listening', verwacht: 21, los: true }, speaking: { naam: 'Speaking', verwacht: 15, los: true }, c1c2: { naam: 'C1 & C2', verwacht: 6, los: true },
};
const op = (pad) => path.join(website, pad), is = (pad) => fs.existsSync(op(pad)), leesJson = (pad) => JSON.parse(fs.readFileSync(op(pad), 'utf8'));
const zonderTekens = (t) => String(t ?? '').replace(/[*~^_]/g, '').replace(/\s+/g, ' ').trim();
const LAND = { usa: 'United States', uk: 'United Kingdom' };
const BRIEF = { formeel: ['formal letter', 'Formeel'], semiformeel: ['semi-formal letter', 'Semiformeel'], informeel: ['informal letter', 'Informeel'], uitdaging: ['formal letter', 'Formeel'] };
// De leesvragen hebben in de les zelf al een soort. Hier staat hoe die strategie heet.
const STRATEGIE = { hoofd: 'Hoofdgedachte vinden', detail: 'Details begrijpen', zoek: 'Informatie zoeken', verwijs: 'Verwijswoorden begrijpen', tussen: 'Tussen de regels lezen', doel: 'Tekstdoel herkennen', woord: 'Woorden raden uit de tekst', mening: 'Mening en toon herkennen', opbouw: 'Tekstopbouw begrijpen', taal: 'Grammatica in een tekst' };

// ==================== DE BRONNEN ====================

// Een bestand bij een les: waar het staat, wat het is, en onder welke naam een docent het krijgt.
//   maak   'leerling': dit bestand maken we zelf uit het origineel, want in het origineel staan ook antwoorden
const bestand = (pad, rol, naam, maak = null) => ({ pad, rol, naam, maak });

function grammatica() {
  const uit = [];
  for (const niveau of leesJson('lessen/overzicht.json')) for (const [g, groep] of niveau.groepen.entries()) for (const [n, l] of groep.lessen.entries()) {
    const erk = niveau.naam.slice(0, 2), map = erk.toLowerCase(), pad = `lessen/${niveau.map}/${l.id}.json`, blad = `werkbladen/${map}/${l.id}/alle-werkbladen.pdf`, dia = `powerpoints/${map}/${l.id}`;
    uit.push({
      sleutel: `grammar/${niveau.map}/${l.id}`, collectie: 'grammar', titel: l.titel, nl: l.nl, erk, slug: `${l.titel} ${erk}`, volgorde: uit.length, adres: `les.html?les=${niveau.map}/${l.id}`, json: [pad], groep: groep.kop, groepNl: groep.nl, voorbeeld: l.voorbeeld, nummer: `${g + 1}.${n + 1}`,
      bestanden: [bestand(blad, 'werkblad-pdf', 'Worksheets.pdf', 'leerling'), bestand(blad, 'antwoorden', 'Worksheets with answers.pdf'), bestand(`${dia}.pptx`, 'dias', 'PowerPoint.pptx')], plaat: `${dia}.webp`,
    });
  }
  return uit;
}
function lezen() {
  const uit = [], { themas, fotos } = leesJson('teksten/overzicht.json');
  for (const t of themas) for (const [n, l] of Object.entries(t.lessen ?? {})) {
    const map = `teksten/${t.land}/${t.id}`, erk = n.toUpperCase();
    uit.push({
      sleutel: `reading/${t.land}/${t.id}/${n}`, collectie: 'reading', titel: l.titel, nl: t.nl, erk, slug: `${l.titel} ${erk}`, volgorde: uit.length, adres: `leesles.html?thema=${t.land}/${t.id}&niveau=${n}`, json: [`${map}/${n}.json`], bronnen: `${map}/bronnen.json`, thema: t.titel, land: t.land, soortDag: t.soort, foto: fotos[t.foto] ?? null, opgegeven: l,
      bestanden: [bestand(`${map}/${n}-les.pdf`, 'werkblad-pdf', 'Reading lesson.pdf'), bestand(`${map}/${n}-tekst.pdf`, 'tekst', 'Texts only.pdf'), bestand(`${map}/${n}-opdrachten.pdf`, 'opdrachten', 'Exercises only.pdf'), bestand(`${map}/${n}-antwoorden.pdf`, 'antwoorden', 'Answers for the teacher.pdf')], plaat: null,
    });
  }
  return uit;
}
function schrijven() {
  const uit = [];
  for (const niveau of leesJson('schrijven/overzicht.json').niveaus) for (const m of niveau.modules ?? []) {
    // Het bestand van een les heet net als het tweede deel van de code: 'b2-uitdaging' staat in schrijven/b2/uitdaging.json
    const map = `schrijven/${niveau.id}`, erk = niveau.naam.slice(0, 2), d = m.downloads ?? {};
    uit.push({
      sleutel: `writing/${m.id}`, collectie: 'writing', titel: m.titel, nl: m.nl, erk, slug: `${m.titel} ${erk}`, volgorde: uit.length, adres: `schrijfles.html?les=${m.id}`, json: [`${map}/${m.id.slice(niveau.id.length + 1)}.json`, `${map}/opdrachten.json`, `${map}/modelbrieven.json`, `${map}/rubric.json`], brief: m.soort, minuten: m.minuten, intro: m.intro, introNl: m.introNl, module: m.id,
      bestanden: [bestand(d.pdf?.adres ?? '', 'werkblad-pdf', 'Handout.pdf', 'leerling'), bestand(d.word?.adres ?? '', 'werkblad-docx', 'Handout.docx', 'leerling'), bestand(d.pdf?.adres ?? '', 'antwoorden', 'Handout with answers.pdf'), bestand(d.word?.adres ?? '', 'antwoorden-docx', 'Handout with answers.docx'), bestand(d.powerpoint?.adres ?? '', 'dias', 'PowerPoint.pptx')], plaat: (d.powerpoint?.adres ?? '').replace(/\.pptx$/, '.webp') || null,
    });
  }
  return uit;
}
let lijst = null;
const alle = () => (lijst ??= [...grammatica(), ...lezen(), ...schrijven()]);
const vergeet = () => { lijst = null; };
const zoek = (sleutel) => alle().find((b) => b.sleutel === sleutel) ?? null;

// Alles waar deze les van is gemaakt. Verandert er hier iets, dan is de bron veranderd.
const paden = (b) => [...new Set([...b.json, ...b.bestanden.map((x) => x.pad), b.bronnen, b.plaat].filter(Boolean))];
const mist = (b) => { const NAAM = { json: 'de les zelf', dias: 'de PowerPoint', antwoorden: 'de antwoorden', 'werkblad-pdf': 'het werkblad', 'werkblad-docx': 'het Word-bestand' }; const uit = b.json.filter((p) => !is(p)).map(() => NAAM.json); for (const x of b.bestanden) if (!x.pad || !is(x.pad)) uit.push(NAAM[x.rol] ?? x.naam); return [...new Set(uit)]; };
// Een bestand dat even groot is en dezelfde datum heeft, is niet veranderd. Dan lezen we het niet nog een keer.
const gelezen = new Map();
function afdrukVan(pad) {
  const { size, mtimeMs } = fs.statSync(op(pad)), er = gelezen.get(pad);
  if (er && er.size === size && er.mtimeMs === mtimeMs) return er.merk;
  const merk = crypto.createHash('sha256').update(fs.readFileSync(op(pad))).digest('hex').slice(0, 32);
  gelezen.set(pad, { size, mtimeMs, merk });
  return merk;
}
function afdruk(b) { const h = crypto.createHash('sha256'); for (const p of paden(b)) if (is(p)) h.update(`${p}:${afdrukVan(p)}\n`); return h.digest('hex').slice(0, 32); }


// ==================== WERKBLADEN ZONDER ANTWOORDEN ====================

// Welke bladzijden zijn voor de docent? Het voorblad, de voorleeslijst van de bingo en alle antwoorden. Alles wat overblijft, is voor de leerling.
const isDocentblad = (tekst, i) => { const t = tekst.replace(/\s/g, ''); return i === 0 || /^EnglishHubVoordedocent/i.test(t) || /Voorleeslijstvoordedocent/i.test(t); };
function leerlingBladen(inhoud, pdf = Knip.open(inhoud)) {
  const letters = new Map(), teksten = pdf.paginas.map((p) => Knip.tekstVan(pdf, p, letters)), leerling = teksten.map((_, i) => i).filter((i) => !isDocentblad(teksten[i], i));
  // Vertrouwen we het niet? Dan maken we liever geen leerlingversie dan een met antwoorden erin.
  if (leerling.length < 10 || teksten.length - leerling.length < 5) throw new Error('de bladzijden voor de leerling zijn niet goed te herkennen');
  return leerling;
}
const knipLeerling = (inhoud, titel) => { const pdf = Knip.open(inhoud); return Knip.knip(pdf, leerlingBladen(inhoud, pdf), titel); };


// ==================== WAT WETEN WE ECHT OVER EEN LES? ====================

// Alleen wat in de bron zelf staat. Weten we de schoolsoort, de klas of de tijd niet, dan blijft dat leeg.
function gegevens(b) {
  const les = leesJson(b.json[0]), LES = b.collectie === 'reading' ? 'Reading' : b.collectie === 'writing' ? 'Writing' : 'Grammar';
  const basis = { soort: 'les', erk: [b.erk], vaardigheden: [LES], rechten: { maker: 'English Hub', bron: 'Zelf geschreven voor English Hub.', akkoord: false } };
  if (b.collectie === 'grammar') {
    const soorten = [...new Set(les.oefeningen.map((o) => o.type))];
    return { ...basis, samenvatting: `${b.nl}. Met uitleg, vijftien werkbladen, antwoorden en een PowerPoint. ${b.voorbeeld ? `Bijvoorbeeld: ${zonderTekens(b.voorbeeld)}.` : ''}`.trim().slice(0, 220), doelen: [zonderTekens(les.doel)], onderwerpen: [], taalonderdeel: b.groep.slice(0, 60), zoekwoorden: [b.nl, b.groepNl, zonderTekens(b.voorbeeld), ...les.uitleg.map((u) => zonderTekens(u.kop))].filter(Boolean), oefeningen: soorten.length, punten: null };
  }
  if (b.collectie === 'reading') {
    const vragen = les.delen.flatMap((d) => d.vragen.map((v) => ({ punt: v.punt ?? d.punt ?? 0, kan: v.kan }))), punten = vragen.reduce((n, v) => n + v.punt, 0), genres = [...new Set(Object.values(les.teksten).map((t) => t.genre).filter(Boolean))];
    const bron = b.foto ? `De teksten zijn zelf geschreven voor English Hub. Foto: ${[b.foto.maker, b.foto.licentie].filter(Boolean).join(', ')}.` : basis.rechten.bron;
    return { ...basis, rechten: { ...basis.rechten, bron }, samenvatting: `${b.nl} ${Object.keys(les.teksten).length} teksten, ${vragen.length} vragen en een apart antwoordblad.`.slice(0, 220), doelen: les.doelen.map(zonderTekens).slice(0, 6), onderwerpen: [b.thema], themas: ['burgerschap', b.land === 'uk' ? 'brits' : 'amerikaans', ...(['feest', 'vrij'].includes(b.soortDag) ? ['feestdagen'] : [])], zoekwoorden: [b.thema, LAND[b.land], zonderTekens(les.intro ?? '')].filter(Boolean), tekstsoorten: genres, strategieen: [...new Set(vragen.map((v) => STRATEGIE[v.kan]).filter(Boolean))], punten: punten === b.opgegeven.punten ? punten : null, puntenOpgegeven: b.opgegeven.punten, puntenGeteld: punten, leestijd: b.opgegeven.minuten };
  }
  const rubric = leesJson(b.json[3]), [genre, register] = BRIEF[b.brief], hoogste = rubric.criteria.length * Math.max(...rubric.criteria.flatMap((c) => (c.stappen ?? c.niveaus ?? []).map((s) => s.punten ?? 0)), 0);
  return { ...basis, samenvatting: b.introNl.slice(0, 220), doelen: les.doelen.map((d) => zonderTekens(Array.isArray(d) ? d[1] ?? d[0] : d)).slice(0, 6), duur: b.minuten, lessen: 1, onderwerpen: ['Letters and emails'], zoekwoorden: [b.nl, b.intro, 'brief', 'e-mail'], genre, register, woorden: les.woordental ?? null, punten: rubric.max ?? (hoogste || null) };
}


// ==================== DE PROEFINVENTARISATIE ====================

// Lijken twee lessen op elkaar? We vergelijken de zinnen van de oefeningen, niet de titel. De eigenaar beslist wat het is.
const woorden = (t) => zonderTekens(t).toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim();
function zinnen(b) {
  const les = leesJson(b.json[0]), uit = new Set(), zet = (t) => { const w = woorden(t); if (w.split(' ').length >= 4) uit.add(w); };
  if (b.collectie === 'grammar') { for (const o of les.oefeningen) for (const s of o.slides ?? []) for (const v of s.vragen ?? []) if (v.zin) zet(String(v.zin).replace('___', String(v.antwoord ?? ''))); else if (v.antwoord) zet(v.antwoord); }
  else if (b.collectie === 'reading') for (const t of Object.values(les.teksten)) for (const a of t.alineas ?? []) for (const z of String(typeof a === 'string' ? a : a.t ?? '').split(/(?<=[.!?])\s+/)) zet(z);
  // Een schrijfles heeft geen vaste vragenlijst. Daar vergelijken we elke zin, waar die ook in de les staat.
  else (function loop(x) { if (typeof x === 'string') for (const z of x.split(/(?<=[.!?])\s+|\n+/)) zet(z); else if (x && typeof x === 'object') Object.values(x).forEach(loop); })(les);
  return uit;
}
const paarNaam = (a, b) => [a, b].sort().join(' | ');
function doublures(bronnen = alle()) {
  const plek = new Map(), aantal = new Map(), telling = new Map(), uit = [];
  bronnen.forEach((b, i) => { if (!is(b.json[0])) return; const z = zinnen(b); aantal.set(i, z.size); for (const s of z) { if (!plek.has(s)) plek.set(s, []); plek.get(s).push(i); } });
  for (const bij of plek.values()) for (let x = 0; x < bij.length; x++) for (let y = x + 1; y < bij.length; y++) { const k = bij[x] * 10000 + bij[y]; telling.set(k, (telling.get(k) ?? 0) + 1); }
  for (const [k, n] of telling) { const a = bronnen[Math.floor(k / 10000)], b = bronnen[k % 10000], deel = n / Math.max(1, Math.min(aantal.get(Math.floor(k / 10000)), aantal.get(k % 10000))); if (deel >= 0.3 && a.collectie === b.collectie) uit.push({ a: a.sleutel, b: b.sleutel, paar: paarNaam(a.sleutel, b.sleutel), waarom: `${Math.round(deel * 100)}% van de zinnen is gelijk`, deel }); }
  // Dezelfde titel op hetzelfde niveau, in dezelfde collectie
  const titels = new Map(); for (const b of bronnen) { const k = `${b.collectie}|${b.erk}|${woorden(b.titel)}`; if (titels.has(k)) { const a = titels.get(k), paar = paarNaam(a.sleutel, b.sleutel); if (!uit.some((u) => u.paar === paar)) uit.push({ a: a.sleutel, b: b.sleutel, paar, waarom: 'dezelfde titel op hetzelfde niveau', deel: 0 }); } else titels.set(k, b); }
  return uit.sort((x, y) => y.deel - x.deel);
}
// Bestanden in de lesmappen die bij geen enkele les horen
function wees() {
  const bekend = new Set(alle().flatMap((b) => b.json)), uit = [];
  for (const map of fs.readdirSync(op('lessen'), { withFileTypes: true })) if (map.isDirectory()) for (const f of fs.readdirSync(op(`lessen/${map.name}`))) { const p = `lessen/${map.name}/${f}`; if (f.endsWith('.json') && !bekend.has(p)) uit.push(p); }
  return uit;
}

module.exports = { COLLECTIES, alle, zoek, vergeet, paden, mist, afdruk, afdrukVan, leerlingBladen, knipLeerling, gegevens, doublures, wees, paarNaam, op, is, leesJson, zonderTekens };
