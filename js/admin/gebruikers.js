'use strict';

// Beheer: gebruikers, "Controleer toegang", klassen, een klassenlijst importeren en het nieuwe schooljaar.
// Hier staat nooit een wachtwoord, een sleutel of de tekst van een leerling.

(() => {
  const { maak, icoon, knop, haal, stuur, mag, pagina, adres, ga, link, kop, kaart, gegevens, stand, leeg, uitleg, letOp, opsomming, tabel, veld, invoer, gebied, kies, vinkje, rij, formulier, formVenster, toonCodes, codes, doe, meld, lijst, lijsten, dag, moment, tel } = Beheer;

  const STAND = { actief: ['Actief', 'goed'], uitgenodigd: ['Uitgenodigd', 'bezig'], geblokkeerd: ['Geblokkeerd', 'let'], gesloten: ['Gesloten', 'rustig'] };
  const rolVan = (g) => (g.beheerder ? 'schoolbeheerder' : g.rol);
  const schoolkeuzes = () => Beheer.info.scholen.map((s) => [s.id, s.naam]);
  const vestigingen = (school) => Beheer.info.scholen.find((s) => s.id === school)?.vestigingen ?? [];

  // ==================== DE LIJST ====================

  lijsten.gebruikers = (ctx, vast = {}) => lijst(ctx, {
    pad: 'gebruikers', titel: 'Gebruikers', vast, vestiging: !vast.school, zoek: 'Zoek op naam, gebruikersnaam, leerlingnummer of gebruikers-ID', uitvoer: 'gebruikers', extra: { klas: 'Eén klas' },
    filters: [
      { naam: 'rol', label: 'Rol', keuzes: [['', 'Alle rollen'], ['docent', 'Docenten'], ['leerling', 'Leerlingen'], ['schoolbeheerder', 'Schoolbeheerders']] },
      { naam: 'stand', label: 'Stand', keuzes: [['', 'Open accounts'], ['uitgenodigd', 'Uitgenodigd, nog niet ingelogd'], ['geblokkeerd', 'Geblokkeerd'], ['gesloten', 'Gesloten'], ['alle', 'Alle accounts']] },
    ],
    kolommen: [
      { naam: 'Naam', sorteer: 'naam', cel: (g) => link(g.naam, 'gebruiker', g.id, { school: vast.school }) },
      { naam: 'Gebruikersnaam', cel: (g) => g.gebruikersnaam ?? (g.microsoft ? 'Schoolaccount' : '') },
      { naam: 'Rol', sorteer: 'rol', cel: (g) => Beheer.hoofdletter(rolVan(g)) },
      !vast.school && { naam: 'School', sorteer: 'school', cel: (g) => [g.school, g.vestiging].filter(Boolean).join(' · ') },
      vast.school && { naam: 'Vestiging', cel: (g) => g.vestiging },
      { naam: 'Laatst gezien', sorteer: 'gezien', cel: (g) => (g.gezien ? dag(g.gezien) : 'Nog niet') },
      { naam: 'Stand', cel: (g) => stand(...STAND[g.stand]) },
    ].filter(Boolean),
    leeg: 'Er zijn nog geen gebruikers.', leegActie: knop('Nodig iemand uit', 'knop', () => nodigUit(vast.school)),
  });
  pagina('gebruikers', { titel: 'Gebruikers', recht: ['gebruikers'] }, (ctx) => [kop('Gebruikers', { acties: [knop('Nodig iemand uit', 'knop', () => nodigUit(ctx.filter.school)), link('Controleer toegang', 'toegang', null, {}, { class: 'knop lijn' })] }), lijsten.gebruikers(ctx)]);

  // Een keuzelijst voor de school, met daaronder de vestigingen en de klassen van die school
  function schoolVelden(gekozen, { metKlas = false, metAlle = false, vestigingNu = '' } = {}) {
    const school = kies('school', [['', 'Kies een school'], ...schoolkeuzes()], gekozen ?? (Beheer.info.scholen.length === 1 ? Beheer.info.scholen[0].id : ''), { required: true });
    const plek = maak('div', { class: 'formulier' });
    const vul = async () => {
      const v = vestigingen(school.value);
      plek.replaceChildren(...(v.length ? [veld('Vestiging', kies('vestiging', [...(v.length > 1 ? [['', 'Kies een vestiging']] : []), ...v.map((x) => [x.id, x.naam]), ...(metAlle && v.length > 1 ? [['alle', 'Alle vestigingen']] : [])], vestigingNu || (v.length === 1 ? v[0].id : ''), { required: true }))] : []));
      if (metKlas && school.value) { const gekozenSchool = school.value, { rijen } = await haal('klassen', { school: gekozenSchool }); if (gekozenSchool === school.value) plek.append(veld('Klas', kies('klas', [['', 'Nog geen klas'], ...rijen.map((k) => [k.id, `${k.naam} (${k.schooljaar})`])]))); }
    };
    school.addEventListener('change', () => vul().catch(Beheer.toonFout));
    vul().catch(Beheer.toonFout);
    return [veld('School', school), plek];
  }
  lijsten.schoolVelden = schoolVelden;

  function nodigUit(school) {
    formVenster('Iemand uitnodigen', [veld('Naam', invoer('naam', '', { required: true, maxlength: 60 }), 'Bij een leerling is een voornaam met een letter genoeg.'), veld('Rol', kies('rol', [['leerling', 'Leerling'], ['docent', 'Docent']], 'leerling')), schoolVelden(school, { metKlas: true }), veld('Gebruikersnaam', invoer('gebruikersnaam', '', { maxlength: 40, autocapitalize: 'off', spellcheck: 'false' }), 'Laat dit leeg. Dan maakt de server er een.')], 'Maak het account',
      async (g, { nummer }) => { const uit = await stuur('POST', 'gebruikers', g, nummer); Beheer.ververs(); return codes([uit]); }, { uitleg: 'De persoon krijgt een code en kiest daarmee een eigen wachtwoord. English Hub verstuurt nog geen e-mail. Je geeft de code dus zelf.' });
  }

  // ==================== HET GEBRUIKERSDOSSIER ====================

  pagina('gebruiker', { titel: 'Gebruiker', menu: 'gebruikers', recht: ['gebruikers'] }, async (ctx) => {
    const g = await haal(`gebruikers/${ctx.id}`), open = !['geblokkeerd', 'gesloten'].includes(g.stand), zelf = g.id === Beheer.info.ik.id;
    const actie = (soort, tekst, extra = {}, keuzes) => knop(tekst, 'knop lijn', () => doe(soort, { gebruiker: g.id, ...extra }, keuzes));
    const bewerk = () => formVenster('Gegevens wijzigen', [veld('Naam', invoer('naam', g.naam, { required: true, maxlength: 60 })), g.vestigingen.length > 0 && veld('Vestiging', kies('vestiging', g.vestigingen.map((v) => [v.id, v.naam]), g.vestigingId))], 'Opslaan', async (w) => { await stuur('PUT', `gebruikers/${g.id}`, w); meld('Opgeslagen.'); ctx.ververs(); });
    const rol = () => formVenster('Rol wijzigen', [veld('Nieuwe rol op deze school', kies('rol', [['leerling', 'Leerling'], ['docent', 'Docent'], ...(g.mag.heleSchool ? [['schoolbeheerder', 'Schoolbeheerder']] : [])], rolVan(g)))], 'Bekijk de gevolgen', async (w) => { await doe('rol-wijzigen', { gebruiker: g.id, rol: w.rol }); });
    const vervang = async () => { const { rijen } = await haal('gebruikers', { school: g.schoolId, rol: 'docent' }), keuze = rijen.filter((x) => x.id !== g.id && ['actief', 'uitgenodigd'].includes(x.stand)); if (!keuze.length) throw new Beheer.ServerFout(400, { nl: 'Er is geen andere docent op deze school. Nodig eerst iemand uit.' }); formVenster('Docent vervangen', [veld('Wie neemt de klassen over?', kies('naar', keuze.map((x) => [x.id, x.naam])))], 'Bekijk de gevolgen', async ({ naar }) => { await doe('docent-vervangen', { gebruiker: g.id, naar }); }); };
    const herstel = async () => { const uit = await stuur('POST', `gebruikers/${g.id}/herstel`); toonCodes('Nieuwe activatiecode', [uit]); ctx.ververs(); };
    const w = g.werk;
    return [
      kop(g.naam, { terug: ['Alle gebruikers', adres('gebruikers')], onder: `${Beheer.hoofdletter(rolVan(g))} · ${g.school}${g.vestiging ? ` · ${g.vestiging}` : ''}`, acties: link('Controleer toegang', 'toegang', g.id, {}, { class: 'knop' }) }),
      g.stand === 'geblokkeerd' && letOp('Dit account is tijdelijk geblokkeerd. Het werk is bewaard.'),
      maak('div', { class: 'twee breed-smal' },
        maak('div', { class: 'delenkaart' },
          kaart('Account', gegevens([['Stand', stand(...STAND[g.stand])], ['Gebruikersnaam', g.gebruikersnaam], ['Gebruikers-ID', g.id], ['Leerlingnummer', g.kenmerk], ['Inloggen met', g.microsoft ? 'Schoolaccount van Microsoft' : 'Gebruikersnaam en wachtwoord'], ['Laatst gezien', g.gezien ? moment(g.gezien) : 'Nog niet'], ['Nu ingelogd op', tel(g.sessies, 'apparaat', 'apparaten')], ['Open activatiecode', g.code ? `Geldig tot ${moment(g.code)}` : 'Geen'], g.elders.length > 0 && ['Ook schoolbeheerder van', g.elders.join(', ')], g.platform && ['Platform', 'Medewerker van English Hub']]), knop('Wijzig', 'link', bewerk)),
          kaart(g.rol === 'leerling' ? 'Klassen en plaats' : 'Klassen', [g.klassen.length ? tabel('Klassen', ['Klas', 'Schooljaar', 'Stand'], g.klassen.map((k) => [link(k.naam, 'klas', k.id), k.schooljaar, k.archief ? 'Archief' : { lid: 'In de klas', wacht: 'Wacht op toelating', docent: 'Docent' }[k.status]])) : leeg('Deze persoon zit nog niet in een klas.'),
            g.rol === 'leerling' && (g.plaatsen.length ? tabel('Leerlingplaatsen', ['Contract', 'Pakket', 'Sinds'], g.plaatsen.map((p) => [mag('licenties', 'financien', 'schoolzicht') ? link(p.nummer, 'contract', p.id) : p.nummer, p.pakket, dag(p.sinds)])) : uitleg('Deze leerling gebruikt nu geen leerlingplaats.'))]),
          kaart('Gebruik', [gegevens(g.rol === 'leerling' ? [['Begonnen opdrachten', w.totaal], ['Nog bezig', w.bezig], ['Ingeleverd', w.ingeleverd]] : [['Lessen gemaakt', w.lessen], ['Lessen klaargezet', w.klaargezet]]), uitleg('Je ziet hier alleen aantallen. Wat iemand schrijft, blijft privé.')])),
        kaart('Hulp en toegang', [
          g.microsoft ? maak('p', {}, 'Deze persoon logt in met het schoolaccount van Microsoft. Is het wachtwoord kwijt? Dan helpt de ICT-afdeling van de school.') : maak('p', {}, 'Wachtwoord kwijt of nog nooit ingelogd? Geef een nieuwe code. Al het werk blijft staan.'),
          maak('div', { class: 'knoppen onder-elkaar' }, open && !g.microsoft && knop('Geef een nieuwe code', 'knop lijn', herstel), open && !zelf && actie('sessies-intrekken', 'Log overal uit'), open && !zelf && actie('gebruiker-blokkeren', 'Blokkeer tijdelijk'), g.stand === 'geblokkeerd' && actie('gebruiker-deblokkeren', 'Hef de blokkade op'),
            open && !zelf && knop('Wijzig de rol', 'knop lijn', rol), g.rol === 'docent' && knop('Laat iemand de klassen overnemen', 'knop lijn', vervang), !zelf && g.mag.heleSchool && actie('gebruiker-verwijderen', 'Verwijder definitief', {}, { klaar: () => ga('gebruikers') }))])),
    ];
  });

  // ==================== CONTROLEER TOEGANG ====================

  const GROEP = { allebei: 'Docent en leerling', docent: 'Voor docenten', leerling: 'Voor leerlingen' };
  const functiekeuze = (gekozen) => { const vak = maak('select', { name: 'functie', autocomplete: 'off' }, Object.entries(GROEP).map(([voor, naam]) => { const f = Beheer.info.functies.filter((x) => x.voor === voor); return f.length > 0 && maak('optgroup', { label: naam }, f.map((x) => maak('option', { value: x.sleutel }, `${x.naam}${x.nog ? ' (komt later)' : ''}`))); }).filter(Boolean)); vak.value = gekozen ?? 'lezen'; return vak; };
  lijsten.functiekeuze = functiekeuze;
  const STAP = { goed: ['Goed', 'goed'], fout: ['Niet goed', 'fout'], 'let op': ['Let op', 'let'], 'n.v.t.': ['Niet nodig', 'rustig'] };

  pagina('toegang', { titel: 'Controleer toegang', recht: ['gebruikers', 'support'] }, async (ctx) => {
    const functie = ctx.filter.functie ?? 'lezen';
    const uitslag = ctx.id ? await haal(`toegang/${ctx.id}`, { functie }) : null;
    const zoeken = maak('div'), zoekveld = invoer('zoek', '', { type: 'search', maxlength: 80 });
    let klok;
    // Wie alleen support doet, komt hier vanuit een melding. Die kan niet door alle gebruikers zoeken.
    const vind = async () => { const { rijen } = await haal('gebruikers', { zoek: zoekveld.value.trim(), stand: 'alle', school: ctx.filter.school, vestiging: ctx.filter.vestiging }); zoeken.replaceChildren(rijen.length ? maak('ul', { class: 'keuzelijst' }, rijen.slice(0, 8).map((g) => maak('li', {}, knop(maak('span', {}, maak('b', {}, g.naam), maak('span', {}, `${g.gebruikersnaam ?? g.id} · ${rolVan(g)} · ${g.school}`)), '', () => ga('toegang', g.id, { functie: keuze.value }))))) : uitleg('Er is niemand gevonden.')); };
    zoekveld.addEventListener('input', () => { clearTimeout(klok); klok = setTimeout(() => { if (zoekveld.value.trim().length > 1) vind().catch(Beheer.toonFout); else zoeken.replaceChildren(); }, 300); });
    const keuze = functiekeuze(functie);
    keuze.addEventListener('change', () => { if (ctx.id) ga('toegang', ctx.id, { functie: keuze.value }); });
    const u = uitslag;
    return [
      kop('Controleer toegang', { terug: ctx.id && mag('gebruikers') && ['Terug naar het dossier', adres('gebruiker', ctx.id)], onder: 'Zoek uit waarom iemand ergens niet in kan. Er verandert niets als je controleert.' }),
      mag('aanbod') && uitleg('Gaat het om één les, tool of bestand? ', link('Zoek het onderdeel', 'aanbod'), ' en gebruik daar “Controleer toegang voor iemand”.'),
      kaart(null, maak('div', { class: 'formulier' }, mag('gebruikers') ? [veld(ctx.id ? 'Andere gebruiker zoeken' : 'Om wie gaat het?', zoekveld, 'Zoek op naam, gebruikersnaam of gebruikers-ID.'), zoeken] : !ctx.id && uitleg('Open een melding die aan jou is toegewezen. Daar staat de knop “Controleer toegang”.'), veld('Wat lukt er niet?', keuze))),
      u && kaart(`${u.functie}: ${u.gebruiker.gebruikersnaam ?? u.gebruiker.id}`, [
        maak('div', { class: `oorzaak ${u.mag ? 'ja' : 'nee'}`, role: 'status' }, maak('p', {}, stand(u.mag ? 'Deze persoon heeft toegang' : 'Geen toegang', u.mag ? 'goed' : 'fout')), maak('p', {}, u.mag ? `${u.functie} werkt voor deze persoon op ${u.school.naam}. Lukt het toch niet? Laat de persoon uitloggen en opnieuw inloggen.` : maak('b', {}, u.oorzaak.uitleg)), !u.mag && u.oorzaak.oplossing && maak('p', {}, 'Oplossing: ', u.oorzaak.oplossing),
          maak('div', { class: 'knoppen' }, mag('gebruikers') && link('Open het gebruikersdossier', 'gebruiker', u.gebruiker.id, {}, { class: 'knop lijn' }), u.contractId && mag('licenties', 'financien', 'schoolzicht') && link('Open het contract', 'contract', u.contractId, {}, { class: 'knop lijn' }), mag('scholen', 'licenties', 'financien', 'schoolzicht') && maak('a', { class: 'knop lijn', href: `#school/${u.school.id}` }, 'Open de school'))),
        maak('h3', {}, 'Stap voor stap'),
        maak('ol', { class: 'controle' }, u.stappen.map((s) => maak('li', {}, stand(...STAP[s.stand]), maak('div', {}, maak('b', {}, s.naam), maak('p', {}, s.uitleg), s.oplossing && maak('p', {}, maak('b', {}, 'Oplossing: '), s.oplossing))))),
      ]),
      kaart('Zelf kijken wat een docent of leerling ziet', [uitleg('Je ziet een voorbeeld met verzonnen gegevens. Je logt nooit in als een echte leerling of docent. Het voorbeeld telt niet mee bij het gebruik.'), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop lijn', href: 'student.html?voorbeeld=leerling', target: '_blank', rel: 'noopener' }, 'Voorbeeld als leerling'), maak('a', { class: 'knop lijn', href: 'teacher.html?voorbeeld=docent', target: '_blank', rel: 'noopener' }, 'Voorbeeld als docent'))]),
    ];
  });

  // ==================== KLASSEN ====================

  lijsten.klassen = (ctx, vast = {}) => lijst(ctx, {
    pad: 'klassen', titel: 'Klassen', vast, jaar: 'schooljaar', vestiging: !vast.school, zoek: 'Zoek op klas of school', uitvoer: 'klassen',
    filters: [{ naam: 'stand', label: 'Stand', keuzes: [['', 'Open klassen'], ['archief', 'In het archief'], ['alle', 'Alle klassen']] }],
    bulk: [{ naam: 'Zet in het archief', doe: (ids) => doe('klassen-archiveren', { klassen: ids }) }, { naam: 'Naar het nieuwe schooljaar', doe: (ids, rijen) => wissel(rijen) }],
    kolommen: [
      { naam: 'Klas', sorteer: 'naam', cel: (k) => link(k.naam, 'klas', k.id, { school: vast.school }) }, { naam: 'Schooljaar', sorteer: 'schooljaar', cel: (k) => k.schooljaar },
      !vast.school && { naam: 'School', sorteer: 'school', cel: (k) => [k.school, k.vestiging].filter(Boolean).join(' · ') }, vast.school && { naam: 'Vestiging', cel: (k) => k.vestiging },
      { naam: 'Docent', cel: (k) => k.docenten ?? 'Nog geen docent' }, { naam: 'Leerlingen', sorteer: 'leerlingen', rechts: true, cel: (k) => String(k.leerlingen) }, { naam: 'Stand', cel: (k) => stand(k.archief ? 'Archief' : 'Open', k.archief ? 'rustig' : 'goed') },
    ].filter(Boolean),
    leeg: 'Er zijn nog geen klassen.', leegActie: knop('Maak een klas', 'knop', () => nieuweKlas(vast.school)),
  });
  pagina('klassen', { titel: 'Klassen', recht: ['gebruikers'], jaar: true }, (ctx) => [kop('Klassen', { acties: [knop('Maak een klas', 'knop', () => nieuweKlas(ctx.filter.school)), link('Importeer een klassenlijst', 'importeren', null, {}, { class: 'knop lijn' })] }), lijsten.klassen(ctx)]);

  const jaren = () => Beheer.info.schooljaren.map((j) => [j.naam, j.naam]);
  const volgendJaar = () => { const j = Beheer.info.schooljaren, i = j.findIndex((x) => x.naam === Beheer.info.schooljaar); return (j[i + 1] ?? j.at(-1)).naam; };
  function nieuweKlas(school) {
    formVenster('Een klas maken', [veld('Naam van de klas', invoer('naam', '', { required: true, maxlength: 60 })), veld('Schooljaar', kies('schooljaar', jaren(), Beheer.info.schooljaar)), schoolVelden(school)], 'Maak de klas', async (g, { nummer }) => { const { id } = await stuur('POST', 'klassen', g, nummer); meld('De klas is gemaakt.'); ga('klas', id); });
  }

  pagina('klas', { titel: 'Klas', menu: 'klassen', recht: ['gebruikers'] }, async (ctx) => {
    const k = await haal(`klassen/${ctx.id}`), vakjes = new Map();
    const leden = k.leden.filter((l) => l.status === 'lid'), wacht = k.leden.filter((l) => l.status === 'wacht');
    const verplaats = async () => {
      const wie = [...vakjes].filter(([, v]) => v.checked).map(([id]) => id);
      if (!wie.length) throw new Beheer.ServerFout(400, { nl: 'Kies eerst welke leerlingen je wilt verplaatsen.' });
      const { rijen } = await haal('klassen', { school: k.schoolId }), keuze = rijen.filter((x) => x.id !== k.id);
      if (!keuze.length) throw new Beheer.ServerFout(400, { nl: 'Er is geen andere open klas op deze school.' });
      formVenster('Leerlingen verplaatsen', [veld('Naar welke klas?', kies('naar', keuze.map((x) => [x.id, `${x.naam} (${x.schooljaar})`])))], 'Bekijk de gevolgen', async ({ naar }) => { await doe('leerlingen-verplaatsen', { klas: k.id, naar, leerlingen: wie }); });
    };
    return [
      kop(k.naam, { terug: ['Alle klassen', adres('klassen')], onder: [k.schooljaar, k.school, k.vestiging, k.niveau].filter(Boolean).join(' · '), acties: k.archief ? knop('Haal uit het archief', 'knop', () => doe('klas-herstellen', { klas: k.id })) : [knop('Naar het nieuwe schooljaar', 'knop lijn', () => wissel([k])), knop('Zet in het archief', 'knop lijn', () => doe('klassen-archiveren', { klassen: [k.id] }))] }),
      k.archief && letOp('Deze klas staat in het archief. Leerlingen kunnen hier niets meer inleveren. Al het werk is bewaard.'),
      maak('div', { class: 'twee breed-smal' },
        kaart(`Leerlingen (${leden.length})`, [leden.length ? tabel('Leerlingen', ['Kies', 'Naam', 'Gebruikersnaam', 'In de klas sinds', 'Aantal klassen'], leden.map((l) => { const v = maak('input', { type: 'checkbox', autocomplete: 'off', 'aria-label': `Kies ${l.naam}` }); vakjes.set(l.id, v); return [maak('label', { class: 'vinkrij' }, v), link(l.naam, 'gebruiker', l.id), l.gebruikersnaam, dag(l.sinds), l.klassen]; })) : leeg('Er zitten nog geen leerlingen in deze klas.'),
          leden.length > 0 && !k.archief && maak('div', { class: 'knoppen' }, knop('Verplaats de gekozen leerlingen', 'knop lijn', verplaats)), wacht.length > 0 && uitleg(`${tel(wacht.length, 'leerling wacht', 'leerlingen wachten')} nog op toelating door de docent.`)]),
        maak('div', { class: 'delenkaart' },
          kaart('Docenten', k.docenten.length ? maak('ul', { class: 'opsomming' }, k.docenten.map((d) => maak('li', {}, link(d.naam, 'gebruiker', d.id)))) : leeg('Deze klas heeft nog geen docent.')),
          kaart('Klascode', k.uitnodiging ? [maak('p', {}, `Er staat een klascode open tot ${moment(k.uitnodiging)}.`), uitleg('Trek je de code in? Dan kan niemand er meer bij. Wie al in de klas zit, blijft gewoon lid.'), knop('Trek de klascode in', 'knop lijn', async () => { await stuur('POST', `klassen/${k.id}/code-sluiten`); meld('De klascode werkt niet meer. De leerlingen zitten nog in de klas.'); await ctx.ververs(); })] : maak('p', {}, 'Er staat nu geen klascode open. De docent maakt een klascode in de Teacher Hub.')),
          kaart('Lessen', gegevens([['Klaargezette lessen', k.lessen]])))),
    ];
  });

  // ==================== HET NIEUWE SCHOOLJAAR ====================

  function wissel(klassen) {
    if (new Set(klassen.map((k) => k.schoolId)).size > 1) throw new Beheer.ServerFout(400, { nl: 'Kies klassen van één school.' });
    formVenster('Naar het nieuwe schooljaar', [veld('Nieuw schooljaar', kies('jaar', jaren(), volgendJaar())),
      maak('fieldset', { class: 'groepje formulier' }, maak('legend', {}, 'Hoe heten de klassen dan?'), klassen.map((k) => veld(`${k.naam} (${k.schooljaar}) wordt`, invoer(`naam-${k.id}`, k.naam, { required: true, maxlength: 60 })))), vinkje('mee', 'Zet dezelfde leerlingen in de nieuwe klas.', true)], 'Bekijk de gevolgen',
    async (g) => { await doe('schooljaarwissel', { klassen: klassen.map((k) => k.id), jaar: g.jaar, mee: g.mee === 'ja', namen: Object.fromEntries(klassen.map((k) => [k.id, g[`naam-${k.id}`]])) }); }, { uitleg: 'De oude klas gaat naar het archief. Het oude werk blijft daar bij de goede leerling staan.' });
  }
  pagina('schooljaarwissel', { titel: 'Nieuw schooljaar', recht: ['gebruikers'], jaar: true }, (ctx) => [
    kop('Nieuw schooljaar', { onder: 'Zo ga je met je klassen naar het volgende schooljaar.' }),
    kaart(null, maak('ol', { class: 'stappen' }, maak('li', {}, 'Kies bovenaan één school.'), maak('li', {}, 'Zet een vinkje bij de klassen die doorgaan.'), maak('li', {}, 'Kies “Naar het nieuwe schooljaar”. Je geeft de klassen een nieuwe naam.'), maak('li', {}, 'Je ziet eerst wat er gebeurt. Daarna bevestig je het.'))),
    !ctx.filter.school && Beheer.info.scholen.length > 1 && letOp('Je bekijkt nu alle scholen. Kies bovenaan eerst één school.'),
    kaart('Een docent vervangen of een leerling verplaatsen', opsomming([['Een docent vervangen: open het dossier van de docent bij ', link('Gebruikers', 'gebruikers', null, { rol: 'docent' }), ' en kies “Laat iemand de klassen overnemen”.'], 'Een leerling verplaatsen: open de klas, kies de leerlingen en kies “Verplaats de gekozen leerlingen”.', 'Klassen klaarzetten voor nieuwe leerlingen: importeer een klassenlijst.'])),
    lijsten.klassen(ctx),
  ]);

  // ==================== EEN KLASSENLIJST IMPORTEREN ====================

  const VELDEN = { naam: ['Naam', true], kenmerk: ['Leerlingnummer', true], klas: ['Klas', true], gebruikersnaam: ['Gebruikersnaam (niet verplicht)', false] };
  const REGEL = { nieuw: ['Nieuw', 'bezig'], wijziging: ['Wijziging', 'bezig'], gelijk: ['Al goed', 'goed'], fout: ['Klopt niet', 'fout'], gelukt: ['Gelukt', 'goed'], overgeslagen: ['Overgeslagen', 'let'], mislukt: ['Mislukt', 'fout'] };
  pagina('importeren', { titel: 'Klassenlijst importeren', recht: ['gebruikers'] }, (ctx) => {
    const doos = maak('div', { class: 'delenkaart' });
    let bron = null;   // school, vestiging, schooljaar en de tekst uit het bestand
    const bestand = maak('input', { type: 'file', name: 'bestand', accept: '.csv,text/csv', required: true });

    const stap1 = () => doos.replaceChildren(kaart('1. Kies het bestand', [
      maak('p', {}, 'Gebruik een CSV-bestand met de kolommen naam, kenmerk en klas. Het kenmerk is het leerlingnummer van de school. Daaraan herkent de server een leerling. Zo komt niemand er dubbel in.'),
      maak('p', {}, maak('a', { class: 'link', href: '/api/beheer/import/sjabloon', download: true }, icoon('download'), 'Download het sjabloon')),
      formulier([schoolVelden(ctx.filter.school), veld('Schooljaar', kies('schooljaar', jaren(), ctx.filter.schooljaar || Beheer.info.schooljaar)), veld('CSV-bestand', bestand, 'Excel: kies Bestand, Opslaan als, CSV.')], 'Bekijk de lijst', async (g) => {
        const [b] = bestand.files;
        if (!b) throw new Beheer.ServerFout(400, { nl: 'Kies eerst een bestand.' });
        if (b.size > 2e6) throw new Beheer.ServerFout(400, { nl: 'Dit bestand is te groot. Een klassenlijst is kleiner dan 2 MB.' });
        const ruw = await b.arrayBuffer();
        let tekst; try { tekst = new TextDecoder('utf-8', { fatal: true }).decode(ruw); } catch { tekst = new TextDecoder('windows-1252').decode(ruw); }
        bron = { school: g.school, vestiging: g.vestiging, schooljaar: g.schooljaar, tekst, koppeling: {} };
        await stap2();
      }),
    ]));

    async function stap2() {
      const l = await stuur('POST', 'import/kijk', bron);
      const koppel = maak('div', { class: 'velden-rij twee-kolom' }, Object.entries(VELDEN).map(([naam, [tekst]]) => { const k = kies(naam, [['', 'Niet in dit bestand'], ...l.koppen.map((x, i) => [String(i), x || `Kolom ${i + 1}`])], l.kolom[naam] >= 0 ? String(l.kolom[naam]) : ''); k.addEventListener('change', async () => { bron.koppeling = { ...Object.fromEntries(Object.entries(l.kolom).map(([n, w]) => [n, w >= 0 ? w : -1])), [naam]: k.value === '' ? -1 : Number(k.value) }; try { await stap2(); } catch (fout) { Beheer.toonFout(fout); } }); return veld(tekst, k); }));
      const { plaatsen: p, aantal: n } = l, tekort = p.vrij !== null && p.nodig > p.vrij;
      doos.replaceChildren(kaart('2. Kijk of alles klopt', [
        maak('h3', {}, 'Welke kolom is wat?'), koppel,
        maak('h3', {}, 'Dit gaat er gebeuren'),
        gegevens([['School', l.school.naam], ['Schooljaar', l.schooljaar], ['Nieuwe accounts', n.nieuw], ['Wijzigingen', n.wijziging], ['Staat er al goed in', n.gelijk], ['Klopt niet, wordt overgeslagen', n.fout], ['Nieuwe klassen', l.nieuweKlassen.join(', ') || 'Geen'], ['Leerlingplaatsen', p.vrij === null ? 'Geen geldig contract' : `${p.nodig} nodig, ${p.vrij} vrij`]]),
        tekort && letOp(`Er zijn te weinig plaatsen vrij. Je hebt er ${p.nodig} nodig en er zijn er ${p.vrij}. Breid het contract uit of maak plaatsen vrij.`),
        tabel('Regels uit het bestand', ['Regel', 'Naam', 'Klas', 'Leerlingnummer', 'Wat gebeurt er?'], l.rijen.slice(0, 100).map((r) => [r.regel, r.naam, r.klas, r.kenmerk, maak('div', {}, stand(...REGEL[r.stand]), maak('p', {}, r.uitleg))])),
        l.rijen.length > 100 && uitleg(`Je ziet de eerste 100 van de ${l.rijen.length} regels. Alle regels zijn gecontroleerd.`),
        maak('div', { class: 'knoppen' }, knop('Naar de bevestiging', 'knop', () => doe('klassenlijst-importeren', bron, { klaar: stap3 }), { disabled: tekort || !(n.nieuw + n.wijziging) }), knop('Ander bestand', 'knop lijn', stap1)),
      ]));
    }
    // Het verslag. De codes zie je maar één keer.
    function stap3({ verslag, aantal: n, codes: nieuw }) {
      doos.replaceChildren(kaart('3. Verslag', [gegevens([['Gelukt', n.gelukt], ['Stond al goed', n.gelijk], ['Overgeslagen', n.overgeslagen], ['Mislukt', n.mislukt]]),
        n.mislukt > 0 && letOp('Niet alles is gelukt. Je kunt hetzelfde bestand gewoon nog een keer importeren. Wat al goed is, verandert dan niet.'),
        verslag.some((v) => v.stand !== 'gelijk' && v.stand !== 'gelukt') && tabel('Regels die niet zijn verwerkt', ['Regel', 'Stand', 'Uitleg'], verslag.filter((v) => !['gelijk', 'gelukt'].includes(v.stand)).map((v) => [v.regel, stand(...REGEL[v.stand]), v.uitleg])),
        maak('div', { class: 'knoppen' }, nieuw.length > 0 && knop(`Toon ${tel(nieuw.length, 'code', 'codes')}`, 'knop', () => toonCodes('Codes voor de nieuwe leerlingen', nieuw)), link('Naar de klassen', 'klassen', null, { school: bron.school }, { class: 'knop lijn' })), nieuw.length > 0 && letOp('Druk de codes nu af. Als je deze pagina verlaat, kun je ze niet meer zien.')]));
      if (nieuw.length) Beheer.bewaak(() => doos.isConnected);
    }
    stap1();
    return [kop('Klassenlijst importeren', { terug: ['Alle klassen', adres('klassen')], onder: 'Je ziet eerst alles. Er verandert pas iets als je het bevestigt.' }), doos];
  });
})();
