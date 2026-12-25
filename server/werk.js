'use strict';

// Schoolserver: het werk van leerlingen. Beginnen, opslaan, inleveren, en feedback geven.
//
// Zo voorkomt de server dat er werk verdwijnt:
//   - Elke opslag krijgt een nummer: de revisie. De browser stuurt het nummer mee waarop hij verder ging.
//   - Klopt dat nummer niet meer? Dan is er ergens anders al iets nieuwers opgeslagen. De server gooit
//     dan niets weg, maar bewaart allebei de versies. De leerling kiest.
//   - Een ingeleverde versie verandert nooit meer. Verbeteren gebeurt in een nieuwe versie.

const { rij, rijen, doe, samen, noteer } = require('./database');
const { Fout, nietGevonden, ongeldig, nieuwId, nu, tekst } = require('./hulp');
const { isLid, pogingVanLeerling, pogingVanDocent, uitgaveVanDocent, leerlingVanDocent } = require('./toegang');
const { variantVan, tijdenVoor } = require('./lessen');
const Materiaal = require('./materiaal');
const Nakijken = require('./nakijken');
const { telWoorden } = require('../js/briefcontrole.js');
const Functies = require('./admin/functies');

const LANGSTE_TEKST = 20000;


// ==================== MAG DEZE LEERLING HIERBIJ? ====================

// Zoekt de les bij een onderdeel. Klopt er iets niet, dan bestaat het onderdeel voor deze leerling niet.
function plaatsVan(ik, onderdeelId) {
  const onderdeel = rij('SELECT o.*, v.uitgave_id FROM onderdelen o JOIN varianten v ON v.id = o.variant_id WHERE o.id = ?', String(onderdeelId));
  if (!onderdeel) throw nietGevonden();
  const uitgave = rij('SELECT u.*, k.naam AS klas, k.gearchiveerd_op FROM uitgaven u JOIN klassen k ON k.id = u.klas_id WHERE u.id = ? AND k.school_id = ?', onderdeel.uitgave_id, ik.schoolId);
  if (!uitgave || uitgave.start_op > nu() || uitgave.ingetrokken_op || !isLid(ik.id, uitgave.klas_id)) throw nietGevonden();
  if (variantVan(uitgave, ik.id)?.id !== onderdeel.variant_id) throw nietGevonden();
  const tijden = tijdenVoor(uitgave, ik.id);
  if (uitgave.gearchiveerd_op) tijden.gesloten = true;
  return { onderdeel, uitgave, tijden };
}

const eisOpen = (plaats) => {
  if (plaats?.tijden.gesloten) throw new Fout(423, 'gesloten', 'This lesson is closed. Your last changes are not saved. Ask your teacher for more time.', 'Deze les is gesloten. Je laatste veranderingen zijn niet opgeslagen. Vraag je docent om meer tijd.');
};

const plaatsBij = (ik, poging) => (poging.onderdeel_id ? plaatsVan(ik, poging.onderdeel_id) : null);   // zelf oefenen hoort niet bij een les


// ==================== BEGINNEN EN VERDERGAAN ====================

const leegWerk = (materiaal) => (materiaal.soort === 'vragen' ? { antwoorden: {}, stap: 1 } : { tekst: '', onderwerp: '', plan: {}, stap: 'read' });

function nieuwePoging({ leerlingId, onderdeelId, materiaal, soort, werk, nummer }) {
  const id = nieuwId();
  const inhoud = werk ?? leegWerk(materiaal);
  doe(`INSERT INTO pogingen (id, leerling_id, onderdeel_id, materiaal_id, nummer, soort, status, werk, gedaan, stap, begonnen_op, gemaakt) VALUES (?, ?, ?, ?, ?, ?, 'bezig', ?, ?, ?, ?, ?)`,
    id, leerlingId, onderdeelId, materiaal.id, nummer, soort, JSON.stringify(inhoud), telGedaan(materiaal, inhoud), String(inhoud.stap), soort === 'eerste' ? nu() : null, nu());
  return id;
}

const laatste = (leerlingId, onderdeelId) => rij('SELECT * FROM pogingen WHERE leerling_id = ? AND onderdeel_id = ? ORDER BY nummer DESC LIMIT 1', leerlingId, onderdeelId);

