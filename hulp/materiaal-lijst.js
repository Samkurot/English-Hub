'use strict';

// English Hub: maakt de lijst met al het materiaal, materiaal.json.
//
// Starten:   node hulp/materiaal-lijst.js            maakt de lijst opnieuw
//            node hulp/materiaal-lijst.js controle   kijkt alleen of de lijst nog klopt
//
// De homepage, het zoeken, de overzichten en de lespagina's gebruiken allemaal deze ene lijst.
// Heb je een les toegevoegd of veranderd? Start dit bestand dan een keer. Meer hoef je niet te doen.
//
// Dit programma leest de overzichten die er al waren: lessen, teksten, schrijven, luisteren, taaldorp, isk en vocational.
// Starters, invallessen, projecten en andere activiteiten staan elk in een eigen bestand in de map activiteiten.
// Hoe je daar iets toevoegt, staat in hulp/activiteit-toevoegen.md.
// Je eigen bestanden staan in eigen/lijst.json. Hoe dat werkt, staat in hulp/materiaal-toevoegen.md.
// Het verzint niets. Staat er geen lestijd of werkvorm bij een les? Dan komt die ook niet in de lijst.
// Antwoorden en transcripten staan er nooit in. Er staat alleen dat ze er zijn, en waar.
//
// Zo ziet één regel eruit. Wat niet bekend is, ontbreekt:
//   id          het vaste nummer van het materiaal, zoals reading/uk/windrush-day/a2. Verander dit nooit.
//   soort       grammar, reading, writing, opdracht, listening, taaldorp, isk, vocational, los, eigen of tool,
//               of een activiteit: starter, les, inval, spel, project, land, film, examen, woorden, literatuur
//   titel, nl   de Engelse titel en de Nederlandse naam
//   zin         één zin over de taak
//   onderdeel   grammar, reading, listening, writing, speaking of vocabulary. Het kunnen er meer zijn.
//   niveaus     Pre-A1, A1, A2, B1, B2, C1 of C2
//   onderwerpen de grammatica-onderwerpen uit js/onderwerpen.js
//   minuten     hoe lang de les of de opdracht duurt. Zijn er twee vormen? Dan staan er twee getallen.
//   werkvormen  individueel, tweetallen, groepjes of klassikaal
//   doelgroepen isk, vmbo, vmbo-bb of vmbo-kb: alleen als het bij de les staat
//   leerjaren   1 tot en met 6: alleen als het bij de les staat
//   printer     "nee": het kan zonder printer. "ja": je moet printen. Staat het er niet? Dan weten we het niet.
//   apparaat    "nee": leerlingen hebben geen laptop of telefoon nodig. "ja": wel.
//   steun       true: je kunt kiezen voor extra steun of verdieping
//   punten      hoeveel punten je kunt halen. Dan kan Grade Studio er een cijfer van maken.
//   themas      waar het over gaat, zoals "sociale media"
//   feiten      korte feiten voor op de kaart, zoals "224 woorden"
//   delen       wat erbij hoort: [soort, naam, adres]
//   familie     dezelfde les op een ander niveau heeft dezelfde familie
//   zoek        extra woorden waarop je het kunt vinden
//   adres       de bestaande pagina van deze les
//   sinds       op welke dag het erbij kwam

const fs = require('node:fs');
const path = require('node:path');
const { GRAMMATICA } = require('../js/onderwerpen.js');
const Blad = require('../js/blad.js');

const WEBSITE = path.join(__dirname, '..');
const BESTAND = path.join(WEBSITE, 'materiaal.json');
const lees = (bestand) => JSON.parse(fs.readFileSync(path.join(WEBSITE, bestand), 'utf8'));
const kaal = (tekst) => tekst.replace(/[*~^]/g, '');
const Hoofd = (tekst) => tekst.replace(/^./, (letter) => letter.toUpperCase());
const NIVEAUNAAM = { 'pre-a1': 'Pre-A1', a1: 'A1', a2: 'A2', b1: 'B1', b2: 'B2', c1: 'C1', c2: 'C2' };


// ==================== GRAMMATICA ====================

