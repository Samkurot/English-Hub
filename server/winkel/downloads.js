'use strict';

// Docentenbibliotheek: de downloads. Elke keer kijkt de server opnieuw of het mag.
//
// De bestanden staan naast de database, nooit in een map van de website. Een adres van een download is dus geen sleutel:
// zonder gratis bestand, bevestigde koop of lopend abonnement komt er niets. Welk bestand mag, staat in toegang.js.

const zlib = require('node:zlib');
const { rij, rijen, doe } = require('../database');
const { vandaag, toonDag } = require('../admin/basis');
const { nietGevonden } = require('../hulp');
const { weiger } = require('../admin/basis');
const Bestanden = require('../admin/bestanden');
const Pakket = require('./pakket');
const C = require('./catalogus');
const Toegang = require('./toegang');

// ==================== EEN ZIP MAKEN ====================

// Onze bestanden zijn zelf al ingepakt. We zetten ze daarom gewoon achter elkaar, met een inhoudsopgave aan het eind.
// Met "kleiner" wordt elk stuk wel ingepakt. Dat is voor een Word-bestand: dat is van binnen ook een zip, met gewone tekst.
function maakZip(delen, moment, kleiner = false) {
  const d = Temporal.Instant.fromEpochMilliseconds(moment).toZonedDateTimeISO('Europe/Amsterdam');
  const uur = (d.hour << 11) | (d.minute << 5) | (d.second >> 1), dag = ((d.year - 1980) << 9) | (d.month << 5) | d.day, stukken = [], lijst = [];
  let plek = 0;
  for (const { naam, inhoud: heel } of delen) {
    const n = Buffer.from(naam, 'utf8'), crc = zlib.crc32(heel), kop = Buffer.alloc(30), inhoud = kleiner ? zlib.deflateRawSync(heel) : heel, wijze = kleiner ? 8 : 0;
    kop.writeUInt32LE(0x04034b50, 0); kop.writeUInt16LE(20, 4); kop.writeUInt16LE(0x0800, 6); kop.writeUInt16LE(wijze, 8); kop.writeUInt16LE(uur, 10); kop.writeUInt16LE(dag, 12); kop.writeUInt32LE(crc, 14); kop.writeUInt32LE(inhoud.length, 18); kop.writeUInt32LE(heel.length, 22); kop.writeUInt16LE(n.length, 26);
    const regel = Buffer.alloc(46);
    regel.writeUInt32LE(0x02014b50, 0); regel.writeUInt16LE(20, 4); regel.writeUInt16LE(20, 6); regel.writeUInt16LE(0x0800, 8); regel.writeUInt16LE(wijze, 10); regel.writeUInt16LE(uur, 12); regel.writeUInt16LE(dag, 14); regel.writeUInt32LE(crc, 16); regel.writeUInt32LE(inhoud.length, 20); regel.writeUInt32LE(heel.length, 24); regel.writeUInt16LE(n.length, 28); regel.writeUInt32LE(plek, 42);
    stukken.push(kop, n, inhoud); lijst.push(regel, n); plek += 30 + n.length + inhoud.length;
  }
  const opgave = Buffer.concat(lijst), eind = Buffer.alloc(22);
  eind.writeUInt32LE(0x06054b50, 0); eind.writeUInt16LE(delen.length, 8); eind.writeUInt16LE(delen.length, 10); eind.writeUInt32LE(opgave.length, 12); eind.writeUInt32LE(plek, 16);
  return Buffer.concat([...stukken, opgave, eind]);
}

const naamVan = (item) => C.alsSlug(item.naam ?? item.titel).split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('_');
const heeftRol = (item, rol) => item.bestanden.some((b) => b.rol === rol);
const leesMij = (item, alleenLeerling, alleenDocent = false) => Buffer.from([
  item.naam, 'English Hub. Plan less. Teach more.', '',
  [C.voorWie(item.p) && `Voor: ${C.voorWie(item.p)}.`, `Niveau: ${C.niveauVan(item.p)}.`, `Tijd: ${C.hoeLang(item.p) || 'zelf te kiezen'}.`].filter(Boolean).join(' '), `Versie ${item.nummer} van ${toonDag(Temporal.Instant.fromEpochMilliseconds(item.gewijzigd).toZonedDateTimeISO('Europe/Amsterdam').toPlainDate().toString())}.`, '',
  ...(item.p.spreek ? ['Print het printblad één keer per tweetal, enkelzijdig. Knip op de stippellijn. De kaarten voor rol A en rol B zitten er ook los bij.', 'De docentaanwijzingen staan niet in deze map. Je leest ze op de website, bij deze opdracht, onder “Voor de docent”.'] : alleenLeerling ? ['Deze map bevat alleen materiaal voor leerlingen. Er zitten geen antwoorden of notities voor de docent bij.'] : alleenDocent ? ['Deze map is alleen voor de docent. De bestanden voor leerlingen zitten er niet bij.'] : ['Voor leerlingen: deze bestanden kun je printen of delen met je klas.', ...(heeftRol(item, 'handleiding') && !heeftRol(item, 'dias') && !heeftRol(item, 'antwoorden') ? ['Voor de docent: hierin staat de docentenhandleiding. Begin daarmee.'] : heeftRol(item, 'handleiding') ? ['Voor de docent: hierin staan de handleiding, de antwoorden en de PowerPoint met notities.', 'Begin met de docentenhandleiding. Daarin staat de les stap voor stap.'] : ['Voor de docent: hierin staan de antwoorden en het andere materiaal voor jezelf.']), ...(C.bevat(item).length ? ['Losse lessen: deze lessen horen bij het pakket. Elke les heeft een eigen map.'] : [])]), '',
  'Je mag dit materiaal aanpassen en gebruiken in je eigen lessen. Zet het niet openbaar op internet.', `Gemaakt door: ${item.p.rechten.maker}.`, ...(item.p.rechten.bron ? [`Bronnen: ${item.p.rechten.bron}`] : []), '',
].join('\r\n'), 'utf8');