// Opent een onderdeel. De eerste keer begint er een nieuwe poging. Daarna ga je verder waar je was.
function begin(ik, onderdeelId) {
  const plaats = plaatsVan(ik, onderdeelId);
  const bestaand = laatste(ik.id, plaats.onderdeel.id);
  if (bestaand) return { pogingId: bestaand.id };   // wat al begonnen is, gaat altijd door
  eisOpen(plaats);
  const materiaal = Materiaal.haal(plaats.onderdeel.materiaal_id);
  Functies.eis(ik, Functies.VOOR_LEERLING[materiaal.module], { klaargezet: true });
  return { pogingId: nieuwePoging({ leerlingId: ik.id, onderdeelId: plaats.onderdeel.id, materiaal, soort: 'eerste', nummer: 1 }) };
}

// Zelf oefenen: hetzelfde materiaal, maar buiten de klas. Alleen de leerling ziet dit.
function oefen(ik, bron) {
  const materiaalId = Materiaal.bewaar(bron);
  const bezig = rij("SELECT id FROM pogingen WHERE leerling_id = ? AND onderdeel_id IS NULL AND materiaal_id = ? AND status = 'bezig'", ik.id, materiaalId);
  if (bezig) return { pogingId: bezig.id };
  Functies.eis(ik, Functies.VOOR_LEERLING[bron.module]);
  Materiaal.eisToegang(ik, bron);
  const { hoogste } = rij('SELECT COALESCE(MAX(nummer), 0) AS hoogste FROM pogingen WHERE leerling_id = ? AND onderdeel_id IS NULL AND materiaal_id = ?', ik.id, materiaalId);
  return { pogingId: nieuwePoging({ leerlingId: ik.id, onderdeelId: null, materiaal: Materiaal.haal(materiaalId), soort: hoogste ? 'opnieuw' : 'eerste', nummer: hoogste + 1 }) };
}

// Zit je niet meer in deze klas? Dan blijft ingeleverd werk met feedback te lezen. Verder werken kan daar niet.
function oudWerk(ik, poging) {
  if (!poging.onderdeel_id || poging.status !== 'ingeleverd') return null;
  const uitgave = rij(`SELECT u.*, k.naam AS klas FROM uitgaven u JOIN klassen k ON k.id = u.klas_id JOIN varianten v ON v.uitgave_id = u.id JOIN onderdelen o ON o.variant_id = v.id
    JOIN klasleden l ON l.klas_id = k.id AND l.leerling_id = ? AND l.status = 'verwijderd' JOIN beoordelingen b ON b.poging_id = ? AND b.vrijgegeven_op IS NOT NULL WHERE o.id = ? AND u.ingetrokken_op IS NULL`, ik.id, poging.id, poging.onderdeel_id);
  return uitgave ? { uitgave, tijden: { ...tijdenVoor(uitgave, ik.id), gesloten: true } } : null;
}

// Alles wat de leerling nodig heeft om verder te gaan
function bekijk(ik, pogingId) {
  const poging = pogingVanLeerling(ik, pogingId);
  const plaats = oudWerk(ik, poging) ?? plaatsBij(ik, poging);
  const m = Materiaal.haal(poging.materiaal_id);
  const conflict = poging.status === 'bezig' ? rij('SELECT id, werk, gemaakt FROM conflicten WHERE poging_id = ? AND opgelost_op IS NULL ORDER BY gemaakt DESC', poging.id) : null;
  return {
    poging: { id: poging.id, nummer: poging.nummer, soort: poging.soort, status: poging.status, revisie: poging.revisie, opgeslagen: poging.opgeslagen_op, ingeleverd: poging.ingeleverd_op, gedeeld: Boolean(poging.gedeeld) },
    werk: JSON.parse(poging.werk),
    materiaal: { soort: m.soort, module: m.module, titel: m.titel, ondertitel: m.ondertitel, niveau: m.niveau, aantal: m.aantal, inhoud: m.inhoud, ...(!plaats && { bron: m.bron }), ...(m.module === 'library' && { bestanden: require('./admin/bibliotheek').bestandenBij(ik, m.bron.versie, plaats?.uitgave.id) }) },
    les: plaats && { uitgaveId: plaats.uitgave.id, titel: plaats.uitgave.titel, instructie: plaats.uitgave.instructie, klas: plaats.uitgave.klas, streef: plaats.tijden.streef, sluit: plaats.tijden.sluit, gesloten: plaats.tijden.gesloten },
    conflict: conflict ? { id: conflict.id, werk: JSON.parse(conflict.werk), gemaakt: conflict.gemaakt } : null,
    feedback: feedbackVoor(poging, m, plaats?.uitgave),
    versies: rijen(`SELECT p.id, p.nummer, p.soort, p.status, p.ingeleverd_op AS ingeleverd, b.vrijgegeven_op AS feedback FROM pogingen p LEFT JOIN beoordelingen b ON b.poging_id = p.id
      WHERE p.leerling_id = ? AND ${poging.onderdeel_id ? 'p.onderdeel_id = ?' : 'p.onderdeel_id IS NULL AND p.materiaal_id = ?'} ORDER BY p.nummer`, ik.id, poging.onderdeel_id ?? poging.materiaal_id),
  };
}

