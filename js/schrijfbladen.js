'use strict';

// English Hub: de bladen van schrijven, om te printen of te bewerken in Word.
//
// Elke functie hieronder geeft een lijst met "blokken" terug, zoals een kop, een lijst of een brief.
// Van die blokken maken we twee dingen:
//   hulp/schrijfblad.html    toont ze als een blad papier (om te printen of te bewaren als pdf)
//   js/wordmaker.js          maakt er een Word-bestand van
// Zo staat er op het papier en in Word altijd hetzelfde.

const Schrijfbladen = (() => {
  // Laat Nederlandse regels weg als dat niet nodig is
  const met = (nl, tekst) => (nl ? tekst : undefined);
  const paar = (lijst, nl) => lijst.map(([t, vertaald]) => ({ t, nl: met(nl, vertaald) }));

  const naamregel = { b: 'naam' };   // alleen op papier: Naam, Klas, Datum

  // ---------- De handout bij een les ----------

  // Op A1 en A2 staat er Nederlands bij
  const metHulp = (niveau) => ['a1', 'a2'].includes(niveau);

  // Met antwoorden: false blijven de antwoorden op het laatste blokje weg. Zo is er ook een handout om uit te delen.
  function handout(les, { nl = metHulp(les.niveau), antwoorden = true } = {}) {
    // Eén stuk uitleg: de kop, de tekst en daarna een tabel of voorbeeldzinnen
    const stukUitleg = (stuk, kop) => [
      { b: kop ? 'h2' : 'h3', t: kop ?? stuk.kop, nl: met(nl, stuk.nl) },
      ...stuk.t.map((t, i) => ({ b: 'p', t, nl: met(nl, stuk.n[i]) })),
      ...(stuk.tabel ? [{ b: 'tabel', kop: stuk.tabel.kop, rijen: stuk.tabel.rijen }] : []),
      ...(stuk.zinnen ? [{ b: 'ul', items: paar(stuk.zinnen, nl) }] : [])];
    const [eerst, ...daarna] = les.uitleg.filter((stuk) => !stuk.brief);

    return [
      { b: 'boven', niveau: les.niveau, t: 'Writing · Handout' },
      { b: 'h1', t: les.handoutTitel ?? `How to Write ${les.soort === 'formeel' ? 'a Formal' : 'an Informal'} Letter` },
      { b: 'vak', kop: 'What you will learn', blokken: [{ b: 'ul', items: paar(les.doelen, nl) }] },
      ...stukUitleg(eerst, `1. ${eerst.kop}`),
      { b: 'vak', kop: 'How to use this handout', blokken: [{ b: 'ol', items: paar([['Read the model letter and the notes.', 'Lees de voorbeeldbrief en de uitleg.'], ['Study the steps and the useful expressions.', 'Leer de stappen en de handige zinnen.'], ['Write your own letter. Keep this handout next to you.', 'Schrijf je eigen brief. Houd dit blad erbij.'], ['Use the checklist and improve your text.', 'Gebruik de checklist en verbeter je tekst.']], nl) }] },
      { b: 'pagina' },
      { b: 'h2', t: '2. Read a model letter', nl: met(nl, 'Lees een voorbeeldbrief') },
      { b: 'p', t: les.brief.situatie, nl: met(nl, les.brief.situatieNl) },
      { b: 'brief', delen: les.brief.delen },
      { b: 'h2', t: '3. How does the letter work?', nl: met(nl, 'Hoe zit de brief in elkaar?') },
      { b: 'brief', delen: les.brief.delen, noten: nl ? 'nl' : 'en' },
      { b: 'h2', t: '4. Step by step', nl: met(nl, 'Stap voor stap') },
      ...daarna.flatMap((stuk) => stukUitleg(stuk)),
      { b: 'h2', t: '5. Useful expressions', nl: met(nl, 'Handige zinnen') },
      { b: 'tabel', kop: ['Use', 'English', 'Dutch'], breed: [1, 1.7, 1.5], rijen: les.uitdrukkingen.flatMap(([doel, zinnen]) => zinnen.map(([en, vertaald], i) => [{ t: i ? '' : doel, vet: true }, en, { t: vertaald, taal: 'nl' }])) },
      { b: 'h2', t: '6. Words you need', nl: met(nl, 'Woorden die je nodig hebt') },
      { b: 'tabel', kop: ['English', 'Dutch', 'English', 'Dutch'], rijen: tweeAanTwee(les.woorden) },
      { b: 'h2', t: '7. Common mistakes', nl: met(nl, 'Veelgemaakte fouten') },
      { b: 'tabel', kop: ['Not like this', 'But like this', 'Why?'], breed: [1.2, 1.2, 1.3], rijen: les.fouten.map(([fout, goed, en, vertaald]) => [fout, { t: goed, vet: true }, nl ? { t: vertaald, taal: 'nl' } : en]) },
      { b: 'h2', t: '8. Try it yourself', nl: met(nl, 'Probeer het zelf') },
      { b: 'p', t: les.handoutOefening.opdracht, nl: met(nl, les.handoutOefening.nl) },
      ...les.handoutOefening.vragen.flatMap((vraag, i) => [{ b: 'p', t: `*${i + 1}.* ${vraag}`, bijeen: true }, { b: 'lijnen', n: metHulp(les.niveau) ? 1 : 2 }]),
      { b: 'h2', t: '9. Checklist', nl: met(nl, 'Controleer je eigen brief') },
      { b: 'vink', items: paar(les.checklist, nl) },
      ...(antwoorden ? [{ b: 'vak', kop: 'Possible answers to part 8', blokken: [{ b: 'ol', items: les.handoutOefening.antwoorden }] }] : []),
    ];
  }

  // Een woordenlijst in twee kolommen: [[a, b], [c, d]] wordt [[a, b, c, d]]
  function tweeAanTwee(lijst) {
    const helft = Math.ceil(lijst.length / 2);
    return Array.from({ length: helft }, (_, i) => [lijst[i], lijst[i + helft] ?? ['', '']].flatMap(([en, nl]) => [{ t: en, vet: true }, { t: nl, taal: 'nl' }]));
  }


  // ---------- Een schrijfopdracht ----------

  const kopVan = (opdracht, soort) => ({ b: 'boven', niveau: opdracht.niveau, t: `Writing · ${soort}`, code: opdracht.id });
  // Een bron: een tekst, een lijstje met gegevens, of een e-mail met de aantekeningen van de leerling ernaast
  const bron = ({ bron: b }) => (b ? [{ b: 'vak', kop: b.kop, blokken: [
    ...(b.tekst ? [{ b: 'p', t: b.tekst }] : []),
    ...(b.regels ? [{ b: 'tabel', kop: ['', ''], zonderkop: true, breed: [1, 2.4], rijen: b.regels.map(([naam, waarde]) => [{ t: naam, vet: true }, waarde]) }] : []),
    ...(b.alineas ? [{ b: 'tabel', kop: ['Email', 'Your notes'], breed: [2.6, 1], rijen: b.alineas.map(({ t, noot }) => [t, { t: noot ?? '', vet: true }]) }] : [])] }] : []);

  // De schrijfaanwijzingen, zoals op het scherm
  function aanwijzingen(opdracht, nl) {
    const { vorm, controle, woorden, examen } = opdracht;
    const regel = ([t, vertaald]) => ({ t, nl: met(nl, vertaald) });
    const TOON = {
      formeel: ['Use a formal tone: polite and clear.', 'Schrijf formeel: beleefd en duidelijk.'],
      semiformeel: ['Use a semi-formal tone: friendly and polite.', 'Schrijf semiformeel: vriendelijk en beleefd.'],
      informeel: ['Use an informal tone: friendly, but correct.', 'Schrijf informeel: vriendelijk, maar wel goed Engels.'],
      neutraal: ['Use a lively style that fits your readers.', 'Schrijf levendig, zo dat het bij je lezers past.'],
      essay: ['Use a neutral or formal style.', 'Schrijf neutraal of formeel.'],
      verslag: ['Use a neutral or formal style. Give facts.', 'Schrijf neutraal of formeel. Geef feiten.'],
    };
    const VORM = {
      letter: controle.datum ? ['Start with the date. You do not need the addresses.', 'Begin met de datum. Adressen zijn niet nodig.'] : ['Leave out the addresses and the date. Start with the greeting.', 'Laat de adressen en de datum weg. Begin met de aanhef.'],
      email: examen ? ['Write a greeting and an ending. You do not need a subject.', 'Schrijf een aanhef en een afsluiting. Een onderwerp is niet nodig.'] : ['Write a subject, a greeting and an ending.', 'Schrijf een onderwerp, een aanhef en een afsluiting.'],
      article: ['Give your article a title.', 'Geef je artikel een titel.'],
      story: ['Begin with the sentence from the task.', 'Begin met de zin uit de opdracht.'],
      essay: ['Write an introduction and a conclusion.', 'Schrijf een inleiding en een conclusie.'],
      report: ['Use a title and headings.', 'Gebruik een titel en tussenkopjes.'],
      review: ['Give your review a title.', 'Geef je recensie een titel.'],
    };
    const ongeveer = examen && opdracht.niveau === 'b1';   // bij B1 Preliminary is het "about 100 words"
    return [
      regel(ongeveer ? ['Write about 100 words.', 'Schrijf ongeveer 100 woorden.'] : [`Write ${woorden[0]} to ${woorden[1]} words.`, `Schrijf ${telling(woorden)}.`]),
      { t: isBrief(opdracht) ? `Your reader is ${opdracht.publiek}.` : `You write for ${opdracht.publiek}.` },
      regel(TOON[controle.soort]),
      regel([`Use ${opdracht.alineas} paragraphs.`, `Gebruik ${opdracht.alineas.replace('or', 'of').replace('to', 'tot')} alinea’s.`]),
      regel(VORM[vorm]),
    ];
  }

  function leerling(opdracht, { nl = metHulp(opdracht.niveau), lijnen = true } = {}) {
    return [
      kopVan(opdracht, 'Assignment'), naamregel,
      { b: 'h1', t: opdracht.titel },
      { b: 'h2', t: 'Situation', nl: met(nl, 'De situatie') },
      { b: 'p', t: opdracht.situatie, nl: met(nl, opdracht.situatieNl) },
      ...bron(opdracht),
      { b: 'h2', t: 'Your task', nl: met(nl, 'Je opdracht') },
      { b: 'p', t: `*${opdracht.taak}*`, nl: met(nl, opdracht.taakNl) },
      { b: 'vink', items: paar(opdracht.punten, nl) },
      { b: 'h2', t: 'How to write it', nl: met(nl, 'Zo schrijf je het') },
      { b: 'ul', naast: true, items: aanwijzingen(opdracht, nl) },
      ...(lijnen ? [
        { b: 'pagina' },
        { b: 'h2', t: `Your ${VORMNAAM[opdracht.vorm].en.toLowerCase()}`, nl: met(nl, `Jouw ${VORMNAAM[opdracht.vorm].nl.toLowerCase()}`) },
        ...(opdracht.vorm === 'email' && !opdracht.examen ? [{ b: 'p', t: '*Subject:*', bijeen: true }, { b: 'lijnen', n: 1 }] : []),
        { b: 'lijnen', n: { a1: 14, a2: 20 }[opdracht.niveau] ?? 25 }] : []),
    ];
  }

  // wijzer: de checklist en, op examenniveau, de uitleg over de tekstsoort
  function steun(opdracht, { checklist, uitleg }, { nl = metHulp(opdracht.niveau) } = {}) {
    const controle = [{ b: 'h2', t: 'Check your text', nl: met(nl, 'Controleer je tekst') }, { b: 'vink', naast: true, items: paar(checklist, nl) }];
    return [
      kopVan(opdracht, 'Support'),
      { b: 'h1', t: `Help with: ${opdracht.titel}` },
      ...(uitleg ? [
        { b: 'h2', t: uitleg.kop, nl: met(nl, uitleg.nl) },
        { b: 'p', t: uitleg.uitleg[0], nl: met(nl, uitleg.uitleg[1]) },
        { b: 'tabel', kop: ['Part', 'What you do'], breed: [1, 3.2], rijen: uitleg.opbouw.map(([naam, wat, vertaald]) => [{ t: naam, vet: true }, { t: wat, nl: met(nl, vertaald) }]) },
        { b: 'ul', items: paar(uitleg.regels, nl) }, ...controle, { b: 'pagina' }] : []),
      { b: 'h2', t: 'Plan your text', nl: met(nl, 'Maak een plan. Steekwoorden zijn genoeg.') },
      { b: 'tabel', kop: ['Part', 'Think about', 'Your notes'], breed: [1.05, 1.5, 1.85], hoog: true, rijen: opdracht.steun.plan.map(([naam, vraag, vertaald]) => [{ t: naam, vet: true }, { t: vraag, nl: met(nl, vertaald) }, '']) },
      { b: 'h2', t: 'Words', nl: met(nl, 'Woorden') },
      { b: 'tabel', kop: ['English', 'Dutch', 'English', 'Dutch'], rijen: tweeAanTwee(opdracht.steun.woorden) },
      { b: 'h2', t: 'Sentence starters', nl: met(nl, 'Zo kun je je zinnen beginnen') },
      { b: 'ul', naast: true, items: opdracht.steun.zinnen },
      ...(uitleg ? [] : controle),
    ];
  }

  function model(opdracht, { model: delen }, { nl = metHulp(opdracht.niveau) } = {}) {
    return [
      kopVan(opdracht, 'Model answer'),
      { b: 'h1', t: `Model answer: ${opdracht.titel}` },
      { b: 'p', klein: true, t: nl ? 'Dit is één mogelijke tekst. Een andere tekst kan net zo goed zijn.' : 'This is one possible text. A different text can be just as good.', taal: nl ? 'nl' : 'en' },
      { b: 'brief', delen },
      { b: 'h2', t: 'How does it work?', nl: met(nl, 'Hoe zit de tekst in elkaar?') },
      { b: 'brief', delen, noten: nl ? 'nl' : 'en' },
    ];
  }

  function docent(opdracht, { docent: info }) {
    const N = { taal: 'nl' };
    return [
      { ...kopVan(opdracht, 'Teacher'), docent: true },
      { b: 'h1', t: opdracht.titel },
      { b: 'feiten', rijen: [
        ['Niveau', opdracht.niveau.toUpperCase(), 'nl'],
        ['Soort tekst', soortTekst(opdracht), 'nl'],
        ['Onderwerp', opdracht.thema, 'en'],
        ['Schrijfdoel', opdracht.doel, 'en'],
        ['Lezer', opdracht.publiek, 'en'],
        ['Aantal woorden', telling(opdracht.woorden), 'nl'],
        ['Tijd', `ongeveer ${opdracht.tijd} minuten (schatting)`, 'nl'],
        ['Moeilijkheid', `${MOEILIJK[opdracht.moeilijk]}, binnen niveau ${opdracht.niveau.toUpperCase()}`, 'nl']] },
      { b: 'h2', t: 'Leerdoelen', ...N }, { b: 'ul', items: opdracht.kunnen.map(([, vertaald]) => vertaald), ...N },
      { b: 'h2', t: 'Hier let je op', ...N }, { b: 'ul', items: info.verwacht, ...N },
      { b: 'h2', t: 'Dit gaat vaak mis', ...N }, { b: 'ul', items: info.misvattingen, ...N },
      { b: 'h2', t: 'Ook goed', ...N }, { b: 'ul', items: info.alternatief, ...N },
      { b: 'h2', t: 'Makkelijker of moeilijker maken', ...N },
      { b: 'p', t: `*Makkelijker:* ${info.makkelijker}`, ...N }, { b: 'p', t: `*Moeilijker:* ${info.moeilijker}`, ...N },
      { b: 'h2', t: 'Nabespreken', ...N }, { b: 'p', t: info.nabespreken, ...N },
      ...(opdracht.examen ? [{ b: 'p', klein: true, ...N, t: examenNoot(opdracht) }] : []),
      { b: 'p', klein: true, ...N, t: 'Beoordeel het schrijven, niet de mening van de leerling. Eén tekst bepaalt nog geen ERK-niveau.' },
    ];
  }


  // ---------- De rubric, met plek voor feedback ----------

  function rubric(r, { opdracht, nl = metHulp(r.niveau) } = {}) {
    const stappen = r.stappen.map((punten, i) => ({ punten, i })).filter(({ i }) => r.criteria[0].tekst[i]);
    const vragen = [['What you did well', 'Dit ging goed'], ['What you can improve', 'Dit kan beter'], ['Why this matters', 'Waarom dit belangrijk is'], ['How to improve', 'Zo pak je het aan'], ['Your next step', 'Je volgende stap']];
    return [
      opdracht ? kopVan(opdracht, 'Rubric') : { b: 'boven', niveau: r.niveau, t: 'Writing · Rubric' }, naamregel,
      { b: 'h1', t: r.titel },
      { b: 'p', t: r.uitleg, nl: met(nl, r.uitlegNl) },
      { b: 'tabel', kop: ['', ...stappen.map(({ punten, i }) => `${punten} · ${r.stapnamen[i]}`), 'Points'], breed: [1.35, ...stappen.map(() => 1.9), 0.7], smal: true,
        rijen: r.criteria.map((c) => [{ t: `*${c.naam}*${c.eigen ? ' ¹' : ''}`, nl: met(nl, c.nl) }, ...stappen.map(({ i }) => ({ t: c.tekst[i], nl: met(nl, c.tekstNl[i]) })), `/ ${r.stappen[0]}`]) },
      { b: 'p', t: `*Total:*  ______ / ${r.max}` },
      { b: 'p', klein: true, taal: 'nl', t: `${r.criteria.some((c) => c.eigen) ? '¹ Dit onderdeel is een eigen toevoeging van English Hub. ' : ''}Deze rubric is gemaakt door English Hub en is geen officiële examenschaal.` },
      { b: 'pagina' },
      { b: 'h2', t: 'Feedback', taal: 'en' },
      { b: 'tabel', kop: ['', ''], zonderkop: true, breed: [1, 2.6], hoger: true, rijen: vragen.map(([en, vertaald]) => [{ t: `*${en}*`, nl: met(nl, vertaald) }, '']) },
    ];
  }

  // De tekst van een leerling, om te bewaren of in te leveren
  function eigenTekst(opdracht, { onderwerp, tekst }) {
    return [
      kopVan(opdracht, 'My text'), naamregel,
      { b: 'h1', t: opdracht.titel },
      { b: 'p', klein: true, t: opdracht.taak },
      ...(onderwerp ? [{ b: 'p', t: `*Subject:* ${onderwerp.replace(/\*/g, '')}` }] : []),
      ...tekst.replace(/\*/g, '').split(/\n\s*\n/).map((t) => ({ b: 'p', t: t.trim() })).filter((blok) => blok.t),
    ];
  }

  // Alles bij elkaar, voor de docent
  const samen = (...lijsten) => lijsten.flatMap((lijst, i) => (i ? [{ b: 'pagina' }, ...lijst] : lijst));

  return { handout, leerling, steun, model, docent, rubric, eigenTekst, samen, aanwijzingen };
})();


