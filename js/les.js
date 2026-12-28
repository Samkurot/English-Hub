'use strict';

// English Hub: een les, met uitleg en oefeningen.
// Adres van een les: les.html?les=pre-a1/to-be  ->  bestand lessen/pre-a1/to-be.json
// Achter # staat het scherm: #uitleg, #oefening-2/5 (oefening 2, slide 5) of #klaar.
// De hulpjes maak(), alleLessen() en begin() komen uit js/hulp.js.
// Er wordt niets opgeslagen. Wie de pagina sluit, begint later opnieuw.

const stappen = document.getElementById('stappen');
const aanraakscherm = matchMedia('(pointer: coarse)');
const minderBeweging = matchMedia('(prefers-reduced-motion: reduce)');
const MOEILIJK = { 1: 'Makkelijk', 2: 'Gemiddeld', 3: 'Moeilijk' };

let les;               // de inhoud van het lesbestand
let plaats;            // de les in het overzicht: naam, voorbeeld, niveau, onderwerp en nummer
let aantalLessen;      // hoeveel lessen dit niveau heeft
let volgendeLes;       // de les die hierna komt
let slideNummers;      // per oefening: op welke slide de leerling is
let oefeningOpScherm;  // het nummer van de oefening die nu op het scherm staat
const slides = new Map();   // slides die al open waren. Ga je terug? Dan staan je antwoorden er nog.


// ---------- Hulpjes ----------

// Houdt twee woorden, zoals "is not", samen op één regel.
function bijElkaar(tekst) {
  return tekst.replace(/^(\S+) (\S+)$/, '$1\u00a0$2');
}

// Tekens in de tekst worden opmaak:
//   *woord*  een Engels woord, vet
//   ~woord~  een hulpwerkwoord, in de kleur van hulpwerkwoorden
//   ^woord^  een werkwoord, in de kleur van werkwoorden
// Een los ' blijft bij het woord ervoor staan.
const STIJL = { '~': 'hulpww', '^': 'ww' };
function opmaak(tekst) {
  return tekst.replace(/ '(?=\s|$)/g, "\u00a0'").split(/(\*[^*]+\*|~[^~]+~|\^[^^]+\^)/).filter(Boolean).map((deel) => {
    if (!/^([*~^]).+\1$/.test(deel)) return deel;
    const stijl = STIJL[deel[0]];
    return maak('b', { lang: 'en', ...(stijl && { class: stijl }) }, bijElkaar(deel.slice(1, -1)));
  });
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

// Soms kun je een woord op twee manieren schrijven. Allebei is goed, ook de Amerikaanse manier: color, traveling.
// Links staat de andere manier, rechts staat hoe wij het schrijven.
const SPELLING = [
  [/\b(col|fav|neighb|harb)or/g, '$1our'], [/\b(travel|cancel)(ed|ing|er|ers)\b/g, '$1l$2'],
  [/\b(organ|apolog|recogn|real)iz/g, '$1is'], [/\bpractic(e|es|ed|ing)\b/g, 'practis$1'],
  [/\b(kilo)?(met|lit)er(s?)\b/g, '$1$2re$3'], [/\b(cent|theat)er(s?)\b/g, '$1re$2'],
  [/\bgray\b/g, 'grey'], [/\bprogram(s?)\b/g, 'programme$1'], [/\blicense\b/g, 'licence'],
  [/\bmath\b/g, 'maths'], [/\bmom\b/g, 'mum'], [/\bokay\b/g, 'ok'], [/\be-mail/g, 'email'],
  [/\bice-cream/g, 'ice cream'], [/\btoyshop/g, 'toy shop'], [/\bschool(bag|book)/g, 'school $1'],
  [/\b(lunch|shoe)box/g, '$1 box'], [/\bteabag/g, 'tea bag'],
];

