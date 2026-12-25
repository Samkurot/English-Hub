'use strict';

// Beheer: privacyverzoeken, bewaartermijnen, verwerkersovereenkomsten en inzage bij uitzondering.
//
// Archiveren, blokkeren en verwijderen zijn drie verschillende dingen:
//   archiveren    uit de lijsten, alles blijft bewaard
//   blokkeren     tijdelijk niet inloggen, alles blijft bewaard
//   verwijderen   voorgoed weg
//
// Dit helpt je om verzoeken netjes af te handelen. Het is geen bewijs dat alles volgens de AVG gaat. Laat dat nakijken.

const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nu, nietGevonden } = require('../hulp');
const { mis, weiger, veld, kies, dag, getal, eisRevisie, blader, volgNummer, vandaag, plusDagen, tel, toonDag } = require('./basis');
const { eis, eisGrens, mag } = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');
const { school } = require('./scholen');
const School = require('../school');

const SOORT = { inzage: 'Inzage', correctie: 'Correctie', export: 'Export', verwijdering: 'Verwijdering' };

function verzoeken(ik, vraag) {
  const g = eisGrens(ik, 'logboek'), waar = [g.sql('v.school_id')], waarden = [...g.waarden];
  if (vraag.school) { waar.push('v.school_id = ?'); waarden.push(vraag.school); }
  if (vraag.id) { waar.push('v.id = ?'); waarden.push(vraag.id); }
  if (vraag.status === 'alle') { /* alles */ } else if (vraag.status) { waar.push('v.status = ?'); waarden.push(vraag.status); } else waar.push("v.status IN ('nieuw', 'bezig')");
  return blader(vraag, { kies: 'v.id, v.nummer, v.soort, v.status, v.uiterlijk_op AS uiterlijk, v.toelichting, v.uitkomst, v.gebruiker_id AS gebruiker, v.revisie, v.school_id AS schoolId, s.naam AS school, (SELECT 1 FROM user u WHERE u.id = v.gebruiker_id) AS bestaat', van: 'privacyverzoeken v JOIN scholen s ON s.id = v.school_id', waar, waarden, zoekIn: ['v.nummer', 's.naam', 'v.gebruiker_id'], sorteer: { uiterlijk: 'v.uiterlijk_op', nummer: 'v.nummer' }, standaard: 'uiterlijk' });
}
function maakVerzoek(ik, body) {
  const s = school(ik, body.school, ['logboek']);
  eis(ik, 'logboek', s.id);
  const wie = body.gebruiker ? rij('SELECT gebruiker_id AS id FROM profielen WHERE gebruiker_id = ? AND school_id = ?', String(body.gebruiker).trim(), s.id) : null;
  if (body.gebruiker && !wie) throw mis('Dit gebruikers-ID hoort niet bij deze school.');
  const id = nieuwId();
  return samen(() => { const nummer = volgNummer('V'); doe("INSERT INTO privacyverzoeken (id, nummer, school_id, gebruiker_id, soort, status, uiterlijk_op, toelichting, gemaakt, gemaakt_door) VALUES (?, ?, ?, ?, ?, 'nieuw', ?, ?, ?, ?)", id, nummer, s.id, wie?.id ?? null, kies(body.soort, Object.keys(SOORT), 'soort verzoek'), body.uiterlijk ? dag(body.uiterlijk, 'Uiterlijke datum') : plusDagen(vandaag(), 28), veld(body.toelichting, 'toelichting', { max: 1000, leeg: true }), nu(), ik.id); leg(ik, { handeling: 'privacyverzoek vastgelegd', soort: 'privacyverzoek', id, school: s.id }); return { id, nummer }; });
}
function wijzigVerzoek(ik, id, body) {
  const v = rij('SELECT * FROM privacyverzoeken WHERE id = ?', String(id ?? ''));
  if (!v || !mag(ik, 'logboek', v.school_id)) throw nietGevonden();
  eisRevisie(v, body.revisie);
  const status = kies(body.status, ['nieuw', 'bezig', 'afgerond', 'afgewezen'], 'status'), uitkomst = veld(body.uitkomst, 'uitkomst', { max: 1000, leeg: ['nieuw', 'bezig'].includes(status) });
  samen(() => { doe('UPDATE privacyverzoeken SET status = ?, uitkomst = ?, revisie = revisie + 1 WHERE id = ?', status, uitkomst, v.id); leg(ik, { handeling: 'privacyverzoek bijgewerkt', soort: 'privacyverzoek', id: v.id, school: v.school_id, voor: { status: v.status }, na: { status } }); });
  return { ok: true };
}

