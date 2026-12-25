'use strict';

// Beheer: hulpjes die alle bestanden van het beheer gebruiken.
// Het beheer is helemaal in het Nederlands. Daarom hebben fouten hier maar één tekst.

const crypto = require('node:crypto');
const { rij, rijen, doe } = require('../database');
const { Fout, nietGevonden } = require('../hulp');
const { tijdzone } = require('../instellingen');

const weiger = (status, code, nl, extra) => new Fout(status, code, nl, nl, extra);
const mis = (nl, extra) => weiger(400, 'ongeldig', nl, extra);

// Twee beheerders tegelijk? Elke rij heeft een revisie. Klopt die niet meer, dan heeft iemand anders hem net veranderd.
function eisRevisie(oud, revisie) {
  if (Number(revisie) !== oud.revisie) throw weiger(409, 'veranderd', 'Iemand anders heeft dit intussen gewijzigd. Er is niets opgeslagen. Sluit dit venster en bekijk eerst de nieuwste gegevens.');
}

// ---------- Invoer lezen ----------

const schoon = (waarde) => (typeof waarde === 'string' ? waarde.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim() : '');
function veld(waarde, naam, { max = 200, leeg = false } = {}) {
  const uit = schoon(waarde);
  if (!uit && !leeg) throw mis(`Vul nog in: ${naam}.`);
  if (uit.length > max) throw mis(`Dit is te lang: ${naam}. Er passen ${max} tekens in.`);
  return uit;
}
function getal(waarde, naam, { min = 0, max = 1000000 } = {}) {
  const uit = typeof waarde === 'string' ? Number(waarde.trim() || NaN) : waarde;
  if (!Number.isInteger(uit) || uit < min || uit > max) throw mis(`${naam}: vul een heel getal in van ${min} tot en met ${max}.`);
  return uit;
}
function kies(waarde, opties, naam) {
  if (!opties.includes(waarde)) throw mis(`Kies een geldige waarde bij: ${naam}.`);
  return waarde;
}
// "1.295,50" wordt 129550. Alleen hele eurocenten, dus nooit afrondingsfouten.
function centen(waarde, naam, { min = 0, max = 100000000 } = {}) {
  const kaal = String(waarde ?? '').replace(/[€\s]/g, '');
  const [, teken, euro, cent = ''] = kaal.match(/^(-?)(\d{1,3}(?:\.\d{3})+|\d{1,8})(?:,(\d{1,2}))?$/) ?? [];
  if (euro === undefined) throw mis(`${naam}: vul een bedrag in, bijvoorbeeld 1295,50.`);
  const uit = Number(`${teken}${euro.replaceAll('.', '')}${cent.padEnd(2, '0')}`);
  if (uit < min || uit > max) throw mis(`${naam}: dit bedrag kan niet.`);
  return uit;
}
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
function email(waarde, naam, leeg = true) {
  const uit = veld(waarde, naam, { max: 200, leeg });
  if (uit && !EMAIL.test(uit)) throw mis(`${naam}: dit is geen geldig e-mailadres.`);
  return uit;
}

// ---------- Dagen ----------

