'use strict';

// Docentenbibliotheek: bladzijden uit een pdf halen.
//
// De werkbladen van een grammaticales staan in één bestand: eerst een voorblad voor de docent, dan de bladen voor de
// leerling, en achteraan de antwoorden. Voor de knop "Alleen leerlingmateriaal" maken we hiervan een pdf zonder voorblad
// en zonder antwoorden. We tekenen niets opnieuw: we nemen de bladzijden over zoals ze zijn.
//
// Een pdf is een lijst met genummerde stukjes. Een bladzijde verwijst naar haar tekst, haar letters en haar plaatjes.
// We zoeken dus de gekozen bladzijden op, en nemen alles mee waar ze naar verwijzen.

const zlib = require('node:zlib');

class Naam { constructor(n) { this.n = n; } }
class Ref { constructor(nr) { this.nr = nr; } }
class Rauw { constructor(t) { this.t = t; } }   // getallen, tekst en woorden zoals true: die nemen we letterlijk over
const stuk = (tekst) => { throw new Error(`Deze pdf kunnen we niet lezen: ${tekst}`); };

// ==================== LEZEN ====================

const WIT = new Set(' \n\r\t\f\0'), EINDE = new Set(' \n\r\t\f\0()<>[]{}/%');
function lezer(t, i = 0) {
  const sla = () => { for (;;) { while (WIT.has(t[i])) i++; if (t[i] !== '%') return; while (i < t.length && t[i] !== '\n' && t[i] !== '\r') i++; } };
  const woord = () => { const b = i; while (i < t.length && !EINDE.has(t[i])) i++; return t.slice(b, i); };
  function waarde() {
    sla();
    const c = t[i];
    if (c === undefined) return undefined;
    if (c === '/') { i++; return new Naam(woord()); }
    if (c === '<' && t[i + 1] === '<') { i += 2; const d = new Map(); for (;;) { sla(); if (t[i] === '>' && t[i + 1] === '>') { i += 2; return d; } const k = waarde(); if (!(k instanceof Naam)) stuk('een lijst met gegevens klopt niet'); d.set(k.n, waarde()); } }
    if (c === '<') { const b = i; i = t.indexOf('>', i) + 1; return new Rauw(t.slice(b, i)); }
    if (c === '(') { const b = i; let diep = 0; do { if (t[i] === '\\') i++; else if (t[i] === '(') diep++; else if (t[i] === ')') diep--; i++; } while (diep && i < t.length); return new Rauw(t.slice(b, i)); }
    if (c === '[') { i++; const r = []; for (;;) { sla(); if (t[i] === ']') { i++; return r; } if (i >= t.length) stuk('een rij is niet af'); r.push(waarde()); } }
    if (c === ']' || c === '>' || c === ')' || c === '{' || c === '}') { i++; return new Rauw(c); }
    const w = woord();
    if (/^\d+$/.test(w)) { const m = /^\s+(\d+)\s+R(?![A-Za-z])/.exec(t.slice(i, i + 24)); if (m) { i += m[0].length; return new Ref(Number(w)); } }
    return new Rauw(w);
  }
  return { waarde, sla, get i() { return i; }, set i(x) { i = x; } };
}
const getal = (x) => (x instanceof Rauw ? Number(x.t) : NaN);

