'use strict';

// Docentenbibliotheek: zoeken en filteren. Zonder AI en zonder een dienst van buiten.
//
// Zo werkt een zoekopdracht als "klas 3 kader past simple 45 minuten":
//   1. We halen eruit wat we herkennen: klas 3, kader (vmbo-kb) en 45 minuten.
//   2. Wat overblijft is het onderwerp: "past simple". Daar horen ook woorden bij als "verleden tijd".
//   3. Een les komt in de lijst als het onderwerp klopt. Kloppen de klas en de tijd ook, dan staat hij bovenaan.
//      Klopt het onderwerp wel maar de klas niet? Dan staat hij eronder, met een eerlijke opmerking erbij.

const { doe, rijen } = require('../database');
const { vandaag } = require('../admin/basis');
const Pakket = require('./pakket');
const C = require('./catalogus');

const kaal = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Woorden die hetzelfde betekenen. De eerste van elke rij is de naam die we intern gebruiken.
const GELIJK = [
  ['past simple', 'verleden tijd', 'simple past', 'onvoltooid verleden tijd', 'ovt'], ['past continuous', 'past progressive', 'verleden duurvorm'], ['present simple', 'simple present', 'tegenwoordige tijd', 'onvoltooid tegenwoordige tijd'], ['present continuous', 'present progressive', 'duurvorm', 'ing vorm'],
  ['present perfect', 'voltooid tegenwoordige tijd', 'vtt'], ['past perfect', 'voltooid verleden tijd'], ['future', 'toekomende tijd', 'toekomst', 'will', 'going to'], ['irregular verbs', 'onregelmatige werkwoorden', 'onregelmatig'], ['regular verbs', 'regelmatige werkwoorden', 'regelmatig'], ['passive', 'lijdende vorm', 'passief'], ['conditionals', 'if zinnen', 'voorwaardelijke zinnen'], ['comparatives', 'trappen van vergelijking', 'vergelijken'], ['modal verbs', 'hulpwerkwoorden'], ['questions', 'vraagzinnen', 'vragen stellen', 'vragen maken'], ['word order', 'woordvolgorde'], ['linking words', 'signaalwoorden', 'verbindingswoorden'],
  ['informal letter', 'informele brief', 'brief aan een vriend', 'informele mail', 'informal email', 'informele e mail'], ['formal letter', 'formele brief', 'zakelijke brief', 'formele mail', 'formele e mail', 'formal email', 'zakelijke mail'], ['invitation', 'uitnodiging', 'uitnodigen'], ['complaint', 'klacht', 'klachtenbrief', 'klachtenmail', 'klachtbrief', 'letter of complaint'], ['email', 'e mail', 'mail', 'mailen'], ['register', 'formeel en informeel', 'toon'],
  ['job interview', 'sollicitatiegesprek', 'sollicitatie', 'solliciteren', 'sollicitatiebrief', 'job application', 'bijbaan', 'vacature'], ['role play', 'rollenspel', 'rolkaarten', 'role cards'],
  ['reading', 'lezen', 'leesvaardigheid', 'begrijpend lezen', 'leesles', 'tekstbegrip'], ['writing', 'schrijven', 'schrijfvaardigheid', 'schrijfles'], ['speaking', 'spreken', 'spreekvaardigheid', 'gespreksvaardigheid', 'gesprek', 'praten'], ['listening', 'luisteren', 'luistervaardigheid'], ['grammar', 'grammatica'], ['vocabulary', 'woordenschat', 'woordjes'], ['literature', 'literatuur', 'fictie'], ['projects', 'project', 'projecten'], ['exam preparation', 'examentraining', 'examenvoorbereiding', 'examen', 'eindexamen'], ['classroom activities', 'werkvormen', 'activerende werkvormen', 'spelletjes'], ['teacher tools', 'hulpmiddelen'],
  ['citizenship', 'burgerschap', 'maatschappij'], ['british culture', 'britse cultuur', 'brits', 'engeland', 'verenigd koninkrijk', 'groot brittannie', 'uk'], ['american culture', 'amerikaanse cultuur', 'amerika', 'amerikaans', 'verenigde staten', 'usa'], ['holidays', 'feestdagen', 'feestdag'], ['news', 'actualiteit', 'nieuws', 'krant', 'nieuwsbericht'],
  ['opinion', 'mening', 'meningen', 'standpunt'], ['facts', 'feiten', 'feit'], ['argument', 'argumenten', 'argumenteren', 'discussie', 'debat'], ['main idea', 'hoofdgedachte'], ['evidence', 'tekstbewijs', 'bewijs'], ['town', 'stad', 'dorp'], ['car', 'auto', 'autovrij', 'car free'], ['school'], ['party', 'feest', 'feestje'], ['order', 'bestelling', 'webshop', 'online shopping'], ['work', 'werk', 'baan', 'beroep'], ['school bag', 'schooltas', 'tas'], ['detective', 'raadsel', 'mysterie', 'mystery', 'aanwijzingen', 'clues'],
];
const TAAL = new Map();
for (const [i, rij] of GELIJK.entries()) for (const w of rij) TAAL.set(kaal(w), i);
const LANGSTE = Math.max(...[...TAAL.keys()].map((w) => w.split(' ').length));
const STOP = new Set('les lessen lesje lesmateriaal materiaal opdracht opdrachten oefening oefeningen voor de het een over met in om te op aan bij van en of ik mijn zoek naar engels engelse english goede leuke the a an of for and to with lesson lessons klas leerjaar niveau minuten min gratis free'.split(' '));

