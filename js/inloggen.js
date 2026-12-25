'use strict';

// English Hub: inloggen, en de eerste keer je eigen wachtwoord kiezen (inloggen.html).
// Is de server net nieuw? Dan maak je hier eerst de school en je eigen account.
// Na het inloggen ga je terug naar de pagina waar je vandaan kwam. Dat staat in het adres: inloggen.html?terug=meedoen.html#...

(() => {
  const { maak, icoon, t, knop, vraag, veld, vink, formulier, start, thuis, logUit, taalknop } = School;
  const terug = School.terugAdres();
  const melding = new URLSearchParams(location.search).get('error');

  const naarBinnen = (rol) => location.replace(terug ?? thuis(rol));
  // Na het wachtwoord. Heeft dit account een tweede stap? Dan vragen we eerst om de code.
  const verder = (uit, code) => (uit.tweede ? vraagTweede(code) : naarBinnen(uit.rol));
  const WACHTWOORD = { type: 'password', name: 'wachtwoord', required: true, maxlength: 128 };

  start(null, async ({ ik, inhoud, microsoft, proef, begin }) => {
    if (begin && !proef) return inhoud.replaceChildren(maak('div', { class: 'poortvak' }, beginvak()));
    if (ik && location.hash === '#klaar') return naarBinnen(ik.rol);   // net terug van Microsoft
    inhoud.replaceChildren(maak('div', { class: 'poortvak' },
      melding && maak('p', { class: 'waarschuwing', role: 'alert' }, t('Signing in with Microsoft did not work. Use your own school account, or ask your teacher for help.', 'Inloggen met Microsoft is niet gelukt. Gebruik je eigen schoolaccount, of vraag je docent om hulp.')),
      ik ? alBinnen(ik, microsoft) : inlogvak(microsoft),
      !ik && proef && maak('div', { id: 'proefvak' })));
    if (!ik && proef) toonProef(document.getElementById('proefvak'));
  });

  // Je bent al ingelogd
  const alBinnen = (ik, microsoft) => maak('section', { class: 'kaart' },
    maak('h1', {}, location.hash === '#gekoppeld' ? t('Your school account is linked', 'Je schoolaccount is gekoppeld') : t('You are signed in', 'Je bent ingelogd')),
    maak('p', {}, maak('b', {}, ik.naam), ik.school ? ` · ${ik.school}` : ' · Gratis account'),
    maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: terug ?? thuis(ik.rol) }, terug ? 'Continue' : 'Go to your hub', icoon('pijl')), knop('Sign out', 'knop lijn', logUit)),
    microsoft && ik.rol !== 'persoonlijk' && location.hash !== '#gekoppeld' && maak('div', { class: 'koppelvak' }, maak('p', {}, t('You can link your school account from Microsoft. Your work stays the same.', 'Je kunt je schoolaccount van Microsoft koppelen. Je werk blijft hetzelfde.')),
      knop('Link Microsoft', 'knop lijn', async () => { location.href = (await vraag('POST', '/api/microsoft/koppelen')).url; })),
    taalknop(ik));

  // Alleen op een nieuwe server: de school en de eerste beheerder maken
  const beginvak = () => maak('section', { class: 'kaart' }, maak('h1', {}, t('Set up your school', 'Je school instellen')),
    maak('p', {}, t('You do this once. After this you can add classes, pupils and colleagues.', 'Dit doe je één keer. Daarna kun je klassen, leerlingen en collega’s toevoegen.')),
    formulier([
      veld('Start code', 'Startcode', maak('input', { type: 'password', name: 'startcode', autocomplete: 'off', maxlength: 200, required: true }), t('You chose this code in the settings of your hosting.', 'Deze code heb je zelf gekozen bij de instellingen van je hosting.')),
      veld('Name of the school', 'Naam van de school', maak('input', { name: 'school', autocomplete: 'organization', maxlength: 80, required: true })),
      veld('Your name', 'Jouw naam', maak('input', { name: 'naam', autocomplete: 'name', maxlength: 60, required: true })),
      veld('Choose a username', 'Kies een gebruikersnaam', maak('input', { name: 'gebruikersnaam', autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false', maxlength: 40, required: true })),
      veld('Choose a password', 'Kies een wachtwoord', maak('input', { ...WACHTWOORD, autocomplete: 'new-password' }), t('At least 12 characters. Tip: use four words.', 'Minstens 12 tekens. Tip: gebruik vier woorden.')),
      veld('Type your password again', 'Typ je wachtwoord nog een keer', maak('input', { ...WACHTWOORD, name: 'nogmaals', autocomplete: 'new-password' })),
    ], 'Start', async ({ nogmaals, ...gegevens }) => { zelfde(nogmaals, gegevens.wachtwoord); const { rol } = await vraag('POST', '/api/begin', gegevens); naarBinnen(rol); }));
  const zelfde = (een, twee) => { if (een !== twee) throw new School.ServerFout(400, { en: 'The two passwords are not the same.', nl: 'De twee wachtwoorden zijn niet hetzelfde.' }); };

  function inlogvak(microsoft) {
    const vak = maak('div');
    const knoppen = [['inloggen', 'Sign in'], ['eerste', 'First time']].map(([naam, tekst]) => { const k = maak('button', { type: 'button' }, tekst); k.addEventListener('click', () => kies(naam, true)); return [naam, k]; });
    const kies = (naam, focus) => {
      vak.replaceChildren(naam === 'inloggen' ? inlogformulier() : eersteformulier());
      for (const [n, k] of knoppen) k.setAttribute('aria-pressed', n === naam);
      if (focus) vak.querySelector('input').focus();
    };
    kies('inloggen');
    return maak('section', { class: 'kaart' }, maak('h1', {}, t('Sign in', 'Inloggen')),
      terug?.startsWith('/meedoen.html') && maak('p', {}, t('Sign in first. Then you go straight to your class.', 'Log eerst in. Daarna ga je meteen naar je klas.')),
      microsoft && maak('div', { class: 'microsoft' }, knop('Sign in with Microsoft', 'knop breedknop', async () => { location.href = (await vraag('POST', '/api/microsoft', { terug: terug ?? undefined })).url; }),
        maak('p', { class: 'zacht' }, t('Use your school account. You do not need another password.', 'Gebruik je schoolaccount. Je hebt geen extra wachtwoord nodig.')), maak('p', { class: 'of' }, 'or')),
      maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Sign in or first time' }, knoppen.map(([, k]) => k)), vak);
  }

  const gebruikersnaam = () => veld('Username', 'Gebruikersnaam', maak('input', { name: 'gebruikersnaam', autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false', maxlength: 60, required: true }));

  const inlogformulier = () => formulier([
    gebruikersnaam(),
    veld('Password', 'Wachtwoord', maak('input', { ...WACHTWOORD, autocomplete: 'current-password' })),
    vink('Keep me signed in. Only choose this on your own computer.', 'Blijf ingelogd. Kies dit alleen op je eigen computer.', { name: 'onthoud', value: 'ja' }),
    maak('details', {}, maak('summary', {}, t('I forgot my password', 'Ik ben mijn wachtwoord vergeten')), maak('p', {}, t('Ask your teacher for a new code. Then choose “First time” and make a new password. All your work stays in your account.', 'Vraag je docent om een nieuwe code. Kies daarna “First time” en maak een nieuw wachtwoord. Al je werk blijft in je account staan.')),
      maak('p', { lang: 'nl' }, 'Heb je een gratis account? Kies dan “First time” en vul je herstelcode in.')),
  ], 'Sign in', async ({ onthoud, ...gegevens }) => verder(await vraag('POST', '/api/inloggen', { ...gegevens, onthoud: onthoud === 'ja' })));

  // De tweede stap: een code van zes cijfers uit een app op je telefoon. Geen telefoon? Dan een herstelcode.
  // "code" is alleen gevuld in de testomgeving. Daar heeft niemand een telefoon met een verzonnen account.
  function vraagTweede(code = '', herstel = false) {
    const vak = maak('input', herstel ? { name: 'herstelcode', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 40, required: true } : { name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 8, required: true, value: code });
    document.getElementById('inhoud').replaceChildren(maak('div', { class: 'poortvak' }, maak('section', { class: 'kaart' }, maak('h1', {}, t('One more step', 'Nog één stap')),
      maak('p', {}, t('Your account is protected with a code from an app on your phone.', 'Je account is beveiligd met een code uit een app op je telefoon.')),
      formulier([herstel ? veld('Recovery code', 'Herstelcode', vak, t('This is one of the codes that you saved. Each code works once.', 'Dit is een van de codes die je hebt bewaard. Elke code werkt één keer.')) : veld('Code from your app', 'Code uit je app', vak, code ? t('This is a test account, so the code is already there.', 'Dit is een testaccount. Daarom staat de code er al.') : t('Six digits. They change every half minute.', 'Zes cijfers. Ze veranderen elke halve minuut.'))],
        'Continue', async (gegevens) => { const { rol } = await vraag('POST', '/api/inloggen/code', gegevens); naarBinnen(rol); }),
      maak('div', { class: 'knoppen' }, knop(herstel ? 'Use my phone' : 'I do not have my phone', 'link', () => vraagTweede('', !herstel)), knop('Back', 'link', () => location.reload())))));
    vak.focus();
  }

  const eersteformulier = () => formulier([
    maak('p', {}, t('Your teacher gives you a username and a code. The code works once.', 'Je krijgt van je docent een gebruikersnaam en een code. De code werkt één keer.')),
    gebruikersnaam(),
    veld('Code from your teacher', 'Code van je docent', maak('input', { name: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: 20, required: true })),
    veld('Choose your own password', 'Kies je eigen wachtwoord', maak('input', { ...WACHTWOORD, autocomplete: 'new-password' }), t('At least 8 characters. Teachers: at least 12. Tip: use three words, such as a colour, an animal and a place.', 'Minstens 8 tekens. Docenten: minstens 12. Tip: gebruik drie woorden, zoals een kleur, een dier en een plaats.')),
    veld('Type your password again', 'Typ je wachtwoord nog een keer', maak('input', { ...WACHTWOORD, name: 'nogmaals', autocomplete: 'new-password' })),
  ], 'Save my password', async ({ nogmaals, ...gegevens }) => {
    zelfde(nogmaals, gegevens.wachtwoord);
    const { rol, code } = await vraag('POST', '/api/activeren', gegevens);
    if (code) toonHerstelcode(rol, code); else naarBinnen(rol);
  });

  // Een gratis account krijgt meteen een nieuwe herstelcode, want de oude werkt maar één keer
  function toonHerstelcode(rol, code) {
    const vakje = vink('I wrote down the code.', 'Ik heb de code opgeschreven.');
    document.getElementById('inhoud').replaceChildren(maak('div', { class: 'poortvak' }, maak('section', { class: 'kaart' }, maak('h1', {}, t('Your new recovery code', 'Je nieuwe herstelcode')),
      maak('p', {}, t('Your password is saved. You need this new code if you forget your password again. You see it only now.', 'Je wachtwoord is opgeslagen. Deze nieuwe code heb je nodig als je je wachtwoord weer vergeet. Je ziet hem alleen nu.')),
      maak('p', { class: 'herstelcode', translate: 'no' }, code), vakje,
      maak('div', { class: 'knoppen' }, knop('Continue', 'knop', () => { if (!vakje.querySelector('input').checked) throw new School.ServerFout(400, { en: 'Write down the code first. Then tick the box.', nl: 'Schrijf de code eerst op en zet dan een vinkje.' }); naarBinnen(rol); })))));
  }

  // Alleen in de testomgeving: de verzonnen accounts
  const isBeheer = (a) => a.rol === 'beheer' || Boolean(a.code);
  const GROEPEN = [['Docenten', (a) => a.rol === 'docent' && !isBeheer(a)], ['Leerlingen', (a) => a.rol === 'leerling'], ['Gratis account, zonder school', (a) => a.rol === 'persoonlijk'], ['Beheer van het platform', isBeheer]];
  async function toonProef(vak) {
    const { wachtwoord, accounts } = await vraag('GET', '/api/proef');
    if (!accounts.length) return;
    vak.replaceChildren(maak('section', { class: 'kaart proefvak', lang: 'nl' }, maak('h2', {}, 'Testaccounts'),
      maak('p', {}, 'Dit is de testomgeving. Deze personen zijn verzonnen. Het wachtwoord van allemaal is ', maak('b', {}, wachtwoord), '. ', maak('a', { href: 'handleiding-klassen.html' }, 'Handleiding voor klassen'), ' · ', maak('a', { href: 'handleiding-beheer.html' }, 'Handleiding voor het beheer')),
      GROEPEN.map(([kop, hoort]) => [kop, accounts.filter(hoort)]).filter(([, lijst]) => lijst.length).map(([kop, lijst]) => [maak('h3', {}, kop), maak('ul', { class: 'proeflijst' }, lijst.map((a) => maak('li', {}, maak('div', {}, maak('b', {}, a.naam), maak('span', { class: 'zacht' }, a.uitleg)),
        knop('Log in', 'knop lijn', async () => {
          const uit = await vraag('POST', '/api/inloggen', { gebruikersnaam: a.gebruikersnaam, wachtwoord });
          // De code verandert elke halve minuut. Daarom vragen we nu een verse.
          verder(uit, uit.tweede ? (await vraag('GET', '/api/proef')).accounts.find((x) => x.gebruikersnaam === a.gebruikersnaam)?.code : '');
        }, { 'aria-label': `Log in als ${a.naam}` }))))])));
  }
})();
