'use strict';

// Beheer: scholen, vestigingen, besturen en contactpersonen.
//
// Een licentie hoort altijd bij één school of één vestiging. Een bestuur is alleen een naam boven een paar scholen.
// Een bestuur geeft dus nooit toegang. Lijken twee scholen op elkaar, dan laat de server dat zien. Samenvoegen gebeurt nooit vanzelf.

const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nu, nietGevonden } = require('../hulp');
const { weiger, mis, veld, email, kies, eisRevisie, blader, vandaag, toonDag, tel, dagenTot } = require('./basis');
const { eis, eisEen, mag, grens, eisGrens } = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');
const Functies = require('./functies');
const Plaatsen = require('./plaatsen');
const Instellen = require('./instellen');

const SOORTEN = ['', 'vmbo', 'vmbo/havo', 'havo/vwo', 'vmbo t/m vwo', 'praktijkonderwijs', 'vso', 'mbo', 'anders'];

// Een school die je mag zien. Anders bestaat hij voor jou niet.
const KIJKEN = ['scholen', 'gebruikers', 'schoolzicht', 'licenties', 'financien', 'rapporten', 'generators', 'logboek'];
function school(ik, id, rechten = KIJKEN) {
  const s = rij('SELECT * FROM scholen WHERE id = ?', String(id ?? ''));
  if (!s || !grens(ik, ...rechten).scholen?.includes(s.id) && !grens(ik, ...rechten).alles) throw nietGevonden();
  return s;
}
const stand = (s) => (s.gearchiveerd_op ? 'archief' : s.geblokkeerd_op ? 'geblokkeerd' : 'open');


// ==================== LIJST ====================

function lijst(ik, vraag) {
  const g = eisGrens(ik, ...KIJKEN);
  const waar = [g.sql('s.id')], waarden = [...g.waarden];
  if (vraag.stand === 'archief') waar.push('s.gearchiveerd_op IS NOT NULL'); else if (vraag.stand === 'geblokkeerd') waar.push('s.geblokkeerd_op IS NOT NULL AND s.gearchiveerd_op IS NULL'); else if (vraag.stand !== 'alle') waar.push('s.gearchiveerd_op IS NULL');
  if (vraag.bestuur) { waar.push('s.bestuur_id = ?'); waarden.push(vraag.bestuur); }
  if (vraag.soort) { waar.push('s.soort = ?'); waarden.push(vraag.soort); }
  if (vraag.pakket) { waar.push("EXISTS (SELECT 1 FROM contracten c WHERE c.school_id = s.id AND c.status = 'actief' AND c.pakket = ? AND c.start_op <= ? AND c.eind_op >= ?)"); waarden.push(vraag.pakket, vandaag(), vandaag()); }
  const uit = blader(vraag, {
    kies: 's.id, s.naam, s.plaats, s.soort, s.aanbod, s.fictief, s.geblokkeerd_op, s.gearchiveerd_op, b.naam AS bestuur', van: 'scholen s LEFT JOIN besturen b ON b.id = s.bestuur_id',
    waar, waarden, zoekIn: ['s.naam', 's.plaats', 'b.naam', 's.id'], sorteer: { naam: 's.naam COLLATE NOCASE', plaats: 's.plaats COLLATE NOCASE', gemaakt: 's.gemaakt' }, standaard: 'naam',
  });
  return { ...uit, rijen: uit.rijen.map((s) => ({ ...s, stand: stand(s), ...kortContract(s) })) };
}
// Het contract dat nu telt, in een paar woorden
function kortContract(s) {
  if (s.aanbod === 'gratis') return { pakket: 'Gratis aanbod', plaatsen: null };
  const lopend = rijen("SELECT * FROM contracten WHERE school_id = ? AND status = 'actief' AND start_op <= ? AND eind_op >= ? ORDER BY eind_op", s.id, vandaag(), vandaag());
  if (!lopend.length) return { pakket: 'Geen geldige licentie', plaatsen: null };
  return { pakket: [...new Set(lopend.map((c) => `${c.pakket_naam}${c.soort === 'pilot' ? ' (pilot)' : ''}`))].join(', '), eind: lopend[0].eind_op, plaatsen: { bezet: lopend.reduce((som, c) => som + Plaatsen.bezet(c.id), 0), totaal: lopend.reduce((som, c) => som + c.plaatsen, 0) } };
}

