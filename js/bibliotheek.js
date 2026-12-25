'use strict';

// English Hub: de centrale bibliotheek voor docenten (bibliotheek.html).
// Hier staan de lessen die de eigenaar in het beheer heeft gepubliceerd. Een docent zoekt een les, bekijkt de uitleg
// voor de docent, downloadt de bestanden en zet de les klaar. De server bepaalt wat bij het pakket van de school hoort.

(() => {
  const { maak, icoon, t, vraag, veld, kiezer, tel } = School;
  const uniek = (lijst) => [...new Set(lijst.filter(Boolean))];

  function kaart(l) {
    return maak('li', { class: 'kaart leskaart-klas' }, maak('div', {},
      maak('h2', {}, l.titel, ' ', maak('span', { class: 'niveau' }, l.niveau)),
      l.leerdoel && maak('p', {}, l.leerdoel),
      maak('p', { class: 'zacht' }, [l.categorie, l.onderwerp, l.duur && `${l.duur} minutes`].filter(Boolean).join(' · ')),
      !l.open && maak('p', { class: 'waarschuwing' }, l.pakket ? t(`This lesson is part of ${l.pakket}. Ask your school administrator.`, `Deze les hoort bij ${l.pakket}. Vraag het aan je schoolbeheerder.`) : t('Your school has no active licence at the moment.', 'Je school heeft nu geen geldige licentie.')),
      l.docent && maak('details', {}, maak('summary', {}, 'Teacher notes'), maak('p', { class: 'docenttekst' }, l.docent)),
      l.bestanden?.length > 0 && School.bestandenlijst(l.bestanden),
      l.dicht?.length > 0 && maak('p', { class: 'zacht' }, t('Not in your package: ', 'Niet in jullie pakket: '), l.dicht.map((b) => `${b.naam} (${b.pakket})`).join(', '))),
    maak('div', { class: 'knoppen' }, l.open && (l.vorm === 'bestanden' ? maak('p', { class: 'zacht' }, t('Files only', 'Alleen om te downloaden')) : maak('a', { class: 'knop', href: `lesmaker.html#toevoegen/library/${l.versie}`, 'aria-label': `Assign ${l.titel}` }, icoon('opdracht'), 'Assign'))));
  }

  School.start('docent', async ({ ik, inhoud }) => {
    const { lessen } = await vraag('GET', '/api/bibliotheek');
    // De filters staan in het adres. Zo blijven ze staan als je teruggaat.
    const filter = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
    const lijst = maak('ul', { class: 'leslijst' }), aantal = maak('p', { class: 'zacht', role: 'status' });
    const zoekveld = maak('input', { type: 'search', autocomplete: 'off', value: filter.q ?? '', placeholder: 'Title, topic or goal' });
    const niveau = kiezer([['', 'All levels'], ...uniek(lessen.map((l) => l.niveau)).sort().map((n) => [n, n])], filter.niveau ?? ''), soort = kiezer([['', 'All kinds'], ...uniek(lessen.map((l) => l.categorie)).map((c) => [c, c])], filter.soort ?? '');
    const toon = () => {
      const q = zoekveld.value.trim().toLowerCase();
      const over = lessen.filter((l) => (!niveau.value || l.niveau === niveau.value) && (!soort.value || l.categorie === soort.value) && (!q || [l.titel, l.onderwerp, l.leerdoel, l.categorie].join(' ').toLowerCase().includes(q)));
      lijst.replaceChildren(...over.map(kaart));
      aantal.replaceChildren(...(over.length ? [tel(over.length, 'lesson')] : t('No lesson matches your search.', 'Geen les past bij je zoekvraag.')));
      const adres = new URLSearchParams(Object.entries({ q: zoekveld.value.trim(), niveau: niveau.value, soort: soort.value }).filter(([, w]) => w)).toString();
      history.replaceState(null, '', adres ? `#${adres}` : location.pathname);
    };
    zoekveld.addEventListener('input', toon);
    for (const v of [niveau, soort]) v.addEventListener('change', toon);
    inhoud.replaceChildren(
      maak('div', { class: 'werkkop' }, maak('div', {}, maak('h1', {}, 'Library'), maak('p', {}, t('Ready-made lessons from English Hub, for all schools.', 'Kant-en-klare lessen van English Hub, voor alle scholen.')))),
      ...(lessen.length ? [maak('section', { class: 'kaart velden-rij', 'aria-label': 'Search' }, veld('Search', 'Zoeken', zoekveld), veld('Level', 'Niveau', niveau), veld('Kind of lesson', 'Soort les', soort)), aantal, lijst]
        : [maak('section', { class: 'kaart leegvak' }, maak('p', {}, t('There are no lessons in the library yet. The other lessons are in the menu, under Lesmateriaal.', 'Er staan nog geen lessen in de bibliotheek. De andere lessen vind je in het menu, bij Lesmateriaal.')))]),
      School.taalknop(ik));
    if (lessen.length) toon();
  });
})();