// ==================== WAT STAAT ER IN DE ZOEKOPDRACHT? ====================

const SCHOOL = [[/\b(?:vmbo )?(?:gl tl|gltl|gt|tl|gl|mavo|theoretische leerweg|gemengde leerweg)\b/, ['vmbo-gt']], [/\b(?:vmbo )?(?:bb kb|basis kader)\b/, ['vmbo-bb', 'vmbo-kb']], [/\b(?:vmbo )?(?:kb|kbl|kader|kaderberoepsgerichte?)\b/, ['vmbo-kb']], [/\b(?:vmbo )?(?:bb|bbl|basis|basisberoepsgerichte?)\b/, ['vmbo-bb']], [/\bvmbo\b/, ['vmbo-bb', 'vmbo-kb', 'vmbo-gt']], [/\bhavo\b/, ['havo']], [/\b(?:vwo|gymnasium|atheneum)\b/, ['vwo']], [/\b(?:isk|nt2|nieuwkomers?|internationale schakelklas)\b/, ['isk']]];
const SOORT = [[/\b(?:powerpoint|pptx|ppt|presentatie|dias|slides)\b/, 'pptx'], [/\b(?:word|docx)\b/, 'docx'], [/\bpdf\b/, 'pdf'], [/\b(?:audio|mp3|geluid)\b/, 'mp3']];
function ontleed(vraag) {
  let r = ` ${kaal(vraag).slice(0, 160)} `;
  const uit = { schoolsoort: [], leerjaar: [], erk: [], duur: null, type: [], gratis: false, woorden: [] };
  const pak = (patroon, doe_) => { r = r.replace(patroon, (...m) => { doe_(m); return ' '; }); };
  pak(/\b(\d{1,3}) ?(?:minuten|minuut|mins|min)\b/g, ([, n]) => { uit.duur = Math.max(uit.duur ?? 0, Number(n)); });
  pak(/\b(a1|a2|b1|b2|c1|c2)\b/g, ([, n]) => uit.erk.push(n.toUpperCase()));
  // "klas 3", "3e klas", "3 kader", "3kb", "klas 3 en 4", "brugklas"
  pak(/\b(?:klas|leerjaar|jaar|klassen)((?: (?:en )?[1-6])+)\b/g, ([, n]) => uit.leerjaar.push(...n.match(/[1-6]/g).map(Number)));
  pak(/\b([1-6]) ?(?:e|de|ste) (?:klas|jaar|leerjaar)\b/g, ([, n]) => uit.leerjaar.push(Number(n)));
  pak(/\b([1-6]) ?(?=(?:vmbo|kader|kb|basis|bb|mavo|tl|gl|gt|havo|vwo)\b)/g, ([, n]) => uit.leerjaar.push(Number(n)));
  pak(/\bbrugklas\b/g, () => uit.leerjaar.push(1)); pak(/\bonderbouw\b/g, () => uit.leerjaar.push(1, 2)); pak(/\bbovenbouw\b/g, () => uit.leerjaar.push(3, 4));
  for (const [p, s] of SCHOOL) pak(new RegExp(p, 'g'), () => uit.schoolsoort.push(...s));
  for (const [p, s] of SOORT) pak(new RegExp(p, 'g'), () => uit.type.push(s));
  pak(/\b(?:gratis|free|kosteloos)\b/g, () => { uit.gratis = true; });
  for (const k of ['schoolsoort', 'leerjaar', 'erk', 'type']) uit[k] = [...new Set(uit[k])];
  // Van de rest maken we begrippen. We proberen eerst de langste combinatie: "onvoltooid verleden tijd" gaat voor "tijd".
  const w = r.trim().split(/\s+/).filter(Boolean);
  for (let i = 0; i < w.length;) {
    let n = Math.min(LANGSTE, w.length - i);
    while (n > 0 && !TAAL.has(w.slice(i, i + n).join(' '))) n--;
    // Niets gevonden? Dan mag er één typefout in zitten: "solicitatie" of "verleden tijt"
    let groep = n ? TAAL.get(w.slice(i, i + n).join(' ')) : null;
    for (let m = Math.min(LANGSTE, w.length - i); !n && m > 0; m--) { groep = bijnaGroep(w.slice(i, i + m).join(' ')); if (groep !== null) n = m; }
    if (n) { uit.woorden.push({ groep, tekst: w.slice(i, i + n).join(' ') }); i += n; } else { if (!STOP.has(w[i]) && w[i].length > 1) uit.woorden.push({ groep: null, tekst: w[i] }); i++; }
  }
  return uit;
}

