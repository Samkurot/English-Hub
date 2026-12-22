'use strict';

// English Hub: de pagina van een niveau, zoals a1.html.
// Alle groepen en lessen staan in lessen/overzicht.json.

function maakGroep(niveau, groep, eersteNummer) {
  const kop = maak('h2', {}, groep.kop);
  if (groep.engels) kop.append(maak('span', { lang: 'en' }, groep.engels));

  // Op een laptop staan de lessen in twee kolommen. Rijen is het aantal lessen per kolom.
  const rijen = Math.ceil(groep.lessen.length / 2);
  const haltes = groep.lessen.map((les, i) => maak('li', i === rijen - 1 ? { class: 'kolom-eind' } : {},
    maak('a', { class: 'halte', href: `les.html?les=${niveau.map}/${les.id}` },
      rondNummer(eersteNummer + i, 'Les'),
      maak('b', { lang: 'en' }, les.titel),
      maak('span', {}, les.nl))));

  return maak('section', { class: 'groep', id: groep.id },
    maak('img', { src: `fotos/${niveau.id}-${groep.id}.webp`, alt: '', width: 720, height: 480, loading: 'lazy' }),
    maak('div', {}, kop, maak('ul', { class: 'haltes', style: `--rijen: ${rijen}` }, ...haltes)));
}

begin((overzicht) => {
  const niveau = overzicht.find((n) => n.id === document.body.dataset.niveau);
  let nummer = 1;
  const groepen = niveau.groepen.map((groep) => {
    const vak = maakGroep(niveau, groep, nummer);
    nummer += groep.lessen.length;
    return vak;
  });

  inhoud.replaceChildren(
    maak('nav', { class: 'deel', 'aria-labelledby': 'kies' },
      maak('h2', { id: 'kies' }, 'Kies een onderwerp'),
      maak('ul', { class: 'onderwerpen' }, ...niveau.groepen.map((groep) => maak('li', {}, maak('a', { href: `#${groep.id}` }, groep.kop))))),
    ...groepen);

  // Kwam je hier via een les? Dan begin je bij dat onderwerp.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
});
