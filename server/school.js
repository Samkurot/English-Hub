'use strict';

// Schoolserver: de school regelen. Hier komt een docent bij, en hier gaat een account of oud werk weg.
//
// Twee plekken gebruiken dit bestand:
//   beheer.html    de pagina School, voor een docent die beheerder is
//   beheer.js      opdrachten typen op de computer van de server
//
// "ik" is de beheerder. Alles gaat alleen over de eigen school van die beheerder.

const crypto = require('node:crypto');
const instellingen = require('./instellingen');
const { rij, rijen, doe, samen, noteer } = require('./database');
const { Fout, nietGevonden, ongeldig, nieuwId, nu, tekst } = require('./hulp');
const Inloggen = require('./inloggen');
const Kopie = require('./kopie');
const Rechten = require('./admin/rechten');

const tel = (sql, ...waarden) => rij(sql, ...waarden).n;

// Een account van de eigen school. Bestaat het niet, dan zegt de server alleen "niet gevonden".
function account(ik, id) {
  const gevonden = rij(`SELECT u.id, u.name AS naam, u.username AS gebruikersnaam, p.rol, p.beheerder, p.actief,
      EXISTS (SELECT 1 FROM account a WHERE a.userId = u.id AND a.providerId = 'microsoft') AS microsoft,
      EXISTS (SELECT 1 FROM account a WHERE a.userId = u.id) AS binnengeweest
    FROM user u JOIN profielen p ON p.gebruiker_id = u.id WHERE u.id = ? AND p.school_id = ?`, String(id), ik.schoolId);
  if (!gevonden) throw nietGevonden();
  return { ...gevonden, beheerder: gevonden.beheerder === 1, actief: gevonden.actief === 1, microsoft: gevonden.microsoft === 1, binnengeweest: gevonden.binnengeweest === 1 };
}
const nietJezelf = (ik, id) => { if (ik.id === id) throw ongeldig('You cannot change this for yourself. Ask another administrator.', 'Dit kun je niet bij jezelf veranderen. Vraag het aan een andere beheerder.'); };
const klassenVan = (docentId) => rijen('SELECT k.id, k.naam, k.schooljaar FROM klassen k JOIN klas_docenten d ON d.klas_id = k.id WHERE d.docent_id = ? AND k.gearchiveerd_op IS NULL ORDER BY k.naam', docentId);


// ==================== DE EERSTE KEER ====================

const isLeeg = () => !rij('SELECT 1 FROM scholen');

async function maakSchool(naam) {
  const id = nieuwId();
  doe('INSERT INTO scholen (id, naam, tijdzone, gemaakt) VALUES (?, ?, ?, ?)', id, naam, instellingen.tijdzone, nu());
  return id;
}

// Is er één school, en is Microsoft ingesteld? Dan horen die bij elkaar.
function koppelMicrosoft() {
  const scholen = rijen('SELECT id, ms_tenant FROM scholen');
  if (instellingen.microsoft && scholen.length === 1 && !scholen[0].ms_tenant) doe('UPDATE scholen SET ms_tenant = ? WHERE id = ?', instellingen.microsoft.tenantId, scholen[0].id);
}

// Maakt één keer de school en de eerste beheerder. Dat kan alleen met de startcode uit de instellingen van de server.
// Daarna is er een school, en doet deze deur het nooit meer.
const afdruk = (code) => crypto.createHash('sha256').update(String(code ?? '').trim()).digest();
let bezig = false;
async function begin(body) {
  if (instellingen.proef || bezig || !isLeeg()) throw nietGevonden();
  if (!crypto.timingSafeEqual(afdruk(body.startcode), afdruk(instellingen.startcode))) throw new Fout(401, 'startcode', 'This start code is not correct.', 'Deze startcode klopt niet. Je vindt hem bij de instellingen van je hosting: ENGLISH_HUB_STARTCODE.');
  const school = tekst(body.school, { naam: 'name of the school', max: 80 });
  const naam = tekst(body.naam, { naam: 'your name', max: 60 });
  const gebruikersnaam = keurNaam(body.gebruikersnaam);
  Inloggen.keurWachtwoord(body.wachtwoord, gebruikersnaam, 'docent');
  bezig = true;
  let schoolId;
  try {
    schoolId = await maakSchool(school);
    const nieuw = await Inloggen.maakAccount({ naam, gebruikersnaam, schoolId, rol: 'docent' });
    await Inloggen.zetWachtwoord(nieuw.id, body.wachtwoord);
    doe('UPDATE profielen SET beheerder = 1 WHERE gebruiker_id = ?', nieuw.id);
    koppelMicrosoft();
    noteer(nieuw.id, 'school begonnen');
    return gebruikersnaam;
  } catch (fout) {
    if (schoolId) samen(() => { doe('DELETE FROM user WHERE id IN (SELECT gebruiker_id FROM profielen WHERE school_id = ?)', schoolId); doe('DELETE FROM scholen WHERE id = ?', schoolId); });
    throw fout;
  } finally { bezig = false; }
}

