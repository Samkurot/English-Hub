# Zelf een activiteit toevoegen

Een activiteit is een starter, een les, een spel, een project of iets anders dat je op het bord zet. Elke activiteit is **één bestand**.
Daarin staan de les, de vragen, de antwoorden en een voorbeeld. De website maakt er zelf alles van: de kaart in het zoeken, de lespagina,
het digibord, het leerlingblad en het docentblad. Je hoeft de zoeklijst dus nooit zelf bij te werken.

Heb je een gewone pdf of PowerPoint? Lees dan `hulp/materiaal-toevoegen.md`.

## In vijf stappen

1. Kies een activiteit die lijkt op wat je wilt. Voor een starter is `activiteiten/starter/emoji-challenge-a1.json` een goede.
2. Kopieer het bestand in dezelfde map. Geef de kopie een nieuwe naam met kleine letters en streepjes: `weekend-questions-a2.json`.
   Verander die naam later niet meer. Hij staat in links en in lessen die collega's hebben bewaard.
3. Verander de inhoud. Hieronder staat een compleet voorbeeld.
4. Dubbelklik in de map English Hub op `materiaal-bijwerken`. Klopt er iets niet, dan staat er wat je moet veranderen.
5. Dubbelklik op `test-starten`, zoek je activiteit op en zet hem op het bord.

## Een compleet voorbeeld

Dit kun je zo overnemen. De sleutel staat bij elke vraag (`antwoord`, `ook` en `uitleg`). Het voorbeeld voor de klas staat onder `nakijken`.

```json
{
  "titel": "Weekend Questions",
  "nl": "Vragen over het weekend",
  "zin": "Leerlingen vragen elkaar wat ze dit weekend hebben gedaan.",
  "onderdeel": ["speaking"],
  "niveaus": ["A2"],
  "doelgroepen": ["vmbo", "vmbo-bb", "vmbo-kb"],
  "leerjaren": [2, 3],
  "werkvormen": ["tweetallen"],
  "printer": "nee",
  "apparaat": "nee",
  "zoek": "starter begin van de les weekend past simple",
  "taal": "en",
  "doelen": ["Ik kan vragen wat iemand heeft gedaan."],
  "product": "Elke leerling weet drie dingen over het weekend van de ander.",
  "nodig": ["Digibord, of schrijf de vragen op het bord"],
  "drietal": "In een groepje van drie stelt de derde leerling de vervolgvraag.",
  "stappen": [
    { "min": 2, "kop": "Maak de vragen", "doe": "De klas maakt de vragen af.", "zeg": "Finish the questions.", "blok": "vragen", "kern": true },
    { "min": 3, "kop": "Vraag het je buur", "doe": "Tweetallen stellen elkaar de vragen.", "zeg": "Ask your partner. Then swap." }
  ],
  "blokken": {
    "vragen": {
      "kop": "What did you do?",
      "opdracht": "Finish the questions. Use the past simple.",
      "vragen": [
        { "vraag": "Where ____ you go on Saturday?", "antwoord": "did", "uitleg": "In een vraag over vroeger gebruik je *did*." },
        { "vraag": "What did you ____? (eat)", "antwoord": "eat", "uitleg": "Na *did* komt het hele werkwoord." },
        { "vraag": "Who did you see?", "keuzes": ["My cousin.", "At the station.", "On Sunday."], "antwoord": "A", "uitleg": "*Who* vraagt naar een persoon." }
      ]
    }
  },
  "nakijken": [
    { "kop": "Voorbeeld van een goed gesprek", "inhoud": [ { "lijst": ["Where did you go on Saturday?", "I went to the market with my dad.", "What did you buy?"] } ] }
  ]
}
```

## Wat betekenen de velden?

| Veld | Moet dit? | Wat vul je in? |
| --- | --- | --- |
| titel, nl, zin | ja | de Engelse titel, de Nederlandse naam en één zin over wat de klas doet |
| onderdeel | ja | grammar, reading, listening, writing, speaking of vocabulary |
| niveaus | ja | A1, A2, B1, B2, C1 of C2 |
| doelgroepen, leerjaren, werkvormen | ja | bijvoorbeeld vmbo-kb, klas 3, tweetallen |
| printer, apparaat | ja | `ja` of `nee`. Zo klopt het filter voor een invalles. |
| doelen, product | ja | wat de klas leert, en wat er aan het eind klaar is |
| stappen | ja | elke stap heeft `min` (minuten), `kop` en `doe`. De lestijd telt de website zelf op. |
| zeg | nee | wat jij in het Engels zegt |
| blok | nee | de naam van het blok dat bij deze stap op het bord komt |
| kern | nee | `true` als deze stap niet weg mag bij "Ik heb minder tijd" |
| drietal, snelle, letop | nee | bij een oneven aantal, voor snelle leerlingen, en tips voor jou |
| bron | nee | `naam`, `adres` en `bij`. Zet bij `bij` wanneer je hem hebt bekeken: "bekeken op 29 december 2026". |
| gelezen | nee | de datum waarop jij de les hebt nagelezen, zoals "30 december 2026". De controle telt dit mee. |

