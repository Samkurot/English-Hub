'use strict';

// Vocational English voor leerlingen (vocational.html).
//   vocational.html                                    kies je profiel
//   vocational.html?profiel=dp&niveau=a2               het overzicht met filters
//   vocational.html?les=dp-school-event&niveau=a2      eerst bekijken: situatie, taak, tijd en eindproduct
//   vocational.html?les=…&niveau=a2&duur=45&vorm=zelf#woorden    de les, bij een stap
//
// In een link staat nooit een antwoord of een naam. De lessen staan in vocational/lessen.

(() => {
  const K = VocKern, D = VocDelen, O = VocOpslag, { en, nl, plaat, lijst, knop, schuif } = D;
  const vak = document.getElementById('vocational'), vraag = new URLSearchParams(location.search), hier = location.pathname;
  const opSite = hier.endsWith('.html') || hier.endsWith('/');   // de openbare website. Anders zijn we in de docentenbibliotheek.
  const docentAdres = (les, niveau) => `${opSite ? 'vocational-docent.html' : '/vocational-docent'}${les ? `?les=${les}${niveau ? `&niveau=${niveau}` : ''}` : ''}`;
  let overzicht;

  const adres = (gegevens = {}, stap = '') => { const u = new URLSearchParams(Object.entries(gegevens).filter(([, w]) => w)); return `${hier}${`${u}` ? `?${u}` : ''}${stap ? `#${stap}` : ''}`; };
  const link = (href, klas, ...binnen) => maak('a', { href, ...(klas && { class: klas }) }, ...binnen);
  const niveauVan = (id) => overzicht.niveaus.find((n) => n.id === id), merk = (id) => maak('span', { class: `voc-niveau n-${id}` }, niveauVan(id).naam);
  const zetHulp = (aan) => document.body.classList.toggle('voc-metnl', aan);
  // Nederlandse hulp staat bij A1 aan en bij A2 en B1 uit, tot je zelf iets kiest
  const metHulp = (niveau) => O.stand().instellingen.hulp ?? niveau === 'a1';


  // ==================== INSTELLINGEN ====================

  function maakInstellingen() {
    const waar = maak('p', { class: 'zacht' }), wis = maak('div', { class: 'voc-wis' }), stemmen = IskGeluid.stemmen();
    const vertel = () => { waar.textContent = O.zonder() ? 'Je oefent zonder opslaan. Sluit je dit tabblad, dan is alles weg. Dat is handig op een gedeelde computer.' : O.kan() ? 'Je voortgang staat alleen in deze browser, op dit apparaat. Er gaat niets naar een server en er staat geen naam bij. Wat je typt, blijft alleen in dit tabblad.' : 'Deze browser kan niets bewaren. De les werkt gewoon, maar je voortgang is weg als je de pagina sluit.'; };
    const zonder = schuif('Oefen zonder opslaan', O.zonder(), (aan) => { O.zetZonder(aan); vertel(); }, 'sluit');
    function vraagWis() { wis.replaceChildren(maak('p', {}, maak('b', {}, 'Wil je je voortgang van Vocational English wissen?'), ' Andere onderdelen van English Hub blijven staan.'), maak('div', { class: 'knoppen' }, knop('Ja, wis mijn voortgang', () => { O.wis(); location.href = adres(); }, { soort: 'vol' }), knop('Nee, bewaar alles', () => { toonWis(); wis.querySelector('button').focus(); }))); wis.querySelector('button').focus(); }
    const toonWis = () => wis.replaceChildren(knop('Wis mijn voortgang', vraagWis)); toonWis(); vertel();
    const stem = maak('select', {}, maak('option', { value: '' }, 'De beste Engelse stem'), ...stemmen.map((s) => maak('option', { value: s.voiceURI }, s.name))); stem.value = O.stand().instellingen.stem ?? ''; stem.addEventListener('change', () => { O.stand().instellingen.stem = stem.value; O.bewaar(); IskGeluid.zetStem(stem.value); IskGeluid.speel([D.zeg('proef', '', 'Good morning. How can I help you?')]); });
    return D.uitleg('Geluid en voortgang', waar, maak('div', { class: 'knoppen' }, zonder), wis, ...(stemmen.length ? [maak('label', { class: 'veld' }, maak('span', {}, 'Welke computerstem wil je horen?'), stem)] : []));
  }


  // ==================== KIES JE PROFIEL ====================

  function toonOverzicht() {
    const kies = { profiel: '', niveau: '', duur: '', vaardigheid: '' }; for (const k of Object.keys(kies)) kies[k] = vraag.get(k) ?? '';
    if (!overzicht.profielen.some((p) => p.id === kies.profiel)) kies.profiel = ''; if (!niveauVan(kies.niveau)) kies.niveau = ''; if (!overzicht.duren.some((d) => d.id === kies.duur)) kies.duur = ''; if (!overzicht.vaardigheden.some((v) => v.id === kies.vaardigheid)) kies.vaardigheid = '';
    const rooster = maak('div', { class: 'voc-uit' }), telt = maak('p', { class: 'zacht', role: 'status' });
    const keuze = (naam, sleutel, opties, alles) => { const el = maak('select', {}, maak('option', { value: '' }, alles), ...opties.map(([id, tekst]) => maak('option', { value: id }, tekst))); el.value = kies[sleutel]; el.addEventListener('change', () => { kies[sleutel] = el.value; history.replaceState(null, '', adres(kies)); toon(); }); return maak('label', { class: 'veld' }, maak('span', {}, naam), el); };
    const filters = maak('div', { class: 'voc-filters', role: 'group', 'aria-label': 'Zoek een les' }, keuze('Profiel', 'profiel', overzicht.profielen.map((p) => [p.id, p.kort === p.nl ? p.nl : `${p.kort}: ${p.nl}`]), 'Alle profielen'), keuze('Niveau', 'niveau', overzicht.niveaus.map((n) => [n.id, `${n.naam}: ${n.nl}`]), 'Alle niveaus'), keuze('Lesduur', 'duur', overzicht.duren.map((d) => [d.id, d.naam]), '45 of 15 minuten'), keuze('Vaardigheid', 'vaardigheid', overzicht.vaardigheden.map((v) => [v.id, v.naam]), 'Alles'));

    function kaart(les) {
      const p = overzicht.profielen.find((x) => x.id === les.profiel), waar = kies.vaardigheid ? overzicht.stappen.find((s) => s.id === K.waarOefenJe(kies.vaardigheid, kies.niveau || overzicht.standaard.niveau, kies.duur || overzicht.standaard.duur)) : null;
      const klaar = les.niveaus.filter((n) => Object.entries(O.stand().lessen).some(([id, x]) => id === `${les.id}/${n}` && x.klaar));
      return maak('li', {}, link(adres({ les: les.id, niveau: kies.niveau, duur: kies.duur }), `voc-kaart p-${p.id}`, plaat(p.plaat, D.SCENE), maak('div', {}, maak('p', { class: 'voc-profiel' }, maak('b', {}, p.kort), ...(p.kort === p.nl ? [] : [maak('span', {}, p.nl)])), en('h3', les.titel), maak('p', {}, les.taak),
        ...(waar ? [maak('p', { class: 'voc-hint' }, icoon('pijl'), maak('span', {}, `${overzicht.vaardigheden.find((v) => v.id === kies.vaardigheid).naam} oefen je bij `, en('b', waar.en)))] : []), ...(klaar.length ? [maak('p', { class: 'voc-hint' }, icoon('vink'), `Klaar op ${klaar.map((n) => niveauVan(n).naam).join(', ')}`)] : []))));
    }
    function toon() {
      const uit = K.zoek(overzicht, kies);
      if (uit.length) { telt.textContent = kies.profiel || kies.niveau || kies.duur || kies.vaardigheid ? `${uit.length} ${uit.length === 1 ? 'praktijkles' : 'praktijklessen'} gevonden.` : ''; rooster.replaceChildren(lijst([], 'voc-kaarten')); rooster.firstChild.append(...uit.map(kaart)); return; }
      const kort = kies.duur === '15'; telt.textContent = '';
      rooster.replaceChildren(maak('div', { class: 'kaart' }, maak('h3', {}, 'Dit zit niet in deze route'), maak('p', {}, kort ? 'In de korte route van 15 minuten zit geen rollenspel en geen bericht. Kies 45 minuten om te spreken of te schrijven.' : 'Op A1 vul je een kaartje in en zeg je de afspraak hardop. Een bericht schrijven doe je op A2 en B1.'), knop(kort ? 'Kies 45 minuten' : 'Kies A2', () => { if (kort) kies.duur = '45'; else kies.niveau = 'a2'; location.href = adres(kies); }, { soort: 'vol' })));
    }

    // Ga verder: alleen als er echt voortgang is
    const open = K.openLes(O.stand().lessen), verder = [];
    if (open) { const [lesId, niveau] = open.split('/'), les = overzicht.lessen.find((l) => l.id === lesId), stand = O.stand().lessen[open], stap = overzicht.stappen.find((s) => s.id === stand.stap); if (les?.niveaus.includes(niveau) && stap) { const p = overzicht.profielen.find((x) => x.id === les.profiel); verder.push(maak('section', { class: 'voc-verder' }, plaat(p.plaat, D.SCENE), maak('div', {}, maak('h2', {}, 'Ga verder met ', en('span', les.titel)), maak('p', {}, `${p.kort}, ${niveauVan(niveau).naam}. Je was bij `, en('span', stap.en), '.')), link(adres({ les: lesId, niveau, duur: stand.duur, vorm: stand.vorm }, stand.stap), 'knop', 'Ga verder', icoon('pijl')))); } }

    document.title = 'Vocational English - English Hub';
    vak.replaceChildren(maak('header', { class: 'voc-kop' }, maak('div', {}, en('h1', overzicht.titel), maak('p', { class: 'voc-onderkop' }, overzicht.ondertitel), maak('p', {}, 'Help een klant, maak een afspraak en lever iets af. Je oefent op je eigen niveau.')), link(docentAdres(), 'knop lijn', icoon('docent'), 'Voor de docent')),
      ...verder, maak('section', { class: 'voc-kiezen' }, maak('h2', {}, 'Kies je profiel'), filters, telt, rooster), maakInstellingen()); toon();
  }


  // ==================== EERST BEKIJKEN ====================

  function toonVooraf(les, begin) {
    const p = overzicht.profielen.find((x) => x.id === les.profiel); let { niveau, duur } = begin; const binnen = maak('div', { class: 'voc-vbinnen' }), knoppen = maak('div', { class: 'voc-start3' });
    document.title = `${les.titel} - Vocational English`;
    const keuze = (naam, rij, nu, doe) => maak('div', { class: 'voc-keus' }, maak('h2', {}, naam), maak('div', { class: 'schakel', role: 'group', 'aria-label': naam }, ...rij.map(([id, ...tekst]) => { const el = maak('button', { type: 'button', 'aria-pressed': `${id === nu}` }, ...tekst); el.addEventListener('click', () => { doe(id); for (const x of el.parentElement.children) x.setAttribute('aria-pressed', `${x === el}`); }); return el; })));
    const niveaus = keuze('Kies je niveau', les.niveausRij.map((n) => [n, maak('b', {}, niveauVan(n).naam), en('span', niveauVan(n).en)]), niveau, (id) => { niveau = id; O.stand().instellingen.niveau = id; O.bewaar(); toon(); });
    const duren = keuze('Kies je tijd', overzicht.duren.map((d) => [d.id, d.naam]), duur, (id) => { duur = id; O.stand().instellingen.duur = id; O.bewaar(); toon(); });
    function toon() {
      const n = niveauVan(niveau), v = les.versies[niveau], d = overzicht.duren.find((x) => x.id === duur), oud = O.stand().lessen[`${les.id}/${niveau}`]; history.replaceState(null, '', adres({ les: les.id, niveau, duur })); zetHulp(metHulp(niveau));
      const regel = (kop, ...inhoud) => maak('div', {}, maak('dt', {}, kop), maak('dd', {}, ...inhoud));
      binnen.replaceChildren(maak('dl', {}, regel('Je werkplek', les.werkplek), regel('De situatie', v.shift.nl), regel('Tijd', `${d.naam}. ${d.nl}`), regel('Hulp met taal', n.steun), regel('Dit heb je nodig', duur === '15' ? 'Een telefoon of laptop. Oortjes zijn handig bij het luisteren.' : 'Een telefoon of laptop. Voor samen oefenen: een klasgenoot, met één scherm of met geprinte rolkaarten.'), regel('Dit lever je af', duur === '15' ? `${niveau === 'a1' ? 'Drie gegevens op een kaart' : 'Een ingevuld formulier'}. Het gaat om ${les.eind}.` : `${n.eind} Het gaat om ${les.eind}.`)));
      const naar = (vorm) => adres({ les: les.id, niveau, duur, vorm }, 'shift'), bezig = oud?.stap && !oud.klaar;
      knoppen.replaceChildren(...(bezig ? [maak('div', { class: 'voc-hervat' }, maak('p', {}, 'Je bent al bezig met deze les. Je was bij ', en('b', overzicht.stappen.find((s) => s.id === oud.stap)?.en ?? ''), '.'), link(adres({ les: les.id, niveau, duur: oud.duur, vorm: oud.vorm }, oud.stap), 'knop', 'Ga verder', icoon('pijl')))] : []),
        startKnop(naar('zelf'), 'spreken', 'Zelf oefenen', 'De computer speelt de klant.', bezig), startKnop(naar('samen'), 'klas', 'Samen oefenen', duur === '15' ? 'Bespreek elke keuze met een klasgenoot.' : 'Met een klasgenoot: rol A en rol B.', bezig), startKnop(docentAdres(les.id, niveau), 'docent', 'Voor de docent', 'Lesplan, antwoorden, digibord en printen.', true));
    }
    const startKnop = (href, beeld, kop, tekst, rustig) => link(href, `voc-startknop${rustig ? ' rustig' : ''}`, icoon(beeld === 'klas' ? 'wissel' : beeld), maak('span', {}, maak('b', {}, kop), maak('span', {}, tekst)));
    vak.replaceChildren(link(adres(), 'link voc-terug', icoon('pijl'), 'Alle profielen'), maak('article', { class: 'voc-vooraf' }, maak('header', {}, plaat(p.plaat, D.SCENE), maak('div', {}, maak('p', { class: 'voc-profiel' }, maak('b', {}, p.kort), ...(p.kort === p.nl ? [] : [maak('span', {}, p.nl)])), en('h1', les.titel), maak('p', { class: 'voc-taak' }, les.taak))), maak('div', { class: 'voc-keuzen' }, niveaus, duren), knoppen, binnen), maakInstellingen());
    toon();
  }


  // ==================== DE LES ====================

  function toonLes(les, begin) {
    const p = overzicht.profielen.find((x) => x.id === les.profiel), { niveau } = begin, v = les.versies[niveau], id = `${les.id}/${niveau}`, engels = niveau === 'b1'; let { duur, vorm } = begin, stap = K.stapIn(overzicht, duur, begin.stap);
    const klant = Object.keys(les.personen).find((x) => x !== les.jij), stand = () => O.les(id), onthoud = (doe) => { doe(O.raakAan(id)); O.bewaar(); };
    document.title = `${les.titel} (${niveau.toUpperCase()}) - Vocational English`; IskGeluid.zetMensen(les.personen); zetHulp(metHulp(niveau));
    const balk = maak('nav', { class: 'voc-stappen', 'aria-label': 'Stappen van de les' }), midden = maak('div', { class: 'voc-stap' }), onder = maak('div', { class: 'voc-onderknoppen' });
    const stappen = () => K.stappenVan(overzicht, duur);

    const vormKeuze = maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Hoe oefen je?' }, ...[['zelf', 'Zelf'], ['samen', 'Samen']].map(([wat, tekst]) => { const el = maak('button', { type: 'button', 'aria-pressed': `${vorm === wat}`, 'data-w': wat }, tekst); el.addEventListener('click', () => { vorm = wat; for (const x of vormKeuze.children) x.setAttribute('aria-pressed', `${x.dataset.w === wat}`); onthoud((s) => { s.vorm = vorm; }); zetAdres(); if (['zeggen', 'rollen'].includes(stap)) toon(false); }); return el; }));
    const duurKeuze = maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Hoeveel tijd heb je?' }, ...overzicht.duren.map((d) => { const el = maak('button', { type: 'button', 'aria-pressed': `${duur === d.id}`, 'data-w': d.id }, `${d.id} min`); el.addEventListener('click', () => { duur = d.id; for (const x of duurKeuze.children) x.setAttribute('aria-pressed', `${x.dataset.w === duur}`); stap = K.stapIn(overzicht, duur, stap); onthoud((s) => { s.duur = duur; }); zetAdres(); toon(false); }); return el; }));
    const hulp = schuif('Nederlandse hulp', metHulp(niveau), (aan) => { O.stand().instellingen.hulp = aan; O.bewaar(); zetHulp(aan); }, 'uitleg');
    const zetAdres = () => history.replaceState(null, '', adres({ les: les.id, niveau, duur, vorm }, stap));

    function naar(nieuw) { IskGeluid.stop(); stap = nieuw; zetAdres(); toon(true); }
    function toonBalk() {
      const rij = stappen(), nu = rij.findIndex((s) => s.id === stap);
      balk.replaceChildren(lijst(rij.map((s, i) => { const el = maak('button', { type: 'button', ...(s.id === stap && { 'aria-current': 'step' }) }, maak('span', { class: 'voc-stnr' }, `${i + 1}`), maak('span', { class: 'voc-stnaam' }, en('b', s.en), maak('span', {}, `${s.min} min`))); el.addEventListener('click', () => naar(s.id)); return el; }), '', 'ol'));
      const vorige = rij[(stap === 'klaar' ? rij.length : nu) - 1], volgende = stap === 'klaar' ? null : rij[nu + 1] ?? { id: 'klaar', nl: 'Bekijk hoe het ging' };
      onder.replaceChildren(...(vorige ? [knop('Vorige', () => naar(vorige.id), { klas: 'voc-vorige' })] : [link(adres({ les: les.id, niveau, duur }), 'knop lijn', 'Terug')]), ...(volgende ? [maak('button', { type: 'button', class: 'knop' }, volgende.id === 'klaar' ? 'Bekijk hoe het ging' : maak('span', {}, 'Volgende: ', en('span', volgende.en)), icoon('pijl'))] : []));
      if (volgende) onder.lastChild.addEventListener('click', () => naar(volgende.id));
    }
    function toon(metFocus) {
      IskGeluid.stop(); const s = overzicht.stappen.find((x) => x.id === stap); toonBalk();
      const kop = stap === 'klaar' ? maak('h2', { tabindex: '-1' }, 'Zo ging het') : maak('h2', { tabindex: '-1' }, en('span', s.en), maak('span', { class: 'voc-stnl' }, s.nl));
      midden.className = `voc-stap s-${stap}`; midden.replaceChildren(kop, ...STAPPEN[stap]());
      onthoud((x) => { if (stap !== 'klaar') x.stap = stap; else if (x.d && x.f) x.klaar = true; x.duur = duur; x.vorm = vorm; });
      if (metFocus) { kop.focus({ preventScroll: true }); vak.scrollIntoView({ block: 'start' }); }
    }

    // De vragen van een stap. Wat je al deed, blijft staan. Met de knop onderaan doe je ze opnieuw.
    function maakVragen(rij, { manier = () => null, vanaf = 1, naElke } = {}) {
      const bak = maak('div', { class: 'voc-vragen' });
      const bouw = () => { bak.replaceChildren(...rij.map((x, i) => D.maakVraag(x, { nr: vanaf + i, engels, stand: stand().v?.[x.id], bijKlaar: (goed) => { onthoud((s) => { (s.v ??= {})[x.id] = { g: goed, ...(x.deel === 'luisteren' && { m: manier() }) }; }); if (x.woord) { const st = O.stand(); st.zwak = goed ? K.haalWeg(st.zwak, les.id, x.woord) : K.voegToe(st.zwak, les.id, x.woord); O.bewaar(); } naElke?.(x); toonOpnieuw(); } })), opnieuw); toonOpnieuw(); };
      const opnieuw = knop('Maak deze vragen opnieuw', () => { onthoud((s) => { for (const x of rij) delete s.v?.[x.id]; }); bouw(); bak.querySelector('button').focus(); }, { beeld: 'wissel' }), toonOpnieuw = () => { opnieuw.hidden = !rij.every((x) => stand().v?.[x.id]); };
      bouw(); return bak;
    }
    const naast = (links, rechts) => maak('div', { class: 'voc-naast' }, maak('div', {}, ...links), maak('aside', { 'aria-label': 'Werkdocumenten' }, ...rechts));

    const STAPPEN = {
      // ---------- 1. Your shift ----------
      shift() {
        const woorden = K.vragenBij(v, 'shift', duur);
        return [maak('div', { class: 'voc-dienst' }, plaat(p.plaat, D.SCENE), maak('div', {}, en('p', v.shift.rol, { class: 'voc-groot' }), maak('h3', {}, 'Het probleem'), en('p', v.shift.probleem), maak('h3', {}, 'Dit moet af'), en('p', v.shift.klaar), nl(v.shift.nl))),
          ...(woorden.length ? [maak('h3', { class: 'voc-tussen' }, 'Twee vragen over woorden'), maakVragen(woorden)] : [])];
      },

      // ---------- 2. Words at work ----------
      woorden() {
        const kaarten = v.woorden.map((w) => { const x = les.woorden[w], nlTekst = maak('span', { class: 'voc-nlwoord' }, x.nl), nlZin = maak('span', { class: 'voc-nlwoord' }, x.zinNl), toonNl = knop('Nederlands', () => { li.classList.toggle('open'); toonNl.setAttribute('aria-expanded', `${li.classList.contains('open')}`); }, { klas: 'voc-toonnl', 'aria-expanded': 'false' }), li = maak('div', { class: 'voc-woord' }, ...(x.beeld ? [plaat(x.beeld)] : []), maak('div', {}, maak('p', {}, en('b', x.en), nlTekst), maak('p', {}, en('span', x.zin), nlZin)), maak('div', { class: 'voc-woordknop' }, D.maakLuister(D.zeg(`woord/${les.id}/${w}`, '', x.en)), D.maakLuister(D.zeg(`zin/${les.id}/${w}`, '', x.zin), `de zin: ${x.zin}`), toonNl)); li.querySelectorAll('.voc-hoor')[1].append(maak('span', {}, 'zin')); li.querySelectorAll('.voc-hoor')[0].append(maak('span', {}, 'woord')); return li; });
        const oefen = maak('div'), test = knop('Test jezelf op alle woorden', () => { oefen.replaceChildren(maakWoordtest(v.woorden.map((w) => ({ les, woord: w })))); oefen.querySelector('h3').focus(); }, { beeld: 'woorden' });
        return [maak('p', {}, 'Lees en beluister de woorden. Maak daarna de vragen.'), lijst(kaarten, 'voc-woorden'), maak('section', { class: 'voc-zinnen' }, maak('h3', {}, 'Handige zinnen'), lijst(v.zinnen.map(([a, b], i) => [D.maakLuister(D.zeg(`${v.id}/zin${i + 1}`, '', a)), maak('span', {}, en('b', a), maak('span', { class: 'voc-nl' }, b))]))), maak('h3', { class: 'voc-tussen' }, 'Gebruik de woorden'), maakVragen(K.vragenBij(v, 'woorden', duur)), maak('div', { class: 'knoppen' }, test), oefen];
      },

      // ---------- 3. Listen & check ----------
      luisteren() {
        const rij = K.vragenBij(v, 'luisteren', duur), hoofd = rij.filter((x) => x.hoofd), rest = rij.filter((x) => !x.hoofd), later = maak('div', { class: 'voc-later' }), speler = D.maakSpeler(les, v), melding = maak('p', { class: 'zacht' }, 'Daarna krijg je het werkdocument en de andere vragen.');
        const toonRest = () => { melding.remove(); later.replaceChildren(maak('h3', { class: 'voc-tussen' }, 'Gebruik nu ook het werkdocument'), naast([maakVragen(rest, { manier: speler.manier, vanaf: 2 })], D.maakDocumenten(v, v.toon))); };
        const uit = [maak('p', {}, 'Luister eerst naar het hele gesprek. Je hoort alleen het begin: de oplossing zoek jij straks zelf.'), speler.el, maakVragen(hoofd, { manier: speler.manier, naElke: () => { if (!later.childElementCount) toonRest(); } }), melding, later];
        if (stand().v?.[hoofd[0].id]) toonRest(); return uit;
      },

      // ---------- 4. What would you say? ----------
      zeggen() {
        const klantNaam = les.personen[klant].naam;
        return [maak('p', {}, vorm === 'samen' ? `Bespreek elke keuze samen. Wat zegt ${les.personen[les.jij].naam}? Kies pas als jullie het eens zijn.` : `Jij bent ${les.personen[les.jij].naam}. Kies wat je tegen ${klantNaam} zegt. ${klantNaam} reageert op jouw keuze.`), naast([D.maakGesprek(v.dialoog, { les, versie: v, bijKlaar: (r) => onthoud((s) => { s.d = r; if (v.taak.uitkomsten) s.uit = r.uit; }) })], D.maakDocumenten(v, v.toon))];
      },

      // ---------- 5. Role play ----------
      rollen() { return vorm === 'zelf' ? rollenZelf() : rollenSamen(); },

      // ---------- 6. Finish the job ----------
      afronden() { return maakAfronden(); },

      // ---------- 7. Exit ticket ----------
      exit() {
        const veld = maak('textarea', { rows: '3', lang: 'en', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Jouw Engelse zin' }); veld.value = O.tekst(id, 'exit') || v.exit.begin.replace(/\s*…$|\?$/g, (m) => (m === '?' ? '?' : ' ')); veld.addEventListener('input', () => O.zetTekst(id, 'exit', veld.value));
        const hardop = zelfcheck('exit', ['Ik heb mijn zin opgeschreven of hardop gezegd.', 'Ik heb hem nog een keer rustig nagelezen.']);
        return [maak('p', {}, v.exit.nl), veld, hardop, maak('h3', { class: 'voc-tussen' }, 'Is de afspraak compleet?'), maak('p', {}, 'Kijk naar je formulier. Weet de klant nu dit?'), zelfcheck('compleet', v.exit.check)];
      },

      klaar() { return maakUitslag(); },
    };

    // Een lijstje dat je zelf afvinkt. Alleen de vinkjes worden bewaard, niet je tekst.
    function zelfcheck(sleutel, punten) {
      const gedaan = () => (stand().zelf ??= {})[sleutel] ?? [];
      return maak('div', { class: 'voc-check' }, ...punten.map((tekst, i) => { const el = maak('input', { type: 'checkbox', autocomplete: 'off' }); el.checked = gedaan().includes(i); el.addEventListener('change', () => onthoud((s) => { const rij = new Set((s.zelf ??= {})[sleutel] ?? []); if (el.checked) rij.add(i); else rij.delete(i); s.zelf[sleutel] = [...rij]; })); return maak('label', {}, el, maak('span', {}, tekst)); }));
    }

    function rollenZelf() {
      const andere = v.solo.wie?.[klant];
      return [maak('p', {}, 'Oefen nu met een nieuwe situatie. ', v.solo.nl), naast([D.maakGesprek(v.solo, { les, versie: v, voor: 'solo-', naam: andere, bijKlaar: (r) => onthoud((s) => { s.s = r; }) })], D.maakDocumenten(v, v.solo.toon)), maak('p', { class: 'zacht' }, 'Dit is een extra oefening. Bij de volgende stap ga je verder met de afspraak uit stap 4.')];
    }

    function rollenSamen() {
      let ronde = 0, open = ''; const bord = maak('div', { class: 'voc-rollen' }), controle = maak('div', { class: 'voc-controle' }), klad = maak('textarea', { rows: '4', 'aria-label': 'Kladblok voor deze ronde', autocomplete: 'off', spellcheck: 'false' });
      const namen = { a: D.rolNaam(les, 'a'), b: D.rolNaam(les, 'b') };
      const rondeKeuze = maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Kies de ronde' }, ...[0, 1].map((n) => { const el = maak('button', { type: 'button' }, n ? 'Ronde 2: wissel van rol' : 'Ronde 1'); el.addEventListener('click', () => { ronde = n; open = ''; klad.value = ''; toonRollen(); toonControle(); }); return el; }));
      function toonRollen() {
        [...rondeKeuze.children].forEach((el, i) => el.setAttribute('aria-pressed', `${i === ronde}`));
        if (open) { bord.replaceChildren(D.rolkaart(les, v, ronde, open), knop('Verberg deze rol', () => { const oud = open; open = ''; toonRollen(); bord.querySelector(`[data-rol="${oud}"]`).focus(); }, { soort: 'vol', beeld: 'sluit' })); return; }
        bord.replaceChildren(maak('p', {}, 'De twee kaarten zijn verborgen. Lees om de beurt je eigen kaart. Geef daarna het scherm door.'), maak('div', { class: 'voc-tweerol' }, ...['a', 'b'].map((rol) => knop(`Toon rol ${rol.toUpperCase()}: ${namen[rol].naam}`, () => { open = rol; toonRollen(); bord.querySelector('button').focus({ preventScroll: true }); bord.scrollIntoView({ block: 'nearest' }); }, { beeld: 'uitleg', 'data-rol': rol }))));
      }
      function toonControle() {
        const q = v.rondes[ronde].controle; controle.replaceChildren(maak('h3', { class: 'voc-tussen' }, `Controleer jullie afspraak van ronde ${ronde + 1}`), D.maakVraag(q, { engels, bijKlaar: () => onthoud((s) => { const rij = new Set(s.rol ?? []); rij.add(ronde); s.rol = [...rij]; }) }), ...(ronde === 0 ? [maak('p', {}, 'Klaar? Doe het gesprek nog een keer. Wissel van rol. Er verandert iets, dus luister goed.'), knop('Start ronde 2', () => { rondeKeuze.children[1].click(); rondeKeuze.scrollIntoView({ block: 'center' }); rondeKeuze.children[1].focus({ preventScroll: true }); }, { beeld: 'wissel' })] : []));
      }
      toonRollen(); toonControle();
      return [maak('p', {}, 'Voer het gesprek met een klasgenoot. Jullie weten allebei iets anders. Stel dus vragen, en lees je kaart niet voor.'), rondeKeuze, bord, maak('div', { class: 'knoppen' }, knop('Print rol A', () => D.drukAf([D.bladRol(les, niveau, ronde, 'a')]), { beeld: 'print' }), knop('Print rol B', () => D.drukAf([D.bladRol(les, niveau, ronde, 'b')]), { beeld: 'print' }), knop('Print A en B op één vel', () => D.drukAf([D.bladSamen(les, niveau, ronde)]), { beeld: 'print' })),
        maak('label', { class: 'veld voc-klad' }, maak('span', {}, 'Kladblok. Dit wordt niet bewaard en is leeg als je een nieuwe ronde begint.'), klad), controle, maak('h3', { class: 'voc-tussen' }, 'Hoe ging het praten?'), zelfcheck('rol', ['Ik heb minstens twee vragen gesteld.', 'Ik heb gereageerd op wat de ander zei.', 'We hebben de afspraak aan het eind herhaald.'])];
    }

    function maakAfronden() {
      const { taak } = v; let uit = stand().uit ?? null, pogingen = 0; const velden = new Map(), meld = maak('p', { class: 'voc-uitslag', role: 'status' }), vakje = maak('div', { class: 'voc-velden' }), model = maak('div');
      const bekend = Boolean(stand().d), wieIs = maak('p', {}, taak.nl);
      const uitkomst = taak.uitkomsten ? maak('fieldset', { class: 'voc-uitkomst' }, maak('legend', {}, 'Wat hebben jullie afgesproken?'), ...Object.entries(taak.uitkomsten).map(([k, tekst]) => { const el = maak('input', { type: 'radio', name: 'voc-uit', value: k, autocomplete: 'off' }); el.checked = uit === k; el.addEventListener('change', () => { uit = k; onthoud((s) => { s.uit = k; delete s.f; }); toonVelden(); meld.replaceChildren(); model.replaceChildren(); toonModel(); }); return maak('label', {}, el, maak('span', {}, tekst)); })) : null;
      function toonVelden() {
        velden.clear(); vakje.replaceChildren(...taak.velden.map((f) => {
          const naam = D.nieuwId('veld'), tip = maak('p', { class: 'voc-tip', id: `${naam}-tip` }); let lees;
          const label = [en('span', f.label), ...(f.nl && f.nl !== f.label ? [maak('span', { class: 'zacht' }, ` (${f.nl})`)] : [])];
          let el; if (f.opties) { const rij = f.opties.map((o) => { const r = maak('input', { type: 'radio', name: naam, value: o, autocomplete: 'off' }); r.addEventListener('change', () => leeg()); return r; }); el = maak('fieldset', { 'aria-describedby': `${naam}-tip` }, maak('legend', {}, ...label), maak('div', { class: 'voc-keuzerij', lang: 'en' }, ...rij.map((r) => maak('label', {}, r, maak('span', {}, r.value))))); lees = () => rij.find((r) => r.checked)?.value ?? ''; } else { const inp = maak('input', { type: 'text', id: naam, lang: 'en', autocomplete: 'off', spellcheck: 'false', 'aria-describedby': `${naam}-tip` }); inp.value = O.tekst(id, `veld-${f.id}`); inp.addEventListener('input', () => { O.zetTekst(id, `veld-${f.id}`, inp.value); leeg(); }); el = maak('div', {}, maak('label', { for: naam }, ...label), inp); lees = () => inp.value; }
          const heel = maak('div', { class: 'voc-veld' }, el, tip), leeg = () => { tip.replaceChildren(); heel.classList.remove('goed', 'fout'); }; velden.set(f.id, { f, lees, tip, heel }); return heel;
        }));
        if (taak.uitkomsten && !uit) vakje.replaceChildren(maak('p', { class: 'zacht' }, 'Kies eerst wat jullie hebben afgesproken. Dan verschijnt het formulier.')); controleer.hidden = Boolean(taak.uitkomsten && !uit);
      }
      const controleer = knop('Controleer het formulier', () => {
        pogingen += 1; let goed = 0; for (const { f, lees, tip, heel } of velden.values()) { const ok = K.veldGoed(f, lees(), uit); if (ok) goed += 1; heel.classList.toggle('goed', ok); heel.classList.toggle('fout', !ok); tip.replaceChildren(icoon(ok ? 'vink' : 'uitleg'), maak('span', {}, ok ? 'Goed.' : `Nog niet. ${f.tip}`, ...(!ok && pogingen > 2 ? [' Het antwoord is ', en('b', K.bij(f.goed, uit)), '.'] : []))); }
        const alles = goed === velden.size; meld.className = `voc-uitslag ${alles ? 'goed' : 'fout'}`; meld.replaceChildren(icoon(alles ? 'vink' : 'uitleg'), maak('span', {}, alles ? 'Alles klopt. Het formulier is klaar.' : `${goed} van de ${velden.size} velden kloppen. Verander de andere en controleer opnieuw.`));
        onthoud((s) => { s.f = { goed: Math.max(goed, s.f?.goed ?? 0), eerste: s.f?.eerste ?? goed, totaal: velden.size }; });
      }, { soort: 'vol', beeld: 'vink' });
      toonVelden();
      const delen = [wieIs, ...(bekend ? [] : [maak('p', { class: 'voc-let' }, icoon('uitleg'), maak('span', {}, 'Je hebt het gesprek van stap 4 nog niet gevoerd. Daarin maak je de afspraak. ', maak('button', { type: 'button', class: 'link' }, 'Ga naar het gesprek')))]), ...(uitkomst ? [uitkomst] : [])];
      const formulier = maak('section', { class: 'voc-form' }, en('h3', taak.titel), maak('p', { class: 'zacht' }, duur === '45' ? `Gebruik de afspraak met ${taak.aan} uit stap 4 en ronde 1, niet die uit ronde 2.` : `Gebruik de afspraak met ${taak.aan} uit het gesprek.`), vakje, controleer, meld);
      const rechts = D.maakDocumenten(v, v.toon), einde = [];

      if (duur === '15') einde.push(maak('h3', { class: 'voc-tussen' }, 'Is de afspraak compleet?'), zelfcheck('compleet', v.exit.check));
      else if (taak.mondeling) einde.push(maak('section', { class: 'voc-form' }, maak('h3', {}, 'Zeg de afspraak hardop'), maak('p', {}, `Vertel ${taak.aan} wat jullie hebben afgesproken. Gebruik je kaart. Zeg het tegen een klasgenoot of tegen je docent.`), D.uitleg('Luister naar een voorbeeld', maak('p', {}, D.maakLuister(D.zeg(`${v.id}/voorbeeld`, les.jij, taak.mondeling)), ' ', en('span', taak.mondeling))), zelfcheck('mond', ['Ik heb de afspraak hardop gezegd, met of zonder hulp van de kaart.'])));
      else einde.push(maakBericht());

      function maakBericht() {
        const b = taak.bericht, veld = maak('textarea', { rows: engels ? '10' : '7', lang: 'en', spellcheck: 'false', autocomplete: 'off', 'aria-label': `Jouw bericht aan ${taak.aan}` }), telt = maak('p', { class: 'zacht', role: 'status' }), melding = maak('span', { class: 'zacht', role: 'status' }); veld.value = O.tekst(id, 'bericht');
        const tel = (bewaar) => { const n = K.telWoorden(veld.value); telt.textContent = `${n} ${n === 1 ? 'woord' : 'woorden'}. De richtlijn is ongeveer ${b.woorden.join(' tot ')} woorden.`; if (bewaar) { O.zetTekst(id, 'bericht', veld.value); onthoud((s) => { s.ber = n; }); toonModel(); } }; veld.addEventListener('input', () => tel(true));
        const kopieer = knop('Kopieer', async () => { try { await navigator.clipboard.writeText(veld.value); melding.textContent = 'Gekopieerd.'; } catch { veld.select(); melding.textContent = 'Kopiëren lukt hier niet. De tekst is geselecteerd: druk op Ctrl en C.'; } }, { beeld: 'werkblad' });
        const print = knop('Print mijn werk', () => D.drukAf([D.maakBlad(les, niveau, '', [maak('p', { class: 'voc-pnaam' }, 'Naam: ', maak('span', {}), ' Klas: ', maak('span', { class: 'kort' })), en('h2', taak.titel), maak('dl', { class: 'voc-pwerk' }, ...[...velden.values()].map(({ f, lees }) => maak('div', {}, en('dt', f.label), en('dd', lees() || '–')))), maak('h3', {}, 'Mijn bericht'), maak('p', { class: 'voc-ptekst', lang: 'en' }, veld.value || '–')], { voet: 'De klant en de gegevens in deze opdracht zijn verzonnen.' })]), { beeld: 'print' });
        setTimeout(() => toonModel()); tel(false);
        return maak('section', { class: 'voc-form' }, maak('h3', {}, 'Schrijf je bericht'), maak('p', {}, b.opdracht), D.uitleg('Hulp: begin zo', lijst(b.starters.map((s) => en('span', s)))), veld, telt, maak('p', { class: 'zacht' }, 'Lukt het met minder woorden? Dat mag, als alles erin staat. Laat het dan aan je docent zien. Je tekst blijft alleen in dit tabblad en wordt nergens naartoe gestuurd.'), maak('div', { class: 'knoppen' }, kopieer, print, melding), maak('h3', { class: 'voc-tussen' }, 'Controleer je bericht zelf'), zelfcheck('ber', b.check), model);
      }
      function toonModel() {
        if (!taak.model) return; const n = K.telWoorden(O.tekst(id, 'bericht')) || stand().ber || 0;
        if (!uit || n < 15) { model.replaceChildren(maak('p', { class: 'zacht' }, 'Schrijf eerst zelf minstens een paar zinnen. Daarna kun je hier een mogelijk antwoord bekijken.')); return; }
        if (model.querySelector('details')) return; model.replaceChildren(D.uitleg('Bekijk een mogelijk antwoord', maak('p', {}, 'Jouw bericht mag heel anders zijn. Vergelijk vooral: staat alles erin?'), maak('div', { class: 'voc-model', lang: 'en' }, ...taak.model[uit].split('\n\n').map((t) => maak('p', {}, t)))));
      }
      const uitvoer = [...delen, naast([formulier, ...einde], rechts)]; if (!bekend) delen[1].querySelector('button').addEventListener('click', () => naar('zeggen')); return uitvoer;
    }

    // ---------- Zo ging het: drie dingen apart ----------
    function maakUitslag() {
      const s = stand(), sc = K.score(v, s.v), DEEL = { woorden: 'Woorden', luisteren: 'Luisteren', document: 'Werkdocument' }, luister = sc.delen.luisteren, zwak = O.stand().zwak.filter((x) => x.les === les.id && v.woorden.includes(x.woord));
      const luisterTekst = !luister.gedaan ? '' : K.isGeluisterd(v, s.v) ? 'Je luisterde zonder de tekst te lezen.' : sc.gelezen ? 'Bij het luisteren las je de tekst mee. Dat telt als lezen, niet als luisteren.' : sc.voorgelezen ? 'Je docent las de tekst voor.' : sc.gehoord ? '' : 'Je hebt het gesprek niet afgeluisterd. Deze vragen tellen dus niet als luisteren.';
      const gedaan = (ok, tekst) => maak('span', { class: `voc-gedaan${ok ? ' ja' : ''}` }, icoon(ok ? 'vink' : 'uitleg'), maak('span', {}, tekst)), regels = [];
      regels.push(gedaan(Boolean(s.d), s.d ? `Gesprek met keuzes: ${s.d.goed} van de ${s.d.totaal} in één keer goed` : 'Gesprek met keuzes: nog niet gedaan'));
      if (duur === '45') regels.push(gedaan(Boolean(s.s || s.rol?.length), s.rol?.length ? `Rollenspel: ${s.rol.length === 2 ? 'twee rondes' : 'één ronde'} gedaan` : s.s ? 'Tweede situatie: zelf geoefend met de computer' : 'Rollenspel: nog niet gedaan'));
      regels.push(gedaan(Boolean(s.f && s.f.goed === s.f.totaal), s.f ? `Formulier: ${s.f.goed} van de ${s.f.totaal} velden goed` : 'Formulier: nog niet ingevuld'));
      if (duur === '45') regels.push(v.taak.mondeling ? gedaan(Boolean(s.zelf?.mond?.length), s.zelf?.mond?.length ? 'Afspraak hardop gezegd' : 'Afspraak hardop zeggen: nog niet gedaan') : gedaan(s.ber > 0, s.ber > 0 ? `Bericht geschreven: ${s.ber} woorden` : 'Bericht: nog niet geschreven'));
      const punten = { ...s.rub }, oefen = maak('div'), rij = overzicht.niveaus.filter((n) => les.niveausRij.includes(n.id)), hoger = rij[rij.findIndex((n) => n.id === niveau) + 1];
      return [maak('div', { class: 'voc-drie' },
        maak('section', { class: 'kaart' }, maak('h3', {}, 'Vragen'), maak('p', { class: 'voc-cijfer' }, maak('b', {}, `${sc.goed}`), ` van de ${sc.totaal} in één keer goed`), lijst(Object.entries(sc.delen).map(([k, x]) => `${DEEL[k]}: ${x.goed} van de ${x.totaal}${x.gedaan < x.totaal ? ` (${x.totaal - x.gedaan} nog niet gemaakt)` : ''}`)), ...(luisterTekst ? [maak('p', { class: 'zacht' }, luisterTekst)] : [])),
        maak('section', { class: 'kaart' }, maak('h3', {}, 'Praktijktaak'), lijst(regels, 'voc-regels'), maak('p', { class: 'zacht' }, 'De computer kijkt je bericht en je uitspraak niet na. Dat doen jij en je docent.')),
        maak('section', { class: 'kaart breed3' }, maak('h3', {}, 'Beoordeling door je docent'), maak('p', { class: 'zacht' }, 'Je docent vult dit in, bijvoorbeeld na het rollenspel. Het is geen cijfer.'), D.uitleg('Open de beoordeling', D.maakRubric(overzicht.rubric, punten, (x) => onthoud((st) => { st.rub = { ...x }; }))))),
        ...(zwak.length ? [maak('section', { class: 'kaart' }, maak('h3', {}, 'Deze woorden waren lastig'), en('p', zwak.map((x) => les.woorden[x.woord].en).join(', ')), knop('Oefen deze woorden', () => { oefen.replaceChildren(maakWoordtest(zwak.map((x) => ({ les, woord: x.woord })))); oefen.querySelector('h3').focus(); }, { soort: 'vol', beeld: 'woorden' }), oefen)] : []),
        maak('section', { class: 'voc-hierna' }, maak('h3', {}, 'Wat wil je nu doen?'), maak('div', { class: 'knoppen' }, ...(hoger ? [link(adres({ les: les.id, niveau: hoger.id, duur }), 'knop', `Doe deze les op ${hoger.naam}`)] : []), link(adres(), 'knop lijn', 'Kies een ander profiel'), knop('Begin deze les opnieuw', () => { O.wisLes(id); naar('shift'); }, { beeld: 'wissel' })))];
    }

    // Woorden opnieuw oefenen. Goed? Dan gaat het woord van je lijst af.
    function maakWoordtest(rij) {
      const bak = maak('section', { class: 'voc-test' }); let nu = 0, goed = 0;
      function toonWoord() {
        if (nu >= rij.length) { bak.replaceChildren(maak('h3', { tabindex: '-1' }, 'Klaar met de woorden'), maak('p', {}, `${goed} van de ${rij.length} in één keer goed.${goed < rij.length ? ' De andere woorden blijven op je oefenlijst.' : ''}`)); bak.firstChild.focus({ preventScroll: true }); return; }
        const { woord } = rij[nu], q = K.maakWoordvraag(les.woorden, woord, v.woorden), kop = maak('h3', { tabindex: '-1' }, `Woord ${nu + 1} van ${rij.length}: `, en('b', les.woorden[woord].en)), uit = maak('p', { class: 'voc-uitslag', role: 'status' }); let fout = false;
        const klaar = (ok) => { const st = O.stand(); if (ok) goed += 1; st.zwak = ok ? K.haalWeg(st.zwak, les.id, woord) : K.voegToe(st.zwak, les.id, woord); O.bewaar(); opties.forEach((el) => { el.disabled = true; }); uit.className = 'voc-uitslag goed'; uit.replaceChildren(icoon('vink'), maak('span', {}, maak('b', {}, 'Goed. '), en('span', les.woorden[woord].zin))); const door = knop(nu + 1 < rij.length ? 'Volgend woord' : 'Klaar', () => { nu += 1; toonWoord(); }, { soort: 'vol' }); bak.append(door); door.focus({ preventScroll: true }); };
        const opties = q.opties.map((o) => { const el = maak('button', { type: 'button', class: 'voc-optie' }, maak('span', {}, o)); el.addEventListener('click', () => { if (o === q.goed) return klaar(!fout); fout = true; el.disabled = true; el.classList.add('fout'); el.append(maak('span', { class: 'voc-merk' }, icoon('sluit'), 'Nog niet')); uit.className = 'voc-uitslag fout'; uit.replaceChildren(icoon('uitleg'), maak('span', {}, 'Nog niet. Kies opnieuw.')); return undefined; }); return el; });
        bak.replaceChildren(maak('div', { class: 'voc-testkop' }, kop, D.maakLuister(D.zeg(`woord/${les.id}/${woord}`, '', les.woorden[woord].en))), lijst(opties, 'voc-opties'), uit); kop.focus({ preventScroll: true });
      }
      toonWoord(); return bak;
    }

    vak.replaceChildren(maak('header', { class: 'voc-lkop' }, link(adres({ les: les.id, niveau, duur }), 'link voc-terug', icoon('pijl'), 'Over deze les'), maak('div', {}, en('h1', les.titel), maak('p', {}, merk(niveau), ' ', maak('span', { class: 'zacht' }, `${p.kort}, jij bent `, en('span', les.personen[les.jij].naam)))), maak('div', { class: 'voc-lknoppen' }, vormKeuze, duurKeuze, hulp)), balk, midden, onder, maakInstellingen());
    addEventListener('hashchange', () => { const nieuw = location.hash.slice(1); if (nieuw && nieuw !== stap) { stap = nieuw === 'klaar' ? 'klaar' : K.stapIn(overzicht, duur, nieuw); toon(true); } });
    zetAdres(); toon(false);
  }


  // ==================== START ====================

  async function start(ov) {
    overzicht = ov; await IskGeluid.begin({}, 'vocational'); IskGeluid.zetStem(O.stand().instellingen.stem ?? '');
    const lesId = vraag.get('les'), meta = overzicht.lessen.find((l) => l.id === lesId);
    if (lesId && !meta) return toonMelding('Deze les bestaat niet', 'Misschien is de link niet compleet. Kies een les uit het overzicht.', adres(), 'Naar alle profielen');
    if (!meta) return toonOverzicht();
    const les = await haal(`vocational/lessen/${lesId}.json`), voorkeur = O.stand().instellingen; les.niveausRij = meta.niveaus;
    const kiesUit = (rij, ...wensen) => wensen.find((w) => rij.includes(w)) ?? rij[0], niveau = kiesUit(meta.niveaus, vraag.get('niveau'), voorkeur.niveau, overzicht.standaard.niveau), duur = kiesUit(overzicht.duren.map((d) => d.id), vraag.get('duur'), voorkeur.duur, overzicht.standaard.duur);
    if (!location.hash) return toonVooraf(les, { niveau, duur });
    return toonLes(les, { niveau, duur, vorm: vraag.get('vorm') === 'samen' ? 'samen' : 'zelf', stap: location.hash.slice(1) });
  }
  // Kom je terug met de knop Terug van je browser? Dan laden we de pagina opnieuw, zodat je voortgang klopt.
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  begin(start, 'vocational/overzicht.json');
})();
