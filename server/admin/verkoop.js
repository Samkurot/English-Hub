'use strict';

// Beheer: van aanvraag tot contract.
//
//   aanvraag   iemand wil een pilot of een offerte
//   offerte    een aanbod met een vaste prijs. Een wijziging is een nieuwe versie.
//   contract   de afspraak. Pas als iemand met het recht "Licenties activeren" hem activeert, geeft hij toegang.
//   pilot      ook een contract, maar gratis en met een kleine groep
//
// Offerte, contract, factuur en betaling hebben elk hun eigen status. Een contract kan dus actief zijn
// terwijl de factuur nog openstaat.

const crypto = require('node:crypto');
const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nu, nietGevonden } = require('../hulp');
const { mis, weiger, veld, schoon, getal, centen, kies, email, dag, eisRevisie, blader, volgNummer, vandaag, plusDagen, toonDag, toonGeld, tel, dagenTot } = require('./basis');
const { eis, eisEen, mag, eisGrens } = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');
const { school, vestigingNaam } = require('./scholen');
const Prijzen = require('./prijzen');
const Plaatsen = require('./plaatsen');
const Functies = require('./functies');
const Instellen = require('./instellen');


// ==================== AANVRAGEN ====================

const AANVRAAGSTAND = ['nieuw', 'bezig', 'wacht', 'afgehandeld', 'afgewezen'];

// Van de openbare prijspagina. Er ontstaat alleen een aanvraag: nooit een school, account of contract.
function vraagAan(body) {
  if (schoon(body.website)) return { ok: true };   // een onzichtbaar veld dat alleen robots invullen
  const w = {
    soort: kies(body.soort, ['pilot', 'offerte', 'vraag'], 'soort aanvraag'), school: veld(body.school, 'naam van de school', { max: 80 }), plaats: veld(body.plaats, 'plaats', { max: 60 }), naam: veld(body.naam, 'je naam', { max: 80 }), email: email(body.email, 'E-mailadres', false),
    telefoon: veld(body.telefoon, 'telefoon', { max: 40, leeg: true }), leerlingen: body.leerlingen ? getal(body.leerlingen, 'Aantal leerlingen', { min: 1, max: 100000 }) : null, pakket: body.pakket ? kies(body.pakket, Functies.VOLGORDE, 'pakket') : null, bericht: veld(body.bericht, 'bericht', { max: 1500, leeg: true }),
  };
  // Twee keer op de knop geklikt? Dan bestaat precies deze aanvraag al.
  const dubbel = rij('SELECT nummer FROM aanvragen WHERE contact_email = ? AND school_naam = ? AND soort = ? AND gemaakt > ?', w.email, w.school, w.soort, nu() - 10 * 60000);
  if (dubbel) return { ok: true, nummer: dubbel.nummer };
  return { ok: true, nummer: samen(() => zetAanvraag({ ...w, bron: 'website' })).nummer };
}
function zetAanvraag(w) {
  const id = nieuwId(), nummer = volgNummer('A');
  doe(`INSERT INTO aanvragen (id, nummer, soort, school_naam, plaats, school_id, contact_naam, contact_email, contact_telefoon, leerlingen, pakket, bericht, status, volgende_actie, bron, gemaakt, gewijzigd)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'nieuw', 'Neem contact op', ?, ?, ?)`, id, nummer, w.soort, w.school, w.plaats, w.schoolId ?? null, w.naam, w.email, w.telefoon, w.leerlingen, w.pakket, w.bericht, w.bron, nu(), nu());
  return { id, nummer };
}
function maakAanvraag(ik, body) {
  eisEen(ik, ['financien', 'licenties']);
  const w = { soort: kies(body.soort, ['pilot', 'offerte', 'vraag'], 'soort'), school: veld(body.school, 'naam van de school', { max: 80 }), plaats: veld(body.plaats, 'plaats', { max: 60, leeg: true }), naam: veld(body.naam, 'contactpersoon', { max: 80 }), email: email(body.email, 'E-mailadres'), telefoon: veld(body.telefoon, 'telefoon', { max: 40, leeg: true }),
    leerlingen: body.leerlingen ? getal(body.leerlingen, 'Aantal leerlingen', { min: 1, max: 100000 }) : null, pakket: body.pakket ? kies(body.pakket, Functies.VOLGORDE, 'pakket') : null, bericht: veld(body.bericht, 'bericht', { max: 1500, leeg: true }), bron: 'beheer' };
  return samen(() => { const uit = zetAanvraag(w); leg(ik, { handeling: 'aanvraag ingevoerd', soort: 'aanvraag', id: uit.id }); return uit; });
}
// Een schoolbeheerder vraagt om meer plaatsen. Er verandert dan nog niets: wij maken eerst een voorstel.
function vraagUitbreiding(ik, body) {
  const s = school(ik, body.school, ['schoolzicht', 'gebruikers']);
  const p = rij('SELECT naam FROM user WHERE id = ?', ik.id) ?? { naam: ik.naam };
  return samen(() => {
    const uit = zetAanvraag({ soort: 'uitbreiding', school: s.naam, plaats: s.plaats, schoolId: s.id, naam: p.naam ?? ik.naam, email: '', telefoon: '', leerlingen: getal(body.extra, 'Aantal extra plaatsen', { min: 1, max: 100000 }), pakket: null, bericht: veld(body.bericht, 'toelichting', { max: 1500, leeg: true }), bron: 'schoolbeheerder' });
    leg(ik, { handeling: 'uitbreiding aangevraagd', soort: 'aanvraag', id: uit.id, school: s.id });
    return uit;
  });
}

