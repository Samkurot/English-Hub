'use strict';

// Docentenbibliotheek, beheer: gratis en betaald, prijzen, bestellingen, abonnementen, cijfers en instellingen.
//
// Alles hier vraagt het recht "winkel". Dat heeft de eigenaar, en verder alleen wie het van de eigenaar kreeg.
// Een geheime toegangslink komt hier nooit in beeld. Je kunt alleen een nieuwe laten sturen naar het adres van de bestelling.

const { rij, rijen, doe } = require('../database');
const { nietGevonden, nu } = require('../hulp');
const { proef } = require('../instellingen');
const { mis, weiger, veld, kies, centen, getal, dag, vandaag, plusDagen, beginVan, eindVan, dagVan, toonDag, tel, blader } = require('../admin/basis');
const Rechten = require('../admin/rechten');
const { leg } = require('../admin/logboek');
const { voegToe } = require('../admin/handelingen');
const Bibliotheek = require('../admin/bibliotheek');
const Instel = require('./instel');
const Pakket = require('./pakket');
const Openbaar = require('./openbaar');
const C = require('./catalogus');
const D = require('./downloads');
const T = require('./toegang');
const Post = require('./post');
const Betalen = require('./betalen');
const Proefbank = require('./proefbank');
const Zoeken = require('./zoeken');
const Materiaal = require('./materiaal');

const { euro, tijd } = Instel, { PROEF, DAG } = T;
const eis = (ik) => Rechten.eis(ik, 'winkel');
const schrijf = (ik, sleutel, wat, voor, na) => doe('INSERT INTO winkel_wijzigingen (sleutel, wat, voor, na, gemaakt, door) VALUES (?, ?, ?, ?, ?, ?)', sleutel, wat, JSON.stringify(voor), JSON.stringify(na), nu(), ik.id);
const bedrag = (waarde, naam) => centen(waarde, naam, { min: 50, max: 50000 });
const eigenBedrag = (waarde) => (waarde === null || waarde === undefined || String(waarde).trim() === '' ? null : typeof waarde === 'number' ? getal(waarde, 'Eigen prijs', { min: 50, max: 50000 }) : bedrag(waarde, 'Eigen prijs'));


// ==================== GRATIS EN BETAALD ====================

const kort = (x) => ({ id: x.id, titel: x.naam, slug: x.slug, pakket: x.pakket, soort: x.p.soort === 'les' ? 'Losse les' : 'Lespakket', gratis: x.gratis, prijs: x.prijs, eigenPrijs: x.eigenPrijs, voor: C.voorWie(x.p), niveau: C.niveauVan(x.p), vaardigheden: x.p.vaardigheden, kopers: Materiaal.kopersVan(x.id).length });
const titelVan = (id) => rij('SELECT titel FROM bibliotheek WHERE id = ?', id)?.titel ?? 'een les die niet meer bestaat';
function aanbod(ik) {
  eis(ik);
  const nuPrijs = (soort) => Instel.prijs(soort), lijst = Instel.prijslijst(), online = C.online();
  const wijzigingen = rijen("SELECT w.*, u.name AS wie FROM winkel_wijzigingen w LEFT JOIN user u ON u.id = w.door WHERE w.sleutel = 'gratis' OR w.sleutel LIKE 'les:%' ORDER BY w.nr DESC LIMIT 60").map((w) => {
    const voor = JSON.parse(w.voor), na = JSON.parse(w.na), isLijst = w.sleutel === 'gratis';
    const zeg = (x) => (isLijst ? x.lessen.map(titelVan).join(', ') || 'geen' : x.gratis ? 'Gratis' : `Betaald, ${x.prijs ? `eigen prijs ${euro(x.prijs)}` : 'standaardprijs'}`);
    return { nr: w.nr, op: w.gemaakt, wie: w.wie, wat: isLijst ? 'Gratis lessen' : titelVan(w.sleutel.slice(4)), voor: zeg(voor), na: zeg(na), herstel: isLijst ? { soort: 'winkel-gratis', gegevens: voor } : { soort: 'winkel-toegang', gegevens: { les: w.sleutel.slice(4), ...voor } } };
  });
  return {
    prijzen: { les: nuPrijs('les'), los: nuPrijs('los'), maand: nuPrijs('maand') }, aantal: Instel.winkel().gratisAantal, gratis: C.gratisLessen().map(kort), betaald: online.filter((x) => !x.gratis).map(kort).sort((a, b) => a.titel.localeCompare(b.titel)),
    prijslijst: lijst.map((p) => ({ id: p.id, soort: p.soort, bedrag: p.bedrag, vanaf: p.vanaf, gemaakt: p.gemaakt, wie: p.wie, stand: p.vervallen_op ? 'vervallen' : p.vanaf > tijd() ? 'gepland' : p.id === lijst.find((x) => x.soort === p.soort && !x.vervallen_op && x.vanaf <= tijd())?.id ? 'nu' : 'eerder' })),
    wijzigingen, abonnees: Materiaal.lopend().length, bibliotheek: Instel.isBibliotheek(), nu: dagVan(tijd()),
  };
}
// Alleen bestanden waar iemand voor betaalt. Een werkblad of opname die jij gratis hebt gemaakt, mag gewoon ook op de website staan.
const staatBuiten = (id) => { const x = C.opId(id); return x && Openbaar.telt(x.p) ? x.bestanden.find((b) => ['los', 'abonnement'].includes(b.toegang) && Openbaar.plekVan(Pakket.bestandRij(b.id))) ?? null : null; };
// Eén les of pakket: gratis of betaald, met een eigen prijs of de standaardprijs
function leesToegang(gegevens) {
  const les = rij(`SELECT b.id, b.titel, b.versie_id, b.status, b.werk FROM bibliotheek b WHERE b.id = ? AND ${Bibliotheek.IS_PAKKET}`, String(gegevens.les ?? ''));
  if (!les) throw nietGevonden();
  const standaard = Instel.standaard(JSON.parse(les.werk).pakket), a = C.aanbodVan(les.id), gratis = gegevens.gratis === true || gegevens.gratis === 1, prijs = gratis ? a.prijs : eigenBedrag(gegevens.prijs);
  return { les, a, gratis, prijs, wat: Pakket.woorden(JSON.parse(les.werk).pakket), oud: a.gratis ? 0 : a.prijs ?? standaard, nieuw: gratis ? 0 : prijs ?? standaard };
}
// Wat verandert er op elke plek? De website, de zip en de betaalpagina rekenen allemaal met dezelfde gegevens.
function watVerandert(titel, gratis, geld, online, wat) {
  if (!online) return [`“${titel}” staat nog niet online. De keuze geldt vanaf het moment dat je hem publiceert.`];
  return gratis
    ? ['Homepage en “Gratis lesmateriaal”: de les staat er meteen bij.', 'In de lijst en op de lespagina komt een knop om alles gratis te downloaden.', 'Zip: iedereen kan hem downloaden, ook het antwoordmodel. Zonder e-mailadres. Wil je alleen het werkblad weggeven? Kies dat bij “Gratis werkbladen”.', 'Betaalpagina: je kunt deze les niet meer kopen.']
    : ['Homepage: de les verdwijnt daar meteen. Een gratis werkblad blijft wel gratis.', 'In de lijst komt een slotje bij de les te staan.', `Lespagina: de knoppen worden “Koop ${wat.deze} voor ${geld}” en “Alle lessen voor ${euro(Instel.prijs('maand'))} per maand”.`, 'Zip: alleen nog voor kopers en abonnees. Een gedeelde downloadlink stopt meteen.', `Betaalpagina: je kunt de les kopen voor ${geld}.`];
}
const bestaandeKopers = (id) => { const n = Materiaal.kopersVan(id).length; return n ? `${tel(n, 'koper houdt', 'kopers houden')} toegang tot de versie die is gekocht. Oude bestellingen en bedragen veranderen niet.` : 'Niemand heeft deze les los gekocht.'; };
function voorGratis(gegevens) {
  const ids = [...new Set((Array.isArray(gegevens.lessen) ? gegevens.lessen : []).map(String))].slice(0, 50), aantal = getal(gegevens.aantal ?? Instel.winkel().gratisAantal, 'Aantal gratis lessen', { min: 1, max: 50 });
  const nuGratis = C.gratisLessen(), gekozen = ids.map((id) => C.opId(id)), weg = nuGratis.filter((x) => !ids.includes(x.id)), erbij = gekozen.filter((x) => x && !x.gratis);
  return { ids, aantal, nuGratis, gekozen, weg, erbij };
}
const zelfdeRij = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ==================== PRIJZEN ====================

