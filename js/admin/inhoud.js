'use strict';

// Beheer: "Gratis materiaal controleren".
// Is alles op de openbare website compleet? Je ziet wat er ontbreekt en welke bron je opnieuw moet bekijken.
// Voor de lessen in de docentenbibliotheek is er een eigen pagina: "Collectie controleren".

(() => {
  const { maak, icoon, knop, haal, pagina, adres, link, kop, kaart, stand, leeg, uitleg, tabel, gegevens, moment, tel, getal } = Beheer;

  pagina('inhoud', { titel: 'Gratis materiaal controleren', recht: ['redactie', 'publicatie', 'winkel'], school: false }, async (ctx) => {
    const { soort, ernst } = ctx.filter, o = await haal('inhoud', { soort, ernst }), t = o.telling;
    const alsCsv = () => { const a = maak('a', { href: `/api/beheer/inhoud/csv?${new URLSearchParams({ soort: soort ?? '', ernst: ernst ?? '' })}`, download: true }); document.body.append(a); a.click(); a.remove(); };
    const opnieuw = knop([icoon('wissel'), 'Controleer opnieuw'], 'knop lijn', async () => { opnieuw.disabled = true; opnieuw.textContent = 'Bezig met controleren…'; await haal('inhoud', { opnieuw: '1' }); await ctx.ververs(); });
    return [
      kop('Gratis materiaal controleren', { onder: `Gecontroleerd op ${moment(Date.parse(o.op))}. Deze pagina verandert niets.`, acties: opnieuw }),
      kaart('Is alles compleet?', [
        maak('p', {}, t.onvolledig ? stand(`${tel(t.onvolledig, 'les', 'lessen')} onvolledig`, 'fout') : stand('Alles is klaar', 'goed')),
        gegevens([['Klaar', `${getal(t.klaar)} van ${getal(t.materiaal)}`], ['Onvolledig', getal(t.onvolledig)], ['Nog een keer bekijken', getal(t.letop)], ['Nagekeken vragen', getal(t.vragen)], ['Nagekeken bestanden en pagina’s', getal(t.bestanden)]]),
        uitleg('Klaar betekent: alle bestanden en antwoorden zijn er. Of een les goed is voor je klas, bepaal jij.'),
      ]),
      kaart('Waar letten we op?', tabel('Controles', ['Controle', 'Gevonden', 'Uitleg'], Object.entries(o.soorten).map(([k, s]) => [s.aantal ? link(s.naam, 'inhoud', null, { soort: k }) : s.naam, s.aantal ? stand(getal(s.aantal), ['bron', 'concept', 'vakdocent'].includes(k) ? 'let' : 'fout') : stand('Niets', 'goed'), s.uitleg]))),
      kaart(soort ? o.soorten[soort]?.naam ?? 'Gevonden punten' : 'Gevonden punten', [
        maak('div', { class: 'knoppen' }, soort && maak('a', { class: 'knop lijn', href: adres('inhoud', null, { soort: '' }) }, 'Toon alles'), o.totaal > 0 && knop([icoon('download'), 'Download deze lijst (csv voor Excel)'], 'knop lijn', alsCsv)),
        o.punten.length ? tabel('Gevonden punten', ['Materiaal', 'Oordeel', 'Wat is er?'], o.punten.map((p) => [p.adres ? maak('a', { href: p.adres, target: '_blank', rel: 'noopener' }, maak('span', { lang: 'en' }, p.titel)) : p.titel, p.ernst === 'fout' ? stand('Onvolledig', 'fout') : stand('Let\u00a0op', 'let'), maak('div', {}, maak('p', {}, p.wat), p.bestand && uitleg(p.bestand))])) : leeg('Er is niets gevonden.'),
        o.totaal > o.punten.length && uitleg(`Je ziet de eerste ${o.punten.length} van ${o.totaal}. Download de lijst voor alles.`),
      ]),
      kaart('En de docentenbibliotheek?', maak('p', {}, 'De lessen in de bibliotheek controleer je op ', link('Collectie controleren', 'collectie'), '. Daar zie je ook concepten, rechten en prijzen.')),
    ];
  });
})();