const magAanvraag = (ik, a) => mag(ik, 'financien', a.school_id) || mag(ik, 'licenties', a.school_id);
function aanvraag(ik, id) {
  const a = rij('SELECT a.*, s.naam AS school, u.name AS behandelaar FROM aanvragen a LEFT JOIN scholen s ON s.id = a.school_id LEFT JOIN user u ON u.id = a.behandelaar_id WHERE a.id = ?', String(id ?? ''));
  if (!a || !magAanvraag(ik, a)) throw nietGevonden();
  return a;
}
function aanvragen(ik, vraag) {
  const g = eisGrens(ik, 'financien', 'licenties'), waar = [g.sql('a.school_id')], waarden = [...g.waarden];
  if (vraag.school) { waar.push('a.school_id = ?'); waarden.push(vraag.school); }
  if (vraag.status === 'open' || !vraag.status) waar.push("a.status IN ('nieuw', 'bezig', 'wacht')"); else if (vraag.status !== 'alle') { waar.push('a.status = ?'); waarden.push(vraag.status); }
  if (vraag.soort) { waar.push('a.soort = ?'); waarden.push(vraag.soort); }
  return blader(vraag, { kies: 'a.id, a.nummer, a.soort, a.school_naam AS schoolNaam, a.plaats, a.contact_naam AS contact, a.leerlingen, a.pakket, a.status, a.volgende_actie AS actie, a.vervolg_op AS vervolg, a.gemaakt, u.name AS behandelaar', van: 'aanvragen a LEFT JOIN user u ON u.id = a.behandelaar_id', waar, waarden, zoekIn: ['a.nummer', 'a.school_naam', 'a.contact_naam', 'a.plaats'], sorteer: { gemaakt: 'a.gemaakt', nummer: 'a.nummer', school: 'a.school_naam COLLATE NOCASE', vervolg: "COALESCE(a.vervolg_op, '9999')" }, standaard: 'gemaakt af' });
}
function toonAanvraag(ik, id) {
  const a = aanvraag(ik, id);
  return {
    id: a.id, nummer: a.nummer, soort: a.soort, schoolNaam: a.school_naam, plaats: a.plaats, schoolId: a.school_id, school: a.school, contact: { naam: a.contact_naam, email: a.contact_email, telefoon: a.contact_telefoon }, leerlingen: a.leerlingen, pakket: a.pakket, bericht: a.bericht, status: a.status, behandelaarId: a.behandelaar_id, behandelaar: a.behandelaar,
    actie: a.volgende_actie, vervolg: a.vervolg_op, bron: a.bron, revisie: a.revisie, gemaakt: a.gemaakt, lijken: a.school_id ? [] : require('./scholen').lijktOp({ naam: a.school_naam, plaats: a.plaats }),
    offertes: rijen('SELECT id, nummer, versie, status, bedrag FROM offertes WHERE aanvraag_id = ? ORDER BY gemaakt DESC', a.id), contracten: rijen('SELECT id, nummer, soort, status FROM contracten WHERE school_id = ? ORDER BY gemaakt DESC', a.school_id ?? ''),
    team: rijen("SELECT DISTINCT u.id, u.name AS naam FROM medewerkers m JOIN user u ON u.id = m.gebruiker_id LEFT JOIN medewerker_rechten r ON r.gebruiker_id = m.gebruiker_id WHERE m.actief = 1 AND (m.eigenaar = 1 OR r.recht IN ('financien', 'licenties')) ORDER BY u.name"),
  };
}
function wijzigAanvraag(ik, id, body) {
  const a = aanvraag(ik, id);
  eisRevisie(a, body.revisie);
  const schoolId = body.school ? school(ik, body.school, ['scholen', 'financien', 'licenties']).id : null;
  if (body.behandelaar && !rij('SELECT 1 FROM medewerkers WHERE gebruiker_id = ? AND actief = 1', String(body.behandelaar))) throw nietGevonden();
  const w = { status: kies(body.status, AANVRAAGSTAND, 'status'), behandelaar: body.behandelaar || null, actie: veld(body.actie, 'volgende actie', { max: 200, leeg: true }), vervolg: dag(body.vervolg, 'Vervolgdatum', true) };
  samen(() => {
    doe('UPDATE aanvragen SET school_id = ?, status = ?, behandelaar_id = ?, volgende_actie = ?, vervolg_op = ?, revisie = revisie + 1, gewijzigd = ? WHERE id = ?', schoolId, w.status, w.behandelaar, w.actie, w.vervolg, nu(), a.id);
    leg(ik, { handeling: 'aanvraag bijgewerkt', soort: 'aanvraag', id: a.id, school: schoolId, voor: { status: a.status, vervolg: a.vervolg_op }, na: { status: w.status, vervolg: w.vervolg } });
  });
  return { ok: true };
}


// ==================== OFFERTES ====================

const offerteStand = (o) => (o.status === 'verstuurd' && o.geldig_tot < vandaag() ? 'verlopen' : o.status === 'concept' && o.afwijking && !o.afwijking_door ? 'wacht op goedkeuring' : o.status);
function offerte(ik, id) {
  const o = rij('SELECT o.*, s.naam AS school, s.plaats AS schoolplaats FROM offertes o JOIN scholen s ON s.id = o.school_id WHERE o.id = ?', String(id ?? ''));
  if (!o || !mag(ik, 'financien', o.school_id)) throw nietGevonden();
  return o;
}
function offertes(ik, vraag) {
  const g = eisGrens(ik, 'financien'), waar = [g.sql('o.school_id'), "o.status <> 'vervangen'"], waarden = [...g.waarden];
  const filter = (sql, ...w) => { waar.push(sql); waarden.push(...w); };
  if (vraag.school) filter('o.school_id = ?', vraag.school);
  if (vraag.status === 'open') filter("(o.status = 'verstuurd' AND o.geldig_tot >= ?)", vandaag()); else if (vraag.status === 'verlopen') filter("(o.status = 'verstuurd' AND o.geldig_tot < ?)", vandaag()); else if (vraag.status) filter('o.status = ?', vraag.status);
  if (vraag.van) filter('o.start_op >= ?', vraag.van);
  if (vraag.tot) filter('o.start_op <= ?', vraag.tot);
  const uit = blader(vraag, { kies: 'o.*, s.naam AS school', van: 'offertes o JOIN scholen s ON s.id = o.school_id', waar, waarden, zoekIn: ['o.nummer', 's.naam'], som: 'o.bedrag', sorteer: { nummer: 'o.nummer', school: 's.naam COLLATE NOCASE', bedrag: 'o.bedrag', geldig: 'o.geldig_tot' }, standaard: 'nummer af' });
  return { ...uit, rijen: uit.rijen.map((o) => ({ id: o.id, nummer: o.nummer, versie: o.versie, school: o.school, schoolId: o.school_id, pakket: o.pakket_naam, plaatsen: o.plaatsen, bedrag: o.bedrag, geldig: o.geldig_tot, stand: offerteStand(o) })) };
}
function toonOfferte(ik, id) {
  const o = offerte(ik, id);
  const algemeen = Instellen.lees('algemeen'), btw = Instellen.lees('btw');
  return {
    id: o.id, nummer: o.nummer, versie: o.versie, school: { id: o.school_id, naam: o.school, plaats: o.schoolplaats }, vestiging: vestigingNaam(o.vestiging_id), vestigingId: o.vestiging_id, aanvraagId: o.aanvraag_id, contactId: o.contact_id, contact: rij('SELECT naam, functie, email FROM contactpersonen WHERE id = ?', o.contact_id ?? '') ?? null,
    pakket: { sleutel: o.pakket, naam: o.pakket_naam, functies: JSON.parse(o.functies).map((f) => ({ naam: Functies.FUNCTIES[f]?.naam ?? f, nog: Boolean(Functies.FUNCTIES[f]?.nog) })) }, gevraagd: o.gevraagd, minimum: o.minimum, plaatsen: o.plaatsen, lijstprijs: o.lijstprijs, prijs: o.prijs, bedrag: o.bedrag, afwijking: o.afwijking, goedgekeurd: Boolean(o.afwijking_door),
    start: o.start_op, eind: o.eind_op, geldig: o.geldig_tot, status: o.status, stand: offerteStand(o), akkoord: o.akkoord_op && { op: o.akkoord_op, door: o.akkoord_door }, opmerking: o.opmerking, revisie: o.revisie, gemaakt: o.gemaakt,
    afzender: { naam: Instellen.lees('huisstijl').naam, mail: algemeen.contactmail, telefoon: algemeen.contacttelefoon, adres: algemeen.contactadres }, btw: btw.bevestigd ? { procent: btw.procent, bedrag: Math.round(o.bedrag * btw.procent / 100) } : null,
    versies: rijen('SELECT id, versie, status, bedrag, gemaakt FROM offertes WHERE nummer = ? ORDER BY versie DESC', o.nummer), contract: rij('SELECT id, nummer, status FROM contracten WHERE offerte_id = ?', o.id) ?? null, magGoedkeuren: mag(ik, 'prijzen'),
  };
}