// De feedback, maar alleen als die is vrijgegeven. Tot dan krijgt de browser ook geen antwoorden of modeltekst.
function feedbackVoor(poging, m, uitgave) {
  const b = rij('SELECT * FROM beoordelingen WHERE poging_id = ? AND vrijgegeven_op IS NOT NULL', poging.id);
  if (!b) return null;
  const metAntwoorden = uitgave ? Boolean(uitgave.toon_antwoorden) : true;
  const klaar = b.actie === 'klaar';   // bij "verbeteren" laten we de modeltekst nog niet zien
  return {
    op: b.vrijgegeven_op, actie: b.actie, opmerking: b.opmerking, volgendeStap: b.volgende_stap, score: b.score, max: b.max,
    rubric: b.rubric && JSON.parse(b.rubric),
    ...(m.soort === 'vragen' && { uitslag: Nakijken.maakUitslag(m, JSON.parse(poging.werk).antwoorden, JSON.parse(b.vragen), metAntwoorden) }),
    ...(m.soort === 'schrijven' && klaar && metAntwoorden && m.sleutel.model && { model: m.sleutel.model }),
  };
}


// ==================== OPSLAAN ====================

function telGedaan(materiaal, werk) {
  return materiaal.soort === 'vragen' ? materiaal.inhoud.vragen.filter((v) => Nakijken.isBeantwoord(v, werk.antwoorden[v.id])).length : telWoorden(werk.tekst);
}

// Laat alleen door wat bij deze opdracht hoort. De tekst zelf veranderen we nooit: ook lege regels blijven staan.
function keurWerk(materiaal, werk) {
  if (!werk || typeof werk !== 'object') throw ongeldig('There is nothing to save.', 'Er is niets om op te slaan.');
  if (materiaal.soort === 'vragen') {
    const stap = Number.isInteger(werk.stap) ? Math.min(Math.max(werk.stap, 1), materiaal.aantal + 1) : 1;   // de laatste stap is het overzicht
    return { antwoorden: Nakijken.keurAntwoorden(materiaal, werk.antwoorden), stap };
  }
  const gewoon = (waarde, max) => {
    const uit = typeof waarde === 'string' ? waarde : '';
    if (uit.length > max) throw new Fout(413, 'te-lang', 'Your text is too long to save.', 'Je tekst is te lang om op te slaan.');
    return uit;
  };
  const plan = Object.fromEntries(Object.entries(werk.plan ?? {}).slice(0, 12).map(([naam, waarde]) => [naam.slice(0, 60), gewoon(waarde, 1000)]));
  return { tekst: gewoon(werk.tekst, LANGSTE_TEKST), onderwerp: gewoon(werk.onderwerp, 200), plan, stap: ['read', 'plan', 'write', 'check'].includes(werk.stap) ? werk.stap : 'read' };
}

const zelfde = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const alIngeleverd = (poging) => new Fout(409, 'al-ingeleverd', 'You have already handed in this work. It cannot be changed any more.', 'Je hebt dit werk al ingeleverd. Je kunt het niet meer veranderen.', { ingeleverd: poging.ingeleverd_op });

