'use strict';

// Beheer: het overzicht. Wat heeft nu aandacht nodig?
//
//   tegels       een getal per onderwerp. Het getal komt uit precies de lijst die opent als je erop klikt.
//   actielijst   per melding: welke school, waarom, vóór wanneer, en wat je kunt doen
//
// "0" betekent: gekeken, en er is niets. "Onbekend" betekent: nog niet gekeken. "Niet gekoppeld" betekent: dit kan nog niet.

const { rij, rijen, doe, samen } = require('../database');
const { nu, nietGevonden } = require('../hulp');
const { kies, dag, eindVan, dagVan, vandaag, plusDagen, tel, toonDag, toonGeld } = require('./basis');
const { heeft } = require('./rechten');
const { leg } = require('./logboek');
const Verkoop = require('./verkoop');
const Geld = require('./geld');
const Support = require('./support');
const Bibliotheek = require('./bibliotheek');
const Generators = require('./generators');
const Systeem = require('./systeem');
const Privacy = require('./privacy');
const Winkel = require('../winkel/beheer');

const een = (...rechten) => (ik) => rechten.some((r) => heeft(ik, r));
const CONTRACT = een('licenties', 'financien', 'schoolzicht', 'scholen');
// Elke tegel: naam, wie hem ziet, welke pagina met welk filter, en de lijst zelf
const TEGELS = [
  { sleutel: 'winkel', naam: 'Docenten\u00ADbibliotheek: aandacht nodig', mag: een('winkel'), pagina: 'winkel', filter: {}, lijst: Winkel.signaallijst },
  { sleutel: 'aanvragen', naam: 'Nieuwe aanvragen', mag: een('financien', 'licenties'), pagina: 'aanvragen', filter: { status: 'nieuw' }, lijst: Verkoop.aanvragen },
  { sleutel: 'support', naam: 'Onbeantwoorde vragen', mag: een('support'), pagina: 'meldingen', filter: { status: 'onbeantwoord' }, lijst: Support.lijst },
  { sleutel: 'eind7', naam: 'Loopt af binnen 7 dagen', mag: CONTRACT, pagina: 'contracten', filter: { aflopend: '7' }, lijst: Verkoop.contracten },
  { sleutel: 'eind30', naam: 'Loopt af binnen 30 dagen', mag: CONTRACT, pagina: 'contracten', filter: { aflopend: '30' }, lijst: Verkoop.contracten },
  { sleutel: 'eind60', naam: 'Loopt af binnen 60 dagen', mag: CONTRACT, pagina: 'contracten', filter: { aflopend: '60' }, lijst: Verkoop.contracten },
  { sleutel: 'plaatsen', naam: 'Weinig vrije plaatsen', mag: CONTRACT, pagina: 'contracten', filter: { weinig: '1' }, lijst: Verkoop.contracten },
  { sleutel: 'telaat', naam: 'Achterstallige facturen', mag: een('financien'), pagina: 'facturen', filter: { stand: 'telaat' }, lijst: Geld.facturen },
  { sleutel: 'controle', naam: 'Lessen ter controle', mag: een('publicatie'), pagina: 'bibliotheek', filter: { status: 'controle' }, lijst: Bibliotheek.lijst },
  { sleutel: 'limieten', naam: 'AI-limiet bijna bereikt', mag: een('generators'), pagina: 'limieten', filter: { bijna: '1' }, lijst: Generators.limieten },
  { sleutel: 'taken', naam: 'Mislukte taken', mag: een('instellingen'), pagina: 'taken', filter: { stand: 'mislukt' }, lijst: Systeem.taken },
  { sleutel: 'privacy', naam: 'Open privacyverzoeken', mag: een('logboek'), pagina: 'privacy', filter: {}, lijst: Privacy.verzoeken },
];
function tegels(ik, vraag) {
  const school = vraag.school ? { school: vraag.school } : {};
  const uit = TEGELS.filter((t) => t.mag(ik)).map((t) => { const filter = { ...t.filter, ...(ZONDER_SCHOOL.includes(t.sleutel) ? {} : school) }, aantal = t.lijst(ik, filter).totaal; return { sleutel: t.sleutel, naam: t.naam, aantal, stand: 'bekend', naar: { pagina: t.pagina, filter }, uitleg: t.sleutel === 'limieten' && !rij('SELECT 1 FROM limieten') ? 'Er is nog geen limiet ingesteld.' : '' }; });
  // De downloads tellen we niet bij elke klik. Daar is een taak voor.
  if (heeft(ik, 'instellingen')) { const d = Systeem.laatste('downloads'); uit.push({ sleutel: 'downloads', naam: 'Gebroken downloads', aantal: d?.uitkomst ? d.uitkomst.kapot.length : null, stand: d?.uitkomst ? 'bekend' : 'onbekend', naar: { pagina: 'downloads-controle' }, uitleg: d ? `Gecontroleerd op ${toonDag(dagVan(d.klaar_op))}.` : 'Nog niet gecontroleerd.' }); }
  return uit;
}

