'use strict';

// Docentenbibliotheek: wat staat er in een lespakket, en is het klaar om te publiceren?
//
// Een lespakket is een gewone les in de bibliotheek (server/admin/bibliotheek.js), met de vorm "pakket".
// Publiceren, versies, inplannen, terugtrekken en archiveren werken dus precies zoals bij andere lessen.
// Alles wat alleen bij een lespakket hoort, staat in werk.pakket.

const zlib = require('node:zlib');
const { rij, rijen } = require('../database');
const { veld, kies, getal, dag, tel } = require('../admin/basis');
const Bestanden = require('../admin/bestanden');
const Openbaar = require('./openbaar');

const SOORTEN = { pakket: 'Compleet lespakket', reeks: 'Lessenreeks', les: 'Losse les', los: 'Los materiaal' };
const VAARDIGHEDEN = ['Reading', 'Writing', 'Listening', 'Speaking', 'Grammar', 'Use of English', 'Vocabulary', 'Literature', 'Projects', 'Exam Preparation', 'Classroom Activities', 'Teacher Tools'];
const SCHOOLSOORTEN = { 'vmbo-bb': 'vmbo-bb (basis)', 'vmbo-kb': 'vmbo-kb (kader)', 'vmbo-gt': 'vmbo-gl/tl', havo: 'havo', vwo: 'vwo', isk: 'ISK' };
const KORT = { 'vmbo-bb': 'vmbo-bb', 'vmbo-kb': 'vmbo-kb', 'vmbo-gt': 'vmbo-gl/tl', havo: 'havo', vwo: 'vwo', isk: 'ISK' };
const ERK = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const THEMAS = { burgerschap: 'Burgerschap', brits: 'Britse cultuur', amerikaans: 'Amerikaanse cultuur', feestdagen: 'Feestdagen', actualiteit: 'Actualiteit', school: 'School en vrije tijd', werk: 'Werk en beroep' };
const WERKVORMEN = ['Zelfstandig', 'Tweetallen', 'Groepjes', 'Klassikaal', 'Rollenspel', 'Spel', 'Gesprek', 'Kort vertellen'];
// Welke bestanden horen erbij? Bij een compleet pakket zijn de eerste vijf verplicht.
const ROLLEN = {
  'werkblad-pdf': ['Werkblad om te printen', 'leerling', 'pdf'], 'werkblad-docx': ['Werkblad om aan te passen', 'leerling', 'docx'], dias: ['PowerPoint met notities', 'docent', 'pptx'],
  handleiding: ['Docentenhandleiding', 'docent', null], 'handleiding-docx': ['Docentenhandleiding om aan te passen', 'docent', 'docx'], antwoorden: ['Antwoordmodel', 'docent', null], tekst: ['Alleen de teksten', 'leerling', 'pdf'], opdrachten: ['Alleen de opdrachten', 'leerling', 'pdf'], 'antwoorden-docx': ['Antwoordmodel om aan te passen', 'docent', 'docx'],
  'dias-leerling': ['PowerPoint voor leerlingen', 'leerling', 'pptx'], steun: ['Versie met extra steun', 'leerling', null], uitdaging: ['Extra uitdaging', 'leerling', null], kaarten: ['Kaartjes', 'leerling', null], audio: ['Audio', 'leerling', 'mp3'], transcriptie: ['Uitgeschreven tekst van de audio', 'docent', null],
  'rol-a': ['Kaart voor rol A', 'leerling', 'pdf'], 'rol-b': ['Kaart voor rol B', 'leerling', 'pdf'],   // van een spreekopdracht: elke leerling krijgt één kaart
  'extra-leerling': ['Extra voor leerlingen', 'leerling', null], 'extra-docent': ['Extra voor de docent', 'docent', null],
};
// Alleen voor leerlingen? Dan moeten het bestand én de rol dat allebei zeggen. Een verkeerd ingedeeld antwoordmodel valt zo altijd af.
const isVeilig = (b) => (b.voor ?? b.doelgroep) === 'leerling' && ROLLEN[b.rol]?.[1] === 'leerling';
const REGISTERS = ['Formeel', 'Semiformeel', 'Informeel', 'Neutraal'];
const KERN = ['werkblad-pdf', 'werkblad-docx', 'dias', 'handleiding', 'antwoorden'];