// Maakt een getypt antwoord netjes. Hoofdletters, extra spaties en leestekens tellen niet als fout.
// Telefoons maken van ' vaak een krul (\u2019). Dat is ook goed.
function netjes(tekst) {
  const schoon = tekst.toLowerCase().replace(/[\u2018\u2019`\u00b4]/g, "'").replace(/\s+/g, ' ').trim().replace(/[\s.,!?]+$/, '');
  return SPELLING.reduce((t, [anders, zoals]) => t.replace(anders, zoals), schoon);
}

const zonderTeken = (tekst) => tekst.replaceAll("'", '');

// Voor een vak waarin de leerling typt: de browser verbetert niets.
const TYPVAK = { lang: 'en', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' };

// Schuift de pagina tot het element te zien is. Is het al te zien, dan gebeurt er niets.
function zetInBeeld(element, plek = 'nearest') {
  element.scrollIntoView({ block: plek, behavior: minderBeweging.matches ? 'auto' : 'smooth' });
}

// Teksten die vaak voorkomen, staan één keer in het lesbestand, bij "teksten".
// In een vraag staat dan alleen het nummer. Hier komt de tekst zelf weer terug.
function metTeksten(deel) {
  if (typeof deel === 'number') return les.teksten[deel];
  if (Array.isArray(deel)) return deel.map(metTeksten);
  if (typeof deel !== 'object') return deel;
  return Object.fromEntries(Object.entries(deel).map(([naam, waarde]) => [naam, metTeksten(waarde)]));
}


// ---------- De uitleg ----------

// Zo bouw je de zin: met een plus (gewone zin), een min (ontkenning) en een vraagteken (vraag).
// Staat er geen teken? Dan is het een lijstje met woorden.
const BOUW = { '+': 'Gewone zin', '-': 'Ontkenning', '?': 'Vraag' };
function maakBouwplan(rijen) {
  return maak('ul', { class: 'bouwplan' }, ...rijen.map(({ teken, plan, en }) => maak('li', teken ? {} : { class: 'woordenlijst' },
    ...(teken ? [maak('span', { class: 'teken' }, maak('span', { 'aria-hidden': 'true' }, teken.replace('-', '\u2212')), maak('span', { class: 'verborgen' }, `${BOUW[teken]}: `))] : []),
    maak('p', { class: 'plan' }, ...opmaak(plan)),
    maak('p', { class: 'engels', lang: 'en' }, ...opmaak(en)))));
}

// Wat betekenen de kleuren? Alleen als deze les kleuren gebruikt.
function maakLegenda() {
  const tekst = JSON.stringify(les.uitleg);
  const [hulp, ww] = ['~', '^'].map((teken) => tekst.includes(teken));
  if (!hulp && !ww) return [];
  return [maak('p', { class: 'legenda' }, 'Let op de kleuren:',
    ...(hulp ? [' ', maak('b', { class: 'hulpww' }, 'hulpwerkwoord')] : []),
    ...(ww ? [' ', maak('b', { class: 'ww' }, 'werkwoord')] : []))];
}

function maakUitleg() {
  return les.uitleg.map((blok) => {
    const kaart = maak('section', { class: 'kaart' }, maak('h2', {}, ...opmaak(blok.kop)));
    for (const regel of blok.tekst) kaart.append(maak('p', {}, ...opmaak(regel)));
    if (blok.bouwplan) kaart.append(maakBouwplan(blok.bouwplan));
    if (blok.voorbeelden.length) {
      kaart.append(maak('ul', { class: 'voorbeelden' }, ...blok.voorbeelden.map((v) => maak('li', {},
        maak('span', { class: 'engels', lang: 'en' }, ...opmaak(v.en)),
        maak('span', { class: 'nederlands' }, v.nl)))));
    }
    return kaart;
  });
}

const telVragen = (oefening) => oefening.slides.reduce((som, slide) => som + slide.vragen.length, 0);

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
    ...maakLegenda(),
    ...maakUitleg(),
    maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: adresVan(0) }, 'Begin met oefening 1')),
    maak('h2', { class: 'kies' }, 'Of kies zelf een oefening'),
    maak('ul', { class: 'oefenkeuze' }, ...les.oefeningen.map((oefening, i) => maak('li', {},
      maak('a', { href: adresVan(i) },
        maak('span', { class: 'vakje' }, maak('span', { class: 'verborgen' }, 'Oefening '), `${i + 1}`),
        maak('span', {}, ...opmaak(oefening.titel)),
        maakSterren(oefening),
        maak('span', {}, `${oefening.slides.length} slides, ${telVragen(oefening)} vragen`))))));
}


// ---------- De soorten vragen ----------
// Elke functie maakt één vraag en geeft dit terug:
//   werkplek      wat de leerling ziet en kan doen
//   toonAntwoord  zet het goede antwoord in beeld
//   uitleg        de regels die na het antwoord komen. Zonder uitleg is dat vraag.waarom.
//   invoer        het vak waarin de leerling typt
//   kijkNa        controleert wat er getypt is
// Met goed(), fout(tekst) en tip(tekst) laat de vraag weten wat de leerling deed.
// Met goed([regels]) komen er andere regels bij het antwoord.

// Maakt de knoppen om uit te kiezen. toon(woord) bepaalt wat er op de knop staat.
function maakKeuzes(vraag, opties, stijl, { goed, fout }, toon = (woord) => woord) {
  const knoppen = opties.map((woord) => {
    const knop = maakKnop(toon(woord), 'woord', () => {
      if (knop.hasAttribute('aria-disabled')) return;
      if (woord === vraag.antwoord) return goed();
      knop.classList.add('is-fout');
      knop.setAttribute('aria-disabled', 'true');
      fout(vraag.fout[woord]);
    });
    return knop;
  });
  return {
    vak: maak('div', { class: stijl, lang: 'en' }, ...knoppen),
    toonGoede() {
      knoppen.forEach((knop, i) => {
        knop.setAttribute('aria-disabled', 'true');
        if (opties[i] === vraag.antwoord) knop.classList.add('is-goed');
      });
    },
  };
}

// Kies het woord dat op de lege plek past.
function maakKiezen(vraag, oefening, meld) {
  const plek = maak('span', { class: 'plek' }, maak('span', { class: 'verborgen', lang: 'nl' }, 'lege plek'));
  const zin = zinMetVak(vraag.zin, plek);
  const opties = vraag.opties ?? oefening.opties;
  // Lange keuzes staan op een telefoon onder elkaar. Vier keuzes staan twee aan twee.
  let stijl = 'keuzes';
  if (opties.length === 4) stijl += ' vier';
  else if (opties.some((keuze) => keuze.length > 7)) stijl += ' breed';
  const keuzes = maakKeuzes(vraag, opties, stijl, meld);
  return {
    werkplek: maak('div', { class: 'keuzevraag' }, zin, keuzes.vak),
    toonAntwoord() {
      zin.replaceWith(zinMetPlek(vraag.zin, ingevuld(vraag)));
      keuzes.toonGoede();
    },
  };
}

// Kies de goede zin. De keuzes zijn hele zinnen, met steeds een ander woord op de lege plek.
// Staan er meer regels in vraag.zin? Dan zijn de eerste regels de zin waar het antwoord bij past.
function maakZinKiezen(vraag, oefening, meld) {
  const regels = vraag.zin.split('\n');
  const laatste = regels.pop();
  const heleZin = (woord) => laatste.replaceAll('*', '').replace('___', () => opDePlek({ zin: laatste }, woord));
  const keuzes = maakKeuzes(vraag, vraag.opties ?? oefening.opties, 'keuzes zinnen', meld, heleZin);
  const erboven = regels.length ? [maak('p', { class: 'zin van', lang: 'en' }, ...opmaak(regels.join('\n')))] : [];
  return { werkplek: maak('div', {}, ...erboven, keuzes.vak), toonAntwoord: keuzes.toonGoede };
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
      fout(`Dit woord is goed: *${woord.replace(/[.,!?"]/g, '')}*. ${vraag.tip ?? oefening.tip}`);
    });
    return knop;
  };
  // Staat erboven wat iemand precies zei, tussen "aanhalingstekens"? Dat is gewone tekst, zonder fout.
  const isTekst = (regel) => regel.includes('"') && !regel.includes('___');
  const zin = maak('div', { class: 'zoekzin', lang: 'en' }, ...vraag.zin.replaceAll('*', '').split('\n').map((regel) => (isTekst(regel)
    ? maak('p', { class: 'zin van' }, regel)
    : maak('div', { class: 'woorden' }, ...regel.split(' ').map(maakWoord)))));

  return {
    werkplek: maak('div', {}, zin),
    uitleg: [`Fout was: *${vraag.foutWoord}*. Goed is: *${vraag.antwoord}*.`, vraag.waarom],
    toonAntwoord() {
      zin.replaceWith(zinMetPlek(vraag.zin, ingevuld(vraag)));
    },
  };
}

// Maak een zin van losse woorden. Bij vraag.over blijft er één woord liggen.
// Staan alle woorden in de zin? Dan wordt de zin meteen nagekeken.
function maakOrdenen(vraag, oefening, { goed, fout, tip }) {
  const { woorden, over } = vraag;
  const nodig = woorden.length - (over ? 1 : 0);
  const kaal = (zin) => zin.toLowerCase().replace(/[.!?]$|,/g, '');   // een komma telt niet mee
  let gekozen = [];   // de nummers van de gekozen woorden, op volgorde
  let gemaakteZin = vraag.antwoord;

  const zin = maak('div', { class: 'woorden', role: 'group', 'aria-label': 'Jouw zin', lang: 'en' });
  const bank = maak('div', { class: 'woorden bank', role: 'group', 'aria-label': 'Losse woorden', lang: 'en' });

  // Het laatste woord en het eindteken horen bij elkaar. Zo komt een punt nooit alleen op een regel.
  const metEindteken = (blokjes) => [...blokjes.slice(0, -1),
    maak('span', { class: 'slot' }, blokjes.at(-1), maak('span', { class: 'punt' }, vraag.antwoord.slice(-1)))];

  // Onzichtbare woorden houden de ruimte vrij. Zo verspringt er niets tijdens het kiezen.
  const volgordes = [vraag.antwoord, ...(vraag.ookGoed ?? [])].map((goedeZin) => goedeZin.slice(0, -1).split(' '));
  const ruimte = [woorden, ...volgordes].map((rij) => maak('div', { class: 'woorden ruimte', 'aria-hidden': 'true' },
    ...metEindteken(rij.map((woord) => maak('span', { class: 'woord' }, hoofdletter(woord))))));

  function teken() {
    const blokjes = gekozen.map((nummer, plek) => {
      const woord = plek === 0 ? hoofdletter(woorden[nummer]) : woorden[nummer];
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
        (bank.querySelector('button') ?? zin.querySelector('button:last-of-type')).focus();
        if (gekozen.length >= nodig) kijkNa();
      });
    }));
  }

  function kijkNa() {
    if (gekozen.length > nodig) return tip('Eén woord hoort niet in de zin. Klik op dat woord. Dan gaat het terug.');
    const gemaakt = kaal(gekozen.map((nummer) => woorden[nummer]).join(' '));
    if (gemaakt === kaal(vraag.antwoord)) return goed();
    const andereVolgorde = vraag.ookGoed?.find((goedeZin) => kaal(goedeZin) === gemaakt);
    if (andereVolgorde) {
      gemaakteZin = andereVolgorde;
      return goed([`Deze volgorde kan ook: *${vraag.antwoord}*`]);
    }
    if (over && gekozen.some((nummer) => woorden[nummer] === over)) return fout('Er staat een woord in je zin dat er niet in hoort. Kijk ook naar het woord dat je over hebt.');
    const eigenFout = Object.keys(vraag.fout ?? {}).find((foute) => kaal(foute) === gemaakt);
    if (eigenFout) return fout(vraag.fout[eigenFout]);
    if (vraag.van) return fout(hoeVerGoed(gemaakt.split(' ')));
    const { begintMet, anders } = oefening.fout;
    const eerste = gemaakt.split(' ')[0];
    fout(begintMet?.woorden.includes(eerste) && kaal(vraag.antwoord).split(' ')[0] !== eerste ? begintMet.tekst : anders);
  }

  // Bij een zin die je ombouwt: vertel tot waar de zin goed is.
  function hoeVerGoed(rij) {
    const goedeRijen = [vraag.antwoord, ...(vraag.ookGoed ?? [])].map((goedeZin) => kaal(goedeZin).split(' '));
    const aantal = Math.max(...goedeRijen.map((goede) => rij.findIndex((woord, i) => woord !== goede[i])));
    if (aantal < 1) return 'Het eerste woord klopt nog niet. Lees de opdracht nog een keer.';
    const begin = gekozen.slice(0, aantal).map((nummer) => woorden[nummer]).join(' ');
    return `Het begin is goed: *${hoofdletter(begin)}*. Kijk nog eens naar de woorden erachter.`;
  }

  const doen = maak('div', {}, maak('div', { class: 'zinvak' }, ...ruimte, zin), bank);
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
function maakTypen(vraag, oefening, { goed, fout, tip }, slide) {
  // Het vak is op de hele slide even breed. Zo verklapt het niet hoe lang het antwoord is.
  const langste = Math.max(...slide.vragen.map((v) => v.antwoord.length));
  const invoer = maak('input', { class: langste > 8 ? 'invoer lang' : 'invoer', style: `--letters: ${langste}`, type: 'text', enterkeyhint: 'done', 'aria-label': 'Typ wat er ontbreekt', ...TYPVAK });
  const foutWoord = vraag.foutWoord ? [maak('span', { class: 'foutwoord' },
    maak('span', { class: 'verborgen', lang: 'nl' }, 'Fout: '), opDePlek(vraag, vraag.foutWoord)), ' '] : [];
  const zin = zinMetVak(vraag.zin, invoer, ...foutWoord);

  const antwoord = netjes(vraag.antwoord);
  const metNet = (lijst) => new Map(Object.entries(lijst).map(([woord, tekst]) => [netjes(woord), tekst]));
  const ookGoed = metNet(vraag.ookGoed ?? {});
  const bijFout = metNet({ ...oefening.fout, ...vraag.fout });

  function uitlegBij(getypt) {
    if (bijFout.has(getypt)) return bijFout.get(getypt);
    if (zonderTeken(getypt) === zonderTeken(antwoord)) {
      return antwoord.includes("'") ? "Bijna goed. Er hoort een ' in. Kijk goed op welke plek." : "Bijna goed. Hier hoort geen ' in.";
    }
    return oefening.fout.anders;
  }

  function kijkNa() {
    const getypt = netjes(invoer.value);
    if (getypt === antwoord) return goed();
    if (ookGoed.has(getypt)) return goed([ookGoed.get(getypt), vraag.waarom]);
    if (!getypt) return tip('Typ eerst iets op de lege plek.');
    invoer.setAttribute('aria-invalid', 'true');
    fout(uitlegBij(getypt));
  }

  return {
    werkplek: maak('div', {}, zin),
    invoer,
    kijkNa,
    toonAntwoord() {
      zin.replaceWith(zinMetPlek(vraag.zin, ingevuld(vraag)));
    },
  };
}

