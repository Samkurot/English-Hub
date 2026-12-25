'use strict';

// Beheer: facturen, betalingen en het financieel overzicht.
//
// English Hub maakt zelf geen facturen en int geen geld. Je maakt de factuur in je eigen boekhouding. Hier leg je vast
// welk nummer hij heeft, hoeveel het is en wat er is betaald. Er is geen betaalprovider gekoppeld: elke betaling is
// dus met de hand ingevoerd, en dat staat er ook bij.
//
// Een betaling verandert nooit. Klopt er iets niet, dan komt er een correctieregel bij. Zo blijft de historie compleet.

const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nu, nietGevonden } = require('../hulp');
const { mis, weiger, veld, schoon, centen, dag, blader, vandaag, toonDag, toonGeld, plusDagen } = require('./basis');
const { eis, mag, eisGrens } = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');
const Instellen = require('./instellen');
const Verkoop = require('./verkoop');

const TOTAAL = '(f.bedrag + COALESCE(f.btw, 0))';
const BETAALD = '(SELECT COALESCE(SUM(b.bedrag), 0) FROM betalingen b WHERE b.factuur_id = f.id)';
const stand = (f) => (f.status === 'geannuleerd' ? 'geannuleerd' : f.betaald >= f.totaal ? 'betaald' : f.verval_op < vandaag() ? 'te laat' : f.betaald > 0 ? 'deels betaald' : 'open');
const netjes = (f) => ({ id: f.id, nummer: f.nummer, school: f.school, schoolId: f.school_id, contract: f.contract, contractId: f.contract_id, bedrag: f.bedrag, btw: f.btw, totaal: f.totaal, betaald: f.betaald, open: f.status === 'geannuleerd' ? 0 : f.totaal - f.betaald, datum: f.datum, verval: f.verval_op, stand: stand(f), opmerking: f.opmerking, revisie: f.revisie });
const KIES = `f.*, ${TOTAAL} AS totaal, ${BETAALD} AS betaald, s.naam AS school, c.nummer AS contract`;
const VAN = 'facturen f JOIN scholen s ON s.id = f.school_id JOIN contracten c ON c.id = f.contract_id';

// "som" zegt wat we optellen: het bedrag zonder btw, of wat er nog open staat
function facturen(ik, vraag, som = `CASE WHEN f.status = 'geannuleerd' THEN 0 ELSE f.bedrag END`) {
  const g = eisGrens(ik, 'financien'), waar = [g.sql('f.school_id')], waarden = [...g.waarden];
  const filter = (sql, ...w) => { waar.push(sql); waarden.push(...w); };
  if (vraag.school) filter('f.school_id = ?', vraag.school);
  if (vraag.stand === 'openstaand') filter(`f.status = 'verstuurd' AND ${BETAALD} < ${TOTAAL}`);
  else if (vraag.stand === 'telaat') filter(`f.status = 'verstuurd' AND ${BETAALD} < ${TOTAAL} AND f.verval_op < ?`, vandaag());
  else if (vraag.stand === 'betaald') filter(`f.status = 'verstuurd' AND ${BETAALD} >= ${TOTAAL}`);
  else if (vraag.stand === 'geannuleerd') filter("f.status = 'geannuleerd'");
  else if (vraag.stand === 'geldig') filter("f.status = 'verstuurd'");
  if (vraag.van) filter('f.datum >= ?', vraag.van);
  if (vraag.tot) filter('f.datum <= ?', vraag.tot);
  const uit = blader(vraag, { kies: KIES, van: VAN, waar, waarden, zoekIn: ['f.nummer', 's.naam', 'c.nummer'], som, sorteer: { nummer: 'f.nummer', school: 's.naam COLLATE NOCASE', datum: 'f.datum', verval: 'f.verval_op', bedrag: 'f.bedrag' }, standaard: 'verval' });
  return { ...uit, rijen: uit.rijen.map(netjes) };
}
function haal(ik, id) {
  const f = rij(`SELECT ${KIES} FROM ${VAN} WHERE f.id = ?`, String(id ?? ''));
  if (!f || !mag(ik, 'financien', f.school_id)) throw nietGevonden();
  return f;
}
const regels = (id) => rijen(`SELECT b.id, b.bedrag, b.op, b.bron, b.kenmerk, b.corrigeert, b.reden, b.gemaakt, u.name AS door, b.bedrag + (SELECT COALESCE(SUM(x.bedrag), 0) FROM betalingen x WHERE x.corrigeert = b.id) AS stand
  FROM betalingen b LEFT JOIN user u ON u.id = b.gemaakt_door WHERE b.factuur_id = ? ORDER BY b.gemaakt`, id);