// Voor de keuzelijst bovenaan: alle scholen en vestigingen waar je iets mag
const keuze = (ik) => { const g = grens(ik, ...KIJKEN); return rijen(`SELECT s.id, s.naam, s.plaats FROM scholen s WHERE s.gearchiveerd_op IS NULL AND ${g.sql('s.id')} ORDER BY s.naam COLLATE NOCASE LIMIT 2000`, ...g.waarden).map((s) => ({ ...s, vestigingen: rijen('SELECT id, naam FROM vestigingen WHERE school_id = ? AND gearchiveerd_op IS NULL ORDER BY naam', s.id) })); };


// ==================== HET DOSSIER ====================

function dossier(ik, id) {
  const s = school(ik, id);
  const telling = (sql) => rij(sql, s.id).n;
  const geld = mag(ik, 'financien', s.id) || mag(ik, 'licenties', s.id) || mag(ik, 'schoolzicht', s.id);
  const contracten = rijen('SELECT * FROM contracten WHERE school_id = ? ORDER BY start_op DESC, gemaakt DESC', s.id).map((c) => ({
    id: c.id, nummer: c.nummer, soort: c.soort, pakket: c.pakket_naam, plaatsen: c.plaatsen, bezet: Plaatsen.bezet(c.id), start: c.start_op, eind: c.eind_op, status: c.status, vestiging: vestigingNaam(c.vestiging_id), ...(geld && { bedrag: c.bedrag }),
  }));
  const gebruikers = mag(ik, 'gebruikers', s.id) || mag(ik, 'schoolzicht', s.id) || mag(ik, 'scholen', s.id);
  return {
    id: s.id, naam: s.naam, plaats: s.plaats, soort: s.soort, aanbod: s.aanbod, fictief: s.fictief === 1, stand: stand(s), revisie: s.revisie, gemaakt: s.gemaakt, tijdzone: s.tijdzone, bewaren: s.bewaar_maanden,
    bestuur: s.bestuur_id ? rij('SELECT id, naam FROM besturen WHERE id = ?', s.bestuur_id) : null,
    ...(gebruikers && { aantallen: { docenten: telling("SELECT COUNT(*) AS n FROM profielen WHERE school_id = ? AND rol = 'docent' AND actief = 1"), leerlingen: telling("SELECT COUNT(*) AS n FROM profielen WHERE school_id = ? AND rol = 'leerling' AND actief = 1"), klassen: telling('SELECT COUNT(*) AS n FROM klassen WHERE school_id = ? AND gearchiveerd_op IS NULL') } }),
    contactpersonen: rijen('SELECT id, naam, functie, email, telefoon FROM contactpersonen WHERE school_id = ? AND gearchiveerd_op IS NULL ORDER BY gemaakt', s.id),
    vestigingen: rijen(`SELECT v.id, v.naam, v.plaats, v.gearchiveerd_op AS archief, (SELECT COUNT(*) FROM profielen p WHERE p.vestiging_id = v.id AND p.rol = 'leerling' AND p.actief = 1) AS leerlingen FROM vestigingen v WHERE v.school_id = ? ORDER BY v.gearchiveerd_op IS NOT NULL, v.naam`, s.id),
    contracten, overeenkomst: rij('SELECT status, getekend_op AS getekend, kenmerk, revisie FROM verwerkersafspraken WHERE school_id = ?', s.id) ?? { status: 'geen', revisie: 0 },
    koppeling: koppeling(s),
    mag: { scholen: mag(ik, 'scholen', s.id), gebruikers: mag(ik, 'gebruikers', s.id), licenties: mag(ik, 'licenties', s.id), financien: mag(ik, 'financien', s.id), logboek: mag(ik, 'logboek', s.id), support: mag(ik, 'support', s.id) },
  };
}
const vestigingNaam = (id) => (id ? rij('SELECT naam FROM vestigingen WHERE id = ?', id)?.naam ?? null : null);

