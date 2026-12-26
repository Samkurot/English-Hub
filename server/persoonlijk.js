'use strict';

// Schoolserver: het gratis persoonlijke account.
//
// Zo'n account is alleen voor wat gratis is: favoriete lessen, en later misschien eigen instellingen van Grade Studio.
//   - Het gebruikt dezelfde inlogbibliotheek als alle andere accounts. Er is dus geen tweede inlogsysteem.
//   - Het hoort niet bij een school, en krijgt nooit rechten van een docent of beheerder.
//     Iemand kan zelf "docent" kiezen. Dat bepaalt alleen welke gratis onderdelen erbij passen.
//   - We vragen geen naam en geen e-mailadres. Daarom krijg je een herstelcode voor als je je wachtwoord vergeet.
//   - Het gebruikt geen leerlingplaats, en er komt geen offerte, contract of factuur.

const { rij, doe, samen, noteer } = require('./database');
const { Fout, nietGevonden, ongeldig, nu, keuze } = require('./hulp');
const Inloggen = require('./inloggen');
const { voegToe } = require('./admin/handelingen');
const { eis } = require('./admin/rechten');
const { blader } = require('./admin/basis');
const Aanbod = require('./admin/aanbod');

const CODE_DAGEN = 20 * 365;   // een herstelcode bewaar je zelf. Hij verloopt daarom niet na een week, zoals een code van school.
const herstelcode = (id) => Inloggen.maakActivatiecode(id, id, CODE_DAGEN).code;
const eigen = (ik) => { if (ik?.rol !== 'persoonlijk') throw nietGevonden(); return ik; };

async function maak(body) {
  if (!Aanbod.accountHeeftZin()) throw new Fout(403, 'dicht', 'You cannot make a free account at the moment.', 'Je kunt nu geen gratis account maken. Er is niets waarvoor je er een nodig hebt.');
  if (body.akkoord !== true) throw ongeldig('Please read and tick the box first.', 'Lees eerst de tekst en zet een vinkje.');
  const soort = keuze(body.soort, ['docent', 'leerling'], null);
  if (!soort) throw ongeldig('Choose: teacher or pupil.', 'Kies eerst: docent of leerling.');
  const naam = require('./school').keurNaam(body.gebruikersnaam);
  Inloggen.keurWachtwoord(body.wachtwoord, naam, 'persoonlijk');
  const nieuw = await Inloggen.maakAccount({ naam, gebruikersnaam: naam });
  try {
    await Inloggen.zetWachtwoord(nieuw.id, body.wachtwoord);
    doe('INSERT INTO persoonlijk (gebruiker_id, soort, gemaakt) VALUES (?, ?, ?)', nieuw.id, soort, nu());
  } catch (fout) { doe('DELETE FROM user WHERE id = ?', nieuw.id); throw fout; }
  return { naam, code: herstelcode(nieuw.id) };
}
function bekijk(ik) {
  const p = rij('SELECT soort, gemaakt FROM persoonlijk WHERE gebruiker_id = ?', ik.id);
  return { gebruikersnaam: ik.gebruikersnaam, soort: p?.soort ?? ik.rol, gemaakt: p?.gemaakt ?? null, persoonlijk: Boolean(p), favorieten: Aanbod.openbaar(ik).onderdelen.filter((o) => o.favoriet) };
}
async function eisWachtwoord(ik, wachtwoord) { if (!await Inloggen.kloptWachtwoord(ik.id, wachtwoord)) throw new Fout(400, 'wachtwoord', 'This password is not correct.', 'Dit wachtwoord klopt niet.'); }
async function nieuweCode(ik, { wachtwoord }) { await eisWachtwoord(eigen(ik), wachtwoord); return { code: herstelcode(ik.id) }; }
async function verwijder(ik, { wachtwoord }) {
  await eisWachtwoord(eigen(ik), wachtwoord);
  samen(() => { doe('DELETE FROM user WHERE id = ?', ik.id); noteer(null, 'gratis account verwijderd'); });   // de favorieten en de codes gaan vanzelf mee
  return { ok: true };
}
// Alleen een les of verzameling die nu gratis is, kan een favoriet worden. Weghalen kan altijd.
function favoriet(ik, { sleutel, aan }) {
  const s = String(sleutel ?? '').slice(0, 200);
  if (aan !== true) doe('DELETE FROM favorieten WHERE gebruiker_id = ? AND sleutel = ?', ik.id, s);
  else {
    if (!Aanbod.openbaar().onderdelen.some((o) => o.sleutel === s && o.soort !== 'tool')) throw nietGevonden();
    doe('INSERT OR IGNORE INTO favorieten (gebruiker_id, sleutel, gemaakt) VALUES (?, ?, ?)', ik.id, s, nu());
  }
  return { favoriet: aan === true };
}

