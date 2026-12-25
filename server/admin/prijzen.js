'use strict';

// Beheer: prijzen en pakketten. Dit is de enige plek waar prijzen staan.
// De openbare prijspagina, de calculator, de offertes en de toegang lezen allemaal hieruit.
//
//   concept    je bent hem nog aan het maken. Niemand anders ziet hem.
//   vast       hij geldt vanaf de ingangsdatum en verandert nooit meer. Ligt die datum later? Dan is hij "ingepland".
//
// Een offerte en een contract nemen de prijs en de functies over. Een nieuwe prijslijst verandert daar niets aan.

const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nu, nietGevonden } = require('../hulp');
const { mis, weiger, veld, centen, getal, dag, eisRevisie, vandaag, toonDag, toonGeld, plusDagen } = require('./basis');
const { eis, eisEen } = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');
const { FUNCTIES, VOLGORDE, PAKKETNAAM } = require('./functies');

// De eerste prijslijst. Alles bij Essential zit ook in Professional, en alles van Professional zit ook in Premium.
const tot = (pakket) => Object.entries(FUNCTIES).filter(([, f]) => VOLGORDE.indexOf(f.pakket) <= VOLGORDE.indexOf(pakket)).map(([naam]) => naam);
const EERSTE = [
  { sleutel: 'essential', naam: 'Essential', uitleg: 'De basis voor elke les Engels: de vier vaardigheden, grammatica en woordenschat, met klassen, opdrachten en feedback.', prijs: 795 },
  { sleutel: 'professional', naam: 'Professional', uitleg: 'Alles van Essential, plus materiaal om te downloaden, opdrachtgeneratoren, toetsen en rubrics.', prijs: 1295 },
  { sleutel: 'premium', naam: 'Premium', uitleg: 'Alles van Professional, plus AI-schrijfbeoordeling, AI-differentiatie en verdiepende analyses, binnen een limiet per school.', prijs: 1795 },
].map((p) => ({ ...p, functies: tot(p.sleutel), minimum: 100 }));

function zetEerste() {
  if (rij('SELECT 1 FROM prijslijsten')) return;
  doe("INSERT INTO prijslijsten (id, naam, status, ingang, pakketten, reden, gemaakt, vastgelegd_op) VALUES (?, 'Eerste prijslijst', 'vast', ?, ?, 'Aangemaakt met de prijzen uit de opdracht.', ?, ?)", nieuwId(), vandaag(), JSON.stringify(EERSTE), nu(), nu());
}

const lees = (l) => l && { ...l, pakketten: JSON.parse(l.pakketten) };
const geldig = (d = vandaag()) => lees(rij("SELECT * FROM prijslijsten WHERE status = 'vast' AND ingang <= ? ORDER BY ingang DESC, vastgelegd_op DESC LIMIT 1", d));
const haal = (id) => { const l = lees(rij('SELECT * FROM prijslijsten WHERE id = ?', String(id ?? ''))); if (!l) throw nietGevonden(); return l; };
const pakketUit = (lijst, sleutel) => { const p = lijst.pakketten.find((x) => x.sleutel === sleutel); if (!p) throw mis('Kies een pakket.'); return p; };

// De calculator. Het grootste aantal telt: wat je wilt, of het minimum. Alles in hele eurocenten.
function bereken(pakket, gevraagd) {
  const plaatsen = Math.max(gevraagd, pakket.minimum);
  return { gevraagd, minimum: pakket.minimum, plaatsen, opgehoogd: plaatsen > gevraagd, prijs: pakket.prijs, bedrag: plaatsen * pakket.prijs };
}

// Voor de openbare prijspagina: alleen wat nu geldt
function openbaar() {
  const l = geldig();
  return { ingang: l.ingang, exclBtw: true, pakketten: l.pakketten.map((p) => ({ sleutel: p.sleutel, naam: p.naam, uitleg: p.uitleg, prijs: p.prijs, minimum: p.minimum, functies: p.functies.filter((f) => FUNCTIES[f]).map((f) => ({ naam: FUNCTIES[f].naam, nog: Boolean(FUNCTIES[f].nog), ai: Boolean(FUNCTIES[f].ai) })) })) };
}
function rekenOpenbaar(body) {
  const gevraagd = getal(body.leerlingen, 'Aantal leerlingen', { min: 1, max: 100000 });
  return bereken(pakketUit(geldig(), body.pakket), gevraagd);
}

