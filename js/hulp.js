'use strict';

// English Hub: hulpjes die alle pagina's gebruiken.
// Zo hoef je hetzelfde stukje code maar één keer te maken.

const inhoud = document.getElementById('inhoud');


// ---------- Stukjes pagina maken ----------

// Maakt een stukje pagina, bijvoorbeeld maak('p', { class: 'zin' }, 'Hallo').
function maak(soort, kenmerken = {}, ...kinderen) {
  const element = document.createElement(soort);
  for (const [naam, waarde] of Object.entries(kenmerken)) element.setAttribute(naam, waarde);
  element.append(...kinderen);
  return element;
}

// Maakt een icoontje. De tekeningen staan in css/huisstijl.css.
const icoon = (naam) => maak('span', { class: `i i-${naam}`, 'aria-hidden': 'true' });

// Maakt een rij voor in een lijst met lessen: het nummer, de naam van de grammatica,
// de naam in het Nederlands en een voorbeeld. Na het voorbeeld kun je er nog iets bij zetten.
function maakRij(les, voorbeeld, ...rest) {
  return maak('li', {},
    maak('span', { class: 'vakje' }, maak('span', { class: 'verborgen' }, 'Les '), `${les.nummer}`),
    maak('a', { href: les.adres },
      maak('b', { lang: 'en' }, les.titel),
      ...(les.basis ? [' ', maak('span', { class: 'basis' }, 'Basis')] : []),   // herhaalt eerst iets van het niveau ervoor
      maak('span', {}, les.nl)),
    maak('span', { class: 'vb' }, ...voorbeeld),
    ...rest);
}


// ---------- De lessen ----------
// Alle namen staan in lessen/overzicht.json. Elke les heeft ook een eigen bestand.

async function haal(adres) {
  const antwoord = await fetch(adres);
  if (antwoord.status === 403) throw Object.assign(new Error(`Niet vrij: ${adres}`), { dicht: (await antwoord.json().catch(() => ({}))).nl ?? 'Dit onderdeel is nu niet vrij te gebruiken.' });   // de schoolserver zegt nee
  if (!antwoord.ok) throw new Error(`Laden mislukt: ${adres} (${antwoord.status})`);
  return antwoord.json();
}

// Maakt van alle niveaus en onderwerpen één lange lijst met lessen.
function alleLessen(niveaus) {
  return niveaus.flatMap((niveau) => {
    let nummer = 0;
    return niveau.groepen.flatMap((groep) => groep.lessen.map((les) => {
      nummer += 1;
      const code = `${niveau.map}/${les.id}`;
      return { ...les, code, nummer, groep, niveau, adres: `les.html?les=${code}` };
    }));
  });
}

// "1 les", maar "2 lessen"
const telLessen = (aantal) => `${aantal} ${aantal === 1 ? 'les' : 'lessen'}`;


// ---------- De pagina starten ----------

function toonMelding(kop, tekst, adres = 'index.html', knop = 'Naar de startpagina') {
  document.getElementById('stappen')?.remove();   // zonder les zijn er ook geen stappen
  inhoud.replaceChildren(
    maak('h1', {}, kop),
    maak('p', {}, tekst),
    maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: adres }, knop)));
}

// Haalt een overzicht op en start de pagina. Meestal is dat het overzicht van de grammaticalessen.
// De leeslessen hebben een eigen overzicht: teksten/overzicht.json.
// Gaat er iets mis? Dan komt er een duidelijke melding.
async function begin(start, overzicht = 'lessen/overzicht.json') {
  if (location.protocol === 'file:') {
    return toonMelding('Zo kan de pagina niet openen',
      'Dubbelklik op het bestand test-starten in de map English Hub. Dan werkt de pagina wel.');
  }
  try {
    await start(await haal(overzicht));
  } catch (fout) {
    if (fout.dicht) return toonMelding('Dit is nu niet open', fout.dicht, 'gratis.html', 'Bekijk wat gratis is');
    console.error(fout);
    toonMelding('De pagina kan niet worden geladen', 'Controleer je internet en probeer het nog een keer.');
  }
}
