'use strict';

// English Hub: een lijst op volgorde zetten.
// Dat kan met slepen (muis of vinger) en met de knoppen omhoog en omlaag. Zo werkt het ook met het toetsenbord.
// De lesmaker en de speler gebruiken dit allebei.
//
//   lijst        de <ul> of <ol> met de rijen
//   bijVolgorde  krijgt de rijen in hun nieuwe volgorde, elke keer als er iets verandert

function maakSorteerbaar(lijst, bijVolgorde) {
  const { maak, icoon } = School;
  const melding = maak('p', { class: 'verborgen', role: 'status' });
  lijst.after(melding);

  const klaar = (rij) => {
    const rijen = [...lijst.children];
    rijen.forEach((r, i) => { r.querySelector('.omhoog').disabled = i === 0; r.querySelector('.omlaag').disabled = i === rijen.length - 1; });
    if (rij) { melding.textContent = `Moved to place ${rijen.indexOf(rij) + 1} of ${rijen.length}.`; bijVolgorde(rijen); }
  };

  function stap(rij, richting) {
    const buur = richting < 0 ? rij.previousElementSibling : rij.nextElementSibling;
    if (!buur) return;
    if (richting < 0) buur.before(rij); else buur.after(rij);
    klaar(rij);
    const [zelfde, andere] = richting < 0 ? ['.omhoog', '.omlaag'] : ['.omlaag', '.omhoog'];
    const knop = rij.querySelector(zelfde);
    (knop.disabled ? rij.querySelector(andere) : knop).focus();   // zo kun je blijven drukken
  }

  for (const rij of lijst.children) {
    const naam = rij.dataset.naam ?? '';
    const greep = maak('span', { class: 'greep', 'aria-hidden': 'true', title: 'Drag' }, icoon('menu'));
    const op = maak('button', { type: 'button', class: 'omhoog', 'aria-label': `Move up: ${naam}` }, icoon('pijl'));
    const neer = maak('button', { type: 'button', class: 'omlaag', 'aria-label': `Move down: ${naam}` }, icoon('pijl'));
    op.addEventListener('click', () => stap(rij, -1));
    neer.addEventListener('click', () => stap(rij, 1));
    rij.prepend(greep);
    rij.append(maak('span', { class: 'sorteerknoppen' }, op, neer));

    greep.addEventListener('pointerdown', (begin) => {
      begin.preventDefault();
      greep.setPointerCapture(begin.pointerId);
      rij.classList.add('sleept');
      let verplaatst = false;
      const beweeg = ({ clientY }) => {
        const doel = [...lijst.children].find((r) => { if (r === rij) return false; const { top, bottom } = r.getBoundingClientRect(); return clientY > top && clientY < bottom; });
        if (!doel) return;
        const { top, height } = doel.getBoundingClientRect();
        const naNa = rij.compareDocumentPosition(doel) & Node.DOCUMENT_POSITION_FOLLOWING;
        if (naNa && clientY > top + height / 3) { doel.after(rij); verplaatst = true; } else if (!naNa && clientY < top + (height * 2) / 3) { doel.before(rij); verplaatst = true; }
      };
      const los = () => {
        greep.removeEventListener('pointermove', beweeg);
        greep.removeEventListener('pointerup', los);
        greep.removeEventListener('pointercancel', los);
        rij.classList.remove('sleept');
        if (verplaatst) klaar(rij);
      };
      greep.addEventListener('pointermove', beweeg);
      greep.addEventListener('pointerup', los);
      greep.addEventListener('pointercancel', los);
    });
  }
  klaar();
}
