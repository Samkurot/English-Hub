'use strict';

// English Hub: een gratis les uit de bibliotheek, voor iedereen (gratis-les.html?les=...).
//
// Je antwoorden staan alleen op deze pagina. Klik je op nakijken, dan gaan ze naar de server en komt er terug
// of ze goed zijn, met uitleg. De server bewaart ze niet. De antwoordsleutel blijft op de server.

(() => {
  const { maak, icoon, t, knop, vraag, tel } = School;
  const W = Weergave;
  const nummer = new URLSearchParams(location.search).get('les') ?? '';
  const adres = `/api/gratis/les/${encodeURIComponent(nummer)}`;
  let antwoorden = {};


  // ==================== NIET VRIJ ====================

  function dicht(inhoud, fout) {
    const account = fout.code === 'account-nodig';
    const [kop, zin] = fout.status === 404 ? [t('This lesson is not here', 'Deze les is er niet'), t('Maybe the link is not complete, or the lesson is no longer online.', 'Misschien klopt de link niet, of staat de les niet meer online.')]
      : [account ? t('You need a free account', 'Je hebt een gratis account nodig') : t('This lesson is not open', 'Deze les is niet open'), t(fout.message, fout.nl)];
    inhoud.replaceChildren(maak('div', { class: 'kaart foutvak' }, maak('h1', {}, kop), maak('p', {}, zin),
      maak('div', { class: 'knoppen' }, account && maak('a', { class: 'knop', href: 'gratis-account.html', lang: 'nl' }, 'Maak een gratis account'), maak('a', { class: account ? 'knop lijn' : 'knop', href: 'gratis.html', lang: 'nl' }, 'Bekijk wat gratis is'))));
  }


  // ==================== DE VRAGEN ====================

  function maakVragen(les) {
    const m = les.inhoud, uitslagen = new Map(), balk = maak('div', { class: 'uitslagbalk', role: 'status', tabindex: '-1' }), vak = maak('div', { class: 'vrijeles' });
    const eerste = (deel, d) => m.delen.findIndex((x) => x.tekst === deel.tekst) === d;

    const maakDeel = (deel, d) => {
      const vragen = m.vragen.filter((v) => v.deel === d), opGat = Boolean(deel.gaten || m.gatentekst);
      const tekstvak = maak('div');
      const zetTekst = () => tekstvak.replaceChildren(...[W.maakBijTekst(m, d, { antwoorden })].filter(Boolean));
      if (opGat || deel.tekst === undefined ? d === 0 || opGat : eerste(deel, d)) zetTekst();
      return [tekstvak, maak('section', { class: 'kaart uitslagdeel' }, deel.kop && maak('h2', {}, deel.kop), deel.opdracht && maak('p', { class: 'zacht', lang: m.taal }, W.opmaak(deel.opdracht)),
        maak('ol', { class: 'uitslaglijst' }, vragen.map((v) => {
          const uitslag = maak('div');
          uitslagen.set(String(v.id), uitslag);
          return maak('li', { class: 'vraag' }, maak('span', { class: 'nr' }, v.id), maak('div', {}, W.maakVraag(v, { waarde: antwoorden[v.id], taal: m.taal, bijKeuze(waarde) {
            if (waarde === null || waarde === '') delete antwoorden[v.id]; else antwoorden[v.id] = waarde;
            uitslag.replaceChildren();   // een nieuw antwoord: de oude uitslag klopt dan niet meer
            if (opGat) zetTekst();
          } }), uitslag));
        })))];
    };

    async function kijkNa() {
      if (!Object.keys(antwoorden).length) { balk.replaceChildren(maak('p', {}, maak('b', {}, t('Answer a question first.', 'Beantwoord eerst een vraag.')))); return; }
      const uit = await vraag('POST', `${adres}/nakijken`, { antwoorden, versie: les.versie });
      for (const [id, plek] of uitslagen) {
        const u = uit.vragen[id];
        plek.replaceChildren(...(u ? [maak('div', { class: `antwoordvak ${u.goed ? 'is-goed' : 'is-fout'}` }, maak('p', { class: 'oordeel' }, maak('b', {}, u.goed ? 'Correct' : 'Not correct')), (u.uitleg ?? []).map((regel) => maak('p', { lang: m.uitlegtaal ?? 'en' }, W.opmaak(regel))))] : []));
      }
      const over = uit.totaal - uit.ingevuld;
      balk.replaceChildren(maak('p', {}, maak('b', {}, `${uit.goed} of ${uit.ingevuld} correct`)),
        maak('p', {}, over ? t(`You still have ${tel(over, 'question')} to answer.`, over === 1 ? 'Je hebt nog 1 vraag open.' : `Je hebt nog ${over} vragen open.`) : uit.goed === uit.totaal ? t('Well done! Everything is correct.', 'Goed gedaan! Alles is goed.') : t('Look at the questions that are not correct. Change your answer and check again.', 'Kijk naar de vragen die niet goed zijn. Verander je antwoord en kijk opnieuw na.')));
      balk.focus({ preventScroll: true });
      balk.scrollIntoView({ block: 'center' });
    }

    function teken() {
      uitslagen.clear();
      balk.replaceChildren();
      vak.replaceChildren(...m.delen.flatMap(maakDeel), maak('section', { class: 'kaart uitslagkaart' }, balk, maak('div', { class: 'knoppen' },
        knop('Check my answers', 'knop', kijkNa),
        knop('Start again', 'knop lijn', () => { antwoorden = {}; teken(); vak.scrollIntoView(); vak.querySelector('input, button')?.focus({ preventScroll: true }); }))));
    }
    teken();
    return vak;
  }


  // ==================== EEN SCHRIJFOPDRACHT ====================

  function maakSchrijven(les) {
    const teller = maak('p', { class: 'zacht', role: 'status' }, '0 words');
    const invoer = maak('textarea', { rows: 12, lang: 'en', autocomplete: 'off', maxlength: 20000 });
    invoer.addEventListener('input', () => { teller.textContent = tel(invoer.value.trim() ? invoer.value.trim().split(/\s+/).length : 0, 'word'); });
    return [maak('section', { class: 'kaart opdrachtvak' }, W.maakOpdracht(les.inhoud)), maak('section', { class: 'kaart' }, maak('label', { class: 'veld' }, maak('span', {}, t('Your text', 'Jouw tekst')), invoer), teller,
      maak('p', {}, t('Your text is not saved. Copy it or print this page if you want to keep it.', 'Je tekst wordt niet bewaard. Kopieer hem of druk deze pagina af als je hem wilt houden.')), maak('div', { class: 'knoppen' }, knop([icoon('print'), 'Print'], 'knop lijn', () => window.print())))];
  }


  // ==================== DE PAGINA ====================

  function toon(inhoud, les) {
    document.title = `${les.titel} - English Hub`;
    inhoud.replaceChildren(maak('div', { class: 'scherm' },
      maak('div', { class: 'schermkop' }, maak('p', {}, maak('span', { class: 'niveau' }, les.niveau), les.duur ? ` ${tel(les.duur, 'minute')}` : ''), maak('h1', {}, les.titel), les.leerdoel && maak('p', {}, maak('b', {}, 'Goal: '), les.leerdoel),
        maak('p', { class: 'zacht' }, t('You do not need an account. Your answers are not saved.', 'Je hebt geen account nodig. Je antwoorden worden niet bewaard.'))),
      les.soort === 'vragen' ? maakVragen(les) : les.soort === 'schrijven' ? maakSchrijven(les) : null,
      les.bestanden.length > 0 && maak('section', { class: 'kaart' }, maak('h2', {}, t('Files', 'Bestanden')), School.bestandenlijst(les.bestanden)),
      maak('p', {}, maak('a', { class: 'link', href: 'gratis.html', lang: 'nl' }, 'Terug naar Gratis tools & lessen'))));
  }

  School.start(null, async ({ inhoud }) => {
    try { toon(inhoud, await vraag('GET', adres)); } catch (fout) { if (![403, 404].includes(fout.status)) throw fout; return dicht(inhoud, fout); }
    // Stond de les nog open terwijl de eigenaar hem weer dichtzette? Dan gaat hij hier ook dicht zodra je terugkomt.
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden) return;
      try { await vraag('GET', adres); } catch (fout) { if ([403, 404].includes(fout.status)) dicht(inhoud, fout); }
    });
  });
})();
