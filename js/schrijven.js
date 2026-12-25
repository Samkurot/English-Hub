'use strict';

// English Hub: de twee overzichten van schrijven (de Writing Academy).
//   schrijven.html          voor leerlingen: de lessen en de schrijfopdrachten van je niveau
//   schrijven-docent.html   voor docenten: lesmateriaal, opdrachten, links voor de klas en beoordelen
//
// Welke lessen en opdrachten er zijn, staat in schrijven/overzicht.json.
// Een niveau zonder lessen heeft daar "klaar": false. Dan staat er "Later" bij.
// De hulpjes maak(), icoon() en begin() komen uit js/hulp.js. De hulpjes pak(), uitAdres(), kiesKnop(),
// schoon() en kopieerLink() komen uit js/hub.js. De rest komt uit js/schrijfhulp.js.

// Een korte uitleg boven elke soort
const SOORTUITLEG = {
  formeel: 'Aan iemand die je niet kent, zoals een bedrijf of de gemeente.',
  semiformeel: 'Aan iemand die je kent, maar die geen vriend is, zoals een docent of een buurvrouw. Een brief begint met de datum. Adressen zijn niet nodig.',
  informeel: 'Aan een vriend of familie.',
  examen: 'Eigen opdrachten van English Hub, in de vorm en op het niveau van het examen. Ze zijn niet van Cambridge.',
};
const telOpdrachten = (aantal) => `${aantal} ${aantal === 1 ? 'opdracht' : 'opdrachten'}`;

// De knoppen om een niveau te kiezen
function toonNiveaus(overzicht, gekozen, pagina) {
  pak('niveaus').replaceChildren(...overzicht.niveaus.map((niveau) => (niveau.klaar
    ? maak('a', { href: `${pagina}?niveau=${niveau.id}`, ...(niveau === gekozen && { 'aria-current': 'true' }) }, maak('b', {}, niveau.naam))
    : maak('span', {}, maak('b', {}, niveau.naam), 'Later'))));
}

const kiesNiveau = (overzicht) => overzicht.niveaus.find((n) => n.klaar && n.id === uitAdres('niveau')) ?? overzicht.niveaus.find((n) => n.klaar);

// Drie bolletjes en een woord: "Gemiddeld"
const maakMoeilijk = (stap) => maak('span', { class: 'moeilijk' },
  ...[1, 2, 3].map((n) => maak('i', { 'aria-hidden': 'true', ...(n <= stap && { class: 'vol' }) })), maak('span', {}, MOEILIJK[stap]));

// Een kaart met één opdracht. De hele kaart is een link.
function maakOpdrachtkaart(opdracht, adres, tekst) {
  return maak('li', {}, maak('a', { href: adres },
    maak('span', { class: 'soort' }, icoon(opdracht.vorm === 'email' ? 'mail' : 'schrijven'), soortTekst(opdracht)),
    maak('h4', { lang: 'en' }, opdracht.titel),
    maak('span', { class: 'zacht' }, opdracht.nl),
    maak('span', { class: 'zacht feit' }, maak('span', {}, telling(opdracht.woorden)), maak('span', {}, `ongeveer ${opdracht.tijd} minuten`)),
    maak('span', { class: 'onderste' }, maakMoeilijk(opdracht.moeilijk), maak('span', { class: 'open' }, tekst, icoon('pijl')))));
}

