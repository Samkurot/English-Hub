'use strict';

// English Hub: het lesmateriaal, en de kaart waarmee je het op elke pagina ziet.
//
// Al het materiaal staat in één lijst: materiaal.json. Die lijst maak je met hulp/materiaal-lijst.js.
// Alle pagina's gebruiken dezelfde lijst. Een les heeft dus altijd dezelfde naam en dezelfde link.
// De hulpjes maak(), icoon() en haal() komen uit js/hulp.js. Favorieten en Mijn les staan in js/mijnles.js.

const Materiaal = (() => {
  const ONDERDELEN = { grammar: ['Grammar', 'grammatica'], reading: ['Reading', 'lezen'], listening: ['Listening', 'luisteren'], writing: ['Writing', 'schrijven'], speaking: ['Speaking', 'spreken'], vocabulary: ['Vocabulary', 'woorden'] };
  // Deze soorten staan elk in een eigen bestand in de map activiteiten. js/blad.js maakt er een les van.
  const ACTIVITEITEN = ['starter', 'les', 'inval', 'spel', 'project', 'land', 'film', 'examen', 'woorden', 'literatuur', 'worlddesk'];
  // Hoe noem je dit materiaal in het Nederlands?
  const SOORTEN = { grammar: 'Grammaticales', reading: 'Leesles', writing: 'Schrijfles', opdracht: 'Schrijfopdracht', listening: 'Luisterles', taaldorp: 'Gesprek uit het taaldorp', isk: 'ISK English', los: 'ISK English', vocational: 'Vocational English', eigen: 'Lesmateriaal', tool: 'Hulpmiddel',
    starter: 'Starter of afsluiter', les: 'Complete les', inval: 'Invalles', spel: 'Spel', project: 'Project', land: 'Land', film: 'Film en serie', examen: 'Examentraining', woorden: 'Woordenlijst', literatuur: 'Literatuur', worlddesk: 'World Desk', nieuws: 'Ten Past News' };
  const DELEN = { werkblad: 'werkblad', presentatie: 'PowerPoint', lesplan: 'lesplan', audio: 'audio', transcript: 'transcript', rolkaarten: 'rolkaarten', antwoorden: 'antwoorden', voorbeeldtekst: 'voorbeeldtekst', rubric: 'rubric' };

  let lijst = null;
  // De nieuwslessen komen er elke week bij. Die staan in nieuws/overzicht.json, zodat we materiaal.json niet hoeven te veranderen.
  const alsNieuws = (e) => ({ id: `nieuws/${e.id}`, soort: 'nieuws', titel: e.titel, zin: `${e.kernvraag} Nieuwsles van week ${e.week} van ${e.jaar}, op vier niveaus.`, onderdeel: ['reading', 'speaking'], niveaus: ['A1', 'A2', 'B1', 'B2'], minuten: [10], printer: 'nee', apparaat: 'nee', themas: [], zoek: `ten past news weekly news daily news nieuws actualiteit ${e.thema}`, adres: `ten-past-news.html?editie=${e.id}` });
  // Zolang er nog geen echte editie is, vind je de voorbeeldles. Er staat duidelijk bij dat het nieuws verzonnen is.
  const VOORBEELDNIEUWS = { id: 'nieuws/voorbeeld', soort: 'nieuws', titel: 'Ten Past News', zin: 'Voorbeeldles met verzonnen nieuws: twee koppen, een kort bericht en één eigen reactie. Op vier niveaus.', onderdeel: ['reading', 'speaking'], niveaus: ['A1', 'A2', 'B1', 'B2'], minuten: [10], printer: 'nee', apparaat: 'nee', themas: [], zoek: 'ten past news weekly news daily news weeknieuws nieuws nieuwsles actualiteit headline', adres: 'ten-past-news.html?editie=voorbeeld' };
  const laad = async () => (lijst ??= await Promise.all([haal('materiaal.json'), haal('nieuws/overzicht.json').catch(() => ({ edities: [] }))]).then(([alles, nieuws]) => [...alles, ...(nieuws.edities.length ? nieuws.edities.map(alsNieuws) : [VOORBEELDNIEUWS])]));

  // De verzamelpagina van een soort. Daar brengt de knop 'terug' je naartoe.
  const COLLECTIE = { starter: ['starters.html', 'Alle starters en afsluiters'], inval: ['inval.html', 'Alle invallessen'], spel: ['spellen.html', 'Alle spellen'], project: ['projecten.html', 'Alle projecten'], land: ['landen.html', 'Alle landen'], film: ['film.html', 'Alle film- en serielessen'], examen: ['examens.html', 'Alle examentraining'], woorden: ['vocabulary.html', 'Alle woordenlijsten'], literatuur: ['literatuur.html', 'Alles bij literatuur'], worlddesk: ['world-desk.html', 'World Desk'] };

  // De lespagina van dit materiaal. Een hulpmiddel, een los bestand of een nieuwsles heeft een eigen pagina.
  const ZONDER_LESPAGINA = ['tool', 'los', 'eigen', 'nieuws'];
  const pagina = (x) => (ZONDER_LESPAGINA.includes(x.soort) ? x.adres : `materiaal.html?id=${x.id}`);
  // Zet de keuzes van de docent achter een adres, zoals de lestijd. Lege keuzes laten we weg.
  const metKeuze = (adres, keuze) => { const rij = Object.entries(keuze).filter(([, w]) => w).map(([k, w]) => `${k}=${encodeURIComponent(w)}`); return rij.length ? `${adres}${adres.includes('?') ? '&' : '?'}${rij.join('&')}` : adres; };
  // De map en de naam van een grammaticales. Die staan in het adres: les.html?les=pre-a1/to-be. In het nummer staat a1/to-be.
  const lescode = (x) => x.adres.split('les=')[1];
  const isBestand = (adres) => /\.(pdf|pptx|docx|mp3)$/.test(adres);

  // De weergave voor het digibord. Schrijflessen, ISK English, Vocational English en Ten Past News hebben een eigen bord.
  function bord(x) {
    const [, a, b] = x.id.split('/');
    if (x.soort === 'writing') return `schrijven-presentatie.html?les=${a}-${b}`;
    if (x.soort === 'isk') return `isk-docent.html?bord=${a}&niveau=${b}`;
    if (x.soort === 'vocational') return `vocational-docent.html?les=${a}&bord=1`;
    if (x.soort === 'nieuws') return `${x.adres}&bord=1`;
    if (x.soort === 'spel') return `spel.html?spel=${b ?? a}`;
    return ZONDER_LESPAGINA.includes(x.soort) ? null : `present.html?id=${x.id}`;
  }

  // De belangrijkste knop: wat wil een docent hier het eerst doen?
  function hoofdactie(x) {
    if (x.soort === 'eigen' && !/\.(pdf|mp3)$/.test(x.adres)) return { naam: 'Download', adres: x.adres, teken: 'download', bewaar: true };
    if (ZONDER_LESPAGINA.includes(x.soort)) return { naam: x.soort === 'nieuws' ? 'Bekijk de nieuwsles' : 'Open', adres: x.adres, teken: 'pijl' };
    if (x.soort === 'spel') return { naam: 'Speel het spel', adres: bord(x), teken: 'pijl' };
    const naam = { reading: 'Bekijk de tekst', opdracht: 'Bekijk de opdracht', taaldorp: 'Bekijk het gesprek', woorden: 'Bekijk de woorden', project: 'Bekijk het project', land: 'Bekijk het land' }[x.soort] ?? 'Bekijk de les';
    return { naam, adres: pagina(x), teken: 'pijl' };
  }
  const geluidVan = (x) => (x.soort === 'listening' ? x.delen?.find(([s]) => s === 'audio')?.[2] : null);

  // "15 minuten", "10, 20 of 45 minuten" of "4 lessen van 45 minuten"
  const opsom = (rij) => (rij.length > 1 ? `${rij.slice(0, -1).join(', ')} of ${rij.at(-1)}` : `${rij[0]}`);
  const tijd = (x) => (x.lesuren > 1 ? `${x.lesuren} lessen van 45 minuten` : x.minuten?.length ? `${opsom([...x.minuten].sort((a, b) => a - b))} minuten` : '');
  // Voor de lesplanner: hoe lang rekenen we? Staat er geen lestijd bij, dan is het een schatting.
  const planminuten = (x) => (x.lesuren > 1 ? 45 : x.minuten?.[0] ?? { grammar: 20, reading: 25, listening: 15, taaldorp: 10, los: 10 }[x.soort] ?? 15);

  const VMBO = ['vmbo-bb', 'vmbo-kb', 'vmbo-gl/tl'];   // staan ze er alle drie, dan is "vmbo" genoeg
  const doelgroep = (x) => [...new Set((VMBO.every((v) => x.doelgroepen?.includes(v)) ? ['vmbo', ...x.doelgroepen.filter((d) => !d.startsWith('vmbo'))] : x.doelgroepen ?? []).filter((d, i, rij) => !(d === 'vmbo' && rij.some((y) => y.startsWith('vmbo-')))).map((d) => (d === 'isk' ? 'ISK' : d)))].join(', ');
  // Klas 1, 2, 3 en 4 wordt "klas 1 tot en met 4"
  const klassen = ({ leerjaren: k }) => (!k?.length ? '' : k.length > 2 && k.at(-1) - k[0] === k.length - 1 ? `klas ${k[0]} tot en met ${k.at(-1)}` : `klas ${opsom(k)}`);

  // De onderdelen op één regel, zoals "Audio 2:15 · Werkblad". Elke naam staat er maar één keer.
  const deelnamen = (x) => [...new Set((x.delen ?? []).map(([, naam]) => naam))];

  const taalVan = (x) => x.titeltaal ?? 'en';
  const soortnaam = (x) => (x.onderdeel?.length ? x.onderdeel.map((o) => ONDERDELEN[o][0]).join(', ') : SOORTEN[x.soort]);
  const bij = (tekst) => maak('span', { class: 'verborgen' }, tekst);

  // ---------- Bewaren en toevoegen ----------
  // Beide knoppen werken in deze browser. Er gaat niets naar ons toe.

  function favorietknop(x) {
    const knop = maak('button', { type: 'button', class: 'favoriet' }), toon = () => { const aan = MijnLes.isFavoriet(x.id); knop.setAttribute('aria-pressed', `${aan}`); knop.replaceChildren(icoon(aan ? 'ster-vol' : 'ster'), bij(`${aan ? 'Favoriet' : 'Maak favoriet'}: ${x.titel}`)); };
    knop.addEventListener('click', () => { MijnLes.wisselFavoriet(x.id); toon(); }); toon(); return knop;
  }
  function toevoegknop(x, { keuze = () => ({}), stijl = 'knop lijn', naam = 'Toevoegen' } = {}) {
    const knop = maak('button', { type: 'button', class: `${stijl} toevoegen` }), staat = () => MijnLes.huidig().delen.find((d) => d.id === x.id);
    const toon = () => { const erin = Boolean(staat()); knop.setAttribute('aria-pressed', `${erin}`); knop.replaceChildren(icoon(erin ? 'vink' : 'plus'), maak('span', {}, erin ? 'In mijn les' : naam), bij(`: ${x.titel}${erin ? '. Klik om dit weg te halen.' : ''}`)); };
    knop.addEventListener('click', () => {
      const erin = staat(); if (erin) MijnLes.wijzig((l) => { l.delen = l.delen.filter((d) => d.k !== erin.k); }); else { const { tijd: route, hulp, les } = keuze(); MijnLes.voegToe({ id: x.id, min: route ?? planminuten(x), wissel: 1, groep: '', noot: '', ...(route && { route }), ...(hulp && { hulp }), ...(Number(les) && { les: Number(les) }) }); }
      toon();
    });
    addEventListener('mijnles', toon); toon(); return knop;
  }

  // ---------- Eén kaart ----------
  // zoekt: de soorten onderdelen waar de docent op zoekt, bijvoorbeeld ['transcript']. Die krijgen een eigen knop.
  function kaart(x, { zoekt = [], kop = 'h3', reden = '' } = {}) {
    const actie = hoofdactie(x), geluid = geluidVan(x), label = `: ${x.titel}`, voor = [doelgroep(x), klassen(x)].filter(Boolean).join(', '), hulpmiddel = x.soort === 'tool';
    const element = maak('li', { class: 'mat', 'data-id': x.id });
    const feiten = [...(x.feiten ?? []).filter((f) => !/^Audio|^les \d/.test(f)), ...deelnamen(x)];
    element.append(
      maak('div', { class: 'mattekst' },
        maak('p', { class: 'matkop' }, ...(x.niveaus ?? []).map((n) => maak('span', { class: 'niveau' }, n)), ...[[soortnaam(x), x.onderdeel?.length ? 'en' : 'nl'], [voor], [tijd(x)], [x.onderdeel?.length && ACTIVITEITEN.includes(x.soort) ? SOORTEN[x.soort] : '']].filter(([t]) => t).map(([t, taal]) => maak('span', taal === 'en' ? { lang: 'en' } : {}, t))),
        maak(kop, {}, maak('a', { href: pagina(x), lang: taalVan(x) }, x.titel)),
        ...(x.nl && x.nl !== x.titel ? [maak('p', { class: 'matnl', lang: x.soort === 'reading' ? 'en' : 'nl' }, x.nl)] : []),
        maak('p', { class: 'matzin', ...(x.zintaal && { lang: x.zintaal }) }, x.zin),
        ...(x.voorbeeld ? [maak('p', { class: 'matvb' }, bij('Voorbeeld: '), maak('span', { lang: 'en' }, x.voorbeeld))] : []),
        ...(feiten.length && !hulpmiddel ? [maak('p', { class: 'matdelen' }, feiten.join('\u00a0· '), ' · ', maak('b', { class: 'vrij' }, 'Gratis'))] : []),
        ...(reden ? [maak('p', { class: 'reden' }, reden)] : [])));

    const knoppen = maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: actie.adres, ...(actie.bewaar && { download: '' }) }, maak('span', {}, actie.naam), bij(label), icoon(actie.teken)));
    if (geluid) {
      const knop = maak('button', { type: 'button', class: 'knop lijn' }, icoon('luisteren'), maak('span', {}, 'Beluister'), bij(label));
      knop.addEventListener('click', () => {
        let speler = element.querySelector('audio');
        if (!speler) { speler = maak('audio', { controls: '', src: geluid, preload: 'metadata', 'aria-label': x.titel }); element.append(speler); }
        for (const ander of document.querySelectorAll('audio')) if (ander !== speler) ander.pause();
        if (speler.paused) speler.play(); else speler.pause();
      });
      knoppen.append(knop);
    }
    // Bij een los bestand staan alle andere bestanden er ook als knop bij
    if (x.soort === 'eigen') for (const [, naam, adres] of x.delen.slice(1)) knoppen.append(maak('a', { class: 'knop lijn', href: adres, ...(!/\.(pdf|mp3)$/.test(adres) && { download: '' }) }, icoon('download'), naam, bij(label)));
    else for (const soort of zoekt.slice(0, 2)) {
      const deel = x.delen?.find(([s]) => s === soort);
      if (deel && deel[2] !== actie.adres && deel[2] !== geluid) knoppen.append(maak('a', { class: 'knop lijn', href: deel[2], ...(/\.(pptx|docx)$/.test(deel[2]) && { download: '' }) }, icoon(isBestand(deel[2]) ? 'download' : 'werkblad'), `Open ${DELEN[soort]}`, bij(label)));
    }
    if (!hulpmiddel) knoppen.append(toevoegknop(x), favorietknop(x));
    element.append(knoppen);
    return element;
  }

  // Onthoudt waar je was in de resultaten. Zo kom je na een les terug op dezelfde plek.
  const ONTHOUD = 'eh-resultaten';
  const bewaarPlek = (gegevens) => { try { sessionStorage.setItem(ONTHOUD, JSON.stringify(gegevens)); } catch { /* geen opslag: dan niet */ } };
  const leesPlek = () => { try { return JSON.parse(sessionStorage.getItem(ONTHOUD)); } catch { return null; } };

  // Mijn les op het digibord. k is de code van het onderdeel dat nu op het bord staat. Je krijgt terug:
  //   adres   het volgende onderdeel dat vanzelf doorloopt (of null)
  //   tussen  wat daarvoor nog komt: je eigen onderdelen, en lessen met een eigen presentatie. Die krijgen elk een eigen scherm.
  //   vooraf  hetzelfde, maar dan aan het begin van de les. Alleen gevuld bij het eerste onderdeel op het bord.
  const inKeten = (x) => /^(present|spel)\.html/.test((x && bord(x)) ?? '');
  async function hierna(k) {
    const delen = MijnLes.huidig().delen, plek = delen.findIndex((d) => d.k === k); if (plek < 0) return null; const alles = await laad(), van = (d) => d.id && alles.find((z) => z.id === d.id), uit = { adres: null, tussen: [], vooraf: [] };
    const los = (d) => { const x = van(d); return x ? [{ naam: x.titel, taal: taalVan(x), min: d.min, adres: bord(x) || pagina(x) }] : d.id || !d.eigen ? [] : [{ naam: d.eigen, min: d.min }]; };
    for (const d of delen.slice(plek + 1)) { const x = van(d); if (inKeten(x)) { uit.adres = metKeuze(bord(x), { tijd: d.route, hulp: d.hulp, les: d.les, mijnles: d.k }); break; } uit.tussen.push(...los(d)); }
    if (!delen.slice(0, plek).some((d) => inKeten(van(d)))) uit.vooraf = delen.slice(0, plek).flatMap(los);
    return uit;
  }

  return { hierna, inKeten, ONDERDELEN, SOORTEN, COLLECTIE, DELEN, ACTIVITEITEN, laad, pagina, metKeuze, lescode, bord, hoofdactie, kaart, tijd, planminuten, doelgroep, klassen, taalVan, soortnaam, isBestand, deelnamen, favorietknop, toevoegknop, bewaarPlek, leesPlek };
})();
