'use strict';

// English Hub: het taaldorp voor docenten (taaldorp-docent.html).
// Je kiest de plekken en wat je wilt printen. Onderaan zie je precies wat er uit de printer komt.
//
// Je kunt vier dingen printen: bordjes voor op tafel, rolkaarten, een paspoort en een beoordelingskaart.
// Er staan geen namen van leerlingen op de website. Die schrijf je zelf op het papier.

(() => {
  const { en, merk, tekening, maakRolkaarten } = Taaldorp;
  const vind = (id) => document.getElementById(id);

  // ---------- De bladen ----------

  const blad = (soort, ...binnen) => maak('section', { class: `dblad d${soort}` }, ...binnen);
  const lijntje = (naam) => maak('p', { class: 'dinvul' }, `${naam}: `, maak('span', {}));

  const maakBordje = (plek) => blad('bordje', maak('p', { class: 'dbord', lang: 'en' }, plek.straat.naam), tekening(plek.id), en('h3', `${plek.nr}. ${plek.en}`), maak('p', { class: 'dnl' }, plek.nl), merk());
  const maakRollen = (plek) => blad('rollen', ...maakRolkaarten(plek, plek.les));

  const maakPaspoort = (plekken) => blad('pas',
    maak('div', { class: 'dpaskop' }, tekening('townhall'), maak('div', {}, maak('h3', {}, 'Mijn paspoort voor het taaldorp'), maak('p', {}, 'Praat Engels op elke plek. Daarna krijg je een stempel of een paraaf.')), maak('div', {}, lijntje('Naam'), lijntje('Klas'))),
    maak('ul', { class: 'dpasvakken' }, ...plekken.map((plek) => maak('li', {}, maak('span', { class: 'dpasrond' }), en('b', `${plek.nr}. ${plek.en}`)))), merk());

  const EISEN = [
    ['De opdracht', 'Je vertelt een klein deel van wat op je kaart staat.', 'Je vertelt het meeste.', 'Je vertelt alles.'],
    ['Te verstaan', 'De ander begrijpt je vaak niet.', 'De ander begrijpt je meestal.', 'De ander begrijpt je goed.'],
    ['Woorden en zinnen', 'Je zegt vooral losse woorden.', 'Je zegt korte zinnen.', 'Je zegt hele zinnen, en de meeste kloppen.'],
    ['Contact', 'Je reageert bijna niet op de ander.', 'Je reageert soms op de ander.', 'Je reageert goed en je bent beleefd.'],
  ];
  const maakFormulier = () => maak('article', { class: 'dformulier' }, maak('h3', {}, 'Beoordeling taaldorp'), lijntje('Naam en klas'), lijntje('Plek'),
    maak('table', {}, maak('thead', {}, maak('tr', {}, ...['Ik let op', '1 punt', '2 punten', '3 punten'].map((tekst) => maak('th', { scope: 'col' }, tekst)))),
      maak('tbody', {}, ...EISEN.map(([naam, ...punten]) => maak('tr', {}, maak('th', { scope: 'row' }, naam), ...punten.map((tekst) => maak('td', {}, tekst)))))),
    maak('p', { class: 'dtotaal' }, 'Samen: ', maak('span', {}), ' van de 12 punten'), lijntje('Dit ging goed'), lijntje('Tip voor de volgende keer'), merk());
  const maakBeoordeling = () => blad('beoordeling', maakFormulier(), maakFormulier());

  const SOORTEN = [
    { id: 'rollen', naam: 'Rolkaarten', kort: 'Eén blad per plek. Knip het door: rol A en rol B.', maak: (plekken) => plekken.map(maakRollen), aan: true },
    { id: 'bordjes', naam: 'Bordjes voor op tafel', kort: 'Eén blad per plek, met een grote tekening.', maak: (plekken) => plekken.map(maakBordje), aan: true },
    { id: 'paspoort', naam: 'Paspoort voor de leerling', kort: 'Eén blad per leerling, met een vak voor elke plek.', maak: (plekken) => [maakPaspoort(plekken)], aan: false },
    { id: 'beoordeling', naam: 'Beoordelingskaart', kort: 'Eén blad met twee kaarten.', maak: () => [maakBeoordeling()], aan: false },
  ];

  // ---------- De keuzes ----------

  // taaldorp-docent.html?plek=shop&soort=rollen kiest meteen één plek en één soort blad. Anders beginnen we met vijf plekken.
  const vraag = new URLSearchParams(location.search), wens = (naam, bestaat) => (bestaat.includes(vraag.get(naam)) ? vraag.get(naam) : null);
  const BEGIN = ['airport', 'food', 'shop', 'doctor', 'friends'];   // een handige eerste keer
  function maakVinkje({ waarde, naam, kort, aan, taal }) {
    const vakje = maak('input', { type: 'checkbox', value: waarde, autocomplete: 'off' });
    vakje.checked = aan;
    return maak('label', { class: 'dvink' }, vakje, maak('span', {}, maak('b', taal ? { lang: taal } : {}, naam), maak('span', { class: 'zacht' }, kort)));
  }

  async function start(overzicht) {
    const plekken = await Promise.all(Taaldorp.allePlekken(overzicht).map(async (plek) => ({ ...plek, les: await Taaldorp.haalPlek(plek.id) })));

    const mijnPlek = wens('plek', plekken.map((plek) => plek.id)), mijnSoort = wens('soort', SOORTEN.map((soort) => soort.id));

    vind('plekken').replaceChildren(...overzicht.straten.map((straat) => maak('fieldset', { class: 'dgroep' }, maak('legend', {}, en('b', straat.naam), maak('span', { class: 'zacht' }, straat.nl)),
      ...straat.plekken.map((plek) => maakVinkje({ waarde: plek.id, naam: `${plek.nr}. ${plek.en}`, kort: plek.nl, aan: mijnPlek ? plek.id === mijnPlek : BEGIN.includes(plek.id), taal: 'en' })))));
    vind('soorten').replaceChildren(...SOORTEN.map((soort) => maakVinkje({ waarde: soort.id, naam: soort.naam, kort: soort.kort, aan: mijnSoort ? soort.id === mijnSoort : soort.aan })));

    const vinkjes = (id) => [...vind(id).querySelectorAll('input')], gekozen = (id) => vinkjes(id).filter((v) => v.checked).map((v) => v.value);
    function toon() {
      const mijn = plekken.filter((plek) => gekozen('plekken').includes(plek.id)), wat = SOORTEN.filter((soort) => gekozen('soorten').includes(soort.id));
      const bladen = mijn.length ? wat.flatMap((soort) => soort.maak(mijn)) : [];
      vind('bladen').replaceChildren(...bladen);
      vind('aantal-plekken').textContent = `${mijn.length} ${mijn.length === 1 ? 'plek' : 'plekken'} gekozen`;
      vind('aantal').textContent = bladen.length ? `Dit zijn ${bladen.length} ${bladen.length === 1 ? 'blad' : 'bladen'}, A4 liggend.` : 'Kies eerst een plek en iets om te printen.';
      vind('print').disabled = bladen.length === 0;
      vind('voorbeeld').hidden = bladen.length === 0;
    }
    for (const id of ['plekken', 'soorten']) vind(id).addEventListener('change', toon);
    const zetAlles = (aan) => { for (const v of vinkjes('plekken')) v.checked = aan; toon(); };
    vind('alles').addEventListener('click', () => zetAlles(true));
    vind('niets').addEventListener('click', () => zetAlles(false));
    vind('print').addEventListener('click', () => window.print());
    toon();
  }
  begin(start, Taaldorp.LIJST);
})();
