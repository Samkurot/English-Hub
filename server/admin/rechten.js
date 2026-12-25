'use strict';

// Beheer: wie mag wat, en bij welke school?
//
// Bij elke aanvraag leest de server de rechten opnieuw uit de database. Trek je een recht in, dan is het
// bij de volgende klik al weg. Niets komt uit de browser of uit een cookie.
//
//   eigenaar          mag alles, bij alle scholen
//   medewerker        heeft losse rechten. Elk recht geldt voor alle scholen, één school of één vestiging.
//   schoolbeheerder   een docent met beheer op de eigen school (profielen.beheerder), of een recht op een andere school
//
// Mag iets niet? Dan krijg je hetzelfde antwoord als wanneer iets niet bestaat.

const { rij, rijen, doe, samen } = require('../database');
const { nu } = require('../hulp');
const { weiger, mis, nietGevonden, kies, eisRevisie } = require('./basis');

const RECHTEN = {
  scholen: ['Scholen beheren', 'Scholen, vestigingen, besturen en contactpersonen aanmaken en wijzigen, blokkeren en archiveren.'],
  gebruikers: ['Gebruikers en klassen', 'Accounts, klassen, uitnodigingen, toegang controleren en klassenlijsten importeren.'],
  licenties: ['Licenties activeren', 'Pilots en contracten activeren, plaatsen toewijzen en wijzigingen uitvoeren.'],
  financien: ['Offertes en betalingen', 'Aanvragen, offertes, contractbedragen, facturen, betalingen en het financieel overzicht.'],
  prijzen: ['Prijzen en pakketten', 'De prijslijst voorbereiden en vastleggen, en een afwijkende prijs goedkeuren.'],
  aanbod: ['Toegang & aanbod', 'Kiezen wat gratis is en wat bij een pakket hoort, met tijdelijke acties en gratis accounts. Dit geldt voor iedereen.'],
  winkel: ['Docentenbibliotheek', 'Gratis lessen, prijzen, bestellingen, abonnementen en de openbare weergave.'],
  redactie: ['Lessen bewerken', 'Lessen maken, en lessen bewerken die aan deze persoon zijn toegewezen.'],
  publicatie: ['Lessen publiceren', 'Alle lessen controleren, publiceren, inplannen, terugtrekken en herstellen.'],
  generators: ['Generators en AI', 'Instellingen, limieten, pauzes en verbruik van generators en AI.'],
  support: ['Support', 'Meldingen behandelen die aan deze persoon zijn toegewezen.'],
  rapporten: ['Rapportages', 'Gebruik en samengevoegde resultaten bekijken en exporteren.'],
  website: ['Website en mededelingen', 'Websiteteksten en mededelingen maken en publiceren.'],
  instellingen: ['Instellingen', 'Schooljaren, contactgegevens, modules en koppelingen.'],
  logboek: ['Logboek en privacy', 'Het logboek bekijken en privacyverzoeken behandelen.'],
};
// Deze rechten gaan over het hele platform. Ze zijn niet te beperken tot één school.
const ALLEEN_PLATFORM = ['prijzen', 'aanbod', 'winkel', 'redactie', 'publicatie', 'website', 'instellingen'];
const FUNCTIES = {
  beheerder: { naam: 'Platformbeheerder', rechten: ['scholen', 'gebruikers'] },
  redacteur: { naam: 'Redacteur', rechten: ['redactie'] },
  financieel: { naam: 'Financieel medewerker', rechten: ['financien'] },
  support: { naam: 'Supportmedewerker', rechten: ['support'] },
};
// Dit mag een schoolbeheerder, en alleen op de eigen school
const SCHOOLBEHEER = ['gebruikers', 'schoolzicht'];

// Zet de rechten klaar bij "ik". Wordt bij elke aanvraag opnieuw gedaan.
function laad(ik) {
  const medewerker = rij('SELECT functie, eigenaar FROM medewerkers WHERE gebruiker_id = ? AND actief = 1', ik.id);
  const lijst = [];
  if (medewerker) for (const r of rijen("SELECT recht, school_id AS school, vestiging_id AS vestiging FROM medewerker_rechten WHERE gebruiker_id = ? AND recht <> 'schoolbeheerder'", ik.id)) lijst.push(r);
  const alleenSchool = medewerker?.eigenaar !== 1 && !lijst.length;
  // Beheerder van een andere school dan waar je werkt. Dat kan ook zonder dat je medewerker van het platform bent.
  const scholen = rijen("SELECT school_id AS school, vestiging_id AS vestiging FROM medewerker_rechten WHERE gebruiker_id = ? AND recht = 'schoolbeheerder'", ik.id);
  if (ik.beheerder && ik.rol === 'docent') scholen.push({ school: ik.schoolId, vestiging: '*' });
  for (const s of scholen) for (const recht of SCHOOLBEHEER) lijst.push({ recht, ...s });
  if (!medewerker && !lijst.length) return null;
  return { eigenaar: medewerker?.eigenaar === 1, medewerker: Boolean(medewerker), functie: medewerker?.functie ?? 'schoolbeheerder', alleenSchool, rechten: lijst };
}

