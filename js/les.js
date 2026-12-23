'use strict';

// English Hub: een les, met uitleg en oefeningen.
// Adres van een les: les.html?les=pre-a1/to-be  ->  bestand lessen/pre-a1/to-be.json
// De hulpjes maak(), alleLessen() en begin() komen uit js/hulp.js.
// Er wordt niets opgeslagen. Wie de pagina sluit, begint later opnieuw.

const stappen = document.getElementById('stappen');
const aanraakscherm = matchMedia('(pointer: coarse)');
const minderBeweging = matchMedia('(prefers-reduced-motion: reduce)');
const MOEILIJK = { 1: 'Makkelijk', 2: 'Gemiddeld', 3: 'Moeilijk' };

let les;             // de inhoud van het lesbestand
let plaats;          // de les in het overzicht: naam, voorbeeld, niveau, onderwerp en nummer
let aantalLessen;    // hoeveel lessen dit niveau heeft
let volgendeLes;     // de les die hierna komt
let vraagNummers;    // per oefening: bij welke vraag de leerling is
let naarVraag;       // brengt de leerling naar de vraag die nu op het scherm staat


// ---------- Hulpjes ----------

// Houdt twee woorden, zoals "is not", samen op één regel.
function bijElkaar(tekst) {
  return tekst.replace(/^(\S+) (\S+)$/, '$1\u00a0$2');
}