const inhoudVan = (b) => { const r = Pakket.bestandRij(b.id), inhoud = r && Bestanden.lees(r.afdruk); if (!inhoud) throw weiger(410, 'weg', 'Dit bestand ontbreekt op de server. Neem contact met ons op, dan lossen we het op.'); return inhoud; };
// "leerling" bevat alleen wat voor leerlingen is. Ook als iemand een bestand verkeerd heeft ingedeeld: antwoorden gaan nooit mee.
const { isVeilig } = Pakket;
//   soort   pakket (alles), leerling (alleen voor leerlingen) of docent (alleen de docentversie)
//   mag     welke bestanden erin mogen: (les, bestand) => true of false. In het beheer is dat alles behalve "intern".
const NIET_INTERN = (_, b) => b.toegang !== 'intern';
function maakPakketzip(item, soort, mag = NIET_INTERN) {
  const hier = item.bestanden.filter((b) => mag(item, b)), leerling = hier.filter(isVeilig), alleen = soort === 'leerling', docent = hier.filter((b) => !isVeilig(b));
  if (soort === 'docent') return { naam: `${naamVan(item)}_docent_v${item.nummer}.zip`, soort: 'application/zip', inhoud: maakZip([{ naam: 'LEES-MIJ.txt', inhoud: leesMij(item, false, true) }, ...docent.map((b) => ({ naam: b.naam, inhoud: inhoudVan(b) }))], item.gewijzigd) };
  const delen = alleen ? leerling.map((b) => ({ naam: b.naam, inhoud: inhoudVan(b) })) : [...leerling.map((b) => ({ naam: `Voor leerlingen/${b.naam}`, inhoud: inhoudVan(b) })), ...docent.map((b) => ({ naam: `Voor de docent/${b.naam}`, inhoud: inhoudVan(b) }))];
  // Zitten er losse lessen in dit pakket? Dan komen die er helemaal bij, elk in een eigen map. Ook hier: geen antwoorden in de leerlingzip.
  for (const les of C.bevat(item)) for (const b of les.bestanden.filter((x) => mag(les, x))) { const goed = isVeilig(b), basis = `Losse lessen/${les.naam.replace(/[\\/:*?"<>|]/g, '-')}`; if (goed || !alleen) delen.push({ naam: alleen ? `${basis}/${b.naam}` : `${basis}/${goed ? 'Voor leerlingen' : 'Voor de docent'}/${b.naam}`, inhoud: inhoudVan(b) }); }
  return { naam: `${naamVan(item)}${alleen ? '_leerlingen' : ''}_v${item.nummer}.zip`, soort: 'application/zip', inhoud: maakZip([{ naam: 'LEES-MIJ.txt', inhoud: leesMij(item, alleen) }, ...delen], item.gewijzigd) };
}
const grootteVan = (bestanden) => bestanden.reduce((n, b) => n + b.grootte, 0);
// Wat krijgt deze bezoeker in de zip? Van dit materiaal, en van de losse lessen die in een pakket zitten.
function voorBezoeker(rechten, item) {
  const { mag, reden } = Toegang.beoordeel(rechten, item), leeg = new Set(), hier = mag ? Toegang.bestandenVoor(rechten, item) : leeg, delen = new Map(mag ? C.bevat(item).map((les) => [les.versie, Toegang.bestandenVoor(rechten, les, reden)]) : []);
  const kan = (x, b) => (x.versie === item.versie ? hier : delen.get(x.versie) ?? leeg).has(b.id), bestanden = mag ? [...item.bestanden.filter((b) => kan(item, b)), ...C.bevat(item).flatMap((x) => x.bestanden.filter((b) => kan(x, b)))] : [];
  return { mag, reden, kan, bestanden, leerling: bestanden.some(isVeilig), docent: bestanden.some(isVeilig) && item.bestanden.some((b) => kan(item, b) && !isVeilig(b)) };
}


