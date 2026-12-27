// English Hub: de luisterles in de browser. Hetzelfde bestand werkt op de pagina voor de klas en op de pagina voor de docent.
//
//   1. de speler: afspelen, pauze, tien seconden terug, een tijdlijn en drie snelheden
//   2. een stukje terugluisteren, dat vanzelf stopt op de goede plek
//   3. de stappen van de les. Wat een leerling invult, blijft staan als je van stap wisselt
//   4. de vinkjes van de docent optellen
//
// Er gaat niets naar de server: geen antwoorden, geen namen en geen punten. Sluit je de pagina, dan is alles weg.

(function () {
  'use strict';
  const vak = document.querySelector('#luisterles');
  if (!vak) return;
  const $ = (wat, bij = vak) => bij.querySelector(wat), $$ = (wat, bij = vak) => [...bij.querySelectorAll(wat)];
  const klok = (s) => { const heel = Math.max(0, Math.floor(s + 0.05)); return `${Math.floor(heel / 60)}:${String(heel % 60).padStart(2, '0')}`; };
  const inWoorden = (s) => { const heel = Math.max(0, Math.floor(s + 0.05)), m = Math.floor(heel / 60), r = heel % 60; return [m && `${m} ${m === 1 ? 'minuut' : 'minuten'}`, `${r} ${r === 1 ? 'seconde' : 'seconden'}`].filter(Boolean).join(' en '); };


  // ==================== DE SPELER ====================

  // Er is op elke pagina precies één opname. Een stukje terugluisteren gebruikt dezelfde speler. Zo kunnen er nooit twee tegelijk klinken.
  const audio = $('.lspeler audio');
  if (audio) {
    const speler = $('.lspeler'), speel = $('.lspeel'), lijn = $('.lbalk input'), nu = $('.lnu'), totaal = $('.ltotaal'), stand = $('.lstand');
    let stukje = null;   // het stukje dat nu klinkt: { van, tot, knop, wat }
    let wekker = null, sleept = false;

    audio.controls = false;
    for (const x of [$('.lbediening'), ...$$('[data-heel]'), ...$$('[data-van]')]) x.hidden = false;
    const zeg = (tekst, fout = false) => { stand.textContent = tekst; stand.classList.toggle('fout', fout); };
    const lengte = () => (Number.isFinite(audio.duration) ? audio.duration : 0);

    function teken() {
      const t = sleept ? Number(lijn.value) : audio.currentTime;
      if (!sleept) lijn.value = t;
      nu.textContent = klok(t);
      lijn.style.setProperty('--ver', `${lengte() ? (t / lengte()) * 100 : 0}%`);
      lijn.setAttribute('aria-valuetext', `${inWoorden(t)} van ${inWoorden(lengte())}`);
    }
    function knoppen() {
      const aan = !audio.paused && !audio.ended;
      speler.classList.toggle('speelt', aan);
      speel.setAttribute('aria-label', aan ? 'Pauze' : 'Speel af');
      for (const k of $$('[data-van]')) { const deze = stukje?.knop === k; k.classList.toggle('bezig', deze); $('.lstuktekst', k).textContent = deze ? 'Stop dit stukje' : 'Luister dit stukje terug'; }
    }

    // ---- Stoppen aan het eind van een stukje ----
    // We rekenen steeds uit hoelang het nog duurt, met de snelheid die nu aan staat. Zo stopt het stukje op tijd, ook na een pauze.
    function waak() {
      clearTimeout(wekker);
      if (!stukje || audio.paused) return;
      const rest = (stukje.tot - audio.currentTime) / audio.playbackRate;
      if (!audio.seeking && rest <= 0.012) { audio.pause(); laatLos(); zeg('Het stukje is klaar.'); knoppen(); return; }
      wekker = setTimeout(waak, audio.seeking ? 40 : Math.max(8, Math.min(rest * 1000, 250)));
    }
    // Vergeet het stukje. Een stop die nog klaarstond, gaat dan nooit meer af.
    function laatLos() { clearTimeout(wekker); wekker = null; stukje = null; }

    async function start() {
      try { await audio.play(); } catch (fout) { if (fout.name !== 'AbortError') { laatLos(); knoppen(); zeg(fout.name === 'NotAllowedError' ? 'Klik nog een keer op de knop om te luisteren.' : 'De opname speelt niet. Laad de pagina opnieuw en probeer het nog een keer.', true); } }
    }
    const naar = (t) => { audio.currentTime = Math.max(0, lengte() ? Math.min(t, lengte()) : t); };

    speel.addEventListener('click', () => { if (audio.paused) { if (audio.ended) naar(0); if (!stukje) zeg(''); start(); } else audio.pause(); });
    $('.lterug10').addEventListener('click', () => { laatLos(); knoppen(); zeg(''); naar(audio.currentTime - 10); });
    for (const k of $$('[data-heel]')) k.addEventListener('click', () => { laatLos(); naar(0); zeg('Je luistert naar de hele opname.'); start(); });
    for (const k of $$('[data-van]')) k.addEventListener('click', () => {
      const zelfde = stukje?.knop === k;
      laatLos();
      if (zelfde) { audio.pause(); knoppen(); zeg('Gestopt.'); return; }
      stukje = { van: Number(k.dataset.van) / 1000, tot: Number(k.dataset.tot) / 1000, knop: k };
      naar(stukje.van); knoppen(); zeg(`Je luistert terug: ${k.dataset.wat}.`); start(); waak();
    });
    // Schuif je zelf over de tijdlijn? Dan luister je verder vanaf die plek, zonder stop.
    lijn.addEventListener('input', () => { sleept = true; if (stukje) { laatLos(); knoppen(); } zeg(''); teken(); });
    const losgelaten = () => { if (!sleept) return; sleept = false; naar(Number(lijn.value)); teken(); };
    for (const wat of ['change', 'pointerup', 'pointercancel', 'blur']) lijn.addEventListener(wat, losgelaten);
    for (const r of $$('input[name="tempo"]')) r.addEventListener('change', () => { audio.playbackRate = Number(r.value); audio.defaultPlaybackRate = Number(r.value); waak(); });
    audio.preservesPitch = true;

    const maat = () => { if (!lengte()) return; lijn.max = Math.floor(lengte()); totaal.textContent = klok(Math.round(lengte())); teken(); };
    audio.addEventListener('loadedmetadata', maat); audio.addEventListener('durationchange', maat); maat();
    for (const wat of ['timeupdate', 'seeked']) audio.addEventListener(wat, () => { teken(); if (stukje) waak(); });
    for (const wat of ['play', 'playing']) audio.addEventListener(wat, () => { knoppen(); waak(); });
    audio.addEventListener('pause', () => { clearTimeout(wekker); knoppen(); });
    audio.addEventListener('ended', () => { laatLos(); knoppen(); zeg('De opname is klaar.'); });
    audio.addEventListener('error', () => { laatLos(); knoppen(); zeg('De opname laadt niet. Kijk of je internet het doet en laad de pagina opnieuw.', true); });
    if (audio.error) zeg('De opname laadt niet. Kijk of je internet het doet en laad de pagina opnieuw.', true);

    // Staat er nog een luisterles open in een ander tabblad? Dan stopt die zodra deze begint.
    if ('BroadcastChannel' in window) { const post = new BroadcastChannel('eh-luisterles'); audio.addEventListener('play', () => post.postMessage('speelt')); post.addEventListener('message', () => { if (!audio.paused) { audio.pause(); zeg('Gestopt, want je luistert in een ander tabblad.'); } }); }
    // Ga je naar een andere les? Dan blijft er niets doorspelen of klaarstaan.
    addEventListener('pagehide', () => { audio.pause(); laatLos(); knoppen(); });
    teken(); knoppen();
  }


  // ==================== DE STAPPEN ====================

  const balk = $('.lstappen'), stappen = $$('.lstap');
  if (balk && stappen.length) {
    const knoppen = $$('button', balk);
    balk.hidden = false; for (const p of $$('.lverder')) p.hidden = false;
    // Wat koos of typte de leerling? Dat lezen we op het moment dat je gaat nabespreken. We bewaren het nergens.
    const antwoord = (nr) => { const v = $(`.lvraag[data-nr="${nr}"]`), gekozen = $('input[type="radio"]:checked', v), kort = $('input[type="text"]', v); return gekozen ? `${gekozen.value}. ${$('.lkeuzetekst', gekozen.parentElement).textContent}` : kort?.value.trim() ?? ''; };
    const vulIn = () => { for (const p of $$('[data-antwoord]')) { const a = antwoord(p.dataset.antwoord); p.hidden = false; p.textContent = a ? `Jouw antwoord: ${a}` : 'Nog niets ingevuld'; p.classList.toggle('leeg', !a); } };
    function toon(n, metFocus = true) {
      stappen.forEach((s, k) => { s.hidden = k !== n - 1; });
      knoppen.forEach((k, m) => { if (m === n - 1) k.setAttribute('aria-current', 'step'); else k.removeAttribute('aria-current'); });
      vulIn();
      if (!metFocus) return;
      const kop = $('h2', stappen[n - 1]); kop.focus({ preventScroll: true });
      // De speler blijft bovenaan staan. De nieuwe stap begint daar precies onder.
      const hoog = $('.lspeler')?.offsetHeight ?? 0; scrollTo({ top: balk.getBoundingClientRect().top + scrollY - hoog - 16 });
    }
    for (const k of $$('[data-naar]')) k.addEventListener('click', () => toon(Number(k.dataset.naar)));
    toon(1, false);
  }


  // ==================== NAKIJKEN DOOR DE DOCENT ====================

  const telling = $('.ltelling');
  if (telling) {
    const vinken = $$('[data-punten]'), tel = () => { $('.lscore', telling).textContent = vinken.reduce((n, v) => n + (v.checked ? Number(v.dataset.punten) : 0), 0); };
    telling.hidden = false; for (const v of vinken) { v.closest('label').hidden = false; v.addEventListener('change', tel); }
    $('[data-wis]', telling).addEventListener('click', () => { for (const v of vinken) v.checked = false; tel(); vinken[0]?.focus(); });
    tel();
  }
}());
