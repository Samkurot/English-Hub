'use strict';

// Beheer: gebruik en resultaten. Elk cijfer heeft uitleg, en je kunt erop klikken om de scholen erachter te zien.
// Resultaten staan er alleen in groepen. De server bepaalt welke groep groot genoeg is.

(() => {
  const { maak, haal, pagina, adresVan, adres, link, kop, kaart, stand, leeg, uitleg, letOp, tabel, invoer, kies, lijst, exporteer, icoon, knop, getal, dag, tel, hoofdletter } = Beheer;
  const RECHT = ['rapporten'];
  const FILTERS = ['periode', 'van', 'tot', 'schooltype', 'pakket', 'vaardigheid', 'niveau'];
  const maandnaam = (m, lang) => new Intl.DateTimeFormat('nl-NL', { month: lang ? 'long' : 'short', ...(lang && { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(`${m}-15T12:00:00Z`));

  // De filters staan boven alles. Ze gelden voor alle cijfers op de pagina.
  function filterbalk(ctx, keuzes, jaar) {
    const f = { ...ctx.filter };
    const zet = (naam, waarde) => { if (waarde) f[naam] = waarde; else delete f[naam]; if (naam === 'periode' && waarde !== 'eigen') { delete f.van; delete f.tot; } if (naam === 'periode' && waarde === 'eigen' && !(f.van && f.tot)) { f.van = f.van ?? jaar.van; f.tot = f.tot ?? jaar.tot; } delete f.blad; ctx.zet(f); ctx.ververs(); };
    const kiezer = (naam, label, lijstje) => { const vak = kies(naam, lijstje, f[naam] ?? ''); if (vak.selectedIndex < 0) vak.selectedIndex = 0; vak.addEventListener('change', () => zet(naam, vak.value)); return maak('label', { class: 'veld' }, maak('span', {}, label), vak); };
    const datum = (naam, label) => { const vak = invoer(naam, f[naam], { type: 'date' }); vak.addEventListener('change', () => { if (vak.value) zet(naam, vak.value); }); return maak('label', { class: 'veld' }, maak('span', {}, label), vak); };
    return maak('div', { class: 'lijstbalk open' }, maak('div', { class: 'filters' }, kiezer('periode', 'Periode', keuzes.periodes), f.periode === 'eigen' && [datum('van', 'Van'), datum('tot', 'Tot en met')], kiezer('schooltype', 'Schooltype', [['', 'Alle schooltypes'], ...Beheer.info.schooltypes.filter(Boolean).map((t) => [t, t])]), kiezer('pakket', 'Pakket', [['', 'Alle pakketten'], ...keuzes.pakketten]), kiezer('vaardigheid', 'Vaardigheid', [['', 'Alles'], ...keuzes.vaardigheden]), kiezer('niveau', 'Niveau', [['', 'Alle niveaus'], ...['A1', 'A2', 'B1', 'B2'].map((n) => [n, n])])));
  }
  const vraagstuk = (ctx) => ({ school: ctx.filter.school, ...Object.fromEntries(FILTERS.filter((k) => ctx.filter[k]).map((k) => [k, ctx.filter[k]])) });

  // Eén grafiek met staven per maand. Boven de hoogste en de laatste staaf staat het getal. De rest zie je als je een staaf aanwijst.
  function staven(naam, punten) {
    const NS = 'http://www.w3.org/2000/svg', el = (soort, k = {}, ...kinderen) => { const e = document.createElementNS(NS, soort); for (const [a, w] of Object.entries(k)) e.setAttribute(a, w); e.append(...kinderen); return e; };
    const B = 560, H = 230, links = 44, onder = 32, boven = 28, hoogste = Math.max(...punten.map((p) => p.n), 1);
    const stap = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000].find((s) => hoogste / s <= 4) ?? Math.ceil(hoogste / 4), top = Math.ceil(hoogste / stap) * stap;
    const y = (n) => H - onder - (n / top) * (H - onder - boven), vak = (B - links) / punten.length, dik = Math.min(24, vak * 0.6);
    const beeld = el('svg', { viewBox: `0 0 ${B} ${H}`, class: 'staafgrafiek', role: 'img', 'aria-label': `${naam} per maand. De getallen staan in de tabel eronder.` });
    for (let n = 0; n <= top; n += stap) beeld.append(el('line', { x1: links, x2: B, y1: y(n), y2: y(n), class: 'lijntje' }), el('text', { x: links - 8, y: y(n) + 5, 'text-anchor': 'end' }, getal(n)));
    const tip = maak('p', { class: 'staaftip', hidden: true }), doos = maak('div', { class: 'grafiekvak' }, beeld, tip), piek = punten.findIndex((p) => p.n === hoogste), over = Math.ceil(punten.length / 12);
    punten.forEach((p, i) => {
      const x = links + vak * (i + 0.5), h = H - onder - y(p.n), r = Math.min(4, h);
      const staaf = p.n > 0 && el('path', { class: 'reeks-1', d: `M${x - dik / 2} ${H - onder}V${y(p.n) + r}q0 ${-r} ${r} ${-r}h${dik - 2 * r}q${r} 0 ${r} ${r}V${H - onder}Z` });
      if (staaf) beeld.append(staaf);
      if (p.n > 0 && (i === piek || i === punten.length - 1)) beeld.append(el('text', { x, y: y(p.n) - 8, 'text-anchor': 'middle', class: 'waarde' }, getal(p.n)));
      if (i % over === 0) beeld.append(el('text', { x, y: H - 8, 'text-anchor': 'middle' }, maandnaam(p.maand)));
      const raak = el('rect', { x: links + vak * i, y: 0, width: vak, height: H - onder, fill: 'transparent' });
      raak.addEventListener('pointerenter', () => { tip.textContent = `${maandnaam(p.maand, true)}: ${getal(p.n)}${p.heel ? '' : ' (nog geen hele maand)'}`; tip.hidden = false; staaf && staaf.classList.add('aan'); const breed = doos.clientWidth; tip.style.left = `${Math.min(Math.max(x / B * breed - tip.offsetWidth / 2, 0), breed - tip.offsetWidth)}px`; });
      raak.addEventListener('pointerleave', () => { tip.hidden = true; staaf && staaf.classList.remove('aan'); });
      beeld.append(raak);
    });
    return maak('figure', { class: 'grafiek' }, maak('figcaption', {}, maak('b', {}, naam)), doos);
  }

  pagina('gebruik', { titel: 'Gebruik en resultaten', recht: RECHT }, async (ctx) => {
    const r = await haal('rapport', vraagstuk(ctx)), waarde = (c) => (c.zonder ? 'Niet per vaardigheid' : c.waarde === null ? c.leeg ?? 'Onbekend' : `${getal(c.waarde)}${c.procent ? '%' : ''}`);
    const naar = (c) => adresVan({ ...c.naar, filter: { ...(c.naar.pagina === 'gebruik-scholen' ? vraagstuk(ctx) : ctx.filter.school && { school: ctx.filter.school }), ...c.naar.filter } });
    return [
      kop('Gebruik en resultaten', { onder: `${hoofdletter(r.periode.naam)}: ${dag(r.periode.van)} tot en met ${dag(r.periode.tot)}. ${tel(r.scholen, 'school', 'scholen')} in deze selectie.`, acties: knop([icoon('download'), 'Exporteer per school'], 'knop lijn', () => exporteer('gebruik', vraagstuk(ctx))) }),
      r.fictief > 0 && letOp(`Hier zitten ${r.fictief === 1 ? 'één verzonnen testschool' : `${r.fictief} verzonnen testscholen`} bij.`),
      filterbalk(ctx, r.keuzes, r.periode),
      maak('section', { class: 'cijfers', 'aria-label': 'Cijfers' }, r.cijfers.map((c) => maak('div', { class: 'cijfer' }, maak('h3', {}, c.naam), c.zonder || c.waarde === null ? maak('b', { class: 'woord' }, waarde(c)) : maak('a', { href: naar(c), 'aria-label': `${c.naam}: ${waarde(c)}. Bekijk de lijst.` }, maak('b', {}, waarde(c))), maak('p', {}, c.definitie)))),
      kaart('Per maand', r.reeks.length ? [maak('div', { class: 'grafieken' }, staven('Inzendingen', r.reeks.map((m) => ({ ...m, n: m.inzendingen }))), staven('Klaargezette lessen', r.reeks.map((m) => ({ ...m, n: m.klaargezet })))),
        maak('details', {}, maak('summary', {}, 'Bekijk de getallen als tabel'), tabel('Per maand', ['Maand', 'Inzendingen', 'Klaargezette lessen'], r.reeks.map((m) => [`${maandnaam(m.maand, true)}${m.heel ? '' : ' (geen hele maand)'}`, getal(m.inzendingen), getal(m.klaargezet)])))] : leeg('Er is nog geen maand om te laten zien.')),
      kaart('Per module', [tabel('Modules', ['Module', 'Klaargezette lessen', 'Inzendingen', 'Actieve leerlingen'], r.modules.map((m) => [m.naam, getal(m.klaargezet), getal(m.inzendingen), getal(m.leerlingen)])), uitleg('Een les met twee vaardigheden telt bij allebei mee. Tel deze regels dus niet bij elkaar op.')]),
      kaart('Onderwijsresultaten, samengevoegd', [r.resultaten.groepen.length ? tabel('Resultaten', ['Vaardigheid', 'Niveau van de les', 'Leerlingen (ongeveer)', 'Gemiddeld (ongeveer)'], r.resultaten.groepen.map((g) => [g.vaardigheid, maak('span', { class: 'niveau' }, g.niveau), getal(g.leerlingen), `${g.gemiddeld}%`])) : leeg('Er is geen groep die groot genoeg is om te laten zien.'),
        r.resultaten.verborgen > 0 && maak('p', {}, `${tel(r.resultaten.verborgen, 'groep is', 'groepen zijn')} verborgen, omdat er te weinig leerlingen in zitten.`),
        uitleg(`Je ziet alleen groepen van ${r.resultaten.kleinst} of meer leerlingen, over hele maanden en afgerond. Zo kun je niemand terugvinden. Werk dat nog wacht op nakijken telt niet als nul. Een goed resultaat is geen bewijs dat iemand dit ERK-niveau heeft.`)]),
    ].filter(Boolean);
  });

  pagina('gebruik-scholen', { titel: 'Gebruik per school', recht: RECHT }, async (ctx) => {
    const r = await haal('rapport', vraagstuk(ctx));
    return [
      kop('Gebruik per school', { terug: ['Gebruik en resultaten', adres('gebruik', null, vraagstuk(ctx))], onder: `${hoofdletter(r.periode.naam)}: ${dag(r.periode.van)} tot en met ${dag(r.periode.tot)}.` }),
      filterbalk(ctx, r.keuzes, r.periode),
      lijst(ctx, { pad: 'rapport/scholen', titel: 'Gebruik per school', zoek: null, uitvoer: 'gebruik', vast: vraagstuk(ctx),
        kolommen: [{ naam: 'School', sorteer: 'naam', cel: (s) => link(s.naam, 'school', s.id) }, { naam: 'Plaats', cel: (s) => s.plaats }, ...[['docenten', 'Actieve docenten'], ['leerlingen', 'Actieve leerlingen'], ['klaargezet', 'Klaargezette lessen'], ['inzendingen', 'Inzendingen'], ['wacht', 'Wacht op nakijken'], ['inlog', 'Ingelogd']].map(([k, naam]) => ({ naam, sorteer: k === 'wacht' ? null : k, rechts: true, cel: (s) => getal(s[k]) })), { naam: 'Plaatsen', rechts: true, cel: (s) => (s.ingekocht ? `${getal(s.bezet)} van ${getal(s.ingekocht)}` : stand('Geen betaald contract', 'rustig')) }],
        leeg: 'Er is geen school in deze selectie.' }),
    ];
  });
})();
