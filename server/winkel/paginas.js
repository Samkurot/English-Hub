'use strict';

// Docentenbibliotheek: de pagina's die een bezoeker ziet.
//
// De server maakt elke pagina kant-en-klaar. Zoeken, bekijken en gratis downloaden werken dus ook als JavaScript niet laadt.
// js/winkel.js maakt het daarna prettiger: filteren zonder verspringen, bewaren op dit apparaat, en afrekenen.
//
// Alles wat je in h`...` invult, wordt vanzelf veilig gemaakt. Een titel met < of > kan de pagina dus niet kapotmaken.

const instellingen = require('../instellingen');
const { toonDag, dagVan, tel } = require('../admin/basis');
const Instel = require('./instel');
const Pakket = require('./pakket');
const C = require('./catalogus');
const Zoeken = require('./zoeken');
const T = require('./toegang');
const D = require('./downloads');
const Betalen = require('./betalen');

const { euro } = Instel, SLOGAN = 'Plan less. Teach more.', INTRO = 'Vind kant-en-klare lessen Engels voor jouw klas. Bekijk het materiaal en download precies wat je nodig hebt.';

// ==================== HULPJES ====================

class Stuk { constructor(t) { this.t = t; } }
const netjes = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const erin = (w) => (w === null || w === undefined || w === false || w === true ? '' : w instanceof Stuk ? w.t : Array.isArray(w) ? w.map(erin).join('') : netjes(w));
const h = (delen, ...waarden) => new Stuk(delen.reduce((uit, d, i) => uit + d + (i < waarden.length ? erin(waarden[i]) : ''), ''));
const i = (naam) => h`<span class="i i-${naam}" aria-hidden="true"></span>`;
const dag = (moment) => toonDag(dagVan(moment));
// Een tekst uit het beheer: lege regels maken alinea's, een regel met een streepje wordt een lijst
const alsTekst = (tekst) => String(tekst).split(/\n\s*\n/).map((blok) => {
  const uit = [];
  for (const r of blok.split('\n')) { const punt = r.match(/^\s*-\s+(.*)/); if (punt && Array.isArray(uit.at(-1))) uit.at(-1).push(punt[1]); else uit.push(punt ? [punt[1]] : r); }
  return uit.map((d) => (Array.isArray(d) ? h`<ul class="punten">${d.map((x) => h`<li>${x}</li>`)}</ul>` : /^[^.:]{2,60}\??$/.test(d.trim()) && uit.length > 1 && d === uit[0] ? h`<h2>${d}</h2>` : h`<p>${d}</p>`));
});

// ==================== DE BUITENKANT VAN ELKE PAGINA ====================

const MENU = [['/lesmateriaal', 'Lesmateriaal'], ['/gratis', 'Gratis lessen'], ['/prijzen', 'Prijzen']];
function pagina({ titel, beschrijving = INTRO, pad = '/', inhoud, rechten = null, noindex = false, plaat = null, klas = '' }) {
  const heeft = Boolean(rechten?.koper || rechten?.los.size || rechten?.abonnement), adres = instellingen.adres;
  return h`<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${titel}</title>
  <meta name="description" content="${beschrijving}">
  ${noindex ? h`<meta name="robots" content="noindex">` : h`<link rel="canonical" href="${adres}${pad}">
  <meta property="og:site_name" content="English Hub"><meta property="og:type" content="website"><meta property="og:title" content="${titel}"><meta property="og:description" content="${beschrijving}"><meta property="og:url" content="${adres}${pad}">${plaat && h`<meta property="og:image" content="${adres}${plaat}">`}`}
  <meta name="theme-color" content="#0c2340">
  <link rel="icon" href="/icoon.svg">
  <link rel="preload" href="/lettertype/atkinson.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/css/huisstijl.css">
  <link rel="stylesheet" href="/css/winkel.css">
  <script src="/js/winkel.js" defer></script>
</head>
<body class="${klas}">
  <a class="sla-over" href="#inhoud">Ga naar de inhoud</a>
  ${instellingen.proef && h`<p class="proefstrook"><span><strong>Testomgeving.</strong> Betalen en mailen is hier nagemaakt.</span> <a href="/proefpost">Open de testpostbus</a></p>`}
  <header class="wtop">
    <div class="breed">
      <a class="merk" href="/" aria-label="English Hub, naar de homepage"><img src="/icoon.svg" alt="" width="36" height="36"><span lang="en">English Hub</span></a>
      <nav aria-label="Hoofdmenu"><ul>${MENU.map(([naar, naam]) => h`<li><a href="${naar}"${pad === naar && h` aria-current="page"`}>${naam}</a></li>`)}</ul></nav>
      <a class="alklein" href="${heeft ? '/mijn-aankopen' : '/al-betaald'}">${heeft ? 'Mijn aankopen' : 'Al betaald?'}</a>
    </div>
  </header>
  <main id="inhoud" tabindex="-1">
${inhoud}
  </main>
  <footer class="wvoet donker">
    <div class="breed">
      <div><p class="merk"><img src="/icoon.svg" alt="" width="36" height="36"><span lang="en">English Hub</span></p><p class="slogan" lang="en">${SLOGAN}</p></div>
      <nav aria-label="Informatie en hulp"><ul>
        <li><a href="/over">Over English Hub</a></li><li><a href="/vragen">Veelgestelde vragen</a></li><li><a href="/contact">Contact</a></li>
        <li><a href="/al-betaald">Al betaald?</a></li><li><a href="/abonnement">Abonnement beheren</a></li><li><a href="/herroepen">Koop ongedaan maken</a></li>
        <li><a href="/gebruiksvoorwaarden">Gebruiksvoorwaarden</a></li><li><a href="/verkoopvoorwaarden">Verkoopvoorwaarden</a></li><li><a href="/privacy">Privacy</a></li>
      </ul></nav>
    </div>
  </footer>
</body>
</html>`.t;
}
const smal = (titel, inhoud) => h`<div class="breed smal"><h1>${titel}</h1>${inhoud}</div>`;


// ==================== DE LESKAART ====================

const typeNaam = (p) => Pakket.SOORTEN[p.soort];
const label = (item, toegang) => (toegang.reden === 'gratis' ? h`<span class="wlabel gratis">Gratis</span>` : toegang.mag ? h`<span class="wlabel toegang">${i('vink')}Je hebt toegang</span>` : h`<span class="wlabel">${euro(item.prijs)} of met abonnement</span>`);
const feit = (icoon, naam, waarde) => waarde && h`<li>${i(icoon)}<span class="verborgen">${naam}: </span>${waarde}</li>`;
const plaatje = (v, extra = '') => h`<img src="/voorbeeld/${v.id}" alt="${v.tekst}" width="${v.breed}" height="${v.hoog}" ${new Stuk(extra)}>`;
const bewaarknop = (item) => h`<button type="button" class="bewaar" data-bewaar="${item.slug}" data-titel="${item.titel}" aria-pressed="false" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4h11v16.5L12 16.2l-5.500 4.300z"/></svg><span class="verborgen">Bewaar ${item.titel} op dit apparaat</span></button>`;

