'use strict';

// English Hub: de pagina van één les (materiaal.html?id=...).
//
//   1. Voorbereiden   lesdoel, tijd, werkvorm, wat je klaarlegt en hoe je de les geeft
//   2. In de klas     digibord, audio, werkbladen, uitleg, teksten en vragen. Hier staat nooit een antwoord.
//   3. Nakijken       antwoorden, voorbeeldteksten en rubric. Alles staat dicht. Je klapt zelf open wat je nodig hebt.
//
// Bij een activiteit kies je de lestijd en de steun. Die keuze staat in het adres (&tijd=20&hulp=support), dus je kunt hem delen.
//
// Ga je naar het digibord en weer terug? Dan is alles bij Nakijken weer dicht. Zo komt er niet per ongeluk een antwoord op het bord.
// Print je de pagina zelf (Ctrl + P)? Dan krijg je alleen deel 2. De inhoud komt uit js/lesinhoud.js.

(() => {
  const vind = (id) => document.getElementById(id), KLAS = ['werkblad', 'presentatie', 'audio', 'rolkaarten'], DOCENT = ['lesplan', 'antwoorden', 'transcript', 'voorbeeldtekst', 'rubric'];
  const TEKEN = { werkblad: 'werkblad', presentatie: 'scherm', audio: 'luisteren', rolkaarten: 'spreken', lesplan: 'planner', antwoorden: 'vink', transcript: 'uitleg', voorbeeldtekst: 'schrijven', rubric: 'opdracht' };
  const sets = new Map();   // bij grammatica: welke tien vragen er nu staan
  let x, les, alles, keuze = {}, printsoort = 'klas';

  const uitklap = (kop, vul, { open = false, stijl = '' } = {}) => {
    const binnen = maak('div', { class: 'uitinhoud' }), el = maak('details', { class: `uit ${stijl}`.trim() }, maak('summary', {}, icoon('omlaag'), maak('h3', {}, ...[kop].flat())), binnen);
    // De inhoud komt er pas in als je hem opent. Een antwoord staat dus niet al onzichtbaar op de pagina.
    el.vul = () => { if (!binnen.childElementCount) binnen.replaceChildren(...vul()); }; el.leeg = () => { el.open = false; binnen.replaceChildren(); };
    el.addEventListener('toggle', () => { if (el.open) el.vul(); });
    if (open) { el.vul(); el.open = true; }
    return el;
  };


  // ==================== BESTANDEN EN ONDERDELEN ====================

  // Een echt bestand download of open je. Een onderdeel op een andere pagina open of print je.
  function maakDeel([soort, naam, adres]) {
    const eind = adres.match(/\.(pdf|pptx|docx|mp3)$/)?.[1], wat = eind === 'pptx' || eind === 'docx' ? 'Download' : eind === 'pdf' ? 'Open pdf' : soort === 'rolkaarten' || adres.includes('schrijfblad') || adres.includes('#printen') ? 'Bekijk en print' : 'Open';
    const uitleg = x.soort === 'grammar' && soort === 'werkblad' ? 'Achter elk werkblad zit een blad met de antwoorden. Print dat blad niet mee voor je klas.' : x.soort === 'grammar' && soort === 'antwoorden' ? 'Ze staan achterin de pdf met alle werkbladen.' : { pptx: 'PowerPoint, je kunt hem aanpassen', docx: 'Word, je kunt hem aanpassen' }[eind] ?? '';
    return maak('li', {}, icoon(TEKEN[soort]), maak('span', {}, maak('b', {}, naam), ...(uitleg ? [maak('span', { class: 'zacht' }, uitleg)] : [])), maak('a', { class: 'link', href: adres, ...((eind === 'pptx' || eind === 'docx') && { download: '' }) }, wat, maak('span', { class: 'verborgen' }, `: ${naam}`)));
  }
  const maakDelen = (soorten) => { const rij = (x.delen ?? []).filter(([soort, , adres]) => soorten.includes(soort) && !adres.startsWith('materiaal.html') && !(soort === 'audio' && Materiaal.isBestand(adres))); return rij.length ? [maak('ul', { class: 'bestanden' }, ...rij.map(maakDeel))] : []; };


  // ==================== DE VRAGEN ====================

  const setVan = (blok) => sets.get(blok) ?? 0;
  const maakVraag = (v) => maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}`), maak('div', {}, ...v.maak(), ...(v.ruimte ? [maak('div', { class: 'schrijflijnen opblad', 'aria-hidden': 'true' }, maak('i', {}))] : [])));   // op papier hoort er een schrijflijn onder

  function maakBlok(blok, i) {
    const kop = blok.naam === blok.kopnaam ? blok.naam : [maak('span', { class: 'bloknaam' }, blok.naam), ' ', maak('span', blok.taal ? { lang: blok.taal } : {}, blok.kopnaam)];
    const binnen = () => {
      if (!blok.vragen) return [maak('div', { class: 'lesstof', ...((blok.stoftaal ?? blok.taal) && { lang: blok.stoftaal ?? blok.taal }) }, ...blok.maak())];
      const vak = maak('div', { class: 'lesstof', ...(blok.stoftaal && { lang: blok.stoftaal }) });
      const toon = () => vak.replaceChildren(...(blok.opdracht(setVan(blok)).length ? [maak('p', { class: 'opdracht', ...((blok.opdrachttaal ?? blok.taal) && { lang: blok.opdrachttaal ?? blok.taal }) }, ...blok.opdracht(setVan(blok)))] : []), maak('ol', { class: `vragenlijst ${blok.compact ? 'compact' : ''}`.trim() }, ...blok.vragen(setVan(blok)).map(maakVraag)));
      toon();
      if (blok.sets < 2) return [vak];
      const stand = maak('span', { class: 'zacht', role: 'status' }), knop = maak('button', { type: 'button', class: 'knop lijn' }, icoon('wissel'), 'Tien andere vragen');
      const zeg = () => { stand.textContent = `Reeks ${setVan(blok) + 1} van ${blok.sets}`; }; zeg();
      knop.addEventListener('click', () => { sets.set(blok, (setVan(blok) + 1) % blok.sets); toon(); zeg(); for (const el of document.querySelectorAll('.antwoorden')) if (el.dataset.blok === `${i}`) el.leeg(); });
      return [vak, maak('div', { class: 'knoppen geenprint' }, knop, stand)];
    };
    return uitklap(kop, binnen, { open: i === 0, stijl: blok.apart ? 'blok apart' : 'blok' });
  }

  const maakAntwoorden = (blok) => blok.vragen(setVan(blok)).filter((v) => v.antwoord).map((v) => maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}`), maak('div', {}, maak('p', {}, ...(v.open ? [maak('span', { class: 'zacht' }, 'Voorbeeld: ')] : []), ...v.antwoord(), ...(v.punten ? [maak('span', { class: 'zacht' }, ` · ${v.punten} ${v.punten === 1 ? 'punt' : 'punten'}`)] : [])), ...(v.uitleg().length ? [maak('p', { class: 'zacht' }, ...v.uitleg())] : []))));


  // ==================== PRINTEN ====================
  // Er zijn twee soorten print. Voor de klas: alleen deel 2, zonder antwoorden. Voor de docent: deel 1 en deel 3.

  let dicht = [];
  function klaarVoorPrint() {
    document.body.dataset.print = printsoort; dicht = [];
    for (const el of document.querySelectorAll(printsoort === 'docent' ? '#nakijken details' : '#klas details')) if (el.vul && !el.open) { dicht.push(el); el.vul(); el.open = true; }
  }
  function naPrint() { for (const el of dicht) if (printsoort === 'docent') el.leeg(); else el.open = false; dicht = []; printsoort = 'klas'; delete document.body.dataset.print; }
  addEventListener('beforeprint', klaarVoorPrint); addEventListener('afterprint', naPrint);
  const printknop = (soort, tekst, stijl = 'knop lijn') => { const knop = maak('button', { type: 'button', class: stijl }, icoon('print'), tekst); knop.addEventListener('click', () => { printsoort = soort; print(); }); return knop; };


  // ==================== LESTIJD EN STEUN KIEZEN ====================

  const knoprij = (naam, keuzes, nu, kies) => { const rij = maak('div', { class: 'kiesrij', role: 'group', 'aria-label': naam }, maak('span', { class: 'kiesnaam' }, naam)); for (const [waarde, tekst] of keuzes) { const knop = maak('button', { type: 'button', value: waarde, 'aria-pressed': `${waarde === nu}` }, tekst); knop.addEventListener('click', () => kies(waarde)); rij.append(knop); } return rij; };
  async function herzie(nieuw) {
    keuze = { ...keuze, ...nieuw }; history.replaceState(history.state, '', Materiaal.metKeuze(`materiaal.html?id=${x.id}`, keuze));
    les = await Lesinhoud.laad(x, keuze); const naam = Object.keys(nieuw)[0]; toon();
    document.querySelector(`[data-kies="${naam}"] [aria-pressed="true"]`)?.focus({ preventScroll: true });
  }
  function maakKeuzes() {
    const rijen = [];
    if (les.routes?.length > 1) { const rij = knoprij('Lestijd', les.routes.map((r) => [`${r.minuten}`, `${r.minuten} minuten`]), `${les.minuten}`, (w) => herzie({ tijd: w })); rij.dataset.kies = 'tijd'; rijen.push(rij); }
    if (les.lessen?.length > 1) { const rij = knoprij('Welke les?', [...les.lessen.map((l) => [`${l.nr}`, `Les ${l.nr}`]), ['alles', 'Alle lessen']], `${les.lesnr}`, (w) => herzie({ les: w })); rij.dataset.kies = 'les'; rijen.push(rij); }
    if (les.hulpsoorten?.length > 1) { const rij = knoprij('Steun bij de taak', les.hulpsoorten.map((h) => [h, les.hulpnaam[h]]), les.hulp, (w) => herzie({ hulp: w })); rij.dataset.kies = 'hulp'; rijen.push(rij); }
    return rijen.length ? [maak('div', { class: 'keuzevak geenprint' }, ...rijen)] : [];
  }

  // De tijdlijn: wat doe je in welke minuut, en wat kun je letterlijk zeggen?
  function maakTijdlijn() {
    let nu = 0; const leskop = ({ nr, naam, product, controle }) => maak('div', { class: 'lesuur' }, maak('h4', {}, `Les ${nr}: `, naam), ...(product ? [maak('p', {}, maak('b', {}, 'Klaar aan het eind: '), ...Blad.opmaak(product))] : []), ...(controle ? [maak('p', {}, maak('b', {}, 'Controleer: '), ...Blad.opmaak(controle))] : []));
    return maak('ol', { class: 'tijdlijn' }, ...les.stappen.map((s) => { if (s.les) nu = 0; const van = nu; nu += s.min ?? 0;
      return maak('li', {}, ...(s.les ? [leskop(s.les)] : []), maak('p', { class: 'tijdkop' }, ...(s.min ? [maak('span', { class: 'tijdvak' }, `${van}–${nu}`), maak('span', { class: 'verborgen' }, ' minuten: ')] : []), maak('b', {}, s.kop), ...(s.kern ? [maak('span', { class: 'kernstap' }, 'kern van de les')] : [])),
        ...(s.doe ? [maak('p', {}, ...Blad.opmaak(s.doe))] : []), ...(s.zeg ? [maak('p', { class: 'zeg' }, maak('span', { class: 'zacht' }, 'Zeg: '), maak('q', { lang: 'en' }, ...Blad.opmaak(s.zeg)))] : []), ...(s.controle ? [maak('p', { class: 'zacht' }, 'Controle: ', s.controle)] : [])); }));
  }


  // ==================== DE PAGINA ====================

  const maakFeit = (naam, ...waarde) => maak('div', {}, maak('dt', {}, naam), maak('dd', {}, ...waarde));

  function toon() {
    const bord = Materiaal.bord(x) && Materiaal.metKeuze(Materiaal.bord(x), keuze), taal = Materiaal.taalVan(x), vragen = les.blokken.filter((b) => b.vragen && !b.herhaling), metAntwoord = vragen.filter((b) => b.vragen(0).some((v) => v.antwoord)), activiteit = Boolean(les.tijdlijn);
    const plek = Materiaal.leesPlek(), hoofd = x.soort === 'grammar' ? ['grammar.html', 'Alle grammatica'] : x.soort === 'isk' || x.soort === 'vocational' ? ['resources.html', 'Al het lesmateriaal'] : activiteit ? Materiaal.COLLECTIE[x.soort] ?? [`resources.html?soort=${x.soort}`, x.soort === 'les' ? 'Alle complete lessen' : `Alles bij ${Materiaal.SOORTEN[x.soort].toLowerCase()}`] : [`${x.onderdeel[0]}.html`, `Alles bij ${Materiaal.ONDERDELEN[x.onderdeel[0]][0]}`];
    const letop = () => (les.letop?.length ? [maak('h3', {}, 'Goed om te weten'), maak('ul', { class: 'punten' }, ...les.letop.map((l) => maak('li', {}, ...Blad.opmaak(l))))] : []);
    const toevoegen = () => Materiaal.toevoegknop(x, { naam: 'Voeg toe aan mijn les', keuze: () => ({ ...(activiteit && les.routes.length > 1 && { tijd: les.minuten }), ...(les.lesnr && { les: les.lesnr }), ...(les.hulpsoorten?.length > 1 && les.hulp !== 'standard' && { hulp: les.hulp }) }) });
    const terug = maak('a', { class: 'link terug', href: plek?.adres ?? hoofd[0] }, icoon('pijl'), plek ? `Terug naar ${plek.naam}` : hoofd[1]);
    terug.addEventListener('click', () => { if (plek) Materiaal.bewaarPlek({ ...plek, terug: true }); });

    const naarBord = () => maak('a', { class: 'knop', href: bord }, icoon(x.soort === 'spel' ? 'spel' : 'scherm'), x.soort === 'spel' ? 'Speel het spel' : 'Zet op het bord', ...(x.soort === 'spel' ? [] : [maak('span', { class: 'verborgen' }, ', zonder antwoorden')]));
    const audio = les.geluid ? [maak('div', { class: 'opname' }, maak('p', {}, maak('b', {}, 'De opname'), ` · ${x.feiten.find((f) => f.startsWith('Audio'))?.slice(6) ?? ''}`), maak('audio', { controls: '', src: les.geluid, preload: 'metadata', 'aria-label': `Opname bij ${x.titel}` }))] : [];
    const eigenBlad = !['isk', 'vocational', 'writing'].includes(x.soort);   // deze drie hebben hun eigen bladen
    const klasprint = eigenBlad ? [printknop('klas', { grammar: 'Print uitleg en vragen, zonder antwoorden', opdracht: 'Print de opdracht', taaldorp: 'Print situatie en gesprek' }[x.soort] ?? (les.lesnr === 'alles' ? 'Print het hele leerlingenboekje' : activiteit ? 'Print het leerlingblad' : null) ?? 'Print de vragen, zonder antwoorden')] : [];

    document.title = `${x.titel} - ${x.niveaus.join(', ')} - English Hub`; vindbaar(`materiaal.html?id=${x.id}`, `${x.titel} (${x.niveaus.join(', ')}). ${x.zin}`);
    vind('les').replaceChildren(
      maak('header', { class: 'leskop' }, terug,
        maak('p', { class: 'printmerk' }, maak('img', { src: 'icoon.svg', alt: '', width: '28', height: '28' }), maak('b', { lang: 'en' }, 'English Hub'), maak('span', { class: 'printnaam' }, 'Naam: ', maak('i', {}), ' Klas: ', maak('i', {}))),   // alleen op papier
        maak('p', { class: 'matkop' }, ...x.niveaus.map((n) => maak('span', { class: 'niveau' }, n)), maak('span', { lang: x.onderdeel?.length ? 'en' : 'nl' }, Materiaal.soortnaam(x)), ...(Materiaal.tijd(x) ? [maak('span', {}, Materiaal.tijd(x))] : []), ...(activiteit && x.onderdeel?.length ? [maak('span', { class: 'geenprint' }, Materiaal.SOORTEN[x.soort])] : []), ...(les.hulpsoorten?.length > 1 ? [maak('span', { class: 'alleenprint' }, les.versienaam[les.hulp])] : [])),
        maak('h1', { lang: taal }, x.titel), ...(x.nl && x.nl !== x.titel ? [maak('p', { class: 'lesnl', lang: x.soort === 'reading' ? 'en' : 'nl' }, x.nl)] : []),
        maak('div', { class: 'knoppen' }, ...(bord ? [naarBord()] : []), toevoegen(), maak('a', { class: 'knop lijn', href: '#klas' }, icoon('werkblad'), activiteit ? 'Bekijk de opdrachten' : 'Werkbladen en opdrachten'), maak('a', { class: 'knop lijn', href: '#nakijken' }, icoon('vink'), 'Nakijken'), Materiaal.favorietknop(x))),

      maak('section', { class: 'lesdeel', id: 'voorbereiden' }, maak('h2', {}, maak('span', { class: 'deelnr' }, '1'), 'Voorbereiden'), ...maakKeuzes(), maak('div', { class: 'tweekolom' },
        maak('div', { class: 'kaart' }, maak('h3', {}, 'Dit leert de klas'), maak('ul', { class: 'punten' }, ...les.doelen.map((d) => maak('li', {}, ...Blad.opmaak(d)))), ...(les.product ? [maak('h3', {}, 'Dit heeft de klas aan het eind'), maak('p', {}, ...Blad.opmaak(les.product))] : []), ...(les.voorkennis ? [maak('h3', {}, 'Dit moet de klas al kunnen'), maak('p', {}, ...Blad.opmaak(les.voorkennis))] : []),
          maak('dl', { class: 'feiten' },
            maakFeit('Niveau', x.niveaus.join(', ')), ...(x.minuten?.length ? [maakFeit('Lestijd', Materiaal.tijd(x))] : []), ...(x.kijktijd ? [maakFeit('Kijktijd', `${x.kijktijd} minuten, los van de lestijd`)] : []), ...(x.werkvormen?.length ? [maakFeit('Werkvorm', x.werkvormen.join(', '))] : []), ...(x.doelgroepen?.length ? [maakFeit('Doelgroep', [Materiaal.doelgroep(x), Materiaal.klassen(x)].filter(Boolean).join(', '))] : []),
            ...(x.printer ? [maakFeit('Printer', x.printer === 'nee' ? 'Niet nodig' : 'Wel nodig')] : []), ...(x.apparaat ? [maakFeit('Leerlingen', x.apparaat === 'nee' ? 'Hebben geen laptop of telefoon nodig' : 'Hebben een laptop of telefoon nodig')] : []), ...(les.punten ? [maakFeit('Punten', `${les.punten}`)] : []),
            ...(x.feiten?.length ? [maakFeit('In deze les', x.feiten.join(' · '))] : []), ...(x.vraagtypen?.length ? [maakFeit('Vraagtypen', maak('span', { lang: 'en' }, x.vraagtypen.join(', ')))] : [])),
          ...(les.noot ? [maak('p', { class: 'zacht' }, les.noot)] : []),
          ...[['Bij een oneven aantal', les.drietal], ['Voor snelle leerlingen', les.snelle], ['Heb je minder tijd?', les.korter]].filter(([, t]) => t).flatMap(([k, t]) => [maak('h3', {}, k), maak('p', {}, ...Blad.opmaak(t))]), ...(activiteit ? letop() : []),
          ...(les.bron?.length ? [maak('h3', {}, 'Bronnen'), maak('ul', { class: 'punten bronlijst' }, ...les.bron.map((b) => maak('li', {}, /^https:\/\//.test(b.adres ?? '') ? maak('a', { href: b.adres, rel: 'noopener' }, b.naam) : b.naam, ...(b.bij ? [`, ${b.bij}`] : []))))] : [])),
        maak('div', { class: 'kaart' }, maak('h3', {}, 'Dit leg je klaar'), maak('ul', { class: 'punten' }, ...les.nodig.map((n) => maak('li', {}, ...Blad.opmaak(n)))), maak('h3', {}, 'Zo kun je de les geven'), ...(activiteit ? [maakTijdlijn()] : [maak('ol', { class: 'punten' }, ...les.stappen.map((s) => maak('li', {}, s)))]),

          ...(activiteit ? [] : letop()),
          ...(les.meer ? [maak('a', { class: 'link geenprint', href: les.meer.adres }, les.meer.naam, icoon('pijl'))] : [])))),

      maak('section', { class: 'lesdeel', id: 'klas' }, maak('h2', {}, maak('span', { class: 'deelnr' }, '2'), 'In de klas'),
        maak('div', { class: 'kaart klasacties' }, ...audio, ...maakDelen(KLAS), maak('div', { class: 'knoppen' }, ...(bord ? [naarBord()] : []), ...klasprint),
          maak('p', { class: 'zacht' }, ...(bord ? [activiteit ? 'Op het digibord staat stap voor stap wat de klas nodig heeft, met een klok. Antwoorden zie je pas als je erop klikt. ' : 'Op het digibord staan de opdrachten in grote letters, zonder antwoorden. '] : []), ...(les.online ? [maak('a', { href: les.online.adres }, les.online.naam), `. ${les.online.uitleg}`] : [])),
          ...(x.soort === 'grammar' ? [maak('p', { class: 'zacht' }, 'Wil je één werkblad kiezen? ', maak('a', { href: `werkbladen.html?les=${Materiaal.lescode(x)}` }, 'Bekijk de 15 werkbladen'), '. Of ', maak('a', { href: `generator.html?les=${Materiaal.lescode(x)}` }, 'maak een nieuw werkblad'), ': dan print je de antwoorden apart.')] : [])),
        Leesstand.maakKnop(), maak('div', { class: 'blokken' }, ...les.blokken.filter((b) => !b.herhaling).map(maakBlok))),

      maak('section', { class: 'lesdeel', id: 'nakijken' }, maak('h2', {}, maak('span', { class: 'deelnr' }, '3'), 'Nakijken'),
        ...(les.ontbreekt ? [maak('p', { class: 'kaart' }, les.ontbreekt)] : [
          maak('p', { class: 'geenprint nakijkuitleg' }, metAntwoord.length || les.nakijken.length || (x.delen ?? []).some(([s]) => DOCENT.includes(s)) ? 'Alles staat hier dicht, zodat je je scherm kunt delen. Klap zelf open wat je nodig hebt.' : 'Bij deze activiteit valt niets na te kijken. Luister naar de klas en geef één compliment en één tip.'),
          ...(maakDelen(DOCENT).length || metAntwoord.length || les.nakijken.length ? [maak('div', { class: 'kaart geenprint' }, ...maakDelen(DOCENT), maak('div', { class: 'knoppen' }, ...(metAntwoord.length || les.nakijken.length ? [printknop('docent', 'Print het docentblad, met antwoorden')] : []), ...(les.punten ? [maak('a', { class: 'knop lijn', href: `grade-studio.html?punten=${les.punten}&les=${encodeURIComponent(x.titel)}` }, icoon('toets'), `Open in Grade Studio (${les.punten} punten)`)] : []), ...(les.docentblad ? [maak('a', { class: 'knop lijn', href: les.docentblad }, icoon('werkblad'), 'Open het docentblad')] : []))) ] : []),
          maak('div', { class: 'blokken' },
            ...metAntwoord.map((blok) => { const el = uitklap([maak('span', { class: 'bloknaam' }, blok.toonwoord === 'voorbeeld' ? 'Voorbeelden' : 'Antwoorden'), ' ', maak('span', {}, blok.naam === blok.kopnaam ? blok.naam : `${blok.naam}: `, ...(blok.naam === blok.kopnaam ? [] : [maak('span', blok.taal ? { lang: blok.taal } : {}, blok.kopnaam)]))], () => [maak('ol', { class: 'vragenlijst antwoordlijst' }, ...maakAntwoorden(blok))], { stijl: 'blok antwoorden' }); el.dataset.blok = les.blokken.indexOf(blok); return el; }),
            ...les.nakijken.map((n) => uitklap(n.kop, () => [maak('div', { class: 'lesstof' }, ...n.maak())], { stijl: 'blok' })))])),
      ...maakVerwant());
  }


  // ==================== ANDERE LESSEN ====================

  // Bij deze soorten is een familie geen rij met niveaus, maar een groep lessen die bij elkaar hoort.
  const FAMILIEKOP = { land: ['Andere landen', ''], film: ['Andere filmlessen', ''], literatuur: ['Meer over lezen en literatuur', ''] };
  function maakVerwant() {
    const rij = (kop, uitleg, lijst, waarom = () => '') => (lijst.length ? [maak('section', { class: 'lesdeel verwant geenprint' }, maak('h2', { class: 'tussenkop' }, kop), ...(uitleg ? [maak('p', { class: 'zacht' }, uitleg)] : []), maak('ul', { class: 'verwanten' }, ...lijst.map((y) => maak('li', {}, maak('a', { href: Materiaal.pagina(y) }, maak('span', { class: 'niveaus' }, ...y.niveaus.map((n) => maak('span', { class: 'niveau' }, n))), maak('span', {}, maak('b', { lang: Materiaal.taalVan(y) }, y.titel), ...(waarom(y) || y.nl ? [maak('span', { class: 'zacht', lang: y.soort === 'reading' && !waarom(y) ? 'en' : 'nl' }, waarom(y) || y.nl)] : [])), icoon('pijl'))))))] : []);
    const familie = x.familie ? alles.filter((y) => y.familie === x.familie && y !== x) : [];
    if (x.soort === 'grammar') {
      // Bij grammatica is er per niveau een eigen les. We verwijzen naar hetzelfde onderwerp op een ander niveau.
      const zelfde = GRAMMATICA.filter((o) => x.onderwerpen.includes(o.id)), eigen = x.niveaus[0], samen = (n) => (n === 'Pre-A1' ? 'A1' : n);
      return zelfde.slice(0, 2).map((o) => { const lessen = alles.filter((y) => y.onderwerpen?.includes(o.id)), niveaus = [...new Set(lessen.map((y) => samen(y.niveaus[0])))];
        return maak('section', { class: 'lesdeel verwant geenprint' }, maak('h2', { class: 'tussenkop' }, 'Hetzelfde onderwerp: ', maak('span', { lang: 'en' }, o.naam)), maak('p', { class: 'zacht' }, 'Andere lessen over dit onderwerp, op elk niveau dat er is.'),
          maak('nav', { class: 'niveaurij', 'aria-label': `${o.naam}: kies een niveau` }, ...niveaus.map((n) => maak('a', { href: `grammar.html?onderwerp=${o.id}&niveau=${n.toLowerCase()}`, ...(n === samen(eigen) && { 'aria-current': 'true' }) }, `${n} (${lessen.filter((y) => samen(y.niveaus[0]) === n).length})`)))); });
    }
    // Een activiteit: eerst hetzelfde thema, dan dezelfde soort. We zeggen erbij waarom je hem hier ziet.
    if (les.tijdlijn) {
      const samen = (y) => (x.themas ?? []).filter((t) => y.themas?.includes(t)), niveau = (y) => (y.niveaus ?? []).find((n) => x.niveaus.includes(n));
      const punten = (y) => (niveau(y) ? 4 : 0) + samen(y).length * 3 + (y.soort === x.soort ? 2 : 0);
      const reden = (y) => (samen(y).length ? `Ook over ${samen(y)[0]}, op ${niveau(y) ?? y.niveaus?.join(', ')}` : `${Materiaal.SOORTEN[y.soort]}, ook op ${niveau(y)}`);
      const andere = alles.filter((y) => y !== x && !familie.includes(y) && niveau(y) && y.soort !== 'grammar' && (samen(y).length || y.soort === x.soort)).map((y, i) => [y, punten(y), i]).sort(([, a, i], [, b, j]) => b - a || i - j).slice(0, 3).map(([y]) => y);
      const [famkop, famuitleg] = FAMILIEKOP[x.soort] ?? ['Andere niveaus van deze les', 'Dezelfde activiteit, op een ander niveau.'];
      return [...rij(famkop, famuitleg, familie), ...rij('Past hier goed bij', '', andere, reden)];
    }
    const lijkt = alles.filter((y) => y !== x && y.soort === x.soort && !familie.includes(y) && y.niveaus.some((n) => x.niveaus.includes(n))), zelfdeVorm = (y) => (y.feiten?.[0] === x.feiten?.[0] ? 0 : 1);
    return [...rij('Andere niveaus van deze les', x.soort === 'reading' ? 'Hetzelfde thema, met een tekst op een ander niveau.' : 'Dezelfde les, op een ander niveau.', familie), ...rij('Vergelijkbaar materiaal', '', lijkt.map((y, i) => [y, i]).sort(([a, i], [b, j]) => zelfdeVorm(a) - zelfdeVorm(b) || i - j).slice(0, 4).map(([y]) => y))];
  }


  // ==================== START ====================

  const leesKeuze = () => { const adres = new URLSearchParams(location.search); keuze = Object.fromEntries(['tijd', 'hulp', 'les'].map((k) => [k, adres.get(k)]).filter(([, w]) => w)); };
  const sluitAntwoorden = () => { for (const el of document.querySelectorAll('#nakijken details')) el.leeg(); };

  async function start() {
    alles = await Materiaal.laad(); const id = new URLSearchParams(location.search).get('id') ?? '';
    x = alles.find((y) => y.id === id);
    if (!x || !Lesinhoud.kan(x)) {
      if (x) { location.replace(x.adres); return; }
      vindbaar(); vind('laden').replaceChildren(maak('h1', {}, 'Deze les bestaat niet'), maak('p', {}, 'Misschien is de link niet compleet.'), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: 'resources.html' }, 'Zoek in al het materiaal')));
      return;
    }
    leesKeuze(); les = await Lesinhoud.laad(x, keuze); toon(); MijnLes.bekeken(x.id); vind('laden').hidden = true; vind('les').hidden = false;
    // Van het digibord terug? Of weg van deze pagina? Dan gaan de antwoorden weer dicht.
    addEventListener('pagehide', sluitAntwoorden); addEventListener('pageshow', (e) => { if (e.persisted) sluitAntwoorden(); });
    if (location.hash.length > 1) vind(location.hash.slice(1))?.scrollIntoView();
  }
  start().catch((fout) => { console.error(fout); vind('laden').replaceChildren(maak('p', {}, fout.dicht ?? 'Het laden lukt nu niet. Kijk of je internet hebt en laad de pagina opnieuw.')); });
})();
