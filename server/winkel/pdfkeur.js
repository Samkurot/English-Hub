'use strict';

// Docentenbibliotheek: mag deze pdf als gratis leerlingwerkblad op de website?
//
// Een pdf kan meer bevatten dan je ziet. Daarom kijken we vóór het vrijgeven ook naar wat verborgen is:
//   - lagen, opmerkingen, bijlagen, formulieren en programma's
//   - de eigenschappen van het bestand, en tekst die alleen een schermlezer hoort
//   - oude stukken die nog in het bestand zitten, bijvoorbeeld een vorige versie
//   - onzichtbare tekst: doorzichtig, in de kleur van het papier, buiten het blad of achter een plaatje
//   - bladzijden voor de docent, zoals een antwoordblad
//
// Vinden we iets? Dan geven we de pdf niet vrij. Kunnen we de pdf niet helemaal lezen, dan ook niet.
// Deze controle ziet niet alles: staat een antwoord gewoon leesbaar in een opdracht, dan zie je dat alleen door zelf te kijken.

const Knip = require('./pdfknip');
const { Naam, Ref, Rauw, getal } = Knip;

const REGELS = 1;   // verandert de controle, dan kijken we alles opnieuw na
const TEKST = {
  lagen: 'Er zitten lagen in. In een laag kan iets staan dat je niet ziet.', opmerkingen: 'Er staan opmerkingen of notities in.', formulier: 'Er zit een formulier in. Daarin kunnen antwoorden staan.',
  bijlage: 'Er zit een ander bestand in de pdf.', programma: 'Er zit een programma of een automatische actie in.', eigenschappen: 'In de eigenschappen van het bestand staat iets over antwoorden of de docent.',
  alternatief: 'In de tekst voor een schermlezer staat iets over antwoorden of de docent.', resten: 'Er zitten nog oude stukken in het bestand die je niet ziet.',
  onzichtbaar: 'Er staat onzichtbare tekst in.', papierkleur: 'Er staat tekst in dezelfde kleur als de achtergrond.', buiten: 'Er staat tekst buiten het blad.', erachter: 'Er staat tekst achter een plaatje of een vlak.', minuscuul: 'Er staat tekst in die te klein is om te lezen.',
  docentblad: 'Er zitten bladzijden voor de docent in.', zelfdeblad: 'Een bladzijde is hetzelfde als een blad uit het antwoordmodel.', slot: 'Er zit een wachtwoord op.', onleesbaar: 'Deze pdf kunnen we niet helemaal nakijken.',
};

// ==================== WOORDEN DIE BIJ EEN DOCENT HOREN ====================