const NAAM = { les: 'Losse les', los: 'Compleet lespakket', maand: 'Maandabonnement' };
function voorPrijs(gegevens) {
  const soort = kies(gegevens.soort, Object.keys(NAAM), 'soort prijs'), nieuw = typeof gegevens.bedrag === 'number' ? getal(gegevens.bedrag, 'Prijs', { min: 50, max: 50000 }) : bedrag(gegevens.bedrag, 'Prijs'), d = dag(gegevens.vanaf, 'Gaat in op', true), later = d !== null && d > dagVan(tijd());
  if (d !== null && d < dagVan(tijd())) throw mis('Kies vandaag of een dag in de toekomst.');
  return { soort, nieuw, later, d, oud: Instel.prijs(soort) };
}


// ==================== BESTELLINGEN EN ABONNEMENTEN ====================

const STAND = { open: ['Nog niet betaald', 'rustig'], betaald: ['Betaald', 'goed'], geannuleerd: ['Geannuleerd', 'rustig'], mislukt: ['Mislukt', 'fout'], verlopen: ['Verlopen', 'rustig'] };
const betaalstand = (status, p) => (p?.status === 'afwijking' ? ['Klopt niet: kijk dit na', 'fout'] : p?.teruggeboekt ? ['Teruggehaald via de bank', 'fout'] : p?.terugbetaald ? (p.terugbetaald >= p.bedrag ? ['Terugbetaald', 'rustig'] : ['Voor een deel terugbetaald', 'let']) : status === 'open' && p?.status === 'bezig' ? ['De bank is nog bezig', 'bezig'] : STAND[status]);
const betaling = (p) => ({ ref: p.ref, status: p.status, stand: betaalstand(p.status in STAND ? p.status : 'open', p), bedrag: p.bedrag, van: p.van, tot: p.tot, terugbetaald: p.terugbetaald, teruggeboekt: p.teruggeboekt, betaald: p.betaald_op, gemaakt: p.gemaakt });
const maandstand = (a) => { const s = T.abonnementStand(a); return { ...s, label: s.mislukt ? ['Betaling mislukt', 'fout'] : s.uitstel ? ['Wacht op de bank', 'bezig'] : a.status === 'loopt' ? (s.actief ? ['Loopt', 'goed'] : ['Wacht op betaling', 'let']) : a.status === 'opgezegd' ? (s.actief ? ['Opgezegd, nog open', 'let'] : ['Opgezegd en voorbij', 'rustig']) : ['Gestopt', 'rustig'] }; };

const LOS_FILTER = { betaald: "b.status = 'betaald' AND p.terugbetaald = 0 AND p.teruggeboekt = 0", open: "b.status = 'open'", niet: "b.status IN ('geannuleerd', 'mislukt', 'verlopen')", terug: '(p.terugbetaald > 0 OR p.teruggeboekt > 0)', afwijking: "p.status = 'afwijking'" };
const dagen = (vraag, kolom, waar, waarden) => { if (vraag.van) { waar.push(`${kolom} >= ?`); waarden.push(beginVan(vraag.van)); } if (vraag.tot) { waar.push(`${kolom} <= ?`); waarden.push(eindVan(vraag.tot)); } };
function bestellingen(ik, vraag) {
  eis(ik);
  const waar = ["b.soort = 'los'", `b.proef = ${PROEF}`], waarden = [];
  if (Object.hasOwn(LOS_FILTER, vraag.stand ?? '')) waar.push(LOS_FILTER[vraag.stand]);
  dagen(vraag, 'b.gemaakt', waar, waarden);
  const uit = blader(vraag, { kies: 'b.*, k.email, v.nummer AS versie, p.status AS pstatus, p.terugbetaald, p.teruggeboekt, p.bedrag AS pbedrag', van: 'winkel_bestellingen b JOIN winkel_kopers k ON k.id = b.koper_id LEFT JOIN winkel_betalingen p ON p.ref = b.betaal_ref LEFT JOIN bibliotheekversies v ON v.id = b.versie_id', waar, waarden, zoekIn: ['b.nummer', 'k.email', 'b.titel'], sorteer: { datum: 'b.gemaakt', nummer: 'b.nummer', bedrag: 'b.bedrag' }, standaard: 'datum af' });
  return { ...uit, rijen: uit.rijen.map((b) => ({ id: b.id, nummer: b.nummer, email: b.email, titel: b.titel, versie: b.versie, bedrag: b.bedrag, gemaakt: b.gemaakt, stand: betaalstand(b.status, b.pstatus && { status: b.pstatus, terugbetaald: b.terugbetaald, teruggeboekt: b.teruggeboekt, bedrag: b.pbedrag }) })) };
}
const MAAND_FILTER = { loopt: (r) => r.actief && r.status === 'loopt', opgezegd: (r) => r.status === 'opgezegd', gestopt: (r) => !r.actief, mislukt: (r) => r.mislukt };
function abonnementen(ik, vraag) {
  eis(ik);
  const woord = String(vraag.zoek ?? '').trim().toLowerCase().slice(0, 80);
  let alle = rijen(`SELECT a.*, b.nummer, k.email FROM winkel_abonnementen a JOIN winkel_bestellingen b ON b.id = a.bestelling_id JOIN winkel_kopers k ON k.id = a.koper_id WHERE b.proef = ${PROEF} ORDER BY a.begin DESC`).filter((a) => !woord || a.nummer.toLowerCase().includes(woord) || a.email.includes(woord)).map((a) => { const s = maandstand(a); return { id: a.bestelling_id, abonnement: a.id, nummer: a.nummer, email: a.email, bedrag: a.bedrag, begin: a.begin, status: a.status, opgezegd: a.opgezegd_op, actief: s.actief, mislukt: s.mislukt, tot: s.tot, volgende: s.volgende, stand: s.label }; });
  if (Object.hasOwn(MAAND_FILTER, vraag.stand ?? '')) alle = alle.filter(MAAND_FILTER[vraag.stand]);
  const per = 25, blad = Math.min(Math.max(Number(vraag.blad) || 1, 1), Math.max(1, Math.ceil(alle.length / per)));
  return { rijen: alle.slice((blad - 1) * per, blad * per), totaal: alle.length, blad, per };
}
const POST = { 'bevestiging-los': 'Bevestiging van de koop', 'bevestiging-maand': 'Bevestiging van het abonnement', toegangslink: 'Toegangslink', dubbel: 'Bericht: je hebt dit al', verlengd: 'Abonnement verlengd', 'verlengen-mislukt': 'Betaling mislukt', opgezegd: 'Bevestiging van het opzeggen', terugbetaald: 'Geld terug', herroeping: 'Herroeping ontvangen', 'herroeping-klaar': 'Uitkomst van de herroeping' };
const POSTSTAND = { wacht: ['Gaat zo weg', 'bezig'], bezig: ['Gaat zo weg', 'bezig'], verstuurd: ['Verstuurd', 'goed'], mislukt: ['Niet verstuurd', 'fout'] };
const herroeping = (h) => ({ id: h.id, nummer: h.nummer, naam: h.naam, status: h.status, uitkomst: h.uitkomst, gemaakt: h.gemaakt, klaar: h.klaar_op });
function bestelling(ik, id) {
  eis(ik);
  const b = rij('SELECT b.*, k.email, v.nummer AS versie FROM winkel_bestellingen b JOIN winkel_kopers k ON k.id = b.koper_id LEFT JOIN bibliotheekversies v ON v.id = b.versie_id WHERE b.id = ? AND b.proef = ?', String(id), PROEF);
  if (!b) throw nietGevonden();
  const a = rij('SELECT * FROM winkel_abonnementen WHERE bestelling_id = ?', b.id), betalingen = rijen('SELECT * FROM winkel_betalingen WHERE bestelling_id = ? ORDER BY gemaakt DESC', b.id), eerste = betalingen.find((p) => p.ref === b.betaal_ref), s = a && maandstand(a);
  return {
    id: b.id, nummer: b.nummer, soort: b.soort, email: b.email, titel: b.titel, les: b.les_id, versie: b.versie, bedrag: b.bedrag, gemaakt: b.gemaakt, betaald: b.betaald_op, stand: betaalstand(b.status, eerste), status: b.status, dienst: b.aanbieder === 'mollie' ? 'Mollie' : 'Testbank', ref: b.betaal_ref, afspraken: (({ regels, btw, akkoordOp }) => ({ regels, btw, akkoordOp }))(JSON.parse(b.afspraken)),
    toegang: b.soort === 'los' ? T.losGeldig(b.id) : Boolean(s?.actief), betalingen: betalingen.map(betaling), abonnement: a && { id: a.id, status: a.status, bedrag: a.bedrag, begin: a.begin, opgezegd: a.opgezegd_op, reden: a.reden, tot: s.tot, volgende: s.volgende, actief: s.actief, stand: s.label, stopNodig: a.stop_nodig === 1, geregeld: Boolean(a.abonnement_ref) },
    post: rijen("SELECT * FROM winkel_post WHERE koper_id = ? AND (json_extract(gegevens, '$.bestelling') = ? OR json_extract(gegevens, '$.bestelling') IS NULL) ORDER BY gemaakt DESC, rowid DESC LIMIT 30", b.koper_id, b.id).map((p) => ({ id: p.id, naam: POST[p.soort], stand: POSTSTAND[p.status], status: p.status, melding: p.status === 'mislukt' ? p.melding : '', gemaakt: p.gemaakt, verstuurd: p.verstuurd_op })),
    herroepingen: rijen('SELECT * FROM winkel_herroepingen WHERE bestelling_id = ? ORDER BY gemaakt DESC', b.id).map(herroeping), anders: rijen('SELECT id, nummer, titel, soort, gemaakt FROM winkel_bestellingen WHERE koper_id = ? AND id <> ? AND proef = ? ORDER BY gemaakt DESC LIMIT 20', b.koper_id, b.id, PROEF),
  };
}
async function controleer(ik, id) {
  eis(ik);
  const b = Betalen.bestellingVan(id);
  if (!b) throw nietGevonden();
  if (!b.betaal_ref) throw mis('Bij deze bestelling hoort nog geen betaling.');
  try { for (const p of [{ ref: b.betaal_ref }, ...rijen('SELECT ref FROM winkel_betalingen WHERE bestelling_id = ? AND ref <> ?', b.id, b.betaal_ref)]) await Betalen.verwerk(p.ref, b.aanbieder); } catch { throw weiger(502, 'betaaldienst', 'De betaaldienst antwoordt nu niet. Er is niets veranderd. Probeer het later nog een keer.'); }
  return { ok: true };
}
async function postOpnieuw(ik, id) {
  eis(ik);
  if (!rij("SELECT 1 FROM winkel_post WHERE id = ? AND status = 'mislukt'", String(id))) throw nietGevonden();
  await Post.opnieuw(String(id));
  const p = rij('SELECT * FROM winkel_post WHERE id = ?', String(id));
  return { gelukt: p.status === 'verstuurd', melding: p.melding };
}