// ---------- Mag het? ----------

// Heeft iemand dit recht, bij deze school (en vestiging)? Zonder school gaat het om het hele platform.
function mag(ik, recht, school = null, vestiging = null) {
  const b = ik?.beheer;
  if (!b) return false;
  if (b.eigenaar) return true;
  return b.rechten.some((r) => r.recht === recht && (r.school === '*' || (school !== null && r.school === school && (r.vestiging === '*' || r.vestiging === vestiging))));
}
// Heeft iemand dit recht ergens? Bijvoorbeeld om te weten of een pagina in het menu hoort.
const heeft = (ik, recht) => Boolean(ik?.beheer && (ik.beheer.eigenaar || ik.beheer.rechten.some((r) => r.recht === recht)));
function eis(ik, recht, school = null, vestiging = null) { if (!mag(ik, recht, school, vestiging)) throw nietGevonden(); }
const eisEen = (ik, rechten, school = null, vestiging = null) => { if (!rechten.some((r) => mag(ik, r, school, vestiging))) throw nietGevonden(); };
function eisEigenaar(ik) { if (!ik?.beheer?.eigenaar) throw nietGevonden(); }

// Een filter voor lijsten, aantallen, zoeken en exports. Dezelfde regel geldt dus overal.
//   grens.sql('k.school_id', 'k.vestiging_id')  geeft de voorwaarde
//   grens.waarden                               hoort daarbij
function grens(ik, ...rechten) {
  const b = ik?.beheer;
  const eigen = b ? b.rechten.filter((r) => rechten.includes(r.recht)) : [];
  const alles = Boolean(b?.eigenaar || eigen.some((r) => r.school === '*'));
  return {
    alles, leeg: !alles && !eigen.length, waarden: [alles ? 1 : 0, JSON.stringify(eigen.map((r) => ({ s: r.school, v: r.vestiging })))],
    scholen: alles ? null : [...new Set(eigen.map((r) => r.school))],
    sql: (school, vestiging = null) => `(? = 1 OR EXISTS (SELECT 1 FROM json_each(?) g WHERE json_extract(g.value, '$.s') = ${school}${vestiging ? ` AND (json_extract(g.value, '$.v') = '*' OR json_extract(g.value, '$.v') = ${vestiging})` : ''}))`,
  };
}

// ---------- De tweede stap ----------
// Medewerkers van het platform bevestigen elke 12 uur met een code uit hun app. Schoolbeheerders hoeven dat niet.

const GELDIG = 12 * 60 * 60 * 1000;
const bevestigd = (ik) => {
  const stand = ik?.sessieId && rij('SELECT bevestigd_op FROM beheersessies WHERE sessie_id = ? AND gebruiker_id = ?', ik.sessieId, ik.id);
  return Boolean(stand && stand.bevestigd_op > nu() - GELDIG);
};
function eisBeheer(ik) {
  if (!ik) throw weiger(401, 'niet-ingelogd', 'Log eerst in.');
  if (!ik.beheer) throw nietGevonden();
  if (ik.beheer.medewerker && !bevestigd(ik)) throw weiger(403, 'tweede-stap', 'Bevestig eerst dat jij het bent, met de code uit je app.');
}

// ---------- Medewerkers beheren (alleen de eigenaar) ----------

const eigenaren = () => rijen('SELECT m.gebruiker_id AS id FROM medewerkers m WHERE m.eigenaar = 1 AND m.actief = 1').map((r) => r.id);
// De laatste eigenaar mag nooit verdwijnen. Alle plekken waar dat zou kunnen, komen hierlangs.
function eisNietLaatste(gebruikerId) {
  const alle = eigenaren();
  if (alle.length === 1 && alle[0] === gebruikerId) throw weiger(409, 'laatste-eigenaar', 'Dit is de laatste actieve eigenaar. Draag het eigendom eerst over aan iemand anders.');
}
// Een schoolbeheerder mag niet aan het account van een medewerker van het platform komen
function eisGewoonAccount(gebruikerId) {
  if (rij('SELECT 1 FROM medewerkers WHERE gebruiker_id = ? AND actief = 1', gebruikerId)) throw weiger(409, 'platformaccount', 'Dit account hoort bij een medewerker van English Hub. Alleen de eigenaar van het platform kan het veranderen.');
}

