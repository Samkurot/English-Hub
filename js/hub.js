'use strict';

// English Hub: de twee dashboards, teacher.html en student.html.
//
// Zo werken de bestanden samen:
//   de HTML zegt WAT er op de pagina staat,
//   de CSS zegt HOE het eruitziet,
//   dit bestand haalt de lessen op en laat de knoppen WERKEN.
//
// Alle lessen staan in lessen/overzicht.json.
// De hulpjes maak(), haal() en begin() komen uit js/hulp.js.


// ==================== HULPJES ====================

// Pakt een stukje van de pagina met zijn id.
const pak = (id) => document.getElementById(id);

// Maakt een icoontje. De tekeningen staan in css/huisstijl.css.
const icoon = (naam) => maak('span', { class: `i i-${naam}`, 'aria-hidden': 'true' });

// "1 les", maar "2 lessen"
const telLessen = (aantal) => `${aantal} ${aantal === 1 ? 'les' : 'lessen'}`;

// Haalt iets uit het adres, bijvoorbeeld a2 uit student.html?niveau=a2
const uitAdres = (naam) => new URLSearchParams(location.search).get(naam);

// Maakt van alle niveaus en onderwerpen één lange lijst met lessen.
function alleLessen(niveaus) {
  return niveaus.flatMap((niveau) => {
    let nummer = 0;
    return niveau.groepen.flatMap((groep) => groep.lessen.map((les) => {
      nummer += 1;
      const code = `${niveau.map}/${les.id}`;
      return { ...les, code, nummer, groep, niveau, adres: `les.html?les=${code}` };
    }));
  });
}


// ==================== TEACHER HUB ====================

const NIVEAUNAAM = { a1: 'Pre-A1 en A1', a2: 'A2' };
const EERST_ZICHTBAAR = 6;   // zoveel lessen staan er in de lijst, tot je op "Toon alle" klikt

// Welke lessen horen bij welk stuk grammatica? Dit gebruiken we twee keer:
// bij "Eén onderwerp, voor elk niveau" en bij het zoeken (op de Nederlandse en de Engelse naam).
const GRAMMATICA = [
  { naam: 'Tegenwoordige tijd', engels: 'present simple, present continuous', lessen: ['present-simple', 'present-simple-not', 'present-simple-questions', 'present-continuous', 'present-continuous-questions', 'simple-or-continuous', 'state-verbs', 'how-often'] },
  { naam: 'Verleden tijd', engels: 'past simple, past continuous', lessen: ['was-were', 'past-regular', 'past-irregular', 'past-did', 'past-irregular-2', 'past-questions', 'there-was', 'past-continuous', 'past-simple-or-continuous', 'used-to'] },
  { naam: 'Voltooide tijd', engels: 'present perfect', lessen: ['present-perfect', 'present-perfect-not', 'ever-never', 'just-already-yet', 'for-since', 'perfect-or-past'] },
  { naam: 'Toekomst', engels: 'toekomende tijd, future', lessen: ['going-to', 'will', 'present-continuous-future', 'will-or-going-to', 'shall'] },
  { naam: 'To be', engels: 'verb to be', lessen: ['to-be', 'to-be-not', 'to-be-questions', 'short-forms', 'there-is', 'was-were', 'there-was'] },
  { naam: 'Vragen stellen', engels: 'questions, vraagwoorden, wh-questions', lessen: ['to-be-questions', 'present-simple-questions', 'question-words', 'present-continuous-questions', 'much-many', 'past-did', 'past-questions', 'present-perfect-not', 'polite-requests', 'who-questions', 'how-long-which', 'tag-questions'] },
  { naam: 'Ontkenningen', engels: 'negatives', lessen: ['to-be-not', 'present-simple-not', 'present-continuous-questions', 'past-did', 'present-perfect-not', 'dont-have-to', 'something-nothing'] },
  { naam: 'Hulpwerkwoorden', engels: 'modals, modal verbs', lessen: ['can', 'must-have-to', 'could', 'should', 'dont-have-to', 'may-might', 'polite-requests', 'shall'] },
  { naam: 'Werkwoord met to of ing', engels: 'gerund, infinitive', lessen: ['like-ing', 'want-would-like', 'verb-to', 'verb-ing', 'go-swimming', 'to-for-purpose', 'want-someone-to'] },
  { naam: 'Onregelmatige werkwoorden', engels: 'irregular verbs', lessen: ['past-irregular', 'past-irregular-2'] },
  { naam: 'Lidwoorden', engels: 'articles', lessen: ['a-an', 'a-or-the', 'the-or-nothing'] },
  { naam: 'Meervoud', engels: 'plurals', lessen: ['plurals', 'plurals-irregular'] },
  { naam: 'Voornaamwoorden', engels: 'pronouns', lessen: ['pronouns', 'this-that', 'me-him-her', 'one-ones', 'myself-yourself', 'something-nothing'] },
  { naam: 'Van wie iets is', engels: 'bezit, possessives', lessen: ['my-your', 'possessive-s', 'mine-yours', 'possessive-of'] },
  { naam: 'Hoeveelheden', engels: 'telbaar, ontelbaar, quantifiers, countable, uncountable', lessen: ['some-any', 'much-many', 'a-few-a-little', 'too-enough', 'too-much-too-many', 'all-every-both'] },
  { naam: 'Bijvoeglijke naamwoorden', engels: 'adjectives', lessen: ['adjectives', 'bored-boring', 'adjective-order', 'look-like'] },
  { naam: 'Bijwoorden', engels: 'adverbs', lessen: ['always-never', 'adverbs', 'how-often', 'maybe-probably', 'more-slowly', 'really-quite'] },
  { naam: 'Vergelijken', engels: 'trappen van vergelijking, comparatives, superlatives', lessen: ['comparatives', 'superlatives', 'as-as', 'much-bigger', 'more-slowly'] },
  { naam: 'Voorzetsels', engels: 'prepositions', lessen: ['prepositions-place', 'prepositions-time', 'prepositions-movement', 'in-bed-by-bus', 'good-at'] },
  { naam: 'Voegwoorden', engels: 'verbindingswoorden, conjunctions, linking words', lessen: ['and-but-because', 'when-before-after', 'think-hope-say', 'first-then-finally'] },
  { naam: 'Zinnen met if', engels: 'voorwaarde, conditionals', lessen: ['zero-conditional', 'first-conditional'] },
  { naam: 'Lijdende vorm', engels: 'passive', lessen: ['passive-present', 'passive-past'] },
  { naam: 'Bijzinnen', engels: 'betrekkelijke bijzin, relative clauses', lessen: ['who-which-where'] },
  { naam: 'Gebiedende wijs', engels: 'imperative', lessen: ['imperatives'] },
  { naam: 'Woordvolgorde', engels: 'word order', lessen: ['always-never', 'place-before-time', 'adjective-order'] },
  { naam: 'Rangtelwoorden', engels: 'ordinal numbers', lessen: ['first-second-third'] },
];