// Een lijst met opdrachten, met knoppen om een soort te kiezen. Je ziet alleen de soorten die er op dit niveau zijn.
function startOpdrachten(opdrachten, { adres, tekst, zoek }) {
  let soort = '';
  const soorten = Object.keys(SOORTNAAM).filter((s) => opdrachten.some((o) => o.soort === s));
  pak('filter').append(...soorten.map((s) => maak('button', { type: 'button', value: s, 'aria-pressed': 'false' }, SOORTNAAM[s].nl)));
  function toon() {
    const woorden = zoek ? schoon(zoek.value).trim().split(' ') : [];
    const gevonden = opdrachten.filter((o) => (!soort || o.soort === soort)
      && woorden.every((woord) => schoon([o.id, o.titel, o.nl, o.thema, o.doel, soortTekst(o), SOORTNAAM[o.soort].nl, SOORTNAAM[o.soort].en, MOEILIJK[o.moeilijk]].join(' ')).includes(woord)));
    // De opdrachten staan bij elkaar per soort, met een kop en een regel uitleg
    pak('opdrachtenlijst').replaceChildren(...soorten.map((s) => [s, gevonden.filter((o) => o.soort === s)]).filter(([, groep]) => groep.length).map(([s, groep]) => maak('section', { class: 'soortgroep' },
      maak('h3', {}, groep[0].examen ? `${SOORTNAAM[s].nl}: ${groep[0].examen.naam}` : SOORTNAAM[s].nl),
      maak('p', { class: 'zacht' }, SOORTUITLEG[s]),
      maak('ul', { class: 'opdrachten' }, ...groep.map((o) => maakOpdrachtkaart(o, adres(o), tekst))))));
    pak('gevonden').textContent = gevonden.length ? telOpdrachten(gevonden.length) : 'Geen opdracht gevonden. Probeer een ander woord, zoals brief, e-mail of muziek.';
  }
  pak('filter').addEventListener('click', (gebeurtenis) => {
    const knop = gebeurtenis.target.closest('button');
    if (!knop) return;
    soort = knop.value;
    kiesKnop(pak('filter'), soort);
    toon();
  });
  zoek?.addEventListener('input', toon);
  toon();
}


// ==================== VOOR LEERLINGEN (schrijven.html) ====================

function startLeerling(overzicht) {
  const niveau = kiesNiveau(overzicht);
  toonNiveaus(overzicht, niveau, 'schrijven.html');
  const gevraagd = overzicht.niveaus.find((n) => n.id === uitAdres('niveau'));
  if (gevraagd && gevraagd !== niveau) { pak('nog-niet').textContent = `Schrijven op niveau ${gevraagd.naam} komt later. Je ziet nu ${niveau.naam}.`; pak('nog-niet').hidden = false; }
  for (const link of document.querySelectorAll('[data-grammatica]')) if (niveau.id !== 'c1' && niveau.id !== 'c2') link.href = `${niveau.id}.html`;

  pak('lessen').replaceChildren(...niveau.modules.map((les) => maak('article', { class: 'fotokaart donker' },
    maak('img', { src: lesFoto(les), alt: '', width: 720, height: 480 }),
    maak('div', {},
      maak('span', { class: 'niveau' }, niveau.naam, ...(les.uitdaging ? [' · Uitdaging'] : [])),
      maak('h3', { lang: 'en' }, les.titel),
      maak('p', { class: 'wit' }, les.nl),
      maak('p', {}, les.introNl),
      maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: `schrijfles.html?les=${les.id}` }, 'Begin met de les'))))));

  pak('opdrachten-uitleg').textContent = `${vormenZin(niveau)} Je krijgt hulp bij elke stap.`;
  startOpdrachten(niveau.opdrachten, { adres: (o) => `schrijfopdracht.html?opdracht=${o.id}`, tekst: 'Begin' });
  toonBewaard(overzicht);
}

// "Schrijf een hele brief of e-mail van 100 tot 150 woorden." Bij B1 en B2 zijn er ook andere teksten.
const vormenZin = ({ opdrachten, woorden }) => (opdrachten.every(isBrief)
  ? `Schrijf een hele brief of e-mail van ${telling(woorden)}.`
  : 'Kies een brief, een e-mail of een andere tekst, zoals een artikel. Bij elke opdracht staat hoe lang je tekst moet zijn.');

