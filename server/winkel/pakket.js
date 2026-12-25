'use strict';

// Docentenbibliotheek: wat staat er in een lespakket, en is het klaar om te publiceren?
//
// Een lespakket is een gewone les in de bibliotheek (server/admin/bibliotheek.js), met de vorm "pakket".
// Publiceren, versies, inplannen, terugtrekken en archiveren werken dus precies zoals bij andere lessen.
// Alles wat alleen bij een lespakket hoort, staat in werk.pakket.

const zlib = require('node:zlib');
const { rij } = require('../database');
const { veld, kies, getal, dag, tel } = require('../admin/basis');
const Bestanden = require('../admin/bestanden');
const Openbaar = require('./openbaar');

const SOORTEN = { pakket: 'Compleet lespakket', reeks: 'Lessenreeks', les: 'Losse les', los: 'Los materiaal' };
const VAARDIGHEDEN = ['Reading', 'Writing', 'Listening', 'Speaking', 'Grammar', 'Vocabulary', 'Literature', 'Projects', 'Exam Preparation', 'Classroom Activities', 'Teacher Tools'];
const SCHOOLSOORTEN = { 'vmbo-bb': 'vmbo-bb (basis)', 'vmbo-kb': 'vmbo-kb (kader)', 'vmbo-gt': 'vmbo-gl/tl', havo: 'havo', vwo: 'vwo', isk: 'ISK' };
const KORT = { 'vmbo-bb': 'vmbo-bb', 'vmbo-kb': 'vmbo-kb', 'vmbo-gt': 'vmbo-gl/tl', havo: 'havo', vwo: 'vwo', isk: 'ISK' };
const ERK = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const THEMAS = { burgerschap: 'Burgerschap', brits: 'Britse cultuur', amerikaans: 'Amerikaanse cultuur', feestdagen: 'Feestdagen', actualiteit: 'Actualiteit', school: 'School en vrije tijd', werk: 'Werk en beroep' };
const WERKVORMEN = ['Zelfstandig', 'Tweetallen', 'Groepjes', 'Klassikaal', 'Rollenspel', 'Spel'];
// Welke bestanden horen erbij? Bij een compleet pakket zijn de eerste vijf verplicht.
const ROLLEN = {
  'werkblad-pdf': ['Werkblad om te printen', 'leerling', 'pdf'], 'werkblad-docx': ['Werkblad om aan te passen', 'leerling', 'docx'], dias: ['PowerPoint met notities', 'docent', 'pptx'],
  handleiding: ['Docentenhandleiding', 'docent', null], antwoorden: ['Antwoordmodel', 'docent', null],
  'dias-leerling': ['PowerPoint voor leerlingen', 'leerling', 'pptx'], steun: ['Versie met extra steun', 'leerling', null], uitdaging: ['Extra uitdaging', 'leerling', null], kaarten: ['Kaartjes', 'leerling', null], audio: ['Audio', 'leerling', 'mp3'], transcriptie: ['Uitgeschreven tekst van de audio', 'docent', null],
  'extra-leerling': ['Extra voor leerlingen', 'leerling', null], 'extra-docent': ['Extra voor de docent', 'docent', null],
};
const KERN = ['werkblad-pdf', 'werkblad-docx', 'dias', 'handleiding', 'antwoorden'];

const LEEG = { soort: 'pakket', samenvatting: '', doelen: [], schoolsoorten: [], leerjaren: [], erk: [], vaardigheden: [], onderwerpen: [], taalonderdeel: '', themas: [], werkvormen: [], lessen: 1, duur: null, voorbereiding: '', nodig: '', fasen: [], steun: '', uitdaging: '', rollen: {}, voorbeelden: [], rechten: { maker: '', bron: '', akkoord: false }, nagekeken: { op: null, door: '' }, uitzondering: '' };

