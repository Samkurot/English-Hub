'use strict';

// English Hub: een leesles op papier.
// Deze pagina leest hetzelfde JSON-bestand als de les op het scherm. Zo staat er altijd hetzelfde op.
// De browser maakt er een pdf van. Die staat in de map teksten, bijvoorbeeld teksten/uk/windrush-day/b1-les.pdf.

let les, thema, land, fotos;

const NAMEN = {
  nl: { vooraf: 'Voordat je gaat lezen', daarna: 'Na het lezen', mening: 'Wat vind jij?', hulp: 'Deze zinnen kunnen je helpen:', totaal: 'Totaal' },
  en: { vooraf: 'Before you read', daarna: 'After reading', mening: 'What do you think?', hulp: 'You can use these phrases:', totaal: 'Total' },
};

const lijnen = (aantal) => maak('div', { class: 'lijnen' }, ...Array.from({ length: aantal }, () => maak('i')));
const hokje = () => maak('span', { class: 'hokje' });
const kortVak = () => maak('span', { class: 'kortvak' });
const letter = (i) => maak('span', { class: 'letter' }, LETTERS[i]);

// Een plek in de tekst waar je zelf iets schrijft
const schrijfgat = (deel) => (n) => maak('span', { class: `schrijfgat ${deel.soort === 'zinnen' ? 'klein' : ''}`.trim() }, maak('b', {}, `${deel.vragen[n - 1].nr}`), maak('i'));


// ==================== DE BOVENKANT ====================

function maakKop(soort) {
  const naam = maak('div', { class: 'naamregel' }, ...['Naam', 'Klas', 'Datum'].map((woord) => maak('span', { class: woord.toLowerCase() }, woord, maak('i'))));
  return maak('header', {},
    maak('div', { class: 'boven' },
      maak('span', { class: 'merk' }, maak('img', { src: 'icoon.svg', alt: '', width: 30, height: 30 }), 'English Hub'),
      ...(soort === 'antwoorden' ? [maak('span', { class: 'docent' }, 'Voor de docent')] : soort === 'tekst' ? [] : [naam])),
    maak('p', { class: 'plek' }, maak('span', { class: 'niveau' }, les.niveau.toUpperCase()), maak('span', { lang: 'en' }, `Reading · ${thema.titel} · ${land.naam}`)),
    maak('h1', {}, ...(soort === 'antwoorden' ? ['Antwoorden: '] : []), maak('span', { lang: 'en' }, les.titel)));
}


// ==================== VOOR HET LEZEN ====================

function maakVoor() {
  const vormen = {
    denk: () => [maakFoto(fotos[les.teksten.main.foto], les.teksten.main.foto, 'eager'), lijnen(2)],
    koppel: ({ paren }) => {
      const betekenissen = paren.map((paar) => paar[1]).sort((a, b) => a.localeCompare(b));
      return [maak('div', { class: 'paren' },
        maak('ol', { lang: 'en' }, ...paren.map(([woord]) => maak('li', {}, kortVak(), maak('b', {}, woord)))),
        maak('ul', { lang: les.uitlegtaal }, ...betekenissen.map((betekenis, i) => maak('li', {}, letter(i), betekenis))))];
    },
    voorspel: ({ opties }) => [maak('ul', { class: 'hokjes', lang: les.taal }, ...opties.map((optie) => maak('li', {}, hokje(), optie)))],
    stelling: ({ opties }) => [maak('ul', { class: 'hokjes naast', lang: les.taal }, ...opties.map((optie) => maak('li', {}, hokje(), optie))), lijnen(1)],
  };
  return maak('section', { class: 'groep', lang: les.taal },
    maak('h2', {}, NAMEN[les.taal].vooraf),
    ...les.voor.map((opdracht, i) => maak('div', { class: `vooraf ${opdracht.soort}` },
      maak('h3', {}, `${i + 1}. ${opdracht.kop}`),
      maak('p', {}, opdracht.tekst),
      ...vormen[opdracht.soort](opdracht))));
}


// ==================== DE OPDRACHTEN ====================

