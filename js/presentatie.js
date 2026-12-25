'use strict';

// English Hub: een schrijfles laten zien in de klas (schrijven-presentatie.html).
// Het adres zegt welke les en welke dia: schrijven-presentatie.html?les=a2-formeel#3
// De dia's staan in schrijven/a2/formeel-dias.json. js/schrijfdias.js zet ze op volgorde.

const vind = (id) => document.getElementById(id);
const dia = vind('dia');
let les;          // de les uit het JSON-bestand
let reeks = [];   // alle dia's
let nu = 0;       // het nummer van de dia die je ziet, vanaf 0


// ==================== BOUWSTENEN ====================

const FASEPLAAT = { Start: 'waving-hand', 'I do': 'speaking-head', 'We do': 'busts-in-silhouette', 'You do together': 'handshake', 'You do alone': 'pencil', Check: 'magnifying-glass-tilted-left' };

const metNederlands = () => ['a1', 'a2'].includes(les.niveau);
const plaat = (naam) => maak('span', { class: 'schijf' }, maak('img', { src: `schrijven/plaatjes/${naam}.svg`, alt: '', width: 32, height: 32 }));
const nummer = (n, stijl = '') => maak('span', { class: `nr ${stijl}`.trim() }, `${n}`);
const naar = () => maak('span', { class: 'naar i i-pijl', 'aria-hidden': 'true' });
const teken = (goed) => maak('span', { class: `nr ${goed ? 'goed' : 'mis'}` }, maak('span', { 'aria-hidden': 'true' }, goed ? '✓' : '✗'), maak('span', { class: 'verborgen', lang: 'nl' }, goed ? 'Goed: ' : 'Fout: '));
const balk = (tekst, naam = 'light-bulb') => maak('p', { class: 'balk' }, plaat(naam), maak('span', {}, tekst));
const lijst = (soort, stijl, rijen) => maak(soort, { class: stijl }, ...rijen.map((rij) => maak('li', {}, ...rij)));


// ==================== DE SOORTEN DIA'S ====================
// Elke soort geeft een lijst met stukken terug. Die komen onder de titel te staan.

