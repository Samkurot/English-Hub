'use strict';

// English Hub: lessen voorbereiden en klaarzetten (lesmaker.html).
//   lesmaker.html                      al je lessen
//   lesmaker.html#nieuw                een nieuwe les. Met /<klas>/<leerling> staat die leerling alvast gekozen.
//   lesmaker.html#les/<nummer>         een les veranderen. Met /klaarzetten opent meteen het venster "Assign".
//   lesmaker.html#toevoegen/<doel>     een oefening van een andere pagina in een les zetten (zie js/materiaalkiezer.js)

(() => {
  const { maak, icoon, t, knop, vraag, tel, wanneer, venster, zeker, veld, kiezer, vink, briefje, toonFout, nieuwNummer } = School;
  const inhoud = document.getElementById('inhoud');
  const NIVEAUS = ['A1', 'A2', 'B1', 'B2'];
  const MODULENAAM = { grammar: 'Grammar', worksheet: 'Worksheet', reading: 'Reading', text: 'Generated text', 'writing-practice': 'Writing practice', writing: 'Writing task', library: 'Library' };
  let ik, les = null, gewijzigd = false, voor = null;   // voor: de klas en leerling die alvast gekozen zijn

  const niveauKiezer = (gekozen, kenmerken) => kiezer([['', 'No level'], ...NIVEAUS.map((n) => [n, n])], gekozen, kenmerken);
  const link = (href, tekst, stijl = 'link') => maak('a', { class: stijl, href }, tekst);
  const terugNaar = (href, tekst) => maak('a', { class: 'link terug', href }, icoon('pijl'), tekst);
  const omvang = (m) => (m.soort === 'schrijven' ? 'writing' : tel(m.aantal, 'question'));
  const nieuweLes = () => ({ id: null, titel: '', instructie: '', leerdoel: '', niveau: null, revisie: 0, varianten: [{ id: nieuwNummer(), naam: 'Everyone', niveau: null, onderdelen: [] }], uitgaven: [] });
  const alsOnderdeel = (materiaal) => ({ id: nieuwNummer(), materiaalId: materiaal.id, verplicht: true, materiaal });

  const PAGINAS = {
    '': toonLessen,
    nieuw: async (klasId, leerlingId) => { voor = klasId ? { klasId, leerlingId } : null; les = nieuweLes(); toonLes(); },
    les: async (id, wat) => { les = await vraag('GET', `/api/lessen/${id}`); toonLes(); if (wat === 'klaarzetten') { history.replaceState(null, '', `#les/${id}`); await zetKlaar(); } },
    toevoegen: async (...doel) => { await toonToevoegen(doel.join('/')); },
  };
  async function route() {
    les = null; gewijzigd = false;
    const [soort, ...rest] = location.hash.slice(1).split('/');
    await (PAGINAS[soort] ?? toonLessen)(...rest);
    document.title = `${inhoud.querySelector('h1')?.textContent ?? 'My lessons'} - Teacher Hub`;
  }


  // ==================== AL JE LESSEN ====================

  async function toonLessen() {
    const { lessen } = await vraag('GET', '/api/lessen');
    const rij = (l) => maak('li', { class: 'kaart leskaart-klas' }, maak('div', {}, maak('h2', {}, link(`#les/${l.id}`, l.titel, ''), l.niveau && [' ', maak('span', { class: 'niveau' }, l.niveau)]), l.leerdoel && maak('p', {}, l.leerdoel),
      maak('p', { class: 'zacht' }, [tel(l.onderdelen, 'part'), l.varianten > 1 && tel(l.varianten, 'variant'), l.keren ? `assigned ${l.keren === 1 ? 'once' : `${l.keren} times`}` : 'draft, not assigned yet', `changed ${wanneer(l.gewijzigd)}`].filter(Boolean).join(' · '))),
    maak('div', { class: 'knoppen' }, l.onderdelen > 0 && link(`#les/${l.id}/klaarzetten`, 'Assign', 'knop'), link(`#les/${l.id}`, 'Edit', 'knop lijn'),
      knop('Copy', 'link', async () => { const { id } = await vraag('POST', `/api/lessen/${l.id}/kopie`); briefje('This is a copy. There are no pupils or results in it.', 'Dit is een kopie. Er zitten geen leerlingen of resultaten in.'); location.hash = `#les/${id}`; }, { 'aria-label': `Copy ${l.titel}` }),
      knop('Delete', 'link', async () => { if (await zeker(`Delete “${l.titel}”?`, t('The lesson disappears from this list. Lessons that you already assigned stay in your classes, with all work.', 'De les verdwijnt uit deze lijst. Lessen die je al hebt klaargezet, blijven in je klassen staan, met al het werk.'), 'Delete lesson')) { await vraag('DELETE', `/api/lessen/${l.id}`); await toonLessen(); inhoud.focus(); } }, { 'aria-label': `Delete ${l.titel}` })));
    inhoud.replaceChildren(
      maak('div', { class: 'werkkop' }, maak('div', {}, maak('h1', {}, 'My lessons'), maak('p', {}, t('Put exercises together, and assign them to your classes.', 'Zet oefeningen bij elkaar en zet ze klaar voor je klassen.'))), maak('div', { class: 'knoppen' }, link('#nieuw', 'Create lesson', 'knop'), link('klassen.html', 'My classes', 'knop lijn'))),
      lessen.length ? maak('ul', { class: 'leslijst' }, lessen.map(rij)) : maak('section', { class: 'kaart leegvak' }, maak('p', {}, t('You have no lessons yet. Create one, or click “Assign” on any exercise in the Teacher Hub.', 'Je hebt nog geen lessen. Maak er een, of klik op “Assign” bij een oefening in de Teacher Hub.')), maak('div', { class: 'knoppen' }, link('#nieuw', 'Create lesson', 'knop'))),
      School.taalknop(ik));
  }


  // ==================== EEN LES MAKEN ====================

  let stand, delenvak, gekozenVariant = 0;
  const anders = () => { gewijzigd = true; stand.className = 'bijgewerkt'; stand.replaceChildren('Not saved yet'); };

  function toonLes() {
    gekozenVariant = 0;
    stand = maak('p', { class: 'bijgewerkt', role: 'status' }, les.id ? [icoon('vink'), `Saved ${wanneer(les.gewijzigd)}`] : 'Not saved yet');
    delenvak = maak('section', { class: 'kaart delenkaart' });
    const tekstveld = (naam, soort, kenmerken) => { const v = maak(soort, { autocomplete: 'off', lang: 'en', ...kenmerken }); v.value = les[naam] ?? ''; v.addEventListener('input', () => { les[naam] = v.value; anders(); }); return v; };
    const niveau = niveauKiezer(les.niveau ?? '');
    niveau.addEventListener('change', () => { les.niveau = niveau.value || null; anders(); });
    inhoud.replaceChildren(
      maak('div', { class: 'werkkop' }, maak('div', {}, terugNaar('lesmaker.html', 'My lessons'), maak('h1', {}, les.id ? 'Edit lesson' : 'Create lesson'), stand),
        maak('div', { class: 'knoppen' }, knop('Save draft', 'knop lijn', async () => { await bewaar(); briefje('Your draft is saved. You can go on with it on another computer.', 'Je concept is opgeslagen. Je kunt er op een andere computer mee verdergaan.'); }), knop([icoon('opdracht'), 'Assign'], 'knop', zetKlaar))),
      maak('section', { class: 'kaart formulier' }, maak('h2', {}, 'About the lesson'),
        maak('div', { class: 'velden-rij titelrij' }, veld('Title', 'Titel', tekstveld('titel', 'input', { maxlength: 120, placeholder: 'Windrush Day and a letter' })), veld('Level', 'Niveau', niveau)),
        veld('Learning goal', 'Leerdoel', tekstveld('leerdoel', 'input', { maxlength: 300, placeholder: 'I can write a short letter to a friend.' })),
        veld('Instructions for the pupils', 'Uitleg voor de leerlingen', tekstveld('instructie', 'textarea', { maxlength: 1500, rows: 3 }))),
      delenvak,
      ...(les.uitgaven.length ? [maak('section', { class: 'kaart' }, maak('h2', {}, 'Already assigned'), maak('p', { class: 'zacht' }, t('These classes keep the version you assigned. Your changes here do not change their work.', 'Deze klassen houden de versie die je hebt klaargezet. Wat je hier verandert, verandert hun werk niet.')),
        maak('ul', { class: 'groepenlijst' }, les.uitgaven.map((u) => maak('li', {}, maak('div', {}, maak('b', {}, u.klas), maak('span', { class: 'zacht' }, `${u.titel} · ${u.start > Date.now() ? 'starts' : 'started'} ${wanneer(u.start)}`)), link(`klassen.html#les/${u.id}`, 'Open')))))] : []),
      School.taalknop(ik));
    tekenDelen();
  }

  // De onderdelen van de gekozen variant
  function tekenDelen() {
    const v = les.varianten[gekozenVariant];
    const meer = les.varianten.length > 1;
    const naamveld = maak('input', { maxlength: 60, autocomplete: 'off', value: v.naam });
    naamveld.addEventListener('input', () => { v.naam = naamveld.value; const tab = delenvak.querySelector('[aria-pressed="true"]'); if (tab) tab.textContent = v.naam || `Variant ${gekozenVariant + 1}`; anders(); });
    const niveau = niveauKiezer(v.niveau ?? '');
    niveau.addEventListener('change', () => { v.niveau = niveau.value || null; anders(); });
    const lijst = maak('ol', { class: 'sorteerlijst onderdelen' }, v.onderdelen.map((o) => {
      const plicht = kiezer([['ja', 'Compulsory'], ['nee', 'Optional']], o.verplicht ? 'ja' : 'nee', { 'aria-label': `Compulsory or optional: ${o.materiaal.titel}` });
      plicht.addEventListener('change', () => { o.verplicht = plicht.value === 'ja'; anders(); });
      return maak('li', { 'data-naam': o.materiaal.titel, 'data-id': o.id }, maak('div', { class: 'sorteertekst' },
        maak('p', {}, maak('b', {}, o.materiaal.titel), ' ', maak('span', { class: 'niveau' }, o.materiaal.niveau)), maak('p', { class: 'zacht' }, `${o.materiaal.ondertitel} · ${omvang(o.materiaal)}`),
        o.nieuwer && maak('p', { class: 'telaat' }, t('This exercise has changed on the website. Choose “Replace” to use the newest version.', 'Deze oefening is op de website veranderd. Kies “Replace” voor de nieuwste versie.')),
        maak('div', { class: 'acties' }, plicht, maak('a', { class: 'link', href: `speler.html#voorbeeld/materiaal/${o.materiaalId}`, target: '_blank', 'aria-label': `Preview ${o.materiaal.titel}` }, 'Preview'),
          knop('Replace', 'link', () => kiesOnderdeel((materiaal) => { v.onderdelen[v.onderdelen.indexOf(o)] = { ...alsOnderdeel(materiaal), verplicht: o.verplicht }; anders(); tekenDelen(); }, o.materiaal.module), { 'aria-label': `Replace ${o.materiaal.titel}` }),
          knop('Remove', 'link', () => { v.onderdelen.splice(v.onderdelen.indexOf(o), 1); anders(); tekenDelen(); delenvak.querySelector('.toevoegen').focus(); }, { 'aria-label': `Remove ${o.materiaal.titel}` }))));
    }));
    delenvak.replaceChildren(...[
      maak('div', { class: 'kaartkop' }, maak('h2', {}, 'Parts of the lesson'), les.varianten.length < 6 && knop('Add a variant', 'knop lijn', () => {
        if (!meer && v.naam === 'Everyone') v.naam = 'Variant 1';
        les.varianten.push({ id: nieuwNummer(), naam: `Variant ${les.varianten.length + 1}`, niveau: v.niveau, onderdelen: v.onderdelen.map((o) => ({ ...o, id: nieuwNummer() })) });
        gekozenVariant = les.varianten.length - 1; anders(); tekenDelen(); delenvak.querySelector('.variantnaam input').select();
      })),
      !meer && maak('p', { class: 'zacht' }, t('Do some pupils need another level or more help? Add a variant for them.', 'Hebben sommige leerlingen een ander niveau of meer hulp nodig? Voeg voor hen een variant toe.')),
      meer && maak('div', { class: 'schakel tabs', role: 'group', 'aria-label': 'Variants' }, les.varianten.map((w, i) => knop(w.naam || `Variant ${i + 1}`, '', () => { gekozenVariant = i; tekenDelen(); delenvak.querySelectorAll('.tabs button')[i].focus(); }, { 'aria-pressed': `${i === gekozenVariant}` }))),
      meer && maak('div', { class: 'velden-rij variantrij formulier' }, maak('div', { class: 'variantnaam' }, veld('Name of this variant (only for you)', 'Naam van deze variant (alleen voor jou)', naamveld)), veld('Level', 'Niveau', niveau),
        knop('Delete this variant', 'link', async () => { if (v.onderdelen.length && !(await zeker(`Delete “${v.naam}”?`, t('The other variants stay the same.', 'De andere varianten blijven zoals ze zijn.'), 'Delete variant'))) return; les.varianten.splice(gekozenVariant, 1); gekozenVariant = 0; if (les.varianten.length === 1 && /^Variant \d$/.test(les.varianten[0].naam)) les.varianten[0].naam = 'Everyone'; anders(); tekenDelen(); })),
      v.onderdelen.length ? lijst : maak('p', { class: 'leegvak' }, t('There are no parts yet.', 'Er zijn nog geen onderdelen.')),
      maak('div', { class: 'knoppen' }, v.onderdelen.length < 20 && knop('Add a part', 'knop toevoegen', () => kiesOnderdeel((materiaal) => { v.onderdelen.push(alsOnderdeel(materiaal)); if (!les.titel) { les.titel = materiaal.titel; const vak = inhoud.querySelector('.titelrij input'); vak.value = materiaal.titel; } anders(); tekenDelen(); delenvak.querySelector('.toevoegen')?.focus(); })),
        v.onderdelen.length > 0 && knop('Preview the lesson', 'knop lijn', async () => { await bewaar(); window.open(`speler.html#voorbeeld/les/${les.id}/${les.varianten[gekozenVariant].id}`, '_blank'); })),
    ].filter(Boolean));
    if (v.onderdelen.length) maakSorteerbaar(lijst, (rijen) => { v.onderdelen = rijen.map((r) => v.onderdelen.find((o) => o.id === r.dataset.id)); anders(); });
  }

  // Bewaart het concept op de server. Is de les ergens anders veranderd, dan mag je kiezen.
  async function bewaar() {
    if (les.id && !gewijzigd) return;
    const body = { titel: les.titel, instructie: les.instructie, leerdoel: les.leerdoel, niveau: les.niveau, revisie: les.revisie, varianten: les.varianten.map((v) => ({ id: v.id, naam: v.naam, niveau: v.niveau, onderdelen: v.onderdelen.map(({ id, materiaalId, verplicht }) => ({ id, materiaalId, verplicht })) })) };
    try {
      if (les.id) Object.assign(les, await vraag('PUT', `/api/lessen/${les.id}`, body));
      else {
        const nieuw = await vraag('POST', '/api/lessen', body);
        Object.assign(les, { id: nieuw.id, revisie: nieuw.revisie, gewijzigd: nieuw.gewijzigd });
        history.replaceState(null, '', `#les/${les.id}`); hash = location.hash;
      }
    } catch (fout) {
      if (fout.code !== 'les-veranderd') throw fout;
      if (!(await zeker('This lesson was changed in another window', t('Do you want to keep what you made here as a separate copy? Your other version stays as it is.', 'Wil je bewaren wat je hier hebt gemaakt, als aparte kopie? Je andere versie blijft zoals hij is.'), 'Save as a copy', 'Not now'))) throw fout;
      les.titel = `${les.titel || 'Untitled lesson'} (copy)`.slice(0, 120);
      const nieuw = await vraag('POST', '/api/lessen', { ...body, titel: les.titel });
      Object.assign(les, { id: nieuw.id, revisie: nieuw.revisie, gewijzigd: nieuw.gewijzigd, uitgaven: [] });
      history.replaceState(null, '', `#les/${les.id}`); hash = location.hash;
      inhoud.querySelector('.titelrij input').value = les.titel;
    }
    gewijzigd = false;
    stand.replaceChildren(icoon('vink'), `Saved ${wanneer(les.gewijzigd)}`);
  }


  // ==================== EEN ONDERDEEL KIEZEN ====================

  const bewaard = new Map();
  const haalLijst = (pad) => { if (!bewaard.has(pad)) bewaard.set(pad, fetch(pad).then((r) => { if (!r.ok) throw new Error(pad); return r.json(); }).catch((fout) => { bewaard.delete(pad); throw fout; })); return bewaard.get(pad); };
  const VORM = { formeel: 'Formal', semiformeel: 'Semi-formal', informeel: 'Informal', examen: 'Exam level' };

  // Alles wat er op de website staat, in één soort lijst
  const BRONNEN = {
    grammar: async () => (await haalLijst('lessen/overzicht.json')).flatMap((n) => n.groepen.flatMap((g) => g.lessen.map((l) => ({ doel: `grammar/${n.map}/${l.id}`, niveau: n.naam, titel: l.titel, nl: l.nl })))),
    reading: async () => (await haalLijst('teksten/overzicht.json')).themas.flatMap((th) => Object.entries(th.lessen ?? {}).map(([n, l]) => ({ doel: `reading/${th.land}/${th.id}/${n}`, niveau: n.toUpperCase(), titel: th.titel, uitleg: `${l.titel} · ${tel(l.vragen, 'question')}` }))),
    'writing-practice': async () => (await haalLijst('schrijven/overzicht.json')).niveaus.flatMap((n) => (n.modules ?? []).map((l) => ({ doel: `writing-practice/${l.id}`, niveau: n.naam, titel: l.titel, nl: l.nl }))),
    writing: async () => (await haalLijst('schrijven/overzicht.json')).niveaus.flatMap((n) => (n.opdrachten ?? []).map((o) => ({ doel: `writing/${o.id}`, niveau: n.naam, titel: o.titel, uitleg: `${VORM[o.soort]} ${o.vorm} · ${o.doel} · ${o.woorden[0]}–${o.woorden[1]} words` }))),
  };

  // De centrale bibliotheek komt van de server. Alleen lessen die je kunt klaarzetten en die bij je pakket horen, staan in deze lijst.
  BRONNEN.library = async () => (await vraag('GET', '/api/bibliotheek')).lessen.filter((l) => l.open && l.vorm !== 'bestanden').map((l) => ({ doel: `library/${l.versie}`, niveau: l.niveau, titel: l.titel, uitleg: [l.categorie, l.onderwerp].filter(Boolean).join(' · ') }));

  function kiesOnderdeel(bijMateriaal, begin = 'grammar') {
    let soort = BRONNEN[begin] ? begin : 'grammar', niveau = NIVEAUS.includes(les.varianten[gekozenVariant].niveau) ? les.varianten[gekozenVariant].niveau : les.niveau ?? '', zoekterm = '';
    const vlak = maak('div', { class: 'onderdeelkiezer' });
    const klaar = async (bron) => { const materiaal = await vraag('POST', '/api/materiaal', bron); vak.close(); bijMateriaal(materiaal); briefje(`Added: ${materiaal.titel}.`); };
    const kiesDoel = async (item) => {
      vlak.replaceChildren(knop([icoon('pijl'), 'Choose something else'], 'link terug', teken), maak('h3', {}, `${item.titel} `, item.niveau && maak('span', { class: 'niveau' }, item.niveau)), await Materiaalkiezer.maakKeuze(item.doel, { docent: true, knoptekst: 'Add to lesson', bijKlaar: klaar }));
      vlak.querySelector('h3').tabIndex = -1; vlak.querySelector('h3').focus(); vak.scrollTop = 0;
    };
    async function teken() {
      const uitkomst = maak('div'), telling = maak('p', { class: 'zacht', role: 'status' });
      const zoek = maak('input', { type: 'search', autocomplete: 'off', placeholder: 'Search', value: zoekterm });
      const soorten = maak('div', { class: 'schakel tabs', role: 'group', 'aria-label': 'Kind of exercise' }, [...Object.keys(BRONNEN), 'text', 'worksheet'].map((s) => knop(MODULENAAM[s], '', async () => { soort = s; await teken(); vlak.querySelector('.tabs [aria-pressed="true"]').focus(); }, { 'aria-pressed': `${s === soort}` })));
      if (soort === 'text' || soort === 'worksheet') {
        const code = maak('input', { maxlength: 20, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'A2-R1-7KQ2M9' });
        const [en, nl, adres, naam] = soort === 'text' ? ['Make a new text with the generator and click “Assign” there. Or type the code of a text you made before.', 'Maak een nieuwe tekst met de generator en klik daar op “Assign”. Of typ de code van een tekst die je al hebt gemaakt.', 'generator-tekst.html', 'Open the text generator']
          : ['Make a worksheet with the generator and click “Assign” there. You can assign exercises. Puzzles and games are for paper.', 'Maak een werkblad met de generator en klik daar op “Assign”. Je kunt oefeningen klaarzetten. Puzzels en spellen zijn voor op papier.', 'generator.html', 'Open the worksheet generator'];
        return vlak.replaceChildren(soorten, maak('p', {}, t(en, nl)), maak('div', { class: 'knoppen' }, link(adres, naam, 'knop lijn')),
          soort === 'text' && maak('div', { class: 'nieuweuitnodiging' }, veld('Code of the text', 'Code van de tekst', code), knop('Use this text', 'knop', async () => { const waarde = code.value.trim().toUpperCase(); if (!waarde) return code.focus(); await kiesDoel({ doel: `text/${waarde}`, titel: `Text ${waarde}`, niveau: waarde.slice(0, 2) }); })));
      }
      const alles = await BRONNEN[soort]();
      const toon = () => {
        const gevonden = alles.filter((i) => (!niveau || i.niveau === niveau) && `${i.titel} ${i.nl ?? ''} ${i.uitleg ?? ''}`.toLowerCase().includes(zoekterm.toLowerCase()));
        telling.textContent = tel(gevonden.length, 'result');
        uitkomst.replaceChildren(maak('ul', { class: 'keuzelijst' }, gevonden.slice(0, 60).map((i) => maak('li', {}, knop([maak('span', {}, maak('b', { lang: 'en' }, i.titel), maak('span', { class: 'zacht', lang: i.nl ? 'nl' : 'en' }, i.nl ?? i.uitleg)), maak('span', { class: 'niveau' }, i.niveau)], '', () => kiesDoel(i))))), gevonden.length > 60 && maak('p', { class: 'zacht' }, `The first 60 of ${gevonden.length}. Search to find the others.`) || '');
      };
      zoek.addEventListener('input', () => { zoekterm = zoek.value.trim(); toon(); });
      const niveaus = maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Level' }, ['', ...NIVEAUS].map((n) => knop(n || 'All', '', () => { niveau = n; for (const k of niveaus.children) k.setAttribute('aria-pressed', `${k.textContent === (n || 'All')}`); toon(); }, { 'aria-pressed': `${n === niveau}` })));
      vlak.replaceChildren(soorten, maak('div', { class: 'filterrij' }, niveaus, maak('label', { class: 'zoek' }, maak('span', { class: 'verborgen' }, 'Search'), icoon('zoek'), zoek)), telling, uitkomst);
      toon();
    }
    const vak = venster('Add a part', vlak, { breed: true });
    teken().catch(toonFout);
  }

  // Je komt van een andere pagina, met de knop "Assign" bij een oefening
  async function toonToevoegen(doel) {
    const { module } = Materiaalkiezer.lees(doel);
    if (!MODULENAAM[module]) throw new School.ServerFout(404, { en: 'We cannot find this exercise.', nl: 'We kunnen deze oefening niet vinden.' });
    const vak = maak('section', { class: 'kaart keuzevak' }, maak('h2', { class: 'verborgen' }, 'Choose the part'));
    inhoud.replaceChildren(maak('div', { class: 'werkkop' }, maak('div', {}, terugNaar('lesmaker.html', 'My lessons'), maak('h1', {}, 'Assign an exercise'), maak('p', {}, module === 'library' ? t('Look first: is this the right lesson?', 'Kijk eerst of dit de goede les is.') : t('First choose which part you want to use.', 'Kies eerst welk deel je wilt gebruiken.')))), vak, School.taalknop(ik));
    vak.append(await Materiaalkiezer.maakKeuze(doel, { docent: true, knoptekst: 'Go on', bijKlaar: async (bron) => {
      const [materiaal, { lessen }] = await Promise.all([vraag('POST', '/api/materiaal', bron), vraag('GET', '/api/lessen')]);
      const maakLes = async () => { const n = nieuweLes(); return vraag('POST', '/api/lessen', { titel: materiaal.titel, niveau: materiaal.niveau, varianten: [{ ...n.varianten[0], onderdelen: [alsOnderdeel(materiaal)] }] }); };
      const kies = kiezer(lessen.map((l) => [l.id, l.titel]), lessen[0]?.id ?? '', { 'aria-label': 'Lesson' });
      vak.replaceChildren(maak('h2', {}, `${materiaal.titel} `, maak('span', { class: 'niveau' }, materiaal.niveau)), maak('p', { class: 'zacht' }, `${materiaal.ondertitel} · ${omvang(materiaal)} `, maak('a', { class: 'link', href: `speler.html#voorbeeld/materiaal/${materiaal.id}`, target: '_blank' }, 'Preview')),
        maak('div', { class: 'tweekeuzes' },
          maak('div', { class: 'keuzeblok' }, maak('h3', {}, 'Only this exercise'), maak('p', {}, t('Choose the class and the date in the next step.', 'Kies in de volgende stap de klas en de datum.')), knop('Assign now', 'knop', async () => { const { id } = await maakLes(); location.hash = `#les/${id}/klaarzetten`; })),
          maak('div', { class: 'keuzeblok' }, maak('h3', {}, 'Part of a bigger lesson'), maak('p', {}, t('Add more exercises to the same lesson.', 'Zet er meer oefeningen bij in dezelfde les.')), knop('Create a new lesson', 'knop lijn', async () => { const { id } = await maakLes(); location.hash = `#les/${id}`; }),
            lessen.length > 0 && maak('div', { class: 'nieuweuitnodiging' }, veld('Or add it to', 'Of zet het bij', kies), knop('Add', 'knop lijn', async () => {
              const doelles = await vraag('GET', `/api/lessen/${kies.value}`);
              for (const v of doelles.varianten) if (v.onderdelen.length < 20) v.onderdelen.push(alsOnderdeel(materiaal));
              await vraag('PUT', `/api/lessen/${doelles.id}`, doelles);
              briefje(doelles.varianten.length > 1 ? 'Added to every variant of the lesson.' : 'Added to the lesson.', doelles.varianten.length > 1 ? 'Toegevoegd aan elke variant van de les.' : 'Toegevoegd aan de les.');
              location.hash = `#les/${doelles.id}`;
            })))));
      vak.querySelector('.knop').focus();
    } }));
  }


  // ==================== KLAARZETTEN ====================

  // Morgen om half negen, in de tijd van de school
  const morgen = () => `${new Intl.DateTimeFormat('sv-SE', { timeZone: ik.tijdzone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now() + 86400000)}T08:30`;

  async function zetKlaar() {
    if (!les.varianten.some((v) => v.onderdelen.length)) return briefje('Add a part first.', 'Voeg eerst een onderdeel toe.');
    await bewaar();
    const { klassen } = await vraag('GET', '/api/klassen');
    const open = await Promise.all(klassen.filter((k) => !k.gearchiveerd).map((k) => vraag('GET', `/api/klassen/${k.id}`)));
    if (!open.length) return void venster('Assign', [maak('p', {}, t('You need a class first. Your lesson is saved.', 'Je hebt eerst een klas nodig. Je les is opgeslagen.')), maak('div', { class: 'knoppen' }, link('klassen.html#nieuw', 'Create class', 'knop'))]);
    const varianten = les.varianten.filter((v) => v.onderdelen.length), meer = varianten.length > 1;

    // Per variant kies je klassen, groepen of leerlingen
    const wie = varianten.map((v) => maak('fieldset', { class: 'groepje wievak', 'data-variant': v.id }, maak('legend', {}, meer ? `Who gets “${v.naam}”?` : t('Who gets this lesson?', 'Wie krijgt deze les?')),
      open.map((k) => {
        const uitVolgles = voor?.klasId === k.id && (!meer || v === varianten[0]);
        const los = maak('details', {}, maak('summary', {}, k.groepen.length ? 'Only a group or some pupils' : 'Only some pupils'),
          k.groepen.map((g) => vink(`Group: ${g.naam} (${g.leden.length})`, null, { 'data-soort': 'groep', value: g.id })), k.leerlingen.map((l) => vink(l.naam, null, { 'data-soort': 'leerling', value: l.id, checked: uitVolgles && voor.leerlingId === l.id })));
        los.open = Boolean(uitVolgles && voor.leerlingId);
        return maak('div', { class: 'klaskeuze', 'data-klas': k.id }, vink(`${k.naam} · whole class (${tel(k.leerlingen.length, 'pupil')})`, null, { 'data-soort': 'klas', checked: uitVolgles && !voor.leerlingId }), k.leerlingen.length > 0 && los);
      })));
    const leesDoelen = () => wie.flatMap((vak) => [...vak.querySelectorAll('.klaskeuze')].flatMap((k) => {
      const aan = [...k.querySelectorAll('input:checked')], basis = { variant: vak.dataset.variant, klasId: k.dataset.klas };
      const leerlingen = aan.filter((i) => i.dataset.soort === 'leerling').map((i) => i.value);
      return [...aan.filter((i) => i.dataset.soort === 'klas').map(() => ({ ...basis, soort: 'klas' })), ...aan.filter((i) => i.dataset.soort === 'groep').map((i) => ({ ...basis, soort: 'groep', groepId: i.value })), ...(leerlingen.length ? [{ ...basis, soort: 'leerlingen', leerlingen }] : [])];
    }));

    const rondje = (naam, waarde, en, nl, aan) => maak('label', { class: 'keuze' }, maak('input', { type: 'radio', name: naam, value: waarde, checked: aan, autocomplete: 'off' }), maak('span', { class: 'keuzetekst' }, t(en, nl)));
    const tijdveld = (naam, waarde) => maak('input', { type: 'datetime-local', name: naam, value: waarde ?? '', autocomplete: 'off' });
    const start = maak('div', { hidden: true }, veld('Start', 'Begin', tijdveld('start', morgen())));
    const vragen = varianten.some((v) => v.onderdelen.some((o) => o.materiaal.soort === 'vragen')), schrijven = varianten.some((v) => v.onderdelen.some((o) => o.materiaal.soort === 'schrijven'));

    const form = School.formulier([
      ...wie, meer && maak('p', { class: 'zacht' }, t('Did you choose a whole class and also a group? Then the group gets its own variant, and the others get the variant of the class. New pupils get the variant of the whole class.', 'Koos je een hele klas en ook een groep? Dan krijgt de groep de eigen variant en krijgen de anderen de variant van de klas. Nieuwe leerlingen krijgen de variant van de hele klas.')),
      maak('fieldset', { class: 'groepje' }, maak('legend', {}, t('When?', 'Wanneer?')), maak('div', { class: 'keuzerij' }, rondje('wanneer', 'nu', 'Publish now', 'Meteen klaarzetten', true), rondje('wanneer', 'later', 'Schedule', 'Later klaarzetten')), start),
      maak('div', { class: 'velden-rij' }, veld('Due date (optional)', 'Streefdatum (niet verplicht)', tijdveld('streef'), t('Work after this time is marked as late.', 'Werk na deze tijd krijgt “Late”.')), veld('Closing time (optional)', 'Sluiten (niet verplicht)', tijdveld('sluit'), t('After this time pupils can only read.', 'Na deze tijd kunnen leerlingen alleen nog lezen.'))),
      maak('p', { class: 'zacht' }, `All times are school time (${ik.tijdzone}).`),
      vragen && maak('div', { class: 'groepje' }, vink('This is a test', 'Dit is een toets', { name: 'toets' }), maak('p', { class: 'zacht', id: 'toetsuitleg', hidden: true }, t('You release the results yourself, when everybody has finished.', 'Je geeft de uitslag zelf vrij, als iedereen klaar is.'))),
      vragen && maak('fieldset', { class: 'groepje' }, maak('legend', {}, t('Results of the questions', 'Uitslag van de vragen')), maak('div', { class: 'keuzerij', id: 'vrijgavekeuze' }, rondje('vrijgave', 'direct', 'Pupils see the result right after handing in', 'Leerlingen zien de uitslag meteen na het inleveren', true), rondje('vrijgave', 'docent', 'I release the results myself', 'Ik geef de uitslag zelf vrij')), vink('Show the right answers with the result', 'Laat bij de uitslag ook de goede antwoorden zien', { name: 'toonAntwoorden', checked: true })),
      schrijven && maak('p', { class: 'zacht' }, t('You review the writing yourself. Pupils see your feedback when you publish it.', 'Het schrijfwerk kijk je zelf na. Leerlingen zien je feedback als je die publiceert.')),
    ].filter(Boolean), 'Publish now', async (gegevens) => {
      const body = { doelen: leesDoelen(), wanneer: gegevens.wanneer, start: gegevens.start, streef: gegevens.streef, sluit: gegevens.sluit, vrijgave: gegevens.vrijgave ?? 'direct', toets: 'toets' in gegevens, toonAntwoorden: vragen ? 'toonAntwoorden' in gegevens : true };
      let uit;
      try { uit = await vraag('POST', `/api/lessen/${les.id}/klaarzetten`, body); } catch (fout) {
        if (fout.code !== 'dubbel') throw fout;
        const REDEN = { groepen: (d) => `is in two groups, and gets “${d.blijft}”`, klassen: () => 'is in two of these classes', eerder: () => 'already has this lesson' };
        if (!(await zeker('Some pupils get this lesson twice', maak('span', {}, maak('span', { class: 'blok' }, t('Look at these pupils first.', 'Kijk eerst naar deze leerlingen.')), maak('ul', { class: 'punten' }, fout.uit.dubbel.slice(0, 20).map((d) => maak('li', {}, maak('b', {}, d.naam), ` ${REDEN[d.waarom](d)}`))), fout.uit.dubbel.length > 20 && `And ${fout.uit.dubbel.length - 20} more.`), 'Assign anyway', 'Go back'))) return;
        uit = await vraag('POST', `/api/lessen/${les.id}/klaarzetten`, { ...body, bevestigd: true });
      }
      vak.close(); voor = null;
      const later = uit.start > Date.now() + 1000;
      venster(later ? 'Your lesson is scheduled' : 'Your lesson is published', [maak('p', {}, later ? t(`Pupils see it from ${wanneer(uit.start)}. You do not have to be signed in then.`, 'Leerlingen zien de les vanaf dat moment. Je hoeft dan niet ingelogd te zijn.') : t('Pupils find it in their Student Hub now.', 'Leerlingen vinden de les nu in hun Student Hub.')),
        maak('ul', { class: 'groepenlijst' }, uit.uitgaven.map((u) => maak('li', {}, maak('div', {}, maak('b', {}, u.klas)), link(`klassen.html#les/${u.id}`, 'Open the overview', 'knop lijn'))))], { bijSluiten: () => { if (location.hash === `#les/${les?.id}`) route().catch(toonFout); } });
    });
    // Bij een toets geeft de docent de uitslag altijd zelf vrij. Dan hoef je daar niets te kiezen.
    form.addEventListener('change', ({ target }) => { if (target.name === 'toets') { form.querySelector('#toetsuitleg').hidden = !target.checked; form.querySelector('#vrijgavekeuze').hidden = target.checked; } if (target.name === 'wanneer') { start.hidden = target.value !== 'later'; form.querySelector('[type=submit]').textContent = target.value === 'later' ? 'Schedule' : 'Publish now'; } });
    const vak = venster(`Assign: ${les.titel || 'Untitled lesson'}`, form, { breed: true });
  }


  // ==================== START ====================

  // Ga je weg terwijl er nog iets niet is opgeslagen? Dan bewaren we het concept eerst.
  const verlaat = async () => { if (les && gewijzigd) await bewaar(); };
  window.addEventListener('beforeunload', (gebeurtenis) => { if (les && gewijzigd) gebeurtenis.preventDefault(); });
  window.addEventListener('school-wil-uit', (gebeurtenis) => { if (!les || !gewijzigd) return; gebeurtenis.preventDefault(); verlaat().then(School.logUit).catch(toonFout); });

  let hash = location.hash;
  School.start('docent', async (alles) => {
    ({ ik } = alles);
    await route();
    window.addEventListener('hashchange', async () => {
      const nieuw = location.hash;
      if (nieuw === hash) return;
      try { await verlaat(); } catch (fout) { history.replaceState(null, '', hash || location.pathname); return toonFout(fout); }
      hash = nieuw;
      for (const open of document.querySelectorAll('dialog[open]')) open.close();
      scrollTo(0, 0);
      try { await route(); hash = location.hash; inhoud.focus({ preventScroll: true }); } catch (fout) { if (fout.status === 401) return School.naarInloggen(); if (!(fout instanceof School.ServerFout)) console.error(fout); inhoud.replaceChildren(School.foutkaart(fout, 'lesmaker.html')); }
    });
  });
})();
