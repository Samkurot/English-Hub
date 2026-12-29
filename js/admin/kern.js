'use strict';

// English Hub, beheer: de basis van het Admin Dashboard (admin.html).
//
// Zo werken de bestanden samen:
//   js/school.js            praat met de server
//   dit bestand             controleert of je naar binnen mag, en maakt het menu, de bovenbalk, de lijsten en de vensters
//   js/admin/overzicht.js   de startpagina met de actielijst
//   js/admin/scholen.js     scholen en het schooldossier
//   js/admin/gebruikers.js  gebruikers, toegang controleren, klassen, klassenlijst importeren, nieuw schooljaar
//   js/admin/verkoop.js     aanvragen, offertes, pilots en contracten
//   js/admin/prijzen.js     prijzen en pakketten
//   js/admin/geld.js        facturen, betalingen en het financiële overzicht
//   js/admin/lessen.js      de bibliotheek, versies en bestanden
//   js/admin/aanbod.js      toegang en aanbod: wat is gratis, en wat hoort bij een pakket
//   js/admin/generators.js  generators, schrijfcasussen, AI-limieten en verbruik
//   js/admin/gebruik.js     cijfers over het gebruik
//   js/admin/support.js     vragen, mededelingen, website en instellingen
//   js/admin/nieuws.js      Ten Past News: de wekelijkse nieuwsles
//   js/admin/beveiliging.js medewerkers, bewaking, privacy en logboek
//
// Elke pagina heeft een eigen adres achter het #, met de filters erbij. Met de terugknop komen die filters dus terug.
// Wat je mag zien en doen, bepaalt de server bij elk verzoek opnieuw. De knoppen hier volgen dat alleen.

