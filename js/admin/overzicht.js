'use strict';

// Beheer: het overzicht met de getallen en de actielijst, en de pagina met zoekresultaten.

(() => {
  const { maak, icoon, knop, haal, stuur, pagina, adres, adresVan, link, kop, kaart, stand, leeg, uitleg, datumveld, veld, formVenster, meld, dag, moment, plusDagen } = Beheer;

  // Nul, onbekend en niet gekoppeld zijn drie verschillende dingen. Ze krijgen dus ook een ander woord.
  const waarde = (tegel) => (tegel.stand === 'bekend' ? maak('b', {}, tegel.aantal) : maak('b', { class: 'woord' }, tegel.stand === 'onbekend' ? 'Onbekend' : 'Niet gekoppeld'));

  pagina('overzicht', { titel: 'Overzicht en actielijst' }, async (ctx) => {
    const toon = ctx.filter.toon ?? 'open';
    const { tegels, lijst, nu } = await haal('overzicht', { school: ctx.filter.school, toon });

    const actie = (a) => maak('li', {},
      maak('div', {},
        maak('p', { class: 'kopregel' }, a.telaat ? stand(`${a.soort}: te laat`, 'let') : stand(a.soort, 'bezig'), a.school ?? 'Alle scholen'),
        maak('h3', {}, a.reden),
        maak('p', {}, maak('b', {}, 'Doe dit: '), a.actie, '. ', a.datum ? `Uiterlijk ${dag(a.datum)}.` : 'Er is geen uiterste datum.'),
        a.stand === 'later' && uitleg(`Uitgesteld tot ${dag(a.tot)}.`),
        a.stand === 'klaar' && uitleg(`Afgehandeld${a.door ? ` door ${a.door}` : ''}.`)),
      maak('div', { class: 'knoppen' },
        maak('a', { class: 'knop', href: adresVan(a.naar) }, 'Openen', maak('span', { class: 'verborgen' }, `: ${a.reden}`)),
        a.stand === 'open'
          ? [knop('Klaar', 'link', async () => { await stuur('POST', 'overzicht/actie', { sleutel: a.sleutel, keuze: 'klaar' }); meld('Deze actie staat nu bij “Afgehandeld”.'); await ctx.ververs(); }, { 'aria-label': `Klaar: ${a.reden}` }),
            knop('Later', 'link', () => { formVenster('Deze actie uitstellen', [maak('p', {}, a.reden), veld('Laat hem weer zien op', datumveld('tot', plusDagen(Beheer.info.vandaag, 7), { min: plusDagen(Beheer.info.vandaag, 1), required: true }))], 'Stel uit', async ({ tot }) => { await stuur('POST', 'overzicht/actie', { sleutel: a.sleutel, keuze: 'later', tot }); meld(`Uitgesteld tot ${dag(tot)}.`); ctx.ververs(); }); }, { 'aria-label': `Later: ${a.reden}` })]
          : knop('Zet terug op de lijst', 'link', async () => { await stuur('POST', 'overzicht/actie', { sleutel: a.sleutel, keuze: 'open' }); await ctx.ververs(); })));

    const LEEG = { open: 'Er is nu niets te doen. Goed bezig.', later: 'Er is niets uitgesteld.', klaar: 'Er is nog niets afgehandeld.' };
    return [
      kop('Overzicht', { onder: `Bijgewerkt op ${moment(nu)}.`, acties: knop([icoon('wissel'), 'Ververs'], 'knop lijn', ctx.ververs) }),
      tegels.length > 0 && maak('section', { 'aria-labelledby': 'aandacht' }, maak('h2', { id: 'aandacht', class: 'verborgen' }, 'Dit heeft je aandacht nodig'),
        maak('div', { class: 'signalen' }, tegels.map((t) => maak('a', { class: `signaal${t.aantal ? ' werk-aan' : ''}`, href: adresVan(t.naar), title: t.uitleg || null }, waarde(t), maak('span', {}, t.naam))))),
      kaart('Actielijst', [
        maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Welke acties wil je zien?' }, [['open', 'Te doen'], ['later', 'Uitgesteld'], ['klaar', 'Afgehandeld']].map(([w, naam]) => maak('a', { href: adres('overzicht', null, { toon: w === 'open' ? '' : w }), 'aria-current': w === toon && 'true' }, `${naam} (${lijst.aantallen[w]})`))),
        lijst.acties.length ? maak('ul', { class: 'actielijst' }, lijst.acties.map(actie)) : leeg(LEEG[toon]),
      ]),
    ];
  });

  pagina('zoeken', { titel: 'Zoeken' }, async (ctx) => {
    const woord = ctx.filter.zoek ?? '';
    const { groepen } = await haal('zoeken', { zoek: woord });
    return [kop(`Zoeken naar “${woord}”`),
      groepen.length ? groepen.map((g) => kaart(g.naam, maak('ul', { class: 'klaslijst' }, g.resultaten.map((r) => maak('li', {}, maak('a', { href: adres(r.naar.pagina, r.naar.id, { school: '', vestiging: '', schooljaar: '', zoek: '', ...r.naar.filter }) }, maak('b', {}, r.titel), maak('span', {}, r.extra), icoon('pijl')))))))
        : maak('div', { class: 'kaart' }, leeg('Er is niets gevonden waar jij bij mag.'), uitleg('Zoek op een school, een vestiging, een nummer (zoals C-2026-0001), een gebruikers-ID of de titel van een les.'))];
  });
})();
