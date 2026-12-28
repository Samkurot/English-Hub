'use strict';

// English Hub: de twee dashboards, teacher.html en student.html,
// en de pagina's powerpoints.html en werkbladen.html.
// De twee generators en de leespagina's gebruiken ook de hulpjes en het menu uit dit bestand.
//
// Zo werken de bestanden samen:
//   de HTML zegt WAT er op de pagina staat,
//   de CSS zegt HOE het eruitziet,
//   dit bestand haalt de lessen op en laat de knoppen WERKEN.
//
// Alle lessen staan in lessen/overzicht.json.
// De hulpjes maak(), alleLessen(), maakRij() en begin() komen uit js/hulp.js.
// De lijst met onderwerpen (GRAMMATICA) komt uit js/onderwerpen.js.


// ==================== HULPJES ====================

// Pakt een stukje van de pagina met zijn id.
const pak = (id) => document.getElementById(id);

// Haalt iets uit het adres, bijvoorbeeld a2 uit student.html?niveau=a2
const uitAdres = (naam) => new URLSearchParams(location.search).get(naam);

// Laat bij een groepje knoppen zien welke je hebt gekozen.
function kiesKnop(groep, waarde) {
  for (const knop of groep.children) knop.setAttribute('aria-pressed', knop.value === waarde);
}

// Vult een keuzelijst met lessen, netjes per onderwerp.
function vulLessen(keuzelijst, lessen) {
  const groepen = [...new Set(lessen.map((les) => les.groep))];
  keuzelijst.replaceChildren(...groepen.map((groep) => maak('optgroup', { label: groep.kop },
    ...lessen.filter((les) => les.groep === groep).map((les) => maak('option', { value: les.code }, `${les.nummer}. ${les.titel}`)))));
}


// ==================== TEACHER HUB ====================

const NIVEAUNAAM = { a1: 'Pre-A1 en A1', a2: 'A2', b1: 'B1', b2: 'B2' };
const EERST_ZICHTBAAR = 6;   // zoveel lessen staan er in de lijst, tot je op "Toon alle" klikt

// Welke lessen horen bij welk stuk grammatica? Dat staat in js/onderwerpen.js.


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

  const vulKeuzes = () => vulLessen(pak('kies-les'), lessen.filter((l) => l.niveau === les.niveau));

  function toonLes() {
    pak('kies-niveau').value = les.niveau.id;
    pak('kies-les').value = les.code;
    pak('les-niveau').textContent = les.niveau.naam;
    pak('les-nummer').textContent = `Les ${les.nummer} van ${lessen.filter((l) => l.niveau === les.niveau).length}`;
    pak('les-titel').textContent = les.titel;
    pak('les-nl').textContent = les.nl;
    pak('les-voorbeeld').textContent = les.voorbeeld;
    pak('les-open').href = les.adres;
    pak('les-powerpoint').href = powerpoint(les);
    pak('les-powerpoint').download = bestandsnaam(les, '.pptx');
    pak('les-werkbladen').href = `werkbladen.html?les=${les.code}`;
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

  // Alleen onderwerpen die op twee of meer niveaus bestaan
  const niveaus = Object.keys(NIVEAUNAAM);
  const keuzes = GRAMMATICA.filter((onderwerp) => niveaus.filter((niveau) => zoekLessen(onderwerp, niveau).length).length > 1);

  function toon(onderwerp) {
    for (const niveau of niveaus) {
      const rijen = zoekLessen(onderwerp, niveau).map((les) => maak('li', {}, maak('a', { href: les.adres, lang: 'en' }, les.titel, icoon('pijl'))));
      if (rijen.length === 0) rijen.push(maak('li', { class: 'geen' }, 'Geen les op dit niveau'));
      pak(`lessen-${niveau}`).replaceChildren(...rijen);
    }
  }

  const keuzelijst = pak('kies-onderwerp');
  keuzelijst.append(...keuzes.map((onderwerp) => maak('option', {}, `${onderwerp.naam} (${onderwerp.nl})`)));
  keuzelijst.selectedIndex = Math.max(0, keuzes.findIndex((onderwerp) => onderwerp.naam === 'Past tenses'));
  keuzelijst.addEventListener('change', () => toon(keuzes[keuzelijst.selectedIndex]));
  toon(keuzes[keuzelijst.selectedIndex]);
}

