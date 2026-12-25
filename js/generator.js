'use strict';

// English Hub: de generator voor werkbladen (generator.html).
//
// Zo werken de bestanden samen:
//   js/puzzels.js         maakt de roosters, zoals de woordzoeker en het doolhof
//   js/werkbladmaker.js   kiest de vragen en maakt er een werkblad van
//   dit bestand           laat de knoppen werken, en zet het werkblad op het scherm en op papier
//   css/werkblad.css      zegt hoe het papier eruitziet
//
// De hulpjes maak(), alleLessen(), haal() en begin() komen uit js/hulp.js.
// De hulpjes pak(), uitAdres(), vulLessen() en bestandsnaam() komen uit js/hub.js.

const VERRASSING = { id: 'verras', naam: 'Verras mij', plaatje: 'sparkles' };
const MOOIE_LETTERS = 0.92;    // zijn de letters kleiner dan dit? Dan zetten we minder vragen op het blad
const KLEINE_LETTERS = 0.8;    // nog kleiner willen we ze niet hebben


// ==================== EEN VEL PAPIER ====================

// Zet een vel in een eigen doosje (een shadow root). Zo loopt de opmaak van de website er niet doorheen.
function maakPapier({ html }, opmaak) {
  const papier = maak('div', { class: 'papier' });
  papier.attachShadow({ mode: 'open' }).innerHTML = `<style>${opmaak}</style>${html}`;
  return papier;
}

// Steekt er ergens iets uit?
function allesPast(inhoud) {
  if (inhoud.scrollHeight > inhoud.clientHeight + 1 || inhoud.scrollWidth > inhoud.clientWidth + 10) return false;
  const rand = inhoud.getBoundingClientRect();
  for (const deel of inhoud.children) {
    const vak = deel.getBoundingClientRect();
    if (vak.bottom > rand.bottom + 1 || vak.right > rand.right + 9) return false;
  }
  // Kijk ook in de kleine vakjes, zoals die van het bordspel.
  for (const vakje of inhoud.querySelectorAll('.bord .vak, .steen, .steen p, .kaartje, .kaartje td, .doolhof td, .kaart, .fouten li, .verbind p, .mc li, .pil')) {
    if (!vakje.matches('td, .verbind p') && (vakje.scrollWidth > vakje.clientWidth + 1 || vakje.scrollHeight > vakje.clientHeight + 1)) return false;
    if (!vakje.matches('.vak, .steen p, .kaartje td, .doolhof td')) continue;
    const buiten = vakje.getBoundingClientRect();
    for (const deel of vakje.children) {
      if (deel.matches('small')) continue;   // het nummer in de hoek mag op de rand staan
      const binnen = deel.getBoundingClientRect();
      if (binnen.width && (binnen.left < buiten.left - 0.5 || binnen.right > buiten.right + 0.5 || binnen.top < buiten.top - 0.5 || binnen.bottom > buiten.bottom + 0.5)) return false;
    }
  }
  return true;
}

// Begint met grote letters en maakt ze steeds een beetje kleiner, tot alles op het vel past.
function maakPassend(papier) {
  const vel = papier.shadowRoot.querySelector('.vel'), inhoud = vel.querySelector('.inhoud');
  const isAntwoord = vel.classList.contains('antw');
  let grootte = isAntwoord ? 1.06 : 1.14;
  const zetLetters = () => inhoud.style.setProperty('--s', grootte.toFixed(2));

  zetLetters();
  while (!allesPast(inhoud) && grootte > 0.6) { grootte -= 0.02; zetLetters(); }
  do { grootte -= 0.01; zetLetters(); } while (!allesPast(inhoud) && grootte > 0.6);   // nog een klein beetje kleiner, zodat het op elke printer past

  const rektMee = inhoud.querySelector('.groei, .mc:not(.twee-k), .bouw, .doolhof, .domino, .bord, .bingo');
  if (!isAntwoord && !rektMee) inhoud.classList.add('los');   // verdeel de ruimte die over is
  return grootte;
}


// ==================== DE PAGINA ====================

