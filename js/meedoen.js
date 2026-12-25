'use strict';

// English Hub: meedoen met een klas (meedoen.html).
// Je komt hier via de QR-code, de link of de klascode van je docent.
// In het adres staat alleen een geheim nummer. Het staat achter een #, en komt dus niet in een lijst met bezochte adressen op de server.

(() => {
  const { maak, icoon, t, knop, vraag, veld, formulier, start } = School;
  let klok;

  start(null, async ({ ik, inhoud }) => {
    if (!ik) return School.naarInloggen();
    const toon = (...kinderen) => inhoud.replaceChildren(maak('div', { class: 'poortvak' }, maak('section', { class: 'kaart' }, kinderen)));
    if (ik.rol !== 'leerling') {
      return toon(maak('h1', {}, 'This page is for pupils'), maak('p', {}, t('You are signed in as a teacher. Pupils use this page to join your class.', 'Je bent ingelogd als docent. Leerlingen gebruiken deze pagina om mee te doen met je klas.')), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: 'klassen.html' }, 'My classes')));
    }
    const wieBenJe = () => maak('p', { class: 'wiebenje zacht' }, `You are signed in as ${ik.naam}. `, knop('That is not me', 'link', School.logUit));

    // Eerst laten we de naam van de klas zien. Pas daarna kun je meedoen.
    async function kijk(uitnodiging) {
      const klas = await vraag('POST', '/api/uitnodiging', uitnodiging);
      if (klas.status === 'lid') return binnen(klas.naam);
      if (klas.status === 'wacht') return wachten(klas.naam);
      toon(maak('p', { class: 'zacht' }, t('You are invited to this class:', 'Je bent uitgenodigd voor deze klas:')), maak('h1', {}, klas.naam), maak('p', {}, klas.schooljaar),
        maak('div', { class: 'knoppen' }, knop('Join class', 'knop', async () => { const uit = await vraag('POST', '/api/uitnodiging/meedoen', uitnodiging); if (uit.status === 'lid') binnen(uit.naam); else wachten(uit.naam); }), maak('a', { class: 'knop lijn', href: 'student.html' }, 'Not now')), wieBenJe());
    }
    const binnen = (naam) => {
      clearInterval(klok);
      history.replaceState(null, '', '/meedoen.html');   // het geheime nummer hoeft niet in het adres te blijven staan
      toon(maak('p', { class: 'rondje' }, icoon('vink')), maak('h1', {}, `You are in ${naam}`), maak('p', {}, t('Your lessons are in your Student Hub. Next time you only need to sign in.', 'Je lessen staan in je Student Hub. De volgende keer hoef je alleen in te loggen.')), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: 'student.html' }, 'Go to my lessons', icoon('pijl'))));
    };
    const wachten = (naam) => {
      history.replaceState(null, '', '/meedoen.html');
      toon(maak('h1', {}, 'Wait for your teacher'), maak('p', { role: 'status' }, t(`Your teacher has to let you in to ${naam}. This page changes by itself.`, `Je docent moet je nog toelaten tot ${naam}. Deze pagina verandert vanzelf.`)), wieBenJe());
      clearInterval(klok);
      klok = setInterval(async () => {
        try {
          const klas = (await vraag('GET', '/api/mijn')).klassen.find((k) => k.naam === naam);
          if (klas?.status === 'lid') binnen(naam);
          else if (!klas) { clearInterval(klok); typCode('Your teacher did not let you in to this class. Talk to your teacher.', 'Je docent heeft je niet toegelaten tot deze klas. Praat met je docent.'); }
        } catch (fout) { if (fout.status === 401) School.naarInloggen(); }
      }, 5000);
    };
    const typCode = (en, nl) => toon(maak('h1', {}, t('Join a class', 'Meedoen met een klas')), en && maak('p', { class: 'waarschuwing', role: 'alert' }, t(en, nl)),
      formulier([veld('Class code', 'Klascode', maak('input', { name: 'code', class: 'codeveld', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: 12, required: true, placeholder: 'ABC-2345' }), t('You see the code on the board.', 'De code staat op het bord.'))], 'Next', ({ code }) => kijk({ code })), wieBenJe());

    const link = location.hash.slice(1);
    if (!link) {
      const wachtend = (await vraag('GET', '/api/mijn')).klassen.find((k) => k.status === 'wacht');
      return wachtend ? wachten(wachtend.naam) : typCode();
    }
    try { await kijk({ link }); } catch (fout) { if (fout.status === 401) throw fout; typCode(fout.message, fout.nl); }
  });
})();
