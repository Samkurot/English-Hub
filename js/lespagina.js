'use strict';

// English Hub: de pagina van één les (materiaal.html?id=...).
//
//   1. Voorbereiden   lesdoel, tijd, werkvorm, wat je klaarlegt en hoe je de les geeft
//   2. In de klas     digibord, audio, werkbladen, uitleg, teksten en vragen. Hier staat nooit een antwoord.
//   3. Nakijken       antwoorden, voorbeeldteksten en rubric. Alles staat dicht. Je klapt zelf open wat je nodig hebt.
//
// Ga je naar het digibord en weer terug? Dan is alles bij Nakijken weer dicht. Zo komt er niet per ongeluk een antwoord op het bord.
// Print je de pagina zelf (Ctrl + P)? Dan krijg je alleen deel 2. De inhoud komt uit js/lesinhoud.js.

(() => {
  const vind = (id) => document.getElementById(id), KLAS = ['werkblad', 'presentatie', 'audio', 'rolkaarten'], DOCENT = ['lesplan', 'antwoorden', 'transcript', 'voorbeeldtekst', 'rubric'];
  const TEKEN = { werkblad: 'werkblad', presentatie: 'scherm', audio: 'luisteren', rolkaarten: 'spreken', lesplan: 'planner', antwoorden: 'vink', transcript: 'uitleg', voorbeeldtekst: 'schrijven', rubric: 'opdracht' };
  const sets = new Map();   // bij grammatica: welke tien vragen er nu staan
  let x, les, alles, printsoort = 'klas';

  const uitklap = (kop, vul, { open = false, stijl = '' } = {}) => {
    const binnen = maak('div', { class: 'uitinhoud' }), el = maak('details', { class: `uit ${stijl}`.trim() }, maak('summary', {}, icoon('omlaag'), maak('span', {}, ...[kop].flat())), binnen);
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
  const maakDelen = (soorten) => { const rij = x.delen.filter(([soort, , adres]) => soorten.includes(soort) && !(soort === 'audio' && Materiaal.isBestand(adres))); return rij.length ? [maak('ul', { class: 'bestanden' }, ...rij.map(maakDeel))] : []; };


  // ==================== DE VRAGEN ====================

  const setVan = (blok) => sets.get(blok) ?? 0;
  const maakVraag = (v) => maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}`), maak('div', {}, ...v.maak()));

  function maakBlok(blok, i) {
    const kop = blok.naam === blok.kopnaam ? blok.naam : [maak('span', { class: 'bloknaam' }, blok.naam), ' ', maak('span', blok.taal ? { lang: blok.taal } : {}, blok.kopnaam)];
    const binnen = () => {
      if (!blok.vragen) return [maak('div', { class: 'lesstof', ...(blok.taal && { lang: blok.taal }) }, ...blok.maak())];
      const vak = maak('div', { class: 'lesstof' });
      const toon = () => vak.replaceChildren(maak('p', { class: 'opdracht', ...(blok.taal && { lang: blok.taal }) }, ...blok.opdracht(setVan(blok))), maak('ol', { class: `vragenlijst ${blok.compact ? 'compact' : ''}`.trim() }, ...blok.vragen(setVan(blok)).map(maakVraag)));
      toon();
      if (blok.sets < 2) return [vak];
      const stand = maak('span', { class: 'zacht', role: 'status' }), knop = maak('button', { type: 'button', class: 'knop lijn' }, icoon('wissel'), 'Tien andere vragen');
      const zeg = () => { stand.textContent = `Reeks ${setVan(blok) + 1} van ${blok.sets}`; }; zeg();
      knop.addEventListener('click', () => { sets.set(blok, (setVan(blok) + 1) % blok.sets); toon(); zeg(); for (const el of document.querySelectorAll('.antwoorden')) if (el.dataset.blok === `${i}`) el.leeg(); });
      return [vak, maak('div', { class: 'knoppen geenprint' }, knop, stand)];
    };
    return uitklap(kop, binnen, { open: i === 0, stijl: 'blok' });
  }

  const maakAntwoorden = (blok) => blok.vragen(setVan(blok)).map((v) => maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}`), maak('div', {}, maak('p', {}, ...v.antwoord()), maak('p', { class: 'zacht' }, ...v.uitleg()))));


  // ==================== PRINTEN ====================
  // Er zijn twee soorten print. Voor de klas: alleen deel 2, zonder antwoorden. Voor de docent: deel 1 en deel 3.

  let dicht = [];
  function klaarVoorPrint() {
    document.body.dataset.print = printsoort; dicht = [];
    for (const el of document.querySelectorAll(printsoort === 'docent' ? '#nakijken details' : '#klas details')) if (!el.open) { dicht.push(el); el.vul(); el.open = true; }
  }
  function naPrint() { for (const el of dicht) if (printsoort === 'docent') el.leeg(); else el.open = false; dicht = []; printsoort = 'klas'; delete document.body.dataset.print; }
  addEventListener('beforeprint', klaarVoorPrint); addEventListener('afterprint', naPrint);
  const printknop = (soort, tekst, stijl = 'knop lijn') => { const knop = maak('button', { type: 'button', class: stijl }, icoon('print'), tekst); knop.addEventListener('click', () => { printsoort = soort; print(); }); return knop; };


  // ==================== DE PAGINA ====================

  const maakFeit = (naam, ...waarde) => maak('div', {}, maak('dt', {}, naam), maak('dd', {}, ...waarde));

  function toon() {
    const bord = Materiaal.bord(x), taal = Materiaal.taalVan(x), vragen = les.blokken.filter((b) => b.vragen), metAntwoord = vragen.filter((b) => b.vragen(0)[0].antwoord);
    const plek = Materiaal.leesPlek(), hoofd = x.soort === 'grammar' ? ['grammar.html', 'Alle grammatica'] : x.soort === 'isk' || x.soort === 'vocational' ? ['resources.html', 'Al het materiaal'] : [`${x.onderdeel[0]}.html`, `Alles bij ${Materiaal.ONDERDELEN[x.onderdeel[0]][0]}`];
    const terug = maak('a', { class: 'link terug', href: plek?.adres ?? hoofd[0] }, icoon('pijl'), plek ? `Terug naar ${plek.naam}` : hoofd[1]);
    terug.addEventListener('click', () => { if (plek) Materiaal.bewaarPlek({ ...plek, terug: true }); });

    const naarBord = () => maak('a', { class: 'knop', href: bord }, icoon('scherm'), maak('span', { lang: 'en' }, 'Present'), maak('span', { class: 'verborgen' }, ': laat de les op het digibord zien, zonder antwoorden'));
    const audio = les.geluid ? [maak('div', { class: 'opname' }, maak('p', {}, maak('b', {}, 'De opname'), ` · ${x.feiten.find((f) => f.startsWith('Audio'))?.slice(6) ?? ''}`), maak('audio', { controls: '', src: les.geluid, preload: 'metadata', 'aria-label': `Opname bij ${x.titel}` }))] : [];
    const eigenBlad = !['isk', 'vocational', 'writing'].includes(x.soort);   // deze drie hebben hun eigen bladen
    const klasprint = eigenBlad ? [printknop('klas', { grammar: 'Print uitleg en vragen, zonder antwoorden', opdracht: 'Print de opdracht', taaldorp: 'Print situatie en gesprek' }[x.soort] ?? 'Print de vragen, zonder antwoorden')] : [];

    document.title = `${x.titel} - ${x.niveaus.join(', ')} - English Hub`;
    vind('les').replaceChildren(
      maak('header', { class: 'leskop' }, terug,
        maak('p', { class: 'printmerk' }, maak('img', { src: 'icoon.svg', alt: '', width: '28', height: '28' }), maak('b', { lang: 'en' }, 'English Hub'), maak('span', { class: 'printnaam' }, 'Naam: ', maak('i', {}), ' Klas: ', maak('i', {}))),   // alleen op papier
        maak('p', { class: 'matkop' }, ...x.niveaus.map((n) => maak('span', { class: 'niveau' }, n)), maak('span', { lang: 'en' }, x.onderdeel.map((o) => Materiaal.ONDERDELEN[o][0]).join(', ')), ...(Materiaal.tijd(x) ? [maak('span', {}, Materiaal.tijd(x))] : [])),
        maak('h1', { lang: taal }, x.titel), ...(x.nl ? [maak('p', { class: 'lesnl', lang: x.soort === 'reading' ? 'en' : 'nl' }, x.nl)] : []),
        maak('div', { class: 'knoppen' }, ...(bord ? [naarBord()] : []), maak('a', { class: 'knop lijn', href: '#klas' }, icoon('werkblad'), 'Werkbladen en opdrachten'), maak('a', { class: 'knop lijn', href: '#nakijken' }, icoon('vink'), 'Nakijken'))),

      maak('section', { class: 'lesdeel', id: 'voorbereiden' }, maak('h2', {}, maak('span', { class: 'deelnr' }, '1'), 'Voorbereiden'), maak('div', { class: 'tweekolom' },
        maak('div', { class: 'kaart' }, maak('h3', {}, 'Dit leert de klas'), maak('ul', { class: 'punten' }, ...les.doelen.map((d) => maak('li', {}, d))),
          maak('dl', { class: 'feiten' },
            maakFeit('Niveau', x.niveaus.join(', ')), ...(x.minuten?.length ? [maakFeit('Lestijd', Materiaal.tijd(x))] : []), ...(x.werkvormen?.length ? [maakFeit('Werkvorm', x.werkvormen.join(', '))] : []), ...(x.doelgroepen?.length ? [maakFeit('Doelgroep', x.doelgroepen.map((d) => (d === 'isk' ? 'ISK' : d)).join(', '))] : []),
            ...(x.feiten?.length ? [maakFeit('In deze les', x.feiten.join(' · '))] : []), ...(x.vraagtypen?.length ? [maakFeit('Vraagtypen', maak('span', { lang: 'en' }, x.vraagtypen.join(', ')))] : [])),
          ...(les.noot ? [maak('p', { class: 'zacht' }, les.noot)] : [])),
        maak('div', { class: 'kaart' }, maak('h3', {}, 'Dit leg je klaar'), maak('ul', { class: 'punten' }, ...les.nodig.map((n) => maak('li', {}, n))), maak('h3', {}, 'Zo kun je de les geven'), maak('ol', { class: 'punten' }, ...les.stappen.map((s) => maak('li', {}, s))),
          ...(les.letop?.length ? [maak('h3', {}, 'Goed om te weten'), maak('ul', { class: 'punten' }, ...les.letop.map((l) => maak('li', {}, l)))] : []),
          ...(les.meer ? [maak('a', { class: 'link geenprint', href: les.meer.adres }, les.meer.naam, icoon('pijl'))] : [])))),

      maak('section', { class: 'lesdeel', id: 'klas' }, maak('h2', {}, maak('span', { class: 'deelnr' }, '2'), 'In de klas'),
        maak('div', { class: 'kaart klasacties' }, ...audio, ...maakDelen(KLAS), maak('div', { class: 'knoppen' }, ...(bord ? [naarBord()] : []), ...klasprint),
          maak('p', { class: 'zacht' }, ...(bord ? ['Op het digibord staan de opdrachten in grote letters, zonder antwoorden. '] : []), maak('a', { href: les.online.adres }, les.online.naam), `. ${les.online.uitleg}`),
          ...(x.soort === 'grammar' ? [maak('p', { class: 'zacht' }, 'Wil je één werkblad kiezen? ', maak('a', { href: `werkbladen.html?les=${Materiaal.lescode(x)}` }, 'Bekijk de 15 werkbladen'), '. Of ', maak('a', { href: `generator.html?les=${Materiaal.lescode(x)}` }, 'maak een nieuw werkblad'), ': dan print je de antwoorden apart.')] : [])),
        maak('div', { class: 'blokken' }, ...les.blokken.map(maakBlok))),

      maak('section', { class: 'lesdeel', id: 'nakijken' }, maak('h2', {}, maak('span', { class: 'deelnr' }, '3'), 'Nakijken'),
        ...(les.ontbreekt ? [maak('p', { class: 'kaart' }, les.ontbreekt)] : [
          maak('p', { class: 'geenprint nakijkuitleg' }, 'Alles staat hier dicht, zodat je je scherm kunt delen. Klap zelf open wat je nodig hebt.'),
          ...(maakDelen(DOCENT).length || metAntwoord.length || les.nakijken.length ? [maak('div', { class: 'kaart geenprint' }, ...maakDelen(DOCENT), maak('div', { class: 'knoppen' }, ...(metAntwoord.length || les.nakijken.length ? [printknop('docent', 'Print het docentblad, met antwoorden')] : []), ...(les.docentblad ? [maak('a', { class: 'knop lijn', href: les.docentblad }, icoon('werkblad'), 'Open het docentblad')] : []))) ] : []),
          maak('div', { class: 'blokken' },
            ...metAntwoord.map((blok) => { const el = uitklap([maak('span', { class: 'bloknaam' }, blok.toonwoord === 'voorbeeld' ? 'Voorbeelden' : 'Antwoorden'), ' ', maak('span', {}, blok.naam === blok.kopnaam ? blok.naam : `${blok.naam}: `, ...(blok.naam === blok.kopnaam ? [] : [maak('span', blok.taal ? { lang: blok.taal } : {}, blok.kopnaam)]))], () => [maak('ol', { class: 'vragenlijst antwoordlijst' }, ...maakAntwoorden(blok))], { stijl: 'blok antwoorden' }); el.dataset.blok = les.blokken.indexOf(blok); return el; }),
            ...les.nakijken.map((n) => uitklap(n.kop, () => [maak('div', { class: 'lesstof' }, ...n.maak())], { stijl: 'blok' })))])),
      ...maakVerwant());
  }


  // ==================== ANDERE LESSEN ====================

  function maakVerwant() {
    const rij = (kop, uitleg, lijst) => (lijst.length ? [maak('section', { class: 'lesdeel verwant geenprint' }, maak('h2', { class: 'tussenkop' }, kop), ...(uitleg ? [maak('p', { class: 'zacht' }, uitleg)] : []), maak('ul', { class: 'verwanten' }, ...lijst.map((y) => maak('li', {}, maak('a', { href: Materiaal.pagina(y) }, maak('span', { class: 'niveaus' }, ...y.niveaus.map((n) => maak('span', { class: 'niveau' }, n))), maak('span', {}, maak('b', { lang: Materiaal.taalVan(y) }, y.titel), ...(y.nl ? [maak('span', { class: 'zacht', lang: y.soort === 'reading' ? 'en' : 'nl' }, y.nl)] : [])), icoon('pijl'))))))] : []);
    const familie = x.familie ? alles.filter((y) => y.familie === x.familie && y !== x) : [];
    if (x.soort === 'grammar') {
      // Bij grammatica is er per niveau een eigen les. We verwijzen naar hetzelfde onderwerp op een ander niveau.
      const zelfde = GRAMMATICA.filter((o) => x.onderwerpen.includes(o.id)), eigen = x.niveaus[0], samen = (n) => (n === 'Pre-A1' ? 'A1' : n);
      return zelfde.slice(0, 2).map((o) => { const lessen = alles.filter((y) => y.onderwerpen?.includes(o.id)), niveaus = [...new Set(lessen.map((y) => samen(y.niveaus[0])))];
        return maak('section', { class: 'lesdeel verwant geenprint' }, maak('h2', { class: 'tussenkop' }, 'Hetzelfde onderwerp: ', maak('span', { lang: 'en' }, o.naam)), maak('p', { class: 'zacht' }, 'Andere lessen over dit onderwerp, op elk niveau dat er is.'),
          maak('nav', { class: 'niveaurij', 'aria-label': `${o.naam}: kies een niveau` }, ...niveaus.map((n) => maak('a', { href: `grammar.html?onderwerp=${o.id}&niveau=${n.toLowerCase()}`, ...(n === samen(eigen) && { 'aria-current': 'true' }) }, `${n} (${lessen.filter((y) => samen(y.niveaus[0]) === n).length})`)))); });
    }
    const lijkt = alles.filter((y) => y !== x && y.soort === x.soort && !familie.includes(y) && y.niveaus.some((n) => x.niveaus.includes(n))), zelfdeVorm = (y) => (y.feiten?.[0] === x.feiten?.[0] ? 0 : 1);
    return [...rij('Andere niveaus van deze les', x.soort === 'reading' ? 'Hetzelfde thema, met een tekst op een ander niveau.' : 'Dezelfde les, op een ander niveau.', familie), ...rij('Vergelijkbaar materiaal', '', lijkt.map((y, i) => [y, i]).sort(([a, i], [b, j]) => zelfdeVorm(a) - zelfdeVorm(b) || i - j).slice(0, 4).map(([y]) => y))];
  }


  // ==================== START ====================

  const sluitAntwoorden = () => { for (const el of document.querySelectorAll('#nakijken details')) el.leeg(); };

  async function start() {
    alles = await Materiaal.laad(); const id = new URLSearchParams(location.search).get('id') ?? '';
    x = alles.find((y) => y.id === id);
    if (!x || !Lesinhoud.kan(x)) {
      if (x) { location.replace(x.adres); return; }
      vind('laden').replaceChildren(maak('h1', {}, 'Deze les bestaat niet'), maak('p', {}, 'Misschien is de link niet compleet.'), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: 'resources.html' }, 'Zoek in al het materiaal')));
      return;
    }
    les = await Lesinhoud.laad(x); toon(); vind('laden').hidden = true; vind('les').hidden = false;
    // Van het digibord terug? Of weg van deze pagina? Dan gaan de antwoorden weer dicht.
    addEventListener('pagehide', sluitAntwoorden); addEventListener('pageshow', (e) => { if (e.persisted) sluitAntwoorden(); });
    if (location.hash.length > 1) vind(location.hash.slice(1))?.scrollIntoView();
  }
  start().catch((fout) => { console.error(fout); vind('laden').replaceChildren(maak('p', {}, fout.dicht ?? 'Het laden lukt nu niet. Kijk of je internet hebt en laad de pagina opnieuw.')); });
})();
