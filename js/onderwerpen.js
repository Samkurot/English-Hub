'use strict';

// English Hub: welke lessen horen bij welk stuk grammatica?
//
// Deze lijst gebruiken we op veel plekken: bij het zoeken, op de pagina Grammar en bij de PowerPoints en werkbladen.
// hulp/materiaal-lijst.js maakt er ook de lijst met al het materiaal mee (materiaal.json).
//
//   id       het korte woord in het adres: grammar.html?onderwerp=present-perfect
//   naam     de Engelse naam
//   nl       de Nederlandse naam
//   groep    onder welk kopje het onderwerp staat op de pagina Grammar
//   zoek     andere woorden waarop een docent kan zoeken
//   lessen   de lessen, met de naam van hun bestand. Een les mag bij meer onderwerpen horen.

const GRAMMATICAGROEPEN = [
  { naam: 'Tenses', nl: 'Werkwoordstijden' },
  { naam: 'Verbs', nl: 'Werkwoorden' },
  { naam: 'Word Order', nl: 'Woordvolgorde, vragen en ontkenningen' },
  { naam: 'Sentences', nl: 'Langere zinnen' },
  { naam: 'Conditionals', nl: 'Zinnen met if en wensen' },
  { naam: 'Articles & Nouns', nl: 'Lidwoorden en naamwoorden' },
  { naam: 'Pronouns', nl: 'Voornaamwoorden en bezit' },
  { naam: 'Quantifiers', nl: 'Hoeveelheden' },
  { naam: 'Comparisons', nl: 'Vergelijken, bijvoeglijke naamwoorden en bijwoorden' },
  { naam: 'Prepositions', nl: 'Voorzetsels' },
];

