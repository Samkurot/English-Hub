'use strict';

// Schoolserver: kijkt gesloten vragen na. Dat gebeurt altijd hier, met de vaste kopie van de les.
// De browser van de leerling krijgt de goede antwoorden dus niet te zien voordat dat mag.
//
// De regels zijn hetzelfde als op de gewone website (js/les.js, js/leesles.js en js/schrijfles.js):
// hoofdletters, extra spaties en een punt aan het einde tellen niet als fout, en "isn't" is hetzelfde als "is not".

// Soms kun je een woord op twee manieren schrijven. Allebei is goed.
const SPELLING = [
  [/\b(col|fav|neighb|harb)or/g, '$1our'], [/\b(travel|cancel)(ed|ing|er|ers)\b/g, '$1l$2'],
  [/\b(organ|apolog|recogn|real)iz/g, '$1is'], [/\bpractic(e|es|ed|ing)\b/g, 'practis$1'],
  [/\b(kilo)?(met|lit)er(s?)\b/g, '$1$2re$3'], [/\b(cent|theat)er(s?)\b/g, '$1re$2'],
  [/\bgray\b/g, 'grey'], [/\bprogram(s?)\b/g, 'programme$1'], [/\blicense\b/g, 'licence'],
  [/\bmath\b/g, 'maths'], [/\bmom\b/g, 'mum'], [/\bokay\b/g, 'ok'], [/\be-mail/g, 'email'],
  [/\bice-cream/g, 'ice cream'], [/\btoyshop/g, 'toy shop'], [/\bschool(bag|book)/g, 'school $1'],
  [/\b(lunch|shoe)box/g, '$1 box'], [/\bteabag/g, 'tea bag'],
];
function netjes(tekst) {
  const schoon = String(tekst).toLowerCase().replace(/[\u2018\u2019`\u00b4]/g, "'").replace(/\s+/g, ' ').trim().replace(/[\s.,!?]+$/, '');
  return SPELLING.reduce((t, [anders, zoals]) => t.replace(anders, zoals), schoon);
}
const zonderTeken = (tekst) => tekst.replaceAll("'", '');

// Korte vormen worden lang
const KORT = [['is', 'would'], ['has', 'would'], ['is', 'had'], ['has', 'had']];
function maakLang(zin, [s, d] = KORT[0]) {
  return zin.replace(/\bwon't\b/g, 'will not').replace(/\bcan't\b|\bcannot\b/g, 'can not').replace(/n't\b/g, ' not')
    .replace(/\b(he|she|it|that|there|here|what|who|where|when|how)'s\b/g, `$1 ${s}`)
    .replace(/'d (not )?have\b/g, (_, niet = '') => ` would ${niet}have`)
    .replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will').replace(/'d\b/g, ` ${d}`);
}
const kaalZin = (zin) => netjes(netjes(zin).replace(/[.,!?;:"\u201c\u201d]/g, ' '));
const vormen = (zin) => KORT.map((kort) => maakLang(kaalZin(zin), kort));

// Voor lezen en schrijven: kleine letters, gewone apostrof en geen punt aan het einde
const kaal = (tekst) => String(tekst).trim().toLowerCase().replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').replace(/\s*[.!?,]$/, '');
const kaalOrde = (zin) => zin.toLowerCase().replace(/[.!?]$|,/g, '');

const REGELS = {
  kaal: (sleutel, a) => sleutel.goed.some((goed) => kaal(goed) === kaal(a)),
  woord: (sleutel, a) => sleutel.goed.some((goed) => netjes(goed) === netjes(a)),
  zin(sleutel, a) {
    const getypt = kaalZin(a);
    if (sleutel.goed.some((goed) => kaalZin(goed) === getypt)) return true;
    if (sleutel.van && getypt === kaalZin(sleutel.van)) return false;
    const goede = sleutel.goed.flatMap(vormen);
    return vormen(getypt).some((vorm) => goede.includes(vorm) || ['is', 'has'].some((s) => goede.includes(vorm.replace(/'s\b/g, ` ${s}`))));
  },
};

const isLeeg = (antwoord) => antwoord === undefined || antwoord === null || antwoord === '' || (Array.isArray(antwoord) && !antwoord.length);

// De zin die een leerling met losse woorden heeft gemaakt
const legZin = (vraag, antwoord) => antwoord.map((n) => vraag.woorden[n]).join(' ');

// Kijkt één vraag na. Geeft het aantal punten terug.
function puntenVoor(vraag, sleutel, antwoord) {
  if (isLeeg(antwoord)) return 0;
  if (vraag.type === 'kies' || vraag.type === 'woord') return antwoord === sleutel.goed ? sleutel.punten : 0;
  if (vraag.type === 'orden') return sleutel.goed.some((goed) => kaalOrde(goed) === kaalOrde(legZin(vraag, antwoord))) ? sleutel.punten : 0;
  if (vraag.type === 'volgorde') return Math.max(...sleutel.goed.map((goed) => goed.filter((stuk, i) => antwoord[i] === stuk).length));
  return REGELS[sleutel.regels](sleutel, antwoord) ? sleutel.punten : 0;
}

// Kijkt alles na en telt per leerdoel hoeveel er goed was
function kijkNa(materiaal, antwoorden) {
  const vragen = {}, doelen = {};
  let score = 0, max = 0;
  for (const vraag of materiaal.inhoud.vragen) {
    const sleutel = materiaal.sleutel.vragen[vraag.id];
    const punten = puntenVoor(vraag, sleutel, antwoorden[vraag.id]);
    const goed = punten === sleutel.punten;
    vragen[vraag.id] = { goed, punten };
    score += punten;
    max += sleutel.punten;
    doelen[sleutel.doel] ??= [0, 0];
    doelen[sleutel.doel][0] += goed ? 1 : 0;
    doelen[sleutel.doel][1] += 1;
  }
  return { score, max, vragen, doelen };
}

// Het antwoord van de leerling als gewone tekst
function alsTekst(vraag, antwoord) {
  if (isLeeg(antwoord)) return '';
  if (vraag.type === 'kies') return `${vraag.letters ? `${'ABCDEFGH'[antwoord]} · ` : ''}${vraag.opties[antwoord] ?? ''}`;
  if (vraag.type === 'woord') return vraag.regels.flatMap((r) => r.woorden ?? []).find((w) => w.n === antwoord)?.t ?? '';
  if (vraag.type === 'orden') { const zin = legZin(vraag, antwoord); return zin ? zin[0].toUpperCase() + zin.slice(1) + (antwoord.length === vraag.nodig ? vraag.einde : '') : ''; }
  if (vraag.type === 'volgorde') return antwoord.map((n) => (n === null ? '…' : vraag.stukken[n])).join('\n');
  return String(antwoord);
}

// De uitleg bij een antwoord. Is het fout, dan past de uitleg als dat kan bij die fout.
function uitlegBij(vraag, sleutel, antwoord, goed) {
  const regels = [];
  const { bijFout, uitleg } = sleutel;
  if (!goed && !isLeeg(antwoord) && bijFout) {
    if (Array.isArray(bijFout)) regels.push(bijFout[antwoord]);
    else if (typeof bijFout === 'object') {
      const zoek = sleutel.regels === 'zin' ? (t) => maakLang(kaalZin(t)) : sleutel.regels === 'orden' ? kaalOrde : netjes;
      const gemaakt = vraag.type === 'orden' ? legZin(vraag, antwoord) : antwoord;
      const eigen = Object.keys(bijFout).find((fout) => fout !== 'anders' && fout !== 'begintMet' && zoek(fout) === zoek(gemaakt));
      if (eigen) regels.push(bijFout[eigen]);
    }
  }
  if (Array.isArray(uitleg) && vraag.type === 'kies' && uitleg.length === vraag.opties.length && typeof sleutel.goed === 'number' && !sleutel.bijFout) {
    if (!goed && !isLeeg(antwoord)) regels.push(uitleg[antwoord]);   // lezen: bij elke keuze hoort een eigen uitleg
    regels.push(uitleg[sleutel.goed]?.replace(/^(Goed|Correct|Right)[.!] /, ''));
  } else regels.push(...[].concat(uitleg ?? []));
  return [...new Set(regels.filter((r) => typeof r === 'string' && r))];
}

// Alles wat de leerling na het vrijgeven mag zien
function maakUitslag(materiaal, antwoorden, beoordeling, metAntwoorden) {
  return Object.fromEntries(materiaal.inhoud.vragen.map((vraag) => {
    const sleutel = materiaal.sleutel.vragen[vraag.id], antwoord = antwoorden[vraag.id], { goed, punten } = beoordeling[vraag.id];
    return [vraag.id, { goed, punten, max: sleutel.punten, jouw: alsTekst(vraag, antwoord), ...(metAntwoorden && { juist: sleutel.toon, uitleg: uitlegBij(vraag, sleutel, antwoord, goed) }) }];
  }));
}

// Laat alleen antwoorden door die bij de vraag passen. Al het andere valt weg.
function keurAntwoorden(materiaal, antwoorden) {
  const uit = {};
  for (const vraag of materiaal.inhoud.vragen) {
    const a = antwoorden?.[vraag.id];
    if (isLeeg(a)) continue;
    const heel = (n, max) => Number.isInteger(n) && n >= 0 && n < max;
    if (vraag.type === 'kies' && heel(a, vraag.opties.length)) uit[vraag.id] = a;
    else if (vraag.type === 'woord' && heel(a, 200)) uit[vraag.id] = a;
    else if (vraag.type === 'typ' && typeof a === 'string') { const t = a.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 300); if (t.trim()) uit[vraag.id] = t; }
    else if (vraag.type === 'orden' && Array.isArray(a) && a.every((n) => heel(n, vraag.woorden.length)) && new Set(a).size === a.length) uit[vraag.id] = a;
    else if (vraag.type === 'volgorde' && Array.isArray(a) && a.length === vraag.stukken.length && a.every((n) => n === null || heel(n, a.length)) && new Set(a.filter((n) => n !== null)).size === a.filter((n) => n !== null).length && a.some((n) => n !== null)) uit[vraag.id] = a;
  }
  return uit;
}

// Is een vraag helemaal ingevuld? Een zin met een woord te weinig telt nog niet mee.
const isBeantwoord = (vraag, a) => !isLeeg(a) && (vraag.type !== 'orden' || a.length === vraag.nodig) && (vraag.type !== 'volgorde' || a.every((n) => n !== null));

module.exports = { kijkNa, maakUitslag, keurAntwoorden, isBeantwoord, puntenVoor, alsTekst };