// "Na deze les kun je zeggen dat iets gebeurd is." wordt "Leerdoel: zeggen dat iets gebeurd is."
function leerdoel(doel) {
  const [eerste] = kaal(doel).split(/(?<=\.)\s/), m = eerste.match(/^Na deze les (kun je|weet je|ken je) (.+)$/);
  if (!m) return `Leerdoel: ${eerste}`;
  return { 'kun je': `Leerdoel: ${m[2]}`, 'weet je': `Leerdoel: weten ${m[2]}`, 'ken je': `Leerdoel: ${m[2].replace(/\.$/, '')} kennen.` }[m[1]];
}

function grammatica() {
  return lees('lessen/overzicht.json').flatMap((niveau) => {
    let nr = 0; const aantal = niveau.groepen.reduce((som, g) => som + g.lessen.length, 0);
    return niveau.groepen.flatMap((groep) => groep.lessen.map((les) => {
      nr += 1;
      const code = `${niveau.map}/${les.id}`, onderwerpen = GRAMMATICA.filter((o) => o.lessen.includes(les.id)), map = `${niveau.id}/${les.id}`;
      return {
        id: `grammar/${map}`, soort: 'grammar', titel: les.titel, nl: les.nl, zin: leerdoel(lees(`lessen/${code}.json`).doel), voorbeeld: les.voorbeeld,
        onderdeel: ['grammar'], niveaus: [niveau.naam], onderwerpen: onderwerpen.map((o) => o.id),
        // Dit staat op de werkbladen zelf: het bordspel is voor 2 tot 4 leerlingen, de bingo voor de hele klas
        werkvormen: ['groepjes', 'klassikaal'], printer: 'nee', apparaat: 'nee',   // met de PowerPoint of het digibord kan de les zonder papier
        feiten: [`les ${nr} van ${aantal}`, 'uitleg en oefeningen'],
        delen: [['werkblad', '15 werkbladen', `werkbladen/${map}/alle-werkbladen.pdf`], ['presentatie', 'PowerPoint', `powerpoints/${map}.pptx`], ['antwoorden', 'Antwoorden', `werkbladen/${map}/alle-werkbladen.pdf`]],
        plek: [groep.id, groep.kop, groep.nl], zoek: 'grammatica bordspel bingo woordzoeker kruiswoordpuzzel domino doolhof', adres: `les.html?les=${code}`,
      };
    }));
  });
}


// ==================== READING ====================

const VRAAGSOORT = { kies: 'multiple choice', waar: 'true or false', gaten: 'gap fill', letters: 'matching', typ: 'open vragen', zinnen: 'missing sentences' };
const uniek = (lijst) => [...new Set(lijst)];

function reading() {
  const { themas, landen } = lees('teksten/overzicht.json');
  return themas.filter((t) => t.lessen).flatMap((thema) => Object.entries(thema.lessen).map(([niveau, les]) => {
    const code = `${thema.land}/${thema.id}`, map = `teksten/${code}/${niveau}`, inhoud = lees(`${map}.json`), land = landen.find((l) => l.id === thema.land);
    return {
      id: `reading/${code}/${niveau}`, soort: 'reading', titel: les.titel, nl: thema.titel, zin: thema.nl, onderdeel: ['reading'], niveaus: [NIVEAUNAAM[niveau]],
      feiten: [inhoud.teksten.main.genre, `${les.woorden} woorden`, `${les.vragen} vragen`], vraagtypen: uniek(inhoud.delen.map((d) => VRAAGSOORT[d.soort])),
      delen: [['werkblad', 'Tekst', `${map}-tekst.pdf`], ['werkblad', 'Opdrachten', `${map}-opdrachten.pdf`], ['werkblad', 'Hele les', `${map}-les.pdf`], ['antwoorden', 'Antwoorden', `${map}-antwoorden.pdf`]],
      familie: `reading/${code}`, zoek: `lezen leestekst ${land.naam} ${land.nl} ${thema.wanneer} feestdag cultuur ${Object.values(inhoud.teksten).map((t) => t.genre).join(' ')}`, adres: `leesles.html?thema=${code}&niveau=${niveau}`,
    };
  }));
}


// ==================== WRITING ====================

const VORM = { letter: 'brief letter', email: 'e-mail email mail', article: 'artikel article', story: 'verhaal story', essay: 'essay betoog', report: 'verslag report', review: 'recensie review' };
const VORMNAAM = { letter: 'Brief', email: 'E-mail', article: 'Artikel', story: 'Verhaal', essay: 'Essay', report: 'Verslag', review: 'Recensie' };
const REGISTER = { formeel: ['formele', 'formal'], semiformeel: ['semiformele', 'semi-formal'], informeel: ['informele', 'informal'], examen: ['examen', 'exam'] };

