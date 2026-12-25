'use strict';

// Beheer: de generators, het verbruik van AI en de limieten per school.
// Een instelling geldt pas als je hem publiceert. Een voorbeeld gebruikt altijd verzonnen gegevens en telt niet mee.

(() => {
  const { maak, knop, haal, stuur, mag, pagina, adres, ga, link, kop, kaart, stand, leeg, uitleg, letOp, opsomming, tabel, veld, gebied, datumveld, getalveld, kies, vinken, rij, formulier, formVenster, venster, doe, meld, lijst, lijsten, geld, getal, moment, dag, tel, ServerFout } = Beheer;
  const RECHT = ['generators'];
  const VERSIE = { concept: ['Concept', 'let'], gepubliceerd: ['Geldt nu', 'goed'], oud: ['Eerdere versie', 'rustig'] };
  const PERIODE = { maand: 'per maand', schooljaar: 'per schooljaar' };
  const kosten = (r) => (r.kosten === null || r.kosten === undefined ? 'Geen kostengegevens' : `${geld(r.kosten)}${r.schatting ? ' (schatting)' : ''}`);

  // ==================== ALLE GENERATORS ====================

  // De AI-dienst: wat is er echt gekoppeld?
  const dienstkaart = (d) => kaart('AI-dienst', [maak('p', {}, stand(d.gekoppeld ? 'Gekoppeld' : d.proef ? 'Nagemaakte dienst' : 'Niet gekoppeld', d.gekoppeld ? 'goed' : 'let')), uitleg(d.uitleg)]);
  const pauzeer = (functie, naam) => formVenster(`${naam} pauzeren`, [veld('Voor wie?', kies('school', [['', 'Alle scholen'], ...Beheer.info.scholen.map((s) => [s.id, s.naam])], Beheer.info.scholen.some((s) => s.id === new URLSearchParams(location.hash.split('?')[1]).get('school')) ? new URLSearchParams(location.hash.split('?')[1]).get('school') : '')), veld('Tot en met', datumveld('tot'), 'Laat leeg als je zelf wilt kiezen wanneer hij weer aangaat.')], 'Bekijk de gevolgen', async ({ school, tot }) => { await doe('functie-pauzeren', { functie, school: school || null, tot: tot || null }); });

  pagina('generators', { titel: 'Generators', recht: RECHT, school: false }, async (ctx) => {
    const g = await haal('generators');
    return [
      kop('Generators', { onder: 'Welke pakketten mogen een generator gebruiken, en wat kan hij maken?' }),
      maak('div', { class: 'tegelrij' }, g.generators.map((x) => kaart(x.naam, [uitleg(x.uitleg), maak('p', {}, stand(x.ai ? 'AI' : 'Vaste bouwstenen, geen AI', x.ai ? 'bezig' : 'rustig')),
        Beheer.gegevens([['Pakketten', x.gegevens.pakketten.map((p) => Beheer.info.pakketten.find(([k]) => k === p)?.[1] ?? p).join(', ')], ['Niveaus', x.gegevens.niveaus.join(', ')], ['Per keer', tel(x.gegevens.perKeer, 'opdracht', 'opdrachten')], ['Versie', `${x.versie}, sinds ${dag(x.gepubliceerd)}`]]),
        x.concept && maak('p', {}, stand('Er staat een concept klaar', 'let')), maak('div', { class: 'knoppen' }, link('Instellen', 'generator', x.sleutel, {}, { class: 'knop', 'aria-label': `${x.naam} instellen` }), knop('Pauzeren', 'knop lijn', () => pauzeer(x.sleutel, x.naam), { 'aria-label': `${x.naam} pauzeren` }))]))),
      kaart('Wat staat er nu stil?', g.pauzes.length ? tabel('Pauzes', ['Functie', 'Voor', 'Reden', 'Tot en met', 'Actie'], g.pauzes.map((p) => [p.naam, p.school ?? 'Alle scholen', p.reden, p.tot ? dag(p.tot) : 'Tot jij hem aanzet', knop('Zet weer aan', 'link', () => doe('pauze-stoppen', { pauze: p.id }), { 'aria-label': `Zet ${p.naam} weer aan voor ${p.school ?? 'alle scholen'}` })])) : leeg('Er staat niets stil. Alles werkt.')),
      kaart('Andere AI-functies', [tabel('AI-functies', ['Functie', 'Stand', 'Actie'], g.functies.filter((f) => f.ai && !g.generators.some((x) => x.sleutel === f.sleutel)).map((f) => [f.naam, f.nog ? stand('Nog niet gebouwd', 'rustig') : stand('Beschikbaar', 'goed'), f.nog ? 'Een limiet klaarzetten kan wel' : knop('Pauzeren', 'link', () => pauzeer(f.sleutel, f.naam))]))], link('AI-limieten per school', 'limieten')),
      dienstkaart(g.dienst),
    ];
  });

  // ==================== ÉÉN GENERATOR ====================

  pagina('generator', { titel: 'Generator', menu: 'generators', recht: RECHT, school: false }, async (ctx) => {
    const g = await haal(`generators/${ctx.id}`), concept = g.versies.find((v) => v.status === 'concept'), nu = g.versies.find((v) => v.status === 'gepubliceerd'), w = (concept ?? nu).gegevens;
    const voorbeeldvak = maak('div', { role: 'status' });
    const perNiveau = [...new Set(g.keuzes.onderwerpen.map((o) => o.niveau))];
    const lees = (gegevens, { lijst: alle }) => ({ ...gegevens, pakketten: alle('pakketten'), niveaus: alle('niveaus'), vormen: alle('vormen'), onderwerpen: alle('onderwerpen') });
    let laatste = null;
    const velden = [
      vinken('pakketten', 'Welke pakketten mogen hem gebruiken?', g.keuzes.pakketten, w.pakketten), vinken('niveaus', 'Welke niveaus?', g.keuzes.niveaus.map((n) => [n, n]), w.niveaus), vinken('vormen', 'Welke opdrachtvormen?', g.keuzes.vormen, w.vormen),
      g.keuzes.onderwerpen.length > 0 && maak('div', { class: 'delenkaart' }, maak('b', {}, 'Welke onderwerpen?'), uitleg('Vink niets aan als alle onderwerpen mogen.'), perNiveau.map((n) => { const eigen = g.keuzes.onderwerpen.filter((o) => o.niveau === n), aan = eigen.filter((o) => w.onderwerpen.includes(o.id)).length; return maak('details', { open: aan > 0 && aan < eigen.length }, maak('summary', {}, `${n}: ${tel(eigen.length, 'onderwerp', 'onderwerpen')}${aan ? `, ${aan} gekozen` : ''}`), vinken('onderwerpen', n, eigen.map((o) => [o.id, o.naam]), w.onderwerpen)); })),
      g.ai ? maak('input', { type: 'hidden', name: 'perKeer', value: '1' }) : veld('Hoeveel opdrachten uit deze generator mogen in één les?', getalveld('perKeer', w.perKeer, { min: 1, max: 20, required: true }), 'Een les is wat een docent in één keer klaarzet.'),
      veld(g.ai ? 'Instructie voor de AI (de prompt)' : 'Uitleg bij de generator', gebied('instructie', w.instructie, { rows: 5, maxlength: 1500, required: true, lang: g.ai ? 'en' : 'nl' }), g.ai ? 'Schrijf de instructie in het Engels.' : 'Deze tekst ziet de docent boven de generator.'),
    ].filter(Boolean);
    const vorm = formulier(velden, 'Bewaar als concept', async (gegevens, meer) => { await stuur('PUT', `generators/${g.sleutel}`, lees(gegevens, meer)); meld('Het concept is bewaard. Er verandert nog niets voor scholen.'); await ctx.ververs(); }, { vuilBewaken: true });
    const probeer = async () => {
      const f = new FormData(vorm), uit = await stuur('POST', `generators/${g.sleutel}/voorbeeld`, lees(Object.fromEntries(f), { lijst: (n) => f.getAll(n) }));
      laatste = uit;
      voorbeeldvak.replaceChildren(...[maak('h3', {}, `${uit.titel}${uit.niveau ? ` (${uit.niveau})` : ''}`), maak('div', { class: 'voorbeeldvak' }, uit.regels.map((r) => maak('p', { lang: 'en' }, r))), uit.proef && uitleg('Dit is een nagemaakt antwoord. Er is niets naar een AI-dienst gestuurd.'),
        uit.bewaar && mag('redactie', 'publicatie') && maak('div', { class: 'knoppen' }, knop('Zet deze tekst klaar voor controle in de bibliotheek', 'knop lijn', async () => { const { id } = await stuur('POST', 'generator-tekst/bibliotheek', { code: laatste.bewaar }); meld('De tekst staat in de bibliotheek, op “Ter controle”.'); ga('les', id); }))].filter(Boolean));
    };
    return [
      kop(g.naam, { terug: ['Alle generators', adres('generators')], onder: g.uitleg, acties: knop('Pauzeren', 'knop lijn', () => pauzeer(g.sleutel, g.naam)) }),
      concept && letOp('Er staat een concept klaar. Scholen gebruiken nog versie ', String(nu.versie), '. ', knop('Bekijk en publiceer het concept', 'link', () => doe('generator-publiceren', { versie: concept.id }))),
      kaart(concept ? 'Concept' : 'Instellingen', vorm),
      kaart('Voorbeeld met verzonnen gegevens', [uitleg('Zo ziet een opdracht eruit met de keuzes hierboven. Er gaat nooit werk van een leerling naar buiten.'), maak('div', { class: 'knoppen' }, knop('Maak een voorbeeld', 'knop lijn', probeer)), voorbeeldvak]),
      kaart('Versies', tabel('Versies', ['Versie', 'Stand', 'Reden', 'Gemaakt', 'Actie'], g.versies.map((v) => [`Versie ${v.versie}`, stand(...VERSIE[v.status]), v.reden || '–', `${moment(v.gepubliceerd ?? v.gemaakt)}${v.door ? `, ${v.door}` : ''}`, v.status === 'gepubliceerd' ? '–' : knop(v.status === 'concept' ? 'Publiceer' : 'Zet terug', 'link', () => doe('generator-publiceren', { versie: v.id }), { 'aria-label': `${v.status === 'concept' ? 'Publiceer' : 'Zet terug'}: versie ${v.versie}` })]))),
      g.ai && dienstkaart(g.dienst),
    ];
  });

  // ==================== SCHRIJFCASUSSEN ====================

  pagina('casussen', { titel: 'Schrijfcasussen', recht: RECHT, school: false }, async () => {
    const { casussen, lijkt } = await haal('casussen'), niveaus = [...new Set(casussen.map((c) => c.niveau))];
    return [
      kop('Schrijfcasussen', { onder: 'Is er genoeg variatie in de schrijfopdrachten van de website?' }),
      kaart('Lijken er twee te veel op elkaar?', lijkt.length ? [letOp(`${tel(lijkt.length, 'paar lijkt', 'paren lijken')} sterk op elkaar. Jij beslist of dat erg is.`), tabel('Bijna gelijk', ['Casus', 'Lijkt op', 'Zelfde woorden'], lijkt.map((l) => [l.een, l.twee, `${l.deel}%`]))] : maak('p', {}, stand('Alle casussen zijn duidelijk verschillend', 'goed'))),
      ...niveaus.map((n) => { const eigen = casussen.filter((c) => c.niveau === n); return kaart(`${n}: ${tel(eigen.length, 'casus', 'casussen')}`, tabel(n, ['Casus', 'Soort', 'Klaargezet voor klassen'], eigen.map((c) => [maak('span', { lang: 'en' }, `${c.id} ${c.titel}`), c.soort, tel(c.keer, 'keer', 'keer')]))); }),
    ];
  });

  // ==================== LIMIETEN EN VERBRUIK ====================

  function limietVenster(l = {}, ctx) {
    const functies = Beheer.info.functies.filter((f) => f.ai);
    formVenster(l.functie ? `Limiet voor ${l.school}` : 'Nieuwe limiet', [!l.functie && veld('School', Beheer.kiesSchool('school', ctx.filter.school)), !l.functie && veld('AI-functie', kies('functie', functies.map((f) => [f.sleutel, f.naam]))), rij(veld('Hoe vaak mag het?', getalveld('aantal', l.aantal ?? 100, { min: 0, max: 1000000, required: true }), 'Vul 0 in om niets toe te staan.'), veld('Per', kies('periode', [['maand', 'Maand'], ['schooljaar', 'Schooljaar']], l.periode))), veld('Waarschuw mij bij (procent)', getalveld('waarschuwing', l.waarschuwing ?? 80, { min: 1, max: 100, required: true }))].filter(Boolean), 'Opslaan', async (g) => {
      await stuur('PUT', 'limieten', { school: l.schoolId ?? g.school, functie: l.functie ?? g.functie, aantal: Number(g.aantal), periode: g.periode, waarschuwing: Number(g.waarschuwing), revisie: l.revisie ?? 0 });
      meld('De limiet is opgeslagen.');
      await ctx.ververs();
    }, { uitleg: 'Is de limiet bereikt? Dan stopt alleen deze AI-functie. Er komen nooit vanzelf extra kosten bij. Handmatige feedback blijft werken.' });
  }
  pagina('limieten', { titel: 'AI-limieten', recht: RECHT }, (ctx) => [
    kop('AI-limieten', { onder: 'Zonder limiet kan een school geen AI gebruiken.', acties: knop('Limiet instellen', 'knop', () => limietVenster({}, ctx)) }),
    lijst(ctx, { pad: 'limieten', titel: 'AI-limieten', zoek: null, sleutel: (l) => `${l.schoolId}:${l.functie}`, filters: [{ naam: 'bijna', label: 'Laat zien', keuzes: [['', 'Alle limieten'], ['ja', 'Bijna of helemaal op']] }],
      kolommen: [{ naam: 'School', cel: (l) => link(l.school, 'school', l.schoolId) }, { naam: 'Functie', cel: (l) => l.functieNaam }, { naam: 'Gebruikt', cel: (l) => lijsten.meter(l.gebruikt, l.aantal) }, { naam: 'Nog over', rechts: true, cel: (l) => getal(l.over) }, { naam: 'Periode', cel: (l) => `${l.periodeNaam} (${PERIODE[l.periode]})` }, { naam: 'Waarschuwing', cel: (l) => (l.over < 1 ? stand('Limiet bereikt', 'fout') : l.bijna ? stand('Bijna bereikt', 'let') : `Bij ${l.waarschuwing}%`) }, { naam: 'Kosten', cel: kosten }, { naam: 'Actie', cel: (l) => knop('Aanpassen', 'link', () => limietVenster(l, ctx), { 'aria-label': `Limiet van ${l.school} aanpassen` }) }],
      leeg: 'Er is nog geen limiet ingesteld. Geen enkele school kan dus AI gebruiken.', leegActie: knop('Limiet instellen', 'knop', () => limietVenster({}, ctx)) }),
  ]);
  pagina('verbruik', { titel: 'Verbruik en kosten', recht: ['generators', 'rapporten'], jaar: true }, (ctx) => {
    return [
      kop('Verbruik en kosten', { onder: 'We bewaren alleen hoe vaak iets gebeurde. De teksten zelf staan hier nooit.' }),
      kaart(null, uitleg('Gewone generators gebruiken geen AI en kosten per keer niets. Die staan daarom apart van de AI-functies. “Dubbel” is een opdracht die al bestond, of een verzoek dat twee keer binnenkwam. Dat telt niet nog een keer.')),
      lijst(ctx, { pad: 'verbruik', titel: 'Verbruik', zoek: null, jaar: 'van', uitvoer: 'verbruik', sleutel: (v) => `${v.schoolId}:${v.functie}`,
        kolommen: [{ naam: 'School', sorteer: 'school', cel: (v) => link(v.school, 'school', v.schoolId) }, { naam: 'Functie', cel: (v) => v.naam }, { naam: 'Soort', cel: (v) => stand(v.ai ? 'AI' : 'Geen AI', v.ai ? 'bezig' : 'rustig') }, { naam: 'Gelukt', sorteer: 'gelukt', rechts: true, cel: (v) => getal(v.gelukt) }, { naam: 'Dubbel', rechts: true, cel: (v) => getal(v.dubbel) }, { naam: 'Afgekeurd', rechts: true, cel: (v) => getal(v.ongeldig) }, { naam: 'Mislukt', rechts: true, cel: (v) => getal(v.mislukt) }, { naam: 'Kosten', cel: (v) => (v.ai ? kosten(v) : 'Geen') }],
        leeg: 'Er is in deze periode nog niets gemaakt.' }),
    ].filter(Boolean);
  });
})();
