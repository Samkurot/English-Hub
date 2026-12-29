'use strict';

// English Hub: alles wat pagina's nodig hebben om met de schoolserver te praten.
//
// Dit bestand werkt alleen als de schoolserver aanstaat (server/start.js). Op de openbare website
// wordt het niet geladen. Daar verandert er dus niets.
//
// Zo werken de bestanden samen:
//   dit bestand             praat met de server, zet het menu goed en regelt het uitloggen
//   js/klassen.js           My classes: klassen, uitnodigen, volgen en nakijken (docent)
//   js/lesmaker.js          My lessons: een les maken en klaarzetten (docent)
//   js/beheer.js            School: collega's, accounts, opruimen en back-ups (beheerder)
//   js/mijn-lessen.js       My lessons, My progress en Feedback (leerling)
//   js/speler.js            de plek waar een leerling werkt, met automatisch opslaan
//   js/aanbod.js            mededelingen, onderhoud en teksten die de eigenaar in het beheer instelt
//   js/voorbeelden.js       verzonnen gegevens voor het voorbeeld in het beheer

const School = (() => {

  // ==================== STUKJES PAGINA ====================

  function maak(soort, kenmerken = {}, ...kinderen) {
    const element = document.createElement(soort);
    for (const [naam, waarde] of Object.entries(kenmerken)) if (waarde !== false && waarde !== null && waarde !== undefined) element.setAttribute(naam, waarde === true ? '' : waarde);
    element.append(...kinderen.flat(Infinity).filter((kind) => kind !== null && kind !== undefined && kind !== false));
    return element;
  }
  const icoon = (naam) => maak('span', { class: `i i-${naam}`, 'aria-hidden': 'true' });

  // Een Engelse tekst met de Nederlandse uitleg eronder. Met "Nederlandse uitleg" zet je die regel aan of uit.
  // In het beheer (admin.html) is alles in het Nederlands. Daar staat alleen de Nederlandse zin.
  // Ook op de prijspagina (prijzen.html) is alles in het Nederlands.
  const BEHEER = document.body.dataset.admin !== undefined;
  const NEDERLANDS = BEHEER || document.body.dataset.nederlands !== undefined;
  const t = (en, nl) => NEDERLANDS ? [nl ?? en] : [maak('span', { lang: 'en' }, en), ...(nl ? [' ', maak('span', { class: 'vertaald', lang: 'nl' }, nl)] : [])];

  // Een knop. Is het werk nog bezig, dan kun je niet nog een keer klikken. Gaat het mis, dan zegt de pagina wat er aan de hand is.
  function knop(tekst, stijl, bijKlik, kenmerken = {}) {
    const element = maak('button', { type: 'button', class: stijl, ...kenmerken }, tekst);
    element.addEventListener('click', async (gebeurtenis) => {
      if (element.getAttribute('aria-disabled') === 'true') return;
      element.setAttribute('aria-disabled', 'true');
      try { await bijKlik(gebeurtenis); } catch (fout) { toonFout(fout); } finally { element.removeAttribute('aria-disabled'); }
    });
    return element;
  }


  // ==================== PRATEN MET DE SERVER ====================

  class ServerFout extends Error {
    constructor(status, uit) {
      super(uit.en ?? 'Something went wrong.');
      this.status = status;
      this.code = uit.code;
      this.nl = uit.nl;
      this.uit = uit;
    }
  }
  // De eigenaar kan bekijken wat een docent of leerling ziet: student.html?voorbeeld=leerling. Dan zijn alle gegevens verzonnen.
  // Er gaat niets naar de server. Zo hoeft niemand in te loggen als een ander, en telt het bekijken nergens mee.
  const zoek = new URLSearchParams(location.search);
  const VOORBEELD = !BEHEER && ['leerling', 'docent'].includes(zoek.get('voorbeeld')) ? zoek.get('voorbeeld') : null;
  const OPENBAAR = ['/api/website', '/api/prijzen', '/api/gratis'];   // deze teksten ziet iedereen, dus die zijn in het voorbeeld ook echt
  const ALLEEN_VOORBEELD = { code: 'voorbeeld', en: 'This is only an example. Nothing is started or saved.', nl: 'Dit is een voorbeeld. Er wordt niets gestart of opgeslagen.' };
  let voorbeelden;
  async function uitVoorbeeld(methode, pad) {
    voorbeelden ??= new Promise((klaar, mis) => { const script = maak('script', { src: 'js/voorbeelden.js' }); script.onload = klaar; script.onerror = () => mis(new ServerFout(0, GEEN_NET)); document.head.append(script); });
    await voorbeelden;
    const uit = methode === 'GET' ? Voorbeelden.antwoord(VOORBEELD, pad) : null;
    if (!uit) throw new ServerFout(400, ALLEEN_VOORBEELD);
    return uit;
  }
  const GEEN_NET = { code: 'offline', en: 'There is no connection to the server.', nl: 'Er is geen verbinding met de server.' };

  async function vraag(methode, pad, inhoud) {
    if (VOORBEELD && !OPENBAAR.includes(pad)) return uitVoorbeeld(methode, pad);
    let antwoord;
    try {
      antwoord = await fetch(pad, {
        method: methode, cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(20000),
        headers: methode === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-English-Hub': '1' },
        ...(methode !== 'GET' && { body: JSON.stringify(inhoud ?? {}) }),
      });
    } catch { throw new ServerFout(0, GEEN_NET); }
    let uit;
    try { uit = await antwoord.json(); } catch { throw new ServerFout(antwoord.ok ? 0 : antwoord.status, { code: 'fout', en: 'The server gave an answer we do not understand.', nl: 'De server gaf een antwoord dat we niet begrijpen.' }); }
    if (!antwoord.ok) throw new ServerFout(antwoord.status, uit);
    return uit;
  }

  // Een nummer dat maar één keer voorkomt. Daaraan herkent de server een verzoek dat dubbel binnenkomt.
  const nieuwNummer = () => [...crypto.getRandomValues(new Uint8Array(16))].map((getal) => getal.toString(16).padStart(2, '0')).join('');

  // Wie is er ingelogd? Dit vragen we één keer per pagina.
  const wie = vraag('GET', '/api/ik').catch((fout) => ({ ik: null, fout }));


  // ==================== DATUM EN TIJD ====================

  let zone = 'Europe/Amsterdam';
  const DAG = 86400000;
  const maakTijd = (keuzes) => (tijd) => (tijd ? new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...keuzes }).format(tijd) : '');
  const datum = maakTijd({ weekday: 'short', day: 'numeric', month: 'short' });
  const uur = maakTijd({ hour: '2-digit', minute: '2-digit' });
  const dagcode = maakTijd({ year: 'numeric', month: '2-digit', day: '2-digit' });
  // "today, 14:05", "tomorrow, 09:00" of "Mon 12 Jan, 08:30"
  function wanneer(tijd) {
    if (!tijd) return '';
    const nu = Date.now();
    const dag = { [dagcode(nu)]: 'today', [dagcode(nu + DAG)]: 'tomorrow', [dagcode(nu - DAG)]: 'yesterday' }[dagcode(tijd)] ?? datum(tijd);
    return `${dag}, ${uur(tijd)}`;
  }
  const tel = (aantal, woord, meer = `${woord}s`) => `${aantal} ${aantal === 1 ? woord : meer}`;


  // ==================== MELDINGEN EN VENSTERS ====================

  let klok;
  function briefje(en, nl) {
    const vak = document.getElementById('briefje') ?? document.body.appendChild(maak('div', { class: 'briefje', id: 'briefje', role: 'status' }));
    vak.replaceChildren(...t(en, nl));
    clearTimeout(klok);
    klok = setTimeout(() => vak.replaceChildren(), 7000);
  }
  function toonFout(fout) {
    if (!(fout instanceof ServerFout)) console.error(fout);
    if (fout.status === 401) return naarInloggen();
    briefje(fout instanceof ServerFout ? fout.message : 'Something went wrong. Please try again.', fout instanceof ServerFout ? fout.nl : 'Er ging iets mis. Probeer het nog een keer.');
  }

  // Een venster boven op de pagina. Met Escape of de sluitknop gaat het weer dicht.
  function venster(kop, inhoud, { breed = false, bijSluiten } = {}) {
    const id = `venster-${Math.random().toString(36).slice(2, 8)}`;
    const dicht = maak('button', { type: 'button', class: 'vensterdicht' }, icoon('sluit'), maak('span', { class: 'verborgen' }, BEHEER ? 'Sluiten' : 'Close'));
    const vak = maak('dialog', { class: `venster ${breed ? 'breed-venster' : ''}`.trim(), 'aria-labelledby': id }, maak('div', { class: 'vensterkop' }, maak('h2', { id }, kop), dicht), maak('div', { class: 'vensterinhoud' }, inhoud));
    dicht.addEventListener('click', () => vak.close());
    vak.addEventListener('close', () => { vak.remove(); bijSluiten?.(); });
    document.body.append(vak);
    vak.showModal();
    return vak;
  }

  // Vraagt of iemand het zeker weet. Geeft true of false terug.
  function zeker(kop, uitleg, ja, nee = 'Cancel') {
    return new Promise((klaar) => {
      let antwoord = false;
      const vak = venster(kop, [maak('p', {}, uitleg), maak('div', { class: 'knoppen' },
        knop(ja, 'knop', () => { antwoord = true; vak.close(); }), knop(nee, 'knop lijn', () => vak.close()))], { bijSluiten: () => klaar(antwoord) });
    });
  }

  // Een klein formulier. bijKlaar krijgt de ingevulde velden. Gaat er iets mis, dan blijft het formulier staan.
  function formulier(velden, tekst, bijKlaar) {
    const melding = maak('p', { class: 'foutmelding', role: 'alert' });
    const verstuur = maak('button', { type: 'submit', class: 'knop' }, tekst);
    const vak = maak('form', { class: 'formulier', novalidate: true }, velden, melding, maak('div', { class: 'knoppen' }, verstuur));
    vak.addEventListener('submit', async (gebeurtenis) => {
      gebeurtenis.preventDefault();
      if (verstuur.getAttribute('aria-disabled') === 'true') return;
      verstuur.setAttribute('aria-disabled', 'true');
      melding.replaceChildren();
      try { await bijKlaar(Object.fromEntries(new FormData(vak)), vak); } catch (fout) {
        if (!(fout instanceof ServerFout)) console.error(fout);
        melding.replaceChildren(...t(fout instanceof ServerFout ? fout.message : 'Something went wrong. Please try again.', fout.nl));
      } finally { verstuur.removeAttribute('aria-disabled'); }
    });
    return vak;
  }

  const veld = (en, nl, invoer, uitleg) => maak('label', { class: 'veld' }, maak('span', {}, t(en, nl)), invoer, uitleg && maak('span', { class: 'velduitleg' }, uitleg));
  const kiezer = (keuzes, gekozen, kenmerken = {}) => {
    const vak = maak('select', { autocomplete: 'off', ...kenmerken }, keuzes.map(([waarde, tekst]) => maak('option', { value: waarde }, tekst)));
    vak.value = gekozen ?? '';
    return vak;
  };
  const vink = (en, nl, kenmerken = {}) => maak('label', { class: 'vinkrij' }, maak('input', { type: 'checkbox', autocomplete: 'off', ...kenmerken }), maak('span', {}, t(en, nl)));


  // ==================== KAARTJES MET EEN CODE ====================

  const codekaart = (l) => maak('li', {}, maak('b', {}, l.naam), maak('dl', {}, maak('div', {}, maak('dt', {}, 'Username'), maak('dd', {}, l.gebruikersnaam)), maak('div', {}, maak('dt', {}, 'Code'), maak('dd', { class: 'code' }, l.code))));
  const codelijst = (accounts, docent = false) => [
    maak('p', {}, docent ? t('Give this code to your colleague in person. You see it only now. It works once.', 'Geef deze code persoonlijk aan je collega. Je ziet hem alleen nu. Hij werkt één keer.') : t('Give each pupil their own code. You see the codes only now. A code works once.', 'Geef elke leerling de eigen code. Je ziet de codes alleen nu. Een code werkt één keer.')),
    maak('p', { class: 'zacht' }, `${docent ? 'The code works' : 'The codes work'} until ${wanneer(accounts[0].verloopt)}. ${docent ? 'Your colleague chooses' : 'Pupils choose'} “First time” on ${location.host}/inloggen.html and ${docent ? 'makes a password of at least 12 characters' : 'make their own password'}. You never see that password.`),
    maak('ul', { class: 'codekaarten' }, accounts.map(codekaart)),
    maak('div', { class: 'knoppen' }, knop([icoon('print'), docent ? 'Print' : 'Print to cut out'], 'knop', () => window.print())),
  ];


  // ==================== BESTANDEN BIJ EEN LES ====================
  // De server kijkt bij elke download opnieuw of je dit bestand mag hebben.

  const grootte = (b) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);
  const bestandenlijst = (bestanden) => maak('ul', { class: 'bestandenrij' }, bestanden.map((b) => maak('li', {}, maak('a', { class: 'link', href: `/api/bestand/${b.id}`, download: b.naam }, icoon('download'), b.naam),
    maak('span', { class: 'zacht' }, `${b.soort.toUpperCase()}, ${grootte(b.grootte)}${b.doelgroep ? ` · ${b.doelgroep === 'leerling' ? 'for pupils' : 'for teachers'}` : ''}`))));


  // ==================== INLOGGEN EN UITLOGGEN ====================

  const PAGINA = /^[a-z-]+\.html$/;
  // Na het inloggen kom je terug op deze pagina. Wat achter het # staat, gaat mee, maar komt niet bij de server.
  function naarInloggen() {
    const pagina = BEHEER ? 'admin.html' : location.pathname.split('/').pop() || 'index.html';
    location.replace(`/inloggen.html?terug=${pagina}${location.hash}`);
  }
  const terugAdres = () => { const pagina = new URLSearchParams(location.search).get('terug'); return PAGINA.test(pagina ?? '') && pagina !== 'inloggen.html' ? `/${pagina}${location.hash}` : null; };
  const thuis = (rol) => ({ docent: '/teacher.html', medewerker: '/admin.html', persoonlijk: '/gratis.html' }[rol] ?? '/student.html');

  // Alle tabbladen horen het als iemand uitlogt. Er blijft dan nergens werk in beeld.
  const omroep = 'BroadcastChannel' in window ? new BroadcastChannel('englishhub') : null;
  const SCHOOLPAGINA = document.body.dataset.school !== undefined;
  function wisScherm() {
    window.dispatchEvent(new Event('school-uit'));
    if (SCHOOLPAGINA || document.querySelector('[data-prive]')) document.body.replaceChildren();
    location.replace(BEHEER ? '/inloggen.html?terug=admin.html' : SCHOOLPAGINA ? '/inloggen.html' : location.href.split('#')[0]);
  }
  omroep?.addEventListener('message', ({ data }) => { if (data === 'uit') wisScherm(); });
  async function logUit() {
    if (window.dispatchEvent(new Event('school-wil-uit', { cancelable: true })) === false) return;   // de speler slaat eerst het laatste werk op
    await vraag('POST', '/api/uitloggen');
    omroep?.postMessage('uit');
    document.body.replaceChildren();
    location.replace('/inloggen.html');
  }

  // De terugknop laat soms een oude pagina uit het geheugen zien. Dan laden we hem opnieuw.
  window.addEventListener('pageshow', (gebeurtenis) => { if (gebeurtenis.persisted) { document.documentElement.hidden = true; location.reload(); } });
  // Is er ondertussen iemand anders ingelogd in deze browser? Dan mag het oude scherm niet blijven staan.
  let laatst = Date.now();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || Date.now() - laatst < 5000) return;
    laatst = Date.now();
    const { ik } = await wie;
    if (!ik) return;
    try { const nu = await vraag('GET', '/api/ik'); if (nu.ik ? nu.ik.id !== ik.id : !document.body.dataset.wacht) wisScherm(); } catch { /* geen verbinding: het werk blijft staan */ }
  });


  // ==================== MENU EN TAAL ====================

  const NIEUW = {
    docent: [['klassen.html', 'opdracht', 'My classes'], ['lesmaker.html', 'planner', 'My lessons'], ['bibliotheek.html', 'download', 'Library'], ['help.html', 'mail', 'Help']],
    leerling: [['mijn-lessen.html', 'opdracht', 'My lessons'], ['mijn-lessen.html#voortgang', 'voortgang', 'My progress'], ['mijn-lessen.html#feedback', 'mail', 'Feedback']],
  };

  function zetMenu({ ik, fout }) {
    if (BEHEER) return;   // het beheer heeft een eigen menu
    if (fout) return;   // de gewone website, zonder schoolserver: daar kun je niet inloggen
    // Op een telefoon heeft de Student Hub geen zijmenu. Daar staat inloggen en uitloggen in de balk bovenaan.
    if (document.getElementById('kop')) return zetInKop(ik);
    document.querySelector('.telkop.licht > span')?.replaceWith(ik ? knop('Sign out', '', logUit) : maak('a', { class: 'link', href: '/inloggen.html', lang: 'en' }, 'Sign in'));
    const zij = document.querySelector('.zij');
    if (!zij) return;
    const kant = zij.classList.contains('donker') ? 'docent' : 'leerling';
    const lijst = zij.querySelector('nav ul');
    if (ik?.rol === kant) {
      for (const oud of zij.querySelectorAll('.nogniet')) if (/#(lesplanner|opdrachten|voortgang)$/.test(oud.getAttribute('href'))) oud.parentElement.remove();
      lijst.append(...[...NIEUW[kant], ...(ik.beheerder ? [['beheer.html', 'school', 'School']] : [])].map(([adres, tekening, naam]) => maak('li', {}, maak('a', { href: adres, lang: 'en', 'data-school-menu': adres }, icoon(tekening), naam))));
      markeerMenu();
      window.addEventListener('hashchange', markeerMenu);
    }
    // Wie het platform mag beheren, ziet hier de weg naar het beheer
    if (ik?.beheer) zij.querySelector('.wissel').before(maak('a', { class: 'beheerlink', href: '/admin.html' }, icoon('school'), 'Beheer'));
    zij.querySelector('.wissel').before(ik
      ? maak('div', { class: 'account', 'data-prive': true }, maak('p', {}, maak('b', {}, ik.naam), ik.rol === 'persoonlijk' ? maak('a', { href: 'gratis-account.html' }, 'Gratis account') : maak('span', { lang: 'en' }, { docent: 'Teacher', leerling: 'Pupil' }[ik.rol] ?? 'English Hub')), knop([icoon('sluit'), maak('span', { lang: 'en' }, 'Sign out')], '', logUit))
      : maak('a', { class: 'account inlog', href: '/inloggen.html', lang: 'en' }, icoon('pijl'), 'Sign in'));
  }

  // De meeste pagina's hebben de balk van js/kop.js. Daar komt alles voor klassen en accounts in één extra deel van het menu.
  function zetInKop(ik) {
    if (!ik) { Kop.lijst.append(maak('li', { class: 'kopdeel' }, maak('a', { class: 'kopknop', href: '/inloggen.html', lang: 'en' }, 'Sign in'))); return; }
    const link = ([adres, teken, naam]) => ({ adres, teken, naam });
    if (ik.rol === 'leerling') { Kop.lijst.replaceChildren(); document.querySelector('.kopzoek')?.remove(); document.querySelector('.kopmijn')?.remove(); }   // een leerling ziet het eigen werk, niet het menu van de docent
    const links = {
      docent: [['teacher.html', 'dashboard', 'Dashboard'], ...NIEUW.docent, ...(ik.beheerder ? [['beheer.html', 'school', 'School']] : [])],
      leerling: [['student.html', 'grammatica', 'Practise'], ...NIEUW.leerling],
      persoonlijk: [['gratis-account.html', 'docent', 'Gratis account']],
    }[ik.rol] ?? [];
    const deel = Kop.maakDeel({ taal: 'en', naam: { docent: 'My classes', leerling: 'My work' }[ik.rol] ?? 'Account', id: 'school', kolommen: [{ links: [...links, ...(ik.beheer ? [['/admin.html', 'school', 'Beheer']] : [])].map(link) }] });
    deel.querySelector('.kopkolom').append(maak('div', { class: 'kopaccount', 'data-prive': true }, maak('b', {}, ik.naam), knop('Sign out', 'knop lijn', logUit)));
  }

  // Laat in het menu zien waar je bent
  function markeerMenu() {
    const hier = location.pathname.split('/').pop();
    const [, deel = ''] = location.hash.match(/^#(voortgang|feedback)/) ?? [];
    for (const link of document.querySelectorAll('[data-school-menu]')) {
      const [pagina, plek = ''] = link.dataset.schoolMenu.split('#');
      if (pagina === hier && plek === deel) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    }
  }

  // De knop "Nederlandse uitleg". De keuze staat bij je account, dus hij geldt ook op een ander apparaat.
  function taalknop(ik) {
    const vakje = maak('input', { type: 'checkbox', autocomplete: 'off', checked: ik?.nl ?? true });
    vakje.addEventListener('change', async () => {
      document.body.classList.toggle('zonder-nl', !vakje.checked);
      if (ik) { ik.nl = vakje.checked; try { await vraag('POST', '/api/taal', { nl: vakje.checked }); } catch (fout) { toonFout(fout); } }
    });
    return maak('label', { class: 'vinkrij taalknop', lang: 'nl' }, vakje, 'Nederlandse uitleg');
  }

  // Start een pagina van de schoolserver. Zonder de goede rol kom je er niet in.
  async function start(rol, bouw) {
    const inhoud = document.getElementById('inhoud');
    const { ik, fout, ...rest } = await wie;
    if (fout) {
      inhoud.replaceChildren(maak('div', { class: 'kaart foutvak' }, maak('h1', {}, t('This part needs the school server', 'Dit onderdeel heeft de schoolserver nodig')),
        maak('p', {}, t('Classes and saved work are not part of the public website.', 'Klassen en opgeslagen werk horen niet bij de openbare website.')), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: 'index.html' }, 'English Hub'))));
      return;
    }
    if (rol && !ik) return naarInloggen();
    if (rol && ik.rol !== rol) return location.replace(thuis(ik.rol));   // ook iemand met een gratis account komt hier dus niet in
    if (ik) { zone = ik.tijdzone; document.body.classList.toggle('zonder-nl', !ik.nl); }
    try { await bouw({ ik, inhoud, ...rest }); } catch (mis) {
      if (mis.status === 401) return naarInloggen();
      if (!(mis instanceof ServerFout)) console.error(mis);
      inhoud.replaceChildren(foutkaart(mis));
    }
  }
  const foutkaart = (fout, terug = null) => maak('div', { class: 'kaart foutvak' }, maak('h1', {}, fout.status === 404 ? 'Not found' : 'This page cannot be loaded'),
    maak('p', {}, t(fout instanceof ServerFout ? fout.message : 'Something went wrong. Please try again.', fout.nl ?? 'Er ging iets mis. Probeer het nog een keer.')),
    maak('div', { class: 'knoppen' }, knop('Try again', 'knop', () => location.reload()), terug && maak('a', { class: 'knop lijn', href: terug }, 'Back')));


  // ==================== DE BESTAANDE PAGINA'S ====================
  // Hier komen de extra knoppen op de pagina's die er al waren: "Assign" voor de docent, en verdergaan voor de leerling.

  const hier = location.pathname.split('/').pop() || 'index.html';
  const klaarzetten = (doel, stijl = 'knop') => maak('a', { class: stijl, href: `lesmaker.html#toevoegen/${doel}`, lang: 'en', 'data-assign': doel }, icoon('opdracht'), 'Assign');

  // Zet een knop bij de andere knoppen, en houdt het adres goed als de docent iets anders kiest
  function knopBij(ankerId, leesDoel) {
    const anker = document.getElementById(ankerId);
    if (!anker) return;
    let link;
    const ververs = () => {
      const doel = leesDoel(anker.getAttribute('href') ?? '');
      if (!doel) return link?.remove();
      if (link?.isConnected && link.dataset.assign === doel) return;
      const nieuw = klaarzetten(doel, 'knop lijn');
      if (link?.isConnected) link.replaceWith(nieuw); else anker.parentElement.append(nieuw);
      link = nieuw;
    };
    ververs();
    new MutationObserver(ververs).observe(anker, { attributes: true, attributeFilter: ['href'] });
  }
  const uitLink = (naam, voor) => (adres) => { const waarde = new URLSearchParams(adres.split('?')[1]).get(naam); return waarde ? `${voor}/${waarde}` : null; };
  const leesDoel = (adres) => { const p = new URLSearchParams(adres.split('?')[1]); return p.has('tekst') ? `text/${p.get('tekst')}` : p.has('thema') ? `reading/${p.get('thema')}/${p.get('niveau')}` : null; };

  // Wat staat er op deze lespagina? Dan kan de docent het klaarzetten, en de leerling het met opslaan maken.
  function dezeLes() {
    if (hier === 'les.html' && zoek.get('les')) return `grammar/${zoek.get('les')}`;
    if (hier === 'leesles.html') return leesDoel(location.search);
    if (hier === 'schrijfles.html' && zoek.get('les')) return `writing-practice/${zoek.get('les')}`;
    if (hier === 'schrijfopdracht.html' && zoek.get('opdracht')) return `writing/${zoek.get('opdracht')}`;
    return null;
  }
  const VOET = /geen account nodig/;

  async function bestaandePagina({ ik, fout }) {
    if (fout) return;
    if (ik) zone = ik.tijdzone;
    // Op de schoolserver klopt "Je hebt geen account nodig" niet meer
    for (const p of document.querySelectorAll('footer p')) if (VOET.test(p.textContent)) p.textContent = ik ? 'Je bent ingelogd. Op deze oefenpagina wordt niets opgeslagen.' : 'Je kunt hier oefenen zonder account. Log in om je werk op te slaan.';
    for (const p of document.querySelectorAll('.held .klein')) if (/zonder account/.test(p.textContent)) p.append(maak('br'), maak('a', { class: 'inlogregel', href: ik ? thuis(ik.rol) : '/inloggen.html', lang: 'en' }, ik ? (ik.rol === 'persoonlijk' ? 'Go to the free lessons' : 'Go to your hub') : 'Sign in to your class'));

    const doel = dezeLes();
    if (['docent', 'leerling'].includes(ik?.rol) && doel) document.querySelector('.lesbalk')?.after(maak('div', { class: 'schoolbalk' }, maak('div', {},
      ik.rol === 'docent'
        ? [maak('p', {}, t('Use this in a lesson for your class.', 'Gebruik dit in een les voor je klas.')), klaarzetten(doel)]
        : [maak('p', {}, t('This page does not save your answers.', 'Deze pagina bewaart je antwoorden niet.')), maak('a', { class: 'knop', href: `speler.html#kies/${doel}`, lang: 'en' }, 'Practise and save')])));

    if (ik?.rol === 'docent') {
      if (hier === 'teacher.html') { knopBij('les-open', uitLink('les', 'grammar')); await klassenOpDashboard(); }
      if (hier === 'lezen-docent.html') knopBij('les-open', leesDoel);
      if (hier === 'generator-tekst.html') knopBij('tekst-open', leesDoel);
      if (hier === 'schrijven-docent.html') wachtOpKnoppen();
      if (hier === 'generator.html') werkbladKlaarzetten();
    }
    if (ik?.rol === 'leerling' && hier === 'student.html') await verderOpDashboard();
  }

  // Bij een werkblad uit de generator. Een puzzel of een spel is alleen voor op papier, dus daar komt geen knop.
  function werkbladKlaarzetten() {
    const code = document.getElementById('blad-code'), knoppen = document.getElementById('print-werkblad')?.parentElement;
    if (!code || !knoppen) return;
    const zet = () => {
      knoppen.querySelector('[data-assign]')?.remove();
      const adres = new URLSearchParams(location.search);
      if (code.textContent && ['mix', 'kies', 'vul-in', 'zinnen-bouwen', 'zoek-de-fout'].includes(adres.get('soort'))) knoppen.append(klaarzetten(`worksheet/${adres.get('les')}/${adres.get('soort')}/${adres.get('code')}`, 'knop lijn'));
    };
    new MutationObserver(() => setTimeout(zet)).observe(code, { childList: true, characterData: true, subtree: true });
    zet();
  }

  // De pagina Schrijven maakt zijn knoppen zelf. We zetten er "Assign" bij zodra ze er zijn.
  function wachtOpKnoppen() {
    const zet = () => {
      for (const link of document.querySelectorAll('main a.knop[href*="schrijfles.html?les="], main a.knop[href*="schrijfopdracht.html?opdracht="]')) {
        const adres = new URLSearchParams(link.getAttribute('href').split('?')[1]);
        const doel = adres.has('les') ? `writing-practice/${adres.get('les').split('#')[0]}` : `writing/${adres.get('opdracht')}`;
        const oud = link.parentElement.querySelector('[data-assign]');
        if (oud?.dataset.assign === doel) continue;
        oud?.remove();
        link.after(klaarzetten(doel, 'knop lijn'));
      }
    };
    zet();
    new MutationObserver(zet).observe(document.querySelector('main'), { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
  }

  // Teacher Hub: de kaart "Deze week" wordt een kaart met je klassen
  async function klassenOpDashboard() {
    const { klassen, nakijken } = await vraag('GET', '/api/klassen');
    const open = klassen.filter((k) => !k.gearchiveerd);
    document.getElementById('lesplanner')?.replaceWith(maak('section', { class: 'kaart', id: 'lesplanner', 'data-prive': true },
      maak('div', { class: 'kaartkop' }, maak('h2', { lang: 'en' }, 'My classes'), nakijken.length > 0 && maak('a', { class: 'niveau', href: 'klassen.html#na-te-kijken', lang: 'en' }, `${nakijken.length} to review`)),
      open.length ? maak('ul', { class: 'klaslijst' }, open.slice(0, 6).map((k) => maak('li', {}, maak('a', { href: `klassen.html#klas/${k.id}` }, maak('b', {}, k.naam), maak('span', { lang: 'en' }, tel(k.leerlingen, 'pupil'), k.wachten > 0 && ` · ${k.wachten} waiting`), icoon('pijl')))))
        : maak('p', {}, 'Je hebt nog geen klas. Maak er een en nodig je leerlingen uit.'),
      maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: open.length ? 'klassen.html' : 'klassen.html#nieuw', lang: 'en' }, open.length ? 'Open My classes' : 'Create class'), maak('a', { class: 'knop lijn', href: 'lesmaker.html#nieuw', lang: 'en' }, 'Create lesson'))));
  }

  // Student Hub: bovenaan staat waar je was gebleven, en wat er vandaag klaarstaat
  async function verderOpDashboard() {
    const { verder, lessen } = await vraag('GET', '/api/mijn');
    const kop = document.querySelector('.werkkop');
    const open = lessen.filter((les) => ['new', 'progress', 'revision'].includes(les.stand) && !les.tijden.gesloten).slice(0, 4);
    kop.after(maak('section', { class: 'mijnstart', 'data-prive': true, lang: 'en' },
      verder && verderkaart(verder),
      maak('div', { class: 'kaart' }, maak('div', { class: 'kaartkop' }, maak('h2', {}, t('My lessons', 'Mijn lessen')), maak('nav', { class: 'schakel', 'aria-label': 'My work' },
        [['mijn-lessen.html', 'All lessons'], ['mijn-lessen.html#voortgang', 'My progress'], ['mijn-lessen.html#feedback', 'Feedback']].map(([adres, naam]) => maak('a', { href: adres }, naam)))),
      open.length ? maak('ul', { class: 'takenlijst' }, open.map(lesrij)) : maak('p', { class: 'zacht' }, t(lessen.length ? 'Well done. There is nothing to do right now.' : 'There are no lessons for you yet.', lessen.length ? 'Goed gedaan. Je hoeft nu niets te doen.' : 'Er staan nog geen lessen voor je klaar.')))));
    // Op een telefoon staat "Continue" boven de knoppen met de niveaus
    if (matchMedia('(max-width: 41.99rem)').matches && kop.querySelector('.schakel')) kop.nextElementSibling.after(maak('div', { class: 'werkkop' }, kop.querySelector('.schakel')));
    for (const id of ['opdrachten', 'voortgang']) document.getElementById(id)?.remove();
    for (const lijst of document.querySelectorAll('.tegels')) if (!lijst.children.length) lijst.remove();
  }


  // ==================== WERK VAN DE LEERLING IN WOORDEN ====================
  // Deze woorden staan op de Student Hub, op My lessons en in de speler. Daarom staan ze hier bij elkaar.

  const ACTIE = {
    start: ['Start', 'Begin'], continue: ['Continue', 'Ga verder'], submit: ['Check and hand in', 'Controleer en lever in'],
    improve: ['Improve your work', 'Verbeter je werk'], view: ['View your work', 'Bekijk je werk'], feedback: ['See your feedback', 'Bekijk je feedback'], closed: ['Closed', 'Gesloten'],
  };
  // Waar was de leerling gebleven? "Question 7 of 10" of "72 words saved"
  function plaats(deel) {
    if (deel.soort === 'schrijven') return deel.gedaan ? `${tel(deel.gedaan, 'word')} saved` : 'Plan and read';
    return Number(deel.stap) > deel.aantal ? `${deel.gedaan} of ${deel.aantal} answered` : `Question ${deel.stap || 1} of ${deel.aantal}`;
  }
  // Hoeveel is er gedaan? Dit is iets anders dan een score.
  const hoeveel = (deel) => (deel.soort === 'schrijven' ? tel(deel.gedaan ?? 0, 'word') : `${deel.gedaan ?? 0} of ${deel.aantal} answered`);
  function standTekst(deel) {
    if (deel.stand === 'start') return deel.poging > 1 ? 'New attempt' : 'Not started';
    if (deel.stand === 'bezig') return `In progress · ${hoeveel(deel)}`;
    if (deel.stand === 'verbeteren') return 'Returned to you: improve your work';
    if (deel.stand === 'wacht') return deel.soort === 'schrijven' ? 'Submitted · Awaiting feedback' : 'Submitted · Result comes later';
    return deel.soort === 'schrijven' ? 'Completed · Feedback ready' : 'Completed';
  }
  const naarDeel = (deel) => (deel.pogingId ? `speler.html#werk/${deel.pogingId}` : `speler.html#start/${deel.id}`);

  // De grote kaart "Continue where you left off"
  const verderkaart = ({ les, deel }) => maak('div', { class: 'verderkaart donker' }, maak('div', {},
    maak('p', {}, t('Continue where you left off', 'Ga verder waar je was gebleven')),
    maak('h2', {}, `${deel.titel} · ${plaats(deel)}`),
    maak('p', {}, `${les}${deel.opgeslagen ? ` · saved ${wanneer(deel.opgeslagen)}` : ''}`)),
  maak('a', { class: 'knop', href: naarDeel(deel) }, ACTIE[deel.actie][0], icoon('pijl')));

  const STAND = { new: ['Not started', 'Nog niet begonnen'], progress: ['In progress', 'Bezig'], submitted: ['Submitted', 'Ingeleverd'], revision: ['Needs revision', 'Verbeteren'], completed: ['Completed', 'Klaar'] };
  const STANDICOON = { new: 'opdracht', progress: 'schrijven', submitted: 'mail', revision: 'wissel', completed: 'vink' };
  const label = (stand) => maak('span', { class: `stand-label ${stand}`, lang: 'en' }, icoon(STANDICOON[stand]), STAND[stand][0]);
  function termijn(tijden, telaat) {
    if (tijden.gesloten) return ['Closed', 'Gesloten'];
    if (telaat) return [`Late · was due ${wanneer(tijden.streef)}`, 'Te laat. Je kunt je werk nog wel inleveren.'];
    if (tijden.streef) return [`Due ${wanneer(tijden.streef)}`, null];
    if (tijden.sluit) return [`Closes ${wanneer(tijden.sluit)}`, null];
    return null;
  }

  // Eén les in een lijst, met de volgende stap als knop
  function lesrij(les) {
    const volgende = les.delen.find((d) => d.id === les.volgende);
    const tijd = termijn(les.tijden, les.telaat);
    return maak('li', {}, maak('div', { class: 'taak' },
      maak('p', { class: 'taakkop' }, label(les.stand), ` ${les.klas}`),
      maak('h3', {}, maak('a', { href: `mijn-lessen.html#les/${les.id}` }, les.titel)),
      maak('p', { class: 'zacht' }, `${les.verplicht.klaar} of ${tel(les.verplicht.totaal || les.extra.totaal, 'part')} handed in`, tijd && ` · ${tijd[0]}`)),
    volgende && volgende.actie !== 'closed' && maak('a', { class: 'knop', href: naarDeel(volgende) }, ACTIE[volgende.actie][0], maak('span', { class: 'verborgen' }, `: ${volgende.titel}`)));
  }

  wie.then((alles) => { zetMenu(alles); if (!SCHOOLPAGINA) return bestaandePagina(alles); }).catch((fout) => console.error(fout));

  return { VOORBEELD, hier, maak, icoon, t, knop, vraag, ServerFout, nieuwNummer, wie, datum, uur, wanneer, tel, briefje, toonFout, venster, zeker, formulier, veld, kiezer, vink, naarInloggen, terugAdres, thuis, logUit, taalknop, start, foutkaart, markeerMenu,
    ACTIE, STAND, plaats, hoeveel, standTekst, naarDeel, verderkaart, label, termijn, lesrij, omroep, codelijst, bestandenlijst };
})();