function writing() {
  return lees('schrijven/overzicht.json').niveaus.filter((n) => n.klaar).flatMap((niveau) => [
    ...niveau.modules.map((m) => ({
      id: `writing/${m.id.replace('-', '/')}`, soort: 'writing', titel: m.titel, nl: m.nl, zin: m.introNl.replace(/^Klaar voor meer\? Iemand/, 'Voor wie meer aankan: iemand').match(/^.+?[.?!](?= |$)/)[0].replace(/^Leer (.+?)(: | \.|\.|$)/, 'De klas leert $1$2'), onderdeel: ['writing'], niveaus: [niveau.naam],
      minuten: [m.minuten], werkvormen: ['individueel', 'tweetallen', 'klassikaal'],   // de dia's hebben een deel samen, een deel in tweetallen en een deel alleen
      feiten: [`${m.dias} dia’s`, `${m.oefeningen} oefenvragen`],
      delen: [['presentatie', 'PowerPoint', m.downloads.powerpoint.adres], ['werkblad', 'Handout (pdf)', m.downloads.pdf.adres], ['werkblad', 'Handout (Word)', m.downloads.word.adres], ['rubric', 'Rubric', `hulp/schrijfblad.html?rubric=${niveau.id}`]],
      familie: `writing/${m.id.split('-')[1]}`,
      zoek: `schrijven schrijfles brief brieven letter e-mail email ${(REGISTER[m.soort] ?? ['formele', 'formal']).join(' ')}`, adres: `schrijfles.html?les=${m.id}`,
    })),
    ...niveau.opdrachten.map((o) => ({
      id: `writing/${niveau.id}/${o.id.toLowerCase()}`, soort: 'opdracht', titel: o.titel, nl: o.nl, zin: `Doel: ${o.doel}. Voor: ${o.publiek}.`, zintaal: 'en', onderdeel: ['writing'], niveaus: [niveau.naam], minuten: [o.tijd], werkvormen: ['individueel'], printer: 'nee', apparaat: 'nee',
      feiten: [VORMNAAM[o.vorm], `${o.woorden[0]} tot ${o.woorden[1]} woorden`],
      delen: [['werkblad', 'Leerlingblad', `hulp/schrijfblad.html?opdracht=${o.id}&blad=leerling`], ['voorbeeldtekst', 'Voorbeeldtekst', `hulp/schrijfblad.html?opdracht=${o.id}&blad=model`], ['rubric', 'Rubric', `hulp/schrijfblad.html?opdracht=${o.id}&blad=rubric`]],
      zoek: `schrijven schrijfopdracht writing task ${VORM[o.vorm]} ${REGISTER[o.soort].join(' ')} ${o.thema}`, adres: `schrijfopdracht.html?opdracht=${o.id}`,
    })),
  ]);
}


// ==================== LISTENING ====================

// "vmbo basis en kader, klas 3" wordt vmbo, vmbo-bb en vmbo-kb
function doelgroepen(tekst) {
  return [['vmbo', /vmbo/], ['vmbo-bb', /vmbo.*basis/], ['vmbo-kb', /vmbo.*kader/], ['vmbo-gl/tl', /vmbo.*(gemengd|theoretisch|gl|tl)/], ['havo', /havo/], ['vwo', /vwo/]].filter(([, patroon]) => patroon.test(tekst)).map(([naam]) => naam);
}

const leerjaren = (tekst) => [...tekst.matchAll(/klas (\d)/g)].map(([, n]) => Number(n));   // "klas 3"

function listening() {
  return lees('luisteren/overzicht.json').lessen.map((les) => {
    const inhoud = lees(`luisteren/${les.id}.json`);
    return {
      id: `listening/${les.id}`, soort: 'listening', titel: les.titel, zin: les.uitleg, onderdeel: ['listening'], niveaus: [les.niveau], minuten: [les.minuten], doelgroepen: doelgroepen(les.voor), leerjaren: leerjaren(les.voor), printer: 'nee', apparaat: 'nee', titeltaal: 'nl',
      feiten: [`Audio ${les.opname}`, `${les.vragen} vragen`, inhoud.stemmen], delen: [['audio', `Audio ${les.opname}`, `luisteren/${les.id}.mp3`], ['werkblad', 'Werkblad', `luisteren/${les.id}-werkblad.pdf`]],
      zoek: `luisteren luisterles luisterfragment gesprek ${les.voor}`, adres: `luisterles.html?les=${les.id}`,
    };
  });
}


