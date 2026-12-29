// English Hub: Grade Studio, het rekenen.
//
// Hier staat alleen de rekenregel. Wat je ziet op de pagina, staat in js/cijferstudio.js.
//
//   M   het maximale aantal punten        S   de behaalde punten
//   P   het percentage voor een voldoende  V   het cijfer dat bij die grens hoort: 5,5 of 6,0
//   K = M × P / 100                        de grens in punten. Die ronden we nooit af.
//
//   Lineair                    V + (10 − V) × (S − K) / (M − K)
//   Niet-lineair, tot K        1 + (V − 1) × S / K
//   Niet-lineair, boven K      dezelfde regel als lineair
//
// Het cijfer ligt altijd tussen 1,0 en 10,0. We ronden één keer af, op één cijfer achter de komma. Een half gaat omhoog.
//
// Een computer rekent met kommagetallen soms net iets fout: 0,1 + 0,2 is dan niet precies 0,3. Bij een cijfer kan dat een
// tiende schelen. Daarom rekenen we met breuken van hele getallen. Dan klopt het altijd precies.

const Cijfer = (() => {
  'use strict';

  // ---------- Breuken: [teller, noemer], met een noemer boven nul ----------
  const breuk = (t, n = 1n) => (n < 0n ? [-t, -n] : [t, n]);
  const plus = ([a, b], [c, d]) => breuk(a * d + c * b, b * d), min = (x, [c, d]) => plus(x, [-c, d]);
  const keer = ([a, b], [c, d]) => breuk(a * c, b * d), deel = ([a, b], [c, d]) => breuk(a * d, b * c);
  const groter = ([a, b], [c, d]) => a * d > c * b, gelijk = ([a, b], [c, d]) => a * d === c * b;

  // ---------- Wat typt de docent? ----------
  // Een komma of een punt mag allebei. Een leeg vak is iets anders dan nul.
  function lees(tekst) {
    const t = String(tekst ?? '').trim();
    if (!t) return { leeg: true };
    const m = /^(\d{1,6})(?:[.,](\d{1,4}))?$/.exec(t);
    if (!m) return { fout: true };
    return { waarde: breuk(BigInt(m[1] + (m[2] ?? '')), 10n ** BigInt(m[2]?.length ?? 0)) };
  }
  // Weer terug naar een Nederlands getal. Is het getal niet precies te schrijven, dan staat er "ongeveer" bij: deel ronden we af op 2 cijfers.
  function toon([t, n], cijfers = 2) {
    const schaal = 10n ** BigInt(cijfers), af = (2n * t * schaal + n) / (2n * n), heel = af / schaal, rest = String(af % schaal).padStart(cijfers, '0').replace(/0+$/, '');
    return `${heel}${rest ? `,${rest}` : ''}`;
  }
  const NUL = [0n, 1n], EEN = [1n, 1n], TIEN = [10n, 1n], HONDERD = [100n, 1n];

  // ---------- Klopt de norm? ----------
  function maakNorm({ max, procent, grens = '5,5' }) {
    const M = lees(max), P = lees(procent), V = lees(grens), fouten = {};
    if (M.leeg) fouten.max = 'Vul het maximale aantal punten in.'; else if (M.fout || !groter(M.waarde, NUL)) fouten.max = 'Vul een getal boven nul in, bijvoorbeeld 40 of 37,5.';
    if (P.leeg) fouten.procent = 'Vul in hoeveel procent nodig is voor een voldoende.'; else if (P.fout || !groter(P.waarde, NUL) || !groter(HONDERD, P.waarde)) fouten.procent = 'Vul een getal in tussen 0 en 100, bijvoorbeeld 55 of 70.';
    if (!['5,5', '6,0'].includes(String(grens).replace('.', ','))) fouten.grens = 'Kies 5,5 of 6,0.';
    if (Object.keys(fouten).length) return { fouten };
    return { M: M.waarde, P: P.waarde, V: V.waarde, K: deel(keer(M.waarde, P.waarde), HONDERD) };
  }

  // ---------- Van punten naar een cijfer ----------
  function reken(norm, S, manier) {
    const { M, K, V } = norm;
    let x = manier === 'nietlineair' && !groter(S, K) ? plus(EEN, deel(keer(min(V, EEN), S), K)) : plus(V, deel(keer(min(TIEN, V), min(S, K)), min(M, K)));
    if (groter(EEN, x)) x = EEN;
    if (groter(x, TIEN)) x = TIEN;
    const tienden = Number((20n * x[0] + x[1]) / (2n * x[1]));   // één keer afronden, een half gaat omhoog
    return { tienden, cijfer: `${Math.floor(tienden / 10)},${tienden % 10}` };
  }
  // Eén leerling. Geeft { leeg }, { fout } of { lineair, nietlineair, voldoende, let_op }.
  function bereken(norm, score) {
    const S = lees(score);
    if (S.leeg) return { leeg: true };
    if (S.fout) return { fout: 'Vul een getal in, bijvoorbeeld 12 of 12,5.' };
    if (groter(S.waarde, norm.M)) return { fout: `Meer dan ${toon(norm.M, 4)} punten kan niet.` };
    const voldoende = !groter(norm.K, S.waarde), uit = { lineair: reken(norm, S.waarde, 'lineair'), nietlineair: reken(norm, S.waarde, 'nietlineair'), voldoende, punten: toon(S.waarde, 4) };
    // Door het afronden kan er een 5,5 staan terwijl de score net onder de grens ligt. Dat zeggen we erbij.
    const V = Number((10n * norm.V[0]) / norm.V[1]);
    uit.let_op = { lineair: !voldoende && uit.lineair.tienden >= V, nietlineair: !voldoende && uit.nietlineair.tienden >= V };
    return uit;
  }

  // ---------- De tabel ----------
  const STAPPEN = { 1: [1n, 1n], '0,5': [1n, 2n], '0,25': [1n, 4n] }, HOOGST = 2000;
  function tabel(norm, stap) {
    const s = STAPPEN[stap], aantal = Number(deel(norm.M, s)[0] / deel(norm.M, s)[1]);
    if (aantal > HOOGST) return { fout: `Dit worden meer dan ${HOOGST} regels. Kies een grotere stap.` };
    const punten = Array.from({ length: aantal + 1 }, (_, i) => keer(s, [BigInt(i), 1n]));
    if (!gelijk(punten.at(-1), norm.M)) punten.push(norm.M);   // het maximum staat er altijd bij
    return { rijen: punten.map((S) => ({ punten: toon(S, 4), voldoende: !groter(norm.K, S), lineair: reken(norm, S, 'lineair').cijfer, nietlineair: reken(norm, S, 'nietlineair').cijfer })) };
  }
  // Voor de zin "voldoende vanaf 9,8 punten". Is de grens niet precies te schrijven, dan staat er "ongeveer" bij.
  function grensTekst({ K }) { const t = toon(K, 2), precies = gelijk(lees(t).waarde, K); return `${precies ? '' : 'ongeveer '}${t}`; }

  // Is de grens geen heel getal, zoals 9,8? Dan is dit het eerste hele punt dat voldoende is. Anders: null. We ronden de grens zelf niet af.
  const heelVanaf = ({ K, M }) => { const heel = K[0] / K[1]; return heel * K[1] === K[0] || groter([heel + 1n, 1n], M) ? null : String(heel + 1n); };

  return { lees, toon, maakNorm, bereken, tabel, grensTekst, heelVanaf, STAPPEN: Object.keys(STAPPEN) };
})();

if (typeof module !== 'undefined') module.exports = Cijfer;   // voor de tests
