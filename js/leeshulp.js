'use strict';

// English Hub: hulpjes voor lezen.
// De leesles (js/leesles.js) en de versie op papier (hulp/leesblad.js) gebruiken ze allebei.
//
// Zo werken de bestanden samen:
//   teksten/overzicht.json                       alle thema's, met hun datum en foto
//   teksten/usa/martin-luther-king-day/b1.json   één les: de teksten, de vragen en de uitleg
//   js/tekstmaker.js                             maakt een nieuwe les, voor de tekstgenerator
//   dit bestand                                  maakt van een tekst een stukje pagina

const LETTERS = 'ABCDEFGH';

// De leesvaardigheden. Bij elke vraag in de JSON staat er een, bijvoorbeeld "kan": "zoek".
// De tip krijgt een leerling in de uitslag, als dit onderdeel het minst goed ging.
const VAARDIGHEDEN = {
  hoofd: { naam: 'De hoofdgedachte vinden', tip: 'Lees eerst de titel en de eerste zin van elke alinea. Zeg daarna in één zin waar de tekst over gaat.' },
  zoek: { naam: 'Snel iets opzoeken', tip: 'Lees niet alles. Laat je ogen snel over de tekst gaan en zoek een naam, een getal of een datum.' },
  detail: { naam: 'Details begrijpen', tip: 'Zoek eerst de goede alinea. Lees dan de zin ervoor en de zin erna ook.' },
  woord: { naam: 'Woorden begrijpen', tip: 'Ken je een woord niet? Kijk naar de woorden eromheen. Vaak staat er een voorbeeld of een tegenstelling bij.' },
  verwijs: { naam: 'Verwijswoorden', tip: 'Zie je “it”, “they” of “this”? Kijk in de zin ervoor naar wie of wat het verwijst.' },
  tussen: { naam: 'Tussen de regels lezen', tip: 'Het antwoord staat er niet letterlijk. Vraag jezelf af: wat moet waar zijn als dit in de tekst staat?' },
  mening: { naam: 'Mening en toon', tip: 'Let op woorden die een gevoel laten zien, zoals “unfortunately”, “only” of “at last”.' },
  doel: { naam: 'Het doel van een tekst of een zin', tip: 'Vraag je af: waarom schrijft de schrijver dit op? Is het een voorbeeld, een reden of een waarschuwing?' },
  opbouw: { naam: 'De opbouw van een tekst', tip: 'Kijk naar woorden zoals “but”, “then”, “this” en “others”. Zij verbinden zinnen met elkaar.' },
  taal: { naam: 'Grammatica in een tekst', tip: 'Lees de hele zin. Vraag je af welk soort woord er ontbreekt. De grammaticalessen helpen je verder.' },
};

const EXAMEN = 'English Hub hoort niet bij Cambridge. Alle teksten en vragen zijn zelf geschreven.';

// Haalt een les op met het adres van de pagina. Dat kan op twee manieren:
//   ?thema=usa/martin-luther-king-day&niveau=b1   een les over een bijzondere dag
//   ?tekst=A2-R1-7KQ2M9                           een les uit de tekstgenerator
// Geeft niets terug als de les niet bestaat.
async function haalLeesles(overzicht) {
  const adres = new URLSearchParams(location.search);
  if (adres.has('tekst')) return haalGemaakteLes(adres.get('tekst'));

  const niveau = adres.get('niveau');
  const thema = overzicht.themas.find((t) => `${t.land}/${t.id}` === adres.get('thema'));
  if (!thema?.lessen?.[niveau]) return null;
  const les = maakKlaar(await haal(`teksten/${thema.land}/${thema.id}/${niveau}.json`));
  const land = overzicht.landen.find((l) => l.id === thema.land);
  return {
    les, thema, land, fotos: overzicht.fotos,
    waar: `${thema.titel} · ${land.naam}`,   // staat boven de titel
    kopfoto: { src: `fotos/lezen/${thema.foto}.webp`, midden: overzicht.fotos[thema.foto].midden },
  };
}

// Maakt de les die bij een code van de tekstgenerator hoort. Dezelfde code geeft altijd dezelfde les.
async function haalGemaakteLes(code) {
  const gelezen = Tekstmaker.leesCode(code);
  if (!gelezen) return null;
  const bouwstenen = await Tekstmaker.haalBouwstenen(gelezen.niveau);
  try {
    const { les, thema } = Tekstmaker.maakLes(bouwstenen, gelezen);
    return { les: maakKlaar(les), thema, fotos: {}, waar: `${thema.titel} · ${thema.genre}`, kopfoto: { src: `fotos/${thema.foto}.webp`, midden: 'center' } };
  } catch (fout) {
    console.info(`${code}: ${fout.message}`);   // deze code bestaat niet
    return null;
  }
}

// Elke vraag krijgt een nummer. Dat loopt door over alle delen, net als in een examen.
function maakKlaar(les) {
  let nr = 0;
  les.delen.forEach((deel, i) => {
    deel.nr = i + 1;
    for (const vraag of deel.vragen) vraag.nr = ++nr;
  });
  les.aantal = nr;
  les.punten = tel(les.delen, (deel) => deel.vragen.length * deel.punt);
  les.taal = ['a1', 'a2'].includes(les.niveau) ? 'nl' : 'en';   // de taal van de opdrachten
  les.uitlegtaal = les.niveau === 'b2' ? 'en' : 'nl';           // de taal van de uitleg bij een antwoord
  return les;
}

