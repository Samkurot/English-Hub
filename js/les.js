'use strict';

// English Hub: de lespagina.
// Deze code laadt een lesbestand en toont de uitleg en de oefeningen.
// Adres van een les: les.html?les=pre-a1/to-be  ->  bestand lessen/pre-a1/to-be.json
// Er wordt niets opgeslagen. Wie de pagina sluit, begint later opnieuw.

const inhoud = document.getElementById('inhoud');
const stappen = document.getElementById('stappen');
const aanraakscherm = matchMedia('(pointer: coarse)');
const minderBeweging = matchMedia('(prefers-reduced-motion: reduce)');

let les;             // de inhoud van het lesbestand
let vraagNummers;    // per oefening: bij welke vraag de leerling is


// ---------- Hulpjes ----------

// Maakt een stukje pagina, bijvoorbeeld maak('p', { class: 'zin' }, 'Hallo').
function maak(soort, kenmerken = {}, ...kinderen) {
  const element = document.createElement(soort);
  for (const [naam, waarde] of Object.entries(kenmerken)) element.setAttribute(naam, waarde);
  element.append(...kinderen);
  return element;
}

function maakKnop(tekst, stijl, bijKlik) {
  const knop = maak('button', { type: 'button', class: stijl }, tekst);
  knop.addEventListener('click', bijKlik);
  return knop;
}

// Houdt twee woorden, zoals "is not", samen op één regel.
function bijElkaar(tekst) {
  return tekst.replace(/^(\S+) (\S+)$/, '$1\u00a0$2');
}

// Maakt van *woord* een vet Engels woord.
function opmaak(tekst) {
  return tekst.split('*').map((deel, i) => (i % 2 ? maak('b', { lang: 'en' }, bijElkaar(deel)) : deel));
}

// Maakt een Engelse zin. Op de plek van ___ komt het element dat je meegeeft.
function zinMetPlek(zin, element) {
  const [voor, na] = zin.split('___');
  return maak('p', { class: 'zin', lang: 'en' }, voor, element, na);
}

// Schuift de pagina tot het element te zien is. Is het al te zien, dan gebeurt er niets.
function zetInBeeld(element) {
  element.scrollIntoView({ block: 'nearest', behavior: minderBeweging.matches ? 'auto' : 'smooth' });
}

function hoofdletter(woord) {
  return woord[0].toUpperCase() + woord.slice(1);
}


// ---------- De uitleg ----------

function maakUitleg() {
  return les.uitleg.map((blok) => {
    const kaart = maak('section', { class: 'kaart' }, maak('h2', {}, ...opmaak(blok.kop)));
    for (const regel of blok.tekst) kaart.append(maak('p', {}, ...opmaak(regel)));
    if (blok.voorbeelden.length) {
      kaart.append(maak('ul', { class: 'voorbeelden' }, ...blok.voorbeelden.map((v) => maak('li', {},
        maak('span', { class: 'engels', lang: 'en' }, ...opmaak(v.en)),
        maak('span', { class: 'nederlands' }, v.nl)))));
    }
    return kaart;
  });
}

function toonUitleg() {
  inhoud.replaceChildren(
    maak('h1', { tabindex: '-1', lang: 'en' }, les.titel),
    maak('p', {}, ...opmaak(les.doel)),
    ...maakUitleg(),
    maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: '#oefening-1' }, 'Begin met oefening 1')));
}


// ---------- De drie soorten oefeningen ----------
// Elke functie maakt een vraag en geeft twee dingen terug:
//   werkplek      wat de leerling ziet en kan doen
//   toonAntwoord  zet het goede antwoord in beeld
// Met goed(), fout(tekst) en tip(tekst) laat de vraag weten wat de leerling deed.
// Bij goed(tekst) komt er een extra regel bij de feedback.

function maakKiezen(vraag, oefening, { goed, fout }) {
  const plek = maak('span', { class: 'plek' }, maak('span', { class: 'verborgen', lang: 'nl' }, 'lege plek'));
  const keuzes = oefening.opties.map((woord) => {
    const knop = maakKnop(woord, 'woord', () => {
      if (knop.hasAttribute('aria-disabled')) return;
      if (woord === vraag.antwoord) return goed();
      knop.classList.add('is-fout');
      knop.setAttribute('aria-disabled', 'true');
      fout(vraag.fout[woord]);
    });
    knop.lang = 'en';
    return knop;
  });

  // Keuzes van meer woorden staan op een telefoon onder elkaar.
  const stijl = oefening.opties.some((keuze) => keuze.includes(' ')) ? 'keuzes breed' : 'keuzes';

  return {
    werkplek: maak('div', {}, zinMetPlek(vraag.zin, plek), maak('div', { class: stijl }, ...keuzes)),
    toonAntwoord() {
      plek.replaceWith(maak('b', { class: 'ingevuld' }, bijElkaar(vraag.antwoord)));
      for (const knop of keuzes) {
        knop.setAttribute('aria-disabled', 'true');
        if (knop.textContent === vraag.antwoord) knop.classList.add('is-goed');
      }
    },
  };
}

