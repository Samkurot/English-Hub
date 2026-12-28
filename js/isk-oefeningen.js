'use strict';

// ISK English: de oefeningen tekenen.
// Dit bestand maakt van elke stap uit een les iets waar je op kunt klikken. De inhoud komt uit isk/lessen.
// Of een antwoord goed is, beslist js/isk-nakijken.js. Geluid komt uit js/isk-geluid.js en de taal uit js/isk-taal.js.
//
// Je kunt alles doen met een klik, een tik of de Tab-toets met Enter. Slepen hoeft nergens.

const IskOefeningen = (() => {
  const { tekst: t, label, zetZin } = IskTaal, N = IskNakijken;
  let gegevens = {};   // { woorden, beelden, instellingen, bewaar }
  const zetGegevens = (nieuw) => { gegevens = { ...gegevens, ...nieuw }; };
  const leest = () => gegevens.instellingen.steun === 'lees';   // Listen and read
  const woord = (id) => gegevens.woorden[id];


  // ==================== STUKJES ====================

  // Engels blijft altijd Engels, en loopt altijd van links naar rechts.
  const en = (soort, tekst, kenmerken = {}) => maak(soort, { ...kenmerken, lang: 'en', dir: 'ltr' }, tekst);
  const plaat = (naam, alt = '') => maak('img', { src: `isk/plaatjes/${naam}.svg`, alt, width: '120', height: '120', draggable: 'false' });
  const teken = (naam) => maak('span', { class: `i i-${naam}`, 'aria-hidden': 'true' });
  const naam = (wie) => gegevens.beelden.personen[wie]?.naam ?? wie;
  const hoofd = (wie) => maak('span', { class: 'isk-hoofd' }, plaat(wie, naam(wie)));

  function knop(sleutel, doe, { lijn = false, voor, na, soort = 'knop' } = {}) {
    const el = maak('button', { type: 'button', class: `${soort}${lijn ? ' lijn' : ''}` }, ...(voor ? [teken(voor)] : []), t(sleutel), ...(na ? [teken(na)] : []));
    el.addEventListener('click', doe); return el;
  }
  function husselen(rij) { const uit = [...rij]; for (let i = uit.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [uit[i], uit[j]] = [uit[j], uit[i]]; } return uit; }
  // Het goede antwoord staat zo min mogelijk twee keer achter elkaar op dezelfde plek.
  let vorigePlek = -1;
  function wisselPlek(opties, goed) {
    let rij = opties;
    for (let keer = 0; keer < 6; keer += 1) { rij = husselen(opties); if (opties.length < 2 || rij.findIndex((o) => o.id === goed) !== vorigePlek) break; }
    vorigePlek = rij.findIndex((o) => o.id === goed); return rij;
  }
  const beeldVan = (kaart) => kaart.beeld ?? woord(kaart.woord).beeld;
  const engelsVan = (kaart) => kaart.tekst ?? woord(kaart.woord).en;
  const alsLijst = (soort, dingen, klas) => maak(soort, { class: klas }, ...dingen.map((ding) => maak('li', {}, ding)));


  // ==================== GELUID ====================

  // De naam van een letter. In Brits Engels heet de z 'zed'. Een Amerikaanse stem zegt anders 'zee'.
  const letterRegel = (id) => ({ id: `letter/${id}`, tekst: id.toUpperCase(), ...(id === 'z' && { zeg: 'zed' }) });

  // Maakt van een verwijzing de regels die je hoort: 'gesprek', 'gesprek/r3', 'woord:pencil' of 'letter:a'
  function regelsVan(les, verwijzingen = []) {
    return verwijzingen.flatMap((ver) => {
      if (ver.startsWith('woord:')) { const id = ver.slice(6); return [{ id: `woord/${id}`, tekst: woord(id).en }]; }
      if (ver.startsWith('letter:')) { const id = ver.slice(7); return [letterRegel(id)]; }
      const [stuk, regel] = ver.split('/');
      return les.teksten[stuk].filter((r) => !regel || r.id === regel).map((r) => ({ ...r, id: `${les.id}/${stuk}/${r.id}` }));
    });
  }

  // Een kleine ronde knop die één zin of woord voorleest. Is er geen geluid? Dan verdwijnt hij.
  function luisterknop(regel, sleutel = 'speel') {
    const el = label(maak('button', { type: 'button', class: 'isk-luister' }, teken('speel')), sleutel);
    el.addEventListener('click', (gebeurtenis) => {
      gebeurtenis.stopPropagation(); if (el.classList.contains('bezig')) { IskGeluid.stop(); return; }
      IskGeluid.speel([regel], { traag: gegevens.traag, opStand: (stand) => { el.classList.toggle('bezig', stand === 'speelt'); el.firstChild.className = `i i-${stand === 'speelt' ? 'stop' : 'speel'}`; } });
    });
    return el;
  }

  // De speler: een grote knop, langzamer, pauze, stop en de tekst.
  // bijGehoord: alles is een keer helemaal gespeeld. bijTekst: de tekst is te zien. bijDocent: de docent leest voor.
  const spelers = new Set();
  function maakSpeler(les, verwijzingen, { bijGehoord, bijTekst, bijDocent, groot = false } = {}) {
    const regels = regelsVan(les, verwijzingen), gehoord = new Set(), gesprek = regels.some((r) => r.wie) && (regels.length > 1 || !groot);
    let gevraagd = false, stand = 'stil', eerder = false, zelf = false;
    const zien = () => leest() || gevraagd || zelf;

    const hoofdteken = teken('speel'), hoofdtekst = t('speel'), hoofdknop = maak('button', { type: 'button', class: `isk-speel${groot ? ' groot' : ''}` }, maak('span', { class: 'isk-speelrond' }, hoofdteken), hoofdtekst);
    const stopknop = knop('stop', () => IskGeluid.stop(), { soort: 'isk-klein', voor: 'stop' }); stopknop.hidden = true;
    const traag = knop('langzaam', () => { gegevens.traag = !gegevens.traag; for (const s of spelers) s.zet(); }, { soort: 'isk-klein', voor: 'slak' });
    const tekstknop = knop('toonTekst', () => { gevraagd = !gevraagd; zet(); }, { soort: 'isk-klein', voor: 'tekst' });
    const lijst = maak('ol', { class: `isk-regels${gesprek ? '' : ' kort'}` });
    const rijen = regels.map((regel, i) => {
      const zin = en('span', regel.tekst, { class: 'isk-zin' }), stipjes = maak('span', { class: 'isk-stipjes', 'aria-hidden': 'true' }, maak('i'), maak('i'), maak('i'));
      const los = label(maak('button', { type: 'button', class: 'isk-luister' }, teken('speel')), 'speel');
      los.addEventListener('click', () => speel([regel], [i]));
      const rij = maak('li', {}, ...(regel.wie ? [hoofd(regel.wie)] : []), maak('div', { class: 'isk-ballon' }, ...(regel.wie ? [en('b', naam(regel.wie))] : []), zin, stipjes), ...(gesprek ? [los] : []));
      lijst.append(rij); return { rij, zin, stipjes, los };
    });

    function speel(welke, plekken) {
      IskGeluid.speel(welke, {
        traag: gegevens.traag,
        opStand: (nieuw, plek) => { stand = nieuw; for (const { rij } of rijen) rij.classList.remove('nu'); if (nieuw !== 'stil') rijen[plekken[plek]].rij.classList.add('nu'); if (nieuw === 'speelt' && plek > 0) gehoord.add(plekken[plek - 1]); zet(); },
        klaar: () => { eerder = true; gehoord.add(plekken.at(-1)); if (gehoord.size === regels.length) bijGehoord?.(); zet(); },
        mislukt: () => zet(),
      });
    }
    hoofdknop.addEventListener('click', () => { if (stand === 'speelt') IskGeluid.pauze(); else if (stand === 'pauze') IskGeluid.verder(); else speel(regels, regels.map((_, i) => i)); });

    // Er is geen geluid: de docent leest voor, of je leest het zelf
    const script = maak('div', { class: 'isk-script', hidden: '' }, t('voorleestekst', undefined, 'b'), maak('ol', { lang: 'en', dir: 'ltr' }, ...regels.map((r) => maak('li', {}, ...(r.wie ? [maak('b', {}, `${naam(r.wie)}: `)] : []), r.tekst))));
    const gelezen = t('teltAlsLezen', undefined, 'p', { class: 'isk-klein-tekst', hidden: '' });
    const stil = maak('div', { class: 'isk-stil', hidden: '' }, teken('stil'), maak('div', {}, t('geenGeluid', undefined, 'b'), t('geenGeluidUitleg', undefined, 'p')),
      maak('div', { class: 'knoppen' }, knop('docentLeest', () => { script.hidden = false; bijDocent?.(); }, { lijn: true, voor: 'docent' }), knop('leesZelf', () => { zelf = true; gelezen.hidden = false; zet(); }, { lijn: true, voor: 'lezen' }),
        knop('geluidOpnieuw', () => { gegevens.instellingen.geluid = true; IskGeluid.zetAan(true); }, { lijn: true, voor: 'luisteren' })), script, gelezen);

    const knoppen = maak('div', { class: 'isk-spelknoppen' }, hoofdknop, maak('div', { class: 'isk-spelrij' }, stopknop, traag, tekstknop));
    const el = maak('div', { class: 'isk-speler' }, knoppen, lijst, stil);
    function zet() {
      const kan = IskGeluid.kan(regels), ziet = zien();
      knoppen.hidden = !kan; stil.hidden = kan; lijst.hidden = !gesprek && !ziet;
      for (const { zin, stipjes, los } of rijen) { zin.hidden = !ziet; stipjes.hidden = ziet; los.hidden = !kan; }
      hoofdteken.className = `i i-${stand === 'speelt' ? 'pauze' : 'speel'}`; zetZin(hoofdtekst, stand === 'speelt' ? 'pauze' : stand === 'pauze' ? 'doorgaan' : eerder ? 'opnieuw' : 'speel');
      stopknop.hidden = stand === 'stil'; traag.setAttribute('aria-pressed', Boolean(gegevens.traag));
      tekstknop.hidden = leest() || zelf; zetZin(tekstknop.querySelector('[data-t]'), gevraagd ? 'verbergTekst' : 'toonTekst'); tekstknop.setAttribute('aria-pressed', gevraagd);
      if (ziet) bijTekst?.();
    }
    const speler = { el, zet, regels }; spelers.add(speler); zet(); return speler;
  }
  IskGeluid.bijVerandering(() => verversSpelers());
  function verversSpelers() { for (const s of spelers) if (s.el.isConnected || !s.gezien) { s.zet(); if (s.el.isConnected) s.gezien = true; } else spelers.delete(s); }


  // ==================== KAARTJES DIE ERBIJ HOREN ====================

  function maakRooster(welk, { knoppen, bijKeuze } = {}) {
    const r = gegevens.beelden.roosters[welk], rijen = {};
    const cel = (inhoud) => maak('span', { class: 'isk-cel' }, inhoud);
    const lijst = maak('div', { class: `isk-rooster${r.koppen ? '' : ' plaatjes'}`, lang: 'en', dir: 'ltr' }, maak('b', { class: 'isk-roosterkop' }, r.kop), ...(r.koppen ? [maak('div', { class: 'isk-rij kop' }, ...r.koppen.map(cel))] : []));
    r.rijen.forEach((rij) => {
      const cellen = rij.cellen ? rij.cellen.map(cel) : rij.woorden.map((id) => cel(plaat(woord(id).beeld, woord(id).en)));
      const el = maak(knoppen ? 'button' : 'div', { class: 'isk-rij', ...(knoppen && { type: 'button' }) }, ...cellen);
      if (knoppen) el.addEventListener('click', () => bijKeuze(rij.id));
      rijen[rij.id] = el; lijst.append(el);
    });
    return { el: lijst, rijen };
  }

  const maakMenu = () => maak('div', { class: 'isk-menu', lang: 'en', dir: 'ltr' }, maak('b', {}, gegevens.beelden.menu.kop), maak('ul', {}, ...gegevens.beelden.menu.rijen.map((rij) => maak('li', {}, plaat(woord(rij.woord).beeld), maak('span', {}, rij.en), maak('b', {}, rij.prijs)))));

  function maakPlattegrond({ kiesbaar = [], namen = true, bijKeuze } = {}) {
    const p = gegevens.beelden.plattegrond, [breed, hoog] = p.maat, vlak = maak('div', { class: 'isk-plan' }, maak('img', { src: `isk/plaatjes/${p.beeld}.svg`, alt: '', width: breed, height: hoog, draggable: 'false' })), plekken = {};
    const zetOp = (el, [x, y, b, h]) => { el.style.left = `${(x / breed) * 100}%`; el.style.top = `${(y / hoog) * 100}%`; if (b) { el.style.width = `${(b / breed) * 100}%`; el.style.height = `${(h / hoog) * 100}%`; } };
    const lijntjes = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); lijntjes.setAttribute('viewBox', `0 0 ${breed} ${hoog}`); lijntjes.setAttribute('aria-hidden', 'true'); vlak.append(lijntjes);
    Object.entries(p.plekken).forEach(([id, plek]) => {
      const mag = kiesbaar.includes(id); if (plek.gang && !mag) return;
      const el = maak(mag ? 'button' : 'span', { class: `isk-plek ${id}${mag ? ' kies' : ''}${plek.gang ? ' gang' : ''}`, ...(mag && { type: 'button', 'aria-label': plek.en, lang: 'en' }) }, ...(namen && !plek.gang ? [en('span', plek.en)] : []));
      zetOp(el, plek.vak); if (mag) el.addEventListener('click', () => bijKeuze(id)); plekken[id] = el; vlak.append(el);
    });
    const start = maak('span', { class: 'isk-hier' }, teken('persoon')); label(start, 'hierBenJe'); start.setAttribute('role', 'img'); zetOp(start, p.ingang); vlak.append(start);
    // Een route tekenen. Bij een tip zie je alleen het begin.
    function toonRoute(id, deel) {
      const punten = p.routes[id]; if (!punten) return; const tot = deel ? punten.slice(0, Math.max(2, punten.length - 1)) : punten;
      const lijn = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); lijn.setAttribute('points', tot.map((punt) => punt.join(',')).join(' ')); lijntjes.replaceChildren(lijn);
    }
    const uitleg = namen ? maak('ul', { class: 'isk-planlijst', lang: 'en', dir: 'ltr' }, ...Object.values(p.plekken).filter((plek) => plek.woord && !/^room/.test(plek.woord)).map((plek) => maak('li', {}, plaat(woord(plek.woord).beeld), plek.en))) : null;
    return { el: maak('div', { class: 'isk-planvak' }, vlak, ...(uitleg ? [uitleg] : [])), plekken, toonRoute };
  }

  function maakBij(bij) {
    if (!bij) return null;
    if (bij === 'menu') return { el: maakMenu() };
    if (bij === 'plattegrond') return maakPlattegrond();
    return maakRooster(bij.split(':')[1]);
  }

  // De woorden van de les met hun betekenis. Die komen pas na een poging.
  function maakWoordhulp(les) {
    const ids = [...les.doelwoorden, ...les.hulpwoorden];
    return alsLijst('ul', ids.map((id) => maak('span', { class: 'isk-woordrij' }, ...(woord(id).beeld ? [plaat(woord(id).beeld)] : [maak('span', { class: 'isk-geenplaat' })]), maak('span', {}, en('b', woord(id).en), t(`woorden/${id}`, undefined, 'span', { class: 'isk-vertaald' })), luisterknop({ id: `woord/${id}`, tekst: woord(id).en }))), 'isk-woordhulp');
  }


  // ==================== DE OEFENING ====================

  // Elke soort oefening is een functie die { el, hint, voorbeeld } teruggeeft.
  //   el          wat je ziet
  //   voorbeeld   laat het goede antwoord zien, na een tweede fout
  // Ze vertellen aan 'kader' wat je hebt gekozen. Het kader telt de fouten en geeft de tips.

  function maakOefening(stap, les, { bijKlaar, hulpUit = false } = {}) {
    const st = { fouten: 0, gehad: new Set(), klaar: false, hulp: false, gehoord: false, tekst: false, docent: false };
    const noteer = { bijGehoord: () => { if (!st.klaar) st.gehoord = true; }, bijTekst: () => { if (!st.klaar) st.tekst = true; }, bijDocent: () => { if (!st.klaar) st.docent = true; } };
    const meldvak = maak('div', { class: 'isk-meld', role: 'status' }), hintvak = maak('div', { class: 'isk-hint', hidden: '' }), hulpvak = maak('div', { class: 'isk-hulpvak', hidden: '' });
    const bij = maakBij(stap.bij), begrip = woord(stap.begrip);

    function meld(soort, ...zinnen) { meldvak.className = `isk-meld ${soort}`; meldvak.replaceChildren(teken({ goed: 'vink', fout: 'lamp', voorbeeld: 'kijk' }[soort]), maak('div', {}, ...zinnen.map((z, i) => t(z, undefined, i ? 'p' : 'b')))); }
    function toonWoordhulp() {
      if (hulpvak.childElementCount || !les.doelwoorden) return;
      const binnen = maak('div', { hidden: '' }), open = knop('woordhulp', () => { binnen.hidden = !binnen.hidden; open.setAttribute('aria-expanded', !binnen.hidden); if (!binnen.childElementCount) binnen.append(maakWoordhulp(les)); if (!st.klaar) st.hulp = true; }, { soort: 'isk-klein', voor: 'woorden' });
      open.setAttribute('aria-expanded', 'false'); hulpvak.append(open, binnen); hulpvak.hidden = false;
    }

    // ---------- De tips ----------
    function toonHint(gekozen) {
      const h = stap.hint ?? { soort: 'opnieuw' }, doos = [], speelEven = (regels, opStand) => { if (IskGeluid.kan(regels)) IskGeluid.speel(regels, { traag: true, opStand }); };
      const zetHint = (sleutel, ...dingen) => { hintvak.replaceChildren(maak('div', { class: 'isk-hintkop' }, teken('lamp'), t(sleutel, undefined, 'p')), ...dingen); hintvak.hidden = false; };
      const laatHoren = (verwijzing) => { const speler = maakSpeler(les, [verwijzing], noteer); zetHint('hint-luister', speler.el); speelEven(speler.regels); };
      if (h.soort === 'verschil') {
        // Twee plaatjes naast elkaar, groot en met hun eigen woord. Bij een potlood en een pen zie je de punt van dichtbij.
        const opties = stap.opties ?? [], a = opties.find((o) => o.id === gekozen), b = opties.find((o) => o.id === stap.goed);
        for (const kaart of [a, b].filter((k) => k?.woord)) {
          const beeld = plaat(beeldVan(kaart)), zoom = woord(kaart.woord).zoom; if (zoom) { beeld.classList.add('dichtbij'); beeld.style.transformOrigin = kaart.beeld ? '50% 50%' : `${zoom[0]}% ${zoom[1]}%`; if (kaart.beeld) beeld.classList.remove('dichtbij'); }
          const zin = en('span', woord(kaart.woord).en); zin.hidden = !leest(); doos.push(maak('div', { class: 'isk-verschil' }, maak('span', { class: 'isk-lens' }, beeld), zin, luisterknop({ id: `woord/${kaart.woord}`, tekst: woord(kaart.woord).en })));
        }
        zetHint('hint-verschil', maak('div', { class: 'isk-verschillen' }, ...doos));
        const regels = [a, b].filter((k) => k?.woord).map((k) => ({ id: `woord/${k.woord}`, tekst: woord(k.woord).en }));
        return speelEven(regels, (stand, plek) => doos.forEach((d, i) => d.classList.toggle('nu', stand === 'speelt' && i === plek)));
      }
      if (h.soort === 'woord') {
        const w = woord(h.woord ?? stap.begrip), regel = { id: `woord/${h.woord ?? stap.begrip}`, tekst: w.en }; zetHint('hint-woord', maak('div', { class: 'isk-verschillen' }, maak('div', { class: 'isk-verschil' }, ...(w.beeld && !N.metPlaatjes(stap) ? [maak('span', { class: 'isk-lens' }, plaat(w.beeld))] : []), ...(N.metPlaatjes(stap) ? [] : [en('span', w.en)]), luisterknop(regel))));
        return speelEven([regel]);
      }
      if (h.soort === 'paar' || h.soort === 'gat' || h.soort === 'begin') return zetHint(`hint-${h.soort}`);
      if (h.soort === 'weg') { deel.toonRoute?.(h.route ?? stap.goed, true); return zetHint('hint-weg'); }
      if (h.soort === 'lees' || h.soort === 'tijd') { (bij?.rijen ?? deel.rijen)?.[h.rij]?.classList.add('kijkhier'); if (h.regel) return laatHoren(h.regel); return zetHint(`hint-${h.soort}`); }
      if (h.soort === 'tel') { const speler = maakSpeler(les, h.regel ? [h.regel] : stap.hoor, noteer); zetHint('hint-tel', speler.el); return speelEven(speler.regels); }
      if (h.soort === 'luister' || h.soort === 'opnieuw') { const wat = h.regel ?? stap.hoor?.at(-1); return wat ? laatHoren(wat) : zetHint('hint-precies'); }
      return zetHint(`hint-${h.soort}`);
    }

    // ---------- Wat de oefening aan het kader vertelt ----------
    const kader = {
      st, noteer, bij, hulpUit,
      // Dezelfde fout twee keer telt maar één keer.
      fout(sleutel, { gekozen = sleutel, tweede } = {}) {
        if (st.klaar || st.gehad.has(sleutel)) return; st.gehad.add(sleutel); st.fouten += 1; toonWoordhulp();
        if (st.fouten === 1) { meld('fout', 'probeerNog'); toonHint(gekozen); return; }
        hintvak.hidden = true; meld('voorbeeld', 'kijkVoorbeeld', ...(tweede ? [] : ['straksNog']));
        if (tweede) tweede(); else { deel.voorbeeld(); kader.sluit(); }
      },
      goed() { if (st.klaar) return; hintvak.hidden = true; meld('goed', st.fouten || st.hulp ? 'goedHulp' : 'goed', ...(st.fouten >= 2 ? ['straksNog'] : [])); kader.sluit(); },
      sluit() { if (st.klaar) return; toonWoordhulp(); st.klaar = true; el.classList.add('af'); bijKlaar?.({ u: N.uitkomst(st), m: N.manier(stap, st), begrip: stap.begrip }); },
      hulp() { if (!st.klaar) st.hulp = true; },
    };

    const verwijzingen = stap.hoor ?? [], pre = les.niveau === 'pre-a1' || les.id === 'letters';
    const speler = verwijzingen.length ? maakSpeler(les, verwijzingen, { ...noteer, groot: verwijzingen.length === 1 && regelsVan(les, verwijzingen).length === 1 }) : null;
    const deel = SOORTEN[stap.soort](stap, les, kader);
    const vraag = stap.vraag ? maak('div', { class: 'isk-vraag' }, en('p', stap.vraag), luisterknop({ id: `${les.id}/${stap.id}/vraag`, tekst: stap.vraag })) : null;
    const el = maak('div', { class: `isk-oefening soort-${stap.soort}${pre ? ' pre' : ''}` }, ...[bij?.el, speler?.el, vraag, deel.el, meldvak, hintvak, hulpvak].filter(Boolean));
    return { el, begrip, staat: st };
  }


  // ==================== DE SOORTEN ====================

  // Een knop met een plaatje. Een voorleesprogramma zegt 'Plaatje 1': het woord zou het antwoord verraden.
  // Zie je de plaatjes niet goed? Dan kies je uit woorden in je eigen taal.
  function maakPlaatknop(kaart, nr, doe) {
    const el = maak('button', { type: 'button', class: 'isk-optie metplaat' }, plaat(beeldVan(kaart)), en('span', engelsVan(kaart), { class: 'isk-optienaam', hidden: '' }));
    label(el, 'plaatje', { n: nr }); el.addEventListener('click', doe); return el;
  }
  function maakWoordknop(kaart, doe) {
    const el = maak('button', { type: 'button', class: 'isk-optie woord' }, t(`woorden/${kaart.woord}`));
    el.addEventListener('click', doe); return el;
  }
  function maakTekstknop(kaart, les, doe) { const el = maak('button', { type: 'button', class: 'isk-optie tekst' }, en('span', kaart.tekst)); el.addEventListener('click', doe); return el; }
  const zegVan = (kaart, les, stap) => ({ id: `${les.id}/${stap.id}/${kaart.id}`, tekst: kaart.zeg ?? engelsVan(kaart) });
  function zetTeken(el, soort) { el.classList.add(soort); el.querySelector('.isk-teken')?.remove(); el.append(maak('span', { class: 'isk-teken' }, teken(soort === 'mis' ? 'sluit' : 'vink'), ...(soort === 'mis' ? [t('nietGoed', undefined, 'span', { class: 'verborgen' })] : []))); if (soort === 'mis') el.setAttribute('aria-disabled', 'true'); }

  // Eén antwoord kiezen: 'kies', 'wijs' en 'dialoog'
  function maakKeuze(stap, les, kader, { klas = '', bijGoed } = {}) {
    const rij = wisselPlek(stap.opties, stap.goed), beelden = N.metPlaatjes(stap), knoppen = {}, vak = maak('div', { class: 'isk-keuze' });
    const kies = (kaart) => {
      const el = knoppen[kaart.id]; if (kader.st.klaar || el.classList.contains('mis')) return;
      if (N.kijkNa(stap, kaart.id).goed) { wijsAan(); kader.goed(); return; }
      zetTeken(el, 'mis'); kader.fout(kaart.id);
    };
    function wijsAan() {
      zetTeken(knoppen[stap.goed], 'goed'); for (const el of Object.values(knoppen)) el.setAttribute('aria-disabled', 'true');
      for (const kaart of rij) if (beelden) { const el = knoppen[kaart.id], naamvak = el.querySelector('.isk-optienaam'); if (naamvak && kaart.id === stap.goed) { naamvak.hidden = false; el.removeAttribute('data-tl'); el.setAttribute('aria-label', engelsVan(kaart)); } }
      bijGoed?.();
    }
    function teken1() {
      const woorden = beelden && gegevens.instellingen.woordenIpvBeeld; if (woorden && IskTaal.code() === 'en') kader.noteer.bijTekst();
      rij.forEach((kaart, i) => { knoppen[kaart.id] = woorden ? maakWoordknop(kaart, () => kies(kaart)) : beelden ? maakPlaatknop(kaart, i + 1, () => kies(kaart)) : maakTekstknop(kaart, les, () => kies(kaart)); });
      const lijst = alsLijst('ul', rij.map((kaart) => (beelden ? knoppen[kaart.id] : maak('div', { class: 'isk-optierij' }, knoppen[kaart.id], luisterknop(zegVan(kaart, les, stap))))), `isk-opties ${beelden ? 'beelden' : 'teksten'} n${rij.length} ${klas}`);
      const wissel = beelden ? knop(woorden ? 'beeldenTerug' : 'woordenIpvBeeld', () => { gegevens.instellingen.woordenIpvBeeld = !woorden; gegevens.bewaar(); if (!kader.st.klaar) { teken1(); vak.querySelector('.isk-optie').focus(); } }, { soort: `isk-klein${woorden ? '' : ' isk-verstopt'}`, voor: woorden ? 'kijk' : 'tekst' }) : null;
      vak.replaceChildren(lijst, ...(wissel ? [wissel] : []));
    }
    teken1();
    return { el: vak, voorbeeld: wijsAan };
  }

  const SOORTEN = {
    kies: (stap, les, kader) => maakKeuze(stap, les, kader),
    wijs: (stap, les, kader) => maakKeuze(stap, les, kader, { klas: stap.tafel ? 'tafel' : '' }),

    // Vul een gesprek aan: je hoort wat de ander zegt en kiest de zin die past.
    dialoog(stap, les, kader) {
      const speler = maakSpeler(les, stap.voor, kader.noteer), gat = maak('span', { class: 'isk-leeg' }, '…'), rij = maak('div', { class: 'isk-gatregel' }, hoofd(stap.wie), maak('div', { class: 'isk-ballon ik' }, en('b', naam(stap.wie)), gat));
      const keuze = maakKeuze(stap, les, kader, { bijGoed: () => gat.replaceWith(en('span', stap.opties.find((o) => o.id === stap.goed).tekst, { class: 'isk-zin' })) });
      return { el: maak('div', {}, maak('div', { class: 'isk-gesprek' }, speler.el, rij), keuze.el), voorbeeld: keuze.voorbeeld };
    },

    // Kies een ding en geef het aan de goede persoon
    geef(stap, les, kader) {
      const rij = wisselPlek(stap.opties, stap.goed), dingen = {}, mensen = {}, vak = maak('div'); let ding = null;
      const zet = () => { for (const [id, el] of Object.entries(dingen)) el.setAttribute('aria-pressed', id === ding); wie.classList.toggle('wacht', !ding); };
      const kiesDing = (id) => { if (kader.st.klaar || dingen[id].classList.contains('mis')) return; ding = id; zet(); };
      function kiesPersoon(id) {
        if (kader.st.klaar) return; if (!ding) { lijst.classList.remove('kijkhier'); void lijst.offsetWidth; lijst.classList.add('kijkhier'); return; }
        const uit = N.kijkNa(stap, { ding, persoon: id }); if (uit.goed) { geefHet(); kader.goed(); return; }
        const fout = ding; if (uit.fout.includes('ding')) { zetTeken(dingen[ding], 'mis'); ding = null; }
        kader.fout(`${fout}-${id}`, { gekozen: uit.fout.includes('ding') ? fout : stap.goed }); zet();
      }
      function geefHet() { for (const el of [...Object.values(dingen), ...Object.values(mensen)]) el.setAttribute('aria-disabled', 'true'); zetTeken(dingen[stap.goed], 'goed'); zetTeken(mensen[stap.aan], 'goed'); mensen[stap.aan].append(maak('span', { class: 'isk-gekregen' }, plaat(beeldVan(stap.opties.find((o) => o.id === stap.goed))))); }
      const woorden = gegevens.instellingen.woordenIpvBeeld;
      rij.forEach((kaart, i) => { dingen[kaart.id] = woorden ? maakWoordknop(kaart, () => kiesDing(kaart.id)) : maakPlaatknop(kaart, i + 1, () => kiesDing(kaart.id)); });
      stap.personen.forEach((id) => { const el = maak('button', { type: 'button', class: 'isk-persoon' }, plaat(id), en('b', naam(id))); el.addEventListener('click', () => kiesPersoon(id)); mensen[id] = el; });
      const lijst = alsLijst('ul', rij.map((k) => dingen[k.id]), `isk-opties beelden n${rij.length}`), wie = alsLijst('ul', stap.personen.map((id) => mensen[id]), 'isk-personen');
      vak.append(lijst, maak('span', { class: 'isk-naar', 'aria-hidden': 'true' }, teken('omlaag')), wie); zet();
      return { el: vak, voorbeeld: geefHet };
    },

    // Twee kaarten die bij elkaar horen. Elk paar krijgt hetzelfde nummer.
    koppel(stap, les, kader) {
      const links = {}, rechts = {}, klaar = new Set(); let gekozen = null; const rijR = husselen(stap.rechts);
      const zet = () => { for (const [id, el] of Object.entries(links)) if (!klaar.has(id)) el.setAttribute('aria-pressed', id === gekozen); };
      function maakLinks(kaart) {
        const el = maak('button', { type: 'button', class: 'isk-paar' });
        if (kaart.wie) el.append(plaat(kaart.wie), en('b', naam(kaart.wie)));
        else if (kaart.zegWoord) { const zin = en('span', woord(kaart.zegWoord).en, { class: 'isk-zin' }); el.append(maak('span', { class: 'isk-speelrond klein' }, teken('speel')), zin); hoorKaarten.push({ el, zin }); label(el, 'luisterEerstEven'); } else el.append(en('span', kaart.tekst));
        el.addEventListener('click', () => {
          if (klaar.has(kaart.id) || kader.st.klaar) return; gekozen = kaart.id; zet();
          if (kaart.zegWoord) IskGeluid.speel([{ id: `woord/${kaart.zegWoord}`, tekst: woord(kaart.zegWoord).en }], { traag: gegevens.traag, klaar: () => { gehoord.add(kaart.id); if (gehoord.size === stap.links.length) kader.noteer.bijGehoord(); } });
        });
        return el;
      }
      function maakRechts(kaart, nr) { const el = maak('button', { type: 'button', class: 'isk-paar' }); if (kaart.woord) { el.append(plaat(beeldVan(kaart))); label(el, 'plaatje', { n: nr }); } else el.append(en('span', kaart.tekst)); el.addEventListener('click', () => kiesRechts(kaart.id)); return el; }
      function kiesRechts(id) {
        if (kader.st.klaar || rechts[id].classList.contains('goed')) return; if (!gekozen) { kolomL.classList.remove('kijkhier'); void kolomL.offsetWidth; kolomL.classList.add('kijkhier'); return; }
        const dit = gekozen; if (N.kijkNa(stap, { links: dit, rechts: id }).goed) { zetPaar(dit); if (klaar.size === stap.links.length) kader.goed(); return; }
        rechts[id].classList.remove('schud'); void rechts[id].offsetWidth; rechts[id].classList.add('schud');
        kader.fout(`${dit}-${id}`, { gekozen: dit, tweede: () => { zetPaar(dit); if (klaar.size === stap.links.length) kader.sluit(); } });
      }
      function zetPaar(id) { klaar.add(id); gekozen = null; for (const el of [links[id], rechts[stap.paren[id]]]) { zetTeken(el, 'goed'); el.setAttribute('aria-disabled', 'true'); el.removeAttribute('aria-pressed'); el.append(maak('span', { class: 'isk-paarnr' }, `${klaar.size}`)); } zet(); }
      const hoorKaarten = [], gehoord = new Set();
      for (const kaart of stap.links) links[kaart.id] = maakLinks(kaart); rijR.forEach((kaart, i) => { rechts[kaart.id] = maakRechts(kaart, i + 1); });
      const metKnop = (kaart, el) => (kaart.tekst && les.id !== 'letters' ? maak('div', { class: 'isk-optierij' }, el, luisterknop(zegVan(kaart, les, stap))) : el);
      const kolomL = alsLijst('ul', stap.links.map((k) => metKnop(k, links[k.id])), 'isk-kolom'), kolomR = alsLijst('ul', rijR.map((k) => metKnop(k, rechts[k.id])), 'isk-kolom');
      // Hoor je de woorden? Dan zie je ze pas als je erom vraagt, of als er geen geluid is.
      const vak = maak('div', {}, maak('div', { class: `isk-koppel${N.metPlaatjes({ opties: stap.rechts }) ? ' beelden' : ''}` }, kolomL, kolomR));
      if (hoorKaarten.length) {
        let gevraagd = false; const toon = knop('toonTekst', () => { gevraagd = !gevraagd; zetTekst(); }, { soort: 'isk-klein', voor: 'tekst' });
        const zetTekst = () => { const geluid = IskGeluid.kan(stap.links.map((k) => ({ id: `woord/${k.zegWoord}` }))), ziet = leest() || gevraagd || !geluid; for (const { el, zin } of hoorKaarten) { zin.hidden = !ziet; el.classList.toggle('metzin', ziet); } toon.hidden = leest() || !geluid; zetZin(toon.querySelector('[data-t]'), gevraagd ? 'verbergTekst' : 'toonTekst'); if (ziet) kader.noteer.bijTekst(); };
        vak.append(toon); spelers.add({ el: vak, zet: zetTekst }); zetTekst();
      }
      return { el: vak, voorbeeld() { for (const kaart of stap.links) if (!klaar.has(kaart.id)) zetPaar(kaart.id); } };
    },

    volgorde: (stap, les, kader) => maakRij(stap, les, kader), zin: (stap, les, kader) => maakRij(stap, les, kader),

    // Kies een woord voor elke lege plek
    woordbank(stap, les, kader) {
      const gaten = Object.keys(stap.goed), vast = new Set(); let gevuld = {}, actief = gaten[0]; const woordVan = (id) => stap.woorden.find((w) => w.id === id).tekst;
      const gatknop = Object.fromEntries(gaten.map((gat, i) => { const el = maak('button', { type: 'button', class: 'isk-gat', dir: 'ltr' }); el.addEventListener('click', () => { if (vast.has(gat) || kader.st.klaar) return; if (gevuld[gat]) { delete gevuld[gat]; } actief = gat; zet(); }); el.dataset.nr = i + 1; return [gat, el]; }));
      const bank = husselen(stap.woorden).map((w) => { const el = en('button', w.tekst, { type: 'button', class: 'isk-woordkaart' }); el.dataset.w = w.id; el.addEventListener('click', () => { if (kader.st.klaar || Object.values(gevuld).includes(w.id)) return; const gat = !gevuld[actief] ? actief : gaten.find((g) => !gevuld[g]); if (!gat) return; gevuld[gat] = w.id; actief = gaten.find((g) => !gevuld[g]) ?? gat; zet(); }); return el; });
      const controleer = knop('controleer', () => {
        const uit = N.kijkNa(stap, gevuld); if (uit.goed) { vul(); kader.goed(); return; }
        for (const gat of gaten) if (uit.fout.includes(gat)) delete gevuld[gat]; else vast.add(gat); actief = uit.fout[0]; zet(); kader.fout(`keer ${kader.st.fouten + 1}`);
      });
      function zet() {
        for (const gat of gaten) { const el = gatknop[gat], id = gevuld[gat]; if (id) { el.textContent = woordVan(id); el.lang = 'en'; el.removeAttribute('data-tl'); el.setAttribute('aria-label', woordVan(id)); } else { el.textContent = ''; label(el, 'gat', { n: Number(el.dataset.nr) }); } el.classList.toggle('vol', Boolean(id)); el.classList.toggle('vast', vast.has(gat)); el.classList.toggle('actief', !kader.st.klaar && gat === actief && !id); }
        for (const el of bank) { const op = Object.values(gevuld).includes(el.dataset.w); el.classList.toggle('op', op); el.setAttribute('aria-disabled', op); }
        controleer.disabled = gaten.some((gat) => !gevuld[gat]);
      }
      function vul() { gevuld = { ...stap.goed }; for (const gat of gaten) vast.add(gat); zet(); controleer.hidden = true; for (const el of bank) el.setAttribute('aria-disabled', 'true'); klaarknoppen.hidden = false; }
      const heel = (regel) => regel.delen.map((d) => (typeof d === 'string' ? d : woordVan(stap.goed[d.gat]))).join(''), klaarknoppen = maak('div', { class: 'isk-naluister', hidden: '' }, ...stap.regels.map((regel, i) => maak('p', {}, en('span', heel(regel)), luisterknop({ id: `${les.id}/${stap.id}/r${i + 1}`, wie: regel.wie, tekst: heel(regel) }))));
      const zinnen = maak('ol', { class: 'isk-regels gaten' }, ...stap.regels.map((regel) => maak('li', {}, ...(regel.wie ? [hoofd(regel.wie)] : []), maak('div', { class: 'isk-ballon', lang: 'en', dir: 'ltr' }, ...(regel.wie ? [maak('b', {}, naam(regel.wie))] : []), maak('span', { class: 'isk-zin' }, ...regel.delen.map((d) => (typeof d === 'string' ? d : gatknop[d.gat])))))));
      zet();
      return { el: maak('div', {}, zinnen, alsLijst('ul', bank, 'isk-bank'), maak('div', { class: 'knoppen' }, controleer), klaarknoppen), voorbeeld: vul };
    },

    // Tik op een regel van het rooster
    rooster(stap, les, kader) {
      const mis = new Set(), r = maakRooster(stap.rooster, { knoppen: true, bijKeuze(id) { if (kader.st.klaar || mis.has(id)) return; if (N.kijkNa(stap, id).goed) { wijs(); kader.goed(); return; } mis.add(id); zetTeken(r.rijen[id], 'mis'); kader.fout(id); } });
      const wijs = () => { zetTeken(r.rijen[stap.goed], 'goed'); for (const el of Object.values(r.rijen)) el.setAttribute('aria-disabled', 'true'); };
      return { el: r.el, rijen: r.rijen, voorbeeld: wijs };
    },

    // Tik op een plek op de plattegrond
    plattegrond(stap, les, kader) {
      const mis = new Set(), p = maakPlattegrond({ kiesbaar: stap.opties, namen: Boolean(stap.namen) || leest(), bijKeuze(id) { if (kader.st.klaar || mis.has(id)) return; if (N.kijkNa(stap, id).goed) { wijs(); kader.goed(); return; } mis.add(id); zetTeken(p.plekken[id], 'mis'); kader.fout(id); } });
      const wijs = () => { zetTeken(p.plekken[stap.goed], 'goed'); p.toonRoute(stap.goed); for (const id of stap.opties) p.plekken[id].setAttribute('aria-disabled', 'true'); };
      return { el: p.el, toonRoute: p.toonRoute, voorbeeld: wijs };
    },
  };

  // Kaarten op volgorde zetten: plaatjes ('volgorde') of woorden ('zin')
  function maakRij(stap, les, kader) {
    const beelden = N.metPlaatjes(stap), rij = [], kaarten = {}; let vast = 0; const hoe = beelden ? husselen(stap.kaarten) : stap.kaarten;
    const antwoord = maak('ol', { class: `isk-antwoord${beelden ? ' beelden' : ''}`, dir: 'ltr' }), bank = maak('ul', { class: `isk-bank${beelden ? ' beelden' : ''}`, dir: 'ltr' });
    hoe.forEach((kaart, i) => {
      const el = beelden ? maakPlaatknop(kaart, i + 1, () => tik(kaart.id)) : en('button', kaart.tekst, { type: 'button', class: 'isk-woordkaart' }); if (!beelden) el.addEventListener('click', () => tik(kaart.id));
      kaarten[kaart.id] = el; bank.append(maak('li', {}, el));
    });
    const controleer = knop('controleer', () => {
      const uit = N.kijkNa(stap, rij); if (uit.goed) { legGoed(); kader.goed(); return; }
      vast = Math.max(uit.vast, 1); if (!uit.vast) rij.splice(0, rij.length, stap.goed[0]); else rij.splice(uit.vast); zet(); kader.fout(`keer ${kader.st.fouten + 1}`);
    });
    function tik(id) { if (kader.st.klaar) return; const plek = rij.indexOf(id); if (plek < 0) rij.push(id); else if (plek >= vast) rij.splice(plek, 1); else return; zet(); kaarten[id].focus({ preventScroll: true }); }
    function zet() {
      antwoord.replaceChildren(...stap.goed.map((_, i) => { const id = rij[i], li = maak('li', { class: id ? (i < vast ? 'vast' : 'vol') : 'leeg' }, maak('span', { class: 'isk-nr', 'aria-hidden': 'true' }, `${i + 1}`)); if (id) li.append(kaarten[id]); return li; }));
      bank.replaceChildren(...hoe.filter((k) => !rij.includes(k.id)).map((k) => maak('li', {}, kaarten[k.id]))); bank.hidden = rij.length === hoe.length;
      controleer.disabled = rij.length !== stap.goed.length;
    }
    const regel = { id: `${les.id}/${stap.id}/zin`, tekst: stap.goed.map((id) => engelsVan(stap.kaarten.find((k) => k.id === id))).join(' ') }, na = maak('div', { class: 'isk-naluister', hidden: '' }, ...(beelden || les.id === 'letters' ? [] : [maak('p', {}, en('span', regel.tekst), luisterknop(regel))]));
    function legGoed() { vast = stap.goed.length; rij.splice(0, rij.length, ...stap.goed); zet(); controleer.hidden = tip.hidden = true; na.hidden = false; for (const el of Object.values(kaarten)) el.setAttribute('aria-disabled', 'true'); antwoord.classList.add('goed'); }
    const tip = t('haalWeg', undefined, 'p', { class: 'isk-klein-tekst' }); zet();
    return { el: maak('div', {}, antwoord, bank, tip, maak('div', { class: 'knoppen' }, controleer), na), voorbeeld: legGoed };
  }

  return { zetGegevens, gegevens: () => gegevens, verversSpelers, maakOefening, maakSpeler, maakBij, maakRooster, maakPlattegrond, maakMenu, luisterknop, letterRegel, regelsVan, en, plaat, teken, knop, hoofd, naam, alsLijst, husselen, beeldVan, engelsVan };
})();
