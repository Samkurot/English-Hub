'use strict';

// Docentenbibliotheek: de pagina's van een luisterles.
//
//   les      voor in de klas: de speler, de vragen in twee rondes, terugluisteren en samen oefenen. Zonder antwoorden.
//   docent   alleen voor de docent: antwoorden met uitleg, tips, de Engelse luistertekst en de bestanden
//
// Het zijn twee aparte pagina's met elk een eigen controle op de server. In de pagina voor de klas zit dus nergens een antwoord verstopt.
// Zonder JavaScript staan alle stappen onder elkaar, met de gewone speler van de browser. js/luisterles.js maakt er stappen van.

const C = require('./catalogus');
const D = require('./downloads');
const L = require('./luister');
const T = require('./toegang');
const { bouw: { bijVak, h, i, pagina } } = require('./paginas');

const SCRIPT = ['/js/luisterles.js'], STIJL = '/css/luister.css';
const meervoud = (n, een, veel) => `${n} ${n === 1 ? een : veel}`;

// Waar staat deze les? "plek" is het adres van de luisterles zelf, "concept" is alleen gevuld in het beheer.
//   thuis    de lespagina          bestand   waar je een bestand ophaalt          cijfer   Grade Studio met het puntentotaal van deze les
const vanBuiten = (item) => { const nu = C.opId(item.id)?.versie === item.versie; return { plek: `/luisterles/${nu ? item.slug : item.versie}`, thuis: `/lesmateriaal/${item.slug}`, cijfer: nu ? `/grade-studio?les=${item.slug}` : '/grade-studio', bestand: (b) => (item.open.some((x) => x.id === b.id) ? D.werkbladAdres(item, b) : `/download/${item.versie}/${b.id}`), concept: null }; };
const vanConcept = (item) => ({ plek: `/voorvertoning/${item.id}/luisterles`, thuis: `/voorvertoning/${item.id}`, cijfer: `/voorvertoning/${item.id}/grade-studio`, bestand: (b) => `/api/beheer/bestanden/${b.id}/download`, concept: `/admin.html#lespakket/${item.id}/bestanden` });

const WIE_HOORT = { intern: 'De opname staat op “Intern”: niemand anders kan hem horen.', gratis: 'Je koos: iedereen mag de opname horen.', los: 'Je koos: de opname hoort bij het docentpakket.', abonnement: 'Je koos: de opname hoort bij het abonnement.' };
const conceptregel = (item, waar) => waar.concept && h`<p class="melding wproefdruk"><span><strong>${C.opId(item.id) ? 'Voorvertoning van je werkversie.' : 'Dit is een concept.'}</strong> Alleen jij ziet deze pagina. ${WIE_HOORT[L.opnameVan(item)?.toegang] ?? ''}</span> <a href="${waar.concept}">Kies wie de opname mag horen</a></p>`;
const feiten = (item) => { const { p } = item; return h`<ul class="lfeiten"><li>${C.niveauVan(p)}</li><li>${C.voorWie(p)}</li><li>Opname van <strong>${C.klok(p.luister.duur)}</strong> minuten</li>${p.duur && h`<li>Les van ${p.duur} minuten</li>`}</ul>`; };

// ==================== DE SPELER ====================

const TEKEN = { speel: 'M8 5.500v13l10.500-6.500z', pauze: 'M8.500 5.500v13M15.500 5.500v13' };
const speler = (waar) => h`<section class="lspeler donker" aria-label="Speler">
      <audio controls preload="metadata" src="${waar.plek}/opname.mp3"></audio>
      <div class="lbediening" hidden>
        <button type="button" class="lspeel" aria-label="Speel af"><svg class="speel" viewBox="0 0 24 24" aria-hidden="true"><path d="${TEKEN.speel}"/></svg><svg class="pauze" viewBox="0 0 24 24" aria-hidden="true"><path d="${TEKEN.pauze}"/></svg></button>
        <button type="button" class="lterug10" aria-label="10 seconden terug">${i('terug')}<span class="lvol">10 seconden terug</span><span class="lklein">10 sec.</span></button>
        <div class="lbalk"><input type="range" min="0" max="1" step="1" value="0" aria-label="Plek in de opname"><p class="ltijd"><span class="lnu">0:00</span><span aria-hidden="true"> / </span><span class="verborgen"> van </span><span class="ltotaal">0:00</span></p><p class="lstand" role="status"></p></div>
        <fieldset class="ltempo"><legend>Snelheid</legend>${[['0.85', '0,85×', 'rustiger'], ['1', '1×', 'gewoon'], ['1.1', '1,1×', 'sneller']].map(([w, naam, uitleg]) => h`<label><input type="radio" name="tempo" value="${w}" autocomplete="off"${w === '1' && h` checked`}><span>${naam}<span class="verborgen">, ${uitleg}</span></span></label>`)}</fieldset>
      </div>
    </section>`;
