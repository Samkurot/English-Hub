'use strict';

// Beheer: vragen van scholen (tickets) en mededelingen.
//
// Een bericht is óf een antwoord dat de vrager ziet, óf een interne notitie. Die twee staan apart en zien er anders uit.
// Er is geen e-mail gekoppeld. Een antwoord staat dus op de hulppagina van de docent, en gaat nergens anders heen.

const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nu, nietGevonden, tekst } = require('../hulp');
const { mis, veld, kies, dag, eisRevisie, blader, volgNummer, beginVan, eindVan, tel, toonDag, vandaag } = require('./basis');
const { mag, heeft, grens, eis } = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');
const Functies = require('./functies');
const Instellen = require('./instellen');

const CATEGORIE = { toegang: 'Inloggen of toegang', les: 'Lesmateriaal', techniek: 'Er werkt iets niet', licentie: 'Licentie of factuur', privacy: 'Privacy', anders: 'Iets anders' };
const STATUS = ['nieuw', 'bezig', 'wacht', 'opgelost'];

// Haalt gevoelige dingen uit een tekst: e-mailadressen, telefoonnummers, codes en sleutels
const maskeer = (t) => String(t).replace(/[^\s@]+@[^\s@]+\.[a-z]{2,}/gi, '[e-mailadres]').replace(/\b[A-Z0-9]{5}-[A-Z0-9]{5}\b/g, '[code]').replace(/\b(wachtwoord|password|code|pincode|token|sleutel)\b((?:\s*(?:\bis\b|:|=))+\s*)\S+/gi, '$1$2[verborgen]').replace(/\beyJ[\w.-]{20,}|\b[A-Za-z0-9_-]{32,}\b/g, '[sleutel]').replace(/(?<![\d-])(\+31|0)[\s-]?\d([\s-]?\d){7,8}(?!\d)/g, '[telefoonnummer]');