// Teksten die je op dit apparaat hebt bewaard
function toonBewaard(overzicht) {
  const alle = overzicht.niveaus.flatMap((n) => n.opdrachten ?? []);
  const rijen = Bewaard.alle().map((tekst) => ({ ...tekst, opdracht: alle.find((o) => o.id === tekst.id) })).filter((r) => r.opdracht).sort((a, b) => b.tijd - a.tijd);
  pak('bewaard').hidden = !rijen.length;
  pak('bewaard-lijst').replaceChildren(...rijen.map(({ id, opdracht, tijd, tekst }) => {
    const wis = maak('button', { type: 'button', class: 'link' }, 'Wis', maak('span', { class: 'verborgen' }, ` ${opdracht.titel}`));
    wis.addEventListener('click', () => {
      if (!confirm(`Wil je je tekst bij “${opdracht.titel}” wissen? Je kunt hem daarna niet meer terughalen.`)) return;
      Bewaard.wis(id);
      toonBewaard(overzicht);
    });
    return maak('li', {},
      maak('div', {}, maak('b', { lang: 'en' }, opdracht.titel), maak('span', { class: 'zacht' }, ` · ${niveauVan(id).toUpperCase()}`),
        maak('p', { class: 'zacht' }, `${Briefcontrole.telWoorden(tekst ?? '')} woorden · bewaard op ${new Date(tijd).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })}`)),
      maak('div', { class: 'acties' }, maak('a', { class: 'link', href: `schrijfopdracht.html?opdracht=${id}` }, 'Ga verder', maak('span', { class: 'verborgen' }, ` met ${opdracht.titel}`), icoon('pijl')), wis));
  }));
}


// ==================== VOOR DOCENTEN (schrijven-docent.html) ====================

async function startDocent(overzicht) {
  const opdracht = uitAdres('opdracht') ? await haalOpdracht(overzicht, uitAdres('opdracht')) : null;
  if (uitAdres('opdracht') && !opdracht) return toonMelding('Deze opdracht is er niet', 'Kies een andere opdracht in het overzicht.', 'schrijven-docent.html', 'Naar alle opdrachten');
  if (opdracht) return toonEenOpdracht(overzicht, opdracht);

  const niveau = kiesNiveau(overzicht);
  toonNiveaus(overzicht, niveau, 'schrijven-docent.html');
  pak('modules').replaceChildren(...niveau.modules.map((les) => maakModulekaart(niveau, les)));
  pak('rubric-print').href = `hulp/schrijfblad.html?rubric=${niveau.id}`;
  pak('opdrachten-uitleg').textContent = `Niveau ${niveau.naam}: ${telOpdrachten(niveau.opdrachten.length)}. Bij elke opdracht horen een hulpblad, een modeltekst en een docentblad.`;
  startOpdrachten(niveau.opdrachten, { adres: (o) => `schrijven-docent.html?opdracht=${o.id}`, tekst: 'Bekijk', zoek: pak('zoek') });
  pak('alles').hidden = false;
  toonRubric(await haal(schrijfAdres(niveau.id, 'rubric')));
}

const grootte = (kb) => (kb >= 1000 ? `${(kb / 1000).toFixed(1).replace('.', ',')} MB` : `${kb} kB`);

