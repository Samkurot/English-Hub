'use strict';

// English Hub: een blad van schrijven op papier.
// Deze pagina leest dezelfde bestanden als de les op het scherm. Zo staat er altijd hetzelfde op.
// Wij maken hiermee ook de pdf-bestanden van de handouts.

const BLADNAAM = { handout: 'Handout', leerling: 'Leerlingblad', steun: 'Hulpblad', model: 'Modeltekst', docent: 'Docentblad', rubric: 'Rubric', alles: 'Alles bij elkaar' };

begin(async (overzicht) => {
  const adres = new URLSearchParams(location.search);
  const id = adres.get('opdracht') ?? adres.get('les') ?? adres.get('rubric') ?? '';
  const niveau = niveauVan(id);
  const soort = adres.has('rubric') ? 'rubric' : adres.has('les') ? 'handout' : adres.get('blad') ?? 'leerling';
  const les = zoekModule(overzicht, id), opdracht = await haalOpdracht(overzicht, id);
  const kent = adres.has('rubric') ? overzicht.niveaus.find((n) => n.id === niveau)?.klaar : adres.has('les') ? les : opdracht;
  if (!kent || !BLADNAAM[soort]) return toonMelding('Dit blad bestaat niet', 'Controleer de link of kies een blad in de Teacher Hub.', 'schrijven-docent.html', 'Naar schrijven');

  // Alles ophalen wat dit blad nodig heeft
  const leer = les ? await haal(lesAdres(les.id)) : null;
  const wijzer = opdracht && ['steun', 'alles'].includes(soort) ? await haalWijzer(overzicht, opdracht) : null;
  const rubric = rubricVoor(await haal(schrijfAdres(niveau, 'rubric')), opdracht);
  const extra = opdracht && ['model', 'docent', 'alles'].includes(soort) ? (await haal(schrijfAdres(niveau, 'modelbrieven')))[id] : null;

  let nl = adres.has('nl') ? adres.get('nl') !== 'uit' : ['a1', 'a2'].includes(niveau);
  const maakBlad = () => ({
    handout: () => Schrijfbladen.handout(leer, { nl, antwoorden: adres.get('antwoorden') !== 'uit' }),
    leerling: () => Schrijfbladen.leerling(opdracht, { nl }),
    steun: () => Schrijfbladen.steun(opdracht, wijzer, { nl }),
    model: () => Schrijfbladen.model(opdracht, extra, { nl }),
    docent: () => Schrijfbladen.docent(opdracht, extra),
    rubric: () => Schrijfbladen.rubric(rubric, { opdracht, nl }),
    alles: () => Schrijfbladen.samen(Schrijfbladen.docent(opdracht, extra), Schrijfbladen.leerling(opdracht, { nl }), Schrijfbladen.steun(opdracht, wijzer, { nl }), Schrijfbladen.model(opdracht, extra, { nl }), Schrijfbladen.rubric(rubric, { opdracht, nl })),
  }[soort]());

  const titel = opdracht ? `${opdracht.id} ${opdracht.titel}` : les ? `${les.titel} ${niveau.toUpperCase()}` : rubric.titel;
  document.title = `${titel} - ${BLADNAAM[soort]} - English Hub`;
  document.body.classList.add(soort);
  document.getElementById('onderregel').textContent = `@page { @bottom-left { content: "English Hub · ${titel}"; } @bottom-right { content: counter(page); } }`;

  const toon = () => inhoud.replaceChildren(...toonBlokken(maakBlad()));
  toon();

  // De balk bovenaan zie je alleen op het scherm, niet op papier
  const print = maak('button', { type: 'button', class: 'knop' }, icoon('print'), 'Print of bewaar als pdf');
  print.addEventListener('click', () => window.print());
  const word = maak('button', { type: 'button', class: 'knop lijn' }, icoon('download'), 'Word');
  word.addEventListener('click', () => Wordmaker.download(maakBlad(), { titel, naam: `English Hub ${titel} - ${BLADNAAM[soort]}`.replace(/[\\/:*?"<>|]/g, '') }));
  const vink = maak('input', { type: 'checkbox', ...(nl && { checked: '' }) });
  vink.addEventListener('change', () => { nl = vink.checked; toon(); });
  document.body.prepend(maak('div', { class: 'schermbalk donker' },
    maak('p', {}, `${BLADNAAM[soort]} · ${titel}`),
    ...(soort === 'docent' ? [] : [maak('label', { class: 'nlkeuze' }, vink, 'Nederlandse uitleg')]),
    maak('div', { class: 'knoppen' }, print, word)));
  document.body.dataset.klaar = 'ja';
}, 'schrijven/overzicht.json');

document.head.append(maak('style', { id: 'onderregel' }));
