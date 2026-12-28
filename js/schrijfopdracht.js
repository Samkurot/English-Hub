'use strict';

// English Hub: de schrijfplek. Hier schrijft een leerling een hele tekst, in vijf stappen.
// Dat is een brief of e-mail, en op examenniveau ook een artikel, verhaal, essay, verslag of recensie.
// Adres: schrijfopdracht.html?opdracht=A2-F-01
// Een docent kan in de link drie dingen uitzetten:
//   &hulp=uit       geen schrijfplan, woorden en zinnen
//   &controle=uit   geen automatische controle
//   &model=uit      geen modeltekst aan het einde
//
// De vijf stappen zijn: lezen, plannen, een eerste versie schrijven, verbeteren en vergelijken.
// Zo werkt een echte schrijver ook: je eerste versie hoeft nog niet goed te zijn.
//
// De tekst blijft op dit apparaat staan als de leerling daar zelf op klikt. Zie Bewaard in js/schrijfhulp.js.

const STAPPEN = [['lees', 'Lees'], ['plan', 'Plan'], ['schrijf', 'Schrijf'], ['verbeter', 'Verbeter'], ['klaar', 'Klaar']];
const adres = new URLSearchParams(location.search);
const AAN = Object.fromEntries(['hulp', 'controle', 'model'].map((naam) => [naam, adres.get(naam) !== 'uit']));

let opdracht;    // de opdracht uit schrijven/a2/opdrachten.json
let wijzer;      // de les en de checklist bij deze opdracht, of de uitleg over de tekstsoort
let rubric;
let taal;        // de taal van de feedback: Nederlands bij A2, Engels bij B1 en B2
let nlAan;       // staat de Nederlandse uitleg aan?

// Dit is het werk van de leerling
const werk = { plan: {}, onderwerp: '', tekst: '', eerste: null, klaar: false, punten: {}, vinkjes: {} };
let bewaren = false;     // heeft de leerling op "Bewaar" geklikt?
let veranderd = false;


// ==================== HULPJES ====================

const scherm = (...kinderen) => maak('div', { class: 'scherm' }, ...kinderen);
const vertaald = (nl) => (nl ? [maak('span', { class: 'vertaald', lang: 'nl' }, nl)] : []);
const metOnderwerp = () => opdracht.vorm === 'email' && !opdracht.examen;   // op examenniveau schrijf je geen onderwerp
const vormNaam = () => VORMNAAM[opdracht.vorm].nl.toLowerCase();
const heeftTekst = () => Briefcontrole.telWoorden(werk.tekst) > 0;
const zeg = (nl, en) => (taal === 'nl' ? nl : en);
const naarStap = (stap, tekst, stijl = 'knop') => maak('a', { class: stijl, href: `#${stap}` }, tekst, ...(stijl === 'knop' ? [icoon('pijl')] : []));

// Een kop van een kaart in het Engels, met de vertaling eronder
const kop = (en, nl) => maak('h2', { lang: 'en' }, en, ...vertaald(nl));
const punt = ([en, nl]) => maak('li', { lang: 'en' }, en, ...vertaald(nl));

// Een vinkje dat onthouden wordt zolang de pagina open is
function maakVink(naam, [en, nl]) {
  const vink = maak('input', { type: 'checkbox', autocomplete: 'off', ...(werk.vinkjes[naam] && { checked: '' }) });
  vink.addEventListener('change', () => { werk.vinkjes[naam] = vink.checked; onthoud(); });
  return maak('label', { class: 'vinkrij' }, vink, maak('span', { lang: 'en' }, en, ...vertaald(nl)));
}

// De knop "Nederlandse uitleg"
function maakTaalknop() {
  const vink = maak('input', { type: 'checkbox', autocomplete: 'off', ...(nlAan && { checked: '' }) });
  vink.addEventListener('change', () => { nlAan = vink.checked; document.body.classList.toggle('zonder-nl', !nlAan); });
  return maak('label', { class: 'vinkrij taalknop' }, vink, 'Nederlandse uitleg');
}

const schermkop = (titel, uitleg) => maak('div', { class: 'schermkop' },
  maak('p', { class: 'waar' }, maak('span', { class: 'niveau' }, opdracht.niveau.toUpperCase()), ' ', maak('span', { lang: 'en' }, opdracht.titel)),
  maak('h1', {}, titel), maak('p', {}, uitleg));


