'use strict';

// English Hub: hulpmiddelen voor in de klas. Groepjes, plattegrond, klok en QR-code.
// Typ je namen in? Die blijven alleen op dit scherm. Ze komen niet in het adres, niet in Mijn les en worden nergens bewaard.

(() => {
  const { p, voeg, knop } = Tools;
  const namenUit = (tekst) => tekst.split(/[\n,;\t]/).map((n) => n.trim().slice(0, 40)).filter(Boolean).slice(0, 60);
  const PRIVACY = 'Nummers zijn genoeg. Vul je toch namen in, dan blijven ze alleen op dit scherm. Sluit je de pagina, dan zijn ze weg.';
  const schermknop = (doos) => knop('Volledig scherm', 'scherm', () => { if (document.fullscreenElement) document.exitFullscreen(); else doos.requestFullscreen?.(); });


  // ---------- Groepjes ----------
  voeg('groups', {
    velden: [{ id: 'aantal', soort: 'getal', naam: 'Hoeveel leerlingen?', min: 2, max: 60, waarde: 27, smal: true }, { id: 'namen', soort: 'tekst', naam: 'Of typ namen, één per regel (hoeft niet)', rijen: 4, max: 3000, uitleg: PRIVACY }, { id: 'hoe', soort: 'keuze', naam: 'Verdeel in', keuzes: [['per', 'groepjes van een vast aantal'], ['groepen', 'een vast aantal groepen']] }, { id: 'n', soort: 'getal', naam: 'Aantal', min: 2, max: 30, waarde: 4, smal: true }, { id: 'rollen', soort: 'regel', naam: 'Rollen in elk groepje (hoeft niet)', max: 200, uitleg: 'Bijvoorbeeld: schrijver, tijdbewaker, spreker, vragensteller' }],
    voorbeeld: { aantal: 27, namen: '', hoe: 'per', n: 4, rollen: 'writer, timekeeper, speaker, question master' }, opnieuw: true, knop: 'Maak groepjes',
    verander: (w, velden) => { velden.get('aantal').doos.hidden = namenUit(w.namen).length > 0; },
    maak: (w, zaad) => {
      const namen = namenUit(w.namen), wie = namen.length ? namen : Array.from({ length: w.aantal }, (_, i) => `${i + 1}`), v = Reken.verdeel(wie, w.hoe === 'per' ? { per: w.n } : { groepen: w.n }, Reken.toeval(zaad)); if (v.fout) return v;
      const maten = [...new Set(v.groepen.map((g) => g.length))].sort((a, b) => b - a), rollen = namenUit(w.rollen), tel = (m) => v.groepen.filter((g) => g.length === m).length;
      const bouw = () => maak('ul', { class: 'groepkaarten' }, ...v.groepen.map((g, i) => maak('li', {}, maak('h4', { lang: 'en' }, `Group ${i + 1}`), maak('ul', {}, ...g.map((x, j) => maak('li', {}, maak('b', {}, x), ...(rollen[j] ? [maak('span', { class: 'zacht' }, ` ${rollen[j]}`)] : [])))))));
      const groot = maak('div', { class: 'groepscherm' }, bouw());
      return { uitkomst: [p(`${wie.length} leerlingen: ${maten.map((m) => `${tel(m)} ${tel(m) === 1 ? 'groepje' : 'groepjes'} van ${m}`).join(' en ')}.`), ...(w.hoe === 'per' && maten.some((m) => m !== w.n) ? [p(`Precies ${w.n} per groepje lukt niet met ${wie.length} leerlingen. De groepjes schelen hoogstens één leerling.`, { class: 'zacht' })] : []), ...(rollen.length && rollen.length < maten[0] ? [p(`Je hebt ${rollen.length} rollen. In een groepje van ${maten[0]} heeft niet iedereen een rol.`, { class: 'zacht' })] : []), groot], knoppen: [schermknop(groot)], printnaam: 'Print de groepjes', vellen: [{ soort: 'leerling', titel: 'Groups', naamregel: false, inhoud: bouw() }] };
    },
  });


  // ---------- Plattegrond ----------
  voeg('seating-plan', { uitleg: 'Kies een tafel en daarna een andere tafel: dan wisselen ze van plek. Dat werkt met de muis, met je vinger en met Tab en Enter.', bouw: (doos) => {
    const rijen = Tools.maakVeld({ id: 'rijen', soort: 'getal', naam: 'Rijen', min: 1, max: 10, waarde: 5, smal: true }), naast = Tools.maakVeld({ id: 'naast', soort: 'getal', naam: 'Plekken naast elkaar', min: 1, max: 12, waarde: 6, smal: true }), per = Tools.maakVeld({ id: 'per', soort: 'keuze', naam: 'Gangpad', keuzes: [['2', 'na elke 2 tafels'], ['3', 'na elke 3 tafels'], ['0', 'geen gangpad']] }), aantal = Tools.maakVeld({ id: 'aantal', soort: 'getal', naam: 'Hoeveel leerlingen?', min: 1, max: 60, waarde: 27, smal: true }), namen = Tools.maakVeld({ id: 'namen', soort: 'tekst', naam: 'Of typ namen, één per regel (hoeft niet)', rijen: 4, max: 3000, uitleg: PRIVACY });
    // plekken: elke plek is null (geen tafel), '' (lege tafel) of wie er zit
    let plekken = [], b = 6, gekozen = null; const melding = p('', { role: 'status', class: 'planmelding' }), kaart = maak('div', { class: 'klaskaart' }), fout = maak('div', {}), papier = maak('div', { class: 'vellen' });
    const wie = () => { const n = namenUit(namen.geef()); return n.length ? n : Array.from({ length: aantal.geef() || 0 }, (_, i) => `${i + 1}`); };
    const naam = (i) => `rij ${Math.floor(i / b) + 1}, plek ${(i % b) + 1}`, inhoudVan = (i) => (plekken[i] === null ? 'geen tafel' : plekken[i] === '' ? 'lege tafel' : plekken[i]);
    const tabel = (doe) => maak('div', { class: 'klasrooster', style: `--b:${b}` }, ...plekken.map((w, i) => { const gang = Number(per.geef()), klas = `plek${w === null ? ' geen' : w === '' ? ' leeg' : ''}${gang && (i % b) % gang === gang - 1 && i % b !== b - 1 ? ' gang' : ''}`; if (!doe) return maak('span', { class: klas }, w || ''); const el = maak('button', { type: 'button', class: klas, 'aria-pressed': String(gekozen === i), 'aria-label': `${naam(i)}: ${inhoudVan(i)}` }, w === null ? '' : w || 'leeg'); el.addEventListener('click', () => kies(i)); return el; }));
    function toon(focus) { const rooster = tabel(true); kaart.replaceChildren(maak('p', { class: 'bordkant' }, 'Hier is het bord'), rooster); papier.replaceChildren(Tools.vel({ titel: 'Seating plan', kop: 'h2', naamregel: false, inhoud: [maak('p', { class: 'bordkant' }, 'Board'), tabel(false)] })); if (focus !== undefined) rooster.children[focus]?.focus(); weg.disabled = gekozen === null; weg.querySelector('span:last-child').textContent = gekozen !== null && plekken[gekozen] === null ? 'Zet hier een tafel' : 'Haal deze tafel weg'; }
    function kies(i) { if (gekozen === null) { gekozen = i; melding.textContent = `Gekozen: ${naam(i)} (${inhoudVan(i)}). Kies nu een andere plek om te wisselen.`; } else if (gekozen === i) { gekozen = null; melding.textContent = 'Keuze weggehaald.'; } else { [plekken[gekozen], plekken[i]] = [plekken[i], plekken[gekozen]]; melding.textContent = `Gewisseld: ${naam(gekozen)} en ${naam(i)}.`; gekozen = null; } toon(i); }
    function maakNieuw(husselen) {
      const r = rijen.geef(), n = naast.geef(), mis = !(r >= 1 && r <= 10) ? 'Vul bij “Rijen” een getal in van 1 tot en met 10.' : !(n >= 1 && n <= 12) ? 'Vul bij “Plekken naast elkaar” een getal in van 1 tot en met 12.' : !wie().length ? 'Vul in hoeveel leerlingen er zijn.' : ''; fout.replaceChildren(...(mis ? [p(mis, { class: 'toolfout', role: 'alert' })] : [])); if (mis) return;
      const zelfdeZaal = plekken.length === r * n && b === n, geen = zelfdeZaal ? new Set(plekken.flatMap((x, i) => (x === null ? [i] : []))) : new Set(); b = n; const leerlingen = husselen ? Reken.hussel(wie(), Reken.toeval(Reken.nieuwZaad())) : wie(), vrij = r * n - geen.size; let k = 0; plekken = Array.from({ length: r * n }, (_, i) => (geen.has(i) ? null : leerlingen[k++] ?? '')); gekozen = null;
      melding.textContent = leerlingen.length > vrij ? `Er zijn ${leerlingen.length} leerlingen en ${vrij} tafels. ${leerlingen.length - vrij} ${leerlingen.length - vrij === 1 ? 'leerling heeft' : 'leerlingen hebben'} nog geen plek. Zet er een rij bij.` : `${leerlingen.length} leerlingen, ${vrij - leerlingen.length} ${vrij - leerlingen.length === 1 ? 'tafel' : 'tafels'} over.`; toon();
    }
    const weg = knop('Haal deze tafel weg', 'min', () => { if (gekozen === null) return; const i = gekozen, zat = plekken[i]; if (zat === null) { plekken[i] = ''; melding.textContent = `Er staat weer een tafel op ${naam(i)}.`; } else { plekken[i] = null; if (zat) { const vrij = plekken.indexOf(''); if (vrij >= 0) { plekken[vrij] = zat; melding.textContent = `De tafel is weg. ${zat} zit nu op ${naam(vrij)}.`; } else melding.textContent = `De tafel is weg. Voor ${zat} is geen andere tafel vrij.`; } else melding.textContent = 'De tafel is weg.'; } gekozen = null; toon(i); });
    doos.replaceChildren(maak('div', { class: 'kaart toolvorm' }, maak('div', { class: 'veldrij' }, rijen.doos, naast.doos, aantal.doos), per.doos, namen.doos, maak('div', { class: 'knoppen' }, knop('Maak de plattegrond', 'raster', () => maakNieuw(false), 'knop'), knop('Hussel de plekken', 'dobbel', () => maakNieuw(true)), knop('Wis invoer', 'wis', () => { namen.zet(''); plekken = []; maakNieuw(false); melding.textContent = 'De namen zijn weg.'; }))),
      maak('section', { class: 'uitkomstvak', 'aria-label': 'De plattegrond' }, fout, melding, kaart, maak('div', { class: 'knoppen' }, weg, knop('Print de plattegrond', 'print', () => Tools.print('leerling')), schermknop(kaart)), papier));
    per.element.addEventListener('change', () => toon()); maakNieuw(false);
  } });


  // ---------- Klok ----------
  voeg('timer', { bouw: (doos) => {
    const min = Tools.maakVeld({ id: 'min', soort: 'getal', naam: 'Minuten', min: 0, max: 180, waarde: 5, smal: true }), sec = Tools.maakVeld({ id: 'sec', soort: 'getal', naam: 'Seconden', min: 0, max: 59, waarde: 0, smal: true }), geluid = Tools.maakVeld({ id: 'geluid', soort: 'vink', naam: 'Geluid als de tijd om is' }), fout = maak('div', {}), klok = Klok.maak(300), vlak = maak('div', { class: 'grootklok' }, klok.element);
    const zet = (s) => { min.zet(Math.floor(s / 60)); sec.zet(s % 60); fout.replaceChildren(); klok.zet(s); }, lees = () => { const m = min.geef() ?? 0, s = sec.geef() ?? 0, goed = Number.isInteger(m) && Number.isInteger(s) && m >= 0 && m <= 180 && s >= 0 && s <= 59 && m * 60 + s > 0; fout.replaceChildren(...(goed ? [] : [p('Kies een tijd van 1 seconde tot 180 minuten.', { class: 'toolfout', role: 'alert' })])); if (goed) klok.zet(m * 60 + s); return goed; };
    for (const v of [min, sec]) v.element.addEventListener('change', lees); geluid.element.addEventListener('change', () => klok.geluid(geluid.geef()));
    doos.replaceChildren(maak('div', { class: 'kaart toolvorm' }, maak('div', { class: 'veldrij' }, min.doos, sec.doos), maak('div', { class: 'knoppen klein', role: 'group', 'aria-label': 'Snel kiezen' }, ...[30, 60, 120, 180, 300, 600, 900].map((s) => knop(s < 60 ? `${s} sec` : `${s / 60} min`, null, () => zet(s)))), geluid.doos, fout), maak('section', { class: 'uitkomstvak', 'aria-label': 'De klok' }, vlak, maak('div', { class: 'knoppen' }, schermknop(vlak)), p('De tijd blijft kloppen als je even naar een ander tabblad gaat.', { class: 'zacht' })));
  } });


  // ---------- QR-code ----------
  const RAND = 4;
  function svg(code, titel) {
    const maat = code.maat + RAND * 2, delen = []; for (let y = 0; y < code.maat; y += 1) for (let x = 0; x < code.maat; x += 1) if (code.vak(x, y)) { let b = 1; while (code.vak(x + b, y)) b += 1; delen.push(`M${x + RAND} ${y + RAND}h${b}v1h-${b}z`); x += b; }
    const NS = 'http://www.w3.org/2000/svg', el = document.createElementNS(NS, 'svg'), zet = (n, k) => { const e = document.createElementNS(NS, n); for (const [a, w] of Object.entries(k)) e.setAttribute(a, w); el.append(e); }; el.setAttribute('viewBox', `0 0 ${maat} ${maat}`); el.setAttribute('role', 'img'); el.setAttribute('aria-label', titel); el.setAttribute('shape-rendering', 'crispEdges'); zet('rect', { width: maat, height: maat, fill: '#fff' }); zet('path', { d: delen.join(''), fill: '#000' }); return el;
  }
  const bewaar = (naam, blob) => { const a = maak('a', { href: URL.createObjectURL(blob), download: naam }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  voeg('qr-code', {
    uitleg: 'Gebruik een link die iedereen mag openen. De code wordt op je eigen computer gemaakt.',
    velden: [{ id: 'link', soort: 'regel', naam: 'De link', max: 600, uitleg: 'Bijvoorbeeld https://www.voorbeeld.nl/les' }, { id: 'tekst', soort: 'regel', naam: 'Tekst onder de code (hoeft niet)', max: 80 }],
    voorbeeld: { link: 'https://samkurot.github.io/English-Hub/', tekst: 'English Hub' }, knop: 'Maak de QR-code',
    maak: (w) => {
      const keur = Qr.keur(w.link); if (keur.fout) return keur; let code; try { code = Qr.maak(keur.link); } catch (e) { return { fout: e.message }; }
      // We lezen de code meteen terug. Komt er iets anders uit? Dan geven we hem niet.
      if (Qr.lees(code) !== keur.link) return { fout: 'De code klopt niet bij het nakijken. Probeer een andere of kortere link.' };
      const beeld = () => maak('figure', { class: 'qr' }, svg(code, `QR-code voor ${keur.link}`), maak('figcaption', {}, ...(w.tekst.trim() ? [maak('b', {}, w.tekst.trim())] : []), maak('span', {}, keur.link)));
      const png = () => { const schaal = Math.ceil(1000 / (code.maat + RAND * 2)), doek = maak('canvas', { width: (code.maat + RAND * 2) * schaal, height: (code.maat + RAND * 2) * schaal }), c = doek.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, doek.width, doek.height); c.fillStyle = '#000'; for (let y = 0; y < code.maat; y += 1) for (let x = 0; x < code.maat; x += 1) if (code.vak(x, y)) c.fillRect((x + RAND) * schaal, (y + RAND) * schaal, schaal, schaal); doek.toBlob((b) => bewaar('qr-code.png', b), 'image/png'); };
      return { tips: ['Nagekeken: de code geeft precies deze link terug. Probeer hem ook even met je eigen telefoon.', ...(keur.tip ? [keur.tip] : [])], printnaam: 'Print de code', knoppen: [knop('Bewaar als plaatje (PNG)', 'download', png), knop('Bewaar als SVG', 'download', () => bewaar('qr-code.svg', new Blob([`<?xml version="1.0"?>${new XMLSerializer().serializeToString(svg(code, 'QR-code'))}`], { type: 'image/svg+xml' })))], vellen: [{ soort: 'leerling', titel: 'Scan the code', naamregel: false, inhoud: beeld() }] };
    },
  });
})();
