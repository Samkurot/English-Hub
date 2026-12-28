'use strict';

// English Hub: een overzicht van lesmateriaal, met zoeken en filters.
// Deze pagina's gebruiken dit bestand: resources.html, reading.html, listening.html, writing.html en speaking.html.
//
// Wat je kiest, staat in het adres. Een voorbeeld: resources.html?niveau=a2&materiaal=audio,werkblad
// Je kunt dat adres dus bewaren of naar een collega sturen. Ga je naar een les en weer terug? Dan sta je op dezelfde plek.
// De regels van het zoeken staan in js/zoeken.js. De kaarten komen uit js/materiaal.js.

(() => {
  const vind = (id) => document.getElementById(id), vast = document.body.dataset.onderdeel ?? '';   // bijvoorbeeld "reading", of leeg bij alle materiaal
  const PER_KEER = 24, VOLGORDE = ['reading', 'listening', 'writing', 'opdracht', 'taaldorp', 'grammar', 'eigen', 'isk', 'los', 'vocational', 'tool'], NIVEAUS = ['Pre-A1', 'A1', 'A2', 'B1', 'B2'];
  const GROEPEN = Zoeken.FILTERS.filter((f) => f.id !== 'onderdeel' || !vast);
  let alles, index, filters, vraag, aantal = PER_KEER;


  // ==================== HET ADRES ====================

  function leesAdres() {
    const adres = new URLSearchParams(location.search);
    vraag = (adres.get('q') ?? '').slice(0, 120);
    filters = Object.fromEntries(GROEPEN.map((f) => [f.id, (adres.get(f.id) ?? '').split(',').filter((w) => f.keuzes.some(([waarde]) => waarde === w))]));
  }
  const adresVan = () => {
    const delen = [...(vraag.trim() ? [`q=${encodeURIComponent(vraag.trim()).replace(/%20/g, '+')}`] : []), ...GROEPEN.filter((f) => filters[f.id].length).map((f) => `${f.id}=${filters[f.id].join(',')}`)];
    return `${location.pathname}${delen.length ? `?${delen.join('&')}` : ''}`;
  };


  // ==================== ZOEKEN ====================

  // Zoekt met de filters. Zonder zoekwoord staat het nieuwste bovenaan, of bij een vaardigheid het laagste niveau.
  function zoekNu(tekst = vraag, keuze = filters) {
    const { vraag: gelezen, gevonden } = Zoeken.zoek(index, tekst);
    return { gelezen, gevonden, lijst: gevonden.filter((x) => Zoeken.past(x, keuze)) };
  }
  const laagste = (x) => Math.min(...(x.niveaus?.length ? x.niveaus.map((n) => NIVEAUS.indexOf(n)) : [9]));
  const beginvolgorde = (a, b) => (vast ? VOLGORDE.indexOf(a.soort) - VOLGORDE.indexOf(b.soort) || laagste(a) - laagste(b) : (b.sinds ?? '').localeCompare(a.sinds ?? '') || VOLGORDE.indexOf(a.soort) - VOLGORDE.indexOf(b.soort) || laagste(a) - laagste(b));
  // Van elke dag om en om een andere soort. Anders zie je bovenaan alleen maar gesprekken uit het taaldorp.
  function omEnOm(lijst) {
    const beurt = new Map(), plek = new Map(lijst.map((x) => { const sleutel = `${x.sinds} ${x.soort}`, n = beurt.get(sleutel) ?? 0; beurt.set(sleutel, n + 1); return [x, n]; }));
    return lijst.sort((a, b) => (b.sinds ?? '').localeCompare(a.sinds ?? '') || plek.get(a) - plek.get(b) || VOLGORDE.indexOf(a.soort) - VOLGORDE.indexOf(b.soort));
  }
  const telt = (n) => `${n} ${n === 1 ? 'resultaat' : 'resultaten'}`;


  // ==================== HET PANEEL MET FILTERS ====================

  function maakFilters() {
    vind('filters').replaceChildren(...GROEPEN.map((f) => {
      const keuzes = f.keuzes.filter(([w]) => alles.some((x) => f.heeft(x, w)));   // alleen keuzes waar materiaal voor is
      if (keuzes.length < 2) return '';
      return maak('fieldset', { class: 'filtergroep' }, maak('legend', {}, f.naam), maak('p', { class: 'filteruitleg', hidden: '' }, f.samen === 'alle' ? 'Alles wat je aanvinkt, zit erbij.' : 'Eén van je keuzes is genoeg.'),
        ...keuzes.map(([waarde, naam]) => {
          const vakje = maak('input', { type: 'checkbox', name: f.id, value: waarde, autocomplete: 'off' });
          return maak('label', { class: 'filterkeuze' }, vakje, maak('span', f.engels ? { lang: 'en' } : {}, naam), maak('span', { class: 'filteraantal' }));
        }));
    }));
  }

  // Zet achter elke keuze hoeveel materiaal er dan overblijft
  function telFilters(gevonden) {
    for (const vakje of vind('filters').querySelectorAll('input')) {
      const f = Zoeken.filter(vakje.name), aan = filters[f.id].includes(vakje.value);
      const proef = f.samen === 'alle' ? { ...filters, [f.id]: [...new Set([...filters[f.id], vakje.value])] } : { ...filters, [f.id]: [vakje.value] };
      const hoeveel = gevonden.filter((x) => Zoeken.past(x, proef)).length;
      vakje.checked = aan; vakje.disabled = !hoeveel && !aan;
      vakje.parentElement.classList.toggle('uit', vakje.disabled);
      vakje.parentElement.querySelector('.filteraantal').textContent = hoeveel;
    }
    // Twee of meer keuzes in één groep? Dan leggen we uit hoe ze samen werken.
    for (const groep of vind('filters').children) groep.querySelector('.filteruitleg').hidden = groep.querySelectorAll('input:checked').length < 2;
    const gekozen = GROEPEN.reduce((som, f) => som + filters[f.id].length, 0);
    vind('filterknop-tekst').textContent = gekozen ? `Filters (${gekozen})` : 'Filters';
  }


  // ==================== DE RESULTATEN ====================

  const maakKruisje = (tekst, uitleg, doe) => { const knop = maak('button', { type: 'button', class: 'chip' }, tekst, icoon('sluit'), maak('span', { class: 'verborgen' }, uitleg)); knop.addEventListener('click', doe); return knop; };
  const zonder = (id, waarde) => ({ ...filters, [id]: filters[id].filter((w) => w !== waarde) });

  function toonKeuzes() {
    const chips = [
      ...(vraag.trim() ? [maakKruisje(`“${vraag.trim()}”`, ': haal dit zoekwoord weg', () => zet({ vraag: '' }))] : []),
      ...GROEPEN.flatMap((f) => filters[f.id].map((w) => maakKruisje(Zoeken.keuzenaam(f.id, w), ': haal dit filter weg', () => zet({ filters: zonder(f.id, w) })))),
    ];
    if (chips.length) { const wis = maak('button', { type: 'button', class: 'link' }, 'Wis alle filters'); wis.addEventListener('click', () => zet({ vraag: '', filters: Object.fromEntries(GROEPEN.map((f) => [f.id, []])) })); chips.push(wis); }
    vind('keuzes').replaceChildren(...chips); vind('keuzes').hidden = !chips.length;
  }

  // Niets gevonden? Dan laten we zien welk filter of welk woord je het best weg kunt halen.
  function toonNiets(gelezen) {
    const uitwegen = [];
    const probeer = (naam, tekst, keuze) => { const hoeveel = zoekNu(tekst, keuze).lijst.length; if (hoeveel) uitwegen.push({ naam, hoeveel, tekst, keuze }); };
    const vreemd = Zoeken.onbekend(index, gelezen), woorden = vraag.trim().split(/\s+/);
    if (woorden.length > 1) for (const woord of woorden) probeer(`Zoek zonder “${woord}”`, woorden.filter((w) => w !== woord).join(' '), filters);
    for (const f of GROEPEN) for (const w of filters[f.id]) probeer(`Haal “${Zoeken.keuzenaam(f.id, w)}” weg`, vraag, zonder(f.id, w));
    if (vraag.trim() && !uitwegen.length) probeer('Zoek zonder je zoekwoord', '', filters);
    const knoppen = uitwegen.sort((a, b) => b.hoeveel - a.hoeveel).slice(0, 4).map((u) => { const knop = maak('button', { type: 'button', class: 'knop lijn' }, `${u.naam}: ${telt(u.hoeveel)}`); knop.addEventListener('click', () => zet({ vraag: u.tekst, filters: u.keuze })); return knop; });
    const waarom = vreemd.length ? `Het woord “${vreemd[0]}” komt in geen enkele les voor. Probeer een ander woord, of kijk of het goed gespeld is.`
      : gelezen.herkend.some((h) => !alles.some((x) => Zoeken.filter(h.groep).heeft(x, h.waarde))) ? `Er is nog geen materiaal met het label “${Zoeken.keuzenaam(...(({ groep, waarde }) => [groep, waarde])(gelezen.herkend.find((h) => !alles.some((x) => Zoeken.filter(h.groep).heeft(x, h.waarde)))))}”.`
        : 'Er is geen materiaal waar al je keuzes bij passen.';
    vind('niets').replaceChildren(maak('h2', {}, 'Niets gevonden'), maak('p', {}, waarom), ...(knoppen.length ? [maak('div', { class: 'knoppen' }, ...knoppen)] : []),
      ...(vast && vraag.trim() ? [maak('p', {}, maak('a', { class: 'link', href: `resources.html?q=${encodeURIComponent(vraag.trim())}` }, 'Zoek dit in al het lesmateriaal', icoon('pijl')))] : []));
  }

  // Bovenaan: een snelle link naar een hulpmiddel of een onderwerp van grammatica
  function toonSnel(gelezen, lijst) {
    const snel = [];
    const tool = gelezen.tekst && lijst[0]?.soort === 'tool' && lijst[0];
    if (tool) snel.push(maak('a', { class: 'snel', href: tool.adres }, icoon('toets'), maak('span', {}, maak('b', { lang: 'en' }, tool.titel), maak('span', {}, tool.zin)), icoon('pijl')));
    if (!vast || vast === 'grammar') for (const o of Zoeken.zoekOnderwerpen(GRAMMATICA, gelezen)) {
      const niveau = gelezen.herkend.find((h) => h.groep === 'niveau')?.waarde ?? filters.niveau[0];
      snel.push(maak('a', { class: 'snel', href: `grammar.html?onderwerp=${o.id}${niveau ? `&niveau=${niveau.replace('pre-a1', 'a1')}` : ''}` }, icoon('grammatica'), maak('span', {}, maak('b', { lang: 'en' }, o.naam), maak('span', {}, `Alle grammaticalessen over dit onderwerp, op elk niveau`)), icoon('pijl')));
    }
    vind('snel').replaceChildren(...snel); vind('snel').hidden = !snel.length;
    return tool ? lijst.slice(1) : lijst;
  }

  function toon({ metAdres = true } = {}) {
    const { gelezen, gevonden, lijst } = zoekNu();
    if (!gelezen.tekst) { lijst.sort(beginvolgorde); if (!vast) lijst.splice(0, lijst.length, ...omEnOm(lijst)); }
    toonKeuzes(); telFilters(gevonden);
    const kaarten = toonSnel(gelezen, lijst), zoekt = [...new Set([...gelezen.herkend.filter((h) => h.groep === 'materiaal').map((h) => h.waarde), ...filters.materiaal])];
    vind('aantal').textContent = lijst.length ? telt(lijst.length) : 'Geen resultaten';
    vind('toon-knop').textContent = lijst.length ? `Toon ${telt(lijst.length)}` : 'Geen resultaten';
    vind('volgorde').textContent = lijst.length < 2 ? '' : gelezen.tekst ? 'Wat het best past, staat bovenaan' : vast ? 'Op volgorde van niveau' : 'Nieuwste eerst';
    vind('resultaten').replaceChildren(...kaarten.slice(0, aantal).map((x) => Materiaal.kaart(x, { zoekt, kop: 'h2' })));
    vind('meer').hidden = kaarten.length <= aantal;
    vind('meer-aantal').textContent = `Je ziet er ${Math.min(aantal, kaarten.length)} van de ${kaarten.length}.`;
    vind('niets').hidden = lijst.length > 0; if (!lijst.length) toonNiets(gelezen);
    for (const link of document.querySelectorAll('[data-niveau]')) { const n = link.dataset.niveau, aan = n ? filters.niveau.length === 1 && filters.niveau[0] === n : !filters.niveau.length; if (aan) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current'); }
    if (metAdres) history.replaceState(history.state, '', adresVan());
  }

  // Verander iets, en laat het meteen zien
  function zet(nieuw) {
    if (nieuw.vraag !== undefined) { vraag = nieuw.vraag; if (vind('zoek').value.trim() !== vraag.trim()) vind('zoek').value = vraag; }
    if (nieuw.filters) filters = nieuw.filters;
    aantal = PER_KEER; toon();
  }


  // ==================== START ====================

  // Het paneel met filters. Op een klein scherm open je het met een knop.
  function zetPaneel(open) {
    document.body.classList.toggle('filters-open', open); vind('filterknop').setAttribute('aria-expanded', `${open}`);
    if (open) vind('filterpaneel').focus();
  }

  async function start() {
    const lijst = await Materiaal.laad();
    alles = vast ? lijst.filter((x) => x.onderdeel?.includes(vast)) : lijst;
    index = Zoeken.maakIndex(alles, GRAMMATICA);
    leesAdres(); maakFilters(); vind('zoek').value = vraag;

    // Kom je terug uit een les? Dan zie je weer evenveel kaarten, op dezelfde plek.
    const plek = Materiaal.leesPlek(), soort = performance.getEntriesByType('navigation')[0]?.type;
    const terug = plek && plek.adres === `${location.pathname}${location.search}` && (plek.terug || soort === 'back_forward' || soort === 'reload');
    if (terug) aantal = Math.max(PER_KEER, plek.aantal);
    toon({ metAdres: false });
    vind('laden').hidden = true; vind('vlak').hidden = false;
    if (terug) scrollTo({ top: plek.hoogte, behavior: 'instant' }); else if (location.hash === '#zoek') { vind('zoek').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: 'instant' }); }

    let wacht;
    vind('zoek').addEventListener('input', () => { clearTimeout(wacht); wacht = setTimeout(() => zet({ vraag: vind('zoek').value }), 120); });
    vind('zoekvorm').addEventListener('submit', (gebeurtenis) => { gebeurtenis.preventDefault(); clearTimeout(wacht); zet({ vraag: vind('zoek').value }); vind('aantal').focus(); });
    vind('filters').addEventListener('change', ({ target }) => zet({ filters: { ...filters, [target.name]: target.checked ? [...filters[target.name], target.value] : filters[target.name].filter((w) => w !== target.value) } }));
    for (const link of document.querySelectorAll('[data-niveau]')) link.addEventListener('click', (gebeurtenis) => { if (gebeurtenis.ctrlKey || gebeurtenis.metaKey || gebeurtenis.shiftKey) return; gebeurtenis.preventDefault(); zet({ filters: { ...filters, niveau: link.dataset.niveau ? [link.dataset.niveau] : [] } }); });
    vind('meer-knop').addEventListener('click', () => { const eerst = aantal; aantal += PER_KEER; toon(); vind('resultaten').children[eerst]?.querySelector('a').focus({ preventScroll: true }); });
    vind('filterknop').addEventListener('click', () => zetPaneel(!document.body.classList.contains('filters-open')));
    vind('toon-knop').addEventListener('click', () => { zetPaneel(false); vind('aantal').focus(); });
    document.addEventListener('keydown', ({ key }) => { if (key === 'Escape' && document.body.classList.contains('filters-open')) { zetPaneel(false); vind('filterknop').focus(); } });
    const bewaar = () => Materiaal.bewaarPlek({ adres: `${location.pathname}${location.search}`, naam: document.querySelector('h1').textContent.trim(), hoogte: scrollY, aantal });
    addEventListener('pagehide', bewaar); vind('resultaten').addEventListener('click', bewaar);
  }

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  start().catch((fout) => { console.error(fout); vind('laden').replaceChildren(maak('p', {}, fout.dicht ?? 'Het laden lukt nu niet. Kijk of je internet hebt en laad de pagina opnieuw.')); });
})();
