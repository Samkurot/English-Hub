'use strict';

// Beheer: vragen van scholen, mededelingen, de website, de instellingen en de koppelingen.
// Er is geen e-mail gekoppeld. Een antwoord staat op de hulppagina van de docent.

(() => {
  const { maak, knop, haal, stuur, mag, pagina, adres, ga, link, kop, kaart, tabs, gegevens, stand, leeg, uitleg, letOp, tabel, veld, invoer, gebied, datumveld, getalveld, kies, vinkje, vinken, rij, formulier, formVenster, venster, doe, meld, lijst, lijsten, dag, moment, tel, plusDagen, bewaak, ServerFout } = Beheer;

  // ==================== VRAGEN EN PROBLEMEN ====================

  const STATUS = { nieuw: ['Nieuw', 'let'], bezig: ['In behandeling', 'bezig'], wacht: ['Wacht op de school', 'rustig'], opgelost: ['Opgelost', 'goed'] };
  const PRIO = { laag: ['Laag', 'rustig'], normaal: ['Normaal', 'rustig'], hoog: ['Hoog', 'fout'] };
  const CATEGORIE = { toegang: 'Inloggen of toegang', les: 'Lesmateriaal', techniek: 'Er werkt iets niet', licentie: 'Licentie of factuur', privacy: 'Privacy', anders: 'Iets anders' };
  const ROL = { docent: 'docent', leerling: 'leerling' };

  lijsten.nieuweMelding = ({ school = '', over = '', functie = '', categorie = 'anders' } = {}) => formVenster('Nieuwe melding', [
    veld('School', kies('school', [['', 'Geen school'], ...Beheer.info.scholen.map((s) => [s.id, s.naam])], school)), rij(veld('Soort', kies('categorie', Object.entries(CATEGORIE), categorie)), veld('Gaat het over één persoon?', invoer('over', over, { maxlength: 80, spellcheck: 'false' }), 'Vul het gebruikers-ID in. Laat leeg als dat niet nodig is.')),
    veld('Onderwerp', invoer('onderwerp', '', { required: true, maxlength: 140 })), veld('Wat is er aan de hand?', gebied('tekst', '', { required: true, maxlength: 4000, rows: 5 }), 'Dit is een interne notitie. Schrijf geen wachtwoorden of namen van leerlingen op.')], 'Maak de melding', async (g, { nummer }) => { const { id } = await stuur('POST', 'tickets', { ...g, functie }, nummer); ga('melding', id); });

  lijsten.meldingen = (ctx, vast = {}) => lijst(ctx, { pad: 'tickets', titel: 'Meldingen', vast, school: !vast.school, zoek: 'Zoek op nummer, onderwerp of school',
    filters: [{ naam: 'status', label: 'Status', keuzes: [['', 'Nog niet opgelost'], ['onbeantwoord', 'Onbeantwoord'], ...Object.entries(STATUS).map(([k, [n]]) => [k, n]), ['alle', 'Alles']] }, { naam: 'categorie', label: 'Soort', keuzes: [['', 'Alle soorten'], ...Object.entries(CATEGORIE)] }, { naam: 'prioriteit', label: 'Prioriteit', keuzes: [['', 'Alle prioriteiten'], ...Object.entries(PRIO).map(([k, [n]]) => [k, n])] }],
    kolommen: [{ naam: 'Melding', sorteer: 'nummer', cel: (t) => maak('div', {}, link(`${t.nummer}: ${t.onderwerp}`, 'melding', t.id), maak('p', { class: 'zacht' }, CATEGORIE[t.categorie])) }, !vast.school && { naam: 'School', sorteer: 'school', cel: (t) => t.school ?? 'Geen school' }, { naam: 'Prioriteit', sorteer: 'prioriteit', cel: (t) => stand(...PRIO[t.prioriteit]) }, { naam: 'Behandelaar', cel: (t) => t.behandelaar ?? 'Nog niemand' }, { naam: 'Vervolg', cel: (t) => (t.vervolg ? dag(t.vervolg) : 'Geen datum') }, { naam: 'Laatste bericht', sorteer: 'gewijzigd', cel: (t) => moment(t.gewijzigd) }, { naam: 'Status', cel: (t) => maak('div', {}, stand(...STATUS[t.status]), t.onbeantwoord === 1 && t.status !== 'nieuw' && maak('p', {}, 'Wacht op antwoord')) }].filter(Boolean),
    leeg: 'Er zijn geen open meldingen.' });

  pagina('meldingen', { titel: 'Vragen en problemen', recht: ['support'] }, (ctx) => [
    kop('Vragen en problemen', { onder: 'Vragen van docenten, en meldingen die jij zelf maakt.', acties: knop('Nieuwe melding', 'knop', () => lijsten.nieuweMelding({ school: ctx.filter.school })) }),
    lijsten.meldingen(ctx),
  ]);

  pagina('melding', { titel: 'Melding', menu: 'meldingen', recht: ['support'], school: false }, async (ctx) => {
    const t = await haal(`tickets/${ctx.id}`), wie = t.over ?? t.melder;
    const persoon = (p) => (mag('gebruikers', 'support') ? link(`${p.gebruikersnaam ?? p.id}${ROL[p.rol] ? ` (${ROL[p.rol]})` : ''}`, 'gebruiker', p.id) : p.gebruikersnaam ?? p.id);
    const loopt = t.inzagen.find((i) => i.verloopt > Date.now());
    return [
      kop(`${t.nummer}: ${t.onderwerp}`, { terug: ['Alle meldingen', adres('meldingen')], onder: [stand(...STATUS[t.status]), ' ', CATEGORIE[t.categorie]] }),
      maak('div', { class: 'twee' }, maak('div', { class: 'delenkaart' },
        kaart('Gesprek', [maak('ol', { class: 'berichten' }, t.berichten.map((b) => maak('li', { class: `bericht${b.intern ? ' intern' : b.team ? ' team' : ''}` }, maak('p', {}, maak('b', {}, b.intern ? 'Interne notitie' : b.team ? 'Antwoord van English Hub' : 'Vraag van de docent'), maak('span', { class: 'zacht' }, ` ${b.team || b.intern ? `${b.door ?? 'verwijderd account'}, ` : ''}${moment(b.gemaakt)}`)), maak('p', { class: 'logregel' }, b.tekst))))]),
        kaart('Reageer', [t.melder && formulier([veld('Antwoord aan de docent', gebied('tekst', '', { required: true, maxlength: 4000, rows: 5 }), 'De docent leest dit op de pagina “Help”. Er gaat geen e-mail uit.')], 'Plaats het antwoord', async ({ tekst }, { nummer }) => { await stuur('POST', `tickets/${t.id}/bericht`, { tekst, intern: false }, nummer); meld('Het antwoord staat klaar voor de docent.'); await ctx.ververs(); }),
          !t.melder && uitleg('Deze melding is door het team gemaakt. Er is dus geen docent die een antwoord kan lezen.'),
          maak('details', { open: !t.melder }, maak('summary', {}, 'Interne notitie schrijven'), formulier([veld('Interne notitie', gebied('tekst', '', { required: true, maxlength: 4000, rows: 3 }), 'De school ziet dit niet. E-mailadressen, telefoonnummers en codes maken we onleesbaar.')], 'Bewaar de notitie', async ({ tekst }, { nummer }) => { await stuur('POST', `tickets/${t.id}/bericht`, { tekst, intern: true }, nummer); meld('De notitie is bewaard.'); await ctx.ververs(); }))])),
      maak('div', { class: 'delenkaart' },
        kaart('Afhandeling', formulier([veld('Status', kies('status', Object.entries(STATUS).map(([k, [n]]) => [k, n]), t.status)), veld('Prioriteit', kies('prioriteit', Object.entries(PRIO).map(([k, [n]]) => [k, n]), t.prioriteit)), veld('Soort', kies('categorie', t.categorieen, t.categorie)), veld('Behandelaar', kies('behandelaar', [['', 'Nog niemand'], ...t.team.map((p) => [p.id, p.naam])], t.behandelaarId ?? '', { disabled: !t.magToewijzen }), t.magToewijzen ? 'Een supportmedewerker ziet alleen meldingen die aan die persoon zijn toegewezen.' : undefined), veld('Vervolgdatum', datumveld('vervolg', t.vervolg))], 'Opslaan', async (g) => { await stuur('PUT', `tickets/${t.id}`, { ...g, revisie: t.revisie }); meld('De melding is bijgewerkt.'); await ctx.ververs(); })),
        kaart('Gegevens', [gegevens([['School', t.school && link(t.school.naam, 'school', t.school.id)], ['Gemeld door', t.melder ? persoon(t.melder) : 'Het team'], ['Gaat over', t.over && persoon(t.over)], ['Functie', t.functie && Beheer.info.functies.find((f) => f.sleutel === t.functie)?.naam], ['Gemaakt', moment(t.gemaakt)]]),
          wie && mag('gebruikers', 'support') && maak('div', { class: 'knoppen' }, link('Controleer toegang', 'toegang', wie.id, { ...(t.functie && { functie: t.functie }) }, { class: 'knop lijn' }))]),
        mag('logboek') && wie && kaart('Inzage bij uitzondering', [uitleg('Het werk van een leerling is privé. Alleen als deze vraag anders niet is op te lossen, kun je het kort bekijken. Alles komt in het logboek.'), loopt ? link(`Open de inzage (tot ${moment(loopt.verloopt)})`, 'inzage', loopt.id, {}, { class: 'knop lijn' }) : knop('Inzage aanvragen', 'knop lijn', () => formVenster('Inzage aanvragen', [veld('Wie gaf toestemming?', invoer('toestemming', '', { required: true, maxlength: 200 }), 'Bijvoorbeeld: de schoolbeheerder, per telefoon op 12 januari.'), veld('Hoe lang? (minuten)', getalveld('minuten', 15, { min: 5, max: 60, required: true }))], 'Bekijk de gevolgen', async (g) => { await doe('inzage-starten', { ticket: t.id, minuten: Number(g.minuten), toestemming: g.toestemming }, { klaar: (uit) => ga('inzage', uit.inzage) }); })),
          t.inzagen.length > 0 && maak('ul', { class: 'opsomming' }, t.inzagen.map((i) => maak('li', {}, `${i.wie ?? 'Verwijderd account'}, ${moment(i.gemaakt)}: ${i.doel}`)))]))),
    ];
  });

  // ==================== MEDEDELINGEN ====================

  const SOORT = [['les', 'Lesmelding'], ['service', 'Servicemelding'], ['aanbod', 'Aanbod (alleen docenten)']];
  const VOOR = [['docenten', 'Alleen docenten'], ['leerlingen', 'Alleen leerlingen'], ['iedereen', 'Docenten en leerlingen']];
  const MSTAND = { concept: ['Concept', 'rustig'], ingepland: ['Ingepland', 'bezig'], zichtbaar: ['Zichtbaar', 'goed'], afgelopen: ['Afgelopen', 'rustig'], gestopt: ['Gestopt', 'rustig'] };
  const naamUit = (lijstje, sleutel) => lijstje.find(([k]) => k === sleutel)?.[1] ?? sleutel;
  const mededeelvoorbeeld = (m) => maak('aside', { class: 'waarschuwing', lang: m.taal }, maak('b', {}, m.titel || 'Titel'), maak('p', {}, m.tekst || 'Tekst'));
  function mededeelVenster(m = {}, ctx) {
    const nu = Beheer.info.vandaag, vak = maak('div', { class: 'delenkaart' });
    const venstertje = formVenster(m.id ? 'Mededeling aanpassen' : 'Nieuwe mededeling', [
      rij(veld('Soort', kies('soort', SOORT, m.soort ?? 'service')), veld('Voor wie?', kies('voor', VOOR, m.voor ?? 'docenten')), veld('Taal', kies('taal', [['nl', 'Nederlands'], ['en', 'Engels']].filter(([k]) => Beheer.info.talen.includes(k)), m.taal ?? 'nl'))),
      rij(veld('School', kies('school', [['', 'Alle scholen'], ...Beheer.info.scholen.map((s) => [s.id, s.naam])], m.schoolId ?? '')), veld('Pakket', kies('pakket', [['', 'Alle pakketten'], ...Beheer.info.pakketten], m.pakket ?? ''))),
      veld('Titel', invoer('titel', m.titel, { required: true, maxlength: 100 })), veld('Tekst', gebied('tekst', m.tekst, { required: true, maxlength: 800, rows: 4 })), rij(veld('Zichtbaar vanaf', datumveld('start', m.start ?? nu, { required: true })), veld('Tot en met', datumveld('eind', m.eind ?? plusDagen(nu, 7), { required: true }))), vak], 'Bewaar als concept', async (g, { nummer }) => {
      const uit = m.id ? await stuur('PUT', `mededelingen/${m.id}`, { ...g, revisie: m.revisie }) : await stuur('POST', 'mededelingen', g, nummer);
      meld('Het concept is bewaard. Niemand ziet het nog.');
      ctx.ververs();
      return [maak('p', {}, 'Het concept is bewaard. Wil je het nu plaatsen? Je ziet eerst hoeveel personen het krijgen.'), maak('div', { class: 'knoppen' }, knop('Bekijk en plaats', 'knop', async () => { venstertje.close(); await doe('mededeling-plaatsen', { mededeling: uit.id ?? m.id }); }), knop('Later', 'knop lijn', () => venstertje.close()))];
    }, { breed: true, uitleg: 'Leerlingen krijgen alleen berichten over hun lessen of over storingen. Nooit reclame.' });
    const vorm = venstertje.querySelector('form'), vul = () => { const g = Object.fromEntries(new FormData(vorm)); vak.replaceChildren(maak('b', {}, 'Zo ziet het eruit'), mededeelvoorbeeld(g)); };
    vorm.addEventListener('input', vul);
    vul();
  }
  pagina('mededelingen', { titel: 'Mededelingen', recht: ['website'], school: false }, (ctx) => [
    kop('Mededelingen', { onder: 'Een kort bericht bovenaan de pagina’s van docenten of leerlingen. Er gaat geen e-mail uit.', acties: knop('Nieuwe mededeling', 'knop', () => mededeelVenster({}, ctx)) }),
    lijst(ctx, { pad: 'mededelingen', titel: 'Mededelingen', school: false, zoek: 'Zoek op titel',
      kolommen: [{ naam: 'Titel', sorteer: 'titel', cel: (m) => maak('div', {}, maak('b', { lang: m.taal }, m.titel), maak('p', { class: 'zacht' }, naamUit(SOORT, m.soort))) }, { naam: 'Voor', cel: (m) => [naamUit(VOOR, m.voor), m.school ?? 'alle scholen', m.pakket && naamUit(Beheer.info.pakketten, m.pakket)].filter(Boolean).join(', ') }, { naam: 'Ontvangers nu', cel: (m) => `${tel(m.ontvangers.n, 'persoon', 'personen')}, ${tel(m.ontvangers.scholen, 'school', 'scholen')}` }, { naam: 'Periode', sorteer: 'gemaakt', cel: (m) => `${dag(m.start)} tot en met ${dag(m.eind)}` }, { naam: 'Stand', cel: (m) => stand(...MSTAND[m.stand]) },
        { naam: 'Actie', cel: (m) => maak('div', { class: 'knoppen' }, m.stand === 'concept' && [knop('Plaatsen', 'link', () => doe('mededeling-plaatsen', { mededeling: m.id }), { 'aria-label': `${m.titel} plaatsen` }), knop('Aanpassen', 'link', () => mededeelVenster(m, ctx), { 'aria-label': `${m.titel} aanpassen` })], ['ingepland', 'zichtbaar'].includes(m.stand) && knop('Stoppen', 'link', () => doe('mededeling-stoppen', { mededeling: m.id }), { 'aria-label': `${m.titel} stoppen` })) }],
      leeg: 'Er zijn nog geen mededelingen.' }),
  ]);

  // ==================== DE WEBSITE ====================

  const VERSIE = { concept: ['Concept', 'let'], gepubliceerd: ['Staat online', 'goed'], oud: ['Eerdere versie', 'rustig'] };
  // Hoe de tekst er straks uitziet. Zelfde vorm als op de echte pagina.
  const beeld = { home: (g) => [maak('h2', {}, g.kop), maak('p', {}, g.intro), maak('p', { class: 'zacht' }, g.klein)], vragen: (g) => [maak('h2', {}, 'Veelgestelde vragen'), ...g.lijst.map((v) => maak('details', {}, maak('summary', {}, v.vraag), maak('p', {}, v.antwoord)))], onderhoud: (g) => [g.aan ? maak('aside', { class: 'waarschuwing' }, maak('p', { lang: 'en' }, g.en), maak('p', {}, g.nl)) : uitleg('De melding staat uit. Bezoekers zien niets.')] };
  function toonBeeld(o, g) {
    const doos = maak('div', { class: 'voorbeeldvak' }, beeld[o](g)), knoppen = maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Hoe breed?' }, [['computer', 'Computer'], ['telefoon', 'Telefoon']].map(([m, t]) => { const k = maak('button', { type: 'button', 'aria-pressed': String(m === 'computer') }, t); k.addEventListener('click', () => { doos.classList.toggle('telefoon', m === 'telefoon'); for (const x of knoppen.children) x.setAttribute('aria-pressed', String(x === k)); }); return k; }));
    return venster('Voorvertoning', [knoppen, doos], { breed: true });
  }
  function vragenlijst(begin) {
    let regels = structuredClone(begin);
    const doos = maak('div', { class: 'delenkaart' });
    const teken = () => doos.replaceChildren(...regels.map((v, i) => { const q = invoer(`vraag-${i}`, v.vraag, { maxlength: 200, required: true }), a = gebied(`antwoord-${i}`, v.antwoord, { rows: 3, maxlength: 1200, required: true }); q.addEventListener('input', () => { v.vraag = q.value; }); a.addEventListener('input', () => { v.antwoord = a.value; });
      const schuif = (d) => { [regels[i], regels[i + d]] = [regels[i + d], regels[i]]; teken(); doos.querySelector(`[name="vraag-${i + d}"]`).focus(); };
      return maak('fieldset', { class: 'vraagkaart' }, maak('legend', {}, `Vraag ${i + 1}`), veld('Vraag', q), veld('Antwoord', a), maak('div', { class: 'acties' }, knop('Omhoog', 'link', () => schuif(-1), { disabled: i === 0 }), knop('Omlaag', 'link', () => schuif(1), { disabled: i === regels.length - 1 }), regels.length > 1 && knop('Haal weg', 'link', () => { regels.splice(i, 1); teken(); }))); }),
    regels.length < 30 && knop('Vraag toevoegen', 'knop lijn', () => { regels.push({ vraag: '', antwoord: '' }); teken(); doos.querySelector(`[name="vraag-${regels.length - 1}"]`).focus(); }));
    teken();
    return { doos, waarde: () => regels };
  }
  pagina('website', { titel: 'Website', recht: ['website'], school: false }, async (ctx) => {
    const { onderdelen, contact } = await haal('website'), o = onderdelen.find((x) => x.sleutel === (ctx.id ?? 'home')) ?? onderdelen[0], concept = o.versies.find((v) => v.status === 'concept'), g = concept?.gegevens ?? o.online;
    const faq = o.sleutel === 'vragen' && vragenlijst(g.lijst);
    const velden = o.sleutel === 'home' ? o.velden.map(([k, naam, max]) => veld(naam, max > 200 ? gebied(k, g[k], { rows: 3, maxlength: max, required: true }) : invoer(k, g[k], { maxlength: max, required: true }))) : faq ? [faq.doos] : [vinkje('aan', 'Laat de melding zien op alle pagina’s', g.aan), veld('Melding in het Nederlands', gebied('nl', g.nl, { rows: 2, maxlength: 300 })), veld('Melding in het Engels', gebied('en', g.en, { rows: 2, maxlength: 300, lang: 'en' }))];
    const lees = (f) => (faq ? { lijst: faq.waarde() } : o.sleutel === 'onderhoud' ? { aan: f.aan === 'ja', nl: f.nl, en: f.en } : f);
    const vorm = formulier(velden, 'Bewaar als concept', async (f) => { await stuur('PUT', `website/${o.sleutel}`, lees(f)); meld('Het concept is bewaard. Bezoekers zien nog de oude tekst.'); await ctx.ververs(); }, { vuilBewaken: true });
    return [
      kop('Website', { onder: 'De teksten op deze schoolserver. Bedragen en pakketten komen altijd uit de prijslijst.' }),
      maak('nav', { class: 'schakel tabs', 'aria-label': 'Onderdelen van de website' }, onderdelen.map((x) => maak('a', { href: adres('website', x.sleutel), 'aria-current': x === o ? 'page' : null }, x.naam))),
      concept && letOp('Er staat een concept klaar. Bezoekers zien nog de oude tekst.'),
      kaart(o.naam, [vorm, maak('div', { class: 'knoppen' }, knop('Bekijk op computer en telefoon', 'knop lijn', () => toonBeeld(o.sleutel, lees(Object.fromEntries(new FormData(vorm))))), concept && knop('Publiceer het concept', 'knop lijn', () => doe('website-publiceren', { versie: concept.id })))]),
      kaart('Versies', o.versies.length ? tabel('Versies', ['Versie', 'Stand', 'Gemaakt', 'Actie'], o.versies.map((v) => [`Versie ${v.versie}`, stand(...VERSIE[v.status]), `${moment(v.gepubliceerd ?? v.gemaakt)}${v.door ? `, ${v.door}` : ''}`, maak('div', { class: 'knoppen' }, knop('Bekijken', 'link', () => toonBeeld(o.sleutel, v.gegevens), { 'aria-label': `Versie ${v.versie} bekijken` }), v.status === 'oud' && knop('Zet terug', 'link', () => doe('website-publiceren', { versie: v.id }), { 'aria-label': `Versie ${v.versie} terugzetten` }))])) : uitleg('Je gebruikt nog de eerste tekst van English Hub.')),
      kaart('Andere teksten', [gegevens([['E-mail', contact.mail], ['Telefoon', contact.telefoon], ['Adres', contact.adres]]), maak('ul', { class: 'opsomming' }, mag('instellingen') && maak('li', {}, link('Contactgegevens aanpassen', 'instellingen')), mag('prijzen') && maak('li', {}, link('Pakketten, uitleg en prijzen aanpassen', 'prijzen')), maak('li', {}, maak('a', { href: 'prijzen.html', target: '_blank', rel: 'noopener' }, 'Bekijk de openbare prijspagina'))), uitleg('De openbare website op GitHub Pages heeft geen server. Die teksten veranderen hier niet mee.')]),
    ].filter(Boolean);
  });

  // ==================== INSTELLINGEN ====================

  const KLEUREN = [['marine', 'Marineblauw'], ['koningsblauw', 'Koningsblauw'], ['staalblauw', 'Staalblauw']];
  pagina('instellingen', { titel: 'Instellingen', recht: ['instellingen'], school: false }, async (ctx) => {
    const i = await haal('instellingen');
    const bewaar = (sleutel, lees) => async (g, meer) => { await stuur('PUT', `instellingen/${sleutel}`, { ...lees(g, meer), revisie: i[sleutel].revisie }); meld('De instelling is opgeslagen.'); await ctx.ververs(); };
    let jaren = structuredClone(i.schooljaren.jaren);
    const jaarvak = maak('div', { class: 'delenkaart' });
    const teken = () => jaarvak.replaceChildren(...jaren.map((j, n) => { const v = (naam, soort) => { const x = invoer(`${naam}-${n}`, j[naam], { type: soort, required: true, ...(soort === 'text' && { pattern: '\\d{4}-\\d{4}', maxlength: 9 }) }); x.addEventListener('input', () => { j[naam] = x.value; }); return x; }; return maak('div', { class: 'velden-rij twee-kolom' }, veld('Schooljaar', v('naam', 'text')), veld('Begint op', v('start', 'date')), veld('Eindigt op', v('eind', 'date')), jaren.length > 1 && knop('Haal weg', 'link', () => { jaren.splice(n, 1); teken(); }, { 'aria-label': `Haal schooljaar ${j.naam} weg` })); }),
      knop('Schooljaar toevoegen', 'knop lijn', () => { const l = jaren.at(-1), y = Number(l.naam.slice(5)); jaren.push({ naam: `${y}-${y + 1}`, start: plusDagen(l.eind, 1), eind: plusDagen(l.eind, 365) }); teken(); }));
    teken();
    const a = i.algemeen;
    return [
      kop('Instellingen', { onder: 'Je past dit aan zonder code. Geheimen, zoals sleutels, staan hier nooit.' }),
      kaart('Algemeen', formulier([rij(veld('Tijdzone', invoer('tijdzone', a.tijdzone, { required: true, maxlength: 60 }), 'Geldt voor nieuwe scholen. Voor Nederland is dat Europe/Amsterdam.'), vinken('talen', 'Talen voor mededelingen', [['nl', 'Nederlands'], ['en', 'Engels']], a.talen)), rij(veld('E-mailadres voor vragen', invoer('contactmail', a.contactmail, { type: 'email', maxlength: 160 })), veld('Telefoon', invoer('contacttelefoon', a.contacttelefoon, { maxlength: 40 })), veld('Postadres', invoer('contactadres', a.contactadres, { maxlength: 200 }))), rij(veld('Waarschuw bij minder vrije plaatsen dan', getalveld('plaatsenGrens', a.plaatsenGrens, { min: 0, max: 1000, required: true })), veld('Een offerte is geldig voor (dagen)', getalveld('offerteDagen', a.offerteDagen, { min: 1, max: 365, required: true }))), veld('Hoe lang bewaar je het logboek?', invoer('bewaarLogboek', a.bewaarLogboek, { maxlength: 200 }), 'Dit is een afspraak op papier. Het logboek wordt nooit vanzelf gewist.')], 'Opslaan', bewaar('algemeen', (g, { lijst: alle }) => ({ ...g, talen: alle('talen'), plaatsenGrens: Number(g.plaatsenGrens), offerteDagen: Number(g.offerteDagen) })))),
      kaart('Schooljaren', formulier([jaarvak], 'Opslaan', bewaar('schooljaren', () => ({ jaren })))),
      kaart('Btw', formulier([uitleg('We rekenen alleen btw uit als jij dit hebt bevestigd. Vraag het na bij je boekhouder of de Belastingdienst.'), vinkje('bevestigd', 'Dit percentage is nagevraagd en klopt', i.btw.bevestigd), rij(veld('Percentage', getalveld('procent', i.btw.procent, { min: 0, max: 100 })), veld('Bij wie heb je dit nagevraagd?', invoer('tekst', i.btw.tekst, { maxlength: 200 })))], 'Opslaan', bewaar('btw', (g) => ({ bevestigd: g.bevestigd === 'ja', procent: g.procent === '' ? null : Number(g.procent), tekst: g.tekst })))),
      kaart('Zichtbare modules', formulier([vinken('aan', 'Wat zien docenten en leerlingen?', Object.entries(i.moduleNamen), i.modules.aan), uitleg('Zet je een module uit? Dan kan niemand er iets nieuws uit klaarzetten. Werk dat al klaarstaat, blijft gewoon werken.')], 'Opslaan', bewaar('modules', (g, { lijst: alle }) => ({ aan: alle('aan') })))),
      kaart('Huisstijl', formulier([rij(veld('Naam van het platform', invoer('naam', i.huisstijl.naam, { required: true, maxlength: 40 })), veld('Kleur', kies('kleur', KLEUREN, i.huisstijl.kleur)))], 'Opslaan', bewaar('huisstijl', (g) => g))),
    ];
  });

  const KSTAND = { goed: 'goed', 'let op': 'let', 'niet gekoppeld': 'rustig', fout: 'fout' };
  pagina('koppelingen', { titel: 'Koppelingen', recht: ['instellingen'], school: false }, async () => {
    const { koppelingen } = await haal('systeem');
    return [
      kop('Koppelingen', { onder: 'Wat is er echt aangesloten op iets buiten deze server?' }),
      maak('div', { class: 'tegelrij' }, koppelingen.map((k) => kaart(k.naam, [maak('p', {}, stand(k.stand, KSTAND[k.stand])), maak('p', {}, k.uitleg), k.laatste && uitleg(`Laatste keer gelukt: ${moment(k.laatste)}.`), k.waar && maak('p', {}, maak('b', {}, 'Waar stel je dit in? '), k.waar)]))),
      kaart(null, uitleg('Een sleutel of wachtwoord van een koppeling vul je nooit in op deze website. Dat doe je bij de instellingen van de server. Zo staat een geheim nooit in de browser, in een export of in het logboek.')),
    ];
  });
  Object.assign(lijsten, { CATEGORIE });
})();
