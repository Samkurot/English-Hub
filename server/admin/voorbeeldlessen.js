'use strict';

// Beheer: twee openbare voorbeeldlessen, voor de pagina "Gratis tools & lessen".
// De eigenaar zet ze klaar met één knop. Het zijn concepten: pas na controle en publicatie kan een bezoeker ze openen.
// Alle zinnen en personen zijn zelf verzonnen.

module.exports = [
  {
    titel: 'Past simple: practice', niveau: 'A2', categorie: 'Grammar',
    werk: {
      vorm: 'vragen', leerdoel: 'I can use the past simple to talk about finished actions.', instructie: 'Read each sentence. Choose or write the right form of the past simple.', onderwijssoort: 'vmbo', leerjaar: '2 en 3', duur: 10, vaardigheden: ['Grammatica'], onderwerp: 'Verleden tijd: I visited my grandad.', bronnen: 'Alle zinnen zijn zelf geschreven.',
      vragen: [
        { soort: 'kies', vraag: 'Yesterday we ___ to the beach by bus.', opties: ['go', 'went', 'goed'], goed: 1, uitleg: '“Go” is an irregular verb. The past simple is “went”.', punten: 1, doel: 'Grammar in a text' },
        { soort: 'typ', vraag: 'Write one word. Last Saturday I ___ (play) football with my cousin.', goed: ['played'], uitleg: 'A regular verb gets -ed: play, played.', punten: 1, doel: 'Grammar in a text' },
        { soort: 'kies', vraag: 'She ___ her umbrella on the train last week.', opties: ['leaved', 'leaves', 'left'], goed: 2, uitleg: '“Leave” is an irregular verb. The past simple is “left”.', punten: 1, doel: 'Grammar in a text' },
        { soort: 'kies', vraag: '___ you see the match last night?', opties: ['Do', 'Did', 'Were'], goed: 1, uitleg: 'Use “did” for a question in the past simple. The other verb does not change: see.', punten: 1, doel: 'Grammar in a text' },
        { soort: 'typ', vraag: 'Write one word. They didn’t ___ (come) to the picnic on Friday.', goed: ['come'], uitleg: 'After “didn’t” the verb does not change: come.', punten: 1, doel: 'Grammar in a text' },
        { soort: 'kies', vraag: 'The shop ___ closed when we got there.', opties: ['was', 'were', 'did'], goed: 0, uitleg: 'Use “was” with one thing: the shop was closed.', punten: 1, doel: 'Grammar in a text' },
        { soort: 'typ', vraag: 'Write one word. The bus ___ (stop) in front of our school.', goed: ['stopped'], uitleg: 'Stop is a short verb. The last letter is doubled: stop, stopped.', punten: 1, doel: 'Grammar in a text' },
        { soort: 'kies', vraag: 'Which sentence is correct?', opties: ['I didn’t went to the library yesterday.', 'I not went to the library yesterday.', 'I didn’t go to the library yesterday.'], goed: 2, uitleg: 'Use “didn’t” with the normal verb: didn’t go.', punten: 1, doel: 'Grammar in a text' },
      ],
      punten: 8, docent: 'Begin met drie zinnen over je eigen weekend. Laat de klas de werkwoorden noemen en verdelen: regelmatig of onregelmatig.',
    },
  },
  {
    titel: 'One evening without power', niveau: 'B1', categorie: 'Reading & Citizenship',
    werk: {
      vorm: 'lezen', leerdoel: 'I can understand the main points and details of a magazine article about an evening in a street.', instructie: 'Read the article first. Then answer the questions. You can go back to the text at any time.', onderwijssoort: 'vmbo-tl, havo', leerjaar: '3 en 4', duur: 20, vaardigheden: ['Lezen'], onderwerp: 'Neighbours helping each other', land: 'UK', bronnen: 'De straat, de personen en de gebeurtenis zijn verzonnen.',
      tekst: { kop: 'The night we met our neighbours', genre: 'Magazine article', inhoud: `When the lights went out in Marsh Lane last Thursday, Leo was in the middle of a video call. His screen turned black, the fridge stopped humming and the whole street was suddenly dark. “At first I was annoyed,” he says. “I had a maths test the next day and all my notes were online.”

After ten minutes there was a knock at the door. It was Mrs Barnes from number 12. She had lived next to Leo’s family for six years, but they had never really talked. She was carrying four candles and a camping stove. “I can make hot chocolate,” she said, “but I need milk.”

By eight o’clock, eleven neighbours were sitting in Leo’s front garden. Somebody brought a guitar. A retired teacher heard about the maths test and explained the difficult parts on the back of an old envelope. “I understood it better than from my online notes,” Leo admits.

The power came back at twenty to ten. A few people clapped, but nobody went home straight away. The street has now decided to switch off the lights for one evening every three months. They call it “Candle Thursday”. Leo passed his test, by the way. He still has the envelope.` },
      vragen: [
        { soort: 'kies', vraag: 'What is this article mainly about?', opties: ['How neighbours got to know each other in the dark.', 'Why a street often has problems with electricity.', 'How a boy prepared for a video call.'], goed: 0, uitleg: 'The neighbours had never really talked. During the evening they met and helped each other.', punten: 1, doel: 'Main idea' },
        { soort: 'kies', vraag: 'Why was Leo annoyed at first?', opties: ['He was cold and hungry.', 'He could not read his notes for a test.', 'His neighbour was making a noise.'], goed: 1, uitleg: 'He had a maths test the next day, and all his notes were online.', punten: 1, doel: 'Understanding details' },
        { soort: 'waar', vraag: 'Leo already knew Mrs Barnes well before that evening.', goed: 1, uitleg: 'She had lived next to his family for six years, but they had never really talked.', punten: 1, doel: 'Understanding details' },
        { soort: 'typ', vraag: 'What did Mrs Barnes need for the hot chocolate? Write one word.', goed: ['milk'], uitleg: 'She said: “I can make hot chocolate, but I need milk.”', punten: 1, doel: 'Finding information' },
        { soort: 'kies', vraag: '“I understood it better than from my online notes.” What does “it” mean here?', opties: ['the guitar music', 'the envelope', 'the maths'], goed: 2, uitleg: 'The retired teacher explained the difficult parts of the maths.', punten: 1, doel: 'Reference words' },
        { soort: 'typ', vraag: 'How many neighbours were sitting in the garden by eight o’clock? Write a number.', goed: ['11', 'eleven'], uitleg: 'Paragraph 3 says: “By eight o’clock, eleven neighbours were sitting in Leo’s front garden.”', punten: 1, doel: 'Finding information' },
        { soort: 'kies', vraag: 'Why does Leo probably still have the envelope?', opties: ['It reminds him of a good evening.', 'He has to give it back to the teacher.', 'There is an important letter in it.'], goed: 0, uitleg: 'The article does not say it directly. But the evening ended well, and he passed his test.', punten: 1, doel: 'Reading between the lines' },
      ],
      punten: 7, docent: 'Vraag vooraf: “Which three things in your house need electricity?” Bespreek de woorden to hum, stove en envelope. Wie klaar is, bedenkt een naam en één regel voor een avond zonder stroom in de eigen straat.',
    },
  },
];
