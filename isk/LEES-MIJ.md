# ISK English: zo zit het in elkaar

Deze map hoort bij `isk.html` (voor leerlingen) en `isk-docent.html` (voor docenten).
Je kunt alles veranderen in een gewoon tekstprogramma, bijvoorbeeld Visual Studio Code.

## Wat staat waar?

| Map of bestand | Wat staat erin? |
|---|---|
| `overzicht.json` | De thema's en welke lessen erbij horen |
| `lessen/` | De lessen: één bestand per les |
| `woorden.json` | Alle woorden, met het plaatje dat erbij hoort |
| `beelden.json` | De personen, de roosters, het menu en de plattegrond |
| `letters.json` | De 26 letters |
| `talen/` | De knoppen en de uitleg: één bestand per taal |
| `docent/` | Lesdoel, materialen, tips en voorbeeldreacties: één bestand per thema |
| `plaatjes/` | De tekeningen |
| `opnames/` | De lijst met opnames en het script voor een studio |
| `sjabloon.json` | Een voorbeeld van een les, met uitleg erbij |

## Een zin of een les veranderen

1. Open de les in de map `lessen`.
2. Verander alleen de tekst tussen de aanhalingstekens. Laat elk `id` staan: daarmee onthoudt de website de voortgang.
3. Verander je veel? Maak dan het getal bij `versie` één hoger. De les begint dan voor iedereen opnieuw.
4. Controleer je werk (zie onderaan).

## Een nieuw thema maken

Elk thema heeft drie lessen: Pre-A1, A1 en A2.

1. Kopieer `sjabloon.json` drie keer naar de map `lessen`. Noem de bestanden bijvoorbeeld `sport-pre-a1.json`, `sport-a1.json` en `sport-a2.json`.
2. Verander in elk bestand `id`, `thema` en `niveau`. Het `id` is gelijk aan de naam van het bestand.
3. Schrijf je eigen teksten en vragen. Nieuwe woorden zet je in `woorden.json` en, met de vertaling, in elk bestand in `talen`.
4. Zet het thema in `overzicht.json`.
5. Zet in elk bestand in `talen` de naam van het thema bij `themas`, en de drie zinnen van de eindtaak bij `taken`.
6. Kopieer een bestand in `docent` en schrijf je eigen tips.
7. Verander in `gratis.json` het aantal lessen bij ISK English.
8. Controleer je werk.

## Welke oefeningen kun je gebruiken?

| Soort | Wat doet de leerling? |
|---|---|
| `kies` | Kiest een plaatje of een zin |
| `wijs` | Wijst een ding aan |
| `geef` | Geeft een ding aan de goede persoon |
| `koppel` | Zoekt twee kaarten die bij elkaar horen |
| `volgorde` | Zet plaatjes op volgorde |
| `zin` | Maakt een zin met woordkaarten |
| `dialoog` | Kiest een antwoord in een gesprek |
| `woordbank` | Vult woorden in |
| `rooster` | Kiest een regel in een rooster |
| `plattegrond` | Kiest een plek op de plattegrond |
| `taak` | Praat met een klasgenoot of schrijft een bericht |

Na twee fouten krijgt de leerling later een tweede, andere oefening. Heeft het woord bij `begrip` een plaatje? Dan maakt de website die zelf. Anders schrijf je hem bij `nog`. Kijk in `sjabloon.json` hoe dat werkt.

Staat het antwoord ook in een rooster dat de leerling ziet? Zet dan `"lezen": true` bij de stap. Dan telt de oefening niet als luisteren.

## Een vertaling nakijken

In elk taalbestand staat een `status`:

- `bron`: geschreven door de makers.
- `concept`: nog niet nagekeken door iemand die de taal als moedertaal spreekt.
- `gecontroleerd`: wel nagekeken.

Een lijst om te printen staat op de docentpagina bij Vertalingen en beheer.
Dari (`fa-AF`) is de taal uit Afghanistan. Gebruik daar geen Iraans-Perzische tekst voor.

## Echte opnames toevoegen

Nu leest de computer alles voor. Wil je echte stemmen?

1. Start `node hulp/isk-opnamescript.js`. Je krijgt `opnames/studioscript.csv`.
2. Neem elke regel op. Alleen de kolom Tekst wordt uitgesproken. De namen en de regie niet.
3. Zet de mp3-bestanden in de map `opnames`, met de naam uit het script.
4. Start `node hulp/isk-opnamescript.js koppel`. Een regel zonder opname blijft de computerstem gebruiken.

## Controleren

Start in de map English Hub:

    node hulp/isk-controle.js

Je ziet "Alles klopt", of een lijst met wat er mis is en in welk bestand.

## Bronnen en rechten

- De teksten zijn zelf geschreven voor English Hub. Alle personen zijn verzonnen.
- De tekeningen in `plaatjes` zijn zelf gemaakt voor English Hub. Er zijn geen beelden van anderen gebruikt.
- Het lettertype is Atkinson Hyperlegible Next (SIL Open Font License, zie `lettertype/OFL.txt`). Arabisch schrift en Cyrillisch gebruiken een lettertype dat al op het apparaat staat.
- Er zijn geen opnames. Het geluid komt van de stem op het apparaat van de leerling.
- Pre-A1, A1 en A2 zijn hier een indeling voor deze lessen. Het zijn geen officiële toetsen.