const AANTALLEN = [100, 300, 1000];
const standVan = (l, nuGeldig) => (l.status === 'concept' ? 'concept' : l.status === 'ingetrokken' ? 'ingetrokken' : l.ingang > vandaag() ? 'ingepland' : l.id === nuGeldig?.id ? 'geldig' : 'verlopen');
function overzicht(ik) {
  eisEen(ik, ['prijzen', 'financien']);
  const nuGeldig = geldig();
  return {
    functies: Object.entries(FUNCTIES).map(([sleutel, f]) => ({ sleutel, naam: f.naam, nog: Boolean(f.nog), ai: Boolean(f.ai) })), geldig: nuGeldig?.id,
    lijsten: rijen('SELECT * FROM prijslijsten ORDER BY ingang DESC, gemaakt DESC').map(lees).map((l) => ({ id: l.id, naam: l.naam, ingang: l.ingang, reden: l.reden, revisie: l.revisie, stand: standVan(l, nuGeldig), pakketten: l.pakketten, voorbeelden: l.pakketten.map((p) => ({ naam: p.naam, sleutel: p.sleutel, bedragen: AANTALLEN.map((n) => bereken(p, n)) })) })),
  };
}

function leesPakketten(lijst) {
  if (!Array.isArray(lijst) || lijst.length !== VOLGORDE.length) throw mis('Een prijslijst heeft drie pakketten.');
  return VOLGORDE.map((sleutel) => {
    const p = lijst.find((x) => x?.sleutel === sleutel) ?? {};
    const functies = Object.keys(FUNCTIES).filter((f) => (Array.isArray(p.functies) ? p.functies : []).includes(f));
    if (!functies.length) throw mis(`Kies minstens één functie bij ${PAKKETNAAM[sleutel]}.`);
    return { sleutel, naam: veld(p.naam, 'naam van het pakket', { max: 40 }), uitleg: veld(p.uitleg, 'uitleg bij het pakket', { max: 400 }), prijs: centen(p.prijs, `Prijs van ${PAKKETNAAM[sleutel]}`, { min: 0, max: 1000000 }), minimum: getal(p.minimum, `Minimum van ${PAKKETNAAM[sleutel]}`, { min: 1, max: 10000 }), functies };
  });
}
// Een nieuw concept begint altijd als kopie van de lijst die nu geldt
function maakConcept(ik, body) {
  eis(ik, 'prijzen');
  const id = nieuwId(), bron = body.van ? haal(body.van) : geldig();
  samen(() => { doe("INSERT INTO prijslijsten (id, naam, status, ingang, pakketten, gemaakt, gemaakt_door) VALUES (?, ?, 'concept', ?, ?, ?, ?)", id, veld(body.naam, 'naam van de prijslijst', { max: 80 }), dag(body.ingang, 'Ingangsdatum'), JSON.stringify(bron.pakketten), nu(), ik.id); leg(ik, { handeling: 'prijslijst als concept gemaakt', soort: 'prijslijst', id }); });
  return { id };
}
function bewaarConcept(ik, id, body) {
  eis(ik, 'prijzen');
  const oud = haal(id);
  if (oud.status !== 'concept') throw weiger(409, 'vast', 'Deze prijslijst ligt vast. Maak een nieuw concept.');
  eisRevisie(oud, body.revisie);
  const pakketten = leesPakketten(body.pakketten);
  samen(() => {
    doe('UPDATE prijslijsten SET naam = ?, ingang = ?, pakketten = ?, reden = ?, revisie = revisie + 1 WHERE id = ?', veld(body.naam, 'naam van de prijslijst', { max: 80 }), dag(body.ingang, 'Ingangsdatum'), JSON.stringify(pakketten), veld(body.reden, 'reden', { max: 300, leeg: true }), id);
    leg(ik, { handeling: 'concept van prijslijst gewijzigd', soort: 'prijslijst', id, voor: prijsKort(oud.pakketten), na: prijsKort(pakketten) });
  });
  return { revisie: oud.revisie + 1 };
}
const prijsKort = (pakketten) => Object.fromEntries(pakketten.map((p) => [p.naam, `${toonGeld(p.prijs)}, minimaal ${p.minimum}`]));

