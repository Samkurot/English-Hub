'use strict';

// English Hub: een leesles, in zes stappen.
// Adres van een les: leesles.html?thema=usa/martin-luther-king-day&niveau=b1
// Adres van een tekst uit de tekstgenerator: leesles.html?tekst=A2-R1-7KQ2M9
// Achter # staat de stap: #start, #vooraf, #lezen, #deel-1 (de vragen), #mening of #uitslag.
// De hulpjes maak(), icoon() en begin() komen uit js/hulp.js. De rest komt uit js/leeshulp.js.
// Er wordt niets opgeslagen. Wie de pagina sluit, begint later opnieuw.

const STAPPEN = [['start', 'Start'], ['vooraf', 'Vooraf'], ['lezen', 'Lezen'], ['vragen', 'Vragen'], ['mening', 'Mening'], ['uitslag', 'Uitslag']];
const breedScherm = matchMedia('(min-width: 62rem)');
const rustig = matchMedia('(prefers-reduced-motion: reduce)');

let les;      // de inhoud van het lesbestand
let thema;    // het thema in het overzicht: titel, datum en foto. Een tekst uit de generator heeft hier ook een code.
let waar;     // wat er boven de titel staat, zoals "Windrush Day · United Kingdom"
let kopfoto;  // de foto bovenaan
let fotos;
let eersteScore;               // de punten van de eerste keer
const schermen = new Map();    // stappen die al open waren. Ga je terug? Dan staan je antwoorden er nog.
const gezien = new Set();      // stappen waar je al was
const vooraf = {};             // wat je koos bij de voorspelling en de stelling


// ==================== HULPJES ====================

const scherm = (...kinderen) => maak('div', { class: 'scherm' }, ...kinderen);
const eersteOpen = (na = 0) => les.delen.find((deel) => !deel.klaar && deel.nr > na) ?? les.delen.find((deel) => !deel.klaar);
const allesKlaar = () => !eersteOpen();

function knop(tekst, stijl, bijKlik) {
  const element = maak('button', { type: 'button', class: stijl }, ...[].concat(tekst));
  element.addEventListener('click', bijKlik);
  return element;
}

// De knop onderaan een stap, die naar de volgende stap gaat
const verder = (tekst, naar) => maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: `#${naar}` }, tekst, icoon('pijl')));

// Maakt een rijtje met keuzes. Je kunt er één kiezen, met de muis of met de pijltjes op je toetsenbord.
// opties: teksten, of alleen letters. Bij elke klik krijgt bijKeuze het nummer van de keuze.
let groepNummer = 0;
function maakKeuzes(opties, { label, stijl = '', letters = false, taal = 'en', gekozen, bijKeuze }) {
  const naam = `groep-${++groepNummer}`;
  return maak('div', { class: `keuzerij ${stijl}`, role: 'radiogroup', 'aria-labelledby': label }, ...opties.map((optie, i) => {
    const rondje = maak('input', { type: 'radio', name: naam, value: i, ...(gekozen === i && { checked: '' }) });
    rondje.addEventListener('change', () => bijKeuze(i));
    return maak('label', { class: 'keuze' }, rondje,
      ...(letters ? [maak('span', { class: 'letter', 'aria-hidden': 'true' }, LETTERS[i])] : []),
      maak('span', { class: 'optie', lang: taal }, optie));
  }));
}

// Kijkt of een antwoord goed is. Hoofdletters en een punt aan het einde maken niet uit.
const kaal = (tekst) => String(tekst).trim().toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').replace(/[.!]$/, '');
const isGoed = (vraag) => (Array.isArray(vraag.goed) ? vraag.goed.some((goed) => kaal(goed) === kaal(vraag.antwoord)) : vraag.antwoord === vraag.goed);
const isIngevuld = (vraag) => vraag.antwoord !== undefined && vraag.antwoord !== '';
const behaald = (deel) => tel(deel.vragen, (vraag) => (deel.klaar && isGoed(vraag) ? deel.punt : 0));


// ==================== STAP 1: START ====================