// ==================== BEWAREN OP DIT APPARAAT ====================

const bewaarregel = maak('div', { class: 'bewaarregel' });

function tekenBewaren(melding) {
  bewaarregel.replaceChildren(...(bewaren ? [
    maak('p', { role: 'status' }, maak('b', {}, 'Je tekst staat op dit apparaat.'), ` ${melding ?? 'Veranderingen worden vanzelf bewaard.'}`),
    knop('Wis van dit apparaat', 'link', () => {
      if (!confirm('Wil je de bewaarde tekst wissen van dit apparaat? Op dit scherm blijft hij nog staan.')) return;
      Bewaard.wis(opdracht.id);
      bewaren = false;
      tekenBewaren('De bewaarde tekst is gewist.');
    })] : [
    maak('p', { role: 'status' }, melding ?? 'Wil je later verder? Bewaar je tekst dan in deze browser. Gebruik je een computer van school? Haal je tekst dan weg als je klaar bent.'),
    knop('Bewaar op dit apparaat', 'knop lijn', () => { bewaren = true; if (!bewaarNu()) bewaren = false; tekenBewaren(bewaren ? undefined : 'Bewaren lukt niet in deze browser. Kopieer je tekst of haal hem op voor Word.'); })]));
}

function bewaarNu() {
  const { plan, onderwerp, tekst, eerste, klaar, punten, vinkjes } = werk;
  const gelukt = Bewaard.zet(opdracht.id, { plan, onderwerp, tekst, eerste, klaar, punten, vinkjes, tijd: Date.now() });
  if (gelukt) veranderd = false;
  return gelukt;
}

// Na elke verandering. Kort wachten, zodat we niet bij elke letter opslaan.
let klok;
function onthoud() {
  veranderd = true;
  if (!bewaren) return;
  clearTimeout(klok);
  klok = setTimeout(bewaarNu, 400);
}


// ==================== STAP 1: LEES ====================

function maakLees() {
  return scherm(
    maak('section', { class: 'lesvak donker' }, maak('div', {},
      maak('span', { class: 'niveau' }, opdracht.niveau.toUpperCase()), maak('span', {}, soortTekst(opdracht)),
      maak('h1', { lang: 'en' }, opdracht.titel),
      maak('p', {}, `${telling(opdracht.woorden)} · ongeveer ${opdracht.tijd} minuten (schatting) · ${MOEILIJK[opdracht.moeilijk].toLowerCase()}`))),
    // Een e-mail met aantekeningen is breed. Die krijgt de hele breedte, met de opdracht eronder.
    maak('div', { class: opdracht.bron?.alineas ? 'onder-elkaar' : 'naast-elkaar' },
      maak('section', { class: 'kaart' }, kop('Situation', 'De situatie'),
        maak('p', { lang: 'en' }, opdracht.situatie, ...vertaald(opdracht.situatieNl)),
        ...(opdracht.bron ? [maakBron(opdracht.bron)] : [])),
      maak('section', { class: 'kaart opdrachtvak' }, kop('Your task', 'Je opdracht'),
        maak('p', { lang: 'en' }, maak('b', {}, opdracht.taak), ...vertaald(opdracht.taakNl)),
        maak('ul', { class: 'punten' }, ...opdracht.punten.map(punt)))),
    ...(AAN.hulp && wijzer.uitleg ? [maakUitleg(wijzer.uitleg)] : []),
    maak('div', { class: 'naast-elkaar' },
      maak('section', { class: 'kaart' }, kop('How to write it', 'Zo schrijf je het'),
        maak('ul', { class: 'punten' }, ...Schrijfbladen.aanwijzingen(opdracht, true).map(({ t, nl }) => punt([t, nl])))),
      maak('section', { class: 'kaart' }, kop('What you practise', 'Dit oefen je'),
        maak('ul', { class: 'punten' }, ...opdracht.kunnen.map(punt)))),
    ...(opdracht.examen ? [maak('p', { class: 'klein' }, examenNoot(opdracht))] : []),
    maak('div', { class: 'knoppen' }, naarStap('plan', 'Maak een plan')));
}

