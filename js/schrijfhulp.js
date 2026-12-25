'use strict';

// English Hub: hulpjes voor schrijven (de Writing Academy).
// Alle schrijfpagina's gebruiken dit bestand.
//
// Zo werken de bestanden samen:
//   schrijven/overzicht.json          welke niveaus, lessen en opdrachten er zijn
//   schrijven/a2/formeel.json         één les: de voorbeeldbrief, de uitleg en de oefeningen
//   schrijven/a2/formeel-dias.json    de presentatie bij die les
//   schrijven/a2/opdrachten.json      de schrijfopdrachten van dit niveau
//   schrijven/a2/modelbrieven.json    de modelbrieven en de informatie voor de docent (apart, want die ziet een leerling pas later)
//   schrijven/a2/rubric.json          hiermee beoordeel je een brief
//   schrijven/b2/tekstsoorten.json    uitleg bij een artikel, essay, verslag of recensie (examenniveau, alleen B1 en B2)
//   js/briefcontrole.js               kijkt vaste dingen na, zoals de aanhef en de lengte
//   js/schrijfbladen.js               maakt bladen om te printen of te bewerken in Word

const SCHRIJFNIVEAUS = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'];
// De soorten opdrachten. "Examen" is een eigen opdracht van English Hub in de vorm van een examen.
const SOORTNAAM = {
  formeel: { nl: 'Formeel', en: 'Formal', bij: 'Formele' }, semiformeel: { nl: 'Semiformeel', en: 'Semi-formal', bij: 'Semiformele' },
  informeel: { nl: 'Informeel', en: 'Informal', bij: 'Informele' }, examen: { nl: 'Examenniveau', en: 'Exam level' },
};
const VORMNAAM = {
  letter: { nl: 'Brief', en: 'Letter' }, email: { nl: 'E-mail', en: 'Email' }, article: { nl: 'Artikel', en: 'Article' }, story: { nl: 'Verhaal', en: 'Story' },
  essay: { nl: 'Essay', en: 'Essay' }, report: { nl: 'Verslag', en: 'Report' }, review: { nl: 'Recensie', en: 'Review' },
};
// "Formele brief", of bij een opdracht op examenniveau "Artikel · B1 Preliminary, Part 2"
const soortTekst = ({ soort, vorm, examen }) => (examen ? `${VORMNAAM[vorm].nl} · ${examen.naam}, ${examen.deel.replace(' ', '\u00a0')}` : `${SOORTNAAM[soort].bij} ${VORMNAAM[vorm].nl.toLowerCase()}`);
// Bij een opdracht op examenniveau zeggen we eerlijk dat hij van ons is
const examenNoot = ({ vorm, examen }) => `Dit is een eigen opdracht van English Hub, in de vorm van ${examen.naam}, ${examen.deel}. Hij is niet van Cambridge.${vorm === 'report' ? ' Een verslag komt niet voor in B2 First for Schools.' : ''}`;
const isBrief = ({ vorm }) => ['letter', 'email'].includes(vorm);

// De foto bij elke soort les: een typemachine, de voordeur van de buren, brieven met een pen en een wandelaar in de bergen
const LESFOTO = { formeel: 'b2-vroeger', semiformeel: 'b1-die', informeel: 'b2-daarvoor', uitdaging: 'b1-ooit' };
const lesFoto = (les) => `fotos/${LESFOTO[les.id.slice(3)]}.webp`;
const MOEILIJK = { 1: 'Goed te doen', 2: 'Gemiddeld', 3: 'Uitdagend' };

// "60 tot 100 woorden"
const telling = ([van, tot]) => `${van} tot ${tot} woorden`;

// Het niveau uit de code van een les of opdracht: 'a2-formeel' en 'A2-F-01' geven allebei 'a2'
const niveauVan = (code) => String(code).slice(0, 2).toLowerCase();
// Op A1 en A2 staat er overal Nederlands bij
const metHulp = (niveau) => ['a1', 'a2'].includes(niveau);