function maakVragen(deel) {
  const rij = (vraag, ...inhoudVraag) => maak('li', { class: 'vraag' }, maak('b', { class: 'nr' }, `${vraag.nr}`), maak('div', {}, ...inhoudVraag));
  const zin = (vraag) => maak('p', { lang: 'en' }, ...metOpmaak(vraag.vraag));
  const kort = (opties) => opties.every((optie) => optie.length < 32);

  if (deel.soort === 'gaten') {
    const opties = deel.vragen[0].opties ? [maak('ol', { class: 'gatopties', lang: 'en' }, ...deel.vragen.map((vraag) =>
      maak('li', {}, maak('b', {}, `${vraag.nr}`), ...vraag.opties.map((optie, i) => maak('span', {}, letter(i), optie)))))] : [];
    return [
      ...(deel.bank ? [maak('ul', { class: 'bank', lang: 'en' }, ...deel.bank.map((woord) => maak('li', {}, woord)))] : []),
      maakTekst(les.teksten[deel.tekst], les, { fotos, maakGat: schrijfgat(deel) }), ...opties];
  }
  if (deel.soort === 'zinnen') {
    return [
      maakTekst(les.teksten[deel.tekst], les, { fotos, maakGat: schrijfgat(deel) }),
      maak('ol', { class: 'zinnen', lang: 'en' }, ...deel.zinnen.map((z, i) => maak('li', {}, letter(i), z))),
      maak('p', { class: 'antwoordrij' }, ...deel.vragen.map((vraag) => maak('span', {}, maak('b', {}, `${vraag.nr}`), kortVak())))];
  }
  return [maak('ol', { class: `vragen ${deel.soort}` }, ...deel.vragen.map((vraag) => {
    if (deel.soort === 'kies') return rij(vraag, zin(vraag), maak('ul', { class: `opties ${kort(vraag.opties) ? 'twee' : ''}`.trim(), lang: 'en' }, ...vraag.opties.map((optie, i) => maak('li', {}, letter(i), maak('span', {}, optie)))));
    if (deel.soort === 'waar') return rij(vraag, zin(vraag), maak('span', { class: 'keus', lang: 'en' }, hokje(), 'True', hokje(), 'False'));
    if (deel.soort === 'typ') return rij(vraag, zin(vraag), lijnen(1));
    return rij(vraag, zin(vraag), kortVak());
  }))];
}

function maakDeel(deel, { metTekst }) {
  const tekst = les.teksten[deel.tekst];
  const eigen = ['gaten', 'zinnen'].includes(deel.soort);   // de tekst hoort bij de opdracht zelf
  const eerste = les.delen.find((d) => d.tekst === deel.tekst) === deel;
  const toonTekst = metTekst && eerste && !eigen;
  return [
    ...(toonTekst ? [maak('section', { class: 'groep tekstblad' }, maakTekst(tekst, les, { fotos }))] : []),
    maak('section', { class: `groep deel ${eigen ? 'eigen' : ''}`.trim() },
      maak('div', { class: 'deelkop', lang: les.taal }, maak('h2', {}, kopVan(deel, les)), maak('span', { class: 'score' }, maak('i'), ` / ${deel.vragen.length * deel.punt}`)),
      maak('p', { class: 'opdracht', lang: les.taal }, deel.opdracht, ...(eigen ? [] : [' ', maak('span', { class: 'bij', lang: 'en' }, `(${tekst.kop})`)])),
      maak('p', { class: 'tip', lang: les.taal }, maak('b', {}, 'Tip'), ' ', ...metTaal(deel.tip, les.taal)),
      ...maakVragen(deel))];
}

function maakNa() {
  const { vragen, hulp, taak } = les.na;
  return maak('section', { class: 'groep na', lang: les.taal },
    maak('h2', {}, NAMEN[les.taal].daarna),
    maak('h3', {}, NAMEN[les.taal].mening),
    maak('p', {}, NAMEN[les.taal].hulp),
    maak('ul', { class: 'bank', lang: 'en' }, ...hulp.map((zin) => maak('li', {}, zin))),
    ...vragen.map((vraag) => maak('div', { class: 'open' }, maak('p', { lang: 'en' }, maak('b', {}, vraag)), lijnen(3))),
    maak('div', { class: 'open' }, maak('h3', {}, taak.kop), maak('p', {}, taak.tekst), lijnen({ a1: 5, a2: 7, b1: 12, b2: 14 }[les.niveau])));
}


