'use strict';

// English Hub: de rekenregels van de hulpmiddelen. Hier staat alleen het denkwerk, geen knoppen en geen opmaak.
// Zo kan server/proef/tools.test.js elke regel los nakijken. De hulpmiddelen zelf staan in de andere bestanden in js/tools.
//
// Waar toeval nodig is, geef je een getal mee (zaad). Hetzelfde zaad geeft altijd hetzelfde blad.
// Zo blijven een puzzel en zijn oplossing bij elkaar, ook als je het blad nog een keer maakt.

const Reken = (() => {
  // ---------- Toeval ----------
  function toeval(zaad) { let s = (Number(zaad) || 1) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const nieuwZaad = () => Math.floor(Math.random() * 1e9) + 1;
  function hussel(rij, kans) { const uit = [...rij]; for (let i = uit.length - 1; i > 0; i -= 1) { const j = Math.floor(kans() * (i + 1)); [uit[i], uit[j]] = [uit[j], uit[i]]; } return uit; }

  // ---------- Woorden ----------
  const woordenIn = (tekst) => String(tekst ?? '').match(/[\p{L}\p{M}\p{N}]+(?:[’'-][\p{L}\p{M}\p{N}]+)*/gu) ?? [];
  // Voor een puzzel: alleen letters, in hoofdletters. Een accent valt weg, want in een vakje past één letter.
  const letters = (woord) => String(woord ?? '').replace(/^to (?=\S)/i, '').replace(/ß/g, 'ss').replace(/[æÆ]/g, 'ae').replace(/[øØ]/g, 'o').normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^A-Z]/g, '');

  // ---------- Leestijd ----------
  function leestijd(tekst, tempo) { const aantal = woordenIn(tekst).length; return { aantal, seconden: tempo > 0 ? Math.round((aantal / tempo) * 60) : 0 }; }

  // ---------- Gatentekst ----------
  // Knipt een tekst in stukjes: woorden (met een nummer) en alles wat ertussen staat.
  function stukken(tekst) { const uit = []; let vorige = 0, nr = 0; for (const m of String(tekst).matchAll(/[\p{L}\p{M}\p{N}]+(?:[’'-][\p{L}\p{M}\p{N}]+)*/gu)) { if (m.index > vorige) uit.push({ tekst: tekst.slice(vorige, m.index) }); uit.push({ woord: m[0], nr: nr++ }); vorige = m.index + m[0].length; } if (vorige < tekst.length) uit.push({ tekst: tekst.slice(vorige) }); return uit; }
  // Welke woorden gaan eruit? regel 'elke' met n, of regel 'lijst' met woorden. De eerste zin blijft heel, zodat de lezer weet waar het over gaat.
  function kiesGaten(tekst, { regel, n = 7, lijst = [], eersteZinHeel = true }) {
    const s = stukken(tekst), gaten = new Set(); let begin = 0;
    if (eersteZinHeel && regel === 'elke') { let lang = 0; for (const x of s) { lang += (x.woord ?? x.tekst).length; if (x.woord !== undefined) begin = x.nr + 1; if (x.tekst && /[.!?](\s|$)/.test(x.tekst)) break; } if (lang >= tekst.length) begin = 0; }
    if (regel === 'elke') { let teller = 0; for (const x of s) if (x.woord !== undefined && x.nr >= begin) { teller += 1; if (teller % n === 0) gaten.add(x.nr); } } else { const klein = new Set(lijst.map((w) => w.toLowerCase())); for (const x of s) if (x.woord !== undefined && klein.has(x.woord.toLowerCase())) gaten.add(x.nr); }
    return gaten;
  }

  // ---------- Een zin husselen ----------
  // Staat er een streep in de zin (She / is going / to the shop)? Dan blijven die delen heel.
  const BEGIN = new Set("the a an he she it we you they my your his her our their this that these those there here what when where who whose why how which do does did is are was were am can could will would shall should may might must have has had if in on at to every each some many most all both no not please after before because although while since until yesterday today tomorrow last next two three don't doesn't didn't isn't aren't can't let's nobody somebody everyone people children".split(' '));
  function husselZin(zin, kans) {
    const schoon = String(zin).trim().replace(/\s+/g, ' '), einde = schoon.match(/[.!?]+$/)?.[0] ?? '', kaal = schoon.slice(0, schoon.length - einde.length), delen = (kaal.includes('/') ? kaal.split('/') : kaal.split(' ')).map((d) => d.trim()).filter(Boolean), origineel = delen.join(' ') + einde;
    const verschillend = new Set(delen.map((d) => d.toLowerCase())).size; if (delen.length < 3 || verschillend < 2) return { delen, origineel, fout: 'Deze zin heeft te weinig delen om te husselen.' };
    let uit = delen; for (let i = 0; i < 40; i += 1) { uit = hussel(delen, kans); if (uit.join(' ').toLowerCase() !== delen.join(' ').toLowerCase()) break; }
    if (uit.join(' ').toLowerCase() === delen.join(' ').toLowerCase()) uit = [...delen.slice(1), delen[0]];
    // De hoofdletter van het eerste woord verklapt het begin. Bij gewone beginwoorden maken we hem klein. Een naam zoals Tom laten we staan.
    return { delen: uit.map((d) => (d === delen[0] && BEGIN.has(d.split(' ')[0].toLowerCase()) ? d[0].toLowerCase() + d.slice(1) : d)), origineel, einde };
  }

  // ---------- Bingo ----------
  function bingo(woorden, { maat = 4, aantal = 24, vrij = false }, kans) {
    const vakken = maat * maat - (vrij && maat % 2 ? 1 : 0), uniek = [...new Map(woorden.map((w) => [w.toLowerCase(), w])).values()];
    if (uniek.length < vakken) return { fout: `Voor een kaart van ${maat} bij ${maat} heb je ${vakken} verschillende woorden nodig. Je hebt er ${uniek.length}.` };
    // Hoeveel verschillende kaarten zijn er? Bij precies genoeg woorden staat op elke kaart hetzelfde, alleen op een andere plek. Dan heeft iedereen tegelijk een volle kaart.
    const kaarten = [], gezien = new Set(); let pogingen = 0;
    while (kaarten.length < aantal && pogingen < aantal * 60) { pogingen += 1; const kaart = hussel(uniek, kans).slice(0, vakken), sleutel = kaart.join('|'); if (gezien.has(sleutel)) continue; gezien.add(sleutel); if (vrij && maat % 2) kaart.splice((maat * maat - 1) / 2, 0, null); kaarten.push(kaart); }
    return { kaarten, afroep: hussel(uniek, kans), ...(uniek.length < vakken * 1.5 && { tip: `Tip: met ${Math.ceil(vakken * 1.5)} of meer woorden lijken de kaarten minder op elkaar.` }) };
  }

  // ---------- Kruiswoordpuzzel ----------
  // woorden: [[woord, aanwijzing], ...]. We leggen het langste woord neer en zoeken voor elk volgend woord een kruising.
  function kruiswoord(woorden, kans, { rondes = 60, grootst = 22 } = {}) {
    const goed = [], weg = []; for (const [woord, tip] of woorden) { const w = letters(woord); if (w.length < 2 || w.length > grootst) weg.push([woord, w.length < 2 ? 'te kort' : 'te lang']); else if (goed.some((g) => g.w === w)) weg.push([woord, 'staat er al in']); else goed.push({ w, woord, tip }); }
    let beste = null;
    for (let ronde = 0; ronde < rondes && goed.length; ronde += 1) {
      const rij = hussel(goed, kans).sort((a, b) => b.w.length - a.w.length + (kans() - 0.5) * 3), vak = new Map(), ligt = [], plek = (x, y) => `${x},${y}`;
      const past = (w, x, y, dx, dy) => {
        if (vak.has(plek(x - dx, y - dy)) || vak.has(plek(x + dx * w.length, y + dy * w.length))) return 0; let kruis = 0;
        for (let i = 0; i < w.length; i += 1) { const px = x + dx * i, py = y + dy * i, al = vak.get(plek(px, py)); if (al) { if (al.l !== w[i] || al[dx ? 'h' : 'v']) return 0; kruis += 1; } else if (vak.has(plek(px + dy, py + dx)) || vak.has(plek(px - dy, py - dx))) return 0; }
        return kruis;
      };
      const leg = (g, x, y, dx, dy) => { for (let i = 0; i < g.w.length; i += 1) { const p = plek(x + dx * i, y + dy * i), al = vak.get(p) ?? { l: g.w[i] }; al[dx ? 'h' : 'v'] = true; vak.set(p, al); } ligt.push({ ...g, x, y, dx, dy }); };
      const maten = () => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const l of ligt) { a = Math.min(a, l.x); b = Math.min(b, l.y); c = Math.max(c, l.x + l.dx * (l.w.length - 1)); d = Math.max(d, l.y + l.dy * (l.w.length - 1)); } return [a, b, c, d]; };
      leg(rij[0], 0, 0, 1, 0); let over = rij.slice(1);
      for (let keer = 0; keer < 3 && over.length; keer += 1) {
        const nog = [];
        for (const g of over) {
          let top = null; const [a, b, c, d] = maten();
          for (const l of ligt) for (let i = 0; i < l.w.length; i += 1) for (let j = 0; j < g.w.length; j += 1) if (l.w[i] === g.w[j]) {
            const dx = l.dy, dy = l.dx, x = l.x + l.dx * i - dx * j, y = l.y + l.dy * i - dy * j, kruis = past(g.w, x, y, dx, dy); if (!kruis) continue;
            const br = Math.max(c, x + dx * (g.w.length - 1)) - Math.min(a, x) + 1, ho = Math.max(d, y + dy * (g.w.length - 1)) - Math.min(b, y) + 1; if (br > grootst || ho > grootst) continue;
            const score = kruis * 12 - br * ho * 0.08 - Math.abs(br - ho) * 0.6 + kans(); if (!top || score > top.score) top = { score, x, y, dx, dy };
          }
          if (top) leg(g, top.x, top.y, top.dx, top.dy); else nog.push(g);
        }
        if (nog.length === over.length) break; over = nog;
      }
      const [a, b, c, d] = maten(), score = ligt.length * 1000 - (c - a + 1) * (d - b + 1);
      if (!beste || score > beste.score) beste = { score, ligt, over, a, b, breed: c - a + 1, hoog: d - b + 1 };
      if (beste.over.length === 0 && ronde > 24) break;
    }
    if (!beste) return { fout: 'Vul minstens twee woorden in van twee letters of meer.', weg };
    if (beste.ligt.length < 2) return { fout: 'Deze woorden hebben geen letter gemeen. Kies andere woorden, dan kunnen ze elkaar kruisen.', weg };
    const rooster = Array.from({ length: beste.hoog }, () => Array(beste.breed).fill(null)), lig = beste.ligt.map((l) => ({ ...l, x: l.x - beste.a, y: l.y - beste.b }));
    for (const l of lig) for (let i = 0; i < l.w.length; i += 1) rooster[l.y + l.dy * i][l.x + l.dx * i] = { letter: l.w[i] };
    let nr = 0; for (let y = 0; y < beste.hoog; y += 1) for (let x = 0; x < beste.breed; x += 1) { const hier = lig.filter((l) => l.x === x && l.y === y); if (hier.length) { nr += 1; rooster[y][x].nr = nr; for (const l of hier) l.nr = nr; } }
    const rij = (dx) => lig.filter((l) => l.dx === dx).sort((p, q) => p.nr - q.nr).map(({ nr: n, w, woord, tip, x, y }) => ({ nr: n, letters: w, woord, tip, x, y }));
    return { rooster, across: rij(1), down: rij(0), weg: [...weg, ...beste.over.map((g) => [g.woord, 'past niet in het raster'])] };
  }

  // ---------- Woordzoeker ----------
  const RICHTING = { eenvoudig: [[1, 0], [0, 1]], schuin: [[1, 0], [0, 1], [1, 1], [1, -1]], alles: [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]] };
  const vindIn = (rooster, w) => { const plekken = []; for (let y = 0; y < rooster.length; y += 1) for (let x = 0; x < rooster[0].length; x += 1) for (const [dx, dy] of RICHTING.alles) { let i = 0; while (i < w.length && rooster[y + dy * i]?.[x + dx * i] === w[i]) i += 1; if (i === w.length) plekken.push([x, y, dx, dy]); } return plekken; };
  function woordzoeker(woorden, { maat = 12, richting = 'schuin' }, kans) {
    const goed = [], weg = []; for (const woord of woorden) { const w = letters(woord); if (w.length < 3) weg.push([woord, 'te kort: gebruik minstens 3 letters']); else if (w.length > maat) weg.push([woord, `te lang voor een raster van ${maat}`]); else if (goed.some((g) => g.w === w)) weg.push([woord, 'staat er al in']); else if (goed.some((g) => g.w.includes(w) || w.includes(g.w))) weg.push([woord, 'zit in een ander woord']); else goed.push({ w, woord }); }
    if (!goed.length) return { fout: 'Vul minstens één woord in van drie letters of meer.', weg };
    let beste = null;
    for (let ronde = 0; ronde < 40; ronde += 1) {
      const r = Array.from({ length: maat }, () => Array(maat).fill('')), ligt = [], over = [];
      for (const g of hussel(goed, kans).sort((a, b) => b.w.length - a.w.length)) {
        let klaar = false;
        for (let p = 0; p < 160 && !klaar; p += 1) {
          const [dx, dy] = RICHTING[richting][Math.floor(kans() * RICHTING[richting].length)], x = Math.floor(kans() * maat), y = Math.floor(kans() * maat), ex = x + dx * (g.w.length - 1), ey = y + dy * (g.w.length - 1);
          if (ex < 0 || ey < 0 || ex >= maat || ey >= maat) continue; if ([...g.w].some((l, i) => { const al = r[y + dy * i][x + dx * i]; return al && al !== l; })) continue;
          [...g.w].forEach((l, i) => { r[y + dy * i][x + dx * i] = l; }); ligt.push({ ...g, x, y, dx, dy }); klaar = true;
        }
        if (!klaar) over.push(g);
      }
      // De lege vakken krijgen letters uit de woorden zelf. We kijken na of elk woord maar op één plek staat.
      const bron = goed.map((g) => g.w).join('') + 'ETAOINSRHLDU'; let vol = null;
      for (let p = 0; p < 12; p += 1) { const proef = r.map((rij) => rij.map((l) => l || bron[Math.floor(kans() * bron.length)])); if (ligt.every((l) => vindIn(proef, l.w).length === ([...l.w].reverse().join('') === l.w ? 2 : 1))) { vol = proef; break; } }
      if (vol && (!beste || ligt.length > beste.ligt.length)) beste = { rooster: vol, ligt, over }; if (beste && !beste.over.length) break;
    }
    if (!beste) return { fout: 'Deze woorden passen niet goed samen in dit raster. Kies een groter raster of minder woorden.', weg };
    return { rooster: beste.rooster, ligt: beste.ligt, weg: [...weg, ...beste.over.map((g) => [g.woord, 'past er niet meer bij'])] };
  }

  // ---------- Groepen ----------
  // per: zoveel in een groep (dan verdelen we de rest). groepen: zoveel groepen. De groepen schelen nooit meer dan één leerling.
  function verdeel(wie, { per, groepen }, kans) {
    const n = wie.length; if (!n) return { fout: 'Vul in hoeveel leerlingen er zijn, of zet de namen onder elkaar.' };
    const aantal = groepen ?? Math.max(1, Math.round(n / per)); if (!(aantal >= 1)) return { fout: 'Kies hoeveel leerlingen er in een groep zitten.' }; if (aantal > n) return { fout: `Met ${n} leerlingen kun je geen ${aantal} groepen maken.` };
    const uit = Array.from({ length: aantal }, () => []); hussel(wie, kans).forEach((w, i) => uit[i % aantal].push(w)); return { groepen: uit };
  }

  // ---------- Versies van een toets ----------
  // Elke vraag houdt zijn eigen antwoord bij zich. Husselen we de keuzes? Dan rekenen we de letter opnieuw uit.
  function versie(vragen, kans, { volgorde = true, keuzes = true } = {}) {
    // Vragen met dezelfde opdracht blijven bij elkaar. Anders staat dezelfde opdracht drie keer op het blad.
    const groepen = []; for (const v of vragen) { const laatste = groepen.at(-1); if (laatste && laatste[0].opdracht === v.opdracht) laatste.push(v); else groepen.push([v]); }
    return (volgorde ? groepen.flatMap((g) => hussel(g, kans)) : [...vragen]).map((v, i) => {
      if (!v.keuzes) return { ...v, nr: i + 1 };
      const goed = 'ABCDEFGH'.indexOf(v.antwoord), rij = v.keuzes.map((k, j) => ({ k, goed: j === goed })), uit = keuzes ? hussel(rij, kans) : rij;
      return { ...v, nr: i + 1, keuzes: uit.map((x) => x.k), antwoord: 'ABCDEFGH'[uit.findIndex((x) => x.goed)] };
    });
  }

  // ---------- Rubric ----------
  // criteria: [{ gewicht, punten: gekozen niveau (0..max) of null }]. Zolang er iets open staat, is er geen eindscore.
  function rubricScore(criteria, max) { const open = criteria.filter((c) => c.punten === null || c.punten === undefined).length, vol = criteria.reduce((s, c) => s + c.gewicht * max, 0); return { open, vol, score: open ? null : criteria.reduce((s, c) => s + c.gewicht * c.punten, 0) }; }

  // ---------- Een getypt antwoord ----------
  // Hoofdletters, leestekens, accenten en extra spaties tellen niet mee.
  const schoon = (t) => String(t).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const klopt = (invoer, goed) => goed.some((g) => schoon(g) === schoon(invoer));

  return { klopt, toeval, nieuwZaad, hussel, woordenIn, letters, leestijd, stukken, kiesGaten, husselZin, bingo, kruiswoord, woordzoeker, vindIn, verdeel, versie, rubricScore, RICHTING };
})();

if (typeof module !== 'undefined') module.exports = Reken;
