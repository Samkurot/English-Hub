'use strict';

// English Hub: de school regelen (beheer.html). Alleen een docent die beheerder is, kan hier iets.
// De server controleert dat bij elke aanvraag. Wie deze pagina zonder dat recht opent, krijgt niets te zien.

(() => {
  const { maak, icoon, t, knop, vraag, tel, wanneer, venster, zeker, formulier, veld, kiezer, briefje, codelijst } = School;
  const inhoud = document.getElementById('inhoud');
  let ik, school;
  inhoud.classList.add('schoolwerk');

  const pad = (a, deel = '') => `/api/school/accounts/${a.id}${deel}`;
  const ververs = async () => { school = await vraag('GET', '/api/school'); teken(); };
  const toonCode = (kop, account, docent) => venster(kop, codelijst([account], docent)).classList.add('printvenster');
  const tabel = (koppen, rijen) => maak('div', { class: 'tabelvak' }, maak('table', {}, maak('thead', {}, maak('tr', {}, koppen.map((k) => maak('th', { scope: 'col' }, k)))), maak('tbody', {}, rijen.map((cellen) => maak('tr', {}, cellen.map((cel, i) => maak('td', { 'data-kop': koppen[i] }, cel)))))));
  const inlognaam = (a) => [a.microsoft ? 'School account' : a.gebruikersnaam, !a.binnengeweest && maak('span', { class: 'telaat blok' }, 'Has not used the code yet')];

  function teken() {
    inhoud.replaceChildren(
      maak('div', { class: 'werkkop' }, maak('div', {}, maak('h1', {}, 'School'), maak('p', {}, `${school.naam} · ${tel(school.docenten.length, 'teacher')} · ${tel(school.leerlingen, 'pupil')} · ${tel(school.klassen, 'class', 'classes')}`)),
        maak('div', { class: 'knoppen' }, maak('a', { class: 'link', href: 'handleiding-schoolserver.html', lang: 'nl' }, 'Handleiding'))),
      docenten(), zoeken(), bewaren(), kopieen(), School.taalknop(ik));
  }


  // ==================== DOCENTEN ====================

  const docenten = () => maak('section', { class: 'kaart' },
    maak('div', { class: 'kaartkop' }, maak('h2', {}, 'Teachers'), knop('Add a teacher', 'knop', voegToe)),
    tabel(['Name', 'Signs in with', 'Classes', 'Manage'], school.docenten.map((d) => [
      [maak('b', {}, d.naam), d.beheerder && maak('span', { class: 'zacht blok' }, d.id === ik.id ? 'Administrator (you)' : 'Administrator')], inlognaam(d), d.klassen.join(', ') || '–',
      d.id === ik.id ? maak('span', { class: 'zacht' }, 'Your own account') : maak('div', { class: 'acties' },
        !d.microsoft && knop('New code', 'link', () => nieuweCode(d), { 'aria-label': `New code for ${d.naam}` }),
        knop(d.beheerder ? 'Stop as administrator' : 'Make administrator', 'link', () => beheerder(d), { 'aria-label': `${d.beheerder ? 'Stop as administrator' : 'Make administrator'}: ${d.naam}` }),
        knop('Close account', 'link', () => sluit(d), { 'aria-label': `Close the account of ${d.naam}` })),
    ])),
    school.docenten.filter((d) => d.beheerder).length < 2 && maak('p', { class: 'zacht' }, t('Tip: make one colleague administrator too. Then the school can go on if you are away.', 'Tip: maak ook één collega beheerder. Dan kan de school verder als jij er niet bent.')));

  function voegToe() {
    const vak = venster('Add a teacher', [
      maak('p', {}, school.microsoft ? t('Does your colleague have a school account? Then ask your colleague to sign in with Microsoft first. After that, find the name on this page and choose “Make teacher”.', 'Heeft je collega een schoolaccount? Laat je collega dan eerst inloggen met Microsoft. Zoek daarna de naam op deze pagina en kies “Make teacher”.')
        : t('Your colleague gets a username and a code, and makes a password.', 'Je collega krijgt een gebruikersnaam en een code, en maakt zelf een wachtwoord.')),
      formulier([
        veld('Name', 'Naam', maak('input', { name: 'naam', autocomplete: 'off', maxlength: 60, required: true })),
        veld('Username', 'Gebruikersnaam', maak('input', { name: 'gebruikersnaam', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 40 }), t('You can leave this empty. English Hub then thinks of a username.', 'Dit mag leeg blijven. English Hub bedenkt dan een gebruikersnaam.')),
      ], 'Make the account', async (gegevens) => {
        const nieuw = await vraag('POST', '/api/school/docenten', gegevens);
        vak.close();
        await ververs();
        toonCode(`Code for ${nieuw.naam}`, nieuw, true);
      })]);
    vak.querySelector('input').focus();
  }

  async function nieuweCode(a) {
    if (!(await zeker(`Make a new code for ${a.naam}?`, t('The old password stops working now. All work stays in the same account.', 'Het oude wachtwoord werkt dan meteen niet meer. Al het werk blijft in hetzelfde account.'), 'Make a new code'))) return;
    const uit = await vraag('POST', pad(a, '/code'));
    await opnieuw();
    toonCode(`New code for ${a.naam}`, uit, a.rol === 'docent');
  }

  async function beheerder(d) {
    if (!d.beheerder && !(await zeker(`Make ${d.naam} administrator?`, t('An administrator can add and close accounts, delete work and see the data that is saved about a pupil.', 'Een beheerder kan accounts toevoegen en sluiten, werk verwijderen en zien welke gegevens er over een leerling zijn bewaard.'), 'Make administrator'))) return;
    await vraag('POST', pad(d, '/beheerder'), { aan: !d.beheerder });
    await ververs();
    briefje(d.beheerder ? `${d.naam} is no longer an administrator.` : `${d.naam} is now an administrator.`, d.beheerder ? `${d.naam} is geen beheerder meer.` : `${d.naam} is nu ook beheerder.`);
  }

  function sluit(d) {
    const anderen = school.docenten.filter((x) => x.id !== d.id);
    const vak = venster(`Close the account of ${d.naam}?`, formulier([
      maak('p', {}, t('This teacher cannot sign in any more. No work of pupils is deleted.', 'Deze docent kan niet meer inloggen. Er gaat geen werk van leerlingen weg.')),
      d.klassen.length > 0 && veld(`Who takes over ${d.klassen.join(', ')}?`, 'Wie neemt de klassen over?', kiezer(anderen.map((x) => [x.id, x.naam]), ik.id, { name: 'naar' })),
    ], 'Close account', async ({ naar }) => {
      await vraag('POST', pad(d, '/stop'), { naar });
      vak.close();
      await ververs();
      briefje(`The account of ${d.naam} is closed.`, `Het account van ${d.naam} is gesloten.`);
    }));
  }


  // ==================== EEN ACCOUNT ZOEKEN ====================

  let woord = '', gevonden = null;
  const uitkomst = maak('div', { 'aria-live': 'polite' });
  async function zoekNu() {
    gevonden = woord.trim().length < 2 ? null : (await vraag('POST', '/api/school/zoeken', { woord })).accounts;
    uitkomst.replaceChildren(...(gevonden === null ? [] : gevonden.length ? [tabel(['Name', 'Signs in with', 'Classes', 'Manage'], gevonden.map(rij)), gevonden.length === 20 && maak('p', { class: 'zacht' }, 'The first 20. Type more letters to find someone.')].filter(Boolean)
      : [maak('p', {}, t('There is no account with this name.', 'Er is geen account met deze naam.'))]));
  }
  const opnieuw = async () => { await ververs(); await zoekNu(); };

  function zoeken() {
    const vak = formulier([veld('Name or username', 'Naam of gebruikersnaam', maak('input', { type: 'search', name: 'woord', autocomplete: 'off', spellcheck: 'false', value: woord }))], 'Search', async (gegevens) => {
      woord = gegevens.woord;
      if (woord.trim().length < 2) throw new School.ServerFout(400, { en: 'Type at least two letters.', nl: 'Typ minstens twee letters.' });
      await zoekNu();
    });
    vak.classList.add('zoekformulier');
    return maak('section', { class: 'kaart' }, maak('h2', {}, 'Find an account'), maak('p', { class: 'zacht' }, t('For a new code, a wrong name, or a question about someone’s data.', 'Voor een nieuwe code, een verkeerde naam, of een vraag over iemands gegevens.')), vak, uitkomst);
  }

  const rij = (a) => [
    [maak('b', {}, a.naam), maak('span', { class: 'zacht blok' }, a.rol === 'docent' ? 'Teacher' : 'Pupil', !a.actief && ' · closed')], inlognaam(a), a.klassen.join(', ') || '–',
    a.id === ik.id ? maak('span', { class: 'zacht' }, 'Your own account') : maak('div', { class: 'acties' },
      !a.microsoft && a.actief && knop('New code', 'link', () => nieuweCode(a), { 'aria-label': `New code for ${a.naam}` }),
      knop('Change name', 'link', () => hernoem(a), { 'aria-label': `Change the name of ${a.naam}` }),
      knop('Download data', 'link', () => download(a), { 'aria-label': `Download the data of ${a.naam}` }),
      (a.rol !== 'docent' || !a.actief) && knop(a.rol === 'docent' ? 'Open account again' : 'Make teacher', 'link', () => maakDocent(a), { 'aria-label': `${a.rol === 'docent' ? 'Open the account again' : 'Make teacher'}: ${a.naam}` }),
      knop('Delete', 'link', () => verwijder(a), { 'aria-label': `Delete ${a.naam}` })),
  ];

  function hernoem(a) {
    const vak = venster('Change name', formulier([veld('Name', 'Naam', maak('input', { name: 'naam', autocomplete: 'off', maxlength: 60, value: a.naam, required: true }))], 'Save', async ({ naam }) => { await vraag('PUT', pad(a), { naam }); vak.close(); await opnieuw(); }));
  }

  async function maakDocent(a) {
    const weer = a.rol === 'docent';
    if (!(await zeker(weer ? `Open the account of ${a.naam} again?` : `Make ${a.naam} a teacher?`, weer ? t('This teacher can sign in again.', 'Deze docent kan dan weer inloggen.') : t('A teacher can make classes and see the work of pupils in those classes. Only do this for a colleague.', 'Een docent kan klassen maken en het werk van leerlingen in die klassen zien. Doe dit alleen bij een collega.'), weer ? 'Open account' : 'Make teacher'))) return;
    await vraag('POST', pad(a, '/docent'));
    await opnieuw();
  }

  // Een bestand met alles wat er over iemand is bewaard
  async function download(a) {
    if (!(await zeker(`Download all data of ${a.naam}?`, t('Do this when a pupil or parent asks for it. The file has all answers, texts and feedback. Keep it safe, and delete it when you have given it.', 'Doe dit als een leerling of ouder erom vraagt. In het bestand staan alle antwoorden, teksten en feedback. Bewaar het veilig, en gooi het weg als je het hebt gegeven.'), 'Download'))) return;
    const alles = await vraag('POST', pad(a, '/inzage'));
    const adres = URL.createObjectURL(new Blob([JSON.stringify(alles, null, 2)], { type: 'application/json' }));
    const link = maak('a', { href: adres, download: `english-hub-${a.gebruikersnaam ?? 'account'}.json` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(adres), 10000);
  }

  function verwijder(a) {
    const vak = venster(`Delete ${a.naam}?`, formulier([
      maak('p', {}, t(`This deletes the account and ${tel(a.werk, 'piece')} of work, with all feedback. You cannot undo this.`, `Hiermee gaan het account en ${a.werk} ${a.werk === 1 ? 'stuk' : 'stukken'} werk weg, met alle feedback. Je kunt dit niet terugdraaien.`)),
      maak('p', { class: 'zacht' }, t('In the back-ups it stays for a few weeks more.', 'In de back-ups staat het nog een paar weken.')),
      veld(`Type the name to be sure: ${a.naam}`, 'Typ de naam over, dan weet je het zeker', maak('input', { name: 'naam', autocomplete: 'off', spellcheck: 'false' })),
    ], 'Delete account', async ({ naam }) => {
      if (naam.trim() !== a.naam) throw new School.ServerFout(400, { en: 'This is not the same name.', nl: 'Dit is niet dezelfde naam.' });
      await vraag('DELETE', pad(a));
      vak.close();
      await opnieuw();
      briefje('The account is deleted.', 'Het account is verwijderd.');
    }));
  }


  // ==================== BEWAREN EN BACK-UPS ====================

  const bewaren = () => maak('section', { class: 'kaart' }, maak('h2', {}, 'Keep and delete'),
    formulier([
      veld('Name of the school', 'Naam van de school', maak('input', { name: 'naam', autocomplete: 'off', maxlength: 80, value: school.naam, required: true })),
      veld('Keep work for this number of months', 'Zoveel maanden blijft werk bewaard', maak('input', { type: 'number', name: 'maanden', min: 1, max: 120, step: 1, value: school.maanden, required: true }), t('Agree on this with your school.', 'Spreek dit af met je school.')),
    ], 'Save', async (gegevens) => { await vraag('PUT', '/api/school', { ...gegevens, maanden: Number(gegevens.maanden) }); await ververs(); briefje('Saved.', 'Opgeslagen.'); }),
    maak('div', { class: 'randvak' }, maak('h3', {}, 'Old work'), school.oud
      ? [maak('p', {}, t(`${tel(school.oud, 'piece')} of work ${school.oud === 1 ? 'is' : 'are'} older than ${tel(school.maanden, 'month')}.`, `${school.oud} ${school.oud === 1 ? 'stuk werk is' : 'stukken werk zijn'} ouder dan ${school.maanden} ${school.maanden === 1 ? 'maand' : 'maanden'}.`)), knop('Delete old work', 'knop lijn', ruimOp)]
      : maak('p', {}, t(`There is no work older than ${tel(school.maanden, 'month')}.`, `Er is geen werk ouder dan ${school.maanden} ${school.maanden === 1 ? 'maand' : 'maanden'}.`))));

  async function ruimOp() {
    if (!(await zeker('Delete old work?', t(`This deletes ${tel(school.oud, 'piece')} of work, with all feedback. You cannot undo this. The accounts stay.`, `Hiermee ${school.oud === 1 ? 'gaat 1 stuk' : `gaan ${school.oud} stukken`} werk weg, met alle feedback. Je kunt dit niet terugdraaien. De accounts blijven.`), 'Delete old work'))) return;
    const { aantal } = await vraag('POST', '/api/school/opruimen');
    await ververs();
    briefje(`Deleted: ${tel(aantal, 'piece')} of work.`, `Verwijderd: ${aantal} ${aantal === 1 ? 'stuk' : 'stukken'} werk.`);
  }

  const kopieen = () => maak('section', { class: 'kaart' }, maak('h2', {}, 'Back-ups'),
    maak('p', {}, school.kopieen.laatste ? [maak('b', {}, `Last back-up: ${wanneer(school.kopieen.laatste.tijd)}`), ` · ${tel(school.kopieen.aantal, 'back-up')} saved`] : t('There is no back-up yet. The first one comes by itself today.', 'Er is nog geen back-up. De eerste komt vandaag vanzelf.')),
    maak('p', { class: 'zacht' }, t('The server makes a back-up every day and keeps the last 14.', 'De server maakt elke dag een back-up en bewaart de laatste 14.')),
    maak('div', { class: 'knoppen' }, knop('Make a back-up now', 'knop lijn', async () => { await vraag('POST', '/api/school/back-up'); await ververs(); briefje('The back-up is ready.', 'De back-up is klaar.'); })),
    school.kopieen.aantal > 0 && maak('details', {}, maak('summary', {}, 'Names of the back-ups'), maak('p', { lang: 'nl' }, 'Deze naam heb je nodig om een back-up terug te zetten. Hoe dat gaat, staat in de ', maak('a', { href: 'handleiding-schoolserver.html#terugzetten' }, 'handleiding'), '.'), maak('ul', { class: 'punten' }, school.kopieen.namen.map((n) => maak('li', {}, n)))));


  School.start('docent', async (alles) => {
    ik = alles.ik;
    if (!ik.beheerder) return location.replace('teacher.html');
    await ververs();
  });
})();