const toon = (ik, id) => { const f = haal(ik, id); return { ...netjes(f), betalingen: regels(f.id), provider: { gekoppeld: false, uitleg: 'Er is geen betaalprovider gekoppeld. Alle betalingen zijn met de hand ingevoerd.' } }; };
const vanContract = (contractId) => rijen(`SELECT ${KIES} FROM ${VAN} WHERE f.contract_id = ? ORDER BY f.datum DESC`, contractId).map(netjes);

// Een factuur registreren zegt niets over betalen: de factuur staat daarna gewoon open
function registreer(ik, body) {
  const c = rij('SELECT * FROM contracten WHERE id = ?', String(body.contract ?? ''));
  if (!c || !mag(ik, 'financien', c.school_id)) throw nietGevonden();
  if (c.soort === 'pilot') throw mis('Een pilot is gratis. Daar hoort geen factuur bij.');
  if (!['goedgekeurd', 'actief', 'beeindigd'].includes(c.status)) throw mis('Bij dit contract kan geen factuur horen.');
  const nummer = veld(body.nummer, 'factuurnummer', { max: 60 }), bedrag = centen(body.bedrag, 'Bedrag zonder btw', { min: 1 });
  const datum = dag(body.datum, 'Factuurdatum'), verval = dag(body.verval, 'Vervaldatum');
  if (verval < datum) throw mis('De vervaldatum ligt voor de factuurdatum.');
  if (rij('SELECT 1 FROM facturen WHERE nummer = ? COLLATE NOCASE', nummer)) throw weiger(409, 'bestaat', 'Dit factuurnummer is al geregistreerd.');
  const btw = Instellen.lees('btw'), id = nieuwId();   // alleen een btw-percentage dat jij hebt bevestigd
  samen(() => {
    doe("INSERT INTO facturen (id, nummer, school_id, contract_id, bedrag, btw, datum, verval_op, status, opmerking, gemaakt, gemaakt_door) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'verstuurd', ?, ?, ?)", id, nummer, c.school_id, c.id, bedrag, btw.bevestigd ? Math.round(bedrag * btw.procent / 100) : null, datum, verval, veld(body.opmerking, 'opmerking', { max: 300, leeg: true }), nu(), ik.id);
    leg(ik, { handeling: 'factuur geregistreerd', soort: 'factuur', id, school: c.school_id, na: { nummer, bedrag, verval } });
  });
  return { id };
}
function betaal(ik, id, body) {
  const f = haal(ik, id);
  if (f.status === 'geannuleerd') throw mis('Deze factuur is geannuleerd.');
  const bedrag = centen(body.bedrag, 'Betaald bedrag', { min: 1 }), op = dag(body.op, 'Betaaldatum'), kenmerk = veld(body.kenmerk, 'kenmerk van de betaling', { max: 100 });
  if (op > vandaag()) throw mis('De betaaldatum ligt in de toekomst.');
  // Hetzelfde kenmerk bij dezelfde factuur is dezelfde betaling. Die boeken we nooit twee keer.
  const al = rij('SELECT * FROM betalingen WHERE factuur_id = ? AND kenmerk = ?', f.id, kenmerk);
  if (al) { if (al.bedrag === bedrag) return { ok: true, dubbel: true }; throw weiger(409, 'dubbel', `Er is al een betaling met dit kenmerk, van ${toonGeld(al.bedrag)}. Is dat bedrag fout? Maak dan een correctie.`); }
  if (f.betaald + bedrag > f.totaal) throw weiger(409, 'te-veel', `Er staat nog ${toonGeld(f.totaal - f.betaald)} open. Dit bedrag is hoger. Controleer het bedrag.`);
  samen(() => {
    doe("INSERT INTO betalingen (id, factuur_id, bedrag, op, bron, kenmerk, gemaakt, gemaakt_door) VALUES (?, ?, ?, ?, 'handmatig', ?, ?, ?)", nieuwId(), f.id, bedrag, op, kenmerk, nu(), ik.id);
    leg(ik, { handeling: 'betaling met de hand geregistreerd', soort: 'factuur', id: f.id, school: f.school_id, voor: { betaald: f.betaald }, na: { betaald: f.betaald + bedrag } });
  });
  return { ok: true, dubbel: false };
}

