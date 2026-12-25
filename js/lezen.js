'use strict';

// English Hub: de twee overzichten van de leesteksten.
//   lezen.html          voor leerlingen: kies een thema op je eigen niveau
//   lezen-docent.html   voor docenten: zoeken, delen, printen en de antwoorden
//
// Alle thema's staan in teksten/overzicht.json. Een thema met "lessen" is klaar.
// Een thema zonder "lessen" komt later. Dat staat er dan ook bij.
// De hulpjes maak(), icoon() en begin() komen uit js/hulp.js. De hulpjes pak(), uitAdres(),
// kiesKnop(), schoon() en kopieerLink() komen uit js/hub.js.

const LEESNIVEAUS = ['a1', 'a2', 'b1', 'b2'];
const SOORTEN = { vrij: 'Vrije dag', herdenking: 'Herdenking', feest: 'Feest of traditie', thema: 'Themadag of themamaand' };
const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

const codeVan = (thema) => `${thema.land}/${thema.id}`;
const isKlaar = (thema) => !!thema.lessen;
const maandVan = (thema) => Math.floor(thema.dag / 100);   // 704 is 4 juli, dus maand 7
const telThemas = (aantal) => `${aantal} ${aantal === 1 ? 'thema' : "thema's"}`;
const leeslesAdres = (thema, niveau) => `leesles.html?thema=${codeVan(thema)}&niveau=${niveau}`;
const feiten = (les) => `${les.woorden} woorden · ${les.minuten} ${les.minuten === 1 ? 'minuut' : 'minuten'} lezen · ${les.vragen} vragen`;

const maakThemafoto = (thema, fotos) => {
  const foto = fotos[thema.foto];
  return maak('img', { src: `fotos/lezen/${thema.foto}.webp`, alt: '', width: foto.breed, height: foto.hoog, style: `object-position: ${foto.midden}`, loading: 'lazy' });
};

// Een rij in de lijst "komt later": de datum, de naam en waar het over gaat
const maakLaterRij = (thema) => maak('li', {},
  maak('span', { class: 'wanneer' }, thema.wanneer),
  maak('span', {}, maak('b', { lang: 'en' }, thema.titel), maak('span', {}, thema.nl)));


// ==================== VOOR LEERLINGEN (lezen.html) ====================

function startLezen({ landen, themas, fotos }) {
  const niveau = LEESNIVEAUS.includes(uitAdres('niveau')) ? uitAdres('niveau') : 'a1';
  document.querySelector(`.schakel [data-niveau="${niveau}"]`).setAttribute('aria-current', 'true');
  document.title = `Lezen ${niveau.toUpperCase()} - English Hub`;

  // De andere pagina's openen op hetzelfde niveau
  for (const link of document.querySelectorAll('[data-grammatica]')) link.href = `${niveau}.html`;
  for (const link of document.querySelectorAll('[data-schrijven]')) link.href = `schrijven.html?niveau=${niveau}`;
  for (const link of document.querySelectorAll('a[href^="student.html"]')) link.href = link.getAttribute('href').replace('student.html', `student.html?niveau=${niveau}`);

  if (niveau === 'b1' || niveau === 'b2') {
    pak('examen').hidden = false;
    pak('examen-uitleg').textContent = `Veel opdrachten hebben dezelfde vorm als in het examen ${niveau === 'b1' ? 'B1 Preliminary' : 'B2 First'}. English Hub hoort niet bij Cambridge. Alle teksten en vragen zijn zelf geschreven.`;
  }

  pak('landen').replaceChildren(...landen.map((land) => {
    const van = themas.filter((thema) => thema.land === land.id);
    const later = van.filter((thema) => !isKlaar(thema));
    return maak('section', { class: 'land' },
      maak('h2', { lang: 'en' }, land.naam),
      maak('p', { class: 'zacht' }, land.nl),
      maak('ul', { class: 'themas' }, ...van.filter(isKlaar).map((thema) => maakThemakaart(thema, niveau, fotos))),
      ...(later.length ? [maak('details', { class: 'kaart' },
        maak('summary', {}, `Nog ${telThemas(later.length)}: deze komen later`),
        maak('ul', { class: 'laterlijst' }, ...later.map(maakLaterRij)))] : []));
  }));
}