// ==================== WAT HEEFT AANDACHT NODIG? ====================

function signalen() {
  const uit = [], zet = (sleutel, soort, tekst, naar, datum, actie) => uit.push({ sleutel: `winkel:${sleutel}`, soort, tekst, naar, datum: datum && dagVan(datum), actie }), bij = (id) => ({ pagina: 'bestelling', id });
  const P = `FROM winkel_betalingen p JOIN winkel_bestellingen b ON b.id = p.bestelling_id WHERE p.proef = ${PROEF}`;
  for (const p of rijen(`SELECT p.*, b.nummer ${P} AND p.status = 'afwijking'`)) zet(`afwijking:${p.ref}`, 'Betaling', `${p.nummer}: het bedrag of de koppeling klopt niet. Er is geen toegang gegeven.`, bij(p.bestelling_id), p.gemaakt, 'Vergelijk de bestelling met de betaaldienst');
  for (const p of rijen(`SELECT p.*, b.nummer ${P} AND p.teruggeboekt > 0`)) zet(`terugboeking:${p.ref}`, 'Terugboeking', `${p.nummer}: ${euro(p.teruggeboekt)} is via de bank teruggehaald. De toegang van deze betaling is gestopt.`, bij(p.bestelling_id), p.gewijzigd, 'Neem contact op met de koper');
  for (const p of rijen(`SELECT p.*, b.nummer FROM winkel_betalingen p JOIN winkel_bestellingen b ON b.id = p.bestelling_id JOIN winkel_abonnementen a ON a.id = p.abonnement_id WHERE p.proef = ${PROEF} AND p.status = 'betaald' AND p.terugbetaald < p.bedrag AND p.teruggeboekt = 0 AND a.opgezegd_op IS NOT NULL AND p.gemaakt > a.opgezegd_op`)) zet(`na-opzeggen:${p.ref}`, 'Betaling', `${p.nummer}: er is nog ${euro(p.bedrag)} betaald na het opzeggen.`, bij(p.bestelling_id), p.gemaakt, 'Betaal het bedrag terug');
  for (const x of rijen(`SELECT b.koper_id, b.titel, COUNT(*) AS n, MAX(b.id) AS id, MAX(b.gemaakt) AS op FROM winkel_bestellingen b JOIN winkel_betalingen p ON p.ref = b.betaal_ref WHERE b.soort = 'los' AND b.proef = ${PROEF} AND ${T.GELDT} GROUP BY b.koper_id, b.versie_id HAVING n > 1`)) zet(`dubbel:${x.id}:${x.n}`, 'Dubbel betaald?', `Iemand kocht “${x.titel}” ${x.n} keer met hetzelfde e-mailadres.`, bij(x.id), x.op, 'Kijk of je één betaling moet terugbetalen');
  for (const h of rijen("SELECT h.*, b.nummer AS bestelnummer FROM winkel_herroepingen h JOIN winkel_bestellingen b ON b.id = h.bestelling_id WHERE h.status = 'nieuw' ORDER BY h.gemaakt")) zet(`herroeping:${h.id}`, 'Herroeping', `${h.bestelnummer}: een koper wil de koop ongedaan maken.`, bij(h.bestelling_id), h.gemaakt + 14 * DAG, 'Handel dit binnen 14 dagen af');
  for (const p of rijen("SELECT p.*, json_extract(p.gegevens, '$.bestelling') AS bestelling FROM winkel_post p WHERE p.status = 'mislukt' ORDER BY p.gemaakt LIMIT 50")) { const b = p.bestelling ?? rij('SELECT id FROM winkel_bestellingen WHERE koper_id = ? ORDER BY gemaakt DESC', p.koper_id)?.id; zet(`post:${p.id}:${p.pogingen}`, 'Mail', `Niet verstuurd: ${POST[p.soort].toLowerCase()}. ${p.pogingen >= Post.HOOGST ? 'We proberen het niet meer vanzelf.' : 'We proberen het elk uur opnieuw.'}`, bij(b), p.gemaakt, 'Controleer de mail en stuur hem opnieuw'); }
  for (const a of rijen('SELECT a.*, b.nummer FROM winkel_abonnementen a JOIN winkel_bestellingen b ON b.id = a.bestelling_id WHERE a.stop_nodig = 1')) zet(`stoppen:${a.id}`, 'Abonnement', `${a.nummer}: het opzeggen is nog niet doorgegeven aan de betaaldienst. We proberen het elk uur.`, bij(a.bestelling_id), a.opgezegd_op, 'Kijk of de betaaldienst werkt');
  for (const a of rijen("SELECT a.*, b.nummer FROM winkel_abonnementen a JOIN winkel_bestellingen b ON b.id = a.bestelling_id WHERE a.status = 'loopt' AND a.abonnement_ref IS NULL AND a.gemaakt < ?", tijd() - DAG / 24)) zet(`regelen:${a.id}`, 'Abonnement', `${a.nummer}: de volgende betalingen staan nog niet klaar bij de betaaldienst.`, bij(a.bestelling_id), a.gemaakt, 'Kijk of de betaaldienst werkt');
  for (const x of C.online().filter((y) => !y.gratis)) { const b = staatBuiten(x.id); if (b) zet(`openbaar:${x.id}`, 'Bestand', `“${x.titel}” is betaald, maar ${b.naam} staat ook in een openbare map. Je kunt deze les nu niet verkopen.`, { pagina: 'lespakket', id: x.id }, null, 'Haal het bestand weg uit de openbare map'); }
  return uit;
}
const signaallijst = (ik) => { eis(ik); const alle = signalen(); return { rijen: alle, totaal: alle.length }; };


