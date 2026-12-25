'use strict';

// Beheer: hoe gaat het met de server? Taken, storingen, back-ups en koppelingen.
//
// We tonen alleen wat de server echt weet. Is iets niet aangesloten? Dan staat er "Niet gekoppeld", en nooit "goed".
// Alleen taken die je veilig nog een keer kunt doen, hebben hier een knop.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { db, rij, rijen, doe } = require('../database');
const { nieuwId, nu } = require('../hulp');
const instellingen = require('../instellingen');
const Kopie = require('../kopie');
const { kopieMap } = require('../herstel');
const { weiger, kies, blader, tel, dagVan, toonDag } = require('./basis');
const { eis } = require('./rechten');
const Logboek = require('./logboek');
const Bestanden = require('./bestanden');

const { website, datamap } = instellingen;
const inGeheugen = instellingen.database === ':memory:';


// ==================== DE TAKEN ====================

// Kijkt bij elk bestand naar het begin en het einde. Zo hoeft de server geen honderden megabytes te lezen.
async function opentVlug(pad, soort) {
  const b = await fs.promises.open(pad);
  try {
    const { size } = await b.stat(), kop = Buffer.alloc(8), staart = Buffer.alloc(Math.min(size, 2048));
    if (size < 100) return false;
    await b.read(kop, 0, 8, 0);
    await b.read(staart, 0, staart.length, size - staart.length);
    return soort === 'pdf' ? kop.toString('latin1', 0, 5) === '%PDF-' && staart.toString('latin1').includes('%%EOF') : kop.readUInt32LE(0) === 0x04034b50 && staart.includes(Buffer.from([0x50, 0x4b, 5, 6]));
  } finally { await b.close(); }
}
const NODIG = { map: { 'Pre-A1': 'a1' } };
async function controleerDownloads() {
  const kapot = [];
  let aantal = 0;
  // Welke PowerPoints en werkbladen belooft de website? Dat staat in het overzicht van de lessen.
  const beloofd = JSON.parse(fs.readFileSync(path.join(website, 'lessen/overzicht.json'), 'utf8')).flatMap((n) => n.groepen.flatMap((g) => g.lessen.map((l) => ({ niveau: n.map === 'pre-a1' ? NODIG.map['Pre-A1'] : n.map, id: l.id }))));
  for (const { niveau, id } of beloofd) if (fs.existsSync(path.join(website, 'powerpoints', niveau)) && !fs.existsSync(path.join(website, 'powerpoints', niveau, `${id}.pptx`))) kapot.push({ naam: `powerpoints/${niveau}/${id}.pptx`, waarom: 'ontbreekt' });
  for (const hoofd of ['powerpoints', 'werkbladen']) {
    const map = path.join(website, hoofd);
    if (!fs.existsSync(map)) continue;
    const namen = (await fs.promises.readdir(map, { recursive: true })).filter((naam) => ['pdf', 'pptx', 'docx'].includes(naam.split('.').pop().toLowerCase()));
    aantal += namen.length;
    // Steeds zestien bestanden tegelijk, dan is het snel klaar
    for (let i = 0; i < namen.length; i += 16) await Promise.all(namen.slice(i, i + 16).map(async (naam) => { if (!await opentVlug(path.join(map, naam), naam.split('.').pop().toLowerCase()).catch(() => false)) kapot.push({ naam: `${hoofd}/${naam.replaceAll('\\', '/')}`, waarom: 'gaat niet open' }); }));
  }
  for (const b of Bestanden.alles()) { aantal += 1; const uit = Bestanden.controleer(b); if (!uit.goed) kapot.push({ naam: b.naam, waarom: uit.uitleg, bestand: b.id }); }
  return { goed: !kapot.length, melding: kapot.length ? `${tel(kapot.length, 'download werkt', 'downloads werken')} niet, van de ${aantal}.` : `Alle ${aantal} downloads zijn nagekeken.`, uitkomst: { aantal, kapot: kapot.slice(0, 200) } };
}
function maakKopie() {
  const kopie = Kopie.maakKopie();
  if (!kopie) throw new Error('In deze testomgeving is er geen database op de schijf. Er is dus niets om te kopiëren.');
  return { goed: true, melding: `De back-up ${kopie.naam} is gemaakt.`, uitkomst: kopie };
}
// Een back-up telt pas als hij ook echt open gaat. Daarom lezen we hem helemaal, zonder iets te veranderen.
function leesKopie() {
  const [kopie] = Kopie.lijst();
  if (!kopie) throw new Error('Er is nog geen back-up.');
  const proef = new DatabaseSync(path.join(kopieMap, kopie.naam), { readOnly: true });
  try {
    const goed = proef.prepare('PRAGMA quick_check').get().quick_check === 'ok', { n } = proef.prepare('SELECT COUNT(*) AS n FROM user').get();
    return { goed, melding: goed ? `De back-up ${kopie.naam} gaat open en klopt. Er staan ${tel(n, 'account', 'accounts')} in.` : `De back-up ${kopie.naam} is beschadigd.`, uitkomst: { naam: kopie.naam, accounts: n } };
  } finally { proef.close(); }
}
function rekenLogboek() {
  const uit = Logboek.controleer();
  return { goed: uit.goed, melding: uit.goed ? `Alle ${uit.aantal} regels van het logboek kloppen.` : `Regel ${uit.vanaf} van het logboek klopt niet. Iemand heeft het bestand buiten het programma om veranderd.`, uitkomst: uit };
}
const TAKEN = {
  downloads: { naam: 'Downloads controleren', uitleg: 'Kijkt of elke PowerPoint, pdf en Word-download er is en open gaat.', werk: controleerDownloads },
  'back-up': { naam: 'Back-up maken', uitleg: 'Maakt een nieuwe back-up van vandaag.', werk: maakKopie },
  'back-up-lezen': { naam: 'Laatste back-up nakijken', uitleg: 'Opent de nieuwste back-up en leest hem na. Er verandert niets.', werk: leesKopie },
  'logboek-narekenen': { naam: 'Logboek narekenen', uitleg: 'Controleert of er niets in het logboek is veranderd.', werk: rekenLogboek },
};
// Deze komen vanzelf in de lijst. Opnieuw doen kan hier niet, want dan kan er iets dubbel gebeuren.
const ANDERE = { 'les publiceren': 'Ingeplande les publiceren', storing: 'Storing bij een aanvraag', opslaan: 'Opslaan mislukt' };

