'use strict';

// Ten Past News: wanneer is het zover?
//
// Alle tijden zijn Nederlandse tijden. De klok verspringt in maart en oktober; Temporal rekent dat goed uit.
// Een editie hoort bij het ISO-weekjaar en het weeknummer van de dag waarop hij verschijnt. Maandag 28 december 2026
// is dus week 53 van 2026, en maandag 4 januari 2027 is week 1 van 2027.

// Hier staat de planning één keer. In het beheer kun je de waarden aanpassen.
const STANDAARD = {
  tijdzone: 'Europe/Amsterdam',
  publiceerdag: 1,             // 1 is maandag, 7 is zondag
  publiceertijd: '06:00',
  controletijd: '05:45',       // op dezelfde dag als het publiceren
  conceptDagenEerder: 1,       // zondag, als maandag de publiceerdag is
  concepttijd: '18:00',
  herkansingUren: 60,          // lukt het maandag niet? Dan mag het nog tot woensdag 18.00 uur. Daarna slaan we deze week over.
  maxPogingen: 5,
  pogingNaMinuten: 10,
};

const UUR = 3600000, MINUUT = 60000;
const opTijd = (dag, tijd, zone) => dag.toZonedDateTime({ timeZone: zone, plainTime: Temporal.PlainTime.from(tijd) }).epochMilliseconds;
const dagVan = (nu, zone) => Temporal.Instant.fromEpochMilliseconds(nu).toZonedDateTimeISO(zone).toPlainDate();
const nummer = (dag) => `${dag.yearOfWeek}-w${String(dag.weekOfYear).padStart(2, '0')}`;

// Alle momenten van de editie die op deze dag verschijnt
function editieOp(dag, plan) {
  const zone = plan.tijdzone, publiceren = opTijd(dag, plan.publiceertijd, zone);
  return {
    id: nummer(dag), jaar: dag.yearOfWeek, week: dag.weekOfYear, dag: dag.toString(),
    concept: opTijd(dag.subtract({ days: plan.conceptDagenEerder }), plan.concepttijd, zone),
    controle: opTijd(dag, plan.controletijd, zone), publiceren, einde: publiceren + plan.herkansingUren * UUR,
  };
}
const dagInWeek = (nu, plan, weken) => { const vandaag = dagVan(nu, plan.tijdzone); return vandaag.add({ days: plan.publiceerdag - vandaag.dayOfWeek + 7 * weken }); };

// De editie waar we nu mee bezig zijn: de laatste waarvan het voorbereiden al mocht beginnen.
// We kijken alleen naar deze ene. Heeft de server weken uitgestaan, dan komt er dus geen stapel oude edities.
function huidige(nu, plan = STANDAARD) {
  for (const weken of [1, 0, -1]) { const e = editieOp(dagInWeek(nu, plan, weken), plan); if (e.concept <= nu) return e; }
  return null;
}
// De eerstvolgende editie die nog moet verschijnen
const volgende = (nu, plan = STANDAARD) => [0, 1, 2].map((w) => editieOp(dagInWeek(nu, plan, w), plan)).find((e) => e.publiceren > nu);

// Klopt de planning die iemand in het beheer invult? Geeft een zin terug als er iets mis is.
function keur(plan) {
  const tijd = /^([01]\d|2[0-3]):[0-5]\d$/;
  try { Temporal.Now.zonedDateTimeISO(plan.tijdzone); } catch { return 'Deze tijdzone bestaat niet.'; }
  if (!Number.isInteger(plan.publiceerdag) || plan.publiceerdag < 1 || plan.publiceerdag > 7) return 'Kies een dag van de week.';
  if (![plan.publiceertijd, plan.controletijd, plan.concepttijd].every((t) => tijd.test(t))) return 'Schrijf een tijd als 06:00.';
  if (!(plan.controletijd < plan.publiceertijd)) return 'De laatste controle moet eerder zijn dan het publiceren.';
  if (!Number.isInteger(plan.conceptDagenEerder) || plan.conceptDagenEerder < 0 || plan.conceptDagenEerder > 5) return 'Het concept maken mag nul tot vijf dagen eerder.';
  if (plan.conceptDagenEerder === 0 && !(plan.concepttijd < plan.controletijd)) return 'Het concept moet klaar zijn voor de laatste controle.';
  if (!(plan.herkansingUren >= 1 && plan.herkansingUren <= 96)) return 'Een herkansing mag hoogstens 96 uur duren.';
  return null;
}
const toon = (tijd, zone = STANDAARD.tijdzone) => new Intl.DateTimeFormat('nl-NL', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(tijd);

module.exports = { STANDAARD, editieOp, huidige, volgende, keur, toon, dagVan, MINUUT, UUR };
