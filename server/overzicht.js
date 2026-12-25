'use strict';

// Schoolserver: de voortgang. De docent en de leerling zien allebei cijfers uit dit bestand.
// Zo kunnen de twee overzichten nooit iets anders zeggen.
//
// Hoeveel werk is er gedaan, en hoe goed is het? Dat houden we apart:
//   "2 of 3 parts" en "6 of 10 answered" gaan over hoeveel werk er is gedaan.
//   Een score staat er los naast, en pas als hij bekend is en is vrijgegeven.

const { rij, rijen } = require('./database');
const { nietGevonden, nu } = require('./hulp');
const { klasVanDocent, uitgaveVanDocent } = require('./toegang');
const { variantVan, tijdenVoor, lokaleTijden, lidVan } = require('./lessen');
const { VAARDIGHEID, LEESDOEL } = require('./materiaal');

const VOLGENDE = Object.fromEntries(Object.values(LEESDOEL));   // bij elk leesdoel een volgende stap


// ==================== DE STAND VAN ÉÉN LEERLING BIJ ÉÉN LES ====================

// De stand van een onderdeel:
//   start       nog niet begonnen
//   bezig       begonnen
//   wacht       ingeleverd, maar nog niet beoordeeld of vrijgegeven
//   verbeteren  teruggegeven: de leerling kan verbeteren
//   klaar       ingeleverd, met uitslag of feedback
function deelStand(pogingen) {
  const p = pogingen.at(-1);
  if (!p) return 'start';
  if (p.status === 'bezig') return p.soort === 'verbetering' ? 'verbeteren' : p.begonnen_op ? 'bezig' : 'start';
  return p.vrijgegeven_op ? 'klaar' : 'wacht';
}

function lesStand(delen) {
  const tel = delen.some((d) => d.verplicht) ? delen.filter((d) => d.verplicht) : delen;   // alleen losse extra's? Dan tellen die.
  if (delen.some((d) => d.stand === 'verbeteren')) return 'revision';
  if (tel.length && tel.every((d) => d.stand === 'klaar')) return 'completed';
  if (tel.length && tel.every((d) => ['klaar', 'wacht'].includes(d.stand))) return 'submitted';
  return delen.some((d) => d.stand !== 'start' || d.pogingen > 1) ? 'progress' : 'new';
}

const DELEN = `SELECT o.id, o.volgorde, o.verplicht, m.id AS materiaalId, m.soort, m.module, m.titel, m.ondertitel, m.niveau, m.aantal
  FROM onderdelen o JOIN materiaal m ON m.id = o.materiaal_id WHERE o.variant_id = ? ORDER BY o.volgorde`;
const POGINGEN = `SELECT p.id, p.nummer, p.soort, p.status, p.gedaan, p.stap, p.gedeeld, p.begonnen_op, p.opgeslagen_op, p.ingeleverd_op, b.score, b.max, b.vrijgegeven_op, b.actie, b.gewijzigd AS bekeken
  FROM pogingen p LEFT JOIN beoordelingen b ON b.poging_id = p.id WHERE p.leerling_id = ? AND p.onderdeel_id = ? ORDER BY p.nummer`;

