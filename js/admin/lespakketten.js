'use strict';

// Beheer van de docentenbibliotheek: de losse lessen en de lespakketten. Elke les heeft vijf tabbladen:
//   Over de les, Bestanden, Controleren en publiceren, Gratis of betaald, Versies
// Alles wat je hier verandert, is de werkversie. Bezoekers zien pas iets als je publiceert.

(() => {
  const { maak, icoon, knop, haal, stuur, mag, pagina, adres, ga, link, kop, kaart, tabs, stand, leeg, uitleg, letOp, opsomming, tabel, veld, invoer, gebied, datumveld, getalveld, kies, rij, formVenster, doe, doeVeel, meld, lijst, geld, dag, moment, tel, getal, bedragVeld, ServerFout } = Beheer;

  const STATUS = { concept: ['Concept', 'rustig'], controle: ['Ter controle', 'let'], ingepland: ['Ingepland', 'bezig'], gepubliceerd: ['Online', 'goed'], gearchiveerd: ['In het archief', 'rustig'] };
  const RECHT = ['redactie', 'publicatie'];
  const grootte = (n) => (n > 1e6 ? `${getal(Math.round(n / 1e5) / 10)} MB` : `${getal(Math.max(1, Math.round(n / 1000)))} kB`);
  const NAAM = { pdf: 'pdf', docx: 'Word', pptx: 'PowerPoint', mp3: 'audio', png: 'afbeelding', jpg: 'afbeelding' };
  const toegangTekst = (r) => (r.ingetrokken ? stand('Ingetrokken', 'fout') : r.gratis ? stand('Gratis', 'goed') : geld(r.prijs));
  const zipAdres = (id, wat, versie = 'werk') => `/api/beheer/lespakketten/${id}/zip?${new URLSearchParams({ wat, versie })}`;
  const downloadLink = (tekst, naar, klas = 'knop lijn') => maak('a', { class: klas, href: naar, download: true }, icoon('download'), tekst);

  // ==================== DE LIJST ====================

  const nieuweLes = () => formVenster('Nieuwe les', [veld('Wat wil je maken?', kies('soort', [['les', 'Een losse les'], ['pakket', 'Een compleet lespakket'], ['reeks', 'Een lessenreeks']], 'les'), 'Een losse les is één uitleg, oefening, tekst of opdracht. Bij een lespakket horen ook een PowerPoint en een docentenhandleiding.'), veld('Titel', invoer('titel', '', { required: true, maxlength: 140, lang: 'en' }), 'Schrijf de titel in het Engels. Je kunt hem later nog veranderen.')], 'Begin', async (g, { nummer }) => { const { id } = await stuur('POST', 'lespakketten', g, nummer); ga('lespakket', id); }, { uitleg: 'De les begint als concept. Niemand anders ziet hem.' });
  const leesIn = (pakketten) => knop('Lees de startlessen in', 'knop lijn', async () => { const uit = await stuur('POST', 'lespakketten-startcollectie'); meld(`${tel(uit.nieuw.length, 'les staat', 'lessen staan')} klaar als concept.`); await Beheer.ververs(); }, { title: pakketten.map((p) => p.titel).join(', ') });

  pagina('lespakketten', { titel: 'Lessen en pakketten', recht: RECHT, school: false }, async (ctx) => {
    const k = await haal('lespakketten-keuzes'), nog = k.startcollectie.filter((p) => !p.les);
    const veel = (soort, titel) => (ids, rijen) => doeVeel(soort, titel, rijen.map((r) => ({ naam: r.titel, gegevens: { les: r.id } })));
    return [
      kop('Lessen en pakketten', { onder: 'Alles voor de docentenbibliotheek. Een concept ziet alleen het beheer.', acties: [knop('Nieuwe les', 'knop', nieuweLes), maak('a', { class: 'knop lijn', href: '/voorvertoning/lesmateriaal', target: '_blank', rel: 'noopener' }, 'Bekijk de website met je concepten'), nog.length > 0 && leesIn(nog), link('Bestaand materiaal', 'bestaand-materiaal', null, {}, { class: 'knop lijn' })] }),
      lijst(ctx, { pad: 'lespakketten', titel: 'Lessen en pakketten', school: false, zoek: 'Zoek op titel of onderwerp',
        filters: [
          { naam: 'soort', label: 'Soort', keuzes: [['', 'Lessen en pakketten'], ['les', 'Losse lessen'], ['pakket', 'Lespakketten']] },
          { naam: 'status', label: 'Status', keuzes: [['', 'Niet in het archief'], ...Object.entries(STATUS).map(([s, [n]]) => [s, n]), ['alle', 'Alles']] },
          { naam: 'toegang', label: 'Toegang', keuzes: [['', 'Gratis en betaald'], ['gratis', 'Gratis'], ['betaald', 'Betaald'], ['intrek', 'Ingetrokken']] },
          { naam: 'niveau', label: 'Schoolsoort of ERK', keuzes: [['', 'Alles'], ...k.schoolsoorten, ...k.erk.map((n) => [n, n])] },
          { naam: 'leerjaar', label: 'Leerjaar', keuzes: [['', 'Alle leerjaren'], ...k.leerjaren.map((n) => [String(n), `Klas ${n}`])] },
          { naam: 'vaardigheid', label: 'Vaardigheid', keuzes: [['', 'Alle vaardigheden'], ...k.vaardigheden.map((v) => [v, v])] },
          { naam: 'compleet', label: 'Compleet?', keuzes: [['', 'Alles'], ['nee', 'Er ontbreekt nog iets'], ['ja', 'Compleet']] },
        ],
        bulk: mag('publicatie') ? [{ naam: 'Publiceer', doe: veel('les-publiceren', 'Lessen publiceren') }, { naam: 'Trek terug', doe: veel('les-terugtrekken', 'Lessen terugtrekken') }, { naam: 'Zet in het archief', doe: veel('les-archiveren', 'Lessen archiveren') }] : [],
        kolommen: [
          { naam: 'Les', sorteer: 'titel', cel: (r) => maak('div', {}, link(maak('span', { lang: 'en' }, r.titel), 'lespakket', r.id), maak('p', {}, [r.soort, r.voor, r.niveau, r.duur].filter(Boolean).join(', '))) },
          { naam: 'Vaardigheid', cel: (r) => maak('span', { lang: 'en' }, r.vaardigheden.join(', ') || '–') },
          { naam: 'Toegang', cel: toegangTekst },
          { naam: 'Bestanden', cel: (r) => (r.fouten ? maak('div', {}, stand(tel(r.fouten, 'punt open', 'punten open'), 'let'), maak('p', {}, tel(r.bestanden, 'bestand', 'bestanden'))) : tel(r.bestanden, 'bestand', 'bestanden')) },
          { naam: 'Status', cel: (r) => maak('div', {}, stand(...STATUS[r.status]), r.versie && maak('p', {}, `Versie ${r.versie}${r.veranderd ? ', met nieuwe wijzigingen' : ''}`), r.gepland && maak('p', {}, moment(r.gepland))) },
          { naam: 'Gewijzigd', sorteer: 'gewijzigd', cel: (r) => dag(r.gewijzigd) },
        ],
        leeg: 'Er zijn nog geen lessen.', leegActie: maak('div', { class: 'knoppen' }, knop('Maak de eerste les', 'knop', nieuweLes), nog.length > 0 && leesIn(nog)) }),
    ];
  });

  // ==================== EEN LESPAKKET ====================

  const TABS = [['inhoud', 'Over de les'], ['bestanden', 'Bestanden'], ['publiceren', 'Controleren en publiceren'], ['toegang', 'Gratis of betaald'], ['versies', 'Versies']];
  pagina('lespakket', { titel: 'Les of lespakket', menu: 'lespakketten', recht: RECHT, school: false }, async (ctx) => {
    const les = await haal(`lespakketten/${ctx.id}`), TAB = TABS.filter(([t]) => t !== 'toegang' || les.keuzes.magAanbod), tab = TAB.some(([t]) => t === ctx.tab) ? ctx.tab : les.status === 'gearchiveerd' ? 'versies' : 'inhoud', actief = les.versies.find((v) => v.nu);
    return [
      kop(maak('span', { lang: les.pakket.luister || les.pakket.spreek ? 'nl' : 'en' }, les.titel), { terug: ['Alle lessen en pakketten', adres('lespakketten')], onder: maak('span', { class: 'standrij' }, stand(...STATUS[les.status]), toegangTekst({ ...les.aanbod, prijs: les.aanbod.geldt }), maak('span', {}, [actief && `versie ${actief.nummer}`, les.veranderd && 'met wijzigingen die nog niet online staan', les.gepland && `verschijnt op ${moment(les.gepland)}`].filter(Boolean).join(', '))),
        acties: [les.pakket.luister && maak('a', { class: 'knop', href: `/voorvertoning/${les.id}/luisterles`, target: '_blank', rel: 'noopener' }, 'Open de luisterles'), maak('a', { class: 'knop lijn', href: `/voorvertoning/${les.id}`, target: '_blank', rel: 'noopener' }, 'Bekijk de voorvertoning'), knop('Maak een kopie', 'knop lijn', async () => { const { id } = await stuur('POST', `lespakketten/${les.id}/kopie`); meld('De kopie staat klaar als concept.'); ga('lespakket', id); })] }),
      tabs(ctx, TAB.map(([s, n]) => [s, n, s === 'bestanden' ? les.bestanden.length : s === 'versies' ? les.versies.length : undefined]), tab),
      les.status === 'gearchiveerd' && tab !== 'versies' && tab !== 'publiceren' ? letOp('Deze les staat in het archief. Haal hem eerst terug bij “Controleren en publiceren”.') : { inhoud, bestanden, publiceren, toegang, versies }[tab](les, ctx),
    ].flat();
  });
  const stuurLes = (les, wat) => stuur('PUT', `lespakketten/${les.id}`, { titel: les.titel, toegewezen: les.toegewezen, revisie: les.revisie, bestanden: les.bestanden.map((b) => b.id), pakket: les.pakket, ...wat });
  const hoeVer = (les, keur) => (keur.fout.length ? link(`Nog ${tel(keur.fout.length, 'punt', 'punten')} voor je kunt publiceren.`, 'lespakket', [les.id, 'publiceren']) : link('Klaar om te publiceren.', 'lespakket', [les.id, 'publiceren']));

  // ---------- Over de les ----------

  function inhoud(les) {
    const p = structuredClone(les.pakket), k = les.keuzes, over = { titel: les.titel, toegewezen: les.toegewezen ?? '' };
    let vuil = false;
    const melding = maak('p', { role: 'status' }, hoeVer(les, les.keur)), doos = maak('div', { class: 'bewerkdeel' });
    const raak = () => { vuil = true; melding.textContent = 'Je hebt nog niet opgeslagen.'; };
    Beheer.bewaak(() => vuil && doos.isConnected);
    const bij = (vak, zet) => { vak.addEventListener('input', () => { zet(vak.type === 'checkbox' ? vak.checked : vak.value); raak(); }); return vak; };
    const tekst = (doel, naam, extra) => bij(invoer(naam, doel[naam], extra), (x) => { doel[naam] = x; });
    const vlak = (doel, naam, extra) => bij(gebied(naam, doel[naam], extra), (x) => { doel[naam] = x; });
    const regels = (naam, extra) => bij(gebied(naam, p[naam].join('\n'), extra), (x) => { p[naam] = x.split('\n').map((r) => r.trim()).filter(Boolean); });
    const nummer = (doel, naam, extra) => bij(getalveld(naam, doel[naam], extra), (x) => { doel[naam] = x === '' ? null : Number(x); });
    const groep = (naam, titel, keuzes, taal) => maak('fieldset', { class: 'groepje vinken' }, maak('legend', {}, titel), maak('div', { class: 'vinkraster' }, keuzes.map(([w, t]) => maak('label', { class: 'vinkrij' }, bij(maak('input', { type: 'checkbox', autocomplete: 'off', checked: p[naam].includes(w) }), (aan) => { p[naam] = aan ? [...p[naam], w] : p[naam].filter((x) => x !== w); }), maak('span', { lang: taal }, t)))));
    const vinkje = (doel, naam, uitlegTekst) => maak('label', { class: 'vinkrij' }, bij(maak('input', { type: 'checkbox', autocomplete: 'off', checked: Boolean(doel[naam]) }), (aan) => { doel[naam] = aan; }), maak('span', {}, uitlegTekst));
    const deel = (titel, ...rest) => kaart(titel, maak('div', { class: 'formulier' }, rest));

    // Het lesverloop. De minuten tellen we meteen op.
    const fasevak = maak('div', { class: 'delenkaart' }), som = maak('p', { role: 'status' });
    const telSom = () => { const per = Array.from({ length: p.lessen || 1 }, (_, i) => p.fasen.filter((f) => f.les === i + 1).reduce((n, f) => n + (Number(f.min) || 0), 0)); som.textContent = per.map((n, i) => `${p.lessen > 1 ? `Les ${i + 1}: ` : 'Samen '}${n} van ${p.duur ?? '?'} minuten`).join('. ') + (per.every((n) => n === p.duur) ? '. Dat klopt.' : '. Dit moet gelijk zijn.'); };
    function tekenFasen(focus) {
      fasevak.replaceChildren(...p.fasen.map((f, i) => {
        const schuif = (d) => { [p.fasen[i], p.fasen[i + d]] = [p.fasen[i + d], p.fasen[i]]; raak(); tekenFasen(`schuif-${i + d}-${d}`); }, min = nummer(f, 'min', { min: 0, max: 240 }), welke = nummer(f, 'les', { min: 1, max: 40 });
        for (const v of [min, welke]) v.addEventListener('input', telSom);
        return maak('fieldset', { class: 'vraagkaart' }, maak('legend', { class: 'verborgen' }, `Stap ${i + 1}`), maak('div', { class: 'kaartkop' }, maak('h3', {}, `Stap ${i + 1}`), maak('div', { class: 'acties' }, knop('Omhoog', 'link', () => schuif(-1), { disabled: i === 0, 'data-f': `schuif-${i}--1` }), knop('Omlaag', 'link', () => schuif(1), { disabled: i === p.fasen.length - 1, 'data-f': `schuif-${i}-1` }), knop('Haal weg', 'link', () => { p.fasen.splice(i, 1); raak(); tekenFasen(); }, { 'aria-label': `Haal stap ${i + 1} weg` }))),
          rij(veld('Naam', bij(invoer(`fase-${i}`, f.naam, { maxlength: 80 }), (x) => { f.naam = x; })), veld('Minuten', min), p.lessen > 1 && veld('Les', welke)), veld('Wat gebeurt er?', vlak(f, 'wat', { rows: 2, maxlength: 400 })));
      }), knop('Stap toevoegen', 'knop lijn', () => { p.fasen.push({ naam: '', min: 5, wat: '', les: p.fasen.at(-1)?.les ?? 1 }); raak(); tekenFasen(`fase-${p.fasen.length - 1}`); }));
      telSom();
      if (focus) (fasevak.querySelector(`[name="${focus}"], [data-f="${focus}"]:not(:disabled)`) ?? fasevak.querySelector('button'))?.focus();
    }
    const lessen = nummer(p, 'lessen', { min: 1, max: 40 }), duur = nummer(p, 'duur', { min: 1, max: 240 });
    lessen.addEventListener('change', () => tekenFasen()); duur.addEventListener('input', telSom);
    tekenFasen();

    // Welke losse lessen zitten er in dit pakket? Een pakket verwijst naar een versie, dus het verandert niet vanzelf mee.
    const inPakket = new Map(les.bevat.map((x) => [x.id, x])), bevatvak = maak('div', { class: 'delenkaart' }), groot = () => ['pakket', 'reeks'].includes(p.soort);
    function tekenBevat() {
      const zoekveld = invoer('zoekles', '', { type: 'search', maxlength: 80, placeholder: 'past simple A2' }), treffers = maak('ul', { class: 'plekkenlijst', 'aria-live': 'polite' });
      const zoek = async () => { const { rijen } = await haal('lespakketten-losse-lessen', { zoek: zoekveld.value }); treffers.replaceChildren(...(rijen.length ? rijen.map((x) => maak('li', {}, maak('div', {}, maak('b', { lang: 'en' }, x.titel), maak('span', {}, x.wat)), p.bevat.includes(x.id) ? stand('Zit erin', 'goed') : knop('Voeg toe', 'link', () => { p.bevat.push(x.id); inPakket.set(x.id, x); raak(); tekenBevat(); }, { 'aria-label': `Voeg ${x.titel} toe` }))) : [maak('li', {}, 'Geen losse les gevonden die online staat.')])); };
      zoekveld.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); zoek().catch(Beheer.toonFout); } });
      bevatvak.replaceChildren(...[
        !groot() && letOp('Alleen in een lespakket kunnen losse lessen zitten.'),
        p.bevat.length ? maak('ol', { class: 'plekkenlijst' }, p.bevat.map((id, i) => { const x = inPakket.get(id); return maak('li', {}, maak('div', {}, maak('b', { lang: 'en' }, x?.titel ?? 'Deze les bestaat niet meer'), maak('span', {}, x ? `Versie ${x.nummer}` : '')), maak('div', { class: 'acties' }, x?.nieuwer && knop(`Neem versie ${x.nieuwer.nummer}`, 'link', () => { p.bevat[i] = x.nieuwer.id; inPakket.set(x.nieuwer.id, { ...x, id: x.nieuwer.id, nummer: x.nieuwer.nummer, nieuwer: null }); raak(); tekenBevat(); }), knop('Haal weg', 'link', () => { p.bevat.splice(i, 1); raak(); tekenBevat(); }, { 'aria-label': `Haal ${x?.titel ?? 'deze les'} weg` }))); })) : maak('p', {}, 'Er zitten nog geen losse lessen in.'),
        groot() && maak('div', { class: 'formulier' }, veld('Zoek een losse les', zoekveld), maak('div', { class: 'knoppen' }, knop('Zoek', 'knop lijn', zoek))), groot() && treffers,
      ].filter(Boolean));
    }
    tekenBevat();
    // Het aantal woorden is een paar: van en tot. Is er maar één ingevuld, dan slaan we het nog niet op.
    const woordveld = (i, naam) => bij(getalveld(naam, p.woorden?.[i] ?? '', { min: 1, max: 5000 }), (x) => { const w = [...(p.woorden ?? ['', ''])]; w[i] = x === '' ? '' : Number(x); p.woorden = w.every((n) => n === '') ? null : w; });

    const TIP = { lang: 'nl', spellcheck: 'true' };
    doos.append(
      deel('Dit ziet een docent op de kaart', veld('Titel', tekst(over, 'titel', { lang: 'en', spellcheck: 'true', maxlength: 140, required: true })), veld('Korte beschrijving', vlak(p, 'samenvatting', { ...TIP, rows: 2, maxlength: 220 }), 'Eén of twee zinnen. Dit staat ook in zoekmachines.'),
        rij(veld('Soort materiaal', bij(kies('soort', k.soorten, p.soort), (x) => { p.soort = x; tekenBevat(); }), 'Dit bepaalt de prijs. Bij een losse les zijn minder bestanden verplicht.'), veld('Taalonderdeel', tekst(p, 'taalonderdeel', { lang: 'en', maxlength: 60, placeholder: 'Past simple' }))),
        veld('Onderwerpen', regels('onderwerpen', { rows: 3 }), 'Zet elk onderwerp op een eigen regel. Een docent kan hierop zoeken.')),
      deel('Voor welke klas?', groep('schoolsoorten', 'Schoolsoort', k.schoolsoorten), groep('leerjaren', 'Leerjaar', k.leerjaren.map((n) => [n, `Klas ${n}`])), groep('erk', 'Niveau (ERK)', k.erk.map((n) => [n, n])), groep('vaardigheden', 'Vaardigheden', k.vaardigheden.map((v) => [v, v]), 'en'), groep('themas', 'Thema', k.themas), groep('werkvormen', 'Werkvorm', k.werkvormen.map((v) => [v, v]))),
      deel('Doel en voorbereiding', veld('Wat kan de leerling na de les?', regels('doelen', { ...TIP, rows: 3 }), 'Zet elk doel op een eigen regel. Bijvoorbeeld: Leerlingen schrijven een kort bericht.'), veld('Voorbereiding', vlak(p, 'voorbereiding', { ...TIP, rows: 2, maxlength: 600 })), veld('Wat heb je nodig?', vlak(p, 'nodig', { ...TIP, rows: 2, maxlength: 400 }))),
      kaart('De les stap voor stap', [maak('div', { class: 'velden-rij twee-kolom' }, veld('Aantal lessen', lessen), veld('Minuten per les', duur)), som, fasevak]),
      deel('Steun en uitdaging', veld('Extra steun', vlak(p, 'steun', { ...TIP, rows: 2, maxlength: 500 })), veld('Extra uitdaging', vlak(p, 'uitdaging', { ...TIP, rows: 2, maxlength: 500 }))),
      (groot() || p.bevat.length > 0) && kaart('Losse lessen in dit pakket', [uitleg('Wie het pakket koopt, krijgt deze lessen erbij. Een koper van één losse les krijgt alleen die les.'), bevatvak]),
      kaart('Extra gegevens', maak('details', { open: Boolean(p.genre || p.examen || p.punten || p.taak) }, maak('summary', {}, 'Punten, examen, woorden en meer'), maak('div', { class: 'formulier' }, uitleg('Vul alleen in wat je zeker weet. Wat leeg blijft, staat niet op de website.'),
        rij(veld('Totaal aantal punten', nummer(p, 'punten', { min: 1, max: 1000 }), 'Met een totaal komt de knop “Bereken cijfer” bij deze les.'), veld('Soort tekst', tekst(p, 'genre', { lang: 'en', maxlength: 60, placeholder: 'formal letter' }))),
        rij(veld('Toon', bij(kies('register', [['', 'Niet ingevuld'], ...k.registers.map((r) => [r, r])], p.register), (x) => { p.register = x; })), veld('Voor wie is de tekst?', tekst(p, 'publiek', { maxlength: 160 }))),
        veld('Taak', tekst(p, 'taak', { maxlength: 200 }), 'Bijvoorbeeld: een klacht schrijven aan een winkel.'), rij(veld('Woorden, vanaf', woordveld(0, 'woorden-van')), veld('Woorden, tot', woordveld(1, 'woorden-tot'))),
        rij(veld('Examen', tekst(p, 'examen', { lang: 'en', maxlength: 60, placeholder: 'C1 Advanced' })), veld('Onderdeel van het examen', tekst(p, 'onderdeel', { maxlength: 80, placeholder: 'Reading, deel 6' }))),
        veld('Soorten teksten', regels('tekstsoorten', { rows: 2, lang: 'en' }), 'Zet elke soort op een eigen regel.'), veld('Leesstrategieën', regels('strategieen', { rows: 2 }), 'Zet elke strategie op een eigen regel.'), veld('Extra zoekwoorden', regels('zoekwoorden', { rows: 3 }), 'Een docent ziet deze woorden niet, maar vindt er de les wel mee.')))),
      deel('Rechten en controle', rij(veld('Wie heeft dit gemaakt?', tekst(p.rechten, 'maker', { maxlength: 120 })), veld('Bronnen', vlak(p.rechten, 'bron', { rows: 2, maxlength: 600 }), 'Bijvoorbeeld van een foto. Of: zelf geschreven.')), vinkje(p.rechten, 'akkoord', 'Ik mag dit materiaal verspreiden en verkopen. Er zit niets in van een uitgever, een examen of een andere maker zonder toestemming.'),
        rij(veld('Inhoud nagekeken door', bij(invoer('nagekekenDoor', p.nagekeken.door, { maxlength: 80 }), (x) => { p.nagekeken.door = x; })), veld('Nagekeken op', bij(datumveld('nagekekenOp', p.nagekeken.op, { max: Beheer.info.vandaag }), (x) => { p.nagekeken.op = x || null; }))),
        veld('Uitzondering', tekst(p, 'uitzondering', { maxlength: 300 }), 'Mist er met opzet een vast onderdeel? Leg hier uit waarom. Anders kun je niet publiceren.')),
      ...(les.keuzes.magPubliceren ? [deel('Samenwerken', veld('Wie werkt hieraan?', bij(kies('toegewezen', [['', 'Niemand in het bijzonder'], ...k.redacteuren.map((r) => [r.id, r.naam])], over.toegewezen), (x) => { over.toegewezen = x; }), 'Een redacteur ziet alleen eigen lessen en lessen die hier zijn toegewezen.'))] : []));
    const bewaar = async () => {
      const uit = await stuurLes(les, { ...over, pakket: p });
      les.revisie = uit.revisie; vuil = false;
      melding.replaceChildren(maak('span', {}, `Opgeslagen om ${new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}. `), hoeVer(les, uit.keur));
      if (uit.status) meld('De les was ingepland. Door je wijziging staat hij weer op “Ter controle”.');
    };
    return [les.veranderd && letOp('Deze les staat online. Bezoekers zien je wijzigingen pas als je een nieuwe versie publiceert.'), doos, maak('div', { class: 'plakbalk' }, knop('Opslaan', 'knop', bewaar), melding)].filter(Boolean);
  }

  // ---------- Bestanden ----------

  // Een eerste gok aan de hand van de naam. Je kunt hem altijd veranderen.
  function gok(naam, soort, al) {
    const n = naam.toLowerCase(), vrij = (rol, anders) => (al.has(rol) ? anders : rol);
    if (soort === 'mp3') return 'audio';
    if (/transcript/.test(n)) return 'transcriptie';
    if (/answer|antwoord|solution|\bkey\b/.test(n)) return vrij('antwoorden', 'extra-docent');
    if (/guide|handleiding|teacher|docent/.test(n) && soort !== 'pptx') return vrij('handleiding', 'extra-docent');
    if (soort === 'pptx') return /student|leerling|pupil/.test(n) ? 'dias-leerling' : vrij('dias', 'extra-docent');
    if (/support|steun/.test(n)) return 'steun';
    if (/challenge|uitdaging/.test(n)) return 'uitdaging';
    if (/card|kaart|rol/.test(n)) return 'kaarten';
    return soort === 'docx' ? vrij('werkblad-docx', 'extra-docent') : vrij('werkblad-pdf', 'extra-docent');
  }
  const soortVan = (naam) => naam.toLowerCase().split('.').pop().replace('jpeg', 'jpg');
  async function stuurBestand(bestand, doelgroep, groep) {
    if (bestand.size > 20 * 1024 * 1024) throw new ServerFout(400, { nl: 'Dit bestand is te groot. Er past maximaal 20 MB in.' });
    let a;
    try { a = await fetch(`/api/beheer/bestanden?${new URLSearchParams({ naam: bestand.name, doelgroep, ...(groep && { groep }) })}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream', 'X-English-Hub': '1' }, body: bestand, signal: AbortSignal.timeout(180000) }); } catch { throw new ServerFout(0, { code: 'offline', nl: 'Er is geen verbinding met de server.' }); }
    const uit = await a.json().catch(() => ({ nl: 'De server gaf geen goed antwoord.' }));
    if (!a.ok) throw new ServerFout(a.status, uit);
    return uit;
  }

  function bestanden(les, ctx) {
    const k = les.keuzes, rolNaam = Object.fromEntries(k.rollen.map((r) => [r.sleutel, r])), p = les.pakket, ids = les.bestanden.map((b) => b.id);
    // Elke verandering gaat meteen naar de werkversie. Bezoekers merken daar niets van.
    const bewaar = async (wat, tekst) => { const uit = await stuurLes(les, wat); les.revisie = uit.revisie; meld(tekst); await ctx.ververs(); };
    const rolKeuzes = (soort) => k.rollen.filter((r) => !r.soort || r.soort === soort).map((r) => [r.sleutel, `${r.naam} (${r.voor === 'docent' ? 'docent' : 'leerling'})`]);

    // ---- Uploaden, ook meer bestanden tegelijk ----
    const kiezer = maak('input', { type: 'file', multiple: true, accept: '.pdf,.docx,.pptx,.mp3,.png,.jpg,.jpeg', id: 'nieuwe-bestanden' }), wachtrij = maak('div', { class: 'delenkaart' });
    kiezer.addEventListener('change', () => {
      const al = new Set(Object.values(p.rollen)), gekozen = [...kiezer.files].map((b) => { const soort = soortVan(b.name), beeld = ['png', 'jpg'].includes(soort), rol = beeld ? 'voorbeeld' : gok(b.name, soort, al); al.add(rol); return { b, soort, rol, uitslag: maak('span', {}, 'Klaar om te uploaden'), keuze: kies(`rol-${b.name}`, [...(beeld ? [['voorbeeld', 'Voorbeeldplaatje voor de lespagina']] : []), ...rolKeuzes(soort)], rol, { 'aria-label': `Wat is ${b.name}?` }) }; });
      if (!gekozen.length) return wachtrij.replaceChildren();
      const start = knop(`Upload ${tel(gekozen.length, 'bestand', 'bestanden')}`, 'knop', async () => {
        const nieuw = [...ids], rollen = { ...p.rollen }, voorbeelden = p.voorbeelden.map((v) => ({ ...v }));
        let fout = 0;
        kiezer.disabled = true;
        for (const g of gekozen) {
          if (g.klaar) continue;
          g.uitslag.replaceChildren('Bezig…');
          try {
            const rol = g.keuze.value, uit = await stuurBestand(g.b, rol === 'voorbeeld' ? 'docent' : rolNaam[rol].voor);
            if (rol === 'voorbeeld') voorbeelden.push({ id: uit.id, tekst: '' }); else { nieuw.push(uit.id); rollen[uit.id] = rol; }
            g.klaar = true; g.keuze.disabled = true;
            g.uitslag.replaceChildren(stand('Opent goed', 'goed'), uit.dubbel ? ` Let op: ${uit.dubbel} is precies hetzelfde.` : '');
          } catch (f) { fout += 1; g.uitslag.replaceChildren(stand('Niet gelukt', 'fout'), ` ${f.nl ?? 'Probeer het opnieuw.'}`); }
        }
        kiezer.disabled = false;
        const goed = gekozen.filter((g) => g.klaar).length;
        if (goed) { const uit = await stuurLes(les, { bestanden: nieuw, pakket: { ...p, rollen, voorbeelden } }); les.revisie = uit.revisie; Object.assign(p, { rollen, voorbeelden }); ids.splice(0, ids.length, ...nieuw); les.bestanden = nieuw.map((id) => ({ id })); }
        meld(`${tel(goed, 'bestand staat', 'bestanden staan')} bij de les${fout ? `. Bij ${fout} ging het niet goed.` : '.'}`);
        if (!fout) await ctx.ververs();
      });
      wachtrij.replaceChildren(tabel('Gekozen bestanden', ['Bestand', 'Wat is het?', 'Uitslag'], gekozen.map((g) => [`${g.b.name} (${grootte(g.b.size)})`, g.keuze, g.uitslag])), maak('div', { class: 'knoppen' }, start));
    });

    // ---- Wat er al bij zit ----
    const vervang = (b) => { const nieuw = maak('input', { type: 'file', name: 'bestand', required: true, accept: `.${b.soort}${b.soort === 'jpg' ? ',.jpeg' : ''}` }); formVenster(`${b.naam} vervangen`, [veld('Nieuw bestand', nieuw, `Kies een ${NAAM[b.soort]}-bestand. De oude versie blijft bewaard.`)], 'Upload en vervang', async () => {
      if (!nieuw.files[0]) throw new ServerFout(400, { nl: 'Kies eerst een bestand.' });
      const uit = await stuurBestand(nieuw.files[0], b.doelgroep, b.groep);
      if (uit.zelfde) return meld('Dit is precies hetzelfde bestand. Er is niets veranderd.');
      const rollen = { ...p.rollen, [uit.id]: p.rollen[b.id] }; delete rollen[b.id];
      await bewaar({ bestanden: ids.map((x) => (x === b.id ? uit.id : x)), pakket: { ...p, rollen } }, 'Het bestand is vervangen in de werkversie.');
    }, { uitleg: 'Bezoekers en kopers houden de versie van nu, tot je opnieuw publiceert.' }); };
    const anders = async (b, rol) => {
      let id = b.id;
      if (rolNaam[rol].voor !== b.doelgroep) ({ id } = await stuur('POST', `lespakketten-bestand/${b.id}`, { doelgroep: rolNaam[rol].voor }));
      const rollen = { ...p.rollen }; delete rollen[b.id]; rollen[id] = rol;
      await bewaar({ bestanden: ids.map((x) => (x === b.id ? id : x)), pakket: { ...p, rollen } }, `${b.naam}: ${rolNaam[rol].naam.toLowerCase()}.`);
    };
    const rolvak = (b) => { const vak = kies(`rol-${b.id}`, [...(p.rollen[b.id] ? [] : [['', 'Kies wat dit is']]), ...rolKeuzes(b.soort)], p.rollen[b.id] ?? '', { 'aria-label': `Wat is ${b.naam}?` }); vak.addEventListener('change', () => { if (vak.value) anders(b, vak.value).catch(Beheer.toonFout); }); return vak; };
    // Voor wie is het? Past dat niet bij wat het bestand is, dan wordt het “Extra voor de docent” of “Extra voor leerlingen”.
    const groepvak = (b) => { const vak = kies(`voor-${b.id}`, [['leerling', 'Leerling'], ['docent', 'Docent']], b.doelgroep, { 'aria-label': `Voor wie is ${b.naam}?`, disabled: !p.rollen[b.id] }); vak.addEventListener('change', () => { anders(b, vak.value === 'docent' ? 'extra-docent' : 'extra-leerling').catch(Beheer.toonFout); }); return vak; };
    // Wie mag het openen? Je ziet eerst wat er verandert. Tot je dat bevestigt, blijft de keuze van nu staan.
    const toegangvak = (b) => {
      const naam = Object.fromEntries(k.toegang), extra = [b.dichtDoor && maak('p', { class: 'waarschuwing' }, 'Deze pdf komt niet meer door de controle. Hij is nu niet gratis.'), b.keuring && !b.keuring.goed && maak('p', {}, `Kan niet gratis. ${b.keuring.redenen.join(' ')}`), les.aanbod.gratis && b.toegang === 'los' && maak('p', {}, 'De hele les is gratis, dus iedereen kan dit openen.')];
      if (b.volgt) return maak('div', {}, maak('p', {}, maak('b', {}, naam[b.toegang])), maak('p', {}, 'Een rolkaart volgt het printblad. Kies de toegang dus bij het printblad.'), extra);
      if (!k.magAanbod) return maak('div', {}, naam[b.toegang], extra);
      const opname = p.luister && b.soort === 'mp3' && p.rollen[b.id] === 'audio', vak = kies(`toegang-${b.id}`, k.toegang.filter(([s]) => s !== 'gratis' || b.toegang === 'gratis' || opname || (b.soort === 'pdf' && b.doelgroep === 'leerling')).map(([s, n]) => [s, s === 'gratis' && opname ? 'Gratis voor iedereen' : n]), b.toegang, { 'aria-label': `Wie mag ${b.naam} openen?` });
      vak.addEventListener('change', () => { const nieuw = vak.value; vak.value = b.toegang; doe('bestand-toegang', { les: les.id, bestand: b.id, toegang: nieuw }).catch(Beheer.toonFout); });
      return maak('div', {}, vak, opname && b.toegang === 'intern' && maak('p', {}, 'Alleen jij kunt de opname horen, in de voorvertoning. Kies hier wie hem mag horen als je de les publiceert.'), extra);
    };
    // Welk openbaar plaatje hoort erbij? Bezoekers zien dat bij “Bekijk een voorbeeld”.
    const voorbeeldvak = (b) => {
      if (!p.voorbeelden.length) return 'Nog geen plaatjes';
      const vak = kies(`plaat-${b.id}`, [['auto', b.plaat === null && b.plaatNu ? `Vanzelf: ${b.plaatNu}` : 'Vanzelf'], ['geen', 'Geen voorbeeld'], ...p.voorbeelden.map((v, i) => [v.id, `${i + 1}. ${v.tekst || 'Zonder tekst'}`])], b.plaat === null ? 'auto' : b.plaat || 'geen', { 'aria-label': `Welk voorbeeld hoort bij ${b.naam}?` });
      vak.addEventListener('change', async () => { try { await stuur('PUT', `lespakketten/${les.id}/voorbeeld`, { bestand: b.id, plaat: vak.value === 'auto' ? null : vak.value === 'geen' ? '' : vak.value }); meld('Het voorbeeld is gekozen.'); await ctx.ververs(); } catch (fout) { Beheer.toonFout(fout); } });
      return vak;
    };
    const weg = (b) => knop('Haal weg', 'link', async () => { if (!await School.zeker('Bestand weghalen', `Haal je ${b.naam} uit deze les? Het bestand zelf blijft bewaard bij “Bestanden”.`, 'Haal weg', 'Annuleren')) return; const rollen = { ...p.rollen }; delete rollen[b.id]; await bewaar({ bestanden: ids.filter((x) => x !== b.id), pakket: { ...p, rollen } }, 'Het bestand is weggehaald.'); }, { 'aria-label': `Haal ${b.naam} weg` });
    const opmerking = (b) => [!b.controle.goed && maak('p', { class: 'waarschuwing' }, b.controle.uitleg), b.openbaar && maak('p', { class: 'waarschuwing' }, 'Staat ook in een openbare map van de website.'), b.verborgen.length > 0 && maak('p', {}, `${b.doelgroep === 'leerling' ? 'Let op, verborgen' : 'Bevat'}: ${b.verborgen.join(', ')}.`), b.nieuwer && maak('p', {}, 'Er is een nieuwere versie van dit bestand. ', knop('Gebruik die', 'link', async () => { const rollen = { ...p.rollen, [b.nieuwer]: p.rollen[b.id] }; delete rollen[b.id]; await bewaar({ bestanden: ids.map((x) => (x === b.id ? b.nieuwer : x)), pakket: { ...p, rollen } }, 'De nieuwste versie staat bij de les.'); }))];
    const rijVan = (b) => maak('li', { class: 'vraagkaart bestandkaart' }, maak('div', {}, maak('h3', {}, maak('a', { href: `/api/beheer/bestanden/${b.id}/download` }, b.naam)), maak('p', {}, [NAAM[b.soort], grootte(b.grootte), b.dias && tel(b.dias, 'dia', 'dia’s'), b.paginas && tel(b.paginas, 'pagina', 'pagina’s'), b.versie > 1 && `versie ${b.versie}`].filter(Boolean).join(', ')), opmerking(b)), maak('div', { class: 'formulier bestandvelden' }, veld('Wat is het?', rolvak(b)), veld('Doelgroep', groepvak(b)), vakVoor('Toegang', toegangvak(b)), vakVoor('Voorbeeldbestand', voorbeeldvak(b))), maak('div', { class: 'acties' }, knop('Vervang', 'link', () => vervang(b), { 'aria-label': `Vervang ${b.naam}` }), weg(b)));
    const vakVoor = (naam, cel) => maak('div', { class: 'veld' }, maak('span', {}, naam), cel);
    const kernMist = p.soort === 'pakket' || p.soort === 'reeks' ? k.kern.filter((r) => !Object.values(p.rollen).includes(r)) : [];

    // ---- Voorbeeldplaatjes ----
    const plaatjes = p.voorbeelden.map((v) => ({ ...v }));
    const plaat = (v, i) => {
      const t = invoer(`voorbeeld-${i}`, v.tekst, { maxlength: 120, 'aria-label': `Wat staat er op voorbeeld ${i + 1}?` }), zet = (nieuw, tekst) => bewaar({ pakket: { ...p, voorbeelden: nieuw } }, tekst), schuif = (d) => { const n = [...plaatjes]; [n[i], n[i + d]] = [n[i + d], n[i]]; return zet(n, 'De volgorde is veranderd.'); };
      t.addEventListener('change', () => { if (t.value.trim() !== v.tekst) zet(plaatjes.map((x, j) => (j === i ? { ...x, tekst: t.value.trim() } : x)), 'De tekst is opgeslagen.').catch(Beheer.toonFout); });
      return maak('li', { class: 'vraagkaart plaatkaart' }, maak('img', { src: `/voorbeeld/${v.id}`, alt: v.tekst || `Voorbeeld ${i + 1}`, loading: 'lazy' }), maak('div', { class: 'formulier' }, veld('Wat staat erop?', t, 'Een schermlezer leest dit voor.'), maak('div', { class: 'acties' }, knop('Eerder', 'link', () => schuif(-1), { disabled: i === 0, 'aria-label': `Zet voorbeeld ${i + 1} eerder` }), knop('Later', 'link', () => schuif(1), { disabled: i === plaatjes.length - 1, 'aria-label': `Zet voorbeeld ${i + 1} later` }), knop('Haal weg', 'link', () => zet(plaatjes.filter((_, j) => j !== i), 'Het voorbeeld is weggehaald.'), { 'aria-label': `Haal voorbeeld ${i + 1} weg` }))));
    };
    return [
      les.veranderd && letOp('Deze les staat online. Bezoekers en kopers houden de versie van nu, tot je opnieuw publiceert.'),
      kaart('Bestanden toevoegen', [maak('label', { class: 'veld', for: 'nieuwe-bestanden' }, maak('span', {}, 'Kies een of meer bestanden'), kiezer), uitleg('Pdf, Word, PowerPoint, mp3 of een afbeelding. Maximaal 20 MB per bestand. De server controleert of elk bestand echt opent.'), wachtrij]),
      kaart('Bestanden bij deze les', [kernMist.length > 0 && maak('p', { class: 'waarschuwing' }, `Dit ontbreekt nog: ${kernMist.map((r) => rolNaam[r].naam.toLowerCase()).join(', ')}.`), les.bestanden.length ? maak('ul', { class: 'bestandenlijst' }, les.bestanden.map(rijVan)) : leeg('Er zitten nog geen bestanden bij deze les.'),
        les.bestanden.length > 0 && [uitleg(p.spreek ? 'Kies de toegang bij het printblad. De kaarten voor rol A en rol B gaan dan vanzelf mee, op papier en op het scherm. De docentaanwijzingen horen bij de les zelf: die blijven betaald, tenzij je de hele les gratis maakt. Een nieuw of vervangen bestand is altijd eerst betaald.' : p.luister ? 'Een nieuw of vervangen bestand is altijd eerst betaald, en een nieuwe opname is eerst “Intern”. Gratis kan alleen bij de opname en bij een pdf voor leerlingen. Bij een pdf kijkt de computer eerst of er geen antwoorden in zitten.' : 'Een nieuw of vervangen bestand is altijd eerst betaald. Alleen een pdf voor leerlingen kan gratis. De computer kijkt dan eerst of er geen antwoorden in zitten.'), uitleg('Bezoekers zien van elk bestand de naam, de soort en de grootte. Een bestand op “Intern” zien ze niet.'), maak('div', { class: 'knoppen' }, downloadLink('Download de proefzip', zipAdres(les.id, 'pakket')), les.bestanden.some((b) => b.doelgroep === 'leerling') && downloadLink('Alleen leerlingmateriaal', zipAdres(les.id, 'leerling')))]]),
      kaart('Voorbeeldplaatjes', [uitleg('Iedereen kan deze plaatjes bekijken, ook bij een betaalde les. Het eerste staat op de kaart. Zet er geen antwoorden op.'), plaatjes.length ? maak('ul', { class: 'platenlijst' }, plaatjes.map(plaat)) : leeg('Er zijn nog geen voorbeelden. Voeg hierboven een png of jpg toe.')]),
    ];
  }

  // ---------- Controleren en publiceren ----------

  function publiceren(les, ctx) {
    const { fout, let_op: let_, lijkt } = les.keur, p = les.keuzes.magPubliceren;
    const actie = (soort, naam, stijl = 'knop lijn') => knop(naam, stijl, () => doe(soort, { les: les.id }));
    const plan = () => formVenster('Les inplannen', [veld('Wanneer moet de les verschijnen?', invoer('wanneer', '', { type: 'datetime-local', required: true }), 'Dit is Nederlandse tijd.')], 'Bekijk de gevolgen', async ({ wanneer }) => { await doe('les-publiceren', { les: les.id, wanneer }); });
    const zet = async (terug) => { await stuur('POST', `bibliotheek/${les.id}/controle`, { terug }); meld(terug ? 'De les is weer een concept.' : 'De les staat klaar voor controle.'); await ctx.ververs(); };
    const nieuw = les.status === 'gepubliceerd' ? les.veranderd : ['concept', 'controle'].includes(les.status);
    return [
      kaart('Is alles compleet?', [fout.length ? [letOp(`${tel(fout.length, 'punt moet', 'punten moeten')} eerst goed zijn.`), opsomming(fout)] : maak('p', {}, stand('Alles is compleet', 'goed')), let_.length > 0 && [maak('h3', {}, 'Kijk hier nog even naar'), opsomming(let_)], lijkt.length > 0 && [maak('h3', {}, 'Er is al een les met deze titel'), opsomming(lijkt.map((l) => link(l.titel, 'lespakket', l.id)))]]),
      kaart('Bekijk het eerst zelf', [maak('p', {}, 'Kijk hoe de les eruitziet voor een docent. Open daarna de bestanden uit de proefzip.'), maak('div', { class: 'knoppen' }, les.pakket.spreek && [['rol-a', 'Rol A'], ['rol-b', 'Rol B'], ['docent', 'Voor de docent']].map(([s, n]) => maak('a', { class: 'knop lijn', href: `/voorvertoning/${les.id}/spreekles/${s}`, target: '_blank', rel: 'noopener' }, n)), les.pakket.luister && maak('a', { class: 'knop', href: `/voorvertoning/${les.id}/luisterles`, target: '_blank', rel: 'noopener' }, 'Open de luisterles'), maak('a', { class: 'knop lijn', href: `/voorvertoning/${les.id}`, target: '_blank', rel: 'noopener' }, 'Bekijk de voorvertoning'), les.bestanden.length > 0 && downloadLink('Download de proefzip', zipAdres(les.id, 'pakket')))]),
      kaart('Publiceren', [
        les.aanbod.ingetrokken && letOp('Deze les is ingetrokken. Niemand kan hem downloaden. ', les.keuzes.magAanbod && link('Geef hem weer vrij', 'lespakket', [les.id, 'toegang'])),
        les.status === 'ingepland' && maak('p', {}, `De les verschijnt vanzelf op ${moment(les.gepland)}.`), les.status === 'gepubliceerd' && maak('p', {}, les.veranderd ? 'Je hebt iets veranderd. Publiceer een nieuwe versie om dat online te zetten.' : 'Wat online staat, is gelijk aan je werkversie.'), !p && uitleg('Jij kunt deze les klaarzetten. Iemand met het recht om te publiceren kijkt hem daarna na.'),
        maak('div', { class: 'knoppen' }, p && nieuw && !les.aanbod.ingetrokken && [actie('les-publiceren', les.status === 'gepubliceerd' ? 'Publiceer de nieuwe versie' : 'Publiceer nu', 'knop'), knop('Plan in', 'knop lijn', plan)], les.status === 'concept' && knop('Zet klaar voor controle', 'knop lijn', () => zet(false)), les.status === 'controle' && knop('Terug naar concept', 'knop lijn', () => zet(true)),
          p && les.status === 'gepubliceerd' && maak('a', { class: 'knop lijn', href: `/lesmateriaal/${les.aanbod.slug}`, target: '_blank', rel: 'noopener' }, 'Bekijk de les online'), p && ['gepubliceerd', 'ingepland'].includes(les.status) && actie('les-terugtrekken', les.status === 'ingepland' ? 'Haal uit de planning' : 'Trek terug'), p && (les.status === 'gearchiveerd' ? actie('les-herstellen', 'Haal uit het archief', 'knop') : actie('les-archiveren', 'Zet in het archief')))]),
    ];
  }

  // ---------- Gratis of betaald ----------

  function toegang(les, ctx) {
    const a = les.aanbod, gratis = maak('input', { type: 'radio', name: 'soort', value: 'gratis', checked: a.gratis, autocomplete: 'off' }), betaald = maak('input', { type: 'radio', name: 'soort', value: 'betaald', checked: !a.gratis, autocomplete: 'off' }), prijs = invoer('prijs', a.prijs === null ? '' : bedragVeld(a.prijs), { inputmode: 'decimal', placeholder: bedragVeld(a.standaard) }), adresveld = invoer('slug', a.slug, { maxlength: 80, spellcheck: 'false' });
    const intrek = () => formVenster('Les intrekken', [veld('Wat mag een bezoeker lezen?', gebied('tekst', '', { rows: 2, maxlength: 300, required: true }), 'Bijvoorbeeld: We kijken de rechten van een foto na.')], 'Bekijk de gevolgen', async ({ tekst }) => { await doe('winkel-intrekken', { les: les.id, tekst }); }, { uitleg: 'Dit is voor een noodgeval, bijvoorbeeld een probleem met rechten. Ook kopers kunnen de les dan niet meer downloaden.' });
    return [
      kaart('Is deze les gratis of betaald?', [maak('div', { class: 'toegangkeuze' }, maak('label', { class: 'vinkrij' }, gratis, maak('span', {}, maak('b', {}, 'Gratis'), maak('span', { class: 'velduitleg' }, 'Iedereen kan alles downloaden, ook de antwoorden. Zonder account en zonder e-mailadres.'))), maak('label', { class: 'vinkrij' }, betaald, maak('span', {}, maak('b', {}, 'Betaald'), maak('span', { class: 'velduitleg' }, `Los te koop, of met het abonnement van ${geld(a.maand)} per maand.`)))),
        veld('Eigen prijs voor deze les', prijs, `Laat dit leeg voor de standaardprijs. Die is nu ${geld(a.standaard)}.`), maak('div', { class: 'knoppen' }, knop('Bekijk wat er verandert', 'knop', () => doe('winkel-toegang', { les: les.id, gratis: gratis.checked, prijs: prijs.value })), link('Gratis lessen en prijzen', 'gratis-lessen', null, {}, { class: 'knop lijn' })), maak('p', {}, 'Wil je alleen het werkblad gratis weggeven? Kies dat ', link('bij de bestanden', 'lespakket', [les.id, 'bestanden']), '. De rest blijft dan betaald.')]),
      kaart('Wie heeft deze les?', maak('p', {}, les.kopers ? `${tel(les.kopers, 'koper heeft', 'kopers hebben')} deze les los gekocht. ` : 'Niemand heeft deze les los gekocht. ', `Er ${les.abonnees === 1 ? 'loopt 1 abonnement' : `lopen ${les.abonnees} abonnementen`}.`)),
      kaart('Webadres', [veld('Adres van de lespagina', adresveld, `/lesmateriaal/${a.slug}. ${a.vast ? 'Verander je dit, dan blijft het oude adres werken.' : 'Zolang de les nooit online stond, past dit zich aan de titel aan.'}`), maak('div', { class: 'knoppen' }, knop('Sla het adres op', 'knop lijn', async () => { await stuur('PUT', `lespakketten/${les.id}/adres`, { slug: adresveld.value }); meld('Het webadres is opgeslagen.'); await ctx.ververs(); }))]),
      kaart(a.ingetrokken ? 'Deze les is ingetrokken' : 'Intrekken bij een probleem', a.ingetrokken ? [maak('p', {}, `Op de lespagina staat: “${a.intrekreden}”`), maak('div', { class: 'knoppen' }, knop('Geef de les weer vrij', 'knop', () => doe('winkel-vrijgeven', { les: les.id })))] : [uitleg('Mag niemand het bestand nog gebruiken, bijvoorbeeld door een probleem met rechten? Trek de les dan in. Wil je alleen stoppen met verkopen? Kies dan “Trek terug” of “Zet in het archief”. Kopers houden dan toegang.'), maak('div', { class: 'knoppen' }, knop('Trek de les in', 'knop lijn', intrek))]),
    ];
  }

  // ---------- Versies ----------

  const versies = (les) => [kaart('Alle versies', les.versies.length ? [uitleg('Een gepubliceerde versie verandert nooit meer. Wie een oude versie kocht, kan die blijven downloaden.'), tabel('Versies', ['Versie', 'Gepubliceerd', 'Waarom', 'Bestanden', 'Kopers', 'Actie'], les.versies.map((v) => [maak('div', {}, `Versie ${v.nummer} `, v.nu && stand('Staat online', 'goed')), `${moment(v.gemaakt)}${v.door ? `, ${v.door}` : ''}`, v.notitie || '–', String(v.bestanden), String(v.kopers), maak('div', { class: 'acties' }, maak('a', { class: 'link', href: zipAdres(les.id, 'pakket', v.id), download: true, 'aria-label': `Download de zip van versie ${v.nummer}` }, 'Zip'), !v.nu && les.keuzes.magPubliceren && les.status !== 'gearchiveerd' && knop('Zet terug', 'link', () => doe('versie-herstellen', { les: les.id, versie: v.id }), { 'aria-label': `Zet versie ${v.nummer} terug` }))]))] : leeg('Deze les is nog niet gepubliceerd.')), les.status === 'gearchiveerd' && les.keuzes.magPubliceren && kaart('Archief', [maak('p', {}, 'Deze les staat in het archief.'), maak('div', { class: 'knoppen' }, knop('Haal uit het archief', 'knop', () => doe('les-herstellen', { les: les.id })))])];

  // ==================== BESTAAND MATERIAAL ====================

  pagina('bestaand-materiaal', { titel: 'Bestaand materiaal', menu: 'lespakketten', recht: RECHT, school: false }, (ctx) => [
    kop('Bestaand materiaal', { terug: ['Alle lessen en pakketten', adres('lespakketten')], onder: 'De lessen van de vorige website. Er is niets verwijderd.' }),
    kaart('Let op voordat je echt gaat verkopen', opsomming(['De originelen staan ook op de openbare website. Iedereen kan ze daar gratis ophalen.', 'Op een echte server blijft de verkoop daarom dicht, tot jij bevestigt dat ze daar weg zijn. In deze testomgeving kun je alles proberen.'])),
    kaart('Zo komen deze lessen in de bibliotheek', [maak('p', {}, 'Bij ', link('Collectie controleren', 'collectie'), ' worden ze ingelezen als losse les, met een eigen kopie van de bestanden. Het origineel blijft staan.'), uitleg('Wil je er een compleet lespakket van maken? Dan zie je hieronder wat er nog ontbreekt.')]),
    lijst(ctx, { pad: 'lespakketten-bestaand', titel: 'Bestaand materiaal', school: false, zoek: 'Zoek op titel of onderwerp',
      filters: [{ naam: 'soort', label: 'Soort', keuzes: [['', 'Alles'], ['Lezen', 'Lezen'], ['Grammatica', 'Grammatica'], ['Schrijven', 'Schrijven']] }, { naam: 'niveau', label: 'Niveau', keuzes: [['', 'Alle niveaus'], ...['A1', 'A2', 'B1', 'B2'].map((n) => [n, n])] }],
      kolommen: [{ naam: 'Les', cel: (l) => maak('div', {}, maak('a', { href: l.adres, target: '_blank', rel: 'noopener', lang: 'en' }, l.titel), maak('p', {}, l.extra)) }, { naam: 'Soort', cel: (l) => `${l.soort}, ${l.niveau}` }, { naam: 'Bestanden', cel: (l) => tel(l.bestanden, 'bestand', 'bestanden') }, { naam: 'Nodig voor een pakket', cel: (l) => l.mist.join(', ') || 'Niets' }, { naam: 'Actie', cel: (l) => (l.les ? link('Bekijk in de bibliotheek', 'lespakket', l.les) : l.bestanden ? knop('Maak een concept', 'link', async () => { const { id } = await stuur('POST', 'lespakketten-bestaand', { sleutel: l.sleutel }); meld('Het concept staat klaar.'); ga('lespakket', id); }, { 'aria-label': `Maak een concept van ${l.titel}` }) : 'Geen bestanden') }] }),
  ]);
})();