function keurNaam(waarde) {
  const naam = tekst(waarde, { naam: 'username', max: 40 }).toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9._]*[a-z0-9])?$/.test(naam) || naam.length < 3) throw ongeldig('A username has at least 3 characters: letters, numbers and full stops.', 'Een gebruikersnaam heeft minstens 3 tekens: letters, cijfers en punten.');
  if (rij('SELECT 1 FROM user WHERE username = ?', naam)) throw new Fout(409, 'bestaat', 'This username is already in use.', 'Deze gebruikersnaam bestaat al.');
  return naam;
}


// ==================== DE SCHOOL ====================

function bekijk(ik) {
  const school = rij('SELECT naam, bewaar_maanden, ms_tenant FROM scholen WHERE id = ?', ik.schoolId);
  const docenten = rijen("SELECT u.id FROM user u JOIN profielen p ON p.gebruiker_id = u.id WHERE p.school_id = ? AND p.rol = 'docent' AND p.actief = 1 ORDER BY u.name COLLATE NOCASE", ik.schoolId)
    .map(({ id }) => ({ ...account(ik, id), klassen: klassenVan(id).map((k) => k.naam) }));
  return {
    naam: school.naam, maanden: school.bewaar_maanden, microsoft: Boolean(instellingen.microsoft && school.ms_tenant),
    leerlingen: tel("SELECT COUNT(*) AS n FROM profielen WHERE school_id = ? AND rol = 'leerling' AND actief = 1", ik.schoolId),
    klassen: tel('SELECT COUNT(*) AS n FROM klassen WHERE school_id = ? AND gearchiveerd_op IS NULL', ik.schoolId),
    docenten, oud: telOud(ik), kopieen: { laatste: Kopie.lijst()[0] ?? null, aantal: Kopie.lijst().length, namen: Kopie.lijst().map((k) => k.naam) },
  };
}

function wijzig(ik, body) {
  const naam = tekst(body.naam, { naam: 'name of the school', max: 80 });
  const maanden = Number(body.maanden);
  if (!Number.isInteger(maanden) || maanden < 1 || maanden > 120) throw ongeldig('Choose a number of months between 1 and 120.', 'Kies een aantal maanden tussen 1 en 120.');
  doe('UPDATE scholen SET naam = ?, bewaar_maanden = ? WHERE id = ?', naam, maanden, ik.schoolId);
  noteer(ik.id, 'school gewijzigd', `${maanden} maanden bewaren`);
  return { naam, maanden };
}

// Werk dat ouder is dan de bewaartermijn van de school
const OUD = 'leerling_id IN (SELECT gebruiker_id FROM profielen WHERE school_id = ?) AND COALESCE(ingeleverd_op, opgeslagen_op, gemaakt) < ?';
function grens(ik) {
  const { tijdzone, bewaar_maanden: maanden } = rij('SELECT tijdzone, bewaar_maanden FROM scholen WHERE id = ?', ik.schoolId);
  return Temporal.Now.zonedDateTimeISO(tijdzone).subtract({ months: maanden }).epochMilliseconds;
}
const telOud = (ik) => tel(`SELECT COUNT(*) AS n FROM pogingen WHERE ${OUD}`, ik.schoolId, grens(ik));
function ruimOp(ik) {
  const tot = grens(ik);
  return samen(() => {
    const aantal = doe(`DELETE FROM pogingen WHERE ${OUD}`, ik.schoolId, tot);
    doe('DELETE FROM activatiecodes WHERE verloopt < ? AND gebruiker_id IN (SELECT gebruiker_id FROM profielen WHERE school_id = ?)', tot, ik.schoolId);
    doe('DELETE FROM logboek WHERE op < ? AND wie IN (SELECT gebruiker_id FROM profielen WHERE school_id = ?)', tot, ik.schoolId);   // alleen van de eigen school
    noteer(ik.id, 'opgeruimd', String(aantal));
    return { aantal };
  });
}


