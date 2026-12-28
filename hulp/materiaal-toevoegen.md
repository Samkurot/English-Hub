# Zelf materiaal toevoegen

Alle pagina's gebruiken één lijst: `materiaal.json`. Die lijst typ je nooit zelf. De computer maakt hem.

## Een los bestand toevoegen

Je hebt bijvoorbeeld een werkblad als pdf.

1. Zet het bestand in de map `eigen`. Gebruik geen spaties in de naam: `past-simple-quiz.pdf`.
2. Open `eigen/lijst.json` in VS Code. Zet je materiaal tussen de haken `[` en `]`:

```json
[
  {
    "naam": "past-simple-quiz",
    "titel": "Past simple quiz",
    "nl": "Quiz over de verleden tijd",
    "zin": "De klas maakt in tweetallen tien zinnen af.",
    "onderdeel": ["grammar"],
    "niveaus": ["A2"],
    "minuten": [15],
    "werkvormen": ["tweetallen"],
    "bestanden": [
      { "soort": "werkblad", "bestand": "past-simple-quiz.pdf" },
      { "soort": "antwoorden", "bestand": "past-simple-quiz-antwoorden.pdf" }
    ]
  }
]
```

3. Sla op. Dubbelklik in de map English Hub op `materiaal-bijwerken`. Klopt er iets niet? Dan staat er wat je moet veranderen.
4. Dubbelklik op `test-starten` en zoek je materiaal op.

Nog een bestand erbij? Zet dan een komma na de laatste `}` en begin een nieuw blok.

### Wat kun je invullen?

| Veld | Moet dit? | Wat vul je in? |
| --- | --- | --- |
| naam | ja | kleine letters, cijfers en streepjes. Verander dit later niet meer. |
| titel | ja | de titel op de kaart |
| zin | ja | één zin over wat de klas doet |
| onderdeel | ja | grammar, reading, listening, writing of speaking |
| niveaus | ja | Pre-A1, A1, A2, B1 of B2 |
| bestanden | ja | soort: werkblad, presentatie, lesplan, audio, transcript, rolkaarten, antwoorden, voorbeeldtekst of rubric |
| nl | nee | de Nederlandse naam |
| minuten | nee | de lestijd. Vul dit alleen in als je het weet. |
| werkvormen | nee | individueel, tweetallen, groepjes of klassikaal |
| doelgroepen | nee | isk, vmbo, vmbo-bb, vmbo-kb, vmbo-gl/tl, havo of vwo |
| onderwerpen | nee | een onderwerp van grammatica, met de naam uit `js/onderwerpen.js`, zoals past-tenses |
| zoek | nee | extra woorden waarop je het wilt vinden |

### Let op

- Alles in de map `eigen` is openbaar zodra de website online staat. Ook de antwoorden.
- Zet er geen toetsen, namen van leerlingen of betaald materiaal in.

## Een gewone les toevoegen

De lessen van Grammar, Reading, Listening, Writing, Taaldorp, ISK English en Vocational English hebben elk een eigen map met een bestand `overzicht.json`. Staat een nieuwe les in dat overzicht? Start dan `materiaal-bijwerken`. De les staat daarna vanzelf in het zoeken, in de overzichten en op een lespagina. Een nieuwe les over grammatica zet je ook bij een onderwerp in `js/onderwerpen.js`.

## Het menu veranderen

Het hele menu staat in `js/kop.js`, bij `MENU`. Alle pagina's volgen vanzelf.

## Later uitbreiden

Deze groepen staan nog niet in het menu, want er is nog geen of te weinig materiaal voor. Zet een groep er pas bij als er echt iets te openen is.

| Groep | Wat hoort erin? | Waar komt het? |
| --- | --- | --- |
| Vocabulary | woordenlijsten per thema, irregular verbs, idioms en phrasal verbs, om te printen | eigen plek in het hoofdmenu |
| Activities | starters, exit tickets, energisers en spreekspellen, met instructie, tijd en benodigdheden | onder Resources |
| Assessment | toetsen, rubrics, mock exams, antwoordmodellen en nakijkinstructies | eigen plek in het hoofdmenu |
| Topics | cultuur, landen, actualiteit, verhalen en projecten met andere vakken | onder Resources |
| Extra tools | lesplanner, timer, toetsgenerator | onder Tools |

Echte toetsen horen niet op een openbare website. Regel daarvoor eerst toegang met een controle op de server.
