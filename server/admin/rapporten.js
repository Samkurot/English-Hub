'use strict';

// Beheer: gebruik en rapportages.
//
//   - Actief is iemand die echt iets deed: een les klaarzetten, nakijken, een opdracht maken of inleveren. Alleen inloggen telt niet.
//   - Pilots staan apart. Een voorbeeld dat een beheerder bekijkt, telt nergens mee.
//   - Resultaten van leerlingen staan er alleen in groepen van tien of meer, en afgerond. Zo kun je niemand terugvinden,
//     ook niet door twee filters met elkaar te vergelijken.

const { rij, rijen } = require('../database');
const { nietGevonden } = require('../hulp');
const { vandaag, plusDagen, beginVan, eindVan, blader, dag } = require('./basis');
const { grens, heeft } = require('./rechten');
const Instellen = require('./instellen');
const Functies = require('./functies');

const VAARDIGHEDEN = { lezen: ['Lezen', ['reading', 'text']], schrijven: ['Schrijven', ['writing', 'writing-practice']], grammatica: ['Grammatica', ['grammar', 'worksheet']], bibliotheek: ['Centrale bibliotheek', ['library']] };
const KLEINST = 10;

function leesVraag(ik, vraag) {
  const g = grens(ik, 'rapporten');
  if (g.leeg) throw nietGevonden();
  const jaar = Instellen.schooljaarVan(vandaag()), [soort, naam] = String(vraag.periode ?? '').split(':');
  let van = plusDagen(vandaag(), -29), tot = vandaag(), titel = 'de laatste 30 dagen', sleutel = '30';
  if (soort === '7') { van = plusDagen(vandaag(), -6); titel = 'de laatste 7 dagen'; sleutel = '7'; }
  if (soort === 'schooljaar') { const j = Instellen.schooljaarMet(naam) ?? jaar; ({ start: van, eind: tot } = j); titel = `schooljaar ${j.naam}`; sleutel = `schooljaar:${j.naam}`; }
  if (soort === 'eigen') { van = dag(vraag.van, 'Van'); tot = dag(vraag.tot, 'Tot en met'); if (tot < van) [van, tot] = [tot, van]; titel = 'eigen periode'; sleutel = 'eigen'; }
  // Welke scholen tellen mee?
  const waar = [g.sql('s.id')], waarden = [...g.waarden], filter = (sql, ...w) => { waar.push(sql); waarden.push(...w); };
  if (vraag.school) filter('s.id = ?', vraag.school);
  if (vraag.schooltype) filter('s.soort = ?', vraag.schooltype);
  if (vraag.pakket) filter("EXISTS (SELECT 1 FROM contracten c WHERE c.school_id = s.id AND c.status = 'actief' AND c.pakket = ? AND ? BETWEEN c.start_op AND c.eind_op)", vraag.pakket, vandaag());
  const scholen = rijen(`SELECT s.id FROM scholen s WHERE ${waar.join(' AND ')}`, ...waarden).map((s) => s.id);
  const modules = Object.hasOwn(VAARDIGHEDEN, vraag.vaardigheid ?? '') ? VAARDIGHEDEN[vraag.vaardigheid][1] : null, niveau = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(vraag.niveau) ? vraag.niveau : null;
  return { van, tot, titel, sleutel, scholen, tijd: [beginVan(van), eindVan(tot)], modules, niveau };
}
// Een filter op het soort lesmateriaal
const metMateriaal = (v) => ({ sql: `(? IS NULL OR m.module IN (SELECT value FROM json_each(?))) AND (? IS NULL OR m.niveau = ? OR (? = 'A1' AND m.niveau = 'PRE-A1'))`, waarden: [v.modules && 'x', JSON.stringify(v.modules ?? []), v.niveau, v.niveau, v.niveau] });

