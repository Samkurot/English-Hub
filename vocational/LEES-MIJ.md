# Vocational English: zo zit het in elkaar

Deze map hoort bij `vocational.html` (voor leerlingen) en `vocational-docent.html` (voor docenten).
Je kunt alles veranderen in een gewoon tekstprogramma, bijvoorbeeld Visual Studio Code.

## Wat staat waar?

| Map of bestand | Wat staat erin? |
|---|---|
| `overzicht.json` | De acht profielen, de niveaus, de stappen van de les en de beoordeling |
| `lessen/` | De lessen: één bestand per situatie, met daarin A1, A2 en B1 |
| `docent/` | Doelen, voorbeeldbericht, oplossing, veelgemaakte fouten en differentiatie: één bestand per les |
| `plaatjes/` | De tekeningen |
| `opnames/` | De lijst met opnames en het script voor een studio |
| `sjabloon/` | Een voorbeeld van een kleine, complete les: `les.json` en `docent.json` |

De regels van de les staan los van de inhoud, in `js/vocational-kern.js`. Daar hoef je niets te veranderen als je een les toevoegt.

## Een zin veranderen

1. Open de les in de map `lessen`.
2. Verander alleen de tekst tussen de aanhalingstekens. Laat elk `id` staan: daarmee onthoudt de website de voortgang.
3. Verander je veel? Maak dan het getal bij `versie` één hoger. De les begint dan voor iedereen opnieuw.
4. Controleer je werk (zie onderaan).

Let op: een tijd of een aantal staat vaak op meer plekken. Kijk ook in het werkdocument, de vragen, de rolkaarten, de eindtaak en het bestand in `docent`.

## Een nieuwe les toevoegen

In dit voorbeeld heet de les `dp-lost-bag`.

1. Kopieer `sjabloon/les.json` naar `lessen/dp-lost-bag.json`.
2. Kopieer `sjabloon/docent.json` naar `docent/dp-lost-bag.json`.
3. Verander in allebei het `id` in `dp-lost-bag`. Verander in de les ook het `id` van elke versie, bijvoorbeeld in `dp-lost-bag-a2`.
4. Open `overzicht.json`. Zet de les in de lijst `lessen`, met dezelfde titel, taak, werkplek en eindproduct als in de les. Zet bij `niveaus` alleen de niveaus die echt af zijn.
5. Zet het `id` van de les bij het goede profiel, in de lijst `lessen` van dat profiel.
6. Schrijf je eigen teksten en vragen. Begin met het werkdocument: daar moet het goede antwoord uit te halen zijn.
7. Maak de foute keuzes net zo lang als de goede. Anders raadt een leerling het antwoord zonder te lezen.
8. Verander in `gratis.json` het aantal lessen bij Vocational English.
9. Controleer je werk.

Een profiel mag meer lessen hebben. De website toont ze dan allemaal.

## Zo is een les gemaakt

| Naam | Wat is het? |
|---|---|
| `personen` en `jij` | Twee personen met een verschillende stem. `jij` is de rol van de leerling |
| `woorden` | Alle woorden, met vertaling en voorbeeldzin. Bij A1 hoort ook een plaatje (`beeld`) |
| `shift` | Wie ben je, wat is het probleem en wat moet af? |
| `documenten` | Bonnen, agenda's en lijsten. De soorten zijn `tabel`, `regels`, `kaarten` en `beeld` |
| `gesprek` | Het gesprek om naar te luisteren. `regie` wordt nooit voorgelezen |
| `vragen` | De vragen die de computer nakijkt. De eerste luistervraag is de hoofdvraag |
| `dialoog` | Het gesprek met keuzes: `goed` gaat verder, na `mis` kan de leerling het herstellen |
| `solo` | Het rollenspel voor een leerling alleen, met de gegevens van ronde 2 |
| `rondes` | De rolkaarten A en B, voor ronde 1 en ronde 2 |
| `taak` | Het formulier en het bericht. Bij B1 kunnen er twee goede uitkomsten zijn (`uitkomsten`) |
| `exit` | De laatste zin en het lijstje om te controleren |

## Een niveau toevoegen, bijvoorbeeld B2

1. Zet het niveau in `overzicht.json`, in de lijst `niveaus`.
2. Zet in een les een versie met de naam `b2`, en in het bestand in `docent` ook.
3. Zet `b2` bij die les in `overzicht.json`. Lessen zonder B2 tonen het niveau niet.

## Echte opnames toevoegen

Nu leest de computer alles voor. Wil je echte stemmen?

1. Start `node hulp/vocational-opnamescript.js`. Je krijgt `opnames/studioscript.csv`. Dat opent in Excel.
2. Neem elke regel op. Alleen de kolom Tekst wordt uitgesproken. De namen, de regie en de achtergrond niet.
3. Zet de mp3-bestanden in de map `opnames`, met de naam uit het script.
4. Start `node hulp/vocational-opnamescript.js koppel`. Een regel zonder opname blijft de computerstem gebruiken.

## Controleren

Start in de map English Hub:

    node hulp/vocational-controle.js

Je ziet "Alles klopt", of een lijst met wat er mis is en in welk bestand.
Het programma ziet of alles compleet is en of elke keuze ergens heen gaat. Of je Engels goed is en of de som klopt, kijk je zelf na.

## Bronnen en rechten

- Alle teksten zijn zelf geschreven voor English Hub. Alle personen, bedrijven, prijzen en agenda's zijn verzonnen.
- De tekeningen in `plaatjes` zijn zelf gemaakt voor English Hub. Er zijn geen beelden van anderen gebruikt.
- Het lettertype is Atkinson Hyperlegible Next (SIL Open Font License, zie `lettertype/OFL.txt`).
- Er zijn geen opnames. Het geluid komt van de stem op het apparaat van de leerling.
- A1, A2 en B1 zijn hier een indeling voor deze lessen. Het zijn geen officiële toetsen. Een leerweg is geen taalniveau.
- De beoordeling met vier onderdelen is gemaakt voor deze lessen. Het is geen officiële normering.
