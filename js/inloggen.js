'use strict';

// English Hub: inloggen, en de eerste keer je eigen wachtwoord kiezen (inloggen.html).
// Is de server net nieuw? Dan maak je hier eerst de school en je eigen account.
// Na het inloggen ga je terug naar de pagina waar je vandaan kwam. Dat staat in het adres: inloggen.html?terug=meedoen.html#...

(() => {
  const { maak, icoon, t, knop, vraag, veld, vink, formulier, start, thuis, logUit, taalknop } = School;
  const terug = School.terugAdres();
  const melding = new URLSearchParams(location.search).get('error');

  const naarBinnen = (rol) => location.replace(terug ?? thuis(rol));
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
    maak('p', {}, maak('b', {}, ik.naam), ` · ${ik.school}`),
    maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: terug ?? thuis(ik.rol) }, terug ? 'Continue' : 'Go to your hub', icoon('pijl')), knop('Sign out', 'knop lijn', logUit)),
    microsoft && location.hash !== '#gekoppeld' && maak('div', { class: 'koppelvak' }, maak('p', {}, t('You can link your school account from Microsoft. Your work stays the same.', 'Je kunt je schoolaccount van Microsoft koppelen. Je werk blijft hetzelfde.')),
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
    maak('details', {}, maak('summary', {}, t('I forgot my password', 'Ik ben mijn wachtwoord vergeten')), maak('p', {}, t('Ask your teacher for a new code. Then choose “First time” and make a new password. All your work stays in your account.', 'Vraag je docent om een nieuwe code. Kies daarna “First time” en maak een nieuw wachtwoord. Al je werk blijft in je account staan.'))),
  ], 'Sign in', async ({ onthoud, ...gegevens }) => { const { rol } = await vraag('POST', '/api/inloggen', { ...gegevens, onthoud: onthoud === 'ja' }); naarBinnen(rol); });

  const eersteformulier = () => formulier([
    maak('p', {}, t('Your teacher gives you a username and a code. The code works once.', 'Je krijgt van je docent een gebruikersnaam en een code. De code werkt één keer.')),
    gebruikersnaam(),
    veld('Code from your teacher', 'Code van je docent', maak('input', { name: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: 20, required: true })),
    veld('Choose your own password', 'Kies je eigen wachtwoord', maak('input', { ...WACHTWOORD, autocomplete: 'new-password' }), t('At least 8 characters. Teachers: at least 12. Tip: use three words, such as a colour, an animal and a place.', 'Minstens 8 tekens. Docenten: minstens 12. Tip: gebruik drie woorden, zoals een kleur, een dier en een plaats.')),
    veld('Type your password again', 'Typ je wachtwoord nog een keer', maak('input', { ...WACHTWOORD, name: 'nogmaals', autocomplete: 'new-password' })),
  ], 'Save my password', async ({ nogmaals, ...gegevens }) => {
    zelfde(nogmaals, gegevens.wachtwoord);
    const { rol } = await vraag('POST', '/api/activeren', gegevens);
    naarBinnen(rol);
  });

  // Alleen in de testomgeving: de verzonnen accounts
  async function toonProef(vak) {
    const { wachtwoord, accounts } = await vraag('GET', '/api/proef');
    if (!accounts.length) return;
    vak.replaceChildren(maak('section', { class: 'kaart proefvak', lang: 'nl' }, maak('h2', {}, 'Testaccounts'),
      maak('p', {}, 'Dit is de testomgeving. Deze personen zijn verzonnen. Het wachtwoord van allemaal is ', maak('b', {}, wachtwoord), '. ', maak('a', { href: 'handleiding-klassen.html' }, 'Lees de handleiding'), '.'),
      maak('ul', { class: 'proeflijst' }, accounts.map((a) => maak('li', {}, maak('div', {}, maak('b', {}, a.naam), maak('span', { class: 'zacht' }, a.uitleg)),
        knop('Log in', 'knop lijn', async () => { const { rol } = await vraag('POST', '/api/inloggen', { gebruikersnaam: a.gebruikersnaam, wachtwoord }); naarBinnen(rol); }, { 'aria-label': `Log in als ${a.naam}` }))))));
  }
})();