// Rekent alles op de server uit. Wat de browser over prijzen stuurt, telt alleen als "afwijkende prijs" met een reden.
function leesOfferte(ik, body) {
  const s = school(ik, body.school, ['financien']);
  eis(ik, 'financien', s.id);
  const vestigingen = rijen('SELECT id FROM vestigingen WHERE school_id = ? AND gearchiveerd_op IS NULL', s.id).map((v) => v.id);
  if (vestigingen.length > 1 && !body.vestiging) throw mis('Deze school heeft meer vestigingen. Kies één vestiging, of kies bewust “Alle vestigingen”.');
  const vestiging = body.vestiging && body.vestiging !== 'alle' ? String(body.vestiging) : null;
  if (vestiging && !vestigingen.includes(vestiging)) throw nietGevonden();
  const start = dag(body.start, 'Begin van de licentie'), eind = dag(body.eind, 'Einde van de licentie');
  if (eind <= start) throw mis('Het einde moet na het begin liggen.');
  const lijst = body.prijslijst ? Prijzen.haal(body.prijslijst) : Prijzen.geldig();
  if (lijst.status !== 'vast' || (lijst.ingang > vandaag() && lijst.ingang > start)) throw mis('Deze prijslijst geldt nog niet op de begindatum van de licentie.');
  const pakket = Prijzen.pakketUit(lijst, body.pakket);
  const som = Prijzen.bereken(pakket, getal(body.gevraagd, 'Aantal leerlingplaatsen', { min: 1, max: 100000 }));
  const eigenPrijs = schoon(String(body.eigenPrijs ?? '')) ? centen(body.eigenPrijs, 'Afwijkende prijs', { max: 1000000 }) : null;
  const eigenPlaatsen = body.onderMinimum === true ? som.gevraagd : som.plaatsen;
  const wijktAf = (eigenPrijs !== null && eigenPrijs !== pakket.prijs) || eigenPlaatsen !== som.plaatsen;
  const prijs = eigenPrijs ?? pakket.prijs;
  const geldigTot = body.geldig ? dag(body.geldig, 'Geldig tot en met') : plusDagen(vandaag(), Instellen.lees('algemeen').offerteDagen);
  if (geldigTot < vandaag()) throw mis('“Geldig tot en met” ligt in het verleden.');
  const contact = body.contact ? rij('SELECT id FROM contactpersonen WHERE id = ? AND school_id = ? AND gearchiveerd_op IS NULL', String(body.contact), s.id) : null;
  if (body.contact && !contact) throw nietGevonden();
  return { s, vestiging, lijst, pakket, start, eind, geldigTot, contact: contact?.id ?? null, gevraagd: som.gevraagd, plaatsen: eigenPlaatsen, opgehoogd: som.opgehoogd && !wijktAf, prijs, bedrag: eigenPlaatsen * prijs, afwijking: wijktAf ? veld(body.afwijking, 'reden van de afwijkende afspraak', { max: 300 }) : '', opmerking: veld(body.opmerking, 'opmerking', { max: 600, leeg: true }) };
}
const berekenOfferte = (ik, body) => { const o = leesOfferte(ik, body); return { gevraagd: o.gevraagd, minimum: o.pakket.minimum, plaatsen: o.plaatsen, opgehoogd: o.opgehoogd, prijs: o.prijs, lijstprijs: o.pakket.prijs, bedrag: o.bedrag, prijslijst: o.lijst.naam }; };
function zetOfferte(ik, body, oud = null) {
  const o = leesOfferte(ik, { ...body, ...(oud && { school: oud.school_id }) });
  const aanvraagId = oud ? oud.aanvraag_id : body.aanvraag ? aanvraag(ik, body.aanvraag).id : null;
  return samen(() => {
    const id = nieuwId(), nummer = oud?.nummer ?? volgNummer('O'), versie = (oud?.versie ?? 0) + 1;
    if (oud) doe("UPDATE offertes SET status = 'vervangen', revisie = revisie + 1 WHERE id = ?", oud.id);
    doe(`INSERT INTO offertes (id, nummer, versie, school_id, vestiging_id, aanvraag_id, contact_id, prijslijst_id, pakket, pakket_naam, functies, gevraagd, plaatsen, minimum, lijstprijs, prijs, bedrag, afwijking, afwijking_door, start_op, eind_op, geldig_tot, status, opmerking, gemaakt, gemaakt_door)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'concept', ?, ?, ?)`, id, nummer, versie, o.s.id, o.vestiging, aanvraagId, o.contact, o.lijst.id, o.pakket.sleutel, o.pakket.naam, JSON.stringify(o.pakket.functies), o.gevraagd, o.plaatsen, o.pakket.minimum, o.pakket.prijs, o.prijs, o.bedrag, o.afwijking, o.afwijking && mag(ik, 'prijzen') ? ik.id : null, o.start, o.eind, o.geldigTot, o.opmerking, nu(), ik.id);
    if (aanvraagId) doe("UPDATE aanvragen SET status = CASE WHEN status = 'nieuw' THEN 'bezig' ELSE status END, school_id = COALESCE(school_id, ?), gewijzigd = ? WHERE id = ?", o.s.id, nu(), aanvraagId);
    leg(ik, { handeling: oud ? 'nieuwe versie van offerte gemaakt' : 'offerte gemaakt', soort: 'offerte', id, school: o.s.id, voor: oud && { plaatsen: oud.plaatsen, prijs: oud.prijs, bedrag: oud.bedrag }, na: { nummer, versie, pakket: o.pakket.naam, plaatsen: o.plaatsen, prijs: o.prijs, bedrag: o.bedrag, ...(o.afwijking && { afwijking: o.afwijking }) } });
    return { id, nummer, versie };
  });
}
const maakOfferte = (ik, body) => zetOfferte(ik, body);
function nieuweVersie(ik, id, body) {
  const oud = offerte(ik, id);
  eisRevisie(oud, body.revisie);
  if (oud.status === 'vervangen' || rij('SELECT 1 FROM contracten WHERE offerte_id = ?', oud.id)) throw weiger(409, 'vast', 'Van deze offerte is al een contract gemaakt, of er is al een nieuwere versie.');
  return zetOfferte(ik, body, oud);
}
// Versturen doe je zelf, bijvoorbeeld als pdf in je eigen mail. Hier leg je vast wat er is gebeurd.
function zetOfferteStatus(ik, id, body) {
  const o = offerte(ik, id);
  eisRevisie(o, body.revisie);
  const naar = kies(body.status, ['verstuurd', 'akkoord', 'afgewezen'], 'status');
  if (offerteStand(o) === 'wacht op goedkeuring') throw weiger(409, 'goedkeuring', 'Deze afwijkende prijs is nog niet goedgekeurd. Iemand met het recht “Prijzen en pakketten” moet dat doen.');
  const mogelijk = { concept: ['verstuurd'], verstuurd: ['akkoord', 'afgewezen'] }[o.status] ?? [];
  if (!mogelijk.includes(naar)) throw weiger(409, 'status', `Een offerte met de status “${o.status}” kan niet naar “${naar}”.`);
  if (naar === 'akkoord' && o.geldig_tot < vandaag()) throw weiger(409, 'verlopen', 'Deze offerte is verlopen. Maak een nieuwe versie met een nieuwe datum.');
  const door = naar === 'akkoord' ? veld(body.door, 'wie er akkoord gaf', { max: 120 }) : '', op = naar === 'akkoord' ? dag(body.op || vandaag(), 'Datum van het akkoord') : null;
  samen(() => {
    doe('UPDATE offertes SET status = ?, akkoord_op = ?, akkoord_door = ?, revisie = revisie + 1 WHERE id = ?', naar, op, door, o.id);
    leg(ik, { handeling: { verstuurd: 'offerte als verstuurd geregistreerd', akkoord: 'akkoord op offerte geregistreerd', afgewezen: 'offerte als afgewezen geregistreerd' }[naar], soort: 'offerte', id: o.id, school: o.school_id, voor: { status: o.status }, na: { status: naar } });
  });
  return { ok: true };
}