// ==================== BLOKKEN OP HET SCHERM EN OP PAPIER ====================

// Maakt van een lijst met blokken een stukje pagina
function toonBlokken(blokken) {
  const nl = (tekst) => (tekst ? [maak('span', { class: 'vertaald', lang: 'nl' }, tekst)] : []);
  const inhoudVan = (item, taal = 'en') => (item && typeof item === 'object'
    ? [maak(item.vet ? 'b' : 'span', { lang: item.taal ?? taal }, ...metOpmaak(item.t)), ...nl(item.nl)]
    : [maak('span', { lang: taal }, ...metOpmaak(String(item ?? '')))]);

  const SOORT = {
    boven: (blok) => maak('header', { class: 'boven' },
      maak('span', { class: 'merk' }, maak('img', { src: 'icoon.svg', alt: '', width: 30, height: 30 }), 'English Hub'),
      maak('p', {}, maak('span', { class: 'niveau' }, blok.niveau.toUpperCase()), ' ', maak('span', { lang: 'en' }, blok.t), ...(blok.code ? [maak('b', {}, ` · ${blok.code}`)] : []), ...(blok.docent ? [maak('b', {}, ' · Voor de docent')] : []))),
    naam: () => maak('div', { class: 'naamregel' }, ...['Naam', 'Klas', 'Datum'].map((woord) => maak('span', { class: woord.toLowerCase() }, woord, maak('i')))),
    h1: (blok) => maak('h1', { lang: blok.taal ?? 'en' }, blok.t),
    h2: (blok) => maak('h2', { lang: blok.taal ?? 'en' }, blok.t, ...nl(blok.nl)),
    h3: (blok) => maak('h3', { lang: blok.taal ?? 'en' }, blok.t, ...nl(blok.nl)),
    p: (blok) => maak('p', { class: `${blok.klein ? 'klein' : ''} ${blok.bijeen ? 'bijeen' : ''}`.trim(), lang: blok.taal ?? 'en' }, ...metOpmaak(blok.t), ...nl(blok.nl)),
    ul: (blok) => maak('ul', { class: `punten ${blok.naast ? 'naast' : ''}`.trim() }, ...blok.items.map((item) => maak('li', {}, ...inhoudVan(item, blok.taal)))),
    ol: (blok) => maak('ol', { class: 'genummerdelijst' }, ...blok.items.map((item) => maak('li', {}, ...inhoudVan(item, blok.taal)))),
    vink: (blok) => maak('ul', { class: `vinklijst ${blok.naast ? 'naast' : ''}`.trim() }, ...blok.items.map((item) => maak('li', {}, maak('span', { class: 'hokje' }), maak('div', {}, ...inhoudVan(item, blok.taal))))),
    lijnen: (blok) => maak('div', { class: 'lijnen' }, ...Array.from({ length: blok.n }, () => maak('i'))),
    brief: (blok) => maakBrief(blok.delen, { noten: blok.noten }),
    pagina: () => maak('div', { class: 'paginaeinde' }),
    vak: (blok) => maak('section', { class: 'vak' }, ...(blok.kop ? [maak('h3', { lang: 'en' }, blok.kop)] : []), ...toonBlokken(blok.blokken)),
    feiten: (blok) => maak('dl', { class: 'feiten' }, ...blok.rijen.map(([naam, waarde, taal]) => maak('div', {}, maak('dt', {}, naam), maak('dd', { lang: taal ?? 'nl' }, waarde)))),
    tabel: (blok) => {
      const som = (blok.breed ?? blok.kop.map(() => 1)).reduce((a, b) => a + b, 0);
      return maak('table', { class: ['hoog', 'hoger', 'smal'].filter((naam) => blok[naam]).join(' ') },
        maak('colgroup', {}, ...(blok.breed ?? blok.kop.map(() => 1)).map((deel) => maak('col', { style: `width: ${(100 * deel) / som}%` }))),
        ...(blok.zonderkop ? [] : [maak('thead', {}, maak('tr', {}, ...blok.kop.map((naam) => maak(naam ? 'th' : 'td', naam ? { scope: 'col', lang: blok.taalKop ?? 'en' } : {}, naam))))]),
        maak('tbody', {}, ...blok.rijen.map((rij) => maak('tr', {}, ...rij.map((vak) => maak('td', {}, ...inhoudVan(vak, blok.taal)))))));
    },
  };
  return blokken.map((blok) => SOORT[blok.b](blok));
}