const Beheer = (() => {
  const { maak, icoon, knop, vraag, ServerFout, nieuwNummer, venster, briefje, toonFout } = School;
  const pak = (id) => document.getElementById(id);
  const inhoud = pak('inhoud');
  let info = null;   // wie ben ik, wat mag ik, en welke scholen horen daarbij


  // ==================== GELD, DATUMS EN WOORDEN ====================

  const GELD = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
  const geld = (centen) => (centen === null || centen === undefined ? 'Onbekend' : GELD.format(centen / 100));
  const getal = (n) => new Intl.NumberFormat('nl-NL').format(n);
  const bedragVeld = (centen) => (centen === null || centen === undefined ? '' : (centen / 100).toFixed(2).replace('.', ','));
  const alsTijd = (w) => (typeof w === 'string' ? new Date(`${w}T12:00:00Z`) : new Date(w));
  const maakDatum = (keuzes) => (w, anders = '') => (w ? new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', ...keuzes }).format(alsTijd(w)) : anders);
  const dag = maakDatum({ day: 'numeric', month: 'short', year: 'numeric' });
  const moment = maakDatum({ day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const tel = (n, een, meer) => `${getal(n)} ${n === 1 ? een : meer}`;
  const plusDagen = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const hoofdletter = (w) => w.charAt(0).toUpperCase() + w.slice(1);


  // ==================== PRATEN MET DE SERVER ====================

  const metVraag = (pad, filter = {}) => { const p = new URLSearchParams(Object.entries(filter).filter(([, w]) => w !== undefined && w !== null && w !== '')).toString(); return `/api/beheer/${pad}${p ? `?${p}` : ''}`; };
  // De tweede stap geldt 12 uur. Is die tijd om? Dan vraagt het beheer eerst weer om de code.
  const bewaakt = async (werk) => { try { return await werk(); } catch (fout) { if (fout.code === 'tweede-stap') poort(); throw fout; } };
  const haal = (pad, filter) => bewaakt(() => vraag('GET', metVraag(pad, filter)));
  const stuur = (methode, pad, gegevens = {}, nummer = nieuwNummer()) => bewaakt(() => vraag(methode, metVraag(pad), methode === 'POST' ? { ...gegevens, verzoekId: nummer } : gegevens));
  const mag = (...rechten) => rechten.some((recht) => info?.mag[recht]);


  // ==================== ADRESSEN EN PAGINA'S ====================

  const PAGINAS = {};
  // recht    minstens één van deze rechten is nodig
  // menu     deze regel in het menu wordt gemarkeerd
  // jaar     deze pagina kijkt naar het gekozen schooljaar
  // school   false: deze pagina gaat nooit over één school
  const pagina = (naam, keuzes, bouw) => { PAGINAS[naam] = { menu: naam, ...keuzes, bouw }; };
  const OMGEVING = ['school', 'vestiging', 'schooljaar'];

  function leesAdres() {
    const [pad, rest = ''] = location.hash.replace(/^#/, '').split('?');
    const [naam, id, tab] = pad.split('/').map((s) => { try { return decodeURIComponent(s); } catch { return ''; } });
    return { naam: naam || 'overzicht', id, tab, filter: Object.fromEntries(new URLSearchParams(rest)) };
  }
  const maakAdres = (naam, id, filter) => { const p = new URLSearchParams(Object.entries(filter).filter(([, w]) => w !== undefined && w !== null && w !== '')).toString(); return `#${[naam, ...[id ?? []].flat()].map(encodeURIComponent).join('/')}${p ? `?${p}` : ''}`; };
  // De gekozen school en het schooljaar gaan mee naar de volgende pagina, tenzij de link iets anders zegt
  const omgeving = () => { const { filter } = leesAdres(); return Object.fromEntries(OMGEVING.filter((k) => filter[k]).map((k) => [k, filter[k]])); };
  const adres = (naam, id, filter = {}) => maakAdres(naam, id, { ...omgeving(), ...filter });
  const adresVan = (naar) => adres(naar.pagina, naar.id, { schooljaar: '', vestiging: '', ...naar.filter });
  const ga = (naam, id, filter) => { const nieuw = adres(naam, id, filter); if (nieuw === location.hash) ververs(); else location.hash = nieuw; };
  const link = (tekst, naam, id, filter, kenmerken = {}) => maak('a', { href: adres(naam, id, filter), ...kenmerken }, tekst);

  // Vraagt eerst of je weg wilt als er nog iets niet is opgeslagen
  let bewaker = null, vorigAdres = location.hash;
  const bewaak = (isVuil) => { bewaker = isVuil; };
  addEventListener('beforeunload', (gebeurtenis) => { if (bewaker?.()) gebeurtenis.preventDefault(); });
  addEventListener('hashchange', async () => {
    if (location.hash === '#inhoud') return history.replaceState(null, '', vorigAdres || '#overzicht');   // de link "Ga naar de inhoud"
    if (!info) return;
    if (bewaker?.()) {
      const doel = location.hash;
      history.replaceState(null, '', vorigAdres);
      if (!await School.zeker('Niet opgeslagen', 'Je hebt iets veranderd dat nog niet is opgeslagen. Wil je de pagina toch verlaten?', 'Weggaan zonder opslaan', 'Hier blijven')) return;
      bewaker = null;
      history.replaceState(null, '', doel);
    }
    toon(true);
  });

  let beurt = 0;
  async function toon(nieuw = false) {
    const hier = leesAdres(), p = Object.hasOwn(PAGINAS, hier.naam) ? PAGINAS[hier.naam] : null, mijn = ++beurt;
    vorigAdres = location.hash;
    bewaker = null;
    document.body.classList.remove('menu-open', 'zoek-open');
    for (const open of document.querySelectorAll('dialog[open]')) if (nieuw) open.close();
    zetKoppen(hier, p);
    if (!p || (p.recht && !mag(...p.recht))) return inhoud.replaceChildren(nietGevonden());
    document.title = `${p.titel} - Beheer - English Hub`;
    const wacht = setTimeout(() => { if (mijn === beurt) inhoud.replaceChildren(maak('p', { class: 'laden', role: 'status' }, 'Laden…')); }, nieuw ? 250 : 2000);
    const ctx = { ...hier, ververs, zet: (filter) => zetFilter(hier.naam, hier.id, hier.tab, filter), nogHier: () => mijn === beurt };
    try {
      const deel = await p.bouw(ctx);
      if (mijn !== beurt) return;
      inhoud.replaceChildren(...[deel].flat(Infinity).filter(Boolean));
      const kop = inhoud.querySelector('h1');
      if (kop) document.title = `${kop.textContent} - Beheer - English Hub`;
      if (nieuw) { scrollTo(0, 0); if (kop) { kop.tabIndex = -1; kop.focus({ preventScroll: true }); } }
    } catch (fout) {
      if (mijn !== beurt) return;
      if (fout.status === 401) return School.naarInloggen();
      if (fout.code === 'tweede-stap') return;
      if (!(fout instanceof ServerFout)) console.error(fout);
      inhoud.replaceChildren(fout.status === 404 ? nietGevonden() : foutvak(fout, () => ververs()));
    } finally { clearTimeout(wacht); }
  }
  // Dezelfde pagina opnieuw ophalen. Je blijft op dezelfde plek staan.
  const ververs = async () => { const hoogte = scrollY; await toon(false); scrollTo(0, hoogte); };
  // Een filter veranderen zonder nieuwe pagina. Het adres verandert mee, dus de terugknop weet het nog.
  function zetFilter(naam, id, tab, filter) { history.replaceState(null, '', maakAdres(naam, [id, tab].filter(Boolean), filter)); vorigAdres = location.hash; }

  const nietGevonden = () => maak('div', { class: 'kaart foutvak' }, maak('h1', {}, 'Niet gevonden'), maak('p', {}, 'Deze pagina bestaat niet, of je hebt er geen toegang toe.'), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: '#overzicht' }, 'Naar het overzicht')));
  const zinVan = (fout) => (fout instanceof ServerFout ? fout.nl ?? fout.message : 'Er ging iets mis. Probeer het nog een keer.');
  const foutvak = (fout, opnieuw) => maak('div', { class: 'kaart foutvak', role: 'alert' }, maak('h2', {}, fout.code === 'offline' ? 'Geen verbinding' : 'Dit laden is niet gelukt'), maak('p', {}, zinVan(fout)), maak('div', { class: 'knoppen' }, knop('Probeer opnieuw', 'knop', opnieuw)));


  // ==================== HET MENU ====================

  const MENU = [
    ['Overzicht en actielijst', 'dashboard', [['overzicht', 'Overzicht']]],
    ['Docentenbibliotheek', 'werkblad', [['winkel', 'Overzicht'], ['lespakketten', 'Lessen en pakketten'], ['collectie', 'Collectie controleren'], ['gratis-werkbladen', 'Gratis werkbladen'], ['gratis-lessen', 'Gratis en prijzen'], ['oefenbladen', 'Grammaticagenerator'], ['losse-bestellingen', 'Losse bestellingen'], ['abonnementen', 'Abonnementen'], ['winkelcijfers', 'Cijfers'], ['winkelservice', 'Homepage en service'], ['openbare-weergave', 'Openbare weergave'], ['bestaand-materiaal', 'Bestaand materiaal'], ['testomgeving', 'Testen zonder geld']]],
    ['Scholen, gebruikers en klassen', 'school', [['scholen', 'Scholen'], ['gebruikers', 'Gebruikers'], ['toegang', 'Controleer toegang'], ['klassen', 'Klassen'], ['importeren', 'Klassenlijst importeren'], ['schooljaarwissel', 'Nieuw schooljaar']]],
    ['Lesmateriaal, bestanden en generators', 'lezen', [['bibliotheek', 'Bibliotheek'], ['bestanden', 'Bestanden'], ['generators', 'Generators'], ['casussen', 'Schrijfcasussen'], ['inhoud', 'Gratis materiaal controleren']]],
    ['Toegang & aanbod', 'link', [['aanbod', 'Alle onderdelen'], ['startindeling', 'Voorgestelde indeling'], ['gratis-accounts', 'Gratis accounts']]],
    ['Aanvragen, pilots, licenties en financiën', 'planner', [['aanvragen', 'Aanvragen'], ['offertes', 'Offertes'], ['contracten', 'Contracten en pilots'], ['prijzen', 'Prijzen en pakketten'], ['financieel', 'Financieel overzicht'], ['facturen', 'Facturen'], ['betalingen', 'Betalingen']]],
    ['Gebruik, rapportages en AI', 'voortgang', [['gebruik', 'Gebruik en resultaten'], ['gebruik-scholen', 'Gebruik per school'], ['limieten', 'AI-limieten'], ['verbruik', 'Verbruik en kosten']]],
    ['Support en communicatie', 'mail', [['meldingen', 'Vragen en problemen'], ['mededelingen', 'Mededelingen']]],
    ['Website en instellingen', 'scherm', [['website', 'Website'], ['nieuws', 'Ten Past News'], ['instellingen', 'Instellingen'], ['koppelingen', 'Koppelingen']]],
    ['Beveiliging, privacy en logboek', 'vink', [['medewerkers', 'Medewerkers en rechten'], ['bewaking', 'Bewaking en taken'], ['privacy', 'Privacyverzoeken'], ['afspraken', 'Afspraken met scholen'], ['logboek', 'Logboek']]],
  ];

  function maakMenu() {
    const groepen = MENU.map(([naam, tekening, regels]) => {
      const goed = regels.filter(([p]) => PAGINAS[p] && (!PAGINAS[p].proef || info.proef) && (!PAGINAS[p].recht || mag(...PAGINAS[p].recht)));
      if (!goed.length) return null;
      const regel = ([p, tekst]) => maak('li', {}, maak('a', { href: '#', 'data-pagina': p }, tekst));
      if (goed.length === 1 && naam.startsWith('Overzicht')) return maak('li', {}, maak('a', { href: '#', 'data-pagina': 'overzicht', class: 'los' }, icoon(tekening), naam));
      return maak('li', {}, maak('details', {}, maak('summary', {}, icoon(tekening), maak('span', {}, naam)), maak('ul', {}, goed.map(regel))));
    });
    const sluit = maak('button', { type: 'button', class: 'sluit', id: 'menu-dicht' }, icoon('sluit'), maak('span', { class: 'verborgen' }, 'Sluit het menu'));
    const inklap = maak('button', { type: 'button', class: 'inklap', 'aria-controls': 'menu' }, icoon('menu'), 'Menu inklappen');
    sluit.addEventListener('click', () => zetMenu(false));
    inklap.addEventListener('click', () => { zetSmal(true); pak('menu-open').focus(); });
    pak('gordijn').addEventListener('click', () => zetMenu(false));
    pak('menu').hidden = false;
    pak('menu').replaceChildren(
      maak('a', { class: 'merk', href: '#overzicht' }, maak('img', { src: 'icoon.svg', alt: '', width: 36, height: 36 }), 'English Hub'), maak('p', { class: 'omg' }, 'Beheer'), sluit,
      maak('nav', { 'aria-label': 'Menu van het beheer' }, maak('ul', {}, groepen)), inklap,
      info.ik.docent ? maak('a', { class: 'wissel', href: 'teacher.html' }, icoon('wissel'), maak('span', {}, 'Naar mijn Teacher Hub')) : '');
  }
  const BREED = matchMedia('(min-width: 62rem)');
  function zetMenu(open) {
    document.body.classList.toggle('menu-open', open);
    pak('menu-open').setAttribute('aria-expanded', open);
    if (open) pak('menu-dicht').focus(); else pak('menu-open').focus();
  }
  function zetSmal(smal) {
    document.body.classList.toggle('smal', smal);
    pak('menu-open').setAttribute('aria-expanded', !smal);
    try { localStorage.setItem('beheer-smal', smal ? 'ja' : 'nee'); } catch { /* dan onthouden we het niet */ }
  }
  addEventListener('keydown', (gebeurtenis) => {
    if (gebeurtenis.key === 'Escape' && document.body.classList.contains('menu-open')) zetMenu(false);
    if (gebeurtenis.key === '/' && !gebeurtenis.ctrlKey && !gebeurtenis.metaKey && !document.querySelector('dialog[open]') && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && pak('zoekveld')) { gebeurtenis.preventDefault(); document.body.classList.add('zoek-open'); pak('zoekveld').focus(); }
  });


  // ==================== DE BOVENBALK ====================

  function maakBovenbalk() {
    const balk = pak('bovenbalk');
    const menuknop = maak('button', { type: 'button', class: 'balkknop', id: 'menu-open', 'aria-expanded': 'false', 'aria-controls': 'menu' }, icoon('menu'), 'Menu');
    menuknop.addEventListener('click', () => { if (BREED.matches) { zetSmal(false); pak('menu').querySelector('a').focus(); } else zetMenu(true); });
    const zoekknop = maak('button', { type: 'button', class: 'balkknop zoekknop', 'aria-expanded': 'false', 'aria-controls': 'zoekvak' }, icoon('zoek'), 'Zoek en kies');
    zoekknop.addEventListener('click', () => { const open = document.body.classList.toggle('zoek-open'); zoekknop.setAttribute('aria-expanded', open); if (open) pak('zoekveld').focus(); });

    const zoekveld = maak('input', { type: 'search', id: 'zoekveld', name: 'zoek', autocomplete: 'off', placeholder: 'Zoek in het beheer', maxlength: 80 });
    const zoekvorm = maak('form', { role: 'search', class: 'zoekvorm' }, maak('label', { class: 'verborgen', for: 'zoekveld' }, 'Zoeken in het beheer'), zoekveld, maak('button', { type: 'submit' }, icoon('zoek'), maak('span', { class: 'verborgen' }, 'Zoek')));
    zoekvorm.addEventListener('submit', (gebeurtenis) => { gebeurtenis.preventDefault(); if (zoekveld.value.trim()) ga('zoeken', null, { school: '', vestiging: '', zoek: zoekveld.value.trim() }); });

    const schoolkeuze = maak('select', { id: 'schoolkeuze', autocomplete: 'off' }, maak('option', { value: '' }, 'Alle scholen'),
      info.scholen.flatMap((s) => [maak('option', { value: s.id }, s.naam), ...(s.vestigingen.length > 1 ? s.vestigingen.map((v) => maak('option', { value: `${s.id}/${v.id}` }, `${s.naam} · ${v.naam}`)) : [])]));
    schoolkeuze.addEventListener('change', () => { const [school, vestiging = ''] = schoolkeuze.value.split('/'); kiesOmgeving({ school, vestiging }); });
    const jaarkeuze = maak('select', { id: 'jaarkeuze', autocomplete: 'off' }, maak('option', { value: '' }, 'Alle schooljaren'), info.schooljaren.map((j) => maak('option', { value: j.naam }, j.naam)));
    jaarkeuze.addEventListener('change', () => kiesOmgeving({ schooljaar: jaarkeuze.value }));

    const profiel = maak('details', { class: 'profiel' }, maak('summary', {}, maak('span', { class: 'rondje', 'aria-hidden': 'true' }, info.ik.naam.charAt(0)), maak('span', { class: 'profielnaam' }, maak('b', {}, info.ik.naam), maak('span', {}, info.ik.functie))),
      maak('div', { class: 'profielvak' }, maak('p', {}, maak('b', {}, info.ik.naam), maak('br'), info.ik.gebruikersnaam, maak('br'), info.ik.functie),
        info.ik.docent && maak('a', { class: 'link', href: 'teacher.html' }, icoon('wissel'), 'Naar mijn Teacher Hub'),
        info.ik.medewerker && maak('a', { class: 'link', href: 'handleiding-beheer.html' }, icoon('uitleg'), 'Handleiding'),
        knop([icoon('sluit'), 'Uitloggen'], 'link', () => { bewaker = null; return School.logUit(); })));
    profiel.addEventListener('focusout', (gebeurtenis) => { if (gebeurtenis.relatedTarget && !profiel.contains(gebeurtenis.relatedTarget)) profiel.open = false; });
    profiel.addEventListener('keydown', (gebeurtenis) => { if (gebeurtenis.key === 'Escape' && profiel.open) { profiel.open = false; profiel.querySelector('summary').focus(); } });
    document.addEventListener('click', (gebeurtenis) => { if (!profiel.contains(gebeurtenis.target)) profiel.open = false; });

    balk.hidden = false;
    balk.replaceChildren(maak('div', { class: 'balkrij' }, menuknop, zoekknop,
      maak('div', { class: 'zoekvak', id: 'zoekvak' }, zoekvorm, maak('label', { class: 'balkkeuze' }, maak('span', {}, 'School'), schoolkeuze), maak('label', { class: 'balkkeuze' }, maak('span', {}, 'Schooljaar'), jaarkeuze)), profiel),
    maak('p', { class: 'kijkbalk', id: 'kijkbalk', role: 'status' }));
  }

  // Een andere school of een ander jaar kiezen. Een dossier hoort bij één school, dus dan ga je naar de lijst terug.
  function kiesOmgeving(nieuw) {
    const { naam, id, filter } = leesAdres(), { blad, ...rest } = filter;
    document.body.classList.remove('zoek-open');
    if (naam === 'school') return nieuw.school === undefined ? ga('school', id, nieuw) : nieuw.school ? ga('school', nieuw.school, nieuw) : ga('scholen', null, nieuw);
    if (id) return ga(PAGINAS[naam]?.menu ?? 'overzicht', null, { ...omgeving(), ...nieuw });
    ga(naam, null, { ...rest, ...nieuw });
  }

  function zetKoppen({ naam, id, filter }, p) {
    const o = { ...filter, ...(naam === 'school' && { school: id }) }, sch = info.scholen.find((s) => s.id === o.school), vest = sch?.vestigingen.find((v) => v.id === o.vestiging);
    pak('schoolkeuze').value = sch ? `${sch.id}${vest && sch.vestigingen.length > 1 ? `/${vest.id}` : ''}` : '';
    pak('jaarkeuze').value = o.schooljaar ?? '';
    pak('kijkbalk').replaceChildren(...[maak('span', {}, 'Je bekijkt: '), maak('b', {}, sch ? [sch.naam, vest && ` · ${vest.naam}`].filter(Boolean).join('') : o.school ? 'één school' : info.mag.eigenaar || info.ik.medewerker ? 'alle scholen' : 'je eigen school'),
      p?.jaar && ` · ${o.schooljaar ? `schooljaar ${o.schooljaar}` : 'alle schooljaren'}`, sch && info.scholen.length > 1 && maak('a', { href: naam === 'school' ? '#scholen' : maakAdres(naam, null, { ...filter, school: '', vestiging: '', blad: '' }) }, 'Bekijk alle scholen')].filter(Boolean));
    if (naam === 'zoeken') pak('zoekveld').value = filter.zoek ?? '';
    const actief = p?.menu ?? naam;
    for (const a of document.querySelectorAll('.zij [data-pagina]')) {
      a.href = maakAdres(a.dataset.pagina, null, Object.fromEntries(OMGEVING.filter((k) => o[k]).map((k) => [k, o[k]])));
      if (a.dataset.pagina === actief) { a.setAttribute('aria-current', 'page'); const groep = a.closest('details'); if (groep) groep.open = true; } else a.removeAttribute('aria-current');
    }
  }


  // ==================== STUKJES PAGINA ====================

  // De kop van een pagina, met de weg terug en de knoppen
  const kop = (titel, { terug, onder, acties = [] } = {}) => maak('div', { class: 'beheerkop' }, terug && maak('p', { class: 'terug' }, maak('a', { class: 'link', href: terug[1] }, maak('span', { 'aria-hidden': 'true' }, '←'), ` ${terug[0]}`)),
    maak('div', { class: 'werkkop' }, maak('div', {}, maak('h1', {}, titel), onder && maak('p', {}, onder)), [acties].flat().filter(Boolean).length > 0 && maak('div', { class: 'knoppen' }, acties)));
  const kaart = (titel, delen, acties, kenmerken = {}) => maak('section', { class: 'kaart', ...kenmerken }, titel && maak('div', { class: 'kaartkop' }, maak('h2', {}, titel), acties && maak('div', { class: 'kaartacties' }, acties)), delen);
  const tabs = (ctx, regels, actief) => maak('nav', { class: 'schakel tabs', 'aria-label': 'Onderdelen' }, regels.filter(Boolean).map(([sleutel, naam, aantal]) => maak('a', { href: adres(ctx.naam, [ctx.id, sleutel]), 'aria-current': sleutel === actief && 'page' }, naam, aantal !== undefined && ` (${aantal})`)));
  const gegevens = (regels) => maak('dl', { class: 'gegevens' }, regels.filter(Boolean).map(([naam, waarde]) => maak('div', {}, maak('dt', {}, naam), maak('dd', {}, waarde === null || waarde === undefined || waarde === '' ? '–' : waarde))));
  // Een stand heeft altijd een woord. De kleur en het teken helpen alleen mee.
  const SOORT = { goed: ['completed', 'vink'], bezig: ['progress', null], let: ['revision', 'uitleg'], fout: ['revision', 'sluit'], rustig: ['', null] };
  const stand = (tekst, soort = 'rustig') => maak('span', { class: `stand-label ${SOORT[soort][0]}` }, SOORT[soort][1] && icoon(SOORT[soort][1]), hoofdletter(tekst));
  const leeg = (tekst, actie) => maak('div', { class: 'leegvak' }, maak('p', {}, tekst), actie);
  const uitleg = (...tekst) => maak('p', { class: 'zacht' }, tekst);
  const letOp = (...tekst) => maak('p', { class: 'waarschuwing' }, tekst);
  const opsomming = (regels) => maak('ul', { class: 'opsomming' }, regels.map((r) => maak('li', {}, r)));
  // Past een tabel niet op het scherm? Dan wordt elke rij een kaartje, ook op een tablet. Zo valt er nooit een knop buiten beeld.
  const passer = new ResizeObserver((lijst) => requestAnimationFrame(() => {
    for (const { target: vak } of lijst) {
      const breed = vak.clientWidth;
      if (!breed || vak.dataset.breed === String(breed)) continue;
      vak.dataset.breed = breed;
      vak.classList.remove('stapel');
      vak.classList.toggle('stapel', vak.scrollWidth > breed + 1);
    }
  }));
  const pas = (vak) => { passer.observe(vak); return vak; };
  // Een gewone tabel voor kleine lijstjes. Op een telefoon wordt elke rij een kaartje.
  const tabel = (titel, koppen, rijen) => pas(maak('div', { class: 'tabelvak' }, maak('table', {}, maak('caption', { class: 'verborgen' }, titel), maak('thead', {}, maak('tr', {}, koppen.map((k) => maak('th', { scope: 'col' }, k)))),
    maak('tbody', {}, rijen.map((r) => maak('tr', {}, r.map((cel, i) => maak('td', { 'data-kop': koppen[i] }, cel ?? '–'))))))));


  // ==================== FORMULIEREN ====================

  const veld = (naam, invoer, hulp) => School.veld(naam, naam, invoer, hulp);
  const invoer = (name, waarde = '', kenmerken = {}) => maak('input', { name, value: waarde ?? '', autocomplete: 'off', ...kenmerken });
  const gebied = (name, waarde = '', kenmerken = {}) => { const vak = maak('textarea', { name, rows: 4, autocomplete: 'off', ...kenmerken }); vak.value = waarde ?? ''; return vak; };
  const datumveld = (name, waarde = '', kenmerken = {}) => invoer(name, waarde, { type: 'date', ...kenmerken });
  const getalveld = (name, waarde = '', kenmerken = {}) => invoer(name, waarde, { type: 'number', inputmode: 'numeric', step: 1, ...kenmerken });
  const kies = (name, keuzes, waarde = '', kenmerken = {}) => { const vak = School.kiezer(keuzes, waarde ?? '', { name, ...kenmerken }); if (vak.selectedIndex < 0) vak.selectedIndex = 0; return vak; };
  // Een school kies je altijd zelf. Zo gebeurt er nooit iets bij de verkeerde school.
  const kiesSchool = (name = 'school', waarde = '') => kies(name, [['', 'Kies een school'], ...info.scholen.map((s) => [s.id, `${s.naam}, ${s.plaats}`])], waarde, { required: true });
  const vinkje = (name, tekst, aan = false, kenmerken = {}) => School.vink(tekst, tekst, { name, value: 'ja', checked: Boolean(aan), ...kenmerken });
  const vinken = (name, titel, keuzes, gekozen = []) => maak('fieldset', { class: 'groepje vinken' }, maak('legend', {}, titel), maak('div', { class: 'vinkraster' }, keuzes.map(([waarde, tekst]) => maak('label', { class: 'vinkrij' }, maak('input', { type: 'checkbox', name, value: waarde, autocomplete: 'off', checked: gekozen.includes(waarde) }), maak('span', {}, tekst)))));
  const rij = (...velden) => maak('div', { class: 'velden-rij twee-kolom' }, velden);

  // Een formulier. Het verzoek krijgt één nummer: dubbel klikken of opnieuw proberen doet dus nooit iets dubbel.
  // Pas als de server "gelukt" zegt, gaat het venster dicht of komt er een melding.
  function formulier(velden, tekst, bijKlaar, { vuilBewaken = false } = {}) {
    let nummer = nieuwNummer(), vuil = false;
    const vak = School.formulier(velden, tekst, async (gegevens, element) => {
      // Is er iets niet of verkeerd ingevuld? Dan zeggen we welk veld het is, en gaan we ernaartoe.
      const mis = [...element.elements].find((e) => e.willValidate && !e.validity.valid);
      if (mis) {
        const naam = mis.closest('label')?.querySelector('span')?.textContent.trim() ?? mis.getAttribute('aria-label') ?? 'dit veld', { valueMissing, rangeUnderflow, rangeOverflow } = mis.validity;
        mis.focus();
        throw new ServerFout(400, { nl: valueMissing ? `Vul “${naam}” nog in.` : rangeUnderflow ? `“${naam}” moet ${mis.min} of meer zijn.` : rangeOverflow ? `“${naam}” mag niet meer zijn dan ${mis.max}.` : `“${naam}” klopt nog niet.` });
      }
      const alles = Object.fromEntries([...new Set(new FormData(element).keys())].map((k) => [k, new FormData(element).getAll(k).length > 1 ? new FormData(element).getAll(k) : gegevens[k]]));
      await bijKlaar(alles, { vak: element, nummer, lijst: (naam) => new FormData(element).getAll(naam) });
      nummer = nieuwNummer();
      vuil = false;
    });
    if (vuilBewaken) { vak.addEventListener('input', () => { vuil = true; }); bewaak(() => vuil && vak.isConnected); }
    return vak;
  }
  // Een venster met een formulier. bijKlaar mag iets teruggeven: dan blijft het venster open en zie je dat.
  function formVenster(titel, velden, tekst, bijKlaar, { uitleg: boven, breed = false } = {}) {
    const vak = venster(titel, [boven && maak('p', {}, boven), formulier(velden, tekst, async (gegevens, meer) => { const rest = await bijKlaar(gegevens, meer); if (rest) vak.querySelector('.vensterinhoud').replaceChildren(...[rest].flat(Infinity)); else vak.close(); })], { breed });
    return vak;
  }

  // Een kaart met codes die je maar één keer ziet
  const codes = (accounts, titel = 'Je ziet deze codes alleen nu. Een code werkt één keer.') => [maak('p', {}, titel),
    maak('ul', { class: 'codekaarten' }, accounts.map((a) => maak('li', {}, maak('b', {}, a.naam ?? a.gebruikersnaam), maak('dl', {}, maak('div', {}, maak('dt', {}, 'Gebruikersnaam'), maak('dd', {}, a.gebruikersnaam)), maak('div', {}, maak('dt', {}, 'Code'), maak('dd', { class: 'code' }, a.code)))))),
    uitleg(`Zo werkt het: ga naar ${location.host}/inloggen.html, kies “First time”, vul de gebruikersnaam en de code in, en kies een eigen wachtwoord. Wij zien dat wachtwoord nooit.`), maak('div', { class: 'knoppen' }, knop([icoon('print'), 'Afdrukken'], 'knop lijn', () => window.print()))];
  const toonCodes = (titel, accounts) => venster(titel, codes(accounts), { breed: accounts.length > 2 }).classList.add('printvenster');


  // ==================== INGRIJPENDE HANDELINGEN ====================
  // Altijd dezelfde volgorde: eerst zie je de gevolgen, dan schrijf je op waarom, en pas daarna gebeurt het.
  // De server controleert bij het uitvoeren alles nog een keer. Is er iets veranderd? Dan zie je de nieuwe gevolgen.

  async function doe(soort, gegevensVan, { klaar, uitslag } = {}) {
    const beeld = await vraag('POST', metVraag(`handeling/${soort}/kijk`), { gegevens: gegevensVan }).catch((fout) => { if (fout.code === 'tweede-stap') poort(); throw fout; });
    const vak = venster(beeld.titel, []);
    const vul = (v, melding) => vak.querySelector('.vensterinhoud').replaceChildren(...[
      melding && maak('p', { class: 'waarschuwing', role: 'alert' }, melding),
      gegevens([v.school ? ['School', v.school.naam] : v.school === null && v.object ? null : ['School', 'Alle scholen'], v.object?.naam && ['Gaat over', v.object.naam], ...v.aantallen.map(([naam, waarde]) => [naam, typeof waarde === 'number' ? getal(waarde) : waarde])]),
      v.gevolgen.length > 0 && [maak('h3', {}, 'Dit gebeurt er'), opsomming(v.gevolgen)],
      v.herstel && [maak('h3', {}, 'Kan dit terug?'), maak('p', {}, v.herstel)],
      v.alternatieven.length > 0 && [maak('h3', {}, 'Dit kan ook'), opsomming(v.alternatieven)],
      !v.kan ? [letOp(v.waarom ?? 'Dit kan nu niet.'), maak('div', { class: 'knoppen' }, knop('Sluiten', 'knop', () => vak.close()))] : vorm(v),
    ].flat(Infinity).filter(Boolean));
    const vorm = (v) => {
      const f = formulier([v.reden && veld('Waarom doe je dit?', gebied('reden', '', { rows: 2, maxlength: 500, required: true }), 'Dit komt in het logboek. Schrijf geen namen of leerlingteksten op.'),
        v.opnieuw && (info.ik.tweestap ? codeveld() : veld('Je wachtwoord', invoer('wachtwoord', '', { type: 'password', autocomplete: 'current-password', required: true }), 'Dit is een ingrijpende stap. Laat zien dat jij het bent.'))],
      v.knop, async ({ reden, code, wachtwoord }, { nummer }) => {
        let uit;
        try { uit = await stuur('POST', `handeling/${soort}`, { gegevens: gegevensVan, merk: v.merk, reden, code, wachtwoord }, nummer); } catch (fout) {
          if (fout.code === 'veranderd' && fout.uit.nieuw) return vul(fout.uit.nieuw, fout.nl);
          throw fout;
        }
        bewaker = null;
        const rest = uitslag?.(uit);
        if (rest) vak.querySelector('.vensterinhoud').replaceChildren(...[rest].flat(Infinity)); else vak.close();
        meld(`Gelukt: ${v.titel.charAt(0).toLowerCase()}${v.titel.slice(1)}.`);
        if (klaar) await klaar(uit); else await ververs();
      });
      f.querySelector('.knoppen').append(knop('Annuleren', 'knop lijn', () => vak.close()));
      return f;
    };
    vul(beeld);
    vak.querySelector('textarea, input, .vensterinhoud button')?.focus();
    return vak;
  }
  const meld = (tekst) => briefje(tekst, tekst);

  // Hetzelfde doen met meer regels tegelijk. Eerst zie je per regel of het kan. Daarna krijg je een verslag: wat lukte, en wat niet.
  async function doeVeel(soort, titel, regels, { gemeen = {} } = {}) {
    const vak = venster(titel, maak('p', { role: 'status' }, 'De server kijkt wat er kan…')), zet = (...delen) => vak.querySelector('.vensterinhoud').replaceChildren(...delen.flat(Infinity).filter(Boolean));
    const kijk = await Promise.all(regels.map(async (r) => { try { return { ...r, v: await vraag('POST', metVraag(`handeling/${soort}/kijk`), { gegevens: r.gegevens }) }; } catch (fout) { return { ...r, waarom: zinVan(fout) }; } }));
    const goed = kijk.filter((r) => r.v?.kan), niet = kijk.filter((r) => !r.v?.kan), v = goed[0]?.v;
    zet(maak('p', {}, maak('b', {}, `${goed.length} van ${kijk.length}`), ' gekozen regels kunnen.'), goed.length > 0 && opsomming(goed.map((r) => r.naam)),
      niet.length > 0 && [maak('h3', {}, 'Dit wordt overgeslagen'), opsomming(niet.map((r) => `${r.naam}: ${r.waarom ?? r.v.waarom}`))],
      v && [maak('h3', {}, 'Dit gebeurt er bij elke regel'), opsomming(v.gevolgen), maak('h3', {}, 'Kan dit terug?'), maak('p', {}, v.herstel)],
      v ? formulier([veld('Waarom doe je dit?', gebied('reden', '', { rows: 2, maxlength: 500, required: true }), 'Dit komt in het logboek.')], `${v.knop} (${goed.length})`, async ({ reden }) => {
        if (reden.trim().length < 3) throw new ServerFout(400, { nl: 'Schrijf kort op waarom je dit doet.' });
        const uit = [];
        for (const r of goed) { zet(maak('p', { role: 'status' }, `Bezig: ${uit.length + 1} van ${goed.length}…`)); try { await stuur('POST', `handeling/${soort}`, { gegevens: { ...r.gegevens, ...gemeen }, merk: r.v.merk, reden }); uit.push([r.naam, stand('Gelukt', 'goed'), '']); } catch (fout) { uit.push([r.naam, stand('Mislukt', 'fout'), zinVan(fout)]); } }
        const lukte = uit.filter((r) => !r[2]).length;
        zet(maak('p', {}, maak('b', {}, `${lukte} gelukt, ${uit.length - lukte} mislukt, ${niet.length} overgeslagen.`)), tabel('Verslag', ['Regel', 'Uitkomst', 'Uitleg'], [...uit, ...niet.map((r) => [r.naam, stand('Overgeslagen', 'let'), r.waarom ?? r.v.waarom])]), maak('div', { class: 'knoppen' }, knop('Sluiten', 'knop', () => vak.close())));
        await ververs();
      }) : maak('div', { class: 'knoppen' }, knop('Sluiten', 'knop', () => vak.close())));
  }

  // Een bestand met gegevens maken. De server controleert je rechten bij het maken en nog een keer bij het downloaden.
  const downloadvak = (id, tekst = 'Het bestand staat klaar. De link werkt tien minuten en alleen voor jou.') => [maak('p', {}, tekst), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: `/api/beheer/download/${id}`, download: true }, icoon('download'), 'Download het bestand'))];
  const exporteer = (soort, filter = {}) => doe('export-maken', { soort, filter }, { klaar: () => {}, uitslag: (uit) => downloadvak(uit.download) });


  // ==================== LIJSTEN ====================
  // Zoeken, sorteren en bladeren gebeurt op de server. Zo blijft een lijst met duizenden regels ook snel.
  //   kolommen   [{ naam, cel(rij), sorteer?, rechts? }]
  //   filters    [{ naam, label, keuzes }]    de eerste keuze (leeg) is wat je normaal ziet
  //   extra      { sleutel: 'uitleg' }        filters uit een link, die je alleen kunt weghalen
  //   bulk       [{ naam, doe(ids) }]         iets doen met de gekozen regels

  function lijst(ctx, { pad, kolommen, filters = [], extra = {}, zoek = 'Zoeken', leeg: leegTekst = 'Er staat hier nog niets.', leegActie = null, uitvoer = null, vast = {}, bulk = [], jaar = null, school = true, vestiging = false, som = null, titel = 'Lijst', sleutel = (r) => r.id }) {
    const doos = maak('div', { class: 'lijst-beheer' });
    const alle = { ...ctx.filter };
    let mijn = 0, gekozen = new Set();
    const jaargegevens = () => { const j = info.schooljaren.find((x) => x.naam === alle.schooljaar); return !j || !jaar ? {} : jaar === 'schooljaar' ? { schooljaar: j.naam } : { van: j.start, tot: j.eind }; };
    const eigen = () => Object.fromEntries(['zoek', 'sorteer', ...filters.map((f) => f.naam), ...Object.keys(extra)].filter((k) => alle[k]).map((k) => [k, alle[k]]));
    const vraagstuk = () => ({ ...(school && { school: alle.school }), ...(vestiging && { vestiging: alle.vestiging }), ...jaargegevens(), ...eigen(), ...vast });

    const zoekveld = maak('input', { type: 'search', autocomplete: 'off', maxlength: 80, value: alle.zoek ?? '' });
    let klok;
    zoekveld.addEventListener('input', () => { clearTimeout(klok); klok = setTimeout(() => zet({ zoek: zoekveld.value.trim() }), 300); });
    const kiezers = filters.map((f) => { const vak = School.kiezer(f.keuzes, alle[f.naam] ?? ''); if (vak.selectedIndex < 0) vak.value = ''; vak.addEventListener('change', () => zet({ [f.naam]: vak.value })); return [f, vak]; });
    const actief = () => filters.filter((f) => alle[f.naam]).length;
    const filterknop = maak('button', { type: 'button', class: 'knop lijn filterknop', 'aria-expanded': 'false' });
    filterknop.addEventListener('click', () => filterknop.setAttribute('aria-expanded', balk.classList.toggle('open')));
    const sorteerkeuze = kolommen.some((k) => k.sorteer) && maak('label', { class: 'veld alleen-telefoon' }, maak('span', {}, 'Sorteer op'), (() => { const vak = School.kiezer([['', 'Standaard'], ...kolommen.filter((k) => k.sorteer).flatMap((k) => [[k.sorteer, `${k.naam}, oplopend`], [`${k.sorteer}-af`, `${k.naam}, aflopend`]])], alle.sorteer ?? ''); vak.addEventListener('change', () => zet({ sorteer: vak.value })); return vak; })());
    const balk = maak('div', { class: 'lijstbalk' }, zoek && maak('label', { class: 'veld zoek' }, maak('span', {}, zoek), zoekveld), filters.length > 0 && filterknop,
      maak('div', { class: 'filters' }, kiezers.map(([f, vak]) => maak('label', { class: 'veld' }, maak('span', {}, f.label), vak)), sorteerkeuze));
    const chips = maak('div', { class: 'chips' }), telregel = maak('p', { class: 'telregel', role: 'status' }), vak = maak('div'), voet = maak('div', { class: 'bladrij' }), bulkbalk = maak('div', { class: 'bulkbalk' });
    doos.append(balk, chips, maak('div', { class: 'telrij' }, telregel, uitvoer && knop([icoon('download'), 'Exporteer deze lijst'], 'link', () => exporteer(uitvoer, vraagstuk()))), bulkbalk, vak, voet);

    function zet(nieuw) {
      for (const [k, w] of Object.entries({ blad: '', ...nieuw })) if (w) alle[k] = w; else delete alle[k];
      ctx.zet(alle);
      gekozen = new Set();
      laad();
    }
    async function laad(blijf = false) {
      const beurtje = ++mijn;
      filterknop.replaceChildren('Filters', ...(actief() ? [` (${actief()})`] : []));
      chips.replaceChildren(...Object.entries(extra).filter(([k]) => alle[k]).map(([k, naam]) => { const x = knop([`${naam}${/^\d{4}-/.test(alle[k]) ? ` ${dag(alle[k])}` : ''}`, icoon('sluit'), maak('span', { class: 'verborgen' }, ' weghalen')], 'chip', () => zet({ [k]: '' })); return x; }));
      doos.setAttribute('aria-busy', 'true');
      try {
        const uit = await haal(pad, { ...vraagstuk(), blad: alle.blad });
        if (beurtje !== mijn) return;
        toonRijen(uit);
      } catch (fout) {
        if (beurtje !== mijn || fout.code === 'tweede-stap') return;
        if (fout.status === 401) return School.naarInloggen();
        telregel.textContent = '';
        voet.replaceChildren();
        vak.replaceChildren(foutvak(fout, () => laad()));
      } finally { if (beurtje === mijn) doos.removeAttribute('aria-busy'); }
      if (!blijf && doos.getBoundingClientRect().top < 0) doos.scrollIntoView({ block: 'start' });
    }
    function toonRijen({ rijen, totaal, blad, per, som: opgeteld }) {
      const gefilterd = Object.keys(eigen()).some((k) => k !== 'sorteer');
      telregel.replaceChildren(totaal ? `${getal((blad - 1) * per + 1)} tot ${getal(Math.min(blad * per, totaal))} van ${getal(totaal)}` : 'Geen regels', ...(som && totaal ? [' · ', som(opgeteld)] : []));
      if (!rijen.length) { vak.replaceChildren(gefilterd ? leeg('Er is niets gevonden met deze filters.', knop('Haal de filters weg', 'knop lijn', () => { zoekveld.value = ''; for (const [, k] of kiezers) k.value = ''; zet(Object.fromEntries(Object.keys(eigen()).map((k) => [k, '']))); })) : leeg(leegTekst, leegActie)); voet.replaceChildren(); zetBulk([]); return; }
      const [, nu, af] = String(alle.sorteer ?? '').match(/^([a-z]+)(-af)?$/) ?? [];
      const allesVak = bulk.length > 0 && maak('input', { type: 'checkbox', autocomplete: 'off', 'aria-label': 'Kies alle regels op deze bladzijde' });
      const vakjes = rijen.map((r) => { if (!bulk.length) return null; const v = maak('input', { type: 'checkbox', autocomplete: 'off', checked: gekozen.has(sleutel(r)), 'aria-label': `Kies ${r.naam ?? r.titel ?? r.nummer}` }); v.addEventListener('change', () => { if (v.checked) gekozen.add(sleutel(r)); else gekozen.delete(sleutel(r)); zetBulk(rijen); }); return v; });
      if (allesVak) allesVak.addEventListener('change', () => { rijen.forEach((r, i) => { vakjes[i].checked = allesVak.checked; if (allesVak.checked) gekozen.add(sleutel(r)); else gekozen.delete(sleutel(r)); }); zetBulk(rijen); });
      vak.replaceChildren(pas(maak('div', { class: 'tabelvak' }, maak('table', {}, maak('caption', { class: 'verborgen' }, titel),
        maak('thead', {}, maak('tr', {}, bulk.length > 0 && maak('th', { scope: 'col', class: 'kiescel' }, maak('label', { class: 'kiesvak' }, allesVak)), kolommen.map((k) => { if (!k.sorteer) return maak('th', { scope: 'col', class: k.rechts && 'rechts' }, k.naam); const aan = nu === k.sorteer; return maak('th', { scope: 'col', class: k.rechts && 'rechts', 'aria-sort': aan ? (af ? 'descending' : 'ascending') : null }, knop([k.naam, maak('span', { class: 'sorteerteken', 'aria-hidden': 'true' }, aan ? (af ? '↓' : '↑') : '↕')], 'sorteerknop', () => zet({ sorteer: aan && !af ? `${k.sorteer}-af` : k.sorteer }))); }))),
        maak('tbody', {}, rijen.map((r, i) => maak('tr', {}, bulk.length > 0 && maak('td', { class: 'kiescel', 'data-kop': '' }, maak('label', { class: 'kiesvak' }, vakjes[i])), kolommen.map((k) => maak('td', { 'data-kop': k.naam, class: k.rechts && 'rechts' }, k.cel(r) || '–')))))))));
      const bladen = Math.ceil(totaal / per);
      voet.replaceChildren(...(bladen < 2 ? [] : [knop('Vorige', 'knop lijn', () => zet({ blad: String(blad - 1) }), { disabled: blad <= 1 }), maak('span', {}, `Bladzijde ${blad} van ${bladen}`), knop('Volgende', 'knop lijn', () => zet({ blad: String(blad + 1) }), { disabled: blad >= bladen })]));
      zetBulk(rijen);
    }
    function zetBulk(rijen) {
      bulkbalk.replaceChildren(...(gekozen.size ? [maak('span', {}, `${tel(gekozen.size, 'regel', 'regels')} gekozen`), ...bulk.map((b) => knop(b.naam, 'knop lijn', () => b.doe([...gekozen], rijen.filter((r) => gekozen.has(sleutel(r))))))] : []));
    }
    laad(true);
    return doos;
  }


  // ==================== BINNENKOMEN ====================

  const poortkaart = (titel, ...delen) => { document.body.classList.add('dicht'); inhoud.replaceChildren(maak('section', { class: 'kaart poortkaart' }, maak('h1', {}, titel), delen)); inhoud.querySelector('input')?.focus(); };
  // In de testomgeving heeft niemand een telefoon met een verzonnen account. Daar kun je de code laten invullen.
  const testcode = (vak) => info?.proef !== false && maak('div', { class: 'testcode', hidden: true }, knop('Vul de testcode in', 'link', async () => {
    const { ik } = await School.wie, { accounts } = await vraag('GET', '/api/proef');
    vak().value = accounts.find((a) => a.gebruikersnaam === ik.gebruikersnaam)?.code ?? '';
  }), uitleg('Dit kan alleen in de testomgeving.'));
  const codeveld = (naam = 'De code uit je app') => {
    const vak = invoer('code', '', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 8, required: true, class: 'cijfercode' }), test = testcode(() => vak);
    if (test) School.wie.then(({ proef }) => { test.hidden = !proef; });
    return maak('div', {}, veld(naam, vak, 'Dit zijn zes cijfers. Ze veranderen elke halve minuut.'), test);
  };

  async function poort() {
    let b;
    try { b = await vraag('GET', '/api/beheer/begin'); } catch (fout) { return inhoud.replaceChildren(foutvak(fout, poort)); }
    if (b.stap === 'inloggen') return School.naarInloggen();
    if (b.stap === 'geen-toegang') { const { ik } = await School.wie; return poortkaart('Dit deel is alleen voor beheerders', maak('p', {}, `Je bent ingelogd als ${b.naam}. Dit account heeft geen beheerrechten.`), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: School.thuis(ik?.rol) }, 'Naar je eigen omgeving'), knop('Uitloggen', 'knop lijn', School.logUit))); }
    if (b.stap === 'instellen') return stelIn(b);
    if (b.stap === 'code') return vraagCode();
    if (b.stap === 'eigenaar') return poortkaart('Word eigenaar van English Hub', maak('p', {}, 'Je hebt op de computer van de server een eenmalige code gemaakt. Typ die code hier. Daarna is dit account de eigenaar.'),
      formulier([veld('Eenmalige code', invoer('code', '', { autocapitalize: 'characters', spellcheck: 'false', maxlength: 60, required: true }), 'De code werkt 30 minuten en alleen met dit account.')], 'Word eigenaar', async ({ code }) => { await vraag('POST', '/api/beheer/eigenaar', { code }); await poort(); }));
    await open();
  }
  const uitloggen = () => { const k = knop('Uitloggen', 'knop lijn', School.logUit); return k; };
  function vraagCode(herstel = false) {
    const f = formulier([herstel ? veld('Herstelcode', invoer('herstelcode', '', { autocapitalize: 'off', spellcheck: 'false', maxlength: 40, required: true }), 'Dit is een van de codes die je hebt bewaard. Elke herstelcode werkt één keer.') : codeveld()], 'Verder', async (g) => { await vraag('POST', '/api/beheer/tweestap/bevestig', g); await poort(); });
    f.querySelector('.knoppen').append(uitloggen());
    poortkaart('Laat zien dat jij het bent', maak('p', {}, 'Het beheer vraagt om een tweede stap. Open de app op je telefoon waarin English Hub staat.'), f, knop(herstel ? 'Ik heb mijn telefoon bij me' : 'Ik heb mijn telefoon niet bij me', 'link', () => vraagCode(!herstel)));
  }
  function stelIn(b) {
    const f = formulier([veld('Je wachtwoord', invoer('wachtwoord', '', { type: 'password', autocomplete: 'current-password', maxlength: 128, required: true }))], 'Begin', async ({ wachtwoord }) => {
      const uit = await vraag('POST', '/api/beheer/tweestap/begin', { wachtwoord });
      poortkaart('Zet English Hub in je app', maak('ol', { class: 'stappen' },
        maak('li', {}, 'Open op je telefoon een app voor codes. Bijvoorbeeld Microsoft Authenticator of Google Authenticator.'),
        maak('li', {}, 'Kies een nieuw account en scan deze QR-code.', QR.maakTekening(uit.adres, 'QR-code voor je app met codes'), maak('details', {}, maak('summary', {}, 'Scannen lukt niet'), maak('p', {}, 'Typ deze sleutel in de app: ', maak('b', { class: 'sleutel' }, uit.geheim)))),
        maak('li', {}, 'Bewaar deze herstelcodes op papier, op een veilige plek. Je ziet ze maar één keer. Je hebt ze nodig als je je telefoon kwijt bent.', maak('ul', { class: 'herstelcodes' }, uit.herstelcodes.map((c) => maak('li', {}, c)))),
        maak('li', {}, 'Typ de code die je nu in de app ziet.')),
      formulier([codeveld(), vinkje('bewaard', 'Ik heb de herstelcodes bewaard.', false, { required: true })], 'Klaar', async ({ code, bewaard }) => { if (!bewaard) throw new ServerFout(400, { nl: 'Bewaar eerst de herstelcodes. Zet daarna het vinkje.' }); await vraag('POST', '/api/beheer/tweestap/bevestig', { code }); await poort(); }));
    });
    f.querySelector('.knoppen').append(uitloggen());
    poortkaart('Beveilig je account', maak('p', {}, b.eigenaar ? 'Je wordt zo eigenaar. Daarvoor is een tweede stap nodig: een code op je telefoon.' : 'Voor het beheer is een tweede stap nodig: een code op je telefoon.'), maak('p', {}, 'Zo kan niemand in het beheer met alleen je wachtwoord.'), f);
  }

  async function open() {
    info = await haal('start');
    document.body.classList.remove('dicht');
    document.body.dataset.kleur = info.huisstijl.kleur;
    maakBovenbalk();
    maakMenu();
    try { document.body.classList.toggle('smal', localStorage.getItem('beheer-smal') === 'ja'); } catch { /* dan staat het menu open */ }
    pak('menu-open').setAttribute('aria-expanded', BREED.matches && !document.body.classList.contains('smal'));
    if (!location.hash) history.replaceState(null, '', '#overzicht');
    await toon(false);
  }

  // Zijn alle bestanden geladen? Dan mag je naar binnen.
  document.addEventListener('DOMContentLoaded', async () => {
    const { fout } = await School.wie;
    if (fout) return poortkaart('Het beheer werkt alleen op de schoolserver', maak('p', {}, fout.code === 'offline' ? 'Er is geen verbinding met de server. Staat de server aan?' : 'Op de openbare website is er geen beheer.'), maak('div', { class: 'knoppen' }, knop('Probeer opnieuw', 'knop', () => location.reload())));
    await poort();
  });

  return { maak, icoon, knop, haal, stuur, mag, pagina, adres, adresVan, ga, link, ververs, bewaak, kop, kaart, tabs, gegevens, stand, leeg, uitleg, letOp, opsomming, tabel, veld, invoer, gebied, datumveld, getalveld, kies, kiesSchool, vinkje, vinken, rij, formulier, formVenster,
    toonCodes, codes, doe, doeVeel, meld, exporteer, downloadvak, lijst, foutvak, zinVan, venster, toonFout, geld, getal, bedragVeld, dag, moment, tel, plusDagen, hoofdletter, nieuwNummer, ServerFout, lijsten: {}, get info() { return info; } };
})();
