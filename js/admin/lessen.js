'use strict';

// Beheer: de centrale bibliotheek, de lessen met hun versies, en de bestanden.
// Dit is alleen de algemene bibliotheek. Wat een docent zelf maakt, staat hier niet en komt hier nooit vanzelf in.

(() => {
  const { maak, icoon, knop, haal, stuur, mag, pagina, adres, ga, link, kop, kaart, tabs, gegevens, stand, leeg, uitleg, letOp, opsomming, tabel, veld, invoer, gebied, datumveld, getalveld, kies, vinkje, vinken, rij, formulier, formVenster, venster, doe, doeVeel, meld, lijst, lijsten, dag, moment, tel, getal, nieuwNummer, ServerFout } = Beheer;

  const STATUS = { concept: ['Concept', 'rustig'], controle: ['Ter controle', 'let'], ingepland: ['Ingepland', 'bezig'], gepubliceerd: ['Gepubliceerd', 'goed'], gearchiveerd: ['Gearchiveerd', 'rustig'] };
  const RECHT = ['redactie', 'publicatie'];
  const NIVEAUS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const grootte = (n) => (n > 1e6 ? `${getal(Math.round(n / 1e5) / 10)} MB` : `${getal(Math.max(1, Math.round(n / 1000)))} kB`);
  const VOOR = { docent: 'Alleen docenten', leerling: 'Docenten en leerlingen' };

  // ==================== DE BIBLIOTHEEK ====================

  pagina('bibliotheek', { titel: 'Bibliotheek', recht: RECHT, school: false }, async (ctx) => {
    const { categorieen, vormen, magPubliceren, toegang } = await haal('bibliotheek-keuzes'), toegangsnaam = Object.fromEntries(toegang);
    const nieuw = () => formVenster('Nieuwe les', [veld('Titel', invoer('titel', '', { required: true, maxlength: 140, lang: 'en' }), 'Schrijf de titel in het Engels.'), rij(veld('Soort les', kies('vorm', vormen, 'lezen')), veld('Niveau', kies('niveau', NIVEAUS.map((n) => [n, n]), 'A2'))), veld('Categorie', kies('categorie', categorieen.filter((c) => !c.uit).map((c) => [c.id, c.naam])))], 'Begin', async (g, { nummer }) => { const { id } = await stuur('POST', 'bibliotheek', g, nummer); ga('les', id); });
    const veel = (soort, titel) => (ids, rijen) => doeVeel(soort, titel, rijen.map((r) => ({ naam: r.titel, gegevens: { les: r.id } })));
    return [
      kop('Bibliotheek', { onder: magPubliceren ? 'Lessen voor alle scholen. Privélessen van docenten staan hier niet.' : 'Je ziet de lessen die je zelf maakte of die aan jou zijn toegewezen.', acties: [knop('Nieuwe les', 'knop', nieuw), link('Lessen van de website', 'websitelessen', null, {}, { class: 'knop lijn' }), magPubliceren && knop('Categorieën', 'knop lijn', () => categorievenster(categorieen, ctx))] }),
      lijst(ctx, { pad: 'bibliotheek', titel: 'Lessen', school: false, zoek: 'Zoek op titel, onderwerp of les-ID',
        filters: [{ naam: 'status', label: 'Status', keuzes: [['', 'Niet in het archief'], ...Object.entries(STATUS).map(([k, [n]]) => [k, n]), ['alle', 'Alle lessen']] }, { naam: 'categorie', label: 'Categorie', keuzes: [['', 'Alle categorieën'], ...categorieen.map((c) => [c.id, c.naam])] }, { naam: 'niveau', label: 'Niveau', keuzes: [['', 'Alle niveaus'], ...NIVEAUS.map((n) => [n, n])] }, { naam: 'toegang', label: 'Toegang', keuzes: [['', 'Alles'], ...toegang] }],
        bulk: magPubliceren ? [{ naam: 'Publiceer', doe: veel('les-publiceren', 'Lessen publiceren') }, { naam: 'Zet in het archief', doe: veel('les-archiveren', 'Lessen archiveren') }] : [],
        kolommen: [{ naam: 'Titel', sorteer: 'titel', cel: (b) => link(b.titel, 'les', b.id) }, { naam: 'Categorie', cel: (b) => b.categorie }, { naam: 'Niveau', sorteer: 'niveau', cel: (b) => maak('span', { class: 'niveau' }, b.niveau) }, { naam: 'Soort', cel: (b) => b.vorm }, { naam: 'Toegang', cel: (b) => (b.toegang.stand === b.toegang.normaal ? toegangsnaam[b.toegang.normaal] : `${toegangsnaam[b.toegang.stand]}, tot ${moment(b.toegang.tot)}`) }, { naam: 'Laatst gewijzigd', sorteer: 'gewijzigd', cel: (b) => [dag(b.gewijzigd), b.voor && `, voor ${b.voor}`].filter(Boolean).join('') }, { naam: 'Status', cel: (b) => maak('div', {}, stand(...STATUS[b.status]), b.versie && maak('p', {}, `Versie ${b.versie}${b.veranderd ? ', met nieuwe wijzigingen' : ''}`), b.gepland && maak('p', {}, moment(b.gepland))) }],
        leeg: 'Er staan nog geen lessen in de centrale bibliotheek.', leegActie: knop('Maak de eerste les', 'knop', nieuw) }),
    ];
  });

  // Categorieën: naam, volgorde, en aan of uit
  function categorievenster(begin, ctx) {
    let rijen = begin.map((c) => ({ ...c }));
    const doos = maak('div', { class: 'delenkaart' }), nummer = nieuwNummer();
    const teken = (focus) => { doos.replaceChildren(maak('ul', { class: 'delenkaart' }, rijen.map((c, i) => { const naam = invoer(`naam-${i}`, c.naam, { maxlength: 60, 'aria-label': `Naam van categorie ${i + 1}` }), aan = maak('input', { type: 'checkbox', checked: !c.uit, autocomplete: 'off' }); naam.addEventListener('input', () => { c.naam = naam.value; }); aan.addEventListener('change', () => { c.uit = aan.checked ? 0 : 1; });
      const schuif = (d) => { [rijen[i], rijen[i + d]] = [rijen[i + d], rijen[i]]; teken(`${i + d}-${d}`); };
      return maak('li', { class: 'vraagkaart' }, naam, maak('div', { class: 'acties' }, maak('label', { class: 'vinkrij' }, aan, 'Zichtbaar'), knop('Omhoog', 'link', () => schuif(-1), { disabled: i === 0, 'data-f': `${i}--1` }), knop('Omlaag', 'link', () => schuif(1), { disabled: i === rijen.length - 1, 'data-f': `${i}-1` }), !c.lessen && knop('Haal weg', 'link', () => { rijen = rijen.filter((x) => x !== c); teken(); }), c.lessen > 0 && maak('span', { class: 'zacht' }, tel(c.lessen, 'les', 'lessen')))); })),
    knop('Categorie toevoegen', 'knop lijn', () => { rijen.push({ naam: '', uit: 0, lessen: 0 }); teken(); doos.querySelector('li:last-child input').focus(); })); if (focus) (doos.querySelector(`[data-f="${focus}"]:not(:disabled)`) ?? doos.querySelector('input')).focus(); };
    teken();
    const vak = venster('Categorieën', [uitleg('Een categorie met lessen kun je niet weghalen. Je kunt hem wel onzichtbaar maken voor docenten.'), doos, maak('div', { class: 'knoppen' }, knop('Opslaan', 'knop', async () => { await stuur('PUT', 'categorieen', { lijst: rijen, nummer }); vak.close(); meld('De categorieën zijn opgeslagen.'); ctx.ververs(); }), knop('Annuleren', 'knop lijn', () => vak.close()))]);
  }

  pagina('websitelessen', { titel: 'Lessen van de website', menu: 'bibliotheek', recht: RECHT, school: false }, (ctx) => [
    kop('Lessen van de website', { terug: ['Bibliotheek', adres('bibliotheek')], onder: 'Deze lessen staan al op English Hub. Je ziet ze hier om dubbel werk te voorkomen.' }),
    kaart(null, uitleg('Van een leesles kun je een bewerkbare kopie maken. De les op de website verandert dan niet. Grammatica en schrijven kun je hier bekijken, maar nog niet kopiëren.')),
    lijst(ctx, { pad: 'websitelessen', titel: 'Lessen van de website', school: false, zoek: 'Zoek op titel of onderwerp', sleutel: (l) => l.sleutel,
      filters: [{ naam: 'soort', label: 'Soort', keuzes: [['', 'Alles'], ['Lezen', 'Lezen'], ['Grammatica', 'Grammatica'], ['Schrijven', 'Schrijven']] }, { naam: 'niveau', label: 'Niveau', keuzes: [['', 'Alle niveaus'], ...['A1', 'A2', 'B1', 'B2'].map((n) => [n, n])] }],
      kolommen: [{ naam: 'Titel', cel: (l) => maak('a', { href: l.adres, target: '_blank', rel: 'noopener' }, l.titel) }, { naam: 'Onderwerp', cel: (l) => l.extra }, { naam: 'Soort', cel: (l) => l.soort }, { naam: 'Niveau', cel: (l) => maak('span', { class: 'niveau' }, l.niveau) }, { naam: 'Actie', cel: (l) => (l.kopie ? knop('Maak een kopie', 'link', async () => { const { id } = await stuur('POST', 'websitelessen/kopie', { sleutel: l.sleutel }); meld('De kopie staat klaar als concept.'); ga('les', id); }, { 'aria-label': `Maak een kopie van ${l.titel}` }) : 'Alleen bekijken') }] }),
  ]);

  // ==================== EEN LES ====================

  const TABS = [['bewerken', 'Bewerken'], ['controle', 'Controleren en publiceren'], ['voorbeeld', 'Voorbeeld'], ['toegang', 'Toegang'], ['versies', 'Versies'], ['klassen', 'Klassen']];
  pagina('les', { titel: 'Les', menu: 'bibliotheek', recht: RECHT, school: false }, async (ctx) => {
    const les = await haal(`bibliotheek/${ctx.id}`), TAB = TABS.filter(([t]) => t !== 'toegang' || mag('aanbod')), tab = TAB.some(([t]) => t === ctx.tab) ? ctx.tab : les.status === 'gearchiveerd' ? 'versies' : 'bewerken';
    const actief = les.versies.find((v) => v.nu);
    return [
      kop(les.titel, { terug: ['Bibliotheek', adres('bibliotheek')], onder: [stand(...STATUS[les.status]), ' ', [les.niveau, actief && `versie ${actief.nummer}`, les.veranderd && 'er zijn wijzigingen die nog niet zijn gepubliceerd', les.gepland && `verschijnt op ${moment(les.gepland)}`, les.herkomst].filter(Boolean).join(' · ')], acties: knop('Maak een kopie', 'knop lijn', async () => { const { id } = await stuur('POST', `bibliotheek/${les.id}/kopie`); meld('De kopie staat klaar als concept.'); ga('les', id); }) }),
      tabs(ctx, TAB.map(([s, n]) => [s, n, s === 'versies' ? les.versies.length : s === 'klassen' ? les.klassen.length : undefined]), tab),
      await { bewerken, controle, voorbeeld, versies, klassen, toegang: () => Beheer.toegangsblok(`les:${les.id}`) }[tab](les, ctx),
    ].flat();
  });

  // ---------- Bewerken ----------
  // Alles wat je typt, komt meteen in "w". Pas met "Opslaan" gaat het naar de server.

  function bewerken(les, ctx) {
    if (les.status === 'gearchiveerd') return [letOp('Deze les staat in het archief. Haal hem eerst terug bij “Controleren en publiceren”.')];
    const w = structuredClone(les.werk), k = les.keuzes, over = { titel: les.titel, categorie: les.categorieId, niveau: les.niveau, volgorde: les.volgorde, toegewezen: les.toegewezen };
    let revisie = les.revisie, vuil = false, bestandInfo = [...les.bestanden];
    const doos = maak('div', { class: 'bewerkdeel' }), melding = maak('p', { role: 'status' }, 'Alles is opgeslagen.'), som = maak('b');
    const raak = () => { vuil = true; melding.textContent = 'Je hebt nog niet opgeslagen.'; };
    Beheer.bewaak(() => vuil && doos.isConnected);
    // Koppelt een veld aan een plek in de les
    const bij = (vak, zet) => { vak.addEventListener('input', () => { zet(vak.type === 'checkbox' ? vak.checked : vak.value); raak(); }); return vak; };
    const tekst = (doel, naam, kenmerken) => bij(invoer(naam, doel[naam], kenmerken), (x) => { doel[naam] = x; });
    const vlak = (doel, naam, kenmerken) => bij(gebied(naam, doel[naam], kenmerken), (x) => { doel[naam] = x; });
    const nummer = (doel, naam, kenmerken) => bij(getalveld(naam, doel[naam], kenmerken), (x) => { doel[naam] = x === '' ? null : Number(x); });
    const keus = (doel, naam, keuzes, kenmerken) => bij(kies(naam, keuzes, doel[naam] ?? '', kenmerken), (x) => { doel[naam] = x; });
    const EN = { lang: 'en', spellcheck: 'true' };
    const telPunten = () => { som.textContent = tel(w.vragen.reduce((n, v) => n + (Number(v.punten) || 0), 0), 'punt', 'punten'); };

    // ---- Vragen ----
    const vragenvak = maak('div', { class: 'delenkaart' });
    function vraagkaart(v, i) {
      const soort = keus(v, 'soort', [['kies', 'Meerkeuze'], ['waar', 'Waar of niet waar'], ['typ', 'Zelf typen']]);
      soort.addEventListener('change', () => { v.goed = v.soort === 'typ' ? [] : null; if (v.soort === 'kies') v.opties = v.opties?.length ? v.opties : ['', '', '']; tekenVragen(); });
      const antwoord = v.soort === 'kies' ? maak('fieldset', { class: 'groepje formulier' }, maak('legend', {}, 'Antwoorden. Zet het rondje bij het goede antwoord.'),
        v.opties.map((o, n) => { const r = maak('input', { type: 'radio', name: `goed-${v.id}`, autocomplete: 'off', 'aria-label': `Antwoord ${'ABCDEFGH'[n]} is goed` }), t = invoer(`optie-${v.id}-${n}`, o, { ...EN, maxlength: 300, 'aria-label': `Antwoord ${'ABCDEFGH'[n]}` }); r.checked = v.goed === n; r.addEventListener('change', () => { v.goed = n; raak(); }); bij(t, (x) => { v.opties[n] = x; });
          return maak('div', { class: 'optierij' }, maak('label', { class: 'kiesvak' }, r), t, knop([icoon('sluit'), maak('span', { class: 'verborgen' }, `Haal antwoord ${'ABCDEFGH'[n]} weg`)], 'kleineknop', () => { v.opties.splice(n, 1); v.goed = v.goed === n ? null : v.goed > n ? v.goed - 1 : v.goed; raak(); tekenVragen(); }, { disabled: v.opties.length <= 2 })); }),
        v.opties.length < 8 && knop('Antwoord toevoegen', 'link', () => { v.opties.push(''); raak(); tekenVragen(`optie-${v.id}-${v.opties.length - 1}`); }))
        : v.soort === 'waar' ? veld('Het goede antwoord', bij(kies(`goed-${v.id}`, [['', 'Kies'], ['0', 'True (waar)'], ['1', 'False (niet waar)']], v.goed === null ? '' : String(v.goed)), (x) => { v.goed = x === '' ? null : Number(x); }))
          : veld('Goede antwoorden', bij(gebied(`goed-${v.id}`, (v.goed ?? []).join('\n'), { ...EN, rows: 3 }), (x) => { v.goed = x.split('\n').map((r) => r.trim()).filter(Boolean); }), 'Zet elk goed antwoord op een eigen regel. Hoofdletters maken niet uit.');
      const punten = nummer(v, 'punten', { min: 0, max: 20 });
      punten.addEventListener('input', telPunten);
      const schuif = (d) => { const j = i + d; [w.vragen[i], w.vragen[j]] = [w.vragen[j], w.vragen[i]]; raak(); tekenVragen(`schuif-${v.id}-${d}`); };
      return maak('fieldset', { class: 'vraagkaart' }, maak('legend', { class: 'verborgen' }, `Vraag ${i + 1}`), maak('div', { class: 'kaartkop' }, maak('h3', {}, `Vraag ${i + 1}`), maak('div', { class: 'acties' }, knop('Omhoog', 'link', () => schuif(-1), { disabled: i === 0, 'data-f': `schuif-${v.id}--1` }), knop('Omlaag', 'link', () => schuif(1), { disabled: i === w.vragen.length - 1, 'data-f': `schuif-${v.id}-1` }), knop('Haal weg', 'link', async () => { if (v.vraag && !await School.zeker('Vraag weghalen', `“${v.vraag}”`, 'Haal weg', 'Annuleren')) return; w.vragen.splice(i, 1); raak(); tekenVragen(); }, { 'aria-label': `Haal vraag ${i + 1} weg` }))),
        veld('De vraag', bij(gebied(`vraag-${v.id}`, v.vraag, { ...EN, rows: 2, maxlength: 500 }), (x) => { v.vraag = x; })), rij(veld('Soort vraag', soort), veld('Punten', punten), veld('Leesdoel', keus(v, 'doel', k.doelen.map((d) => [d, d])))), antwoord,
        veld('Uitleg bij het antwoord', bij(gebied(`uitleg-${v.id}`, v.uitleg, { ...EN, rows: 2, maxlength: 800 }), (x) => { v.uitleg = x; }), 'De leerling ziet dit pas na het inleveren.'));
    }
    function tekenVragen(focus) {
      vragenvak.replaceChildren(...w.vragen.map(vraagkaart), knop('Vraag toevoegen', 'knop lijn', () => { const v = { id: crypto.randomUUID(), soort: 'kies', vraag: '', opties: ['', '', ''], goed: null, uitleg: '', punten: 1, doel: k.doelen[0] }; w.vragen.push(v); raak(); tekenVragen(`vraag-${v.id}`); }));
      telPunten();
      if (focus) (vragenvak.querySelector(`[name="${focus}"], [data-f="${focus}"]:not(:disabled)`) ?? vragenvak.querySelector('button'))?.focus();
    }

    // ---- Bestanden en links ----
    const bestandvak = maak('div', { class: 'delenkaart' });
    function tekenBestanden() {
      bestandvak.replaceChildren(
        bestandInfo.length ? tabel('Bestanden bij deze les', ['Bestand', 'Voor wie', 'Versie', 'Actie'], bestandInfo.map((b) => [maak('a', { href: `/api/beheer/bestanden/${b.id}/download` }, b.naam), VOOR[b.doelgroep], b.nieuwer ? maak('div', {}, `Versie ${b.versie}. `, knop('Er is een nieuwere versie. Gebruik die.', 'link', async () => { const n = await haal(`bestanden/${b.nieuwer}`); vervang(b.id, n); })) : `Versie ${b.versie}`, knop('Haal weg', 'link', () => { w.bestanden = w.bestanden.filter((x) => x !== b.id); bestandInfo = bestandInfo.filter((x) => x.id !== b.id); raak(); tekenBestanden(); }, { 'aria-label': `Haal ${b.naam} weg` })])) : leeg('Er zitten nog geen bestanden bij deze les.'),
        maak('div', { class: 'knoppen' }, knop('Bestand uploaden', 'knop lijn', () => uploadvenster({}, async (id) => voegBij(await haal(`bestanden/${id}`)))), knop('Kies een bestand dat er al is', 'knop lijn', kiesBestand)),
        maak('h3', {}, 'Links'), ...w.links.map((l, i) => maak('div', { class: 'velden-rij twee-kolom' }, veld('Naam van de link', bij(invoer(`linknaam-${i}`, l.naam, { maxlength: 120 }), (x) => { l.naam = x; })), veld('Adres', bij(invoer(`linkadres-${i}`, l.adres, { maxlength: 300, spellcheck: 'false' }), (x) => { l.adres = x; })), knop('Haal weg', 'link', () => { w.links.splice(i, 1); raak(); tekenBestanden(); }, { 'aria-label': `Haal link ${i + 1} weg` }))),
        knop('Link toevoegen', 'link', () => { w.links.push({ naam: '', adres: '' }); raak(); tekenBestanden(); bestandvak.querySelector(`[name="linknaam-${w.links.length - 1}"]`).focus(); }), uitleg('Een pagina van English Hub, bijvoorbeeld les.html?les=a2/past-simple, of een adres dat begint met https://'));
    }
    const voegBij = (b) => { if (!w.bestanden.includes(b.id)) { w.bestanden.push(b.id); bestandInfo.push({ ...b, nieuwer: null }); raak(); } tekenBestanden(); };
    const vervang = (oud, n) => { w.bestanden = w.bestanden.map((x) => (x === oud ? n.id : x)); bestandInfo = bestandInfo.map((x) => (x.id === oud ? { ...n, nieuwer: null } : x)); raak(); tekenBestanden(); };
    async function kiesBestand() {
      const { rijen } = await haal('bestanden', { sorteer: 'gemaakt-af' }), vrij = rijen.filter((b) => !w.bestanden.includes(b.id));
      if (!vrij.length) throw new ServerFout(400, { nl: 'Er is geen ander bestand. Upload er eerst een.' });
      formVenster('Kies een bestand', [veld('Bestand', kies('id', vrij.map((b) => [b.id, `${b.naam} (${VOOR[b.doelgroep].toLowerCase()})`])))], 'Zet bij de les', ({ id }) => { voegBij(vrij.find((b) => b.id === id)); }, { uitleg: 'Je ziet de 25 nieuwste bestanden.' });
    }

    // ---- De hele pagina ----
    const vorm = keus(w, 'vorm', k.vormen);
    vorm.addEventListener('change', teken);
    const deel = (titel, ...rest) => kaart(titel, maak('div', { class: 'formulier' }, rest));
    function teken() {
      tekenVragen(); tekenBestanden();
      doos.replaceChildren(...[
        deel('Over deze les', veld('Titel', tekst(over, 'titel', { ...EN, maxlength: 140, required: true })), rij(veld('Categorie', keus(over, 'categorie', k.categorieen.map((c) => [c.id, c.naam]))), veld('Niveau', keus(over, 'niveau', k.niveaus.map((n) => [n, n]))), veld('Soort les', vorm)),
          rij(veld('Tijd in minuten', nummer(w, 'duur', { min: 1, max: 600 })), veld('Taal van de instructie', keus(w, 'taal', [['en', 'Engels'], ['nl', 'Nederlands']]))), maak('p', {}, maak('b', {}, 'Toegang: '), Object.fromEntries(k.toegang)[les.toegang.stand], les.toegang.stand !== les.toegang.normaal && ` (tijdelijk, tot ${moment(les.toegang.tot)})`, '. ', mag('aanbod') ? link('Verander de toegang', 'les', [les.id, 'toegang']) : 'De eigenaar bepaalt dit.'),
          maak('fieldset', { class: 'groepje vinken' }, maak('legend', {}, 'Vaardigheden'), maak('div', { class: 'vinkraster' }, k.vaardigheden.map((x) => maak('label', { class: 'vinkrij' }, bij(maak('input', { type: 'checkbox', autocomplete: 'off', checked: w.vaardigheden.includes(x) }), (aan) => { w.vaardigheden = aan ? [...w.vaardigheden, x] : w.vaardigheden.filter((y) => y !== x); }), x)))),
          rij(veld('Onderwijssoort', tekst(w, 'onderwijssoort', { maxlength: 60, placeholder: 'vmbo-tl, havo' })), veld('Leerjaar', tekst(w, 'leerjaar', { maxlength: 40, placeholder: '2 en 3' })), veld('Volgorde in de lijst', nummer(over, 'volgorde', { min: 0, max: 9999 }), 'Een laag getal staat bovenaan.')),
          rij(veld('Onderwerp', tekst(w, 'onderwerp', { ...EN, maxlength: 120 })), veld('Land', tekst(w, 'land', { maxlength: 60, placeholder: 'UK, USA' })), veld('Datum van het onderwerp', bij(datumveld('datum', w.datum), (x) => { w.datum = x || null; }), 'Bijvoorbeeld de dag van een feest.')),
          k.magPubliceren && veld('Wie werkt hieraan?', keus(over, 'toegewezen', [['', 'Niemand in het bijzonder'], ...k.redacteuren.map((r) => [r.id, r.naam])]), 'Een redacteur ziet alleen lessen die aan hem of haar zijn toegewezen.')),
        deel('Leerdoel en instructie', veld('Leerdoel', vlak(w, 'leerdoel', { ...EN, rows: 2, maxlength: 400 })), veld('Instructie voor de leerling', vlak(w, 'instructie', { ...EN, rows: 3, maxlength: 1500 }))),
        w.vorm === 'lezen' && deel('De tekst', rij(veld('Kop boven de tekst', tekst(w.tekst, 'kop', { ...EN, maxlength: 160 })), veld('Soort tekst', tekst(w.tekst, 'genre', { ...EN, maxlength: 60, placeholder: 'Newspaper article' }))), veld('Tekst', vlak(w.tekst, 'inhoud', { ...EN, rows: 14, maxlength: 12000 }), 'Zet een lege regel tussen twee alinea’s.')),
        ['lezen', 'vragen'].includes(w.vorm) && kaart('Vragen', [maak('div', { class: 'velden-rij twee-kolom' }, maak('p', {}, 'De vragen zijn samen ', som, ' waard.'), veld('Puntentotaal', nummer(w, 'punten', { min: 0, max: 1200 }), 'De server controleert of dit klopt. Leeg laten mag ook.')), vragenvak]),
        w.vorm === 'schrijven' && deel('De schrijfopdracht', veld('Situatie', vlak(w.schrijf, 'situatie', { ...EN, rows: 4, maxlength: 1500 })), veld('Opdracht', vlak(w.schrijf, 'taak', { ...EN, rows: 2, maxlength: 800 })), veld('Dit moet erin staan', bij(gebied('schrijfpunten', w.schrijf.punten.join('\n'), { ...EN, rows: 4 }), (x) => { w.schrijf.punten = x.split('\n').map((r) => r.trim()).filter(Boolean); }), 'Zet elk punt op een eigen regel.'), rij(veld('Minimum aantal woorden', nummer(w.schrijf, 'min', { min: 5, max: 1000 })), veld('Maximum aantal woorden', nummer(w.schrijf, 'max', { min: 5, max: 2000 }))), veld('Modelantwoord', vlak(w, 'model', { ...EN, rows: 8, maxlength: 5000 }), 'Alleen voor de docent. Een leerling ziet dit nooit vanzelf.')),
        deel('Alleen voor de docent', veld('Tips en uitleg', vlak(w, 'docent', { rows: 5, maxlength: 5000 }), 'Leerlingen krijgen dit nooit te zien.'), veld('Bronnen', vlak(w, 'bronnen', { rows: 3, maxlength: 2000 }), 'Gaat de les over echte feiten? Schrijf op waar je ze hebt gecontroleerd.')),
        kaart('Bestanden en links', bestandvak),
      ].filter(Boolean));
    }
    teken();
    const bewaar = async () => {
      const uit = await stuur('PUT', `bibliotheek/${les.id}`, { ...over, werk: w, revisie });
      revisie = uit.revisie; vuil = false;
      melding.replaceChildren(maak('span', {}, `Opgeslagen om ${new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}. `), uit.keur.fout.length ? link(`Nog ${tel(uit.keur.fout.length, 'punt', 'punten')} voor je kunt publiceren.`, 'les', [les.id, 'controle']) : link('Klaar om te publiceren.', 'les', [les.id, 'controle']));
      if (uit.status) meld('De les was ingepland. Door je wijziging staat hij weer op “Ter controle”.');
    };
    return [les.veranderd && letOp('Deze les is gepubliceerd. Docenten zien je wijzigingen pas als je een nieuwe versie publiceert.'), doos, maak('div', { class: 'plakbalk' }, knop('Opslaan', 'knop', bewaar), melding)].filter(Boolean);
  }

  // ---------- Controleren en publiceren ----------

  function controle(les, ctx) {
    const { fout, let_op: let_, lijkt } = les.keur, p = les.keuzes.magPubliceren, actief = les.versies.find((v) => v.nu);
    const zet = async (terug) => { await stuur('POST', `bibliotheek/${les.id}/controle`, { terug }); meld(terug ? 'De les is weer een concept.' : 'De les staat klaar voor controle.'); await ctx.ververs(); };
    const plan = () => formVenster('Les inplannen', [veld('Wanneer moet de les verschijnen?', invoer('wanneer', '', { type: 'datetime-local', required: true }), 'Dit is Nederlandse tijd.')], 'Bekijk de gevolgen', async ({ wanneer }) => { await doe('les-publiceren', { les: les.id, wanneer }); });
    const actie = (soort, naam, stijl = 'knop lijn') => knop(naam, stijl, () => doe(soort, { les: les.id }));
    return [
      kaart('Controle van de server', [fout.length ? [letOp(`${tel(fout.length, 'punt moet', 'punten moeten')} eerst goed zijn.`), opsomming(fout)] : maak('p', {}, stand('Alles is compleet', 'goed')), let_.length > 0 && [maak('h3', {}, 'Kijk hier nog even naar'), opsomming(let_)],
        lijkt.length > 0 && [maak('h3', {}, 'Lijkt op een andere les'), uitleg('Jij beslist of dit echt een dubbele is.'), opsomming(lijkt.map((l) => [l.id ? link(l.titel, 'les', l.id) : l.titel, `: ${l.waarom}`]))]]),
      kaart('Publiceren', [
        maak('p', {}, { concept: 'De les is een concept. Alleen de redactie ziet hem.', controle: 'De les staat klaar voor controle.', ingepland: `De les verschijnt vanzelf op ${moment(les.gepland)}.`, gepubliceerd: `Versie ${actief?.nummer} staat in de bibliotheek. ${les.veranderd ? 'Er zijn wijzigingen die nog niet zijn gepubliceerd.' : 'Er zijn geen nieuwe wijzigingen.'}`, gearchiveerd: 'De les staat in het archief.' }[les.status]),
        !p && uitleg('Jij mag deze les bewerken. Publiceren doet iemand met het recht “Publiceren”.'),
        maak('div', { class: 'knoppen' },
          p && ['concept', 'controle'].includes(les.status) && [actie('les-publiceren', les.versies.length ? 'Publiceer als nieuwe versie' : 'Publiceer', 'knop'), knop('Plan in', 'knop lijn', plan)],
          p && les.status === 'gepubliceerd' && les.veranderd && [actie('les-publiceren', 'Publiceer de correctie als nieuwe versie', 'knop'), link('Bekijk wat er verandert', 'les', [les.id, 'versies'], { van: actief.id, naar: 'werk' }, { class: 'knop lijn' })],
          les.status === 'concept' && !p && knop('Zet klaar voor controle', 'knop', () => zet(false)), les.status === 'concept' && p && knop('Zet klaar voor controle', 'knop lijn', () => zet(false)), les.status === 'controle' && knop('Terug naar concept', 'knop lijn', () => zet(true)),
          p && ['gepubliceerd', 'ingepland'].includes(les.status) && actie('les-terugtrekken', les.status === 'ingepland' ? 'Haal uit de planning' : 'Trek de les terug'), p && les.status !== 'gearchiveerd' && actie('les-archiveren', 'Zet in het archief'), p && les.status === 'gearchiveerd' && actie('les-herstellen', 'Haal uit het archief', 'knop')),
        les.klassen.length > 0 && maak('p', {}, 'In ', link(tel(les.klassen.length, 'klas', 'klassen'), 'les', [les.id, 'klassen']), ' staat nog een eerdere versie klaar.')]),
    ];
  }

  // ---------- Voorbeeld als docent en als leerling ----------

  function voorbeeld(les, ctx) {
    let wie = ctx.filter.wie === 'docent' ? 'docent' : 'leerling', smal = ctx.filter.maat === 'telefoon';
    const vak = maak('article', { class: 'voorbeeldvak' }), balk = maak('div', { class: 'voorbeeldbalk' });
    const keuze = (naam, regels, nu, zet) => maak('div', { class: 'schakel', role: 'group', 'aria-label': naam }, regels.map(([w, t]) => { const k = maak('button', { type: 'button', 'aria-pressed': String(w === nu) }, t); k.addEventListener('click', () => { zet(w); ctx.zet({ ...ctx.filter, wie, maat: smal ? 'telefoon' : '' }); vul().catch(Beheer.toonFout); }); return k; }));
    async function vul() {
      balk.replaceChildren(maak('p', {}, maak('b', {}, 'Voorvertoning. '), 'Dit is de werkversie. Je antwoorden worden niet bewaard en tellen niet mee.'), keuze('Wie kijkt er?', [['leerling', 'Leerling'], ['docent', 'Docent']], wie, (w) => { wie = w; }), keuze('Hoe breed?', [['computer', 'Computer'], ['telefoon', 'Telefoon']], smal ? 'telefoon' : 'computer', (w) => { smal = w === 'telefoon'; }), knop([icoon('print'), 'Afdrukken'], 'knop lijn', () => window.print()));
      const v = await haal(`bibliotheek/${les.id}/voorbeeld`, { wie }), docent = wie === 'docent', { inhoud, sleutel } = v;
      const bestanden = les.bestanden.filter((b) => docent || b.doelgroep === 'leerling');
      vak.className = `voorbeeldvak${smal ? ' telefoon' : ''}`;
      vak.replaceChildren(...[maak('h2', { lang: 'en' }, v.titel), maak('p', { class: 'zacht' }, `${les.niveau}${les.werk.duur ? ` · ${les.werk.duur} minuten` : ''}`), docent && les.werk.leerdoel && maak('p', { lang: 'en' }, maak('b', {}, 'Learning goal: '), les.werk.leerdoel),
        les.werk.vorm === 'bestanden' ? maak('p', { lang: 'en' }, les.werk.instructie) : inhoud.vorm === 'schrijven' ? schrijfdeel(inhoud, sleutel) : leesdeel(inhoud, sleutel),
        bestanden.length > 0 && maak('section', {}, maak('h3', { lang: 'en' }, 'Files'), maak('ul', { class: 'opsomming' }, bestanden.map((b) => maak('li', {}, maak('a', { href: `/api/beheer/bestanden/${b.id}/download` }, b.naam), docent && ` (${VOOR[b.doelgroep].toLowerCase()})`)))),
        docent && les.werk.docent && maak('section', { class: 'oorzaak ja' }, maak('h3', {}, 'Voor de docent'), maak('p', { class: 'logregel' }, les.werk.docent))].flat(Infinity).filter(Boolean));
    }
    const leesdeel = (inhoud, sleutel) => inhoud.delen.map((deel, d) => maak('section', { class: 'delenkaart' }, Weergave.maakBijTekst(inhoud, d), maak('h3', { lang: 'en' }, deel.kop), maak('p', { lang: inhoud.taal }, deel.opdracht), inhoud.vragen.filter((x) => x.deel === d).map((x) => maak('div', { class: 'vraagkaart' }, maak('b', {}, `${x.id}.`), Weergave.maakVraag(x, {}), sleutel && maak('div', { class: 'oorzaak ja' }, maak('p', {}, maak('b', {}, 'Antwoord: '), maak('span', { lang: 'en' }, sleutel.vragen[x.id].toon), ` (${tel(sleutel.vragen[x.id].punten, 'punt', 'punten')})`), sleutel.vragen[x.id].uitleg && maak('p', { lang: 'en' }, sleutel.vragen[x.id].uitleg))))));
    const schrijfdeel = (inhoud, sleutel) => maak('section', { class: 'delenkaart' }, Weergave.maakOpdracht(inhoud, { kopjes: 'h3' }), inhoud.woorden && maak('p', { lang: 'en' }, `Write ${inhoud.woorden[0]}–${inhoud.woorden[1]} words.`), sleutel ? maak('div', { class: 'oorzaak ja' }, maak('h3', {}, 'Modelantwoord'), sleutel.model.map((a) => maak('p', { lang: 'en' }, a.t))) : gebied('proef', '', { rows: 8, 'aria-label': 'Hier schrijft de leerling' }));
    vul().catch((fout) => vak.replaceChildren(Beheer.foutvak(fout, vul)));
    return [balk, vak];
  }

  // ---------- Versies ----------

  function versies(les, ctx) {
    const van = ctx.filter.van ?? les.versies.find((v) => v.nu)?.id ?? les.versies[0]?.id, naar = ctx.filter.naar ?? 'werk', vak = maak('div', { class: 'verschillen', role: 'status' });
    const keuzes = [...les.versies.map((v) => [v.id, `Versie ${v.nummer}${v.nu ? ' (staat online)' : ''}`]), ['werk', 'De werkversie van nu']];
    const kVan = kies('van', keuzes, van), kNaar = kies('naar', keuzes, naar);
    const vergelijk = async () => {
      ctx.zet({ ...ctx.filter, van: kVan.value, naar: kNaar.value });
      if (kVan.value === kNaar.value) return vak.replaceChildren(uitleg('Kies twee verschillende versies.'));
      const { verschillen } = await haal(`bibliotheek/${les.id}/vergelijk`, { van: kVan.value, naar: kNaar.value });
      vak.replaceChildren(...(verschillen.length ? verschillen.map((v) => maak('section', {}, maak('h3', {}, v.wat), maak('div', { class: 'verschil2' }, maak('div', {}, maak('b', {}, 'Oud'), v.oud || 'Leeg'), maak('div', {}, maak('b', {}, 'Nieuw'), v.nieuw || 'Leeg')))) : [uitleg('Deze twee versies zijn precies gelijk.')]));
    };
    for (const k of [kVan, kNaar]) k.addEventListener('change', () => vergelijk().catch(Beheer.toonFout));
    if (les.versies.length) vergelijk().catch(Beheer.toonFout);
    return [
      kaart('Alle versies', les.versies.length ? tabel('Versies', ['Versie', 'Gepubliceerd', 'Waarom', 'Nu in gebruik', 'Actie'], les.versies.map((v) => [maak('div', {}, `Versie ${v.nummer} `, v.nu && stand('Staat online', 'goed')), `${moment(v.gemaakt)}${v.door ? `, ${v.door}` : ''}`, v.notitie, `${tel(v.gebruik.klassen, 'klas', 'klassen')}, ${tel(v.gebruik.bezig, 'leerling bezig', 'leerlingen bezig')}`, !v.nu && les.keuzes.magPubliceren && les.status !== 'gearchiveerd' ? knop('Zet terug', 'link', () => doe('versie-herstellen', { les: les.id, versie: v.id }), { 'aria-label': `Zet versie ${v.nummer} terug` }) : '–'])) : leeg('Deze les is nog niet gepubliceerd.')),
      les.versies.length > 0 && kaart('Vergelijken', [maak('div', { class: 'velden-rij twee-kolom' }, veld('Oud', kVan), veld('Nieuw', kNaar)), vak]),
    ].filter(Boolean);
  }

  // ---------- Een correctie in klassen ----------

  function klassen(les) {
    const vakjes = new Map();
    return [kaart('Klassen met een eerdere versie', les.klassen.length ? [uitleg('Een leerling die al bezig is, gaat standaard verder in de versie waarin hij of zij begon. Moet een fout echt overal weg? Kies dan de klassen. Wie nog niet is begonnen, krijgt de nieuwe versie. Antwoorden en beoordelingen van de anderen blijven bewaard.'),
      tabel('Klassen', ['Kies', 'School', 'Klas', 'Versie', 'Leerlingen', 'Al begonnen'], les.klassen.map((k) => { const v = maak('input', { type: 'checkbox', autocomplete: 'off', 'aria-label': `Kies ${k.klas}` }); vakjes.set(k.onderdeel, v); return [maak('label', { class: 'vinkrij' }, v), k.school, k.klas, `Versie ${k.versie}`, k.leden, k.begonnen]; })),
      les.keuzes.magPubliceren && maak('div', { class: 'knoppen' }, knop('Bekijk wat de correctie doet', 'knop', async () => { const onderdelen = [...vakjes].filter(([, v]) => v.checked).map(([id]) => id); if (!onderdelen.length) throw new ServerFout(400, { nl: 'Kies eerst een of meer klassen.' }); await doe('correctie-doorvoeren', { les: les.id, onderdelen }); }))]
      : leeg('Er is geen klas die nog een eerdere versie gebruikt.'))];
  }

  // ==================== BESTANDEN ====================

  async function stuurBestand(bestand, { doelgroep, groep }) {
    let antwoord;
    try { antwoord = await fetch(`/api/beheer/bestanden?${new URLSearchParams({ naam: bestand.name, doelgroep, ...(groep && { groep }) })}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream', 'X-English-Hub': '1' }, body: bestand, signal: AbortSignal.timeout(180000) }); } catch { throw new ServerFout(0, { code: 'offline', nl: 'Het uploaden is niet gelukt. Er is geen verbinding met de server.' }); }
    const uit = await antwoord.json().catch(() => ({ nl: 'De server gaf geen goed antwoord.' }));
    if (!antwoord.ok) throw new ServerFout(antwoord.status, uit);
    return uit;
  }
  function uploadvenster({ groep = null, doelgroep = 'docent', naam } = {}, klaar) {
    const bestand = maak('input', { type: 'file', name: 'bestand', accept: '.pdf,.docx,.pptx,.png,.jpg,.jpeg', required: true });
    formVenster(groep ? 'Nieuwe versie uploaden' : 'Bestand uploaden', [veld('Bestand', bestand, 'Een PDF, Word-bestand (docx), PowerPoint (pptx) of afbeelding. Maximaal 20 MB.'), veld('Voor wie is het?', kies('doelgroep', Object.entries(VOOR), doelgroep), 'Zet een antwoordblad altijd op “Alleen docenten”.')], 'Upload en controleer', async (g) => {
      const [b] = bestand.files;
      if (!b) throw new ServerFout(400, { nl: 'Kies eerst een bestand.' });
      if (b.size > 20 * 1024 * 1024) throw new ServerFout(400, { nl: 'Dit bestand is te groot. Er past maximaal 20 MB in.' });
      const uit = await stuurBestand(b, { doelgroep: g.doelgroep, groep });
      meld(uit.zelfde ? 'Dit is precies hetzelfde bestand. Er is geen nieuwe versie gemaakt.' : uit.dubbel ? `Het bestand is goed. Let op: ${uit.dubbel} heeft dezelfde inhoud.` : 'Het bestand opent goed en is opgeslagen.');
      await klaar(uit.id);
    }, { uitleg: naam ? `Je vervangt ${naam}. De oude versie blijft bewaard.` : 'De server controleert of het bestand echt opent.' });
  }
  const SOORTEN = [['pdf', 'PDF'], ['docx', 'Word'], ['pptx', 'PowerPoint'], ['png', 'Afbeelding (png)'], ['jpg', 'Afbeelding (jpg)']];
  const goed = (c) => stand(c.goed ? 'Opent goed' : 'Opent niet', c.goed ? 'goed' : 'fout');
  pagina('bestanden', { titel: 'Bestanden', recht: RECHT, school: false }, (ctx) => [
    kop('Bestanden', { onder: 'Bestanden bij lessen in de centrale bibliotheek.', acties: knop('Bestand uploaden', 'knop', () => uploadvenster({}, (id) => ga('bestand', id))) }),
    lijst(ctx, { pad: 'bestanden', titel: 'Bestanden', school: false, zoek: 'Zoek op naam', filters: [{ naam: 'stand', label: 'Stand', keuzes: [['', 'In gebruik of beschikbaar'], ['kapot', 'Opent niet goed'], ['archief', 'In het archief']] }, { naam: 'soort', label: 'Soort', keuzes: [['', 'Alle soorten'], ...SOORTEN] }, { naam: 'doelgroep', label: 'Voor wie', keuzes: [['', 'Iedereen'], ...Object.entries(VOOR)] }],
      kolommen: [{ naam: 'Bestand', sorteer: 'naam', cel: (b) => link(b.naam, 'bestand', b.id) }, { naam: 'Voor wie', cel: (b) => VOOR[b.doelgroep] }, { naam: 'Versie', cel: (b) => String(b.versie) }, { naam: 'Grootte', sorteer: 'grootte', rechts: true, cel: (b) => grootte(b.grootte) }, { naam: 'Gebruikt in', cel: (b) => (b.gebruik.length ? tel(new Set(b.gebruik.map((g) => g.id)).size, 'les', 'lessen') : 'Nergens') }, { naam: 'Controle', cel: (b) => goed(b.controle) }],
      leeg: 'Er zijn nog geen bestanden geüpload.' }),
  ]);
  pagina('bestand', { titel: 'Bestand', menu: 'bestanden', recht: RECHT, school: false }, async (ctx) => {
    const b = await haal(`bestanden/${ctx.id}`), gebruik = b.versies.flatMap((v) => v.gebruik.map((g) => ({ ...g, versie: v.versie })));
    return [
      kop(b.naam, { terug: ['Alle bestanden', adres('bestanden')], onder: `${VOOR[b.doelgroep]} · ${grootte(b.grootte)} · versie ${b.versie}`, acties: [maak('a', { class: 'knop', href: `/api/beheer/bestanden/${b.id}/download` }, icoon('download'), 'Downloaden'), mag('aanbod') && link('Toegang', 'toegangsregel', `bestand:${b.groep}`, {}, { class: 'knop lijn' }), !b.archief && knop('Nieuwe versie uploaden', 'knop lijn', () => uploadvenster({ groep: b.groep, doelgroep: b.doelgroep, naam: b.naam }, (id) => ga('bestand', id))), mag('publicatie') && knop(b.archief ? 'Haal uit het archief' : 'Zet in het archief', 'knop lijn', () => doe(b.archief ? 'bestand-herstellen' : 'bestand-archiveren', { bestand: b.id }))] }),
      b.archief && letOp('Dit bestand staat in het archief. Lessen die het al gebruiken, blijven werken.'),
      kaart('Waar wordt dit bestand gebruikt?', gebruik.length ? [tabel('Gebruik', ['Les', 'Waar', 'Versie van het bestand'], gebruik.map((g) => [link(g.titel, 'les', g.id), g.waar, `Versie ${g.versie}`])), uitleg('Een nieuwe versie verandert deze lessen niet vanzelf. Je kiest de nieuwe versie in de les, en publiceert daarna.')] : leeg('Dit bestand wordt nog nergens gebruikt.')),
      kaart('Versies', tabel('Versies', ['Versie', 'Naam', 'Geüpload', 'Grootte', 'Controle', 'Actie'], b.versies.map((v) => [`Versie ${v.versie}`, v.naam, moment(v.gemaakt), grootte(v.grootte), maak('div', {}, goed(v.controle), maak('p', {}, v.controle.uitleg)), maak('a', { href: `/api/beheer/bestanden/${v.id}/download` }, 'Downloaden')]))),
    ];
  });
  Object.assign(lijsten, { NIVEAUS });
})();
