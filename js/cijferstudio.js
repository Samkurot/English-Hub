// English Hub: Grade Studio, wat je ziet en aanklikt. Het rekenen zelf staat in js/cijfer.js.
//
// Alles gebeurt in je eigen browser. Wat je invult, gaat nergens heen: niet naar de server, niet in het adres van de
// pagina en niet in een cookie. Sluit je de pagina, dan is het weg.

(function () {
  'use strict';
  const vak = document.getElementById('cijferstudio');
  if (!vak) return;

  // ---------- Hulpjes ----------
  function maak(soort, eigenschappen = {}, ...inhoud) {
    const el = document.createElement(soort);
    for (const [naam, waarde] of Object.entries(eigenschappen)) if (waarde !== undefined && waarde !== false) el.setAttribute(naam, waarde === true ? '' : waarde);
    el.append(...inhoud.filter((x) => x !== null && x !== undefined && x !== false));
    return el;
  }
  const icoon = (naam) => maak('span', { class: `i i-${naam}`, 'aria-hidden': 'true' });
  const knop = (tekst, klas, doe, plaat) => { const k = maak('button', { type: 'button', class: klas }, plaat && icoon(plaat), tekst); k.addEventListener('click', doe); return k; };
  function veld(id, naam, waarde, uitleg, achter = null) {
    const invoer = maak('input', { id, type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: '11', 'aria-describedby': `${id}-u ${id}-f` }), fout = maak('p', { id: `${id}-f`, class: 'cfout', role: 'alert' });
    invoer.value = waarde;
    return { invoer, fout, el: maak('div', { class: 'cveld' }, maak('label', { for: id }, naam), maak('div', { class: 'cinvoer' }, invoer, achter && maak('span', {}, achter)), maak('p', { id: `${id}-u`, class: 'zacht' }, uitleg), fout) };
  }
  function keuzes(naam, kop, lijst, gekozen) {
    const el = maak('fieldset', { class: 'ckeuze' }, maak('legend', {}, kop), ...lijst.map(([waarde, tekst, uitleg]) => { const id = `${naam}-${waarde.replace(',', '')}`, r = maak('input', { type: 'radio', name: naam, id, value: waarde, autocomplete: 'off' }); r.checked = waarde === gekozen; return maak('label', { for: id }, r, maak('span', {}, maak('b', {}, tekst), uitleg && maak('span', { class: 'zacht' }, uitleg))); }));
    return { el, waarde: () => el.querySelector('input:checked').value };
  }

  // ---------- De pagina opbouwen ----------
  const MANIER = { lineair: 'Lineair', nietlineair: 'Niet-lineair' };
  // Kom je uit een les (&punten=12&les=...)? Dan staat het maximum klaar. In het adres staan nooit cijfers of namen van leerlingen.
  const adres = new URLSearchParams(location.search), wens = /^\d{1,3}(?:[.,]\d{1,2})?$/.test(adres.get('punten') ?? '') ? adres.get('punten').replace('.', ',') : '', lesnaam = (adres.get('les') ?? '').slice(0, 100);
  const begin = wens || vak.dataset.max || '';
  const max = veld('c-max', 'Maximaal aantal punten', begin, begin ? `Overgenomen van ${wens && lesnaam ? `“${lesnaam}”` : 'de les'}. Je kunt het veranderen.` : 'Hoeveel punten kun je halen?');
  const procent = veld('c-procent', 'Nodig voor een voldoende', '55', 'Hoeveel procent van de punten?', '%');
  const grens = keuzes('c-grens', 'Welk cijfer hoort bij die grens?', [['5,5', '5,5'], ['6,0', '6,0']], '5,5');
  const manier = keuzes('c-manier', 'Hoe reken je?', [['lineair', 'Lineair', 'Elk punt telt even zwaar, ook onder de grens.'], ['nietlineair', 'Niet-lineair', 'Nul punten is een 1,0. Onder de grens loopt het cijfer langzamer of sneller op dan erboven.'], ['beide', 'Vergelijk beide', 'Je ziet de twee cijfers naast elkaar.']], 'lineair');
  const score = veld('c-score', 'Behaalde punten', '', 'Typ de punten van één leerling. Een komma of een punt mag allebei.');
  const uitslag = maak('div', { class: 'cuitslag', role: 'status', 'aria-live': 'polite' });
  const grensregel = maak('p', { class: 'cgrens' });
  const volgende = knop('Volgende leerling', 'knop', () => leeg(), 'pijl');

  const stap = keuzes('c-stap', 'Stap in de tabel', [['1', '1 punt'], ['0,5', '0,5 punt'], ['0,25', '0,25 punt']], '1');
  const tabelvak = maak('div', { class: 'ctabelvak', tabindex: '0', role: 'region', 'aria-label': 'Cijfertabel' }), printkop = maak('p', { class: 'cprintkop' });
  const knoppen = maak('div', { class: 'cknoppen' }, knop('Print de tabel', 'knop lijn', () => print(), 'print'), knop('Bewaar als pdf', 'knop lijn', bewaarPdf, 'download'), knop('Download voor Excel (csv)', 'knop lijn', bewaarCsv, 'download'));

  vak.replaceChildren(
    maak('form', { class: 'cstudio', autocomplete: 'off', novalidate: true },
      maak('section', { class: 'kaart cnorm', 'aria-labelledby': 'c-kop1' }, maak('h2', { id: 'c-kop1' }, 'Jouw norm'), max.el, procent.el, grens.el, manier.el),
      maak('section', { class: 'kaart cscore', 'aria-labelledby': 'c-kop2' }, maak('h2', { id: 'c-kop2' }, 'Eén leerling'), score.el, uitslag, grensregel, volgende, maak('p', { class: 'zacht' }, 'Je kunt ook op Enter drukken. Alleen de laatste score gaat dan weg. Je norm blijft staan.'))),
    maak('section', { class: 'ctabel', 'aria-labelledby': 'c-kop3' }, maak('div', { class: 'ctabelkop' }, maak('h2', { id: 'c-kop3' }, 'Tabel met alle cijfers'), stap.el, knoppen), printkop, tabelvak));

  // ---------- Rekenen bij elke toets ----------
  let norm = null, rijen = [], welke = ['lineair'];
  const zetFout = (v, tekst) => { v.fout.textContent = tekst ?? ''; v.invoer.setAttribute('aria-invalid', String(Boolean(tekst))); };
  const norm_tekst = () => `Maximaal ${max.invoer.value.trim().replace('.', ',')} punten. Voldoende bij ${procent.invoer.value.trim().replace('.', ',')}%: een ${grens.waarde()} vanaf ${Cijfer.grensTekst(norm)} punten.`;

  function toonScore() {
    const uit = norm.fouten ? { leeg: true } : Cijfer.bereken(norm, score.invoer.value);
    zetFout(score, uit.fout);
    uitslag.className = 'cuitslag';
    if (norm.fouten || uit.leeg || uit.fout) { uitslag.replaceChildren(maak('p', { class: 'zacht' }, norm.fouten ? 'Vul eerst je norm in.' : uit.fout ? 'Er is nog geen cijfer.' : 'Vul de behaalde punten in. Dan zie je hier het cijfer.')); return; }
    uitslag.classList.add(uit.voldoende ? 'goed' : 'nog-niet');
    uitslag.replaceChildren(maak('div', { class: 'ccijfers' }, ...welke.map((m) => maak('p', {}, maak('b', {}, uit[m].cijfer), maak('span', {}, welke.length > 1 ? MANIER[m] : 'cijfer voor de les')))), maak('p', { class: 'coordeel' }, uit.voldoende ? 'Voldoende' : 'Nog geen voldoende'));
    const krap = welke.filter((m) => uit.let_op[m]);
    if (krap.length) uitslag.append(maak('p', { class: 'cletop' }, `Let op: ${krap.length < welke.length ? `${MANIER[krap[0]].toLowerCase()} is het ` : 'het '}afgeronde cijfer ${uit[krap[0]].cijfer}, maar de score ligt net onder de grens. Jij beslist.`));
  }
  function toonTabel() {
    const uit = norm.fouten ? { fout: 'Vul eerst je norm in. Dan staat hier de tabel.' } : Cijfer.tabel(norm, stap.waarde());
    rijen = uit.rijen ?? [];
    knoppen.hidden = !rijen.length;
    if (uit.fout) { printkop.textContent = ''; tabelvak.replaceChildren(maak('p', { class: 'zacht' }, uit.fout)); return; }
    printkop.textContent = `${norm_tekst()} Manier van rekenen: ${welke.map((m) => MANIER[m].toLowerCase()).join(' en ')}.`;
    // In kolommen, zodat je de hele tabel in één keer ziet. Op papier ook.
    const kolommen = Math.min(welke.length > 1 ? 3 : 5, Math.max(1, Math.ceil(rijen.length / 12))), hoog = Math.ceil(rijen.length / kolommen);
    tabelvak.replaceChildren(...Array.from({ length: kolommen }, (_, k) => rijen.slice(k * hoog, (k + 1) * hoog)).filter((d) => d.length).map((d) => maak('table', { class: 'ccijfertabel' }, maak('thead', {}, maak('tr', {}, maak('th', { scope: 'col' }, 'Punten'), ...welke.map((m) => maak('th', { scope: 'col' }, welke.length > 1 ? MANIER[m] : 'Cijfer')))),
      maak('tbody', {}, ...d.map((r) => maak('tr', { class: r.voldoende ? 'goed' : undefined }, maak('th', { scope: 'row' }, r.punten), ...welke.map((m) => maak('td', {}, r[m]))))))));
  }
  const heelpunt = () => { const heel = Cijfer.heelVanaf(norm); return heel ? ` Geef je alleen hele punten? Dan is dat ${heel} punten.` : ''; };
  function alles() {
    norm = Cijfer.maakNorm({ max: max.invoer.value, procent: procent.invoer.value, grens: grens.waarde() });
    welke = manier.waarde() === 'beide' ? ['lineair', 'nietlineair'] : [manier.waarde()];
    // Een leeg vak is nog geen fout. Dan ben je gewoon nog bezig.
    zetFout(max, max.invoer.value.trim() ? norm.fouten?.max : ''); zetFout(procent, procent.invoer.value.trim() ? norm.fouten?.procent : '');
    grensregel.textContent = norm.fouten ? '' : `Voldoende vanaf ${Cijfer.grensTekst(norm)} punten.${heelpunt()}`;
    toonScore(); toonTabel();
  }
  function leeg() { score.invoer.value = ''; toonScore(); score.invoer.focus(); }

  vak.querySelector('form').addEventListener('submit', (e) => e.preventDefault());
  score.invoer.addEventListener('input', toonScore);
  score.invoer.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) leeg(); } });
  for (const v of [max, procent]) { v.invoer.addEventListener('input', alles); v.invoer.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); score.invoer.focus(); } }); }
  for (const k of [grens, manier]) k.el.addEventListener('change', alles);
  stap.el.addEventListener('change', toonTabel);
  addEventListener('pageshow', (e) => { if (e.persisted) { score.invoer.value = ''; alles(); } });   // terug in de browser: dan is de laatste score weg

  // ---------- Bewaren op je eigen computer ----------
  function download(inhoud, soort, naam) {
    const a = maak('a', { href: URL.createObjectURL(new Blob([inhoud], { type: soort })), download: naam });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  // Excel in Nederland verwacht een puntkomma tussen de kolommen, en een komma in een getal. De eerste drie tekens zeggen dat het UTF-8 is.
  function bewaarCsv() { download(`\uFEFF${[['Punten', ...welke.map((m) => (welke.length > 1 ? `Cijfer ${MANIER[m].toLowerCase()}` : 'Cijfer')), 'Voldoende'], ...rijen.map((r) => [r.punten, ...welke.map((m) => r[m]), r.voldoende ? 'ja' : 'nee'])].map((r) => r.join(';')).join('\r\n')}\r\n`, 'text/csv;charset=utf-8', 'cijfertabel.csv'); }

  // Een eenvoudige pdf op A4, met de letter die in elke pdf-lezer zit. Zo hebben we geen hulpprogramma nodig.
  function maakPdf() {
    const B = 595, H = 842, RAND = 48, REGEL = 17, breed = welke.length > 1 ? 3 : 5, kolom = (B - 2 * RAND) / breed, perKolom = Math.floor((H - 190) / REGEL), perBlad = perKolom * breed, bladen = [];
    const veilig = (t) => t.replace(/[^\x20-\x7e\xa0-\xff]/g, ' ').replace(/[\\()]/g, '\\$&'), tekst = (x, y, t, maat = 11, vet = false) => `BT /${vet ? 'F2' : 'F1'} ${maat} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${veilig(t)}) Tj ET\n`;
    for (let i = 0; i < rijen.length; i += perBlad) {
      let s = tekst(RAND, H - 60, 'Cijfertabel', 20, true) + tekst(RAND, H - 82, norm_tekst()) + tekst(RAND, H - 98, `Manier van rekenen: ${welke.map((m) => MANIER[m].toLowerCase()).join(' en ')}. Vet: voldoende.`);
      const deel = rijen.slice(i, i + perBlad);
      for (let k = 0; k * perKolom < deel.length; k++) {
        const x = RAND + k * kolom, plekken = [0, ...welke.map((_, n) => 46 + n * 56)];
        s += tekst(x, H - 126, 'Punten', 10, true) + welke.map((m, n) => tekst(x + plekken[n + 1], H - 126, welke.length > 1 ? (m === 'lineair' ? 'Lineair' : 'Niet-lin.') : 'Cijfer', 10, true)).join('');
        deel.slice(k * perKolom, (k + 1) * perKolom).forEach((r, n) => { const y = H - 144 - n * REGEL; s += tekst(x, y, r.punten, 11, r.voldoende) + welke.map((m, j) => tekst(x + plekken[j + 1], y, r[m], 11, r.voldoende)).join(''); });
      }
      s += tekst(RAND, 34, 'English Hub, Grade Studio. Dit is een cijfer voor de les, geen officiële examenscore.', 9) + tekst(B - RAND - 40, 34, `${bladen.length + 1} van ${Math.ceil(rijen.length / perBlad)}`, 9);
      bladen.push(s);
    }
    const delen = ['<< /Type /Catalog /Pages 2 0 R /Lang (nl) /ViewerPreferences << /DisplayDocTitle true >> >>', `<< /Type /Pages /Count ${bladen.length} /Kids [${bladen.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>', '<< /Title (Cijfertabel) /Creator (English Hub) >>'];
    bladen.forEach((s, i) => { delen.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${B} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}endstream`); });
    let uit = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const plek = delen.map((d, i) => { const p = uit.length; uit += `${i + 1} 0 obj\n${d}\nendobj\n`; return p; }), begin = uit.length;
    uit += `xref\n0 ${delen.length + 1}\n0000000000 65535 f \n${plek.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${delen.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${begin}\n%%EOF\n`;
    return Uint8Array.from(uit, (c) => c.charCodeAt(0));
  }
  function bewaarPdf() { download(maakPdf(), 'application/pdf', 'cijfertabel.pdf'); }

  alles();
  // Op een telefoon springt anders meteen het toetsenbord over de uitleg heen
  if (matchMedia('(pointer: fine)').matches) (max.invoer.value ? score : max).invoer.focus({ preventScroll: true });
}());
