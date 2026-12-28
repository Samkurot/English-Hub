'use strict';

// Vocational English: de bouwstenen van een les.
// Hier staan de werkdocumenten, de speler, de vragen, het gesprek met keuzes, de rolkaarten en de beoordeling.
// De leerlingpagina (vocational.js) en de docentpagina (vocational-docent.js) gebruiken ze allebei.
// Welk antwoord goed is, staat in vocational-kern.js. De lessen zelf staan in vocational/lessen.

const VocDelen = (() => {
  const K = VocKern, SCENE = ['320', '200'], PICTO = ['96', '96'], SCHETS = ['360', '260'];
  const en = (soort, tekst, kenmerken = {}) => maak(soort, { lang: 'en', ...kenmerken }, tekst);
  const nl = (tekst, soort = 'p') => maak(soort, { class: 'voc-nl' }, tekst);   // Nederlandse hulp: zichtbaar als die aan staat
  const plaat = (naam, [breed, hoog] = PICTO, alt = '') => maak('img', { src: `vocational/plaatjes/${naam}.svg`, alt, width: breed, height: hoog });
  const lijst = (rijen, klas = '', soort = 'ul') => maak(soort, klas ? { class: klas } : {}, ...rijen.map((r) => maak('li', {}, ...[r].flat())));
  function knop(tekst, doe, { soort = 'lijn', beeld, klas = '', ...rest } = {}) {
    const el = maak('button', { type: 'button', class: `knop ${soort === 'vol' ? '' : soort} ${klas}`.trim().replace(/\s+/g, ' '), ...rest }, ...(beeld ? [icoon(beeld)] : []), tekst); el.addEventListener('click', doe); return el;
  }
  // Een knop die aan of uit staat
  function schuif(tekst, aan, doe, beeld) { const el = knop(tekst, () => { const nieuw = el.getAttribute('aria-pressed') !== 'true'; el.setAttribute('aria-pressed', `${nieuw}`); doe(nieuw); }, { beeld, klas: 'voc-schuif', 'aria-pressed': `${aan}` }); return el; }
  const uitleg = (kop, ...binnen) => maak('details', { class: 'voc-open' }, maak('summary', {}, icoon('omlaag'), maak('span', {}, kop)), maak('div', {}, ...binnen));
  let teller = 0; const nieuwId = (voor) => `voc-${voor}-${teller += 1}`;
  const zeg = (id, wie, tekst) => ({ id, wie, tekst, zeg: tekst.replaceAll('…', ' ') });


  // ==================== WERKDOCUMENTEN ====================

  function vakje(cel, kop) {
    const td = maak('td', { 'data-kop': kop, ...((cel.tekst ?? cel).length < 12 && { class: 'kort' }) }); if (typeof cel === 'string') { td.append(maak('span', {}, cel || '–')); return td; }
    if (cel.beeld) td.append(maak('span', { class: 'voc-picto' }, ...Array.from({ length: cel.aantal ?? 1 }, () => plaat(cel.beeld)))); if (cel.staal) td.append(maak('span', { class: `voc-staal s-${cel.staal}`, 'aria-hidden': 'true' }));
    td.append(maak('span', {}, cel.tekst)); return td;
  }
  function maakDocument(d, kopsoort = 'h3') {
    const vak = maak('section', { class: `voc-doc d-${d.soort}${d.kop?.length > 3 ? ' kol4' : ''}` }, maak('header', {}, en(kopsoort, d.titel), nl(d.nl))), in_ = maak('div', { class: 'voc-docin', lang: 'en' }); vak.append(in_);
    if (d.soort === 'tabel') in_.append(maak('table', {}, maak('thead', {}, maak('tr', {}, ...d.kop.map((k) => maak('th', { scope: 'col' }, k)))), maak('tbody', {}, ...d.rijen.map((rij) => maak('tr', {}, ...rij.map((cel, i) => vakje(cel, d.kop[i])))))));
    if (d.soort === 'regels') in_.append(maak('dl', {}, ...d.regels.map(([k, w]) => maak('div', {}, maak('dt', {}, k), maak('dd', {}, w)))));
    if (d.soort === 'kaarten') in_.append(maak('div', { class: 'voc-kaartjes' }, ...d.kaarten.map((k) => maak('div', {}, plaat(k.beeld), maak(kopsoort === 'h3' ? 'h4' : 'h5', {}, k.kop), maak('dl', {}, ...k.regels.map(([n, w]) => maak('div', {}, maak('dt', {}, n), maak('dd', {}, w))))))));
    if (d.soort === 'beeld') in_.append(plaat(d.plaat, SCHETS, d.alt));
    if (d.onder) in_.append(...d.onder.map((t) => maak('p', { class: 'voc-onder' }, t)));
    return vak;
  }
  const maakDocumenten = (versie, ids, kopsoort) => ids.map((id) => maakDocument(versie.documenten.find((d) => d.id === id), kopsoort));


  // ==================== GELUID ====================

  // Een klein knopje dat één zin laat horen
  function maakLuister(regel, naam) {
    const el = maak('button', { type: 'button', class: 'voc-hoor', 'aria-label': `Luister: ${naam ?? regel.tekst}` }, icoon('luisteren'));
    el.addEventListener('click', () => { const gelukt = IskGeluid.speel([regel], { traag: instellingen.traag, opStand: (s) => el.classList.toggle('speelt', s === 'speelt'), mislukt: () => geenGeluid(el) }); if (!gelukt) geenGeluid(el); }); return el;
  }
  const instellingen = { traag: false };
  function geenGeluid(bij) { if (bij.nextElementSibling?.classList.contains('voc-stil')) return; bij.after(maak('span', { class: 'voc-stil', role: 'status' }, 'Er is nu geen geluid. Lees de zin of laat hem voorlezen.')); }

  // De tekst van het gesprek, met de namen erbij. De regie staat er alleen bij voor wie voorleest.
  function maakTekst(les, versie, metRegie = false) {
    return maak('ol', { class: 'voc-tekst', lang: 'en' }, ...versie.gesprek.map((r) => maak('li', {}, maak('b', {}, `${les.personen[r.wie].naam}`), ...(metRegie ? [maak('i', {}, `[${r.regie}]`)] : []), maak('span', {}, r.tekst))));
  }

  // De speler. Hij onthoudt of je hebt geluisterd, gelezen of dat je docent voorlas.
  function maakSpeler(les, versie, { bijAf, metKeuzes = true } = {}) {
    const hoe = { gehoord: false, gelezen: false, voorgelezen: false }, regels = versie.gesprek.map((r) => zeg(`${versie.id}/${r.id}`, r.wie, r.tekst));
    const vak = maak('section', { class: 'voc-speler', 'aria-label': 'Het gesprek' }), stand = maak('p', { class: 'voc-spstand', role: 'status' }), balk = maak('span', { class: 'voc-spbalk', 'aria-hidden': 'true' }, maak('span', {}));
    const speelT = maak('span', {}, 'Luister naar het gesprek'), speelI = icoon('speel'), start = maak('button', { type: 'button', class: 'knop voc-start' }, speelI, speelT), stop = knop('Stop', () => IskGeluid.stop(), { beeld: 'stop' }), traag = schuif('Langzamer', instellingen.traag, (aan) => { instellingen.traag = aan; }, 'slak');
    const tekst = maak('div', { class: 'voc-tekstvak' }), bron = maak('p', { class: 'zacht voc-bron' }), stil = maak('div', { class: 'voc-stilvak' }); let toestand = 'stil';
    stop.disabled = true;

    function zet(nieuw, plek = 0) {
      toestand = nieuw; stop.disabled = nieuw === 'stil'; speelI.className = `i i-${nieuw === 'speelt' ? 'pauze' : 'speel'}`; speelT.textContent = nieuw === 'speelt' ? 'Pauze' : nieuw === 'pauze' ? 'Ga verder' : hoe.gehoord ? 'Luister nog een keer' : 'Luister naar het gesprek';
      balk.firstChild.style.inlineSize = nieuw === 'stil' ? '0%' : `${((plek + 1) / regels.length) * 100}%`; [...tekst.querySelectorAll('li')].forEach((li, i) => li.classList.toggle('nu', nieuw === 'speelt' && i === plek)); if (nieuw === 'speelt') stand.textContent = '';
    }
    start.addEventListener('click', () => {
      if (toestand === 'speelt') return IskGeluid.pauze(); if (toestand === 'pauze') return IskGeluid.verder();
      IskGeluid.speel(regels, { traag: instellingen.traag, opStand: zet, klaar: () => { hoe.gehoord = true; zet('stil'); stand.textContent = 'Je hebt het hele gesprek gehoord.'; bijAf?.(); }, mislukt: toonStil });
    });
    const lees = schuif('Lees de tekst mee', false, (aan) => { if (aan) hoe.gelezen = true; tekst.replaceChildren(...(aan ? [maakTekst(les, versie)] : [])); }, 'lezen');

    // Geen Engelse stem? Dan is er een script om voor te lezen, en kun je de tekst zelf lezen.
    function toonStil() {
      const kan = IskGeluid.kan(regels); vak.classList.toggle('zonder', !kan); start.hidden = stop.hidden = traag.hidden = balk.hidden = kan ? false : true; stil.replaceChildren(); if (kan) return;
      stand.textContent = 'Dit apparaat heeft geen Engelse stem.';
      stil.append(maak('p', {}, 'Geen probleem. Je kunt de tekst zelf lezen, of je docent leest hem voor.'), uitleg('Script om voor te lezen (voor de docent)', maak('p', { class: 'zacht' }, 'Lees alleen de zinnen. De naam en de aanwijzing tussen haken lees je niet voor.'), maakTekst(les, versie, true)));
      if (metKeuzes) stil.append(knop('Mijn docent heeft het voorgelezen', (e) => { hoe.voorgelezen = true; e.currentTarget.disabled = true; stand.textContent = 'Goed. Maak nu de vragen.'; bijAf?.(); }, { beeld: 'docent' }));
    }
    function toonBron() { bron.textContent = regels.every((r) => IskGeluid.isOpname(r)) ? 'Je hoort een opname van echte sprekers.' : 'Je hoort een computerstem van je eigen apparaat, geen echte sprekers.'; bron.hidden = !IskGeluid.kan(regels); }
    const weg = IskGeluid.bijVerandering(() => { if (!vak.isConnected && vak.dataset.er) return weg(); toonStil(); toonBron(); });
    vak.append(maak('div', { class: 'voc-spknoppen' }, start, stop, traag, lees), balk, stand, bron, stil, tekst); toonStil(); toonBron(); requestAnimationFrame(() => { vak.dataset.er = '1'; });
    // Hoe deed je de vraag? Zag je de tekst, dan is het lezen. Las je docent voor, dan weten we dat ook.
    return { el: vak, manier: () => (hoe.gelezen ? 'gelezen' : hoe.gehoord ? 'gehoord' : hoe.voorgelezen ? 'voorgelezen' : 'niet') };
  }


  // ==================== EEN VRAAG ====================
  // Fout? Dan lees je waarom en probeer je het opnieuw. Na twee fouten zie je het goede antwoord.
  // Alleen in één keer goed telt mee in de score.

  function maakVraag(vraag, { nr = '', engels = false, stand, bijKlaar } = {}) {
    const kopId = nieuwId('vraag'), meld = maak('p', { class: 'voc-uitslag', role: 'status' }), taal = engels ? { lang: 'en' } : {}, vak = maak('section', { class: 'voc-vraag', 'aria-labelledby': kopId }, maak('h3', { id: kopId }, ...(nr ? [maak('span', { class: 'voc-nr' }, maak('span', { class: 'verborgen' }, 'Vraag '), `${nr}`)] : []), maak('span', taal, vraag.vraag)));
    const zegUit = (goed, tekst) => { meld.className = `voc-uitslag ${goed ? 'goed' : 'fout'}`; meld.replaceChildren(icoon(goed ? 'vink' : 'uitleg'), maak('span', {}, maak('b', {}, goed ? 'Goed. ' : 'Nog niet. '), tekst)); };
    let fouten = 0; const klaar = (goed, tekst) => { vak.classList.add('klaar'); if (goed) zegUit(true, tekst); else { zegUit(false, tekst); meld.querySelector('b').textContent = 'Kijk mee. '; } bijKlaar?.(goed && fouten === 0); };

    if (vraag.soort === 'kies') {
      const antwoordTaal = engels || vraag.antwoordtaal === 'en' ? { lang: 'en' } : {};
      const knoppen = vraag.opties.map((o) => { const el = maak('button', { type: 'button', class: 'voc-optie' }, maak('span', { class: 'voc-letter', 'aria-hidden': 'true' }, o.id.toUpperCase()), maak('span', antwoordTaal, o.tekst)); el.addEventListener('click', () => kies(o, el)); return el; });
      const zetGoed = () => knoppen.forEach((el, i) => { el.disabled = true; if (vraag.opties[i].id === vraag.goed) { el.classList.add('goed'); el.append(maak('span', { class: 'voc-merk' }, icoon('vink'), 'Goed')); } });
      function kies(o, el) {
        if (K.kijkNa(vraag, o.id)) { zetGoed(); return klaar(true, vraag.uitleg); }
        fouten += 1; el.disabled = true; el.classList.add('fout'); el.append(maak('span', { class: 'voc-merk' }, icoon('sluit'), 'Nog niet')); if (fouten < 2 && vraag.opties.length > 2) { zegUit(false, `${o.uitleg} Kies opnieuw.`); return undefined; } zetGoed(); return klaar(false, `${o.uitleg} ${vraag.uitleg}`);
      }
      vak.append(lijst(knoppen, 'voc-opties')); if (stand) { fouten = stand.g ? 0 : 1; zetGoed(); vak.classList.add('klaar'); zegUit(true, vraag.uitleg); }
    } else {
      // Een zin bouwen met kaartjes. Klikken is genoeg, slepen hoeft niet.
      let rij = []; const goedeZin = vraag.goed.map((id) => vraag.delen.find((d) => d.id === id).tekst).join(' '), zin = maak('p', { class: 'voc-zin', lang: 'en', 'aria-live': 'polite' }), kaarten = maak('div', { class: 'voc-delen', lang: 'en' });
      const kijk = knop('Controleer', () => { if (K.kijkNa(vraag, rij)) { af(); return klaar(true, vraag.uitleg); } fouten += 1; if (fouten < 2) { zegUit(false, rij.length < vraag.goed.length ? 'Er ontbreekt nog een kaartje.' : 'Kijk nog eens naar de volgorde. Welk kaartje past niet?'); return undefined; } rij = [...vraag.goed]; af(); return klaar(false, `De zin is: ${goedeZin} ${vraag.uitleg.replace(goedeZin, '').trim()}`); }, { soort: 'vol' }), wis = knop('Begin opnieuw', () => { rij = []; toon(); });
      function toon() { zin.replaceChildren(...(rij.length ? [rij.map((id) => vraag.delen.find((d) => d.id === id).tekst).join(' ')] : [maak('span', { class: 'zacht', lang: 'nl' }, 'Klik op de kaartjes in de goede volgorde.')])); kaarten.replaceChildren(...vraag.delen.map((d) => { const el = knop(d.tekst, () => { rij.push(d.id); toon(); (kaarten.querySelector('button:not(:disabled)') ?? kijk).focus(); }, { klas: 'voc-deel' }); el.disabled = rij.includes(d.id); return el; })); kijk.disabled = wis.disabled = !rij.length; }
      function af() { toon(); for (const el of [...kaarten.children, kijk, wis]) el.disabled = true; zin.classList.add('goed'); }
      toon(); vak.append(zin, kaarten, maak('div', { class: 'knoppen' }, kijk, wis)); if (stand) { rij = [...vraag.goed]; af(); vak.classList.add('klaar'); zegUit(true, vraag.uitleg); }
    }
    vak.append(meld); return vak;
  }


  // ==================== HET GESPREK MET KEUZES ====================
  // Jij kiest wat je zegt. De klant reageert op jouw keuze. Er wordt geen uitspraak beoordeeld.

  function maakGesprek(gesprek, { les, versie, voor = '', naam, bijKlaar, hardop = true }) {
    const klant = Object.keys(les.personen).find((id) => id !== les.jij), klantNaam = naam ?? les.personen[klant].naam, mijnNaam = les.personen[les.jij].naam, praat = maak('ol', { class: 'voc-praat', lang: 'en' }), keuze = maak('div', { class: 'voc-keuze' }), vak = maak('section', { class: 'voc-gesprek', 'aria-label': `Gesprek met ${klantNaam}` });
    let punt, geprobeerd, goed, momenten, metGeluid = false; const totaal = K.momenten(gesprek);
    const geluid = schuif('Laat de klant praten', false, (aan) => { metGeluid = aan; if (!aan) IskGeluid.stop(); }, 'luisteren');

    function klantZegt(id, tekst) { const regel = zeg(`${versie.id}/${voor}${id}`, klant, tekst), hoor = maakLuister(regel); praat.append(maak('li', { class: 'klant' }, maak('b', {}, klantNaam), maak('p', {}, tekst), hoor)); if (metGeluid) hoor.click(); }
    const ikZeg = (tekst, past) => praat.append(maak('li', { class: `ik${past ? '' : ' mis'}` }, maak('b', {}, `${mijnNaam} (`, maak('span', { lang: 'nl' }, 'jij'), ')'), maak('p', {}, tekst)));

    function toonKeuze(tekst = '') {
      const p = gesprek.punten[punt], kop = maak('h3', { tabindex: '-1' }, p.vraag);
      const opties = p.opties.map((o) => { const el = maak('button', { type: 'button', class: 'voc-optie' }, icoon('spreken'), en('span', o.tekst)); el.disabled = geprobeerd.has(o.id); if (el.disabled) el.append(maak('span', { class: 'voc-merk' }, 'Al geprobeerd')); el.addEventListener('click', () => doe(o.id)); return el; });
      keuze.replaceChildren(...(tekst || p.herstel ? [maak('p', { class: 'voc-uitslag fout' }, icoon('wissel'), maak('span', {}, tekst || 'De klant reageert anders dan je hoopte. Dat geeft niet: hier kun je het herstellen.'))] : []), kop, ...(hardop ? [maak('p', { class: 'zacht' }, 'Zeg eerst hardop wat jij zou zeggen. Kies daarna.')] : []), lijst(opties, 'voc-opties'));
      return kop;
    }
    function doe(optieId) {
      const uit = K.kies(gesprek, punt, optieId), p = gesprek.punten[punt]; ikZeg(uit.optie.tekst, uit.goed); if (!p.herstel && uit.goed && !geprobeerd.size) goed += 1;
      if (uit.opnieuw) { geprobeerd.add(optieId); klantZegt(`${punt}-${optieId}`, uit.reactie); toonKeuze('Kijk goed naar de reactie van de klant. Kies iets anders.').focus({ preventScroll: true }); return naarBeeld(); }
      if (!p.herstel) momenten += 1; punt = uit.naar; geprobeerd = new Set(); klantZegt(punt, gesprek.punten[punt].zegt);
      if (uit.einde) {
        const kop = maak('h3', { tabindex: '-1' }, 'Het gesprek is klaar');
        keuze.replaceChildren(kop, maak('p', { class: 'voc-uitslag goed' }, icoon('vink'), maak('span', {}, `Je maakte ${momenten} keuzes. ${goed === momenten ? 'Ze waren allemaal in één keer goed.' : `${goed} daarvan ${goed === 1 ? 'was' : 'waren'} in één keer goed. De rest heb je hersteld.`}`)), knop('Voer het gesprek opnieuw', () => { begin(); keuze.querySelector('h3').focus({ preventScroll: true }); vak.scrollIntoView({ block: 'start' }); }, { beeld: 'wissel' }));
        bijKlaar?.({ goed, totaal: momenten, uit: uit.einde }); kop.focus({ preventScroll: true }); return naarBeeld();
      }
      toonKeuze().focus({ preventScroll: true }); return naarBeeld();
    }
    const naarBeeld = () => { (praat.lastElementChild ?? keuze).scrollIntoView({ block: 'nearest' }); keuze.scrollIntoView({ block: 'nearest' }); };
    function begin() { IskGeluid.stop(); punt = gesprek.start; geprobeerd = new Set(); goed = 0; momenten = 0; praat.replaceChildren(); klantZegt(punt, gesprek.punten[punt].zegt); toonKeuze(); }
    vak.append(geluid, praat, keuze); vak.dataset.momenten = totaal.length; begin(); return vak;
  }


  // ==================== ROLKAARTEN ====================

  const rolNaam = (les, rol) => { const klant = Object.keys(les.personen).find((id) => id !== les.jij); return les.personen[rol === 'a' ? klant : les.jij]; };
  // Schrijflijnen. Het zijn er meer dan nodig: op papier zie je er precies zo veel als er ruimte is.
  const lijnen = () => maak('div', { class: 'voc-lijnen', 'aria-hidden': 'true' }, ...Array.from({ length: 28 }, () => maak('span', {})));
  function maakRolkaart(les, versie, ronde, rol, { opPapier = false } = {}) {
    const kaart = versie.rondes[ronde][rol], metHulp = versie.zinnen.slice(0, 4);
    return maak('article', { class: `voc-rolkaart r-${rol}` }, maak('header', {}, en('h3', `Role ${rol.toUpperCase()}: ${rolNaam(les, rol).rol.split(',')[0]}`), maak('span', { class: 'niveau' }, `Ronde ${ronde + 1}`)),
      en('div', '', { class: 'voc-roltekst' }), ...(kaart.nl ? [maak('p', { class: opPapier ? 'voc-pnl' : 'voc-nl' }, kaart.nl)] : []),
      ...(rol === 'b' ? maakDocumenten(versie, kaart.toon, 'h4') : []),
      ...(rol === 'b' && metHulp.length ? [maak('div', { class: 'voc-hulpzin' }, maak('h4', {}, 'Zinnen die je kunt gebruiken'), lijst(metHulp.map(([z]) => en('span', z))))] : []),
      ...(opPapier ? [maak('div', { class: 'voc-notitie' }, maak('h4', {}, 'Mijn aantekeningen'), lijnen())] : []));
  }
  // De tekst van een rolkaart staat in losse zinnen, zodat je makkelijk terugkijkt
  const vulRol = (el, tekst) => { el.querySelector('.voc-roltekst').append(lijst(tekst)); return el; };
  const rolkaart = (les, versie, ronde, rol, hoe) => vulRol(maakRolkaart(les, versie, ronde, rol, hoe), versie.rondes[ronde][rol].tekst);


  // ==================== PRINTEN ====================

  function drukAf(bladen) {
    IskGeluid.stop(); document.getElementById('voc-druk')?.remove(); const bak = maak('div', { id: 'voc-druk' }, ...bladen); document.body.append(bak); document.body.classList.add('voc-drukt');
    addEventListener('afterprint', () => setTimeout(() => { bak.remove(); if (!document.getElementById('voc-druk')) document.body.classList.remove('voc-drukt'); }, 1500), { once: true });
    Promise.all([...bak.querySelectorAll('img')].map((i) => i.decode?.().catch(() => {}))).then(() => window.print());
  }
  function maakBlad(les, niveau, kop, inhoud, { klas = '', docent = false, voet = 'Alle personen en gegevens zijn verzonnen.' } = {}) {
    return maak('section', { class: `voc-blad ${klas}` }, maak('header', { class: 'voc-bkop' }, maak('span', { class: 'voc-blogo' }, maak('img', { src: 'icoon.svg', alt: '', width: '30', height: '30' }), en('b', 'English Hub')), en('span', `Vocational English | ${les.titel} | ${niveau.toUpperCase()}`)), ...(kop ? [maak('h2', {}, kop)] : []), ...inhoud, maak('footer', {}, docent ? 'Alleen voor de docent. Bevat antwoorden.' : voet));
  }
  const naamregel = () => maak('p', { class: 'voc-pnaam' }, 'Naam: ', maak('span', {}), ' Klas: ', maak('span', { class: 'kort' }));
  const bladRol = (les, niveau, ronde, rol) => maakBlad(les, niveau, '', [rolkaart(les, les.versies[niveau], ronde, rol, { opPapier: true })], { klas: 'b-vast b-rol' });
  // Rol A en rol B op één vel, met een kniplijn ertussen. Er staat geen oplossing op.
  const bladSamen = (les, niveau, ronde) => maakBlad(les, niveau, '', [rolkaart(les, les.versies[niveau], ronde, 'a', { opPapier: true }), maak('p', { class: 'voc-knip' }, maak('span', {}, 'Knip hier. Geef elke leerling één kaart.')), rolkaart(les, les.versies[niveau], ronde, 'b', { opPapier: true })], { klas: 'b-vast b-samen' });

  // Het werkblad voor de leerling: de documenten, het formulier en ruimte om te schrijven
  function bladWerk(les, niveau) {
    const v = les.versies[niveau], { taak } = v;
    const formulier = maak('div', { class: 'voc-pform' }, en('h3', taak.titel), ...(taak.uitkomsten ? [maak('p', {}, 'Wat hebben jullie afgesproken? Zet een kruisje.'), lijst(Object.values(taak.uitkomsten), 'voc-hokjes')] : []), maak('dl', {}, ...taak.velden.map((f) => maak('div', {}, maak('dt', {}, en('span', f.label), ...(f.nl && f.nl !== f.label ? [` (${f.nl})`] : [])), maak('dd', {}, ...(f.opties ? [lijst(f.opties.map((o) => en('span', o)), 'voc-hokjes rij')] : []))))));
    const schrijven = taak.bericht ? [maak('h3', {}, 'Schrijf je bericht'), maak('p', {}, taak.bericht.opdracht), maak('p', { class: 'zacht' }, `Richtlijn: ongeveer ${taak.bericht.woorden.join(' tot ')} woorden.`), lijnen(), maak('h3', {}, 'Controleer'), lijst(taak.bericht.check, 'voc-hokjes')] : [maak('h3', {}, 'Zeg het hardop'), maak('p', {}, 'Vertel de afspraak aan een klasgenoot of aan je docent. Gebruik de drie gegevens.'), lijst(v.zinnen.map(([z]) => en('span', z))), lijnen()];
    return [maakBlad(les, niveau, '', [naamregel(), maak('h2', { lang: 'en' }, les.titel), maak('p', { lang: 'en' }, `${v.shift.rol} ${v.shift.probleem}`), ...(niveau === 'a1' ? [maak('p', { class: 'voc-pnl' }, v.shift.nl)] : []), ...maakDocumenten(v, v.toon)]), maakBlad(les, niveau, '', [formulier, ...schrijven], { klas: 'b-vast' })];
  }


  // ==================== DE BEOORDELING ====================
  // De docent beoordeelt zelf. De computer telt alleen de punten op.

  function maakRubric(rubric, punten, wijzig) {
    const uitslag = maak('p', { class: 'voc-totaal', role: 'status' });
    const tel = () => { const { klaar, totaal, meest } = K.rubricTotaal(rubric, punten); uitslag.replaceChildren(...(klaar ? [maak('b', {}, `${totaal} van de ${meest} punten`)] : [`Nog niet compleet. Tot nu toe ${totaal} van de ${meest} punten.`])); };
    const vak = maak('div', { class: 'voc-rubric' }, ...rubric.map((r) => { const naam = nieuwId('punt'); return maak('fieldset', {}, maak('legend', {}, maak('b', {}, r.naam), ' ', maak('span', { class: 'zacht' }, r.vraag)), maak('div', { class: 'voc-punten' }, ...r.punten.map((tekst, i) => { const el = maak('input', { type: 'radio', name: naam, value: `${i}`, autocomplete: 'off' }); el.checked = punten[r.id] === i; el.addEventListener('change', () => { punten[r.id] = i; tel(); wijzig?.(punten); }); return maak('label', {}, el, maak('span', {}, maak('b', {}, `${i}`, maak('span', { class: 'verborgen' }, i === 1 ? ' punt' : ' punten')), tekst)); }))); }), uitslag);
    tel(); return vak;
  }
  const rubricTabel = (rubric) => maak('table', { class: 'voc-ptabel' }, maak('thead', {}, maak('tr', {}, ...['Onderdeel', '0 punten', '1 punt', '2 punten', 'Punten'].map((k) => maak('th', { scope: 'col' }, k)))), maak('tbody', {}, ...rubric.map((r) => maak('tr', {}, maak('th', { scope: 'row' }, r.naam), ...r.punten.map((t) => maak('td', {}, t)), maak('td', {})))), maak('tfoot', {}, maak('tr', {}, maak('th', { scope: 'row', colspan: '4' }, 'Totaal (hoogstens 8 punten)'), maak('td', {}))));

  return { en, nl, plaat, SCENE, SCHETS, lijst, knop, schuif, uitleg, nieuwId, zeg, instellingen, maakDocument, maakDocumenten, maakLuister, maakTekst, maakSpeler, maakVraag, maakGesprek, rolkaart, rolNaam, lijnen, drukAf, maakBlad, bladRol, bladSamen, bladWerk, maakRubric, rubricTabel };
})();
