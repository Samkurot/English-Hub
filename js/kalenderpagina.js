'use strict';

// English Hub: de pagina Kalender (kalender.html). Je bladert per maand, of kiest een maand in het jaaroverzicht.

(async () => {
  const { MAANDEN, SCHOOLJAAR } = Kalender, vind = (id) => document.getElementById(id), hoofd = (t) => t[0].toUpperCase() + t.slice(1), taal = (naam) => (/ in de /.test(naam) ? 'nl' : 'en');
  const wens = Number(new URLSearchParams(location.search).get('maand')), nu = Kalender.vandaag(), dezeMaand = Number(nu.slice(5, 7));
  let maand = SCHOOLJAAR.includes(wens) ? wens : dezeMaand, alles = [];
  const naast = (stap) => SCHOOLJAAR[(SCHOOLJAAR.indexOf(maand) + stap + 12) % 12];

  function toonThema(t) {
    const w = Kalender.wanneer(t, nu), rijen = Kalender.lessenVan(t, alles);
    return maak('section', { class: 'kaart thema' }, maak('div', { class: 'themakop' }, maak('h3', { lang: taal(t.naam) }, t.naam), maak('p', { class: `wanneer ${t.soort}` }, icoon(t.soort === 'maand' ? 'kalender' : t.soort === 'vast' ? 'vink' : 'wissel'), maak('b', {}, w.naam), ...(w.tekst ? [` ${w.tekst}`] : []))),
      maak('p', {}, t.uitleg, ...(t.bron ? [' ', maak('a', { href: t.bron[1], rel: 'noopener' }, `Kijk op ${t.bron[0]}`), '.'] : []), ...(t.nagekeken ? [maak('span', { class: 'zacht' }, ` Nagekeken op ${t.nagekeken}.`)] : [])),
      maak('ul', { class: 'themalessen' }, ...rijen.map(({ reeks, lessen: [x, ...meer] }) => maak('li', {}, maak('div', {}, reeks ? maak('b', { lang: 'en' }, x.titel) : maak('a', { href: Materiaal.pagina(x), lang: 'en' }, x.titel), maak('span', { class: 'zacht' }, [Materiaal.SOORTEN[x.soort] ?? 'Les', Materiaal.tijd(x)].filter(Boolean).join(' · '))),
        reeks ? maak('span', { class: 'themaniveaus', role: 'group', 'aria-label': 'Kies een niveau' }, ...[x, ...meer].map((y) => maak('a', { class: 'niveauknop', href: Materiaal.pagina(y), 'aria-label': `${x.titel}, niveau ${y.niveaus.join(', ')}` }, y.niveaus.join(', ')))) : maak('span', { class: 'themaniveaus' }, ...x.niveaus.map((n) => maak('span', { class: 'niveau' }, n)), Materiaal.toevoegknop(x))))),
      ...(t.meer ? [maak('p', {}, maak('a', { href: t.meer[0] }, t.meer[1]))] : []));
  }
  function toon({ stil = false } = {}) {
    const themas = KALENDER.filter((t) => t.maand === maand).sort((a, b) => (a.dag ?? 0) - (b.dag ?? 0));
    vind('maandkop').textContent = hoofd(MAANDEN[maand]); vind('maandnu').hidden = maand !== dezeMaand;
    for (const [id, stap] of [['vorige', -1], ['volgende', 1]]) { const naam = hoofd(MAANDEN[naast(stap)]); vind(id).querySelector('span:not(.i)').textContent = naam; vind(id).setAttribute('aria-label', `${stap < 0 ? 'Vorige' : 'Volgende'} maand: ${naam}`); }
    vind('themas').replaceChildren(...themas.map(toonThema));
    for (const k of vind('jaar').querySelectorAll('button')) k.setAttribute('aria-pressed', `${Number(k.value) === maand}`);
    if (!stil) { const adres = new URL(location.href); adres.searchParams.set('maand', maand); history.replaceState(null, '', adres); }
  }
  vind('jaar').replaceChildren(...SCHOOLJAAR.map((m) => { const k = maak('button', { type: 'button', value: m }, maak('b', {}, hoofd(MAANDEN[m]), ...(m === dezeMaand ? [maak('span', { class: 'nu' }, 'nu')] : [])), ...KALENDER.filter((t) => t.maand === m).map((t) => maak('span', { lang: taal(t.naam) }, t.naam))); k.addEventListener('click', () => { maand = m; toon(); vind('maandkop').scrollIntoView({ block: 'center' }); vind('maandkop').focus({ preventScroll: true }); }); return maak('li', {}, k); }));
  for (const [id, stap] of [['vorige', -1], ['volgende', 1]]) vind(id).addEventListener('click', () => { maand = naast(stap); toon(); });
  try { alles = await Materiaal.laad(); vind('laden').hidden = true; vind('kalendervlak').hidden = false; toon({ stil: true }); } catch { vind('laden').replaceChildren(maak('p', {}, 'De kalender kon niet laden. Laad de pagina opnieuw.')); }
})();