function zetWerk(poging, materiaal, werk, opslagId) {
  const tijd = nu();
  const opslagen = [opslagId, ...poging.opslagen.split(' ')].filter(Boolean).slice(0, 12).join(' ');
  doe('UPDATE pogingen SET werk = ?, gedaan = ?, stap = ?, revisie = revisie + 1, opslagen = ?, opgeslagen_op = ?, begonnen_op = COALESCE(begonnen_op, ?) WHERE id = ?',
    JSON.stringify(werk), telGedaan(materiaal, werk), String(werk.stap), opslagen, tijd, tijd, poging.id);
  return { revisie: poging.revisie + 1, opgeslagen: tijd };
}

// Slaat het werk op. Dit gebeurt altijd binnen "samen": er kan dus niets tussendoor komen.
function slaOp(poging, body) {
  const materiaal = Materiaal.haal(poging.materiaal_id);
  const werk = keurWerk(materiaal, body.werk);
  const opslagId = String(body.opslagId ?? '');
  if (!/^[a-z0-9-]{8,40}$/i.test(opslagId)) throw ongeldig('There is nothing to save.', 'Er is niets om op te slaan.');
  const nuOp = { revisie: poging.revisie, opgeslagen: poging.opgeslagen_op };
  if (poging.opslagen.split(' ').includes(opslagId)) return nuOp;   // dit verzoek is al verwerkt en komt nog een keer binnen
  const oud = JSON.parse(poging.werk);
  if (zelfde(oud, werk) && poging.opgeslagen_op) return nuOp;
  if (body.revisie === poging.revisie) return zetWerk(poging, materiaal, werk, opslagId);

  // Ergens anders is iets nieuwers opgeslagen. Bewaar deze versie apart, zodat er niets verdwijnt.
  const { stap: _a, ...zonder } = oud, { stap: _b, ...nieuw } = werk;
  if (zelfde(zonder, nieuw)) return nuOp;   // alleen de plek is anders: dat is geen conflict
  let conflict = rij('SELECT id FROM conflicten WHERE poging_id = ? AND werk = ? AND opgelost_op IS NULL', poging.id, JSON.stringify(werk));
  if (!conflict) {
    conflict = { id: nieuwId() };
    doe('UPDATE conflicten SET opgelost_op = ?, keuze = ? WHERE poging_id = ? AND opgelost_op IS NULL', nu(), 'vervangen', poging.id);
    doe('INSERT INTO conflicten (id, poging_id, op_revisie, werk, gemaakt) VALUES (?, ?, ?, ?, ?)', conflict.id, poging.id, poging.revisie, JSON.stringify(werk), nu());
  }
  return { conflict: { id: conflict.id, server: { werk: oud, ...nuOp } } };
}

const alsConflict = (uit) => {
  if (uit.conflict) throw new Fout(409, 'conflict', 'This work was changed somewhere else. Choose which version you want to keep.', 'Dit werk is ergens anders veranderd. Kies welke versie je wilt houden.', uit.conflict);
  return uit;
};

function bewaar(ik, pogingId, body) {
  return alsConflict(samen(() => {
    const poging = pogingVanLeerling(ik, pogingId);
    const plaats = plaatsBij(ik, poging);
    if (poging.status !== 'bezig') throw alIngeleverd(poging);
    eisOpen(plaats);
    return slaOp(poging, body);
  }));
}

// De leerling kiest welke versie blijft. De andere versie blijft ook in de database staan.
function losConflictOp(ik, pogingId, { conflictId, keuze, revisie, opslagId }) {
  samen(() => {
    const poging = pogingVanLeerling(ik, pogingId);
    const plaats = plaatsBij(ik, poging);
    if (poging.status !== 'bezig') throw alIngeleverd(poging);
    const conflict = rij('SELECT * FROM conflicten WHERE id = ? AND poging_id = ?', String(conflictId), poging.id);
    if (!conflict) throw nietGevonden();
    if (conflict.opgelost_op) return;
    if (keuze === 'mijn') {
      eisOpen(plaats);
      if (revisie !== poging.revisie) throw new Fout(409, 'conflict', 'This work was changed again. Look at both versions once more.', 'Dit werk is opnieuw veranderd. Bekijk de twee versies nog een keer.', { id: conflict.id, server: { werk: JSON.parse(poging.werk), revisie: poging.revisie, opgeslagen: poging.opgeslagen_op } });
      doe('INSERT INTO conflicten (id, poging_id, op_revisie, werk, gemaakt, opgelost_op, keuze) VALUES (?, ?, ?, ?, ?, ?, ?)', nieuwId(), poging.id, poging.revisie, poging.werk, nu(), nu(), 'niet gekozen');
      zetWerk(poging, Materiaal.haal(poging.materiaal_id), JSON.parse(conflict.werk), String(opslagId ?? nieuwId()));
    }
    doe('UPDATE conflicten SET opgelost_op = ?, keuze = ? WHERE id = ?', nu(), keuze === 'mijn' ? 'gekozen' : 'niet gekozen', conflict.id);
  });
  return bekijk(ik, pogingId);
}