// ==================== OVERZICHT EN CIJFERS ====================

function overzicht(ik) {
  eis(ik);
  const online = C.online(), [concept] = [rij(`SELECT COUNT(*) AS n FROM bibliotheek b WHERE ${Bibliotheek.IS_PAKKET} AND b.status IN ('concept', 'controle', 'ingepland')`).n], van = plusDagen(vandaag(), -29);
  return {
    weergave: Instel.weergave(), verkoop: Betalen.verkoop(), nogDoen: Betalen.nogDoen(), dienst: Betalen.dienst().naam, pauze: Instel.winkel().verkoopPauze, signalen: signalen(), startcollectie: Materiaal.startcollectie().filter((p) => !p.les),
    concepten: Materiaal.concepten(ik, 6).map((x) => ({ id: x.id, titel: x.titel, taal: x.taal, luister: Boolean(x.p.luister), spreek: Boolean(x.p.spreek) })),
    aantallen: { online: online.length, gratis: online.filter((x) => x.gratis).length, betaald: online.filter((x) => !x.gratis).length, werkbladen: online.filter((x) => x.werkblad).length, concept, abonnees: Materiaal.lopend().length }, maand: cijfers(ik, { van, tot: vandaag() }).totaal, prijzen: { les: Instel.prijs('les'), los: Instel.prijs('los'), maand: Instel.prijs('maand') }, gratisAantal: Instel.winkel().gratisAantal,
  };
}
// Alles per periode. Eén betaling heeft één nummer, dus die telt nooit dubbel. Test en echt staan nooit door elkaar.
function cijfers(ik, vraag) {
  eis(ik);
  const einde = dagVan(tijd()), tot = dag(vraag.tot, 'Tot en met', true) ?? einde, van = dag(vraag.van, 'Van', true) ?? plusDagen(tot, -29);
  if (van > tot) throw mis('De eerste dag ligt na de laatste dag.');
  const [a, z] = [beginVan(van), eindVan(tot)], IN = `p.proef = ${PROEF} AND p.status = 'betaald' AND p.betaald_op BETWEEN ? AND ?`;
  const betaald = Object.fromEntries(rijen(`SELECT b.soort, COUNT(*) AS n, SUM(p.bedrag) AS som FROM winkel_betalingen p JOIN winkel_bestellingen b ON b.id = p.bestelling_id WHERE ${IN} GROUP BY b.soort`, a, z).map((r) => [r.soort, r]));
  const terug = Object.fromEntries(rijen(`SELECT t.soort, COUNT(*) AS n, SUM(t.bedrag) AS som FROM winkel_terug t JOIN winkel_betalingen p ON p.ref = t.ref WHERE p.proef = ${PROEF} AND t.op BETWEEN ? AND ? GROUP BY t.soort`, a, z).map((r) => [r.soort, r]));
  const som = (x) => x?.som ?? 0, n = (x) => x?.n ?? 0, tellen = D.tellingen(van, tot), perLes = new Map(), les = (id) => { if (!perLes.has(id)) perLes.set(id, { id, titel: titelVan(id), verkocht: 0, omzet: 0, gratis: 0, los: 0, abonnement: 0 }); return perLes.get(id); };
  for (const t of tellen) if (t.soort.startsWith('download-')) les(t.sleutel)[t.soort.slice(9)] += t.aantal;
  for (const r of rijen(`SELECT b.les_id AS id, COUNT(*) AS n, SUM(p.bedrag) AS som FROM winkel_betalingen p JOIN winkel_bestellingen b ON b.id = p.bestelling_id WHERE ${IN} AND b.soort = 'los' GROUP BY b.les_id`, a, z)) Object.assign(les(r.id), { verkocht: r.n, omzet: r.som });
  const dl = (soort) => tellen.filter((t) => t.soort === `download-${soort}`).reduce((s, t) => s + t.aantal, 0);
  return {
    van, tot, proef: PROEF === 1, lessen: [...perLes.values()].sort((x, y) => y.verkocht - x.verkocht || (y.gratis + y.los + y.abonnement) - (x.gratis + x.los + x.abonnement)),
    totaal: { losAantal: n(betaald.los), losSom: som(betaald.los), maandAantal: n(betaald.maand), maandSom: som(betaald.maand), terugAantal: n(terug.terugbetaling), terugSom: som(terug.terugbetaling), bankAantal: n(terug.terugboeking), bankSom: som(terug.terugboeking), over: som(betaald.los) + som(betaald.maand) - som(terug.terugbetaling) - som(terug.terugboeking), gratis: dl('gratis'), los: dl('los'), abonnement: dl('abonnement'), nieuweAbonnees: rij(`SELECT COUNT(*) AS n FROM winkel_abonnementen a JOIN winkel_bestellingen b ON b.id = a.bestelling_id WHERE b.proef = ${PROEF} AND a.begin BETWEEN ? AND ?`, a, z).n, opgezegd: rij(`SELECT COUNT(*) AS n FROM winkel_abonnementen a JOIN winkel_bestellingen b ON b.id = a.bestelling_id WHERE b.proef = ${PROEF} AND a.opgezegd_op BETWEEN ? AND ?`, a, z).n },
    missers: Zoeken.missers(),
  };
}


// ==================== HOMEPAGE, SERVICE EN DE SCHAKELAAR ====================