// ---------- Alle grammaticalessen: zoeken en kiezen ----------

// Kleine letters, zonder accenten en leestekens. Zo vind je "don't" ook als je "dont" typt.
function schoon(tekst) {
  return ` ${tekst.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()}`;
}

// Een rij in de lijst: de les met zijn niveau, een voorbeeld en een knop om de link te kopiëren
function maakLesrij(les) {
  const kopie = maak('button', { type: 'button', class: 'kopie', title: 'Kopieer link', 'aria-label': `Kopieer link van ${les.titel}` }, icoon('link'));
  kopie.addEventListener('click', () => kopieerLink(les));

  return maakRij(les,
    [maak('span', { class: 'niveau' }, les.niveau.naam), maak('span', { lang: 'en' }, les.voorbeeld)],
    kopie,
    maak('span', { class: 'open', 'aria-hidden': 'true' }, 'Open'));
}

// Maakt een zoeker. Die geeft de lessen terug die passen bij wat je typt.
function maakZoeker(lessen) {
  // Bij elke les: alle woorden waarop je hem kunt vinden
  const zoekwoorden = new Map(lessen.map((les) => [les, schoon([
    les.titel, les.nl, les.voorbeeld, les.id, les.niveau.naam,
    ...GRAMMATICA.filter((g) => g.lessen.includes(les.id)).flatMap((g) => [g.naam, g.nl, g.zoek]),
  ].join(' '))]));

  // Een kort woord moet vooraan staan. Anders vind je met "an" ook "want".
  return (tekst) => {
    const woorden = schoon(tekst).trim().split(' ');
    return lessen.filter((les) => woorden.every((woord) => zoekwoorden.get(les).includes(woord.length > 3 ? woord : ` ${woord}`)));
  };
}