function maakStart() {
  const gegevens = thema.lessen[les.niveau];
  const examen = les.delen.filter((deel) => deel.examen);
  const eerste = maak('a', { class: 'knop', href: '#vooraf' }, 'Begin');

  return scherm(
    maak('section', { class: 'lesvak donker' },
      maak('div', {},
        maak('span', { class: 'niveau' }, les.niveau.toUpperCase()), maak('span', { lang: 'en' }, waar),
        maak('h1', { lang: 'en' }, les.titel),
        maak('p', { lang: les.taal }, les.intro),
        maak('div', { class: 'knoppen' }, eerste)),
      maak('img', { src: kopfoto.src, alt: '', style: `object-position: ${kopfoto.midden}` })),
    maak('div', { class: 'naast-elkaar' },
      maak('section', { class: 'kaart' },
        maak('h2', {}, 'Dit ga je leren'),
        maak('ul', { class: 'punten', lang: les.taal }, ...les.doelen.map((doel) => maak('li', {}, doel)))),
      maak('section', { class: 'kaart' },
        maak('h2', {}, thema.code ? 'Over deze tekst' : 'Over deze dag'),
        maak('ul', { class: 'punten' },
          ...(thema.code
            ? [maak('li', {}, `Onderwerp: ${thema.nl}`), maak('li', {}, 'Soort tekst: ', maak('span', { lang: les.taal }, thema.genre))]
            : [maak('li', {}, `Wanneer: ${thema.wanneer}`), maak('li', {}, thema.vrij)]),
          maak('li', {}, `Hoofdtekst: ${gegevens.woorden} woorden, ongeveer ${gegevens.minuten} ${gegevens.minuten === 1 ? 'minuut' : 'minuten'} lezen`),
          maak('li', {}, `${les.aantal} vragen, samen ${les.punten} punten`),
          ...(thema.code ? [maak('li', {}, `Code van deze tekst: ${thema.code}`)] : [])))),
    maak('section', { class: 'kaart' },
      maak('h2', {}, 'De opdrachten'),
      maak('ol', { class: 'delenlijst' }, ...les.delen.map((deel) => maak('li', {},
        maak('span', { lang: les.taal }, kopVan(deel, les)),
        maak('span', { class: 'zacht' }, `${deel.vragen.length} vragen · ${telPunten(deel.vragen.length * deel.punt)}`)))),
      ...(examen.length ? [
        maak('p', { class: 'klein' }, examenUitleg(les)),
        maak('p', { class: 'klein' }, EXAMEN)] : [])));
}


// ==================== STAP 2: VOORAF ====================

function maakVooraf() {
  return scherm(
    maak('div', { class: 'schermkop' }, maak('h1', {}, 'Voordat je gaat lezen'), maak('p', {}, `${les.voor.length} korte opdrachten. Je krijgt hier geen punten voor.`)),
    ...les.voor.map((opdracht, i) => maak('section', { class: 'kaart voorkaart' },
      maak('span', { class: 'nummer', 'aria-hidden': 'true' }, `${i + 1}`),
      maak('div', {},
        maak('h2', { lang: les.taal }, opdracht.kop),
        maak('p', { id: `vooraf-${i}`, lang: les.taal }, ...metTaal(opdracht.tekst, les.taal)),
        ...VOOR[opdracht.soort](opdracht, `vooraf-${i}`)))),
    verder('Naar de tekst', 'lezen'));
}

// Elke soort opdracht heeft een eigen vorm
const VOOR = {
  // Kijken en denken: bij de foto van de hoofdtekst
  denk: () => [maakFoto(fotos[les.teksten.main.foto], les.teksten.main.foto)],

  // Woorden en betekenissen bij elkaar zoeken
  koppel: ({ paren }) => {
    const betekenissen = paren.map((paar) => paar[1]).sort((a, b) => a.localeCompare(b));
    const melding = maak('p', { class: 'melding', role: 'status' });
    const rijen = paren.map(([woord, betekenis]) => {
      const lijst = maak('select', { 'aria-label': `Betekenis van ${woord}`, autocomplete: 'off', lang: les.uitlegtaal },
        maak('option', { value: '' }, 'Kies'), ...betekenissen.map((b) => maak('option', { value: b }, b)));
      const teken = maak('span', { class: 'oordeel' });
      const rij = maak('li', {}, maak('b', { lang: 'en' }, woord), lijst, teken);
      lijst.addEventListener('change', () => {
        const goed = lijst.value === betekenis;
        rij.className = lijst.value ? (goed ? 'is-goed' : 'is-fout') : '';
        teken.textContent = lijst.value ? (goed ? 'Goed' : 'Nog niet') : '';
        const klaar = rijen.filter((r) => r.className === 'is-goed').length;
        melding.textContent = klaar === paren.length ? 'Alle woorden zijn goed.' : '';
      });
      return rij;
    });
    return [maak('ul', { class: 'koppels' }, ...rijen), melding];
  },

  // Voorspellen: na het lezen komt je keuze terug
  voorspel: ({ opties }, label) => [
    maakKeuzes(opties, { label, stijl: 'onder-elkaar', taal: les.taal, bijKeuze: (i) => { vooraf.voorspelling = opties[i]; toonVoorspelling(); } }),
    maak('p', { class: 'klein' }, 'Na het lezen zie je of je idee klopt.')],

  // Een stelling: aan het einde komt je keuze terug
  stelling: ({ opties }, label) => [
    maakKeuzes(opties, { label, stijl: 'kort', taal: les.taal, bijKeuze: (i) => { vooraf.stelling = opties[i]; toonStelling(); } }),
    maak('p', { class: 'klein' }, 'Hier is geen goed of fout antwoord.')],
};


