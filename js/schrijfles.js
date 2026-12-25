'use strict';

// English Hub: een schrijfles, in zeven stappen.
// Adres van een les: schrijfles.html?les=a2-formeel
// Achter # staat het scherm: #start, #uitleg-1, #a-1 (stap A, oefening 1), #d-1 of #klaar.
//
// De oefeningen gaan van makkelijk naar moeilijk:
//   A  kijken        je leest en kiest
//   B  aanvullen     je maakt een brief af
//   C  verbeteren    je verandert zinnen
//   D  schrijven     je schrijft een hele brief, met hulp
//
// De hulpjes maak(), icoon() en begin() komen uit js/hulp.js. knop(), maakKeuzes(), hussel() en
// maakBrief() komen uit js/schrijfhulp.js. Er wordt niets opgeslagen.

const STAPPEN = [['start', 'Start'], ['uitleg', 'Uitleg'], ['a', 'Kijken'], ['b', 'Aanvullen'], ['c', 'Verbeteren'], ['d', 'Schrijven'], ['klaar', 'Klaar']];
const FASE = {
  a: ['Kijken', 'Je leest en kiest.'],
  b: ['Aanvullen', 'Je maakt brieven af.'],
  c: ['Verbeteren', 'Je verbetert en verandert zinnen.'],
  d: ['Schrijven', 'Je schrijft een hele brief, met hulp.'],
};
const rustig = matchMedia('(prefers-reduced-motion: reduce)');

let les;                       // de inhoud van het lesbestand
let lesinfo;                   // de regel in het overzicht: downloads en minuten
let opdrachten;                // de schrijfopdrachten die bij deze les passen
let taal;                      // de taal van de uitleg bij een antwoord: Nederlands bij A2, Engels bij B1 en B2
let oefeningen;                // alle oefeningen op een rij
let schermnamen;               // alle schermen op volgorde: start, uitleg-1, ... klaar
const schermen = new Map();    // schermen die al open waren. Ga je terug? Dan staan je antwoorden er nog.
const gezien = new Set();


// ==================== HULPJES ====================

const scherm = (...kinderen) => maak('div', { class: 'scherm' }, ...kinderen);
const vertaald = (nl) => (nl ? [maak('span', { class: 'vertaald', lang: 'nl' }, nl)] : []);
const stapVan = (naam) => naam.split('-')[0];
const volgende = (naam) => schermnamen[schermnamen.indexOf(naam) + 1];
const zeg = (nl, en) => (taal === 'nl' ? nl : en);

// De knop onderaan een scherm, die naar het volgende scherm gaat
function verder(naam) {
  const naar = volgende(naam);
  const stap = stapVan(naar);
  const tekst = stap === stapVan(naam) ? 'Volgende' : stap === 'klaar' ? 'Naar het einde' : `Naar stap ${STAPPEN.findIndex(([s]) => s === stap) + 1}: ${STAPPEN.find(([s]) => s === stap)[1].toLowerCase()}`;
  return maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: `#${naar}` }, tekst, icoon('pijl')));
}

// De nummers bovenaan een scherm, zoals 1 2 3, om heen en weer te gaan
const maakNummers = (stap, label) => maak('nav', { class: 'delen', 'aria-label': label }, maak('ol', {}, ...schermnamen.filter((naam) => stapVan(naam) === stap)
  .map((naam, i) => maak('li', {}, maak('a', { href: `#${naam}` }, maak('span', { class: 'verborgen' }, `${label} `), `${i + 1}`)))));


// ==================== START ====================

function maakStart() {
  return scherm(
    maak('section', { class: 'lesvak donker' },
      maak('div', {},
        maak('span', { class: 'niveau' }, les.niveau.toUpperCase()), maak('span', { lang: 'en' }, 'Writing Academy'),
        maak('h1', { lang: 'en' }, les.titel),
        maak('p', { lang: 'en', class: 'vb' }, les.intro),
        maak('p', { class: 'nlregel' }, ...vertaald(les.introNl)),
        maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: '#uitleg-1' }, 'Begin met de uitleg'))),
      maak('img', { src: lesFoto(les), alt: '' })),
    maak('div', { class: 'naast-elkaar' },
      maak('section', { class: 'kaart' },
        maak('h2', {}, 'Dit ga je leren'),
        maak('ul', { class: 'punten' }, ...les.doelen.map(([en, nl]) => maak('li', {}, maak('span', { lang: 'en' }, en), ...vertaald(nl))))),
      maak('section', { class: 'kaart' },
        maak('h2', {}, 'Zo werkt deze les'),
        maak('ol', { class: 'fasen lesfasen' }, ...Object.entries(FASE).map(([letter, [naam, uitleg]]) => maak('li', {},
          maak('span', { class: 'letter' }, letter.toUpperCase()), maak('div', {}, maak('b', {}, naam), maak('span', {}, uitleg))))),
        maak('p', { class: 'klein' }, `Eerst krijg je uitleg. Daarna maak je ${oefeningen.length} oefeningen. Dat duurt ongeveer een lesuur (schatting). Je mag ook een stap overslaan: klik bovenaan.`))));
}


// ==================== DE UITLEG ====================
// Elk stukje uitleg heeft een eigen scherm. Aan het einde komen de handige zinnen en de fouten.