// ==================== SPEAKING: HET TAALDORP ====================

function taaldorp() {
  const { niveau, straten } = lees('taaldorp/overzicht.json');
  return straten.flatMap((straat) => straat.plekken.map((plek) => {
    const les = lees(`taaldorp/${plek.id}.json`);
    return {
      id: `speaking/taaldorp/${plek.id}`, soort: 'taaldorp', titel: plek.en, nl: plek.nl, zin: `Rollenspel in tweetallen. De een is ${les.werk}, de ander is de bezoeker.`, onderdeel: ['speaking'], niveaus: [niveau], werkvormen: ['tweetallen'], doelgroepen: ['vmbo'], printer: 'ja', apparaat: 'nee',
      feiten: ['Taaldorp', `${les.gesprek.length} beurten per rol`], delen: [['rolkaarten', 'Rolkaarten', `taaldorp-docent.html?plek=${plek.id}&soort=rollen`], ['rubric', 'Beoordelingskaart', `taaldorp-docent.html?plek=${plek.id}&soort=beoordeling`]],
      zoek: `spreken spreekopdracht gesprek rollenspel role play taaldorp ${straat.naam} ${straat.nl} ${les.werk}`, adres: `taaldorp.html?plek=${plek.id}`,
    };
  }));
}


// ==================== ISK ENGLISH ====================

function isk() {
  const { niveaus, themas } = lees('isk/overzicht.json'), talen = lees('isk/talen/nl.json');
  const lessen = themas.flatMap((thema) => {
    const docent = lees(`isk/docent/${thema.id}.json`), docentblad = `isk-docent.html?thema=${thema.id}`;
    return niveaus.map((niveau) => {
      const les = lees(`isk/lessen/${thema.id}-${niveau.id}.json`), bij = `${docentblad}&niveau=${niveau.id}`;
      return {
        id: `isk/${thema.id}/${niveau.id}`, soort: 'isk', titel: thema.en, nl: talen.themas[thema.id][0], zin: docent.doelen[niveau.id], onderdeel: ['listening', 'speaking', 'reading'], niveaus: [niveau.naam], minuten: [les.minuten],
        werkvormen: ['individueel', 'tweetallen', 'groepjes', 'klassikaal'],   // samen beginnen, dan drie groepen, zelf werken op een apparaat en rolkaartjes in tweetallen
        doelgroepen: ['isk'], feiten: ['ISK English', 'hulp in zes talen'],
        delen: [['audio', 'Audio (computerstem)', `isk.html?les=${les.id}`], ['werkblad', 'Oefenblad', `${bij}&blad=oefenblad#printen`], ['rolkaarten', 'Rolkaartjes', `${bij}&blad=rollen#printen`], ['lesplan', 'Lesplan', bij], ['transcript', 'Transcript', `${bij}#transcript`], ['antwoorden', 'Antwoorden', `${bij}#transcript`]],
        familie: `isk/${thema.id}`, zoek: 'isk nieuwkomers luisteren spreken lezen woordkaarten newcomers', adres: `isk.html?les=${les.id}`,
      };
    });
  });
  return [...lessen, { id: 'isk/letters', soort: 'los', titel: 'Letters & sounds', nl: 'Letters en klanken', zin: 'De klas ziet en hoort de 26 letters, elk met een woord en een plaatje.', onderdeel: ['reading', 'listening'], niveaus: ['Pre-A1'], doelgroepen: ['isk'], feiten: ['ISK English'], delen: [], zoek: 'isk alfabet alphabet letters klanken nieuwkomers', adres: 'isk.html?les=letters' }];
}


// ==================== VOCATIONAL ENGLISH ====================

