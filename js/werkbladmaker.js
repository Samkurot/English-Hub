'use strict';

// English Hub: maakt de werkbladen voor de generator (generator.html).
//
// Zo werkt het, stap voor stap:
//   1. We halen alle vragen van een les op. Dat zijn er 600 tot 800.
//   2. De code van het werkblad bepaalt welke vragen erop komen, en in welke volgorde.
//   3. De namen worden geruild: Tom wordt bijvoorbeeld Bilal. Zo worden de zinnen ook weer anders.
//   4. Van de vragen maken we HTML: de bladzijde voor de leerling en de antwoorden voor de docent.
//
// Een code ziet er zo uit: B7K4R2M9-3
//   B7K4R2M9  hoort bij jouw bezoek aan de pagina. Er zijn 655 miljoen mogelijkheden.
//   3         is het derde werkblad dat je maakt.
//   Soms staat er nog een letter achter, zoals B7K4R2M9-3b. Dan zijn de zinnen lang en staan er minder vragen op.

const Werkbladmaker = (() => {
  const { maakToeval } = Puzzels;

  const SOORTEN = [
    { id: 'mix', naam: 'Mix van oefeningen', kort: 'Vier oefeningen op één blad', plaatje: 'memo' },
    { id: 'kies', naam: 'Kies het goede antwoord', kort: 'Meerkeuzevragen', plaatje: 'check-mark-button' },
    { id: 'vul-in', naam: 'Vul in', kort: 'Zelf het goede woord schrijven', plaatje: 'pencil' },
    { id: 'zinnen-bouwen', naam: 'Zinnen bouwen', kort: 'Woorden op volgorde zetten', plaatje: 'brick' },
    { id: 'zoek-de-fout', naam: 'Zoek de fout', kort: 'Fouten vinden en verbeteren', plaatje: 'detective' },
    { id: 'verbind', naam: 'Verbind de zinnen', kort: 'Engels en Nederlands bij elkaar', plaatje: 'link' },
    { id: 'woordzoeker', naam: 'Woordzoeker', kort: 'Woorden zoeken in een rooster', plaatje: 'magnifying-glass-tilted-left' },
    { id: 'kruiswoordpuzzel', naam: 'Kruiswoordpuzzel', kort: 'Puzzel met Engelse woorden', plaatje: 'puzzle-piece' },
    { id: 'geheime-code', naam: 'Geheime code', kort: 'De antwoorden maken een boodschap', plaatje: 'locked-with-key' },
    { id: 'verborgen-tekening', naam: 'Verborgen tekening', kort: 'Kleuren met de goede antwoorden', plaatje: 'artist-palette' },
    { id: 'doolhof', naam: 'Doolhof', kort: 'Vind de weg met goede antwoorden', plaatje: 'compass' },
    { id: 'domino', naam: 'Domino', kort: 'Knippen en aan elkaar leggen', plaatje: 'scissors' },
    { id: 'bordspel', naam: 'Bordspel', kort: 'Spel met een dobbelsteen', plaatje: 'game-die' },
    { id: 'bingo', naam: 'Bingo', kort: 'Spel voor de hele klas', plaatje: 'bullseye' },
  ];


  // ==================== DE CODE ====================

  const RUIMTE = ['', 'b', 'c', 'd'];   // hoe later de letter, hoe minder vragen op het blad

  // Een letter en een cijfer, vier keer. Zonder klinkers, want zo ontstaan er geen woorden.
  function maakBasis() {
    const getallen = crypto.getRandomValues(new Uint32Array(8));
    return [...getallen].map((getal, i) => {
      const tekens = i % 2 ? '23456789' : 'BCDFGHJKLMNPQRSTVWXZ';
      return tekens[getal % tekens.length];
    }).join('');
  }

  const maakCode = (basis, nummer, ruimte = 0) => `${basis}-${nummer}${RUIMTE[ruimte]}`;

  // Leest een code die iemand heeft getypt. Klopt hij niet, dan krijg je null.
  function leesCode(tekst) {
    const delen = /^((?:[A-Z]\d){4})-(\d{1,4})([b-d]?)$/i.exec((tekst ?? '').replace(/\s/g, ''));
    return delen && { basis: delen[1].toUpperCase(), nummer: Number(delen[2]), ruimte: RUIMTE.indexOf(delen[3].toLowerCase()) };
  }


  // ==================== TEKST ====================

  // Tekens die in HTML iets betekenen, maken we onschadelijk.
  const veilig = (tekst) => String(tekst).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // In de lessen staat *woord*, ~is~ of ^work^. Dat zijn de kleuren: onderwerp van de les, hulpwerkwoord en werkwoord.
  const KLEUR = { '*': 't', '~': 'h', '^': 'w' };
  const kleur = (tekst) => veilig(tekst).replace(/([*~^])(.+?)\1/g, (_, teken, woord) => `<b class="${KLEUR[teken]}">${woord}</b>`).replace(/\n/g, '<br>');

  const hoofdletter = (woord) => woord.charAt(0).toUpperCase() + woord.slice(1);

  // Staat de open plek vooraan in een zin? Dan krijgt het woord een hoofdletter.
  const inGat = (vraag, woord) => (/(^|[.!?:] |\n)"?___/.test(vraag.zin) ? hoofdletter(woord) : woord);
  const heleZin = (vraag) => vraag.zin.replace('___', () => inGat(vraag, vraag.antwoord));

  // Op papier kun je niet typen of klikken.
  const voorPapier = (tekst) => tekst.replace(/\bTyp\b/g, 'Schrijf').replace(/\btyp\b/g, 'schrijf').replace(/tussen haakjes/g, 'in het blauwe vakje');

  const engels = (html, klasse = '') => `<span lang="en"${klasse && ` class="${klasse}"`}>${html}</span>`;
  const nederlands = (tekst) => `<span class="nl">${kleur(tekst)}</span>`;
  const plaatje = (naam) => `<img class="pl" src="werkbladen/plaatjes/${naam}.svg" alt="">`;

  const DRAAI = { rechts: 0, schuin: 45, omlaag: 90, links: 180, omhoog: 270 };
  const pijl = (kant, klasse = '') => `<svg class="pl ${klasse}" viewBox="0 0 24 24" role="img" aria-label="${kant}"><path transform="rotate(${DRAAI[kant]} 12 12)" d="M4 12h15M12.5 5.5 19 12l-6.5 6.5" fill="none" stroke="#2560c4" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;


  // ==================== NAMEN RUILEN ====================

  // Een jongensnaam wordt altijd een andere jongensnaam, want in de zin kan "he" of "his" staan.
  const JONGENS = 'Tom Omar Sam Amir Daan Jack Leo Adam Tim'.split(' ');
  const MEISJES = 'Lisa Emma Noor Zoe Nina Mia Ruby Sara Eva'.split(' ');
  // Deze namen staan nergens in de lessen. Zo krijg je nooit twee keer dezelfde naam in één zin.
  const MEER_JONGENS = 'Noah Bilal Luuk Kevin Levi Daniel Karim Hugo David Rayan'.split(' ');
  const MEER_MEISJES = 'Yasmin Julia Sofia Lotte Maya Hannah Laura Amina Sanne Elif Fleur Esra'.split(' ');
  const NAAM = new RegExp(`\\b(${[...JONGENS, ...MEISJES].join('|')})\\b`, 'g');
  const NAAM_MET_S = new RegExp(`\\b(${[...JONGENS, ...MEISJES].join('|')})('s|s)?\\b`, 'g');

  // Bedenkt voor één werkblad wie wie wordt.
  function maakRuil(toeval) {
    const nieuweJongens = toeval.schud([...JONGENS, ...MEER_JONGENS]);
    const nieuweMeisjes = toeval.schud([...MEISJES.filter((naam) => naam !== 'Zoe'), ...MEER_MEISJES]);   // "van Zoe" is lastig te schrijven
    return new Map([...JONGENS.map((naam, i) => [naam, nieuweJongens[i]]), ...MEISJES.map((naam, i) => [naam, nieuweMeisjes[i]])]);
  }

  // Ruilt de namen in één vraag, in het Engels en in het Nederlands.
  function ruilNamen(vraag, ruil) {
    const inHetEngels = (tekst) => tekst.replace(NAAM, (naam) => ruil.get(naam));

    // In het Nederlands is het: Omars fiets, maar Lisa's fiets.
    const alleEngels = [vraag.ervoor, vraag.zin, vraag.antwoord, ...(vraag.opties ?? [])].join(' ');
    const inHetNederlands = (tekst) => tekst.replace(NAAM_MET_S, (heel, naam, einde) => {
      const nieuw = ruil.get(naam);
      if (!einde) return nieuw;
      if (einde === 's' && !alleEngels.includes(`${naam}'s`)) return heel;   // "Noors" kan ook een taal zijn
      return nieuw + (/[aiouy]$/.test(nieuw) ? "'s" : 's');
    });

    const nieuw = { ...vraag, vertaling: inHetNederlands(vraag.vertaling) };
    for (const veld of ['zin', 'antwoord', 'ervoor', 'woord', 'foutWoord', 'over', 'waarom']) if (vraag[veld]) nieuw[veld] = inHetEngels(vraag[veld]);
    for (const veld of ['opties', 'woorden', 'ookGoed']) if (vraag[veld]) nieuw[veld] = vraag[veld].map(inHetEngels);
    return nieuw;
  }


  // ==================== DE VRAGEN VAN EEN LES ====================

  // Haalt alle losse vragen uit het lesbestand. Verhalen doen niet mee, want die kun je niet door elkaar halen.
  function leesVragen(data, ruil) {
    const slides = data.oefeningen.flatMap((oefening) => oefening.slides
      .filter((slide) => !slide.vragen.some((vraag) => vraag.tekst))
      .map((slide) => ({
        soort: slide.soort,
        opdracht: voorPapier(slide.opdracht),
        vragen: slide.vragen.map((vraag) => ruilNamen({
          ...vraag,
          opties: /kiezen$/.test(slide.soort) ? [...new Set(vraag.opties ?? [vraag.antwoord, ...Object.keys(vraag.fout)])] : undefined,
          ookGoed: vraag.ookGoed && (Array.isArray(vraag.ookGoed) ? vraag.ookGoed : Object.keys(vraag.ookGoed)),
          waarom: typeof vraag.waarom === 'number' ? data.teksten[vraag.waarom] : vraag.waarom,
          scherm: { opdracht: slide.opdracht, woordUitleg: oefening.woordUitleg },   // voor als de docent dit werkblad digitaal klaarzet
          // Moet je het Nederlands eerst lezen om te kunnen kiezen? Dan staat het erbij, net als op de website.
          eerstNl: vraag.vertalingVooraf ?? slide.vertalingVooraf ?? oefening.vertalingVooraf ?? false,
        }, ruil)),
      })));

    const van = (soort) => slides.filter((slide) => slide.soort === soort);
    const alle = (lijst) => lijst.flatMap((slide) => slide.vragen);

    // Vragen met dezelfde opdracht horen bij elkaar. De grootste groep staat vooraan.
    function groepen(lijst) {
      const perOpdracht = new Map();
      for (const { opdracht, vragen } of lijst) perOpdracht.set(opdracht, [...(perOpdracht.get(opdracht) ?? []), ...vragen]);
      return [...perOpdracht].map(([opdracht, vragen]) => ({ opdracht, vragen })).sort((a, b) => b.vragen.length - a.vragen.length);
    }

    const bouwen = van('ordenen').filter((slide) => slide.vragen.every((vraag) => !vraag.van && !vraag.opdracht));
    const gewoon = groepen(bouwen.filter((slide) => slide.vragen.every((vraag) => !vraag.over && !vraag.ervoor)));
    const kiezen = alle(van('kiezen')), zinKiezen = alle(van('zin-kiezen'));

    // Heeft een les weinig zinnen met een fout? Dan maken we er zelf meer: we zetten een fout antwoord in een goede zin.
    let fouten = alle(van('fout-zoeken'));
    if (fouten.length < 40) {
      fouten = [...fouten, ...[...kiezen, ...zinKiezen].map((vraag) => ({ ...vraag, foutWoord: vraag.opties.find((optie) => optie !== vraag.antwoord) }))];
    }

    return {
      kiesOpdracht: kleur(van('kiezen')[0].opdracht),
      kiezen, zinKiezen, fouten,
      typen: groepen(van('typen').filter((slide) => !slide.vragen.some((vraag) => vraag.foutWoord)))[0],
      bouwen: gewoon[0]?.vragen.length >= 40 ? gewoon[0] : groepen(bouwen)[0],
      bouwenMetExtra: groepen(bouwen.filter((slide) => slide.vragen.every((vraag) => vraag.over && !vraag.ervoor)))[0],
      zinnen: alle(van('ordenen')).filter((vraag) => !vraag.antwoord.includes('\n') && !vraag.vertaling.includes('\n')),
    };
  }


  // ==================== BOUWSTENEN VOOR EEN WERKBLAD ====================

  // De lege plek in een zin. Hij blijft bij de punt of de komma die erachter staat.
  const metGat = (zin, gat) => kleur(zin).replace(/([^\s>]*)___([^\s<]*)/, (_, voor, na) => `<span class="nb">${voor}${gat}${na}</span>`);
  const open = (vraag, mm) => engels(metGat(vraag.zin, `<i class="gat" style="width:${mm}mm"></i>`), 'zin');
  const hulpzin = (vraag) => (vraag.eerstNl ? nederlands(vraag.vertaling) : '');
  const blauwVakje = (tekst) => (tekst ? engels(kleur(tekst), 'chip') : '');

  // Hoe breed moet de lijn zijn? Dat hangt af van het langste antwoord. Zo verraadt de lijn niets.
  const lijnbreedte = (vragen, minstens, hoogstens) => Math.round(Math.min(hoogstens, Math.max(minstens, ...vragen.map((v) => v.antwoord.length * 2.7 + 6))));

  const kop = (tekst, letter) => `<h2 class="kop">${letter ? `<b class="num">${letter}</b>` : ''}<span>${tekst}</span></h2>`;
  const nummering = (vanaf) => (vanaf ? ` style="counter-reset:n ${vanaf} a ${vanaf}"` : '');

  // Een lijst met vragen, en dezelfde lijst met de antwoorden
  const kiesLijst = (rijen, klasse = '') => `<ol class="mc ${klasse}">${rijen.map(({ vraag, knoppen }) => `<li><div>${open(vraag, klasse ? 13 : 16)}${hulpzin(vraag)}</div><span class="opt">${knoppen}</span></li>`).join('')}</ol>`;
  const vulLijst = (vragen, vanaf = 0) => `<ol class="vul groei"${nummering(vanaf)}>${vragen.map((v) => `<li>${open(v, lijnbreedte(vragen, 20, 62))}${blauwVakje(v.woord)}${nederlands(v.vertaling)}</li>`).join('')}</ol>`;
  const bouwLijst = (vragen, vanaf = 0) => `<ol class="bouw"${nummering(vanaf)}>${vragen.map((v) => `<li><p class="nlzin">${kleur(v.vertaling)} ${blauwVakje(v.woord)}</p>${v.ervoor ? `<p>${engels(kleur(v.ervoor))}</p>` : ''}<p class="tegels">${v.woorden.map((w) => engels(veilig(w), 'tegel')).join('')}</p><div class="lijn"></div></li>`).join('')}</ol>`;
  const foutLijst = (vragen, vanaf = 0) => `<ol class="fouten groei"${nummering(vanaf)}>${vragen.map((v) => `<li><div>${engels(kleur(v.zin.replace('___', () => inGat(v, v.foutWoord))), 'zin')}${nederlands(v.vertaling)}</div><p class="wordt">${pijl('rechts')}<i class="gat" style="width:${lijnbreedte(vragen, 34, 60)}mm"></i></p></li>`).join('')}</ol>`;

  const goed = (tekst) => `<b class="goed">${veilig(tekst)}</b>`;
  const dicht = (vraag) => engels(kleur(vraag.zin).replace('___', () => goed(inGat(vraag, vraag.antwoord))));
  const ookGoed = (vraag) => (vraag.ookGoed ? `<span class="ook">Ook goed: ${engels(vraag.ookGoed.map((a) => veilig(vraag.zin ? inGat(vraag, a) : a)).join(' / '))}</span>` : '');
  const uitleg = (vraag) => (vraag.waarom ? nederlands(vraag.waarom) : '');

  const antwoorden = (rijen, vanaf = 0, klasse = '') => `<ol class="ant ${klasse}"${nummering(vanaf)}>${rijen.map((rij) => (rij.startsWith('<li') ? rij : `<li>${rij}</li>`)).join('')}</ol>`;
  const gatAntwoord = (vraag) => dicht(vraag) + ookGoed(vraag) + uitleg(vraag);
  const bouwAntwoord = (vraag) => engels(goed(vraag.antwoord)) + ookGoed(vraag) + (vraag.over ? `<span class="ook">Dit woord blijft over: ${engels(veilig(vraag.over))}</span>` : '') + nederlands(vraag.vertaling);
  const foutAntwoord = (vraag) => engels(kleur(vraag.zin).replace('___', () => `<s>${veilig(inGat(vraag, vraag.foutWoord))}</s> ${goed(inGat(vraag, vraag.antwoord))}`)) + uitleg(vraag);

  // Een rooster van vakjes, voor de puzzels
  const tabel = (klasse, rijen, erin = '') => `<table class="${klasse}">${erin}${rijen.map((rij) => `<tr>${rij.join('')}</tr>`).join('')}</table>`;


  // ==================== VRAGEN KIEZEN ====================

  // Dit is het gereedschap waarmee elke soort werkblad zijn vragen kiest.
  function maakKiezer(vragen, toeval, vasteToeval, nummer, ruimte) {
    const gebruikt = new Set();   // elke zin komt maar één keer op een werkblad
    const sleutel = (vraag) => (vraag.zin ? heleZin(vraag) : `${vraag.ervoor ?? ''} ${vraag.antwoord}`).toLowerCase().replace(/[*~^]/g, '').replace(/\s+/g, ' ').trim();
    const vrij = (vraag) => !gebruikt.has(sleutel(vraag));
    const lengte = (vraag) => (vraag.zin ?? vraag.antwoord).length + Math.max(0, ...(vraag.opties ?? []).map((o) => o.length)) + (vraag.eerstNl ? vraag.vertaling.length : 0);

    // Alle vragen worden één keer geschud. Elk volgend werkblad begint verderop in die rij.
    // Zijn alle vragen geweest? Dan schudden we opnieuw. Zo krijg je nooit twee keer dezelfde tien vragen bij elkaar.
    function volgende(lijst, aantal) {
      const stap = Math.ceil(aantal * 1.7);   // iets verder dan nodig, want zinnen die op elkaar lijken slaan we over
      const plek = (nummer - 1) * stap, ronde = Math.floor(plek / lijst.length);
      return [...vasteToeval(ronde).schud(lijst).slice(plek % lijst.length), ...vasteToeval(ronde + 1).schud(lijst)];
    }

    // Is er weinig plek? Dan doen alleen de kortste zinnen mee.
    const kortste = (lijst, deel) => [...lijst].sort((a, b) => lengte(a) - lengte(b)).slice(0, Math.max(24, Math.ceil(lijst.length * deel)));
    const passend = (lijst) => (ruimte ? kortste(lijst, [1, 0.6, 0.4, 0.3][ruimte]) : lijst);

    // Hoeveel lijken twee zinnen op elkaar? 0 is: geen enkel woord gelijk. 1 is: alle woorden gelijk.
    const woordenVan = (zin) => new Set(zin.toLowerCase().match(/[a-z']+/g));
    function gelijkenis(zinA, zinB) {
      const a = woordenVan(zinA), b = woordenVan(zinB);
      return [...a].filter((woord) => b.has(woord)).length / Math.min(a.size, b.size);
    }

    // Pakt de eerste vragen uit de lijst die nog niet op het blad staan.
    // Zinnen die veel op elkaar lijken, slaan we over. Zijn er dan te weinig vragen? Dan mogen ze toch.
    const opBlad = [];
    function pak(lijst, aantal) {
      const gekozen = [];
      for (const grens of [0.7, 0.99, 1]) {
        for (const vraag of lijst) {
          if (gekozen.length === aantal) break;
          const zin = vraag.zin ?? vraag.antwoord;
          if (!vrij(vraag) || opBlad.some((andere) => gelijkenis(andere, zin) > grens)) continue;
          gekozen.push(vraag);
          opBlad.push(zin);
          gebruikt.add(sleutel(vraag));
        }
      }
      if (gekozen.length < aantal) throw new Error(`Te weinig vragen: ${gekozen.length} van ${aantal}`);
      return gekozen;
    }

    // De knoppen bij een vraag. Zijn de keuzes bij elke vraag gelijk, zoals am, is en are? Dan staan ze ook altijd in dezelfde volgorde.
    function opties(vraag, hoogstens = 9) {
      if (vraag.opties.length <= hoogstens) return toeval.schud(vraag.opties);
      const fout = toeval.schud(vraag.opties.filter((optie) => optie !== vraag.antwoord));
      return toeval.schud([vraag.antwoord, ...fout.slice(0, hoogstens - 1)]);
    }
    function kiesRijen(lijst) {
      const zelfde = new Set(lijst.map((vraag) => [...vraag.opties].sort().join('|'))).size === 1;
      return lijst.map((vraag) => ({ vraag, knoppen: (zelfde ? lijst[0].opties : opties(vraag)).map((o) => engels(veilig(inGat(vraag, o)), 'pil')).join('') }));
    }

    // Kiest Engelse zinnen met een vertaling. Ze mogen niet te lang zijn en niet te veel op elkaar lijken.
    // Lukt dat niet, dan worden de regels stap voor stap iets soepeler.
    function paren(aantal, langst) {
      const los = vragen.zinnen.filter((vraag) => !vraag.ervoor);
      const bron = volgende(los.length > 80 ? los : vragen.zinnen.map((v) => (v.ervoor ? { ...v, antwoord: `${v.ervoor} ${v.antwoord}`, ervoor: undefined } : v)), aantal);
      if (ruimte) bron.sort((a, b) => Math.max(a.antwoord.length, a.vertaling.length) - Math.max(b.antwoord.length, b.vertaling.length));
      const lijst = ruimte ? toeval.schud(bron.slice(0, Math.max(aantal * 4, 60))) : bron;
      for (const [extra, grens] of [[0, 0.45], [0, 0.6], [6, 0.6], [12, 0.6], [18, 0.65], [25, 0.7], [40, 0.8], [999, 0.9]]) {
        const gekozen = [];
        for (const v of lijst) {
          if (gekozen.length === aantal) break;
          if (!vrij(v) || v.antwoord.length > langst + extra || v.vertaling.length > langst + extra + 8) continue;
          if (gekozen.some((g) => g.vertaling === v.vertaling || g.antwoord === v.antwoord || gelijkenis(g.antwoord, v.antwoord) > grens)) continue;
          gekozen.push(v);
        }
        if (gekozen.length === aantal) return pak(gekozen, aantal);
      }
      throw new Error('Te weinig zinnen met een vertaling');
    }

    // Korte vragen voor de spellen, waar een vakje klein is. Ook hier begint elk volgend werkblad verderop in de rij.
    function korteVragen(lijst, langst, aantal) {
      const maat = (v) => v.zin.length + (v.zin.includes('\n') ? 8 : 0) + (v.woord?.length ?? 0) * 0.5 + (v.eerstNl ? v.vertaling.length : 0) + (v.opties ? Math.max(0, v.antwoord.length - 8) : 0);
      const kort = lijst.filter((v) => maat(v) <= langst);
      const genoeg = kort.length >= aantal * 4 && !ruimte;
      return volgende(genoeg ? kort : [...lijst].sort((a, b) => maat(a) - maat(b)).slice(0, Math.max(aantal * 4, 40)), aantal);
    }

    return { gebruikt, vrij, sleutel, volgende, passend, pak, opties, kiesRijen, paren, korteVragen };
  }


  // ==================== WOORDEN VOOR DE PUZZELS ====================

  // Gewone kleine woorden zijn niet leuk om te zoeken.
  const TE_GEWOON = new Set(`the and that this with from have they their them your there here what when where which while will would could
    should must might shall does doing been being were than then very much many some any into onto over under about after before
    because also just only really most more less every each other another not nor but for are was his her him its our who how why
    yes too can may had has did you she off out new old one two all now own per via let lets than such both either neither until
    unless though although whether`.split(/\s+/));

  // Kiest woorden met een zin erbij. Een deel is de grammatica van de les, de rest komt uit gewone zinnen.
  function kiesWoorden(aantal, vragen, kiezer, toeval) {
    const grammatica = new Map(), inhoud = new Map();
    const kort = (zin, langst) => zin.length <= langst && !zin.includes('\n');

    for (const vraag of toeval.schud([...vragen.typen.vragen, ...vragen.kiezen])) {
      const woord = vraag.antwoord.toLowerCase();
      if (/^[a-z]{3,11}$/.test(woord) && !grammatica.has(woord) && kort(vraag.zin, 58)) grammatica.set(woord, { woord, vraag, zin: vraag.zin, hulp: vraag.woord });
    }

    // Haal uit een hele zin één woord weg. Dat wordt de open plek.
    function haalWoordenUit(zin, vraag) {
      const woorden = zin.match(/[A-Za-z']+/g);
      for (const woord of toeval.schud(woorden.slice(1))) {
        const vaker = woorden.filter((w) => w.toLowerCase() === woord).length > 1;
        if (!/^[a-z]{4,10}$/.test(woord) || TE_GEWOON.has(woord) || grammatica.has(woord) || inhoud.has(woord) || vaker) continue;
        inhoud.set(woord, { woord, vraag, zin: zin.replace(new RegExp(`\\b${woord}\\b`), '___') });
      }
    }
    for (const langst of [54, 72, 95]) {   // eerst de korte zinnen
      if (inhoud.size >= 60) break;
      for (const vraag of toeval.schud(vragen.zinnen)) if (!vraag.ervoor && kort(vraag.antwoord, langst)) haalWoordenUit(vraag.antwoord, vraag);
    }
    if (inhoud.size < 60) for (const vraag of toeval.schud([...vragen.zinKiezen, ...vragen.typen.vragen])) if (kort(vraag.zin, 80)) haalWoordenUit(heleZin(vraag), vraag);

    // Woorden die in elkaar zitten, zoals play en plays, mogen niet samen in een puzzel.
    const gekozen = [];
    const past = (nieuw) => kiezer.vrij(nieuw.vraag) && !gekozen.some((g) => g.woord.includes(nieuw.woord) || nieuw.woord.includes(g.woord) || g.vraag.vertaling === nieuw.vraag.vertaling || g.zin === nieuw.zin);
    const vulAan = (lijst, tot) => { for (const nieuw of lijst) if (gekozen.length < tot && past(nieuw)) gekozen.push(nieuw); };
    const deGrammatica = [...grammatica.values()], deInhoud = toeval.schud([...inhoud.values()]);
    vulAan(deGrammatica, Math.min(Math.ceil(aantal * 0.7), Math.max(1, Math.floor(deGrammatica.length / 2))));
    vulAan(deInhoud, aantal);
    vulAan(deGrammatica, aantal);
    if (gekozen.length < aantal) throw new Error('Te weinig woorden voor een puzzel');
    return gekozen;
  }

  const aanwijzing = (w, gat) => `${engels(metGat(w.zin, gat), 'zin')} ${blauwVakje(w.hulp)}${nederlands(w.vraag.vertaling)}`;


  // ==================== DE SOORTEN WERKBLADEN ====================
  // Elke functie krijgt hetzelfde pakketje mee:
  //   vragen   alle vragen van de les
  //   k        het gereedschap om vragen te kiezen (zie maakKiezer)
  //   toeval   de dobbelsteen van dit werkblad
  //   r        de ruimte: 0 is gewoon, en 1, 2 en 3 zijn steeds minder vragen
  //   jong     true bij A1 en A2
  // En geeft terug: drie stappen, de bladzijden voor de leerling en het blad met antwoorden.

  const MAKERS = {

    mix({ vragen, k, r }) {
      const [a, b, c, d] = [[5, 3, 2, 2], [4, 3, 2, 2], [4, 3, 2, 1], [3, 2, 2, 1]][r];
      const kies = k.pak(k.volgende(k.passend(vragen.kiezen), a), a);
      const vul = k.pak(k.volgende(k.passend(vragen.typen.vragen), b), b);
      const bouw = k.pak(k.volgende(k.passend(vragen.bouwen.vragen), c), c);
      const fout = k.pak(k.volgende(k.passend(vragen.fouten), d), d);
      return {
        stappen: ['Lees bij elk deel eerst de opdracht.', 'Maak de oefening.', 'Klaar? Lees al je zinnen nog een keer.'],
        bladen: [kop(vragen.kiesOpdracht, 'A') + kiesLijst(k.kiesRijen(kies))
          + kop(kleur(vragen.typen.opdracht), 'B') + vulLijst(vul, a)
          + kop(kleur(vragen.bouwen.opdracht), 'C') + bouwLijst(bouw, a + b)
          + kop(`${d === 1 ? 'In deze zin' : 'In elke zin'} zit één fout. Streep hem door en schrijf wat er moet staan.`, 'D') + foutLijst(fout, a + b + c)],
        antwoorden: `<h2>A</h2>${antwoorden(kies.map(gatAntwoord))}<h2>B</h2>${antwoorden(vul.map(gatAntwoord), a)}<h2>C</h2>${antwoorden(bouw.map(bouwAntwoord), a + b)}<h2>D</h2>${antwoorden(fout.map(foutAntwoord), a + b + c)}`,
        vragen: { kiezen: kies, typen: vul, ordenen: bouw, 'fout-zoeken': fout },
      };
    },

    kies({ vragen, k, r }) {
      const aantal = [9, 8, 6, 5][r], extra = r > 1 ? 2 : 3;
      const a = k.pak(k.volgende(k.passend(vragen.kiezen), aantal), aantal);
      const kort = vragen.zinKiezen.filter((v) => v.zin.length < 62 && !v.zin.includes('\n'));
      const b = k.pak(k.volgende(kort.length >= 20 ? kort : k.passend(vragen.zinKiezen), extra), extra);
      const zinnen = (v) => k.opties(v, 3).map((o) => `<p class="kruis"><i></i>${engels(kleur(v.zin.replace('___', () => inGat(v, o))))}</p>`).join('');
      return {
        stappen: ['Lees de zin.', 'Zet een rondje om het goede antwoord.', 'Lees de hele zin nog een keer. Klinkt het goed?'],
        bladen: [`${kop(vragen.kiesOpdracht, 'A')}${kiesLijst(k.kiesRijen(a))}${kop('Welke zin is goed? Zet een kruisje.', 'B')}
          <div class="drie n${extra}">${b.map((v, i) => `<div class="kaart"><b class="klein">${aantal + i + 1}</b>${hulpzin(v)}${zinnen(v)}</div>`).join('')}</div>`],
        antwoorden: antwoorden([...a, ...b].map(gatAntwoord)),
        vragen: { kiezen: a, 'zin-kiezen': b },
      };
    },

    'vul-in'({ vragen, k, r }) {
      const aantal = [12, 10, 8, 6][r];
      const gekozen = k.pak(k.volgende(k.passend(vragen.typen.vragen), aantal), aantal);
      return {
        stappen: ['Lees de zin.', gekozen[0].woord ? 'Vul de open plek in. Het blauwe vakje en het Nederlands helpen je.' : 'Lees ook het Nederlands. Vul de open plek in.', 'Lees de hele zin nog een keer.'],
        bladen: [kop(kleur(vragen.typen.opdracht)) + vulLijst(gekozen)],
        antwoorden: antwoorden(gekozen.map(gatAntwoord)),
        vragen: { typen: gekozen },
      };
    },

    'zinnen-bouwen'({ vragen, k, r }) {
      const { bouwen, bouwenMetExtra: extra } = vragen;
      const nietTeLang = (lijst) => { const kort = lijst.filter((v) => v.woorden.length <= 11 && v.antwoord.length < 72); return k.passend(kort.length >= 30 ? kort : lijst); };
      const metB = extra && extra.opdracht !== bouwen.opdracht;
      const aantal = (metB ? [4, 3, 3, 2] : [7, 6, 5, 4])[r];
      const a = k.pak(k.volgende(nietTeLang(bouwen.vragen), aantal), aantal);
      const b = metB ? k.pak(k.volgende(nietTeLang(extra.vragen), 3), r > 1 ? 2 : 3) : [];
      return {
        stappen: ['Lees de Nederlandse zin.', 'Maak dezelfde zin met de Engelse woorden.', 'Schrijf de zin op. Denk aan de hoofdletter en de punt of het vraagteken.'],
        bladen: [kop(kleur(bouwen.opdracht), metB ? 'A' : '') + bouwLijst(a) + (metB ? kop(kleur(extra.opdracht), 'B') + bouwLijst(b, aantal) : '')],
        antwoorden: antwoorden([...a, ...b].map(bouwAntwoord)),
        vragen: { ordenen: [...a, ...b] },
      };
    },

    'zoek-de-fout'({ vragen, k, r }) {
      const aantal = 10 - r;
      const gekozen = k.pak(k.volgende(k.passend(vragen.fouten), aantal), aantal);
      return {
        stappen: ['In elke zin zit één fout. Het Nederlands helpt je.', 'Streep het foute stukje door.', 'Schrijf achter het pijltje wat er wél moet staan.'],
        bladen: [foutLijst(gekozen)],
        antwoorden: antwoorden(gekozen.map(foutAntwoord)),
        vragen: { 'fout-zoeken': gekozen },
      };
    },

    verbind({ k, toeval, r }) {
      const links = k.paren(r ? 8 : 9, 44);
      let rechts;
      do rechts = toeval.schud(links); while (rechts.some((v, i) => v === links[i]));   // nooit recht tegenover elkaar
      const letter = (i) => 'abcdefghi'[i];
      return {
        stappen: ['Lees de Engelse zinnen links.', 'Zoek rechts de Nederlandse zin die erbij hoort.', 'Trek een lijn van punt naar punt. Gebruik een liniaal.'],
        bladen: [`<div class="verbind groei">${links.map((v, i) => `<p class="li"><b>${i + 1}</b>${engels(veilig(v.antwoord))}<i></i></p><p class="re"><i></i><span>${veilig(rechts[i].vertaling)}</span><b>${letter(i)}</b></p>`).join('')}</div>`],
        antwoorden: tabel('paar', links.map((v, i) => [`<td><b>${i + 1} – ${letter(rechts.indexOf(v))}</b></td>`, `<td lang="en">${veilig(v.antwoord)}</td>`, `<td>${veilig(v.vertaling)}</td>`])),
      };
    },

    woordzoeker({ vragen, k, toeval, r, jong }) {
      const woorden = kiesWoorden(r > 1 ? 8 : 10, vragen, k, toeval);
      const maat = 13;
      const puzzel = Puzzels.woordzoeker(woorden.map((w) => w.woord), maat, !jong, toeval);
      const rooster = (metAntwoord) => tabel(`zoek${metAntwoord ? ' op' : ''}`, puzzel.rooster.map((rij, y) => rij.map((letter, x) => `<td${metAntwoord && puzzel.vakjes.has(`${x},${y}`) ? ' class="ja"' : ''}>${letter.toUpperCase()}</td>`)), `<colgroup>${'<col>'.repeat(maat)}</colgroup>`);
      const kanten = jong ? `van links naar rechts ${pijl('rechts', 'in')} en van boven naar beneden ${pijl('omlaag', 'in')}` : `naar rechts ${pijl('rechts', 'in')}, naar beneden ${pijl('omlaag', 'in')} en schuin ${pijl('schuin', 'in')}`;
      const eersteLetter = (w) => `<b class="eerste">${inGat(w, w.woord[0])}</b><i class="gat" style="width:20mm"></i>`;
      return {
        stappen: ['Lees de zin. Welk woord hoort op de open plek?', 'Schrijf het woord op.', `Zoek het woord in het rooster. De woorden staan ${kanten}.`],
        bladen: [`<div class="zoekvak">${rooster(false)}</div><ol class="wijs">${woorden.map((w) => `<li>${aanwijzing(w, eersteLetter(w))}</li>`).join('')}</ol>`],
        antwoorden: `<div class="naast">${rooster(true)}${antwoorden(woorden.map((w) => engels(goed(w.woord))))}</div>`,
        controle: { rooster: puzzel.rooster, woorden: woorden.map((w) => w.woord) },
      };
    },

    kruiswoordpuzzel({ vragen, k, toeval, r }) {
      const aantal = r > 1 ? 8 : 10;
      let woorden, puzzel;
      for (let poging = 0; poging < 12; poging++) {   // passen niet alle woorden? Dan proberen we andere woorden
        woorden = kiesWoorden(aantal, vragen, k, toeval);
        puzzel = Puzzels.kruiswoord(woorden.map((w) => w.woord), 15, 12, toeval);
        if (puzzel.woorden.length === aantal) break;
      }
      const bij = new Map(woorden.map((w) => [w.woord, w]));
      const vakje = (letter, x, y, metAntwoord) => (letter ? `<td class="vak">${puzzel.nummers.has(`${x},${y}`) ? `<sup>${puzzel.nummers.get(`${x},${y}`)}</sup>` : ''}${metAntwoord ? letter.toUpperCase() : ''}</td>` : '<td></td>');
      const rooster = (metAntwoord) => `<div style="--c:${metAntwoord ? 8 : Math.min(10, 180 / puzzel.breed, 96 / puzzel.hoog).toFixed(1)}mm">${tabel('kruisw', puzzel.rooster.map((rij, y) => rij.map((letter, x) => vakje(letter, x, y, metAntwoord))))}</div>`;
      const lijst = (liggend, inhoud) => puzzel.woorden.filter((w) => w.liggend === liggend).map((w) => `<li value="${w.nummer}">${inhoud(bij.get(w.woord))}</li>`);
      const vraag = (w) => aanwijzing(w, '<i class="gat" style="width:15mm"></i>'), antwoord = (w) => engels(goed(w.woord));
      return {
        stappen: ['Lees de zin met het nummer. Welk woord past op de open plek?', 'Schrijf het woord in de puzzel. Eén letter per vakje.', 'Tel de vakjes. Dan weet je hoe lang het woord is.'],
        bladen: [`<div class="zoekvak">${rooster(false)}</div><div class="kolommen"><h2 class="kop">${pijl('rechts')}Horizontaal</h2><ol class="wijs een">${lijst(true, vraag).join('')}</ol><h2 class="kop">${pijl('omlaag')}Verticaal</h2><ol class="wijs een">${lijst(false, vraag).join('')}</ol></div>`],
        antwoorden: `${rooster(true)}<div class="twee"><div><h2>Horizontaal</h2>${antwoorden(lijst(true, antwoord))}</div><div><h2>Verticaal</h2>${antwoorden(lijst(false, antwoord))}</div></div>`,
        controle: { puzzel, woorden: woorden.map((w) => w.woord) },
      };
    },

    'geheime-code'({ vragen, k, toeval, nummer, vasteToeval, r }) {
      const gekozen = k.pak(k.volgende(k.passend([...vragen.kiezen, ...vragen.zinKiezen]), 10), 10);
      const boodschap = vasteToeval(0).schud(Puzzels.BOODSCHAPPEN)[nummer % Puzzels.BOODSCHAPPEN.length];   // elke keer een andere
      const letters = boodschap.replace(/ /g, '');
      const volgorde = toeval.schud([...letters].map((_, i) => i));   // volgorde[2] = 7 betekent: letter 3 hoort bij vraag 8

      const rijen = gekozen.map((vraag, i) => {
        const goedeLetter = letters[volgorde.indexOf(i)];
        const andere = toeval.schud([...'ABCDEFGHIKLMNOPRSTUVW'].filter((l) => l !== goedeLetter));
        const knoppen = k.opties(vraag, r > 1 ? 2 : 9).map((optie) => {
          const letter = optie === vraag.antwoord ? goedeLetter : andere.pop();
          return `<span class="pil let"><b>${letter}</b>${engels(veilig(inGat(vraag, optie)))}</span>`;
        }).join('');
        return { vraag, goedeLetter, knoppen };
      });

      function vakjes(metAntwoord) {
        let plek = 0;
        const vakje = (letter) => `<i><b>${metAntwoord ? letter : ''}</b><small>${volgorde[plek++] + 1}</small></i>`;
        return `<div class="code">${boodschap.split(' ').map((woord) => `<span>${[...woord].map(vakje).join('')}</span>`).join('')}</div>`;
      }
      return {
        stappen: ['Kies bij elke zin het goede antwoord.', 'Bij het antwoord staat een letter. Schrijf die letter onderaan bij het goede nummer.', 'Lees de geheime boodschap. Staat er iets geks? Kijk je antwoorden dan na.'],
        bladen: [`${kop(vragen.kiesOpdracht)}${kiesLijst(rijen)}<div class="kaart kluis">${plaatje('locked-with-key')}<div><h2>De geheime boodschap</h2>${vakjes(false)}</div></div>`],
        antwoorden: vakjes(true) + antwoorden(rijen.map(({ vraag, goedeLetter }) => `${dicht(vraag)} <b class="mini">${goedeLetter}</b>`)),
        controle: { boodschap: letters, gelezen: volgorde.map((v) => rijen[v].goedeLetter).join('') },
      };
    },

    'verborgen-tekening'({ vragen, k, toeval, nummer, vasteToeval, r }) {
      const gekozen = k.pak(k.volgende(k.passend([...vragen.kiezen, ...vragen.zinKiezen]), 10), 10);
      const rijen = gekozen.map((vraag) => {
        const opties = k.opties(vraag, 4), letters = 'abcd'.slice(0, opties.length);
        const goedeLetter = letters[opties.indexOf(vraag.antwoord)];
        return {
          vraag, goedeLetter, aantal: opties.length, fouteLetters: letters.replace(goedeLetter, ''),
          knoppen: opties.map((optie, i) => `<span class="pil let"><b>${letters[i]}</b>${engels(veilig(inGat(vraag, optie)))}</span>`).join(''),
        };
      });

      const plaat = vasteToeval(0).schud(Puzzels.TEKENINGEN)[nummer % Puzzels.TEKENINGEN.length];   // elke keer een andere tekening
      const tekening = Puzzels.tekening(plaat, toeval.gooi() < 0.5);
      const teller = tekening.flat().filter(Boolean).length;
      const verdeel = (aantal) => toeval.schud(Array.from({ length: aantal }, (_, i) => i % 10));   // elke vraag krijgt ongeveer evenveel vakjes
      const wel = verdeel(teller), niet = verdeel(144 - teller);
      const vakjes = tekening.map((rij) => rij.map((kleuren) => {
        const i = kleuren ? wel.pop() : niet.pop();
        return { kleuren, vraag: i, letter: kleuren ? rijen[i].goedeLetter : toeval.kies(rijen[i].fouteLetters) };
      }));
      const rooster = (klasse) => tabel(`pixel ${klasse}`, vakjes.map((rij) => rij.map((v) => `<td${klasse === 'op' && v.kleuren ? ' class="ja"' : ''}>${v.vraag + 1}${v.letter}</td>`)));

      const meeste = Math.max(...rijen.map((rij) => rij.aantal));
      const vraagblok = kop(vragen.kiesOpdracht) + kiesLijst(rijen, r ? '' : 'twee-k');
      const tekenblok = `<div class="pixelvak">${rooster(r ? 'groot' : '')}<div class="kaart"><h2>${plaatje('eyes')}Wat zie je?</h2><p>${engels('It is …')}</p><div class="lijn"></div><p class="nl">Klopt de tekening niet? Kijk dan nog eens naar je antwoorden.</p></div></div>`;
      return {
        stappen: [`Kies bij elke zin het goede antwoord: ${['', '', 'a of b', 'a, b of c', 'a, b, c of d'][meeste]}.`, 'Is 1b goed? Kleur dan alle vakjes met 1b. Doe dit bij elke zin.', 'Wat zie je? Schrijf het op in het Engels.'],
        bladen: r ? [vraagblok, tekenblok] : [vraagblok + tekenblok],
        antwoorden: `<div class="naast">${rooster('op')}<div><p>De tekening is: ${engels(goed(plaat.en))} (${plaat.nl}).</p>${antwoorden(rijen.map(({ vraag, goedeLetter }) => engels(`<b class="goed">${goedeLetter}</b> – ${veilig(inGat(vraag, vraag.antwoord))}`)))}</div></div>`,
        controle: { vakjes, rijen: rijen.map(({ goedeLetter, aantal }) => ({ goedeLetter, aantal })) },
      };
    },

    doolhof({ vragen, k, toeval, r }) {
      const [breed, hoog] = [[4, 6], [3, 7], [3, 6], [3, 5]][r];
      const eind = breed * hoog - 1;
      const { weg, kamers } = Puzzels.doolhof(breed, hoog, toeval);
      const gekozen = k.pak(k.korteVragen([...vragen.kiezen, ...vragen.zinKiezen], 40, eind), eind);

      const inhoud = kamers.map((kamer, i) => {
        const vraag = gekozen[i];
        const fout = toeval.kies(vraag.opties.filter((optie) => optie !== vraag.antwoord));
        const keuze = (optie, kant) => `<span class="keus">${engels(veilig(inGat(vraag, optie)))}${pijl(kant)}</span>`;
        const keuzes = [keuze(vraag.antwoord, kamer.goed), keuze(fout, kamer.fout)];
        return { vraag, goed: keuzes[0], keuzes: toeval.schud(keuzes) };
      });
      const start = '<em lang="en">Start</em>';
      const finish = `<td class="einde">${plaatje('trophy')}<b lang="en">Finish!</b></td>`;
      const leeg = (i) => `<td class="${i ? '' : 'start'}">${i ? '' : start}${open(inhoud[i].vraag, 10)}${hulpzin(inhoud[i].vraag)}${inhoud[i].keuzes.join('')}</td>`;
      const gevuld = (i) => `<td class="${weg.includes(i) ? 'ja' : ''}">${i ? '' : start}${inhoud[i].goed}</td>`;
      const veld = (klasse, kamer) => tabel(klasse, Array.from({ length: hoog }, (_, y) => Array.from({ length: breed }, (_, x) => (y * breed + x === eind ? finish : kamer(y * breed + x)))));
      return {
        stappen: ['Begin bij Start. Kies het goede antwoord en volg de pijl naar de volgende kamer.', 'Kleur elke kamer waar je bent geweest.', `Kom je twee keer in dezelfde kamer? Dan ging er iets mis. De goede weg heeft ${weg.length} kamers (met Start en Finish).`],
        bladen: [kop(vragen.kiesOpdracht) + veld('doolhof', leeg)],
        antwoorden: `${veld('doolhof op', gevuld)}<p>De goede weg is blauw en heeft ${weg.length} kamers.</p>`,
        controle: { breed, weg, kamers },
      };
    },

    domino({ vragen, k, toeval }) {
      // Het liefst met een open plek. Dat kan alleen als elk antwoord bij één zin past: overal een ander hulpwoord en een ander antwoord.
      const gekozen = [];
      for (const v of k.volgende(vragen.typen.vragen, 24)) {
        const bezet = gekozen.some((g) => g.antwoord.toLowerCase() === v.antwoord.toLowerCase() || g.woord.toLowerCase() === v.woord?.toLowerCase());
        if (gekozen.length < 16 && v.woord && !bezet && v.antwoord.length <= 22 && v.zin.length <= 44 && !v.zin.includes('\n')) gekozen.push(v);
      }
      const metGaten = gekozen.length === 16;
      const zinnen = metGaten ? k.pak(gekozen, 16) : k.paren(16, 38);

      // Kaartje 1 heeft rechts vraag 1, en links het antwoord van vraag 16. Zo wordt het een kring.
      const kaartjes = zinnen.map((vraag, i) => ({ i, links: zinnen[(i + 15) % 16], rechts: vraag }));
      const volgtOp = (a, b) => b.i === (a.i + 1) % 16 || a.i === (b.i + 1) % 16;
      let opPapier;
      do opPapier = toeval.schud(kaartjes); while (opPapier.some((kaartje, i) => i % 2 === 0 && volgtOp(kaartje, opPapier[i + 1])));   // nooit al goed naast elkaar
      const letter = (kaartje) => 'ABCDEFGHIJKLMNOP'[opPapier.indexOf(kaartje)];

      const vraagkant = (v) => (metGaten ? `${open(v, 12)}${blauwVakje(v.woord)}` : `<span>${veilig(v.vertaling)}</span>`);
      return {
        stappen: ['Knip de 16 kaartjes uit langs de grijze lijnen. Schud ze goed.', metGaten ? 'Rechts staat een zin met een open plek. Zoek het kaartje met links het goede antwoord.' : 'Rechts staat een Nederlandse zin. Zoek het kaartje met links dezelfde zin in het Engels.', 'Leg ze aan elkaar. Heb je alles goed? Dan maken de kaartjes samen een kring.'],
        bladen: [`<div class="domino">${opPapier.map((kaartje) => `<div class="steen"><small>${letter(kaartje)}</small><p>${engels(veilig(kaartje.links.antwoord), 'dom')}</p><p>${vraagkant(kaartje.rechts)}</p></div>`).join('')}</div>`],
        antwoorden: `<p>De goede volgorde van de kaartjes (na het laatste kaartje kom je weer bij het eerste):</p><p class="keten">${kaartjes.map((kaartje) => `<b>${letter(kaartje)}</b>`).join('<i>›</i>')}</p>${antwoorden(zinnen.map((v) => (metGaten ? dicht(v) + ookGoed(v) : engels(goed(v.antwoord)) + nederlands(v.vertaling))))}`,
        controle: { antwoorden: zinnen.map((v) => v.antwoord), kring: kaartjes.map(letter) },
      };
    },

    bordspel({ vragen, k, toeval, r }) {
      const [breed, hoog] = [[5, 6], [4, 6], [4, 5], [3, 5]][r];
      const finish = breed * hoog - 1;
      const extra = new Map([
        [5, ['party-popper', 'Gooi nog een keer!']],
        [[12, 9, 8, 7][r], ['zzz', 'Sla één beurt over.']],
        [[18, 15, 12, 9][r], ['rocket', 'Ga 2 vakjes vooruit.']],
        [[25, 20, 16, 12][r], ['banana', 'Oeps! Ga 3 vakjes terug.']],
      ]);
      const aantal = finish - 1 - extra.size;
      const metWoord = vragen.typen.vragen.filter((v) => v.woord);
      const aantalWit = metWoord.length > 40 ? [12, 9, 7, 4][r] : 0, aantalBlauw = aantal - aantalWit;
      const wit = aantalWit ? k.pak(k.korteVragen(metWoord, 34, aantalWit), aantalWit) : [];
      const blauw = k.pak(k.korteVragen([...vragen.kiezen, ...vragen.zinKiezen], 34, aantalBlauw), aantalBlauw);
      const stapel = toeval.schud([...wit, ...blauw]);

      const antwoordrijen = [];
      function vakje(nr) {
        if (nr === 0) return `<div class="vak start">${plaatje('chequered-flag')}<b lang="en">Start</b></div>`;
        if (nr === finish) return `<div class="vak start">${plaatje('trophy')}<b lang="en">Finish</b></div>`;
        if (extra.has(nr)) return `<div class="vak extra"><small>${nr}</small>${plaatje(extra.get(nr)[0])}<span>${extra.get(nr)[1]}</span></div>`;
        const vraag = stapel.pop();
        antwoordrijen.push(`<li value="${nr}">${dicht(vraag)}${ookGoed(vraag)}</li>`);
        const keuzes = vraag.opties && k.opties(vraag, vraag.opties.join('').length > 22 ? 2 : 3).map((o) => engels(veilig(inGat(vraag, o)))).join(' <i>/</i> ');
        return `<div class="vak${keuzes ? ' keuze' : ''}"><small>${nr}</small>${open(vraag, 9)}${hulpzin(vraag)}${keuzes ? `<span class="of">${keuzes}</span>` : blauwVakje(vraag.woord)}</div>`;
      }
      // De weg slingert: de ene rij van links naar rechts, de volgende rij terug.
      const rijen = Array.from({ length: hoog }, (_, y) => Array.from({ length: breed }, (_, x) => vakje(y * breed + x))).map((rij, y) => (y % 2 ? rij.reverse() : rij).join(''));
      const zegHet = kleur(vragen.typen.opdracht.replace(/\bSchrijf\b/g, 'Zeg').replace(/\bschrijf\b/g, 'zeg').replace(/in het blauwe vakje/g, 'dat erbij staat'));
      return {
        stappen: ['Speel met 2 tot 4 leerlingen. Je hebt een dobbelsteen nodig, en voor iedereen een muntje of een gum.', 'Gooi en loop. Lees de zin hardop en zeg wat er op de open plek hoort.', 'Goed? Blijf staan. Fout? Ga 1 vakje terug. Wie is het eerst bij Finish?'],
        bladen: [`<div class="uitleg"><p><i class="blok b"></i><span><b>Blauw vakje:</b> ${vragen.kiesOpdracht}</span></p>${wit.length ? `<p><i class="blok"></i><span><b>Wit vakje:</b> ${zegHet}</span></p>` : ''}</div><div class="bord k${breed}">${rijen.join('')}</div>`],
        antwoorden: antwoorden(antwoordrijen, 0, 'dubbel'),
      };
    },

    bingo({ k, toeval, r }) {
      const aantal = [18, 16, 14, 12][r];
      const zinnen = k.paren(aantal, 34);

      // 16 kaarten met 9 zinnen. Twee kaarten mogen niet te veel op elkaar lijken.
      const kaarten = [];
      for (let poging = 0; kaarten.length < 16; poging++) {
        const kaart = toeval.schud(zinnen.map((_, i) => i)).slice(0, 9);
        const meesteGelijk = poging < 5000 && aantal > 13 ? 7 : 8;
        if (kaarten.every((andere) => andere.filter((i) => kaart.includes(i)).length <= meesteGelijk)) kaarten.push(kaart);
      }
      const kaartje = (kaart, nr) => `<div class="kaartje"><h2>${plaatje('bullseye')}<span lang="en">Bingo</span><small>kaart ${nr + 1}</small></h2>${tabel('', [0, 3, 6].map((van) => kaart.slice(van, van + 3).map((i) => `<td lang="en">${veilig(zinnen[i].antwoord)}</td>`)))}</div>`;
      return {
        stappen: ['Print de 16 kaarten en knip ze uit. Geef elke leerling of elk tweetal een kaart.', 'De docent leest een Nederlandse zin voor. Staat die zin in het Engels op je kaart? Zet er een kruisje door.', 'Drie op een rij? Roep: Bingo! Lees daarna je drie zinnen hardop voor.'],
        bladen: [`<div class="kaart groei"><h2>${plaatje('loudspeaker')}Voorleeslijst voor de docent</h2><p>Lees de Nederlandse zinnen voor in een willekeurige volgorde. Zet een kruisje bij elke zin die je hebt gehad.</p>${tabel('paar roep', zinnen.map((v) => ['<td><i class="hok"></i></td>', `<td>${veilig(v.vertaling)}</td>`, `<td lang="en">${veilig(v.antwoord)}</td>`]))}</div>`],
        kaartbladen: [0, 4, 8, 12].map((van) => `<div class="bingo">${kaarten.slice(van, van + 4).map((kaart, i) => kaartje(kaart, van + i)).join('')}</div>`),
        controle: { kaarten },
      };
    },
  };


  // ==================== EEN HEEL VEL PAPIER ====================

  // De bovenkant, de drie stappen, de inhoud en de onderkant
  function maakVel({ les, soort, code, stappen, inhoud, klasse, rechtsonder }) {
    const antwoord = klasse === 'antw';
    const boven = antwoord || soort.id === 'bingo' ? '<span>Voor de docent</span>' : '<span>Naam<i style="width:48mm"></i></span><span>Klas<i style="width:16mm"></i></span><span>Datum<i style="width:22mm"></i></span>';
    const breed = (stap) => Math.sqrt(stap.replace(/<[^>]+>/g, '').length).toFixed(1);   // een lange stap krijgt meer plek
    return `<section class="vel ${klasse}">
      <div class="boven"><span class="merk"><img src="icoon.svg" alt="">English Hub</span>${boven}</div>
      <header class="kop-vak"><div class="rond">${plaatje(soort.plaatje)}</div>
        <div><h1>${antwoord ? 'Antwoorden: ' : ''}${soort.naam}</h1><p><b lang="en">${veilig(les.titel)}</b><br>${veilig(les.nl)}</p></div>
        <div class="label"><b>${les.niveau.naam} · les ${les.nummer}</b><br>code ${code}</div></header>
      ${antwoord ? '' : `<ol class="zo">${stappen.map((stap, i) => `<li style="flex:${breed(stap)}"><b class="num">${i + 1}</b><span>${stap}</span></li>`).join('')}</ol>`}
      <div class="inhoud">${inhoud}</div>
      <footer class="onder"><span>English Hub · <span lang="en">${veilig(les.titel)}</span> · ${soort.naam}</span><span>${rechtsonder}</span></footer>
    </section>`;
  }

  // Maakt één werkblad. Je krijgt een lijst met vellen terug: { klasse, html }.
  //   les    de les uit lessen/overzicht.json
  //   data   het lesbestand, zoals lessen/a2/will.json
  //   id     de soort, zoals woordzoeker
  //   code   de code van het werkblad
  // Bij de gewone oefeningen krijg je ook de vragen zelf. De schoolserver maakt daar een digitale opdracht van.
  function maakWerkblad({ les, data, id, code }) {
    const { basis, nummer, ruimte } = leesCode(code);
    const soort = SOORTEN.find((s) => s.id === id);
    const toeval = maakToeval(`${les.code}/${id}/${basis}-${nummer}`);
    const vasteToeval = (ronde) => maakToeval(`${les.code}/${id}/${basis}/${ronde}`);   // is op elk volgend werkblad hetzelfde
    const vragen = leesVragen(data, maakRuil(toeval));
    const k = maakKiezer(vragen, toeval, vasteToeval, nummer, ruimte);
    const blad = MAKERS[id]({ vragen, k, toeval, vasteToeval, nummer, r: ruimte, jong: /a1|a2/.test(les.niveau.id) });

    const vel = (klasse, inhoud, rechtsonder) => ({ klasse, html: maakVel({ les, soort, code, stappen: blad.stappen, inhoud, klasse, rechtsonder }) });
    const vellen = [
      ...blad.bladen.map((inhoud) => vel('leerling', inhoud, id === 'bingo' ? 'Voorleeslijst' : 'Werkblad')),
      ...(blad.kaartbladen ?? []).map((inhoud) => ({ klasse: 'leerling', html: `<section class="vel kaal"><div class="inhoud">${inhoud}</div></section>` })),
      ...(blad.antwoorden ? [vel('antw', blad.antwoorden, 'Antwoorden')] : []),
    ];
    return { soort, vellen, controle: blad.controle, vragen: blad.vragen };
  }

  return { SOORTEN, maakBasis, maakCode, leesCode, maakWerkblad, hoogsteRuimte: RUIMTE.length - 1 };
})();