function maakOrdenen(vraag, oefening, { goed, fout, tip }) {
  const { woorden } = vraag;
  let gekozen = [];   // de nummers van de gekozen woorden, op volgorde

  const zin = maak('div', { class: 'woorden', role: 'group', 'aria-label': 'Jouw zin', lang: 'en' });
  const bank = maak('div', { class: 'woorden bank', role: 'group', 'aria-label': 'Losse woorden', lang: 'en' });
  const controleer = maakKnop('Controleer', 'knop', kijkNa);
  const opnieuw = maakKnop('Opnieuw', 'knop rustig', () => { gekozen = []; teken(); });

  // Onzichtbare woorden houden de ruimte vrij. Zo verspringt er niets tijdens het kiezen.
  const ruimte = maak('div', { class: 'woorden ruimte', 'aria-hidden': 'true' },
    ...woorden.map((woord) => maak('span', { class: 'woord' }, hoofdletter(woord))));

  function teken() {
    zin.replaceChildren(...gekozen.map((nummer, plaats) => {
      const woord = plaats === 0 ? hoofdletter(woorden[nummer]) : woorden[nummer];
      return maakKnop(woord, 'woord', () => {
        gekozen = gekozen.filter((n) => n !== nummer);
        teken();
        bank.children[nummer].focus();
      });
    }));
    if (gekozen.length === woorden.length) zin.append(maak('span', { class: 'punt' }, '.'));
    if (gekozen.length === 0) zin.append(maak('span', { class: 'klein', lang: 'nl' }, 'Kies het eerste woord.'));

    bank.replaceChildren(...woorden.map((woord, nummer) => {
      if (gekozen.includes(nummer)) return maak('span', { class: 'woord is-weg', 'aria-hidden': 'true' }, woord);
      return maakKnop(woord, 'woord', () => {
        gekozen.push(nummer);
        teken();
        (bank.querySelector('button') ?? controleer).focus();
      });
    }));
  }

  function kijkNa() {
    if (gekozen.length < woorden.length) return tip('Gebruik eerst alle woorden.');
    const gemaakt = gekozen.map((nummer) => woorden[nummer].toLowerCase());
    if (gemaakt.join(' ') === vraag.antwoord.toLowerCase().replace(/[.!?]$/, '')) return goed();
    const { begintMet, anders } = oefening.fout;
    fout(begintMet?.woorden.includes(gemaakt[0]) ? begintMet.tekst : anders);
  }

  const doen = maak('div', {},
    maak('div', { class: 'zinvak' }, ruimte, zin),
    maak('p', { class: 'klein' }, 'Foutje? Klik op het woord in je zin. Dan gaat het terug.'),
    bank,
    maak('div', { class: 'knoppen' }, controleer, opnieuw));
  teken();

  return {
    werkplek: maak('div', {}, maak('p', { class: 'opgave' }, 'In het Nederlands: ', maak('b', {}, vraag.vertaling)), doen),
    toonAntwoord() {
      doen.replaceWith(maak('p', { class: 'zin', lang: 'en' }, maak('b', { class: 'ingevuld' }, vraag.antwoord)));
    },
  };
}

