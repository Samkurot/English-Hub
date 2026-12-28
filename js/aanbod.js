'use strict';

// English Hub: laat op de gewone pagina's zien wat de eigenaar in het beheer (admin.html) instelt.
//
//   onderhoud        een melding bovenaan elke pagina
//   mededelingen     alleen voor de mensen die de eigenaar heeft gekozen
//   de homepage      de kop, de tekst en de links naar prijzen, vragen en contact
//   naam en kleur    van het platform
//   modules          staat een onderdeel uit? Dan verdwijnt het uit het menu
//   generators       welke niveaus, soorten en onderwerpen je kunt kiezen
//   gratis of niet   de teksten over gratis gebruik kloppen met de toegangsregels, en Grade Studio heet zoals de eigenaar het wil
//
// Dit bestand werkt alleen op de schoolserver. De openbare website verandert er niet door.

(() => {
  const { VOORBEELD, hier, maak, icoon, t, knop, vraag, wie, briefje } = School;
  const hoofd = document.querySelector('main');
  if (!hoofd) return;

  // Alles wat we vertellen, komt in één vak boven de pagina
  const boven = maak('div', { class: 'bovenmeldingen' });
  hoofd.before(boven);


  // ==================== HET VOORBEELD VAN HET BEHEER ====================

  if (VOORBEELD) {
    boven.append(maak('aside', { class: 'voorbeeldmelding', lang: 'nl' }, maak('div', {}, maak('b', {}, `Voorbeeld als ${VOORBEELD}`), maak('p', {}, 'Alle namen en resultaten zijn verzonnen. Er wordt niets opgeslagen en niets geteld.')),
      maak('a', { class: 'knop lijn', href: 'admin.html#gebruikers' }, 'Terug naar het beheer')));
    const mee = { leerling: ['student.html', 'mijn-lessen.html'], docent: ['teacher.html', 'klassen.html'] }[VOORBEELD];
    const dicht = ['student.html', 'mijn-lessen.html', 'teacher.html', 'klassen.html', 'speler.html', 'lesmaker.html', 'bibliotheek.html', 'help.html', 'beheer.html', 'meedoen.html'];
    // Blijf in het voorbeeld als je op een link klikt. Andere pagina's met echte gegevens gaan niet open.
    document.addEventListener('click', (gebeurtenis) => {
      const link = gebeurtenis.target.closest?.('a[href]');
      if (!link) return;
      const adres = new URL(link.href), pagina = adres.pathname.split('/').pop();
      if (mee.includes(pagina)) { if (!adres.searchParams.has('voorbeeld')) { adres.searchParams.set('voorbeeld', VOORBEELD); link.href = adres.href; } } else if (dicht.includes(pagina)) {
        gebeurtenis.preventDefault();
        briefje('This part is not in the example.', 'Dit onderdeel zit niet in het voorbeeld.');
      }
    }, true);
  }


  // ==================== TEKSTEN, NAAM EN KLEUR ====================

  const plat = (tekst) => tekst.replace(/\s+/g, ' ').trim();
  // Verandert een tekst alleen als hij echt anders is. Zo blijven de taalmerkjes in de gewone tekst staan.
  const zetTekst = (element, tekst) => { if (element && tekst && plat(element.textContent) !== plat(tekst)) element.textContent = tekst; };

  function toonHomepage({ home, vrij }) {
    const vandaag = document.querySelector('.vandaag .breed');
    if (!vandaag) return;
    zetTekst(vandaag.querySelector('h1'), home.kop);
    const open = LESSEN.every((s) => vrij.includes(s)), klein = open ? home.klein : zonderGratis(home.klein);
    vandaag.querySelector('h1').after(maak('p', { class: 'thuisintro' }, home.intro));
    vandaag.append(maak('p', { class: 'thuisklein' }, klein, open && !/gratis/i.test(home.klein) && ' Gratis en zonder account.'));
    const link = (adres, naam) => maak('li', {}, maak('a', { href: adres }, naam));
    document.querySelector('.voet ul')?.append(link('prijzen.html', 'Prijzen'), link('prijzen.html#vragen', 'Veelgestelde vragen'), link('prijzen.html#contact', 'Contact'));
  }

  function toonHuisstijl({ naam, kleur, gradeStudio }) {
    for (const plek of document.querySelectorAll('[data-gradestudio]')) zetTekst(plek, gradeStudio);
    if (hier === 'grade-studio.html') document.title = `${gradeStudio} - English Hub`;
    if (kleur && kleur !== 'marine') document.documentElement.dataset.kleur = kleur;
    if (!naam || naam === 'English Hub') return;
    for (const merk of document.querySelectorAll('.merk')) merk.lastChild.textContent = naam;
    document.title = document.title.replace(/English Hub(?!.*English Hub)/, naam);
  }


  // ==================== GRATIS OF NIET? ====================

  // Zijn alle lessen open? Dan staat er "Gratis en zonder account." op de homepage. Is dat niet meer zo, dan gaan de zinnen
  // over gratis gebruik vanzelf weg. De eigenaar hoeft daar niet aan te denken.
  const LESSEN = ['verzameling:grammar', 'verzameling:reading', 'verzameling:writing'];
  const zonderGratis = (tekst) => (tekst.match(/[^.!?\n]+[.!?]?/g) ?? []).filter((zin) => !/gratis|zonder account/i.test(zin)).join('').trim();
  // Welke regel hoort bij deze pagina?
  const HOORT_BIJ = [[/^(les|student|a1|a2|b1|b2|grammar)\.html/, 'verzameling:grammar'], [/^(lezen|leesles)\.html/, 'verzameling:reading'], [/^(schrijven|schrijfles|schrijfopdracht)\.html/, 'verzameling:writing'], [/^(luisteren|luisterles)\.html/, 'verzameling:listening'], [/^taaldorp(-docent)?\.html/, 'verzameling:taaldorp'], [/^isk(-docent)?\.html/, 'verzameling:isk'], [/^vocational(-docent)?\.html/, 'verzameling:vocational'], [/^powerpoints\.html/, 'verzameling:powerpoint'],
    [/^werkbladen\.html/, 'verzameling:werkbladen'], [/^lezen-docent\.html/, 'verzameling:leesbladen'], [/^schrijven-(docent|onderbouwing)\.html/, 'verzameling:schrijfbladen'], [/^generator\.html/, 'tool:generator-werkblad'], [/^generator-tekst\.html/, 'tool:generator-tekst']];
  async function toonToegang({ vrij }) {
    const sleutel = HOORT_BIJ.find(([pagina]) => pagina.test(hier))?.[1];
    const { ik } = await wie;
    // Een leerling krijgt geen prijzen en geen tips voor docenten te zien
    if (ik?.rol === 'leerling' || ik?.soort === 'leerling') { document.getElementById('voor-docenten')?.remove(); for (const link of document.querySelectorAll('.kop a[href^="prijzen.html"], .voet a[href^="prijzen.html"]')) link.parentElement.remove(); }
    if (!sleutel || vrij.includes(sleutel) || ik) return;
    for (const p of document.querySelectorAll('footer p')) if (/zonder account/.test(p.textContent)) p.textContent = 'Log in om dit onderdeel te gebruiken.';
  }


  // ==================== ONDERDELEN DIE UIT STAAN ====================

  const PAGINAS = {
    reading: /^((lezen|lezen-docent|leesles|reading)\.html|(materiaal|present)\.html\?id=reading\/)/, writing: /^((schrijven|schrijven-docent|schrijfles|schrijfopdracht|schrijven-presentatie|schrijven-onderbouwing|writing)\.html|(materiaal|present)\.html\?id=writing\/)/,
    grammar: /^((a1|a2|b1|b2|les|powerpoints|werkbladen|grammar)\.html|(materiaal|present)\.html\?id=grammar\/|(teacher\.html)?#grammatica)/, generators: /^(generator|generator-tekst)\.html/, library: /^bibliotheek\.html/,
  };
  function zetModules({ modules }) {
    const uit = Object.keys(PAGINAS).filter((m) => !modules.includes(m));
    if (!uit.length) return;
    const isUit = (adres) => uit.some((m) => PAGINAS[m].test(adres));
    const ruimOp = () => { for (const link of document.querySelectorAll('.zij nav a, .kopmenu a, a.ingang, .onderbalk a, .kaart > a.knop, .kaart .knoppen a, .omgeving a')) if (isUit(link.getAttribute('href') ?? '')) (link.closest('li, .onderbalk a') ?? link).remove(); };
    ruimOp();
    wie.then(() => setTimeout(ruimOp));   // het menu krijgt pas na het inloggen alle knoppen
    if (isUit(`${hier}${location.search}`)) hoofd.replaceChildren(maak('div', { class: 'kaart foutvak' }, maak('h1', {}, t('This part is switched off', 'Dit onderdeel staat uit')), maak('p', {}, t('You can use the other parts.', 'De andere onderdelen kun je gewoon gebruiken.')), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: 'index.html' }, 'English Hub'))));
  }


  // ==================== MEDEDELINGEN ====================

  // "Gelezen" onthouden we op dit apparaat, per persoon. We bewaren alleen nummers.
  const PLEK = 'eh-gelezen';
  const gelezen = () => { try { return JSON.parse(localStorage.getItem(PLEK)) ?? []; } catch { return []; } };
  async function toonMededelingen({ ik }) {
    if (!ik || ik.rol === 'persoonlijk' || VOORBEELD || ['inloggen.html', 'speler.html'].includes(hier)) return;   // tijdens het werken storen we een leerling niet
    const { mededelingen } = await vraag('GET', '/api/mededelingen');
    const sleutel = (m) => `${ik.id.slice(0, 8)}-${m.id}`;
    for (const m of mededelingen.filter((x) => !gelezen().includes(sleutel(x)))) {
      const vak = maak('aside', { class: 'waarschuwing mededeling' }, maak('div', { lang: m.taal }, maak('b', {}, m.titel), maak('p', {}, m.tekst)),
        knop(ik.rol === 'leerling' ? 'OK' : 'Gelezen', 'knop lijn', () => { try { localStorage.setItem(PLEK, JSON.stringify([...gelezen(), sleutel(m)].slice(-60))); } catch { /* dan zie je hem de volgende keer nog eens */ } vak.remove(); hoofd.focus({ preventScroll: true }); }, { 'aria-label': `Gelezen: ${m.titel}` }));
      boven.append(vak);
    }
  }


  // ==================== DE GENERATORS ====================

  const GENERATOR = { 'generator.html': 'generator-werkblad', 'generator-tekst.html': 'generator-tekst' }[hier];
  async function zetGenerator({ ik }) {
    if (!GENERATOR || ik?.rol !== 'docent') return;
    const maker = document.getElementById('maker');
    const g = await vraag('GET', `/api/generator/${GENERATOR}`);
    if (g.dicht) {
      const melding = maak('p', { class: 'waarschuwing', role: 'status' }, t(g.dicht.en, g.dicht.nl));
      for (const id of ['maker', 'nog-leeg', 'uitslag', 'terughalen']) { const deel = document.getElementById(id); (id === 'terughalen' ? deel?.closest('.kaart') : deel)?.setAttribute('hidden', ''); }
      return maker.before(melding);
    }
    maker.before(maak('p', { class: 'schoolbalk los' }, icoon('uitleg'), g.instructie));
    // Een niveau mag als het aanstaat, en als er een onderwerp bij hoort dat de eigenaar heeft gekozen
    const mag = (n) => g.niveaus.includes(n.toUpperCase()) && (!g.onderwerpen.length || g.onderwerpen.some((o) => o.startsWith(`${n}/`)));
    if (GENERATOR === 'generator-tekst') { await alsErIs('#niveaus input'); return beperk('#niveaus input', (i) => g.niveaus.includes(i.value.toUpperCase())); }

    await alsErIs('#kies-les option');
    const DIGITAAL = ['mix', 'kies', 'vul-in', 'zinnen-bouwen', 'zoek-de-fout'], alles = DIGITAAL.every((soort) => g.vormen.includes(soort));
    beperk('#soorten input', (i) => (i.value === 'verras' ? alles : !DIGITAAL.includes(i.value) || g.vormen.includes(i.value)));
    const niveau = document.getElementById('kies-niveau'), les = document.getElementById('kies-les'), eerst = niveau.value;
    for (const optie of [...niveau.options]) if (!mag(optie.value)) optie.remove();
    // De pagina vult de lijst met onderwerpen steeds opnieuw. Daarna halen we weg wat uit staat.
    const kiesLes = () => {
      const weg = g.onderwerpen.length ? [...les.options].filter((optie) => !g.onderwerpen.includes(optie.value)) : [];
      for (const optie of weg) optie.remove();
      for (const groep of les.querySelectorAll('optgroup:empty')) groep.remove();
      if (weg.length) les.dispatchEvent(new Event('change'));
    };
    new MutationObserver(kiesLes).observe(les, { childList: true });
    if (niveau.value !== eerst) niveau.dispatchEvent(new Event('change')); else kiesLes();
  }
  // Wacht tot de pagina zijn keuzes heeft gemaakt
  async function alsErIs(kies) { for (let i = 0; i < 100 && !document.querySelector(kies); i++) await new Promise((klaar) => setTimeout(klaar, 100)); }
  // Haalt keuzes weg die uit staan. Stond er een aan? Dan kiezen we de eerste die wel mag.
  function beperk(kies, mag) {
    for (const invoer of document.querySelectorAll(kies)) if (!mag(invoer)) invoer.closest('label').remove();
    if (!document.querySelector(`${kies}:checked`)) document.querySelector(kies)?.click();
  }


  // ==================== START ====================

  const stil = (fout) => { if (!(fout instanceof School.ServerFout)) console.error(fout); };   // de pagina zelf werkt ook zonder deze extra's
  vraag('GET', '/api/website').then((site) => {
    if (site.onderhoud) boven.prepend(maak('aside', { class: 'waarschuwing', role: 'status' }, icoon('uitleg'), maak('p', {}, t(site.onderhoud.en, site.onderhoud.nl))));
    toonHuisstijl(site);
    zetModules(site);
    if (hier === 'index.html') toonHomepage(site);
    return toonToegang(site);
  }).catch(stil);
  wie.then((alles) => Promise.all([toonMededelingen(alles), zetGenerator(alles)])).catch(stil);
})();