// Op examenniveau: een korte uitleg over de tekstsoort, zoals een artikel of een verslag
const maakUitleg = ({ kop: titel, nl, uitleg, opbouw, regels }) => maak('section', { class: 'kaart wijzer' }, kop(titel, nl),
  maak('p', { lang: 'en' }, ...metTaal(uitleg[0], 'en'), ...vertaald(uitleg[1])),
  maak('ol', { class: 'opbouw' }, ...opbouw.map(([naam, wat, nlWat]) => maak('li', { lang: 'en' }, maak('b', {}, naam), maak('span', {}, wat, ...vertaald(nlWat))))),
  maak('ul', { class: 'punten' }, ...regels.map(punt)));


// ==================== STAP 2: PLAN ====================

function maakPlan() {
  const vakken = AAN.hulp ? opdracht.steun.plan : [['My plan', 'What do you want to say, and in what order?', 'Wat wil je zeggen, en in welke volgorde?']];
  return scherm(
    schermkop('Maak een plan', 'Schrijf alleen steekwoorden op. Hele zinnen komen straks.'),
    maak('section', { class: 'kaart' }, maak('ol', { class: 'planlijst' }, ...vakken.map(([naam, vraag, nl], i) => {
      const { vak } = maakSchrijfvak({ label: `plan-${i}`, regels: AAN.hulp ? 2 : 7, waarde: werk.plan[naam] ?? '', bijTyp: (tekst) => { werk.plan[naam] = tekst; onthoud(); } });
      return maak('li', {}, maak('div', { id: `plan-${i}` }, maak('b', { lang: 'en' }, naam), maak('p', { lang: 'en' }, vraag, ...vertaald(nl))), vak);
    }))),
    ...(AAN.hulp ? [maak('div', { class: 'naast-elkaar' }, maakWoorden(), maakZinnen())] : []),
    maak('div', { class: 'knoppen' }, naarStap('schrijf', 'Begin met schrijven')));
}

const maakWoorden = () => maak('section', { class: 'kaart' }, kop('Words', 'Woorden'),
  maak('dl', { class: 'woordrijen' }, ...opdracht.steun.woorden.map(([en, nl]) => maak('div', {}, maak('dt', { lang: 'en' }, en), maak('dd', { lang: 'nl' }, nl)))));
const maakZinnen = () => maak('section', { class: 'kaart' }, kop('Sentence starters', 'Zo kun je je zinnen beginnen'),
  maak('ul', { class: 'hulpzinnen', lang: 'en' }, ...opdracht.steun.zinnen.map((zin) => maak('li', {}, zin))));


// ==================== STAP 3: SCHRIJF ====================

// Het vak waar je de tekst typt, met de teller. Dit gebruiken we bij Schrijf en bij Verbeter.
function maakBureau(kopTekst) {
  const [min, max] = opdracht.woorden;
  const stand = maak('p', { class: 'stand' });
  const toonStand = () => {
    const n = Briefcontrole.telWoorden(werk.tekst);
    const wat = n < min ? `nog minstens ${min - n}` : n > max ? `${n - max} te veel` : 'goede lengte';
    stand.replaceChildren(maak('b', {}, n === 1 ? '1 woord' : `${n} woorden`), ` · ${wat} (opdracht: ${telling(opdracht.woorden)})`);
    stand.className = `stand ${n >= min && n <= max ? 'past' : ''}`;
  };
  const { vak } = maakSchrijfvak({ label: 'schrijfvak', regels: { a1: 10, a2: 14 }[opdracht.niveau] ?? 20, waarde: werk.tekst, teller: false, controle: true, bijTyp: (tekst) => { werk.tekst = tekst; toonStand(); onthoud(); } });
  vak.classList.add('schrijfvel');
  vak.placeholder = isBrief(opdracht) ? (opdracht.controle.datum ? '9 October …' : { formeel: 'Dear …', semiformeel: 'Dear …' }[opdracht.controle.soort] ?? 'Dear … / Hi …') : opdracht.controle.titel ? 'Title' : '';
  const onderwerp = maak('input', { type: 'text', id: 'onderwerp', lang: 'en', autocomplete: 'off', maxlength: 120 });
  onderwerp.value = werk.onderwerp;
  onderwerp.addEventListener('input', () => { werk.onderwerp = onderwerp.value; onthoud(); });
  toonStand();
  return maak('section', { class: 'kaart bureau' },
    maak('h2', { id: 'schrijfvak' }, kopTekst),
    ...(metOnderwerp() ? [maak('label', { class: 'veld' }, maak('span', { lang: 'en' }, 'Subject', maak('span', { class: 'vertaald inlijn', lang: 'nl' }, ' (onderwerp)')), onderwerp)] : []),
    vak, stand);
}

