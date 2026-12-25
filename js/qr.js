'use strict';

// English Hub: maakt een QR-code van een link. Dat gebeurt helemaal in de browser. De link gaat dus niet naar een andere website.
//
// Een QR-code is een vierkant met zwarte en witte blokjes. We maken hem in vijf stappen, volgens de afspraken van ISO/IEC 18004:
//   1. de link omzetten in getallen
//   2. extra getallen uitrekenen, zodat een telefoon de code ook leest als er een stukje niet goed zichtbaar is
//   3. de vaste vormen tekenen, zoals de drie grote vierkanten in de hoeken
//   4. de getallen als blokjes neerzetten
//   5. acht patronen uitproberen, en het patroon kiezen dat het best te lezen is

const QR = (() => {
  // Per grootte (1 tot en met 10): het aantal extra getallen per blok, en hoeveel getallen er in elk blok passen. Dit is de middelste veiligheid (M).
  const MATEN = [null, [10, 16], [16, 28], [26, 44], [18, 32, 32], [24, 43, 43], [16, 27, 27, 27, 27], [18, 31, 31, 31, 31], [22, 38, 38, 39, 39], [22, 36, 36, 36, 37, 37], [26, 43, 43, 43, 43, 44]];
  const KLEINE_VIERKANTEN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  // Rekenen met getallen van 0 tot en met 255, zoals een QR-code dat doet
  const macht = [], logaritme = [];
  for (let i = 0, x = 1; i < 255; i++) { macht[i] = x; logaritme[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
  const keer = (a, b) => (a && b ? macht[(logaritme[a] + logaritme[b]) % 255] : 0);

  function maakExtra(blok, aantal) {
    let deler = [1];
    for (let i = 0; i < aantal; i++) { const nieuw = [...deler, 0]; deler.forEach((d, j) => { nieuw[j + 1] ^= keer(d, macht[i]); }); deler = nieuw; }
    const rest = [...blok, ...Array(aantal).fill(0)];
    for (let i = 0; i < blok.length; i++) { const f = rest[i]; if (f) deler.forEach((d, j) => { rest[i + j] ^= keer(d, f); }); }
    return rest.slice(blok.length);
  }

  // Stap 1 en 2
  function maakGetallen(tekst) {
    const letters = [...new TextEncoder().encode(tekst)];
    const maat = MATEN.findIndex((m, v) => m && letters.length + (v < 10 ? 2 : 3) <= m.slice(1).reduce((a, b) => a + b, 0));
    if (maat < 1) throw new Error('Deze link is te lang voor een QR-code');
    const [extra, ...blokken] = MATEN[maat];
    const totaal = blokken.reduce((a, b) => a + b, 0);
    let bits = '0100' + letters.length.toString(2).padStart(maat < 10 ? 8 : 16, '0') + letters.map((l) => l.toString(2).padStart(8, '0')).join('') + '0000';
    bits = bits.slice(0, totaal * 8);
    bits += '0'.repeat((8 - (bits.length % 8)) % 8);
    const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
    for (let i = 0; data.length < totaal; i++) data.push(i % 2 ? 17 : 236);
    let vanaf = 0;
    const delen = blokken.map((n) => data.slice(vanaf, vanaf += n));
    const extras = delen.map((deel) => maakExtra(deel, extra));
    const uit = [];
    for (let i = 0; i < Math.max(...blokken); i++) for (const deel of delen) if (i < deel.length) uit.push(deel[i]);
    for (let i = 0; i < extra; i++) for (const deel of extras) uit.push(deel[i]);
    return { maat, getallen: uit };
  }

  const PATRONEN = [(r, k) => (r + k) % 2 === 0, (r) => r % 2 === 0, (r, k) => k % 3 === 0, (r, k) => (r + k) % 3 === 0, (r, k) => (Math.floor(r / 2) + Math.floor(k / 3)) % 2 === 0,
    (r, k) => ((r * k) % 2) + ((r * k) % 3) === 0, (r, k) => (((r * k) % 2) + ((r * k) % 3)) % 2 === 0, (r, k) => (((r + k) % 2) + ((r * k) % 3)) % 2 === 0];

  // Een controlegetal achter een klein getal
  function metControle(waarde, deler, bits) {
    let rest = waarde << bits;
    for (let i = 31 - Math.clz32(rest); i >= bits; i = 31 - Math.clz32(rest)) { rest ^= deler << (i - bits); if (!rest) break; }
    return (waarde << bits) | rest;
  }

  function teken(maat, getallen, patroon) {
    const n = 17 + 4 * maat;
    const veld = Array.from({ length: n }, () => Array(n).fill(null));   // null betekent: hier staat nog niets
    const zet = (r, k, zwart) => { if (r >= 0 && k >= 0 && r < n && k < n) veld[r][k] = Boolean(zwart); };

    // Stap 3: de vaste vormen
    for (const [r0, k0] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let r = -1; r < 8; r++) for (let k = -1; k < 8; k++) {
      const rand = Math.max(Math.abs(r - 3), Math.abs(k - 3));
      zet(r0 + r, k0 + k, rand !== 2 && rand < 4);
    }
    for (const r0 of KLEINE_VIERKANTEN[maat]) for (const k0 of KLEINE_VIERKANTEN[maat]) {
      if (veld[r0][k0] !== null) continue;
      for (let r = -2; r < 3; r++) for (let k = -2; k < 3; k++) zet(r0 + r, k0 + k, Math.max(Math.abs(r), Math.abs(k)) !== 1);
    }
    for (let i = 8; i < n - 8; i++) { if (veld[6][i] === null) zet(6, i, i % 2 === 0); if (veld[i][6] === null) zet(i, 6, i % 2 === 0); }
    zet(n - 8, 8, true);
    const vorm = metControle(patroon, 0x537, 10) ^ 0x5412;   // hierin staat welk patroon we gebruiken
    for (let i = 0; i < 15; i++) {
      const aan = (vorm >> i) & 1;
      zet(i < 6 ? i : i < 8 ? i + 1 : n - 15 + i, 8, aan);
      zet(8, i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i, aan);
    }
    if (maat >= 7) { const versie = metControle(maat, 0x1f25, 12); for (let i = 0; i < 18; i++) { const aan = (versie >> i) & 1; zet(Math.floor(i / 3), n - 11 + (i % 3), aan); zet(n - 11 + (i % 3), Math.floor(i / 3), aan); } }

    // Stap 4: van rechts naar links, steeds twee kolommen tegelijk, omhoog en weer omlaag
    let bit = 0;
    for (let k = n - 1, omhoog = true; k > 0; k -= 2, omhoog = !omhoog) {
      if (k === 6) k -= 1;
      for (let i = 0; i < n; i++) for (const kolom of [k, k - 1]) {
        const r = omhoog ? n - 1 - i : i;
        if (veld[r][kolom] !== null) continue;
        const aan = ((getallen[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1;
        bit += 1;
        veld[r][kolom] = Boolean(aan) !== PATRONEN[patroon](r, kolom);
      }
    }
    return veld;
  }

  // Stap 5: hoe lager de uitkomst, hoe beter een telefoon de code kan lezen
  function straf(veld) {
    const n = veld.length;
    let som = 0, zwart = 0;
    for (const lijn of [...veld, ...veld.map((_, k) => veld.map((rij) => rij[k]))]) {
      const tekst = lijn.map((v) => (v ? '1' : '0')).join('');
      for (const [stuk] of tekst.matchAll(/0{5,}|1{5,}/g)) som += stuk.length - 2;
      for (let i = 0; i < n - 10; i++) if (['10111010000', '00001011101'].includes(tekst.slice(i, i + 11))) som += 40;
    }
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) {
      if (veld[r][k]) zwart += 1;
      if (r < n - 1 && k < n - 1 && veld[r][k] === veld[r + 1][k] && veld[r][k] === veld[r][k + 1] && veld[r][k] === veld[r + 1][k + 1]) som += 3;
    }
    return som + Math.floor(Math.abs((zwart / (n * n)) * 100 - 50) / 5) * 10;
  }

  // Geeft de QR-code als rijen met true (zwart) en false (wit)
  function maakVeld(tekst) {
    const { maat, getallen } = maakGetallen(tekst);
    return PATRONEN.map((_, i) => teken(maat, getallen, i)).sort((a, b) => straf(a) - straf(b))[0];
  }

  // Geeft de QR-code als tekening. De witte rand van vier blokjes hoort erbij: zonder die rand kan een telefoon hem niet lezen.
  function maakTekening(tekst, omschrijving) {
    const veld = maakVeld(tekst);
    const maat = veld.length + 8;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    for (const [naam, waarde] of Object.entries({ viewBox: `0 0 ${maat} ${maat}`, class: 'qr', role: 'img', 'aria-label': omschrijving, 'shape-rendering': 'crispEdges' })) svg.setAttribute(naam, waarde);
    const vorm = (soort, kenmerken) => { const e = document.createElementNS(NS, soort); for (const [naam, waarde] of Object.entries(kenmerken)) e.setAttribute(naam, waarde); svg.append(e); };
    vorm('rect', { width: maat, height: maat, fill: '#fff' });
    vorm('path', { fill: '#000', d: veld.flatMap((rij, r) => rij.map((zwart, k) => (zwart ? `M${k + 4} ${r + 4}h1v1h-1z` : ''))).join('') });
    return svg;
  }

  return { maakVeld, maakTekening };
})();
if (typeof module !== 'undefined') module.exports = QR;
