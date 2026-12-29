'use strict';

// English Hub: maakt een QR-code op je eigen computer. Er gaat niets naar internet.
//
//   Qr.maak('https://...')   geeft { maat, vak(x, y) } terug: true is een zwart vakje
//   Qr.lees(code)            leest de code weer terug. Zo controleert het hulpmiddel zichzelf.
//   Qr.keur(link)            zegt of je deze link veilig kunt delen
//
// De regels van een QR-code staan in de norm ISO/IEC 18004. We gebruiken letters als bytes (UTF-8) en herstelniveau M:
// de code blijft leesbaar als ongeveer 15 procent vies of beschadigd is. Tot en met versie 20 passen er ruim 600 tekens in.

const Qr = (() => {
  const HERSTEL = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26], BLOKKEN = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16], GROOTSTE = 20;
  const maatVan = (v) => v * 4 + 17;
  function ruimte(v) { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return Math.floor(r / 8); }   // alle bytes in een code van deze versie
  const databytes = (v) => ruimte(v) - HERSTEL[v] * BLOKKEN[v];
  function steunpunten(v) { if (v === 1) return []; const n = Math.floor(v / 7) + 2, stap = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, rij = [6]; for (let p = maatVan(v) - 7; rij.length < n; p -= stap) rij.splice(1, 0, p); return rij; }

  // ---------- Rekenen met bytes, voor de herstelcodes (Reed-Solomon) ----------
  const maal = (a, b) => { let z = 0; for (let i = 7; i >= 0; i -= 1) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((b >>> i) & 1) * a; } return z & 255; };
  function deler(graad) { const uit = Array(graad - 1).fill(0); uit.push(1); let wortel = 1; for (let i = 0; i < graad; i += 1) { for (let j = 0; j < graad; j += 1) { uit[j] = maal(uit[j], wortel); if (j + 1 < graad) uit[j] ^= uit[j + 1]; } wortel = maal(wortel, 2); } return uit; }
  function herstel(data, del) { const rest = Array(del.length).fill(0); for (const b of data) { const f = b ^ rest.shift(); rest.push(0); del.forEach((c, i) => { rest[i] ^= maal(c, f); }); } return rest; }

  // ---------- De vaste vakjes ----------
  function leeg(v) {
    const m = maatVan(v), vak = Array.from({ length: m }, () => Array(m).fill(false)), vast = Array.from({ length: m }, () => Array(m).fill(false));
    const zet = (x, y, aan) => { if (x < 0 || y < 0 || x >= m || y >= m) return; vak[y][x] = aan; vast[y][x] = true; };
    for (let i = 0; i < m; i += 1) { zet(6, i, i % 2 === 0); zet(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [m - 4, 3], [3, m - 4]]) for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) { const ver = Math.max(Math.abs(dx), Math.abs(dy)); zet(cx + dx, cy + dy, ver !== 2 && ver !== 4); }
    const s = steunpunten(v), n = s.length; for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) if (!((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0))) for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) zet(s[i] + dx, s[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    zetVorm(zet, m, 0); if (v >= 7) { let rest = v; for (let i = 0; i < 12; i += 1) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25); const bits = (v << 12) | rest; for (let i = 0; i < 18; i += 1) { const aan = Boolean((bits >>> i) & 1), a = m - 11 + (i % 3), b = Math.floor(i / 3); zet(a, b, aan); zet(b, a, aan); } }
    return { m, vak, vast, zet };
  }
  function vormbits(masker) { const d = masker; let rest = d; for (let i = 0; i < 10; i += 1) rest = (rest << 1) ^ ((rest >>> 9) * 0x537); return ((d << 10) | rest) ^ 0x5412; }   // herstelniveau M heeft nummer 0
  function zetVorm(zet, m, masker) {
    const bits = vormbits(masker), b = (i) => Boolean((bits >>> i) & 1);
    for (let i = 0; i <= 5; i += 1) zet(8, i, b(i)); zet(8, 7, b(6)); zet(8, 8, b(7)); zet(7, 8, b(8)); for (let i = 9; i < 15; i += 1) zet(14 - i, 8, b(i));
    for (let i = 0; i < 8; i += 1) zet(m - 1 - i, 8, b(i)); for (let i = 8; i < 15; i += 1) zet(8, m - 15 + i, b(i)); zet(8, m - 8, true);
  }
  const MASKER = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
  // Loopt in een slinger door alle vakjes die nog vrij zijn, van rechtsonder naar links
  function* slinger({ m, vast }) { for (let rechts = m - 1; rechts >= 1; rechts -= 2) { if (rechts === 6) rechts = 5; for (let i = 0; i < m; i += 1) for (let j = 0; j < 2; j += 1) { const x = rechts - j, y = ((rechts + 1) & 2) === 0 ? m - 1 - i : i; if (!vast[y][x]) yield [x, y]; } } }

  // Hoe rustig is het patroon? Hoe lager, hoe beter een telefoon het leest.
  function onrust(vak) {
    const m = vak.length; let straf = 0, zwart = 0; const lijnen = [...vak, ...vak.map((_, x) => vak.map((rij) => rij[x]))];
    for (const lijn of lijnen) { let rij = 1; for (let i = 1; i <= m; i += 1) { if (i < m && lijn[i] === lijn[i - 1]) rij += 1; else { if (rij >= 5) straf += rij - 2; rij = 1; } } const t = lijn.map((v) => (v ? 1 : 0)).join(''); for (const p of ['10111010000', '00001011101']) for (let i = t.indexOf(p); i >= 0; i = t.indexOf(p, i + 1)) straf += 40; }
    for (let y = 0; y < m - 1; y += 1) for (let x = 0; x < m - 1; x += 1) if (vak[y][x] === vak[y][x + 1] && vak[y][x] === vak[y + 1][x] && vak[y][x] === vak[y + 1][x + 1]) straf += 3;
    for (const rij of vak) for (const v of rij) if (v) zwart += 1; return straf + Math.floor(Math.abs((zwart * 20) / (m * m) - 10)) * 10;
  }

  function maakQr(tekst) {
    const bytes = [...new TextEncoder().encode(tekst)]; let v = 1; while (v <= GROOTSTE && bytes.length + (v < 10 ? 2 : 3) > databytes(v)) v += 1; if (v > GROOTSTE) throw new Error('Deze link is te lang voor een QR-code. Gebruik een kortere link.');
    const bits = [], erbij = (w, n) => { for (let i = n - 1; i >= 0; i -= 1) bits.push((w >>> i) & 1); }; erbij(4, 4); erbij(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) erbij(b, 8);
    const plaats = databytes(v) * 8; erbij(0, Math.min(4, plaats - bits.length)); while (bits.length % 8) bits.push(0); const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let p = 0; data.length < databytes(v); p += 1) data.push(p % 2 ? 0x11 : 0xec);
    const n = BLOKKEN[v], h = HERSTEL[v], alles = ruimte(v), kort = Math.floor(alles / n) - h, langVanaf = n - (alles % n), del = deler(h), blokken = []; let k = 0;
    for (let i = 0; i < n; i += 1) { const stuk = data.slice(k, k + kort + (i >= langVanaf ? 1 : 0)); k += stuk.length; blokken.push([stuk, herstel(stuk, del)]); }
    const rij = []; for (let i = 0; i <= kort; i += 1) for (const [d] of blokken) if (i < d.length) rij.push(d[i]); for (let i = 0; i < h; i += 1) for (const [, e] of blokken) rij.push(e[i]);
    let beste = null;
    for (let masker = 0; masker < 8; masker += 1) { const c = leeg(v); let i = 0; for (const [x, y] of slinger(c)) { const aan = i < rij.length * 8 && Boolean((rij[i >>> 3] >>> (7 - (i & 7))) & 1); c.vak[y][x] = aan !== MASKER[masker](x, y); i += 1; } zetVorm(c.zet, c.m, masker); const straf = onrust(c.vak); if (!beste || straf < beste.straf) beste = { straf, vak: c.vak, maat: c.m }; }
    return { maat: beste.maat, versie: v, vak: (x, y) => beste.vak[y]?.[x] ?? false };
  }

  // Leest een code terug: het masker, de bytes, de herstelcodes en dan de tekst. Geeft null als er iets niet klopt.
  function lees({ maat, vak }) {
    const v = (maat - 17) / 4; if (!Number.isInteger(v) || v < 1 || v > GROOTSTE) return null;
    let bits = 0; for (let i = 0; i <= 5; i += 1) bits |= vak(8, i) << i; bits |= vak(8, 7) << 6; bits |= vak(8, 8) << 7; bits |= vak(7, 8) << 8; for (let i = 9; i < 15; i += 1) bits |= vak(14 - i, 8) << i;
    const masker = MASKER.findIndex((_, i) => vormbits(i) === bits); if (masker < 0) return null;
    const rij = []; let byte = 0, teller = 0; for (const [x, y] of slinger(leeg(v))) { byte = (byte << 1) | (vak(x, y) !== MASKER[masker](x, y) ? 1 : 0); teller += 1; if (teller === 8) { rij.push(byte); byte = 0; teller = 0; } }
    const n = BLOKKEN[v], h = HERSTEL[v], alles = ruimte(v), kort = Math.floor(alles / n) - h, langVanaf = n - (alles % n), blokken = Array.from({ length: n }, () => [[], []]); let k = 0;
    for (let i = 0; i <= kort; i += 1) for (let j = 0; j < n; j += 1) if (i < kort || j >= langVanaf) blokken[j][0].push(rij[k++]); for (let i = 0; i < h; i += 1) for (let j = 0; j < n; j += 1) blokken[j][1].push(rij[k++]);
    const del = deler(h); if (blokken.some(([d, e]) => herstel(d, del).join() !== e.join())) return null;
    const stroom = blokken.flatMap(([d]) => d).map((b) => b.toString(2).padStart(8, '0')).join(''), pak = (van, lang) => parseInt(stroom.slice(van, van + lang), 2); if (pak(0, 4) !== 4) return null;
    const telling = v < 10 ? 8 : 16, lengte = pak(4, telling), bytes = Array.from({ length: lengte }, (_, i) => pak(4 + telling + i * 8, 8)); try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes)); } catch { return null; }
  }

  // Mag je deze link delen? Een plek op je eigen computer, een schoolserver thuis of een link met een sleutel erin niet.
  function keur(tekst) {
    const t = String(tekst ?? '').trim(); if (!t) return { fout: 'Plak eerst een link.' };
    if (/^[a-z]:[\\/]|^\\\\|^file:/i.test(t)) return { fout: 'Dit is een bestand op je eigen computer. Een leerling kan dat niet openen.' };
    let u; try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`); } catch { return { fout: 'Dit is geen goede link. Een link begint met https://' }; }
    if (!['http:', 'https:'].includes(u.protocol)) return { fout: 'Gebruik een gewone link van een website. Die begint met https://' };
    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, ''); if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.localhost') || /^(127|10|0)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(h) || h === '::1' || /^f[cd][0-9a-f]{2}:|^fe80:/.test(h)) return { fout: 'Deze link werkt alleen op je eigen computer of netwerk. Leerlingen kunnen hem thuis niet openen.' };
    if (!h.includes('.') && !h.includes(':')) return { fout: 'Deze link is niet compleet. Kopieer de hele link uit de adresbalk.' }; if (u.username || u.password) return { fout: 'In deze link staat een wachtwoord. Deel hem niet.' };
    const geheim = [...u.searchParams.keys()].find((n) => /^(token|access_token|auth|key|api_?key|sleutel|code|sig|signature|password|wachtwoord|session|sid)$/i.test(n)); if (geheim) return { fout: `In deze link staat “${geheim}”. Dat lijkt op een persoonlijke sleutel. Deel een openbare link zonder sleutel.` };
    if (/^\/(mijn-toegang|bestand|bestanden|admin|beheer|api)(\/|$|\.)/.test(u.pathname)) return { fout: 'Dit is een persoonlijke of afgeschermde pagina. Deel de openbare pagina van de les.' };
    return { link: u.href, ...(u.protocol === 'http:' && { tip: 'Deze link begint met http. Een link met https is veiliger.' }) };
  }
  return { maak: maakQr, lees, keur, herstel, deler, vormbits };
})();

if (typeof module !== 'undefined') module.exports = Qr;