function startTeacher(overzicht) {
  const lessen = alleLessen(overzicht);

  const uur = new Date().getHours();
  if (uur >= 5 && uur < 12) pak('groet').textContent = 'Goedemorgen';
  else if (uur >= 12 && uur < 18) pak('groet').textContent = 'Goedemiddag';
  else pak('groet').textContent = 'Goedenavond';

  startLesKiezen(overzicht, lessen);
  startOnderwerpen(lessen);
  startLijst(lessen);
}

// ---------- Kies een les voor je klas ----------

function startLesKiezen(overzicht, lessen) {
  let les = lessen.find((l) => l.code === uitAdres('les')) ?? lessen[0];

  function vulKeuzes() {
    pak('kies-les').replaceChildren(...les.niveau.groepen.map((groep) => maak('optgroup', { label: groep.kop },
      ...lessen.filter((l) => l.groep === groep).map((l) => maak('option', { value: l.code }, `${l.nummer}. ${l.titel}`)))));
  }

  function toonLes() {
    pak('kies-niveau').value = les.niveau.id;
    pak('kies-les').value = les.code;
    pak('les-niveau').textContent = les.niveau.naam;
    pak('les-groep').textContent = `Les ${les.nummer}, ${les.groep.kop}`;
    pak('les-titel').textContent = les.titel;
    pak('les-nl').textContent = les.nl;
    pak('les-open').href = les.adres;
  }

  // Onthoud de keuze in het adres. Zo staat dezelfde les er nog als je terugkomt.
  function kies(nieuweLes) {
    les = nieuweLes;
    toonLes();
    history.replaceState(null, '', `?les=${les.code}`);
  }

  pak('kies-niveau').append(...overzicht.map((niveau) => maak('option', { value: niveau.id }, NIVEAUNAAM[niveau.id] ?? niveau.naam)));
  pak('kies-niveau').addEventListener('change', (gebeurtenis) => {
    les = lessen.find((l) => l.niveau.id === gebeurtenis.target.value);
    vulKeuzes();
    kies(les);
  });
  pak('kies-les').addEventListener('change', (gebeurtenis) => kies(lessen.find((l) => l.code === gebeurtenis.target.value)));
  pak('les-kopieer').addEventListener('click', () => kopieerLink(les));

  vulKeuzes();
  toonLes();
}

