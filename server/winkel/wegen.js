'use strict';

// Docentenbibliotheek: welk adres geeft welke pagina?
//
//   weergave "bibliotheek"   Bezoekers zien de nieuwe website. De vorige pagina's en hun bestanden zijn alleen nog open voor wie is
//                            ingelogd met een bestaand account. Er wordt niets verwijderd.
//   weergave "vorig"         Bezoekers zien de vorige website. Wie al iets heeft gekocht, kan er nog steeds bij.

const path = require('node:path');
const zlib = require('node:zlib');
const instellingen = require('../instellingen');
const { rij } = require('../database');
const { weiger } = require('../admin/basis');
const Instel = require('./instel');
const C = require('./catalogus');
const T = require('./toegang');
const D = require('./downloads');
const Post = require('./post');
const Betalen = require('./betalen');
const Proefbank = require('./proefbank');
const P = require('./paginas');
const Pakket = require('./pakket');
const Zoeken = require('./zoeken');
const Oefening = require('./oefening');
const Luister = require('./luister');
const Luisterpagina = require('./luisterpagina');
const Spreek = require('./spreek');
const Spreekpagina = require('./spreekpagina');
const Rechten = require('../admin/rechten');
const Generator = require('./generatorkoppeling');

// Wat iedereen mag ophalen: opmaak, letters, de kleine foto's in de lijst, het gratis taaldorp, ISK English en Vocational English. Nooit een lesbestand uit de bibliotheek.
const KLEDING = /^\/(css|js|lettertype)\/|^\/icoon\.svg$|^\/fotos\/klein\/[\w-]+\.webp$|^\/taaldorp\/[a-z-]+\.(json|svg)$|^\/(isk|vocational)\/([a-z]+\/)?[\w-]+\.(json|svg|csv|mp3)$/, DEUREN = new Set(['/inloggen.html', '/meedoen.html', '/admin', '/admin/', '/admin.html']);
// De scripts waarmee de vorige website lesmateriaal maakt. In de docentenbibliotheek krijgt alleen iemand die is ingelogd ze.
const MAKERS = new Set(['generator', 'werkbladmaker', 'wordmaker', 'tekstgenerator', 'tekstmaker', 'schrijfbladen', 'schrijfdias', 'puzzels', 'lesmaker'].map((n) => `${n}.js`));
// [pagina, mag ook in de vorige weergave, bewaren mag niet]
const PAGINAS = {
  // Lesmateriaal, lespakketten, C1 & C2 en gratis: dezelfde bibliotheek, met een andere ingang
  ...Object.fromEntries(Object.keys(Zoeken.PLEKKEN).filter((plek) => plek !== '/lesmateriaal' && !Zoeken.PLEKKEN[plek].intern).map((plek) => [plek, [(r, z) => P.lijst(z, r, plek)]])),
  '/grade-studio': [(r, z) => P.gradeStudio(z, r)], '/taaldorp': [(r) => P.dorp(r)], '/taaldorp-docent': [(r) => P.dorpDocent(r)], '/isk': [(r) => P.isk(r)], '/isk-docent': [(r) => P.iskDocent(r)], '/vocational': [(r) => P.beroep(r)], '/vocational-docent': [(r) => P.beroepDocent(r)],
  '/': [(r) => P.home(r)], '/lesmateriaal': [(r, z) => P.lijst(z, r)], '/prijzen': [(r) => P.prijzen(r)], '/bewaard': [(r, z) => P.bewaard(z, r)], '/over': [(r) => P.over(r)],
  '/afrekenen': [(r, z) => P.afrekenen(z, r) ?? P.nietGevonden(r), false, true], '/al-betaald': [(r, z) => P.alBetaald(z, r), true, true], '/open': [(r) => P.open(r), true, true], '/mijn-toegang': [(r, z) => P.mijn(z, r), true, true], '/fotos': [(r) => P.fotos(r)], ...Generator.paginas(), '/abonnement': [(r) => P.abonnement(r), true, true],
  '/herroepen': [(r) => P.herroepen(r), true, true], '/vragen': [(r) => P.vragen(r), true], '/contact': [(r) => P.contact(r), true], '/gebruiksvoorwaarden': [(r) => P.gebruiksvoorwaarden(r), true], '/verkoopvoorwaarden': [(r) => P.verkoopvoorwaarden(r), true], '/privacy': [(r) => P.privacy(r), true],
};