// Per school: hoe lang bewaren we werk, wat is ouder, en is de overeenkomst getekend?
function afspraken(ik, vraag) {
  const g = eisGrens(ik, 'logboek');
  const uit = blader(vraag, { kies: "s.id, s.naam, s.bewaar_maanden AS maanden, COALESCE(a.status, 'geen') AS status, a.getekend_op AS getekend, COALESCE(a.kenmerk, '') AS kenmerk, COALESCE(a.afspraken, '') AS afspraken, COALESCE(a.revisie, 0) AS revisie", van: 'scholen s LEFT JOIN verwerkersafspraken a ON a.school_id = s.id', waar: [g.sql('s.id'), 's.gearchiveerd_op IS NULL', ...(vraag.school ? ['s.id = ?'] : []), ...(vraag.stand ? ["COALESCE(a.status, 'geen') = ?"] : [])], waarden: [...g.waarden, ...(vraag.school ? [vraag.school] : []), ...(vraag.stand ? [vraag.stand] : [])], zoekIn: ['s.naam'], sorteer: { naam: 's.naam COLLATE NOCASE', status: "COALESCE(a.status, 'geen')" }, standaard: 'naam' });
  return { ...uit, rijen: uit.rijen.map((s) => ({ ...s, oud: School.telOud({ id: ik.id, schoolId: s.id }) })) };
}
function bewaarAfspraak(ik, id, body) {
  const s = school(ik, id, ['logboek', 'scholen']);
  if (!mag(ik, 'logboek', s.id) && !mag(ik, 'scholen', s.id)) throw nietGevonden();
  const oud = rij('SELECT * FROM verwerkersafspraken WHERE school_id = ?', s.id) ?? { revisie: 0, status: 'geen' };
  eisRevisie(oud, body.revisie);
  const status = kies(body.status, ['geen', 'gestuurd', 'getekend'], 'status'), getekend = status === 'getekend' ? dag(body.getekend, 'Datum van tekenen') : null;
  samen(() => { doe('INSERT INTO verwerkersafspraken (school_id, status, getekend_op, kenmerk, afspraken, gewijzigd) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (school_id) DO UPDATE SET status = excluded.status, getekend_op = excluded.getekend_op, kenmerk = excluded.kenmerk, afspraken = excluded.afspraken, gewijzigd = excluded.gewijzigd, revisie = revisie + 1', s.id, status, getekend, veld(body.kenmerk, 'kenmerk', { max: 100, leeg: true }), veld(body.afspraken, 'afspraken', { max: 1500, leeg: true }), nu()); leg(ik, { handeling: 'verwerkersovereenkomst bijgewerkt', soort: 'overeenkomst', id: s.id, school: s.id, voor: { status: oud.status }, na: { status, getekend } }); });
  return { ok: true };
}