// ==================== CONTRACTEN ====================

const KIJKRECHT = ['licenties', 'financien', 'schoolzicht', 'scholen'];
function contract(ik, id, rechten = KIJKRECHT) {
  const c = rij('SELECT c.*, s.naam AS school FROM contracten c JOIN scholen s ON s.id = c.school_id WHERE c.id = ?', String(id ?? ''));
  if (!c) throw nietGevonden();
  eisEen(ik, rechten, c.school_id, c.vestiging_id);
  return c;
}
const contractStand = (c) => (c.status !== 'actief' ? c.status : c.eind_op < vandaag() ? 'afgelopen' : c.start_op > vandaag() ? 'begint later' : 'actief');
const meerwerk = (id) => rij("SELECT COALESCE(SUM(bedrag), 0) AS n FROM contractwijzigingen WHERE contract_id = ? AND status = 'uitgevoerd'", id).n;
const waarde = (c) => c.bedrag + meerwerk(c.id);
// De gevolgen van een wijziging voor het bedrag tonen we ook aan de schoolbeheerder. Het is de eigen school.
const WAARDE = "c.bedrag + (SELECT COALESCE(SUM(w.bedrag), 0) FROM contractwijzigingen w WHERE w.contract_id = c.id AND w.status = 'uitgevoerd')";
function contracten(ik, vraag) {
  const g = eisGrens(ik, ...KIJKRECHT), waar = [g.sql('c.school_id', 'c.vestiging_id')], waarden = [...g.waarden], d = vandaag();
  const filter = (sql, ...w) => { waar.push(sql); waarden.push(...w); };
  if (vraag.school) filter('c.school_id = ?', vraag.school);
  if (vraag.soort) filter('c.soort = ?', vraag.soort);
  if (vraag.pakket) filter('c.pakket = ?', vraag.pakket);
  if (['7', '30', '60'].includes(vraag.aflopend)) filter("c.status = 'actief' AND c.eind_op BETWEEN ? AND ? AND NOT EXISTS (SELECT 1 FROM contracten v WHERE v.vorige_id = c.id AND v.status IN ('goedgekeurd', 'actief'))", d, plusDagen(d, Number(vraag.aflopend)));
  else if (vraag.stand === 'actief') filter("c.status = 'actief' AND c.start_op <= ? AND c.eind_op >= ?", d, d);
  else if (vraag.stand === 'afgelopen') filter("(c.status = 'beeindigd' OR (c.status = 'actief' AND c.eind_op < ?))", d);
  else if (vraag.stand === 'goedgekeurd') filter("c.status = 'goedgekeurd'");
  else if (vraag.stand === 'afgesloten') filter("c.soort = 'betaald' AND c.status IN ('goedgekeurd', 'actief', 'beeindigd')");
  // Weinig plaatsen vrij: de grens staat bij Instellingen
  if (vraag.weinig) filter("c.status = 'actief' AND c.start_op <= ? AND c.eind_op >= ? AND c.plaatsen - (SELECT COUNT(*) FROM plaatsen x WHERE x.contract_id = c.id AND x.vrij_op IS NULL) <= ?", d, d, Instellen.lees('algemeen').plaatsenGrens);
  if (vraag.van) filter('c.start_op >= ?', vraag.van);
  if (vraag.tot) filter('c.start_op <= ?', vraag.tot);
  const uit = blader(vraag, { kies: 'c.*, s.naam AS school', van: 'contracten c JOIN scholen s ON s.id = c.school_id', waar, waarden, zoekIn: ['c.nummer', 's.naam'], som: WAARDE, sorteer: { nummer: 'c.nummer', school: 's.naam COLLATE NOCASE', eind: 'c.eind_op', start: 'c.start_op' }, standaard: 'eind' });
  return { ...uit, rijen: uit.rijen.map((c) => ({ id: c.id, nummer: c.nummer, soort: c.soort, school: c.school, schoolId: c.school_id, vestiging: vestigingNaam(c.vestiging_id), pakket: c.pakket_naam, plaatsen: c.plaatsen, bezet: Plaatsen.bezet(c.id), start: c.start_op, eind: c.eind_op, dagen: dagenTot(c.eind_op), stand: contractStand(c), bedrag: waarde(c) })) };
}
function toonContract(ik, id) {
  const c = contract(ik, id), bezet = Plaatsen.bezet(c.id);
  const geld = mag(ik, 'financien', c.school_id) || mag(ik, 'licenties', c.school_id) || mag(ik, 'schoolzicht', c.school_id);
  return {
    id: c.id, nummer: c.nummer, soort: c.soort, status: c.status, stand: contractStand(c), revisie: c.revisie, school: { id: c.school_id, naam: c.school }, vestiging: vestigingNaam(c.vestiging_id), pakket: { sleutel: c.pakket, naam: c.pakket_naam, functies: JSON.parse(c.functies).map((f) => Functies.FUNCTIES[f]?.naam ?? f) },
    plaatsen: { ingekocht: c.plaatsen, bezet, vrij: Math.max(0, c.plaatsen - bezet), wachtend: Plaatsen.zonderPlaats(c).length }, start: c.start_op, eind: c.eind_op, dagen: dagenTot(c.eind_op), groep: c.groep, evaluatie: c.evaluatie_op, ...(geld && { prijs: c.prijs, bedrag: c.bedrag, waarde: waarde(c) }),
    geactiveerd: c.geactiveerd_op && { op: c.geactiveerd_op, door: rij('SELECT name FROM user WHERE id = ?', c.geactiveerd_door ?? '')?.name ?? 'onbekend' },
    offerte: c.offerte_id && mag(ik, 'financien', c.school_id) ? rij('SELECT id, nummer, versie FROM offertes WHERE id = ?', c.offerte_id) : null, vorige: c.vorige_id ? rij('SELECT id, nummer, soort FROM contracten WHERE id = ?', c.vorige_id) : null, volgende: rij('SELECT id, nummer, soort, status FROM contracten WHERE vorige_id = ? ORDER BY gemaakt DESC', c.id) ?? null,
    wijzigingen: rijen('SELECT w.id, w.soort, w.gegevens, w.ingang, w.bedrag, w.status, w.melding, w.reden, w.gemaakt, u.name AS door FROM contractwijzigingen w LEFT JOIN user u ON u.id = w.gemaakt_door WHERE w.contract_id = ? ORDER BY w.gemaakt DESC', c.id).map((w) => ({ ...w, tekst: noemWijziging(w), gegevens: undefined, ...(!geld && { bedrag: undefined }) })),
    facturen: mag(ik, 'financien', c.school_id) ? require('./geld').vanContract(c.id) : null,
    mag: { licenties: mag(ik, 'licenties', c.school_id), financien: mag(ik, 'financien', c.school_id), plaatsen: mag(ik, 'gebruikers', c.school_id, c.vestiging_id) || mag(ik, 'licenties', c.school_id), uitbreiding: mag(ik, 'schoolzicht', c.school_id) },
  };
}
const noemWijziging = (w) => { const g = JSON.parse(w.gegevens); return { uitbreiding: `${tel(g.extra ?? 0, 'plaats', 'plaatsen')} erbij`, vermindering: `terug naar ${tel(g.plaatsen ?? 0, 'plaats', 'plaatsen')}`, pakket: `overgang naar ${g.naam}`, einde: `stopt op ${toonDag(g.eind)}` }[w.soort]; };