async function start(ik, soort) {
  eis(ik, 'instellingen');
  kies(soort, Object.keys(TAKEN), 'taak');
  if (rij("SELECT 1 FROM taken WHERE soort = ? AND status = 'bezig' AND gemaakt > ?", soort, nu() - 600000)) throw weiger(409, 'bezig', 'Deze taak loopt al. Wacht tot hij klaar is.');
  return voer(soort, ik.id);
}
async function voer(soort, wie = null) {
  const id = nieuwId();
  doe("INSERT INTO taken (id, soort, status, gemaakt, gemaakt_door) VALUES (?, ?, 'bezig', ?, ?)", id, soort, nu(), wie);
  let uit;
  try { uit = await TAKEN[soort].werk(); } catch (fout) { uit = { goed: false, melding: fout.message.slice(0, 300), uitkomst: null }; }
  doe('UPDATE taken SET status = ?, melding = ?, uitkomst = ?, klaar_op = ? WHERE id = ?', uit.goed ? 'gelukt' : 'mislukt', uit.melding, uit.uitkomst && JSON.stringify(uit.uitkomst), nu(), id);
  return { id, goed: uit.goed, melding: uit.melding };
}
// Een onverwachte fout in de server. We bewaren welk soort aanvraag het was, en hoe vaak. Nooit wat iemand had getypt.
function telStoring(methode, pad) {
  try {
    const soort = /^(PUT|POST) \/api\/werk/.test(`${methode} ${pad}`) ? 'opslaan' : 'storing', wat = `${methode} ${pad}`;
    const open = rijen("SELECT id, uitkomst FROM taken WHERE soort = ? AND status = 'mislukt' AND gemaakt > ?", soort, nu() - 3600000).map((t) => ({ id: t.id, ...JSON.parse(t.uitkomst) })).find((t) => t.wat === wat);
    if (open) doe('UPDATE taken SET uitkomst = ?, melding = ?, klaar_op = ? WHERE id = ?', JSON.stringify({ wat, keer: open.keer + 1 }), `${wat} ging ${open.keer + 1} keer mis in een uur.`, nu(), open.id);
    else doe("INSERT INTO taken (id, soort, status, melding, uitkomst, gemaakt, klaar_op) VALUES (?, ?, 'mislukt', ?, ?, ?, ?)", nieuwId(), soort, `${wat} ging mis.`, JSON.stringify({ wat, keer: 1 }), nu(), nu());
  } catch { /* ook de database doet het niet: dan staat de fout alleen in het venster van de server */ }
}

