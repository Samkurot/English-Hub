'use strict';

// English Hub: de dia's van een schrijfles.
// Dit bestand maakt van schrijven/a2/formeel-dias.json een rij dia's met notities voor de docent.
// De online presentatie (js/presentatie.js) en de PowerPoint gebruiken allebei deze rij.
// Zo staat in de PowerPoint altijd hetzelfde als op de website.

// De zes fasen van de les. Eerst doet de docent het voor, daarna doet de leerling steeds meer zelf.
const LESFASEN = [
  ['Start', 'Begin van de les'],
  ['I do', 'De docent doet het voor'],
  ['We do', 'We doen het samen met de klas'],
  ['You do together', 'Leerlingen werken in tweetallen'],
  ['You do alone', 'De leerling werkt alleen'],
  ['Check', 'Terugkijken en verbeteren'],
];

// Bij deze soorten komt er altijd een tweede dia, met de antwoorden
const MET_ANTWOORD = ['groep', 'quiz', 'fout', 'samen'];

const PLAATJES = {
  envelope: 'envelope', mail: 'e-mail', museum: 'classical-building', friends: 'busts-in-silhouette', hotel: 'hotel', grandma: 'old-woman', school: 'school', cousin: 'boy',
  wave: 'waving-hand', tophat: 'top-hat', hug: 'hugging-face', scroll: 'scroll', pencil: 'pencil', hourglass: 'hourglass-not-done', speech: 'speech-balloon', clock: 'alarm-clock',
  smile: 'slightly-smiling-face', handshake: 'handshake', scales: 'balance-scale', magnifier: 'magnifying-glass-tilted-left', camera: 'camera', zap: 'high-voltage', rewind: 'left-arrow-curving-right', heart: 'red-heart',
};

// De zin zonder de tekens om de fout heen: "Dear Mr [[Tom]]," wordt "Dear Mr Tom,"
const zonderHaken = (zin) => zin.replace(/\[\[(.+?)\]\]/g, '$1');

// De goede antwoorden van een dia, in gewone woorden voor de notities
function antwoordenVan(dia) {
  if (dia.type === 'groep') return dia.groepen.map((naam, g) => `${naam}: ${dia.items.filter((item) => item[2] === g).map((item) => item[1]).join(', ')}`);
  if (dia.type === 'quiz') return dia.vragen.map(([vraag, opties, juist], i) => `${i + 1}. ${vraag} ${opties[juist]}`);
  if (dia.type === 'fout') return dia.rijen.map(([, goed, reden], i) => `${i + 1}. ${goed} (${reden})`);
  if (dia.type === 'samen') return dia.rijen.map(([, voorbeeld], i) => `${i + 1}. ${voorbeeld}`);
  return [];
}

// De notities: een lijst met [kopje, regels].
// Hoort er een tweede dia bij? Dan staat op de eerste dia wat je doet, en op de tweede wat je bespreekt.
function notitiesVan(dia, plek) {
  const { m, d, v, l, e, u } = dia.n;
  const uit = [];
  if (plek !== 'tweede') uit.push(['Tijd', [`${m} ${m === 1 ? 'minuut' : 'minuten'}${plek === 'eerste' ? ', samen met de volgende dia' : ''}`]], ['Dit doe je', [d]]);
  if (plek === 'tweede' && MET_ANTWOORD.includes(dia.type)) uit.push(['Antwoorden', antwoordenVan(dia)]);
  if (plek !== 'eerste') {
    if (v) uit.push(['Vraag en antwoord', v.map(([vraag, goed]) => `${vraag}${/[?.!…]$/.test(vraag) ? '' : ':'} ${goed}`)]);
    if (l) uit.push(['Let op', [l]]);
  }
  if (plek !== 'tweede') {
    if (e) uit.push(['Makkelijker', [e]]);
    if (u) uit.push(['Moeilijker', [u]]);
  }
  return uit;
}

// Waar knippen we een lange brief? Na het stuk dat het dichtst bij het midden eindigt.
function knipBrief(delen) {
  const lengte = delen.map((deel) => deel.t.length);
  const alles = lengte.reduce((a, n) => a + n, 0);
  let som = 0; let beste = 0; let verschil = Infinity;
  lengte.forEach((n, i) => { som += n; if (Math.abs(alles / 2 - som) < verschil) { verschil = Math.abs(alles / 2 - som); beste = i + 1; } });
  return [delen.slice(0, beste), delen.slice(beste)];
}

// Verdeelt een dia over twee dia's als er te veel op staat. Dan blijven de letters groot.
//   antwoord     waar op een dia met de antwoorden
//   stukken      de delen van de brief op deze dia
//   vanaf        het nummer van het eerste deel, bij de uitleg over de brief
function verdeel(dia, brief) {
  if (MET_ANTWOORD.includes(dia.type)) return [{ antwoord: false }, { antwoord: true }];
  if (dia.type === 'brief') return brief.delen.reduce((a, deel) => a + deel.t.length, 0) > 600 ? knipBrief(brief.delen).map((stukken) => ({ stukken })) : [{ stukken: brief.delen }];
  if (dia.type === 'delen') {
    const stukken = dia.welke.map((naam) => briefstuk(brief, naam));
    const helft = Math.ceil(stukken.length / 2);
    return stukken.length > 3 ? [{ stukken: stukken.slice(0, helft), vanaf: 1 }, { stukken: stukken.slice(helft), vanaf: helft + 1 }] : [{ stukken, vanaf: 1 }];
  }
  return [{}];
}

// Alle dia's op volgorde
function maakDiareeks(les) {
  return les.dias.flatMap((dia) => verdeel(dia, les.brief).map((extra, i, alle) => ({
    ...dia, ...extra,
    kop: extra.antwoord ? `${dia.kop}${dia.kop.endsWith('?') ? ' Answers' : ': answers'}` : alle.length > 1 && extra.stukken ? `${dia.kop} (${i + 1})` : dia.kop,
    notities: notitiesVan(dia, alle.length === 1 ? 'alleen' : i ? 'tweede' : 'eerste'),
  })));
}

// Welke stukken van de brief horen bij 'datum', 'alinea1' en 'groet'?
function briefstuk(brief, naam) {
  const [, soort, nummer] = /^([a-z]+)(\d*)$/.exec(naam);
  return brief.delen.filter((deel) => deel.s === soort)[nummer ? nummer - 1 : 0];
}

// Van een lange alinea laten we op de dia alleen het begin zien
function beginVan(tekst, lengte = 110) {
  if (tekst.length <= lengte) return tekst;
  const zinnen = tekst.split(/(?<=[.!?]) /);
  let uit = zinnen[0];
  for (const zin of zinnen.slice(1)) { if (`${uit} ${zin}`.length > lengte) break; uit += ` ${zin}`; }
  return `${uit} …`;
}

if (typeof module !== 'undefined') module.exports = { LESFASEN, MET_ANTWOORD, PLAATJES, zonderHaken, maakDiareeks, beginVan };
