'use strict';

// Schoolserver: maakt van bestaand lesmateriaal een vaste kopie die je kunt klaarzetten.
//
// Elk onderdeel van English Hub heeft een eigen vorm. Een leestekst ziet er in de JSON anders uit dan
// een grammaticales. Hier krijgen ze allemaal dezelfde vorm. Daardoor werken opslaan, nakijken en de
// overzichten voor alles op precies dezelfde manier.
//
// Een kopie heeft twee delen:
//   inhoud    wat de leerling mag zien: de tekst, de vragen en de keuzes, in een vaste volgorde
//   sleutel   de goede antwoorden, de uitleg en de modeltekst. Die blijven op de server tot de docent ze vrijgeeft.
//
// Verandert de les later op de website? Dan blijft de kopie hetzelfde.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { website } = require('./instellingen');
const { rij, doe } = require('./database');
const { nietGevonden, ongeldig, nieuwId, nu } = require('./hulp');

const Tekstmaker = require('../js/tekstmaker.js');

const lees = (pad) => JSON.parse(fs.readFileSync(path.join(website, pad), 'utf8'));
const LETTERS = 'ABCDEFGH';

// De leesdoelen, met een Engelse naam en een volgende stap
const LEESDOEL = {
  hoofd: ['Main idea', 'Read the title and the first sentence of each paragraph. Then say in one sentence what the text is about.'],
  zoek: ['Finding information', 'Do not read everything. Look quickly for a name, a number or a date.'],
  detail: ['Understanding details', 'Find the right paragraph first. Then read the sentence before and the sentence after it too.'],
  woord: ['Words in context', 'Look at the words around a new word. There is often an example or an opposite.'],
  verwijs: ['Reference words', 'When you see “it”, “they” or “this”, look back at the sentence before.'],
  tussen: ['Reading between the lines', 'The answer is not in the text word for word. Ask yourself: what must be true?'],
  mening: ['Opinion and tone', 'Look for words that show a feeling, such as “unfortunately”, “only” or “at last”.'],
  doel: ['Purpose of a text', 'Ask yourself why the writer says this. Is it an example, a reason or a warning?'],
  opbouw: ['Text structure', 'Look at words such as “but”, “then”, “this” and “others”. They link the sentences.'],
  taal: ['Grammar in a text', 'Read the whole sentence. Which kind of word is missing?'],
};

// Zet een lijst in een andere volgorde. Met hetzelfde woord krijg je altijd dezelfde volgorde (net als in js/schrijfhulp.js).
function hussel(lijst, woord) {
  let getal = 7;
  for (const teken of woord) getal = (getal * 31 + teken.charCodeAt(0)) % 2147483647;
  const uit = [...lijst];
  for (let i = uit.length - 1; i > 0; i--) {
    getal = (getal * 48271) % 2147483647;
    const j = getal % (i + 1);
    [uit[i], uit[j]] = [uit[j], uit[i]];
  }
  return uit;
}

// Kiest delen uit een lijst. Kiest de docent niets, dan krijgt de klas alles.
function kiesNummers(gekozen, aantal) {
  const nummers = Array.isArray(gekozen) && gekozen.length ? [...new Set(gekozen.map(Number))].sort((a, b) => a - b) : Array.from({ length: aantal }, (_, i) => i);
  if (nummers.some((n) => !Number.isInteger(n) || n < 0 || n >= aantal)) throw nietGevonden();
  return nummers;
}

// "Part 1", "Parts 1 and 2" of "Parts 1, 2 and 4"
function noem(woord, nummers, aantal) {
  if (nummers.length === aantal && aantal > 1) return `all ${woord}s`;
  const n = nummers.map((i) => i + 1);
  return n.length === 1 ? `${woord} ${n[0]}` : `${woord}s ${n.slice(0, -1).join(', ')} and ${n.at(-1)}`;
}


// ==================== LEZEN ====================