// Alle losse handelingen in de periode: wie, welke school, wat. Hieruit komen alle tellingen, dus ze kloppen met elkaar.
function bron(v) {
  const f = metMateriaal(v), [a, z] = v.tijd, scholen = JSON.stringify(v.scholen), IN = 'IN (SELECT value FROM json_each(?))';
  const pogingen = `FROM pogingen p JOIN profielen f ON f.gebruiker_id = p.leerling_id JOIN materiaal m ON m.id = p.materiaal_id WHERE f.school_id ${IN} AND ${f.sql}`;
  const uitgaven = `FROM uitgaven u JOIN klassen k ON k.id = u.klas_id WHERE k.school_id ${IN} AND EXISTS (SELECT 1 FROM varianten v JOIN onderdelen o ON o.variant_id = v.id JOIN materiaal m ON m.id = o.materiaal_id WHERE v.uitgave_id = u.id AND ${f.sql})`;
  return {
    leerlingen: { sql: `SELECT DISTINCT p.leerling_id AS wie, f.school_id AS school ${pogingen} AND (p.begonnen_op BETWEEN ? AND ? OR p.opgeslagen_op BETWEEN ? AND ? OR p.ingeleverd_op BETWEEN ? AND ?)`, waarden: [scholen, ...f.waarden, a, z, a, z, a, z] },
    inzendingen: { sql: `SELECT p.id AS wie, f.school_id AS school, m.module, p.ingeleverd_op AS op ${pogingen} AND p.onderdeel_id IS NOT NULL AND p.ingeleverd_op BETWEEN ? AND ?`, waarden: [scholen, ...f.waarden, a, z] },
    klaargezet: { sql: `SELECT u.id AS wie, k.school_id AS school ${uitgaven} AND u.gemaakt BETWEEN ? AND ?`, waarden: [scholen, ...f.waarden, a, z] },
    docenten: { sql: `SELECT u.gemaakt_door AS wie, k.school_id AS school ${uitgaven} AND u.gemaakt BETWEEN ? AND ? UNION SELECT b.docent_id AS wie, f.school_id AS school FROM beoordelingen b JOIN pogingen p ON p.id = b.poging_id JOIN profielen f ON f.gebruiker_id = b.docent_id JOIN materiaal m ON m.id = p.materiaal_id WHERE f.school_id ${IN} AND ${f.sql} AND b.gewijzigd BETWEEN ? AND ?`, waarden: [scholen, ...f.waarden, a, z, scholen, ...f.waarden, a, z] },
    wacht: { sql: `SELECT p.id AS wie, f.school_id AS school ${pogingen} AND p.onderdeel_id IS NOT NULL AND p.status = 'ingeleverd' AND NOT EXISTS (SELECT 1 FROM beoordelingen b WHERE b.poging_id = p.id AND b.vrijgegeven_op IS NOT NULL)`, waarden: [scholen, ...f.waarden] },
  };
}
const tel = (b) => rij(`SELECT COUNT(DISTINCT wie) AS n FROM (${b.sql})`, ...b.waarden).n;

// Ingekochte en bezette plaatsen van vandaag. Pilots apart.
function plaatsen(scholen, soort) {
  const c = rijen("SELECT id, plaatsen FROM contracten WHERE status = 'actief' AND soort = ? AND ? BETWEEN start_op AND eind_op AND school_id IN (SELECT value FROM json_each(?))", soort, vandaag(), JSON.stringify(scholen));
  const bezet = rij('SELECT COUNT(DISTINCT contract_id || leerling_id) AS n FROM plaatsen WHERE vrij_op IS NULL AND contract_id IN (SELECT value FROM json_each(?))', JSON.stringify(c.map((x) => x.id))).n;
  return { contracten: c.length, ingekocht: c.reduce((som, x) => som + x.plaatsen, 0), bezet };
}