// In sommige pdf's staat elke letter los. Daarom vergelijken we zonder spaties. We letten op hoofdletters: "Antwoorden:" is een kop,
// maar in een oefenzin mag best "voor de docent" staan, en een les kan "Korte antwoorden" heten.
const plat = (t) => String(t ?? '').replace(/\s+/g, '');
const KOP = /^(\d+(\/\d+)?)?(EnglishHub[·|]?)?(Voordedocent|Forteachers?only|Antwoord(en|blad|model)|Answers(?!the)|Answerkey|Nakijkmodel|Teacher['’]?s?(guide|notes|copy|book)|Docentenhandleiding)/i;
const OVERAL = /Voordedocent|VOORDEDOCENT|Antwoorden:|ANTWOORDEN|Antwoordmodel|Nakijkmodel|Answer[Kk]ey|ANSWERKEY|Answersfortheteacher|Teacher['’]?s?([Gg]uide|[Nn]otes|[Cc]opy|[Bb]ook)|Docentenhandleiding|Modelanswers?|Voorleeslijst|Correctiemodel/;
const isDocent = (tekst) => { const t = plat(tekst); return KOP.test(t) || OVERAL.test(t); };
const VERDACHT = /answer|antwoord|solution|teacher|docent|nakijk|correctie/i;

// ==================== WAT STAAT ER OP EEN BLAD, EN ZIE JE HET OOK? ====================

const maal = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const punt = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const kader = (punten) => [Math.min(...punten.map((p) => p[0])), Math.min(...punten.map((p) => p[1])), Math.max(...punten.map((p) => p[0])), Math.max(...punten.map((p) => p[1]))];
const erin = (k, [x, y], ruim = 0) => x >= k[0] - ruim && x <= k[2] + ruim && y >= k[1] - ruim && y <= k[3] + ruim;
const EEN = [1, 0, 0, 1, 0, 0];
// Een kleur als [rood, groen, blauw] van 0 tot 1. null = een patroon of een andere kleur die we niet kennen.
const kleur = (n) => (n.some((x) => !Number.isFinite(x)) ? null : n.length === 1 ? [n[0], n[0], n[0]] : n.length === 3 ? n : n.length === 4 ? [0, 1, 2].map((i) => (1 - n[i]) * (1 - n[3])) : null);
const licht = (k) => { const f = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(k[0]) + 0.7152 * f(k[1]) + 0.0722 * f(k[2]); };
const contrast = (a, b) => { const [x, y] = [licht(a), licht(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

function bekijkBlad(pdf, p, bak) {
  const blad = (pdf.vast(p.d.get('CropBox') ?? p.mee.CropBox ?? p.d.get('MediaBox') ?? p.mee.MediaBox) ?? []).map((x) => getal(pdf.vast(x))), ding = [], mis = new Set();
  let tekst = '', nr = 0;
  function lees(stromen, middelen, begin, diep) {
    const t = stromen.map((r) => { const o = pdf.haal(r.nr); return Knip.pakUit(o.d, o.inhoud).toString('latin1'); }).join('\n'), l = Knip.lezer(t);
    const uit = (soort) => pdf.vast(middelen?.get(soort)), fonts = uit('Font'), beelden = uit('XObject'), standen = uit('ExtGState');
    let s = { m: begin, vul: [0, 0, 0], dek: 1, font: null, maat: 0, wijze: 0, knip: null, regel: 0 }, tm = EEN, lijn = EEN, rij = [], pad = [], vlak = null, straks = false; const stapel = [];
    const n = (i) => getal(rij[i]), alle = () => rij.map(getal);
    const zeg = (delen) => {
      let woord = ''; const { m, breed } = s.font ?? { m: new Map(), breed: 1 };
      for (const x of delen) { if (!(x instanceof Rauw)) continue; if (!/^[(<]/.test(x.t)) { if (Number(x.t) < -180) woord += ' '; continue; } const b = Knip.bytesVan(x.t); for (let i = 0; i + breed <= b.length; i += breed) { const c = breed === 2 ? b.readUInt16BE(i) : b[i]; woord += m.get(c) ?? (breed === 1 ? String.fromCharCode(c) : ''); } }
      tekst += woord;
      if (!woord.trim()) return;
      const h = maal(tm, s.m), plek = punt(h, 0, 0), hoog = Math.abs(s.maat) * Math.hypot(h[2], h[3]);
      ding.push({ soort: 'tekst', nr: nr++, woord, plek: [plek[0] + hoog * 0.15, plek[1] + hoog * 0.25], hoog, vul: s.vul, dek: s.dek, wijze: s.wijze, knip: s.knip });
    };
    const verf = () => { for (const k of pad) ding.push({ soort: 'vlak', nr: nr++, kader: s.knip ? snij(k, s.knip) : k, vul: s.vul, dek: s.dek, recht: vlak === null }); };
    const klaar = () => { if (straks && pad.length === 1) s = { ...s, knip: s.knip ? snij(pad[0], s.knip) : pad[0] }; straks = false; pad = []; vlak = null; };
    for (let w = l.waarde(); w !== undefined; w = l.waarde()) {
      if (!(w instanceof Rauw) || /^[-+.\d(<]/.test(w.t)) { rij.push(w); continue; }
      switch (w.t) {
        case 'q': stapel.push(s); break;
        case 'Q': s = stapel.pop() ?? s; break;
        case 'cm': s = { ...s, m: maal(alle(), s.m) }; break;
        case 'gs': { const g = pdf.vast(standen?.get(rij[0]?.n)); if (g instanceof Map && g.has('ca')) s = { ...s, dek: getal(pdf.vast(g.get('ca'))) }; break; }
        case 'g': case 'rg': case 'k': s = { ...s, vul: kleur(alle()) }; break;
        case 'cs': s = { ...s, vul: [0, 0, 0] }; break;
        case 'sc': case 'scn': s = { ...s, vul: rij.some((x) => x instanceof Naam) ? null : kleur(alle()) }; break;
        case 'BT': tm = lijn = EEN; break;
        case 'Tf': s = { ...s, font: fonts ? Knip.letters(pdf, pdf.vast(fonts.get(rij[0]?.n)), bak) : null, maat: n(1) }; break;
        case 'Tr': s = { ...s, wijze: n(0) }; break;
        case 'TL': s = { ...s, regel: n(0) }; break;
        case 'Tm': tm = lijn = alle(); tekst += ' '; break;
        case 'TD': s = { ...s, regel: -n(1) }; /* en dan hetzelfde als Td */ // eslint-disable-next-line no-fallthrough
        case 'Td': tm = lijn = maal([1, 0, 0, 1, n(0), n(1)], lijn); tekst += ' '; break;
        case 'T*': tm = lijn = maal([1, 0, 0, 1, 0, -s.regel], lijn); tekst += ' '; break;
        case 'Tj': zeg([rij.at(-1)]); break;
        case "'": case '"': tm = lijn = maal([1, 0, 0, 1, 0, -s.regel], lijn); tekst += ' '; zeg([rij.at(-1)]); break;
        case 'TJ': zeg(Array.isArray(rij.at(-1)) ? rij.at(-1) : []); break;
        case 'ET': tekst += ' '; break;
        case 're': { const [x, y, b, h] = alle(); pad.push(kader([[x, y], [x + b, y], [x, y + h], [x + b, y + h]].map((q) => punt(s.m, ...q)))); break; }
        case 'm': case 'l': case 'c': case 'v': case 'y': { const a = alle(); for (let i = 0; i + 1 < a.length; i += 2) { const q = punt(s.m, a[i], a[i + 1]); if (vlak === null) { vlak = [q[0], q[1], q[0], q[1]]; pad.push(vlak); } else { vlak[0] = Math.min(vlak[0], q[0]); vlak[1] = Math.min(vlak[1], q[1]); vlak[2] = Math.max(vlak[2], q[0]); vlak[3] = Math.max(vlak[3], q[1]); } } break; }
        case 'W': case 'W*': straks = true; break;
        case 'f': case 'F': case 'f*': case 'B': case 'B*': case 'b': case 'b*': verf(); klaar(); break;
        case 'S': case 's': case 'n': klaar(); break;
        case 'sh': ding.push({ soort: 'vlak', nr: nr++, kader: s.knip ?? blad, vul: null, dek: s.dek, recht: true }); break;
        case 'ID': { const e = /\sEI(?=\s)/g; e.lastIndex = l.i; const m = e.exec(t); if (!m) throw new Error('een plaatje is niet af'); l.i = m.index + 3; ding.push({ soort: 'vlak', nr: nr++, kader: kader([[0, 0], [1, 1], [0, 1], [1, 0]].map((q) => punt(s.m, ...q))), vul: null, dek: s.dek, recht: true }); break; }
        case 'Do': {
          const r = beelden?.get(rij[0]?.n), d = pdf.vast(r);
          if (!(d instanceof Map)) break;
          if (d.has('OC')) mis.add('lagen');
          if (d.get('Subtype')?.n === 'Form') { if (diep > 8) throw new Error('te veel lagen in elkaar'); const m = pdf.vast(d.get('Matrix')); lees([r], pdf.vast(d.get('Resources')) ?? middelen, m ? maal(m.map((x) => getal(pdf.vast(x))), s.m) : s.m, diep + 1); }
          else { const k = kader([[0, 0], [1, 1], [0, 1], [1, 0]].map((q) => punt(s.m, ...q))); ding.push({ soort: 'vlak', nr: nr++, kader: s.knip ? snij(k, s.knip) : k, vul: null, dek: d.has('SMask') || d.has('Mask') || d.get('ImageMask')?.t === 'true' ? 0.5 : s.dek, recht: true }); }
          break;
        }
        default:
      }
      rij = [];
    }
  }
  const inhoud = p.d.get('Contents'), stromen = Array.isArray(pdf.vast(inhoud)) ? pdf.vast(inhoud) : inhoud instanceof Ref ? [inhoud] : [];
  lees(stromen, pdf.vast(p.d.get('Resources') ?? p.mee.Resources), EEN, 0);

  const vlakken = ding.filter((d) => d.soort === 'vlak'), WIT = [1, 1, 1], gevonden = [];
  const vind = (code, d) => { mis.add(code); gevonden.push({ code, woord: d.woord.trim().slice(0, 40) }); };
  for (const d of ding) if (d.soort === 'tekst' && /[\p{L}\p{N}]/u.test(d.woord)) {
    if ([3, 7].includes(d.wijze) || d.dek < 0.06) { vind('onzichtbaar', d); continue; }
    if (d.hoog < 1.5) { vind('minuscuul', d); continue; }
    if (blad.length === 4 && !erin([Math.min(blad[0], blad[2]), Math.min(blad[1], blad[3]), Math.max(blad[0], blad[2]), Math.max(blad[1], blad[3])], d.plek, 3)) { vind('buiten', d); continue; }
    if (d.knip && !erin(d.knip, d.plek, 3 + d.hoog)) { vind('buiten', d); continue; }
    // Wat ligt eronder, en wat ligt erbovenop?
    const onder = vlakken.findLast((v) => v.nr < d.nr && v.dek > 0.5 && v.kader[2] - v.kader[0] > d.hoog * 0.6 && v.kader[3] - v.kader[1] > d.hoog * 0.6 && erin(v.kader, d.plek)), erop = vlakken.find((v) => v.nr > d.nr && v.dek > 0.9 && v.recht && erin(v.kader, d.plek, -0.5) && v.kader[2] - v.kader[0] > d.hoog && v.kader[3] - v.kader[1] > d.hoog * 0.6);
    if (erop) { vind('erachter', d); continue; }
    if (d.vul && (!onder || onder.vul) && contrast(d.vul, onder?.vul ?? WIT) < 1.12) vind('papierkleur', d);
  }
  return { tekst: tekst.replace(/\s+/g, ' ').trim(), mis: [...mis], gevonden };
}
const snij = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];

// ==================== DE HELE PDF ====================

const leesTekst = (x) => { if (!(x instanceof Rauw) || !/^[(<]/.test(x.t)) return ''; const b = Knip.bytesVan(x.t); if (b[0] === 0xfe && b[1] === 0xff) { let u = ''; for (let i = 2; i + 1 < b.length; i += 2) u += String.fromCharCode(b.readUInt16BE(i)); return u; } return b.toString('latin1'); };

// Geeft { goed, soort, paginas, docent, redenen, vondst, titel }
//   soort    leerling, docent, gemengd of onbekend
//   anders   teksten van bladen die zeker voor de docent zijn, bijvoorbeeld uit het antwoordmodel
function keur(inhoud, { anders = new Set() } = {}) {
  const redenen = new Set(), vondst = [];
  try {
    const pdf = Knip.open(inhoud), top = pdf.vast(pdf.slot.get('Root')), info = pdf.vast(pdf.slot.get('Info'));
    if (top.has('OCProperties')) redenen.add('lagen');
    if (top.has('AcroForm')) redenen.add('formulier');
    if (top.has('AA') || top.has('Collection')) redenen.add('programma');
    const eerst = pdf.vast(top.get('OpenAction')); if (eerst instanceof Map && !['GoTo'].includes(pdf.vast(eerst.get('S'))?.n)) redenen.add('programma');
    const namen = pdf.vast(top.get('Names')); if (namen instanceof Map) { if (namen.has('EmbeddedFiles')) redenen.add('bijlage'); if (namen.has('JavaScript')) redenen.add('programma'); }
    if (top.has('AF')) redenen.add('bijlage');

    // ---- De eigenschappen ----
    const woorden = info instanceof Map ? [...info].map(([k, v]) => [k, leesTekst(pdf.vast(v))]) : [], xmp = top.get('Metadata') instanceof Ref ? pdf.haal(top.get('Metadata').nr) : null;
    if (xmp?.inhoud) woorden.push(['XMP', Knip.pakUit(xmp.d, xmp.inhoud).toString('utf8').replace(/<[^>]+>/g, ' ')]);
    for (const [k, w] of woorden) if (VERDACHT.test(w.replace(/short answers?/gi, ''))) { redenen.add('eigenschappen'); vondst.push(`${k}: ${w.trim().slice(0, 60)}`); }

    // ---- Alles waar de pdf naar verwijst. Wat overblijft, is een rest die niemand ziet. ----
    const gezien = new Set(), rij = [pdf.slot.get('Root'), pdf.slot.get('Info')], alt = [];
    for (const bak of pdf.nummers) if (pdf.haal(bak).d instanceof Map && ['XRef', 'ObjStm'].includes(pdf.haal(bak).d.get('Type')?.n)) gezien.add(bak);
    while (rij.length) {
      const x = rij.pop();
      if (x instanceof Ref) { if (!gezien.has(x.nr)) { gezien.add(x.nr); rij.push(pdf.haal(x.nr).d); } } else if (Array.isArray(x)) rij.push(...x);
      else if (x instanceof Map) {
        if (x.get('Type')?.n === 'Filespec' || x.get('Type')?.n === 'EmbeddedFile') redenen.add('bijlage');
        if (['JavaScript', 'Launch', 'SubmitForm', 'ImportData'].includes(x.get('S')?.n)) redenen.add('programma');
        for (const [k, v] of x) { if (['Alt', 'ActualText', 'E', 'Contents', 'T', 'TU'].includes(k) && v instanceof Rauw) alt.push(leesTekst(v)); rij.push(v); }
      }
    }
    // Een los kleurprofiel is geen inhoud: het begint met vaste letters en er kan geen tekst in staan
    const profiel = (o) => { try { return Knip.pakUit(o.d, o.inhoud).toString('latin1', 36, 40) === 'acsp'; } catch { return false; } };
    if (pdf.nummers.some((nr) => { if (gezien.has(nr)) return false; const o = pdf.haal(nr); if (o.inhoud?.length && profiel(o)) return false; return o.inhoud?.length > 0 || o.d instanceof Map && ['Page', 'Pages', 'Annot', 'Catalog', 'Font'].includes(o.d.get('Type')?.n); })) redenen.add('resten');
    const verdachtAlt = alt.find((a) => VERDACHT.test(a.replace(/short answers?/gi, '')) || isDocent(a)); if (verdachtAlt) { redenen.add('alternatief'); vondst.push(verdachtAlt.slice(0, 60)); }

    // ---- De bladzijden ----
    const letters = new Map(), docent = [];
    pdf.paginas.forEach((p, i) => {
      const blad = bekijkBlad(pdf, p, letters);
      for (const r of blad.mis) redenen.add(r);
      for (const g of blad.gevonden.slice(0, 2)) vondst.push(`blad ${i + 1}: “${g.woord}”`);
      for (const a of pdf.vast(p.d.get('Annots')) ?? []) { const d = pdf.vast(a), soort = pdf.vast(d?.get?.('Subtype'))?.n; if (soort === 'Widget') redenen.add('formulier'); else if (soort === 'FileAttachment') redenen.add('bijlage'); else if (soort !== 'Link') redenen.add('opmerkingen'); }
      if (p.d.has('AA')) redenen.add('programma');
      if (isDocent(blad.tekst)) docent.push(i + 1); else if (blad.tekst.length > 80 && anders.has(plat(blad.tekst))) { docent.push(i + 1); redenen.add('zelfdeblad'); }
    });
    if (docent.length) redenen.add('docentblad');
    const soort = !docent.length ? 'leerling' : docent.length === pdf.paginas.length ? 'docent' : 'gemengd';
    return { goed: !redenen.size, soort, paginas: pdf.paginas.length, docent, redenen: [...redenen], vondst: vondst.slice(0, 6), titel: woorden.find(([k]) => k === 'Title')?.[1] ?? '' };
  } catch (fout) { return { goed: false, soort: 'onbekend', paginas: null, docent: [], redenen: [/wachtwoord/.test(fout.message) ? 'slot' : 'onleesbaar'], vondst: [fout.message.slice(0, 80)], titel: '' }; }
}
// De teksten van alle docentbladen in een antwoordmodel. Staat zo'n blad ook in een leerling-pdf, dan zien we dat.
function docentbladen(inhoud) {
  try { const pdf = Knip.open(inhoud), letters = new Map(), teksten = pdf.paginas.map((p) => plat(Knip.tekstVan(pdf, p, letters))), alles = teksten.every((t) => /Voordedocent/i.test(t)); return new Set(teksten.filter((t) => t.length > 80 && (alles || isDocent(t)))); } catch { return new Set(); }
}

module.exports = { REGELS, TEKST, keur, docentbladen, isDocent, bekijkBlad };
