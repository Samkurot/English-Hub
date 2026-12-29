'use strict';

// English Hub: wat alle hulpmiddelen samen gebruiken (tool.html en woordenlijst.html).
//
//   Tools.voeg('bingo', { velden, voorbeeld, maak })   een hulpmiddel met een formulier en een blad als uitkomst
//   Tools.voeg('timer', { bouw(doos) })                een hulpmiddel met een eigen vorm
//
// maak(waarden, zaad) geeft terug:
//   { fout }                       een zin in gewone taal. Er komt dan geen blad.
//   { tips, uitkomst, vellen }     tips en uitkomst staan alleen op het scherm. Een vel is { soort, naam, titel, inhoud }.
// soort is 'leerling' of 'docent'. Leerlingbladen en antwoordbladen print je altijd apart. Zo raakt een antwoord nooit tussen de blaadjes.
//
// Er gaat niets naar internet en we bewaren niets, behalve als je zelf op "Bewaar als mijn lijst" klikt.

const Tools = (() => {
  const register = new Map(), voeg = (id, tool) => register.set(id, tool); let teller = 0;
  const p = (tekst, kenmerken = {}) => maak('p', kenmerken, ...[tekst].flat());
  const knop = (tekst, beeld, doe, stijl = 'knop lijn') => { const el = maak('button', { type: 'button', class: stijl }, ...(beeld ? [icoon(beeld)] : []), maak('span', {}, tekst)); el.addEventListener('click', doe); return el; };


  // ==================== VELDEN ====================
  // Elk veld heeft een id, een naam en een soort: regel, tekst, getal, keuze, vink of lijst (een woordenlijst).

  function maakVeld(v) {
    const id = `v${teller += 1}-${v.id}`, uitleg = v.uitleg ? [p(v.uitleg, { class: 'veldhulp', id: `${id}-h` })] : [], bij = v.uitleg ? { 'aria-describedby': `${id}-h` } : {}; let el, doos;
    if (v.soort === 'vink') { el = maak('input', { type: 'checkbox', id, autocomplete: 'off', ...bij }); doos = maak('div', { class: 'tveld' }, maak('label', { class: 'vinkje', for: id }, el, maak('span', {}, v.naam)), ...uitleg); return { doos, geef: () => el.checked, zet: (w) => { el.checked = Boolean(w); }, element: el }; }
    if (v.soort === 'keuze') { el = maak('select', { id, autocomplete: 'off', ...bij }, ...v.keuzes.map(([w, naam]) => maak('option', { value: w }, naam))); el.value = v.waarde ?? v.keuzes[0][0]; } else if (v.soort === 'tekst') { el = maak('textarea', { id, rows: v.rijen ?? 6, autocomplete: 'off', spellcheck: 'false', maxlength: v.max ?? 20000, ...(v.taal && { lang: v.taal }), ...bij }); } else if (v.soort === 'getal') { el = maak('input', { id, type: 'number', min: v.min, max: v.max, step: v.stap ?? 1, inputmode: 'numeric', autocomplete: 'off', ...bij }); el.value = v.waarde ?? ''; } else el = maak('input', { id, type: 'text', maxlength: v.max ?? 200, autocomplete: 'off', ...bij });
    if (v.waarde !== undefined && v.soort !== 'getal') el.value = v.waarde;
    doos = maak('div', { class: `tveld${v.smal ? ' smal' : ''}` }, maak('label', { for: id }, v.naam), ...uitleg, el);
    return { doos, geef: () => (v.soort === 'getal' ? (el.value === '' ? null : Number(el.value)) : el.value), zet: (w) => { el.value = w ?? ''; }, element: el };
  }

  // Een woordenlijst kiezen of plakken. Je ziet meteen hoeveel woorden we lezen en welke regel niet klopt.
  let hublijsten = null;
  const haalHublijsten = async () => (hublijsten ??= (await haal('materiaal.json')).filter((x) => x.soort === 'woorden'));
  const alsRegels = (woorden) => woorden.map(([en, nl, vb]) => [en, nl, ...(vb ? [vb] : [])].join('; ')).join('\n');
  async function haalLijst(id) { const eigen = Woordenlijst.alles().find((l) => l.id === id); if (eigen) return eigen; if (!/^[a-z0-9-]+$/.test(id ?? '')) return null; const x = (await haalHublijsten()).find((y) => y.id === `woorden/${id}`); if (!x) return null; const a = await haal(`activiteiten/${x.id}.json`); return { id, naam: a.titel, woorden: a.lijst }; }

  function maakLijstveld({ min = 1, naam = 'Woorden', alleenEngels = false, bewaar = true, opVerandering } = {}) {
    const id = `v${teller += 1}-lijst`, kies = maak('select', { id: `${id}-kies`, autocomplete: 'off' }), vak = maak('textarea', { id, rows: 9, autocomplete: 'off', spellcheck: 'false', maxlength: 40000, 'aria-describedby': `${id}-h` }), stand = maak('div', { class: 'lijststand', role: 'status' });
    const vul = async () => { const hub = await haalHublijsten(), eigen = Woordenlijst.alles(), groep = (n, rij) => (rij.length ? [maak('optgroup', { label: n }, ...rij.map(([w, t]) => maak('option', { value: w }, t)))] : []); kies.replaceChildren(maak('option', { value: '' }, 'Kies een lijst'), ...groep('Mijn lijsten', eigen.map((l) => [l.id, `${l.naam} (${l.woorden.length})`])), ...groep('Van English Hub', hub.map((x) => [x.id.replace('woorden/', ''), x.titel]))); };
    const gelezen = () => { const u = Woordenlijst.lees(vak.value); if (alleenEngels) { for (const regel of vak.value.split(/\r?\n/)) { const t = regel.trim(); if (t && !/[;\t=,]| [-–] /.test(t) && !u.woorden.some(([en]) => en.toLowerCase() === t.toLowerCase())) u.woorden.push([t.slice(0, 80), '', '']); } u.fouten = u.fouten.filter(([, t]) => !/^Zet een tab|ontbreekt het Nederlandse/.test(t)); } return u; };
    function toon() { const { woorden, fouten, dubbel } = gelezen(); stand.replaceChildren(p(vak.value.trim() ? `${woorden.length} ${woorden.length === 1 ? 'woord' : 'woorden'} gelezen.` : 'Nog geen woorden.', { class: 'zacht' }), ...(fouten.length || dubbel.length ? [maak('ul', { class: 'regelfouten' }, ...[...fouten, ...dubbel].slice(0, 6).map(([nr, t]) => maak('li', {}, maak('b', {}, `Regel ${nr}: `), t)), ...(fouten.length + dubbel.length > 6 ? [maak('li', {}, `En nog ${fouten.length + dubbel.length - 6} regels.`)] : []))] : [])); opVerandering?.(woorden); }
    kies.addEventListener('change', async () => { const l = await haalLijst(kies.value); if (l) { vak.value = alsRegels(l.woorden); toon(); } }); vak.addEventListener('input', toon);
    const bestand = maak('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain', id: `${id}-f`, class: 'verborgen' }), melding = maak('span', { class: 'zacht', role: 'status' });
    bestand.addEventListener('change', async () => { const f = bestand.files[0]; bestand.value = ''; if (!f) return; if (f.size > 200000) { melding.textContent = 'Dit bestand is te groot. Een woordenlijst mag hoogstens 200 kB zijn.'; return; } const bytes = new Uint8Array(await f.arrayBuffer()); let tekst; try { tekst = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { tekst = new TextDecoder('windows-1252').decode(bytes); } vak.value = tekst.replace(/^\uFEFF/, '').replace(/\0/g, ''); melding.textContent = `${f.name} is gelezen.`; toon(); });
    const bewaarknop = knop('Bewaar als mijn lijst', 'plus', () => { const { woorden } = gelezen(); if (!woorden.length) { melding.textContent = 'Er staan nog geen woorden in.'; return; } const n = window.prompt('Hoe heet deze lijst?', 'Mijn woorden'); if (n === null) return; const l = Woordenlijst.zet({ naam: n, woorden }); vul().then(() => { kies.value = l.id; }); melding.textContent = `Bewaard in deze browser: ${l.naam}.`; });
    const doos = maak('div', { class: 'tveld lijstveld' }, maak('label', { for: kies.id }, 'Kies een woordenlijst'), kies, maak('label', { for: id }, `${naam}: één per regel`), p(alleenEngels ? 'Engels is genoeg. Een vertaling mag erachter, met een puntkomma ertussen.' : 'Eerst Engels, dan een puntkomma, dan Nederlands. Uit Excel plakken kan ook.', { class: 'veldhulp', id: `${id}-h` }), vak, stand, maak('div', { class: 'knoppen klein' }, maak('label', { class: 'knop lijn', for: bestand.id }, icoon('download'), 'Open een CSV-bestand'), bestand, ...(bewaar ? [bewaarknop] : []), melding));
    toon(); const klaar = vul();
    return { doos, element: vak, geef: () => gelezen().woorden, zet: (w) => { vak.value = typeof w === 'string' ? w : alsRegels(w ?? []); kies.value = ''; toon(); }, kies: async (lijstId) => { await klaar; const l = await haalLijst(lijstId); if (!l) return null; vak.value = alsRegels(l.woorden); kies.value = lijstId; toon(); return l; }, min };
  }


  // ==================== BLADEN OM TE PRINTEN ====================

  // Een vel papier. Een leerlingblad heeft een regel voor naam, klas en datum. Een docentblad heeft een duidelijk label.
  const vel = ({ soort = 'leerling', titel, onder, inhoud, naamregel = soort === 'leerling', taal = 'en', kop = 'h3' }) => maak('section', { class: `vel ${soort}`, 'data-soort': soort }, maak('header', { class: 'velkop' }, maak('div', {}, maak(kop, { lang: taal }, titel), ...(onder ? [p(onder, { class: 'zacht' })] : [])), maak('p', { class: 'velmerk', lang: 'en' }, maak('img', { src: 'icoon.svg', alt: '', width: '26', height: '26' }), 'English Hub')), ...(soort === 'docent' ? [p('Voor de docent. Geef dit blad niet aan leerlingen.', { class: 'docentlabel' })] : []), ...(naamregel ? [maak('p', { class: 'naamregel', lang: 'en' }, 'Name: ', maak('i', {}), ' Class: ', maak('i', { class: 'kort' }), ' Date: ', maak('i', { class: 'kort' }))] : []), ...[inhoud].flat(9));
  function print(soort) { document.body.dataset.print = soort; const klaar = () => { delete document.body.dataset.print; }; addEventListener('afterprint', klaar, { once: true }); window.print(); }

  function toonUitkomst(doos, uit, { opnieuw } = {}) {
    if (uit.fout) { doos.replaceChildren(p(uit.fout, { class: 'toolfout', role: 'alert' }), ...(uit.weg?.length ? [maakWeg(uit.weg)] : [])); return false; }
    const vellen = uit.vellen ?? [], heeft = (s) => vellen.some((v) => v.soort === s);
    const knoppen = [...(heeft('leerling') ? [knop(uit.printnaam ?? 'Print het leerlingblad', 'print', () => print('leerling'), 'knop')] : []), ...(heeft('docent') ? [knop(uit.docentnaam ?? 'Print de antwoorden', 'vink', () => print('docent'))] : []), ...(opnieuw ? [knop('Maak een andere', 'wissel', opnieuw)] : []), ...(uit.knoppen ?? [])];
    doos.replaceChildren(...(uit.tips ?? []).map((t) => p(t, { class: 'tooltip-regel' })), ...(uit.weg?.length ? [maakWeg(uit.weg)] : []), ...[uit.uitkomst ?? []].flat(), ...(knoppen.length ? [maak('div', { class: 'knoppen' }, ...knoppen)] : []), ...(vellen.length ? [maak('div', { class: 'vellen' }, ...vellen.map((v) => vel(v)))] : [])); return true;
  }
  const maakWeg = (weg) => maak('div', { class: 'toolweg' }, p('Deze woorden doen niet mee:'), maak('ul', {}, ...weg.map(([w, waarom]) => maak('li', {}, maak('b', { lang: 'en' }, w), `: ${waarom}`))));


  // ==================== EEN HULPMIDDEL MET EEN FORMULIER ====================

  function bouwFormulier(doos, tool) {
    const velden = new Map(tool.velden.map((v) => [v.id, v.soort === 'lijst' ? maakLijstveld(v) : maakVeld(v)])), uitkomst = maak('section', { class: 'uitkomstvak', 'aria-label': 'Resultaat', tabindex: '-1' });
    const waarden = () => Object.fromEntries([...velden].map(([id, v]) => [id, v.geef()])), begin = Object.fromEntries([...velden].map(([id, v]) => [id, v.geef()]));
    // Eerst kijken of de invoer klopt. Een getal buiten de grenzen melden we, we veranderen het niet stiekem.
    const keur = () => { for (const v of tool.velden) if (v.soort === 'getal' && !velden.get(v.id).doos.hidden) { const w = velden.get(v.id).geef(); if (w === null || !Number.isFinite(w) || w < v.min || w > v.max || (!v.stap && !Number.isInteger(w))) return [v.id, `Vul bij “${v.naam}” een heel getal in van ${v.min} tot en met ${v.max}.`]; } for (const v of tool.velden) if (v.soort === 'lijst' && velden.get(v.id).geef().length < velden.get(v.id).min) return [v.id, `Vul minstens ${velden.get(v.id).min} woorden in, of kies hierboven een lijst.`]; return null; };
    let laatste = null;
    const maakNu = (zaad = Reken.nieuwZaad(), { springen = true } = {}) => { for (const v of velden.values()) v.element?.removeAttribute('aria-invalid'); const mis = keur(); let uit; if (mis) { velden.get(mis[0]).element?.setAttribute('aria-invalid', 'true'); uit = { fout: mis[1] }; } else uit = tool.maak(waarden(), zaad); laatste = uit; const goed = toonUitkomst(uitkomst, uit, { opnieuw: tool.opnieuw ? () => maakNu() : null }); if (!goed && mis) velden.get(mis[0]).element?.focus(); else if (springen) { uitkomst.focus({ preventScroll: true }); uitkomst.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } return uit; };
    const vorm = maak('form', { class: 'kaart toolvorm', novalidate: '' }, maak('h2', { class: 'verborgen' }, 'Invoer'), ...[...velden.values()].map((v) => v.doos), maak('div', { class: 'knoppen' }, maak('button', { type: 'submit', class: 'knop' }, icoon('generator'), tool.knop ?? 'Maak het blad'), ...(tool.voorbeeld ? [knop('Vul een voorbeeld in', 'boek', () => { for (const [id, w] of Object.entries(tool.voorbeeld)) velden.get(id).zet(w); vorm.dispatchEvent(new Event('change')); maakNu(tool.voorbeeldzaad ?? 7); })] : []), knop('Wis invoer', 'wis', () => { for (const [id, v] of velden) v.zet(Array.isArray(begin[id]) ? '' : begin[id]); uitkomst.replaceChildren(); vorm.dispatchEvent(new Event('change')); [...velden.values()][0].element?.focus(); })));
    vorm.addEventListener('submit', (e) => { e.preventDefault(); maakNu(); }); if (tool.verander) { vorm.addEventListener('change', () => tool.verander(waarden(), velden)); tool.verander(waarden(), velden); }
    doos.replaceChildren(vorm, uitkomst); const lijstId = new URLSearchParams(location.search).get('lijst'), lijstveld = tool.velden.find((v) => v.soort === 'lijst'); if (lijstId && lijstveld) velden.get(lijstveld.id).kies(lijstId);
    return { velden, waarden, maakNu, laatste: () => laatste };
  }

  // Van punten naar een cijfer: we sturen alleen het maximum mee. Nooit een naam of een score.
  const naarCijfer = (punten, les) => maak('a', { class: 'knop lijn', href: `grade-studio.html?punten=${String(punten).replace('.', ',')}${les ? `&les=${encodeURIComponent(les.slice(0, 80))}` : ''}` }, icoon('toets'), 'Naar Grade Studio');

  // ==================== DE PAGINA tool.html ====================

  function start(doos) {
    const id = new URLSearchParams(location.search).get('tool'), info = TOOLLIJST.find((t) => t.id === id), tool = register.get(id);
    if (!info || !tool) { vindbaar(); doos.replaceChildren(maak('h1', {}, 'Dit hulpmiddel bestaat niet'), p('Misschien is de link niet compleet.'), maak('a', { class: 'knop', href: 'tools.html' }, 'Bekijk alle hulpmiddelen')); return; }
    document.title = `${info.titel} - English Hub`; vindbaar(`tool.html?tool=${id}`, `${info.titel}. ${info.zin}`);
    const vlak = maak('div', { class: 'toolvlak' });
    doos.replaceChildren(maak('a', { class: 'link terug geenprint', href: 'tools.html' }, icoon('pijl'), 'Alle hulpmiddelen'), maak('div', { class: 'paginakop geenprint' }, maak('h1', { lang: info.taal ?? 'en' }, info.titel), p(info.zin)), ...(tool.uitleg ? [maak('div', { class: 'geenprint tooluitleg' }, ...[tool.uitleg].flat().map((t) => p(t)))] : []), vlak);
    if (tool.bouw) tool.bouw(vlak); else bouwFormulier(vlak, tool);
  }
  return { voeg, register, start, vel, print, knop, p, maakVeld, maakLijstveld, bouwFormulier, toonUitkomst, haalLijst, naarCijfer, alsRegels };
})();