// Inloggen met de school: wat is er echt ingesteld? We tonen nooit iets dat er niet is.
function koppeling(s) {
  const { microsoft } = require('../instellingen');
  const ingesteld = Boolean(microsoft), gekoppeld = Boolean(s.ms_tenant);
  return {
    microsoft: { ingesteld, gekoppeld, hoort: ingesteld && s.ms_tenant === microsoft.tenantId, eind: gekoppeld ? `…${s.ms_tenant.slice(-6)}` : null, laatste: s.login_gelukt_op,
      uitleg: !ingesteld ? 'Niet gekoppeld. Op de server zijn MS_CLIENT_ID, MS_CLIENT_SECRET en MS_TENANT_ID nog niet ingevuld.' : !gekoppeld ? 'Microsoft staat aan op de server, maar deze school is nog niet gekoppeld.' : s.ms_tenant !== microsoft.tenantId ? 'Deze school is gekoppeld aan een andere Microsoft-omgeving dan de server nu gebruikt. Inloggen lukt daardoor niet.' : s.login_gelukt_op ? 'Gekoppeld, en inloggen is gelukt.' : 'Gekoppeld. Er heeft nog niemand met succes ingelogd.' },
    entree: { ingesteld: false, uitleg: 'Niet gekoppeld. Entree Federatie is nog niet gebouwd. Daarvoor is eerst een aansluiting bij Kennisnet nodig.' },
    eigen: { ingesteld: true, uitleg: 'Inloggen met een gebruikersnaam en eigen wachtwoord werkt altijd.' },
  };
}
function koppelMicrosoft(ik, id, body) {
  const s = school(ik, id, ['scholen']);
  eis(ik, 'scholen', s.id);
  const nummer = veld(body.tenant, 'tenant-ID', { max: 60, leeg: true }).toLowerCase() || null;
  if (nummer && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(nummer)) throw mis('Een tenant-ID ziet er zo uit: 1a2b3c4d-1a2b-1a2b-1a2b-1a2b3c4d5e6f.');
  if (nummer && rij('SELECT 1 FROM scholen WHERE ms_tenant = ? AND id <> ?', nummer, s.id)) throw weiger(409, 'bezet', 'Deze Microsoft-omgeving is al aan een andere school gekoppeld.');
  samen(() => { doe('UPDATE scholen SET ms_tenant = ?, login_gelukt_op = NULL, revisie = revisie + 1 WHERE id = ?', nummer, s.id); leg(ik, { handeling: nummer ? 'Microsoft-koppeling ingesteld' : 'Microsoft-koppeling weggehaald', soort: 'school', id: s.id, school: s.id }); });
  return { ok: true };
}


// ==================== MAKEN EN WIJZIGEN ====================

const kaal = (naam) => naam.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ');
const GEWOON = new Set(['school', 'college', 'lyceum', 'scholengemeenschap', 'vmbo', 'havo', 'vwo', 'mavo', 'de', 'het', 'den', 'van', 'voor', 'locatie', 'verzonnen']);
const woorden = (naam) => new Set(kaal(naam).split(/\s+/).filter((w) => w.length > 2 && !GEWOON.has(w)));
const kern = (naam) => kaal(naam).split(/\s+/).filter((w) => w && !GEWOON.has(w)).join(' ');
// Welke scholen lijken op deze? We tonen wat hetzelfde is en wat verschilt.
function lijktOp({ naam, plaats }, behalve = null) {
  const zoek = woorden(naam), plek = kaal(plaats).trim();
  return rijen('SELECT id, naam, plaats, soort, gearchiveerd_op, geblokkeerd_op FROM scholen').filter((s) => s.id !== behalve).map((s) => {
    const samenWoorden = [...woorden(s.naam)].filter((w) => zoek.has(w));
    const precies = kaal(s.naam).trim() === kaal(naam).trim(), gelijk = precies || (kern(naam) !== '' && kern(s.naam) === kern(naam)), zelfdePlek = Boolean(plek) && kaal(s.plaats).trim() === plek;
    if (!gelijk && !(samenWoorden.length && (zelfdePlek || samenWoorden.length >= Math.min(2, zoek.size)))) return null;
    return { id: s.id, naam: s.naam, plaats: s.plaats, soort: s.soort, stand: stand(s), overeen: [precies ? 'dezelfde naam' : gelijk ? 'bijna dezelfde naam' : `dezelfde woorden: ${samenWoorden.join(', ')}`, ...(zelfdePlek ? ['dezelfde plaats'] : [])], anders: [...(precies ? [] : ['de naam is niet helemaal gelijk']), ...(zelfdePlek ? [] : [`andere plaats: ${s.plaats || 'niet ingevuld'}`])] };
  }).filter(Boolean).slice(0, 5);
}

