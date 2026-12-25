'use strict';

// Beheer: gebruikers en klassen. Uitnodigen, blokkeren, klassen verplaatsen, een klassenlijst inlezen en het schooljaar wisselen.
//
// De beheerder ziet nooit een wachtwoord, en leest hier nooit het werk van een leerling. Alleen aantallen.
// Een account blijft altijd van dezelfde persoon. Verhuist een leerling naar een andere klas, dan blijft al het
// werk bij die leerling staan, met de versie van de les die er toen was. Er wordt niets gekopieerd.

const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nu, nietGevonden } = require('../hulp');
const { weiger, mis, veld, kies, blader, leesCsv, maakCsv, tel, toonDag, dagVan, vandaag } = require('./basis');
const { eis, eisEen, mag, eisGrens, eisNietLaatste, eisGewoonAccount } = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');
const { school } = require('./scholen');
const Functies = require('./functies');
const Plaatsen = require('./plaatsen');
const Instellen = require('./instellen');
const Inloggen = require('../inloggen');
const School = require('../school');
const Klassen = require('../klassen');

const RECHT = ['gebruikers'];


// ==================== EEN GEBRUIKER ZOEKEN ====================

const RIJ = `u.id, u.name AS naam, u.username AS gebruikersnaam, p.rol, p.beheerder, p.actief, p.geblokkeerd_op, p.gezien_op AS gezien, p.vestiging_id AS vestigingId, p.school_id AS schoolId, s.naam AS school, v.naam AS vestiging,
  EXISTS (SELECT 1 FROM account a WHERE a.userId = u.id) AS binnengeweest, EXISTS (SELECT 1 FROM account a WHERE a.userId = u.id AND a.providerId = 'microsoft') AS microsoft`;
const VAN = 'user u JOIN profielen p ON p.gebruiker_id = u.id JOIN scholen s ON s.id = p.school_id LEFT JOIN vestigingen v ON v.id = p.vestiging_id';
const stand = (g) => (!g.actief ? 'gesloten' : g.geblokkeerd_op ? 'geblokkeerd' : !g.binnengeweest ? 'uitgenodigd' : 'actief');
const netjes = (g) => ({ ...g, stand: stand(g), beheerder: g.beheerder === 1, microsoft: g.microsoft === 1, geblokkeerd_op: undefined, actief: undefined, binnengeweest: undefined });

function lijst(ik, vraag) {
  const g = eisGrens(ik, ...RECHT);
  const waar = [g.sql('p.school_id', 'p.vestiging_id')], waarden = [...g.waarden];
  const filter = (sql, ...w) => { waar.push(sql); waarden.push(...w); };
  if (vraag.school) filter('p.school_id = ?', vraag.school);
  if (vraag.vestiging) filter('p.vestiging_id = ?', vraag.vestiging);
  if (['docent', 'leerling'].includes(vraag.rol)) filter('p.rol = ?', vraag.rol);
  if (vraag.rol === 'schoolbeheerder') filter('p.beheerder = 1');
  if (vraag.klas) filter("EXISTS (SELECT 1 FROM klasleden l WHERE l.leerling_id = u.id AND l.klas_id = ? AND l.status = 'lid')", vraag.klas);
  if (vraag.stand === 'geblokkeerd') filter('p.actief = 1 AND p.geblokkeerd_op IS NOT NULL');
  else if (vraag.stand === 'gesloten') filter('p.actief = 0');
  else if (vraag.stand === 'uitgenodigd') filter('p.actief = 1 AND NOT EXISTS (SELECT 1 FROM account a WHERE a.userId = u.id)');
  else if (vraag.stand !== 'alle') filter('p.actief = 1');
  const uit = blader(vraag, { kies: RIJ, van: VAN, waar, waarden, zoekIn: ['u.name', 'u.username', 'u.id', 'p.kenmerk'], sorteer: { naam: 'u.name COLLATE NOCASE', school: 's.naam COLLATE NOCASE', rol: 'p.rol', gezien: 'p.gezien_op' }, standaard: 'naam' });
  return { ...uit, rijen: uit.rijen.map(netjes) };
}

// Een gebruiker binnen jouw werkgebied. Een andere school of vestiging bestaat voor jou niet.
function gebruiker(ik, id, rechten = RECHT) {
  const g = rij(`SELECT ${RIJ}, p.kenmerk FROM ${VAN} WHERE u.id = ?`, String(id ?? ''));
  if (!g) throw nietGevonden();
  eisEen(ik, rechten, g.schoolId, g.vestigingId);
  return netjes(g);
}
// Voor de bestaande functies in school.js: die werken binnen één school
const als = (ik, schoolId) => ({ ...ik, schoolId, platform: ik.beheer.eigenaar });