const naamVan = (soort) => TAKEN[soort]?.naam ?? ANDERE[soort] ?? soort;
// Een mislukte taak is opgelost als dezelfde taak later wel is gelukt. Een storing verdwijnt na een week uit de lijst.
const OPEN = "t.status = 'mislukt' AND t.gemaakt > ? AND NOT EXISTS (SELECT 1 FROM taken x WHERE x.soort = t.soort AND x.status = 'gelukt' AND x.gemaakt > t.gemaakt)";
function taken(ik, vraag) {
  eis(ik, 'instellingen');
  const waar = [], waarden = [];
  if (vraag.stand === 'mislukt') { waar.push(OPEN); waarden.push(nu() - 7 * 86400000); }
  if (vraag.soort) { waar.push('t.soort = ?'); waarden.push(vraag.soort); }
  const uit = blader(vraag, { kies: 't.*, u.name AS door', van: 'taken t LEFT JOIN user u ON u.id = t.gemaakt_door', waar, waarden, zoekIn: ['t.melding'], sorteer: { gemaakt: 't.gemaakt', soort: 't.soort' }, standaard: 'gemaakt af' });
  return { ...uit, rijen: uit.rijen.map((t) => ({ id: t.id, soort: t.soort, naam: naamVan(t.soort), status: t.status, melding: t.melding, gemaakt: t.gemaakt, klaar: t.klaar_op, door: t.door ?? 'De server zelf', herhaal: Object.hasOwn(TAKEN, t.soort), uitkomst: t.uitkomst && JSON.parse(t.uitkomst) })) };
}
const laatste = (soort, status = null) => { const t = rij(`SELECT * FROM taken WHERE soort = ? AND status ${status ? '=' : '<>'} ? ORDER BY gemaakt DESC, rowid DESC`, soort, status ?? 'bezig'); return t && { ...t, uitkomst: t.uitkomst && JSON.parse(t.uitkomst) }; };


// ==================== HOE GAAT HET? ====================