function maakUitleg(nummer) {
  const naam = `uitleg-${nummer}`;
  const stuk = les.uitleg[nummer - 1];
  const kop = (en, nl) => maak('div', { class: 'schermkop' }, maak('h1', { lang: 'en' }, en), maak('p', { class: 'nlkop' }, ...vertaald(nl)));

  const inhoudVan = () => {
    if (stuk) return [
      kop(stuk.kop, stuk.nl),
      maak('section', { class: 'kaart uitlegkaart' },
        ...stuk.t.map((tekst, i) => maak('p', { lang: 'en' }, ...metOpmaak(tekst), ...vertaald(stuk.n[i]))),
        ...(stuk.tabel ? [maakTabel(stuk.tabel.kop, stuk.tabel.rijen)] : []),
        ...(stuk.zinnen ? [maak('ul', { class: 'voorbeelden' }, ...stuk.zinnen.map(([en, nl]) => maak('li', {}, maak('span', { class: 'engels', lang: 'en' }, ...metOpmaak(en)), ...vertaald(nl))))] : [])),
      ...(stuk.brief ? [maak('p', { class: 'situatie', lang: 'en' }, les.brief.situatie, ...vertaald(les.brief.situatieNl)), maakBriefMetTaal(les.brief.delen)] : []),
    ];
    if (nummer === les.uitleg.length + 1) return [
      kop('Useful expressions', 'Handige zinnen'),
      maak('div', { class: 'zinnenkaarten' }, ...les.uitdrukkingen.map(([doel, zinnen]) => maak('section', { class: 'kaart' },
        maak('h2', { lang: 'en' }, doel),
        maak('ul', {}, ...zinnen.map(([en, nl]) => maak('li', {}, maak('b', { lang: 'en' }, en), ...vertaald(nl))))))),
      maak('details', { class: 'kaart woordenkaart' }, maak('summary', {}, `De ${les.woorden.length} belangrijkste woorden`),
        maak('dl', { class: 'woordenlijst' }, ...les.woorden.map(([en, nl]) => maak('div', {}, maak('dt', { lang: 'en' }, en), maak('dd', {}, nl))))),
    ];
    return [
      kop('Common mistakes', 'Fouten die vaak voorkomen'),
      maak('ul', { class: 'foutenlijst' }, ...les.fouten.map(([fout, goed, en, nl]) => maak('li', { class: 'kaart' },
        maak('p', { class: 'fout', lang: 'en' }, maak('span', { class: 'verborgen', lang: 'nl' }, 'Niet zo: '), fout),
        maak('p', { class: 'goed', lang: 'en' }, maak('span', { class: 'verborgen', lang: 'nl' }, 'Wel zo: '), goed),
        maak('p', { class: 'waarom', lang: 'en' }, en, ...vertaald(nl))))),
    ];
  };
  return scherm(maakNummers('uitleg', 'Uitleg'), ...inhoudVan(), verder(naam));
}

// De voorbeeldbrief met uitleg ernaast. Bij A2 is die uitleg Nederlands, tot je dat uitzet.
function maakBriefMetTaal(delen) {
  const vak = maak('div', { class: 'taalbrief' });
  const teken = () => vak.replaceChildren(maakBrief(delen, { noten: nlAan ? 'nl' : 'en' }));
  bijTaal.push(teken);
  teken();
  return vak;
}

// ---------- De knop "Nederlandse uitleg" ----------

let nlAan;
const bijTaal = [];   // wat er moet gebeuren als je de knop omzet
function zetTaal(aan) {
  nlAan = aan;
  document.body.classList.toggle('zonder-nl', !aan);
  for (const doe of bijTaal) doe();
}

function maakTaalknop() {
  const vink = maak('input', { type: 'checkbox', autocomplete: 'off', ...(nlAan && { checked: '' }) });
  vink.addEventListener('change', () => zetTaal(vink.checked));
  return maak('label', { class: 'vinkrij taalknop' }, vink, 'Nederlandse uitleg');
}


// ==================== EEN OEFENING ====================

// Maakt van een les een lange lijst met oefeningen: a-1, a-2, b-1 ...
const maakOefeningen = () => les.sets.flatMap((set) => set.onderdelen.map((o, i) => ({ ...o, naam: `${set.fase.toLowerCase()}-${i + 1}`, set })));

function maakOefening(oef) {
  const fase = stapVan(oef.naam);
  oef.melding = maak('p', { class: 'melding', role: 'status' });
  oef.score = maak('div', { class: 'score', tabindex: '-1' });
  oef.knoppen = maak('div', { class: 'knoppen' });
  const aantal = oefeningen.filter((o) => stapVan(o.naam) === fase).length;

  const delen = VORM[oef.soort](oef);
  const onder = maak('div', { class: 'onderaan' }, oef.melding, oef.knoppen, oef.score);
  const vragen = delen.at(-1).querySelector('.vraagkant');   // staat de brief ernaast? Dan horen de knoppen bij de vragen
  if (vragen) vragen.append(onder); else delen.push(onder);

  return scherm(
    maak('div', { class: 'schermkop' },
      maak('p', { class: 'waar' }, maak('span', { class: 'niveau' }, `Stap ${fase.toUpperCase()}`), ' ', maak('span', { lang: 'en' }, oef.set.kop), ...(aantal > 1 ? [` · oefening ${oef.naam.slice(2)} van ${aantal}`] : [])),
      maak('h1', { class: 'opdrachtkop', lang: 'en' }, oef.opdracht),
      maak('p', { class: 'nlkop' }, ...vertaald(oef.opdrachtNl))),
    ...(aantal > 1 ? [maakNummers(fase, 'Oefening')] : []),
    ...delen);
}

// De knoppen onder een oefening met goede en foute antwoorden
function zetKnoppen(oef) {
  oef.knoppen.replaceChildren(
    knop(oef.pogingen ? 'Kijk opnieuw na' : 'Kijk na', 'knop', () => kijkNa(oef)),
    ...(oef.pogingen ? [knop('Laat de antwoorden zien', 'knop lijn', () => toonAntwoorden(oef))] : []));
}

// Eén vraag op een rij: het nummer, de vraag en later de uitleg.
//   isGoed()      is het antwoord goed?
//   isLeeg()      is er nog niets ingevuld?
//   zetVast()     het antwoord kan niet meer veranderen
//   toonGoed()    laat het goede antwoord zien
//   uitleg(goed)  een lijst met regels uitleg
function maakRij(oef, i, inhoudsdeel, regels) {
  const rij = maak('li', { class: 'vraag', tabindex: '-1' }, maak('span', { class: 'nr' }, `${i + 1}`));
  const uitlegvak = maak('div', { class: 'uitlegvak' });
  rij.append(maak('div', {}, ...inhoudsdeel, uitlegvak));
  return { ...regels, rij, uitlegvak, klaar: false };
}

