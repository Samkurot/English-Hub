'use strict';

// English Hub: Lights On Quiz, Flag Finder, Above or Below, Letter Rush en Secret Identity.
// Hoe een spel in elkaar zit, staat bovenaan js/spel/basis.js.

(() => {
  const { voeg, p } = Spel;


  // ==================== LIGHTS ON QUIZ ====================
  // Een bord met vier onderwerpen. Achter elk raam zit een vraag. Een raam met een open vraag brandt, een gebruikt raam is donker.

  voeg('quiz-show', {
    teams: [2, 6, 3], tijden: [[0, 15, 30, 60], 30],
    begin(s) { s.geheugen.op = new Set(); },
    beurt(s) {
      const vakken = s.set.vakken, op = s.geheugen.op, alles = vakken.reduce((n, v) => n + v.vragen.length, 0); if (op.size >= alles) { s.einde(); return; }
      const kies = (v, i) => { const [punten, vraag, antwoord, uitleg] = vakken[v].vragen[i], sleutel = `${v}-${i}`, antwoordvak = maak('div', { class: 'goedvak', role: 'status' });
        const geef = (t) => { op.add(sleutel); if (t !== null) s.punt(t, punten, vakken[v].naam); s.volgende(); };
        const na = s.rij(s.knop(`${s.team.naam} heeft het goed: ${punten} punten`, () => geef(s.team.i), 'hoofd', 'vink'), ...s.teamknoppen(`${punten / 2} punten`, (t) => { op.add(sleutel); s.punt(t, punten / 2, vakken[v].naam); s.volgende(); }, { zonder: [s.team.i] }), s.knop('Niemand', () => geef(null)));
        const toonknop = s.knop('Toon het antwoord', () => { s.stopklok(); antwoordvak.replaceChildren(s.en('p', antwoord, 'spelantwoord'), ...(uitleg ? [p(Blad.opmaak(uitleg), { class: 'zacht' })] : [])); toonknop.replaceWith(na); na.querySelector('button').focus(); }, 'hoofd', 'vink');
        s.toon(s.wie('geeft antwoord'), maak('p', { class: 'zacht', lang: 'en' }, `${vakken[v].naam}, ${punten} points`), s.en('h2', vraag, 'spelvraag'), antwoordvak, s.rij(toonknop)); s.startklok(s.tijd); };
      s.toon(s.wie('kiest een raam'), maak('div', { class: 'raambord', style: `--vakken:${vakken.length}` }, ...vakken.map((vak, v) => maak('section', { 'aria-label': vak.naam }, maak('h3', { lang: 'en' }, vak.naam), ...vak.vragen.map(([punten], i) => { const uit = op.has(`${v}-${i}`), el = maak('button', { type: 'button', class: 'raam', 'aria-label': `${vak.naam}, ${punten} punten${uit ? ', al gebruikt' : ''}` }, `${punten}`); el.disabled = uit; el.addEventListener('click', () => kies(v, i)); return el; })))), s.rij(s.knop('Stop de quiz en toon de eindstand', () => s.einde())));
    },
  });


  // ==================== FLAG FINDER ====================

  voeg('flag-finder', {
    teams: [2, 6, 3], rondes: [[2, 3, 4, 6], 3], tijden: [[0, 10, 20, 30], 20], velden: [{ id: 'keuzes', soort: 'vink', naam: 'Laat vier landen zien om uit te kiezen' }],
    beurt(s) {
      const v = s.trek(); if (!v) { s.op(); return; } const [code, land, volk, stad] = v, gehad = new Set(), antwoord = maak('div', { class: 'goedvak', role: 'status' });
      const kaal = (t) => t.replace(/^the /, ''), rij = s.keuze.keuzes ? Reken.hussel([land, ...Reken.hussel(s.set.items.filter((x) => x !== v).map((x) => x[1]), s.kans).slice(0, 3)], s.kans) : [];
      const deel = (naam, tekst, punten) => { const el = s.knop(`${naam}: ${punten} ${punten === 1 ? 'punt' : 'punten'}`, () => { if (gehad.has(naam)) return; gehad.add(naam); s.punt(s.team.i, punten, naam.toLowerCase()); el.disabled = true; el.classList.add('blijf'); }, '', 'vink'); return el; };
      const toon = s.knop('Toon het antwoord', () => { s.stopklok(); antwoord.replaceChildren(maak('dl', { class: 'vlagfeiten', lang: 'en' }, ...[['Country', land], ['A person from here is', volk], ['Capital city', stad]].map(([k, w]) => maak('div', {}, maak('dt', {}, k), maak('dd', {}, w))))); toon.replaceWith(deel('Land goed', land, 2), deel('Nationaliteit goed', volk, 1), deel('Hoofdstad goed', stad, 1), s.knop('Volgend team', () => s.volgende(), 'hoofd', 'pijl')); }, 'hoofd', 'vink');
      s.toon(s.wie(), maak('h2', { lang: 'en' }, 'Which country is this?'), maak('div', { class: 'vlagvlak' }, maak('img', { class: 'vlag', src: `fotos/vlaggen/${code}.svg`, alt: 'Een vlag. De docent kan het antwoord laten zien.', width: '640', height: '480' }), maak('div', {}, ...(rij.length ? [maak('ul', { class: 'opties', lang: 'en' }, ...rij.map((l) => maak('li', {}, kaal(l) === l ? l : `the ${kaal(l)}`)))] : []), maak('p', { lang: 'en', class: 'zacht' }, 'Bonus: What do you call a person from this country? What is the capital?'), antwoord)), s.rij(toon)); s.startklok(s.tijd);
    },
  });


  // ==================== ABOVE OR BELOW ====================
  // Is het volgende getal hoger of lager? Je krijgt een extra punt als je het getal goed zegt in het Engels.

  voeg('above-or-below', {
    teams: [2, 5, 2], rondes: [[2, 3, 4, 5], 4],
    begin(s) { s.geheugen.kaart = s.trek(); },
    beurt(s) {
      const nu = s.geheugen.kaart, straks = s.trek(); if (!straks) { s.op(); s.geheugen.kaart = s.geheugen.kaart ?? s.trek(); return; }
      const kaart = ([vraag, getal, eenheid, noot], dicht) => maak('div', { class: `getalkaart${dicht ? ' dicht' : ''}` }, s.en('p', vraag), maak('p', { class: 'getal' }, dicht ? '?' : getal.toLocaleString('en-GB')), ...(eenheid ? [maak('p', { class: 'zacht', lang: 'en' }, eenheid)] : []), ...(noot && !dicht ? [maak('p', { class: 'zacht', lang: 'en' }, noot)] : []));
      const tweede = maak('div', {}, kaart(straks, true));
      const raad = (hoger) => { const goed = straks[1] > nu[1] === hoger; if (goed) s.punt(s.team.i, 1, 'goed geraden'); tweede.replaceChildren(kaart(straks, false)); s.geheugen.kaart = straks;
        const zeg = s.knop('Zegt het getal goed in het Engels: 1 punt', () => { s.punt(s.team.i, 1, 'getal gezegd'); zeg.disabled = true; zeg.classList.add('blijf'); }, '', 'spreken'); knoppen.replaceChildren(maak('p', { class: goed ? 'uitslag goed' : 'uitslag', role: 'status' }, icoon(goed ? 'vink' : 'sluit'), maak('b', {}, goed ? 'Goed!' : 'Helaas'), ` Het getal is ${straks[1] > nu[1] ? 'hoger' : 'lager'}.`), maak('details', { class: 'foutgeraden' }, maak('summary', {}, 'Zo zeg je het getal'), maak('p', { lang: 'en' }, maak('b', {}, Getal.inWoorden(straks[1])), straks[2] ? ` ${straks[2]}` : '')), s.rij(zeg, s.knop('Volgend team', () => s.volgende(), 'hoofd', 'pijl'))); };
      const knoppen = maak('div', { class: 'getalactie' }, s.rij(s.knop('Above: hoger', () => raad(true), 'hoofd omhoog', 'omhoog'), s.knop('Below: lager', () => raad(false), 'hoofd', 'omlaag')));
      s.toon(s.wie('kiest: hoger of lager?'), maak('div', { class: 'getalvlak' }, kaart(nu, false), tweede), knoppen);
    },
  });


  // ==================== LETTER RUSH ====================
  // Eén letter, vijf categorieën. Een antwoord dat niemand anders heeft, is twee punten waard.

  voeg('letter-rush', {
    teams: [2, 6, 3], rondes: [[1, 2, 3, 4, 5], 3], tijden: [[60, 90, 120, 180], 90], samen: true,
    begin(s) { s.vulStapel(Object.keys(s.set.letters)); },
    beurt(s) {
      const letter = s.trek(); if (!letter) { s.op(); return; } const vakken = s.set.vakken, voorbeelden = s.set.letters[letter];
      const lijst = (met) => maak('ol', { class: 'categorieen', lang: 'en' }, ...vakken.map((v, i) => maak('li', {}, maak('span', {}, v), ...(met ? [' ', maak('b', {}, voorbeelden[i])] : []))));
      const tel = () => { s.stopklok(); const punten = s.teams.map(() => vakken.map(() => 0)), totaal = s.teams.map(() => maak('b', {}, '0'));
        const tabel = maak('table', { class: 'letterstand' }, maak('thead', {}, maak('tr', {}, maak('th', { scope: 'col' }, 'Categorie'), ...s.teams.map((t) => maak('th', { scope: 'col' }, Spel.badge(t.i), ` ${t.naam}`)))), maak('tbody', {}, ...vakken.map((v, i) => maak('tr', {}, maak('th', { scope: 'row', lang: 'en' }, v), ...s.teams.map((t) => { const el = maak('button', { type: 'button' }), zeg = () => { el.textContent = `${punten[t.i][i]}`; el.setAttribute('aria-label', `${t.naam}, ${v}: ${punten[t.i][i]} punten. Klik om te veranderen.`); el.dataset.punten = punten[t.i][i]; totaal[t.i].textContent = `${punten[t.i].reduce((x, y) => x + y, 0)}`; }; zeg(); el.addEventListener('click', () => { punten[t.i][i] = (punten[t.i][i] + 1) % 3; zeg(); }); return maak('td', {}, el); })))), maak('tfoot', {}, maak('tr', {}, maak('th', { scope: 'row' }, 'Samen'), ...totaal.map((b) => maak('td', {}, b)))));
        s.toon(maak('h2', {}, 'Punten tellen, letter ', letter), p('Klik op een vakje: 1 punt als meer teams dit antwoord hebben, 2 punten als alleen dit team het heeft.'), tabel, maak('details', { class: 'foutgeraden' }, maak('summary', {}, 'Voorbeelden van goede antwoorden'), lijst(true)), s.rij(s.knop('Tel deze punten op', () => { const erbij = punten.map((rij) => rij.reduce((x, y) => x + y, 0)); s.doe('Punten van deze letter opgeteld', () => { for (const t of s.teams) t.punten += erbij[t.i]; }, () => { for (const t of s.teams) t.punten -= erbij[t.i]; }); s.nieuweRonde(); }, 'hoofd', 'pijl'))); };
      s.toon(maak('div', { class: 'letterrush' }, maak('p', { class: 'grootletter', lang: 'en' }, letter), maak('div', {}, maak('h2', { lang: 'en' }, 'Write one word for each category'), lijst(false))), s.rij(s.knop('Stop en tel de punten', tel, 'hoofd', 'vink'))); s.startklok(s.tijd, tel);
    },
  });


  // ==================== SECRET IDENTITY ====================
  // Eén leerling heeft een geheime identiteit. De klas stelt ja- en neevragen. We tellen de vragen.

  const HOEVEEL = 20, waarde = (n) => (n <= 8 ? 5 : n <= 14 ? 3 : 1);
  voeg('secret-identity', {
    teams: [2, 6, 2], rondes: [[1, 2, 3], 2], tijden: [[0, 120, 180, 300], 180],
    beurt(s) {
      const w = s.trek(); if (!w) { s.op(); return; } const log = []; let hints = 0;
      const kijk = () => s.toon(maak('p', { class: 'wiebeurt' }, maak('b', {}, 'Alleen de speler kijkt')), maak('p', { class: 'zacht', lang: 'en' }, 'You are'), s.en('p', w[0], 'spelwoord'), maak('ul', { class: 'punten', lang: 'en' }, ...w[1].map((h) => maak('li', {}, h))), s.rij(s.knop('Verberg en begin', vraag, 'hoofd', 'pijl')));
      const klaar = (goed) => { s.stopklok(); const punten = goed ? Math.max(1, waarde(log.length) - hints) : 0; if (punten) s.punt(s.team.i, punten, w[0]); s.toon(s.wie(goed ? `raadt het na ${log.length} ${log.length === 1 ? 'vraag' : 'vragen'}: ${punten} ${punten === 1 ? 'punt' : 'punten'}` : 'heeft het niet geraden'), s.en('p', w[0], 'spelwoord'), s.rij(s.knop('Volgend team', () => s.volgende(), 'hoofd', 'pijl'))); };
      function vraag() {
        const teken = () => { const hintvak = hints ? [maak('p', { lang: 'en' }, 'The secret card says: ', maak('q', {}, w[1].slice(0, hints).join(' ')))] : [];
          s.toon(s.wie('stelt vragen'), maak('ol', { class: 'vraagteller', 'aria-label': `${log.length} van de ${HOEVEEL} vragen gebruikt` }, ...Array.from({ length: HOEVEEL }, (_, i) => maak('li', { class: log[i] ?? '' }, log[i] ? { yes: '✓', no: '✗', sometimes: '~' }[log[i]] : `${i + 1}`))), maak('p', { lang: 'en', class: 'starters' }, 'Are you…?  Do you…?  Can you…?  Have you got…?  Did you…?  Would I find you…?'), ...hintvak,
            p('Wat zegt de speler op deze vraag?', { class: 'zacht' }), s.rij(...[['yes', 'Yes', 'vink'], ['no', 'No', 'sluit'], ['sometimes', 'Sometimes', 'wissel']].map(([soort, naam, beeld]) => s.knop(naam, () => { log.push(soort); if (log.length >= HOEVEEL) klaar(false); else { teken(); [...s.vlak.querySelectorAll('.bknop')].find((k) => k.textContent === naam)?.focus({ preventScroll: true }); } }, '', beeld))),
            s.rij(s.knop('Geraden', () => klaar(true), 'hoofd', 'vink'), ...(hints < w[1].length ? [s.knop('Geef een hint (1 punt minder)', () => { hints += 1; teken(); }, '', 'uitleg')] : []), s.knop('Stop deze beurt', () => klaar(false)))); };
        teken(); s.startklok(s.tijd, () => klaar(false));
      }
      s.toon(s.wie(), maak('h2', {}, 'Kies één speler'), p('De speler krijgt een geheime identiteit. De klas doet even de ogen dicht, of de speler kijkt op jouw scherm.'), maak('p', { class: 'zacht' }, `Punten: tot en met 8 vragen 5 punten, tot en met 14 vragen 3 punten, daarna 1 punt. Na ${HOEVEEL} vragen is het afgelopen.`), s.rij(s.knop('Toon de identiteit', kijk, 'hoofd', 'pijl')));
    },
  });
})();

// Een getal in Engelse woorden, met het Britse "and": 366 is three hundred and sixty-six.
const Getal = (() => {
  const EEN = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TIEN = ' ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const klein = (n) => (n < 20 ? EEN[n] : n < 100 ? TIEN[Math.floor(n / 10)] + (n % 10 ? `-${EEN[n % 10]}` : '') : `${EEN[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${klein(n % 100)}` : ''}`);
  function inWoorden(getal) {
    const heel = Math.floor(getal), rest = String(getal).split('.')[1]; let uit = '';
    if (heel < 1000) uit = klein(heel); else { const duizend = Math.floor(heel / 1000), over = heel % 1000; uit = `${inWoorden(duizend)} thousand${over ? `${over < 100 ? ' and' : ''} ${klein(over)}` : ''}`; }
    return rest ? `${uit} point ${[...rest].map((c) => EEN[Number(c)]).join(' ')}` : uit;
  }
  return { inWoorden };
})();

if (typeof module !== 'undefined') module.exports = Getal;   // voor de tests
