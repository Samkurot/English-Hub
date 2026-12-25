'use strict';

// English Hub: een vraag stellen aan het team van English Hub (help.html).
// De docent ziet de eigen vragen en de antwoorden. Interne notities van het team stuurt de server nooit mee.

(() => {
  const { maak, icoon, t, vraag, veld, kiezer, formulier, venster, wanneer, briefje } = School;
  const SOORT = { toegang: 'Signing in or access', les: 'Lesson material', techniek: 'Something does not work', licentie: 'Licence or invoice', privacy: 'Privacy', anders: 'Something else' };
  const STAND = { nieuw: ['Received', 'new'], bezig: ['In progress', 'progress'], wacht: ['Your answer is needed', 'revision'], opgelost: ['Solved', 'completed'] };
  const gebied = (name, kenmerken) => maak('textarea', { name, rows: 5, maxlength: 4000, autocomplete: 'off', required: true, ...kenmerken });
  let ik, inhoud;

  const eisTekst = (...paren) => { for (const [waarde, en, nl] of paren) if (!String(waarde ?? '').trim()) throw new School.ServerFout(400, { en, nl }); };

  function nieuweVraag(categorieen) {
    const vak = venster('Ask a question', formulier([
      maak('p', {}, t('The team sees your name and your school. Do not write names of pupils or passwords.', 'Het team ziet je naam en je school. Schrijf geen namen van leerlingen of wachtwoorden op.')),
      veld('What is it about?', 'Waar gaat het over?', kiezer(categorieen.map((c) => [c, SOORT[c] ?? c]), categorieen[0], { name: 'categorie' })),
      veld('Subject', 'Onderwerp', maak('input', { name: 'onderwerp', maxlength: 140, required: true, autocomplete: 'off' })),
      veld('Your question', 'Je vraag', gebied('tekst'), t('You can write in Dutch or English.', 'Je mag in het Nederlands of in het Engels schrijven.')),
    ], 'Send question', async (g) => {
      eisTekst([g.onderwerp, 'Write a subject first.', 'Schrijf eerst een onderwerp op.'], [g.tekst, 'Write your question first.', 'Schrijf eerst je vraag op.']);
      const { nummer } = await vraag('POST', '/api/vragen', g);
      vak.close();
      await toon();
      briefje(`Your question is sent. The number is ${nummer}.`, 'Je vraag is verstuurd. Het antwoord komt op deze pagina.');
    }));
  }

  function kaart(v) {
    const [woord, kleur] = STAND[v.status] ?? ['Received', 'new'];
    return maak('li', { class: 'kaart' }, maak('div', { class: 'kaartkop' }, maak('h2', {}, v.onderwerp), maak('span', { class: `stand-label ${kleur}` }, icoon({ completed: 'vink', revision: 'wissel' }[kleur] ?? 'mail'), woord)),
      maak('p', { class: 'zacht' }, `${v.nummer} · ${wanneer(v.gemaakt)}`),
      maak('ol', { class: 'gesprek' }, v.berichten.map((b) => maak('li', { class: b.team ? 'team' : '' }, maak('p', { class: 'zacht' }, maak('b', {}, b.team ? 'English Hub' : 'You'), ` · ${wanneer(b.gemaakt)}`), maak('p', { class: 'berichttekst', lang: 'und' }, b.tekst)))),
      maak('details', {}, maak('summary', {}, 'Write a reply'), formulier([veld('Your message', 'Je bericht', gebied('tekst', { rows: 3 }))], 'Send', async (g) => {
        eisTekst([g.tekst, 'Write a message first.', 'Schrijf eerst een bericht.']);
        await vraag('POST', `/api/vragen/${v.id}`, g);
        await toon();
        briefje('Your message is sent.', 'Je bericht is verstuurd.');
      })));
  }

  async function toon() {
    const { vragen, categorieen } = await vraag('GET', '/api/vragen');
    inhoud.replaceChildren(
      maak('div', { class: 'werkkop' }, maak('div', {}, maak('h1', {}, 'Help'), maak('p', {}, t('Ask a question. You read the answer on this page.', 'Stel een vraag. Je leest het antwoord op deze pagina.'))), maak('div', { class: 'knoppen' }, School.knop('Ask a question', 'knop', () => nieuweVraag(categorieen)))),
      vragen.length ? maak('ul', { class: 'leslijst' }, vragen.map(kaart)) : maak('section', { class: 'kaart leegvak' }, maak('p', {}, t('You have no questions yet.', 'Je hebt nog geen vragen gesteld.'))),
      School.taalknop(ik));
  }
  School.start('docent', async (alles) => { ({ ik, inhoud } = alles); await toon(); });
})();