function dossier(ik, id) {
  const g = gebruiker(ik, id);
  const klassen = g.rol === 'leerling'
    ? rijen(`SELECT k.id, k.naam, k.schooljaar, l.status, k.gearchiveerd_op AS archief FROM klasleden l JOIN klassen k ON k.id = l.klas_id WHERE l.leerling_id = ? AND l.status IN ('lid', 'wacht') ORDER BY k.gearchiveerd_op IS NOT NULL, k.schooljaar DESC`, g.id)
    : rijen("SELECT k.id, k.naam, k.schooljaar, 'docent' AS status, k.gearchiveerd_op AS archief FROM klas_docenten d JOIN klassen k ON k.id = d.klas_id WHERE d.docent_id = ? ORDER BY k.gearchiveerd_op IS NOT NULL, k.schooljaar DESC", g.id);
  const aantal = (sql) => rij(sql, g.id).n;
  return {
    ...g, klassen, sessies: aantal('SELECT COUNT(*) AS n FROM session WHERE userId = ?'),
    werk: g.rol === 'leerling' ? { totaal: aantal('SELECT COUNT(*) AS n FROM pogingen WHERE leerling_id = ?'), bezig: aantal("SELECT COUNT(*) AS n FROM pogingen WHERE leerling_id = ? AND status = 'bezig'"), ingeleverd: aantal("SELECT COUNT(*) AS n FROM pogingen WHERE leerling_id = ? AND status = 'ingeleverd'") } : { lessen: aantal('SELECT COUNT(*) AS n FROM lessen WHERE docent_id = ? AND verwijderd_op IS NULL'), klaargezet: aantal('SELECT COUNT(*) AS n FROM uitgaven WHERE gemaakt_door = ?') },
    plaatsen: rijen('SELECT c.nummer, c.id, c.pakket_naam AS pakket, x.sinds FROM plaatsen x JOIN contracten c ON c.id = x.contract_id WHERE x.leerling_id = ? AND x.vrij_op IS NULL ORDER BY c.start_op DESC', g.id),
    code: rij('SELECT verloopt FROM activatiecodes WHERE gebruiker_id = ? AND gebruikt_op IS NULL AND ingetrokken_op IS NULL AND verloopt > ? ORDER BY gemaakt DESC', g.id, nu())?.verloopt ?? null,
    platform: Boolean(rij('SELECT 1 FROM medewerkers WHERE gebruiker_id = ? AND actief = 1', g.id)),
    elders: rijen("SELECT s.naam FROM medewerker_rechten r JOIN scholen s ON s.id = r.school_id WHERE r.gebruiker_id = ? AND r.recht = 'schoolbeheerder'", g.id).map((s) => s.naam),
    vestigingen: rijen('SELECT id, naam FROM vestigingen WHERE school_id = ? AND gearchiveerd_op IS NULL ORDER BY naam', g.schoolId), mag: { heleSchool: mag(ik, 'gebruikers', g.schoolId) },
  };
}


// ==================== CONTROLEER TOEGANG ====================
// Ook support mag dit, maar dan alleen voor de persoon in een melding die aan die medewerker is toegewezen.

const magToegangZien = (ik, id, schoolId, vestigingId) => mag(ik, 'gebruikers', schoolId, vestigingId) || (mag(ik, 'support', schoolId) && Boolean(rij("SELECT 1 FROM tickets WHERE (melder_id = ? OR over_id = ?) AND behandelaar_id = ? AND status <> 'opgelost'", id, id, ik.id)));
function controleerToegang(ik, id, functie) {
  if (!Object.hasOwn(Functies.FUNCTIES, functie)) throw mis('Kies een functie.');
  const g = rij('SELECT u.id, u.username AS gebruikersnaam, p.school_id, p.vestiging_id, s.naam AS school FROM user u JOIN profielen p ON p.gebruiker_id = u.id JOIN scholen s ON s.id = p.school_id WHERE u.id = ?', String(id ?? ''));
  if (!g || !magToegangZien(ik, g.id, g.school_id, g.vestiging_id)) throw nietGevonden();
  const { mag: goed, oorzaak, stappen, contract } = Functies.loop(g.id, functie, { alles: true });
  return { gebruiker: { id: g.id, gebruikersnaam: g.gebruikersnaam }, school: { id: g.school_id, naam: g.school }, functie: Functies.FUNCTIES[functie].naam, mag: goed, oorzaak, stappen, contractId: contract?.id ?? null };
}


// ==================== UITNODIGEN EN WIJZIGEN ====================

function leesVestiging(schoolId, waarde) {
  const vestigingen = rijen('SELECT id, naam FROM vestigingen WHERE school_id = ? AND gearchiveerd_op IS NULL', schoolId);
  if (!vestigingen.length) return null;
  if (!waarde) throw mis('Deze school heeft vestigingen. Kies bij welke vestiging deze persoon hoort.');
  if (!vestigingen.some((v) => v.id === waarde)) throw nietGevonden();
  return waarde;
}

async function nodigUit(ik, body) {
  const s = school(ik, body.school, RECHT);
  const vestiging = leesVestiging(s.id, body.vestiging);
  eis(ik, 'gebruikers', s.id, vestiging);
  const rol = kies(body.rol, ['docent', 'leerling'], 'rol'), naam = veld(body.naam, 'naam', { max: 60 });
  const klas = body.klas ? klasIn(ik, body.klas, s.id) : null;
  const gebruikersnaam = body.gebruikersnaam ? School.keurNaam(body.gebruikersnaam) : undefined;
  if (rol === 'leerling' && klas) ruimteVoor(s.id, vestiging, 1);
  const nieuw = await Inloggen.maakAccount({ naam, gebruikersnaam, schoolId: s.id, rol });
  samen(() => {
    doe('UPDATE profielen SET vestiging_id = ? WHERE gebruiker_id = ?', vestiging, nieuw.id);
    if (klas && rol === 'leerling') Klassen.zetLid(klas.id, nieuw.id, 'lid');
    if (klas && rol === 'docent') doe('INSERT OR IGNORE INTO klas_docenten (klas_id, docent_id) VALUES (?, ?)', klas.id, nieuw.id);
    leg(ik, { handeling: `${rol} uitgenodigd`, soort: 'gebruiker', id: nieuw.id, school: s.id });
  });
  return { ...nieuw, ...Inloggen.maakActivatiecode(nieuw.id, ik.id) };
}
function ruimteVoor(schoolId, vestigingId, aantal) {
  const contracten = Functies.dekking(schoolId, vestigingId);
  if (contracten.length && contracten.reduce((som, c) => som + Math.max(0, c.plaatsen - Plaatsen.bezet(c.id)), 0) < aantal) throw weiger(409, 'vol', 'Er zijn niet genoeg vrije leerlingplaatsen. Breid het contract uit of maak plaatsen vrij.');
}

