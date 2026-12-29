'use strict';

// English Hub: de pagina Literatuur (literatuur.html).
// De verhalen en de bladen bij elk boek staan in activiteiten/literatuur. De boekenlijst staat in js/boeken.js.

(async () => {
  const vind = (id) => document.getElementById(id), NIVEAUS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], wens = new URLSearchParams(location.search).get('niveau')?.toUpperCase();
  let niveau = NIVEAUS.includes(wens) ? wens : '';

  // ---------- De boekenlijst ----------
  const boekkaart = (b) => {
    const print = maak('button', { type: 'button', class: 'knop lijn geenprint' }, icoon('print'), 'Print de vragen');
    const el = maak('details', { class: 'kaart boek' },
      maak('summary', {}, maak('span', { class: 'boektitel' }, maak('b', { lang: 'en' }, b.titel), maak('span', {}, b.door)), maak('span', { class: 'niveaus' }, ...b.niveaus.map((n) => maak('span', { class: 'niveau' }, n)))),
      maak('div', { class: 'boekinhoud' },
        maak('div', { class: 'boekprintkop' }, maak('img', { src: 'icoon.svg', alt: '', width: 32, height: 32 }), maak('b', {}, 'English Hub'), maak('span', {}, 'Naam:'), maak('span', {}, 'Klas:')),
        maak('dl', { class: 'filmfeiten geenprint' }, ...[['Soort', `${b.vorm}${b.jaar ? `, ${b.jaarbij ?? 'uit'} ${b.jaar}` : ''}`], ['Voor', b.voor], ['Waarom', b.waarom], ['Let op', b.let]].filter(([, w]) => w).map(([k, w]) => maak('div', {}, maak('dt', {}, k), maak('dd', {}, w)))),
        maak('div', { lang: 'en' }, maak('h3', {}, 'Questions'), maak('ol', { class: 'genummerd' }, ...b.vragen.map((v) => maak('li', {}, v, maak('span', { class: 'schrijflijnen opblad', 'aria-hidden': 'true' }, maak('i', {}), maak('i', {}), maak('i', {}))))), maak('h3', {}, 'Task'), maak('p', {}, b.taak)), print));
    // Printen: alleen dit boek komt op papier
    print.addEventListener('click', () => { el.classList.add('opprint'); document.body.dataset.print = 'boek'; addEventListener('afterprint', () => { el.classList.remove('opprint'); delete document.body.dataset.print; }, { once: true }); window.print(); });
    return el;
  };
  function toonBoeken() {
    const lijst = BOEKEN.filter((b) => !niveau || b.niveaus.includes(niveau));
    vind('boekniveau').replaceChildren(...['', ...NIVEAUS].map((n) => { const k = maak('button', { type: 'button', 'aria-pressed': `${n === niveau}` }, n || 'Alle niveaus'); k.addEventListener('click', () => { niveau = n; toonBoeken(); vind('boekniveau').querySelector('[aria-pressed="true"]').focus(); }); return k; }));
    vind('boekaantal').textContent = `${lijst.length} ${lijst.length === 1 ? 'boek' : 'boeken'}`; vind('boekenlijst').replaceChildren(...lijst.map(boekkaart));
  }
  toonBoeken();

  // ---------- De verhalen en de bladen ----------
  try {
    const alles = (await Materiaal.laad()).filter((x) => x.soort === 'literatuur'), laagste = (x) => NIVEAUS.indexOf(x.niveaus[0]);
    const zet = (id, lijst) => vind(id).replaceChildren(...lijst.map((x) => Materiaal.kaart(x)));
    zet('lijst-verhaal', alles.filter((x) => x.groep !== 'boek').sort((a, b) => (a.groep === 'gedicht') - (b.groep === 'gedicht') || laagste(a) - laagste(b)));
    zet('lijst-boek', alles.filter((x) => x.groep === 'boek').sort((a, b) => a.titel.localeCompare(b.titel, 'en')));
    vind('laden').hidden = true;
  } catch { vind('laden').replaceChildren(maak('p', {}, 'De verhalen konden niet laden. De boekenlijst werkt wel.')); }
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