function maakTypen(vraag, oefening, { goed, fout, tip }) {
  const invoer = maak('input', {
    class: 'invoer', type: 'text', lang: 'en', 'aria-label': 'Typ wat er ontbreekt',
    autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
  });
  const formulier = maak('form', {},
    zinMetPlek(vraag.zin, invoer),
    maak('div', { class: 'knoppen' }, maak('button', { type: 'submit', class: 'knop' }, 'Controleer')));

  const ookGoed = new Map(Object.entries(vraag.ookGoed ?? {}));
  const bijFout = new Map(Object.entries({ ...oefening.fout, ...vraag.fout }));

  invoer.addEventListener('input', () => invoer.removeAttribute('aria-invalid'));
  formulier.addEventListener('submit', (gebeurtenis) => {
    gebeurtenis.preventDefault();
    // Hoofdletters, extra spaties en een punt achter het antwoord tellen niet als fout.
    // Telefoons maken van ' vaak een krul (\u2019). Dat is ook goed.
    const getypt = invoer.value.toLowerCase().replace(/\u2019/g, "'").replace(/\s+/g, ' ')
      .trim().replace(/[\s.,!?]+$/, '');
    if (getypt === vraag.antwoord) return goed();
    if (ookGoed.has(getypt)) return goed(ookGoed.get(getypt));
    if (getypt) {
      invoer.setAttribute('aria-invalid', 'true');
      fout(bijFout.get(getypt) ?? oefening.fout.anders);
    } else {
      tip('Typ eerst iets op de lege plek.');
    }
    // Telefoon: toetsenbord weg, zodat de uitleg zichtbaar is. Laptop: meteen verder typen.
    if (aanraakscherm.matches) invoer.blur();
    else invoer.select();
  });

  return {
    werkplek: maak('div', {}, formulier),
    invoer,
    toonAntwoord() {
      formulier.replaceWith(zinMetPlek(vraag.zin, maak('b', { class: 'ingevuld' }, bijElkaar(vraag.antwoord))));
    },
  };
}

// vertalingNa:   de vertaling komt pas na het antwoord, want die kan het antwoord verklappen.
// antwoordKnop:  na twee fouten kan de leerling het goede antwoord bekijken.
const soorten = {
  kiezen: { maak: maakKiezen, vertalingNa: true, antwoordKnop: false },
  ordenen: { maak: maakOrdenen, vertalingNa: false, antwoordKnop: true },
  typen: { maak: maakTypen, vertalingNa: true, antwoordKnop: true },
};


// ---------- Een oefening ----------

function toonOefening(nr) {
  const oefening = les.oefeningen[nr];
  const vraagvak = maak('section', { class: 'vraag' });
  inhoud.replaceChildren(
    maak('h1', { tabindex: '-1' }, `Oefening ${nr + 1}: `, ...opmaak(oefening.titel)),
    maak('p', {}, ...opmaak(oefening.opdracht)),
    vraagvak,
    maak('details', {}, maak('summary', {}, 'Bekijk de uitleg nog een keer'), ...maakUitleg()));
  toonVraag(nr, vraagvak);
}

function toonVraag(nr, vraagvak) {
  const oefening = les.oefeningen[nr];
  const soort = soorten[oefening.type];
  const aantal = oefening.vragen.length;
  const vraag = oefening.vragen[vraagNummers[nr]];
  let fouten = 0;

  const teller = maak('h2', { class: 'teller', tabindex: '-1' }, `Vraag ${vraagNummers[nr] + 1} van ${aantal}`);
  const vulling = maak('span');
  const balk = maak('div', { class: 'voortgang', 'aria-hidden': 'true' }, vulling);
  const vulBalk = (klaar) => { vulling.style.width = `${(klaar / aantal) * 100}%`; };
  vulBalk(vraagNummers[nr]);
  const feedback = maak('div', { class: 'feedback', role: 'status', id: 'feedback' });
  const knoppen = maak('div', { class: 'knoppen' });

  function geefFeedback(stijl, teken, kop, regels = [], knop = null) {
    feedback.className = `feedback ${stijl}`;
    feedback.replaceChildren(
      maak('p', { class: 'feedback-kop' }, maak('span', { 'aria-hidden': 'true' }, teken), kop),
      ...regels.map((regel) => maak('p', {}, ...opmaak(regel))));
    if (knop) knoppen.replaceChildren(knop);
    zetInBeeld(knoppen);   // de knoppen staan onder de feedback
  }

  const deel = soort.maak(vraag, oefening, {
    goed: (extra) => rondAf('Goed!', '\u2713', extra),
    tip: (tekst) => geefFeedback('tip', '', tekst),
    fout(tekst) {
      fouten += 1;
      const antwoordKnop = fouten >= 2 && soort.antwoordKnop
        ? maakKnop('Laat het antwoord zien', 'knop rustig', () => rondAf('Dit is het goede antwoord', ''))
        : null;
      geefFeedback('is-fout', '\u2717', 'Nog niet goed', [tekst, 'Probeer het nog een keer.'], antwoordKnop);
    },
  });

  function rondAf(kop, teken, extra) {
    deel.toonAntwoord();
    vulBalk(vraagNummers[nr] + 1);

    const laatsteVraag = vraagNummers[nr] === aantal - 1;
    const laatsteOefening = nr === les.oefeningen.length - 1;
    let tekst = 'Volgende vraag';
    if (laatsteVraag) tekst = laatsteOefening ? 'Rond de les af' : `Naar oefening ${nr + 2}`;

    const volgende = maakKnop(tekst, 'knop', () => {
      if (laatsteVraag) {
        vraagNummers[nr] = 0;
        location.hash = laatsteOefening ? 'klaar' : `oefening-${nr + 2}`;
      } else {
        vraagNummers[nr] += 1;
        toonVraag(nr, vraagvak).focus();
      }
    });
    volgende.setAttribute('aria-describedby', 'feedback');
    // Wie Enter lang ingedrukt houdt, slaat de uitleg niet per ongeluk over.
    volgende.addEventListener('keydown', (toets) => { if (toets.repeat) toets.preventDefault(); });

    const regels = extra ? [extra, vraag.waarom] : [vraag.waarom];
    if (soort.vertalingNa) regels.push(`In het Nederlands: ${vraag.vertaling}`);
    geefFeedback('is-goed', teken, kop, regels, volgende);
    volgende.focus({ preventScroll: true });
  }

  vraagvak.replaceChildren(teller, balk, deel.werkplek, feedback, knoppen);
  return deel.invoer && !aanraakscherm.matches ? deel.invoer : teller;
}