// Korte vormen worden lang. Zo is "she isn't" hetzelfde als "she is not".
// Soms kan een korte vorm twee dingen zijn: "he's" is "he is" of "he has", "I'd" is "I would" of "I had".
const KORT = [['is', 'would'], ['has', 'would'], ['is', 'had'], ['has', 'had']];
function maakLang(zin, [s, d] = KORT[0]) {
  return zin.replace(/\bwon't\b/g, 'will not').replace(/\bcan't\b|\bcannot\b/g, 'can not').replace(/n't\b/g, ' not')
    .replace(/\b(he|she|it|that|there|here|what|who|where|when|how)'s\b/g, `$1 ${s}`)
    .replace(/'d (not )?have\b/g, (_, niet = '') => ` would ${niet}have`)   // I'd have come = I would have come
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

// Zijn er meer goede zinnen? Dan kijken we naar de zin die het meest op de getypte zin lijkt.
function dichtstbij(getypt, goedeZinnen) {
  const verschil = (zin) => {
    const over = zin.split(' ');
    const teVeel = getypt.split(' ').filter((woord) => {
      const i = over.indexOf(woord);
      if (i >= 0) over.splice(i, 1);
      return i < 0;
    });
    return teVeel.length + over.length;
  };
  return goedeZinnen.reduce((beste, zin) => (verschil(zin) < verschil(beste) ? zin : beste));
}

// Typ een hele zin. De leerling maakt hem van een andere zin: vraag.van.
function maakZinTypen(vraag, oefening, { goed, fout, tip }) {
  const invoer = maak('textarea', { class: 'invoer heel', rows: 1, 'aria-label': 'Typ de hele zin', enterkeyhint: 'done', ...TYPVAK });

  // Leestekens tellen niet mee. Korte en lange vormen zijn allebei goed.
  const kaal = (zin) => netjes(netjes(zin).replace(/[.,!?;:"\u201c\u201d]/g, ' '));
  const vormen = (zin) => KORT.map((kort) => maakLang(kaal(zin), kort));
  const goedeZinnen = [vraag.antwoord, ...(vraag.ookGoed ?? [])];
  const goedeVormen = goedeZinnen.flatMap(vormen);
  const bijFout = new Map(Object.entries(vraag.fout ?? {}).map(([zin, tekst]) => [maakLang(kaal(zin)), tekst]));
  const isGoed = (getypt) => vormen(getypt).some((vorm) => goedeVormen.includes(vorm)
    || ['is', 'has'].some((s) => goedeVormen.includes(vorm.replace(/'s\b/g, ` ${s}`))));   // Tom's older = Tom is older

  function uitlegBij(getypt) {
    if (getypt === kaal(vraag.van)) return 'Dit is nog dezelfde zin. Wat moet er anders?';
    if (bijFout.has(maakLang(getypt))) return bijFout.get(maakLang(getypt));
    return watKloptNiet(getypt, dichtstbij(getypt, goedeZinnen.map(kaal))) ?? 'Er klopt nog meer niet. Lees de opdracht en de zin nog een keer.';
  }

  // Past de zin niet meer in het vak? Dan komt er een regel bij.
  invoer.addEventListener('input', () => {
    // 4 pixels speling: letters steken soms een klein stukje uit
    while (invoer.scrollHeight > invoer.clientHeight + 4 && invoer.rows < 6) invoer.rows += 1;
  });

  function kijkNa() {
    const getypt = kaal(invoer.value);
    if (getypt === kaal(vraag.antwoord)) return goed();
    if (getypt !== kaal(vraag.van) && isGoed(getypt)) {
      if (` ${getypt} `.includes(` ${kaal(vraag.antwoord)} `)) return goed();   // de zin ernaast ook getypt? Prima.
      return goed([`Jouw zin is goed. Zo kan het ook: *${vraag.antwoord}*`, vraag.waarom]);
    }
    if (!getypt) return tip('Typ eerst een zin in het vak.');
    invoer.setAttribute('aria-invalid', 'true');
    fout(uitlegBij(getypt));
  }

  return {
    werkplek: maak('div', {}, invoer),
    invoer,
    kijkNa,
    toonAntwoord() {
      invoer.replaceWith(maak('p', { class: 'zin', lang: 'en' }, maak('b', { class: 'ingevuld' }, vraag.antwoord)));
    },
  };
}

// antwoordKnop: na twee fouten kan de leerling het goede antwoord bekijken.
// hulp: een korte tip boven de vragen.
const TYPHULP = 'Typ je antwoord en druk op Enter. Of klik onderaan op Controleer.';
const soorten = {
  kiezen: { maak: maakKiezen },
  'zin-kiezen': { maak: maakZinKiezen },
  'fout-zoeken': { maak: maakFoutZoeken, antwoordKnop: true },
  ordenen: { maak: maakOrdenen, antwoordKnop: true, hulp: 'Klik op de woorden. Foutje? Klik op het woord in je zin. Dan gaat het terug.' },
  typen: { maak: maakTypen, antwoordKnop: true, hulp: TYPHULP },
  'zin-typen': { maak: maakZinTypen, antwoordKnop: true, hulp: TYPHULP },
};


// ---------- Eén vraag op een slide ----------

// Maakt een rij met het nummer, de vraag en de plek voor de feedback.
// bijKlaar(inEenKeer) wordt aangeroepen als de vraag klaar is.
function maakVraag(vraag, nummer, slide, oefening, bijKlaar) {
  const soort = soorten[slide.soort];
  let fouten = 0;

  // De vertaling staat er vooraf als de leerling die nodig heeft. Anders komt hij pas na
  // het antwoord, want de vertaling kan het antwoord verklappen.
  const vertalingVooraf = vraag.vertalingVooraf ?? slide.vertalingVooraf ?? (!vraag.van && (oefening.vertalingVooraf ?? oefening.type === 'ordenen'));
  const opgave = [];
  if (vraag.opdracht) opgave.push(maak('p', { class: 'eigen' }, ...opmaak(vraag.opdracht)));
  if (vraag.van) opgave.push(maak('p', { class: 'zin van', lang: 'en' }, vraag.van));
  if (vraag.ervoor) opgave.push(maak('p', { class: 'zin van', lang: 'en' }, vraag.ervoor));   // de zin die eraan voorafgaat
  if (vertalingVooraf) opgave.push(maak('p', { class: 'opgave' }, maak('span', { class: 'verborgen' }, 'In het Nederlands: '), maak('span', { class: 'nl', 'aria-hidden': 'true' }, 'NL'), vraag.vertaling));
  if (vraag.woord) opgave.push(maak('p', { class: 'opgave' }, `${oefening.woordUitleg ?? 'Gebruik dit woord'}: `, maak('b', { lang: oefening.woordTaal ?? 'en' }, vraag.woord)));

  const feedback = maak('div', { class: 'feedback', role: 'status' });
  const knoppen = maak('div', { class: 'knoppen' });
  const onder = maak('div', { class: 'onder' }, feedback, knoppen);
  const rij = maak('li', {});

  function geefFeedback(stijl, teken, kop, regels = [], knop = null) {
    rij.className = stijl;
    feedback.className = `feedback ${stijl}`;
    feedback.replaceChildren(
      maak('p', { class: 'feedback-kop' }, maak('span', { 'aria-hidden': 'true' }, teken), kop),
      ...regels.map((regel) => maak('p', {}, ...opmaak(regel))));
    knoppen.replaceChildren(...(knop ? [knop] : []));
    zetInBeeld(onder);
  }

  function rondAf(kop, teken, regels = deel.uitleg ?? [vraag.waarom]) {
    deel.toonAntwoord();
    const vertaling = vertalingVooraf ? [] : [`In het Nederlands: ${vraag.vertaling}`];
    geefFeedback('is-goed', teken, kop, [...regels, ...vertaling]);
    zelf.klaar = true;
    bijKlaar(fouten === 0 && teken !== '');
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
  }, slide);

  // Hier begint een nieuw verhaal. De titel staat boven de vraag.
  if (vraag.tekst) rij.append(maak('h3', { lang: 'en' }, vraag.tekst));
  rij.append(
    maak('span', { class: 'nr', 'aria-hidden': 'true' }, `${nummer}`),
    maak('div', { role: 'group', 'aria-label': `Vraag ${nummer}` }, ...opgave, deel.werkplek, onder));

  const zelf = { rij, klaar: false, invoer: deel.invoer, kijkNa: deel.kijkNa };
  return zelf;
}


// ---------- Een slide met tien vragen ----------

const adresVan = (nr, slideNr = slideNummers[nr]) => `#oefening-${nr + 1}/${slideNr}`;

function maakSlide(nr, slideNr) {
  const oefening = les.oefeningen[nr];
  const slide = metTeksten(oefening.slides[slideNr - 1]);
  const vorigeSlide = oefening.slides[slideNr - 2];
  const aantal = slide.vragen.length;
  const soort = soorten[slide.soort];
  let inEenKeer = 0;

  const teller = maak('p', { class: 'teller' });
  const afgerond = maak('div', { class: 'afgerond', role: 'status' });
  const controleer = maakKnop('Controleer', 'knop', kijkAllesNa);
  const laatsteSlide = slideNr === oefening.slides.length;
  const laatsteOefening = nr === les.oefeningen.length - 1;
  let naam = 'Volgende slide';
  let adres = adresVan(nr, slideNr + 1);
  if (laatsteSlide) [naam, adres] = laatsteOefening ? ['Rond de les af', '#klaar'] : [`Naar oefening ${nr + 2}`, adresVan(nr + 1, 1)];
  const volgende = maak('a', { class: 'knop lijn', href: adres }, naam);
  // Wie Enter lang ingedrukt houdt, slaat de uitleg niet per ongeluk over.
  volgende.addEventListener('keydown', (toets) => { if (toets.repeat) toets.preventDefault(); });
  const vorige = slideNr > 1 ? [maak('a', { class: 'knop lijn', href: adresVan(nr, slideNr - 1) }, 'Vorige slide')] : [];

  const vragen = slide.vragen.map((vraag, i) => maakVraag(vraag, i + 1, slide, oefening, (goedInEenKeer) => {
    if (goedInEenKeer) inEenKeer += 1;
    telKlaar();
    // Op een laptop kan de leerling meteen door met de volgende vraag.
    const open = [...vragen.slice(i + 1), ...vragen.slice(0, i)].find((v) => !v.klaar);
    if (document.activeElement !== document.body || (open?.invoer && aanraakscherm.matches)) return;
    (open ? open.invoer ?? open.rij.querySelector('button') : volgende).focus({ preventScroll: true });
    if (open?.invoer) zetInBeeld(open.rij);
  }));

  function telKlaar() {
    const klaar = vragen.filter((vraag) => vraag.klaar).length;
    teller.textContent = `${klaar} van ${aantal} klaar`;
    if (klaar < aantal) return;
    controleer.remove();
    volgende.className = 'knop';
    afgerond.replaceChildren(maak('p', {}, maak('b', {}, `Slide ${slideNr} is klaar.`), ` ${inEenKeer} van de ${aantal} had je in één keer goed.`));
    knoppen.append(maakKnop('Maak deze slide opnieuw', 'knop lijn', () => { slides.delete(`${nr}/${slideNr}`); toonOefening(nr, slideNr, true); }));
  }

  // Kijkt alles na wat de leerling getypt heeft. Lege vakken blijven leeg.
  function kijkAllesNa() {
    const open = vragen.filter((vraag) => !vraag.klaar);
    const getypt = open.filter((vraag) => vraag.invoer.value.trim());
    for (const vraag of getypt.length ? getypt : open.slice(0, 1)) vraag.kijkNa();
    const eerste = open.find((vraag) => !vraag.klaar);
    if (!eerste) return volgende.focus({ preventScroll: true });
    zetInBeeld(eerste.rij);
    if (!aanraakscherm.matches) eerste.invoer.focus({ preventScroll: true });
  }

  const typt = Boolean(vragen[0].invoer);
  for (const vraag of typt ? vragen : []) {
    vraag.invoer.addEventListener('input', () => vraag.invoer.removeAttribute('aria-invalid'));
    vraag.invoer.addEventListener('keydown', (toets) => {
      if (toets.key !== 'Enter') return;
      toets.preventDefault();
      if (toets.repeat) return;
      vraag.kijkNa();
      // Telefoon: toetsenbord weg, zodat de uitleg te zien is. Laptop: meteen verder typen.
      if (aanraakscherm.matches) document.activeElement.blur();
      else if (!vraag.klaar && vraag.invoer.matches('input')) vraag.invoer.select();
    });
  }

  // Met deze lijst springt de leerling naar een andere slide.
  const keuze = maak('select', { id: 'kies-slide' }, ...oefening.slides.map((_, i) => maak('option', { value: i + 1, ...(i + 1 === slideNr && { selected: '' }) }, `${i + 1}`)));
  keuze.addEventListener('change', () => { location.hash = adresVan(nr, keuze.value).slice(1); });

  // Korte keuzes staan op een groot scherm naast de zin. Zo past er meer op het scherm.
  const naast = slide.soort === 'kiezen' && slide.vragen.every((vraag) => (vraag.opties ?? oefening.opties).join('').length <= 18);
  const andereOpdracht = vorigeSlide && vorigeSlide.opdracht !== oefening.slides[slideNr - 1].opdracht;
  const knoppen = maak('div', { class: 'knoppen' }, ...(typt ? [controleer] : []), volgende, ...vorige);
  const vak = maak('section', { class: 'slide' },
    maak('div', { class: 'slidekop' },
      maak('p', {}, maak('label', { for: 'kies-slide' }, 'Slide'), keuze, `van ${oefening.slides.length}`),
      teller),
    maak('div', { class: 'voortgang', 'aria-hidden': 'true' }, maak('span', { style: `width: ${(slideNr / oefening.slides.length) * 100}%` })),
    maak('h2', { class: 'opdracht', tabindex: '-1' },
      maak('span', { class: 'verborgen' }, `Slide ${slideNr} van ${oefening.slides.length}: `),
      ...(andereOpdracht ? [maak('span', { class: 'let-op' }, 'Andere opdracht'), ' '] : []),
      ...opmaak(slide.opdracht)),
    ...(soort.hulp ? [maak('p', { class: 'klein' }, soort.hulp)] : []),
    maak('ol', { class: `vragen${naast ? ' naast' : ''}${slide.vragen[0].tekst ? ' verhaal' : ''}` }, ...vragen.map((vraag) => vraag.rij)),
    afgerond,
    knoppen);
  telKlaar();
  return { vak, invoer: typt ? () => vragen.find((vraag) => !vraag.klaar)?.invoer : () => null, keuze };
}

// Zet een slide op het scherm. Was je hier al? Dan staan je antwoorden er nog.
function toonOefening(nr, slideNr, opnieuw = false) {
  const oefening = les.oefeningen[nr];
  const sleutel = `${nr}/${slideNr}`;
  slideNummers[nr] = slideNr;
  if (!slides.has(sleutel)) slides.set(sleutel, maakSlide(nr, slideNr));
  const { vak, invoer, keuze } = slides.get(sleutel);
  keuze.value = slideNr;

  const zelfdeOefening = oefeningOpScherm === nr;
  if (zelfdeOefening) {
    inhoud.querySelector('.slide').replaceWith(vak);
  } else {
    inhoud.replaceChildren(
      maak('div', { class: 'oefenkop' },
        maak('p', { class: 'waar' }, maak('span', { class: 'niveau' }, `Les ${plaats.nummer}`), ' ', maak('span', { lang: 'en' }, plaats.titel)),
        maak('p', { class: 'label' }, `Oefening ${nr + 1}`, maakSterren(oefening)),
        maak('h1', { tabindex: '-1' }, maak('span', { class: 'verborgen' }, `Oefening ${nr + 1}: `), ...opmaak(oefening.titel))),
      vak,
      maak('details', {}, maak('summary', {}, 'Bekijk de uitleg nog een keer'), ...maakLegenda(), ...maakUitleg()));
  }
  oefeningOpScherm = nr;
  if (!zelfdeOefening && !opnieuw) return;
  // Een volgende slide van dezelfde oefening: begin bovenaan het vak.
  vak.scrollIntoView({ block: 'start', behavior: 'auto' });
  ((!aanraakscherm.matches && invoer()) || vak.querySelector('h2')).focus({ preventScroll: true });
}


// ---------- Van scherm naar scherm ----------

function toonKlaar() {
  slideNummers.fill(1);
  slides.clear();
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
  const hier = actief === 'klaar' ? les.oefeningen.length + 1 : actief;

  stappen.replaceChildren(maak('ol', {}, ...['#uitleg', ...les.oefeningen.map((_, i) => adresVan(i))].map((adres, i) => {
    const link = maak('a', { href: adres });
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
// Geeft terug of er een nieuw scherm is. Bij een andere slide van dezelfde oefening is dat niet zo.
function toonScherm() {
  const adres = location.hash.slice(1);
  const [, oefening, slide] = adres.match(/^oefening-(\d+)(?:\/(\d+))?$/) ?? [];
  const nr = oefening - 1;
  const vorige = oefeningOpScherm;
  if (les.oefeningen[nr]) {
    const slideNr = Number(slide ?? slideNummers[nr]);
    toonOefening(nr, les.oefeningen[nr].slides[slideNr - 1] ? slideNr : 1);
    toonStappen(nr + 1);
    return vorige !== nr;
  }
  oefeningOpScherm = undefined;
  if (adres === 'klaar') toonKlaar();
  else toonUitleg();
  toonStappen(adres === 'klaar' ? 'klaar' : 0);
  return true;
}

begin(async (overzicht) => {
  const lessen = alleLessen(overzicht);
  const code = new URLSearchParams(location.search).get('les');
  plaats = lessen.find((l) => l.code === code);
  if (!plaats) {
    return toonMelding('Deze les bestaat niet', 'Misschien klopt de link niet helemaal. Kies zelf een les in de lijst.', NAAR.grammatica, 'Naar alle lessen');
  }
  les = await haal(`lessen/${code}.json`);
  aantalLessen = lessen.filter((l) => l.niveau === plaats.niveau).length;
  volgendeLes = lessen[lessen.indexOf(plaats) + 1];

  document.title = `Les ${plaats.nummer}: ${plaats.titel} - English Hub`;
  zetWegTerug(`grammar/${plaats.niveau.id}/${plaats.id}`, `${plaats.niveau.id}.html#${plaats.groep.id}`);
  slideNummers = les.oefeningen.map(() => 1);
  toonScherm();
  window.addEventListener('hashchange', () => {
    if (!toonScherm()) return;
    window.scrollTo(0, 0);
    inhoud.querySelector('h1').focus({ preventScroll: true });
  });
});