// ==================== ACCOUNTS ====================

async function voegDocentToe(ik, body) {
  const naam = tekst(body.naam, { naam: 'name', max: 60 });
  const gebruikersnaam = body.gebruikersnaam ? keurNaam(body.gebruikersnaam) : undefined;
  const nieuw = await Inloggen.maakAccount({ naam, gebruikersnaam, schoolId: ik.schoolId, rol: 'docent' });
  noteer(ik.id, 'docent gemaakt', nieuw.id);
  return { ...nieuw, ...Inloggen.maakActivatiecode(nieuw.id, ik.id) };
}

// Zoekt op naam of gebruikersnaam. Zonder zoekwoord komt er niets: de beheerder hoeft niet door alle leerlingen te bladeren.
function zoek(ik, woord) {
  const zoekterm = String(woord ?? '').trim().slice(0, 60);
  if (zoekterm.length < 2) return [];
  const patroon = `%${zoekterm.replace(/[\\%_]/g, '\\$&')}%`;
  return rijen("SELECT u.id FROM user u JOIN profielen p ON p.gebruiker_id = u.id WHERE p.school_id = ? AND (u.name LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\') ORDER BY u.name COLLATE NOCASE LIMIT 20", ik.schoolId, patroon, patroon)
    .map(({ id }) => ({ ...account(ik, id), werk: tel('SELECT COUNT(*) AS n FROM pogingen WHERE leerling_id = ?', id),
      klassen: rijen("SELECT k.naam FROM klasleden l JOIN klassen k ON k.id = l.klas_id WHERE l.leerling_id = ? AND l.status = 'lid' AND k.gearchiveerd_op IS NULL ORDER BY k.naam", id).map((k) => k.naam) }));
}

function nieuweCode(ik, id) {
  const wie = account(ik, id);
  if (wie.microsoft || !wie.gebruikersnaam) throw new Fout(409, 'schoollogin', 'This person signs in with a school account. The school can reset that password.', 'Deze persoon logt in met een schoolaccount. De school kan dat wachtwoord herstellen.');
  if (!wie.actief) throw ongeldig('This account is closed.', 'Dit account is gesloten.');
  if (!ik.platform) Rechten.eisGewoonAccount(wie.id);
  return { ...wie, ...Inloggen.nieuweToegang(wie.id, ik.id) };
}

function hernoem(ik, id, nieuweNaam) {
  const wie = account(ik, id);
  const naam = tekst(nieuweNaam, { naam: 'name', max: 60 });
  if (!ik.platform) Rechten.eisGewoonAccount(wie.id);
  doe('UPDATE user SET name = ? WHERE id = ?', naam, wie.id);
  noteer(ik.id, 'naam gewijzigd', wie.id);
  return { ...wie, naam };
}

// Van leerling docent maken. Dat is nodig als een collega voor het eerst met Microsoft inlogt.
function maakDocent(ik, id) {
  const wie = account(ik, id);
  if (wie.rol === 'docent' && wie.actief) return wie;
  samen(() => {
    doe("UPDATE profielen SET rol = 'docent', actief = 1 WHERE gebruiker_id = ?", wie.id);
    doe('DELETE FROM session WHERE userId = ?', wie.id);   // opnieuw inloggen, met de nieuwe rechten
    noteer(ik.id, 'docentrechten gegeven', wie.id);
  });
  return account(ik, id);
}

function zetBeheerder(ik, id, aan) {
  nietJezelf(ik, id);
  const wie = account(ik, id);
  if (wie.rol !== 'docent' || !wie.actief) throw ongeldig('Only a teacher can be an administrator.', 'Alleen een docent kan beheerder zijn.');
  doe('UPDATE profielen SET beheerder = ? WHERE gebruiker_id = ?', aan ? 1 : 0, wie.id);
  noteer(ik.id, aan ? 'beheerder gemaakt' : 'beheer ingetrokken', wie.id);
  return account(ik, id);
}