// Naam, vestiging en rol
function wijzig(ik, id, body) {
  const g = gebruiker(ik, id);
  if (g.id !== ik.id || !ik.beheer.eigenaar) if (!ik.beheer.eigenaar) eisGewoonAccount(g.id);
  const naam = veld(body.naam, 'naam', { max: 60 });
  const vestiging = leesVestiging(g.schoolId, body.vestiging);
  if (vestiging !== g.vestigingId) eis(ik, 'gebruikers', g.schoolId, vestiging);
  samen(() => {
    if (naam !== g.naam) School.hernoem(als(ik, g.schoolId), g.id, naam);
    if (vestiging !== g.vestigingId) doe('UPDATE profielen SET vestiging_id = ? WHERE gebruiker_id = ?', vestiging, g.id);
    leg(ik, { handeling: 'gegevens van gebruiker gewijzigd', soort: 'gebruiker', id: g.id, school: g.schoolId, voor: { vestiging: g.vestigingId }, na: { vestiging, naam: naam === g.naam ? 'gelijk' : 'veranderd' } });
  });
  return { ok: true };
}

// Een nieuwe activatiecode. Bij een schoolaccount verwijzen we naar de school zelf.
function herstel(ik, id) {
  const g = gebruiker(ik, id);
  if (g.microsoft) throw weiger(409, 'schoollogin', 'Deze persoon logt in met het schoolaccount van Microsoft. De ICT-afdeling van de school herstelt dat wachtwoord. English Hub kan en mag dat niet.');
  const uit = School.nieuweCode(als(ik, g.schoolId), g.id);
  leg(ik, { handeling: 'accountherstel gestart', soort: 'gebruiker', id: g.id, school: g.schoolId });
  return { naam: uit.naam, gebruikersnaam: uit.gebruikersnaam, code: uit.code, verloopt: uit.verloopt };
}

