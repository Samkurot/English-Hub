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
  ['present perfect', 'voltooid tegenwoordige tijd', 'vtt'], ['past perfect', 'voltooid verleden tijd', 'vvt'], ['future', 'toekomende tijd', 'toekomst', 'will', 'going to'], ['irregular verbs', 'onregelmatige werkwoorden', 'onregelmatig'], ['regular verbs', 'regelmatige werkwoorden', 'regelmatig'], ['passive', 'passive voice', 'lijdende vorm', 'lijdende zinnen', 'passief'], ['conditionals', 'conditional', 'if zinnen', 'if clauses', 'voorwaardelijke zinnen', 'zinnen met als', 'zinnen met if'], ['comparatives', 'comparative', 'superlatives', 'comparison', 'trappen van vergelijking', 'vergrotende trap', 'overtreffende trap', 'vergelijken'], ['modal verbs', 'modal verb', 'modals', 'hulpwerkwoorden', 'modale hulpwerkwoorden'], ['questions', 'question forms', 'vraagzinnen', 'vragen stellen', 'vragen maken'], ['word order', 'woordvolgorde', 'zinsvolgorde'], ['linking words', 'conjunctions', 'signaalwoorden', 'verbindingswoorden', 'voegwoorden'],
  ['reported speech', 'indirect speech', 'indirecte rede', 'indirecte redevoering'], ['relative clauses', 'relative pronouns', 'betrekkelijke bijzinnen', 'bijvoeglijke bijzinnen', 'betrekkelijk voornaamwoord', 'betrekkelijke voornaamwoorden'], ['quantifiers', 'hoeveelheden', 'telbaar en ontelbaar', 'countable uncountable'], ['articles', 'lidwoorden', 'lidwoord'], ['adjectives', 'adjective', 'bijvoeglijke naamwoorden', 'bijvoeglijk naamwoord'], ['adverbs', 'adverb', 'bijwoorden', 'bijwoord'], ['prepositions', 'preposition', 'voorzetsels', 'voorzetsel'], ['plural nouns', 'plurals', 'plural', 'meervoud', 'meervouden'], ['possessive', 'possessives', 'bezittelijk voornaamwoord', 'bezittelijke voornaamwoorden', 'bezit'], ['pronouns', 'persoonlijk voornaamwoord', 'persoonlijke voornaamwoorden', 'voornaamwoorden'], ['reflexive pronouns', 'wederkerend voornaamwoord', 'wederkerende voornaamwoorden'], ['imperatives', 'imperative', 'gebiedende wijs'], ['gerund', 'gerunds', 'gerundium', 'verb ing'], ['infinitive', 'infinitives', 'infinitief', 'hele werkwoord'], ['tag questions', 'question tags', 'aangeplakte vragen'], ['phrasal verbs', 'phrasal verb', 'werkwoorden van twee woorden', 'werkwoord met voorzetsel'], ['word formation', 'woordvorming', 'woorden maken', 'voorvoegsels', 'achtervoegsels'], ['to be', 'werkwoord zijn', 'het werkwoord zijn'], ['demonstratives', 'aanwijzend voornaamwoord', 'aanwijzende voornaamwoorden', 'this that these those'], ['negative', 'ontkenning', 'ontkenningen', 'ontkennende zinnen'], ['short forms', 'korte vormen', 'samentrekkingen'], ['wishes', 'wish', 'wensen'], ['inversion', 'omkering'], ['cleft sentences', 'nadruk', 'emphasis'], ['state verbs', 'toestandswerkwoorden'], ['ordinal numbers', 'rangtelwoorden'], ['time clauses', 'tijdsbijzinnen'],
  ['use of english', 'taalgebruik', 'key word transformation', 'key word transformations', 'zinnen herschrijven', 'sentence transformation'], ['paragraph matching', 'missing paragraphs', 'gapped text', 'ontbrekende alineas'], ['multiple matching', 'cross text multiple matching', 'teksten vergelijken'], ['essay', 'betoog', 'beschouwing', 'opstel'], ['summary', 'samenvatting', 'samenvatten'],
  ['semi formal letter', 'semiformele brief', 'semi formele brief', 'semiformeel', 'semi formeel', 'semiformal'],
  ['informal letter', 'informele brief', 'brief aan een vriend', 'informele mail', 'informal email', 'informele e mail'], ['formal letter', 'formele brief', 'zakelijke brief', 'formele mail', 'formele e mail', 'formal email', 'zakelijke mail'], ['invitation', 'uitnodiging', 'uitnodigen'], ['complaint', 'klacht', 'klachtenbrief', 'klachtenmail', 'klachtbrief', 'letter of complaint'], ['email', 'e mail', 'mail', 'mailen', 'e mails', 'emails'], ['letter', 'letters', 'brief', 'brieven'], ['register', 'formeel en informeel', 'toon'],
  ['job interview', 'sollicitatiegesprek', 'sollicitatie', 'solliciteren', 'sollicitatiebrief', 'job application', 'bijbaan', 'vacature'], ['role play', 'rollenspel', 'rolkaarten', 'role cards'],
  ['reading', 'lezen', 'leesvaardigheid', 'begrijpend lezen', 'leesles', 'tekstbegrip'], ['writing', 'schrijven', 'schrijfvaardigheid', 'schrijfles'], ['speaking', 'spreken', 'spreekvaardigheid', 'gespreksvaardigheid', 'gesprek', 'praten'], ['listening', 'luisteren', 'luistervaardigheid'], ['grammar', 'grammatica'], ['vocabulary', 'woordenschat', 'woordjes'], ['literature', 'literatuur', 'fictie'], ['projects', 'project', 'projecten'], ['exam preparation', 'examentraining', 'examenvoorbereiding', 'examen', 'eindexamen'], ['classroom activities', 'werkvormen', 'activerende werkvormen', 'spelletjes'], ['teacher tools', 'hulpmiddelen'],
  ['citizenship', 'burgerschap', 'maatschappij'], ['british culture', 'britse cultuur', 'brits', 'engeland', 'verenigd koninkrijk', 'groot brittannie', 'uk'], ['american culture', 'amerikaanse cultuur', 'amerika', 'amerikaans', 'verenigde staten', 'usa'], ['holidays', 'feestdagen', 'feestdag'], ['news', 'actualiteit', 'nieuws', 'krant', 'nieuwsbericht'],
  ['opinion', 'mening', 'meningen', 'standpunt'], ['facts', 'feiten', 'feit'], ['argument', 'argumenten', 'argumenteren', 'discussie', 'debat'], ['main idea', 'hoofdgedachte', 'hoofdgedachte vinden'], ['scanning', 'scannen', 'informatie zoeken', 'zoekend lezen'], ['reading strategies', 'leesstrategie', 'leesstrategieen'], ['reference words', 'verwijswoorden'], ['evidence', 'tekstbewijs', 'bewijs'], ['town', 'stad', 'dorp'], ['car', 'auto', 'autovrij', 'car free'], ['school'], ['party', 'feest', 'feestje'], ['order', 'bestelling', 'webshop', 'online shopping'], ['work', 'werk', 'baan', 'beroep'], ['school bag', 'schooltas', 'tas'], ['detective', 'raadsel', 'mysterie', 'mystery', 'aanwijzingen', 'clues'],
];
const TAAL = new Map();
for (const [i, rij] of GELIJK.entries()) for (const w of rij) TAAL.set(kaal(w), i);
const LANGSTE = Math.max(...[...TAAL.keys()].map((w) => w.split(' ').length));
const STOP = new Set('les lessen lesje lesmateriaal materiaal opdracht opdrachten oefening oefeningen voor de het een over met in om te op aan bij van en of ik mijn zoek naar engels engelse english goede leuke the a an of for and to with lesson lessons klas leerjaar niveau minuten min gratis free'.split(' '));