const leesSchool = (body) => {
  const bestuur = body.bestuur ? rij('SELECT id FROM besturen WHERE id = ?', String(body.bestuur))?.id : null;
  if (body.bestuur && !bestuur) throw nietGevonden();
  return { naam: veld(body.naam, 'naam van de school', { max: 80 }), plaats: veld(body.plaats, 'plaats', { max: 60, leeg: true }), soort: kies(body.soort ?? '', SOORTEN, 'schooltype'), bestuur };
};
function maak(ik, body) {
  eis(ik, 'scholen');
  const s = leesSchool(body);
  const lijken = lijktOp(s);
  if (lijken.length && body.tochNieuw !== true) throw weiger(409, 'lijkt-op', 'Er is al een school die hierop lijkt. Kijk eerst of het dezelfde is.', { lijken });
  const id = nieuwId();
  samen(() => {
    doe("INSERT INTO scholen (id, naam, tijdzone, gemaakt, plaats, soort, bestuur_id, aanbod, fictief) VALUES (?, ?, ?, ?, ?, ?, ?, 'contract', ?)", id, s.naam, Instellen.lees('algemeen').tijdzone, nu(), s.plaats, s.soort, s.bestuur, require('../instellingen').proef ? 1 : 0);
    leg(ik, { handeling: 'school gemaakt', soort: 'school', id, school: id, na: { naam: s.naam, plaats: s.plaats } });
  });
  return { id };
}
function wijzig(ik, id, body) {
  const oud = school(ik, id, ['scholen']);
  eis(ik, 'scholen', oud.id);
  eisRevisie(oud, body.revisie);
  const s = leesSchool(body);
  const bewaren = Number(body.bewaren ?? oud.bewaar_maanden);
  if (!Number.isInteger(bewaren) || bewaren < 1 || bewaren > 120) throw mis('Kies een bewaartermijn van 1 tot en met 120 maanden.');
  samen(() => {
    doe('UPDATE scholen SET naam = ?, plaats = ?, soort = ?, bestuur_id = ?, bewaar_maanden = ?, revisie = revisie + 1 WHERE id = ?', s.naam, s.plaats, s.soort, s.bestuur, bewaren, oud.id);
    leg(ik, { handeling: 'school gewijzigd', soort: 'school', id: oud.id, school: oud.id, voor: { naam: oud.naam, plaats: oud.plaats, soort: oud.soort, bestuur: oud.bestuur_id, bewaren: oud.bewaar_maanden }, na: { ...s, bewaren } });
  });
  return { ok: true };
}

const besturen = (ik) => { eisEen(ik, ['scholen']); return rijen('SELECT b.id, b.naam, (SELECT COUNT(*) FROM scholen s WHERE s.bestuur_id = b.id) AS scholen FROM besturen b ORDER BY b.naam COLLATE NOCASE'); };
function maakBestuur(ik, body) {
  eis(ik, 'scholen');
  const naam = veld(body.naam, 'naam van het bestuur', { max: 80 }), id = nieuwId();
  if (rij('SELECT 1 FROM besturen WHERE naam = ? COLLATE NOCASE', naam)) throw weiger(409, 'bestaat', 'Dit bestuur staat er al.');
  samen(() => { doe('INSERT INTO besturen (id, naam, gemaakt) VALUES (?, ?, ?)', id, naam, nu()); leg(ik, { handeling: 'bestuur gemaakt', soort: 'bestuur', id, na: { naam } }); });
  return { id, naam };
}

// ---------- Vestigingen en contactpersonen ----------

