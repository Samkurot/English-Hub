'use strict';

// English Hub: de plek waar een leerling werkt.
//
// Het adres vertelt wat er moet gebeuren:
//   speler.html#werk/<nummer>                    verdergaan met werk, of ingeleverd werk bekijken
//   speler.html#start/<nummer>                   een onderdeel van een les openen
//   speler.html#kies/grammar/a2/will             zelf iets kiezen om te oefenen
//   speler.html#voorbeeld/materiaal/<nummer>     voor de docent: zo ziet een leerling dit onderdeel
//   speler.html#voorbeeld/les/<les>/<variant>    voor de docent: zo ziet een leerling deze les
//
// Het opslaan zelf gebeurt in js/bewaarder.js. Vragen en uitslagen tekenen gebeurt in js/weergave.js.

(() => {
  const { maak, icoon, t, knop, vraag, ServerFout, tel, wanneer, uur, zeker, briefje, toonFout, nieuwNummer } = School;
  const W = Weergave;
  const inhoud = document.getElementById('inhoud');
  const bewaarbalk = document.getElementById('bewaarbalk');
  const stappenbalk = document.getElementById('stappen');
  const terugLink = document.getElementById('terug');

  let ik;                   // wie er is ingelogd
  let data;                 // wat de server over dit werk heeft verteld
  let werk;                 // het werk zoals het nu op het scherm staat
  let bewaarder = null;     // slaat het werk op. Bij een voorbeeld is er geen bewaarder.
  let voorbeeld = false;
  let geblokkeerd = false;  // opslaan kan niet meer, bijvoorbeeld omdat de les gesloten is
  let inleverNummer;        // zo herkent de server een inzending die twee keer binnenkomt
  let hash;                 // het adres van wat er nu op het scherm staat

  const m = () => data.materiaal.inhoud;
  const scherm = (...kinderen) => maak('div', { class: 'scherm' }, kinderen);
  const naarBoven = () => window.scrollTo({ top: 0, behavior: 'instant' });


  // ==================== WAT STAAT ER OP HET SCHERM? ====================

  async function route() {
    const [soort, ...rest] = location.hash.slice(1).split('/');
    hash = location.hash;
    bewaarder?.stop();
    bewaarder = null;
    data = werk = null;
    voorbeeld = geblokkeerd = false;
    delete document.body.dataset.wacht;
    bewaarbalk.replaceChildren();
    stappenbalk.hidden = true;
    zetTerug(ik.rol === 'docent' ? '/lesmaker.html' : '/mijn-lessen.html', 'My lessons');
    document.body.classList.remove('breeduit');

    if (soort === 'voorbeeld') { if (ik.rol !== 'docent') return location.replace('/student.html'); return rest[0] === 'les' ? toonLesvoorbeeld(rest[1], rest[2]) : toonVoorbeeld(rest[1], rest.slice(2)); }
    if (ik.rol !== 'leerling') return location.replace('/teacher.html');
    if (soort === 'werk') return laad(rest[0]);
    if (soort === 'start') { const { pogingId } = await vraag('POST', `/api/onderdelen/${rest[0]}/begin`); return naarWerk(pogingId); }
    if (soort === 'kies') return toonKiezen(rest.join('/'));
    location.replace('/mijn-lessen.html');
  }

  function naarWerk(id) {
    history.replaceState(null, '', `#werk/${id}`);
    hash = location.hash;
    return laad(id);
  }

  function zetTerug(adres, tekst) {
    terugLink.href = adres;
    terugLink.textContent = tekst;
  }

  // Haalt het werk op bij de server. Je begint altijd met wat daar staat, ook op een ander apparaat.
  async function laad(id) {
    begin(await vraag('GET', `/api/werk/${id}`));
  }

  function begin(nieuw) {
    data = nieuw;
    werk = structuredClone(data.werk);
    inleverNummer = nieuwNummer();
    geblokkeerd = false;
    bewaarder?.stop();
    bewaarder = null;
    bewaarbalk.replaceChildren();
    document.title = `${data.materiaal.titel} - English Hub`;
    if (data.les) zetTerug(`/mijn-lessen.html#les/${data.les.uitgaveId}`, data.les.titel); else zetTerug('/student.html', 'Practice');
    naarBoven();
    if (data.poging.status !== 'bezig') return toonIngeleverd();
    if (data.conflict) return toonConflict({ id: data.conflict.id, mijn: data.conflict.werk, mijnTijd: data.conflict.gemaakt, server: data.werk, revisie: data.poging.revisie, opgeslagen: data.poging.opgeslagen });
    if (data.les?.gesloten) return toonGesloten();
    maakOpslag();
    toonWerk();
  }

  function toonWerk() {
    if (data.materiaal.soort === 'vragen') toonVragen(); else toonSchrijven();
  }


  // ==================== OPSLAAN ====================

  const standregel = maak('p', { class: 'bewaarstand' });
  const meldstand = maak('p', { class: 'verborgen', role: 'status' });     // voor een voorleesprogramma: alleen als er iets mis is
  const uitlegvak = maak('div', { class: 'opslaguitleg', hidden: true });

  function maakOpslag() {
    const { poging } = data;
    let laatst = poging.opgeslagen;
    bewaarder = maakBewaarder({
      adres: `/api/werk/${poging.id}`, revisie: poging.revisie, lees: () => werk,
      bijStand(stand, extra) {
        if (stand === 'saved') laatst = extra;
        toonStand(stand, laatst, extra);
      },
      bijStop,
    });
    toonStand(laatst ? 'saved' : 'leeg', laatst);
    bewaarbalk.replaceChildren(standregel, meldstand, knop('Save and exit', 'knop lijn', () => gaWeg(terugLink.getAttribute('href'))));
  }

  // De vier standen. "Saved" komt pas als de server heeft gezegd dat het gelukt is.
  const STANDEN = {
    leeg: ['opdracht', 'No changes yet'], saving: ['wissel', 'Saving…'], saved: ['vink', 'Saved'],
    offline: ['sluit', 'Offline – changes not yet saved'], error: ['sluit', 'Could not save – try again'],
  };
  let vorigeStand, vorigeUitleg;
  function toonStand(stand, laatst, fout) {
    const [tekening, tekst] = STANDEN[stand];
    const mis = ['offline', 'error'].includes(stand);
    standregel.className = `bewaarstand ${stand}`;
    standregel.replaceChildren(icoon(tekening), maak('span', {}, maak('b', {}, tekst), stand === 'saved' && laatst && maak('span', { class: 'tijdstip' }, ` ${uur(laatst)}`)));
    if (stand === 'saving' && ['offline', 'error'].includes(vorigeStand)) return;   // bij een nieuwe poging blijft de uitleg nog even staan
    vorigeStand = stand;
    uitlegvak.hidden = !mis;
    if (!mis) { meldstand.textContent = vorigeUitleg = ''; delete document.body.dataset.wacht; return; }
    const uitgelogd = fout?.status === 401;
    if (uitgelogd) document.body.dataset.wacht = '1';
    if (vorigeUitleg === `${stand} ${fout?.status} ${laatst}`) return;   // de uitleg staat er al
    vorigeUitleg = `${stand} ${fout?.status} ${laatst}`;
    meldstand.textContent = tekst;
    uitlegvak.replaceChildren(
      maak('p', {}, uitgelogd ? t('You are signed out. Sign in again in a new tab, then come back here and try again.', 'Je bent uitgelogd. Log opnieuw in op een nieuw tabblad. Kom dan hier terug en probeer het opnieuw.')
        : [400, 413].includes(fout?.status) ? t(fout.message, fout.nl)
          : t('Your work is still on this screen. Keep this page open. We try again by ourselves.', 'Je werk staat nog op dit scherm. Laat deze pagina open. We proberen het vanzelf opnieuw.')),
      maak('p', {}, t(`Only saved changes are on your other devices. ${laatst ? `Last saved: ${wanneer(laatst)}.` : 'Nothing is saved yet.'}`, 'Op een ander apparaat zie je alleen wat is opgeslagen.')),
      maak('div', { class: 'knoppen' }, knop('Try again', 'knop', () => bewaarder?.nogEens()), uitgelogd && maak('a', { class: 'knop lijn', href: '/inloggen.html', target: '_blank' }, 'Sign in')));
  }

  const veranderd = (meteen) => bewaarder?.wijzig({ meteen });

  // Er gaat iets mis waardoor opslaan niet meer kan
  function bijStop(fout) {
    if (fout.code === 'conflict') {
      const { id, server } = fout.uit;
      toonConflict({ id, mijn: structuredClone(werk), mijnTijd: Date.now(), server: server.werk, revisie: server.revisie, opgeslagen: server.opgeslagen, hier: true });
    } else if (![400, 413].includes(fout.status)) blokkeer(fout);
  }

  // De les is gesloten, of het werk is al ingeleverd. De tekst blijft op het scherm, zodat je hem kunt kopiëren.
  function blokkeer(fout) {
    geblokkeerd = true;
    standregel.className = 'bewaarstand error';
    standregel.replaceChildren(icoon('sluit'), maak('b', {}, 'Not saved'));
    uitlegvak.hidden = true;
    inhoud.replaceChildren(scherm(maak('section', { class: 'kaart meldkaart', role: 'alert' }, maak('h1', { tabindex: '-1' }, fout.status === 423 ? 'This lesson is closed' : 'You cannot change this work any more'),
      maak('p', {}, t(fout.message, fout.nl)),
      data.materiaal.soort === 'schrijven' && maak('div', {}, maak('p', {}, t('This is the text on your screen. You can copy it.', 'Dit is de tekst op je scherm. Je kunt hem kopiëren.')), W.maakTekstvel(werk, m())),
      maak('div', { class: 'knoppen' },
        fout.code === 'al-ingeleverd' && knop('See what you handed in', 'knop', () => laad(data.poging.id)),
        data.materiaal.soort === 'schrijven' && knop('Copy my text', 'knop lijn', async () => briefje(await kopieerTekst(werk.tekst) ? 'Your text is copied.' : 'Copying does not work in this browser.', '')),
        maak('a', { class: 'knop lijn', href: terugLink.getAttribute('href') }, 'Back to the lesson')))));
    naarBoven();
  }

  // Weggaan: eerst het laatste werk opslaan. Lukt dat niet, dan blijft alles staan.
  async function gaWeg(adres) {
    if (geblokkeerd) { if (!(await zeker('Leave this page?', t('Your last changes are not saved.', 'Je laatste veranderingen zijn niet opgeslagen.'), 'Leave', 'Stay here'))) return; } else if (bewaarder) {
      try { await bewaarder.leegmaken(); } catch (fout) {
        if (fout.code !== 'conflict' && !geblokkeerd) briefje('Your last changes are not saved yet. Your work is still here.', 'Je laatste veranderingen zijn nog niet opgeslagen. Je werk staat er nog.');
        return;
      }
      bewaarder.stop();
    }
    location.href = adres;
  }

  for (const link of document.querySelectorAll('.lesbalk a')) link.addEventListener('click', (gebeurtenis) => {
    if (!bewaarder || bewaarder.allesBewaard() || gebeurtenis.ctrlKey || gebeurtenis.metaKey) return;
    gebeurtenis.preventDefault();
    gaWeg(link.getAttribute('href')).catch(toonFout);
  });
  window.addEventListener('school-wil-uit', (gebeurtenis) => {
    if (!bewaarder || bewaarder.allesBewaard() || geblokkeerd) return;
    gebeurtenis.preventDefault();
    bewaarder.leegmaken().then(() => School.logUit()).catch(() => briefje('You are not signed out. Your last changes are not saved yet.', 'Je bent niet uitgelogd. Je laatste veranderingen zijn nog niet opgeslagen.'));
  });
  window.addEventListener('hashchange', async () => {
    if (location.hash === hash) return;
    const nieuw = location.hash;
    try { await bewaarder?.leegmaken(); } catch { history.replaceState(null, '', hash); return; }
    history.replaceState(null, '', nieuw);
    route().catch((fout) => inhoud.replaceChildren(School.foutkaart(fout)));
  });


  // ==================== TWEE VERSIES ====================

  // Hetzelfde werk is op twee plekken veranderd. De leerling ziet allebei de versies en kiest.
  function toonConflict({ id, mijn, mijnTijd, server, revisie, opgeslagen, hier = false }) {
    bewaarder?.stop();
    uitlegvak.hidden = true;
    stappenbalk.hidden = true;
    document.body.classList.add('breeduit');
    if (bewaarbalk.children.length) { standregel.className = 'bewaarstand error'; standregel.replaceChildren(icoon('wissel'), maak('b', {}, 'Two versions – choose one')); }
    const kies = (keuze) => async () => {
      let uit;
      try { uit = await vraag('POST', `/api/werk/${data.poging.id}/conflict`, { conflictId: id, keuze, revisie, opslagId: nieuwNummer() }); } catch (fout) {
        if (fout.code !== 'conflict') throw fout;
        return toonConflict({ id, mijn, mijnTijd, server: fout.uit.server.werk, revisie: fout.uit.server.revisie, opgeslagen: fout.uit.server.opgeslagen, hier });
      }
      begin(uit);
      // Heb je na de melding nog iets getypt? Dan hoort dat ook bij jouw versie.
      if (keuze === 'mijn' && bewaarder && JSON.stringify(uit.werk) !== JSON.stringify(mijn)) { werk = mijn; toonWerk(); veranderd(true); }
      briefje('Your choice is saved.', 'Je keuze is opgeslagen.');
    };
    const versie = (kop, nl, tijd, inhoudVan, keuze) => maak('section', { class: 'kaart versie' }, maak('h2', {}, t(kop, nl)), maak('p', { class: 'zacht' }, tijd), inhoudVan,
      maak('div', { class: 'knoppen' }, knop('Keep this version', 'knop', kies(keuze))));
    const anders = data.materiaal.soort === 'vragen' ? m().vragen.filter((v) => JSON.stringify(mijn.antwoorden[v.id]) !== JSON.stringify(server.antwoorden[v.id])) : [];
    const laatZien = (versieWerk) => (data.materiaal.soort === 'schrijven'
      ? [maak('p', {}, maak('b', {}, tel(Briefcontrole.telWoorden(versieWerk.tekst), 'word'))), W.maakTekstvel(versieWerk, m())]
      : maak('ul', { class: 'verschillen' }, anders.map((v) => maak('li', {}, maak('b', {}, `Question ${v.id}`), W.maakVraag(v, { waarde: versieWerk.antwoorden[v.id], vast: true, taal: m().taal })))));
    inhoud.replaceChildren(scherm(
      maak('div', { class: 'schermkop' }, maak('h1', { tabindex: '-1' }, 'There are two versions of your work'), maak('p', {}, t('You changed this work in two places, for example in two tabs. Nothing is lost. Choose the version you want to go on with.', 'Je hebt dit werk op twee plekken veranderd, bijvoorbeeld in twee tabbladen. Er is niets weg. Kies met welke versie je verder wilt.'))),
      maak('div', { class: 'naast-elkaar' },
        versie(hier ? 'On this screen' : 'The other version', hier ? 'Op dit scherm' : 'De andere versie', `Changed ${wanneer(mijnTijd)}`, laatZien(mijn), 'mijn'),
        versie('Saved from another place', 'Opgeslagen vanaf een andere plek', `Saved ${wanneer(opgeslagen)}`, laatZien(server), 'server'))));
    naarBoven();
    inhoud.querySelector('h1').focus();
  }

  function toonGesloten() {
    inhoud.replaceChildren(scherm(kopkaart('This lesson is closed', [maak('p', {}, t('You can still read your work, but you cannot change it. Ask your teacher if you need more time.', 'Je kunt je werk nog lezen, maar niet meer veranderen. Vraag je docent om meer tijd als je dat nodig hebt.'))]), mijnWerk()));
  }


  // ==================== DE KOP VAN HET SCHERM ====================

  const waar = () => maak('p', { class: 'waar' }, maak('span', { class: 'niveau' }, data.materiaal.niveau), ` ${[data.les?.titel, data.poging?.nummer > 1 && `Version ${data.poging.nummer}`].filter(Boolean).join(' · ') || (voorbeeld ? 'Pupil view' : 'Practice')}`);
  const voorbeeldbalk = () => voorbeeld && maak('p', { class: 'voorbeeldbalk' }, icoon('zoek'), maak('span', {}, t('Pupil view. Nothing you do here is saved.', 'Zo ziet een leerling het. Er wordt niets opgeslagen.')));
  const termijnregel = () => { const regel = data.les && School.termijn({ streef: data.les.streef, sluit: data.les.sluit }, data.les.streef && Date.now() > data.les.streef); return regel && maak('p', { class: 'zacht' }, t(...regel)); };

  // Heeft de docent een les uit de bibliotheek klaargezet? Dan horen daar soms bestanden bij, zoals een werkblad.
  const bestanden = () => data.materiaal.bestanden?.length > 0 && maak('section', { class: 'kaart' }, W.kop('Files with this lesson', 'Bestanden bij deze les'), School.bestandenlijst(data.materiaal.bestanden));

  // Zet Nederlands aan of uit, en log uit. Dit staat onder het werk.
  const onderkant = () => maak('div', { class: 'spelervoet' }, School.taalknop(ik), !voorbeeld && knop('Sign out', 'link', School.logUit));


  // ==================== VRAGEN ====================

  const isKlaar = (v) => { const a = werk.antwoorden[v.id]; return a !== undefined && a !== null && a !== '' && (typeof a !== 'string' || a.trim() !== '') && (!Array.isArray(a) || (v.type === 'orden' ? a.length === v.nodig : a.length > 0)); };
  const openVragen = () => m().vragen.filter((v) => !isKlaar(v));

  function toonVragen() {
    const { vragen, delen } = m();
    stappenbalk.hidden = true;
    const strip = maak('nav', { class: 'vraagnummers', 'aria-label': 'Questions' });
    const vlak = maak('div', { class: 'vraagvlak' });
    let getekendDeel = null, tekstkant;

    function naar(stap, { focus = true } = {}) {
      werk.stap = stap;
      veranderd(true);
      teken({ focus });
    }
    function tekenStrip() {
      strip.replaceChildren(maak('ol', {}, vragen.map((v, i) => {
        const vak = maak('button', { type: 'button', class: isKlaar(v) ? 'klaar' : '', 'aria-current': werk.stap === i + 1 && 'step', 'aria-label': `Question ${i + 1}, ${isKlaar(v) ? 'answered' : 'no answer yet'}` }, `${i + 1}`);
        vak.addEventListener('click', () => naar(i + 1));
        return maak('li', {}, vak);
      })), maak('p', { class: 'zacht' }, `${vragen.length - openVragen().length} of ${vragen.length} answered`));
    }

    function teken({ focus = false } = {}) {
      tekenStrip();
      if (werk.stap > vragen.length) { getekendDeel = null; vlak.replaceChildren(maakOverzicht(naar)); } else {
        const v = vragen[werk.stap - 1];
        const deel = delen[v.deel];
        const metGat = v.gat !== undefined;
        const maakTekstkant = () => W.maakBijTekst(m(), v.deel, { antwoorden: werk.antwoorden, gat: v.gat, naarVraag: metGat ? (id) => { naar(Number(id)); toonKant('vragen'); } : null });
        if (getekendDeel !== v.deel) {
          const tekst = maakTekstkant();
          document.body.classList.toggle('breeduit', Boolean(tekst));
          tekstkant = tekst && maak('div', { class: 'tekstkant', tabindex: '0', role: 'region', 'aria-label': 'Text' }, tekst);
          vlak.replaceChildren(...(tekst ? [wissel] : []), maak('div', { class: `leesvlak ${tekst ? 'twee' : 'een'}`, 'data-kant': 'vragen' }, tekstkant, maak('div', { class: 'vraagkant' })));
          getekendDeel = v.deel;
          toonKant('vragen');
        } else if (metGat) { const hoogte = tekstkant.scrollTop; tekstkant.replaceChildren(maakTekstkant()); tekstkant.scrollTop = hoogte; }
        vlak.querySelector('.vraagkant').replaceChildren(...maakVraagkant(v, deel));
      }
      if (focus) { const kop = vlak.querySelector('.vraagnr, h1'); kop?.focus({ preventScroll: true }); if (strip.getBoundingClientRect().top < 0) strip.scrollIntoView({ block: 'start' }); }
    }

    // Op een telefoon past er maar één kant op het scherm
    const kanten = [['tekst', 'Text'], ['vragen', 'Question']].map(([kant, naam]) => { const k = maak('button', { type: 'button' }, naam); k.addEventListener('click', () => toonKant(kant)); return [kant, k]; });
    const wissel = maak('div', { class: 'schakel wissel', role: 'group', 'aria-label': 'Show' }, kanten.map(([, k]) => k));
    function toonKant(kant) {
      const leesvlak = vlak.querySelector('.leesvlak');
      if (leesvlak) leesvlak.dataset.kant = kant;
      for (const [naam, k] of kanten) k.setAttribute('aria-pressed', naam === kant);
    }

    function maakVraagkant(v, deel) {
      const n = werk.stap, laatste = n === vragen.length;
      const nederlands = m().taal === 'en' && deel.opdrachtNl;
      const vak = W.maakVraag(v, { waarde: werk.antwoorden[v.id], taal: m().taal, bijKeuze(waarde, meteen) {
        if (waarde === null || waarde === '') delete werk.antwoorden[v.id]; else werk.antwoorden[v.id] = waarde;
        veranderd(meteen);
        tekenStrip();
        if (v.gat !== undefined && meteen) teken();
      } });
      vak.addEventListener('keydown', (toets) => { if (toets.key === 'Enter' && toets.target.matches('input[type="text"]')) { toets.preventDefault(); naar(n + 1); } });
      return [
        maak('h2', { class: 'vraagnr', tabindex: '-1' }, `Question ${n} of ${vragen.length}`),
        maak('p', { class: 'opdracht', lang: m().taal }, W.opmaak(deel.opdracht), nederlands && W.vertaald(deel.opdrachtNl)),
        deel.tip && maak('p', { class: 'leestip', lang: m().taal }, maak('b', {}, 'Tip'), ' ', deel.tip),
        vak,
        maak('div', { class: 'knoppen' }, n > 1 && knop('Previous', 'knop lijn', () => naar(n - 1)), knop([laatste ? 'Check your answers' : 'Next question', icoon('pijl')], 'knop', () => naar(n + 1))),
      ].filter(Boolean);
    }

    werk.stap = Math.min(Math.max(Number(werk.stap) || 1, 1), vragen.length + 1);
    inhoud.replaceChildren(scherm(voorbeeldbalk(),
      maak('div', { class: 'schermkop' }, waar(), maak('h1', {}, data.materiaal.titel), termijnregel(),
        m().hulp && maak('p', {}, maak('a', { class: 'link', href: m().hulp, target: '_blank' }, icoon('uitleg'), maak('span', {}, t('Read the explanation in a new tab', 'Lees de uitleg in een nieuw tabblad'))))),
      strip, uitlegvak, vlak, bestanden(), onderkant()));
    teken();
  }

  // Het overzicht aan het einde: wat heb je nog niet ingevuld?
  function maakOverzicht(naar) {
    const { vragen } = m();
    const open = openVragen();
    const nummers = open.map((v) => vragen.indexOf(v) + 1);
    return maak('section', { class: 'kaart overzicht' },
      maak('h1', { tabindex: '-1' }, t('Check your answers', 'Controleer je antwoorden')),
      maak('p', { class: 'groot' }, maak('b', {}, `${vragen.length - open.length} of ${vragen.length} answered`)),
      open.length ? maak('p', {}, t(`${open.length === 1 ? 'This question has' : 'These questions have'} no answer yet:`, open.length === 1 ? 'Deze vraag heeft nog geen antwoord:' : 'Deze vragen hebben nog geen antwoord:')) : maak('p', {}, t('You have answered every question. You can still change your answers.', 'Je hebt alle vragen beantwoord. Je kunt je antwoorden nog veranderen.')),
      open.length > 0 && maak('ul', { class: 'openvragen' }, nummers.map((n) => maak('li', {}, knop(`Question ${n}`, 'knop lijn', () => naar(n))))),
      maak('div', { class: 'knoppen' }, open.length > 0 ? knop([`Go to question ${nummers[0]}`, icoon('pijl')], 'knop', () => naar(nummers[0])) : knop('Back to the questions', 'knop lijn', () => naar(vragen.length)),
        knop('Hand in', open.length ? 'knop lijn' : 'knop', async () => {
          const uitleg = open.length ? t(`You have not answered ${open.length === 1 ? `question ${nummers[0]}` : `questions ${nummers.slice(0, -1).join(', ')} and ${nummers.at(-1)}`}. After you hand in, you cannot change your answers.`, 'Je hebt nog niet alles beantwoord. Na het inleveren kun je niets meer veranderen.')
            : t('After you hand in, you cannot change your answers.', 'Na het inleveren kun je je antwoorden niet meer veranderen.');
          if (await zeker(open.length ? 'Hand in without all the answers?' : 'Hand in your answers?', uitleg, 'Hand in now', 'Not yet')) await leverIn(open.length > 0);
        })));
  }


  // ==================== INLEVEREN ====================

  // We wachten eerst tot het laatste werk is opgeslagen. Daarna leveren we precies die versie in.
  async function leverIn(metOpen = false) {
    if (voorbeeld) return toonAntwoordmodel();
    inhoud.inert = true;
    try {
      await bewaarder.leegmaken();
      await vraag('POST', `/api/werk/${data.poging.id}/inleveren`, { revisie: bewaarder.revisie(), opslagId: inleverNummer, inleverId: inleverNummer, werk, metOpen });
      bewaarder.stop();
      await laad(data.poging.id);
      inhoud.querySelector('h1')?.focus();
    } catch (fout) {
      if (fout.code === 'conflict') { if (!inhoud.querySelector('.versie')) bijStop(fout); } else if (fout.status === 423) blokkeer(fout);
      else if (!geblokkeerd) briefje(fout.status === 0 ? 'Your work is not handed in yet. There is no connection. Try again.' : `Your work is not handed in yet. ${fout.message}`, fout.status === 0 ? 'Je werk is nog niet ingeleverd. Er is geen verbinding. Probeer het opnieuw.' : `Je werk is nog niet ingeleverd. ${fout.nl ?? ''}`);
    } finally { inhoud.inert = false; }
  }


  // ==================== SCHRIJVEN ====================

  const STAPPEN = [['read', 'Read'], ['plan', 'Plan'], ['write', 'Write'], ['check', 'Check']];
  const metPlan = () => Boolean(m().rubric || m().steun);

  function toonSchrijven() {
    const stappen = STAPPEN.filter(([id]) => id !== 'plan' || metPlan());
    if (!stappen.some(([id]) => id === werk.stap)) werk.stap = 'read';
    const vlak = maak('div', { class: 'schrijfvlak' });

    const naar = (stap) => { werk.stap = stap; veranderd(true); teken(); naarBoven(); vlak.querySelector('h1')?.focus({ preventScroll: true }); };
    function teken() {
      const hier = stappen.findIndex(([id]) => id === werk.stap);
      stappenbalk.hidden = false;
      stappenbalk.replaceChildren(maak('ol', {}, stappen.map(([id, naam], i) => {
        const k = maak('button', { type: 'button', 'aria-current': i === hier && 'step' }, maak('span', { class: 'nummer' }, `${i + 1}`), maak('span', { class: 'stapnaam' }, naam));
        k.addEventListener('click', () => naar(id));
        return maak('li', { class: i < hier ? 'voorbij' : '' }, k);
      })));
      document.body.classList.toggle('breeduit', werk.stap === 'write' || werk.stap === 'check');
      vlak.replaceChildren(...{ read: maakLezen, plan: maakPlannen, write: maakSchrijven, check: maakControleren }[werk.stap](naar).filter(Boolean));
    }
    inhoud.replaceChildren(scherm(voorbeeldbalk(), uitlegvak, vlak, bestanden(), onderkant()));
    teken();
  }

  const woordregel = () => (m().woorden ? `${m().woorden[0]}–${m().woorden[1]} words` : null);
  const stapkop = (en, nl, uitleg, uitlegNl) => maak('div', { class: 'schermkop' }, waar(), maak('h1', { tabindex: '-1' }, t(en, nl)), maak('p', {}, t(uitleg, uitlegNl)));

  function maakLezen(naar) {
    const { aanwijzingen, titel } = m();
    return [
      maak('section', { class: 'lesvak donker' }, maak('div', {}, maak('span', { class: 'niveau' }, data.materiaal.niveau), ` ${data.materiaal.titel}`,
        maak('h1', { tabindex: '-1' }, titel), maak('p', {}, [woordregel(), data.les?.titel].filter(Boolean).join(' · ')))),
      data.poging?.soort === 'verbetering' && maakVorigeFeedback(),
      maak('section', { class: 'kaart opdrachtvak' }, W.maakOpdracht(m())),
      aanwijzingen?.length > 0 && maak('section', { class: 'kaart' }, W.kop('How to write it', 'Zo schrijf je het'), maak('ul', { class: 'punten' }, aanwijzingen.map(W.punt))),
      m().examen && maak('p', { class: 'klein', lang: 'nl' }, `Dit is een eigen opdracht van English Hub, in de vorm van ${m().examen.naam}, ${m().examen.deel}. Hij is niet van Cambridge.`),
      m().rubric && maak('details', { class: 'kaart' }, maak('summary', {}, t('How your teacher marks this', 'Zo beoordeelt je docent dit')),
        maak('dl', { class: 'beoordeellijst' }, m().rubric.criteria.map((c) => maak('div', {}, maak('dt', {}, c.naam), maak('dd', {}, t(c.vraag, c.vraagNl)))))),
      termijnregel(),
      maak('div', { class: 'knoppen' }, metPlan() ? knop(['Make a plan', icoon('pijl')], 'knop', () => naar('plan')) : knop(['Start writing', icoon('pijl')], 'knop', () => naar('write'))),
    ];
  }

  const maakWoorden = () => [W.kop('Words', 'Woorden', 'h3'), maak('dl', { class: 'woordrijen' }, m().steun.woorden.map(([en, nl]) => maak('div', {}, maak('dt', { lang: 'en' }, en), maak('dd', { lang: 'nl' }, nl))))];
  const maakZinnen = () => [W.kop('Sentence starters', 'Zo kun je je zinnen beginnen', 'h3'), maak('ul', { class: 'hulpzinnen', lang: 'en' }, m().steun.zinnen.map((zin) => maak('li', {}, zin)))];

  function maakPlannen(naar) {
    const { steun } = m();
    const vakken = steun?.plan?.length ? steun.plan : [['My plan', 'What do you want to say, and in what order?', 'Wat wil je zeggen, en in welke volgorde?']];
    return [
      stapkop('Make a plan', 'Maak een plan', 'Write key words only. Whole sentences come later.', 'Schrijf alleen steekwoorden op. Hele zinnen komen straks.'),
      maak('section', { class: 'kaart' }, maak('ol', { class: 'planlijst' }, vakken.map(([naam, uitleg, nl], i) => {
        const vak = maak('textarea', { class: 'invoer heel', rows: steun?.plan?.length ? 2 : 7, lang: 'en', maxlength: 1000, autocomplete: 'off', spellcheck: 'false', 'aria-labelledby': `plan-${i}` });
        vak.value = werk.plan[naam] ?? '';
        vak.addEventListener('input', () => { werk.plan[naam] = vak.value; veranderd(false); });
        return maak('li', {}, maak('div', { id: `plan-${i}` }, maak('b', { lang: 'en' }, naam), maak('p', { lang: 'en' }, uitleg, W.vertaald(nl))), vak);
      }))),
      (steun?.woorden?.length > 0 || steun?.zinnen?.length > 0) && maak('div', { class: 'naast-elkaar' },
        steun.woorden.length > 0 && maak('section', { class: 'kaart' }, maakWoorden()), steun.zinnen.length > 0 && maak('section', { class: 'kaart' }, maakZinnen())),
      maak('div', { class: 'knoppen' }, knop(['Start writing', icoon('pijl')], 'knop', () => naar('write'))),
    ];
  }

  // Het vak waar je in typt. We gebruiken het bij Write en bij Check.
  function maakBureau(kop, nl) {
    const { woorden, controle, onderwerp } = m();
    const stand = maak('p', { class: 'stand' });
    const toonAantal = () => {
      const n = Briefcontrole.telWoorden(werk.tekst);
      const [min, max] = woorden ?? [];
      const wat = !woorden ? '' : n < min ? ` · at least ${min - n} more (task: ${woordregel()})` : n > max ? ` · ${n - max} too many (task: ${woordregel()})` : ` · good length (task: ${woordregel()})`;
      stand.replaceChildren(maak('b', {}, tel(n, 'word')), wat);
      stand.className = `stand ${woorden && n >= min && n <= max ? 'past' : ''}`.trim();
    };
    const vel = maak('textarea', { class: 'invoer heel schrijfvel', id: 'schrijfvel', rows: { A1: 10, A2: 14 }[data.materiaal.niveau] ?? 18, lang: 'en', maxlength: 20000, autocomplete: 'off', spellcheck: controle ? 'true' : 'false', 'aria-labelledby': 'schrijfkop' });
    vel.value = werk.tekst;
    vel.addEventListener('input', () => { werk.tekst = vel.value; toonAantal(); veranderd(false); });
    const regel = maak('input', { type: 'text', id: 'onderwerp', lang: 'en', maxlength: 200, autocomplete: 'off', spellcheck: controle ? 'true' : 'false' });
    regel.value = werk.onderwerp;
    regel.addEventListener('input', () => { werk.onderwerp = regel.value; veranderd(false); });
    toonAantal();
    return maak('section', { class: 'kaart bureau' }, maak('h2', { id: 'schrijfkop' }, t(kop, nl)), onderwerp && maak('label', { class: 'veld' }, maak('span', {}, t('Subject', 'Onderwerp')), regel), vel, stand);
  }

  // Een concept is van de leerling. De docent ziet het pas na het inleveren, of als je het zelf deelt.
  function maakDelen() {
    if (!data.les || voorbeeld) return null;
    const vakje = maak('input', { type: 'checkbox', autocomplete: 'off' });
    vakje.checked = data.poging.gedeeld;
    vakje.addEventListener('change', async () => {
      try { data.poging.gedeeld = (await vraag('POST', `/api/werk/${data.poging.id}/delen`, { aan: vakje.checked })).gedeeld; briefje(vakje.checked ? 'Your teacher can now read your draft.' : 'Your draft is private again.', vakje.checked ? 'Je docent kan je concept nu lezen.' : 'Je concept is weer privé.'); } catch (fout) { vakje.checked = !vakje.checked; toonFout(fout); }
    });
    return maak('label', { class: 'vinkrij delen' }, vakje, maak('span', {}, t('Let my teacher read my draft. If you do not choose this, your teacher only sees your text after you hand in.', 'Laat mijn docent meelezen. Kies je dit niet? Dan ziet je docent je tekst pas na het inleveren.')));
  }

  function maakSchrijven(naar) {
    const plannen = Object.entries(werk.plan).filter(([, tekst]) => tekst.trim());
    const kaartjes = [
      ['Task', () => W.maakOpdracht(m(), { kopjes: 'h3' })],
      ...(data.poging?.soort === 'verbetering' ? [['Feedback', () => [maakVorigeFeedback(true)]]] : []),
      ...(metPlan() ? [['Plan', () => (plannen.length ? [maak('dl', { class: 'planterug' }, plannen.map(([naam, tekst]) => maak('div', {}, maak('dt', { lang: 'en' }, naam), maak('dd', { lang: 'en' }, tekst))))] : [maak('p', {}, t('You have no plan yet.', 'Je hebt nog geen plan.')), knop('Make a plan', 'link', () => naar('plan'))])]] : []),
      ...(m().steun?.woorden.length ? [['Words', maakWoorden]] : []),
      ...(m().steun?.zinnen.length ? [['Sentences', maakZinnen]] : []),
    ];
    const vak = maak('div', { class: 'hulpvak' });
    const rij = maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Help' });
    const kies = (n) => { vak.replaceChildren(...kaartjes[n][1]().filter(Boolean)); [...rij.children].forEach((k, i) => k.setAttribute('aria-pressed', i === n)); };
    rij.append(...kaartjes.map(([naam], i) => { const k = maak('button', { type: 'button' }, naam); k.addEventListener('click', () => kies(i)); return k; }));
    kies(data.poging?.soort === 'verbetering' ? 1 : 0);
    const hulpkant = maak('section', { class: 'kaart hulpkant', 'aria-label': 'Help' }, maak('h2', { class: 'verborgen' }, 'Task and help'), rij, vak);
    const schrijfkant = maak('div', { class: 'schrijfkant' }, maakBureau('Your text', 'Jouw tekst'), maakDelen(), maak('div', { class: 'knoppen' }, knop(['Check your text', icoon('pijl')], 'knop', () => naar('check'))));
    const smal = matchMedia('(max-width: 61.99rem)').matches;   // op een telefoon staat eerst je tekst, en daaronder de hulp
    return [
      data.poging?.soort === 'verbetering'
        ? stapkop('Improve your text', 'Verbeter je tekst', 'Your first version is saved. You are now working on a copy.', 'Je eerste versie blijft bewaard. Je werkt nu in een kopie.')
        : stapkop('Write your text', 'Schrijf je tekst', 'Do not worry about mistakes. You can correct them in the next step.', 'Een foutje is niet erg. Verbeteren doe je in de volgende stap.'),
      maak('div', { class: 'werkplek' }, smal ? [schrijfkant, hulpkant] : [hulpkant, schrijfkant]),
    ];
  }

  function maakControleren() {
    const { controle, punten, taal, rubric } = m();
    const uitkomst = maak('div', { class: 'uitkomst', role: 'status' });
    const kijk = () => {
      const meldingen = Briefcontrole.controleer(werk.tekst, controle, werk.onderwerp);
      const metNl = taal === 'nl' && !document.body.classList.contains('zonder-nl') ? 'nl' : 'en';
      uitkomst.replaceChildren(maakMeldingen([...meldingen].sort((a, b) => (a.soort === 'goed') - (b.soort === 'goed')), metNl));
    };
    return [
      stapkop('Check your text', 'Controleer je tekst', 'Read your text aloud. Change what you want. Then hand it in.', 'Lees je tekst hardop. Verander wat je wilt. Lever hem daarna in.'),
      maak('div', { class: 'werkplek' },
        maak('div', { class: 'hulpkant los' },
          rubric && punten?.length > 0 && maak('section', { class: 'kaart' }, W.kop('Is everything in your text?', 'Staat alles in je tekst?'), maak('ul', { class: 'punten' }, punten.map(W.punt))),
          controle && maak('section', { class: 'kaart' }, W.kop('Computer check', 'Automatische controle'), maak('p', { class: 'klein' }, t('The computer looks at fixed things, such as length and common mistakes. It does not understand your story and it can be wrong. You decide.', 'De computer kijkt vaste dingen na, zoals de lengte en bekende fouten. Hij begrijpt je verhaal niet en kan zich vergissen. Jij beslist.')),
            maak('div', { class: 'knoppen' }, knop('Check my text', 'knop lijn', kijk)), uitkomst),
          !rubric && !controle && maak('section', { class: 'kaart' }, W.maakOpdracht(m(), { kopjes: 'h2' }))),
        maak('div', { class: 'schrijfkant' }, maakBureau('Your text', 'Jouw tekst'), maakDelen(), maak('div', { class: 'knoppen' }, knop('Hand in', 'knop', async () => {
          const n = Briefcontrole.telWoorden(werk.tekst);
          if (!n) return briefje('Write your text first.', 'Schrijf eerst je tekst.');
          const [min] = m().woorden ?? [0];
          const uitleg = [`Your text has ${tel(n, 'word')}${n < min ? `. The task asks for at least ${min}` : ''}. After you hand in, you cannot change this version.`, `Je tekst heeft ${n === 1 ? '1 woord' : `${n} woorden`}${n < min ? `. De opdracht vraagt er minstens ${min}` : ''}. Na het inleveren kun je deze versie niet meer veranderen.`];
          if (await zeker('Hand in your text?', t(...uitleg), 'Hand in now', 'Not yet')) await leverIn();
        })))),
    ];
  }

  // Bij het verbeteren: de feedback op je vorige versie
  function maakVorigeFeedback(kaal = false) {
    const vorige = data.versies.filter((v) => v.nummer < data.poging.nummer && v.feedback).at(-1);
    const vak = maak('div', kaal ? {} : { class: 'kaart' }, maak('p', { class: 'zacht' }, 'Loading…'));
    if (!vorige) { vak.replaceChildren(maak('p', {}, 'There is no feedback.')); return vak; }
    vraag('GET', `/api/werk/${vorige.id}`).then((oud) => vak.replaceChildren(maak(kaal ? 'h3' : 'h2', {}, t(`Feedback on version ${vorige.nummer}`, `Feedback op versie ${vorige.nummer}`)), ...maakFeedbacktekst(oud.feedback), maak('p', {}, maak('a', { class: 'link', href: `#werk/${vorige.id}` }, `Open version ${vorige.nummer}`))))
      .catch((fout) => vak.replaceChildren(maak('p', {}, t(fout.message, fout.nl))));
    return vak;
  }


  // ==================== INGELEVERD WERK EN FEEDBACK ====================

  const kopkaart = (titel, regels) => maak('section', { class: 'lesvak donker uitslagvak' }, maak('div', {}, maak('span', { class: 'niveau' }, data.materiaal.niveau), ` ${[data.les?.titel, data.materiaal.titel].filter(Boolean).join(' · ')}`, maak('h1', { tabindex: '-1' }, titel), regels));

  function maakFeedbacktekst(f) {
    return [
      f.opmerking && maak('p', { class: 'opmerking', lang: 'en' }, f.opmerking),
      f.volgendeStap && maak('div', { class: 'volgendestap' }, maak('b', {}, t('Next step', 'Volgende stap')), maak('p', {}, f.volgendeStap)),
    ].filter(Boolean);
  }

  function toonIngeleverd() {
    const { poging, feedback: f, materiaal, versies } = data;
    document.body.classList.remove('breeduit');
    stappenbalk.hidden = true;
    const nieuwer = versies.find((v) => v.nummer > poging.nummer && v.status === 'bezig');
    const schrijven = materiaal.soort === 'schrijven';
    const stand = f ? (f.actie === 'verbeter' ? t('Your teacher wants you to improve this.', 'Je docent wil dat je dit verbetert.') : t('Completed', 'Klaar'))
      : schrijven ? t('Awaiting feedback', 'Wacht op feedback') : t('Your teacher shows the result later.', 'Je docent laat de uitslag later zien.');
    const oefening = !data.les;

    inhoud.replaceChildren(scherm(
      kopkaart(poging.nummer > 1 || versies.length > 1 ? `Version ${poging.nummer} is handed in` : 'Your work is handed in', [
        maak('p', { class: 'groot' }, stand),
        f && f.score !== null && maak('p', { class: 'groot' }, maak('b', {}, `${f.score}`), ` of ${f.max} points${versies.length > 1 ? ` · version ${poging.nummer}` : ''}`),
        maak('p', {}, `Handed in ${wanneer(poging.ingeleverd)}`),
        !f && maak('p', {}, t('No result yet does not mean zero points.', 'Nog geen uitslag betekent niet dat je nul punten hebt.')),
        maak('div', { class: 'knoppen' },
          nieuwer && maak('a', { class: 'knop', href: `#werk/${nieuwer.id}` }, nieuwer.soort === 'verbetering' ? 'Improve your work' : 'Start the new attempt', icoon('pijl')),
          !oefening && maak('a', { class: `knop ${nieuwer ? 'lijn' : ''}`.trim(), href: terugLink.getAttribute('href') }, 'Back to the lesson'),
          oefening && knop('Practise again', 'knop', async () => { const { pogingId } = await vraag('POST', '/api/oefenen', materiaal.bron); location.hash = `#werk/${pogingId}`; }),
          oefening && maak('a', { class: 'knop lijn', href: '/student.html' }, 'Student Hub')),
      ]),
      f && (f.opmerking || f.volgendeStap || f.rubric) && maak('section', { class: 'kaart feedbackvak' }, W.kop('Feedback from your teacher', 'Feedback van je docent'), maakFeedbacktekst(f),
        f.rubric && Object.keys(f.rubric).length > 0 && materiaal.inhoud.rubric && W.maakRubricUitslag(materiaal.inhoud.rubric, f.rubric, { nl: true })),
      f?.uitslag && maak('div', { class: 'uitslagdelen' }, W.maakUitslaglijst(m(), f.uitslag)),
      f?.model && maak('details', { class: 'kaart' }, maak('summary', {}, t('Read an example text', 'Lees een voorbeeldtekst')), maak('p', { class: 'klein' }, t('This is one good answer. Your text can be different and also good.', 'Dit is één goed antwoord. Jouw tekst mag anders zijn en ook goed.')), maakBrief(f.model)),
      mijnWerk(Boolean(f?.uitslag)),
      versies.length > 1 && maak('section', { class: 'kaart' }, W.kop('All your versions', 'Al je versies'), maak('ul', { class: 'versielijst' }, versies.map((v) => maak('li', {},
        v.id === poging.id ? maak('b', {}, `Version ${v.nummer}`) : maak('a', { class: 'link', href: `#werk/${v.id}` }, `Version ${v.nummer}`),
        maak('span', { class: 'zacht' }, v.status === 'bezig' ? 'In progress' : `Handed in ${wanneer(v.ingeleverd)}${v.feedback ? ' · feedback ready' : ''}`))))),
      onderkant()));
  }

  // Wat je hebt ingeleverd. Je kunt het lezen, maar niet meer veranderen.
  function mijnWerk(kort = false) {
    if (data.materiaal.soort === 'schrijven') return maak('section', { class: 'kaart' }, W.kop('Your text', 'Jouw tekst'), maak('p', { class: 'zacht' }, tel(Briefcontrole.telWoorden(werk.tekst), 'word')), werk.tekst || werk.onderwerp ? W.maakTekstvel(werk, m()) : maak('p', {}, t('You have not written anything yet.', 'Je hebt nog niets geschreven.')), maak('details', {}, maak('summary', {}, t('Read the task again', 'Lees de opdracht nog een keer')), W.maakOpdracht(m(), { kopjes: 'h3' })));
    const teksten = [...new Set(m().delen.map((d) => d.tekst))].map((naam) => m().delen.findIndex((d) => d.tekst === naam)).map((d) => W.maakBijTekst(m(), d, { antwoorden: werk.antwoorden })).filter(Boolean);
    return maak('div', { class: 'uitslagdelen' },
      !kort && maak('details', { class: 'kaart' }, maak('summary', {}, t('See your answers', 'Bekijk je antwoorden')), maak('ol', { class: 'uitslaglijst' }, m().vragen.map((v) => maak('li', { class: 'vraag' }, maak('span', { class: 'nr' }, v.id), W.maakVraag(v, { waarde: werk.antwoorden[v.id], vast: true, taal: m().taal }))))),
      teksten.length > 0 && maak('details', { class: 'kaart' }, maak('summary', {}, t('Read the text again', 'Lees de tekst nog een keer')), teksten));
  }


  // ==================== ZELF OEFENEN ====================

  async function toonKiezen(doel) {
    zetTerug('/student.html', 'Student Hub');
    const vak = await Materiaalkiezer.maakKeuze(doel, { knoptekst: 'Start', bijKlaar: async (bron) => { const { pogingId } = await vraag('POST', '/api/oefenen', bron); await naarWerk(pogingId); } });
    inhoud.replaceChildren(scherm(maak('div', { class: 'schermkop' }, maak('h1', {}, t('Practise and save', 'Oefenen en opslaan')), maak('p', {}, t('Your answers are saved, so you can go on later. This is your own practice: your teacher does not see it.', 'Je antwoorden worden opgeslagen, zodat je later verder kunt. Dit is je eigen oefening: je docent ziet het niet.'))),
      maak('section', { class: 'kaart keuzevak' }, vak), onderkant()));
  }


  // ==================== VOORBEELD VOOR DE DOCENT ====================

  async function toonVoorbeeld(id, terug) {
    const { materiaal, sleutel } = await vraag('GET', `/api/materiaal/${id}`);
    voorbeeld = true;
    data = { materiaal, sleutel, poging: null, les: null, versies: [] };
    werk = materiaal.soort === 'vragen' ? { antwoorden: {}, stap: 1 } : { tekst: '', onderwerp: '', plan: {}, stap: 'read' };
    if (terug.length === 2) zetTerug(`#voorbeeld/les/${terug.join('/')}`, 'Back to the lesson'); else zetTerug('/lesmaker.html', 'My lessons');
    naarBoven();
    toonWerk();
  }

  // Inleveren kan hier niet. In plaats daarvan ziet de docent de goede antwoorden.
  function toonAntwoordmodel() {
    const { sleutel } = data;
    document.body.classList.remove('breeduit');
    stappenbalk.hidden = true;
    inhoud.replaceChildren(scherm(voorbeeldbalk(), kopkaart('A pupil hands in here', [maak('p', {}, t('In this preview nothing is handed in. A pupil sees the answers only when you allow it.', 'In dit voorbeeld wordt niets ingeleverd. Een leerling ziet de antwoorden pas als jij dat toestaat.')), maak('div', { class: 'knoppen' }, knop('Look at it again', 'knop', () => route()))]),
      maak('section', { class: 'kaart' }, W.kop('Right answers', 'Goede antwoorden'), sleutel.vragen
        ? maak('ol', { class: 'uitslaglijst' }, m().vragen.map((v) => maak('li', { class: 'vraag' }, maak('span', { class: 'nr' }, v.id), maak('p', { class: 'antwoordregel', lang: 'en' }, maak('b', {}, sleutel.vragen[v.id].toon)))))
        : sleutel.model ? maakBrief(sleutel.model) : maak('p', {}, 'There is no example text for this task.'))));
    naarBoven();
  }

  async function toonLesvoorbeeld(lesId, variantId) {
    const les = await vraag('GET', `/api/lessen/${lesId}`);
    const variant = les.varianten.find((v) => v.id === variantId) ?? les.varianten[0];
    voorbeeld = true;
    zetTerug(`/lesmaker.html#les/${lesId}`, 'Back to editing');
    inhoud.replaceChildren(scherm(voorbeeldbalk(),
      les.varianten.length > 1 && maak('nav', { class: 'schakel', 'aria-label': 'Version' }, les.varianten.map((v) => maak('a', { href: `#voorbeeld/les/${lesId}/${v.id}`, 'aria-current': v.id === variant.id && 'true' }, v.naam || v.niveau || 'Version'))),
      maak('div', { class: 'schermkop' }, maak('h1', {}, les.titel), les.leerdoel && maak('p', {}, maak('b', {}, 'Goal: '), les.leerdoel), les.instructie && maak('p', { class: 'opmerking' }, les.instructie)),
      variant.onderdelen.length ? maak('ol', { class: 'delenrij' }, variant.onderdelen.map((o, i) => maak('li', { class: 'kaart' }, maak('span', { class: 'vakje' }, `${i + 1}`), maak('div', {}, maak('h2', {}, o.materiaal.titel), maak('p', { class: 'zacht' }, [o.materiaal.ondertitel, o.materiaal.niveau, o.verplicht ? 'Compulsory' : 'Optional'].filter(Boolean).join(' · '))),
        maak('a', { class: 'knop', href: `#voorbeeld/materiaal/${o.materiaalId}/${lesId}/${variant.id}` }, 'Start'))))
        : maak('p', { class: 'kaart' }, t('This version has no parts yet.', 'Deze variant heeft nog geen onderdelen.'))));
  }

  School.start(null, async (alles) => {
    if (!alles.ik) return School.naarInloggen();
    ik = alles.ik;
    await route();
  });
})();
