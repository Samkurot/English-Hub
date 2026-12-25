'use strict';

// English Hub: welk stuk van een oefening wil je gebruiken?
// De docent kiest hiermee een onderdeel voor een les. De leerling kiest hiermee wat hij zelf wil oefenen.
//
// Een "doel" is het adres van lesmateriaal:
//   grammar/a2/will                  een grammaticales
//   reading/uk/windrush-day/a1       een leesles
//   text/A2-R1-7KQ2M9                een tekst uit de generator (de code staat onder de tekst)
//   worksheet/a2/will/kies/B7K4R2M9-3   een werkblad uit de generator: de les, de soort en de code
//   writing-practice/a2-informeel    de oefeningen bij een schrijfles
//   writing/A2-I-01                  een hele schrijfopdracht
//   library/<nummer>                 een les uit de centrale bibliotheek. Het nummer hoort bij één vaste versie.

const Materiaalkiezer = (() => {
  const { maak, icoon, t, knop, vraag, tel, vink } = School;

  function lees(doel) {
    const [module, ...rest] = String(doel).split('/');
    const niveau = module === 'reading' ? rest.pop() : undefined;
    return { module, id: rest.join('/'), niveau };
  }

  // Een rij rondjes met hele zinnen
  function rondjes(naam, keuzes, bijKeuze) {
    return maak('div', { class: 'keuzerij', role: 'radiogroup', 'aria-label': naam }, keuzes.map(({ kop, uitleg, taal = 'en' }, i) => {
      const rondje = maak('input', { type: 'radio', name: `kies-${naam.toLowerCase().replace(/\W/g, '')}`, value: i, autocomplete: 'off' });
      rondje.checked = i === 0;
      rondje.addEventListener('change', () => bijKeuze(i));
      return maak('label', { class: 'keuze' }, rondje, maak('span', { class: 'keuzetekst' }, maak('b', { lang: taal }, kop), uitleg && maak('span', { class: 'zacht' }, uitleg)));
    }));
  }

  // Vierkante vakjes met nummers. Je kunt er meer dan één kiezen.
  function nummers(aantal, gekozen, woord, bijKeuze) {
    return maak('div', { class: 'nummerrij', role: 'group', 'aria-label': `${woord}s` }, Array.from({ length: aantal }, (_, i) => {
      const vakje = maak('input', { type: 'checkbox', autocomplete: 'off', 'aria-label': `${woord} ${i + 1}` });
      vakje.checked = gekozen.has(i);
      vakje.addEventListener('change', () => { if (vakje.checked) gekozen.add(i); else gekozen.delete(i); bijKeuze(); });
      return maak('label', { class: 'keuze' }, vakje, maak('span', { class: 'optie' }, `${i + 1}`));
    }));
  }

  // Maakt het keuzevak. bijKlaar krijgt de gekozen bron.
  async function maakKeuze(doel, { docent = false, knoptekst, bijKlaar }) {
    const { module, id, niveau } = lees(doel);
    const klaar = (maakBron) => maak('div', { class: 'knoppen' }, knop([knoptekst, icoon('pijl')], 'knop', () => bijKlaar(maakBron())));

    if (module === 'library') return maak('div', {}, maak('p', {}, t('You use this version of the lesson. A later correction does not change the work of your pupils.', 'Je gebruikt deze versie van de les. Een latere verbetering verandert het werk van je leerlingen niet.')), klaar(() => ({ module, versie: id })));

    if (module === 'writing') {
      if (!docent) return maak('div', {}, maak('p', {}, t('You get help with your plan, words and sentences.', 'Je krijgt hulp bij je plan, je woorden en je zinnen.')), klaar(() => ({ module, opdracht: id, kader: true, controle: true })));
      const kader = vink('Writing frame: plan, words and sentence starters', 'Schrijfkader: plan, woorden en beginzinnen', { checked: true });
      const controle = vink('Computer check before handing in', 'Automatische controle vóór het inleveren', { checked: true });
      const aan = (vakje) => vakje.querySelector('input').checked;
      return maak('div', {}, kader, controle, klaar(() => ({ module, opdracht: id, kader: aan(kader), controle: aan(controle) })));
    }

    const keuzes = await vraag('GET', `/api/materiaal/keuzes?${new URLSearchParams({ module, id, ...(niveau && { niveau }) })}`);
    const telling = maak('p', { class: 'zacht', role: 'status' });

    if (module === 'worksheet') {
      const [map, les, soort, code] = id.split('/');
      return maak('div', {}, maak('h3', {}, keuzes.titel), maak('p', {}, `${keuzes.ondertitel} · ${tel(keuzes.vragen, 'question')}`), maak('p', { class: 'zacht' }, t('The same sentences as on paper. Pupils can click and type.', 'Dezelfde zinnen als op papier. Leerlingen kunnen klikken en typen.')), klaar(() => ({ module, les: `${map}/${les}`, soort, code })));
    }

    if (module === 'grammar') {
      let oefening = 0;
      const gekozen = new Set([0]);
      const vak = maak('div');
      const toon = () => {
        const { slides } = keuzes.oefeningen[oefening];
        telling.textContent = tel([...gekozen].reduce((som, n) => som + slides[n], 0), 'question');
      };
      const slides = () => { gekozen.clear(); gekozen.add(0); vak.replaceChildren(nummers(keuzes.oefeningen[oefening].slides.length, gekozen, 'Slide', toon)); toon(); };
      slides();
      return maak('div', {}, maak('h3', {}, t('Choose an exercise', 'Kies een oefening')),
        rondjes('Exercise', keuzes.oefeningen.map((o, i) => ({ kop: `${i + 1}. ${o.titel}`, uitleg: `${'★'.repeat(o.moeilijk ?? 1)} ${['', 'Easy', 'Medium', 'Difficult'][o.moeilijk ?? 1]}`, taal: 'nl' })), (i) => { oefening = i; slides(); }),
        maak('h3', {}, t('Choose one or more slides', 'Kies één of meer slides')), vak, telling,
        klaar(() => { if (!gekozen.size) throw new School.ServerFout(400, { en: 'Choose at least one slide.', nl: 'Kies minstens één slide.' }); return { module, les: id, oefening, slides: [...gekozen] }; }));
    }

    if (module === 'reading' || module === 'text') {
      const gekozen = new Set(keuzes.delen.map((_, i) => i).filter((i) => docent || i < 2));
      const toon = () => { telling.textContent = tel(keuzes.delen.reduce((som, deel, i) => som + (gekozen.has(i) ? deel.vragen : 0), 0), 'question'); };
      toon();
      return maak('div', {}, maak('h3', {}, t('Choose the parts', 'Kies de delen')), maak('p', { class: 'zacht' }, maak('span', { lang: 'en' }, keuzes.titel)),
        maak('div', { class: 'delenkeuze' }, keuzes.delen.map((deel, i) => {
          const vakje = vink(`Part ${i + 1} · ${deel.kop} · ${tel(deel.vragen, 'question')}`, null, { checked: gekozen.has(i) });
          vakje.querySelector('input').addEventListener('change', ({ target }) => { if (target.checked) gekozen.add(i); else gekozen.delete(i); toon(); });
          return vakje;
        })), telling,
        klaar(() => {
          if (!gekozen.size) throw new School.ServerFout(400, { en: 'Choose at least one part.', nl: 'Kies minstens één deel.' });
          const delen = [...gekozen].sort((a, b) => a - b);
          return module === 'text' ? { module, code: id, delen } : { module, thema: id, niveau, delen };
        }));
    }

    let onderdeel = 0;
    return maak('div', {}, maak('h3', {}, t('Choose an exercise', 'Kies een oefening')),
      rondjes('Exercise', keuzes.onderdelen.map((o) => ({ kop: o.kop, uitleg: `${o.opdracht} · ${o.vragen ? tel(o.vragen, 'question') : 'open writing'}` })), (i) => { onderdeel = i; }),
      klaar(() => ({ module, les: id, onderdeel })));
  }

  return { lees, maakKeuze };
})();
