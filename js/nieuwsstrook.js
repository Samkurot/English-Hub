'use strict';

// English Hub: de strook van Ten Past News op de homepage.
// Is er een echte, gepubliceerde editie? Dan staat die er, met de datum. Anders staat er alleen een korte uitleg met een link naar de voorbeeldles.
// Een verzonnen oefenbericht komt hier nooit als nieuws te staan. De naam en de afzender staan in nieuws/reeks.json.

(async () => {
  const vak = document.getElementById('nieuwsstrook'); if (!vak) return;
  try {
    const [{ naam, afzender, payoff, toelichting, toelichtingActief }, { edities, actief }] = await Promise.all([haal('nieuws/reeks.json'), haal('nieuws/overzicht.json')]), laatste = edities.find((e) => !e.demo);
    if (!laatste) {
      vak.replaceChildren(maak('section', { class: 'nieuwsstrook klein', 'aria-label': naam }, maak('p', { class: 'nieuwsmerk', lang: 'en' }, maak('img', { src: 'nieuws/merk.svg', alt: '', width: '40', height: '40' }), maak('b', {}, naam), ` ${afzender}`),
        maak('p', {}, maak('b', { lang: 'en' }, payoff), ` ${toelichting}`), maak('a', { class: 'knop lijn', href: 'ten-past-news.html' }, 'Bekijk de voorbeeldles')));
      vak.hidden = false; return;
    }
    const adres = `ten-past-news.html?editie=${laatste.id}`, dag = new Date(`${laatste.gepubliceerd}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
    vak.replaceChildren(maak('section', { class: 'nieuwsstrook', 'aria-label': naam },
      maak('div', { class: 'nieuwskop' }, maak('p', { class: 'nieuwsmerk', lang: 'en' }, maak('img', { src: 'nieuws/merk.svg', alt: '', width: '40', height: '40' }), maak('b', {}, naam), ` ${afzender}`), maak('p', { class: 'nieuwsdatum' }, `${actief ? '' : 'Laatste editie · '}Week ${laatste.week} · ${dag}`)),
      maak('h2', { lang: 'en' }, maak('a', { href: adres }, laatste.titel)), maak('p', {}, laatste.kernvraag, ...(actief ? [maak('span', { class: 'zacht' }, ` ${toelichtingActief}`)] : [])),
      maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: `${adres}&bord=1` }, icoon('scherm'), 'Start op het bord'), ...['A1', 'A2', 'B1', 'B2'].map((n) => maak('a', { class: 'knop lijn', href: `${adres}&niveau=${n.toLowerCase()}`, 'aria-label': `Bekijk niveau ${n}` }, n)),
        maak('a', { class: 'knop lijn', href: `${adres}&print=klas` }, icoon('print'), 'Print werkblad'), Materiaal.toevoegknop({ id: `nieuws/${laatste.id}`, titel: laatste.titel, soort: 'nieuws', minuten: [10] }, { naam: 'Voeg 10 minuten toe' }))));
    vak.hidden = false;
  } catch { /* geen nieuws: dan blijft de strook weg */ }
})();