// Is het antwoord veranderd? Dan verdwijnt de oude melding van deze vraag.
function naKeuze(oef, vraag) {
  oef.bezig = true;
  oef.melding.textContent = '';
  vraag.rij.classList.remove('is-open', 'is-fout');
  vraag.gat?.classList.remove('is-open', 'is-fout');
  vraag.uitlegvak.replaceChildren();
  if (oef.soort === 'gaten') vraag.rij.hidden = true;
}

function kijkNa(oef) {
  const open = oef.rijen.filter((vraag) => !vraag.klaar && vraag.isLeeg());
  if (open.length) {
    for (const vraag of open) (vraag.gat ?? vraag.rij).classList.add('is-open');
    oef.melding.textContent = open.length === 1 ? 'Er is nog 1 vraag open.' : `Er zijn nog ${open.length} vragen open.`;
    const doel = open[0].gat?.querySelector('select') ?? open[0].rij;
    doel.scrollIntoView({ block: 'center' });
    doel.focus({ preventScroll: true });
    return;
  }
  oef.pogingen += 1;
  for (const vraag of oef.rijen) if (!vraag.klaar) beoordeel(oef, vraag);
  const goed = oef.rijen.filter((vraag) => vraag.klaar).length;
  if (oef.pogingen === 1) oef.eersteKeer = goed;
  if (goed === oef.rijen.length) return rondAf(oef);

  const fout = oef.rijen.length - goed;
  oef.melding.textContent = `${goed} van de ${oef.rijen.length} ${goed === 1 ? 'is' : 'zijn'} goed. Lees de uitleg en verbeter ${fout === 1 ? 'het laatste antwoord' : `de andere ${fout}`}.`;
  zetKnoppen(oef);
  const eerste = oef.rijen.find((vraag) => !vraag.klaar);
  (eerste.gat ?? eerste.rij).scrollIntoView({ block: 'center', behavior: rustig.matches ? 'auto' : 'smooth' });
}

function beoordeel(oef, vraag) {
  const goed = vraag.isGoed();
  if (goed) { vraag.klaar = true; vraag.zetVast(); }
  toonUitleg(oef, vraag, goed ? 'is-goed' : 'is-fout', zeg(goed ? 'Goed' : 'Nog niet goed', goed ? 'Correct' : 'Not yet'), vraag.uitleg(goed));
}

function toonUitleg(oef, vraag, stijl, kop, regels) {
  vraag.rij.classList.remove('is-goed', 'is-fout');
  vraag.rij.classList.add(stijl);
  vraag.gat?.classList.remove('is-goed', 'is-fout');
  vraag.gat?.classList.add(stijl);
  if (oef.soort === 'gaten') vraag.rij.hidden = false;
  vraag.uitlegvak.replaceChildren(maak('div', { class: `antwoordvak ${stijl}`, lang: taal },
    maak('p', { class: 'oordeel' }, maak('b', {}, kop)), ...regels.map((regel) => maak('p', {}, ...(typeof regel === 'string' ? metTaal(regel, taal) : regel)))));
}

// Laat bij de open vragen het goede antwoord zien
function toonAntwoorden(oef) {
  for (const vraag of oef.rijen) if (!vraag.klaar) {
    vraag.klaar = true;
    vraag.getoond = true;
    vraag.toonGoed();
    vraag.zetVast();
    toonUitleg(oef, vraag, 'is-fout', zeg('Het goede antwoord', 'The correct answer'), [[maak('b', { lang: 'en' }, vraag.goedAntwoord())], ...vraag.uitleg(true)]);
  }
  rondAf(oef);
}

function rondAf(oef) {
  oef.klaar = true;
  oef.melding.textContent = '';
  oef.knoppen.replaceChildren();
  const totaal = oef.rijen?.length;
  const tekst = !totaal ? 'Klaar met deze oefening.' : oef.eersteKeer === totaal ? `Alle ${totaal} in één keer goed.` : `${oef.eersteKeer} van de ${totaal} in één keer goed.`;
  oef.score.replaceChildren(maak('p', {}, maak('b', {}, tekst), ...(totaal && oef.eersteKeer < totaal && oef.soort !== 'volgorde' ? [' Bij elke vraag staat de uitleg.'] : [])), verder(oef.naam));
  tekenBalk();
  oef.score.focus({ preventScroll: true });
  oef.score.scrollIntoView({ block: 'nearest', behavior: rustig.matches ? 'auto' : 'smooth' });
}

// Kleurt de keuzes van een vraag en zet ze vast
const keuzeVast = (rij) => { for (const rondje of rij.querySelectorAll('.keuze input')) rondje.disabled = true; };
const kleurKeuze = (rij, goed) => rij.querySelectorAll('.keuze')[goed].classList.add('is-goed');

// Op een telefoon wissel je tussen de tekst en de vragen. Op een laptop staan ze naast elkaar.
function naastElkaar(kop, links, rechts) {
  const vlak = maak('div', { class: 'leesvlak twee', 'data-kant': 'links' },
    maak('section', { class: 'tekstkant', 'aria-label': kop, tabindex: '0' }, ...links), maak('section', { class: 'vraagkant', 'aria-label': 'De vragen' }, ...rechts));
  const zet = (kant) => { vlak.dataset.kant = kant; [...wissel.children].forEach((k, i) => k.setAttribute('aria-pressed', ['tekst', 'vragen'][i] === kant)); };
  const wissel = maak('div', { class: 'schakel wissel', role: 'group', 'aria-label': 'Laat de tekst of de vragen zien' }, knop(kop, '', () => zet('tekst')), knop('Vragen', '', () => zet('vragen')));
  zet('tekst');
  return [wissel, vlak];
}


// ---------- De soorten oefeningen ----------