function maakSchrijf() {
  const plannen = Object.entries(werk.plan).filter(([, tekst]) => tekst.trim());
  // Kaartjes naast het schrijfvak: de opdracht, je plan, woorden en zinnen
  const kaartjes = [
    ['Opdracht', () => [maak('p', { lang: 'en' }, maak('b', {}, opdracht.taak)), maak('ul', { class: 'punten' }, ...opdracht.punten.map(punt)), ...(opdracht.bron ? [maakBron(opdracht.bron)] : [])]],
    ['Plan', () => (plannen.length ? [maak('dl', { class: 'planterug' }, ...plannen.map(([naam, tekst]) => maak('div', {}, maak('dt', { lang: 'en' }, naam), maak('dd', { lang: 'en' }, tekst))))] : [maak('p', {}, 'Je hebt nog geen plan. ', maak('a', { class: 'tekstlink', href: '#plan' }, 'Maak eerst een plan'), '.')])],
    ...(AAN.hulp ? [['Woorden', () => [...maakWoorden().childNodes]], ['Zinnen', () => [...maakZinnen().childNodes]]] : []),
  ];
  const vak = maak('div', { class: 'hulpvak' });
  const rij = maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Hulp bij het schrijven' }, ...kaartjes.map(([naam, inhoudVan], i) => knop(naam, '', () => kies(i, inhoudVan))));
  const kies = (n, inhoudVan) => { vak.replaceChildren(...inhoudVan()); [...rij.children].forEach((k, i) => k.setAttribute('aria-pressed', i === n)); };
  kies(0, kaartjes[0][1]);

  const melding = maak('p', { class: 'melding', role: 'status' });
  return scherm(
    schermkop('Schrijf je eerste versie', 'Een foutje is niet erg. Verbeteren doe je in de volgende stap.'),
    maak('div', { class: 'werkplek' },
      maak('section', { class: 'kaart hulpkant', 'aria-label': 'Hulp' }, rij, vak),
      maak('div', { class: 'schrijfkant' }, maakBureau(`Jouw ${vormNaam()}`), bewaarregel, melding,
        maak('div', { class: 'knoppen' }, knop(['Klaar met mijn eerste versie', icoon('pijl')], 'knop', () => {
          if (Briefcontrole.telWoorden(werk.tekst) < 15) { melding.textContent = 'Schrijf eerst nog een paar zinnen. Je hebt nu minder dan 15 woorden.'; return; }
          if (werk.eerste === null) werk.eerste = werk.tekst;   // de eerste versie blijft bewaard, zodat je kunt vergelijken
          onthoud();
          location.hash = 'verbeter';
        })))));
}


// ==================== STAP 4: VERBETER ====================

