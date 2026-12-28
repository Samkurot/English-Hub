'use strict';

// ISK English voor leerlingen (isk.html).
//   isk.html                          het begin: probeer het, kies een onderwerp of ga verder
//   isk.html?les=classroom-a1         één les
//   isk.html?les=classroom-a1#wil     één stap van een les. Zo kan een docent naar een plek in de les linken.
//   isk.html?les=letters              de letters en klanken
//   isk.html?les=nogeens              opnieuw oefenen wat moeilijk was
//   isk.html?taal=ar                  meteen in een taal: en, nl, ar, fa-AF, tr of uk. Kan ook samen met een les.
//
// De lessen staan in isk/lessen. Hoe je er zelf een maakt, staat in isk/LEES-MIJ.md.

(() => {
  const { tekst: t, label, zin, zetZin } = IskTaal, N = IskNakijken, O = IskOefeningen, { en, plaat, teken, knop, alsLijst } = O;
  const vak = document.getElementById('isk'), pagina = maak('div', { class: 'isk-pagina' });
  const opSite = location.pathname.endsWith('.html') || location.pathname.endsWith('/');   // de openbare website. Anders zijn we in de docentenbibliotheek.
  const hier = location.pathname;
  let overzicht, woorden, letters; const lessen = {};

  const stand = () => IskOpslag.stand(), instel = () => stand().instellingen;
  const thema = (id) => overzicht.themas.find((th) => th.id === id);
  const haalLes = async (id) => (lessen[id] ??= await haal(`isk/lessen/${id}.json`));
  const rustig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;


  // ==================== NAAR EEN ANDERE PAGINA ====================

  function link(zoek, klas, ...binnen) {
    const el = maak('a', { href: `${hier}${zoek}`, class: klas }, ...binnen);
    el.addEventListener('click', (gebeurtenis) => { if (gebeurtenis.ctrlKey || gebeurtenis.metaKey || gebeurtenis.shiftKey) return; gebeurtenis.preventDefault(); ga(zoek); });
    return el;
  }
  function ga(zoek) { history.pushState(null, '', `${hier}${zoek}`); toonPagina(true); }
  function vulPagina(titel, ...binnen) { IskGeluid.stop(); pagina.replaceChildren(...binnen); document.title = `${titel ? `${titel} - ` : ''}ISK English - English Hub`; }
  function naarBoven(focus) { if (!focus) return; const kop = pagina.querySelector('h1, h2'); if (kop) { kop.tabIndex = -1; kop.focus({ preventScroll: true }); } vak.scrollIntoView({ block: 'start' }); }

  let nummer = 0;
  async function toonPagina(focus = false) {
    const mijn = nummer += 1, id = new URLSearchParams(location.search).get('les');
    try {
      if (!id) toonBegin(); else if (id === 'letters') toonLetters(); else if (id === 'nogeens') await toonNogEens(() => mijn === nummer);
      else if (!N.alleLessen(overzicht).some((les) => les.id === id)) toonBegin('geenLes');
      else { const les = await haalLes(id); if (mijn !== nummer) return; toonLes(les, location.hash.slice(1)); }
    } catch (fout) { if (mijn === nummer) toonFout(fout); return; }
    for (const el of document.querySelectorAll('.zij a')) { const waar = new URL(el.href); if (waar.pathname === location.pathname) { if ((waar.search === '?les=letters') === (id === 'letters')) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); } }
    if (mijn === nummer) naarBoven(focus);
  }
  function toonFout(fout) {
    console.error(fout);
    pagina.replaceChildren(maak('div', { class: 'kaart isk-melding', lang: 'en', dir: 'ltr' }, maak('h1', {}, 'This page does not work now'), maak('p', {}, 'Check your internet and try again.'), maak('p', { lang: 'nl' }, fout.dicht ?? 'De pagina kan niet worden geladen. Controleer je internet en probeer het nog een keer.')));
  }


  // ==================== DE BALK BOVENAAN ====================
  // Taal, leeshulp, instellingen en de knop voor docenten staan altijd op dezelfde plek.

  const taalnaam = maak('span', {}), vensters = maak('div', {}); let taalvenster, instelvenster;
  function maakVenster(kop, ...binnen) {
    const sluit = maak('button', { type: 'button', class: 'isk-sluit' }, teken('sluit')), el = maak('dialog', { class: 'isk-venster' }, maak('div', { class: 'isk-vensterkop' }, t(kop, undefined, 'h2'), sluit), ...binnen);
    label(sluit, 'sluit'); sluit.addEventListener('click', () => el.close()); el.addEventListener('click', (g) => { if (g.target === el) el.close(); }); vensters.append(el); return el;
  }

  async function kiesTaal(code) {
    try { await IskTaal.zet(code); } catch { return; }   // geen internet? Dan blijft de oude taal staan
    instel().taal = code; IskOpslag.bewaar(); werkBij();
  }
  function werkBij() {
    IskTaal.vertaalAlles(vak); const [code, naam] = IskTaal.TALEN.find(([c]) => c === IskTaal.code()); taalnaam.textContent = naam; taalnaam.lang = code;
    const voet = document.querySelector('.hubvoet'); if (voet?.querySelector('[data-t]')) IskTaal.vertaalAlles(voet);
    for (const el of vak.querySelectorAll('[data-taal]')) el.setAttribute('aria-pressed', el.dataset.taal === IskTaal.code());
  }
  function maakTaalknoppen(metVoorbeeld) {
    return maak('ul', { class: `isk-talen${metVoorbeeld ? ' lang' : ''}` }, ...IskTaal.TALEN.map(([code, naam, richting, voorbeeld]) => {
      const el = maak('button', { type: 'button', 'data-taal': code, lang: code, dir: richting }, maak('b', {}, naam), ...(metVoorbeeld ? [maak('span', {}, voorbeeld), ...(code === 'en' ? [maak('em', {}, 'English only')] : [])] : []));
      el.setAttribute('aria-pressed', code === IskTaal.code()); el.addEventListener('click', () => kiesTaal(code)); return maak('li', {}, el);
    }));
  }

  // Vertelt aan de kaarten op de pagina dat er iets is veranderd: 'steun' (leeshulp of geluid) of 'hulp'
  const meldAan = (wat) => { for (const el of pagina.querySelectorAll(`[data-hoort="${wat}"]`)) el.dispatchEvent(new CustomEvent(wat)); };
  const steunknoppen = {};
  function kiesSteun(steun) { instel().steun = steun; IskOpslag.bewaar(); zetSteun(); O.verversSpelers(); meldAan('steun'); }
  function zetSteun() { for (const [naam, el] of Object.entries(steunknoppen)) el.setAttribute('aria-pressed', naam === (instel().steun ?? 'luister')); vak.classList.toggle('isk-lees', instel().steun === 'lees'); }

  function maakBalk() {
    taalvenster = maakVenster('taalKies', t('taalUitleg', undefined, 'p'), maakTaalknoppen(true));
    const taal = maak('button', { type: 'button', class: 'isk-balkknop taal' }, teken('taal'), taalnaam); label(taal, 'taalKies'); taal.addEventListener('click', () => taalvenster.showModal());
    for (const [steun, sleutel, icoontje] of [['luister', 'luisterEerst', 'luisteren'], ['lees', 'luisterLees', 'lezen']]) { const el = knop(sleutel, () => kiesSteun(steun), { soort: '', voor: icoontje }); steunknoppen[steun] = el; }
    const schakel = label(maak('div', { class: 'schakel isk-steun', role: 'group' }, ...Object.values(steunknoppen)), 'leessteun');
    const tandwiel = maak('button', { type: 'button', class: 'isk-balkknop' }, teken('instel'), t('instellingen')); tandwiel.addEventListener('click', () => { vulInstellingen(); instelvenster.showModal(); });
    const docent = maak('a', { class: 'isk-balkknop', href: opSite ? 'isk-docent.html' : '/isk-docent' }, teken('docent'), t('docent'));
    return maak('div', { class: 'isk-balk' }, taal, schakel, maak('div', { class: 'isk-balkrechts' }, tandwiel, docent));
  }

  // ---------- Instellingen: geluid en bewaren ----------
  function maakSchuif(sleutel, uitleg, aan, doe) {
    const el = maak('button', { type: 'button', class: 'isk-schuif', role: 'switch', 'aria-checked': `${aan}` }, maak('span', { class: 'isk-schuifknop', 'aria-hidden': 'true' }), maak('span', {}, t(sleutel, undefined, 'b'), ...(uitleg ? [t(uitleg)] : [])));
    el.addEventListener('click', () => { const nieuw = el.getAttribute('aria-checked') !== 'true'; el.setAttribute('aria-checked', `${nieuw}`); doe(nieuw); }); return el;
  }
  function vulInstellingen() {
    const stemmen = IskGeluid.stemmen(), kies = maak('select', {}, maak('option', { value: '' }, zin('stemZelf')), ...stemmen.map((s) => maak('option', { value: s.voiceURI }, `${s.name.replace(/^Microsoft |^Google /, '')} (${s.lang}${s.localService ? '' : ', internet'})`))); kies.value = instel().stem ?? '';
    kies.addEventListener('change', () => { instel().stem = kies.value; IskOpslag.bewaar(); IskGeluid.zetStem(kies.value); });
    const gewist = maak('p', { role: 'status', class: 'isk-klein-tekst' });
    const wis = knop('wisVoortgang', () => { vraagvak.hidden = false; wis.hidden = true; nee.focus(); }, { lijn: true, voor: 'sluit' });
    const nee = knop('wisNee', () => { vraagvak.hidden = true; wis.hidden = false; wis.focus(); });
    const ja = knop('wisJa', () => { IskOpslag.wis(); vraagvak.hidden = true; wis.hidden = false; gewist.replaceChildren(t('gewist')); toonPagina(); }, { lijn: true });
    const vraagvak = maak('div', { class: 'isk-wisvraag', role: 'alertdialog', hidden: '' }, t('wisVraag', undefined, 'b'), t('wisUitleg', undefined, 'p'), maak('div', { class: 'knoppen' }, nee, ja)); label(vraagvak, 'wisVraag');
    const waar = maak('p', {}), zetWaar = () => { zetZin(waar, !IskOpslag.kan() ? 'opslagDicht' : IskOpslag.zonder() ? 'zonderBewarenUitleg' : 'bewaarWaar'); }; zetWaar();
    instelvenster.querySelector('.isk-instel').replaceChildren(
      maak('section', {}, t('geluid', undefined, 'h3'), maakSchuif('geluidAan', null, instel().geluid !== false, (aan) => { instel().geluid = aan; IskOpslag.bewaar(); IskGeluid.zetAan(aan); }), ...(stemmen.length ? [maak('label', { class: 'veld' }, t('stem'), kies)] : [])),
      maak('section', {}, t('bewaren', undefined, 'h3'), waar, maakSchuif('zonderBewaren', 'zonderBewarenUitleg', IskOpslag.zonder(), (aan) => { IskOpslag.zetZonder(aan); O.zetGegevens({ instellingen: instel() }); zetWaar(); toonPagina(); }), wis, vraagvak, gewist),
      maak('section', {}, t('hulp', undefined, 'h3'), maakSchuif('woordenIpvBeeld', 'woordenIpvBeeldUitleg', Boolean(instel().woordenIpvBeeld), (aan) => { instel().woordenIpvBeeld = aan; IskOpslag.bewaar(); toonPagina(); })));
    IskTaal.vertaalAlles(vak);
  }


  // ==================== HET BEGIN ====================

  const DEMO = { id: 'demo', niveau: 'pre-a1', teksten: {}, doelwoorden: ['pencil', 'book'], hulpwoorden: [], stappen: [{ id: 'demo', soort: 'kies', begrip: 'pencil', hoor: ['woord:pencil'], opties: [{ id: 'pencil', woord: 'pencil' }, { id: 'book', woord: 'book' }], goed: 'pencil', hint: { soort: 'verschil' } }] };

  function toonBegin(melding) {
    const nieuw = !instel().demo, open = N.openLes(overzicht, stand().lessen), moeilijk = N.kiesHerhaling(stand().moeilijk);
    const eerste = N.alleLessen(overzicht).find((les) => !stand().lessen[les.id]?.klaar) ?? N.alleLessen(overzicht)[0];
    const keuze = (el, icoontje, kop, uitleg, extra) => { el.classList.add('isk-keuzekaart'); el.append(maak('span', { class: 'isk-keuzeteken' }, teken(icoontje)), maak('span', {}, en('b', kop.en), t(kop.t, undefined, 'span', { class: 'isk-vertaald sterk' }), uitleg, ...(extra ? [extra] : []))); return el; };
    const onderwerpen = maak('section', { class: 'isk-onderwerpen', id: 'topics', tabindex: '-1' });
    const naarOnderwerp = maak('a', { href: '#topics' }); naarOnderwerp.addEventListener('click', (g) => { g.preventDefault(); onderwerpen.focus({ preventScroll: true }); onderwerpen.scrollIntoView({ behavior: rustig() ? 'auto' : 'smooth' }); });
    const keuzes = maak('div', { class: 'isk-keuzes' },
      keuze(link(`?les=${eerste.id}`, 'eerst'), 'speel', { en: 'Start here', t: 'begin' }, t('beginUitleg', undefined, 'span', { class: 'zacht' })),
      keuze(naarOnderwerp, 'kaarten', { en: 'Choose a topic', t: 'kiesThema' }, t('kiesThemaUitleg', undefined, 'span', { class: 'zacht' })),
      ...(open ? [keuze(link(`?les=${open.id}#${stand().lessen[open.id].plek}`, ''), 'verder', { en: 'Continue', t: 'verder' }, en('span', `${open.thema.en}, ${open.niveau.naam}`, { class: 'zacht' }))] : []));

    let demo = null;
    if (nieuw) {
      const oefening = O.maakOefening(DEMO.stappen[0], DEMO, { bijKlaar: () => {
        instel().demo = true; IskOpslag.bewaar(); keuzes.classList.add('wijs'); setTimeout(() => { if (keuzes.isConnected) keuzes.scrollIntoView({ block: 'center', behavior: rustig() ? 'auto' : 'smooth' }); }, 900);
      } });
      const spelen = oefening.el.querySelector('.isk-speel');   // één keer laten zien hoe de knop werkt
      spelen.append(maak('img', { src: 'isk/plaatjes/hand.svg', alt: '', class: 'isk-hand', width: '44', height: '44' })); spelen.addEventListener('click', () => spelen.querySelector('.isk-hand')?.remove(), { once: true });
      demo = maak('section', { class: 'kaart isk-demo' }, maak('div', { class: 'isk-opdracht' }, t('probeer', undefined, 'h2'), t('doe-kies', undefined, 'p')), oefening.el);
    }

    onderwerpen.append(maak('div', { class: 'isk-sectiekop' }, en('h2', 'Topics'), t('kiesThema', undefined, 'p', { class: 'isk-vertaald' })), maak('ul', { class: 'isk-themas' }, ...overzicht.themas.map((th) => maak('li', { class: 'kaart' },
      maak('div', { class: 'isk-themabeeld' }, ...th.beelden.map((id) => plaat(woorden[id].beeld))),
      maak('div', { class: 'isk-themanaam' }, maak('span', { class: 'isk-themanr', 'aria-hidden': 'true' }, th.nr), maak('div', {}, en('h3', th.en), t(`themas/${th.id}/0`, undefined, 'p', { class: 'isk-vertaald sterk' }), t(`themas/${th.id}/1`, undefined, 'p', { class: 'zacht' }))),
      maak('ul', { class: 'isk-niveaus' }, ...overzicht.niveaus.map((niveau, i) => { const s = stand().lessen[th.lessen[i]]; return maak('li', {}, link(`?les=${th.lessen[i]}`, `isk-niveau n-${niveau.id}`, en('b', niveau.naam), t(`niveau-${niveau.id}`), ...(s?.klaar ? [maak('span', { class: 'isk-stand' }, teken('vink'), t('klaar'))] : s?.plek ? [maak('span', { class: 'isk-stand' }, t('bezig'))] : []))); }))))));

    const extra = maak('div', { class: 'isk-extra' },
      maak('section', { class: 'kaart' }, maak('span', { class: 'isk-letterbeeld', 'aria-hidden': 'true', lang: 'en', dir: 'ltr' }, 'Aa'), maak('div', {}, en('h2', 'Letters & sounds'), t('letters', undefined, 'p', { class: 'isk-vertaald sterk' }), t('lettersUitleg', undefined, 'p', { class: 'zacht' }), link('?les=letters', 'knop', t('begin')))),
      ...(moeilijk.length ? [maak('section', { class: 'kaart' }, maak('span', { class: 'isk-letterbeeld' }, teken('herhaal')), maak('div', {}, en('h2', 'Practise again'), t('nogEens', undefined, 'p', { class: 'isk-vertaald sterk' }), t('nogEensUitleg', undefined, 'p', { class: 'zacht' }), link('?les=nogeens', 'knop', t('begin'))))] : []));

    vulPagina('',
      ...(melding ? [maak('p', { class: 'isk-melding', role: 'status' }, t(melding))] : []),
      ...(instel().taal ? [] : [maak('div', { class: 'isk-taalstrook' }, teken('taal'), maakTaalknoppen(false))]),
      maak('header', { class: 'isk-welkom' }, maak('div', {}, en('h1', 'ISK English'), en('p', 'English for new starters', { class: 'isk-onder' }), t('welkom', undefined, 'p')), maak('img', { src: 'isk/plaatjes/ingang.svg', alt: '', width: '312', height: '206' })),
      ...(demo ? [demo] : []), keuzes, onderwerpen, extra);
  }


  // ==================== EEN LES ====================

  const maakKop = (th, niveau) => maak('div', { class: 'isk-leskop' }, link('', 'link isk-terug', teken('terug'), t('naarStart')),
    maak('div', {}, maak('h1', {}, en('span', th.en), ' ', maak('span', { class: `niveau n-${niveau.id}`, lang: 'en', dir: 'ltr' }, niveau.naam)), t(`themas/${th.id}/0`, undefined, 'p', { class: 'isk-vertaald' })));

  // Wat we van een les onthouden: waar je bent, hoe elke stap de eerste keer ging en je eigen check.
  function standVan(les, opnieuw) {
    const oud = stand().lessen[les.id];
    if (!oud || oud.versie !== les.versie || opnieuw) stand().lessen[les.id] = { versie: les.versie, plek: les.stappen[0].id, laatst: IskOpslag.tel(), stappen: {}, extra: {}, zelfcheck: {}, ...(oud?.klaar && { klaar: true }) };
    return stand().lessen[les.id];
  }

  // De stappen van een les. Ging iets twee keer fout? Dan komt vóór de eindtaak een extra opdracht, met een ander plaatje of een andere zin.
  function maakRoute(les, ls) {
    const extra = les.stappen.filter((s) => ls.stappen[s.id]?.u === 'oefenen').slice(0, 2).map((s) => N.maakNog(s, les, woorden)).filter(Boolean), taak = les.stappen.findIndex((s) => s.soort === 'taak');
    return [...les.stappen.slice(0, taak), ...extra.map((s) => ({ ...s, isExtra: true })), ...les.stappen.slice(taak), { id: 'terugblik', soort: 'terugblik' }];
  }

  function toonLes(les, gevraagd) {
    const th = thema(les.thema), niveau = overzicht.niveaus.find((n) => n.id === les.niveau), was = stand().lessen[les.id];
    const ls = standVan(les, was?.af && gevraagd !== 'terugblik');
    let route = maakRoute(les, ls), plek = Math.max(0, route.findIndex((s) => s.id === (gevraagd || ls.plek))), blad = null;
    const teller = t('stap', { n: 1, totaal: 1 }, 'p', { class: 'isk-teller' }), bolletjes = maak('ol', { class: 'isk-bolletjes', 'aria-hidden': 'true' }), stapvak = maak('section', { class: 'kaart isk-stap' });
    const terug = knop('vorige', () => naar(plek - 1), { lijn: true, voor: 'terug' }), verder = knop('volgende', () => naar(plek + 1), { na: 'pijl' });

    function naar(nieuw, focus = true) {
      IskGeluid.stop(); route = maakRoute(les, ls); plek = Math.min(Math.max(nieuw, 0), route.length - 1); const stap = route[plek];
      ls.plek = stap.id; ls.laatst = IskOpslag.tel(); if (stap.soort === 'terugblik') { ls.af = true; ls.klaar = true; } IskOpslag.bewaar();
      history.replaceState(null, '', `${location.pathname}${location.search}#${stap.id}`);
      teller.dataset.v = JSON.stringify({ n: plek + 1, totaal: route.length }); teller.textContent = zin('stap', { n: plek + 1, totaal: route.length });
      bolletjes.replaceChildren(...route.map((s, i) => maak('li', { class: i < plek ? 'gehad' : i === plek ? 'nu' : '' })));
      blad = stap.soort === 'kijk' ? maakKijk(stap, les) : stap.soort === 'taak' ? maakTaak(stap, les, ls, vrij) : stap.soort === 'terugblik' ? maakTerugblik(les, ls, () => { standVan(les, true); naar(0); }) : maakVraag(stap);
      stapvak.replaceChildren(...blad); stapvak.dataset.stap = stap.id; stapvak.className = `kaart isk-stap s-${stap.soort}`;
      terug.hidden = plek === 0; verder.hidden = stap.soort === 'terugblik';
      vrij(stap.soort === 'kijk' || (stap.soort === 'taak' ? Boolean(ls.zelfcheck[stap.id]) : Boolean(ls.stappen[stap.id] ?? ls.extra[stap.id])));
      if (focus) { const kop = stapvak.querySelector('h2'); kop.tabIndex = -1; kop.focus({ preventScroll: true }); kopvak.scrollIntoView({ block: 'start' }); }
    }
    function vrij(mag) { verder.disabled = !mag; verder.classList.toggle('klopt', mag); }

    function maakVraag(stap) {
      const { el } = O.maakOefening(stap, les, { bijKlaar(uit) {
        // Alleen de eerste keer telt. Doe je de stap nog een keer? Dan verandert je uitslag niet.
        if (stap.isExtra) ls.extra[stap.id] ??= uit.u;
        else if (!ls.stappen[stap.id]) { ls.stappen[stap.id] = { u: uit.u, m: uit.m }; if (uit.u !== 'zelf') stand().moeilijk = N.zetMoeilijk(stand().moeilijk, { les: les.id, stap: stap.id, begrip: stap.begrip }); }
        IskOpslag.bewaar(); vrij(true); setTimeout(() => { if (el.isConnected) onderaan.scrollIntoView({ block: 'nearest', behavior: rustig() ? 'auto' : 'smooth' }); }, 250);
      } });
      return [maakOpdracht(stap, les), ...(stap.isExtra ? [t('extraRonde', undefined, 'p', { class: 'isk-extraregel' })] : []), el];
    }

    const kopvak = maak('div', { class: 'isk-lestop' }, maakKop(th, niveau), maak('div', { class: 'isk-voortgang' }, teller, bolletjes)), onderaan = maak('div', { class: 'isk-onderaan' }, terug, verder);
    vulPagina(`${th.en} ${niveau.naam}`, kopvak, stapvak, onderaan); naar(plek, false);
  }

  // De opdracht: een zin in de gekozen taal, een knop om hem te horen en een klein voorbeeld zonder woorden.
  // Op A2 staat dat voorbeeld achter een knop. Zo zet je de hulp zelf weer aan.
  function maakOpdracht(stap, les, soort = stap.soort) {
    const sleutel = N.doeVan(stap), beeld = maak('img', { src: `isk/plaatjes/doe-${soort === 'taak' ? stap.vorm : soort}.svg`, alt: '', class: 'isk-zowerkt', width: '260', height: '72' });
    const hoor = maak('button', { type: 'button', class: 'isk-luister' }, teken('speel')); label(hoor, 'hoorOpdracht');
    hoor.addEventListener('click', () => {
      const code = IskTaal.code(), eigen = code !== 'en' && IskGeluid.stemInTaal(code);
      IskGeluid.speel([eigen ? { id: `opdracht/${sleutel}/${code}`, tekst: zin(sleutel).replace(/[\u2066-\u2069]/g, ''), taal: code } : { id: `opdracht/${sleutel}`, tekst: IskTaal.engels(sleutel) }]);
    });
    const deel = maak('div', { class: 'isk-opdracht' }, hoor, t(sleutel, undefined, 'h2'));
    if (les.niveau !== 'a2') { deel.append(beeld); return deel; }
    beeld.hidden = !instel().hulpAan; const hulp = knop(beeld.hidden ? 'hulp' : 'hulpUit', () => { instel().hulpAan = !instel().hulpAan; IskOpslag.bewaar(); beeld.hidden = !instel().hulpAan; zetZin(hulp.querySelector('[data-t]'), beeld.hidden ? 'hulp' : 'hulpUit'); hulp.setAttribute('aria-expanded', !beeld.hidden); meldAan('hulp'); }, { soort: 'isk-klein', voor: 'hulp' });
    hulp.setAttribute('aria-expanded', !beeld.hidden); deel.append(hulp, beeld); return deel;
  }

  // ---------- Kijken en luisteren ----------
  function maakKijk(stap, les) {
    const kaarten = stap.kaarten.map((kaart) => {
      const naam = en('b', O.engelsVan(kaart)), el = maak('button', { type: 'button', class: 'isk-kaart', 'aria-label': O.engelsVan(kaart), lang: 'en' }, plaat(O.beeldVan(kaart)), maak('span', { class: 'isk-kaartnaam' }, teken('speel'), naam)); let gehoord = false;
      const zet = () => { naam.hidden = !(gehoord || instel().steun === 'lees' || !IskGeluid.kan()); };
      el.addEventListener('click', () => { gehoord = true; el.classList.add('gehoord'); zet(); IskGeluid.speel([{ id: `woord/${kaart.woord}`, tekst: O.engelsVan(kaart) }], { traag: O.gegevens().traag }); });
      el.dataset.hoort = 'steun'; el.addEventListener('steun', zet); zet(); return el;
    });
    const s = stap.situatie; const deel = [maakOpdracht(stap, les)];
    if (s) deel.push(maak('div', { class: 'isk-situatie' }, plaat(s.beeld), O.maakSpeler(les, s.hoor).el));
    deel.push(alsLijst('ul', kaarten, `isk-kaarten${stap.tafel ? ' tafel' : ''}`)); return deel;
  }

  // ---------- De eindtaak: praten of schrijven ----------
  function maakTaak(stap, les, ls, vrij) {
    const a2 = les.niveau === 'a2', punten = alsLijst('ol', [0, 1, 2].map((i) => t(`taken/${les.id}/${stap.id}/${i}`)), 'isk-punten'), na = maak('div', { class: 'isk-na', hidden: '' }), bij = O.maakBij(stap.bij);
    const zinnen = maak('div', { class: 'isk-zinnen' }, t('zinnen', undefined, 'h3'), alsLijst('ul', stap.zinnen.map((regel, i) => maak('span', {}, en('span', regel), O.luisterknop({ id: `${les.id}/${stap.id}/zin${i + 1}`, tekst: regel.replace(/…/g, ' ').replace(/ \/ [^.]*/g, ' ') }))), 'isk-zinlijst'));
    const zetZinnen = () => { zinnen.hidden = a2 && !instel().hulpAan; }; zetZinnen(); zinnen.dataset.hoort = 'hulp'; zinnen.addEventListener('hulp', zetZinnen);
    const deel = [maakOpdracht(stap, les), punten];
    let veld = null; const melding = maak('p', { role: 'status', class: 'isk-klein-tekst sterk' });

    if (stap.vorm === 'schrijven') {
      veld = maak('textarea', { rows: '5', maxlength: '600', lang: 'en', dir: 'ltr', spellcheck: 'true', autocomplete: 'off', id: 'isk-bericht' });
      deel.push(maak('div', { class: 'isk-bericht' }, maak('label', { for: 'isk-bericht' }, t('schrijfHier', undefined, 'b'), ' ', en('span', `To: ${stap.aan}`)), veld, t('nietBewaard', undefined, 'p', { class: 'isk-klein-tekst' })), zinnen);
    } else {
      // Zit je allebei achter een eigen scherm? Dan kies je welke kaart je ziet. Zo blijft de andere kaart geheim.
      const kaarten = stap.rollen.map(maakRol), keuzes = [...stap.rollen.map((rol) => [rol.id, 'rol', { x: rol.id.toUpperCase() }]), ['beide', 'beideRollen']].map(([wie, sleutel, waarden]) => {
        const el = maak('button', { type: 'button', 'aria-pressed': `${wie === 'beide'}` }, t(sleutel, waarden));
        el.addEventListener('click', () => { stap.rollen.forEach((rol, i) => { kaarten[i].hidden = wie !== 'beide' && wie !== rol.id; }); for (const k of keuzes) k.setAttribute('aria-pressed', `${k === el}`); }); return el;
      });
      deel.push(label(maak('div', { class: 'schakel isk-rolkeuze', role: 'group' }, ...keuzes), 'mijnRol'), maak('div', { class: 'isk-rollen' }, ...kaarten), ...(bij ? [bij.el] : []), zinnen,
        maak('ul', { class: 'isk-tips' }, ...['wissel', ...(les.niveau === 'pre-a1' ? ['wijzenMag'] : []), 'alleen', 'verzonnen'].map((sleutel) => maak('li', {}, t(sleutel)))));
    }

    // Het voorbeeld komt pas na je eigen poging
    const voorbeeld = () => (typeof stap.voorbeeld === 'string' ? maak('div', { class: 'isk-brief', lang: 'en', dir: 'ltr' }, ...stap.voorbeeld.split('\n').map((regel) => maak('p', {}, regel)))
      : maak('ol', { class: 'isk-regels' }, ...stap.voorbeeld.map((beurt, i) => maak('li', {}, maak('span', { class: 'isk-rolletter', lang: 'en' }, beurt.rol), maak('div', { class: 'isk-ballon' }, en('span', beurt.tekst, { class: 'isk-zin' })), O.luisterknop({ id: `${les.id}/${stap.id}/voorbeeld${i + 1}`, wie: beurt.rol === 'A' ? 'mia' : 'jay', tekst: beurt.tekst })))));
    function klaar() {
      doen.hidden = true; melding.textContent = ''; na.hidden = false;
      const knoppen = [['kan', 'vink'], ['hulp', 'hulp'], ['oefenen', 'herhaal']].map(([oordeel, icoontje]) => { const el = knop({ kan: 'kan', hulp: 'metHulp', oefenen: 'oefenNog' }[oordeel], () => { ls.zelfcheck[stap.id] = oordeel; IskOpslag.bewaar(); zet(); vrij(true); }, { soort: 'isk-check', voor: icoontje }); el.dataset.oordeel = oordeel; return el; });
      const zet = () => { for (const el of knoppen) el.setAttribute('aria-pressed', el.dataset.oordeel === ls.zelfcheck[stap.id]); };
      na.replaceChildren(t('voorbeeldKop', undefined, 'h3'), voorbeeld(), t('anderMag', undefined, 'p'), t('zelfcheck', undefined, 'h3'), maak('div', { class: 'isk-checks', role: 'group' }, ...knoppen)); zet();
      const kop = na.querySelector('h3'); kop.tabIndex = -1; kop.focus({ preventScroll: true }); na.scrollIntoView({ block: 'nearest', behavior: rustig() ? 'auto' : 'smooth' });
    }
    const doen = maak('div', { class: 'isk-doen' }, maak('div', { class: 'knoppen' },
      knop('ikDeedHet', () => { if (veld && veld.value.trim().split(/\s+/).filter(Boolean).length < 3) { zetZin(melding, 'schrijfEerst'); veld.focus(); return; } klaar(); }, { voor: 'vink' }), ...(veld ? [knop('opPapier', klaar, { lijn: true })] : [])), t('voorbeeldNa', undefined, 'p', { class: 'isk-klein-tekst' }), melding);
    deel.push(doen, na); return deel;
  }
  const maakRol = (rol) => maak('article', { class: `isk-rol r-${rol.id}`, lang: 'en', dir: 'ltr' }, maak('h3', {}, rol.kop), ...rol.vakken.map((v) => maak('div', { class: 'isk-rolvak' }, maak('b', {}, v.titel), ...(v.beelden ? [maak('div', { class: 'isk-rolbeelden' }, ...v.beelden.map((b) => plaat(b, woorden[b.replace(/-b$/, '')]?.en ?? O.naam(b))))] : []), ...(v.tekst ? v.tekst.split('\n').map((regel) => maak('p', {}, regel)) : []))));

  // ---------- De terugblik ----------
  const maakBegrip = (id) => (id.startsWith('letter:') ? maak('span', { class: 'isk-begrip', lang: 'en' }, maak('b', {}, id.slice(7).toUpperCase())) : maak('span', { class: 'isk-begrip', lang: 'en', dir: 'ltr' }, ...(woorden[id].beeld ? [plaat(woorden[id].beeld)] : []), woorden[id].en));
  function maakGroep(soort, sleutel, begrippen) {
    const uniek = [...new Set(begrippen)]; if (!uniek.length) return [];
    return [maak('section', { class: `isk-groep ${soort}` }, maak('h3', {}, teken({ zelf: 'vink', hulp: 'hulp', oefenen: 'herhaal' }[soort]), t(sleutel), ' ', maak('span', { class: 'isk-aantal' }, `${begrippen.length}`)), alsLijst('ul', uniek.map(maakBegrip), 'isk-begrippen'))];
  }
  function maakTerugblik(les, ls, opnieuw) {
    const uit = N.vatSamen(les, ls), later = N.volgendeLes(overzicht, stand().lessen, les.id), verder = thema(les.thema).verder;
    const naarA2 = les.niveau === 'a2' && (opSite || verder.adres.startsWith('taaldorp')) ? maak('a', { class: 'isk-meer', href: opSite ? verder.adres : verder.adres.replace('taaldorp.html', '/taaldorp') }, t('gewoneA2'), en('b', verder.naam), teken('pijl')) : null;
    return [
      maak('div', { class: 'isk-klaar' }, maak('span', { class: 'isk-klaarteken' }, teken('vink')), t('klaarKop', undefined, 'h2')),
      ...maakGroep('zelf', 'lukteZelf', uit.zelf.map((x) => x.begrip)), ...maakGroep('hulp', 'lukteHulp', uit.hulp.map((x) => x.begrip)), ...maakGroep('oefenen', 'nogOefenen', uit.oefenen.map((x) => x.begrip)),
      ...(uit.nietGeluisterd ? [t('nietGeluisterd', { n: uit.nietGeluisterd }, 'p', { class: 'isk-klein-tekst' })] : []),
      ...(uit.eigen.length ? [maak('section', { class: 'isk-groep eigen' }, t('eigenCheck', undefined, 'h3'), alsLijst('ul', uit.eigen.map((x) => maak('span', { class: 'isk-begrip' }, teken(x.vorm === 'schrijven' ? 'schrijven' : 'spreken'), t({ kan: 'kan', hulp: 'metHulp', oefenen: 'oefenNog' }[x.oordeel]))), 'isk-begrippen'))] : []),
      maak('div', { class: 'isk-slot' }, ...(later ? [link(`?les=${later.id}`, 'knop', t('volgendeLes'), en('span', `${later.thema.en} ${later.niveau.naam}`), teken('pijl'))] : []), ...(stand().moeilijk.length ? [link('?les=nogeens', 'knop lijn', teken('herhaal'), t('nogEens'))] : []), knop('lesOpnieuw', opnieuw, { lijn: true })),
      ...(naarA2 ? [naarA2] : []),
    ];
  }


  // ==================== NOG EEN KEER OEFENEN ====================

  async function toonNogEens(isNu) {
    const lijst = N.kiesHerhaling(stand().moeilijk), kop = maak('div', { class: 'isk-leskop' }, link('', 'link isk-terug', teken('terug'), t('naarStart')), maak('div', {}, en('h1', 'Practise again'), t('nogEens', undefined, 'p', { class: 'isk-vertaald' })));
    const items = (await Promise.all(lijst.map(async (x) => {
      if (x.les === 'letters') return { x, les: LETTERLES, stap: maakHoorletter(x.begrip.slice(7)) };
      const les = await haalLes(x.les).catch(() => null), stap = les?.stappen.find((s) => s.id === x.stap); return stap ? { x, les, stap: N.maakNog(stap, les, woorden) ?? stap } : null;
    }))).filter(Boolean);
    if (!isNu()) return;
    if (!items.length) {
      const later = N.volgendeLes(overzicht, stand().lessen, null);
      vulPagina('Practise again', kop, maak('section', { class: 'kaart isk-stap' }, t('nietsMoeilijk', undefined, 'h2'), ...(later ? [link(`?les=${later.id}`, 'knop', en('span', `${later.thema.en} ${later.niveau.naam}`), teken('pijl'))] : []))); return;
    }
    const uitslag = { zelf: [], hulp: [], oefenen: [] };
    maakReeks('Practise again', kop, items, ({ x }, uit) => { uitslag[uit.u].push(x.begrip); if (uit.u === 'zelf') { stand().moeilijk = N.haalWeg(stand().moeilijk, x); IskOpslag.bewaar(); } }, () => {
      const later = N.volgendeLes(overzicht, stand().lessen, null);
      return [maak('div', { class: 'isk-klaar' }, maak('span', { class: 'isk-klaarteken' }, teken('vink')), t('klaar', undefined, 'h2')), ...maakGroep('zelf', 'lukteZelf', uitslag.zelf), ...maakGroep('hulp', 'lukteHulp', uitslag.hulp), ...maakGroep('oefenen', 'nogOefenen', uitslag.oefenen),
        maak('div', { class: 'isk-slot' }, ...(later ? [link(`?les=${later.id}`, 'knop', t('volgendeLes'), en('span', `${later.thema.en} ${later.niveau.naam}`), teken('pijl'))] : []), link('', 'knop lijn', t('naarStart')))];
    });
  }

  // Een rijtje losse opdrachten achter elkaar
  function maakReeks(titel, kop, items, bijUitslag, maakEinde, doel = null) {
    let plek = 0; const teller = t('stap', { n: 1, totaal: items.length }, 'p', { class: 'isk-teller' }), stapvak = maak('section', { class: 'kaart isk-stap' }), verder = knop('volgende', () => { plek += 1; toon(true); }, { na: 'pijl' }), onder = maak('div', { class: 'isk-onderaan' }, verder);
    function toon(focus) {
      IskGeluid.stop(); const item = items[plek]; onder.hidden = teller.hidden = !item;
      if (!item) stapvak.replaceChildren(...maakEinde());
      else {
        teller.dataset.v = JSON.stringify({ n: plek + 1, totaal: items.length }); teller.textContent = zin('stap', { n: plek + 1, totaal: items.length }); verder.disabled = true; verder.classList.remove('klopt');
        const { el } = O.maakOefening(item.stap, item.les, { bijKlaar(uit) { bijUitslag(item, uit); verder.disabled = false; verder.classList.add('klopt'); onder.scrollIntoView({ block: 'nearest' }); } });
        stapvak.replaceChildren(maakOpdracht(item.stap, item.les), el);
      }
      if (focus) { const h = stapvak.querySelector('h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } (doel ?? pagina).scrollIntoView({ block: 'start' }); }
    }
    if (doel) doel.replaceChildren(teller, stapvak, onder); else vulPagina(titel, kop, teller, stapvak, onder);
    toon(false);
  }


  // ==================== LETTERS EN KLANKEN ====================

  const LETTERLES = { id: 'letters', niveau: 'pre-a1', teksten: {}, stappen: [] };
  function maakHoorletter(id) {
    const groep = letters.horen.find((rij) => rij.includes(id)) ?? [id], rest = O.husselen(letters.letters.map((l) => l.id).filter((x) => !groep.includes(x)));
    const keuzes = [id, ...O.husselen(groep.filter((x) => x !== id)), ...rest].slice(0, 4);
    return { id: `hoor-${id}`, soort: 'kies', doe: 'doe-hoorletter', begrip: `letter:${id}`, hoor: [`letter:${id}`], opties: keuzes.map((k) => ({ id: k, tekst: `${k.toUpperCase()} ${k}`, zeg: O.letterRegel(k).zeg ?? k.toUpperCase() })), goed: id, hint: { soort: 'opnieuw' } };
  }

  function toonLetters() {
    const kop = maak('div', { class: 'isk-leskop' }, link('', 'link isk-terug', teken('terug'), t('naarStart')), maak('div', {}, en('h1', 'Letters & sounds'), t('letters', undefined, 'p', { class: 'isk-vertaald' })));
    const deel = maak('div', { class: 'isk-letterdeel' }), schakel = maak('div', { class: 'schakel isk-letterkeuze', role: 'group' });

    // ---------- Alle 26 letters ----------
    function alle() {
      const kaart = maak('div', { class: 'isk-letterkaart', role: 'status' }), knoppen = {};
      const kies = (l, horen) => {
        for (const [id, el] of Object.entries(knoppen)) el.setAttribute('aria-pressed', id === l.id);
        const naam = O.letterRegel(l.id), w = { id: `letterwoord/${l.id}`, tekst: l.los };
        const maakDeel = (sleutel, regel, ...binnen) => { const el = maak('button', { type: 'button', class: 'isk-letterstuk' }, ...binnen, maak('span', { class: 'isk-kaartnaam' }, teken('speel'), t(sleutel))); el.addEventListener('click', () => IskGeluid.speel([regel], { traag: O.gegevens().traag })); return el; };
        const beeldnaam = maak('span', { class: 'isk-letterwoord', lang: 'en', dir: 'ltr' }, ...[...l.los].map((teken1) => (teken1.toLowerCase() === l.klein ? maak('mark', {}, teken1) : teken1)));
        kaart.replaceChildren(
          maakDeel('naamLetter', naam, maak('span', { class: 'isk-grootletter', lang: 'en', dir: 'ltr' }, maak('b', {}, l.groot), maak('b', {}, l.klein)), maak('span', { class: 'isk-letteruitleg' }, t('hoofdletter'), t('kleineLetter'))),
          maakDeel('woordLetter', w, plaat(woorden[l.woord].beeld), beeldnaam));
        if (horen) IskGeluid.speel([naam, w], { traag: O.gegevens().traag });
      };
      const rooster = maak('ul', { class: 'isk-letters', lang: 'en', dir: 'ltr' }, ...letters.letters.map((l) => { const el = maak('button', { type: 'button', 'aria-label': l.groot }, maak('b', {}, l.groot), maak('span', {}, l.klein)); knoppen[l.id] = el; el.addEventListener('click', () => kies(l, true)); return maak('li', {}, el); }));
      kies(letters.letters[0], false);
      deel.replaceChildren(maak('section', { class: 'kaart isk-stap' }, t('doe-letters', undefined, 'h2'), kaart, rooster, t('klankUitleg', undefined, 'p', { class: 'isk-klein-tekst' }), t('computerstem', undefined, 'p', { class: 'isk-klein-tekst' })));
    }

    // ---------- Oefenen ----------
    const bewaarLetter = (begrip, u) => { if (u !== 'zelf') { stand().moeilijk = N.zetMoeilijk(stand().moeilijk, { les: 'letters', stap: 'hoor', begrip }); IskOpslag.bewaar(); } };
    const klaar = (opnieuw, extra = []) => [maak('div', { class: 'isk-klaar' }, maak('span', { class: 'isk-klaarteken' }, teken('vink')), t('klaar', undefined, 'h2')), ...extra, maak('div', { class: 'isk-slot' }, knop('nogEens', opnieuw, { voor: 'herhaal' }), link('', 'knop lijn', t('naarStart')))];
    const reeks = (stappen, bijUitslag, opnieuw, extra) => maakReeks('', null, stappen.map((stap) => ({ stap, les: LETTERLES })), ({ stap }, uit) => bijUitslag(stap, uit), () => klaar(opnieuw, extra?.() ?? []), deel);
    function horen() { reeks(O.husselen(letters.letters).slice(0, 8).map((l) => maakHoorletter(l.id)), (stap, uit) => bewaarLetter(stap.begrip, uit.u), horen); }
    function paren() { reeks(letters.paren.map((rij, i) => ({ id: `paar-${i + 1}`, soort: 'koppel', doe: 'doe-hoofdklein', links: rij.map((l) => ({ id: l.toUpperCase(), tekst: l.toUpperCase() })), rechts: rij.map((l) => ({ id: l, tekst: l })), paren: Object.fromEntries(rij.map((l) => [l.toUpperCase(), l])), hint: { soort: 'paar' } })), () => {}, paren); }
    function spellen() {
      const namen = O.husselen(letters.namen).slice(0, 5);
      reeks(namen.map((naam) => { const k = [...naam].map((l, i) => ({ id: `${i + 1}`, tekst: l })); return { id: `spel-${naam}`, soort: 'zin', doe: 'doe-spel', hoor: [...naam].map((l) => `letter:${l.toLowerCase()}`), kaarten: O.husselen(k), goed: k.map((x) => x.id), hint: { soort: 'begin' } }; }), () => {}, spellen,
        () => [maak('section', { class: 'isk-groep eigen' }, t('zegLetters', undefined, 'h3'), maak('p', { class: 'isk-spelnaam', lang: 'en', dir: 'ltr' }, namen[0]), O.maakSpeler(LETTERLES, [...namen[0]].map((l) => `letter:${l.toLowerCase()}`)).el, t('verzonnen', undefined, 'p', { class: 'isk-klein-tekst' }))]);
    }
    for (const [sleutel, doe] of [['alleLetters', alle], ['hoorLetter', horen], ['hoofdKlein', paren], ['spelNaam', spellen]]) { const el = knop(sleutel, () => { IskGeluid.stop(); for (const k of schakel.children) k.setAttribute('aria-pressed', k === el); doe(); }, { soort: '' }); schakel.append(el); }
    vulPagina('Letters & sounds', kop, schakel, deel); schakel.firstElementChild.click();
  }


  // ==================== START ====================

  async function start(ov) {
    overzicht = ov;
    const [w, l, beelden] = await Promise.all([haal('isk/woorden.json'), haal('isk/letters.json'), haal('isk/beelden.json')]); woorden = w.woorden; letters = l;
    const wens = new URL(location.href), gevraagd = wens.searchParams.get('taal');   // iemand koos al een taal op de vorige pagina
    if (gevraagd !== null) { if (IskTaal.TALEN.some(([c]) => c === gevraagd)) { instel().taal = gevraagd; IskOpslag.bewaar(); } wens.searchParams.delete('taal'); history.replaceState(null, '', wens.pathname + wens.search + wens.hash); }
    await IskTaal.zet(instel().taal ?? IskTaal.raadTaal()); IskTaal.zetEngels(woorden); await IskGeluid.begin(beelden.personen);
    instel().steun ??= 'luister'; O.zetGegevens({ woorden, beelden, instellingen: instel(), bewaar: IskOpslag.bewaar });
    IskGeluid.zetStem(instel().stem ?? ''); if (instel().geluid === false) IskGeluid.zetAan(false);
    IskGeluid.bijVerandering(() => meldAan('steun'));
    const balk = maakBalk(); instelvenster = maakVenster('instellingen', maak('div', { class: 'isk-instel' }));
    vak.replaceChildren(balk, pagina, vensters); zetSteun(); await toonPagina(); werkBij();
    addEventListener('popstate', () => { IskGeluid.stop(); toonPagina(true); });
  }
  if (location.protocol === 'file:') begin(start, 'isk/overzicht.json');   // geeft een duidelijke uitleg hoe het wel moet
  else haal('isk/overzicht.json').then(start).catch((fout) => { vak.replaceChildren(pagina); toonFout(fout); });
})();
