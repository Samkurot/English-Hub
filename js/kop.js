'use strict';

// English Hub: de balk bovenaan, met het hoofdmenu. Deze balk staat op elke pagina van de website.
//
// Wil je iets in het menu veranderen? Dan hoeft dat alleen hier, in MENU. Alle pagina's volgen vanzelf.
// Zet alleen iets in het menu als er echt materiaal voor is. De test server/proef/docentensite.test.js kijkt dat na:
// staat er een niveau of een soort in het menu zonder inhoud, dan zegt de test welke dat is.
//
// In de HTML staat bovenaan elke pagina:
//   <header class="kop donker" id="kop"> ... het logo ... </header>
//   <script src="js/kop.js"></script>
// Dit bestand zet daar het menu en de zoekknop bij.

const Kop = (() => {
  const NIVEAUS = ['A1', 'A2', 'B1', 'B2'];

  // naam       de Engelse naam in het menu
  // adres      de pagina die opengaat
  // onder      een korte regel in het Nederlands
  // niveaus    knopjes met een niveau: ze openen dezelfde pagina, met dat niveau al gekozen
  const MENU = [
    { naam: 'Grammar', id: 'grammar', kolommen: [
      { links: [{ naam: 'All grammar', adres: 'grammar.html', onder: 'Alle onderwerpen, met zoeken', niveaus: NIVEAUS }] },
      { kop: 'Topics', breed: true, links: [
        { naam: 'Tenses', adres: 'grammar.html#tenses' }, { naam: 'Verbs', adres: 'grammar.html#verbs' }, { naam: 'Word Order', adres: 'grammar.html#word-order' }, { naam: 'Sentences', adres: 'grammar.html#sentences' }, { naam: 'Conditionals', adres: 'grammar.html#conditionals' },
        { naam: 'Articles & Nouns', adres: 'grammar.html#articles-nouns' }, { naam: 'Pronouns', adres: 'grammar.html#pronouns' }, { naam: 'Quantifiers', adres: 'grammar.html#quantifiers' }, { naam: 'Comparisons', adres: 'grammar.html#comparisons' }, { naam: 'Prepositions', adres: 'grammar.html#prepositions' },
      ] },
    ] },
    { naam: 'Skills', id: 'skills', kolommen: [
      { links: [{ naam: 'Reading', adres: 'reading.html', teken: 'lezen', onder: 'Teksten met vragen', niveaus: ['A1', 'A2', 'B1', 'B2'] }] },
      { links: [{ naam: 'Listening', adres: 'listening.html', teken: 'luisteren', onder: 'Gesprekken om te beluisteren', niveaus: ['A1', 'A2', 'B1'] }] },
      { links: [{ naam: 'Writing', adres: 'writing.html', teken: 'schrijven', onder: 'Lessen en schrijfopdrachten', niveaus: ['A1', 'A2', 'B1', 'B2'] }] },
      { links: [{ naam: 'Speaking', adres: 'speaking.html', teken: 'spreken', onder: 'Rollenspellen en rolkaarten', niveaus: ['A1', 'A2', 'B1'] }] },
    ] },
    { naam: 'Resources', id: 'resources', kolommen: [
      { links: [{ naam: 'All resources', adres: 'resources.html', onder: 'Al het lesmateriaal bij elkaar' }] },
      { kop: 'By type', breed: true, links: [
        { naam: 'Worksheets', adres: 'resources.html?materiaal=werkblad' }, { naam: 'Presentations', adres: 'resources.html?materiaal=presentatie' }, { naam: 'Lesson Plans', adres: 'resources.html?materiaal=lesplan' }, { naam: 'Audio & Transcripts', adres: 'resources.html?materiaal=audio' },
        { naam: 'Conversation Cards', adres: 'resources.html?materiaal=rolkaarten' }, { naam: 'Model Texts', adres: 'resources.html?materiaal=voorbeeldtekst' }, { naam: 'Answer Keys', adres: 'resources.html?materiaal=antwoorden' }, { naam: 'Rubrics', adres: 'resources.html?materiaal=rubric' },
      ] },
      { kop: 'Collections', links: [
        { naam: 'ISK English', adres: 'isk-docent.html', onder: 'Voor nieuwkomers' }, { naam: 'Vocational English', adres: 'vocational-docent.html', onder: 'Voor je profiel in het vmbo' }, { naam: 'Taaldorp', adres: 'taaldorp-docent.html', onder: '15 gesprekken, ook voor je klas' },
      ] },
    ] },
    { naam: 'Tools', id: 'tools', kolommen: [
      { links: [
        { naam: 'Grade Calculator', adres: 'grade-studio.html', teken: 'toets', onder: 'Van punten naar een cijfer' },
        { naam: 'Worksheet Generator', adres: 'generator.html', teken: 'generator', onder: 'Steeds een nieuw werkblad' },
        { naam: 'Reading Text Generator', adres: 'generator-tekst.html', teken: 'lezen', onder: 'Een nieuwe tekst met vragen' },
      ] },
    ] },
  ];

  // Bij welk deel van het menu hoort deze pagina?
  const HOORT_BIJ = [
    ['grammar', /^(grammar|les|a1|a2|b1|b2)\.html/], ['skills', /^(reading|listening|writing|speaking|leesles|lezen|lezen-docent|luisteren|luisterles|schrijven|schrijven-docent|schrijven-onderbouwing|schrijven-presentatie|schrijfles|schrijfopdracht)\.html/],
    ['resources', /^(resources|powerpoints|werkbladen|isk|isk-docent|vocational|vocational-docent|taaldorp|taaldorp-docent|gratis)\.html/], ['tools', /^(grade-studio|generator|generator-tekst)\.html/],
  ];
  function plekVan(pagina, zoek = '') {
    const les = /^(materiaal|present)\.html/.test(pagina) ? new URLSearchParams(zoek).get('id') ?? '' : null;
    if (les !== null) return { grammar: 'grammar', isk: 'resources', vocational: 'resources' }[les.split('/')[0]] ?? (les ? 'skills' : null);
    return HOORT_BIJ.find(([, patroon]) => patroon.test(pagina))?.[0] ?? null;
  }

  return { MENU, NIVEAUS, plekVan };
})();


