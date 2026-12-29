'use strict';

// English Hub: haalt de inhoud van één les op en zet die klaar in drie delen.
// De lespagina (js/lespagina.js) en het digibord (js/bord.js) gebruiken allebei dit bestand.
//
// Lesinhoud.laad(materiaal, { tijd, hulp }) geeft terug:
//   doelen     wat de klas leert
//   nodig      wat je klaarlegt
//   stappen    hoe je de les kunt geven
//   blokken    wat de klas mag zien: uitleg, teksten en vragen. Hier staat nooit een antwoord in de tekst zelf.
//              Een blok met vragen heeft: vragen(set) -> [{ nr, maak, antwoord, uitleg }]. Een antwoord maak je pas als de docent erom vraagt.
//   nakijken   wat alleen voor de docent is: voorbeeldteksten, tips en de rubric
// Starters, invallessen, projecten en andere activiteiten staan in de map activiteiten. Die maakt js/blad.js klaar.
//
// De hulpjes maak(), icoon() en haal() komen uit js/hulp.js. Voor leesteksten gebruiken we ook js/leeshulp.js.

const Lesinhoud = (() => {
  const p = (tekst, kenmerken = {}) => maak('p', kenmerken, ...[tekst].flat()), en = (soort, tekst) => maak(soort, { lang: 'en' }, tekst);
  const lijst = (rijen, kenmerken = {}, soort = 'ul') => maak(soort, { class: 'punten', ...kenmerken }, ...rijen.map((rij) => maak('li', {}, ...[rij].flat())));
  const tweetalig = ([engels, nl], hulp) => [en('span', engels), ...(hulp ? [maak('span', { class: 'bijnl' }, nl)] : [])];
  const woordenlijst = (rijen) => maak('dl', { class: 'woordlijst' }, ...rijen.map(([engels, nl]) => maak('div', {}, en('dt', engels), maak('dd', {}, nl))));


  // ==================== GRAMMATICA ====================

  // Tekens in de tekst worden opmaak, net als in js/les.js: *woord* is vet, ~woord~ is een hulpwerkwoord en ^woord^ is een werkwoord
  const STIJL = { '~': 'hulpww', '^': 'ww' };
  const opmaak = (tekst) => String(tekst).split(/(\*[^*]+\*|~[^~]+~|\^[^^]+\^)/).filter(Boolean).map((deel) => (/^([*~^]).+\1$/.test(deel) ? maak('b', { lang: 'en', ...(STIJL[deel[0]] && { class: STIJL[deel[0]] }) }, deel.slice(1, -1)) : deel));
  const kaal = (tekst) => String(tekst).replace(/[*~^]/g, '');
  const metHoofdletter = (zin, woord) => (/(^|[.!?:] |\n)["'(]*___/.test(zin) ? woord[0].toUpperCase() + woord.slice(1) : woord);
  const gat = () => maak('span', { class: 'gat' }, maak('span', { class: 'verborgen' }, 'leeg vak'));
  const zinMet = (zin, midden) => { const [voor, na] = zin.split('___'); return p([...opmaak(voor), midden, ...opmaak(na)], { class: 'zin', lang: 'en' }); };

  // Eén vraag, zonder het antwoord
  function grammaticavraag(vraag, slide) {
    const delen = [], { soort } = slide;
    if (vraag.opdracht && vraag.opdracht !== slide.opdracht) delen.push(p(opmaak(vraag.opdracht), { class: 'vraagopdracht' }));
    if (vraag.ervoor) delen.push(p(vraag.ervoor, { lang: 'en' }));
    if (soort === 'fout-zoeken') delen.push(zinMet(vraag.zin, metHoofdletter(vraag.zin, vraag.foutWoord)));
    else if (soort === 'ordenen') { if (vraag.van) delen.push(p(opmaak(vraag.van), { class: 'zin', lang: 'en' })); delen.push(p(vraag.vertaling, { class: 'vertaling' }), maak('ul', { class: 'opties', lang: 'en' }, ...vraag.woorden.map((w) => maak('li', {}, w)))); }
    else if (soort === 'zin-typen') delen.push(p(opmaak(vraag.van), { class: 'zin', lang: 'en' }));
    else {
      delen.push(zinMet(vraag.zin, gat()));
      if (vraag.woord) delen.push(p(['Woord: ', en('b', vraag.woord)], { class: 'hint' }));
      if (vraag.foutWoord) delen.push(p(['Hier past niet: ', en('s', vraag.foutWoord)], { class: 'hint' }));
      if (soort !== 'typen') delen.push(maak('ul', { class: 'opties', lang: 'en' }, ...(vraag.opties ?? [vraag.antwoord, ...Object.keys(vraag.fout)].sort()).map((o) => maak('li', {}, o))));
    }
    if (soort !== 'ordenen' && (vraag.vertalingVooraf ?? slide.vertalingVooraf)) delen.push(p(vraag.vertaling, { class: 'vertaling' }));
    return delen;
  }

  async function grammar(x) {
    const les = await haal(`lessen/${Materiaal.lescode(x)}.json`);
    const waarom = (w) => (w === undefined ? [] : opmaak(typeof w === 'number' ? les.teksten[w] : w));
    const heleZin = (v) => (v.zin ? kaal(v.zin).replace('___', () => metHoofdletter(v.zin, v.antwoord)) : v.antwoord);
    return {
      doelen: [x.zin.replace(/^Leerdoel: /, '').replace(/^./, (l) => l.toUpperCase())],
      nodig: ['Een digibord, of de PowerPoint', 'Een geprint werkblad per leerling of per tweetal'],
      stappen: ['Laat de uitleg op het bord zien met “Present”, of gebruik de PowerPoint.', 'Doe de eerste vragen samen. Laat de klas eerst zelf kiezen, en laat dan pas het antwoord zien.', 'Laat de klas daarna zelf werken met een werkblad. Het bordspel en de bingo doe je samen.'],
      blokken: [
        ...les.uitleg.map((u, i) => ({ naam: 'Uitleg', soort: 'uitleg', kop: opmaak(u.kop), kopnaam: kaal(u.kop), eerste: i === 0, maak: () => [
          ...u.tekst.map((t) => p(opmaak(t))),
          ...(u.bouwplan ? [maak('ul', { class: 'bouwplan' }, ...u.bouwplan.map((b) => maak('li', {}, maak('span', { class: 'teken' }, b.teken), maak('span', {}, p(opmaak(b.plan)), p(opmaak(b.en), { lang: 'en' })))))] : []),
          maak('ul', { class: 'voorbeelden' }, ...u.voorbeelden.map((v) => maak('li', {}, p(opmaak(v.en), { class: 'zin', lang: 'en' }), p(v.nl, { class: 'vertaling' }))))] })),
        ...les.oefeningen.map((o, i) => ({ naam: `Oefening ${i + 1}`, soort: 'vragen', kop: opmaak(o.titel), kopnaam: kaal(o.titel), sets: o.slides.length, perScherm: o.slides[0].soort === 'zin-typen' || o.slides[0].soort === 'ordenen' ? 4 : 5,
          opdracht: (set) => opmaak(o.slides[set].opdracht),
          vragen: (set) => o.slides[set].vragen.map((v, n) => ({ nr: n + 1, maak: () => [...(v.tekst ? [p(v.tekst, { class: 'verhaalkop', lang: 'en' })] : []), ...grammaticavraag(v, o.slides[set])], antwoord: () => [en('b', heleZin(v))], uitleg: () => [...waarom(v.waarom), ...(v.ookGoed ? [' Ook goed: ', en('b', (Array.isArray(v.ookGoed) ? v.ookGoed : Object.keys(v.ookGoed)).join(' / ')), '.'] : [])] })) })),
      ],
      nakijken: [],
      online: { adres: x.adres, naam: 'Open de oefeningen op het scherm', uitleg: 'Handig om samen op het bord te doen: je kiest een antwoord en ziet meteen of het klopt. Er zijn vier oefeningen met elk 200 vragen.' },
    };
  }


  // ==================== LEZEN ====================

  async function reading(x) {
    const [, land, thema, niveau] = x.id.split('/'), map = `teksten/${land}/${thema}`;
    const [ruw, overzicht, info] = await Promise.all([haal(`${map}/${niveau}.json`), haal('teksten/overzicht.json'), haal(`${map}/bronnen.json`)]);
    const les = maakKlaar(ruw), { fotos } = overzicht, taal = les.taal;
    const nummergat = (deel) => (n) => maak('span', { class: 'gat metnr' }, `${deel.vragen[n - 1].nr}`);
    const gelezen = new Set();
    const vooraf = {
      denk: () => [maakFoto(fotos[les.teksten.main.foto], les.teksten.main.foto, 'eager')],
      koppel: ({ paren }) => [maak('div', { class: 'koppel' }, lijst(paren.map(([w]) => w), { lang: 'en' }), lijst(paren.map(([, b]) => b).sort((a, b) => a.localeCompare(b)), { lang: les.uitlegtaal, class: 'punten letters' }, 'ol'))],
      voorspel: ({ opties }) => [lijst(opties, { lang: taal })], stelling: ({ opties }) => [lijst(opties, { lang: taal })],
    };
    const vraagDelen = (deel, vraag) => {
      const opties = (rij) => maak('ol', { class: 'keuzes-abc', lang: 'en' }, ...rij.map((o) => maak('li', {}, o)));
      if (deel.soort === 'gaten') return vraag.opties ? [opties(vraag.opties)] : [maak('span', { class: 'gat' })];
      if (deel.soort === 'zinnen') return [p(`Welke zin hoort op plek ${vraag.nr}?`)];
      const zin = p(metOpmaak(vraag.vraag), { class: 'zin', lang: 'en' });
      if (deel.soort === 'kies') return [zin, opties(vraag.opties)];
      if (deel.soort === 'waar') return [zin, maak('ul', { class: 'opties', lang: 'en' }, maak('li', {}, 'True'), maak('li', {}, 'False'))];
      return [zin];   // letters: kies A, B of C. typ: schrijf het zelf op.
    };
    const antwoord = (deel, vraag) => { const goed = goedAntwoord(deel, vraag); return deel.soort === 'kies' ? `${goed} · ${vraag.opties[vraag.goed]}` : deel.soort === 'zinnen' ? `${goed} · ${deel.zinnen[vraag.goed]}` : goed; };
    const waarom = (deel, vraag) => metTaal((Array.isArray(vraag.uitleg) ? vraag.uitleg[vraag.goed] : vraag.uitleg).replace(/^(Goed|Correct|Waar|Niet waar)\. /, ''), les.uitlegtaal);

    const blokken = [{ naam: taal === 'nl' ? 'Vooraf' : 'Before you read', soort: 'uitleg', kop: [taal === 'nl' ? 'Voordat je gaat lezen' : 'Before you read'], taal, kopnaam: 'Voordat je gaat lezen', eerste: true, maak: () => les.voor.flatMap((v) => [maak('h4', {}, v.kop), p(v.tekst), ...vooraf[v.soort](v)]) }];
    for (const deel of les.delen) {
      const tekst = les.teksten[deel.tekst], eigen = ['gaten', 'zinnen'].includes(deel.soort);   // hier zitten de gaten in de tekst zelf
      if (eigen || !gelezen.has(deel.tekst)) blokken.push({ naam: 'Tekst', soort: 'tekst', kop: [tekst.kop], taal: 'en', kopnaam: tekst.kop, maak: () => [maakTekst(tekst, les, { fotos, ...(eigen && { maakGat: nummergat(deel) }) }), ...(deel.bank ? [maak('ul', { class: 'opties', lang: 'en' }, ...deel.bank.map((w) => maak('li', {}, w)))] : []), ...(deel.zinnen ? [maak('ol', { class: 'keuzes-abc', lang: 'en' }, ...deel.zinnen.map((z) => maak('li', {}, z)))] : [])] });
      if (!eigen) gelezen.add(deel.tekst);
      blokken.push({ naam: `Deel ${deel.nr}`, soort: 'vragen', taal, kop: [kopVan(deel, les)], kopnaam: deel.kop, sets: 1, perScherm: deel.soort === 'kies' ? 2 : 5, compact: deel.soort === 'gaten' && !deel.vragen[0].opties, opdracht: () => [deel.opdracht],
        vragen: () => deel.vragen.map((v) => ({ nr: v.nr, maak: () => vraagDelen(deel, v), antwoord: () => [en('b', antwoord(deel, v))], uitleg: () => waarom(deel, v) })) });
    }
    const { vragen, hulp, taak } = les.na;
    blokken.push({ naam: taal === 'nl' ? 'Na het lezen' : 'After reading', soort: 'uitleg', taal, kop: [taal === 'nl' ? 'Wat vind jij?' : 'What do you think?'], kopnaam: 'Wat vind jij?', maak: () => [lijst(vragen, { lang: 'en' }), maak('h4', {}, taal === 'nl' ? 'Deze zinnen kunnen je helpen' : 'You can use these phrases'), lijst(hulp, { lang: 'en' }), maak('h4', {}, taak.kop), p(taak.tekst)] });
    return {
      doelen: les.doelen, nodig: ['De tekst en de opdrachten op papier, of een digibord', 'Pen of potlood'],
      stappen: ['Kijk samen naar de foto en doe de korte opdrachten vooraf. Zo weet de klas waar de tekst over gaat.', 'Laat de klas de tekst eerst helemaal lezen, en maak dan de vragen.', 'Bespreek de vragen. Vraag steeds: waar staat dat in de tekst?', 'Praat na over de vragen onder “Wat vind jij?”.'],
      letop: info.let_op, blokken,
      nakijken: [{ kop: 'Voorbeeld bij de schrijftaak', maak: () => [p(taak.tekst, { class: 'zacht', lang: taal }), maak('blockquote', { class: 'model', lang: 'en' }, taak.voorbeeld)] }],
      online: { adres: x.adres, naam: 'Open de les op het scherm', uitleg: 'Handig om samen op het bord te doen: je kiest een antwoord en ziet daarna of het klopt.' },
      meer: { adres: `lezen-docent.html?thema=${land}/${thema}&niveau=${niveau}`, naam: 'Bekijk de bronnen bij dit thema' },
    };
  }


  // ==================== LUISTEREN ====================

  async function listening(x) {
    const naam = x.id.split('/')[1], les = await haal(`luisteren/${naam}.json`), geluid = `luisteren/${naam}.mp3`;
    const ronde = (r, i) => ({ naam: `Ronde ${i + 1}`, soort: 'vragen', kop: [`Ronde ${i + 1}`], kopnaam: `Ronde ${i + 1}`, sets: 1, perScherm: 3, geluid, opdracht: () => [r.opdracht],
      vragen: () => les.vragen.filter((v) => v.nr >= r.vragen[0] && v.nr <= r.vragen.at(-1)).map((v) => ({ nr: v.nr, maak: () => [p(v.vraag, { class: 'zin' }), v.keuzes ? maak('ol', { class: 'keuzes-abc' }, ...Object.values(v.keuzes).map((k) => maak('li', {}, k))) : maak('span', { class: 'gat lang' })] })) });
    return {
      doelen: [les.doel], nodig: ['Geluid in de klas. Test het fragment vooraf.', 'Een geprint werkblad per leerling'],
      stappen: ['Lees samen de vraag van ronde 1. Laat daarna het hele gesprek horen.', 'Lees de vragen van ronde 2. Laat het gesprek nog een keer horen, met pauzes als dat nodig is.', 'Bespreek de antwoorden. Laat het stukje horen waar het antwoord in zit.'],
      geluid, blokken: [
        { naam: 'Vooraf', soort: 'uitleg', kop: ['Voordat je gaat luisteren'], kopnaam: 'Voordat je gaat luisteren', eerste: true, geluid, maak: () => [p(les.vooraf)] },
        ...les.rondes.map(ronde),
        { naam: 'Na het luisteren', soort: 'uitleg', kop: [les.na.titel], kopnaam: 'Na het luisteren', geluid, maak: () => [p(les.na.basis), p(les.na.hulp, { class: 'zacht' }), maak('h4', {}, 'Meer uitdaging'), p(les.na.extra), maak('h4', {}, 'Tot slot'), p(les.na.slotvraag), p(les.na.terugblik)] },
      ],
      nakijken: [], ontbreekt: 'De antwoorden, het transcript en het lesplan van deze luisterles staan niet op deze website. De website is openbaar, dus leerlingen zouden ze ook kunnen vinden.',
      online: { adres: x.adres, naam: 'Open de les op het scherm', uitleg: 'Met de opname en de vragen onder elkaar.' },
    };
  }


  // ==================== SCHRIJVEN ====================

  const VORM = { letter: 'brief', email: 'e-mail', article: 'artikel', story: 'verhaal', essay: 'essay', report: 'verslag', review: 'recensie' };
  const metHulpNl = (niveau) => ['a1', 'a2'].includes(niveau);   // op A1 en A2 staat er Nederlands bij

  async function writing(x) {
    const [, niveau, soort] = x.id.split('/'), les = await haal(`schrijven/${niveau}/${soort}.json`), hulp = metHulpNl(niveau);
    return {
      doelen: les.doelen.map(([, nl]) => nl), nodig: ['Een digibord voor de presentatie', 'De handout, geprint voor elke leerling', 'Papier of een apparaat om op te schrijven'],
      stappen: ['Laat de voorbeeldbrief zien en vraag: aan wie is dit, en waarom?', 'Loop de presentatie samen door. De notities voor jou staan standaard uit.', 'Laat de klas oefenen met de handout, en daarna zelf een brief schrijven.', 'Kijk na met de checklist en de rubric.'],
      blokken: [
        { naam: 'De situatie', soort: 'uitleg', kop: ['The situation'], taal: 'en', kopnaam: 'The situation', eerste: true, maak: () => [p(les.brief.situatie, { lang: 'en' }), ...(hulp ? [p(les.brief.situatieNl, { class: 'bijnl', lang: 'nl' })] : [])] },
        { naam: 'Uitleg', soort: 'uitleg', kop: ['Dit zit in de presentatie'], kopnaam: 'Dit zit in de presentatie', maak: () => [lijst(les.uitleg.map((u) => tweetalig([u.kop, u.nl], true)))] },
        { naam: 'Oefenen', soort: 'uitleg', kop: ['De oefeningen'], kopnaam: 'De oefeningen', maak: () => [lijst(les.sets.map((s) => tweetalig([s.kop, s.nl], true)))] },
      ],
      nakijken: [
        { kop: 'Antwoorden bij de handout', maak: () => [p(les.handoutOefening.nl, { class: 'zacht' }), maak('dl', { class: 'woordlijst breed1' }, ...les.handoutOefening.vragen.map((v, i) => maak('div', {}, en('dt', v), en('dd', les.handoutOefening.antwoorden[i]))))] },
        { kop: 'Checklist', maak: () => [lijst(les.checklist.map((c) => tweetalig(c, true)))] },
      ],
      online: { adres: x.adres, naam: 'Open de oefeningen op het scherm', uitleg: 'Bij elke vraag zie je meteen of het klopt, en waarom.' },
    };
  }

  async function opdracht(x) {
    const [, niveau, code] = x.id.split('/'), id = code.toUpperCase(), hulp = metHulpNl(niveau);
    const [opdrachten, modellen] = await Promise.all([haal(`schrijven/${niveau}/opdrachten.json`), haal(`schrijven/${niveau}/modelbrieven.json`)]);
    const o = opdrachten.find((y) => y.id === id), { model, docent } = modellen[id], bron = o.bron;
    return {
      doelen: o.kunnen.map(([, nl]) => nl), nodig: ['Het leerlingblad, geprint', 'Pen en papier, of een apparaat'],
      stappen: [`Lees de situatie samen. Vraag: aan wie schrijf je, en wat wil je van de lezer?`, ...(o.steun ? ['Bekijk de woorden en het schrijfplan. Laat sterke leerlingen zonder die hulp beginnen.'] : []), `Laat de klas schrijven. Reken op ongeveer ${o.tijd} minuten.`, docent.nabespreken],
      noot: o.examen ? `Dit is een eigen opdracht van English Hub, in de vorm van ${o.examen.naam}, ${o.examen.deel}. Hij is niet van Cambridge.` : '',
      blokken: [
        { naam: 'De situatie', soort: 'uitleg', kop: ['The situation'], taal: 'en', kopnaam: 'The situation', eerste: true, maak: () => [p(o.situatie, { lang: 'en' }), ...(hulp ? [p(o.situatieNl, { class: 'bijnl', lang: 'nl' })] : []),
          ...(bron ? [maak('div', { class: 'bronvak', lang: 'en' }, maak('h4', {}, bron.kop), ...(bron.tekst ? [p(bron.tekst)] : []), ...(bron.alineas ?? []).flatMap(({ t, noot }) => [p(t), ...(noot ? [p([maak('b', {}, 'Your note: '), noot], { class: 'noot' })] : [])]), ...(bron.regels ? [woordenlijst(bron.regels)] : []))] : [])] },
        { naam: 'De opdracht', soort: 'uitleg', kop: ['Your task'], taal: 'en', kopnaam: 'Your task', maak: () => [p(maak('b', {}, o.taak), { lang: 'en' }), ...(hulp ? [p(o.taakNl, { class: 'bijnl', lang: 'nl' })] : []), lijst(o.punten.map((punt) => tweetalig(punt, hulp))), p([`${o.woorden[0]} to ${o.woorden[1]} words`], { class: 'zacht', lang: 'en' })] },
        ...(o.steun ? [{ naam: 'Hulp', soort: 'uitleg', kop: ['Words and phrases'], taal: 'en', kopnaam: 'Words and phrases', maak: () => [...(o.steun.woorden?.length ? [woordenlijst(o.steun.woorden)] : []), ...(o.steun.zinnen?.length ? [lijst(o.steun.zinnen, { lang: 'en' })] : []), ...(o.steun.plan?.length ? [maak('h4', { lang: 'en' }, 'Your plan'), lijst(o.steun.plan.map(([deel, wat, nl]) => [en('b', deel), ': ', ...tweetalig([wat, nl], hulp)]), {}, 'ol')] : [])] }] : []),
      ],
      nakijken: [
        { kop: `Voorbeeld van een goede ${VORM[o.vorm]}`.replace('goede artikel', 'goed artikel').replace('goede verhaal', 'goed verhaal').replace('goede essay', 'goed essay').replace('goede verslag', 'goed verslag'), maak: () => [p('Een andere tekst kan ook goed zijn.', { class: 'zacht' }), maak('blockquote', { class: 'model', lang: 'en' }, ...model.map((deel) => p(deel.t)))] },
        { kop: 'Dit verwacht je', maak: () => [lijst(docent.verwacht), ...(docent.misvattingen?.length ? [maak('h4', {}, 'Hier gaat het vaak mis'), lijst(docent.misvattingen)] : []), ...(docent.alternatief?.length ? [maak('h4', {}, 'Dit is ook goed'), lijst(docent.alternatief)] : [])] },
        { kop: 'Makkelijker of moeilijker maken', maak: () => [p([maak('b', {}, 'Makkelijker: '), docent.makkelijker]), p([maak('b', {}, 'Moeilijker: '), docent.moeilijker])] },
      ],
      online: { adres: x.adres, naam: 'Schrijf op het scherm', uitleg: 'De tekst blijft in de browser. Er wordt niets naar ons gestuurd.' },
      docentblad: `hulp/schrijfblad.html?opdracht=${id}&blad=docent`,
    };
  }


  // ==================== SPREKEN ====================

  async function taaldorp(x) {
    const les = await haal(`taaldorp/${x.id.split('/')[2]}.json`);
    return {
      doelen: [`De leerling voert op deze plek een kort gesprek in het Engels.`], nodig: ['De rolkaarten, geprint en geknipt: één set per tweetal', 'Een tafel als balie, als je dat wilt'],
      stappen: ['Lees de situatie samen en oefen de woorden hardop.', 'Speel het gesprek één keer voor met een leerling.', 'Laat tweetallen spelen: de een is rol A, de ander rol B. Daarna wisselen ze.', 'Geef één compliment en één tip. Je kunt de beoordelingskaart gebruiken.'],
      blokken: [
        { naam: 'De situatie', soort: 'uitleg', kop: ['De situatie'], kopnaam: 'De situatie', eerste: true, maak: () => [p(les.situatie), maak('div', { class: 'bronvak' }, maak('h4', {}, en('span', les.kaart.titel), maak('span', { class: 'bijnl' }, les.kaart.nl)), maak('dl', { class: 'woordlijst', lang: 'en' }, ...les.kaart.regels.map(([a, b]) => maak('div', {}, maak('dt', {}, a), maak('dd', {}, b)))))] },
        { naam: 'Woorden', soort: 'uitleg', kop: ['Useful words'], taal: 'en', kopnaam: 'Useful words', maak: () => [woordenlijst(les.woorden)] },
        { naam: 'Het gesprek', soort: 'vragen', kop: ['Voer het gesprek'], kopnaam: 'Voer het gesprek', sets: 1, perScherm: 2, toonwoord: 'voorbeeld', opdracht: () => [`${les.wie} is ${les.werk}. Wat zeg jij?`],
          vragen: () => les.gesprek.map((g, i) => ({ nr: i + 1, maak: () => [p([maak('b', {}, `${les.wie}: `), en('span', g.zegt)], { class: 'zin' }), p(g.taak), p(['Begin zo: ', en('b', g.begin)], { class: 'hint' })], antwoord: () => [en('b', g.goed)], uitleg: () => [g.goedNl] })) },
      ],
      nakijken: [],
      online: { adres: x.adres, naam: 'Open het gesprek op het scherm', uitleg: 'Met een computerstem die de andere rol speelt.' },
      meer: { adres: 'taaldorp-docent.html', naam: 'Print meer plekken tegelijk' },
    };
  }


  // ==================== ISK ENGLISH EN VOCATIONAL ENGLISH ====================
  // Deze lessen hebben al een eigen docentpagina en een eigen digibord. Hier staat het belangrijkste, met links naar de rest.

  async function isk(x) {
    const [, thema, niveau] = x.id.split('/'), [d, les, { woorden }] = await Promise.all([haal(`isk/docent/${thema}.json`), haal(`isk/lessen/${thema}-${niveau}.json`), haal('isk/woorden.json')]);
    return {
      doelen: [d.doelen[niveau]], nodig: d.materialen, stappen: [...d.samen, d.groepen[niveau], d.einde], letop: [d.leestip, d.letop],
      blokken: [{ naam: 'Woorden', soort: 'uitleg', kop: ['Deze woorden leert de klas'], kopnaam: 'Woorden', eerste: true, maak: () => [maak('ul', { class: 'opties', lang: 'en' }, ...les.doelwoorden.map((w) => maak('li', {}, woorden[w].en)))] }],
      nakijken: [], online: { adres: x.adres, naam: 'Open de les op het scherm', uitleg: 'Met een computerstem en hulp in zes talen.' },
      meer: { adres: `isk-docent.html?thema=${thema}&niveau=${niveau}`, naam: 'Open het volledige lesplan' },
    };
  }

  async function vocational(x) {
    const id = x.id.split('/')[1], [les, docent] = await Promise.all([haal(`vocational/lessen/${id}.json`), haal(`vocational/docent/${id}.json`)]), niveaus = Object.keys(les.versies), midden = les.versies.a2 ? 'a2' : niveaus[0];
    return {
      doelen: docent.versies[midden].doelen, nodig: ['Geluid in de klas', 'De rolkaarten, geprint: één set per tweetal', 'Het werkblad, geprint per leerling'],
      stappen: ['Kies op de docentpagina het niveau en de lesduur. Je krijgt dan een lesplan per minuut.', 'Open het digibord. Je loopt stap voor stap door de les.', 'Laat tweetallen het gesprek spelen met de rolkaarten.', 'Sluit af met het eindproduct. Kijk na met het beoordelingsformulier.'],
      blokken: [{ naam: 'De situatie', soort: 'uitleg', kop: ['De situatie'], kopnaam: 'De situatie', eerste: true, maak: () => [p(les.versies[midden].shift.rol, { lang: 'en' }), p(les.versies[midden].shift.probleem, { lang: 'en' }), p(les.versies[midden].shift.nl, { class: 'bijnl' })] }],
      nakijken: [], online: { adres: x.adres, naam: 'Open de les op het scherm', uitleg: 'Met een computerstem. De klas kiest zelf een niveau.' },
      meer: { adres: `vocational-docent.html?les=${id}`, naam: 'Open het volledige lesplan' },
    };
  }

  // ==================== ACTIVITEITEN ====================
  // Eén bestand per activiteit. js/blad.js maakt er een les van. tijd en hulp zijn keuzes van de docent.

  const activiteit = async (x, keuze) => Blad.maak(await haal(`activiteiten/${x.id}.json`), keuze);

  const MAKERS = { grammar, reading, listening, writing, opdracht, taaldorp, isk, vocational, ...Object.fromEntries(Materiaal.ACTIVITEITEN.map((soort) => [soort, activiteit])) };
  return { laad: (x, keuze = {}) => MAKERS[x.soort](x, keuze), kan: (x) => Object.hasOwn(MAKERS, x.soort) };
})();
