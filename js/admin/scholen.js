'use strict';

// Beheer: scholen, besturen en het schooldossier.
// Het dossier heeft tabbladen. Alles wat je daar doet, hoort bij die ene school.

(() => {
  const { maak, icoon, knop, haal, stuur, mag, pagina, adres, ga, link, kop, kaart, tabs, gegevens, stand, leeg, uitleg, letOp, tabel, veld, invoer, gebied, getalveld, kies, rij, formVenster, venster, formulier, doe, meld, lijst, lijsten, geld, dag, moment, tel } = Beheer;

  const STAND = { open: ['Actief', 'goed'], geblokkeerd: ['Geblokkeerd', 'let'], archief: ['In het archief', 'rustig'] };
  const KIJKEN = ['scholen', 'gebruikers', 'licenties', 'financien', 'schoolzicht'];
  const types = () => Beheer.info.schooltypes.map((t) => [t, t || 'Niet ingevuld']);

  // ---------- De lijst ----------

  pagina('scholen', { titel: 'Scholen', recht: KIJKEN, school: false }, (ctx) => [
    kop('Scholen', { acties: Beheer.info.mag.scholen === 'alles' && [knop('School toevoegen', 'knop', () => nieuweSchool()), knop('Besturen', 'knop lijn', besturen)] }),
    lijst(ctx, {
      pad: 'scholen', titel: 'Scholen', school: false, zoek: 'Zoek op naam, plaats of bestuur', uitvoer: 'scholen', extra: { bestuur: 'Eén bestuur' },
      filters: [
        { naam: 'stand', label: 'Stand', keuzes: [['', 'Niet in het archief'], ['geblokkeerd', 'Geblokkeerd'], ['archief', 'In het archief'], ['alle', 'Alle scholen']] },
        { naam: 'soort', label: 'Schooltype', keuzes: [['', 'Alle types'], ...Beheer.info.schooltypes.filter(Boolean).map((t) => [t, t])] },
        { naam: 'pakket', label: 'Pakket', keuzes: [['', 'Alle pakketten'], ...Beheer.info.pakketten] },
      ],
      kolommen: [
        { naam: 'School', sorteer: 'naam', cel: (s) => maak('a', { href: `#school/${s.id}` }, s.naam) },
        { naam: 'Plaats', sorteer: 'plaats', cel: (s) => s.plaats },
        { naam: 'Type', cel: (s) => s.soort },
        { naam: 'Licentie', cel: (s) => [s.pakket, s.eind && ` tot ${dag(s.eind)}`].filter(Boolean).join('') },
        { naam: 'Plaatsen bezet', rechts: true, cel: (s) => s.plaatsen && `${s.plaatsen.bezet} van ${s.plaatsen.totaal}` },
        { naam: 'Stand', cel: (s) => stand(...STAND[s.stand]) },
      ],
      leeg: 'Er zijn nog geen scholen.', leegActie: Beheer.info.mag.scholen === 'alles' && knop('Voeg de eerste school toe', 'knop', () => nieuweSchool()),
    }),
  ]);

  // ---------- Een school maken ----------

  const schoolvelden = (s, lijstBesturen) => [
    veld('Naam van de school', invoer('naam', s.naam, { required: true, maxlength: 80 })),
    rij(veld('Plaats', invoer('plaats', s.plaats, { maxlength: 60 })), veld('Schooltype', kies('soort', types(), s.soort))),
    veld('Bestuur', kies('bestuur', [['', 'Geen bestuur'], ...lijstBesturen.map((b) => [b.id, b.naam])], s.bestuur?.id), 'Een bestuur is alleen een groep scholen. Een licentie geldt nooit vanzelf voor alle scholen van een bestuur.'),
  ];
  // klaar(id) krijgt het nummer van de nieuwe of de gekozen school. Zonder klaar ga je naar het dossier.
  async function nieuweSchool(begin = {}, klaar = (id) => ga('school', id, { school: '' })) {
    const { besturen: alle } = await haal('besturen');
    const vak = formVenster('School toevoegen', schoolvelden({ naam: '', plaats: '', soort: '', ...begin }, alle), 'Voeg toe', async (g, { nummer }) => {
      try { const { id } = await stuur('POST', 'scholen', g, nummer); klaarMet(id, 'De school staat erin.'); } catch (fout) {
        if (fout.code !== 'lijkt-op') throw fout;
        return dubbel(g, fout.uit.lijken);
      }
    });
    const klaarMet = async (id, zin) => { vak.close(); await opnieuwKeuze(); meld(zin); klaar(id); };
    // Lijkt de school op een andere? Dan zie je eerst wat hetzelfde is en wat verschilt. We voegen nooit iets vanzelf samen.
    const dubbel = (g, lijken) => [letOp('Er is al een school die hierop lijkt. Kijk eerst of het dezelfde is.'),
      ...lijken.map((l) => maak('div', { class: 'keuzeblok' }, maak('h3', {}, l.naam), maak('p', {}, [l.plaats, l.soort].filter(Boolean).join(' · ') || 'Geen plaats ingevuld'), l.stand !== 'open' && stand(...STAND[l.stand]),
        maak('p', {}, maak('b', {}, 'Hetzelfde: '), l.overeen.join(', ')), maak('p', {}, maak('b', {}, 'Anders: '), l.anders.join(', ') || 'niets'), knop('Dit is dezelfde school', 'knop lijn', () => { vak.close(); klaar(l.id); }))),
      knop('Nee, maak toch een nieuwe school', 'knop', async () => { const { id } = await stuur('POST', 'scholen', { ...g, tochNieuw: true }); await klaarMet(id, 'De school staat erin.'); })];
  }
  // De keuzelijst bovenaan kent de nieuwe school nog niet
  async function opnieuwKeuze() {
    const nieuw = await haal('start');
    Beheer.info.scholen = nieuw.scholen;
    const vak = document.getElementById('schoolkeuze'), oud = vak.value;
    vak.replaceChildren(maak('option', { value: '' }, 'Alle scholen'), ...nieuw.scholen.flatMap((s) => [maak('option', { value: s.id }, s.naam), ...(s.vestigingen.length > 1 ? s.vestigingen.map((v) => maak('option', { value: `${s.id}/${v.id}` }, `${s.naam} · ${v.naam}`)) : [])]));
    vak.value = oud;
  }

  async function besturen() {
    const { besturen: alle } = await haal('besturen');
    const vak = venster('Besturen', [alle.length ? tabel('Besturen', ['Naam', 'Scholen'], alle.map((b) => [b.naam, b.scholen ? maak('a', { href: adres('scholen', null, { bestuur: b.id, school: '' }) }, tel(b.scholen, 'school', 'scholen')) : 'Geen'])) : leeg('Er zijn nog geen besturen.'),
      maak('h3', {}, 'Bestuur toevoegen'), formulier([veld('Naam van het bestuur', invoer('naam', '', { required: true, maxlength: 80 }))], 'Voeg toe', async ({ naam }, { nummer }) => { await stuur('POST', 'besturen', { naam }, nummer); vak.close(); meld('Het bestuur staat erin.'); })]);
  }

  // ---------- Het dossier ----------

  const TABS = {
    overzicht: { naam: 'Overzicht', bouw: overzicht },
    contactpersonen: { naam: 'Contactpersonen', aantal: (s) => s.contactpersonen.length, bouw: contactpersonen },
    vestigingen: { naam: 'Vestigingen', aantal: (s) => s.vestigingen.length, bouw: vestigingen },
    gebruikers: { naam: 'Gebruikers', mag: (s) => s.mag.gebruikers, bouw: (s, ctx) => lijsten.gebruikers(ctx, { school: s.id }) },
    klassen: { naam: 'Klassen', mag: (s) => s.mag.gebruikers, bouw: (s, ctx) => lijsten.klassen(ctx, { school: s.id }) },
    contracten: { naam: 'Contracten', aantal: (s) => s.contracten.length, bouw: (s) => contracten(s) },
    koppelingen: { naam: 'Koppelingen', bouw: koppelingen },
    support: { naam: 'Support', mag: (s) => s.mag.support, bouw: (s, ctx) => [knop('Nieuwe melding', 'knop', () => lijsten.nieuweMelding({ school: s.id })), lijsten.meldingen(ctx, { school: s.id })] },
    documenten: { naam: 'Documenten', mag: (s) => s.mag.financien || s.mag.logboek || s.mag.scholen, bouw: documenten },
    historie: { naam: 'Historie', mag: (s) => s.mag.logboek, bouw: (s, ctx) => lijsten.logboek(ctx, `scholen/${s.id}/logboek`) },
  };
  pagina('school', { titel: 'Schooldossier', menu: 'scholen', recht: KIJKEN }, async (ctx) => {
    const s = await haal(`scholen/${ctx.id}`), goed = Object.entries(TABS).filter(([, t]) => !t.mag || t.mag(s));
    const [actief, tab] = goed.find(([naam]) => naam === ctx.tab) ?? goed[0];
    return [
      kop(s.naam, { terug: ['Alle scholen', adres('scholen', null, { school: '', vestiging: '' })], onder: [s.plaats, s.soort, s.bestuur && `bestuur: ${s.bestuur.naam}`, s.fictief && 'verzonnen testschool'].filter(Boolean).join(' · ') }),
      s.stand !== 'open' && letOp(s.stand === 'geblokkeerd' ? 'Deze school is geblokkeerd. Niemand van deze school kan nu inloggen. Het werk is bewaard.' : 'Deze school staat in het archief. Alles is bewaard.'),
      tabs(ctx, goed.map(([naam, t]) => [naam, t.naam, t.aantal?.(s)]), actief),
      await tab.bouw(s, ctx),
    ];
  });

  function overzicht(s, ctx) {
    const geldig = s.contracten.filter((c) => c.status === 'actief' && c.start <= Beheer.info.vandaag && c.eind >= Beheer.info.vandaag);
    const bewerk = async () => { const { besturen: alle } = await haal('besturen'); formVenster('School bewerken', [...schoolvelden(s, alle), veld('Bewaartermijn in maanden', getalveld('bewaren', s.bewaren, { min: 1, max: 120, required: true }), 'Zo lang blijft leerlingwerk staan nadat een klas in het archief gaat. Volg de afspraak met de school.')], 'Opslaan', async (g) => { await stuur('PUT', `scholen/${s.id}`, { ...g, revisie: s.revisie }); meld('Opgeslagen.'); ctx.ververs(); }); };
    const actie = (soort, tekst) => knop(tekst, 'knop lijn', () => doe(soort, { school: s.id }));
    return maak('div', { class: 'twee breed-smal' },
      maak('div', { class: 'delenkaart' },
        kaart('Licentie', s.aanbod === 'gratis'
          ? [maak('p', {}, 'Deze school gebruikt het gratis aanbod. Alles van Professional is open, zonder contract.'), s.mag.scholen && maak('div', { class: 'knoppen' }, actie('school-naar-contract', 'Laat deze school met een contract werken'))]
          : [geldig.length ? geldig.map((c) => gegevens([['Contract', link(c.nummer, 'contract', c.id, { school: s.id })], ['Pakket', `${c.pakket}${c.soort === 'pilot' ? ' (pilot)' : ''}`], ['Geldig voor', c.vestiging ?? 'Alle vestigingen'], ['Loopt tot en met', dag(c.eind)], ['Plaatsen bezet', `${c.bezet} van ${c.plaatsen}`]])) : letOp('Er is nu geen geldig contract. Inloggen en oud werk bekijken kan nog. Iets nieuws beginnen kan niet.'),
            maak('div', { class: 'knoppen' }, s.mag.financien && link('Maak een offerte', 'offerte', 'nieuw', { school: s.id }, { class: 'knop lijn' }), (s.mag.financien || s.mag.licenties) && link('Maak een pilot', 'pilot', null, { school: s.id }, { class: 'knop lijn' }), !s.mag.financien && !s.mag.licenties && mag('schoolzicht') && lijsten.uitbreidknop(s.id), s.mag.scholen && actie('school-naar-gratis', 'Zet terug op gratis'))]),
        kaart('Gegevens', gegevens([['Naam', s.naam], ['Plaats', s.plaats], ['Schooltype', s.soort], ['Bestuur', s.bestuur?.naam], ['Bewaartermijn', tel(s.bewaren, 'maand', 'maanden')], ['Erbij sinds', dag(s.gemaakt)], ['School-ID', s.id]]), s.mag.scholen && knop('Bewerken', 'link', bewerk))),
      maak('div', { class: 'delenkaart' },
        s.aantallen && kaart('Mensen en klassen', gegevens([['Docenten', s.mag.gebruikers ? maak('a', { href: adres('school', [s.id, 'gebruikers'], { school: '', rol: 'docent' }) }, s.aantallen.docenten) : s.aantallen.docenten], ['Leerlingen', s.mag.gebruikers ? maak('a', { href: adres('school', [s.id, 'gebruikers'], { school: '', rol: 'leerling' }) }, s.aantallen.leerlingen) : s.aantallen.leerlingen], ['Klassen', s.mag.gebruikers ? maak('a', { href: adres('school', [s.id, 'klassen'], { school: '' }) }, s.aantallen.klassen) : s.aantallen.klassen]])),
        s.mag.scholen && kaart('Toegang van de hele school', [uitleg('Je ziet altijd eerst wat er gebeurt. Er verandert pas iets als je het bevestigt.'), maak('div', { class: 'knoppen' },
          s.stand === 'open' && [actie('school-blokkeren', 'Blokkeer de school'), actie('school-archiveren', 'Zet in het archief')], s.stand === 'geblokkeerd' && actie('school-deblokkeren', 'Hef de blokkade op'), s.stand === 'archief' && actie('school-herstellen', 'Haal uit het archief'))]),
        // Alleen in de testomgeving: snel genoeg leerlingen om de telling van de plaatsen na te lopen
        Beheer.info.proef && Beheer.info.ik.eigenaar && s.fictief && kaart('Testomgeving', [uitleg('Hiermee maak je verzonnen leerlingen in testklassen. Zo kun je de telling van de plaatsen nakijken.'), knop('Vul de testklassen aan', 'knop lijn', () => formVenster('Testklassen aanvullen', [veld('Tot hoeveel leerlingen?', getalveld('aantal', 245, { min: 1, max: 1500, required: true }))], 'Bekijk de gevolgen', async ({ aantal }) => { await doe('proef-vullen', { school: s.id, aantal: Number(aantal) }); }))])));
  }

  function contactpersonen(s, ctx) {
    const mogen = s.mag.scholen || s.mag.financien;
    const bewerk = (c = {}) => formVenster(c.id ? 'Contactpersoon wijzigen' : 'Contactpersoon toevoegen', [veld('Naam', invoer('naam', c.naam, { required: true, maxlength: 80 })), veld('Functie', invoer('functie', c.functie, { maxlength: 80 })), rij(veld('E-mailadres', invoer('email', c.email, { type: 'email', maxlength: 120 })), veld('Telefoon', invoer('telefoon', c.telefoon, { type: 'tel', maxlength: 40 })))], 'Opslaan',
      async (g, { nummer }) => { await stuur(c.id ? 'PUT' : 'POST', `scholen/${s.id}/contactpersonen${c.id ? `/${c.id}` : ''}`, g, nummer); meld('Opgeslagen.'); ctx.ververs(); });
    const weg = async (c) => { if (await School.zeker('Contactpersoon weghalen', `${c.naam} staat daarna niet meer bij deze school. Offertes die je al maakte, blijven gelijk.`, 'Haal weg', 'Annuleren')) { await stuur('PUT', `scholen/${s.id}/contactpersonen/${c.id}`, { weg: true }); meld('De contactpersoon is weg.'); await ctx.ververs(); } };
    return kaart('Contactpersonen', s.contactpersonen.length ? tabel('Contactpersonen', ['Naam', 'Functie', 'E-mail', 'Telefoon', ...(mogen ? ['Actie'] : [])], s.contactpersonen.map((c) => [c.naam, c.functie, c.email && maak('a', { href: `mailto:${c.email}` }, c.email), c.telefoon, ...(mogen ? [maak('div', { class: 'acties' }, knop('Wijzig', 'link', () => bewerk(c), { 'aria-label': `Wijzig ${c.naam}` }), knop('Haal weg', 'link', () => weg(c), { 'aria-label': `Haal ${c.naam} weg` }))] : [])]))
      : leeg('Er is nog geen contactpersoon.'), mogen && knop('Toevoegen', 'link', () => bewerk()));
  }

  function vestigingen(s, ctx) {
    const bewerk = (v = {}) => formVenster(v.id ? 'Vestiging wijzigen' : 'Vestiging toevoegen', [veld('Naam', invoer('naam', v.naam, { required: true, maxlength: 80 })), veld('Plaats', invoer('plaats', v.plaats, { maxlength: 60 }))], 'Opslaan', async (g, { nummer }) => { await stuur(v.id ? 'PUT' : 'POST', `scholen/${s.id}/vestigingen${v.id ? `/${v.id}` : ''}`, { ...g, archief: Boolean(v.archief) }, nummer); await opnieuwKeuze(); meld('Opgeslagen.'); ctx.ververs(); });
    const archief = async (v) => { if (v.archief || await School.zeker('Vestiging in het archief zetten', `Je kunt ${v.naam} dan niet meer kiezen. Er wordt niets verwijderd. Je kunt dit terugdraaien.`, 'Zet in het archief', 'Annuleren')) { await stuur('PUT', `scholen/${s.id}/vestigingen/${v.id}`, { naam: v.naam, plaats: v.plaats, archief: !v.archief }); await opnieuwKeuze(); meld('Opgeslagen.'); await ctx.ververs(); } };
    return kaart('Vestigingen', [uitleg('Een contract kan voor één vestiging gelden, of voor alle vestigingen. Dat kies je bij de offerte.'), s.vestigingen.length ? tabel('Vestigingen', ['Naam', 'Plaats', 'Leerlingen', 'Contract', ...(s.mag.scholen ? ['Actie'] : [])], s.vestigingen.map((v) => { const c = s.contracten.find((x) => x.status === 'actief' && x.eind >= Beheer.info.vandaag && (x.vestiging === v.naam || !x.vestiging));
      return [[v.naam, v.archief ? ' (archief)' : ''].join(''), v.plaats, v.leerlingen, c ? `${c.pakket}${c.vestiging ? '' : ' (alle vestigingen)'}` : 'Geen', ...(s.mag.scholen ? [maak('div', { class: 'acties' }, knop('Wijzig', 'link', () => bewerk(v), { 'aria-label': `Wijzig ${v.naam}` }), knop(v.archief ? 'Herstel' : 'Archiveer', 'link', () => archief(v), { 'aria-label': `${v.archief ? 'Herstel' : 'Archiveer'} ${v.naam}` }))] : [])]; }))
      : leeg('Deze school heeft geen aparte vestigingen. Een contract geldt dan voor de hele school.')], s.mag.scholen && knop('Toevoegen', 'link', () => bewerk()));
  }

  const CONTRACT = { goedgekeurd: ['Goedgekeurd', 'bezig'], actief: ['Actief', 'goed'], beeindigd: ['Beëindigd', 'rustig'], geannuleerd: ['Geannuleerd', 'rustig'], afgelopen: ['Afgelopen', 'let'] };
  const contracten = (s) => kaart('Contracten en pilots', [s.contracten.length ? tabel('Contracten', ['Nummer', 'Pakket', 'Geldig voor', 'Periode', 'Plaatsen bezet', ...(s.contracten[0].bedrag !== undefined ? ['Bedrag zonder btw'] : []), 'Status'], s.contracten.map((c) => [link(c.nummer, 'contract', c.id, { school: s.id }), `${c.pakket}${c.soort === 'pilot' ? ' (pilot)' : ''}`, c.vestiging ?? 'Alle vestigingen', `${dag(c.start)} tot en met ${dag(c.eind)}`, `${c.bezet} van ${c.plaatsen}`, ...(c.bedrag !== undefined ? [geld(c.bedrag)] : []), stand(...CONTRACT[c.status === 'actief' && c.eind < Beheer.info.vandaag ? 'afgelopen' : c.status])]))
    : leeg('Er zijn nog geen contracten.'), maak('div', { class: 'knoppen' }, s.mag.financien && link('Maak een offerte', 'offerte', 'nieuw', { school: s.id }, { class: 'knop lijn' }), (s.mag.financien || s.mag.licenties) && link('Maak een pilot', 'pilot', null, { school: s.id }, { class: 'knop lijn' }))]);

  function koppelingen(s, ctx) {
    const m = s.koppeling.microsoft, vak = (titel, goed, tekst, ...rest) => maak('div', { class: 'keuzeblok' }, maak('h3', {}, titel), stand(goed ? 'Werkt' : 'Niet gekoppeld', goed ? 'goed' : 'rustig'), maak('p', {}, tekst), rest);
    const stelIn = () => formVenster('Microsoft koppelen', [veld('Tenant-ID van de school', invoer('tenant', '', { maxlength: 60, spellcheck: 'false' }), 'De ICT-afdeling van de school kan dit nummer geven. Laat het vak leeg om de koppeling weg te halen. Vul hier nooit een wachtwoord of een geheime sleutel in.')], 'Opslaan', async (g) => { await stuur('PUT', `scholen/${s.id}/microsoft`, g); meld('Opgeslagen. De koppeling werkt pas zeker na de eerste geslaagde login.'); ctx.ververs(); });
    return kaart('Inloggen op deze school', [uitleg('Inloggen is iets anders dan toegang tot lesmateriaal. Een login, een klascode of een QR-code koopt nooit iets en geeft nooit beheerrechten.'), maak('div', { class: 'tweekeuzes' },
      vak('Gebruikersnaam en wachtwoord', true, s.koppeling.eigen.uitleg),
      vak('Microsoft', m.ingesteld && m.gekoppeld && m.hoort, m.uitleg, m.gekoppeld && gegevens([['Tenant-ID eindigt op', m.eind], ['Laatste geslaagde login', m.laatste ? moment(m.laatste) : 'Nog niet']]), s.mag.scholen && m.ingesteld && knop(m.gekoppeld ? 'Wijzig de koppeling' : 'Koppel deze school', 'knop lijn', stelIn)),
      vak('Entree Federatie', false, s.koppeling.entree.uitleg))]);
  }

  async function documenten(s) {
    const { offertes, facturen } = await haal(`scholen/${s.id}/bestanden`), o = s.overeenkomst;
    return [offertes && kaart('Offertes', offertes.length ? tabel('Offertes', ['Nummer', 'Pakket', 'Plaatsen', 'Bedrag zonder btw', 'Stand'], offertes.map((x) => [link(`${x.nummer}, versie ${x.versie}`, 'offerte', x.id, { school: s.id }), x.pakket, x.plaatsen, geld(x.bedrag), Beheer.hoofdletter(x.stand)])) : leeg('Er zijn nog geen offertes.')),
      facturen && kaart('Facturen', facturen.length ? tabel('Facturen', ['Nummer', 'Vervaldatum', 'Bedrag zonder btw', 'Nog open', 'Stand'], facturen.map((f) => [link(f.nummer, 'factuur', f.id, { school: s.id }), dag(f.verval), geld(f.bedrag), geld(f.open), Beheer.hoofdletter(f.stand)])) : leeg('Er zijn nog geen facturen.')),
      kaart('Verwerkersovereenkomst', [gegevens([['Status', { geen: 'Nog niet gestuurd', gestuurd: 'Gestuurd, nog niet getekend', getekend: 'Getekend' }[o.status]], ['Getekend op', dag(o.getekend)], ['Kenmerk', o.kenmerk]]), s.mag.logboek && maak('p', {}, link('Naar de afspraken met scholen', 'afspraken', null, { school: s.id }))])];
  }

  Object.assign(lijsten, { nieuweSchool, opnieuwKeuze, CONTRACT });
})();
