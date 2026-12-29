'use strict';

// English Hub: de gegevens van de themakalender. De pagina kalender.html en de tip op de homepage gebruiken dit bestand.
// De kalender staat los van Ten Past News en heeft geen internet nodig.
//
// Er zijn drie soorten thema's:
//   maand    een thema voor de hele maand, zonder datum
//   vast     elk jaar op dezelfde dag. Zet de dag in "dag".
//   wissel   elk jaar op een andere dag. Zet per jaar de datum in "data", als jaar-maand-dag. Weet je de datum niet zeker? Laat het jaar dan weg.
//            Is er een vaste regel, zoals de vierde donderdag? Gebruik dan "regel". De datum wordt dan uitgerekend.
//
// ELK JAAR DOEN: vul bij World Book Day, Eurovision en de examens de nieuwe datum in, en zet erachter wanneer je het hebt nagekeken.
// "lessen" is een lijst met nummers van lessen. Eindigt een nummer op /*, dan horen alle niveaus van die les erbij.

const KALENDER = [
  { maand: 9, naam: 'Back to School', soort: 'maand', uitleg: 'Een rustige start: elkaar leren kennen en samen afspraken maken.', lessen: ['les/back-to-school', 'inval/a-new-friend'] },
  { maand: 9, naam: 'Introductions', soort: 'maand', uitleg: 'Jezelf en een ander voorstellen.', lessen: ['inval/a-new-friend', 'speaking/taaldorp/friends'] },
  { maand: 10, naam: 'Black History Month UK', soort: 'maand', uitleg: 'In het Verenigd Koninkrijk is dit in oktober.', lessen: ['les/people-you-should-meet', 'reading/uk/windrush-day/*'] },
  { maand: 10, naam: 'Halloween', soort: 'vast', dag: 31, uitleg: 'De avond voor Allerheiligen.', lessen: ['reading/usa/halloween/*'] },
  { maand: 11, naam: 'Guy Fawkes Night', soort: 'vast', dag: 5, uitleg: 'Vuurwerk en vreugdevuren in Groot-Brittannië. Mensen noemen het ook Bonfire Night.', lessen: ['reading/uk/bonfire-night/*'] },
  { maand: 11, naam: 'Thanksgiving in de VS', soort: 'wissel', regel: { weekdag: 4, nummer: 4 }, regeltekst: 'altijd de vierde donderdag van november', uitleg: 'Families eten samen en staan stil bij wat goed ging.', lessen: ['reading/usa/thanksgiving/*'] },
  { maand: 12, naam: 'Christmas', soort: 'vast', dag: 25, uitleg: 'Kerst in het Verenigd Koninkrijk.', lessen: ['reading/uk/christmas/*'] },
  { maand: 12, naam: 'New Year’s Traditions', soort: 'vast', dag: 31, uitleg: 'Oud en nieuw in verschillende landen.', lessen: ['les/new-year-around-the-world', 'reading/uk/hogmanay/*'] },
  { maand: 1, naam: 'New Year’s Resolutions', soort: 'maand', uitleg: 'Goede voornemens, klein genoeg om te lukken.', lessen: ['les/small-steps'] },
  { maand: 2, naam: 'Valentine’s Day', soort: 'vast', dag: 14, uitleg: 'Over vriendelijke woorden en vriendschap.', lessen: ['les/kind-words'] },
  { maand: 2, naam: 'Black History Month US', soort: 'maand', uitleg: 'In de Verenigde Staten is dit in februari.', lessen: ['les/people-you-should-meet', 'reading/usa/martin-luther-king-day/*'] },
  { maand: 3, naam: 'World Book Day UK', soort: 'wissel', data: { 2027: '2027-03-04' }, bron: ['worldbookday.com', 'https://www.worldbookday.com/'], nagekeken: '29 december 2026', uitleg: 'Een dag over lezen, op scholen in het Verenigd Koninkrijk en Ierland. De dag van UNESCO is op 23 april.', lessen: ['literatuur/first-lines', 'literatuur/one-class-many-books', 'literatuur/the-right-book'] },
  { maand: 3, naam: 'St Patrick’s Day', soort: 'vast', dag: 17, uitleg: 'De nationale feestdag van Ierland.', lessen: ['les/green-day', 'land/ireland'] },
  { maand: 4, naam: 'April Fools’ Day', soort: 'vast', dag: 1, uitleg: 'Grappen, en leren hoe je een bericht controleert.', lessen: ['les/true-or-trick'] },
  { maand: 4, naam: 'Earth Day', soort: 'vast', dag: 22, uitleg: 'Een dag voor het milieu, sinds 1970.', lessen: ['les/less-or-fewer', 'les/a-week-with-less-waste'] },
  { maand: 5, naam: 'Exam Preparation', soort: 'maand', uitleg: 'Eigen oefensets voor vmbo, havo en vwo. Het rooster van dit jaar staat op Examenblad.', bron: ['Examenblad.nl', 'https://www.examenblad.nl/'], lessen: ['examen/vmbo-bb-set', 'examen/vmbo-kb-set', 'examen/vmbo-gltl-set', 'examen/havo-set', 'examen/vwo-set'], meer: ['examens.html', 'Alle examentraining'] },
  { maand: 5, naam: 'Eurovision', soort: 'wissel', data: { 2027: '2027-05-15' }, wat: 'finale', bron: ['eurovision.com', 'https://www.eurovision.com/'], nagekeken: '29 december 2026', uitleg: 'Het Eurovisiesongfestival. De finale is elk jaar op een andere datum.', lessen: ['les/twelve-points'] },
  { maand: 6, naam: 'Summer Holidays', soort: 'maand', uitleg: 'Plannen maken voor reizigers met verschillende wensen.', lessen: ['les/a-holiday-for-four'] },
  { maand: 6, naam: 'Environment', soort: 'maand', uitleg: 'Wat kan een school zelf doen?', lessen: ['les/a-week-with-less-waste', 'les/less-or-fewer'] },
  { maand: 7, naam: 'End-of-Year Activities', soort: 'maand', uitleg: 'Terugkijken op het schooljaar en rustig afsluiten.', lessen: ['les/a-letter-to-september', 'literatuur/creative-tasks'] },
  { maand: 8, naam: 'International Youth Day', soort: 'vast', dag: 12, uitleg: 'Een dag van de Verenigde Naties over jongeren.', lessen: ['les/if-we-were-in-charge'] },
  { maand: 8, naam: 'Travel', soort: 'maand', uitleg: 'Op reis: van het vliegveld tot een eigen reisbureau.', lessen: ['speaking/taaldorp/airport', 'speaking/taaldorp/hotel', 'project/travel-agency', 'project/plan-a-trip-to-london'] },
];