const SOORTEN = {
  groep: (d) => (d.antwoord
    ? [maak('div', { class: d.groepen.length === 3 ? 'twee drie' : 'twee' }, ...d.groepen.map((naam, g) => maak('section', { class: `groep ${g ? 'licht' : 'donkervak'}` }, maak('h3', {}, naam),
      lijst('ul', '', d.items.filter((item) => item[2] === g).map(([beeld, tekst]) => [plaat(PLAATJES[beeld]), tekst])))))]
    : [lijst('ul', 'prenten', d.items.map(([beeld, tekst]) => [plaat(PLAATJES[beeld]), maak('b', {}, tekst)])),
      maak('p', { class: d.groepen.length === 3 ? 'keuzes2 drie' : 'keuzes2' }, ...d.groepen.map((naam) => maak('b', {}, `${naam}?`)))]),

  doelen: () => [lijst('ol', 'rijen gestreept', les.doelen.map(([en, nl], i) => [nummer(i + 1),
    maak('span', {}, maak('b', {}, en), ...(metNederlands() ? [maak('span', { class: 'klein', lang: 'nl' }, nl)] : []))]))],

  vergelijk: (d) => [maak('div', { class: 'twee' }, ...[d.links, d.rechts].map((kant) => maak('section', { class: 'vel' }, maak('h3', { class: 'pil' }, kant.kop),
    ...kant.tekst.split(/\n+/).map((regel) => maak('p', {}, regel))))), balk(d.vraag, 'thinking-face')],

  brief: (d) => {
    const adressen = d.stukken.filter((deel) => ['ontvanger', 'afzender'].includes(deel.s));
    return [maak('div', { class: 'leesdia' },
      maak('div', { class: 'vel papier' },
        ...(adressen.length ? [maak('div', { class: 'adressen' }, ...adressen.map((deel) => maak('p', { class: deel.s }, deel.t)))] : []),
        ...d.stukken.filter((deel) => !adressen.includes(deel)).map((deel) => maak('p', {}, deel.t))),
      maak('p', { class: 'vraagvak' }, plaat('magnifying-glass-tilted-left'), maak('b', {}, d.vraag)))];
  },

  delen: (d) => [lijst('ol', 'delen', d.stukken.map((deel, i) => [
    maak('p', { class: 'vel' }, nummer(d.vanaf + i, 'blauw'), maak('span', {}, beginVan(deel.t, d.stukken.length < 3 ? 270 : 125))),
    maak('p', { class: 'uitleg' }, maak('b', {}, deel.kop), maak('span', {}, deel.en))]))],

  tabel: (d) => [maak('table', { class: `kol${d.kolommen.length}` },
    maak('thead', {}, maak('tr', {}, ...d.kolommen.map((naam) => maak('th', { scope: 'col' }, naam)))),
    maak('tbody', {}, ...d.rijen.map((rij) => maak('tr', {}, ...rij.map((vak, i) => maak('td', { 'data-kop': d.kolommen[i] }, vak)))))),
  ...(d.slot ? [balk(d.slot)] : [])],

  quiz: (d) => [maak('ol', { class: 'quiz' }, ...d.vragen.map(([vraag, opties, juist], i) => maak('li', {},
    maak('p', { class: 'vraag' }, nummer(i + 1, 'wit'), maak('b', {}, vraag)),
    maak('ol', {}, ...opties.map((optie, o) => maak('li', { class: d.antwoord ? (o === juist ? 'juist' : 'niet') : '' }, d.antwoord && o === juist ? teken(true) : nummer(o + 1, 'licht'), maak('span', {}, optie)))))))],

  zinnen: (d) => [lijst('ul', 'zinnen', d.rijen.map(([zin, uitleg]) => [maak('b', { class: 'vel' }, zin), naar(), maak('span', {}, uitleg)])), ...(d.slot ? [balk(d.slot)] : [])],

  kaarten: (d) => [maak('ol', { class: `kaarten k${d.kaarten.length}` }, ...d.kaarten.map(([beeld, kop, tekst], i) => maak('li', { class: 'vel' },
    maak('div', { class: 'kaartboven' }, plaat(PLAATJES[beeld]), nummer(i + 1, 'licht')), maak('h3', {}, kop), maak('p', {}, tekst))))],

  samen: (d) => [maak('p', { class: 'opdrachtbalk' }, maak('b', {}, d.opdracht)),
    lijst('ol', 'paren', d.rijen.map(([vraag, voorbeeld]) => [maak('span', { class: 'vak' }, vraag), naar(),
      d.antwoord ? maak('span', { class: 'vak goedvak' }, voorbeeld) : maak('span', { class: 'vak leeg' }, plaat('pencil'), maak('span', { class: 'verborgen', lang: 'nl' }, 'Schrijf je eigen zin'))]))],

  fout: (d) => (d.antwoord
    ? [lijst('ol', 'paren', d.rijen.map(([zin, goed, reden]) => {
      const [voor, mis, na] = /^(.*?)\[\[(.+?)\]\](.*)$/.exec(zin).slice(1);
      return [maak('span', { class: 'vak foutvak' }, teken(false), maak('span', {}, voor, maak('u', {}, mis), na)), naar(),
        maak('span', { class: 'vak goedvak' }, teken(true), maak('span', {}, maak('b', {}, goed), maak('span', { class: 'klein' }, reden)))];
    }))]
    : [lijst('ol', 'rijen groot', d.rijen.map(([zin], i) => [nummer(i + 1), zonderHaken(zin)]))]),

  taak: (d) => [maak('div', { class: 'taak' },
    maak('section', { class: 'situatie' }, maak('h3', {}, plaat(FASEPLAAT[d.fase]), d.opdrachtId ? 'The situation' : d.fase === 'We do' ? 'We write this together' : 'Work with a partner'), maak('p', {}, d.situatie)),
    lijst('ol', 'vel punten', d.punten.map((punt, i) => [nummer(i + 1), maak('span', {}, punt)])),
    maak('ul', { class: `begin ${d.opdrachtId ? 'drie' : ''}`.trim() }, ...d.begin.map((zin) => maak('li', {}, maak('b', {}, zin))))),
  ...(d.opdrachtId ? [maak('p', { class: 'balk' }, plaat('laptop'), maak('span', {}, 'Write on paper, or on English Hub: ', maak('a', { href: `schrijfopdracht.html?opdracht=${d.opdrachtId}`, target: '_blank' }, d.opdrachtId, maak('span', { class: 'verborgen', lang: 'nl' }, ', opent in een nieuw tabblad'))))] : [])],

  checklist: () => [lijst('ul', 'afvinken', les.checklist.map(([en, nl]) => [maak('span', { class: 'hokje' }),
    maak('span', {}, maak('b', {}, en), ...(metNederlands() ? [maak('span', { class: 'klein', lang: 'nl' }, nl)] : []))]))],

  exit: (d) => [lijst('ol', 'exit', d.vragen.map((vraag, i) => [nummer(i + 1), maak('span', {}, vraag)]))],
};

