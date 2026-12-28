'use strict';

// English Hub: wat de twee pagina's van het taaldorp samen gebruiken.
//   taaldorp.html          voor leerlingen (js/taaldorp.js)
//   taaldorp-docent.html   voor docenten (js/taaldorp-docent.js)
//
// In de map taaldorp staat bij elke plek:
//   airport.json       het gesprek, de woorden en het kaartje met informatie
//   airport.svg        de tekening van het gebouw
//   airport-mens.svg   de persoon met wie je praat
// De lijst met alle straten en plekken staat in taaldorp/overzicht.json.
//
// De hulpjes maak(), icoon(), haal() en begin() komen uit js/hulp.js.

const Taaldorp = (() => {
  const LIJST = 'taaldorp/overzicht.json';
  const haalPlek = (id) => haal(`taaldorp/${id}.json`);
  const allePlekken = ({ straten }) => straten.flatMap((straat) => straat.plekken.map((plek) => ({ ...plek, straat })));

  // Engelse tekst. Een voorleesprogramma gebruikt dan ook een Engelse stem.
  const en = (soort, tekst, kenmerken = {}) => maak(soort, { lang: 'en', ...kenmerken }, tekst);
  const tekening = (id, kenmerken = {}) => maak('img', { src: `taaldorp/${id}.svg`, alt: '', width: 240, height: 180, ...kenmerken });
  const mens = (id) => maak('img', { class: 'dmens', src: `taaldorp/${id}-mens.svg`, alt: '', width: 120, height: 120 });

  // Het logo. Dat staat op alles wat je print.
  const merk = () => en('p', 'English Hub', { class: 'dmerk' });

  // Het kaartje met informatie, zoals een ticket of een menukaart
  const maakInfo = (kaart) => maak('dl', { class: 'dinfo' }, ...kaart.regels.map(([wat, waarde]) => maak('div', {}, en('dt', wat), en('dd', waarde))));

  // De twee rolkaarten van een plek. De zinnen komen uit hetzelfde gesprek dat je op het scherm oefent.
  function maakRolkaarten(plek, les) {
    const kop = (rol, wie) => maak('div', { class: 'drolkop' }, maak('span', { class: 'drol' }, `Rol ${rol}`), maak('div', {}, en('h3', `${plek.nr}. ${plek.en}`), maak('p', {}, wie)));
    const extra = (tekst) => maak('div', { class: 'dextra' }, maak('h4', {}, 'Extra: er gebeurt iets'), tekst);
    return [
      maak('article', { class: 'kaart drolkaart', 'data-rol': 'a' }, kop('A', 'Jij bent de bezoeker'),
        maak('p', {}, les.situatie),
        maak('div', { class: 'dinfovak' }, en('h4', les.kaart.titel), maakInfo(les.kaart)),
        maak('h4', {}, 'Dit ga je doen, in het Engels'),
        maak('ol', { class: 'dlijst' }, ...les.gesprek.map((beurt) => maak('li', {}, beurt.taak))),
        extra(maak('p', {}, les.extra.nl)), merk()),
      maak('article', { class: 'kaart drolkaart', 'data-rol': 'b' }, kop('B', `Jij bent ${les.wie}, ${les.werk}`),
        maak('p', {}, 'Lees een zin voor en wacht op het antwoord. Begrijp je het antwoord niet? Vraag dan: ', en('strong', 'Can you say that again, please?')),
        maak('h4', {}, 'Dit zeg je'),
        maak('ol', { class: 'dlijst', lang: 'en' }, ...les.gesprek.map((beurt) => maak('li', {}, beurt.zegt)), maak('li', {}, les.slot)),
        extra(en('p', les.extra.en)), merk()),
    ];
  }

  return { LIJST, haalPlek, allePlekken, en, merk, tekening, mens, maakInfo, maakRolkaarten };
})();
