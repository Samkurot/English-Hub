'use strict';

// English Hub: "Ik heb nú een les nodig" (inval.html).
//
// Er staat meteen een les klaar. Je hoeft niets in te vullen. Verander je iets, dan past de les zich aan.
// Elke invalles heeft echte routes van 15, 30, 45, 50 en 60 minuten. Heb je een tijd ertussenin? Dan pakken we de route die past,
// en zeggen we precies wat je met de minuten doet die overblijven. Alles kan met alleen een bord, pen en papier.
// De lessen staan in activiteiten/inval. De kaart komt uit js/pakket.js, zodat scherm en papier hetzelfde zijn.

(() => {
  const vind = (id) => document.getElementById(id), PLEK = 'eh-inval', NIVEAUS = ['A1', 'A2', 'B1', 'B2'], TIJDEN = [15, 30, 45, 50, 60];
  const keuze = { niveau: 'A2', tijd: 45, klas: 27, scherm: 'ja', printer: 'nee', apparaat: 'nee', werkvorm: '' };
  const activiteiten = new Map(); let alles, nr = 0, rij = [], beurt = 0;

  // Uit het adres, of wat je de vorige keer koos
  function leesKeuze() {
    let eerder = {}; try { eerder = JSON.parse(localStorage.getItem(PLEK)) ?? {}; } catch { /* geen opslag */ }
    const adres = Object.fromEntries(new URLSearchParams(location.search)), wens = { ...eerder, ...adres };
    if (NIVEAUS.includes(String(wens.niveau).toUpperCase())) keuze.niveau = String(wens.niveau).toUpperCase();
    for (const [k, van, tot] of [['tijd', 15, 60], ['klas', 2, 40]]) if (Number(wens[k])) keuze[k] = Math.min(tot, Math.max(van, Math.round(Number(wens[k]))));
    for (const k of ['scherm', 'printer', 'apparaat']) if (['ja', 'nee'].includes(wens[k])) keuze[k] = wens[k];
    if (['tweetallen', 'groepjes', 'klassikaal'].includes(wens.werkvorm)) keuze.werkvorm = wens.werkvorm;
  }
  const bewaarKeuze = () => { try { localStorage.setItem(PLEK, JSON.stringify(keuze)); } catch { /* dan niet */ } history.replaceState(null, '', `${location.pathname}?niveau=${keuze.niveau.toLowerCase()}&tijd=${keuze.tijd}`); };

  // Hoe verdeel je de klas? Er blijft nooit een leerling alleen over.
  function verdeel(n, groep) {
    if (n < groep || n < 4) return n === 1 ? 'Doe de les samen met de leerling.' : `Maak één groepje van ${n}.`;
    if (groep === 2) return n % 2 ? `Maak ${(n - 3) / 2 === 1 ? '1 tweetal' : `${(n - 3) / 2} tweetallen`} en 1 groepje van drie.` : `Maak ${n / 2} tweetallen.`;
    const a = Math.floor(n / 4), rest = n % 4, vier = (k) => `${k} ${k === 1 ? 'groepje' : 'groepjes'} van vier`;
    if (!rest) return `Maak ${vier(a)}.`; if (rest === 3) return `Maak ${vier(a)} en 1 groepje van drie.`; if (rest === 1) return a === 1 ? 'Maak 1 groepje van vijf.' : `Maak ${vier(a - 1)} en 1 groepje van vijf.`;
    return a === 1 ? 'Maak 2 groepjes van drie.' : `Maak ${vier(a - 1)} en 2 groepjes van drie.`;
  }

  // Welke lessen kunnen nu? Eerst op niveau en tijd, dan op werkvorm. Wat niet past, zeggen we eerlijk.
  function zoekLessen() {
    const kan = alles.filter((x) => ['inval', 'les'].includes(x.soort) && x.niveaus.includes(keuze.niveau) && x.printer === 'nee' && x.apparaat === 'nee' && x.minuten.some((m) => m <= keuze.tijd && keuze.tijd - m < 16));
    const goed = keuze.werkvorm ? kan.filter((x) => x.werkvormen.includes(keuze.werkvorm)) : kan;
    rij = (goed.length ? goed : kan).sort((a, b) => (a.soort === 'inval' ? 0 : 1) - (b.soort === 'inval' ? 0 : 1));
    return goed.length > 0;
  }

  // De route die past, en wat je met de rest van de tijd doet
  function maakPlan(x, a) {
    const minuten = Blad.routes(a).map((r) => r.minuten).filter((m) => m <= keuze.tijd).sort((p, q) => q - p)[0], extra = []; let over = keuze.tijd - minuten;
    for (const l of [...(a.langer ?? [])].sort((p, q) => q.min - p.min)) if (l.min <= over) { extra.push(l); over -= l.min; }
    return { minuten, extra, over };
  }

  const knop = (tekst, beeld, doe, stijl = 'knop lijn') => { const el = maak('button', { type: 'button', class: stijl }, icoon(beeld), maak('span', {}, tekst)); el.addEventListener('click', doe); return el; };

  async function toon({ focus = false } = {}) {
    beurt += 1; const dit = beurt; bewaarKeuze();
    const pastWerkvorm = zoekLessen(), kaart = vind('kaart'), acties = vind('acties'); nr %= Math.max(1, rij.length);
    if (!rij.length) { kaart.replaceChildren(maak('p', {}, 'Voor deze keuze is er nog geen invalles. Kies een andere lestijd of een ander niveau.')); acties.replaceChildren(); return; }
    const x = rij[nr]; if (!activiteiten.has(x.id)) activiteiten.set(x.id, await haal(`activiteiten/${x.id}.json`)); if (dit !== beurt) return;   // er is ondertussen iets anders gekozen
    const a = activiteiten.get(x.id), { minuten, extra, over } = maakPlan(x, a);
    const les = MijnLes.schoonLes({ titel: `Invalles: ${x.titel}`, klas: '', tijd: keuze.tijd, doel: (a.doelen?.[0] ?? '').replace(/\*/g, ''), delen: [{ id: x.id, min: minuten, route: minuten }, ...extra.map((l) => ({ eigen: l.kop, min: l.min, noot: `${l.doe} Zeg: ${l.zeg}` })), ...(over ? [{ eigen: 'Absentie en afronden', min: over }] : [])] });
    const { stukken } = await Pakket.maak('inval', les, alles, { groep: verdeel(keuze.klas, a.groepsgrootte ?? 2), oneven: keuze.klas % (a.groepsgrootte ?? 2) !== 0 }); if (dit !== beurt) return;
    vind('melding').textContent = !pastWerkvorm ? `Er is op ${keuze.niveau} geen invalles met deze werkvorm. Deze les past wel bij je andere keuzes.` : '';
    kaart.replaceChildren(...stukken);
    acties.replaceChildren(
      ...(keuze.scherm === 'ja' ? [maak('a', { class: 'knop', href: Materiaal.metKeuze(Materiaal.bord(x), { tijd: minuten }) }, icoon('scherm'), 'Start op het bord')] : []),
      ...(rij.length > 1 ? [knop('Ander voorstel', 'wissel', () => { nr += 1; toon({ focus: true }); })] : []),
      knop('Open in Mijn les', 'planner', () => { MijnLes.nieuw(les); location.href = 'mijn-les.html'; }),
      knop('Print de invalkaart', 'print', () => print()),
      ...(keuze.printer === 'ja' ? [maak('a', { class: 'knop lijn', href: `${Materiaal.metKeuze(Materiaal.pagina(x), { tijd: minuten })}#klas` }, icoon('werkblad'), 'Leerlingblad printen')] : []));
    vind('tip').textContent = [keuze.scherm === 'ja' ? '' : 'Geen digibord? Schrijf over wat onder “Dit zet je op het bord” staat.', keuze.apparaat === 'ja' ? 'Hebben leerlingen een laptop? Dan mogen ze hun tekst ook typen. Nodig is het niet.' : ''].filter(Boolean).join(' ');
    if (focus) kaart.querySelector('h2')?.focus();
  }

  // ---------- Het formulier ----------
  function maakFormulier() {
    const groep = (naam, titel, keuzes) => maak('fieldset', { class: 'invalkeuze' }, maak('legend', {}, titel), maak('div', {}, ...keuzes.map(([w, t]) => { const el = maak('input', { type: 'radio', name: naam, value: w, autocomplete: 'off' }); el.checked = String(keuze[naam]) === String(w); return maak('label', {}, el, maak('span', {}, t)); })));
    const getal = (naam, titel, van, tot, uitleg) => { const el = maak('input', { type: 'number', name: naam, min: van, max: tot, inputmode: 'numeric', autocomplete: 'off', id: `in-${naam}` }); el.value = keuze[naam]; return maak('div', { class: 'invalgetal' }, maak('label', { for: `in-${naam}` }, titel), el, maak('span', { class: 'zacht' }, uitleg)); };
    const jaNee = [['ja', 'Ja'], ['nee', 'Nee']];
    vind('vorm').replaceChildren(groep('niveau', 'Niveau', NIVEAUS.map((n) => [n, n])), groep('tijd', 'Lestijd', TIJDEN.map((t) => [t, `${t} min`])),
      maak('details', { class: 'invalmeer' }, maak('summary', {}, 'Meer keuzes: klas, digibord, printer'), maak('div', {}, getal('klas', 'Aantal leerlingen', 2, 40, 'We rekenen de groepjes uit.'), getal('tijd2', 'Andere lestijd', 15, 60, 'Van 15 tot 60 minuten.'),
        groep('scherm', 'Heb je een digibord?', jaNee), groep('printer', 'Kun je printen?', jaNee), groep('apparaat', 'Hebben leerlingen een laptop of telefoon?', jaNee), groep('werkvorm', 'Werkvorm', [['', 'Maakt niet uit'], ['tweetallen', 'Tweetallen'], ['groepjes', 'Groepjes'], ['klassikaal', 'Klassikaal']]))));
    vind('in-tijd2').value = keuze.tijd;
    vind('vorm').addEventListener('change', ({ target: t }) => {
      if (t.name === 'tijd2' || t.name === 'tijd') { keuze.tijd = Math.min(60, Math.max(15, Math.round(Number(t.value)) || 45)); vind('in-tijd2').value = keuze.tijd; for (const el of vind('vorm').querySelectorAll('[name="tijd"]')) el.checked = Number(el.value) === keuze.tijd; } else if (t.name === 'klas') { keuze.klas = Math.min(40, Math.max(2, Math.round(Number(t.value)) || 27)); t.value = keuze.klas; } else keuze[t.name] = t.value;
      if (['niveau', 'werkvorm'].includes(t.name)) nr = 0; toon();
    });
    vind('vorm').addEventListener('submit', (e) => e.preventDefault());
  }

  async function start() { leesKeuze(); alles = await Materiaal.laad(); maakFormulier(); vind('laden').hidden = true; vind('vlak').hidden = false; document.body.dataset.pakket = 'inval'; await toon(); }
  start().catch((fout) => { console.error(fout); vind('laden').hidden = false; vind('laden').replaceChildren(maak('p', {}, 'Het laden lukt nu niet. Kijk of je internet hebt en laad de pagina opnieuw.')); });
})();