const GRAMMATICA = [
  { id: 'present-tenses', naam: 'Present tenses', nl: 'tegenwoordige tijd', groep: 'Tenses', zoek: 'present simple, present continuous', lessen: ['present-simple', 'present-simple-not', 'present-simple-questions', 'present-continuous', 'present-continuous-questions', 'simple-or-continuous', 'state-verbs', 'how-often', 'present-simple-b1', 'present-continuous-b1', 'simple-or-continuous-b1', 'present-tenses-b2', 'state-verbs-b2', 'always-ing'] },
  { id: 'past-tenses', naam: 'Past tenses', nl: 'verleden tijd', groep: 'Tenses', zoek: 'past simple, past continuous, vroeger', lessen: ['was-were', 'past-regular', 'past-irregular', 'past-did', 'past-irregular-2', 'past-questions', 'there-was', 'past-continuous', 'past-simple-or-continuous', 'used-to', 'past-perfect', 'past-perfect-or-past', 'past-tenses', 'used-to-would', 'was-going-to', 'past-simple-b1', 'past-continuous-b1', 'past-simple-or-continuous-b1', 'past-tenses-b2', 'past-habits-b2', 'past-perfect-b2', 'past-perfect-continuous', 'past-perfect-simple-or-continuous', 'narrative-tenses-b2', 'future-in-the-past'] },
  { id: 'present-perfect', naam: 'Present perfect', nl: 'voltooide tijd', groep: 'Tenses', zoek: 'voltooid tegenwoordige tijd', lessen: ['present-perfect', 'present-perfect-not', 'ever-never', 'just-already-yet', 'for-since', 'perfect-or-past', 'present-perfect-continuous', 'perfect-simple-or-continuous', 'so-far-recently', 'present-perfect-b1', 'just-already-yet-b1', 'for-since-b1', 'perfect-or-past-b1', 'present-perfect-b2', 'perfect-continuous-b2', 'first-time'] },
  { id: 'future', naam: 'Future', nl: 'toekomende tijd', groep: 'Tenses', zoek: 'toekomst', lessen: ['going-to', 'will', 'present-continuous-future', 'will-or-going-to', 'shall', 'present-simple-future', 'future-continuous', 'as-soon-as-until', 'was-going-to', 'will-b1', 'going-to-b1', 'will-or-going-to-b1', 'future-forms-b2', 'future-continuous-b2', 'future-perfect', 'future-continuous-or-perfect', 'future-perfect-continuous', 'future-time-clauses', 'about-to-bound-to', 'future-in-the-past'] },
  { id: 'to-be', naam: 'To be', nl: 'zijn', groep: 'Tenses', zoek: 'verb to be', lessen: ['to-be', 'to-be-not', 'to-be-questions', 'short-forms', 'there-is', 'was-were', 'there-was'] },
  { id: 'to-have', naam: 'To have', nl: 'hebben', groep: 'Tenses', zoek: 'have got, has got', lessen: ['have-has', 'have-got'] },
  { id: 'questions', naam: 'Questions', nl: 'vragen', groep: 'Word Order', zoek: 'vragen stellen, vraagwoorden, wh-questions', lessen: ['to-be-questions', 'present-simple-questions', 'question-words', 'present-continuous-questions', 'much-many', 'past-did', 'past-questions', 'present-perfect-not', 'polite-requests', 'who-questions', 'how-long-which', 'tag-questions', 'indirect-questions', 'who-for', 'reported-questions', 'questions-b1', 'tag-questions-b1', 'questions-b2', 'negative-questions', 'tag-questions-b2', 'reported-questions-b2'] },
  { id: 'negatives', naam: 'Negatives', nl: 'ontkenningen', groep: 'Word Order', zoek: 'negative, ontkennend', lessen: ['to-be-not', 'present-simple-not', 'present-continuous-questions', 'past-did', 'present-perfect-not', 'dont-have-to', 'something-nothing', 'either-neither-both', 'most-of-none-of', 'negative-questions', 'hope-so-nor', 'each-every-either', 'negative-inversion'] },
  { id: 'so-and-neither', naam: 'So and neither', nl: 'ik ook en ik ook niet', groep: 'Word Order', zoek: 'too, either, me too', lessen: ['me-too'] },
  { id: 'modal-verbs', naam: 'Modal verbs', nl: 'hulpwerkwoorden', groep: 'Verbs', zoek: 'modals', lessen: ['can', 'must-have-to', 'could', 'should', 'dont-have-to', 'may-might', 'polite-requests', 'shall', 'able-to', 'must-be-cant-be', 'allowed-to', 'had-better-ought-to', 'would-rather-prefer', 'passive-modals', 'must-have-to-b1', 'should-b1', 'may-might-b1', 'modals-b2', 'deduction-now', 'deduction-past', 'should-have', 'could-would-have', 'neednt-have', 'passive-modals-b2'] },
  { id: 'gerund-and-infinitive', naam: 'Gerund and infinitive', nl: 'werkwoord met ing of to', groep: 'Verbs', zoek: 'ing-vorm, hele werkwoord, verb patterns', lessen: ['like-ing', 'want-would-like', 'verb-to', 'verb-ing', 'go-swimming', 'to-for-purpose', 'want-someone-to', 'gerund-or-infinitive', 'stop-remember-try', 'gerund-as-subject', 'easy-to', 'make-let', 'what-to-do', 'be-used-to', 'gerund-infinitive-b2', 'gerund-expressions', 'meaning-change-b2', 'see-someone-do', 'too-enough-to', 'kind-of-you', 'passive-to-ing', 'reporting-verbs-to', 'reporting-verbs-ing'] },
  { id: 'irregular-verbs', naam: 'Irregular verbs', nl: 'onregelmatige werkwoorden', groep: 'Tenses', zoek: '', lessen: ['past-irregular', 'past-irregular-2', 'irregular-verbs-3'] },
  { id: 'articles', naam: 'Articles', nl: 'lidwoorden', groep: 'Articles & Nouns', zoek: '', lessen: ['a-an', 'a-or-the', 'the-or-nothing', 'articles-places', 'articles-b1', 'articles-b2'] },
  { id: 'nouns', naam: 'Nouns', nl: 'zelfstandige naamwoorden', groep: 'Articles & Nouns', zoek: 'plurals, plural nouns, meervoud', lessen: ['plurals', 'plurals-irregular', 'uncountable-nouns', 'compound-nouns', 'countable-uncountable-b2', 'subject-verb-agreement', 'noun-suffixes'] },
  { id: 'pronouns', naam: 'Pronouns', nl: 'voornaamwoorden', groep: 'Pronouns', zoek: '', lessen: ['pronouns', 'this-that', 'mine-yours', 'me-him-her', 'one-ones', 'myself-yourself', 'something-nothing', 'each-other', 'another-other', 'it-there', 'whatever-whoever'] },
  { id: 'possessives', naam: 'Possessives', nl: 'bezit', groep: 'Pronouns', zoek: 'van wie iets is', lessen: ['my-your', 'possessive-s', 'mine-yours', 'possessive-of', 'friend-of-mine', 'whose-when'] },
  { id: 'quantifiers', naam: 'Quantifiers', nl: 'hoeveelheden', groep: 'Quantifiers', zoek: 'telbaar, ontelbaar, countable, uncountable', lessen: ['some-any', 'much-many', 'a-few-a-little', 'too-enough', 'too-much-too-many', 'all-every-both', 'uncountable-nouns', 'most-of-none-of', 'either-neither-both', 'quantifiers-b1', 'countable-uncountable-b2', 'quantifiers-b2', 'each-every-either'] },
  { id: 'adjectives', naam: 'Adjectives', nl: 'bijvoeglijke naamwoorden', groep: 'Comparisons', zoek: '', lessen: ['adjectives', 'bored-boring', 'adjective-order', 'look-like', 'strong-adjectives', 'two-hour-film', 'adverbs-b1', 'adjective-prepositions-b2', 'too-enough-to', 'kind-of-you', 'adjective-suffixes'] },
  { id: 'adverbs', naam: 'Adverbs', nl: 'bijwoorden', groep: 'Comparisons', zoek: '', lessen: ['always-never', 'adverbs', 'how-often', 'maybe-probably', 'too-enough', 'more-slowly', 'really-quite', 'actually-fortunately', 'still-any-more', 'only-even-also', 'adverbs-b1', 'hard-hardly', 'adverb-position', 'negative-inversion'] },
  { id: 'comparison', naam: 'Comparison', nl: 'trappen van vergelijking', groep: 'Comparisons', zoek: 'vergelijken, comparatives, superlatives', lessen: ['comparatives', 'superlatives', 'as-as', 'much-bigger', 'more-slowly', 'the-more-the-better', 'as-like', 'comparatives-b1', 'as-as-b1', 'comparatives-b2'] },
  { id: 'prepositions', naam: 'Prepositions', nl: 'voorzetsels', groep: 'Prepositions', zoek: '', lessen: ['prepositions-place', 'prepositions-time', 'prepositions-movement', 'in-bed-by-bus', 'good-at', 'during-until-by', 'depend-on', 'by-without-instead', 'who-for', 'prepositions-b1', 'adjective-prepositions-b2', 'verb-prepositions-b2', 'noun-prepositions-b2', 'prepositional-phrases-b2', 'relative-prepositions'] },
  { id: 'conjunctions-and-linking-words', naam: 'Conjunctions and linking words', nl: 'voegwoorden en signaalwoorden', groep: 'Sentences', zoek: 'verbindingswoorden', lessen: ['and-but-because', 'when-before-after', 'think-hope-say', 'first-then-finally', 'although-however', 'because-of', 'as-since-whereas', 'so-that', 'so-such', 'either-neither-both', 'as-soon-as-until', 'conjunctions-b1', 'future-time-clauses', 'provided-otherwise', 'so-such-that', 'contrast-b2', 'cause-result-b2', 'purpose-b2', 'addition-b2'] },
  { id: 'conditionals', naam: 'Conditionals', nl: 'zinnen met if', groep: 'Conditionals', zoek: 'voorwaarde', lessen: ['zero-conditional', 'first-conditional', 'second-conditional', 'first-or-second-conditional', 'unless-in-case', 'wish', 'zero-conditional-b1', 'first-conditional-b1', 'third-conditional', 'zero-first-conditional-b2', 'second-conditional-b2', 'third-conditional-b2', 'mixed-conditional-now', 'mixed-conditional-then', 'conditionals-could-might', 'provided-otherwise'] },
  { id: 'wishes-and-unreal-past', naam: 'Wishes and unreal past', nl: 'wensen', groep: 'Conditionals', zoek: 'wish, if only, spijt', lessen: ['wish', 'wish-now', 'wish-past', 'wish-would', 'its-time-rather', 'as-if'] },
  { id: 'passive', naam: 'Passive', nl: 'lijdende vorm', groep: 'Verbs', zoek: 'passive voice, passief', lessen: ['passive-present', 'passive-past', 'passive-modals', 'passive-perfect', 'passive-continuous', 'have-something-done', 'passive-present-b1', 'passive-past-b1', 'passive-b2', 'passive-continuous-perfect-b2', 'passive-modals-b2', 'passive-two-objects', 'passive-to-ing', 'it-is-said-that', 'have-get-done'] },
  { id: 'relative-clauses', naam: 'Relative clauses', nl: 'betrekkelijke bijzinnen', groep: 'Sentences', zoek: 'bijvoeglijke bijzinnen', lessen: ['who-which-where', 'whose-when', 'relative-without-who', 'non-defining', 'who-which-that-b1', 'relative-clauses-b2', 'non-defining-b2', 'relative-prepositions', 'which-comment', 'some-of-whom', 'reduced-relative'] },
  { id: 'reported-speech', naam: 'Reported speech', nl: 'indirecte rede', groep: 'Sentences', zoek: 'indirect speech', lessen: ['reported-statements', 'reported-questions', 'reported-orders', 'reporting-verbs', 'say-tell-b1', 'reported-statements-b2', 'reported-questions-b2', 'reporting-verbs-to', 'reporting-verbs-ing', 'suggest-that'] },
  { id: 'phrasal-verbs', naam: 'Phrasal verbs', nl: 'werkwoorden van twee of drie woorden', groep: 'Verbs', zoek: '', lessen: ['phrasal-verbs', 'phrasal-verbs-2', 'phrasal-verbs-b2', 'phrasal-verbs-three-b2'] },
  { id: 'imperatives', naam: 'Imperatives', nl: 'gebiedende wijs', groep: 'Verbs', zoek: '', lessen: ['imperatives'] },
  { id: 'word-order', naam: 'Word order', nl: 'woordvolgorde', groep: 'Word Order', zoek: 'zinsbouw, sentence structure', lessen: ['always-never', 'place-before-time', 'adjective-order', 'give-it-to-me', 'indirect-questions', 'questions-b2', 'adverb-position', 'negative-inversion', 'cleft-it', 'cleft-what'] },
  { id: 'participle-clauses', naam: 'Participle clauses', nl: 'korte bijzinnen', groep: 'Sentences', zoek: 'deelwoord, beknopte bijzinnen', lessen: ['participle-ing', 'participle-having-ed', 'reduced-relative'] },
  { id: 'emphasis', naam: 'Emphasis', nl: 'nadruk', groep: 'Word Order', zoek: 'cleft sentences, inversion', lessen: ['cleft-it', 'cleft-what', 'emphatic-do', 'negative-inversion'] },
  { id: 'word-formation', naam: 'Word formation', nl: 'woorden maken', groep: 'Articles & Nouns', zoek: 'woordvorming, prefixes, suffixes, voorvoegsels, achtervoegsels', lessen: ['compound-nouns', 'prefixes-b2', 'noun-suffixes', 'adjective-suffixes'] },
  { id: 'ordinal-numbers', naam: 'Ordinal numbers', nl: 'rangtelwoorden', groep: 'Articles & Nouns', zoek: '', lessen: ['first-second-third'] },
];

if (typeof module !== 'undefined') module.exports = { GRAMMATICA, GRAMMATICAGROEPEN };   // voor hulp/materiaal-lijst.js en de tests