voegToe({
  'betaling-corrigeren': {
    kijk(ik, { betaling, bedrag }) {
      const b = rij('SELECT * FROM betalingen WHERE id = ?', String(betaling ?? ''));
      if (!b || b.corrigeert) throw nietGevonden();
      const f = haal(ik, b.factuur_id), nuBedrag = regels(f.id).find((r) => r.id === b.id).stand, goed = centen(bedrag, 'Het juiste bedrag');
      const betaald = f.betaald - nuBedrag + goed;
      return { titel: 'Betaling corrigeren', knop: 'Maak de correctie', school: { id: f.school_id, naam: f.school }, object: { soort: 'factuur', id: f.id, naam: f.nummer }, gevolgen: [`Deze betaling gaat van ${toonGeld(nuBedrag)} naar ${toonGeld(goed)}.`, `Op factuur ${f.nummer} staat daarna ${toonGeld(f.totaal - betaald)} open.`, 'De oude regel blijft staan. Er komt een correctieregel bij.'], herstel: 'Ja, met een nieuwe correctie.', kan: goed !== nuBedrag && betaald <= f.totaal, waarom: goed === nuBedrag ? 'Dit is al het bedrag van deze betaling.' : 'Dan is er meer betaald dan de factuur groot is.' };
    },
    doe(ik, { betaling, bedrag }, reden) {
      const b = rij('SELECT * FROM betalingen WHERE id = ?', betaling), nuBedrag = regels(b.factuur_id).find((r) => r.id === b.id).stand, goed = centen(bedrag, 'Het juiste bedrag'), id = nieuwId();
      doe("INSERT INTO betalingen (id, factuur_id, bedrag, op, bron, kenmerk, corrigeert, reden, gemaakt, gemaakt_door) VALUES (?, ?, ?, ?, 'handmatig', ?, ?, ?, ?, ?)", id, b.factuur_id, goed - nuBedrag, vandaag(), `correctie ${id}`, b.id, reden, nu(), ik.id);
      return { voor: { bedrag: nuBedrag }, na: { bedrag: goed } };
    },
  },
  'factuur-annuleren': {
    kijk(ik, { factuur }) { const f = haal(ik, factuur); return { titel: 'Factuur annuleren', knop: 'Annuleer de factuur', school: { id: f.school_id, naam: f.school }, object: { soort: 'factuur', id: f.id, naam: f.nummer }, gevolgen: [`Factuur ${f.nummer} van ${toonGeld(f.bedrag)} telt niet meer mee.`, 'Het contract en de toegang van de school veranderen niet.', 'Maak zelf een creditfactuur in je boekhouding.'], herstel: 'Nee. Registreer dan een nieuwe factuur.', kan: f.status === 'verstuurd' && f.betaald === 0, waarom: f.betaald ? 'Er is al iets betaald op deze factuur. Corrigeer eerst de betaling.' : 'Deze factuur is al geannuleerd.' }; },
    doe(ik, { factuur }) { doe("UPDATE facturen SET status = 'geannuleerd', revisie = revisie + 1 WHERE id = ?", factuur); return { voor: { stand: 'verstuurd' }, na: { stand: 'geannuleerd' } }; },
  },
});

