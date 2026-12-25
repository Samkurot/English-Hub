'use strict';

// Beheer: Toegang & aanbod. Hier bepaalt de eigenaar wat gratis is en wat bij een pakket hoort.
//
//   #aanbod             alle onderdelen op een rij: tools, lessen, oefeningen en bestanden
//   #toegangsregel/...  één onderdeel: de instelling, de voorvertoning, de bijlagen en de geschiedenis
//   #startindeling      het voorstel voor een indeling, naast wat er nu staat
//   #gratis-accounts    de persoonlijke accounts zonder school
//
// Het blok van één onderdeel (Beheer.toegangsblok) staat ook bij een les, op het tabblad "Toegang".
// Beide schermen gebruiken dezelfde gegevens. De server controleert alles nog een keer.

(() => {
  const { maak, icoon, knop, haal, stuur, mag, pagina, adres, link, kop, kaart, gegevens, stand, leeg, uitleg, letOp, opsomming, tabel, veld, invoer, kies, vinkje, doe, lijst, moment, dag, ServerFout, zinVan } = Beheer;

  const STANDEN = { open: 'Gratis zonder account', account: 'Gratis met account', essential: 'Vanaf Essential', professional: 'Vanaf Professional', premium: 'Alleen Premium' };
  const BETEKENT = {
    open: 'Voor alle bezoekers, ook als ze al zijn ingelogd.', account: 'Voor iedereen met een account, als de doelgroep klopt. Een betaald contract is niet nodig.',
    essential: 'Voor scholen met Essential, Professional of Premium.', professional: 'Voor scholen met Professional of Premium.', premium: 'Alleen voor scholen met Premium.', volgt: 'Verander je de verzameling, dan verandert dit onderdeel mee.',
  };
  const DOELGROEP = { iedereen: 'Iedereen', docenten: 'Docenten', leerlingen: 'Leerlingen' };
  const STAP = { goed: ['Goed', 'goed'], fout: ['Niet goed', 'fout'], 'let op': ['Let op', 'let'], 'n.v.t.': ['Niet nodig', 'rustig'] };
  const kleur = (s) => (['open', 'account'].includes(s) ? 'goed' : 'rustig');
  const actie = (t) => `${STANDEN[t.stand]} ${t.loopt ? 'nu' : `vanaf ${moment(t.van)}`}, tot ${moment(t.tot)}`;
  const naarRegel = (tekst, sleutel, filter, kenmerken) => link(tekst, 'toegangsregel', sleutel, { zoek: '', soort: '', toegang: '', ...filter }, kenmerken);


  // ==================== ALLE ONDERDELEN ====================

  pagina('aanbod', { titel: 'Toegang en aanbod', recht: ['aanbod'], school: false }, (ctx) => [
    kop('Toegang en aanbod', { onder: 'Bepaal zelf wat gratis is en wat bij een pakket hoort. Je hoeft hiervoor geen code te veranderen.', acties: [link('Voorgestelde indeling', 'startindeling', null, {}, { class: 'knop lijn' }), maak('a', { class: 'knop lijn', href: 'gratis.html', target: '_blank', rel: 'noopener' }, 'Bekijk de gratis pagina')] }),
    lijst(ctx, { pad: 'aanbod', titel: 'Onderdelen', school: false, zoek: 'Zoek op naam', sleutel: (r) => r.sleutel,
      filters: [{ naam: 'soort', label: 'Type', keuzes: [['', 'Alle typen'], ['tool', 'Tools'], ['verzameling', 'Verzamelingen'], ['les', 'Lessen uit de bibliotheek'], ['bestand', 'Bestanden uit de bibliotheek'], ['website', 'Losse lessen en bestanden van de website'], ['functie', 'Schoolfuncties']] },
        { naam: 'toegang', label: 'Toegang', keuzes: [['', 'Alles'], ['tijdelijk', 'Tijdelijk gratis'], ...Object.entries(STANDEN)] }, { naam: 'doelgroep', label: 'Doelgroep', keuzes: [['', 'Alle doelgroepen'], ...Object.entries(DOELGROEP)] }, { naam: 'status', label: 'Status', keuzes: [['', 'In gebruik'], ['archief', 'In het archief']] }],
      kolommen: [
        { naam: 'Naam', cel: (r) => (r.vast ? r.naam : naarRegel(r.naam, r.sleutel)) }, { naam: 'Type', cel: (r) => [r.type, r.niveau].filter(Boolean).join(' · ') }, { naam: 'Status', cel: (r) => r.status }, { naam: 'Doelgroep', cel: (r) => DOELGROEP[r.doelgroep] },
        { naam: 'Normale toegang', cel: (r) => (r.normaal ? maak('div', {}, stand(STANDEN[r.normaal], kleur(r.normaal)), r.volgt && maak('p', {}, 'Volgt de verzameling')) : 'In geen pakket') },
        { naam: 'Tijdelijk', cel: (r) => (r.tijdelijk ? actie(r.tijdelijk) : 'Nee') },
        { naam: 'Actie', cel: (r) => (r.vast ? link('Prijzen en pakketten', 'prijzen') : naarRegel('Bewerken', r.sleutel, {}, { 'aria-label': `Bewerk de toegang van ${r.naam}` })) },
      ],
      leeg: 'Er is nog niets om in te stellen.' }),
    uitleg('De ruim duizend losse lessen, PowerPoints en werkbladen van de website volgen hun verzameling. Je vindt ze met het zoekveld, of met het filter “Losse lessen en bestanden van de website”.'),
  ]);


  // ==================== ÉÉN ONDERDEEL ====================

  const beeldtabel = (v) => [v.concept && letOp(v.concept), tabel('Wie kan dit openen?', ['Wie', ...v.kolommen], v.rijen.map((r) => [r.wie, ...r.cellen.map((c) => stand(c.tekst, c.mag ? 'goed' : 'rustig'))]))];

  // Het blok met de instelling. "voorstel" vult alvast een keuze in. Er verandert pas iets na "Wijziging publiceren".
  async function toegangsblok(sleutel, { voorstel = '' } = {}) {
    const d = await haal('aanbod/onderdeel', { sleutel }), r = d.regel;
    const begin = { normaal: d.keuzes.some(([s, , reden]) => s === voorstel && !reden) ? voorstel : r.normaal, tijdelijk: d.tijdelijk ? r.tijdelijk : null };
    let vuil = false;   // een ingevuld voorstel telt niet mee: je hebt dan zelf nog niets veranderd

    // ---- De velden ----
    const keuzes = d.keuzes.map(([waarde, tekst, reden]) => {
      const rondje = maak('input', { type: 'radio', name: 'normaal', value: waarde, autocomplete: 'off', disabled: Boolean(reden) });
      rondje.checked = waarde === begin.normaal;
      return maak('label', { class: `vinkrij ${reden ? 'dichte-keuze' : ''}`.trim() }, rondje, maak('span', {}, maak('b', {}, tekst), maak('span', { class: 'velduitleg' }, reden || BETEKENT[waarde])));
    });
    const naam = d.standaardnaam !== null && invoer('naam', r.naam || d.standaardnaam, { maxlength: 40, required: true });
    const doelgroep = kies('doelgroep', d.doelgroepen, r.doelgroep), menu = vinkje('menu', 'Tonen op de pagina “Gratis tools & lessen” als dit gratis is', r.menu);
    const aan = vinkje('actie', 'Tijdelijk gratis', Boolean(begin.tijdelijk)), actiesoort = kies('tijdelijk', [['open', STANDEN.open], ['account', STANDEN.account]], begin.tijdelijk ?? 'open');
    const van = invoer('van', d.tijdelijk ? r.van : '', { type: 'datetime-local' }), tot = invoer('tot', d.tijdelijk ? r.tot : '', { type: 'datetime-local' }), notitie = invoer('notitie', '', { maxlength: 300 });
    const gratisKan = d.keuzes.some(([s, , reden]) => s === 'open' && !reden);
    const actievak = maak('div', { class: 'formulier actievak' }, veld('Wat is er dan gratis?', actiesoort), maak('div', { class: 'velden-rij twee-kolom' }, veld('Begin', van, 'Leeg laten betekent: meteen.'), veld('Einde', tot, 'Tot vlak voor dit moment is het gratis.')), uitleg('De tijden zijn in Nederlandse tijd (Europe/Amsterdam). Daarna geldt vanzelf weer de normale toegang.'));
    const isAan = () => aan.querySelector('input').checked;

    const vorm = maak('div', { class: 'formulier' },
      naam && veld('Weergavenaam', naam, 'Deze naam ziet iedereen op de website. Aan de techniek verandert niets.'),
      maak('fieldset', { class: 'groepje toegangkeuze' }, maak('legend', {}, 'Normale toegang'), keuzes),
      veld('Doelgroep', doelgroep, 'Bij “Gratis zonder account” kan iedereen het openen. De doelgroep staat er dan alleen als uitleg bij.'), menu,
      gratisKan ? maak('fieldset', { class: 'groepje' }, maak('legend', {}, 'Tijdelijke actie'), aan, actievak) : uitleg('Een tijdelijke gratis actie kan hier niet, omdat dit altijd afgeschermd blijft.'),
      veld('Notitie voor jezelf', notitie, 'Dit hoeft niet. De notitie komt in de geschiedenis. Schrijf geen namen van leerlingen op.'));
    const lees = () => ({ normaal: vorm.querySelector('[name="normaal"]:checked')?.value, doelgroep: doelgroep.value, menu: menu.querySelector('input').checked, naam: naam ? naam.value.trim() : '', tijdelijk: isAan() ? actiesoort.value : null, van: isAan() ? van.value : null, tot: isAan() ? tot.value : null });

    // ---- De voorvertoning loopt mee met wat je kiest ----
    const beeld = maak('div'), wat = maak('div', { role: 'status' });
    let beurt = 0, klok;
    async function kijk() {
      const mijn = ++beurt;
      actievak.hidden = !isAan();
      try {
        const v = await stuur('POST', 'aanbod/voorbeeld', { sleutel, regel: lees() });
        if (mijn !== beurt) return;
        beeld.replaceChildren(...beeldtabel(v.voorvertoning).filter(Boolean));
        wat.replaceChildren(...(v.verschil.length ? [maak('p', {}, maak('b', {}, 'Dit verandert er:')), opsomming(v.verschil.map(([k, a, b]) => `${k}: van “${a}” naar “${b}”.`))] : [uitleg('Je hebt nog niets veranderd.')]));
      } catch (fout) { if (mijn === beurt) wat.replaceChildren(letOp(zinVan(fout))); }
    }
    for (const soort of ['input', 'change']) vorm.addEventListener(soort, (g) => { if (g.target === notitie) return; vuil = true; clearTimeout(klok); klok = setTimeout(kijk, 200); });
    actievak.hidden = !isAan();
    beeld.append(...beeldtabel(d.voorvertoning).filter(Boolean));
    wat.append(uitleg('Je hebt nog niets veranderd.'));
    if (begin.normaal !== r.normaal) kijk();
    Beheer.bewaak(() => vuil && vorm.isConnected);

    const publiceer = knop('Wijziging publiceren', 'knop', () => doe('toegang-wijzigen', { sleutel, regel: lees(), revisie: r.revisie, notitie: notitie.value.trim() }));
    const herstel = (nr) => doe('toegang-herstellen', { sleutel, ...(nr && { nr }) });
    const nieuwste = d.geschiedenis[0];

    // ---- Controleer toegang ----
    const wie = invoer('wie', '', { maxlength: 60, autocapitalize: 'off', spellcheck: 'false' }), uitslag = maak('div', { class: 'controleuitslag' });
    const controleer = async () => {
      const u = await haal('aanbod/controle', { sleutel, wie: wie.value.trim() });
      uitslag.replaceChildren(maak('div', { class: `oorzaak ${u.mag ? 'ja' : 'nee'}`, role: 'status' }, maak('p', {}, stand(u.mag ? 'Kan dit openen' : 'Kan dit niet openen', u.mag ? 'goed' : 'fout')), maak('p', {}, maak('b', {}, `${u.wie ? u.wie.gebruikersnaam : 'Een bezoeker zonder account'}: `), u.uitslag), u.wie?.id && mag('gebruikers') && maak('div', { class: 'knoppen' }, link('Open het gebruikersdossier', 'gebruiker', u.wie.id, {}, { class: 'knop lijn' }))),
        maak('h3', {}, 'Stap voor stap'), maak('ol', { class: 'controle' }, u.stappen.map((s) => maak('li', {}, stand(...STAP[s.stand]), maak('div', {}, maak('b', {}, s.naam), maak('p', {}, s.uitleg), s.oplossing && maak('p', {}, maak('b', {}, 'Oplossing: '), s.oplossing))))));
    };
    const zoekvorm = maak('form', { class: 'zoekformulier', novalidate: true }, veld('Gebruikersnaam', wie, 'Leeg laten betekent: een bezoeker zonder account.'), maak('button', { type: 'submit', class: 'knop lijn' }, 'Controleer toegang'));
    zoekvorm.addEventListener('submit', (g) => { g.preventDefault(); controleer().catch(Beheer.toonFout); });

    return [
      ...d.waarschuwingen.map((zin) => letOp(zin)),
      kaart('Hoe staat het nu?', gegevens([['Nu', d.nog ? stand('Nog niet gebouwd') : d.online ? stand(STANDEN[d.nu], kleur(d.nu)) : stand('Voor niemand, want dit is niet gepubliceerd')], ['Normale toegang', STANDEN[d.normaalNu] + (r.normaal === 'volgt' ? ' (volgt de verzameling)' : '')], ['Tijdelijke actie', d.tijdelijk ? actie(d.tijdelijk) : d.verlopen ? 'De laatste actie is voorbij' : 'Geen'], ['Doelgroep', DOELGROEP[r.doelgroep]], ['Status', d.status]])),
      kaart('Toegang instellen', [vorm, maak('h3', {}, 'Voorvertoning: wie kan dit openen?'), beeld, wat, maak('div', { class: 'knoppen' }, publiceer, knop('Maak mijn keuzes ongedaan', 'knop lijn', () => { vuil = false; return Beheer.ververs(); }))]),
      kaart('Wat gaat er mee?', d.bijlagen.length ? [uitleg('Een bijlage wordt nooit vanzelf gratis. Elk bestand heeft een eigen instelling.'), tabel('Bijlagen', ['Bijlage', 'Gaat mee', 'Toegang', 'Uitleg', 'Actie'], d.bijlagen.map((b) => [b.naam, stand(b.mee ? 'Ja' : 'Nee', b.mee ? 'goed' : 'rustig'), b.stand, b.uitleg, b.sleutel ? naarRegel('Bewerken', b.sleutel, {}, { 'aria-label': `Bewerk de toegang van ${b.naam}` }) : 'Ligt vast']))] : uitleg('Dit onderdeel heeft geen bijlagen.')),
      kaart('Controleer toegang voor iemand', [uitleg('Zoek uit waarom iemand dit wel of niet kan openen. Er verandert niets als je controleert.'), zoekvorm, uitslag]),
      kaart('Geschiedenis', d.geschiedenis.length ? tabel('Geschiedenis', ['Wanneer', 'Wie', 'Wat veranderde er', 'Actie'], d.geschiedenis.map((w) => [moment(w.op), w.door, maak('div', {}, w.herstelt && maak('p', {}, maak('b', {}, 'Hersteld')), w.verschil.length ? w.verschil.map(([k, a, b]) => maak('p', {}, `${k}: van “${a}” naar “${b}”`)) : maak('p', {}, 'Geen verschil'), w.notitie && maak('p', { class: 'zacht' }, `Notitie: ${w.notitie}`)), w === nieuwste ? 'Zie de knop hierboven' : knop('Terug naar hiervoor', 'link', () => herstel(w.nr), { 'aria-label': `Zet de instelling terug van voor ${moment(w.op)}` })])) : leeg('Er is nog niets veranderd bij dit onderdeel.'),
        nieuwste && knop('Vorige instelling herstellen', 'knop lijn', () => herstel())),
    ];
  }
  Beheer.toegangsblok = toegangsblok;

  pagina('toegangsregel', { titel: 'Toegang van een onderdeel', menu: 'aanbod', recht: ['aanbod'], school: false }, async (ctx) => {
    const d = await haal('aanbod/onderdeel', { sleutel: ctx.id });
    return [
      kop(d.naam, { terug: ctx.filter.voorstel ? ['Voorgestelde indeling', adres('startindeling')] : ['Alle onderdelen', adres('aanbod')], onder: [d.type, d.extra].filter(Boolean).join(' · '),
        acties: [d.les && mag('redactie', 'publicatie') && link('Open de les', 'les', d.les, {}, { class: 'knop lijn' }), d.bestandId && mag('redactie', 'publicatie') && link('Open het bestand', 'bestand', d.bestandId, {}, { class: 'knop lijn' }), ...d.links.map(([naam, adresje]) => maak('a', { class: 'knop lijn', href: adresje, target: '_blank', rel: 'noopener' }, naam))] }),
      await toegangsblok(ctx.id, { voorstel: ctx.filter.voorstel }),
    ];
  });


  // ==================== DE VOORGESTELDE INDELING ====================

  pagina('startindeling', { titel: 'Voorgestelde indeling', recht: ['aanbod'], school: false }, async () => {
    const d = await haal('startindeling'), teDoen = d.onderdelen.filter((o) => !o.gelijk).length;
    const zelfde = (o) => (o.gelijk ? stand('Is al zo', 'goed') : stand('Anders', 'let'));
    return [
      kop('Voorgestelde indeling', { onder: 'Dit is een voorstel. Je ziet hier wat er nu staat en wat het voorstel is. Er verandert niets voordat jij iets publiceert.' }),
      kaart('Tools en verzamelingen', [uitleg(teDoen ? `Bij ${teDoen} ${teDoen === 1 ? 'onderdeel' : 'onderdelen'} is het voorstel anders dan wat er nu staat. Er is nog niets veranderd, want bezoekers gebruiken deze onderdelen nu.` : 'Alles staat al zoals in het voorstel.'),
        tabel('Tools en verzamelingen', ['Onderdeel', 'Status', 'Nu', 'Voorstel', 'Verschil', 'Actie'], d.onderdelen.map((o) => [o.naam, o.status, STANDEN[o.nu], STANDEN[o.voorstel], zelfde(o), naarRegel(o.gelijk ? 'Bekijk' : 'Bekijk het voorstel', o.sleutel, o.gelijk ? {} : { voorstel: o.voorstel }, { 'aria-label': `Bekijk ${o.naam}` })]))]),
      kaart('Openbare voorbeeldlessen', [d.voorbeelden.length ? tabel('Voorbeeldlessen', ['Les', 'Niveau', 'Status', 'Toegang na publicatie', 'Actie'], d.voorbeelden.map((l) => [l.naam, l.niveau, l.status, l.nu, d.magLessen ? link('Open de les', 'les', l.les) : 'Vraag het aan een redacteur']))
        : [maak('p', {}, 'Er liggen twee lessen klaar: een grammaticaoefening voor A2 en een leesles voor B1. Met deze knop komen ze als concept in je bibliotheek. Jij controleert en publiceert ze zelf.'), d.magLessen && maak('div', { class: 'knoppen' }, knop('Zet twee voorbeeldlessen klaar', 'knop', () => doe('voorbeeldlessen-maken', {})))]].flat()),
      d.oud.length > 0 && kaart('Lessen met het oude vinkje “gratis voorbeeld”', [uitleg('Dat vinkje gold alleen voor docenten met een account op een school. Deze lessen zijn dus niet vanzelf openbaar geworden. Kies zelf of je ze gratis wilt maken.'), tabel('Lessen', ['Les', 'Actie'], d.oud.map((l) => [l.naam, naarRegel('Bekijk de toegang', l.sleutel, {}, { 'aria-label': `Bekijk de toegang van ${l.naam}` })]))]),
      kaart('Functies voor scholen', [uitleg('Deze functies horen bij je prijslijst. Daar is niets aan veranderd. Wil je ze anders indelen, maak dan een nieuwe prijslijst. Bestaande contracten houden hun eigen afspraak.'),
        tabel('Functies voor scholen', ['Functie', 'Status', 'Nu vanaf', 'Voorstel', 'Verschil'], d.functies.map((f) => [f.naam, f.status, f.nu ? STANDEN[f.nu] : 'In geen pakket', STANDEN[f.voorstel], zelfde(f)])), maak('div', { class: 'knoppen' }, mag('prijzen', 'financien', 'eigenaar') && link('Prijzen en pakketten', 'prijzen', null, {}, { class: 'knop lijn' }))]),
      kaart('Dit staat in het voorstel, maar bestaat nog niet', tabel('Ontbreekt nog', ['Onderdeel', 'Voorstel', 'Uitleg'], d.ontbreekt.map((o) => [o.naam, STANDEN[o.voorstel], o.uitleg]))),
    ];
  });


  // ==================== GRATIS ACCOUNTS ====================

  pagina('gratis-accounts', { titel: 'Gratis accounts', recht: ['aanbod'], school: false }, (ctx) => [
    kop('Gratis accounts', { onder: 'Persoonlijke accounts zonder school. Ze gebruiken geen leerlingplaats, en er hoort geen offerte, contract of factuur bij.' }),
    lijst(ctx, { pad: 'gratis-accounts', titel: 'Gratis accounts', school: false, zoek: 'Zoek op gebruikersnaam',
      filters: [{ naam: 'stand', label: 'Stand', keuzes: [['', 'Alle accounts'], ['open', 'Open'], ['geblokkeerd', 'Geblokkeerd']] }, { naam: 'soort', label: 'Soort', keuzes: [['', 'Docent en leerling'], ['docent', 'Docent'], ['leerling', 'Leerling']] }],
      kolommen: [{ naam: 'Gebruikersnaam', sorteer: 'naam', cel: (g) => g.gebruikersnaam }, { naam: 'Soort', cel: (g) => (g.soort === 'docent' ? 'Docent' : 'Leerling') }, { naam: 'Gemaakt', sorteer: 'gemaakt', cel: (g) => dag(g.gemaakt) }, { naam: 'Laatst gebruikt', sorteer: 'gezien', cel: (g) => dag(g.gezien, 'Nog niet') }, { naam: 'Stand', cel: (g) => (g.dicht ? stand('Geblokkeerd', 'fout') : stand('Open', 'goed')) },
        { naam: 'Actie', cel: (g) => maak('div', { class: 'acties' }, g.dicht ? knop('Hef de blokkade op', 'link', () => doe('gratis-account-openen', { gebruiker: g.id })) : knop('Blokkeer', 'link', () => doe('gratis-account-blokkeren', { gebruiker: g.id }), { 'aria-label': `Blokkeer ${g.gebruikersnaam}` }), knop('Verwijder', 'link', () => doe('gratis-account-verwijderen', { gebruiker: g.id }), { 'aria-label': `Verwijder ${g.gebruikersnaam}` })) }],
      leeg: 'Er zijn nog geen gratis accounts.' }),
    uitleg('Je ziet hier geen favorieten en geen instellingen van iemand. Iemand kiest zelf “docent” of “leerling”. Dat geeft nooit rechten van een docent of beheerder.'),
  ]);
})();