async function startGenerator(overzicht) {
  const lessen = alleLessen(overzicht);
  const { SOORTEN, maakBasis, maakCode, leesCode, maakWerkblad, hoogsteRuimte } = Werkbladmaker;
  const opmaak = await (await fetch('css/werkblad.css')).text();

  const basis = maakBasis();   // het eerste stuk van alle codes, tot je de pagina opnieuw opent
  let nummer = 0;              // hoeveel werkbladen er al zijn gemaakt
  let laatste;                 // de soort van het laatste werkblad
  let les = lessen.find((l) => l.code === uitAdres('les')) ?? lessen[0];


  // ---------- Stap 1: het onderwerp ----------

  function toonLes() {
    pak('kies-niveau').value = les.niveau.id;
    vulLessen(pak('kies-les'), lessen.filter((l) => l.niveau === les.niveau));
    pak('kies-les').value = les.code;
    toonUitleg();
  }
  function toonUitleg() {
    pak('les-nl').textContent = les.nl;
    pak('les-voorbeeld').textContent = les.voorbeeld;
  }

  pak('kies-niveau').append(...overzicht.map((niveau) => maak('option', { value: niveau.id }, NIVEAUNAAM[niveau.id])));
  pak('kies-niveau').addEventListener('change', (gebeurtenis) => {
    les = lessen.find((l) => l.niveau.id === gebeurtenis.target.value);
    toonLes();
  });
  pak('kies-les').addEventListener('change', (gebeurtenis) => {
    les = lessen.find((l) => l.code === gebeurtenis.target.value);
    toonUitleg();
  });


  // ---------- Stap 2: de soort ----------

  pak('soorten').append(...[...SOORTEN, VERRASSING].map((soort) => maak('label', { class: 'soort' },
    maak('input', { type: 'radio', name: 'soort', value: soort.id }),
    maak('img', { src: `werkbladen/plaatjes/${soort.plaatje}.svg`, alt: '', width: 32, height: 32 }),
    maak('span', {}, soort.naam))));

  const kiesSoort = (id) => { pak('maker').elements.soort.value = id; };
  const gekozenSoort = () => pak('maker').elements.soort.value;

  // Verras mij: een andere soort dan de vorige keer
  function verras() {
    const over = SOORTEN.filter((soort) => soort.id !== laatste);
    return over[Math.floor(Math.random() * over.length)].id;
  }


  // ---------- Stap 3: het werkblad maken ----------

  const bewaard = new Map();   // elk lesbestand halen we maar één keer op
  async function haalLes() {
    if (!bewaard.has(les.code)) bewaard.set(les.code, await haal(`lessen/${les.code}.json`));
    return bewaard.get(les.code);
  }

  // Maakt een werkblad en meet of het past. Dat meten gebeurt op een plek die je niet ziet.
  function probeer(data, id, code) {
    let werkblad;
    try {
      werkblad = maakWerkblad({ les, data, id, code });
    } catch (fout) {
      console.info(`${les.code} ${id} ${code}: ${fout.message}`);   // te weinig korte zinnen: we proberen een andere code
      return null;
    }
    const papieren = werkblad.vellen.map((vel) => maakPapier(vel, opmaak));
    pak('meetplek').replaceChildren(...papieren);
    const letters = papieren.map(maakPassend);
    return {
      ...werkblad, papieren, code,
      past: Math.min(...letters) >= KLEINE_LETTERS,
      mooi: Math.min(...letters.filter((_, i) => werkblad.vellen[i].klasse === 'leerling')) >= MOOIE_LETTERS,
    };
  }

  // Zoekt een nieuw werkblad dat goed op papier past.
  // Zijn de zinnen lang? Dan krijgt het blad meer ruimte en minder vragen.
  function zoekNieuw(data, id) {
    for (let poging = 0; poging < 10; poging++) {
      nummer += 1;
      for (let ruimte = 0; ruimte <= hoogsteRuimte; ruimte++) {
        const werkblad = probeer(data, id, maakCode(basis, nummer, ruimte));
        if (werkblad?.past && (werkblad.mooi || ruimte === hoogsteRuimte)) return werkblad;
      }
    }
    throw new Error('Geen werkblad gevonden dat past');
  }

  // Maakt een nieuw werkblad, of haalt een oud werkblad terug met zijn code.
  async function maakEnToon(oudeCode) {
    const id = gekozenSoort() === VERRASSING.id ? verras() : gekozenSoort();
    pak('fout').textContent = '';
    try {
      const data = await haalLes();
      await Promise.all(['400 1em', '700 1em'].map((soort) => document.fonts.load(`${soort} "Atkinson Hyperlegible Next"`, 'A0')));   // eerst de letters, dan meten
      const werkblad = oudeCode ? probeer(data, id, oudeCode) : zoekNieuw(data, id);
      if (!werkblad) throw new Error('Deze code geeft geen werkblad');
      laatste = id;
      toon(werkblad);
      return true;
    } catch (fout) {
      console.error(fout);
      pak('fout').textContent = fout.dicht ?? (oudeCode
        ? 'Met deze code lukt het niet. Kijk of het onderwerp, de soort en de code kloppen.'
        : 'Het werkblad kon niet worden gemaakt. Controleer je internet en probeer het nog een keer.');
      return false;
    }
  }

  function toon({ soort, vellen, papieren, code }) {
    pak('vellen').replaceChildren(...papieren.map((papier, i) => maak('div', { class: `velvak ${vellen[i].klasse}` }, papier)));
    pak('nog-leeg').hidden = true;
    pak('uitslag').hidden = false;
    document.body.classList.add('met-werkblad');   // vanaf nu print je alleen het papier

    pak('blad-naam').textContent = soort.naam;
    pak('blad-les').textContent = les.titel;
    pak('blad-plek').textContent = `${les.niveau.naam}, les ${les.nummer}`;
    pak('blad-code').textContent = code;
    pak('print-antwoorden').hidden = !vellen.some((vel) => vel.klasse === 'antw');
    pak('melding').textContent = `Klaar: ${soort.naam}, code ${code}`;
    document.title = bestandsnaam(les, ` - ${soort.naam} ${code}`);   // zo heet het bestand als je het opslaat als PDF
    // Zet alles in het adres. Laad je de pagina opnieuw, dan staat hetzelfde werkblad er weer.
    history.replaceState(null, '', `?les=${les.code}&soort=${soort.id}&code=${code}`);
    pasSchaalAan();
  }

  // Het papier is altijd 210 millimeter breed. Op het scherm maken we het kleiner, zodat het in het vak past.
  function pasSchaalAan() {
    const vak = pak('vellen').firstElementChild;
    if (vak) pak('vellen').style.setProperty('--schaal', vak.clientWidth / vak.firstElementChild.offsetWidth);
  }
  new ResizeObserver(pasSchaalAan).observe(pak('vellen'));


  // ---------- Printen ----------

  async function print(welke) {
    const plaatjes = [...pak('vellen').querySelectorAll('.papier')].flatMap((papier) => [...papier.shadowRoot.querySelectorAll('img')]);
    await Promise.all(plaatjes.map((plaatje) => plaatje.decode().catch(() => {})));   // wacht tot alle plaatjes er zijn
    const titel = document.title;
    document.body.dataset.print = welke;   // css/generator.css verbergt de andere vellen
    if (welke === 'antw') document.title = `${titel} - antwoorden`;
    addEventListener('afterprint', () => {
      delete document.body.dataset.print;
      document.title = titel;
    }, { once: true });
    window.print();
  }
  pak('print-werkblad').addEventListener('click', () => print('leerling'));
  pak('print-antwoorden').addEventListener('click', () => print('antw'));


  // ---------- De knoppen om een werkblad te maken ----------

  pak('maker').addEventListener('submit', async (gebeurtenis) => {
    gebeurtenis.preventDefault();
    if (await maakEnToon()) pak('uitslag').scrollIntoView();
  });
  pak('nog-een').addEventListener('click', () => maakEnToon());

  pak('terughalen').addEventListener('submit', async (gebeurtenis) => {
    gebeurtenis.preventDefault();
    const gelezen = leesCode(pak('oude-code').value);
    const melding = (tekst) => { pak('code-fout').textContent = tekst; };
    if (!gelezen) return melding('Deze code klopt niet. Een code ziet er zo uit: B7K4R2M9-3');
    if (gekozenSoort() === VERRASSING.id) return melding('Kies eerst bovenaan welke soort werkblad het is.');
    melding('');
    if (await maakEnToon(maakCode(gelezen.basis, gelezen.nummer, gelezen.ruimte))) pak('uitslag').scrollIntoView();
  });


  // ---------- Begin ----------

  const uitCode = leesCode(uitAdres('code'));
  const soort = SOORTEN.find((s) => s.id === uitAdres('soort'));
  kiesSoort((soort ?? SOORTEN[0]).id);
  toonLes();
  if (uitCode && soort) await maakEnToon(maakCode(uitCode.basis, uitCode.nummer, uitCode.ruimte));   // de pagina is opnieuw geladen
}

begin(startGenerator);
