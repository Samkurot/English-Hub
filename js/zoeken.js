'use strict';

// English Hub: zoeken en filteren in al het materiaal.
//
// De lijst met al het materiaal staat in materiaal.json. Die maak je met hulp/materiaal-lijst.js.
// Dit bestand kent alleen de regels. Wat je ziet op de pagina, staat in js/overzicht.js.
//
// Zo werkt het zoeken:
//   1. Woorden met een vaste betekenis herkennen we. "A2 luisteren" wordt: niveau A2 en Listening.
//      Dat werkt in het Nederlands en in het Engels. De woorden staan hieronder, in HERKEN.
//   2. De andere woorden zoeken we in de titel, de Nederlandse naam, het onderwerp en de uitleg.
//      Alle woorden moeten passen. Een woord mag ook in de andere taal staan: zie WOORDPAREN.
//   3. Wat het best past, staat bovenaan. Een titel die precies klopt, wint altijd.

const Zoeken = (() => {
  // Kleine letters, zonder accenten en leestekens. Zo vind je "don't" ook als je "dont" typt.
  const schoon = (tekst) => String(tekst ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’‘]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();


  // ==================== DE FILTERS ====================

  // Elke groep heeft keuzes: [waarde in het adres, naam op het scherm].
  // samen: "een" betekent dat één van je keuzes genoeg is. "alle" betekent dat alles moet kloppen.
  const FILTERS = [
    { id: 'niveau', naam: 'ERK-niveau', samen: 'een', keuzes: [['pre-a1', 'Pre-A1'], ['a1', 'A1'], ['a2', 'A2'], ['b1', 'B1'], ['b2', 'B2']], heeft: (x, w) => x.niveaus?.some((n) => n.toLowerCase() === w) },
    { id: 'onderdeel', naam: 'Onderdeel', samen: 'een', engels: true, keuzes: [['grammar', 'Grammar'], ['reading', 'Reading'], ['listening', 'Listening'], ['writing', 'Writing'], ['speaking', 'Speaking']], heeft: (x, w) => x.onderdeel?.includes(w) },
    { id: 'tijd', naam: 'Lesduur', samen: 'een', keuzes: [['10', 'Maximaal 10 minuten'], ['20', '11 tot 20 minuten'], ['30', '21 tot 30 minuten'], ['45', '31 tot 45 minuten'], ['lang', 'Meer dan 45 minuten']], heeft: (x, w) => x.minuten?.some((m) => tijdvak(m) === w) },
    { id: 'werkvorm', naam: 'Werkvorm', samen: 'een', keuzes: [['individueel', 'Individueel'], ['tweetallen', 'Tweetallen'], ['groepjes', 'Groepjes'], ['klassikaal', 'Klassikaal']], heeft: (x, w) => x.werkvormen?.includes(w) },
    { id: 'materiaal', naam: 'Materiaal', samen: 'alle', keuzes: [['werkblad', 'Werkblad om te printen'], ['presentatie', 'PowerPoint'], ['audio', 'Audio'], ['transcript', 'Transcript'], ['rolkaarten', 'Rolkaarten'], ['lesplan', 'Lesplan'], ['voorbeeldtekst', 'Voorbeeldtekst'], ['antwoorden', 'Antwoorden'], ['rubric', 'Rubric of beoordeling']], heeft: (x, w) => x.delen?.some(([soort]) => soort === w) },
    { id: 'doelgroep', naam: 'Doelgroep', samen: 'een', keuzes: [['isk', 'ISK'], ['vmbo', 'vmbo'], ['vmbo-bb', 'vmbo-bb'], ['vmbo-kb', 'vmbo-kb'], ['vmbo-gl/tl', 'vmbo-gl/tl'], ['havo', 'havo'], ['vwo', 'vwo']], heeft: (x, w) => x.doelgroepen?.includes(w) },
  ];
  const tijdvak = (m) => (m <= 10 ? '10' : m <= 20 ? '20' : m <= 30 ? '30' : m <= 45 ? '45' : 'lang');
  const filter = (id) => FILTERS.find((f) => f.id === id);
  const keuzenaam = (id, waarde) => filter(id).keuzes.find(([w]) => w === waarde)?.[1] ?? waarde;

  // Past dit materiaal bij de filters? "filters" is bijvoorbeeld { niveau: ['a2'], materiaal: ['audio'] }.
  function past(x, filters, behalve = null) {
    return FILTERS.every((f) => {
      const gekozen = filters[f.id] ?? [];
      if (!gekozen.length || f.id === behalve) return true;
      return f.samen === 'alle' ? gekozen.every((w) => f.heeft(x, w)) : gekozen.some((w) => f.heeft(x, w));
    });
  }


  // ==================== WOORDEN DIE WE HERKENNEN ====================

  // [groep, waarde, de woorden]. Een les past als het filter klopt, of als het woord in de tekst van de les staat.
  const HERKEN = [
    ['niveau', 'pre-a1', 'pre a1, prea1'], ['niveau', 'a1', 'a1'], ['niveau', 'a2', 'a2'], ['niveau', 'b1', 'b1'], ['niveau', 'b2', 'b2'],
    ['onderdeel', 'grammar', 'grammatica, grammar, grammaticales, grammaticalessen'],
    ['onderdeel', 'reading', 'lezen, leesles, leeslessen, leestekst, leesteksten, leesvaardigheid, leesopdracht, leesopdrachten, reading, reading text, reading texts'],
    ['onderdeel', 'listening', 'luisteren, luisterles, luisterlessen, luistervaardigheid, luisteropdracht, luisteropdrachten, luisterfragment, luisterfragmenten, luistertekst, listening'],
    ['onderdeel', 'writing', 'schrijven, schrijfles, schrijflessen, schrijfvaardigheid, schrijfopdracht, schrijfopdrachten, writing, writing task, writing tasks'],
    ['onderdeel', 'speaking', 'spreken, spreekles, spreekvaardigheid, spreekopdracht, spreekopdrachten, gespreksvaardigheid, gesprekken voeren, speaking'],
    ['werkvorm', 'individueel', 'individueel, individuele, alleen werken, individual, on their own'],
    ['werkvorm', 'tweetallen', 'tweetal, tweetallen, duo, duos, in paren, pairs, in pairs, pair work, pairwork'],
    ['werkvorm', 'groepjes', 'groepje, groepjes, groepswerk, in groepen, groups, small groups, group work, groupwork'],
    ['werkvorm', 'klassikaal', 'klassikaal, klassikale, hele klas, whole class'],
    ['materiaal', 'werkblad', 'werkblad, werkbladen, printblad, printbladen, worksheet, worksheets, handout, handouts, hand out'],
    ['materiaal', 'presentatie', 'presentatie, presentaties, powerpoint, powerpoints, ppt, pptx, dias, presentation, presentations, slides'],
    ['materiaal', 'audio', 'audio, geluid, opname, opnames, mp3, recording, recordings'],
    ['materiaal', 'transcript', 'transcript, transcripts, transcriptie, transcripten, audiotekst, audioscript, tapescript'],
    ['materiaal', 'rolkaarten', 'rolkaart, rolkaarten, rolkaartje, rolkaartjes, role card, role cards, rolecards, conversation card, conversation cards, gesprekskaart, gesprekskaarten'],
    ['materiaal', 'lesplan', 'lesplan, lesplannen, lesvoorbereiding, lesson plan, lesson plans'],
    ['materiaal', 'voorbeeldtekst', 'voorbeeldtekst, voorbeeldteksten, voorbeeldbrief, modeltekst, modelteksten, model text, model texts, model answer'],
    ['materiaal', 'antwoorden', 'antwoord, antwoorden, antwoordblad, antwoordmodel, nakijkblad, uitwerkingen, answer, answers, answer key, answer keys'],
    ['materiaal', 'rubric', 'rubric, rubrics, beoordeling, beoordelen, beoordelingsformulier, beoordelingskaart, beoordelingscriteria'],
    ['doelgroep', 'isk', 'isk, nieuwkomers, nieuwkomer, newcomers, nt2'],
    ['doelgroep', 'vmbo-bb', 'vmbo bb, vmbo b, vmbo basis, bb, basisberoepsgericht'], ['doelgroep', 'vmbo-kb', 'vmbo kb, vmbo k, vmbo kader, kb, kader, kaderberoepsgericht'],
    ['doelgroep', 'vmbo-gl/tl', 'vmbo gl tl, vmbo gl, vmbo tl, vmbo t, gl tl, mavo'], ['doelgroep', 'vmbo', 'vmbo'], ['doelgroep', 'havo', 'havo'], ['doelgroep', 'vwo', 'vwo'],
  ].flatMap(([groep, waarde, woorden]) => woorden.split(', ').map((woord) => ({ groep, waarde, stukken: woord.split(' ') }))).sort((a, b) => b.stukken.length - a.stukken.length);

  // Woorden die hetzelfde betekenen, in het Nederlands en het Engels. Typ je er een, dan zoeken we ook op de andere.
  const WOORDPAREN = [
    'brief brieven letter letters', 'email mail mailtje', 'verhaal verhalen story stories', 'klacht klachten klagen complaint complaining', 'sollicitatie solliciteren sollicitatiegesprek sollicitatiebrief applying interview', 'uitnodiging uitnodigen inviting invitation',
    'vakantie holiday holidays', 'eten food', 'winkel winkelen shop shopping', 'dokter huisarts doctor', 'trein train', 'vliegveld airport', 'kerst kerstmis christmas', 'politie police', 'telefoon telefoneren bellen phone', 'advies advice', 'mening opinion', 'bedanken thank', 'verslag report', 'recensie review', 'artikel article',
    'school', 'klas classroom', 'kleding kleren clothes hoodie', 'afspraak appointment', 'weg route directions', 'hulp help', 'vrienden vriend friends friend', 'feest party', 'tijden tenses tense', 'tijd tense', 'vergelijken vergelijking comparison comparisons', 'hoeveelheid hoeveelheden quantifiers', 'rooster timetable', 'kantine canteen', 'stage beroep vocational',
    'rollenspel rollenspellen roleplay', 'spel spellen game games bordspel bingo', 'puzzel puzzels puzzle puzzles woordzoeker kruiswoordpuzzel',
  ].map((rij) => rij.split(' '));

  // Woorden die niets toevoegen, zolang er nog iets anders staat
  const STOPWOORDEN = new Set('de het een the a an voor met over les lessen lesson lessons opdracht opdrachten oefening oefeningen exercise exercises en and in of naar for with about to engels engelse english materiaal lesmateriaal niveau level klas zoek iets'.split(' '));

  // Meervoud of een buigings-e eraf: "voorzetsels" vindt ook "voorzetsel"
  const stam = (woord) => (woord.length >= 6 ? woord.replace(/(en|s|e)$/, '') : woord);


  // ==================== DE VRAAG LEZEN ====================

  function leesVraag(tekst) {
    const woorden = schoon(String(tekst ?? '').replace(/\be-mail/gi, 'email').replace(/\brole[- ]?play/gi, 'roleplay')).split(' ').filter(Boolean), herkend = [], los = [];
    let maximaal = null;
    for (let i = 0; i < woorden.length;) {
      // "10 minuten" of "10 min"
      if (/^\d{1,3}$/.test(woorden[i]) && /^(min|minuten|minuut|minutes|mins)$/.test(woorden[i + 1] ?? '')) { maximaal = Number(woorden[i]); i += 2; continue; }
      const vondst = HERKEN.find((h) => h.stukken.every((stuk, j) => woorden[i + j] === stuk));
      if (vondst) { herkend.push({ groep: vondst.groep, waarde: vondst.waarde, woord: vondst.stukken.join(' ') }); i += vondst.stukken.length; continue; }
      los.push(woorden[i]); i += 1;
    }
    const zinvol = los.filter((w) => !STOPWOORDEN.has(w));
    return { tekst: woorden.join(' '), herkend, maximaal, woorden: zinvol.length || herkend.length || maximaal ? zinvol : los };
  }


  // ==================== DE LIJST KLAARZETTEN ====================

  // Zet bij elk materiaal klaar waarop je het kunt vinden. "onderwerpen" is de lijst uit js/onderwerpen.js.
  function maakIndex(lijst, onderwerpen = []) {
    const bij = new Map(onderwerpen.map((o) => [o.id, o]));
    return lijst.map((x) => {
      const o = (x.onderwerpen ?? []).map((id) => bij.get(id)).filter(Boolean);
      const velden = [[x.titel, 30], [x.nl, 24], [o.map((y) => `${y.naam} ${y.nl}`).join(' '), 18], [`${x.zin} ${x.voorbeeld ?? ''} ${(x.feiten ?? []).join(' ')} ${(x.plek ?? []).slice(1).join(' ')} ${(x.vraagtypen ?? []).join(' ')}`, 8], [`${x.zoek ?? ''} ${o.map((y) => y.zoek).join(' ')} ${x.id.replace(/[/-]/g, ' ')}`, 6]];
      return { x, titel: schoon(x.titel), nl: schoon(x.nl), velden: velden.map(([tekst, punten]) => [` ${schoon(String(tekst ?? '').replace(/\be-mail/gi, 'email'))} `, punten]) };
    });
  }

  // Hoe goed past één woord bij dit materiaal? 0 is: niet.
  function punten(rij, woord) {
    const anders = WOORDPAREN.find((paar) => paar.includes(woord))?.filter((w) => w !== woord) ?? [], kort = stam(woord);
    for (const [tekst, waarde] of rij.velden) {
      if (tekst.includes(` ${woord} `)) return waarde;
      if (woord.length > 2 && tekst.includes(` ${woord}`)) return waarde * 0.8;
      if (anders.some((w) => tekst.includes(` ${w} `))) return waarde * 0.75;
      if (kort !== woord && tekst.includes(` ${kort}`)) return waarde * 0.7;
      if (woord.length > 4 && tekst.includes(woord)) return waarde * 0.4;
    }
    return 0;
  }

  // Zoekt in de index. Geeft het materiaal terug, het beste eerst.
  function zoek(index, tekst) {
    const vraag = leesVraag(tekst);
    if (!vraag.tekst) return { vraag, gevonden: index.map((rij) => rij.x) };
    const uit = [];
    index.forEach((rij, plek) => {
      let score = 0;
      if (rij.titel === vraag.tekst || rij.nl === vraag.tekst) score += 500; else if (rij.titel.startsWith(vraag.tekst)) score += 120; else if (` ${rij.titel} `.includes(` ${vraag.tekst} `)) score += 80; else if (vraag.woorden.length > 1 && ` ${rij.titel} `.includes(` ${vraag.woorden.join(' ')} `)) score += 60;
      const precies = score >= 500;
      for (const { groep, waarde, woord } of vraag.herkend) {
        if (filter(groep).heeft(rij.x, waarde)) score += 10; else if (!precies && !(groep !== 'niveau' && ` ${rij.titel} `.includes(` ${woord} `))) return;
      }
      if (vraag.maximaal && !rij.x.minuten?.some((m) => m <= vraag.maximaal)) return;
      for (const woord of vraag.woorden) { const p = punten(rij, woord); if (!p && !precies) return; score += p; }
      uit.push({ x: rij.x, score, plek });
    });
    uit.sort((a, b) => b.score - a.score || a.plek - b.plek);
    return { vraag, gevonden: uit.map((u) => u.x) };
  }

  // Welke woorden komen nergens voor? Dan kunnen we zeggen welk woord je beter weg kunt laten.
  const onbekend = (index, vraag) => vraag.woorden.filter((woord) => !index.some((rij) => punten(rij, woord)));

  // Is er een onderwerp van grammatica dat bij je woorden past? Dan zetten we daar een snelle link naar.
  function zoekOnderwerpen(onderwerpen, vraag) {
    const andere = vraag.herkend.some((h) => (h.groep === 'onderdeel' && h.waarde !== 'grammar') || ['materiaal', 'werkvorm', 'doelgroep'].includes(h.groep));
    if (!vraag.woorden.length || andere) return [];
    const heel = vraag.woorden.join(' ');
    return onderwerpen.filter((o) => { const namen = [o.naam, o.nl, ...o.zoek.split(', ')].map(schoon).filter(Boolean); return namen.some((n) => n === heel || stam(n) === stam(heel) || (heel.length > 4 && ` ${n}`.includes(` ${heel}`))); }).slice(0, 2);
  }

  return { FILTERS, filter, keuzenaam, past, schoon, leesVraag, maakIndex, zoek, onbekend, zoekOnderwerpen, tijdvak };
})();

if (typeof module !== 'undefined') module.exports = Zoeken;   // voor de tests