// ==================== STAP 3: LEZEN ====================

function maakLezen() {
  const voorspel = les.voor.find((opdracht) => opdracht.soort === 'voorspel');
  return scherm(
    maak('h1', { class: 'verborgen' }, 'Lees de tekst'),
    maak('div', { class: 'leesblad' }, maakTekst(les.teksten.main, les, { fotos })),
    maak('section', { class: 'kaart voorspeld' },
      maak('h2', {}, 'Klopte je idee?'),
      maak('p', { id: 'voorspelling' }),
      maak('p', { lang: les.taal }, ...metTaal(voorspel.terug, les.taal))),
    verder('Naar de vragen', `deel-${(eersteOpen() ?? les.delen[0]).nr}`));
}

// Zet je voorspelling bij de tekst. Koos je nog niets? Dan staat dat er.
function toonVoorspelling() {
  const plek = schermen.get('lezen')?.querySelector('#voorspelling');
  plek?.replaceChildren(...(vooraf.voorspelling ? ['Jij dacht: ', maak('b', { lang: les.taal }, vooraf.voorspelling)] : ['Je hebt vooraf niets gekozen. Dat is niet erg.']));
}


// ==================== STAP 4: DE VRAGEN ====================

function maakDeel(deel) {
  const tekst = les.teksten[deel.tekst];
  const eigenTekst = deel.tekst === 'main';
  const inTekst = deel.soort === 'gaten';   // de vragen staan in de tekst zelf
  const melding = maak('p', { class: 'melding', role: 'status' });
  const score = maak('div', { class: 'score', tabindex: '-1' });
  deel.melding = melding;
  deel.score = score;

  // De tekst. Bij een tekst met gaten staat er op elke plek een vak of een leeg stuk.
  const maakGat = inTekst ? (n) => maakInvulgat(deel, deel.vragen[n - 1]) : (n) => maakZingat(deel, deel.vragen[n - 1]);
  const artikel = maakTekst(tekst, les, { fotos, foto: !eigenTekst, ...(['gaten', 'zinnen'].includes(deel.soort) && { maakGat }) });
  deel.artikel = artikel;

  const kijkNaKnop = knop('Kijk dit deel na', 'knop', () => kijkNa(deel));
  deel.knop = kijkNaKnop;

  const vraagkant = maak('section', { class: 'vraagkant', 'aria-label': 'De vragen' },
    maak('p', { class: 'opdracht', lang: les.taal }, deel.opdracht),
    maak('p', { class: 'leestip', lang: les.taal }, maak('b', {}, 'Tip'), ' ', ...metTaal(deel.tip, les.taal)),
    ...(deel.zinnen ? [maak('ol', { class: 'zinnenlijst', lang: 'en' }, ...deel.zinnen.map((zin, i) => maak('li', {}, maak('span', { class: 'letter' }, LETTERS[i]), zin)))] : []),
    ...(deel.bank ? [maak('ul', { class: 'bank', 'aria-label': 'De woorden', lang: 'en' }, ...deel.bank.map((woord) => maak('li', {}, woord)))] : []),
    ...(inTekst ? [artikel] : []),
    maak('ol', { class: 'vragenlijst' }, ...deel.vragen.map((vraag) => maakVraag(deel, vraag))),
    maak('div', { class: 'onderaan' }, melding, maak('div', { class: 'knoppen' }, kijkNaKnop), score));
  const tekstkant = inTekst ? null : maak('section', { class: 'tekstkant', 'aria-label': 'De tekst', tabindex: '0' }, artikel);

  const vlak = maak('div', { class: `leesvlak ${inTekst ? 'een' : 'twee'}`, 'data-kant': eigenTekst || inTekst ? 'vragen' : 'tekst' }, ...(tekstkant ? [tekstkant] : []), vraagkant);
  deel.vlak = vlak;
  const wissel = inTekst ? null : maak('div', { class: 'schakel wissel', role: 'group', 'aria-label': 'Laat de tekst of de vragen zien' },
    ...[['tekst', 'Tekst'], ['vragen', 'Vragen']].map(([kant, naam]) => knop(naam, '', () => zetKant(deel, kant))));
  deel.wissel = wissel;

  const element = scherm(
    maak('div', { class: 'schermkop' },
      maak('p', { class: 'waar' }, maak('span', { class: 'niveau' }, les.niveau.toUpperCase()), ' ', maak('span', { lang: 'en' }, les.titel)),
      maak('h1', { lang: les.taal }, kopVan(deel, les)),
      maak('p', { class: 'klein' }, `Vraag ${deel.vragen[0].nr} tot en met ${deel.vragen.at(-1).nr} · ${deel.punt === 1 ? '1 punt' : `${deel.punt} punten`} per vraag`,
        ...(deel.examen || deel.extra ? [' · ', maak('span', { lang: 'en' }, deel.examen ?? deel.extra)] : []))),
    maak('nav', { class: 'delen', 'aria-label': 'Alle delen' }, maak('ol', {}, ...les.delen.map((d) => maak('li', {}, maak('a', { href: `#deel-${d.nr}` }, maak('span', { class: 'verborgen' }, 'Deel '), `${d.nr}`))))),
    ...(wissel ? [wissel] : []),
    vlak);
  if (wissel) zetKant(deel, vlak.dataset.kant);
  return element;
}

