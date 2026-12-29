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
//   3. Een kleine tikfout verbeteren we, als het woord nergens voorkomt. De docent ziet dat we dat deden.
//   4. "present perfect of past simple" lezen we als een vergelijking van twee onderwerpen.
//   5. Wat het best past, staat bovenaan. Een titel die precies klopt, wint altijd.

const Zoeken = (() => {
  // Kleine letters, zonder accenten en leestekens. Zo vind je "don't" ook als je "dont" typt.
  const schoon = (tekst) => String(tekst ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’‘]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();


  // ==================== DE FILTERS ====================

  // Elke groep heeft keuzes: [waarde in het adres, naam op het scherm].
  // samen: "een" betekent dat één van je keuzes genoeg is. "alle" betekent dat alles moet kloppen.
  // extra: deze groepen staan onder "Meer filters".
  const FILTERS = [
    { id: 'niveau', naam: 'ERK-niveau', samen: 'een', keuzes: [['pre-a1', 'Pre-A1'], ['a1', 'A1'], ['a2', 'A2'], ['b1', 'B1'], ['b2', 'B2'], ['c1', 'C1'], ['c2', 'C2']], heeft: (x, w) => x.niveaus?.some((n) => n.toLowerCase() === w) },
    { id: 'onderdeel', naam: 'Vaardigheid', samen: 'een', engels: true, keuzes: [['grammar', 'Grammar'], ['reading', 'Reading'], ['listening', 'Listening'], ['writing', 'Writing'], ['speaking', 'Speaking'], ['vocabulary', 'Vocabulary']], heeft: (x, w) => x.onderdeel?.includes(w) },
    { id: 'doelgroep', naam: 'Doelgroep', samen: 'een', keuzes: [['isk', 'ISK'], ['vmbo', 'vmbo'], ['vmbo-bb', 'vmbo-bb'], ['vmbo-kb', 'vmbo-kb'], ['vmbo-gl/tl', 'vmbo-gl/tl'], ['havo', 'havo'], ['vwo', 'vwo']], heeft: (x, w) => x.doelgroepen?.includes(w) },
    { id: 'leerjaar', naam: 'Leerjaar', samen: 'een', keuzes: ['1', '2', '3', '4', '5', '6'].map((n) => [n, `Klas ${n}`]), heeft: (x, w) => x.leerjaren?.includes(Number(w)) },
    { id: 'tijd', naam: 'Lestijd', samen: 'een', keuzes: [['10', 'Maximaal 10 minuten'], ['20', '11 tot 20 minuten'], ['30', '21 tot 30 minuten'], ['45', '31 tot 45 minuten'], ['lang', 'Meer dan 45 minuten']], heeft: (x, w) => x.minuten?.some((m) => tijdvak(m) === w) },
    { id: 'toegang', naam: 'Toegang', samen: 'een', keuzes: [['gratis', 'Gratis'], ['premium', 'Premium']], heeft: (x, w) => (x.toegang ?? 'gratis') === w },
    { id: 'soort', naam: 'Soort materiaal', samen: 'een', extra: true, keuzes: [['starter', 'Starter of afsluiter'], ['inval', 'Invalles'], ['les', 'Complete les'], ['spel', 'Spel'], ['project', 'Project'], ['examen', 'Examentraining'], ['woorden', 'Woordenlijst'], ['land', 'Land'], ['film', 'Film en serie'], ['literatuur', 'Verhaal of gedicht'], ['nieuws', 'Ten Past News'], ['tool', 'Hulpmiddel']], heeft: (x, w) => x.soort === w },
    { id: 'hulp', naam: 'Handig als je', samen: 'alle', extra: true, keuzes: [['printvrij', 'geen printer hebt'], ['geenapparaat', 'geen leerlingapparaten hebt'], ['steun', 'taalsteun wilt geven'], ['punten', 'een cijfer wilt geven']], heeft: (x, w) => ({ printvrij: x.printer === 'nee', geenapparaat: x.apparaat === 'nee', steun: x.steun === true, punten: x.punten > 0 })[w] },
    { id: 'werkvorm', naam: 'Werkvorm', samen: 'een', extra: true, keuzes: [['individueel', 'Individueel'], ['tweetallen', 'Tweetallen'], ['groepjes', 'Groepjes'], ['klassikaal', 'Klassikaal']], heeft: (x, w) => x.werkvormen?.includes(w) },
    { id: 'materiaal', naam: 'Dit zit erbij', samen: 'alle', extra: true, keuzes: [['werkblad', 'Werkblad om te printen'], ['presentatie', 'PowerPoint'], ['audio', 'Audio'], ['transcript', 'Transcript'], ['rolkaarten', 'Rolkaarten'], ['lesplan', 'Lesplan'], ['voorbeeldtekst', 'Voorbeeldtekst'], ['antwoorden', 'Antwoorden'], ['rubric', 'Rubric of beoordeling']], heeft: (x, w) => x.delen?.some(([soort]) => soort === w) },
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
    ['niveau', 'pre-a1', 'pre a1, prea1'], ['niveau', 'a1', 'a1'], ['niveau', 'a2', 'a2'], ['niveau', 'b1', 'b1'], ['niveau', 'b2', 'b2'], ['niveau', 'c1', 'c1, c1 advanced'], ['niveau', 'c2', 'c2, c2 proficiency'],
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
    ['materiaal', 'rolkaarten', 'rolkaart, rolkaarten, rolkaartje, rolkaartjes, spreekkaart, spreekkaarten, spreekkaartje, spreekkaartjes, role card, role cards, rolecards, conversation card, conversation cards, gesprekskaart, gesprekskaarten'],
    ['materiaal', 'lesplan', 'lesplan, lesplannen, lesvoorbereiding, lesson plan, lesson plans'],
    ['materiaal', 'voorbeeldtekst', 'voorbeeldtekst, voorbeeldteksten, voorbeeldbrief, modeltekst, modelteksten, model text, model texts, model answer'],
    ['materiaal', 'antwoorden', 'antwoord, antwoorden, antwoordblad, antwoordmodel, nakijkblad, uitwerkingen, answer, answers, answer key, answer keys'],
    ['materiaal', 'rubric', 'rubric, rubrics, beoordeling, beoordelen, beoordelingsformulier, beoordelingskaart, beoordelingscriteria'],
    ['doelgroep', 'isk', 'isk, nieuwkomers, nieuwkomer, newcomers, nt2'],
    ['doelgroep', 'vmbo-bb', 'vmbo bb, vmbo b, vmbo basis, bb, basisberoepsgericht'], ['doelgroep', 'vmbo-kb', 'vmbo kb, vmbo k, vmbo kader, kb, kader, kaderberoepsgericht'],
    ['doelgroep', 'vmbo-gl/tl', 'vmbo gl tl, vmbo gl, vmbo tl, vmbo t, gl tl, mavo'], ['doelgroep', 'vmbo', 'vmbo'], ['doelgroep', 'havo', 'havo'], ['doelgroep', 'vwo', 'vwo, gymnasium, atheneum'],
    ...['1', '2', '3', '4', '5', '6'].map((n) => ['leerjaar', n, `klas ${n}, leerjaar ${n}, ${n}e klas, year ${n}`]),
    ['hulp', 'printvrij', 'zonder printer, geen printer, printvrij, zonder printen, zonder kopieren, no printer, no prep'], ['hulp', 'geenapparaat', 'zonder laptop, zonder laptops, zonder telefoon, zonder telefoons, zonder apparaten, geen laptops, zonder leerlingapparaten'],
    ['hulp', 'steun', 'taalsteun, met steun, differentiatie, differentieren'], ['toegang', 'gratis', 'gratis, free, kosteloos'],
    ['soort', 'starter', 'starter, starters, lesstarter, lesstarters, lesopening, warming up, warm up, energizer, energizers, finisher, finishers, afsluiter, afsluiters, lesafsluiting'], ['soort', 'inval', 'invalles, invallessen, inval, invaluur, invaluren, emergency lesson, emergency lessons, cover lesson'],
    ['soort', 'spel', 'spel, spellen, spelletje, spelletjes, game, games, classroom game, classroom games'], ['soort', 'project', 'project, projecten, projects'], ['soort', 'examen', 'examentraining, examenmateriaal, oefenexamen, oefenexamens, oefentoets, exam centre, exam practice'],
    ['soort', 'film', 'film, films, serie, series, movie, movies'], ['soort', 'land', 'landen, countries, country study'], ['soort', 'woorden', 'woordenlijst, woordenlijsten, woordjes, word list, word lists'], ['soort', 'nieuws', 'nieuws, nieuwsles, nieuwslessen, weekly news, daily news, ten past news, news'],
  ].flatMap(([groep, waarde, woorden]) => woorden.split(', ').map((woord) => ({ groep, waarde, stukken: woord.split(' ') }))).sort((a, b) => b.stukken.length - a.stukken.length);

  // Woorden die hetzelfde betekenen, in het Nederlands en het Engels. Typ je er een, dan zoeken we ook op de andere.
  const WOORDPAREN = [
    'brief brieven letter letters', 'email mail mailtje', 'verhaal verhalen story stories', 'klacht klachten klagen complaint complaining', 'sollicitatie solliciteren sollicitatiegesprek sollicitatiebrief applying interview', 'uitnodiging uitnodigen inviting invitation',
    'vakantie holiday holidays', 'eten food', 'winkel winkelen shop shopping', 'dokter huisarts doctor', 'trein train', 'vliegveld airport', 'kerst kerstmis christmas', 'politie police', 'telefoon telefoneren bellen phone', 'advies advice', 'mening opinion', 'bedanken thank', 'verslag report', 'recensie review', 'artikel article',
    'school', 'klas classroom', 'kleding kleren clothes hoodie', 'afspraak appointment', 'weg route directions', 'hulp help', 'vrienden vriend friends friend', 'feest party', 'tijden tenses tense', 'tijd tense', 'vergelijken vergelijking comparison comparisons', 'hoeveelheid hoeveelheden quantifiers', 'rooster timetable', 'kantine canteen', 'stage beroep vocational',
    'rollenspel rollenspellen roleplay', 'spel spellen game games bordspel bingo', 'puzzel puzzels puzzle puzzles woordzoeker kruiswoordpuzzel',
    'debat debatteren debate debating', 'gedicht gedichten poem poetry', 'boek boeken book books', 'milieu environment', 'sport sports', 'muziek music', 'reis reizen travel trip', 'geld money', 'werk werken job jobs work', 'woorden woordenschat vocabulary words', 'media telefoon phone', 'technologie techniek technology',
  ].map((rij) => rij.split(' '));

  // Woorden die niets toevoegen, zolang er nog iets anders staat
  const STOPWOORDEN = new Set('de het een the a an voor met over les lessen lesson lessons opdracht opdrachten oefening oefeningen exercise exercises en and in of naar for with about to engels engelse english materiaal lesmateriaal niveau level klas zoek iets vs versus tegenover verschil'.split(' '));

  // Meervoud of een buigings-e eraf: "voorzetsels" vindt ook "voorzetsel"
  const stam = (woord) => (woord.length >= 6 ? woord.replace(/(en|s|e)$/, '') : woord);


  // ==================== DE VRAAG LEZEN ====================

  // "e-mail" en "D&P" horen als één woord gelezen te worden
  const aaneen = (tekst) => String(tekst ?? '').replace(/\be-mail/gi, 'email').replace(/\brole[- ]?play/gi, 'roleplay').replace(/\bd\s?(?:&|en|and)\s?p\b/gi, 'dp').replace(/\bz\s?&\s?w\b/gi, 'zw').replace(/\be\s?&\s?o\b/gi, 'eo');

  function leesVraag(tekst) {
    const woorden = schoon(aaneen(tekst)).split(' ').filter(Boolean), herkend = [], los = [];
    let maximaal = null;
    for (let i = 0; i < woorden.length;) {
      // "10 minuten" of "10 min"
      if (/^\d{1,3}$/.test(woorden[i]) && /^(min|minuten|minuut|minutes|mins)$/.test(woorden[i + 1] ?? '')) { maximaal = Number(woorden[i]); i += 2; continue; }
      // "vmbo 3" is de doelgroep en het leerjaar
      if (/^[1-6]$/.test(woorden[i]) && herkend.at(-1)?.groep === 'doelgroep') { herkend.push({ groep: 'leerjaar', waarde: woorden[i], woord: woorden[i] }); i += 1; continue; }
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
    return Object.assign(lijst.map((x) => {
      const o = (x.onderwerpen ?? []).map((id) => bij.get(id)).filter(Boolean);
      const velden = [[x.titel, 30], [x.nl, 24], [o.map((y) => `${y.naam} ${y.nl}`).join(' '), 18], [`${x.zin} ${x.voorbeeld ?? ''} ${(x.feiten ?? []).join(' ')} ${(x.plek ?? []).slice(1).join(' ')} ${(x.vraagtypen ?? []).join(' ')}`, 8], [`${x.zoek ?? ''} ${o.map((y) => y.zoek).join(' ')} ${x.id.replace(/[/-]/g, ' ')}`, 6]];
      return { x, titel: schoon(x.titel), nl: schoon(x.nl), velden: velden.map(([tekst, punten]) => [` ${schoon(aaneen(tekst))} `, punten]) };
    }), { onderwerpen });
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

  // ---------- Tikfouten ----------
  // Alleen woorden die nergens voorkomen, verbeteren we: naar het woord dat er het meest op lijkt en het vaakst voorkomt.
  function verschil(a, b, hoogstens) {
    if (Math.abs(a.length - b.length) > hoogstens) return 9;
    let vorige2 = [], vorige = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
      const rij = [i];
      for (let j = 1; j <= b.length; j += 1) { rij[j] = Math.min(vorige[j] + 1, rij[j - 1] + 1, vorige[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rij[j] = Math.min(rij[j], vorige2[j - 2] + 1); }
      vorige2 = vorige; vorige = rij;
    }
    return vorige[b.length];
  }
  function woordenschat(index) {
    if (!index.schat) {
      const telling = new Map(), tel = (w, n) => { if (w.length > 3) telling.set(w, (telling.get(w) ?? 0) + n); };
      for (const rij of index) for (const [tekst] of rij.velden) for (const w of tekst.trim().split(' ')) tel(w, 1);
      for (const h of HERKEN) for (const w of h.stukken) tel(w, 50); for (const paar of WOORDPAREN) for (const w of paar) tel(w, 5); for (const w of STOPWOORDEN) tel(w, 50);
      index.schat = telling;
    }
    return index.schat;
  }
  function verbeter(index, tekst) {
    const schat = woordenschat(index), fouten = [];
    const nieuw = schoon(aaneen(tekst)).split(' ').map((w) => {
      if (w.length < 4 || /\d/.test(w) || schat.has(w) || index.some((rij) => punten(rij, w))) return w;
      const hoogstens = w.length > 7 ? 2 : 1; let beste = null;
      for (const [kandidaat, vaak] of schat) { const d = verschil(w, kandidaat, hoogstens); if (d <= hoogstens && (!beste || d < beste.d || (d === beste.d && vaak > beste.vaak))) beste = { kandidaat, d, vaak }; }
      if (!beste) return w;
      fouten.push([w, beste.kandidaat]); return beste.kandidaat;
    }).join(' ');
    return { tekst: fouten.length ? nieuw : tekst, fouten };
  }

  // ---------- Twee onderwerpen vergelijken ----------
  // "present perfect of past simple", "some vs any"
  function vergelijk(index, tekst) {
    const delen = schoon(tekst).replace(/\b(a1|a2|b1|b2|c1|c2)\b/g, ' ').trim().split(/ (?:of|or|vs|versus|tegenover|en|and) /).map((d) => d.trim());
    if (delen.length !== 2 || !index.onderwerpen?.length) return null;
    const precies = (d) => index.onderwerpen.find((o) => [o.naam, o.nl].map(schoon).includes(d)) ?? index.onderwerpen.find((o) => o.zoek.split(', ').map(schoon).includes(d) || schoon(o.naam).startsWith(`${d} `));
    const [a, b] = delen.map(precies); return a && b && a !== b ? { onderwerpen: [a, b], woorden: delen } : null;
  }
  function zoekVergelijking(index, tekst, v) {
    const niveaus = leesVraag(tekst).herkend.filter((h) => h.groep === 'niveau').map((h) => h.waarde);
    const uit = index.map((rij, plek) => {
      const heel = rij.velden.slice(0, 2).map(([t]) => t).join(' '), inTitel = v.woorden.filter((w) => heel.includes(` ${w} `)).length, inOnderwerp = v.onderwerpen.filter((o) => rij.x.onderwerpen?.includes(o.id)).length;
      return { x: rij.x, plek, score: inTitel === 2 ? 100 : inOnderwerp === 2 ? 60 : inTitel ? 20 : inOnderwerp ? 10 : 0 };
    }).filter((u) => u.score && (!niveaus.length || u.x.niveaus?.some((n) => niveaus.includes(n.toLowerCase()))));
    return uit.sort((a, b) => b.score - a.score || a.plek - b.plek).map((u) => u.x);
  }

  // ---------- Van woorden naar filters ----------
  // "A2 luisteren vmbo 3" wordt: niveau A2, Listening, vmbo en klas 3. Zo ziet de docent wat we begrepen, en kan die iets weghalen.
  // Is er een les die precies zo heet? Dan laten we de woorden staan.
  function naarFilters(index, tekst) {
    const vraag = leesVraag(tekst), filters = {};
    if (!vraag.tekst || index.some((rij) => rij.titel === vraag.tekst || rij.nl === vraag.tekst) || vergelijk(index, tekst)) return { tekst, filters };
    for (const { groep, waarde } of vraag.herkend) if (index.some((rij) => filter(groep).heeft(rij.x, waarde))) filters[groep] = [...new Set([...(filters[groep] ?? []), waarde])]; else return { tekst, filters: {} };
    // Staat er "vmbo" en ook "vmbo-kb"? Dan is het preciezere genoeg.
    if (filters.doelgroep?.length > 1 && filters.doelgroep.includes('vmbo')) filters.doelgroep = filters.doelgroep.filter((w) => w !== 'vmbo');
    if (vraag.maximaal) filters.tijd = [['10', 0], ['20', 10], ['30', 20], ['45', 30], ['lang', 45]].filter(([, vanaf]) => vanaf < vraag.maximaal).map(([w]) => w);
    const over = vraag.woorden.filter((w) => !STOPWOORDEN.has(w)).join(' ');
    return { tekst: over, filters };
  }

  // Zoekt in de index. Geeft het materiaal terug, het beste eerst.
  function zoek(index, tekst) {
    const samen = vergelijk(index, tekst); if (samen) { const gevonden = zoekVergelijking(index, tekst, samen); if (gevonden.length) return { vraag: { ...leesVraag(tekst), vergelijking: samen.onderwerpen }, gevonden }; }
    const { tekst: goed, fouten } = verbeter(index, tekst), vraag = { ...leesVraag(goed), fouten };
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
    const andere = vraag.herkend.some((h) => (h.groep === 'onderdeel' && h.waarde !== 'grammar') || !['onderdeel', 'niveau', 'toegang', 'leerjaar'].includes(h.groep));
    if (!vraag.woorden.length || andere) return [];
    const heel = vraag.woorden.join(' ');
    return onderwerpen.filter((o) => { const namen = [o.naam, o.nl, ...o.zoek.split(', ')].map(schoon).filter(Boolean); return namen.some((n) => n === heel || stam(n) === stam(heel) || (heel.length > 4 && ` ${n}`.includes(` ${heel}`))); }).slice(0, 2);
  }

  return { FILTERS, filter, keuzenaam, past, schoon, leesVraag, maakIndex, zoek, onbekend, zoekOnderwerpen, tijdvak, naarFilters, vergelijk, verbeter };
})();

if (typeof module !== 'undefined') module.exports = Zoeken;   // voor de tests