Een woord tussen sterretjes wordt vet: `*did*`. Drie of meer lage streepjes worden een invulplek: `____`.
Zet geen nummer voor een vraag. Dat doet de website.

## Meer dan één lestijd, meer dan één les

- **Een korte en een lange versie.** Gebruik `routes` in plaats van `stappen`:
  `"routes": [ { "naam": "Korte les", "stappen": [ … ] }, { "naam": "Hele les", "stappen": [ … ] } ]`. De eerste staat klaar.
- **Een project met meer lesuren.** Gebruik `lessen`. Elke les heeft een `naam`, een `product`, een `controle` en stappen van samen 45 minuten.
- **Steun en verdieping.** Zet in een blok `{ "support": [ … ] }`, `{ "standard": [ … ] }` of `{ "challenge": [ … ] }`.

## Bouwstenen voor een blok

Een blok zonder vragen heeft `inhoud`. Dat is een rijtje. Een gewone zin mag zo. Verder kun je kiezen uit:

| Bouwsteen | Voorbeeld |
| --- | --- |
| kop, nl, groot | `{ "kop": "Before you read" }`, `{ "nl": "Lees eerst de vragen." }` |
| lijst, stappen, abc | `{ "lijst": ["first", "second"] }` |
| woorden | `{ "woorden": [["a ticket", "een kaartje", "I bought a ticket."]] }` |
| tabel | `{ "tabel": { "kop": ["Time", "Place"], "rijen": [["9.00", "Room 2"]] } }` |
| tekst | `{ "tekst": { "kop": "The lost bag", "genre": "Short story", "alineas": ["Paragraph one.", "Paragraph two."] } }` |
| rollen | `{ "rollen": [ { "naam": "A · Tourist", "inhoud": ["You need a ticket."] } ] }` |
| kaartjes | `{ "kaartjes": [["hot", "cold"]] }` om uit te knippen |
| schrijf, oppapier | schrijflijnen: `{ "schrijf": 6 }`. Met `oppapier` staan ze alleen op het blad. |
| beeld | `{ "beeld": { "adres": "fotos/naam.webp", "alt": "Wat je op de foto ziet" } }` |
| toon | `{ "toon": { "knop": "Show an example", "inhoud": ["…"] } }`. Dit staat pas op het bord als jij klikt. |

## Per soort

| Map | Let op |
| --- | --- |
| starter, les, inval | zoals het voorbeeld hierboven |
| spel | de regels en kaartjes staan bij `spel`. Een nieuw spel vraagt ook code in `js/spel`. Nieuwe kaartjes toevoegen kan zonder code. |
| project | gebruik `lessen` en zet onder `nakijken` een kop die begint met "Beoordelen". Dan krijgt het project het label Rubric. |
| land | heeft ook `land` met de feiten. Zet bij elk getal een bron met datum. |
| film | zet `kijktijd` apart. Zo telt die niet mee in de lestijd. Noem geen tijdcodes die je niet zelf hebt gemeten. |
| literatuur | gebruik alleen je eigen teksten, of teksten waar geen auteursrecht meer op zit |
| woorden, examen | kijk eerst naar een bestaand bestand. Gebruik geen echte examenvragen. |
| worlddesk | een opdracht met twee landenboekjes, voor `world-desk.html`. Zet bij `desk` de twee landen, het thema en de centrale vraag. Zet bij `boekjes` per rol het bestand, de bladzijde, het hoofdstuk en de kopjes. Het blok van rol A en het blok van rol B krijgen elk alleen de eigen bron. Kijk naar `january-suitcase-a2.json`. |

## Eén keer per jaar

- Open `js/kalendergegevens.js`. Vul de nieuwe datums in van World Book Day, Eurovision en de examens. Zet erbij wanneer je dat hebt nagekeken.
- Start `node hulp/inhoudscontrole.js`. Je ziet welke bronnen ouder zijn dan een jaar.

## Let op

- Alles in de map `activiteiten` is openbaar zodra de website online staat. Ook de antwoorden.
- Zet er dus geen toetsen, namen van leerlingen of betaald materiaal in.