function standVan(uitgave, leerlingId, { docent = false } = {}) {
  const variant = variantVan(uitgave, leerlingId);
  if (!variant) return null;
  const tijden = tijdenVoor(uitgave, leerlingId);
  const delen = rijen(DELEN, variant.id).map((d) => {
    const pogingen = rijen(POGINGEN, leerlingId, d.id);
    const p = pogingen.at(-1);
    const stand = deelStand(pogingen);
    // De laatste poging met een uitslag. Is er al een nieuwe versie bezig? Dan staat erbij van welke poging de uitslag is.
    const uitslag = pogingen.findLast((x) => (docent ? x.score !== null || x.vrijgegeven_op : x.vrijgegeven_op));
    return {
      id: d.id, verplicht: Boolean(d.verplicht), soort: d.soort, module: d.module, titel: d.titel, ondertitel: d.ondertitel, niveau: d.niveau, aantal: d.aantal, stand,
      pogingen: pogingen.length, ...(p && { pogingId: p.id, poging: p.nummer, gedaan: p.gedaan, stap: p.stap, opgeslagen: p.opgeslagen_op, ingeleverd: p.ingeleverd_op, gedeeld: Boolean(p.gedeeld) }),
      telaat: tijden.streef !== null && (p?.ingeleverd_op ? p.ingeleverd_op > tijden.streef : tijden.streef < nu()),
      uitslag: uitslag ? { pogingId: uitslag.id, poging: uitslag.nummer, score: uitslag.score, max: uitslag.max, op: uitslag.vrijgegeven_op, actie: uitslag.actie } : null,
      nakijken: docent ? pogingen.filter((x) => x.status === 'ingeleverd' && !x.vrijgegeven_op).map((x) => x.id) : undefined,
    };
  });
  const klaar = (lijst) => lijst.filter((d) => ['klaar', 'wacht'].includes(d.stand)).length;
  const verplicht = delen.filter((d) => d.verplicht), extra = delen.filter((d) => !d.verplicht);
  return {
    variant: { id: variant.id, naam: variant.naam, niveau: variant.niveau }, tijden, delen, stand: lesStand(delen),
    verplicht: { klaar: klaar(verplicht), totaal: verplicht.length }, extra: { klaar: klaar(extra), totaal: extra.length },
    opgeslagen: Math.max(0, ...delen.map((d) => d.opgeslagen ?? 0)) || null,
    telaat: delen.some((d) => (d.verplicht || !verplicht.length) && d.telaat && (d.ingeleverd || d.stand !== 'klaar')),
  };
}


// ==================== STUDENT HUB ====================

// Wat kan de leerling nu doen met dit onderdeel?
function actieBij(deel, gesloten) {
  if (deel.stand === 'klaar') return 'feedback';
  if (deel.stand === 'wacht') return 'view';
  if (gesloten) return deel.pogingId ? 'view' : 'closed';
  if (deel.stand === 'verbeteren') return 'improve';
  if (deel.stand === 'start') return 'start';
  return deel.soort === 'vragen' && deel.gedaan === deel.aantal ? 'submit' : 'continue';
}

const LESSEN = `SELECT u.*, k.naam AS klas FROM uitgaven u JOIN klassen k ON k.id = u.klas_id JOIN klasleden l ON l.klas_id = k.id AND l.leerling_id = ? AND l.status = 'lid'
  WHERE u.start_op <= ? AND u.ingetrokken_op IS NULL AND k.gearchiveerd_op IS NULL AND k.school_id = ?`;

function lesVoorLeerling(uitgave, leerlingId) {
  const eigen = standVan(uitgave, leerlingId);
  if (!eigen) return null;
  const { variant, ...stand } = eigen;   // de naam van de variant is alleen voor de docent
  const delen = stand.delen.map((d) => ({ ...d, actie: actieBij(d, stand.tijden.gesloten) }));
  const doen = delen.filter((d) => ['improve', 'submit', 'continue', 'start'].includes(d.actie));
  const volgende = doen.find((d) => d.actie === 'improve') ?? doen.find((d) => d.verplicht && d.actie !== 'start') ?? doen.find((d) => d.verplicht) ?? doen[0] ?? delen.find((d) => d.actie === 'feedback') ?? null;
  return { id: uitgave.id, titel: uitgave.titel, instructie: uitgave.instructie, leerdoel: uitgave.leerdoel, klas: uitgave.klas, start: uitgave.start_op, ...stand, delen, volgende: volgende?.id ?? null };
}

const lessenVan = (ik) => rijen(LESSEN, ik.id, nu(), ik.schoolId).map((u) => lesVoorLeerling(u, ik.id)).filter(Boolean);