// ---------- Eén onderwerp, voor elk niveau ----------

function startOnderwerpen(lessen) {
  const zoekLessen = (onderwerp, niveau) => lessen.filter((l) => l.niveau.id === niveau && onderwerp.lessen.includes(l.id));

  // Alleen onderwerpen die op allebei de niveaus bestaan
  const keuzes = GRAMMATICA.filter((onderwerp) => zoekLessen(onderwerp, 'a1').length && zoekLessen(onderwerp, 'a2').length);

  function toon(onderwerp) {
    for (const niveau of ['a1', 'a2']) {
      pak(`lessen-${niveau}`).replaceChildren(...zoekLessen(onderwerp, niveau).map((les) => maak('li', {}, maak('a', { href: les.adres, lang: 'en' }, les.titel, icoon('pijl')))));
    }
  }

  const keuzelijst = pak('kies-onderwerp');
  keuzelijst.append(...keuzes.map((onderwerp) => maak('option', {}, onderwerp.naam)));
  keuzelijst.selectedIndex = Math.max(0, keuzes.findIndex((onderwerp) => onderwerp.naam === 'Verleden tijd'));
  keuzelijst.addEventListener('change', () => toon(keuzes[keuzelijst.selectedIndex]));
  toon(keuzes[keuzelijst.selectedIndex]);
}

// ---------- Alle grammaticalessen: zoeken en kiezen ----------

// Kleine letters, zonder accenten en leestekens. Zo vind je "don't" ook als je "dont" typt.
function schoon(tekst) {
  return ` ${tekst.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()}`;
}

function maakRij(les) {
  const kopie = maak('button', { type: 'button', class: 'kopie', title: 'Kopieer link', 'aria-label': `Kopieer link van ${les.titel}` }, icoon('link'));
  kopie.addEventListener('click', () => kopieerLink(les));

  return maak('li', {},
    maak('span', { class: 'vakje' }, maak('span', { class: 'verborgen' }, 'Les '), `${les.nummer}`),
    maak('a', { href: les.adres }, maak('b', { lang: 'en' }, les.titel), maak('span', {}, les.nl)),
    maak('span', { class: 'waar' }, maak('span', { class: 'niveau' }, les.niveau.naam), les.groep.kop),
    kopie,
    maak('span', { class: 'open', 'aria-hidden': 'true' }, 'Open'));
}

function startLijst(lessen) {
  // Bij elke les: alle woorden waarop je hem kunt vinden
  const zoekwoorden = new Map(lessen.map((les) => [les, schoon([
    les.titel, les.nl, les.id, les.groep.kop, les.groep.engels, les.niveau.naam,
    ...GRAMMATICA.filter((g) => g.lessen.includes(les.id)).flatMap((g) => [g.naam, g.engels]),
  ].join(' '))]));

  let niveau = '';   // leeg is: alle niveaus

  // Een kort woord moet vooraan staan. Anders vind je met "an" ook "want".
  function past(les, woorden) {
    return woorden.every((woord) => zoekwoorden.get(les).includes(woord.length > 3 ? woord : ` ${woord}`));
  }

  function toon(alles = false) {
    const woorden = schoon(pak('zoek').value).trim().split(' ');
    const gevonden = lessen.filter((les) => (!niveau || les.niveau.id === niveau) && past(les, woorden));

    pak('lijst').replaceChildren(...gevonden.slice(0, alles ? undefined : EERST_ZICHTBAAR).map(maakRij));
    pak('gevonden').textContent = gevonden.length ? telLessen(gevonden.length) : 'Geen les gevonden. Probeer een ander woord, zoals vroeger of present perfect.';
    pak('toon-alles').textContent = `Toon alle ${telLessen(gevonden.length)}`;
    pak('toon-alles').hidden = alles || gevonden.length <= EERST_ZICHTBAAR;
  }

  pak('zoek').addEventListener('input', () => toon());
  pak('naar-zoek').addEventListener('click', () => pak('zoek').focus());
  pak('toon-alles').addEventListener('click', () => {
    toon(true);
    pak('lijst').children[EERST_ZICHTBAAR].querySelector('a').focus();   // ga verder bij de eerste nieuwe les
  });
  pak('filter').addEventListener('click', (gebeurtenis) => {
    const knop = gebeurtenis.target.closest('button');
    if (!knop) return;
    niveau = knop.value;
    for (const k of pak('filter').children) k.setAttribute('aria-pressed', k === knop);
    toon();
  });

  toon();
}