// ==================== PAST EEN LES BIJ EEN WOORD? ====================

const THEMA = { burgerschap: 'citizenship', brits: 'british culture', amerikaans: 'american culture', feestdagen: 'holidays', actualiteit: 'news', school: 'school', werk: 'work' };
const index = new Map();   // per versie één keer uitrekenen
function indexVan(item) {
  if (index.has(item.versie)) return index.get(item.versie);
  const { p } = item, velden = [[12, item.titel], [9, p.onderwerpen.join(' | ')], [9, p.taalonderdeel], [6, p.vaardigheden.join(' | ')], [6, p.themas.map((t) => `${THEMA[t]} | ${Pakket.THEMAS[t]}`).join(' | ')], [4, p.doelen.join(' | ')], [4, p.samenvatting], [3, p.werkvormen.join(' | ')], [2, p.fasen.map((f) => `${f.naam} ${f.wat}`).join(' | ')], [2, `${p.steun} ${p.uitdaging}`], [2, item.bestanden.map((b) => `${b.wat} ${b.naam}`).join(' | ')]];
  const uit = velden.filter(([, t]) => t).map(([weeg, t]) => { const tekst = ` ${kaal(t)} `, groepen = new Set(); for (const [woord, groep] of TAAL) if (tekst.includes(` ${woord} `)) groepen.add(groep); return { weeg, tekst, woorden: tekst.trim().split(' '), groepen }; });
  if (index.size > 2000) index.clear();
  index.set(item.versie, uit);
  return uit;
}
// Eén typefout mag, in woorden van vijf letters of meer
function bijna(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a.length < 5) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
const bijnaGroep = (tekst) => { if (tekst.length < 6 || STOP.has(tekst)) return null; for (const [woord, groep] of TAAL) if (woord.length > 5 && bijna(tekst, woord)) return groep; return null; };
function punten(item, { groep, tekst }) {
  let beste = 0;
  for (const v of indexVan(item)) {
    let deel = 0;
    if (groep !== null && v.groepen.has(groep)) deel = v.weeg; else if (v.tekst.includes(` ${tekst} `)) deel = v.weeg;
    else if (tekst.length >= 4 && v.woorden.some((w) => w.startsWith(tekst) || (w.length >= 4 && tekst.startsWith(w) && tekst.length - w.length <= 2))) deel = v.weeg * 0.7;
    else if (v.woorden.some((w) => bijna(tekst, w))) deel = v.weeg * 0.5;
    beste = Math.max(beste, deel);
  }
  return beste;
}