function mijn(ik) {
  const lessen = lessenVan(ik);
  // Verdergaan: het onderdeel waar de leerling het laatst iets heeft opgeslagen
  const open = lessen.flatMap((les) => les.delen.filter((d) => ['continue', 'submit', 'improve'].includes(d.actie)).map((deel) => ({ les, deel })));
  const laatst = open.sort((a, b) => (b.deel.opgeslagen ?? 0) - (a.deel.opgeslagen ?? 0))[0];
  return {
    verder: laatst ? { lesId: laatst.les.id, les: laatst.les.titel, deel: laatst.deel } : null,
    lessen: lessen.sort((a, b) => (a.tijden.streef ?? Infinity) - (b.tijden.streef ?? Infinity) || b.start - a.start),
    klassen: rijen("SELECT k.naam, k.schooljaar, l.status FROM klasleden l JOIN klassen k ON k.id = l.klas_id WHERE l.leerling_id = ? AND l.status IN ('lid', 'wacht') AND k.gearchiveerd_op IS NULL ORDER BY k.naam", ik.id),
    oefenen: rijen(`SELECT p.id, p.nummer, p.status, p.gedaan, p.stap, p.opgeslagen_op AS opgeslagen, m.soort, m.module, m.titel, m.ondertitel, m.niveau, m.aantal, b.score, b.max
      FROM pogingen p JOIN materiaal m ON m.id = p.materiaal_id LEFT JOIN beoordelingen b ON b.poging_id = p.id WHERE p.leerling_id = ? AND p.onderdeel_id IS NULL ORDER BY COALESCE(p.opgeslagen_op, p.gemaakt) DESC LIMIT 12`, ik.id),
  };
}

function mijnLes(ik, uitgaveId) {
  const uitgave = rij(`${LESSEN} AND u.id = ?`, ik.id, nu(), ik.schoolId, String(uitgaveId));
  const les = uitgave && lesVoorLeerling(uitgave, ik.id);
  if (!les) throw nietGevonden();
  return les;
}

// Alle feedback en uitslagen die zijn vrijgegeven, van nieuw naar oud. Alleen van klassen waar de leerling nu in zit.
const UITSLAGEN = `SELECT p.id AS pogingId, p.nummer AS poging, p.soort AS versie, p.ingeleverd_op AS ingeleverd, u.id AS lesId, u.titel AS les, k.naam AS klas, m.module, m.soort, m.titel, m.ondertitel, m.niveau, m.bron,
    b.score, b.max, b.doelen, b.opmerking, b.volgende_stap AS volgendeStap, b.actie, b.vrijgegeven_op AS op
  FROM beoordelingen b JOIN pogingen p ON p.id = b.poging_id JOIN materiaal m ON m.id = p.materiaal_id JOIN onderdelen o ON o.id = p.onderdeel_id JOIN varianten v ON v.id = o.variant_id
    JOIN uitgaven u ON u.id = v.uitgave_id JOIN klassen k ON k.id = u.klas_id JOIN klasleden l ON l.klas_id = k.id AND l.leerling_id = p.leerling_id AND l.status IN ('lid', 'verwijderd')
  WHERE p.leerling_id = ? AND b.vrijgegeven_op IS NOT NULL AND u.ingetrokken_op IS NULL ORDER BY b.vrijgegeven_op DESC`;

const uitslagenVan = (ik) => rijen(UITSLAGEN, ik.id).map(({ bron, doelen, ...u }) => ({ ...u, vaardigheid: VAARDIGHEID[u.module], doelen: doelen ? JSON.parse(doelen) : {}, bron: JSON.parse(bron) }));

const mijnFeedback = (ik) => uitslagenVan(ik).map(({ doelen, bron, ...u }) => u);