const schrijfAdres = (niveau, bestand) => `schrijven/${niveau}/${bestand}.json`;

// Het bestand van een les heet net als het tweede deel van de code: 'b2-uitdaging' staat in schrijven/b2/uitdaging.json
const lesAdres = (id, wat = '') => schrijfAdres(niveauVan(id), id.slice(3) + wat);

// Zoekt een les in het overzicht. Geeft niets terug als die er niet is.
const zoekModule = (overzicht, id) => overzicht.niveaus.flatMap((niveau) => niveau.modules ?? []).find((les) => les.id === id);

// Haalt één opdracht op, of niets als de code niet bestaat
async function haalOpdracht(overzicht, id) {
  const niveau = overzicht.niveaus.find((n) => n.id === niveauVan(id));
  if (!niveau?.opdrachten?.some((opdracht) => opdracht.id === id)) return null;
  const lijst = await haal(schrijfAdres(niveau.id, 'opdrachten'));
  return lijst.find((opdracht) => opdracht.id === id);
}

// De les die bij een opdracht hoort. Is er op dit niveau geen les, dan nemen we die van een ander niveau.
// Bij een opdracht op examenniveau hoort geen les, maar een korte uitleg over de tekstsoort.
function lesBij(overzicht, opdracht) {
  if (opdracht.soort === 'examen') return null;
  if (opdracht.les) return zoekModule(overzicht, opdracht.les);
  const lessen = overzicht.niveaus.flatMap((n) => n.modules ?? []).filter((les) => les.soort === opdracht.soort && !les.uitdaging);
  return lessen.find((les) => niveauVan(les.id) === niveauVan(opdracht.id)) ?? lessen[0] ?? null;
}

// De checklist bij een opdracht en, op examenniveau, ook de uitleg over de tekstsoort
async function haalWijzer(overzicht, opdracht) {
  const les = lesBij(overzicht, opdracht);
  if (les) return { les, checklist: (await haal(lesAdres(les.id))).checklist };
  const uitleg = (await haal(schrijfAdres(niveauVan(opdracht.id), 'tekstsoorten')))[opdracht.vorm];
  return { uitleg, checklist: uitleg.checklist };
}

// Het onderdeel over briefafspraken hoort alleen bij brieven, en niet bij een tekst op examenniveau
function rubricVoor(rubric, opdracht) {
  if (opdracht?.soort !== 'examen') return rubric;
  const criteria = rubric.criteria.filter((c) => !c.eigen);
  return { ...rubric, criteria, max: criteria.length * rubric.stappen[0] };
}


// ==================== EEN BRIEF ====================

// Maakt van de delen van een brief een stukje pagina.
//   noten: false           alleen de brief
//   noten: 'en' of 'nl'    met uitleg naast elk deel
function maakBrief(delen, { noten = false } = {}) {
  let nummer = 0;
  return maak('div', { class: `brief ${noten ? 'met-noten' : ''}`.trim() }, ...delen.map((deel) => {
    const tekst = maak(['kopregel', 'onderwerp', 'titel', 'tussenkop'].includes(deel.s) ? 'p' : 'div', { class: `briefdeel ${deel.s}`, lang: 'en' },
      ...(deel.s === 'onderwerp' ? [maak('span', { class: 'veldnaam' }, 'Subject: ')] : []), deel.t);
    if (!noten) return tekst;
    nummer += 1;
    return maak('div', { class: 'briefrij' }, tekst,
      maak('div', { class: 'noot' },
        maak('span', { class: 'nootnummer', 'aria-hidden': 'true' }, `${nummer}`),
        maak('p', {}, maak('b', { lang: 'en' }, deel.kop), ' ', maak('span', { lang: noten }, ...metTaal(deel[noten], noten)))));
  }));
}