const rij_ = (x, max) => (Array.isArray(x) ? x : []).slice(0, max);
const uit = (x, lijst) => lijst.filter((v) => rij_(x, 40).includes(v));
const regels = (x, naam, max, lengte) => rij_(typeof x === 'string' ? x.split('\n') : x, max).map((r) => veld(r, naam, { max: lengte, leeg: true })).filter(Boolean);

// Leest wat er is ingevuld. Alleen wat we kennen, komt in de database.
function lees(p = {}, bestanden = []) {
  const t = (waarde, naam, max) => veld(waarde, naam, { max, leeg: true });
  return {
    soort: kies(p.soort ?? 'pakket', Object.keys(SOORTEN), 'soort materiaal'), samenvatting: t(p.samenvatting, 'korte beschrijving', 220), doelen: regels(p.doelen, 'leerdoel', 6, 200),
    schoolsoorten: uit(p.schoolsoorten, Object.keys(SCHOOLSOORTEN)), leerjaren: uit(rij_(p.leerjaren, 10).map(Number), [1, 2, 3, 4, 5, 6]), erk: uit(p.erk, ERK), vaardigheden: uit(p.vaardigheden, VAARDIGHEDEN),
    onderwerpen: regels(p.onderwerpen, 'onderwerp', 12, 60), taalonderdeel: t(p.taalonderdeel, 'taalonderdeel', 60), themas: uit(p.themas, Object.keys(THEMAS)), werkvormen: uit(p.werkvormen, WERKVORMEN),
    lessen: getal(p.lessen ?? 1, 'Aantal lessen', { min: 1, max: 40 }), duur: p.duur === null || p.duur === undefined || p.duur === '' ? null : getal(p.duur, 'Minuten per les', { min: 1, max: 240 }),
    voorbereiding: t(p.voorbereiding, 'voorbereiding', 600), nodig: t(p.nodig, 'wat heb je nodig', 400), fasen: rij_(p.fasen, 20).map((f, i) => ({ naam: t(f?.naam, `naam van fase ${i + 1}`, 80), min: getal(f?.min ?? 0, `Minuten van fase ${i + 1}`, { min: 0, max: 240 }), wat: t(f?.wat, `uitleg van fase ${i + 1}`, 400), les: getal(f?.les ?? 1, `Les van fase ${i + 1}`, { min: 1, max: 40 }) })).filter((f) => f.naam),
    steun: t(p.steun, 'extra steun', 500), uitdaging: t(p.uitdaging, 'extra uitdaging', 500),
    rollen: Object.fromEntries(Object.entries(p.rollen ?? {}).filter(([id, rol]) => bestanden.includes(id) && Object.hasOwn(ROLLEN, rol))),
    voorbeelden: rij_(p.voorbeelden, 8).map((v) => ({ id: String(v?.id ?? ''), tekst: t(v?.tekst, 'uitleg bij het voorbeeld', 120) })).filter((v) => rij("SELECT 1 FROM bestanden WHERE id = ? AND soort IN ('png', 'jpg')", v.id)),
    rechten: { maker: t(p.rechten?.maker, 'maker', 120), bron: t(p.rechten?.bron, 'bron', 600), akkoord: p.rechten?.akkoord === true }, nagekeken: { op: dag(p.nagekeken?.op, 'datum van de controle', true), door: t(p.nagekeken?.door, 'wie heeft het nagekeken', 80) }, uitzondering: t(p.uitzondering, 'reden van de uitzondering', 300),
  };
}

const totaleDuur = (p) => (p.duur ? p.duur * p.lessen : null);
const bestandRij = (id) => rij('SELECT id, naam, soort, grootte, afdruk, doelgroep, versie, gearchiveerd_op FROM bestanden WHERE id = ?', id);


// ==================== HOE GROOT IS HET, EN ZIT ER IETS VERBORGEN IN? ====================

