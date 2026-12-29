'use strict';

// English Hub: werken met één woordenlijst (woordenlijst.html).
//
// Bovenaan kies je de lijst en de woorden. Daaronder kies je wat je maakt: een lijst, flitskaarten, een dictee, een toets of een spel.
// Alles gebruikt dezelfde gekozen woorden. Een vraag houdt zijn antwoord bij zich, ook na het husselen.
// Eigen lijsten blijven in deze browser (js/woordenlijst.js). Het adres onthoudt alleen het nummer van de lijst en wat je doet.

(() => {
  const vlak = document.getElementById('woordvlak'), { p, knop, vel } = Tools, adres = new URLSearchParams(location.search);
  const DOE = { lijst: ['Lijst', 'lijst'], kaarten: ['Flitskaarten', 'woorden'], dictee: ['Dictee', 'schrijven'], toets: ['Toets', 'toets'], spel: ['Spel', 'spel'] };
  let doe = Object.hasOwn(DOE, adres.get('doe')) ? adres.get('doe') : 'lijst', lijst = null, uit = new Set(), zaad = 5, richting = 'en', aantal = 0, letop = '';
  const gekozen = () => lijst.woorden.filter((_, i) => !uit.has(i));
  const kies = (naam, keuzes, nu, dan) => { const el = maak('select', { autocomplete: 'off', id: `k-${naam.replace(/\W/g, '')}` }, ...keuzes.map(([w, t]) => maak('option', { value: w }, t))); el.value = nu; el.addEventListener('change', () => dan(el.value)); return maak('div', { class: 'tveld' }, maak('label', { for: el.id }, naam), el); };
  const zetAdres = () => { const delen = [...(lijst?.id ? [`lijst=${lijst.id}`] : []), `doe=${doe}`]; history.replaceState(null, '', `${location.pathname}?${delen.join('&')}`); };
  const gat = (en, vb) => { const kern = en.replace(/^to /i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), t = (vb ?? '').replace(new RegExp(`(?<![\\p{L}])${kern}(?![\\p{L}])`, 'iu'), '________'); return t.includes('________') ? t : null; };


  // ==================== DE LIJST KIEZEN ====================

  const veld = Tools.maakLijstveld({ min: 1, bewaar: false }), naamveld = Tools.maakVeld({ id: 'naam', soort: 'regel', naam: 'Naam van je lijst', max: 80, waarde: 'Mijn woorden' }), bewaarmelding = p('', { class: 'planmelding', role: 'status' });
  const bewerk = maak('details', { class: 'eigenvraag' }, maak('summary', {}, 'Lijst veranderen of zelf een lijst maken'), veld.doos, naamveld.doos, maak('div', { class: 'knoppen klein' },
    knop('Gebruik deze woorden', 'vink', () => { const w = veld.geef(); if (!w.length) { bewaarmelding.textContent = 'Er staan nog geen woorden in.'; return; } neem({ id: null, naam: naamveld.geef().trim() || 'Mijn woorden', woorden: w }); bewaarmelding.textContent = 'De woorden staan hieronder. Ze zijn nog niet bewaard.'; }, 'knop'),
    knop('Bewaar in deze browser', 'plus', () => { const w = veld.geef(); if (!w.length) { bewaarmelding.textContent = 'Er staan nog geen woorden in.'; return; } const eigen = lijst?.id && /^w/.test(lijst.id) && Woordenlijst.alles().some((l) => l.id === lijst.id) ? lijst.id : undefined; const l = Woordenlijst.zet({ id: eigen, naam: naamveld.geef(), woorden: w }), echt = Woordenlijst.alles().some((x) => x.id === l.id); neem(l); vulKeuze(); bewaarmelding.textContent = echt ? `Bewaard: ${l.naam}. Deze lijst staat alleen in deze browser.` : 'Je browser bewaart nu niets. Download de lijst als CSV.'; }),
    knop('Download als CSV', 'download', () => { const w = veld.geef(); if (!w.length) return; const a = maak('a', { href: URL.createObjectURL(new Blob([Woordenlijst.alsCsv({ woorden: w })], { type: 'text/csv;charset=utf-8' })), download: `${(naamveld.geef() || 'woorden').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'woorden'}.csv` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }),
    knop('Verwijder deze lijst', 'wis', () => { const eigen = lijst?.id && Woordenlijst.alles().find((l) => l.id === lijst.id); if (!eigen) { bewaarmelding.textContent = 'Dit is geen lijst die je zelf hebt bewaard.'; return; } if (!window.confirm(`Weet je zeker dat je de lijst “${eigen.naam}” wilt verwijderen?`)) return; Woordenlijst.verwijder(eigen.id); lijst = { ...lijst, id: null }; vulKeuze(); bewaarmelding.textContent = 'De lijst is verwijderd. De woorden staan nog op het scherm.'; toon(); })), bewaarmelding);
  const keuzelijst = maak('select', { id: 'kies-lijst', autocomplete: 'off' });
  async function vulKeuze() { const hub = (await haal('materiaal.json')).filter((x) => x.soort === 'woorden'), eigen = Woordenlijst.alles(), groep = (n, rij) => (rij.length ? [maak('optgroup', { label: n }, ...rij.map(([w, t]) => maak('option', { value: w }, t)))] : []); keuzelijst.replaceChildren(maak('option', { value: '' }, 'Kies een lijst'), ...groep('Mijn lijsten', eigen.map((l) => [l.id, `${l.naam} (${l.woorden.length})`])), ...groep('Van English Hub', hub.map((x) => [x.id.replace('woorden/', ''), x.titel]))); keuzelijst.value = lijst?.id ?? ''; if (keuzelijst.selectedIndex < 0) keuzelijst.value = ''; }
  keuzelijst.addEventListener('change', async () => { const l = keuzelijst.value && (await Tools.haalLijst(keuzelijst.value)); if (l) neem(l); });
  function neem(l) { lijst = l; uit = new Set(); aantal = Math.min(20, l.woorden.length); if (l.woorden.length > 20) letop = ''; veld.zet(l.woorden); naamveld.zet(l.naam); toon(); }


  // ==================== WAT JE ERMEE DOET ====================

  const VORMEN = {
    lijst: () => {
      const alles = maak('div', { class: 'knoppen klein' }, knop('Kies alles', 'vink', () => { uit = new Set(); toon(); }), knop('Kies niets', 'min', () => { uit = new Set(lijst.woorden.keys()); toon(); }), p(`${gekozen().length} van ${lijst.woorden.length} woorden gekozen. Alleen deze woorden komen in de kaarten, het dictee, de toets en het spel.`, { class: 'zacht', role: 'status' }));
      const rij = maak('ul', { class: 'woordkeuze' }, ...lijst.woorden.map(([en, nl, vb], i) => { const vak = maak('input', { type: 'checkbox', autocomplete: 'off' }); vak.checked = !uit.has(i); vak.addEventListener('change', () => { if (vak.checked) uit.delete(i); else uit.add(i); alles.querySelector('[role="status"]').textContent = `${gekozen().length} van ${lijst.woorden.length} woorden gekozen.`; maakPapier(); }); return maak('li', {}, maak('label', {}, vak, maak('span', {}, maak('b', { lang: 'en' }, en), ' ', maak('span', { lang: 'nl' }, nl), ...(vb ? [maak('span', { class: 'zacht', lang: 'en' }, vb)] : [])))); })), papier = maak('div', { class: 'vellen alleenpapier' });
      const maakPapier = () => papier.replaceChildren(vel({ titel: lijst.naam, onder: `${gekozen().length} words`, naamregel: false, inhoud: maak('table', { class: 'bladtabel' }, maak('thead', {}, maak('tr', {}, ...['English', 'Nederlands', 'Example'].map((k) => maak('th', { scope: 'col' }, k)))), maak('tbody', {}, ...gekozen().map(([en, nl, vb]) => maak('tr', {}, maak('th', { scope: 'row', lang: 'en' }, en), maak('td', { lang: 'nl' }, nl), maak('td', { lang: 'en' }, vb ?? ''))))) })); maakPapier();
      return [alles, rij, maak('div', { class: 'knoppen' }, knop('Print de woordenlijst', 'print', () => Tools.print('leerling'), 'knop')), papier];
    },
    kaarten: () => {
      const rij = Reken.hussel(gekozen(), Reken.toeval(zaad)); let nu = 0, open = false; if (!rij.length) return [leeg()];
      const kaart = maak('button', { type: 'button', class: 'flitskaart', 'aria-live': 'polite' }), stand = p('', { class: 'zacht', role: 'status' }), kant = (w) => (richting === 'en' ? w : [w[1], w[0], w[2]]);
      const teken = () => { const [voor, achter, vb] = kant(rij[nu]); kaart.replaceChildren(maak('span', { class: 'kaartvoor', lang: richting }, voor), ...(open ? [maak('span', { class: 'kaartachter', lang: richting === 'en' ? 'nl' : 'en' }, achter), ...(vb ? [maak('span', { class: 'kaartvb', lang: 'en' }, vb)] : [])] : [maak('span', { class: 'kaarttip', lang: 'nl' }, 'Klik om te draaien')])); stand.textContent = `Kaart ${nu + 1} van ${rij.length}`; vorige.disabled = nu === 0; volgende.disabled = nu === rij.length - 1; };
      const vorige = knop('Vorige', 'pijl', () => { nu -= 1; open = false; teken(); }, 'knop lijn terugpijl'), volgende = knop('Volgende', 'pijl', () => { nu += 1; open = false; teken(); }, 'knop'); kaart.addEventListener('click', () => { open = !open; teken(); });
      const doos = maak('div', { class: 'flitsvak' }, kaart, maak('div', { class: 'knoppen' }, vorige, volgende, stand)); doos.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' && nu < rij.length - 1) { nu += 1; open = false; teken(); } else if (e.key === 'ArrowLeft' && nu) { nu -= 1; open = false; teken(); } }); teken();
      // Om te knippen: per vel tien kaarten. Vouw ze dicht op de stippellijn, dan staat de vertaling achterop.
      const vellen = []; for (let i = 0; i < rij.length; i += 10) vellen.push(vel({ titel: lijst.naam, onder: 'Cut along the lines. Fold on the dotted line.', naamregel: false, inhoud: maak('div', { class: 'knipkaarten' }, ...rij.slice(i, i + 10).map(([en, nl]) => maak('div', {}, maak('b', { lang: 'en' }, en), maak('span', { lang: 'nl' }, nl)))) }));
      return [maak('div', { class: 'veldrij' }, kies('Voorkant', [['en', 'Engels'], ['nl', 'Nederlands']], richting, (w) => { richting = w; toon(); })), doos, maak('div', { class: 'knoppen' }, knop('Hussel de kaarten', 'dobbel', () => { zaad = Reken.nieuwZaad(); toon(); }), knop('Volledig scherm', 'scherm', () => { if (document.fullscreenElement) document.exitFullscreen(); else doos.requestFullscreen?.(); }), knop('Print kaartjes om te knippen', 'print', () => Tools.print('leerling'))), maak('div', { class: 'vellen alleenpapier' }, ...vellen)];
    },
    dictee: () => {
      const rij = Reken.hussel(gekozen(), Reken.toeval(zaad)).slice(0, aantal || 20); if (!rij.length) return [leeg()];
      return [maak('div', { class: 'veldrij' }, hoeveel()), p('Lees elk woord twee keer voor, met de zin ertussen. Leerlingen schrijven alleen het woord op.'), maak('div', { class: 'knoppen' }, knop('Print het leerlingblad', 'print', () => Tools.print('leerling'), 'knop'), knop('Print het voorleesblad', 'vink', () => Tools.print('docent')), knop('Andere volgorde', 'wissel', () => { zaad = Reken.nieuwZaad(); toon(); }), Tools.naarCijfer(rij.length, `Dictation: ${lijst.naam}`)), maak('div', { class: 'vellen' },
        vel({ titel: `Dictation: ${lijst.naam}`, onder: `Listen and write. ${rij.length} points`, inhoud: maak('ol', { class: 'dicteeregels' }, ...rij.map(() => maak('li', {}, maak('i', { class: 'regellijn' })))) }), vel({ soort: 'docent', titel: `Dictation: ${lijst.naam}`, onder: 'Voorleesblad', inhoud: maak('ol', { class: 'voorlees' }, ...rij.map(([en, nl, vb]) => { const kaal = en.replace(/^to /, ''); return maak('li', {}, maak('span', { lang: 'en' }, maak('b', {}, kaal), '. ', ...(vb ? [`${vb} `] : []), maak('b', {}, kaal), '.'), maak('span', { class: 'zacht', lang: 'nl' }, nl)); })) }))];
    },
    toets: () => {
      const bron = gekozen(), metZin = richting === 'zin' ? bron.map((w) => [w, gat(w[0], w[2])]).filter(([, z]) => z) : [], rij = Reken.hussel(richting === 'zin' ? metZin.map(([w]) => w) : bron, Reken.toeval(zaad)).slice(0, aantal || 20), zinnen = new Map(metZin.map(([w, z]) => [w, z]));
      const instel = maak('div', { class: 'veldrij' }, kies('Wat vraag je?', [['en', 'Engels naar Nederlands'], ['nl', 'Nederlands naar Engels'], ['zin', 'Woord invullen in de zin']], richting, (w) => { richting = w; toon(); }), hoeveel());
      if (!rij.length) return [instel, p(richting === 'zin' ? 'Bij deze woorden staat geen voorbeeldzin met precies het woord erin. Kies een andere soort toets, of zet een zin in de derde kolom.' : 'Kies eerst minstens één woord bij Lijst.', { class: 'toolfout', role: 'alert' })];
      const vraag = (w) => (richting === 'zin' ? [maak('span', { lang: 'en' }, zinnen.get(w)), maak('span', { class: 'zacht', lang: 'nl' }, ` (${w[1]})`)] : [maak('span', { lang: richting }, w[richting === 'en' ? 0 : 1]), maak('i', { class: 'regellijn' })]), antwoord = (w) => maak('b', { lang: richting === 'en' ? 'nl' : 'en' }, richting === 'en' ? w[1] : w[0].replace(richting === 'zin' ? /^to / : /^$/, '')), titel = `Vocabulary test: ${lijst.naam}`, opdracht = { en: 'Write the Dutch word.', nl: 'Write the English word.', zin: 'Fill in the missing word. The Dutch word is in brackets.' }[richting];
      return [instel, ...(richting === 'zin' && metZin.length < bron.length ? [p(`${bron.length - metZin.length} woorden doen niet mee, want het woord staat niet precies zo in de voorbeeldzin.`, { class: 'tooltip-regel' })] : []), maak('div', { class: 'knoppen' }, knop('Print de toets', 'print', () => Tools.print('leerling'), 'knop'), knop('Print de antwoorden', 'vink', () => Tools.print('docent')), knop('Andere volgorde', 'wissel', () => { zaad = Reken.nieuwZaad(); toon(); }), Tools.naarCijfer(rij.length, titel)), maak('div', { class: 'vellen' },
        vel({ titel, onder: `${rij.length} points`, inhoud: [maak('p', { lang: 'en' }, maak('b', {}, opdracht)), maak('ol', { class: `woordtoets${richting === 'zin' ? ' lang' : ''}` }, ...rij.map((w) => maak('li', {}, ...vraag(w))))] }), vel({ soort: 'docent', titel: `${titel} (answers)`, onder: 'Geef ook een punt voor een ander goed woord.', inhoud: maak('ol', { class: 'sleutel' }, ...rij.map((w) => maak('li', {}, antwoord(w)))) }))];
    },
    spel: () => {
      if (!lijst.id) return [p('Bewaar je lijst eerst in deze browser. Dan kun je hem in een spel kiezen.')];
      return [p('Kies een spel. De woorden van deze lijst staan dan al klaar.'), ...(uit.size ? [p('Een spel gebruikt de hele lijst, ook de woorden die je hier hebt uitgezet.', { class: 'zacht' })] : []), maak('ul', { class: 'snelrij' }, ...[['word-builder', 'Lighthouse', 'Raad het woord, letter voor letter'], ['hot-seat', 'Hot Seat', 'De klas legt uit, één leerling raadt'], ['sketch-race', 'Sketch Race', 'Tekenen en raden'], ['vocabulary-duel', 'Vocabulary Duel', 'Twee teams, om de beurt een woord']].map(([id, naam, wat]) => maak('li', {}, maak('a', { href: `spel.html?spel=${id}&lijst=${lijst.id}` }, icoon('spel'), maak('span', {}, maak('b', { lang: 'en' }, naam), maak('span', {}, wat)))))), maak('p', {}, 'Of maak een puzzel: ', ...[['bingo', 'bingo'], ['crossword', 'kruiswoordpuzzel'], ['word-search', 'woordzoeker']].flatMap(([id, naam], i) => [...(i ? [' '] : []), maak('a', { class: 'link', href: `tool.html?tool=${id}&lijst=${lijst.id}` }, naam)]))];
    },
  };
  const leeg = () => p('Kies eerst minstens één woord bij Lijst.', { class: 'toolfout', role: 'alert' });
  const hoeveel = () => kies('Hoeveel woorden?', [...new Set([5, 10, 15, 20, 30, 40].filter((n) => n < gekozen().length).concat(gekozen().length))].map((n) => [n, `${n}`]), Math.min(aantal || 20, gekozen().length), (w) => { aantal = Number(w); toon(); });

  function toon() {
    zetAdres(); if (!lijst) { inhoudvak.replaceChildren(p('Kies hierboven een lijst om te beginnen.', { class: 'zacht' })); return; }
    const gelijk = [5, 10, 15, 20, 30, 40, gekozen().length]; if (!gelijk.includes(aantal)) aantal = Math.min(20, gekozen().length); if (doe !== 'toets' && richting === 'zin') richting = 'en';
    const tabs = maak('div', { class: 'schakel woordtabs', role: 'group', 'aria-label': 'Wat wil je maken?' }, ...Object.entries(DOE).map(([w, [naam, beeld]]) => { const k = maak('button', { type: 'button', 'aria-pressed': String(doe === w), 'data-doe': w }, icoon(beeld), naam); k.addEventListener('click', () => { doe = w; toon(); inhoudvak.querySelector(`[data-doe="${w}"]`).focus(); }); return k; }));
    inhoudvak.replaceChildren(maak('h2', { class: 'tussenkop geenprint', lang: /^w/.test(lijst.id ?? 'w') ? 'nl' : 'en' }, lijst.naam), tabs, maak('div', { class: 'woordinhoud' }, ...VORMEN[doe]()));
  }

  const inhoudvak = maak('section', { class: 'woordstof', 'aria-label': 'Jouw woorden' });
  vlak.replaceChildren(maak('div', { class: 'kaart toolvorm geenprint' }, maak('div', { class: 'tveld' }, maak('label', { for: 'kies-lijst' }, 'Kies een woordenlijst'), keuzelijst), bewerk), inhoudvak);
  (async () => { await vulKeuze(); const id = adres.get('lijst'), l = id ? await Tools.haalLijst(id) : null; if (l) { neem(l); keuzelijst.value = id; } else { if (id) bewaarmelding.textContent = 'Deze lijst staat niet in deze browser.'; if (adres.get('nieuw') !== null) bewerk.open = true; toon(); } })().catch((e) => { console.error(e); inhoudvak.replaceChildren(p('De lijsten laden nu niet. Kijk of je internet hebt.', { class: 'toolfout', role: 'alert' })); });
})();
