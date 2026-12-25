'use strict';

// Beheer: van aanvraag naar pilot, offerte en contract.
// Offerte, contract, toegang, factuur en betaling hebben elk een eigen status. Een contract kan dus actief zijn terwijl de factuur nog openstaat.

(() => {
  const { maak, icoon, knop, haal, stuur, mag, pagina, adres, ga, link, kop, kaart, tabs, gegevens, stand, leeg, uitleg, letOp, opsomming, tabel, veld, invoer, gebied, datumveld, getalveld, kies, vinkje, rij, formulier, formVenster, doe, meld, lijst, lijsten, geld, dag, moment, tel, plusDagen, hoofdletter, getal } = Beheer;

  const SOORT = { pilot: 'Pilot', offerte: 'Offerte', uitbreiding: 'Uitbreiding', vraag: 'Vraag' };
  const STATUS = { nieuw: ['Nieuw', 'let'], bezig: ['Bezig', 'bezig'], wacht: ['Wacht op de school', 'bezig'], afgehandeld: ['Afgehandeld', 'goed'], afgewezen: ['Afgewezen', 'rustig'] };
  const pakketnaam = (sleutel) => Beheer.info.pakketten.find(([p]) => p === sleutel)?.[1] ?? '';
  const VERKOOP = ['financien', 'licenties'];
  const vandaag = () => Beheer.info.vandaag;

  // ==================== AANVRAGEN ====================

  pagina('aanvragen', { titel: 'Aanvragen', recht: VERKOOP }, (ctx) => [
    kop('Aanvragen', { acties: knop('Zelf een aanvraag invoeren', 'knop', nieuweAanvraag), onder: 'Aanvragen van de website, en aanvragen die je zelf invoert.' }),
    lijst(ctx, {
      pad: 'aanvragen', titel: 'Aanvragen', zoek: 'Zoek op nummer, school, contactpersoon of plaats', uitvoer: mag('financien') && 'aanvragen',
      filters: [{ naam: 'status', label: 'Status', keuzes: [['', 'Nog niet klaar'], ...Object.entries(STATUS).map(([k, [w]]) => [k, w]), ['alle', 'Alle aanvragen']] }, { naam: 'soort', label: 'Soort', keuzes: [['', 'Alle soorten'], ...Object.entries(SOORT)] }],
      kolommen: [{ naam: 'Nummer', sorteer: 'nummer', cel: (a) => link(a.nummer, 'aanvraag', a.id) }, { naam: 'School', sorteer: 'school', cel: (a) => [a.schoolNaam, a.plaats].filter(Boolean).join(', ') }, { naam: 'Contactpersoon', cel: (a) => a.contact },
        { naam: 'Gaat over', cel: (a) => [SOORT[a.soort], a.leerlingen && `${a.leerlingen} leerlingen`, a.pakket && pakketnaam(a.pakket)].filter(Boolean).join(', ') }, { naam: 'Volgende actie', cel: (a) => [a.actie, a.vervolg && ` (${dag(a.vervolg)})`].filter(Boolean).join('') }, { naam: 'Wie doet het', cel: (a) => a.behandelaar ?? 'Nog niemand' }, { naam: 'Status', cel: (a) => stand(...STATUS[a.status]) }],
      leeg: 'Er zijn geen open aanvragen.',
    }),
  ]);
  function nieuweAanvraag() {
    formVenster('Aanvraag invoeren', [veld('Soort', kies('soort', [['pilot', 'Pilot'], ['offerte', 'Offerte'], ['vraag', 'Vraag']], 'offerte')), rij(veld('Naam van de school', invoer('school', '', { required: true, maxlength: 80 })), veld('Plaats', invoer('plaats', '', { maxlength: 60 }))), veld('Contactpersoon', invoer('naam', '', { required: true, maxlength: 80 })), rij(veld('E-mailadres', invoer('email', '', { type: 'email' })), veld('Telefoon', invoer('telefoon', '', { type: 'tel', maxlength: 40 }))),
      rij(veld('Aantal leerlingen', getalveld('leerlingen', '', { min: 1 })), veld('Pakket', kies('pakket', [['', 'Nog niet bekend'], ...Beheer.info.pakketten]))), veld('Opmerking', gebied('bericht', '', { maxlength: 1500 }))], 'Voer in', async (g, { nummer }) => { const { id } = await stuur('POST', 'aanvragen', g, nummer); meld('De aanvraag staat erin.'); ga('aanvraag', id); });
  }

  pagina('aanvraag', { titel: 'Aanvraag', menu: 'aanvragen', recht: VERKOOP }, async (ctx) => {
    const a = await haal(`aanvragen/${ctx.id}`);
    const bewaar = (w) => stuur('PUT', `aanvragen/${a.id}`, { status: a.status, behandelaar: a.behandelaarId, actie: a.actie, vervolg: a.vervolg, school: a.schoolId, revisie: a.revisie, ...w });
    const koppel = async (school) => { await bewaar({ school }); meld('De school is gekoppeld.'); await ctx.ververs(); };
    const maakSchool = () => lijsten.nieuweSchool({ naam: a.schoolNaam, plaats: a.plaats }, koppel);
    const kiesSchool = () => formVenster('Kies een school', [veld('School', Beheer.kiesSchool())], 'Koppel', async ({ school }) => { await koppel(school); });
    const neemContact = async () => { await stuur('POST', `scholen/${a.schoolId}/contactpersonen`, { naam: a.contact.naam, email: a.contact.email, telefoon: a.contact.telefoon, functie: '' }); meld('De contactpersoon staat bij de school.'); await ctx.ververs(); };
    const stap = (titel, klaar, ...rest) => maak('li', {}, maak('div', {}, maak('b', {}, titel), klaar && maak('span', {}, ' ', stand('Klaar', 'goed'))), rest);
    return [
      kop(`${a.nummer}: ${a.schoolNaam}`, { terug: ['Alle aanvragen', adres('aanvragen')], onder: `${SOORT[a.soort]} · binnen op ${dag(a.gemaakt)} · ${a.bron === 'website' ? 'via de website' : a.bron === 'schoolbeheerder' ? 'van de schoolbeheerder' : 'zelf ingevoerd'}` }),
      maak('div', { class: 'twee breed-smal' },
        maak('div', { class: 'delenkaart' },
          kaart('De vraag', [gegevens([['Contactpersoon', a.contact.naam], ['E-mailadres', a.contact.email && maak('a', { href: `mailto:${a.contact.email}` }, a.contact.email)], ['Telefoon', a.contact.telefoon], ['Plaats', a.plaats], ['Aantal leerlingen', a.leerlingen], ['Pakket', a.pakket && pakketnaam(a.pakket)]]), a.bericht && maak('blockquote', { class: 'bericht' }, maak('p', {}, 'Bericht'), maak('p', {}, a.bericht))]),
          kaart('Zo handel je dit af', maak('ol', { class: 'stappen' },
            stap('Koppel een school', a.school, a.school ? maak('p', {}, maak('a', { href: `#school/${a.schoolId}` }, a.school)) : [a.lijken.length > 0 && [maak('p', {}, 'Deze scholen lijken erop. Is het dezelfde?'), a.lijken.map((l) => maak('div', { class: 'keuzeblok' }, maak('b', {}, `${l.naam}${l.plaats ? `, ${l.plaats}` : ''}`), maak('p', {}, `Hetzelfde: ${l.overeen.join(', ')}. Anders: ${l.anders.join(', ') || 'niets'}.`), knop('Ja, dit is de school', 'knop lijn', () => koppel(l.id))))], maak('div', { class: 'knoppen' }, Beheer.info.mag.scholen === 'alles' && knop('Maak een nieuwe school', 'knop', maakSchool), knop('Kies uit de lijst', 'knop lijn', kiesSchool))]),
            stap('Leg de contactpersoon vast', false, a.schoolId ? knop(`Zet ${a.contact.naam} bij de school`, 'link', neemContact) : uitleg('Koppel eerst een school.')),
            stap(a.soort === 'pilot' ? 'Maak de pilot' : a.soort === 'uitbreiding' ? 'Breid het contract uit' : 'Maak een offerte of een pilot', a.offertes.length + a.contracten.length > 0,
              a.offertes.map((o) => maak('p', {}, link(`${o.nummer}, versie ${o.versie}`, 'offerte', o.id), ` · ${o.stand ?? o.status}`)), a.contracten.map((c) => maak('p', {}, link(c.nummer, 'contract', c.id), ` · ${c.stand ?? c.status}`)),
              a.schoolId ? maak('div', { class: 'knoppen' }, link('Pilot voorbereiden', 'pilot', null, { school: a.schoolId, aanvraag: a.id }, { class: `knop${a.soort === 'pilot' ? '' : ' lijn'}` }), mag('financien') && link('Offerte voorbereiden', 'offerte', 'nieuw', { school: a.schoolId, aanvraag: a.id }, { class: `knop${a.soort === 'pilot' ? ' lijn' : ''}` })) : uitleg('Koppel eerst een school.'))))),
        kaart('Stand van zaken', formulier([veld('Status', kies('status', Object.entries(STATUS).map(([k, [w]]) => [k, w]), a.status)), veld('Wie doet het?', kies('behandelaar', [['', 'Nog niemand'], ...a.team.map((t) => [t.id, t.naam])], a.behandelaarId)), veld('Volgende actie', invoer('actie', a.actie, { maxlength: 200 })), veld('Vervolgdatum', datumveld('vervolg', a.vervolg))], 'Opslaan', async (g) => { await bewaar(g); meld('Opgeslagen.'); await ctx.ververs(); }, { vuilBewaken: true }))),
    ];
  });

  // Een schoolbeheerder kan zelf vragen om meer plaatsen. Dat wordt een aanvraag. Er wordt niets gekocht.
  lijsten.uitbreidknop = (school) => knop('Vraag meer plaatsen aan', 'knop lijn', () => { formVenster('Meer plaatsen aanvragen', [veld('Hoeveel plaatsen erbij?', getalveld('extra', '', { min: 1, required: true })), veld('Toelichting', gebied('bericht', '', { maxlength: 1500 }))], 'Stuur de aanvraag', async (g, { nummer }) => { const uit = await stuur('POST', 'uitbreiding', { ...g, school }, nummer); return [maak('p', {}, `Je aanvraag ${uit.nummer ?? ''} is binnen. English Hub neemt contact met je op.`)]; }, { uitleg: 'Dit is een aanvraag. Je koopt nog niets.' }); });

  // ==================== PILOT ====================

  // Begin en einde: standaard de rest van dit schooljaar
  const jaareind = () => Beheer.info.schooljaren.find((j) => j.naam === Beheer.info.schooljaar)?.eind;
  pagina('pilot', { titel: 'Pilot voorbereiden', menu: 'contracten', recht: VERKOOP }, async (ctx) => {
    const a = ctx.filter.aanvraag ? await haal(`aanvragen/${ctx.filter.aanvraag}`) : null, start = vandaag(), eind = plusDagen(start, 42);
    return [kop('Pilot voorbereiden', { terug: a ? [a.nummer, adres('aanvraag', a.id)] : ['Contracten en pilots', adres('contracten')], onder: 'Een pilot is gratis en stopt vanzelf. Er komt nooit een automatische factuur.' }),
      kaart(null, formulier([lijsten.schoolVelden(ctx.filter.school, { metAlle: true }), rij(veld('Pakket', kies('pakket', Beheer.info.pakketten, a?.pakket ?? 'professional')), veld('Aantal leerlingen', getalveld('plaatsen', a?.leerlingen ?? '', { min: 1, max: 5000, required: true }), 'Dit mag minder zijn dan het gewone minimum.')),
        rij(veld('Startdatum', datumveld('start', start, { required: true })), veld('Einddatum', datumveld('eind', eind, { required: true }))), rij(veld('Groep', invoer('groep', '', { maxlength: 120 }), 'Bijvoorbeeld: klas 2K en 3T.'), veld('Evaluatie op', datumveld('evaluatie', plusDagen(eind, -7))))],
      'Bereid de pilot voor', async (g, { nummer }) => { const { id } = await stuur('POST', 'pilots', { ...g, aanvraag: a?.id }, nummer); meld('De pilot staat klaar. Start hem op de volgende pagina.'); Beheer.bewaak(null); ga('contract', id, { aanvraag: '' }); }, { vuilBewaken: true }))];
  });

  // ==================== OFFERTES ====================

  const OFFERTE = { concept: ['Concept', 'rustig'], 'wacht op goedkeuring': ['Wacht op goedkeuring', 'let'], verstuurd: ['Verstuurd', 'bezig'], verlopen: ['Verlopen', 'let'], akkoord: ['Akkoord', 'goed'], afgewezen: ['Afgewezen', 'rustig'], vervangen: ['Vervangen', 'rustig'] };
  pagina('offertes', { titel: 'Offertes', recht: ['financien'], jaar: true }, (ctx) => [
    kop('Offertes', { acties: link('Offerte maken', 'offerte', 'nieuw', {}, { class: 'knop' }) }),
    lijst(ctx, { pad: 'offertes', titel: 'Offertes', jaar: 'van', zoek: 'Zoek op nummer of school', uitvoer: 'offertes', extra: { van: 'Vanaf', tot: 'Tot en met' }, som: (n) => `samen ${geld(n)} zonder btw`,
      filters: [{ naam: 'status', label: 'Status', keuzes: [['', 'Alle offertes'], ['open', 'Verstuurd en nog geldig'], ['concept', 'Concept'], ['verlopen', 'Verlopen'], ['akkoord', 'Akkoord'], ['afgewezen', 'Afgewezen'], ['vervangen', 'Vervangen door een nieuwe versie']] }],
      kolommen: [{ naam: 'Nummer', sorteer: 'nummer', cel: (o) => link(`${o.nummer}, versie ${o.versie}`, 'offerte', o.id) }, { naam: 'School', sorteer: 'school', cel: (o) => o.school }, { naam: 'Pakket', cel: (o) => o.pakket }, { naam: 'Plaatsen', rechts: true, cel: (o) => getal(o.plaatsen) }, { naam: 'Bedrag zonder btw', sorteer: 'bedrag', rechts: true, cel: (o) => geld(o.bedrag) }, { naam: 'Geldig tot en met', sorteer: 'geldig', cel: (o) => dag(o.geldig) }, { naam: 'Status', cel: (o) => stand(...OFFERTE[o.stand]) }],
      leeg: 'Er zijn nog geen offertes.' }),
  ]);

  // Het formulier. De server rekent het bedrag uit, terwijl je typt.
  async function offerteformulier(ctx, oud = null) {
    const a = !oud && ctx.filter.aanvraag ? await haal(`aanvragen/${ctx.filter.aanvraag}`) : null, schoolId = oud?.school.id ?? ctx.filter.school, s = schoolId ? await haal(`scholen/${schoolId}`) : null;
    if (!s) return kaart('Voor welke school is de offerte?', formulier([veld('School', Beheer.kiesSchool())], 'Verder', ({ school }) => ga('offerte', 'nieuw', { school })));
    const open = s.vestigingen.filter((v) => !v.archief), algemeenEind = jaareind(), som = maak('div', { class: 'oorzaak ja', role: 'status' }, maak('p', {}, 'Vul het pakket en het aantal in. Dan zie je hier het bedrag.'));
    const afwijking = maak('div', { class: 'formulier' }, veld('Reden van de afwijkende afspraak', gebied('afwijking', oud?.afwijking, { rows: 2, maxlength: 300 }), 'Iemand met het recht “Prijzen en pakketten” moet dit eerst goedkeuren.'));
    const vak = formulier([
      gegevens([['School', s.naam], ['Prijslijst', 'De prijzen die nu gelden']]),
      open.length > 1 && veld('Geldig voor', kies('vestiging', [['', 'Kies een vestiging'], ...open.map((v) => [v.id, v.naam]), ['alle', 'Alle vestigingen van deze school']], oud ? oud.vestigingId ?? 'alle' : ''), 'De licentie geldt alleen voor wat je hier kiest.'),
      rij(veld('Pakket', kies('pakket', Beheer.info.pakketten, oud?.pakket.sleutel ?? a?.pakket ?? 'professional')), veld('Aantal leerlingplaatsen', getalveld('gevraagd', oud?.gevraagd ?? a?.leerlingen ?? '', { min: 1, required: true }))),
      rij(veld('Begin van de licentie', datumveld('start', oud?.start ?? vandaag(), { required: true })), veld('Einde van de licentie', datumveld('eind', oud?.eind ?? algemeenEind, { required: true }))),
      rij(veld('Offerte geldig tot en met', datumveld('geldig', oud && oud.geldig > vandaag() ? oud.geldig : '', {}), 'Leeg? Dan gebruikt de server het aantal dagen uit de instellingen.'), veld('Contactpersoon', kies('contact', [['', 'Niet ingevuld'], ...s.contactpersonen.map((c) => [c.id, c.naam])], oud?.contactId ?? s.contactpersonen[0]?.id))),
      veld('Opmerking op de offerte', gebied('opmerking', oud?.opmerking, { rows: 2, maxlength: 600 })),
      maak('details', { open: Boolean(oud?.afwijking) }, maak('summary', {}, 'Afwijkende afspraak maken'), maak('div', { class: 'formulier' }, veld('Afwijkende prijs per plaats', invoer('eigenPrijs', oud && oud.prijs !== oud.lijstprijs ? Beheer.bedragVeld(oud.prijs) : '', { inputmode: 'decimal', placeholder: 'Bijvoorbeeld 11,50' })), vinkje('onderMinimum', 'Reken het gevraagde aantal, ook als dat minder is dan het minimum.', oud && oud.plaatsen < oud.minimum), afwijking)),
      som,
    ], oud ? 'Maak de nieuwe versie' : 'Maak de offerte', async (g, { nummer }) => {
      const body = { ...g, school: s.id, onderMinimum: g.onderMinimum === 'ja', aanvraag: a?.id };
      const uit = await stuur('POST', oud ? `offertes/${oud.id}/versie` : 'offertes', oud ? { ...body, revisie: oud.revisie } : body, nummer);
      Beheer.bewaak(null);
      meld('De offerte staat klaar als concept.');
      ga('offerte', uit.id, { aanvraag: '' });
    }, { vuilBewaken: true });
    let beurt = 0, klok;
    const reken = async () => {
      const g = Object.fromEntries(new FormData(vak)), mijn = ++beurt;
      if (!g.gevraagd) return;
      try {
        const b = await stuur('POST', 'offertes/bereken', { ...g, school: s.id, vestiging: g.vestiging || (open.length > 1 ? 'alle' : ''), onderMinimum: g.onderMinimum === 'ja', afwijking: g.afwijking || 'nog in te vullen' });
        if (mijn !== beurt) return;
        som.className = 'oorzaak ja';
        som.replaceChildren(maak('p', {}, b.opgehoogd ? `Gevraagd: ${getal(b.gevraagd)}. Het minimum is ${getal(b.minimum)}. Er worden dus ${getal(b.plaatsen)} plaatsen berekend.` : `${getal(b.plaatsen)} plaatsen.`), maak('p', {}, `${getal(b.plaatsen)} × ${geld(b.prijs)} per plaats`), maak('p', {}, maak('b', {}, `${geld(b.bedrag)} per schooljaar, exclusief btw`)), b.prijs !== b.lijstprijs && maak('p', {}, `De lijstprijs is ${geld(b.lijstprijs)} per plaats.`) || '');
      } catch (fout) { if (mijn === beurt) { som.className = 'oorzaak nee'; som.replaceChildren(maak('p', {}, Beheer.zinVan(fout))); } }
    };
    vak.addEventListener('input', () => { clearTimeout(klok); klok = setTimeout(reken, 350); });
    vak.addEventListener('change', () => { clearTimeout(klok); klok = setTimeout(reken, 50); });
    reken();
    return kaart(null, vak);
  }

  pagina('offerte', { titel: 'Offerte', menu: 'offertes', recht: ['financien'] }, async (ctx) => {
    if (ctx.id === 'nieuw') return [kop('Offerte maken', { terug: ['Alle offertes', adres('offertes')] }), await offerteformulier(ctx)];
    const o = await haal(`offertes/${ctx.id}`);
    if (ctx.tab === 'versie') return [kop(`Nieuwe versie van ${o.nummer}`, { terug: [`Versie ${o.versie}`, adres('offerte', o.id)], onder: 'De oude versie blijft bewaard, maar geldt daarna niet meer.' }), await offerteformulier(ctx, o)];
    const zet = async (status, extra = {}) => { await stuur('POST', `offertes/${o.id}/status`, { status, revisie: o.revisie, ...extra }); meld('Opgeslagen.'); await ctx.ververs(); };
    const akkoord = () => formVenster('Akkoord vastleggen', [veld('Wie gaf akkoord?', invoer('door', o.contact?.naam ?? '', { required: true, maxlength: 120 })), veld('Datum van het akkoord', datumveld('op', vandaag(), { required: true }))], 'Leg het akkoord vast', async (g) => { await zet('akkoord', g); }, { uitleg: 'Dit geeft nog geen toegang. Daarna maak en activeer je het contract.' });
    const naarContract = async () => { const { id } = await stuur('POST', `offertes/${o.id}/contract`); meld('Het contract is gemaakt. Activeer het op deze pagina.'); ga('contract', id); };
    const nogTeKomen = o.pakket.functies.filter((f) => f.nog);
    return [
      kop(`Offerte ${o.nummer}`, { terug: ['Alle offertes', adres('offertes')], onder: ['Versie ', String(o.versie), ' voor ', maak('a', { href: `#school/${o.school.id}` }, o.school.naam)], acties: [knop([icoon('print'), 'Afdrukken of PDF'], 'knop lijn', () => window.print())] }),
      kaart('Status', [gegevens([['Offerte', stand(...OFFERTE[o.stand])], ['Akkoord', o.akkoord ? `${o.akkoord.door}, ${dag(o.akkoord.op)}` : 'Nog niet'], ['Contract', o.contract ? link(o.contract.nummer, 'contract', o.contract.id) : 'Nog niet gemaakt'], ['Aanvraag', o.aanvraagId && link('Bekijk de aanvraag', 'aanvraag', o.aanvraagId)]]),
        o.stand === 'concept' && uitleg('English Hub verstuurt nog geen e-mail. Druk de offerte af of bewaar hem als PDF, en stuur hem zelf. Klik daarna op “Ik heb de offerte verstuurd”.'),
        o.stand === 'wacht op goedkeuring' && letOp(`Er is een afwijkende prijs afgesproken: ${o.afwijking}. Eerst moet iemand met het recht “Prijzen en pakketten” dit goedkeuren.`),
        maak('div', { class: 'knoppen niet-afdrukken' }, o.stand === 'wacht op goedkeuring' && o.magGoedkeuren && knop('Bekijk en keur goed', 'knop', () => doe('offerte-goedkeuren', { offerte: o.id })), o.stand === 'concept' && knop('Ik heb de offerte verstuurd', 'knop', () => zet('verstuurd')), o.stand === 'verstuurd' && [knop('De school is akkoord', 'knop', akkoord), knop('De school wil niet', 'knop lijn', async () => { if (await School.zeker('Offerte afgewezen', 'De offerte wordt gesloten. Je kunt daarna nog wel een nieuwe versie maken.', 'Leg vast', 'Annuleren')) await zet('afgewezen'); })],
          o.stand === 'akkoord' && !o.contract && knop('Maak het contract', 'knop', naarContract), !['akkoord', 'vervangen'].includes(o.status) && link('Maak een nieuwe versie', 'offerte', [o.id, 'versie'], {}, { class: 'knop lijn' }))]),
      // Dit deel komt op papier
      maak('article', { class: 'papier' }, maak('div', { class: 'papierkop' }, maak('div', {}, maak('h2', {}, `Offerte ${o.nummer}`), maak('p', {}, `Versie ${o.versie} · ${dag(o.gemaakt)}`), maak('p', {}, `Geldig tot en met ${dag(o.geldig)}`)), maak('div', {}, maak('b', {}, o.afzender.naam), [o.afzender.adres, o.afzender.mail, o.afzender.telefoon].filter(Boolean).map((x) => maak('p', {}, x)))),
        maak('div', {}, maak('b', {}, 'Voor'), maak('p', {}, [o.school.naam, o.school.plaats].filter(Boolean).join(', ')), o.contact && maak('p', {}, [o.contact.naam, o.contact.functie].filter(Boolean).join(', '))),
        tabel('De offerte', ['Wat', 'Aantal', 'Prijs per plaats', 'Bedrag'], [[`English Hub ${o.pakket.naam}, licentie per leerling`, `${getal(o.plaatsen)} plaatsen`, geld(o.prijs), geld(o.bedrag)]]),
        o.plaatsen > o.gevraagd && maak('p', {}, `Gevraagd zijn ${getal(o.gevraagd)} plaatsen. De minimumafname is ${getal(o.minimum)} plaatsen.`),
        maak('p', { class: 'som' }, `${geld(o.bedrag)} per schooljaar, exclusief btw`),
        o.btw ? maak('p', {}, `Btw ${o.btw.procent}%: ${geld(o.btw.bedrag)}. Samen: ${geld(o.bedrag + o.btw.bedrag)} inclusief btw.`) : maak('p', {}, 'Het btw-bedrag staat op de factuur.'),
        maak('p', {}, `De licentie loopt van ${dag(o.start)} tot en met ${dag(o.eind)} en geldt voor ${o.vestiging ? `de vestiging ${o.vestiging}` : 'deze school'}. Docenten zijn inbegrepen.`),
        maak('div', {}, maak('b', {}, `Dit zit in ${o.pakket.naam}`), opsomming(o.pakket.functies.filter((f) => !f.nog).map((f) => f.naam))),
        nogTeKomen.length > 0 && maak('p', {}, `Deze onderdelen komen later en werken nu nog niet: ${nogTeKomen.map((f) => f.naam).join(', ')}.`), o.opmerking && maak('p', {}, o.opmerking)),
      o.versies.length > 1 && kaart('Alle versies', tabel('Versies', ['Versie', 'Gemaakt', 'Bedrag zonder btw', 'Status'], o.versies.map((v) => [v.id === o.id ? `Versie ${v.versie} (deze)` : link(`Versie ${v.versie}`, 'offerte', v.id), moment(v.gemaakt), geld(v.bedrag), hoofdletter(v.status)]))),
    ];
  });

  // ==================== CONTRACTEN EN PILOTS ====================

  const CONTRACT = { goedgekeurd: ['Goedgekeurd, nog niet actief', 'let'], actief: ['Actief', 'goed'], 'begint later': ['Begint later', 'bezig'], afgelopen: ['Afgelopen', 'let'], beeindigd: ['Beëindigd', 'rustig'], geannuleerd: ['Geannuleerd', 'rustig'] };
  const meter = (bezet, totaal) => maak('div', { class: `meter${bezet >= totaal ? ' vol' : ''}` }, maak('span', {}, `${getal(bezet)} van ${getal(totaal)}`), maak('progress', { value: bezet, max: Math.max(totaal, 1), 'aria-hidden': 'true' }));
  lijsten.meter = meter;
  pagina('contracten', { titel: 'Contracten en pilots', recht: ['licenties', 'financien', 'schoolzicht', 'scholen'], jaar: true }, (ctx) => [
    kop('Contracten en pilots', { acties: [mag('financien') && link('Offerte maken', 'offerte', 'nieuw', {}, { class: 'knop' }), mag(...VERKOOP) && link('Pilot voorbereiden', 'pilot', null, {}, { class: 'knop lijn' })] }),
    lijst(ctx, { pad: 'contracten', titel: 'Contracten en pilots', jaar: 'van', zoek: 'Zoek op nummer of school', uitvoer: mag('financien', 'licenties') && 'contracten', extra: { van: 'Begint vanaf', tot: 'Begint tot en met' }, som: mag(...VERKOOP) && ((n) => `samen ${geld(n)} zonder btw`),
      filters: [{ naam: 'soort', label: 'Soort', keuzes: [['', 'Contracten en pilots'], ['betaald', 'Betaalde contracten'], ['pilot', 'Pilots']] }, { naam: 'stand', label: 'Status', keuzes: [['', 'Alle'], ['actief', 'Actief'], ['goedgekeurd', 'Goedgekeurd, nog niet actief'], ['afgelopen', 'Afgelopen of beëindigd'], ['afgesloten', 'Betaalde contracten die zijn afgesloten']] }, { naam: 'aflopend', label: 'Loopt af', keuzes: [['', 'Maakt niet uit'], ['7', 'Binnen 7 dagen'], ['30', 'Binnen 30 dagen'], ['60', 'Binnen 60 dagen']] }, { naam: 'pakket', label: 'Pakket', keuzes: [['', 'Alle pakketten'], ...Beheer.info.pakketten] }, { naam: 'weinig', label: 'Vrije plaatsen', keuzes: [['', 'Maakt niet uit'], ['1', 'Weinig vrij']] }],
      kolommen: [{ naam: 'Nummer', sorteer: 'nummer', cel: (c) => link(c.nummer, 'contract', c.id) }, { naam: 'School', sorteer: 'school', cel: (c) => [c.school, c.vestiging].filter(Boolean).join(' · ') }, { naam: 'Pakket', cel: (c) => `${c.pakket}${c.soort === 'pilot' ? ' (pilot)' : ''}` }, { naam: 'Plaatsen bezet', cel: (c) => meter(c.bezet, c.plaatsen) }, { naam: 'Loopt tot en met', sorteer: 'eind', cel: (c) => [dag(c.eind), c.stand === 'actief' && c.dagen <= 60 && ` (nog ${tel(c.dagen, 'dag', 'dagen')})`].filter(Boolean).join('') }, mag(...VERKOOP, 'schoolzicht') && { naam: 'Bedrag zonder btw', rechts: true, cel: (c) => (c.bedrag === undefined ? '' : geld(c.bedrag)) }, { naam: 'Status', cel: (c) => stand(...CONTRACT[c.stand]) }].filter(Boolean),
      leeg: 'Er zijn nog geen contracten of pilots.' }),
  ]);

  pagina('contract', { titel: 'Contract', menu: 'contracten', recht: ['licenties', 'financien', 'schoolzicht', 'scholen'] }, async (ctx) => {
    const c = await haal(`contracten/${ctx.id}`), pilot = c.soort === 'pilot', p = c.plaatsen, actief = c.status === 'actief';
    const wijzig = (soort) => {
      const velden = {
        uitbreiding: ['Plaatsen erbij', [veld('Hoeveel plaatsen erbij?', getalveld('extra', '', { min: 1, required: true })), veld('Vanaf', datumveld('ingang', vandaag(), { required: true, min: vandaag(), max: c.eind })), !pilot && mag('prijzen') && veld('Afgesproken bedrag', invoer('bedrag', '', { inputmode: 'decimal' }), 'Laat leeg voor de prijs uit het contract.')]],
        vermindering: ['Minder plaatsen', [veld('Hoeveel plaatsen blijven er over?', getalveld('plaatsen', p.ingekocht, { min: 1, required: true }), `Nu zijn er ${p.bezet} plaatsen bezet.`), veld('Vanaf', datumveld('ingang', vandaag(), { required: true, min: vandaag(), max: c.eind }))]],
        pakket: ['Ander pakket', [veld('Nieuw pakket', kies('pakket', Beheer.info.pakketten.filter(([k]) => k !== c.pakket.sleutel))), veld('Vanaf', datumveld('ingang', vandaag(), { required: true, min: vandaag(), max: c.eind })), !pilot && mag('prijzen') && veld('Afgesproken bedrag', invoer('bedrag', '', { inputmode: 'decimal' }), 'Laat leeg voor het verschil volgens de prijslijst.')]],
        einde: ['Contract beëindigen', [veld('Laatste dag', datumveld('eind', c.eind, { required: true, min: vandaag(), max: c.eind }))]],
      }[soort];
      formVenster(velden[0], velden[1], 'Bekijk de gevolgen', async (g) => { await doe('contract-wijzigen', { contract: c.id, soort, ...g }); });
    };
    const verleng = () => formVenster('Verlenging vastleggen', [veld('Nieuwe einddatum', datumveld('eind', plusDagen(c.eind, 365), { required: true })), rij(veld('Aantal plaatsen', getalveld('plaatsen', p.ingekocht, { min: 1, required: true })), veld('Pakket', kies('pakket', Beheer.info.pakketten, c.pakket.sleutel)))], 'Bekijk de gevolgen', async (g) => { await doe('contract-verlengen', { contract: c.id, ...g, plaatsen: Number(g.plaatsen) }, { klaar: (uit) => ga('contract', uit.id) }); });
    const WIJZIGING = { gepland: 'bezig', uitgevoerd: 'goed', geannuleerd: 'rustig', vastgelopen: 'fout' };
    return [
      kop(`${pilot ? 'Pilot' : 'Contract'} ${c.nummer}`, { terug: ['Contracten en pilots', adres('contracten')], onder: [maak('a', { href: `#school/${c.school.id}` }, c.school.naam), ` · ${c.vestiging ? `alleen ${c.vestiging}` : 'alle vestigingen van deze school'}`] }),
      c.stand === 'goedgekeurd' && kaart(pilot ? 'Klaar om te starten' : 'Klaar om te activeren', [maak('p', {}, pilot ? 'De pilot staat klaar, maar geeft nog geen toegang.' : 'De school is akkoord. Het contract geeft pas toegang als je het activeert.'), c.mag.licenties ? maak('div', { class: 'knoppen' }, knop(pilot ? 'Start de pilot' : 'Activeer het contract', 'knop', () => doe('contract-activeren', { contract: c.id })), knop('Annuleer', 'knop lijn', () => doe('contract-annuleren', { contract: c.id }))) : letOp('Activeren kan alleen iemand met het recht “Licenties”.')]),
      c.stand === 'afgelopen' && letOp('Dit contract is afgelopen. Accounts en werk zijn bewaard. Leerlingen kunnen niets nieuws beginnen.', !pilot ? '' : ' Er is geen factuur gemaakt.'),
      maak('div', { class: 'twee breed-smal' },
        maak('div', { class: 'delenkaart' },
          kaart('De afspraak', [gegevens([['Status', stand(...CONTRACT[c.stand])], ['Pakket', c.pakket.naam], ['Periode', `${dag(c.start)} tot en met ${dag(c.eind)}`], c.stand === 'actief' && ['Nog', tel(c.dagen, 'dag', 'dagen')], c.prijs !== undefined && ['Prijs per plaats', geld(c.prijs)], c.bedrag !== undefined && ['Bedrag zonder btw', pilot ? `${geld(0)}, een pilot is gratis` : geld(c.waarde)], pilot && ['Groep', c.groep], pilot && ['Evaluatie', dag(c.evaluatie)], ['Geactiveerd', c.geactiveerd ? `${moment(c.geactiveerd.op)} door ${c.geactiveerd.door}` : 'Nog niet'], c.offerte && ['Offerte', link(`${c.offerte.nummer}, versie ${c.offerte.versie}`, 'offerte', c.offerte.id)], c.vorige && ['Hiervoor', link(c.vorige.nummer, 'contract', c.vorige.id)], c.volgende && ['Hierna', link(c.volgende.nummer, 'contract', c.volgende.id)]]),
            maak('details', {}, maak('summary', {}, 'Wat zit erin?'), opsomming(c.pakket.functies))]),
          kaart('Wijzigingen', c.wijzigingen.length ? tabel('Wijzigingen', ['Wat', 'Vanaf', ...(c.wijzigingen[0].bedrag !== undefined ? ['Bedrag zonder btw'] : []), 'Door', 'Status', 'Actie'], c.wijzigingen.map((w) => [hoofdletter(w.tekst), dag(w.ingang), ...(w.bedrag !== undefined ? [geld(w.bedrag)] : []), w.door, maak('div', {}, stand(w.status, WIJZIGING[w.status]), w.melding && maak('p', {}, w.melding)), ['gepland', 'vastgelopen'].includes(w.status) && c.mag.licenties ? knop('Annuleer', 'link', () => doe('wijziging-annuleren', { contract: c.id, wijziging: w.id })) : '–'])) : leeg('Er zijn nog geen wijzigingen.')),
          c.facturen && !pilot && kaart('Facturen', [c.facturen.length ? tabel('Facturen', ['Nummer', 'Vervaldatum', 'Bedrag zonder btw', 'Nog open', 'Status'], c.facturen.map((f) => [link(f.nummer, 'factuur', f.id), dag(f.verval), geld(f.bedrag), geld(f.open), stand(...lijsten.FACTUUR[f.stand])])) : leeg('Er is nog geen factuur geregistreerd.')], c.mag.financien && c.status !== 'geannuleerd' && knop('Factuur registreren', 'link', () => lijsten.nieuweFactuur(c)))),
        maak('div', { class: 'delenkaart' },
          kaart('Leerlingplaatsen', [gegevens([['Ingekocht', getal(p.ingekocht)], ['Bezet', getal(p.bezet)], ['Vrij', getal(p.vrij)], ['In een klas, nog zonder plaats', getal(p.wachtend)]]), uitleg('Een leerling telt één keer, ook in twee klassen of op twee apparaten.'),
            maak('div', { class: 'knoppen onder-elkaar' }, c.mag.plaatsen && link('Bekijk wie een plaats heeft', 'plaatsen', c.id, {}, { class: 'knop lijn' }), actief && p.wachtend > 0 && p.vrij > 0 && c.mag.licenties && knop('Wijs vrije plaatsen toe', 'knop lijn', () => doe('plaatsen-vullen', { contract: c.id })), c.mag.uitbreiding && !c.mag.licenties && lijsten.uitbreidknop(c.school.id))]),
          c.mag.licenties && actief && c.stand !== 'afgelopen' && kaart('Contract wijzigen', maak('div', { class: 'knoppen onder-elkaar' }, knop('Plaatsen erbij', 'knop lijn', () => wijzig('uitbreiding')), knop('Minder plaatsen', 'knop lijn', () => wijzig('vermindering')), knop('Ander pakket', 'knop lijn', () => wijzig('pakket')), !pilot && !c.volgende && knop('Verlengen', 'knop lijn', verleng), knop('Beëindigen', 'knop lijn', () => wijzig('einde')))),
          pilot && c.mag.financien && ['actief', 'afgelopen'].includes(c.stand) && kaart('Van pilot naar contract', [maak('p', {}, 'Is de school tevreden? Maak dan een offerte. Na akkoord en activering houden de leerlingen hun account en hun werk.'), link('Maak een offerte', 'offerte', 'nieuw', { school: c.school.id }, { class: 'knop' })]))),
    ];
  });

  pagina('plaatsen', { titel: 'Leerlingplaatsen', menu: 'contracten', recht: ['gebruikers', 'licenties'] }, async (ctx) => {
    const c = await haal(`contracten/${ctx.id}`);
    return [kop(`Plaatsen in ${c.nummer}`, { terug: [c.nummer, adres('contract', c.id)], onder: `${c.school.naam} · ${c.plaatsen.bezet} van ${c.plaatsen.ingekocht} bezet, ${c.plaatsen.vrij} vrij` }),
      lijst(ctx, { pad: `contracten/${c.id}/plaatsen`, titel: 'Leerlingen met een plaats', school: false, zoek: 'Zoek op naam, gebruikersnaam of gebruikers-ID', bulk: [{ naam: 'Geef deze plaatsen vrij', doe: (ids) => doe('plaatsen-vrijgeven', { contract: c.id, leerlingen: ids }) }],
        kolommen: [{ naam: 'Naam', sorteer: 'naam', cel: (l) => (mag('gebruikers') ? link(l.naam, 'gebruiker', l.id) : l.naam) }, { naam: 'Gebruikersnaam', cel: (l) => l.gebruikersnaam }, { naam: 'Klassen', cel: (l) => l.klassen }, { naam: 'Plaats sinds', sorteer: 'sinds', cel: (l) => dag(l.sinds) }], leeg: 'Er heeft nog niemand een plaats.' })];
  });
})();