// Leest een lijst rechten uit een aanvraag. Onbekende rechten of scholen komen er niet door.
function leesRechten(lijst) {
  const uit = new Map();
  for (const r of Array.isArray(lijst) ? lijst.slice(0, 200) : []) {
    const recht = kies(r?.recht, [...Object.keys(RECHTEN), 'schoolbeheerder'], 'recht');
    const school = r.school && r.school !== '*' ? String(r.school) : '*', vestiging = r.vestiging && r.vestiging !== '*' ? String(r.vestiging) : '*';
    if (recht === 'schoolbeheerder' && school === '*') throw mis('Kies bij schoolbeheerder altijd één school.');
    if (school !== '*' && ALLEEN_PLATFORM.includes(recht)) throw mis(`“${RECHTEN[recht][0]}” geldt voor het hele platform. Je kunt dit niet tot één school beperken.`);
    if (school !== '*' && !rij('SELECT 1 FROM scholen WHERE id = ?', school)) throw nietGevonden();
    if (vestiging !== '*' && !rij('SELECT 1 FROM vestigingen WHERE id = ? AND school_id = ?', vestiging, school)) throw nietGevonden();
    uit.set(`${recht}|${school}|${vestiging}`, { recht, school, vestiging });
  }
  return [...uit.values()];
}
const rechtenVan = (id) => rijen('SELECT recht, school_id AS school, vestiging_id AS vestiging FROM medewerker_rechten WHERE gebruiker_id = ? ORDER BY recht, school_id', id);
function noemRecht({ recht, school, vestiging }) {
  const naam = recht === 'schoolbeheerder' ? 'Schoolbeheerder' : RECHTEN[recht][0];
  if (school === '*') return `${naam}: alle scholen`;
  const s = rij('SELECT naam FROM scholen WHERE id = ?', school)?.naam ?? 'onbekende school';
  return `${naam}: ${s}${vestiging === '*' ? '' : `, ${rij('SELECT naam FROM vestigingen WHERE id = ?', vestiging)?.naam ?? 'onbekende vestiging'}`}`;
}

const zelfde = (a, b) => a.recht === b.recht && a.school === b.school && a.vestiging === b.vestiging;
function verschil(id, nieuw) {
  const oud = rechtenVan(id);
  return { erbij: nieuw.filter((n) => !oud.some((o) => zelfde(o, n))).map(noemRecht), weg: oud.filter((o) => !nieuw.some((n) => zelfde(o, n))).map(noemRecht), blijft: oud.filter((o) => nieuw.some((n) => zelfde(o, n))).map(noemRecht) };
}
function zetRechten(id, nieuw) {
  doe('DELETE FROM medewerker_rechten WHERE gebruiker_id = ?', id);
  for (const r of nieuw) doe('INSERT INTO medewerker_rechten (gebruiker_id, recht, school_id, vestiging_id) VALUES (?, ?, ?, ?)', id, r.recht, r.school, r.vestiging);
}

function medewerkers() {
  return rijen(`SELECT u.id, u.name AS naam, u.username AS gebruikersnaam, COALESCE(m.functie, 'schoolbeheerder') AS functie, COALESCE(m.eigenaar, 0) AS eigenaar, COALESCE(m.actief, 1) AS actief, COALESCE(m.revisie, 0) AS revisie,
      COALESCE(u.twoFactorEnabled, 0) AS tweestap, s.naam AS school, EXISTS (SELECT 1 FROM account a WHERE a.userId = u.id) AS binnengeweest,
      (SELECT COUNT(*) FROM session x WHERE x.userId = u.id) AS sessies
    FROM user u LEFT JOIN medewerkers m ON m.gebruiker_id = u.id LEFT JOIN profielen p ON p.gebruiker_id = u.id LEFT JOIN scholen s ON s.id = p.school_id
    WHERE m.gebruiker_id IS NOT NULL OR EXISTS (SELECT 1 FROM medewerker_rechten r WHERE r.gebruiker_id = u.id) ORDER BY eigenaar DESC, u.name COLLATE NOCASE`)
    .map((m) => ({ ...m, eigenaar: m.eigenaar === 1, actief: m.actief === 1, tweestap: m.tweestap === 1, binnengeweest: m.binnengeweest === 1, rechten: rechtenVan(m.id).map((r) => ({ ...r, naam: noemRecht(r) })) }));
}

// Voor een lijst: wie het recht nergens heeft, krijgt geen lege lijst maar 'deze pagina bestaat niet'
function eisGrens(ik, ...rechten) { const g = grens(ik, ...rechten); if (g.leeg) throw nietGevonden(); return g; }

module.exports = { RECHTEN, FUNCTIES, ALLEEN_PLATFORM, laad, mag, heeft, eis, eisEen, eisEigenaar, grens, eisGrens, bevestigd, eisBeheer, eigenaren, eisNietLaatste, eisGewoonAccount, leesRechten, rechtenVan, noemRecht, verschil, zetRechten, medewerkers, samen, eisRevisie };