// ==================== WAT STAAT ER IN DE ZOEKOPDRACHT? ====================

const SCHOOL = [[/\b(?:vmbo )?(?:gl tl|gltl|gt|tl|gl|mavo|theoretische leerweg|gemengde leerweg)\b/, ['vmbo-gt']], [/\b(?:vmbo )?(?:bb kb|basis kader)\b/, ['vmbo-bb', 'vmbo-kb']], [/\b(?:vmbo )?(?:kb|kbl|kader|kaderberoepsgerichte?)\b/, ['vmbo-kb']], [/\b(?:vmbo )?(?:bb|bbl|basis|basisberoepsgerichte?)\b/, ['vmbo-bb']], [/\bvmbo\b/, ['vmbo-bb', 'vmbo-kb', 'vmbo-gt']], [/\bhavo\b/, ['havo']], [/\b(?:vwo|gymnasium|atheneum)\b/, ['vwo']], [/\b(?:isk|nt2|nieuwkomers?|internationale schakelklas)\b/, ['isk']]];
const SOORT = [[/\b(?:powerpoint|pptx|ppt|presentatie|dias|slides)\b/, 'pptx'], [/\b(?:word|docx)\b/, 'docx'], [/\bpdf\b/, 'pdf'], [/\b(?:audio|mp3|geluid)\b/, 'mp3']];
const EXAMEN = [['C2 Proficiency', /\b(?:cambridge )?(?:cpe|c2 proficiency|proficiency)(?: exam(?:en)?)?\b/g], ['C1 Advanced', /\b(?:cambridge )?(?:cae|c1 advanced|cambridge advanced)(?: exam(?:en)?)?\b/g]];
function ontleed(vraag) {
  let r = ` ${kaal(vraag).slice(0, 160)} `;
  const uit = { schoolsoort: [], leerjaar: [], erk: [], duur: null, type: [], gratis: false, examen: null, woorden: [] };
  const pak = (patroon, doe_) => { r = r.replace(patroon, (...m) => { doe_(m); return ' '; }); };
  // "CPE" en "CAE" zijn twee verschillende examens. Wie CPE typt, wil geen materiaal voor C1.
  for (const [naam, p] of EXAMEN) pak(p, () => { uit.examen = naam; });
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
// Een intern bestand is voor niemand op de website. Dus ook de naam ervan telt niet mee.
const zichtbaar = (item) => item.bestanden.filter((b) => b.toegang !== 'intern');
function indexVan(item) {
  const sleutel = `${item.versie}:${zichtbaar(item).length}`;
  if (index.has(sleutel)) return index.get(sleutel);
  const { p } = item, velden = [[12, item.titel], [9, p.onderwerpen.join(' | ')], [9, p.taalonderdeel], [6, p.vaardigheden.join(' | ')], [6, p.themas.map((t) => `${THEMA[t]} | ${Pakket.THEMAS[t]}`).join(' | ')], [4, p.doelen.join(' | ')], [4, p.samenvatting], [7, p.zoekwoorden.join(' | ')], [6, [p.genre, p.register, p.examen, p.onderdeel, ...p.tekstsoorten].filter(Boolean).join(' | ')], [4, [...p.strategieen, p.publiek, p.taak].filter(Boolean).join(' | ')], [3, p.werkvormen.join(' | ')], [2, p.fasen.map((f) => `${f.naam} ${f.wat}`).join(' | ')], [2, `${p.steun} ${p.uitdaging}`], [2, zichtbaar(item).map((b) => `${b.wat} ${b.naam}`).join(' | ')]];
  const uit = velden.filter(([, t]) => t).map(([weeg, t]) => { const tekst = ` ${kaal(t)} `, groepen = new Set(); for (const [woord, groep] of TAAL) if (tekst.includes(` ${woord} `)) groepen.add(groep); return { weeg, tekst, woorden: tekst.trim().split(' '), groepen }; });
  if (index.size > 5000) index.clear();
  index.set(sleutel, uit);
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
const uitAanbod = (veld) => (alle) => eigen([...new Set(alle.flatMap((i) => i.p[veld]))].filter(Boolean).sort((a, b) => a.localeCompare(b)));
// Per filter: de naam, de keuzes, en welke waarden een les heeft. Weten we iets niet van een les, dan heeft hij daar geen waarde.
// Op de pagina staan alleen het ERK-niveau en "Meer filters". De andere filters werken nog in oude links. Ze staan dan als gekozen filter
// boven de lijst, en je kunt ze daar weghalen.
const FILTERS = {
  vaardigheid: { naam: 'Vaardigheid', keuzes: () => eigen(Pakket.VAARDIGHEDEN), van: (i) => i.p.vaardigheden },
  erk: { naam: 'ERK-niveau', keuzes: () => eigen(Pakket.ERK), van: (i) => i.p.erk },
  examen: { naam: 'Examen', keuzes: uitAanbod('examen'), van: (i) => [i.p.examen] },
  taalonderdeel: { naam: 'Taalonderdeel', keuzes: uitAanbod('taalonderdeel'), van: (i) => [i.p.taalonderdeel] },
  schoolsoort: { naam: 'Schoolsoort en leerweg', keuzes: () => Pakket.SCHOOLSOORTEN, van: (i) => i.p.schoolsoorten },
  leerjaar: { naam: 'Leerjaar', keuzes: () => Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [n, `Klas ${n}`])), van: (i) => i.p.leerjaren },
  duur: { naam: 'Beschikbare lestijd', een: true, keuzes: () => DUUR, van: (i) => [...(i.duur === null ? [] : Object.keys(DUUR).filter((n) => i.duur <= Number(n))), ...(i.p.lessen > 1 ? ['meer'] : [])] },
  onderwerp: { naam: 'Onderwerp', keuzes: uitAanbod('onderwerpen'), van: (i) => i.p.onderwerpen },
  thema: { naam: 'Thema', keuzes: () => Pakket.THEMAS, van: (i) => i.p.themas },
  tekstsoort: { naam: 'Tekstsoort', keuzes: uitAanbod('tekstsoorten'), van: (i) => i.p.tekstsoorten },
  strategie: { naam: 'Leesstrategie', keuzes: uitAanbod('strategieen'), van: (i) => i.p.strategieen },
  genre: { naam: 'Soort tekst om te schrijven', keuzes: uitAanbod('genre'), van: (i) => [i.p.genre] },
  register: { naam: 'Formeel of informeel', keuzes: () => eigen(Pakket.REGISTERS), van: (i) => [i.p.register] },
  werkvorm: { naam: 'Werkvorm', keuzes: () => eigen(Pakket.WERKVORMEN), van: (i) => i.p.werkvormen },
  soort: { naam: 'Soort materiaal', keuzes: () => Pakket.SOORTEN, van: (i) => [i.p.soort] },
  type: { naam: 'Bestandstype', keuzes: () => VORM, van: (i) => zichtbaar(i).map((b) => b.soort) },
  werkblad: { naam: 'Gratis werkblad', keuzes: () => ({ gratis: 'Alleen met een gratis werkblad' }), van: (i) => (i.werkblad ? ['gratis'] : []) },
  toegang: { naam: 'Gratis of betaald', keuzes: () => TOEGANG, van: (i, mag) => [...(i.gratis || i.werkblad ? ['gratis'] : []), ...(i.teKoop ? ['los'] : []), ...(i.gratis ? [] : ['abonnement']), ...(mag(i) ? ['mijn'] : [])] },
};
// Bij Speaking hebben de opdrachten een nummer. Daar is dat de gewone volgorde, en kun je kiezen tussen een gesprek en kort vertellen.
const inSpeaking = (filters) => filters?.vaardigheid?.length === 1 && filters.vaardigheid[0] === 'Speaking', SPREEKVORM = ['Gesprek', 'Kort vertellen'];
const gewoon = ({ tekst, filters }) => (tekst ? 'beste' : inSpeaking(filters) ? 'nummer' : 'nieuw');
const SORTEER = { beste: 'Beste overeenkomst', nummer: 'Nummer van de opdracht', nieuw: 'Nieuwste eerst', titel: 'Titel A–Z', kort: 'Kortste les eerst' };
const dagNr = (i) => Math.floor(i.sinds / 86400000), opTitel = (a, b) => a.item.titel.localeCompare(b.item.titel) || (a.item.p.erk[0] ?? '').localeCompare(b.item.p.erk[0] ?? '');
const nummerVan = (i) => i.p.spreek?.nummer ?? 9999;
const VOLGORDE = { nummer: (a, b) => nummerVan(a.item) - nummerVan(b.item) || opTitel(a, b), nieuw: (a, b) => dagNr(b.item) - dagNr(a.item) || opTitel(a, b), titel: opTitel, kort: (a, b) => (a.item.duur ?? 9999) - (b.item.duur ?? 9999) || opTitel(a, b) };

