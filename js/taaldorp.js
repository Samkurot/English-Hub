'use strict';

// English Hub: het taaldorp voor leerlingen.
//   taaldorp.html                  het dorp met vier straten, 15 plekken en je paspoort
//   taaldorp.html?plek=airport     één plek, met vier stappen:
//        1. Voorbereiden    je situatie, de woorden en de zinnen
//        2. Het gesprek     je kiest wat je zegt, en leest waarom iets niet past
//        3. Zelf praten     je zegt het zelf hardop, met hulp als je dat wilt
//        4. Samen spelen    twee rolkaarten, voor in de klas
//
// Er gaat niets naar een server. Je stempels staan alleen in deze browser. Een opname van je stem bewaren we nergens.
// Wat de pagina's samen gebruiken, staat in js/taaldorp-kaarten.js. De hulpjes komen uit js/hulp.js.

(() => {
  const { en, tekening, mens, maakInfo, maakRolkaarten } = Taaldorp;
  const vak = document.getElementById('taaldorp');
  const hier = location.pathname;   // zo werkt een link op de website én in de docentenbibliotheek
  const naarPlek = (id) => `${hier}?plek=${id}`;


  // ==================== STEMPELS ====================
  // Een stempel krijg je als je het gesprek hebt gedaan en zelf hebt gepraat.

  const BAK = 'eh-taaldorp', NODIG = ['gesprek', 'praten'];
  function leesStempels() { try { return JSON.parse(localStorage.getItem(BAK)) ?? {}; } catch { return {}; } }
  let gedaan = leesStempels();   // bijvoorbeeld { airport: ['gesprek'] }
  const bewaar = () => { try { localStorage.setItem(BAK, JSON.stringify(gedaan)); } catch { /* de browser bewaart niets: dan werkt de rest gewoon */ } };
  const klaarMet = (id, stap) => Array.isArray(gedaan[id]) && gedaan[id].includes(stap);
  const heeftStempel = (id) => NODIG.every((stap) => klaarMet(id, stap));
  function zetKlaar(id, stap) { if (!klaarMet(id, stap)) { gedaan[id] = [...(Array.isArray(gedaan[id]) ? gedaan[id] : []), stap]; bewaar(); } }


  // ==================== VOORLEZEN ====================
  // De browser leest de Engelse zinnen voor met een stem van je eigen apparaat.

  const praat = window.speechSynthesis;
  let leest = null;   // de knop die nu voorleest, met de zin erbij
  function stem() {
    const engels = praat.getVoices().filter((s) => /^en\b/i.test(s.lang.replace('_', '-'))), brits = engels.filter((s) => /gb/i.test(s.lang));
    return brits.find((s) => s.localService) ?? engels.find((s) => s.localService) ?? brits[0] ?? engels[0] ?? null;
  }
  // Heeft dit apparaat alleen andere stemmen? Dan laten we de knoppen weg. Een Nederlandse stem leest Engels verkeerd voor.
  const kijkStem = () => vak.classList.toggle('dgeenstem', !praat || (praat.getVoices().length > 0 && !stem()));
  function stopLezen() { if (leest) { leest.knop.classList.remove('bezig'); leest = null; } praat?.cancel(); }
  function leesVoor(tekst, knop) {
    const zelfde = leest?.knop === knop;
    stopOpname?.(); stopLezen();
    if (zelfde) return;
    const zin = new SpeechSynthesisUtterance(tekst), s = stem();
    if (s) zin.voice = s;
    zin.lang = s?.lang ?? 'en-GB'; zin.rate = 0.88;
    zin.onend = zin.onerror = () => { if (leest?.zin === zin) { leest = null; knop.classList.remove('bezig'); } };
    leest = { knop, zin }; knop.classList.add('bezig');
    praat.speak(zin);
  }
  function luisterknop(tekst, naam = '') {
    const knop = maak('button', { type: 'button', class: 'dluister', 'aria-label': `Luister: ${tekst}`, title: 'Luister' }, icoon('luisteren'), ...(naam ? [naam] : []));
    knop.addEventListener('click', () => leesVoor(tekst, knop));
    return knop;
  }


  // ==================== JEZELF OPNEMEN ====================
  // De opname blijft in het geheugen van je browser. Ga je naar de volgende zin, dan is hij weg.

  const kanOpnemen = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && window.AudioContext);
  const LANGST = 30;   // seconden
  let stopOpname = null, geluid = null;
  function maakOpnemer() {
    const knop = maak('button', { type: 'button', class: 'knop lijn' }), terug = maak('button', { type: 'button', class: 'knop lijn', hidden: '' }, icoon('luisteren'), 'Luister naar jezelf');
    const stand = maak('p', { class: 'dstand', role: 'status' });
    let opname = null, speelt = null, bezig = false;
    const zet = (tekst, aan = false) => { knop.replaceChildren(icoon(aan ? 'stop' : 'microfoon'), tekst); knop.classList.toggle('dopname', aan); };
    const stil = () => { speelt?.stop(); speelt = null; };

    async function neemOp() {
      if (bezig) return;
      bezig = true; stopLezen(); stil(); stand.textContent = '';
      try {
        const microfoon = await navigator.mediaDevices.getUserMedia({ audio: true });
        const dichtdoen = () => { for (const spoor of microfoon.getTracks()) spoor.stop(); };
        if (!knop.isConnected) { dichtdoen(); return; }   // je bent al ergens anders
        const band = new MediaRecorder(microfoon), stukjes = [];
        const klok = setTimeout(() => stopOpname?.(), LANGST * 1000);
        band.addEventListener('dataavailable', (gebeurtenis) => stukjes.push(gebeurtenis.data));
        band.addEventListener('stop', async () => {
          clearTimeout(klok); dichtdoen(); stopOpname = null; bezig = false; zet('Neem opnieuw op');
          try {
            geluid ??= new AudioContext();
            opname = await geluid.decodeAudioData(await new Blob(stukjes, { type: band.mimeType }).arrayBuffer());
            terug.hidden = false; stand.textContent = 'Klaar. Luister naar jezelf.';
          } catch { stand.textContent = 'De opname is niet gelukt. Probeer het nog een keer.'; }
        });
        stopOpname = () => { if (band.state !== 'inactive') band.stop(); };
        band.start(); zet('Stop de opname', true); stand.textContent = 'Je wordt opgenomen. Zeg je zin.';
      } catch {
        bezig = false; stand.textContent = 'De microfoon doet het niet, of je hebt geen toestemming gegeven. Dat geeft niet. Zeg je zin gewoon hardop.';
      }
    }
    knop.addEventListener('click', () => (stopOpname ? stopOpname() : neemOp()));
    terug.addEventListener('click', async () => {
      stopLezen(); stil(); await geluid.resume();
      speelt = geluid.createBufferSource(); speelt.buffer = opname; speelt.connect(geluid.destination); speelt.start();
    });
    zet('Neem jezelf op');
    return { knoppen: [knop, terug], stand, sluit: () => { stopOpname?.(); stil(); } };
  }


  // ==================== HET DORP ====================

  function toonDorp(overzicht) {
    const plekken = Taaldorp.allePlekken(overzicht), telling = maak('p', { class: 'dtelling' }), stempels = maak('ul', { class: 'dstempels' });
    const wis = maak('button', { type: 'button', class: 'link' }, 'Wis mijn stempels');

    const maakHuis = (plek) => maak('li', {}, maak('a', { class: 'dhuis', href: naarPlek(plek.id) },
      maak('span', { class: 'dscene' }, tekening(plek.id)),
      maak('span', { class: 'dnaam' },
        maak('span', { class: 'dnr' }, `${plek.nr}`),
        maak('span', {}, en('b', plek.en), maak('span', { class: 'zacht' }, plek.nl)),
        ...(heeftStempel(plek.id) ? [maak('span', { class: 'dklaar' }, icoon('vink'), 'Klaar')] : []))));

    const maakStraat = (straat) => maak('section', { class: `dstraat d-${straat.id}`, id: straat.id, 'aria-labelledby': `kop-${straat.id}` },
      maak('div', { class: 'dstraatkop' }, en('h2', straat.naam, { class: 'dbord', id: `kop-${straat.id}` }), maak('p', {}, straat.nl)),
      maak('ul', { class: 'dhuizen' }, ...straat.plekken.map(maakHuis),
        // De laatste straat heeft drie plekken. Daar staat ook het gemeentehuis, met je paspoort.
        ...(straat.plekken.length < 4 ? [maak('li', {}, maak('a', { class: 'dhuis', href: '#paspoort' },
          maak('span', { class: 'dscene' }, tekening('townhall')),
          maak('span', { class: 'dnaam' }, maak('span', { class: 'dnr' }, icoon('paspoort')), maak('span', {}, en('b', 'Town Hall'), maak('span', { class: 'zacht' }, 'Hier ligt je paspoort')))))] : [])));

    function vulPaspoort() {
      const aantal = plekken.filter((plek) => heeftStempel(plek.id)).length;
      telling.textContent = aantal === plekken.length ? `Je hebt alle ${aantal} stempels. Knap gedaan!` : `Je hebt ${aantal} van de ${plekken.length} stempels.`;
      wis.hidden = Object.keys(gedaan).length === 0;
      stempels.replaceChildren(...plekken.map((plek) => {
        const vol = heeftStempel(plek.id), half = NODIG.some((stap) => klaarMet(plek.id, stap));
        return maak('li', {}, maak('a', { class: `dstempel${vol ? ' vol' : ''}`, href: naarPlek(plek.id) },
          maak('span', { class: 'drond' }, tekening(plek.id, { loading: 'lazy' })), en('b', plek.en), maak('span', { class: 'zacht' }, vol ? 'Stempel verdiend' : half ? 'Je bent al bezig' : 'Nog geen stempel')));
      }));
    }
    wis.addEventListener('click', () => {
      if (!confirm('Wil je al je stempels in deze browser wissen?')) return;
      gedaan = {}; bewaar(); toonDorp(overzicht); document.getElementById('paspoort').focus();
    });
    vulPaspoort();

    vak.replaceChildren(
      maak('div', { class: 'dwelkom' },
        maak('div', {},
          maak('h1', {}, 'Taaldorp'), en('p', 'English in Real Life', { class: 'donder' }),
          maak('p', {}, 'Loop door het dorp en oefen echte gesprekken in het Engels. Je praat met een agent, een ober, een dokter en nog veel meer mensen.'),
          maak('ol', { class: 'dzo' }, ...['Kies een plek', 'Oefen het gesprek', 'Praat zelf', 'Verdien een stempel'].map((tekst) => maak('li', {}, tekst)))),
        maak('div', { class: 'duitzicht', 'aria-hidden': 'true' }, ...['hotel', 'phone', 'food'].map((id) => tekening(id)))),
      ...overzicht.straten.map(maakStraat),
      maak('section', { class: 'kaart dpaspoort', id: 'paspoort', tabindex: '-1', 'aria-labelledby': 'kop-paspoort' },
        maak('div', { class: 'dpaspoortkop' }, tekening('townhall'), maak('div', {}, maak('h2', { id: 'kop-paspoort' }, 'Mijn paspoort'), telling, maak('p', { class: 'zacht' }, 'Je krijgt een stempel als je stap 2 en stap 3 van een plek hebt gedaan.'))),
        stempels,
        maak('p', { class: 'dbewaar zacht' }, 'Je stempels staan alleen in deze browser, op dit apparaat. ', wis)));
    // Kwam je binnen met #paspoort? Die plek bestaat pas nu.
    if (location.hash === '#paspoort') document.getElementById('paspoort').scrollIntoView();
  }


  // ==================== EEN PLEK ====================

  const STAPPEN = [['voorbereiden', 'Voorbereiden'], ['gesprek', 'Het gesprek'], ['praten', 'Zelf praten'], ['samen', 'Samen spelen']];

  // Een tekstballon in het gesprek. Je kunt hem laten voorlezen en vertalen.
  function maakBallon(plek, les, tekst, nl, ik = false) {
    const vertaling = maak('p', { class: 'dvertaling', hidden: '' }, nl);
    const vertaal = maak('button', { type: 'button', class: 'dvertaal', 'aria-expanded': 'false' }, 'Vertaal');
    vertaal.addEventListener('click', () => { vertaling.hidden = !vertaling.hidden; vertaal.setAttribute('aria-expanded', !vertaling.hidden); vertaal.textContent = vertaling.hidden ? 'Vertaal' : 'Verberg'; });
    return maak('li', { class: `dbeurt${ik ? ' ik' : ''}` }, ...(ik ? [] : [mens(plek.id)]),
      maak('div', { class: 'dballon' }, maak('p', { class: 'dwie' }, ik ? 'Jij' : les.wie), en('p', tekst, { class: 'dzin' }), vertaling, maak('div', { class: 'dballonknoppen' }, luisterknop(tekst, 'Luister'), vertaal)));
  }

  // Het kaartje met informatie staat naast het gesprek. Op een telefoon klap je het open.
  const breed = matchMedia('(min-width: 48rem)');
  const maakNaast = (les) => maak('details', { class: 'dnaast', ...(breed.matches && { open: '' }) },
    maak('summary', {}, icoon('zoek'), maak('span', {}, en('b', les.kaart.titel), maak('span', {}, les.kaart.nl)), icoon('omlaag')), maakInfo(les.kaart));

  const husselen = (rij) => { const uit = [...rij]; for (let i = uit.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [uit[i], uit[j]] = [uit[j], uit[i]]; } return uit; };
  const maakKnop = (tekst, doe, lijn = false, ...voor) => { const knop = maak('button', { type: 'button', class: `knop${lijn ? ' lijn' : ''}` }, ...voor, tekst); knop.addEventListener('click', doe); return knop; };

  // Zet iets nieuws in beeld en ga er met de Tab-toets verder
  function naarNieuw(element) {
    element.setAttribute('tabindex', '-1'); element.focus({ preventScroll: true });
    element.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function toonPlek(overzicht, plek, les) {
    const plekken = Taaldorp.allePlekken(overzicht), volgende = plekken[plek.nr % plekken.length];
    const inhoudVan = {}, knoppen = {};
    let sluitOpnemer = null;

    // ---------- Stap 1: voorbereiden ----------
    inhoudVan.voorbereiden = () => [
      maak('div', { class: 'dtwee' },
        maak('section', { class: 'kaart' }, maak('h3', {}, 'Jouw situatie'), maak('p', { class: 'dgroot' }, les.situatie), maak('p', { class: 'dmetwie' }, mens(plek.id), maak('span', {}, 'Je praat met ', maak('b', {}, les.wie), `, ${les.werk}.`))),
        maak('section', { class: 'kaart dinfovak' }, en('h3', les.kaart.titel), maak('p', { class: 'zacht' }, les.kaart.nl), maakInfo(les.kaart))),
      maak('section', { class: 'kaart' }, maak('h3', {}, 'Woorden'), maak('p', { class: 'zacht' }, 'Lees de woorden en zeg ze hardop.'),
        maak('ul', { class: 'dwoorden' }, ...les.woorden.map(([engels, nl]) => maak('li', {}, luisterknop(engels), maak('span', {}, en('b', engels), maak('span', { class: 'zacht' }, nl)))))),
      maak('section', { class: 'kaart' }, maak('h3', {}, 'Zinnen die je straks nodig hebt'),
        maak('ul', { class: 'dzinnen' }, ...les.gesprek.map((beurt) => maak('li', {}, luisterknop(beurt.goed), maak('span', {}, en('b', beurt.goed), maak('span', { class: 'zacht' }, beurt.goedNl)))))),
      maak('p', {}, maakKnop('Begin met het gesprek', () => toon('gesprek'))),
    ];

    // ---------- Stap 2: het gesprek ----------
    inhoudVan.gesprek = () => {
      const chat = maak('ol', { class: 'dchat' }), keuze = maak('div', { class: 'dkeuze' }), stand = maak('p', { class: 'dvoortgang' });
      let nr = 0, inEenKeer = 0;

      function beurt() {
        const nu = les.gesprek[nr]; let foutjes = 0;
        chat.append(maakBallon(plek, les, nu.zegt, nu.zegtNl));
        stand.textContent = `Zin ${nr + 1} van ${les.gesprek.length}`;
        const uitleg = maak('p', { class: 'duitleg', role: 'status' });
        const rij = husselen([{ zin: nu.goed, goed: true }, ...nu.fout]).map((optie) => {
          const knop = en('button', optie.zin, { type: 'button', class: 'doptie' });
          knop.addEventListener('click', () => {
            if (knop.classList.contains('mis')) return;
            if (!optie.goed) {
              foutjes += 1; knop.classList.add('mis'); knop.setAttribute('aria-disabled', 'true');
              uitleg.replaceChildren(maak('b', {}, 'Dit past niet. '), optie.uitleg);
              return;
            }
            if (!foutjes) inEenKeer += 1;
            chat.append(maakBallon(plek, les, nu.goed, nu.goedNl, true)); nr += 1;
            if (nr < les.gesprek.length) { beurt(); naarNieuw(keuze.firstElementChild); } else einde();
          });
          return maak('li', {}, knop);
        });
        keuze.replaceChildren(maak('div', { class: 'dtaak' }, maak('p', { class: 'dbeurtkop' }, nr ? 'Goed! Nu weer jij' : 'Nu ben jij'), maak('p', { class: 'dgroot' }, nu.taak)), maak('ul', { class: 'dopties', 'aria-label': 'Wat zeg je?' }, ...rij), uitleg);
      }
      function einde() {
        chat.append(maakBallon(plek, les, les.slot, les.slotNl)); zetKlaar(plek.id, 'gesprek'); stand.textContent = 'Gesprek klaar'; vink();
        keuze.replaceChildren(maak('div', { class: 'deinde' }, maak('h3', {}, 'Goed gedaan!'), maak('p', {}, `Je had ${inEenKeer} van de ${les.gesprek.length} zinnen in één keer goed.`),
          maak('div', { class: 'knoppen' }, maakKnop('Verder: zelf praten', () => toon('praten')), maakKnop('Doe het nog een keer', () => toon('gesprek'), true))));
        naarNieuw(keuze.firstElementChild);
      }
      beurt();
      return [maak('p', { class: 'dintro' }, 'Lees wat ', maak('b', {}, les.wie), ' zegt. Kies daarna wat jij zegt.'), maak('div', { class: 'dgesprek' }, maakNaast(les), maak('div', { class: 'dpraat' }, chat, keuze, stand))];
    };

    // ---------- Stap 3: zelf praten ----------
    inhoudVan.praten = () => {
      const chat = maak('ol', { class: 'dchat' }), keuze = maak('div', { class: 'dkeuze' }), stand = maak('p', { class: 'dvoortgang' });
      let nr = 0;

      function beurt() {
        sluitOpnemer?.();
        const nu = les.gesprek[nr], opnemer = kanOpnemen ? maakOpnemer() : null; sluitOpnemer = opnemer?.sluit ?? null;
        chat.append(maakBallon(plek, les, nu.zegt, nu.zegtNl));
        stand.textContent = `Zin ${nr + 1} van ${les.gesprek.length}`;
        const hulp = maak('p', { class: 'dhulp', hidden: '' }, 'Begin zo: ', en('b', nu.begin)), voorbeeld = maak('div', { class: 'dvoorbeeld', hidden: '' });
        const hulpknop = maakKnop('Help me op weg', () => { hulp.hidden = false; hulpknop.hidden = true; }, true);
        const gezegd = maakKnop('Ik heb het gezegd', () => {
          opnemer?.sluit(); hulp.hidden = hulpknop.hidden = gezegd.hidden = true; voorbeeld.hidden = false;
          voorbeeld.append(maak('p', { class: 'dbeurtkop' }, 'Zo kan het'), en('p', nu.goed, { class: 'dzin' }), maak('p', { class: 'zacht' }, nu.goedNl), maak('p', {}, 'Zei jij het een beetje anders? Dat mag, als het maar past.'),
            maak('div', { class: 'knoppen' }, maakKnop(nr + 1 < les.gesprek.length ? 'Volgende zin' : 'Klaar', verder), luisterknop(nu.goed, 'Luister')));
          naarNieuw(voorbeeld);
        });
        keuze.replaceChildren(maak('div', { class: 'dtaak' }, maak('p', { class: 'dbeurtkop' }, 'Zeg het hardop in het Engels'), maak('p', { class: 'dgroot' }, nu.taak)),
          hulp, maak('div', { class: 'knoppen' }, gezegd, hulpknop, ...(opnemer?.knoppen ?? [])), ...(opnemer ? [opnemer.stand] : []), voorbeeld);
      }
      function verder() {
        chat.append(maakBallon(plek, les, les.gesprek[nr].goed, les.gesprek[nr].goedNl, true)); nr += 1;
        if (nr < les.gesprek.length) { beurt(); naarNieuw(keuze.firstElementChild); return; }
        sluitOpnemer?.(); sluitOpnemer = null;
        chat.append(maakBallon(plek, les, les.slot, les.slotNl)); zetKlaar(plek.id, 'praten'); stand.textContent = 'Klaar met praten'; vink();
        const stempel = heeftStempel(plek.id);
        keuze.replaceChildren(maak('div', { class: 'deinde' },
          ...(stempel ? [maak('div', { class: 'dstempel vol groot', 'aria-hidden': 'true' }, maak('span', { class: 'drond' }, tekening(plek.id)))] : []),
          maak('h3', {}, stempel ? 'Je hebt een stempel verdiend!' : 'Goed gepraat!'),
          maak('p', {}, stempel ? 'Hij staat in je paspoort. Doe je het gesprek ook met een klasgenoot?' : 'Doe ook stap 2, het gesprek. Dan krijg je een stempel.'),
          maak('div', { class: 'knoppen' }, stempel ? maakKnop('Verder: samen spelen', () => toon('samen')) : maakKnop('Naar het gesprek', () => toon('gesprek')), maak('a', { class: 'knop lijn', href: `${hier}#paspoort` }, 'Bekijk mijn paspoort'))));
        naarNieuw(keuze.firstElementChild);
      }
      beurt();
      return [maak('p', { class: 'dintro' }, 'Zeg de zin eerst zelf hardop. Daarna zie je een voorbeeld.', ...(kanOpnemen ? [' Je mag jezelf ook opnemen. De opname blijft op dit apparaat en wordt niet bewaard.'] : [])),
        maak('div', { class: 'dgesprek' }, maakNaast(les), maak('div', { class: 'dpraat' }, chat, keuze, stand))];
    };

    // ---------- Stap 4: samen spelen ----------
    inhoudVan.samen = () => {
      const kaarten = maakRolkaarten(plek, les), schakel = maak('div', { class: 'schakel dwelke', role: 'group', 'aria-label': 'Welke kaart wil je zien?' });
      const kies = (welke) => { for (const knop of schakel.children) knop.setAttribute('aria-pressed', knop.value === welke); for (const kaart of kaarten) kaart.hidden = Boolean(welke) && kaart.dataset.rol !== welke; };
      for (const [waarde, naam] of [['', 'Allebei'], ['a', 'Alleen rol A'], ['b', 'Alleen rol B']]) { const knop = maak('button', { type: 'button', value: waarde }, naam); knop.addEventListener('click', () => kies(waarde)); schakel.append(knop); }
      kies('');
      return [maak('p', { class: 'dintro' }, 'Speel het gesprek met een klasgenoot. Kies ieder een rol. Klaar? Wissel dan van rol en doe ook de extra opdracht.'),
        maak('div', { class: 'dbalk' }, schakel, maakKnop('Print de kaarten', () => window.print(), true, icoon('print'))),
        maak('div', { class: 'drolkaarten' }, ...kaarten),
        maak('div', { class: 'knoppen dnaprint' }, maak('a', { class: 'knop', href: naarPlek(volgende.id) }, 'Volgende plek: ', en('span', volgende.en)), maak('a', { class: 'knop lijn', href: hier }, 'Terug naar het dorp'))];
    };

    // ---------- De stappen ----------
    const stap = maak('div', { class: 'dstap' }), kopStap = maak('h2', { tabindex: '-1' });
    const vink = () => { for (const [id] of STAPPEN) knoppen[id].classList.toggle('klaar', klaarMet(plek.id, id)); };
    function toon(id, metFocus = true) {
      stopLezen(); sluitOpnemer?.(); sluitOpnemer = null;
      for (const [naam] of STAPPEN) if (naam === id) knoppen[naam].setAttribute('aria-current', 'step'); else knoppen[naam].removeAttribute('aria-current');
      kopStap.textContent = STAPPEN.find(([naam]) => naam === id)[1];
      stap.replaceChildren(kopStap, ...inhoudVan[id]()); stap.dataset.stap = id;
      history.replaceState(null, '', `${location.search}#${id}`);   // zo kan een docent ook naar één stap linken
      if (metFocus) { kopStap.focus({ preventScroll: true }); balk.scrollIntoView({ block: 'start' }); }
    }
    const balk = maak('nav', { class: 'dstappen', 'aria-label': 'Stappen' }, maak('ol', {}, ...STAPPEN.map(([id, naam], i) => {
      knoppen[id] = maak('button', { type: 'button' }, maak('span', { class: 'dstapnr' }, maak('span', {}, `${i + 1}`), icoon('vink')), maak('span', {}, naam));
      knoppen[id].addEventListener('click', () => toon(id));
      return maak('li', {}, knoppen[id]);
    })));

    document.title = `${plek.en} - Taaldorp - English Hub`;
    vak.replaceChildren(
      maak('a', { class: 'link dterug', href: hier }, icoon('pijl'), 'Terug naar het dorp'),
      maak('div', { class: `dplekkop d-${plek.straat.id}` }, maak('span', { class: 'dscene' }, tekening(plek.id)),
        maak('div', {}, maak('p', { class: 'dplekregel' }, maak('span', { class: 'dbord', lang: 'en' }, plek.straat.naam), maak('span', {}, `Plek ${plek.nr} van ${plekken.length}`), maak('span', {}, `Niveau ${les.niveau}`)), en('h1', plek.en), maak('p', { class: 'dgroot' }, plek.nl))),
      balk, stap);
    vink();
    const gevraagd = location.hash.slice(1);
    toon(STAPPEN.some(([id]) => id === gevraagd) ? gevraagd : 'voorbereiden', false);
  }


  // ==================== START ====================

  async function start(overzicht) {
    const id = new URLSearchParams(location.search).get('plek');
    if (!id) toonDorp(overzicht);
    else {
      const plek = Taaldorp.allePlekken(overzicht).find((p) => p.id === id);
      if (!plek) return toonMelding('Deze plek is er niet', 'Misschien klopt de link niet helemaal. Kies zelf een plek in het dorp.', hier, 'Naar het dorp');
      toonPlek(overzicht, plek, await Taaldorp.haalPlek(id));
    }
    kijkStem(); praat?.addEventListener?.('voiceschanged', kijkStem);
  }
  addEventListener('pagehide', () => { stopLezen(); stopOpname?.(); });
  // Kom je terug met de knop Vorige? Dan kloppen de stempels ook.
  addEventListener('pageshow', (gebeurtenis) => { if (gebeurtenis.persisted) location.reload(); });
  begin(start, Taaldorp.LIJST);
})();
