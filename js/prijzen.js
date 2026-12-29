'use strict';

// English Hub: de prijspagina voor scholen (prijzen.html).
//
// Alle bedragen komen van de server. Dit is dezelfde prijslijst als in het beheer en op een offerte.
// Ook het rekenen doet de server. Zo kan een bezoeker geen andere prijs invullen.

(() => {
  const { maak, icoon, vraag, formulier, knop } = School;
  const vlak = document.getElementById('prijzen');
  const euro = (centen) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(centen / 100);
  const getal = (n) => new Intl.NumberFormat('nl-NL').format(n);
  const datum = (dag) => new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${dag}T00:00:00Z`));
  const veld = (naam, invoer, uitleg) => maak('label', { class: 'veld' }, maak('span', {}, naam), invoer, uitleg && maak('span', { class: 'velduitleg' }, uitleg));
  const mis = (zin) => new School.ServerFout(400, { en: zin, nl: zin });
  const sectie = (id, kop, ...inhoud) => maak('section', { class: 'sectie', id }, maak('h2', {}, kop), ...inhoud.flat());


  // ==================== DE PAKKETTEN ====================

  // Bij het tweede en derde pakket laten we alleen zien wat erbij komt
  function pakketkaart(p, vorige) {
    const extra = vorige ? p.functies.filter((f) => !vorige.functies.some((v) => v.naam === f.naam)) : p.functies;
    const alles = vorige && vorige.functies.every((v) => p.functies.some((f) => f.naam === v.naam));
    return maak('article', { class: 'kaart prijskaart' }, maak('h3', {}, p.naam), maak('p', { class: 'bedrag' }, maak('b', {}, euro(p.prijs)), ' per leerling per schooljaar'), maak('p', {}, p.uitleg),
      alles && maak('p', { class: 'erbij' }, `Alles van ${vorige.naam}, en ook:`),
      maak('ul', {}, (alles ? extra : p.functies).map((f) => maak('li', {}, icoon(f.nog ? 'planner' : 'vink'), maak('span', {}, f.naam, f.nog && maak('span', { class: 'zacht' }, ' (komt later)'), f.ai && !f.nog && maak('span', { class: 'zacht' }, ' (binnen een afgesproken limiet)'))))));
  }


  // ==================== WAT GRATIS IS ====================

  // Deze lijst komt uit dezelfde toegangsregels als de pagina "Gratis tools & lessen". Hier staat dus nooit iets dat betaald is.
  function gratisvak({ onderdelen }) {
    const groep = (toegang, kop) => { const rij = onderdelen.filter((o) => o.toegang === toegang); return rij.length > 0 && maak('div', { class: 'kaart prijskaart' }, maak('h3', {}, kop), maak('ul', {}, rij.map((o) => maak('li', {}, icoon(o.nog ? 'planner' : 'vink'), maak('span', { lang: o.taal ?? 'nl' }, o.naam, o.nog && maak('span', { class: 'zacht', lang: 'nl' }, ' (komt later)')))))); };
    return [maak('div', { class: 'prijskaarten' }, groep('open', 'Zonder account'), groep('account', 'Met een gratis account')),
      maak('p', {}, maak('a', { class: 'link', href: 'gratis.html' }, 'Bekijk Gratis tools & lessen', icoon('pijl')))];
  }


  // ==================== UITREKENEN ====================

  function rekenaar(pakketten) {
    const uit = maak('div', { role: 'status' });
    const invoer = maak('input', { type: 'number', name: 'leerlingen', min: 1, max: 100000, step: 1, inputmode: 'numeric', required: true, value: 150, autocomplete: 'off' });
    const reken = async () => {
      const leerlingen = Number(invoer.value);
      if (!Number.isInteger(leerlingen) || leerlingen < 1) throw mis('Vul een heel getal in, bijvoorbeeld 150.');
      const sommen = await Promise.all(pakketten.map((p) => vraag('POST', '/api/prijzen/bereken', { leerlingen, pakket: p.sleutel })));
      uit.replaceChildren(
        sommen.some((s) => s.opgehoogd) ? maak('p', { class: 'waarschuwing' }, `Je vraagt ${getal(leerlingen)} plaatsen. ${sommen.every((s) => s.minimum === sommen[0].minimum) ? `Een school neemt minstens ${getal(sommen[0].minimum)} plaatsen af. Daarom rekenen we met ${getal(sommen[0].plaatsen)} plaatsen.` : 'Bij elk pakket hoort een kleinste aantal plaatsen. Je ziet in de tabel met hoeveel plaatsen we rekenen.'}`) : '',
        maak('div', { class: 'tabelvak' }, maak('table', { class: 'prijstabel' }, maak('thead', {}, maak('tr', {}, ['Pakket', 'Plaatsen', 'Per leerling', 'Per schooljaar, exclusief btw'].map((k) => maak('th', { scope: 'col' }, k)))),
          maak('tbody', {}, sommen.map((s, i) => maak('tr', {}, maak('th', { scope: 'row' }, pakketten[i].naam), maak('td', { 'data-kop': 'Plaatsen' }, getal(s.plaatsen)), maak('td', { 'data-kop': 'Per leerling' }, euro(s.prijs)), maak('td', { 'data-kop': 'Per schooljaar' }, maak('b', {}, euro(s.bedrag)))))))));
    };
    const vorm = formulier([veld('Voor hoeveel leerlingen?', invoer, 'Je hoeft niet alle leerlingen van je school mee te nemen.')], 'Reken uit', reken);
    reken().catch(() => {});
    return maak('div', { class: 'kaart rekenaar' }, vorm, uit);
  }


  // ==================== EEN AANVRAAG STUREN ====================

  function aanvraag(pakketten) {
    const soorten = [['pilot', 'Een gratis pilot', 'Een kleine groep probeert English Hub een tijdje uit. Een pilot stopt vanzelf.'], ['offerte', 'Een offerte', 'Je krijgt een voorstel met de prijs voor je school.'], ['vraag', 'Ik heb een vraag', 'Bijvoorbeeld over inloggen met een schoolaccount.']];
    const tekst = (name, kenmerken = {}) => maak('input', { name, autocomplete: 'off', maxlength: 80, ...kenmerken });
    const vak = maak('div', { class: 'kaart aanvraag' });
    const vorm = formulier([
      maak('fieldset', { class: 'groepje' }, maak('legend', {}, 'Wat wil je aanvragen?'), maak('div', { class: 'keuzerij' }, soorten.map(([waarde, naam, uitleg], i) => maak('label', { class: 'keuze' }, maak('input', { type: 'radio', name: 'soort', value: waarde, checked: i === 0, autocomplete: 'off' }), maak('span', { class: 'keuzetekst' }, maak('b', {}, naam), maak('span', { class: 'zacht' }, uitleg)))))),
      maak('div', { class: 'velden-rij' }, veld('Naam van de school', tekst('school', { required: true, autocomplete: 'organization' })), veld('Plaats', tekst('plaats', { required: true, maxlength: 60, autocomplete: 'address-level2' }))),
      maak('div', { class: 'velden-rij' }, veld('Je naam', tekst('naam', { required: true, autocomplete: 'name' })), veld('E-mailadres', tekst('email', { type: 'email', required: true, maxlength: 160, autocomplete: 'email' })), veld('Telefoon (niet verplicht)', tekst('telefoon', { type: 'tel', maxlength: 40, autocomplete: 'tel' }))),
      maak('div', { class: 'velden-rij' }, veld('Aantal leerlingen (niet verplicht)', tekst('leerlingen', { type: 'number', min: 1, max: 100000, inputmode: 'numeric' })), veld('Pakket', maak('select', { name: 'pakket', autocomplete: 'off' }, maak('option', { value: '' }, 'Dat weet ik nog niet'), pakketten.map((p) => maak('option', { value: p.sleutel }, p.naam))))),
      veld('Bericht (niet verplicht)', maak('textarea', { name: 'bericht', rows: 4, maxlength: 1500, autocomplete: 'off' }), 'Zet hier geen namen van leerlingen in.'),
      // Dit veld is onzichtbaar. Alleen een robot vult het in. Zo houden we nepaanvragen tegen.
      maak('div', { hidden: true }, maak('input', { name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-label': 'Laat dit veld leeg' })),
      maak('p', { class: 'zacht' }, 'We gebruiken je gegevens alleen om je aanvraag te beantwoorden. Je zit nergens aan vast.'),
    ], 'Verstuur mijn aanvraag', async (gegevens, element) => {
      const fout = [...element.elements].find((v) => v.willValidate && !v.checkValidity());
      if (fout) { fout.focus(); const naam = fout.closest('.veld').querySelector('span').textContent.replace(/ \(.*/, '').toLowerCase(); throw mis(fout.validity.valueMissing ? `Vul nog in: ${naam}.` : `Kijk nog eens naar: ${naam}.`); }
      const { nummer } = await vraag('POST', '/api/aanvraag', { ...gegevens, leerlingen: gegevens.leerlingen ? Number(gegevens.leerlingen) : null });
      vak.replaceChildren(maak('div', { role: 'status', tabindex: '-1', id: 'ontvangen' }, maak('h3', {}, 'Je aanvraag is ontvangen'), nummer && maak('p', {}, 'Je nummer is ', maak('b', {}, nummer), '. Bewaar dit nummer. Je krijgt geen automatische e-mail.'), maak('p', {}, 'We nemen contact met je op.'), maak('div', { class: 'knoppen' }, knop('Nog een aanvraag', 'knop lijn', () => vak.replaceWith(aanvraag(pakketten))))));
      vak.firstElementChild.focus();
    });
    vak.append(vorm);
    return vak;
  }


  // ==================== VRAGEN EN CONTACT ====================

  const vragenlijst = (vragen) => maak('div', { class: 'kaart vraaglijst' }, vragen.map((v) => maak('details', {}, maak('summary', {}, v.vraag), maak('p', {}, v.antwoord))));
  function contactvak({ mail, telefoon, adres }) {
    const regels = [mail && ['E-mail', maak('a', { class: 'link', href: `mailto:${mail}` }, mail)], telefoon && ['Telefoon', maak('a', { class: 'link', href: `tel:${telefoon.replace(/[^\d+]/g, '')}` }, telefoon)], adres && ['Adres', adres]].filter(Boolean);
    return maak('div', { class: 'kaart' }, regels.length ? maak('dl', { class: 'contactlijst' }, regels.map(([naam, waarde]) => maak('div', {}, maak('dt', {}, naam), maak('dd', {}, waarde)))) : maak('p', {}, 'Stuur je vraag met het formulier hierboven. Kies dan “Ik heb een vraag”.'));
  }


  // ==================== DE OPENBARE WEBSITE ====================
  // Zonder schoolserver is er niets te koop. Dan zeggen we eerlijk wat nu gratis is, en wat er later komt. We noemen geen bedragen.

  function toonOpenbaar() {
    document.querySelector('.held h1').textContent = 'Prijzen'; document.querySelector('.held p').textContent = 'Alles op deze website is nu gratis. Je hebt geen account nodig.';
    const punt = (tekst) => maak('li', {}, icoon('vink'), maak('span', {}, tekst)), later = (tekst) => maak('li', {}, icoon('planner'), maak('span', {}, tekst));
    vlak.replaceChildren(
      sectie('gratis', 'Wat kost het?', maak('div', { class: 'prijskaarten' },
        maak('div', { class: 'kaart prijskaart' }, maak('h3', {}, 'Nu: gratis'), maak('p', { class: 'bedrag' }, maak('b', {}, euro(0))), maak('ul', {}, ['Alle lessen, starters en invallessen op deze website', 'Digibord, werkbladen en antwoorden', 'Grade Studio en de andere hulpmiddelen', 'De nieuwste les van Ten Past News, op vier niveaus'].map(punt)), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: 'resources.html' }, 'Bekijk het lesmateriaal'))),
        maak('div', { class: 'kaart prijskaart' }, maak('h3', {}, 'Later: premium'), maak('p', {}, 'Er is nog niets te koop. Daarom staat hier ook nog geen bedrag. Dit zijn de plannen:'), maak('ul', {}, ['Complete lespakketten met een uitgebreide docentenhandleiding', 'Extra audio en toetsversies', 'Een grammaticagenerator die steeds nieuwe, gelijkwaardige versies maakt', 'Oudere lessen van Ten Past News met extra opdrachten'].map(later)), maak('p', { class: 'zacht' }, 'Je kunt dan kiezen: één les of pakket kopen, of een abonnement.')))),
      sectie('afspraken', 'Onze afspraken', maak('div', { class: 'kaart vraaglijst' }, [
        ['Blijft gratis materiaal gratis?', 'Wat je gratis hebt gedownload, mag je in je eigen lessen blijven gebruiken. Dat verandert niet als er later ook premium lessen komen.'],
        ['Blijft Ten Past News gratis?', 'De nieuwste les is altijd gratis, met alle vier de niveaus en de antwoorden. Over de oudere lessen beslissen we later. We zeggen het hier voordat er iets verandert.'],
        ['Krijgt mijn school een licentie?', 'Dat kan straks. Een school met een eigen schoolserver van English Hub ziet op deze pagina de prijslijst en kan daar een offerte aanvragen.']].map(([v, a]) => maak('details', {}, maak('summary', {}, v), maak('p', {}, a))))),
      sectie('aankoop', 'Aankoop openen', maak('div', { class: 'kaart' }, maak('p', {}, 'Op deze website is nog niets verkocht. Er valt hier dus nog niets te openen. Heb je iets gekocht in de bibliotheek van je schoolserver? Open dan de link uit je bevestiging, of ga op die server naar “Mijn toegang”.'))));
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }


  // ==================== START ====================

  async function start() {
    const { fout } = await School.wie;
    if (fout) return toonOpenbaar();
    const [prijzen, site, gratis] = await Promise.all([vraag('GET', '/api/prijzen'), vraag('GET', '/api/website'), vraag('GET', '/api/gratis')]);
    const { pakketten } = prijzen;
    vlak.replaceChildren(...[
      sectie('pakketten', 'Kies een pakket', maak('div', { class: 'prijskaarten' }, pakketten.map((p, i) => pakketkaart(p, pakketten[i - 1]))), maak('p', { class: 'zacht' }, `Deze prijzen gelden vanaf ${datum(prijzen.ingang)}. Alle prijzen zijn exclusief btw.`)),
      gratis.onderdelen.length > 0 && sectie('gratis', 'Wat is gratis?', gratisvak(gratis)),
      sectie('uitrekenen', 'Wat kost het voor mijn school?', rekenaar(pakketten)),
      sectie('aanvragen', 'Vraag een pilot of offerte aan', aanvraag(pakketten)),
      sectie('vragen', 'Veelgestelde vragen', vragenlijst(site.vragen)),
      sectie('contact', 'Contact', contactvak(site.contact))].filter(Boolean));
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }
  start().catch((fout) => { console.error(fout); vlak.replaceChildren(maak('div', { class: 'kaart foutvak' }, maak('h2', {}, 'De prijzen kunnen nu niet worden geladen'), maak('p', {}, fout.nl ?? 'Probeer het later nog eens.'), maak('div', { class: 'knoppen' }, knop('Probeer opnieuw', 'knop', () => location.reload())))); });
})();