const persoon = (titel, knop, kijken, uitvoer, extra = {}) => ({
  ...extra,
  kijk(ik, gegevens) {
    const g = gebruiker(ik, gegevens.gebruiker);
    if (!ik.beheer.eigenaar) eisGewoonAccount(g.id);
    return { titel, knop, school: { id: g.schoolId, naam: g.school }, object: { soort: 'gebruiker', id: g.id, naam: `${g.naam} (${g.gebruikersnaam ?? g.id})` }, aantallen: [['Gebruikers', 1]], ...kijken(g, ik, gegevens) };
  },
  doe(ik, gegevens, reden) { return uitvoer(rij('SELECT p.*, u.name FROM profielen p JOIN user u ON u.id = p.gebruiker_id WHERE p.gebruiker_id = ?', gegevens.gebruiker), ik, gegevens, reden); },
});
const nietJezelf = (g, ik) => (g.id === ik.id ? { kan: false, waarom: 'Dit kun je niet bij jezelf doen. Vraag het een andere beheerder.' } : {});
voegToe({
  'gebruiker-blokkeren': persoon('Toegang tijdelijk blokkeren', 'Blokkeer deze persoon', (g, ik) => ({ gevolgen: ['Deze persoon wordt meteen op alle apparaten uitgelogd en kan niet meer inloggen.', 'Het werk, de klas en de leerlingplaats blijven bewaard.'], herstel: 'Ja, met “Blokkade opheffen”.', alternatieven: ['Alleen overal uitloggen, met “Sessies intrekken”.'], kan: g.stand !== 'geblokkeerd' && g.stand !== 'gesloten', waarom: 'Dit account is al geblokkeerd of gesloten.', ...nietJezelf(g, ik) }),
    (p) => { eisNietLaatste(p.gebruiker_id); doe('UPDATE profielen SET geblokkeerd_op = ? WHERE gebruiker_id = ?', nu(), p.gebruiker_id); doe('DELETE FROM session WHERE userId = ?', p.gebruiker_id); return { voor: { stand: 'actief' }, na: { stand: 'geblokkeerd' } }; }),
  'gebruiker-deblokkeren': persoon('Blokkade opheffen', 'Hef de blokkade op', (g) => ({ gevolgen: ['Deze persoon kan weer inloggen met het eigen wachtwoord.'], herstel: 'Ja, je kunt opnieuw blokkeren.', kan: g.stand === 'geblokkeerd', waarom: 'Dit account is niet geblokkeerd.' }),
    (p) => { doe('UPDATE profielen SET geblokkeerd_op = NULL WHERE gebruiker_id = ?', p.gebruiker_id); return { voor: { stand: 'geblokkeerd' }, na: { stand: 'actief' } }; }),
  'sessies-intrekken': persoon('Overal uitloggen', 'Log overal uit', (g) => { const n = rij('SELECT COUNT(*) AS n FROM session WHERE userId = ?', g.id).n; return { gevolgen: ['Deze persoon moet op elk apparaat opnieuw inloggen. Het wachtwoord blijft hetzelfde.', 'Tekst die nog niet is opgeslagen, kan verloren gaan.'], aantallen: [['Ingelogde apparaten', n]], herstel: 'Niet nodig. De persoon logt gewoon weer in.', kan: n > 0, waarom: 'Deze persoon is nu nergens ingelogd.' }; },
    (p) => ({ na: { uitgelogd: doe('DELETE FROM session WHERE userId = ?', p.gebruiker_id) } })),
  'rol-wijzigen': persoon('Rol wijzigen', 'Wijzig de rol', (g, ik, { rol }) => {
    kies(rol, ['leerling', 'docent', 'schoolbeheerder'], 'rol');
    if (rol === 'schoolbeheerder' || g.beheerder) eis(ik, 'gebruikers', g.schoolId);
    const nuRol = g.beheerder ? 'schoolbeheerder' : g.rol;
    const klassen = rij('SELECT COUNT(*) AS n FROM klas_docenten WHERE docent_id = ?', g.id).n;
    return { gevolgen: [`Van ${nuRol} naar ${rol}. Dit geldt alleen op ${g.school}.`, ...(rol === 'schoolbeheerder' ? ['Deze persoon kan daarna accounts, klassen en plaatsen van deze school regelen.'] : rol === 'docent' && g.rol === 'leerling' ? ['Deze persoon kan daarna klassen maken en werk van leerlingen in die klassen zien.'] : ['Rechten die hierbij hoorden, vervallen meteen.'])], aantallen: [['Klassen als docent', klassen]],
      herstel: 'Ja, je kunt de rol weer terugzetten.', kan: nuRol !== rol && g.stand !== 'gesloten' && !(rol === 'leerling' && klassen), waarom: rol === 'leerling' && klassen ? 'Deze docent heeft nog klassen. Laat eerst een collega de klassen overnemen.' : 'Deze rol heeft de persoon al, of het account is gesloten.', ...nietJezelf(g, ik) };
  }, (p, ik, { rol }) => { doe('UPDATE profielen SET rol = ?, beheerder = ? WHERE gebruiker_id = ?', rol === 'leerling' ? 'leerling' : 'docent', rol === 'schoolbeheerder' ? 1 : 0, p.gebruiker_id); return { voor: { rol: p.beheerder ? 'schoolbeheerder' : p.rol }, na: { rol } }; }),
  'docent-vervangen': persoon('Docent vervangen', 'Vervang de docent', (g, ik, { naar }) => {
    const nieuw = naar ? gebruiker(ik, naar) : null;
    const klassen = rijen('SELECT k.naam FROM klas_docenten d JOIN klassen k ON k.id = d.klas_id WHERE d.docent_id = ? AND k.gearchiveerd_op IS NULL ORDER BY k.naam', g.id).map((k) => k.naam);
    const kan = g.rol === 'docent' && nieuw?.rol === 'docent' && nieuw.schoolId === g.schoolId && nieuw.id !== g.id && ['actief', 'uitgenodigd'].includes(nieuw.stand) && klassen.length > 0;
    return { gevolgen: [`${nieuw?.naam ?? 'De nieuwe docent'} neemt deze klassen over: ${klassen.join(', ') || 'geen'}.`, 'Leerlingen houden hun klas, opdrachten en feedback.', `Het account van ${g.naam} blijft open, maar zonder deze klassen.`], aantallen: [['Klassen', klassen.length]], herstel: 'Ja, je kunt de klassen weer teruggeven.', kan, waarom: 'Kies een andere docent van dezelfde school. De oude docent moet klassen hebben.' };
  }, (p, ik, { naar }) => {
    const klassen = rijen('SELECT d.klas_id AS id FROM klas_docenten d JOIN klassen k ON k.id = d.klas_id WHERE d.docent_id = ? AND k.gearchiveerd_op IS NULL', p.gebruiker_id);
    for (const { id } of klassen) { doe('INSERT OR IGNORE INTO klas_docenten (klas_id, docent_id) VALUES (?, ?)', id, naar); doe('DELETE FROM klas_docenten WHERE klas_id = ? AND docent_id = ?', id, p.gebruiker_id); }
    return { voor: { docent: p.gebruiker_id }, na: { docent: naar, klassen: klassen.length } };
  }),
  'gebruiker-verwijderen': persoon('Account definitief verwijderen', 'Verwijder definitief', (g, ik) => {
    const werk = rij('SELECT COUNT(*) AS n FROM pogingen WHERE leerling_id = ?', g.id).n;
    const lessen = rij('SELECT COUNT(*) AS n FROM lessen WHERE docent_id = ?', g.id).n;
    const verzoek = rij("SELECT nummer FROM privacyverzoeken WHERE gebruiker_id = ? AND soort = 'verwijdering' AND status IN ('nieuw', 'bezig')", g.id);
    return { gevolgen: ['Het account en al het werk gaan voorgoed weg.', 'In back-ups blijft het nog maximaal 14 dagen staan.', ...(verzoek ? [`Dit hoort bij privacyverzoek ${verzoek.nummer}.`] : ['Er is geen privacyverzoek voor deze persoon. Weet je zeker dat blokkeren niet genoeg is?'])], aantallen: [['Stukken werk', werk], ['Klassen', rij('SELECT COUNT(*) AS n FROM klasleden WHERE leerling_id = ?', g.id).n]],
      herstel: 'Nee. Dit kun je niet ongedaan maken.', alternatieven: ['Tijdelijk blokkeren: het werk blijft staan.', 'De klas archiveren: het account blijft bestaan.'], kan: mag(ik, 'gebruikers', g.schoolId) && !lessen && !rij('SELECT 1 FROM medewerkers WHERE gebruiker_id = ?', g.id), waarom: lessen ? 'Deze docent heeft nog lessen die klassen gebruiken. Blokkeer het account in plaats van het te verwijderen.' : 'Dit account hoort bij een medewerker van het platform, of je mag dit niet.', ...nietJezelf(g, ik) };
  }, (p) => { doe('DELETE FROM user WHERE id = ?', p.gebruiker_id); return { voor: { rol: p.rol }, na: { verwijderd: true } }; }, { opnieuw: true }),
});


// ==================== KLASSEN ====================

