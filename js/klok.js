'use strict';

// English Hub: een klok die terugtelt. Het digibord, de spellen, Ten Past News en de hulpmiddelen gebruiken hem allemaal.
//
// De klok onthoudt op welk moment hij klaar is, en rekent steeds uit hoeveel tijd er nog is. Zo klopt de tijd ook
// als je even naar een ander tabblad gaat. Er is geen geluid, tenzij je dat zelf aanzet.
//
//   const klok = Klok.maak(300, { klaar: () => {} });   300 seconden
//   klok.element                                        de knoppen en de tijd, voor op de pagina
//   klok.zet(120), klok.stop()

const Klok = (() => {
  const alsTijd = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const lopend = new Set();   // er mag er maar één tegelijk lopen

  function piep() {
    try {
      const doos = new AudioContext(), toon = doos.createOscillator(), sterkte = doos.createGain();
      toon.frequency.value = 660; sterkte.gain.setValueAtTime(0.15, doos.currentTime); sterkte.gain.exponentialRampToValueAtTime(0.001, doos.currentTime + 1);
      toon.connect(sterkte).connect(doos.destination); toon.start(); toon.stop(doos.currentTime + 1); toon.onended = () => doos.close();
    } catch { /* zonder geluid werkt de klok ook */ }
  }

  function maak(seconden, { klaar, geluid = false, nu = () => Date.now() } = {}) {
    let duur = seconden, over = seconden * 1000, einde = 0, tik = null, metGeluid = geluid;
    const tijd = document.createElement('span'), melding = document.createElement('span'), start = document.createElement('button'), terug = document.createElement('button'), element = document.createElement('div');
    element.className = 'klok'; element.setAttribute('role', 'group'); element.setAttribute('aria-label', 'Klok');
    tijd.className = 'kloktijd'; melding.className = 'verborgen'; melding.setAttribute('role', 'status');
    for (const knop of [start, terug]) { knop.type = 'button'; knop.className = 'klokknop'; }
    terug.textContent = 'Opnieuw'; element.append(tijd, start, terug, melding);

    const rest = () => (tik ? Math.max(0, einde - nu()) : over);
    function toon() {
      const s = Math.ceil(rest() / 1000); tijd.textContent = alsTijd(s); element.classList.toggle('klaar', s === 0);
      start.textContent = tik ? 'Pauze' : over < duur * 1000 && over > 0 ? 'Verder' : 'Start'; start.disabled = !tik && over <= 0; terug.hidden = !tik && over === duur * 1000;
      if (tik && s === 0) { stop(); over = 0; melding.textContent = 'De tijd is om.'; toon(); if (metGeluid) piep(); klaar?.(); }
    }
    function stop() { if (!tik) return; over = Math.max(0, einde - nu()); clearInterval(tik); tik = null; lopend.delete(klok); }
    function loop() { for (const ander of lopend) ander.stop(); if (over <= 0) return; einde = nu() + over; tik = setInterval(toon, 200); lopend.add(klok); melding.textContent = 'De klok loopt.'; toon(); }
    function zet(s) { stop(); duur = s; over = s * 1000; melding.textContent = ''; toon(); }
    start.addEventListener('click', () => { if (tik) { stop(); melding.textContent = `Pauze. Nog ${alsTijd(Math.ceil(over / 1000))}.`; toon(); } else loop(); });
    terug.addEventListener('click', () => zet(duur));
    const klok = { element, zet, stop: () => { stop(); toon(); }, start: loop, rest: () => Math.ceil(rest() / 1000), loopt: () => Boolean(tik), geluid: (aan) => { metGeluid = aan; } };
    toon(); return klok;
  }
  return { maak, alsTijd };
})();