function sitemap() {
  const { adres } = instellingen, w = Instel.winkel(), alle = C.online(), vast = ['/', '/lesmateriaal', ...Object.keys(Zoeken.PLEKKEN).filter((plek) => plek !== '/lesmateriaal' && !Zoeken.PLEKKEN[plek].intern && Zoeken.opPlek(plek).length), ...Object.keys(Generator.paginas()), '/grade-studio', '/taaldorp', '/taaldorp-docent', '/isk', '/isk-docent', '/vocational', '/vocational-docent', '/prijzen', '/over', '/vragen', '/contact', ...[['gebruik', '/gebruiksvoorwaarden'], ['voorwaarden', '/verkoopvoorwaarden'], ['privacy', '/privacy']].filter(([k]) => w.goedgekeurd[k]).map(([, p]) => p)];
  const vaardig = Pakket.VAARDIGHEDEN.filter((v) => alle.some((x) => x.p.vaardigheden.includes(v))).map((v) => `/lesmateriaal?${new URLSearchParams([['vaardigheid', v]])}`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...vast, ...vaardig].map((p) => `<url><loc>${adres}${p}</loc></url>`).join('\n')}\n${alle.map((x) => `<url><loc>${adres}/lesmateriaal/${x.slug}</loc><lastmod>${new Date(x.gewijzigd).toISOString().slice(0, 10)}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}
const robots = () => (instellingen.proef ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nDisallow: /api/\nDisallow: /download/\nDisallow: /oefening/\nDisallow: /luisterles/\nDisallow: /spreekles/\nSitemap: ${instellingen.adres}/sitemap.xml\n`);

// Namen die zijn veranderd. Een oude link of een favoriet blijft werken, met dezelfde filters.
const VERHUISD = { '/losse-lessen': '/lesmateriaal', '/mijn-aankopen': '/mijn-toegang' };
function verhuisd(pad, zoek) {
  const q = new URLSearchParams(zoek), soort = q.get('soort');
  if (pad === '/lesmateriaal' && ['pakket', 'reeks'].includes(soort)) { q.delete('soort'); return `/lespakketten${q.size ? `?${q}` : ''}`; }   // lespakketten hebben nu een eigen lijst
  return Object.hasOwn(VERHUISD, pad) ? `${VERHUISD[pad]}${q.size ? `?${q}` : ''}` : null;
}

// Hoort dit oude adres bij een les die nu in de bibliotheek staat? Bijvoorbeeld /les.html?les=a2/state-verbs
const OUD = { '/les.html': (z) => `grammar/${z.get('les')}`, '/werkbladen.html': (z) => `grammar/${z.get('les')}`, '/leesles.html': (z) => `reading/${z.get('thema')}/${z.get('niveau')}`, '/schrijfles.html': (z) => `writing/${z.get('les')}` };
const oudeLes = (pad, zoek) => (Object.hasOwn(OUD, pad) ? C.opBron(OUD[pad](zoek)) : null);

// Geeft true als deze aanvraag klaar is. Geeft false als de gewone website het bestand moet sturen.
async function behandel(vraag, antwoord, pad, { VEILIG, wieIsDit, leesBytes }) {
  const kop = vraag.method === 'HEAD', nieuw = Instel.isBibliotheek(), url = new URL(vraag.url, instellingen.adres);
  const stuur = (status, soort, inhoud, extra = {}) => {
    let blok = Buffer.isBuffer(inhoud) ? inhoud : Buffer.from(inhoud);
    const koppen = { ...VEILIG, 'Content-Type': soort, ...extra };
    if (/^text|xml/.test(soort)) { koppen.Vary = 'Accept-Encoding, Cookie'; if (blok.length > 1400 && /\bgzip\b/.test(vraag.headers['accept-encoding'] ?? '')) { blok = zlib.gzipSync(blok); koppen['Content-Encoding'] = 'gzip'; } }
    antwoord.writeHead(status, { ...koppen, 'Content-Length': blok.length }); antwoord.end(kop ? undefined : blok);
    return true;
  };
  const html = (status, tekst, dicht = false) => stuur(status, 'text/html; charset=utf-8', tekst, { 'Cache-Control': dicht ? 'private, no-store' : 'private, no-cache', ...((dicht || status !== 200) && { 'X-Robots-Tag': 'noindex' }), ...(pad === '/open' && { 'Referrer-Policy': 'no-referrer' }) });
  const ga = (naar, status = 302) => { antwoord.writeHead(status, { ...VEILIG, Location: naar, 'Cache-Control': 'no-store' }); antwoord.end(); return true; };

  // De betaaldienst meldt dat er iets is veranderd. Er staat alleen een nummer in, en we vragen zelf na wat er klopt.
  if (pad === '/api/winkel/melding') {
    if (vraag.method !== 'POST') return stuur(405, 'text/plain; charset=utf-8', '');
    const ref = new URLSearchParams((await leesBytes(vraag, 4096)).toString('utf8')).get('id') ?? '';
    if (/^tr_\w{4,40}$/.test(ref)) try { await Betalen.verwerk(ref); } catch (fout) { console.error(`Melding verwerken is niet gelukt: ${fout.message}`); return stuur(503, 'text/plain; charset=utf-8', 'later'); }   // dan probeert de betaaldienst het nog een keer
    return stuur(200, 'text/plain; charset=utf-8', 'ok');
  }
  if (pad.startsWith('/api/')) return false;
  if (!['GET', 'HEAD'].includes(vraag.method)) return false;
  // We kijken naar de naam zoals Windows hem leest. Een hoofdletter of een extra streepje helpt dus niet.
  if (nieuw && MAKERS.has(path.win32.basename(pad).toLowerCase()) && !(await wieIsDit()).ik) return stuur(404, 'text/plain; charset=utf-8', 'Niet gevonden', { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  if (KLEDING.test(pad)) return false;
  if (pad.length > 1 && pad.endsWith('/') && Object.hasOwn(PAGINAS, pad.slice(0, -1))) return ga(pad.slice(0, -1) + url.search);
  const rechten = () => T.rechtenVan(vraag.headers);

  // Een pdf die in de browser opent, en die alleen deze bezoeker mag zien
  const stuurPdf = ({ naam, soort, inhoud }) => stuur(200, soort, inhoud, { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'Content-Disposition': `inline; filename="${naam.replace(/[^\w. -]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(naam)}` });

  // Wie aan de lessen werkt, mag ook zien wat nog niet online staat. Dezelfde controle als in het beheer: ingelogd en met de code uit de app.
  const redacteur = async () => { const { ik } = await wieIsDit(); try { Rechten.eisBeheer(ik); Rechten.eisEen(ik, ['redactie', 'publicatie']); return ik; } catch { return null; } };
  if (pad.startsWith('/voorvertoning/')) {
    const ik = await redacteur();
    if (!ik) return html(404, P.nietGevonden(rechten()), true);
    const Materiaal = require('./materiaal'), r = rechten(), [id, ...rest] = pad.slice(15).split('/'), wat = rest.join('/');
    // De pagina's zijn dezelfde als voor een bezoeker, maar dan tellen de concepten mee
    const toon = (bouw) => html(200, C.metConcepten(Materiaal.concepten(ik), bouw), true);
    if (pad === '/voorvertoning/lesmateriaal') return toon(() => P.lijst(url.searchParams, r, pad));
    try {
      const item = Materiaal.alsNu(ik, id);
      if (!wat) return toon(() => P.les(item, r, { terug: `/admin.html#lespakket/${id}/publiceren`, koper: url.searchParams.get('als') === 'koper' }));
      if (item.p.luister) {
        const mag = { opname: Boolean(Luister.opnameVan(item)), opdracht: true, docent: true }, waar = Luisterpagina.vanConcept(item);
        if (wat === 'luisterles') return toon(() => Luisterpagina.les(item, mag, r, waar));
        if (wat === 'luisterles/docent') return toon(() => Luisterpagina.docent(item, mag, r, waar));
        if (wat === 'grade-studio') return toon(() => P.gradeStudio(new URLSearchParams(), r, item));
        const geluid = wat === 'luisterles/opname.mp3' ? Luister.geluid(item) : null;
        if (geluid) return Luister.stuurGeluid(vraag, antwoord, geluid, VEILIG);
      }
      if (item.p.spreek && wat.startsWith('spreekles/')) {
        const deel = Spreek.deelVan(wat.slice(10)), waar = Spreekpagina.vanConcept(item), b = deel?.pdf && Spreek.bestandVan(item, deel.wat);
        if (b) return stuurPdf({ naam: b.naam, soort: b.soort_, inhoud: b.inhoud() });
        if (deel && !deel.pdf) return toon(() => Spreekpagina.toon(item, deel.wat, Spreek.ALLES, r, waar));
      }
    } catch (fout) { if (fout.status !== 404) throw fout; }
    return html(404, P.nietGevonden(r), true);
  }
  if (pad.startsWith('/voorbeeld/')) {
    const v = D.voorbeeld(pad.slice(11));
    if (!v && vraag.headers.cookie && await redacteur()) { const p = D.plaat(pad.slice(11)); if (p) return stuur(200, p.soort, p.inhoud, { 'Cache-Control': 'private, no-store' }); }
    if (!v) return stuur(404, 'text/plain; charset=utf-8', 'Niet gevonden');
    if (vraag.headers['if-none-match'] === v.merk) { antwoord.writeHead(304, { ...VEILIG, ETag: v.merk, 'Cache-Control': 'no-cache' }); antwoord.end(); return true; }
    return stuur(200, v.soort, v.inhoud, { ETag: v.merk, 'Cache-Control': 'no-cache' });
  }
  if (pad.startsWith('/download/')) {
    const [, , versie, wat = ''] = pad.split('/'), r = rechten();
    try {
      const { naam, soort, inhoud } = D.haal(r, versie, wat, !kop);
      return stuur(200, soort, inhoud, { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Content-Disposition': `attachment; filename="${naam.replace(/[^\w. -]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(naam)}` });
    } catch (fout) {
      if (!fout.status) throw fout;
      if (fout.status === 404) return html(404, P.nietGevonden(r), true);
      return html(fout.status, P.melding(r, { titel: fout.code === 'betaald' ? 'Dit materiaal is betaald' : 'Downloaden kan niet', tekst: fout.nl, knop: fout.code === 'betaald' ? 'Bekijk het materiaal' : 'Contact', naar: fout.code === 'betaald' && nieuw ? `/lesmateriaal/${fout.extra.slug}` : '/contact' }), true);
    }
  }
  // Het gratis werkblad. Het opent in de browser, en je kunt het printen of bewaren. Dit adres geeft nooit iets anders dan één gratis leerling-pdf.
  const blad = nieuw && /^\/werkblad\/([a-z0-9-]{1,80})(?:\/([\w-]{1,40}))?\.pdf$/.exec(pad);
  if (blad) {
    const slug = C.nieuwAdres(blad[1]);
    if (slug && !C.opSlug(blad[1])) return ga(`/werkblad/${slug}${blad[2] ? `/${blad[2]}` : ''}.pdf`, 301);
    const w = D.werkblad(blad[1], blad[2], !kop && !vraag.headers['if-none-match'] && !vraag.headers.range);
    if (!w) return html(404, P.nietGevonden(rechten(), 'Dit werkblad is niet gratis, of het bestaat niet meer. Zoek de les op bij het lesmateriaal.'), true);
    const koppen = { ETag: w.merk, 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex' };
    if (vraag.headers['if-none-match'] === w.merk) { antwoord.writeHead(304, { ...VEILIG, ...koppen }); antwoord.end(); return true; }
    return stuur(200, w.soort, w.inhoud, { ...koppen, 'Content-Disposition': `inline; filename="${w.naam.replace(/[^\w. -]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(w.naam)}` });
  }
  if (pad.startsWith('/grammaticagenerator/') || pad.startsWith('/oefenblad/')) { const uit = Generator.toon(pad, rechten(), url.searchParams); if (!uit) return html(404, P.nietGevonden(rechten()), true); if (uit.bestand) return stuur(200, uit.bestand.soort, uit.bestand.inhoud, { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', ...(!uit.bestand.inline && { 'Content-Security-Policy': "default-src 'none'; sandbox" }), 'Content-Disposition': `${uit.bestand.inline ? 'inline' : 'attachment'}; filename="${uit.bestand.naam.replace(/[^\w. -]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(uit.bestand.naam)}` }); return html(uit.status ?? 200, uit.html, true); }
  // De les op het scherm. Wie geen toegang heeft, gaat naar de lespagina.
  if (pad.startsWith('/oefening/')) {
    const [, , versie, ...delen] = pad.split('/'), uit = Oefening.haal(rechten(), versie, delen.join('/'));
    if (!uit) return /\.(json|js|css|webp|png|woff2)$/.test(pad) ? stuur(404, 'text/plain; charset=utf-8', 'Niet gevonden', { 'Cache-Control': 'no-store' }) : html(404, P.nietGevonden(rechten()), true);
    if (uit.dicht) return stuur(403, 'application/json; charset=utf-8', JSON.stringify({ code: 'betaald', nl: 'Deze oefening is betaald. Open de les in de bibliotheek.' }), { 'Cache-Control': 'no-store' });
    if (uit.ga) return ga(nieuw ? uit.ga : '/');
    return stuur(200, uit.soort, uit.inhoud, { 'Cache-Control': uit.vast ? 'private, max-age=600' : 'private, no-store', 'X-Robots-Tag': 'noindex' });
  }
  // De luisterles op het scherm: de les, het docentgedeelte en de opname hebben elk een eigen controle (luister.js).
  if (pad.startsWith('/luisterles/')) {
    const [, , naam, ...rest] = pad.split('/'), wat = rest.join('/'), deel = { '': 'opname', 'opname.mp3': 'opname', docent: 'docent' }[wat] ?? null, r = rechten(), gevonden = deel && Luister.vind(r, naam, deel);
    if (wat === 'opname.mp3') { const geluid = gevonden && Luister.geluid(gevonden.item); return geluid ? Luister.stuurGeluid(vraag, antwoord, geluid, VEILIG) : stuur(404, 'text/plain; charset=utf-8', 'Niet gevonden', { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }); }
    if (gevonden) return html(200, Luisterpagina[wat === 'docent' ? 'docent' : 'les'](gevonden.item, gevonden.mag, r, Luisterpagina.vanBuiten(gevonden.item)), true);
    const item = deel && C.opSlug(naam), ander = deel && !item && C.nieuwAdres(naam);
    if (ander) return ga(`/luisterles/${ander}${wat ? `/${wat}` : ''}`, 301);
    return item?.p.luister && nieuw ? ga(`/lesmateriaal/${item.slug}#docentpakket`) : html(404, P.nietGevonden(r), true);
  }
  // Een spreekopdracht: de kaart van rol A, de kaart van rol B, de docentaanwijzingen en de pdf's hebben elk een eigen controle (spreek.js).
  if (pad.startsWith('/spreekles/')) {
    const [, , naam, ...rest] = pad.split('/'), staart = rest.join('/'), deel = Spreek.deelVan(staart), r = rechten(), gevonden = deel && Spreek.vind(r, naam, deel.wat);
    if (gevonden && deel.pdf) { const b = Spreek.bestandVan(gevonden.item, deel.wat); if (b) return stuurPdf(D.haal(r, gevonden.item.versie, b.id, !kop)); }
    if (gevonden && !deel.pdf) return html(200, Spreekpagina.toon(gevonden.item, deel.wat, gevonden.mag, r, Spreekpagina.vanBuiten(gevonden.item)), true);
    const item = C.opSlug(naam), ander = !item && C.nieuwAdres(naam);
    if (ander) return ga(`/spreekles/${ander}${staart ? `/${staart}` : ''}`, 301);
    if (!item?.p.spreek || !nieuw || (staart && !deel)) return html(404, P.nietGevonden(r), true);
    return ga(`/lesmateriaal/${item.slug}${deel ? '#docentpakket' : ''}`);
  }
  if (pad.startsWith('/bestelling/')) { const id = pad.slice(12), r = rechten(); return html(200, P.bestelling(id, r.bestellingen.find((b) => b.id === id), r), true); }
  if (instellingen.proef && pad === '/proefpost') return html(200, P.proefpost(Post.testbus()), true);
  if (instellingen.proef && pad.startsWith('/proefbank/')) { const b = Proefbank.bekijk(pad.slice(11)); return b ? html(200, P.proefbank(b, Proefbank.KEUZES), true) : html(404, P.nietGevonden(rechten()), true); }

  const elders = verhuisd(pad, url.searchParams);
  if (elders && (nieuw || elders.startsWith('/mijn-toegang'))) return ga(elders, 301);
  const p = Object.hasOwn(PAGINAS, pad) ? PAGINAS[pad] : null;
  if (p && (nieuw || p[1])) { const tekst = p[0](rechten(), url.searchParams); return tekst ? html(200, tekst, Boolean(p[2])) : html(404, P.nietGevonden(rechten()), true); }
  if (!nieuw) { if (pad === '/grade-studio') return ga('/grade-studio.html'); if (pad.startsWith('/lesmateriaal') || (p && pad !== '/')) return ga('/'); return false; }

  // ---- Alleen in de nieuwe weergave ----
  if (pad === '/index.html') return ga('/');
  if (pad.startsWith('/lesmateriaal/')) {
    const slug = pad.slice(14), item = C.opSlug(slug), r = rechten();
    if (item) return html(200, P.les(item, r));
    const ander = C.nieuwAdres(slug);
    if (ander) return ga(`/lesmateriaal/${ander}`, 301);
    const weg = rij('SELECT * FROM winkel_aanbod WHERE slug = ? AND ingetrokken_op IS NOT NULL', slug);
    return html(weg ? 410 : 404, P.nietGevonden(r, weg?.intrekreden || (weg && 'Deze les is niet meer beschikbaar.')));
  }
  if (pad === '/sitemap.xml') return stuur(200, 'application/xml; charset=utf-8', sitemap(), { 'Cache-Control': 'no-cache' });
  if (pad === '/robots.txt') return stuur(200, 'text/plain; charset=utf-8', robots(), { 'Cache-Control': 'no-cache' });
  if (DEUREN.has(pad)) { antwoord.setHeader('X-Robots-Tag', 'noindex'); return false; }

  // De vorige website: alleen voor wie is ingelogd met een bestaand account
  const { ik } = await wieIsDit();
  if (ik) { antwoord.setHeader('X-Robots-Tag', 'noindex'); return false; }
  // Een oude link naar een les gaat naar dezelfde les in de bibliotheek
  if (['/grade-studio.html', '/tools/grade-studio.html', '/tools/grade-studio'].includes(pad)) return ga('/grade-studio', 301);
  if (['/taaldorp.html', '/taaldorp-docent.html', '/isk.html', '/isk-docent.html', '/vocational.html', '/vocational-docent.html'].includes(pad)) return ga(pad.slice(0, -5) + url.search, 301);
  const oud = oudeLes(pad, url.searchParams);
  if (oud) return ga(`/lesmateriaal/${oud.slug}`);
  return /\.(?!html$)[a-z0-9]+$/i.test(pad) ? stuur(404, 'text/plain; charset=utf-8', 'Niet gevonden', { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }) : html(404, /\.html$/.test(pad) ? P.oudeLink(rechten()) : P.nietGevonden(rechten()), true);
}

const metCookie = (zetCookies, { uit, cookie }) => { if (cookie) zetCookies([cookie]); return uit; };
const WEGEN = [
  ['POST /api/winkel/bestel', 'open', async ({ body, koppen, ip, zetCookies }) => { if (!Instel.isBibliotheek()) throw weiger(409, 'dicht', 'Online kopen kan op dit moment niet. Er is niets besteld.'); return metCookie(zetCookies, await Betalen.bestel(body, koppen, ip)); }],
  ['GET /api/winkel/bestelling/:id', 'open', ({ deel, koppen }) => Betalen.kijk(deel.id, koppen)],
  ['POST /api/winkel/link', 'open', ({ body, ip }) => T.vraagLink(body, ip)],
  ['POST /api/winkel/open', 'open', ({ body, koppen, ip, zetCookies }) => metCookie(zetCookies, T.openLink(body, koppen, ip))],
  ['POST /api/winkel/vergeet', 'open', ({ koppen, zetCookies }) => { zetCookies([T.vergeet(koppen)]); return { ok: true }; }],
  ['POST /api/winkel/opzeggen', 'open', ({ body, koppen }) => Betalen.zegOp(body.id, T.rechtenVan(koppen))],
  ['POST /api/winkel/herroep', 'open', ({ body, koppen, ip }) => Betalen.herroep(body, koppen, ip)],
  ...Generator.wegen(),
  ...(instellingen.proef ? [['POST /api/winkel/proefbank/:ref', 'open', async ({ deel, body }) => { Proefbank.kies(deel.ref, String(body.keuze)); await Betalen.verwerk(deel.ref, 'proefbank'); return { ok: true }; }]] : []),
];

function zetKlaar() { Instel.zetEerste(); Post.herstelNaStart(); }
module.exports = { behandel, WEGEN, zetKlaar, Zoeken };