// Maakt van *woord* een vet Engels woord. Een los ' blijft bij het woord ervoor staan.
function opmaak(tekst) {
  return tekst.replace(/ '(?=\s|$)/g, "\u00a0'").split('*').map((deel, i) => (i % 2 ? maak('b', { lang: 'en' }, bijElkaar(deel)) : deel));
}

function hoofdletter(woord) {
  return woord[0].toUpperCase() + woord.slice(1);
}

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

// Maakt een Engelse zin. Op de plek van ___ komt wat je meegeeft.
function zinMetPlek(zin, ...elementen) {
  const [voor, na] = zin.split('___');
  return maak('p', { class: 'zin', lang: 'en' }, ...opmaak(voor), ...elementen, ...opmaak(na));
}

// Een zin met een vak om in te vullen. Een punt of aanhalingsteken blijft bij het vak op de regel.
function zinMetVak(zin, vak, ...ervoor) {
  const [heel, voor, na] = zin.match(/(["'(]*)___([.,!?:;"')…]*)/);
  return zinMetPlek(zin.replace(heel, '___'), ...ervoor, maak('span', { class: 'vast' }, voor, vak, na));
}

// Een woord zoals het op de lege plek komt. Aan het begin van een zin met een hoofdletter.
function opDePlek(vraag, woord) {
  return /(^|[.!?:] |\n)"?___/.test(vraag.zin) ? hoofdletter(woord) : woord;
}

// Het goede antwoord, met een blauw vakje erachter
function ingevuld(vraag) {
  return maak('b', { class: 'ingevuld' }, bijElkaar(opDePlek(vraag, vraag.antwoord)));
}

// Maakt een getypt antwoord netjes. Hoofdletters, extra spaties en leestekens tellen niet als fout.
// Telefoons maken van ' vaak een krul (\u2019). Dat is ook goed.
function netjes(tekst) {
  return tekst.toLowerCase().replace(/[\u2018\u2019`\u00b4]/g, "'").replace(/\s+/g, ' ').trim().replace(/[\s.,!?]+$/, '');
}

const zonderTeken = (tekst) => tekst.replaceAll("'", '');

// Voor een vak waarin de leerling typt: de browser verbetert niets.
const TYPVAK = { lang: 'en', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' };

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
    maak('section', { class: 'lesvak donker' },
      maak('div', {},
        maak('p', {}, maak('span', { class: 'niveau' }, niveau.naam), ` Les ${nummer} van ${aantalLessen}`),
        maak('h1', { tabindex: '-1' }, maak('span', { class: 'verborgen' }, `Les ${nummer}: `), maak('span', { lang: 'en' }, plaats.titel)),
        maak('p', {}, plaats.nl),
        maak('p', { class: 'vb', lang: 'en' }, plaats.voorbeeld)),
      maak('img', { src: `fotos/${niveau.id}-${groep.id}.webp`, alt: '', width: 720, height: 480 })),
    maak('p', { class: 'doel' }, ...opmaak(les.doel)),
    ...maakUitleg(),
    maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: '#oefening-1' }, 'Begin met oefening 1')),
    maak('h2', { class: 'kies' }, 'Of kies zelf een oefening'),
    maak('ul', { class: 'oefenkeuze' }, ...les.oefeningen.map((oefening, i) => maak('li', {},
      maak('a', { href: `#oefening-${i + 1}` },
        maak('span', { class: 'vakje' }, maak('span', { class: 'verborgen' }, 'Oefening '), `${i + 1}`),
        maak('span', {}, ...opmaak(oefening.titel)),
        maak('span', {}, maakSterren(oefening), `, ${oefening.vragen.length} vragen`))))));
}


// ---------- De soorten vragen ----------
// Elke functie maakt een vraag en geeft dit terug:
//   werkplek      wat de leerling ziet en kan doen
//   toonAntwoord  zet het goede antwoord in beeld
//   uitleg        de regels die na het antwoord komen. Zonder uitleg is dat vraag.waarom.
// Met goed(), fout(tekst) en tip(tekst) laat de vraag weten wat de leerling deed.
// Met goed([regels]) komen er andere regels bij het antwoord.

// Kies het woord dat op de lege plek past. Heeft de vraag geen zin? Dan zijn de keuzes zelf hele zinnen.
function maakKiezen(vraag, oefening, { goed, fout }) {
  const plek = maak('span', { class: 'plek' }, maak('span', { class: 'verborgen', lang: 'nl' }, 'lege plek'));
  const zin = vraag.zin ? zinMetVak(vraag.zin, plek) : maak('div', { class: 'geen-zin' });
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
  if (!vraag.zin) stijl += ' zinnen';
  else if (opties.length === 4) stijl += ' vier';
  else if (opties.some((keuze) => keuze.length > 4)) stijl += ' breed';

  return {
    werkplek: maak('div', {}, zin, maak('div', { class: stijl }, ...keuzes)),
    toonAntwoord() {
      if (vraag.zin) zin.replaceWith(zinMetPlek(vraag.zin, ingevuld(vraag)));
      for (const knop of keuzes) {
        knop.setAttribute('aria-disabled', 'true');
        if (knop.textContent === vraag.antwoord) knop.classList.add('is-goed');
      }
    },
  };
}

// Eén woord in de zin is fout. De leerling klikt op dat woord.
function maakFoutZoeken(vraag, oefening, { goed, fout }) {
  const maakWoord = (stuk) => {
    if (stuk.endsWith(':')) return maak('b', { class: 'spreker' }, stuk);   // wie er praat, zoals Tom:
    const isFout = stuk.includes('___');
    const woord = stuk.replace('___', opDePlek(vraag, vraag.foutWoord));
    const knop = maakKnop(woord, 'woord', () => {
      if (isFout) return goed();
      if (knop.hasAttribute('aria-disabled')) return;
      knop.setAttribute('aria-disabled', 'true');
      fout(`Dit woord is goed: *${woord.replace(/[.,!?"]/g, '')}*. ${vraag.tip}`);
    });
    return knop;
  };
  const zin = maak('div', { class: 'zoekzin', lang: 'en' }, ...vraag.zin.replaceAll('*', '').split('\n')
    .map((regel) => maak('div', { class: 'woorden' }, ...regel.split(' ').map(maakWoord))));

  return {
    werkplek: maak('div', {}, zin),
    uitleg: [`Fout was: *${vraag.foutWoord}*. Goed is: *${vraag.antwoord}*.`, vraag.waarom],
    toonAntwoord() {
      zin.replaceWith(zinMetPlek(vraag.zin, ingevuld(vraag)));
    },
  };
}

// Maak een zin van losse woorden. Bij vraag.over blijft er één woord liggen.
function maakOrdenen(vraag, oefening, { goed, fout, tip }) {
  const { woorden, over } = vraag;
  const nodig = woorden.length - (over ? 1 : 0);
  const kaal = (zin) => zin.toLowerCase().replace(/[.!?]$|,/g, '');   // een komma telt niet mee
  let gekozen = [];   // de nummers van de gekozen woorden, op volgorde
  let gemaakteZin = vraag.antwoord;

  const zin = maak('div', { class: 'woorden', role: 'group', 'aria-label': 'Jouw zin', lang: 'en' });
  const bank = maak('div', { class: 'woorden bank', role: 'group', 'aria-label': 'Losse woorden', lang: 'en' });
  const controleer = maakKnop('Controleer', 'knop', kijkNa);
  const opnieuw = maakKnop('Opnieuw', 'knop lijn', () => { gekozen = []; teken(); });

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
    zin.replaceChildren(...(gekozen.length === nodig ? metEindteken(blokjes) : blokjes));
    if (gekozen.length === 0) zin.append(maak('span', { class: 'klein', lang: 'nl' }, 'Kies het eerste woord.'));

    bank.replaceChildren(...woorden.map((woord, nummer) => {
      if (gekozen.includes(nummer)) return maak('span', { class: 'woord is-weg', 'aria-hidden': 'true' }, woord);
      return maakKnop(woord, 'woord', () => {
        gekozen.push(nummer);
        teken();
        (gekozen.length < nodig ? bank.querySelector('button') : controleer).focus();
      });
    }));
  }

  function kijkNa() {
    if (gekozen.length < nodig) return tip(over ? 'Je zin is nog niet af. Er blijft maar één woord over.' : 'Gebruik eerst alle woorden.');
    if (gekozen.length > nodig) return tip('Eén woord hoort niet in de zin. Klik op dat woord. Dan gaat het terug.');
    const gemaakt = kaal(gekozen.map((nummer) => woorden[nummer]).join(' '));
    if (gemaakt === kaal(vraag.antwoord)) return goed();
    const andereVolgorde = vraag.ookGoed?.find((zin) => kaal(zin) === gemaakt);
    if (andereVolgorde) {
      gemaakteZin = andereVolgorde;
      return goed([`Deze volgorde kan ook: *${vraag.antwoord}*`]);
    }
    if (over && gekozen.some((nummer) => woorden[nummer] === over)) return fout('Er staat een woord in je zin dat er niet in hoort. Kijk ook naar het woord dat je over hebt.');
    const eigenFout = Object.keys(vraag.fout ?? {}).find((zin) => kaal(zin) === gemaakt);
    if (eigenFout) return fout(vraag.fout[eigenFout]);
    if (vraag.van) return fout(hoeVerGoed(gemaakt.split(' ')));
    const { begintMet, anders } = oefening.fout;
    fout(begintMet?.woorden.includes(gemaakt.split(' ')[0]) ? begintMet.tekst : anders);
  }

  // Bij een zin die je ombouwt: vertel tot waar de zin goed is.
  function hoeVerGoed(rij) {
    const goedeRijen = [vraag.antwoord, ...(vraag.ookGoed ?? [])].map((zin) => kaal(zin).split(' '));
    const aantal = Math.max(...goedeRijen.map((goede) => rij.findIndex((woord, i) => woord !== goede[i])));
    if (aantal < 1) return 'Het eerste woord klopt nog niet. Lees de opdracht nog een keer.';
    const begin = gekozen.slice(0, aantal).map((nummer) => woorden[nummer]).join(' ');
    return `Het begin is goed: *${hoofdletter(begin)}*. Kijk nog eens naar de woorden erachter.`;
  }

  const doen = maak('div', {},
    maak('div', { class: 'zinvak' }, ...ruimte, zin),
    maak('p', { class: 'klein' }, 'Foutje? Klik op het woord in je zin. Dan gaat het terug.'),
    bank,
    maak('div', { class: 'knoppen' }, controleer, opnieuw));
  teken();

  return {
    werkplek: maak('div', {}, doen),
    uitleg: over ? [vraag.waarom, `Dit woord heb je niet nodig: *${over}*.`] : [vraag.waarom],
    toonAntwoord() {
      doen.replaceWith(maak('p', { class: 'zin', lang: 'en' }, maak('b', { class: 'ingevuld' }, gemaakteZin)));
    },
  };
}

