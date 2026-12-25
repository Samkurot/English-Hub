'use strict';

// English Hub: klassen, uitnodigen, volgen en nakijken voor de docent (klassen.html).
//   klassen.html                    al je klassen
//   klassen.html#nieuw              een klas maken
//   klassen.html#klas/<nummer>      één klas. Met /leerlingen, /groepen of /hulp kies je een ander deel.
//   klassen.html#les/<nummer>       één les: wie is begonnen, wie is klaar, wat kan ik nakijken?
//   klassen.html#nakijken/<nummer>  het werk van één leerling nakijken
//   klassen.html#na-te-kijken       alles wat je nog kunt nakijken

(() => {
  const { maak, icoon, t, knop, vraag, tel, wanneer, uur, datum, venster, zeker, formulier, veld, kiezer, vink, briefje, toonFout, label, STAND, codelijst } = School;
  const inhoud = document.getElementById('inhoud');
  const VERVERS = 15000;   // zo vaak halen we tijdens de les nieuwe gegevens op
  const NIVEAUS = ['A1', 'A2', 'B1', 'B2'];
  let ik, klok, verlaat = null, beurt = 0;

  const niveauKiezer = (gekozen, kenmerken) => kiezer([['', 'No level'], ...NIVEAUS.map((n) => [n, n])], gekozen, kenmerken);
  const link = (href, tekst, stijl = 'link') => maak('a', { class: stijl, href }, tekst);
  const terugNaar = (href, tekst) => maak('a', { class: 'link terug', href }, icoon('pijl'), tekst);
  const leeg = (en, nl, ...kinderen) => maak('div', { class: 'leegvak' }, maak('p', {}, t(en, nl)), kinderen);
  // Een datum met "Late" en "Closed" in woorden
  const tijdregel = (les) => [les.gepland ? `Starts ${wanneer(les.start)}` : `Started ${wanneer(les.start)}`, les.streef && `due ${wanneer(les.streef)}`, les.sluit && (les.sluit < Date.now() ? `closed ${wanneer(les.sluit)}` : `closes ${wanneer(les.sluit)}`)].filter(Boolean).join(' · ');

  const PAGINAS = { '': toonKlassen, nieuw: async () => { await toonKlassen(); maakKlas(); }, klas: toonKlas, les: toonLes, nakijken: toonNakijken, 'na-te-kijken': toonLijst };
  async function route() {
    clearInterval(klok);
    const [soort, ...rest] = location.hash.slice(1).split('/');
    beurt += 1;
    await (PAGINAS[soort] ?? toonKlassen)(...rest);
    document.title = `${inhoud.querySelector('h1')?.textContent ?? 'My classes'} - Teacher Hub`;
  }

  // Haalt steeds nieuwe gegevens op, zolang de pagina in beeld is. Gaat het mis, dan zegt de pagina dat eerlijk.
  function blijfBij(haal, toon, regel) {
    const hier = beurt;
    let bezig = false;
    const zet = (tekst, mis) => { regel.className = `bijgewerkt ${mis ? 'mis' : ''}`.trim(); regel.replaceChildren(icoon(mis ? 'sluit' : 'vink'), tekst); };
    const tijd = (nu) => new Intl.DateTimeFormat('en-GB', { timeZone: ik.tijdzone, hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(nu);
    let laatst = Date.now();
    zet(`Updated ${tijd(laatst)}`);
    const ververs = async () => {
      if (bezig || hier !== beurt || document.hidden) return;
      bezig = true;
      try {
        const nieuw = await haal();
        if (hier !== beurt) return;
        toon(nieuw);
        laatst = Date.now();
        zet(`Updated ${tijd(laatst)}`);
      } catch (fout) {
        if (hier !== beurt) return;
        if (fout.status === 401) return School.naarInloggen();
        zet(`Not updated since ${tijd(laatst)}. We try again.`, true);
      } finally { bezig = false; }
    };
    klok = setInterval(ververs, VERVERS);
    bijZichtbaar = ververs;
    return ververs;
  }
  let bijZichtbaar = null;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) bijZichtbaar?.(); });

  // Tekent een stuk opnieuw, maar houdt de cursor op dezelfde knop
  function tekenOpnieuw(vak, kinderen) {
    const sleutel = vak.contains(document.activeElement) ? document.activeElement.dataset.sleutel : null;
    vak.replaceChildren(...[kinderen].flat().filter(Boolean));
    if (sleutel) vak.querySelector(`[data-sleutel="${CSS.escape(sleutel)}"]`)?.focus({ preventScroll: true });
  }


  // ==================== AL JE KLASSEN ====================

  async function toonKlassen() {
    const { klassen, nakijken } = await vraag('GET', '/api/klassen');
    const open = klassen.filter((k) => !k.gearchiveerd), archief = klassen.filter((k) => k.gearchiveerd);
    const kaart = (k) => maak('li', {}, maak('a', { class: 'klaskaart', href: `#klas/${k.id}` }, maak('span', { class: 'klaskop' }, maak('b', {}, k.naam), k.niveau && maak('span', { class: 'niveau' }, k.niveau)), maak('span', { class: 'zacht' }, `${k.schooljaar} · ${tel(k.leerlingen, 'pupil')}`), k.wachten > 0 && maak('span', { class: 'telaat' }, `${tel(k.wachten, 'pupil')} waiting for you`)));
    inhoud.replaceChildren(
      maak('div', { class: 'werkkop' }, maak('div', {}, maak('h1', {}, 'My classes'), maak('p', {}, t('Make a class, invite your pupils and follow their work.', 'Maak een klas, nodig je leerlingen uit en volg hun werk.'))), maak('div', { class: 'knoppen' }, knop('Create class', 'knop', () => maakKlas()), link('lesmaker.html#nieuw', 'Create lesson', 'knop lijn'))),
      ...(nakijken.length ? [maak('section', { class: 'pakket donker' }, maak('div', {}, maak('h2', {}, `${tel(nakijken.length, 'piece')} of work to review`), maak('p', {}, t('Your pupils are waiting for your feedback.', 'Je leerlingen wachten op je feedback.'))), link('#na-te-kijken', 'Review', 'knop'))] : []),
      open.length ? maak('ul', { class: 'klaskaarten' }, open.map(kaart)) : maak('section', { class: 'kaart' }, leeg('You have no classes yet.', 'Je hebt nog geen klassen.', maak('div', { class: 'knoppen' }, knop('Create class', 'knop', () => maakKlas())))),
      ...(archief.length ? [maak('details', { class: 'kaart archief' }, maak('summary', {}, `Archived classes (${archief.length})`), maak('ul', { class: 'klaskaarten' }, archief.map(kaart)))] : []),
      maak('div', { class: 'onderregel' }, School.taalknop(ik), maak('a', { class: 'link', href: 'handleiding-klassen.html', lang: 'nl' }, icoon('uitleg'), 'Handleiding')));
  }

  const schooljaren = () => { const nu = new Date(), jaar = nu.getMonth() >= 6 ? nu.getFullYear() : nu.getFullYear() - 1; return [jaar - 1, jaar, jaar + 1].map((j) => `${j}-${j + 1}`); };
  function klasformulier(klas, tekst, bijKlaar) {
    const jaren = schooljaren();
    if (klas.schooljaar && !jaren.includes(klas.schooljaar)) jaren.unshift(klas.schooljaar);
    return formulier([
      veld('Class name', 'Naam van de klas', maak('input', { name: 'naam', maxlength: 60, required: true, autocomplete: 'off', value: klas.naam ?? '', placeholder: '2K' })),
      maak('div', { class: 'velden-rij' }, veld('School year', 'Schooljaar', kiezer(jaren.map((j) => [j, j]), klas.schooljaar ?? jaren[1], { name: 'schooljaar' })),
        veld('Usual level (you can change it per pupil)', 'Standaardniveau (per leerling te veranderen)', niveauKiezer(klas.niveau, { name: 'niveau' }))),
    ], tekst, bijKlaar);
  }
  function maakKlas() {
    if (location.hash === '#nieuw') history.replaceState(null, '', 'klassen.html');
    const vak = venster('Create class', klasformulier({}, 'Create class', async (gegevens) => { const { id } = await vraag('POST', '/api/klassen', gegevens); vak.close(); location.hash = `#klas/${id}/leerlingen`; }));
    vak.querySelector('input').focus();
  }


  // ==================== ÉÉN KLAS ====================

  const DELEN = [['lessen', 'Lessons'], ['leerlingen', 'Students'], ['groepen', 'Groups'], ['hulp', 'Extra help']];

  async function toonKlas(id, deel = 'lessen') {
    let klas = await vraag('GET', `/api/klassen/${id}`);
    const kop = maak('div', { class: 'werkkop' }), vak = maak('div', { class: 'klasdeel' }), melding = maak('div'), regel = maak('p', { class: 'bijgewerkt' });
    const tekenAlles = (nieuw) => {
      klas = nieuw;
      tekenOpnieuw(kop, [maak('div', {}, terugNaar('klassen.html', 'My classes'), maak('h1', {}, `${klas.naam} `, klas.niveau && maak('span', { class: 'niveau' }, klas.niveau)), maak('p', {}, `${klas.schooljaar} · ${tel(klas.leerlingen.length, 'pupil')}`)),
        klas.gearchiveerd ? maak('div', { class: 'knoppen' }, knop('Restore class', 'knop', async () => { await vraag('POST', `/api/klassen/${id}/archief`, { aan: false }); await route(); }, { 'data-sleutel': 'terug' }))
          : maak('div', { class: 'knoppen' }, knop('Invite students', 'knop', () => nodigUit(klas), { 'data-sleutel': 'nodig' }), link('lesmaker.html', 'Assign a lesson', 'knop lijn'), knop('Class settings', 'knop lijn', () => instellingen(klas), { 'data-sleutel': 'instellingen' }))]);
      tekenOpnieuw(melding, [klas.gearchiveerd && maak('p', { class: 'waarschuwing' }, t('This class is archived. Pupils cannot open the lessons. All work is still here.', 'Deze klas staat in het archief. Leerlingen kunnen de lessen niet openen. Al het werk is er nog.')),
        klas.wachten.length > 0 && maak('section', { class: 'kaart wachtkaart' }, maak('div', { class: 'kaartkop' }, maak('div', {}, maak('h2', {}, `${tel(klas.wachten.length, 'pupil')} want${klas.wachten.length === 1 ? 's' : ''} to join`), maak('p', { class: 'zacht' }, t('Do you know this pupil? Then let them in. Until then they see nothing of the class.', 'Ken je deze leerling? Laat de leerling dan toe. Tot die tijd ziet die niets van de klas.'))),
          klas.wachten.length > 1 && knop('Let everyone in', 'knop', async () => { for (const l of klas.wachten) await lid(l, 'toelaten', false); await ververs(); }, { 'data-sleutel': 'allen' })),
        maak('ul', { class: 'wachtlijst' }, klas.wachten.map((l) => maak('li', {}, maak('div', {}, maak('b', {}, l.naam), maak('span', { class: 'zacht' }, l.gebruikersnaam ?? 'school account')), maak('div', { class: 'knoppen' }, knop('Let in', 'knop', () => lid(l, 'toelaten'), { 'data-sleutel': `in-${l.id}`, 'aria-label': `Let in ${l.naam}` }), knop('Refuse', 'knop lijn', () => lid(l, 'afwijzen'), { 'data-sleutel': `uit-${l.id}`, 'aria-label': `Refuse ${l.naam}` })))))) ]);
      tekenOpnieuw(vak, { lessen: klasLessen, leerlingen: klasLeerlingen, groepen: klasGroepen, hulp: klasHulp }[deel]?.(klas, ververs) ?? klasLessen(klas));
    };
    const lid = async (l, actie, daarna = true) => { await vraag('POST', `/api/klassen/${id}/leden/${l.id}`, { actie }); if (daarna) await ververs(); };
    inhoud.replaceChildren(kop, melding, maak('div', { class: 'tabrij' }, maak('nav', { class: 'schakel tabs', 'aria-label': 'Class' }, DELEN.map(([naam, tekst]) => maak('a', { href: `#klas/${id}/${naam}`, 'aria-current': naam === deel && 'page' }, tekst))), regel), vak);
    const ververs = blijfBij(() => vraag('GET', `/api/klassen/${id}`), tekenAlles, regel);
    tekenAlles(klas);
  }

  function instellingen(klas) {
    const vak = venster('Class settings', [
      klasformulier(klas, 'Save', async (gegevens) => { await vraag('PUT', `/api/klassen/${klas.id}`, gegevens); vak.close(); await route(); }),
      maak('div', { class: 'randvak' }, maak('h3', {}, 'Archive class'), maak('p', {}, t('Pupils cannot open the lessons of this class any more. You keep all work and you can restore the class later.', 'Leerlingen kunnen de lessen van deze klas niet meer openen. Jij houdt al het werk en kunt de klas later terughalen.')),
        knop('Archive class', 'knop lijn', async () => { if (!(await zeker('Archive this class?', `${klas.naam} moves to your archive. Nothing is deleted.`, 'Archive class'))) return; await vraag('POST', `/api/klassen/${klas.id}/archief`, { aan: true }); vak.close(); location.hash = ''; await route(); })),
    ]);
  }

  // ---------- De lessen van de klas ----------

  const telrij = (aantallen) => maak('ul', { class: 'standen' }, Object.entries(aantallen).filter(([, n]) => n).map(([stand, n]) => maak('li', {}, maak('b', {}, `${n}`), ` ${STAND[stand][0].toLowerCase()}`)));

  function klasLessen(klas) {
    const zichtbaar = klas.lessen.filter((l) => !l.ingetrokken), weg = klas.lessen.filter((l) => l.ingetrokken);
    const rij = (les) => maak('li', { class: 'kaart leskaart-klas' }, maak('div', {}, maak('h2', {}, maak('a', { href: `#les/${les.id}`, 'data-sleutel': `les-${les.id}` }, les.titel)), maak('p', { class: 'zacht' }, tijdregel(les)), maak('p', { class: 'zacht' }, `For: ${les.voor.map((v) => (les.voor.length > 1 ? `${v.voor} (${v.naam})` : v.voor)).join(' · ')}`), les.gepland ? maak('p', {}, maak('b', {}, 'Scheduled. Pupils cannot see it yet.')) : telrij(les.aantallen)),
      maak('div', { class: 'knoppen' }, les.nakijken > 0 && link(`#les/${les.id}`, `Review ${les.nakijken}`, 'knop'), link(`#les/${les.id}`, 'Open', 'knop lijn')));
    return [
      zichtbaar.length ? maak('ul', { class: 'leslijst' }, zichtbaar.map(rij)) : maak('section', { class: 'kaart' }, leeg('There are no lessons for this class yet.', 'Er staan nog geen lessen klaar voor deze klas.', maak('div', { class: 'knoppen' }, link('lesmaker.html#nieuw', 'Create lesson', 'knop'), link('lesmaker.html', 'Choose one of my lessons', 'knop lijn')))),
      weg.length > 0 && maak('details', { class: 'kaart archief' }, maak('summary', {}, `Hidden lessons (${weg.length})`), maak('ul', { class: 'leslijst' }, weg.map(rij))),
    ];
  }

  // ---------- De leerlingen ----------

  function klasLeerlingen(klas, ververs) {
    const actie = async (l, inhoudVan) => { await vraag('POST', `/api/klassen/${klas.id}/leden/${l.id}`, inhoudVan); await ververs(); };
    return maak('section', { class: 'kaart' },
      maak('div', { class: 'kaartkop' }, maak('h2', {}, 'Students'), !klas.gearchiveerd && knop('Add pupils without a school account', 'knop lijn', () => voegToe(klas, ververs), { 'data-sleutel': 'voegtoe' })),
      klas.leerlingen.length ? maak('div', { class: 'tabelvak' }, maak('table', {}, maak('thead', {}, maak('tr', {}, ['Name', 'Signs in with', 'Level', 'Manage'].map((k) => maak('th', { scope: 'col' }, k)))), maak('tbody', {}, klas.leerlingen.map((l) => {
        const niveau = niveauKiezer(l.niveau ?? '', { 'aria-label': `Level of ${l.naam}`, 'data-sleutel': `niveau-${l.id}` });
        niveau.options[0].textContent = klas.niveau ? `Class level (${klas.niveau})` : 'No level';
        niveau.addEventListener('change', () => actie(l, { actie: 'niveau', niveau: niveau.value }).then(() => briefje(`The level of ${l.naam} is saved.`)).catch(toonFout));
        return maak('tr', {}, maak('td', { 'data-kop': 'Name' }, maak('b', {}, l.naam)), maak('td', { 'data-kop': 'Signs in with' }, l.microsoft ? 'School account' : l.gebruikersnaam, !l.actief && maak('span', { class: 'telaat blok' }, 'Has not used the code yet')), maak('td', { 'data-kop': 'Level' }, niveau),
          maak('td', { 'data-kop': 'Manage' }, maak('div', { class: 'acties' },
            !l.microsoft && knop('New code', 'link', () => nieuweCode(l), { 'data-sleutel': `code-${l.id}`, 'aria-label': `New code for ${l.naam}` }),
            knop('Remove', 'link', async () => { if (await zeker(`Remove ${l.naam} from this class?`, t('This pupil cannot open the lessons of this class any more. The work stays saved. An old invitation does not let the pupil back in.', 'Deze leerling kan de lessen van deze klas niet meer openen. Het werk blijft bewaard. Met een oude uitnodiging komt de leerling niet terug.'), 'Remove')) await actie(l, { actie: 'verwijderen' }); }, { 'data-sleutel': `weg-${l.id}`, 'aria-label': `Remove ${l.naam}` }))));
      })))) : leeg('There are no pupils in this class yet. Invite them, or add them by name.', 'Er zitten nog geen leerlingen in deze klas. Nodig ze uit, of voeg ze toe met hun naam.'));
  }


  function voegToe(klas, ververs) {
    const vak = venster('Add pupils', [
      maak('p', {}, t('Only do this if your pupils have no school account. English Hub makes a username and a personal code for each pupil.', 'Doe dit alleen als je leerlingen geen schoolaccount hebben. English Hub maakt voor elke leerling een gebruikersnaam en een persoonlijke code.')),
      formulier([veld('Names, one on each line', 'Namen, op elke regel één', maak('textarea', { name: 'namen', rows: 8, autocomplete: 'off', spellcheck: 'false' }), t('A first name with an initial is enough. Do not type e-mail addresses.', 'Een voornaam met een letter is genoeg. Typ geen e-mailadressen.'))], 'Make accounts', async ({ namen }) => {
        const { leerlingen } = await vraag('POST', `/api/klassen/${klas.id}/leerlingen`, { namen: namen.split('\n') });
        vak.close();
        venster(`${tel(leerlingen.length, 'account')} ready`, codelijst(leerlingen), { breed: true }).classList.add('printvenster');
        await ververs();
      })]);
    vak.querySelector('textarea').focus();
  }

  async function nieuweCode(l) {
    if (!(await zeker(`Make a new code for ${l.naam}?`, t('The old password and old codes stop working. The pupil makes a new password. All work stays in the same account.', 'Het oude wachtwoord en oude codes werken dan niet meer. De leerling maakt een nieuw wachtwoord. Al het werk blijft in hetzelfde account.'), 'Make a new code'))) return;
    const uit = await vraag('POST', `/api/leerlingen/${l.id}/code`);
    venster(`New code for ${l.naam}`, codelijst([uit])).classList.add('printvenster');
  }

  // ---------- Groepen ----------

  function klasGroepen(klas, ververs) {
    const namen = Object.fromEntries(klas.leerlingen.map((l) => [l.id, l.naam]));
    const bewerk = (groep = { naam: '', leden: [] }) => {
      const vak = venster(groep.id ? 'Change group' : 'New group', formulier([
        veld('Group name', 'Naam van de groep', maak('input', { name: 'naam', maxlength: 60, autocomplete: 'off', value: groep.naam, placeholder: 'With writing frame' })),
        maak('fieldset', { class: 'groepje' }, maak('legend', {}, t('Pupils', 'Leerlingen')), klas.leerlingen.map((l) => vink(l.naam, null, { value: l.id, 'data-lid': true, checked: groep.leden.includes(l.id) }))),
      ], 'Save group', async ({ naam }, form) => {
        const leden = [...form.querySelectorAll('[data-lid]:checked')].map((v) => v.value);
        await vraag(groep.id ? 'PUT' : 'POST', `/api/klassen/${klas.id}/groepen${groep.id ? `/${groep.id}` : ''}`, { naam, leden });
        vak.close();
        await ververs();
      }));
      vak.querySelector('input').focus();
    };
    return maak('section', { class: 'kaart' }, maak('div', { class: 'kaartkop' }, maak('div', {}, maak('h2', {}, 'Groups'), maak('p', { class: 'zacht' }, t('Use a group to give a part of the class another variant of a lesson. Pupils do not see the name of the group.', 'Gebruik een groep om een deel van de klas een andere variant van een les te geven. Leerlingen zien de naam van de groep niet.'))), klas.leerlingen.length > 0 && !klas.gearchiveerd && knop('New group', 'knop', () => bewerk(), { 'data-sleutel': 'nieuwegroep' })),
      klas.groepen.length ? maak('ul', { class: 'groepenlijst' }, klas.groepen.map((g) => maak('li', {}, maak('div', {}, maak('b', {}, g.naam), maak('span', { class: 'zacht' }, g.leden.length ? g.leden.map((id) => namen[id]).join(', ') : 'No pupils')), maak('div', { class: 'acties' }, knop('Change', 'link', () => bewerk(g), { 'data-sleutel': `groep-${g.id}`, 'aria-label': `Change ${g.naam}` }),
        knop('Delete', 'link', async () => { if (await zeker(`Delete the group “${g.naam}”?`, t('Lessons that you already published do not change.', 'Lessen die je al hebt klaargezet, veranderen niet.'), 'Delete group')) { await vraag('DELETE', `/api/klassen/${klas.id}/groepen/${g.id}`); await ververs(); } }, { 'data-sleutel': `wis-${g.id}`, 'aria-label': `Delete ${g.naam}` })))))
        : leeg('There are no groups yet.', 'Er zijn nog geen groepen.'));
  }

  // ---------- Waar kan de klas extra uitleg gebruiken? ----------

  function inzichtLijst(inzicht) {
    if (!inzicht.length) return leeg('There is no reviewed work yet. When pupils hand in, you see here which goals are difficult.', 'Er is nog geen nagekeken werk. Als leerlingen inleveren, zie je hier welke doelen lastig zijn.');
    return maak('ul', { class: 'inzicht' }, inzicht.map((d) => {
      const deel = d.goed / d.totaal;
      return maak('li', {}, maak('div', { class: 'inzichtkop' }, maak('b', {}, d.doel), maak('span', { class: 'zacht' }, `${d.vaardigheid} · ${d.niveau}`), deel < 0.6 && d.leerlingen > 1 && maak('span', { class: 'aandacht' }, 'Explain again')),
        maak('span', { class: 'vulbalk', role: 'presentation' }, maak('span', { style: `width: ${Math.round(deel * 100)}%` })),
        maak('p', { class: 'zacht' }, `${d.goed} of ${d.totaal} ${d.soort === 'schrijven' ? 'rubric points' : 'checked answers right'} (${Math.round(deel * 100)}%), from ${tel(d.leerlingen, 'pupil')}. ${d.moeite ? `${tel(d.moeite, 'pupil')} had less than 60%.` : 'Everyone had 60% or more.'}`));
    }));
  }
  const klasHulp = (klas) => maak('section', { class: 'kaart' }, maak('h2', {}, 'Where can the class use extra help?'), maak('p', { class: 'zacht' }, t('The most difficult goals are at the top. We count only the newest reviewed work of each pupil. With few answers, this says little.', 'De lastigste doelen staan bovenaan. We tellen alleen het nieuwste nagekeken werk van elke leerling. Bij weinig antwoorden zegt dit niet veel.')), inzichtLijst(klas.inzicht));


  // ==================== UITNODIGEN ====================

  const MINUTEN = [[15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [1440, '1 day']];

  function nodigUit(klas) {
    const vak = maak('div', { class: 'uitnodigen' });
    const teken = (uitnodiging) => {
      const duur = kiezer(MINUTEN, 30, { 'aria-label': 'How long does the invitation work?' });
      const nieuw = knop(uitnodiging ? 'Make a new invitation' : 'Make an invitation', uitnodiging ? 'knop lijn' : 'knop', async () => {
        if (uitnodiging && !(await zeker('Make a new invitation?', t('The link, QR code and class code that you have now stop working.', 'De link, de QR-code en de klascode die je nu hebt, werken dan niet meer.'), 'Make a new invitation'))) return;
        teken(await vraag('POST', `/api/klassen/${klas.id}/uitnodiging`, { minuten: Number(duur.value) }));
      });
      vak.replaceChildren(...[
        !uitnodiging && maak('p', {}, t('Pupils join with a QR code, a link or a short code. You let every pupil in yourself.', 'Leerlingen doen mee met een QR-code, een link of een korte code. Jij laat elke leerling zelf toe.')),
        uitnodiging && maak('div', { class: 'uitnodiging' }, QR.maakTekening(uitnodiging.link, `QR code to join ${klas.naam}`),
          maak('div', {}, maak('p', { class: 'zacht' }, 'Class code'), maak('p', { class: 'klascode' }, uitnodiging.code), maak('p', { class: 'zacht' }, `Type this on ${location.host}/meedoen.html`),
            maak('p', { class: 'linkvak' }, uitnodiging.link), maak('p', {}, maak('b', {}, `Works until ${wanneer(uitnodiging.verloopt)}.`)))),
        uitnodiging && ['127.0.0.1', 'localhost'].includes(location.hostname) && maak('p', { class: 'waarschuwing', lang: 'nl' }, 'Let op: dit is de testomgeving. De link en de QR-code werken nu alleen op deze computer, en dus niet op een telefoon.'),
        uitnodiging && maak('div', { class: 'knoppen' }, knop([icoon('scherm'), 'Show on the board'], 'knop', () => projecteer(klas, uitnodiging)), knop([icoon('link'), 'Copy link'], 'knop lijn', async () => { try { await navigator.clipboard.writeText(uitnodiging.link); briefje('The link is copied. Paste it in Teams or itslearning.', 'De link is gekopieerd. Plak hem in Teams of itslearning.'); } catch { briefje('Copying does not work here. Select the link and copy it yourself.', 'Kopiëren lukt hier niet. Selecteer de link en kopieer hem zelf.'); } }),
          knop('Close invitation', 'knop lijn', async () => { await vraag('DELETE', `/api/klassen/${klas.id}/uitnodiging`); briefje('The invitation is closed. Pupils in the class stay in the class.', 'De uitnodiging is gesloten. Leerlingen in de klas blijven in de klas.'); teken(null); })),
        maak('div', { class: 'nieuweuitnodiging' }, maak('label', { class: 'veld' }, maak('span', {}, t('How long does the invitation work?', 'Hoe lang werkt de uitnodiging?')), duur), nieuw),
        maak('p', { class: 'zacht' }, t('There are no names or passwords in the QR code or the link.', 'In de QR-code en de link staan geen namen of wachtwoorden.')),
      ].filter(Boolean));
    };
    teken(klas.uitnodiging && klas.uitnodiging.verloopt > Date.now() ? klas.uitnodiging : null);
    venster(`Invite students to ${klas.naam}`, vak, { breed: true, bijSluiten: () => bijZichtbaar?.() });
  }

  // Voor het digibord: alleen de naam van de klas, de QR-code en de code. Geen namen of resultaten van leerlingen.
  function projecteer(klas, uitnodiging) {
    const dicht = maak('button', { type: 'button', class: 'knop lijn' }, 'Close');
    const vak = maak('dialog', { class: 'projectie', 'aria-label': 'Invitation for the board' }, maak('div', { class: 'projectievlak' }, QR.maakTekening(uitnodiging.link, `QR code to join ${klas.naam}`),
      maak('div', { class: 'projectietekst' }, maak('p', { class: 'projectieklas' }, 'Join ', maak('b', {}, klas.naam)),
        maak('ol', {}, maak('li', {}, 'Scan the QR code. No phone? Go to ', maak('b', {}, `${location.host}/meedoen.html`)), maak('li', {}, 'Sign in with your own account.'), maak('li', {}, 'Type this code if you are asked:', maak('b', { class: 'klascode' }, uitnodiging.code)), maak('li', {}, 'Click “Join class”.')),
        maak('p', { class: 'projectietijd' }, `This invitation works until ${uur(uitnodiging.verloopt)}.`), maak('div', { class: 'knoppen' }, dicht))));
    dicht.addEventListener('click', () => vak.close());
    vak.addEventListener('close', () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); vak.remove(); });
    document.body.append(vak);
    vak.showModal();
    vak.requestFullscreen?.().catch(() => {});   // lukt een volledig scherm niet, dan vult het venster de hele pagina
  }


  // ==================== ÉÉN LES: WIE IS WAAR? ====================

  const voortgang = (d) => (d.stand === 'start' ? 'Not started' : d.stand === 'bezig' || d.stand === 'verbeteren' ? School.plaats({ ...d }) : School.standTekst(d));
  // Aan welk onderdeel werkt de leerling nu, of waar is die het laatst geweest?
  const huidig = (l) => l.delen.filter((d) => ['bezig', 'verbeteren'].includes(d.stand)).sort((a, b) => (b.opgeslagen ?? 0) - (a.opgeslagen ?? 0))[0];
  const punten = (u) => (u?.score === null || !u ? null : `${u.score} of ${u.max}`);

  async function toonLes(id) {
    let les = await vraag('GET', `/api/uitgaven/${id}`);
    const kies = { stand: '', zoek: '', variant: '' };
    const kop = maak('div', { class: 'werkkop' }), telvak = maak('div'), lijst = maak('div'), hulp = maak('div'), regel = maak('p', { class: 'bijgewerkt' }), gevonden = maak('p', { class: 'zacht', role: 'status' });
    const zoek = maak('input', { type: 'search', placeholder: 'Search a pupil', autocomplete: 'off', spellcheck: 'false' });
    zoek.addEventListener('input', () => { kies.zoek = zoek.value.trim().toLowerCase(); tekenLijst(); });
    const variant = les.varianten.length > 1 && kiezer([['', 'All variants'], ...les.varianten.map((v) => [v.id, v.naam])], '', { 'aria-label': 'Variant' });
    variant && variant.addEventListener('change', () => { kies.variant = variant.value; tekenLijst(); });

    function tekenKop() {
      const vrij = les.leerlingen.some((l) => l.delen.some((d) => d.soort === 'vragen' && d.nakijken.length));
      tekenOpnieuw(kop, [maak('div', {}, terugNaar(`#klas/${les.klas.id}`, les.klas.naam), maak('h1', {}, les.titel), maak('p', {}, les.toets && 'Test · ', tijdregel(les)), les.ingetrokken && maak('p', { class: 'telaat' }, 'Hidden: pupils cannot see this lesson.')),
        maak('div', { class: 'knoppen' }, vrij && knop('Release results', 'knop', async () => { if (await zeker('Release the results?', t('Pupils who handed in their answers can then see their result.', 'Leerlingen die hun antwoorden hebben ingeleverd, kunnen dan hun uitslag zien.'), 'Release results')) { const { aantal } = await vraag('POST', `/api/uitgaven/${id}/vrijgeven`); briefje(`${tel(aantal, 'result')} released.`); await ververs(); } }, { 'data-sleutel': 'vrij' }),
          knop('Dates', 'knop lijn', () => wijzigDatums(les, ververs), { 'data-sleutel': 'datums' }), knop('See the lesson', 'knop lijn', () => toonOnderdelen(les), { 'data-sleutel': 'delen' }),
          knop(les.ingetrokken ? 'Show again' : 'Hide lesson', 'knop lijn', async () => {
            if (!les.ingetrokken && !(await zeker('Hide this lesson?', t('Pupils do not see it any more. Their work stays saved, and you can show the lesson again.', 'Leerlingen zien de les niet meer. Hun werk blijft bewaard, en je kunt de les weer laten zien.'), 'Hide lesson'))) return;
            await vraag('PUT', `/api/uitgaven/${id}`, { ingetrokken: !les.ingetrokken }); await ververs();
          }, { 'data-sleutel': 'verberg' }))]);
    }
    // De aantallen zijn ook knoppen: klik erop om alleen die leerlingen te zien
    function tekenTel() {
      const keuzes = [['', 'All pupils', les.leerlingen.length], ...Object.entries(les.aantallen).map(([s, n]) => [s, STAND[s][0], n]), ['nakijken', 'To review', les.nakijken]];
      tekenOpnieuw(telvak, maak('div', { class: 'telknoppen', role: 'group', 'aria-label': 'Show pupils' }, keuzes.map(([stand, naam, n]) => maak('button', { type: 'button', 'aria-pressed': `${kies.stand === stand}`, 'data-sleutel': `tel-${stand}`, 'data-stand': stand, class: stand === 'nakijken' && n ? 'aandachtknop' : '' }, maak('b', {}, `${n}`), ' ', maak('span', {}, naam)))));
    }
    telvak.addEventListener('click', ({ target }) => { const k = target.closest('button'); if (!k) return; kies.stand = k.dataset.stand; tekenTel(); tekenLijst(); });

    function tekenLijst() {
      const rijen = les.leerlingen.filter((l) => (!kies.stand || (kies.stand === 'nakijken' ? l.delen.some((d) => d.nakijken.length) : l.stand === kies.stand)) && (!kies.zoek || l.naam.toLowerCase().includes(kies.zoek)) && (!kies.variant || l.variant.id === kies.variant));
      const tekst = `${rijen.length} of ${tel(les.leerlingen.length, 'pupil')}`;
      if (gevonden.textContent !== tekst) gevonden.textContent = tekst;
      const KOPPEN = ['Pupil', 'Status', 'Compulsory parts', 'Now', 'Last saved', 'Released result', 'Feedback', 'Action'];
      tekenOpnieuw(lijst, rijen.length ? maak('div', { class: 'tabelvak volgtabel' }, maak('table', {}, maak('thead', {}, maak('tr', {}, KOPPEN.map((k) => maak('th', { scope: 'col' }, k)))), maak('tbody', {}, rijen.map((l) => {
        const nu = huidig(l), nakijken = l.delen.flatMap((d) => d.nakijken);
        const uitslagen = l.delen.filter((d) => d.uitslag?.op && d.uitslag.score !== null);
        const feedback = nakijken.length ? `Awaiting feedback (${nakijken.length})` : l.delen.some((d) => d.stand === 'verbeteren') ? 'Returned' : l.delen.some((d) => d.uitslag?.op) ? 'Given' : '–';
        const vak = (n, ...kinderen) => maak('td', { 'data-kop': KOPPEN[n] }, kinderen);
        return maak('tr', {},
          vak(0, knop(l.naam, 'link naamknop', () => toonLeerling(les, l, ververs), { 'data-sleutel': `l-${l.id}` }), les.varianten.length > 1 && maak('span', { class: 'zacht blok' }, l.variant.naam)),
          vak(1, label(l.stand), l.telaat && maak('span', { class: 'telaat blok' }, 'Late')), vak(2, l.verplicht.totaal ? `${l.verplicht.klaar} of ${l.verplicht.totaal} submitted` : `Extra: ${l.extra.klaar} of ${l.extra.totaal}`),
          vak(3, nu ? [maak('span', { class: 'blok' }, nu.titel), maak('span', { class: 'zacht' }, nu.soort === 'vragen' ? `${nu.gedaan} of ${nu.aantal} answered` : voortgang(nu))] : '–'),
          vak(4, l.opgeslagen ? wanneer(l.opgeslagen) : '–'),
          vak(5, uitslagen.length ? uitslagen.map((d) => maak('span', { class: 'blok' }, l.delen.length > 1 && maak('span', { class: 'zacht' }, `${d.titel}: `), punten(d.uitslag), d.pogingen > 1 && maak('span', { class: 'zacht' }, ` (version ${d.uitslag.poging})`))) : '–'),
          vak(6, feedback), vak(7, nakijken.length ? link(`#nakijken/${nakijken[0]}`, 'Review', 'knop kleine') : knop('Details', 'knop lijn kleine', () => toonLeerling(les, l, ververs), { 'data-sleutel': `d-${l.id}`, 'aria-label': `Details of ${l.naam}` })));
      })))) : leeg(les.leerlingen.length ? 'No pupils match your choice.' : 'There are no pupils for this lesson yet.', les.leerlingen.length ? 'Er zijn geen leerlingen die hierbij passen.' : 'Er zijn nog geen leerlingen voor deze les.'));
      for (const a of lijst.querySelectorAll('a.kleine')) a.dataset.sleutel = a.getAttribute('href');
    }
    const tekenAlles = (nieuw) => { les = nieuw; tekenKop(); tekenTel(); tekenLijst(); tekenOpnieuw(hulp, maak('section', { class: 'kaart' }, maak('h2', {}, 'Where can the class use extra help?'), inzichtLijst(les.inzicht))); };
    inhoud.replaceChildren(kop, telvak, maak('section', { class: 'kaart' }, maak('div', { class: 'filterrij' }, maak('label', { class: 'zoek' }, maak('span', { class: 'verborgen' }, 'Search a pupil'), icoon('zoek'), zoek), variant, regel), gevonden, lijst,
      maak('p', { class: 'zacht' }, t('You see how far a pupil is, not what is in a draft. You can read a text after it is handed in, or when the pupil shares it.', 'Je ziet hoe ver een leerling is, maar niet wat er in een concept staat. Je leest een tekst pas na het inleveren, of als de leerling hem deelt.'))), hulp);
    const ververs = blijfBij(() => vraag('GET', `/api/uitgaven/${id}`), tekenAlles, regel);
    tekenAlles(les);
  }

  const tijdveld = (en, nl, naam, waarde, uitleg) => veld(en, nl, maak('input', { type: 'datetime-local', name: naam, value: waarde ?? '', autocomplete: 'off' }), uitleg);
  const zoneregel = () => maak('p', { class: 'zacht' }, `All times are school time (${ik.tijdzone}).`);

  function wijzigDatums(les, ververs) {
    const vak = venster('Dates of this lesson', formulier([
      les.gepland && tijdveld('Start', 'Begin', 'start', les.lokaal.start),
      tijdveld('Due date (optional)', 'Streefdatum (niet verplicht)', 'streef', les.lokaal.streef, t('After this time, work is marked as late. Pupils can still hand in.', 'Na deze tijd staat er “Late” bij het werk. Inleveren kan nog wel.')),
      tijdveld('Closing time (optional)', 'Sluiten (niet verplicht)', 'sluit', les.lokaal.sluit, t('After this time, pupils can only read their work. Nothing is deleted.', 'Na deze tijd kunnen leerlingen hun werk alleen nog lezen. Er wordt niets verwijderd.')), zoneregel(),
    ].filter(Boolean), 'Save dates', async (gegevens) => { await vraag('PUT', `/api/uitgaven/${les.id}`, gegevens); vak.close(); briefje('The dates are saved.', 'De datums zijn opgeslagen.'); await ververs(); }));
  }

  const toonOnderdelen = (les) => venster(les.titel, [les.leerdoel && maak('p', {}, maak('b', {}, 'Goal: '), les.leerdoel), les.instructie && maak('p', { class: 'opmerking' }, les.instructie),
    ...les.varianten.map((v) => maak('div', {}, maak('h3', {}, `${v.naam}${v.voor ? ` · ${v.voor}` : ''}`), maak('ul', { class: 'groepenlijst' }, v.delen.map((d) => maak('li', {}, maak('div', {}, maak('b', {}, `${d.titel} · ${d.niveau}`), maak('span', { class: 'zacht' }, `${d.ondertitel} · ${d.verplicht ? 'compulsory' : 'optional'}`)), maak('a', { class: 'link', href: `speler.html#voorbeeld/materiaal/${d.materiaalId}`, target: '_blank' }, 'Pupil view')))))),
    maak('p', { class: 'zacht' }, t('This is the version your pupils work with. It does not change when you change your own lesson.', 'Met deze versie werken je leerlingen. Die verandert niet als je je eigen les verandert.'))].filter(Boolean), { breed: true });

  // Alles over één leerling bij deze les
  function toonLeerling(les, l, ververs) {
    const { tijden } = l;
    const vak = venster(l.naam, [
      maak('p', {}, label(l.stand), ` ${l.verplicht.klaar} of ${l.verplicht.totaal} compulsory parts handed in${les.varianten.length > 1 ? ` · ${l.variant.naam}` : ''}`),
      (tijden.streef || tijden.sluit) && maak('p', { class: 'zacht' }, `${[tijden.streef && `Due ${wanneer(tijden.streef)}`, tijden.sluit && `closes ${wanneer(tijden.sluit)}`].filter(Boolean).join(' · ')}${tijden.verlengd ? ' · with extra time' : ''}`),
      maak('ul', { class: 'groepenlijst' }, l.delen.map((d) => maak('li', {}, maak('div', {}, maak('b', {}, `${d.titel}${d.verplicht ? '' : ' (optional)'}`), maak('span', {}, voortgang(d), d.gedaan && ['bezig', 'verbeteren'].includes(d.stand) && d.soort === 'vragen' ? ` · ${d.gedaan} of ${d.aantal} answered` : ''),
        d.opgeslagen && maak('span', { class: 'zacht' }, d.ingeleverd ? `Handed in ${wanneer(d.ingeleverd)}${d.telaat ? ' · late' : ''}` : `Saved ${wanneer(d.opgeslagen)}`), punten(d.uitslag) && maak('span', {}, `Score: ${punten(d.uitslag)} (version ${d.uitslag.poging})${d.uitslag.op ? '' : ' · not released'}`)),
      maak('div', { class: 'acties' },
        d.nakijken.length > 0 && maak('a', { class: 'link', href: `#nakijken/${d.nakijken[0]}` }, 'Review'), !d.nakijken.length && d.uitslag && maak('a', { class: 'link', href: `#nakijken/${d.uitslag.pogingId}` }, 'Open work'),
        d.gedeeld && !d.ingeleverd && maak('a', { class: 'link', href: `#nakijken/${d.pogingId}` }, 'Read shared draft'),
        ['klaar', 'wacht'].includes(d.stand) && knop('New attempt', 'link', async () => { if (!(await zeker(`Give ${l.naam} a new attempt?`, t('The pupil starts again with an empty version. The old work stays saved.', 'De leerling begint opnieuw met een lege versie. Het oude werk blijft bewaard.'), 'Give a new attempt'))) return; await vraag('POST', `/api/uitgaven/${les.id}/poging`, { leerlingId: l.id, onderdeelId: d.id }); vak.close(); briefje(`${l.naam} can start again.`); await ververs(); }))))),
      maak('div', { class: 'knoppen' }, knop('Give extra time', 'knop lijn', () => { vak.close(); verleng(les, l, ververs); }), maak('a', { class: 'knop lijn', href: `lesmaker.html#nieuw/${les.klas.id}/${l.id}` }, 'Prepare a follow-up lesson')),
    ].filter(Boolean), { breed: true });
    vak.addEventListener('click', ({ target }) => { if (target.closest('a[href^="#"]')) vak.close(); });
  }

  function verleng(les, l, ververs) {
    const vak = venster(`Extra time for ${l.naam}`, formulier([
      tijdveld('New due date', 'Nieuwe streefdatum', 'streef', les.lokaal.streef), tijdveld('New closing time', 'Nieuwe tijd van sluiten', 'sluit', les.lokaal.sluit, t('Leave this empty to keep the lesson open for this pupil.', 'Laat dit leeg om de les voor deze leerling open te houden.')), zoneregel(),
    ], 'Save extra time', async (gegevens) => { await vraag('POST', `/api/uitgaven/${les.id}/verlenging`, { leerlingId: l.id, ...gegevens }); vak.close(); briefje(`${l.naam} has extra time.`, 'De extra tijd is opgeslagen.'); await ververs(); }));
  }


  // ==================== NAKIJKEN ====================

  async function toonLijst() {
    const { nakijken } = await vraag('GET', '/api/klassen');
    inhoud.replaceChildren(maak('div', { class: 'werkkop' }, maak('div', {}, terugNaar('klassen.html', 'My classes'), maak('h1', {}, 'To review'), maak('p', {}, t('The oldest work is at the top.', 'Het oudste werk staat bovenaan.')))),
      maak('section', { class: 'kaart' }, nakijken.length ? maak('ul', { class: 'groepenlijst' }, nakijken.map((n) => maak('li', {}, maak('div', {}, maak('b', {}, `${n.leerling} · ${n.titel}`), maak('span', { class: 'zacht' }, `${n.klas} · ${n.les} · handed in ${wanneer(n.ingeleverd)}${n.poging > 1 ? ` · version ${n.poging}` : ''}${n.soort === 'vragen' ? ' · marked by the computer, not released yet' : ''}`)), maak('a', { class: 'knop', href: `#nakijken/${n.id}` }, n.begonnen && n.soort === 'schrijven' ? 'Go on' : 'Review', maak('span', { class: 'verborgen' }, ` ${n.leerling}`)))))
        : leeg('You have reviewed everything.', 'Je hebt alles nagekeken.')));
  }

  async function toonNakijken(id) {
    const { poging, leerling, les, materiaal, werk, beoordeling: b, versies, volgende } = await vraag('GET', `/api/nakijken/${id}`);
    const { inhoud: m } = materiaal;
    const schrijven = materiaal.soort === 'schrijven', ingeleverd = poging.status === 'ingeleverd';
    const nieuwer = versies.some((v) => v.nummer > poging.nummer);
    const kop = maak('div', { class: 'werkkop' }, maak('div', {}, terugNaar(`#les/${les.uitgaveId}`, `${les.klas} · ${les.titel}`), maak('h1', {}, `${leerling.naam} · ${materiaal.titel}`),
      maak('p', {}, [materiaal.niveau, materiaal.ondertitel, ingeleverd ? `handed in ${wanneer(poging.ingeleverd)}${les.streef && poging.ingeleverd > les.streef ? ' (late)' : ''}` : 'not handed in yet', versies.length > 1 && `version ${poging.nummer} of ${versies.length}`].filter(Boolean).join(' · '))),
    versies.length > 1 && maak('nav', { class: 'schakel', 'aria-label': 'Versions' }, versies.map((v) => maak('a', { href: `#nakijken/${v.id}`, 'aria-current': v.id === poging.id && 'page' }, `Version ${v.nummer}`))));

    if (!werk) {
      return inhoud.replaceChildren(kop, maak('section', { class: 'kaart' }, maak('h2', {}, 'This draft is private'), maak('p', {}, t('You can read it when the pupil hands in, or when the pupil shares the draft with you.', 'Je kunt het lezen als de leerling inlevert, of als de leerling het concept met je deelt.')),
        maak('p', {}, maak('b', {}, schrijven ? `${tel(poging.gedaan, 'word')} so far` : `${poging.gedaan} of ${materiaal.aantal} answered`), poging.opgeslagen && ` · saved ${wanneer(poging.opgeslagen)}`)));
    }

    const werkkant = maak('div', { class: 'nakijkwerk' },
      schrijven ? maak('section', { class: 'kaart' }, maak('h2', {}, ingeleverd ? 'Text of the pupil' : 'Shared draft'), maak('p', { class: 'zacht' }, `${tel(Briefcontrole.telWoorden(werk.tekst), 'word')}${m.woorden ? ` (task: ${m.woorden[0]}–${m.woorden[1]})` : ''}`), Weergave.maakTekstvel(werk, m)) : Weergave.maakUitslaglijst(m, b?.uitslag ?? {}, { docent: true }),
      schrijven && maak('details', { class: 'kaart' }, maak('summary', {}, 'The task'), Weergave.maakOpdracht(m, { kopjes: 'h3' })),
      schrijven && materiaal.model && maak('details', { class: 'kaart' }, maak('summary', {}, 'Example text'), maakBrief(materiaal.model)),
      materiaal.docent?.verwacht && maak('details', { class: 'kaart' }, maak('summary', {}, 'What to look for'), maak('ul', { class: 'punten', lang: 'nl' }, [...materiaal.docent.verwacht, ...(materiaal.docent.misvattingen ?? [])].map((regel) => maak('li', {}, regel)))));
    if (!ingeleverd) return inhoud.replaceChildren(kop, maak('p', { class: 'waarschuwing' }, t('The pupil shares this draft with you. It is not handed in yet, so you cannot give a mark.', 'De leerling deelt dit concept met je. Het is nog niet ingeleverd, dus je kunt nog niet beoordelen.')), werkkant);

    // Het formulier voor de feedback
    let gewijzigd = false;
    const vrij = Boolean(b?.vrijgegeven);
    const rubric = { ...(b?.rubric ?? {}) };
    const anders = () => { gewijzigd = true; };
    const opmerking = maak('textarea', { rows: 6, maxlength: 4000, lang: 'en', spellcheck: 'true', autocomplete: 'off' }), stap = maak('textarea', { rows: 3, maxlength: 500, lang: 'en', spellcheck: 'true', autocomplete: 'off' });
    opmerking.value = b?.opmerking ?? ''; stap.value = b?.volgendeStap ?? '';
    for (const v of [opmerking, stap]) v.addEventListener('input', anders);
    const totaal = maak('p', { class: 'totaal', role: 'status' });
    const telOp = () => { if (!m.rubric) return; const n = Object.keys(rubric).length; totaal.replaceChildren(maak('b', {}, n === m.rubric.criteria.length ? `Total: ${Object.values(rubric).reduce((x, y) => x + y, 0)} of ${m.rubric.max}` : `${n} of ${m.rubric.criteria.length} chosen`), n < m.rubric.criteria.length ? maak('span', { class: 'zacht' }, ' · no score until everything is chosen') : ''); };
    const tabel = schrijven && m.rubric && maakRubric(m.rubric, { taal: ik.nl ? 'nl' : 'en', bijKeuze: (c, p) => { rubric[c] = p; anders(); telOp(); } });
    if (tabel) for (const [c, p] of Object.entries(rubric)) { const rondje = tabel.querySelector(`[name="rubric-${c}"][value="${p}"]`); if (rondje) rondje.checked = true; }
    telOp();
    const stuur = async (actie) => { await vraag('POST', `/api/nakijken/${id}`, { actie, opmerking: opmerking.value, volgendeStap: stap.value, rubric }); gewijzigd = false; };
    const verder = async (en, nl) => { verlaat = null; briefje(en, nl); if (volgende && !vrij) location.hash = `#nakijken/${volgende}`; else location.hash = `#les/${les.uitgaveId}`; };
    const terugGegeven = b?.actie === 'verbeter' && vrij;
    const formuliervak = maak('section', { class: 'kaart nakijkvak' }, maak('h2', {}, 'Your feedback'),
      vrij && maak('p', { class: 'zacht' }, `${terugGegeven ? 'Returned' : 'Published'} ${wanneer(b.vrijgegeven)}. You can still correct your feedback.`),
      !schrijven && b && maak('p', { class: 'totaal' }, maak('b', {}, `Score: ${b.score} of ${b.max}`), maak('span', { class: 'zacht' }, ' · marked by the computer')),
      tabel, totaal,
      veld('Comment for the pupil', 'Opmerking voor de leerling', opmerking), veld('Next step', 'Volgende stap', stap, t('One thing the pupil can do now.', 'Eén ding dat de leerling nu kan doen.')),
      maak('div', { class: 'knoppen' }, vrij ? knop('Save changes', 'knop', async () => { await stuur('bewaar'); briefje('Your changes are saved.', 'Je aanpassingen zijn opgeslagen.'); })
        : [knop('Publish feedback', 'knop', async () => { await stuur('publiceer'); await verder('Your feedback is published. The pupil can see it now.', 'Je feedback is gepubliceerd. De leerling kan hem nu zien.'); }), knop('Save for later', 'knop lijn', async () => { await stuur('bewaar'); briefje('Saved. The pupil cannot see it yet.', 'Bewaard. De leerling ziet het nog niet.'); })],
      !nieuwer && !terugGegeven && knop('Return for improvement', 'knop lijn', async () => {
        if (!opmerking.value.trim() && !stap.value.trim()) return briefje('Tell the pupil what to improve first.', 'Schrijf eerst op wat de leerling kan verbeteren.');
        if (!(await zeker('Return this work?', t('The pupil sees your feedback and gets a new version to work on. The handed-in version stays saved.', 'De leerling ziet je feedback en krijgt een nieuwe versie om in te werken. De ingeleverde versie blijft bewaard.'), 'Return for improvement'))) return;
        await stuur('terug'); await verder('The work is returned. The pupil can improve it now.', 'Het werk is teruggegeven. De leerling kan het nu verbeteren.');
      })));
    inhoud.replaceChildren(kop, maak('div', { class: 'nakijken' }, werkkant, formuliervak));
    if (schrijven) { const aivak = maak('div', { class: 'aivak' }); opmerking.closest('.veld').before(aivak); toonVoorstel(aivak, id, opmerking).catch(() => aivak.remove()); }

    // Ga je weg? Dan bewaren we je feedback, maar de leerling ziet hem nog niet
    verlaat = async () => { if (!gewijzigd) return; if (vrij) { if (!(await zeker('Leave without saving?', 'You changed your feedback, but did not save it.', 'Leave', 'Stay here'))) throw new Error('blijf'); } else await stuur('bewaar'); };
    dicht = () => gewijzigd;
  }
  // Een voorstel voor feedback. De docent leest het, past het aan en beslist. Er wordt nooit iets vanzelf verstuurd.
  // Hoort AI niet bij het pakket, of is de limiet bereikt? Dan staat hier waarom. Zelf feedback schrijven kan altijd.
  async function toonVoorstel(vak, id, opmerking) {
    const uit = maak('div', { role: 'status' });
    const zet = (stand) => {
      const [en, nl] = stand.mag ? [`You can ask for ${tel(stand.over, 'more suggestion')} in this period.`, `Je kunt in deze periode nog ${stand.over} keer een voorstel vragen.`] : [stand.en, stand.nl];
      vak.replaceChildren(maak('h3', {}, 'Suggestion by AI'), maak('p', { class: 'zacht' }, t(en, nl)), ...(stand.mag ? [maak('div', {}, vraagknop)] : []), uit);
    };
    const vraagknop = knop('Suggest feedback', 'knop lijn', async () => {
      try {
        const { voorstel, over, proef } = await vraag('POST', `/api/nakijken/${id}/ai`, { verzoekId: School.nieuwNummer() });
        zet({ mag: over === null || over > 0, over, en: 'The limit for this period has been reached. You can still write your own feedback.', nl: 'De limiet voor deze periode is bereikt. Je kunt gewoon zelf feedback schrijven.' });
        uit.replaceChildren(maak('div', { class: 'voorstel' }, voorstel), ...(proef ? [maak('p', { class: 'zacht' }, t('This is a test answer. No real AI was used, and nothing left this server.', 'Dit is een testantwoord. Er is geen echte AI gebruikt en er is niets verstuurd.'))] : []),
          knop('Use this text', 'knop lijn', () => { opmerking.value = [opmerking.value.trim(), voorstel].filter(Boolean).join('\n\n').slice(0, 4000); opmerking.dispatchEvent(new Event('input')); opmerking.focus(); briefje('Added to your comment. Read it and change it first.', 'Toegevoegd aan je opmerking. Lees het eerst en pas het aan.'); }));
      } catch (fout) { if (fout.status === 401) throw fout; uit.replaceChildren(maak('p', { class: 'foutmelding' }, t(fout.message, fout.nl))); }
    });
    zet(await vraag('GET', `/api/nakijken/${id}/ai`));
  }

  let dicht = null;
  window.addEventListener('beforeunload', (gebeurtenis) => { if (dicht?.()) gebeurtenis.preventDefault(); });
  window.addEventListener('school-wil-uit', (gebeurtenis) => { if (!dicht?.()) return; gebeurtenis.preventDefault(); verlaat().then(() => { dicht = null; return School.logUit(); }).catch(toonFout); });


  // ==================== START ====================

  School.start('docent', async (alles) => {
    ({ ik } = alles);
    let hash = location.hash;
    await route();
    window.addEventListener('hashchange', async () => {
      const nieuw = location.hash;
      if (nieuw === hash) return;
      try { await verlaat?.(); } catch (fout) { history.replaceState(null, '', hash || location.pathname); if (fout.message !== 'blijf') toonFout(fout); return; }
      verlaat = dicht = bijZichtbaar = null;
      hash = nieuw;
      for (const open of document.querySelectorAll('dialog[open]')) open.close();
      scrollTo(0, 0);
      try { await route(); inhoud.focus({ preventScroll: true }); } catch (fout) { if (fout.status === 401) return School.naarInloggen(); if (!(fout instanceof School.ServerFout)) console.error(fout); inhoud.replaceChildren(School.foutkaart(fout, 'klassen.html')); }
    });
  });
})();
