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

// Een ingang staat alleen in het menu als er ook iets te vinden is. Zo komt een bezoeker nooit op een lege pagina.
const isHoog = () => Zoeken.opPlek('/c1-c2').length > 0;
const menu = () => [['/losse-lessen', 'Losse lessen', C.lessen().length], ['/lespakketten', 'Lespakketten', C.pakketten().length], ['/c1-c2', 'C1 & C2', isHoog()], ['/grade-studio', h`Grade Studio <span class="wgratis">gratis</span>`, true], ['/gratis', 'Gratis', true], ['/prijzen', 'Prijzen', true]].filter(([, , er]) => er);
function pagina({ titel, beschrijving = INTRO, pad = '/', inhoud, rechten = null, noindex = false, plaat = null, klas = '', scripts = [], stijl = null }) {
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
${stijl && h`  <link rel="stylesheet" href="${stijl}">
`}  <script src="/js/winkel.js" defer></script>${scripts.map((s) => h`
  <script src="${s}" defer></script>`)}
</head>
<body class="${klas}">
  <a class="sla-over" href="#inhoud">Ga naar de inhoud</a>
  ${instellingen.proef && h`<p class="proefstrook"><span><strong>Testomgeving.</strong> Betalen en mailen is hier nagemaakt.</span> <a href="/proefpost">Open de testpostbus</a></p>`}
  <header class="wtop">
    <div class="breed">
      <a class="merk" href="/" aria-label="English Hub, naar de homepage"><img src="/icoon.svg" alt="" width="36" height="36"><span lang="en">English Hub</span></a>
      <nav aria-label="Hoofdmenu"><ul>${menu().map(([naar, naam]) => h`<li><a href="${naar}"${(pad === naar || pad.startsWith(`${naar}/`) || pad.startsWith(`${naar}?`)) && h` aria-current="page"`}>${naam}</a></li>`)}</ul></nav>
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
const bewaarknop = (item) => h`<button type="button" class="bewaar" data-bewaar="${item.slug}" data-titel="${item.naam}" aria-pressed="false" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4h11v16.5L12 16.2l-5.500 4.300z"/></svg><span class="verborgen">Bewaar ${item.naam} op dit apparaat</span></button>`;

// De naam van de knop past bij wat je krijgt: "Download les" of "Download lespakket"
const downloadnaam = (item) => `Download ${Pakket.woorden(item.p).naam}`;
// Een streepje aan het begin van een woorddeel (-ful, -ing) mag niet los aan het eind van een regel staan
const heelWoord = (titel) => titel.replace(/(^|[\s(/])-(?=\p{L})/gu, '$1-\u2060');

function kaart(item, rechten, { anders = [], leeg: onbekend = [], datum = false, kop = 'h3' } = {}) {
  const { p } = item, toegang = T.beoordeel(rechten, item), adres = `/lesmateriaal/${item.slug}`, eerste = item.voorbeelden[0], getallen = [C.niveauVan(p), C.hoeLang(p)].filter(Boolean).join(', ');
  return h`<article class="wkaart">
  <a class="wbeeld${eerste && eerste.breed > eerste.hoog ? ' liggend' : ''}" href="${adres}" tabindex="-1" aria-hidden="true">${eerste && plaatje({ ...eerste, tekst: '' }, 'loading="lazy" decoding="async"')}</a>
  <div class="wtekst">
    <p class="wsoort"><span>${typeNaam(p)}</span>${label(item, toegang)}</p>
    ${new Stuk(`<${kop}>`)}<a href="${adres}" lang="en">${heelWoord(item.titel)}</a>${new Stuk(`</${kop}>`)}
    <p class="wkort">${p.samenvatting}</p>
    <ul class="wfeiten">
      ${feit('vaardigheden', 'Vaardigheid', h`<span lang="en">${C.lijstje(p.vaardigheden)}</span>`)}
      ${feit('groep', 'Voor', C.voorWie(p))}
      ${feit('niveau', C.hoeLang(p) ? 'Niveau en tijd' : 'Niveau', C.hoeLang(p) ? getallen : `Niveau ${getallen}`)}
      ${feit('werkblad', 'Bestanden', C.lijstje([...C.types(item.bestanden), ...(p.oefening ? ['oefening op het scherm'] : [])]))}
    </ul>
    ${anders.length > 0 && h`<p class="wanders">Let op: ${C.lijstje(anders)}.</p>`}
    ${onbekend.length > 0 && h`<p class="wanders zacht">Niet bekend bij deze les: ${C.lijstje(onbekend)}.</p>`}
    ${datum && h`<p class="wdatum">Toegevoegd op ${dag(item.sinds)}</p>`}
    <div class="wknoppen">
      ${toegang.mag ? h`<a class="knop" href="/download/${item.versie}/pakket.zip" download aria-label="${downloadnaam(item)} ${item.naam}">${i('download')}${downloadnaam(item)}</a>` : h`<a class="knop lijn" href="${adres}" aria-label="Bekijk ${item.naam}">Bekijk ${item.pakket ? 'het pakket' : 'de les'}</a>`}
      ${bewaarknop(item)}
    </div>
  </div>
</article>`;
}
const rooster = (kaarten, klas = '') => h`<div class="wrooster ${klas}">${kaarten}</div>`;


// ==================== HOMEPAGE ====================

const PLAATS = 'Zoek op onderwerp, niveau of vaardigheid…';
const zoekveld = () => h`<form class="wzoek groot" action="/lesmateriaal" method="get" role="search">
    <label class="verborgen" for="zoek">Zoek in al het lesmateriaal</label>${i('zoek')}
    <input id="zoek" name="zoek" type="search" maxlength="120" placeholder="${PLAATS}" autocomplete="off" enterkeyhint="search">
    <button class="knop" type="submit">Vind lesmateriaal</button>
  </form>`;
// "Nieuw" is het laatst toegevoegde materiaal, met de echte datum. Van elke vaardigheid één, zodat je niet drie keer hetzelfde ziet.
function nieuwste(alle, zonder, n = 3) {
  const uit = [], gezien = new Set(), kan = alle.filter((x) => !zonder.includes(x));
  for (const x of kan) { const v = `${x.pakket}${x.p.vaardigheden[0]}`; if (!gezien.has(v)) { gezien.add(v); uit.push(x); } }
  return [...uit, ...kan.filter((x) => !uit.includes(x))].slice(0, n);
}
// Vaardigheden met het aantal lessen en pakketten dat er echt is
const vaardigheden = (items, volgorde = Instel.winkel().categorieen) => [...new Set([...volgorde, ...Pakket.VAARDIGHEDEN])].map((v) => [v, items.filter((x) => x.p.vaardigheden.includes(v)).length]).filter(([, n]) => n);
const filterAdres = (plek, filter, waarde) => `${plek}?${new URLSearchParams([[filter, waarde]])}`;
function home(rechten) {
  const alle = C.online(), w = Instel.winkel(), gratis = C.gratisLessen(), voorbeelden = Zoeken.voorbeelden(), los = C.lessen(), pakketten = C.pakketten();
  const gekozen = w.uitgelicht.map((id) => alle.find((x) => x.id === id)).filter(Boolean), etalage = (gekozen.length ? gekozen : gratis)[0] ?? alle[0];
  const recent = nieuwste(alle, gratis), staand = etalage?.voorbeelden.find((v) => v.hoog > v.breed), liggend = etalage?.voorbeelden.filter((v) => v.breed > v.hoog) ?? [];
  const vaardig = vaardigheden(alle), isk = alle.filter((x) => x.p.schoolsoorten.includes('isk')).length, thema = alle.filter((x) => x.p.themas.includes('burgerschap')).length;
  return pagina({ titel: `English Hub: ${SLOGAN}`, pad: '/', rechten, plaat: etalage && `/voorbeeld/${etalage.voorbeelden[0]?.id}`, klas: 'whome', inhoud: h`
    <section class="wheld donker"><div class="breed">
      <div class="wheldtekst">
        <h1 lang="en">${SLOGAN}</h1>
        <p class="wintro">${INTRO}</p>
        ${zoekveld()}
        ${voorbeelden.length > 0 && h`<p class="wprobeer"><span>Probeer:</span> ${voorbeelden.map((v) => h`<a href="/lesmateriaal?zoek=${encodeURIComponent(v)}">${v}</a> `)}</p>`}
        ${gratis.length > 0 && h`<p><a class="knop lijn" href="/gratis">Bekijk gratis lessen</a></p>`}
      </div>
      ${etalage && h`<a class="wetalage" href="/lesmateriaal/${etalage.slug}" aria-label="Bekijk ${etalage.naam}">
        ${liggend[0] && h`<span class="wblad dia">${plaatje(liggend[0])}</span>`}${staand && h`<span class="wblad vel">${plaatje(staand)}</span>`}
        <span class="wonder"><span lang="en">${etalage.titel}</span><span>${[typeNaam(etalage.p), C.voorWie(etalage.p) || C.niveauVan(etalage.p)].join(', ')}</span></span>
      </a>`}
    </div></section>
    <section class="breed wsectie wingangen" aria-label="Kies wat je zoekt">
      ${los.length > 0 && h`<div class="wingang"><h2><a href="/losse-lessen">${i('werkblad')}<span>Losse lessen</span></a></h2><p>${Zoeken.PLEKKEN['/losse-lessen'].uitleg}</p>
        <ul class="wkeuzes">${vaardigheden(los, ['Grammar', 'Reading', 'Writing']).slice(0, 4).map(([v, n]) => h`<li><a href="${filterAdres('/losse-lessen', 'vaardigheid', v)}"><span lang="en">${v}</span> <span class="waantal">${n}</span></a></li>`)}</ul></div>`}
      ${pakketten.length > 0 && h`<div class="wingang"><h2><a href="/lespakketten">${i('planner')}<span>Lespakketten</span></a></h2><p>${Zoeken.PLEKKEN['/lespakketten'].uitleg}</p>
        <ul class="wkeuzes"><li><a href="/lespakketten"><span>Alle lespakketten</span> <span class="waantal">${pakketten.length}</span></a></li></ul></div>`}
      ${isHoog() && h`<div class="wingang klein"><h2><a href="/c1-c2">${i('niveau')}<span>C1 &amp; C2</span></a></h2><p>${Zoeken.PLEKKEN['/c1-c2'].uitleg}</p><ul class="wkeuzes">${tabs('/c1-c2').slice(1).map((x) => h`<li><a href="${x.adres}"><span lang="en">${x.naam}</span> <span class="waantal">${x.aantal}</span></a></li>`)}</ul></div>`}
      <div class="wingang klein${isHoog() ? '' : ' heel'}"><h2><a href="/grade-studio">${i('toets')}<span>Grade Studio</span></a> <span class="wlabel gratis">Gratis</span></h2><p>Reken punten om naar een cijfer. Zonder account en zonder namen van leerlingen.</p><ul class="wkeuzes"><li><a href="/grade-studio"><span>Bereken een cijfer</span></a></li></ul></div>
    </section>
    ${gratis.length > 0 && h`<section class="breed wsectie"><div class="wkop"><h2>Gratis lessen</h2><p>Helemaal gratis. Je hoeft niets in te vullen.</p></div>${rooster(gratis.slice(0, 6).map((x) => kaart(x, rechten)))}</section>`}
    ${recent.length > 0 && h`<section class="breed wsectie"><div class="wkop"><h2>Nieuw in de bibliotheek</h2><a class="link" href="/lesmateriaal">Bekijk al het lesmateriaal (${alle.length}) ${i('pijl')}</a></div>${rooster(recent.map((x) => kaart(x, rechten, { datum: true })))}</section>`}
    ${vaardig.length > 0 && h`<section class="breed wsectie"><h2>Zoek op vaardigheid of doelgroep</h2><ul class="wvaardig">${vaardig.map(([v, n]) => h`<li><a href="${filterAdres('/lesmateriaal', 'vaardigheid', v)}"><span lang="en">${v}</span> <span class="waantal">${n}</span></a></li>`)}${thema > 0 && h`<li><a href="/lesmateriaal?thema=burgerschap"><span>Burgerschap</span> <span class="waantal">${thema}</span></a></li>`}${isk > 0 && h`<li><a href="/lesmateriaal?schoolsoort=isk"><span>ISK</span> <span class="waantal">${isk}</span></a></li>`}</ul></section>`}
    <section class="wband"><div class="breed wsectie"><h2>Zo werkt het</h2><ol class="wstappen">
      <li><h3>Zoek</h3><p>Typ wat je nodig hebt, bijvoorbeeld het onderwerp en het niveau.</p></li>
      <li><h3>Bekijk</h3><p>Je ziet het leerdoel en echte bladzijden uit het materiaal.</p></li>
      <li><h3>Download</h3><p>Je krijgt de bestanden meteen. Aanpassen voor je eigen klas mag.</p></li>
    </ol></div></section>
    <section class="breed wsectie"><div class="wkop"><h2>Meer dan de gratis lessen?</h2><p>Kies zelf: één keer betalen, of toegang tot alles.</p></div>${opties({ item: null, rechten })}</section>` });
}


// ==================== DE BIBLIOTHEEK ====================

const PER = 24, VEEL = 8, OPEN = ['vaardigheid', 'erk', 'schoolsoort', 'leerjaar'];
// De knoppen boven de lijst: Grammar, Reading en Writing bij de losse lessen, C1 en C2 bij de hoogste niveaus
function tabs(plek, vraag = null) {
  const hier = vraag?.filters.vaardigheid ?? [], met = (anders) => (vraag ? Zoeken.alsAdres({ ...vraag, filters: { ...vraag.filters, ...anders.filters } }, anders.plek ? { plek: anders.plek } : {}) : anders.plek);
  if (plek.startsWith('/c1-c2')) return ['/c1-c2', '/c1-c2/c1-advanced', '/c1-c2/c2-proficiency'].map((p) => ({ naam: p === '/c1-c2' ? 'Alles' : Zoeken.PLEKKEN[p].naam, aantal: Zoeken.opPlek(p).length, adres: met({ plek: p }), aan: p === plek })).filter((x) => x.aantal);
  if (plek !== '/losse-lessen') return [];
  const los = C.lessen();
  return [{ naam: 'Alles', aantal: los.length, adres: met({ filters: { vaardigheid: [] } }), aan: !hier.length }, ...vaardigheden(los, ['Grammar', 'Reading', 'Writing', 'Use of English']).map(([v, n]) => ({ naam: v, aantal: n, adres: met({ filters: { vaardigheid: [v] } }), aan: hier.length === 1 && hier[0] === v }))];
}
// Per examen: wat vraagt het, en welke lessen hebben we? Alles over de lessen komt uit de lessen zelf.
const EXAMEN = {
  '/c1-c2/c1-advanced': ['C1 Advanced', 'Voor leerlingen die op niveau C1 lezen en schrijven.', ['Use of English, deel 4: je herschrijft een zin met drie tot zes woorden. Het sleutelwoord blijft hetzelfde.', 'Writing, deel 1: een essay van 220 tot 260 woorden, waarin je een keuze maakt en die uitlegt.']],
  '/c1-c2/c2-proficiency': ['C2 Proficiency', 'Ook bekend als CPE. Voor leerlingen op het hoogste niveau.', ['Use of English, deel 4: je herschrijft een zin met drie tot acht woorden. Het sleutelwoord blijft hetzelfde.', 'Writing, deel 1: een essay van 240 tot 280 woorden over twee korte teksten. Je vat samen, je beoordeelt en je geeft je eigen mening.']],
};
function examenblok(plek) {
  const [naam, voor, eisen] = EXAMEN[plek] ?? [], lessen = naam ? Zoeken.opPlek(plek).filter((x) => x.p.examen === naam).sort((a, b) => a.p.vaardigheden[0].localeCompare(b.p.vaardigheden[0])) : [];
  if (!lessen.length) return null;
  return h`<section class="kaart wexamen" aria-labelledby="k-examen"><h2 id="k-examen">Dit oefen je voor <span lang="en">${naam}</span></h2><p>${voor}</p><ul class="punten">${eisen.map((e) => h`<li>${e}</li>`)}</ul>
    <div class="wtabelvak" tabindex="0" role="region" aria-label="Lessen voor ${naam}"><table class="wtabel"><thead><tr><th scope="col">Les</th><th scope="col">Vaardigheid</th><th scope="col">Soort vraag</th><th scope="col">Doel</th><th scope="col">Lestijd</th></tr></thead><tbody>${lessen.map((x) => h`<tr><th scope="row"><a href="/lesmateriaal/${x.slug}" lang="en">${x.titel}</a></th><td lang="en">${C.lijstje(x.p.vaardigheden)}</td><td>${x.p.onderdeel || 'Niet ingevuld'}</td><td>${x.p.doelen[0]}</td><td>${C.hoeLang(x.p) || 'Zelf te kiezen'}</td></tr>`)}</tbody></table></div>
    <p class="zacht">Dit is oefenmateriaal dat English Hub zelf heeft gemaakt, in Brits Engels. Het hoort niet bij Cambridge en is geen officieel examen.</p></section>`;
}
// Eén filter. Zijn er veel keuzes? Dan staan de meeste onder "Toon alle", en laten we weg wat nu niets oplevert.
function filter(f, vraag) {
  const gekozen = vraag.filters[f.sleutel], lang = f.keuzes.length > VEEL, keuzes = lang ? f.keuzes.filter((k) => k.aantal || k.aan) : f.keuzes, eerst = lang ? [...keuzes].sort((a, b) => Number(b.aan) - Number(a.aan) || b.aantal - a.aantal).slice(0, VEEL - 2) : keuzes, rest = lang ? keuzes.filter((k) => !eerst.includes(k)) : [];
  const regel = (k) => h`<label class="wkeuze${!k.aantal && !k.aan ? ' uit' : ''}"><input type="${f.een ? 'radio' : 'checkbox'}" form="zoekform" name="${f.sleutel}" value="${k.w}" id="f-${f.sleutel}-${C.alsSlug(k.w)}"${k.aan && h` checked`}${!k.aantal && !k.aan && h` disabled`}><span>${k.naam}</span><span class="waantal">${k.aantal}</span></label>`;
  return h`<details${(OPEN.includes(f.sleutel) || gekozen) && h` open`} data-facet="${f.sleutel}"><summary>${f.naam}${gekozen && h`<span class="waantal">${gekozen.length} gekozen</span>`}</summary><fieldset><legend class="verborgen">${f.naam}</legend>
            ${f.een && h`<label class="wkeuze"><input type="radio" form="zoekform" name="${f.sleutel}" value="" id="f-${f.sleutel}-alles"${!gekozen && h` checked`}><span>Maakt niet uit</span></label>`}
            ${eerst.map(regel)}${rest.length > 0 && h`<details class="wmeer" data-facet="${f.sleutel}-meer"><summary>Toon nog ${rest.length}</summary>${rest.map(regel)}</details>`}</fieldset></details>`;
}
function lijst(zoek, rechten, plek = '/lesmateriaal') {
  const vraag = Zoeken.leesVraag(zoek, plek), hier = Zoeken.PLEKKEN[plek], mag = (x) => T.beoordeel(rechten, x).mag, uit = Zoeken.zoek(vraag, mag), bladen = Math.max(1, Math.ceil(uit.totaal / PER)), blad = Math.min(Math.max(Number(zoek.get('blad')) || 1, 1), bladen);
  if (!uit.alles && plek.startsWith('/c1-c2')) return null;   // hier is nog niets: dan bestaat deze pagina niet
  if (vraag.tekst && !uit.gevonden && !zoek.has('blad')) Zoeken.telMisser(vraag.tekst);
  const naamVan = (k, w) => Zoeken.FILTERS[k].keuzes(C.online())[w], gekozen = Object.entries(vraag.filters).flatMap(([k, waarden]) => waarden.map((w) => ({ naam: naamVan(k, w), groep: Zoeken.FILTERS[k].naam, adres: Zoeken.alsAdres(vraag, { filters: { [k]: waarden.filter((x) => x !== w) } }) })));
  const bladAdres = (n) => { const a = Zoeken.alsAdres(vraag); return n === 1 ? a : `${a}${a.includes('?') ? '&' : '?'}blad=${n}`; }, knoppen = tabs(plek, vraag);
  const over = uit.totaal - uit.precies, aantal = !uit.totaal ? 'Geen lesmateriaal gevonden' : vraag.tekst && over ? (uit.precies ? `${tel(uit.precies, 'resultaat past', 'resultaten passen')} precies, ${over} ${over === 1 ? 'lijkt' : 'lijken'} erop` : `Niets past precies. ${tel(uit.totaal, 'resultaat lijkt', 'resultaten lijken')} erop`) : tel(uit.totaal, 'resultaat', 'resultaten');
  const titel = vraag.tekst ? `Zoeken: ${vraag.tekst}` : gekozen.length === 1 ? `${hier.naam}: ${gekozen[0].naam}` : hier.naam;
  // Alleen een gewone, bedoelde ingang mag in een zoekmachine: de lijst zelf, of de lijst met één vaardigheid of schoolsoort
  const soort = Object.keys(vraag.filters), enkel = !vraag.tekst && soort.length === 1 && ['vaardigheid', 'schoolsoort'].includes(soort[0]) && gekozen.length === 1 && uit.totaal > 0 && !zoek.has('sorteer');
  const wat = { '/lesmateriaal': 'Lesmateriaal Engels', '/losse-lessen': 'Losse lessen Engels', '/lespakketten': 'Complete lespakketten Engels', '/c1-c2': 'Oefenmateriaal Engels op niveau C1 en C2', '/c1-c2/c1-advanced': 'Oefenmateriaal voor C1 Advanced', '/c1-c2/c2-proficiency': 'Oefenmateriaal voor C2 Proficiency (CPE)' }[plek];
  return pagina({ titel: `${titel} | English Hub`, beschrijving: `${wat}${enkel ? `: ${gekozen[0].naam}` : ''}. ${hier.uitleg ?? 'Bekijk echte bladzijden en download wat je nodig hebt.'}`, pad: !zoek.size ? plek : Zoeken.alsAdres(vraag), noindex: Boolean(zoek.size) && !(enkel && blad === 1), rechten, klas: 'wlijst', inhoud: h`
    <div class="breed">
      <h1>${hier.naam}</h1>${hier.uitleg && h`<p class="wintro">${hier.uitleg}</p>`}
      <form id="zoekform" class="wzoek" action="${plek}" method="get" role="search">
        <label class="verborgen" for="zoek">Zoek in ${plek === '/lesmateriaal' ? 'al het lesmateriaal' : hier.naam}</label>${i('zoek')}
        <input id="zoek" name="zoek" type="search" value="${vraag.tekst}" maxlength="120" placeholder="${PLAATS}" autocomplete="off" enterkeyhint="search">
        <button class="knop" type="submit">Zoek</button>
      </form>
      <div id="resultaat">
      ${knoppen.length > 2 && h`<nav class="wtabs" aria-label="${plek === '/losse-lessen' ? 'Kies een vaardigheid' : 'Kies een niveau'}"><ul>${knoppen.map((x) => h`<li><a href="${x.adres}"${x.aan && h` aria-current="true"`}><span${x.naam !== 'Alles' && h` lang="en"`}>${x.naam}</span> <span class="waantal">${x.aantal}</span></a></li>`)}</ul></nav>`}
      ${!vraag.tekst && !gekozen.length && blad === 1 && examenblok(plek)}
      <div class="wkolommen">
        <aside id="filters" class="wfilters" aria-label="Filters">
          <div class="wfilterkop"><h2>Filters</h2><button type="button" class="sluitfilters" hidden>${i('sluit')}<span class="verborgen">Sluit de filters</span></button></div>
          <div class="wfilterlijst">${uit.facetten.map((f) => filter(f, vraag))}${uit.meerFilters.length > 0 && h`<p class="zacht wfiltertip">Kies ${uit.meerFilters.length > 1 ? `${uit.meerFilters.slice(0, -1).join(', ')} of ${uit.meerFilters.at(-1)}` : uit.meerFilters[0]} voor extra filters.</p>`}</div>
          <div class="wfiltervoet"><button class="knop" type="submit" form="zoekform">Toon ${tel(uit.totaal, 'resultaat', 'resultaten')}</button></div>
        </aside>
        <section class="wuitslag" aria-label="Resultaten">
          <div class="wbalk">
            <p class="wgevonden" role="status">${aantal}</p>
            <button type="button" class="knop lijn openfilters" aria-expanded="false" aria-controls="filters" hidden>${i('filter')}Filters${gekozen.length > 0 && ` (${gekozen.length})`}</button>
            <label class="wsorteer"><span>Sorteer op</span><select form="zoekform" name="sorteer" id="sorteer">${Object.entries(Zoeken.SORTEER).filter(([k]) => k !== 'beste' || vraag.tekst).map(([k, n]) => h`<option value="${k}"${k === vraag.sorteer && h` selected`}>${n}</option>`)}</select></label>
          </div>
          ${gekozen.length > 0 && h`<ul class="wgekozen" aria-label="Gekozen filters">${gekozen.map((g) => h`<li><a href="${g.adres}"><span class="verborgen">Haal weg: ${g.groep}, </span>${g.naam}${i('sluit')}</a></li>`)}<li><a class="wis" href="${Zoeken.alsAdres({ plek, tekst: vraag.tekst, filters: {}, sorteer: vraag.sorteer })}">Wis alle filters</a></li></ul>`}
          ${uit.totaal ? rooster(uit.rijen.slice((blad - 1) * PER, blad * PER).map((x) => kaart(x.item, rechten, { anders: x.anders, leeg: x.leeg, kop: 'h2' })), 'twee') : leeg(vraag, uit)}
          ${bladen > 1 && h`<nav class="wbladen" aria-label="Meer resultaten">${blad > 1 && h`<a class="knop lijn" href="${bladAdres(blad - 1)}">Vorige</a>`}<span>Bladzijde ${blad} van ${bladen}</span>${blad < bladen && h`<a class="knop lijn" href="${bladAdres(blad + 1)}">Volgende</a>`}</nav>`}
        </section>
      </div>
      </div>
    </div>` });
}
function leeg(vraag, uit) {
  return h`<div class="kaart wleeg${Object.keys(vraag.filters).length ? '' : ' zonderfilter'}"><h2>Hier hebben we nog niets voor</h2>
    ${uit.ruimer.length ? h`<p>Verander één ding. Dan zie je wel iets:</p><ul>${uit.ruimer.slice(0, 4).map((r) => h`<li><a href="${r.adres}">Zonder “${r.wat}”</a>: ${tel(r.aantal, 'resultaat', 'resultaten')}</li>`)}</ul>` : h`<p>Probeer een ander woord, bijvoorbeeld het onderwerp in het Engels of het Nederlands.</p>${Zoeken.voorbeelden().length > 0 && h`<p class="wprobeer"><span>Dit werkt wel:</span> ${Zoeken.voorbeelden().map((v) => h`<a href="/lesmateriaal?zoek=${encodeURIComponent(v)}">${v}</a> `)}</p>`}`}
    <p><a class="link" href="/lesmateriaal">Bekijk al het lesmateriaal (${C.online().length}) ${i('pijl')}</a></p></div>`;
}
const gratis = (rechten) => { const lessen = C.gratisLessen(); return pagina({ titel: 'Gratis lessen Engels | English Hub', beschrijving: 'Lesmateriaal Engels, gratis en zonder account. Bekijk het en download het meteen.', pad: '/gratis', rechten, inhoud: h`<div class="breed"><h1>Gratis lessen</h1><p class="wintro">${lessen.length ? 'Je kunt deze lessen meteen downloaden, met alles wat erbij hoort. Je hoeft geen account te maken en geen e-mailadres in te vullen.' : 'Er staan nu geen gratis lessen online. Van elke les kun je wel voorbeelden bekijken.'}</p>${rooster(lessen.map((x) => kaart(x, rechten, { kop: 'h2' })))}<p class="wna"><a class="link" href="/lesmateriaal">Bekijk al het lesmateriaal ${i('pijl')}</a></p></div>` }); };


// ==================== DE LESPAGINA ====================

const SOORTNAAM = { pdf: 'pdf', docx: 'Word', pptx: 'PowerPoint', mp3: 'audio', png: 'afbeelding', jpg: 'afbeelding' };
function bestandsregel(b, item, mag) {
  const maat = [SOORTNAAM[b.soort], b.paginas && tel(b.paginas, 'pagina', 'pagina’s'), b.dias && tel(b.dias, 'dia', 'dia’s'), C.mb(b.grootte), b.bewerkbaar ? 'aan te passen' : null].filter(Boolean).join(', ');
  return h`<li><div><p class="bnaam">${b.wat}</p><p class="bmaat">${maat}</p><p class="bbestand">${b.naam}</p></div>${mag && h`<a class="knop lijn" href="/download/${item.versie}/${b.id}" download aria-label="Download ${b.wat}, ${SOORTNAAM[b.soort]}">${i('download')}Download</a>`}</li>`;
}
// Eén keer betalen en het abonnement staan altijd gelijk naast elkaar. Er is nooit iets vooraf gekozen.
const EENMALIG = ['Opnieuw downloaden wanneer je wilt', 'Er volgt nooit vanzelf een nieuwe betaling'];
const abonnement_ = (rechten, open, naar) => { const maand = Instel.prijs('maand'); return h`<section class="wprijs"><h3>Maandabonnement</h3><p class="wbedrag">${euro(maand)} <span>per maand</span></p><ul class="punten"><li>Alle losse lessen en lespakketten, ook nieuwe</li><li>Wordt elke maand vanzelf verlengd</li><li>Elke dag online op te zeggen</li></ul>
      ${rechten?.abonnement ? h`<p class="wlabel toegang">${i('vink')}Je hebt dit abonnement</p>` : open ? h`<a class="knop" href="${naar}">Alle lessen voor ${euro(maand)} per maand</a>` : h`<p class="zacht">Online kopen kan op dit moment niet.</p>`}</section>`; };
// Zonder les: op de homepage en de prijspagina. Dan laten we beide prijzen zien, met een link naar de lijst.
const eenmalig = () => h`<ul class="wtweeprijs">${[['les', 'Losse les', '/losse-lessen', C.lessen()], ['los', 'Compleet lespakket', '/lespakketten', C.pakketten()]].filter(([, , , er]) => er.length).map(([soort, naam, plek]) => h`<li><span>${naam}</span> <strong>${euro(Instel.prijs(soort))}</strong> <a href="${plek}?toegang=los">${soort === 'les' ? 'Kies een les' : 'Kies een pakket'}</a></li>`)}</ul>`;
function opties({ item, rechten, compact = false }) {
  const { open, waarom } = Betalen.verkoop();
  if (!open && compact) return h`<p class="melding">Online kopen kan op dit moment niet. ${instellingen.proef ? waarom : 'De gratis lessen kun je gewoon downloaden.'}</p>`;
  if (!item) return h`<div class="wopties"><section class="wprijs"><h3>Eén keer betalen</h3>${eenmalig()}<ul class="punten"><li>Je krijgt alle bestanden</li>${EENMALIG.map((r) => h`<li>${r}</li>`)}</ul></section>${abonnement_(rechten, open, '/afrekenen?soort=maand')}</div>`;
  const wat = Pakket.woorden(item.p), in_ = C.bevat(item).length;
  return h`<div class="wopties${compact ? ' compact' : ''}">
    <section class="wprijs"><h3>${item.pakket ? 'Dit lespakket' : 'Deze losse les'}</h3><p class="wbedrag">${euro(item.prijs)} <span>eenmalig</span></p><ul class="punten"><li>Alle bestanden van ${wat.deze}</li>${in_ > 0 && h`<li>Ook ${tel(in_, 'losse les', 'losse lessen')} uit de bibliotheek</li>`}${EENMALIG.map((r) => h`<li>${r}</li>`)}</ul>
      <a class="knop" href="/afrekenen?soort=los&amp;les=${item.slug}">Koop ${wat.deze} voor ${euro(item.prijs)}</a></section>
    ${abonnement_(rechten, open, `/afrekenen?soort=maand&les=${item.slug}`)}
  </div>`;
}
// Wat heeft deze bezoeker al uit dit pakket? Dat zeggen we voordat iemand betaalt.
const alInBezit = (item, rechten) => C.bevat(item).filter((x) => rechten.los.has(x.versie) || C.opId(x.id)?.gratis);
const alTekst = (item, rechten) => { const al = alInBezit(item, rechten); return al.length > 0 && h`<p class="melding">Je hebt al toegang tot ${C.lijstje(al.map((x) => x.naam))}. ${al.length === 1 ? 'Die les zit' : 'Die lessen zitten'} ook in dit pakket.</p>`; };

// Welke andere lessen lijken hierop? Eerst hetzelfde taalonderdeel of thema, dan dezelfde klas, dan dezelfde vaardigheid.
function lijktOp(item) {
  const { p } = item, deelt = (a, b) => a.filter((v) => b.includes(v)).length;
  const rest = C.online().filter((x) => x.id !== item.id).map((x) => {
    const over = (p.taalonderdeel && x.p.taalonderdeel === p.taalonderdeel ? 1 : 0) + deelt(x.p.onderwerpen, p.onderwerpen), klas = deelt(x.p.schoolsoorten, p.schoolsoorten) > 0 && (deelt(x.p.leerjaren, p.leerjaren) > 0 || !x.p.leerjaren.length || !p.leerjaren.length);
    return { x, over, klas, n: over * 6 + (klas ? 5 : 0) + deelt(x.p.vaardigheden, p.vaardigheden) * 3 + deelt(x.p.erk, p.erk) * 2 + deelt(x.p.schoolsoorten, p.schoolsoorten) };
  }).sort((a, b) => b.n - a.n), over = rest.filter((r) => r.over), klas = rest.filter((r) => r.klas);
  // De kop zegt alleen wat echt klopt
  const [kop, lijst_] = item.pakket && klas.length ? ['Past ook bij deze klas', klas] : over.length ? ['Meer over dit onderwerp', over] : klas.length ? ['Past ook bij deze klas', klas] : ['Meer lesmateriaal', rest];
  return { kop, lessen: lijst_.slice(0, 3).map((r) => r.x) };
}
const kern = (naam, waarde, taal = null) => waarde && h`<div><dt>${naam}</dt><dd${taal && h` lang="${taal}"`}>${waarde}</dd></div>`;

// "proefdruk" is de voorvertoning in het beheer. Dan ziet de eigenaar de pagina zoals een bezoeker die nog niets kocht.
function les(item, rechten, proefdruk = null) {
  const { p } = item, wat = Pakket.woorden(p), toegang = proefdruk ? { mag: item.gratis, reden: item.gratis ? 'gratis' : 'betaald' } : T.beoordeel(rechten, item), eigen = toegang.mag ? item : T.besteVersie(rechten, item), leerling = item.bestanden.filter(D.isVeilig), docent = item.bestanden.filter((b) => !D.isVeilig(b)), inPakket = C.bevat(item), ookIn = C.ookIn(item), ander = lijktOp(item);
  const scherm = eigen?.p.oefening && h`<a class="knop lijn" href="/oefening/${eigen.versie}/${eigen.p.oefening.start}">${i('scherm')}Open oefening</a><p class="zacht">De oefeningen op het scherm, met uitleg en antwoorden</p>`, alle = eigen ? D.alleBestanden(eigen) : [];
  const blok = eigen ? h`<section class="kaart wdownload" aria-labelledby="dl-kop">
      <p>${toegang.reden === 'gratis' ? h`<span class="wlabel gratis">Gratis</span>` : h`<span class="wlabel toegang">${i('vink')}Je hebt toegang</span>`}</p>
      <h2 id="dl-kop">${toegang.reden === 'gratis' ? 'Gratis downloaden' : 'Downloaden'}</h2>
      ${eigen !== item && h`<p class="zacht">Je hebt versie ${eigen.nummer} van ${wat.deze} gekocht. Die kun je hier downloaden.</p>`}
      ${toegang.reden === 'pakket' && h`<p class="zacht">Deze les zit in een lespakket dat je hebt gekocht.</p>`}
      <a class="knop" href="/download/${eigen.versie}/pakket.zip" download>${i('download')}${downloadnaam(eigen)}</a>
      <p class="zacht">${alle.length === 1 ? 'Het bestand' : `Alle ${alle.length} bestanden`} in één zip, ${C.mb(D.grootteVan(alle))}</p>
      ${D.heeftLeerling(eigen) && h`<a class="knop lijn" href="/download/${eigen.versie}/leerling.zip" download>${i('download')}Alleen leerlingmateriaal</a><p class="zacht">Zonder antwoorden en zonder notities voor de docent</p>`}
      ${D.heeftDocent(eigen) && h`<a class="knop lijn" href="/download/${eigen.versie}/docent.zip" download>${i('download')}Alleen docentversie</a>`}
      ${scherm}
      ${toegang.reden === 'gratis' ? h`<p class="zacht">Je hoeft geen account te maken en geen e-mailadres in te vullen.</p>` : h`<p class="zacht">Zit je op een gedeelde computer? <button type="button" class="tekstknop" data-vergeet>Toegang op dit apparaat beëindigen</button></p>`}
    </section>` : h`<section class="kaart wdownload" aria-labelledby="dl-kop"><h2 id="dl-kop">${wat.Deze} downloaden</h2><p class="zacht">Je betaalt voor de bestanden${p.oefening && ' en de oefening op het scherm'}. Kies wat bij je past.</p>${alTekst(item, rechten)}${opties({ item, rechten, compact: true })}<p class="wal">Al betaald? <a href="/al-betaald?les=${item.slug}">Ontvang een toegangslink</a></p></section>`;
  const lessen = [...new Set(p.fasen.map((f) => f.les))].sort((a, b) => a - b), voor = C.voorWie(p);
  return pagina({ titel: `${[item.naam, C.lijstje(p.vaardigheden)].join(': ')}${voor && `, ${voor}`} | English Hub`, beschrijving: p.samenvatting, pad: `/lesmateriaal/${item.slug}`, plaat: item.voorbeelden[0] && `/voorbeeld/${item.voorbeelden[0].id}`, rechten, noindex: Boolean(proefdruk), klas: 'wles', inhoud: h`
    ${proefdruk && h`<div class="breed"><p class="melding wproefdruk"><span><strong>Voorvertoning van versie ${item.nummer}.</strong> Alleen jij ziet deze pagina. De knoppen om te downloaden en te kopen staan hier uit.</span> <a href="${proefdruk.terug}">Terug naar het beheer</a></p></div>`}
    <div class="breed">
      <p class="wterug"><a href="${wat.plek}" data-terug>${i('terug')}<span>${wat.al}</span></a></p>
      ${toegang.mag && toegang.reden !== 'gratis' && h`<p class="melding goed gelukt" id="gelukt" role="status">${i('vink')}<span><strong>Je betaling is gelukt.</strong> Je kunt ${wat.deze} nu downloaden. Je krijgt ook een bevestiging per mail.</span></p>`}
      <div class="wleskop"><div><p class="wsoort"><span>${typeNaam(p)}</span>${label(item, toegang)}</p><h1 lang="en">${heelWoord(item.titel)}</h1><p class="wintro">${p.samenvatting}</p></div>${bewaarknop(item)}</div>
      <dl class="wkern">
        ${kern('Vaardigheid', C.lijstje(p.vaardigheden), 'en')}${kern('Voor', voor)}${kern('Niveau', C.niveauVan(p))}${kern('Tijd', C.hoeLang(p))}${kern('Examen', p.examen, 'en')}${kern('Onderdeel', p.onderdeel)}${kern('Taalonderdeel', p.taalonderdeel, 'en')}${kern('Tekstsoort', C.lijstje(p.tekstsoorten))}${kern('Soort tekst', p.genre, 'en')}${kern('Toon', p.register)}${kern('Schrijven voor', p.publiek)}${kern('Aantal woorden', p.woorden && `${p.woorden[0]} tot ${p.woorden[1]}`)}${kern('Punten', p.punten)}
      </dl>
      <div class="wsnel"${proefdruk && h` inert`}>${toegang.mag ? h`<a class="knop" href="/download/${item.versie}/pakket.zip" download>${i('download')}${downloadnaam(item)}</a>` : h`<a class="knop" href="#dl-kop">Naar het downloaden</a>`}</div>
      <div class="wtwee">
        <div class="winhoud">
          ${item.voorbeelden.length > 0 && h`<section aria-labelledby="k-voorbeeld"><h2 id="k-voorbeeld">Bekijk het materiaal</h2><p class="zacht">Dit zijn echte bladzijden${item.voorbeelden.some((v) => v.breed > v.hoog) && ' en dia’s'} uit ${wat.deze}.</p><ul class="wvoorbeelden">${item.voorbeelden.map((v, n) => h`<li class="${v.breed > v.hoog ? 'liggend' : 'staand'}"><a href="/voorbeeld/${v.id}" data-groot="${v.tekst}">${plaatje(v, n ? 'loading="lazy" decoding="async"' : '')}<span>${v.tekst}</span></a></li>`)}</ul></section>`}
          <section aria-labelledby="k-doel"><h2 id="k-doel">Wat kan de leerling na deze les?</h2><ul class="wdoelen">${p.doelen.map((d) => h`<li>${i('vink')}<span>${d}</span></li>`)}</ul>${p.taak && h`<p><strong>De opdracht:</strong> ${p.taak}</p>`}${p.strategieen.length > 0 && h`<p><strong>Leesstrategieën:</strong> ${C.lijstje(p.strategieen).toLowerCase()}.</p>`}</section>
          ${p.fasen.length > 0 && h`<section aria-labelledby="k-les"><h2 id="k-les">Wat gebeurt er in de les?</h2>${lessen.map((l) => h`${lessen.length > 1 && h`<h3>Les ${l}</h3>`}<ol class="wfasen">${p.fasen.filter((f) => f.les === l).map((f) => h`<li><span class="wmin"><strong>${f.min}</strong> min</span><div><h4>${f.naam}</h4><p>${f.wat}</p></div></li>`)}</ol>`)}</section>`}
          ${(p.voorbereiding || p.nodig) && h`<section aria-labelledby="k-voor"><h2 id="k-voor">Voorbereiding</h2>${p.voorbereiding && h`<p>${p.voorbereiding}</p>`}${p.nodig && h`<p><strong>Dit heb je nodig:</strong> ${p.nodig}</p>`}</section>`}
          ${(p.steun || p.uitdaging) && h`<section aria-labelledby="k-steun"><h2 id="k-steun">Steun en uitdaging</h2><div class="wsteun">${p.steun && h`<div class="kaart"><h3>Extra steun</h3><p>${p.steun}</p></div>`}${p.uitdaging && h`<div class="kaart"><h3>Extra uitdaging</h3><p>${p.uitdaging}</p></div>`}</div></section>`}
          <section aria-labelledby="k-bestand"><h2 id="k-bestand">Dit krijg je</h2>
            ${leerling.length > 0 && h`<h3>Voor leerlingen</h3><ul class="wbestanden">${leerling.map((b) => bestandsregel(b, item, toegang.mag))}</ul>`}
            ${docent.length > 0 && h`<h3>Voor de docent</h3><ul class="wbestanden">${docent.map((b) => bestandsregel(b, item, toegang.mag))}</ul>`}
            ${p.oefening && h`<h3>Op het scherm</h3><ul class="wbestanden"><li><div><p class="bnaam">Oefening op het scherm</p><p class="bmaat">Werkt in de browser, op een laptop, tablet of telefoon</p></div></li></ul>`}
            ${inPakket.length > 0 && h`<h3>Losse lessen in dit pakket</h3><ul class="wbestanden">${inPakket.map((x) => h`<li><div><p class="bnaam"><a href="/lesmateriaal/${x.slug}" lang="en">${x.titel}</a></p><p class="bmaat">${[C.lijstje(x.p.vaardigheden), C.niveauVan(x.p), tel(x.bestanden.length, 'bestand', 'bestanden')].join(', ')}</p></div>${T.beoordeel(rechten, x).mag && !toegang.mag && h`<span class="wlabel toegang">${i('vink')}Je hebt deze al</span>`}</li>`)}</ul>`}
            ${item.gratis && docent.length > 0 && h`<p class="melding">${wat.Deze} is voor iedereen open. Leerlingen kunnen de antwoorden dus ook vinden. Gebruik het om te oefenen, niet als toets.</p>`}
          </section>
          ${p.punten && h`<section class="kaart wcijfer" aria-labelledby="k-cijfer"><div><h2 id="k-cijfer">Een cijfer geven?</h2><p>Bij deze les kun je <strong>${p.punten} punten</strong> halen. Grade Studio rekent de punten om naar een cijfer. Dat is gratis.</p></div><a class="knop lijn" href="/grade-studio?les=${item.slug}">${i('toets')}Bereken cijfer</a></section>`}
          ${ookIn.length > 0 && h`<p class="melding">Ook onderdeel van ${ookIn.map((x, n) => h`${n > 0 && ', '}<a href="/lesmateriaal/${x.slug}" lang="en">${x.titel}</a>`)}.</p>`}
          <p class="wdatum">Versie ${item.nummer}. Toegevoegd op ${dag(item.sinds)}${dag(item.gewijzigd) !== dag(item.sinds) && `, bijgewerkt op ${dag(item.gewijzigd)}`}. Gemaakt door ${p.rechten.maker}.${p.rechten.bron && ` Bron: ${p.rechten.bron}`}</p>
        </div>
        <aside class="wzij" aria-label="Downloaden"${proefdruk && h` inert`}>${blok}</aside>
      </div>
      ${ander.lessen.length > 0 && h`<section class="wsectie"><h2>${ander.kop}</h2>${rooster(ander.lessen.map((x) => kaart(x, rechten)))}</section>`}
    </div>` });
}


// ==================== GRADE STUDIO ====================

// De rekenaar werkt helemaal in de browser. De server geeft alleen het puntentotaal van de les mee, als dat is nagekeken.
function gradeStudio(zoek, rechten) {
  const item = zoek.get('les') ? C.opSlug(zoek.get('les')) : null, max = item?.p.punten ?? null;
  return pagina({ titel: 'Grade Studio: bereken een cijfer | English Hub', beschrijving: 'Reken punten gratis om naar een cijfer. Lineair of niet-lineair, met een cijfertabel om te printen. Zonder account.', pad: '/grade-studio', noindex: Boolean(zoek.size), rechten, klas: 'wcijferpagina', stijl: '/css/cijfer.css', scripts: ['/js/cijfer.js', '/js/cijferstudio.js'], inhoud: h`<div class="breed">
    ${item && h`<p class="wterug"><a href="/lesmateriaal/${item.slug}">${i('terug')}<span>Terug naar <span lang="en">${item.titel}</span></span></a></p>`}
    <div class="cintro"><h1>Grade Studio</h1><p class="wintro">Reken punten om naar een cijfer. Gratis, zonder account en zonder namen van leerlingen.</p>
    ${item && h`<p class="melding">${max ? h`Je rekent nu voor <strong lang="en">${item.titel}</strong>. Bij deze les kun je ${max} punten halen.` : h`Bij <strong lang="en">${item.titel}</strong> weten we het puntentotaal niet zeker. Vul zelf het maximale aantal punten in.`}${max && ['Writing', 'Speaking'].some((v) => item.p.vaardigheden.includes(v)) && ' Kijk het werk eerst zelf na met het beoordelingsmodel. Vul daarna de punten in.'}</p>`}</div>
    <div id="cijferstudio"${max && h` data-max="${max}"`}><noscript><p class="melding fout">De rekenaar heeft JavaScript nodig. Zet het aan in je browser en laad de pagina opnieuw.</p></noscript></div>
    <section class="wsectie wweten cuitleg"><h2>Goed om te weten</h2><ul class="punten"><li>Dit is een cijfer voor jouw les. Het is geen officiële examenscore, geen certificaat en geen ERK-niveau.</li><li>Jij kiest de norm. Het niveau van het materiaal, zoals A2 of C1, verandert daar niets aan.</li><li>Open vragen en schrijfopdrachten kijk je eerst zelf na. Daarna vul je de punten in.</li><li>Er wordt niets bewaard. Wat je invult, blijft in je eigen browser en is weg als je de pagina sluit.</li></ul></section></div>` });
}


// ==================== PRIJZEN EN AFREKENEN ====================

function prijzen(rechten) {
  const gratisEen = C.gratisLessen()[0], { btw } = Instel.winkel(), maand = Instel.prijs('maand'), { open } = Betalen.verkoop(), alle = C.online().length;
  const vb = (item) => item && h`<a href="/lesmateriaal/${item.slug}" lang="en">${item.titel}</a>`, betaald = [...C.lessen(), ...C.pakketten()].find((x) => !x.gratis);
  return pagina({ titel: 'Prijzen | English Hub', beschrijving: `Gratis lessen, een losse les voor ${euro(Instel.prijs('les'))}, een compleet lespakket voor ${euro(Instel.prijs('los'))} of alles voor ${euro(maand)} per maand.`, pad: '/prijzen', rechten, inhoud: h`<div class="breed"><h1>Prijzen</h1><p class="wintro">Rondkijken en voorbeelden bekijken kost niets. Je betaalt alleen als je betaald materiaal wilt downloaden.</p>
    <div class="wopties drie">
      <section class="wprijs"><h2>Gratis</h2><p class="wbedrag">€ 0</p><ul class="punten"><li>Nu ${tel(C.gratisLessen().length, 'gratis les', 'gratis lessen')}, met alle bestanden</li><li>Zonder account en zonder e-mailadres</li><li>Grade Studio is ook gratis</li></ul>${gratisEen && h`<p class="wvb"><span>Voorbeeld:</span> ${vb(gratisEen)}</p>`}<a class="knop" href="/gratis">Bekijk gratis lessen</a></section>
      <section class="wprijs"><h2>Eén keer betalen</h2>${eenmalig()}<ul class="punten"><li>Alle bestanden van de les of het pakket</li>${EENMALIG.map((r) => h`<li>${r}</li>`)}</ul>${betaald && h`<p class="wvb"><span>Voorbeeld:</span> ${vb(betaald)} (${euro(betaald.prijs)})</p>`}<a class="knop" href="/lesmateriaal?toegang=los">Kies lesmateriaal</a></section>
      <section class="wprijs"><h2>Maandabonnement</h2><p class="wbedrag">${euro(maand)} <span>per maand</span></p><ul class="punten"><li>Alle losse lessen en lespakketten, ook nieuwe</li><li>Wordt elke maand vanzelf verlengd</li><li>Elke dag online op te zeggen</li></ul><p class="wvb"><span>Voorbeeld:</span> <a href="/lesmateriaal">nu ${tel(alle, 'les of pakket', 'lessen en pakketten')}</a></p>${rechten.abonnement ? h`<p class="wlabel toegang">${i('vink')}Je hebt dit abonnement</p>` : open ? h`<a class="knop" href="/afrekenen?soort=maand">Alle lessen voor ${euro(maand)} per maand</a>` : h`<p class="zacht">Online kopen kan op dit moment niet.</p>`}</section>
    </div>
    ${btw.bevestigd && h`<p class="zacht">Prijzen: ${btw.tekst}.</p>`}
    <section class="wsectie wweten"><h2>Goed om te weten</h2><ul class="punten"><li>Stop je met het abonnement? Dan houd je toegang tot het einde van de maand die je hebt betaald.</li><li>Bestanden die je hebt gedownload, blijven van jou. Wat je los hebt gekocht, blijf je houden.</li><li>Koop je een lespakket waar losse lessen in zitten? Dan krijg je die lessen erbij.</li><li>Sommig materiaal heeft een eigen prijs. Die staat er altijd bij.</li></ul><p>Al betaald? <a href="/al-betaald">Ontvang een toegangslink</a></p></section></div>` });
}
function afrekenen(zoek, rechten) {
  const soort = zoek.get('soort') === 'maand' ? 'maand' : zoek.get('soort') === 'los' ? 'los' : null, item = zoek.get('les') ? C.opSlug(zoek.get('les')) : null;
  if (!soort || (soort === 'los' && !item)) return null;
  const terug = item ? `/lesmateriaal/${item.slug}` : '/prijzen', v = Betalen.verkoop(), al = soort === 'los' ? T.beoordeel(rechten, item).mag : Boolean(rechten.abonnement);
  const uit = (titel, inhoud) => pagina({ titel: `${titel} | English Hub`, pad: '/afrekenen', noindex: true, rechten, inhoud: h`<div class="breed smal"><p class="wterug"><a href="${terug}">${i('terug')}<span>Terug naar ${item ? h`<span lang="en">${item.titel}</span>` : 'de prijzen'}</span></a></p>${inhoud}</div>` });
  if (al) return uit('Je hebt al toegang', h`<h1>Je hebt hier al toegang toe</h1><p>Je hoeft niet nog een keer te betalen.</p><p><a class="knop" href="${item ? terug : '/lesmateriaal'}">${item ? 'Naar het downloaden' : 'Naar al het lesmateriaal'}</a></p>`);
  if (!v.open) return uit('Kopen kan nu niet', h`<h1>Online kopen kan nu niet</h1><p>${instellingen.proef ? v.waarom : 'De verkoop is op dit moment dicht.'} De gratis lessen kun je gewoon downloaden.</p><p><a class="knop" href="/gratis">Bekijk gratis lessen</a></p>`);
  const a = Betalen.aanbod(soort, item), w = Instel.winkel(), vinkjes = Betalen.VINKJES[soort], b = w.bedrijf;
  return uit('Controleer je bestelling', h`<h1>Controleer je bestelling</h1>
    <section class="kaart wbon" aria-label="Je bestelling"><div><p class="wsoort"><span>${soort === 'los' ? typeNaam(item.p) : 'Maandabonnement'}</span></p><h2${soort === 'los' && h` lang="en"`}>${soort === 'los' ? item.titel : 'Alle losse lessen en lespakketten'}</h2>${soort === 'los' && h`<p class="zacht">${[C.voorWie(item.p), `niveau ${C.niveauVan(item.p)}`, tel(D.alleBestanden(item).length, 'bestand', 'bestanden')].filter(Boolean).join(', ')}</p>`}</div><p class="wbedrag">${euro(a.bedrag)} <span>${soort === 'los' ? 'eenmalig' : 'per maand'}</span></p><ul class="punten">${a.regels.map((r) => h`<li>${r}</li>`)}</ul>${a.btw ? h`<p class="zacht">${a.btw}</p>` : h`<p class="zacht">Dit is het hele bedrag. Er komen geen kosten bij.</p>`}</section>${soort === 'los' && alTekst(item, rechten)}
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
    ${lossen.length > 0 && h`<h2>Los gekocht</h2><ul class="waankopen">${lossen.map((b) => { const item = C.versie(b.versie_id), t = T.beoordeel(rechten, item); return h`<li class="kaart wbestelling"><div><h3 lang="en">${b.titel}</h3><p class="zacht">Versie ${item?.nummer}. Gekocht op ${dag(b.gemaakt)} voor ${euro(b.bedrag)}. Bestelnummer ${b.nummer}.</p>${item?.ingetrokken ? h`<p class="melding">Deze les is teruggehaald. ${item.intrekreden} <a href="/contact">Neem contact met ons op</a>.</p>` : !t.mag && h`<p class="melding">Deze betaling is teruggedraaid. Je hebt daarom geen toegang meer. Klopt dat niet? <a href="/contact">Neem contact op</a>.</p>`}</div>${t.mag && h`<div class="wknoppen"><a class="knop" href="/download/${b.versie_id}/pakket.zip" download aria-label="${downloadnaam(item)} ${b.titel}">${i('download')}${downloadnaam(item)}</a>${D.heeftLeerling(item) && h`<a class="knop lijn" href="/download/${b.versie_id}/leerling.zip" download aria-label="Alleen leerlingmateriaal van ${b.titel}">Alleen leerlingmateriaal</a>`}${item.p.oefening && h`<a class="knop lijn" href="/oefening/${b.versie_id}/${item.p.oefening.start}" aria-label="Open oefening van ${b.titel}">Open oefening</a>`}</div>`}</li>`; })}</ul>`}
    ${!rechten.koper && h`<p class="melding">Je ziet hier alleen wat je op dit apparaat hebt gekocht. Alles zien? <a href="/al-betaald">Vraag een toegangslink aan</a></p>`}
    <section class="kaart"><h2>Gedeelde computer?</h2><p>Hiermee haal je de toegang weg op dit apparaat. Je aankopen en je abonnement blijven bestaan.</p><button type="button" class="knop lijn" data-vergeet>Toegang op dit apparaat beëindigen</button></section></div>` });
}
function standTekst(a) {
  const s = a.stand;
  if (a.status === 'opgezegd') return s.actief ? `Opgezegd. Je hebt toegang tot ${dag(s.tot)}.` : `Gestopt op ${dag(s.tot ?? a.opgezegd_op)}.`;
  if (a.status === 'gestopt') return 'Dit abonnement is gestopt.';
  if (s.mislukt) return 'De laatste betaling is niet gelukt. Je hebt nu geen toegang tot het betaalde materiaal.';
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
const herroepen = (rechten) => pagina({ titel: 'Koop ongedaan maken | English Hub', beschrijving: 'Maak een aankoop online ongedaan binnen de bedenktijd.', pad: '/herroepen', noindex: true, rechten, inhoud: smal('Koop ongedaan maken', h`<p class="wintro">Heb je bedenktijd en wil je van de koop af? Vul dan dit formulier in. Je hoeft geen reden te geven.</p><ul class="punten"><li>Bij een maandabonnement heb je 14 dagen bedenktijd vanaf je bestelling.</li><li>Bij een losse les of een lespakket vervalt de bedenktijd als je de download hebt gekregen en daar bij het bestellen mee akkoord ging.</li><li>Wil je alleen stoppen met je abonnement? Dan kun je het <a href="/abonnement">gewoon opzeggen</a>.</li></ul>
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

module.exports = { home, gradeStudio, lijst, gratis, les, prijzen, afrekenen, bestelling, alBetaald, open, mijn, abonnement, herroepen, bewaard, over, vragen, contact, gebruiksvoorwaarden: document('Gebruiksvoorwaarden', '/gebruiksvoorwaarden', 'gebruik'), verkoopvoorwaarden: document('Verkoopvoorwaarden', '/verkoopvoorwaarden', 'voorwaarden'), privacy: document('Privacy', '/privacy', 'privacy'), nietGevonden, oudeLink, melding, proefbank, proefpost, STAND };