// Telt iets op, bijvoorbeeld alle punten van alle delen
const tel = (lijst, waarde) => lijst.reduce((som, ding) => som + waarde(ding), 0);

// "1 punt", maar "2 punten"
const telPunten = (aantal) => `${aantal} ${aantal === 1 ? 'punt' : 'punten'}`;

// De naam van een deel, zoals "Deel 2 · Waar of niet waar?". Bij B1 en B2 staat "Part 2" al in de naam zelf.
const kopVan = (deel, les) => (les.taal === 'nl' ? `Deel ${deel.nr} · ${deel.kop}` : deel.kop);

// "Deel 1, 5, 6 en 7 hebben dezelfde vorm als het leesexamen B1 Preliminary."
function examenUitleg(les) {
  const nummers = les.delen.filter((deel) => deel.examen).map((deel) => deel.nr);
  return `Deel ${nummers.slice(0, -1).join(', ')} en ${nummers.at(-1)} hebben dezelfde vorm als opdrachten uit het examen ${les.niveau === 'b1' ? 'B1 Preliminary' : 'B2 First'}. ${nummers.length < les.delen.length ? 'De andere delen zijn extra oefening.' : ''}`.trim();
}

// Zet *woord* om in een vet woord. Op de plek van [1], [2] enzovoort komt een gat.
function metOpmaak(tekst, maakGat) {
  return tekst.split(/(\*[^*]+\*|\[\d+\])/).filter(Boolean).map((stuk) => {
    if (stuk.startsWith('*')) return maak('b', {}, stuk.slice(1, -1));
    const gat = stuk.match(/^\[(\d+)\]$/);
    return gat ? maakGat(+gat[1]) : stuk;
  });
}

// Uitleg is meestal Nederlands, met stukjes Engels tussen “ ”. Een voorleesprogramma wil dat graag weten.
function metTaal(tekst, taal) {
  if (taal === 'en') return [tekst];
  return tekst.split(/(“[^”]+”)/).filter(Boolean).map((stuk) => (stuk.startsWith('“') ? maak('span', { lang: 'en' }, stuk) : stuk));
}

// Een foto, met eronder wat je ziet en wie hem maakte
function maakFoto(foto, naam, laden = 'lazy') {
  const licentie = foto.licentieadres ? maak('a', { href: foto.licentieadres }, foto.licentie) : foto.licentie;
  return maak('figure', { class: `foto ${foto.hoog > foto.breed ? 'staand' : 'liggend'}` },
    maak('img', { src: `fotos/lezen/${naam}.webp`, alt: foto.alt, width: foto.breed, height: foto.hoog, loading: laden, style: `object-position: ${foto.midden}` }),
    maak('figcaption', {}, `${foto.bijschrift}. ${foto.soort ?? 'Foto'}: `, maak('a', { href: foto.adres }, foto.maker), ' (', licentie, ')'));
}

// Maakt van een tekst uit de JSON een stukje pagina. Er zijn drie vormen:
// een gewone tekst met alinea's, een poster, en korte teksten met een letter ervoor (A, B, C).
function maakTekst(tekst, les, { fotos, maakGat, foto = true } = {}) {
  const alineas = tekst.alineas.map((alinea, i) => {
    const [, letter, naam, rest] = tekst.vorm === 'letters' ? alinea.match(/^\*([A-H]) · ([^*]+)\* (.*)$/s) : [];
    if (letter) return maak('section', { class: 'kort', 'data-alinea': i + 1 }, maak('h3', {}, maak('span', { class: 'letter' }, letter), naam), maak('p', {}, ...metOpmaak(rest, maakGat)));
    const nummer = tekst.vorm !== 'poster' && tekst.alineas.length > 2 && !maakGat;
    return maak('p', { 'data-alinea': i + 1, ...(nummer && { class: 'genummerd' }) },
      ...(nummer ? [maak('span', { class: 'alineanummer', 'aria-hidden': 'true' }, `${i + 1}`)] : []), ...metOpmaak(alinea, maakGat));
  });
  const herkomst = les.taal === 'en' ? 'Original educational text' : 'Zelf geschreven lestekst';

  return maak('article', { class: `tekst ${tekst.vorm ?? ''}`.trim(), lang: 'en' },
    maak('p', { class: 'genre', lang: les.taal }, `${tekst.genre} · ${herkomst}`),
    maak('h2', {}, tekst.kop),
    ...(foto && tekst.foto ? [maakFoto(fotos[tekst.foto], tekst.foto)] : []),
    maak('div', { class: 'alineas' }, ...alineas),
    ...(tekst.woorden?.length ? [maak('dl', { class: 'woordenlijst', 'aria-label': 'Words' },
      ...tekst.woorden.map(([woord, betekenis]) => maak('div', {}, maak('dt', {}, woord), maak('dd', { lang: les.uitlegtaal }, betekenis))))] : []),
    ...(tekst.noot ? [maak('p', { class: 'noot', lang: les.taal }, tekst.noot)] : []));
}

// Het goede antwoord op een vraag, zoals het in de uitslag en op het antwoordblad staat
function goedAntwoord(deel, vraag) {
  if (Array.isArray(vraag.goed)) return vraag.goed.slice(0, 4).join(' / ');
  if (deel.soort === 'waar') return vraag.goed === 0 ? 'True' : 'False';
  if (deel.bank) return deel.bank[vraag.goed];
  if (deel.soort === 'gaten') return `${LETTERS[vraag.goed]} · ${vraag.opties[vraag.goed]}`;
  return LETTERS[vraag.goed];
}