// Typ het woord dat op de lege plek past. Bij vraag.foutWoord staat er een fout woord: typ het goede.
function maakTypen(vraag, oefening, { goed, fout, tip }) {
  // Het vak is bij elke vraag even breed. Zo verklapt het niet hoe lang het antwoord is.
  // Het is zo breed als het langste antwoord van de oefening.
  const langste = Math.max(...oefening.vragen.map((v) => (v.zin ? v.antwoord.length : 0)));
  const invoer = maak('input', { class: langste > 8 ? 'invoer lang' : 'invoer', style: `--letters: ${langste}`, type: 'text', 'aria-label': 'Typ wat er ontbreekt', ...TYPVAK });
  const foutWoord = vraag.foutWoord ? [maak('span', { class: 'foutwoord' },
    maak('span', { class: 'verborgen', lang: 'nl' }, 'Fout: '), opDePlek(vraag, vraag.foutWoord)), ' '] : [];
  const formulier = maak('form', {},
    zinMetVak(vraag.zin, invoer, ...foutWoord),
    maak('div', { class: 'knoppen' }, maak('button', { type: 'submit', class: 'knop' }, 'Controleer')));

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

// Korte vormen worden lang. Zo is "she isn't" hetzelfde als "she is not".
// Soms kan een korte vorm twee dingen zijn: "he's" is "he is" of "he has", "I'd" is "I would" of "I had".
const KORT = [['is', 'would'], ['has', 'would'], ['is', 'had'], ['has', 'had']];
function maakLang(zin, [s, d] = KORT[0]) {
  return zin.replace(/\bwon't\b/g, 'will not').replace(/\bcan't\b|\bcannot\b/g, 'can not').replace(/n't\b/g, ' not')
    .replace(/\b(he|she|it|that|there|here|what|who|where|when|how)'s\b/g, `$1 ${s}`)
    .replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will').replace(/'d\b/g, ` ${d}`);
}

// Vergelijkt de getypte zin met de goede zin. Zegt wat er nog niet klopt, maar geeft het antwoord niet.
function watKloptNiet(getypt, goedeZin) {
  if (zonderTeken(getypt) === zonderTeken(goedeZin)) return "Bijna goed. Kijk goed naar het teken '. Staat het op de goede plek?";
  const nodig = maakLang(goedeZin).split(' ');
  const teVeel = [];   // getypte woorden die niet in de goede zin staan
  for (const woord of getypt.split(' ')) {
    for (const deel of maakLang(woord).split(' ')) {
      const i = nodig.indexOf(deel);
      if (i >= 0) nodig.splice(i, 1);
      else if (!teVeel.includes(woord)) teVeel.push(woord);
    }
  }
  if (teVeel.length === 0 && nodig.length === 0) return 'Alle woorden zijn goed. Alleen de volgorde klopt nog niet.';
  if (teVeel.length === 0) return nodig.length === 1 ? 'Bijna goed. Er mist nog één woord.' : 'Er missen nog een paar woorden.';
  if (teVeel.length === 1) return nodig.length === 0 ? `Dit woord hoort niet in de zin: *${teVeel[0]}*.` : `Dit woord klopt nog niet: *${teVeel[0]}*.`;
  if (teVeel.length === 2) return `Deze woorden kloppen nog niet: *${teVeel[0]}* en *${teVeel[1]}*.`;
  return null;
}

// Typ een hele zin. De leerling maakt hem van een andere zin: vraag.van.
function maakZinTypen(vraag, oefening, { goed, fout, tip }) {
  const invoer = maak('textarea', { class: 'invoer heel', rows: 2, 'aria-label': 'Typ de hele zin', enterkeyhint: 'done', ...TYPVAK });
  const formulier = maak('form', {}, invoer,
    maak('div', { class: 'knoppen' }, maak('button', { type: 'submit', class: 'knop' }, 'Controleer')));

  // Een komma telt niet mee. Korte en lange vormen zijn allebei goed.
  const kaal = (zin) => netjes(zin).replaceAll(',', '');
  const vormen = (zin) => KORT.map((kort) => maakLang(kaal(zin), kort));
  const goedeVormen = [vraag.antwoord, ...(vraag.ookGoed ?? [])].flatMap(vormen);
  const isGoed = (getypt) => vormen(getypt).some((vorm) => goedeVormen.includes(vorm)
    || ['is', 'has'].some((s) => goedeVormen.includes(vorm.replace(/'s\b/g, ` ${s}`))));   // Tom's older = Tom is older

  function uitlegBij(getypt) {
    if (getypt === kaal(vraag.van)) return 'Dit is nog dezelfde zin. Wat moet er anders?';
    return watKloptNiet(getypt, kaal(vraag.antwoord)) ?? 'Er klopt nog meer niet. Lees de opdracht en de zin nog een keer.';
  }

  // Met Enter controleer je de zin. Je begint dus geen nieuwe regel.
  invoer.addEventListener('keydown', (toets) => {
    if (toets.key !== 'Enter') return;
    toets.preventDefault();
    if (!toets.repeat) formulier.requestSubmit();
  });
  invoer.addEventListener('input', () => {
    invoer.removeAttribute('aria-invalid');
    // Past de zin niet meer in het vak? Dan komt er een regel bij.
    while (invoer.scrollHeight > invoer.clientHeight + 4 && invoer.rows < 6) invoer.rows += 1;
  });
  formulier.addEventListener('submit', (gebeurtenis) => {
    gebeurtenis.preventDefault();
    const getypt = kaal(invoer.value);
    if (getypt === kaal(vraag.antwoord)) return goed();
    if (getypt !== kaal(vraag.van) && isGoed(getypt)) {
      return goed([`Jouw zin is goed. Zo kan het ook: *${vraag.antwoord}*`, vraag.waarom]);
    }
    if (getypt) {
      invoer.setAttribute('aria-invalid', 'true');
      fout(uitlegBij(getypt));
    } else {
      tip('Typ eerst een zin in het vak.');
    }
    if (aanraakscherm.matches) invoer.blur();
    else invoer.focus();
  });

  return {
    werkplek: maak('div', {}, formulier),
    invoer,
    toonAntwoord() {
      formulier.replaceWith(maak('p', { class: 'zin', lang: 'en' }, maak('b', { class: 'ingevuld' }, vraag.antwoord)));
    },
  };
}

// antwoordKnop: na twee fouten kan de leerling het goede antwoord bekijken.
const soorten = {
  kiezen: { maak: maakKiezen, antwoordKnop: false },
  'fout-zoeken': { maak: maakFoutZoeken, antwoordKnop: true },
  ordenen: { maak: maakOrdenen, antwoordKnop: true },
  typen: { maak: maakTypen, antwoordKnop: true },
  'zin-typen': { maak: maakZinTypen, antwoordKnop: true },
};


// ---------- Een oefening ----------

function toonOefening(nr) {
  const oefening = les.oefeningen[nr];
  const vraagvak = maak('section', { class: 'vraag' });
  inhoud.replaceChildren(
    maak('div', { class: 'oefenkop' },
      maak('p', { class: 'waar' }, maak('span', { class: 'niveau' }, `Les ${plaats.nummer}`), ' ', maak('span', { lang: 'en' }, plaats.titel)),
      maak('p', { class: 'label' }, `Oefening ${nr + 1}`, maakSterren(oefening)),
      maak('h1', { tabindex: '-1' }, maak('span', { class: 'verborgen' }, `Oefening ${nr + 1}: `), ...opmaak(oefening.titel))),
    vraagvak,
    maak('details', {}, maak('summary', {}, 'Bekijk de uitleg nog een keer'), ...maakUitleg()));
  toonVraag(nr, vraagvak);
}

// Sommige oefeningen gaan over een tekst, zoals een verhaal of een chat. Bij de eerste vraag van zo'n
// tekst staat de naam: vraag.tekst. De zinnen die al klaar zijn, blijven boven de vraag staan.
function maakTekst(vragen, nu) {
  const begin = vragen.findLastIndex((vraag, i) => i <= nu && vraag.tekst);
  if (begin < 0) return [];
  return [maak('div', { class: 'verhaal' }, maak('h3', { lang: 'en' }, vragen[begin].tekst),
    ...vragen.slice(begin, nu).map((vraag) => zinMetPlek(vraag.zin, ingevuld(vraag))))];
}

// Wat de leerling moet doen. Verandert de opdracht halverwege? Dan staat er een blauw kaartje voor.
function maakOpdracht(oefening, nu) {
  const [opdracht, vorige] = [nu, nu - 1].map((i) => oefening.vragen[i]?.opdracht ?? oefening.opdracht);
  const kaartje = opdracht === vorige ? [] : [maak('span', { class: 'let-op' }, 'Andere opdracht'), ' '];
  return maak('p', { class: 'opdracht' }, ...kaartje, ...opmaak(opdracht));
}

function toonVraag(nr, vraagvak) {
  const oefening = les.oefeningen[nr];
  const aantal = oefening.vragen.length;
  const vraag = oefening.vragen[vraagNummers[nr]];
  const soort = soorten[vraag.soort ?? oefening.type];
  let fouten = 0;

  const tekst = maakTekst(oefening.vragen, vraagNummers[nr]);

  // De vertaling staat er vooraf als de leerling die nodig heeft. Anders komt hij pas na
  // het antwoord, want de vertaling kan het antwoord verklappen.
  const vertalingVooraf = !vraag.van && (oefening.vertalingVooraf ?? oefening.type === 'ordenen');
  const opgave = [maakOpdracht(oefening, vraagNummers[nr])];
  if (vraag.van) opgave.push(maak('p', { class: 'zin van', lang: 'en' }, vraag.van));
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
        ? maakKnop('Laat het antwoord zien', 'knop lijn', () => rondAf('Dit is het goede antwoord', ''))
        : null;
      geefFeedback('is-fout', '\u2717', 'Nog niet goed', [tekst, 'Probeer het nog een keer.'], antwoordKnop);
    },
  });

  function rondAf(kop, teken, regels = deel.uitleg ?? [vraag.waarom]) {
    deel.toonAntwoord();
    vulBalk(vraagNummers[nr] + 1);

    const laatsteVraag = vraagNummers[nr] === aantal - 1;
    const laatsteOefening = nr === les.oefeningen.length - 1;
    let naam = 'Volgende vraag';
    if (laatsteVraag) naam = laatsteOefening ? 'Rond de les af' : `Naar oefening ${nr + 2}`;

    const volgende = maakKnop(naam, 'knop', () => {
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

  vraagvak.replaceChildren(teller, balk, ...tekst, ...opgave, deel.werkplek, onder);
  naarVraag = () => {
    (deel.invoer && !aanraakscherm.matches ? deel.invoer : teller).focus({ preventScroll: true });
    zetInBeeld(tekst.length ? deel.werkplek : teller);
  };
}


// ---------- Van scherm naar scherm ----------

function toonKlaar() {
  vraagNummers.fill(0);
  const { niveau, nummer, titel } = plaats;
  const tekst = [maak('p', {}, `Goed geoefend. Je bent klaar met les ${nummer}: `, maak('b', { lang: 'en' }, titel), '.')];
  const knoppen = [
    maak('a', { class: 'knop lijn', href: '#uitleg' }, 'Doe deze les nog een keer'),
    maak('a', { class: 'knop lijn', href: `${niveau.id}.html` }, `Alle lessen van ${niveau.naam}`)];
  if (volgendeLes) {
    const naam = volgendeLes.niveau === niveau ? `les ${volgendeLes.nummer}` : `${volgendeLes.niveau.naam}, les ${volgendeLes.nummer}`;
    tekst.push(maak('p', {}, `Hierna komt ${naam}: `, maak('b', { lang: 'en' }, volgendeLes.titel), '.'));
    knoppen.unshift(maak('a', { class: 'knop', href: volgendeLes.adres }, `Naar ${naam}`));
  }
  inhoud.replaceChildren(maak('section', { class: 'lesvak klaar donker' },
    maak('div', {}, maak('h1', { tabindex: '-1' }, 'Klaar!'), ...tekst, maak('div', { class: 'knoppen' }, ...knoppen)),
    maak('img', { src: 'fotos/ballon.webp', alt: '', width: 720, height: 480 })));
}

// De stappen bovenaan: eerst de uitleg, dan elke oefening. Bij een oefening staan sterren:
// hoe meer sterren, hoe moeilijker. Actief is het scherm waar de leerling nu is.
function toonStappen(actief) {
  const rond = (...kinderen) => maak('span', { class: 'nummer' }, ...kinderen);
  const adressen = ['uitleg', ...les.oefeningen.map((_, i) => `oefening-${i + 1}`), 'klaar'];
  const hier = adressen.indexOf(actief);

  stappen.replaceChildren(maak('ol', {}, ...adressen.slice(0, -1).map((adres, i) => {
    const link = maak('a', { href: `#${adres}` });
    if (i === 0) {
      link.append(rond(icoon('uitleg')), 'Uitleg');
    } else {
      const { moeilijk } = les.oefeningen[i - 1];
      link.append(rond(maak('span', { class: 'verborgen' }, 'Oefening '), `${i}`),
        maak('span', { class: 'verborgen' }, MOEILIJK[moeilijk]),
        maak('span', { class: 'ster', 'aria-hidden': 'true' }, '\u2605'.repeat(moeilijk)));
    }
    if (i === hier) link.setAttribute('aria-current', 'step');
    return maak('li', i < hier ? { class: 'voorbij' } : {}, link);
  })));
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

begin(async (overzicht) => {
  const lessen = alleLessen(overzicht);
  const code = new URLSearchParams(location.search).get('les');
  plaats = lessen.find((l) => l.code === code);
  if (!plaats) {
    return toonMelding('Deze les bestaat niet', 'Misschien klopt de link niet helemaal. Kies zelf een les in de Student Hub.', 'student.html', 'Naar de Student Hub');
  }
  les = await haal(`lessen/${code}.json`);
  aantalLessen = lessen.filter((l) => l.niveau === plaats.niveau).length;
  volgendeLes = lessen[lessen.indexOf(plaats) + 1];

  document.title = `Les ${plaats.nummer}: ${plaats.titel} - English Hub`;
  document.getElementById('alle-lessen').href = `${plaats.niveau.id}.html#${plaats.groep.id}`;
  vraagNummers = les.oefeningen.map(() => 0);
  toonScherm();
  window.addEventListener('hashchange', () => {
    toonScherm();
    window.scrollTo(0, 0);
    inhoud.querySelector('h1').focus({ preventScroll: true });
  });
});
