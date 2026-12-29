'use strict';

// Beheer van Ten Past News, de wekelijkse nieuwsles.
// Je ziet welke editie eraan komt, wat er is nagekeken en waarom iets niet doorgaat. Je kunt vooruitkijken, een andere
// les kiezen, teksten aanpassen, pauzeren, een fout verbeteren en een editie intrekken.
// De server doet het echte werk (server/nieuws). Hier staan alleen de schermen.

(() => {
  const { maak, knop, haal, stuur, pagina, adres, link, kop, kaart, stand, leeg, uitleg, letOp, opsomming, tabel, gegevens, veld, invoer, gebied, kies, rij, formVenster, venster, doe, meld, dag, moment, tel } = Beheer;
  const KLEUR = { concept: 'rustig', gecontroleerd: 'bezig', ingepland: 'goed', gepubliceerd: 'goed', tegengehouden: 'fout', ingetrokken: 'rustig' }, NIVEAUS = ['A1', 'A2', 'B1', 'B2'];
  const NIVEAU = { getest: ['Lokaal getest', 'rustig'], klaar: ['Klaar om te activeren', 'let'], pauze: ['Op pauze', 'let'], actief: ['Actief', 'goed'], stil: ['Meldt zich niet', 'fout'] };
  const DAGEN = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'], en = (t) => maak('span', { lang: 'en' }, t);
  const label = (d) => stand(d.naam, KLEUR[d.status]);

  function planVenster(plan) {
    formVenster('Dag en tijd aanpassen', [veld('Op welke dag verschijnt de les?', kies('publiceerdag', DAGEN.map((d, i) => [String(i + 1), d]), String(plan.publiceerdag))), rij(veld('Hoe laat verschijnt de les?', invoer('publiceertijd', plan.publiceertijd, { type: 'time', required: true })), veld('Laatste controle, op dezelfde dag', invoer('controletijd', plan.controletijd, { type: 'time', required: true }))), veld('Het concept maken, een dag eerder', invoer('concepttijd', plan.concepttijd, { type: 'time', required: true })), veld('Tijdzone', invoer('tijdzone', plan.tijdzone, { required: true, maxlength: 60 }))], 'Bekijk de gevolgen', async (g) => { await doe('nieuws-plan', g); });
  }
  // Een lesbestand (.json) van deze computer. De server kijkt het na en zet het klaar. Er gaat niets online.
  function inleesVenster(ctx) {
    formVenster('Een les in de wachtrij zetten', [veld('Lesbestand', invoer('bestand', '', { type: 'file', accept: '.json,application/json', required: true }), 'Een bestand dat eindigt op .json, gemaakt voor Ten Past News.')], 'Zet in de wachtrij', async (g) => {
      let les; try { les = JSON.parse(await g.bestand.text()); } catch { throw new School.ServerFout(400, { nl: 'Dit bestand is niet te lezen. Kies een lesbestand van Ten Past News.' }); }
      await stuur('POST', 'nieuws-wachtrij', { naam: g.bestand.name.replace(/\.json$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), les }); meld('De les staat in de wachtrij.'); await ctx.ververs();
    });
  }

  pagina('nieuws', { titel: 'Ten Past News', recht: ['website'], school: false }, async (ctx) => (ctx.id ? toonEditie(ctx) : toonOverzicht(ctx)));

  async function toonOverzicht(ctx) {
    const o = await haal('nieuws'), s = o.stand, i = s.instel, zet = (w) => () => doe('nieuws-stand', { stand: w });
    const LES = { goed: ['Komt door de controles', 'goed'], mens: ['Eerst zelf lezen', 'let'], fout: ['Kan nu niet', 'fout'] };
    return [
      kop('Ten Past News', { onder: 'Eén nieuwsles per week, op vier niveaus. De server kiest, controleert en publiceert.', acties: [!i.aan && knop('Zet aan', 'knop', zet('aan')), i.aan && !i.pauze && knop('Pauzeer', 'knop lijn', zet('pauze')), i.aan && i.pauze && knop('Ga verder', 'knop', zet('verder')), i.aan && knop('Zet uit', 'knop lijn', zet('uit'))] }),
      kaart('Hoe staat het ervoor?', [maak('p', {}, stand(...NIVEAU[s.niveau]), ' ', s.tekst.replace(/^(Lokaal getest|Klaar om te activeren|Op pauze|Actief)\. /, '')),
        gegevens([['Eerstvolgende editie', `Week ${s.volgende.week} van ${s.volgende.jaar}, op ${s.volgende.tekst} (Nederlandse tijd)`], ['Deze week', s.bezig.status ? link(o.edities.find((e) => e.id === s.bezig.id)?.naam ?? s.bezig.status, 'nieuws', s.bezig.id) : 'Nog niets gemaakt'], ['Laatste keer gekeken', i.laatsteTik ? moment(i.laatsteTik) : 'Nog nooit'], ['Laatste gebeurtenis', s.laatste ? `${moment(s.laatste.op)}: ${s.laatste.wat}` : 'Nog niets'], ['Wie maakt de les?', i.maker === 'claude' ? 'Claude' : 'De wachtrij: lessen die al geschreven zijn'], ['Dag en tijd', `Concept om ${i.plan.concepttijd}, controle om ${i.plan.controletijd}, online op ${DAGEN[i.plan.publiceerdag - 1]} om ${i.plan.publiceertijd}`]]),
        maak('div', { class: 'knoppen' }, knop('Dag en tijd aanpassen', 'knop lijn', () => planVenster(i.plan)))]),
      kaart('Edities', o.edities.length ? tabel('Edities', ['Week', 'Les', 'Stand', 'Uitleg'], o.edities.map((e) => [link(e.id, 'nieuws', e.id), e.titel ? en(e.titel) : '–', label(e), e.reden || (e.versie > 1 ? `Versie ${e.versie}` : '–')])) : leeg('Er is nog geen editie gemaakt.')),
      kaart('De wachtrij', [uitleg('Deze lessen liggen klaar. De server kiest vanzelf de beste die nog actueel is en door de controles komt. Nieuws wordt snel oud: een les met een aanleiding van meer dan acht dagen geleden gebruiken we niet meer.'),
        o.wachtrij.length ? tabel('Wachtrij', ['Les', 'Thema', 'Voor de volgende editie', 'Uitleg'], o.wachtrij.map((l) => [en(l.titel), l.thema ?? '–', l.gebruikt ? stand('Al gebruikt', 'rustig') : stand(...LES[l.stand]), l.uitleg || '–'])) : leeg('De wachtrij is leeg. Dan verschijnt er deze week niets.'),
        maak('div', { class: 'knoppen' }, knop('Zet een les in de wachtrij', 'knop lijn', () => inleesVenster(ctx))), uitleg(`De bestanden staan op de server in: ${o.map}`)]),
      kaart('Wat is er gebeurd?', o.verslag.length ? tabel('Verslag', ['Wanneer', 'Editie', 'Wat', 'Door'], o.verslag.map((v) => [moment(v.op), v.id ?? '–', v.wat, v.door])) : leeg('Nog niets.')),
    ].filter(Boolean);
  }

  // Alles wat je met de hand mag veranderen. Tussen twee stukjes tekst staat een lege regel.
  const tekstvelden = (e) => [veld('Titel (neutraal, geen vraag)', invoer('titel', e.titel, { required: true, maxlength: 140, lang: 'en' })), rij(veld('Kernvraag in het Engels', invoer('kernvraagEn', e.kernvraag.en, { required: true, maxlength: 200, lang: 'en' })), veld('Kernvraag in het Nederlands', invoer('kernvraagNl', e.kernvraag.nl, { required: true, maxlength: 200 }))), rij(veld(`Kop A${e.koppen.goed === 'a' ? ' (past bij het bewijs)' : ' (gaat te ver)'}`, invoer('kopA', e.koppen.a, { required: true, maxlength: 140, lang: 'en' })), veld(`Kop B${e.koppen.goed === 'b' ? ' (past bij het bewijs)' : ' (gaat te ver)'}`, invoer('kopB', e.koppen.b, { required: true, maxlength: 140, lang: 'en' }))),
    ...NIVEAUS.map((n) => veld(`Tekst ${n}`, gebied(`tekst${n}`, e.niveaus[n].alineas.join('\n\n'), { rows: 8, maxlength: 2500, required: true, lang: 'en' }), 'Laat een lege regel tussen twee stukjes.'))];

  async function toonEditie(ctx) {
    const d = await haal(`nieuws/${ctx.id}`), e = d.editie, open = !['gepubliceerd', 'ingetrokken'].includes(d.status), mens = d.controles?.punten.some((p) => p.stand === 'mens');
    const STAND = { goed: ['Goed', 'goed'], fout: ['Klopt niet', 'fout'], mens: ['Eerst zelf lezen', 'let'], 'let op': ['Let op', 'let'] }, volgorde = ['fout', 'mens', 'let op', 'goed'];
    const pasAan = () => formVenster('De les aanpassen', tekstvelden(e), 'Bewaar en controleer opnieuw', async (g) => { const uit = await stuur('PUT', `nieuws/${d.id}`, g); meld(uit.reden ? 'Bewaard. Er klopt nog iets niet: kijk bij de controles.' : 'Bewaard, en de controles zijn goed.'); await ctx.ververs(); }, { breed: true, uitleg: 'De vragen en antwoorden blijven hetzelfde. De controle kijkt of ze nog bij je tekst passen.' });
    const verbeter = () => formVenster('Een fout verbeteren', [veld('Wat is er verbeterd?', gebied('uitleg', '', { rows: 2, required: true, maxlength: 300 }), 'Deze zin staat straks boven de les. Schrijf hem voor collega’s.'), ...tekstvelden(e)], 'Bekijk de gevolgen', async ({ uitleg: zin, ...tekst }) => { await doe('nieuws-correctie', { id: d.id, uitleg: zin, tekst }); }, { breed: true });
    return [
      kop(e ? en(e.titel) : `Editie ${d.id}`, { terug: ['Ten Past News', adres('nieuws')], onder: `${d.id} · verschijnt op ${dag(d.dag)}`, acties: [e && open && maak('a', { class: 'knop', href: `ten-past-news.html?concept=${d.id}`, target: '_blank', rel: 'noopener' }, 'Bekijk de voorvertoning'), d.status === 'gepubliceerd' && maak('a', { class: 'knop', href: `ten-past-news.html?editie=${d.id}`, target: '_blank', rel: 'noopener' }, 'Bekijk op de website'), e && open && knop('Pas de tekst aan', 'knop lijn', pasAan), open && knop('Probeer opnieuw', 'knop lijn', () => doe('nieuws-opnieuw', { id: d.id })), d.status === 'gepubliceerd' && knop('Verbeter een fout', 'knop lijn', verbeter), d.status !== 'ingetrokken' && knop(open ? 'Sla deze week over' : 'Trek in', 'knop lijn', () => doe('nieuws-intrekken', { id: d.id }))] }),
      kaart('Stand', [maak('p', {}, label(d), d.reden ? ` ${d.reden}` : ''), d.handmatig && uitleg('Je hebt deze les zelf aangepast. De server overschrijft hem niet.'), mens && open && [letOp('Dit onderwerp kan gevoelig zijn. Lees de vier teksten en de bronnen. Daarna beslis jij.'), maak('div', { class: 'knoppen' }, knop('Keur goed', 'knop', () => doe('nieuws-goedkeuren', { id: d.id })))]]),
      d.controles && kaart('Controles', [tabel('Controles', ['Onderdeel', 'Niveau', 'Uitslag', 'Uitleg'], [...d.controles.punten].sort((a, b) => volgorde.indexOf(a.stand) - volgorde.indexOf(b.stand)).map((p) => [p.onderdeel, p.niveau ?? 'Alle', stand(...STAND[p.stand]), p.tekst])), uitleg(`Nagekeken op ${moment(d.controles.op)}, met vaste regels. Of een zin prettig leest en of het nieuws leuk is voor je klas, kan een programma niet zien.`)]),
      e?.bronnen?.length > 0 && kaart('Bronnen', tabel('Bronnen', ['Titel', 'Uitgever', 'Datum', 'Bereikbaar'], e.bronnen.map((b) => { const x = d.controles?.bronnen?.find((y) => y.id === b.id); return [/^https:\/\//.test(b.adres) ? maak('a', { href: b.adres, target: '_blank', rel: 'noopener noreferrer' }, b.titel) : b.titel, b.uitgever, dag(b.datum), x ? stand(x.stand === 'goed' ? 'Ja' : x.stand === 'weg' ? 'Bestaat niet meer' : 'Gaf geen antwoord', x.stand === 'goed' ? 'goed' : 'fout') : 'Nog niet gekeken']; }))),
      open && d.kandidaten.length > 0 && kaart('Andere lessen voor deze week', tabel('Kandidaten', ['Les', 'Thema', 'Uitslag', 'Actie'], d.kandidaten.map((k) => [en(k.titel), k.thema ?? '–', k.goed ? stand('Komt door de controles', 'goed') : maak('div', {}, stand(k.mens ? 'Eerst zelf lezen' : 'Kan nu niet', k.mens ? 'let' : 'fout'), maak('p', {}, k.reden)), k.sleutel === d.kandidaat ? 'Gekozen' : knop('Kies deze', 'link', () => doe('nieuws-kiezen', { id: d.id, kandidaat: k.sleutel }), { 'aria-label': `Kies ${k.titel}` })]))),
      d.versies.length > 0 && kaart('Eerdere versies', tabel('Versies', ['Versie', 'Vervangen op', 'Titel', 'Actie'], [...d.versies].reverse().map((v) => [`Versie ${v.versie}`, moment(v.op), en(v.titel), d.status !== 'ingetrokken' ? knop('Zet terug', 'link', () => doe('nieuws-terugzetten', { id: d.id, versie: v.op }), { 'aria-label': `Zet versie ${v.versie} terug` }) : '–']))),
      kaart('Geschiedenis', d.geschiedenis.length ? tabel('Geschiedenis', ['Wanneer', 'Wat', 'Door'], d.geschiedenis.map((g) => [moment(g.op), g.wat, g.door])) : leeg('Nog niets.')),
    ].flat(Infinity).filter(Boolean);
  }
})();