// ==================== DE ANTWOORDEN, VOOR DE DOCENT ====================

// "Goed." of "Correct." hoeft er hier niet voor: dat zie je al aan de letter
const zonderKop = (zin) => zin.replace(/^(Goed|Correct|Waar|Niet waar)\. /, '');

function maakAntwoord(deel, vraag) {
  const uitleg = (tekst) => maak('span', { lang: les.uitlegtaal }, ...metTaal(zonderKop(tekst), les.uitlegtaal));
  const waar = deel.soort === 'gaten' ? '' : deel.tekst === 'main' || deel.soort === 'zinnen' ? `alinea ${vraag.alinea}` : `tekst ${LETTERS[vraag.alinea - 1]}`;
  const vorm = les.teksten[deel.tekst].vorm;
  const regels = [];
  if (deel.soort === 'kies') {
    regels.push(maak('p', {}, maak('b', { lang: 'en' }, vraag.opties[vraag.goed]), maak('br'), uitleg(vraag.uitleg[vraag.goed])));
    regels.push(maak('ul', { class: 'fout' }, ...vraag.opties.map((_, i) => i).filter((i) => i !== vraag.goed).map((i) => maak('li', {}, maak('b', {}, `${LETTERS[i]} `), uitleg(vraag.uitleg[i])))));
  } else {
    if (deel.soort === 'zinnen') regels.push(maak('p', {}, maak('b', { lang: 'en' }, deel.zinnen[vraag.goed])));
    regels.push(maak('p', {}, uitleg(vraag.uitleg)));
  }
  if (vraag.plek && deel.soort !== 'gaten' && deel.soort !== 'zinnen') {
    // Staat het stukje tekst al in de uitleg? Dan noemen we alleen de plek.
    const citaat = vraag.plek.replaceAll('*', '');
    const alinea = vorm === 'poster' ? 'de tekst' : waar;
    const alGezegd = [vraag.uitleg].flat().some((zin) => zin.includes(citaat.replace(/[.!?]$/, '')));
    regels.push(maak('p', { class: 'waar' }, ...(alGezegd ? [`Zie ${alinea}.`] : [`In ${alinea}: `, maak('span', { lang: 'en' }, `“${citaat}”`)])));
  }
  const alle = Array.isArray(vraag.goed) ? vraag.goed.join(' / ') : goedAntwoord(deel, vraag);
  return maak('li', {}, maak('b', { class: 'nr' }, `${vraag.nr}`), maak('b', { class: `goed ${alle.length > 6 ? 'lang' : ''}`.trim(), lang: 'en' }, alle), maak('div', {}, ...regels));
}