// Wie heeft een plaats? Alleen voor wie de leerlingen van deze school mag regelen.
function plaatsenVan(ik, id, vraag) {
  const c = contract(ik, id, ['gebruikers', 'licenties']);
  return blader(vraag, { kies: 'u.id, u.name AS naam, u.username AS gebruikersnaam, x.sinds, (SELECT GROUP_CONCAT(k.naam, \', \') FROM klasleden l JOIN klassen k ON k.id = l.klas_id WHERE l.leerling_id = u.id AND l.status = \'lid\' AND k.gearchiveerd_op IS NULL) AS klassen', van: 'plaatsen x JOIN user u ON u.id = x.leerling_id', waar: ['x.contract_id = ?', 'x.vrij_op IS NULL'], waarden: [c.id], zoekIn: ['u.name', 'u.username', 'u.id'], sorteer: { naam: 'u.name COLLATE NOCASE', sinds: 'x.sinds' }, standaard: 'naam' });
}

function zetContract(ik, w) {
  const id = nieuwId(), nummer = volgNummer(w.soort === 'pilot' ? 'P' : 'C');
  doe(`INSERT INTO contracten (id, nummer, soort, school_id, vestiging_id, offerte_id, vorige_id, pakket, pakket_naam, functies, plaatsen, prijs, bedrag, start_op, eind_op, status, groep, evaluatie_op, gemaakt, gemaakt_door)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'goedgekeurd', ?, ?, ?, ?)`, id, nummer, w.soort, w.school, w.vestiging, w.offerte ?? null, w.vorige ?? null, w.pakket, w.pakketNaam, w.functies, w.plaatsen, w.prijs, w.prijs * w.plaatsen, w.start, w.eind, w.groep ?? '', w.evaluatie ?? null, nu(), ik.id);
  return { id, nummer };
}
// Een pilot: gratis, met een begin, een einde en een afgesproken groep
function maakPilot(ik, body) {
  const s = school(ik, body.school, ['financien', 'licenties']);
  eisEen(ik, ['financien', 'licenties'], s.id);
  const vestigingen = rijen('SELECT id FROM vestigingen WHERE school_id = ? AND gearchiveerd_op IS NULL', s.id).map((v) => v.id);
  if (vestigingen.length > 1 && !body.vestiging) throw mis('Deze school heeft meer vestigingen. Kies er één, of kies bewust “Alle vestigingen”.');
  const vestiging = body.vestiging && body.vestiging !== 'alle' ? String(body.vestiging) : null;
  if (vestiging && !vestigingen.includes(vestiging)) throw nietGevonden();
  const start = dag(body.start, 'Startdatum'), eind = dag(body.eind, 'Einddatum'), evaluatie = dag(body.evaluatie, 'Evaluatiemoment', true);
  if (eind <= start) throw mis('De einddatum moet na de startdatum liggen.');
  if (evaluatie && (evaluatie < start || evaluatie > plusDagen(eind, 60))) throw mis('Het evaluatiemoment moet tijdens de pilot liggen, of kort daarna.');
  const pakket = Prijzen.pakketUit(Prijzen.geldig(), body.pakket);
  const w = { soort: 'pilot', school: s.id, vestiging, pakket: pakket.sleutel, pakketNaam: pakket.naam, functies: JSON.stringify(pakket.functies), plaatsen: getal(body.plaatsen, 'Aantal leerlingen', { min: 1, max: 5000 }), prijs: 0, start, eind, groep: veld(body.groep, 'groep', { max: 120, leeg: true }), evaluatie };
  const aanvraagId = body.aanvraag ? aanvraag(ik, body.aanvraag).id : null;
  return samen(() => {
    const uit = zetContract(ik, w);
    if (aanvraagId) doe("UPDATE aanvragen SET school_id = COALESCE(school_id, ?), status = 'bezig', volgende_actie = 'Activeer de pilot', gewijzigd = ? WHERE id = ?", s.id, nu(), aanvraagId);
    leg(ik, { handeling: 'pilot voorbereid', soort: 'contract', id: uit.id, school: s.id, na: { nummer: uit.nummer, plaatsen: w.plaatsen, pakket: w.pakketNaam, start, eind } });
    return uit;
  });
}
// Van een offerte met akkoord wordt een contract gemaakt. Dat geeft nog geen toegang.
function maakContract(ik, offerteId) {
  const o = offerte(ik, offerteId);
  if (o.status !== 'akkoord') throw weiger(409, 'status', 'Een contract kan pas als de school akkoord is met de offerte.');
  const al = rij('SELECT id, nummer FROM contracten WHERE offerte_id = ?', o.id);
  if (al) return al;
  const vorige = rij("SELECT id FROM contracten WHERE school_id = ? AND status = 'actief' AND (vestiging_id IS ? OR vestiging_id IS NULL OR ? IS NULL) ORDER BY soort = 'pilot' DESC, eind_op DESC", o.school_id, o.vestiging_id, o.vestiging_id);
  return samen(() => {
    const uit = zetContract(ik, { soort: 'betaald', school: o.school_id, vestiging: o.vestiging_id, offerte: o.id, vorige: vorige?.id, pakket: o.pakket, pakketNaam: o.pakket_naam, functies: o.functies, plaatsen: o.plaatsen, prijs: o.prijs, start: o.start_op, eind: o.eind_op });
    if (o.aanvraag_id) doe("UPDATE aanvragen SET volgende_actie = 'Activeer het contract', gewijzigd = ? WHERE id = ?", nu(), o.aanvraag_id);
    leg(ik, { handeling: 'contract gemaakt van offerte', soort: 'contract', id: uit.id, school: o.school_id, na: { nummer: uit.nummer, offerte: `${o.nummer} versie ${o.versie}`, plaatsen: o.plaatsen, prijs: o.prijs, bedrag: o.bedrag } });
    return uit;
  });
}


// ==================== EEN CONTRACT WIJZIGEN ====================