const onthouden = new Map();   // een bestand verandert nooit, dus één keer kijken is genoeg
function kijkIn(b) {
  if (onthouden.has(b.afdruk)) return onthouden.get(b.afdruk);
  const inhoud = Bestanden.lees(b.afdruk), info = { paginas: null, dias: null, verborgen: [], links: [] };
  if (inhoud) try { Object.assign(info, b.soort === 'pdf' ? kijkInPdf(inhoud) : ['docx', 'pptx'].includes(b.soort) ? kijkInOffice(inhoud, b.soort) : {}); } catch { info.verborgen.push('dit bestand kon niet helemaal worden nagekeken'); }
  onthouden.set(b.afdruk, info);
  return info;
}
function kijkInPdf(inhoud) {
  const tekst = inhoud.toString('latin1'), delen = [tekst];
  // Nieuwe pdf's bewaren hun inhoudsopgave in ingepakte stukken
  for (const m of tekst.matchAll(/\/Type\s*\/ObjStm[\s\S]{0,300}?stream\r?\n/g)) { const begin = m.index + m[0].length, eind = tekst.indexOf('endstream', begin); try { delen.push(zlib.inflateSync(inhoud.subarray(begin, eind)).toString('latin1')); } catch { /* een ander soort stuk */ } }
  const alles = delen.join('\n'), verborgen = [], links = [...alles.matchAll(/\/URI\s*\(((?:[^()\\]|\\.)*)\)/g)].map((m) => m[1].replace(/\\(.)/g, '$1'));
  if (/\/Subtype\s*\/(Text|FreeText|Highlight|Popup)\b/.test(alles)) verborgen.push('er staan opmerkingen in de pdf');
  return { paginas: (alles.match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length || null, verborgen, links };
}
const zonderXml = (x) => x.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
function kijkInOffice(inhoud, soort) {
  const delen = Bestanden.leesZip(inhoud), lees_ = (naam) => (delen.has(naam) ? delen.get(naam)().toString('utf8') : ''), namen = [...delen.keys()], verborgen = [], links = namen.filter((n) => /\.rels$/.test(n)).flatMap((n) => [...lees_(n).matchAll(/<Relationship\b[^>]*>/g)].filter(([r]) => /\/hyperlink"/.test(r) && /TargetMode="External"/.test(r)).map(([r]) => (r.match(/Target="([^"]*)"/)?.[1] ?? '').replaceAll('&amp;', '&')));
  const kern = lees_('docProps/core.xml'), app = lees_('docProps/app.xml');
  for (const [veldnaam, naam] of [['dc:description', 'opmerkingen'], ['cp:keywords', 'trefwoorden'], ['cp:lastModifiedBy', 'de naam van wie het bewaarde']]) { const w = kern.match(new RegExp(`<${veldnaam}[^>]*>([^<]+)<`))?.[1]; if (w && !/^(English Hub|PptxGenJS)$/.test(w.trim())) verborgen.push(`de eigenschappen bevatten ${naam}: “${w.trim().slice(0, 40)}”`); }
  if (soort === 'pptx') {
    const dias = namen.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    const dicht = dias.filter((n) => /<p:sld\b[^>]*\bshow="0"/.test(lees_(n))).length;
    if (dicht) verborgen.push(tel(dicht, 'verborgen dia', 'verborgen dia’s'));
    const notities = namen.filter((n) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n)).filter((n) => [...lees_(n).matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].some(([v]) => /type="body"/.test(v) && zonderXml(v))).length;
    if (notities) verborgen.push(tel(notities, 'dia met notities', 'dia’s met notities'));
    if (namen.some((n) => /^ppt\/comments\//.test(n))) verborgen.push('opmerkingen bij dia’s');
    return { dias: dias.length, verborgen, links };
  }
  const tekst = lees_('word/document.xml');
  if (namen.some((n) => /^word\/comments/.test(n)) && /<w:comment\b/.test(lees_('word/comments.xml'))) verborgen.push('opmerkingen in de kantlijn');
  if (/<w:vanish\s*\/>/.test(tekst)) verborgen.push('verborgen tekst');
  if (/<w:(ins|del)\s/.test(tekst)) verborgen.push('wijzigingen die nog worden bijgehouden');
  return { paginas: Number(app.match(/<Pages>(\d+)</)?.[1]) || null, verborgen, links };
}


// ==================== KLAAR OM TE PUBLICEREN? ====================

const isLink = (adres) => { try { const u = new URL(adres); return ['http:', 'https:', 'mailto:'].includes(u.protocol) && (u.protocol === 'mailto:' || /\.[a-z]{2,}$/i.test(u.hostname)); } catch { return false; } };
function keur(titel, w, lesId = null) {
  const p = { ...LEEG, ...w.pakket }, fout = [], let_op = [], mis = (n) => fout.push(n);
  if (!titel) mis('De titel ontbreekt.');
  if (p.samenvatting.length < 40) mis('Schrijf een korte beschrijving van minstens 40 tekens. Die staat op de kaart en in zoekmachines.');
  if (!p.doelen.length) mis('Er staat nog geen leerdoel bij.');
  if (!p.vaardigheden.length) mis('Kies minstens één vaardigheid.');
  if (!p.schoolsoorten.length) mis('Kies voor welke schoolsoort dit is.');
  if (!p.leerjaren.length && !p.schoolsoorten.includes('isk')) mis('Kies minstens één leerjaar.');
  if (!p.erk.length) mis('Kies minstens één ERK-niveau.');
  if (p.soort !== 'los') {
    if (!p.duur) mis('Vul in hoeveel minuten een les duurt.');
    if (!p.fasen.length) mis('De lesfasen met de tijd per fase ontbreken.');
    else for (let les = 1; les <= p.lessen; les++) { const som = p.fasen.filter((f) => f.les === les).reduce((n, f) => n + f.min, 0); if (p.duur && som !== p.duur) mis(`De fasen van les ${les} zijn samen ${som} minuten, maar de les duurt ${p.duur} minuten.`); }
    if (!p.voorbereiding) mis('Vul in welke voorbereiding nodig is.');
  }
  // ---- Bestanden ----
  const bestanden = w.bestanden.map(bestandRij), rolVan = (b) => p.rollen[b.id];
  if (!bestanden.length) mis('Er zitten nog geen bestanden bij.');
  const gratis = Boolean(lesId && rij('SELECT gratis FROM winkel_aanbod WHERE les_id = ?', lesId)?.gratis);
  for (const b of bestanden) {
    if (!b || !Bestanden.staatEr(b.afdruk)) { mis(`Het bestand ${b?.naam ?? 'zonder naam'} ontbreekt op de server.`); continue; }
    const rol = rolVan(b);
    if (!rol) mis(`Kies bij ${b.naam} wat voor bestand het is.`);
    else { const [naam, voor, soort] = ROLLEN[rol]; if (voor !== b.doelgroep) mis(`${b.naam}: “${naam}” hoort ${voor === 'docent' ? 'alleen voor docenten' : 'voor leerlingen'} te zijn.`); if (soort && soort !== b.soort) mis(`${b.naam}: “${naam}” moet een ${soort}-bestand zijn.`); }
    const { verborgen, links } = kijkIn(b), open = Openbaar.plekVan(b), kapot = links.filter((l) => !isLink(l));
    if (b.doelgroep === 'leerling' && verborgen.length) mis(`${b.naam} is voor leerlingen, maar er zit iets verborgen in: ${verborgen.join(', ')}.`);
    if (b.doelgroep === 'leerling' && /antwoord|answer|key|teacher|docent|nakijk|solution/i.test(b.naam)) mis(`${b.naam} is voor leerlingen, maar de naam lijkt op een antwoordmodel of docentbestand.`);
    if (open) (gratis ? let_op : fout).push(`${b.naam} staat ook in een openbare map van de website (${open}). ${gratis ? 'Dat kan, want dit pakket is gratis.' : 'Iedereen kan het daar gratis ophalen. Haal het daar eerst weg, of maak dit pakket gratis.'}`);
    if (kapot.length) mis(`In ${b.naam} staat een kapotte link: ${kapot[0].slice(0, 80) || 'een lege link'}.`);
    if (links.length > kapot.length) let_op.push(`In ${b.naam} ${links.length - kapot.length === 1 ? 'staat een link' : `staan ${links.length - kapot.length} links`} naar een andere website. Klik daar zelf een keer op: de server controleert dat niet.`);
    if (b.gearchiveerd_op) let_op.push(`Het bestand ${b.naam} staat in het archief.`);
  }
  if (new Set(bestanden.map((b) => b?.naam.toLowerCase())).size < bestanden.length) mis('Twee bestanden hebben dezelfde naam. In een zip kan dat niet.');
  if (['pakket', 'reeks'].includes(p.soort)) {
    const mist = KERN.filter((rol) => !Object.values(p.rollen).includes(rol)).map((rol) => ROLLEN[rol][0].toLowerCase());
    if (mist.length && !p.uitzondering) mis(`Dit is een compleet pakket, maar er ontbreekt: ${mist.join(', ')}. Voeg het toe, kies “Los materiaal”, of leg de uitzondering uit.`);
    if (mist.length && p.uitzondering) let_op.push(`Er ontbreekt: ${mist.join(', ')}. Je reden: ${p.uitzondering}`);
  }
  if (!bestanden.some((b) => b?.doelgroep === 'leerling') && p.soort !== 'los') mis('Er zit geen bestand voor leerlingen bij.');
  // ---- Voorbeelden ----
  if (!p.voorbeelden.length) mis('Er is nog geen voorbeeldplaatje. Bezoekers moeten het echte materiaal kunnen bekijken.');
  for (const v of p.voorbeelden) { const b = bestandRij(v.id); if (!b || !Bestanden.staatEr(b.afdruk)) mis('Een voorbeeldplaatje ontbreekt op de server.'); if (!v.tekst) mis('Schrijf bij elk voorbeeldplaatje wat erop staat. Dat leest een schermlezer voor.'); }
  // ---- Rechten en controle ----
  if (!p.rechten.maker) mis('Vul in wie dit materiaal heeft gemaakt.');
  if (!p.rechten.akkoord) mis('Bevestig dat je dit materiaal mag verspreiden en verkopen.');
  if (!p.nagekeken.op || !p.nagekeken.door) mis('Vul in wie de inhoud heeft nagekeken, en wanneer.');
  // Is er na de laatste controle een ander bestand in gezet? Dan zegt die controle niets over het nieuwe bestand.
  const nuOnline = lesId && rij('SELECT v.gegevens FROM bibliotheek b JOIN bibliotheekversies v ON v.id = b.versie_id WHERE b.id = ?', lesId), toen = nuOnline && JSON.parse(nuOnline.gegevens);
  if (toen && p.nagekeken.op && JSON.stringify(toen.pakket?.nagekeken) === JSON.stringify(p.nagekeken) && JSON.stringify(toen.bestanden) !== JSON.stringify(w.bestanden)) let_op.push('De bestanden zijn veranderd, maar de datum van de controle nog niet. Kijk de nieuwe bestanden na en pas de datum aan.');
  if (!p.steun && p.soort !== 'los') let_op.push('Er staat niet bij welke extra steun er is.');
  if (!p.uitdaging && p.soort !== 'los') let_op.push('Er staat niet bij welke extra uitdaging er is.');
  return { fout, let_op };
}

module.exports = { SOORTEN, VAARDIGHEDEN, SCHOOLSOORTEN, KORT, ERK, THEMAS, WERKVORMEN, ROLLEN, KERN, LEEG, lees, keur, kijkIn, totaleDuur, bestandRij };