// ==================== FILTERS ====================

const DUUR = { 15: 'Maximaal 15 minuten', 30: 'Maximaal 30 minuten', 45: 'Maximaal 45 minuten', 50: 'Maximaal 50 minuten', 60: 'Maximaal 60 minuten', meer: 'Meerdere lessen of een project' };
const TOEGANG = { gratis: 'Gratis', los: 'Los te koop', abonnement: 'Bij het abonnement', mijn: 'Beschikbaar met mijn toegang' };
const VORM = { pdf: 'Pdf', docx: 'Word (bewerkbaar)', pptx: 'PowerPoint (bewerkbaar)', mp3: 'Audio' };
const eigen = (lijst) => Object.fromEntries(lijst.map((x) => [x, x]));
// Per filter: de naam, de keuzes, en of een les erbij hoort
const FILTERS = {
  vaardigheid: { naam: 'Vaardigheid', keuzes: () => eigen(Pakket.VAARDIGHEDEN), past: (i, w) => i.p.vaardigheden.includes(w) },
  schoolsoort: { naam: 'Schoolsoort en leerweg', keuzes: () => Pakket.SCHOOLSOORTEN, past: (i, w) => i.p.schoolsoorten.includes(w) },
  leerjaar: { naam: 'Leerjaar', keuzes: () => Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [n, `Klas ${n}`])), past: (i, w) => i.p.leerjaren.includes(Number(w)) },
  erk: { naam: 'ERK-niveau', keuzes: () => eigen(Pakket.ERK), past: (i, w) => i.p.erk.includes(w) },
  duur: { naam: 'Beschikbare lestijd', een: true, keuzes: () => DUUR, past: (i, w) => (w === 'meer' ? i.p.lessen > 1 : i.duur !== null && i.duur <= Number(w)) },
  onderwerp: { naam: 'Onderwerp', keuzes: (alle) => eigen([...new Set(alle.flatMap((i) => i.p.onderwerpen))].sort((a, b) => a.localeCompare(b))), past: (i, w) => i.p.onderwerpen.includes(w) },
  thema: { naam: 'Thema', keuzes: () => Pakket.THEMAS, past: (i, w) => i.p.themas.includes(w) },
  werkvorm: { naam: 'Werkvorm', keuzes: () => eigen(Pakket.WERKVORMEN), past: (i, w) => i.p.werkvormen.includes(w) },
  soort: { naam: 'Soort materiaal', keuzes: () => Pakket.SOORTEN, past: (i, w) => i.p.soort === w },
  type: { naam: 'Bestandstype', keuzes: () => VORM, past: (i, w) => i.bestanden.some((b) => b.soort === w) },
  toegang: { naam: 'Gratis of betaald', keuzes: () => TOEGANG, past: (i, w, mag) => (w === 'gratis' ? i.gratis : w === 'mijn' ? mag(i) : !i.gratis) },
};
const SORTEER = { beste: 'Beste overeenkomst', nieuw: 'Nieuwste eerst', titel: 'Titel A–Z', kort: 'Kortste les eerst' };
const VOLGORDE = { nieuw: (a, b) => b.item.sinds - a.item.sinds || a.item.titel.localeCompare(b.item.titel), titel: (a, b) => a.item.titel.localeCompare(b.item.titel), kort: (a, b) => (a.item.duur ?? 9999) - (b.item.duur ?? 9999) || a.item.titel.localeCompare(b.item.titel) };