// Voert een geplande wijziging uit. Kan het niet, dan verandert er niets en komt er een melding op het overzicht.
function pasToe(w) {
  const c = rij('SELECT * FROM contracten WHERE id = ?', w.contract_id), g = JSON.parse(w.gegevens);
  const vast = (melding) => doe("UPDATE contractwijzigingen SET status = 'vastgelopen', melding = ? WHERE id = ?", melding, w.id);
  if (c.status !== 'actief' && c.status !== 'goedgekeurd') return vast('Het contract is al gestopt.');
  if (w.soort === 'uitbreiding') doe('UPDATE contracten SET plaatsen = plaatsen + ?, revisie = revisie + 1 WHERE id = ?', g.extra, c.id);
  if (w.soort === 'vermindering') { const bezet = Plaatsen.bezet(c.id); if (bezet > g.plaatsen) return vast(`Er zijn ${bezet} plaatsen bezet, en er mogen er nog ${g.plaatsen} zijn. Maak eerst ${bezet - g.plaatsen} plaatsen vrij.`); doe('UPDATE contracten SET plaatsen = ?, revisie = revisie + 1 WHERE id = ?', g.plaatsen, c.id); }
  if (w.soort === 'pakket') doe('UPDATE contracten SET pakket = ?, pakket_naam = ?, functies = ?, prijs = ?, revisie = revisie + 1 WHERE id = ?', g.pakket, g.naam, JSON.stringify(g.functies), g.prijs, c.id);
  if (w.soort === 'einde') doe("UPDATE contracten SET eind_op = ?, status = CASE WHEN ? < ? THEN 'beeindigd' ELSE status END, revisie = revisie + 1 WHERE id = ?", g.eind, g.eind, vandaag(), c.id);
  doe("UPDATE contractwijzigingen SET status = 'uitgevoerd', uitgevoerd_op = ? WHERE id = ?", nu(), w.id);
}
// Kijkt of er een wijziging of les op vandaag wacht. De server doet dit bij het starten, elk uur en bij elke aanvraag van het beheer.
function werkBij() {
  const klaar = rijen("SELECT w.* FROM contractwijzigingen w WHERE w.status = 'gepland' AND w.ingang <= ? ORDER BY w.ingang, w.gemaakt", vandaag());
  if (klaar.length) samen(() => { for (const w of klaar) { pasToe(w); const na = rij('SELECT status FROM contractwijzigingen WHERE id = ?', w.id).status; leg(null, { handeling: 'geplande contractwijziging', soort: 'contract', id: w.contract_id, school: rij('SELECT school_id FROM contracten WHERE id = ?', w.contract_id).school_id, reden: w.reden, resultaat: na === 'uitgevoerd' ? 'gelukt' : 'mislukt', na: { soort: w.soort, status: na } }); } });
  return klaar.length;
}

// Welke klaargezette lessen gebruiken iets dat straks niet meer in het pakket zit?
function geraakteLessen(schoolId, weg) {
  const modules = Object.entries(Functies.VAN_MODULE).filter(([, f]) => weg.includes(f)).map(([m]) => m);
  return rij(`SELECT COUNT(DISTINCT u.id) AS n FROM uitgaven u JOIN klassen k ON k.id = u.klas_id JOIN varianten v ON v.uitgave_id = u.id JOIN onderdelen o ON o.variant_id = v.id JOIN materiaal m ON m.id = o.materiaal_id
    WHERE k.school_id = ? AND k.gearchiveerd_op IS NULL AND u.ingetrokken_op IS NULL AND (m.module IN (SELECT value FROM json_each(?)) OR (u.toets = 1 AND ? = 1))`, schoolId, JSON.stringify(modules), weg.includes('toetsen') ? 1 : 0).n;
}
function leesWijziging(ik, c, { soort, extra, plaatsen, pakket, eind, ingang, bedrag }) {
  kies(soort, ['uitbreiding', 'vermindering', 'pakket', 'einde'], 'soort wijziging');
  const op = soort === 'einde' ? vandaag() : dag(ingang || vandaag(), 'Ingangsdatum');
  if (op < vandaag() || op > c.eind_op) throw mis('De ingangsdatum moet tussen vandaag en het einde van het contract liggen.');
  const bezet = Plaatsen.bezet(c.id), wanneer = op === vandaag() ? 'meteen' : `op ${toonDag(op)}`;
  let g, voorstel = 0, gevolgen, kan = true, waarom = '';
  if (soort === 'uitbreiding') {
    g = { extra: getal(extra, 'Aantal extra plaatsen', { min: 1, max: 100000 }) };
    voorstel = g.extra * c.prijs;
    gevolgen = [`Het contract gaat ${wanneer} van ${c.plaatsen} naar ${c.plaatsen + g.extra} plaatsen.`, `De prijs per plaats blijft ${toonGeld(c.prijs)}, zoals in het contract is afgesproken.`];
  }
  if (soort === 'vermindering') {
    g = { plaatsen: getal(plaatsen, 'Nieuw aantal plaatsen', { min: 1, max: 100000 }) };
    gevolgen = [`Het contract gaat ${wanneer} van ${c.plaatsen} naar ${g.plaatsen} plaatsen.`, `Nu zijn er ${bezet} plaatsen bezet.`];
    if (g.plaatsen >= c.plaatsen) { kan = false; waarom = 'Kies minder plaatsen dan nu.'; }
    if (bezet > g.plaatsen) { kan = false; waarom = `Er zijn ${bezet - g.plaatsen} leerlingen te veel. Geef eerst hun plaats vrij, bij “Plaatsen”.`; gevolgen.push(`${tel(bezet - g.plaatsen, 'leerling past', 'leerlingen passen')} straks niet meer.`); }
  }
  if (soort === 'pakket') {
    const p = Prijzen.pakketUit(Prijzen.geldig(op), pakket);
    g = { pakket: p.sleutel, naam: p.naam, functies: p.functies, prijs: p.prijs };
    voorstel = (p.prijs - c.prijs) * c.plaatsen;
    const oud = JSON.parse(c.functies), weg = oud.filter((f) => !p.functies.includes(f)), erbij = p.functies.filter((f) => !oud.includes(f)), lessen = geraakteLessen(c.school_id, weg);
    gevolgen = [`Het pakket gaat ${wanneer} van ${c.pakket_naam} naar ${p.naam}.`, ...(erbij.length ? [`Erbij: ${erbij.map((f) => Functies.FUNCTIES[f].naam).join(', ')}.`] : []), ...(weg.length ? [`Vervalt: ${weg.map((f) => Functies.FUNCTIES[f]?.naam ?? f).join(', ')}.`, `${tel(lessen, 'klaargezette les gebruikt', 'klaargezette lessen gebruiken')} iets dat vervalt. Leerlingen die al bezig zijn, kunnen die les afmaken.`] : []), ...(p.functies.some((f) => Functies.FUNCTIES[f]?.ai) && !rij('SELECT 1 FROM limieten WHERE school_id = ?', c.school_id) ? ['AI-functies werken pas als je voor deze school ook een limiet instelt.'] : [])];
    if (p.sleutel === c.pakket) { kan = false; waarom = 'Dit is al het pakket van deze school.'; }
  }
  if (soort === 'einde') {
    const e = dag(eind, 'Einddatum');
    g = { eind: e };
    gevolgen = [`Het contract stopt na ${toonDag(e)}${e === c.eind_op ? ', de afgesproken einddatum' : ''}.`, 'Accounts, klassen en schoolwerk blijven bestaan. Er wordt niets verwijderd.', 'Na die dag kunnen leerlingen oud werk bekijken en afmaken, maar niets nieuws beginnen.', 'Er gaat geen factuur uit en er wordt niets terugbetaald. Dat regel je zelf.'];
    if (e > c.eind_op || e < c.start_op) { kan = false; waarom = 'Kies een datum binnen het contract. Langer doorgaan doe je met een verlenging.'; }
  }
  const geld = ['uitbreiding', 'pakket'].includes(soort);
  const afgesproken = geld && schoon(String(bedrag ?? '')) ? centen(bedrag, 'Afgesproken bedrag', { min: -100000000 }) : voorstel;
  if (geld) gevolgen.push(`Bedrag van deze wijziging: ${toonGeld(afgesproken)} exclusief btw${afgesproken === voorstel ? '' : `. Volgens de prijs zou het ${toonGeld(voorstel)} zijn`}.`);
  return { g, op, bedrag: afgesproken, afwijkend: afgesproken !== voorstel, gevolgen, kan, waarom, bezet };
}