function instellingen(ik) {
  eis(ik);
  const { revisie, ...w } = Instel.winkel(), online = C.online();
  return { ...w, revisie, keuren: Object.entries(Instel.GOED).map(([sleutel, naam]) => ({ sleutel, naam, op: w.goedgekeurd[sleutel] })), nogDoen: Betalen.nogDoen(), verkoop: Betalen.verkoop(), contact: Instel.contact(), lessen: online.map((x) => ({ id: x.id, titel: x.titel })), vaardigheden: Pakket.VAARDIGHEDEN.map((v) => ({ naam: v, aantal: online.filter((x) => x.p.vaardigheden.includes(v)).length })), prijzen: { les: Instel.prijs('les'), los: Instel.prijs('los'), maand: Instel.prijs('maand') }, leeg: Instel.LEEG, magContact: Rechten.mag(ik, 'instellingen') };
}
function bewaar(ik, soort, body) { eis(ik); const { voor, na } = Instel.bewaar(ik, soort, body); leg(ik, { handeling: `docentenbibliotheek: ${soort} aangepast`, soort: 'winkel', id: soort, voor: { velden: Object.keys(voor) }, na: { velden: Object.keys(na) } }); return { revisie: Instel.winkel().revisie }; }
// Wie merkt er iets van als we van weergave wisselen? Alleen aantallen.
const klanten = () => ({ contracten: rij("SELECT COUNT(DISTINCT school_id) AS n FROM contracten WHERE status = 'actief'").n, klassen: rij('SELECT COUNT(*) AS n FROM klassen WHERE gearchiveerd_op IS NULL').n, docenten: rij("SELECT COUNT(*) AS n FROM profielen WHERE rol = 'docent' AND actief = 1").n, leerlingen: rij("SELECT COUNT(*) AS n FROM profielen WHERE rol = 'leerling' AND actief = 1").n });
const weergave = (ik) => { eis(ik); return { keuze: Instel.weergave(), online: C.online().length, klanten: klanten(), kopers: rij(`SELECT COUNT(DISTINCT koper_id) AS n FROM winkel_bestellingen WHERE status = 'betaald' AND proef = ${PROEF}`).n, historie: rijen("SELECT w.*, u.name AS wie FROM winkel_wijzigingen w LEFT JOIN user u ON u.id = w.door WHERE w.sleutel = 'weergave' ORDER BY w.nr DESC LIMIT 20").map((w) => ({ op: w.gemaakt, wie: w.wie, naar: JSON.parse(w.na).keuze })) }; };


// ==================== DE HANDELINGEN MET EEN CONTROLESCHERM ====================

const actie = (kijk, uitvoer, extra = {}) => ({ reden: false, ...extra, kijk(ik, g) { eis(ik); return kijk(g, ik); }, doe(ik, g, waarom, v) { eis(ik); return uitvoer(ik, g, waarom, v); } });
const bestelObject = (b) => ({ soort: 'bestelling', id: b.id, naam: b.nummer });
const haalAbonnement = (id) => { const a = rij('SELECT a.*, b.nummer, k.email FROM winkel_abonnementen a JOIN winkel_bestellingen b ON b.id = a.bestelling_id JOIN winkel_kopers k ON k.id = a.koper_id WHERE a.id = ?', String(id ?? '')); if (!a) throw nietGevonden(); return a; };
const haalBetaling = (ref) => { const p = rij(`SELECT p.*, b.nummer, b.soort, b.aanbieder, b.titel, k.email FROM winkel_betalingen p JOIN winkel_bestellingen b ON b.id = p.bestelling_id JOIN winkel_kopers k ON k.id = b.koper_id WHERE p.ref = ? AND p.proef = ${PROEF}`, String(ref ?? '')); if (!p) throw nietGevonden(); return p; };
const haalHerroeping = (id) => { const h = rij('SELECT h.*, b.nummer AS bestelnummer, b.soort, b.titel, b.koper_id, b.betaal_ref, b.aanbieder FROM winkel_herroepingen h JOIN winkel_bestellingen b ON b.id = h.bestelling_id WHERE h.id = ?', String(id ?? '')); if (!h) throw nietGevonden(); return h; };
const kanTerug = (p) => (p.status === 'betaald' && !p.teruggeboekt ? p.bedrag - p.terugbetaald : 0);
async function stuurTerug(p, cent) {
  try { await Betalen.dienstVan(p.aanbieder).betaalTerug(p.ref, cent, p.valuta, p.terugbetaald); } catch (fout) { console.error(`Terugbetalen is niet gelukt: ${fout.message}`); throw weiger(502, 'betaaldienst', 'De betaaldienst heeft de terugbetaling niet aangenomen. Er is niets terugbetaald. Kijk bij de betaaldienst wat er aan de hand is.'); }
  try { await Betalen.verwerk(p.ref, p.aanbieder); } catch (fout) { console.error(`Status na terugbetalen: ${fout.message}`); }   // elk uur vragen we dit opnieuw na
}

