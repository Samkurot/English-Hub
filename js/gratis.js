'use strict';

// English Hub: de pagina "Gratis tools & lessen" (gratis.html).
//
// Op de schoolserver komt de lijst van de server. Daar bepaalt de eigenaar bij "Toegang & aanbod" wat gratis is.
// Zet de eigenaar iets terug op een pakket, dan staat het hier meteen niet meer.
// Op de openbare website is er geen server. Dan komt de lijst uit gratis.json, en zijn er geen accounts.

document.addEventListener('DOMContentLoaded', () => {
  const vlak = document.getElementById('gratis');
  const opServer = typeof School !== 'undefined';   // js/school.js wordt alleen op de schoolserver geladen
  const EERST = 'tool:grade-berekenen';

  // Maakt een stukje pagina. Wat leeg of false is, slaan we over.
  function maak(soort, kenmerken = {}, ...kinderen) {
    const element = document.createElement(soort);
    for (const [naam, waarde] of Object.entries(kenmerken)) if (waarde !== false && waarde !== null && waarde !== undefined) element.setAttribute(naam, waarde === true ? '' : waarde);
    element.append(...kinderen.flat(Infinity).filter((kind) => kind !== null && kind !== undefined && kind !== false && kind !== ''));
    return element;
  }
  const icoon = (naam) => maak('span', { class: `i i-${naam}`, 'aria-hidden': 'true' });
  const moment = (tijd) => new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(tijd);
  const uniek = (lijst) => [...new Set(lijst)];

  // Op de openbare website werkt alleen de docent. Daar openen de lessen op de pagina voor docenten, met een tekst voor de docent.
  const VOOR_DOCENT = {
    'student.html': { adres: 'grammar.html', naam: 'Grammatica', uitleg: 'Lessen met uitleg, oefeningen, een PowerPoint en werkbladen.' },
    'lezen.html': { adres: 'reading.html' }, 'luisteren.html': { adres: 'listening.html' },
    'schrijven.html': { adres: 'writing.html', naam: 'Schrijven', uitleg: 'Lessen en opdrachten voor brieven, e-mails en artikelen.' },
    'isk.html': { adres: 'isk-docent.html' }, 'vocational.html': { adres: 'vocational-docent.html', uitleg: 'Praktijklessen voor het vmbo, per profiel. Met rolkaarten en een digibord.' },
    'taaldorp.html': { adres: 'taaldorp-docent.html', uitleg: '15 gesprekken voor het vmbo, zoals op het vliegveld en bij de dokter. Met rolkaarten om te printen.' },
  };

  async function haalLijst() {
    if (opServer) return School.vraag('GET', '/api/gratis');
    const antwoord = await fetch('gratis.json');
    if (!antwoord.ok) throw new Error(`gratis.json: ${antwoord.status}`);
    const onderdelen = (await antwoord.json()).map((o) => ({ toegang: 'open', soort: o.sleutel.split(':')[0], niveaus: [], vaardigheid: '', ...o, ...(VOOR_DOCENT[o.adres] && { knop: 'Bekijk het materiaal', ...VOOR_DOCENT[o.adres], voor: 'docenten' }) }));
    // Zonder server zijn er geen accounts. Wat een account nodig heeft, laten we hier dus niet zien.
    return { onderdelen: onderdelen.filter((o) => o.toegang === 'open' && o.menu !== false), ik: null, account: false };
  }


  // ==================== EEN KAART ====================

  const VOOR = { docenten: 'Voor docenten', leerlingen: 'Voor leerlingen' };
  const TYPE = { tool: 'Tool', verzameling: 'Lessen en bestanden', les: 'Les', website: 'Les', bestand: 'Bestand' };

  // Met de ster bewaar je een favoriet. Dat kan alleen als je bent ingelogd met een eigen account.
  function ster(o) {
    const vak = maak('button', { type: 'button', class: 'ster', 'aria-pressed': o.favoriet, 'aria-label': `Favoriet: ${o.naam}` });
    const teken = () => { vak.setAttribute('aria-pressed', o.favoriet); vak.replaceChildren(maak('span', { 'aria-hidden': 'true' }, o.favoriet ? '★' : '☆'), o.favoriet ? 'Favoriet' : 'Bewaar'); };
    vak.addEventListener('click', async () => {
      if (vak.getAttribute('aria-disabled') === 'true') return;
      vak.setAttribute('aria-disabled', 'true');
      try { o.favoriet = (await School.vraag('PUT', '/api/favorieten', { sleutel: o.sleutel, aan: !o.favoriet })).favoriet; teken(); } catch (fout) { School.toonFout(fout); } finally { vak.removeAttribute('aria-disabled'); }
    });
    teken();
    return vak;
  }

  function kaart(o, data) {
    const account = o.toegang === 'account', mag = !account || Boolean(data.ik);
    const over = [opServer && VOOR[o.voor], TYPE[o.soort] !== 'Tool' && (o.type || TYPE[o.soort]), o.vaardigheid, o.duur && `${o.duur} minuten`, o.aantal && `${o.aantal} stuks`].filter(Boolean).join(' · ');
    const doe = o.nog ? maak('p', {}, maak('span', { class: 'straks' }, 'Komt later'))
      : mag ? maak('a', { class: 'knop', href: o.adres, download: o.soort === 'bestand', 'aria-label': o.soort === 'tool' ? null : `${o.knop}: ${o.naam}` }, o.knop, icoon(o.soort === 'bestand' ? 'download' : 'pijl'))
        : maak('a', { class: 'knop', href: 'gratis-account.html', 'aria-label': `Maak een gratis account voor ${o.naam}` }, 'Maak een gratis account');
    return maak('li', { class: 'kaart vrijkaart', 'data-sleutel': o.sleutel },
      maak('div', { class: 'vrijkop' }, maak('h3', { lang: o.taal }, o.naam), o.niveaus.length > 0 && maak('p', {}, o.niveaus.map((n) => maak('span', { class: 'niveau' }, n)))),
      over && maak('p', { class: 'zacht' }, over),
      maak('p', {}, maak('span', { lang: o.taal }, o.uitleg), o.uitleg && ' ', maak('b', {}, account ? 'Gratis, met een account.' : 'Gratis, zonder account.')),
      o.tot && maak('p', { class: 'tijdelijk' }, icoon('planner'), `Gratis tot ${moment(o.tot)}.`),
      o.nog && maak('p', { class: 'zacht' }, 'We zijn dit nog aan het maken. Je kunt het nu nog niet gebruiken.'),
      maak('div', { class: 'knoppen' }, doe,
        mag && !o.nog && (o.links ?? []).slice(1).map(([naam, adres]) => maak('a', { class: 'link', href: adres }, naam)),
        ['docent', 'persoonlijk'].includes(data.ik?.rol) && o.soort !== 'tool' && ster(o)));
  }


  // ==================== DE PAGINA ====================

  const gekozen = { niveau: '', vaardigheid: '' };
  function kies(naam, sleutel, waarden, bijKeuze) {
    const vak = maak('select', { autocomplete: 'off' }, maak('option', { value: '' }, 'Alles'), waarden.map((w) => maak('option', { value: w }, w)));
    if (!waarden.includes(gekozen[sleutel])) gekozen[sleutel] = '';
    vak.value = gekozen[sleutel];
    vak.addEventListener('change', () => { gekozen[sleutel] = vak.value; bijKeuze(); });
    return maak('label', { class: 'veld' }, maak('span', {}, naam), vak);
  }
  const vaardigheden = (o) => (o.vaardigheid ?? '').split(', ').filter(Boolean);

  function teken(data) {
    const alles = [...data.onderdelen].sort((a, b) => (b.sleutel === EERST) - (a.sleutel === EERST));
    const lessen = alles.filter((o) => o.niveaus.length || vaardigheden(o).length);
    const lijsten = maak('div'), aantal = maak('p', { class: 'zacht', role: 'status' });
    const sectie = (id, kop, uitleg, rij) => rij.length > 0 && maak('section', { class: 'sectie', id }, maak('h2', {}, kop), uitleg && maak('p', { class: 'zacht' }, uitleg), maak('ul', { class: 'vrijlijst' }, rij.map((o) => kaart(o, data))));
    const vul = () => {
      const rij = alles.filter((o) => (!gekozen.niveau || o.niveaus.includes(gekozen.niveau)) && (!gekozen.vaardigheid || vaardigheden(o).includes(gekozen.vaardigheid)));
      const eigen = ['docent', 'persoonlijk'].includes(data.ik?.rol);
      lijsten.replaceChildren(...[
        sectie('zonder-account', 'Zonder account', 'Je kunt meteen beginnen. We bewaren niets.', rij.filter((o) => o.toegang === 'open')),
        sectie('met-account', data.ik ? 'Met je account' : 'Gratis account nodig', data.ik ? 'Hiervoor ben je al ingelogd.' : 'Een account is gratis. Je hebt geen school en geen betaalkaart nodig.', rij.filter((o) => o.toegang === 'account')),
        !rij.length && maak('section', { class: 'sectie' }, maak('div', { class: 'kaart' }, maak('p', {}, alles.length ? 'Er past niets bij je keuze. Kies een ander niveau of een andere vaardigheid.' : 'Er staat nu niets gratis open. Kijk later nog eens.'))),
        eigen && data.favorietenWeg > 0 && maak('p', { class: 'zacht' }, data.favorietenWeg === 1 ? 'Eén favoriet van jou is nu niet gratis. We bewaren hem wel.' : `${data.favorietenWeg} favorieten van jou zijn nu niet gratis. We bewaren ze wel.`),
      ].filter(Boolean));
      aantal.textContent = gekozen.niveau || gekozen.vaardigheid ? `${rij.length} van de ${alles.length} onderdelen` : `${alles.length} ${alles.length === 1 ? 'onderdeel' : 'onderdelen'}`;
    };
    const niveaus = uniek(lessen.flatMap((o) => o.niveaus)).sort(), vaardig = uniek(lessen.flatMap(vaardigheden)).sort();
    vlak.replaceChildren(...[
      balk(data),
      lessen.length > 0 && maak('section', { class: 'kaart filterkaart', 'aria-label': 'Kies wat je wilt zien' }, maak('div', { class: 'velden-rij' }, kies('Niveau', 'niveau', niveaus, vul), kies('Vaardigheid', 'vaardigheid', vaardig, vul)), aantal),
      lijsten,
    ].filter(Boolean));
    vul();
  }

  // Wie is er ingelogd? Een leerling van een school krijgt hier geen uitnodiging en geen verkooptekst.
  function balk(data) {
    if (data.ik?.rol === 'persoonlijk') return maak('p', { class: 'accountregel' }, 'Je bent ingelogd als ', maak('b', {}, data.ik.gebruikersnaam), '. ', maak('a', { class: 'link', href: 'gratis-account.html' }, 'Je account en favorieten'));
    if (!data.ik && data.account) return maak('p', { class: 'accountregel' }, 'Wil je lessen bewaren als favoriet? ', maak('a', { class: 'link', href: 'gratis-account.html' }, 'Maak een gratis account'));
    return null;
  }

  let laatst = 0;
  async function laad(stil = false) {
    laatst = Date.now();
    try { teken(await haalLijst()); } catch (fout) {
      if (stil) return;   // geen verbinding: wat er al stond, blijft staan
      console.error(fout);
      const nog = maak('button', { type: 'button', class: 'knop' }, 'Probeer opnieuw');
      nog.addEventListener('click', () => laad());
      vlak.replaceChildren(maak('div', { class: 'kaart foutvak' }, maak('h2', {}, 'De lijst kan nu niet worden geladen'), maak('p', {}, fout.nl ?? 'Er is geen verbinding. Probeer het nog een keer.'), maak('div', { class: 'knoppen' }, nog)));
    }
  }
  // Stond deze pagina nog open? Dan halen we de lijst opnieuw op als je terugkomt. Zo zie je nooit een oude toegangsregel.
  if (opServer) document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - laatst > 3000) laad(true); });
  laad();
});