// ==================== DE PLEKKEN ====================
// Lesmateriaal, lespakketten, de gratis selectie en C1 & C2 zijn geen aparte databases. Het zijn manieren om naar dezelfde bibliotheek te kijken.
const hoog = (i) => i.p.erk.some((n) => n === 'C1' || n === 'C2');
const PLEKKEN = {
  '/lesmateriaal': { naam: 'Lesmateriaal', uitleg: 'Zoek één uitleg, oefening, leestekst of schrijfopdracht voor je klas.', past: (i) => !i.pakket },
  // Alleen voor wie aan de lessen werkt. Hier tellen de concepten mee.
  '/voorvertoning/lesmateriaal': { naam: 'Lesmateriaal', uitleg: 'Al het lesmateriaal, met je concepten erbij.', past: (i) => !i.pakket, intern: true },
  '/lespakketten': { naam: 'Lespakketten', uitleg: 'Download een complete les of lessenreeks met alles wat erbij hoort.', past: (i) => i.pakket },
  '/powerpoints': { naam: 'PowerPoints', uitleg: 'Alle lessen met een PowerPoint voor op het bord.', past: (i) => zichtbaar(i).some((b) => b.soort === 'pptx') },
  '/werkbladen': { naam: 'Werkbladen', uitleg: 'Alle lessen met een werkblad om te printen.', past: (i) => zichtbaar(i).some((b) => b.rol === 'werkblad-pdf') },
  '/gratis': { naam: 'Gratis lesmateriaal', uitleg: 'Alles waar een gratis werkblad of een gratis pakket bij zit.', past: (i) => i.gratis || Boolean(i.werkblad) },
  '/c1-c2': { naam: 'C1 & C2', uitleg: 'Oefenmateriaal voor de hoogste niveaus: Use of English, Reading en Writing.', past: hoog },
  '/c1-c2/c1-advanced': { naam: 'C1 Advanced', past: (i) => i.p.erk.includes('C1') },
  '/c1-c2/c2-proficiency': { naam: 'C2 Proficiency', past: (i) => i.p.erk.includes('C2') },
};
const TABS = ['Grammar', 'Reading', 'Writing', 'Listening', 'Speaking', 'Use of English'];
const opPlek = (plek) => C.online().filter(PLEKKEN[plek]?.past ?? (() => true));

