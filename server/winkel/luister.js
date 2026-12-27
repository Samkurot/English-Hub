'use strict';

// Docentenbibliotheek: de luisterles op het scherm. Wie mag wat, en hoe gaat de opname naar de browser?
//
// Een luisterles heeft drie delen, elk met een eigen slot. Of een deel open is, hangt aan een bestand dat jij in het beheer instelt:
//   opname     de speler                                 hoort bij het bestand "Audio"
//   opdracht   de vragen op het scherm                   hoort bij "Werkblad om te printen", want daar staan dezelfde vragen op
//   docent     antwoorden, tips en de luistertekst       hoort bij "Docentenhandleiding", want daar staat hetzelfde in
//
// De server kijkt dit bij elke aanvraag opnieuw na, ook bij elk stukje van de opname als iemand doorspoelt.

const Bestanden = require('../admin/bestanden');
const Mp3 = require('./mp3');
const C = require('./catalogus');
const T = require('./toegang');

const DICHT = { opname: false, opdracht: false, docent: false };
function toegang(rechten, item) {
  if (!item?.p.luister || item.ingetrokken) return DICHT;
  const mag = T.bestandenVoor(rechten, item), kan = (rol) => item.bestanden.some((b) => b.rol === rol && mag.has(b.id));
  return { opname: kan('audio'), opdracht: kan('werkblad-pdf'), docent: kan('handleiding') };
}
// Zoekt de les bij een adres, voor dit deel. Eerst de versie die nu online staat, daarna de versie die iemand heeft gekocht.
//   naam   het webadres van de les, of het nummer van een versie
// Geeft { item, mag }, of null als deze bezoeker dit deel niet mag openen.
function vind(rechten, naam, deel) {
  const eerste = C.opSlug(naam) ?? C.versie(naam);
  if (!eerste?.p.luister) return null;
  for (const item of [eerste, T.besteVersie(rechten, eerste)]) { const mag = toegang(rechten, item); if (mag[deel]) return { item, mag }; }
  return null;
}

// ---------- De vragen, en apart daarvan de gegevens voor de docent ----------

const gelezen = new Map();   // zo'n bestand verandert nooit
function lees(merk) {
  if (!gelezen.has(merk)) { const inhoud = Bestanden.lees(merk); if (!inhoud) return null; if (gelezen.size > 200) gelezen.clear(); gelezen.set(merk, JSON.parse(inhoud.toString('utf8'))); }
  return gelezen.get(merk);
}
const opdracht = (item) => lees(item.p.luister.leerling), docent = (item) => lees(item.p.luister.docent);

// ---------- De opname ----------

const opnameVan = (item) => item.bestanden.find((b) => b.rol === 'audio' && b.soort === 'mp3') ?? null;
// Voor de speler gebruiken we een kopie met hetzelfde geluid, waarin de browser precies kan springen (mp3.js). Die maken we als iemand hem
// nodig heeft, en we houden er een paar vast. Zet je in het beheer een andere opname neer, dan klopt de speler dus meteen.
const kopie = new Map();
function geluid(item) {
  const b = opnameVan(item);
  if (!b) return null;
  let inhoud = kopie.get(b.afdruk);
  if (!inhoud) { const bron = Bestanden.lees(b.afdruk); if (!bron) return null; inhoud = Mp3.maakGelijk(bron) ?? bron; }
  kopie.delete(b.afdruk); kopie.set(b.afdruk, inhoud);
  if (kopie.size > 6) kopie.delete(kopie.keys().next().value);
  return inhoud;
}
// Een speler haalt een opname in stukken op. Hij vraagt dan om "bytes=1000-1999". Geeft [van, tot], null voor de hele opname, of false als het niet kan.
function deel(kop, lengte) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(kop ?? '').trim());
  if (!m || (!m[1] && !m[2])) return null;
  const van = m[1] ? Number(m[1]) : Math.max(0, lengte - Number(m[2])), tot = m[1] && m[2] ? Math.min(Number(m[2]), lengte - 1) : lengte - 1;
  return van < lengte && van <= tot ? [van, tot] : false;
}
function stuurGeluid(vraag, antwoord, inhoud, koppen) {
  const vak = deel(vraag.headers.range, inhoud.length), basis = { ...koppen, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' };
  if (vak === false) { antwoord.writeHead(416, { ...basis, 'Content-Range': `bytes */${inhoud.length}`, 'Content-Length': 0 }); antwoord.end(); return true; }
  const blok = vak ? inhoud.subarray(vak[0], vak[1] + 1) : inhoud;
  antwoord.writeHead(vak ? 206 : 200, { ...basis, 'Content-Type': 'audio/mpeg', 'Content-Length': blok.length, ...(vak && { 'Content-Range': `bytes ${vak[0]}-${vak[1]}/${inhoud.length}` }) });
  antwoord.end(vraag.method === 'HEAD' ? undefined : blok);
  return true;
}

module.exports = { toegang, vind, opdracht, docent, opnameVan, geluid, deel, stuurGeluid };