// Een leerling kan een concept bewust met de docent delen, en dat ook weer stoppen
function deel(ik, pogingId, aan) {
  const poging = pogingVanLeerling(ik, pogingId);
  if (!plaatsBij(ik, poging) || poging.status !== 'bezig') throw nietGevonden();
  doe('UPDATE pogingen SET gedeeld = ? WHERE id = ?', aan ? 1 : 0, poging.id);
  return { gedeeld: Boolean(aan) };
}


// ==================== INLEVEREN ====================

// Levert in. Klik je twee keer, of valt het internet weg? Dan is er toch maar één inzending.
function leverIn(ik, pogingId, body) {
  const uit = samen(() => {
    let poging = pogingVanLeerling(ik, pogingId);
    const plaats = plaatsBij(ik, poging);
    if (poging.status === 'ingeleverd') return { ingeleverd: poging.ingeleverd_op, al: true };
    eisOpen(plaats);
    const opgeslagen = slaOp(poging, body);
    if (opgeslagen.conflict) return opgeslagen;
    poging = pogingVanLeerling(ik, pogingId);
    const materiaal = Materiaal.haal(poging.materiaal_id);
    const werk = JSON.parse(poging.werk);
    if (materiaal.soort === 'schrijven' && !poging.gedaan) throw ongeldig('Write your text first.', 'Schrijf eerst je tekst.');
    if (materiaal.soort === 'vragen' && poging.gedaan < materiaal.aantal && body.metOpen !== true) {
      throw new Fout(409, 'open-vragen', `You have not answered all the questions: ${poging.gedaan} of ${materiaal.aantal}.`, `Je hebt nog niet alle vragen beantwoord: ${poging.gedaan} van de ${materiaal.aantal}.`);
    }
    const tijd = nu();
    doe("UPDATE pogingen SET status = 'ingeleverd', ingeleverd_op = ?, inlever_id = ? WHERE id = ? AND status = 'bezig'", tijd, String(body.inleverId ?? '').slice(0, 60), poging.id);
    if (materiaal.soort === 'vragen') {
      const n = Nakijken.kijkNa(materiaal, werk.antwoorden);
      const vrij = !plaats || plaats.uitgave.vrijgave === 'direct' ? tijd : null;
      doe("INSERT INTO beoordelingen (poging_id, score, max, vragen, doelen, actie, gewijzigd, vrijgegeven_op) VALUES (?, ?, ?, ?, ?, 'klaar', ?, ?)", poging.id, n.score, n.max, JSON.stringify(n.vragen), JSON.stringify(n.doelen), tijd, vrij);
    }
    // Zelf geoefend met schrijven? Dan is er geen docent die nakijkt, en mag je de modeltekst meteen zien.
    else if (!plaats) doe("INSERT INTO beoordelingen (poging_id, actie, gewijzigd, vrijgegeven_op) VALUES (?, 'klaar', ?, ?)", poging.id, tijd, tijd);
    return { ingeleverd: tijd, al: false };
  });
  return alsConflict(uit);
}


// ==================== NAKIJKEN DOOR DE DOCENT ====================