// Leest het adres van de pagina. Wat we niet kennen, slaan we over.
function leesVraag(zoek, plek = '/lesmateriaal', alle = opPlek(plek)) {
  const filters = {};
  for (const [k, f] of Object.entries(FILTERS)) { const mag = f.keuzes(alle), w = [...new Set(zoek.getAll(k))].filter((x) => Object.hasOwn(mag, x)).slice(0, 12); if (w.length) filters[k] = f.een ? w.slice(0, 1) : w; }
  const tekst = String(zoek.get('zoek') ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const wil = zoek.get('sorteer') ?? '';
  return { plek, tekst, filters, sorteer: Object.hasOwn(SORTEER, wil) && (wil !== 'nummer' || inSpeaking(filters)) ? wil : gewoon({ tekst, filters }) };
}
// Weer terug naar een adres. Er staat nooit iets in dat over een persoon of een betaling gaat.
function alsAdres({ plek = '/lesmateriaal', tekst, filters, sorteer }, anders = {}) {
  const q = new URLSearchParams(), f = { ...filters, ...anders.filters }, t = anders.tekst ?? tekst;
  if (t) q.set('zoek', t);
  for (const k of Object.keys(FILTERS)) for (const w of f[k] ?? []) q.append(k, w);
  // Had je de gewone volgorde? Dan blijft het de gewone volgorde, ook als die op de nieuwe plek anders is.
  const wordt = gewoon({ tekst: t, filters: f }), s = anders.sorteer ?? (sorteer === gewoon({ tekst, filters }) ? wordt : sorteer);
  if (s && s !== wordt && (s !== 'nummer' || inSpeaking(f))) q.set('sorteer', s);
  return `${anders.plek ?? plek}${q.size ? `?${q}` : ''}`;
}

const heeft = (item, k, w, mag) => FILTERS[k].van(item, mag).some((x) => String(x) === w);
const past = (item, filters, mag, behalve = null) => Object.entries(filters).every(([k, w]) => k === behalve || w.some((x) => heeft(item, k, x, mag)));
// Wat past er niet, als iemand "klas 3 kader" typt en de les voor klas 1 is? En wat weten we niet?
function verschil(item, o) {
  const uit = [], leeg = [], { p } = item, kijk = (wil, waarden, raak, tekst, naam) => { if (!wil) return; if (!waarden.length) leeg.push(naam); else if (!raak()) uit.push(tekst()); };
  kijk(o.schoolsoort.length, p.schoolsoorten, () => o.schoolsoort.some((s) => p.schoolsoorten.includes(s)), () => `voor ${C.lijstje(p.schoolsoorten.map((s) => Pakket.KORT[s]))}`, 'schoolsoort');
  if (!p.schoolsoorten.includes('isk') || p.leerjaren.length) kijk(o.leerjaar.length, p.leerjaren, () => o.leerjaar.some((l) => p.leerjaren.includes(l)), () => `voor klas ${C.lijstje(p.leerjaren.map(String))}`, 'leerjaar');
  if (o.erk.length && !o.erk.some((n) => p.erk.includes(n))) uit.push(`niveau ${C.niveauVan(p)}`);
  if (o.duur) { if (item.duur === null) leeg.push('lestijd'); else if (item.duur > o.duur) uit.push(`duurt ${C.hoeLang(p)}`); }
  if (o.type.length && !o.type.every((t) => zichtbaar(item).some((b) => b.soort === t))) uit.push(`bevat ${C.lijstje(C.types(zichtbaar(item)))}`);
  if (o.gratis && !item.gratis && !item.werkblad) uit.push('niet gratis');
  return { uit, leeg };
}
function zoekIn(items, tekst) {
  const o = ontleed(tekst), wil = o.schoolsoort.length + o.leerjaar.length + o.erk.length + o.type.length + (o.duur ? 1 : 0) + (o.gratis ? 1 : 0) + (o.examen ? 1 : 0), gewoon = (item) => ({ item, score: 0, anders: [], leeg: [] });
  if (!tekst.trim()) return items.map(gewoon);
  if (!o.woorden.length && !wil) return items.map(gewoon);   // alleen woorden als "les" of "voor"
  const vraag = o.woorden.map((w) => w.tekst).join(' '), inVraag = new Set(vraag.split(' '));
  // Heet de les precies zo? Dan komt hij vóór lessen waarin het woord ook voorkomt: "Past simple" vóór "Passive: past simple"
  const opTitel = (titel) => { const w = kaal(titel).split(' '); return 2 * w.filter((x) => inVraag.has(x)).length / w.length + (vraag && ` ${kaal(titel)} `.startsWith(` ${vraag} `) ? 1 : 0); };
  return items.map((item) => {
    const { p } = item;
    if (o.examen && p.examen !== o.examen) return null;
    const per = o.woorden.map((w) => punten(item, w)), raak = per.filter(Boolean).length;
    if (o.woorden.length && raak < Math.ceil(o.woorden.length * 0.6)) return null;
    const { uit: anders, leeg } = verschil(item, o);
    if (!o.woorden.length && (anders.length || leeg.length)) return null;   // alleen "klas 3 kader": dan moet dat ook kloppen
    const precies = [o.duur && item.duur && item.duur <= o.duur && item.duur > o.duur * 0.6, o.leerjaar.length && p.leerjaren.length === 1, o.schoolsoort.length && p.schoolsoorten.length > 0 && p.schoolsoorten.length <= o.schoolsoort.length].filter(Boolean).length;
    return { item, score: per.reduce((a, b) => a + b, 0) + precies * 1.5 + opTitel(item.titel) + (raak === per.length ? 4 : 0) - anders.length * 12 - leeg.length * 3, anders, leeg };
  }).filter(Boolean);
}

// De hele zoekopdracht. "mag" zegt of deze bezoeker het materiaal al kan downloaden.
function zoek(vraag, mag = () => false) {
  const alle = opPlek(vraag.plek), gevonden = zoekIn(alle, vraag.tekst), goed = gevonden.filter(({ item }) => past(item, vraag.filters, mag));
  goed.sort(vraag.sorteer === 'beste' ? (a, b) => b.score - a.score || VOLGORDE.nieuw(a, b) : (a, b) => a.anders.length - b.anders.length || VOLGORDE[vraag.sorteer](a, b));
  // Welke keuzes zijn er? Alleen keuzes die in ons aanbod voorkomen, met het aantal dat je dan ziet.
  const tel = (items, f) => { const n = new Map(); for (const i of items) for (const w of new Set(f.van(i, mag).map(String))) n.set(w, (n.get(w) ?? 0) + 1); return n; };
  const facetten = Object.entries(FILTERS).map(([sleutel, f]) => {
    const er = tel(alle, f), nu = tel(gevonden.filter(({ item }) => past(item, vraag.filters, mag, sleutel)).map((x) => x.item), f);
    const keuzes = Object.entries(f.keuzes(alle)).map(([w, naam]) => ({ w: String(w), naam, aantal: nu.get(String(w)) ?? 0, aan: vraag.filters[sleutel]?.includes(String(w)) ?? false })).filter((x) => er.has(x.w) || x.aan);
    return { sleutel, naam: f.naam, een: Boolean(f.een), keuzes: sleutel === 'leerjaar' ? keuzes.sort((a, b) => a.w - b.w) : keuzes };
  }).filter((f) => f.keuzes.length || vraag.filters[f.sleutel]);
  // De tabs: hoeveel past er bij je andere keuzes, per vaardigheid? Dit zijn de enige aantallen op de pagina.
  // "Gesprek" en "Kort vertellen" horen bij Speaking. Ga je naar een ander tabblad, dan vervalt die keuze.
  const vormweg = (v) => (v !== 'Speaking' && vraag.filters.werkvorm?.some((w) => SPREEKVORM.includes(w)) ? { werkvorm: vraag.filters.werkvorm.filter((w) => !SPREEKVORM.includes(w)) } : {}), kaal_ = (f) => Object.fromEntries(Object.entries(f).filter(([, w]) => w.length));
  const tabItems = (v) => { const f = kaal_({ ...vraag.filters, ...vormweg(v) }); return gevonden.filter(({ item }) => past(item, f, mag, 'vaardigheid')).map((x) => x.item); }, telVan = (rij, v) => rij.filter((x) => x.p.vaardigheden.includes(v)).length;
  const tabs = [{ naam: 'Alles', w: null, aantal: tabItems(null).length, filters: { vaardigheid: [], ...vormweg(null) } }, ...TABS.filter((v) => telVan(alle, v)).map((v) => ({ naam: v, w: v, aantal: telVan(tabItems(v), v), filters: { vaardigheid: [v], ...vormweg(v) } }))];
  const vrij = inSpeaking(vraag.filters) && alle.some((i) => i.p.spreek) ? gevonden.filter(({ item }) => past(item, vraag.filters, mag, 'werkvorm')).map((x) => x.item) : null, telVorm = (w) => vrij.filter((i) => i.p.werkvormen.includes(w)).length;
  const vormen = vrij && [{ naam: 'Alles', w: null, aantal: vrij.length }, ...SPREEKVORM.map((w) => ({ naam: w, w, aantal: telVorm(w) }))];
  // Niets gevonden? Dan zeggen we welk filter je kunt weghalen, en hoeveel dat oplevert.
  const ruimer = goed.length ? [] : [
    ...Object.keys(vraag.filters).map((k) => ({ wat: `${FILTERS[k].naam}: ${vraag.filters[k].map((w) => FILTERS[k].keuzes(alle)[w]).join(', ')}`, aantal: gevonden.filter(({ item }) => past(item, vraag.filters, mag, k)).length, adres: alsAdres(vraag, { filters: { [k]: [] } }) })),
    ...(vraag.tekst && Object.keys(vraag.filters).length ? [{ wat: `Zoekwoorden: ${vraag.tekst}`, aantal: alle.filter((i) => past(i, vraag.filters, mag)).length, adres: alsAdres(vraag, { tekst: '' }) }] : []),
    ...(vraag.plek !== '/lesmateriaal' && !PLEKKEN[vraag.plek].intern && vraag.tekst ? [{ wat: `Alleen in ${PLEKKEN[vraag.plek].naam}`, aantal: zoekIn(opPlek('/lesmateriaal'), vraag.tekst).length, adres: alsAdres({ ...vraag, filters: {} }, { plek: '/lesmateriaal' }) }] : []),
  ].filter((x) => x.aantal).sort((a, b) => b.aantal - a.aantal);
  return { rijen: goed, totaal: goed.length, precies: goed.filter((x) => !x.anders.length && !x.leeg.length).length, gevonden: gevonden.length, facetten, tabs, vormen, ruimer, alles: alle.length };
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

// Voorbeelden onder het zoekveld. We tonen alleen wat echt iets oplevert. We rekenen dit pas opnieuw uit als het aanbod verandert.
let laatste = { merk: null, uit: [] };
function voorbeelden() {
  const alle = C.lessen().length ? C.lessen() : C.online(), merk = alle.map((x) => x.versie).join();
  if (laatste.merk === merk) return laatste.uit;
  const kandidaten = ['klas 3 kader past simple', 'lijdende vorm', 'Halloween A2', 'formele brief B1', 'burgerschap B1', 'informele uitnodiging ISK', 'sollicitatiegesprek', 'klachtenmail havo', ...alle.slice(0, 6).map((i) => `${i.p.taalonderdeel || i.p.onderwerpen[0] || i.p.vaardigheden[0]} ${i.p.erk[0]}`)], uit = [];
  for (const t of new Set(kandidaten)) { if (uit.length === 4) break; if (zoekIn(alle, t).some((x) => !x.anders.length && !x.leeg.length)) uit.push(t); }
  laatste = { merk, uit };
  return uit;
}

module.exports = { PLEKKEN, opPlek, FILTERS, SORTEER, inSpeaking, gewoon, TOEGANG, ontleed, leesVraag, alsAdres, zoek, zoekIn, telMisser, missers, voorbeelden, kaal };