const verzoekBij = (gebruiker, soorten) => rij(`SELECT * FROM privacyverzoeken WHERE gebruiker_id = ? AND status IN ('nieuw', 'bezig') AND soort IN (${soorten.map(() => '?').join(', ')})`, gebruiker, ...soorten);
const persoon = (id) => rij('SELECT p.gebruiker_id AS id, p.rol, p.school_id, s.naam AS school FROM profielen p JOIN scholen s ON s.id = p.school_id WHERE p.gebruiker_id = ?', String(id ?? '')) ?? (() => { throw nietGevonden(); })();
voegToe({
  // Alles wat er over één persoon is bewaard. Alleen bij een open verzoek, en alleen als download van tien minuten.
  'gegevens-exporteren': {
    opnieuw: true,
    kijk(ik, { gebruiker }) { const p = persoon(gebruiker); eis(ik, 'logboek', p.school_id); const v = verzoekBij(p.id, ['inzage', 'export']); return { titel: 'Gegevens van één persoon exporteren', knop: 'Maak het bestand', school: { id: p.school_id, naam: p.school }, object: { soort: 'gebruiker', id: p.id, naam: p.id }, gevolgen: [v ? `Dit hoort bij verzoek ${v.nummer}.` : 'Er is geen open verzoek om inzage of export voor deze persoon.', 'In het bestand staan ook de teksten en de feedback. Geef het alleen aan de school.', 'De link werkt tien minuten, en alleen voor jou.'], aantallen: [['Stukken werk', rij('SELECT COUNT(*) AS n FROM pogingen WHERE leerling_id = ?', p.id).n]], herstel: 'Niet nodig. Er verandert niets.', kan: Boolean(v), waarom: 'Leg eerst een privacyverzoek vast.' }; },
    doe(ik, { gebruiker }) { const v = verzoekBij(gebruiker, ['inzage', 'export']), id = nieuwId(); doe("INSERT INTO downloads (id, wie, soort, vraag, verloopt) VALUES (?, ?, 'persoon', ?, ?)", id, ik.id, JSON.stringify({ gebruiker }), nu() + 600000); doe("UPDATE privacyverzoeken SET status = 'bezig', revisie = revisie + 1 WHERE id = ? AND status = 'nieuw'", v.id); return { na: { verzoek: v.nummer }, uit: { ok: true, download: id } }; },
  },
  // Bij uitzondering: het werk van één leerling bekijken voor één supportvraag. Kort, met een doel, en alles komt in het logboek.
  'inzage-starten': {
    opnieuw: true,
    kijk(ik, { ticket, minuten = 15, toestemming }) { const t = require('./support').haal(ik, ticket); eis(ik, 'logboek', t.school_id); const wie = t.over_id ?? t.melder_id; if (!wie) throw mis('Bij deze melding staat geen gebruiker. Zet er eerst een gebruikers-ID bij.'); const p = persoon(wie), m = getal(minuten, 'Aantal minuten', { min: 5, max: 60 }); return { titel: 'Werk van één persoon bekijken', knop: `Start de inzage van ${m} minuten`, school: { id: p.school_id, naam: p.school }, object: { soort: 'ticket', id: t.id, naam: `${t.nummer}, gebruiker ${p.id}` }, gevolgen: ['Je ziet ingeleverd werk en de technische stand. Concepten die nog niet zijn ingeleverd, blijven privé.', `Na ${m} minuten stopt de inzage vanzelf.`, 'Elke keer dat je kijkt, komt in het logboek.'], aantallen: [['Personen', 1]], herstel: 'Niet nodig. Er verandert niets.', alternatieven: ['Gebruik “Controleer toegang”. Daarvoor hoef je geen werk te zien.', 'Vraag de docent om mee te kijken.'], kan: t.status !== 'opgelost' && veld(toestemming, 'wie van de school toestemming gaf', { max: 200, leeg: true }).length > 2, waarom: t.status === 'opgelost' ? 'Deze melding is al opgelost.' : 'Schrijf op wie van de school toestemming gaf.' }; },
    doe(ik, { ticket, minuten = 15, toestemming }, reden) { const t = rij('SELECT * FROM tickets WHERE id = ?', ticket), id = nieuwId(); doe('INSERT INTO inzagen (id, ticket_id, gebruiker_id, wie, doel, toestemming, verloopt, gemaakt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, t.id, t.over_id ?? t.melder_id, ik.id, reden, veld(toestemming, 'toestemming', { max: 200 }), nu() + Number(minuten) * 60000, nu()); return { na: { minuten: Number(minuten) }, uit: { ok: true, inzage: id } }; },
  },
});
function inzage(ik, id) {
  const i = rij('SELECT i.*, t.school_id, t.nummer FROM inzagen i JOIN tickets t ON t.id = i.ticket_id WHERE i.id = ? AND i.wie = ?', String(id ?? ''), ik.id);
  if (!i || !mag(ik, 'logboek', i.school_id)) throw nietGevonden();
  if (i.verloopt < nu()) throw weiger(410, 'verlopen', 'Deze inzage is afgelopen.');
  leg(ik, { handeling: 'werk bekeken bij uitzondering', soort: 'inzage', id: i.id, school: i.school_id, reden: i.doel });
  return { ticket: i.nummer, gebruiker: i.gebruiker_id, doel: i.doel, verloopt: i.verloopt, werk: rijen('SELECT p.id, m.titel, m.ondertitel, p.nummer, p.status, p.gedaan, p.revisie, p.opgeslagen_op AS opgeslagen, p.ingeleverd_op AS ingeleverd, CASE WHEN p.status = \'ingeleverd\' THEN p.werk END AS werk FROM pogingen p JOIN materiaal m ON m.id = p.materiaal_id WHERE p.leerling_id = ? ORDER BY p.gemaakt DESC LIMIT 50', i.gebruiker_id).map((w) => ({ ...w, werk: w.werk && JSON.parse(w.werk) })) };
}
const exportPersoon = (ik, { gebruiker }) => { const p = persoon(gebruiker); eis(ik, 'logboek', p.school_id); return School.inzage({ id: ik.id, schoolId: p.school_id }, p.id); };

module.exports = { SOORT, verzoeken, maakVerzoek, wijzigVerzoek, afspraken, bewaarAfspraak, inzage, exportPersoon, tel, toonDag };
