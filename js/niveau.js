'use strict';

// English Hub: de pagina Grammatica, met alle lessen van één niveau (a1.html, a2.html en b1.html).
// De namen van de onderwerpen en de lessen staan in lessen/overzicht.json.
// De hulpjes maak(), maakRij() en begin() komen uit js/hulp.js.

// Een kaart met een onderwerp, zoals Past simple, en alle lessen die erbij horen.
function maakOnderwerp(niveau, groep, lessen) {
  return maak('section', { class: 'kaart groep', id: groep.id },
    maak('div', { class: 'groepkop' },
      maak('img', { src: `fotos/${niveau.id}-${groep.id}.webp`, alt: '', width: 720, height: 480, loading: 'lazy' }),
      maak('div', {}, maak('h2', { lang: 'en' }, groep.kop), maak('p', {}, groep.nl)),
      maak('p', {}, telLessen(lessen.length))),
    maak('ul', { class: 'lijst' },
      ...lessen.map((les) => maakRij(les, [maak('span', { lang: 'en' }, les.voorbeeld)], icoon('pijl')))));
}

begin((overzicht) => {
  const niveau = overzicht.find((n) => n.id === document.body.dataset.niveau);
  const lessen = alleLessen([niveau]);

  // De knopjes bovenaan: snel naar een onderwerp
  const snel = document.getElementById('snel');
  snel.append(...niveau.groepen.map((groep) => maak('li', {},
    maak('a', { href: `#${groep.id}`, lang: 'en' }, groep.kop))));
  // Werk je met de Tab-toets? Dan schuift het knopje helemaal in beeld.
  snel.addEventListener('focusin', ({ target }) => {
    if (target.matches(':focus-visible')) target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });

  inhoud.append(...niveau.groepen.map((groep) => maakOnderwerp(niveau, groep, lessen.filter((les) => les.groep === groep))));

  // Koos je al een onderwerp? Dan begin je daar.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
});