function startLijst(lessen) {
  const zoek = maakZoeker(lessen);
  let niveau = '';   // leeg is: alle niveaus

  function toon(alles = false) {
    const gevonden = zoek(pak('zoek').value).filter((les) => !niveau || les.niveau.id === niveau);

    pak('lijst').replaceChildren(...gevonden.slice(0, alles ? undefined : EERST_ZICHTBAAR).map(maakLesrij));
    pak('gevonden').textContent = gevonden.length ? telLessen(gevonden.length) : 'Geen les gevonden. Probeer een ander woord, zoals past simple of voorzetsels.';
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
    kiesKnop(pak('filter'), niveau);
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



// ==================== KIEZEN OP NIVEAU EN ONDERWERP ====================
// De pagina's PowerPoints en Werkbladen werken hetzelfde: zoeken, een niveau kiezen en een onderwerp kiezen.
// Alleen het kaartje is anders. Daarom geef je mee hoe je een kaartje maakt, en hoe je telt.

// Een onderwerp, zoals Past simple, met alle kaartjes die erbij horen
function maakDeckgroep(groep, lessen, { maakKaart, tel, vorm }) {
  const { niveau } = lessen[0];
  return maak('section', { class: 'deckgroep' },
    maak('div', { class: 'kaartkop' },
      maak('div', {},
        maak('h2', {}, maak('span', { class: 'stap' }, `${niveau.naam} stap ${niveau.groepen.indexOf(groep) + 1}`), maak('span', { lang: 'en' }, groep.kop)),
        maak('p', { class: 'zacht' }, groep.nl)),
      maak('p', { class: 'zacht' }, tel(lessen.length))),
    maak('ul', { class: vorm }, ...lessen.map(maakKaart)));
}

function startKiezer(overzicht, soort) {
  const zoek = maakZoeker(alleLessen(overzicht));
  let niveau = overzicht.find((n) => n.id === uitAdres('niveau')) ?? overzicht[0];   // null is: alle niveaus
  const keuze = pak('kies-onderwerp');

  // De keuzelijst met de onderwerpen van dit niveau
  function vulOnderwerpen() {
    keuze.replaceChildren(maak('option', { value: '' }, 'Alle onderwerpen'),
      ...(niveau?.groepen ?? []).map((groep, i) => maak('option', { value: groep.id }, `${i + 1}. ${groep.kop}`)));
    keuze.disabled = !niveau;
  }

  function toon() {
    const gevonden = zoek(pak('zoek').value).filter((les) => (!niveau || les.niveau === niveau) && (!keuze.value || les.groep.id === keuze.value));
    const groepen = [...new Set(gevonden.map((les) => les.groep))];
    pak('decks').replaceChildren(...groepen.map((groep) => maakDeckgroep(groep, gevonden.filter((les) => les.groep === groep), soort)));

    if (gevonden.length) pak('gevonden').textContent = soort.tel(gevonden.length);
    else if (niveau) pak('gevonden').textContent = `Niets gevonden bij ${niveau.naam}. Klik op Alles om op elk niveau te zoeken.`;
    else pak('gevonden').textContent = 'Niets gevonden. Probeer een ander woord, zoals past simple of voorzetsels.';
  }

  pak('filter').addEventListener('click', (gebeurtenis) => {
    const knop = gebeurtenis.target.closest('button');
    if (!knop) return;
    niveau = overzicht.find((n) => n.id === knop.value) ?? null;
    kiesKnop(pak('filter'), knop.value);
    vulOnderwerpen();
    history.replaceState(null, '', niveau ? `?niveau=${niveau.id}` : location.pathname);   // onthoud de keuze in het adres
    toon();
  });
  keuze.addEventListener('change', toon);
  pak('zoek').addEventListener('input', toon);
  pak('naar-zoek').addEventListener('click', () => pak('zoek').focus());

  kiesKnop(pak('filter'), niveau.id);
  vulOnderwerpen();
  toon();
}

// Zo heet een bestand in je map Downloads: "A1 les 1 - To be.pptx".
// Tekens die niet in een bestandsnaam mogen, zoals : en ?, gaan eruit.
const bestandsnaam = (les, einde) => `${les.niveau.naam} les ${les.nummer} - ${les.titel.replace(/[\\/:*?"<>|…]/g, '').replace(/ +/g, ' ').trim()}${einde}`;


// ==================== POWERPOINTS (powerpoints.html) ====================
// Bij elke les hoort een PowerPoint: powerpoints/a1/to-be.pptx.
// Het plaatje heeft dezelfde naam: powerpoints/a1/to-be.webp.

const powerpoint = (les) => `powerpoints/${les.niveau.id}/${les.id}.pptx`;

const telPowerpoints = (aantal) => `${aantal} ${aantal === 1 ? 'PowerPoint' : 'PowerPoints'}`;

// Een kaartje met een voorbeeld van de dia's. Een klik haalt het bestand op.
function maakDeck(les) {
  return maak('li', {}, maak('a', { class: 'deck', href: powerpoint(les), download: bestandsnaam(les, '.pptx') },
    maak('img', { src: powerpoint(les).replace('.pptx', '.webp'), alt: '', width: 480, height: 270, loading: 'lazy' }),
    maak('span', { class: 'naam' },
      maak('b', { lang: 'en' }, les.titel),
      maak('span', {}, les.nl)),
    maak('span', { class: 'haal' }, icoon('download'), 'Download')));
}

function startPowerpoints(overzicht) {
  startKiezer(overzicht, { maakKaart: maakDeck, tel: telPowerpoints, vorm: 'decks' });
}


// ==================== WERKBLADEN (werkbladen.html) ====================
// Bij elke les horen 15 werkbladen: werkbladen/a1/to-be/07-woordzoeker.pdf.
// In dezelfde map staat ook één bestand met alles erin: alle-werkbladen.pdf.
// Het voorbeeldplaatje hoort bij de soort: werkbladen/voorbeeld-07.webp.

const WERKBLADEN = [
  { kop: 'Leren en oefenen', bladen: [
    { bestand: '01-regelkaart', naam: 'Regelkaart', kort: 'De regels op één blad' },
    { bestand: '02-kies', naam: 'Kies het goede antwoord', kort: 'Meerkeuzevragen' },
    { bestand: '03-vul-in', naam: 'Vul in', kort: 'Zelf het goede woord schrijven' },
    { bestand: '04-zinnen-bouwen', naam: 'Zinnen bouwen', kort: 'Woorden op volgorde zetten' },
    { bestand: '05-zoek-de-fout', naam: 'Zoek de fout', kort: 'Fouten vinden en verbeteren' },
    { bestand: '06-verbind', naam: 'Verbind de zinnen', kort: 'Engels en Nederlands bij elkaar' },
  ] },
  { kop: 'Puzzels', bladen: [
    { bestand: '07-woordzoeker', naam: 'Woordzoeker', kort: 'Woorden zoeken in een rooster' },
    { bestand: '08-kruiswoordpuzzel', naam: 'Kruiswoordpuzzel', kort: 'Puzzel met Engelse woorden' },
    { bestand: '09-geheime-code', naam: 'Geheime code', kort: 'De antwoorden maken een boodschap' },
    { bestand: '10-verborgen-tekening', naam: 'Verborgen tekening', kort: 'Kleuren met de goede antwoorden' },
    { bestand: '11-doolhof', naam: 'Doolhof', kort: 'Vind de weg met goede antwoorden' },
  ] },
  { kop: 'Spellen en praten', bladen: [
    { bestand: '12-domino', naam: 'Domino', kort: 'Knippen en aan elkaar leggen' },
    { bestand: '13-bordspel', naam: 'Bordspel', kort: 'Spel met een dobbelsteen' },
    { bestand: '14-bingo', naam: 'Bingo', kort: 'Spel voor de hele klas' },
    { bestand: '15-praat-en-schrijf', naam: 'Praat en schrijf', kort: 'Zelf praten en schrijven' },
  ] },
];

const werkblad = (les, bestand) => `werkbladen/${les.niveau.id}/${les.id}/${bestand}.pdf`;
const nummerVan = (blad) => blad.bestand.slice(0, 2);   // "07" uit "07-woordzoeker"

const maakVoorbeeld = (blad) => maak('img', { src: `werkbladen/voorbeeld-${nummerVan(blad)}.webp`, alt: '', width: 480, height: 679, loading: 'lazy' });

// Een kaartje met de naam van de les. Een klik gaat naar de 15 werkbladen van die les.
function maakLeskaart(les) {
  return maak('li', {}, maak('a', { class: 'leskaart', href: `werkbladen.html?les=${les.code}` },
    maak('span', { class: 'vakje' }, maak('span', { class: 'verborgen' }, 'Les '), `${les.nummer}`),
    maak('span', {},
      maak('b', { lang: 'en' }, les.titel),
      maak('span', {}, les.nl)),
    icoon('pijl')));
}

// Een kaartje met één werkblad: bekijken of downloaden
function maakBlad(les, blad) {
  const adres = werkblad(les, blad.bestand);
  const erachter = () => maak('span', { class: 'verborgen' }, ` ${blad.naam}`);
  return maak('li', { class: 'blad' },
    maakVoorbeeld(blad),
    maak('div', {},
      maak('h3', {}, `${Number(nummerVan(blad))}. ${blad.naam}`),
      maak('p', {}, blad.kort),
      maak('div', { class: 'acties' },
        maak('a', { class: 'link', href: adres, download: bestandsnaam(les, ` - ${nummerVan(blad)} ${blad.naam}.pdf`) }, icoon('download'), 'Download', erachter()),
        maak('a', { class: 'link', href: adres, target: '_blank' }, 'Bekijk', erachter()))));
}

function toonWerkbladen(les, aantal) {
  document.title = `Werkbladen ${les.titel} - English Hub`;
  pak('terug').href = `werkbladen.html?niveau=${les.niveau.id}`;
  pak('les-titel').textContent = les.titel;
  pak('les-nl').textContent = les.nl;
  pak('les-niveau').textContent = les.niveau.naam;
  pak('les-nummer').textContent = `Les ${les.nummer} van ${aantal}`;
  pak('les-open').href = les.adres;
  pak('les-powerpoint').href = powerpoint(les);
  pak('les-powerpoint').download = bestandsnaam(les, '.pptx');
  pak('les-generator').href = `generator.html?les=${les.code}`;

  pak('pakket-download').href = werkblad(les, 'alle-werkbladen');
  pak('pakket-download').download = bestandsnaam(les, ' - alle werkbladen.pdf');
  pak('pakket-bekijk').href = werkblad(les, 'alle-werkbladen');

  pak('bladen').replaceChildren(...WERKBLADEN.map((groep) => maak('section', { class: 'kaart' },
    maak('h2', {}, groep.kop),
    maak('ul', { class: 'bladen' }, ...groep.bladen.map((blad) => maakBlad(les, blad))))));
}

function startWerkbladen(overzicht) {
  const lessen = alleLessen(overzicht);
  const les = lessen.find((l) => l.code === uitAdres('les'));

  if (les) {
    toonWerkbladen(les, lessen.filter((l) => l.niveau === les.niveau).length);
    pak('een-les').hidden = false;
    return;
  }

  pak('soorten').replaceChildren(...WERKBLADEN.flatMap((groep) => groep.bladen).map((blad) => maak('li', {},
    maakVoorbeeld(blad),
    maak('b', {}, blad.naam))));
  startKiezer(overzicht, { maakKaart: maakLeskaart, tel: telLessen, vorm: 'decks lessen' });
  pak('alle-lessen').hidden = false;
}


// ==================== STUDENT HUB ====================

// De foto in het grote vak
const HOOFDFOTO = { a1: 'londen', a2: 'universiteit', b1: 'vuurtoren', b2: 'berg' };

async function startStudent(overzicht) {
  const niveau = overzicht.find((n) => n.id === uitAdres('niveau')) ?? overzicht[0];
  const lessen = alleLessen([niveau]);
  document.querySelector(`.schakel [data-niveau="${niveau.id}"]`).setAttribute('aria-current', 'true');
  for (const link of document.querySelectorAll('[data-grammatica]')) link.href = `${niveau.id}.html`;
  for (const link of document.querySelectorAll('[data-lezen]')) link.href = `lezen.html?niveau=${niveau.id}`;
  for (const link of document.querySelectorAll('[data-schrijven]')) link.href = `schrijven.html?niveau=${niveau.id}`;

  // Alle onderwerpen, met een foto. Een klik gaat naar dat onderwerp op de pagina Grammatica.
  pak('aantal').textContent = `Grammatica op niveau ${niveau.naam}: ${telLessen(lessen.length)}`;
  pak('onderwerpen').replaceChildren(...niveau.groepen.map((groep) => maak('li', {},
    maak('a', { href: `${niveau.id}.html#${groep.id}` },
      maak('img', { src: `fotos/${niveau.id}-${groep.id}.webp`, alt: '', width: 720, height: 480, loading: 'lazy' }),
      maak('span', { class: 'naam' },
        maak('b', { lang: 'en' }, groep.kop),
        maak('span', {}, groep.nl),
        maak('span', {}, telLessen(groep.lessen.length)))))));

  // Het grote vak: de eerste les van dit niveau
  const les = lessen[0];
  pak('les-nummer').textContent = `Begin hier: les 1 van ${lessen.length}`;
  pak('les-titel').textContent = les.titel;
  pak('les-nl').textContent = les.nl;
  pak('les-voorbeeld').textContent = les.voorbeeld;
  pak('les-open').href = les.adres;
  pak('les-foto').src = `fotos/${HOOFDFOTO[niveau.id]}.webp`;

  // De haltes: eerst de uitleg, dan elke oefening. Hoeveel het er zijn, staat in de les zelf.
  const { oefeningen } = await haal(`lessen/${les.code}.json`);
  pak('stops').replaceChildren(
    maak('li', {}, maak('a', { href: `${les.adres}#uitleg` }, icoon('uitleg'), maak('span', { class: 'verborgen' }, 'Uitleg'))),
    ...oefeningen.map((oefening, i) => maak('li', {},
      maak('a', { href: `${les.adres}#oefening-${i + 1}` }, maak('span', { class: 'verborgen' }, 'Oefening '), `${i + 1}`))));
  pak('les-stappen').textContent = `Eerst uitleg, dan ${oefeningen.length} oefeningen van ${oefeningen[0].slides.length} slides`;
}


// ==================== HET MENU OP EEN TELEFOON (ALLE PAGINA'S VAN DE TEACHER HUB) ====================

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

const { hub } = document.body.dataset;   // staat in de HTML: <body data-hub="teacher">
if (pak('menu')) startMenu();   // de Teacher Hub heeft een menu dat open kan schuiven
const start = { teacher: startTeacher, powerpoints: startPowerpoints, werkbladen: startWerkbladen, student: startStudent }[hub];
if (start) begin(start);   // de generators en de leespagina's starten zelf: js/generator.js, js/tekstgenerator.js en js/lezen.js
