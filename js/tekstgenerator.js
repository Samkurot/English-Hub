'use strict';

// English Hub: de generator voor leesteksten (generator-tekst.html).
//
// Zo werken de bestanden samen:
//   teksten/generator/a1.json   de bouwstenen: zinnen, namen, plaatsen en vragen. Elk niveau heeft een eigen bestand.
//   js/tekstmaker.js            kiest uit de bouwstenen en maakt er een les van
//   dit bestand                 laat de knoppen werken en zet de tekst op de pagina
//   leesles.html                laat de les zien aan leerlingen, met dezelfde code
//   hulp/leesblad.html          maakt er een blad van om te printen
//
// De hulpjes maak(), icoon() en begin() komen uit js/hulp.js.
// De hulpjes pak(), uitAdres() en kopieerLink() komen uit js/hub.js.
// De hulpjes maakTekst(), kopVan() en goedAntwoord() komen uit js/leeshulp.js.

const VERRASSING = { id: '', nl: 'Verras mij', icoon: 'sparkles' };

// Hoe lang is een tekst ongeveer? Dit is gemeten over honderden teksten.
const LENGTE = { a1: 110, a2: 220, b1: 390, b2: 520 };

const BLADEN = [
  { id: 'les', naam: 'De hele les', kort: 'De tekst en alle vragen' },
  { id: 'tekst', naam: 'Alleen de tekst', kort: 'Om samen te lezen' },
  { id: 'opdrachten', naam: 'Alleen de vragen', kort: 'Met ruimte om te schrijven' },
  { id: 'antwoorden', naam: 'Antwoorden en uitleg', kort: 'Voor jou' },
];

