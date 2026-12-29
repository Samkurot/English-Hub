'use strict';

// English Hub: de pagina Landen (landen.html).
//
// Bovenaan staat een wereldkaart. Daarnaast staat een lijst met dezelfde tien landen: die werkt met het toetsenbord en op een telefoon.
// Kies je een land, dan zie je de belangrijkste feiten en een knop naar de les. Onderaan zet je twee landen naast elkaar.
// De kaart is fotos/kaart/wereld.svg. De lessen staan in activiteiten/land. Een nieuw land? Zet het ook in PLEKKEN.

(() => {
  // Waar staat het land op de kaart (x en y), en waar staat het naambordje? De kaart is 1000 breed en 435 hoog.
  const PLEKKEN = {
    canada: { x: 285, y: 48, bord: [285, 42] }, 'united-states': { x: 235, y: 104, bord: [238, 106] }, jamaica: { x: 290, y: 174, bord: [396, 156] },
    'united-kingdom': { x: 497, y: 57, bord: [560, 16] }, ireland: { x: 482, y: 59, bord: [404, 84] }, 'south-africa': { x: 562, y: 351, bord: [662, 372] },
    india: { x: 712, y: 165, bord: [668, 226] }, singapore: { x: 788, y: 237, bord: [768, 290] }, australia: { x: 855, y: 333, bord: [850, 330] }, 'new-zealand': { x: 924, y: 388, bord: [872, 434] },
  };
  const KAARTBREED = 1000, KAARTHOOG = 435;
  const vind = (id) => document.getElementById(id), hoofd = (id) => PLEKKEN[id] && id, naamVan = (id) => landen.get(id).titel;
  const metThe = (x) => (/^United/.test(x.titel) ? `the ${x.titel}` : x.titel), hoofdletter = (t) => t[0].toUpperCase() + t.slice(1);   // the United Kingdom, maar gewoon Ireland
  const landen = new Map(); let gekozen = null;
  const vlag = (x, breed = 40) => maak('img', { class: 'landvlag', src: `fotos/vlaggen/${x.land.vlag}.svg`, alt: '', width: breed, height: breed * 0.75 });

  // ---------- De kaart ----------
  async function maakKaart() {
    const vak = vind('kaartvlak'), antwoord = await fetch('fotos/kaart/wereld.svg'); if (!antwoord.ok) throw new Error('De kaart is er niet');
    const svg = document.importNode(new DOMParser().parseFromString(await antwoord.text(), 'image/svg+xml').documentElement, true), NS = 'http://www.w3.org/2000/svg';
    svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    for (const [id, p] of Object.entries(PLEKKEN)) {
      const ver = Math.hypot(p.x - p.bord[0], p.y - p.bord[1]) > 25;   // staat het bordje ernaast, dan loopt er een lijntje naar het land
      if (ver) for (const [soort, maten] of [['line', { x1: p.x, y1: p.y, x2: p.bord[0], y2: p.bord[1] }], ['circle', { cx: p.x, cy: p.y, r: 3.5 }]]) { const el = document.createElementNS(NS, soort); for (const [k, w] of Object.entries(maten)) el.setAttribute(k, w); el.setAttribute('class', 'wijzer'); el.dataset.land = id; svg.append(el); }
    }
    svg.addEventListener('click', ({ target }) => { const id = target.closest('[data-land]')?.dataset.land; if (hoofd(id)) kies(id); });
    vak.replaceChildren(svg, ...Object.entries(PLEKKEN).map(([id, { bord: [x, y] }]) => { const knop = maak('button', { type: 'button', class: 'landbord', 'data-land': id, lang: 'en', style: `left:${(x / KAARTBREED) * 100}%;top:${(y / KAARTHOOG) * 100}%` }, naamVan(id)); knop.addEventListener('click', () => kies(id)); return knop; }));
  }

  // ---------- Een land kiezen ----------
  function kies(id, { stil = false } = {}) {
    gekozen = id; const x = landen.get(id), f = x.land;
    for (const el of document.querySelectorAll('[data-land]')) { const aan = el.dataset.land === id; if (el instanceof HTMLElement) el.setAttribute('aria-pressed', `${aan}`); else el.classList.toggle('gekozen', aan); }
    const feit = (kop, tekst) => maak('div', {}, maak('dt', {}, kop), maak('dd', { lang: 'en' }, tekst));
    vind('landkaartje').replaceChildren(
      maak('div', { class: 'landkop' }, vlag(x, 64), maak('div', {}, maak('h2', { lang: 'en' }, x.titel), maak('p', { class: 'zacht' }, x.nl))), maak('p', {}, x.zin),
      maak('dl', { class: 'landfeiten' }, feit('Hoofdstad', f.hoofdstad), feit('Inwoners', f.inwoners), feit('Talen', f.talen), feit('Geld', f.geld)),
      maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: Materiaal.pagina(x) }, 'Bekijk de les', icoon('pijl')), maak('a', { class: 'knop lijn', href: Materiaal.bord(x) }, icoon('scherm'), 'Zet op het bord')));
    if (!stil && vind('land-a').value !== id && vind('land-b').value !== id) { vind('land-a').value = id; vergelijk(); }
    if (!stil) { const adres = new URL(location.href); adres.searchParams.set('land', id); history.replaceState(null, '', adres); vind('landmelding').textContent = `${x.titel} gekozen. Hoofdstad: ${f.hoofdstad}.`; const vak = vind('landkaartje').getBoundingClientRect(); if (vak.top > innerHeight - 160 || vak.bottom < 120) vind('landkaartje').scrollIntoView({ block: 'center' }); }   // op een telefoon staat het kaartje onder de lijst
    const rol = vind('kaartrol'); if (rol.scrollWidth > rol.clientWidth) rol.scrollLeft = (PLEKKEN[id].bord[0] / KAARTBREED) * rol.scrollWidth - rol.clientWidth / 2;
  }

  // ---------- Twee landen naast elkaar ----------
  const OPEN = ['Weather and landscape', 'Something from the past', 'School', 'Food', 'A celebration', 'English and other languages'];
  function vergelijk() {
    const a = landen.get(vind('land-a').value), b = landen.get(vind('land-b').value), leeg = vind('zonder-feiten').checked, zelfde = a === b;
    vind('zelfde').hidden = !zelfde; vind('vergelijkblad').hidden = zelfde; if (zelfde) return;
    const cel = (tekst) => maak('td', {}, leeg || !tekst ? '\u00a0' : tekst), rij = (kop, w1, w2) => maak('tr', { class: w1 && !leeg ? '' : 'schrijfrij' }, maak('th', { scope: 'row' }, kop), cel(w1), cel(w2));
    vind('vergelijkblad').replaceChildren(
      maak('div', { class: 'printkop alleenprint' }, maak('img', { src: 'icoon.svg', alt: '', width: 32, height: 32 }), maak('b', {}, 'English Hub'), maak('span', { lang: 'nl' }, 'Naam:'), maak('span', { lang: 'nl' }, 'Klas:')),
      maak('h3', {}, `${hoofdletter(metThe(a))} and ${metThe(b)}`), maak('p', {}, 'Work in pairs. Each of you is the expert on one country. Tell your partner what you know and fill in the table together.'),
      maak('div', { class: 'tabelvak', tabindex: '0', role: 'region', 'aria-label': 'Table with two countries' }, maak('table', { class: 'bladtabel' }, maak('thead', {}, maak('tr', {}, maak('td', {}), ...[a, b].map((x) => maak('th', { scope: 'col' }, vlag(x, 32), ' ', x.titel)))),
        maak('tbody', {}, ...[['Capital', 'hoofdstad'], ['People', 'inwoners'], ['Languages', 'talen'], ['Money', 'geld']].map(([kop, veld]) => rij(kop, a.land[veld], b.land[veld])), ...OPEN.map((kop) => rij(kop))))),
      maak('h3', {}, 'What is the same? What is different?'), maak('ul', { class: 'punten' }, ...['*Both* countries …', `In ${metThe(a)} people … , *but* in ${metThe(b)} …`, `${hoofdletter(metThe(a))} is … *than* ${metThe(b)}.`, 'I was surprised that …'].map((t) => maak('li', {}, ...Blad.opmaak(t)))), maak('p', {}, 'Write three sentences. Then choose: in which country would you like to spend a school year, and why?'), ...Array.from({ length: 4 }, () => maak('p', { class: 'schrijfregel alleenprint' }, '\u00a0')));
    const adres = new URL(location.href); adres.searchParams.set('naast', `${a.id.slice(5)},${b.id.slice(5)}`); history.replaceState(null, '', adres);
  }

  async function start() {
    const alles = await Materiaal.laad(); for (const id of Object.keys(PLEKKEN)) { const x = alles.find((y) => y.id === `land/${id}`); if (x?.land) landen.set(id, x); else delete PLEKKEN[id]; }
    const opNaam = [...landen.keys()].sort((a, b) => naamVan(a).localeCompare(naamVan(b), 'en')), wens = new URLSearchParams(location.search), paar = (wens.get('naast') ?? '').split(',').filter((id) => landen.has(id));
    vind('landenlijst').replaceChildren(...opNaam.map((id) => { const knop = maak('button', { type: 'button', class: 'landknop', 'data-land': id }, vlag(landen.get(id)), maak('span', { lang: 'en' }, naamVan(id))); knop.addEventListener('click', () => kies(id)); return maak('li', {}, knop); }));
    for (const [veld, id] of [['land-a', paar[0] ?? 'ireland'], ['land-b', paar[1] ?? 'jamaica']]) { vind(veld).replaceChildren(...opNaam.map((n) => maak('option', { value: n }, naamVan(n)))); vind(veld).value = id; vind(veld).addEventListener('change', vergelijk); }
    vind('zonder-feiten').addEventListener('change', vergelijk); vind('print-vergelijk').addEventListener('click', () => print());
    vind('laden').hidden = true; vind('landenvlak').hidden = false; vergelijk(); kies(hoofd(wens.get('land')) || 'united-kingdom', { stil: true });
    try { await maakKaart(); kies(gekozen, { stil: true }); } catch { vind('kaartrol').hidden = true; vind('kaartmis').hidden = false; }   // zonder kaart werkt de lijst nog gewoon
    if (location.hash === '#vergelijk') vind('vergelijk').scrollIntoView();
  }
  start().catch(() => { vind('laden').replaceChildren(maak('p', {}, 'De landen konden niet laden. Laad de pagina opnieuw.')); });
})();
