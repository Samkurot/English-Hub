'use strict';

// Schoolserver: klassen, leerlingen, groepen en uitnodigingen.

const crypto = require('node:crypto');
const { rij, rijen, doe, samen, noteer } = require('./database');
const { Fout, nietGevonden, ongeldig, nieuwId, nu, stempel, maakCode, leesCode, tekst, NIVEAUS } = require('./hulp');
const { klasVanDocent, leerlingVanDocent, magNog, telFout } = require('./toegang');
const { maakAccount, maakActivatiecode, nieuweToegang } = require('./inloggen');
const { adres } = require('./instellingen');
const Plaatsen = require('./admin/plaatsen');
const Functies = require('./admin/functies');

const niveauOf = (waarde) => (NIVEAUS.includes(waarde) ? waarde : null);


// ==================== KLASSEN ====================

function lijst(ik) {
  return rijen(`SELECT k.id, k.naam, k.schooljaar, k.niveau, k.gearchiveerd_op AS gearchiveerd,
      (SELECT COUNT(*) FROM klasleden l WHERE l.klas_id = k.id AND l.status = 'lid') AS leerlingen,
      (SELECT COUNT(*) FROM klasleden l WHERE l.klas_id = k.id AND l.status = 'wacht') AS wachten
    FROM klassen k JOIN klas_docenten d ON d.klas_id = k.id WHERE d.docent_id = ? AND k.school_id = ? ORDER BY k.gearchiveerd_op IS NOT NULL, k.schooljaar DESC, k.naam`, ik.id, ik.schoolId);
}

const leesKlas = (body) => {
  const schooljaar = tekst(body.schooljaar, { naam: 'school year', max: 9 });
  if (!/^\d{4}-\d{4}$/.test(schooljaar)) throw ongeldig('A school year looks like this: 2026-2027.', 'Een schooljaar ziet er zo uit: 2026-2027.');
  return [tekst(body.naam, { naam: 'class name', max: 60 }), schooljaar, niveauOf(body.niveau)];
};

function maak(ik, body) {
  Functies.eis(ik, 'klasbeheer');
  const id = nieuwId();
  const gegevens = leesKlas(body);
  samen(() => {
    doe('INSERT INTO klassen (id, school_id, vestiging_id, naam, schooljaar, niveau, gemaakt) VALUES (?, ?, ?, ?, ?, ?, ?)', id, ik.schoolId, ik.vestigingId ?? null, ...gegevens, nu());
    doe('INSERT INTO klas_docenten (klas_id, docent_id) VALUES (?, ?)', id, ik.id);
    noteer(ik.id, 'klas gemaakt', id);
  });
  return { id };
}

function wijzig(ik, klasId, body) {
  const klas = klasVanDocent(ik, klasId);
  doe('UPDATE klassen SET naam = ?, schooljaar = ?, niveau = ? WHERE id = ?', ...leesKlas(body), klas.id);
  return { ok: true };
}

// Een klas in het archief: leerlingen kunnen er niets meer in doen, maar al het werk blijft bestaan
function archiveer(ik, klasId, aan) {
  const klas = klasVanDocent(ik, klasId);
  samen(() => {
    doe('UPDATE klassen SET gearchiveerd_op = ? WHERE id = ?', aan ? nu() : null, klas.id);
    if (aan) doe('UPDATE uitnodigingen SET gesloten_op = ? WHERE klas_id = ? AND gesloten_op IS NULL', nu(), klas.id);
    noteer(ik.id, aan ? 'klas in archief' : 'klas uit archief', klas.id);
  });
  return { ok: true };
}

const eisOpen = (klas) => { if (klas.gearchiveerd_op) throw new Fout(409, 'archief', 'This class is archived. Restore it first.', 'Deze klas staat in het archief. Haal hem er eerst uit.'); };