function open(buffer) {
  const t = buffer.toString('latin1'), plek = new Map(), klaar = new Map();
  if (!t.startsWith('%PDF-')) stuk('dit is geen pdf');
  const begin = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(t.slice(-64))?.[1]);
  if (!begin) stuk('het einde ontbreekt');
  let slot = null;
  // De inhoudsopgave: waar staat welk stukje? Nieuwe pdf's hebben daar een ingepakte lijst voor.
  for (let p = begin, keer = 0; Number.isInteger(p) && keer < 20; keer++) {
    if (t.startsWith('xref', p)) {
      const l = lezer(t, p + 4);
      for (;;) { l.sla(); const m = /^(\d+) (\d+)\s*/.exec(t.slice(l.i, l.i + 30)); if (!m) break; l.i += m[0].length; for (let n = 0; n < Number(m[2]); n++, l.i += 20) { const nr = Number(m[1]) + n, r = t.slice(l.i, l.i + 18); if (r[17] === 'n' && !plek.has(nr)) plek.set(nr, { op: Number(r.slice(0, 10)) }); else if (!plek.has(nr)) plek.set(nr, null); } }
      if (!t.startsWith('trailer', l.i)) stuk('de inhoudsopgave klopt niet');
      l.i += 7; const d = l.waarde(); slot ??= d; p = getal(d.get('Prev'));
    } else {
      const { d, inhoud } = leesOp(p), W = d.get('W').map(getal), bron = pakUit(d, inhoud), index = d.get('Index')?.map(getal) ?? [0, getal(d.get('Size'))], rij = W[0] + W[1] + W[2];
      let q = 0; const n = (len) => { let x = 0; for (let k = 0; k < len; k++) x = x * 256 + bron[q++]; return x; };
      for (let k = 0; k < index.length; k += 2) for (let j = 0; j < index[k + 1] && q + rij <= bron.length; j++) { const soort = W[0] ? n(W[0]) : 1, a = n(W[1]), b = n(W[2]), nr = index[k] + j; if (!plek.has(nr)) plek.set(nr, soort === 1 ? { op: a } : soort === 2 ? { bak: a, nr: b } : null); }
      slot ??= d; p = getal(d.get('Prev'));
    }
  }
  function leesOp(p) {
    const kop = /^\s*(\d+)\s+(\d+)\s+obj/.exec(t.slice(p, p + 40)); if (!kop) stuk('een stukje staat niet op zijn plek');
    const l = lezer(t, p + kop[0].length), d = l.waarde(); l.sla();
    if (!(d instanceof Map) || !t.startsWith('stream', l.i)) return { d };
    let b = l.i + 6; if (t[b] === '\r') b++; if (t[b] === '\n') b++;
    const lang = d.get('Length') instanceof Ref ? getal(haal(d.get('Length').nr).d) : getal(d.get('Length'));
    return { d, inhoud: buffer.subarray(b, b + lang) };
  }
  function haal(nr) {
    if (klaar.has(nr)) return klaar.get(nr);
    const w = plek.get(nr); let uit = { d: new Rauw('null') };
    if (w?.op !== undefined) uit = leesOp(w.op);
    else if (w) {
      const bak = haal(w.bak), tekst = (bak.tekst ??= pakUit(bak.d, bak.inhoud).toString('latin1')), l = lezer(tekst), eerst = getal(bak.d.get('First')); let op = 0;
      for (let k = 0; k <= w.nr; k++) { l.waarde(); op = getal(l.waarde()); }
      uit = { d: lezer(tekst, eerst + op).waarde() };
    }
    klaar.set(nr, uit); return uit;
  }
  const vast = (x) => (x instanceof Ref ? haal(x.nr).d : x);
  if (slot?.has('Encrypt')) stuk('er zit een wachtwoord op');
  const paginas = [], ERFT = ['Resources', 'MediaBox', 'CropBox', 'Rotate'];
  (function loop(ref, geerfd, diep) {
    const d = vast(ref); if (!(d instanceof Map) || diep > 40) stuk('de bladzijden kloppen niet');
    const mee = { ...geerfd }; for (const k of ERFT) if (d.has(k)) mee[k] = d.get(k);
    if (d.has('Kids')) for (const kind of vast(d.get('Kids'))) loop(kind, mee, diep + 1); else paginas.push({ d, mee });
  }(vast(slot.get('Root')).get('Pages'), {}, 0));
  return { haal, vast, paginas, slot, nummers: [...plek].filter(([, w]) => w).map(([nr]) => nr) };
}
// Sommige programma's zetten een ingepakt stukje daarna nog om in gewone letters (ASCII85): vijf letters staan dan voor vier bytes.
function uitLetters(inhoud) {
  const uit = []; let vak = [];
  const klaar = () => { const n = vak.length; while (vak.length < 5) vak.push(84); const x = vak.reduce((a, c) => a * 85 + c, 0); if (n === 1 || x > 0xffffffff) stuk('een stukje is beschadigd'); for (let k = 0; k < n - 1; k++) uit.push(Math.floor(x / 256 ** (3 - k)) % 256); vak = []; };
  for (const c of inhoud) {
    if (c === 0x7e) break;   // het einde: ~>
    if (WIT.has(String.fromCharCode(c))) continue;
    if (c === 0x7a && !vak.length) { uit.push(0, 0, 0, 0); continue; }   // een z staat voor vier nullen
    if (c < 0x21 || c > 0x75) stuk('een stukje is beschadigd');
    vak.push(c - 0x21); if (vak.length === 5) klaar();
  }
  if (vak.length) klaar();
  return Buffer.from(uit);
}
// Pakt een stukje uit. We kennen alleen de gewone manieren van inpakken; een plaatje pakken we nooit uit.
function pakUit(d, inhoud) {
  const f = [d.get('Filter') ?? []].flat();
  if (f[0] instanceof Naam && f[0].n === 'ASCII85Decode') { inhoud = uitLetters(inhoud); f.shift(); if (d.has('DecodeParms')) stuk('het is op een andere manier ingepakt'); }
  if (!f.length) return inhoud;
  if (f.length > 1 || f[0].n !== 'FlateDecode') stuk('het is op een andere manier ingepakt');
  const uit = zlib.inflateSync(inhoud, { finishFlush: zlib.constants.Z_SYNC_FLUSH }), p = [d.get('DecodeParms')].flat()[0], keuze = p instanceof Map ? getal(p.get('Predictor')) : 1;
  if (!(keuze >= 10)) return uit;
  const breed = getal(p.get('Columns')), rijen = Math.floor(uit.length / (breed + 1)), na = Buffer.alloc(rijen * breed);
  for (let r = 0; r < rijen; r++) for (let k = 0; k < breed; k++) { const x = uit[r * (breed + 1) + 1 + k], boven = r ? na[(r - 1) * breed + k] : 0, links = k ? na[r * breed + k - 1] : 0, s = uit[r * (breed + 1)]; na[r * breed + k] = s === 0 ? x : s === 1 ? x + links : s === 2 ? x + boven : stuk('het is op een andere manier ingepakt'); }
  return na;
}

