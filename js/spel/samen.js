'use strict';

// English Hub: Sentence Auction, Team Relay, The Locked Library en Round the Wheel.
// Hoe een spel in elkaar zit, staat bovenaan js/spel/basis.js.

(() => {
  const { voeg, p } = Spel, geld = (n) => `£${n}`;


  // ==================== SENTENCE AUCTION ====================
  // Teams bieden op zinnen. Een goede zin is een punt waard. Een foute zin kost alleen geld.
  // Een team kan nooit meer bieden dan het heeft, en een bod is altijd hoger dan het vorige bod.

  const STAP = 10;
  voeg('sentence-auction', {
    teams: [2, 6, 3], tijden: [[0, 20, 30, 60], 30], samen: true, bijteam: (s, t) => geld(s.geheugen.geld?.[t.i] ?? 0),
    velden: [{ id: 'budget', soort: 'keuze', naam: 'Hoeveel geld krijgt elk team?', keuzes: [['200', '£200'], ['300', '£300'], ['500', '£500']] }, { id: 'aantal', soort: 'keuze', naam: 'Hoeveel zinnen?', keuzes: [['6', '6 zinnen'], ['8', '8 zinnen'], ['12', '12 zinnen']], waarde: '8' }],
    begin(s) { s.geheugen.geld = s.teams.map(() => Number(s.keuze.budget)); s.geheugen.nr = 0; s.geheugen.gekocht = []; },
    beurt(s) {
      const g = s.geheugen; if (g.nr >= Number(s.keuze.aantal)) { s.einde(); return; } const z = s.trek(); if (!z) { s.einde(); return; } g.nr += 1; let bod = null; const eerder = []; const [zin, beter, uitleg] = z;
      const waarde = () => (bod ? bod.bedrag : 0), mag = (i, erbij) => g.geld[i] >= waarde() + erbij && bod?.i !== i, bied = (i, erbij) => { eerder.push(bod); bod = { i, bedrag: waarde() + erbij }; s.meld(`${s.teams[i].naam} biedt ${geld(bod.bedrag)}.`); teken(); };
      function teken() {
        const rij = s.teams.map((t) => maak('li', { class: bod?.i === t.i ? 'hoogste' : '' }, Spel.badge(t.i), maak('span', {}, maak('b', {}, t.naam), ` heeft ${geld(g.geld[t.i])}`), ...[STAP, 50].map((n) => { const el = s.knop(`Bied ${geld(waarde() + n)}`, () => bied(t.i, n), 'klein blijf'); el.disabled = !mag(t.i, n); el.setAttribute('aria-label', `${t.naam} biedt ${geld(waarde() + n)}`); return el; })));
        s.toon(maak('p', { class: 'zacht' }, `Zin ${g.nr} van ${s.keuze.aantal}`), s.en('p', zin, 'spelzin'), maak('p', { class: 'hoogstebod', role: 'status' }, ...(bod ? ['Hoogste bod: ', maak('b', {}, geld(bod.bedrag)), ` van ${s.teams[bod.i].naam}`] : ['Nog geen bod. Is deze zin goed of fout?'])), maak('ul', { class: 'biedlijst' }, ...rij),
          s.rij(s.knop(bod ? `Verkocht aan ${s.teams[bod.i].naam}` : 'Niemand biedt', verkoop, 'hoofd', 'vink'), ...(eerder.length ? [s.knop('Haal het laatste bod terug', () => { bod = eerder.pop(); teken(); }, '', 'ongedaan')] : []))); }
      function verkoop() {
        s.stopklok(); const b = bod, goed = !beter; if (b) s.doe(`${s.teams[b.i].naam} koopt een ${goed ? 'goede' : 'foute'} zin voor ${geld(b.bedrag)}`, () => { g.geld[b.i] -= b.bedrag; if (goed) s.teams[b.i].punten += 1; g.gekocht.push([zin, b.i, goed]); }, () => { g.geld[b.i] += b.bedrag; if (goed) s.teams[b.i].punten -= 1; g.gekocht.pop(); });
        const bonus = goed || !b ? [] : [s.knop(`${s.teams[b.i].naam} verbetert de zin: ${geld(STAP * 2)} terug`, (e) => { e.currentTarget.disabled = true; e.currentTarget.classList.add('blijf'); s.doe(`${s.teams[b.i].naam} krijgt ${geld(STAP * 2)} terug`, () => { g.geld[b.i] += STAP * 2; }, () => { g.geld[b.i] -= STAP * 2; }); verbeter.hidden = false; }, '', 'schrijven')];
        const verbeter = maak('div', { class: 'goedvak' }, ...(beter ? [s.en('p', beter, 'spelantwoord')] : []), ...(uitleg ? [p(Blad.opmaak(uitleg), { class: 'zacht' })] : [])); verbeter.hidden = !goed;
        s.toon(maak('p', { class: goed ? 'uitslag goed' : 'uitslag' }, icoon(goed ? 'vink' : 'sluit'), maak('b', {}, goed ? 'Deze zin is goed' : 'Deze zin is fout')), s.en('p', zin, 'spelzin'), ...(b ? [p(goed ? `${s.teams[b.i].naam} krijgt een punt.` : `${s.teams[b.i].naam} krijgt geen punt. Kan het team de zin verbeteren?`)] : [p('Niemand kocht deze zin.')]), verbeter, s.rij(...bonus, ...(goed ? [] : [s.knop('Toon de goede zin', () => { verbeter.hidden = false; }, '', 'vink')]), s.knop(g.nr >= Number(s.keuze.aantal) ? 'Naar de eindstand' : 'Volgende zin', () => { s.beurtnr += 1; this.beurt(s); }, 'hoofd', 'pijl')));
      }
      verkoop = verkoop.bind(this); teken(); s.startklok(s.tijd);
    },
    slot(s) { const top = Math.max(...s.teams.map((t) => t.punten)), gelijk = s.teams.filter((t) => t.punten === top); if (gelijk.length < 2) return []; const rijk = Math.max(...gelijk.map((t) => s.geheugen.geld[t.i])), eerst = gelijk.filter((t) => s.geheugen.geld[t.i] === rijk); return [p(eerst.length === 1 ? `Gelijk aantal goede zinnen. ${eerst[0].naam} heeft het meeste geld over (${geld(rijk)}) en wint.` : `Ook het geld is gelijk: ${geld(rijk)}.`)]; },
  });


  // ==================== TEAM RELAY ====================
  // Korte opdrachten voor het hele team: zeggen, schrijven, denken of doen. Alle teams doen dezelfde opdracht tegelijk.

  const SOORT = { say: ['Say it', 'spreken'], write: ['Write it', 'schrijven'], think: ['Think', 'uitleg'], move: ['Move', 'groep'] };
  voeg('team-relay', {
    teams: [2, 6, 4], rondes: [[3, 4, 5, 6, 8], 5], rondenaam: 'Hoeveel opdrachten?', samen: true, klok: true,
    beurt(s) {
      const t = s.trek(); if (!t) { s.op(); return; } const [naam, beeld] = SOORT[t.soort];
      const tel = () => { s.stopklok(); const punten = s.teams.map(() => 0), lijst = maak('ul', { class: 'biedlijst' }, ...s.teams.map((team) => maak('li', {}, Spel.badge(team.i), maak('b', {}, team.naam), maak('span', { class: 'puntkeuze', role: 'group', 'aria-label': `Punten voor ${team.naam}` }, ...Array.from({ length: t.max + 1 }, (_, n) => { const el = maak('button', { type: 'button', 'aria-pressed': String(n === 0) }, `${n}`); el.addEventListener('click', () => { punten[team.i] = n; for (const x of el.parentElement.children) x.setAttribute('aria-pressed', String(x === el)); }); return el; })))));
        s.toon(maak('h2', {}, 'Hoeveel punten krijgt elk team?'), p(Blad.opmaak(t.telt)), ...(t.model ? [maak('details', { class: 'foutgeraden' }, maak('summary', {}, 'Voorbeelden van een goed antwoord'), ...[t.model].flat().map((m) => maak('p', { lang: 'en' }, ...Blad.opmaak(m))))] : []), lijst, s.rij(s.knop('Tel op en ga verder', () => { s.doe('Punten van deze opdracht opgeteld', () => { for (const x of s.teams) x.punten += punten[x.i]; }, () => { for (const x of s.teams) x.punten -= punten[x.i]; }); s.nieuweRonde(); }, 'hoofd', 'pijl'))); };
      s.toon(maak('p', { class: 'taaksoort' }, icoon(beeld), maak('b', { lang: 'en' }, naam), maak('span', { class: 'zacht' }, `${t.tijd} seconden`)), s.en('h2', t.opdracht, 'spelvraag'), ...(t.bij ? [maak('div', { class: 'lesstof', lang: 'en' }, ...Blad.teken([t.bij].flat(), 'standard'))] : []), s.rij(s.knop('Start de tijd', (e) => { e.currentTarget.remove(); s.startklok(t.tijd, tel); }, 'hoofd', 'klok'), s.knop('Klaar: geef punten', tel, '', 'vink')));
    },
  });


  // ==================== THE LOCKED LIBRARY ====================
  // Vijf sloten in een vaste volgorde. Elk slot geeft een cijfer. De vijf cijfers samen openen de deur.

  voeg('locked-library', {
    klok: true, velden: [{ id: 'minuten', soort: 'keuze', naam: 'Hoeveel tijd krijgt de klas?', keuzes: [['20', '20 minuten'], ['25', '25 minuten'], ['30', '30 minuten'], ['0', 'Zonder klok']] }],
    begin(s) { Object.assign(s.geheugen, { slot: 0, hints: 0, cijfers: [], begin: Date.now() }); s.vulStapel([]); },
    beurt(s) {
      const { set, geheugen: g } = s, stand = () => maak('ol', { class: 'sloten', 'aria-label': 'De sloten' }, ...set.sloten.map((x, i) => maak('li', { class: i < g.slot ? 'open' : i === g.slot ? 'nu' : '' }, maak('span', { class: 'slotnaam' }, `${i + 1}`), maak('b', {}, i < g.slot ? `${x.cijfer}` : '?'))));
      const vraagvak = (goed, ja, plaats = 'Type your answer') => { const invoer = maak('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: '80', 'aria-label': 'Het antwoord van de klas', placeholder: plaats, lang: 'en' }), melding = maak('p', { class: 'slotmelding', role: 'status' }), vorm = maak('form', { class: 'slotvorm' }, invoer, maak('button', { type: 'submit', class: 'bknop hoofd' }, 'Open the lock')); vorm.addEventListener('submit', (e) => { e.preventDefault(); if (!invoer.value.trim()) { melding.textContent = 'Type first, then open the lock.'; return; } if (Reken.klopt(invoer.value, goed)) ja(); else { melding.textContent = 'The lock doesn’t open. Look again.'; invoer.select(); } }); return [vorm, melding]; };
      const hintdeel = (hints, oplossing, over) => { let n = 0; const vak = maak('div', { class: 'hintvak', role: 'status' }), hint = s.knop('Geef een hint', () => { n += 1; g.hints += 1; vak.append(maak('p', { lang: 'en' }, maak('b', {}, `Hint ${n}: `), ...Blad.opmaak(hints[n - 1]))); if (n >= hints.length) hint.replaceWith(los); }, '', 'uitleg'), los = s.knop('Toon de oplossing', () => { g.hints += 1; vak.append(maak('p', { lang: 'en' }, maak('b', {}, 'Answer: '), oplossing)); los.replaceWith(s.knop('Ga door naar het volgende slot', over, 'hoofd', 'pijl')); }, '', 'vink'); return [vak, s.rij(hint)]; };
      const slot = () => { const x = set.sloten[g.slot], open = () => { g.slot += 1; s.toon(stand(), maak('p', { class: 'uitslag goed' }, icoon('vink'), maak('b', { lang: 'en' }, 'Click! The lock is open.')), s.en('p', x.gevonden), maak('p', { class: 'grootletter' }, `${x.cijfer}`), s.rij(s.knop(g.slot < set.sloten.length ? 'Volgend slot' : 'Naar de deur', () => (g.slot < set.sloten.length ? slot() : deur()), 'hoofd', 'pijl'))); };
        s.toon(stand(), maak('h2', { lang: 'en' }, `Lock ${g.slot + 1}: ${x.naam}`), maak('div', { class: 'lesstof', lang: 'en' }, ...Blad.teken(x.inhoud, 'standard')), s.en('p', x.vraag, 'slotvraag'), ...vraagvak(x.antwoord, open), ...hintdeel(x.hints, x.antwoord[0], open)); };
      const deur = () => { s.toon(stand(), maak('h2', { lang: 'en' }, 'The door'), s.en('p', set.deur.vraag, 'slotvraag'), ...vraagvak([set.deur.code], vrij, 'Five numbers'), ...hintdeel(set.deur.hints, set.deur.code, vrij)); };
      const vrij = () => { const min = Math.max(1, Math.round((Date.now() - g.begin) / 60000)); s.stopklok(); s.toon(maak('h2', { lang: 'en' }, 'You are free!'), s.en('p', set.einde), maak('p', {}, `De code was ${set.deur.code}. De klas had ${min} ${min === 1 ? 'minuut' : 'minuten'} nodig en gebruikte ${g.hints} ${g.hints === 1 ? 'hint' : 'hints'}.`), s.rij(s.knop('Klaar', () => s.einde(), 'hoofd', 'vink'))); };
      s.toon(maak('h2', { lang: 'en' }, set.titel), ...set.verhaal.map((t) => s.en('p', t)), s.rij(s.knop('Begin', () => { g.begin = Date.now(); const n = Number(s.keuze.minuten); if (n) s.startklok(n * 60, () => s.meld('De tijd is om. Je mag gewoon doorgaan.')); slot(); }, 'hoofd', 'pijl')));
    },
  });


  // ==================== ROUND THE WHEEL ====================
  // Een rad met opdrachten, vraagwoorden, nummers of je eigen woorden.

  const KLEUR = ['#e5edfa', '#cfeee4', '#fdf1d7', '#f1eafb'], punt = (hoek, r) => [150 + r * Math.sin(hoek), 150 - r * Math.cos(hoek)].map((n) => n.toFixed(2));
  function rad(items) {
    const n = items.length, deel = (Math.PI * 2) / n, kort = (t) => (t.length > 20 ? `${t.slice(0, 19)}…` : t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const vakken = items.map((t, i) => { const a = i * deel, b = a + deel, m = ((a + deel / 2) * 180) / Math.PI, kleur = KLEUR[n % KLEUR.length === 1 && i === n - 1 ? 2 : i % KLEUR.length]; return `${n === 1 ? `<circle cx="150" cy="150" r="140" fill="${kleur}" stroke="#7e8da3"/>` : `<path d="M150 150L${punt(a, 140)}A140 140 0 ${deel > Math.PI ? 1 : 0} 1 ${punt(b, 140)}Z" fill="${kleur}" stroke="#7e8da3"/>`}<text transform="rotate(${m} 150 150) translate(150 18) rotate(${m < 180 ? -90 : 90})"${m < 180 ? ' text-anchor="end"' : ''} dominant-baseline="middle" font-size="${n > 20 ? 8 : 10}">${kort(t)}</text>`; }).join('');
    const el = maak('div', { class: 'radvak', 'aria-hidden': 'true' }); el.innerHTML = `<svg viewBox="0 0 300 300"><g class="rad">${vakken}<circle cx="150" cy="150" r="14" fill="#0c2340"/></g></svg><i class="radpijl"></i>`; return el;
  }
  const eigenWoorden = (t) => [...new Set(String(t ?? '').split(/[\n;]/).map((x) => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 40);
  voeg('round-the-wheel', {
    teams: [1, 6, 2], tijden: [[0, 30, 60, 90], 30],
    velden: [{ id: 'wat', soort: 'keuze', naam: 'Wat staat er op het rad?', keuzes: [['set', 'De opdrachten van deze moeilijkheid'], ['nummers', 'Nummers, om een leerling te kiezen'], ['eigen', 'Mijn eigen woorden']] }, { id: 'hoeveel', soort: 'getal', naam: 'Tot welk nummer?', min: 2, max: 40, waarde: 28, smal: true }, { id: 'eigen', soort: 'tekst', naam: 'Jouw woorden: één per regel', uitleg: 'We bewaren deze woorden niet. Zet er geen namen in die je liever niet op het bord hebt.', rijen: 5, max: 2500 }, { id: 'weg', soort: 'vink', naam: 'Haal elk vak na het draaien van het rad' }],
    verander: (w, velden) => { velden.hoeveel.doos.hidden = w.wat !== 'nummers'; velden.eigen.doos.hidden = w.wat !== 'eigen'; velden.set.doos.hidden = w.wat !== 'set'; },
    keur: (w) => (w.wat === 'eigen' && eigenWoorden(w.eigen).length < 2 ? 'Zet minstens twee woorden onder elkaar.' : w.wat === 'nummers' && !(Number.isInteger(w.hoeveel) && w.hoeveel >= 2 && w.hoeveel <= 40) ? 'Kies een heel getal van 2 tot en met 40.' : null),
    begin(s) { const { wat, hoeveel, eigen } = s.keuze; s.geheugen.items = wat === 'nummers' ? Array.from({ length: hoeveel }, (_, i) => `${i + 1}`) : wat === 'eigen' ? eigenWoorden(eigen) : [...s.set.items]; s.geheugen.vol = [...s.geheugen.items]; },
    beurt(s) {
      const g = s.geheugen; if (!g.items.length) { g.items = [...g.vol]; } const items = g.items, vak = rad(items), wiel = vak.querySelector('.rad'), uitslag = maak('div', { class: 'raduitslag', role: 'status' }), stil = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const opdracht = s.keuze.wat === 'set' ? s.set.opdracht : null;
      const klaar = (i) => { const gekozen = items[i]; if (s.keuze.weg) g.items = items.filter((_, j) => j !== i); uitslag.replaceChildren(s.en('p', gekozen, 'spelwoord'), ...(opdracht ? [s.en('p', opdracht)] : []));
        knoppen.replaceChildren(...(s.keuze.wat === 'nummers' ? [] : [s.knop('Goed gedaan: 1 punt', (e) => { s.punt(s.team.i, 1, gekozen); e.currentTarget.disabled = true; e.currentTarget.classList.add('blijf'); }, '', 'vink')]), s.knop(s.teams.length > 1 ? 'Volgend team' : 'Draai nog een keer', () => s.volgende(), 'hoofd', 'pijl'), s.knop('Eindstand', () => s.einde())); if (opdracht) s.startklok(s.tijd); };
      const draai = s.knop('Draai aan het rad', () => { draai.disabled = true; draai.classList.add('blijf'); const i = Math.floor(Math.random() * items.length), per = 360 / items.length, midden = (i + 0.5) * per + (Math.random() - 0.5) * per * 0.7, hoek = 360 * 5 - midden; if (stil) { wiel.style.transform = `rotate(${-midden}deg)`; klaar(i); return; } wiel.style.transition = 'transform 3.4s cubic-bezier(.15,.75,.2,1)'; wiel.style.transform = `rotate(${hoek}deg)`; setTimeout(() => { if (wiel.isConnected) klaar(i); }, 3450); }, 'hoofd', 'wissel');
      const knoppen = s.rij(draai); s.toon(maak('div', { class: 'radvlak' }, vak, maak('div', {}, ...(s.teams.length > 1 ? [s.wie('draait')] : []), uitslag, knoppen)));
    },
  });
})();
