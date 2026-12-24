'use strict';

// English Hub: de tekstmaker. Hij maakt een nieuwe leesles uit losse bouwstenen.
//
// Zo werkt het:
//   1. In teksten/generator/a1.json (en a2, b1, b2) staan plannen. Een plan is een verhaal, een e-mail of een
//      artikel in stukken: wie er meedoet, wat er kan gebeuren, en op welke manieren je dat kunt zeggen.
//   2. Een code, zoals A2-R1-7KQ2M9, bepaalt alle keuzes. Dezelfde code geeft dus altijd dezelfde tekst.
//      A2 is het niveau, R1 is het plan en 7KQ2M9 is het toeval.
//   3. Dit bestand maakt er een les van in dezelfde vorm als de lessen in de map teksten.
//      Daarom kan js/leesles.js de les laten zien, en hulp/leesblad.js hem printen.
//
// Zo ziet een plan eruit:
//   feiten   wat er gekozen wordt. "@mens" is een lijst die voor alle plannen geldt.
//   tekst    alinea's met zinnen. {a} is de naam van persoon a, {a.he} is "he" of "she".
//            {^a.he} is hetzelfde met een hoofdletter.
//            "@dag Today is {dag}." geeft de zin een naam: dag. Een vraag kan daarnaar verwijzen.
//            [zin, zin] betekent: kies er één. { als, t } betekent: alleen als het feit klopt.
//   v        de vragen. Hoort een vraag bij een zin die niet in de tekst kwam? Dan valt die vraag weg.
//   s        de samenvatting, met [[gaten]].

