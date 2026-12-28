// English Hub: de docentenbibliotheek in de browser.
//
// De pagina's komen kant-en-klaar van de server. Dit bestand maakt ze prettiger:
//   1. filteren zonder dat de pagina verspringt, en later terugkomen op dezelfde plek
//   2. lestitels bewaren op dit apparaat
//   3. afrekenen, een toegangslink vragen en die link openen
//
// Of iemand toegang heeft, beslist altijd de server. Hier staat dus nooit een sleutel of een betaling.

(function () {
  'use strict';
  const $ = (wat, bij = document) => bij.querySelector(wat), $$ = (wat, bij = document) => [...bij.querySelectorAll(wat)];
  document.documentElement.classList.add('js');

  // ---------- Praten met de server ----------
  async function stuur(pad, inhoud) {
    let r;
    try { r = await fetch(`/api/winkel/${pad}`, inhoud === undefined ? { headers: { 'x-english-hub': '1' } } : { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-english-hub': '1' }, body: JSON.stringify(inhoud) }); } catch { throw new Error('Er is geen verbinding. Kijk of je internet het doet en probeer het nog een keer.'); }
    const uit = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(uit.nl || 'Er ging iets mis. Probeer het nog een keer.'), { code: uit.code, status: r.status, naar: uit.naar });
    return uit;
  }
  const lees = (bak, naam) => { try { return JSON.parse(window[bak].getItem(naam)); } catch { return null; } };
  const zet = (bak, naam, waarde) => { try { window[bak].setItem(naam, JSON.stringify(waarde)); } catch { /* de browser bewaart niets: dan werkt de rest nog */ } };
  function toonFout(vak, tekst, veld) { vak.textContent = tekst; vak.hidden = !tekst; if (veld) { veld.setAttribute('aria-invalid', tekst ? 'true' : 'false'); if (tekst) veld.focus(); } }
  // Tijdens het versturen kan een knop niet nog een keer
  async function metKnop(knop, bezig, werk) { const oud = knop.innerHTML; knop.disabled = true; knop.textContent = bezig; try { return await werk(); } finally { knop.disabled = false; knop.innerHTML = oud; } }


  // ==================== HET MENU ====================

  // Breed scherm: het menu staat altijd links. Smal scherm: het schuift open met de knop Menu.
  const menuknop = $('.menuknop'), menu = $('#hoofdmenu'), smalMenu = matchMedia('(max-width: 71.99rem)');
  if (menuknop) {
    const isOpen = () => menu.classList.contains('open');
    const zetMenu = (open) => { menu.classList.toggle('open', open); menuknop.setAttribute('aria-expanded', String(open)); $('.wvlak').inert = open; document.body.style.overflow = open ? 'hidden' : ''; if (open) $('.menudicht').focus(); };
    const sluit = () => { if (isOpen()) { zetMenu(false); menuknop.focus(); } };
    menuknop.addEventListener('click', () => zetMenu(!isOpen()));
    $('.menudicht').addEventListener('click', sluit);
    addEventListener('keydown', (e) => { if (e.key === 'Escape') sluit(); });
    document.addEventListener('click', (e) => { if (isOpen() && !menu.contains(e.target) && !menuknop.contains(e.target)) sluit(); });
    // Draai je de telefoon, of kom je terug met de terugknop? Dan staat het menu niet half open.
    smalMenu.addEventListener('change', () => { if (isOpen()) zetMenu(false); });
    addEventListener('pagehide', () => { if (isOpen()) zetMenu(false); });
  }


  // ==================== FILTEREN ====================

  // Breed scherm: ERK-niveau en Meer filters klappen open onder hun knop, en er staat er hooguit één open.
  // Smal scherm: één knop "Filters" opent alles samen in één scherm.
  const smal = matchMedia('(max-width: 59.99rem)');
  const pasOp = () => {
    const paneel = $('#filters'), knop = $('.openfilters'), sluitknop = $('.sluitfilters'), panelen = $$('details', paneel);
    if (!paneel) return;
    const rest = () => [$('.wtop'), $('.wvoet'), $('.proefstrook'), $('#zoekform'), $('.wlijstkop'), $('.wtabs'), $('.wuitslag'), $('.wexamen'), knop].filter(Boolean);
    const zetOpen = (open) => { paneel.classList.toggle('open', open); knop.setAttribute('aria-expanded', String(open)); document.body.style.overflow = open ? 'hidden' : ''; for (const x of rest()) x.inert = open; if (open) { for (const d of panelen) d.open = true; paneel.setAttribute('role', 'dialog'); paneel.setAttribute('aria-modal', 'true'); paneel.setAttribute('aria-label', 'Filters'); sluitknop.focus(); } else for (const x of ['role', 'aria-modal', 'aria-label']) paneel.removeAttribute(x); };
    knop.addEventListener('click', () => zetOpen(true));
    const dicht = () => { if (!paneel.classList.contains('open')) return; zetOpen(false); for (const d of panelen) d.open = false; $('.openfilters').focus(); };
    sluitknop.addEventListener('click', dicht);
    paneel.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (paneel.classList.contains('open')) return dicht(); const d = panelen.find((x) => x.open); if (d) { d.open = false; $('summary', d).focus(); } });
    for (const d of panelen) d.addEventListener('toggle', () => { if (d.open && !smal.matches) for (const ander of panelen) if (ander !== d) ander.open = false; });
    $('.wfiltervoet .knop').addEventListener('click', (e) => { if (paneel.classList.contains('open')) { e.preventDefault(); dicht(); } });
  };
  // Klik je ergens anders? Dan klapt het paneel weer dicht.
  document.addEventListener('click', (e) => { if (!smal.matches) for (const d of $$('#filters details[open]')) if (!d.contains(e.target)) d.open = false; });
  smal.addEventListener('change', () => { const p = $('#filters'); if (!p) return; if (p.classList.contains('open')) $('.sluitfilters').click(); for (const d of $$('details', p)) d.open = false; });
  const formulier = $('#zoekform');
  let laatste = 0, vorigeTekst = $('#zoek')?.value.trim() ?? '';
  // Haalt de nieuwe lijst op en zet alleen dat stuk opnieuw neer. Duurt het lang of lukt het niet? Dan gaat de browser er gewoon heen.
  async function ververs(adres, { terug = false, focus = null } = {}) {
    const beurt = ++laatste, uitslag = $('.wuitslag'), status = $('.wgevonden'), wasOpen = $('#filters').classList.contains('open'), schuif = $('.wfilterlijst').scrollTop, open = $$('#filters details').filter((d) => d.open).map((d) => d.dataset.facet);
    uitslag.setAttribute('aria-busy', 'true');
    const traag = setTimeout(() => { if (beurt === laatste) status.textContent = 'Even zoeken…'; }, 400);
    try {
      const r = await fetch(adres, { signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error();
      const nieuw = new DOMParser().parseFromString(await r.text(), 'text/html');
      if (beurt !== laatste) return;
      if (!terug) history.pushState({}, '', adres);
      $('#resultaat').replaceWith(document.adoptNode($('#resultaat', nieuw)));
      document.title = nieuw.title;
      for (const wat of ['.wmenulijst', '.wlijstkop h1']) $(wat).replaceChildren(...$(wat, nieuw).childNodes);
      if (terug) $('#zoek').value = $('#zoek', nieuw).value;
      vorigeTekst = $('#zoek').value.trim();
      for (const d of $$('#filters details')) d.open = open.includes(d.dataset.facet);
      klaarzetten();
      if (wasOpen) { $('.openfilters').click(); $('.wfilterlijst').scrollTop = schuif; }
      if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
    } catch { if (beurt === laatste) location.assign(adres); } finally { clearTimeout(traag); }
  }
  // Het adres bij wat er nu is ingevuld. De gewone volgorde laten we weg: met een zoekwoord is dat "beste", zonder zoekwoord "nieuw", en bij Speaking het nummer.
  const alsAdres = () => { const q = new URLSearchParams(); for (const [k, w] of new FormData(formulier)) if (String(w).trim()) q.append(k, String(w).trim()); const tekst = q.get('zoek') ?? '', vak = q.getAll('vaardigheid'), gewoon = tekst ? 'beste' : vak.length === 1 && vak[0] === 'Speaking' ? 'nummer' : 'nieuw'; if (q.get('sorteer') === gewoon || (tekst !== vorigeTekst && (!tekst || !vorigeTekst))) q.delete('sorteer'); return `${new URL(formulier.action).pathname}${q.size ? `?${q}` : ''}`; };
  function klaarzetten() {
    pasOp(); bewaarknoppen(document); onthoudPlek();
    for (const x of $$('#filters input')) x.addEventListener('change', () => ververs(alsAdres(), { focus: x.id }));
  }
  if (formulier) {
    formulier.addEventListener('submit', (e) => { e.preventDefault(); ververs(alsAdres(), { focus: 'zoek' }); });
    addEventListener('popstate', () => ververs(location.pathname + location.search, { terug: true }));
  }

  // ---------- Terug naar dezelfde plek in de lijst ----------
  // Alleen in dit tabblad: het adres van de lijst en hoe ver je naar beneden was. Verder niets.
  const LIJST = /^\/(voorvertoning\/lesmateriaal|lesmateriaal|lespakketten|powerpoints|werkbladen|c1-c2(\/[a-z0-9-]+)?|gratis)(\?|$)/;
  function onthoudPlek() { for (const a of $$('.wuitslag a[href^="/lesmateriaal/"], .wuitslag a[href^="/voorvertoning/"], .wexamen a[href^="/lesmateriaal/"]')) a.addEventListener('click', () => zet('sessionStorage', 'eh-lijst', { adres: location.pathname + location.search, plek: Math.round(scrollY) })); }
  const terug = $('a[data-terug]');
  if (terug) { const l = lees('sessionStorage', 'eh-lijst'); if (l && LIJST.test(l.adres)) { terug.href = l.adres; if (l.adres.includes('?')) $('span:last-child', terug).textContent = 'Terug naar je zoekresultaten'; terug.addEventListener('click', () => zet('sessionStorage', 'eh-terug', l)); } }
  if ($('.wlijst') || document.body.classList.contains('wlijst')) { const l = lees('sessionStorage', 'eh-terug'); if (l && l.adres === location.pathname + location.search) requestAnimationFrame(() => scrollTo(0, l.plek)); try { sessionStorage.removeItem('eh-terug'); } catch { /* mag */ } }


  // ==================== BEWAREN OP DIT APPARAAT ====================

  const BAK = 'eh-bewaard', bewaard = () => { const x = lees('localStorage', BAK); return Array.isArray(x) ? x.filter((s) => /^[a-z0-9-]{1,80}$/.test(s)) : []; };
  function bewaarknoppen(bij) {
    for (const knop of $$('[data-bewaar]', bij)) {
      if (!knop.hidden) continue;
      const slug = knop.dataset.bewaar, teken = () => { const aan = bewaard().includes(slug); knop.setAttribute('aria-pressed', String(aan)); knop.title = aan ? 'Bewaard. Klik om weg te halen.' : 'Bewaar op dit apparaat'; };
      knop.hidden = false; teken();
      knop.addEventListener('click', () => { const nu = bewaard(); zet('localStorage', BAK, nu.includes(slug) ? nu.filter((s) => s !== slug) : [slug, ...nu].slice(0, 60)); for (const k of $$(`[data-bewaar="${slug}"]`)) { const aan = bewaard().includes(slug); k.setAttribute('aria-pressed', String(aan)); } teken(); toonBewaardlink(); });
    }
  }
  // Alleen op de lijst zelf, en alleen als er iets is bewaard. Het menu blijft altijd hetzelfde.
  function toonBewaardlink() { const n = bewaard().length, a = $('#bewaardlink'); if (a) { a.hidden = !n; a.textContent = `Bewaard (${n})`; } }
  if ($('#bewaard') && !location.search && bewaard().length) { const q = bewaard().map((s) => `les=${s}`).join('&'); fetch(`/bewaard?${q}`).then((r) => r.text()).then((t) => { const nieuw = $('#bewaard', new DOMParser().parseFromString(t, 'text/html')); if (nieuw) { $('#bewaard').replaceWith(document.adoptNode(nieuw)); bewaarknoppen(document); } }).catch(() => {}); }

  if (formulier) klaarzetten(); else bewaarknoppen(document);
  toonBewaardlink();


  // ==================== DE LESPAGINA ====================

  // Een voorbeeld groot bekijken. Zonder JavaScript opent het plaatje gewoon.
  for (const a of $$('[data-groot]')) a.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const d = document.createElement('dialog'), kop = document.createElement('div'), p = document.createElement('p'), sluit = document.createElement('button'), img = $('img', a).cloneNode();
    d.className = 'wgroot-beeld'; p.textContent = a.dataset.groot; sluit.type = 'button'; sluit.innerHTML = '<span class="i i-sluit" aria-hidden="true"></span><span class="verborgen">Sluit het voorbeeld</span>'; img.loading = 'eager';
    kop.append(p, sluit); d.append(kop, img); document.body.append(d);
    sluit.addEventListener('click', () => d.close()); d.addEventListener('click', (x) => { if (x.target === d) d.close(); }); d.addEventListener('close', () => { d.remove(); a.focus(); });
    d.showModal();
  });
  for (const knop of $$('[data-vergeet]')) knop.addEventListener('click', () => metKnop(knop, 'Even geduld…', async () => { try { await stuur('vergeet', {}); location.assign('/mijn-toegang?beeindigd=1'); } catch (fout) { alert(fout.message); } }));


  // ==================== AFREKENEN ====================

  const bestel = $('#bestelform');
  if (bestel) {
    const willekeurig = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    let verzoek = willekeurig();   // twee keer klikken op dezelfde knop is één bestelling
    const vak = $('#bestelfout'), mail = $('#email');
    bestel.addEventListener('submit', (e) => {
      e.preventDefault(); toonFout(vak, '', mail);
      if (!/^\S+@\S+\.\S{2,}$/.test(mail.value.trim())) return toonFout(vak, 'Vul een geldig e-mailadres in. Een voorbeeld: naam@school.nl.', mail);
      for (const naam of ['voorwaarden', 'direct']) if (!bestel.elements[naam].checked) return toonFout(vak, 'Lees de twee zinnen met een vinkje. Zet het vinkje als je akkoord bent.', bestel.elements[naam]);
      return metKnop($('button[type="submit"]', bestel), 'Even geduld…', async () => {
        try {
          const uit = await stuur('bestel', { soort: bestel.dataset.soort, les: bestel.dataset.les || null, email: mail.value.trim(), akkoord: { voorwaarden: true, direct: true }, verwacht: Number(bestel.dataset.bedrag), verzoek });
          if (uit.dubbel) { const p = document.createElement('p'); p.className = 'melding goed'; p.setAttribute('role', 'status'); p.tabIndex = -1; p.textContent = uit.tekst; bestel.replaceWith(p); p.focus(); return; }
          location.assign(uit.naar);
          await new Promise((r) => setTimeout(r, 8000));   // de knop blijft uit tot de betaalpagina er is
        } catch (fout) { if (fout.naar) return location.assign(fout.naar); if (fout.status) verzoek = willekeurig(); toonFout(vak, fout.message); }
      });
    });
    // Kwam je terug met de knop Vorige? Dan is het formulier weer te gebruiken.
    addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  }

  const wacht = $('#bestelling');
  if (wacht) {
    const UIT = { geannuleerd: ['Je hebt de betaling geannuleerd', 'Er is niets afgeschreven.'], mislukt: ['De betaling is niet gelukt', 'Er is niets afgeschreven. Je kunt het nog een keer proberen.'], verlopen: ['De betaling is verlopen', 'Het duurde te lang. Er is niets afgeschreven. Je kunt het nog een keer proberen.'] };
    let keer = 0;
    const kijk = async () => {
      try {
        const b = await stuur(`bestelling/${wacht.dataset.id}`);
        if (b.naar) { location.replace(b.naar); return; }
        if (UIT[b.status]) { const [kop, tekst] = UIT[b.status], opnieuw = b.soort === 'maand' ? `/afrekenen?soort=maand${b.terug ? `&les=${b.terug.split('/').pop()}` : ''}` : `/afrekenen?soort=los&les=${b.terug.split('/').pop()}`; wacht.innerHTML = '<h1></h1><p></p><div class="knoppen"><a class="knop">Probeer het opnieuw</a><a class="knop lijn">Terug naar de les</a></div>'; $('h1', wacht).textContent = kop; $('p', wacht).textContent = tekst; const [een, twee] = $$('a', wacht); een.href = opnieuw; twee.href = b.terug || '/lesmateriaal'; if (!b.terug) twee.textContent = 'Naar het lesmateriaal'; return; }
        if (b.status === 'open' && b.opnieuw && keer > 1 && !$('#verder')) { const p = document.createElement('p'); p.id = 'verder'; p.innerHTML = 'Was je nog niet klaar bij de bank? <a>Ga verder met betalen</a>'; $('a', p).href = b.opnieuw; wacht.append(p); }
        if (b.status === 'bezig') $('#verder')?.remove();
      } catch { /* even geen verbinding: straks nog een keer */ }
      if (keer++ > 6 && !$('#lang')) { const p = document.createElement('p'); p.id = 'lang'; p.textContent = 'Dit duurt langer dan normaal. Je mag deze pagina sluiten. Zodra de betaling binnen is, krijg je een mail.'; wacht.append(p); }
      setTimeout(kijk, keer < 10 ? 2500 : 15000);
    };
    kijk();
  }


  // ==================== TERUGKOMEN ====================

  function formulierKlaar(vorm, klaar, velden, pad, controleer) {
    if (!vorm) return;
    const vak = $('.melding.fout', vorm);
    vorm.addEventListener('submit', (e) => {
      e.preventDefault(); toonFout(vak, '');
      for (const naam of velden) { const v = vorm.elements[naam], fout = !v.value.trim() ? 'Vul dit nog in.' : naam === 'email' && !/^\S+@\S+\.\S{2,}$/.test(v.value.trim()) ? 'Vul een geldig e-mailadres in. Een voorbeeld: naam@school.nl.' : ''; v.setAttribute('aria-invalid', String(Boolean(fout))); if (fout) return toonFout(vak, fout, v); }
      return metKnop($('button[type="submit"]', vorm), 'Even geduld…', async () => { try { const uit = await stuur(pad, { ...Object.fromEntries(velden.map((n) => [n, vorm.elements[n].value.trim()])), ...controleer() }); klaar.textContent = uit.tekst; klaar.hidden = false; vorm.hidden = true; klaar.focus(); } catch (fout) { toonFout(vak, fout.message); } });
    });
  }
  formulierKlaar($('#linkform'), $('#linkklaar'), ['email'], 'link', () => ({ terug: $('#linkform').dataset.terug }));
  formulierKlaar($('#herroepform'), $('#herroepklaar'), ['naam', 'nummer', 'email'], 'herroep', () => ({}));

  const openvak = $('#openvak');
  if (openvak) {
    // De code staat achter het # in het adres. We halen hem meteen weg, zodat hij niet in de geschiedenis blijft staan.
    const code = location.hash.slice(1), knop = $('#openknop'), vak = $('.melding', openvak);
    history.replaceState(null, '', '/open');
    const nieuw = (tekst) => { toonFout(vak, tekst); knop.hidden = true; $('.wvink', openvak).hidden = true; if (!$('#nieuwelink')) { const a = document.createElement('a'); a.id = 'nieuwelink'; a.className = 'knop'; a.href = '/al-betaald'; a.textContent = 'Nieuwe link aanvragen'; openvak.append(a); a.focus(); } };
    if (!/^[\w-]{43}$/.test(code)) nieuw('Deze link is niet compleet. Open hem opnieuw vanuit je mail, of vraag een nieuwe link aan.');
    knop.addEventListener('click', () => metKnop(knop, 'Even geduld…', async () => { try { const uit = await stuur('open', { code, onthoud: $('#onthoud').checked }); location.replace(uit.naar); } catch (fout) { if (fout.status === 410) nieuw(fout.message); else toonFout(vak, fout.message); } }));
  }
  for (const knop of $$('[data-opzeggen]')) knop.addEventListener('click', () => metKnop(knop, 'Even geduld…', async () => { try { await stuur('opzeggen', { id: knop.dataset.opzeggen }); location.reload(); await new Promise((r) => setTimeout(r, 5000)); } catch (fout) { toonFout($('.melding.fout', knop.parentElement), fout.message); } }));

  // Voor js/oefenblad.js, dat na dit bestand laadt
  window.Winkel = { stuur, metKnop, toonFout };

  // ---------- De testbank (alleen in de testomgeving) ----------
  const bank = $('.wbankknoppen');
  if (bank) for (const knop of $$('[data-keuze]', bank)) knop.addEventListener('click', () => metKnop(knop, 'Even geduld…', async () => {
    const status = $('.wtestbank [role="status"]');
    try { await stuur(`proefbank/${bank.dataset.ref}`, { keuze: knop.dataset.keuze }); if ($('#blijf').checked || bank.dataset.terug.endsWith('/')) { status.textContent = 'De testbank heeft dit doorgegeven aan English Hub. De bestelling is verwerkt zonder dat de docent terugkwam.'; status.hidden = false; } else location.assign(bank.dataset.terug); } catch (fout) { status.textContent = fout.message; status.hidden = false; }
  }));
}());