// ==================== HET MENU OP DE PAGINA ====================

if (typeof document !== 'undefined') (() => {
  const kop = document.getElementById('kop');
  if (!kop) return;
  const { MENU, plekVan } = Kop;

  function maak(soort, kenmerken = {}, ...kinderen) {
    const element = document.createElement(soort);
    for (const [naam, waarde] of Object.entries(kenmerken)) if (waarde !== null && waarde !== undefined && waarde !== false) element.setAttribute(naam, waarde === true ? '' : waarde);
    element.append(...kinderen.filter(Boolean));
    return element;
  }
  const teken = (naam) => maak('span', { class: `i i-${naam}`, 'aria-hidden': 'true' });
  const pagina = location.pathname.split('/').pop() || 'index.html', hier = `${pagina}${location.search}`, plek = plekVan(pagina, location.search);
  const isHier = (adres) => (adres.includes('#') ? false : adres.includes('?') ? hier === adres : pagina === adres && !location.search);

  // Eén link, met een korte uitleg eronder en soms knopjes voor de niveaus
  const maakLink = ({ naam, adres, onder, teken: beeld, niveaus }) => maak('li', {},
    maak('a', { class: 'koplink', href: adres, 'aria-current': isHier(adres) ? 'page' : null }, beeld && teken(beeld), maak('span', {}, maak('b', { lang: 'en' }, naam), onder && maak('span', { class: 'onder' }, onder))),
    niveaus && maak('ul', { class: 'kopniveaus' }, ...niveaus.map((n) => { const naarNiveau = `${adres}?niveau=${n.toLowerCase()}`; return maak('li', {}, maak('a', { href: naarNiveau, 'aria-current': isHier(naarNiveau) ? 'page' : null, 'aria-label': `${naam} ${n}` }, n)); })));

  const maakKolom = ({ kop: naam, links, breed }, id) => maak('div', { class: `kopkolom${breed ? ' breed2' : ''}` }, naam && maak('p', { id, lang: 'en' }, naam), maak('ul', { class: 'koplinks', 'aria-labelledby': naam ? id : null }, ...links.map(maakLink)));

  const maakDeel = (deel) => {
    const actief = plek === deel.id;
    return maak('li', { class: `kopdeel${actief ? ' hier' : ''}`, 'data-deel': deel.id },
      maak('button', { type: 'button', class: 'kopknop', 'aria-expanded': 'false', 'aria-controls': `kop-${deel.id}` }, maak('span', { lang: 'en' }, deel.naam), actief && maak('span', { class: 'verborgen' }, ' (hier ben je nu)'), teken('omlaag')),
      maak('div', { class: `koppaneel p-${deel.id}`, id: `kop-${deel.id}`, hidden: true }, ...deel.kolommen.map((kolom, i) => maakKolom(kolom, `kop-${deel.id}-${i}`))));
  };

  const lijst = maak('ul', { class: 'kopdelen' }, ...MENU.map(maakDeel));
  const menu = maak('nav', { class: 'kopmenu', id: 'kopmenu', 'aria-label': 'Hoofdmenu' }, lijst);
  const zoek = maak('a', { class: 'kopzoek', href: 'resources.html#zoek' }, teken('zoek'), maak('span', {}, 'Zoek materiaal'));
  const knop = maak('button', { type: 'button', class: 'kopopen', 'aria-expanded': 'false', 'aria-controls': 'kopmenu' }, teken('menu'), maak('span', {}, 'Menu'));
  kop.querySelector('.breed').append(menu, zoek, knop);

  // ---------- Open en dicht ----------
  // Er is altijd maar één deel open. Escape, een klik ernaast of een keuze sluit het weer. De pagina zelf blijft gewoon
  // werken: een opname die speelt, speelt dus door.

  const delen = () => [...menu.querySelectorAll('.kopdeel')].filter((deel) => deel.querySelector('.koppaneel'));   // een losse link heeft geen paneel
  function zet(deel, open) {
    deel.querySelector('.kopknop').setAttribute('aria-expanded', `${open}`);
    deel.querySelector('.koppaneel').hidden = !open;
  }
  const sluitDelen = (behalve = null) => { for (const deel of delen()) if (deel !== behalve) zet(deel, false); };
  const isOpen = (deel) => deel.querySelector('.kopknop').getAttribute('aria-expanded') === 'true';
  function zetMenu(open) {
    kop.classList.toggle('menuopen', open);
    knop.setAttribute('aria-expanded', `${open}`);
    knop.replaceChildren(teken(open ? 'sluit' : 'menu'), maak('span', {}, open ? 'Sluit' : 'Menu'));
    if (!open) sluitDelen();
  }

  menu.addEventListener('click', ({ target }) => {
    const los = target.closest('button.kopknop');
    if (los) { const deel = los.closest('.kopdeel'), open = !isOpen(deel); sluitDelen(deel); zet(deel, open); return; }
    if (target.closest('a')) zetMenu(false);   // een link naar een plek op dezelfde pagina laadt niets nieuws
  });
  knop.addEventListener('click', () => zetMenu(!kop.classList.contains('menuopen')));
  document.addEventListener('click', (gebeurtenis) => { if (!gebeurtenis.composedPath().includes(kop)) zetMenu(false); });   // het plaatje in de knop wisselt bij een klik, dus we kijken naar de weg van de klik
  kop.addEventListener('focusout', ({ relatedTarget }) => { if (relatedTarget && !kop.contains(relatedTarget)) zetMenu(false); });
  document.addEventListener('keydown', (gebeurtenis) => {
    if (gebeurtenis.key !== 'Escape') return;
    const open = delen().find(isOpen);
    if (open) { const metFocus = open.contains(document.activeElement); zet(open, false); if (metFocus) open.querySelector('.kopknop').focus(); } else if (kop.classList.contains('menuopen')) { zetMenu(false); knop.focus(); }
  });
  // Kom je met de terugknop op deze pagina terug? Dan staat er geen menu meer open.
  addEventListener('pageshow', () => zetMenu(false));

  // De schoolserver kan hier iets bijzetten, zoals inloggen (js/school.js)
  Kop.lijst = lijst;
  Kop.maakDeel = (deel) => { const element = maakDeel(deel); lijst.append(element); return element; };
})();

if (typeof module !== 'undefined') module.exports = Kop;   // voor de tests