voegToe({
  'winkel-toegang': actie((g) => {
    const { les, a, gratis, prijs, oud, nieuw, wat } = leesToegang(g), online = Boolean(C.opId(les.id)), wissel = Boolean(a.gratis) !== gratis, buiten = !gratis && staatBuiten(les.id), straks = C.gratisLessen().filter((x) => x.id !== les.id).length + (gratis && online ? 1 : 0), doel = Instel.winkel().gratisAantal;
    return { titel: wissel ? (gratis ? 'Les gratis maken' : 'Les betaald maken') : 'Prijs van de les veranderen', knop: 'Sla op', object: { soort: 'les', id: les.id, naam: les.titel },
      gevolgen: [...(wissel ? watVerandert(les.titel, gratis, euro(nieuw), online, wat) : [`De prijs wordt ${euro(nieuw)}. Nu is dat ${euro(oud)}. Dit geldt voor nieuwe bestellingen.`]), bestaandeKopers(les.id), 'Lopende abonnementen veranderen niet.', ...(wissel && online && straks !== doel ? [`Er zijn dan ${tel(straks, 'gratis les', 'gratis lessen')}. Je wilde er ${doel}.`] : []), ...(!gratis && nieuw >= Instel.prijs('maand') ? ['Let op: deze ene les is dan duurder dan een hele maand abonnement.'] : [])],
      aantallen: [['Kopers van deze les', Materiaal.kopersVan(les.id).length], ['Lopende abonnementen', Materiaal.lopend().length], ['Gratis lessen straks', straks]], herstel: 'Ja. In de geschiedenis staat een knop om dit terug te zetten.', kan: (wissel || prijs !== a.prijs) && !buiten, waarom: buiten ? `${buiten.naam} staat ook in een openbare map van de website. Haal het daar eerst weg. Anders betaalt iemand voor iets dat gratis op internet staat.` : 'Er verandert niets.' };
  }, (ik, g) => {
    const { les, a, gratis, prijs } = leesToegang(g), plek = gratis ? (a.gratis ? a.plek : (rij('SELECT MAX(plek) AS n FROM winkel_aanbod WHERE gratis = 1').n ?? 0) + 1) : 0, voor = { gratis: a.gratis === 1, prijs: a.prijs }, na = { gratis, prijs };
    doe('UPDATE winkel_aanbod SET gratis = ?, plek = ?, prijs = ?, gewijzigd = ?, door = ?, revisie = revisie + 1 WHERE les_id = ?', gratis ? 1 : 0, plek, prijs, nu(), ik.id, les.id);
    schrijf(ik, `les:${les.id}`, 'toegang', voor, na);
    return { voor, na };
  }),
  'winkel-gratis': actie((g) => {
    const { ids, aantal, nuGratis, gekozen, weg, erbij } = voorGratis(g), mist = ids.filter((_, i) => !gekozen[i]), kopers = weg.reduce((n, x) => n + Materiaal.kopersVan(x.id).length, 0), buiten = weg.find((x) => staatBuiten(x.id)), maand = euro(Instel.prijs('maand'));
    return { titel: 'Gratis lessen veranderen', knop: 'Sla de keuze op', object: { soort: 'winkel', id: 'gratis', naam: 'Gratis lessen' },
      gevolgen: [`Homepage en “Gratis lesmateriaal”: ${gekozen.filter(Boolean).map((x) => `“${x.titel}”`).join(', ') || 'geen lessen'}. In deze volgorde.`, ...erbij.map((x) => `“${x.titel}” wordt gratis. Iedereen kan de zip downloaden, ook het antwoordmodel. Kopen kan niet meer.`), ...weg.map((x) => `“${x.titel}” wordt betaald. Op de lespagina staat ${euro(x.eigenPrijs ?? Instel.standaard(x.p))} of ${maand} per maand. Een gedeelde downloadlink stopt meteen.`), 'Wie eerder iets kocht, houdt toegang. Lopende abonnementen veranderen niet.'],
      aantallen: [['Gratis lessen nu', nuGratis.length], ['Gratis lessen straks', ids.length], ['Eerdere kopers van een les die betaald wordt', kopers]], herstel: 'Ja. In de geschiedenis staat een knop om de vorige keuze terug te zetten.',
      kan: !mist.length && ids.length === aantal && !buiten && !(zelfdeRij(ids, nuGratis.map((x) => x.id)) && aantal === Instel.winkel().gratisAantal), waarom: mist.length ? `“${titelVan(mist[0])}” staat nu niet online. Publiceer die les eerst, of kies een andere.` : ids.length !== aantal ? `Je koos ${tel(ids.length, 'les', 'lessen')}, maar je wilt er ${aantal}. Kies er meer of minder, of verander het aantal.` : buiten ? `Een bestand van “${buiten.titel}” staat ook in een openbare map van de website. Die les kun je daarom nu niet betaald maken.` : 'Er verandert niets.' };
  }, (ik, g) => {
    const { ids, aantal, nuGratis } = voorGratis(g), voor = { lessen: nuGratis.map((x) => x.id), aantal: Instel.winkel().gratisAantal }, na = { lessen: ids, aantal };
    // Alleen lessen die online staan. Een concept dat al op "gratis" staat, blijft dat.
    for (const x of nuGratis) doe('UPDATE winkel_aanbod SET gratis = 0, plek = 0, gewijzigd = ?, door = ?, revisie = revisie + 1 WHERE les_id = ?', nu(), ik.id, x.id);
    ids.forEach((id, i) => doe('UPDATE winkel_aanbod SET gratis = 1, plek = ?, gewijzigd = ?, door = ?, revisie = revisie + 1 WHERE les_id = ?', i + 1, nu(), ik.id, id));
    if (aantal !== voor.aantal) { const { revisie: _r, ...w } = Instel.winkel(); Instel.zet('winkel', { ...w, gratisAantal: aantal }, ik.id); }
    schrijf(ik, 'gratis', 'gratis lessen', voor, na);
    return { voor, na };
  }),
  'winkel-intrekken': actie((g) => {
    const { les, a } = leesToegang({ ...g, gratis: false, prijs: null }), kopers = Materiaal.kopersVan(les.id).length, tekst = veld(g.tekst, 'wat de bezoeker mag lezen', { max: 300 });
    return { titel: 'Les intrekken', knop: 'Trek in', object: { soort: 'les', id: les.id, naam: les.titel }, gevolgen: ['Niemand kan deze les nog downloaden. Ook kopers en abonnees niet.', 'De les verdwijnt uit de bibliotheek.', `Op de lespagina staat: “${tekst}”, met een link naar Contact.`, ...(kopers ? [`${tel(kopers, 'koper heeft', 'kopers hebben')} hiervoor betaald. Neem contact op, en betaal zo nodig terug.`] : [])], aantallen: [['Kopers van deze les', kopers], ['Lopende abonnementen', Materiaal.lopend().length]], alternatieven: ['Wil je de les alleen niet meer verkopen? Kies dan “Terugtrekken” of “Archiveren”. Kopers houden dan toegang.'], herstel: 'Ja. Je kunt de les later weer vrijgeven.', kan: !a.ingetrokken_op, waarom: 'Deze les is al ingetrokken.' };
  }, (ik, g) => { const { les } = leesToegang({ ...g, gratis: false, prijs: null }); doe('UPDATE winkel_aanbod SET ingetrokken_op = ?, intrekreden = ?, gewijzigd = ?, door = ?, revisie = revisie + 1 WHERE les_id = ?', tijd(), veld(g.tekst, 'tekst', { max: 300 }), nu(), ik.id, les.id); return { na: { ingetrokken: true } }; }, { reden: true }),
  'winkel-vrijgeven': actie((g) => { const { les, a } = leesToegang({ ...g, gratis: false, prijs: null }); return { titel: 'Les weer vrijgeven', knop: 'Geef vrij', object: { soort: 'les', id: les.id, naam: les.titel }, gevolgen: ['Kopers en abonnees kunnen de les weer downloaden.', les.versie_id ? 'De les staat meteen weer in de bibliotheek.' : 'De les staat nog niet in de bibliotheek. Publiceer hem daarna opnieuw.'], herstel: 'Ja.', kan: Boolean(a.ingetrokken_op), waarom: 'Deze les is niet ingetrokken.' }; },
    (ik, g) => { const { les } = leesToegang({ ...g, gratis: false, prijs: null }); doe("UPDATE winkel_aanbod SET ingetrokken_op = NULL, intrekreden = '', gewijzigd = ?, door = ?, revisie = revisie + 1 WHERE les_id = ?", nu(), ik.id, les.id); return { na: { ingetrokken: false } }; }, { reden: true }),
  'winkel-prijs': actie((g) => {
    const { soort, nieuw, later, d, oud } = voorPrijs(g), eigen = C.online().filter((x) => !x.gratis && x.eigenPrijs !== null && x.pakket === (soort === 'los')).length, abonnees = Materiaal.lopend().length;
    return { titel: `${NAAM[soort]}: prijs veranderen`, knop: later ? 'Plan de prijs in' : 'Verander de prijs', object: { soort: 'winkel', id: `prijs-${soort}`, naam: NAAM[soort] },
      gevolgen: [`De prijs wordt ${euro(nieuw)}${soort === 'maand' ? ' per maand' : ''}. Nu is dat ${euro(oud)}.`, later ? `Dit gaat in op ${toonDag(d)}. Tot die dag verandert er niets.` : 'Dit geldt meteen, op elke plek van de website.', 'Het geldt alleen voor nieuwe bestellingen. Eerdere bestellingen houden hun eigen bedrag.', ...(soort === 'maand' ? [abonnees ? `${tel(abonnees, 'lopend abonnement houdt', 'lopende abonnementen houden')} de oude prijs.` : 'Er lopen nu geen abonnementen.'] : eigen ? [`${soort === 'los' ? tel(eigen, 'lespakket heeft', 'lespakketten hebben') : tel(eigen, 'losse les heeft', 'losse lessen hebben')} een eigen prijs. Die verandert niet mee.`] : []), ...(soort !== 'maand' && nieuw >= Instel.prijs('maand') ? [`Let op: ${soort === 'los' ? 'één lespakket' : 'één losse les'} is dan duurder dan een hele maand abonnement.`] : [])],
      aantallen: [['Lopende abonnementen', abonnees]], herstel: 'Ja. In de prijsgeschiedenis kun je een oude prijs weer kiezen.', kan: later || nieuw !== oud, waarom: 'Dit is al de prijs van nu.' };
  }, (ik, g) => { const { soort, nieuw, later, d, oud } = voorPrijs(g); Instel.zetPrijs(soort, nieuw, later ? beginVan(d) : tijd(), ik.id); return { voor: { prijs: oud }, na: { prijs: nieuw, vanaf: later ? d : 'meteen' } }; }),
  'winkel-prijs-weg': actie((g) => { const p = Instel.prijsRij(g.prijs); if (!p) throw nietGevonden(); return { titel: 'Geplande prijs weghalen', knop: 'Haal weg', object: { soort: 'winkel', id: `prijs-${p.soort}`, naam: NAAM[p.soort] }, gevolgen: [`De prijs van ${euro(p.bedrag)} gaat niet in. De prijs van nu blijft gelden.`], herstel: 'Ja, je kunt de prijs opnieuw inplannen.', kan: p.vanaf > tijd() && !p.vervallen_op, waarom: 'Deze prijs is al ingegaan of al weggehaald.' }; },
    (ik, g) => { Instel.vervalPrijs(Instel.prijsRij(g.prijs)); return { na: { vervallen: true } }; }),

  'winkel-link': actie((g) => { const b = Betalen.bestellingVan(g.bestelling), k = b && rij('SELECT * FROM winkel_kopers WHERE id = ?', b.koper_id); if (!b) throw nietGevonden(); return { titel: 'Nieuwe toegangslink sturen', knop: 'Stuur de link', object: bestelObject(b), gevolgen: [`Er gaat een mail naar ${k.email}. Dat is het adres van de bestelling. Je kunt hier geen ander adres kiezen.`, 'De link werkt 30 minuten en één keer. Jij ziet de link zelf niet.'], herstel: 'Niet nodig. Zonder de link gebeurt er niets.', kan: T.heeftBetaald(b.koper_id), waarom: 'Bij dit adres hoort nog geen betaalde bestelling.' }; },
    (ik, g) => { const b = Betalen.bestellingVan(g.bestelling); Post.zetKlaar(b.koper_id, 'toegangslink', { terug: '' }); return { na: { verstuurd: true } }; }),
  'winkel-terugbetalen': actie((g) => {
    const p = haalBetaling(g.betaling), rest = kanTerug(p), cent = g.bedrag === undefined || String(g.bedrag).trim() === '' ? rest : centen(g.bedrag, 'Bedrag', { min: 1, max: 1e7 }), alles = cent >= rest;
    return { titel: 'Geld terugbetalen', knop: `Betaal ${euro(cent)} terug`, object: { soort: 'bestelling', id: p.bestelling_id, naam: p.nummer }, gevolgen: [`${euro(cent)} gaat terug naar de koper, via de betaaldienst.${PROEF ? ' Dit is de testomgeving: er gaat geen echt geld om.' : ''}`, alles ? (p.soort === 'los' ? 'Alles is dan terugbetaald. De toegang tot dit materiaal stopt.' : 'De maand van deze betaling is dan terugbetaald. De toegang van die maand stopt.') : 'De koper houdt toegang, want je betaalt maar een deel terug.', 'De koper krijgt hier een mail over.', ...(p.soort === 'maand' ? ['Het abonnement zelf stopt hier niet mee. Zeg het ook op als dat de bedoeling is.'] : [])], aantallen: [['Betaald', euro(p.bedrag)], ['Al terugbetaald', euro(p.terugbetaald)]], herstel: 'Nee. Een terugbetaling kun je niet ongedaan maken.', kan: rest > 0 && cent <= rest, waarom: rest <= 0 ? 'Van deze betaling kan niets meer terug.' : `Er kan nog hoogstens ${euro(rest)} terug.` };
  }, async (ik, g) => { const p = haalBetaling(g.betaling), cent = g.bedrag === undefined || String(g.bedrag).trim() === '' ? kanTerug(p) : centen(g.bedrag, 'Bedrag'); await stuurTerug(p, cent); return { voor: { terugbetaald: p.terugbetaald }, na: { terugbetaald: p.terugbetaald + cent } }; }, { wacht: true, opnieuw: true, reden: true }),
  'winkel-stop': actie((g) => {
    const a = haalAbonnement(g.abonnement), s = T.abonnementStand(a), meteen = g.meteen === true;
    return { titel: meteen ? 'Abonnement meteen stoppen' : 'Abonnement opzeggen voor een klant', knop: meteen ? 'Stop meteen' : 'Zeg op', object: { soort: 'bestelling', id: a.bestelling_id, naam: a.nummer }, gevolgen: [meteen ? 'De toegang stopt meteen, ook als deze maand al is betaald.' : `De klant houdt toegang tot ${s.tot ? toonDag(dagVan(s.tot)) : 'het einde van de betaalde maand'}.`, 'Er wordt niets meer afgeschreven.', 'Lessen die los zijn gekocht, blijven werken.', ...(a.status === 'loopt' ? ['De klant krijgt een mail.'] : []), 'Er gaat niet vanzelf geld terug.'], herstel: 'Nee. De klant kan wel een nieuw abonnement nemen.', ...(meteen && { alternatieven: ['Wil je een gewone opzegging? Kies dan “Opzeggen”. De klant houdt dan de maand die al is betaald.'] }), kan: meteen ? a.status !== 'gestopt' : a.status === 'loopt', waarom: 'Dit abonnement is al gestopt of opgezegd.' };
  }, async (ik, g, waarom) => { const a = haalAbonnement(g.abonnement); await Betalen.stop(a, g.meteen === true ? 'gestopt' : 'opgezegd', waarom); return { voor: { status: a.status }, na: { status: g.meteen === true ? 'gestopt' : 'opgezegd' } }; }, { wacht: true, reden: true }),
  // Een herroeping is iets anders dan opzeggen: de hele koop gaat terug. Jij beslist, want bij een download is de bedenktijd meestal voorbij.
  'winkel-herroeping': actie((g) => {
    const h = haalHerroeping(g.herroeping), ja = kies(g.keuze, ['ja', 'nee'], 'uitkomst') === 'ja', p = rij('SELECT * FROM winkel_betalingen WHERE ref = ?', h.betaal_ref), rest = p ? kanTerug(p) : 0;
    veld(g.tekst, 'bericht aan de koper', { max: 1000 });
    return { titel: ja ? 'Herroeping toekennen' : 'Herroeping afwijzen', knop: ja ? 'Ken toe' : 'Wijs af', object: { soort: 'bestelling', id: h.bestelling_id, naam: h.bestelnummer }, gevolgen: [...(ja ? [rest ? `De eerste betaling gaat terug: ${euro(rest)}.${PROEF ? ' Dit is de testomgeving: er gaat geen echt geld om.' : ''}` : 'Er is niets meer om terug te betalen.', h.soort === 'maand' ? 'Het abonnement en de toegang stoppen meteen.' : 'De toegang tot dit materiaal stopt.'] : ['Er verandert niets aan de bestelling en de toegang.']), 'De koper krijgt jouw bericht per mail.'], herstel: ja ? 'Nee. Een terugbetaling kun je niet ongedaan maken.' : 'Nee, het bericht is dan verstuurd. Je kunt later nog wel geld terugbetalen.', opnieuw: ja && rest > 0, kan: h.status === 'nieuw', waarom: 'Dit verzoek is al afgehandeld.' };
  }, async (ik, g) => {
    const h = haalHerroeping(g.herroeping), ja = g.keuze === 'ja', tekst = veld(g.tekst, 'bericht aan de koper', { max: 1000 });
    if (ja) {
      const p = haalBetaling(h.betaal_ref), rest = kanTerug(p), a = rij('SELECT * FROM winkel_abonnementen WHERE bestelling_id = ?', h.bestelling_id);
      if (rest > 0) await stuurTerug(p, rest);
      if (a && a.status !== 'gestopt') await Betalen.stop(a, 'gestopt', 'herroepen');
    }
    doe("UPDATE winkel_herroepingen SET status = 'afgehandeld', uitkomst = ?, klaar_op = ?, door = ? WHERE id = ?", ja ? 'toegekend' : 'afgewezen', tijd(), ik.id, h.id);
    Post.zetKlaar(h.koper_id, 'herroeping-klaar', { bestelling: h.bestelling_id, uitkomst: tekst }, `herroeping-klaar:${h.id}`);
    return { na: { uitkomst: ja ? 'toegekend' : 'afgewezen' } };
  }, { wacht: true }),

  'winkel-keuren': actie((g) => { const naam = Instel.GOED[g.wat]; if (!naam) throw nietGevonden(); const aan = g.aan !== false; return { titel: aan ? 'Goedkeuren' : 'Goedkeuring weghalen', knop: aan ? 'Ik keur dit goed' : 'Haal weg', object: { soort: 'winkel', id: g.wat, naam }, gevolgen: aan ? [`Je zegt hiermee dat dit klopt: ${naam.toLowerCase()}.`, 'De computer kan niet controleren of een tekst of prijs voldoet aan de wet. Vraag bij twijfel een deskundige.', 'Verander je dit later? Dan vervalt deze goedkeuring vanzelf.'] : ['Op een echte server gaat de verkoop dicht, tot je dit weer goedkeurt.', 'De gratis lessen blijven gewoon werken.'], herstel: 'Ja.' }; },
    (ik, g) => { Instel.keurGoed(ik, g.wat, g.aan !== false); return { na: { [g.wat]: g.aan !== false ? 'goedgekeurd' : 'niet goedgekeurd' } }; }),
  'winkel-pauze': actie((g) => { const aan = g.aan === true; return { titel: aan ? 'Verkoop op pauze' : 'Verkoop weer openen', knop: aan ? 'Zet op pauze' : 'Open de verkoop', object: { soort: 'winkel', id: 'verkoop', naam: 'Online verkoop' }, gevolgen: aan ? ['Niemand kan nog iets kopen of een abonnement nemen.', 'Gratis lessen, eerdere aankopen en lopende abonnementen blijven werken.', 'Lopende abonnementen worden gewoon verlengd.'] : ['Bezoekers kunnen weer kopen, als alles is ingesteld.'], herstel: 'Ja.', kan: Instel.winkel().verkoopPauze !== aan, waarom: 'Dit staat al zo.' }; },
    (ik, g) => { const { revisie: _r, ...w } = Instel.winkel(); Instel.zet('winkel', { ...w, verkoopPauze: g.aan === true }, ik.id); return { na: { pauze: g.aan === true } }; }),
  'winkel-weergave': actie((g) => {
    const naar = kies(g.keuze, ['bibliotheek', 'vorig'], 'weergave'), k = klanten(), n = C.online().length;
    return { titel: naar === 'bibliotheek' ? 'Docentenbibliotheek openen voor bezoekers' : 'Terug naar de vorige weergave', knop: naar === 'bibliotheek' ? 'Open de docentenbibliotheek' : 'Zet de vorige weergave terug', object: { soort: 'winkel', id: 'weergave', naam: 'Openbare weergave' },
      gevolgen: naar === 'bibliotheek' ? ['Bezoekers zien de docentenbibliotheek met losse lessen en lespakketten: zoeken, bekijken, gratis downloaden en kopen.', 'De vorige pagina’s verdwijnen voor bezoekers zonder account. Een oude link naar een les gaat naar dezelfde les in de bibliotheek. Een oude link naar een werkblad geeft een uitlegpagina.', `Wie een account heeft, kan gewoon inloggen. Klassen, QR-codes, resultaten en contracten blijven werken: ${tel(k.docenten, 'docent', 'docenten')} en ${tel(k.leerlingen, 'leerling', 'leerlingen')} in ${tel(k.klassen, 'klas', 'klassen')}.`, ...(k.contracten ? [`${tel(k.contracten, 'school heeft', 'scholen hebben')} een lopend contract. Vertel hun vooraf dat de homepage verandert, en dat ze inloggen via /inloggen.html.`] : []), 'Er wordt niets verwijderd.'] : ['Bezoekers zien weer de vorige homepage, met Grammar, Reading en Writing.', 'De docentenbibliotheek is niet meer te zien. Nieuwe aankopen kunnen dan niet.', 'Wie al iets kocht, kan er nog bij via “Al betaald?”. Lopende abonnementen lopen door.', 'Er wordt niets verwijderd. Lessen, prijzen en bestellingen blijven bewaard.'],
      aantallen: [['Lessen en pakketten online', n], ['Scholen met een lopend contract', k.contracten], ['Klassen', k.klassen]], herstel: 'Ja, met dezelfde schakelaar. Dat werkt meteen.', kan: naar !== Instel.weergave() && (naar === 'vorig' || n > 0), waarom: naar === Instel.weergave() ? 'Deze weergave staat al aan.' : 'Er staat nog geen les of lespakket online. Publiceer er eerst een.' };
  }, (ik, g) => { const oud = Instel.weergave(); Instel.zet('weergave', { keuze: g.keuze }, ik.id); schrijf(ik, 'weergave', 'openbare weergave', { keuze: oud }, { keuze: g.keuze }); return { voor: { weergave: oud }, na: { weergave: g.keuze } }; }, { reden: true }),
});


