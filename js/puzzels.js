'use strict';

// English Hub: de puzzels voor de werkbladgenerator.
//
// Dit bestand weet niets van grammatica. Het krijgt een paar woorden en maakt daar een puzzel van:
// een woordzoeker, een kruiswoordpuzzel, een doolhof, een geheime boodschap of een tekening in vakjes.
//
// Overal zie je het woordje "toeval". Dat is een dobbelsteen met een code (zie maakToeval).
// Met een andere code krijg je een andere puzzel. Met dezelfde code krijg je precies dezelfde puzzel terug.

const Puzzels = (() => {

  // ==================== DE DOBBELSTEEN ====================

  // De computer rekent van de code een lange rij getallen uit. Die getallen lijken willekeurig,
  // maar bij dezelfde code komt altijd dezelfde rij.
  function maakToeval(code) {
    let stand = 2166136261;
    for (const teken of code) stand = Math.imul(stand ^ teken.charCodeAt(0), 16777619);

    const gooi = () => {   // een getal van 0 tot 1
      stand = (stand + 0x6D2B79F5) | 0;
      let t = Math.imul(stand ^ (stand >>> 15), 1 | stand);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const getal = (tot) => Math.floor(gooi() * tot);   // getal(6) geeft 0, 1, 2, 3, 4 of 5
    const kies = (lijst) => lijst[getal(lijst.length)];

    // Schudt een lijst, zoals een stapel kaarten. De oude lijst blijft heel.
    function schud(lijst) {
      const nieuw = [...lijst];
      for (let i = nieuw.length - 1; i > 0; i--) {
        const j = getal(i + 1);
        [nieuw[i], nieuw[j]] = [nieuw[j], nieuw[i]];
      }
      return nieuw;
    }

    return { gooi, getal, kies, schud };
  }


  // ==================== WOORDZOEKER ====================

  // Letters om de lege vakjes mee te vullen. De e staat er vaker in, want die komt in het Engels veel voor.
  const LETTERS = 'eeeeeeeeeeetttttttaaaaaaaooooooiiiiiinnnnnnsssssrrrrrhhhhlllldddcccuuummmfffpppgggwwyybbvvkkjz';

  // Deze woorden mogen niet per ongeluk in de puzzel staan.
  const VERBODEN = `kut lul hoer kak pik tiet tieten neuk neuken homo flikker nazi sex seks porn porno fuck shit dick cock
    cunt slut whore bitch ass arse tit tits rape kill anus penis vagina bil poep stront klote mof jood neger nigger nigga
    fag gay kkk drugs wiet coke piss pis damn hell crap boob boobs wank twat prick bastard dood moord hitler kanker tering
    tyfus tumor debiel mongool idioot stom dom dik lelijk ugly fat dumb stupid idiot`.split(/\s+/);

  const ALLE_RICHTINGEN = [[1, 0], [0, 1], [1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1], [-1, 1]];

  // Hoe vaak staat dit woord in het rooster? We kijken in alle acht richtingen, dus ook achterstevoren.
  function telWoord(rooster, woord) {
    const plekken = new Set();
    for (let y = 0; y < rooster.length; y++) {
      for (let x = 0; x < rooster[0].length; x++) {
        for (const [dx, dy] of ALLE_RICHTINGEN) {
          let i = 0;
          while (i < woord.length && rooster[y + dy * i]?.[x + dx * i] === woord[i]) i++;
          if (i < woord.length) continue;
          const eind = `${x + dx * (i - 1)},${y + dy * (i - 1)}`;
          plekken.add([`${x},${y}`, eind].sort().join('|'));
        }
      }
    }
    return plekken.size;
  }

  // Zet één woord op een vrije plek. Lukt dat niet, dan geeft de functie null.
  function legWoord(rooster, woord, richtingen, toeval) {
    const maat = rooster.length;
    for (let poging = 0; poging < 120; poging++) {
      const [dx, dy] = toeval.kies(richtingen);
      const x = toeval.getal(maat - dx * (woord.length - 1));
      const y = toeval.getal(maat - dy * (woord.length - 1));

      const vakjes = [...woord].map((letter, i) => ({ letter, x: x + dx * i, y: y + dy * i }));
      const past = vakjes.every((v) => [null, v.letter].includes(rooster[v.y][v.x]));
      const gedeeld = vakjes.filter((v) => rooster[v.y][v.x] === v.letter).length;
      if (!past || gedeeld > woord.length / 2) continue;

      for (const v of vakjes) rooster[v.y][v.x] = v.letter;
      return vakjes;
    }
    return null;
  }

  // Maakt een woordzoeker van maat x maat letters. Elk woord staat er precies één keer in.
  function woordzoeker(woorden, maat, schuin, toeval) {
    const richtingen = schuin ? [[1, 0], [0, 1], [1, 1]] : [[1, 0], [0, 1]];
    const langeEerst = [...woorden].sort((a, b) => b.length - a.length);

    // Een woord als "class" heeft zelf een verboden stukje. Dat mag, maar dan alleen daar.
    const omgekeerd = (woord) => [...woord].reverse().join('');
    const magVaak = new Map(VERBODEN.map((v) => [v, woorden.reduce((som, w) => som + w.split(v).length - 1 + omgekeerd(w).split(v).length - 1, 0)]));

    for (let poging = 0; poging < 60; poging++) {
      const leeg = Array.from({ length: maat }, () => Array(maat).fill(null));
      const gelegd = langeEerst.map((woord) => legWoord(leeg, woord, richtingen, toeval));
      if (gelegd.includes(null)) continue;

      for (let vulling = 0; vulling < 60; vulling++) {
        const rooster = leeg.map((rij) => rij.map((letter) => letter ?? toeval.kies(LETTERS)));
        const netjes = VERBODEN.every((v) => telWoord(rooster, v) <= magVaak.get(v));
        if (netjes && woorden.every((w) => telWoord(rooster, w) === 1)) {
          return { rooster, vakjes: new Set(gelegd.flat().map((v) => `${v.x},${v.y}`)) };
        }
      }
    }
    throw new Error(`De woordzoeker lukt niet: ${woorden.join(' ')}`);
  }


  // ==================== KRUISWOORDPUZZEL ====================

  // Eén poging: leg de woorden één voor één neer, zodat ze elkaar kruisen.
  function legKruiswoord(woorden, maxBreed, maxHoog, toeval) {
    const vakjes = new Map();   // "x,y" → { letter, liggend, staand }
    const gelegd = [];
    const rand = { links: 0, rechts: 0, boven: 0, onder: 0 };
    const pak = (x, y) => vakjes.get(`${x},${y}`);

    const nieuweRand = (woord, x, y, liggend) => ({
      links: Math.min(rand.links, x),
      rechts: Math.max(rand.rechts, liggend ? x + woord.length - 1 : x),
      boven: Math.min(rand.boven, y),
      onder: Math.max(rand.onder, liggend ? y : y + woord.length - 1),
    });

    // Past het woord hier? Dan krijg je het aantal kruisingen. Past het niet, dan krijg je 0.
    function telKruisingen(woord, x, y, liggend) {
      const [dx, dy] = liggend ? [1, 0] : [0, 1];
      if (pak(x - dx, y - dy) || pak(x + dx * woord.length, y + dy * woord.length)) return 0;   // plakt aan een ander woord vast
      let kruisingen = 0;
      for (let i = 0; i < woord.length; i++) {
        const vx = x + dx * i, vy = y + dy * i;
        const vakje = pak(vx, vy);
        if (vakje) {
          if (vakje.letter !== woord[i] || vakje[liggend ? 'liggend' : 'staand']) return 0;
          kruisingen++;
        } else if (pak(vx + dy, vy + dx) || pak(vx - dy, vy - dx)) return 0;   // ligt pal naast een ander woord
      }
      const r = nieuweRand(woord, x, y, liggend);
      return r.rechts - r.links < maxBreed && r.onder - r.boven < maxHoog ? kruisingen : 0;
    }

    function leg(woord, x, y, liggend) {
      Object.assign(rand, nieuweRand(woord, x, y, liggend));
      [...woord].forEach((letter, i) => {
        const plek = liggend ? `${x + i},${y}` : `${x},${y + i}`;
        vakjes.set(plek, { ...vakjes.get(plek), letter, [liggend ? 'liggend' : 'staand']: true });
      });
      gelegd.push({ woord, x, y, liggend });
    }

    // De beste plek heeft veel kruisingen en maakt de puzzel niet groot.
    function besteplek(woord) {
      let beste = null;
      for (const [plek, vakje] of vakjes) {
        const [vx, vy] = plek.split(',').map(Number);
        for (let i = 0; i < woord.length; i++) {
          if (woord[i] !== vakje.letter) continue;
          for (const liggend of [true, false]) {
            const x = liggend ? vx - i : vx, y = liggend ? vy : vy - i;
            const kruisingen = telKruisingen(woord, x, y, liggend);
            if (!kruisingen) continue;
            const r = nieuweRand(woord, x, y, liggend);
            const punten = kruisingen * 10 + toeval.gooi() * 4 - (r.rechts - r.links + r.onder - r.boven) * 0.8;
            if (!beste || punten > beste.punten) beste = { punten, x, y, liggend };
          }
        }
      }
      return beste;
    }

    leg(woorden[0], 0, 0, true);
    let over = woorden.slice(1);
    for (let ronde = 0; ronde < 3; ronde++) {   // wat nu niet past, past straks misschien wel
      over = over.filter((woord) => {
        const plek = besteplek(woord);
        if (plek) leg(woord, plek.x, plek.y, plek.liggend);
        return !plek;
      });
    }

    const breed = rand.rechts - rand.links + 1, hoog = rand.onder - rand.boven + 1;
    return {
      breed, hoog,
      punten: gelegd.length * 100 - breed * hoog * 0.25 - Math.abs(breed - hoog * 1.25) * 1.5,
      woorden: gelegd.map((w) => ({ ...w, x: w.x - rand.links, y: w.y - rand.boven })),
    };
  }

  // Doet veel pogingen en houdt de beste. Daarna krijgen de woorden een nummer.
  function kruiswoord(woorden, maxBreed, maxHoog, toeval) {
    let beste = null;
    for (let poging = 0; poging < 120; poging++) {
      const volgorde = toeval.schud(woorden);
      if (poging % 2 === 0) volgorde.sort((a, b) => b.length - a.length);   // soms de lange woorden eerst
      const nieuw = legKruiswoord(volgorde, maxBreed, maxHoog, toeval);
      if (!beste || nieuw.punten > beste.punten) beste = nieuw;
    }

    const { breed, hoog } = beste;
    const rooster = Array.from({ length: hoog }, () => Array(breed).fill(null));
    for (const w of beste.woorden) {
      [...w.woord].forEach((letter, i) => { rooster[w.liggend ? w.y : w.y + i][w.liggend ? w.x + i : w.x] = letter; });
    }

    // De nummers lopen van links naar rechts en van boven naar beneden.
    const nummers = new Map();
    for (const w of [...beste.woorden].sort((a, b) => a.y - b.y || a.x - b.x)) {
      const plek = `${w.x},${w.y}`;
      if (!nummers.has(plek)) nummers.set(plek, nummers.size + 1);
      w.nummer = nummers.get(plek);
    }
    return { rooster, nummers, breed, hoog, woorden: beste.woorden.sort((a, b) => a.nummer - b.nummer) };
  }


  // ==================== DOOLHOF ====================

  // Een doolhof van kamers. Elke kamer heeft een goede pijl en een foute pijl.
  // Met alleen goede pijlen loop je van de eerste naar de laatste kamer.
  function doolhof(breed, hoog, toeval) {
    const eind = breed * hoog - 1;
    const [kortst, langst] = breed === 4 ? [12, 15] : hoog === 5 ? [7, 11] : [9, 13];

    function buren(kamer) {
      const x = kamer % breed, y = Math.floor(kamer / breed), lijst = [];
      if (x > 0) lijst.push({ kamer: kamer - 1, pijl: 'links' });
      if (x < breed - 1) lijst.push({ kamer: kamer + 1, pijl: 'rechts' });
      if (y > 0) lijst.push({ kamer: kamer - breed, pijl: 'omhoog' });
      if (y < hoog - 1) lijst.push({ kamer: kamer + breed, pijl: 'omlaag' });
      return lijst;
    }

    // Loop willekeurig rond tot je bij het einde bent. Kom nooit twee keer in dezelfde kamer.
    function maakWeg() {
      const weg = [0];
      while (weg.at(-1) !== eind) {
        const vrij = buren(weg.at(-1)).filter((b) => !weg.includes(b.kamer));
        if (!vrij.length) return null;
        weg.push(toeval.kies(vrij).kamer);
      }
      return weg.length >= kortst && weg.length <= langst ? weg : null;
    }

    // Hoeveel kamers op de weg hebben een buur naast de weg? Daar kan het foute antwoord heen.
    const telUitwegen = (weg) => weg.slice(0, -1).filter((k) => buren(k).some((b) => !weg.includes(b.kamer))).length / weg.length;

    let weg = null, punten = -1;
    for (let poging = 0; poging < 1500; poging++) {
      const nieuw = maakWeg();
      if (!nieuw) continue;
      const nieuwePunten = telUitwegen(nieuw) + toeval.gooi() * 0.1;
      if (nieuwePunten > punten) [weg, punten] = [nieuw, nieuwePunten];
    }

    const kamers = [];
    for (let kamer = 0; kamer < eind; kamer++) {
      const alle = toeval.schud(buren(kamer));
      const zonderEind = alle.filter((b) => b.kamer !== eind);
      const plek = weg.indexOf(kamer);
      const naastDeWeg = (b) => !weg.includes(b.kamer);
      let goed, fout;
      if (plek >= 0) {
        goed = alle.find((b) => b.kamer === weg[plek + 1]);
        const rest = zonderEind.filter((b) => b !== goed);
        // Het foute antwoord gaat van de weg af, of anders terug. Nooit verder op de weg: dat is een kortere route.
        fout = rest.find(naastDeWeg) ?? rest.find((b) => weg.indexOf(b.kamer) < plek);
        if (!fout) return doolhof(breed, hoog, toeval);
      } else {
        goed = zonderEind.find(naastDeWeg) ?? zonderEind[0];
        fout = zonderEind.find((b) => b !== goed) ?? alle.find((b) => b !== goed);
      }
      kamers.push({ goed: goed.pijl, fout: fout.pijl });
    }
    return { weg, kamers };
  }


  // ==================== GEHEIME BOODSCHAP ====================

  // Elke boodschap heeft precies 10 letters: één letter voor elke vraag.
  const BOODSCHAPPEN = ['MARVELLOUS', 'INCREDIBLE', 'REMARKABLE', 'IMPRESSIVE', 'DELIGHTFUL', 'AWESOME JOB', 'PERFECT JOB',
    'WORD WIZARD', 'WORD MASTER', 'WORD EXPERT', 'TOP STUDENT', 'TOP LEARNER', 'SUPER SMART', 'SUPER SCORE', 'GREAT SCORE',
    'GREAT BRAIN', 'GREAT START', 'TRULY GREAT', 'BRAIN POWER', 'CLEVER WORK', 'LOVELY WORK', 'STRONG WORK', 'SUPERB WORK',
    'GOOD FOR YOU', 'REALLY GOOD', 'REALLY NICE', 'WELL PLAYED', 'NICELY DONE', 'NICE EFFORT', 'REAL WINNER', 'STAR PLAYER',
    'BRIGHT IDEA', 'FIRST PRIZE', 'FULL POINTS', 'WORLD CLASS', 'CODE SOLVED', 'CASE SOLVED'];


  // ==================== TEKENINGEN IN VAKJES ====================

  // Elke tekening is 12 bij 12 vakjes. Een # is een vakje dat je kleurt.
  const TEKENINGEN = [
    { en: 'a heart', nl: 'een hart', rijen: '............/..##....##../.####..####./############/############/############/.##########./..########../...######.../....####..../.....##...../............' },
    { en: 'a star', nl: 'een ster', rijen: '.....##...../.....##...../....####..../############/.##########./..########../...######.../..########../..###..###../.###....###./.#........#./............' },
    { en: 'a house', nl: 'een huis', rijen: '.....##...../....####..../...######.../..########../.##########./############/.##########./.##..##..##./.##..##..##./.######..##./.######..##./.######..##.' },
    { en: 'a cat', nl: 'een kat', rijen: '#..........#/##........##/###......###/############/############/##..####..##/##..####..##/############/#####..#####/.###.##.###./..##....##../...######...' },
    { en: 'a smiley face', nl: 'een lachend gezicht', rijen: '...######.../..########../.##########./###..##..###/###..##..###/############/############/##.######.##/###......###/.####..####./..########../...######...' },
    { en: 'a fish', nl: 'een vis', rijen: '............/...#####...#/..#######.##/.##.########/.##.########/############/############/.###########/..#######.##/...#####...#/............/............' },
    { en: 'a tree', nl: 'een boom', rijen: '.....##...../....####..../...######.../....####..../...######.../..########../...######.../..########../.##########./############/.....##...../.....##.....' },
    { en: 'a boat', nl: 'een boot', rijen: '.....#....../.....##...../.....###..../.....####.../.....#####../.....######./.....#....../############/.##########./..########../............/............' },
    { en: 'a cup of tea', nl: 'een kop thee', rijen: '...#..#...../..#..#....../...#..#...../............/#########.../###########./#########.##/#########.##/###########./#########.../.#######..../............' },
    { en: 'an umbrella', nl: 'een paraplu', rijen: '.....##...../...######.../..########../.##########./############/#.##.##.##.#/.....##...../.....##...../.....##...../.....##..##./.....##..##./......####..' },
    { en: 'a rocket', nl: 'een raket', rijen: '.....##...../....####..../...######.../...##..##.../...##..##.../...######.../...######.../..########../.##########./###.####.###/#....##....#/.....##.....' },
    { en: 'an apple', nl: 'een appel', rijen: '......###.../.....##...../..###.####../.##########./############/############/############/############/.##########./.##########./..####.###../............' },
    { en: 'a ghost', nl: 'een spook', rijen: '...######.../..########../.##########./.##..##..##./.##..##..##./############/############/############/############/############/##.##..##.##/#...#..#...#' },
    { en: 'a robot', nl: 'een robot', rijen: '.....##...../..########../..#..##..#../..#..##..#../..########../..##....##../..########../....####..../############/#.########.#/#.########.#/..##....##..' },
    { en: 'a flower', nl: 'een bloem', rijen: '...##..##.../..########../..###..###../.###....###./..###..###../..########../...##..##.../.....##...../.##..##..##./.##########./...######.../.....##.....' },
    { en: 'a mushroom', nl: 'een paddenstoel', rijen: '...######.../..##..####../.###..#####./############/##..####..##/##..####..##/############/....####..../....####..../....####..../...######.../............' },
    { en: 'a crown', nl: 'een kroon', rijen: '............/#....##....#/#....##....#/##..####..##/###.####.###/############/############/############/#.##.##.##.#/############/............/............' },
    { en: 'the sun', nl: 'de zon', rijen: '.....##...../.#...##...#./..#......#../....####..../...######.../##.######.##/##.######.##/...######.../....####..../..#......#../.#...##...#./.....##.....' },
    { en: 'a butterfly', nl: 'een vlinder', rijen: '............/##..#..#..##/####.##.####/############/#.########.#/############/..########../.####..####./.###....###./..##....##../............/............' },
    { en: 'a key', nl: 'een sleutel', rijen: '............/..####....../.######...../##....##..../##....######/##....######/##....##.#.#/.######..#.#/..####....../............/............/............' },
  ];

  // Geeft de rijen van een tekening. Soms in spiegelbeeld, dan kijkt de vis de andere kant op.
  function tekening(plaatje, spiegel) {
    const rijen = plaatje.rijen.split('/').map((rij) => [...rij].map((teken) => teken === '#'));
    return spiegel ? rijen.map((rij) => rij.reverse()) : rijen;
  }


  return { maakToeval, telWoord, woordzoeker, kruiswoord, doolhof, BOODSCHAPPEN, TEKENINGEN, tekening };
})();
