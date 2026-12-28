'use strict';

// English Hub: de luisterlessen op de openbare website.
//   luisteren.html                             de lijst met lessen
//   luisterles.html?les=bij-het-zwembad        één les
//
// Bij elke les horen drie bestanden in de map luisteren: de vragen (json), de opname (mp3) en het werkblad (pdf).
// De antwoorden en de luistertekst staan er niet bij. Wat daar staat, kan iedereen ophalen.
//
// Dit bestand zet de teksten op de pagina. De speler, het terugluisteren en de stappen zitten in js/luisterles.js.
// De hulpjes maak(), icoon(), haal() en begin() komen uit js/hulp.js.

const vak = (id) => document.getElementById(id);
const zet = (id, tekst) => { vak(id).textContent = tekst; };
const werkbladVan = (id) => `luisteren/${id}-werkblad.pdf`;
const naamVan = (titel) => `${titel} - werkblad.pdf`;   // zo heet het werkblad in je map Downloads
const maakFeiten = (les) => [
  maak('li', {}, les.niveau),
  maak('li', {}, les.voor),
  maak('li', {}, 'Opname van ', maak('strong', {}, les.opname), ' minuten'),
  maak('li', {}, `Les van ${les.minuten} minuten`),
];


// ==================== DE LIJST (luisteren.html) ====================

function startLuisterlijst({ lessen }) {
  vak('lessen').replaceChildren(...lessen.map((les) => maak('li', { class: 'kaart lkaart' },
    maak('div', { class: 'lkaartkop' }, maak('span', { class: 'vakje' }, icoon('luisteren')), maak('h2', {}, les.titel)),
    maak('p', {}, les.uitleg),
    maak('ul', { class: 'lfeiten' }, ...maakFeiten(les)),
    maak('div', { class: 'knoppen' },
      maak('a', { class: 'knop', href: `luisterles.html?les=${les.id}` }, 'Begin met luisteren', maak('span', { class: 'verborgen' }, `: ${les.titel}`), icoon('pijl')),
      maak('a', { class: 'link', href: werkbladVan(les.id), download: naamVan(les.titel) }, icoon('download'), 'Werkblad', maak('span', { class: 'verborgen' }, `: ${les.titel}, pdf`))))));
}


// ==================== EEN LES (luisterles.html) ====================

// Een vraag met keuzes, of een vraag waarbij je zelf een kort antwoord typt
function maakVraag({ nr, vraag, keuzes }) {
  const kop = [maak('span', { class: 'lnr' }, `${nr}`), maak('span', {}, vraag)];
  if (!keuzes) {
    return maak('li', { class: 'lvraag', 'data-nr': nr },
      maak('label', { class: 'lkort', for: `vraag-${nr}` }, ...kop),
      maak('input', { type: 'text', id: `vraag-${nr}`, maxlength: 80, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Kort antwoord' }));
  }
  return maak('li', { class: 'lvraag', 'data-nr': nr }, maak('fieldset', {},
    maak('legend', {}, ...kop),
    ...Object.entries(keuzes).map(([letter, tekst]) => maak('label', { class: 'wkeuze' },
      maak('input', { type: 'radio', name: `vraag-${nr}`, value: letter, autocomplete: 'off' }),
      maak('span', {}, maak('b', {}, letter), ' ', maak('span', { class: 'lkeuzetekst' }, tekst))))));
}

// Bij het nabespreken zie je je eigen antwoord terug, met een knop voor het goede stukje van de opname
const maakNabespreking = ({ nr, vraag, van, tot }) => maak('li', { class: 'lvraag lnabespreken' },
  maak('div', {},
    maak('p', { class: 'lkort' }, maak('span', { class: 'lnr' }, `${nr}`), maak('span', {}, vraag)),
    maak('p', { class: 'ljij', 'data-antwoord': nr, hidden: '' })),
  maak('button', { type: 'button', class: 'knop lijn klein', 'data-van': van, 'data-tot': tot, 'data-wat': `vraag ${nr}`, hidden: '' },
    icoon('luisteren'),
    maak('span', { class: 'lstuktekst' }, 'Luister dit stukje terug'),
    maak('span', { class: 'verborgen' }, `: vraag ${nr}`)));

async function startLuisterles({ lessen }) {
  const gevraagd = new URLSearchParams(location.search).get('les'), id = lessen.find((l) => l.id === gevraagd)?.id;
  if (!id) return toonMelding('Deze luisterles is er niet', 'Kies een andere les in de lijst.', NAAR.luisteren, 'Naar alle luisterlessen');
  const les = await haal(`luisteren/${id}.json`);

  zetWegTerug(`listening/${id}`, 'luisteren.html');
  document.title = `${les.titel} - luisterles ${les.niveau} - English Hub`;
  zet('les-titel', les.titel);
  zet('les-doel', les.doel);
  zet('les-vooraf', les.vooraf);
  zet('les-stemmen', les.stemmen.replace(/^Verschillende/, 'verschillende'));
  vak('les-feiten').replaceChildren(...maakFeiten(les));
  vak('les-werkblad').href = werkbladVan(id);
  vak('les-werkblad').download = naamVan(les.titel);
  vak('les-opname').src = `luisteren/${id}.mp3`;

  les.rondes.forEach((ronde, i) => {
    zet(`ronde-${i + 1}-opdracht`, ronde.opdracht);
    vak(`ronde-${i + 1}-vragen`).replaceChildren(...les.vragen.filter((v) => ronde.vragen.includes(v.nr)).map(maakVraag));
  });
  vak('nabespreken').replaceChildren(...les.vragen.map(maakNabespreking));
  for (const deel of ['titel', 'basis', 'hulp', 'extra', 'slotvraag', 'terugblik']) zet(`na-${deel}`, les.na[deel]);
  vak('luisterles').hidden = false;

  // Alles staat klaar. Nu pas mag de speler beginnen, want die zoekt de vragen op de pagina.
  document.head.append(maak('script', { src: 'js/luisterles.js' }));
}

begin(vak('luisterles') ? startLuisterles : startLuisterlijst, 'luisteren/overzicht.json');