// Per vaardigheid en leerdoel: de resultaten van vergelijkbaar werk door de tijd heen.
// Vergelijkbaar betekent: dezelfde vaardigheid, hetzelfde leerdoel en materiaal van hetzelfde niveau.
function mijnVoortgang(ik) {
  const rijtjes = new Map();
  for (const u of uitslagenVan(ik).reverse()) for (const [doel, [goed, totaal]] of Object.entries(u.doelen)) {
    const sleutel = `${u.vaardigheid}|${doel}|${u.niveau}`;
    if (!rijtjes.has(sleutel)) rijtjes.set(sleutel, { vaardigheid: u.vaardigheid, doel, niveau: u.niveau, soort: u.soort, resultaten: [], volgendeStap: '', hulp: null });
    const r = rijtjes.get(sleutel);
    r.resultaten.push({ op: u.ingeleverd, les: u.les, onderdeel: `${u.titel} · ${u.ondertitel}`, poging: u.poging, goed, totaal, pogingId: u.pogingId, opmerking: u.opmerking });
    r.volgendeStap = u.volgendeStap || VOLGENDE[doel] || r.volgendeStap;
    if (u.module === 'grammar') r.hulp = `les.html?les=${u.bron.les}#uitleg`;
  }
  const lessen = lessenVan(ik);
  return {
    rijtjes: [...rijtjes.values()].sort((a, b) => a.vaardigheid.localeCompare(b.vaardigheid) || a.doel.localeCompare(b.doel) || a.niveau.localeCompare(b.niveau)),
    lessen: { klaar: lessen.filter((l) => l.stand === 'completed').length, wacht: lessen.filter((l) => l.stand === 'submitted').length, totaal: lessen.length },
  };
}


// ==================== TEACHER HUB ====================

const STANDEN = ['new', 'progress', 'submitted', 'revision', 'completed'];

function telStanden(uitgave, leden) {
  const aantallen = Object.fromEntries(STANDEN.map((s) => [s, 0]));
  let nakijken = 0;
  for (const lid of leden) {
    const stand = standVan(uitgave, lid.id, { docent: true });
    if (!stand) continue;
    aantallen[stand.stand] += 1;
    nakijken += stand.delen.reduce((som, d) => som + d.nakijken.length, 0);
  }
  return { aantallen, nakijken };
}

// De lessen van een klas, met per les hoeveel leerlingen er al zijn begonnen of klaar zijn
function lessenVanKlas(ik, klasId) {
  const klas = klasVanDocent(ik, klasId);
  const leden = lidVan(klas.id);
  return rijen('SELECT * FROM uitgaven WHERE klas_id = ? ORDER BY start_op DESC, gemaakt DESC', klas.id).map((u) => ({
    id: u.id, lesId: u.les_id, titel: u.titel, start: u.start_op, streef: u.streef_op, sluit: u.sluit_op, ingetrokken: Boolean(u.ingetrokken_op), gepland: u.start_op > nu(),
    voor: rijen('SELECT naam, voor FROM varianten WHERE uitgave_id = ? ORDER BY volgorde', u.id), ...telStanden(u, leden),
  }));
}

// Het overzicht van één les: elke leerling op een eigen rij
function lesOverzicht(ik, uitgaveId) {
  const uitgave = uitgaveVanDocent(ik, uitgaveId);
  const leerlingen = lidVan(uitgave.klas_id).map((lid) => {
    const stand = standVan(uitgave, lid.id, { docent: true });
    return stand && { ...lid, ...stand };
  }).filter(Boolean);
  const aantallen = Object.fromEntries(STANDEN.map((s) => [s, leerlingen.filter((l) => l.stand === s).length]));
  return {
    bijgewerkt: nu(), id: uitgave.id, lesId: uitgave.les_id, titel: uitgave.titel, instructie: uitgave.instructie, leerdoel: uitgave.leerdoel,
    klas: { id: uitgave.klas_id, naam: uitgave.klas.naam }, start: uitgave.start_op, streef: uitgave.streef_op, sluit: uitgave.sluit_op, lokaal: lokaleTijden(uitgave, ik.tijdzone),
    vrijgave: uitgave.vrijgave, toets: uitgave.toets === 1, ingetrokken: Boolean(uitgave.ingetrokken_op), gepland: uitgave.start_op > nu(),
    varianten: rijen('SELECT id, naam, niveau, voor FROM varianten WHERE uitgave_id = ? ORDER BY volgorde', uitgave.id).map((v) => ({ ...v, delen: rijen(DELEN, v.id).map((d) => ({ id: d.id, titel: d.titel, ondertitel: d.ondertitel, niveau: d.niveau, soort: d.soort, aantal: d.aantal, verplicht: Boolean(d.verplicht), materiaalId: d.materiaalId })) })),
    aantallen, nakijken: leerlingen.reduce((som, l) => som + l.delen.reduce((s, d) => s + d.nakijken.length, 0), 0),
    leerlingen, inzicht: inzicht(`v.uitgave_id = ?`, uitgave.klas_id, uitgave.id),
  };
}