function maakVerbeter() {
  if (werk.eerste === null) return scherm(schermkop('Verbeter je tekst', `Schrijf eerst je ${vormNaam()}. Daarna kun je je tekst hier verbeteren.`), maak('div', { class: 'knoppen' }, naarStap('schrijf', 'Naar schrijven')));

  const feedback = maak('section', { class: 'kaart', tabindex: '-1' });
  const kijk = () => {
    const meldingen = Briefcontrole.controleer(werk.tekst, opdracht.controle, werk.onderwerp);
    const deel = (soorten) => meldingen.filter((m) => soorten.includes(m.soort));
    const goed = deel(['goed']), beter = deel(['letop', 'tip']);
    feedback.replaceChildren(
      maak('h2', {}, 'Feedback van de computer'),
      maak('p', { class: 'klein' }, 'De computer kijkt vaste dingen na, zoals de lengte, de opbouw en bekende fouten. Hij begrijpt je verhaal niet. Hij kan zich ook vergissen: jij beslist.'),
      ...(goed.length ? [maak('h3', { lang: taal }, zeg('Dit ging goed', 'What you did well')), maakMeldingen(goed, taal)] : []),
      maak('h3', { lang: taal }, zeg('Dit kan beter', 'What you can improve')),
      beter.length ? maakMeldingen(beter, taal) : maak('p', { lang: taal }, zeg('De computer vindt niets meer. Lees je tekst nog één keer hardop.', 'The computer has no more remarks. Read your text aloud once more.')),
      ...(beter.length ? [maak('p', { class: 'leestip', lang: taal }, maak('b', {}, zeg('Je volgende stap', 'Your next step')), ` ${zeg('Begin met', 'Start with')}: ${beter[0].naam[taal].toLowerCase()}. ${zeg('Pas je tekst aan en klik daarna op “Kijk opnieuw na”.', 'Change your text and then click “Kijk opnieuw na”.')}`)] : []),
      maak('div', { class: 'knoppen' }, knop('Kijk opnieuw na', 'knop lijn', () => { kijk(); feedback.scrollIntoView({ block: 'nearest' }); })));
  };
  if (AAN.controle) kijk();

  const eerste = maak('details', {}, maak('summary', {}, 'Bekijk je eerste versie'), maak('p', { class: 'voorbeeld', lang: 'en' }, werk.eerste));
  return scherm(
    schermkop('Verbeter je tekst', 'Lees je tekst als de lezer. Verander wat beter kan. Je eerste versie blijft bewaard.'),
    maak('div', { class: 'werkplek' },
      maak('div', { class: 'hulpkant los' },
        maak('section', { class: 'kaart' }, maak('h2', {}, 'Staat alles erin?'), ...opdracht.punten.map((p, i) => maakVink(`punt-${i}`, p))),
        ...(AAN.controle ? [feedback] : []),
        maak('section', { class: 'kaart' }, maak('h2', {}, 'Kijk zelf'), ...wijzer.checklist.map((p, i) => maakVink(`lijst-${i}`, p)))),
      maak('div', { class: 'schrijfkant' }, maakBureau('Jouw tweede versie'), eerste, bewaarregel,
        maak('div', { class: 'knoppen' }, knop([`Mijn ${vormNaam()} is klaar`, icoon('pijl')], 'knop', () => { werk.klaar = true; onthoud(); location.hash = 'klaar'; })))));
}


// ==================== STAP 5: KLAAR ====================