// Een les met alles wat erbij hoort. Een bestand dat er nog niet is, krijgt geen knop.
function maakModulekaart(niveau, les) {
  const naam = `English Hub ${niveau.naam} ${les.titel}`;
  const rij = (kop, uitleg, bestand, soort, einde) => maak('li', {},
    maak('div', {}, maak('b', {}, kop), maak('span', {}, uitleg)),
    bestand
      ? maak('a', { class: 'link', href: bestand.adres, download: `${naam} - ${einde}` }, icoon('download'), `${soort} (${grootte(bestand.kb)})`, maak('span', { class: 'verborgen' }, ` ${kop} ${les.titel}`))
      : maak('span', { class: 'straks' }, 'Komt later'));
  const kopieer = maak('button', { type: 'button', class: 'knop lijn' }, icoon('link'), 'Kopieer link');
  kopieer.addEventListener('click', () => kopieerLink({ adres: `schrijfles.html?les=${les.id}` }));

  return maak('section', { class: 'kaart modulekaart' },
    maak('div', { class: 'modulekop' },
      maak('div', {},
        maak('span', { class: 'niveau' }, niveau.naam, ...(les.uitdaging ? [' · Uitdaging'] : [])),
        maak('h2', { lang: 'en' }, les.titel),
        maak('p', { class: 'zacht' }, les.nl)),
      ...(les.downloads.powerpoint ? [maak('img', { src: les.downloads.powerpoint.adres.replace('.pptx', '.webp'), alt: '', width: 480, height: 270, loading: 'lazy' })] : [])),
    maak('p', { class: 'feit' }, `${les.oefeningen} oefenvragen, ${les.dias} dia’s en ongeveer ${les.minuten} minuten in de klas (schatting).`),
    maak('div', { class: 'knoppen' },
      maak('a', { class: 'knop', href: `schrijfles.html?les=${les.id}` }, 'Open de les'),
      maak('a', { class: 'knop lijn', href: `schrijven-presentatie.html?les=${les.id}` }, icoon('scherm'), 'Presenteer online'),
      kopieer),
    maak('ul', { class: 'downloads' },
      rij('PowerPoint', 'Met uitleg voor jou in de notities', les.downloads.powerpoint, 'PowerPoint', 'presentatie.pptx'),
      rij('Handout om te printen', 'Voorbeeldbrief, stappen, zinnen en checklist', les.downloads.pdf, 'Pdf', 'handout.pdf'),
      rij('Handout om aan te passen', 'Dezelfde handout in Word', les.downloads.word, 'Word', 'handout.docx')));
}

// De rubric om te lezen
function toonRubric(rubric) {
  const nl = metHulp(rubric.niveau);
  pak('rubric-uitleg').textContent = `${rubric.criteria.length} onderdelen, samen ${rubric.max} punten. Een rubric kijkt naar één tekst. Hij bepaalt niet het niveau van een leerling.`;
  pak('rubric').replaceChildren(...rubric.criteria.map((c) => maak('details', {},
    maak('summary', {}, maak('span', {}, maak('b', { lang: 'en' }, c.naam), ` · ${c.nl}${c.eigen ? ' ¹' : ''}`)),
    maak('dl', {}, ...rubric.stappen.map((punten, i) => [punten, (nl ? c.tekstNl : c.tekst)[i]]).filter(([, tekst]) => tekst).map(([punten, tekst]) => maak('div', {}, maak('dt', {}, `${punten}`), maak('dd', { lang: nl ? 'nl' : 'en' }, tekst)))))));
  pak('rubric-noot').textContent = `${rubric.criteria.some((c) => c.eigen) ? '¹ Dit onderdeel hebben we zelf toegevoegd. ' : ''}De rubric is gemaakt door English Hub. Het is geen officiële examenschaal.`;
}

// ---------- Eén opdracht ----------