// ---------- Een link kopiëren ----------

let briefjeKlok;
function toonBriefje(tekst) {
  pak('briefje').textContent = tekst;
  clearTimeout(briefjeKlok);
  briefjeKlok = setTimeout(() => pak('briefje').replaceChildren(), 7000);
}

async function kopieerLink(les) {
  const link = new URL(les.adres, location.href).href;
  const opEigenComputer = ['127.0.0.1', 'localhost'].includes(location.hostname);
  try {
    await navigator.clipboard.writeText(link);
    toonBriefje(opEigenComputer
      ? 'De link is gekopieerd. Je bent nu aan het testen: deze link werkt alleen op deze computer.'
      : 'De link is gekopieerd. Plak hem in een bericht aan je klas.');
  } catch {
    prompt('Kopieer deze link voor je klas:', link);
  }
}


// ==================== STUDENT HUB ====================

// De foto in het grote vak
const HOOFDFOTO = { a1: 'londen', a2: 'universiteit' };

async function startStudent(overzicht) {
  const niveau = overzicht.find((n) => n.id === uitAdres('niveau')) ?? overzicht[0];
  const lessen = alleLessen([niveau]);
  document.querySelector(`.schakel [data-niveau="${niveau.id}"]`).setAttribute('aria-current', 'true');

  // Alle onderwerpen, met een foto. Een klik gaat naar dat onderwerp op de pagina van het niveau.
  pak('aantal').textContent = `Grammatica op niveau ${niveau.naam}: ${telLessen(lessen.length)}`;
  pak('onderwerpen').replaceChildren(...niveau.groepen.map((groep) => maak('li', {},
    maak('a', { href: `${niveau.id}.html#${groep.id}` },
      maak('img', { src: `fotos/${niveau.id}-${groep.id}.webp`, alt: '', width: 720, height: 480, loading: 'lazy' }),
      maak('b', {}, groep.kop),
      maak('span', {}, telLessen(groep.lessen.length))))));

  // Het grote vak: de eerste les van dit niveau
  const les = lessen[0];
  pak('les-nummer').textContent = `Begin hier: les 1 van ${lessen.length}`;
  pak('les-titel').textContent = les.titel;
  pak('les-nl').textContent = les.nl;
  pak('les-open').href = les.adres;
  pak('les-foto').src = `fotos/${HOOFDFOTO[niveau.id]}.webp`;

  // De haltes: eerst de uitleg, dan elke oefening. Hoeveel het er zijn, staat in de les zelf.
  const { oefeningen } = await haal(`lessen/${les.code}.json`);
  pak('stops').replaceChildren(
    maak('li', {}, maak('a', { href: `${les.adres}#uitleg` }, icoon('uitleg'), maak('span', { class: 'verborgen' }, 'Uitleg'))),
    ...oefeningen.map((oefening, i) => maak('li', {},
      maak('a', { href: `${les.adres}#oefening-${i + 1}` }, maak('span', { class: 'verborgen' }, 'Oefening '), `${i + 1}`))));
  pak('les-stappen').textContent = `Eerst uitleg, dan ${oefeningen.length} oefeningen`;
}


// ==================== HET MENU OP EEN TELEFOON (TEACHER HUB) ====================

function startMenu() {
  const zijmenu = pak('menu');
  const rest = document.querySelectorAll('.telkop, .vlak');

  function zetMenu(open) {
    document.body.classList.toggle('menu-open', open);
    pak('menu-open').setAttribute('aria-expanded', open);
    for (const deel of rest) deel.inert = open;   // de rest van de pagina doet even niet mee
  }

  pak('menu-open').addEventListener('click', () => { zetMenu(true); pak('menu-dicht').focus(); });
  pak('menu-dicht').addEventListener('click', () => { zetMenu(false); pak('menu-open').focus(); });
  pak('gordijn').addEventListener('click', () => zetMenu(false));
  zijmenu.addEventListener('click', (gebeurtenis) => { if (gebeurtenis.target.closest('a')) zetMenu(false); });
  document.addEventListener('keydown', (gebeurtenis) => {
    if (gebeurtenis.key !== 'Escape' || !document.body.classList.contains('menu-open')) return;
    zetMenu(false);
    pak('menu-open').focus();
  });
  // Wordt het scherm groter, zoals bij draaien? Dan staat het menu vanzelf vast in beeld.
  matchMedia('(min-width: 62rem)').addEventListener('change', () => zetMenu(false));
}


// ==================== START ====================

if (document.body.dataset.hub === 'teacher') {
  startMenu();
  begin(startTeacher);
} else {
  begin(startStudent);
}