const LEEG = { soort: 'pakket', samenvatting: '', doelen: [], schoolsoorten: [], leerjaren: [], erk: [], vaardigheden: [], onderwerpen: [], taalonderdeel: '', themas: [], werkvormen: [], lessen: 1, duur: null, voorbereiding: '', nodig: '', fasen: [], steun: '', uitdaging: '', rollen: {}, voorbeelden: [], rechten: { maker: '', bron: '', akkoord: false }, nagekeken: { op: null, door: '' }, uitzondering: '',
  // Extra gegevens. Ze staan alleen op de website als ze zijn ingevuld.
  //   punten     het gecontroleerde totaal, voor de knop "Bereken cijfer"
  //   oefening   de les op het scherm. Die komt altijd uit de bron, je kunt hem niet zelf typen.
  //   luister    de luisterles op het scherm: de vragen, en apart daarvan de gegevens voor de docent. Ook die komen altijd uit de bron.
  //   spreek     de spreekopdracht op het scherm: kaart A, kaart B en de docentaanwijzingen, elk apart. Ook die komen altijd uit de bron.
  //   bevat      losse lessen die in dit pakket zitten: de nummers van hun versies
  zoekwoorden: [], tekstsoorten: [], strategieen: [], genre: '', register: '', publiek: '', taak: '', woorden: null, punten: null, examen: '', onderdeel: '', oefening: null, luister: null, spreek: null, bevat: [] };

// Een compleet pakket of een reeks is een lespakket. Al het andere is een losse les. Dat bepaalt de prijs en de woorden op de knoppen.
const isLespakket = (p) => ['pakket', 'reeks'].includes(p?.soort);
const woorden = (p) => (isLespakket(p) ? { naam: 'lespakket', deze: 'dit pakket', Deze: 'Dit lespakket', al: 'Alle lespakketten', plek: '/lespakketten', prijs: 'los' } : { naam: 'les', deze: 'deze les', Deze: 'Deze les', al: 'Al het lesmateriaal', plek: '/lesmateriaal', prijs: 'les' });

const rij_ = (x, max) => (Array.isArray(x) ? x : []).slice(0, max);
const uit = (x, lijst) => lijst.filter((v) => rij_(x, 40).includes(v));
const regels = (x, naam, max, lengte) => rij_(typeof x === 'string' ? x.split('\n') : x, max).map((r) => veld(r, naam, { max: lengte, leeg: true })).filter(Boolean);

// De les op het scherm: welke pagina, en welke lesbestanden horen daarbij? Van elk bestand bewaren we de afdruk, dus elke versie houdt haar eigen inhoud.
function leesOefening(o) {
  if (!o || typeof o !== 'object' || !/^[a-z0-9/-]{3,120}$/.test(o.sleutel ?? '') || !/^(les|leesles|schrijfles)\.html\?[\w=&/-]{3,120}$/.test(o.start ?? '')) return null;
  return { sleutel: o.sleutel, start: o.start, data: Object.fromEntries(Object.entries(o.data ?? {}).filter(([pad, merk]) => /^[a-z0-9/-]+\.json$/.test(pad) && /^[\w-]{20,64}$/.test(merk)).slice(0, 12)) };
}

// De luisterles op het scherm. De vragen en de antwoorden staan in twee aparte bestanden: zo kunnen de antwoorden nooit per ongeluk meegaan.
function leesLuister(l) {
  const afdruk = (x) => /^[\w-]{20,64}$/.test(x ?? '');
  if (!l || typeof l !== 'object' || !/^[a-z0-9-]{3,120}$/.test(l.id ?? '') || !afdruk(l.leerling) || !afdruk(l.docent) || !Number.isInteger(l.duur) || l.duur < 1000 || l.duur > 3600000) return null;
  return { id: l.id, leerling: l.leerling, docent: l.docent, duur: l.duur, accent: veld(l.accent, 'accent', { max: 80, leeg: true }) };
}