// Een supportmedewerker ziet alleen de meldingen die aan die persoon zijn toegewezen
const zietAlles = (ik) => ik.beheer.eigenaar || (ik.beheer.functie !== 'support' && heeft(ik, 'support'));
function filterVoor(ik) {
  const g = grens(ik, 'support');
  return zietAlles(ik) ? { waar: [g.sql('t.school_id')], waarden: [...g.waarden] } : { waar: ['t.behandelaar_id = ?', g.sql('t.school_id')], waarden: [ik.id, ...g.waarden] };
}
const ONBEANTWOORD = "t.status <> 'opgelost' AND COALESCE((SELECT b.van_team FROM ticketberichten b WHERE b.ticket_id = t.id AND b.intern = 0 ORDER BY b.gemaakt DESC, b.rowid DESC LIMIT 1), 0) = 0";
function lijst(ik, vraag) {
  if (!heeft(ik, 'support')) throw nietGevonden();
  const { waar, waarden } = filterVoor(ik), filter = (sql, ...w) => { waar.push(sql); waarden.push(...w); };
  if (vraag.school) filter('t.school_id = ?', vraag.school);
  if (vraag.status === 'onbeantwoord') filter(ONBEANTWOORD); else if (STATUS.includes(vraag.status)) filter('t.status = ?', vraag.status); else if (vraag.status !== 'alle') filter("t.status <> 'opgelost'");
  if (vraag.categorie) filter('t.categorie = ?', vraag.categorie);
  if (vraag.prioriteit) filter('t.prioriteit = ?', vraag.prioriteit);
  return blader(vraag, { kies: `t.id, t.nummer, t.onderwerp, t.categorie, t.prioriteit, t.status, t.vervolg_op AS vervolg, t.gemaakt, t.gewijzigd, s.naam AS school, t.school_id AS schoolId, u.name AS behandelaar, (${ONBEANTWOORD}) AS onbeantwoord`, van: 'tickets t LEFT JOIN scholen s ON s.id = t.school_id LEFT JOIN user u ON u.id = t.behandelaar_id', waar, waarden, zoekIn: ['t.nummer', 't.onderwerp', 's.naam'], sorteer: { nummer: 't.nummer', gewijzigd: 't.gewijzigd', school: 's.naam COLLATE NOCASE', prioriteit: "CASE t.prioriteit WHEN 'hoog' THEN 0 WHEN 'normaal' THEN 1 ELSE 2 END", vervolg: "COALESCE(t.vervolg_op, '9999')" }, standaard: 'gewijzigd af' });
}
function haal(ik, id) {
  const { waar, waarden } = filterVoor(ik), t = rij(`SELECT t.*, s.naam AS school FROM tickets t LEFT JOIN scholen s ON s.id = t.school_id WHERE t.id = ? AND ${waar.join(' AND ')}`, String(id ?? ''), ...waarden);
  if (!t || !heeft(ik, 'support')) throw nietGevonden();
  return t;
}
const berichten = (id, intern) => rijen(`SELECT b.id, b.tekst, b.van_team AS team, b.intern, b.gemaakt, u.name AS door FROM ticketberichten b LEFT JOIN user u ON u.id = b.door WHERE b.ticket_id = ?${intern ? '' : ' AND b.intern = 0'} ORDER BY b.gemaakt, b.rowid`, id);
function bekijk(ik, id) {
  const t = haal(ik, id), wie = (x) => x && (rij('SELECT u.id, u.username AS gebruikersnaam, p.rol FROM user u LEFT JOIN profielen p ON p.gebruiker_id = u.id WHERE u.id = ?', x) ?? { id: x, gebruikersnaam: 'verwijderd account' });
  return { id: t.id, nummer: t.nummer, onderwerp: t.onderwerp, categorie: t.categorie, prioriteit: t.prioriteit, status: t.status, school: t.school_id && { id: t.school_id, naam: t.school }, melder: wie(t.melder_id), over: wie(t.over_id), functie: t.functie, behandelaarId: t.behandelaar_id, vervolg: t.vervolg_op, revisie: t.revisie, gemaakt: t.gemaakt, berichten: berichten(t.id, true),
    categorieen: Object.entries(CATEGORIE), magToewijzen: zietAlles(ik), inzagen: rijen('SELECT i.id, i.verloopt, i.gemaakt, i.doel, u.name AS wie FROM inzagen i LEFT JOIN user u ON u.id = i.wie WHERE i.ticket_id = ? ORDER BY i.gemaakt DESC', t.id), team: rijen("SELECT DISTINCT u.id, u.name AS naam FROM medewerkers m JOIN user u ON u.id = m.gebruiker_id LEFT JOIN medewerker_rechten r ON r.gebruiker_id = u.id WHERE m.actief = 1 AND (m.eigenaar = 1 OR r.recht = 'support') ORDER BY u.name") };
}
function wijzig(ik, id, body) {
  const t = haal(ik, id);
  eisRevisie(t, body.revisie);
  const wie = zietAlles(ik) ? body.behandelaar || null : t.behandelaar_id;
  if (wie && !rij('SELECT 1 FROM medewerkers WHERE gebruiker_id = ? AND actief = 1', String(wie))) throw nietGevonden();
  const w = [kies(body.categorie, Object.keys(CATEGORIE), 'categorie'), kies(body.prioriteit, ['laag', 'normaal', 'hoog'], 'prioriteit'), kies(body.status, STATUS, 'status'), wie, dag(body.vervolg, 'Vervolgdatum', true)];
  samen(() => { doe('UPDATE tickets SET categorie = ?, prioriteit = ?, status = ?, behandelaar_id = ?, vervolg_op = ?, revisie = revisie + 1, gewijzigd = ? WHERE id = ?', ...w, nu(), t.id); leg(ik, { handeling: 'melding bijgewerkt', soort: 'ticket', id: t.id, school: t.school_id, voor: { status: t.status, prioriteit: t.prioriteit }, na: { status: w[2], prioriteit: w[1] } }); });
  return { ok: true };
}
const zetBericht = (id, wie, team, intern, t) => doe('INSERT INTO ticketberichten (id, ticket_id, door, van_team, intern, tekst, gemaakt) VALUES (?, ?, ?, ?, ?, ?, ?)', nieuwId(), id, wie, team ? 1 : 0, intern ? 1 : 0, maskeer(t), nu());
function antwoord(ik, id, body) {
  const t = haal(ik, id), intern = body.intern === true, inhoud = veld(body.tekst, 'bericht', { max: 4000 });
  samen(() => { zetBericht(t.id, ik.id, true, intern, inhoud); doe("UPDATE tickets SET gewijzigd = ?, status = CASE WHEN status = 'nieuw' THEN 'bezig' ELSE status END, revisie = revisie + 1 WHERE id = ?", nu(), t.id); leg(ik, { handeling: intern ? 'interne notitie gemaakt' : 'antwoord geplaatst', soort: 'ticket', id: t.id, school: t.school_id }); });
  return { ok: true };
}
function nieuw({ schoolId, melder, over = null, functie = null, categorie, onderwerp, inhoud, team }) {
  const id = nieuwId(), nummer = volgNummer('T');
  doe("INSERT INTO tickets (id, nummer, school_id, melder_id, over_id, functie, categorie, prioriteit, onderwerp, status, gemaakt, gewijzigd) VALUES (?, ?, ?, ?, ?, ?, ?, 'normaal', ?, 'nieuw', ?, ?)", id, nummer, schoolId, melder, over, functie, categorie, maskeer(onderwerp), nu(), nu());
  zetBericht(id, melder, team, team, inhoud);
  return { id, nummer };
}
function maak(ik, body) {
  const s = body.school ? require('./scholen').school(ik, body.school, ['support']) : null;
  eis(ik, 'support', s?.id ?? null);
  const over = body.over ? require('./gebruikers').gebruiker(ik, body.over, ['gebruikers', 'support']) : null;
  return samen(() => { const uit = nieuw({ schoolId: s?.id ?? null, melder: null, over: over?.id ?? null, functie: Object.hasOwn(Functies.FUNCTIES, body.functie ?? '') ? body.functie : null, categorie: kies(body.categorie, Object.keys(CATEGORIE), 'categorie'), onderwerp: veld(body.onderwerp, 'onderwerp', { max: 140 }), inhoud: veld(body.tekst, 'omschrijving', { max: 4000 }), team: true }); if (!zietAlles(ik)) doe('UPDATE tickets SET behandelaar_id = ? WHERE id = ?', ik.id, uit.id); leg(ik, { handeling: 'melding gemaakt', soort: 'ticket', id: uit.id, school: s?.id ?? null }); return uit; });
}

