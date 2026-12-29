'use strict';

// English Hub: leesinstellingen. Grotere letters, meer ruimte tussen de regels, een rustig blad en meer contrast.
//
// De docent kiest dit zelf, bij een les, op het digibord en in Mijn les. Het geldt ook op papier.
// Dit gaat alleen over hoe de tekst eruitziet. Meer steun bij de taal kies je apart, bij "Steun bij de taak".
// We vragen nooit voor wie het is. De keuze blijft in deze browser. De vormgeving staat onderaan in css/huisstijl.css.

const Leesstand = (() => {
  const PLEK = 'eh-leesstand';
  const KEUZES = {
    letter: ['Letters', [['', 'Gewoon'], ['groot', 'Groot'], ['extra', 'Extra groot']]],
    regel: ['Tussen de regels', [['', 'Gewoon'], ['ruim', 'Ruim']]],
    blad: ['Rust op het blad', [['', 'Gewoon'], ['rustig', 'Zo rustig mogelijk']]],
    contrast: ['Contrast', [['', 'Gewoon'], ['hoog', 'Zwart op wit']]],
  };
  let stand = {};
  try { stand = JSON.parse(localStorage.getItem(PLEK)) ?? {}; } catch { /* geen opslag: dan geldt de keuze tot je de pagina sluit */ }
  const zet = () => { for (const [naam, [, keuzes]] of Object.entries(KEUZES)) { const w = keuzes.some(([k]) => k && k === stand[naam]) ? stand[naam] : ''; if (w) document.documentElement.dataset[naam] = w; else delete document.documentElement.dataset[naam]; } };
  const aantal = () => Object.keys(KEUZES).filter((k) => document.documentElement.dataset[k]).length;
  zet();

  // Een knop die de instellingen openklapt
  function maakKnop() {
    const vak = maak('details', { class: 'leesstand geenprint' }), kop = maak('summary', {}, maak('span', { class: 'aa', 'aria-hidden': 'true' }, 'Aa'), maak('span', { class: 'leestekst' }));
    const toon = () => { kop.querySelector('.leestekst').textContent = aantal() ? `Leesinstellingen (${aantal()} aan)` : 'Leesinstellingen'; };
    const rijen = Object.entries(KEUZES).map(([naam, [titel, keuzes]]) => maak('fieldset', {}, maak('legend', {}, titel), ...keuzes.map(([w, tekst]) => {
      const knop = maak('input', { type: 'radio', name: `lees-${naam}`, value: w, autocomplete: 'off' }); knop.checked = (stand[naam] ?? '') === w;
      knop.addEventListener('change', () => { stand = { ...stand, [naam]: w }; try { localStorage.setItem(PLEK, JSON.stringify(stand)); } catch { /* geldt dan alleen nu */ } zet(); toon(); });
      return maak('label', {}, knop, maak('span', {}, tekst));
    })));
    vak.append(kop, maak('div', { class: 'leesvak' }, ...rijen, maak('p', { class: 'zacht' }, 'Dit geldt ook als je print. Je keuze blijft in deze browser.')));
    vak.addEventListener('keydown', (e) => { if (e.key === 'Escape' && vak.open) { e.stopPropagation(); vak.open = false; kop.focus(); } });
    toon(); return vak;
  }
  return { maakKnop };
})();