// De brief als gewone tekst, om te kopiëren of te controleren
const NIET_TELLEN = ['afzender', 'ontvanger', 'datum', 'onderwerp', 'kopregel'];
const briefTekst = (delen) => delen.filter((deel) => !NIET_TELLEN.includes(deel.s)).map((deel) => deel.t).join('\n\n');

// Een tabel. Op een telefoon worden de rijen kaartjes: daarvoor krijgt elk vakje de naam van zijn kolom mee.
function maakTabel(kop, rijen, { taal = 'en' } = {}) {
  return maak('div', { class: 'tabelvak' }, maak('table', { lang: taal },
    maak('thead', {}, maak('tr', {}, ...kop.map((naam) => maak('th', { scope: 'col' }, naam)))),
    maak('tbody', {}, ...rijen.map((rij) => maak('tr', {}, ...rij.map((vak, i) => maak('td', { 'data-kop': kop[i] ?? '' }, vak)))))));
}

// Een bron bij een opdracht: een advertentie, een lijstje met gegevens of een e-mail met aantekeningen ernaast
function maakBron(bron) {
  return maak('section', { class: 'bronvak', lang: 'en' }, maak('h3', {}, bron.kop),
    ...(bron.tekst ? [maak('p', {}, bron.tekst)] : []),
    ...(bron.alineas ? [maak('div', { class: 'mailnoten' }, ...bron.alineas.map(({ t, noot }) => maak('div', {}, maak('p', {}, t), ...(noot ? [maak('p', { class: 'aantekening' }, maak('span', { class: 'verborgen' }, 'Your note: '), noot)] : []))))] : []),
    ...(bron.regels ? [maak('dl', {}, ...bron.regels.map(([naam, waarde]) => maak('div', {}, maak('dt', {}, naam), maak('dd', {}, waarde))))] : []));
}

// De meldingen van de briefcontrole, met een woord én een kleur
const MELDING = { letop: { nl: 'Let op', en: 'Check this' }, tip: { nl: 'Tip', en: 'Tip' }, goed: { nl: 'Goed', en: 'Good' } };
function maakMeldingen(meldingen, taal) {
  return maak('ul', { class: 'meldingen' }, ...meldingen.map((melding) => maak('li', { class: melding.soort },
    maak('p', { class: 'meldingkop' }, maak('b', { lang: taal }, MELDING[melding.soort][taal]), maak('span', { lang: taal }, ` · ${melding.naam[taal]}`)),
    maak('p', { lang: taal }, ...metTaal(melding[taal], taal)),
    ...(melding.stuk ? [maak('p', { class: 'stuk' }, taal === 'nl' ? 'In je tekst: ' : 'In your text: ', maak('q', { lang: 'en' }, melding.stuk))] : []))));
}

// De rubric als tabel. bijKeuze is er alleen als je zelf punten kunt kiezen.
function maakRubric(rubric, { taal, bijKeuze }) {
  const nl = taal === 'nl';
  return maak('div', { class: 'rubric' }, ...rubric.criteria.map((criterium, c) => maak('fieldset', { class: 'criterium' },
    maak('legend', {}, maak('b', { lang: 'en' }, criterium.naam), ...(nl ? [maak('span', {}, ` · ${criterium.nl}`)] : [])),
    maak('p', { class: 'zacht', lang: taal }, nl ? criterium.vraagNl : criterium.vraag),
    maak('div', { class: 'keuzerij' }, ...rubric.stappen.map((punten, i) => {
      const tekst = (nl ? criterium.tekstNl : criterium.tekst)[i];
      const rondje = maak('input', { type: 'radio', name: `rubric-${c}`, value: punten });
      rondje.addEventListener('change', () => bijKeuze(c, punten));
      return maak('label', { class: `keuze ${tekst ? '' : 'tussen'}`.trim() }, rondje, maak('span', { class: 'letter' }, `${punten}`), maak('span', { lang: taal }, tekst ?? (nl ? rubric.stapnamenNl : rubric.stapnamen)[i]));
    })))));
}


