'use strict';

// Beheer: medewerkers en hun rechten, bewaking, privacy en het logboek.
// Alles wat ingrijpt, gaat via "doe": eerst de gevolgen zien, dan een reden, en daarna pas uitvoeren.

(() => {
  const { maak, icoon, knop, haal, stuur, mag, pagina, adres, ga, link, kop, kaart, tabs, gegevens, stand, leeg, uitleg, letOp, opsomming, tabel, veld, invoer, gebied, datumveld, kies, rij, formulier, formVenster, venster, toonCodes, codes, doe, meld, lijst, lijsten, dag, moment, tel, getal, hoofdletter, plusDagen, ServerFout } = Beheer;

  // ==================== MEDEWERKERS ====================

  // Een lijstje rechten, met per recht waar het geldt. "waarde" geeft precies wat de server verwacht.
  function rechtenkiezer(begin, { rechten, functies }, schoolbeheer) {
    let regels = structuredClone(begin);
    const scholen = Beheer.info.scholen, doos = maak('div', { class: 'delenkaart' });
    const alleen = (r) => rechten.find((x) => x.sleutel === r)?.platform;
    function teken(focus) {
      doos.replaceChildren(...regels.map((r, i) => {
        const wat = schoolbeheer ? null : kies(`recht-${i}`, rechten.map((x) => [x.sleutel, x.naam]), r.recht), vast = !schoolbeheer && alleen(r.recht);
        const waar = kies(`school-${i}`, [...(schoolbeheer ? [] : [['*', 'Alle scholen']]), ...scholen.map((s) => [s.id, s.naam])], r.school, { disabled: vast }), s = scholen.find((x) => x.id === r.school);
        const plek = s && s.vestigingen.length > 1 && kies(`vestiging-${i}`, [['*', 'Hele school'], ...s.vestigingen.map((v) => [v.id, v.naam])], r.vestiging);
        wat?.addEventListener('change', () => { r.recht = wat.value; if (alleen(r.recht)) { r.school = '*'; r.vestiging = '*'; } teken(`recht-${i}`); });
        waar.addEventListener('change', () => { r.school = waar.value; r.vestiging = '*'; teken(`school-${i}`); });
        plek && plek.addEventListener('change', () => { r.vestiging = plek.value; });
        return maak('fieldset', { class: 'vraagkaart' }, maak('legend', { class: 'verborgen' }, `Recht ${i + 1}`), rij(wat && veld('Recht', wat), veld(schoolbeheer ? 'School' : 'Waar geldt het?', waar), plek && veld('Vestiging', plek)), !schoolbeheer && maak('p', { class: 'zacht' }, rechten.find((x) => x.sleutel === r.recht).uitleg, vast ? ' Dit recht geldt altijd voor het hele platform.' : ''), maak('div', { class: 'acties' }, knop('Haal weg', 'link', () => { regels.splice(i, 1); teken(); }, { 'aria-label': `Haal recht ${i + 1} weg` })));
      }), regels.length ? '' : uitleg('Er is nog geen recht gekozen.'), knop(schoolbeheer ? 'Nog een school' : 'Recht toevoegen', 'knop lijn', () => { regels.push({ recht: schoolbeheer ? 'schoolbeheerder' : rechten.find((x) => !regels.some((r) => r.recht === x.sleutel))?.sleutel ?? 'scholen', school: schoolbeheer ? scholen[0]?.id : '*', vestiging: '*' }); teken(`${schoolbeheer ? 'school' : 'recht'}-${regels.length - 1}`); }));
      if (focus) doos.querySelector(`[name="${focus}"]`)?.focus();
    }
    teken();
    return { doos, waarde: () => regels.map(({ recht, school, vestiging }) => ({ recht, school, vestiging })), zet: (functie) => { const f = functies.find((x) => x.sleutel === functie); if (f) { regels = f.rechten.map((recht) => ({ recht, school: '*', vestiging: '*' })); teken(); } } };
  }
  const functiekeuze = (d) => [...d.functies.map((f) => [f.sleutel, f.naam]), ['schoolbeheerder', 'Schoolbeheerder van een andere school']];

  pagina('medewerkers', { titel: 'Medewerkers en rechten', recht: ['eigenaar'], school: false }, async (ctx) => {
    const d = await haal('medewerkers'), functienaam = (m) => (m.eigenaar ? 'Eigenaar' : functiekeuze(d).find(([k]) => k === m.functie)?.[1] ?? m.functie), eigenaren = d.medewerkers.filter((m) => m.eigenaar && m.actief).length;
    return [
      kop('Medewerkers en rechten', { onder: 'Alleen een eigenaar ziet deze pagina. Je kunt alles ook gewoon zelf doen.', acties: link('Medewerker toevoegen', 'medewerker', 'nieuw', {}, { class: 'knop' }) }),
      eigenaren < 2 && kaart(null, uitleg('Er is één eigenaar. Raak je je telefoon en je herstelcodes kwijt? Dan kom je er alleen via de server weer in. Een tweede eigenaar voorkomt dat.')),
      kaart('Wie heeft toegang?', tabel('Medewerkers', ['Wie', 'Functie', 'Rechten', 'Tweestapsverificatie', 'Stand', 'Actie'], d.medewerkers.map((m) => [
        maak('div', {}, maak('b', {}, m.naam), maak('p', { class: 'zacht' }, m.gebruikersnaam ?? m.id)), functienaam(m), m.eigenaar ? 'Alles' : m.rechten.length ? maak('ul', { class: 'opsomming' }, m.rechten.map((r) => maak('li', {}, r.naam))) : 'Geen',
        m.functie === 'schoolbeheerder' && !m.eigenaar ? 'Niet verplicht' : stand(m.tweestap ? 'Staat aan' : 'Nog niet ingesteld', m.tweestap ? 'goed' : 'let'), stand(!m.actief ? 'Ingetrokken' : m.binnengeweest ? 'Actief' : 'Uitgenodigd', !m.actief ? 'rustig' : m.binnengeweest ? 'goed' : 'bezig'),
        m.id === Beheer.info.ik.id ? 'Dit ben jij' : link('Bekijken', 'medewerker', m.id, {}, { 'aria-label': `${m.naam} bekijken` })]))),
      kaart('Wat betekent elk recht?', tabel('Rechten', ['Recht', 'Wat mag je dan?', 'Te beperken tot één school'], d.rechten.map((r) => [r.naam, r.uitleg, r.platform ? 'Nee' : 'Ja']))),
    ].filter(Boolean);
  });

  pagina('medewerker', { titel: 'Medewerker', menu: 'medewerkers', recht: ['eigenaar'], school: false }, async (ctx) => {
    const d = await haal('medewerkers');
    if (ctx.id === 'nieuw') return nieuweMedewerker(d);
    const m = d.medewerkers.find((x) => x.id === ctx.id);
    if (!m) throw new ServerFout(404, { nl: 'Deze medewerker bestaat niet meer.' });
    const zelf = m.id === Beheer.info.ik.id, alleenSchool = m.functie === 'schoolbeheerder', kiezer = rechtenkiezer(m.rechten, d, alleenSchool), functie = kies('functie', alleenSchool ? functiekeuze(d).slice(-1) : functiekeuze(d).slice(0, -1), m.functie);
    return [
      kop(m.naam, { terug: ['Alle medewerkers', adres('medewerkers')], onder: [m.eigenaar ? 'Eigenaar' : 'Medewerker', m.gebruikersnaam && `gebruikersnaam ${m.gebruikersnaam}`, m.school && `docent bij ${m.school}`].filter(Boolean).join(' · ') }),
      m.eigenaar ? kaart('Rechten', uitleg('Een eigenaar mag alles. Rechten kies je pas als iemand geen eigenaar is.')) : kaart('Rechten', formulier([veld('Functie', functie), kiezer.doos], 'Bekijk wat er verandert', async (g) => { await doe('medewerker-rechten', { gebruiker: m.id, functie: g.functie, rechten: kiezer.waarde() }); })),
      kaart('Toegang', [gegevens([['Tweestapsverificatie', m.tweestap ? 'Staat aan' : 'Nog niet ingesteld'], ['Nu ingelogd op', tel(m.sessies, 'apparaat', 'apparaten')], ['Stand', m.actief ? 'Heeft toegang' : 'Ingetrokken']]),
        !zelf && maak('div', { class: 'knoppen' }, m.actief && !m.binnengeweest && knop('Nieuwe activatiecode', 'knop lijn', async () => { const uit = await stuur('POST', `medewerkers/${m.id}/code`); toonCodes('Nieuwe activatiecode', [uit]); }),
          m.actief && !m.eigenaar && !alleenSchool && knop('Maak ook eigenaar', 'knop lijn', () => doe('eigendom-geven', { gebruiker: m.id, houd: true })), m.actief && !alleenSchool && knop('Draag het eigendom over', 'knop lijn', () => doe('eigendom-geven', { gebruiker: m.id, houd: false }, { klaar: () => location.reload() })),
          (m.actief || m.rechten.length > 0) && knop('Trek alle toegang in', 'knop lijn', () => doe('medewerker-stoppen', { gebruiker: m.id }))), zelf && uitleg('Je eigen rechten kun je hier niet veranderen.')]),
    ];
  });
  function nieuweMedewerker(d) {
    const functie = kies('functie', functiekeuze(d), 'beheerder'), vak = maak('div'), soort = kies('soort', [['nieuw', 'Een nieuw account'], ['bestaand', 'Iemand die al een account heeft']]), wievak = maak('div');
    let kiezer;
    const tekenRechten = () => { const s = functie.value === 'schoolbeheerder'; kiezer = rechtenkiezer(s ? [{ recht: 'schoolbeheerder', school: Beheer.info.scholen[0]?.id, vestiging: '*' }] : [], d, s); if (!s) kiezer.zet(functie.value); vak.replaceChildren(kiezer.doos); };
    const tekenWie = () => wievak.replaceChildren(soort.value === 'nieuw' ? rij(veld('Naam', invoer('naam', '', { required: true, maxlength: 60 })), veld('Gebruikersnaam', invoer('gebruikersnaam', '', { required: true, maxlength: 40, spellcheck: 'false', autocapitalize: 'none' }), 'Kleine letters, cijfers en punten.')) : veld('Gebruikersnaam van het account', invoer('gebruikersnaam', '', { required: true, maxlength: 40, spellcheck: 'false', autocapitalize: 'none' }), 'Vraag deze naam aan de persoon zelf. Het account en het werk daarin blijven gelijk.'));
    functie.addEventListener('change', tekenRechten);
    soort.addEventListener('change', tekenWie);
    tekenRechten(); tekenWie();
    return [kop('Medewerker toevoegen', { terug: ['Alle medewerkers', adres('medewerkers')], onder: 'Iemand kan docent zijn bij de ene school en beheerder bij een andere.' }),
      kaart(null, formulier([veld('Voor wie?', soort), wievak, veld('Functie', functie, 'De functie zet de rechten klaar. Je kunt ze daarna aanpassen.'), vak], 'Bekijk wat er verandert', async (g) => {
        const wie = g.soort === 'bestaand' ? { gebruiker: (await haal('medewerkers-zoeken', { naam: g.gebruikersnaam })).id } : { naam: g.naam, gebruikersnaam: g.gebruikersnaam };
        await doe('medewerker-uitnodigen', { ...wie, functie: g.functie, rechten: kiezer.waarde() }, { klaar: () => {}, uitslag: (uit) => [uit.code ? codes([uit]) : maak('p', {}, 'De rechten zijn gegeven. Ze gelden meteen.'), maak('div', { class: 'knoppen' }, link('Naar alle medewerkers', 'medewerkers', null, {}, { class: 'knop' }))] });
      }))];
  }

  // ==================== BEWAKING EN TAKEN ====================

  const HSTAND = { goed: 'goed', 'let op': 'let', fout: 'fout', onbekend: 'rustig', 'niet gekoppeld': 'rustig' };
  const TSTAND = { gelukt: ['Gelukt', 'goed'], mislukt: ['Mislukt', 'fout'], bezig: ['Bezig', 'bezig'] };
  const start = (ctx, soort) => async () => { const uit = await stuur('POST', 'taken', { soort }); if (!uit.goed) throw new ServerFout(400, { nl: uit.melding }); meld(uit.melding); await ctx.ververs(); };
  pagina('bewaking', { titel: 'Bewaking en taken', recht: ['instellingen'], school: false }, async (ctx) => {
    const s = await haal('systeem');
    return [
      kop('Bewaking en taken', { onder: 'We laten alleen zien wat de server echt weet.', acties: link('Mislukte taken', 'taken', null, { stand: 'mislukt' }, { class: 'knop lijn' }) }),
      kaart('Hoe gaat het nu?', tabel('Onderdelen', ['Onderdeel', 'Stand', 'Uitleg'], s.onderdelen.map((o) => [o.naam, stand(o.stand, HSTAND[o.stand]), o.uitleg]))),
      kaart('Taken die je veilig kunt herhalen', tabel('Taken', ['Taak', 'Laatste keer', 'Actie'], s.taken.map((t) => [maak('div', {}, maak('b', {}, t.naam), maak('p', { class: 'zacht' }, t.uitleg)), t.laatste ? maak('div', {}, stand(...TSTAND[t.laatste.status]), maak('p', {}, `${moment(t.laatste.op)}. ${t.laatste.melding}`)) : 'Nog nooit gedaan', knop('Doe dit nu', 'knop lijn', start(ctx, t.soort), { 'aria-label': `${t.naam}: doe dit nu` })])), link('Alle taken', 'taken')),
      kaart('Back-ups', [s.kopieen.length ? tabel('Back-ups', ['Bestand', 'Gemaakt', 'Grootte'], s.kopieen.map((k) => [k.naam, moment(k.tijd), `${getal(Math.max(1, Math.round(k.grootte / 1024)))} kB`])) : leeg('Er is nog geen back-up.'), s.map && maak('p', {}, 'De back-ups staan in de map ', maak('span', { class: 'code' }, s.map), '.'),
        maak('details', {}, maak('summary', {}, 'Zo zet je een back-up terug'), maak('ol', { class: 'opsomming' }, ['Oefen eerst in de testomgeving. Oefen nooit met echte gegevens.', 'Sluit het venster van de server. Dan stopt hij.', 'Maak een kopie van de map met gegevens. Zo kun je altijd terug.', 'Volg de stappen in de beheerdershandleiding, bij “Een back-up terugzetten”.', 'Start de server weer, en klik hier op “Laatste back-up nakijken” en “Logboek narekenen”.'].map((r) => maak('li', {}, r))), uitleg('Dit kan bewust niet met een knop. Een back-up terugzetten vervangt namelijk alles wat er daarna is gemaakt.'))]),
      kaart('Koppelingen', maak('ul', { class: 'opsomming' }, s.koppelingen.map((k) => maak('li', {}, `${k.naam}: `, stand(k.stand, HSTAND[k.stand])))), link('Uitleg per koppeling', 'koppelingen')),
    ];
  });
  pagina('taken', { titel: 'Taken', menu: 'bewaking', recht: ['instellingen'], school: false }, (ctx) => [
    kop('Taken', { terug: ['Bewaking en taken', adres('bewaking')], onder: 'Een mislukte taak verdwijnt uit deze lijst als dezelfde taak later wel lukt.' }),
    lijst(ctx, { pad: 'taken', titel: 'Taken', school: false, zoek: 'Zoek in de uitleg', filters: [{ naam: 'stand', label: 'Laat zien', keuzes: [['', 'Alle taken'], ['mislukt', 'Mislukt en nog niet opgelost']] }],
      kolommen: [{ naam: 'Taak', sorteer: 'soort', cel: (t) => t.naam }, { naam: 'Stand', cel: (t) => stand(...TSTAND[t.status]) }, { naam: 'Wat gebeurde er?', cel: (t) => t.melding }, { naam: 'Wanneer', sorteer: 'gemaakt', cel: (t) => moment(t.gemaakt) }, { naam: 'Door', cel: (t) => t.door }, { naam: 'Actie', cel: (t) => (t.soort === 'downloads' ? link('Bekijk de lijst', 'downloads-controle') : t.herhaal ? knop('Doe opnieuw', 'link', start(ctx, t.soort), { 'aria-label': `${t.naam} opnieuw doen` }) : 'Alleen bekijken') }],
      leeg: 'Er zijn nog geen taken gedaan.' }),
  ]);
  pagina('downloads-controle', { titel: 'Downloads controleren', menu: 'bewaking', recht: ['instellingen'], school: false }, async (ctx) => {
    const { rijen } = await haal('taken', { soort: 'downloads' }), t = rijen[0], kapot = t?.uitkomst?.kapot;
    return [
      kop('Downloads controleren', { terug: ['Bewaking en taken', adres('bewaking')], onder: t ? `Laatste controle: ${moment(t.klaar ?? t.gemaakt)}.` : 'Er is nog geen controle gedaan.', acties: knop('Controleer nu', 'knop', async () => { const uit = await stuur('POST', 'taken', { soort: 'downloads' }); meld(uit.melding); await ctx.ververs(); }) }),
      kaart('Uitkomst', !t ? leeg('We weten nog niet of alle downloads werken. Klik op “Controleer nu”.') : !kapot ? letOp(t.melding) : kapot.length ? [letOp(t.melding), tabel('Kapotte downloads', ['Bestand', 'Wat is er mis?'], kapot.map((k) => [k.bestand ? link(k.naam, 'bestand', k.bestand) : k.naam, k.waarom]))] : maak('p', {}, stand('Alles werkt', 'goed'), ` ${t.melding}`)),
    ];
  });

  // ==================== PRIVACY ====================

  const SOORT = { inzage: 'Inzage', correctie: 'Correctie', export: 'Export', verwijdering: 'Verwijdering' };
  const PSTAND = { nieuw: ['Nieuw', 'let'], bezig: ['In behandeling', 'bezig'], afgerond: ['Afgerond', 'goed'], afgewezen: ['Afgewezen', 'rustig'] };
  const nieuwVerzoek = (ctx) => formVenster('Privacyverzoek vastleggen', [veld('School', Beheer.kiesSchool('school', ctx.filter.school)), rij(veld('Wat wordt er gevraagd?', kies('soort', Object.entries(SOORT))), veld('Uiterlijk klaar op', datumveld('uiterlijk', plusDagen(Beheer.info.vandaag, 28), { required: true }))), veld('Gebruikers-ID', invoer('gebruiker', '', { maxlength: 80, spellcheck: 'false' }), 'Je vindt dit bij de gebruiker. Schrijf hier geen naam op.'), veld('Toelichting', gebied('toelichting', '', { rows: 3, maxlength: 1000 }), 'Hoe kwam het verzoek binnen? Heb je gecontroleerd wie het is?')], 'Leg vast', async (g, { nummer }) => { const { id } = await stuur('POST', 'privacy', g, nummer); ga('privacyverzoek', id); });
  pagina('privacy', { titel: 'Privacyverzoeken', recht: ['logboek'] }, (ctx) => [
    kop('Privacyverzoeken', { onder: 'Verzoeken om inzage, correctie, export of verwijdering.', acties: knop('Verzoek vastleggen', 'knop', () => nieuwVerzoek(ctx)) }),
    kaart(null, uitleg('Dit helpt je om verzoeken netjes af te handelen. Het is geen bewijs dat alles volgens de AVG gaat. Laat dat nakijken door iemand die er verstand van heeft.')),
    lijst(ctx, { pad: 'privacy', titel: 'Privacyverzoeken', zoek: 'Zoek op nummer, school of gebruikers-ID', filters: [{ naam: 'status', label: 'Status', keuzes: [['', 'Nog niet klaar'], ...Object.entries(PSTAND).map(([k, [n]]) => [k, n]), ['alle', 'Alles']] }],
      kolommen: [{ naam: 'Nummer', cel: (v) => link(v.nummer, 'privacyverzoek', v.id) }, { naam: 'Soort', cel: (v) => SOORT[v.soort] }, { naam: 'School', cel: (v) => v.school }, { naam: 'Uiterlijk klaar op', sorteer: 'uiterlijk', cel: (v) => maak('div', {}, dag(v.uiterlijk), ['nieuw', 'bezig'].includes(v.status) && v.uiterlijk < Beheer.info.vandaag && maak('p', {}, stand('Te laat', 'fout'))) }, { naam: 'Status', cel: (v) => stand(...PSTAND[v.status]) }],
      leeg: 'Er zijn geen open verzoeken.' }),
  ]);
  pagina('privacyverzoek', { titel: 'Privacyverzoek', menu: 'privacy', recht: ['logboek'], school: false }, async (ctx) => {
    const { rijen: [v] } = await haal('privacy', { id: ctx.id, status: 'alle' });
    if (!v) throw new ServerFout(404, { nl: 'Dit verzoek bestaat niet, of je hebt er geen toegang toe.' });
    const open = ['nieuw', 'bezig'].includes(v.status);
    const stap = { inzage: () => knop('Maak het bestand met alle gegevens', 'knop', () => doe('gegevens-exporteren', { gebruiker: v.gebruiker }, { klaar: () => {}, uitslag: (uit) => Beheer.downloadvak(uit.download) })), correctie: () => mag('gebruikers') && link('Naar het gebruikersdossier', 'gebruiker', v.gebruiker, {}, { class: 'knop' }), verwijdering: () => mag('gebruikers') && knop('Bekijk wat er weggaat', 'knop', () => doe('gebruiker-verwijderen', { gebruiker: v.gebruiker })) };
    stap.export = stap.inzage;
    return [
      kop(`${v.nummer}: ${SOORT[v.soort].toLowerCase()}`, { terug: ['Alle verzoeken', adres('privacy')], onder: [stand(...PSTAND[v.status]), ` Uiterlijk klaar op ${dag(v.uiterlijk)}`] }),
      kaart('Het verzoek', gegevens([['School', link(v.school, 'school', v.schoolId)], ['Gebruikers-ID', v.gebruiker && (v.bestaat && mag('gebruikers') ? link(v.gebruiker, 'gebruiker', v.gebruiker) : `${v.gebruiker}${v.bestaat ? '' : ' (account is verwijderd)'}`)], ['Toelichting', v.toelichting]])),
      open && kaart('Uitvoeren', [v.gebruiker ? (v.bestaat ? stap[v.soort]() : uitleg('Dit account bestaat niet meer.')) : letOp('Er staat geen gebruikers-ID bij dit verzoek. Je kunt het alleen met de hand afhandelen.'), v.soort === 'verwijdering' && uitleg('Verwijderen is voorgoed. Misschien past blokkeren of archiveren beter. Daarbij blijft alles bewaard.')]),
      kaart(open ? 'Afronden' : 'Uitkomst', open ? formulier([veld('Status', kies('status', Object.entries(PSTAND).map(([k, [n]]) => [k, n]), v.status)), veld('Wat heb je gedaan?', gebied('uitkomst', v.uitkomst, { rows: 3, maxlength: 1000 }), 'Verplicht als je het verzoek afrondt of afwijst.')], 'Opslaan', async (g) => { await stuur('PUT', `privacy/${v.id}`, { ...g, revisie: v.revisie }); meld('Het verzoek is bijgewerkt.'); await ctx.ververs(); }) : maak('p', {}, v.uitkomst || 'Er is geen uitkomst opgeschreven.')),
    ].filter(Boolean);
  });
  const ASTAND = { geen: ['Nog niets geregeld', 'let'], gestuurd: ['Verstuurd', 'bezig'], getekend: ['Getekend', 'goed'] };
  const afspraakVenster = (a, ctx) => formVenster(`Afspraken met ${a.naam}`, [rij(veld('Verwerkersovereenkomst', kies('status', Object.entries(ASTAND).map(([k, [n]]) => [k, n]), a.status)), veld('Getekend op', datumveld('getekend', a.getekend), 'Alleen invullen als hij getekend is.')), veld('Kenmerk', invoer('kenmerk', a.kenmerk, { maxlength: 120 }), 'Bijvoorbeeld het nummer van het document.'), veld('Andere afspraken', gebied('afspraken', a.afspraken, { rows: 3, maxlength: 1000 }))], 'Opslaan', async (g) => { await stuur('PUT', `afspraken/${a.id}`, { ...g, revisie: a.revisie }); meld('De afspraken zijn opgeslagen.'); await ctx.ververs(); });
  pagina('afspraken', { titel: 'Afspraken met scholen', recht: ['logboek'] }, (ctx) => [
    kop('Afspraken met scholen', { onder: 'De verwerkersovereenkomst en de bewaartermijn per school.' }),
    lijst(ctx, { pad: 'afspraken', titel: 'Afspraken', zoek: 'Zoek op school', filters: [{ naam: 'stand', label: 'Overeenkomst', keuzes: [['', 'Alles'], ...Object.entries(ASTAND).map(([k, [n]]) => [k, n])] }],
      kolommen: [{ naam: 'School', sorteer: 'naam', cel: (a) => link(a.naam, 'school', a.id) }, { naam: 'Overeenkomst', cel: (a) => maak('div', {}, stand(...ASTAND[a.status]), a.getekend && maak('p', {}, `Op ${dag(a.getekend)}`)) }, { naam: 'Kenmerk', cel: (a) => a.kenmerk }, { naam: 'Werk bewaren', cel: (a) => (a.maanden ? tel(a.maanden, 'maand', 'maanden') : 'Nog geen termijn gekozen') }, { naam: 'Ouder dan de termijn', cel: (a) => (typeof a.oud === 'number' ? tel(a.oud, 'opdracht', 'opdrachten') : a.oud?.aantal !== undefined ? tel(a.oud.aantal, 'opdracht', 'opdrachten') : 'Onbekend') }, { naam: 'Actie', cel: (a) => knop('Aanpassen', 'link', () => afspraakVenster(a, ctx), { 'aria-label': `Afspraken met ${a.naam} aanpassen` }) }],
      leeg: 'Er zijn nog geen scholen.' }),
  ]);

  // Inzage bij uitzondering: kort, met een doel, en alles komt in het logboek
  pagina('inzage', { titel: 'Inzage bij uitzondering', menu: 'meldingen', recht: ['logboek'], school: false }, async (ctx) => {
    const i = await haal(`inzage/${ctx.id}`);
    setTimeout(() => ctx.nogHier() && ctx.ververs(), Math.max(1000, Math.min(i.verloopt - Date.now() + 500, 3600000)));
    const tekst = (w) => { const x = typeof w === 'string' ? JSON.parse(w) : w; return !x ? 'Dit werk is nog een concept. Dat blijft privé.' : x.tekst ?? (Object.values(x.antwoorden ?? {}).map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(', ') || 'Geen antwoorden'); };
    return [
      kop('Inzage bij uitzondering', { onder: `Melding ${i.ticket}, gebruiker ${i.gebruiker}` }),
      letOp(`Je bekijkt werk van één persoon. Dit stopt om ${moment(i.verloopt)}. Doel: ${i.doel}`),
      kaart('Werk', i.werk.length ? i.werk.map((w) => maak('details', {}, maak('summary', {}, `${w.titel}, Version ${w.nummer}: ${w.status}`), maak('p', { class: 'zacht' }, w.ingeleverd ? `Ingeleverd op ${moment(w.ingeleverd)}` : `Opgeslagen op ${moment(w.opgeslagen)}`), maak('p', { class: 'logregel', lang: 'en' }, tekst(w.werk)))) : leeg('Er is geen werk.')),
    ];
  });

  // ==================== HET LOGBOEK ====================

  const waarden = (o) => (o ? Object.entries(o).filter(([, w]) => w !== null && w !== '').map(([k, w]) => `${k}: ${Array.isArray(w) ? w.map((x) => (typeof x === 'object' ? JSON.stringify(x) : x)).join(', ') : typeof w === 'object' ? JSON.stringify(w) : w}`) : []);
  lijsten.logboek = (ctx, pad = 'logboek') => {
    const los = pad === 'logboek';
    return lijst(ctx, { pad, titel: 'Logboek', zoek: 'Zoek op handeling, reden, persoon of nummer', school: los, jaar: null, uitvoer: los ? 'logboek' : null, sleutel: (r) => r.nr,
      filters: [{ naam: 'resultaat', label: 'Resultaat', keuzes: [['', 'Alles'], ['gelukt', 'Gelukt'], ['mislukt', 'Mislukt']] }], extra: { vanaf: 'Vanaf', tot: 'Tot en met' },
      kolommen: [{ naam: 'Wanneer', sorteer: 'op', cel: (r) => maak('div', {}, moment(r.op), maak('p', { class: 'zacht' }, `Regel ${getal(r.nr)}`)) }, { naam: 'Wie', cel: (r) => r.wie }, { naam: 'Handeling', sorteer: 'handeling', cel: (r) => hoofdletter(r.handeling) }, los && { naam: 'School', sorteer: 'school', cel: (r) => r.school ?? 'Hele platform' }, { naam: 'Reden', cel: (r) => r.reden }, { naam: 'Resultaat', cel: (r) => stand(r.resultaat, r.resultaat === 'gelukt' ? 'goed' : 'fout') },
        { naam: 'Wat veranderde er?', cel: (r) => { const a = waarden(r.voor), b = waarden(r.na); return a.length + b.length + (r.object ? 1 : 0) ? maak('details', {}, maak('summary', {}, 'Bekijk'), a.length > 0 && [maak('b', {}, 'Voor'), maak('p', { class: 'logregel' }, a.join('\n'))], b.length > 0 && [maak('b', {}, 'Na'), maak('p', { class: 'logregel' }, b.join('\n'))], r.object && maak('p', { class: 'zacht' }, `Nummer: ${r.object}`)) : '–'; } }].filter(Boolean),
      leeg: 'Er staat nog niets in het logboek.' });
  };
  pagina('logboek', { titel: 'Logboek', recht: ['logboek'] }, (ctx) => {
    const van = datumveld('vanaf', ctx.filter.vanaf), tot = datumveld('tot', ctx.filter.tot);
    for (const [naam, vak] of [['vanaf', van], ['tot', tot]]) vak.addEventListener('change', () => { const f = { ...ctx.filter }; delete f.blad; if (vak.value) f[naam] = vak.value; else delete f[naam]; ctx.zet(f); ctx.ververs(); });
    return [
      kop('Logboek', { onder: 'Wie deed wat, bij welke school, waarom, en is het gelukt? Niemand kan een regel veranderen of weghalen.', acties: mag('instellingen') && knop('Controleer of het klopt', 'knop lijn', async () => { const uit = await stuur('POST', 'taken', { soort: 'logboek-narekenen' }); if (!uit.goed) throw new ServerFout(400, { nl: uit.melding }); meld(uit.melding); }) }),
      kaart('Periode', rij(veld('Vanaf', van), veld('Tot en met', tot))),
      lijsten.logboek(ctx),
    ];
  });
})();
