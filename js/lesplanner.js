'use strict';

// English Hub: de lesplanner (mijn-les.html).
//
// Links staat je les, met een tijdlijn. Rechts zoek je materiaal om toe te voegen. Op een telefoon staan ze onder elkaar.
// Alles wat je doet, blijft in deze browser. Je kunt je les als bestand bewaren en op een andere computer openen.
// In dat bestand staan alleen nummers van lessen, minuten en je eigen tekst. Nooit antwoorden, bestanden of namen van leerlingen.
//
// Bewaren, tellen en controleren gebeurt in js/mijnles.js. Printen gebeurt in js/pakket.js.

(() => {
  const vind = (id) => document.getElementById(id), vlak = vind('vlak'), minuten = (n) => `${n} ${n === 1 ? 'minuut' : 'minuten'}`;
  let alles, index, vervang = null, zoekwoord = '', openDeel = null;
  const terug = [];   // voor Ongedaan maken: hoe de les er steeds uitzag
  const activiteiten = new Map();   // het bestand van een activiteit, voor de routes en "Ik heb minder tijd"

  const van = (d) => d.id && alles.find((x) => x.id === d.id);
  const naam = (d) => van(d)?.titel ?? d.eigen ?? 'Dit onderdeel bestaat niet meer';
  const isActiviteit = (d) => d.id && Materiaal.ACTIVITEITEN.includes(d.id.split('/')[0]) && van(d);
  async function haalActiviteit(id) { if (!activiteiten.has(id)) activiteiten.set(id, await haal(`activiteiten/${id}.json`)); return activiteiten.get(id); }

  function wijzig(doe, melding = '') { const voor = MijnLes.huidig(); terug.push(structuredClone(voor)); if (terug.length > 30) terug.shift(); MijnLes.wijzig(doe); toon(); if (melding) zeg(melding); }
  const zeg = (tekst) => { vind('planmelding').textContent = tekst; };
  const knop = (tekst, beeld, doe, { stijl = 'knop lijn', los = false, label } = {}) => { const el = maak('button', { type: 'button', class: stijl, ...(label && { 'aria-label': label }), ...(los && { title: tekst }) }, icoon(beeld), ...(los ? [] : [maak('span', {}, tekst)])); el.addEventListener('click', doe); return el; };
  const kies = (label, keuzes, nu, doe, id) => { const el = maak('select', { autocomplete: 'off', ...(id && { id }) }, ...keuzes.map(([w, t]) => maak('option', { value: w }, t))); el.value = nu; el.addEventListener('change', () => doe(el.value)); return maak('label', { class: 'planveld' }, maak('span', {}, label), el); };
  const veld = (label, waarde, doe, { soort = 'text', ...rest } = {}) => { const el = maak(soort === 'lang' ? 'textarea' : 'input', { ...(soort !== 'lang' && { type: soort }), autocomplete: 'off', ...rest }); el.value = waarde; el.addEventListener('change', () => doe(el.value)); return maak('label', { class: 'planveld' }, maak('span', {}, label), el); };


  // ==================== EEN VENSTER MET EEN VRAAG ====================

  function venster(titel, inhoud, knoppen) {
    const doos = maak('dialog', { class: 'planvenster', 'aria-label': titel }), sluit = () => { doos.close(); doos.remove(); }, was = document.activeElement;
    doos.append(maak('h2', {}, titel), ...inhoud, maak('div', { class: 'knoppen' }, ...knoppen(sluit)));
    doos.addEventListener('close', () => { doos.remove(); if (was?.isConnected) was.focus(); }); document.body.append(doos); doos.showModal(); return doos;
  }


  // ==================== DE ONDERDELEN ====================

  function maakDeel({ deel: d, van: a, tot, samen }, i, les) {
    const x = van(d), adresKeuze = { tijd: d.route, hulp: d.hulp, les: d.les }, label = naam(d), n = les.delen.length;
    const wijzigDeel = (doe, melding) => wijzig((l) => doe(l.delen.find((y) => y.k === d.k), l), melding);
    const schuif = (stap) => { wijzig((l) => { const [r] = l.delen.splice(i, 1); l.delen.splice(i + stap, 0, r); }, `${label} staat nu op plek ${i + 1 + stap} van ${n}.`); document.querySelector(`[data-k="${d.k}"] .${stap < 0 ? 'op' : 'neer'}`)?.focus(); };
    const el = maak('li', { class: `plandeel${samen ? ' samen' : ''}${vervang === d.k ? ' kies' : ''}`, 'data-k': d.k, draggable: 'false' });
    const greep = maak('span', { class: 'greep', draggable: 'true', title: 'Sleep dit onderdeel', 'aria-hidden': 'true' }, '⠿');
    greep.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', d.k); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setDragImage(el, 20, 20); });
    el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('hierheen'); }); el.addEventListener('dragleave', () => el.classList.remove('hierheen'));
    el.addEventListener('drop', (e) => { e.preventDefault(); const k = e.dataTransfer.getData('text/plain'); if (k && k !== d.k) wijzig((l) => { const j = l.delen.findIndex((y) => y.k === k); if (j < 0) return; const [r] = l.delen.splice(j, 1); l.delen.splice(i, 0, r); }, 'De volgorde is veranderd.'); });

    const minVeld = maak('input', { type: 'number', min: '0', max: '300', inputmode: 'numeric', 'aria-label': `Minuten voor ${label}`, autocomplete: 'off' }); minVeld.value = d.min;
    minVeld.addEventListener('change', () => wijzigDeel((y) => { y.min = Math.min(300, Math.max(0, Math.round(Number(minVeld.value)) || 0)); }));
    const velden = maak('div', { class: 'planvelden', id: `inst-${d.k}`, ...(openDeel !== d.k && { hidden: '' }) });
    const instel = knop('Instellen', 'klok', () => { velden.hidden = !velden.hidden; openDeel = velden.hidden ? null : d.k; instel.setAttribute('aria-expanded', String(!velden.hidden)); }, { stijl: 'planknop metnaam', label: `Instellen en aantekening bij ${label}` });
    instel.setAttribute('aria-expanded', String(!velden.hidden)); instel.setAttribute('aria-controls', velden.id);
    const act = activiteiten.get(d.id);
    if (act) {
      const routes = Blad.routes(act), hulp = Blad.hulpsoorten(act);
      if (act.lessen?.length > 1) velden.append(kies('Les van dit project', act.lessen.map((l, i) => [i + 1, `Les ${i + 1}: ${l.naam}`]), d.les ?? 1, (w) => wijzigDeel((y) => { y.les = Number(w); }, `${label}: je geeft nu les ${w}.`)));
      if (routes.length > 1) velden.append(kies('Route', routes.map((r) => [r.minuten, `${r.naam ? `${r.naam}: ` : ''}${minuten(r.minuten)}`]), d.route ?? routes[0].minuten, (w) => wijzigDeel((y) => { y.route = Number(w); y.min = Number(w); }, `${label} duurt nu ${minuten(Number(w))}.`)));
      if (hulp.length > 1) velden.append(kies('Steun bij de taak', hulp.map((h) => [h, Blad.HULP[h]]), d.hulp ?? 'standard', (w) => wijzigDeel((y) => { y.hulp = w; })));
    }
    velden.append(kies('Wisseltijd erna', [0, 1, 2, 3, 5].map((m) => [m, m ? minuten(m) : 'Geen']), [0, 1, 2, 3, 5].includes(d.wissel) ? d.wissel : 0, (w) => wijzigDeel((y) => { y.wissel = Number(w); })),
      kies('Wie doet dit?', [['', 'De hele klas'], ['A', 'Een groep, tegelijk (A)'], ['B', 'Een groep, tegelijk (B)'], ['C', 'Een groep, tegelijk (C)']], d.groep, (w) => wijzigDeel((y) => { y.groep = w; }, w ? 'Onderdelen met dezelfde letter die onder elkaar staan, gebeuren tegelijk. Alleen het langste telt mee.' : '')));
    if (!d.id) velden.append(veld('Naam van dit onderdeel', d.eigen, (w) => wijzigDeel((y) => { y.eigen = w; }), { maxlength: '200' }));
    velden.append(veld('Mijn aantekening', d.noot, (w) => wijzigDeel((y) => { y.noot = w; }), { soort: 'lang', rows: '2', maxlength: '1000' }));

    el.append(greep, maak('p', { class: 'plantijd' }, maak('b', {}, `${a}–${tot}`), maak('span', { class: 'verborgen' }, ' minuten')),
      maak('div', { class: 'plannaam' }, x ? maak('a', { href: Materiaal.metKeuze(Materiaal.pagina(x), adresKeuze), lang: Materiaal.taalVan(x) }, label) : maak('b', {}, label),
        maak('p', { class: 'zacht' }, x ? [(x.niveaus ?? []).join(', '), Materiaal.soortnaam(x), x.minuten?.length ? '' : 'tijd is geschat', d.hulp && d.hulp !== 'standard' ? Blad.HULP[d.hulp].toLowerCase() : ''].filter(Boolean).join(' · ') : d.id ? 'Dit materiaal is er niet meer. Kies iets anders, of haal het weg. De rest van je les blijft staan.' : 'Eigen onderdeel, komt ook op het bord'),
        ...(samen ? [maak('p', { class: 'samenregel' }, `Tegelijk met groep ${d.groep}`)] : []), ...(d.noot ? [maak('p', { class: 'planoot' }, d.noot)] : [])),
      maak('label', { class: 'planmin' }, minVeld, maak('span', {}, 'min')),
      maak('div', { class: 'planknoppen' },
        Object.assign(knop('Omhoog', 'omhoog', () => schuif(-1), { stijl: 'planknop op', los: true, label: `Zet ${label} hoger` }), { disabled: i === 0 }), Object.assign(knop('Omlaag', 'omlaag', () => schuif(1), { stijl: 'planknop neer', los: true, label: `Zet ${label} lager` }), { disabled: i === n - 1 }),
        knop('Kopieer', 'kopie', () => wijzig((l) => { l.delen.splice(i + 1, 0, { ...structuredClone(d), k: '' }); }, `${label} staat er nu twee keer in.`), { stijl: 'planknop', los: true, label: `Kopieer ${label}` }),
        knop('Vervang', 'wissel', () => { vervang = vervang === d.k ? null : d.k; toon(); if (vervang) { zeg(`Kies bij Materiaal zoeken wat er in de plaats komt van ${label}.`); vind('planzoek').focus(); } }, { stijl: 'planknop', los: true, label: `Vervang ${label}` }),
        knop('Haal weg', 'wis', () => { wijzig((l) => { l.delen.splice(i, 1); }, `${label} is weg. Met Ongedaan maken zet je het terug.`); (document.querySelectorAll('.plandeel .plannaam a')[Math.min(i, n - 2)] ?? vind('planzoek')).focus(); }, { stijl: 'planknop', los: true, label: `Haal ${label} weg` }), instel),
      velden);
    return el;
  }


  // ==================== PAST HET IN DE TIJD? ====================
  // We stellen iets voor. Er verandert pas iets als je erop klikt.

  function voorstellen(les, totaal) {
    const over = les.tijd - totaal, uit = [];
    if (over < 0) {
      for (const d of les.delen) { const act = activiteiten.get(d.id), nu = d.route ?? d.min, korter = act && Blad.routes(act).filter((r) => r.minuten < nu).sort((a, b) => b.minuten - a.minuten).find((r) => nu - r.minuten >= -over) ; const kortste = korter ?? (act && Blad.routes(act).filter((r) => r.minuten < nu).sort((a, b) => a.minuten - b.minuten)[0]); if (kortste) uit.push([`Doe de route van ${minuten(kortste.minuten)} bij “${naam(d)}”. Dat scheelt ${minuten(nu - kortste.minuten)}.`, (l) => { const y = l.delen.find((z) => z.k === d.k); y.route = kortste.minuten; y.min = kortste.minuten; }]); }
      const kan = les.delen.filter((d) => d.min >= -over).sort((a, b) => a.min - b.min)[0]; if (kan && les.delen.length > 1) uit.push([`Haal “${naam(kan)}” weg. Dat scheelt ${minuten(kan.min)}.`, (l) => { l.delen = l.delen.filter((z) => z.k !== kan.k); }]);
      const { wissels: wissel } = MijnLes.tijdlijn(les); if (wissel >= -over) uit.push([`Reken geen wisseltijd. Dat scheelt ${minuten(wissel)}, maar het wordt krap.`, (l) => { for (const z of l.delen) z.wissel = 0; }]);
      if (les.delen.length === 1 && !uit.length) uit.push([`Zet “${naam(les.delen[0])}” op ${minuten(les.tijd)}. Kies dan zelf wat je overslaat.`, (l) => { l.delen[0].min = les.tijd; }]);
    } else if (over >= 3 && les.delen.length) {
      const niveau = les.delen.map(van).find((x) => x?.niveaus)?.niveaus[0], past = alles.filter((x) => x.soort === 'starter' && x.minuten?.[0] <= over && (!niveau || x.niveaus.includes(niveau)) && !les.delen.some((d) => d.id === x.id)).sort((a, b) => b.minuten[0] - a.minuten[0]);
      for (const x of past.slice(0, 2)) uit.push([`Voeg “${x.titel}” toe (${minuten(x.minuten[0])}).`, (l) => { l.delen.push({ id: x.id, min: x.minuten[0], wissel: 0, groep: '', noot: '' }); }]);
    }
    return uit.slice(0, 3);
  }

  function maakTijd(les, totaal) {
    const over = les.tijd - totaal, leeg = !les.delen.length, stand = leeg ? 'leeg' : over < 0 ? 'teveel' : over > 5 ? 'tekort' : 'goed';
    const tekst = leeg ? `Je hebt ${minuten(les.tijd)}. Voeg je eerste onderdeel toe.` : over < 0 ? `${minuten(-over)} te veel` : over === 0 ? 'Past precies' : `${minuten(over)} over`;
    const balk = maak('div', { class: 'tijdbalk', 'aria-hidden': 'true' }, ...MijnLes.tijdlijn(les).rij.map(({ deel, van: a, tot }) => maak('i', { style: `left:${Math.min(100, (a / Math.max(les.tijd, totaal)) * 100)}%;width:${((tot - a) / Math.max(les.tijd, totaal, 1)) * 100}%`, ...(deel.groep && { class: 'groepdeel' }) })), maak('b', { style: `left:${Math.min(100, (les.tijd / Math.max(les.tijd, totaal, 1)) * 100)}%` }));
    const lijst = voorstellen(les, totaal);
    return maak('div', { class: `plantotaal ${stand}` }, maak('p', { class: 'totaalregel', role: 'status' }, maak('b', {}, `${totaal} van ${les.tijd} minuten`), ` · ${tekst}`), balk,
      ...(lijst.length ? [maak('div', { class: 'voorstel' }, maak('p', {}, over < 0 ? 'Zo past het wel:' : 'Dit past er nog bij:'), ...lijst.map(([t, doe]) => knop(t, over < 0 ? 'min' : 'plus', () => wijzig(doe, 'Je les is aangepast.'), { stijl: 'voorstelknop' })))] : []),
      ...(leeg ? [] : [knop('Ik heb minder tijd', 'klok', minderTijd)]));
  }

  // "Ik heb minder tijd": laat zien wat er vervalt, wat moet blijven en hoe je het doel controleert. Dan pas kies je.
  async function minderTijd() {
    const les = MijnLes.huidig(), { totaal } = MijnLes.tijdlijn(les), uitleg = maak('div', { class: 'minder' }), tijdveld = maak('input', { type: 'number', min: '5', max: '300', inputmode: 'numeric', autocomplete: 'off' }); tijdveld.value = Math.max(5, Math.min(les.tijd, totaal) - 10);
    let plan = null; const doen = knop('Pas mijn les aan', 'vink', () => { sluiten(); wijzig((l) => { l.tijd = plan.tijd; l.delen = plan.delen; }, `Je les is nu ${minuten(plan.totaal)}.`); }, { stijl: 'knop' }); let sluiten = () => {};
    function reken() {
      const doel = Math.min(300, Math.max(5, Number(tijdveld.value) || 5)), delen = structuredClone(les.delen), weg = [], blijft = [];
      const tot = () => MijnLes.tijdlijn({ ...les, delen }).totaal;
      // 1. wat er niet meer is, gaat weg. 2. kortere routes: eerst waar je het meeste wint. 3. onderdelen zonder kern weg, maar het eerste en het laatste blijven als het kan.
      for (let i = delen.length - 1; i >= 0; i -= 1) if (tot() > doel && delen.length > 1 && delen[i].id && !van(delen[i])) { weg.push({ kop: naam(delen[i]), tekst: `Haal dit weg (${minuten(delen[i].min)}).` }); delen.splice(i, 1); }
      const eerst = new Map(delen.map((d) => [d.k, d.route ?? d.min]));
      for (;;) {
        if (tot() <= doel) break;
        const kan = delen.map((d) => { const act = activiteiten.get(d.id), nu = d.route ?? d.min; if (!act) return null; const r = Blad.routes(act).filter((y) => y.minuten < nu).sort((a, b) => b.minuten - a.minuten)[0]; return r && { d, act, r, winst: nu - r.minuten, nu }; }).filter(Boolean).sort((a, b) => b.winst - a.winst)[0];
        if (!kan) break;
        const begin = eerst.get(kan.d.k), oud = Blad.routes(kan.act).find((y) => y.minuten === begin) ?? Blad.routes(kan.act)[0], al = weg.findIndex((w) => w.k === kan.d.k); if (al >= 0) weg.splice(al, 1); kan.d.route = kan.r.minuten; kan.d.min = kan.r.minuten;
        weg.push({ k: kan.d.k, kop: naam(kan.d), tekst: `Van ${begin} naar ${minuten(kan.r.minuten)}. Dit vervalt: ${oud.stappen.filter((s) => !kan.r.stappen.some((t) => t.kop === s.kop)).map((s) => s.kop).join(', ') || 'niets, maar de stappen zijn korter'}.` });
        if (kan.act.korter) blijft[0] = kan.act.korter;
      }
      while (tot() > doel && delen.length > 1) { const j = delen.findIndex((d, i) => !d.kern && i > 0 && i < delen.length - 1), k = j < 0 ? delen.length - 2 : j; const [d] = delen.splice(Math.max(0, k), 1); weg.push({ kop: naam(d), tekst: `Dit onderdeel vervalt helemaal (${minuten(d.min)}).` }); }
      if (tot() > doel) { const d = delen[0]; const nieuw = Math.max(1, d.min - (tot() - doel)); weg.push({ kop: naam(d), tekst: `Van ${d.min} naar ${minuten(nieuw)}. Doe minder vragen, en houd de laatste minuut voor de controle.` }); d.min = nieuw; }
      plan = { tijd: doel, delen, totaal: tot() };
      const controle = delen.map((d) => activiteiten.get(d.id)).map((a, i) => { const st = a && (Blad.routes(a).find((r) => r.minuten === delen[i].route) ?? Blad.routes(a)[0]).stappen.filter((s) => s.kern).at(-1); return st && `${st.kop}: ${st.doe}`; }).filter(Boolean).at(-1);
      uitleg.replaceChildren(...(weg.length ? [maak('h3', {}, 'Dit kan vervallen'), maak('ul', { class: 'punten' }, ...weg.map((w) => maak('li', {}, maak('b', {}, `${w.kop}: `), ...Blad.opmaak(w.tekst))))] : [maak('p', {}, 'Je les past al in deze tijd. Er hoeft niets weg.')]),
        ...(blijft.length ? [maak('h3', {}, 'Dit moet blijven'), maak('p', {}, ...Blad.opmaak(blijft[0]))] : []), ...(controle ? [maak('h3', {}, 'Zo controleer je het doel'), maak('p', {}, ...Blad.opmaak(controle))] : []), maak('p', { class: 'zacht' }, `Je les duurt dan ${minuten(plan.totaal)}. Met Ongedaan maken zet je alles terug.`));
      doen.disabled = !weg.length;
    }
    tijdveld.addEventListener('input', reken); reken();
    venster('Ik heb minder tijd', [maak('label', { class: 'planveld' }, maak('span', {}, 'Hoeveel minuten heb je?'), tijdveld), uitleg], (sluit) => { sluiten = sluit; return [doen, knop('Laat zoals het is', 'sluit', sluit)]; });
  }


  // ==================== DE ZOEKER ====================

  function toonZoeker() {
    const doos = vind('planresultaten'), les = MijnLes.huidig(), over = les.tijd - MijnLes.tijdlijn(les).totaal;
    let lijst, kop; const niveau = les.delen.map(van).find((x) => x?.niveaus)?.niveaus[0], past = (x) => (x.niveaus?.includes(niveau) ? 2 : 0) + (x.soort === 'starter' ? 1 : 0);   // eerst hetzelfde niveau, dan een korte starter
    if (zoekwoord.trim()) { const { tekst, filters } = Zoeken.naarFilters(index, zoekwoord); lijst = Zoeken.zoek(index, tekst).gevonden.filter((x) => Zoeken.past(x, filters)); kop = lijst.length ? `${lijst.length} gevonden` : 'Niets gevonden. Probeer minder woorden.'; } else { const fav = MijnLes.favorieten().map((id) => alles.find((x) => x.id === id)).filter(Boolean); lijst = fav.length ? fav : alles.filter((x) => x.minuten?.[0] <= Math.max(5, over) && x.soort !== 'tool').sort((a, b) => past(b) - past(a) || b.minuten[0] - a.minuten[0]); kop = fav.length ? 'Je favorieten' : 'Past in de tijd die over is'; if (!lijst.length) { lijst = MijnLes.recent().map((id) => alles.find((x) => x.id === id)).filter(Boolean); kop = lijst.length ? 'Laatst bekeken' : 'Typ wat je zoekt: een niveau, een vaardigheid, een onderwerp of een tijd.'; } }
    const kiesNu = (x) => { const min = Materiaal.planminuten(x), nieuw = { id: x.id, min, wissel: 1, groep: '', noot: '', ...(Materiaal.ACTIVITEITEN.includes(x.soort) && x.minuten?.length > 1 && { route: min }) }; if (vervang) { const k = vervang; vervang = null; wijzig((l) => { const i = l.delen.findIndex((d) => d.k === k); if (i >= 0) l.delen[i] = { ...nieuw, k }; }, `Vervangen door ${x.titel}.`); } else wijzig((l) => { l.delen.push(nieuw); }, `${x.titel} staat onderaan in je les.`); };
    doos.replaceChildren(maak('p', { class: 'zacht', role: 'status' }, kop), maak('ul', {}, ...lijst.filter((x) => x.soort !== 'tool').slice(0, 12).map((x) => maak('li', {}, maak('div', {}, maak('a', { href: Materiaal.pagina(x), lang: Materiaal.taalVan(x) }, x.titel), maak('p', { class: 'zacht' }, [(x.niveaus ?? []).join(', '), Materiaal.soortnaam(x), Materiaal.tijd(x)].filter(Boolean).join(' · '))), knop(vervang ? 'Kies' : 'Voeg toe', vervang ? 'wissel' : 'plus', () => kiesNu(x), { label: `${vervang ? 'Kies' : 'Voeg toe'}: ${x.titel}` })))));
  }


  // ==================== BEWAREN, OPENEN EN PRINTEN ====================

  function bewaarBestand() { const les = MijnLes.huidig(), a = maak('a', { href: URL.createObjectURL(new Blob([MijnLes.naarBestand(les)], { type: 'application/json' })), download: `${les.titel.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mijn-les'}.json` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); zeg('Je les staat bij je downloads.'); }
  const openveld = maak('input', { type: 'file', accept: '.json,application/json', hidden: '' });
  openveld.addEventListener('change', async () => {
    const [bestand] = openveld.files; if (!bestand) return; const { les, weg, fout } = MijnLes.uitBestand(await bestand.text()); openveld.value = '';
    if (fout) { venster('Dit bestand kan niet open', [maak('p', {}, fout)], (sluit) => [knop('Sluit', 'sluit', sluit, { stijl: 'knop' })]); return; }
    MijnLes.zet(les); terug.length = 0; await laadActiviteiten(); toon(); const mist = les.delen.filter((d) => d.id && !van(d)).length;
    zeg(`${les.titel} is geopend.${weg ? ` ${weg} ${weg === 1 ? 'onderdeel' : 'onderdelen'} konden we niet lezen.` : ''}${mist ? ` ${mist} ${mist === 1 ? 'onderdeel bestaat' : 'onderdelen bestaan'} niet meer. Kies daar iets anders voor.` : ''}`);
  });
  function verwijder() { const les = MijnLes.huidig(); venster('Les verwijderen?', [maak('p', {}, `Weet je zeker dat je “${les.titel}” wilt verwijderen? Dit kun je niet ongedaan maken.`)], (sluit) => [knop('Ja, verwijder', 'wis', () => { sluit(); MijnLes.verwijder(les.id); terug.length = 0; toon(); zeg('De les is verwijderd.'); }, { stijl: 'knop' }), knop('Nee, bewaar', 'sluit', sluit)]); }

  async function printPakket(soort) {
    const les = MijnLes.huidig(), vak = vind('pakket'); zeg('Je pakket wordt gemaakt.');
    try {
      const { stukken, los } = await Pakket.maak(soort, les, alles); vak.replaceChildren(...stukken); document.body.dataset.pakket = soort;
      const plaatjes = [...vak.querySelectorAll('img')]; for (const p of plaatjes) p.loading = 'eager'; await Promise.race([Promise.all(plaatjes.map((p) => p.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 3000))]);
      document.title = `${les.titel} - ${{ klas: 'leerlingpakket', docent: 'docentpakket', kaart: 'instructie' }[soort]}`;
      print(); zeg('');
      vind('losse').replaceChildren(...(los.length ? [maak('p', {}, maak('b', {}, 'Deze onderdelen hebben eigen bladen. Print ze apart:')), maak('ul', { class: 'punten' }, ...los.map((x) => maak('li', {}, maak('a', { href: Materiaal.pagina(x) }, x.titel))))] : []));
    } catch (fout) { console.error(fout); zeg('Het pakket lukt nu niet. Kijk of je internet hebt en probeer het nog een keer.'); }
  }
  addEventListener('afterprint', () => { vind('pakket').replaceChildren(); delete document.body.dataset.pakket; document.title = 'Mijn les - English Hub'; });   // de antwoorden blijven dus niet op de pagina staan


  // ==================== DE PAGINA ====================

  async function laadActiviteiten() { await Promise.all([...new Set(MijnLes.huidig().delen.filter(isActiviteit).map((d) => d.id))].map((id) => haalActiviteit(id).catch(() => null))); }

  function toon() {
    const staat = MijnLes.alles(), les = MijnLes.huidig(), { rij, totaal } = MijnLes.tijdlijn(les), melding = vind('planmelding')?.textContent ?? '';
    const nieuw = les.delen.filter((d) => isActiviteit(d) && !activiteiten.has(d.id)); if (nieuw.length) laadActiviteiten().then(toon);   // de routes komen er zo bij
    const eerste = les.delen.find((d) => van(d) && Materiaal.inKeten(van(d)));
    vlak.replaceChildren(
      ...(MijnLes.kanBewaren() ? [] : [maak('p', { class: 'planwaarschuwing' }, 'Deze browser wil niets bewaren. Je kunt gewoon verder, maar als je de pagina sluit, is je les weg. Kies “Bewaar als bestand” om hem te houden.')]),
      maak('div', { class: 'planboven' },
        maak('div', { class: 'planvelden kopvelden' }, veld('Titel', les.titel, (w) => wijzig((l) => { l.titel = w; }), { maxlength: '120' }), veld('Klas', les.klas, (w) => wijzig((l) => { l.klas = w; }), { maxlength: '80', placeholder: 'Bijvoorbeeld 3 vmbo-kb' }), veld('Lestijd in minuten', les.tijd, (w) => wijzig((l) => { l.tijd = w; }), { soort: 'number', min: '5', max: '300', inputmode: 'numeric' }), veld('Doel van de les', les.doel, (w) => wijzig((l) => { l.doel = w; }), { maxlength: '300', placeholder: 'Aan het eind kan de klas …' })),
        maak('div', { class: 'planacties' }, ...(eerste ? [maak('a', { class: 'knop', href: Materiaal.metKeuze(Materiaal.bord(van(eerste)), { tijd: eerste.route, hulp: eerste.hulp, les: eerste.les, mijnles: eerste.k }) }, icoon('scherm'), 'Start op het bord')] : []),
          ...(les.delen.length ? [knop('Leerlingpakket', 'print', () => printPakket('klas')), knop('Docentpakket', 'print', () => printPakket('docent')), knop('Instructie zonder printen', 'uitleg', () => printPakket('kaart'))] : []))),
      maak('div', { id: 'losse', class: 'losse' }),
      maak('div', { class: 'plankolommen' },
        maak('section', { class: 'planles', 'aria-labelledby': 'les-kop' }, maak('div', { class: 'plankop' }, maak('h2', { id: 'les-kop' }, 'Je les'), Object.assign(knop('Ongedaan maken', 'ongedaan', () => { const oud = terug.pop(); if (oud) { MijnLes.zet(oud); toon(); zeg('Je laatste verandering is teruggedraaid.'); } }), { disabled: !terug.length })),
          maakTijd(les, totaal), maak('p', { id: 'planmelding', class: 'planmelding', role: 'status' }, melding),
          maak('ol', { class: 'plandelen' }, ...rij.map((r, i) => maakDeel(r, i, les))),
          maak('form', { class: 'eigendeel', id: 'eigendeel' }, maak('label', { class: 'planveld' }, maak('span', {}, 'Iets van jezelf toevoegen'), maak('input', { type: 'text', name: 'wat', maxlength: '200', autocomplete: 'off', placeholder: 'Bijvoorbeeld huiswerk bespreken' })), maak('label', { class: 'planveld smal' }, maak('span', {}, 'Minuten'), maak('input', { type: 'number', name: 'min', min: '1', max: '300', value: '5', inputmode: 'numeric', autocomplete: 'off' })), maak('button', { type: 'submit', class: 'knop lijn' }, icoon('plus'), 'Voeg toe'))),
        maak('section', { class: 'planzoeker', 'aria-labelledby': 'zoek-kop' }, maak('h2', { id: 'zoek-kop' }, vervang ? 'Kies iets anders' : 'Materiaal zoeken'), ...(vervang ? [knop('Toch niet vervangen', 'sluit', () => { vervang = null; toon(); }, { stijl: 'link' })] : []),
          maak('div', { class: 'zoekvorm klein' }, maak('label', { class: 'verborgen', for: 'planzoek' }, 'Zoek materiaal voor je les'), icoon('zoek'), Object.assign(maak('input', { type: 'search', id: 'planzoek', placeholder: 'Bijvoorbeeld A2 spreken 10 min', autocomplete: 'off', spellcheck: 'false', maxlength: '120' }), { value: zoekwoord })), maak('div', { id: 'planresultaten', class: 'planresultaten' }))),
      maak('section', { class: 'planbewaren', 'aria-labelledby': 'bewaar-kop' }, maak('h2', { id: 'bewaar-kop' }, 'Mijn lessen'), maak('p', { class: 'zacht' }, 'Je lessen, favorieten en wat je laatst bekeek, staan alleen in deze browser. Wis je de browser, dan zijn ze weg. Bewaar een les als bestand om hem te houden of op een andere computer te openen.'),
        ...(staat.lessen.length > 1 ? [kies('Open een andere les', staat.lessen.map((l) => [l.id, `${l.titel}${l.klas ? ` (${l.klas})` : ''}`]), les.id, async (id) => { MijnLes.kies(id); terug.length = 0; await laadActiviteiten(); toon(); zeg('De les is geopend.'); })] : []),
        maak('div', { class: 'knoppen' }, knop('Nieuwe les', 'plus', () => { MijnLes.nieuw({ titel: 'Nieuwe les', tijd: les.tijd, klas: les.klas }); terug.length = 0; toon(); zeg('Er staat een nieuwe, lege les klaar.'); }), knop('Maak een kopie', 'kopie', () => { MijnLes.nieuw({ ...les, titel: `${les.titel} (kopie)` }); toon(); zeg('Je werkt nu in de kopie.'); }), knop('Bewaar als bestand', 'download', bewaarBestand), knop('Open een bestand', 'omhoog', () => openveld.click()), knop('Verwijder deze les', 'wis', verwijder)), openveld));
    toonZoeker();
    let wacht; vind('planzoek').addEventListener('input', (e) => { zoekwoord = e.target.value; clearTimeout(wacht); wacht = setTimeout(toonZoeker, 120); });
    vind('eigendeel').addEventListener('submit', (e) => { e.preventDefault(); const f = new FormData(e.target), wat = String(f.get('wat')).trim(); if (!wat) { zeg('Typ eerst wat je gaat doen.'); e.target.querySelector('input').focus(); return; } wijzig((l) => { l.delen.push({ eigen: wat, min: Number(f.get('min')) || 5, wissel: 0, groep: '', noot: '' }); }, `${wat} staat onderaan in je les.`); vind('eigendeel').querySelector('input').focus(); });
  }

  async function start() {
    alles = await Materiaal.laad(); index = Zoeken.maakIndex(alles.filter((x) => x.soort !== 'tool'), GRAMMATICA);
    await laadActiviteiten(); vind('laden').hidden = true; vlak.hidden = false; vind('plankop').append(Leesstand.maakKnop()); toon();
    addEventListener('storage', (e) => { if (e.key === 'eh-mijnles') toon(); });   // verander je iets in een ander tabblad, dan zie je dat hier ook
  }
  start().catch((fout) => { console.error(fout); vind('laden').replaceChildren(maak('p', {}, 'Het laden lukt nu niet. Kijk of je internet hebt en laad de pagina opnieuw.')); });
})();