// ---------- Voor de docent: vragen stellen en antwoorden lezen ----------

const mijnTicket = (ik, id) => rij('SELECT * FROM tickets WHERE id = ? AND melder_id = ? AND school_id = ?', String(id ?? ''), ik.id, ik.schoolId) ?? (() => { throw nietGevonden(); })();
const mijn = (ik) => ({ vragen: rijen('SELECT id, nummer, onderwerp, status, gemaakt FROM tickets WHERE melder_id = ? ORDER BY gewijzigd DESC LIMIT 50', ik.id).map((t) => ({ ...t, berichten: berichten(t.id, false).map((b) => ({ tekst: b.tekst, team: b.team === 1, gemaakt: b.gemaakt })) })), categorieen: Object.keys(CATEGORIE) });
function vraag(ik, body) {
  if (rij("SELECT COUNT(*) AS n FROM tickets WHERE melder_id = ? AND gemaakt > ?", ik.id, nu() - 86400000).n >= 20) throw mis('Je hebt vandaag al veel vragen gesteld. Probeer het morgen opnieuw.');
  const onderwerp = tekst(body.onderwerp, { naam: 'subject', max: 140 }), inhoud = tekst(body.tekst, { naam: 'question', max: 4000 });
  // Viel de verbinding weg en stuurt de docent precies dezelfde vraag nog eens? Dan is het geen nieuwe vraag.
  const dubbel = rij('SELECT t.id, t.nummer FROM tickets t JOIN ticketberichten b ON b.ticket_id = t.id WHERE t.melder_id = ? AND t.onderwerp = ? AND b.tekst = ? AND t.gemaakt > ?', ik.id, maskeer(onderwerp), maskeer(inhoud), nu() - 10 * 60000);
  if (dubbel) return dubbel;
  return samen(() => nieuw({ schoolId: ik.schoolId, melder: ik.id, categorie: Object.hasOwn(CATEGORIE, body.categorie ?? '') ? body.categorie : 'anders', onderwerp, inhoud, team: false }));
}
function reageer(ik, id, body) { const t = mijnTicket(ik, id); samen(() => { zetBericht(t.id, ik.id, false, false, tekst(body.tekst, { naam: 'message', max: 4000 })); doe("UPDATE tickets SET status = CASE WHEN status IN ('opgelost', 'wacht') THEN 'bezig' ELSE status END, gewijzigd = ?, revisie = revisie + 1 WHERE id = ?", nu(), t.id); }); return { ok: true }; }