function maakTitel(d) {
  return [maak('div', { class: 'titelvak' },
    maak('div', {}, maak('p', { class: 'niveau' }, les.niveau.toUpperCase()), maak('p', { class: 'academie' }, 'Writing Academy'), maak('h2', {}, d.kop), maak('p', { class: 'sub' }, d.sub)),
    maak('img', { src: lesFoto(les), alt: '', width: 720, height: 480 })),
  lijst('ol', 'fasestrook', LESFASEN.map(([naam]) => [plaat(FASEPLAAT[naam]), maak('b', {}, naam)]))];
}


// ==================== EEN DIA LATEN ZIEN ====================

// Maakt de letters zo groot als past. Op een klein scherm hoeft dat niet: daar kun je naar beneden scrollen.
function pasIn() {
  const vlak = dia.querySelector('.diainhoud');
  if (!vlak) return;
  vlak.style.removeProperty('--pas');
  if (getComputedStyle(dia).getPropertyValue('--podium').trim() !== 'vast') return;
  for (let maat = 1.36; maat >= 0.8; maat -= 0.04) {
    vlak.style.setProperty('--pas', maat.toFixed(2));
    if (vlak.scrollHeight <= vlak.clientHeight + 1 && vlak.scrollWidth <= vlak.clientWidth + 1) return;
  }
}

function toon(n, { focus = false } = {}) {
  nu = Math.min(Math.max(n, 0), reeks.length - 1);
  const d = reeks[nu];
  dia.className = `dia ${d.type === 'titel' ? 'titeldia' : ''}`.trim();
  dia.lang = 'en';
  dia.setAttribute('aria-label', `Dia ${nu + 1} van ${reeks.length}: ${d.kop}`);
  dia.replaceChildren(maak('div', { class: 'diavlak' }, ...(d.type === 'titel' ? maakTitel(d) : [
    maak('ol', { class: 'fasebalk', 'aria-label': 'Fase van de les' }, ...LESFASEN.map(([naam]) => maak('li', naam === d.fase ? { 'aria-current': 'step' } : {}, naam))),
    maak('h2', {}, d.kop),
    ...(d.nl && metNederlands() ? [maak('p', { class: 'ondertitel', lang: 'nl' }, d.nl)] : []),
    maak('div', { class: `diainhoud soort-${d.type}` }, ...SOORTEN[d.type](d)),
  ])));
  pasIn();

  vind('teller').textContent = `Dia ${nu + 1} van ${reeks.length}`;
  vind('vorige').disabled = nu === 0;
  vind('volgende').disabled = nu === reeks.length - 1;
  vind('notitielijst').replaceChildren(...d.notities.map(([kop, regels]) => maak('div', {}, maak('dt', {}, kop), ...regels.map((regel) => maak('dd', {}, ...metTaal(regel, 'nl'))))));
  for (const [i, link] of [...document.querySelectorAll('#dialijst a')].entries()) {
    if (i === nu) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
  }
  if (location.hash !== `#${nu + 1}`) history.replaceState(null, '', `#${nu + 1}`);
  if (focus) dia.focus({ preventScroll: true });
}