const heel = () => h`<button type="button" class="knop" data-heel hidden>${i('luisteren')}<span>Speel de hele opname</span></button>`;
const stukknop = (van, tot, waarvan) => h`<button type="button" class="knop lijn klein" data-van="${van}" data-tot="${tot}" data-wat="${waarvan}" hidden>${i('luisteren')}<span class="lstuktekst">Luister dit stukje terug</span><span class="verborgen">: ${waarvan}</span></button>`;

// ==================== VOOR IN DE KLAS ====================

function vraag(q) {
  const nr = h`<span class="lnr">${q.number}</span>`, tip = q.note && h`<p class="ltip">${q.note}</p>`;   // een aanwijzing die ook voor de vragen eronder geldt
  return q.kind === 'single-choice'
    ? h`<li class="lvraag" data-nr="${q.number}">${tip}<fieldset><legend>${nr}<span>${q.question}</span></legend>${Object.entries(q.options).map(([letter, tekst]) => h`<label class="wkeuze"><input type="radio" name="vraag-${q.number}" value="${letter}" autocomplete="off"><span><b>${letter}</b> <span class="lkeuzetekst">${tekst}</span></span></label>`)}</fieldset></li>`
    : h`<li class="lvraag" data-nr="${q.number}">${tip}<label class="lkort" for="vraag-${q.number}">${nr}<span>${q.question}</span></label><input type="text" id="vraag-${q.number}" maxlength="80" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${q.placeholder ?? 'Kort antwoord'}"></li>`;
}
// Na het luisteren. Een les heeft een gesprek op twee niveaus met een slotvraag, of een zin uit het gesprek met een korte spreektaak.
const oefenen = (a) => (a.target
  ? h`<div class="loefen"><div class="kaart"><h3>Zeg het in het Engels</h3><p class="lzin"><strong lang="en">${a.target}</strong> <span>${a.meaning}</span></p><p>${a.task}</p></div><div class="kaart"><h3>Extra: luister naar de toon</h3><p>${a.tone}</p>${a.toneReplay && stukknop(a.toneReplay.startMs, a.toneReplay.endMs, 'de extra vraag')}</div></div>`
  : h`<h3>${a.title}</h3><div class="loefen"><div class="kaart"><h4>Basis</h4><p>${a.task}</p><p><strong>Hulp:</strong> ${a.help}</p></div><div class="kaart"><h4>Extra uitdaging</h4><p>${a.extra}</p></div></div>
      <h3>Tot slot</h3><ul class="punten"><li>${a.exitQuestion}</li><li>${a.reflection}</li></ul>`);
const RONDE = { 1: ['Eerste keer luisteren', 'Waar gaat het over?'], 2: ['Tweede keer luisteren', 'Let op de details'] };