function kaart(item, rechten, { anders = [], datum = false, kop = 'h3' } = {}) {
  const { p } = item, toegang = T.beoordeel(rechten, item), adres = `/lesmateriaal/${item.slug}`, eerste = item.voorbeelden[0];
  return h`<article class="wkaart">
  <a class="wbeeld${eerste && eerste.breed > eerste.hoog ? ' liggend' : ''}" href="${adres}" tabindex="-1" aria-hidden="true">${eerste && plaatje({ ...eerste, tekst: '' }, 'loading="lazy"')}</a>
  <div class="wtekst">
    <p class="wsoort"><span>${typeNaam(p)}</span>${label(item, toegang)}</p>
    ${new Stuk(`<${kop}>`)}<a href="${adres}" lang="en">${item.titel}</a>${new Stuk(`</${kop}>`)}
    <ul class="wfeiten">
      ${feit('vaardigheden', 'Vaardigheid', h`<span lang="en">${C.lijstje(p.vaardigheden)}</span>`)}
      ${feit('groep', 'Voor', C.voorWie(p))}
      ${feit('niveau', 'Niveau en tijd', [C.niveauVan(p), C.hoeLang(p)].filter(Boolean).join(', '))}
      ${feit('werkblad', 'Bestanden', C.lijstje(C.types(item.bestanden)))}
    </ul>
    ${anders.length > 0 && h`<p class="wanders">Let op: ${C.lijstje(anders)}.</p>`}
    ${datum && h`<p class="wdatum">Toegevoegd op ${dag(item.sinds)}</p>`}
    <div class="wknoppen">
      ${toegang.mag ? h`<a class="knop" href="/download/${item.versie}/pakket.zip" download aria-label="Download lespakket ${item.titel}">${i('download')}Download lespakket</a>` : h`<a class="knop lijn" href="${adres}" aria-label="Bekijk ${item.titel}">Bekijk de les</a>`}
      ${bewaarknop(item)}
    </div>
  </div>
</article>`;
}
const rooster = (kaarten, klas = '') => h`<div class="wrooster ${klas}">${kaarten}</div>`;


// ==================== HOMEPAGE ====================

function zoekveld(tekst = '', groot = false) {
  return h`<form class="wzoek${groot ? ' groot' : ''}" action="/lesmateriaal" method="get" role="search">
    <label class="verborgen" for="zoek">Zoek lesmateriaal</label>${i('zoek')}
    <input id="zoek" name="zoek" type="search" value="${tekst}" maxlength="120" placeholder="Onderwerp, klas of vaardigheid" autocomplete="off" enterkeyhint="search">
    <button class="knop" type="submit">${groot ? 'Vind lesmateriaal' : 'Zoek'}</button>
  </form>`;
}
function home(rechten) {
  const alle = C.online(), w = Instel.winkel(), gratis = C.gratisLessen(), voorbeelden = Zoeken.voorbeelden();
  const gekozen = w.uitgelicht.map((id) => alle.find((x) => x.id === id)).filter(Boolean), etalage = (gekozen.length ? gekozen : gratis)[0] ?? alle[0];
  const recent = alle.filter((x) => !gratis.includes(x)).slice(0, 3), staand = etalage?.voorbeelden.find((v) => v.hoog > v.breed), liggend = etalage?.voorbeelden.filter((v) => v.breed > v.hoog) ?? [];
  const volgorde = [...w.categorieen, ...Pakket.VAARDIGHEDEN], vaardig = [...new Set(volgorde)].map((v) => [v, alle.filter((x) => x.p.vaardigheden.includes(v)).length]).filter(([, n]) => n), isk = alle.filter((x) => x.p.schoolsoorten.includes('isk')).length;
  return pagina({ titel: `English Hub: ${SLOGAN}`, pad: '/', rechten, plaat: etalage && `/voorbeeld/${etalage.voorbeelden[0]?.id}`, klas: 'whome', inhoud: h`
    <section class="wheld donker"><div class="breed">
      <div class="wheldtekst">
        <h1 lang="en">${SLOGAN}</h1>
        <p class="wintro">${INTRO}</p>
        ${zoekveld('', true)}
        ${voorbeelden.length > 0 && h`<p class="wprobeer"><span>Probeer:</span> ${voorbeelden.map((v) => h`<a href="/lesmateriaal?zoek=${encodeURIComponent(v)}">${v}</a> `)}</p>`}
        ${gratis.length > 0 && h`<p><a class="knop lijn" href="/gratis">Bekijk gratis lessen</a></p>`}
      </div>
      ${etalage && h`<a class="wetalage" href="/lesmateriaal/${etalage.slug}" aria-label="Bekijk de les ${etalage.titel}">
        ${liggend[0] && h`<span class="wblad dia">${plaatje(liggend[0])}</span>`}${staand && h`<span class="wblad vel">${plaatje(staand)}</span>`}
        <span class="wonder"><span lang="en">${etalage.titel}</span><span>${typeNaam(etalage.p)}, ${C.voorWie(etalage.p)}</span></span>
      </a>`}
    </div></section>
    ${gratis.length > 0 && h`<section class="breed wsectie"><div class="wkop"><h2>Gratis lessen</h2><p>${gratis.length === 1 ? 'Dit lespakket is' : `Deze ${gratis.length} lespakketten zijn`} helemaal gratis. Je hoeft niets in te vullen.</p></div>${rooster(gratis.slice(0, 6).map((x) => kaart(x, rechten)))}</section>`}
    ${recent.length > 0 && h`<section class="breed wsectie"><div class="wkop"><h2>Nieuw in de bibliotheek</h2><a class="link" href="/lesmateriaal">Bekijk al het lesmateriaal ${i('pijl')}</a></div>${rooster(recent.map((x) => kaart(x, rechten, { datum: true })))}</section>`}
    ${vaardig.length > 0 && h`<section class="breed wsectie"><h2>Zoek op vaardigheid</h2><ul class="wvaardig">${vaardig.map(([v, n]) => h`<li><a href="/lesmateriaal?vaardigheid=${encodeURIComponent(v)}"><span lang="en">${v}</span> <span class="waantal">${tel(n, 'les', 'lessen')}</span></a></li>`)}${isk > 0 && h`<li><a href="/lesmateriaal?schoolsoort=isk"><span>ISK</span> <span class="waantal">${tel(isk, 'les', 'lessen')}</span></a></li>`}</ul></section>`}
    <section class="wband"><div class="breed wsectie"><h2>Zo werkt het</h2><ol class="wstappen">
      <li><h3>Zoek</h3><p>Typ wat je nodig hebt, bijvoorbeeld de klas, het onderwerp en de tijd.</p></li>
      <li><h3>Bekijk</h3><p>Je ziet het leerdoel, de lesfasen en echte bladzijden uit het materiaal.</p></li>
      <li><h3>Download</h3><p>Je krijgt pdf, Word en PowerPoint. Aanpassen voor je eigen klas mag.</p></li>
    </ol></div></section>
    <section class="breed wsectie"><div class="wkop"><h2>Meer dan de gratis lessen?</h2><p>Kies zelf: één les kopen, of toegang tot alles.</p></div>${opties({ item: null, rechten })}</section>` });
}


// ==================== DE BIBLIOTHEEK ====================