const VORM = {
  // Welk label past bij de zin?
  label(oef) {
    oef.rijen = oef.vragen.map(([zin, juist, uitleg], i) => {
      const id = `${oef.naam}-${i}`;
      let gekozen;
      const vraag = maakRij(oef, i, [
        maak('p', { class: 'vraagtekst', id, lang: 'en' }, zin),
        maakKeuzes(oef.labels, { label: id, stijl: oef.labels.every((naam) => naam.length < 10) ? 'kort gelijk' : 'kort', bijKeuze: (k) => { gekozen = k; naKeuze(oef, vraag); } })], {
        isLeeg: () => gekozen === undefined,
        isGoed: () => gekozen === juist,
        zetVast() { keuzeVast(vraag.rij); kleurKeuze(vraag.rij, juist); },
        toonGoed() {},
        goedAntwoord: () => oef.labels[juist],
        uitleg: () => [uitleg],
      });
      return vraag;
    });
    return [maakVragenvak(oef)];
  },

  // Meerkeuze, met of zonder de voorbeeldbrief ernaast
  kies(oef) {
    oef.rijen = oef.vragen.map(([tekst, goed, goedUitleg, ...fout], i) => {
      const id = `${oef.naam}-${i}`;
      const opties = hussel([[goed, goedUitleg], ...fout], `${les.id}${tekst}`);
      const juist = opties.findIndex(([optie]) => optie === goed);
      let gekozen;
      const vraag = maakRij(oef, i, [
        maak('p', { class: 'vraagtekst', id, lang: 'en' }, tekst),
        maakKeuzes(opties.map(([optie]) => optie), { label: id, letters: true, bijKeuze: (k) => { gekozen = k; naKeuze(oef, vraag); } })], {
        isLeeg: () => gekozen === undefined,
        isGoed: () => gekozen === juist,
        zetVast() { keuzeVast(vraag.rij); kleurKeuze(vraag.rij, juist); },
        toonGoed() {},
        goedAntwoord: () => `${'ABC'[juist]} · ${goed}`,
        uitleg: (isGoed) => [isGoed ? goedUitleg : opties[gekozen][1]],
      });
      return vraag;
    });
    const lijst = maak('ol', { class: 'vragenlijst' }, ...oef.rijen.map((vraag) => vraag.rij));
    zetKnoppen(oef);
    return oef.brief ? naastElkaar('De brief', [maak('p', { class: 'situatie', lang: 'en' }, les.brief.situatie), maakBrief(les.brief.delen)], [lijst]) : [maak('section', { class: 'kaart vragenvak' }, lijst)];
  },

  // De stukken van een brief op volgorde zetten
  volgorde(oef) {
    const alle = [oef.items.map((_, i) => i), ...(oef.ook ?? [])];
    const start = hussel(alle[0], les.id);
    let plekken = Array(oef.items.length).fill(null);   // welk stuk staat er op plek 1, 2, 3 ...
    let goed = [];                                      // welke plekken zijn nagekeken en goed
    const bank = maak('ul', { class: 'stukken', 'aria-label': 'De stukken van de brief' });
    const brief = maak('ol', { class: 'plekken', 'aria-label': 'Jouw brief' });

    // De goede volgorde die het meest lijkt op wat jij hebt gemaakt
    const beste = () => [...alle].sort((a, b) => b.filter((x, i) => x === plekken[i]).length - a.filter((x, i) => x === plekken[i]).length)[0];
    const los = () => start.filter((stuk) => !plekken.includes(stuk));

    function teken(focus) {
      bank.replaceChildren(...los().map((stuk) => maak('li', {}, knop(maak('span', { lang: 'en' }, oef.items[stuk]), 'stuk', () => {
        const plek = plekken.indexOf(null);
        plekken[plek] = stuk;
        oef.bezig = true;
        oef.melding.textContent = '';
        teken(los().length ? bank : oef.knoppen);
      }))));
      brief.replaceChildren(...plekken.map((stuk, i) => maak('li', { class: `${stuk === null ? 'leeg' : ''} ${oef.gekeken?.[i] ?? ''}`.trim() },
        maak('span', { class: 'nr' }, `${i + 1}`),
        stuk === null ? maak('span', { class: 'zacht' }, 'Nog leeg')
          : goed[i] || oef.klaar ? maak('p', { lang: 'en' }, oef.items[stuk], ...(goed[i] ? [maak('b', { class: 'verborgen', lang: 'nl' }, ' Goed')] : []))
            : knop([maak('span', { lang: 'en' }, oef.items[stuk]), icoon('sluit'), maak('span', { class: 'verborgen' }, 'Haal weg')], 'stuk', () => {
              plekken[i] = null;
              oef.gekeken = oef.gekeken?.map((g, n) => (n === i ? '' : g));
              oef.melding.textContent = '';
              teken(bank);
            }))));
      const vak = bank.parentElement;
      if (vak) vak.hidden = !los().length;
      if (focus) focus.querySelector('button')?.focus({ preventScroll: true });
    }

    oef.kijkVolgorde = () => {
      if (los().length) { oef.melding.textContent = `Zet eerst alle stukken in de brief. Er ${los().length === 1 ? 'is nog 1 stuk' : `zijn nog ${los().length} stukken`} over.`; return; }
      const juist = beste();
      goed = plekken.map((stuk, i) => stuk === juist[i]);
      oef.gekeken = goed.map((g) => (g ? 'is-goed' : 'is-fout'));
      oef.pogingen += 1;
      const aantal = goed.filter(Boolean).length;
      if (oef.pogingen === 1) oef.eersteKeer = aantal;
      if (aantal === plekken.length) { toonSlot(); return; }
      oef.melding.textContent = `${aantal} van de ${plekken.length} stukken ${aantal === 1 ? 'staat' : 'staan'} goed. Klik op een oranje stuk om het weg te halen.`;
      teken();
      oef.knoppen.replaceChildren(knop('Kijk opnieuw na', 'knop', oef.kijkVolgorde), knop('Laat de goede volgorde zien', 'knop lijn', () => { plekken = [...juist]; goed = goed.map(() => true); oef.gekeken = goed.map(() => 'is-goed'); toonSlot(); }));
    };
    const slot = maak('div');
    const toonSlot = () => {
      oef.rijen = plekken;   // alleen voor het aantal, bij de uitslag
      rondAf(oef);
      teken();
      slot.replaceChildren(maak('div', { class: 'antwoordvak is-goed', lang: taal }, maak('p', { class: 'oordeel' }, maak('b', {}, zeg('Goed', 'Correct'))), maak('p', {}, ...metTaal(oef.uitleg, taal))));
    };

    oef.knoppen.replaceChildren(knop('Kijk na', 'knop', oef.kijkVolgorde));
    teken();
    const uit = [maak('div', { class: 'volgorde' },
      maak('section', { class: 'kaart' }, maak('h2', {}, 'Klik op het volgende stuk'), maak('p', { class: 'leestip', lang: taal }, maak('b', {}, 'Tip'), ' ', ...metTaal(oef.tip, taal)), bank),
      maak('section', { class: 'kaart' }, maak('h2', {}, 'Jouw brief'), brief, slot))];
    return uit;
  },

  // Een brief met gaten: kies het goede woord
  gaten(oef) {
    oef.rijen = [];
    const maakGat = (n) => {
      const [opties, uitleg] = oef.vragen[n - 1];
      const lijst = maak('select', { 'aria-label': `Gat ${n}`, autocomplete: 'off', lang: 'en' }, maak('option', { value: '' }, '…'),
        ...hussel(opties, `${les.id}${opties[0]}${n}`).map((optie) => maak('option', { value: optie }, optie)));
      const vraag = maakRij(oef, n - 1, [], {
        isLeeg: () => !lijst.value,
        isGoed: () => lijst.value === opties[0],
        zetVast() { lijst.disabled = true; },
        toonGoed() { lijst.value = opties[0]; },
        goedAntwoord: () => opties[0],
        uitleg: () => [uitleg],
      });
      vraag.rij.hidden = true;
      vraag.gat = maak('span', { class: 'invulgat' }, maak('span', { class: 'gatnummer', 'aria-hidden': 'true' }, `${n}`), lijst);
      lijst.addEventListener('change', () => naKeuze(oef, vraag));
      oef.rijen[n - 1] = vraag;
      return vraag.gat;
    };
    const brief = maak('div', { class: 'brief gatenbrief', lang: 'en' }, ...oef.tekst.split('\n\n').map((alinea) => maak('p', { class: 'briefdeel' }, ...metOpmaak(alinea, maakGat))));
    zetKnoppen(oef);
    return [brief, maak('ol', { class: 'vragenlijst gatenuitleg', 'aria-label': 'Uitleg bij de gaten' }, ...oef.rijen.map((vraag) => vraag.rij))];
  },

  // Welke zin past bij de situatie?
  koppel(oef) {
    const zinnen = hussel(oef.vragen.map(([, zin]) => zin), `${les.id}koppel`);
    oef.rijen = oef.vragen.map(([situatie, zin], i) => {
      const id = `${oef.naam}-${i}`, juist = zinnen.indexOf(zin);
      let gekozen;
      const vraag = maakRij(oef, i, [
        maak('p', { class: 'vraagtekst', id, lang: 'en' }, situatie),
        maakKeuzes([...'ABCDEFGH'].slice(0, zinnen.length), { label: id, stijl: 'letters', bijKeuze: (k) => { gekozen = k; naKeuze(oef, vraag); } })], {
        isLeeg: () => gekozen === undefined,
        isGoed: () => gekozen === juist,
        zetVast() { keuzeVast(vraag.rij); kleurKeuze(vraag.rij, juist); },
        toonGoed() {},
        goedAntwoord: () => 'ABCDEFGH'[juist],
        uitleg: (goed) => (goed ? [[maak('span', { lang: 'en' }, `“${zin}”`)]] : [zeg('Lees de situatie nog een keer. Wat wil je precies zeggen?', 'Read the situation again. What exactly do you want to say?')]),
      });
      return vraag;
    });
    zetKnoppen(oef);
    return [maak('section', { class: 'kaart zinnenbank' }, maak('h2', {}, 'De zinnen'), maak('ol', { class: 'zinnenlijst', lang: 'en' }, ...zinnen.map((zin, i) => maak('li', {}, maak('span', { class: 'letter' }, 'ABCDEFGH'[i]), zin)))),
      maakVragenvak(oef)];
  },

  // Een fout stukje verbeteren. De hele zin typen mag ook.
  verbeter(oef) {
    oef.rijen = oef.vragen.map(([zin, goede, uitleg], i) => {
      const id = `${oef.naam}-${i}`;
      const [, voor, fout, na] = zin.match(/^(.*?)\[\[(.*?)\]\](.*)$/s);
      const veld = maak('input', { class: 'invoer', type: 'text', 'aria-labelledby': id, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', lang: 'en' });
      const hele = goede.map((goed) => voor + goed + na);
      const vraag = maakRij(oef, i, [maak('p', { class: 'vraagtekst nadruk', id, lang: 'en' }, voor, maak('span', { class: 'foutwoord' }, fout), na), veld], {
        isLeeg: () => !veld.value.trim(),
        isGoed: () => [...goede, ...hele].some((goed) => kaal(goed) === kaal(veld.value)),
        zetVast() { veld.disabled = true; },
        toonGoed() { veld.value = goede[0]; },
        goedAntwoord: () => goede.slice(0, 3).join(' / '),
        uitleg: () => [uitleg],
      });
      veld.addEventListener('input', () => naKeuze(oef, vraag));
      veld.addEventListener('keydown', (gebeurtenis) => { if (gebeurtenis.key === 'Enter') (oef.rijen[i + 1]?.rij.querySelector('input:enabled') ?? oef.knoppen.querySelector('button'))?.focus(); });
      return vraag;
    });
    return [maakVragenvak(oef)];
  },

  // Zinnen herschrijven. Meer antwoorden zijn goed, dus de computer kijkt alleen naar vaste woorden.
  herschrijf(oef) {
    const vakken = oef.vragen.map(({ zin }, i) => {
      const id = `${oef.naam}-${i}`;
      const { vak } = maakSchrijfvak({ label: id, regels: 2, bijTyp: () => { oef.bezig = true; uitlegvak.replaceChildren(); oef.melding.textContent = ''; } });
      const uitlegvak = maak('div', { class: 'uitlegvak' });
      return { vak, uitlegvak, rij: maak('li', { class: 'vraag' }, maak('span', { class: 'nr' }, `${i + 1}`), maak('div', {}, maak('p', { class: 'vraagtekst', id, lang: 'en' }, zin), vak, uitlegvak)) };
    });
    const vergelijk = () => {
      const leeg = vakken.find(({ vak }) => !vak.value.trim());
      if (leeg) { oef.melding.textContent = 'Schrijf eerst bij elke zin iets op. Daarna zie je de voorbeelden.'; leeg.vak.focus(); return; }
      vakken.forEach(({ vak, uitlegvak }, i) => {
        const { nodig, niet, vb } = oef.vragen[i];
        const tekst = vak.value.replace(/[‘’`´]/g, "'");
        const past = (patroon) => new RegExp(patroon, 'i').test(tekst) || new RegExp(patroon, 'i').test(vak.value);
        const regels = [
          ...nodig.map(([patroon, wat]) => (past(patroon) ? ['goed', zeg('Dit staat erin: ', 'You used: '), wat] : ['letop', zeg('Dit mist misschien nog: ', 'Perhaps still missing: '), wat])),
          ...niet.filter(([patroon]) => past(patroon)).map(([, wat]) => ['letop', zeg('Let op: ', 'Check this: '), wat])];
        uitlegvak.replaceChildren(maak('div', { class: 'antwoordvak voorbeeldvak', lang: taal },
          ...regels.map(([soort, kop, wat]) => maak('p', { class: soort }, maak('b', {}, kop), ...metTaal(wat, taal), /[.!?…”]$/.test(wat) ? '' : '.')),
          maak('p', {}, maak('b', {}, zeg('Zo kan het ook:', 'You could also write:'))),
          maak('ul', { class: 'punten', lang: 'en' }, ...vb.map((zin) => maak('li', {}, zin)))));
      });
      if (!oef.klaar) rondAf(oef);
      oef.melding.textContent = 'De computer kijkt alleen naar vaste woorden. Vergelijk zelf: klopt jouw zin ook?';
      oef.knoppen.replaceChildren(knop('Vergelijk opnieuw', 'knop lijn', vergelijk));
    };
    oef.knoppen.replaceChildren(knop('Vergelijk met een voorbeeld', 'knop', vergelijk));
    return [maak('section', { class: 'kaart vragenvak' }, maak('ol', { class: 'vragenlijst' }, ...vakken.map(({ rij }) => rij)))];
  },

  // Eén alinea schrijven met aantekeningen
  alinea(oef) {
    const { vak, blok } = maakSchrijfvak({ label: `${oef.naam}-kop`, regels: 6, controle: true, bijTyp: () => { oef.bezig = true; oef.melding.textContent = ''; } });
    const plek = maak('div');
    oef.knoppen.replaceChildren(knop('Vergelijk met een voorbeeld', 'knop', () => {
      if (Briefcontrole.telWoorden(vak.value) < 15) { oef.melding.textContent = 'Schrijf eerst je eigen alinea. Daarna zie je een voorbeeld.'; vak.focus(); return; }
      plek.replaceChildren(maak('section', { class: 'kaart' },
        maak('h2', {}, 'Vergelijk'),
        maak('p', {}, 'Staat alles in jouw alinea? Vink aan wat klopt.'),
        ...oef.notities.map((tekst) => maak('label', { class: 'vinkrij' }, maak('input', { type: 'checkbox', autocomplete: 'off' }), maak('span', { lang: 'en' }, tekst))),
        maak('h3', {}, 'Zo kan het ook'),
        maak('p', { class: 'voorbeeld', lang: 'en' }, oef.vb),
        maak('p', { class: 'klein' }, 'Dit is één goede manier. Jouw alinea mag anders zijn.')));
      rondAf(oef);
      plek.scrollIntoView({ block: 'nearest', behavior: rustig.matches ? 'auto' : 'smooth' });
    }));
    return [maak('div', { class: 'naast-elkaar' },
      maak('section', { class: 'kaart' }, maak('h2', { lang: 'en' }, 'Notes', ...vertaald('Aantekeningen')), maak('ul', { class: 'punten', lang: 'en' }, ...oef.notities.map((tekst) => maak('li', {}, tekst)))),
      maak('section', { class: 'kaart' }, maak('h2', { lang: 'en' }, 'You can start like this', ...vertaald('Zo kun je beginnen')), maak('ul', { class: 'hulpzinnen', lang: 'en' }, ...oef.begin.map((tekst) => maak('li', {}, tekst))))),
    maak('section', { class: 'kaart' }, maak('h2', { id: `${oef.naam}-kop` }, 'Jouw alinea'), ...blok), plek];
  },

  // Een hele brief schrijven, stap voor stap
  begeleid(oef) {
    const kaarten = oef.stappen.map((stap, i) => {
      const id = `${oef.naam}-${i}`;
      const { vak, blok } = maakSchrijfvak({ label: id, regels: stap.kort ? 2 : 5, teller: !stap.kort, controle: true, bijTyp: () => { oef.bezig = true; melding.textContent = ''; } });
      const melding = maak('p', { class: 'melding', role: 'status' });
      const vb = maak('div');
      const verderKnop = knop(i < oef.stappen.length - 1 ? 'Volgende stap' : 'Zet mijn brief in elkaar', 'knop', () => {
        if (!vak.value.trim()) { melding.textContent = 'Schrijf eerst iets op. Een foutje maken mag.'; vak.focus(); return; }
        if (i === oef.stappen.length - 1) return toonBrief();
        kaarten[i + 1].kaart.hidden = false;
        verderKnop.hidden = true;
        kaarten[i + 1].vak.focus({ preventScroll: true });
        kaarten[i + 1].kaart.scrollIntoView({ block: 'center', behavior: rustig.matches ? 'auto' : 'smooth' });
      });
      const voorbeeldKnop = knop('Laat een voorbeeld zien', 'knop lijn', () => {
        if (!vak.value.trim()) { melding.textContent = 'Probeer het eerst zelf. Daarna zie je het voorbeeld.'; vak.focus(); return; }
        voorbeeldKnop.hidden = true;
        vb.replaceChildren(maak('p', { class: 'klein' }, 'Zo kan het ook:'), maak('p', { class: 'voorbeeld', lang: 'en' }, stap.vb));
      });
      const kaart = maak('section', { class: 'kaart voorkaart', ...(i && { hidden: '' }) },
        maak('span', { class: 'nummer', 'aria-hidden': 'true' }, `${i + 1}`),
        maak('div', {}, maak('h2', { lang: 'en' }, stap.naam), maak('p', { id, lang: 'en' }, stap.vraag, ...vertaald(stap.nl)),
          maak('ul', { class: 'hulpzinnen', lang: 'en', 'aria-label': 'Zinnen om mee te beginnen' }, ...stap.begin.map((zin) => maak('li', {}, zin))),
          ...blok, vb, melding, maak('div', { class: 'knoppen' }, verderKnop, voorbeeldKnop)));
      return { vak, kaart };
    });

    // Alle stukken achter elkaar zijn samen de brief
    const plek = maak('div', { class: 'scherm' });
    const toonBrief = () => {
      const tekst = kaarten.map(({ vak }) => vak.value.trim()).filter(Boolean).join('\n\n');
      les.eigenBrief = { tekst, situatie: oef.situatie };
      const eis = { soort: les.soort, vorm: 'letter', niveau: les.niveau, woorden: oef.woorden, ...oef.controle };
      const kop = maak('h2', { tabindex: '-1' }, 'Jouw brief');
      plek.replaceChildren(
        maak('section', { class: 'kaart' }, kop, maak('p', { class: 'zacht' }, `${Briefcontrole.telWoorden(tekst)} woorden. De opdracht vraagt ${telling(oef.woorden)}.`), maak('div', { class: 'brief', lang: 'en' }, ...tekst.split('\n\n').map((deel) => maak('p', { class: 'briefdeel' }, deel)))),
        maak('section', { class: 'kaart' }, maak('h2', {}, 'Wat kun je nog verbeteren?'),
          maak('p', { class: 'klein' }, 'De computer kijkt naar vaste dingen, zoals de aanhef en de lengte. Hij kan niet zien of je verhaal klopt. Verander iets hierboven en klik daarna op de knop.'),
          maakMeldingen(Briefcontrole.controleer(tekst, eis), taal)),
        maak('section', { class: 'kaart' }, maak('h2', {}, 'Kijk zelf'), ...les.checklist.map(([en, nl]) => maak('label', { class: 'vinkrij' }, maak('input', { type: 'checkbox', autocomplete: 'off' }), maak('span', { lang: 'en' }, en, ...vertaald(nl))))),
        maak('div', { class: 'knoppen' }, knop('Kijk mijn brief opnieuw na', 'knop lijn', toonBrief),
          knop([icoon('download'), 'Bewaar in Word'], 'knop lijn', () => Wordmaker.download([{ b: 'boven', niveau: les.niveau, t: 'Writing · My letter' }, { b: 'naam' }, { b: 'h1', t: 'My letter' }, { b: 'p', klein: true, t: oef.situatie }, ...tekst.replace(/\*/g, '').split('\n\n').map((t) => ({ b: 'p', t }))], { titel: 'My letter', naam: `English Hub ${les.niveau.toUpperCase()} ${les.titel} - mijn brief` }))));
      if (!oef.klaar) rondAf(oef);
      kop.focus({ preventScroll: true });
      kop.scrollIntoView({ block: 'start', behavior: rustig.matches ? 'auto' : 'smooth' });
    };

    return [maak('section', { class: 'kaart opdrachtvak' }, maak('h2', { lang: 'en' }, 'The situation', ...vertaald('De situatie')), maak('p', { lang: 'en' }, oef.situatie, ...vertaald(oef.situatieNl)),
      maak('p', { lang: 'en' }, maak('b', {}, `Write ${oef.woorden[0]} to ${oef.woorden[1]} words.`), ...vertaald(`Schrijf ${telling(oef.woorden)}.`))),
    ...kaarten.map(({ kaart }) => kaart), plek];
  },
};

function maakVragenvak(oef) {
  zetKnoppen(oef);
  return maak('section', { class: 'kaart vragenvak' }, maak('ol', { class: 'vragenlijst' }, ...oef.rijen.map((vraag) => vraag.rij)));
}


// ==================== KLAAR ====================

function maakKlaar() {
  const open = oefeningen.filter((oef) => !oef.klaar);
  const telbaar = oefeningen.filter((oef) => oef.klaar && oef.rijen?.length);
  const zwakst = telbaar.filter((oef) => oef.eersteKeer < oef.rijen.length).sort((a, b) => a.eersteKeer / a.rijen.length - b.eersteKeer / b.rijen.length)[0];
  const naamVan = (oef) => `Stap ${oef.naam[0].toUpperCase()}, oefening ${oef.naam.slice(2)}`;

  return scherm(
    maak('section', { class: 'lesvak donker klaar' },
      maak('div', {},
        maak('span', { class: 'niveau' }, les.niveau.toUpperCase()), maak('span', { lang: 'en' }, les.titel),
        maak('h1', {}, open.length ? 'Bijna klaar' : 'Je bent klaar'),
        maak('p', {}, open.length ? `Je hebt ${oefeningen.length - open.length} van de ${oefeningen.length} oefeningen gemaakt.` : 'Je hebt alle oefeningen gemaakt. Nu kun je zelf een brief schrijven.'),
        maak('div', { class: 'knoppen' }, open.length ? maak('a', { class: 'knop', href: `#${open[0].naam}` }, `Naar ${naamVan(open[0]).replace('Stap', 'stap')}`) : maak('a', { class: 'knop', href: `schrijfopdracht.html?opdracht=${opdrachten[0].id}` }, 'Schrijf zelf een brief'))),
      maak('img', { src: lesFoto(les), alt: '' })),
    maak('div', { class: 'naast-elkaar' },
      ...(telbaar.length ? [maak('section', { class: 'kaart' }, maak('h2', {}, 'In één keer goed'),
        maak('ul', { class: 'balkjes' }, ...telbaar.map((oef) => maak('li', {}, maak('span', {}, naamVan(oef)),
          maak('span', { class: 'balkje', 'aria-hidden': 'true' }, maak('span', { style: `width: ${(oef.eersteKeer / oef.rijen.length) * 100}%` })), maak('b', {}, `${oef.eersteKeer} van ${oef.rijen.length}`)))),
        ...(zwakst ? [maak('p', { class: 'leestip' }, maak('b', {}, 'Tip'), ' Bekijk ', maak('a', { class: 'tekstlink', href: `#${zwakst.naam}` }, naamVan(zwakst).replace('Stap', 'stap')), ' nog een keer. Lees vooral de uitleg.')] : []))] : []),
      maak('section', { class: 'kaart' }, maak('h2', {}, 'Nu zelf schrijven'),
        maak('ul', { class: 'niveaurijen' }, ...opdrachten.map((o) => maak('li', {}, maak('a', { href: `schrijfopdracht.html?opdracht=${o.id}` }, icoon(o.vorm === 'email' ? 'mail' : 'schrijven'), maak('span', {}, maak('b', { lang: 'en' }, o.titel), maak('span', { class: 'zacht' }, `${VORMNAAM[o.vorm].nl} · ${telling(o.woorden)}`)), icoon('pijl'))))))),
    maak('div', { class: 'knoppen' },
      ...(lesinfo.downloads.pdf ? [maak('a', { class: 'knop lijn', href: lesinfo.downloads.pdf.adres, download: `English Hub ${les.niveau.toUpperCase()} ${les.titel} - handout.pdf` }, icoon('download'), 'Download de samenvatting (pdf)')] : []),
      knop('Doe de les opnieuw', 'knop lijn', () => { if (confirm('Wil je opnieuw beginnen? Je antwoorden gaan dan weg.')) { afsluiten = true; location.hash = ''; location.reload(); } })));
}


// ==================== VAN SCHERM NAAR SCHERM ====================

function huidigScherm() {
  const naam = location.hash.slice(1);
  return schermnamen.includes(naam) ? naam : 'start';
}

function tekenBalk() {
  const nu = huidigScherm(), actief = stapVan(nu);
  const klaar = (stap) => stap !== actief && (['a', 'b', 'c', 'd'].includes(stap) ? oefeningen.filter((o) => stapVan(o.naam) === stap).every((o) => o.klaar) : schermnamen.filter((n) => stapVan(n) === stap).every((n) => gezien.has(n)));
  document.getElementById('stappen').replaceChildren(maak('ol', {}, ...STAPPEN.map(([stap, naam], i) => maak('li', klaar(stap) ? { class: 'voorbij' } : {},
    maak('a', { href: `#${schermnamen.find((n) => stapVan(n) === stap)}`, ...(stap === actief && { 'aria-current': 'step' }) },
      maak('span', { class: 'nummer' }, klaar(stap) ? icoon('vink') : `${i + 1}`), maak('span', { class: 'stapnaam' }, naam))))));

  for (const link of inhoud.querySelectorAll('.delen a')) {
    const naam = link.hash.slice(1);
    link.classList.toggle('klaar', naam !== nu && (oefeningen.find((o) => o.naam === naam)?.klaar ?? gezien.has(naam)));
    if (naam === nu) link.setAttribute('aria-current', 'step'); else link.removeAttribute('aria-current');
  }
}

function toonScherm(eersteKeer) {
  const naam = huidigScherm(), stap = stapVan(naam);
  if (!schermen.has(naam) || naam === 'klaar') {
    const oef = oefeningen.find((o) => o.naam === naam);
    schermen.set(naam, oef ? maakOefening(oef) : stap === 'uitleg' ? maakUitleg(+naam.split('-')[1]) : naam === 'klaar' ? maakKlaar() : maakStart());
  }
  inhoud.replaceChildren(...(naam === 'klaar' ? [] : [maakTaalknop()]), schermen.get(naam));
  gezien.add(naam);
  tekenBalk();

  const kop = inhoud.querySelector('h1');
  document.title = `${naam === 'start' ? les.titel : `${kop.textContent} - ${les.titel}`} (${les.niveau.toUpperCase()}) - English Hub`;
  document.body.classList.toggle('breeduit', !!inhoud.querySelector('.leesvlak.twee'));
  if (eersteKeer) return;
  scrollTo({ top: 0, behavior: 'instant' });
  kop.tabIndex = -1;
  kop.focus({ preventScroll: true });
}

// Sluit je de pagina terwijl je bezig bent? Dan vraagt de browser of je dat zeker weet.
let afsluiten = false;
addEventListener('beforeunload', (gebeurtenis) => {
  if (!afsluiten && oefeningen?.some((oef) => oef.bezig) && oefeningen.some((oef) => !oef.klaar)) gebeurtenis.preventDefault();
});

begin(async (overzicht) => {
  const id = new URLSearchParams(location.search).get('les') ?? '';
  lesinfo = zoekModule(overzicht, id);
  if (!lesinfo) return toonMelding('Deze les is er niet', 'Kies een andere les in het overzicht.', 'schrijven.html', 'Naar alle schrijflessen');
  const niveau = overzicht.niveaus.find((n) => n.id === niveauVan(id));
  les = await haal(lesAdres(id));
  taal = metHulp(niveau.id) ? 'nl' : 'en';
  // De opdrachten bij deze les. Bij een uitdagende les horen ook de andere moeilijke opdrachten van die soort.
  const eigen = niveau.opdrachten.filter((o) => lesBij(overzicht, o)?.id === id);
  const extra = lesinfo.uitdaging ? niveau.opdrachten.filter((o) => o.soort === les.soort && o.moeilijk === 3 && !eigen.includes(o)) : [];
  opdrachten = [...eigen, ...extra];
  oefeningen = maakOefeningen();
  for (const oef of oefeningen) Object.assign(oef, { pogingen: 0, klaar: false, bezig: false });
  schermnamen = ['start', ...Array.from({ length: les.uitleg.length + 2 }, (_, i) => `uitleg-${i + 1}`), ...oefeningen.map((o) => o.naam), 'klaar'];
  zetTaal(metHulp(niveau.id));
  document.getElementById('alle-lessen').href = `schrijven.html?niveau=${niveau.id}`;
  addEventListener('hashchange', () => toonScherm());
  toonScherm(true);
}, 'schrijven/overzicht.json');
