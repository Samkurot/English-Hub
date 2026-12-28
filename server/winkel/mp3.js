'use strict';

// Docentenbibliotheek: een opname zo inpakken dat de speler precies kan springen.
//
// Een mp3 bestaat uit kleine stukjes van ongeveer 0,024 seconde. In veel opnames zijn die stukjes niet even groot: een druk stukje geluid
// krijgt meer ruimte. Een browser moet dan raden waar 0:37 in het bestand staat. Wij maten een fout tot 0,4 seconde.
// Bij "Luister dit stukje terug" valt er dan een woord weg.
//
// Hier maken we een kopie waarin alle stukjes even groot zijn. Het geluid zelf nemen we precies over. We persen niets opnieuw samen,
// en de lege ruimte vullen we op met nullen. De echte opname blijft ernaast bestaan: dat is de download.

// Er zijn twee soorten. MPEG 1 is de gewone, met veel tonen per seconde. MPEG 2 is de kleinere, die vaak voor stemmen wordt gebruikt.
//   kbps    de snelheden die mogen            tellen   zo veel tellen duurt één stukje
//   leen    zo veel ruimte mag een druk stukje lenen van de stukjes ervoor. Meer kan niet in een mp3.
//   deel    een stukje heeft een of twee delen. Vanaf "van" staat er per deel hoe groot het is, steeds "stap" bits verder
const MPEG1 = { byte: 0xfb, kbps: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], hz: [44100, 48000, 32000], tellen: 1152, leen: 511, leenbits: 9, zij: [32, 17], delen: [4, 2], van: [20, 18], stap: 59 };
const MPEG2 = { byte: 0xf3, kbps: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], hz: [22050, 24000, 16000], tellen: 576, leen: 255, leenbits: 8, zij: [17, 9], delen: [2, 1], van: [10, 9], stap: 63 };

// De kop van een stukje: vier bytes met de maat en de snelheid. Geeft null als het een soort is die we niet kennen.
function kopVan(b, p) {
  const s = p + 4 <= b.length && b[p] === 0xff && [MPEG1, MPEG2].find((x) => x.byte === b[p + 1]);   // alleen laag 3, zonder controlegetal
  if (!s) return null;
  const hz = s.hz[(b[p + 2] >> 2) & 3], kbps = s.kbps[b[p + 2] >> 4], mono = b[p + 3] >> 6 === 3;
  return hz && kbps ? { s, hz, kbps, mono, zij: s.zij[mono ? 1 : 0], lengte: Math.floor(s.tellen * 125 * kbps / hz) + ((b[p + 2] >> 1) & 1) } : null;
}
const bits = (b, plek, n) => { let uit = 0; for (let i = plek; i < plek + n; i++) uit = (uit << 1) | ((b[i >> 3] >> (7 - (i & 7))) & 1); return uit; };
// Hoeveel bytes geluid horen bij dit stukje? Dat staat per deel in de gegevens achter de kop.
const geluidVan = (zij, { s, mono }) => { const m = mono ? 1 : 0; let som = 0; for (let i = 0; i < s.delen[m]; i++) som += bits(zij, s.van[m] + i * s.stap, 12); return Math.ceil(som / 8); };

function lees(b) {
  let p = b.toString('latin1', 0, 3) === 'ID3' ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0, info = null, plek = 0;
  const eerste = kopVan(b, p), stukken = [], geluid = [];
  while (eerste && p < b.length) {
    if (b.length - p === 128 && b.toString('latin1', p, p + 3) === 'TAG') break;   // een titel aan het eind van het bestand
    const k = kopVan(b, p);
    if (!k || k.s !== eerste.s || k.hz !== eerste.hz || k.mono !== eerste.mono || p + k.lengte > b.length) return null;
    const kop = b.subarray(p, p + 4), zij = b.subarray(p + 4, p + 4 + k.zij), rest = b.subarray(p + 4 + k.zij, p + k.lengte), naam = rest.toString('latin1', 0, 4);
    if (!info && !stukken.length && (naam === 'Xing' || naam === 'Info')) info = rest;   // geen geluid, maar gegevens over de opname
    else { stukken.push({ kop, zij, begin: plek - bits(zij, 0, k.s.leenbits), lengte: geluidVan(zij, k) }); geluid.push(rest); plek += rest.length; }
    p += k.lengte;
  }
  return stukken.length ? { ...eerste, info, stukken, geluid: Buffer.concat(geluid) } : null;
}