// De spreekopdracht op het scherm. Kaart A, kaart B en de docentaanwijzingen staan in drie aparte bestanden. Zo kan de ene rol nooit per ongeluk
// meegaan met de andere, en kunnen de docentaanwijzingen nooit meegaan met een kaart.
function leesSpreek(s) {
  const afdruk = (x) => /^[\w-]{20,64}$/.test(x ?? '');
  if (!s || typeof s !== 'object' || !/^[a-z0-9-]{3,120}$/.test(s.id ?? '') || ![s.a, s.b, s.docent].every(afdruk) || !['Gesprek', 'Kort vertellen'].includes(s.vorm) || !['A', 'B'].includes(s.begint) || !Number.isInteger(s.nummer) || s.nummer < 1 || s.nummer > 999) return null;
  return { id: s.id, nummer: s.nummer, vorm: s.vorm, begint: s.begint, spreektijd: Number.isInteger(s.spreektijd) && s.spreektijd > 0 && s.spreektijd <= 600 ? s.spreektijd : null, a: s.a, b: s.b, docent: s.docent };
}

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
    zoekwoorden: regels(p.zoekwoorden, 'zoekwoord', 20, 200), tekstsoorten: regels(p.tekstsoorten, 'tekstsoort', 8, 60), strategieen: regels(p.strategieen, 'leesstrategie', 12, 60), genre: t(p.genre, 'genre', 60), register: REGISTERS.includes(p.register) ? p.register : '', publiek: t(p.publiek, 'voor wie de tekst is', 160), taak: t(p.taak, 'taak', 200),
    woorden: Array.isArray(p.woorden) && p.woorden.length === 2 && p.woorden.every((n) => n !== '' && n !== null) ? p.woorden.map((n) => getal(n, 'Aantal woorden', { min: 1, max: 5000 })) : null, punten: p.punten === null || p.punten === undefined || p.punten === '' ? null : getal(p.punten, 'Puntentotaal', { min: 1, max: 1000 }), examen: t(p.examen, 'examen', 60), onderdeel: t(p.onderdeel, 'onderdeel', 80),
    oefening: leesOefening(p.oefening), luister: leesLuister(p.luister), spreek: leesSpreek(p.spreek), bevat: [...new Set(rij_(p.bevat, 30).map(String))].filter((id) => rij("SELECT 1 FROM bibliotheekversies WHERE id = ? AND json_extract(gegevens, '$.vorm') = 'pakket' AND json_extract(gegevens, '$.pakket.soort') IN ('les', 'los')", id)),
  };
}

const totaleDuur = (p) => (p.duur ? p.duur * p.lessen : null);
const bestandRij = (id) => rij('SELECT id, naam, soort, grootte, afdruk, doelgroep, versie, gearchiveerd_op, controle FROM bestanden WHERE id = ?', id);


// ==================== HOE GROOT IS HET, EN ZIT ER IETS VERBORGEN IN? ====================