const contractactie = (titel, knop, kijken, uitvoer, recht = 'licenties', extra = {}) => ({
  ...extra,
  kijk(ik, gegevens) { const c = contract(ik, gegevens.contract); eis(ik, recht, c.school_id); return { titel, knop, school: { id: c.school_id, naam: c.school }, object: { soort: 'contract', id: c.id, naam: c.nummer }, ...kijken(c, ik, gegevens) }; },
  doe(ik, gegevens, reden) { return uitvoer(rij('SELECT * FROM contracten WHERE id = ?', gegevens.contract), ik, gegevens, reden); },
});
voegToe({
  'contract-activeren': contractactie('Contract activeren', 'Activeer', (c) => {
    const s = rij('SELECT aanbod FROM scholen WHERE id = ?', c.school_id), vorige = c.vorige_id && rij('SELECT * FROM contracten WHERE id = ?', c.vorige_id);
    const mee = vorige ? Plaatsen.bezet(vorige.id) : 0, wacht = Plaatsen.zonderPlaats(c).length, pilot = c.soort === 'pilot';
    return {
      titel: pilot ? 'Pilot starten' : 'Contract activeren', knop: pilot ? 'Start de pilot' : 'Activeer het contract',
      gevolgen: [`${c.pakket_naam} voor ${tel(c.plaatsen, 'leerlingplaats', 'leerlingplaatsen')}, van ${toonDag(c.start_op)} tot en met ${toonDag(c.eind_op)}.`, c.vestiging_id ? `Geldt alleen voor de vestiging ${vestigingNaam(c.vestiging_id)}.` : 'Geldt voor deze ene school. Andere scholen van hetzelfde bestuur krijgen geen toegang.',
        ...(vorige ? [`${tel(mee, 'leerlingplaats gaat', 'leerlingplaatsen gaan')} mee van ${vorige.nummer}. Accounts, klassen en voortgang blijven precies hetzelfde.`, ...(vorige.status === 'actief' && c.start_op <= vandaag() ? [`${vorige.nummer} stopt vandaag.`] : [])] : []), `Leerlingen die al in een klas zitten, krijgen een plaats: ${Math.min(wacht, c.plaatsen)} van ${wacht}.`,
        ...(s.aanbod === 'gratis' ? ['De school gaat over van het gratis aanbod naar dit contract.'] : []), pilot ? 'De pilot kost € 0,00. Er komt na afloop geen factuur.' : `Prijs: ${toonGeld(c.bedrag)} per jaar, exclusief btw. Een factuur registreer je apart.`],
      aantallen: [['Ingekochte plaatsen', c.plaatsen], ['Leerlingen die een plaats krijgen', Math.min(wacht, c.plaatsen)], ['Leerlingen zonder plaats', Math.max(0, wacht - c.plaatsen)]], herstel: 'Je kunt een contract daarna alleen nog beëindigen. Accounts en werk blijven altijd bewaard.',
      kan: c.status === 'goedgekeurd' && c.eind_op >= vandaag() && mee <= c.plaatsen, waarom: c.status !== 'goedgekeurd' ? 'Dit contract is al geactiveerd of gestopt.' : mee > c.plaatsen ? `Er zijn ${mee} leerlingen met een plaats, en dit contract heeft er ${c.plaatsen}. Geef eerst plaatsen vrij.` : 'De einddatum is al voorbij.',
    };
  }, (c, ik) => {
    const vorige = c.vorige_id && rij('SELECT * FROM contracten WHERE id = ?', c.vorige_id);
    doe("UPDATE contracten SET status = 'actief', geactiveerd_op = ?, geactiveerd_door = ?, revisie = revisie + 1 WHERE id = ?", nu(), ik.id, c.id);
    doe("UPDATE scholen SET aanbod = 'contract' WHERE id = ?", c.school_id);
    const mee = vorige ? Plaatsen.neemOver(vorige.id, c) : 0;
    if (vorige?.status === 'actief' && c.start_op <= vandaag()) doe("UPDATE contracten SET status = 'beeindigd', eind_op = MIN(eind_op, ?), revisie = revisie + 1 WHERE id = ?", vandaag(), vorige.id);
    const gevuld = Plaatsen.vul(c);
    doe("UPDATE aanvragen SET status = 'afgehandeld', volgende_actie = '', gewijzigd = ? WHERE school_id = ? AND status IN ('nieuw', 'bezig', 'wacht') AND soort = ?", nu(), c.school_id, c.soort === 'pilot' ? 'pilot' : 'offerte');
    return { voor: { status: c.status }, na: { status: 'actief', overgenomen: mee, toegewezen: gevuld.gegeven }, uit: { ok: true, overgenomen: mee, ...gevuld } };
  }),
  'contract-annuleren': contractactie('Contract annuleren', 'Annuleer', (c) => ({ gevolgen: ['Dit contract gaat niet door. Er was nog geen toegang.'], herstel: 'Nee, maar je kunt een nieuw contract maken.', kan: c.status === 'goedgekeurd', waarom: 'Dit contract is al actief. Beëindig het op een datum.' }), (c) => { doe("UPDATE contracten SET status = 'geannuleerd', offerte_id = NULL, revisie = revisie + 1 WHERE id = ?", c.id); return { voor: { status: c.status }, na: { status: 'geannuleerd' } }; }),
  'contract-wijzigen': contractactie('Contract wijzigen', 'Leg de wijziging vast', (c, ik, gegevens) => {
    const w = leesWijziging(ik, c, gegevens), open = c.status === 'actief';
    return { titel: { uitbreiding: 'Contract uitbreiden', vermindering: 'Minder plaatsen', pakket: 'Ander pakket', einde: 'Contract beëindigen' }[gegevens.soort], knop: w.op > vandaag() ? 'Plan de wijziging in' : 'Voer de wijziging uit', gevolgen: [...w.gevolgen, 'Eerdere offertes, facturen en betalingen veranderen niet.'], aantallen: [['Ingekochte plaatsen nu', c.plaatsen], ['Bezette plaatsen', w.bezet]], herstel: w.op > vandaag() ? 'Ja, tot de ingangsdatum kun je de wijziging annuleren.' : 'Met een nieuwe wijziging.',
      kan: open && w.kan && (!w.afwijkend || mag(ik, 'prijzen')), waarom: !open ? 'Dit kan alleen bij een actief contract.' : w.kan ? 'Je hebt geen recht om een afwijkend bedrag af te spreken.' : w.waarom };
  }, (c, ik, gegevens, reden) => {
    const w = leesWijziging(ik, c, gegevens), id = nieuwId();
    doe("INSERT INTO contractwijzigingen (id, contract_id, soort, gegevens, ingang, bedrag, status, reden, gemaakt, gemaakt_door) VALUES (?, ?, ?, ?, ?, ?, 'gepland', ?, ?, ?)", id, c.id, gegevens.soort, JSON.stringify(w.g), w.op, w.bedrag, reden, nu(), ik.id);
    if (w.op <= vandaag()) pasToe(rij('SELECT * FROM contractwijzigingen WHERE id = ?', id));
    return { voor: { plaatsen: c.plaatsen, pakket: c.pakket_naam, eind: c.eind_op }, na: { soort: gegevens.soort, ingang: w.op, bedrag: w.bedrag, plaatsen: w.g.plaatsen ?? (w.g.extra ? c.plaatsen + w.g.extra : c.plaatsen), pakket: w.g.naam ?? c.pakket_naam, eind: w.g.eind ?? c.eind_op } };
  }),
  'wijziging-annuleren': contractactie('Geplande wijziging annuleren', 'Annuleer de wijziging', (c, ik, { wijziging }) => { const w = rij('SELECT * FROM contractwijzigingen WHERE id = ? AND contract_id = ?', String(wijziging ?? ''), c.id); if (!w) throw nietGevonden(); return { gevolgen: [`Deze wijziging gaat niet door: ${noemWijziging(w)}.`], herstel: 'Je kunt de wijziging opnieuw inplannen.', kan: ['gepland', 'vastgelopen'].includes(w.status), waarom: 'Deze wijziging is al uitgevoerd of geannuleerd.' }; },
    (c, ik, { wijziging }) => { doe("UPDATE contractwijzigingen SET status = 'geannuleerd' WHERE id = ?", wijziging); return { na: { wijziging: 'geannuleerd' } }; }),
  // Een verlenging is een nieuw contract dat aansluit op het oude. De oude afspraak verandert niet.
  'contract-verlengen': contractactie('Verlenging vastleggen', 'Leg de verlenging vast', (c, ik, { eind, plaatsen, pakket }) => {
    const start = plusDagen(c.eind_op, 1), e = dag(eind, 'Nieuwe einddatum'), p = Prijzen.pakketUit(Prijzen.geldig(start > vandaag() ? start : vandaag()), pakket ?? c.pakket), som = Prijzen.bereken(p, getal(plaatsen, 'Aantal plaatsen', { min: 1, max: 100000 }));
    const al = rij("SELECT nummer FROM contracten WHERE vorige_id = ? AND status IN ('goedgekeurd', 'actief')", c.id);
    return { gevolgen: [`Er komt een nieuw contract van ${toonDag(start)} tot en met ${toonDag(e)}.`, `${p.naam} voor ${som.plaatsen} plaatsen${som.opgehoogd ? ` (het minimum is ${som.minimum})` : ''}, ${toonGeld(som.prijs)} per plaats. Samen ${toonGeld(som.bedrag)} per jaar, exclusief btw.`, `De prijs komt uit de prijslijst die op ${toonDag(start)} geldt.`, 'Het nieuwe contract geeft pas toegang nadat je het activeert. Leerlingen houden dan hun plaats.'], aantallen: [['Bezette plaatsen nu', Plaatsen.bezet(c.id)], ['Plaatsen in de verlenging', som.plaatsen]], herstel: 'Ja, tot je het nieuwe contract activeert.', alternatieven: ['Maak eerst een offerte als de school nog moet tekenen.'], kan: ['actief', 'beeindigd'].includes(c.status) && e > start && !al, waarom: al ? `Er is al een vervolg: ${al.nummer}.` : 'De nieuwe einddatum moet na de start liggen, en het contract moet actief zijn.' };
  }, (c, ik, { eind, plaatsen, pakket }) => {
    const start = plusDagen(c.eind_op, 1), p = Prijzen.pakketUit(Prijzen.geldig(start > vandaag() ? start : vandaag()), pakket ?? c.pakket), som = Prijzen.bereken(p, Number(plaatsen));
    const uit = zetContract(ik, { soort: 'betaald', school: c.school_id, vestiging: c.vestiging_id, vorige: c.id, pakket: p.sleutel, pakketNaam: p.naam, functies: JSON.stringify(p.functies), plaatsen: som.plaatsen, prijs: p.prijs, start, eind });
    return { na: { nummer: uit.nummer, plaatsen: som.plaatsen, bedrag: som.bedrag }, uit };
  }),
  'plaatsen-vullen': contractactie('Plaatsen toewijzen', 'Wijs de plaatsen toe', (c, ik) => { const wacht = Plaatsen.zonderPlaats(c).length, vrij = c.plaatsen - Plaatsen.bezet(c.id); return { gevolgen: [`${Math.min(wacht, vrij)} van de ${wacht} leerlingen in een klas krijgen nu een plaats.`], aantallen: [['Vrije plaatsen', vrij], ['Leerlingen zonder plaats', wacht]], herstel: 'Ja, je kunt een plaats weer vrijgeven.', kan: c.status === 'actief' && wacht > 0 && vrij > 0, waarom: 'Er zijn geen vrije plaatsen, of iedereen heeft er al een.' }; }, (c) => { const uit = Plaatsen.vul(c); return { na: uit, uit }; }),
  'plaatsen-vrijgeven': {
    kijk(ik, { contract: id, leerlingen = [] }) {
      const c = contract(ik, id, ['licenties', 'gebruikers']);
      const wie = [...new Set(leerlingen.map(String))].filter((l) => Plaatsen.heeft(c.id, l));
      return { titel: 'Leerlingplaatsen vrijgeven', knop: `Geef ${tel(wie.length, 'plaats', 'plaatsen')} vrij`, school: { id: c.school_id, naam: c.school }, object: { soort: 'contract', id: c.id, naam: c.nummer }, gevolgen: ['Deze leerlingen kunnen niets nieuws meer beginnen. Wat al begonnen is, kunnen ze afmaken.', 'Hun account, klas en werk blijven bewaard.'], aantallen: [['Leerlingen', wie.length]], herstel: 'Ja, zolang er een plaats vrij is.', kan: wie.length > 0, waarom: 'Kies minstens één leerling met een plaats.' };
    },
    doe(ik, { contract: id, leerlingen }) { const n = [...new Set(leerlingen.map(String))].reduce((som, l) => som + Plaatsen.geefVrij(id, l), 0); return { na: { vrijgegeven: n } }; },
  },
  'offerte-goedkeuren': {
    kijk(ik, { offerte: id }) { eis(ik, 'prijzen'); const o = rij('SELECT o.*, s.naam AS school FROM offertes o JOIN scholen s ON s.id = o.school_id WHERE o.id = ?', String(id ?? '')); if (!o) throw nietGevonden(); return { titel: 'Afwijkende prijs goedkeuren', knop: 'Keur goed', school: { id: o.school_id, naam: o.school }, object: { soort: 'offerte', id: o.id, naam: `${o.nummer} versie ${o.versie}` }, gevolgen: [`Afgesproken prijs: ${toonGeld(o.prijs)} per plaats. De lijstprijs is ${toonGeld(o.lijstprijs)}.`, `${o.plaatsen} plaatsen, samen ${toonGeld(o.bedrag)} exclusief btw. Het minimum is ${o.minimum}.`, `Reden: ${o.afwijking}`], herstel: 'Maak een nieuwe versie van de offerte.', kan: Boolean(o.afwijking) && !o.afwijking_door && o.status === 'concept', waarom: 'Deze offerte wacht niet op goedkeuring.' }; },
    doe(ik, { offerte: id }) { doe('UPDATE offertes SET afwijking_door = ?, revisie = revisie + 1 WHERE id = ?', ik.id, id); return { na: { goedgekeurd: true } }; },
  },
});

module.exports = { vraagAan, maakAanvraag, vraagUitbreiding, aanvragen, toonAanvraag, wijzigAanvraag, offertes, toonOfferte, berekenOfferte, maakOfferte, nieuweVersie, zetOfferteStatus, contracten, toonContract, plaatsenVan, maakPilot, maakContract, werkBij, contractStand, waarde, meerwerk, offerteStand, crypto };
