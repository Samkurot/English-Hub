'use strict';

// Beheer van de docentenbibliotheek: Gratis werkbladen, en de Grammaticagenerator.
//
// Een gratis werkblad gaat nooit vanzelf open. Eerst kijkt de server elke pdf na. Dan zie je hier wat er kan.
// Daarna kies je een collectie, bekijk je wat er verandert, en bevestig je het. Alles is terug te zetten.

(() => {
  const { maak, icoon, knop, haal, stuur, pagina, adres, link, kop, kaart, gegevens, stand, leeg, uitleg, letOp, opsomming, tabel, veld, invoer, getalveld, kies, vinkje, formulier, doe, doeVeel, meld, lijst, moment, dag, tel, getal } = Beheer;
  const RECHT = ['winkel'], KLEUR = { gratis: 'goed', klaar: 'bezig', nakijken: 'let', keuze: 'rustig', toets: 'let', gemengd: 'fout', verborgen: 'fout', geen: 'let' };
  const web = (tekst, naar) => maak('a', { class: 'knop lijn', href: naar, target: '_blank', rel: 'noopener' }, tekst);

  // ==================== GRATIS WERKBLADEN ====================

  // Stap 1: de computer kijkt elke leerling-pdf na op antwoorden en op alles wat je niet ziet
  function nakijken(o, ctx) {
    const regel = maak('p', { role: 'status' }), start = knop('Kijk de werkbladen na', 'knop', async () => { await stuur('POST', 'winkel/werkbladen/nakijken', {}); volg(); });
    const zeg = (s) => { regel.textContent = s.bezig ? `Bezig: ${s.klaar} van ${s.totaal} pdf’s. Je kunt intussen gewoon verder.` : s.open ? `${tel(s.open, 'pdf is', 'pdf’s zijn')} nog niet nagekeken. Dit duurt een paar minuten.` : 'Alle leerling-pdf’s zijn nagekeken.'; };
    async function volg() { start.disabled = true; while (regel.isConnected) { const s = await haal('winkel/werkbladen/stand').catch(() => null); if (!s) break; zeg(s); if (!s.bezig) { meld('Het nakijken is klaar.'); await ctx.ververs(); return; } await new Promise((r) => setTimeout(r, 1500)); } start.disabled = false; }
    zeg(o.stand);
    if (o.stand.bezig) setTimeout(volg, 300);
    return kaart('Stap 1. Laat de werkbladen nakijken', [maak('p', {}, 'De computer zoekt naar antwoorden en docentpagina’s. Hij kijkt ook naar wat je niet ziet: lagen, opmerkingen, bijlagen, eigenschappen van het bestand en tekst achter plaatjes.'), uitleg('Dit vervangt je eigen controle niet. Bekijk ook zelf een paar werkbladen.'), regel, (o.stand.open > 0 || o.stand.bezig) && maak('div', { class: 'knoppen' }, start)]);
  }

  // Stap 2: wat kan er gratis, en wat niet?
  function uitkomst(o) {
    const t = o.totaal, naar = (filter) => adres('gratis-werkbladen', null, filter), rest = [...o.dicht, 'keuze'].filter((u) => t[u]);
    return kaart('Stap 2. Bekijk de uitkomst', [
      tabel('Werkbladen per collectie', ['Collectie', 'Lessen', 'Met leerling-pdf', 'Nu gratis', 'Kan gratis', 'Nog nakijken', 'Blijft dicht', 'Rechten nog bevestigen'], o.groepen.map((g) => [link(g.naam, 'gratis-werkbladen', null, { groep: g.sleutel }), getal(g.lessen), getal(g.pdf), getal(g.gratis), getal(g.klaar), getal(g.nakijken), getal(o.dicht.reduce((n, u) => n + g[u], 0) + g.keuze), getal(g.onzeker)])),
      maak('h3', {}, 'Wat blijft er dicht?'),
      rest.length ? maak('ul', { class: 'opsomming' }, rest.map((u) => maak('li', {}, maak('a', { href: naar({ uitkomst: u }) }, `${o.uitkomsten[u]}: ${tel(t[u], 'les', 'lessen')}`)))) : maak('p', {}, t.nakijken ? 'Dat zie je als alles is nagekeken.' : 'Niets. Elke les heeft een goede leerling-pdf.'),
      t.onzeker > 0 && [maak('h3', {}, 'Mag je dit materiaal verspreiden?'), maak('p', {}, `Bij ${tel(t.onzeker, 'les', 'lessen')} heb je dat nog niet bevestigd. ${o.proef ? 'Hier in de testomgeving kun je toch alles proberen. Op een echte website blijft zo’n werkblad dicht.' : 'Zo’n werkblad blijft dicht.'} `, link('Bevestig de rechten', 'collectie'), '.')],
    ]);
  }

  // Stap 3: een collectie kiezen en gratis maken
  function gratisMaken(o) {
    const keuzes = [['alles', `Alles (${tel(o.totaal.klaar, 'werkblad kan', 'werkbladen kunnen')} nog gratis)`], ...o.groepen.map((g) => [g.sleutel, `${g.naam} (${g.klaar} kan nog, ${g.gratis} is gratis)`])], vak = kies('groep', keuzes, 'alles');
    return kaart('Stap 3. Maak de werkbladen gratis', [maak('p', {}, 'Je ziet eerst om welke lessen het gaat en wat er verandert. Daarna bevestig je het.'), uitleg('Alleen de leerling-pdf gaat open. De antwoorden, de PowerPoint en het Word-bestand blijven betaald. Wil je bij één les iets anders? Kies dat bij de les zelf, op het tabblad “Bestanden”. Die les slaan we hier dan over.'),
      maak('div', { class: 'formulier' }, veld('Welke lessen?', vak)), maak('div', { class: 'knoppen' }, knop('Maak gratis', 'knop', () => doe('werkbladen-gratis', { groep: vak.value })), knop('Maak weer betaald', 'knop lijn', () => doe('werkbladen-betaald', { groep: vak.value })))]);
  }

  const alsCsv = () => { const q = new URLSearchParams(location.hash.split('?')[1] ?? ''), f = new URLSearchParams([...q].filter(([k]) => ['groep', 'niveau', 'uitkomst', 'rechten', 'zoek'].includes(k))), a = maak('a', { href: `/api/beheer/winkel/werkbladen/csv?${f}`, download: true }); document.body.append(a); a.click(); a.remove(); };
  const actieVan = (l) => (l.uitkomst[0] === 'gratis' ? knop('Maak betaald', 'link', () => doe('bestand-toegang', { les: l.id, toegang: 'los' }), { 'aria-label': `Maak het werkblad van ${l.titel} betaald` }) : ['klaar', 'nakijken'].includes(l.uitkomst[0]) ? knop('Maak gratis', 'link', () => doe('bestand-toegang', { les: l.id, toegang: 'gratis' }), { 'aria-label': `Maak het werkblad van ${l.titel} gratis` }) : link('Bekijk de bestanden', 'lespakket', [l.id, 'bestanden'], {}, { 'aria-label': `Bekijk de bestanden van ${l.titel}` }));

  pagina('gratis-werkbladen', { titel: 'Gratis werkbladen', recht: RECHT, school: false }, async (ctx) => {
    const o = await haal('winkel/werkbladen'), veel = (toegang, titel) => (ids, rijen) => doeVeel('bestand-toegang', titel, rijen.map((r) => ({ naam: r.titel, gegevens: { les: r.id, toegang } })));
    return [
      kop('Gratis werkbladen', { onder: 'De leerling-pdf mag iedereen openen. De rest van de les blijft betaald.', acties: web('Bekijk de lijst op de website', '/lesmateriaal') }),
      !o.bibliotheek && kaart(null, letOp('Bezoekers zien nu nog de vorige website. ', link('Bekijk de schakelaar', 'openbare-weergave'))),
      nakijken(o, ctx), uitkomst(o), gratisMaken(o),
      kaart('Alle lessen en pakketten', maak('div', { class: 'knoppen' }, knop([icoon('download'), 'Download deze lijst (csv voor Excel)'], 'knop lijn', alsCsv))),
      lijst(ctx, { pad: 'winkel/werkbladen/lijst', titel: 'Werkbladen', school: false, zoek: 'Zoek op titel',
        filters: [
          { naam: 'groep', label: 'Collectie', keuzes: [['', 'Alles'], ...o.groepen.map((g) => [g.sleutel, g.naam])] },
          { naam: 'uitkomst', label: 'Uitkomst', keuzes: [['', 'Alles'], ...Object.entries(o.uitkomsten), ['dicht', 'Alles wat dicht blijft']] },
          { naam: 'rechten', label: 'Rechten', keuzes: [['', 'Alles'], ['nee', 'Nog bevestigen'], ['ja', 'Bevestigd']] },
          { naam: 'niveau', label: 'Niveau', keuzes: [['', 'Alle niveaus'], ...['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((n) => [n, n])] },
        ],
        bulk: [{ naam: 'Maak gratis', doe: veel('gratis', 'Werkbladen gratis maken') }, { naam: 'Maak betaald', doe: veel('los', 'Werkbladen betaald maken') }],
        kolommen: [
          { naam: 'Les', sorteer: 'titel', cel: (l) => maak('div', {}, link(maak('span', { lang: 'en' }, l.titel), 'lespakket', [l.id, 'bestanden']), !l.online && maak('p', {}, 'Staat nog niet online')) },
          { naam: 'Collectie', cel: (l) => l.groep }, { naam: 'Niveau', sorteer: 'niveau', cel: (l) => l.niveau },
          { naam: 'Werkblad', cel: (l) => maak('div', {}, stand(l.uitkomst[1], KLEUR[l.uitkomst[0]]), !['gratis', 'klaar', 'nakijken'].includes(l.uitkomst[0]) && maak('p', {}, l.tekst), l.bestand && maak('p', {}, maak('a', { href: `/api/beheer/bestanden/${l.bestand.id}/download`, 'aria-label': `Open het werkblad van ${l.titel}` }, 'Open de pdf'))) },
          { naam: 'Blijft betaald', cel: (l) => (l.allesGratis ? 'Niets, de hele les is gratis' : l.rest.join(', ') || 'Niets') },
          { naam: 'Actie', cel: actieVan },
        ],
        leeg: 'Er zijn geen lessen bij deze keuze.' }),
      kaart('Geschiedenis', o.historie.length ? tabel('Geschiedenis van de gratis werkbladen', ['Wanneer', 'Wat', 'Waar', 'Bestanden', 'Door', 'Actie'], o.historie.map((h) => [moment(h.op), h.wat, h.waar, getal(h.aantal), h.wie ?? '–', h.terug ? knop('Zet terug', 'link', () => doe('werkbladen-herstellen', { nr: h.nr }), { 'aria-label': `Zet terug: ${h.wat}, ${h.waar}` }) : '–'])) : leeg('Je hebt nog niets veranderd.')),
    ].filter(Boolean);
  });

  // ==================== DE GRAMMATICAGENERATOR ====================

  pagina('oefenbladen', { titel: 'Grammaticagenerator', recht: RECHT, school: false }, async (ctx) => {
    const g = await haal('winkel/generator');
    if (g.ontbreekt) return [kop('Grammaticagenerator'), kaart('De generator staat niet op deze server', [maak('p', {}, 'De map server/winkel/generator ontbreekt. Die map staat met opzet niet op GitHub, omdat de generator een betaald onderdeel is.'), maak('p', {}, 'Heb je de map op je eigen computer? Zet hem op deze plek terug en start de server opnieuw. De rest van de bibliotheek werkt gewoon.')])];
    const u = g.gebruik, k = g.kostentest, cijfer = (naam, waarde, tekst) => maak('div', { class: 'cijfer' }, maak('h3', {}, naam), maak('b', {}, getal(waarde)), maak('p', {}, tekst));
    const aan = vinkje('aan', 'De generator staat aan', g.aan), maximum = getalveld('maximum', g.maximum ?? '', { min: 1, max: 10000 }), nummer = invoer('nummer', '', { maxlength: 14, placeholder: 'EH-1A2B-3C4D', spellcheck: 'false', required: true }), gevonden = maak('p', { role: 'status' });
    return [
      kop('Grammaticagenerator', { onder: 'Alleen docenten met een abonnement kunnen oefenbladen maken.', acties: web('Bekijk de pagina op de website', '/grammaticagenerator') }),
      maak('section', { class: 'cijfers', 'aria-label': 'Gebruik' },
        cijfer('Gemaakt', u.maand, `In de laatste 30 dagen. Waarvan ${getal(u.week)} in de laatste week.`), cijfer('Docenten', u.gebruikers, 'Die in de laatste 30 dagen iets maakten.'), cijfer('Vragen vervangen', u.vervangen, 'In de laatste 30 dagen. Dit telt niet mee voor het maximum.'), cijfer('Bewaard', u.bladen, 'Oefenbladen die nu op de server staan.')),
      kaart('Aan of uit, en hoeveel per maand', [formulier([aan, veld('Hoeveel oefenbladen mag een abonnee per betaalde maand maken?', maximum, 'Laat dit leeg voor geen maximum. Een B-versie telt ook als een oefenblad. Mislukt het maken, dan telt het niet.')], 'Bekijk wat er verandert', async (w) => { await doe('generator-instellen', { aan: w.aan === 'ja', maximum: w.maximum ?? '' }); }), maak('p', {}, 'Dit leest een bezoeker nu, voordat hij betaalt: ', maak('b', {}, g.regel))]),
      kaart('Kostentest en goedkeuring', [maak('p', {}, 'De generator werkt met eigen zinnen op je eigen server. Hij gebruikt geen betaalde AI-dienst. Een oefenblad kost dus niets extra.'),
        k ? gegevens([['Laatste test', moment(k.op)], ['Gemaakt', tel(k.bladen, 'oefenblad', 'oefenbladen')], ['Tijd op de server', `${getal(k.ms)} milliseconden samen`], ['Kosten van een dienst van buiten', 'Geen']]) : uitleg('Er is nog geen kostentest gedaan.'),
        maak('p', {}, g.goed ? stand(`Goedgekeurd op ${dag(g.goed)}`, 'goed') : stand('Nog niet goedgekeurd', 'let'), ' ', g.goed ? '' : 'Dit moet vóór de echte verkoop. Doe eerst de kostentest.'),
        maak('div', { class: 'knoppen' }, knop('Doe de kostentest', 'knop lijn', async () => { await stuur('POST', 'winkel/generator/kostentest', {}); meld('De kostentest is klaar.'); await ctx.ververs(); }), k && knop(g.goed ? 'Haal de goedkeuring weg' : 'Keur deze grens goed', 'knop lijn', () => doe('winkel-keuren', { wat: 'generator', aan: !g.goed })))]),
      kaart('Gebruik per abonnement', [uitleg('Je ziet alleen het bestelnummer en het aantal. Wat een docent maakt, blijft van die docent.'), g.perAbonnement.length ? tabel('Gebruik per abonnement', ['Bestelling', 'Gemaakt in 30 dagen', 'Laatste keer'], g.perAbonnement.map((r) => [link(r.nummer, 'bestelling', r.bestelling), getal(r.aantal), moment(r.laatst)])) : leeg('In de laatste 30 dagen is er niets gemaakt.')]),
      kaart('Zoek een licentienummer op', [uitleg('Onderaan elk antwoordblad uit de generator staat een nummer. Vind je een antwoordblad openbaar op internet? Dan zie je hier bij welke bestelling het hoort.'), formulier([veld('Licentienummer', nummer)], 'Zoek op', async (w) => { const { bestelling } = await stuur('POST', 'winkel/generator/licentie', { nummer: w.nummer }); gevonden.replaceChildren(bestelling ? 'Dit hoort bij bestelling ' : 'Dit nummer hoort bij geen enkel abonnement.', ...(bestelling ? [link(bestelling.nummer, 'bestelling', bestelling.id), '.'] : [])); }), gevonden]),
    ].filter(Boolean);
  });
})();