function startTekstgenerator(eersteBouwstenen) {
  const { VORM, leesCode, maakLes, maakNieuw, haalBouwstenen } = Tekstmaker;
  const bewaard = new Map([[eersteBouwstenen.niveau, eersteBouwstenen]]);   // elk bestand halen we maar één keer op
  let vorige;   // het plan van de laatste tekst. De volgende keer kiezen we liever een ander plan.


  // ---------- Stap 1 en 2: het niveau en het onderwerp ----------

  const maakTegel = (naam, waarde, ...kinderen) => maak('label', { class: 'soort' }, maak('input', { type: 'radio', name: naam, value: waarde }), ...kinderen);

  pak('niveaus').append(...Object.keys(VORM).map((niveau) => {
    const { kies, waar, typ, woord, gaten } = VORM[niveau];
    return maakTegel('niveau', niveau, maak('b', {}, niveau.toUpperCase()), maak('span', {}, `ongeveer ${LENGTE[niveau]} woorden`), maak('span', {}, `${kies + waar + typ + woord + gaten} vragen`));
  }));
  pak('onderwerpen').append(...[...eersteBouwstenen.onderwerpen, VERRASSING].map((onderwerp) => maakTegel('onderwerp', onderwerp.id,
    maak('img', { src: `werkbladen/plaatjes/${onderwerp.icoon}.svg`, alt: '', width: 32, height: 32 }),
    maak('span', {}, onderwerp.nl))));

  const keuzes = pak('maker').elements;
  const kies = (niveau, onderwerp) => { keuzes.niveau.value = niveau; keuzes.onderwerp.value = onderwerp; };


  // ---------- Stap 3: de tekst maken ----------

  async function haalNiveau(niveau) {
    if (!bewaard.has(niveau)) bewaard.set(niveau, await haalBouwstenen(niveau));
    return bewaard.get(niveau);
  }

  async function maakEnToon() {
    pak('fout').textContent = '';
    try {
      const niveau = keuzes.niveau.value;
      toon(maakNieuw(await haalNiveau(niveau), niveau, keuzes.onderwerp.value, vorige));
      return true;
    } catch (fout) {
      console.error(fout);
      pak('fout').textContent = 'De tekst kon niet worden gemaakt. Controleer je internet en probeer het nog een keer.';
      return false;
    }
  }

  // Haalt een tekst terug met zijn code. Geeft een melding terug als dat niet lukt.
  async function haalTerug(gelezen) {
    let bouwstenen;
    try {
      bouwstenen = await haalNiveau(gelezen.niveau);
    } catch (fout) {
      console.error(fout);
      return 'De tekst kon niet worden geladen. Controleer je internet en probeer het nog een keer.';
    }
    try {
      const gemaakt = maakLes(bouwstenen, gelezen);
      kies(gelezen.niveau, gemaakt.plan.onderwerp);
      toon(gemaakt);
      return '';
    } catch (fout) {
      console.info(`${gelezen.plan} ${gelezen.zaad}: ${fout.message}`);
      return 'Bij deze code hoort geen tekst. Kijk of je de code goed hebt overgenomen.';
    }
  }

  function toon({ les, thema, code, plan }) {
    maakKlaar(les);
    vorige = plan.code;
    const adres = `leesles.html?tekst=${code}`;
    const { woorden, minuten } = thema.lessen[les.niveau];

    pak('nog-leeg').hidden = true;
    pak('uitslag').hidden = false;
    pak('tekst-titel').textContent = les.titel;
    pak('tekst-feiten').replaceChildren(`${les.niveau.toUpperCase()} · `, maak('span', { lang: les.taal }, thema.genre), ` · ${woorden} woorden · ${minuten} ${minuten === 1 ? 'minuut' : 'minuten'} lezen · ${les.aantal} vragen`);
    pak('tekst-code').textContent = code;
    pak('tekst-open').href = adres;
    pak('tekst').replaceChildren(maakTekst(les.teksten.main, les));
    pak('printlijst').replaceChildren(...BLADEN.map((blad) => maak('li', {}, maak('a', { href: `hulp/leesblad.html?tekst=${code}&blad=${blad.id}`, target: '_blank' },
      maak('span', {}, maak('b', {}, blad.naam), maak('span', {}, blad.kort)), icoon('print')))));
    pak('vragen').replaceChildren(...les.delen.map((deel) => maakAntwoorden(deel, les)));

    pak('melding').textContent = `Klaar: ${les.titel}, code ${code}`;
    document.title = `${les.titel} (${les.niveau.toUpperCase()}) - Tekstgenerator - English Hub`;
    // Zet de code in het adres. Laad je de pagina opnieuw, dan staat dezelfde tekst er weer.
    history.replaceState(null, '', `?code=${code}`);
  }

  // Een deel van de vragen, met het goede antwoord eronder. Je ziet het pas als je erop klikt.
  function maakAntwoorden(deel, les) {
    return maak('details', {},
      maak('summary', { lang: les.taal }, kopVan(deel, les)),
      maak('ol', { lang: 'en' }, ...deel.vragen.map((vraag) => maak('li', {},
        maak('b', {}, `${vraag.nr}`),
        maak('span', {}, ...(vraag.vraag ? [vraag.vraag] : []), maak('span', { class: 'goed' }, vraag.opties ? vraag.opties[vraag.goed] : goedAntwoord(deel, vraag)))))));
  }


  // ---------- De knoppen ----------

  pak('maker').addEventListener('submit', async (gebeurtenis) => {
    gebeurtenis.preventDefault();
    if (await maakEnToon()) pak('uitslag').scrollIntoView();
  });
  pak('nog-een').addEventListener('click', maakEnToon);
  pak('tekst-kopieer').addEventListener('click', () => kopieerLink({ adres: pak('tekst-open').getAttribute('href') }));

  pak('terughalen').addEventListener('submit', async (gebeurtenis) => {
    gebeurtenis.preventDefault();
    const gelezen = leesCode(pak('oude-code').value);
    pak('code-fout').textContent = gelezen ? await haalTerug(gelezen) : 'Deze code klopt niet. Een code ziet er zo uit: A2-R1-7KQ2M9';
    if (!pak('code-fout').textContent) pak('uitslag').scrollIntoView();
  });


  // ---------- Begin ----------

  const niveau = uitAdres('niveau') in VORM ? uitAdres('niveau') : 'a1';
  kies(niveau, eersteBouwstenen.onderwerpen.some((o) => o.id === uitAdres('onderwerp')) ? uitAdres('onderwerp') : '');
  const uitCode = leesCode(uitAdres('code'));
  if (uitCode) haalTerug(uitCode).then((melding) => { pak('fout').textContent = melding; });   // de pagina is opnieuw geladen
}

begin(startTekstgenerator, 'teksten/generator/a1.json');