// De hele kaart is een link naar de les
function maakThemakaart(thema, niveau, fotos) {
  const les = thema.lessen[niveau];
  return maak('li', {}, maak('a', { class: 'themakaart', href: leeslesAdres(thema, niveau) },
    maakThemafoto(thema, fotos),
    maak('span', { class: 'naam' },
      maak('span', { class: 'wanneer' }, thema.wanneer),
      maak('b', { lang: 'en' }, thema.titel),
      maak('span', {}, thema.nl),
      maak('span', { class: 'lestitel' }, maak('span', { class: 'niveau' }, niveau.toUpperCase()), ' ', maak('span', { lang: 'en' }, les.titel)),
      maak('span', { class: 'zacht' }, feiten(les)),
      maak('span', { class: 'haal' }, 'Begin met lezen', icoon('pijl')))));
}


// ==================== VOOR DOCENTEN (lezen-docent.html) ====================

async function startLezenDocent(overzicht) {
  if (uitAdres('thema')) {
    const gevonden = await haalLeesles(overzicht);
    if (gevonden) return toonThema(gevonden);
  }
  startThemas(overzicht);
}

// ---------- Deel 1: alle thema's, met zoeken en filters ----------

function startThemas({ landen, themas, fotos }) {
  pak('kies-soort').append(...Object.entries(SOORTEN).map(([id, naam]) => maak('option', { value: id }, naam)));
  pak('kies-maand').append(...MAANDEN.map((maand, i) => maak('option', { value: i + 1 }, maand)));

  // Bij elk thema: alle woorden waarop je het kunt vinden
  const zoekwoorden = new Map(themas.map((thema) => {
    const land = landen.find((l) => l.id === thema.land);
    return [thema, schoon([thema.titel, thema.nl, thema.wanneer, SOORTEN[thema.soort], land.id, land.naam, land.nl, ...Object.values(thema.lessen ?? {}).map((les) => les.titel)].join(' '))];
  }));

  let landKeuze = '';
  function toon() {
    const woorden = schoon(pak('zoek').value).trim().split(' ').filter(Boolean);
    const niveau = pak('kies-niveau').value;
    const gevonden = themas.filter((thema) => (!landKeuze || thema.land === landKeuze)
      && (!pak('kies-soort').value || thema.soort === pak('kies-soort').value)
      && (!pak('kies-maand').value || maandVan(thema) === +pak('kies-maand').value)
      && woorden.every((woord) => zoekwoorden.get(thema).includes(` ${woord}`)));
    const klaar = gevonden.filter(isKlaar);
    const later = gevonden.filter((thema) => !isKlaar(thema));

    pak('gevonden').textContent = klaar.length ? `${telThemas(klaar.length)} om nu te gebruiken`
      : later.length ? 'Dit thema is er nog niet. Hieronder zie je wat er later komt.' : 'Niets gevonden. Probeer een ander woord of een andere keuze.';
    if (!klaar.length && later.length > 1) pak('gevonden').textContent = "Deze thema's zijn er nog niet. Hieronder zie je wat er later komt.";
    pak('themas').replaceChildren(...klaar.map((thema) => maakThemarij(thema, landen, niveau, fotos)));

    pak('later').hidden = !later.length;
    pak('later-landen').replaceChildren(...landen.map((land) => [land, later.filter((thema) => thema.land === land.id)]).filter(([, lijst]) => lijst.length)
      .map(([land, lijst]) => maak('div', {}, maak('h3', { lang: 'en' }, land.naam), maak('ul', { class: 'laterlijst' }, ...lijst.map(maakLaterRij)))));
  }

  pak('zoek').addEventListener('input', toon);
  for (const id of ['kies-niveau', 'kies-soort', 'kies-maand']) pak(id).addEventListener('change', toon);
  pak('land').addEventListener('click', (gebeurtenis) => {
    const knop = gebeurtenis.target.closest('button');
    if (!knop) return;
    landKeuze = knop.value;
    kiesKnop(pak('land'), landKeuze);
    toon();
  });
  toon();
  pak('alle-themas').hidden = false;
}

// Een thema met zijn foto, de datum en een rij voor elk niveau
function maakThemarij(thema, landen, gekozen, fotos) {
  const niveaus = LEESNIVEAUS.filter((n) => thema.lessen[n] && (!gekozen || n === gekozen));
  return maak('li', { class: 'themarij' },
    maakThemafoto(thema, fotos),
    maak('div', {},
      maak('h3', { lang: 'en' }, thema.titel),
      maak('p', { class: 'zacht' }, `${landen.find((land) => land.id === thema.land).nl} · ${thema.wanneer} · ${thema.vrij}`),
      maak('ul', { class: 'niveaurijen' }, ...niveaus.map((n) => maak('li', {}, maak('a', { href: `lezen-docent.html?thema=${codeVan(thema)}&niveau=${n}` },
        maak('span', { class: 'niveau' }, n.toUpperCase()),
        maak('span', {}, maak('b', { lang: 'en' }, thema.lessen[n].titel), maak('span', { class: 'zacht' }, feiten(thema.lessen[n]))),
        icoon('pijl')))))));
}