// ---------- De actielijst ----------
// De sleutel verandert mee met de gegevens. Handel je iets af en verandert het later weer? Dan komt het terug.

const ZONDER_SCHOOL = ['winkel', 'controle', 'taken'];   // deze lijsten horen niet bij een school
const STAP = {
  winkel: (s) => ({ sleutel: s.sleutel, soort: s.soort, school: null, reden: s.tekst, datum: null, actie: s.actie, naar: s.naar }),
  aanvragen: (a) => ({ sleutel: `aanvraag:${a.id}:${a.status}:${a.vervolg ?? ''}`, soort: 'Aanvraag', school: a.schoolNaam, reden: `${a.nummer}: nieuwe aanvraag voor ${{ pilot: 'een pilot', offerte: 'een offerte', uitbreiding: 'meer plaatsen', vraag: 'informatie' }[a.soort]}`, datum: a.vervolg ?? plusDagen(dagVan(a.gemaakt), 3), actie: a.actie || 'Neem contact op', naar: { pagina: 'aanvraag', id: a.id } }),
  support: (t) => ({ sleutel: `ticket:${t.id}:${t.gewijzigd}`, soort: 'Vraag', school: t.school, reden: `${t.nummer}: ${t.onderwerp}`, datum: t.vervolg ?? plusDagen(dagVan(t.gemaakt), 2), actie: 'Geef antwoord', naar: { pagina: 'melding', id: t.id } }),
  eind60: (c) => ({ sleutel: `contract-eind:${c.id}:${c.eind}`, soort: c.soort === 'pilot' ? 'Pilot' : 'Contract', school: c.school, reden: `${c.nummer} loopt af ${c.dagen === 0 ? 'vandaag' : `over ${tel(c.dagen, 'dag', 'dagen')}`}`, datum: c.eind, actie: c.soort === 'pilot' ? 'Bespreek de pilot en maak een offerte' : 'Leg een verlenging vast', naar: { pagina: 'contract', id: c.id } }),
  plaatsen: (c) => ({ sleutel: `weinig:${c.id}:${c.plaatsen}`, soort: 'Plaatsen', school: c.school, reden: `Nog ${tel(Math.max(0, c.plaatsen - c.bezet), 'plaats', 'plaatsen')} vrij van de ${c.plaatsen} (${c.nummer})`, datum: c.eind, actie: 'Maak plaatsen vrij of breid uit', naar: { pagina: 'contract', id: c.id } }),
  telaat: (f) => ({ sleutel: `factuur:${f.id}:${f.verval}:${f.open}`, soort: 'Betaling', school: f.school, reden: `Factuur ${f.nummer}: nog ${toonGeld(f.open)} open`, datum: f.verval, actie: 'Controleer de betaling of neem contact op', naar: { pagina: 'factuur', id: f.id } }),
  controle: (b) => ({ sleutel: `les:${b.id}:${b.gewijzigd}`, soort: 'Les', school: null, reden: `“${b.titel}” staat klaar voor controle`, datum: null, actie: 'Bekijk en publiceer de les', naar: { pagina: 'les', id: b.id } }),
  limieten: (l) => ({ sleutel: `limiet:${l.schoolId}:${l.functie}:${l.naam}:${l.aantal}`, soort: 'AI-limiet', school: l.school, reden: `${l.functieNaam}: ${l.gebruikt} van ${l.aantal} gebruikt in ${l.naam}`, datum: null, actie: l.over ? 'Overleg met de school' : 'Verhoog de limiet of wacht op de volgende periode', naar: { pagina: 'limieten', filter: { school: l.schoolId } } }),
  taken: (t) => ({ sleutel: `taak:${t.id}`, soort: 'Taak', school: null, reden: `${t.naam}: ${t.melding}`, datum: null, actie: t.herhaal ? 'Los het op en probeer het opnieuw' : 'Bekijk wat er misging', naar: { pagina: 'taken', filter: { stand: 'mislukt' } } }),
  privacy: (p) => ({ sleutel: `privacy:${p.id}:${p.uiterlijk}`, soort: 'Privacy', school: p.school, reden: `${p.nummer}: verzoek om ${p.soort}`, datum: p.uiterlijk, actie: 'Handel het verzoek af', naar: { pagina: 'privacyverzoek', id: p.id } }),
};
// Een schoolbeheerder kan niet alles zelf. Dan staat er wat die persoon wél kan doen.
const BIJ_SCHOOL = {
  eind60: (c) => (c.soort === 'pilot' ? 'Vertel English Hub of je verder wilt' : 'Overleg met English Hub over een verlenging'),
  plaatsen: () => 'Maak plaatsen vrij, of vraag meer plaatsen aan',
};
// De medewerkers van het platform delen één actielijst. Een schoolbeheerder heeft een eigen lijst:
// zet die iets op “klaar”, dan blijft het bij jou gewoon staan.
const ruimte = (ik) => (ik.beheer.alleenSchool ? 'school|' : '');
function alleActies(ik, vraag) {
  const school = vraag.school ? { school: vraag.school } : {}, uit = [];
  for (const t of TEGELS) if (STAP[t.sleutel] && t.mag(ik)) for (const r of t.lijst(ik, { ...t.filter, ...(ZONDER_SCHOOL.includes(t.sleutel) ? {} : school), alles: true }).rijen.slice(0, 300)) uit.push({ ...STAP[t.sleutel](r), ...(ik.beheer.alleenSchool && BIJ_SCHOOL[t.sleutel] && { actie: BIJ_SCHOOL[t.sleutel](r) }) });
  // Een wijziging of pilot die vastloopt, zie je niet in een gewone lijst
  if (heeft(ik, 'licenties')) for (const w of rijen("SELECT w.id, w.melding, w.ingang, c.id AS contract, c.nummer, c.school_id, s.naam AS school FROM contractwijzigingen w JOIN contracten c ON c.id = w.contract_id JOIN scholen s ON s.id = c.school_id WHERE w.status = 'vastgelopen'").filter((x) => require('./rechten').mag(ik, 'licenties', x.school_id) && (!vraag.school || x.school_id === vraag.school))) uit.push({ sleutel: `wijziging:${w.id}`, soort: 'Contract', school: w.school, reden: `${w.nummer}: een geplande wijziging lukte niet. ${w.melding}`, datum: w.ingang, actie: 'Los het op en plan de wijziging opnieuw', naar: { pagina: 'contract', id: w.contract } });
  return uit;
}
function actielijst(ik, vraag) {
  const keuzes = new Map(rijen('SELECT k.*, u.name AS wie FROM signaalkeuzes k LEFT JOIN user u ON u.id = k.door').map((k) => [k.sleutel, k]));
  const alle = alleActies(ik, vraag).map((a) => { const k = keuzes.get(ruimte(ik) + a.sleutel), later = k?.keuze === 'later' && k.tot > nu(); return { ...a, telaat: Boolean(a.datum && a.datum < vandaag()), stand: k?.keuze === 'klaar' ? 'klaar' : later ? 'later' : 'open', ...(later && { tot: k.tot }), ...(k && { door: k.wie }) }; });
  const toon = ['klaar', 'later'].includes(vraag.toon) ? vraag.toon : 'open';
  return { toon, aantallen: { open: alle.filter((a) => a.stand === 'open').length, later: alle.filter((a) => a.stand === 'later').length, klaar: alle.filter((a) => a.stand === 'klaar').length }, acties: alle.filter((a) => a.stand === toon).sort((a, b) => (a.datum ?? '9999').localeCompare(b.datum ?? '9999')).slice(0, 100) };
}
// Afhandelen of uitstellen. Dat verandert alleen deze lijst, niet het contract of de factuur zelf.
function zet(ik, body) {
  const keuze = kies(body.keuze, ['klaar', 'later', 'open'], 'keuze'), sleutel = String(body.sleutel ?? '');
  const actie = alleActies(ik, {}).find((a) => a.sleutel === sleutel);
  if (!actie) throw nietGevonden();   // deze melding bestaat niet meer, of je mag hem niet zien
  const tot = keuze === 'later' ? eindVan(dag(body.tot, 'Uitstellen tot')) : null;
  samen(() => {
    if (keuze === 'open') doe('DELETE FROM signaalkeuzes WHERE sleutel = ?', ruimte(ik) + sleutel);
    else doe('INSERT INTO signaalkeuzes (sleutel, keuze, tot, door, op) VALUES (?, ?, ?, ?, ?) ON CONFLICT (sleutel) DO UPDATE SET keuze = excluded.keuze, tot = excluded.tot, door = excluded.door, op = excluded.op', ruimte(ik) + sleutel, keuze, tot, ik.id, nu());
    leg(ik, { handeling: { klaar: 'actie afgehandeld', later: 'actie uitgesteld', open: 'actie teruggezet' }[keuze], soort: 'actie', id: sleutel.split(':')[1] ?? null, na: { reden: actie.reden.slice(0, 200) } });
  });
  return { ok: true };
}
const overzicht = (ik, vraag) => ({ tegels: tegels(ik, vraag), lijst: actielijst(ik, vraag), nu: nu() });

module.exports = { overzicht, zet };