const PER = 24;
function lijst(zoek, rechten) {
  const vraag = Zoeken.leesVraag(zoek), mag = (x) => T.beoordeel(rechten, x).mag, uit = Zoeken.zoek(vraag, mag), bladen = Math.max(1, Math.ceil(uit.totaal / PER)), blad = Math.min(Math.max(Number(zoek.get('blad')) || 1, 1), bladen);
  if (vraag.tekst && !Zoeken.zoekIn(C.online(), vraag.tekst).length && !zoek.has('blad')) Zoeken.telMisser(vraag.tekst);
  const gekozen = Object.entries(vraag.filters).flatMap(([k, waarden]) => waarden.map((w) => ({ naam: Zoeken.FILTERS[k].keuzes(C.online())[w], groep: Zoeken.FILTERS[k].naam, adres: Zoeken.alsAdres(vraag, { filters: { [k]: waarden.filter((x) => x !== w) } }) })));
  const open = ['vaardigheid', 'schoolsoort', 'leerjaar', 'erk'], filterbaar = gekozen.length > 0, bladAdres = (n) => { const a = Zoeken.alsAdres(vraag); return n === 1 ? a : `${a}${a.includes('?') ? '&' : '?'}blad=${n}`; };
  const aantal = !uit.totaal ? 'Geen lesmateriaal gevonden' : vraag.tekst && uit.precies < uit.totaal ? (uit.precies ? `${tel(uit.precies, 'les past', 'lessen passen')} precies, ${uit.totaal - uit.precies} ${uit.totaal - uit.precies === 1 ? 'lijkt' : 'lijken'} erop` : `Geen les past precies. ${tel(uit.totaal, 'les lijkt', 'lessen lijken')} erop`) : `${tel(uit.totaal, 'resultaat', 'resultaten')}`;
  const titel = vraag.tekst ? `Zoeken: ${vraag.tekst}` : gekozen.length === 1 ? `Lesmateriaal: ${gekozen[0].naam}` : 'Lesmateriaal';
  const enkel = !vraag.tekst && Object.keys(vraag.filters).length === 1 && ['vaardigheid', 'schoolsoort'].includes(Object.keys(vraag.filters)[0]) && gekozen.length === 1 && uit.totaal > 0;
  return pagina({ titel: `${titel} | English Hub`, beschrijving: enkel ? `Kant-en-klare lessen Engels: ${gekozen[0].naam}. Bekijk het materiaal en download pdf, Word en PowerPoint.` : INTRO, pad: !zoek.size ? '/lesmateriaal' : Zoeken.alsAdres(vraag), noindex: Boolean(zoek.size) && !(enkel && blad === 1), rechten, klas: 'wlijst', inhoud: h`
    <div class="breed">
      <h1>Lesmateriaal</h1>
      <form id="zoekform" class="wzoek" action="/lesmateriaal" method="get" role="search">
        <label class="verborgen" for="zoek">Zoek lesmateriaal</label>${i('zoek')}
        <input id="zoek" name="zoek" type="search" value="${vraag.tekst}" maxlength="120" placeholder="Onderwerp, klas of vaardigheid" autocomplete="off" enterkeyhint="search">
        <button class="knop" type="submit">Zoek</button>
      </form>
      <div class="wkolommen" id="resultaat">
        <aside id="filters" class="wfilters" aria-label="Filters">
          <div class="wfilterkop"><h2>Filters</h2><button type="button" class="sluitfilters" hidden>${i('sluit')}<span class="verborgen">Sluit de filters</span></button></div>
          <div class="wfilterlijst">${uit.facetten.map((f) => h`<details${(open.includes(f.sleutel) || vraag.filters[f.sleutel]) && h` open`} data-facet="${f.sleutel}"><summary>${f.naam}${vraag.filters[f.sleutel] && h`<span class="waantal">${vraag.filters[f.sleutel].length} gekozen</span>`}</summary><fieldset><legend class="verborgen">${f.naam}</legend>
            ${f.een && h`<label class="wkeuze"><input type="radio" form="zoekform" name="${f.sleutel}" value="" id="f-${f.sleutel}-alles"${!vraag.filters[f.sleutel] && h` checked`}><span>Maakt niet uit</span></label>`}
            ${f.keuzes.map((k, n) => h`<label class="wkeuze${!k.aantal && !k.aan ? ' uit' : ''}"><input type="${f.een ? 'radio' : 'checkbox'}" form="zoekform" name="${f.sleutel}" value="${k.w}" id="f-${f.sleutel}-${n}"${k.aan && h` checked`}${!k.aantal && !k.aan && h` disabled`}><span>${k.naam}</span><span class="waantal">${k.aantal}</span></label>`)}</fieldset></details>`)}</div>
          <div class="wfiltervoet"><button class="knop" type="submit" form="zoekform">Toon ${tel(uit.totaal, 'resultaat', 'resultaten')}</button></div>
        </aside>
        <section class="wuitslag" aria-label="Resultaten">
          <div class="wbalk">
            <p class="wgevonden" role="status">${aantal}</p>
            <button type="button" class="knop lijn openfilters" aria-expanded="false" aria-controls="filters" hidden>${i('filter')}Filters${gekozen.length > 0 && ` (${gekozen.length})`}</button>
            <label class="wsorteer"><span>Sorteer op</span><select form="zoekform" name="sorteer" id="sorteer">${Object.entries(Zoeken.SORTEER).filter(([k]) => k !== 'beste' || vraag.tekst).map(([k, n]) => h`<option value="${k}"${k === vraag.sorteer && h` selected`}>${n}</option>`)}</select></label>
          </div>
          ${filterbaar && h`<ul class="wgekozen" aria-label="Gekozen filters">${gekozen.map((g) => h`<li><a href="${g.adres}"><span class="verborgen">Haal weg: ${g.groep}, </span>${g.naam}${i('sluit')}</a></li>`)}<li><a class="wis" href="${Zoeken.alsAdres({ tekst: vraag.tekst, filters: {}, sorteer: vraag.sorteer })}">Wis alle filters</a></li></ul>`}
          ${uit.totaal ? rooster(uit.rijen.slice((blad - 1) * PER, blad * PER).map((x) => kaart(x.item, rechten, { anders: x.anders, kop: 'h2' })), 'twee') : leeg(vraag, uit)}
          ${bladen > 1 && h`<nav class="wbladen" aria-label="Meer resultaten">${blad > 1 && h`<a class="knop lijn" href="${bladAdres(blad - 1)}">Vorige</a>`}<span>Bladzijde ${blad} van ${bladen}</span>${blad < bladen && h`<a class="knop lijn" href="${bladAdres(blad + 1)}">Volgende</a>`}</nav>`}
        </section>
      </div>
    </div>` });
}
function leeg(vraag, uit) {
  return h`<div class="kaart wleeg${Object.keys(vraag.filters).length ? '' : ' zonderfilter'}"><h2>Hier hebben we nog niets voor</h2>
    ${uit.ruimer.length ? h`<p>Haal één filter weg. Dan zie je wel iets:</p><ul>${uit.ruimer.slice(0, 4).map((r) => h`<li><a href="${r.adres}">Zonder “${r.wat}”</a>: ${tel(r.aantal, 'resultaat', 'resultaten')}</li>`)}</ul>` : h`<p>Probeer een ander woord, bijvoorbeeld het onderwerp in het Engels of het Nederlands.</p>${Zoeken.voorbeelden().length > 0 && h`<p class="wprobeer"><span>Dit werkt wel:</span> ${Zoeken.voorbeelden().map((v) => h`<a href="/lesmateriaal?zoek=${encodeURIComponent(v)}">${v}</a> `)}</p>`}`}
    <p><a class="link" href="/lesmateriaal">Bekijk al het lesmateriaal (${uit.alles}) ${i('pijl')}</a></p></div>`;
}
const gratis = (rechten) => { const lessen = C.gratisLessen(); return pagina({ titel: 'Gratis lessen Engels | English Hub', beschrijving: 'Volledige lespakketten Engels, gratis en zonder account. Met werkblad, PowerPoint, docentenhandleiding en antwoorden.', pad: '/gratis', rechten, inhoud: h`<div class="breed"><h1>Gratis lessen</h1><p class="wintro">${lessen.length ? 'Volledige lespakketten. Je kunt ze meteen downloaden. Je hoeft geen account te maken en geen e-mailadres in te vullen.' : 'Er staan nu geen gratis lessen online. Van elke les kun je wel voorbeelden bekijken.'}</p>${rooster(lessen.map((x) => kaart(x, rechten, { kop: 'h2' })))}<p class="wna"><a class="link" href="/lesmateriaal">Bekijk al het lesmateriaal ${i('pijl')}</a></p></div>` }); };


// ==================== DE LESPAGINA ====================