function les(item, mag, rechten, waar) {
  const o = L.opdracht(item), { p } = item, blad = item.bestanden.find((b) => b.rol === 'werkblad-pdf'), rondes = mag.opdracht ? o.instructions : [], a = o.after;
  const stappen = [...rondes.map((r) => RONDE[r.round]?.[0] ?? `Ronde ${r.round}`), ...(mag.opdracht ? ['Samen nabespreken', 'Samen oefenen'] : [])], naam = (n) => `stap-${n}`;
  const verder = (n) => n < stappen.length && h`<p class="lverder" hidden><button type="button" class="knop" data-naar="${n + 1}">Verder: ${stappen[n].toLowerCase()}${i('pijl')}</button></p>`;
  const stap = (n, onder, inhoud) => h`<section class="lstap" id="${naam(n)}" aria-labelledby="${naam(n)}-kop"><h2 id="${naam(n)}-kop" tabindex="-1">${stappen[n - 1]}</h2>${onder && h`<p class="londer">${onder}</p>`}${inhoud}${verder(n)}</section>`;
  return pagina({ titel: `${item.titel}: luisterles | English Hub`, pad: waar.plek, noindex: true, rechten, klas: 'wluister', stijl: STIJL, scripts: SCRIPT, actief: bijVak('Listening'), inhoud: h`<div class="breed" id="luisterles">
    ${conceptregel(item, waar)}
    <p class="wterug"><a href="${waar.thuis}">${i('terug')}<span>Terug naar de les</span></a></p>
    <h1 lang="${item.taal}">${item.titel}</h1>
    <p class="wintro">${p.doelen[0]}</p>
    ${feiten(item)}
    ${mag.opdracht && h`<section class="kaart lvooraf" aria-labelledby="k-vooraf"><div><h2 id="k-vooraf">Voor het luisteren</h2><p>${o.before}</p></div>${blad && h`<a class="knop lijn" href="${waar.bestand(blad)}" download>${i('download')}Werkblad downloaden</a>`}</section>`}
    ${speler(waar)}
    ${!mag.opdracht && h`<p class="melding">De vragen bij deze opname zitten in het docentpakket. <a href="${waar.thuis}#docentpakket">Bekijk wat erbij hoort</a></p>`}
    ${stappen.length > 0 && h`<nav class="lstappen" aria-label="Stappen van de les" hidden><ol>${stappen.map((s, n) => h`<li><button type="button" data-naar="${n + 1}"><span class="lstapnr">${n + 1}</span><span>${s}</span></button></li>`)}</ol></nav>`}
    ${rondes.map((r, n) => stap(n + 1, RONDE[r.round]?.[1], h`<p class="lopdracht">${r.text}</p>${heel()}<ol class="lvragen">${o.questions.filter((q) => r.questionNumbers.includes(q.number)).map(vraag)}</ol>`))}
    ${mag.opdracht && stap(rondes.length + 1, 'Vergelijk je antwoorden. Twijfel je? Luister het stukje terug.', h`<ol class="lvragen">${o.questions.map((q) => h`<li class="lvraag lnabespreken"><div><p class="lkort"><span class="lnr">${q.number}</span><span>${q.question}</span></p><p class="ljij" data-antwoord="${q.number}" hidden></p></div>${stukknop(q.replay.startMs, q.replay.endMs, `vraag ${q.number}`)}</li>`)}</ol>`)}
    ${mag.opdracht && stap(rondes.length + 2, a.target && 'Werk in tweetallen', oefenen(a))}
    <p class="lstemmen">De gesprekken zijn nagespeeld met computerstemmen${p.luister.accent && ` (${p.luister.accent.replace(/^Verschillende/, 'verschillende')})`}. Wat je hier invult, blijft op dit apparaat en is weg als je de pagina sluit.</p>
    ${mag.docent && h`<p class="ldocentlink"><a class="link" href="${waar.plek}/docent">Voor de docent: antwoorden, tips en luistertekst ${i('pijl')}</a></p>`}
  </div>` });
}

// ==================== VOOR DE DOCENT ====================

// De koppen zijn dezelfde als in de docentenhandleiding op papier. De eerste zes zijn van de lessen met twee lijsten (luisterset.js).
const TIPS = [['start', 'Voor het luisteren'], ['eerste', 'Eerste keer luisteren'], ['tweede', 'Tweede keer luisteren'], ['terug', 'Terugluisteren'], ['toon', 'Extra: de toon'], ['oefen', 'Samen oefenen'],
  ['kind', 'Over de opname'], ['focus', 'Luisterdoel'], ['coach', 'Na de eerste keer luisteren'], ['support', 'Hulp voor basis'], ['tips', 'Gericht terugluisteren'], ['feedback', 'Nabespreking'], ['plus', 'Extra voor kader'], ['slot', 'Slotvraag'], ['sample', 'Voorbeeld in het Engels']];