const Tekstmaker = (() => {
  const TEKENS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';   // zonder 0, 1, I en O, want die lijken op elkaar
  const LENGTE = 6;

  // Hoeveel vragen krijgt een les, en hoeveel punten is een vraag waard?
  const VORM = {
    a1: { kies: 5, waar: 5, typ: 0, woord: 0, gaten: 5, tempo: 70 },
    a2: { kies: 5, waar: 5, typ: 0, woord: 0, gaten: 5, tempo: 90 },
    b1: { kies: 5, waar: 5, typ: 4, woord: 0, gaten: 6, tempo: 120 },
    b2: { kies: 6, waar: 0, typ: 0, woord: 4, gaten: 6, tempo: 150 },
  };


  // ==================== TOEVAL EN CODES ====================

  // Toeval dat bij een tekst hoort: dezelfde tekst geeft altijd dezelfde rij getallen.
  function maakToeval(tekst) {
    let stand = 2166136261;
    for (const teken of tekst) stand = Math.imul(stand ^ teken.codePointAt(0), 16777619);
    const getal = () => {
      stand = (stand + 0x6d2b79f5) | 0;
      let t = Math.imul(stand ^ (stand >>> 15), 1 | stand);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
      kies: (lijst) => lijst[Math.floor(getal() * lijst.length)],
      schud: (lijst) => lijst.map((ding) => [getal(), ding]).sort((x, y) => x[0] - y[0]).map(([, ding]) => ding),
    };
  }

  const nieuwZaad = () => Array.from(crypto.getRandomValues(new Uint32Array(LENGTE)), (getal) => TEKENS[getal % TEKENS.length]).join('');
  const maakCode = (niveau, plan, zaad) => `${niveau.toUpperCase()}-${plan.code}-${zaad}`;

  // Leest een code die iemand heeft getypt. Klopt hij niet, dan krijg je null.
  function leesCode(tekst) {
    const [, niveau, plan, zaad] = String(tekst ?? '').toUpperCase().replace(/\s/g, '').match(/^(A1|A2|B1|B2)-?([A-Z]\d)-?([2-9A-HJ-NP-Z]{6})$/) ?? [];
    return niveau ? { niveau: niveau.toLowerCase(), plan, zaad } : null;
  }


  // ==================== VAN BOUWSTENEN NAAR TEKST ====================

  // Zet een hoofdletter aan het begin van elke zin, en maakt van "a apple" "an apple".
  function maakNet(tekst) {
    return tekst
      .replace(/\b([Aa]) (?=[‘“*]?[aeiou])(?![‘“*]?(?:uni|use|euro|one\b|once\b))/gi, '$1n ')
      .replace(/([.!?]”)\./g, '$1')   // na “Is it?” komt geen extra punt
      .replace(/(^|[.!?] “?|\.” “?|\n|: “|^“)([a-z])/g, (_, ervoor, letter) => ervoor + letter.toUpperCase());
  }
  const metHoofdletter = (tekst) => tekst.replace(/^([“‘]?)([a-z])/, (_, teken, letter) => teken + letter.toUpperCase());
  const kaal = (tekst) => tekst.replaceAll('*', '');

  // In een Engelse titel krijgt bijna elk woord een hoofdletter: "The New Girl in Class".
  const KLEIN_IN_TITEL = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'of', 'in', 'on', 'to', 'at', 'by', 'as', 'for']);
  const maakTitel = (tekst) => metHoofdletter(tekst.replace(/(?<=\s)[a-z][\p{L}’]*/gu, (woord) => (KLEIN_IN_TITEL.has(woord) ? woord : metHoofdletter(woord))));
  const ietsMetNaam = (ding) => (typeof ding === 'object' ? ding.n : ding);   // een feit is een woord, of een rijtje met n erin

  // Kiest alle feiten. Twee keer uit dezelfde lijst geeft nooit twee keer hetzelfde.
  function kiesFeiten(plan, lijsten, toeval) {
    const feiten = {}, over = {}, stapels = new Map();
    for (const [naam, bron] of Object.entries(plan.feiten)) {
      const lijst = typeof bron === 'string' ? lijsten[bron.slice(1)] : bron;
      if (!stapels.has(lijst)) stapels.set(lijst, toeval.schud(lijst));
      feiten[naam] = stapels.get(lijst).shift();
      over[naam] = stapels.get(lijst);   // wat er niet gekozen is, wordt later een fout antwoord
    }
    return { feiten, over };
  }

  function maakSchrijver(plan, lijsten, toeval) {
    const { feiten, over } = kiesFeiten(plan, lijsten, toeval);
    let hoofdtekst = '';

    // Staat dit woord al in de tekst? Dan is het geen goed fout antwoord.
    const staatErin = (woord) => new RegExp(`(^|[^\\p{L}\\d])${woord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\d])`, 'iu').test(hoofdtekst);

    // {dag} is het gekozen feit. {dag~1} is een ander ding uit dezelfde lijst, dat niet in de tekst staat.
    function waarde(naam, ander, veld = 'n') {
      const lees = (ding) => (typeof ding === 'object' ? ding[veld] : ding);
      const uit = ander ? over[naam]?.map(lees).filter((woord) => woord && !staatErin(woord))[ander - 1] : lees(feiten[naam]);
      if (uit === undefined) throw new Error(`Geen waarde voor {${naam}${ander ? `~${ander}` : ''}.${veld}}`);
      return uit;
    }
    function vul(tekst) {
      let uit = tekst;
      for (let ronde = 0; ronde < 4 && uit.includes('{'); ronde++) {
        uit = uit.replace(/\{(\^?)([A-Za-z]+\d?)(?:~(\d))?(?:\.(\w+))?\}/g, (_, groot, naam, ander, veld) => (groot ? metHoofdletter : String)(waarde(naam, +ander, veld)));
      }
      return uit.replace(/(half past \w+) o’clock/g, '$1');   // "half past four o’clock" is geen goed Engels
    }

    // Kloppen de voorwaarden? Bijvoorbeeld { einde: 'goed' } of { weer: ['rain', 'snow'] }
    const klopt = (als = {}) => Object.entries(als).every(([naam, goed]) => [].concat(goed).includes(feiten[naam]?.id ?? ietsMetNaam(feiten[naam])));

    // Maakt van een stuk van het plan een rij zinnen: { naam, zin }
    function schrijf(stuk) {
      if (Array.isArray(stuk)) {
        const mag = stuk.filter((keuze) => klopt(keuze.als));
        return mag.length ? schrijf(toeval.kies(mag)) : [];
      }
      if (typeof stuk === 'object') return klopt(stuk.als) ? [].concat(stuk.t).flatMap(schrijf) : [];
      const [, naam, zin] = stuk.match(/^(?:@(\w+) )?(.*)$/s);
      return [{ naam, zin: maakNet(vul(zin)) }];
    }
    const maakAlineas = (stukken) => stukken.map((alinea) => alinea.flatMap(schrijf)).filter((alinea) => alinea.length);

    return { feiten, vul, klopt, schrijf, maakAlineas, onthoud: (tekst) => { hoofdtekst = tekst; } };
  }

  const plak = (zinnen) => zinnen.map(({ zin }) => zin).join(' ').replace(/\n /g, '\n');


  // ==================== DE VRAGEN ====================

  // Uitleg bij een antwoord. Bij B2 is die in het Engels.
  const citaat = (zin) => `“${kaal(zin).trim().replaceAll('“', '‘').replaceAll('”', '’')}”`;
  const UITLEG = {
    nl: {
      goed: (zin) => `Goed. Er staat: ${citaat(zin)}`,
      fout: ['Dat staat niet in de tekst.', 'Daar staat niets over in de tekst.', 'De tekst zegt dit niet.'],
      waar: (zin) => `Waar. Er staat: ${citaat(zin)}`,
      nietWaar: (zin) => `Niet waar. Er staat: ${citaat(zin)}`,
      typ: (zin, alinea) => `In alinea ${alinea} staat: ${citaat(zin)}`,
      woordGoed: (woord, betekenis) => `Goed. “${woord}” betekent hier “${betekenis}”.`,
      woordFout: ['Dat betekent het hier niet. Lees de hele zin nog een keer.', 'Kijk naar de zinnen eromheen. Dan past deze betekenis niet.', 'Deze betekenis past niet in de zin.'],
      gat: (zin) => `In de tekst staat: ${citaat(zin)}`,
    },
    en: {
      goed: (zin) => `Correct. The text says: ${citaat(zin)}`,
      fout: ['The text does not say this.', 'This is not mentioned in the text.', 'There is nothing about this in the text.'],
      waar: (zin) => `Waar. The text says: ${citaat(zin)}`,
      nietWaar: (zin) => `Niet waar. The text says: ${citaat(zin)}`,
      typ: (zin, alinea) => `Paragraph ${alinea} says: ${citaat(zin)}`,
      woordGoed: (woord, betekenis) => `Correct. Here “${woord}” means “${betekenis}”.`,
      woordFout: ['That is not what it means here. Read the whole sentence again.', 'Look at the sentences around it. This meaning does not fit.', 'This meaning does not fit in the sentence.'],
      gat: (zin) => `The text says: ${citaat(zin)}`,
    },
  };

  // Uitleg die niets over de tekst zelf zegt. Op het antwoordblad laten we die weg.
  const ALGEMEEN = new Set(Object.values(UITLEG).flatMap((taal) => [...taal.fout, ...taal.woordFout]));

  // Maakt van een getal in woorden ook cijfers: "twenty-six" wordt 26, "a hundred and twenty" wordt 120.
  // Zo is een antwoord ook goed als de leerling cijfers typt.
  const GETAL = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((woord, i) => [woord, i]).concat('twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((woord, i) => [woord, 20 + i * 10])));
  function maakCijfers(tekst) {
    const [, honderd, rest] = tekst.toLowerCase().match(/^(?:(a|\w+) hundred(?: and )?)?(.*)$/);
    const delen = rest ? rest.split('-').map((woord) => GETAL[woord]) : [0];
    const som = delen.reduce((x, y) => x + y, 0) + (honderd ? 100 * (honderd === 'a' ? 1 : GETAL[honderd]) : 0);
    return Number.isInteger(som) ? [String(som)] : [];
  }

  // Een antwoord met eigen uitleg staat in het plan als "antwoord|uitleg".
  const splits = (tekst) => { const plek = tekst.indexOf('|'); return plek < 0 ? [tekst] : [tekst.slice(0, plek), tekst.slice(plek + 1)]; };

  // Zet de antwoorden in een willekeurige volgorde. Nooit drie keer achter elkaar dezelfde letter goed.
  function schudAntwoorden(vragen, toeval) {
    const eerder = [];
    for (const vraag of vragen) {
      let volgorde;
      do volgorde = toeval.schud(vraag.opties.map((_, i) => i));
      while (eerder.length > 1 && volgorde.indexOf(0) === eerder.at(-1) && eerder.at(-1) === eerder.at(-2));
      vraag.opties = volgorde.map((i) => vraag.opties[i]);
      vraag.uitleg = volgorde.map((i) => vraag.uitleg[i]);
      vraag.goed = volgorde.indexOf(0);
      eerder.push(vraag.goed);
    }
    return vragen;
  }

  // Kiest de vragen. Elke zin wordt liefst maar één keer gebruikt, want anders geeft de ene vraag de andere weg.
  function kiesVragen(plan, vorm, zinnen, schrijver, toeval) {
    const kan = plan.v.filter(([soort, naam, ...rest]) => zinnen.has(naam) && schrijver.klopt(rest.at(-1)?.als));
    const van = (soort) => kan.filter((vraag) => vraag[0] === soort);
    const hoofd = toeval.schud(van('h')).slice(0, 1);

    for (let poging = 0; poging < 400; poging++) {
      const gebruikt = new Set(hoofd.map((vraag) => vraag[1]));
      const pak = (lijst, aantal) => {
        const gekozen = [];
        const doos = toeval.schud(lijst);
        for (const vraag of poging < 200 ? doos.filter((v) => !gebruikt.has(v[1])) : doos) {
          if (gekozen.length === aantal) break;
          if (gekozen.some((v) => v[1] === vraag[1])) continue;
          gekozen.push(vraag);
          gebruikt.add(vraag[1]);
        }
        return gekozen;
      };
      const typ = pak(van('t'), vorm.typ), woord = pak(van('m'), vorm.woord);
      const kies = pak(van('k'), vorm.kies - hoofd.length), waar = pak(van('w'), vorm.waar);
      const aantalWaar = waar.filter((vraag) => vraag[4]).length;
      if (typ.length < vorm.typ || woord.length < vorm.woord || kies.length < vorm.kies - hoofd.length || waar.length < vorm.waar) continue;
      if (vorm.waar && (aantalWaar < 2 || aantalWaar > 3)) continue;
      return { hoofd, kies, waar, typ, woord };
    }
    throw new Error('Te weinig vragen');
  }

  function maakVragen(plan, vorm, alineas, schrijver, toeval, taal, taalniveau) {
    const zinnen = new Map(), plek = new Map();
    alineas.forEach((alinea, i) => alinea.forEach(({ naam, zin }) => {
      if (!naam) return;
      zinnen.set(naam, zin.trim());
      plek.set(naam, { alinea: i + 1, volgorde: plek.size });
    }));
    const u = UITLEG[taal];
    const { vul } = schrijver;
    const gekozen = kiesVragen(plan, vorm, zinnen, schrijver, toeval);
    const opVolgorde = (lijst) => lijst.sort((x, y) => plek.get(x[1]).volgorde - plek.get(y[1]).volgorde);
    const basis = (naam) => ({ plek: kaal(zinnen.get(naam)), alinea: plek.get(naam).alinea });
    const antwoorden = (goed, fout, naam, uitlegGoed, uitlegFout) => {
      const reden = toeval.schud(uitlegFout);
      const [tekst, eigen] = splits(vul(goed));
      const rest = toeval.schud(fout).slice(0, taalniveau === 'a' ? 2 : 3).map((f) => splits(vul(f)));   // bij A1 en A2 zijn er drie antwoorden, bij B1 en B2 vier
      return {
        opties: [tekst, ...rest.map(([t]) => t)].map(metHoofdletter),
        uitleg: [eigen ? `${taal === 'en' ? 'Correct' : 'Goed'}. ${maakNet(eigen)}` : uitlegGoed(tekst), ...rest.map(([, waarom], i) => (waarom ? maakNet(waarom) : reden[i % reden.length]))],
      };
    };

    const kies = ([soort, naam, ...rest]) => {
      const [vaardigheid, vraag, goed, fout] = soort === 'h' ? ['hoofd', ...rest] : rest;
      return { vraag: maakNet(vul(vraag)), ...antwoorden(goed, fout, naam, () => u.goed(zinnen.get(naam)), u.fout), kan: vaardigheid, ...basis(naam) };
    };
    const waar = ([, naam, vaardigheid, zin, isWaar, eigen]) => ({
      vraag: maakNet(vul(zin)), goed: isWaar ? 0 : 1, kan: vaardigheid, ...basis(naam),
      uitleg: typeof eigen === 'string' ? `${isWaar ? 'Waar' : 'Niet waar'}. ${maakNet(vul(eigen))}` : (isWaar ? u.waar : u.nietWaar)(zinnen.get(naam)),
    });
    const typ = ([, naam, vraag, goed]) => ({ vraag: maakNet(vul(vraag)), goed: goed.map(vul).flatMap((woord) => [woord, ...maakCijfers(woord)]), uitleg: u.typ(zinnen.get(naam), plek.get(naam).alinea), kan: 'zoek', ...basis(naam) });
    const woord = ([, naam, ding, goed, fout]) => {
      const betekenis = splits(vul(goed))[0];
      return { vraag: `“${vul(ding)}” (${taal === 'en' ? 'paragraph' : 'alinea'} ${plek.get(naam).alinea})`, ...antwoorden(goed, fout, naam, () => u.woordGoed(vul(ding), betekenis), u.woordFout), kan: 'woord', ...basis(naam) };
    };

    const kiesvragen = opVolgorde(gekozen.kies).map(kies);
    const hoofd = gekozen.hoofd.map(kies);
    return {
      kies: schudAntwoorden(vorm.waar && !vorm.typ ? [...hoofd, ...kiesvragen] : [...kiesvragen, ...hoofd], toeval),   // bij B1 en B2 komt de vraag over de hele tekst als laatste
      waar: opVolgorde(gekozen.waar).map(waar),
      typ: opVolgorde(gekozen.typ).map(typ),
      woord: schudAntwoorden(opVolgorde(gekozen.woord).map(woord), toeval),
      zinnen,
    };
  }

  // De samenvatting. Een gat ziet er zo uit: [[woord@zin]] of [[woord/ander goed woord|uitleg]].
  // Zijn er meer gaten dan nodig? Dan vullen we de rest zelf in.
  function maakSamenvatting(plan, vorm, schrijver, zinnen, toeval, u) {
    const alineas = schrijver.maakAlineas(plan.s).map(plak);
    const alle = alineas.join('\n').match(/\[\[[^\]]+\]\]/g) ?? [];
    if (alle.length < vorm.gaten) throw new Error('Te weinig gaten');
    const kiesGaten = new Set(toeval.schud(alle.map((_, i) => i)).slice(0, vorm.gaten));
    let teller = -1;
    const vragen = [];
    const tekst = alineas.map((alinea) => alinea.replace(/\[\[([^\]]+)\]\]/g, (_, gat) => {
      teller += 1;
      const [antwoord, eigen] = splits(gat);
      const [woorden, naam] = antwoord.split('@');
      const goed = woorden.split('/');
      if (!kiesGaten.has(teller)) return goed[0];
      vragen.push({ goed, uitleg: eigen ?? u.gat(zinnen.get(naam) ?? ''), kan: plan.x ? 'woord' : 'taal' });
      return `[${vragen.length}]`;
    }));
    if (!plan.x) return { alineas: tekst, vragen };

    // Bij A1 en A2 staan de woorden in een rijtje, met twee woorden die overblijven.
    const extra = toeval.schud(plan.x.map(schrijver.vul)).filter((woord) => !vragen.some((v) => v.goed[0] === woord)).slice(0, 2);
    const bank = [...vragen.map((vraag) => vraag.goed[0]), ...extra].sort((x, y) => x.localeCompare(y));
    if (new Set(bank).size !== bank.length || extra.length < 2) throw new Error('Woordenrij klopt niet');
    for (const vraag of vragen) vraag.goed = bank.indexOf(vraag.goed[0]);
    return { alineas: tekst, vragen, bank };
  }


  // ==================== DE LES ====================

  const DELEN = {
    nl: {
      kies: { kop: 'Wat staat er in de tekst?', opdracht: 'Lees de tekst. Kies het goede antwoord.', tip: 'Lees eerst de vraag. Zoek dan de goede plek in de tekst.' },
      waar: { kop: 'Waar of niet waar?', opdracht: 'Klopt de zin met de tekst? Kies True (waar) of False (niet waar).', tip: 'Let op kleine woorden. Eén woord kan het verschil maken.' },
      gaten: { kop: 'Vul de samenvatting aan', opdracht: 'Kies bij elk gat het goede woord. Er blijven twee woorden over.', tip: 'Lees eerst de hele samenvatting. Kijk daarna pas naar de woorden.' },
    },
    en: {
      kies: { kop: 'Understanding the text', opdracht: 'Read the text. For each question, choose the correct answer: A, B, C or D.', tip: 'Read the whole text once before you look at the options. Then find the lines that belong to each question.' },
      waar: { kop: 'True or false?', opdracht: 'Are these sentences true or false?', tip: 'Look for the same idea in other words. One small word can make a sentence false.' },
      typ: { kop: 'Find the details', opdracht: 'Write ONE word or a number from the text for each answer.', tip: 'Do not read everything again. Move your eyes quickly over the text and look for names and numbers.' },
      woord: { kop: 'Words in context', opdracht: 'Find the words in the text. What do they mean there?', tip: 'Read the sentence before and after the word. Then try each option in its place.' },
      gaten: { kop: 'One word for each gap', opdracht: 'Complete the summary. Write ONE word in each gap.', tip: 'Decide what type of word is missing. It is often a small word, such as “of”, “was” or “if”.' },
    },
  };

  const telWoorden = (tekst) => kaal(tekst).split(/\s+/).filter((woord) => /[\p{L}\d]/u.test(woord)).length;

  // Kijkt streng of de les klopt. Geeft een lijst met problemen, of een lege lijst.
  function keur(les) {
    const fouten = [];
    const hoofdtekst = les.teksten.main.alineas.map(kaal).join('\n');
    const alles = JSON.stringify(les, null, 1);
    if (/\{[A-Za-z^]/.test(alles)) fouten.push('er staat nog een { in');
    if (/undefined|NaN|\[\[|\]\]|@\w/.test(alles)) fouten.push('er staat iets in dat er niet hoort');
    for (const deel of les.delen) for (const vraag of deel.vragen) {
      if (vraag.plek && hoofdtekst.split(vraag.plek).length !== 2) fouten.push(`plek niet precies één keer: ${vraag.plek}`);
      if (vraag.opties && new Set(vraag.opties.map((o) => o.toLowerCase())).size !== vraag.opties.length) fouten.push(`dubbel antwoord: ${vraag.opties.join(' / ')}`);
    }
    return fouten;
  }

  // Maakt de les die bij een code hoort. Lukt het niet, dan komt er een fout.
  function maakLes(bouwstenen, { niveau, plan: naam, zaad }) {
    const plan = bouwstenen.plannen.find((p) => p.code === naam);
    if (!plan) throw new Error(`Plan ${naam} bestaat niet`);
    const onderwerp = bouwstenen.onderwerpen.find((o) => o.id === plan.onderwerp);
    const toeval = maakToeval(`${niveau}/${naam}/${zaad}`);
    const vorm = VORM[niveau];
    const taal = niveau.startsWith('a') ? 'nl' : 'en', uitlegtaal = niveau === 'b2' ? 'en' : 'nl';

    const schrijver = maakSchrijver(plan, bouwstenen.lijsten, toeval);
    const net = (tekst) => maakNet(schrijver.vul(tekst));
    const stukken = schrijver.maakAlineas(plan.tekst);
    const alineas = stukken.map(plak);
    const hoofdtekst = kaal(alineas.join('\n'));
    schrijver.onthoud(hoofdtekst);

    const vragen = maakVragen(plan, vorm, stukken, schrijver, toeval, uitlegtaal, niveau[0]);
    const samenvatting = maakSamenvatting(plan, vorm, schrijver, vragen.zinnen, toeval, UITLEG[uitlegtaal]);

    // Alleen woorden die echt in de tekst staan. De eerste zes krijgt de leerling vooraf.
    const woorden = plan.w.filter(([, , zoek, als]) => schrijver.klopt(als) && hoofdtekst.toLowerCase().includes(schrijver.vul(zoek).toLowerCase())).map(([woord, betekenis]) => [schrijver.vul(woord), schrijver.vul(betekenis)]);
    const vooraf = woorden.slice(0, 6);
    if (vooraf.length < 4) throw new Error('Te weinig woorden');

    const DEEL = DELEN[taal];
    const maakDeel = (soort, vorm_, tekst, punt, extra = {}) => ({ ...DEEL[soort], kop: DEEL[soort].kop, tekst, soort: vorm_, punt, ...extra });
    const delen = [
      { ...maakDeel('kies', 'kies', 'main', niveau === 'b2' ? 2 : 1), vragen: vragen.kies },
      ...(vorm.waar ? [{ ...maakDeel('waar', 'waar', 'main', 1), vragen: vragen.waar }] : []),
      ...(vorm.typ ? [{ ...maakDeel('typ', 'typ', 'main', 1), vragen: vragen.typ }] : []),
      ...(vorm.woord ? [{ ...maakDeel('woord', 'kies', 'main', 1), vragen: vragen.woord }] : []),
      { ...maakDeel('gaten', 'gaten', 'samenvatting', 1, samenvatting.bank ? { bank: samenvatting.bank } : {}), vragen: samenvatting.vragen },
    ];
    if (taal === 'en') delen.forEach((deel, i) => { deel.kop = `Part ${i + 1} · ${deel.kop}`; });

    const KOP = taal === 'nl'
      ? { koppel: ['Deze woorden heb je nodig', 'Kies bij elk Engels woord de goede betekenis.'], voorspel: 'Wat denk je?', stelling: 'Wat vind jij?', eens: ['Eens', 'Oneens'], samenvatting: ['The text in short', 'Samenvatting'] }
      : { koppel: ['Useful words', 'Choose the correct meaning for each word.'], voorspel: 'Make a prediction', stelling: 'Agree or disagree?', eens: ['Agree', 'Disagree'], samenvatting: ['The text in short', 'Summary'] };
    const titel = maakTitel(net(toeval.kies(plan.titel.filter((t) => schrijver.klopt(t.als)).map((t) => t.t ?? t))));
    const aantalWoorden = telWoorden(hoofdtekst);

    const les = {
      niveau, titel, intro: net(plan.intro), doelen: bouwstenen.doelen,
      voor: [
        { soort: 'koppel', kop: KOP.koppel[0], tekst: KOP.koppel[1], paren: vooraf },
        { soort: 'voorspel', kop: KOP.voorspel, tekst: net(plan.voorspel.tekst), opties: toeval.schud(plan.voorspel.opties).map((optie) => metHoofdletter(schrijver.vul(optie))), terug: net(plan.voorspel.terug) },
        { soort: 'stelling', kop: KOP.stelling, tekst: net(plan.stelling), opties: KOP.eens },
      ],
      teksten: {
        main: { kop: titel, genre: plan.genre, ...(plan.vorm && { vorm: plan.vorm }), alineas, woorden: woorden.slice(6, 12), noot: bouwstenen.noot },
        samenvatting: { kop: KOP.samenvatting[0], genre: KOP.samenvatting[1], alineas: samenvatting.alineas, woorden: [] },
      },
      delen,
      na: { vragen: plan.na.vragen.map(net), hulp: plan.na.hulp.map(net), taak: { kop: net(plan.na.taak.kop), tekst: net(plan.na.taak.tekst), voorbeeld: net(plan.na.taak.voorbeeld) } },
    };
    const fouten = keur(les);
    if (fouten.length) throw new Error(fouten.join('; '));

    // Deze gegevens staan bij gewone lessen in teksten/overzicht.json.
    const code = maakCode(niveau, plan, zaad);
    const thema = { titel: onderwerp.en, nl: onderwerp.nl, genre: plan.genre, code, foto: onderwerp.foto, lessen: { [niveau]: { woorden: aantalWoorden, minuten: Math.max(1, Math.round(aantalWoorden / vorm.tempo)) } } };
    return { les, thema, code, plan };
  }

  // Zoekt een nieuwe tekst die klopt. vorige is het plan van de laatste tekst: we nemen liever een ander.
  function maakNieuw(bouwstenen, niveau, onderwerp, vorige) {
    const kan = bouwstenen.plannen.filter((plan) => !onderwerp || plan.onderwerp === onderwerp);
    const anders = kan.filter((plan) => plan.code !== vorige);
    for (let poging = 0; poging < 60; poging++) {
      const plan = maakToeval(nieuwZaad()).kies(anders.length ? anders : kan);
      try {
        return maakLes(bouwstenen, { niveau, plan: plan.code, zaad: nieuwZaad() });
      } catch (fout) {
        console.info(`${plan.code}: ${fout.message}`);   // deze mix klopt niet helemaal: we proberen een andere
      }
    }
    throw new Error('Geen tekst gevonden die klopt');
  }

  const haalBouwstenen = async (niveau) => {
    const antwoord = await fetch(`teksten/generator/${niveau}.json`);
    if (!antwoord.ok) throw new Error(`Kan de bouwstenen van ${niveau} niet laden`);
    return antwoord.json();
  };

  return { leesCode, maakLes, maakNieuw, haalBouwstenen, keur, telWoorden, VORM, ALGEMEEN };
})();

if (typeof module !== 'undefined') module.exports = Tekstmaker;   // voor de tests