function vocational() {
  const { lessen, profielen, niveaus, duren } = lees('vocational/overzicht.json');
  return lessen.map((les) => {
    const profiel = profielen.find((p) => p.id === les.profiel), bij = `vocational-docent.html?les=${les.id}`;
    return {
      id: `vocational/${les.id}`, soort: 'vocational', titel: les.titel, nl: les.nl, zin: `${les.nl}. De klas levert af: ${les.eind}.`, onderdeel: ['speaking', 'listening', 'writing'], niveaus: les.niveaus.map((n) => niveaus.find((x) => x.id === n).naam),
      minuten: duren.map((d) => Number(d.id)).sort((a, b) => a - b), werkvormen: ['tweetallen', 'klassikaal'], doelgroepen: ['vmbo'], feiten: ['Vocational English', profiel.kort === profiel.nl ? profiel.nl : `${profiel.kort}: ${profiel.nl}`],
      delen: [['audio', 'Audio (computerstem)', `${bij}#audiotekst`], ['rolkaarten', 'Rolkaarten', `${bij}#printen`], ['werkblad', 'Werkblad', `${bij}#printen`], ['lesplan', 'Lesplan', bij], ['transcript', 'Transcript', `${bij}#audiotekst`], ['antwoorden', 'Antwoorden', `${bij}#antwoorden`], ['voorbeeldtekst', 'Voorbeeld eindproduct', `${bij}#voorbeeld`], ['rubric', 'Beoordeling', `${bij}#beoordelen`]],
      zoek: `vocational beroep beroepsgericht stage praktijkles gesprek rollenspel spreekopdracht ${profiel.en} ${profiel.nl} ${les.werkplek}`, adres: `vocational.html?les=${les.id}`,
    };
  });
}


// ==================== ACTIVITEITEN ====================
// Elke activiteit is één bestand: activiteiten/<soort>/<naam>.json. De lestijd tellen we op uit de stappen, die staat dus maar op één plek.

const SOORTEN = ['starter', 'les', 'inval', 'spel', 'project', 'land', 'film', 'examen', 'woorden', 'literatuur', 'worlddesk'];
function activiteitbestanden() {
  return SOORTEN.flatMap((soort) => { const map = path.join(WEBSITE, 'activiteiten', soort); return fs.existsSync(map) ? fs.readdirSync(map).filter((n) => n.endsWith('.json')).sort().map((n) => ({ soort, naam: n.slice(0, -5), a: Blad.vul(lees(`activiteiten/${soort}/${n}`)) })) : []; });
}
function activiteiten() {
  return activiteitbestanden().map(({ soort, naam, a }) => {
    const id = `${soort}/${naam}`, blad = `materiaal.html?id=${id}`, routes = Blad.routes(a), punten = Object.values(a.blokken ?? {}).flatMap((b) => b.vragen ?? []).reduce((som, v) => som + (v.punten ?? 0), 0), vragen = Blad.heeft(a.blokken ?? {}, 'vragen');
    const minuten = uniek(routes.map((r) => r.minuten).filter(Boolean));
    return {
      id, soort, titel: a.titel, nl: a.nl, zin: a.zin, onderdeel: a.onderdeel ?? [], niveaus: a.niveaus, minuten: a.lessen ? [45] : minuten.length ? minuten : a.minuten, lesuren: a.lessen?.length ?? a.lesuren, werkvormen: a.werkvormen, doelgroepen: a.doelgroepen, leerjaren: a.leerjaren,
      printer: a.printer, apparaat: a.apparaat, steun: Blad.heeft(a, 'support') || undefined, punten: punten || a.rubricpunten || undefined, themas: a.themas, feiten: a.feiten, land: a.land, groep: a.groep, kijktijd: a.kijktijd, gevoelig: a.gevoelig, toegang: a.toegang, desk: a.desk && { landen: a.desk.landen, thema: a.desk.thema }, titeltaal: a.titeltaal, onderwerpen: a.onderwerpen,
      delen: [['werkblad', 'Leerlingblad', `${blad}#klas`], ...(Blad.heeft(a.blokken ?? {}, 'rollen') ? [['rolkaarten', 'Rolkaarten', `${blad}#klas`]] : []), ['lesplan', 'Docentblad', `${blad}#voorbereiden`], ...(vragen && Blad.heeft(a.blokken, 'antwoord') ? [['antwoorden', 'Antwoorden', `${blad}#nakijken`]] : []), ...((a.nakijken ?? []).some((n) => /rubric|beoordel/i.test(n.kop)) ? [['rubric', 'Rubric', `${blad}#nakijken`]] : [])],
      familie: a.familie, zoek: [a.zoek, ...(a.themas ?? [])].filter(Boolean).join(' '), adres: a.adres ?? blad,
    };
  });
}