function bewaarVestiging(ik, schoolId, vestigingId, body) {
  const s = school(ik, schoolId, ['scholen']);
  eis(ik, 'scholen', s.id);
  const oud = vestigingId && rij('SELECT * FROM vestigingen WHERE id = ? AND school_id = ?', vestigingId, s.id);
  if (vestigingId && !oud) throw nietGevonden();
  const naam = veld(body.naam, 'naam van de vestiging', { max: 80 }), plaats = veld(body.plaats, 'plaats', { max: 60, leeg: true });
  if (rij('SELECT 1 FROM vestigingen WHERE school_id = ? AND naam = ? COLLATE NOCASE AND id <> ?', s.id, naam, vestigingId ?? '')) throw weiger(409, 'bestaat', 'Deze vestiging staat er al.');
  const id = vestigingId ?? nieuwId();
  samen(() => {
    if (oud) doe('UPDATE vestigingen SET naam = ?, plaats = ?, gearchiveerd_op = ? WHERE id = ?', naam, plaats, body.archief ? oud.gearchiveerd_op ?? nu() : null, id);
    else doe('INSERT INTO vestigingen (id, school_id, naam, plaats, gemaakt) VALUES (?, ?, ?, ?, ?)', id, s.id, naam, plaats, nu());
    leg(ik, { handeling: oud ? 'vestiging gewijzigd' : 'vestiging gemaakt', soort: 'vestiging', id, school: s.id, voor: oud && { naam: oud.naam, plaats: oud.plaats }, na: { naam, plaats } });
  });
  return { id };
}
function bewaarContact(ik, schoolId, contactId, body) {
  const s = school(ik, schoolId, ['scholen', 'financien']);
  eisEen(ik, ['scholen', 'financien'], s.id);
  if (contactId && !rij('SELECT 1 FROM contactpersonen WHERE id = ? AND school_id = ?', contactId, s.id)) throw nietGevonden();
  const id = contactId ?? nieuwId();
  if (body.weg === true) { samen(() => { doe('UPDATE contactpersonen SET gearchiveerd_op = ? WHERE id = ?', nu(), id); leg(ik, { handeling: 'contactpersoon weggehaald', soort: 'contactpersoon', id, school: s.id }); }); return { id }; }
  const w = [veld(body.naam, 'naam', { max: 80 }), veld(body.functie, 'functie', { max: 80, leeg: true }), email(body.email, 'E-mailadres'), veld(body.telefoon, 'telefoon', { max: 40, leeg: true })];
  samen(() => {
    if (contactId) doe('UPDATE contactpersonen SET naam = ?, functie = ?, email = ?, telefoon = ? WHERE id = ?', ...w, id);
    else doe('INSERT INTO contactpersonen (naam, functie, email, telefoon, id, school_id, gemaakt) VALUES (?, ?, ?, ?, ?, ?, ?)', ...w, id, s.id, nu());
    leg(ik, { handeling: contactId ? 'contactpersoon gewijzigd' : 'contactpersoon toegevoegd', soort: 'contactpersoon', id, school: s.id });
  });
  return { id };
}


// ==================== BLOKKEREN EN ARCHIVEREN ====================

const mensen = (id) => rij('SELECT COUNT(*) AS n FROM profielen WHERE school_id = ? AND actief = 1', id).n;
const werk = (id) => rij('SELECT COUNT(*) AS n FROM pogingen p JOIN profielen f ON f.gebruiker_id = p.leerling_id WHERE f.school_id = ?', id).n;
const open = (id) => rij("SELECT COUNT(*) AS n FROM pogingen p JOIN profielen f ON f.gebruiker_id = p.leerling_id WHERE f.school_id = ? AND p.status = 'bezig'", id).n;
const lopend = (id) => rij("SELECT COUNT(*) AS n FROM contracten WHERE school_id = ? AND status = 'actief' AND eind_op >= ?", id, vandaag()).n;
const sessiesWeg = (id) => doe('DELETE FROM session WHERE userId IN (SELECT gebruiker_id FROM profielen WHERE school_id = ?)', id);