const vandaag = () => Temporal.Now.plainDateISO(tijdzone).toString();
function dag(waarde, naam, leeg = false) {
  const uit = schoon(waarde);
  if (!uit && leeg) return null;
  try { return Temporal.PlainDate.from(uit, { overflow: 'reject' }).toString(); } catch { throw mis(`${naam}: kies een geldige datum.`); }
}
const plusDagen = (van, aantal) => Temporal.PlainDate.from(van).add({ days: aantal }).toString();
const dagenTot = (tot, van = vandaag()) => Temporal.PlainDate.from(van).until(Temporal.PlainDate.from(tot)).days;
const beginVan = (d) => Temporal.PlainDate.from(dag(d, 'Datum')).toZonedDateTime(tijdzone).epochMilliseconds;
const eindVan = (d) => beginVan(plusDagen(dag(d, 'Datum'), 1)) - 1;
const dagVan = (tijd) => Temporal.Instant.fromEpochMilliseconds(tijd).toZonedDateTimeISO(tijdzone).toPlainDate().toString();
// 31 juli 2027
const toonDag = (d) => (d ? new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`)) : '');
const toonGeld = (cent) => `€ ${new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cent / 100)}`;
const tel = (aantal, een, meer) => `${new Intl.NumberFormat('nl-NL').format(aantal)} ${aantal === 1 ? een : meer}`;

// Een nummer zoals O-2027-0012. Dezelfde transactie telt en gebruikt het, dus er zijn nooit twee gelijke.
function volgNummer(letter) {
  const jaar = Number(vandaag().slice(0, 4));
  doe('INSERT INTO nummers (soort, jaar, laatste) VALUES (?, ?, 1) ON CONFLICT (soort, jaar) DO UPDATE SET laatste = laatste + 1', letter, jaar);
  return `${letter}-${jaar}-${String(rij('SELECT laatste FROM nummers WHERE soort = ? AND jaar = ?', letter, jaar).laatste).padStart(4, '0')}`;
}

// ---------- Lange lijsten ----------
// De server geeft steeds één bladzijde. Zo blijft een lijst met duizenden namen snel.

const alsPatroon = (woord) => `%${woord.replace(/[\\%_]/g, '\\$&')}%`;
function blader(vraag, { kies: kolommen, van, waar = [], waarden = [], zoekIn = [], sorteer, standaard, per = 25, som = null }) {
  const filters = [...waar], alle = [...waarden];
  const woord = String(vraag.zoek ?? '').trim().slice(0, 80);
  if (woord && zoekIn.length) { filters.push(`(${zoekIn.map((k) => `${k} LIKE ? ESCAPE '\\'`).join(' OR ')})`); alle.push(...zoekIn.map(() => alsPatroon(woord))); }
  const [, sleutel, richting] = String(vraag.sorteer ?? '').match(/^([a-z]+)(-af)?$/) ?? [];
  const [stdSleutel, stdRichting] = standaard.split(' ');
  const gekozen = Object.hasOwn(sorteer, sleutel ?? '') ? [sorteer[sleutel], richting ? 'DESC' : 'ASC'] : [sorteer[stdSleutel], stdRichting === 'af' ? 'DESC' : 'ASC'];
  const bron = `${van}${filters.length ? ` WHERE ${filters.join(' AND ')}` : ''}`;
  // "som" telt een bedrag op over de hele lijst, dus niet alleen over deze bladzijde
  const { n: totaal, som: opgeteld } = rij(`SELECT COUNT(*) AS n, ${som ? `COALESCE(SUM(${som}), 0)` : 'NULL'} AS som FROM ${bron}`, ...alle);
  const grootte = vraag.alles ? 100000 : per;
  const blad = Math.min(Math.max(Number(vraag.blad) || 1, 1), Math.max(1, Math.ceil(totaal / grootte)));
  return { rijen: rijen(`SELECT ${kolommen} FROM ${bron} ORDER BY ${gekozen[0]} ${gekozen[1]} LIMIT ? OFFSET ?`, ...alle, grootte, (blad - 1) * grootte), totaal, blad, per: grootte, ...(som && { som: opgeteld }) };
}

// ---------- CSV ----------

// Een cel die met = + - of @ begint, zou Excel als formule uitvoeren. Daarom komt er een ' voor.
const cel = (waarde) => {
  const uit = waarde === null || waarde === undefined ? '' : String(waarde);
  const veilig = /^[=+\-@\t\r]/.test(uit) && !/^-?\d+(,\d+)?$/.test(uit) ? `'${uit}` : uit;
  return /[";\n\r]/.test(veilig) ? `"${veilig.replaceAll('"', '""')}"` : veilig;
};
const maakCsv = (koppen, regels) => `\ufeff${[koppen, ...regels].map((r) => r.map(cel).join(';')).join('\r\n')}\r\n`;
function leesCsv(tekst) {
  const bron = String(tekst ?? '').replace(/^\ufeff/, '');
  const scheiding = (bron.split('\n', 1)[0].match(/;/g)?.length ?? 0) >= (bron.split('\n', 1)[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const uit = [[]];
  let vak = '', binnen = false;
  for (let i = 0; i < bron.length; i++) {
    const t = bron[i];
    if (binnen) { if (t === '"') { if (bron[i + 1] === '"') { vak += '"'; i++; } else binnen = false; } else vak += t; } else if (t === '"' && !vak) binnen = true;
    else if (t === scheiding) { uit.at(-1).push(vak.trim()); vak = ''; } else if (t === '\n') { uit.at(-1).push(vak.trim()); vak = ''; uit.push([]); } else if (t !== '\r') vak += t;
  }
  uit.at(-1).push(vak.trim());
  return uit.filter((r) => r.some(Boolean));
}

const afdruk = (waarde) => crypto.createHash('sha256').update(typeof waarde === 'string' ? waarde : JSON.stringify(waarde)).digest('hex');

module.exports = { weiger, mis, nietGevonden, eisRevisie, veld, schoon, getal, kies, centen, email, EMAIL, vandaag, dag, plusDagen, dagenTot, beginVan, eindVan, dagVan, toonDag, toonGeld, tel, volgNummer, blader, alsPatroon, maakCsv, leesCsv, afdruk };