const SOORTNAAM = { pdf: 'pdf', docx: 'Word', pptx: 'PowerPoint', mp3: 'audio', png: 'afbeelding', jpg: 'afbeelding' };
function bestandsregel(b, item, mag) {
  const maat = [SOORTNAAM[b.soort], b.paginas && tel(b.paginas, 'pagina', 'pagina’s'), b.dias && tel(b.dias, 'dia', 'dia’s'), C.mb(b.grootte), b.bewerkbaar ? 'aan te passen' : null].filter(Boolean).join(', ');
  return h`<li><div><p class="bnaam">${b.wat}</p><p class="bmaat">${maat}</p><p class="bbestand">${b.naam}</p></div>${mag && h`<a class="knop lijn" href="/download/${item.versie}/${b.id}" download aria-label="Download ${b.wat}, ${SOORTNAAM[b.soort]}">${i('download')}Download</a>`}</li>`;
}
// Los kopen en het abonnement staan altijd gelijk naast elkaar. Er is nooit iets vooraf gekozen.
function opties({ item, rechten, compact = false }) {
  const { open, waarom } = Betalen.verkoop(), maand = Instel.prijs('maand'), los = item?.prijs ?? Instel.prijs('los'), kop = compact ? 'h3' : 'h3', t = (x) => new Stuk(x);
  if (!open && compact) return h`<p class="melding">Online kopen kan op dit moment niet. ${instellingen.proef ? waarom : 'De gratis lessen kun je gewoon downloaden.'}</p>`;
  const naar = (soort) => `/afrekenen?soort=${soort}${item ? `&les=${item.slug}` : ''}`;
  return h`<div class="wopties${compact ? ' compact' : ''}">
    <section class="wprijs">${t(`<${kop}>`)}Los lespakket${t(`</${kop}>`)}<p class="wbedrag">${euro(los)} <span>eenmalig</span></p><ul class="punten"><li>Alle bestanden van ${item ? 'deze les' : 'één les'}</li><li>Opnieuw downloaden wanneer je wilt</li><li>Er volgt nooit vanzelf een nieuwe betaling</li></ul>
      ${item ? h`<a class="knop" href="${naar('los')}">Koop deze les voor ${euro(los)}</a>` : h`<a class="knop" href="/lesmateriaal?toegang=los">Kies een les</a>`}</section>
    <section class="wprijs">${t(`<${kop}>`)}Maandabonnement${t(`</${kop}>`)}<p class="wbedrag">${euro(maand)} <span>per maand</span></p><ul class="punten"><li>Alle lespakketten, ook nieuwe</li><li>Wordt elke maand vanzelf verlengd</li><li>Elke dag online op te zeggen</li></ul>
      ${rechten?.abonnement ? h`<p class="wlabel toegang">${i('vink')}Je hebt dit abonnement</p>` : open ? h`<a class="knop" href="${naar('maand')}">Alle lessen voor ${euro(maand)} per maand</a>` : h`<p class="zacht">Online kopen kan op dit moment niet.</p>`}</section>
  </div>`;
}
// "proefdruk" is de voorvertoning in het beheer. Dan ziet de eigenaar de pagina zoals een bezoeker die nog niets kocht.
function les(item, rechten, proefdruk = null) {
  const { p } = item, toegang = proefdruk ? { mag: item.gratis, reden: item.gratis ? 'gratis' : 'betaald' } : T.beoordeel(rechten, item), eigen = toegang.mag ? item : T.besteVersie(rechten, item), leerling = item.bestanden.filter(D.isVeilig), docent = item.bestanden.filter((b) => !D.isVeilig(b));
  // Andere lessen onderaan. "Past ook bij deze klas" staat er alleen als de schoolsoort en het leerjaar echt overeenkomen.
  const deelt = (a, b) => a.filter((v) => b.includes(v)).length, rest = C.online().filter((x) => x.id !== item.id).map((x) => ({ x, klas: deelt(x.p.schoolsoorten, p.schoolsoorten) > 0 && (deelt(x.p.leerjaren, p.leerjaren) > 0 || !x.p.leerjaren.length || !p.leerjaren.length), n: deelt(x.p.vaardigheden, p.vaardigheden) * 2 + deelt(x.p.schoolsoorten, p.schoolsoorten) + deelt(x.p.erk, p.erk) })).sort((a, b) => b.n - a.n);
  const zelfdeKlas = rest.filter((r) => r.klas), ander = (zelfdeKlas.length ? zelfdeKlas : rest).slice(0, 3);
  const blok = eigen ? h`<section class="kaart wdownload" aria-labelledby="dl-kop">
      <p>${toegang.reden === 'gratis' ? h`<span class="wlabel gratis">Gratis</span>` : h`<span class="wlabel toegang">${i('vink')}Je hebt toegang</span>`}</p>
      <h2 id="dl-kop">${toegang.reden === 'gratis' ? 'Gratis downloaden' : 'Downloaden'}</h2>
      ${eigen !== item && h`<p class="zacht">Je hebt versie ${eigen.nummer} van deze les gekocht. Die kun je hier downloaden.</p>`}
      <a class="knop" href="/download/${eigen.versie}/pakket.zip" download>${i('download')}Download lespakket</a>
      <p class="zacht">Alle ${eigen.bestanden.length} bestanden in één zip, ${C.mb(D.grootteVan(eigen.bestanden))}</p>
      ${eigen.bestanden.some(D.isVeilig) && h`<a class="knop lijn" href="/download/${eigen.versie}/leerling.zip" download>${i('download')}Alleen leerlingmateriaal</a><p class="zacht">Zonder antwoorden en zonder notities voor de docent</p>`}
      ${toegang.reden === 'gratis' ? h`<p class="zacht">Je hoeft geen account te maken en geen e-mailadres in te vullen.</p>` : h`<p class="zacht">Zit je op een gedeelde computer? <button type="button" class="tekstknop" data-vergeet>Toegang op dit apparaat beëindigen</button></p>`}
    </section>` : h`<section class="kaart wdownload" aria-labelledby="dl-kop"><h2 id="dl-kop">Dit lespakket downloaden</h2><p class="zacht">Je betaalt voor de bestanden. Kies wat bij je past.</p>${opties({ item, rechten, compact: true })}<p class="wal">Al betaald? <a href="/al-betaald?les=${item.slug}">Ontvang een toegangslink</a></p></section>`;
  const lessen = [...new Set(p.fasen.map((f) => f.les))].sort((a, b) => a - b);
  return pagina({ titel: `${item.titel}: ${C.lijstje(p.vaardigheden)}, ${C.voorWie(p)} | English Hub`, beschrijving: p.samenvatting, pad: `/lesmateriaal/${item.slug}`, plaat: item.voorbeelden[0] && `/voorbeeld/${item.voorbeelden[0].id}`, rechten, noindex: Boolean(proefdruk), klas: 'wles', inhoud: h`
    ${proefdruk && h`<div class="breed"><p class="melding wproefdruk"><span><strong>Voorvertoning van versie ${item.nummer}.</strong> Alleen jij ziet deze pagina. De knoppen om te downloaden en te kopen staan hier uit.</span> <a href="${proefdruk.terug}">Terug naar het beheer</a></p></div>`}
    <div class="breed">
      <p class="wterug"><a href="/lesmateriaal" data-terug>${i('terug')}<span>Al het lesmateriaal</span></a></p>
      ${toegang.mag && toegang.reden !== 'gratis' && h`<p class="melding goed gelukt" id="gelukt" role="status">${i('vink')}<span><strong>Je betaling is gelukt.</strong> Je kunt het lespakket nu downloaden. Je krijgt ook een bevestiging per mail.</span></p>`}
      <div class="wleskop"><div><p class="wsoort"><span>${typeNaam(p)}</span>${label(item, toegang)}</p><h1 lang="en">${item.titel}</h1><p class="wintro">${p.samenvatting}</p></div>${bewaarknop(item)}</div>
      <dl class="wkern">
        <div><dt>Vaardigheid</dt><dd lang="en">${C.lijstje(p.vaardigheden)}</dd></div><div><dt>Voor</dt><dd>${C.voorWie(p)}</dd></div><div><dt>Niveau</dt><dd>${C.niveauVan(p)}</dd></div>${p.duur && h`<div><dt>Tijd</dt><dd>${C.hoeLang(p)}</dd></div>`}${p.taalonderdeel && h`<div><dt>Taalonderdeel</dt><dd lang="en">${p.taalonderdeel}</dd></div>`}
      </dl>
      <p class="wsnel"${proefdruk && h` inert`}>${toegang.mag ? h`<a class="knop" href="/download/${item.versie}/pakket.zip" download>${i('download')}Download lespakket</a>` : h`<a class="knop" href="#dl-kop">Naar het downloaden</a>`}</p>
      <div class="wtwee">
        <div class="winhoud">
          ${item.voorbeelden.length > 0 && h`<section aria-labelledby="k-voorbeeld"><h2 id="k-voorbeeld">Bekijk het materiaal</h2><p class="zacht">Dit zijn echte bladzijden en dia’s uit het pakket.</p><ul class="wvoorbeelden">${item.voorbeelden.map((v, n) => h`<li class="${v.breed > v.hoog ? 'liggend' : 'staand'}"><a href="/voorbeeld/${v.id}" data-groot="${v.tekst}">${plaatje(v, n ? 'loading="lazy"' : '')}<span>${v.tekst}</span></a></li>`)}</ul></section>`}
          <section aria-labelledby="k-doel"><h2 id="k-doel">Wat kan de leerling na deze les?</h2><ul class="wdoelen">${p.doelen.map((d) => h`<li>${i('vink')}<span>${d}</span></li>`)}</ul></section>
          ${p.fasen.length > 0 && h`<section aria-labelledby="k-les"><h2 id="k-les">Wat gebeurt er in de les?</h2>${lessen.map((l) => h`${lessen.length > 1 && h`<h3>Les ${l}</h3>`}<ol class="wfasen">${p.fasen.filter((f) => f.les === l).map((f) => h`<li><span class="wmin"><strong>${f.min}</strong> min</span><div><h4>${f.naam}</h4><p>${f.wat}</p></div></li>`)}</ol>`)}</section>`}
          <section aria-labelledby="k-voor"><h2 id="k-voor">Voorbereiding</h2>${p.voorbereiding && h`<p>${p.voorbereiding}</p>`}${p.nodig && h`<p><strong>Dit heb je nodig:</strong> ${p.nodig}</p>`}</section>
          ${(p.steun || p.uitdaging) && h`<section aria-labelledby="k-steun"><h2 id="k-steun">Steun en uitdaging</h2><div class="wsteun">${p.steun && h`<div class="kaart"><h3>Extra steun</h3><p>${p.steun}</p></div>`}${p.uitdaging && h`<div class="kaart"><h3>Extra uitdaging</h3><p>${p.uitdaging}</p></div>`}</div></section>`}
          <section aria-labelledby="k-bestand"><h2 id="k-bestand">Dit zit in het pakket</h2>
            ${leerling.length > 0 && h`<h3>Voor leerlingen</h3><ul class="wbestanden">${leerling.map((b) => bestandsregel(b, item, toegang.mag))}</ul>`}
            ${docent.length > 0 && h`<h3>Voor de docent</h3><ul class="wbestanden">${docent.map((b) => bestandsregel(b, item, toegang.mag))}</ul>`}
            ${item.gratis && docent.length > 0 && h`<p class="melding">Dit pakket is voor iedereen open. Leerlingen kunnen de antwoorden dus ook vinden. Gebruik het om te oefenen, niet als toets.</p>`}
          </section>
          <p class="wdatum">Versie ${item.nummer}. Toegevoegd op ${dag(item.sinds)}${dag(item.gewijzigd) !== dag(item.sinds) && `, bijgewerkt op ${dag(item.gewijzigd)}`}. Gemaakt door ${p.rechten.maker}.${p.rechten.bron && ` Bron: ${p.rechten.bron}`}</p>
        </div>
        <aside class="wzij" aria-label="Downloaden"${proefdruk && h` inert`}>${blok}</aside>
      </div>
      ${ander.length > 0 && h`<section class="wsectie"><h2>${zelfdeKlas.length ? 'Past ook bij deze klas' : 'Meer lesmateriaal'}</h2>${rooster(ander.map((r) => kaart(r.x, rechten)))}</section>`}
    </div>` });
}