// ==================== BEWAREN OP DIT APPARAAT ====================
// Een tekst wordt alleen bewaard als de leerling daar zelf voor kiest.
// Hij blijft dan in deze browser staan. Er gaat niets naar een server.

const Bewaard = {
  sleutel: (id) => `englishhub.schrijven.${id}`,
  lees(id) { try { return JSON.parse(localStorage.getItem(this.sleutel(id))); } catch { return null; } },
  zet(id, tekst) { try { localStorage.setItem(this.sleutel(id), JSON.stringify(tekst)); return true; } catch { return false; } },
  wis(id) { try { localStorage.removeItem(this.sleutel(id)); } catch { /* deze browser bewaart niets */ } },
  alle() {
    try { return Object.keys(localStorage).filter((s) => s.startsWith('englishhub.schrijven.')).map((s) => ({ id: s.slice('englishhub.schrijven.'.length), ...JSON.parse(localStorage.getItem(s)) })); } catch { return []; }
  },
};

// Kopieert tekst en vertelt of dat gelukt is
async function kopieerTekst(tekst) {
  try { await navigator.clipboard.writeText(tekst); return true; } catch { return false; }
}


// ==================== KNOPPEN EN KEUZES ====================

function knop(tekst, stijl, bijKlik) {
  const element = maak('button', { type: 'button', class: stijl }, ...[].concat(tekst));
  element.addEventListener('click', bijKlik);
  return element;
}

// Maakt een rijtje met keuzes. Je kunt er één kiezen, met de muis of met de pijltjes op je toetsenbord.
let groepNummer = 0;
function maakKeuzes(opties, { label, stijl = '', letters = false, taal = 'en', bijKeuze }) {
  const naam = `groep-${++groepNummer}`;
  return maak('div', { class: `keuzerij ${stijl}`.trim(), role: 'radiogroup', 'aria-labelledby': label }, ...opties.map((optie, i) => {
    const rondje = maak('input', { type: 'radio', name: naam, value: i });
    rondje.addEventListener('change', () => bijKeuze(i));
    return maak('label', { class: 'keuze' }, rondje,
      ...(letters ? [maak('span', { class: 'letter', 'aria-hidden': 'true' }, 'ABCDEFGH'[i])] : []),
      maak('span', { class: 'optie', lang: taal }, optie));
  }));
}

// Zet een lijst in een andere volgorde. Met hetzelfde woord krijg je altijd dezelfde volgorde.
// Zo ziet een hele klas hetzelfde, en kun je samen nabespreken.
function hussel(lijst, woord) {
  let getal = 7;
  for (const teken of woord) getal = (getal * 31 + teken.charCodeAt(0)) % 2147483647;
  const uit = [...lijst];
  for (let i = uit.length - 1; i > 0; i--) {
    getal = (getal * 48271) % 2147483647;
    const j = getal % (i + 1);
    [uit[i], uit[j]] = [uit[j], uit[i]];
  }
  return uit;
}

// Maakt een antwoord klaar om te vergelijken: kleine letters, gewone apostrof en geen punt aan het einde
const kaal = (tekst) => String(tekst).trim().toLowerCase().replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').replace(/\s*[.!?,]$/, '');

// Een vak om in te schrijven, met een teller eronder
function maakSchrijfvak({ label, regels = 4, waarde = '', bijTyp = () => {}, teller = true, controle = false }) {
  const vak = maak('textarea', { class: 'invoer heel', rows: regels, 'aria-labelledby': label, lang: 'en', spellcheck: controle, autocomplete: 'off' });
  vak.value = waarde;
  const telwoord = maak('p', { class: 'zacht teller' });
  const tel = () => { const n = Briefcontrole.telWoorden(vak.value); telwoord.textContent = n === 1 ? '1 woord' : `${n} woorden`; };
  vak.addEventListener('input', () => { tel(); bijTyp(vak.value); });
  tel();
  return { vak, teller: telwoord, blok: teller ? [vak, telwoord] : [vak], ververs: tel };
}