function klasIn(ik, id, schoolId = null) {
  const k = rij('SELECT * FROM klassen WHERE id = ?', String(id ?? ''));
  if (!k || (schoolId && k.school_id !== schoolId)) throw nietGevonden();
  eis(ik, 'gebruikers', k.school_id, k.vestiging_id);
  return k;
}
function klassen(ik, vraag) {
  const g = eisGrens(ik, ...RECHT);
  const waar = [g.sql('k.school_id', 'k.vestiging_id')], waarden = [...g.waarden];
  const filter = (sql, ...w) => { waar.push(sql); waarden.push(...w); };
  if (vraag.school) filter('k.school_id = ?', vraag.school);
  if (vraag.vestiging) filter('k.vestiging_id = ?', vraag.vestiging);
  if (vraag.schooljaar) filter('k.schooljaar = ?', vraag.schooljaar);
  if (vraag.stand === 'archief') filter('k.gearchiveerd_op IS NOT NULL'); else if (vraag.stand !== 'alle') filter('k.gearchiveerd_op IS NULL');
  return blader(vraag, {
    kies: `k.id, k.naam, k.schooljaar, k.niveau, k.gearchiveerd_op AS archief, s.naam AS school, s.id AS schoolId, v.naam AS vestiging, (SELECT COUNT(*) FROM klasleden l WHERE l.klas_id = k.id AND l.status = 'lid') AS leerlingen,
      (SELECT GROUP_CONCAT(u.name, ', ') FROM klas_docenten d JOIN user u ON u.id = d.docent_id WHERE d.klas_id = k.id) AS docenten`,
    van: 'klassen k JOIN scholen s ON s.id = k.school_id LEFT JOIN vestigingen v ON v.id = k.vestiging_id', waar, waarden, zoekIn: ['k.naam', 's.naam', 'k.id'], sorteer: { naam: 'k.naam COLLATE NOCASE', school: 's.naam COLLATE NOCASE', schooljaar: 'k.schooljaar', leerlingen: 'leerlingen' }, standaard: 'naam',
  });
}
function klas(ik, id) {
  const k = klasIn(ik, id);
  const leden = rijen(`SELECT u.id, u.name AS naam, u.username AS gebruikersnaam, l.status, l.sinds, (SELECT COUNT(*) FROM klasleden m WHERE m.leerling_id = u.id AND m.status = 'lid') AS klassen FROM klasleden l JOIN user u ON u.id = l.leerling_id WHERE l.klas_id = ? AND l.status IN ('lid', 'wacht') ORDER BY u.name COLLATE NOCASE`, k.id);
  const open = rij('SELECT verloopt FROM uitnodigingen WHERE klas_id = ? AND gesloten_op IS NULL AND verloopt > ? ORDER BY gemaakt DESC', k.id, nu());
  return { id: k.id, naam: k.naam, schooljaar: k.schooljaar, niveau: k.niveau, archief: k.gearchiveerd_op, schoolId: k.school_id, school: rij('SELECT naam FROM scholen WHERE id = ?', k.school_id).naam, vestigingId: k.vestiging_id, vestiging: rij('SELECT naam FROM vestigingen WHERE id = ?', k.vestiging_id ?? '')?.naam ?? null,
    docenten: rijen('SELECT u.id, u.name AS naam FROM klas_docenten d JOIN user u ON u.id = d.docent_id WHERE d.klas_id = ? ORDER BY u.name', k.id), leden, uitnodiging: open?.verloopt ?? null, lessen: rij('SELECT COUNT(*) AS n FROM uitgaven WHERE klas_id = ? AND ingetrokken_op IS NULL', k.id).n };
}
const leesKlas = (body) => { const jaar = veld(body.schooljaar, 'schooljaar', { max: 9 }); if (!/^\d{4}-\d{4}$/.test(jaar)) throw mis('Een schooljaar ziet er zo uit: 2026-2027.'); return { naam: veld(body.naam, 'naam van de klas', { max: 60 }), jaar }; };
function maakKlas(ik, body) {
  const s = school(ik, body.school, RECHT), vestiging = leesVestiging(s.id, body.vestiging), { naam, jaar } = leesKlas(body), id = nieuwId();
  eis(ik, 'gebruikers', s.id, vestiging);
  const docent = body.docent ? gebruiker(ik, body.docent) : null;
  if (docent && (docent.schoolId !== s.id || docent.rol !== 'docent')) throw nietGevonden();
  if (rij('SELECT 1 FROM klassen WHERE school_id = ? AND naam = ? COLLATE NOCASE AND schooljaar = ? AND gearchiveerd_op IS NULL', s.id, naam, jaar) && body.tochNieuw !== true) throw weiger(409, 'bestaat', `Er is al een klas ${naam} in ${jaar}.`);
  samen(() => {
    doe('INSERT INTO klassen (id, school_id, vestiging_id, naam, schooljaar, gemaakt) VALUES (?, ?, ?, ?, ?, ?)', id, s.id, vestiging, naam, jaar, nu());
    if (docent) doe('INSERT INTO klas_docenten (klas_id, docent_id) VALUES (?, ?)', id, docent.id);
    leg(ik, { handeling: 'klas gemaakt', soort: 'klas', id, school: s.id, na: { naam, schooljaar: jaar } });
  });
  return { id };
}
// Sluit de open klascode. Wie al in de klas zit, blijft gewoon lid.
function sluitUitnodiging(ik, id) {
  const k = klasIn(ik, id);
  samen(() => { doe('UPDATE uitnodigingen SET gesloten_op = ? WHERE klas_id = ? AND gesloten_op IS NULL', nu(), k.id); leg(ik, { handeling: 'klascode ingetrokken', soort: 'klas', id: k.id, school: k.school_id }); });
  return { ok: true };
}

