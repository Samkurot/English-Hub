'use strict';

// English Hub: wat alle spellen samen gebruiken (spel.html?spel=...).
//
//   Spel.voeg('five-clues', { beurt(s) { ... } })
//
// Elk spel heeft een eigen bestand met regels en kaartjes: activiteiten/spel/<naam>.json. De spelregels in code staan in
// js/spel/woorden.js, js/spel/kennis.js en js/spel/samen.js. Dit bestand regelt de rest: teams, punten, ongedaan maken,
// rondes, de klok, regels, een voorbeeldronde, volledig scherm, stoppen en opnieuw beginnen.
//
// Een spel mag dit instellen:
//   teams   [minst, meest, gewoon]     of null als er geen teams zijn
//   rondes  [[1, 2, 3], 2]             de keuzes en de gewone keuze. In een ronde is elk team één keer aan de beurt.
//   tijden  [[0, 30, 60], 60]          seconden per beurt. 0 is zonder klok.
//   lijst   true                       de docent mag een eigen woordenlijst kiezen
//   velden  [...]                      extra keuzes, zoals in js/tools/basis.js
//
// Namen van teams en eigen woorden op het rad blijven in dit scherm. We bewaren ze niet en ze komen niet in het adres.

const Spel = (() => {
  const register = new Map(), voeg = (id, spel) => register.set(id, spel), { p, knop } = Tools;
  const NAMEN = ['Team 1', 'Team 2', 'Team 3', 'Team 4', 'Team 5', 'Team 6'], keuzelijst = (id, naam, keuzes, waarde) => Tools.maakVeld({ id, soort: 'keuze', naam, keuzes, waarde: `${waarde}` });
  const tijdnaam = (n) => (n ? (n % 60 ? `${n} seconden` : `${n / 60} ${n === 60 ? 'minuut' : 'minuten'}`) : 'Zonder klok');
  const woordItems = (l) => l.woorden.map(([en, nl, vb]) => [en, nl, vb]);


  // ==================== HET BEGINSCHERM ====================

  async function toonBegin(doos, a, spel, id) {
    const adres = new URLSearchParams(location.search), sets = a.spel.sets, lijstId = spel.lijst ? adres.get('lijst') : null, velden = {};
    const eigen = spel.lijst ? Woordenlijst.alles() : [], vaste = spel.lijst ? (await haal('materiaal.json')).filter((x) => x.soort === 'woorden') : [];
    const setkeuzes = [...sets.map((s, i) => [`set-${i}`, s.naam]), ...eigen.map((l) => [`lijst-${l.id}`, `Mijn lijst: ${l.naam}`]), ...vaste.map((x) => [`lijst-${x.id.replace('woorden/', '')}`, `Woordenlijst: ${x.titel}`])];
    const wens = lijstId && setkeuzes.some(([w]) => w === `lijst-${lijstId}`) ? `lijst-${lijstId}` : 'set-0';
    velden.set = keuzelijst('set', spel.lijst ? 'Moeilijkheid of woordenlijst' : 'Moeilijkheid', setkeuzes, wens);
    const [minst, meest, gewoon] = spel.teams ?? [0, 0, 0], namen = maak('div', { class: 'teamnamen' });
    if (spel.teams) velden.teams = keuzelijst('teams', 'Hoeveel teams?', Array.from({ length: meest - minst + 1 }, (_, i) => [`${minst + i}`, `${minst + i}`]), gewoon);
    if (spel.rondes) velden.rondes = keuzelijst('rondes', spel.rondenaam ?? 'Hoeveel rondes?', spel.rondes[0].map((n) => [`${n}`, `${n}`]), spel.rondes[1]);
    if (spel.tijden) velden.tijd = keuzelijst('tijd', 'Tijd per beurt', spel.tijden[0].map((n) => [`${n}`, tijdnaam(n)]), spel.tijden[1]);
    for (const v of spel.velden ?? []) velden[v.id] = Tools.maakVeld(v);
    if (spel.tijden || spel.klok) velden.geluid = Tools.maakVeld({ id: 'geluid', soort: 'vink', naam: 'Een kort geluid als de tijd om is' });
    const zetNamen = () => { const n = Number(velden.teams?.geef() ?? 0), oud = [...namen.querySelectorAll('input')].map((i) => i.value); namen.replaceChildren(...Array.from({ length: n }, (_, i) => { const invoer = maak('input', { type: 'text', maxlength: '24', autocomplete: 'off', 'aria-label': `Naam van team ${i + 1}` }); invoer.value = oud[i] ?? NAMEN[i]; return maak('div', { class: 'teamveld' }, badge(i), invoer); })); };
    velden.teams?.element.addEventListener('change', zetNamen); zetNamen();

    const melding = p('', { class: 'toolfout', role: 'alert', hidden: '' }), verander = () => spel.verander?.(Object.fromEntries(Object.entries(velden).map(([k, v]) => [k, v.geef()])), velden);
    const vorm = maak('form', { class: 'kaart toolvorm', novalidate: '' }, maak('h2', {}, 'Instellen'), velden.set.doos, ...(spel.lijst ? [maak('a', { class: 'link', href: 'woordenlijst.html?nieuw' }, 'Maak eerst een eigen woordenlijst', icoon('pijl'))] : []), maak('div', { class: 'veldrij' }, ...['teams', 'rondes', 'tijd'].filter((k) => velden[k]).map((k) => velden[k].doos)),
      ...(spel.teams ? [maak('fieldset', { class: 'teamvak' }, maak('legend', {}, 'Namen van de teams'), namen)] : []), ...(spel.velden ?? []).map((v) => velden[v.id].doos), ...(velden.geluid ? [velden.geluid.doos] : []), melding, maak('div', { class: 'knoppen' }, maak('button', { type: 'submit', class: 'knop groot' }, icoon('spel'), 'Start het spel')));
    vorm.addEventListener('change', verander); verander();
    vorm.addEventListener('submit', async (e) => {
      e.preventDefault(); const w = Object.fromEntries(Object.entries(velden).map(([k, v]) => [k, v.geef()])); let set = sets[Number(w.set.slice(4))];
      if (w.set.startsWith('lijst-') || set?.lijst) { const l = await Tools.haalLijst(w.set.startsWith('lijst-') ? w.set.slice(6) : set.lijst); if (!l) { melding.textContent = 'Deze woordenlijst staat niet meer in deze browser.'; melding.hidden = false; return; } set = { naam: l.naam, items: woordItems(l) }; }
      const fout = spel.keur?.(w, set) ?? (spel.lijst && set.items.length < (spel.minstens ?? 5) ? `Deze lijst heeft ${set.items.length} ${set.items.length === 1 ? 'woord' : 'woorden'}. Voor dit spel heb je er minstens ${spel.minstens ?? 5} nodig.` : null);
      if (fout) { melding.textContent = fout; melding.hidden = false; return; }
      melding.hidden = true; speel(doos, a, spel, id, { ...w, set, namen: [...namen.querySelectorAll('input')].map((i, n) => i.value.trim() || NAMEN[n]) });
    });

    // Kom je uit Mijn les? Dan staat hier de weg terug, en de knop naar het volgende onderdeel.
    const tussenin = (kop, rij) => maak('p', { class: 'speltussen' }, maak('b', {}, `${kop}: `), ...rij.flatMap((d, i) => [i ? ', ' : '', d.adres ? maak('a', { href: d.adres, ...(d.taal && { lang: d.taal }) }, d.naam) : d.naam, ` (${d.min} min)`]));
    const mijn = adres.get('mijnles'), verder = mijn ? await Materiaal.hierna(mijn) : null;
    doos.replaceChildren(maak('a', { class: 'link terug', href: mijn ? 'mijn-les.html' : 'spellen.html' }, icoon('pijl'), mijn ? 'Terug naar mijn les' : 'Alle spellen'), ...(verder?.adres ? [maak('a', { class: 'link spelverder', href: verder.adres }, 'Naar het volgende onderdeel van je les', icoon('pijl'))] : []),
      ...(verder?.vooraf.length ? [tussenin('Voor dit spel', verder.vooraf)] : []), ...(verder?.tussen.length ? [tussenin('Na dit spel', verder.tussen)] : []), maak('div', { class: 'paginakop' }, maak('p', { class: 'matkop' }, ...a.niveaus.map((n) => maak('span', { class: 'niveau' }, n))), maak('h1', { lang: 'en' }, a.titel), p(a.zin)),
      maak('div', { class: 'spelbegin' }, vorm, maak('div', { class: 'spelinfo' }, maak('section', { class: 'kaart' }, maak('h2', {}, 'Zo werkt het'), maak('ol', { class: 'punten' }, ...a.spel.uitleg.map((r) => maak('li', {}, ...Blad.opmaak(r)))), maak('details', { class: 'spelregels' }, maak('summary', {}, 'De regels in het Engels, voor de klas'), maak('ol', { class: 'punten', lang: 'en' }, ...a.spel.regels.map((r) => maak('li', {}, ...Blad.opmaak(r)))))), maakVoorbeeld(a.spel.voorbeeld), maak('p', {}, maak('a', { class: 'link', href: `materiaal.html?id=spel/${id}` }, 'Voorbereiden, printen en antwoorden', icoon('pijl'))))));
  }

  // Een voorbeeldronde, stap voor stap. Zo ziet de klas wat er gaat gebeuren.
  function maakVoorbeeld(stappen) {
    let nu = 0; const tekst = maak('div', { class: 'voorbeeldstap', 'aria-live': 'polite', lang: 'en' }), stand = p('', { class: 'zacht' }), terug = knop('Vorige', 'pijl', () => { nu -= 1; toon(); }, 'knop lijn terugpijl'), verder = knop('Volgende', 'pijl', () => { nu += 1; toon(); }, 'knop lijn');
    const toon = () => { const [wie, wat] = stappen[nu]; tekst.replaceChildren(maak('b', {}, wie), maak('p', {}, ...Blad.opmaak(wat))); stand.textContent = `Stap ${nu + 1} van ${stappen.length}`; terug.disabled = nu === 0; verder.disabled = nu === stappen.length - 1; }; toon();
    return maak('section', { class: 'kaart voorbeeldronde' }, maak('h2', {}, 'Een voorbeeldronde'), tekst, maak('div', { class: 'knoppen klein' }, terug, verder, stand));
  }


  // ==================== HET SPEELVELD ====================

  const badge = (i) => maak('span', { class: `teambadge team${i + 1}`, 'aria-hidden': 'true' }, `${i + 1}`);

  function speel(doos, a, spel, id, keuze) {
    const kans = Reken.toeval(Reken.nieuwZaad()), teams = keuze.namen.map((naam, i) => ({ naam, i, punten: 0 })), tijd = Number(keuze.tijd ?? 0), rondes = Number(keuze.rondes ?? 0), stapel = [];
    let stapelkaart = Reken.hussel(keuze.set.items ?? [], kans), afgelopen = false;
    const vlak = maak('div', { class: 'bvlak speelvlak', tabindex: '-1' }), rondevak = maak('p', { class: 'bteller' }), melding = maak('p', { class: 'verborgen', role: 'status' }), bord = maak('ul', { class: 'scorebord', 'aria-label': 'De stand' });
    let bijTijd = null; const klok = Klok.maak(tijd || 60, { geluid: Boolean(keuze.geluid), klaar: () => { s.meld('De tijd is om.'); bijTijd?.(); } }); klok.element.hidden = true;
    const balkknop = (tekst, beeld, doe) => { const el = maak('button', { type: 'button', class: 'bknop' }, icoon(beeld), maak('span', {}, tekst)); el.addEventListener('click', doe); return el; };

    const s = {
      a, keuze, set: keuze.set, teams, vlak, klok, tijd, kans, id, beurtnr: 0, ronde: 1, geheugen: {},
      get team() { return teams[s.beurtnr % teams.length]; },
      meld: (t) => { melding.textContent = ''; setTimeout(() => { melding.textContent = t; }, 30); },
      // Laat iets nieuws zien op het bord. Het eerste kopje krijgt de aandacht, ook voor wie met het toetsenbord werkt.
      toon: (...kinderen) => { vlak.replaceChildren(maak('div', { class: 'bbinnen spelinhoud' }, ...kinderen.flat(9))); vlak.scrollTop = 0; if (!vlak.contains(document.activeElement)) vlak.focus({ preventScroll: true }); },
      knop: (tekst, doe, stijl = '', beeld) => { const el = maak('button', { type: 'button', class: `bknop ${stijl}`.trim() }, ...(beeld ? [icoon(beeld)] : []), maak('span', {}, tekst)); el.addEventListener('click', doe); return el; },
      rij: (...knoppen) => maak('div', { class: 'spelknoppen' }, ...knoppen.flat().filter(Boolean)),
      wie: (tekst = 'is aan de beurt') => maak('p', { class: 'wiebeurt' }, badge(s.team.i), maak('b', {}, s.team.naam), ` ${tekst}`),
      en: (soort, tekst, klas = '') => maak(soort, { lang: 'en', ...(klas && { class: klas }) }, ...Blad.opmaak(tekst)),
      // Een kaartje pakken. Elk kaartje komt één keer.
      trek: () => stapelkaart.shift(), over: () => stapelkaart.length, legTerug: (x) => { stapelkaart.push(x); }, vulStapel: (rij = keuze.set.items) => { stapelkaart = Reken.hussel(rij, kans); },
      // Punten geven. Elke verandering kun je met de knop bovenaan ongedaan maken.
      punt: (i, n, wat = '') => { if (!n) return; s.doe(`${teams[i].naam}: ${n > 0 ? '+' : ''}${n}${wat ? `, ${wat}` : ''}`, () => { teams[i].punten += n; }, () => { teams[i].punten -= n; }); },
      doe: (naam, doen, terug) => { doen(); stapel.push({ naam, terug }); if (stapel.length > 200) stapel.shift(); toonStand(); s.meld(`${naam}.`); },
      // Een knop per team
      teamknoppen: (tekst, doe, { zonder = [] } = {}) => teams.filter((t) => !zonder.includes(t.i)).map((t) => { const el = maak('button', { type: 'button', class: 'bknop teamknop' }, badge(t.i), maak('span', {}, tekst ? `${t.naam}: ${tekst}` : t.naam)); el.addEventListener('click', () => doe(t.i)); return el; }),
      startklok: (seconden, klaar, { meteen = true } = {}) => { bijTijd = klaar ?? null; if (!seconden) { klok.element.hidden = true; return; } klok.zet(seconden); klok.element.hidden = false; if (meteen) klok.start(); },
      stopklok: () => { bijTijd = null; klok.stop(); klok.element.hidden = true; },
      volgende: () => { s.stopklok(); s.beurtnr += 1; if (teams.length && s.beurtnr % teams.length === 0) { if (rondes && s.ronde >= rondes) { s.beurtnr -= 1; s.einde(); return; } s.ronde += 1; } toonStand(); spel.beurt(s); },
      nieuweRonde: () => { s.stopklok(); if (rondes && s.ronde >= rondes) { s.einde(); return; } s.ronde += 1; s.beurtnr += 1; toonStand(); spel.beurt(s); },
      op: () => { s.stopklok(); s.toon(maak('h2', {}, 'Alle kaartjes zijn gebruikt'), p('Wil je met dezelfde kaartjes verder? Dan komen ze in een andere volgorde terug.'), s.rij(s.knop('Verder met dezelfde kaartjes', () => { s.vulStapel(); spel.beurt(s); }), s.knop('Naar de eindstand', () => s.einde(), 'hoofd', 'pijl'))); },
      einde: () => { s.stopklok(); afgelopen = true; toonStand(); const top = Math.max(...teams.map((t) => t.punten)), eersten = teams.filter((t) => t.punten === top), rij = [...teams].sort((x, y) => y.punten - x.punten);
        s.toon(maak('h2', { lang: 'en' }, teams.length < 2 ? 'Well done!' : eersten.length > 1 ? 'It’s a draw!' : `${eersten[0].naam} wins!`), maak('ol', { class: 'eindstand' }, ...rij.map((t) => maak('li', {}, badge(t.i), maak('span', {}, t.naam), maak('b', {}, `${t.punten}`)))), ...(spel.slot?.(s) ?? []), s.rij(s.knop('Speel nog een keer', () => opnieuw(false), 'hoofd', 'spel'), s.knop('Andere instellingen', () => stop(false)))); },
    };

    function toonStand() {
      rondevak.textContent = afgelopen ? 'Eindstand' : rondes ? `Ronde ${s.ronde} van ${rondes}` : ''; ongedaan.disabled = !stapel.length; ongedaan.title = stapel.length ? `Haal terug: ${stapel.at(-1).naam}` : '';
      bord.replaceChildren(...teams.map((t) => { const min = maak('button', { type: 'button', class: 'scoreknop', 'aria-label': `Eén punt eraf bij ${t.naam}` }, icoon('min')), plus = maak('button', { type: 'button', class: 'scoreknop', 'aria-label': `Eén punt erbij voor ${t.naam}` }, icoon('plus')); min.addEventListener('click', () => { s.punt(t.i, -1, 'met de hand'); bord.children[t.i].querySelector('button').focus(); }); plus.addEventListener('click', () => { s.punt(t.i, 1, 'met de hand'); bord.children[t.i].querySelectorAll('button')[1].focus(); });
        const aan = !afgelopen && !spel.samen && s.team === t; return maak('li', { class: `${aan ? 'aan' : ''}` }, badge(t.i), maak('span', { class: 'scorenaam' }, t.naam, ...(aan ? [maak('span', { class: 'verborgen' }, ' (aan de beurt)')] : []), ...(spel.bijteam ? [maak('span', { class: 'zacht' }, spel.bijteam(s, t))] : [])), min, maak('b', { class: 'scorepunten' }, `${t.punten}`), plus); }));
      bord.hidden = !teams.length;
    }
    const ongedaan = balkknop('Ongedaan maken', 'ongedaan', () => { const laatste = stapel.pop(); if (!laatste) return; laatste.terug(); toonStand(); s.meld(`Teruggehaald: ${laatste.naam}.`); spel.naTerug?.(s); });
    const opnieuw = (vraag = true) => { if (vraag && !window.confirm('Weet je zeker dat je opnieuw wilt beginnen? Alle punten gaan weg.')) return; klok.stop(); speel(doos, a, spel, id, keuze); };
    const stop = (vraag = true) => { if (vraag && !afgelopen && !window.confirm('Weet je zeker dat je wilt stoppen? De stand wordt niet bewaard.')) return; klok.stop(); document.removeEventListener('keydown', toets); if (document.fullscreenElement) document.exitFullscreen(); document.body.classList.remove('speelt'); toonBegin(doos, a, spel, id).then(() => { scrollTo(0, 0); doos.querySelector('h1')?.focus?.(); }); };
    const regels = maak('dialog', { class: 'regelvak', 'aria-label': 'De regels' }, maak('h2', { lang: 'en' }, 'The rules'), maak('ol', { class: 'punten', lang: 'en' }, ...a.spel.regels.map((r) => maak('li', {}, ...Blad.opmaak(r)))), maak('h3', {}, 'Voor de docent'), maak('ol', { class: 'punten' }, ...a.spel.uitleg.map((r) => maak('li', {}, ...Blad.opmaak(r)))), s.knop('Sluit', () => regels.close(), 'hoofd'));
    const vol = balkknop('Volledig scherm', 'scherm', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); });
    const toets = (e) => { if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input, select, textarea') || regels.open || !vlak.isConnected) return; spel.toets?.(s, e); };
    document.removeEventListener('keydown', speel.toets); speel.toets = toets; document.addEventListener('keydown', toets);

    document.body.classList.add('speelt');
    doos.replaceChildren(maak('div', { class: 'speelveld' }, maak('header', { class: 'bbalk' }, maak('h1', { class: 'bnaam', lang: 'en' }, a.titel), rondevak, klok.element, balkknop('Regels', 'uitleg', () => regels.showModal()), ongedaan, balkknop('Nieuw spel', 'wissel', () => opnieuw(true)), vol, balkknop('Stop', 'sluit', () => stop(true))), vlak, maak('footer', { class: 'scorevoet' }, bord, melding), regels));
    toonStand(); spel.begin?.(s); toonStand(); spel.beurt(s); vlak.focus({ preventScroll: true });
  }


  // ==================== START ====================

  async function start(doos) {
    const id = new URLSearchParams(location.search).get('spel') ?? '', spel = register.get(id);
    if (!spel) { vindbaar(); doos.replaceChildren(maak('h1', {}, 'Dit spel bestaat niet'), p('Misschien is de link niet compleet.'), maak('a', { class: 'knop', href: 'spellen.html' }, 'Bekijk alle spellen')); return; }
    const a = await haal(`activiteiten/spel/${id}.json`); document.title = `${a.titel} - English Hub`; vindbaar(`materiaal.html?id=spel/${id}`, `${a.titel}. ${a.zin}`); await toonBegin(doos, a, spel, id);
  }
  return { voeg, start, register, badge, p };
})();