const schoolactie = (titel, knop, gevolgen, uitvoer, meer = () => ({})) => ({
  kijk(ik, { school: id }) {
    const s = school(ik, id, ['scholen']);
    eis(ik, 'scholen', s.id);
    return { titel, knop, school: { id: s.id, naam: s.naam }, object: { soort: 'school', id: s.id, naam: s.naam }, gevolgen: gevolgen(s), aantallen: [['Gebruikers', mensen(s.id)], ['Stukken werk van leerlingen', werk(s.id)], ['Lopende contracten', lopend(s.id)]], ...meer(s) };
  },
  doe(ik, { school: id }) { const s = rij('SELECT * FROM scholen WHERE id = ?', id); const voor = { stand: stand(s) }; uitvoer(s); doe('UPDATE scholen SET revisie = revisie + 1 WHERE id = ?', s.id); return { voor, na: { stand: stand(rij('SELECT * FROM scholen WHERE id = ?', s.id)) } }; },
});
voegToe({
  'school-blokkeren': schoolactie('School blokkeren', 'Blokkeer de school', (s) => ['Iedereen van deze school wordt meteen uitgelogd en kan niet meer inloggen.', `Er zijn nu ${tel(open(s.id), 'opdracht', 'opdrachten')} waar een leerling aan bezig is. Het opgeslagen werk blijft staan.`, 'Contracten, facturen en plaatsen veranderen niet.'],
    (s) => { doe('UPDATE scholen SET geblokkeerd_op = ? WHERE id = ?', nu(), s.id); sessiesWeg(s.id); },
    (s) => ({ herstel: 'Ja. Met “Blokkade opheffen” werkt alles weer zoals nu.', alternatieven: ['Blokkeer alleen één gebruiker, bij het gebruikersdossier.', 'Laat het contract aflopen. Dan kan de school nog inloggen en oud werk bekijken.'], kan: stand(s) === 'open', waarom: 'Deze school is al geblokkeerd of staat in het archief.' })),
  'school-deblokkeren': schoolactie('Blokkade van de school opheffen', 'Hef de blokkade op', () => ['Docenten en leerlingen kunnen weer inloggen.', 'Al het werk staat er nog.'],
    (s) => doe('UPDATE scholen SET geblokkeerd_op = NULL WHERE id = ?', s.id), (s) => ({ herstel: 'Ja. Je kunt de school altijd opnieuw blokkeren.', kan: stand(s) === 'geblokkeerd', waarom: 'Deze school is niet geblokkeerd.' })),
  'school-archiveren': schoolactie('School archiveren', 'Zet in het archief', () => ['De school verdwijnt uit de gewone lijsten.', 'Niemand van deze school kan nog inloggen.', 'Accounts, werk, contracten en facturen blijven bewaard. Er wordt niets verwijderd.'],
    (s) => { doe('UPDATE scholen SET gearchiveerd_op = ? WHERE id = ?', nu(), s.id); sessiesWeg(s.id); },
    (s) => ({ herstel: 'Ja. Zoek de school op bij “Archief” en kies “Herstellen”.', alternatieven: ['Blokkeer de school tijdelijk. Dan blijft hij in de lijsten staan.'], kan: stand(s) !== 'archief' && !lopend(s.id), waarom: lopend(s.id) ? 'Deze school heeft nog een lopend contract. Beëindig dat eerst.' : 'Deze school staat al in het archief.' })),
  'school-herstellen': schoolactie('School uit het archief halen', 'Herstel de school', () => ['De school staat weer in de gewone lijsten.', 'Docenten en leerlingen kunnen weer inloggen.'],
    (s) => doe('UPDATE scholen SET gearchiveerd_op = NULL WHERE id = ?', s.id), (s) => ({ herstel: 'Ja. Je kunt de school opnieuw archiveren.', kan: stand(s) === 'archief', waarom: 'Deze school staat niet in het archief.' })),
  // Een bestaande gratis school gaat over op contracten. Dat gebeurt nooit vanzelf.
  'school-naar-contract': schoolactie('School overzetten van gratis naar contract', 'Zet de school over', () => ['Vanaf nu is voor iets nieuws een pilot of licentie nodig.', 'Accounts en werk blijven hetzelfde. Wat al begonnen is, kunnen leerlingen afmaken.'],
    (s) => doe("UPDATE scholen SET aanbod = 'contract' WHERE id = ?", s.id), (s) => ({ herstel: 'Ja. Je kunt de school terugzetten naar het gratis aanbod.', alternatieven: ['Laat de school op het gratis aanbod staan tot het contract is getekend.'], kan: s.aanbod === 'gratis', waarom: 'Deze school werkt al met contracten.' })),
  'school-naar-gratis': schoolactie('School terugzetten naar gratis', 'Zet terug naar gratis', () => ['De school gebruikt weer het gratis aanbod. AI-functies horen daar niet bij.', 'Er zijn geen leerlingplaatsen meer nodig.'],
    (s) => doe("UPDATE scholen SET aanbod = 'gratis' WHERE id = ?", s.id), (s) => ({ herstel: 'Ja.', kan: s.aanbod === 'contract' && !lopend(s.id), waarom: 'Deze school heeft een lopend contract, of is al gratis.' })),
});

module.exports = { SOORTEN, KIJKEN, school, stand, lijst, keuze, dossier, koppeling, koppelMicrosoft, lijktOp, maak, wijzig, besturen, maakBestuur, bewaarVestiging, bewaarContact, vestigingNaam, kortContract, dagenTot, toonDag, Functies };