function betalingen(ik, vraag) {
  const g = eisGrens(ik, 'financien'), waar = [g.sql('f.school_id')], waarden = [...g.waarden];
  const filter = (sql, ...w) => { waar.push(sql); waarden.push(...w); };
  if (vraag.school) filter('f.school_id = ?', vraag.school);
  if (vraag.van) filter('b.op >= ?', vraag.van);
  if (vraag.tot) filter('b.op <= ?', vraag.tot);
  return blader(vraag, { kies: 'b.id, b.bedrag, b.op, b.bron, b.kenmerk, b.corrigeert, b.reden, f.id AS factuurId, f.nummer AS factuur, s.naam AS school', van: 'betalingen b JOIN facturen f ON f.id = b.factuur_id JOIN scholen s ON s.id = f.school_id', waar, waarden, zoekIn: ['b.kenmerk', 'f.nummer', 's.naam'], som: 'b.bedrag', sorteer: { op: 'b.op', bedrag: 'b.bedrag', school: 's.naam COLLATE NOCASE' }, standaard: 'op af' });
}

// ---------- Het overzicht ----------
// Vijf losse bedragen. Ze horen bij verschillende fasen, dus we tellen ze nooit bij elkaar op.
// Elk bedrag komt uit precies dezelfde lijst als die je ziet wanneer je erop klikt.

function periode(vraag) {
  const [soort, naam] = String(vraag.periode ?? '').split(':');
  const jaar = soort === 'jaar' && /^\d{4}$/.test(naam ?? '') ? { van: `${naam}-01-01`, tot: `${naam}-12-31` } : null;
  if (jaar) return { sleutel: `jaar:${naam}`, soort: 'kalenderjaar', naam: `kalenderjaar ${naam}`, ...jaar };
  const s = (soort === 'schooljaar' && Instellen.schooljaarMet(naam)) || Instellen.schooljaarVan(vandaag());
  return { sleutel: `schooljaar:${s.naam}`, soort: 'schooljaar', naam: `schooljaar ${s.naam}`, van: s.start, tot: s.eind };
}
function overzicht(ik, vraag) {
  const g = eisGrens(ik, 'financien');
  if (g.leeg) throw nietGevonden();
  const p = periode(vraag), filter = { van: p.van, tot: p.tot, ...(vraag.school && { school: vraag.school }) };
  const btw = Instellen.lees('btw');
  const regel = (sleutel, naam, uitleg, bedragen, pagina, extra, bron) => { const uit = bron({ ...filter, ...extra }); return { sleutel, naam, uitleg, bedragen, bedrag: uit.som, aantal: uit.totaal, naar: { pagina, filter: { ...filter, ...extra } } }; };
  const jaar = Number(vandaag().slice(0, 4));
  return {
    periode: p, keuzes: [...Instellen.schooljaren().map((j) => [`schooljaar:${j.naam}`, `Schooljaar ${j.naam}`]), ...[jaar - 1, jaar, jaar + 1].map((j) => [`jaar:${j}`, `Kalenderjaar ${j}`])], btw: { bevestigd: btw.bevestigd, procent: btw.procent },
    regels: [
      regel('offertes', 'Open offertes', 'Verstuurd en nog geldig. De licentie begint in deze periode.', 'exclusief btw', 'offertes', { status: 'open' }, (v) => Verkoop.offertes(ik, v)),
      regel('contracten', 'Afgesloten contracten', 'Betaalde contracten die in deze periode beginnen, met uitgevoerde wijzigingen.', 'exclusief btw', 'contracten', { stand: 'afgesloten' }, (v) => Verkoop.contracten(ik, v)),
      regel('gefactureerd', 'Gefactureerd', 'Facturen met een factuurdatum in deze periode. Geannuleerde facturen tellen niet mee.', 'exclusief btw', 'facturen', { stand: 'geldig' }, (v) => facturen(ik, v)),
      regel('ontvangen', 'Ontvangen betalingen', 'Betalingen en correcties met een betaaldatum in deze periode.', btw.bevestigd ? 'inclusief btw' : 'zoals ingevoerd', 'betalingen', {}, (v) => betalingen(ik, v)),
      regel('openstaand', 'Nog te ontvangen', 'Wat er nu nog open staat op facturen uit deze periode.', btw.bevestigd ? 'inclusief btw' : 'exclusief btw, want btw is nog niet ingesteld', 'facturen', { stand: 'openstaand' }, (v) => facturen(ik, v, `${TOTAAL} - ${BETAALD}`)),
    ],
  };
}

module.exports = { facturen, toon, vanContract, registreer, betaal, betalingen, overzicht, stand, toonDag, plusDagen, schoon, eis };