const klasactie = (titel, knop, kijken, uitvoer) => ({
  kijk(ik, gegevens) {
    const lijstje = (Array.isArray(gegevens.klassen) ? gegevens.klassen : [gegevens.klas]).slice(0, 200).map((id) => klasIn(ik, id));
    if (!lijstje.length || new Set(lijstje.map((k) => k.school_id)).size !== 1) throw mis('Kies klassen van één school.');
    const s = rij('SELECT id, naam FROM scholen WHERE id = ?', lijstje[0].school_id);
    return { titel, knop, school: s, object: { soort: 'klas', id: lijstje[0].id, naam: lijstje.map((k) => k.naam).join(', ') }, ...kijken(lijstje, ik, gegevens) };
  },
  doe(ik, gegevens) { return uitvoer((Array.isArray(gegevens.klassen) ? gegevens.klassen : [gegevens.klas]).map((id) => rij('SELECT * FROM klassen WHERE id = ?', id)), ik, gegevens); },
});
const ledenVan = (id) => rijen("SELECT leerling_id AS id FROM klasleden WHERE klas_id = ? AND status = 'lid'", id).map((l) => l.id);
const naarArchief = (k) => { doe('UPDATE klassen SET gearchiveerd_op = ? WHERE id = ?', nu(), k.id); doe('UPDATE uitnodigingen SET gesloten_op = ? WHERE klas_id = ? AND gesloten_op IS NULL', nu(), k.id); };
voegToe({
  'klassen-archiveren': klasactie('Klassen archiveren', 'Zet in het archief', (k) => ({ gevolgen: ['Leerlingen kunnen in deze klassen niets meer inleveren.', 'Al het werk en alle feedback blijven bewaard.'], aantallen: [['Klassen', k.length], ['Leerlingen', new Set(k.flatMap((x) => ledenVan(x.id))).size]], herstel: 'Ja. Haal de klas weer uit het archief.', kan: k.every((x) => !x.gearchiveerd_op), waarom: 'Eén van deze klassen staat al in het archief.' }),
    (k) => { k.forEach(naarArchief); return { voor: { stand: 'open' }, na: { stand: 'archief', klassen: k.length } }; }),
  'klas-herstellen': klasactie('Klas uit het archief halen', 'Herstel de klas', (k) => ({ gevolgen: ['De klas en de lessen zijn weer te gebruiken.'], herstel: 'Ja.', kan: Boolean(k[0].gearchiveerd_op), waarom: 'Deze klas staat niet in het archief.' }),
    (k) => { doe('UPDATE klassen SET gearchiveerd_op = NULL WHERE id = ?', k[0].id); return { voor: { stand: 'archief' }, na: { stand: 'open' } }; }),
  // Een nieuw schooljaar: de oude klas gaat in het archief, en er komt een nieuwe groep met dezelfde leerlingen
  schooljaarwissel: klasactie('Naar het nieuwe schooljaar', 'Maak de nieuwe klassen', (k, ik, { jaar, namen = {}, mee = true }) => {
    if (!/^\d{4}-\d{4}$/.test(jaar ?? '')) throw mis('Kies het nieuwe schooljaar.');
    const nieuw = k.map((x) => ({ oud: x.naam, nieuw: veld(namen[x.id] ?? x.naam, 'nieuwe naam', { max: 60 }), leerlingen: ledenVan(x.id).length }));
    const botst = nieuw.filter((n, i) => rij('SELECT 1 FROM klassen WHERE school_id = ? AND naam = ? COLLATE NOCASE AND schooljaar = ? AND gearchiveerd_op IS NULL', k[0].school_id, n.nieuw, jaar) || nieuw.findIndex((m) => m.nieuw.toLowerCase() === n.nieuw.toLowerCase()) !== i);
    return { gevolgen: [...nieuw.map((n) => `${n.oud} gaat in het archief. ${n.nieuw} (${jaar}) komt erbij${mee ? ` met ${tel(n.leerlingen, 'leerling', 'leerlingen')}` : ', nog zonder leerlingen'}.`), 'Oud werk blijft bij de leerling staan, in de oude klas. Er wordt niets gekopieerd en niets opnieuw ingeleverd.', 'Leerlingplaatsen veranderen niet. Voor het nieuwe schooljaar is een geldig contract nodig.'], aantallen: [['Klassen', k.length], ['Leerlingen', new Set(k.flatMap((x) => ledenVan(x.id))).size]],
      herstel: 'Ja. Haal de oude klas uit het archief en archiveer de nieuwe.', kan: !botst.length && k.every((x) => !x.gearchiveerd_op && x.schooljaar !== jaar), waarom: botst.length ? `Deze naam bestaat al in ${jaar}: ${botst.map((b) => b.nieuw).join(', ')}.` : 'Een van deze klassen staat al in het archief, of hoort al bij dit schooljaar.' };
  }, (k, ik, { jaar, namen = {}, mee = true }) => {
    for (const x of k) {
      const id = nieuwId();
      doe('INSERT INTO klassen (id, school_id, vestiging_id, naam, schooljaar, niveau, gemaakt) VALUES (?, ?, ?, ?, ?, ?, ?)', id, x.school_id, x.vestiging_id, veld(namen[x.id] ?? x.naam, 'nieuwe naam', { max: 60 }), jaar, x.niveau, nu());
      doe('INSERT INTO klas_docenten (klas_id, docent_id) SELECT ?, docent_id FROM klas_docenten WHERE klas_id = ?', id, x.id);
      if (mee) for (const lid of ledenVan(x.id)) Klassen.zetLid(id, lid, 'lid');
      naarArchief(x);
    }
    return { na: { schooljaar: jaar, klassen: k.length } };
  }),
  'leerlingen-verplaatsen': klasactie('Leerlingen naar een andere klas', 'Verplaats de leerlingen', (k, ik, { naar, leerlingen = [] }) => {
    const doel = klasIn(ik, naar, k[0].school_id), leden = new Set(ledenVan(k[0].id)), wie = leerlingen.filter((id) => leden.has(id));
    return { gevolgen: [`${tel(wie.length, 'leerling gaat', 'leerlingen gaan')} van ${k[0].naam} naar ${doel.naam}.`, 'Het oude werk blijft bewaard bij de leerling. De docent van de oude klas ziet deze leerling niet meer in de lijst.', 'Een leerling houdt dezelfde leerlingplaats.'], aantallen: [['Leerlingen', wie.length]], herstel: 'Ja, je kunt ze terugzetten. Dan ziet de docent het oude werk ook weer.', kan: wie.length > 0 && wie.length === leerlingen.length && doel.id !== k[0].id && !doel.gearchiveerd_op, waarom: 'Kies minstens één leerling, en een andere klas die open is.' };
  }, (k, ik, { naar, leerlingen }) => { for (const id of leerlingen) { Klassen.zetLid(naar, id, 'lid'); Klassen.zetLid(k[0].id, id, 'verwijderd'); } return { voor: { klas: k[0].id }, na: { klas: naar, leerlingen: leerlingen.length } }; }),
});