// ==================== TEKST ====================

const hexNaar = (h) => { let uit = ''; for (let i = 0; i + 4 <= h.length; i += 4) uit += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return uit; };
function letters(pdf, font, bak) {
  if (bak.has(font)) return bak.get(font);
  const m = new Map(), ref = font?.get('ToUnicode'); let breed = font?.get('Subtype')?.n === 'Type0' ? 2 : 1;
  if (ref instanceof Ref) {
    const o = pdf.haal(ref.nr), t = pakUit(o.d, o.inhoud).toString('latin1');
    for (const b of t.matchAll(/beginbfchar([^]*?)endbfchar/g)) for (const r of b[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) m.set(parseInt(r[1], 16), hexNaar(r[2]));
    for (const b of t.matchAll(/beginbfrange([^]*?)endbfrange/g)) for (const r of b[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(?:<([0-9a-f]+)>|\[([^\]]*)\])/gi)) { const van = parseInt(r[1], 16), tot = parseInt(r[2], 16); if (r[4] !== undefined) [...r[4].matchAll(/<([0-9a-f]+)>/gi)].forEach((x, i) => m.set(van + i, hexNaar(x[1]))); else { const s = hexNaar(r[3]); for (let c = van; c <= tot && c - van < 65536; c++) m.set(c, s.slice(0, -1) + String.fromCharCode(s.charCodeAt(s.length - 1) + c - van)); } }
  }
  const uit = { m, breed }; bak.set(font, uit); return uit;
}
const bytesVan = (t) => {
  if (t[0] === '<') { const h = t.slice(1, -1).replace(/\s/g, ''); return Buffer.from(h.length % 2 ? `${h}0` : h, 'hex'); }
  const uit = []; for (let i = 1; i < t.length - 1; i++) { if (t[i] !== '\\') { uit.push(t.charCodeAt(i)); continue; } const c = t[++i], o = /^[0-7]{1,3}/.exec(t.slice(i, i + 3)); if (o) { uit.push(parseInt(o[0], 8) & 255); i += o[0].length - 1; } else if (c === '\n') continue; else uit.push({ n: 10, r: 13, t: 9, b: 8, f: 12 }[c] ?? c.charCodeAt(0)); } return Buffer.from(uit);
};
// Alle tekst van een bladzijde. Genoeg om te zien wat voor blad het is; de opmaak doet er niet toe.
function tekstVan(pdf, p, bak = new Map()) {
  let uit = '';
  (function lees(stromen, middelen, diep) {
    const t = stromen.map((r) => { const o = pdf.haal(r.nr); return pakUit(o.d, o.inhoud).toString('latin1'); }).join('\n'), l = lezer(t), fonts = pdf.vast(middelen?.get('Font')), beelden = pdf.vast(middelen?.get('XObject')); let rij = [], font = null;
    const zeg = (x) => { if (!(x instanceof Rauw) || !/^[(<]/.test(x.t)) return; const b = bytesVan(x.t), { m, breed } = font ?? { m: new Map(), breed: 1 }; for (let i = 0; i + breed <= b.length; i += breed) { const c = breed === 2 ? b.readUInt16BE(i) : b[i]; uit += m.get(c) ?? (breed === 1 ? String.fromCharCode(c) : ''); } };
    for (let w = l.waarde(); w !== undefined; w = l.waarde()) {
      if (!(w instanceof Rauw) || /^[-+.\d(<]/.test(w.t)) { rij.push(w); continue; }
      if (w.t === 'Tf' && fonts) font = letters(pdf, pdf.vast(fonts.get(rij[0]?.n)), bak);
      else if (w.t === 'Tj' || w.t === "'" || w.t === '"') zeg(rij.at(-1));
      else if (w.t === 'TJ') for (const x of rij.at(-1) ?? []) { if (x instanceof Rauw && /^-?\d/.test(x.t) && Number(x.t) < -180) uit += ' '; zeg(x); }
      else if (['Td', 'TD', 'Tm', 'T*', 'ET'].includes(w.t)) uit += ' ';
      else if (w.t === 'Do' && beelden && diep < 4) { const r = beelden.get(rij[0]?.n), d = pdf.vast(r); if (d instanceof Map && d.get('Subtype')?.n === 'Form') lees([r], pdf.vast(d.get('Resources')) ?? middelen, diep + 1); }
      rij = [];
    }
  }([pdf.vast(p.d.get('Contents'))].flat().length && p.d.get('Contents') instanceof Ref && !Array.isArray(pdf.vast(p.d.get('Contents'))) ? [p.d.get('Contents')] : pdf.vast(p.d.get('Contents')) ?? [], pdf.vast(p.d.get('Resources') ?? p.mee.Resources), 0));
  return uit.replace(/\s+/g, ' ').trim();
}

// ==================== EEN NIEUWE PDF MAKEN ====================

function schrijf(x, nummer) {
  if (x instanceof Naam) return `/${x.n}`;
  if (x instanceof Rauw) return x.t;
  if (x instanceof Ref) return `${nummer(x.nr)} 0 R`;
  if (Array.isArray(x)) return `[${x.map((y) => schrijf(y, nummer)).join(' ')}]`;
  return `<<${[...x].map(([k, v]) => `/${k} ${schrijf(v, nummer)}`).join('\n')}>>`;
}
// Hier komen de stukjes van een nieuwe pdf in. Aan het eind komt de inhoudsopgave erachter.
function bouwer() {
  const delen = [], plek = []; let lang = 0; const zet = (b) => { const s = typeof b === 'string' ? Buffer.from(b, 'latin1') : b; delen.push(s); lang += s.length; };
  zet('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n');
  return {
    ding(nr, tekst, stroom) { plek[nr] = lang; zet(`${nr} 0 obj\n${tekst}\n`); if (stroom) { zet('stream\n'); zet(stroom); zet('\nendstream\n'); } zet('endobj\n'); },
    // "volgend" is het eerste nummer dat niet is gebruikt
    klaar(volgend, slot) { const start = lang; zet(`xref\n0 ${volgend}\n0000000000 65535 f \n${Array.from({ length: volgend - 1 }, (_, i) => `${String(plek[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${volgend}${slot}>>\nstartxref\n${start}\n%%EOF\n`); return Buffer.concat(delen); },
  };
}
// Geef de nummers van de bladzijden (vanaf 0). Verwijzingen naar de bladzijden die wegvallen, gaan niet mee: ook niet onzichtbaar.
const WEG = new Set(['Parent', 'StructParents', 'StructParent', 'Annots', 'B', 'Tabs']);
function knip(pdf, welke, titel) {
  const nieuw = new Map(), wachtrij = [], { ding, klaar } = bouwer();
  // 1 = de map met bladzijden, 2 = het begin, 3 = de titel
  let volgend = 4; const nummer = (oud) => { if (!nieuw.has(oud)) { nieuw.set(oud, volgend++); wachtrij.push(oud); } return nieuw.get(oud); };
  const kinderen = welke.map((i) => {
    const p = pdf.paginas[i], d = new Map(Object.entries(p.mee)); for (const [k, v] of p.d) if (!WEG.has(k)) d.set(k, v);
    const nr = volgend++; ding(nr, schrijf(new Map([...d, ['Parent', new Rauw('1 0 R')]]), nummer)); return nr;
  });
  while (wachtrij.length) {
    const oud = wachtrij.shift(), o = pdf.haal(oud); let d = o.d;
    if (d instanceof Map) { if (['Page', 'Pages', 'Catalog', 'StructTreeRoot', 'StructElem'].includes(d.get('Type')?.n)) stuk('een blad verwijst naar een ander blad'); d = new Map([...d].filter(([k]) => !WEG.has(k))); if (o.inhoud) d.set('Length', new Rauw(String(o.inhoud.length))); }
    ding(nieuw.get(oud), schrijf(d, nummer), o.inhoud);
  }
  const alsTekst = `<FEFF${[...titel].map((c) => [...Array(c.length)].map((_, i) => c.charCodeAt(i).toString(16).padStart(4, '0')).join('')).join('')}>`;
  ding(1, `<</Type/Pages/Kids[${kinderen.map((n) => `${n} 0 R`).join(' ')}]/Count ${kinderen.length}>>`);
  ding(2, '<</Type/Catalog/Pages 1 0 R/Lang(en)/ViewerPreferences<</DisplayDocTitle true>>>>');
  ding(3, `<</Title ${alsTekst}/Producer(English Hub)>>`);
  return klaar(volgend, '/Root 2 0 R/Info 3 0 R');
}
// Verandert de tekenopdrachten van een pdf, en laat al het andere staan: bladzijden, lettertypen, links, titel en inhoudsopgave. "verander" krijgt
// de opdrachten van een bladzijde als tekst, en geeft de nieuwe terug. Zijn ze nergens anders, dan geeft dit null.
function vervang(pdf, verander) {
  const anders = new Map();
  for (const p of pdf.paginas) {
    const c = p.d.get('Contents'), lijst = pdf.vast(c);
    for (const r of Array.isArray(lijst) ? lijst : [c]) { if (!(r instanceof Ref) || anders.has(r.nr)) continue; const o = pdf.haal(r.nr), was = pakUit(o.d, o.inhoud).toString('latin1'), wordt = verander(was); if (wordt !== was) anders.set(r.nr, zlib.deflateSync(Buffer.from(wordt, 'latin1'))); }
  }
  if (!anders.size) return null;
  const nieuw = new Map(), wachtrij = [], nummer = (oud) => { if (!nieuw.has(oud)) { nieuw.set(oud, nieuw.size + 1); wachtrij.push(oud); } return nieuw.get(oud); }, { ding, klaar } = bouwer();
  const slot = ['Root', 'Info', 'ID'].filter((k) => pdf.slot.has(k)).map((k) => `/${k} ${schrijf(pdf.slot.get(k), nummer)}`).join('');
  while (wachtrij.length) {
    const oud = wachtrij.shift(), o = pdf.haal(oud), stroom = anders.get(oud) ?? o.inhoud; let { d } = o;
    if (stroom) { d = new Map(d); if (anders.has(oud)) { d.delete('DecodeParms'); d.set('Filter', new Naam('FlateDecode')); } d.set('Length', new Rauw(String(stroom.length))); }
    ding(nieuw.get(oud), schrijf(d, nummer), stroom);
  }
  return klaar(nieuw.size + 1, slot);
}

// pdfkeur.js leest met hetzelfde gereedschap
module.exports = { open, tekstVan, knip, vervang, lezer, pakUit, letters, bytesVan, getal, Naam, Ref, Rauw };