// De docent ziet de tekst pas als de leerling heeft ingeleverd, of het concept bewust deelt
function bekijkAlsDocent(ik, pogingId) {
  const poging = pogingVanDocent(ik, pogingId);
  const m = Materiaal.haal(poging.materiaal_id);
  const mag = poging.status === 'ingeleverd' || poging.gedeeld;
  const b = rij('SELECT * FROM beoordelingen WHERE poging_id = ?', poging.id);
  const werk = mag ? JSON.parse(poging.werk) : null;
  return {
    poging: { id: poging.id, nummer: poging.nummer, soort: poging.soort, status: poging.status, gedaan: poging.gedaan, stap: poging.stap, opgeslagen: poging.opgeslagen_op, ingeleverd: poging.ingeleverd_op, gedeeld: Boolean(poging.gedeeld) },
    leerling: leerlingVanDocent(ik, poging.leerling_id, poging.uitgave.klas_id),
    les: { uitgaveId: poging.uitgave_id, titel: poging.uitgave.titel, klasId: poging.uitgave.klas_id, klas: poging.uitgave.klas.naam, streef: tijdenVoor(poging.uitgave, poging.leerling_id).streef },
    materiaal: { soort: m.soort, module: m.module, titel: m.titel, ondertitel: m.ondertitel, niveau: m.niveau, aantal: m.aantal, inhoud: m.inhoud, ...(m.soort === 'schrijven' && { model: m.sleutel.model, docent: m.sleutel.docent }) },
    werk,
    beoordeling: b && { score: b.score, max: b.max, rubric: b.rubric && JSON.parse(b.rubric), opmerking: b.opmerking, volgendeStap: b.volgende_stap, actie: b.actie, vrijgegeven: b.vrijgegeven_op, ...(m.soort === 'vragen' && { uitslag: Nakijken.maakUitslag(m, werk.antwoorden, JSON.parse(b.vragen), true) }) },
    versies: rijen('SELECT p.id, p.nummer, p.soort, p.status, p.ingeleverd_op AS ingeleverd, b.vrijgegeven_op AS feedback FROM pogingen p LEFT JOIN beoordelingen b ON b.poging_id = p.id WHERE p.leerling_id = ? AND p.onderdeel_id = ? ORDER BY p.nummer', poging.leerling_id, poging.onderdeel_id),
    volgende: rij(`SELECT p.id FROM pogingen p JOIN onderdelen o ON o.id = p.onderdeel_id JOIN varianten v ON v.id = o.variant_id JOIN klasleden l ON l.klas_id = ? AND l.leerling_id = p.leerling_id AND l.status = 'lid'
      LEFT JOIN beoordelingen b ON b.poging_id = p.id WHERE v.uitgave_id = ? AND p.status = 'ingeleverd' AND b.vrijgegeven_op IS NULL AND p.id <> ? ORDER BY p.ingeleverd_op`, poging.uitgave.klas_id, poging.uitgave_id, poging.id)?.id ?? null,
  };
}