const uitHash = () => (Number.parseInt(location.hash.slice(1), 10) || 1) - 1;

function zetKnoppenAan() {
  vind('vorige').addEventListener('click', () => toon(nu - 1));
  vind('volgende').addEventListener('click', () => toon(nu + 1));
  window.addEventListener('hashchange', () => { if (uitHash() !== nu) toon(uitHash(), { focus: true }); });

  document.addEventListener('keydown', (toets) => {
    if (toets.altKey || toets.ctrlKey || toets.metaKey || toets.shiftKey) return;
    const stap = { ArrowRight: nu + 1, PageDown: nu + 1, ArrowLeft: nu - 1, PageUp: nu - 1, Home: 0, End: reeks.length - 1 }[toets.key];
    if (stap === undefined) return;
    toets.preventDefault();
    toon(stap);
  });

  vind('notitieknop').addEventListener('click', () => {
    const open = vind('notities').hidden;
    vind('notities').hidden = !open;
    vind('notitieknop').setAttribute('aria-pressed', `${open}`);
    document.body.classList.toggle('met-notities', open);
  });

  // Volledig scherm werkt niet op elke telefoon. Dan laten we de knop weg.
  if (document.fullscreenEnabled) {
    vind('groot').hidden = false;
    vind('groot').addEventListener('click', () => vind('podium').requestFullscreen().catch(() => {}));
    document.addEventListener('fullscreenchange', () => { pasIn(); if (document.fullscreenElement) dia.focus({ preventScroll: true }); });
  }

  // Verandert het venster, dan passen we de letters opnieuw
  let wacht;
  window.addEventListener('resize', () => { clearTimeout(wacht); wacht = setTimeout(pasIn, 120); });
}


// ==================== START ====================

async function start(overzicht) {
  const code = new URLSearchParams(location.search).get('les') ?? 'a2-formeel';
  const gekozen = zoekModule(overzicht, code);
  if (!gekozen) { toonMelding('Deze presentatie bestaat niet', 'Kies een les in de Teacher Hub.', 'schrijven-docent.html', 'Naar Schrijven'); return; }
  les = await haal(lesAdres(code, '-dias'));
  reeks = maakDiareeks(les);

  const naam = `${les.niveau.toUpperCase()} · ${les.titel}`;
  vind('lesnaam').textContent = naam;
  vind('paginanaam').textContent = `Presentatie: ${naam}`;
  document.title = `${les.titel} (${les.niveau.toUpperCase()}) - Presentatie - English Hub`;
  vind('terug').href = `schrijven-docent.html?niveau=${les.niveau}`;
  if (gekozen.downloads.powerpoint) { vind('powerpoint').href = gekozen.downloads.powerpoint.adres; vind('powerpoint').hidden = false; }
  vind('dialijst').append(...reeks.map((d, i) => maak('li', {}, maak('a', { href: `#${i + 1}`, lang: 'en' }, maak('span', {}, `${i + 1}`), maak('b', {}, d.kop), maak('span', {}, d.fase)))));

  vind('podium').hidden = false;
  vind('inhoudsopgave').hidden = false;
  zetKnoppenAan();
  toon(uitHash());
  document.fonts?.ready.then(pasIn);
}

begin(start, 'schrijven/overzicht.json');
