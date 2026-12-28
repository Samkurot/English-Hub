'use strict';

// Beheer: bestanden bij lessen, zoals een PowerPoint of een werkblad.
//
//   - Een bestand krijgt de naam van zijn eigen inhoud (een afdruk). Dezelfde inhoud staat er dus één keer.
//   - Een nieuwe versie komt ernaast te staan. Een gepubliceerde les houdt het bestand dat erbij hoorde.
//   - Bij het uploaden kijkt de server of het bestand echt is wat het zegt, en of het open kan.
//   - De bestanden staan naast de database, nooit in de map van de website. Zonder recht krijg je ze niet, ook niet met de link.

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nu, nietGevonden } = require('../hulp');
const instellingen = require('../instellingen');
const { mis, weiger, kies, schoon, blader, afdruk, tel } = require('./basis');
const { eisEen, heeft } = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');

const GROOTST = 20 * 1024 * 1024;
const SOORTEN = {
  mp3: 'audio/mpeg', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

// ---------- Bewaren ----------
// Bij de automatische tests blijft alles in het geheugen

const map = path.join(instellingen.datamap, 'bestanden'), geheugen = instellingen.database === ':memory:' ? new Map() : null;
function zet(merk, inhoud) {
  if (geheugen) return geheugen.set(merk, inhoud);
  fs.mkdirSync(map, { recursive: true });
  const doel = path.join(map, merk);
  if (!fs.existsSync(doel)) { fs.writeFileSync(`${doel}.nieuw`, inhoud); fs.renameSync(`${doel}.nieuw`, doel); }
}
const staatEr = (merk) => (geheugen ? geheugen.has(merk) : fs.existsSync(path.join(map, merk)));
// Voor gegevens die bij een les horen maar geen download zijn, zoals de vragen van een oefening op het scherm
const merkVan = (inhoud) => afdruk(inhoud.toString('base64'));
const bewaarInhoud = (inhoud) => { const merk = merkVan(inhoud); zet(merk, inhoud); return merk; };
const lees = (merk) => { if (geheugen) return geheugen.get(merk) ?? null; try { return fs.readFileSync(path.join(map, merk)); } catch { return null; } };


// ==================== KAN DIT BESTAND OPEN? ====================

// Een Word- of PowerPoint-bestand is een zip met losse stukjes. We lezen de inhoudsopgave en pakken elk stukje uit.
function leesZip(b) {
  let eind = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (b.readUInt32LE(i) === 0x06054b50) { eind = i; break; }
  if (eind < 0) throw new Error('het bestand is niet compleet');
  const aantal = b.readUInt16LE(eind + 10), delen = new Map();
  let plek = b.readUInt32LE(eind + 16), totaal = 0;
  for (let i = 0; i < aantal; i++) {
    if (b.readUInt32LE(plek) !== 0x02014b50) throw new Error('de inhoudsopgave klopt niet');
    const [manier, crc, klein, groot, naamLengte, extra, opmerking, begin] = [b.readUInt16LE(plek + 10), b.readUInt32LE(plek + 16), b.readUInt32LE(plek + 20), b.readUInt32LE(plek + 24), b.readUInt16LE(plek + 28), b.readUInt16LE(plek + 30), b.readUInt16LE(plek + 32), b.readUInt32LE(plek + 42)];
    totaal += groot;
    if (totaal > 300 * 1024 * 1024) throw new Error('het bestand wordt te groot als je het uitpakt');
    const naam = b.toString('utf8', plek + 46, plek + 46 + naamLengte);
    delen.set(naam, () => {
      const start = begin + 30 + b.readUInt16LE(begin + 26) + b.readUInt16LE(begin + 28), stuk = b.subarray(start, start + klein);
      const uit = manier === 0 ? stuk : zlib.inflateRawSync(stuk, { maxOutputLength: groot + 1 });
      if (uit.length !== groot || zlib.crc32(uit) !== crc) throw new Error(`het onderdeel ${naam} is beschadigd`);
      return uit;
    });
    plek += 46 + naamLengte + extra + opmerking;
  }
  return delen;
}
// Sommige makers zetten een herkomstlabel in hun pdf ("Content Credentials", de open standaard C2PA). Dat is een blokje gegevens over de maker en het
// programma, geen bestand dat opengaat. Alleen precies zo'n label mag. Elke andere bijlage blijft verboden, en gratis kan zo'n pdf ook niet zijn.
const zonderHerkomst = (tekst) => tekst.replace(/<<([^<>]{0,300})>>\s*stream\r?\n[\s\S]{4}jumb[\s\S]{4}jumdc2pa/g, (alles, kop) => (kop.includes('/Subtype /application#2Fc2pa') && !kop.includes('/Filter') ? '' : alles));
const OFFICE = { docx: 'word/document.xml', pptx: 'ppt/presentation.xml' };
function opent(inhoud, soort) {
  try {
    if (soort === 'pdf') {
      const staart = inhoud.toString('latin1', Math.max(0, inhoud.length - 2048));
      const plek = Number(staart.match(/startxref\s+(\d+)\s+%%EOF/)?.[1]);
      if (inhoud.toString('latin1', 0, 5) !== '%PDF-') throw new Error('dit is geen pdf');
      if (!plek || plek >= inhoud.length || !/^(xref|\d+\s+\d+\s+obj)/.test(inhoud.toString('latin1', plek, plek + 30).trim())) throw new Error('de pdf is niet compleet');
      if (/\/(JavaScript|Launch|EmbeddedFile)\b/.test(zonderHerkomst(inhoud.toString('latin1')))) throw new Error('er zit een programma of een ander bestand in de pdf');
      return { goed: true, uitleg: 'Het begin, het einde en de inhoudsopgave van de pdf kloppen.' };
    }
    if (OFFICE[soort]) {
      if (inhoud.readUInt32LE(0) !== 0x04034b50) throw new Error(`dit is geen ${soort}`);
      const delen = leesZip(inhoud);
      if (!delen.has('[Content_Types].xml') || !delen.has(OFFICE[soort])) throw new Error(`dit is geen ${soort}`);
      if ([...delen.keys()].some((naam) => /vbaProject|\.exe$|\.js$|\.vbs$/i.test(naam))) throw new Error('er zit een programma (macro) in');
      for (const haal of delen.values()) haal();
      const paginas = [...delen.keys()].filter((naam) => /^ppt\/slides\/slide\d+\.xml$/.test(naam)).length;
      if (soort === 'pptx' && !paginas) throw new Error('er staan geen dia’s in');
      return { goed: true, uitleg: `Alle ${delen.size} onderdelen zijn uitgepakt en kloppen${paginas ? `. Er zijn ${tel(paginas, 'dia', 'dia’s')}` : ''}.` };
    }
    if (soort === 'mp3') { if (inhoud.toString('latin1', 0, 3) !== 'ID3' && !(inhoud[0] === 0xff && (inhoud[1] & 0xe0) === 0xe0)) throw new Error('dit is geen mp3'); return { goed: true, uitleg: 'Het begin van de audio klopt. Luister zelf of het geluid goed is.' }; }
    const beeld = soort === 'png' ? inhoud.toString('latin1', 1, 4) === 'PNG' && inhoud.toString('latin1', inhoud.length - 8, inhoud.length - 4) === 'IEND' : inhoud.readUInt16BE(0) === 0xffd8 && inhoud.readUInt16BE(inhoud.length - 2) === 0xffd9;
    if (!beeld) throw new Error('de afbeelding is niet compleet');
    return { goed: true, uitleg: 'De afbeelding is compleet.' };
  } catch (fout) { return { goed: false, uitleg: `Dit bestand gaat niet open: ${fout.message.length > 90 ? 'het is beschadigd' : fout.message}.` }; }
}


// ==================== LIJST, UPLOADEN EN GEBRUIK ====================

const RECHT = ['redactie', 'publicatie'];
// Waar wordt dit bestand gebruikt? In een concept, of in een gepubliceerde versie.
function gebruikVan(id) {
  const inWerk = rijen("SELECT b.id, b.titel FROM bibliotheek b WHERE EXISTS (SELECT 1 FROM json_each(b.werk, '$.bestanden') x WHERE x.value = ?) OR EXISTS (SELECT 1 FROM json_each(b.werk, '$.pakket.voorbeelden') x WHERE json_extract(x.value, '$.id') = ?)", id, id).map((b) => ({ id: b.id, titel: b.titel, waar: 'werkversie' }));
  const inVersie = rijen("SELECT b.id, b.titel, v.nummer, b.versie_id = v.id AS nu FROM bibliotheekversies v JOIN bibliotheek b ON b.id = v.les_id WHERE EXISTS (SELECT 1 FROM json_each(v.gegevens, '$.bestanden') x WHERE x.value = ?) OR EXISTS (SELECT 1 FROM json_each(v.gegevens, '$.pakket.voorbeelden') x WHERE json_extract(x.value, '$.id') = ?)", id, id).map((v) => ({ id: v.id, titel: v.titel, waar: `versie ${v.nummer}${v.nu ? ', nu gepubliceerd' : ''}` }));
  return [...inWerk, ...inVersie];
}
const netjes = (b) => ({ id: b.id, groep: b.groep_id, versie: b.versie, naam: b.naam, soort: b.soort, grootte: b.grootte, doelgroep: b.doelgroep, controle: JSON.parse(b.controle), archief: b.gearchiveerd_op, gemaakt: b.gemaakt, gebruik: gebruikVan(b.id) });
function lijst(ik, vraag) {
  eisEen(ik, RECHT);
  const waar = ['b.versie = (SELECT MAX(x.versie) FROM bestanden x WHERE x.groep_id = b.groep_id)'], waarden = [];
  if (vraag.stand === 'archief') waar.push('b.gearchiveerd_op IS NOT NULL'); else if (vraag.stand === 'kapot') { waar.pop(); waar.push("json_extract(b.controle, '$.goed') = 0"); } else waar.push('b.gearchiveerd_op IS NULL');
  if (vraag.soort) { waar.push('b.soort = ?'); waarden.push(vraag.soort); }
  if (vraag.doelgroep) { waar.push('b.doelgroep = ?'); waarden.push(vraag.doelgroep); }
  const uit = blader(vraag, { kies: 'b.*', van: 'bestanden b', waar, waarden, zoekIn: ['b.naam'], sorteer: { naam: 'b.naam COLLATE NOCASE', gemaakt: 'b.gemaakt', grootte: 'b.grootte' }, standaard: 'gemaakt af' });
  return { ...uit, rijen: uit.rijen.map(netjes) };
}
function bekijk(ik, id) {
  eisEen(ik, RECHT);
  const b = rij('SELECT * FROM bestanden WHERE id = ?', String(id ?? ''));
  if (!b) throw nietGevonden();
  return { ...netjes(b), versies: rijen('SELECT * FROM bestanden WHERE groep_id = ? ORDER BY versie DESC', b.groep_id).map(netjes) };
}
function upload(ik, zoek, inhoud) {
  eisEen(ik, RECHT);
  const naam = schoon(zoek.get('naam')).replace(/[\\/:*?"<>|]/g, '-').slice(0, 120), soort = naam.toLowerCase().split('.').pop().replace('jpeg', 'jpg');
  if (!Object.hasOwn(SOORTEN, soort) || naam.length < 5) throw mis('Dit soort bestand kan niet. Kies een pdf, docx, pptx, mp3, png of jpg.');
  const doelgroep = kies(zoek.get('doelgroep'), ['docent', 'leerling'], 'voor wie dit bestand is');
  if (!inhoud.length) throw mis('Dit bestand is leeg.');
  if (inhoud.length > GROOTST) throw weiger(413, 'te-groot', 'Dit bestand is te groot. Er past maximaal 20 MB in.');
  const controle = opent(inhoud, soort);
  if (!controle.goed) throw mis(controle.uitleg);
  const oud = zoek.get('groep') ? rij('SELECT * FROM bestanden WHERE groep_id = ? ORDER BY versie DESC', zoek.get('groep')) : null;
  if (zoek.get('groep') && !oud) throw nietGevonden();
  const merk = afdruk(inhoud.toString('base64')), id = nieuwId();
  if (oud?.afdruk === merk && oud.doelgroep === doelgroep) return { id: oud.id, groep: oud.groep_id, versie: oud.versie, zelfde: true };
  const zelfde = rij('SELECT naam FROM bestanden WHERE afdruk = ? AND gearchiveerd_op IS NULL', merk);
  zet(merk, inhoud);
  samen(() => {
    doe('INSERT INTO bestanden (id, groep_id, versie, naam, soort, grootte, afdruk, doelgroep, controle, gemaakt, gemaakt_door) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, oud?.groep_id ?? id, (oud?.versie ?? 0) + 1, naam, soort, inhoud.length, merk, doelgroep, JSON.stringify({ ...controle, op: nu(), info: require('../winkel/pakket').kijkInInhoud(inhoud, soort) }), nu(), ik.id);
    leg(ik, { handeling: oud ? 'nieuwe versie van bestand geüpload' : 'bestand geüpload', soort: 'bestand', id, na: { naam, doelgroep } });
  });
  return { id, groep: oud?.groep_id ?? id, versie: (oud?.versie ?? 0) + 1, controle, dubbel: zelfde?.naam ?? null };
}
// Hetzelfde als uploaden, maar dan voor een hele collectie tegelijk. In het logboek komt één regel per les, niet één per bestand.
// "groep" is het bestand dat er al was: dan wordt dit een nieuwe versie daarvan.
function neem(ik, { naam, doelgroep, inhoud, groep = null }) {
  const soort = naam.toLowerCase().split('.').pop(), oud = groep ? rij('SELECT * FROM bestanden WHERE groep_id = ? ORDER BY versie DESC', groep) : null, merk = afdruk(inhoud.toString('base64'));
  if (!Object.hasOwn(SOORTEN, soort)) throw mis('Dit soort bestand kan niet.');
  if (oud?.afdruk === merk && oud.doelgroep === doelgroep && oud.naam === naam) return { id: oud.id, groep: oud.groep_id, zelfde: true };
  const controle = opent(inhoud, soort), id = nieuwId();
  if (!controle.goed) throw mis(`${naam}: ${controle.uitleg}`);
  zet(merk, inhoud);
  doe('INSERT INTO bestanden (id, groep_id, versie, naam, soort, grootte, afdruk, doelgroep, controle, gemaakt, gemaakt_door) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, oud?.groep_id ?? id, (oud?.versie ?? 0) + 1, naam, soort, inhoud.length, merk, doelgroep, JSON.stringify({ ...controle, op: nu(), info: require('../winkel/pakket').kijkInInhoud(inhoud, soort) }), nu(), ik.id);
  return { id, groep: oud?.groep_id ?? id, zelfde: false };
}
// Kijkt een bestand opnieuw na, bijvoorbeeld als iemand zegt dat het niet opent
function controleer(b) {
  const inhoud = lees(b.afdruk), uit = !inhoud ? { goed: false, uitleg: 'Het bestand staat niet meer op de schijf van de server.' } : afdruk(inhoud.toString('base64')) !== b.afdruk ? { goed: false, uitleg: 'Het bestand op de schijf is veranderd of beschadigd.' } : opent(inhoud, b.soort);
  doe('UPDATE bestanden SET controle = ? WHERE id = ?', JSON.stringify({ ...uit, op: nu(), info: JSON.parse(b.controle).info }), b.id);
  return uit;
}
const alles = () => rijen('SELECT * FROM bestanden');

voegToe({
  'bestand-archiveren': {
    kijk(ik, { bestand }) { eisEen(ik, ['publicatie']); const b = bekijk(ik, bestand), nuGebruikt = b.versies.flatMap((v) => v.gebruik); return { titel: 'Bestand archiveren', knop: 'Zet in het archief', object: { soort: 'bestand', id: b.id, naam: b.naam }, gevolgen: ['Je kunt dit bestand niet meer kiezen bij een nieuwe les.', ...(nuGebruikt.length ? [`Het wordt nog gebruikt in: ${[...new Set(nuGebruikt.map((g) => `${g.titel} (${g.waar})`))].join(', ')}.`, 'In een les die al gepubliceerd is, blijft het bestand gewoon werken.'] : ['Het wordt nergens gebruikt.'])], aantallen: [['Plekken waar het wordt gebruikt', nuGebruikt.length]], herstel: 'Ja.', kan: !b.archief, waarom: 'Dit bestand staat al in het archief.' }; },
    doe(ik, { bestand }) { const { groep } = bekijk(ik, bestand); doe('UPDATE bestanden SET gearchiveerd_op = ? WHERE groep_id = ?', nu(), groep); return { na: { stand: 'archief' } }; },
  },
  'bestand-herstellen': {
    kijk(ik, { bestand }) { eisEen(ik, ['publicatie']); const b = bekijk(ik, bestand); return { titel: 'Bestand uit het archief halen', knop: 'Herstel', object: { soort: 'bestand', id: b.id, naam: b.naam }, gevolgen: ['Je kunt dit bestand weer kiezen bij een les.'], herstel: 'Ja.', kan: Boolean(b.archief), waarom: 'Dit bestand staat niet in het archief.' }; },
    doe(ik, { bestand }) { const { groep } = bekijk(ik, bestand); doe('UPDATE bestanden SET gearchiveerd_op = NULL WHERE groep_id = ?', groep); return { na: { stand: 'open' } }; },
  },
});

// ---------- Downloaden ----------

const stuur = (b) => { const inhoud = lees(b.afdruk); if (!inhoud) throw weiger(410, 'weg', 'Dit bestand ontbreekt op de server. De beheerder krijgt hier een melding van.'); return { bestand: { naam: b.naam, soort: SOORTEN[b.soort], inhoud } }; };
function download(ik, id) {
  const b = rij('SELECT * FROM bestanden WHERE id = ?', String(id ?? ''));
  if (!b) throw nietGevonden();
  if (!RECHT.some((r) => heeft(ik, r))) require('./bibliotheek').eisBestand(ik, b);   // een docent of leerling: alleen bij een les die van hen is
  return stuur(b);
}

module.exports = { leesZip, stuur, SOORTEN, GROOTST, opent, lijst, bekijk, upload, controleer, alles, download, gebruikVan, lees, staatEr, merkVan, bewaarInhoud, neem };