// stand: goed, let op, fout, niet gekoppeld, onbekend
function gezondheid(ik) {
  eis(ik, 'instellingen');
  const uit = [], zet = (naam, stand, uitleg, extra = {}) => uit.push({ naam, stand, uitleg, ...extra });
  const kopie = Kopie.lijst()[0], gelezen = laatste('back-up-lezen', 'gelukt'), dagen = kopie && Math.floor((nu() - kopie.tijd) / 86400000);
  if (inGeheugen) zet('Back-up', 'onbekend', 'Deze server bewaart zijn gegevens alleen in het geheugen. Dat gebeurt alleen bij automatische tests.');
  else if (!kopie) zet('Back-up', 'fout', 'Er is nog geen back-up.', { taak: 'back-up' });
  else zet('Back-up', dagen > 1 ? 'fout' : gelezen?.uitkomst?.naam === kopie.naam ? 'goed' : 'let op', `De nieuwste back-up is ${kopie.naam}. ${gelezen ? `Aantoonbaar goed: ${gelezen.uitkomst.naam}, nagekeken op ${toonDag(dagVan(gelezen.klaar_op))}.` : 'Er is nog geen back-up nagekeken.'}`, { laatste: kopie.tijd, taak: gelezen?.uitkomst?.naam === kopie.naam ? 'back-up' : 'back-up-lezen' });
  const { quick_check: klopt } = db.prepare('PRAGMA quick_check(1)').get(), bladen = db.prepare('PRAGMA page_count').get().page_count * db.prepare('PRAGMA page_size').get().page_size;
  zet('Database', klopt === 'ok' ? 'goed' : 'fout', klopt === 'ok' ? `De database klopt en is ${Math.max(1, Math.round(bladen / 1048576))} MB groot.` : 'De database is beschadigd. Zet een back-up terug.');
  if (!inGeheugen) { const s = fs.statfsSync(datamap), vrij = Math.round(s.bavail * s.bsize / 1073741824 * 10) / 10; zet('Vrije ruimte op de schijf', vrij < 1 ? 'fout' : vrij < 5 ? 'let op' : 'goed', `Er is nog ${String(vrij).replace('.', ',')} GB vrij.`); }
  const downloads = laatste('downloads');
  zet('Downloads', !downloads ? 'onbekend' : downloads.status === 'gelukt' ? 'goed' : 'fout', downloads ? `${downloads.melding} Gecontroleerd op ${toonDag(dagVan(downloads.klaar_op))}.` : 'De downloads zijn nog niet gecontroleerd.', { laatste: downloads?.klaar_op, taak: 'downloads' });
  const opslaan = rij("SELECT COUNT(*) AS n FROM taken WHERE soort = 'opslaan' AND gemaakt > ?", nu() - 7 * 86400000).n, storing = rij("SELECT COUNT(*) AS n FROM taken WHERE soort = 'storing' AND gemaakt > ?", nu() - 7 * 86400000).n;
  zet('Opslaan van werk', opslaan ? 'fout' : 'goed', opslaan ? `Opslaan ging mis in ${tel(opslaan, 'uur', 'uren')} van de laatste zeven dagen.` : 'De server heeft de laatste zeven dagen geen fout bij het opslaan gezien. Valt het internet van een leerling weg, dan ziet de server dat niet.');
  if (storing) zet('Andere storingen', 'let op', `Er waren ${tel(storing, 'soort storing', 'soorten storingen')} in de laatste zeven dagen. Kijk bij de mislukte taken.`);
  const les = rij("SELECT COUNT(*) AS n, MIN(gepland_op) AS eerst FROM bibliotheek WHERE status = 'ingepland'"), c = rij("SELECT COUNT(*) AS n, MIN(ingang) AS eerst FROM contractwijzigingen WHERE status = 'gepland'");
  zet('Wachtrij', 'goed', les.n + c.n ? `${les.n ? `${tel(les.n, 'les wacht', 'lessen wachten')} op publicatie, de eerste op ${toonDag(dagVan(les.eerst))}. ` : ''}${c.n ? `${tel(c.n, 'contractwijziging wacht', 'contractwijzigingen wachten')}, de eerste op ${toonDag(c.eerst)}.` : ''}`.trim() : 'Er wacht niets.');
  return { onderdelen: uit, koppelingen: koppelingen(), taken: Object.entries(TAKEN).map(([soort, t]) => { const l = laatste(soort); return { soort, naam: t.naam, uitleg: t.uitleg, laatste: l && { status: l.status, op: l.klaar_op, melding: l.melding } }; }), kopieen: Kopie.lijst().map((k) => ({ naam: k.naam, tijd: k.tijd, grootte: k.grootte })), map: inGeheugen ? null : kopieMap };
}
// Koppelingen met iets buiten de server. "waar" zegt waar je het geheim instelt. Het geheim zelf zie je hier nooit.
function koppelingen() {
  const ms = instellingen.microsoft, gelukt = rij('SELECT MAX(login_gelukt_op) AS op FROM scholen').op, AI = require('./generators').dienstStand();
  const niet = (naam, uitleg, waar = '') => ({ naam, stand: 'niet gekoppeld', uitleg, waar, laatste: null });
  return [
    { naam: 'Inloggen met Microsoft', stand: ms ? (gelukt ? 'goed' : 'let op') : 'niet gekoppeld', laatste: gelukt, uitleg: ms ? (gelukt ? 'Ingesteld, en inloggen is gelukt.' : 'Ingesteld, maar er heeft nog niemand met succes ingelogd.') : 'Niet ingesteld op deze server.', waar: 'Bij je hosting, bij de instellingen van de server: MS_CLIENT_ID, MS_CLIENT_SECRET en MS_TENANT_ID.' },
    niet('Entree Federatie', 'Nog niet gebouwd. Daarvoor is eerst een aansluiting bij Kennisnet nodig.'),
    niet('E-mail', 'Er is geen e-mail. Codes, offertes en antwoorden geef je zelf door.'),
    { naam: 'AI-dienst', stand: 'niet gekoppeld', uitleg: AI.uitleg, waar: '', laatste: null },
    niet('Boekhouding', 'Je maakt facturen in je eigen boekhouding. Hier leg je alleen het nummer en bedrag vast.'),
    niet('Betaalprovider', 'Er is geen betaalprovider. Betalingen voer je met de hand in.'),
    niet('Bewaking van buitenaf', 'Niemand krijgt vanzelf een bericht als de server uitvalt. Je hosting kan het adres /gezond in de gaten houden.', 'Bij je hosting, bij “health check”.'),
  ];
}
// Verzoeknummers en downloads hoeven we niet lang te bewaren
function ruimOp() {
  doe('DELETE FROM verzoeken WHERE op < ?', nu() - 2 * 86400000);
  doe('DELETE FROM downloads WHERE verloopt < ?', nu() - 86400000);
  doe('DELETE FROM beheersessies WHERE sessie_id NOT IN (SELECT id FROM session)');
  doe("UPDATE taken SET status = 'mislukt', melding = 'De server stopte voordat deze taak klaar was.', klaar_op = ? WHERE status = 'bezig' AND gemaakt < ?", nu(), nu() - 3600000);
}

module.exports = { TAKEN, start, voer, taken, laatste, gezondheid, koppelingen, telStoring, ruimOp };