// Leest het adres van de pagina. Wat we niet kennen, slaan we over.
function leesVraag(zoek, alle = C.online()) {
  const filters = {};
  for (const [k, f] of Object.entries(FILTERS)) { const mag = f.keuzes(alle), w = [...new Set(zoek.getAll(k))].filter((x) => Object.hasOwn(mag, x)).slice(0, 12); if (w.length) filters[k] = f.een ? w.slice(0, 1) : w; }
  const tekst = String(zoek.get('zoek') ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return { tekst, filters, sorteer: Object.hasOwn(SORTEER, zoek.get('sorteer') ?? '') ? zoek.get('sorteer') : tekst ? 'beste' : 'nieuw' };
}
// Weer terug naar een adres. Er staat nooit iets in dat over een persoon of een betaling gaat.
function alsAdres({ tekst, filters, sorteer }, anders = {}) {
  const q = new URLSearchParams(), f = { ...filters, ...anders.filters }, t = anders.tekst ?? tekst;
  if (t) q.set('zoek', t);
  for (const k of Object.keys(FILTERS)) for (const w of f[k] ?? []) q.append(k, w);
  const s = anders.sorteer ?? sorteer; if (s && s !== (t ? 'beste' : 'nieuw')) q.set('sorteer', s);
  return `/lesmateriaal${q.size ? `?${q}` : ''}`;
}

const past = (item, filters, mag, behalve = null) => Object.entries(filters).every(([k, w]) => k === behalve || w.some((x) => FILTERS[k].past(item, x, mag)));
// Wat past er niet, als iemand "klas 3 kader" typt en de les voor klas 1 is?
function verschil(item, o) {
  const uit = [], { p } = item;
  if (o.schoolsoort.length && !o.schoolsoort.some((s) => p.schoolsoorten.includes(s))) uit.push(`voor ${C.lijstje(p.schoolsoorten.map((s) => Pakket.KORT[s]))}`);
  if (o.leerjaar.length && p.leerjaren.length && !o.leerjaar.some((l) => p.leerjaren.includes(l))) uit.push(`voor klas ${C.lijstje(p.leerjaren.map(String))}`);
  if (o.erk.length && !o.erk.some((n) => p.erk.includes(n))) uit.push(`niveau ${C.niveauVan(p)}`);
  if (o.duur && item.duur && item.duur > o.duur) uit.push(`duurt ${C.hoeLang(p)}`);
  if (o.type.length && !o.type.every((t) => item.bestanden.some((b) => b.soort === t))) uit.push(`bevat ${C.lijstje(C.types(item.bestanden))}`);
  if (o.gratis && !item.gratis) uit.push('niet gratis');
  return uit;
}
function zoekIn(items, tekst) {
  const o = ontleed(tekst), wil = o.schoolsoort.length + o.leerjaar.length + o.erk.length + o.type.length + (o.duur ? 1 : 0) + (o.gratis ? 1 : 0);
  if (!tekst.trim()) return items.map((item) => ({ item, score: 0, anders: [] }));
  if (!o.woorden.length && !wil) return items.map((item) => ({ item, score: 0, anders: [] }));   // alleen woorden als "les" of "voor"
  return items.map((item) => {
    const per = o.woorden.map((w) => punten(item, w)), raak = per.filter(Boolean).length, anders = verschil(item, o);
    if (o.woorden.length && raak < Math.ceil(o.woorden.length * 0.6)) return null;
    if (!o.woorden.length && anders.length) return null;   // alleen "klas 3 kader": dan moet dat ook kloppen
    const { p } = item, precies = [o.duur && item.duur && item.duur <= o.duur && item.duur > o.duur * 0.6, o.leerjaar.length && p.leerjaren.length === 1, o.schoolsoort.length && p.schoolsoorten.length <= o.schoolsoort.length].filter(Boolean).length;
    return { item, score: per.reduce((a, b) => a + b, 0) + precies * 1.5 + (raak === per.length ? 4 : 0) - anders.length * 12, anders };
  }).filter(Boolean);
}

// De hele zoekopdracht. "mag" zegt of deze bezoeker het pakket al kan downloaden.
function zoek(vraag, mag = () => false) {
  const alle = C.online(), gevonden = zoekIn(alle, vraag.tekst), goed = gevonden.filter(({ item }) => past(item, vraag.filters, mag));
  goed.sort(vraag.sorteer === 'beste' ? (a, b) => b.score - a.score || b.item.sinds - a.item.sinds || a.item.titel.localeCompare(b.item.titel) : (a, b) => a.anders.length - b.anders.length || VOLGORDE[vraag.sorteer](a, b));
  // Welke keuzes zijn er? Alleen keuzes die in ons aanbod voorkomen, met het aantal dat je dan ziet.
  const facetten = Object.entries(FILTERS).map(([sleutel, f]) => {
    const basis = gevonden.filter(({ item }) => past(item, vraag.filters, mag, sleutel));
    const keuzes = Object.entries(f.keuzes(alle)).map(([w, naam]) => ({ w: String(w), naam, aantal: basis.filter(({ item }) => f.past(item, w, mag)).length, aan: vraag.filters[sleutel]?.includes(String(w)) ?? false, er: alle.some((i) => f.past(i, w, mag)) })).filter((x) => x.er || x.aan);
    return { sleutel, naam: f.naam, een: Boolean(f.een), keuzes: sleutel === 'leerjaar' ? keuzes.sort((a, b) => a.w - b.w) : keuzes };
  }).filter((f) => f.keuzes.length > 1 || vraag.filters[f.sleutel]);
  // Niets gevonden? Dan zeggen we welk filter je kunt weghalen, en hoeveel dat oplevert.
  const ruimer = goed.length ? [] : [
    ...Object.keys(vraag.filters).map((k) => ({ wat: `${FILTERS[k].naam}: ${vraag.filters[k].map((w) => FILTERS[k].keuzes(alle)[w]).join(', ')}`, aantal: gevonden.filter(({ item }) => past(item, vraag.filters, mag, k)).length, adres: alsAdres(vraag, { filters: { [k]: [] } }) })),
    ...(vraag.tekst && Object.keys(vraag.filters).length ? [{ wat: `Zoekwoorden: ${vraag.tekst}`, aantal: alle.filter((i) => past(i, vraag.filters, mag)).length, adres: alsAdres(vraag, { tekst: '' }) }] : []),
  ].filter((x) => x.aantal).sort((a, b) => b.aantal - a.aantal);
  return { rijen: goed, totaal: goed.length, precies: goed.filter((x) => !x.anders.length).length, facetten, ruimer, alles: alle.length };
}

// ---------- Waar zoeken docenten naar, zonder dat wij iets hebben? ----------
// We bewaren alleen de gezochte woorden en een aantal. Lijkt het op een e-mailadres, een nummer of een lange tekst, dan bewaren we niets.
function telMisser(tekst) {
  if (/@|\d{4,}/.test(tekst)) return;
  const o = ontleed(tekst), woorden = o.woorden.map((w) => (w.groep === null ? w.tekst : GELIJK[w.groep][0])).slice(0, 5).join(' ').slice(0, 60);
  if (woorden.length < 3) return;
  doe('INSERT INTO winkel_zoekmissers (woorden, aantal, laatst) VALUES (?, 1, ?) ON CONFLICT (woorden) DO UPDATE SET aantal = aantal + 1, laatst = excluded.laatst', woorden, vandaag());
}
const missers = () => rijen('SELECT * FROM winkel_zoekmissers ORDER BY aantal DESC, laatst DESC LIMIT 50');

// Voorbeelden onder het zoekveld. We tonen alleen wat echt iets oplevert.
function voorbeelden() {
  const alle = C.online(), kandidaten = ['klas 3 kader past simple', 'burgerschap B1', 'informele uitnodiging ISK', 'sollicitatiegesprek', 'klachtenmail havo', ...alle.map((i) => `${i.p.onderwerpen[0] ?? i.p.vaardigheden[0]} ${i.p.erk[0]}`)];
  return [...new Set(kandidaten)].filter((t) => zoekIn(alle, t).some((x) => !x.anders.length)).slice(0, 4);
}

module.exports = { FILTERS, SORTEER, TOEGANG, ontleed, leesVraag, alsAdres, zoek, zoekIn, telMisser, missers, voorbeelden, kaal };