function overzicht(ik, vraag) {
  const v = leesVraag(ik, vraag), b = bron(v), scholen = JSON.stringify(v.scholen), betaald = plaatsen(v.scholen, 'betaald'), pilot = plaatsen(v.scholen, 'pilot');
  const smal = Boolean(v.modules || v.niveau);
  const inlog = rij('SELECT COUNT(DISTINCT i.gebruiker_id) AS n FROM inlogdagen i JOIN profielen p ON p.gebruiker_id = i.gebruiker_id WHERE p.school_id IN (SELECT value FROM json_each(?)) AND i.dag BETWEEN ? AND ?', scholen, v.van, v.tot).n;
  const actief = rij(`SELECT COUNT(DISTINCT school) AS n FROM (${[b.leerlingen, b.docenten].map((x) => `SELECT school FROM (${x.sql})`).join(' UNION ')})`, ...b.leerlingen.waarden, ...b.docenten.waarden).n;
  const k = (sleutel, naam, waarde, definitie, naar = { pagina: 'gebruik-scholen' }, extra = {}) => ({ sleutel, naam, waarde, definitie, naar, ...extra });
  return {
    periode: { van: v.van, tot: v.tot, naam: v.titel, sleutel: v.sleutel }, scholen: v.scholen.length, fictief: rij('SELECT COUNT(*) AS n FROM scholen WHERE fictief = 1 AND id IN (SELECT value FROM json_each(?))', scholen).n,
    keuzes: { periodes: [['30', 'Laatste 30 dagen'], ['7', 'Laatste 7 dagen'], ...Instellen.schooljaren().map((j) => [`schooljaar:${j.naam}`, `Schooljaar ${j.naam}`]), ['eigen', 'Zelf kiezen']], vaardigheden: Object.entries(VAARDIGHEDEN).map(([s, [n]]) => [s, n]), pakketten: Functies.VOLGORDE.map((p) => [p, Functies.PAKKETNAAM[p]]) },
    cijfers: [
      k('scholen', 'Actieve scholen', actief, 'Scholen waar in deze periode minstens één docent of leerling echt iets deed.'),
      k('docenten', 'Actieve docenten', tel(b.docenten), 'Unieke docenten die een les klaarzetten of werk nakeken. Alleen inloggen telt niet mee.'),
      k('leerlingen', 'Actieve leerlingen', tel(b.leerlingen), 'Unieke leerlingen die een opdracht begonnen, opsloegen of inleverden. Van een opdracht bewaren we alleen de laatste keer opslaan.'),
      k('inlog', 'Ingelogd', inlog, 'Unieke personen die minstens één keer inlogden. Dit staat los van actief gebruik.', { pagina: 'gebruik-scholen' }, { zonder: smal }),
      k('klaargezet', 'Klaargezette lessen', tel(b.klaargezet), 'Lessen die een docent in deze periode voor een klas heeft klaargezet.'),
      k('inzendingen', 'Inzendingen', tel(b.inzendingen), 'Opdrachten die leerlingen in deze periode hebben ingeleverd. Zelf oefenen telt niet mee.'),
      k('wacht', 'Wacht op nakijken', tel(b.wacht), 'Ingeleverd werk zonder vrijgegeven uitslag, op dit moment. Dit is geen nul en geen onvoldoende.'),
      k('ingekocht', 'Ingekochte plaatsen', betaald.ingekocht, 'Leerlingplaatsen in betaalde contracten die vandaag gelden.', { pagina: 'contracten', filter: { stand: 'actief', soort: 'betaald' } }, { zonder: smal }),
      k('bezet', 'Bezette plaatsen', betaald.bezet, 'Unieke leerlingen met een plaats, binnen dezelfde contracten.', { pagina: 'contracten', filter: { stand: 'actief', soort: 'betaald' } }, { zonder: smal }),
      k('bezetting', 'Bezettingsgraad', betaald.ingekocht ? Math.round(betaald.bezet / betaald.ingekocht * 1000) / 10 : null, 'Bezette plaatsen gedeeld door ingekochte plaatsen, binnen dezelfde selectie.', { pagina: 'contracten', filter: { stand: 'actief', soort: 'betaald' } }, { procent: true, zonder: smal, leeg: 'Er zijn geen betaalde plaatsen' }),
      k('pilots', 'Pilots', pilot.contracten, `Proefperiodes die vandaag lopen. Samen ${pilot.bezet} van ${pilot.ingekocht} plaatsen bezet. Pilots tellen niet mee bij de plaatsen hierboven.`, { pagina: 'contracten', filter: { stand: 'actief', soort: 'pilot' } }, { zonder: smal }),
    ],
    modules: Object.entries(VAARDIGHEDEN).map(([sleutel, [naam, m]]) => { const x = bron({ ...v, modules: v.modules ? v.modules.filter((q) => m.includes(q)) : m }); return { sleutel, naam, klaargezet: tel(x.klaargezet), inzendingen: tel(x.inzendingen), leerlingen: tel(x.leerlingen) }; }).filter((m) => !v.modules || VAARDIGHEDEN[m.sleutel][1] === v.modules),
    reeks: reeks(v), resultaten: resultaten(v),
  };
}
// Per maand, voor de grafiek en de tabel ernaast
function reeks(v) {
  const uit = [];
  let begin = Temporal.PlainDate.from(v.van).with({ day: 1 });
  const eind = v.tot > vandaag() ? vandaag() : v.tot;
  while (begin.toString() <= eind && uit.length < 24) {
    const laatste = begin.with({ day: begin.daysInMonth }).toString(), van = begin.toString() < v.van ? v.van : begin.toString(), tot = laatste > eind ? eind : laatste, b = bron({ ...v, tijd: [beginVan(van), eindVan(tot)] });
    uit.push({ maand: begin.toString().slice(0, 7), inzendingen: tel(b.inzendingen), klaargezet: tel(b.klaargezet), heel: van === begin.toString() && tot === laatste });
    begin = begin.add({ months: 1 });
  }
  return uit;
}
// Resultaten per vaardigheid en niveau. Altijd over hele maanden, in groepen van tien of meer, en afgerond op vijf.
function resultaten(v) {
  const van = Temporal.PlainDate.from(v.van).with({ day: 1 }).toString(), t = Temporal.PlainDate.from(v.tot), tot = t.with({ day: t.daysInMonth }).toString(), f = metMateriaal(v);
  const groepen = rijen(`SELECT m.module, m.niveau, COUNT(DISTINCT p.leerling_id) AS n, COUNT(DISTINCT s.school_id) AS scholen, AVG(b.score * 100.0 / b.max) AS gemiddeld, (SELECT COUNT(DISTINCT q.leerling_id) FROM beoordelingen c JOIN pogingen q ON q.id = c.poging_id JOIN materiaal n ON n.id = q.materiaal_id WHERE n.module = m.module AND n.niveau = m.niveau AND q.onderdeel_id IS NOT NULL AND c.vrijgegeven_op BETWEEN ? AND ? AND c.max > 0) AS alle
    FROM beoordelingen b JOIN pogingen p ON p.id = b.poging_id JOIN materiaal m ON m.id = p.materiaal_id JOIN profielen s ON s.gebruiker_id = p.leerling_id
    WHERE p.onderdeel_id IS NOT NULL AND b.vrijgegeven_op BETWEEN ? AND ? AND b.score IS NOT NULL AND b.max > 0 AND s.school_id IN (SELECT value FROM json_each(?)) AND ${f.sql} GROUP BY m.module, m.niveau ORDER BY m.module, m.niveau`, beginVan(van), eindVan(tot), beginVan(van), eindVan(tot), JSON.stringify(v.scholen), ...f.waarden);
  // Ook de rest moet groot genoeg zijn. Anders kun je door aftrekken alsnog bij een paar leerlingen uitkomen.
  const mag = (g) => g.n >= KLEINST && (g.alle === g.n || g.alle - g.n >= KLEINST);
  return { van, tot, kleinst: KLEINST, verborgen: groepen.filter((g) => !mag(g)).length, groepen: groepen.filter(mag).map((g) => ({ vaardigheid: Object.values(VAARDIGHEDEN).find(([, m]) => m.includes(g.module))[0], niveau: g.niveau, leerlingen: Math.floor(g.n / 5) * 5, gemiddeld: Math.round(g.gemiddeld / 5) * 5 })) };
}