// ==================== EEN KLASSENLIJST INLEZEN ====================
// Het kenmerk (het leerlingnummer van de school) zorgt dat dezelfde leerling nooit twee keer ontstaat.
// We voegen nooit samen op naam: twee leerlingen kunnen dezelfde naam hebben.

const KOLOMMEN = { naam: ['naam', 'name', 'leerling', 'volledige naam'], kenmerk: ['kenmerk', 'leerlingnummer', 'nummer', 'id'], klas: ['klas', 'class', 'groep', 'stamklas'], gebruikersnaam: ['gebruikersnaam', 'username', 'login'] };
const sjabloon = () => maakCsv(['naam', 'kenmerk', 'klas', 'gebruikersnaam'], [['Voorbeeld Eén', 'V0001', '2K', ''], ['Voorbeeld Twee', 'V0002', '2K', '']]);

function leesLijst(ik, { school: schoolId, vestiging: vestigingId, schooljaar, tekst, koppeling = {} }) {
  const s = school(ik, schoolId, RECHT), vestiging = leesVestiging(s.id, vestigingId);
  eis(ik, 'gebruikers', s.id, vestiging);
  if (!/^\d{4}-\d{4}$/.test(schooljaar ?? '')) throw mis('Kies het schooljaar van deze klassen.');
  const [koppen, ...regels] = leesCsv(tekst);
  if (!koppen || !regels.length) throw mis('Dit bestand is leeg, of er staat alleen een kopregel in.');
  if (regels.length > 1500) throw mis('Er staan meer dan 1500 leerlingen in dit bestand. Splits het in twee bestanden.');
  const kolom = Object.fromEntries(Object.entries(KOLOMMEN).map(([veldnaam, namen]) => [veldnaam, koppeling[veldnaam] !== undefined && koppeling[veldnaam] !== '' ? Number(koppeling[veldnaam]) : koppen.findIndex((k) => namen.includes(k.toLowerCase()))]));
  const gezien = new Map(), nieuweKlassen = new Set();
  const rijtjes = regels.map((r, i) => {
    const w = Object.fromEntries(Object.entries(kolom).map(([n, k]) => [n, k >= 0 ? (r[k] ?? '').slice(0, 80) : '']));
    const uit = { regel: i + 2, naam: w.naam, klas: w.klas, kenmerk: w.kenmerk };
    const fout = (uitleg) => ({ ...uit, stand: 'fout', uitleg });
    if (!w.naam || w.naam.length > 60) return fout('De naam ontbreekt of is te lang.');
    if (!w.kenmerk) return fout('Het kenmerk (leerlingnummer) ontbreekt. Zonder kenmerk kan de server een leerling later niet herkennen.');
    if (!w.klas) return fout('De klas ontbreekt.');
    if (gezien.has(w.kenmerk)) return fout(`Dit kenmerk staat ook op regel ${gezien.get(w.kenmerk)}.`);
    gezien.set(w.kenmerk, i + 2);
    const klasRij = rij('SELECT id, vestiging_id FROM klassen WHERE school_id = ? AND naam = ? COLLATE NOCASE AND schooljaar = ? AND gearchiveerd_op IS NULL', s.id, w.klas, schooljaar);
    if (klasRij && klasRij.vestiging_id !== vestiging) return fout('Deze klas hoort bij een andere vestiging.');
    if (!klasRij) nieuweKlassen.add(w.klas);
    let account = rij('SELECT p.gebruiker_id AS id, p.rol, p.vestiging_id, u.name AS naam FROM profielen p JOIN user u ON u.id = p.gebruiker_id WHERE p.school_id = ? AND p.kenmerk = ?', s.id, w.kenmerk), koppel = false;
    if (!account && w.gebruikersnaam) {
      account = rij('SELECT p.gebruiker_id AS id, p.rol, p.vestiging_id, p.kenmerk, u.name AS naam FROM profielen p JOIN user u ON u.id = p.gebruiker_id WHERE p.school_id = ? AND u.username = ?', s.id, w.gebruikersnaam.toLowerCase());
      if (!account) return fout('Deze gebruikersnaam bestaat niet op deze school.');
      if (account.kenmerk) return fout('Deze gebruikersnaam heeft al een ander kenmerk.');
      koppel = true;
    }
    if (account && account.rol !== 'leerling') return fout('Dit account is van een docent.');
    if (account && account.vestiging_id !== vestiging) return fout('Deze leerling hoort bij een andere vestiging. Pas dat eerst aan in het gebruikersdossier.');
    if (account) {
      const inKlas = klasRij && rij("SELECT 1 FROM klasleden WHERE klas_id = ? AND leerling_id = ? AND status = 'lid'", klasRij.id, account.id);
      const anders = [...(koppel ? ['het kenmerk wordt gekoppeld'] : []), ...(account.naam !== w.naam ? ['de naam verandert'] : []), ...(inKlas ? [] : [`komt in ${w.klas}`])];
      return { ...uit, stand: anders.length ? 'wijziging' : 'gelijk', uitleg: anders.join(', ') || 'Staat er al precies zo in.', account: account.id, koppel };
    }
    const lijkt = rij("SELECT u.username FROM profielen p JOIN user u ON u.id = p.gebruiker_id WHERE p.school_id = ? AND p.rol = 'leerling' AND p.kenmerk IS NULL AND u.name = ? COLLATE NOCASE", s.id, w.naam);
    return { ...uit, stand: 'nieuw', uitleg: lijkt ? `Let op: er is al een leerling met deze naam (${lijkt.username}). Is het dezelfde? Zet die gebruikersnaam dan in het bestand.` : 'Nieuw account.', dubbel: Boolean(lijkt) };
  });
  const goed = rijtjes.filter((r) => r.stand !== 'fout');
  const contracten = Functies.dekking(s.id, vestiging);
  const nodig = goed.filter((r) => !r.account || !Functies.plaatsVan(r.account, contracten)).length;
  const vrij = contracten.length ? contracten.reduce((som, c) => som + Math.max(0, c.plaatsen - Plaatsen.bezet(c.id)), 0) : null;
  return { s, vestiging, schooljaar, koppen, kolom, rijen: rijtjes, nieuweKlassen: [...nieuweKlassen], plaatsen: { vrij, nodig: contracten.length ? nodig : 0 }, aantal: Object.fromEntries(['nieuw', 'wijziging', 'gelijk', 'fout'].map((x) => [x, rijtjes.filter((r) => r.stand === x).length])) };
}
const kijkLijst = (ik, body) => { const { s, ...uit } = leesLijst(ik, body); return { ...uit, school: { id: s.id, naam: s.naam } }; };

