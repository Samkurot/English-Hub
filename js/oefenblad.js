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
    onderwerp.addEventListener('change', pasNiveau); pasNiveau();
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
    for (const knop of $$('[data-bversie]')) { const verzoek = nummer(); knop.addEventListener('click', () => doe(knop, 'We maken de B-versie…', 'b-versie', { verzoek }, () => ververs('#kop-vragen', 'De B-versie is klaar.', `/grammaticagenerator/${nu().dataset.id}?versie=B`).then(() => history.replaceState(null, '', nu().dataset.adres)))); }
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
