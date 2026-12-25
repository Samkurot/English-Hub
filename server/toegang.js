'use strict';

// Schoolserver: wie mag wat? Elke aanvraag komt eerst hier langs.
//
// De regel is simpel: zonder recht krijg je niets te zien. Je krijgt dan hetzelfde antwoord
// als wanneer iets niet bestaat. Zo kun je ook met een directe link niets te weten komen.
//
//   Een docent ziet alleen de eigen klassen, op de eigen school.
//   Een leerling ziet alleen het eigen werk, in een klas waar die leerling echt lid van is.
//   Een beheerder is een docent die ook de accounts van de eigen school regelt.
//   Een persoonlijk account hoort niet bij een school. Het ziet nooit een klas, een leerling of een resultaat.
//   Welke lessen en bestanden iemand mag gebruiken, staat in admin/toegangsregels.js.
//   Het Admin Dashboard heeft eigen rechten. Die staan in admin/rechten.js.

const { rij, doe } = require('./database');
const { Fout, nietGevonden, nu } = require('./hulp');

function eisRol(ik, rol) {
  if (rol === 'beheer') return require('./admin/rechten').eisBeheer(ik);   // het Admin Dashboard heeft eigen rechten
  if (!ik) throw new Fout(401, 'niet-ingelogd', 'Please sign in first.', 'Log eerst in.');
  if (rol === 'account') { if (!['docent', 'persoonlijk'].includes(ik.rol)) throw nietGevonden(); return; }
  if (rol === 'beheerder' ? ik.rol !== 'docent' || !ik.beheerder : rol ? ik.rol !== rol : !['docent', 'leerling'].includes(ik.rol)) throw nietGevonden();
}

// ---------- Docent ----------

function klasVanDocent(ik, klasId) {
  const klas = rij(`SELECT k.* FROM klassen k JOIN klas_docenten d ON d.klas_id = k.id
    WHERE k.id = ? AND d.docent_id = ? AND k.school_id = ?`, String(klasId), ik.id, ik.schoolId);
  if (!klas) throw nietGevonden();
  return klas;
}

function uitgaveVanDocent(ik, uitgaveId) {
  const uitgave = rij('SELECT * FROM uitgaven WHERE id = ?', String(uitgaveId));
  if (!uitgave) throw nietGevonden();
  return { ...uitgave, klas: klasVanDocent(ik, uitgave.klas_id) };
}

function lesVanDocent(ik, lesId) {
  const les = rij('SELECT * FROM lessen WHERE id = ? AND docent_id = ? AND verwijderd_op IS NULL', String(lesId), ik.id);
  if (!les) throw nietGevonden();
  return les;
}

// Een leerling die nu echt in een klas van deze docent zit
function leerlingVanDocent(ik, leerlingId, klasId = null) {
  const leerling = rij(`SELECT u.id, u.name AS naam, u.username AS gebruikersnaam FROM klasleden l
    JOIN klassen k ON k.id = l.klas_id JOIN klas_docenten d ON d.klas_id = k.id AND d.docent_id = ?
    JOIN profielen p ON p.gebruiker_id = l.leerling_id AND p.rol = 'leerling' AND p.school_id = ?
    JOIN user u ON u.id = l.leerling_id
    WHERE l.leerling_id = ? AND l.status = 'lid' AND k.school_id = ? AND (? IS NULL OR k.id = ?)`, ik.id, ik.schoolId, String(leerlingId), ik.schoolId, klasId, klasId);
  if (!leerling) throw nietGevonden();
  return leerling;
}

// Het werk van een leerling. Alleen klassikaal werk, en alleen als de leerling nog in de klas zit.
function pogingVanDocent(ik, pogingId) {
  const poging = rij(`SELECT p.*, v.uitgave_id FROM pogingen p JOIN onderdelen o ON o.id = p.onderdeel_id JOIN varianten v ON v.id = o.variant_id WHERE p.id = ?`, String(pogingId));
  if (!poging) throw nietGevonden();
  const uitgave = uitgaveVanDocent(ik, poging.uitgave_id);
  leerlingVanDocent(ik, poging.leerling_id, uitgave.klas_id);
  return { ...poging, uitgave };
}

// ---------- Leerling ----------

const isLid = (leerlingId, klasId) => Boolean(rij("SELECT 1 FROM klasleden WHERE klas_id = ? AND leerling_id = ? AND status = 'lid'", klasId, leerlingId));

function pogingVanLeerling(ik, pogingId) {
  const poging = rij('SELECT * FROM pogingen WHERE id = ? AND leerling_id = ?', String(pogingId), ik.id);
  if (!poging) throw nietGevonden();
  return poging;
}

// ---------- Te veel foute pogingen ----------
// We tellen per gebruikersnaam of per account, en ook per internetadres. Een hele klas zit vaak op
// hetzelfde internetadres. Daarom is die laatste grens veel hoger.

const KWARTIER = 15 * 60 * 1000;

function magNog(sleutel, grens) {
  const stand = rij('SELECT aantal, tot FROM tempo WHERE sleutel = ?', sleutel);
  if (stand && stand.tot > nu() && stand.aantal >= grens) {
    const minuten = Math.ceil((stand.tot - nu()) / 60000);
    throw new Fout(429, 'te-vaak', `Too many attempts. Please wait ${minuten} ${minuten === 1 ? 'minute' : 'minutes'}.`, `Te veel pogingen. Wacht ${minuten} ${minuten === 1 ? 'minuut' : 'minuten'}.`, { minuten });
  }
}

function telFout(sleutel) {
  doe(`INSERT INTO tempo (sleutel, aantal, tot) VALUES (?, 1, ?)
    ON CONFLICT (sleutel) DO UPDATE SET aantal = CASE WHEN tot < ? THEN 1 ELSE aantal + 1 END, tot = CASE WHEN tot < ? THEN excluded.tot ELSE tot END`,
  sleutel, nu() + KWARTIER, nu(), nu());
  if (Math.random() < 0.02) doe('DELETE FROM tempo WHERE tot < ?', nu());   // af en toe opruimen
}

const vergeetFouten = (sleutel) => doe('DELETE FROM tempo WHERE sleutel = ?', sleutel);

module.exports = { eisRol, klasVanDocent, uitgaveVanDocent, lesVanDocent, leerlingVanDocent, pogingVanDocent, isLid, pogingVanLeerling, magNog, telFout, vergeetFouten };