function bekijk(ik, klasId) {
  const klas = klasVanDocent(ik, klasId);
  const leden = rijen(`SELECT u.id, u.name AS naam, u.username AS gebruikersnaam, l.status, l.niveau, l.sinds,
      EXISTS (SELECT 1 FROM account a WHERE a.userId = u.id AND a.providerId = 'microsoft') AS microsoft,
      EXISTS (SELECT 1 FROM account a WHERE a.userId = u.id) AS actief
    FROM klasleden l JOIN user u ON u.id = l.leerling_id WHERE l.klas_id = ? AND l.status IN ('lid', 'wacht') ORDER BY u.name COLLATE NOCASE`, klas.id)
    .map((l) => ({ ...l, microsoft: Boolean(l.microsoft), actief: Boolean(l.actief) }));
  const groepen = rijen('SELECT id, naam FROM groepen WHERE klas_id = ? ORDER BY naam COLLATE NOCASE', klas.id)
    .map((g) => ({ ...g, leden: rijen("SELECT g.leerling_id AS id FROM groepsleden g JOIN klasleden l ON l.leerling_id = g.leerling_id AND l.klas_id = ? AND l.status = 'lid' WHERE g.groep_id = ?", klas.id, g.id).map((l) => l.id) }));
  return {
    id: klas.id, naam: klas.naam, schooljaar: klas.schooljaar, niveau: klas.niveau, gearchiveerd: klas.gearchiveerd_op,
    leerlingen: leden.filter((l) => l.status === 'lid'), wachten: leden.filter((l) => l.status === 'wacht'), groepen,
    uitnodiging: toonUitnodiging(klas.id),
  };
}


// ==================== LEERLINGEN ====================

function zetLid(klasId, leerlingId, status) {
  doe(`INSERT INTO klasleden (klas_id, leerling_id, status, sinds, gewijzigd) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (klas_id, leerling_id) DO UPDATE SET status = excluded.status, sinds = COALESCE(excluded.sinds, sinds), gewijzigd = excluded.gewijzigd`,
  klasId, leerlingId, status, status === 'lid' ? nu() : null, nu());
  if (status === 'lid') Plaatsen.geef(leerlingId);   // is er geen plaats meer vrij, dan gaat dit hele verzoek niet door
}

// Maakt accounts voor leerlingen die geen schoollogin hebben. De codes zie je één keer.
async function maakLeerlingen(ik, klasId, body) {
  const klas = klasVanDocent(ik, klasId);
  eisOpen(klas);
  const namen = (Array.isArray(body.namen) ? body.namen : []).map((n) => String(n).trim()).filter(Boolean);
  if (!namen.length) throw ongeldig('Type at least one name.', 'Typ minstens één naam.');
  if (namen.length > 40) throw ongeldig('You can add up to 40 pupils at a time.', 'Je kunt 40 leerlingen tegelijk toevoegen.');
  // Kijk eerst of er genoeg plaatsen zijn. Zo ontstaan er geen halve lijsten.
  const contracten = Functies.dekking(ik.schoolId, klas.vestiging_id);
  if (contracten.length && contracten.reduce((som, c) => som + Math.max(0, c.plaatsen - Plaatsen.bezet(c.id)), 0) < namen.length) throw Plaatsen.vol();
  const uit = [];
  for (const naam of namen) {
    const account = await maakAccount({ naam: tekst(naam, { naam: 'name', max: 60 }), schoolId: ik.schoolId, rol: 'leerling' });
    doe('UPDATE profielen SET vestiging_id = ? WHERE gebruiker_id = ?', klas.vestiging_id, account.id);
    samen(() => { zetLid(klas.id, account.id, 'lid'); noteer(ik.id, 'leerling toegevoegd', account.id); });
    uit.push({ ...account, ...maakActivatiecode(account.id, ik.id) });
  }
  return { leerlingen: uit };
}

function wijzigLid(ik, klasId, leerlingId, { actie, niveau }) {
  const klas = klasVanDocent(ik, klasId);
  const lid = rij('SELECT * FROM klasleden WHERE klas_id = ? AND leerling_id = ?', klas.id, String(leerlingId));
  if (!lid) throw nietGevonden();
  if (actie === 'toelaten' && lid.status === 'wacht') { eisOpen(klas); samen(() => zetLid(klas.id, lid.leerling_id, 'lid')); }
  else if (actie === 'afwijzen' && lid.status === 'wacht') zetLid(klas.id, lid.leerling_id, 'afgewezen');
  else if (actie === 'verwijderen' && lid.status === 'lid') samen(() => {
    zetLid(klas.id, lid.leerling_id, 'verwijderd');
    doe('DELETE FROM groepsleden WHERE leerling_id = ? AND groep_id IN (SELECT id FROM groepen WHERE klas_id = ?)', lid.leerling_id, klas.id);
  });
  else if (actie === 'niveau' && lid.status === 'lid') doe('UPDATE klasleden SET niveau = ? WHERE klas_id = ? AND leerling_id = ?', niveauOf(niveau), klas.id, lid.leerling_id);
  else throw ongeldig('This is not possible.', 'Dit kan niet.');
  if (actie !== 'niveau') noteer(ik.id, `leerling ${actie}`, lid.leerling_id);
  return { ok: true };
}

