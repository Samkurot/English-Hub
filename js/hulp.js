'use strict';

// English Hub: hulpjes voor alle pagina's.

const inhoud = document.getElementById('inhoud');

// Maakt een stukje pagina, bijvoorbeeld maak('p', { class: 'zin' }, 'Hallo').
function maak(soort, kenmerken = {}, ...kinderen) {
  const element = document.createElement(soort);
  for (const [naam, waarde] of Object.entries(kenmerken)) element.setAttribute(naam, waarde);
  element.append(...kinderen);
  return element;
}

// Houdt twee woorden, zoals "is not", samen op één regel.
function bijElkaar(tekst) {
  return tekst.replace(/^(\S+) (\S+)$/, '$1\u00a0$2');
}

// Maakt van *woord* een vet Engels woord. Een los ' blijft bij het woord ervoor staan.
function opmaak(tekst) {
  return tekst.replace(/ '(?=\s|$)/g, "\u00a0'").split('*').map((deel, i) => (i % 2 ? maak('b', { lang: 'en' }, bijElkaar(deel)) : deel));
}

function zonderSterren(tekst) {
  return tekst.replaceAll('*', '');
}

function hoofdletter(woord) {
  return woord[0].toUpperCase() + woord.slice(1);
}

function rondNummer(nummer, wat) {
  return maak('span', { class: 'nummer' }, maak('span', { class: 'verborgen' }, `${wat} `), `${nummer}`);
}

async function haal(adres) {
  const antwoord = await fetch(adres);
  if (!antwoord.ok) throw new Error(`Laden mislukt: ${adres} (${antwoord.status})`);
  return antwoord.json();
}

function toonMelding(kop, tekst) {
  inhoud.replaceChildren(
    maak('h1', { class: 'deel' }, kop),
    maak('p', {}, tekst),
    maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: 'index.html' }, 'Naar de startpagina')));
}

// Start de pagina en toont een duidelijke melding als er iets misgaat.
async function begin(start) {
  if (location.protocol === 'file:') {
    return toonMelding('Zo kan de pagina niet openen',
      'Dubbelklik op het bestand test-starten in de map English Hub. Dan werkt de pagina wel.');
  }
  try {
    await start(await haal('lessen/overzicht.json'));
  } catch (fout) {
    console.error(fout);
    toonMelding('De pagina kan niet worden geladen', 'Controleer je internet en probeer het nog een keer.');
  }
}
