'use strict';

// English Hub: de pagina Grammar.
//   grammar.html                                        alle onderwerpen, in groepen zoals Tenses en Word Order
//   grammar.html?niveau=b1                              alleen de onderwerpen van dat niveau
//   grammar.html?onderwerp=present-perfect&niveau=b1    alles over één onderwerp. Wissel je van niveau, dan blijf je bij het onderwerp.
//
// De groepen en de onderwerpen staan in js/onderwerpen.js. De lessen komen uit materiaal.json.

(() => {
  const vind = (id) => document.getElementById(id);
  // Pre-A1 en A1 horen bij elkaar. Dat is ook zo op de pagina met alle lessen van A1.
  const NIVEAUS = [['a1', 'A1', ['Pre-A1', 'A1']], ['a2', 'A2', ['A2']], ['b1', 'B1', ['B1']], ['b2', 'B2', ['B2']]];
  const ankerVan = (groep) => groep.naam.toLowerCase().replace(/[^a-z]+/g, '-');
  const adresVan = ({ onderwerp, niveau }) => { const delen = [onderwerp && `onderwerp=${onderwerp}`, niveau && `niveau=${niveau}`].filter(Boolean); return `grammar.html${delen.length ? `?${delen.join('&')}` : ''}`; };
  const telt = (n) => `${n} ${n === 1 ? 'les' : 'lessen'}`;
  let lessen, index;

  const vanOnderwerp = (o) => lessen.filter((x) => x.onderwerpen.includes(o.id));
  const opNiveau = (lijst, niveau) => lijst.filter((x) => x.niveaus.some((n) => NIVEAUS.find(([id]) => id === niveau)[2].includes(n)));


  // ==================== ALLE ONDERWERPEN ====================

  function toonAlles(gekozen, zoekwoord) {
    const vorm = maak('form', { class: 'zoekvorm', role: 'search', action: 'grammar.html' }, maak('label', { class: 'verborgen', for: 'zoek' }, 'Zoek een onderwerp van grammatica'), icoon('zoek'),
      maak('input', { type: 'search', id: 'zoek', name: 'q', placeholder: 'Zoek een onderwerp, zoals past simple of lidwoorden', autocomplete: 'off', spellcheck: 'false', maxlength: '120' }), maak('button', { class: 'knop', type: 'submit' }, 'Zoek'));
    const rij = maak('nav', { class: 'niveaurij', 'aria-label': 'Kies een niveau' }, ...[['', 'Alle niveaus'], ...NIVEAUS].map(([id, naam]) => { const a = maak('a', { href: adresVan({ niveau: id }), 'data-niveau': id }, naam); a.addEventListener('click', (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); gekozen = id; toon(); }); return a; }));
    const uit = maak('div', { id: 'uitkomst' }), aantal = maak('p', { role: 'status', class: 'zacht' });
    const zoek = vorm.querySelector('input'); zoek.value = zoekwoord;

    // Eén onderwerp, met een knop voor elk niveau waar lessen voor zijn
    const maakRij = (o) => {
      const mijn = vanOnderwerp(o);
      return maak('li', { class: 'onderwerp' }, maak('a', { class: 'onaam', href: adresVan({ onderwerp: o.id, niveau: gekozen }) }, maak('b', { lang: 'en' }, o.naam), maak('span', {}, o.nl)),
        maak('ul', { class: 'oniveaus' }, ...NIVEAUS.map(([id, naam]) => { const n = opNiveau(mijn, id).length; return maak('li', {}, n ? maak('a', { href: adresVan({ onderwerp: o.id, niveau: id }), 'aria-label': `${o.naam} op ${naam}: ${telt(n)}`, ...(id === gekozen && { 'aria-current': 'true' }) }, naam) : maak('span', { 'aria-hidden': 'true' }, '–')); })));
    };

    function toon() {
      const tekst = zoek.value.trim();
      for (const a of rij.children) if (a.dataset.niveau === gekozen) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      const { vraag, gevonden } = Zoeken.zoek(index, tekst), past = gekozen ? opNiveau(gevonden, gekozen) : gevonden;
      history.replaceState(history.state, '', `grammar.html${gekozen || tekst ? '?' : ''}${[gekozen && `niveau=${gekozen}`, tekst && `q=${encodeURIComponent(tekst)}`].filter(Boolean).join('&')}${tekst ? '' : location.hash}`);
      const onderwerpen = GRAMMATICA.filter((o) => (tekst ? Zoeken.zoekOnderwerpen(GRAMMATICA, vraag).includes(o) : true) && (!gekozen || opNiveau(vanOnderwerp(o), gekozen).length));
      const groepen = GRAMMATICAGROEPEN.map((g) => [g, onderwerpen.filter((o) => o.groep === g.naam)]).filter(([, rijen]) => rijen.length);
      aantal.textContent = tekst ? `${onderwerpen.length ? `${onderwerpen.length} ${onderwerpen.length === 1 ? 'onderwerp' : 'onderwerpen'} en ` : ''}${telt(past.length)} gevonden` : `${onderwerpen.length} onderwerpen, ${telt(past.length)}`;
      uit.replaceChildren(
        ...(groepen.length ? [maak('div', { class: 'ogroepen' }, ...groepen.map(([g, rijen]) => maak('section', { class: 'kaart ogroep', id: ankerVan(g) }, maak('h2', {}, maak('span', { lang: 'en' }, g.naam), maak('span', { class: 'zacht' }, g.nl)), maak('ul', {}, ...rijen.map(maakRij)))))] : []),
        ...(tekst && past.length ? [maak('h2', { class: 'tussenkop' }, 'Lessen'), maak('ul', { class: 'matten' }, ...past.slice(0, 24).map((x) => Materiaal.kaart(x)))] : []),
        ...(tekst && past.length > 24 ? [maak('p', {}, maak('a', { class: 'link', href: `resources.html?q=${encodeURIComponent(tekst)}&onderdeel=grammar${gekozen ? `&niveau=${gekozen}` : ''}` }, `Bekijk alle ${past.length} lessen`, icoon('pijl')))] : []),
        ...(!past.length ? [maak('div', { class: 'niets' }, maak('h2', {}, 'Niets gevonden'), maak('p', {}, gevonden.length ? `Op dit niveau is er geen les over “${tekst}”. Op een ander niveau wel.` : `Er is geen grammaticales over “${tekst}”. Probeer een ander woord, in het Nederlands of het Engels.`),
          ...(gevonden.length ? [(() => { const k = maak('button', { type: 'button', class: 'knop lijn' }, `Zoek op alle niveaus: ${telt(gevonden.length)}`); k.addEventListener('click', () => { gekozen = ''; toon(); }); return maak('div', { class: 'knoppen' }, k); })()] : [maak('a', { class: 'link', href: `resources.html?q=${encodeURIComponent(tekst)}` }, 'Zoek dit in al het lesmateriaal', icoon('pijl'))]))] : []));
    }

    vind('vlak').replaceChildren(vorm, rij, aantal, uit,
      maak('p', { class: 'tip' }, 'Liever alle lessen op volgorde, van makkelijk naar moeilijk? ', ...NIVEAUS.flatMap(([id, naam], i) => [...(i ? [' · '] : []), maak('a', { href: `${id}.html` }, `Lijst van ${naam}`)])));
    let wacht;
    zoek.addEventListener('input', () => { clearTimeout(wacht); wacht = setTimeout(toon, 120); });
    vorm.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(wacht); toon(); });
    toon();
    vind(location.hash.slice(1))?.scrollIntoView();
  }


  // ==================== ÉÉN ONDERWERP ====================

  function toonOnderwerp(o, wens) {
    const mijn = vanOnderwerp(o), heeft = NIVEAUS.filter(([id]) => opNiveau(mijn, id).length);
    const niveau = heeft.some(([id]) => id === wens) ? wens : '', naamVan = (id) => NIVEAUS.find(([n]) => n === id)[1];
    const lijst = niveau ? opNiveau(mijn, niveau) : mijn;
    document.title = `${o.naam}${niveau ? ` ${naamVan(niveau)}` : ''} - Grammar - English Hub`; vindbaar(`grammar.html?onderwerp=${o.id}`, `${o.naam}: ${o.nl}. Lessen met uitleg, oefeningen, PowerPoint, werkbladen en antwoorden voor docenten Engels.`);

    // Wisselen van niveau. Het onderwerp blijft gelijk. Een niveau zonder lessen zie je wel, maar je kunt het niet kiezen.
    const tabs = maak('nav', { class: 'niveaurij', 'aria-label': `${o.naam}: kies een niveau` },
      maak('a', { href: adresVan({ onderwerp: o.id }), ...(!niveau && { 'aria-current': 'page' }) }, `Alle niveaus (${mijn.length})`),
      ...NIVEAUS.map(([id, naam]) => { const n = opNiveau(mijn, id).length; return n ? maak('a', { href: adresVan({ onderwerp: o.id, niveau: id }), ...(id === niveau && { 'aria-current': 'page' }) }, `${naam} (${n})`) : maak('span', { class: 'geen' }, naam, maak('span', { class: 'verborgen' }, ': geen lessen over dit onderwerp')); }));

    vind('kopje').replaceChildren(
      maak('a', { class: 'link terug', href: adresVan({ niveau }) }, icoon('pijl'), 'Alle onderwerpen'),
      maak('h1', { lang: 'en' }, o.naam), maak('p', {}, `${o.nl}. Bij elke les horen uitleg, oefeningen, een PowerPoint, werkbladen en antwoorden.`));
    const groep = GRAMMATICA.filter((x) => x.groep === o.groep && x !== o && (!niveau || opNiveau(vanOnderwerp(x), niveau).length));
    vind('vlak').replaceChildren(tabs,
      ...(wens && !niveau && NIVEAUS.some(([id]) => id === wens) ? [maak('p', { class: 'tip', role: 'status' }, `Op ${naamVan(wens)} zijn er geen lessen over dit onderwerp. Hieronder zie je de lessen op de andere niveaus.`)] : []),
      maak('p', { class: 'zacht' }, niveau ? `${telt(lijst.length)} op ${naamVan(niveau)}, van makkelijk naar moeilijk` : `${telt(lijst.length)}, van makkelijk naar moeilijk`),
      maak('ul', { class: 'matten' }, ...lijst.map((x) => Materiaal.kaart(x, { kop: 'h2' }))),
      ...(groep.length ? [maak('section', { class: 'verwant' }, maak('h2', { class: 'tussenkop' }, 'Meer uit deze groep: ', maak('span', { lang: 'en' }, o.groep)), maak('ul', { class: 'chips' }, ...groep.map((x) => maak('li', {}, maak('a', { class: 'chip', href: adresVan({ onderwerp: x.id, niveau }), lang: 'en' }, x.naam)))))] : []));
  }


  // ==================== START ====================

  async function start() {
    lessen = (await Materiaal.laad()).filter((x) => x.soort === 'grammar'); index = Zoeken.maakIndex(lessen, GRAMMATICA);
    const adres = new URLSearchParams(location.search), o = GRAMMATICA.find((x) => x.id === adres.get('onderwerp'));
    vind('laden').hidden = true;
    if (o) toonOnderwerp(o, adres.get('niveau') ?? ''); else toonAlles(NIVEAUS.some(([id]) => id === adres.get('niveau')) ? adres.get('niveau') : '', (adres.get('q') ?? '').slice(0, 120));
    const plek = Materiaal.leesPlek(), soort = performance.getEntriesByType('navigation')[0]?.type, hier = () => `${location.pathname}${location.search}`;
    if (plek?.adres === hier() && (plek.terug || soort === 'back_forward' || soort === 'reload')) scrollTo({ top: plek.hoogte, behavior: 'instant' });
    const bewaar = () => Materiaal.bewaarPlek({ adres: hier(), naam: o ? o.naam : 'Grammar', hoogte: scrollY, aantal: 0 });
    addEventListener('pagehide', bewaar); vind('vlak').addEventListener('click', bewaar);
    addEventListener('hashchange', () => vind(location.hash.slice(1))?.scrollIntoView());
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  start().catch((fout) => { console.error(fout); vind('laden').hidden = false; vind('laden').replaceChildren(maak('p', {}, fout.dicht ?? 'Het laden lukt nu niet. Kijk of je internet hebt en laad de pagina opnieuw.')); });
})();
