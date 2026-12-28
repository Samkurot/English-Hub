'use strict';

// English Hub: het lesmateriaal, en de kaart waarmee je het op elke pagina ziet.
//
// Al het materiaal staat in één lijst: materiaal.json. Die lijst maak je met hulp/materiaal-lijst.js.
// Alle pagina's gebruiken dezelfde lijst. Een les heeft dus altijd dezelfde naam en dezelfde link.
// De hulpjes maak(), icoon() en haal() komen uit js/hulp.js.

const Materiaal = (() => {
  const ONDERDELEN = { grammar: ['Grammar', 'grammatica'], reading: ['Reading', 'lezen'], listening: ['Listening', 'luisteren'], writing: ['Writing', 'schrijven'], speaking: ['Speaking', 'spreken'] };
  // Hoe noem je dit materiaal in het Nederlands?
  const SOORTEN = { grammar: 'Grammaticales', reading: 'Leesles', writing: 'Schrijfles', opdracht: 'Schrijfopdracht', listening: 'Luisterles', taaldorp: 'Gesprek uit het taaldorp', isk: 'ISK English', los: 'ISK English', vocational: 'Vocational English', eigen: 'Lesmateriaal', tool: 'Hulpmiddel' };
  const DELEN = { werkblad: 'werkblad', presentatie: 'PowerPoint', lesplan: 'lesplan', audio: 'audio', transcript: 'transcript', rolkaarten: 'rolkaarten', antwoorden: 'antwoorden', voorbeeldtekst: 'voorbeeldtekst', rubric: 'rubric' };

  let lijst = null;
  const laad = async () => (lijst ??= await haal('materiaal.json'));

  // De lespagina van dit materiaal. Een hulpmiddel of een los bestand heeft geen lespagina: dat open je meteen.
  const ZONDER_LESPAGINA = ['tool', 'los', 'eigen'];
  const pagina = (x) => (ZONDER_LESPAGINA.includes(x.soort) ? x.adres : `materiaal.html?id=${x.id}`);
  // De map en de naam van een grammaticales. Die staan in het adres: les.html?les=pre-a1/to-be. In het nummer staat a1/to-be.
  const lescode = (x) => x.adres.split('les=')[1];
  const isBestand = (adres) => /\.(pdf|pptx|docx|mp3)$/.test(adres);

  // De weergave voor het digibord. Schrijflessen, ISK English en Vocational English hebben al een eigen presentatie.
  function bord(x) {
    const [, a, b] = x.id.split('/');
    if (x.soort === 'writing') return `schrijven-presentatie.html?les=${a}-${b}`;
    if (x.soort === 'isk') return `isk-docent.html?bord=${a}&niveau=${b}`;
    if (x.soort === 'vocational') return `vocational-docent.html?les=${a}&bord=1`;
    return ZONDER_LESPAGINA.includes(x.soort) ? null : `present.html?id=${x.id}`;
  }

  // De belangrijkste knop: wat wil een docent hier het eerst doen?
  function hoofdactie(x) {
    const deel = (soort) => x.delen?.find(([s]) => s === soort)?.[2];
    if (x.soort === 'reading') return { naam: 'Preview text', adres: `${pagina(x)}#klas`, teken: 'lezen' };
    if (x.soort === 'listening') return { naam: 'Play audio', geluid: deel('audio'), teken: 'luisteren' };
    if (x.soort === 'opdracht') return { naam: 'View writing task', adres: `${pagina(x)}#klas`, teken: 'schrijven' };
    if (x.soort === 'taaldorp') return { naam: 'Print role cards', adres: deel('rolkaarten'), teken: 'print' };
    if (x.soort === 'eigen' && !/\.(pdf|mp3)$/.test(x.adres)) return { naam: 'Download', adres: x.adres, teken: 'download', bewaar: true };
    if (ZONDER_LESPAGINA.includes(x.soort)) return { naam: 'Open', adres: x.adres, teken: 'pijl' };
    return { naam: 'Open lesson', adres: pagina(x), teken: 'pijl' };
  }

  const tijd = (x) => (x.minuten?.length ? `${x.minuten.join(' of ')} minuten` : '');

  // De onderdelen op één regel, zoals "Audio 2:15 · Werkblad". Elke naam staat er maar één keer.
  const deelnamen = (x) => [...new Set((x.delen ?? []).map(([, naam]) => naam))];

  const taalVan = (x) => x.titeltaal ?? 'en';

  // Eén kaart. zoekt: de soorten onderdelen waar de docent op zoekt, bijvoorbeeld ['transcript']. Die krijgen een eigen knop.
  function kaart(x, { zoekt = [], kop = 'h3' } = {}) {
    const actie = hoofdactie(x), opBord = bord(x), label = `: ${x.titel}`;
    const bij = (tekst) => maak('span', { class: 'verborgen' }, tekst);
    const element = maak('li', { class: 'mat', 'data-id': x.id },
      maak('p', { class: 'matkop' },
        ...(x.niveaus ?? []).map((n) => maak('span', { class: 'niveau' }, n)),
        maak('span', { lang: x.onderdeel ? 'en' : 'nl' }, x.onderdeel ? x.onderdeel.map((o) => ONDERDELEN[o][0]).join(', ') : SOORTEN[x.soort]),
        ...(tijd(x) ? [maak('span', {}, tijd(x))] : [])),
      maak(kop, {}, maak('a', { href: pagina(x), lang: taalVan(x) }, x.titel)),
      ...(x.nl ? [maak('p', { class: 'matnl', lang: x.soort === 'reading' ? 'en' : 'nl' }, x.nl)] : []),
      maak('p', { class: 'matzin', ...(x.zintaal && { lang: x.zintaal }) }, x.zin),
      ...(x.voorbeeld ? [maak('p', { class: 'matvb' }, maak('span', { class: 'verborgen' }, 'Voorbeeld: '), maak('span', { lang: 'en' }, x.voorbeeld))] : []),
      ...(x.delen || x.feiten ? [maak('p', { class: 'matdelen' }, [...(x.feiten ?? []).filter((f) => !/^Audio|^les \d/.test(f)), ...deelnamen(x)].join('\u00a0· '))] : []));

    const knoppen = maak('div', { class: 'knoppen' });
    if (actie.geluid) {
      const knop = maak('button', { type: 'button', class: 'knop' }, icoon(actie.teken), maak('span', { lang: 'en' }, actie.naam), bij(label));
      knop.addEventListener('click', () => {
        let speler = element.querySelector('audio');
        if (!speler) { speler = maak('audio', { controls: '', src: actie.geluid, preload: 'metadata', 'aria-label': x.titel }); knoppen.before(speler); }
        for (const ander of document.querySelectorAll('audio')) if (ander !== speler) ander.pause();
        if (speler.paused) speler.play(); else speler.pause();
      });
      knoppen.append(knop);
    } else knoppen.append(maak('a', { class: 'knop', href: actie.adres, ...(actie.bewaar && { download: '' }) }, icoon(actie.teken), maak('span', { lang: 'en' }, actie.naam), bij(label)));

    // Bij een los bestand staan alle andere bestanden er ook als knop bij
    if (x.soort === 'eigen') for (const [, naam, adres] of x.delen.slice(1)) knoppen.append(maak('a', { class: 'knop lijn', href: adres, ...(!/\.(pdf|mp3)$/.test(adres) && { download: '' }) }, icoon('download'), naam, bij(label)));
    else for (const soort of zoekt.slice(0, 2)) {
      const deel = x.delen?.find(([s]) => s === soort);
      if (deel && deel[2] !== actie.adres && deel[2] !== actie.geluid) knoppen.append(maak('a', { class: 'knop lijn', href: deel[2], ...(/\.(pptx|docx)$/.test(deel[2]) && { download: '' }) }, icoon(isBestand(deel[2]) ? 'download' : 'werkblad'), `Open ${DELEN[soort]}`, bij(label)));
    }
    if (opBord) knoppen.append(maak('a', { class: 'knop lijn', href: opBord }, icoon('scherm'), maak('span', { lang: 'en' }, 'Present'), bij(label)));
    element.append(knoppen);
    return element;
  }

  // Onthoudt waar je was in de resultaten. Zo kom je na een les terug op dezelfde plek.
  const ONTHOUD = 'eh-resultaten';
  const bewaarPlek = (gegevens) => { try { sessionStorage.setItem(ONTHOUD, JSON.stringify(gegevens)); } catch { /* geen opslag: dan niet */ } };
  const leesPlek = () => { try { return JSON.parse(sessionStorage.getItem(ONTHOUD)); } catch { return null; } };

  return { ONDERDELEN, SOORTEN, DELEN, laad, pagina, lescode, bord, hoofdactie, kaart, tijd, taalVan, isBestand, deelnamen, bewaarPlek, leesPlek };
})();