// ---------- Van scherm naar scherm ----------

function toonKlaar() {
  vraagNummers.fill(0);
  inhoud.replaceChildren(
    maak('h1', { tabindex: '-1' }, 'Klaar!'),
    maak('p', {}, 'Goed geoefend. Je bent klaar met deze les.'),
    maak('div', { class: 'knoppen' },
      maak('a', { class: 'knop', href: 'index.html' }, 'Naar de startpagina'),
      maak('a', { class: 'knop rustig', href: '#uitleg' }, 'Doe de les nog een keer')));
}

function toonStappen(actief) {
  const stap = (adres, ...tekst) => {
    const link = maak('a', { href: `#${adres}` }, ...tekst);
    if (adres === actief) link.setAttribute('aria-current', 'step');
    return maak('li', {}, link);
  };
  stappen.replaceChildren(maak('ol', {},
    stap('uitleg', 'Uitleg'),
    ...les.oefeningen.map((_, i) => stap(`oefening-${i + 1}`,
      maak('span', { class: 'alleen-breed' }, 'Oefening '), `${i + 1}`))));
}

// Het deel na # in het adres bepaalt het scherm. Zo werkt ook de terugknop van de browser.
function toonScherm() {
  const adres = location.hash.slice(1);
  const nr = les.oefeningen.findIndex((_, i) => adres === `oefening-${i + 1}`);
  if (nr >= 0) toonOefening(nr);
  else if (adres === 'klaar') toonKlaar();
  else toonUitleg();
  toonStappen(nr >= 0 || adres === 'klaar' ? adres : 'uitleg');
}

function toonMelding(kop, tekst) {
  inhoud.replaceChildren(
    maak('h1', {}, kop),
    maak('p', {}, tekst),
    maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: 'index.html' }, 'Naar de startpagina')));
}

async function start() {
  if (location.protocol === 'file:') {
    return toonMelding('Zo kan de les niet openen',
      'Dubbelklik op het bestand test-starten in de map English Hub. Dan werkt de les wel.');
  }
  const naam = new URLSearchParams(location.search).get('les') ?? '';
  if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(naam)) {
    return toonMelding('Deze les bestaat niet', 'Kies een les op de startpagina.');
  }
  try {
    const antwoord = await fetch(`lessen/${naam}.json`);
    if (antwoord.status === 404) return toonMelding('Deze les bestaat niet', 'Kies een les op de startpagina.');
    if (!antwoord.ok) throw new Error(`Laden mislukt: ${antwoord.status}`);
    les = await antwoord.json();
  } catch (fout) {
    console.error(fout);
    return toonMelding('De les kan niet worden geladen', 'Controleer je internet en probeer het nog een keer.');
  }

  document.title = `${les.titel} - English Hub`;
  vraagNummers = les.oefeningen.map(() => 0);
  toonScherm();
  window.addEventListener('hashchange', () => {
    toonScherm();
    window.scrollTo(0, 0);
    inhoud.querySelector('h1').focus({ preventScroll: true });
  });
}

start();
