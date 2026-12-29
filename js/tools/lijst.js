'use strict';

// English Hub: alle hulpmiddelen voor de docent, op één plek.
// tools.html, tool.html, het menu Tools en de zoekfunctie (hulp/materiaal-lijst.js) gebruiken deze lijst.
// Voeg je een hulpmiddel toe? Zet het hier neer en maak een bestand in js/tools. Start daarna: node hulp/materiaal-lijst.js

const TOOLGROEPEN = [
  { naam: 'Nakijken en beoordelen', tools: [
    { id: 'grade-studio', oud: 'grade-calculator', titel: 'Grade Studio', nl: 'Cijferrekenaar', zin: 'Reken punten om naar een cijfer en print een cijfertabel. Er wordt niets bewaard.', teken: 'toets', adres: 'grade-studio.html', zoek: 'grade calculator grade studio cijfer cijfers berekenen rekenaar cijferrekenaar normering norm cesuur n-term punten becijferen nakijken grade mark marks calculator score omrekenen' },
    { id: 'rubric-builder', titel: 'Rubric Builder', nl: 'Beoordelingsformulier maken', zin: 'Maak een rubric met eigen criteria en gewichten. Voorbeelden voor spreken en schrijven staan klaar.', teken: 'lijst', bestand: 'toetsen', zoek: 'rubric rubrics beoordelen beoordelingsmodel criteria spreken schrijven' },
    { id: 'test-builder', titel: 'Test Builder', nl: 'Toets samenstellen', zin: 'Kies vragen, zet ze op volgorde en maak versie A en B. Elke versie heeft een eigen sleutel.', teken: 'opdracht', bestand: 'toetsen', zoek: 'toets maken toetsen proefwerk so versie a b sleutel vragenbank' },
  ] },
  { naam: 'Werkbladen en toetsen maken', tools: [
    { id: 'worksheet-builder', titel: 'Worksheet Builder', nl: 'Werkblad samenstellen', zin: 'Zet losse opdrachten onder elkaar, met schrijfruimte en een antwoordblad.', teken: 'werkblad', bestand: 'toetsen', zoek: 'werkblad maken opdrachten combineren worksheet' },
    { id: 'vocabulary-test', titel: 'Vocabulary Test Maker', nl: 'Woordentoets maken', zin: 'Van een woordenlijst naar een toets, met een antwoordblad.', teken: 'woorden', adres: 'woordenlijst.html?doe=toets', zoek: 'woordjes toets so overhoren woordentoets flashcards dictee' },
    { id: 'cloze-test', titel: 'Cloze Test Generator', nl: 'Gatentekst maken', zin: 'Laat woorden weg uit een eigen tekst. Met een woordbank als je dat wilt.', teken: 'lezen', bestand: 'taal', zoek: 'gatentekst invultekst invuloefening cloze gaten' },
    { id: 'sentence-scrambler', titel: 'Sentence Scrambler', nl: 'Zinnen husselen', zin: 'Leerlingen zetten de woorden weer in de goede volgorde.', teken: 'wissel', bestand: 'taal', zoek: 'woordvolgorde zinnen husselen scramble word order' },
    { id: 'worksheet-generator', titel: 'Worksheet Generator', nl: 'Werkbladgenerator', zin: 'Kies een onderwerp van grammatica. Je krijgt elke keer een nieuw werkblad. De antwoorden print je apart.', teken: 'generator', adres: 'generator.html', zoek: 'werkblad werkbladen maken generator worksheet nieuw print puzzel bingo grammatica' },
    { id: 'reading-text-generator', titel: 'Reading Text Generator', nl: 'Tekstgenerator', zin: 'Kies een thema en een niveau. Je krijgt een nieuwe leestekst met vragen. De antwoorden print je apart.', teken: 'lezen', adres: 'generator-tekst.html', zoek: 'leestekst leesteksten tekst maken generator reading nieuw' },
  ] },
  { naam: 'Puzzels', tools: [
    { id: 'bingo', titel: 'Bingo Generator', nl: 'Bingokaarten maken', zin: 'Verschillende kaarten voor de hele klas, met een afroeplijst.', teken: 'raster', bestand: 'taal', zoek: 'bingo kaarten woordenbingo' },
    { id: 'crossword', titel: 'Crossword Generator', nl: 'Kruiswoordpuzzel maken', zin: 'Een echte kruiswoordpuzzel van je eigen woorden, met de oplossing.', teken: 'raster', bestand: 'taal', zoek: 'kruiswoordpuzzel kruiswoordraadsel puzzel crossword' },
    { id: 'word-search', titel: 'Word Search Generator', nl: 'Woordzoeker maken', zin: 'Verstop je woorden in een raster. De oplossing krijg je erbij.', teken: 'zoek', bestand: 'taal', zoek: 'woordzoeker puzzel word search wordsearch' },
  ] },
  { naam: 'In de klas', tools: [
    { id: 'groups', titel: 'Group Generator', nl: 'Groepjes maken', zin: 'Verdeel de klas eerlijk. Met nummers, dus namen zijn niet nodig.', teken: 'groep', bestand: 'klas', zoek: 'groepjes maken groepen indelen willekeurig tweetallen' },
    { id: 'seating-plan', titel: 'Seating Plan', nl: 'Plattegrond van de klas', zin: 'Zet de tafels neer en verdeel de plekken. Niets wordt bewaard.', teken: 'raster', bestand: 'klas', zoek: 'plattegrond klas tafels zitplaatsen indeling' },
    { id: 'timer', titel: 'Classroom Timer', nl: 'Klok voor de klas', zin: 'Een grote klok die aftelt. Ook op een volledig scherm.', teken: 'klok', bestand: 'klas', zoek: 'timer klok aftellen stopwatch tijd countdown' },
    { id: 'random-topic', titel: 'Random Topic Generator', nl: 'Een onderwerp om over te praten', zin: 'Trek een spreekonderwerp op niveau A1 tot B2.', teken: 'dobbel', bestand: 'taal', zoek: 'willekeurig onderwerp spreken praten random topic spreekopdracht' },
    { id: 'reading-time', titel: 'Reading Time Calculator', nl: 'Leestijd schatten', zin: 'Hoeveel woorden heeft een tekst, en hoe lang duurt het lezen ongeveer?', teken: 'lezen', bestand: 'taal', zoek: 'leestijd woorden tellen aantal woorden leestempo' },
    { id: 'qr-code', titel: 'QR Code Generator', nl: 'QR-code maken', zin: 'Maak een QR-code van een openbare link. Het gebeurt op je eigen computer.', teken: 'link', bestand: 'klas', zoek: 'qr code qrcode link scannen' },
  ] },
  { naam: 'Je les', tools: [
    { id: 'lesson-planner', titel: 'Mijn les', nl: 'Lesplanner', taal: 'nl', zin: 'Zet lesmateriaal onder elkaar, met een tijdlijn. Print alles in één keer.', teken: 'planner', adres: 'mijn-les.html', zoek: 'lesplanner lesplan lesvoorbereiding planning tijdlijn' },
  ] },
];
const TOOLLIJST = TOOLGROEPEN.flatMap((g) => g.tools.map((t) => ({ ...t, groep: g.naam, adres: t.adres ?? `tool.html?tool=${t.id}` })));

if (typeof module !== 'undefined') module.exports = { TOOLGROEPEN, TOOLLIJST };
