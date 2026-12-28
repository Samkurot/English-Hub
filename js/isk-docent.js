'use strict';

// ISK English voor docenten (isk-docent.html).
//   isk-docent.html?thema=people      alles over een thema: doel, lesplan, transcript, antwoorden en printen
//      &niveau=a1&blad=rollen         welke groep en welk blad er al gekozen zijn bij het printen
//      #printen of #transcript        ga meteen naar dat stuk van de pagina
//   isk-docent.html?bord=people       het digibord, zonder antwoorden. #2 opent scherm 2.
//   isk-docent.html?deel=beheer       vertalingen nakijken, aantallen en geluid
//
// De teksten voor docenten staan in isk/docent. De lessen zelf staan in isk/lessen.

(() => {
  const O = IskOefeningen, N = IskNakijken, B = IskBladen, { en, plaat, teken, alsLijst } = O;
  const vak = document.getElementById('isk-docent'), vraag = new URLSearchParams(location.search);
  const opSite = location.pathname.endsWith('.html') || location.pathname.endsWith('/'), hier = location.pathname;
  const lesAdres = (id) => `${opSite ? 'isk.html' : '/isk'}${id ? `?les=${id}` : ''}`;
  const NIVEAU = { 'pre-a1': 'Groep 1', a1: 'Groep 2', a2: 'Groep 3' };
  let overzicht, woorden;

  const link = (adres, klas, ...binnen) => maak('a', { href: adres, class: klas }, ...binnen);
  const actie = (tekst, doe, { lijn = true, icoontje } = {}) => { const el = maak('button', { type: 'button', class: `knop${lijn ? ' lijn' : ''}` }, ...(icoontje ? [teken(icoontje)] : []), tekst); el.addEventListener('click', doe); return el; };
  const kaart = (kop, ...binnen) => maak('section', { class: 'kaart isk-dkaart' }, ...(kop ? [maak('h2', {}, kop)] : []), ...binnen);
  const metNaam = (id, element) => { element.id = id; return element; };
  const uitklap = (kop, ...binnen) => maak('details', { class: 'isk-dopen' }, maak('summary', {}, teken('omlaag'), kop), ...binnen);
  const merkje = (niveau) => maak('span', { class: `isk-niveau n-${niveau.id}`, lang: 'en' }, niveau.naam);
  const lijst = (rijen, klas = 'isk-dlijst', soort = 'ul') => alsLijst(soort, rijen, klas);

  const meld = maak('p', { role: 'status', class: 'isk-dmelding' });
  async function kopieer(adres) {
    const heel = new URL(adres, location.href).href;
    try { await navigator.clipboard.writeText(heel); meld.textContent = opEigenComputer() ? 'De link is gekopieerd. Let op: deze link werkt alleen op deze computer.' : 'De link is gekopieerd. Plak hem in een bericht aan je klas.'; }
    catch { prompt('Kopieer deze link:', heel); }
    clearTimeout(kopieer.klok); kopieer.klok = setTimeout(() => { meld.textContent = ''; }, 7000);
  }
  const opEigenComputer = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);


  // ==================== EEN THEMA ====================

  const maakKeuze = (gekozen) => maak('nav', { class: 'isk-dkeuze geenprint', 'aria-label': 'Kies een onderwerp' }, lijst([
    ...overzicht.themas.map((th) => { const el = link(`${hier}?thema=${th.id}`, '', maak('span', { class: 'isk-dnr' }, th.nr), en('span', th.en)); if (th.id === gekozen) el.setAttribute('aria-current', 'page'); return el; }),
    (() => { const el = link(`${hier}?deel=beheer`, '', teken('instel'), 'Vertalingen en beheer'); if (gekozen === 'beheer') el.setAttribute('aria-current', 'page'); return el; })(),
  ], ''));

  function maakNiveau({ les, niveau }, th, d) {
    const taak = les.stappen.filter((s) => s.soort === 'taak'), gesloten = les.stappen.filter(N.isGesloten).length, adres = lesAdres(les.id);
    return maak('section', { class: 'isk-dniveau' },
      maak('header', {}, merkje(niveau), maak('h3', {}, NIVEAU[niveau.id], ': ', en('span', niveau.en))),
      maak('p', {}, d.doelen[niveau.id]), maak('p', { class: 'zacht' }, `Ongeveer ${les.minuten} minuten, ${gesloten} oefeningen en ${taak.length === 1 ? 'één opdracht' : `${taak.length} opdrachten`} om te praten${taak.length > 1 ? ' en te schrijven' : ''}`),
      maak('div', { class: 'knoppen' }, link(adres, 'knop', 'Open de les'), actie('Kopieer de link', () => kopieer(adres), { icoontje: 'link' })),
      maak('h4', {}, 'Dit doet deze groep'), maak('p', {}, d.groepen[niveau.id]),
      maak('h4', {}, 'Doelwoorden'), maak('ul', { class: 'isk-dwoorden', lang: 'en', dir: 'ltr' }, ...les.doelwoorden.map((id) => maak('li', {}, ...(woorden[id].beeld ? [plaat(woorden[id].beeld)] : []), woorden[id].en))),
      maak('h4', {}, 'Zinnen om te gebruiken'), maak('ul', { class: 'isk-dlijst', lang: 'en', dir: 'ltr' }, ...taak[0].zinnen.map((z) => maak('li', {}, z))));
  }

  // Het niveau uit het adres, of anders de eerste groep
  const gekozenNiveau = () => (Object.hasOwn(NIVEAU, vraag.get('niveau') ?? '') ? vraag.get('niveau') : 'pre-a1');

  const maakReacties = (rijen) => maak('table', { class: 'isk-dtabel' }, maak('thead', {}, maak('tr', {}, maak('th', { scope: 'col' }, 'De leerling'), maak('th', { scope: 'col' }, 'Zo kun je reageren'))), maak('tbody', {}, ...rijen.map((r) => maak('tr', {}, maak('td', {}, r.leerling), maak('td', {}, r.docent)))));

  function maakLesplan(d) {
    let tot = 0;
    return kaart(`Een les van ${d.lesplan.reduce((som, deel) => som + deel.minuten, 0)} minuten`, maak('p', { class: 'zacht' }, 'Je kunt deze les meteen geven. De drie groepen werken aan dezelfde situatie.'),
      maak('ol', { class: 'isk-dplan' }, ...d.lesplan.map((deel) => { const van = tot; tot += deel.minuten; return maak('li', {},
        maak('p', { class: 'isk-dtijd' }, maak('b', {}, `${deel.minuten} min`), maak('span', {}, `minuut ${van} tot ${tot}`)),
        maak('div', {}, maak('h3', {}, deel.kop), maak('h4', {}, 'Jij'), lijst(deel.doet), maak('h4', {}, 'De klas'), maak('p', {}, deel.klas),
          ...(deel.niveaus ? [maak('ul', { class: 'isk-dgroepjes' }, ...overzicht.niveaus.map((n) => maak('li', {}, merkje(n), ' ', deel.niveaus[n.id])))] : []))); })));
  }

  async function toonThema(id) {
    const th = overzicht.themas.find((x) => x.id === id) ?? overzicht.themas[0], [d, ...lessen] = await Promise.all([haal(`isk/docent/${th.id}.json`), ...th.lessen.map((les) => haal(`isk/lessen/${les}.json`))]);
    const rij = lessen.map((les) => ({ les, thema: th, niveau: overzicht.niveaus.find((n) => n.id === les.niveau) })), nlNaam = IskTaal.zin(`themas/${th.id}/0`);
    document.title = `${th.en} - ISK English voor docenten`;
    const perNiveau = (maakIets) => rij.map((x) => uitklap(maak('span', {}, NIVEAU[x.niveau.id], ' ', merkje(x.niveau)), maakIets(x)));
    vak.replaceChildren(maakKeuze(th.id), meld,
      maak('section', { class: 'kaart isk-dthema geenprint' }, maak('div', { class: 'isk-themabeeld', 'aria-hidden': 'true' }, ...th.beelden.map((b) => plaat(woorden[b].beeld))),
        maak('div', {}, maak('h2', {}, en('span', th.en)), maak('p', { class: 'zacht' }, nlNaam), maak('p', { class: 'isk-ddoel' }, maak('b', {}, 'Lesdoel: '), d.doel),
          maak('div', { class: 'knoppen' }, link(`${hier}?bord=${th.id}`, 'knop', teken('scherm'), 'Open het digibord'), actie('Naar het printen', () => { const el = document.getElementById('printen'); el.scrollIntoView(); el.querySelector('input').focus({ preventScroll: true }); }, { icoontje: 'print' })))),
      maak('div', { class: 'geenprint isk-dvlak' },
        kaart('Drie groepen, dezelfde situatie', maak('p', { class: 'zacht' }, 'Begin samen. Daarna werkt elke groep op het eigen niveau. Je mag leerlingen altijd een ander niveau geven: alle lessen zijn open.'), maak('div', { class: 'isk-ddrie' }, ...rij.map((x) => maakNiveau(x, th, d)))),
        ...(d.lesplan ? [maakLesplan(d)] : []),
        maak('div', { class: 'isk-dtwee vol' }, kaart('Zo begin je samen', lijst(d.samen, 'isk-dlijst', 'ol')), kaart('Dit leg je klaar', lijst(d.materialen)),
          kaart('Tip voor leerlingen die nog leren lezen', maak('p', {}, d.leestip)), kaart('Let hierop', maak('p', {}, d.letop)), kaart('Zo sluit je samen af', maak('p', {}, d.einde))),
        metNaam('transcript', kaart('Transcript en antwoorden', maak('p', { class: 'zacht' }, 'Lees deze teksten zelf voor als er geen geluid is. De naam van de spreker lees je niet voor. Deze pagina is niet afgeschermd: een leerling kan haar ook openen. Gebruik de lessen dus om te oefenen, niet als toets.'), ...perNiveau(({ les }) => B.maakAntwoorden(les)))),
        kaart('Zo kan een leerling reageren', maak('p', { class: 'zacht' }, 'Dit zijn voorbeelden. Andere antwoorden die passen, zijn ook goed.'), ...perNiveau(({ les }) => maakReacties(d.reacties[les.niveau])))),
      maakPrinten(rij));

    // Staat er een plek in het adres, zoals #transcript? Ga daar dan heen, en klap de goede groep open.
    const doel = document.getElementById(location.hash.slice(1));
    if (!doel || !vak.contains(doel)) return;
    if (doel.id === 'transcript') doel.querySelectorAll('details')[rij.findIndex((x) => x.les.niveau === gekozenNiveau())].open = true;
    doel.scrollIntoView();
  }


  // ==================== PRINTEN ====================

  const SOORTEN = [
    { id: 'oefenblad', naam: 'Oefenblad', kort: 'De les op papier, zonder antwoorden.', maak: (x, hoe) => [B.maakOefenblad({ ...x, ...hoe })], aan: true },
    { id: 'rollen', naam: 'Rolkaartjes', kort: 'Knip ze los. Bij A2 zitten losse hulpkaartjes.', maak: (x) => B.maakRolkaarten(x), aan: true },
    { id: 'woorden', naam: 'Woordkaarten', kort: 'Plaatjes met het Engelse woord.', maak: (x) => B.maakWoordkaarten(x), aan: false },
    { id: 'antwoorden', naam: 'Antwoordenblad', kort: 'Alleen voor jou. Een los blad.', maak: (x) => [B.maakAntwoordblad(x)], aan: false },
  ];
  const vinkje = (waarde, naam, kort, aan) => { const el = maak('input', { type: 'checkbox', value: waarde, autocomplete: 'off' }); el.checked = aan; return maak('label', { class: 'isk-dvink' }, el, maak('span', {}, maak('b', {}, naam), ...(kort ? [maak('span', { class: 'zacht' }, kort)] : []))); };

  function maakPrinten(rij) {
    const niveaus = maak('fieldset', { class: 'isk-dgroep' }, maak('legend', {}, 'Welke groep?'), ...rij.map((x) => vinkje(x.les.niveau, `${NIVEAU[x.les.niveau]}: ${x.niveau.naam}`, '', x.les.niveau === gekozenNiveau())));
    const soorten = maak('fieldset', { class: 'isk-dgroep' }, maak('legend', {}, 'Wat wil je printen?'), ...SOORTEN.map((s) => vinkje(s.id, s.naam, s.kort, vraag.has('blad') ? vraag.get('blad') === s.id : s.aan)));
    const taal = maak('select', { id: 'isk-ptaal' }, maak('option', { value: 'en' }, 'Alleen Engels'), ...IskTaal.TALEN.filter(([c]) => c !== 'en').map(([c, naam]) => maak('option', { value: c, lang: c }, naam)));
    const tekst = vinkje('tekst', 'Luistertekst op het oefenblad', 'Voor leerlingen die willen meelezen. Het telt dan niet als luisteren.', false);
    const bladen = maak('div', { class: 'isk-bladen' }), aantal = maak('p', { class: 'zacht', role: 'status' }), print = actie('Print de bladen', () => window.print(), { lijn: false, icoontje: 'print' }), voorbeeld = maak('section', { class: 'isk-dvoorbeeld' }, maak('h2', { class: 'geenprint' }, 'Dit komt uit de printer'), bladen);
    const gekozen = (waar) => [...waar.querySelectorAll('input:checked')].map((el) => el.value);
    async function toon() {
      const code = taal.value, eigen = code === 'en' ? null : await IskTaal.laad(code).catch(() => null);
      // De uitleg staat er altijd in het Engels, en als je wilt ook in een andere taal
      const zin = (sleutel, soort) => maak(soort, { class: 'isk-pdoe' }, en('span', IskTaal.engels(sleutel)), ...(eigen ? [maak('span', { class: 'isk-panders', lang: eigen.code, dir: eigen.richting }, IskTaal.uit(eigen, sleutel))] : []));
      const wie = gekozen(niveaus), wat = gekozen(soorten), hoe = { zin, metTekst: tekst.querySelector('input').checked };
      const uit = rij.filter((x) => wie.includes(x.les.niveau)).flatMap((x) => SOORTEN.filter((s) => wat.includes(s.id)).flatMap((s) => s.maak(x, hoe)));
      bladen.replaceChildren(...uit); print.disabled = uit.length === 0; voorbeeld.hidden = uit.length === 0; aantal.textContent = uit.length ? 'A4, staand. Hieronder zie je alles wat uit de printer komt.' : 'Kies eerst een groep en iets om te printen.';
    }
    const kaartje = maak('section', { class: 'kaart isk-dkaart geenprint', id: 'printen' }, maak('h2', {}, 'Printen'), maak('div', { class: 'isk-dtwee' }, niveaus, soorten, maak('div', { class: 'isk-dgroep' }, maak('label', { for: 'isk-ptaal' }, maak('b', {}, 'Uitleg op het oefenblad')), taal), tekst),
      maak('div', { class: 'knoppen' }, print, aantal), maak('p', { class: 'zacht' }, 'Wil je een pdf? Kies dan in het printvenster voor Opslaan als pdf.'));
    kaartje.addEventListener('change', toon); toon(); return maak('div', { class: 'isk-dvlak' }, kaartje, voorbeeld);
  }


  // ==================== HET DIGIBORD ====================
  // Drie schermen: samen kijken, drie groepen, en praten zonder scherm. Er staat nergens een antwoord op.

  async function toonBord(id) {
    const th = overzicht.themas.find((x) => x.id === id) ?? overzicht.themas[0], lessen = await Promise.all(th.lessen.map((les) => haal(`isk/lessen/${les}.json`)));
    await IskTaal.zet('en'); document.title = `${th.en} - digibord ISK English`;
    let code = vraag.get('taal') ?? 'en', eigen = null, nr = Math.min(3, Math.max(1, Number(location.hash.slice(1)) || 1)), metWoorden = false, metHulp = false;
    const zeg = (sleutel, soort = 'p', klas = '') => maak(soort, { class: `isk-bzin ${klas}` }, en('span', IskTaal.engels(sleutel)), ...(eigen ? [maak('span', { class: 'isk-panders', lang: eigen.code, dir: eigen.richting }, IskTaal.uit(eigen, sleutel))] : []));

    function samen() {
      const kijk = lessen[0].stappen.find((s) => s.soort === 'kijk'), gesprek = lessen[1].stappen.find((s) => s.soort === 'kijk');
      const kaarten = kijk.kaarten.map((k) => { const naam = en('b', O.engelsVan(k)); naam.hidden = !metWoorden; const el = maak('button', { type: 'button', class: 'isk-kaart', 'aria-label': `Luister: ${O.engelsVan(k)}` }, plaat(O.beeldVan(k)), maak('span', { class: 'isk-kaartnaam' }, teken('speel'), naam)); el.addEventListener('click', () => IskGeluid.speel([{ id: `woord/${k.woord}`, tekst: O.engelsVan(k) }])); return el; });
      const knopje = actie(metWoorden ? 'Hide the words' : 'Show the words', () => { metWoorden = !metWoorden; teken2(); }); knopje.lang = 'en';
      return [zeg('bordSamen', 'h2'), alsLijst('ul', kaarten, 'isk-kaarten'), maak('div', { class: 'knoppen' }, knopje), maak('div', { class: 'isk-situatie' }, plaat(gesprek.situatie.beeld), O.maakSpeler(lessen[1], gesprek.situatie.hoor).el)];
    }
    function groepen() {
      const hulpknop = actie(metHulp ? 'Hide the help' : 'Show the help', () => { metHulp = !metHulp; teken2(); }); hulpknop.lang = 'en';
      return [zeg('bordGroep', 'h2'), maak('div', { class: 'isk-ddrie' }, ...lessen.map((les, i) => {
        const niveau = overzicht.niveaus[i], taak = les.stappen.find((s) => s.soort === 'taak'), adres = new URL(lesAdres(les.id), location.href).href;
        const code2 = opEigenComputer() ? '' : maak('div', { class: 'isk-bqr' }, QR.maakTekening(adres, `QR-code van de les van ${NIVEAU[niveau.id].toLowerCase()}`));
        const zinnen = maak('ul', { class: 'isk-dlijst', lang: 'en', dir: 'ltr' }, ...taak.zinnen.map((z) => maak('li', {}, z))); zinnen.hidden = niveau.id === 'a2' && !metHulp;
        return maak('section', { class: 'isk-dniveau' }, maak('header', { lang: 'en' }, maak('span', { class: `isk-niveau n-${niveau.id}` }, `Group ${i + 1}`), maak('h3', {}, niveau.en)), code2, link(adres, 'knop lijn', en('span', 'Open the lesson')), lijst([0, 1, 2].map((n) => zeg(`taken/${les.id}/${taak.id}/${n}`, 'span')), 'isk-punten', 'ol'), zinnen);
      })), maak('div', { class: 'knoppen' }, hulpknop, ...(opEigenComputer() ? [maak('p', { class: 'zacht' }, 'Op de echte website staat hier bij elke groep een QR-code. Je werkt nu op je eigen computer.')] : []))];
    }
    const praten = () => [zeg('bordPraat', 'h2', 'groot'), maak('div', { class: 'isk-ddrie' }, ...lessen.map((les, i) => maak('section', { class: 'isk-dniveau', lang: 'en', dir: 'ltr' }, maak('header', {}, maak('span', { class: `isk-niveau n-${les.niveau}` }, `Group ${i + 1}`)), ...les.stappen.find((s) => s.soort === 'taak').zinnen.slice(0, 3).map((z) => maak('p', { class: 'isk-bpraat' }, z)))))];

    const SCHERMEN = [['Samen kijken', samen], ['Drie groepen', groepen], ['Praten', praten]], inhoud = maak('div', { class: 'isk-binhoud' });
    const tabs = SCHERMEN.map(([naam], i) => { const el = maak('button', { type: 'button' }, `${i + 1}. ${naam}`); el.addEventListener('click', () => { nr = i + 1; history.replaceState(null, '', `#${nr}`); teken2(); }); return el; });
    function teken2() { IskGeluid.stop(); tabs.forEach((el, i) => el.setAttribute('aria-pressed', `${i + 1 === nr}`)); inhoud.replaceChildren(...SCHERMEN[nr - 1][1]()); }
    const kies = maak('select', { 'aria-label': 'Tweede taal op het bord' }, maak('option', { value: 'en' }, 'Alleen Engels'), ...IskTaal.TALEN.filter(([c]) => c !== 'en').map(([c, naam]) => maak('option', { value: c, lang: c }, naam)));
    async function zetTaal() { eigen = code === 'en' ? null : await IskTaal.laad(code).catch(() => null); kies.value = eigen ? code : 'en'; teken2(); }
    kies.addEventListener('change', () => { code = kies.value; const u = new URL(location.href); if (code === 'en') u.searchParams.delete('taal'); else u.searchParams.set('taal', code); history.replaceState(null, '', u); zetTaal(); });
    const vol = actie('Volledig scherm', () => { if (document.fullscreenElement) document.exitFullscreen(); else bord.requestFullscreen?.(); }, { icoontje: 'scherm' });
    const bord = maak('div', { class: 'isk-bord' }, maak('header', { class: 'isk-bbalk' }, maak('h1', {}, en('span', th.en)), maak('div', { class: 'schakel', role: 'group', 'aria-label': 'Scherm van het digibord' }, ...tabs), maak('div', { class: 'isk-bknoppen' }, kies, vol, link(`${hier}?thema=${th.id}`, 'knop lijn', teken('sluit'), 'Sluit'))), inhoud);
    vak.replaceChildren(bord); document.body.classList.add('isk-metbord'); await zetTaal();
  }


  // ==================== VERTALINGEN EN BEHEER ====================

  // Alle teksten van een taal op een rij: [sleutel, tekst]
  function alleTeksten(bestand) {
    return [...Object.entries(bestand.knoppen), ...['themas', 'taken'].flatMap((groep) => Object.entries(bestand[groep]).flatMap(([id, rij]) => rij.map((tekst, i) => [`${groep}/${id}/${i}`, tekst]))), ...Object.entries(bestand.woorden ?? {}).map(([id, tekst]) => [`woorden/${id}`, tekst])];
  }
  async function toonBeheer() {
    document.title = 'Vertalingen en beheer - ISK English';
    const [talen, lessen, opnames] = await Promise.all([Promise.all(IskTaal.TALEN.map(([c]) => IskTaal.laad(c))), Promise.all(overzicht.themas.flatMap((th) => th.lessen).map((id) => haal(`isk/lessen/${id}.json`))), haal('isk/opnames/lijst.json')]);
    const stappen = lessen.flatMap((les) => les.stappen), taken = stappen.filter((s) => s.soort === 'taak'), STATUS = { bron: 'Klaar', concept: 'Concept: laat dit nakijken', gecontroleerd: 'Gecontroleerd door een moedertaalspreker' };
    const getal = (n, tekst) => maak('li', {}, maak('b', {}, `${n}`), tekst);
    const tabel = maak('div', { class: 'isk-dschuif' }), kies = maak('select', { id: 'isk-btaal' }, ...talen.filter((x) => x.code !== 'en').map((x) => maak('option', { value: x.code }, `${x.naam} (${x.code})`)));
    const toon = () => { const x = talen.find((y) => y.code === kies.value); tabel.replaceChildren(maak('table', { class: 'isk-dtabel isk-dtaal' }, maak('thead', {}, maak('tr', {}, maak('th', { scope: 'col' }, 'Engels'), maak('th', { scope: 'col' }, x.naam), maak('th', { scope: 'col' }, 'Goed?'))), maak('tbody', {}, ...alleTeksten(x).map(([sleutel, tekst]) => maak('tr', {}, maak('td', { lang: 'en' }, IskTaal.engels(sleutel)), maak('td', { lang: x.code, dir: x.richting, class: 'isk-panders' }, tekst), maak('td', {})))))); };
    kies.value = 'ar'; kies.addEventListener('change', toon); toon();
    const print = actie('Print deze lijst', () => window.print(), { icoontje: 'print' });
    vak.replaceChildren(maakKeuze('beheer'), maak('div', { class: 'isk-dvlak' },
      maak('section', { class: 'kaart isk-dkaart geenprint' }, maak('h2', {}, 'Dit zit erin'), maak('ul', { class: 'isk-dgetallen' }, getal(overzicht.themas.length, 'thema\'s'), getal(lessen.length, 'lessen'), getal(stappen.filter(N.isGesloten).length, 'oefeningen die de computer nakijkt'), getal(taken.length, 'opdrachten om te praten of te schrijven'), getal(Object.keys(woorden).length, 'woorden en zinnetjes'), getal(26, 'letters'))),
      maak('section', { class: 'kaart isk-dkaart geenprint' }, maak('h2', {}, 'De vertalingen'), maak('p', {}, 'Een vertaling met de status Concept is nog niet nagekeken. Laat iemand die de taal als moedertaal spreekt de lijst hieronder lezen.'),
        maak('table', { class: 'isk-dtabel' }, maak('thead', {}, maak('tr', {}, ...['Taal', 'Code', 'Leesrichting', 'Teksten', 'Status'].map((k) => maak('th', { scope: 'col' }, k)))), maak('tbody', {}, ...talen.map((x) => maak('tr', {}, maak('td', { lang: x.code }, x.naam), maak('td', {}, x.code), maak('td', {}, x.richting === 'rtl' ? 'rechts naar links' : 'links naar rechts'), maak('td', {}, `${alleTeksten(x).length}`), maak('td', {}, maak('span', { class: `isk-dstatus s-${x.status}` }, teken(x.status === 'concept' ? 'hulp' : 'vink'), STATUS[x.status] ?? x.status))))))),
      maak('section', { class: 'kaart isk-dkaart' }, maak('h2', {}, 'Lijst om na te kijken'), maak('div', { class: 'knoppen geenprint' }, maak('label', { class: 'veld', for: 'isk-btaal' }, maak('span', {}, 'Taal'), kies), print), maak('p', { class: 'zacht geenprint' }, 'Klopt een zin niet? Verander hem in het bestand van die taal, in de map isk/talen. Is alles goed? Zet daar "status" op "gecontroleerd".'), tabel),
      maak('section', { class: 'kaart isk-dkaart geenprint' }, maak('h2', {}, 'Het geluid'), maak('p', {}, Object.keys(opnames.opnames).length ? `Er zijn ${Object.keys(opnames.opnames).length} opnames. De rest leest de computer voor.` : 'Er zijn nog geen opnames van echte mensen. Alles wat je hoort, is een computerstem van het apparaat van de leerling.'), maak('p', {}, 'Losse klanken, zoals de klank van de a in apple, staan er niet in. Daarvoor is een goede opname van een moedertaalspreker nodig. Letternamen en hele woorden zijn er wel.'), maak('p', {}, link('isk/opnames/studioscript.csv', 'link', 'Download het script voor studio-opnames'), ' (opent in Excel)')),
      maak('section', { class: 'kaart isk-dkaart geenprint' }, maak('h2', {}, 'Een les toevoegen of veranderen'), maak('p', {}, 'In de map isk staat het bestand LEES-MIJ.md met uitleg in gewone taal, en sjabloon.json als voorbeeld. Het programma hulp/isk-controle.js kijkt daarna of alles klopt.'))));
  }


  // ==================== START ====================

  async function start(ov) {
    overzicht = ov; const [w, beelden] = await Promise.all([haal('isk/woorden.json'), haal('isk/beelden.json')]); woorden = w.woorden;
    await IskTaal.zet('nl'); IskTaal.zetEngels(woorden); O.zetGegevens({ woorden, beelden, instellingen: { steun: 'luister' } });
    if (vraag.has('bord')) { await IskGeluid.begin(beelden.personen); await toonBord(vraag.get('bord')); } else if (vraag.get('deel') === 'beheer') await toonBeheer(); else await toonThema(vraag.get('thema'));
  }
  begin(start, 'isk/overzicht.json');
})();