// Van een leesles, uit de map teksten of uit de tekstgenerator
function vanLeesles(les, gekozen) {
  const nummers = kiesNummers(gekozen, les.delen.length);
  const vragen = [], sleutel = {}, delen = [], teksten = {};
  for (const n of nummers) {
    const deel = les.delen[n];
    const { goed: _1, ...tekst } = les.teksten[deel.tekst];
    teksten[deel.tekst] = tekst;
    delen.push({ kop: deel.kop.replace(/^Part \d+ · /, ''), opdracht: deel.opdracht, tip: deel.tip, tekst: deel.tekst, gaten: ['gaten', 'zinnen'].includes(deel.soort), ...(deel.zinnen && { zinnen: deel.zinnen }) });
    deel.vragen.forEach((v, i) => {
      const id = `${vragen.length + 1}`;
      const vraag = { id, deel: delen.length - 1, ...(v.vraag && { vraag: v.vraag }) };
      const antwoord = { goed: v.goed, uitleg: v.uitleg, doel: LEESDOEL[v.kan]?.[0] ?? 'Understanding details', punten: deel.punt };
      const opties = { kies: v.opties, waar: ['True', 'False'], zinnen: deel.zinnen, gaten: v.opties ?? deel.bank, letters: deel.soort === 'letters' ? LETTERS.slice(0, deel.letters ?? 3).split('') : null }[deel.soort];
      if (opties) {
        Object.assign(vraag, { type: 'kies', opties });
        if (deel.soort === 'kies' || deel.soort === 'zinnen') vraag.letters = true;
        if (deel.soort === 'letters') vraag.stijl = 'letters';
        antwoord.toon = deel.soort === 'letters' ? opties[v.goed] : `${vraag.letters ? `${LETTERS[v.goed]} · ` : ''}${opties[v.goed]}`;
      } else {
        vraag.type = 'typ';
        Object.assign(antwoord, { regels: 'kaal', toon: v.goed.slice(0, 4).join(' / ') });
      }
      if (['gaten', 'zinnen'].includes(deel.soort)) vraag.gat = i + 1;
      vragen.push(vraag);
      sleutel[id] = antwoord;
    });
  }
  return {
    soort: 'vragen', niveau: les.niveau.toUpperCase(),
    inhoud: { vorm: 'lezen', taal: ['a1', 'a2'].includes(les.niveau) ? 'nl' : 'en', uitlegtaal: les.niveau === 'b2' ? 'en' : 'nl', titel: les.titel, teksten, delen, vragen },
    sleutel: { vragen: sleutel }, delen: noem('part', nummers, les.delen.length),
  };
}

function lezen({ thema: pad, niveau, delen }) {
  const overzicht = lees('teksten/overzicht.json');
  const thema = overzicht.themas.find((t) => `${t.land}/${t.id}` === pad);
  if (!thema?.lessen?.[niveau]) throw nietGevonden();
  const uit = vanLeesles(lees(`teksten/${thema.land}/${thema.id}/${niveau}.json`), delen);
  uit.inhoud.fotos = Object.fromEntries(Object.values(uit.inhoud.teksten).filter((t) => t.foto).map((t) => [t.foto, overzicht.fotos[t.foto]]));
  return { ...uit, titel: thema.titel, ondertitel: `${uit.inhoud.titel} · ${uit.delen}` };
}

function gemaakteTekst({ code, delen }) {
  const gelezen = Tekstmaker.leesCode(code);
  if (!gelezen) throw ongeldig('This text code is not correct.', 'Deze tekstcode klopt niet.');
  let gemaakt;
  try { gemaakt = Tekstmaker.maakLes(lees(`teksten/generator/${gelezen.niveau}.json`), gelezen); } catch { throw ongeldig('There is no text for this code.', 'Bij deze code hoort geen tekst.'); }
  const uit = vanLeesles(gemaakt.les, delen);
  return { ...uit, titel: gemaakt.les.titel, ondertitel: `Generated text ${gemaakt.code} · ${uit.delen}` };
}


// ==================== GRAMMATICA ====================