const onthouden = new Map();   // een bestand verandert nooit, dus één keer kijken is genoeg
function kijkIn(b) {
  if (onthouden.has(b.afdruk)) return onthouden.get(b.afdruk);
  // Bij het inlezen van een collectie hebben we dit al opgeschreven. Dan hoeven we het bestand niet nog een keer te openen.
  const alGezien = b.controle ? JSON.parse(b.controle).info : null, inhoud = alGezien ? null : Bestanden.lees(b.afdruk), info = alGezien ?? kijkInInhoud(inhoud, b.soort);
  onthouden.set(b.afdruk, info);
  return info;
}
function kijkInInhoud(inhoud, soort) {
  const info = { paginas: null, dias: null, verborgen: [], links: [] };
  if (inhoud) try { Object.assign(info, soort === 'pdf' ? kijkInPdf(inhoud) : ['docx', 'pptx'].includes(soort) ? kijkInOffice(inhoud, soort) : ['png', 'jpg'].includes(soort) ? { maat: maatVan(inhoud, soort) } : {}); } catch { info.verborgen.push('dit bestand kon niet helemaal worden nagekeken'); }
  return info;
}
// Hoe groot is een plaatje? Dan houdt de pagina alvast ruimte vrij en verspringt er niets.
function maatVan(b, soort) {
  if (soort === 'png') return { breed: b.readUInt32BE(16), hoog: b.readUInt32BE(20) };
  for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) break; if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) return { breed: b.readUInt16BE(i + 7), hoog: b.readUInt16BE(i + 5) }; i += 2 + b.readUInt16BE(i + 2); }
  return { breed: 800, hoog: 600 };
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
  for (const [veldnaam, naam] of [['dc:description', 'opmerkingen'], ['cp:keywords', 'trefwoorden'], ['cp:lastModifiedBy', 'de naam van wie het bewaarde']]) { const w = kern.match(new RegExp(`<${veldnaam}[^>]*>([^<]+)<`))?.[1]; if (w && !/^(English Hub|PptxGenJS|python-docx|generated by python-docx)$/i.test(w.trim())) verborgen.push(`de eigenschappen bevatten ${naam}: “${w.trim().slice(0, 40)}”`); }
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
  // Staat er dat er nul woorden in zitten? Dan is dit blok nooit ingevuld, en klopt het aantal pagina's ook niet.
  return { paginas: /<Words>0</.test(app) ? null : Number(app.match(/<Pages>(\d+)</)?.[1]) || null, verborgen, links };
}


// ==================== KLAAR OM TE PUBLICEREN? ====================