// ==================== PRIJZEN EN AFREKENEN ====================

function prijzen(rechten) {
  const gratisEen = C.gratisLessen()[0], betaald = C.online().find((x) => !x.gratis), { btw } = Instel.winkel(), maand = Instel.prijs('maand'), los = Instel.prijs('los'), { open } = Betalen.verkoop(), alle = C.online().length;
  return pagina({ titel: 'Prijzen | English Hub', beschrijving: `Gratis lessen, een los lespakket voor ${euro(los)} of alle lessen voor ${euro(maand)} per maand.`, pad: '/prijzen', rechten, inhoud: h`<div class="breed"><h1>Prijzen</h1><p class="wintro">Rondkijken en voorbeelden bekijken kost niets. Je betaalt alleen als je een betaald lespakket wilt downloaden.</p>
    <div class="wopties drie">
      <section class="wprijs"><h2>Gratis</h2><p class="wbedrag">€ 0</p><ul class="punten"><li>${tel(C.gratisLessen().length, 'volledig lespakket', 'volledige lespakketten')}</li><li>Zonder account en zonder e-mailadres</li><li>Voor iedereen dezelfde lessen</li></ul>${gratisEen && h`<p class="wvb"><span>Voorbeeld:</span> <a href="/lesmateriaal/${gratisEen.slug}" lang="en">${gratisEen.titel}</a></p>`}<a class="knop" href="/gratis">Bekijk gratis lessen</a></section>
      <section class="wprijs"><h2>Los lespakket</h2><p class="wbedrag">${euro(los)} <span>eenmalig</span></p><ul class="punten"><li>Alle bestanden van één les</li><li>Opnieuw downloaden wanneer je wilt</li><li>Er volgt nooit vanzelf een nieuwe betaling</li></ul>${betaald && h`<p class="wvb"><span>Voorbeeld:</span> <a href="/lesmateriaal/${betaald.slug}" lang="en">${betaald.titel}</a>${betaald.prijs !== los && ` (${euro(betaald.prijs)})`}</p>`}<a class="knop" href="/lesmateriaal?toegang=los">Kies een les</a></section>
      <section class="wprijs"><h2>Maandabonnement</h2><p class="wbedrag">${euro(maand)} <span>per maand</span></p><ul class="punten"><li>Alle lespakketten, ook nieuwe</li><li>Wordt elke maand vanzelf verlengd</li><li>Elke dag online op te zeggen</li></ul><p class="wvb"><span>Voorbeeld:</span> <a href="/lesmateriaal">nu ${tel(alle, 'lespakket', 'lespakketten')}</a></p>${rechten.abonnement ? h`<p class="wlabel toegang">${i('vink')}Je hebt dit abonnement</p>` : open ? h`<a class="knop" href="/afrekenen?soort=maand">Alle lessen voor ${euro(maand)} per maand</a>` : h`<p class="zacht">Online kopen kan op dit moment niet.</p>`}</section>
    </div>
    ${btw.bevestigd && h`<p class="zacht">Prijzen: ${btw.tekst}.</p>`}
    <section class="wsectie wweten"><h2>Goed om te weten</h2><ul class="punten"><li>Stop je met het abonnement? Dan houd je toegang tot het einde van de maand die je hebt betaald.</li><li>Bestanden die je hebt gedownload, blijven van jou. Lessen die je los hebt gekocht ook.</li><li>Sommige lespakketten hebben een eigen prijs. Die staat altijd bij de les.</li></ul><p>Al betaald? <a href="/al-betaald">Ontvang een toegangslink</a></p></section></div>` });
}
function afrekenen(zoek, rechten) {
  const soort = zoek.get('soort') === 'maand' ? 'maand' : zoek.get('soort') === 'los' ? 'los' : null, item = zoek.get('les') ? C.opSlug(zoek.get('les')) : null;
  if (!soort || (soort === 'los' && !item)) return null;
  const terug = item ? `/lesmateriaal/${item.slug}` : '/prijzen', v = Betalen.verkoop(), al = soort === 'los' ? T.beoordeel(rechten, item).mag : Boolean(rechten.abonnement);
  const uit = (titel, inhoud) => pagina({ titel: `${titel} | English Hub`, pad: '/afrekenen', noindex: true, rechten, inhoud: h`<div class="breed smal"><p class="wterug"><a href="${terug}">${i('terug')}<span>Terug naar ${item ? h`<span lang="en">${item.titel}</span>` : 'de prijzen'}</span></a></p>${inhoud}</div>` });
  if (al) return uit('Je hebt al toegang', h`<h1>Je hebt hier al toegang toe</h1><p>Je hoeft niet nog een keer te betalen.</p><p><a class="knop" href="${item ? terug : '/lesmateriaal'}">Ga verder</a></p>`);
  if (!v.open) return uit('Kopen kan nu niet', h`<h1>Online kopen kan nu niet</h1><p>${instellingen.proef ? v.waarom : 'De verkoop is op dit moment dicht.'} De gratis lessen kun je gewoon downloaden.</p><p><a class="knop" href="/gratis">Bekijk gratis lessen</a></p>`);
  const a = Betalen.aanbod(soort, item), w = Instel.winkel(), vinkjes = Betalen.VINKJES[soort], b = w.bedrijf;
  return uit('Controleer je bestelling', h`<h1>Controleer je bestelling</h1>
    <section class="kaart wbon" aria-label="Je bestelling"><div><p class="wsoort"><span>${soort === 'los' ? 'Los lespakket' : 'Maandabonnement'}</span></p><h2${soort === 'los' && h` lang="en"`}>${soort === 'los' ? a.titel : 'Alle lespakketten'}</h2>${soort === 'los' && h`<p class="zacht">${C.voorWie(item.p)}, ${C.niveauVan(item.p)}, ${tel(item.bestanden.length, 'bestand', 'bestanden')}</p>`}</div><p class="wbedrag">${euro(a.bedrag)} <span>${soort === 'los' ? 'eenmalig' : 'per maand'}</span></p><ul class="punten">${a.regels.map((r) => h`<li>${r}</li>`)}</ul>${a.btw ? h`<p class="zacht">${a.btw}</p>` : h`<p class="zacht">Dit is het hele bedrag. Er komen geen kosten bij.</p>`}</section>
    <form id="bestelform" data-soort="${soort}" data-les="${item?.slug ?? ''}" data-bedrag="${a.bedrag}" novalidate>
      <label class="wveld" for="email"><span>Je e-mailadres</span><input id="email" name="email" type="email" autocomplete="email" inputmode="email" required aria-describedby="email-uitleg"></label><p class="zacht" id="email-uitleg">Hier sturen we de bevestiging heen. Met dit adres kun je later je materiaal weer openen. Je krijgt geen reclame.</p>
      <label class="wvink"><input type="checkbox" name="voorwaarden" required><span>${vinkjes.voorwaarden}</span></label>
      <details class="wvoorwaarden"><summary>Lees de verkoopvoorwaarden</summary><div>${alsTekst(w.voorwaarden)}</div></details>
      <label class="wvink"><input type="checkbox" name="direct" required><span>${vinkjes.direct}</span></label>
      <p class="melding fout" id="bestelfout" role="alert" hidden></p>
      <button class="knop wgroot" type="submit">Bestel en betaal ${euro(a.bedrag)}${soort === 'maand' && ' per maand'}</button>
      <p class="zacht">${Betalen.dienst().naam === 'proefbank' ? 'Je gaat nu naar de testbank. Er gaat geen echt geld om.' : 'Je betaalt op de beveiligde pagina van Mollie. Wij zien je bankgegevens niet.'}${b.naam && ` De verkoper is ${b.naam}.`}</p>
      <noscript><p class="melding fout">Voor het afrekenen heb je JavaScript nodig. Zet het aan in je browser en laad de pagina opnieuw.</p></noscript>
    </form>
    <p>Al betaald? <a href="/al-betaald${item ? `?les=${item.slug}` : ''}">Ontvang een toegangslink</a></p>`);
}
function bestelling(id, b, rechten) {
  if (!b) return pagina({ titel: 'Bestelling | English Hub', noindex: true, rechten, inhoud: smal('Deze bestelling kunnen we hier niet laten zien', h`<p>Je ziet een bestelling alleen in de browser waarin je hebt betaald. Je hoeft niet opnieuw te betalen.</p><p>Zit je nu in een andere browser of op een ander apparaat? Vraag dan een toegangslink aan.</p><p><a class="knop" href="/al-betaald">Ontvang een toegangslink</a></p>`) });
  return pagina({ titel: 'Je betaling | English Hub', noindex: true, rechten, inhoud: h`<div class="breed smal"><div id="bestelling" data-id="${id}" class="kaart wwacht" aria-live="polite"><h1>We controleren je betaling</h1><p>We controleren je betaling. Je hoeft niet opnieuw te betalen.</p><p class="zacht">Deze pagina werkt zichzelf bij. Bestelnummer: ${b.nummer}.</p></div><noscript><p><a class="knop" href="/bestelling/${id}">Kijk opnieuw</a></p></noscript></div>` });
}


