'use strict';

// Schoolserver: lessen voorbereiden en klaarzetten.
//
//   les       wat de docent voorbereidt. Die kan steeds veranderen.
//   variant   een versie van de les voor een deel van de klas, bijvoorbeeld A2 met schrijfkader
//   uitgave   de les zoals hij voor één klas is klaargezet. Die ligt vast.

const { rij, rijen, doe, samen, noteer } = require('./database');
const { Fout, nietGevonden, ongeldig, nieuwId, nu, tekst, keuze, NIVEAUS } = require('./hulp');
const { klasVanDocent, uitgaveVanDocent, lesVanDocent, leerlingVanDocent } = require('./toegang');
const { naarGetal, naarLokaal } = require('./tijd');
const Materiaal = require('./materiaal');
const Functies = require('./admin/functies');
const Generators = () => require('./admin/generators');   // pas laden als het nodig is: de bestanden verwijzen naar elkaar


// ==================== DE LES VOORBEREIDEN ====================

const kort = 'id, soort, module, titel, ondertitel, niveau, aantal, punten';
const materiaalKort = (id) => rij(`SELECT ${kort} FROM materiaal WHERE id = ?`, id);

// Leest de varianten en onderdelen uit een aanvraag, en laat alleen door wat klopt
function leesInhoud(body, oud = null) {
  const varianten = (Array.isArray(body.varianten) ? body.varianten : []).slice(0, 6).map((v, i) => ({
    id: /^[a-z0-9-]{1,40}$/i.test(v.id ?? '') ? v.id : nieuwId(),
    naam: tekst(v.naam, { naam: 'variant name', max: 60, leeg: true }) || `Variant ${i + 1}`,
    niveau: NIVEAUS.includes(v.niveau) ? v.niveau : null,
    onderdelen: (Array.isArray(v.onderdelen) ? v.onderdelen : []).slice(0, 20).map((o) => {
      if (!materiaalKort(String(o.materiaalId))) throw nietGevonden();
      return { id: /^[a-z0-9-]{1,40}$/i.test(o.id ?? '') ? o.id : nieuwId(), materiaalId: String(o.materiaalId), verplicht: o.verplicht !== false };
    }),
  }));
  // De eigenaar van English Hub kiest hoeveel opdrachten uit één generator in een les passen
  Generators().eisAantal(varianten.map((v) => v.onderdelen.map((o) => materiaalKort(o.materiaalId).module)), (oud?.varianten ?? []).map((v) => v.onderdelen.map((o) => materiaalKort(o.materiaalId)?.module)));
  return { varianten: varianten.length ? varianten : [{ id: nieuwId(), naam: 'Everyone', niveau: null, onderdelen: [] }] };
}

const leesKop = (body) => [
  tekst(body.titel, { naam: 'title', max: 120, leeg: true }) || 'Untitled lesson',
  tekst(body.instructie, { naam: 'instructions', max: 1500, leeg: true }),
  tekst(body.leerdoel, { naam: 'learning goal', max: 300, leeg: true }),
  NIVEAUS.includes(body.niveau) ? body.niveau : null,
];

