'use strict';

// English Hub: de hulpmiddelen met woorden en zinnen. Gatentekst, zinnen husselen, bingo, kruiswoord, woordzoeker,
// een onderwerp om over te praten en de leestijd. Het denkwerk staat in js/tools/reken.js.

(() => {
  const { p, voeg } = Tools, en = (soort, tekst, kenmerken = {}) => maak(soort, { lang: 'en', ...kenmerken }, tekst);
  const lijn = (kort) => maak('i', { class: `gat${kort ? ' kort' : ''}`, 'aria-label': 'gap' });
  const VOORBEELDTEKST = 'Every Friday, Noah helps in a small bike shop near the station. He repairs lights, changes tyres and talks to the customers. Last week a woman came in with a very old bike. It belonged to her grandfather, and she wanted to ride it again. Noah cleaned the chain and found a new bell. When the woman saw the result, she smiled and said, "Now it can travel for another fifty years."';
  const VOORBEELDWOORDEN = 'lighthouse; vuurtoren\nisland; eiland\nharbour; haven\nboat; boot\nseagull; meeuw\nsand; zand\nwave; golf\nfisherman; visser\nbridge; brug\nstairs; trap\nlantern; lantaarn\nbeach; strand\nanchor; anker\nrope; touw\nshell; schelp\ntide; getij\nrock; rots\ncoast; kust\nfog; mist\nfish; vis';


  // ---------- Leestijd ----------
  voeg('reading-time', {
    velden: [{ id: 'tekst', soort: 'tekst', naam: 'Plak hier de tekst', rijen: 9, taal: 'en' }, { id: 'tempo', soort: 'getal', naam: 'Leestempo: woorden per minuut', min: 40, max: 400, waarde: 120, smal: true, uitleg: 'Een taalleerder leest vaak langzamer dan in de eigen taal. Kies een tempo dat bij je klas past.' }],
    voorbeeld: { tekst: VOORBEELDTEKST, tempo: 120 }, knop: 'Bereken',
    maak: ({ tekst, tempo }) => {
      const { aantal, seconden } = Reken.leestijd(tekst, tempo); if (!aantal) return { fout: 'Plak eerst een tekst in het vak.' };
      const tijd = (s) => (s < 60 ? `${s} seconden` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} sec` : ''}`), rij = [80, 120, 160, 200].map((t) => maak('tr', {}, maak('th', { scope: 'row' }, `${t} woorden per minuut`), maak('td', {}, tijd(Reken.leestijd(tekst, t).seconden))));
      return { uitkomst: [maak('div', { class: 'grootgetal' }, maak('p', {}, maak('b', {}, `${aantal}`), ` ${aantal === 1 ? 'woord' : 'woorden'}`), maak('p', {}, maak('b', {}, `ongeveer ${tijd(seconden)}`), ' lezen')), p('Dit is een schatting. Reken extra tijd voor moeilijke woorden, een tweede keer lezen en de vragen.', { class: 'zacht' }), maak('table', { class: 'bladtabel smal' }, maak('caption', {}, 'Bij een ander tempo'), maak('tbody', {}, ...rij))] };
    },
  });


  // ---------- Gatentekst ----------
  voeg('cloze-test', {
    velden: [{ id: 'titel', soort: 'regel', naam: 'Titel van het blad', waarde: 'Fill in the missing words', max: 80, taal: 'en' }, { id: 'tekst', soort: 'tekst', naam: 'De tekst', rijen: 9, taal: 'en', uitleg: 'Gebruik een eigen tekst, of een tekst die je mag gebruiken.' },
      { id: 'regel', soort: 'keuze', naam: 'Welke woorden gaan eruit?', keuzes: [['elke', 'Elk zoveelste woord'], ['lijst', 'Woorden die ik zelf noem'], ['sterren', 'Woorden met een *ster* eromheen in de tekst']] },
      { id: 'n', soort: 'getal', naam: 'Elk hoeveelste woord?', min: 3, max: 20, waarde: 7, smal: true, uitleg: 'De eerste zin blijft heel.' }, { id: 'woorden', soort: 'regel', naam: 'Deze woorden (met een komma ertussen)', max: 600 },
      { id: 'bank', soort: 'vink', naam: 'Zet een woordbank boven de tekst' }, { id: 'letter', soort: 'vink', naam: 'Geef de eerste letter' }],
    voorbeeld: { titel: 'The Old Bike', tekst: VOORBEELDTEKST, regel: 'lijst', woorden: 'repairs, changes, came, wanted, cleaned, found, saw, smiled', bank: true },
    verander: (w, velden) => { velden.get('n').doos.hidden = w.regel !== 'elke'; velden.get('woorden').doos.hidden = w.regel !== 'lijst'; },
    maak: (w, zaad) => {
      let tekst = w.tekst.trim(), gaten; if (!tekst) return { fout: 'Plak eerst een tekst in het vak.' };
      if (w.regel === 'sterren') { const delen = tekst.split(/\*([^*\n]+)\*/); if (delen.length < 3) return { fout: 'Zet sterren om de woorden die weg moeten, zoals *deze*.' }; gaten = new Set(); let nr = 0; tekst = delen.map((d, i) => { const n = Reken.woordenIn(d).length; if (i % 2) for (let k = 0; k < n; k += 1) gaten.add(nr + k); nr += n; return d; }).join(''); } else gaten = Reken.kiesGaten(tekst, { regel: w.regel, n: w.n, lijst: w.woorden.split(/[,;]/).map((x) => x.trim()).filter(Boolean) });
      if (!gaten.size) return { fout: w.regel === 'lijst' ? 'Geen van deze woorden staat in de tekst. Kijk of je ze precies zo schrijft als in de tekst.' : 'Er valt geen enkel woord weg. Neem een langere tekst of een kleiner getal.' };
      const stukken = Reken.stukken(tekst), goed = stukken.filter((s) => gaten.has(s.nr)).map((s) => s.woord), mist = w.regel === 'lijst' ? w.woorden.split(/[,;]/).map((x) => x.trim()).filter((x) => x && !goed.some((g) => g.toLowerCase() === x.toLowerCase())) : [];
      const bouw = (ingevuld) => { let n = 0; const alineas = [[]]; for (const s of stukken) { if (s.woord !== undefined && gaten.has(s.nr)) { n += 1; alineas.at(-1).push(maak('span', { class: 'gatnr' }, `(${n}) `, ingevuld ? maak('b', { class: 'ingevuld' }, s.woord) : maak('span', {}, ...(w.letter ? [s.woord[0]] : []), lijn()))); } else if (s.woord !== undefined) alineas.at(-1).push(s.woord); else s.tekst.split(/\n+/).forEach((t, i) => { if (i) alineas.push([]); alineas.at(-1).push(t); }); } return maak('div', { class: 'gatentekst', lang: 'en' }, ...alineas.filter((a) => a.length).map((a) => maak('p', {}, ...a))); };
      const bank = w.bank ? [maak('p', { class: 'woordbank', lang: 'en' }, ...Reken.hussel(goed, Reken.toeval(zaad)).map((x) => maak('span', {}, x)))] : [], titel = w.titel.trim() || 'Fill in the missing words';
      return { tips: mist.length ? [`Niet gevonden in de tekst: ${mist.join(', ')}.`] : [], vellen: [{ soort: 'leerling', titel, onder: `${goed.length} gaps`, inhoud: [...bank, bouw(false)] }, { soort: 'docent', titel: `${titel}: answers`, inhoud: [bouw(true), maak('ol', { class: 'sleutel', lang: 'en' }, ...goed.map((g) => maak('li', {}, g)))] }] };
    },
  });


  // ---------- Zinnen husselen ----------
  voeg('sentence-scrambler', {
    velden: [{ id: 'titel', soort: 'regel', naam: 'Titel van het blad', waarde: 'Put the words in the right order', max: 80 }, { id: 'zinnen', soort: 'tekst', naam: 'Zinnen: één per regel', rijen: 8, taal: 'en', uitleg: 'Wil je hele stukken bij elkaar houden? Zet dan een streep: She / is going / to the shop.' }, { id: 'zelfde', soort: 'vink', naam: 'Laat de zinnen zelf in dezelfde volgorde staan' }],
    voorbeeld: { titel: 'Word order', zinnen: 'We usually have lunch at half past twelve.\nMy brother / has never been / to Scotland.\nWhat time does the film start?\nShe forgot her keys, so she waited outside.\nThere are not many people on the bus today.', zelfde: true }, opnieuw: true,
    maak: (w, zaad) => {
      const kans = Reken.toeval(zaad), regels = w.zinnen.split(/\n/).map((r) => r.trim()).filter(Boolean); if (!regels.length) return { fout: 'Typ minstens één zin.' };
      const uit = regels.map((r) => ({ r, ...Reken.husselZin(r, kans) })), weg = uit.filter((u) => u.fout).map((u) => [u.r, 'te kort om te husselen']), goed = uit.filter((u) => !u.fout); if (!goed.length) return { fout: 'Deze zinnen zijn te kort. Een zin heeft minstens drie delen nodig.', weg };
      const rij = w.zelfde ? goed : Reken.hussel(goed, kans), titel = w.titel.trim() || 'Put the words in the right order';
      return { weg, vellen: [{ soort: 'leerling', titel, inhoud: maak('ol', { class: 'husselzinnen', lang: 'en' }, ...rij.map((u) => maak('li', {}, maak('p', { class: 'husseldelen' }, ...u.delen.map((d) => maak('span', {}, d)), ...(u.einde ? [maak('span', { class: 'punt' }, u.einde)] : [])), maak('i', { class: 'regellijn' })))) },
        { soort: 'docent', titel: `${titel}: answers`, inhoud: [p('Soms is een andere volgorde ook goed, bijvoorbeeld met de tijd vooraan. Kijk of de zin klopt en hetzelfde betekent.'), maak('ol', { class: 'sleutel lang', lang: 'en' }, ...rij.map((u) => maak('li', {}, u.origineel)))] }] };
    },
  });


  // ---------- Bingo ----------
  voeg('bingo', {
    velden: [{ id: 'lijst', soort: 'lijst', min: 9, alleenEngels: true }, { id: 'maat', soort: 'keuze', naam: 'Grootte van de kaart', keuzes: [['3', '3 bij 3'], ['4', '4 bij 4'], ['5', '5 bij 5']], waarde: '4' }, { id: 'aantal', soort: 'getal', naam: 'Aantal kaarten', min: 1, max: 40, waarde: 28, smal: true },
      { id: 'taal', soort: 'keuze', naam: 'Op de kaart staat', keuzes: [['en', 'het Engelse woord. Je leest het Nederlandse woord voor'], ['nl', 'het Nederlandse woord. Je leest het Engelse woord voor'], ['zelfde', 'het Engelse woord. Je leest het Engelse woord voor']] }, { id: 'vrij', soort: 'vink', naam: 'Vrij vak in het midden (bij 3 bij 3 en 5 bij 5)' }],
    voorbeeld: { lijst: VOORBEELDWOORDEN, maat: '4', aantal: 4, taal: 'en' }, opnieuw: true, knop: 'Maak de kaarten',
    maak: (w, zaad) => {
      const nodigNl = w.taal !== 'zelfde', bruikbaar = w.lijst.filter(([, nl]) => !nodigNl || nl), kant = w.taal === 'nl' ? 1 : 0; if (nodigNl && bruikbaar.length < w.lijst.length && bruikbaar.length < 9) return { fout: 'Voor deze keuze heeft elk woord een vertaling nodig. Zet die erachter, of kies dat je het Engelse woord voorleest.' };
      const b = Reken.bingo(bruikbaar.map((x) => x[kant]), { maat: Number(w.maat), aantal: w.aantal, vrij: w.vrij }, Reken.toeval(zaad)); if (b.fout) return b; const vertaal = new Map(bruikbaar.map((x) => [x[kant], x[w.taal === 'zelfde' ? 0 : 1 - kant]])), tweede = w.taal === 'nl' ? 'en' : w.taal === 'en' ? 'nl' : 'en';
      const kaart = (k, i) => maak('div', { class: 'bingokaart' }, maak('p', { class: 'bingokop', lang: 'en' }, maak('b', {}, 'BINGO'), maak('span', {}, `Card ${i + 1}`)), maak('table', { class: `bingotabel m${w.maat}`, lang: kant ? 'nl' : 'en' }, maak('tbody', {}, ...Array.from({ length: Number(w.maat) }, (_, r) => maak('tr', {}, ...k.slice(r * w.maat, (r + 1) * w.maat).map((x) => maak('td', {}, x ?? '★')))))));
      return { tips: [...(b.tip ? [b.tip] : []), ...(b.kaarten.length < w.aantal ? [`Er zijn maar ${b.kaarten.length} verschillende kaarten mogelijk.`] : [])], printnaam: 'Print de kaarten', docentnaam: 'Print de afroeplijst', vellen: [{ soort: 'leerling', titel: 'Bingo', naamregel: false, inhoud: maak('div', { class: 'bingokaarten' }, ...b.kaarten.map(kaart)) }, { soort: 'docent', titel: 'Bingo: call list', inhoud: [p('Lees voor in deze volgorde en kruis af. Controleer een volle kaart met deze lijst.'), maak('ol', { class: 'afroep' }, ...b.afroep.map((x) => maak('li', {}, maak('i', { class: 'afvinkvak' }), maak('b', { lang: tweede }, vertaal.get(x)), ...(w.taal === 'zelfde' ? [] : [maak('span', { class: 'zacht', lang: kant ? 'nl' : 'en' }, ` (${x})`)]))))] }] };
    },
  });


  // ---------- Kruiswoordpuzzel ----------
  const rooster = (k, metLetters) => maak('div', { class: 'puzzelvak' }, maak('table', { class: 'kruiswoord', style: `--breed:${k.rooster[0].length}`, 'aria-label': metLetters ? 'Oplossing' : 'Kruiswoordpuzzel' }, maak('tbody', {}, ...k.rooster.map((r) => maak('tr', {}, ...r.map((v) => (v ? maak('td', {}, ...(v.nr ? [maak('small', {}, `${v.nr}`)] : []), ...(metLetters ? [v.letter] : [])) : maak('td', { class: 'leeg' }))))))));
  voeg('crossword', {
    velden: [{ id: 'titel', soort: 'regel', naam: 'Titel van de puzzel', waarde: 'Crossword', max: 80 }, { id: 'lijst', soort: 'lijst', min: 4, naam: 'Woorden met een aanwijzing' }, { id: 'tip', soort: 'keuze', naam: 'Aanwijzing', keuzes: [['nl', 'Het Nederlandse woord'], ['vb', 'De voorbeeldzin, met een gat (derde kolom)']] }],
    voorbeeld: { titel: 'By the Sea', lijst: VOORBEELDWOORDEN, tip: 'nl' }, opnieuw: true, knop: 'Maak de puzzel',
    maak: (w, zaad) => {
      const gat = (en, vb) => { const kern = en.replace(/^to /i, ''), t = vb.replace(new RegExp(kern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '_____'); return t === vb ? null : t; }, zonder = [], rij = []; for (const [en, nl, vb] of w.lijst) { const tip = w.tip === 'vb' ? vb && gat(en, vb) : nl; if (tip) rij.push([en, tip]); else zonder.push([en, w.tip === 'vb' ? 'het woord staat niet letterlijk in de voorbeeldzin' : 'er is geen aanwijzing']); }
      if (rij.length > 40) return { fout: `Je hebt ${rij.length} woorden. Een puzzel wordt onleesbaar bij meer dan 40 woorden. Haal er een paar weg.` }; if (rij.length < 2) return { fout: 'Er blijven te weinig woorden met een aanwijzing over.', weg: zonder };
      const k = Reken.kruiswoord(rij, Reken.toeval(zaad)); if (k.fout) return { fout: k.fout, weg: [...zonder, ...k.weg] }; const tips = (naam, rijen) => maak('div', {}, maak('h4', { lang: 'en' }, naam), maak('ul', { class: 'puzzeltips' }, ...rijen.map((r) => maak('li', { lang: w.tip === 'vb' ? 'en' : 'nl' }, maak('b', {}, `${r.nr} `), r.tip, maak('span', { class: 'zacht' }, ` (${r.letters.length})`))))), titel = w.titel.trim() || 'Crossword';
      return { weg: [...zonder, ...k.weg], tips: [`${k.across.length + k.down.length} woorden in de puzzel.`], printnaam: 'Print de puzzel', docentnaam: 'Print de oplossing', vellen: [{ soort: 'leerling', titel, inhoud: [rooster(k, false), maak('div', { class: 'puzzelkolommen' }, tips('Across', k.across), tips('Down', k.down))] }, { soort: 'docent', titel: `${titel}: solution`, inhoud: [rooster(k, true), maak('div', { class: 'puzzelkolommen', lang: 'en' }, ...[['Across', k.across], ['Down', k.down]].map(([naam, rijen]) => maak('div', {}, maak('h4', {}, naam), maak('ul', { class: 'puzzeltips' }, ...rijen.map((r) => maak('li', {}, maak('b', {}, `${r.nr} `), r.woord))))))] }] };
    },
  });


  // ---------- Woordzoeker ----------
  voeg('word-search', {
    velden: [{ id: 'titel', soort: 'regel', naam: 'Titel van de puzzel', waarde: 'Word search', max: 80 }, { id: 'lijst', soort: 'lijst', min: 3, alleenEngels: true }, { id: 'maat', soort: 'keuze', naam: 'Raster', keuzes: [['10', '10 bij 10'], ['12', '12 bij 12'], ['15', '15 bij 15'], ['18', '18 bij 18']], waarde: '12' }, { id: 'richting', soort: 'keuze', naam: 'Richtingen', keuzes: [['eenvoudig', 'Van links naar rechts en van boven naar beneden'], ['schuin', 'Ook schuin'], ['alles', 'Alle kanten op, ook achterstevoren']] }, { id: 'toon', soort: 'keuze', naam: 'Onder de puzzel staat', keuzes: [['en', 'de Engelse woorden'], ['nl', 'de Nederlandse woorden. De leerling zoekt het Engels'], ['geen', 'alleen hoeveel woorden er zijn']] }],
    voorbeeld: { titel: 'By the Sea', lijst: VOORBEELDWOORDEN, maat: '12', richting: 'schuin', toon: 'nl' }, opnieuw: true, knop: 'Maak de puzzel',
    maak: (w, zaad) => {
      const nl = new Map(w.lijst.map(([a, b]) => [a, b])), z = Reken.woordzoeker(w.lijst.map((x) => x[0]), { maat: Number(w.maat), richting: w.richting }, Reken.toeval(zaad)); if (z.fout) return z;
      const vak = new Set(z.ligt.flatMap((l) => [...l.w].map((_, i) => `${l.x + l.dx * i},${l.y + l.dy * i}`))), raster = (gemarkeerd) => maak('div', { class: 'puzzelvak' }, maak('table', { class: 'woordzoeker', lang: 'en', 'aria-label': gemarkeerd ? 'Oplossing' : 'Woordzoeker' }, maak('tbody', {}, ...z.rooster.map((r, y) => maak('tr', {}, ...r.map((l, x) => maak('td', gemarkeerd && vak.has(`${x},${y}`) ? { class: 'raak' } : {}, l)))))));
      const mist = w.toon === 'nl' ? z.ligt.filter((l) => !nl.get(l.woord)).length : 0, onder = w.toon === 'geen' ? p(`Find ${z.ligt.length} words.`, { lang: 'en' }) : maak('ul', { class: 'zoekwoorden', lang: w.toon }, ...z.ligt.map((l) => l.woord).sort((a, b) => a.localeCompare(b, 'en')).map((x) => maak('li', {}, w.toon === 'nl' ? nl.get(x) || x : x))), titel = w.titel.trim() || 'Word search', RICHTING = { '1,0': 'naar rechts', '0,1': 'naar beneden', '1,1': 'schuin naar rechtsonder', '1,-1': 'schuin naar rechtsboven', '-1,0': 'naar links', '0,-1': 'naar boven', '-1,-1': 'schuin naar linksboven', '-1,1': 'schuin naar linksonder' };
      return { weg: z.weg, tips: [`${z.ligt.length} woorden in de puzzel.`, ...(mist ? [`Bij ${mist} woorden is geen vertaling ingevuld. Daar staat het Engelse woord.`] : [])], printnaam: 'Print de puzzel', docentnaam: 'Print de oplossing', vellen: [{ soort: 'leerling', titel, inhoud: [raster(false), onder] }, { soort: 'docent', titel: `${titel}: solution`, inhoud: [raster(true), maak('ul', { class: 'puzzeltips' }, ...z.ligt.map((l) => maak('li', {}, maak('b', { lang: 'en' }, l.woord), `: rij ${l.y + 1}, kolom ${l.x + 1}, ${RICHTING[`${l.dx},${l.dy}`]}`)))] }] };
    },
  });


  // ---------- Een onderwerp om over te praten ----------
  voeg('random-topic', { bouw: (doos) => {
    const niveau = Tools.maakVeld({ id: 'niveau', soort: 'keuze', naam: 'Niveau', keuzes: ['A1', 'A2', 'B1', 'B2'].map((n) => [n, n]), waarde: 'A2' }), thema = Tools.maakVeld({ id: 'thema', soort: 'keuze', naam: 'Thema', keuzes: [['', 'Alle thema’s'], ...Object.entries(PRAATTHEMAS)] }), kaart = maak('div', { class: 'onderwerpkaart', role: 'status', lang: 'en' }), klok = Klok.maak(60), stand = p('', { class: 'zacht' }); let gehad = [];
    const vulling = () => Object.entries(PRAATONDERWERPEN).filter(([t]) => !thema.geef() || t === thema.geef()).flatMap(([, per]) => per[niveau.geef()]);
    const trek = () => { const alles = vulling(); let over = alles.filter((x) => !gehad.includes(x[0])); if (!over.length) { const laatste = gehad.at(-1); gehad = []; over = alles.filter((x) => x[0] !== laatste); } const x = over[Math.floor(Math.random() * over.length)]; gehad.push(x[0]); klok.zet(60); kaart.replaceChildren(maak('p', { class: 'grootvraag' }, x[0]), maak('p', {}, x[1])); stand.textContent = `Dit is onderwerp ${gehad.length} van ${alles.length}. Pas als je alles hebt gehad, komt er een terug.`; };
    for (const v of [niveau, thema]) v.element.addEventListener('change', () => { gehad = []; trek(); });
    doos.replaceChildren(maak('div', { class: 'kaart toolvorm' }, niveau.doos, thema.doos, maak('div', { class: 'knoppen' }, Tools.knop('Ander onderwerp', 'dobbel', trek, 'knop'))), maak('section', { class: 'uitkomstvak', 'aria-label': 'Het onderwerp' }, kaart, klok.element, stand, p('Een leerling mag altijd voor een verzonnen personage antwoorden.', { class: 'zacht' }))); trek();
  } });
})();