// Bewaart de feedback, publiceert hem, of geeft het werk terug om te verbeteren
function beoordeel(ik, pogingId, body) {
  return samen(() => {
    const poging = pogingVanDocent(ik, pogingId);
    if (poging.status !== 'ingeleverd') throw ongeldig('This work has not been handed in yet.', 'Dit werk is nog niet ingeleverd.');
    const m = Materiaal.haal(poging.materiaal_id);
    const oud = rij('SELECT * FROM beoordelingen WHERE poging_id = ?', poging.id);
    const opmerking = tekst(body.opmerking, { naam: 'comment', max: 4000, leeg: true }), stap = tekst(body.volgendeStap, { naam: 'next step', max: 500, leeg: true });
    const terug = body.actie === 'terug', vrij = terug || body.actie === 'publiceer';
    let { score = null, max = null, doelen = null, rubric = null } = oud ?? {};

    if (m.soort === 'schrijven' && m.inhoud.rubric) {
      const { criteria, stappen } = m.inhoud.rubric;
      const punten = Object.fromEntries(criteria.map((_, i) => [i, Number(body.rubric?.[i])]).filter(([, p]) => Number.isInteger(p) && p >= Math.min(...stappen) && p <= stappen[0]));
      const compleet = Object.keys(punten).length === criteria.length;
      rubric = JSON.stringify(punten);
      score = compleet ? Object.values(punten).reduce((a, b) => a + b, 0) : null;   // een halve rubric geeft geen cijfer
      max = compleet ? criteria.length * stappen[0] : null;
      doelen = JSON.stringify(Object.fromEntries(Object.entries(punten).map(([i, p]) => [criteria[i].naam, [p, stappen[0]]])));
    }
    if (vrij && m.soort === 'schrijven' && !opmerking && !stap && score === null) throw ongeldig('Write a comment or fill in the whole rubric first.', 'Schrijf eerst een opmerking of vul de hele rubric in.');
    if (terug && !opmerking && !stap) throw ongeldig('Tell the pupil what to improve.', 'Vertel de leerling wat er beter kan.');
    if (oud?.vrijgegeven_op && oud.actie === 'verbeter' && !terug && body.actie !== 'bewaar') throw ongeldig('This work has already been returned.', 'Dit werk is al teruggegeven.');

    const nieuwste = laatste(poging.leerling_id, poging.onderdeel_id);
    if (terug && nieuwste.id !== poging.id) throw ongeldig('There is already a newer version of this work.', 'Er is al een nieuwere versie van dit werk.');
    const actie = terug || (oud?.actie === 'verbeter' && oud.vrijgegeven_op) ? 'verbeter' : 'klaar';
    doe(`INSERT INTO beoordelingen (poging_id, docent_id, score, max, vragen, doelen, rubric, opmerking, volgende_stap, actie, gewijzigd, vrijgegeven_op) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (poging_id) DO UPDATE SET docent_id = excluded.docent_id, score = excluded.score, max = excluded.max, doelen = excluded.doelen, rubric = excluded.rubric, opmerking = excluded.opmerking,
        volgende_stap = excluded.volgende_stap, actie = excluded.actie, gewijzigd = excluded.gewijzigd, vrijgegeven_op = COALESCE(vrijgegeven_op, excluded.vrijgegeven_op)`,
    poging.id, ik.id, score, max, doelen, rubric, opmerking, stap, actie, nu(), vrij ? nu() : null);

    if (terug) {
      const oudWerk = JSON.parse(poging.werk);
      nieuwePoging({ leerlingId: poging.leerling_id, onderdeelId: poging.onderdeel_id, materiaal: m, soort: 'verbetering', nummer: poging.nummer + 1, werk: { ...oudWerk, stap: m.soort === 'vragen' ? 1 : 'write' } });
    }
    noteer(ik.id, terug ? 'werk teruggegeven' : vrij ? 'feedback gepubliceerd' : 'feedback bewaard', poging.id);
    return { ok: true };
  });
}

// Geeft in één keer alle uitslagen van de gesloten vragen vrij
function geefVrij(ik, uitgaveId) {
  const uitgave = uitgaveVanDocent(ik, uitgaveId);
  const aantal = doe(`UPDATE beoordelingen SET vrijgegeven_op = ? WHERE vrijgegeven_op IS NULL AND vragen IS NOT NULL AND poging_id IN
    (SELECT p.id FROM pogingen p JOIN onderdelen o ON o.id = p.onderdeel_id JOIN varianten v ON v.id = o.variant_id WHERE v.uitgave_id = ?)`, nu(), uitgave.id);
  noteer(ik.id, 'uitslagen vrijgegeven', uitgave.id);
  return { aantal };
}

// Een nieuwe poging: de leerling begint opnieuw. De oude poging blijft bewaard.
function geefNieuwePoging(ik, uitgaveId, { leerlingId, onderdeelId }) {
  return samen(() => {
    const uitgave = uitgaveVanDocent(ik, uitgaveId);
    const leerling = leerlingVanDocent(ik, leerlingId, uitgave.klas_id);
    const onderdeel = rij('SELECT o.* FROM onderdelen o JOIN varianten v ON v.id = o.variant_id WHERE o.id = ? AND v.uitgave_id = ?', String(onderdeelId), uitgave.id);
    if (!onderdeel || variantVan(uitgave, leerling.id)?.id !== onderdeel.variant_id) throw nietGevonden();
    const oud = laatste(leerling.id, onderdeel.id);
    if (oud?.status !== 'ingeleverd') throw ongeldig('This pupil has not handed in this part yet.', 'Deze leerling heeft dit onderdeel nog niet ingeleverd.');
    nieuwePoging({ leerlingId: leerling.id, onderdeelId: onderdeel.id, materiaal: Materiaal.haal(onderdeel.materiaal_id), soort: 'opnieuw', nummer: oud.nummer + 1 });
    noteer(ik.id, 'nieuwe poging gegeven', leerling.id);
    return { ok: true };
  });
}

module.exports = { begin, oefen, bekijk, bewaar, losConflictOp, deel, leverIn, bekijkAlsDocent, beoordeel, geefVrij, geefNieuwePoging, plaatsVan };