// Waar kan de klas extra uitleg gebruiken? We tellen per leerdoel de nagekeken antwoorden.
// Van elke leerling telt per onderdeel alleen de nieuwste nagekeken poging.
function inzicht(waar, klasId, waarde) {
  const uit = new Map();
  const regels = rijen(`SELECT p.leerling_id, m.module, m.soort, m.niveau, b.doelen FROM beoordelingen b JOIN pogingen p ON p.id = b.poging_id JOIN materiaal m ON m.id = p.materiaal_id
      JOIN onderdelen o ON o.id = p.onderdeel_id JOIN varianten v ON v.id = o.variant_id JOIN uitgaven u ON u.id = v.uitgave_id JOIN klasleden l ON l.klas_id = u.klas_id AND l.leerling_id = p.leerling_id AND l.status = 'lid'
    WHERE u.klas_id = ? AND ${waar} AND b.doelen IS NOT NULL
      AND p.nummer = (SELECT MAX(q.nummer) FROM pogingen q JOIN beoordelingen c ON c.poging_id = q.id WHERE q.onderdeel_id = p.onderdeel_id AND q.leerling_id = p.leerling_id AND c.doelen IS NOT NULL)`, klasId, waarde);
  for (const r of regels) for (const [doel, [goed, totaal]] of Object.entries(JSON.parse(r.doelen))) {
    const sleutel = `${VAARDIGHEID[r.module]}|${doel}|${r.niveau}`;
    if (!uit.has(sleutel)) uit.set(sleutel, { vaardigheid: VAARDIGHEID[r.module], doel, niveau: r.niveau, soort: r.soort, goed: 0, totaal: 0, wie: new Set(), moeite: 0 });
    const d = uit.get(sleutel);
    d.goed += goed; d.totaal += totaal; d.wie.add(r.leerling_id);
    if (goed / totaal < 0.6) d.moeite += 1;
  }
  return [...uit.values()].map(({ wie, ...d }) => ({ ...d, leerlingen: wie.size })).sort((a, b) => a.goed / a.totaal - b.goed / b.totaal);
}

function klasInzicht(ik, klasId) {
  const klas = klasVanDocent(ik, klasId);
  return inzicht('u.ingetrokken_op IS NULL AND ? = 1', klas.id, 1);
}

// Alles wat nog nagekeken moet worden, in alle klassen
function nakijklijst(ik) {
  return rijen(`SELECT p.id, p.nummer AS poging, p.ingeleverd_op AS ingeleverd, s.name AS leerling, u.id AS uitgaveId, u.titel AS les, k.naam AS klas, m.soort, m.titel, m.ondertitel, b.gewijzigd AS begonnen
    FROM pogingen p JOIN onderdelen o ON o.id = p.onderdeel_id JOIN varianten v ON v.id = o.variant_id JOIN uitgaven u ON u.id = v.uitgave_id JOIN klassen k ON k.id = u.klas_id
      JOIN klas_docenten d ON d.klas_id = k.id AND d.docent_id = ? JOIN klasleden l ON l.klas_id = k.id AND l.leerling_id = p.leerling_id AND l.status = 'lid' JOIN user s ON s.id = p.leerling_id JOIN materiaal m ON m.id = p.materiaal_id
      LEFT JOIN beoordelingen b ON b.poging_id = p.id
    WHERE k.school_id = ? AND p.status = 'ingeleverd' AND b.vrijgegeven_op IS NULL AND u.ingetrokken_op IS NULL ORDER BY p.ingeleverd_op`, ik.id, ik.schoolId);
}

module.exports = { mijn, mijnLes, mijnFeedback, mijnVoortgang, lessenVanKlas, lesOverzicht, klasInzicht, nakijklijst, standVan };
