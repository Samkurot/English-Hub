'use strict';

// English Hub: de lespagina. De hulpjes staan in hulp.js.
// Adres van een les: les.html?les=pre-a1/to-be  ->  bestand lessen/pre-a1/to-be.json
// Er wordt niets opgeslagen. Wie de pagina sluit, begint later opnieuw.

const stappen = document.getElementById('stappen');
const aanraakscherm = matchMedia('(pointer: coarse)');
const minderBeweging = matchMedia('(prefers-reduced-motion: reduce)');
const MOEILIJK = { 1: 'Makkelijk', 2: 'Gemiddeld', 3: 'Moeilijk' };

let les;             // de inhoud van het lesbestand
let plaats;          // de plaats in het overzicht: niveau, groep, nummer en de volgende les
let vraagNummers;    // per oefening: bij welke vraag de leerling is
let naarVraag;       // brengt de leerling naar de vraag die nu op het scherm staat


// ---------- Hulpjes ----------

function maakKnop(tekst, stijl, bijKlik) {
  const knop = maak('button', { type: 'button', class: stijl }, tekst);
  knop.addEventListener('click', bijKlik);
  return knop;
}

// Hoe moeilijk een oefening is, bijvoorbeeld: ★★☆ Gemiddeld
function maakSterren(oefening) {
  const vol = '\u2605'.repeat(oefening.moeilijk);
  return maak('span', { class: 'sterren' },
    maak('span', { 'aria-hidden': 'true' }, vol + '\u2606'.repeat(3 - oefening.moeilijk)), MOEILIJK[oefening.moeilijk]);
}

// Maakt een Engelse zin. Op de plek van ___ komt het element dat je meegeeft.
function zinMetPlek(zin, element) {
  const [voor, na] = zin.split('___');
  return maak('p', { class: 'zin', lang: 'en' }, ...opmaak(voor), element, ...opmaak(na));
}

// Een zin met een vak om in te vullen. Een punt of aanhalingsteken blijft bij het vak op de regel.
function zinMetVak(zin, vak) {
  const [heel, voor, na] = zin.match(/(["'(]*)___([.,!?:;"')…]*)/);
  return zinMetPlek(zin.replace(heel, '___'), maak('span', { class: 'vast' }, voor, vak, na));
}

// Het goede antwoord zoals het in de zin komt. Aan het begin van een zin met een hoofdletter.
function ingevuld(vraag) {
  const vooraan = /(^|[.!?:] |\n)"?___/.test(vraag.zin);
  return maak('b', { class: 'ingevuld' }, bijElkaar(vooraan ? hoofdletter(vraag.antwoord) : vraag.antwoord));
}

// Schuift de pagina tot het element te zien is. Is het al te zien, dan gebeurt er niets.
function zetInBeeld(element) {
  element.scrollIntoView({ block: 'nearest', behavior: minderBeweging.matches ? 'auto' : 'smooth' });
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
  const { niveau, groep, nummer } = plaats;
  inhoud.replaceChildren(
    maak('div', { class: 'leskop' },
      maak('div', {},
        maak('p', { class: 'kruimel' }, maak('a', { href: `${niveau.id}.html#${groep.id}` }, `${niveau.naam}: ${groep.kop}`)),
        maak('div', { class: 'titel' },
          maak('span', { class: 'bord', 'aria-hidden': 'true' }, `${nummer}`),
          maak('h1', { tabindex: '-1' }, maak('span', { class: 'verborgen' }, `Les ${nummer}: `), maak('span', { lang: 'en' }, zonderSterren(les.titel)))),
        maak('p', {}, ...opmaak(les.doel))),
      maak('img', { class: 'lesfoto', src: `fotos/${niveau.id}-${groep.id}.webp`, alt: '', width: 720, height: 480 })),
    ...maakUitleg(),
    maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: '#oefening-1' }, 'Begin met oefening 1')),
    maak('h2', { class: 'deel' }, 'Of kies zelf een oefening'),
    maak('ul', { class: 'oefenkeuze' }, ...les.oefeningen.map((oefening, i) => maak('li', {},
      maak('a', { href: `#oefening-${i + 1}` },
        rondNummer(i + 1, 'Oefening'),
        maak('span', {}, ...opmaak(oefening.titel)),
        maak('span', {}, maakSterren(oefening), `, ${oefening.vragen.length} vragen`))))));
}