// ==================== JE EIGEN BESTANDEN ====================
// Een werkblad of PowerPoint die je zelf toevoegt: het bestand komt in de map eigen, de gegevens in eigen/lijst.json.

const MAG = {
  onderdeel: ['grammar', 'reading', 'listening', 'writing', 'speaking', 'vocabulary'], niveaus: Object.values(NIVEAUNAAM), werkvormen: ['individueel', 'tweetallen', 'groepjes', 'klassikaal'],
  doelgroepen: ['isk', 'vmbo', 'vmbo-bb', 'vmbo-kb', 'vmbo-gl/tl', 'havo', 'vwo'],
};
const EIGENVELDEN = ['naam', 'titel', 'nl', 'zin', 'onderdeel', 'niveaus', 'onderwerpen', 'minuten', 'werkvormen', 'doelgroepen', 'bestanden', 'zoek'];
const SOORTBESTAND = ['werkblad', 'presentatie', 'lesplan', 'audio', 'transcript', 'rolkaarten', 'antwoorden', 'voorbeeldtekst', 'rubric'];

// Zegt in gewone taal wat er nog niet klopt in eigen/lijst.json
function keurEigen(x, nr) {
  const waar = `eigen/lijst.json, nummer ${nr + 1}${x?.titel ? ` (${x.titel})` : ''}`, fouten = [], mis = (tekst) => fouten.push(`${waar}: ${tekst}`);
  if (!/^[a-z0-9-]+$/.test(x?.naam ?? '')) mis('"naam" mag alleen kleine letters, cijfers en streepjes hebben, zoals past-simple-quiz');
  for (const veld of ['titel', 'zin']) if (typeof x[veld] !== 'string' || !x[veld].trim()) mis(`"${veld}" ontbreekt`);
  for (const veld of Object.keys(x)) if (!EIGENVELDEN.includes(veld)) mis(`"${veld}" kent de website niet`);
  for (const veld of ['onderdeel', 'niveaus']) if (!Array.isArray(x[veld]) || !x[veld].length) mis(`"${veld}" ontbreekt`);
  for (const [veld, keuzes] of Object.entries(MAG)) for (const w of [x[veld] ?? []].flat()) if (!keuzes.includes(w)) mis(`"${w}" kan niet bij "${veld}". Kies uit: ${keuzes.join(', ')}`);
  if (x.minuten !== undefined && !(Array.isArray(x.minuten) && x.minuten.length && x.minuten.every((m) => Number.isInteger(m) && m > 0))) mis('"minuten" is een getal tussen haken, zoals [15]');
  if (!Array.isArray(x.bestanden) || !x.bestanden.length) mis('"bestanden" ontbreekt');
  for (const b of [x.bestanden ?? []].flat()) {
    if (!SOORTBESTAND.includes(b?.soort)) mis(`"${b?.soort}" kan niet bij "bestanden". Kies uit: ${SOORTBESTAND.join(', ')}`);
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.(pdf|pptx|docx|mp3)$/.test(b?.bestand ?? '')) mis(`"${b?.bestand}" is geen goede bestandsnaam. Gebruik geen spaties. Het moet eindigen op pdf, pptx, docx of mp3`);
  }
  return fouten;
}
function eigen(rijen = lees('eigen/lijst.json')) {
  if (!Array.isArray(rijen)) throw new Error('eigen/lijst.json moet beginnen met [ en eindigen met ].');
  const fouten = rijen.flatMap(keurEigen); if (fouten.length) throw Object.assign(new Error('eigen/lijst.json klopt nog niet'), { fouten });
  return rijen.map(({ naam, bestanden, ...x }) => {
    const delen = bestanden.map((b) => [b.soort, b.naam ?? Hoofd(b.soort === 'presentatie' ? 'PowerPoint' : b.soort), `eigen/${b.bestand}`]);
    return { id: `eigen/${naam}`, soort: 'eigen', ...x, delen, adres: delen[0][2] };
  });
}


// ==================== TOOLS ====================

