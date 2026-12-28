'use strict';

// English Hub: de pagina Grammatica, met alle lessen van één niveau (a1.html, a2.html, b1.html en b2.html).
// De namen van de onderwerpen en de lessen staan in lessen/overzicht.json.
// De hulpjes maak(), maakRij() en begin() komen uit js/hulp.js.

// Een kaart met een onderwerp, zoals Past simple, en alle lessen die erbij horen.
// Elk onderwerp is een stap. Zo weet je waar je begint en wat erna komt.
function maakOnderwerp(niveau, groep, stap, lessen) {
  return maak('section', { class: 'kaart groep', id: groep.id },
    maak('div', { class: 'groepkop' },
      maak('img', { src: `fotos/${niveau.id}-${groep.id}.webp`, alt: '', width: 720, height: 480, loading: 'lazy' }),
      maak('div', {},
        maak('h2', {}, maak('span', { class: 'stap' }, `Stap ${stap}`), maak('span', { lang: 'en' }, groep.kop)),
        maak('p', {}, groep.nl)),
      maak('p', {}, telLessen(lessen.length))),
    maak('ul', { class: 'lijst' },
      ...lessen.map((les) => maakRij(les, [maak('span', { lang: 'en' }, les.voorbeeld)], icoon('pijl')))));
}

begin((overzicht) => {
  const niveau = overzicht.find((n) => n.id === document.body.dataset.niveau);
  // Een les opent de docentpagina, met de uitleg, de werkbladen en de antwoorden bij elkaar
  const lessen = alleLessen([niveau]).map((les) => (opSchoolserver ? les : { ...les, adres: docentpagina(`grammar/${niveau.id}/${les.id}`) }));

  // De knopjes bovenaan: snel naar een onderwerp
  const snel = document.getElementById('snel');
  snel.append(...niveau.groepen.map((groep, i) => maak('li', {},
    maak('a', { href: `#${groep.id}` }, maak('span', { class: 'verborgen' }, 'Stap '), maak('span', { class: 'nr' }, `${i + 1}`), maak('span', { lang: 'en' }, groep.kop)))));
  // Werk je met de Tab-toets? Dan schuift het knopje helemaal in beeld.
  snel.addEventListener('focusin', ({ target }) => {
    if (target.matches(':focus-visible')) target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });

  inhoud.append(...niveau.groepen.map((groep, i) => maakOnderwerp(niveau, groep, i + 1, lessen.filter((les) => les.groep === groep))));

  // Koos je al een onderwerp? Dan begin je daar.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
});