function docent(item, mag, rechten, waar) {
  const o = L.opdracht(item), d = L.docent(item), { p } = item, n = d.teacherNotes, max = o.questions.reduce((s, q) => s + q.points, 0), bij = new Map(d.answers.map((x) => [x.questionId, x]));
  // Waar begint een zin? We schrijven de tijd net zo op als op het papier van deze les: gewoon afgerond, of naar beneden.
  const begin = (ms) => C.klok(d.floorTimes ? Math.floor(ms / 1000) * 1000 : ms);
  // Bij twee tips hoort een stukje uit de opname
  const terug = (k) => { const [van, tot] = { tips: n.replaySeconds, toon: n.toonSeconds }[k] ?? []; return Number.isFinite(van) && mag.opname && stukknop(van * 1000, tot * 1000, `${begin(van * 1000)} tot ${C.klok(tot * 1000)}`); }, bestanden = item.bestanden.filter((b) => waar.concept || T.bestandenVoor(rechten, item).has(b.id));
  const antwoord = (q) => {
    const x = bij.get(q.id), ook = (x.acceptedAnswers ?? []).filter((t) => t !== x.modelAnswer);
    return h`<li class="lvraag lantwoord"><div><p class="lkort"><span class="lnr">${q.number}</span><span>${q.question}</span></p>
        <p class="lgoed"><strong>${x.correctChoice ? h`${x.correctChoice}. ${q.options[x.correctChoice]}` : x.modelAnswer}</strong></p>
        ${ook.length > 0 && h`<p class="look"><span>Ook goed:</span> ${ook.join(', ')}</p>`}
        <p class="zacht">${x.explanation} (${begin(q.replay.startMs)} tot ${C.klok(q.replay.endMs)})</p></div>
      <div class="lnakijk">${mag.opname && stukknop(q.replay.startMs, q.replay.endMs, `vraag ${q.number}`)}<label class="wkeuze lvink" hidden><input type="checkbox" data-punten="${q.points}" autocomplete="off"><span>Goed<span class="verborgen">: vraag ${q.number}</span></span></label></div></li>`;
  };
  return pagina({ titel: `${item.titel}: voor de docent | English Hub`, pad: `${waar.plek}/docent`, noindex: true, rechten, klas: 'wluister', stijl: STIJL, scripts: SCRIPT, actief: bijVak('Listening'), inhoud: h`<div class="breed" id="luisterles">
    ${conceptregel(item, waar)}
    <p class="wterug"><a href="${mag.opname ? waar.plek : waar.thuis}">${i('terug')}<span>${mag.opname ? 'Terug naar de luisterles' : 'Terug naar de les'}</span></a></p>
    <h1>Voor de docent: <span lang="${item.taal}">${item.titel}</span></h1>
    <p class="wintro">Hier staan de antwoorden. Laat deze pagina niet op het bord zien terwijl de klas nog luistert.</p>
    ${feiten(item)}
    <p class="lspring"><a href="#antwoorden">Antwoorden</a> <a href="#lesverloop">Lesverloop en tips</a> <a href="#luistertekst">Luistertekst</a> <a href="#bestanden">Bestanden</a></p>
    ${mag.opname && speler(waar)}
    <section class="wsectie" id="antwoorden" aria-labelledby="k-antw"><h2 id="k-antw">Antwoorden en nakijken</h2>
      <p>Elke vraag is 1 punt. Een duidelijk antwoord in het Nederlands of Engels telt, ook met een spelfout. Bij een kort antwoord beslis jij.</p>
      <ol class="lvragen">${o.questions.map(antwoord)}</ol>
      <div class="kaart ltelling" hidden><p role="status"><strong class="lscore">0</strong> van de ${max} punten</p><button type="button" class="knop lijn klein" data-wis>Wis de vinkjes</button><a class="knop klein" href="${waar.cijfer}">${i('voortgang')}Reken om in Grade Studio</a><p class="zacht">Zet een vinkje bij elk goed antwoord. Vul de punten daarna zelf in bij Grade Studio. Er wordt niets bewaard of verstuurd.</p></div>
      <noscript><p><a class="knop" href="${waar.cijfer}">Reken punten om in Grade Studio</a></p></noscript></section>
    <section class="wsectie" id="lesverloop" aria-labelledby="k-verloop"><h2 id="k-verloop">Lesverloop en tips</h2>
      ${p.fasen.length > 0 && h`<ol class="wfasen">${p.fasen.map((f) => h`<li><span class="wmin"><strong>${f.min}</strong> min</span><div><h3>${f.naam}</h3><p>${f.wat}</p></div></li>`)}</ol>`}
      <dl class="ltips">${TIPS.filter(([k]) => n[k]).map(([k, kop]) => h`<div><dt>${kop}</dt><dd><p${k === 'sample' && h` lang="en"`}>${n[k]}</p>${terug(k)}</dd></div>`)}</dl></section>
    <section class="wsectie" id="luistertekst" aria-labelledby="k-tekst"><h2 id="k-tekst">Engelse luistertekst</h2><p>Laat de tekst pas na het luisteren zien.</p>
      <ol class="ltekst" lang="en">${d.transcript.map((r) => h`<li><span class="ltekst-tijd">${begin(r.startMs)}</span><strong>${r.speaker}</strong><span>${r.text}</span></li>`)}</ol></section>
    <section class="wsectie" id="bestanden" aria-labelledby="k-best"><h2 id="k-best">Bestanden</h2>
      <ul class="wbestanden">${bestanden.map((b) => h`<li><div><p class="bnaam">${b.wat || b.naam}</p><p class="bmaat">${[C.NAAM[b.soort], b.paginas && meervoud(b.paginas, 'pagina', 'pagina’s'), C.mb(b.grootte)].filter(Boolean).join(', ')}</p></div><a class="knop lijn" href="${waar.bestand(b)}" download aria-label="Download ${b.wat || b.naam}, ${C.NAAM[b.soort]}">${i('download')}Download</a></li>`)}</ul></section>
    <p class="lstemmen">De stemmen en de geluiden om de gesprekken heen zijn met de computer gemaakt.${p.luister.accent && ' De accenten zijn oefenvoorbeelden.'}</p>
  </div>` });
}

module.exports = { les, docent, vanBuiten, vanConcept };