function maak(ik, body) {
  const id = nieuwId();
  doe('INSERT INTO lessen (id, docent_id, titel, instructie, leerdoel, niveau, inhoud, gemaakt, gewijzigd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, ik.id, ...leesKop(body), JSON.stringify(leesInhoud(body)), nu(), nu());
  return bekijk(ik, id);
}

// Bewaart het concept. Heb je de les ook ergens anders open? Dan waarschuwt de server.
function bewaar(ik, id, body) {
  const les = lesVanDocent(ik, id);
  if (body.revisie !== les.revisie) throw new Fout(409, 'les-veranderd', 'This lesson was changed in another window. Reload the page to see the newest version.', 'Deze les is in een ander venster veranderd. Laad de pagina opnieuw om de nieuwste versie te zien.');
  doe('UPDATE lessen SET titel = ?, instructie = ?, leerdoel = ?, niveau = ?, inhoud = ?, revisie = revisie + 1, gewijzigd = ? WHERE id = ?', ...leesKop(body), JSON.stringify(leesInhoud(body, JSON.parse(les.inhoud))), nu(), les.id);
  return { revisie: les.revisie + 1, gewijzigd: nu() };
}

function lijst(ik) {
  return rijen(`SELECT l.id, l.titel, l.leerdoel, l.niveau, l.gewijzigd, l.inhoud,
      (SELECT COUNT(*) FROM uitgaven u WHERE u.les_id = l.id AND u.ingetrokken_op IS NULL) AS keren FROM lessen l
    WHERE l.docent_id = ? AND l.verwijderd_op IS NULL ORDER BY l.gewijzigd DESC`, ik.id).map(({ inhoud, ...les }) => {
    const { varianten } = JSON.parse(inhoud);
    return { ...les, varianten: varianten.length, onderdelen: varianten.reduce((som, v) => som + v.onderdelen.length, 0) };
  });
}

function bekijk(ik, id) {
  const les = lesVanDocent(ik, id);
  const { varianten } = JSON.parse(les.inhoud);
  return {
    id: les.id, titel: les.titel, instructie: les.instructie, leerdoel: les.leerdoel, niveau: les.niveau, revisie: les.revisie, gewijzigd: les.gewijzigd,
    varianten: varianten.map((v) => ({ ...v, onderdelen: v.onderdelen.map((o) => ({ ...o, materiaal: materiaalKort(o.materiaalId), nieuwer: Materiaal.isVeranderd(Materiaal.haal(o.materiaalId)) })) })),
    uitgaven: rijen('SELECT u.id, u.titel, u.start_op AS start, k.naam AS klas FROM uitgaven u JOIN klassen k ON k.id = u.klas_id WHERE u.les_id = ? AND u.ingetrokken_op IS NULL ORDER BY u.gemaakt DESC', les.id),
  };
}

// Een kopie heeft dezelfde onderdelen, maar geen klassen, leerlingen of resultaten
function kopieer(ik, id) {
  const les = lesVanDocent(ik, id);
  const nieuw = nieuwId();
  doe('INSERT INTO lessen (id, docent_id, titel, instructie, leerdoel, niveau, inhoud, gemaakt, gewijzigd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', nieuw, ik.id, `${les.titel} (copy)`.slice(0, 120), les.instructie, les.leerdoel, les.niveau, les.inhoud, nu(), nu());
  return { id: nieuw };
}

// De les verdwijnt uit de lijst. Lessen die al zijn klaargezet, blijven gewoon bestaan.
function wis(ik, id) {
  doe('UPDATE lessen SET verwijderd_op = ? WHERE id = ?', nu(), lesVanDocent(ik, id).id);
  return { ok: true };
}


// ==================== KLAARZETTEN ====================

const lidVan = (klasId) => rijen("SELECT u.id, u.name AS naam FROM klasleden l JOIN user u ON u.id = l.leerling_id WHERE l.klas_id = ? AND l.status = 'lid' ORDER BY u.name COLLATE NOCASE", klasId);

function leesTijden(ik, body, start) {
  const streef = naarGetal(body.streef, ik.tijdzone), sluit = naarGetal(body.sluit, ik.tijdzone);
  if (streef && streef <= start) throw ongeldig('The due date must be after the start.', 'De streefdatum moet na de start liggen.');
  if (sluit && sluit <= start) throw ongeldig('The closing time must be after the start.', 'Het sluiten moet na de start liggen.');
  if (sluit && streef && sluit < streef) throw ongeldig('The closing time cannot be before the due date.', 'De les kan niet sluiten voor de streefdatum.');
  return { streef, sluit };
}

// Zet de les klaar. Per klas ontstaat er één uitgave, met de varianten die voor die klas zijn gekozen.
function publiceer(ik, lesId, body) {
  const les = lesVanDocent(ik, lesId);
  const { varianten } = JSON.parse(les.inhoud);
  // Hoort dit bij het pakket van de school? Een toets is een aparte functie.
  const toets = body.toets === true;
  for (const functie of new Set(['opdrachten', ...(toets ? ['toetsen'] : []), ...varianten.flatMap((v) => v.onderdelen.map((o) => Functies.VAN_MODULE[Materiaal.haal(o.materiaalId).module]))])) Functies.eis(ik, functie);
  for (const v of varianten) for (const o of v.onderdelen) Materiaal.eisToegang(ik, Materiaal.haal(o.materiaalId).bron);
  const start = body.wanneer === 'later' ? naarGetal(tekst(body.start, { naam: 'start', max: 16 }), ik.tijdzone) : nu();
  if (body.wanneer === 'later' && start <= nu()) throw ongeldig('Choose a start time in the future, or choose “Publish now”.', 'Kies een starttijd in de toekomst, of kies “Publish now”.');
  const { streef, sluit } = leesTijden(ik, body, start);

  const doelen = Array.isArray(body.doelen) ? body.doelen.slice(0, 60) : [];
  if (!doelen.length) throw ongeldig('Choose who gets this lesson.', 'Kies wie deze les krijgt.');
  const perKlas = new Map(), dubbel = [], klassenVan = new Map();
  for (const doel of doelen) {
    const klas = klasVanDocent(ik, doel.klasId);
    if (klas.gearchiveerd_op) throw ongeldig('You cannot assign a lesson to an archived class.', 'Je kunt geen les klaarzetten voor een klas in het archief.');
    const variant = varianten.find((v) => v.id === doel.variant);
    if (!variant) throw nietGevonden();
    if (!variant.onderdelen.length) throw ongeldig(`Add at least one part to “${variant.naam}”.`, `Zet minstens één onderdeel in “${variant.naam}”.`);
    if (!perKlas.has(klas.id)) perKlas.set(klas.id, { klas, leden: new Map(lidVan(klas.id).map((l) => [l.id, l.naam])), gekozen: new Map(), heel: null, namen: new Map() });
    const plan = perKlas.get(klas.id);
    if (doel.soort === 'klas') {
      if (plan.heel && plan.heel !== variant) throw ongeldig('The whole class can only get one variant. Use a group for the other variant.', 'De hele klas kan maar één variant krijgen. Gebruik een groep voor de andere variant.');
      plan.heel = variant;
      continue;
    }
    let leerlingen, naam;
    if (doel.soort === 'groep') {
      const groep = rij('SELECT * FROM groepen WHERE id = ? AND klas_id = ?', String(doel.groepId), klas.id);
      if (!groep) throw nietGevonden();
      leerlingen = rijen('SELECT leerling_id AS id FROM groepsleden WHERE groep_id = ?', groep.id).map((l) => l.id).filter((id) => plan.leden.has(id));
      naam = groep.naam;
      if (!leerlingen.length) throw ongeldig(`The group “${groep.naam}” is empty.`, `In de groep “${groep.naam}” zitten nog geen leerlingen.`);
    } else {
      leerlingen = (Array.isArray(doel.leerlingen) ? doel.leerlingen : []).map(String);
      if (!leerlingen.length) throw ongeldig('Choose at least one pupil.', 'Kies minstens één leerling.');
      if (leerlingen.some((id) => !plan.leden.has(id))) throw nietGevonden();
      naam = leerlingen.map((id) => plan.leden.get(id)).join(', ');
    }
    plan.namen.set(variant.id, [...(plan.namen.get(variant.id) ?? []), naam]);
    for (const id of leerlingen) {
      if (plan.gekozen.has(id)) dubbel.push({ naam: plan.leden.get(id), waarom: 'groepen', blijft: plan.gekozen.get(id).naam });
      else plan.gekozen.set(id, variant);
    }
  }

  // Krijgt iemand dezelfde les twee keer? Dan vragen we eerst of dat de bedoeling is.
  for (const { klas, leden, gekozen, heel } of perKlas.values()) for (const [id, naam] of leden) {
    if (!heel && !gekozen.has(id)) continue;
    if (klassenVan.has(id)) dubbel.push({ naam, waarom: 'klassen' });
    klassenVan.set(id, klas.id);
    if (rijen('SELECT * FROM uitgaven WHERE les_id = ? AND ingetrokken_op IS NULL', les.id).some((u) => variantVan(u, id))) dubbel.push({ naam, waarom: 'eerder' });
  }
  if (dubbel.length && body.bevestigd !== true) throw new Fout(409, 'dubbel', 'Some pupils would get this lesson twice.', 'Sommige leerlingen krijgen deze les dubbel.', { dubbel });

  const vrijgave = toets ? 'docent' : keuze(body.vrijgave, ['direct', 'docent'], 'direct');   // bij een toets ziet niemand de uitslag voordat de docent hem vrijgeeft
  const uit = samen(() => [...perKlas.values()].map(({ klas, gekozen, heel, namen }) => {
    const id = nieuwId();
    doe(`INSERT INTO uitgaven (id, les_id, klas_id, titel, instructie, leerdoel, start_op, streef_op, sluit_op, vrijgave, toon_antwoorden, gemaakt_door, gemaakt, toets)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, les.id, klas.id, les.titel, les.instructie, les.leerdoel, start, streef, sluit, vrijgave, body.toonAntwoorden === false ? 0 : 1, ik.id, nu(), toets ? 1 : 0);
    varianten.filter((v) => v === heel || [...gekozen.values()].includes(v)).forEach((variant, i) => {
      const variantId = nieuwId();
      const voor = [...(variant === heel ? ['Whole class'] : []), ...(namen.get(variant.id) ?? [])].join(', ').slice(0, 200);
      doe('INSERT INTO varianten (id, uitgave_id, volgorde, naam, niveau, hele_klas, voor) VALUES (?, ?, ?, ?, ?, ?, ?)', variantId, id, i, variant.naam, variant.niveau, variant === heel ? 1 : 0, voor);
      variant.onderdelen.forEach((o, n) => doe('INSERT INTO onderdelen (id, variant_id, volgorde, verplicht, materiaal_id) VALUES (?, ?, ?, ?, ?)', nieuwId(), variantId, n, o.verplicht ? 1 : 0, o.materiaalId));
      for (const o of variant.onderdelen) { const m = Materiaal.haal(o.materiaalId); if (m.module === 'library') require('./admin/bibliotheek').geefMee(id, m.bron.versie); }
      for (const [leerlingId, v] of gekozen) if (v === variant) doe('INSERT INTO variant_leerlingen (uitgave_id, leerling_id, variant_id) VALUES (?, ?, ?)', id, leerlingId, variantId);
    });
    noteer(ik.id, 'les klaargezet', id);
    return { id, klas: klas.naam, klasId: klas.id };
  }));
  return { uitgaven: uit, start };
}


// ==================== WIE KRIJGT WAT, EN TOT WANNEER? ====================
// Beide overzichten, van de docent en van de leerling, gebruiken deze functies.

// Welke variant heeft deze leerling? Een gekozen leerling of groep gaat voor de hele klas.
function variantVan(uitgave, leerlingId) {
  const lid = rij("SELECT sinds FROM klasleden WHERE klas_id = ? AND leerling_id = ? AND status = 'lid'", uitgave.klas_id, leerlingId);
  if (!lid) return null;
  const eigen = rij('SELECT v.* FROM variant_leerlingen l JOIN varianten v ON v.id = l.variant_id WHERE l.uitgave_id = ? AND l.leerling_id = ?', uitgave.id, leerlingId);
  if (eigen) return eigen;
  // Een nieuwe leerling krijgt de lessen die nog open waren op de dag van aanmelden
  const nogOpen = (uitgave.sluit_op ?? Infinity) > lid.sinds && (uitgave.streef_op ?? Infinity) > lid.sinds;
  return nogOpen ? rij('SELECT * FROM varianten WHERE uitgave_id = ? AND hele_klas = 1', uitgave.id) ?? null : null;
}

// De tijden voor deze leerling, met een verlenging als die er is
function tijdenVoor(uitgave, leerlingId) {
  const extra = rij('SELECT streef_op, sluit_op FROM verlengingen WHERE uitgave_id = ? AND leerling_id = ?', uitgave.id, leerlingId);
  const { streef_op: streef, sluit_op: sluit } = extra ?? uitgave;
  return { streef, sluit, verlengd: Boolean(extra), gesloten: sluit !== null && sluit <= nu() };
}

function wijzigUitgave(ik, id, body) {
  const uitgave = uitgaveVanDocent(ik, id);
  if (body.ingetrokken !== undefined) {
    doe('UPDATE uitgaven SET ingetrokken_op = ? WHERE id = ?', body.ingetrokken ? nu() : null, uitgave.id);   // het werk blijft bewaard
    noteer(ik.id, body.ingetrokken ? 'les ingetrokken' : 'les weer zichtbaar', uitgave.id);
    return { ok: true };
  }
  const start = body.start && uitgave.start_op > nu() ? naarGetal(body.start, ik.tijdzone) : uitgave.start_op;
  const { streef, sluit } = leesTijden(ik, body, start);
  doe('UPDATE uitgaven SET start_op = ?, streef_op = ?, sluit_op = ? WHERE id = ?', start, streef, sluit, uitgave.id);
  return { ok: true };
}

function verleng(ik, id, body) {
  const uitgave = uitgaveVanDocent(ik, id);
  const leerling = leerlingVanDocent(ik, body.leerlingId, uitgave.klas_id);
  if (!variantVan(uitgave, leerling.id)) throw nietGevonden();
  const { streef, sluit } = leesTijden(ik, body, uitgave.start_op);
  doe(`INSERT INTO verlengingen (uitgave_id, leerling_id, streef_op, sluit_op, gegeven_door, gemaakt) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (uitgave_id, leerling_id) DO UPDATE SET streef_op = excluded.streef_op, sluit_op = excluded.sluit_op, gegeven_door = excluded.gegeven_door, gemaakt = excluded.gemaakt`, uitgave.id, leerling.id, streef, sluit, ik.id, nu());
  noteer(ik.id, 'verlenging gegeven', leerling.id);
  return { ok: true };
}

const lokaleTijden = (uitgave, zone) => ({ start: naarLokaal(uitgave.start_op, zone), streef: naarLokaal(uitgave.streef_op, zone), sluit: naarLokaal(uitgave.sluit_op, zone) });

module.exports = { maak, bewaar, lijst, bekijk, kopieer, wis, publiceer, variantVan, tijdenVoor, wijzigUitgave, verleng, lokaleTijden, materiaalKort, lidVan };