// Dezelfde tellingen, maar per school. Opgeteld komen ze uit op het overzicht.
function perSchool(ik, vraag) {
  const v = leesVraag(ik, vraag), b = bron(v), kolom = (naam) => `(SELECT COUNT(DISTINCT wie) FROM b_${naam} x WHERE x.school = s.id) AS ${naam}`;
  const soorten = ['docenten', 'leerlingen', 'klaargezet', 'inzendingen', 'wacht'];
  // "blader" telt en sorteert. De losse tellingen zetten we er als tussentabel voor.
  const uit = blader(vraag, { kies: '*', van: `(WITH ${soorten.map((s) => `b_${s} AS (${b[s].sql})`).join(', ')} SELECT s.id, s.naam, s.plaats, s.soort, ${soorten.map(kolom).join(', ')}, (SELECT COUNT(DISTINCT i.gebruiker_id) FROM inlogdagen i JOIN profielen p ON p.gebruiker_id = i.gebruiker_id WHERE p.school_id = s.id AND i.dag BETWEEN '${v.van}' AND '${v.tot}') AS inlog FROM scholen s WHERE s.id IN (SELECT value FROM json_each(?))) r`, waarden: [...soorten.flatMap((s) => b[s].waarden), JSON.stringify(v.scholen)], zoekIn: ['r.naam', 'r.plaats'], sorteer: { naam: 'naam COLLATE NOCASE', docenten: 'docenten', leerlingen: 'leerlingen', klaargezet: 'klaargezet', inzendingen: 'inzendingen', inlog: 'inlog' }, standaard: 'naam' });
  return { ...uit, rijen: uit.rijen.map((s) => { const p = plaatsen([s.id], 'betaald'); return { ...s, ingekocht: p.ingekocht, bezet: p.bezet }; }) };
}

module.exports = { overzicht, perSchool, heeft };
