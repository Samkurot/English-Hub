'use strict';

// English Hub: het gratis persoonlijke account (gratis-account.html).
//
// We vragen geen naam en geen e-mailadres. Daarom kunnen we niet mailen als iemand het wachtwoord vergeet.
// In plaats daarvan krijg je één keer een herstelcode te zien. Die bewaar je zelf.
// Dit account geeft nooit rechten van een docent of beheerder, en het hoort niet bij een school.

(() => {
  const { maak, icoon, knop, vraag, veld, vink, formulier, start, logUit, thuis } = School;
  const WACHTWOORD = { type: 'password', maxlength: 128, required: true };
  const kaart = (kop, ...inhoud) => maak('section', { class: 'kaart' }, maak('h1', {}, kop), ...inhoud);
  const mis = (zin) => new School.ServerFout(400, { en: zin, nl: zin });
  const zet = (inhoud, ...delen) => { inhoud.replaceChildren(maak('div', { class: 'poortvak' }, ...delen)); window.scrollTo(0, 0); };
  const naarLijst = (stijl = 'knop') => maak('a', { class: stijl, href: 'gratis.html' }, 'Naar Gratis tools & lessen', stijl === 'knop' && icoon('pijl'));

  // De code zie je alleen nu. Pas na het vinkje ga je verder.
  function toonCode(inhoud, code, kop) {
    const doorgaan = knop('Verder', 'knop', () => { if (!vakje.querySelector('input').checked) throw mis('Schrijf de code eerst op en zet dan een vinkje.'); location.replace('/gratis-account.html'); });
    const vakje = vink('', 'Ik heb de code opgeschreven of afgedrukt.', {});
    zet(inhoud, kaart(kop,
      maak('p', {}, 'Dit is je herstelcode. Je hebt hem nodig als je je wachtwoord vergeet. ', maak('b', {}, 'Je ziet hem alleen nu.')),
      maak('p', { class: 'herstelcode', translate: 'no' }, code),
      maak('p', {}, 'Wij hebben geen e-mailadres van je. Zonder deze code kunnen we je account dus niet terughalen.'),
      vakje, maak('div', { class: 'knoppen' }, doorgaan, knop([icoon('print'), 'Druk af'], 'knop lijn', () => window.print()))));
  }

  function maakAccount(inhoud) {
    const keuze = (waarde, tekst) => maak('label', { class: 'vinkrij' }, maak('input', { type: 'radio', name: 'soort', value: waarde, autocomplete: 'off' }), maak('span', {}, tekst));
    zet(inhoud, kaart('Maak een gratis account',
      maak('p', {}, 'Bewaar je favoriete lessen op één plek. Het is gratis. Je hebt geen school, betaalkaart of proefperiode nodig.'),
      formulier([
        maak('fieldset', { class: 'keuzevakje' }, maak('legend', {}, 'Ik ben'), keuze('docent', 'docent'), keuze('leerling', 'leerling')),
        veld('', 'Bedenk een gebruikersnaam', maak('input', { name: 'gebruikersnaam', autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false', maxlength: 40, required: true }), 'Gebruik niet je echte naam. Letters, cijfers, punten en streepjes mogen.'),
        veld('', 'Kies een wachtwoord', maak('input', { ...WACHTWOORD, name: 'wachtwoord', autocomplete: 'new-password' }), 'Minstens 10 tekens. Tip: gebruik drie woorden, zoals een kleur, een dier en een plaats.'),
        veld('', 'Typ je wachtwoord nog een keer', maak('input', { ...WACHTWOORD, name: 'nogmaals', autocomplete: 'new-password' })),
        maak('div', { class: 'uitlegvak' }, maak('p', {}, maak('b', {}, 'Wat bewaren we?')), maak('ul', { class: 'opsomming' }, ['Je gebruikersnaam en of je docent of leerling bent.', 'Je wachtwoord, zo versleuteld dat niemand het kan lezen.', 'Je favorieten.', 'De datum waarop je het account maakte en het laatst gebruikte.'].map((zin) => maak('li', {}, zin))), maak('p', {}, 'We bewaren geen antwoorden en geen cijfers. Je kunt je account altijd zelf verwijderen.')),
        vink('', 'Ik heb dit gelezen.', { name: 'akkoord', value: 'ja' }),
      ], 'Maak mijn account', async ({ nogmaals, akkoord, ...gegevens }) => {
        if (gegevens.wachtwoord !== nogmaals) throw mis('De twee wachtwoorden zijn niet hetzelfde.');
        const { code } = await vraag('POST', '/api/account', { ...gegevens, akkoord: akkoord === 'ja' });
        toonCode(inhoud, code, 'Je account is klaar');
      }),
      maak('p', {}, 'Heb je al een account? ', maak('a', { class: 'link', href: '/inloggen.html?terug=gratis-account.html' }, 'Log in')),
      maak('p', {}, 'Heb je een account van je school? Dan heb je dit niet nodig. ', maak('a', { class: 'link', href: '/inloggen.html' }, 'Log in met je schoolaccount'))));
  }

  function toonAccount(inhoud, a) {
    const metWachtwoord = (knoptekst, doe) => formulier([veld('', 'Je wachtwoord', maak('input', { ...WACHTWOORD, name: 'wachtwoord', autocomplete: 'current-password' }))], knoptekst, doe);
    const lijst = maak('ul', { class: 'favorieten' }, a.favorieten.map((o) => maak('li', {}, maak('a', { class: 'link', href: o.adres, lang: o.taal ?? 'nl' }, o.naam),
      knop('Haal weg', 'link', async (g) => { await vraag('PUT', '/api/favorieten', { sleutel: o.sleutel, aan: false }); g.target.closest('li').remove(); if (!lijst.children.length) lijst.replaceWith(leeg()); }, { 'aria-label': `Haal ${o.naam} weg bij je favorieten` }))));
    const leeg = () => maak('p', {}, 'Je hebt nog geen favorieten. Klik bij een les op de ster.');
    zet(inhoud,
      kaart('Je gratis account', maak('p', {}, 'Je bent ingelogd als ', maak('b', {}, a.gebruikersnaam), '.'), maak('div', { class: 'knoppen' }, naarLijst(), knop('Log uit', 'knop lijn', logUit))),
      maak('section', { class: 'kaart' }, maak('h2', {}, 'Je favorieten'), a.favorieten.length ? lijst : leeg()),
      a.persoonlijk && maak('section', { class: 'kaart' }, maak('h2', {}, 'Je gegevens'),
        maak('details', {}, maak('summary', {}, 'Maak een nieuwe herstelcode'), maak('p', {}, 'Ben je de oude code kwijt? Na deze stap werkt alleen de nieuwe.'), metWachtwoord('Maak een nieuwe code', async (g) => { const { code } = await vraag('POST', '/api/account/code', g); toonCode(inhoud, code, 'Je nieuwe herstelcode'); })),
        maak('details', {}, maak('summary', {}, 'Verwijder mijn account'), maak('p', {}, 'Je account en je favorieten gaan voorgoed weg. Dit kun je niet terugdraaien.'), metWachtwoord('Verwijder mijn account', async (g) => { await vraag('DELETE', '/api/account', g); zet(inhoud, kaart('Je account is verwijderd', maak('p', {}, 'We hebben niets meer van je bewaard.'), maak('div', { class: 'knoppen' }, naarLijst()))); }))));
  }

  start(null, async ({ ik, inhoud }) => {
    if (ik?.rol === 'leerling') return location.replace(thuis('leerling'));   // een leerling van een school heeft al een account
    if (ik) { if (['persoonlijk', 'docent'].includes(ik.rol)) return toonAccount(inhoud, await vraag('GET', '/api/account')); return location.replace(thuis(ik.rol)); }
    const { account } = await vraag('GET', '/api/gratis');
    if (account) return maakAccount(inhoud);
    zet(inhoud, kaart('Een account is nu niet nodig', maak('p', {}, 'Er is op dit moment niets waarvoor je een gratis account nodig hebt.'), maak('div', { class: 'knoppen' }, naarLijst())));
  });
})();