// ---------- Deel 2: één thema op één niveau ----------

// De vier pdf-bestanden bij elke les, zoals teksten/uk/windrush-day/b1-tekst.pdf
const PAPIER = [
  { id: 'les', naam: 'De hele les', kort: 'De opdrachten vooraf, de teksten en alle vragen. Zonder antwoorden.' },
  { id: 'tekst', naam: 'Alleen de teksten', kort: 'Handig om samen te lezen.' },
  { id: 'opdrachten', naam: 'Alleen de opdrachten', kort: 'Alle vragen, met ruimte om te schrijven.' },
  { id: 'antwoorden', naam: 'Antwoorden en uitleg', kort: 'Voor jou: elk antwoord, met de punten en de plek in de tekst.' },
];

async function toonThema({ les, thema, land }) {
  const { let_op: letOp, bronnen } = await haal(`teksten/${codeVan(thema)}/bronnen.json`);
  const naam = les.niveau.toUpperCase();
  document.title = `${thema.titel} ${naam} - Teacher Hub - English Hub`;
  pak('thema-titel').textContent = thema.titel;
  pak('thema-dag').textContent = `${land.nl} · ${thema.wanneer} · ${thema.vrij}`;
  pak('niveaus').replaceChildren(...LEESNIVEAUS.filter((n) => thema.lessen[n]).map((n) =>
    maak('a', { href: `lezen-docent.html?thema=${codeVan(thema)}&niveau=${n}`, ...(n === les.niveau && { 'aria-current': 'true' }) }, n.toUpperCase())));

  pak('les-niveau').textContent = naam;
  pak('les-feiten').textContent = `${feiten(thema.lessen[les.niveau])} · ${les.punten} punten`;
  pak('les-titel').textContent = les.titel;
  pak('les-intro').textContent = les.intro;
  pak('les-intro').lang = les.taal;
  pak('les-doelen').lang = les.taal;
  pak('les-doelen').replaceChildren(...les.doelen.map((doel) => maak('li', {}, doel)));
  pak('les-open').href = leeslesAdres(thema, les.niveau);
  pak('les-kopieer').addEventListener('click', () => kopieerLink({ adres: leeslesAdres(thema, les.niveau) }));

  pak('les-delen').replaceChildren(...les.delen.map((deel) => maak('li', {},
    maak('span', { lang: les.taal }, kopVan(deel, les)),
    maak('span', { class: 'zacht' }, `${deel.vragen.length} vragen · ${telPunten(deel.vragen.length * deel.punt)}`))));
  if (les.delen.some((deel) => deel.examen)) {
    pak('examen').hidden = false;
    pak('examen').textContent = `${examenUitleg(les)} ${EXAMEN}`;
  }

  pak('papier').replaceChildren(...PAPIER.map((blad) => {
    const adres = `teksten/${codeVan(thema)}/${les.niveau}-${blad.id}.pdf`;
    const bestand = `Lezen ${naam} - ${thema.titel} - ${blad.naam}.pdf`.replace(/[\\/:*?"<>|]/g, '-');
    const erachter = () => maak('span', { class: 'verborgen' }, `: ${blad.naam}`);
    return maak('li', {},
      maak('h3', {}, blad.naam),
      maak('p', {}, blad.kort),
      maak('div', { class: 'acties' },
        maak('a', { class: 'link', href: adres, download: bestand }, icoon('download'), 'Download', erachter()),
        maak('a', { class: 'link', href: adres, target: '_blank' }, icoon('print'), 'Bekijk en print', erachter())));
  }));

  pak('let-op').replaceChildren(...letOp.map((regel) => maak('li', {}, regel)));
  pak('bronnen').replaceChildren(...bronnen.map(([wie, titel, adres, waarvoor]) => maak('li', {},
    maak('a', { class: 'link', href: adres, lang: 'en' }, titel),
    maak('span', {}, `${wie}. Gebruikt voor: ${waarvoor}.`))));
  pak('een-thema').hidden = false;
}

begin({ lezen: startLezen, 'lezen-docent': startLezenDocent }[hub], 'teksten/overzicht.json');