function maakKlaar() {
  if (!werk.klaar) return scherm(schermkop('Nog niet klaar', `Schrijf en verbeter eerst je ${vormNaam()}. Daarna kun je je tekst hier bewaren en vergelijken.`), maak('div', { class: 'knoppen' }, naarStap(werk.eerste === null ? 'schrijf' : 'verbeter', 'Ga verder')));

  const bestand = `English Hub ${opdracht.id} ${opdracht.titel}`.replace(/[\\/:*?"<>|!]/g, '');
  const eigen = maak('div', { class: 'brief', lang: 'en' }, ...(metOnderwerp() && werk.onderwerp ? [maak('p', { class: 'briefdeel onderwerp' }, maak('span', { class: 'veldnaam' }, 'Subject: '), werk.onderwerp)] : []),
    ...werk.tekst.trim().split(/\n\s*\n/).map((deel) => maak('p', { class: 'briefdeel' }, deel)));
  const kopieer = knop([icoon('opdracht'), 'Kopieer mijn tekst'], 'knop lijn', async () => {
    const gelukt = await kopieerTekst(`${metOnderwerp() && werk.onderwerp ? `Subject: ${werk.onderwerp}\n\n` : ''}${werk.tekst}`);
    melding.textContent = gelukt ? 'Je tekst is gekopieerd. Je kunt hem nu ergens anders plakken.' : 'Kopiëren lukt niet in deze browser. Selecteer je tekst en kopieer hem zelf.';
  });
  const melding = maak('p', { class: 'melding', role: 'status' });

  // De modeltekst halen we pas op als de leerling erom vraagt
  const modelvak = maak('div', { class: 'modelvak' });
  const modelknop = knop('Laat de modeltekst zien', 'knop', async () => {
    modelknop.disabled = true;
    try {
      const { model } = (await haal(schrijfAdres(opdracht.niveau, 'modelbrieven')))[opdracht.id];
      const brief = maak('div', {}, maak('div', { class: 'metnl' }, maakBrief(model, { noten: 'nl' })), maak('div', { class: 'meten' }, maakBrief(model, { noten: 'en' })));
      modelvak.replaceChildren(maak('p', { class: 'klein' }, 'Dit is één goede manier. Jouw tekst mag heel anders zijn. Zoek één idee dat je de volgende keer ook wilt gebruiken.'), brief);
    } catch { modelknop.disabled = false; melding.textContent = 'De modeltekst laadt niet. Controleer je internet en probeer het nog een keer.'; }
  });
  modelvak.append(modelknop);

  return scherm(
    maak('section', { class: 'lesvak donker' }, maak('div', {},
      maak('span', { class: 'niveau' }, opdracht.niveau.toUpperCase()), maak('span', { lang: 'en' }, opdracht.titel),
      maak('h1', {}, `Je ${vormNaam()} is klaar`),
      maak('p', {}, `Je schreef ${Briefcontrole.telWoorden(werk.tekst)} woorden. ${werk.eerste.trim() === werk.tekst.trim() ? 'Je tweede versie is hetzelfde als je eerste. Wil je nog iets verbeteren?' : 'Je hebt je eerste versie verbeterd.'}`),
      maak('div', { class: 'knoppen' }, naarStap('verbeter', 'Verander nog iets', 'knop lijn')))),
    maak('section', { class: 'kaart' }, maak('h2', {}, 'Jouw tekst'), eigen,
      maak('div', { class: 'knoppen' },
        knop([icoon('download'), 'Haal op voor Word'], 'knop', () => Wordmaker.download(Schrijfbladen.eigenTekst(opdracht, werk), { titel: opdracht.titel, naam: bestand })),
        knop([icoon('print'), 'Print of bewaar als pdf'], 'knop lijn', () => print()), kopieer), melding,
      maak('p', { class: 'klein nietprinten' }, 'English Hub stuurt je tekst nergens naartoe. Moet je hem inleveren? Geef dan het Word-bestand of de print aan je docent.')),
    maakZelf(),
    ...(AAN.model ? [maak('section', { class: 'kaart nietprinten' }, maak('h2', {}, 'Vergelijk met een modeltekst'), modelvak)] : []),
    maak('div', { class: 'nietprinten' }, bewaarregel),
    maak('div', { class: 'knoppen nietprinten' }, maak('a', { class: 'knop', href: `${NAAR.schrijven}?niveau=${opdracht.niveau}` }, 'Kies een nieuwe opdracht'), ...(wijzer.les ? [maak('a', { class: 'knop lijn', href: `schrijfles.html?les=${wijzer.les.id}` }, 'Naar de les')] : [])));
}

// Jezelf beoordelen met de rubric. Na elk onderdeel zie je je punten en een volgende stap.
function maakZelf() {
  const uitslag = maak('div', { class: 'zelfuitslag', role: 'status' });
  const toon = () => {
    const gekozen = rubric.criteria.map((c, i) => [c, werk.punten[i]]).filter(([, p]) => p);
    if (gekozen.length < rubric.criteria.length) { uitslag.replaceChildren(maak('p', { class: 'zacht' }, `Nog ${rubric.criteria.length - gekozen.length} van de ${rubric.criteria.length} onderdelen.`)); return; }
    const totaal = gekozen.reduce((som, [, p]) => som + p, 0);
    const hoogste = Math.max(...gekozen.map(([, p]) => p)), laagste = Math.min(...gekozen.map(([, p]) => p));
    const sterk = gekozen.find(([, p]) => p === hoogste)[0], zwak = gekozen.find(([, p]) => p === laagste)[0];
    const naam = (c) => (taal === 'nl' ? c.nl.toLowerCase() : c.naam);
    uitslag.replaceChildren(maak('div', { class: 'score', lang: taal },
      maak('p', {}, maak('b', {}, zeg(`Jij geeft jezelf ${totaal} van de ${rubric.max} punten.`, `You give yourself ${totaal} out of ${rubric.max} points.`))),
      maak('p', {}, zeg('Dit ging goed: ', 'What you did well: '), maak('b', {}, naam(sterk)), '. ',
        ...(laagste < hoogste || laagste < rubric.stappen[0] ? [zeg('Je volgende stap: ', 'Your next step: '), maak('b', {}, naam(zwak)), '. ', taal === 'nl' ? zwak.tekstNl[0] : zwak.tekst[0]] : [zeg('Probeer nu een moeilijkere opdracht.', 'Now try a more difficult task.')]))));
  };
  const tabel = maakRubric(rubric, { taal, bijKeuze: (i, punten) => { werk.punten[i] = punten; onthoud(); toon(); } });
  tabel.querySelectorAll('.criterium').forEach((vak, i) => { for (const rondje of vak.querySelectorAll('input')) rondje.checked = +rondje.value === werk.punten[i]; });
  toon();
  return maak('section', { class: 'kaart zelf' }, maak('h2', {}, 'Wat vind je er zelf van?'),
    maak('p', { class: 'klein', lang: taal }, `${zeg('Kies bij elk onderdeel wat het best past.', 'Choose the description that fits best.')} ${taal === 'nl' ? rubric.uitlegNl : rubric.uitleg}`), tabel, uitslag);
}


// ==================== VAN STAP NAAR STAP ====================

const MAKERS = { lees: maakLees, plan: maakPlan, schrijf: maakSchrijf, verbeter: maakVerbeter, klaar: maakKlaar };
const huidigeStap = () => (location.hash.slice(1) in MAKERS ? location.hash.slice(1) : 'lees');

function tekenBalk() {
  const nu = huidigeStap();
  const af = { lees: true, plan: Object.values(werk.plan).some((tekst) => tekst.trim()), schrijf: werk.eerste !== null, verbeter: werk.klaar, klaar: false };
  document.getElementById('stappen').replaceChildren(maak('ol', {}, ...STAPPEN.map(([stap, naam], i) => maak('li', af[stap] && stap !== nu ? { class: 'voorbij' } : {},
    maak('a', { href: `#${stap}`, ...(stap === nu && { 'aria-current': 'step' }) },
      maak('span', { class: 'nummer' }, af[stap] && stap !== nu ? icoon('vink') : `${i + 1}`), maak('span', { class: 'stapnaam' }, naam))))));
}

function toonStap(eersteKeer) {
  const stap = huidigeStap();
  inhoud.replaceChildren(maakTaalknop(), MAKERS[stap]());
  tekenBalk();
  tekenBewaren();
  const h1 = inhoud.querySelector('h1');
  document.title = `${stap === 'lees' ? opdracht.titel : `${h1.textContent} - ${opdracht.titel}`} (${opdracht.niveau.toUpperCase()}) - English Hub`;
  document.body.classList.toggle('breeduit', !!inhoud.querySelector('.werkplek'));
  if (eersteKeer) return;
  scrollTo({ top: 0, behavior: 'instant' });
  h1.tabIndex = -1;
  h1.focus({ preventScroll: true });
}

// Sluit je de pagina terwijl je tekst nog niet bewaard is? Dan vraagt de browser of je dat zeker weet.
addEventListener('beforeunload', (gebeurtenis) => {
  if (bewaren && veranderd) bewaarNu();
  if (!bewaren && veranderd && heeftTekst()) gebeurtenis.preventDefault();
});

begin(async (overzicht) => {
  opdracht = await haalOpdracht(overzicht, (adres.get('opdracht') ?? '').toUpperCase());
  if (!opdracht) return toonMelding('Deze opdracht is er niet', 'Kies een andere opdracht in het overzicht.', NAAR.schrijven, 'Naar alle opdrachten');
  const [uitleg, beoordeling] = await Promise.all([haalWijzer(overzicht, opdracht), haal(schrijfAdres(opdracht.niveau, 'rubric'))]);
  wijzer = uitleg;
  rubric = rubricVoor(beoordeling, opdracht);
  taal = metHulp(opdracht.niveau) ? 'nl' : 'en';
  nlAan = taal === 'nl';
  document.body.classList.toggle('zonder-nl', !nlAan);
  zetWegTerug(`writing/${opdracht.niveau}/${opdracht.id.toLowerCase()}`, `schrijven.html?niveau=${opdracht.niveau}`);

  // Is er een bewaarde tekst op dit apparaat? Dan ga je daarmee verder.
  const oud = Bewaard.lees(opdracht.id);
  if (oud) {
    bewaren = true;
    Object.assign(werk, oud);
    if (!location.hash) history.replaceState(null, '', `#${werk.klaar ? 'klaar' : werk.eerste !== null ? 'verbeter' : heeftTekst() ? 'schrijf' : 'plan'}`);
  }
  addEventListener('hashchange', () => toonStap());
  toonStap(true);
}, 'schrijven/overzicht.json');
