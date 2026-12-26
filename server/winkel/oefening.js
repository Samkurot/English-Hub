'use strict';

// Docentenbibliotheek: de oefening op het scherm.
//
// De pagina's les.html, leesles.html en schrijfles.html van de website werken al goed. Die gebruiken we opnieuw, op een eigen adres:
//   /oefening/<versie>/les.html?les=a2/state-verbs
//
//   - Bij elke vraag van de browser kijkt de server of deze bezoeker de les mag openen. Zonder toegang komt er niets mee,
//     ook niet de vragen of de antwoorden.
//   - De vragen komen uit de versie die is gekocht, niet uit de website van nu.
//   - In het overzicht staat alleen deze ene les. Via een oefening kom je dus niet bij een andere les.

const fs = require('node:fs');
const path = require('node:path');
const { website } = require('../instellingen');
const Bestanden = require('../admin/bestanden');
const C = require('./catalogus');
const T = require('./toegang');

const PAGINA = { les: ['les.html', 'fotos.html'], leesles: ['leesles.html', 'fotos.html'], schrijfles: ['schrijfles.html', 'schrijfopdracht.html', 'hulp/schrijfblad.html', 'fotos.html'] };
const SOORT = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
// Alleen opmaak, scripts, lettertype en foto's. Nooit een les, een werkblad of een PowerPoint.
const KLEDING = /^(?:(?:css|js|lettertype|fotos|hulp)\/(?:lezen\/)?[\w-]+\.(?:css|js|woff2|webp|png)|icoon\.svg)$/;
const leesJson = (pad) => JSON.parse(fs.readFileSync(path.join(website, pad), 'utf8'));

// ---------- Alleen deze ene les ----------

const hoort = (module, o) => (o.les ? o.les === module.id : o.soort === module.soort && !module.uitdaging) || Boolean(module.uitdaging && o.soort === module.soort && o.moeilijk === 3);
function snoei(pad, sleutel) {
  const [, a, b, c] = sleutel.split('/'), alles = leesJson(pad);
  if (pad === 'lessen/overzicht.json') return alles.filter((n) => n.map === a).map((n) => ({ ...n, groepen: n.groepen.map((g) => ({ ...g, lessen: g.lessen.filter((l) => l.id === b) })).filter((g) => g.lessen.length) }));
  if (pad === 'teksten/overzicht.json') return { ...alles, themas: alles.themas.filter((t) => t.land === a && t.id === b).map((t) => ({ ...t, lessen: { [c]: t.lessen[c] } })) };
  return { ...alles, niveaus: alles.niveaus.filter((n) => n.id === a.slice(0, 2)).map((n) => { const m = n.modules.find((x) => x.id === a); return { ...n, modules: [{ ...m, downloads: {} }], opdrachten: (n.opdrachten ?? []).filter((o) => hoort(m, o)) }; }) };
}
// Schrijfopdrachten die bij geen enkele les horen, zoals de examenopdrachten. Die blijven op de website staan, maar zitten niet in de bibliotheek.
const zonderLes = () => leesJson('schrijven/overzicht.json').niveaus.flatMap((n) => (n.opdrachten ?? []).filter((o) => !n.modules.some((m) => hoort(m, o))).map((o) => ({ id: o.id, titel: o.titel ?? o.id, niveau: n.id.toUpperCase() })));
// De opdrachten en voorbeeldbrieven van een heel niveau staan in één bestand. Wie één les heeft, krijgt alleen wat bij die les hoort.
function schrijfdeel(pad, sleutel, inhoud) {
  if (!/\/(opdrachten|modelbrieven)\.json$/.test(pad)) return inhoud;
  const ids = new Set(snoei('schrijven/overzicht.json', sleutel).niveaus[0].opdrachten.map((o) => o.id)), alles = JSON.parse(inhoud.toString('utf8'));
  return Buffer.from(JSON.stringify(Array.isArray(alles) ? alles.filter((o) => ids.has(o.id)) : Object.fromEntries(Object.entries(alles).filter(([id]) => ids.has(id)))));
}

// ---------- De pagina zelf ----------

// De links bovenaan gaan naar de les in de bibliotheek. js/oefening.js doet hetzelfde met links die de oefening zelf maakt.
function maakPagina(naam, item, start) {
  const thuis = `/lesmateriaal/${item.slug}`, basis = naam.includes('/') ? '/' : '';
  let html = fs.readFileSync(path.join(website, naam), 'utf8');
  html = html.replace(/<a class="merk" href="index\.html"/, '<a class="merk" href="/"').replace(/(<a class="link" id="alle-lessen" )href="[^"]*">[^<]*</, `$1href="${thuis}">Terug naar de les<`);
  html = html.replace('<html lang="nl"', `<html lang="nl" data-terug="${thuis}" data-start="${start.split('?')[0]}"`);
  return html.replace('</head>', () => `  <meta name="robots" content="noindex">\n  <script src="${basis}/js/oefening.js" defer></script>\n</head>`.replace('src="//', 'src="/'));
}

// Geeft { ga } voor een doorverwijzing, { soort, inhoud } voor een bestand, of null als het niet bestaat.
function haal(rechten, versieId, rest) {
  const item = C.versie(versieId), o = item?.p.oefening;
  if (!o) return null;
  const isPagina = /\.html$/.test(rest) || rest === '', thuis = `/lesmateriaal/${item.slug}`;
  if (!T.beoordeel(rechten, item).mag) return isPagina ? { ga: thuis } : { dicht: true };
  const eerste = o.start.split('?')[0], paginas = PAGINA[eerste.replace('.html', '')];
  if (paginas.includes(rest)) return { soort: 'text/html; charset=utf-8', inhoud: Buffer.from(maakPagina(rest, item, o.start)) };
  if (Object.hasOwn(o.data, rest)) { const inhoud = Bestanden.lees(o.data[rest]); return inhoud && { soort: 'application/json; charset=utf-8', inhoud: schrijfdeel(rest, o.sleutel, inhoud) }; }
  if (rest === `${{ grammar: 'lessen', reading: 'teksten', writing: 'schrijven' }[o.sleutel.split('/')[0]]}/overzicht.json`) return { soort: 'application/json; charset=utf-8', inhoud: Buffer.from(JSON.stringify(snoei(rest, o.sleutel))) };
  if (KLEDING.test(rest) && fs.existsSync(path.join(website, rest))) return { soort: SOORT[path.extname(rest)], inhoud: fs.readFileSync(path.join(website, rest)), vast: true };
  return /\.(html|pdf|docx|pptx)$/.test(rest) || rest === '' ? { ga: rest === '' ? `/oefening/${item.versie}/${o.start}` : thuis } : null;
}

module.exports = { haal, snoei, zonderLes };
