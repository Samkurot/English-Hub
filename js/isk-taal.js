'use strict';

// ISK English: de taal van de knoppen en de uitleg.
// Elke taal heeft een eigen bestand in de map isk/talen. De Engelse lessen veranderen nooit mee.
//
// Elk stukje tekst onthoudt zelf welke zin het is (data-t). Wissel je van taal, dan veranderen alleen die teksten.
// De oefening zelf blijft precies staan waar je was.

const IskTaal = (() => {
  // De volgorde, de eigen naam en een voorbeeld van een opdracht. Zo zie je meteen of het jouw taal is.
  // Een taal erbij? Maak een bestand in isk/talen en zet hem hier. hulp/isk-controle.js kijkt of alles klopt.
  const TALEN = [
    ['en', 'English', 'ltr', 'Listen. Choose the right picture.'],
    ['nl', 'Nederlands', 'ltr', 'Luister. Kies het goede plaatje.'],
    ['ar', 'العربية', 'rtl', 'استمع. اختر الصورة الصحيحة.'],
    ['fa-AF', 'دری', 'rtl', 'گوش کنید. تصویر درست را انتخاب کنید.'],
    ['tr', 'Türkçe', 'ltr', 'Dinle. Doğru resmi seç.'],
    ['uk', 'Українська', 'ltr', 'Слухай. Вибери правильний малюнок.'],
  ];
  const bestanden = {};
  let code = 'en';

  async function laad(welke) {
    bestanden[welke] ??= await haal(`isk/talen/${welke}.json`);
    return bestanden[welke];
  }
  const nu = () => bestanden[code] ?? bestanden.en;
  const isRtl = () => nu().richting === 'rtl';

  // Welke taal past bij deze browser? Iraans Perzisch (fa) is geen Dari. Daarom kiezen we Dari alleen bij fa-AF of prs.
  function raadTaal() {
    for (const wens of navigator.languages ?? [navigator.language ?? 'en']) {
      const w = wens.toLowerCase();
      if (w === 'fa-af' || w.startsWith('prs')) return 'fa-AF';
      const kort = w.split('-')[0]; if (TALEN.some(([c]) => c === kort)) return kort;
    }
    return 'en';
  }

  // Engelse stukjes in een zin die van rechts naar links loopt, krijgen een eigen richting. Zo blijft de volgorde kloppen.
  const LINKS = '\u2066', EIND = '\u2069';
  const zetApart = (zin, rtl = isRtl()) => (rtl ? zin.replace(/[A-Za-z][A-Za-z0-9'’&]*(?:[ -][A-Za-z0-9'’&]+)*/g, (stuk) => `${LINKS}${stuk}${EIND}`) : zin);
  const getal = (n) => (typeof n !== 'number' ? n : code === 'fa-AF' ? new Intl.NumberFormat('fa-AF-u-nu-arabext').format(n) : `${n}`);
  const vul = (zin, waarden) => (waarden ? zin.replace(/\{(\w+)\}/g, (heel, naam) => (naam in waarden ? getal(waarden[naam]) : heel)) : zin);

  // Een sleutel is bijvoorbeeld 'volgende', 'themas/classroom/0', 'taken/classroom-a1/taak/2' of 'woorden/pencil'.
  function zoek(bestand, sleutel) {
    const vaste = ['themas/', 'woorden/', 'taken/'].find((begin) => sleutel.startsWith(begin));
    if (!vaste) return bestand.knoppen[sleutel];
    const groep = bestand[vaste.slice(0, -1)], rest = sleutel.slice(vaste.length);
    if (vaste === 'woorden/') return groep?.[rest];
    const knip = rest.lastIndexOf('/'); return groep?.[rest.slice(0, knip)]?.[Number(rest.slice(knip + 1))];
  }
  function zin(sleutel, waarden) {
    const tekst = zoek(nu(), sleutel) ?? zoek(bestanden.en, sleutel);
    if (tekst === undefined) { if (!sleutel.startsWith('woorden/')) console.warn('Tekst ontbreekt:', sleutel); return ''; }
    return zetApart(vul(tekst, waarden));
  }

  // Dezelfde zin uit een andere taal, zonder dat de gekozen taal verandert. Handig voor het digibord en de printbladen.
  const uit = (bestand, sleutel) => zetApart(zoek(bestand, sleutel) ?? '', bestand.richting === 'rtl');

  // Een stukje tekst in de gekozen taal. Het past zich aan als je van taal wisselt.
  function tekst(sleutel, waarden, soort = 'span', kenmerken = {}) {
    const el = maak(soort, { ...kenmerken, 'data-t': sleutel }); if (waarden) el.dataset.v = JSON.stringify(waarden);
    el.textContent = zin(sleutel, waarden); return el;
  }
  // Een label dat alleen een voorleesprogramma zegt
  function label(el, sleutel, waarden) { el.dataset.tl = sleutel; if (waarden) el.dataset.v = JSON.stringify(waarden); el.setAttribute('aria-label', zin(sleutel, waarden)); return el; }
  // Verander de zin van een bestaand stukje tekst
  function zetZin(el, sleutel, waarden) { el.dataset.t = sleutel; if (waarden) el.dataset.v = JSON.stringify(waarden); else delete el.dataset.v; el.textContent = zin(sleutel, waarden); }

  function vertaalAlles(waar) {
    waar.lang = code; waar.dir = nu().richting;
    const waarden = (el) => (el.dataset.v ? JSON.parse(el.dataset.v) : undefined);
    for (const el of waar.querySelectorAll('[data-t]')) el.textContent = zin(el.dataset.t, waarden(el));
    for (const el of waar.querySelectorAll('[data-tl]')) el.setAttribute('aria-label', zin(el.dataset.tl, waarden(el)));
    waar.classList.toggle('isk-schrift', isRtl()); waar.classList.toggle('isk-alleenengels', code === 'en');
  }
  async function zet(welke) { const c = TALEN.some(([naam]) => naam === welke) ? welke : 'en'; await Promise.all([laad('en'), laad(c)]); code = c; }

  // In het Engels is de betekenis van een woord het woord zelf.
  const zetEngels = (woorden) => { bestanden.en.woorden = Object.fromEntries(Object.entries(woorden).map(([id, w]) => [id, w.en])); };

  const engels = (sleutel) => zoek(bestanden.en, sleutel) ?? '';

  return { TALEN, zetEngels, engels, code: () => code, isRtl, raadTaal, laad, zet, uit, zin, tekst, label, zetZin, vertaalAlles };
})();