const isLink = (adres) => { try { const u = new URL(adres); return ['http:', 'https:', 'mailto:'].includes(u.protocol) && (u.protocol === 'mailto:' || /\.[a-z]{2,}$/i.test(u.hostname)); } catch { return false; } };
function keur(titel, w, lesId = null) {
  const p = { ...LEEG, ...w.pakket }, fout = [], let_op = [], mis = (n) => fout.push(n);
  if (!titel) mis('De titel ontbreekt.');
  if (p.samenvatting.length < 40) mis('Schrijf een korte beschrijving van minstens 40 tekens. Die staat op de kaart en in zoekmachines.');
  if (!p.doelen.length) mis('Er staat nog geen leerdoel bij.');
  if (!p.vaardigheden.length) mis('Kies minstens één vaardigheid.');
  // Bij een losse les weten we de schoolsoort of de klas soms niet. Dan zeggen we dat eerlijk, en verzinnen we niets.
  const groot = isLespakket(p), klas = groot ? mis : (n) => let_op.push(n);
  if (!p.schoolsoorten.length) klas(groot ? 'Kies voor welke schoolsoort dit is.' : 'De schoolsoort is niet ingevuld. Op de kaart staat dan alleen het niveau.');
  if (!p.leerjaren.length && !p.schoolsoorten.includes('isk')) klas(groot ? 'Kies minstens één leerjaar.' : 'Het leerjaar is niet ingevuld.');
  if (!p.erk.length) mis('Kies minstens één ERK-niveau.');
  if (groot) {
    if (!p.duur) mis('Vul in hoeveel minuten een les duurt.');
    if (!p.fasen.length) mis('De lesfasen met de tijd per fase ontbreken.');
    else for (let les = 1; les <= p.lessen; les++) { const som = p.fasen.filter((f) => f.les === les).reduce((n, f) => n + f.min, 0); if (p.duur && som !== p.duur) mis(`De fasen van les ${les} zijn samen ${som} minuten, maar de les duurt ${p.duur} minuten.`); }
    if (!p.voorbereiding) mis('Vul in welke voorbereiding nodig is.');
  }
  // ---- Bestanden ----
  const bestanden = w.bestanden.map(bestandRij), rolVan = (b) => p.rollen[b.id];
  if (!bestanden.length) mis('Er zitten nog geen bestanden bij.');
  const gratis = Boolean(lesId && rij('SELECT gratis FROM winkel_aanbod WHERE les_id = ?', lesId)?.gratis); let openbaar = 0;
  // Een werkblad dat jij gratis hebt gemaakt, mag best ook ergens anders openbaar staan
  const vrij = new Set(lesId ? rijen("SELECT bestand_id FROM winkel_bestandstoegang WHERE les_id = ? AND toegang = 'gratis'", lesId).map((r) => r.bestand_id) : []);
  // De titel van de les staat vaak in de bestandsnaam. Een les over "Short answers" mag dus best zo heten.
  const zonderTitel = titel ? titel.replace(/\s*:\s*/g, ', ').replace(/[?*"<>|“”]/g, '').trim() : '-';
  for (const b of bestanden) {
    if (!b || !Bestanden.staatEr(b.afdruk)) { mis(`Het bestand ${b?.naam ?? 'zonder naam'} ontbreekt op de server.`); continue; }
    const rol = rolVan(b);
    if (!rol) mis(`Kies bij ${b.naam} wat voor bestand het is.`);
    else { const [naam, voor, soort] = ROLLEN[rol]; if (voor !== b.doelgroep) mis(`${b.naam}: “${naam}” hoort ${voor === 'docent' ? 'alleen voor docenten' : 'voor leerlingen'} te zijn.`); if (soort && soort !== b.soort) mis(`${b.naam}: “${naam}” moet een ${soort}-bestand zijn.`); }
    const { verborgen, links } = kijkIn(b), open = Openbaar.plekVan(b), kapot = links.filter((l) => !isLink(l));
    if (b.doelgroep === 'leerling' && verborgen.length) mis(`${b.naam} is voor leerlingen, maar er zit iets verborgen in: ${verborgen.join(', ')}.`);
    if (b.doelgroep === 'leerling' && /antwoord|answer|\bkey\b|[-_ ]key[-_ .]|teacher|docent|nakijk|solution/i.test(b.naam.replace(zonderTitel, ''))) mis(`${b.naam} is voor leerlingen, maar de naam lijkt op een antwoordmodel of docentbestand.`);
    if (open && vrij.has(b.id)) { /* dit bestand is al gratis */ } else if (open && Openbaar.telt(p)) (gratis ? let_op : fout).push(`${b.naam} staat ook in een openbare map van de website (${open}). ${gratis ? 'Dat kan, want dit is gratis.' : `Iedereen kan het daar gratis ophalen. ${b.soort === 'mp3' ? 'Zet de opname bij het tabblad Bestanden op gratis, of haal hem daar eerst weg.' : 'Haal het daar eerst weg, of maak dit materiaal gratis.'}`}`); else if (open) openbaar++;
    if (kapot.length) mis(`In ${b.naam} staat een kapotte link: ${kapot[0].slice(0, 80) || 'een lege link'}.`);
    if (links.length > kapot.length) let_op.push(`In ${b.naam} ${links.length - kapot.length === 1 ? 'staat een link' : `staan ${links.length - kapot.length} links`} naar een andere website. Klik daar zelf een keer op: de server controleert dat niet.`);
    if (b.gearchiveerd_op) let_op.push(`Het bestand ${b.naam} staat in het archief.`);
  }
  if (openbaar && !gratis) let_op.push('Dit materiaal staat ook nog gratis op de oude openbare website. In de testomgeving mag je het proefverkopen. Op een echte server blijft de verkoop dicht tot jij bevestigt dat het daar weg is.');
  if (new Set(bestanden.map((b) => b?.naam.toLowerCase())).size < bestanden.length) mis('Twee bestanden hebben dezelfde naam. In een zip kan dat niet.');
  if (['pakket', 'reeks'].includes(p.soort)) {
    const mist = KERN.filter((rol) => !Object.values(p.rollen).includes(rol)).map((rol) => ROLLEN[rol][0].toLowerCase());
    if (mist.length && !p.uitzondering) mis(`Dit is een compleet pakket, maar er ontbreekt: ${mist.join(', ')}. Voeg het toe, kies “Los materiaal”, of leg de uitzondering uit.`);
    if (mist.length && p.uitzondering) let_op.push(`Er ontbreekt: ${mist.join(', ')}. Je reden: ${p.uitzondering}`);
  }
  if (!bestanden.some((b) => b?.doelgroep === 'leerling') && p.soort !== 'los') mis('Er zit geen bestand voor leerlingen bij.');
  // ---- Losse lessen in dit pakket ----
  if (p.bevat.length && !groot) mis('Alleen in een lespakket kunnen losse lessen zitten.');
  for (const id of p.bevat) { const v = rij('SELECT v.les_id, v.nummer, b.titel, b.versie_id FROM bibliotheekversies v JOIN bibliotheek b ON b.id = v.les_id WHERE v.id = ?', id); if (!v) mis('Een losse les in dit pakket bestaat niet meer.'); else if (v.versie_id !== id) let_op.push(`In dit pakket zit versie ${v.nummer} van “${v.titel}”. Er is een nieuwere. Kies hem opnieuw als je die wilt.`); if (v && gratis && !rij('SELECT gratis FROM winkel_aanbod WHERE les_id = ?', v.les_id)?.gratis) let_op.push(`Dit pakket is gratis. Iedereen krijgt dus ook “${v.titel}”, terwijl die les los geld kost.`); }
  // ---- Voorbeelden ----
  // Een plaatje van een spreekkaart zou de hele betaalde kaart laten zien. Bezoekers bekijken dan de gratis opdrachten.
  const spreekpakket = groot && p.bevat.some((id) => rij("SELECT 1 FROM bibliotheekversies WHERE id = ? AND json_extract(gegevens, '$.pakket.spreek.id') IS NOT NULL", id));
  if (!p.voorbeelden.length && (p.spreek || spreekpakket)) let_op.push(p.spreek ? 'Er is geen voorbeeldplaatje. Dat is zo bedoeld: op een plaatje van een kaart staat meteen de hele opdracht.' : 'Er is geen voorbeeldplaatje. Bezoekers kunnen de gratis spreekopdrachten uit dit pakket bekijken.');
  else if (!p.voorbeelden.length) mis('Er is nog geen voorbeeldplaatje. Bezoekers moeten het echte materiaal kunnen bekijken.');
  for (const v of p.voorbeelden) { const b = bestandRij(v.id); if (!b || !Bestanden.staatEr(b.afdruk)) mis('Een voorbeeldplaatje ontbreekt op de server.'); if (!v.tekst) mis('Schrijf bij elk voorbeeldplaatje wat erop staat. Dat leest een schermlezer voor.'); }
  // ---- Rechten en controle ----
  if (!p.rechten.maker) mis('Vul in wie dit materiaal heeft gemaakt.');
  if (!p.rechten.akkoord) mis('Bevestig dat je dit materiaal mag verspreiden en verkopen.');
  if (p.punten === null && !groot && !p.spreek) let_op.push('Er staat geen puntentotaal bij. De knop “Bereken cijfer” komt dan niet bij deze les.');
  if (!p.nagekeken.op || !p.nagekeken.door) mis('Vul in wie de inhoud heeft nagekeken, en wanneer.');
  // Is er na de laatste controle een ander bestand in gezet? Dan zegt die controle niets over het nieuwe bestand.
  const nuOnline = lesId && rij('SELECT v.gegevens FROM bibliotheek b JOIN bibliotheekversies v ON v.id = b.versie_id WHERE b.id = ?', lesId), toen = nuOnline && JSON.parse(nuOnline.gegevens);
  if (toen && p.nagekeken.op && JSON.stringify(toen.pakket?.nagekeken) === JSON.stringify(p.nagekeken) && JSON.stringify(toen.bestanden) !== JSON.stringify(w.bestanden)) let_op.push('De bestanden zijn veranderd, maar de datum van de controle nog niet. Kijk de nieuwe bestanden na en pas de datum aan.');
  if (!p.steun && groot) let_op.push('Er staat niet bij welke extra steun er is.');
  if (!p.uitdaging && groot) let_op.push('Er staat niet bij welke extra uitdaging er is.');
  return { fout, let_op };
}

module.exports = { SOORTEN, VAARDIGHEDEN, SCHOOLSOORTEN, KORT, ERK, THEMAS, WERKVORMEN, ROLLEN, KERN, REGISTERS, LEEG, isLespakket, isVeilig, woorden, lees, keur, kijkIn, kijkInInhoud, totaleDuur, bestandRij };