// Wat betekent dit voor nieuwe offertes en voor scholen die er al zijn?
function gevolgen(nieuw) {
  const oud = geldig(nieuw.ingang <= vandaag() ? vandaag() : plusDagen(nieuw.ingang, -1));
  const tel = (sql, ...w) => rij(sql, ...w).n;
  return {
    regels: [`${nieuw.ingang > vandaag() ? `Tot ${toonDag(nieuw.ingang)} verandert er niets op de prijspagina.` : 'De prijspagina en de calculator gebruiken deze prijzen meteen.'}`,
      ...nieuw.pakketten.map((p) => { const o = oud.pakketten.find((x) => x.sleutel === p.sleutel); const erbij = p.functies.filter((f) => !o.functies.includes(f)), weg = o.functies.filter((f) => !p.functies.includes(f)); return `${p.naam}: ${o.prijs === p.prijs ? `blijft ${toonGeld(p.prijs)}` : `van ${toonGeld(o.prijs)} naar ${toonGeld(p.prijs)}`} per leerling, minimaal ${p.minimum}${o.minimum === p.minimum ? '' : ` (was ${o.minimum})`}.${erbij.length ? ` Erbij: ${erbij.map((f) => FUNCTIES[f].naam).join(', ')}.` : ''}${weg.length ? ` Weg: ${weg.map((f) => FUNCTIES[f].naam).join(', ')}.` : ''}`; }),
      'Nieuwe offertes die je na de ingangsdatum maakt, krijgen deze prijzen.', 'Bestaande offertes en contracten houden hun eigen prijs, pakket en functies.'],
    aantallen: [['Open offertes die gelijk blijven', tel("SELECT COUNT(*) AS n FROM offertes WHERE status IN ('concept', 'verstuurd', 'akkoord')")], ['Lopende contracten die gelijk blijven', tel("SELECT COUNT(*) AS n FROM contracten WHERE status IN ('actief', 'goedgekeurd') AND soort = 'betaald'")], ['Contracten die na de ingangsdatum aflopen', tel("SELECT COUNT(*) AS n FROM contracten WHERE status = 'actief' AND soort = 'betaald' AND eind_op >= ?", nieuw.ingang)]],
  };
}
voegToe({
  'prijslijst-vastleggen': {
    kijk(ik, { prijslijst }) {
      eis(ik, 'prijzen');
      const l = haal(prijslijst), g = gevolgen(l), later = l.ingang > vandaag();
      return { titel: later ? 'Prijswijziging inplannen' : 'Prijswijziging laten ingaan', knop: later ? 'Plan de prijslijst in' : 'Laat de prijslijst ingaan', object: { soort: 'prijslijst', id: l.id, naam: `${l.naam}, vanaf ${toonDag(l.ingang)}` }, gevolgen: g.regels, aantallen: g.aantallen,
        herstel: later ? `Ja, tot ${toonDag(l.ingang)} kun je hem intrekken.` : 'Ja, met een nieuwe prijslijst. Offertes van vandaag houden dan wel deze prijs.', alternatieven: ['Een andere prijs voor één school leg je vast in de offerte van die school.'],
        kan: l.status === 'concept' && l.ingang >= vandaag() && !rij("SELECT 1 FROM prijslijsten WHERE status = 'vast' AND ingang = ? AND ingang > ?", l.ingang, vandaag()), waarom: l.status !== 'concept' ? 'Deze prijslijst ligt al vast.' : l.ingang < vandaag() ? 'De ingangsdatum ligt in het verleden. Kies vandaag of later.' : 'Er is al een prijslijst ingepland op deze datum.' };
    },
    doe(ik, { prijslijst }, reden) { const oud = geldig(); doe("UPDATE prijslijsten SET status = 'vast', vastgelegd_op = ?, reden = ?, revisie = revisie + 1 WHERE id = ?", nu(), reden, prijslijst); const l = haal(prijslijst); return { voor: prijsKort(oud.pakketten), na: { ...prijsKort(l.pakketten), ingang: l.ingang } }; },
  },
  'prijslijst-intrekken': {
    kijk(ik, { prijslijst }) {
      eis(ik, 'prijzen');
      const l = haal(prijslijst);
      return { titel: 'Prijslijst intrekken', knop: 'Trek de prijslijst in', object: { soort: 'prijslijst', id: l.id, naam: l.naam }, gevolgen: ['Deze prijslijst gaat niet in. De huidige prijzen blijven gelden.'], herstel: 'Ja. Je kunt er een nieuw concept van maken.', kan: l.status === 'concept' || (l.status === 'vast' && l.ingang > vandaag()), waarom: 'Deze prijslijst is al ingegaan. Maak een nieuwe prijslijst om iets te veranderen.' };
    },
    doe(ik, { prijslijst }) { doe("UPDATE prijslijsten SET status = 'ingetrokken', revisie = revisie + 1 WHERE id = ?", prijslijst); return { na: { stand: 'ingetrokken' } }; },
  },
});

module.exports = { zetEerste, geldig, haal, pakketUit, bereken, openbaar, rekenOpenbaar, overzicht, maakConcept, bewaarConcept, AANTALLEN };
