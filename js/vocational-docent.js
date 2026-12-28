'use strict';

// Vocational English voor docenten (vocational-docent.html).
//   vocational-docent.html                                  kies een praktijkles en een niveau
//   vocational-docent.html?les=dp-school-event&niveau=a2    lesplan, antwoorden, beoordeling en printen
//   …&duur=45&bord=1#woorden                                het digibord, bij een stap
//
// Op het digibord staat nooit een oplossing. De klas kiest, en dan pas zie je of het klopt.
// De teksten voor docenten staan in vocational/docent. De lessen zelf staan in vocational/lessen.

(() => {
  const K = VocKern, D = VocDelen, { en, plaat, lijst, knop, schuif, uitleg } = D;
  const vak = document.getElementById('vocational-docent'), vraag = new URLSearchParams(location.search), hier = location.pathname;
  const opSite = hier.endsWith('.html') || hier.endsWith('/'), opEigenComputer = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  let overzicht;

  const link = (href, klas, ...binnen) => maak('a', { href, ...(klas && { class: klas }) }, ...binnen);
  const adres = (gegevens = {}, stap = '') => { const u = new URLSearchParams(Object.entries(gegevens).filter(([, w]) => w)); return `${hier}${`${u}` ? `?${u}` : ''}${stap ? `#${stap}` : ''}`; };
  const leerlingAdres = (gegevens) => `${opSite ? 'vocational.html' : '/vocational'}?${new URLSearchParams(Object.entries(gegevens).filter(([, w]) => w))}`;
  const niveauVan = (id) => overzicht.niveaus.find((n) => n.id === id), kaart = (kop, ...binnen) => maak('section', { class: 'kaart voc-dkaart' }, maak('h2', {}, kop), ...binnen);
  const tabel = (kop, rijen, klas = '') => maak('div', { class: 'voc-dschuif', tabindex: '0', role: 'region', 'aria-label': kop.join(', ') }, maak('table', { class: `voc-dtabel ${klas}`.trim() }, maak('thead', {}, maak('tr', {}, ...kop.map((k) => maak('th', { scope: 'col' }, k)))), maak('tbody', {}, ...rijen.map((rij) => maak('tr', {}, ...rij.map((cel) => maak('td', {}, ...[cel].flat())))))));


  // ==================== KIES EEN PRAKTIJKLES ====================

  function toonKeuze() {
    document.title = 'Vocational English voor docenten - English Hub';
    vak.replaceChildren(maak('ul', { class: 'voc-dlessen' }, ...overzicht.lessen.map((les) => { const p = overzicht.profielen.find((x) => x.id === les.profiel);
      return maak('li', { class: 'kaart' }, plaat(p.plaat, D.SCENE), maak('div', {}, maak('p', { class: 'voc-profiel' }, maak('b', {}, p.kort), ...(p.kort === p.nl ? [] : [maak('span', {}, p.nl)])), en('h2', les.titel), maak('p', {}, les.taak), maak('p', { class: 'zacht' }, `Eindproduct: ${les.eind}.`),
        maak('div', { class: 'voc-dniveaus' }, ...les.niveaus.map((n) => link(adres({ les: les.id, niveau: n }), 'knop lijn', niveauVan(n).naam, maak('span', { class: 'verborgen' }, `: open de les ${les.titel}`)))))); })),
    maak('section', { class: 'kaart voc-dkaart' }, maak('h2', {}, 'Welk niveau kies ik?'), maak('p', {}, 'Een leerweg is geen taalniveau. Kies per leerling of laat de leerling zelf kiezen. De situatie blijft gelijk, dus een klas kan op drie niveaus tegelijk werken.'), maak('dl', { class: 'voc-dlijst' }, ...overzicht.niveaus.map((n) => maak('div', {}, maak('dt', {}, `${n.naam}: ${n.nl}`), maak('dd', {}, `${n.uitleg} ${n.steun}`))))));
  }


  // ==================== ALLES OVER ÉÉN LES ====================

  // De antwoorden, zonder opmaak. Het scherm en het antwoordblad gebruiken dezelfde lijst.
  function maakAntwoorden(v) {
    const goedVan = (q) => (q.soort === 'bouw' ? q.goed.map((id) => q.delen.find((d) => d.id === id).tekst).join(' ') : q.opties.find((o) => o.id === q.goed).tekst), uit = (f, u) => `${K.bij(f.goed, u)}`;
    const vragen = v.vragen.map((q, i) => ({ nr: `${i + 1}`, vraag: q.vraag, goed: goedVan(q), uitleg: q.uitleg }));
    const beslis = K.momenten(v.dialoog).map((id) => { const p = v.dialoog.punten[id]; return { klant: p.zegt, goed: p.opties.filter((o) => o.soort === 'goed').map((o) => o.tekst), mis: p.opties.filter((o) => o.soort !== 'goed').map((o) => ({ tekst: o.tekst, reactie: o.reactie ?? v.dialoog.punten[o.naar].zegt })) }; });
    const formulier = v.taak.uitkomsten ? Object.entries(v.taak.uitkomsten).map(([u, naam]) => ({ naam, velden: v.taak.velden.map((f) => [f.label, uit(f, u)]) })) : [{ naam: '', velden: v.taak.velden.map((f) => [f.label, uit(f)]) }];
    return { vragen, beslis, formulier, rondes: v.rondes.map((r) => ({ vraag: r.controle.vraag, goed: goedVan(r.controle), uitleg: r.controle.uitleg })) };
  }
  const modellen = (v, extra) => (v.taak.model ? Object.entries(v.taak.model).map(([u, tekst]) => ({ naam: v.taak.uitkomsten?.[u] ?? '', tekst })) : [{ naam: '', tekst: extra.model }]);
  const alineas = (tekst) => tekst.split('\n\n').map((t) => maak('p', {}, t));
  const FOUT = { woorden: 'Woorden', luisteren: 'Luisteren', gesprek: 'Gesprek met keuzes', rollenspel: 'Rollenspel', taak: 'Eindtaak' };

  function toonAntwoorden(v, extra) {
    const a = maakAntwoorden(v);
    return [maak('h3', {}, 'De vragen'), maak('ol', { class: 'voc-dantw' }, ...a.vragen.map((q) => maak('li', {}, maak('p', {}, q.vraag), maak('p', {}, maak('b', {}, q.goed)), maak('p', { class: 'zacht' }, q.uitleg)))),
      maak('h3', {}, 'De beslismomenten'), maak('ol', { class: 'voc-dantw' }, ...a.beslis.map((b) => maak('li', {}, en('p', `“${b.klant}”`), lijst([...b.goed.map((t) => [icoon('vink'), maak('span', {}, maak('b', {}, 'Past: '), en('span', t))]), ...b.mis.map((m) => [icoon('sluit'), maak('span', {}, maak('b', {}, 'Past niet: '), en('span', m.tekst), maak('br'), maak('span', { class: 'zacht' }, 'De klant zegt dan: ', en('span', `“${m.reactie}”`)))])], 'voc-dkeus')))),
      maak('h3', {}, 'Het formulier'), ...a.formulier.map((f) => maak('div', {}, ...(f.naam ? [maak('p', {}, maak('b', {}, f.naam))] : []), maak('dl', { class: 'voc-dlijst', lang: 'en' }, ...f.velden.map(([k, w]) => maak('div', {}, maak('dt', {}, k), maak('dd', {}, w)))))),
      maak('h3', {}, 'De oplossing van beide rondes'), lijst(extra.oplossing, 'voc-dpunten')];
  }

  // Het antwoordblad op papier. Dit blad zit nooit bij de bladen voor leerlingen.
  function bladAntwoorden(les, niveau, v, extra) {
    const a = maakAntwoorden(v);
    return [D.maakBlad(les, niveau, 'Antwoorden voor de docent', [maak('ol', { class: 'voc-pantw' }, ...a.vragen.map((q) => maak('li', {}, `${q.vraag} `, maak('b', {}, q.goed), ` ${q.uitleg}`))), maak('h3', {}, 'Oplossing per ronde'), lijst(extra.oplossing), maak('h3', {}, 'Formulier'), ...a.formulier.map((f) => maak('p', { lang: 'en' }, ...(f.naam ? [maak('b', { lang: 'nl' }, `${f.naam}. `)] : []), f.velden.map(([k, w]) => `${k}: ${w}`).join('. '), '.')), maak('h3', {}, 'Voorbeeld van een goed eindproduct'), ...modellen(v, extra).flatMap((m) => [...(m.naam ? [maak('p', {}, maak('b', {}, m.naam))] : []), ...alineas(m.tekst)])], { docent: true, klas: 'b-antw' })];
  }

  // Het beoordelingsformulier. Er staan geen antwoorden op, dus een leerling mag het ook krijgen.
  const bladBeoordeling = (les, niveau) => D.maakBlad(les, niveau, 'Beoordeling van de praktijktaak', [maak('p', { class: 'voc-pnaam' }, 'Naam: ', maak('span', {}), ' Klas: ', maak('span', { class: 'kort' })), D.rubricTabel(overzicht.rubric), maak('h3', {}, 'Dit ging goed. Dit kan nog beter.'), D.lijnen()], { klas: 'b-vast', voet: 'De docent geeft de punten. Dit is geen cijfer.' });

  function toonLes(les, meta, extraAlles, begin) {
    const { niveau } = begin; let { duur } = begin; const v = les.versies[niveau], extra = extraAlles.versies[niveau], p = overzicht.profielen.find((x) => x.id === les.profiel), n = niveauVan(niveau);
    document.title = `${les.titel} (${n.naam}) voor de docent - Vocational English`; IskGeluid.zetMensen(les.personen);
    const meld = maak('p', { class: 'voc-dmelding', role: 'status' }), plan = maak('ol', { class: 'voc-dplan' }), start = maak('div', { class: 'knoppen' }), code = maak('div', { class: 'voc-dqr' });

    // Kiezen: een andere les, een ander niveau of een andere lesduur
    const kiesLes = maak('select', {}, ...overzicht.lessen.map((l) => maak('option', { value: l.id }, `${overzicht.profielen.find((x) => x.id === l.profiel).kort}: ${l.titel}`))); kiesLes.value = les.id; kiesLes.addEventListener('change', () => { location.href = adres({ les: kiesLes.value, niveau, duur }); });
    const niveaus = maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Niveau' }, ...meta.niveaus.map((x) => link(adres({ les: les.id, niveau: x, duur }), '', maak('b', {}, niveauVan(x).naam), en('span', niveauVan(x).en)))); niveaus.children[meta.niveaus.indexOf(niveau)].setAttribute('aria-current', 'page');
    const duren = maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Lesduur' }, ...overzicht.duren.map((d) => { const el = maak('button', { type: 'button', 'aria-pressed': `${d.id === duur}` }, d.naam); el.addEventListener('click', () => { duur = d.id; for (const x of duren.children) x.setAttribute('aria-pressed', `${x === el}`); toonPlan(); }); return el; }));

    async function kopieer(gegevens, wat) {
      const heel = new URL(leerlingAdres(gegevens), location.href).href;
      try { await navigator.clipboard.writeText(heel); meld.textContent = `${wat} is gekopieerd.${opEigenComputer ? ' Let op: deze link werkt alleen op deze computer.' : ' Plak hem in een bericht aan je klas.'}`; } catch { meld.replaceChildren('Kopiëren lukt hier niet. Dit is de link: ', link(heel, '', heel)); }
      clearTimeout(kopieer.klok); kopieer.klok = setTimeout(() => meld.replaceChildren(), 9000);
    }
    function toonPlan() {
      history.replaceState(null, '', adres({ les: les.id, niveau, duur }));
      const stappen = K.stappenVan(overzicht, duur); let tijd = 0;
      plan.replaceChildren(...stappen.map((s) => { const van = tijd; tijd += s.min; return maak('li', { id: `plan-${s.id}` }, maak('p', { class: 'voc-dtijd' }, maak('b', {}, `${s.min} min`), maak('span', {}, `${van}–${tijd}`)), maak('div', {}, en('h3', s.en), maak('p', {}, s.docent)), link(adres({ les: les.id, niveau, duur, bord: '1' }, s.id), 'knop lijn', icoon('scherm'), 'Op het bord', maak('span', { class: 'verborgen' }, `: ${s.en}`))); }));
      start.replaceChildren(link(adres({ les: les.id, niveau, duur, bord: '1' }, stappen[0].id), 'knop', icoon('scherm'), 'Open het digibord'), knop('Kopieer de link voor de klas', () => kopieer({ les: les.id, duur }, 'De link'), { beeld: 'link' }), knop(`Kopieer de link met ${n.naam}`, () => kopieer({ les: les.id, niveau, duur }, `De link met ${n.naam}`), { beeld: 'link' }), link(leerlingAdres({ les: les.id, niveau, duur }), 'knop lijn', icoon('werk'), 'Bekijk als leerling'));
      const voorKlas = new URL(leerlingAdres({ les: les.id, duur }), location.href).href; code.replaceChildren(...(opEigenComputer ? [maak('p', { class: 'zacht' }, 'Op de website op internet staat hier een QR-code voor je klas. Je werkt nu op je eigen computer.')] : [QR.maakTekening(voorKlas, `QR-code naar de les ${les.titel}`), maak('p', { class: 'zacht' }, 'Leerlingen scannen de code en kiezen zelf een niveau.')]));
    }

    // Printen: eerst de ronde, dan het blad
    let ronde = 0; const rondes = maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Ronde' }, ...[0, 1].map((r) => { const el = maak('button', { type: 'button', 'aria-pressed': `${r === 0}` }, `Ronde ${r + 1}`); el.addEventListener('click', () => { ronde = r; for (const x of rondes.children) x.setAttribute('aria-pressed', `${x === el}`); }); return el; }));
    const print = (tekst, bladen) => knop(tekst, () => D.drukAf(bladen()), { beeld: 'print' });
    const metNaam = (id, element) => { element.id = id; return element; };   // zo kan een link meteen naar dit stuk van de pagina
    const printen = kaart('Printen', maak('p', {}, 'Op de bladen voor leerlingen staan geen antwoorden.'), rondes, maak('div', { class: 'knoppen' }, print('Rol A', () => [D.bladRol(les, niveau, ronde, 'a')]), print('Rol B', () => [D.bladRol(les, niveau, ronde, 'b')]), print('A en B op één vel, met kniplijn', () => [D.bladSamen(les, niveau, ronde)])),
      maak('div', { class: 'knoppen' }, print('Werkblad voor de leerling', () => D.bladWerk(les, niveau)), print('Beoordelingsformulier', () => [bladBeoordeling(les, niveau)]), print('Antwoorden (alleen docent)', () => bladAntwoorden(les, niveau, v, extra))));

    // Beoordelen: de docent geeft de punten, de computer telt ze op. Er wordt niets bewaard.
    const rubric = maak('div'), nieuw = () => rubric.replaceChildren(D.maakRubric(overzicht.rubric, {})); nieuw();
    const rekenaar = link(opSite ? 'grade-studio.html' : '/grade-studio', 'link', 'Grade Studio');

    vak.replaceChildren(link(adres(), 'link voc-terug', icoon('pijl'), 'Alle praktijklessen'), maak('div', { class: 'voc-dkies' }, maak('label', { class: 'veld' }, maak('span', {}, 'Les'), kiesLes), maak('div', { class: 'veld' }, maak('span', {}, 'Niveau'), niveaus), maak('div', { class: 'veld' }, maak('span', {}, 'Lesduur'), duren)),
      maak('section', { class: 'kaart voc-dstart' }, plaat(p.plaat, D.SCENE), maak('div', {}, maak('p', { class: 'voc-profiel' }, maak('b', {}, p.kort), ...(p.kort === p.nl ? [] : [maak('span', {}, p.nl)])), en('h2', les.titel), maak('p', {}, v.shift.nl), start, meld), code),
      kaart('Doelen', lijst(extra.doelen, 'voc-dpunten')), kaart('Zo loopt de les', plan), metNaam('printen', printen),
      maak('section', { class: 'voc-dmeer', 'aria-labelledby': 'voc-dmeer' }, maak('h2', { id: 'voc-dmeer' }, 'Bij de les'), maak('p', { class: 'zacht' }, 'Dit staat dicht, zodat je het scherm kunt delen. Let op: de pagina zelf is niet afgeschermd. Een leerling die dit adres kent, kan de antwoorden openen.'),
        metNaam('antwoorden', uitleg('Antwoorden met toelichting', ...toonAntwoorden(v, extra))),
        metNaam('voorbeeld', uitleg('Voorbeeld van een goed eindproduct', maak('p', {}, 'Een ander antwoord kan ook goed zijn. Kijk of alle gegevens kloppen.'), ...modellen(v, extra).map((m) => maak('div', { class: 'voc-model' }, ...(m.naam ? [maak('h3', {}, m.naam)] : []), maak('div', { lang: 'en' }, ...alineas(m.tekst)))), ...(v.taak.mondeling ? [en('p', v.taak.mondeling)] : []))),
        metNaam('audiotekst', uitleg('Audiotekst', D.maakSpeler(les, v, { metKeuzes: false }).el, maak('p', { class: 'zacht' }, 'De aanwijzing tussen haken is voor de spreker. Lees hem niet voor.'), maak('p', { class: 'zacht' }, `Achtergrond bij een echte opname: ${les.achtergrond}`), D.maakTekst(les, v, true))),
        uitleg('Woordenlijst', tabel(['Engels', 'Nederlands', 'Voorbeeldzin'], v.woorden.map((w) => { const x = les.woorden[w]; return [en('b', x.en), x.nl, en('span', x.zin)]; })), maak('h3', {}, 'Handige zinnen'), tabel(['Engels', 'Nederlands'], v.zinnen.map(([a, b]) => [en('b', a), b]))),
        uitleg('Een gemengde klas', maak('dl', { class: 'voc-dlijst' }, ...[['Lichter', extra.lichter], ['Zwaarder', extra.zwaarder], ...overzicht.niveaus.filter((x) => meta.niveaus.includes(x.id)).map((x) => [`${x.naam}: ${x.nl}`, `${x.uitleg} ${x.steun}`])].map(([k, w]) => maak('div', {}, maak('dt', {}, k), maak('dd', {}, w))))),
        uitleg('Veelgemaakte fouten', maak('dl', { class: 'voc-dlijst' }, ...Object.entries(extra.fouten).map(([k, w]) => maak('div', {}, maak('dt', {}, FOUT[k]), maak('dd', {}, w))))),
        metNaam('beoordelen', uitleg('Beoordelen', maak('p', {}, 'Vier onderdelen, elk 0, 1 of 2 punten. Jij geeft de punten. De computer telt ze alleen op en bewaart niets.'), rubric, knop('Volgende leerling', () => { nieuw(); rubric.querySelector('input').focus(); }, { beeld: 'wissel' }), maak('p', {}, 'Wil je er een cijfer van maken? Open ', rekenaar, ' en vul zelf in: hoogstens 8 punten. Welke norm je gebruikt, bepaal jij.')))));
    toonPlan();
    // Kom je terug van het digibord? Dan ga je naar dezelfde stap in het lesplan.
    if (begin.stap) document.getElementById(`plan-${begin.stap}`)?.scrollIntoView({ block: 'center' });
    // Staat er een plek in het adres, zoals #antwoorden? Ga daar dan heen, en klap hem open.
    const doel = ['printen', 'antwoorden', 'voorbeeld', 'audiotekst', 'beoordelen'].includes(begin.stap) && document.getElementById(begin.stap);
    if (doel) { if (doel.tagName === 'DETAILS') doel.open = true; doel.scrollIntoView(); }
  }


  // ==================== HET DIGIBORD ====================

  function toonBord(les, begin) {
    const { niveau, duur } = begin, v = les.versies[niveau], p = overzicht.profielen.find((x) => x.id === les.profiel), rij = K.stappenVan(overzicht, duur), engels = niveau === 'b1'; let nu = Math.max(0, rij.findIndex((s) => s.id === K.stapIn(overzicht, duur, begin.stap)));
    document.title = `${les.titel} - digibord Vocational English`; IskGeluid.zetMensen(les.personen); document.documentElement.classList.add('voc-groot'); document.body.classList.add('voc-metbord');
    const binnen = maak('div', { class: 'voc-bbinnen' }), naam = maak('h1', { tabindex: '-1' }), teller = maak('span', { class: 'voc-bteller' }), sluit = link('', 'knop lijn', icoon('sluit'), 'Sluit');

    // De klok telt af en maakt geen geluid
    let over = 0, loopt = null; const stand = maak('b', { role: 'timer', 'aria-label': 'Tijd over' }), klokTekst = maak('span', {}, 'Start de tijd');
    const toonTijd = () => { stand.textContent = `${Math.floor(over / 60)}:${`${over % 60}`.padStart(2, '0')}`; klokTekst.textContent = loopt ? 'Pauze' : over === 0 ? 'De tijd is om' : 'Start de tijd'; }, zetStil = () => { clearInterval(loopt); loopt = null; toonTijd(); };
    const klok = maak('button', { type: 'button', class: 'knop lijn voc-bklok' }, stand, klokTekst); klok.addEventListener('click', () => { if (loopt) return zetStil(); if (over === 0) { over = rij[nu].min * 60; return toonTijd(); } const eind = Date.now() + over * 1000; loopt = setInterval(() => { over = Math.max(0, Math.round((eind - Date.now()) / 1000)); if (over === 0) zetStil(); else toonTijd(); }, 250); return toonTijd(); });

    // Eén vraag per keer, zodat iedereen hetzelfde ziet
    function eenVoorEen(vragen, vanaf = 1) {
      let hierNu = 0; const plek = maak('div', { class: 'voc-bvraag' }), balk = maak('div', { class: 'knoppen' });
      const toon = () => { plek.replaceChildren(D.maakVraag(vragen[hierNu], { nr: vanaf + hierNu, engels })); balk.replaceChildren(...(vragen.length > 1 ? [knop('Vorige vraag', () => { hierNu -= 1; toon(); }), knop('Volgende vraag', () => { hierNu += 1; toon(); })] : [])); if (vragen.length > 1) { balk.children[0].disabled = hierNu === 0; balk.children[1].disabled = hierNu === vragen.length - 1; } };
      toon(); return maak('div', { class: 'voc-bvragen' }, plek, balk);
    }
    const doc = () => D.maakDocumenten(v, v.toon), twee = (links, rechts) => maak('div', { class: 'voc-btwee' }, maak('div', {}, ...links), maak('div', {}, ...rechts)), stappenplan = (punten) => maak('ol', { class: 'voc-bpunten' }, ...punten.map((t) => maak('li', {}, ...[t].flat())));

    const SCHERM = {
      shift: () => [twee([plaat(p.plaat, D.SCENE)], [en('p', v.shift.rol, { class: 'voc-groot2' }), en('p', v.shift.probleem), maak('p', {}, maak('b', {}, 'Dit moet af: '), en('span', v.shift.klaar)), D.nl(v.shift.nl)]), ...(duur === '15' ? [eenVoorEen(K.vragenBij(v, 'shift', duur))] : [])],
      woorden: () => [maak('ul', { class: 'voc-bwoorden' }, ...v.woorden.map((w) => { const x = les.woorden[w]; return maak('li', {}, D.maakLuister(D.zeg(`woord/${les.id}/${w}`, '', x.en)), maak('div', {}, en('b', x.en), en('span', x.zin), D.nl(x.nl))); })), eenVoorEen(K.vragenBij(v, 'woorden', duur))],
      luisteren: () => { const alle = K.vragenBij(v, 'luisteren', duur), rechts = maak('div', { class: 'voc-bdoc' }), toonDoc = schuif('Toon het werkdocument', false, (aan) => rechts.replaceChildren(...(aan ? doc() : [])), 'werkblad'); return [D.maakSpeler(les, v, { metKeuzes: false }).el, twee([eenVoorEen([...alle.filter((q) => q.hoofd), ...alle.filter((q) => !q.hoofd)])], [toonDoc, rechts])]; },
      zeggen: () => [maak('p', {}, 'Laat de klas stemmen. Klik daarna op het antwoord met de meeste stemmen. De klant reageert.'), twee([D.maakGesprek(v.dialoog, { les, versie: v })], doc())],
      rollen: () => [twee([stappenplan(['Maak tweetallen. De een is rol A, de ander is rol B.', 'Lees je eigen kaart. Laat hem niet zien.', 'Voer het gesprek in het Engels. Stel vragen.', 'Herhaal samen de afspraak.', [maak('b', {}, 'Ronde 2: '), 'wissel van rol. Er verandert iets, dus luister goed.']])], [maak('h2', {}, 'Zinnen die je kunt gebruiken'), lijst(v.zinnen.map(([z]) => en('span', z)), 'voc-bzinnen')])],
      afronden: () => [twee([maak('p', { class: 'voc-groot2' }, v.taak.nl), ...(v.taak.bericht && duur === '45' ? [maak('p', {}, v.taak.bericht.opdracht), maak('p', { class: 'zacht' }, `Ongeveer ${v.taak.bericht.woorden.join(' tot ')} woorden. Korter mag, als alles erin staat.`)] : []), ...(v.taak.mondeling && duur === '45' ? [maak('p', {}, `Vertel daarna hardop aan ${v.taak.aan} wat jullie hebben afgesproken.`)] : [])], [maak('h2', {}, 'Dit vul je in'), lijst(v.taak.velden.map((f) => [en('b', f.label), ...(f.nl && f.nl !== f.label ? [` (${f.nl})`] : [])]), 'voc-bzinnen'), ...(v.taak.bericht && duur === '45' ? [maak('h2', {}, 'Controleer je bericht'), lijst(v.taak.bericht.check, 'voc-bzinnen')] : [])])],
      exit: () => [maak('p', { class: 'voc-groot2' }, v.exit.nl), ...(v.exit.begin ? [maak('p', {}, 'Begin zo: ', en('b', v.exit.begin))] : []), maak('h2', {}, 'Is de afspraak compleet?'), lijst(v.exit.check, 'voc-bzinnen')],
    };

    const vorige = knop('Vorige', () => naar(nu - 1)), volgende = knop('Volgende', () => naar(nu + 1), { soort: 'vol' }), vol = knop('Volledig scherm', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); }, { beeld: 'scherm' });
    const hulp = schuif('Nederlandse hulp', niveau === 'a1', (aan) => document.body.classList.toggle('voc-metnl', aan), 'uitleg'); document.body.classList.toggle('voc-metnl', niveau === 'a1');
    function naar(plek, metFocus = true) {
      nu = Math.min(rij.length - 1, Math.max(0, plek)); const s = rij[nu]; IskGeluid.stop(); over = s.min * 60; zetStil();
      history.replaceState(null, '', adres({ les: les.id, niveau, duur, bord: '1' }, s.id)); sluit.href = adres({ les: les.id, niveau, duur }, s.id); naam.replaceChildren(en('span', s.en), maak('span', { class: 'voc-stnl' }, s.nl)); teller.textContent = `Stap ${nu + 1} van ${rij.length}`;
      vorige.disabled = nu === 0; volgende.disabled = nu === rij.length - 1; binnen.className = `voc-bbinnen b-${s.id}`; binnen.replaceChildren(maak('h2', { class: 'verborgen' }, s.nl), ...SCHERM[s.id]()); if (metFocus) naam.focus({ preventScroll: true }); scrollTo(0, 0);
    }
    // Met de pijltjes (of een presenter) ga je naar de volgende stap. Niet als je net ergens op een keuze staat.
    addEventListener('keydown', (e) => { if (e.target.closest?.('input, select, textarea') || e.ctrlKey || e.altKey || e.metaKey) return; if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); naar(nu + 1); } if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); naar(nu - 1); } });
    vak.replaceChildren(maak('div', { class: 'voc-bord' }, maak('header', {}, naam, maak('div', { class: 'voc-bknoppen' }, klok, hulp, vol, sluit)), binnen, maak('footer', {}, vorige, teller, volgende))); naar(nu, false);
  }


  // ==================== START ====================

  async function start(ov) {
    overzicht = ov; await IskGeluid.begin({}, 'vocational');
    const lesId = vraag.get('les'), meta = overzicht.lessen.find((l) => l.id === lesId); if (lesId && !meta) return toonMelding('Deze les bestaat niet', 'Misschien is de link niet compleet. Kies een les uit het overzicht.', adres(), 'Naar alle lessen'); if (!meta) return toonKeuze();
    const kies = (rij, ...wensen) => wensen.find((w) => rij.includes(w)) ?? rij[0], bord = vraag.get('bord') === '1';
    const [les, extra] = await Promise.all([haal(`vocational/lessen/${lesId}.json`), bord ? null : haal(`vocational/docent/${lesId}.json`)]);
    const begin = { niveau: kies(meta.niveaus, vraag.get('niveau'), overzicht.standaard.niveau), duur: kies(overzicht.duren.map((d) => d.id), vraag.get('duur'), overzicht.standaard.duur), stap: location.hash.slice(1) };
    return bord ? toonBord(les, begin) : toonLes(les, meta, extra, begin);
  }
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  begin(start, 'vocational/overzicht.json');
})();
