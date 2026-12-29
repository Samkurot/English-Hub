'use strict';

// English Hub: maakt van één activiteit (activiteiten/<soort>/<naam>.json) een les.
//
// Starters, invallessen, projecten, landen, examentraining en nog meer hebben allemaal dezelfde vorm.
// Dit bestand leest die vorm. De lespagina, het digibord, de lesplanner en het papier gebruiken dus dezelfde inhoud.
// Hoe je zelf een activiteit toevoegt, staat in hulp/activiteit-toevoegen.md.
//
//   Blad.maak(activiteit, { tijd, hulp })   geeft de les terug zoals js/lesinhoud.js die nodig heeft
//   tijd    welke route: het aantal minuten. Zonder keuze pakken we de eerste route.
//   hulp    support, standard of challenge. Dit gaat over steun bij de taak, niet over het ERK-niveau.
//
// Staat er in een activiteit een stukje dat we niet kennen? Dan slaan we het over. Tekst wordt nooit als code uitgevoerd.

const Blad = (() => {
  const HULP = { support: 'Met extra steun', standard: 'Gewone opdracht', challenge: 'Met verdieping' };
  // Op papier staat een neutraal woord. Een leerling hoeft niet te zien dat het blad "makkelijker" is.
  const VERSIE = { support: 'Versie 1', standard: 'Versie 2', challenge: 'Versie 3' };

  const isEen = (x, veld) => x !== null && typeof x === 'object' && Object.hasOwn(x, veld);
  const el = (soort, kenmerken, ...kinderen) => maak(soort, kenmerken, ...kinderen.flat(9));
  // *woord* wordt vet
  // Een rij streepjes ___ wordt een invulplek. Op papier is die breed genoeg om in te schrijven. Meer dan acht streepjes: ruimte voor een paar woorden.
  const metGat = (tekst) => tekst.split(/(_{3,})/).filter(Boolean).map((deel) => (/^_{3,}$/.test(deel) ? el('span', { class: deel.length > 8 ? 'invulgat lang' : 'invulgat' }, deel) : deel));
  const opmaak = (tekst) => String(tekst).split(/(\*[^*\n]+\*)/).filter(Boolean).flatMap((deel) => (/^\*[^*]+\*$/.test(deel) ? [el('b', {}, ...metGat(deel.slice(1, -1)))] : metGat(deel)));
  // Een regel is gewone tekst, of { nl: "..." } voor een regel in het Nederlands
  const regel = (x) => (isEen(x, 'nl') ? el('span', { lang: 'nl', class: 'bijnl' }, opmaak(x.nl)) : Array.isArray(x) ? [el('span', {}, opmaak(x[0])), ...(x[1] ? [el('span', { lang: 'nl', class: 'bijnl' }, opmaak(x[1]))] : [])] : opmaak(x));
  const lijnen = (n) => el('div', { class: 'schrijflijnen', 'aria-hidden': 'true' }, Array.from({ length: Math.min(40, n) }, () => el('i', {})));

  // Elk soort stukje heeft hier een eigen regel
  const STUKJES = {
    kop: (x) => el('h4', {}, regel(x.kop)),
    nl: (x) => el('p', { lang: 'nl', class: 'bijnl' }, opmaak(x.nl)),
    groot: (x) => el('p', { class: 'groot' }, regel(x.groot)),
    lijst: (x) => el('ul', { class: 'punten' }, x.lijst.map((r) => el('li', {}, regel(r)))),
    stappen: (x) => el('ol', { class: 'punten' }, x.stappen.map((r) => el('li', {}, regel(r)))),
    abc: (x) => el('ol', { class: 'keuzes-abc' }, x.abc.map((r) => el('li', {}, regel(r)))),
    keuzes: (x) => el('ul', { class: 'opties' }, x.keuzes.map((r) => el('li', {}, regel(r)))),
    woorden: (x) => el('dl', { class: 'woordlijst' }, x.woorden.map(([en, nl, voorbeeld]) => el('div', {}, el('dt', {}, en), el('dd', {}, el('span', { lang: 'nl' }, nl), voorbeeld ? [' ', el('span', { class: 'zacht', lang: 'en' }, voorbeeld)] : [])))),
    // Woorden met alles erbij: betekenis, een voorbeeldzin en waar je op let. naam is de kop van de regel met de betekenis.
    begrippen: (x) => el('dl', { class: 'begrippen' }, x.begrippen.rijen.map(([en, nl, bij, vb, let_]) => el('div', {}, el('dt', { lang: 'en' }, en), el('dd', { lang: 'nl', class: 'bnl' }, nl), bij ? el('dd', { lang: 'en' }, el('span', { class: 'zacht' }, `${x.begrippen.naam}: `), opmaak(bij)) : [], vb ? el('dd', { lang: 'en', class: 'bvb' }, opmaak(vb)) : [], let_ ? el('dd', { lang: 'nl', class: 'blet' }, opmaak(let_)) : []))),
    tabel: (x) => el('div', { class: 'tabelvak' }, el('table', { class: `bladtabel${x.tabel.rijen.length < 8 ? ' klein' : ''}` }, x.tabel.kop ? el('thead', {}, el('tr', {}, x.tabel.kop.map((k, i) => el('th', { scope: 'col', ...(i && x.tabel.rijen.every((r) => r[i] === '\u00a0' || r[i] === '') && !x.tabel.rijen.every((r) => r[0] === '\u00a0' || r[0] === '') && { class: 'leegkolom' }) }, regel(k))))) : [], el('tbody', {}, x.tabel.rijen.map((rij) => el('tr', {}, rij.map((c, i) => (i || !x.tabel.kop || x.tabel.rijkop === false ? el('td', c === '\u00a0' || c === '' ? { class: 'leeg' } : {}, regel(c)) : el('th', { scope: 'row' }, regel(c))))))))),
    vak: (x) => el('div', { class: 'bronvak' }, x.vak.kop ? el('h4', {}, regel(x.vak.kop)) : [], stukjes(x.vak.inhoud)),
    rollen: (x) => el('div', { class: 'rollen' }, x.rollen.map((rol) => el('section', { class: 'rol' }, el('h4', {}, regel(rol.naam)), stukjes(rol.inhoud)))),
    tekst: (x) => el('article', { class: 'bladtekst', lang: x.tekst.taal ?? 'en' }, x.tekst.kop ? el('h4', {}, x.tekst.kop) : [], x.tekst.genre ? el('p', { class: 'zacht' }, x.tekst.genre) : [], el('ol', { class: `alineas${x.tekst.alineas.length < 2 ? ' enkel' : ''}` }, x.tekst.alineas.map((a) => el('li', {}, opmaak(a)))), x.tekst.noot ? el('p', { class: 'zacht', lang: 'nl' }, x.tekst.noot) : []),
    gedicht: (x) => el('div', { class: 'gedicht', lang: 'en' }, x.gedicht.map((couplet) => el('p', {}, couplet.flatMap((r, i) => (i ? [el('br', {}), ...opmaak(r)] : opmaak(r)))))),
    citaat: (x) => el('blockquote', { class: 'model' }, [x.citaat].flat().map((r) => el('p', {}, opmaak(r)))),
    schrijf: (x) => lijnen(x.schrijf),
    // Schrijflijnen die alleen op papier staan. Op het digibord en op de pagina zie je ze niet.
    oppapier: (x) => { const vak = lijnen(x.oppapier); vak.classList.add('opblad'); return vak; },
    invul: (x) => el('div', { class: 'invullen' }, x.invul.map((r) => el('p', {}, el('span', {}, regel(r)), el('i', { 'aria-hidden': 'true' })))),
    beeld: (x) => el('figure', { class: 'bladbeeld' }, el('img', { src: x.beeld.adres, alt: x.beeld.alt }), x.beeld.bij ? el('figcaption', {}, regel(x.beeld.bij)) : []),
    // Steeds een ander voorbeeld. Welke er klaarstaat, hangt af van de dag. Zo is het morgen vanzelf een andere.
    wissel: (x) => {
      const lijst = x.wissel.lijst, vak = el('div', { class: 'wisselinhoud', 'aria-live': 'polite' }), hulp = hulpNu; let nu = dagnummer() % lijst.length;
      const toonNu = () => vak.replaceChildren(...teken(lijst[nu], hulp)), knop = el('button', { type: 'button', class: 'knop lijn geenprint' }, el('span', { class: 'i i-wissel', 'aria-hidden': 'true' }), x.wissel.knop ?? 'Another one');
      knop.addEventListener('click', () => { nu = (nu + 1) % lijst.length; toonNu(); }); toonNu();
      // Met papier: true staan alle voorbeelden op het blad. Dat is nodig als de klas ze naast elkaar moet leggen.
      if (x.wissel.papier) return el('div', { class: 'wisselvak' }, el('div', { class: 'geenprint' }, vak, knop), el('div', { class: 'alleenprint', 'aria-hidden': 'true' }, lijst.map((r) => el('div', {}, teken(r, hulp)))));
      return el('div', { class: 'wisselvak' }, vak, lijst.length > 1 ? knop : []);
    },
    // Iets wat de docent zelf laat zien. Het staat pas op de pagina als je klikt, en nooit op papier.
    toon: (x) => {
      const vak = el('div', { class: 'toonvak geenprint' }), hulp = hulpNu, tekst = x.toon.knop ?? 'Show the answer', knop = el('button', { type: 'button', class: 'knop lijn geenprint', 'aria-expanded': 'false' }, tekst);
      knop.addEventListener('click', () => { const open = knop.getAttribute('aria-expanded') !== 'true'; knop.setAttribute('aria-expanded', String(open)); knop.textContent = open ? 'Hide it' : tekst; vak.replaceChildren(...(open ? teken(x.toon.inhoud, hulp) : [])); });
      return el('div', { class: 'toongeheel geenprint' }, knop, vak);
    },
    // Eén regel tegelijk. Op papier staan ze er allemaal.
    stapvoorstap: (x) => {
      const rijen = x.stapvoorstap.lijst.map((r, i) => el('li', i ? { hidden: '' } : {}, regel(r))), knop = el('button', { type: 'button', class: 'knop geenprint' }, x.stapvoorstap.knop ?? 'Next');
      knop.addEventListener('click', () => { const volgende = rijen.find((r) => r.hidden); if (volgende) volgende.hidden = false; if (!rijen.some((r) => r.hidden)) knop.hidden = true; });
      return el('div', { class: 'stapvoorstap' }, el('ol', { class: 'punten', 'aria-live': 'polite' }, rijen), rijen.length > 1 ? knop : []);
    },
    // Kaartjes om uit te knippen: [[kop, uitleg of een rijtje], ...]
    kaartjes: (x) => el('div', { class: 'knipkaartjes' }, x.kaartjes.map(([kop, bij]) => el('div', {}, el('b', {}, kop), Array.isArray(bij) ? el('ul', {}, bij.map((r) => el('li', {}, opmaak(r)))) : bij ? el('span', {}, opmaak(bij)) : []))),
    vakjes: (x) => el('ul', { class: 'afvinken' }, x.vakjes.map((r) => el('li', {}, el('i', { 'aria-hidden': 'true' }), el('span', {}, regel(r))))),
  };
  // De hoeveelste dag het is, in Nederland. Voor de keuze van vandaag.
  const dagnummer = (nu = new Date()) => { const [j, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(nu).split('-').map(Number); return Date.UTC(j, m - 1, d) / 864e5; };
  let hulpNu = 'standard';
  const stukje = (x) => {
    if (typeof x === 'string') return [el('p', {}, opmaak(x))];
    for (const h of Object.keys(HULP)) if (isEen(x, h)) return h === hulpNu ? stukjes(x[h]) : [];
    const soort = x && Object.keys(STUKJES).find((s) => isEen(x, s));
    return soort ? [STUKJES[soort](x)] : [];
  };
  const stukjes = (lijst = []) => [lijst].flat().flatMap(stukje);
  // Het tekenen gebeurt pas als je een blok opent. Daarom geven we de gekozen steun elke keer mee.
  const teken = (lijst, hulp) => { const eerder = hulpNu; hulpNu = hulp; try { return stukjes(lijst); } finally { hulpNu = eerder; } };

  // Staat er in deze activiteit iets voor extra steun of verdieping?
  const heeft = (x, veld) => (Array.isArray(x) ? x.some((y) => heeft(y, veld)) : x !== null && typeof x === 'object' ? Object.hasOwn(x, veld) || Object.values(x).some((y) => heeft(y, veld)) : false);
  const hulpsoorten = (a) => (heeft(a, 'support') || heeft(a, 'challenge') ? Object.keys(HULP).filter((h) => h === 'standard' || heeft(a, h)) : []);

  // Alle routes. Een activiteit met alleen "stappen" heeft één route. Een project heeft "lessen": dan is elke les een eigen route,
  // en kies je welke les je ziet (1, 2, 3 of "alles").
  const duur = (stappen) => stappen.reduce((som, s) => som + (s.min ?? 0), 0);
  const kiesLes = (a, wens) => (wens === 'alles' ? 'alles' : a.lessen?.[Number(wens) - 1] ? Number(wens) : 1);
  function routes(a, wens) {
    if (a.lessen) {
      const nr = kiesLes(a, wens), rij = a.lessen.map((l, i) => ({ ...l, nr: i + 1 })).filter((l) => nr === 'alles' || l.nr === nr);
      return [{ naam: '', minuten: rij.reduce((som, l) => som + duur(l.stappen), 0), nodig: a.nodig, stappen: rij.flatMap((l) => l.stappen.map((s, i) => (i ? s : { ...s, les: { nr: l.nr, naam: l.naam, product: l.product, controle: l.controle } }))) }];
    }
    const rij = a.routes ?? [{ stappen: a.stappen ?? [] }];
    return rij.map((r) => ({ naam: r.naam ?? '', stappen: r.stappen, minuten: duur(r.stappen) || a.minuten?.[0] || 0, nodig: r.nodig }));
  }
  function kiesRoute(alle, tijd) {
    const wens = Number(tijd);
    return alle.find((r) => r.minuten === wens) ?? alle[0];
  }

  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  // Het goede antwoord bij een keuzevraag staat er als letter in. Op het blad willen we ook de woorden zien.
  const antwoordtekst = (v) => (v.keuzes && /^[A-Z](, ?[A-Z])*$/.test(v.antwoord) ? v.antwoord.split(/, ?/).map((l) => `${l} · ${v.keuzes[LETTERS.indexOf(l)]}`).join('  ') : [v.antwoord].flat().join(' / '));

  function maakBlok(sleutel, b, hulp, { naam, eerste } = {}) {
    const taal = b.taal ?? 'en', kop = b.kop ?? naam ?? '', basis = { sleutel, naam: naam ?? b.naam ?? kop, kop: opmaak(kop), kopnaam: kop.replace(/\*/g, ''), taal: b.koptaal ?? taal, stoftaal: taal, apart: b.apart };   // apart: op papier een eigen bladzijde, zoals bij een rolkaart
    const uit = [];
    if (b.inhoud) uit.push({ ...basis, soort: 'uitleg', eerste, maak: () => teken(b.inhoud, hulp) });
    if (b.vragen) {
      const vragen = b.vragen.filter((v) => !v.voor || v.voor === hulp);
      uit.push({ ...basis, naam: b.inhoud ? `${basis.naam}: vragen` : basis.naam, soort: 'vragen', sets: 1, perScherm: b.perScherm ?? 4, compact: b.compact, toonwoord: b.toonwoord, punten: vragen.reduce((som, v) => som + (v.punten ?? 0), 0),
        opdrachttaal: isEen(b.opdracht, 'nl') ? 'nl' : taal, opdracht: () => (b.opdracht ? opmaak(isEen(b.opdracht, 'nl') ? b.opdracht.nl : b.opdracht) : []),
        vragen: () => vragen.map((v, i) => ({ nr: v.nr ?? i + 1, open: Boolean(v.open), punten: v.punten, ruimte: !v.keuzes && !v.schrijf && !/_{3}/.test(v.vraag ?? ''),   // ruimte: op papier hoort hier een schrijflijn
          maak: () => [...(v.vraag ? [el('p', { class: 'zin' }, regel(v.vraag))] : []), ...(v.beeld ? [STUKJES.beeld(v)] : []), ...(v.nl ? [el('p', { class: 'bijnl', lang: 'nl' }, opmaak(v.nl))] : []), ...(v.keuzes ? [el('ol', { class: 'keuzes-abc' }, v.keuzes.map((k) => el('li', {}, opmaak(k))))] : []), ...(v.schrijf ? [lijnen(v.schrijf)] : []), ...(v.punten ? [el('p', { class: 'vraagpunten', lang: 'nl' }, `${v.punten} ${v.punten === 1 ? 'punt' : 'punten'}`)] : [])],
          ...(v.antwoord !== undefined && { antwoord: () => [el('b', { lang: v.antwoordtaal ?? 'en' }, antwoordtekst(v))], uitleg: () => [...(v.ook ? ['Ook goed: ', el('b', { lang: 'en' }, [v.ook].flat().join(' / ').replace(/\.$/, '')), /[?!…]$/.test([v.ook].flat().at(-1)) ? ' ' : '. '] : []), ...opmaak(v.uitleg ?? '')] }) })) });
    }
    return uit;
  }

  // ---------- Spellen ----------
  // De kaartjes van een spel staan één keer in het bestand, onder "spel". Het spel gebruikt ze op het digibord.
  // Hier maken we er blokken van. Zo staan dezelfde kaartjes ook op de lespagina en op papier.
  const SPELBLAD = {
    quiz: (s) => ({ vragen: s.vakken.flatMap((v) => v.vragen.map(([punten, vraag, antwoord, uitleg]) => ({ vraag: `*${v.naam}, ${punten}.* ${vraag}`, antwoord, uitleg }))) }),
    woorden: (s) => (s.items ? { inhoud: [{ kaartjes: s.items }] } : null),
    zinnen: (s) => ({ opdracht: 'Right or wrong?', vragen: s.items.map(([zin, beter, uitleg]) => ({ vraag: zin, antwoord: beter ? `Wrong. ${beter}` : 'Right.', uitleg })) }),
    hints: (s) => ({ inhoud: [{ kaartjes: s.items }] }),
    letters: (s) => ({ inhoud: ['Write one word for each category. Every word starts with the same letter.', { tabel: { kop: ['Letter', ...s.vakken], rijen: Array.from({ length: 5 }, () => ['\u00a0', ...s.vakken.map(() => '\u00a0')]) } }], sleutel: { kop: ['Letter', ...s.vakken], rijen: Object.entries(s.letters).map(([l, rij]) => [l, ...rij]) } }),
    taken: (s) => ({ vragen: s.items.map((t) => ({ vraag: `*${t.tijd} seconds.* ${t.opdracht}`, antwoord: [t.model].flat().join(' '), open: true, uitleg: t.telt })) }),
    vlaggen: (s) => ({ opdracht: 'Which country is this? What do you call a person from here? What is the capital?', compact: true, vragen: s.items.map(([code, land, volk, stad]) => ({ beeld: { adres: `fotos/vlaggen/${code}.svg`, alt: 'Een vlag' }, antwoord: `${land}, ${volk}, ${stad}` })) }),
    getallen: (s) => ({ inhoud: [{ kaartjes: s.items.map(([vraag, getal, eenheid, noot]) => [vraag, `*${getal.toLocaleString('en-GB')}* ${[eenheid, noot].filter(Boolean).join('. ')}`]) }] }),
    sloten: (s) => ({ inhoud: [{ kop: s.titel }, ...s.verhaal, ...s.sloten.flatMap((x, i) => [{ kop: `Lock ${i + 1}: ${x.naam}` }, ...x.inhoud, `*${x.vraag}*`, { invul: ['Answer:'] }]), { kop: 'The door' }, `*${s.deur.vraag}*`, { invul: ['Code:'] }], sleutel: { kop: ['Lock', 'Answer', 'Number', 'Hints'], rijen: [...s.sloten.map((x, i) => [`${i + 1}. ${x.naam}`, x.antwoord[0], x.cijfer, x.hints.join(' ')]), ['The door', s.deur.code, '', s.deur.hints.join(' ')]] } }),
    rad: (s) => ({ inhoud: [s.opdracht, { kaartjes: s.items.map((t) => [t]) }] }),
  };
  function vul(a) {
    if (!a.spel || a.blokken?.regels) return a;
    const blokken = { regels: { kop: 'How to play', inhoud: [{ stappen: a.spel.regels }] }, ...a.blokken }, nakijken = [...(a.nakijken ?? [])], namen = [];
    a.spel.sets.forEach((s, i) => { const b = SPELBLAD[a.spel.vorm]?.(s); if (!b) return; const { sleutel, ...rest } = b; blokken[`set-${i}`] = { kop: s.titel ?? a.titel, naam: s.naam, ...rest }; namen.push(`set-${i}`); if (sleutel) nakijken.push({ kop: `Antwoorden, ${s.naam}`, inhoud: [{ tabel: sleutel }] }); });
    return { ...a, blokken, nakijken, stappen: a.stappen.map((s) => (s.blok === 'spel' ? { ...s, blok: namen } : s)) };
  }

  function maakLes(ruw, { tijd, hulp: wens, les: lesnr } = {}) {
    const a = vul(ruw);
    const soorten = hulpsoorten(a), hulp = soorten.includes(wens) ? wens : 'standard', alle = routes(a, lesnr), route = kiesRoute(alle, tijd), inStap = a.lessen ?? alle, gebruikt = new Set(), blokken = [];
    // Elke stap zet zijn eigen blokken klaar. Zo volgt het digibord de tijdlijn van de docent.
    for (const [i, stap] of route.stappen.entries()) {
      const bij = { stap: i, stapnaam: stap.kop, seconden: (stap.min ?? 0) * 60 }, begin = blokken.length;
      if (stap.klas) blokken.push(...maakBlok(`stap-${i}`, { kop: stap.klaskop ?? stap.kop, koptaal: stap.klaskop ? a.taal ?? 'en' : 'nl', taal: a.taal ?? 'en', inhoud: [stap.klas].flat() }, hulp, { naam: stap.kop }));
      for (const sleutel of [stap.blok ?? []].flat()) if (a.blokken?.[sleutel]) { gebruikt.add(sleutel); blokken.push(...maakBlok(sleutel, a.blokken[sleutel], hulp, { naam: a.blokken[sleutel].naam ?? stap.kop })); }
      for (const blok of blokken.slice(begin)) Object.assign(blok, bij);
    }
    // Wat in geen enkele stap zit, staat achteraan. Bij een korte route laten we het weg.
    if (route === alle[0]) for (const [sleutel, b] of Object.entries(a.blokken ?? {})) if (!inStap.some((r) => r.stappen.some((s) => [s.blok ?? []].flat().includes(sleutel)))) blokken.push(...maakBlok(sleutel, b, hulp, { naam: b.naam ?? b.kop }));
    if (blokken[0]) blokken[0].eerste = true;
    // Komt een blok in twee stappen terug? Dan staat het twee keer op het digibord, maar één keer op de pagina en op papier.
    blokken.forEach((b, i) => { if (blokken.findIndex((c) => c.sleutel === b.sleutel && c.soort === b.soort) < i) b.herhaling = true; });
    const punten = blokken.reduce((som, b) => som + (b.herhaling ? 0 : b.punten ?? 0), 0) || a.rubricpunten || 0;   // bij een project tellen de punten van de rubric
    return {
      doelen: a.doelen ?? [], product: a.product, voorkennis: a.voorkennis, nodig: route.nodig ?? a.nodig ?? [], letop: a.letop, noot: a.noot, bron: a.bron,
      stappen: route.stappen, tijdlijn: true, routes: alle.map((r) => ({ minuten: r.minuten, naam: r.naam })), minuten: route.minuten, hulp, hulpsoorten: soorten, hulpnaam: HULP, versienaam: VERSIE, punten,
      ...(a.lessen && { lessen: a.lessen.map((l, i) => ({ nr: i + 1, naam: l.naam })), lesnr: kiesLes(a, lesnr) }),
      snelle: a.snelle, drietal: a.drietal, korter: a.korter,
      blokken, nakijken: (a.nakijken ?? []).map((n) => ({ kop: n.kop, maak: () => teken(n.inhoud, hulp) })),
    };
  }

  return { maak: maakLes, vul, routes, dagnummer, hulpsoorten, heeft, teken, opmaak, HULP, VERSIE };
})();

if (typeof module !== 'undefined') module.exports = Blad;   // voor hulp/materiaal-lijst.js en de tests