// ==================== OPHALEN ====================

// Adres: /download/<versie>/pakket.zip, leerling.zip of docent.zip, of /download/<versie>/<bestand>
function haal(rechten, versieId, wat, tellen = true) {
  const item = C.versie(versieId), b = item?.bestanden.find((x) => x.id === wat);
  // Een gratis werkblad mag iedereen openen. Verder komt er niets mee: geen antwoorden, geen Word en geen zip.
  if (b && !item.ingetrokken && Toegang.bestandenVoor(rechten, item).get(b.id) === 'gratis') { const uit = { naam: b.naam, soort: Bestanden.SOORTEN[b.soort], inhoud: inhoudVan(b) }; if (tellen) tel(item.gratis ? 'download-gratis' : 'download-werkblad', item.id); return uit; }
  const uit = Toegang.beoordeel(rechten, item);
  if (uit.reden === 'onbekend') throw nietGevonden();
  if (uit.reden === 'ingetrokken') throw weiger(410, 'ingetrokken', `Deze les is teruggehaald. ${item.intrekreden} Heb je hem gekocht? Neem dan contact met ons op.`, { slug: item.slug });
  if (!uit.mag) throw weiger(403, 'betaald', item.pakket ? 'Dit lespakket is betaald. Koop het pakket, of neem het maandabonnement.' : 'Deze les is betaald. Koop de les, of neem het maandabonnement.', { slug: item.slug });
  // De les mag, maar dit ene bestand misschien niet
  if (b?.toegang === 'intern' && !Toegang.bestandenVoor(rechten, item).has(b.id)) throw nietGevonden();
  const v = voorBezoeker(rechten, item);
  if (b && !v.kan(item, b)) throw weiger(403, 'betaald', b.toegang === 'abonnement' ? 'Dit bestand hoort bij het maandabonnement. Het zit niet in je losse aankoop.' : 'Dit bestand zit niet in je aankoop.', { slug: item.slug });
  const bestand = ['pakket.zip', 'leerling.zip', 'docent.zip'].includes(wat) ? maakPakketzip(item, wat.slice(0, -4), v.kan) : b ? { naam: b.naam, soort: Bestanden.SOORTEN[b.soort], inhoud: inhoudVan(b) } : null;
  if (!bestand || !v.bestanden.length || (wat === 'leerling.zip' && !v.leerling) || (wat === 'docent.zip' && !v.docent)) throw nietGevonden();
  if (tellen) tel(`download-${uit.reden}`, item.id);
  return bestand;
}
// Het gratis werkblad, op een adres dat je mag delen: /werkblad/<les>.pdf. Zijn er meer gratis pdf's bij, dan hebben die een eigen adres.
// Hier kijken we niet naar rechten. Alleen wat voor iedereen open is, heeft hier een adres. Al het andere bestaat hier niet.
function werkblad(slug, bestandId = null, tellen = true) {
  const item = C.opSlug(slug), b = bestandId ? item?.open.find((x) => x.id === bestandId) : item?.werkblad;
  if (!b) return null;
  const inhoud = inhoudVan(b);
  if (tellen) tel('download-werkblad', item.id);
  return { naam: b.naam, soort: Bestanden.SOORTEN.pdf, inhoud, merk: `"${b.afdruk.slice(0, 24)}"` };
}
const werkbladAdres = (item, b = item.werkblad) => (b.id === item.werkblad?.id ? `/werkblad/${item.slug}.pdf` : `/werkblad/${item.slug}/${b.id}.pdf`);
// Alleen aantallen per dag. We bewaren niet wie iets heeft gedownload.
const tel = (soort, sleutel) => doe('INSERT INTO winkel_tellingen (dag, soort, sleutel, aantal) VALUES (?, ?, ?, 1) ON CONFLICT (dag, soort, sleutel) DO UPDATE SET aantal = aantal + 1', vandaag(), soort, sleutel);
const tellingen = (van, tot) => rijen('SELECT soort, sleutel, SUM(aantal) AS aantal FROM winkel_tellingen WHERE dag BETWEEN ? AND ? GROUP BY soort, sleutel', van, tot);

// Een voorbeeldplaatje is een apart, openbaar bestand. Alleen plaatjes die bij een gepubliceerde les horen, zijn te zien.
function plaat(id) {
  const b = rij("SELECT soort, afdruk FROM bestanden WHERE id = ? AND soort IN ('png', 'jpg')", id), inhoud = b && Bestanden.lees(b.afdruk);
  return inhoud ? { soort: Bestanden.SOORTEN[b.soort], inhoud, merk: `"${b.afdruk.slice(0, 24)}"` } : null;
}
const voorbeeld = (id) => (C.isVoorbeeld(id) ? plaat(id) : null);

module.exports = { maakZip, maakPakketzip, naamVan, isVeilig, grootteVan, voorBezoeker, werkblad, werkbladAdres, haal, tel, tellingen, voorbeeld, plaat };