voegToe({
  'klassenlijst-importeren': {
    wacht: true, reden: false,
    kijk(ik, gegevens) {
      const l = leesLijst(ik, gegevens);
      const past = l.plaatsen.vrij === null || l.plaatsen.nodig <= l.plaatsen.vrij, doen = l.aantal.nieuw + l.aantal.wijziging;
      return { titel: 'Klassenlijst importeren', knop: `Importeer ${tel(doen, 'leerling', 'leerlingen')}`, school: { id: l.s.id, naam: l.s.naam }, object: { soort: 'import', id: null, naam: `${l.rijen.length} regels` },
        gevolgen: [`${tel(l.aantal.nieuw, 'nieuw account', 'nieuwe accounts')}, ${tel(l.aantal.wijziging, 'wijziging', 'wijzigingen')}, ${l.aantal.gelijk} al goed.`, ...(l.nieuweKlassen.length ? [`Nieuwe klassen: ${l.nieuweKlassen.join(', ')}.`] : []), ...(l.aantal.fout ? [`${tel(l.aantal.fout, 'regel wordt', 'regels worden')} overgeslagen, omdat er iets niet klopt.`] : []), l.plaatsen.vrij === null ? 'Er is nu geen geldig contract. De leerlingen krijgen dus nog geen plaats.' : `Er zijn ${l.plaatsen.vrij} plaatsen vrij. Deze lijst heeft er ${l.plaatsen.nodig} nodig.`],
        aantallen: [['Nieuw', l.aantal.nieuw], ['Wijzigen', l.aantal.wijziging], ['Overslaan', l.aantal.fout]], herstel: 'Een leerling kun je uit de klas halen. Een nieuw account kun je blokkeren of verwijderen.', kan: past && doen > 0, waarom: past ? 'Er is niets om te importeren.' : `Er zijn te weinig plaatsen: ${l.plaatsen.nodig} nodig, ${l.plaatsen.vrij} vrij.` };
    },
    async doe(ik, gegevens) {
      const l = leesLijst(ik, gegevens), verslag = [], codes = [];
      const klasId = (naam) => rij('SELECT id FROM klassen WHERE school_id = ? AND naam = ? COLLATE NOCASE AND schooljaar = ? AND gearchiveerd_op IS NULL', l.s.id, naam, l.schooljaar)?.id;
      samen(() => { for (const naam of l.nieuweKlassen) if (!klasId(naam)) doe('INSERT INTO klassen (id, school_id, vestiging_id, naam, schooljaar, gemaakt) VALUES (?, ?, ?, ?, ?, ?)', nieuwId(), l.s.id, l.vestiging, naam, l.schooljaar, nu()); });
      for (const r of l.rijen) {
        if (r.stand === 'fout' || r.stand === 'gelijk') { verslag.push({ regel: r.regel, stand: r.stand === 'fout' ? 'overgeslagen' : 'gelijk', uitleg: r.uitleg }); continue; }
        try {
          let id = r.account;
          if (!id) {
            const nieuw = await Inloggen.maakAccount({ naam: r.naam, schoolId: l.s.id, rol: 'leerling' });
            id = nieuw.id;
            // Kwam hetzelfde bestand twee keer tegelijk binnen? De database laat elk kenmerk maar één keer toe.
            try { doe('UPDATE profielen SET vestiging_id = ?, kenmerk = ? WHERE gebruiker_id = ?', l.vestiging, r.kenmerk, id); } catch (fout) { doe('DELETE FROM user WHERE id = ?', id); throw fout; }
            codes.push({ naam: nieuw.naam, gebruikersnaam: nieuw.gebruikersnaam, klas: r.klas, ...Inloggen.maakActivatiecode(id, ik.id) });
          }
          samen(() => { if (r.koppel) doe('UPDATE profielen SET kenmerk = ? WHERE gebruiker_id = ?', r.kenmerk, id); if (r.account) doe('UPDATE user SET name = ? WHERE id = ?', r.naam, id); Klassen.zetLid(klasId(r.klas), id, 'lid'); });
          verslag.push({ regel: r.regel, stand: 'gelukt', uitleg: r.stand === 'nieuw' ? 'Account gemaakt.' : 'Bijgewerkt.' });
        } catch (fout) { verslag.push({ regel: r.regel, stand: 'mislukt', uitleg: fout.nl ?? 'Dit lukte niet. Probeer deze regel later opnieuw.' }); }
      }
      const aantal = Object.fromEntries(['gelukt', 'gelijk', 'overgeslagen', 'mislukt'].map((x) => [x, verslag.filter((v) => v.stand === x).length]));
      return { na: aantal, uit: { verslag, aantal, codes } };
    },
  },
});

module.exports = { lijst, gebruiker, dossier, controleerToegang, nodigUit, wijzig, herstel, klassen, klas, klasIn, maakKlas, sluitUitnodiging, sjabloon, kijkLijst, stand, als, toonDag, dagVan, vandaag, Instellen };
