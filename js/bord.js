'use strict';

// English Hub: een les op het digibord (present.html?id=...).
//
// Hier staan alleen de blokken voor de klas uit js/lesinhoud.js. Tips voor de docent, het transcript en voorbeeldteksten
// komen nooit op dit scherm. Bij een vraag staat een knop. Pas als de docent daarop klikt, verschijnt het antwoord op die ene vraag.
// Ga je naar een ander scherm en terug? Dan is het antwoord weer weg.
//
// Bij een activiteit hoort bij elke stap een klok. Die loopt pas als je op Start klikt.
// Kom je uit Mijn les (&mijnles=...)? Dan ga je na het laatste scherm door naar het volgende onderdeel van je les.
// Je eigen onderdelen krijgen daar een eigen scherm met een klok. Je aantekening komt nooit op het bord.
//
// Bedienen: de knoppen onderaan, de pijltjestoetsen of een afstandsbediening (Page Up en Page Down). Escape sluit het digibord.

(() => {
  const doos = document.getElementById('inhoud'), sets = new Map();
  let schermen = [], nu = 0, sluitAdres = 'resources.html', hierna = null, vooraf = [], tussen = [];
  const adresdeel = new URLSearchParams(location.search), keuze = { tijd: adresdeel.get('tijd'), hulp: adresdeel.get('hulp'), les: adresdeel.get('les') };

  // Verdeelt de blokken over schermen. Een lange rij vragen krijgt meer schermen.
  function maakSchermen(x, les) {
    const rij = x.soort === 'starter' ? [] : [{ naam: 'Begin', titel: true }];   // een starter van drie minuten begint meteen
    for (const blok of les.blokken) {
      if (!blok.vragen) { rij.push({ naam: `${blok.naam}: ${blok.kopnaam}`, blok }); continue; }
      const aantal = blok.vragen(0).length, per = blok.compact ? aantal : blok.perScherm;
      for (let van = 0; van < aantal; van += per) rij.push({ naam: `${blok.naam}: ${blok.kopnaam}${aantal > per ? ` (${van + 1} tot ${Math.min(van + per, aantal)})` : ''}`, blok, van, tot: van + per });
    }
    return rij;
  }

  function maakVraag(v, toonwoord = 'antwoord') {
    const plek = maak('div', { class: 'bantwoord', role: 'status' }), knop = maak('button', { type: 'button', class: 'bknop klein' }, `Toon ${toonwoord}`);
    knop.addEventListener('click', () => { const open = plek.childElementCount > 0; plek.replaceChildren(...(open ? [] : [maak('p', {}, icoon('vink'), maak('span', {}, ...v.antwoord()))])); knop.textContent = open ? `Toon ${toonwoord}` : `Verberg ${toonwoord}`; });
    return maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}`), maak('div', { ...(v.taal && { lang: v.taal }) }, ...v.maak(), ...(v.antwoord ? [plek] : [])), ...(v.antwoord ? [knop] : []));
  }

  function maakBord(x, les) {
    document.title = `${x.titel} - digibord - English Hub`;
    const los = (d, i) => ({ naam: d.naam, los: d, blok: { seconden: d.min * 60, stap: `los-${i}-${d.naam}` } });
    schermen = [...vooraf.map(los), ...maakSchermen(x, les), ...tussen.map((d, i) => los(d, i + vooraf.length))];
    const vlak = maak('div', { class: 'bvlak', tabindex: '-1' }), teller = maak('p', { class: 'bteller', role: 'status' });
    const knop = (tekst, beeld, doe, stijl = '') => { const el = maak('button', { type: 'button', class: `bknop ${stijl}`.trim() }, icoon(beeld), maak('span', {}, tekst)); el.addEventListener('click', doe); return el; };
    const vorige = knop('Vorige', 'pijl', () => naar(nu - 1), 'terugpijl'), volgende = knop('Volgende', 'pijl', () => verder(), 'hoofd'), vol = knop('Volledig scherm', 'scherm', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); });
    const verder = () => { if (nu === schermen.length - 1 && hierna) location.replace(hierna); else naar(nu + 1); };
    const kies = maak('select', { 'aria-label': 'Ga naar een scherm', autocomplete: 'off' }, ...schermen.map((s, i) => maak('option', { value: i }, `${i + 1}. ${s.naam}`)));
    kies.addEventListener('change', () => { naar(+kies.value); vlak.focus(); });
    // Eén speler voor de hele les. Hij blijft staan als je naar een ander scherm gaat, dus de opname speelt door.
    // De klok hoort bij de stap van de les. Ga je naar een andere stap, dan stopt hij en staat de nieuwe tijd klaar.
    const klok = les.blokken.some((b) => b.seconden) || vooraf.length || tussen.length ? Klok.maak(60) : null; let klokstap = null;
    const zetKlok = (blok) => { if (!klok) return; const stap = blok?.seconden ? blok.stap : null; klok.element.hidden = stap === null; if (stap !== null && stap !== klokstap) klok.zet(blok.seconden); if (stap === null) klok.stop(); klokstap = stap; };
    const speler = les.geluid ? [maak('audio', { controls: '', src: les.geluid, preload: 'metadata', 'aria-label': 'Opname bij deze les' })] : [];

    function naar(i) {
      nu = Math.max(0, Math.min(schermen.length - 1, i)); const { titel, blok, van, tot, los } = schermen[nu]; zetKlok(blok);
      if (los) vlak.replaceChildren(maak('div', { class: 'btitel' }, maak('h1', { lang: los.taal ?? 'nl' }, los.naam), ...(los.adres ? [maak('p', {}, maak('a', { class: 'bknop hoofd', href: los.adres, target: '_blank', rel: 'noopener' }, icoon('scherm'), maak('span', {}, 'Open dit onderdeel'), maak('span', { class: 'verborgen' }, ' in een nieuw tabblad')))] : [])));
      else if (titel) vlak.replaceChildren(maak('div', { class: 'btitel' }, maak('p', { class: 'bniveaus' }, ...x.niveaus.map((n) => maak('span', { class: 'niveau' }, n)), maak('span', { lang: 'en' }, (x.onderdeel ?? []).map((o) => Materiaal.ONDERDELEN[o][0]).join(', '))), maak('h1', { lang: Materiaal.taalVan(x) }, x.titel), ...(x.nl ? [maak('p', { lang: x.soort === 'reading' ? 'en' : 'nl' }, x.nl)] : [])));
      else {
        const set = sets.get(blok) ?? 0, kop = maak('h2', { ...(blok.taal && { lang: blok.taal }) }, ...(typeof blok.kop[0] === 'string' && blok.kop.length === 1 ? [blok.kop[0]] : blok.kop.map((k) => (typeof k === 'string' ? k : k.cloneNode(true)))));
        const inhoud = blok.vragen
          ? [...(blok.opdracht(set).length ? [maak('p', { class: 'opdracht', ...((blok.opdrachttaal ?? blok.taal) && { lang: blok.opdrachttaal ?? blok.taal }) }, ...blok.opdracht(set))] : []), maak('ol', { class: `vragenlijst ${blok.compact ? 'compact' : ''}`.trim() }, ...blok.vragen(set).slice(van, tot).map((v) => maakVraag(v, blok.toonwoord))),
            ...(blok.sets > 1 ? [knop('Andere vragen', 'wissel', () => { sets.set(blok, (set + 1) % blok.sets); naar(nu); }, 'klein')] : [])]
          : blok.maak();
        // Heeft de tekst zelf dezelfde titel als het scherm? Dan staat hij er maar één keer.
        for (const el of inhoud) { const eigen = el.nodeType === 1 && el.querySelector(':scope > h4:first-child'); if (eigen && blok.soort !== 'tekst' && eigen.textContent.trim() === kop.textContent.trim()) eigen.remove(); }
        // Bij een leestekst staat de titel al in de tekst zelf
        vlak.replaceChildren(maak('div', { class: 'bbinnen' }, ...(blok.soort === 'tekst' ? [] : [kop]), maak('div', { class: 'lesstof', ...((blok.stoftaal ?? blok.taal) && { lang: blok.stoftaal ?? blok.taal }) }, ...inhoud)));
      }
      vlak.scrollTop = 0; vorige.disabled = nu === 0; volgende.disabled = nu === schermen.length - 1 && !hierna; kies.value = nu; teller.textContent = `${nu + 1} van ${schermen.length}`;
      history.replaceState(null, '', `${location.search}#${nu + 1}`);
    }

    const sluit = maak('a', { class: 'bknop', href: sluitAdres }, icoon('sluit'), maak('span', {}, 'Sluit'));
    doos.replaceChildren(maak('header', { class: 'bbalk' }, maak('p', { class: 'bnaam', lang: Materiaal.taalVan(x) }, x.titel), Leesstand.maakKnop(), kies, vol, sluit), vlak, maak('footer', { class: 'bbalk onder' }, vorige, teller, ...(klok ? [klok.element] : []), ...speler, volgende));
    document.addEventListener('fullscreenchange', () => { vol.querySelector('span:last-child').textContent = document.fullscreenElement ? 'Klein scherm' : 'Volledig scherm'; });
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('select, audio, input, textarea')) return;
      if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); verder(); } else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); naar(nu - 1); } else if (e.key === 'Escape' && !document.fullscreenElement) sluit.click();
    });
    naar((parseInt(location.hash.slice(1), 10) || 1) - 1);
    addEventListener('hashchange', () => { const wens = (parseInt(location.hash.slice(1), 10) || 1) - 1; if (wens !== nu) naar(wens); });
    // Kom je met de terugknop op het digibord terug? Dan staan er geen antwoorden meer open.
    addEventListener('pageshow', (e) => { if (e.persisted) naar(nu); });
  }

  async function start() {
    const id = new URLSearchParams(location.search).get('id') ?? '', x = (await Materiaal.laad()).find((y) => y.id === id), eigen = x && Materiaal.bord(x);
    if (!x || !eigen) { doos.replaceChildren(maak('div', { class: 'bvlak' }, maak('h1', {}, 'Deze les bestaat niet'), maak('p', {}, 'Misschien is de link niet compleet.'), maak('a', { class: 'bknop hoofd', href: 'resources.html' }, 'Zoek in al het materiaal'))); return; }
    if (!eigen.startsWith('present.html')) { location.replace(adresdeel.get('mijnles') ? Materiaal.metKeuze(eigen, { mijnles: adresdeel.get('mijnles') }) : eigen); return; }   // deze les heeft een eigen presentatie
    sluitAdres = Materiaal.metKeuze(Materiaal.pagina(x), keuze);
    // Onderdeel van Mijn les? Dan zoeken we op wat erna komt.
    const mijn = adresdeel.get('mijnles');
    if (mijn && MijnLes.huidig().delen.some((d) => d.k === mijn)) { sluitAdres = 'mijn-les.html'; ({ adres: hierna, vooraf, tussen } = await Materiaal.hierna(mijn)); }
    maakBord(x, await Lesinhoud.laad(x, keuze));
  }
  start().catch((fout) => { console.error(fout); doos.replaceChildren(maak('div', { class: 'bvlak' }, maak('p', {}, fout.dicht ?? 'Het laden lukt nu niet. Kijk of je internet hebt en laad de pagina opnieuw.'))); });
})();
