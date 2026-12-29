'use strict';

// Docentenbibliotheek: de pagina's die een bezoeker ziet.
//
// De server maakt elke pagina kant-en-klaar. Zoeken, bekijken en gratis downloaden werken dus ook als JavaScript niet laadt.
// js/winkel.js maakt het daarna prettiger: filteren zonder verspringen, bewaren op dit apparaat, en afrekenen.
//
// Alles wat je in h`...` invult, wordt vanzelf veilig gemaakt. Een titel met < of > kan de pagina dus niet kapotmaken.

const fs = require('node:fs');
const path = require('node:path');
const instellingen = require('../instellingen');
const { toonDag, dagVan, tel } = require('../admin/basis');
const Instel = require('./instel');
const Pakket = require('./pakket');
const C = require('./catalogus');
const Zoeken = require('./zoeken');
const T = require('./toegang');
const D = require('./downloads');
const Betalen = require('./betalen');
const Beelden = require('./beelden');
const Luister = require('./luister');
const Spreek = require('./spreek');
const Generator = require('./generatorkoppeling');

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

const isHoog = () => Zoeken.opPlek('/c1-c2').length > 0;
// Het menu aan de linkerkant. Elke ingang is een echte lijst of pagina. Is er nog niets, dan staat er "Later" en is het geen link.
// Een slotje betekent: betaald. Een schermlezer leest dat voor.
const VAKNAAM = { Grammar: 'Grammatica', Reading: 'Lezen', Writing: 'Schrijven', Listening: 'Luisteren', Speaking: 'Spreken' };
// In de voorbeeldweergave van het beheer blijf je bij het klikken in de lijst waar ook je concepten in staan
const lijstplek = () => (C.isVoorbeeldweergave() ? '/voorvertoning/lesmateriaal' : '/lesmateriaal');
const bijVak = (v) => filterAdres(lijstplek(), 'vaardigheid', v);
function menulijst(rechten, hier, pad) {
  const regel = (icoon, naam, naar = null, extra = null) => h`<li>${naar ? h`<a href="${naar}"${hier === naar && h` aria-current="${pad === naar ? 'page' : 'true'}"`}>${i(icoon)}<span>${naam}</span>${extra}</a>` : h`<span class="nogniet">${i(icoon)}<span>${naam}</span><span class="nog">Later</span></span>`}</li>`;
  const vak = (icoon, v) => regel(icoon, VAKNAAM[v], C.lessen().some((x) => x.p.vaardigheden.includes(v)) && bijVak(v)), plek = (icoon, naam, naar) => regel(icoon, naam, Zoeken.opPlek(naar).length > 0 && naar);
  const groep = (id, naam, regels) => h`<p id="menu-${id}">${naam}</p><ul aria-labelledby="menu-${id}">${regels}</ul>`;
  return h`<ul>${regel('dashboard', 'Al het lesmateriaal', lijstplek())}</ul>
      ${groep('isk', h`<span lang="en">ISK English</span>`, [regel('isk', 'Bekijk de lessen', '/isk'), regel('docent', 'Voor je klas', '/isk-docent')])}
      ${groep('vocational', h`<span lang="en">Vocational English</span><span class="menusub">Engels voor je profiel en stage</span>`, [regel('werk', 'Bekijk de lessen', '/vocational'), regel('docent', 'Voor je klas', '/vocational-docent')])}
      ${groep('taaldorp', 'Taaldorp', [regel('dorp', 'Bekijk het dorp', '/taaldorp'), regel('print', 'Printen voor je klas', '/taaldorp-docent')])}
      ${groep('materiaal', 'Lesmateriaal', [vak('grammatica', 'Grammar'), plek('scherm', 'PowerPoints', '/powerpoints'), plek('werkblad', 'Werkbladen', '/werkbladen'),
        regel('generator', h`${rechten?.abonnement || !Generator.aanwezig ? 'Generator' : h`Generator<span class="verborgen"> (betaald, hoort bij het abonnement)</span>`}`, Generator.aanwezig && '/grammaticagenerator', !rechten?.abonnement && h`<span class="nog">${i('slot')}</span>`),
        regel('voortgang', h`Grade Studio<span class="verborgen"> (gratis)</span>`, '/grade-studio'), regel('toets', 'Toetsen')])}
      ${groep('vaardigheden', 'Vaardigheden', [vak('lezen', 'Reading'), vak('schrijven', 'Writing'), vak('luisteren', 'Listening'), vak('spreken', 'Speaking'), regel('vaardigheden', h`Meer<span class="verborgen"> vaardigheden</span>`)])}
      ${groep('kopen', 'Kopen en toegang', [plek('planner', 'Lespakketten', '/lespakketten'), regel('prijs', 'Prijzen', '/prijzen'), regel('sleutel', 'Mijn toegang', '/mijn-toegang')])}`;
}
const hoortBij = (pad) => (/^\/(gratis|c1-c2)(\/|\?|$)/.test(pad) ? '/lesmateriaal' : /^\/grammaticagenerator\//.test(pad) ? '/grammaticagenerator' : pad.split('?')[0]);
function pagina({ titel, beschrijving = INTRO, pad = '/', inhoud, rechten = null, noindex = false, plaat = null, klas = '', scripts = [], stijl = null, actief = null }) {
  const adres = instellingen.adres, hier = actief ?? hoortBij(pad);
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
${[stijl ?? []].flat().map((s) => h`  <link rel="stylesheet" href="${s}">
`)}  <script src="/js/winkel.js" defer></script>${scripts.map((s) => h`
  <script src="${s}" defer></script>`)}
</head>
<body class="${klas}">
  <a class="sla-over" href="#inhoud">Ga naar de inhoud</a>
  <div class="wraam">
  <header class="wtop donker">
    <a class="merk" href="/" aria-label="English Hub, naar de homepage"><img src="/icoon.svg" alt="" width="36" height="36"><span lang="en">English Hub</span></a>
    <button type="button" class="menuknop" aria-expanded="false" aria-controls="hoofdmenu">${i('menu')}<span>Menu</span></button>
    <nav id="hoofdmenu" aria-label="Hoofdmenu">
      <button type="button" class="menudicht">${i('sluit')}<span class="verborgen">Sluit het menu</span></button>
      <div class="wmenulijst">${menulijst(rechten, hier, pad)}</div>
    </nav>
  </header>
  <div class="wvlak">
  ${instellingen.proef && h`<p class="proefstrook"><span><strong>Testomgeving.</strong> Betalen en mailen is hier nagemaakt.</span> <a href="/proefpost">Open de testpostbus</a></p>`}
  <main id="inhoud" tabindex="-1">
${inhoud}
  </main>
  <footer class="wvoet donker">
    <div class="breed">
      <div><p class="merk"><img src="/icoon.svg" alt="" width="36" height="36"><span lang="en">English Hub</span></p><p class="slogan" lang="en">${SLOGAN}</p></div>
      <nav aria-label="Informatie en hulp"><ul>
        <li><a href="/over">Over English Hub</a></li><li><a href="/vragen">Veelgestelde vragen</a></li><li><a href="/contact">Contact</a></li>
        <li><a href="/mijn-toegang">Mijn toegang</a></li><li><a href="/abonnement">Abonnement beheren</a></li><li><a href="/herroepen">Koop ongedaan maken</a></li>
        <li><a href="/gebruiksvoorwaarden">Gebruiksvoorwaarden</a></li><li><a href="/verkoopvoorwaarden">Verkoopvoorwaarden</a></li><li><a href="/privacy">Privacy</a></li><li><a href="/fotos">Foto’s en makers</a></li>
      </ul></nav>
    </div>
  </footer>
  </div>
  </div>
</body>
</html>`.t;
}
// Het taaldorp is dezelfde pagina als op de openbare website, met het menu van de bibliotheek eromheen.
// De tekst voor docenten komt uit taaldorp-docent.html. Zo staat hij maar op één plek.
const SCHERMEN = ['/js/hulp.js', '/js/taaldorp-kaarten.js'];
const dorp = (rechten) => pagina({ titel: 'Taaldorp: 15 gesprekken in het Engels | English Hub', beschrijving: 'Loop door het taaldorp en oefen 15 echte gesprekken in het Engels. Niveau A2, voor het vmbo.', pad: '/taaldorp', rechten, stijl: '/css/taaldorp.css', scripts: [...SCHERMEN, '/js/taaldorp.js'], inhoud: h`<div class="breed"><div id="taaldorp"></div></div>` });
function dorpDocent(rechten) {
  const bron = fs.readFileSync(path.join(instellingen.website, 'taaldorp-docent.html'), 'utf8'), begin = bron.indexOf('</noscript>', bron.indexOf('<main')) + 11;
  return pagina({ titel: 'Taaldorp in je klas | English Hub', beschrijving: 'Print rolkaarten, bordjes, paspoorten en beoordelingskaarten voor een taaldorp Engels in het vmbo.', pad: '/taaldorp-docent', rechten, stijl: '/css/taaldorp.css', scripts: [...SCHERMEN, '/js/taaldorp-docent.js'],
    inhoud: h`<div class="breed ddocent">${new Stuk(bron.slice(begin, bron.indexOf('</main>')).replaceAll('href="taaldorp.html"', 'href="/taaldorp"'))}</div>` });
}
// ISK English: ook dezelfde pagina's als op de openbare website.
const ISK = ['/js/hulp.js', '/js/isk-taal.js', '/js/isk-geluid.js', '/js/isk-nakijken.js', '/js/isk-oefeningen.js'];
const isk = (rechten) => pagina({ titel: 'ISK English: English for new starters | English Hub', beschrijving: 'Engels voor jongeren die nieuw zijn in Nederland. 18 lessen op Pre-A1, A1 en A2, met hulp in zes talen.', pad: '/isk', rechten, stijl: ['/css/isk.css'], scripts: [...ISK, '/js/isk-opslag.js', '/js/isk.js'], inhoud: h`<div class="breed"><div id="isk" lang="en"></div></div>` });
function iskDocent(rechten) {
  const bron = fs.readFileSync(path.join(instellingen.website, 'isk-docent.html'), 'utf8'), begin = bron.indexOf('</noscript>', bron.indexOf('<main')) + 11;
  return pagina({ titel: 'ISK English voor docenten | English Hub', beschrijving: 'Lesdoelen, transcripten, antwoorden, een digibord en printbladen bij ISK English.', pad: '/isk-docent', rechten, stijl: ['/css/isk.css', '/css/isk-docent.css'], scripts: [...ISK, '/js/qr.js', '/js/isk-bladen.js', '/js/isk-docent.js'],
    inhoud: h`<div class="breed">${new Stuk(bron.slice(begin, bron.indexOf('</main>')).replaceAll('href="isk.html"', 'href="/isk"'))}</div>` });
}
// Vocational English: ook dezelfde pagina's als op de openbare website.
const BEROEP = ['/js/hulp.js', '/js/isk-geluid.js', '/js/vocational-kern.js', '/js/vocational-delen.js'];
const beroep = (rechten) => pagina({ titel: 'Vocational English: Engels voor je profiel en stage | English Hub', beschrijving: 'Praktijklessen Engels voor het vmbo bij acht profielen, op A1, A2 en B1. Help een klant, maak een afspraak en lever iets af.', pad: '/vocational', rechten, stijl: ['/css/vocational.css'], scripts: [...BEROEP, '/js/vocational-opslag.js', '/js/vocational.js'], inhoud: h`<div class="breed"><div id="vocational"></div></div>` });
function beroepDocent(rechten) {
  const bron = fs.readFileSync(path.join(instellingen.website, 'vocational-docent.html'), 'utf8'), begin = bron.indexOf('</noscript>', bron.indexOf('<main')) + 11;
  return pagina({ titel: 'Vocational English voor docenten | English Hub', beschrijving: 'Lesplan, digibord, rolkaarten, antwoorden en een beoordeling bij de praktijklessen Engels voor het vmbo.', pad: '/vocational-docent', rechten, stijl: ['/css/vocational.css'], scripts: [...BEROEP, '/js/qr.js', '/js/vocational-docent.js'],
    inhoud: h`<div class="breed">${new Stuk(bron.slice(begin, bron.indexOf('</main>')).replaceAll('href="vocational.html"', 'href="/vocational"'))}</div>` });
}
const smal = (titel, inhoud) => h`<div class="breed smal"><h1>${titel}</h1>${inhoud}</div>`;


// ==================== EEN RIJ IN DE LIJST ====================

const typeNaam = (p) => Pakket.SOORTEN[p.soort];
const plaatje = (v, extra = '') => h`<img src="/voorbeeld/${v.id}" alt="${v.tekst}" width="${v.breed}" height="${v.hoog}" ${new Stuk(extra)}>`;
const bewaarknop = (item) => h`<button type="button" class="bewaar" data-bewaar="${item.slug}" data-titel="${item.naam}" aria-pressed="false" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4h11v16.5L12 16.2l-5.500 4.300z"/></svg><span class="verborgen">Bewaar ${item.naam} op dit apparaat</span></button>`;
// De naam van wat je kunt kopen: "docentpakket" bij een losse les, "lespakket" bij een compleet pakket
const extraNaam = (item) => (item.pakket ? 'lespakket' : 'docentpakket'), Hoofd = (t) => t.replace(/^./, (c) => c.toUpperCase());
// In de zip van een spreekopdracht zitten alleen kaarten. De docentaanwijzingen staan op het scherm.
const downloadnaam = (item) => (item.p.spreek ? 'Download alle kaarten' : `Download ${extraNaam(item)}`);
// Een streepje aan het begin van een woorddeel (-ful, -ing) mag niet los aan het eind van een regel staan
const heelWoord = (titel) => titel.replace(/(^|[\s(/])-(?=\p{L})/gu, '$1-\u2060');
const zichtbaar = (item) => item.bestanden.filter((b) => b.toegang !== 'intern');

// De twee acties naast een les. Een knop staat er alleen als er echt iets achter zit.
function acties(item, rechten) {
  if (item.concept) return [h`<span class="wlabel">Concept</span>`, item.p.luister && h`<a class="knop lijn" href="/voorvertoning/${item.id}/luisterles">${i('luisteren')}Open luisterles<span class="verborgen">: ${item.naam}</span></a>`].filter(Boolean);
  const adres = `/lesmateriaal/${item.slug}`, eigen = item.gratis ? null : T.beoordeel(rechten, item).mag ? item : T.besteVersie(rechten, item), betaald = item.teKoop || (!item.gratis && zichtbaar(item).some((b) => b.toegang !== 'gratis'));
  return [
    item.werkblad && h`<a class="knop zacht" href="${D.werkbladAdres(item)}" target="_blank" rel="noopener">${i('download')}Gratis werkblad<span class="verborgen"> van ${item.naam}, pdf, opent in een nieuw tabblad</span></a>`,
    item.gratis ? h`<a class="knop lijn" href="/download/${item.versie}/pakket.zip" download>${i('download')}Gratis ${item.pakket ? 'lespakket' : 'les'}<span class="verborgen">: ${item.naam}, alle bestanden in een zip</span></a>`
      : eigen ? h`<a class="knop lijn" href="${adres}#docentpakket">${i('vink')}Open ${extraNaam(item)}<span class="verborgen"> van ${item.naam}</span></a>`
        : betaald && h`<a class="knop lijn" href="${adres}#docentpakket">${i('slot')}${Hoofd(extraNaam(item))}<span class="verborgen"> van ${item.naam}, betaald</span></a>`,
  ].filter(Boolean);
}
// Een spreekopdracht heeft één knop, met daarnaast of hij gratis is
function spreekacties(item, rechten, adres) {
  const mag = !item.concept && Spreek.toegang(rechten, item), label = item.concept ? h`<span class="wlabel">Concept</span>` : mag.docent && !item.gratis ? h`<span class="wlabel toegang">${i('vink')}Je hebt toegang</span>` : item.werkblad ? h`<span class="wlabel gratis">Gratis</span>` : h`<span class="wlabel dicht">${i('slot')}Betaald</span>`;
  return [label, h`<a class="knop lijn" href="${adres}">Bekijk opdracht<span class="verborgen">: ${item.titel}</span></a>`];
}
// Hoe lang duurt het? Bij een spreekopdracht is het een richttijd, en een pakket heeft er meer.
const tijdVan = (item) => (item.p.spreek && item.p.duur ? `Ongeveer ${item.p.duur} minuten` : item.p.bevat.length && item.p.duur && C.bevat(item).some((x) => x.p.spreek) ? `Ongeveer ${item.p.duur} minuten per opdracht` : C.hoeLang(item.p));
const spreekvorm = (p) => p.werkvormen.find((w) => ['Gesprek', 'Kort vertellen'].includes(w));
// Bij PowerPoints zie je het aantal dia's, bij werkbladen het aantal pagina's
function omvang(item, plek) {
  const b = plek === '/powerpoints' ? zichtbaar(item).find((x) => x.soort === 'pptx') : plek === '/werkbladen' ? zichtbaar(item).find((x) => x.rol === 'werkblad-pdf') : null;
  return b?.dias ? tel(b.dias, 'dia', 'dia’s') : b?.paginas ? tel(b.paginas, 'pagina', 'pagina’s') : null;
}
// Eén les in de lijst. Wat we niet weten, zoals de lestijd, laten we gewoon weg.
function regel(item, rechten, { anders = [], leeg: onbekend = [], datum = false, bewaren = false, kop = 'h3', plek = null } = {}) {
  const { p } = item, adres = item.concept ? `/voorvertoning/${item.id}` : `/lesmateriaal/${item.slug}`, beeld = Beelden.van(item), s = p.spreek, feiten = [s ? p.onderwerpen[0] : h`<span lang="en">${C.lijstje(p.vaardigheden)}</span>`, C.niveauVan(p), C.voorWie(p), s && spreekvorm(p), p.luister && `Opname ${C.klok(p.luister.duur)}`, p.luister ? p.duur && `Les van ${p.duur} minuten` : tijdVan(item), omvang(item, plek), datum && `Toegevoegd op ${dag(item.sinds)}`].filter(Boolean);
  return h`<li class="wrij">
    <a class="wmini${s && ' wnummer'}" href="${adres}" tabindex="-1" aria-hidden="true">${s ? s.nummer : beeld.foto ? h`<img src="${beeld.foto}" alt="" width="64" height="64" loading="lazy" decoding="async">` : i(beeld.icoon)}</a>
    <div class="wrijtekst">${new Stuk(`<${kop}>`)}<a href="${adres}" lang="${item.taal}">${s && h`<span class="verborgen">Opdracht ${s.nummer}: </span>`}${heelWoord(item.titel)}</a>${new Stuk(`</${kop}>`)}
      ${(p.luister || s) && p.doelen[0] && h`<p>${p.doelen[0]}</p>`}<p class="wmeta">${feiten.map((f) => h`<span>${f}</span>`)}</p>
      ${anders.length > 0 && h`<p class="wanders">Let op: ${C.lijstje(anders)}.</p>`}${onbekend.length > 0 && h`<p class="wanders zacht">Niet bekend bij deze les: ${C.lijstje(onbekend)}.</p>`}</div>
    <div class="wacties">${s ? spreekacties(item, rechten, adres) : acties(item, rechten)}${bewaren && bewaarknop(item)}</div>
  </li>`;
}
const rijtje = (regels) => h`<ul class="wrijen">${regels}</ul>`;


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
  const gekozen = w.uitgelicht.map((id) => alle.find((x) => x.id === id)).filter(Boolean), etalage = (gekozen.length ? gekozen : gratis)[0] ?? alle.find((x) => x.voorbeelden.length);
  const recent = nieuwste(alle, gratis), staand = etalage?.voorbeelden.find((v) => v.hoog > v.breed), liggend = etalage?.voorbeelden.filter((v) => v.breed > v.hoog) ?? [];
  const waar = (test) => (los.some(test) ? '/lesmateriaal' : pakketten.some(test) ? '/lespakketten' : null), vaardig = vaardigheden(alle), isk = waar((x) => x.p.schoolsoorten.includes('isk')), thema = waar((x) => x.p.themas.includes('burgerschap'));
  return pagina({ titel: `English Hub: ${SLOGAN}`, pad: '/', rechten, plaat: etalage?.voorbeelden[0] && `/voorbeeld/${etalage.voorbeelden[0].id}`, klas: 'whome', inhoud: h`
    <section class="wheld donker"><div class="breed">
      <div class="wheldtekst">
        <h1 lang="en">${SLOGAN}</h1>
        <p class="wintro">${INTRO}</p>
        ${zoekveld()}
        ${voorbeelden.length > 0 && h`<p class="wprobeer"><span>Probeer:</span> ${voorbeelden.map((v) => h`<a href="/lesmateriaal?zoek=${encodeURIComponent(v)}">${v}</a> `)}</p>`}
        ${C.metGratis().length > 0 && h`<p><a class="knop lijn" href="/gratis">Bekijk gratis lesmateriaal</a></p>`}
      </div>
      ${etalage && h`<a class="wetalage" href="/lesmateriaal/${etalage.slug}" aria-label="Bekijk ${etalage.naam}">
        ${liggend[0] && h`<span class="wblad dia">${plaatje(liggend[0])}</span>`}${staand && h`<span class="wblad vel">${plaatje(staand)}</span>`}
        <span class="wonder"><span lang="${etalage.taal}">${etalage.titel}</span><span>${[typeNaam(etalage.p), C.voorWie(etalage.p) || C.niveauVan(etalage.p)].join(', ')}</span></span>
      </a>`}
    </div></section>
    <section class="breed wsectie wingangen" aria-label="Kies wat je zoekt">
      ${los.length > 0 && h`<div class="wingang"><h2><a href="/lesmateriaal">${i('werkblad')}<span>Lesmateriaal</span></a></h2><p>${Zoeken.PLEKKEN['/lesmateriaal'].uitleg}</p>
        <ul class="wkeuzes">${vaardigheden(los, ['Grammar', 'Reading', 'Writing', 'Listening', 'Speaking']).slice(0, 5).map(([v]) => h`<li><a href="${filterAdres('/lesmateriaal', 'vaardigheid', v)}"><span lang="en">${v}</span></a></li>`)}${isHoog() && h`<li><a href="/c1-c2"><span>C1 &amp; C2</span></a></li>`}</ul></div>`}
      ${pakketten.length > 0 && h`<div class="wingang"><h2><a href="/lespakketten">${i('planner')}<span>Lespakketten</span></a></h2><p>${Zoeken.PLEKKEN['/lespakketten'].uitleg}</p>
        <ul class="wkeuzes"><li><a href="/lespakketten"><span>Bekijk de lespakketten</span></a></li></ul></div>`}
      ${Generator.aanwezig && h`<div class="wingang klein"><h2><a href="/grammaticagenerator">${i('generator')}<span>Grammaticagenerator</span></a></h2><p>Maak een eigen oefenblad met antwoordblad. Jij kiest het onderwerp, het niveau en het thema.</p><p class="zacht">Hoort bij het maandabonnement. Bekijken mag altijd.</p></div>`}
      <div class="wingang klein"><h2><a href="/grade-studio">${i('voortgang')}<span>Grade Studio</span></a></h2><p>Reken punten om naar een cijfer. Zonder account en zonder namen van leerlingen.</p><p class="zacht">Gratis.</p></div>
    </section>
    ${gratis.length > 0 && h`<section class="breed wsectie"><div class="wkop"><h2>${gratis.every((x) => x.pakket) ? 'Gratis lespakketten' : 'Helemaal gratis'}</h2><p>Met alles wat erbij hoort. Je hoeft niets in te vullen.</p></div>${rijtje(gratis.slice(0, 6).map((x) => regel(x, rechten)))}</section>`}
    ${recent.length > 0 && h`<section class="breed wsectie"><div class="wkop"><h2>Nieuw in de bibliotheek</h2><a class="link" href="/lesmateriaal">Bekijk al het lesmateriaal ${i('pijl')}</a></div>${rijtje(recent.map((x) => regel(x, rechten, { datum: true })))}</section>`}
    ${vaardig.length > 0 && h`<section class="breed wsectie"><h2>Zoek op vaardigheid of doelgroep</h2><ul class="wvaardig">${vaardig.map(([v]) => h`<li><a href="${filterAdres(los.some((x) => x.p.vaardigheden.includes(v)) ? '/lesmateriaal' : '/lespakketten', 'vaardigheid', v)}"><span lang="en">${v}</span></a></li>`)}${thema && h`<li><a href="${thema}?thema=burgerschap"><span>Burgerschap</span></a></li>`}${isk && h`<li><a href="${isk}?schoolsoort=isk"><span>ISK</span></a></li>`}</ul></section>`}
    <section class="wband"><div class="breed wsectie"><h2>Zo werkt het</h2><ol class="wstappen">
      <li><h3>Zoek</h3><p>Typ wat je nodig hebt, bijvoorbeeld het onderwerp en het niveau.</p></li>
      <li><h3>Bekijk</h3><p>Je ziet het leerdoel en echte bladzijden uit het materiaal.</p></li>
      <li><h3>Download</h3><p>Je krijgt de bestanden meteen. Aanpassen voor je eigen klas mag.</p></li>
    </ol></div></section>
    <section class="breed wsectie"><div class="wkop"><h2>Meer dan het gratis werkblad?</h2><p>Kies zelf: één keer betalen, of toegang tot alles.</p></div>${opties({ item: null, rechten })}</section>` });
}


// ==================== DE BIBLIOTHEEK ====================

const PER = 24;
// Per examen: wat vraagt het, en welke lessen hebben we? Alles over de lessen komt uit de lessen zelf.
const EXAMEN = {
  '/c1-c2/c1-advanced': ['C1 Advanced', 'Voor leerlingen die op niveau C1 lezen en schrijven.', ['Use of English, deel 4: je herschrijft een zin met drie tot zes woorden. Het sleutelwoord blijft hetzelfde.', 'Writing, deel 1: een essay van 220 tot 260 woorden, waarin je een keuze maakt en die uitlegt.']],
  '/c1-c2/c2-proficiency': ['C2 Proficiency', 'Ook bekend als CPE. Voor leerlingen op het hoogste niveau.', ['Use of English, deel 4: je herschrijft een zin met drie tot acht woorden. Het sleutelwoord blijft hetzelfde.', 'Writing, deel 1: een essay van 240 tot 280 woorden over twee korte teksten. Je vat samen, je beoordeelt en je geeft je eigen mening.']],
};
function examenblok(plek) {
  const [naam, voor, eisen] = EXAMEN[plek] ?? [], lessen = naam ? Zoeken.opPlek(plek).filter((x) => x.p.examen === naam).sort((a, b) => a.p.vaardigheden[0].localeCompare(b.p.vaardigheden[0])) : [];
  if (!lessen.length) return null;
  return h`<section class="kaart wexamen" aria-labelledby="k-examen"><h2 id="k-examen">Dit oefen je voor <span lang="en">${naam}</span></h2><p>${voor}</p><ul class="punten">${eisen.map((e) => h`<li>${e}</li>`)}</ul>
    <div class="wtabelvak" tabindex="0" role="region" aria-label="Lessen voor ${naam}"><table class="wtabel"><thead><tr><th scope="col">Les</th><th scope="col">Vaardigheid</th><th scope="col">Soort vraag</th><th scope="col">Doel</th><th scope="col">Lestijd</th></tr></thead><tbody>${lessen.map((x) => h`<tr><th scope="row"><a href="/lesmateriaal/${x.slug}" lang="${x.taal}">${x.titel}</a></th><td lang="en">${C.lijstje(x.p.vaardigheden)}</td><td>${x.p.onderdeel || 'Niet ingevuld'}</td><td>${x.p.doelen[0]}</td><td>${C.hoeLang(x.p) || 'Zelf te kiezen'}</td></tr>`)}</tbody></table></div>
    <p class="zacht">Dit is oefenmateriaal dat English Hub zelf heeft gemaakt, in Brits Engels. Het hoort niet bij Cambridge en is geen officieel examen.</p></section>`;
}
// ---------- De filters ----------

// Rechts van de tabs staan twee knoppen: ERK-niveau en Meer filters. Op een telefoon is dat samen één knop met één scherm.
// Aantallen staan alleen in de tabs. Een keuze die nu niets oplevert, kun je niet kiezen.
const MEER = ['leerjaar', 'schoolsoort', 'duur', 'werkblad', 'type'], NAAM_MEER = { schoolsoort: 'Leerweg', duur: 'Lestijd' };
const ONBEKEND = { leerjaar: 'Het leerjaar is nog bij geen enkele les ingevuld.', schoolsoort: 'De leerweg is nog bij geen enkele les ingevuld.', duur: 'De lestijd is nog bij geen enkele les ingevuld.' };
function keuzelijst(f, vraag, naam = f.naam) {
  const gekozen = vraag.filters[f.sleutel], keuze = (k) => h`<label class="wkeuze${!k.aantal && !k.aan ? ' uit' : ''}"><input type="${f.een ? 'radio' : 'checkbox'}" form="zoekform" name="${f.sleutel}" value="${k.w}" id="f-${f.sleutel}-${C.alsSlug(k.w)}"${k.aan && h` checked`}${!k.aantal && !k.aan && h` disabled`}><span>${k.naam}</span></label>`;
  return h`<fieldset class="wgroep"><legend${f.sleutel === 'erk' && h` class="verborgen"`}>${naam}</legend>${f.een && h`<label class="wkeuze"><input type="radio" form="zoekform" name="${f.sleutel}" value="" id="f-${f.sleutel}-alles"${!gekozen && h` checked`}><span>Maakt niet uit</span></label>`}${f.keuzes.map(keuze)}</fieldset>`;
}
function filters(vraag, uit, plek) {
  const van = (k) => uit.facetten.find((f) => f.sleutel === k), erk = van('erk'), n = (vraag.filters.erk ?? []).length, meer = MEER.filter((k) => vraag.filters[k]).length + (vraag.sorteer !== Zoeken.gewoon(vraag) ? 1 : 0), aan = (x) => x > 0 && h`<span class="wstip"><span class="verborgen">, ${x} gekozen</span></span>`;
  return h`<div class="wkiezers">
          <button type="button" class="knop lijn openfilters" aria-expanded="false" aria-controls="filters">${i('filter')}Filters${aan(n + meer)}</button>
          <div id="filters" class="wfilters">
            <div class="wfilterkop"><h2>Filters</h2><button type="button" class="sluitfilters">${i('sluit')}<span class="verborgen">Sluit de filters</span></button></div>
            <div class="wfilterlijst">
              ${erk && h`<details class="wpaneel" data-facet="erk"><summary>ERK-niveau${aan(n)}</summary><div class="wpaneelvak">${keuzelijst(erk, vraag)}${isHoog() && !plek.startsWith('/c1-c2') && h`<p><a class="link" href="/c1-c2">Naar de collectie C1 &amp; C2 ${i('pijl')}</a></p>`}</div></details>`}
              <details class="wpaneel" data-facet="meer"><summary>Meer filters${aan(meer)}</summary><div class="wpaneelvak">
                ${MEER.map((k) => { const f = van(k); return f ? keuzelijst(f, vraag, NAAM_MEER[k]) : ONBEKEND[k] && h`<div class="wgroep"><p class="wlegenda">${NAAM_MEER[k] ?? Zoeken.FILTERS[k].naam}</p><p class="zacht">${ONBEKEND[k]}</p></div>`; })}
                <fieldset class="wgroep"><legend>Sorteer op</legend>${Object.entries(Zoeken.SORTEER).filter(([k]) => (k !== 'beste' || vraag.tekst) && (k !== 'nummer' || Zoeken.inSpeaking(vraag.filters))).map(([k, naam]) => h`<label class="wkeuze"><input type="radio" form="zoekform" name="sorteer" value="${k}" id="s-${k}"${k === vraag.sorteer && h` checked`}><span>${naam}</span></label>`)}</fieldset>
              </div></details>
            </div>
            <div class="wfiltervoet"><button class="knop" type="submit" form="zoekform">Toon het lesmateriaal</button></div>
          </div>
        </div>`;
}

// ---------- De lijst ----------

function lijst(zoek, rechten, plek = '/lesmateriaal') {
  const vraag = Zoeken.leesVraag(zoek, plek), hier = Zoeken.PLEKKEN[plek], mag = (x) => T.beoordeel(rechten, x).mag, uit = Zoeken.zoek(vraag, mag), bladen = Math.max(1, Math.ceil(uit.totaal / PER)), blad = Math.min(Math.max(Number(zoek.get('blad')) || 1, 1), bladen);
  if (!uit.alles && plek.startsWith('/c1-c2')) return null;   // hier is nog niets: dan bestaat deze pagina niet
  if (vraag.tekst && !uit.gevonden && !zoek.has('blad') && !hier.intern) Zoeken.telMisser(vraag.tekst);
  const naamVan = (k, w) => Zoeken.FILTERS[k].keuzes(C.online())[w], keuzes = Object.entries(vraag.filters).flatMap(([k, waarden]) => waarden.map((w) => ({ k, naam: k === 'werkblad' ? 'Gratis werkblad' : naamVan(k, w), groep: Zoeken.FILTERS[k].naam, adres: Zoeken.alsAdres(vraag, { filters: { [k]: waarden.filter((x) => x !== w) } }) })));
  // Een gekozen vaardigheid zie je al aan de tab. Kiest iemand er twee, via een oude link, dan staan ze hier wel.
  const hierVaardig = vraag.filters.vaardigheid ?? [], opTab = hierVaardig.length === 1 && uit.tabs.some((x) => x.w === hierVaardig[0]), standaard = Zoeken.gewoon(vraag);
  const gekozen = [...(plek === '/gratis' ? [{ k: 'plek', naam: 'Alleen gratis', groep: 'Selectie', adres: Zoeken.alsAdres(vraag, { plek: '/lesmateriaal' }) }] : []), ...keuzes.filter((g) => !(g.k === 'vaardigheid' && opTab)), ...(vraag.sorteer !== standaard ? [{ k: 'sorteer', naam: Zoeken.SORTEER[vraag.sorteer], groep: 'Volgorde', adres: Zoeken.alsAdres(vraag, { sorteer: standaard }) }] : [])];
  const inVak = plek === lijstplek() && opTab && Object.hasOwn(VAKNAAM, hierVaardig[0]) ? hierVaardig[0] : null;
  const bladAdres = (n) => { const a = Zoeken.alsAdres(vraag); return n === 1 ? a : `${a}${a.includes('?') ? '&' : '?'}blad=${n}`; };
  const over = uit.totaal - uit.precies, deels = vraag.tekst && uit.totaal > 0 && over > 0 && (uit.precies ? 'Bovenaan staat wat precies past. Daaronder staat wat erop lijkt.' : 'Niets past precies. Dit lijkt erop.');
  // Zoek je bij het lesmateriaal, en past er ook een compleet pakket bij? Dan zeggen we dat in één regel.
  const inPakket = plek === lijstplek() && blad === 1 && (vraag.tekst || Object.keys(vraag.filters).length) ? Zoeken.zoek({ ...vraag, plek: '/lespakketten' }, mag).rijen.filter((x) => !x.anders.length && !x.leeg.length).slice(0, 3).map((x) => x.item) : [];
  const enige = keuzes.length === 1 ? keuzes[0] : null, titel = vraag.tekst ? `Zoeken: ${vraag.tekst}` : enige ? `${hier.naam}: ${enige.naam}` : hier.naam;
  // Alleen een gewone, bedoelde ingang mag in een zoekmachine: de lijst zelf, of de lijst met één vaardigheid of schoolsoort
  const enkel = !vraag.tekst && enige && ['vaardigheid', 'schoolsoort'].includes(enige.k) && uit.totaal > 0 && !zoek.has('sorteer');
  const wat = { '/lesmateriaal': 'Lesmateriaal Engels', '/gratis': 'Gratis lesmateriaal Engels', '/lespakketten': 'Complete lespakketten Engels', '/powerpoints': 'PowerPoints voor de les Engels', '/werkbladen': 'Werkbladen Engels om te printen', '/c1-c2': 'Oefenmateriaal Engels op niveau C1 en C2', '/c1-c2/c1-advanced': 'Oefenmateriaal voor C1 Advanced', '/c1-c2/c2-proficiency': 'Oefenmateriaal voor C2 Proficiency (CPE)' }[plek];
  const bij = [...(isHoog() && ['/lesmateriaal', '/gratis'].includes(plek) ? [['/c1-c2', h`Collectie C1 &amp; C2`]] : []), ...(plek.startsWith('/c1-c2') ? ['/c1-c2', '/c1-c2/c1-advanced', '/c1-c2/c2-proficiency'].filter((p) => p !== plek && Zoeken.opPlek(p).length).map((p) => [p, Zoeken.PLEKKEN[p].naam]) : [])];
  return pagina({ titel: `${titel} | English Hub`, beschrijving: `${wat}${enkel ? `: ${enige.naam}` : ''}. ${hier.uitleg ?? 'Bekijk echte bladzijden en download wat je nodig hebt.'}`, pad: !zoek.size ? plek : Zoeken.alsAdres(vraag), noindex: hier.intern || (Boolean(zoek.size) && !(enkel && blad === 1)), rechten, klas: 'wlijst', actief: inVak ? bijVak(inVak) : null, inhoud: h`
    <div class="breed">
      ${hier.intern && h`<p class="melding wproefdruk"><span><strong>Voorbeeldweergave.</strong> Hier tellen je concepten mee. Alleen jij ziet deze lijst.</span> <a href="/lesmateriaal">Bekijk wat bezoekers zien</a></p>`}
      <div class="wlijstkop"><h1>${inVak ? VAKNAAM[inVak] : hier.naam}</h1><p class="wleus" lang="en">${SLOGAN}</p><p class="wbij">${bij.map(([naar, naam]) => h`<a href="${naar}">${naam}</a> `)}<a href="/bewaard" id="bewaardlink" hidden></a></p></div>
      <form id="zoekform" class="wzoek" action="${plek}" method="get" role="search">
        <label class="verborgen" for="zoek">Zoek in ${hier.naam}</label>${i('zoek')}
        <input id="zoek" name="zoek" type="search" value="${vraag.tekst}" maxlength="120" placeholder="${PLAATS}" autocomplete="off" enterkeyhint="search">
        <button class="knop" type="submit">Zoek</button>
      </form>
      <div id="resultaat">
        <div class="wbalk">
          <nav class="wtabs" aria-label="Vaardigheid"><ul>${uit.tabs.map((x) => { const aan = x.w ? opTab && x.w === hierVaardig[0] : !hierVaardig.length, naam = h`<span${x.w && h` lang="en"`}>${x.naam}</span> <span class="waantal">${x.aantal}</span>`; return h`<li>${x.aantal || aan ? h`<a href="${Zoeken.alsAdres(vraag, { filters: x.filters })}"${aan && h` aria-current="true"`}>${naam}</a>` : h`<span class="wuit">${naam}</span>`}</li>`; })}</ul></nav>
          ${filters(vraag, uit, plek)}
        </div>
        ${uit.vormen && h`<nav class="wvormen" aria-label="Soort spreekopdracht"><ul>${uit.vormen.map((x) => { const kies = vraag.filters.werkvorm ?? [], aan = x.w ? kies.length === 1 && kies[0] === x.w : !kies.length, naam = h`${x.naam} <span class="waantal">${x.aantal}</span>`; return h`<li>${x.aantal || aan ? h`<a href="${Zoeken.alsAdres(vraag, { filters: { werkvorm: x.w ? [x.w] : [] } })}"${aan && h` aria-current="true"`}>${naam}</a>` : h`<span class="wuit">${naam}</span>`}</li>`; })}</ul></nav>`}
        ${hierVaardig.length > 0 && h`${hierVaardig.map((v) => h`<input type="hidden" form="zoekform" name="vaardigheid" value="${v}">`)}`}${keuzes.filter((g) => !['vaardigheid', 'erk', ...MEER].includes(g.k)).map((g) => vraag.filters[g.k].map((w) => h`<input type="hidden" form="zoekform" name="${g.k}" value="${w}">`))}
        <section class="wuitslag" aria-label="Resultaten">
          <p class="verborgen wgevonden" role="status">${uit.totaal ? tel(uit.totaal, 'resultaat', 'resultaten') : 'Geen lesmateriaal gevonden'}</p>
          ${gekozen.length > 0 && h`<ul class="wgekozen" aria-label="Gekozen filters">${gekozen.map((g) => h`<li><a href="${g.adres}"><span class="verborgen">Haal weg: ${g.groep}, </span>${g.naam}${i('sluit')}</a></li>`)}<li><a class="wis" href="${Zoeken.alsAdres({ plek: plek === '/gratis' ? '/lesmateriaal' : plek, tekst: vraag.tekst, filters: hierVaardig.length ? { vaardigheid: hierVaardig } : {}, sorteer: standaard })}">Wis alle filters</a></li></ul>`}
          ${deels && h`<p class="wdeels">${deels}</p>`}
          ${inPakket.length > 0 && h`<p class="wdeels">Ook in ${inPakket.length === 1 ? 'dit lespakket' : 'deze lespakketten'}: ${inPakket.map((x, n) => h`${n > 0 && ', '}<a href="/lesmateriaal/${x.slug}" lang="${x.taal}">${x.titel}</a>`)}</p>`}
          ${uit.totaal ? rijtje(uit.rijen.slice((blad - 1) * PER, blad * PER).map((x) => regel(x.item, rechten, { anders: x.anders, leeg: x.leeg, kop: 'h2', plek }))) : leeg(vraag, uit)}
          ${bladen > 1 && h`<nav class="wbladen" aria-label="Meer resultaten">${blad > 1 && h`<a class="knop lijn" href="${bladAdres(blad - 1)}">Vorige</a>`}<span>Bladzijde ${blad} van ${bladen}</span>${blad < bladen && h`<a class="knop lijn" href="${bladAdres(blad + 1)}">Volgende</a>`}</nav>`}
        </section>
        ${!vraag.tekst && !gekozen.length && blad === 1 && examenblok(plek)}
      </div>
    </div>` });
}
function leeg(vraag, uit) {
  return h`<div class="wleeg"><h2>Hier hebben we nog niets voor</h2>
    ${uit.ruimer.length ? h`<p>Verander één ding. Dan zie je wel iets:</p><ul>${uit.ruimer.slice(0, 4).map((r) => h`<li><a href="${r.adres}">Zonder “${r.wat}”</a></li>`)}</ul>` : h`<p>Probeer een ander woord, bijvoorbeeld het onderwerp in het Engels of het Nederlands.</p>${Zoeken.voorbeelden().length > 0 && h`<p class="wprobeer"><span>Dit werkt wel:</span> ${Zoeken.voorbeelden().map((v) => h`<a href="/lesmateriaal?zoek=${encodeURIComponent(v)}">${v}</a> `)}</p>`}`}
    <p><a class="link" href="/lesmateriaal">Bekijk al het lesmateriaal ${i('pijl')}</a></p></div>`;
}

// ==================== DE LESPAGINA ====================

const SOORTNAAM = { pdf: 'pdf', docx: 'Word', pptx: 'PowerPoint', mp3: 'audio', png: 'afbeelding', jpg: 'afbeelding' };
const maatVan = (b) => [SOORTNAAM[b.soort], b.paginas && tel(b.paginas, 'pagina', 'pagina’s'), b.dias && tel(b.dias, 'dia', 'dia’s'), C.mb(b.grootte), b.bewerkbaar ? 'aan te passen' : null].filter(Boolean).join(', ');
// Eén bestand in "Dit krijg je", met wat het voor deze bezoeker is: gratis, van jou, of betaald.
//   kan    mag deze bezoeker dit bestand downloaden?
//   dood   de voorvertoning in het beheer: dan werken de knoppen niet
// "dood" is de voorvertoning: de knoppen werken daar niet. Je ziet wel wie het bestand zou kunnen openen.
function bestandsregel(b, item, kan, dood = false) {
  const blad = item.open.some((x) => x.id === b.id), vrij = blad || (b.soort === 'mp3' && b.toegang === 'gratis'), adres = blad ? D.werkbladAdres(item, b) : `/download/${item.versie}/${b.id}`;
  return h`<li><div><p class="bnaam">${b.wat || b.naam}</p><p class="bmaat">${maatVan(b)}</p>${b.voorbeeld && h`<p><a class="link" href="/voorbeeld/${b.voorbeeld.id}" data-groot="${b.voorbeeld.tekst}">Bekijk een voorbeeld<span class="verborgen"> van ${b.wat}</span></a></p>`}</div>${
    dood && kan && !vrij ? h`<span class="wlabel toegang">${i('vink')}Kan dit downloaden</span>`
      : dood || !(vrij || kan) ? h`<span class="wlabel${vrij ? ' gratis' : ' dicht'}">${!vrij && i('slot')}${vrij ? 'Gratis' : b.toegang === 'abonnement' ? 'Alleen met abonnement' : `In het ${extraNaam(item)}`}</span>`
      : vrij && !blad ? h`<a class="knop zacht" href="${adres}" download aria-label="Download gratis: ${b.wat}, ${SOORTNAAM[b.soort]}">${i('download')}Download gratis</a>`
      : vrij ? h`<a class="knop zacht" href="${adres}" target="_blank" rel="noopener">${i('download')}Open gratis<span class="verborgen">: ${b.wat}, ${SOORTNAAM[b.soort]}, opent in een nieuw tabblad</span></a>`
        : h`<a class="knop lijn" href="${adres}" download aria-label="Download ${b.wat}, ${SOORTNAAM[b.soort]}">${i('download')}Download</a>`}</li>`;
}
// Eén keer betalen en het abonnement staan altijd gelijk naast elkaar. Er is nooit iets vooraf gekozen.
const EENMALIG = ['Opnieuw downloaden wanneer je wilt', 'Er volgt nooit vanzelf een nieuwe betaling'];
const ABONNEMENT = () => ['Alle lessen en lespakketten, ook nieuwe', ...Generator.regels(), 'Wordt elke maand vanzelf verlengd', 'Elke dag online op te zeggen'];
const abonnementkaart = (rechten, naar, kop = 'h3') => { const maand = Instel.prijs('maand'), { open } = Betalen.verkoop(); return h`<section class="wprijs">${new Stuk(`<${kop}>`)}Maandabonnement${new Stuk(`</${kop}>`)}<p class="wbedrag">${euro(maand)} <span>per maand</span></p><ul class="punten">${ABONNEMENT().map((r) => h`<li>${r}</li>`)}</ul>
      ${rechten?.abonnement ? h`<p class="wlabel toegang">${i('vink')}Je hebt dit abonnement</p>` : open ? h`<a class="knop" href="${naar}">Neem het abonnement voor ${euro(maand)} per maand</a>` : h`<p class="zacht">Online kopen kan op dit moment niet.</p>`}</section>`; };
// Zonder les: op de homepage en de prijspagina. Dan laten we beide prijzen zien, met een link naar de lijst.
const eenmalig = () => h`<ul class="wtweeprijs">${[['les', 'Docentpakket bij een les', '/lesmateriaal', C.lessen()], ['los', 'Compleet lespakket', '/lespakketten', C.pakketten()]].filter(([, , , er]) => er.length).map(([soort, naam, plek]) => h`<li><span>${naam}</span> <strong>${euro(Instel.prijs(soort))}</strong> <a href="${plek}?toegang=los">${soort === 'les' ? 'Kies een les' : 'Kies een lespakket'}</a></li>`)}</ul>`;
function opties({ item, rechten, compact = false }) {
  const { open, waarom } = Betalen.verkoop();
  if (!open && compact) return h`<p class="melding">Online kopen kan op dit moment niet. ${instellingen.proef ? waarom : 'Het gratis lesmateriaal kun je gewoon openen.'}</p>`;
  if (!item) return h`<div class="wopties"><section class="wprijs"><h3>Eén keer betalen</h3>${eenmalig()}<ul class="punten"><li>Je ziet vooraf precies welke bestanden je krijgt</li>${EENMALIG.map((r) => h`<li>${r}</li>`)}</ul></section>${abonnementkaart(rechten, '/afrekenen?soort=maand')}</div>`;
  const naam = item.pakket ? 'dit lespakket' : 'dit docentpakket';
  return h`<div class="wopties${compact ? ' compact' : ''}">
    ${item.teKoop && h`<section class="wprijs"><h3>${Hoofd(naam)}</h3><p class="wbedrag">${euro(item.prijs)} <span>eenmalig</span></p><ul class="punten">${EENMALIG.map((r) => h`<li>${r}</li>`)}</ul>
      <a class="knop" href="/afrekenen?soort=los&amp;les=${item.slug}">Koop ${naam} voor ${euro(item.prijs)}</a></section>`}
    ${abonnementkaart(rechten, `/afrekenen?soort=maand&les=${item.slug}`)}
  </div>`;
}
// Wat heeft deze bezoeker al uit dit pakket? Dat zeggen we voordat iemand betaalt.
const alInBezit = (item, rechten) => C.bevat(item).filter((x) => rechten.los.has(x.versie) || C.opId(x.id)?.gratis);
const alTekst = (item, rechten) => { const al = alInBezit(item, rechten); return al.length > 0 && h`<p class="melding">Je hebt al toegang tot ${C.lijstje(al.map((x) => x.naam))}. ${al.length === 1 ? 'Die les zit' : 'Die lessen zitten'} ook in dit pakket.</p>`; };

// Welke andere lessen lijken hierop? Eerst hetzelfde taalonderdeel of thema, dan dezelfde klas, dan dezelfde vaardigheid.
function lijktOp(item) {
  const { p } = item, deelt = (a, b) => a.filter((v) => b.includes(v)).length;
  // Bij een spreekopdracht zijn dit de opdrachten die erna komen. Het pakket zelf staat al op de pagina, en andersom.
  const na = (x) => (p.spreek && x.p.spreek ? (x.p.spreek.nummer - p.spreek.nummer + 1000) % 1000 : 0), alGenoemd = (x) => (p.spreek && x.p.bevat.includes(item.versie)) || (x.p.spreek && p.bevat.includes(x.versie));
  const rest = C.online().filter((x) => x.id !== item.id && !alGenoemd(x)).map((x) => {
    const over = (p.taalonderdeel && x.p.taalonderdeel === p.taalonderdeel ? 1 : 0) + deelt(x.p.onderwerpen, p.onderwerpen), klas = deelt(x.p.schoolsoorten, p.schoolsoorten) > 0 && (deelt(x.p.leerjaren, p.leerjaren) > 0 || !x.p.leerjaren.length || !p.leerjaren.length);
    return { x, over, klas, n: over * 6 + (klas ? 5 : 0) + deelt(x.p.vaardigheden, p.vaardigheden) * 3 + deelt(x.p.erk, p.erk) * 2 + deelt(x.p.schoolsoorten, p.schoolsoorten) };
  }).sort((a, b) => b.n - a.n || na(a.x) - na(b.x)), over = rest.filter((r) => r.over), klas = rest.filter((r) => r.klas);
  // De kop zegt alleen wat echt klopt
  const [kop, lijst_] = item.pakket && klas.length ? ['Past ook bij deze klas', klas] : over.length ? ['Meer over dit onderwerp', over] : klas.length ? ['Past ook bij deze klas', klas] : ['Meer lesmateriaal', rest];
  return { kop, lessen: lijst_.slice(0, 3).map((r) => r.x) };
}
const kern = (naam, waarde, taal = null) => waarde && h`<div><dt>${naam}</dt><dd${taal && h` lang="${taal}"`}>${waarde}</dd></div>`;

// Naast de les staan hooguit twee kaarten: het gratis werkblad, en wat je kunt kopen. Op een telefoon staan ze meteen onder de titel.
function gratisKaart(item, wat) {
  if (item.p.spreek || (!item.werkblad && !item.gratis)) return false;   // een spreekopdracht heeft een eigen kaart
  const b = item.werkblad, rest = item.open.filter((x) => x.id !== b?.id);
  return h`<section class="kaart wdownload" aria-labelledby="k-gratis"><h2 id="k-gratis">${item.gratis ? `${wat.Deze} is gratis` : 'Gratis werkblad'}</h2>
      ${b && h`<a class="knop" href="${D.werkbladAdres(item)}" target="_blank" rel="noopener">${i('download')}Open het werkblad<span class="verborgen">, pdf, opent in een nieuw tabblad</span></a><p class="zacht">${maatVan(b)}. Om te lezen en te printen.</p>`}
      ${!item.gratis && rest.length > 0 && h`<ul class="wlos">${rest.map((x) => h`<li><a class="link" href="${D.werkbladAdres(item, x)}" target="_blank" rel="noopener">${x.wat || x.naam}<span class="verborgen">, pdf, opent in een nieuw tabblad</span></a></li>`)}</ul>`}
      <p class="zacht">Zonder account en zonder e-mailadres.${b && ` In ${rest.length && !item.gratis ? 'deze bestanden' : 'dit werkblad'} staan geen antwoorden.`} Iedereen kan het openen, dus ook leerlingen.</p></section>`;
}
// Een luisterles op het scherm. De knop staat er alleen als deze bezoeker de opname mag horen.
function luisterKaart(item, rechten) {
  if (!item.p.luister) return false;
  const op = Luister.vind(rechten, item.slug, 'opname'), docent = Luister.vind(rechten, item.slug, 'docent'), naar = (x) => `/luisterles/${x.item.versie === item.versie ? item.slug : x.item.versie}`;
  if (!op && !docent) return false;
  return h`<section class="kaart wdownload" aria-labelledby="k-luister"><h2 id="k-luister">Luisterles op het scherm</h2>
      ${op && h`<a class="knop" href="${naar(op)}">${i('luisteren')}Open de luisterles</a><p class="zacht">Met de opname, de vragen en terugluisteren per vraag. Zonder antwoorden.</p>`}
      ${docent && h`<a class="knop lijn" href="${naar(docent)}/docent">${i('uitleg')}Open het docentgedeelte</a><p class="zacht">Antwoorden met uitleg, tips en de luistertekst</p>`}</section>`;
}
// Een spreekopdracht: printen, de twee kaarten en het docentdeel. Er staat alleen een knop bij wat deze bezoeker mag openen.
function spreekKaart(item, rechten, proefdruk) {
  if (!item.p.spreek) return false;
  const vrij = Boolean(item.werkblad), vind = (wat) => (proefdruk ? vrij && wat !== 'docent' && { item } : Spreek.vind(rechten, item.slug, wat)), adres = (x, staart) => `/spreekles/${x.item.versie === item.versie ? item.slug : x.item.versie}/${staart}`;
  const print = vind('print'), rollen = ['a', 'b'].map((l) => [l, vind(`rol-${l}`)]).filter(([, x]) => x), docent = vind('docent');
  if (!print && !rollen.length && !docent) return false;
  return h`<section class="kaart wdownload" id="opdracht" aria-labelledby="k-spreek">${vrij && h`<p><span class="wlabel gratis">Gratis</span></p>`}<h2 id="k-spreek">De opdracht openen</h2>
      ${print && h`<a class="knop" href="${adres(print, 'print.pdf')}" target="_blank" rel="noopener">${i('print')}Print voor twee<span class="verborgen"> (pdf, opent in een nieuw tabblad)</span></a><p class="zacht">${Spreek.PRINTREGEL}</p>`}
      ${rollen.length > 0 && h`<div class="wrollen">${rollen.map(([l, x]) => h`<a class="knop lijn" href="${adres(x, `rol-${l}`)}" target="_blank" rel="noopener"><b>Rol ${l.toUpperCase()}</b><span>${Spreek.kaart(x.item, `rol-${l}`)?.rol.rolnaam}</span><span class="verborgen"> (opent in een nieuw tabblad)</span></a>`)}</div><p class="zacht">Elke rol heeft een eigen pagina. Die is ook goed te lezen op een telefoon.</p>`}
      ${docent && h`<a class="knop lijn" href="${adres(docent, 'docent')}">${i('uitleg')}Voor de docent</a><p class="zacht">Lesaanpak, hulp, extra uitdaging, controlepunten en een tweede ronde</p>`}
      ${vrij && h`<p class="zacht">Zonder account en zonder e-mailadres. Op de kaarten staan geen antwoorden. Iedereen kan ze openen, dus ook leerlingen.</p>`}</section>`;
}
// Het begin van de lespagina bij een spreekopdracht. De situatie staat op de kaart, dus die ziet alleen wie de kaart mag openen.
function spreekUitleg(item, rechten, proefdruk) {
  const s = item.p.spreek, x = proefdruk ? { item } : Spreek.vind(rechten, item.slug, 'rol-a') ?? Spreek.vind(rechten, item.slug, 'rol-b'), situatie = x && Spreek.kaart(x.item, 'rol-a')?.situatie;
  return h`${situatie && h`<section aria-labelledby="k-situatie"><h2 id="k-situatie">De situatie</h2><p>${situatie}</p></section>`}
          <section aria-labelledby="k-zo"><h2 id="k-zo">Zo werkt het</h2><p>Leerlingen werken in tweetallen. Ieder heeft een eigen kaart met andere informatie. De hele activiteit duurt ongeveer ${item.p.duur} minuten.</p><p>${Spreek.wieBegint(s)}</p></section>`;
}
const DOCENTDEEL = 'Docentaanwijzingen op het scherm: lesaanpak, hulp voor basis, extra uitdaging voor kader, controlepunten en een tweede ronde';
function docentKaart(item, rechten, { proefdruk, wat, toegang, eigen }) {
  const betaald = zichtbaar(item).filter((b) => b.toegang !== 'gratis'), naam = Hoofd(extraNaam(item)), inPakket = C.bevat(item);
  if (!item.gratis && !eigen && !betaald.length && !inPakket.length && !item.p.spreek) return false;
  if (eigen) {
    const inKoop = (b) => !proefdruk?.koper || b.toegang !== 'abonnement', v = proefdruk ? { bestanden: zichtbaar(eigen).filter(inKoop), leerling: false, docent: false, kan: (x, b) => inKoop(b) } : D.voorBezoeker(rechten, eigen), mist = item.gratis ? [] : zichtbaar(eigen).filter((b) => !v.kan(eigen, b));
    return h`<section class="kaart wdownload" id="docentpakket" aria-labelledby="dl-kop">
      ${!item.gratis && h`<p><span class="wlabel toegang">${i('vink')}Je hebt toegang</span></p>`}
      <h2 id="dl-kop">${item.gratis || item.p.spreek ? 'Alle bestanden' : naam}</h2>
      ${eigen !== item && h`<p class="zacht">Je hebt versie ${eigen.nummer} van ${wat.deze} gekocht. Die kun je hier downloaden.</p>`}
      ${toegang.reden === 'pakket' && h`<p class="zacht">Deze les zit in een lespakket dat je hebt gekocht.</p>`}
      <a class="knop${(item.gratis || item.p.spreek) && ' lijn'}" href="/download/${eigen.versie}/pakket.zip" download>${i('download')}${item.gratis && !item.p.spreek ? 'Download alles' : downloadnaam(eigen)}</a>
      <p class="zacht">${v.bestanden.length === 1 ? 'Het bestand' : `${v.bestanden.length} bestanden`} in één zip, ${C.mb(D.grootteVan(v.bestanden))}</p>
      ${v.leerling && !item.p.spreek && h`<a class="knop lijn" href="/download/${eigen.versie}/leerling.zip" download>${i('download')}Alleen leerlingmateriaal</a><p class="zacht">Zonder antwoorden en zonder notities voor de docent</p>`}
      ${v.docent && h`<a class="knop lijn" href="/download/${eigen.versie}/docent.zip" download>${i('download')}Alleen docentversie</a>`}
      ${eigen.p.oefening && h`<a class="knop lijn" href="/oefening/${eigen.versie}/${eigen.p.oefening.start}">${i('scherm')}Open oefening</a><p class="zacht">De oefeningen op het scherm, met uitleg en antwoorden</p>`}
      ${mist.length > 0 && h`<p class="melding">Niet in je aankoop: ${C.lijstje(mist.map((b) => b.wat || b.naam))}. Dat hoort bij het maandabonnement.</p>`}
      ${!item.gratis && h`<p class="zacht">Zit je op een gedeelde computer? <button type="button" class="tekstknop" data-vergeet>Toegang op dit apparaat beëindigen</button></p>`}
    </section>`;
  }
  return h`<section class="kaart wdownload" id="docentpakket" aria-labelledby="dl-kop"><h2 id="dl-kop">${naam}</h2>
      <p>${item.werkblad ? `Extra bij ${item.p.spreek ? 'de gratis opdracht' : 'het gratis werkblad'}` : 'Dit zit erin'}:</p><ul class="punten">${betaald.map((b) => h`<li>${b.wat || b.naam} (${SOORTNAAM[b.soort]})${b.toegang === 'abonnement' && ', alleen met het abonnement'}</li>`)}${item.p.oefening && h`<li>De oefening op het scherm, met uitleg en antwoorden</li>`}${item.p.spreek && h`<li>${DOCENTDEEL}</li>`}${item.p.luister && betaald.some((b) => b.rol === 'handleiding') && h`<li>Antwoorden met uitleg, tips en de luistertekst op het scherm</li>`}${inPakket.length > 0 && h`<li>${inPakket.every((x) => x.p.spreek) ? `${tel(inPakket.length, 'losse spreekopdracht', 'losse spreekopdrachten')}, met kaarten en docentaanwijzingen op het scherm` : `${tel(inPakket.length, 'losse les', 'losse lessen')} uit de bibliotheek`}</li>`}</ul>
      ${alTekst(item, rechten)}${opties({ item, rechten, compact: true })}
      <p class="zacht">Voor je eigen lessen: je mag het aanpassen en kopiëren voor je eigen klassen. Zet het niet openbaar op internet. <a href="/gebruiksvoorwaarden">Lees wat mag</a></p>
      <p class="wal">Al betaald? <a href="/al-betaald?les=${item.slug}">Ontvang een toegangslink</a></p></section>`;
}

// "proefdruk" is de voorvertoning in het beheer. Dan ziet de eigenaar de pagina zoals een bezoeker die nog niets kocht.
// Met "koper" ziet de eigenaar dezelfde pagina zoals iemand die deze les los heeft gekocht. Er wordt niets gekocht of vrijgegeven.
function les(item, rechten, proefdruk = null) {
  const { p } = item, wat = Pakket.woorden(p), koper = Boolean(proefdruk?.koper), toegang = proefdruk ? { mag: item.gratis || koper, reden: item.gratis ? 'gratis' : koper ? 'los' : 'betaald' } : T.beoordeel(rechten, item), eigen = toegang.mag ? item : T.besteVersie(rechten, item), zicht = zichtbaar(item), leerling = zicht.filter(D.isVeilig), docent = zicht.filter((b) => !D.isVeilig(b)), inPakket = C.bevat(item), spreekIn = inPakket.filter((x) => x.p.spreek), ookIn = C.ookIn(item), ander = lijktOp(item), { kan } = D.voorBezoeker(rechten, item);
  const lessen = [...new Set(p.fasen.map((f) => f.les))].sort((a, b) => a - b), voor = C.voorWie(p), rijVan = (b) => bestandsregel(b, item, proefdruk ? koper && b.toegang !== 'abonnement' : kan(item, b), Boolean(proefdruk)), kaarten = [!proefdruk && luisterKaart(item, rechten), spreekKaart(item, rechten, Boolean(proefdruk)), gratisKaart(item, wat), docentKaart(item, rechten, { proefdruk, wat, toegang, eigen })].filter(Boolean);
  return pagina({ titel: `${[item.naam, C.lijstje(p.vaardigheden)].join(': ')}${voor && `, ${voor}`} | English Hub`, beschrijving: p.samenvatting, pad: `/lesmateriaal/${item.slug}`, actief: item.pakket ? '/lespakketten' : Object.hasOwn(VAKNAAM, item.p.vaardigheden[0]) ? bijVak(item.p.vaardigheden[0]) : '/lesmateriaal', plaat: item.voorbeelden[0] && `/voorbeeld/${item.voorbeelden[0].id}`, rechten, noindex: Boolean(proefdruk), klas: 'wles', inhoud: h`
    ${proefdruk && h`<div class="breed"><p class="melding wproefdruk"><span><strong>Voorvertoning van versie ${item.nummer}.</strong> Alleen jij ziet deze pagina. ${!item.gratis && (koper ? 'Zo ziet iemand het die deze les heeft gekocht. ' : 'Zo ziet een bezoeker het die nog niets heeft gekocht. ')}De knoppen om te downloaden en te kopen staan hier uit.${p.luister && ' De luisterles zelf werkt wel al helemaal.'}${p.spreek && ' De kaarten zelf kun je wel openen.'}</span>${p.spreek && h` ${[['rol-a', 'Rol A'], ['rol-b', 'Rol B'], ['print.pdf', 'Printblad'], ['docent', 'Voor de docent']].map(([staart, naam]) => h`<a href="/voorvertoning/${item.id}/spreekles/${staart}">${naam}</a> `)}`} ${p.luister && h`<a href="/voorvertoning/${item.id}/luisterles">Open de luisterles</a> <a href="/voorvertoning/${item.id}/luisterles/docent">Open het docentgedeelte</a> `}${!item.gratis && h`<a href="/voorvertoning/${item.id}${koper ? '' : '?als=koper'}">${koper ? 'Bekijk als bezoeker' : 'Bekijk als koper'}</a> `}<a href="${proefdruk.terug}">Terug naar het beheer</a></p></div>`}
    <div class="breed">
      <p class="wterug"><a href="${wat.plek === '/lesmateriaal' ? lijstplek() : wat.plek}" data-terug>${i('terug')}<span>${wat.al}</span></a></p>
      ${toegang.mag && toegang.reden !== 'gratis' && h`<p class="melding goed gelukt" id="gelukt" role="status">${i('vink')}<span><strong>Je betaling is gelukt.</strong> Je kunt ${item.pakket ? 'dit lespakket' : 'het docentpakket'} nu downloaden. Je krijgt ook een bevestiging per mail.</span></p>`}
      <div class="wleskop"><div><h1 lang="${item.taal}">${heelWoord(item.titel)}</h1><p class="wintro">${p.samenvatting}</p></div>${bewaarknop(item)}</div>
      <dl class="wkern">
        ${item.pakket && kern('Soort', typeNaam(p))}${kern('Vaardigheid', C.lijstje(p.vaardigheden), 'en')}${kern('Voor', voor)}${kern('Niveau', C.niveauVan(p))}${p.luister ? h`${kern('Opname', `${C.klok(p.luister.duur)} minuten`)}${kern('Lestijd', C.hoeLang(p))}${kern('Accent', p.luister.accent)}` : p.spreek ? h`${kern('Thema', p.onderwerpen[0])}${kern('Werkvorm', `${spreekvorm(p)}, in tweetallen`)}${kern('Richttijd', `${p.duur} minuten`)}${kern('Opdracht', p.spreek.nummer)}` : kern('Tijd', tijdVan(item))}${kern('Examen', p.examen, 'en')}${kern('Onderdeel', p.onderdeel)}${kern('Taalonderdeel', p.taalonderdeel, 'en')}${kern('Tekstsoort', C.lijstje(p.tekstsoorten))}${kern('Soort tekst', p.genre, 'en')}${kern('Toon', p.register)}${kern('Schrijven voor', p.publiek)}${kern('Aantal woorden', p.woorden && `${p.woorden[0]} tot ${p.woorden[1]}`)}${kern('Punten', p.punten)}
      </dl>
      <div class="wtwee">
        ${kaarten.length > 0 && h`<aside class="wzij" aria-label="Werkblad en ${extraNaam(item)}"${proefdruk && h` inert`}>${kaarten}</aside>`}
        <div class="winhoud">
          ${item.voorbeelden.length > 0 && h`<section aria-labelledby="k-voorbeeld"><h2 id="k-voorbeeld">Bekijk het materiaal</h2><p class="zacht">Dit zijn echte bladzijden${item.voorbeelden.some((v) => v.breed > v.hoog) && ' en dia’s'} uit ${wat.deze}.</p><ul class="wvoorbeelden">${item.voorbeelden.map((v, n) => h`<li class="${v.breed > v.hoog ? 'liggend' : 'staand'}"><a href="/voorbeeld/${v.id}" data-groot="${v.tekst}">${plaatje(v, n ? 'loading="lazy" decoding="async"' : '')}<span>${v.tekst}</span></a></li>`)}</ul></section>`}
          ${p.spreek && spreekUitleg(item, rechten, Boolean(proefdruk))}
          ${spreekIn.length > 0 && h`<section aria-labelledby="k-opdrachten"><h2 id="k-opdrachten">${tel(spreekIn.length, 'opdracht', 'opdrachten')} in dit pakket</h2><p>${C.lijstje([[spreekIn.filter((x) => spreekvorm(x.p) === 'Gesprek').length, 'gesprek', 'gesprekken'], [spreekIn.filter((x) => spreekvorm(x.p) === 'Kort vertellen').length, 'opdracht om kort iets te vertellen', 'opdrachten om kort iets te vertellen']].filter(([n]) => n).map(([n, een, veel]) => tel(n, een, veel)))}.</p>${rijtje(spreekIn.map((x) => regel(x, rechten)))}</section>`}
          <section aria-labelledby="k-doel"><h2 id="k-doel">Wat kan de leerling na deze les?</h2><ul class="wdoelen">${p.doelen.map((d) => h`<li>${i('vink')}<span>${d}</span></li>`)}</ul>${p.taak && h`<p><strong>De opdracht:</strong> ${p.taak}</p>`}${p.strategieen.length > 0 && h`<p><strong>Leesstrategieën:</strong> ${C.lijstje(p.strategieen).toLowerCase()}.</p>`}</section>
          ${p.spreek && p.nodig && h`<section aria-labelledby="k-voor"><h2 id="k-voor">Dit heb je nodig</h2><p>${p.nodig}</p></section>`}
          ${p.fasen.length > 0 && h`<section aria-labelledby="k-les"><h2 id="k-les">Wat gebeurt er in de les?</h2>${lessen.map((l) => h`${lessen.length > 1 && h`<h3>Les ${l}</h3>`}<ol class="wfasen">${p.fasen.filter((f) => f.les === l).map((f) => h`<li><span class="wmin"><strong>${f.min}</strong> min</span><div><h4>${f.naam}</h4><p>${f.wat}</p></div></li>`)}</ol>`)}</section>`}
          ${!p.spreek && (p.voorbereiding || p.nodig) && h`<section aria-labelledby="k-voor"><h2 id="k-voor">Voorbereiding</h2>${p.voorbereiding && h`<p>${p.voorbereiding}</p>`}${p.nodig && h`<p><strong>Dit heb je nodig:</strong> ${p.nodig}</p>`}</section>`}
          ${(p.steun || p.uitdaging) && h`<section aria-labelledby="k-steun"><h2 id="k-steun">Steun en uitdaging</h2><div class="wsteun">${p.steun && h`<div class="kaart"><h3>Extra steun</h3><p>${p.steun}</p></div>`}${p.uitdaging && h`<div class="kaart"><h3>Extra uitdaging</h3><p>${p.uitdaging}</p></div>`}</div></section>`}
          <section aria-labelledby="k-bestand"><h2 id="k-bestand">Alle bestanden</h2>
            ${leerling.length > 0 && h`<h3>Voor leerlingen</h3><ul class="wbestanden">${leerling.map(rijVan)}</ul>`}
            ${docent.length > 0 && h`<h3>Voor de docent</h3><ul class="wbestanden">${docent.map(rijVan)}</ul>`}
            ${p.oefening && h`<h3>Op het scherm</h3><ul class="wbestanden"><li><div><p class="bnaam">Oefening op het scherm</p><p class="bmaat">Werkt in de browser, op een laptop, tablet of telefoon</p></div>${!eigen && h`<span class="wlabel dicht">${i('slot')}In het ${extraNaam(item)}</span>`}</li></ul>`}
            ${p.spreek && h`<h3>Voor de docent</h3><ul class="wbestanden"><li><div><p class="bnaam">Docentaanwijzingen op het scherm</p><p class="bmaat">Een eigen pagina, los van de kaarten voor leerlingen</p></div>${!eigen && h`<span class="wlabel dicht">${i('slot')}In het ${extraNaam(item)}</span>`}</li></ul>`}
            ${inPakket.length > spreekIn.length && h`<h3>Losse lessen in dit pakket</h3><ul class="wbestanden">${inPakket.filter((x) => !x.p.spreek).map((x) => h`<li><div><p class="bnaam"><a href="/lesmateriaal/${x.slug}" lang="${x.taal}">${x.titel}</a></p><p class="bmaat">${[C.lijstje(x.p.vaardigheden), C.niveauVan(x.p), tel(zichtbaar(x).length, 'bestand', 'bestanden')].join(', ')}</p></div>${T.beoordeel(rechten, x).mag && !toegang.mag && h`<span class="wlabel toegang">${i('vink')}Je hebt deze al</span>`}</li>`)}</ul>`}
            ${item.gratis && docent.length > 0 && h`<p class="melding">${wat.Deze} is voor iedereen open. Leerlingen kunnen de antwoorden dus ook vinden. Gebruik het om te oefenen, niet als toets.</p>`}
          </section>
          ${p.punten && h`<section class="kaart wcijfer" aria-labelledby="k-cijfer"><div><h2 id="k-cijfer">Een cijfer geven?</h2><p>Bij deze les kun je <strong>${p.punten} punten</strong> halen. Grade Studio rekent de punten om naar een cijfer. Dat is gratis.</p></div><a class="knop lijn" href="/grade-studio?les=${item.slug}">${i('toets')}Bereken cijfer</a></section>`}
          ${ookIn.length > 0 && h`<p class="melding">Ook onderdeel van ${ookIn.map((x, n) => h`${n > 0 && ', '}<a href="/lesmateriaal/${x.slug}" lang="${x.taal}">${x.titel}</a>`)}</p>`}
          <p class="wdatum">Versie ${item.nummer}. ${item.sinds ? h`Toegevoegd op ${dag(item.sinds)}${dag(item.gewijzigd) !== dag(item.sinds) && `, bijgewerkt op ${dag(item.gewijzigd)}`}.` : 'Nog niet gepubliceerd.'} Gemaakt door ${p.rechten.maker}.${p.rechten.bron && ` Bron: ${p.rechten.bron}`}</p>
        </div>
      </div>
      ${ander.lessen.length > 0 && h`<section class="wsectie"><h2>${ander.kop}</h2>${rijtje(ander.lessen.map((x) => regel(x, rechten)))}</section>`}
    </div>` });
}


// ==================== GRADE STUDIO ====================

// De rekenaar werkt helemaal in de browser. De server geeft alleen het puntentotaal van de les mee, als dat is nagekeken.
// Komt iemand van een eigen oefenblad? Dan nemen we alleen het maximum over dat die docent zelf heeft bevestigd.
//   concept   een les die nog niet online staat. Alleen de voorvertoning in het beheer geeft die mee.
function gradeStudio(zoek, rechten, concept = null) {
  const item = concept ?? (zoek.get('les') ? C.opSlug(zoek.get('les')) : null), blad = !item && zoek.get('blad') ? Generator.maximumVoor(rechten, zoek.get('blad')) : null, max = item ? item.p.punten ?? null : blad?.maximum ?? null;
  return pagina({ titel: 'Grade Studio: bereken een cijfer | English Hub', beschrijving: 'Reken punten gratis om naar een cijfer. Lineair of niet-lineair, met een cijfertabel om te printen. Zonder account.', pad: '/grade-studio', noindex: Boolean(zoek.size) || Boolean(concept), rechten, klas: 'wcijferpagina', stijl: '/css/cijfer.css', scripts: ['/js/cijfer.js', '/js/cijferstudio.js'], inhoud: h`<div class="breed">
    ${item && h`<p class="wterug"><a href="${concept ? `/voorvertoning/${item.id}/luisterles/docent` : `/lesmateriaal/${item.slug}`}">${i('terug')}<span>Terug naar <span lang="${item.taal}">${item.titel}</span></span></a></p>`}${blad && h`<p class="wterug"><a href="/grammaticagenerator/${blad.id}">${i('terug')}<span>Terug naar je oefenblad</span></a></p>`}
    <div class="cintro"><h1>Grade Studio</h1><p class="wintro">Reken punten om naar een cijfer. Gratis, zonder account en zonder namen van leerlingen.</p>
    ${item && h`<p class="melding">${max ? h`Je rekent nu voor <strong lang="${item.taal}">${item.titel}</strong>. Bij deze les kun je ${max} punten halen.` : h`Bij <strong lang="${item.taal}">${item.titel}</strong> weten we het puntentotaal niet zeker. Vul zelf het maximale aantal punten in.`}${max && ['Writing', 'Speaking'].some((v) => item.p.vaardigheden.includes(v)) && ' Kijk het werk eerst zelf na met het beoordelingsmodel. Vul daarna de punten in.'}</p>`}
    ${blad && h`<p class="melding">${max ? h`Je rekent nu voor je oefenblad <strong lang="en">${blad.titel}</strong>. Het maximum dat je hebt bevestigd is ${max} punten.` : h`Je hebt het maximum van dit oefenblad nog niet bevestigd. Vul het hier zelf in, of <a href="/grammaticagenerator/${blad.id}">bevestig het bij je oefenblad</a>.`}</p>`}</div>
    <div id="cijferstudio"${max && h` data-max="${max}"`}><noscript><p class="melding fout">De rekenaar heeft JavaScript nodig. Zet het aan in je browser en laad de pagina opnieuw.</p></noscript></div>
    <section class="wsectie wweten cuitleg"><h2>Goed om te weten</h2><ul class="punten"><li>Dit is een cijfer voor jouw les. Het is geen officiële examenscore, geen certificaat en geen ERK-niveau.</li><li>Jij kiest de norm. Het niveau van het materiaal, zoals A2 of C1, verandert daar niets aan.</li><li>Open vragen en schrijfopdrachten kijk je eerst zelf na. Daarna vul je de punten in.</li><li>Er wordt niets bewaard. Wat je invult, blijft in je eigen browser en is weg als je de pagina sluit.</li></ul></section></div>` });
}


// ==================== PRIJZEN EN AFREKENEN ====================

function prijzen(rechten) {
  const gratisEen = C.gratisLessen()[0], werkblad = C.lessen().find((x) => x.werkblad && !x.gratis) ?? C.metGratis()[0], { btw } = Instel.winkel(), maand = Instel.prijs('maand');
  const vb = (item) => item && h`<a href="/lesmateriaal/${item.slug}" lang="${item.taal}">${item.titel}</a>`, betaald = [...C.lessen(), ...C.pakketten()].find((x) => x.teKoop);
  return pagina({ titel: 'Prijzen | English Hub', beschrijving: `Gratis werkbladen, een docentpakket voor ${euro(Instel.prijs('les'))}, een compleet lespakket voor ${euro(Instel.prijs('los'))} of alles voor ${euro(maand)} per maand.`, pad: '/prijzen', rechten, inhoud: h`<div class="breed"><h1>Prijzen</h1><p class="wintro">Rondkijken en voorbeelden bekijken kost niets. Je betaalt alleen voor de extra’s: antwoorden, bewerkbare bestanden en presentaties.</p>
    <div class="wopties drie">
      <section class="wprijs"><h2>Gratis</h2><p class="wbedrag">€ 0</p><ul class="punten">${werkblad && h`<li>Werkbladen om te printen, bij elke les met de knop “Gratis werkblad”</li>`}${gratisEen && h`<li>Een paar lespakketten, met alle bestanden</li>`}<li>Grade Studio: punten omrekenen naar een cijfer</li><li>Zonder account en zonder e-mailadres</li></ul>${(werkblad ?? gratisEen) && h`<p class="wvb"><span>Voorbeeld:</span> ${vb(werkblad ?? gratisEen)}</p>`}${C.metGratis().length > 0 ? h`<a class="knop" href="/gratis">Bekijk gratis lesmateriaal</a>` : h`<a class="knop" href="/grade-studio">Open Grade Studio</a>`}</section>
      <section class="wprijs"><h2>Eén keer betalen</h2>${eenmalig()}<ul class="punten"><li>Je ziet vooraf precies welke bestanden je krijgt</li>${EENMALIG.map((r) => h`<li>${r}</li>`)}</ul>${betaald && h`<p class="wvb"><span>Voorbeeld:</span> ${vb(betaald)} (${euro(betaald.prijs)})</p>`}<a class="knop" href="/lesmateriaal?toegang=los">Kies lesmateriaal</a></section>
      ${abonnementkaart(rechten, '/afrekenen?soort=maand', 'h2')}
    </div>
    ${btw.bevestigd && h`<p class="zacht">Prijzen: ${btw.tekst}.</p>`}
    <section class="wsectie wweten"><h2>Goed om te weten</h2><ul class="punten"><li>Stop je met het abonnement? Dan houd je toegang tot het einde van de maand die je hebt betaald.${Generator.aanwezig && ' Daarna kun je geen nieuwe oefenbladen maken.'}</li><li>Bestanden die je hebt gedownload, blijven van jou. Wat je los hebt gekocht, blijf je houden.</li><li>Koop je een lespakket waar losse lessen in zitten? Dan krijg je die lessen erbij.</li>${Generator.aanwezig && h`<li>De Grammaticagenerator hoort alleen bij het abonnement, niet bij een losse aankoop. <a href="/grammaticagenerator">Bekijk hoe hij werkt</a></li>`}<li>Sommig materiaal heeft een eigen prijs. Die staat er altijd bij.</li></ul><p>Al betaald? <a href="/mijn-toegang">Ga naar Mijn toegang</a></p></section></div>` });
}
function afrekenen(zoek, rechten) {
  const soort = zoek.get('soort') === 'maand' ? 'maand' : zoek.get('soort') === 'los' ? 'los' : null, item = zoek.get('les') ? C.opSlug(zoek.get('les')) : null;
  if (!soort || (soort === 'los' && !item)) return null;
  const terug = item ? `/lesmateriaal/${item.slug}` : '/prijzen', v = Betalen.verkoop(), al = soort === 'los' ? T.beoordeel(rechten, item).mag : Boolean(rechten.abonnement);
  const uit = (titel, inhoud) => pagina({ titel: `${titel} | English Hub`, pad: '/afrekenen', noindex: true, rechten, inhoud: h`<div class="breed smal"><p class="wterug"><a href="${terug}">${i('terug')}<span>Terug naar ${item ? h`<span lang="${item.taal}">${item.titel}</span>` : 'de prijzen'}</span></a></p>${inhoud}</div>` });
  if (al) return uit('Je hebt al toegang', h`<h1>Je hebt hier al toegang toe</h1><p>Je hoeft niet nog een keer te betalen.</p><p><a class="knop" href="${item ? terug : '/lesmateriaal'}">${item ? 'Naar het downloaden' : 'Naar al het lesmateriaal'}</a></p>`);
  if (soort === 'los' && !item.teKoop) return uit('Niet los te koop', h`<h1>Dit is niet los te koop</h1><p>${item.werkblad ? 'Bij deze les is het werkblad gratis.' : 'Dit materiaal hoort bij het maandabonnement.'} Je hoeft hier dus niet te betalen.</p><p><a class="knop" href="${terug}">Terug naar de les</a></p>`);
  if (!v.open) return uit('Kopen kan nu niet', h`<h1>Online kopen kan nu niet</h1><p>${instellingen.proef ? v.waarom : 'De verkoop is op dit moment dicht.'} Het gratis lesmateriaal kun je gewoon openen.</p><p><a class="knop" href="/gratis">Bekijk gratis lesmateriaal</a></p>`);
  const a = Betalen.aanbod(soort, item), w = Instel.winkel(), vinkjes = Betalen.VINKJES[soort], b = w.bedrijf;
  return uit('Controleer je bestelling', h`<h1>Controleer je bestelling</h1>
    <section class="kaart wbon" aria-label="Je bestelling"><div><p class="wsoort"><span>${soort === 'los' ? Hoofd(extraNaam(item)) : 'Maandabonnement'}</span></p><h2${soort === 'los' && h` lang="${item.taal}"`}>${soort === 'los' ? item.titel : Generator.aanwezig ? 'Alle lessen, lespakketten en de Grammaticagenerator' : 'Alle lessen en lespakketten'}</h2>${soort === 'los' && h`<p class="zacht">${[C.voorWie(item.p), `niveau ${C.niveauVan(item.p)}`, item.extra.length && tel(item.extra.length, 'bestand', 'bestanden')].filter(Boolean).join(', ')}</p>`}</div><p class="wbedrag">${euro(a.bedrag)} <span>${soort === 'los' ? 'eenmalig' : 'per maand'}</span></p><ul class="punten">${a.regels.map((r) => h`<li>${r}</li>`)}</ul><p>Je gebruikt het in je eigen lessen, en je mag kopiëren voor je eigen leerlingen. <a href="/gebruiksvoorwaarden" target="_blank" rel="noopener">Lees wat mag<span class="verborgen">, opent in een nieuw tabblad</span></a></p>${a.btw ? h`<p class="zacht">${a.btw}</p>` : h`<p class="zacht">Dit is het hele bedrag. Er komen geen kosten bij.</p>`}</section>${soort === 'los' && alTekst(item, rechten)}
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

// Het formulier voor een nieuwe toegangslink. "terug" is waar iemand na het openen van de link uitkomt.
const linkformulier = (terug = '') => h`<form id="linkform" class="kaart" data-terug="${terug}" novalidate><label class="wveld" for="email"><span>Je e-mailadres</span><input id="email" name="email" type="email" autocomplete="email" inputmode="email" required></label><p class="melding fout" role="alert" hidden></p><button class="knop" type="submit">Stuur mij een link</button><noscript><p class="melding fout">Hiervoor heb je JavaScript nodig. Zet het aan in je browser.</p></noscript></form>
    <div id="linkklaar" class="melding goed" role="status" tabindex="-1" hidden></div><p class="zacht">Weet je niet meer welk adres je gebruikte? <a href="/contact">Neem contact op</a>.</p>`;
const heeftIets = (rechten) => Boolean(rechten.apparaat && (rechten.los.size > 0 || rechten.abonnement || rechten.koper));
const TERUG_NAAR = Generator.aanwezig ? { generator: '/grammaticagenerator' } : {};
const alBetaald = (zoek, rechten) => { const slug = C.opSlug(zoek.get('les') ?? '')?.slug, terug = slug ? `/lesmateriaal/${slug}` : TERUG_NAAR[zoek.get('naar')] ?? ''; return pagina({ titel: 'Al betaald? | English Hub', beschrijving: 'Open je gekochte lesmateriaal opnieuw, zonder wachtwoord.', pad: '/al-betaald', actief: '/mijn-toegang', noindex: Boolean(terug), rechten, inhoud: smal('Al betaald?', h`<p class="wintro">Vul het e-mailadres in dat je bij het betalen gebruikte. Je krijgt dan een link waarmee je materiaal weer opengaat. Je hebt geen wachtwoord nodig.</p>
    ${heeftIets(rechten) && h`<p class="melding">Op dit apparaat heb je al toegang. <a href="/mijn-toegang">Ga naar Mijn toegang</a></p>`}${linkformulier(terug)}`) }); };
const open = (rechten) => pagina({ titel: 'Open je materiaal | English Hub', noindex: true, rechten, inhoud: h`<div class="breed smal"><div id="openvak" class="kaart"><h1>Open je materiaal</h1><p>Klik op de knop. Daarna kun je alles downloaden wat je hebt gekocht.</p><label class="wvink"><input type="checkbox" id="onthoud"><span>Onthoud mij op dit apparaat. Doe dit niet op een computer die je deelt met anderen.</span></label><p class="melding fout" role="alert" hidden></p><button type="button" class="knop" id="openknop">Open mijn materiaal</button><noscript><p class="melding fout">Hiervoor heb je JavaScript nodig. Zet het aan in je browser.</p></noscript></div></div>` });

const STAND = { betaald: 'Betaald', open: 'Nog niet betaald', geannuleerd: 'Geannuleerd', mislukt: 'Niet gelukt', verlopen: 'Verlopen' };
// Mijn toegang: alles wat op dit apparaat open is. Is er nog niets? Dan kun je hier meteen een link aanvragen.
function mijn(zoek, rechten) {
  const lossen = rechten.bestellingen.filter((b) => b.soort === 'los' && b.status === 'betaald'), basis = { titel: 'Mijn toegang | English Hub', pad: '/mijn-toegang', noindex: true, rechten };
  const weg = zoek.has('beeindigd') && h`<p class="melding goed" role="status">De toegang op dit apparaat is beëindigd. Je aankopen en je abonnement bestaan nog. Bestanden die al op deze computer zijn opgeslagen, staan er nog. Gooi ze zelf weg als dat nodig is.</p>`;
  if (!heeftIets(rechten) && !lossen.length) return pagina({ ...basis, inhoud: smal('Mijn toegang', h`${weg}<p class="wintro">Heb je iets gekocht of heb je een abonnement? Vul je e-mailadres in. Je krijgt een link waarmee alles weer opengaat. Je hebt geen wachtwoord nodig.</p>${linkformulier()}<p class="zacht">Heb je nog niets gekocht? <a href="/prijzen">Bekijk de prijzen</a>, of open het <a href="/gratis">gratis lesmateriaal</a>.</p>`) });
  return pagina({ ...basis, inhoud: h`<div class="breed smal"><h1>Mijn toegang</h1>
    ${(rechten.abonnementen ?? []).map((a) => h`<section class="kaart wbestelling"><div><h2>Maandabonnement</h2><p>${standTekst(a)}</p>${a.stand.actief && h`<p>Hiermee kun je <a href="/lesmateriaal">al het lesmateriaal</a> openen${Generator.aanwezig && h` en oefenbladen maken met de <a href="/grammaticagenerator">Grammaticagenerator</a>`}.</p>`}</div><a class="knop lijn" href="/abonnement">Abonnement beheren</a></section>`)}
    ${lossen.length > 0 && h`<h2>Los gekocht</h2><ul class="waankopen">${lossen.map((b) => { const item = C.versie(b.versie_id), t = T.beoordeel(rechten, item), v = D.voorBezoeker(rechten, item); return h`<li class="kaart wbestelling"><div><h3 lang="${item?.taal ?? 'en'}">${b.titel}</h3><p class="zacht">Versie ${item?.nummer}. Gekocht op ${dag(b.gemaakt)} voor ${euro(b.bedrag)}. Bestelnummer ${b.nummer}.</p>${item?.ingetrokken ? h`<p class="melding">Deze les is teruggehaald. ${item.intrekreden} <a href="/contact">Neem contact met ons op</a>.</p>` : !t.mag && h`<p class="melding">Deze betaling is teruggedraaid. Je hebt daarom geen toegang meer. Klopt dat niet? <a href="/contact">Neem contact op</a>.</p>`}</div>${t.mag && h`<div class="wknoppen"><a class="knop" href="/download/${b.versie_id}/pakket.zip" download aria-label="${downloadnaam(item)} ${b.titel}">${i('download')}${downloadnaam(item)}</a>${v.leerling && !item.p.spreek && h`<a class="knop lijn" href="/download/${b.versie_id}/leerling.zip" download aria-label="Alleen leerlingmateriaal van ${b.titel}">Alleen leerlingmateriaal</a>`}${item.p.oefening && h`<a class="knop lijn" href="/oefening/${b.versie_id}/${item.p.oefening.start}" aria-label="Open oefening van ${b.titel}">Open oefening</a>`}${item.p.spreek && [['print', 'print.pdf', 'Print voor twee'], ['rol-a', 'rol-a', 'Rol A'], ['rol-b', 'rol-b', 'Rol B'], ['docent', 'docent', 'Voor de docent']].filter(([wat]) => Spreek.toegang(rechten, item)[wat]).map(([, staart, naam]) => h`<a class="knop lijn" href="/spreekles/${b.versie_id}/${staart}" aria-label="${naam}, ${b.titel}">${naam}</a>`)}${C.bevat(item).some((x) => x.p.spreek) && C.opSlug(item.slug) && h`<a class="knop lijn" href="/lesmateriaal/${item.slug}" aria-label="Bekijk de opdrachten in ${b.titel}">Bekijk de opdrachten</a>`}${Luister.toegang(rechten, item).opname && h`<a class="knop lijn" href="/luisterles/${b.versie_id}" aria-label="Open de luisterles ${b.titel}">Open de luisterles</a>`}${Luister.toegang(rechten, item).docent && h`<a class="knop lijn" href="/luisterles/${b.versie_id}/docent" aria-label="Antwoorden en tips bij ${b.titel}">Antwoorden en tips</a>`}</div>`}</li>`; })}</ul>`}
    ${!rechten.koper && h`<p class="melding">Je ziet hier alleen wat je op dit apparaat hebt gekocht. Alles zien? <a href="/al-betaald">Vraag een toegangslink aan</a></p>`}
    <section class="kaart"><h2>Gedeelde computer?</h2><p>Hiermee haal je de toegang weg op dit apparaat. Je aankopen en je abonnement blijven bestaan.</p><p>Bestanden die je hier al hebt gedownload, blijven wel op deze computer staan. Gooi die zelf weg.</p><button type="button" class="knop lijn" data-vergeet>Toegang op dit apparaat beëindigen</button></section></div>` });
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
      ${a.status === 'loopt' && h`<details class="wopzeg"><summary class="knop lijn">Abonnement opzeggen</summary><div><p><strong>Weet je het zeker?</strong></p><ul class="punten"><li>Er wordt niets meer afgeschreven.</li><li>Je houdt toegang tot ${a.stand.tot ? dag(a.stand.tot) : 'het einde van de betaalde maand'}.</li><li>Wat je los hebt gekocht, blijft gewoon werken.</li>${Generator.aanwezig && h`<li>Daarna kun je met de Grammaticagenerator geen nieuwe oefenbladen maken. Download je oefenbladen dus op tijd.</li>`}<li>Je krijgt een bevestiging per mail.</li></ul><p class="melding fout" role="alert" hidden></p><button type="button" class="knop" data-opzeggen="${a.id}">Ja, zeg mijn abonnement op</button></div></details>`}</section>`; }) : h`<p>Bij dit e-mailadres hoort geen abonnement.</p><p><a class="link" href="/prijzen">Bekijk de prijzen ${i('pijl')}</a></p>`}
    <p class="zacht">Binnen 14 dagen na je bestelling kun je de koop ook helemaal <a href="/herroepen">ongedaan maken</a>. Dat is iets anders dan opzeggen.</p></div>` });
}
const herroepen = (rechten) => pagina({ titel: 'Koop ongedaan maken | English Hub', beschrijving: 'Maak een aankoop online ongedaan binnen de bedenktijd.', pad: '/herroepen', noindex: true, rechten, inhoud: smal('Koop ongedaan maken', h`<p class="wintro">Heb je bedenktijd en wil je van de koop af? Vul dan dit formulier in. Je hoeft geen reden te geven.</p><ul class="punten"><li>Bij een maandabonnement heb je 14 dagen bedenktijd vanaf je bestelling.</li><li>Bij een losse les of een lespakket vervalt de bedenktijd als je de download hebt gekregen en daar bij het bestellen mee akkoord ging.</li><li>Wil je alleen stoppen met je abonnement? Dan kun je het <a href="/abonnement">gewoon opzeggen</a>.</li></ul>
    <form id="herroepform" class="kaart" novalidate><label class="wveld" for="naam"><span>Je naam</span><input id="naam" name="naam" autocomplete="name" maxlength="100" required></label><label class="wveld" for="nummer"><span>Je bestelnummer</span><input id="nummer" name="nummer" maxlength="30" placeholder="EH-2026-0001" required></label><label class="wveld" for="email"><span>Het e-mailadres van je bestelling</span><input id="email" name="email" type="email" autocomplete="email" required></label><p class="melding fout" role="alert" hidden></p><button class="knop" type="submit">Bevestig: maak de koop ongedaan</button></form><div id="herroepklaar" class="melding goed" role="status" tabindex="-1" hidden></div>`) });
const bewaard = (zoek, rechten) => { const lessen = zoek.getAll('les').slice(0, 60).map((s) => C.opSlug(s)).filter(Boolean); return pagina({ titel: 'Bewaard op dit apparaat | English Hub', noindex: true, rechten, inhoud: h`<div class="breed"><h1>Bewaard op dit apparaat</h1><p class="wintro">Deze lijst staat alleen in deze browser. We maken geen profiel van je.</p><div id="bewaard">${lessen.length ? rijtje(lessen.map((x) => regel(x, rechten, { kop: 'h2', bewaren: true }))) : h`<p>Je hebt nog niets bewaard. Open een les en klik op het lintje. Dan vind je hem hier terug.</p><p><a class="knop" href="/lesmateriaal">Vind lesmateriaal</a></p>`}</div></div>` }); };


// ==================== INFORMATIE ====================

const over = (r) => pagina({ titel: 'Over English Hub', beschrijving: 'English Hub is een bibliotheek met lesmateriaal voor docenten Engels.', pad: '/over', rechten: r, inhoud: smal('Over English Hub', h`<p class="wslogan" lang="en">${SLOGAN}</p>${alsTekst(Instel.winkel().over)}`) });
const vragen = (r) => pagina({ titel: 'Veelgestelde vragen | English Hub', beschrijving: 'Antwoorden over downloaden, betalen, je toegang en opzeggen.', pad: '/vragen', rechten: r, inhoud: smal('Veelgestelde vragen', h`<div class="wvragen">${Instel.winkel().vragen.map((v) => h`<details><summary>${v.vraag}</summary><div>${alsTekst(v.antwoord)}</div></details>`)}</div><p>Staat je vraag er niet bij? <a href="/contact">Neem contact op</a>.</p>`) });
const contact = (r) => { const c = Instel.contact(), b = Instel.winkel().bedrijf; return pagina({ titel: 'Contact | English Hub', beschrijving: 'Neem contact op met English Hub.', pad: '/contact', rechten: r, inhoud: smal('Contact', h`${c.mail || c.telefoon ? h`<p class="wintro">Heb je een vraag over een les, een betaling of je toegang? We helpen je graag.</p><dl class="wkern los">${c.mail && h`<div><dt>E-mail</dt><dd><a href="mailto:${c.mail}">${c.mail}</a></dd></div>`}${c.telefoon && h`<div><dt>Telefoon</dt><dd>${c.telefoon}</dd></div>`}${c.adres && h`<div><dt>Postadres</dt><dd>${c.adres}</dd></div>`}</dl><p>Gaat het over een bestelling? Zet dan je bestelnummer erbij. Stuur nooit je wachtwoord of je bankgegevens.</p>` : h`<p class="melding">De contactgegevens zijn nog niet ingevuld.</p>`}${b.naam && h`<h2>Bedrijfsgegevens</h2><p>${b.naam}${b.adres && h`<br>${b.adres}`}${b.kvk && h`<br>KvK ${b.kvk}`}${b.btwnummer && h`<br>Btw ${b.btwnummer}`}</p>`}<p><a class="link" href="/vragen">Veelgestelde vragen ${i('pijl')}</a></p>`) }); };
const document = (titel, pad, sleutel) => (r) => { const tekst = Instel.winkel()[sleutel]; return pagina({ titel: `${titel} | English Hub`, beschrijving: `${titel} van English Hub.`, pad, noindex: !Instel.winkel().goedgekeurd[sleutel], rechten: r, inhoud: smal(titel, h`<div class="wdocument">${alsTekst(tekst)}</div>`) }); };
const nietGevonden = (r, ingetrokken = null) => pagina({ titel: 'Niet gevonden | English Hub', noindex: true, rechten: r, inhoud: smal(ingetrokken ? 'Deze les is teruggehaald' : 'Deze pagina bestaat niet', ingetrokken ? h`<p>${ingetrokken}</p><p>Heb je deze les gekocht? <a href="/contact">Neem dan contact met ons op</a>.</p><p><a class="knop" href="/lesmateriaal">Vind lesmateriaal</a></p>` : h`<p>Misschien is de link niet compleet, of is de les niet meer beschikbaar.</p>${zoekveld()}<p><a class="link" href="/lesmateriaal">Bekijk al het lesmateriaal ${i('pijl')}</a></p>`) });
// Bij sommige foto's hoort de naam van de maker. We laten zien welke foto het is, en dat er een stukje van is gebruikt.
const fotos = (r) => pagina({ titel: 'Foto’s en makers | English Hub', beschrijving: 'Van wie zijn de foto’s op English Hub?', pad: '/fotos', noindex: true, rechten: r, inhoud: smal('Foto’s en makers', h`<p class="wintro">In de lijst met lesmateriaal staan kleine uitsneden van deze foto’s. Dank aan de makers.</p><ul class="wmakers">${Beelden.makers().map((f) => h`<li><img src="${f.klein}" alt="" width="64" height="64" loading="lazy" decoding="async"><p><strong>${f.naam}</strong><br>Foto: ${f.maker}, ${f.licentieadres ? h`<a href="${f.licentieadres}" rel="noopener">${f.licentie}</a>` : f.licentie}. <a href="${f.adres}" rel="noopener">Bekijk de hele foto<span class="verborgen"> van ${f.naam}</span></a></p></li>`)}</ul>`) });
const oudeLink = (r) => pagina({ titel: 'Deze pagina hoort bij de vorige website | English Hub', noindex: true, rechten: r, inhoud: smal('Deze pagina is niet meer openbaar', h`<p>English Hub is nu een bibliotheek met lesmateriaal voor docenten Engels.</p><p><a class="knop" href="/lesmateriaal">Vind lesmateriaal</a></p><p class="zacht">Heeft je school al een account? Dan werkt alles nog. <a href="/inloggen.html">Ga naar de beveiligde schoolomgeving</a>.</p>`) });
const melding = (r, { titel, tekst, knop, naar }) => pagina({ titel: `${titel} | English Hub`, noindex: true, rechten: r, inhoud: smal(titel, h`<p>${tekst}</p><p><a class="knop" href="${naar}">${knop}</a></p>`) });

// ---------- De testomgeving ----------

const proefbank = (b, keuzes) => pagina({ titel: 'Testbank | English Hub', noindex: true, inhoud: h`<div class="breed smal"><div class="kaart wtestbank"><p class="wlabel">Testbank</p><h1>Wat doet de docent bij de bank?</h1><p>Dit is geen echte bank. Er gaat geen geld om. In het echt zie je hier de betaalpagina van Mollie, met iDEAL en andere manieren om te betalen.</p><dl class="wkern"><div><dt>Omschrijving</dt><dd>${b.omschrijving}</dd></div><div><dt>Bedrag</dt><dd>${euro(b.bedrag)}</dd></div><div><dt>Stand</dt><dd>${keuzes[b.status] ?? 'Open'}</dd></div></dl>${b.keuzes.length ? h`<div class="wbankknoppen" data-ref="${b.ref}" data-terug="/bestelling/${b.bestelling ?? ''}">${b.keuzes.map((k) => h`<button type="button" class="knop${k !== 'betaald' ? ' lijn' : ''}" data-keuze="${k}">${k === 'terugboeking' ? 'De klant boekt het geld terug' : keuzes[k]}</button>`)}</div><label class="wvink"><input type="checkbox" id="blijf"><span>Blijf hier, alsof de docent de browser heeft gesloten</span></label><p class="melding" role="status" hidden></p>` : h`<p>Deze betaling is klaar.</p>`}<p><a href="/bestelling/${b.bestelling ?? ''}">Terug naar English Hub</a></p></div></div>` });
const proefpost = (mails) => pagina({ titel: 'Testpostbus | English Hub', noindex: true, inhoud: h`<div class="breed smal"><h1>Testpostbus</h1><p class="wintro">Hier komen alle mails binnen die English Hub in het echt zou versturen. Er gaat niets naar buiten. Alleen deze computer kan dit zien.</p>${mails.length ? mails.map((m) => h`<article class="kaart wmail"><header><h2>${m.titel}</h2><p class="zacht">Aan ${m.email}, ${new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Amsterdam' }).format(m.verstuurd_op)}</p></header><div class="wmailtekst">${m.tekst.split('\n').map((r) => (/^https?:\/\/\S+$/.test(r) ? h`<a href="${r}">${r.replace(/#.{12}.*$/, '#…')}</a>\n` : `${r}\n`))}</div></article>`) : h`<p>Er zijn nog geen mails.</p>`}</div>` });

module.exports = { bouw: { bijVak, h, i, Stuk, pagina, smal, dag, extraNaam, linkformulier, abonnementkaart }, home, gradeStudio, dorp, dorpDocent, isk, iskDocent, beroep, beroepDocent, lijst, fotos, les, prijzen, afrekenen, bestelling, alBetaald, open, mijn, abonnement, herroepen, bewaard, over, vragen, contact, gebruiksvoorwaarden: document('Gebruiksvoorwaarden', '/gebruiksvoorwaarden', 'gebruik'), verkoopvoorwaarden: document('Verkoopvoorwaarden', '/verkoopvoorwaarden', 'voorwaarden'), privacy: document('Privacy', '/privacy', 'privacy'), nietGevonden, oudeLink, melding, proefbank, proefpost, STAND };