// ==================== ALLEEN IN DE TESTOMGEVING ====================

const eisProef = (ik) => { eis(ik); if (!proef) throw nietGevonden(); };
function testomgeving(ik) {
  eisProef(ik);
  const alles = Proefbank.alles(), nummerVan = (id) => rij('SELECT nummer FROM winkel_bestellingen WHERE id = ?', id ?? '')?.nummer ?? null;
  return { nu: tijd(), vooruit: Instel.vooruit(), storing: Post.storing.aan, post: Post.testbus().length, dienst: Betalen.dienst().naam,
    betalingen: alles.filter((x) => x.soort === 'betaling').slice(0, 30).map((x) => ({ ref: x.ref, status: x.teruggeboekt ? 'teruggeboekt' : x.status, bedrag: x.bedrag, gemaakt: x.gemaakt, wat: x.omschrijving, kan: Proefbank.bekijk(x.ref).keuzes.filter((k) => k !== 'terugboeking' || !x.teruggeboekt) })),
    abonnementen: alles.filter((x) => x.soort === 'abonnement').map((x) => ({ ref: x.ref, bedrag: x.bedrag, volgende: x.volgende, status: x.status, scenario: x.scenario, nummer: nummerVan(rij('SELECT bestelling_id AS id FROM winkel_abonnementen WHERE abonnement_ref = ?', x.ref)?.id) })) };
}
async function testKlok(ik, { dagen: d }) {
  eisProef(ik);
  if (d === 0) { Instel.zetKlok(0); return { ok: true, nieuw: 0 }; }
  Instel.zetKlok(Instel.vooruit() + getal(d, 'Aantal dagen', { min: 1, max: 400 }) * DAG);
  const nieuw = Proefbank.schrijfAf();
  for (const ref of nieuw) await Betalen.verwerk(ref, 'proefbank');
  await Betalen.bijwerken();
  return { ok: true, nieuw: nieuw.length };
}
async function testBetaling(ik, { ref, keuze }) { eisProef(ik); Proefbank.kies(String(ref), kies(keuze, [...Object.keys(Proefbank.KEUZES), 'terugboeking'], 'keuze')); await Betalen.verwerk(String(ref), 'proefbank'); return { ok: true }; }
const testScenario = (ik, { ref, scenario }) => { eisProef(ik); Proefbank.zetScenario(String(ref), scenario); return { ok: true }; };
async function testStoring(ik, { aan }) { eisProef(ik); Post.zetStoring(aan === true); if (aan !== true) await Post.opnieuw(); return { ok: true }; }

module.exports = { aanbod, bestellingen, abonnementen, bestelling, controleer, postOpnieuw, signalen, signaallijst, overzicht, cijfers, instellingen, bewaar, weergave, testomgeving, testKlok, testBetaling, testScenario, testStoring, staatBuiten };