// ==================== TERUGKOMEN ====================

const alBetaald = (zoek, rechten) => { const slug = C.opSlug(zoek.get('les') ?? '')?.slug; return pagina({ titel: 'Al betaald? | English Hub', beschrijving: 'Open je gekochte lesmateriaal opnieuw, zonder wachtwoord.', pad: '/al-betaald', noindex: Boolean(slug), rechten, inhoud: smal('Al betaald?', h`<p class="wintro">Vul het e-mailadres in dat je bij het betalen gebruikte. Je krijgt dan een link waarmee je materiaal weer opengaat. Je hebt geen wachtwoord nodig.</p>
    ${rechten.apparaat && (rechten.los.size > 0 || rechten.abonnement || rechten.koper) && h`<p class="melding">Op dit apparaat heb je al toegang. <a href="/mijn-aankopen">Ga naar Mijn aankopen</a></p>`}
    <form id="linkform" class="kaart" data-terug="${slug ? `/lesmateriaal/${slug}` : ''}" novalidate><label class="wveld" for="email"><span>Je e-mailadres</span><input id="email" name="email" type="email" autocomplete="email" inputmode="email" required></label><p class="melding fout" role="alert" hidden></p><button class="knop" type="submit">Stuur mij een link</button><noscript><p class="melding fout">Hiervoor heb je JavaScript nodig. Zet het aan in je browser.</p></noscript></form>
    <div id="linkklaar" class="melding goed" role="status" tabindex="-1" hidden></div><p class="zacht">Weet je niet meer welk adres je gebruikte? <a href="/contact">Neem contact op</a>.</p>`) }); };
const open = (rechten) => pagina({ titel: 'Open je materiaal | English Hub', noindex: true, rechten, inhoud: h`<div class="breed smal"><div id="openvak" class="kaart"><h1>Open je materiaal</h1><p>Klik op de knop. Daarna kun je alles downloaden wat je hebt gekocht.</p><label class="wvink"><input type="checkbox" id="onthoud"><span>Onthoud mij op dit apparaat. Doe dit niet op een computer die je deelt met anderen.</span></label><p class="melding fout" role="alert" hidden></p><button type="button" class="knop" id="openknop">Open mijn materiaal</button><noscript><p class="melding fout">Hiervoor heb je JavaScript nodig. Zet het aan in je browser.</p></noscript></div></div>` });

