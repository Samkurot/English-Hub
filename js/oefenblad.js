// English Hub: de Grammaticagenerator in de browser.
//
// Dit bestand stuurt alleen je keuzes en je aanpassingen naar de server. De zinnen, de regels en de antwoorden staan hier niet in:
// die maakt de server, nadat hij heeft gekeken of je abonnement loopt.

(function () {
  'use strict';
  const { stuur, metKnop, toonFout } = window.Winkel, $ = (wat, bij = document) => bij.querySelector(wat), $$ = (wat, bij = document) => [...bij.querySelectorAll(wat)];
  const nummer = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

  // ==================== KIEZEN ====================

  const vorm = $('#maakform');
  if (vorm) {
    const { onderwerp, niveau, aantal } = vorm.elements, vak = $('.melding.fout', vorm);
    // Niet elk onderwerp is er voor elk niveau. Kies je een ander onderwerp, dan springt het niveau naar het dichtstbijzijnde dat kan.
    const pasNiveau = () => {
      const mag = onderwerp.selectedOptions[0].dataset.niveaus.split(' '), alle = [...niveau.options];
      for (const o of alle) { const kan = mag.includes(o.value); o.disabled = !kan; o.textContent = kan ? o.value : `${o.value} (niet bij dit onderwerp)`; }
      if (!mag.includes(niveau.value)) { const hier = niveau.selectedIndex; niveau.value = alle.filter((o) => !o.disabled).sort((a, b) => Math.abs(a.index - hier) - Math.abs(b.index - hier))[0].value; }
    };
    // Bij some en any mag je alle thema's door elkaar kiezen. Bij de werkwoordstijden horen de zinnen altijd bij één thema.
    const { thema } = vorm.elements, alle = [...thema.options].find((o) => o.value === 'alle');
    const pasThema = () => { const mag = onderwerp.selectedOptions[0].dataset.alle === 'ja'; alle.disabled = alle.hidden = !mag; if (mag) thema.value = 'alle'; else if (thema.value === 'alle') thema.selectedIndex = 0; };
    onderwerp.addEventListener('change', () => { pasNiveau(); pasThema(); }); pasNiveau(); if (thema.value === 'alle' || !vorm.querySelector('[name="thema"] [selected]')) pasThema(); else alle.disabled = alle.hidden = onderwerp.selectedOptions[0].dataset.alle !== 'ja';
    let verzoek = nummer();   // twee keer klikken is één oefenblad
    vorm.addEventListener('submit', (e) => {
      e.preventDefault(); toonFout(vak, ''); aantal.setAttribute('aria-invalid', 'false');
      const n = Number(aantal.value);
      if (!Number.isInteger(n) || n < Number(aantal.min) || n > Number(aantal.max)) return toonFout(vak, `Kies een aantal vragen van ${aantal.min} tot en met ${aantal.max}.`, aantal);
      return metKnop($('button[type="submit"]', vorm), 'We maken je oefenblad…', async () => {
        try { const uit = await stuur('oefenblad', { ...Object.fromEntries(new FormData(vorm)), aantal: n, leerjaar: Number(vorm.elements.leerjaar.value), verzoek }); location.assign(`/grammaticagenerator/${uit.id}`); await new Promise((r) => setTimeout(r, 6000)); } catch (fout) { if (fout.status) verzoek = nummer(); toonFout(vak, fout.message); }
      });
    });
    addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });   // terug met de knop Vorige: dan staat je nieuwe blad ook in de lijst
  }

  // ==================== EEN OEFENBLAD ====================

  if (!$('#oefenblad')) return;
  const nu = () => $('#oefenblad'), pad = (wat) => `oefenblad/${nu().dataset.id}/${wat}`, revisie = () => Number(nu().dataset.revisie);
  const zeg = (tekst) => { $('#bladstatus').textContent = tekst; };
  const mislukt = (fout) => { const vak = $('#bladfout'); toonFout(vak, fout.message); vak.focus(); vak.scrollIntoView({ block: 'center' }); };
  // Haal het blad opnieuw op en zet het op dezelfde plek terug
  async function ververs(naar, tekst, adres = nu().dataset.adres) {
    const r = await fetch(adres), nieuw = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('#oefenblad');
    if (!r.ok || !nieuw) return location.assign(adres);
    nu().replaceWith(document.adoptNode(nieuw)); klaarzetten(); zeg(tekst);
    const doel = naar && $(naar); if (doel) { doel.tabIndex = -1; doel.focus({ preventScroll: true }); if (doel.getBoundingClientRect().top < 0 || doel.getBoundingClientRect().bottom > innerHeight) doel.scrollIntoView({ block: 'center' }); }
  }
  // Eén opdracht: knop uit, versturen, en daarna het blad verversen. Een fout komt in het vak bij het formulier of bovenaan.
  const doe = (knop, bezig, wat, inhoud, daarna, vak) => metKnop(knop, bezig, async () => { toonFout($('#bladfout'), ''); try { await daarna(await stuur(pad(wat), { revisie: revisie(), ...inhoud })); } catch (fout) { if (vak) toonFout(vak, fout.message); else mislukt(fout); } });

  function klaarzetten() {
    const { versie } = nu().dataset;
    // Een versie erbij, of andere vragen in de versie die je nu ziet. Vragen die vaststaan, houdt de server vast.
    for (const knop of $$('[data-versie-erbij], [data-versie-nieuw]')) {
      const erbij = knop.dataset.versieErbij, letter = erbij ?? knop.dataset.versieNieuw, verzoek = nummer(), adres = '/grammaticagenerator/' + nu().dataset.id + (letter === 'A' ? '' : '?versie=' + letter);
      knop.addEventListener('click', () => doe(knop, 'We maken versie ' + letter + '…', 'versie', { verzoek, versie: letter }, () => ververs('#kop-vragen', erbij ? 'Versie ' + letter + ' is klaar.' : 'Versie ' + letter + ' heeft andere vragen.', adres).then(() => history.replaceState(null, '', nu().dataset.adres))));
    }
    for (const knop of $$('[data-vast]')) knop.addEventListener('click', () => { const nr = Number(knop.dataset.vast), vast = knop.getAttribute('aria-pressed') !== 'true'; doe(knop, 'Even geduld…', 'vast', { nr, versie, vast }, () => ververs('#vraag-' + nr, vast ? 'Vraag ' + nr + ' staat vast.' : 'Vraag ' + nr + ' staat los.')); });
    // Alleen de titel, de tijd en de link gaan naar Mijn les. Dat lesplan staat in deze browser. De link werkt alleen voor jou.
    for (const knop of $$('[data-mijnles]')) knop.addEventListener('click', () => {
      MijnLes.voegToe({ eigen: 'Oefenblad: ' + nu().dataset.titel, min: Number(nu().dataset.minuten), wissel: 1, groep: '', noot: 'Open het blad: ' + location.origin + '/grammaticagenerator/' + nu().dataset.id });
      const link = document.createElement('a'); link.href = '/mijn-les.html'; link.className = 'knop'; link.textContent = 'Toegevoegd. Open Mijn les'; knop.replaceWith(link); link.focus(); zeg('Het blad staat in Mijn les.');
    });
    for (const knop of $$('[data-vervang]')) knop.addEventListener('click', () => { const nr = Number(knop.dataset.vervang); doe(knop, 'Even geduld…', 'vervang', { nr, versie }, () => ververs(`#vraag-${nr}`, `Vraag ${nr} heeft een andere zin.`)); });
    for (const knop of $$('[data-bevestig]')) knop.addEventListener('click', () => doe(knop, 'Even geduld…', 'bevestig', { maximum: Number(knop.dataset.bevestig) }, (uit) => ververs('#kop-cijfer', `Bevestigd: maximaal ${uit.maximum} punten.`)));
    for (const knop of $$('[data-weg]')) knop.addEventListener('click', () => doe(knop, 'Even geduld…', 'weg', {}, () => location.replace('/grammaticagenerator')));
    for (const f of $$('form[data-vraag]')) {
      const nr = Number(f.dataset.vraag), vak = $('.melding.fout', f), klap = f.closest('details');
      $('[data-dicht]', f).addEventListener('click', () => { f.reset(); toonFout(vak, ''); klap.open = false; $('summary', klap).focus(); });
      f.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('[data-dicht]', f).click(); });
      f.addEventListener('submit', (e) => {
        e.preventDefault(); toonFout(vak, '');
        const el = f.elements, w = (naam) => el[naam]?.value ?? '', keuzes = $$('[name="keuzes"]', f).map((x) => x.value);
        doe($('button[type="submit"]', f), 'Even geduld…', 'vraag', { nr, versie, opg: w('opg'), hint: w('hint'), uitleg: w('uitleg'), punten: Number(w('punten')), ...(keuzes.length ? { keuzes, goed: Number(w('goed') || -1) } : { ant: w('ant'), ook: w('ook').split('\n') }) }, () => ververs(`#vraag-${nr}`, `Vraag ${nr} is bewaard.`), vak);
      });
    }
  }
  klaarzetten();
}());