async function toonEenOpdracht(overzicht, opdracht) {
  const [extra, rubric] = await Promise.all(['modelbrieven', 'rubric'].map((bestand) => haal(schrijfAdres(opdracht.niveau, bestand))));
  const { docent } = extra[opdracht.id];
  const naam = overzicht.niveaus.find((n) => n.id === opdracht.niveau).naam;
  document.title = `${opdracht.titel} - Writing Academy - English Hub`;
  pak('terug').href = `schrijven-docent.html?niveau=${opdracht.niveau}`;
  pak('titel').textContent = opdracht.titel;
  pak('titel-nl').textContent = opdracht.nl;
  pak('plek').replaceChildren(maak('span', { class: 'niveau' }, naam), ` ${opdracht.id} · ${soortTekst(opdracht)}`);

  const punten = (lijst, taal = 'nl') => lijst.map((tekst) => maak('li', { lang: taal }, ...metTaal(tekst, taal)));
  pak('situatie').textContent = opdracht.situatie;
  if (opdracht.examen) { pak('eigen-noot').textContent = examenNoot(opdracht); pak('eigen-noot').hidden = false; }
  if (opdracht.bron) pak('bron').replaceChildren(maakBron(opdracht.bron));
  pak('taak').textContent = opdracht.taak;
  pak('punten').replaceChildren(...punten(opdracht.punten.map(([en]) => en), 'en'));
  pak('feiten').replaceChildren(...[
    ['Schrijfdoel', opdracht.doel, 'en'], ['Lezer', opdracht.publiek, 'en'], ['Onderwerp', opdracht.thema, 'en'],
    ['Lengte', telling(opdracht.woorden)], ['Tijd', `ongeveer ${opdracht.tijd} minuten (schatting)`], ['Moeilijkheid', `${MOEILIJK[opdracht.moeilijk]}, binnen ${naam}`],
  ].map(([kop, waarde, taal = 'nl']) => maak('div', {}, maak('dt', {}, kop), maak('dd', { lang: taal }, waarde))));
  pak('doelen').replaceChildren(...punten(opdracht.kunnen.map(([, nl]) => nl)));

  // De link voor de klas. De drie vinkjes bepalen wat een leerling ziet.
  const maakAdres = () => `schrijfopdracht.html?opdracht=${opdracht.id}${['hulp', 'controle', 'model'].filter((id) => !pak(`met-${id}`).checked).map((id) => `&${id}=uit`).join('')}`;
  const toonLink = () => { pak('open').href = maakAdres(); pak('link').textContent = new URL(maakAdres(), location.href).href; };
  for (const id of ['hulp', 'controle', 'model']) pak(`met-${id}`).addEventListener('change', toonLink);
  pak('kopieer').addEventListener('click', () => kopieerLink({ adres: maakAdres() }));
  toonLink();

  // Op papier: elk blad opent in een nieuw tabblad. Daar kun je printen, of het bestand voor Word ophalen.
  const BLADEN = [
    ['leerling', 'Leerlingblad', 'De opdracht, met lijnen om op te schrijven'],
    ['steun', 'Hulpblad', `${opdracht.examen ? 'Uitleg, schrijfplan' : 'Schrijfplan'}, woorden, zinnen en checklist`],
    ['model', 'Modeltekst', 'Een goed voorbeeld, met uitleg ernaast'],
    ['docent', 'Docentblad', 'Doelen, aandachtspunten en nabespreken'],
    ['rubric', 'Rubric', 'Punten geven en feedback schrijven'],
    ['alles', 'Alles bij elkaar', 'De vijf bladen in één keer'],
  ];
  pak('papier').replaceChildren(...BLADEN.map(([blad, kop, uitleg]) => maak('li', {}, maak('h3', {}, kop), maak('p', {}, uitleg),
    maak('a', { class: 'link', href: `hulp/schrijfblad.html?opdracht=${opdracht.id}&blad=${blad}`, target: '_blank' }, icoon('print'), 'Print of Word', maak('span', { class: 'verborgen' }, `, ${kop}, opent in een nieuw tabblad`)))));

  pak('verwacht').replaceChildren(...punten(docent.verwacht));
  pak('misvattingen').replaceChildren(...punten(docent.misvattingen));
  pak('alternatief').replaceChildren(...punten(docent.alternatief));
  pak('makkelijker').textContent = docent.makkelijker;
  pak('moeilijker').textContent = docent.moeilijker;
  pak('nabespreken').textContent = docent.nabespreken;
  pak('modeltekst').replaceChildren(maakBrief(extra[opdracht.id].model, { noten: 'nl' }));
  pak('een-opdracht').hidden = false;
  pak('rubric2').append(pak('rubricvak'));   // dezelfde kaart met de rubric, nu bij deze opdracht
  pak('rubric-print').href = `hulp/schrijfblad.html?opdracht=${opdracht.id}&blad=rubric`;
  toonRubric(rubricVoor(rubric, opdracht));
}


// ==================== START ====================

begin(document.body.dataset.hub === 'schrijven' ? startLeerling : startDocent, 'schrijven/overzicht.json');