// ---------- De soorten oefeningen ----------
// Elke functie maakt een vraag en geeft twee dingen terug:
//   werkplek      wat de leerling ziet en kan doen
//   toonAntwoord  zet het goede antwoord in beeld
// Met goed(), fout(tekst) en tip(tekst) laat de vraag weten wat de leerling deed.
// Met goed([regels]) kies je zelf welke uitleg erbij komt. Anders is dat vraag.waarom.

function maakKiezen(vraag, oefening, { goed, fout }) {
  const plek = maak('span', { class: 'plek' }, maak('span', { class: 'verborgen', lang: 'nl' }, 'lege plek'));
  const zin = zinMetVak(vraag.zin, plek);
  const opties = vraag.opties ?? oefening.opties;
  const keuzes = opties.map((woord) => {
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

  // Lange keuzes staan op een telefoon onder elkaar. Vier keuzes staan twee aan twee.
  let stijl = 'keuzes';
  if (opties.length === 4) stijl += ' vier';
  else if (opties.some((keuze) => keuze.length > 4)) stijl += ' breed';

  return {
    werkplek: maak('div', {}, zin, maak('div', { class: stijl }, ...keuzes)),
    toonAntwoord() {
      zin.replaceWith(zinMetPlek(vraag.zin, ingevuld(vraag)));
      for (const knop of keuzes) {
        knop.setAttribute('aria-disabled', 'true');
        if (knop.textContent === vraag.antwoord) knop.classList.add('is-goed');
      }
    },
  };
}

function maakOrdenen(vraag, oefening, { goed, fout, tip }) {
  const { woorden } = vraag;
  const kaal = (zin) => zin.toLowerCase().replace(/[.!?]$|,/g, '');   // een komma telt niet mee
  let gekozen = [];   // de nummers van de gekozen woorden, op volgorde
  let gemaakteZin = vraag.antwoord;

  const zin = maak('div', { class: 'woorden', role: 'group', 'aria-label': 'Jouw zin', lang: 'en' });
  const bank = maak('div', { class: 'woorden bank', role: 'group', 'aria-label': 'Losse woorden', lang: 'en' });
  const controleer = maakKnop('Controleer', 'knop', kijkNa);
  const opnieuw = maakKnop('Opnieuw', 'knop rustig', () => { gekozen = []; teken(); });

  // Het laatste woord en het eindteken horen bij elkaar. Zo komt een punt nooit alleen op een regel.
  const metEindteken = (blokjes) => [...blokjes.slice(0, -1),
    maak('span', { class: 'slot' }, blokjes.at(-1), maak('span', { class: 'punt' }, vraag.antwoord.slice(-1)))];

  // Onzichtbare woorden houden de ruimte vrij. Zo verspringt er niets tijdens het kiezen.
  const volgordes = [vraag.antwoord, ...(vraag.ookGoed ?? [])].map((goedeZin) => goedeZin.slice(0, -1).split(' '));
  const ruimte = [woorden, ...volgordes].map((rij) => maak('div', { class: 'woorden ruimte', 'aria-hidden': 'true' },
    ...metEindteken(rij.map((woord) => maak('span', { class: 'woord' }, hoofdletter(woord))))));

  function teken() {
    const blokjes = gekozen.map((nummer, plaats) => {
      const woord = plaats === 0 ? hoofdletter(woorden[nummer]) : woorden[nummer];
      return maakKnop(woord, 'woord', () => {
        gekozen = gekozen.filter((n) => n !== nummer);
        teken();
        bank.children[nummer].focus();
      });
    });
    zin.replaceChildren(...(gekozen.length === woorden.length ? metEindteken(blokjes) : blokjes));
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
    const gemaakt = kaal(gekozen.map((nummer) => woorden[nummer]).join(' '));
    if (gemaakt === kaal(vraag.antwoord)) return goed();
    const andereVolgorde = vraag.ookGoed?.find((zin) => kaal(zin) === gemaakt);
    if (andereVolgorde) {
      gemaakteZin = andereVolgorde;
      return goed([`Deze volgorde kan ook: *${vraag.antwoord}*`]);
    }
    const eigenFout = Object.keys(vraag.fout ?? {}).find((zin) => kaal(zin) === gemaakt);
    if (eigenFout) return fout(vraag.fout[eigenFout]);
    const { begintMet, anders } = oefening.fout;
    fout(begintMet?.woorden.includes(gemaakt.split(' ')[0]) ? begintMet.tekst : anders);
  }

  const doen = maak('div', {},
    maak('div', { class: 'zinvak' }, ...ruimte, zin),
    maak('p', { class: 'klein' }, 'Foutje? Klik op het woord in je zin. Dan gaat het terug.'),
    bank,
    maak('div', { class: 'knoppen' }, controleer, opnieuw));
  teken();

  return {
    werkplek: maak('div', {}, doen),
    toonAntwoord() {
      doen.replaceWith(maak('p', { class: 'zin', lang: 'en' }, maak('b', { class: 'ingevuld' }, gemaakteZin)));
    },
  };
}

function maakTypen(vraag, oefening, { goed, fout, tip }) {
  // Het vak is bij elke vraag even breed. Zo verklapt het niet hoe lang het antwoord is.
  const lang = oefening.vragen.some((v) => v.antwoord.length > 8);
  const invoer = maak('input', {
    class: lang ? 'invoer lang' : 'invoer', type: 'text', lang: 'en', 'aria-label': 'Typ wat er ontbreekt',
    autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
  });
  const formulier = maak('form', {},
    zinMetVak(vraag.zin, invoer),
    maak('div', { class: 'knoppen' }, maak('button', { type: 'submit', class: 'knop' }, 'Controleer')));

  // Hoofdletters, extra spaties en een punt achter het antwoord tellen niet als fout.
  // Telefoons maken van ' vaak een krul (\u2019). Dat is ook goed.
  const netjes = (tekst) => tekst.toLowerCase().replace(/[\u2018\u2019`\u00b4]/g, "'").replace(/\s+/g, ' ')
    .trim().replace(/[\s.,!?]+$/, '');
  const zonderTeken = (tekst) => tekst.replaceAll("'", '');
  const antwoord = netjes(vraag.antwoord);
  const ookGoed = new Map(Object.entries(vraag.ookGoed ?? {}));
  const bijFout = new Map(Object.entries({ ...oefening.fout, ...vraag.fout }));

  function uitlegBij(getypt) {
    if (bijFout.has(getypt)) return bijFout.get(getypt);
    if (zonderTeken(getypt) === zonderTeken(antwoord)) {
      return antwoord.includes("'") ? "Bijna goed. Er hoort een ' in. Kijk goed op welke plek." : "Bijna goed. Hier hoort geen ' in.";
    }
    return oefening.fout.anders;
  }

  invoer.addEventListener('input', () => invoer.removeAttribute('aria-invalid'));
  formulier.addEventListener('submit', (gebeurtenis) => {
    gebeurtenis.preventDefault();
    const getypt = netjes(invoer.value);
    if (getypt === antwoord) return goed();
    if (ookGoed.has(getypt)) return goed([ookGoed.get(getypt), vraag.waarom]);
    if (getypt) {
      invoer.setAttribute('aria-invalid', 'true');
      fout(uitlegBij(getypt));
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
      formulier.replaceWith(zinMetPlek(vraag.zin, ingevuld(vraag)));
    },
  };
}

// antwoordKnop: na twee fouten kan de leerling het goede antwoord bekijken.
const soorten = {
  kiezen: { maak: maakKiezen, antwoordKnop: false },
  ordenen: { maak: maakOrdenen, antwoordKnop: true },
  typen: { maak: maakTypen, antwoordKnop: true },
};


// ---------- Een oefening ----------

function toonOefening(nr) {
  const oefening = les.oefeningen[nr];
  const vraagvak = maak('section', { class: 'vraag' });
  inhoud.replaceChildren(
    maak('div', { class: 'oefenkop' },
      maak('p', { class: 'label' }, `Oefening ${nr + 1}`, maakSterren(oefening)),
      maak('h1', { tabindex: '-1' }, maak('span', { class: 'verborgen' }, `Oefening ${nr + 1}: `), ...opmaak(oefening.titel)),
      maak('p', {}, ...opmaak(oefening.opdracht))),
    vraagvak,
    maak('details', {}, maak('summary', {}, 'Bekijk de uitleg nog een keer'), ...maakUitleg()));
  toonVraag(nr, vraagvak);
}

// Een verhaal groeit: de zinnen die al klaar zijn, blijven boven de vraag staan.
function maakVerhaal(oefening, aantalKlaar) {
  return maak('div', { class: 'verhaal' }, maak('h3', { lang: 'en' }, oefening.verhaal),
    ...oefening.vragen.slice(0, aantalKlaar).map((vraag) => zinMetPlek(vraag.zin, ingevuld(vraag))));
}

function toonVraag(nr, vraagvak) {
  const oefening = les.oefeningen[nr];
  const soort = soorten[oefening.type];
  const aantal = oefening.vragen.length;
  const vraag = oefening.vragen[vraagNummers[nr]];
  let fouten = 0;

  const verhaal = oefening.verhaal ? [maakVerhaal(oefening, vraagNummers[nr])] : [];

  // De vertaling staat er vooraf als de leerling die nodig heeft. Anders komt hij pas na
  // het antwoord, want de vertaling kan het antwoord verklappen.
  const vertalingVooraf = oefening.vertalingVooraf ?? oefening.type === 'ordenen';
  const opgave = [];
  if (vertalingVooraf) opgave.push(maak('p', { class: 'opgave' }, 'In het Nederlands: ', maak('b', {}, vraag.vertaling)));
  if (vraag.woord) opgave.push(maak('p', { class: 'opgave' }, `${oefening.woordUitleg ?? 'Gebruik dit woord'}: `, maak('b', { lang: oefening.woordTaal ?? 'en' }, vraag.woord)));

  const teller = maak('h2', { class: 'teller', tabindex: '-1' }, `Vraag ${vraagNummers[nr] + 1} van ${aantal}`);
  const vulling = maak('span');
  const balk = maak('div', { class: 'voortgang', 'aria-hidden': 'true' }, vulling);
  const vulBalk = (klaar) => { vulling.style.width = `${(klaar / aantal) * 100}%`; };
  vulBalk(vraagNummers[nr]);
  const feedback = maak('div', { class: 'feedback', role: 'status', id: 'feedback' });
  const knoppen = maak('div', { class: 'knoppen' });
  const onder = maak('div', { class: 'onder' }, feedback, knoppen);

  function geefFeedback(stijl, teken, kop, regels = [], knop = null) {
    feedback.className = `feedback ${stijl}`;
    feedback.replaceChildren(
      maak('p', { class: 'feedback-kop' }, maak('span', { 'aria-hidden': 'true' }, teken), kop),
      ...regels.map((regel) => maak('p', {}, ...opmaak(regel))));
    if (knop) knoppen.replaceChildren(knop);
    zetInBeeld(onder);
  }

  const deel = soort.maak(vraag, oefening, {
    goed: (regels) => rondAf('Goed!', '\u2713', regels),
    tip: (tekst) => geefFeedback('tip', '', tekst),
    fout(tekst) {
      fouten += 1;
      const antwoordKnop = fouten >= 2 && soort.antwoordKnop
        ? maakKnop('Laat het antwoord zien', 'knop rustig', () => rondAf('Dit is het goede antwoord', ''))
        : null;
      geefFeedback('is-fout', '\u2717', 'Nog niet goed', [tekst, 'Probeer het nog een keer.'], antwoordKnop);
    },
  });

  function rondAf(kop, teken, regels = [vraag.waarom]) {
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
        toonVraag(nr, vraagvak);
        naarVraag();
      }
    });
    volgende.setAttribute('aria-describedby', 'feedback');
    // Wie Enter lang ingedrukt houdt, slaat de uitleg niet per ongeluk over.
    volgende.addEventListener('keydown', (toets) => { if (toets.repeat) toets.preventDefault(); });

    const vertaling = vertalingVooraf ? [] : [`In het Nederlands: ${vraag.vertaling}`];
    geefFeedback('is-goed', teken, kop, [...regels, ...vertaling], volgende);
    volgende.focus({ preventScroll: true });
  }

  vraagvak.replaceChildren(teller, balk, ...verhaal, ...opgave, deel.werkplek, onder);
  naarVraag = () => {
    (deel.invoer && !aanraakscherm.matches ? deel.invoer : teller).focus({ preventScroll: true });
    zetInBeeld(verhaal.length ? deel.werkplek : teller);
  };
}


// ---------- Van scherm naar scherm ----------

function toonKlaar() {
  vraagNummers.fill(0);
  const { niveau, nummer, volgende } = plaats;
  const knoppen = [
    maak('a', { class: 'knop rustig', href: '#uitleg' }, 'Doe deze les nog een keer'),
    maak('a', { class: 'knop rustig', href: `${niveau.id}.html` }, `Alle lessen van ${niveau.naam}`)];
  const tekst = [maak('p', {}, `Goed geoefend. Je bent klaar met les ${nummer}.`)];
  if (volgende) {
    const naam = volgende.niveau === niveau ? `les ${volgende.nummer}` : `${volgende.niveau.naam}, les ${volgende.nummer}`;
    tekst.push(maak('p', {}, `Hierna komt ${naam}: `, maak('b', { lang: 'en' }, volgende.titel), ` (${volgende.nl})`));
    knoppen.unshift(maak('a', { class: 'knop', href: `les.html?les=${volgende.adres}` }, `Naar ${naam}`));
  }
  inhoud.replaceChildren(maak('div', { class: 'klaar' },
    maak('img', { src: 'fotos/ballon.webp', alt: '', width: 720, height: 480 }),
    maak('div', {}, maak('h1', { tabindex: '-1' }, 'Klaar!'), ...tekst, maak('div', { class: 'knoppen' }, ...knoppen))));
}

function toonStappen(actief) {
  const stap = (adres, ...tekst) => {
    const link = maak('a', { href: `#${adres}` }, ...tekst);
    if (adres === actief) link.setAttribute('aria-current', 'step');
    return maak('li', {}, link);
  };
  stappen.replaceChildren(maak('ol', {},
    stap('uitleg', maak('span', { class: 'nummer regels' }), 'Uitleg'),
    ...les.oefeningen.map(({ moeilijk }, i) => stap(`oefening-${i + 1}`,
      rondNummer(i + 1, 'Oefening'),
      maak('span', { class: 'verborgen' }, MOEILIJK[moeilijk]),
      maak('span', { class: 'ster', 'aria-hidden': 'true' }, '\u2605'.repeat(moeilijk))))));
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

// Alle lessen op een rij, met bij elke les het niveau, de groep, het nummer en de volgende les.
function zetOpRij(overzicht) {
  const rij = overzicht.flatMap((niveau) => niveau.groepen
    .flatMap((groep) => groep.lessen.map((l) => ({ ...l, adres: `${niveau.map}/${l.id}`, niveau, groep })))
    .map((l, i) => ({ ...l, nummer: i + 1 })));
  rij.forEach((l, i) => { l.volgende = rij[i + 1]; });
  return rij;
}

begin(async (overzicht) => {
  const adres = new URLSearchParams(location.search).get('les');
  plaats = zetOpRij(overzicht).find((l) => l.adres === adres);
  if (!plaats) return toonMelding('Deze les bestaat niet', 'Kies een les op de startpagina.');
  les = await haal(`lessen/${adres}.json`);

  const { niveau, nummer } = plaats;
  document.title = `Les ${nummer}: ${zonderSterren(les.titel)} - English Hub`;
  document.body.dataset.niveau = niveau.id;
  document.querySelector(`.kop a[href="${niveau.id}.html"]`)?.setAttribute('aria-current', 'true');
  vraagNummers = les.oefeningen.map(() => 0);
  toonScherm();
  window.addEventListener('hashchange', () => {
    toonScherm();
    window.scrollTo(0, 0);
    inhoud.querySelector('h1').focus({ preventScroll: true });
  });
});