// Alle hulpmiddelen staan in js/tools/lijst.js, met hun zoekwoorden. Hier hoef je dus niets bij te houden.
const tools = () => require('../js/tools/lijst.js').TOOLLIJST.map((t) => ({ id: `tool/${t.oud ?? t.id}`, titel: t.titel, nl: t.nl, titeltaal: t.taal, zin: t.zin, zoek: t.zoek, adres: t.adres, soort: 'tool', onderdeel: [], niveaus: [], feiten: [], delen: [] }));


// ==================== DE LIJST MAKEN EN CONTROLEREN ====================

const vandaag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());

function maakLijst(vorige = [], zelf = undefined) {
  const eerder = new Map(vorige.map((x) => [x.id, x.sinds])), dag = vandaag();
  return [...tools(), ...grammatica(), ...reading(), ...listening(), ...writing(), ...taaldorp(), ...isk(), ...vocational(), ...activiteiten(), ...eigen(zelf)]
    .map((x) => Object.fromEntries(Object.entries({ ...x, sinds: eerder.get(x.id) ?? dag }).filter(([, w]) => w !== undefined && w !== '' && !(Array.isArray(w) && !w.length))));
}

// Klopt alles? Geeft een lijst met fouten. Die moet leeg zijn.
function controleer(lijst) {
  const fouten = [], gezien = new Set(), onderwerpen = new Set(GRAMMATICA.map((o) => o.id));
  for (const x of lijst) {
    if (gezien.has(x.id)) fouten.push(`${x.id} staat er twee keer in`); gezien.add(x.id);
    if (!/^[a-z0-9/-]+$/.test(x.id)) fouten.push(`${x.id}: in het nummer mogen alleen kleine letters, cijfers, streepjes en schuine strepen`);
    for (const veld of ['titel', 'zin', 'adres']) if (!x[veld]) fouten.push(`${x.id} heeft geen ${veld}`);
    if (x.soort === 'grammar' && !x.onderwerpen) fouten.push(`${x.id} hoort bij geen enkel onderwerp. Zet de les in js/onderwerpen.js.`);
    for (const o of x.onderwerpen ?? []) if (!onderwerpen.has(o)) fouten.push(`${x.id}: onderwerp ${o} bestaat niet`);
    for (const adres of [x.adres, ...(x.delen ?? []).map((d) => d[2])]) if (!fs.existsSync(path.join(WEBSITE, adres.split(/[?#]/)[0]))) fouten.push(`${x.id}: het bestand ${adres} is er niet`);
  }
  for (const o of GRAMMATICA) for (const les of o.lessen) if (!lijst.some((x) => x.soort === 'grammar' && x.id.endsWith(`/${les}`))) fouten.push(`js/onderwerpen.js: de les ${les} bij ${o.naam} bestaat niet`);
  return fouten;
}

const alsTekst = (lijst) => `[\n${lijst.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n]\n`;
const nuOpgeslagen = () => (fs.existsSync(BESTAND) ? JSON.parse(fs.readFileSync(BESTAND, 'utf8')) : []);

if (require.main === module) {
  const alleenKijken = process.argv[2] === 'controle'; let lijst = [], fouten;
  try { lijst = maakLijst(nuOpgeslagen()); fouten = controleer(lijst); } catch (fout) { if (!fout.fouten && !(fout instanceof SyntaxError)) throw fout; fouten = fout.fouten ?? [`In een van de lijsten staat een typefout, bijvoorbeeld een komma te veel of te weinig. De computer zegt: ${fout.message}`]; }
  for (const fout of fouten) console.log(`Let op: ${fout}`);
  if (fouten.length) { console.log('De lijst is niet veranderd. Los dit eerst op.'); process.exitCode = 1; } else if (alleenKijken) {
    const klopt = fs.existsSync(BESTAND) && fs.readFileSync(BESTAND, 'utf8') === alsTekst(lijst);
    console.log(klopt ? `De lijst klopt: ${lijst.length} onderdelen.` : 'De lijst is oud. Start: node hulp/materiaal-lijst.js'); if (!klopt) process.exitCode = 1;
  } else { fs.writeFileSync(BESTAND, alsTekst(lijst)); require('./sitemap').schrijf(WEBSITE, lijst); console.log(`Klaar. In materiaal.json staan ${lijst.length} onderdelen.`); }
}

module.exports = { activiteitbestanden, WEBSITE, NIVEAUNAAM, MAG, maakLijst, controleer, alsTekst, nuOpgeslagen, leerdoel };
