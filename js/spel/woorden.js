'use strict';

// English Hub: de spellen met woorden. Vocabulary Duel, No-Go Words, Hot Seat, Sketch Race, Lighthouse en Five Clues.
// Hoe een spel in elkaar zit, staat bovenaan js/spel/basis.js.

(() => {
  const { voeg, p } = Spel, KLAAR = 4;


  // ==================== VOCABULARY DUEL ====================
  // Twee teams trekken aan een touw. Wie een woord het eerst weet, trekt het touw één stap naar zich toe.

  const touw = (s) => { const plek = s.geheugen.touw ?? 0; return maak('div', { class: 'touw', role: 'img', 'aria-label': plek ? `Het touw staat ${Math.abs(plek)} van de ${KLAAR} stappen bij ${s.teams[plek < 0 ? 0 : 1].naam}` : 'Het touw staat in het midden' }, Spel.badge(0), ...Array.from({ length: KLAAR * 2 + 1 }, (_, i) => maak('i', { class: `${i - KLAAR === plek ? 'knoop' : ''}${i === KLAAR ? ' midden' : ''}`.trim() })), Spel.badge(1)); };
  voeg('vocabulary-duel', {
    teams: [2, 2, 2], rondes: [[1, 2, 3, 5], 3], tijden: [[0, 5, 10, 20], 10], lijst: true, minstens: 8, samen: true,
    velden: [{ id: 'richting', soort: 'keuze', naam: 'Wat staat op het bord?', keuzes: [['nl', 'Het Nederlandse woord'], ['en', 'Het Engelse woord']] }],
    beurt(s) {
      const w = s.trek(); if (!w) { s.op(); return; } const nl = s.keuze.richting === 'nl', antwoord = maak('p', { class: 'kaartachter', lang: nl ? 'en' : 'nl', role: 'status' });
      const trek = (i) => { const eerst = s.geheugen.touw ?? 0; s.doe(`${s.teams[i].naam} trekt het touw`, () => { s.geheugen.touw = eerst + (i ? 1 : -1); }, () => { s.geheugen.touw = eerst; }); if (Math.abs(s.geheugen.touw) < KLAAR) { s.volgende(); return; }
        const nu = s.geheugen.touw; s.doe(`${s.teams[i].naam} wint deze ronde`, () => { s.teams[i].punten += 1; s.geheugen.touw = 0; }, () => { s.teams[i].punten -= 1; s.geheugen.touw = nu; }); s.stopklok(); s.toon(maak('h2', { lang: 'en' }, `${s.teams[i].naam} wins this round!`), p('Het touw gaat terug naar het midden.'), s.rij(s.knop('Volgende ronde', () => s.nieuweRonde(), 'hoofd', 'pijl'))); };
      s.volgende = () => { s.stopklok(); s.beurtnr += 1; this.beurt(s); };   // een ronde stopt hier pas als het touw helemaal bij een team is
      s.toon(touw(s), maak('p', { class: 'spelwoord', lang: nl ? 'nl' : 'en' }, nl ? w[1] : w[0]), antwoord, s.rij(s.knop('Toon het antwoord', (e) => { antwoord.textContent = nl ? w[0] : w[1]; e.currentTarget.disabled = true; }, '', 'vink')), p('Wie wist het als eerste?', { class: 'zacht' }), s.rij(s.teamknoppen('', trek), s.knop('Niemand', () => s.volgende())));
      s.startklok(s.tijd);
    },
    naTerug(s) { const oud = s.vlak.querySelector('.touw'); oud?.replaceWith(touw(s)); },
  });


  // ==================== NO-GO WORDS ====================
  // Eén speler legt een woord uit. Vier woorden mag je niet zeggen. Het eigen team raadt en ziet het bord niet.

  voeg('no-go-words', {
    teams: [2, 5, 2], rondes: [[1, 2, 3, 4], 2], tijden: [[30, 60, 90, 120], 60],
    beurt(s) {
      const gedaan = [];
      s.toon(s.wie(), maak('h2', {}, 'Klaar om uit te leggen?'), maak('ol', { class: 'punten' }, maak('li', {}, 'Eén speler legt uit en kijkt naar het bord.'), maak('li', {}, 'De rest van dit team zit met de rug naar het bord.'), maak('li', {}, 'De andere teams letten op de verboden woorden.')), s.rij(s.knop('Toon het eerste woord', () => { s.startklok(s.tijd, klaar); kaart(); }, 'hoofd', 'pijl')));
      function kaart() {
        const w = s.trek(); if (!w) { klaar(); return; }
        const verder = (soort) => { gedaan.push([w[0], soort]); if (soort === 'goed') s.punt(s.team.i, 1, w[0]); kaart(); };
        s.toon(maak('div', { class: 'nogokaart' }, s.en('p', w[0], 'spelwoord'), maak('p', { class: 'nogokop' }, icoon('sluit'), maak('span', { lang: 'en' }, 'Don’t say')), maak('ul', { lang: 'en' }, ...w[1].map((x) => maak('li', {}, x)))), s.rij(s.knop('Geraden: 1 punt', () => verder('goed'), 'hoofd', 'vink'), s.knop('Verboden woord gezegd', () => verder('fout'), '', 'sluit'), s.knop('Sla over', () => verder('over'), '', 'pijl')));
        s.geheugen.nu = w;
      }
      function klaar() {
        const open = s.geheugen.nu; if (open && !gedaan.some(([w]) => w === open[0])) gedaan.push([open[0], 'tijd']); s.geheugen.nu = null; s.stopklok(); if (!gedaan.length) { s.op(); return; } const naam = { goed: 'Geraden', fout: 'Verboden woord', over: 'Overgeslagen', tijd: 'Net te laat' };
        s.toon(s.wie('is klaar'), maak('h2', {}, `${gedaan.filter(([, w]) => w === 'goed').length} geraden`), maak('ul', { class: 'gedaan' }, ...gedaan.map(([w, hoe]) => maak('li', {}, icoon(hoe === 'goed' ? 'vink' : 'min'), maak('b', { lang: 'en' }, w), ` ${naam[hoe]}`))), s.rij(s.knop('Volgend team', () => s.volgende(), 'hoofd', 'pijl')));
      }
    },
  });


  // ==================== HOT SEAT ====================
  // Eén leerling zit met de rug naar het bord. Het woord staat er pas als de docent zegt dat die leerling het niet kan zien.
  // Na elk woord is het bord vanzelf weer leeg.

  voeg('hot-seat', {
    teams: [2, 6, 2], rondes: [[1, 2, 3, 4, 5], 3], tijden: [[30, 60, 90], 60], lijst: true,
    beurt(s) {
      const w = s.trek(); if (!w) { s.op(); return; } const zeker = maak('input', { type: 'checkbox', id: 'zit-goed', autocomplete: 'off' }), toonknop = s.knop('Toon het woord', () => { if (zeker.checked) open(); }, 'hoofd', 'pijl'); toonknop.disabled = true; toonknop.classList.add('blijf');
      zeker.addEventListener('change', () => { toonknop.disabled = !zeker.checked; });
      s.toon(s.wie(), maak('h2', {}, 'Wie zit er op de hot seat?'), p('Kies één speler. De stoel staat met de rug naar het bord. Kijk ook of het bord niet spiegelt in een raam.'), maak('label', { class: 'vinkje grootvink', for: 'zit-goed' }, zeker, maak('span', {}, 'De rader kan het bord niet zien')), s.rij(toonknop));
      let hint = false;
      function open() {
        const vak = maak('div', { class: 'geheimvak' }), wissel = s.knop('Verberg het woord', () => { const zicht = vak.dataset.dicht !== 'ja'; vak.dataset.dicht = zicht ? 'ja' : ''; teken(); }, '', 'sluit'), hintvak = maak('p', { class: 'hintregel', lang: 'en', role: 'status' });
        const teken = () => { const dicht = vak.dataset.dicht === 'ja'; vak.replaceChildren(...(dicht ? [p('Het woord is verborgen.', { class: 'zacht' })] : [s.en('p', w[0], 'spelwoord'), ...(w[1] ? [maak('p', { class: 'zacht', lang: 'nl' }, w[1])] : [])])); wissel.querySelector('span:last-child').textContent = dicht ? 'Toon het woord weer' : 'Verberg het woord'; }; teken();
        const kaal = w[0].replace(/^(to|the|an?) /i, ''), klaar = (punten) => { if (punten) s.punt(s.team.i, punten, w[0]); vak.replaceChildren(); s.stopklok(); s.toon(s.wie(punten ? 'heeft het geraden' : 'heeft het niet geraden'), p('Het bord is leeg. De rader mag zich omdraaien.'), s.rij(s.knop('Toon het woord aan iedereen', (e) => { e.currentTarget.replaceWith(s.en('p', w[0], 'spelwoord klein')); }, '', 'uitleg'), s.knop('Volgend team', () => s.volgende(), 'hoofd', 'pijl'))); };
        s.toon(s.wie('raadt. De klas legt uit in het Engels'), vak, hintvak, s.rij(s.knop('Geraden', () => klaar(hint ? 1 : 2), 'hoofd', 'vink'), s.knop('Geef een hint (dan 1 punt)', (e) => { hint = true; hintvak.textContent = `Say to the player: “It starts with ${kaal[0].toUpperCase()}. It has ${kaal.replace(/[^\p{L}]/gu, '').length} letters${kaal.includes(' ') ? ` in ${kaal.split(' ').length} words` : ''}.”`; e.currentTarget.disabled = true; }, '', 'uitleg'), wissel, s.knop('Niet geraden', () => klaar(0))));
        s.startklok(s.tijd, () => { vak.dataset.dicht = 'ja'; teken(); });
      }
    },
  });


  // ==================== SKETCH RACE ====================
  // Van elk team komt één tekenaar naar voren. Zij zien het woord een paar seconden. Daarna is het bord weer leeg.

  function tekenvlak() {
    const doek = maak('canvas', { class: 'doek', width: '1200', height: '620', 'aria-label': 'Tekenvlak' }), pen = doek.getContext('2d'); let bezig = false; pen.lineWidth = 7; pen.lineCap = 'round'; pen.lineJoin = 'round'; pen.strokeStyle = '#0c2340';
    const plek = (e) => { const r = doek.getBoundingClientRect(); return [(e.clientX - r.left) * (doek.width / r.width), (e.clientY - r.top) * (doek.height / r.height)]; };
    doek.addEventListener('pointerdown', (e) => { bezig = true; doek.setPointerCapture(e.pointerId); pen.beginPath(); pen.moveTo(...plek(e)); pen.lineTo(...plek(e)); pen.stroke(); });
    doek.addEventListener('pointermove', (e) => { if (!bezig) return; pen.lineTo(...plek(e)); pen.stroke(); }); for (const soort of ['pointerup', 'pointercancel']) doek.addEventListener(soort, () => { bezig = false; });
    return { doek, wis: () => pen.clearRect(0, 0, doek.width, doek.height) };
  }
  voeg('sketch-race', {
    teams: [2, 5, 2], rondes: [[3, 5, 8, 10], 5], tijden: [[30, 60, 90, 120], 60], lijst: true, samen: true,
    velden: [{ id: 'waar', soort: 'keuze', naam: 'Waar tekenen ze?', keuzes: [['papier', 'Elk team op een vel papier of een whiteboard'], ['scherm', 'Op het digibord, één tekenaar voor iedereen']] }],
    beurt(s) {
      const w = s.trek(); if (!w) { s.op(); return; } const scherm = s.keuze.waar === 'scherm';
      const kijk = () => { let nog = 6; const teller = maak('p', { class: 'zacht' }); s.toon(maak('p', { class: 'wiebeurt' }, maak('b', {}, 'Alleen de tekenaars kijken')), s.en('p', w[0], 'spelwoord'), ...(w[1] ? [maak('p', { class: 'zacht', lang: 'nl' }, w[1])] : []), teller, s.rij(s.knop('Verberg nu', () => { clearInterval(tik); teken(); }, 'hoofd', 'sluit')));
        const zeg = () => { teller.textContent = `Het woord verdwijnt over ${nog} seconden.`; }; zeg(); const tik = setInterval(() => { if (!teller.isConnected) { clearInterval(tik); return; } nog -= 1; if (nog <= 0) { clearInterval(tik); teken(); } else zeg(); }, 1000); };
      const teken = () => { const vlak = scherm ? tekenvlak() : null; s.toon(maak('h2', { lang: 'en' }, 'Draw! No letters, no numbers, no talking.'), ...(vlak ? [vlak.doek] : [p('De tekenaars tekenen. Hun eigen team raadt in het Engels.')]), s.rij(...(vlak ? [s.knop('Wis de tekening', vlak.wis, '', 'wis')] : []), s.knop('Laat de tekenaars het woord nog eens zien', kijk), s.knop('Iemand heeft het geraden', klaar, 'hoofd', 'vink'))); s.startklok(s.tijd, klaar); };
      const klaar = () => { s.stopklok(); s.toon(s.en('p', w[0], 'spelwoord'), ...(w[1] ? [maak('p', { class: 'zacht', lang: 'nl' }, w[1])] : []), maak('h2', {}, 'Welk team riep het als eerste?'), s.rij(s.teamknoppen('', (i) => { s.punt(i, 1, w[0]); s.nieuweRonde(); }), s.knop('Niemand', () => s.nieuweRonde()))); };
      s.toon(maak('h2', {}, 'Klaar om te tekenen?'), p(scherm ? 'Eén tekenaar komt naar het bord. Alle teams raden. De klas doet de ogen dicht tot het woord weg is.' : 'Van elk team komt één tekenaar naar voren. De rest doet de ogen dicht tot het woord weg is.'), s.rij(s.knop('Toon het woord zes seconden', kijk, 'hoofd', 'pijl')));
    },
  });


  // ==================== LIGHTHOUSE ====================
  // Raad het woord, letter voor letter. Bij elke letter die er niet in zit, komt er een stuk van de vuurtoren bij.
  // Is de toren af, dan gaat het licht aan en zie je het woord.

  const DELEN = [
    '<path d="M30 226q40-34 90-30t90 30z" fill="#7e8da3"/>', '<path d="M92 200h56l-4-34H96z" fill="#214b82"/>', '<path d="M96 166h48l-4-34h-40z" fill="#fff" stroke="#214b82" stroke-width="3"/>', '<path d="M100 132h40l-4-34h-32z" fill="#214b82"/>', '<path d="M104 98h32l-3-26h-26z" fill="#fff" stroke="#214b82" stroke-width="3"/>',
    '<path d="M96 72h48v-7H96z" fill="#0c2340"/>', '<path d="M106 65V43h28v22z" fill="#cfdcef" stroke="#0c2340" stroke-width="3"/>', '<path d="M100 43h40l-20-20z" fill="#0c2340"/><path d="M134 50l92-20v44l-92-14zM106 50L14 30v44l92-14z" fill="#f4c53b" opacity=".75"/><circle cx="120" cy="54" r="8" fill="#f4c53b"/>',
  ];
  const toren = (n) => { const svg = maak('div', { class: 'toren', role: 'img', 'aria-label': `De vuurtoren: ${n} van de ${DELEN.length} stukken` }); svg.innerHTML = `<svg viewBox="0 0 240 236" aria-hidden="true"><path d="M0 226h240" stroke="#a3c2f0" stroke-width="6"/>${DELEN.slice(0, n).join('')}</svg>`; return svg; };
  const kaal = (l) => l.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
  voeg('word-builder', {
    teams: [1, 5, 2], rondes: [[3, 5, 8, 10], 5], lijst: true, rondenaam: 'Hoeveel woorden?',
    velden: [{ id: 'hint', soort: 'vink', naam: 'Toon het Nederlandse woord als hulp' }],
    begin(s) { const past = (s.set.items ?? []).filter(([w]) => /\p{L}{2}/u.test(w) && w.length <= 26); s.vulStapel(past); },
    beurt(s) {
      const w = s.trek(); if (!w) { s.op(); return; } const woord = w[0].replace(/^to /, ''), nodig = new Set([...kaal(woord)].filter((l) => /[A-Z]/.test(l))), st = { geraden: new Set(), mis: 0, klaar: false };
      const over = () => [...nodig].filter((l) => !st.geraden.has(l)).length, volgendTeam = () => { s.beurtnr += 1; };
      const gok = (l) => {
        if (st.klaar || st.geraden.has(l)) return; const i = s.team.i, keer = [...kaal(woord)].filter((x) => x === l).length, beurt = s.beurtnr;
        s.doe(keer ? `${s.team.naam}: letter ${l}, ${keer} ${keer === 1 ? 'punt' : 'punten'}` : `Geen letter ${l}`, () => { st.geraden.add(l); s.teams[i].punten += keer; if (!keer) st.mis += 1; volgendTeam(); if (!over()) st.klaar = true; if (st.mis >= DELEN.length) { st.klaar = true; st.op = true; } }, () => { st.geraden.delete(l); s.teams[i].punten -= keer; if (!keer) st.mis -= 1; s.beurtnr = beurt; st.klaar = false; st.op = false; });
        teken(l);
      };
      const weet = (i) => { s.doe(`${s.teams[i].naam} raadt het hele woord: 3 punten`, () => { s.teams[i].punten += 3; st.klaar = true; }, () => { s.teams[i].punten -= 3; st.klaar = false; }); teken(); };
      function teken(laatste) {
        const letters = maak('p', { class: 'letterrij', role: 'img', 'aria-label': [...woord].map((l) => (/\p{L}/u.test(l) ? (st.klaar || st.geraden.has(kaal(l)) ? l : 'leeg') : l === ' ' ? 'spatie' : l)).join(', ') }, ...woord.split(' ').map((deel) => maak('span', { class: 'letterwoord' }, ...[...deel].map((l) => (/\p{L}/u.test(l) ? maak('i', { class: st.klaar && !st.geraden.has(kaal(l)) ? 'gemist' : '' }, st.klaar || st.geraden.has(kaal(l)) ? l : '\u00a0') : maak('b', {}, l))))));
        const toetsen = maak('div', { class: 'lettertoetsen', role: 'group', 'aria-label': 'Kies een letter' }, ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => { const op = st.geraden.has(l), el = maak('button', { type: 'button', class: op ? (nodig.has(l) ? 'goed' : 'fout') : '', ...(op && { 'aria-label': `${l}, ${nodig.has(l) ? 'zit in het woord' : 'zit niet in het woord'}` }) }, l); el.disabled = op || st.klaar; el.addEventListener('click', () => gok(l)); return el; }));
        s.toon(maak('div', { class: 'torenvlak' }, toren(st.mis), maak('div', {}, ...(st.klaar ? [maak('h2', { lang: 'en' }, st.op ? 'The light is on. This was the word:' : 'You’ve got it!')] : [s.wie('kiest een letter')]), letters, ...(s.keuze.hint && w[1] ? [maak('p', { class: 'zacht', lang: 'nl' }, w[1])] : []), ...(st.klaar && w[2] ? [s.en('p', w[2])] : []))), ...(st.klaar ? [s.rij(s.knop(s.over() ? 'Volgend woord' : 'Verder', () => s.nieuweRonde(), 'hoofd', 'pijl'))] : [toetsen, s.rij(s.teamknoppen('weet het woord', weet))]));
        if (laatste && !st.klaar) s.vlak.querySelector('.lettertoetsen button:not(:disabled)')?.focus({ preventScroll: true });
      }
      s.geheugen.gok = gok; s.geheugen.teken = () => teken(); teken();
    },
    toets(s, e) { if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); s.geheugen.gok?.(e.key.toUpperCase()); } },
    naTerug(s) { if (s.vlak.querySelector('.torenvlak')) s.geheugen.teken?.(); },
  });


  // ==================== FIVE CLUES ====================
  // Vijf hints, van moeilijk naar makkelijk. Hoe eerder je het weet, hoe meer punten.

  voeg('five-clues', {
    teams: [2, 6, 3], rondes: [[3, 5, 8], 5], rondenaam: 'Hoeveel woorden?', samen: true, tijden: [[0, 10, 20, 30], 20],
    beurt(s) {
      const w = s.trek(); if (!w) { s.op(); return; } let zien = 1; const uit = new Set();   // een team dat fout raadt, wacht tot de volgende hint
      const klaar = (kop) => { s.stopklok(); s.toon(maak('h2', {}, kop), s.en('p', w[0], 'spelwoord'), maak('ol', { class: 'hints', lang: 'en' }, ...w[1].map((h) => maak('li', {}, h))), s.rij(s.knop('Volgend woord', () => s.nieuweRonde(), 'hoofd', 'pijl'))); };
      const teken = () => { const waard = 6 - zien;
        s.toon(maak('p', { class: 'wiebeurt' }, maak('b', {}, `Nu ${waard} ${waard === 1 ? 'punt' : 'punten'} waard`)), maak('ol', { class: 'hints', lang: 'en' }, ...w[1].slice(0, zien).map((h) => maak('li', {}, h))),
          s.rij(...(zien < 5 ? [s.knop('Volgende hint', () => { zien += 1; uit.clear(); teken(); s.startklok(s.tijd); }, 'hoofd', 'pijl')] : [s.knop('Toon het woord', () => klaar('Niemand wist het'), 'hoofd', 'vink')])), p('Welk team raadt het goed?', { class: 'zacht' }), s.rij(s.teamknoppen('goed', (i) => { s.punt(i, waard, w[0]); klaar(`${s.teams[i].naam} weet het!`); }, { zonder: [...uit] })),
          maak('details', { class: 'foutgeraden' }, maak('summary', {}, 'Een team raadt fout'), p('Dat team wacht tot de volgende hint.', { class: 'zacht' }), s.rij(s.teamknoppen('wacht', (i) => { uit.add(i); teken(); }, { zonder: [...uit] })))); };
      teken(); s.startklok(s.tijd);
    },
  });
})();