// Een woord zoals het op de lege plek komt. Aan het begin van een zin met een hoofdletter.
const metHoofdletter = (woord) => woord[0].toUpperCase() + woord.slice(1);
const opDePlek = (zin, woord) => (/(^|[.!?:] |\n)"?___/.test(zin) ? metHoofdletter(woord) : woord);

// Zet één grammaticavraag om. Geeft de vraag terug voor de leerling, en het antwoord dat op de server blijft.
function zetOm({ id, deel, soort, v, opties, vertalingVooraf, woordUitleg, algemeen, doel }) {
  const vraag = {
    id, deel,
    ...(v.tekst && { verhaal: v.tekst }), ...(v.opdracht && { opdracht: v.opdracht }),
    ...((v.van || v.ervoor) && { ervoor: [v.van, v.ervoor].filter(Boolean).join('\n') }),
    ...(vertalingVooraf && { nl: v.vertaling }),
    ...(v.woord && { woord: v.woord, woordUitleg: woordUitleg ?? 'Gebruik dit woord' }),
  };
  const uitleg = [v.waarom, ...(vertalingVooraf ? [] : [`In het Nederlands: ${v.vertaling}`])];
  const antwoord = { uitleg, doel, punten: 1, toon: v.antwoord };
  if (soort === 'kiezen') {
    Object.assign(vraag, { type: 'kies', zin: v.zin, opties });
    Object.assign(antwoord, { goed: opties.indexOf(v.antwoord), bijFout: opties.map((optie) => v.fout?.[optie] ?? '') });
  } else if (soort === 'zin-kiezen') {
    const regels = v.zin.split('\n'), laatste = regels.pop();
    const heel = (woord) => laatste.replaceAll('*', '').replace('___', () => opDePlek(laatste, woord));
    Object.assign(vraag, { type: 'kies', opties: opties.map(heel), ...(regels.length && { ervoor: regels.join('\n') }) });
    Object.assign(antwoord, { goed: opties.indexOf(v.antwoord), bijFout: opties.map((optie) => v.fout?.[optie] ?? ''), toon: heel(v.antwoord) });
  } else if (soort === 'fout-zoeken') {
    const isTekst = (regel) => regel.includes('"') && !regel.includes('___');
    let teller = 0, goed;
    vraag.type = 'woord';
    vraag.regels = v.zin.replaceAll('*', '').split('\n').map((regel) => (isTekst(regel) ? { tekst: regel } : { woorden: regel.split(' ').map((stuk) => {
      if (stuk.endsWith(':')) return { t: stuk };
      if (stuk.includes('___')) goed = teller;
      return { t: stuk.replace('___', () => opDePlek(v.zin, v.foutWoord)), n: teller++ };
    }) }));
    Object.assign(antwoord, { goed, toon: `${v.foutWoord} → ${v.antwoord}`, bijFout: v.tip ?? algemeen.tip });
  } else if (soort === 'ordenen') {
    Object.assign(vraag, { type: 'orden', woorden: v.woorden, nodig: v.woorden.length - (v.over ? 1 : 0), einde: v.antwoord.slice(-1) });
    Object.assign(antwoord, { goed: [v.antwoord, ...(v.ookGoed ?? [])], regels: 'orden', bijFout: v.fout ?? {} });
  } else if (soort === 'typen') {
    Object.assign(vraag, { type: 'typ', zin: v.zin, ...(v.foutWoord && { foutWoord: opDePlek(v.zin, v.foutWoord) }) });
    const goed = [v.antwoord, ...(Array.isArray(v.ookGoed) ? v.ookGoed : Object.keys(v.ookGoed ?? {}))];
    const vasteFouten = Object.fromEntries(Object.entries(algemeen.fout).filter(([woord]) => !goed.includes(woord)));   // bij een andere vraag kan dit woord fout zijn
    Object.assign(antwoord, { goed, regels: 'woord', bijFout: { ...vasteFouten, ...v.fout } });
  } else if (soort === 'zin-typen') {
    Object.assign(vraag, { type: 'typ', lang: true });
    Object.assign(antwoord, { goed: [v.antwoord, ...(v.ookGoed ?? [])], regels: 'zin', van: v.van, bijFout: v.fout ?? {} });
  } else throw new Error(`Onbekende soort: ${soort}`);
  return { vraag, antwoord };
}

// Zoekt een grammaticales in het overzicht
function zoekLes(code) {
  for (const niveau of lees('lessen/overzicht.json')) for (const groep of niveau.groepen) for (const les of groep.lessen) if (`${niveau.map}/${les.id}` === code) return { les, niveau };
  throw nietGevonden();
}
const niveaunaam = (niveau) => (niveau.id === 'a1' ? 'A1' : niveau.naam);

function grammatica({ les: code, oefening: nummer, slides }) {
  const plaats = zoekLes(code);
  const les = lees(`lessen/${code}.json`);
  const oefening = les.oefeningen[Number(nummer)];
  if (!oefening) throw nietGevonden();
  const metTeksten = (deel) => (typeof deel === 'number' ? les.teksten[deel] : Array.isArray(deel) ? deel.map(metTeksten) : deel && typeof deel === 'object' ? Object.fromEntries(Object.entries(deel).map(([k, w]) => [k, metTeksten(w)])) : deel);
  const algemeen = metTeksten({ fout: oefening.fout ?? {}, tip: oefening.tip ?? '' });

  const nummers = kiesNummers(Array.isArray(slides) && slides.length ? slides : [0], oefening.slides.length);
  const vragen = [], sleutel = {}, delen = [];
  for (const n of nummers) {
    const slide = metTeksten(oefening.slides[n]);
    delen.push({ kop: oefening.titel, opdracht: slide.opdracht });
    for (const v of slide.vragen) {
      const id = `${vragen.length + 1}`;
      const vertalingVooraf = v.vertalingVooraf ?? slide.vertalingVooraf ?? (!v.van && (oefening.vertalingVooraf ?? oefening.type === 'ordenen'));
      const { vraag, antwoord } = zetOm({ id, deel: delen.length - 1, soort: slide.soort, v, opties: v.opties ?? oefening.opties, vertalingVooraf, woordUitleg: oefening.woordUitleg, algemeen, doel: les.titel });
      vragen.push(vraag);
      sleutel[id] = antwoord;
    }
  }
  return {
    soort: 'vragen', niveau: niveaunaam(plaats.niveau), titel: les.titel,
    ondertitel: `Exercise ${Number(nummer) + 1} · ${noem('slide', nummers, oefening.slides.length)}`,
    inhoud: { vorm: 'grammatica', taal: 'nl', uitlegtaal: 'nl', titel: les.titel, hulp: `les.html?les=${code}#uitleg`, delen, vragen },
    sleutel: { vragen: sleutel },
  };
}


// Een werkblad uit de generator. De code bepaalt welke zinnen erop staan, precies zoals op papier.
// Alleen de gewone oefeningen kunnen digitaal. Een puzzel of een spel blijft een werkblad voor op papier.
const DIGITAAL = { mix: 'Mixed practice', kies: 'Choose the right answer', 'vul-in': 'Fill in', 'zinnen-bouwen': 'Build sentences', 'zoek-de-fout': 'Find the mistake' };
const FOUTOPDRACHT = 'Eén woord is fout. Klik op dat woord.';
const STUKOPDRACHT = 'Kies het stukje dat in de zin past.';
let bladmaker;
function werkblad({ les: code, soort, code: bladcode }) {
  const { les, niveau } = zoekLes(code);
  if (!Object.hasOwn(DIGITAAL, soort)) throw ongeldig('This worksheet is for paper. Choose another kind of worksheet.', 'Dit werkblad is voor op papier. Kies een andere soort werkblad.');
  bladmaker ??= vm.runInNewContext(`${['puzzels', 'werkbladmaker'].map((naam) => fs.readFileSync(path.join(website, `js/${naam}.js`), 'utf8')).join('\n')}\n;Werkbladmaker`);
  const gelezen = bladmaker.leesCode(String(bladcode));
  if (!gelezen) throw ongeldig('This worksheet code is not correct. A code looks like this: B7K4R2M9-3', 'Deze werkbladcode klopt niet. Een code ziet er zo uit: B7K4R2M9-3');
  const netjes = bladmaker.maakCode(gelezen.basis, gelezen.nummer, gelezen.ruimte);
  let groepen;
  try { groepen = JSON.parse(JSON.stringify(bladmaker.maakWerkblad({ les: { ...les, code, niveau, nummer: 1 }, data: lees(`lessen/${code}.json`), id: soort, code: netjes }).vragen)); } catch { throw ongeldig('There is no worksheet for this code.', 'Bij deze code hoort geen werkblad.'); }
  const vragen = [], sleutel = {}, delen = [];
  // Is het foute stukje langer dan één woord? Dan zou je op het scherm meteen zien welk stukje fout is. Die zinnen worden een keuzevraag.
  const fouten = groepen['fout-zoeken'] ?? [], lang = (v) => v.opties && v.foutWoord.includes(' ');
  const reeksen = [...Object.entries(groepen).filter(([vorm]) => vorm !== 'fout-zoeken').map(([vorm, lijst]) => [vorm, lijst, lijst[0]?.scherm.opdracht]), ['fout-zoeken', fouten.filter((v) => !lang(v)), FOUTOPDRACHT], ['kiezen', fouten.filter(lang), STUKOPDRACHT]];
  for (const [vorm, lijst, opdracht] of reeksen) {
    if (!lijst.length) continue;
    delen.push({ kop: DIGITAAL[soort], opdracht });
    const zelfde = new Set(lijst.map((v) => [...(v.opties ?? [])].sort().join('|'))).size === 1;   // steeds am, is en are? Dan blijven ze op dezelfde plek staan
    for (const v of lijst) {
      const id = `${vragen.length + 1}`;
      const opties = !v.opties ? undefined : zelfde && vorm === 'kiezen' ? lijst[0].opties : hussel(v.opties, `${v.zin}${netjes}`);   // de zin telt mee, zodat het goede antwoord steeds op een andere plek staat
      // De uitleg bij een fout antwoord noemt soms een naam die op dit werkblad is geruild. Daarom geven we hier alleen de gewone uitleg.
      const { vraag, antwoord } = zetOm({ id, deel: delen.length - 1, soort: vorm, v: { ...v, fout: undefined, tip: '' }, opties, vertalingVooraf: vorm !== 'kiezen' && vorm !== 'zin-kiezen' ? true : v.eerstNl, woordUitleg: v.scherm.woordUitleg, algemeen: { fout: {}, tip: '' }, doel: les.titel });
      vragen.push(vraag);
      sleutel[id] = antwoord;
    }
  }
  return {
    soort: 'vragen', niveau: niveaunaam(niveau), titel: les.titel, ondertitel: `Worksheet ${netjes} · ${DIGITAAL[soort]}`,
    inhoud: { vorm: 'grammatica', taal: 'nl', uitlegtaal: 'nl', titel: les.titel, hulp: `les.html?les=${code}#uitleg`, delen, vragen },
    sleutel: { vragen: sleutel },
  };
}


// ==================== SCHRIJVEN: OEFENEN ====================

const NIVEAUCODE = /^(a1|a2|b1|b2)-(formeel|semiformeel|informeel|uitdaging)$/;
const setsVan = (les) => les.sets.flatMap((set) => set.onderdelen.map((onderdeel) => ({ set, onderdeel })));

function schrijfoefening({ les: id, onderdeel: nummer }) {
  const [, niveau, soort] = String(id).match(NIVEAUCODE) ?? [];
  if (!niveau || !fs.existsSync(path.join(website, `schrijven/${niveau}/${soort}.json`))) throw nietGevonden();
  const les = lees(`schrijven/${niveau}/${soort}.json`);
  const { set, onderdeel: oef } = setsVan(les)[Number(nummer)] ?? {};
  if (!oef) throw nietGevonden();
  const basis = { niveau: niveau.toUpperCase(), titel: les.titel };
  const brief = les.brief.delen.map(({ s, t }) => ({ s, t }));

  // Een alinea of een brief in stappen: dat is open werk voor de docent
  if (['herschrijf', 'alinea', 'begeleid'].includes(oef.soort)) {
    const wat = { herschrijf: 'Rewrite the sentences', alinea: 'Write a paragraph', begeleid: 'Write a letter, step by step' }[oef.soort];
    const inhoud = {
      vorm: 'schrijven', taal: ['a1', 'a2'].includes(niveau) ? 'nl' : 'en', titel: les.titel, situatie: oef.situatie ?? '', situatieNl: oef.situatieNl ?? '',
      taak: oef.opdracht, taakNl: oef.opdrachtNl, woorden: oef.woorden ?? null, onderwerp: false, controle: null,
      punten: oef.soort === 'herschrijf' ? oef.vragen.map((v) => [v.zin, '']) : oef.soort === 'alinea' ? oef.notities.map((n) => [n, '']) : [],
      steun: oef.soort === 'herschrijf' ? null : {
        woorden: [], zinnen: oef.soort === 'alinea' ? oef.begin : oef.stappen.flatMap((s) => s.begin ?? []),
        plan: oef.soort === 'begeleid' ? oef.stappen.map((s) => [s.naam, s.vraag, s.nl ?? '']) : [],
      },
    };
    const model = oef.soort === 'herschrijf' ? oef.vragen.map((v, i) => ({ s: 'alinea', t: `${i + 1}. ${v.vb[0]}` })) : oef.soort === 'alinea' ? [{ s: 'alinea', t: oef.vb }] : oef.stappen.map((s) => ({ s: 'alinea', t: s.vb }));
    return { ...basis, soort: 'schrijven', ondertitel: wat, inhoud, sleutel: { model, doel: les.titel } };
  }

  const vragen = [], sleutel = {};
  const deel = { kop: set.kop, opdracht: oef.opdracht, opdrachtNl: oef.opdrachtNl, ...(oef.tip && { tip: oef.tip }) };
  const zet = (vraag, antwoord) => {
    const vraagId = `${vragen.length + 1}`;
    vragen.push({ id: vraagId, deel: 0, ...vraag });
    sleutel[vraagId] = { punten: 1, doel: les.titel, ...antwoord };
  };
  if (oef.soort === 'label') oef.vragen.forEach(([zin, juist, uitleg]) => zet({ type: 'kies', vraag: zin, opties: oef.labels }, { goed: juist, uitleg, toon: oef.labels[juist] }));
  if (oef.soort === 'kies') oef.vragen.forEach(([vraag, goed, goedUitleg, ...fout]) => {
    const opties = hussel([[goed, goedUitleg], ...fout], `${les.id}${vraag}`);
    const juist = opties.findIndex(([optie]) => optie === goed);
    zet({ type: 'kies', vraag, opties: opties.map(([optie]) => optie), letters: true }, { goed: juist, uitleg: opties.map(([, uitleg]) => uitleg), toon: `${LETTERS[juist]} · ${goed}` });
  });
  if (oef.soort === 'gaten') oef.vragen.forEach(([opties, uitleg], i) => {
    const volgorde = hussel(opties, `${les.id}${opties[0]}${i + 1}`);
    zet({ type: 'kies', gat: i + 1, opties: volgorde }, { goed: volgorde.indexOf(opties[0]), uitleg, toon: opties[0] });
  });
  if (oef.soort === 'koppel') {
    const zinnen = hussel(oef.vragen.map(([, zin]) => zin), `${les.id}koppel`);
    oef.vragen.forEach(([situatie, zin]) => zet({ type: 'kies', vraag: situatie, opties: zinnen, letters: true }, { goed: zinnen.indexOf(zin), uitleg: '', toon: `${LETTERS[zinnen.indexOf(zin)]} · ${zin}` }));
  }
  if (oef.soort === 'verbeter') oef.vragen.forEach(([zin, goede, uitleg]) => {
    const [, voor, fout, na] = zin.match(/^(.*?)\[\[(.*?)\]\](.*)$/s);
    zet({ type: 'typ', zin: `${voor}___${na}`, foutWoord: fout }, { goed: [...goede, ...goede.map((goed) => voor + goed + na)], regels: 'kaal', uitleg, toon: goede.slice(0, 3).join(' / ') });
  });
  if (oef.soort === 'volgorde') {
    const start = hussel(oef.items.map((_, i) => i), les.id);
    const naarStart = (rijtje) => rijtje.map((n) => start.indexOf(n));
    zet({ type: 'volgorde', stukken: start.map((n) => oef.items[n]) }, { goed: [oef.items.map((_, i) => i), ...(oef.ook ?? [])].map(naarStart), regels: 'volgorde', punten: oef.items.length, uitleg: oef.uitleg, toon: oef.items.join('\n') });
  }
  if (!vragen.length) throw nietGevonden();
  return {
    ...basis, soort: 'vragen', ondertitel: oef.opdracht.replace(/[.?!]$/, ''),
    inhoud: { vorm: 'schrijfoefening', taal: 'en', uitlegtaal: ['a1', 'a2'].includes(niveau) ? 'nl' : 'en', titel: les.titel, delen: [deel], vragen,
      ...(oef.soort === 'gaten' && { gatentekst: oef.tekst }), ...(oef.brief && { brief, situatie: les.brief.situatie }) },
    sleutel: { vragen: sleutel },
  };
}


// ==================== SCHRIJVEN: EEN HELE OPDRACHT ====================

const VORM = { letter: 'letter', email: 'email', article: 'article', story: 'story', essay: 'essay', report: 'report', review: 'review' };
const TOON = { formeel: 'Formal', semiformeel: 'Semi-formal', informeel: 'Informal' };

// De schrijfaanwijzingen, zoals "Start with the date". Die staan al in js/schrijfbladen.js, dus die gebruiken we ook hier.
let aanwijzingen;
function maakAanwijzingen(opdracht) {
  aanwijzingen ??= vm.runInNewContext(`${['schrijfhulp', 'schrijfbladen'].map((naam) => fs.readFileSync(path.join(website, `js/${naam}.js`), 'utf8')).join('\n')}\n;Schrijfbladen.aanwijzingen`);
  return JSON.parse(JSON.stringify(aanwijzingen(opdracht, true).map(({ t, nl }) => [t, nl ?? ''])));
}

function schrijfopdracht({ opdracht: id, kader, controle }) {
  const niveau = String(id).slice(0, 2).toLowerCase();
  if (!/^(a1|a2|b1|b2)$/.test(niveau)) throw nietGevonden();
  const opdracht = lees(`schrijven/${niveau}/opdrachten.json`).find((o) => o.id === id);
  if (!opdracht) throw nietGevonden();
  const { model, docent } = lees(`schrijven/${niveau}/modelbrieven.json`)[id] ?? {};
  const volleRubric = lees(`schrijven/${niveau}/rubric.json`);
  const examen = opdracht.soort === 'examen';
  const criteria = examen ? volleRubric.criteria.filter((c) => !c.eigen) : volleRubric.criteria;
  const naam = examen ? metHoofdletter(VORM[opdracht.vorm]) : `${TOON[opdracht.soort]} ${VORM[opdracht.vorm]}`;
  return {
    soort: 'schrijven', niveau: niveau.toUpperCase(), titel: naam, ondertitel: `${opdracht.titel}${kader ? ' · with writing frame' : ''}`,
    inhoud: {
      vorm: 'schrijven', taal: ['a1', 'a2'].includes(niveau) ? 'nl' : 'en', titel: opdracht.titel, id: opdracht.id,
      situatie: opdracht.situatie, situatieNl: opdracht.situatieNl, taak: opdracht.taak, taakNl: opdracht.taakNl, punten: opdracht.punten, aanwijzingen: maakAanwijzingen(opdracht),
      woorden: opdracht.woorden, onderwerp: opdracht.vorm === 'email' && !examen, ...(opdracht.bron && { bron: opdracht.bron }),
      steun: kader ? opdracht.steun : null, controle: controle ? opdracht.controle : null,
      ...(examen && { examen: opdracht.examen }),
      rubric: { ...volleRubric, criteria, max: criteria.length * volleRubric.stappen[0] },
    },
    sleutel: { model, docent, doel: naam },
  };
}


// ==================== DE VASTE KOPIE ====================

const MAKERS = { reading: lezen, text: gemaakteTekst, grammar: grammatica, worksheet: werkblad, 'writing-practice': schrijfoefening, writing: schrijfopdracht, library: (bron) => require('./admin/bibliotheek').materiaalVan(bron) };
const VAARDIGHEID = { reading: 'Reading', text: 'Reading', grammar: 'Grammar', worksheet: 'Grammar', 'writing-practice': 'Writing', writing: 'Writing', library: 'Library' };

// Alleen de gegevens die we kennen gaan mee. Zo kan niemand een vreemd bestand opvragen.
const VELDEN = { reading: ['thema', 'niveau', 'delen'], text: ['code', 'delen'], grammar: ['les', 'oefening', 'slides'], worksheet: ['les', 'soort', 'code'], 'writing-practice': ['les', 'onderdeel'], writing: ['opdracht', 'kader', 'controle'], library: ['versie'] };

function maak(bron) {
  const maker = MAKERS[bron?.module];
  if (!maker) throw ongeldig('Choose an exercise first.', 'Kies eerst een oefening.');
  const netjes = { module: bron.module, ...Object.fromEntries(VELDEN[bron.module].filter((v) => bron[v] !== undefined).map((v) => [v, bron[v]])) };
  const uit = maker(netjes);
  const vragen = uit.inhoud.vragen ?? [];
  const punten = uit.soort === 'vragen' ? vragen.reduce((som, v) => som + uit.sleutel.vragen[v.id].punten, 0) : uit.inhoud.rubric?.max ?? 0;
  return { soort: uit.soort, module: bron.module, titel: uit.titel, ondertitel: uit.ondertitel, niveau: uit.niveau, bron: netjes, inhoud: uit.inhoud, sleutel: uit.sleutel, aantal: vragen.length, punten };
}

const afdruk = (m) => crypto.createHash('sha256').update(JSON.stringify([m.module, m.titel, m.ondertitel, m.inhoud, m.sleutel])).digest('hex');

// Bewaart de kopie. Bestaat precies dezelfde kopie al? Dan gebruiken we die.
function bewaar(bron) {
  const m = maak(bron);
  const vingerafdruk = afdruk(m);
  const oud = rij('SELECT id FROM materiaal WHERE vingerafdruk = ?', vingerafdruk);
  if (oud) return oud.id;
  const id = nieuwId();
  doe(`INSERT INTO materiaal (id, vingerafdruk, soort, module, titel, ondertitel, niveau, bron, inhoud, sleutel, aantal, punten, gemaakt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, vingerafdruk, m.soort, m.module, m.titel, m.ondertitel, m.niveau, JSON.stringify(m.bron), JSON.stringify(m.inhoud), JSON.stringify(m.sleutel), m.aantal, m.punten, nu());
  return id;
}

function haal(id) {
  const m = rij('SELECT * FROM materiaal WHERE id = ?', id);
  if (!m) throw nietGevonden();
  return { ...m, bron: JSON.parse(m.bron), inhoud: JSON.parse(m.inhoud), sleutel: JSON.parse(m.sleutel) };
}

// Mag een docent dit klaarzetten? Of mag een leerling hiermee zelf oefenen? De regels staan in admin/toegangsregels.js.
function eisToegang(ik, bron) {
  const Bibliotheek = require('./admin/bibliotheek'), Regels = require('./admin/toegangsregels'), leerling = ik.rol === 'leerling';
  if (bron.module === 'library') return leerling ? Bibliotheek.eisOefenen(ik, bron.versie) : Bibliotheek.eisPakket(ik, bron.versie);
  const sleutel = Regels.vanBron(bron, leerling);
  if (sleutel) Regels.eis(ik, sleutel);
}

// Is de les op de website veranderd sinds deze kopie is gemaakt?
function isVeranderd(materiaal) {
  try { return afdruk(maak(materiaal.bron)) !== materiaal.vingerafdruk; } catch { return false; }
}

// Wat kan een docent kiezen bij deze les? Dit vult het keuzevenster.
function keuzes({ module, id, niveau }) {
  if (module === 'grammar') {
    if (!/^(pre-a1|a2|b1|b2)\/[a-z0-9-]+$/.test(id) || !fs.existsSync(path.join(website, `lessen/${id}.json`))) throw nietGevonden();
    return { oefeningen: lees(`lessen/${id}.json`).oefeningen.map((o) => ({ titel: o.titel.replace(/[*~^]/g, ''), moeilijk: o.moeilijk, slides: o.slides.map((s) => s.vragen.length) })) };
  }
  if (module === 'worksheet') {
    const [map, les, soort, code] = String(id).split('/');
    const blad = werkblad({ les: `${map}/${les}`, soort, code });
    return { titel: blad.titel, ondertitel: blad.ondertitel, vragen: blad.inhoud.vragen.length };
  }
  if (module === 'reading' || module === 'text') {
    let les;
    if (module === 'text') {
      const gelezen = Tekstmaker.leesCode(id);
      if (!gelezen) throw ongeldig('This text code is not correct. A code looks like this: A2-R1-7KQ2M9', 'Deze tekstcode klopt niet. Een code ziet er zo uit: A2-R1-7KQ2M9');
      try { ({ les } = Tekstmaker.maakLes(lees(`teksten/generator/${gelezen.niveau}.json`), gelezen)); } catch { throw ongeldig('There is no text for this code.', 'Bij deze code hoort geen tekst.'); }
    } else {
      const thema = lees('teksten/overzicht.json').themas.find((t) => `${t.land}/${t.id}` === id);
      if (!thema?.lessen?.[niveau]) throw nietGevonden();
      les = lees(`teksten/${thema.land}/${thema.id}/${niveau}.json`);
    }
    return { titel: les.titel, delen: les.delen.map((d) => ({ kop: d.kop.replace(/^Part \d+ · /, ''), vragen: d.vragen.length })) };
  }
  if (module === 'writing-practice') {
    const [, n, soort] = String(id).match(NIVEAUCODE) ?? [];
    if (!n || !fs.existsSync(path.join(website, `schrijven/${n}/${soort}.json`))) throw nietGevonden();
    return { onderdelen: setsVan(lees(`schrijven/${n}/${soort}.json`)).map(({ set, onderdeel }) => ({ stap: set.fase, kop: set.kop, opdracht: onderdeel.opdracht, vragen: onderdeel.soort === 'volgorde' ? 1 : ['herschrijf', 'alinea', 'begeleid'].includes(onderdeel.soort) ? 0 : onderdeel.vragen.length })) };
  }
  throw nietGevonden();
}

module.exports = { maak, bewaar, haal, eisToegang, isVeranderd, keuzes, VAARDIGHEID, LEESDOEL };