// Op een telefoon zie je de tekst of de vragen. Op een laptop staan ze naast elkaar.
function zetKant(deel, kant) {
  deel.vlak.dataset.kant = kant;
  [...deel.wissel.children].forEach((knopje, i) => knopje.setAttribute('aria-pressed', ['tekst', 'vragen'][i] === kant));
}

// Eén vraag: het nummer, de vraag, de keuzes en later de uitleg
function maakVraag(deel, vraag) {
  const id = `vraag-${vraag.nr}`;
  const rij = maak('li', { class: 'vraag', id, tabindex: '-1' }, maak('span', { class: 'nr' }, `${vraag.nr}`));
  vraag.rij = rij;
  vraag.uitlegvak = maak('div', { class: 'uitlegvak' });
  if (deel.soort === 'gaten') {   // de vraag staat in de tekst. Hier komt alleen de uitleg.
    rij.hidden = true;
    rij.append(vraag.uitlegvak);
    if (vraag.vast) toonUitleg(deel, vraag);
    return rij;
  }

  const tekst = maak('p', { class: `vraagtekst ${vraag.vraag?.includes('*') ? 'nadruk' : ''}`.trim(), id: `${id}-tekst`, lang: deel.soort === 'zinnen' ? 'nl' : 'en' },
    ...(deel.soort === 'zinnen' ? [`Welke zin hoort op plek ${vraag.nr}?`] : metOpmaak(vraag.vraag)));
  const kies = (i) => { vraag.antwoord = i; naKeuze(deel, vraag); };
  const instelling = { label: `${id}-tekst`, gekozen: vraag.antwoord, bijKeuze: kies };
  let veld;
  if (deel.soort === 'kies') veld = maakKeuzes(vraag.opties, { ...instelling, stijl: 'onder-elkaar', letters: true });
  else if (deel.soort === 'waar') veld = maakKeuzes(['True', 'False'], { ...instelling, stijl: 'kort' });
  else if (deel.soort === 'typ') {
    veld = maak('input', { class: 'invoer', type: 'text', 'aria-labelledby': `${id}-tekst`, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', lang: 'en' });
    veld.value = vraag.antwoord ?? '';
    veld.addEventListener('input', () => { vraag.antwoord = veld.value.trim(); naKeuze(deel, vraag); });
  } else veld = maakKeuzes(LETTERS.slice(0, deel.letters ?? deel.zinnen.length).split(''), { ...instelling, stijl: 'letters' });

  rij.append(maak('div', {}, tekst, veld, vraag.uitlegvak));
  if (vraag.vast) toonUitleg(deel, vraag);
  return rij;
}

// Een gat midden in de tekst: een keuzelijst of een vak om in te typen
function maakInvulgat(deel, vraag) {
  const opties = vraag.opties ?? deel.bank;
  const naam = { 'aria-label': `Gat ${vraag.nr}`, autocomplete: 'off' };
  let veld;
  if (opties) {
    veld = maak('select', naam, maak('option', { value: '' }, 'Kies'), ...opties.map((optie, i) => maak('option', { value: i }, optie)));
    if (isIngevuld(vraag)) veld.value = vraag.antwoord;
    veld.addEventListener('change', () => { vraag.antwoord = veld.value === '' ? undefined : +veld.value; naKeuze(deel, vraag); });
  } else {
    veld = maak('input', { ...naam, type: 'text', autocapitalize: 'off', spellcheck: 'false' });
    veld.value = vraag.antwoord ?? '';
    veld.addEventListener('input', () => { vraag.antwoord = veld.value.trim(); naKeuze(deel, vraag); });
  }
  vraag.gat = maak('span', { class: 'invulgat' }, maak('span', { class: 'gatnummer', 'aria-hidden': 'true' }, `${vraag.nr}`), veld);
  return vraag.gat;
}

// Een lege plek voor een hele zin. Kies je bij de vraag een letter? Dan staat die zin meteen in de tekst.
function maakZingat(deel, vraag) {
  vraag.gat = maak('span', { class: 'zingat' });
  vulZingat(deel, vraag);
  return vraag.gat;
}

function vulZingat(deel, vraag) {
  vraag.gat.classList.toggle('vol', isIngevuld(vraag));
  vraag.gat.replaceChildren(maak('span', { class: 'gatnummer' }, `${vraag.nr}`),
    isIngevuld(vraag) ? deel.zinnen[vraag.antwoord] : maak('span', { class: 'leeg', lang: 'nl' }, 'Hier ontbreekt een zin'));
}

// Dit gebeurt na elke keuze
function naKeuze(deel, vraag) {
  vraag.rij.classList.remove('is-open');
  vraag.gat?.classList.remove('is-open');
  deel.melding.textContent = '';
  if (deel.soort !== 'zinnen') return;
  vulZingat(deel, vraag);
  const gebruikt = deel.vragen.map((v) => v.antwoord);
  [...deel.vlak.querySelector('.zinnenlijst').children].forEach((zin, i) => zin.classList.toggle('gebruikt', gebruikt.includes(i)));
}

// Kijkt een deel na. Dat kan pas als alles is ingevuld. Zo verklapt de pagina geen antwoorden.
function kijkNa(deel) {
  const open = deel.vragen.filter((vraag) => !isIngevuld(vraag));
  if (open.length) {
    for (const vraag of open) { vraag.rij.classList.add('is-open'); if (deel.soort === 'gaten') vraag.gat.classList.add('is-open'); }
    deel.melding.textContent = open.length === 1 ? `Vraag ${open[0].nr} is nog open. Weet je het niet? Kies wat het best past.` : `Er zijn nog ${open.length} vragen open. Weet je het niet? Kies wat het best past.`;
    const doel = deel.soort === 'gaten' ? open[0].gat.querySelector('select, input') : open[0].rij;
    doel.scrollIntoView({ block: 'center' });
    doel.focus({ preventScroll: true });
    return;
  }

  deel.klaar = true;
  for (const vraag of deel.vragen) toonUitleg(deel, vraag);
  toonScore(deel);
  tekenBalk();
  if (allesKlaar() && eersteScore === undefined) eersteScore = tel(les.delen, behaald);
  deel.score.focus({ preventScroll: true });
  deel.score.scrollIntoView({ block: 'nearest', behavior: rustig.matches ? 'auto' : 'smooth' });
}

function toonScore(deel) {
  const volgende = eersteOpen(deel.nr);
  deel.knop.parentElement.hidden = true;
  deel.score.replaceChildren(
    maak('p', {}, maak('b', {}, `${behaald(deel)} van de ${telPunten(deel.vragen.length * deel.punt)}.`), ' Bij elke vraag staat nu de uitleg.'),
    maak('div', { class: 'knoppen' }, volgende
      ? maak('a', { class: 'knop', href: `#deel-${volgende.nr}` }, `Naar deel ${volgende.nr}`, icoon('pijl'))
      : maak('a', { class: 'knop', href: '#mening' }, 'Wat vind jij?', icoon('pijl'))));
}

// Laat bij een vraag zien of het goed is, en waarom
function toonUitleg(deel, vraag) {
  const goed = isGoed(vraag);
  const taal = les.uitlegtaal;
  const stijl = goed ? 'is-goed' : 'is-fout';
  vraag.vast = true;   // dit antwoord kun je niet meer veranderen
  vraag.rij.hidden = false;
  vraag.rij.classList.add(stijl);
  for (const veld of vraag.rij.querySelectorAll('input')) veld.disabled = true;
  if (vraag.gat && deel.soort === 'gaten') { vraag.gat.classList.add(stijl); vraag.gat.querySelector('select, input').disabled = true; }

  const labels = vraag.rij.querySelectorAll('.keuze');
  if (labels.length) {
    labels[vraag.goed].classList.add('is-goed');
    if (!goed) labels[vraag.antwoord].classList.add('is-fout');
  }

  // De uitleg zonder "Goed." of "Correct." ervoor: dat staat er al boven.
  const zonderKop = (zin) => metTaal(zin.replace(/^(Goed|Correct|Waar|Niet waar)\. /, ''), taal);
  const kop = goed ? 'Goed' : 'Niet goed.';
  const regels = [maak('p', { class: 'oordeel' }, maak('b', {}, kop), ...(goed ? [] : [' Het goede antwoord is ', maak('b', { lang: 'en' }, goedAntwoord(deel, vraag)), '.']))];
  if (deel.soort === 'kies') {
    if (!goed) regels.push(maak('p', { lang: taal }, maak('b', {}, `${LETTERS[vraag.antwoord]} `), ...zonderKop(vraag.uitleg[vraag.antwoord])));
    regels.push(maak('p', { lang: taal }, maak('b', {}, `${LETTERS[vraag.goed]} `), ...zonderKop(vraag.uitleg[vraag.goed])));
    const rest = vraag.opties.map((_, i) => i).filter((i) => i !== vraag.goed && i !== vraag.antwoord);
    if (rest.length) regels.push(maak('details', {}, maak('summary', {}, 'Waarom niet de andere antwoorden?'), ...rest.map((i) => maak('p', { lang: taal }, maak('b', {}, `${LETTERS[i]} `), ...metTaal(vraag.uitleg[i], taal)))));
  } else regels.push(maak('p', { lang: taal }, ...zonderKop(vraag.uitleg)));

  const acties = vraag.plek ? [knop([icoon('zoek'), 'Laat zien in de tekst'], 'link', () => laatZien(deel, vraag))] : [];
  vraag.uitlegvak.replaceChildren(maak('div', { class: `antwoordvak ${stijl}` }, ...regels, ...acties));
}

// Kleurt het stukje tekst waar het antwoord staat
function laatZien(deel, vraag) {
  for (const oud of deel.artikel.querySelectorAll('mark')) { const ouder = oud.parentNode; oud.replaceWith(...oud.childNodes); ouder.normalize(); }
  const alinea = deel.artikel.querySelector(`[data-alinea="${vraag.alinea}"]`);
  const loper = document.createTreeWalker(alinea, NodeFilter.SHOW_TEXT);
  const stukken = [];
  while (loper.nextNode()) stukken.push(loper.currentNode);
  const zoek = vraag.plek.replaceAll('*', '');
  const begin = stukken.map((stuk) => stuk.data).join('').indexOf(zoek);
  let plaats = 0;
  for (const stuk of stukken) {
    const van = Math.max(begin - plaats, 0), tot = Math.min(begin + zoek.length - plaats, stuk.data.length);
    plaats += stuk.data.length;
    if (van >= tot) continue;
    const midden = van ? stuk.splitText(van) : stuk;
    if (tot - van < midden.data.length) midden.splitText(tot - van);
    const kleur = maak('mark');
    midden.replaceWith(kleur);
    kleur.append(midden);
  }
  if (deel.wissel) zetKant(deel, 'tekst');
  deel.artikel.querySelector('mark')?.scrollIntoView({ block: 'center', behavior: rustig.matches ? 'auto' : 'smooth' });
}


// ==================== STAP 5: MENING ====================

function maakMening() {
  const { vragen, hulp, taak } = les.na;
  const stelling = les.voor.find((opdracht) => opdracht.soort === 'stelling');
  const schrijfvak = (id, regels) => maak('textarea', { class: 'invoer heel', rows: regels, 'aria-labelledby': id, lang: 'en', spellcheck: 'false' });
  const taakvak = schrijfvak('taak', 8);
  const teller = maak('span', { class: 'zacht' }, '0 woorden');
  taakvak.addEventListener('input', () => { const n = telWoorden(taakvak.value); teller.textContent = n === 1 ? '1 woord' : `${n} woorden`; });
  les.eigen = { vragen: vragen.map((_, i) => schrijfvak(`mening-${i}`, 3)), taak: taakvak };

  return scherm(
    maak('div', { class: 'schermkop' }, maak('h1', {}, 'Wat vind jij?'), maak('p', {}, 'Praat erover met iemand naast je, of schrijf je antwoord in het Engels op. Je krijgt hier geen punten voor. Wat je schrijft, komt op je uitslag.')),
    maak('section', { class: 'kaart' },
      maak('h2', {}, 'Denk er nog eens over na'),
      maak('p', { lang: les.taal }, maak('b', {}, stelling.tekst)),
      maak('p', { id: 'stelling' })),
    maak('section', { class: 'kaart' },
      maak('h2', {}, 'Geef je mening'),
      maak('p', { class: 'klein' }, 'Deze zinnen kunnen je helpen:'),
      maak('ul', { class: 'hulpzinnen', lang: 'en' }, ...hulp.map((zin) => maak('li', {}, zin))),
      maak('ol', { class: 'meningen' }, ...vragen.map((vraag, i) => maak('li', {}, maak('p', { id: `mening-${i}`, lang: 'en' }, vraag), les.eigen.vragen[i])))),
    maak('section', { class: 'kaart' },
      maak('h2', { lang: les.taal }, taak.kop),
      maak('p', { id: 'taak', lang: les.taal }, taak.tekst),
      taakvak, teller,
      maak('details', {}, maak('summary', {}, 'Laat een voorbeeld zien'), maak('p', { class: 'klein' }, 'Schrijf eerst zelf iets. Dit is één goede manier, er zijn er meer.'), maak('p', { class: 'voorbeeld', lang: 'en' }, taak.voorbeeld))),
    verder('Naar je uitslag', 'uitslag'));
}

const telWoorden = (tekst) => tekst.trim().split(/\s+/).filter(Boolean).length;

function toonStelling() {
  const plek = schermen.get('mening')?.querySelector('#stelling');
  plek?.replaceChildren(...(vooraf.stelling ? ['Vooraf koos je: ', maak('b', { lang: les.taal }, vooraf.stelling), '. Denk je er nu anders over? Waarom?'] : ['Ben je het hiermee eens? Waarom?']));
}


// ==================== STAP 6: UITSLAG ====================

function maakUitslag() {
  const totaal = tel(les.delen, behaald);
  const open = les.delen.filter((deel) => !deel.klaar);
  const fout = les.delen.filter((deel) => deel.klaar && behaald(deel) < deel.vragen.length * deel.punt);

  // Een regel met een balkje: hoeveel van hoeveel
  const regel = (naam, deel, geheel, taal = 'nl') => maak('li', {},
    maak('span', { lang: taal }, naam),
    maak('span', { class: 'balkje', 'aria-hidden': 'true' }, maak('span', { style: `width: ${geheel ? (deel / geheel) * 100 : 0}%` })),
    maak('b', {}, `${deel} van ${geheel}`));

  // Tel per leesvaardigheid hoeveel vragen goed zijn, alleen van de delen die al zijn nagekeken
  const klaar = les.delen.filter((deel) => deel.klaar).flatMap((deel) => deel.vragen);
  const perVaardigheid = Object.entries(VAARDIGHEDEN).map(([kan, uitleg]) => {
    const vragen = klaar.filter((vraag) => vraag.kan === kan);
    return { ...uitleg, aantal: vragen.length, goed: vragen.filter(isGoed).length };
  }).filter((v) => v.aantal);
  const zwakst = perVaardigheid.filter((v) => v.goed < v.aantal).sort((a, b) => a.goed / a.aantal - b.goed / b.aantal)[0];

  const naam = maak('input', { type: 'text', id: 'naam', autocomplete: 'off' });
  const eigen = [...(les.eigen?.vragen ?? []).map((vak, i) => [les.na.vragen[i], vak.value.trim(), 'en']), [les.na.taak.kop, les.eigen?.taak.value.trim(), les.taal]].filter(([, tekst]) => tekst);

  return scherm(
    maak('section', { class: 'lesvak donker uitslagvak' }, maak('div', {},
      maak('span', { class: 'niveau' }, les.niveau.toUpperCase()), maak('span', { lang: 'en' }, `${thema.titel} · ${les.titel}`),
      maak('h1', {}, 'Je uitslag'),
      maak('p', { class: 'groot' }, maak('b', {}, `${totaal}`), ` van de ${les.punten} punten`),
      ...(eersteScore !== undefined && eersteScore !== totaal && !open.length ? [maak('p', {}, `De eerste keer had je ${telPunten(eersteScore)}.`)] : []),
      ...(les.delen.some((deel) => deel.examen) ? [maak('p', {}, 'Dit is een oefening. Het is geen officiële examenuitslag.')] : []))),
    ...(open.length ? [maak('section', { class: 'kaart nog-open' }, maak('h2', {}, 'Je bent nog niet klaar'), maak('p', {}, 'Deze delen heb je nog niet nagekeken:'),
      maak('ul', { class: 'punten' }, ...open.map((deel) => maak('li', {}, maak('a', { class: 'link', href: `#deel-${deel.nr}`, lang: les.taal }, kopVan(deel, les))))))] : []),
    maak('div', { class: 'naast-elkaar' },
      maak('section', { class: 'kaart' }, maak('h2', {}, 'Je punten per deel'),
        maak('ul', { class: 'balkjes' }, ...les.delen.map((deel) => regel(kopVan(deel, les), behaald(deel), deel.vragen.length * deel.punt, les.taal)))),
      ...(perVaardigheid.length ? [maak('section', { class: 'kaart' }, maak('h2', {}, 'Je leesvaardigheden'),
        maak('p', { class: 'klein' }, 'Hier tellen we vragen, geen punten.'),
        maak('ul', { class: 'balkjes' }, ...perVaardigheid.map((v) => regel(v.naam, v.goed, v.aantal))),
        ...(zwakst ? [maak('p', { class: 'leestip' }, maak('b', {}, 'Tip'), ` ${zwakst.naam}: `, ...metTaal(zwakst.tip))] : [maak('p', { class: 'leestip' }, 'Alles goed. Probeer eens een tekst op een hoger niveau.')]))] : [])),
    ...(eigen.length ? [maak('section', { class: 'kaart eigenwerk' }, maak('h2', {}, 'Dit schreef je zelf'), ...eigen.flatMap(([vraag, tekst, taal]) => [maak('h3', { lang: taal }, vraag), maak('p', { class: 'voorbeeld', lang: 'en' }, tekst)]))] : []),
    maak('section', { class: 'kaart bewaren' },
      maak('h2', {}, 'Bewaar je uitslag'),
      maak('p', {}, 'English Hub bewaart niets. Wil je de uitslag inleveren? Vul je naam in en print hem, of bewaar hem als pdf.'),
      maak('label', { class: 'veld' }, 'Je naam', naam),
      maak('p', { class: 'datum' }, `Datum: ${new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}`),
      maak('div', { class: 'knoppen' }, knop([icoon('print'), 'Print of bewaar als pdf'], 'knop', () => print()))),
    maak('div', { class: 'knoppen' },
      ...(fout.length ? [knop('Maak de foute vragen opnieuw', 'knop', () => opnieuw(fout))] : []),
      maak('a', { class: 'knop lijn', href: `${NAAR.lezen}?niveau=${les.niveau}` }, 'Kies een andere tekst'),
      ...Object.keys(thema.lessen).filter((n) => n !== les.niveau).map((n) => maak('a', { class: 'knop lijn', href: `leesles.html?thema=${thema.land}/${thema.id}&niveau=${n}` }, `Dit thema op ${n.toUpperCase()}`))));
}

// Maakt de foute vragen weer leeg. Wat al goed was, blijft staan.
function opnieuw(delen) {
  for (const deel of delen) {
    for (const vraag of deel.vragen) if (!isGoed(vraag)) { vraag.vast = false; vraag.antwoord = undefined; }
    deel.klaar = false;
    schermen.delete(`deel-${deel.nr}`);   // dit deel wordt opnieuw getekend
  }
  location.hash = `deel-${delen[0].nr}`;
}


// ==================== VAN STAP NAAR STAP ====================

// De balk bovenaan: de zes stappen. En de nummers van de delen bij de vragen.
function tekenBalk() {
  const nu = huidigeStap();
  const actief = nu.startsWith('deel-') ? 'vragen' : nu;
  const klaar = (stap) => (stap === 'vragen' ? allesKlaar() : gezien.has(stap)) && stap !== actief;
  document.getElementById('stappen').replaceChildren(maak('ol', {}, ...STAPPEN.map(([stap, naam], i) => maak('li', klaar(stap) ? { class: 'voorbij' } : {},
    maak('a', { href: `#${stap === 'vragen' ? `deel-${(eersteOpen() ?? les.delen[0]).nr}` : stap}`, ...(stap === actief && { 'aria-current': 'step' }) },
      maak('span', { class: 'nummer' }, klaar(stap) ? icoon('vink') : `${i + 1}`), maak('span', { class: 'stapnaam' }, naam))))));

  for (const element of schermen.values()) {
    element.querySelectorAll('.delen a').forEach((link, i) => {
      link.classList.toggle('klaar', !!les.delen[i].klaar);
      if (nu === `deel-${i + 1}`) link.setAttribute('aria-current', 'step'); else link.removeAttribute('aria-current');
    });
  }
}

function huidigeStap() {
  const stap = location.hash.slice(1);
  const deel = stap.match(/^deel-(\d+)$/);
  return (deel ? les.delen[deel[1] - 1] : STAPPEN.some(([naam]) => naam === stap && naam !== 'vragen')) ? stap : 'start';
}

const MAKERS = { start: maakStart, vooraf: maakVooraf, lezen: maakLezen, mening: maakMening, uitslag: maakUitslag };

function toonStap(eersteKeer) {
  const stap = huidigeStap();
  const deel = les.delen[stap.match(/^deel-(\d+)$/)?.[1] - 1];
  // De uitslag wordt elke keer opnieuw gemaakt. De andere stappen bewaren we zolang de pagina open is.
  if (!schermen.has(stap) || stap === 'uitslag') schermen.set(stap, deel ? maakDeel(deel) : MAKERS[stap]());
  inhoud.replaceChildren(schermen.get(stap));
  gezien.add(stap);
  if (stap === 'lezen') toonVoorspelling();
  if (stap === 'mening') toonStelling();
  tekenBalk();

  const kop = inhoud.querySelector('h1');
  document.title = `${stap === 'start' ? les.titel : `${kop.textContent} - ${les.titel}`} (${les.niveau.toUpperCase()}) - English Hub`;
  document.body.classList.toggle('breeduit', !!deel);
  if (eersteKeer) return;
  scrollTo({ top: 0, behavior: 'instant' });
  kop.tabIndex = -1;
  kop.focus({ preventScroll: true });
}

// Sluit je de pagina terwijl je bezig bent? Dan vraagt de browser of je dat zeker weet.
addEventListener('beforeunload', (gebeurtenis) => {
  if (les && !allesKlaar() && les.delen.some((deel) => deel.vragen.some((vraag) => isIngevuld(vraag)))) gebeurtenis.preventDefault();
});

begin(async (overzicht) => {
  const gevonden = await haalLeesles(overzicht);
  if (!gevonden) return toonMelding('Deze tekst is er niet', 'Kies een andere tekst in het overzicht.', NAAR.lezen, 'Naar alle teksten');
  ({ les, thema, waar, kopfoto, fotos } = gevonden);
  const uitGenerator = new URLSearchParams(location.search).has('tekst');   // zo'n tekst heeft geen eigen docentpagina
  zetWegTerug(uitGenerator ? null : `reading/${thema.land}/${thema.id}/${les.niveau}`, `${NAAR.lezen}?niveau=${les.niveau}`);
  addEventListener('hashchange', () => toonStap());
  toonStap(true);
}, 'teksten/overzicht.json');