// ---------- In het beheer ----------
// De eigenaar ziet alleen de gebruikersnaam en wanneer het account is gemaakt. Geen favorieten en geen normeringen.

function lijst(ik, vraag) {
  eis(ik, 'aanbod');
  const waar = vraag.stand === 'geblokkeerd' ? ['p.geblokkeerd_op IS NOT NULL'] : vraag.stand === 'open' ? ['p.geblokkeerd_op IS NULL'] : [], waarden = [];
  if (['docent', 'leerling'].includes(vraag.soort)) { waar.push('p.soort = ?'); waarden.push(vraag.soort); }
  return { ...blader(vraag, { kies: 'u.id, u.username AS gebruikersnaam, p.soort, p.gemaakt, p.gezien_op AS gezien, p.geblokkeerd_op AS dicht', van: 'persoonlijk p JOIN user u ON u.id = p.gebruiker_id', waar, waarden, zoekIn: ['u.username'], sorteer: { naam: 'u.username', gemaakt: 'p.gemaakt', gezien: 'p.gezien_op' }, standaard: 'gemaakt af' }), kanNieuw: Aanbod.accountHeeftZin() };
}
const haal = (id) => rij('SELECT u.id, u.username AS naam, p.* FROM persoonlijk p JOIN user u ON u.id = p.gebruiker_id WHERE u.id = ?', String(id ?? '')) ?? (() => { throw nietGevonden(); })();
const actie = (titel, knop, kijken, uitvoer, extra = {}) => ({ ...extra, kijk(ik, { gebruiker }) { eis(ik, 'aanbod'); const p = haal(gebruiker); return { titel, knop, object: { soort: 'gratis account', id: p.id, naam: p.naam }, ...kijken(p) }; }, doe(ik, { gebruiker }) { return uitvoer(haal(gebruiker)); } });
voegToe({
  'gratis-account-blokkeren': actie('Gratis account blokkeren', 'Blokkeer', (p) => ({ gevolgen: ['Deze persoon wordt overal uitgelogd en kan niet meer inloggen.', 'Wat gratis is zonder account, kan deze persoon nog wel gebruiken.'], herstel: 'Ja. Je kunt de blokkade opheffen.', kan: !p.geblokkeerd_op, waarom: 'Dit account is al geblokkeerd.' }), (p) => { doe('UPDATE persoonlijk SET geblokkeerd_op = ? WHERE gebruiker_id = ?', nu(), p.id); doe('DELETE FROM session WHERE userId = ?', p.id); return { na: { stand: 'geblokkeerd' } }; }),
  'gratis-account-openen': actie('Blokkade opheffen', 'Hef de blokkade op', (p) => ({ gevolgen: ['Deze persoon kan weer inloggen.'], herstel: 'Ja.', kan: Boolean(p.geblokkeerd_op), waarom: 'Dit account is niet geblokkeerd.' }), (p) => { doe('UPDATE persoonlijk SET geblokkeerd_op = NULL WHERE gebruiker_id = ?', p.id); return { na: { stand: 'open' } }; }),
  'gratis-account-verwijderen': actie('Gratis account verwijderen', 'Verwijder voorgoed', () => ({ gevolgen: ['Het account en de favorieten gaan voorgoed weg.'], herstel: 'Nee. Dit kun je niet terugdraaien.', alternatieven: ['Blokkeer het account. Dan blijft alles bewaard.'] }), (p) => { doe('DELETE FROM user WHERE id = ?', p.id); return { na: { stand: 'verwijderd' } }; }, { opnieuw: true }),
});

module.exports = { maak, bekijk, nieuweCode, verwijder, favoriet, lijst, herstelcode };