// ==================== MEDEDELINGEN ====================

const SOORT = { les: 'Lesmelding', service: 'Servicemelding', aanbod: 'Aanbod (alleen docenten)' };
const VOOR = `FROM profielen p JOIN scholen s ON s.id = p.school_id WHERE p.actief = 1 AND p.geblokkeerd_op IS NULL AND s.geblokkeerd_op IS NULL AND s.gearchiveerd_op IS NULL AND (? = 'iedereen' OR p.rol = CASE ? WHEN 'docenten' THEN 'docent' ELSE 'leerling' END) AND (? IS NULL OR p.school_id = ?)
  AND (? IS NULL OR EXISTS (SELECT 1 FROM contracten c WHERE c.school_id = p.school_id AND c.status = 'actief' AND c.pakket = ? AND ? BETWEEN c.start_op AND c.eind_op AND (c.vestiging_id IS NULL OR c.vestiging_id = p.vestiging_id)))`;
const waardenVoor = (m) => [m.voor, m.voor, m.school_id, m.school_id, m.pakket, m.pakket, vandaag()];   // vandaag in Nederland
const ontvangers = (m) => rij(`SELECT COUNT(*) AS n, COUNT(DISTINCT p.school_id) AS scholen ${VOOR}`, ...waardenVoor(m));
const mededeling = (ik, id) => { eis(ik, 'website'); return rij('SELECT m.*, s.naam AS school FROM mededelingen m LEFT JOIN scholen s ON s.id = m.school_id WHERE m.id = ?', String(id ?? '')) ?? (() => { throw nietGevonden(); })(); };
const standVan = (m) => (m.status !== 'geplaatst' ? m.status : m.eind_op < nu() ? 'afgelopen' : m.start_op > nu() ? 'ingepland' : 'zichtbaar');
function mededelingen(ik, vraagje) {
  eis(ik, 'website');
  const uit = blader(vraagje, { kies: 'm.*, s.naam AS school', van: 'mededelingen m LEFT JOIN scholen s ON s.id = m.school_id', zoekIn: ['m.titel'], sorteer: { gemaakt: 'm.gemaakt', titel: 'm.titel COLLATE NOCASE' }, standaard: 'gemaakt af' });
  return { ...uit, rijen: uit.rijen.map((m) => ({ id: m.id, titel: m.titel, tekst: m.tekst, soort: m.soort, taal: m.taal, voor: m.voor, school: m.school, schoolId: m.school_id, pakket: m.pakket, start: toonD(m.start_op), eind: toonD(m.eind_op), stand: standVan(m), revisie: m.revisie, ontvangers: ontvangers(m) })) };
}
const toonD = (tijd) => require('./basis').dagVan(tijd);
function bewaarMededeling(ik, id, body) {
  eis(ik, 'website');
  const oud = id ? mededeling(ik, id) : null;
  if (oud) { eisRevisie(oud, body.revisie); if (oud.status !== 'concept') throw mis('Een geplaatste mededeling verandert niet meer. Stop hem en maak een nieuwe.'); }
  const soort = kies(body.soort, Object.keys(SOORT), 'soort'), voor = kies(body.voor, ['docenten', 'leerlingen', 'iedereen'], 'doelgroep'), start = dag(body.start, 'Begin'), eind = dag(body.eind, 'Einde');
  if (soort === 'aanbod' && voor !== 'docenten') throw mis('Een aanbod is alleen voor docenten. Leerlingen krijgen geen commerciële berichten.');
  if (eind < start) throw mis('Het einde moet na het begin liggen.');
  if (body.school && !rij('SELECT 1 FROM scholen WHERE id = ?', String(body.school))) throw nietGevonden();
  const w = [veld(body.titel, 'titel', { max: 100 }), veld(body.tekst, 'tekst', { max: 800 }), soort, kies(body.taal, Instellen.lees('algemeen').talen, 'taal'), voor, body.school || null, body.pakket ? kies(body.pakket, Functies.VOLGORDE, 'pakket') : null, beginVan(start), eindVan(eind)], nieuwe = id ?? nieuwId();
  samen(() => { if (oud) doe('UPDATE mededelingen SET titel = ?, tekst = ?, soort = ?, taal = ?, voor = ?, school_id = ?, pakket = ?, start_op = ?, eind_op = ?, revisie = revisie + 1 WHERE id = ?', ...w, id); else doe("INSERT INTO mededelingen (titel, tekst, soort, taal, voor, school_id, pakket, start_op, eind_op, id, status, gemaakt, gemaakt_door) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'concept', ?, ?)", ...w, nieuwe, nu(), ik.id); leg(ik, { handeling: 'concept van mededeling bewaard', soort: 'mededeling', id: nieuwe, school: body.school || null }); });
  return { id: nieuwe };
}
const VOORWIE = { docenten: 'docenten', leerlingen: 'leerlingen', iedereen: 'docenten en leerlingen' };
voegToe({
  'mededeling-plaatsen': {
    reden: false,
    kijk(ik, { mededeling: id }) { const m = mededeling(ik, id), o = ontvangers(m); return { titel: 'Mededeling plaatsen', knop: `Plaats voor ${tel(o.n, 'persoon', 'personen')}`, school: m.school_id && { id: m.school_id, naam: m.school }, object: { soort: 'mededeling', id: m.id, naam: m.titel }, gevolgen: [`Voor: ${VOORWIE[m.voor]} van ${m.school ?? 'alle scholen'}${m.pakket ? ` met ${Functies.PAKKETNAAM[m.pakket]}` : ''}.`, `Zichtbaar van ${toonDag(toonD(m.start_op))} tot en met ${toonDag(toonD(m.eind_op))}, bovenaan de pagina’s van English Hub.`, `Taal: ${m.taal === 'nl' ? 'Nederlands' : 'Engels'}. Soort: ${SOORT[m.soort]}.`, 'Er gaat geen e-mail uit. Er is geen e-mail gekoppeld.'], aantallen: [['Ontvangers', o.n], ['Scholen', o.scholen]], herstel: 'Je kunt de mededeling elk moment stoppen.', kan: m.status === 'concept' && o.n > 0 && m.eind_op > nu(), waarom: o.n ? 'Deze mededeling is al geplaatst, of de einddatum is voorbij.' : 'Niemand hoort bij deze doelgroep.' }; },
    doe(ik, { mededeling: id }) { const n = ontvangers(mededeling(ik, id)).n; doe("UPDATE mededelingen SET status = 'geplaatst', revisie = revisie + 1 WHERE id = ?", id); return { voor: { stand: 'concept' }, na: { stand: 'geplaatst', ontvangers: n } }; },
  },
  'mededeling-stoppen': {
    kijk(ik, { mededeling: id }) { const m = mededeling(ik, id); return { titel: 'Mededeling stoppen', knop: 'Stop de mededeling', object: { soort: 'mededeling', id: m.id, naam: m.titel }, gevolgen: ['De mededeling verdwijnt meteen bij iedereen.'], herstel: 'Maak een nieuwe mededeling.', kan: m.status === 'geplaatst', waarom: 'Deze mededeling staat er nu niet.' }; },
    doe(ik, { mededeling: id }) { doe("UPDATE mededelingen SET status = 'gestopt', revisie = revisie + 1 WHERE id = ?", id); return { na: { stand: 'gestopt' } }; },
  },
});
// Wat ziet deze docent of leerling nu?
const voorMij = (ik) => rijen("SELECT * FROM mededelingen WHERE status = 'geplaatst' AND start_op <= ? AND eind_op >= ? ORDER BY start_op DESC", nu(), nu()).filter((m) => !(ik.rol === 'leerling' && m.soort === 'aanbod') && rij(`SELECT 1 ${VOOR} AND p.gebruiker_id = ?`, ...waardenVoor(m), ik.id)).slice(0, 5).map((m) => ({ id: m.id, titel: m.titel, tekst: m.tekst, taal: m.taal }));

module.exports = { CATEGORIE, STATUS, SOORT, lijst, bekijk, haal, wijzig, antwoord, maak, mijn, vraag, reageer, maskeer, mededelingen, bewaarMededeling, voorMij, mag };