// Een nieuwe activatiecode, bijvoorbeeld als een leerling het wachtwoord is vergeten.
// Het account blijft hetzelfde, dus al het werk blijft bewaard. De docent ziet nooit een wachtwoord.
function nieuweCode(ik, leerlingId) {
  const leerling = leerlingVanDocent(ik, leerlingId);
  if (rij("SELECT 1 FROM account WHERE userId = ? AND providerId = 'microsoft'", leerling.id)) {
    throw new Fout(409, 'schoollogin', 'This pupil signs in with a school account. The school can reset that password.', 'Deze leerling logt in met een schoolaccount. De school kan dat wachtwoord herstellen.');
  }
  return { ...leerling, ...nieuweToegang(leerling.id, ik.id) };
}


// ==================== GROEPEN ====================

function bewaarGroep(ik, klasId, groepId, body) {
  const klas = klasVanDocent(ik, klasId);
  const naam = tekst(body.naam, { naam: 'group name', max: 60 });
  const leden = [...new Set((Array.isArray(body.leden) ? body.leden : []).map(String))];
  const inKlas = new Set(rijen("SELECT leerling_id AS id FROM klasleden WHERE klas_id = ? AND status = 'lid'", klas.id).map((l) => l.id));
  if (leden.some((id) => !inKlas.has(id))) throw nietGevonden();
  const id = groepId ?? nieuwId();
  samen(() => {
    if (groepId) { if (!doe('UPDATE groepen SET naam = ? WHERE id = ? AND klas_id = ?', naam, id, klas.id)) throw nietGevonden(); }
    else doe('INSERT INTO groepen (id, klas_id, naam, gemaakt) VALUES (?, ?, ?, ?)', id, klas.id, naam, nu());
    doe('DELETE FROM groepsleden WHERE groep_id = ?', id);
    for (const lid of leden) doe('INSERT INTO groepsleden (groep_id, leerling_id) VALUES (?, ?)', id, lid);
  });
  return { id };
}

// Een groep weghalen verandert niets aan lessen die al zijn klaargezet
function wisGroep(ik, klasId, groepId) {
  const klas = klasVanDocent(ik, klasId);
  if (!doe('DELETE FROM groepen WHERE id = ? AND klas_id = ?', String(groepId), klas.id)) throw nietGevonden();
  return { ok: true };
}


// ==================== UITNODIGINGEN ====================
// Er is steeds één geldige uitnodiging per klas. De link en de code horen bij dezelfde uitnodiging.
// In de link staat alleen een willekeurig nummer. Er staan geen namen of wachtwoorden in.

const linkVan = (id) => `${id.replaceAll('-', '')}${stempel('uitnodiging', id).toString('hex').slice(0, 32)}`;
const codeVan = (id) => maakCode(stempel('klascode', id), 7);
const afdrukVan = (code) => stempel('klascode-zoek', code);

function toonUitnodiging(klasId) {
  const open = rij('SELECT * FROM uitnodigingen WHERE klas_id = ? AND gesloten_op IS NULL AND verloopt > ? ORDER BY gemaakt DESC', klasId, nu());
  if (!open) return null;
  const code = codeVan(open.id);
  return { link: `${adres}/meedoen.html#${linkVan(open.id)}`, code: `${code.slice(0, 3)}-${code.slice(3)}`, verloopt: open.verloopt };
}