// Een docent stopt. Het account gaat dicht, en een collega neemt de klassen over. Er gaat geen werk van leerlingen weg.
function stopDocent(ik, id, naarId) {
  nietJezelf(ik, id);
  const wie = account(ik, id);
  if (wie.rol !== 'docent') throw nietGevonden();
  if (!ik.platform) Rechten.eisGewoonAccount(wie.id);
  Rechten.eisNietLaatste(wie.id);
  const klassen = rijen('SELECT klas_id FROM klas_docenten WHERE docent_id = ?', wie.id);
  const opvolger = klassen.length ? account(ik, naarId ?? ik.id) : null;
  if (opvolger && (opvolger.rol !== 'docent' || !opvolger.actief || opvolger.id === wie.id)) throw ongeldig('Choose a teacher who takes over the classes.', 'Kies een docent die de klassen overneemt.');
  samen(() => {
    for (const { klas_id: klas } of klassen) doe('INSERT OR IGNORE INTO klas_docenten (klas_id, docent_id) VALUES (?, ?)', klas, opvolger.id);
    doe('DELETE FROM klas_docenten WHERE docent_id = ?', wie.id);
    doe('UPDATE activatiecodes SET ingetrokken_op = ? WHERE gebruiker_id = ? AND gebruikt_op IS NULL AND ingetrokken_op IS NULL', nu(), wie.id);
    doe('UPDATE profielen SET actief = 0, beheerder = 0 WHERE gebruiker_id = ?', wie.id);
    doe('DELETE FROM session WHERE userId = ?', wie.id);
    noteer(ik.id, 'docent gestopt', wie.id);
  });
  return { ...wie, klassen: klassen.length, naar: opvolger?.naam ?? null };
}

// Alles wat er over iemand is bewaard. Voor een leerling of ouder die daarom vraagt.
function inzage(ik, id) {
  const wie = account(ik, id);
  noteer(ik.id, 'inzage gemaakt', wie.id);
  return {
    gemaakt: new Date().toISOString(), account: wie,
    klassen: rijen('SELECT k.naam, k.schooljaar, l.status, l.sinds FROM klasleden l JOIN klassen k ON k.id = l.klas_id WHERE l.leerling_id = ?', wie.id),
    werk: rijen(`SELECT m.titel, m.ondertitel, p.nummer, p.soort, p.status, p.werk, p.begonnen_op, p.opgeslagen_op, p.ingeleverd_op, b.score, b.max, b.opmerking, b.volgende_stap, b.rubric, b.vrijgegeven_op
      FROM pogingen p JOIN materiaal m ON m.id = p.materiaal_id LEFT JOIN beoordelingen b ON b.poging_id = p.id WHERE p.leerling_id = ? ORDER BY p.gemaakt`, wie.id).map((w) => ({ ...w, werk: JSON.parse(w.werk) })),
    anderVersies: rijen('SELECT c.werk, c.gemaakt FROM conflicten c JOIN pogingen p ON p.id = c.poging_id WHERE p.leerling_id = ?', wie.id),
  };
}

// Wat gaat er weg als je dit account verwijdert?
function watGaatWeg(ik, id) {
  const wie = account(ik, id);
  Rechten.eisGewoonAccount(wie.id);
  if (rij('SELECT 1 FROM lessen WHERE docent_id = ?', wie.id)) throw new Fout(409, 'heeft-lessen', 'This teacher still has lessons that classes use. Close the account instead.', 'Deze docent heeft nog lessen die klassen gebruiken. Sluit het account in plaats van het te verwijderen.');
  return { ...wie, werk: tel('SELECT COUNT(*) AS n FROM pogingen WHERE leerling_id = ?', wie.id) };
}
function verwijder(ik, id) {
  nietJezelf(ik, id);
  const wie = watGaatWeg(ik, id);
  samen(() => { doe('DELETE FROM user WHERE id = ?', wie.id); noteer(ik.id, 'account verwijderd'); });
  return wie;
}

module.exports = { keurNaam, isLeeg, maakSchool, koppelMicrosoft, begin, bekijk, wijzig, telOud, ruimOp, voegDocentToe, zoek, nieuweCode, hernoem, maakDocent, zetBeheerder, stopDocent, inzage, watGaatWeg, verwijder, account };