const STAND = { betaald: 'Betaald', open: 'Nog niet betaald', geannuleerd: 'Geannuleerd', mislukt: 'Niet gelukt', verlopen: 'Verlopen' };
function mijn(rechten) {
  const heeft = rechten.los.size || rechten.abonnement || rechten.koper, lossen = rechten.bestellingen.filter((b) => b.soort === 'los' && b.status === 'betaald');
  if (!heeft && !lossen.length) return pagina({ titel: 'Mijn aankopen | English Hub', noindex: true, rechten, inhoud: smal('Mijn aankopen', h`<p>Op dit apparaat zijn nog geen aankopen geopend.</p><p><a class="knop" href="/al-betaald">Ontvang een toegangslink</a></p>`) });
  return pagina({ titel: 'Mijn aankopen | English Hub', noindex: true, rechten, inhoud: h`<div class="breed smal"><h1>Mijn aankopen</h1>
    ${rechten.abonnementen.map((a) => h`<section class="kaart wbestelling"><div><h2>Maandabonnement</h2><p>${standTekst(a)}</p></div><a class="knop lijn" href="/abonnement">Abonnement beheren</a></section>`)}
    ${rechten.abonnement && h`<p><a class="link" href="/lesmateriaal">Naar al het lesmateriaal ${i('pijl')}</a></p>`}
    ${lossen.length > 0 && h`<h2>Losse lespakketten</h2><ul class="waankopen">${lossen.map((b) => { const item = C.versie(b.versie_id), t = T.beoordeel(rechten, item); return h`<li class="kaart wbestelling"><div><h3 lang="en">${b.titel}</h3><p class="zacht">Versie ${item?.nummer}. Gekocht op ${dag(b.gemaakt)} voor ${euro(b.bedrag)}. Bestelnummer ${b.nummer}.</p>${item?.ingetrokken ? h`<p class="melding">Deze les is teruggehaald. ${item.intrekreden} <a href="/contact">Neem contact met ons op</a>.</p>` : !t.mag && h`<p class="melding">Deze betaling is teruggedraaid. Je hebt daarom geen toegang meer. Klopt dat niet? <a href="/contact">Neem contact op</a>.</p>`}</div>${t.mag && h`<div class="wknoppen"><a class="knop" href="/download/${b.versie_id}/pakket.zip" download aria-label="Download lespakket ${b.titel}">${i('download')}Download lespakket</a><a class="knop lijn" href="/download/${b.versie_id}/leerling.zip" download aria-label="Alleen leerlingmateriaal van ${b.titel}">Alleen leerlingmateriaal</a></div>`}</li>`; })}</ul>`}
    ${!rechten.koper && h`<p class="melding">Je ziet hier alleen wat je op dit apparaat hebt gekocht. Alles zien? <a href="/al-betaald">Vraag een toegangslink aan</a></p>`}
    <section class="kaart"><h2>Gedeelde computer?</h2><p>Hiermee haal je de toegang weg op dit apparaat. Je aankopen en je abonnement blijven bestaan.</p><button type="button" class="knop lijn" data-vergeet>Toegang op dit apparaat beëindigen</button></section></div>` });
}
function standTekst(a) {
  const s = a.stand;
  if (a.status === 'opgezegd') return s.actief ? `Opgezegd. Je hebt toegang tot ${dag(s.tot)}.` : `Gestopt op ${dag(s.tot ?? a.opgezegd_op)}.`;
  if (a.status === 'gestopt') return 'Dit abonnement is gestopt.';
  if (s.mislukt) return 'De laatste betaling is niet gelukt. Je hebt nu geen toegang tot de betaalde lespakketten.';
  if (s.uitstel) return 'We wachten op de bevestiging van je bank voor de nieuwe maand. Je kunt gewoon verder.';
  return s.actief ? `Loopt. De volgende betaling is op ${dag(s.tot)}.` : 'Dit abonnement is nu niet actief.';
}
function abonnement(rechten) {
  const alle = rechten.abonnementen ?? [];
  if (!rechten.koper) return pagina({ titel: 'Abonnement beheren | English Hub', noindex: true, rechten, inhoud: smal('Abonnement beheren', h`<p class="wintro">We willen zeker weten dat het abonnement van jou is. Daarom sturen we eerst een link naar het e-mailadres van je bestelling.</p>${alle.map((a) => h`<p class="melding">${standTekst(a)}</p>`)}<p><a class="knop" href="/al-betaald">Ontvang een toegangslink</a></p><p class="zacht">Lukt dat niet? <a href="/contact">Neem contact op</a>. Ook dan kun je opzeggen.</p>`) });
  return pagina({ titel: 'Abonnement beheren | English Hub', noindex: true, rechten, inhoud: h`<div class="breed smal"><h1>Abonnement beheren</h1>${alle.length ? alle.map((a) => { const b = rechten.bestellingen.find((x) => x.id === a.bestelling_id); return h`<section class="kaart wabo"><h2>Maandabonnement</h2><p>${standTekst(a)}</p><dl class="wkern"><div><dt>Prijs</dt><dd>${euro(a.bedrag)} per maand</dd></div><div><dt>Begonnen op</dt><dd>${dag(a.begin)}</dd></div>${a.stand.tot && h`<div><dt>${a.status === 'loopt' ? 'Volgende betaling' : 'Toegang tot'}</dt><dd>${dag(a.stand.tot)}</dd></div>`}<div><dt>Bestelnummer</dt><dd>${b?.nummer}</dd></div></dl>
      ${a.status === 'loopt' && h`<details class="wopzeg"><summary class="knop lijn">Abonnement opzeggen</summary><div><p><strong>Weet je het zeker?</strong></p><ul class="punten"><li>Er wordt niets meer afgeschreven.</li><li>Je houdt toegang tot ${a.stand.tot ? dag(a.stand.tot) : 'het einde van de betaalde maand'}.</li><li>Lessen die je los hebt gekocht, blijven gewoon werken.</li><li>Je krijgt een bevestiging per mail.</li></ul><p class="melding fout" role="alert" hidden></p><button type="button" class="knop" data-opzeggen="${a.id}">Ja, zeg mijn abonnement op</button></div></details>`}</section>`; }) : h`<p>Bij dit e-mailadres hoort geen abonnement.</p><p><a class="link" href="/prijzen">Bekijk de prijzen ${i('pijl')}</a></p>`}
    <p class="zacht">Binnen 14 dagen na je bestelling kun je de koop ook helemaal <a href="/herroepen">ongedaan maken</a>. Dat is iets anders dan opzeggen.</p></div>` });
}
const herroepen = (rechten) => pagina({ titel: 'Koop ongedaan maken | English Hub', beschrijving: 'Maak een aankoop online ongedaan binnen de bedenktijd.', pad: '/herroepen', noindex: true, rechten, inhoud: smal('Koop ongedaan maken', h`<p class="wintro">Heb je bedenktijd en wil je van de koop af? Vul dan dit formulier in. Je hoeft geen reden te geven.</p><ul class="punten"><li>Bij een maandabonnement heb je 14 dagen bedenktijd vanaf je bestelling.</li><li>Bij een los lespakket vervalt de bedenktijd als je de download hebt gekregen en daar bij het bestellen mee akkoord ging.</li><li>Wil je alleen stoppen met je abonnement? Dan kun je het <a href="/abonnement">gewoon opzeggen</a>.</li></ul>
    <form id="herroepform" class="kaart" novalidate><label class="wveld" for="naam"><span>Je naam</span><input id="naam" name="naam" autocomplete="name" maxlength="100" required></label><label class="wveld" for="nummer"><span>Je bestelnummer</span><input id="nummer" name="nummer" maxlength="30" placeholder="EH-2026-0001" required></label><label class="wveld" for="email"><span>Het e-mailadres van je bestelling</span><input id="email" name="email" type="email" autocomplete="email" required></label><p class="melding fout" role="alert" hidden></p><button class="knop" type="submit">Bevestig: maak de koop ongedaan</button></form><div id="herroepklaar" class="melding goed" role="status" tabindex="-1" hidden></div>`) });
