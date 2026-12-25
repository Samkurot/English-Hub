'use strict';

// Schoolserver: datum en tijd.
//
// In de database staat een tijdstip altijd als één getal: het aantal milliseconden sinds 1970.
// Dat getal is overal op de wereld hetzelfde, ook als de klok een uur verspringt.
// Een docent kiest een datum en tijd op school. Hier zetten we die om.

const { ongeldig } = require('./hulp');

const VORM = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

// '2027-01-11T08:30' op school wordt een getal
function naarGetal(lokaal, zone) {
  if (lokaal === null || lokaal === undefined || lokaal === '') return null;
  if (!VORM.test(lokaal)) throw ongeldig('This date is not correct.', 'Deze datum klopt niet.');
  let gekozen;
  try { gekozen = Temporal.PlainDateTime.from(lokaal, { overflow: 'reject' }); } catch { throw ongeldig('This date is not correct.', 'Deze datum klopt niet.'); }
  const opSchool = gekozen.toZonedDateTime(zone, { disambiguation: 'compatible' });
  // In maart slaat de klok een uur over. Dan bestaat bijvoorbeeld 02:30 niet.
  if (!opSchool.toPlainDateTime().equals(gekozen)) {
    throw ongeldig('This time does not exist, because the clocks go forward that night. Choose another time.', 'Deze tijd bestaat niet, want de klok gaat die nacht een uur vooruit. Kies een andere tijd.');
  }
  return opSchool.epochMilliseconds;
}

// Een getal wordt weer '2027-01-11T08:30'
function naarLokaal(getal, zone) {
  if (getal === null || getal === undefined) return null;
  return Temporal.Instant.fromEpochMilliseconds(getal).toZonedDateTimeISO(zone).toPlainDateTime().toString({ smallestUnit: 'minute' });
}

module.exports = { naarGetal, naarLokaal };