// Past alles in stukjes van deze maat? Geeft per stukje waar het geluid begint, of null als het niet past.
// We beginnen achteraan: elk stukje geluid komt zo laat mogelijk. Dan hoeft het zo weinig mogelijk ruimte te lenen.
function verdeel(m, kbps) {
  const n = m.stukken.length, maat = Array(n), start = Array(n), begin = Array(n); let rest = 0, som = 0;
  for (let i = 0; i < n; i++) { rest += m.s.tellen * 125 * kbps; maat[i] = Math.floor(rest / m.hz); rest -= maat[i] * m.hz; start[i] = som; som += maat[i] - 4 - m.zij; }
  for (let i = n - 1, grens = som; i >= 0; i--) { begin[i] = Math.min(start[i], Math.min(grens, start[i] + maat[i] - 4 - m.zij) - m.stukken[i].lengte); if (begin[i] < 0 || start[i] - begin[i] > m.s.leen) return null; grens = begin[i]; }
  return { kbps, maat, start, begin, som };
}
const nieuweKop = (s, kop, kbps, extra) => { const uit = Buffer.from(kop); uit[2] = (s.kbps.indexOf(kbps) << 4) | (uit[2] & 0x0d) | (extra ? 2 : 0); return uit; };

// Geeft de kopie, of null als het niet kan. Dan gebruikt de speler gewoon de echte opname.
function maakGelijk(b) {
  const m = lees(b);
  if (!m || m.stukken.some((s) => s.begin < 0 || s.begin + s.lengte > m.geluid.length)) return null;
  // Bij MPEG 2 kunnen de stukjes heel klein worden. Vooraan moet de lijst met gegevens over de opname erin passen.
  const v = m.s.kbps.slice(1).filter((kbps) => m.s === MPEG1 || Math.floor(m.s.tellen * 125 * kbps / m.hz) >= 4 + m.zij + 156).reduce((al, kbps) => al ?? verdeel(m, kbps), null);
  if (!v) return null;
  const ruimte = Buffer.alloc(v.som), uit = [], klein = Math.floor(m.s.tellen * 125 * v.kbps / m.hz);
  m.stukken.forEach((s, i) => m.geluid.copy(ruimte, v.begin[i], s.begin, s.begin + s.lengte));
  m.stukken.forEach((s, i) => {
    const zij = Buffer.from(s.zij), leen = v.start[i] - v.begin[i];
    if (m.s.leenbits === 9) { zij[0] = leen >> 1; zij[1] = (zij[1] & 0x7f) | ((leen & 1) << 7); } else zij[0] = leen;
    uit.push(nieuweKop(m.s, s.kop, v.kbps, v.maat[i] > klein), zij, ruimte.subarray(v.start[i], v.start[i] + v.maat[i] - 4 - m.zij));
  });
  // Vooraan staat hoeveel stukjes er zijn, en dat ze even groot zijn. Hoe lang de stilte aan het begin is, nemen we over uit de opname.
  const kop = Buffer.alloc(klein), g = 4 + m.zij, totaal = klein + uit.reduce((som, x) => som + x.length, 0);
  nieuweKop(m.s, m.stukken[0].kop, v.kbps, false).copy(kop); kop.write('Info', g, 'latin1'); kop.writeUInt32BE(7, g + 4); kop.writeUInt32BE(m.stukken.length, g + 8); kop.writeUInt32BE(totaal, g + 12);
  for (let i = 0; i < 100; i++) kop[g + 16 + i] = Math.floor(i * 2.56);
  if (m.info?.readUInt32BE(4) === 15 && kop.length >= g + 156) { kop.writeUInt32BE(15, g + 4); m.info.copy(kop, g + 116, 116, 156); }
  return Buffer.concat([kop, ...uit]);
}
// Hoe lang duurt de opname, in milliseconden?
const duur = (b) => { const m = lees(b); return m ? Math.round(m.stukken.length * m.s.tellen * 1000 / m.hz) : null; };

module.exports = { maakGelijk, lees, duur };
