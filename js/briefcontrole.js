'use strict';

// English Hub: de briefcontrole.
//
// Dit is geen AI en geen cijfer. Het zijn vaste regels die de computer kan nalopen:
// staat er een aanhef, past de afsluiting erbij, zijn er alinea's, enzovoort.
// Of de inhoud goed is, bekijkt de leerling zelf met de checklist. Daarna kijkt de docent.
//
// Zo gebruik je het:
//   Briefcontrole.controleer(tekst, eis)
//   eis = { soort: 'formeel', vorm: 'letter', woorden: [60, 100], aanhef: 'naam', titel: 'Ms', naam: 'Harris' }
// Soorten: 'formeel', 'semiformeel' en 'informeel' voor brieven en e-mails.
// Een artikel, verhaal of recensie is 'neutraal'. Een essay is 'essay' en een verslag is 'verslag'.
// Extra eisen: datum (de brief begint met de datum), titel: true, tussenkoppen: 3 en beginzin: '…'.
// Je krijgt een lijst terug met meldingen: { soort: 'letop' | 'tip' | 'goed', over, nl, en }

const Briefcontrole = (() => {
  // Waar een melding over gaat, in het Nederlands en in het Engels
  const OVER = {
    lengte: ['Lengte', 'Length'], onderwerp: ['Onderwerp', 'Subject'], aanhef: ['Aanhef', 'Greeting'], slot: ['Afsluiting', 'Ending'],
    naam: ['Naam', 'Name'], toon: ['Toon', 'Tone'], indeling: ['Indeling', 'Layout'], verbinden: ['Verbinden', 'Linking'],
    datum: ['Datum', 'Date'], titel: ['Titel', 'Title'], koppen: ['Tussenkopjes', 'Headings'], begin: ['Eerste zin', 'First sentence'],
    vragen: ['Vragen', 'Questions'], grammatica: ['Grammatica', 'Grammar'], woorden: ['Woorden', 'Vocabulary'], spelling: ['Spelling', 'Spelling'],
  };

  // Telt woorden. “It's” is één woord, en een los streepje telt niet mee.
  const telWoorden = (tekst) => (tekst.match(/[\p{L}\p{N}£€$]+(?:[’'\-.,:/@][\p{L}\p{N}]+)*/gu) ?? []).length;

  const AANHEF = /^(dear|hi|hello|hey|good (?:morning|afternoon|evening)|to whom it may concern)\b/i;
  const FORMEEL_SLOT = /^(yours (?:faithfully|sincerely|truly)|sincerely(?: yours)?|(?:with )?(?:kind|best|warm)(?:est)? regards|regards|(?:yours )?respectfully)\b/i;
  const INFORMEEL_SLOT = /^((?:with )?best wishes|many thanks(?=,?$)|all the best|good luck|take care|lots of love|with love|love(?: from)?|see you(?: soon| then| later| there)?|speak soon|talk soon|write (?:back )?soon|bye(?: for now)?|cheers|hugs(?: and kisses)?|big hug|best|your friend|yours|xx+|xoxo)\b/i;
  const RAAR_SLOT = /^(greetings|greets|with (?:friendly|kind) greetings|friendly greetings|many greetings)\b/i;

  // Knipt een brief in stukken: aanhef, alinea's, afsluiting en naam
  function knip(tekst) {
    const regels = tekst.split('\n').map((regel) => regel.trim()).filter(Boolean);
    const begin = regels.findIndex((regel) => AANHEF.test(regel));
    // De afsluiting is een korte regel in de laatste paar regels
    let eind = -1;
    regels.forEach((regel, i) => {
      if (i > begin && i >= regels.length - 4 && telWoorden(regel) <= 6 && [FORMEEL_SLOT, INFORMEEL_SLOT, RAAR_SLOT].some((soort) => soort.test(regel))) eind = eind < 0 ? i : eind;
    });
    return {
      aanhef: regels[begin] ?? '',
      slot: regels[eind] ?? '',
      naam: eind < 0 ? '' : regels.slice(eind + 1).join(' ') || regels[eind].split(',').slice(1).join(',').trim(),
      alineas: regels.slice(begin + 1, eind < 0 ? undefined : eind),
    };
  }

  // Een titel of tussenkop is een korte regel zonder punt aan het einde
  const isTitel = (regel) => telWoorden(regel) <= 12 && !/[.,:;”"]$/.test(regel);
  const isKop = (regel) => telWoorden(regel) <= 8 && !/[.,;!?”"’']$/.test(regel);

  // Knipt een andere tekst (artikel, essay, verhaal, verslag, recensie) in stukken: titel, tussenkopjes en alinea's
  function knipTekst(tekst) {
    const regels = tekst.split('\n').map((regel) => regel.trim()).filter(Boolean);
    const titel = regels.length > 1 && isTitel(regels[0]) ? regels.shift() : '';
    return { titel, koppen: regels.filter(isKop), alineas: regels.filter((regel) => !isKop(regel)) };
  }

  // Maakt twee zinnen vergelijkbaar: zonder hoofdletters, leestekens en soorten aanhalingstekens
  const plat = (zin) => zin.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  // Een datum in het Brits Engels: eerst de dag, dan de maand als woord
  const MAAND = '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
  const DAG = '(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,? )?';
  const DATUM_GOED = new RegExp(`^${DAG}\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MAAND},?(?: \\d{4})?$`);
  const DATUM_US = new RegExp(`^${DAG}${MAAND} \\d{1,2}(?:st|nd|rd|th)?,?(?: \\d{4})?$`);
  const DATUM_CIJFERS = /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/;
  const DATUM_RAAR = /\b\d{1,2}(?:st|nd|rd|th|e)?\b.*\b(?:jan|feb|maart|mar|apr|mei|may|jun|jul|aug|sep|okt|oct|nov|dec)\p{L}*|\b(?:jan|feb|maart|mar|apr|mei|may|jun|jul|aug|sep|okt|oct|nov|dec)\p{L}*\.? \d{1,2}\b/iu;

  // Zoekt alle stukjes die bij een patroon passen, zonder dubbele
  const zoekAlle = (tekst, patroon) => [...new Set([...tekst.matchAll(patroon)].map((m) => m[0].trim().replace(/\s+/g, ' ')))];
  const opsomming = (lijst) => lijst.slice(0, 5).map((woord) => `“${woord}”`).join(', ');

  const KORTE_VORM = /\b(?:(?:it|that|there|here|he|she|what|who|where|how|let)[’']s|\w+[’'](?:ve|re|ll|m|d)|\w+n[’']t)\b/gi;
  const CHATTAAL = /\b(?:u|ur|gr8|lol|omg|thx|thnx|plz|pls|cuz|btw|idk|brb|2day|2morrow|b4)\b/gi;
  const SPREEKTAAL = /\b(?:wanna|gonna|gotta|guys|(?:so|really|very|pretty|super|is|was) cool(?! (?:in|and|for|there|here|enough|air|water))|awesome|asap|yeah|yep|nope|dude|stuff|cheers|kinda)\b/gi;
  const STIJF = /\b(?:i am writing to (?:inform|enquire|request)|i look forward to (?:hearing from you|your reply|receiving)|hereby|furthermore|inform you|please find|i would be grateful|do not hesitate|regarding)\b/gi;
  const VERBINDERS = {
    a1: /\b(?:and|but|because|so|then|or)\b/gi,
    a2: /\b(?:and|but|because|so|then|or|when|after|before|also|first)\b/gi,
    b1: /\b(?:and|but|because|so|however|although|also|too|while|when|if|then|after|before|until|first|finally|suddenly|unfortunately|luckily|for example|instead|which|who|since|as soon as|even though)\b/gi,
    b2: /\b(?:whereas|despite|nevertheless|moreover|furthermore|for this reason|in conclusion|in my opinion|unless|even if|as long as|once|but|because|so|however|although|though|therefore|as a result|in addition|also|while|since|unfortunately|for example|instead|still|anyway|until|by the way|when|if|which|who|then|perhaps|especially|even though|on the other hand|firstly|first|finally|alternatively)\b/gi,
  };

  // Vaste fouten die de computer bijna altijd goed herkent: [patroon, soort, over, Nederlands, Engels]
  const FOUTEN = [
    [/\binformations\b/i, 'letop', 'woorden', '“Information” heeft in het Engels geen meervoud.', '“Information” has no plural in English.'],
    [/\badvices\b/i, 'letop', 'woorden', '“Advice” heeft in het Engels geen meervoud.', '“Advice” has no plural. Write “some advice”.'],
    [/\bi(?: am|[’']m)(?: \w+ly)? agree\b/i, 'letop', 'grammatica', '“Agree” is zelf al een werkwoord. Is “am” hier nodig?', '“Agree” is a verb. Do you need “am” here?'],
    [/\blook(?:ing)? forward to (?:hear|see|meet|receive|visit|read|get)\b/i, 'letop', 'grammatica', 'Na “look forward to” komt een werkwoord met -ing.', 'After “look forward to” we use a verb with -ing.'],
    [/\b(?:could|can|would) you to \w+/i, 'letop', 'grammatica', 'Na “could you” komt het werkwoord zonder “to”.', 'After “could you” we use the verb without “to”.'],
    [/\bthanks you\b/i, 'letop', 'grammatica', 'Het is “Thank you” of “Thanks”, niet allebei.', 'Write “Thank you” or “Thanks”, not both.'],
    [/\bif i would be\b/i, 'letop', 'grammatica', 'Na “if” gebruik je hier geen “would”. Kijk naar “If I were you”.', 'Do not use “would” after “if” here. Think of “If I were you”.'],
    [/\bhow is it with you\b/i, 'letop', 'woorden', 'Dit is een Nederlandse zin met Engelse woorden. Hoe vraag je het in het Engels?', 'This is a Dutch sentence with English words. How do you ask this in English?'],
    [/\bi have (?:1\d|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen) years?\b(?! of| experience)/i, 'letop', 'grammatica', 'Bij je leeftijd gebruik je “I am”, niet “I have”.', 'For your age we use “I am”, not “I have”.'],
    [/\bsince (?:two|three|four|five|six|seven|eight|nine|ten|\d{1,2}|a few|many) (?:days|weeks|months|years)\b(?! ago)/i, 'letop', 'grammatica', 'Bij een periode gebruik je “for”, bij een beginpunt “since”.', 'We use “for” with a period and “since” with a starting point.'],
    [/\btell me (?:when|where|what|what time|how much|how long|how many|why) (?:does|do|did)\b/i, 'letop', 'grammatica', 'Na “tell me …” gebruik je de woordvolgorde van een gewone zin, zonder “does” of “do”.', 'After “tell me …” use the word order of a normal sentence, without “does” or “do”.'],
    [/\binterested for\b/i, 'letop', 'grammatica', 'Welk voorzetsel hoort bij “interested”?', 'Which preposition goes with “interested”?'],
    [/\bquestion over\b/i, 'letop', 'grammatica', 'Welk voorzetsel hoort bij “question”? Het is niet “over”.', 'Which preposition goes with “question”? It is not “over”.'],
    [/\bon (?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d{1,2}) o[’']clock\b/i, 'letop', 'grammatica', 'Bij een tijd op de klok gebruik je “at”.', 'We use “at” with a time on the clock.'],
    [/\bin the weekend\b/i, 'tip', 'grammatica', 'In Brits Engels zeg je “at the weekend”.', 'In British English we say “at the weekend”.'],
    [/\b(?:have|has) (?:\w+ly )?(?:seen|been|gone|bought|lost|visited|played|watched|ordered|broken|made|booked) (?:\S+ ){0,5}?(?:yesterday|last (?:week|weekend|month|year|night|saturday|sunday|monday|friday))\b/i, 'tip', 'grammatica', 'Bij “yesterday” of “last week” past meestal de past simple.', 'With “yesterday” or “last week” we usually use the past simple.'],
    [/\b(?:dont|cant|didnt|doesnt|isnt|arent|wasnt|couldnt|wouldnt|havent|hasnt|im|ive|youre|thats|theres)\b/i, 'letop', 'spelling', 'In dit woord mist een apostrof (’).', 'This word needs an apostrophe (’).'],
    [/\byou[’']re (?:letter|email|house|family|brother|sister|mum|dad|friend|help|answer|new)\b/i, 'letop', 'spelling', '“You’re” betekent “you are”. Bedoel je “your”?', '“You’re” means “you are”. Do you mean “your”?'],
    [/\b(?:recommend|suggest)(?:s|ed)? to (?:buy|open|make|use|put|ask|give|change|do|have|go|start|organi[sz]e|add|place|move|let|get|hold|keep|improve|offer|create|visit|read|watch|try|take)\b/i, 'letop', 'grammatica', 'Na “recommend” en “suggest” komt een werkwoord met -ing.', 'After “recommend” and “suggest” we use a verb with -ing.'],
    [/\b(?!(?:had|that)\b)(\w{2,}) \1\b/i, 'letop', 'spelling', 'Er staat een woord dubbel.', 'A word is repeated.'],
    [/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|april|june|july|august|september|october|november|december|dutch|english|england|britain|netherlands)\b/, 'letop', 'spelling', 'Dagen, maanden, talen en landen krijgen in het Engels een hoofdletter.', 'Days, months, languages and countries need a capital letter in English.'],
    [/(?:^|[\s“(])i(?=[\s’',.!?])/m, 'letop', 'spelling', '“I” schrijf je in het Engels altijd met een hoofdletter.', '“I” always needs a capital letter.'],
    [/\b(?:colors?|favorite|centers?|theater|neighbors?|apologize)\b/, 'tip', 'spelling', 'Dit is Amerikaanse spelling. Wij schrijven Brits Engels, zoals “colour” en “favourite”. Allebei is goed, als je het niet mengt.', 'This is American spelling. We use British spelling here, such as “colour” and “favourite”. Both are correct if you do not mix them.'],
  ];

  function controleer(tekst, eis, onderwerp = '') {
    const uit = [];
    const zeg = (soort, over, nl, en, stuk) => uit.push({ soort, over, naam: { nl: OVER[over][0], en: OVER[over][1] }, nl, en, ...(stuk && { stuk }) });
    const formeel = eis.soort === 'formeel', half = eis.soort === 'semiformeel', email = eis.vorm === 'email';
    const isBrief = ['letter', 'email'].includes(eis.vorm);
    const { aanhef, slot, naam, titel, koppen, alineas } = isBrief ? knip(tekst) : knipTekst(tekst);
    const midden = alineas.join('\n');
    const aantal = telWoorden(tekst);

    // ---------- Lengte ----------
    const [min, max] = eis.woorden;
    if (aantal < min) zeg('letop', 'lengte', `Je hebt ${aantal} woorden. Schrijf er minstens ${min}. Welk punt kun je nog uitleggen?`, `You have ${aantal} words. Write at least ${min}. Which point can you develop?`);
    else if (aantal > max) zeg('letop', 'lengte', `Je hebt ${aantal} woorden. Schrijf er niet meer dan ${max}. Welke zin is niet nodig?`, `You have ${aantal} words. Write no more than ${max}. Which sentence can you leave out?`);
    else zeg('goed', 'lengte', `${aantal} woorden. Dat past bij de opdracht.`, `${aantal} words. That fits the task.`);

    // ---------- Onderwerp van een e-mail ----------
    if (email && eis.onderwerp !== false) {
      const kaal = onderwerp.trim();
      if (!kaal) zeg('letop', 'onderwerp', 'Je e-mail heeft nog geen onderwerp.', 'Your email does not have a subject yet.');
      else if (formeel && /^(?:e-?mail|hello|hi|question|a question|help|vraag|important)[.!?]*$/i.test(kaal)) zeg('tip', 'onderwerp', 'Dit onderwerp zegt nog weinig. Waar gaat je e-mail precies over?', 'This subject does not say much. What exactly is your email about?');
      else if (telWoorden(kaal) > 10) zeg('tip', 'onderwerp', 'Een onderwerp is kort: een paar woorden is genoeg.', 'Keep the subject short: a few words are enough.');
      else zeg('goed', 'onderwerp', 'Er staat een onderwerp boven je e-mail.', 'Your email has a subject.');
    }

    // ---------- Datum boven de brief ----------
    function keurDatum() {
      const regels = tekst.split('\n').map((regel) => regel.trim()).filter(Boolean);
      const plek = regels.findIndex((regel) => regel === aanhef);
      const boven = plek < 0 ? regels.slice(0, 1) : regels.slice(0, plek);
      const isDatum = (regel) => [DATUM_GOED, DATUM_US, DATUM_CIJFERS, DATUM_RAAR].some((soort) => soort.test(regel));
      const datum = boven.find((regel) => DATUM_GOED.test(regel)) ?? boven.find(isDatum);
      if (!datum) {
        if (regels.slice(boven.length).some((regel) => DATUM_GOED.test(regel))) zeg('letop', 'datum', 'De datum staat boven de aanhef, op de eerste regel.', 'The date goes above the greeting, on the first line.');
        else zeg('letop', 'datum', 'Deze brief begint met de datum. Zet die op de eerste regel.', 'This letter begins with the date. Put it on the first line.');
      } else if (DATUM_GOED.test(datum)) zeg('goed', 'datum', 'Je brief begint met de datum: eerst de dag, dan de maand.', 'Your letter begins with the date: first the day, then the month.');
      else if (DATUM_US.test(datum)) zeg('tip', 'datum', 'Dit is de Amerikaanse volgorde. In Brits Engels komt eerst de dag en dan de maand.', 'This is the American order. In British English the day comes before the month.', datum);
      else if (DATUM_CIJFERS.test(datum)) zeg('tip', 'datum', 'Schrijf de maand als woord. Dan weet elke lezer welke dag je bedoelt.', 'Write the month as a word. Then every reader knows which day you mean.', datum);
      else zeg('letop', 'datum', 'Kijk naar de maand: is het een Engels woord met een hoofdletter?', 'Look at the month: is it an English word with a capital letter?', datum);
      if (boven.length > 1) zeg('tip', 'datum', 'Boven deze brief is alleen de datum nodig. Adressen horen bij een formele brief.', 'This letter only needs the date at the top. Addresses belong in a formal letter.');
    }

    // ---------- Aanhef ----------
    function keurAanhef() {
      const metNaam = Boolean(eis.naam) && new RegExp(`\\b${eis.naam}\\b`, 'i').test(aanhef);
      const titelNu = aanhef.match(/\b(?:mr|ms|mrs|miss|mx|dr)\b/i)?.[0].toLowerCase() ?? '';
      if (!aanhef) zeg('letop', 'aanhef', 'Er staat nog geen aanhef. Hoe begin je deze brief?', 'There is no greeting yet. How do you start this letter?');
      else if (formeel && /^(?:hi|hello|hey)\b/i.test(aanhef)) zeg('letop', 'aanhef', '“Hi” en “Hello” passen bij iemand die je goed kent. Wie leest jouw brief?', '“Hi” and “Hello” are for people you know well. Who is your reader?');
      else if (half && /^hey\b/i.test(aanhef)) zeg('letop', 'aanhef', '“Hey” is voor vrienden. Deze lezer spreek je aan met een titel en een achternaam.', '“Hey” is for friends. You use a title and a surname for this reader.');
      else if (eis.aanhef === 'onbekend') {
        if (/^dear (?:sir|madam) ?(?:or|\/|and|,) ?(?:sir|madam)/i.test(aanhef) || /^to whom/i.test(aanhef)) zeg('goed', 'aanhef', 'Deze aanhef past als je de naam niet weet.', 'This greeting fits when you do not know the name.');
        else if (onbekend) zeg('tip', 'aanhef', 'Je weet niet of de lezer een man of een vrouw is. Welke aanhef past bij allebei?', 'You do not know if the reader is a man or a woman. Which greeting covers both?');
        else if (/^dear (?:mr|mrs|ms|miss|dr)\b/i.test(aanhef)) zeg('letop', 'aanhef', 'In deze opdracht weet je de naam niet. Welke aanhef gebruik je dan?', 'In this task you do not know the name. Which greeting do you use then?');
        else zeg('tip', 'aanhef', 'Een functie of een team in de aanhef kan ook. De vaste vorm is “Dear Sir or Madam,”.', 'A job title or a team in the greeting is possible. The standard form is “Dear Sir or Madam,”.');
      } else if (eis.aanhef === 'naam') {
        if (onbekend) zeg('letop', 'aanhef', 'Je weet de naam van de lezer. Gebruik die in je aanhef.', 'You know the name of the reader. Use it in your greeting.');
        else if (!metNaam) zeg('letop', 'aanhef', 'Kijk goed naar de naam in de opdracht. Staat die goed in je aanhef?', 'Look at the name in the task. Is it correct in your greeting?');
        else if (!titelNu) zeg('letop', 'aanhef', `Voor de achternaam komt een titel, zoals “${eis.titel}”.`, `Use a title before the surname, such as “${eis.titel}”.`);
        else if (titelNu !== eis.titel.toLowerCase()) {
          const vrouw = ['ms', 'mrs', 'miss'];
          const bijna = vrouw.includes(titelNu) && vrouw.includes(eis.titel.toLowerCase());
          zeg(bijna ? 'tip' : 'letop', 'aanhef', `In de opdracht staat “${eis.titel}”. Gebruik de titel die de lezer zelf gebruikt.`, `The task says “${eis.titel}”. Use the title that the reader uses.`);
        } else if (half && /^(?:hi|hello)\b/i.test(aanhef)) zeg('tip', 'aanhef', '“Hi” of “Hello” met een titel kan in een korte e-mail. “Dear” past altijd.', '“Hi” or “Hello” with a title is possible in a short email. “Dear” always fits.');
        else zeg('goed', 'aanhef', 'Je gebruikt de titel en de achternaam.', 'You use the title and the surname.');
      } else if (onbekend || titelNu) zeg('letop', 'aanhef', 'Aan een vriend of familielid schrijf je geen titel. Gebruik de voornaam.', 'You do not use a title for a friend or relative. Use the first name.');
      else if (!metNaam) zeg('letop', 'aanhef', `Je schrijft aan ${eis.naam}. Staat die naam in je aanhef?`, `You are writing to ${eis.naam}. Is that name in your greeting?`);
      else zeg('goed', 'aanhef', 'Deze aanhef past bij iemand die je goed kent.', 'This greeting fits someone you know well.');
      if (aanhef && !/^\p{Lu}/u.test(aanhef)) zeg('letop', 'spelling', 'De aanhef begint met een hoofdletter.', 'The greeting starts with a capital letter.');
      if (aanhef && telWoorden(aanhef) <= 6 && !/[,!]$/.test(aanhef)) zeg('tip', 'aanhef', 'Na de aanhef zet je meestal een komma.', 'We usually put a comma after the greeting.');
    }

    // ---------- Afsluiting ----------
    function keurSlot() {
      if (!slot) zeg('letop', 'slot', 'Er staat nog geen afsluiting op een eigen regel boven je naam.', 'There is no ending on a separate line above your name yet.');
      else if (RAAR_SLOT.test(slot)) zeg('letop', 'slot', 'Dit is een vertaling van “groetjes”. Welke afsluiting is gewoon in het Engels?', 'This is a translation of “groetjes”. Which ending is common in English?');
      else if (formeel) {
        if (/^yours sincerely/i.test(slot) && onbekend) zeg('letop', 'slot', '“Yours sincerely” hoort bij een aanhef met een naam. Wat past bij “Dear Sir or Madam”?', '“Yours sincerely” goes with a name in the greeting. What goes with “Dear Sir or Madam”?');
        else if (/^yours faithfully/i.test(slot) && !onbekend) zeg('letop', 'slot', '“Yours faithfully” hoort bij “Dear Sir or Madam”. Kijk nog eens naar je aanhef.', '“Yours faithfully” goes with “Dear Sir or Madam”. Look at your greeting again.');
        else if (/^yours (?:sincerely|faithfully)/i.test(slot)) zeg('goed', 'slot', 'Je aanhef en je afsluiting horen bij elkaar.', 'Your greeting and your ending match.');
        else if (/regards|truly|^sincerely|respectfully|^many thanks/i.test(slot)) {
          if (email && /regards/i.test(slot)) zeg('goed', 'slot', 'Deze afsluiting past goed bij een formele e-mail.', 'This ending fits a formal email.');
          else zeg('tip', 'slot', 'Dit kan. In een Britse formele brief is “Yours …” gewoner.', 'This is possible. In a British formal letter, “Yours …” is more common.');
        } else zeg('letop', 'slot', 'Deze afsluiting past bij een vriend. Welke past bij een formele brief?', 'This ending is for a friend. Which one fits a formal letter?');
      } else if (half) {
        if (/^yours faithfully/i.test(slot)) zeg('letop', 'slot', '“Yours faithfully” is voor een lezer van wie je de naam niet weet. Deze lezer ken je.', '“Yours faithfully” is for a reader whose name you do not know. You know this reader.');
        else if (/regards|best wishes|sincerely|all the best|many thanks/i.test(slot)) zeg('goed', 'slot', 'Deze afsluiting is vriendelijk en beleefd. Dat past bij deze lezer.', 'This ending is friendly and polite. That fits this reader.');
        else if (/truly|respectfully/i.test(slot)) zeg('tip', 'slot', 'Dit is wel erg formeel voor iemand die je kent. Wat is vriendelijker?', 'This is very formal for someone you know. What sounds friendlier?');
        else zeg('letop', 'slot', 'Deze afsluiting past bij een vriend. Wat is ook vriendelijk, maar iets beleefder?', 'This ending is for a friend. What is also friendly, but a little more polite?');
      } else if (/^yours (?:faithfully|sincerely|truly)|respectfully/i.test(slot)) zeg('letop', 'slot', 'Deze afsluiting is formeel. Hoe eindig je een brief aan iemand die je goed kent?', 'This ending is formal. How do you end a letter to someone you know well?');
      else if (/regards/i.test(slot)) zeg('tip', 'slot', 'Dit is netjes, maar een beetje afstandelijk voor een vriend.', 'This is polite, but a little distant for a friend.');
      else zeg('goed', 'slot', 'Deze afsluiting past bij iemand die je goed kent.', 'This ending fits someone you know well.');
      if (/^yours (?:Faithfully|Sincerely)/.test(slot.replace(/^Y/, 'y'))) zeg('tip', 'spelling', 'Alleen het eerste woord van de afsluiting krijgt een hoofdletter.', 'Only the first word of the ending has a capital letter.');
      if (slot && !naam) zeg('letop', 'naam', 'Je naam staat nog niet onder de brief.', 'Your name is not below the letter yet.');
      else if (slot && formeel && telWoorden(naam) < 2) zeg('tip', 'naam', 'Onder een formele brief zet je je voornaam en je achternaam. Een verzonnen naam mag.', 'Below a formal letter, write your first name and surname. You may invent a name.');
    }

    // ---------- Titel, tussenkopjes en eerste zin van een andere tekst ----------
    function keurOpbouw() {
      const regels = tekst.split('\n').map((regel) => regel.trim()).filter(Boolean);
      if (/^dear\b/i.test(regels[0] ?? '') || regels.slice(-3).some((regel) => /^(?:yours (?:faithfully|sincerely)|(?:kind|best|warm) regards|best wishes)\b/i.test(regel))) zeg('letop', 'indeling', 'Dit is geen brief. Een aanhef en een slotgroet zijn hier niet nodig.', 'This is not a letter. You do not need a greeting or an ending here.');
      if (eis.titel) {
        if (titel) zeg('goed', 'titel', 'Je tekst heeft een titel.', 'Your text has a title.');
        else zeg('letop', 'titel', 'Je tekst heeft nog geen titel. Zet die op een eigen regel, zonder punt.', 'Your text does not have a title yet. Put it on its own line, without a full stop.');
      }
      if (eis.tussenkoppen) {
        if (koppen.length >= eis.tussenkoppen) zeg('goed', 'koppen', `Je tekst heeft ${koppen.length} tussenkopjes.`, `Your text has ${koppen.length} headings.`);
        else zeg('letop', 'koppen', `Een verslag heeft tussenkopjes op een eigen regel. Ik zie ${koppen.length === 1 ? 'er één' : koppen.length || 'er geen'}. Maak er minstens ${eis.tussenkoppen}.`, `A report has headings on separate lines. I can see ${koppen.length || 'none'}. Use at least ${eis.tussenkoppen}.`);
      }
      if (eis.beginzin) {
        const zin = plat(eis.beginzin);
        if (plat(alineas[0] ?? '').startsWith(zin)) zeg('goed', 'begin', 'Je verhaal begint met de zin uit de opdracht.', 'Your story begins with the sentence from the task.');
        else if (plat(tekst).includes(zin)) zeg('letop', 'begin', 'De zin uit de opdracht staat in je verhaal, maar niet aan het begin.', 'The sentence from the task is in your story, but not at the beginning.');
        else zeg('letop', 'begin', 'Je verhaal moet beginnen met de zin uit de opdracht. Neem die precies over.', 'Your story must begin with the sentence from the task. Copy it exactly.');
      }
    }

    const onbekend = /^(?:dear (?:sir|madam)\b|to whom it may concern)/i.test(aanhef ?? '');
    if (isBrief) {
      if (eis.datum) keurDatum();
      keurAanhef();
      keurSlot();
    } else keurOpbouw();

    // ---------- Indeling ----------
    if (alineas.length === 1) zeg('letop', 'indeling', 'Alles staat in één alinea. Begin een nieuwe alinea bij elk nieuw onderwerp.', 'Everything is in one paragraph. Start a new paragraph for each new subject.');
    else if (alineas.length > 7) zeg('tip', 'indeling', 'Je hebt veel korte alinea’s. Welke zinnen horen bij elkaar?', 'You have many short paragraphs. Which sentences belong together?');
    else if (alineas.length > 1) zeg('goed', 'indeling', `Je tekst heeft ${alineas.length} alinea’s.`, `Your text has ${alineas.length} paragraphs.`);

    // ---------- Toon ----------
    const chat = zoekAlle(midden, CHATTAAL).filter((woord) => !/^[A-Z]{2,}$/.test(woord) || /^(LOL|OMG|BTW)$/.test(woord));
    if (chat.length) zeg('letop', 'toon', `Dit is apptaal: ${opsomming(chat)}. Schrijf hele woorden.`, `This is chat language: ${opsomming(chat)}. Write whole words.`);
    const kort = zoekAlle(midden, KORTE_VORM), los = zoekAlle(midden, SPREEKTAAL);
    const zakelijk = ['essay', 'verslag'].includes(eis.soort);
    if (formeel) {
      if (kort.length) zeg('letop', 'toon', `Korte vormen passen beter bij een vriend: ${opsomming(kort)}. Schrijf hier de hele vorm.`, `Short forms are for friends: ${opsomming(kort)}. Write the full form here.`);
      if (los.length) zeg('letop', 'toon', `Dit is spreektaal: ${opsomming(los)}. Kies een neutraler woord.`, `This is spoken language: ${opsomming(los)}. Choose a more neutral word.`);
      if ((midden.match(/!/g) ?? []).length > 1) zeg('tip', 'toon', 'Een formele brief heeft weinig uitroeptekens nodig.', 'A formal letter needs few exclamation marks.');
      if (/\bi want (?:you|my|a|an|the|new|to (?:know|have|get))\b/i.test(midden)) zeg('tip', 'toon', '“I want” klinkt hier direct. Wat is een beleefdere manier?', '“I want” sounds direct here. What is a more polite way?');
      if (eis.niveau !== 'a1' && /\bcan you\b/i.test(midden)) zeg('tip', 'toon', '“Can you” is goed Engels. “Could you” klinkt beleefder.', '“Can you” is correct. “Could you” sounds more polite.');
    } else if (half || zakelijk) {
      // Semiformeel: korte vormen mogen. In een essay of verslag is de hele vorm de veilige keuze.
      if (zakelijk && kort.length) zeg('tip', 'toon', `Korte vormen: ${opsomming(kort)}. In een neutrale of formele tekst is de hele vorm de veiligste keuze.`, `Short forms: ${opsomming(kort)}. In a neutral or formal text, the full form is the safest choice.`);
      if (los.length) zeg('tip', 'toon', `Dit is spreektaal: ${opsomming(los)}. Past dat bij je lezer?`, `This is spoken language: ${opsomming(los)}. Does it fit your reader?`);
      if (half && /\bi want (?:you|my|a|an|the|new|to (?:know|have|get))\b/i.test(midden)) zeg('tip', 'toon', '“I want” klinkt hier direct. “I’d like” is vriendelijker.', '“I want” sounds direct here. “I’d like” is friendlier.');
      if ((midden.match(/!/g) ?? []).length > 3) zeg('tip', 'toon', 'Je gebruikt veel uitroeptekens. Eén of twee is genoeg.', 'You use many exclamation marks. One or two is enough.');
    } else if (isBrief) {
      const stijf = zoekAlle(midden, STIJF);
      if (stijf.length) zeg('tip', 'toon', `Dit klinkt formeel: ${opsomming(stijf)}. Hoe zeg je het tegen een vriend?`, `This sounds formal: ${opsomming(stijf)}. How do you say it to a friend?`);
      else if (!kort.length && zoekAlle(midden, /\b(?:I am|it is|do not|cannot|I have|we are|did not|is not|I will)\b/gi).length > 1) zeg('tip', 'toon', 'Je gebruikt alleen hele vormen. Korte vormen, zoals “I’m”, klinken vriendelijker.', 'You only use full forms. Short forms, such as “I’m”, sound friendlier.');
    }

    // ---------- Vragen en verbindingswoorden ----------
    const vragen = (midden.match(/\?/g) ?? []).length;
    if (eis.vragen) {
      if (vragen < eis.vragen) zeg('letop', 'vragen', `De opdracht vraagt om ${eis.vragen === 1 ? 'minstens één vraag' : `${eis.vragen} vragen`}. Ik zie ${vragen === 1 ? 'er één' : vragen || 'er geen'}.`, `The task asks for ${eis.vragen === 1 ? 'at least one question' : `${eis.vragen} questions`}. I can see ${vragen || 'none'}.`);
      else zeg('goed', 'vragen', 'Je stelt vragen aan de lezer.', 'You ask the reader questions.');
    }
    const niveau = VERBINDERS[eis.niveau] ? eis.niveau : 'a2', genoeg = { a1: 1, a2: 2, b1: 3, b2: 4 }[niveau], makkelijk = ['a1', 'a2'].includes(niveau);
    const verbinders = zoekAlle(midden.toLowerCase(), VERBINDERS[niveau]);
    if (verbinders.length >= genoeg) zeg('goed', 'verbinden', `Je verbindt je zinnen, bijvoorbeeld met ${opsomming(verbinders)}.`, `You link your ideas, for example with ${opsomming(verbinders)}.`);
    else if (aantal > min / 2) zeg('tip', 'verbinden', makkelijk ? 'Verbind je zinnen met “and”, “but”, “because” of “so”.' : 'Je gebruikt weinig verbindingswoorden. Waar is een reden, een gevolg of een tegenstelling?', makkelijk ? 'Link your sentences with “and”, “but”, “because” or “so”.' : 'You use few linking words. Where is there a reason, a result or a contrast?');

    // ---------- Vaste fouten ----------
    for (const [patroon, soort, over, nl, en] of FOUTEN) {
      const gevonden = midden.match(patroon);
      if (gevonden) zeg(soort, over, nl, en, gevonden[0].trim());
    }
    const zonderHoofdletter = midden.replace(/\b(?:a|p)\.m\.|\b(?:e\.g|i\.e|etc|St|Mr|Mrs|Ms|Dr)\./g, '').match(/[.!?] +(\p{Ll}\S*)/u);
    if (zonderHoofdletter) zeg('letop', 'spelling', 'Een nieuwe zin begint met een hoofdletter.', 'A new sentence starts with a capital letter.', zonderHoofdletter[1]);
    if (alineas.some((alinea) => /[\p{L}\p{N}]$/u.test(alinea))) zeg('letop', 'spelling', 'Aan het einde van een alinea mist een punt of een vraagteken.', 'A full stop or question mark is missing at the end of a paragraph.');

    const volgorde = ['letop', 'tip', 'goed'];
    return uit.sort((a, b) => volgorde.indexOf(a.soort) - volgorde.indexOf(b.soort));
  }

  return { telWoorden, knip, controleer };
})();

// Zo kan een testprogramma dit bestand ook gebruiken
if (typeof module === 'object') module.exports = Briefcontrole;
