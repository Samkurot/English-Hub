'use strict';

// Voor de tests van de docentenbibliotheek: kleine, echte bestanden en complete lespakketten. Alles is verzonnen.

const zlib = require('node:zlib');
const crypto = require('node:crypto');
const beheer = require('./admin-omgeving');

// ---------- Kleine bestanden die echt open kunnen ----------

function pdf(tekst) {
  const delen = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${tekst.length + 40} >>\nstream\nBT /F1 18 Tf 60 760 Td (${tekst}) Tj ET\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let uit = '%PDF-1.4\n';
  const plekken = delen.map((d, i) => { const plek = uit.length; uit += `${i + 1} 0 obj\n${d}\nendobj\n`; return plek; }), begin = uit.length;
  uit += `xref\n0 ${delen.length + 1}\n0000000000 65535 f \n${plekken.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${delen.length + 1} /Root 1 0 R >>\nstartxref\n${begin}\n%%EOF\n`;
  return Buffer.from(uit, 'latin1');
}
const zip = (delen) => require('../winkel/downloads').maakZip(Object.entries(delen).map(([naam, inhoud]) => ({ naam, inhoud: Buffer.from(inhoud) })), Date.UTC(2026, 0, 5));
const XML = '<?xml version="1.0" encoding="UTF-8"?>', SOORTEN = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`;
const docx = (tekst, extra = {}) => zip({ '[Content_Types].xml': SOORTEN, 'word/document.xml': `${XML}<w:document><w:body><w:p><w:r><w:t>${tekst}</w:t></w:r></w:p></w:body></w:document>`, ...extra });
const pptx = (tekst, notitie = '') => zip({ '[Content_Types].xml': SOORTEN, 'ppt/presentation.xml': `${XML}<p:presentation/>`, 'ppt/slides/slide1.xml': `${XML}<p:sld><a:t>${tekst}</a:t></p:sld>`, ...(notitie && { 'ppt/notesSlides/notesSlide1.xml': `${XML}<p:notes><p:sp><p:nvPr><p:ph type="body"/></p:nvPr><a:t>${notitie}</a:t></p:sp></p:notes>` }) });
function png(breed = 4, hoog = 3) {
  const stuk = (naam, inhoud) => { const n = Buffer.from(naam), uit = Buffer.alloc(12 + inhoud.length); uit.writeUInt32BE(inhoud.length, 0); n.copy(uit, 4); inhoud.copy(uit, 8); uit.writeUInt32BE(zlib.crc32(Buffer.concat([n, inhoud])), 8 + inhoud.length); return uit; };
  const kop = Buffer.alloc(13); kop.writeUInt32BE(breed, 0); kop.writeUInt32BE(hoog, 4); kop[8] = 8; kop[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), stuk('IHDR', kop), stuk('IDAT', zlib.deflateSync(crypto.randomBytes((breed * 3 + 1) * hoog))), stuk('IEND', Buffer.alloc(0))]);
}

// ---------- De server, met de docentenbibliotheek aan ----------

async function start(opties = {}) {
  const hub = await beheer.start({ weergave: 'bibliotheek', ...opties });
  const ik = await hub.maakEigenaar('eigenaar');
  const cookie = (mens) => [...mens.koekjes].map(([n, w]) => `${n}=${w}`).join('; ');
  const upload = async (naam, doelgroep, inhoud, groep = '', mens = ik) => { const a = await fetch(`${hub.adres}/api/beheer/bestanden?${new URLSearchParams({ naam, doelgroep, ...(groep && { groep }) })}`, { method: 'POST', body: inhoud, headers: { 'content-type': 'application/octet-stream', 'x-english-hub': '1', cookie: cookie(mens) } }), uit = await a.json(); if (!a.ok) throw new Error(`upload ${naam}: ${uit.nl}`); return uit; };
  // Een compleet lespakket, als concept
  async function maakConcept(titel, pakket = {}) {
    const { id } = await ik.maak('lespakketten', { titel }), nu = await ik.haal(`lespakketten/${id}`), slug = titel.toLowerCase().replace(/[^a-z]+/g, '-');
    const zet = [['pdf', 'werkblad-pdf', 'leerling', pdf(`${titel} worksheet`)], ['docx', 'werkblad-docx', 'leerling', docx(`${titel} worksheet`)], ['pptx', 'dias', 'docent', pptx(titel, 'Say hello.')], ['pdf', 'handleiding', 'docent', pdf(`${titel} guide`)], ['pdf', 'antwoorden', 'docent', pdf(`GEHEIM ${titel} answers`)]];
    const rollen = {}, bestanden = [];
    for (const [soort, rol, voor, inhoud] of zet) { const b = await upload(`${slug}-${rol}.${soort}`, voor, inhoud); rollen[b.id] = rol; bestanden.push(b.id); }
    const plaat = await upload(`${slug}-voorbeeld.png`, 'docent', png());
    const werk = { ...nu.pakket, samenvatting: 'Een verzonnen les om te testen of alles in de bibliotheek klopt.', doelen: ['Ik kan dit testen.'], schoolsoorten: ['vmbo-kb'], leerjaren: [3], erk: ['A2'], vaardigheden: ['Grammar'], onderwerpen: ['past simple'], taalonderdeel: 'Past simple', duur: 45, fasen: [{ naam: 'Start', min: 10, wat: 'Praat over het plaatje.', les: 1 }, { naam: 'Oefenen', min: 35, wat: 'Maak het werkblad.', les: 1 }], voorbereiding: 'Print het werkblad.', steun: 'Een woordenlijst.', uitdaging: 'Schrijf een vervolg.', rollen, voorbeelden: [{ id: plaat.id, tekst: 'Een stukje van het werkblad' }], rechten: { maker: 'English Hub', bron: 'Zelf geschreven.', akkoord: true }, nagekeken: { op: '2026-12-01', door: 'De test' }, ...pakket };
    await ik.zet(`lespakketten/${id}`, { titel, revisie: nu.revisie, bestanden, pakket: werk });
    return id;
  }
  async function maakPakket(titel, { gratis = false, ...pakket } = {}) { const id = await maakConcept(titel, pakket); if (gratis) await ik.handel('winkel-toegang', { les: id, gratis: true }); await ik.handel('les-publiceren', { les: id }); return id; }
  // Een bezoeker zonder account. "pak" haalt een bestand op, "pagina" een webpagina.
  function bezoeker() {
    const mens = hub.maakBrowser(), stuur = async (pad) => { const a = await fetch(hub.adres + pad, { redirect: 'manual', headers: { cookie: cookie(mens) } }); return { status: a.status, naar: a.headers.get('location'), koppen: a.headers, inhoud: Buffer.from(await a.arrayBuffer()) }; };
    const bestel = async (soort, les, email, { verzoek = beheer.nummer(), prijs } = {}) => {
      const Instel = require('../winkel/instel'), C = require('../winkel/catalogus'), verwacht = prijs ?? (soort === 'los' ? C.opSlug(les)?.prijs ?? 0 : Instel.prijs('maand'));
      return mens.vraag('POST', '/api/winkel/bestel', { soort, les, email, verwacht, verzoek, akkoord: { voorwaarden: true, direct: true } });
    };
    return { ...mens, pak: stuur, pagina: async (pad) => { const a = await stuur(pad); return { ...a, tekst: a.inhoud.toString('utf8') }; }, bestel,
      // Koopt en betaalt in de testbank. Geeft het nummer van de bestelling.
      async koop(soort, les, email, keuze = 'betaald') { const a = await bestel(soort, les, email); if (!a.uit.naar?.startsWith('/proefbank/')) throw new Error(`bestellen: ${a.status} ${a.tekst}`); const ref = a.uit.naar.slice(11); if (keuze) await mens.doe('POST', `/api/winkel/proefbank/${ref}`, { keuze }); return { ref, id: require('../winkel/proefbank').bekijk(ref).bestelling }; } };
  }
  const post = async (email) => { await require('../winkel/post').verstuur(); return require('../winkel/post').testbus().filter((p) => !email || p.email === email); };
  // De link uit de nieuwste mail aan dit adres. Alleen de code achter het hekje.
  const codeUit = async (email) => (await post(email)).map((p) => p.tekst.match(/\/open#([\w-]{43})/)?.[1]).find(Boolean) ?? null;
  return { ...hub, ik, upload, maakConcept, maakPakket, bezoeker, post, codeUit };
}
const inZip = (inhoud) => [...require('../admin/bestanden').leesZip(inhoud).keys()];

module.exports = { start, pdf, docx, pptx, png, inZip, nummer: beheer.nummer };