function nodigUit(ik, klasId, body) {
  const klas = klasVanDocent(ik, klasId);
  eisOpen(klas);
  const minuten = [15, 30, 60, 1440].includes(body.minuten) ? body.minuten : 30;
  samen(() => {
    doe('UPDATE uitnodigingen SET gesloten_op = ? WHERE klas_id = ? AND gesloten_op IS NULL', nu(), klas.id);   // de vorige werkt niet meer
    const id = nieuwId();
    doe('INSERT INTO uitnodigingen (id, klas_id, code_afdruk, gemaakt, verloopt, gemaakt_door) VALUES (?, ?, ?, ?, ?, ?)', id, klas.id, afdrukVan(codeVan(id)), nu(), nu() + minuten * 60000, ik.id);
    noteer(ik.id, 'uitnodiging gemaakt', klas.id);
  });
  return toonUitnodiging(klas.id);
}

function sluitUitnodiging(ik, klasId) {
  const klas = klasVanDocent(ik, klasId);
  doe('UPDATE uitnodigingen SET gesloten_op = ? WHERE klas_id = ? AND gesloten_op IS NULL', nu(), klas.id);
  noteer(ik.id, 'uitnodiging gesloten', klas.id);
  return { ok: true };
}

const verlopen = () => new Fout(410, 'uitnodiging', 'This invitation is not valid any more. Ask your teacher for a new one.', 'Deze uitnodiging werkt niet meer. Vraag je docent om een nieuwe.');

// Zoekt de uitnodiging bij een link of code. Raden heeft geen zin: na tien foute pogingen moet je wachten.
function zoekUitnodiging(ik, { link, code }, ip) {
  const sleutels = [[`uitnodiging:${ik.id}`, 10], [`uitnodiging-ip:${ip}`, 200]];
  for (const [sleutel, grens] of sleutels) magNog(sleutel, grens);
  let open;
  if (typeof link === 'string' && /^[0-9a-f]{64}$/.test(link)) {
    const id = link.slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
    if (crypto.timingSafeEqual(Buffer.from(linkVan(id)), Buffer.from(link))) open = rij('SELECT * FROM uitnodigingen WHERE id = ?', id);
  } else if (leesCode(code).length === 7) open = rij('SELECT * FROM uitnodigingen WHERE code_afdruk = ? ORDER BY gemaakt DESC', afdrukVan(leesCode(code)));
  if (!open) { for (const [sleutel] of sleutels) telFout(sleutel); throw verlopen(); }
  const klas = rij('SELECT * FROM klassen WHERE id = ?', open.klas_id);
  if (klas.school_id !== ik.schoolId) { for (const [sleutel] of sleutels) telFout(sleutel); throw verlopen(); }   // een andere school krijgt geen klasnaam te zien
  const lid = rij('SELECT * FROM klasleden WHERE klas_id = ? AND leerling_id = ?', klas.id, ik.id);
  // Wie al in de klas zit, komt altijd binnen. Ook met een oude link.
  if (lid?.status === 'lid') return { klas, lid, open };
  if (open.gesloten_op || open.verloopt < nu() || klas.gearchiveerd_op) throw verlopen();
  // Verwijderd of afgewezen? Dan werkt alleen een uitnodiging die daarna is gemaakt.
  if (['verwijderd', 'afgewezen'].includes(lid?.status) && open.gemaakt <= lid.gewijzigd) throw new Fout(403, 'niet-toegelaten', 'You cannot join this class with this invitation. Talk to your teacher.', 'Met deze uitnodiging kun je niet meedoen. Praat met je docent.');
  return { klas, lid, open };
}

function bekijkUitnodiging(ik, body, ip) {
  const { klas, lid } = zoekUitnodiging(ik, body, ip);
  return { naam: klas.naam, schooljaar: klas.schooljaar, status: ['lid', 'wacht'].includes(lid?.status) ? lid.status : 'nieuw' };
}

function doeMee(ik, body, ip) {
  const { klas, lid } = zoekUitnodiging(ik, body, ip);
  if (lid?.status === 'lid') return { naam: klas.naam, status: 'lid' };
  if (lid?.status !== 'wacht') { zetLid(klas.id, ik.id, 'wacht'); noteer(ik.id, 'wil meedoen met klas', klas.id); }
  return { naam: klas.naam, status: 'wacht' };   // de docent laat de leerling toe
}

module.exports = { lijst, maak, wijzig, archiveer, bekijk, maakLeerlingen, wijzigLid, nieuweCode, bewaarGroep, wisGroep, nodigUit, sluitUitnodiging, bekijkUitnodiging, doeMee, zetLid };
