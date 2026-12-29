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
  const NIVEAUS = ['A1', 'A2', 'B1', 'B2'], ALLE = [...NIVEAUS, 'C1', 'C2'];

  // naam       wat er in het menu staat. taal: 'en' als het een Engelse vaknaam is
  // adres      de pagina die opengaat. Staat er bij een deel zelf een adres? Dan is het een gewone link, zonder paneel.
  // onder      een korte regel in het Nederlands
  // niveaus    knopjes met een niveau: ze openen dezelfde pagina, met dat niveau al gekozen
  const MENU = [
    { naam: 'Lesmateriaal', id: 'lesmateriaal', kolommen: [
      { kop: 'Vaardigheden', breed: true, links: [
        { naam: 'Grammar', taal: 'en', adres: 'grammar.html', teken: 'grammatica', niveaus: NIVEAUS }, { naam: 'Reading', taal: 'en', adres: 'reading.html', teken: 'lezen', niveaus: ALLE },
        { naam: 'Listening', taal: 'en', adres: 'listening.html', teken: 'luisteren', niveaus: ['A1', 'A2', 'B1', 'B2'] }, { naam: 'Speaking', taal: 'en', adres: 'speaking.html', teken: 'spreken', niveaus: ALLE },
        { naam: 'Writing', taal: 'en', adres: 'writing.html', teken: 'schrijven', niveaus: ALLE }, { naam: 'Vocabulary', taal: 'en', adres: 'vocabulary.html', teken: 'woorden', niveaus: ALLE },
      ] },
      { kop: 'Doelgroepen', links: [
        { naam: 'ISK English', taal: 'en', adres: 'isk-docent.html' }, { naam: 'Vocational English', taal: 'en', adres: 'vocational-docent.html' }, { naam: 'vmbo', adres: 'resources.html?doelgroep=vmbo' }, { naam: 'havo', adres: 'resources.html?doelgroep=havo' }, { naam: 'vwo', adres: 'resources.html?doelgroep=vwo' },
      ] },
      { kop: 'Meer', links: [
        { naam: 'Examentraining', adres: 'examens.html' }, { naam: 'Landen', adres: 'landen.html' }, { naam: 'Literatuur', adres: 'literatuur.html' }, { naam: 'Gratis', adres: 'resources.html?toegang=gratis' }, { naam: 'Al het lesmateriaal', adres: 'resources.html' },
      ] },
    ] },
    { naam: 'Lespakketten', id: 'lespakketten', kolommen: [
      { kop: 'Hele lessen', links: [
        { naam: 'Invallessen', adres: 'inval.html', onder: 'Ik heb nú een les nodig' }, { naam: 'Film in de les', adres: 'film.html', onder: 'Kijken met een doel' },
        { naam: 'Projecten', adres: 'projecten.html', onder: 'Van 1 tot 6 lessen' }, { naam: 'Taaldorp', adres: 'taaldorp-docent.html', onder: '15 gesprekken met rolkaarten' },
      ] },
      { kop: 'Kort', links: [
        { naam: 'Starters en afsluiters', adres: 'starters.html', onder: 'Van 3 tot 15 minuten' }, { naam: 'Spellen', adres: 'spellen.html', onder: 'Voor op het bord, met teams' },
        { naam: 'Kalender', adres: 'kalender.html', onder: 'Wat past er bij deze maand?' },
      ] },
    ] },
    { naam: 'Ten Past News', taal: 'en', id: 'nieuws', adres: 'ten-past-news.html' },
    { naam: 'Tools', taal: 'en', id: 'tools', kolommen: [
      { links: [
        { naam: 'Grade Studio', taal: 'en', adres: 'grade-studio.html', teken: 'toets', onder: 'Van punten naar een cijfer' },
        { naam: 'Mijn les', adres: 'mijn-les.html', teken: 'planner', onder: 'Zet je les in elkaar, met een tijdlijn' },
        { naam: 'Werkbladgenerator', adres: 'generator.html', teken: 'generator', onder: 'Steeds een nieuw grammaticablad' },
        { naam: 'Tekstgenerator', adres: 'generator-tekst.html', teken: 'lezen', onder: 'Een nieuwe tekst met vragen' },
        { naam: 'Alle hulpmiddelen', adres: 'tools.html', teken: 'lijst', onder: 'Klok, toets, quiz, woorden en meer' },
      ] },
    ] },
    { naam: 'Prijzen', id: 'prijzen', adres: 'prijzen.html' },
  ];

  // Bij welk deel van het menu hoort deze pagina?
  const HOORT_BIJ = [
    ['tools', /^(grade-studio|generator|generator-tekst|mijn-les|tools?)\.html/], ['nieuws', /^ten-past-news\.html/], ['lespakketten', /^(lespakketten|inval|starters|spel|spellen|projecten|film|kalender|taaldorp|taaldorp-docent)\.html/], ['prijzen', /^(prijzen|gratis|aankoop)\.html/],
    ['lesmateriaal', /^(grammar|les|a1|a2|b1|b2|reading|listening|writing|speaking|vocabulary|woordenlijst|leesles|lezen|lezen-docent|luisteren|luisterles|schrijven|schrijven-docent|schrijven-onderbouwing|schrijven-presentatie|schrijfles|schrijfopdracht|resources|powerpoints|werkbladen|isk|isk-docent|vocational|vocational-docent|examens|landen|literatuur)\.html/],
  ];
  function plekVan(pagina, zoek = '') {
    const les = /^(materiaal|present)\.html/.test(pagina) ? new URLSearchParams(zoek).get('id') ?? '' : null;
    if (les !== null) return { inval: 'lespakketten', project: 'lespakketten', les: 'lespakketten', starter: 'lespakketten', spel: 'lespakketten', film: 'lespakketten' }[les.split('/')[0]] ?? (les ? 'lesmateriaal' : null);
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
  const maakLink = ({ naam, taal, adres, onder, teken: beeld, niveaus }) => maak('li', {},
    maak('a', { class: 'koplink', href: adres, 'aria-current': isHier(adres) ? 'page' : null }, beeld && teken(beeld), maak('span', {}, maak('b', { lang: taal }, naam), onder && maak('span', { class: 'onder' }, onder))),
    niveaus && maak('ul', { class: 'kopniveaus' }, ...niveaus.map((n) => { const naarNiveau = `${adres}?niveau=${n.toLowerCase()}`; return maak('li', {}, maak('a', { href: naarNiveau, 'aria-current': isHier(naarNiveau) ? 'page' : null, 'aria-label': `${naam} ${n}` }, n)); })));

  const maakKolom = ({ kop: naam, links, breed }, id) => maak('div', { class: `kopkolom${breed ? ' breed2' : ''}` }, naam && maak('p', { id }, naam), maak('ul', { class: 'koplinks', 'aria-labelledby': naam ? id : null }, ...links.map(maakLink)));

  const maakDeel = (deel) => {
    const actief = plek === deel.id;
    if (deel.adres) return maak('li', { class: `kopdeel los${actief ? ' hier' : ''}`, 'data-deel': deel.id }, maak('a', { class: 'kopknop', href: deel.adres, 'aria-current': isHier(deel.adres) ? 'page' : null }, maak('span', { lang: deel.taal }, deel.naam)));
    return maak('li', { class: `kopdeel${actief ? ' hier' : ''}`, 'data-deel': deel.id },
      maak('button', { type: 'button', class: 'kopknop', 'aria-expanded': 'false', 'aria-controls': `kop-${deel.id}` }, maak('span', { lang: deel.taal }, deel.naam), actief && maak('span', { class: 'verborgen' }, ' (hier ben je nu)'), teken('omlaag')),
      maak('div', { class: `koppaneel p-${deel.id}`, id: `kop-${deel.id}`, hidden: true }, ...deel.kolommen.map((kolom, i) => maakKolom(kolom, `kop-${deel.id}-${i}`))));
  };

  const lijst = maak('ul', { class: 'kopdelen' }, ...MENU.map(maakDeel));
  const menu = maak('nav', { class: 'kopmenu', id: 'kopmenu', 'aria-label': 'Hoofdmenu' }, lijst);
  const zoek = maak('a', { class: 'kopzoek', href: 'resources.html#zoek' }, teken('zoek'), maak('span', {}, 'Zoek'));
  // De knop Mijn les: hoeveel onderdelen, en hoe lang. Alleen als js/mijnles.js op de pagina staat.
  const mijn = maak('a', { class: 'kopmijn', href: 'mijn-les.html', 'aria-current': pagina === 'mijn-les.html' ? 'page' : null }, teken('planner'), maak('span', { class: 'mijntekst' }, 'Mijn les'), maak('span', { class: 'mijnstand', 'aria-hidden': 'true' }), maak('span', { class: 'verborgen mijnuitleg' }));
  const toonMijn = () => {
    if (typeof MijnLes === 'undefined') { mijn.hidden = true; return; }
    const les = MijnLes.huidig(), n = les.delen.length, { totaal } = MijnLes.tijdlijn(les);
    mijn.querySelector('.mijnstand').replaceChildren(...(n ? [`${n}`, maak('span', { class: 'mijntijd' }, ` · ${totaal} min`)] : [])); mijn.querySelector('.mijnstand').hidden = !n;
    mijn.querySelector('.mijnuitleg').textContent = n ? `: ${n} ${n === 1 ? 'onderdeel' : 'onderdelen'}, ${totaal} minuten` : ': nog leeg';
  };
  toonMijn(); addEventListener('mijnles', toonMijn); addEventListener('storage', toonMijn); addEventListener('pageshow', toonMijn);
  const knop = maak('button', { type: 'button', class: 'kopopen', 'aria-expanded': 'false', 'aria-controls': 'kopmenu' }, teken('menu'), maak('span', {}, 'Menu'));
  kop.querySelector('.breed').append(menu, zoek, mijn, knop);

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
