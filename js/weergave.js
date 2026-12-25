'use strict';

// English Hub: laat een vraag, een tekst, een ingeleverde brief en feedback zien.
// De speler (js/speler.js) en de nakijkpagina van de docent (js/klassen.js) gebruiken dit allebei.
// maakTekst(), maakBrief(), maakBron() en metOpmaak() komen uit js/leeshulp.js en js/schrijfhulp.js.

const Weergave = (() => {
  const { maak, icoon, t } = School;
  const vertaald = (nl) => (nl ? [' ', maak('span', { class: 'vertaald', lang: 'nl' }, nl)] : []);
  const opmaak = (tekst) => metOpmaak(String(tekst), (n) => maak('span', { class: 'gatnummer' }, `${n}`));


  // ==================== TEKSTEN BIJ DE VRAGEN ====================

  // De tekst die bij een deel hoort, of niets. gat is het nummer van de lege plek waar je nu bent.
  function maakBijTekst(inhoud, deelNummer, { antwoorden = {}, gat = null, naarVraag = null } = {}) {
    const deel = inhoud.delen[deelNummer];
    const vragen = inhoud.vragen.filter((v) => v.deel === deelNummer);
    const maakGat = (n) => {
      const vraag = vragen.find((v) => v.gat === n);
      const gekozen = antwoorden[vraag?.id];
      const tekst = gekozen === undefined ? '' : vraag.type === 'kies' ? (deel.zinnen ? 'ABCDEFGH'[gekozen] : vraag.opties[gekozen]) : gekozen;
      const vak = maak(naarVraag ? 'button' : 'span', { class: `leesgat ${n === gat ? 'nu' : ''} ${tekst ? 'vol' : ''}`.replace(/\s+/g, ' ').trim(), ...(naarVraag && { type: 'button', 'aria-label': `Gap ${n}${tekst ? `: ${tekst}` : ', no answer yet'}` }) }, maak('span', { class: 'gatnummer' }, `${n}`), tekst || '…');
      if (naarVraag) vak.addEventListener('click', () => naarVraag(vraag.id));
      return vak;
    };
    if (inhoud.vorm === 'lezen') {
      return maakTekst(inhoud.teksten[deel.tekst], inhoud, { fotos: inhoud.fotos ?? {}, foto: Boolean(inhoud.fotos), ...(deel.gaten && { maakGat }) });
    }
    if (inhoud.gatentekst) return maak('div', { class: 'brief gatenbrief', lang: 'en' }, inhoud.gatentekst.split(/\n\s*\n/).map((stuk) => maak('p', { class: 'briefdeel' }, metOpmaak(stuk, maakGat))));
    if (inhoud.brief) return maak('div', {}, inhoud.situatie && maak('p', { class: 'situatie', lang: 'en' }, [].concat(inhoud.situatie)[0]), maakBrief(inhoud.brief));
    return null;
  }


  // ==================== EEN VRAAG ====================

  let teller = 0;

  // Maakt één vraag. bijKeuze krijgt het nieuwe antwoord, en of het meteen opgeslagen moet worden.
  // Met vast: true kun je niets veranderen, bijvoorbeeld bij het nakijken.
  function maakVraag(vraag, { waarde, bijKeuze = () => {}, vast = false, taal = 'nl' }) {
    const id = `vraag-${++teller}`;
    const kop = [
      vraag.verhaal && maak('h3', { lang: 'en' }, vraag.verhaal),
      vraag.opdracht && maak('p', { class: 'eigen', lang: taal }, opmaak(vraag.opdracht)),
      vraag.woord && maak('p', { class: 'opgave', lang: 'nl' }, `${vraag.woordUitleg}: `, maak('b', { lang: 'en' }, vraag.woord)),
      vraag.nl && maak('p', { class: 'opgave', lang: 'nl' }, maak('span', { class: 'nl' }, 'NL'), vraag.nl),
      vraag.ervoor && maak('p', { class: 'zin van', lang: 'en' }, opmaak(vraag.ervoor)),
      vraag.vraag && maak('p', { class: `vraagtekst ${/\*/.test(vraag.vraag) ? 'nadruk' : ''}`.trim(), lang: 'en' }, opmaak(vraag.vraag)),
    ];
    const maker = { kies: kiesvraag, typ: typvraag, woord: woordvraag, orden: ordenvraag, volgorde: volgordevraag }[vraag.type];
    return maak('div', { class: 'vraagvak', id }, maak('div', { id: `${id}-kop`, class: 'vraagkop' }, kop), maker(vraag, { waarde, bijKeuze, vast, id }));
  }

  // Een zin met een lege plek. Op die plek komt iets anders, zoals een vak om in te typen.
  function metPlek(zin, plek) {
    const [voor, na = ''] = zin.split('___');
    return maak('p', { class: 'zin', lang: 'en' }, opmaak(voor), plek, opmaak(na));
  }

  function kiesvraag(vraag, { waarde, bijKeuze, vast, id }) {
    const kort = vraag.opties.length <= 4 && vraag.opties.every((o) => o.length <= 14) && !vraag.letters;
    const rij = maak('div', { class: `keuzerij ${vraag.stijl === 'letters' ? 'letters' : kort ? 'kort' : ''}`.trim(), role: 'radiogroup', 'aria-labelledby': `${id}-kop` }, vraag.opties.map((optie, i) => {
      const rondje = maak('input', { type: 'radio', name: id, value: i, disabled: vast, autocomplete: 'off' });
      rondje.checked = waarde === i;
      rondje.addEventListener('change', () => bijKeuze(i, true));
      return maak('label', { class: 'keuze' }, rondje, vraag.letters && maak('span', { class: 'letter', 'aria-hidden': 'true' }, 'ABCDEFGH'[i]), maak('span', { class: 'optie', lang: 'en' }, optie));
    }));
    return maak('div', {}, vraag.zin && metPlek(vraag.zin, maak('span', { class: 'plek' }, maak('span', { class: 'verborgen' }, 'gap'))), rij);
  }

  function typvraag(vraag, { waarde, bijKeuze, vast, id }) {
    const vak = maak('input', { type: 'text', class: `invoer ${vraag.lang ? 'heel' : 'ruim'}`, lang: 'en', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 300, disabled: vast, 'aria-labelledby': `${id}-kop`, 'aria-label': 'Your answer' });
    vak.value = waarde ?? '';
    vak.addEventListener('input', () => bijKeuze(vak.value, false));
    vak.addEventListener('change', () => bijKeuze(vak.value, true));
    if (!vraag.zin) return maak('div', {}, vak);
    return maak('div', {}, metPlek(vraag.zin, vraag.foutWoord ? maak('span', { class: 'foutwoord' }, vraag.foutWoord) : maak('span', { class: 'plek' }, maak('span', { class: 'verborgen' }, 'gap'))),
      maak('p', { class: 'klein' }, t(vraag.foutWoord ? 'Correct the wrong part.' : 'Type the missing words.', vraag.foutWoord ? 'Verbeter het foute stuk.' : 'Typ de woorden die er ontbreken.')), vak);
  }

  // Zoek het foute woord: elk woord is een knop
  function woordvraag(vraag, { waarde, bijKeuze, vast }) {
    const knoppen = [];
    const zet = (n) => { for (const [nummer, knop] of knoppen) knop.setAttribute('aria-pressed', nummer === n); };
    const vak = maak('div', { class: 'zoekzin', lang: 'en' }, vraag.regels.map((regel) => (regel.tekst ? maak('p', { class: 'zin' }, regel.tekst) : maak('div', { class: 'woorden' }, regel.woorden.map(({ t: woord, n }) => {
      if (n === undefined) return maak('span', {}, woord);
      const knop = maak('button', { type: 'button', class: 'woord', disabled: vast }, woord);
      knop.addEventListener('click', () => { zet(n); bijKeuze(n, true); });
      knoppen.push([n, knop]);
      return knop;
    })))));
    zet(waarde);
    return vak;
  }

  // Woorden op volgorde zetten: klik op een woord om het in je zin te zetten, en nog een keer om het weg te halen
  function ordenvraag(vraag, { waarde, bijKeuze, vast }) {
    let gekozen = [...(waarde ?? [])];
    const zin = maak('div', { class: 'woorden zinregel', lang: 'en', 'aria-label': 'Your sentence', role: 'group' });
    const bank = maak('div', { class: 'woorden bank', lang: 'en', 'aria-label': 'Words', role: 'group' });
    const zet = (nieuw, focus) => { gekozen = nieuw; bijKeuze(gekozen.length ? gekozen : null, true); teken(); focus?.()?.focus(); };
    function teken() {
      const vol = gekozen.length === vraag.nodig;
      zin.replaceChildren(...(gekozen.length ? gekozen.map((n, plaats) => {
        const woord = vraag.woorden[n];
        const knop = maak('button', { type: 'button', class: 'woord', disabled: vast, 'aria-label': `Remove ${woord}` }, plaats === 0 ? woord[0].toUpperCase() + woord.slice(1) : woord);
        knop.addEventListener('click', () => zet(gekozen.filter((x) => x !== n), () => bank.querySelector(`[data-n="${n}"]`)));
        return knop;
      }) : [maak('span', { class: 'klein' }, t('Click the words in the right order.', 'Klik de woorden aan in de goede volgorde.'))]), ...(vol ? [maak('span', { class: 'punt' }, vraag.einde)] : []));
      bank.replaceChildren(...vraag.woorden.map((woord, n) => {
        const weg = gekozen.includes(n);
        const knop = maak('button', { type: 'button', class: `woord ${weg ? 'is-weg' : ''}`.trim(), disabled: vast || weg || vol, 'data-n': n }, woord);
        knop.addEventListener('click', () => zet([...gekozen, n], () => bank.querySelector('button:not(:disabled)') ?? zin.querySelector('button:last-of-type')));
        return knop;
      }));
    }
    teken();
    return maak('div', { class: 'ordenvak' }, zin, bank);
  }

  // Stukken tekst op volgorde zetten
  function volgordevraag(vraag, { waarde, bijKeuze, vast }) {
    const volgorde = waarde?.every((n) => n !== null) ? waarde : vraag.stukken.map((_, i) => i);
    const lijst = maak('ol', { class: 'sorteerlijst', lang: 'en' }, volgorde.map((n) => maak('li', { 'data-n': n, 'data-naam': vraag.stukken[n].slice(0, 40) }, maak('span', { class: 'sorteertekst' }, vraag.stukken[n]))));
    if (vast) return lijst;
    const lees = () => [...lijst.children].map((rij) => Number(rij.dataset.n));
    const bevestig = maak('div', { class: 'knoppen' });
    if (!waarde) bevestig.append(School.knop('This is my order', 'knop lijn', () => { bijKeuze(lees(), true); bevestig.remove(); }));
    const vak = maak('div', {}, lijst, bevestig);
    maakSorteerbaar(lijst, () => { bijKeuze(lees(), true); bevestig.remove(); });
    return vak;
  }


  // ==================== DE UITSLAG ====================

  function maakAntwoord(uitslag, { docent = false, taal = 'nl' } = {}) {
    const { goed, punten, max, jouw, juist, uitleg } = uitslag;
    const deels = !goed && punten > 0;
    return maak('div', { class: `antwoordvak ${goed ? 'is-goed' : 'is-fout'}` },
      maak('p', { class: 'oordeel' }, maak('b', {}, goed ? 'Correct' : deels ? `Partly correct: ${punten} of ${max}` : jouw ? 'Not correct' : 'No answer')),
      jouw && maak('p', { class: 'antwoordregel' }, docent ? 'Answer: ' : 'Your answer: ', maak('span', { lang: 'en' }, jouw)),
      !goed && juist && maak('p', { class: 'antwoordregel' }, 'Right answer: ', maak('b', { lang: 'en' }, juist)),
      (uitleg ?? []).map((regel) => maak('p', { lang: taal }, metTaal(regel, taal).flatMap((stuk) => (typeof stuk === 'string' ? opmaak(stuk) : stuk)))));
  }

  // Alle vragen onder elkaar, met de uitslag erbij
  function maakUitslaglijst(inhoud, uitslag, { docent = false } = {}) {
    return inhoud.delen.map((deel, d) => {
      const vragen = inhoud.vragen.filter((v) => v.deel === d);
      const vorige = inhoud.delen[d - 1];
      return maak('section', { class: 'kaart uitslagdeel' },
        maak('h3', {}, vorige?.kop === deel.kop ? `${deel.kop} · ${vragen[0].id}–${vragen.at(-1).id}` : deel.kop),
        maak('p', { class: 'zacht', lang: inhoud.taal }, opmaak(deel.opdracht)),
        maak('ol', { class: 'uitslaglijst' }, vragen.map((vraag) => maak('li', { class: `vraag ${uitslag[vraag.id].goed ? 'is-goed' : 'is-fout'}` }, maak('span', { class: 'nr' }, vraag.id),
          maak('div', {}, korteVraag(vraag, inhoud), maakAntwoord(uitslag[vraag.id], { docent, taal: inhoud.uitlegtaal }))))));
    });
  }

  // De vraag als gewone tekst, voor in de uitslag
  function korteVraag(vraag, inhoud) {
    const zin = vraag.zin?.replace('___', vraag.foutWoord ? `*${vraag.foutWoord}*` : '…');
    const regels = vraag.type === 'woord' ? vraag.regels.map((r) => r.tekst ?? r.woorden.map((w) => w.t).join(' ')).join('\n') : null;
    const tekst = [vraag.vraag, vraag.ervoor, zin, regels, vraag.type === 'orden' && !vraag.nl && vraag.woorden.join(' / ')].filter(Boolean).join('\n') || (vraag.gat ? `Gap ${vraag.gat}` : '');
    return maak('div', { class: 'kortevraag' }, vraag.nl && maak('p', { lang: 'nl' }, maak('span', { class: 'nl' }, 'NL'), vraag.nl), vraag.opdracht && maak('p', { lang: inhoud.taal }, opmaak(vraag.opdracht)), vraag.woord && maak('p', { lang: 'en' }, maak('b', {}, vraag.woord)), tekst && maak('p', { class: 'zin', lang: 'en' }, opmaak(tekst)));
  }


  // ==================== SCHRIJVEN ====================

  const kop = (en, nl, soort = 'h2') => maak(soort, {}, maak('span', { lang: 'en' }, en), vertaald(nl));
  const punt = ([en, nl]) => maak('li', { lang: 'en' }, en, vertaald(nl));

  // De opdracht: de situatie, de taak en de punten die erin moeten
  function maakOpdracht(inhoud, { kopjes = 'h2' } = {}) {
    return [
      inhoud.situatie && [kop('Situation', 'De situatie', kopjes), maak('p', { lang: 'en' }, inhoud.situatie, vertaald(inhoud.situatieNl))],
      inhoud.bron && maakBron(inhoud.bron),
      kop('Your task', 'Je opdracht', kopjes), maak('p', { lang: 'en' }, maak('b', {}, inhoud.taak), vertaald(inhoud.taakNl)),
      inhoud.punten?.length > 0 && maak('ul', { class: 'punten' }, inhoud.punten.map(punt)),
    ].flat();
  }

  // De tekst van de leerling, precies zoals die is getypt. Dit is altijd gewone tekst en nooit code.
  function maakTekstvel(werk, inhoud) {
    return maak('div', { class: 'brief leerlingtekst', lang: 'en' }, inhoud.onderwerp && werk.onderwerp && maak('p', { class: 'briefdeel onderwerp' }, maak('span', { class: 'veldnaam' }, 'Subject: '), werk.onderwerp), maak('p', { class: 'briefdeel' }, werk.tekst));
  }

  // De rubric met de punten die de docent heeft gegeven
  function maakRubricUitslag(rubric, punten, { nl = false } = {}) {
    return maak('ul', { class: 'rubricuitslag' }, rubric.criteria.map((c, i) => {
      const p = punten[i];
      const tekst = p === undefined ? null : c.tekst[rubric.stappen.indexOf(p)] ?? rubric.stapnamen[rubric.stappen.indexOf(p)];
      return maak('li', {}, maak('span', { class: 'letter' }, p === undefined ? '–' : `${p}`), maak('div', {}, maak('b', { lang: 'en' }, c.naam), maak('p', { lang: 'en' }, tekst ?? 'Not marked', nl && p !== undefined && vertaald(c.tekstNl?.[rubric.stappen.indexOf(p)]))));
    }));
  }

  return { maakBijTekst, maakVraag, maakAntwoord, maakUitslaglijst, maakOpdracht, maakTekstvel, maakRubricUitslag, kop, punt, vertaald, opmaak };
})();