function maakAntwoorden({ let_op: letOp }) {
  const koppel = les.voor.find((opdracht) => opdracht.soort === 'koppel');
  const betekenissen = koppel.paren.map((paar) => paar[1]).sort((a, b) => a.localeCompare(b));
  const voorspel = les.voor.find((opdracht) => opdracht.soort === 'voorspel');
  return [
    maak('section', { class: 'groep overzicht' },
      maak('div', {},
        maak('h2', {}, 'De punten'),
        maak('table', {}, maak('tbody', {},
          ...les.delen.map((deel) => maak('tr', {}, maak('td', { lang: les.taal }, kopVan(deel, les)), maak('td', {}, `vraag ${deel.vragen[0].nr} t/m ${deel.vragen.at(-1).nr}`), maak('td', {}, `${deel.vragen.length} × ${deel.punt} = ${telPunten(deel.vragen.length * deel.punt)}`))),
          maak('tr', {}, maak('td', {}, maak('b', {}, 'Totaal')), maak('td', {}, `${les.aantal} vragen`), maak('td', {}, maak('b', {}, telPunten(les.punten))))))),
      maak('div', {},
        maak('h2', {}, 'Goed om te weten'),
        maak('ul', { class: 'punten' }, ...letOp.map((regel) => maak('li', {}, regel))),
        ...(les.delen.some((deel) => deel.examen) ? [maak('p', {}, `${examenUitleg(les)} ${EXAMEN}`)] : []))),
    maak('section', { class: 'groep' },
      maak('h2', {}, 'Vooraf'),
      maak('p', {}, maak('b', {}, `Opdracht ${les.voor.indexOf(koppel) + 1}: `), ...koppel.paren.flatMap(([woord, betekenis], i) => [...(i ? [' · '] : []), maak('span', { lang: 'en' }, woord), ' = ', maak('b', {}, LETTERS[betekenissen.indexOf(betekenis)])])),
      maak('p', {}, maak('b', {}, `Opdracht ${les.voor.indexOf(voorspel) + 1}: `), maak('span', { lang: les.taal }, voorspel.terug)),
      maak('p', {}, 'Bij de andere opdrachten is geen goed of fout antwoord.')),
    ...les.delen.map((deel) => maak('section', { class: 'groep' },
      maak('h2', { lang: les.taal }, kopVan(deel, les)),
      maak('ol', { class: `antwoorden ${deel.soort}` }, ...deel.vragen.map((vraag) => maakAntwoord(deel, vraag))))),
    maak('section', { class: 'groep' },
      maak('h2', {}, 'Na het lezen'),
      maak('p', {}, 'Bij de vragen over je mening zijn veel antwoorden goed. Let op een duidelijke mening, een reden en een stukje uit de tekst.'),
      maak('h3', { lang: les.taal }, les.na.taak.kop),
      maak('p', {}, 'Een voorbeeld van een goed antwoord:'),
      maak('p', { class: 'voorbeeld', lang: 'en' }, les.na.taak.voorbeeld)),
  ];
}


// ==================== START ====================

begin(async (overzicht) => {
  ({ les, thema, land, fotos } = await haalLeesles(overzicht));
  const blad = new URLSearchParams(location.search).get('blad');
  document.body.className = blad;
  document.title = `${{ les: 'Hele les', tekst: 'Teksten', opdrachten: 'Opdrachten', antwoorden: 'Antwoorden' }[blad]}: ${les.titel} (${les.niveau.toUpperCase()})`;
  // Onderaan elke bladzijde staan de naam van de les en het nummer van de bladzijde
  document.head.append(maak('style', {}, `@page { @bottom-left { content: "English Hub · ${thema.titel} · ${les.niveau.toUpperCase()}"; } @bottom-right { content: ${blad === 'antwoorden' ? '"Voor de docent · " ' : ''}counter(page) " / " counter(pages); } }`));

  const teksten = Object.entries(les.teksten).filter(([naam]) => !les.delen.some((deel) => deel.tekst === naam && ['gaten', 'zinnen'].includes(deel.soort)));
  const totaal = maak('p', { class: 'totaal' }, maak('b', {}, NAMEN[les.taal].totaal), maak('i'), ` / ${les.punten}`);
  inhoud.replaceChildren(maakKop(blad), ...{
    les: () => [maakVoor(), ...les.delen.flatMap((deel) => maakDeel(deel, { metTekst: true })), totaal, maakNa()],
    tekst: () => teksten.map(([, tekst]) => maak('section', { class: 'groep tekstblad' }, maakTekst(tekst, les, { fotos }))),
    opdrachten: () => [...les.delen.flatMap((deel) => maakDeel(deel, { metTekst: false })), totaal, maakNa()],
    antwoorden: () => [],
  }[blad]());
  if (blad === 'antwoorden') inhoud.append(...maakAntwoorden(await haal(`teksten/${thema.land}/${thema.id}/bronnen.json`)));
  await document.fonts.ready;
  await Promise.all([...document.images].map((foto) => { foto.loading = 'eager'; return foto.decode(); }));
  document.body.dataset.klaar = 'ja';
}, 'teksten/overzicht.json');