const bewaard = (zoek, rechten) => { const lessen = zoek.getAll('les').slice(0, 60).map((s) => C.opSlug(s)).filter(Boolean); return pagina({ titel: 'Bewaard op dit apparaat | English Hub', noindex: true, rechten, inhoud: h`<div class="breed"><h1>Bewaard op dit apparaat</h1><p class="wintro">Deze lijst staat alleen in deze browser. We maken geen profiel van je.</p><div id="bewaard">${lessen.length ? rooster(lessen.map((x) => kaart(x, rechten, { kop: 'h2' }))) : h`<p>Je hebt nog niets bewaard. Klik bij een les op het lintje om hem hier terug te vinden.</p><p><a class="knop" href="/lesmateriaal">Vind lesmateriaal</a></p>`}</div></div>` }); };


// ==================== INFORMATIE ====================

const over = (r) => pagina({ titel: 'Over English Hub', beschrijving: 'English Hub is een bibliotheek met lesmateriaal voor docenten Engels.', pad: '/over', rechten: r, inhoud: smal('Over English Hub', h`<p class="wslogan" lang="en">${SLOGAN}</p>${alsTekst(Instel.winkel().over)}`) });
const vragen = (r) => pagina({ titel: 'Veelgestelde vragen | English Hub', beschrijving: 'Antwoorden over downloaden, betalen, je toegang en opzeggen.', pad: '/vragen', rechten: r, inhoud: smal('Veelgestelde vragen', h`<div class="wvragen">${Instel.winkel().vragen.map((v) => h`<details><summary>${v.vraag}</summary><div>${alsTekst(v.antwoord)}</div></details>`)}</div><p>Staat je vraag er niet bij? <a href="/contact">Neem contact op</a>.</p>`) });
const contact = (r) => { const c = Instel.contact(), b = Instel.winkel().bedrijf; return pagina({ titel: 'Contact | English Hub', beschrijving: 'Neem contact op met English Hub.', pad: '/contact', rechten: r, inhoud: smal('Contact', h`${c.mail || c.telefoon ? h`<p class="wintro">Heb je een vraag over een les, een betaling of je toegang? We helpen je graag.</p><dl class="wkern los">${c.mail && h`<div><dt>E-mail</dt><dd><a href="mailto:${c.mail}">${c.mail}</a></dd></div>`}${c.telefoon && h`<div><dt>Telefoon</dt><dd>${c.telefoon}</dd></div>`}${c.adres && h`<div><dt>Postadres</dt><dd>${c.adres}</dd></div>`}</dl><p>Gaat het over een bestelling? Zet dan je bestelnummer erbij. Stuur nooit je wachtwoord of je bankgegevens.</p>` : h`<p class="melding">De contactgegevens zijn nog niet ingevuld.</p>`}${b.naam && h`<h2>Bedrijfsgegevens</h2><p>${b.naam}${b.adres && h`<br>${b.adres}`}${b.kvk && h`<br>KvK ${b.kvk}`}${b.btwnummer && h`<br>Btw ${b.btwnummer}`}</p>`}<p><a class="link" href="/vragen">Veelgestelde vragen ${i('pijl')}</a></p>`) }); };
const document = (titel, pad, sleutel) => (r) => { const tekst = Instel.winkel()[sleutel]; return pagina({ titel: `${titel} | English Hub`, beschrijving: `${titel} van English Hub.`, pad, noindex: !Instel.winkel().goedgekeurd[sleutel], rechten: r, inhoud: smal(titel, h`<div class="wdocument">${alsTekst(tekst)}</div>`) }); };
const nietGevonden = (r, ingetrokken = null) => pagina({ titel: 'Niet gevonden | English Hub', noindex: true, rechten: r, inhoud: smal(ingetrokken ? 'Deze les is teruggehaald' : 'Deze pagina bestaat niet', ingetrokken ? h`<p>${ingetrokken}</p><p>Heb je deze les gekocht? <a href="/contact">Neem dan contact met ons op</a>.</p><p><a class="knop" href="/lesmateriaal">Vind lesmateriaal</a></p>` : h`<p>Misschien is de link niet compleet, of is de les niet meer beschikbaar.</p>${zoekveld()}<p><a class="link" href="/lesmateriaal">Bekijk al het lesmateriaal ${i('pijl')}</a></p>`) });
const oudeLink = (r) => pagina({ titel: 'Deze pagina hoort bij de vorige website | English Hub', noindex: true, rechten: r, inhoud: smal('Deze pagina is niet meer openbaar', h`<p>English Hub is nu een bibliotheek met lesmateriaal voor docenten Engels.</p><p><a class="knop" href="/lesmateriaal">Vind lesmateriaal</a></p><p class="zacht">Heeft je school al een account? Dan werkt alles nog. <a href="/inloggen.html">Ga naar de beveiligde schoolomgeving</a>.</p>`) });
const melding = (r, { titel, tekst, knop, naar }) => pagina({ titel: `${titel} | English Hub`, noindex: true, rechten: r, inhoud: smal(titel, h`<p>${tekst}</p><p><a class="knop" href="${naar}">${knop}</a></p>`) });

// ---------- De testomgeving ----------

const proefbank = (b, keuzes) => pagina({ titel: 'Testbank | English Hub', noindex: true, inhoud: h`<div class="breed smal"><div class="kaart wtestbank"><p class="wlabel">Testbank</p><h1>Wat doet de docent bij de bank?</h1><p>Dit is geen echte bank. Er gaat geen geld om. In het echt zie je hier de betaalpagina van Mollie, met iDEAL en andere manieren om te betalen.</p><dl class="wkern"><div><dt>Omschrijving</dt><dd>${b.omschrijving}</dd></div><div><dt>Bedrag</dt><dd>${euro(b.bedrag)}</dd></div><div><dt>Stand</dt><dd>${keuzes[b.status] ?? 'Open'}</dd></div></dl>${b.keuzes.length ? h`<div class="wbankknoppen" data-ref="${b.ref}" data-terug="/bestelling/${b.bestelling ?? ''}">${b.keuzes.map((k) => h`<button type="button" class="knop${k !== 'betaald' ? ' lijn' : ''}" data-keuze="${k}">${k === 'terugboeking' ? 'De klant boekt het geld terug' : keuzes[k]}</button>`)}</div><label class="wvink"><input type="checkbox" id="blijf"><span>Blijf hier, alsof de docent de browser heeft gesloten</span></label><p class="melding" role="status" hidden></p>` : h`<p>Deze betaling is klaar.</p>`}<p><a href="/bestelling/${b.bestelling ?? ''}">Terug naar English Hub</a></p></div></div>` });
const proefpost = (mails) => pagina({ titel: 'Testpostbus | English Hub', noindex: true, inhoud: h`<div class="breed smal"><h1>Testpostbus</h1><p class="wintro">Hier komen alle mails binnen die English Hub in het echt zou versturen. Er gaat niets naar buiten. Alleen deze computer kan dit zien.</p>${mails.length ? mails.map((m) => h`<article class="kaart wmail"><header><h2>${m.titel}</h2><p class="zacht">Aan ${m.email}, ${new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Amsterdam' }).format(m.verstuurd_op)}</p></header><div class="wmailtekst">${m.tekst.split('\n').map((r) => (/^https?:\/\/\S+$/.test(r) ? h`<a href="${r}">${r.replace(/#.{12}.*$/, '#…')}</a>\n` : `${r}\n`))}</div></article>`) : h`<p>Er zijn nog geen mails.</p>`}</div>` });

module.exports = { home, lijst, gratis, les, prijzen, afrekenen, bestelling, alBetaald, open, mijn, abonnement, herroepen, bewaard, over, vragen, contact, gebruiksvoorwaarden: document('Gebruiksvoorwaarden', '/gebruiksvoorwaarden', 'gebruik'), verkoopvoorwaarden: document('Verkoopvoorwaarden', '/verkoopvoorwaarden', 'voorwaarden'), privacy: document('Privacy', '/privacy', 'privacy'), nietGevonden, oudeLink, melding, proefbank, proefpost, STAND };
