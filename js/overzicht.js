'use strict';

// English Hub: een overzicht van lesmateriaal, met zoeken en filters.
// Deze pagina's gebruiken dit bestand: resources.html, reading.html, listening.html, writing.html, speaking.html, vocabulary.html,
// starters.html, spellen.html, projecten.html, examens.html, film.html en literatuur.html.
// Bovenaan de pagina staat wat erin hoort: data-onderdeel="reading" of data-soort="starter".
//
// Wat je kiest, staat in het adres. Een voorbeeld: resources.html?niveau=a2&materiaal=audio,werkblad
// Je kunt dat adres dus bewaren of naar een collega sturen. Ga je naar een les en weer terug? Dan sta je op dezelfde plek.
// Typ je "A2 luisteren vmbo 3" en druk je op Enter? Dan worden dat filters. Je ziet wat we begrepen, en je kunt het weghalen.
// De regels van het zoeken staan in js/zoeken.js. De kaarten komen uit js/materiaal.js.

(() => {
  const vind = (id) => document.getElementById(id), vast = document.body.dataset.onderdeel ?? '';   // bijvoorbeeld "reading", of leeg bij alle materiaal
  const vasteSoort = (document.body.dataset.soort ?? '').split(' ').filter(Boolean);   // bijvoorbeeld "starter", of leeg
  const PER_KEER = 20, SOORTVOLGORDE = ['les', 'listening', 'reading', 'starter', 'inval', 'spel', 'opdracht', 'writing', 'taaldorp', 'project', 'examen', 'grammar', 'woorden', 'land', 'film', 'literatuur', 'nieuws', 'eigen', 'isk', 'los', 'vocational', 'tool'], NIVEAUS = ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const VOLGORDEN = { best: 'Beste eerst', kort: 'Kortste lestijd', naam: 'A tot Z', nieuw: 'Nieuwste eerst' };
  const GROEPEN = Zoeken.FILTERS.filter((f) => (f.id !== 'onderdeel' || !vast) && (f.id !== 'soort' || vasteSoort.length !== 1)), leeg = () => Object.fromEntries(GROEPEN.map((f) => [f.id, []]));
  let alles, index, filters, vraag, volgorde = 'best', verbeterd = null, aantal = PER_KEER;


  // ==================== HET ADRES ====================

  function leesAdres() {
    const adres = new URLSearchParams(location.search);
    vraag = (adres.get('q') ?? '').slice(0, 120); volgorde = Object.hasOwn(VOLGORDEN, adres.get('volgorde')) ? adres.get('volgorde') : 'best';
    filters = Object.fromEntries(GROEPEN.map((f) => [f.id, (adres.get(f.id) ?? '').split(',').filter((w) => f.keuzes.some(([waarde]) => waarde === w))]));
  }
  const adresVan = () => {
    const delen = [...(vraag.trim() ? [`q=${encodeURIComponent(vraag.trim()).replace(/%20/g, '+')}`] : []), ...GROEPEN.filter((f) => filters[f.id].length).map((f) => `${f.id}=${filters[f.id].join(',')}`), ...(volgorde === 'best' ? [] : [`volgorde=${volgorde}`])];
    return `${location.pathname}${delen.length ? `?${delen.join('&')}` : ''}`;
  };


  // ==================== ZOEKEN ====================

  function zoekNu(tekst = vraag, keuze = filters) {
    const { vraag: gelezen, gevonden } = Zoeken.zoek(index, tekst);
    return { gelezen, gevonden, lijst: gevonden.filter((x) => Zoeken.past(x, keuze)) };
  }

  // Maakt van de herkende woorden filters. Wat overblijft, blijft een zoekwoord.
  function begrijp(tekst) {
    const { tekst: goed, fouten } = Zoeken.verbeter(index, tekst), { tekst: over, filters: nieuw } = Zoeken.naarFilters(index, goed), uit = { ...filters };
    if (nieuw.onderdeel && vast) { if (nieuw.onderdeel.every((w) => w === vast)) delete nieuw.onderdeel; else return { vraag: goed, filters, fouten }; }   // bij Reading zoeken op "luisteren": dan blijft het een zoekwoord
    for (const [id, waarden] of Object.entries(nieuw)) uit[id] = waarden;
    return { vraag: Object.keys(nieuw).length || fouten.length ? over : tekst, filters: uit, fouten };
  }

  const laagste = (x) => Math.min(...(x.niveaus?.length ? x.niveaus.map((n) => NIVEAUS.indexOf(n)) : [9])), kortst = (x) => Math.min(...(x.minuten?.length ? x.minuten : [999]));
  const SORTEER = {
    kort: (a, b) => kortst(a) - kortst(b) || laagste(a) - laagste(b), naam: (a, b) => a.titel.localeCompare(b.titel, 'en') || laagste(a) - laagste(b), nieuw: (a, b) => (b.sinds ?? '').localeCompare(a.sinds ?? '') || laagste(a) - laagste(b),
  };
  // Zonder zoekwoord: van elke soort om en om één. Anders zie je bovenaan alleen maar grammatica.
  function omEnOm(lijst) {
    const beurt = new Map(), plek = new Map(lijst.map((x) => { const n = beurt.get(x.soort) ?? 0; beurt.set(x.soort, n + 1); return [x, n]; }));
    return lijst.sort((a, b) => plek.get(a) - plek.get(b) || SOORTVOLGORDE.indexOf(a.soort) - SOORTVOLGORDE.indexOf(b.soort));
  }
  const telt = (n) => `${n} ${n === 1 ? 'resultaat' : 'resultaten'}`;


  // ==================== HET PANEEL MET FILTERS ====================

  function maakFilters() {
    const maakGroep = (f) => {
      const keuzes = f.keuzes.filter(([w]) => alles.some((x) => f.heeft(x, w)));   // alleen keuzes waar materiaal voor is
      if (keuzes.length < (f.id === 'hulp' ? 1 : 2)) return '';
      return maak('fieldset', { class: `filtergroep${['niveau', 'leerjaar'].includes(f.id) ? ' naast' : ''}` }, maak('legend', {}, f.naam), maak('p', { class: 'filteruitleg', hidden: '' }, f.samen === 'alle' ? 'Alles wat je aanvinkt, moet kloppen.' : 'Eén van je keuzes is genoeg.'),
        ...keuzes.map(([waarde, naam]) => {
          const vakje = maak('input', { type: 'checkbox', name: f.id, value: waarde, autocomplete: 'off' });
          return maak('label', { class: 'filterkeuze' }, vakje, maak('span', f.engels ? { lang: 'en' } : {}, naam), maak('span', { class: 'filteraantal' }));
        }));
    };
    vind('filters').replaceChildren(...GROEPEN.filter((f) => !f.extra).map(maakGroep)); vind('filters-meer').replaceChildren(...GROEPEN.filter((f) => f.extra).map(maakGroep));
    vind('meerfilters').hidden = !vind('filters-meer').childElementCount; vind('meerfilters').open = GROEPEN.some((f) => f.extra && filters[f.id].length);
  }

  // Zet achter elke keuze hoeveel materiaal er dan overblijft
  function telFilters(gevonden) {
    // Eerst één keer per groep: wat past er bij alle andere groepen? Daarna tellen we per keuze alleen nog die lijst. Dat scheelt veel rekenwerk.
    const over = new Map(GROEPEN.map((f) => [f.id, gevonden.filter((x) => Zoeken.past(x, filters, f.samen === 'alle' ? null : f.id))]));
    for (const vakje of vind('filterpaneel').querySelectorAll('input')) {
      const f = Zoeken.filter(vakje.name), aan = filters[f.id].includes(vakje.value);
      let hoeveel = 0; for (const x of over.get(f.id)) if (f.heeft(x, vakje.value)) hoeveel += 1;
      if (vakje.checked !== aan) vakje.checked = aan;
      const uit = !hoeveel && !aan; if (vakje.disabled !== uit) { vakje.disabled = uit; vakje.parentElement.classList.toggle('uit', uit); }
      const getal = vakje.parentElement.querySelector('.filteraantal'); if (getal.textContent !== `${hoeveel}`) getal.textContent = hoeveel;   // alleen wat verandert, tekenen we opnieuw
    }
    // Twee of meer keuzes in één groep? Dan leggen we uit hoe ze samen werken.
    for (const groep of vind('filterpaneel').querySelectorAll('.filtergroep')) groep.querySelector('.filteruitleg').hidden = groep.querySelectorAll('input:checked').length < 2;
    const gekozen = GROEPEN.reduce((som, f) => som + filters[f.id].length, 0);
    vind('filterknop-tekst').textContent = gekozen ? `Filters (${gekozen})` : 'Filters';
  }


  // ==================== DE RESULTATEN ====================

  const maakKruisje = (tekst, uitleg, doe) => { const knop = maak('button', { type: 'button', class: 'chip' }, tekst, icoon('sluit'), maak('span', { class: 'verborgen' }, uitleg)); knop.addEventListener('click', doe); return knop; };
  const zonder = (id, waarde) => ({ ...filters, [id]: filters[id].filter((w) => w !== waarde) });
  // "Klas 3" en "Gratis" zijn duidelijk. Bij "geen printer hebt" zetten we er iets voor.
  const chipnaam = (id, w) => (id === 'hulp' ? { printvrij: 'Zonder printer', geenapparaat: 'Zonder leerlingapparaten', steun: 'Met taalsteun', punten: 'Met punten' }[w] : Zoeken.keuzenaam(id, w));

  function toonKeuzes() {
    const chips = [
      ...(vraag.trim() ? [maakKruisje(`“${vraag.trim()}”`, ': haal dit zoekwoord weg', () => zet({ vraag: '' }))] : []),
      ...GROEPEN.flatMap((f) => filters[f.id].map((w) => maakKruisje(chipnaam(f.id, w), ': haal dit filter weg', () => zet({ filters: zonder(f.id, w) })))),
    ];
    if (chips.length > 1) { const wis = maak('button', { type: 'button', class: 'link' }, 'Wis alles'); wis.addEventListener('click', () => zet({ vraag: '', filters: leeg() })); chips.push(wis); }
    vind('keuzes').replaceChildren(...chips); vind('keuzes').hidden = !chips.length;
  }

  // Wat hebben we met de zoekwoorden gedaan? Een verbeterde tikfout en een vergelijking melden we.
  function toonMelding(gelezen) {
    const delen = [], fout = verbeterd ?? (gelezen.fouten?.length ? gelezen.fouten : null);
    if (fout) delen.push(`We zochten op “${fout.map(([, goed]) => goed).join(' ')}”, want “${fout.map(([oud]) => oud).join(' ')}” komt nergens voor.`);
    if (gelezen.vergelijking) delen.push(`Je zoekt twee onderwerpen. Lessen die ${gelezen.vergelijking.map((o) => o.naam).join(' en ')} vergelijken, staan bovenaan.`);
    vind('melding').textContent = delen.join(' '); vind('melding').hidden = !delen.length;
  }

  // Niets gevonden? Dan laten we zien welk filter of welk woord je het best weg kunt halen. Zelf halen we niets weg.
  function toonNiets(gelezen) {
    const uitwegen = [];
    const probeer = (naam, tekst, keuze) => { const hoeveel = zoekNu(tekst, keuze).lijst.length; if (hoeveel) uitwegen.push({ naam, hoeveel, tekst, keuze }); };
    const vreemd = Zoeken.onbekend(index, gelezen), woorden = vraag.trim().split(/\s+/);
    if (woorden.length > 1) for (const woord of woorden) probeer(`Zoek zonder “${woord}”`, woorden.filter((w) => w !== woord).join(' '), filters);
    for (const f of GROEPEN) for (const w of filters[f.id]) probeer(`Haal “${chipnaam(f.id, w)}” weg`, vraag, zonder(f.id, w));
    if (vraag.trim() && !uitwegen.length) probeer('Zoek zonder je zoekwoord', '', filters);
    const knoppen = uitwegen.sort((a, b) => b.hoeveel - a.hoeveel).slice(0, 3).map((u) => { const knop = maak('button', { type: 'button', class: 'knop lijn' }, `${u.naam}: ${telt(u.hoeveel)}`); knop.addEventListener('click', () => zet({ vraag: u.tekst, filters: u.keuze })); return knop; });
    const mist = gelezen.herkend.find((h) => !alles.some((x) => Zoeken.filter(h.groep).heeft(x, h.waarde)));
    const waarom = vreemd.length ? `Het woord “${vreemd[0]}” komt in geen enkele les voor. Probeer een ander woord, of kijk of het goed gespeld is.` : mist ? `Er is nog geen materiaal met het label “${chipnaam(mist.groep, mist.waarde)}”.` : 'Er is geen materiaal waar al je keuzes bij passen.';
    vind('niets').replaceChildren(maak('h2', {}, 'Niets gevonden'), maak('p', {}, waarom), ...(knoppen.length ? [maak('div', { class: 'knoppen' }, ...knoppen)] : []),
      ...((vast || vasteSoort.length) && vraag.trim() ? [maak('p', {}, maak('a', { class: 'link', href: `resources.html?q=${encodeURIComponent(vraag.trim())}` }, 'Zoek dit in al het lesmateriaal', icoon('pijl')))] : []));
  }

  // Bovenaan: een snelle link naar een hulpmiddel of een onderwerp van grammatica
  function toonSnel(gelezen, lijst) {
    const snel = [];
    const tool = gelezen.tekst && lijst[0]?.soort === 'tool' && lijst[0];
    if (tool) snel.push(maak('a', { class: 'snel', href: tool.adres }, icoon('toets'), maak('span', {}, maak('b', { lang: Materiaal.taalVan(tool) }, tool.titel), maak('span', {}, tool.zin)), icoon('pijl')));
    if (!vast || vast === 'grammar') for (const o of gelezen.vergelijking ?? Zoeken.zoekOnderwerpen(GRAMMATICA, gelezen)) {
      const niveau = gelezen.herkend.find((h) => h.groep === 'niveau')?.waarde ?? filters.niveau[0];
      snel.push(maak('a', { class: 'snel', href: `grammar.html?onderwerp=${o.id}${niveau ? `&niveau=${niveau.replace('pre-a1', 'a1')}` : ''}` }, icoon('grammatica'), maak('span', {}, maak('b', { lang: 'en' }, o.naam), maak('span', {}, 'Alle grammaticalessen over dit onderwerp, op elk niveau')), icoon('pijl')));
    }
    vind('snel').replaceChildren(...snel); vind('snel').hidden = !snel.length;
    return tool ? lijst.slice(1) : lijst;
  }

  // Lijst of raster: dezelfde kaarten, een andere vorm. We onthouden je keuze in deze browser.
  const WEERGAVE = 'eh-weergave';
  function zetWeergave(soort, bewaar = false) {
    vind('resultaten').className = `matten ${soort === 'raster' ? 'raster' : 'rij'}`;
    for (const knop of document.querySelectorAll('.weergave button')) knop.setAttribute('aria-pressed', `${knop.value === soort}`);
    if (bewaar) try { localStorage.setItem(WEERGAVE, soort); } catch { /* geen opslag: dan alleen nu */ }
  }

  function toon({ metAdres = true } = {}) {
    const { gelezen, gevonden, lijst } = zoekNu();
    if (volgorde !== 'best') lijst.sort(SORTEER[volgorde]); else if (!gelezen.tekst) { lijst.sort((a, b) => laagste(a) - laagste(b)); omEnOm(lijst); if (vast === 'vocabulary') lijst.sort((a, b) => (b.soort === 'woorden') - (a.soort === 'woorden')); }   // bij Vocabulary eerst de woordenlijsten
    toonKeuzes(); toonMelding(gelezen); telFilters(gevonden);
    const kaarten = toonSnel(gelezen, lijst), zoekt = [...new Set([...gelezen.herkend.filter((h) => h.groep === 'materiaal').map((h) => h.waarde), ...filters.materiaal])];
    vind('aantal').textContent = lijst.length ? telt(lijst.length) : 'Geen resultaten';
    vind('toon-knop').textContent = lijst.length ? `Toon ${telt(lijst.length)}` : 'Geen resultaten';
    vind('volgorde').value = volgorde;
    vind('resultaten').replaceChildren(...kaarten.slice(0, aantal).map((x) => Materiaal.kaart(x, { zoekt, kop: 'h2' })));
    vind('meer').hidden = kaarten.length <= aantal;
    vind('meer-aantal').textContent = `Je ziet er ${Math.min(aantal, kaarten.length)} van de ${kaarten.length}.`;
    vind('niets').hidden = lijst.length > 0; if (!lijst.length) toonNiets(gelezen);
    if (metAdres) history.replaceState(history.state, '', adresVan());
  }

  // Kies er één voor mij. We kiezen uit wat er nu in de lijst staat. In één bezoek krijg je pas weer dezelfde als je ze allemaal hebt gehad.
  function kiesVoorMij() {
    const PLEK = `eh-gehad-${vasteSoort.join('-') || vast || 'alles'}`, lijst = zoekNu().lijst.filter((x) => x.soort !== 'tool'); let gehad = [];
    try { gehad = JSON.parse(sessionStorage.getItem(PLEK)) ?? []; } catch { /* geen opslag: dan onthouden we het niet */ }
    if (!lijst.length) return;
    let over = lijst.filter((x) => !gehad.includes(x.id)); if (!over.length) { gehad = gehad.filter((id) => !lijst.some((x) => x.id === id)); over = lijst; }
    const x = over[Math.floor(Math.random() * over.length)]; try { sessionStorage.setItem(PLEK, JSON.stringify([...gehad, x.id].slice(-400))); } catch { /* al goed */ }
    toonKeuzekaart(x, `Gekozen uit ${lijst.length === 1 ? 'één activiteit' : `${lijst.length} activiteiten`}`);
  }
  function toonKeuzekaart(x, tekst) {
    vind('gekozen').hidden = false; vind('gekozen').replaceChildren(maak('p', { class: 'gekozenkop', role: 'status' }, tekst), maak('ul', { class: 'matten rij' }, Materiaal.kaart(x, { kop: 'h2' })));
  }

  // Verander iets, en laat het meteen zien
  function zet(nieuw) {
    verbeterd = nieuw.fouten?.length ? nieuw.fouten : null;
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
    alles = lijst.filter((x) => (!vast || x.onderdeel?.includes(vast)) && (!vasteSoort.length || vasteSoort.includes(x.soort)));
    index = Zoeken.maakIndex(alles, GRAMMATICA);
    leesAdres();
    // Kwam je hier met een zoekwoord, bijvoorbeeld vanaf de homepage? Dan maken we er meteen filters van.
    const plek = Materiaal.leesPlek(), soort = performance.getEntriesByType('navigation')[0]?.type;
    const terug = plek && plek.adres === `${location.pathname}${location.search}` && (plek.terug || soort === 'back_forward' || soort === 'reload');
    if (vraag.trim() && !terug) { const begrepen = begrijp(vraag); vraag = begrepen.vraag; filters = begrepen.filters; verbeterd = begrepen.fouten.length ? begrepen.fouten : null; }
    vind('volgorde').replaceChildren(...Object.entries(VOLGORDEN).map(([w, naam]) => maak('option', { value: w }, naam)));
    maakFilters(); vind('zoek').value = vraag;
    vind('kies-voor-mij')?.addEventListener('click', kiesVoorMij);
    // De activiteit van vandaag: elke dag een andere, volgens de datum in Nederland
    if (document.body.dataset.vandaag !== undefined && !vraag.trim() && !GROEPEN.some((f) => filters[f.id].length)) { const dag = Math.floor(Date.UTC(...new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date()).split('-').map((n, i) => (i === 1 ? n - 1 : Number(n)))) / 864e5); if (alles.length) toonKeuzekaart(alles[(dag * 7) % alles.length], 'Vandaag'); }
    let weergave = 'lijst'; try { weergave = localStorage.getItem(WEERGAVE) === 'raster' ? 'raster' : 'lijst'; } catch { /* geen opslag */ }
    zetWeergave(weergave);

    // Kom je terug uit een les? Dan zie je weer evenveel kaarten, op dezelfde plek.
    if (terug) aantal = Math.max(PER_KEER, plek.aantal);
    vind('laden').hidden = true; vind('vlak').hidden = false;
    toon({ metAdres: !terug });
    if (terug) { scrollTo({ top: plek.hoogte, behavior: 'instant' }); if (plek.id) vind('resultaten').querySelector(`[data-id="${CSS.escape(plek.id)}"] h2 a`)?.focus({ preventScroll: true }); } else if (location.hash === '#zoek') { vind('zoek').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: 'instant' }); }

    let wacht;
    vind('zoek').addEventListener('input', () => { clearTimeout(wacht); wacht = setTimeout(() => zet({ vraag: vind('zoek').value }), 120); });
    vind('zoekvorm').addEventListener('submit', (gebeurtenis) => { gebeurtenis.preventDefault(); clearTimeout(wacht); zet(begrijp(vind('zoek').value)); vind('aantal').focus(); });
    vind('filterpaneel').addEventListener('change', ({ target }) => zet({ filters: { ...filters, [target.name]: target.checked ? [...filters[target.name], target.value] : filters[target.name].filter((w) => w !== target.value) } }));
    vind('volgorde').addEventListener('change', ({ target }) => { volgorde = target.value; aantal = PER_KEER; toon(); });
    for (const knop of document.querySelectorAll('.weergave button')) knop.addEventListener('click', () => zetWeergave(knop.value, true));
    vind('meer-knop').addEventListener('click', () => { const eerst = aantal; aantal += PER_KEER; toon(); vind('resultaten').children[eerst]?.querySelector('a').focus({ preventScroll: true }); });
    vind('filterknop').addEventListener('click', () => zetPaneel(!document.body.classList.contains('filters-open')));
    for (const id of ['toon-knop', 'paneel-sluit']) vind(id).addEventListener('click', () => { zetPaneel(false); vind(id === 'toon-knop' ? 'aantal' : 'filterknop').focus(); });
    document.addEventListener('keydown', ({ key }) => { if (key === 'Escape' && document.body.classList.contains('filters-open')) { zetPaneel(false); vind('filterknop').focus(); } });
    const bewaar = (id) => Materiaal.bewaarPlek({ adres: `${location.pathname}${location.search}`, naam: document.querySelector('h1').textContent.trim(), hoogte: scrollY, aantal, id });
    let laatste = null; vind('resultaten').addEventListener('click', ({ target }) => { laatste = target.closest('[data-id]')?.dataset.id ?? null; bewaar(laatste); }); addEventListener('pagehide', () => bewaar(laatste));
  }

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  start().catch((fout) => {
    console.error(fout); const knop = maak('button', { type: 'button', class: 'knop' }, 'Probeer het opnieuw'); knop.addEventListener('click', () => location.reload());
    vind('laden').hidden = false; vind('laden').replaceChildren(maak('p', {}, fout.dicht ?? 'Het laden lukt nu niet. Kijk of je internet hebt. Je zoekwoord en je filters blijven bewaard.'), maak('div', { class: 'knoppen' }, knop));
  });
})();
