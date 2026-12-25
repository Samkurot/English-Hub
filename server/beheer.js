'use strict';

// Schoolserver: beheer. Alleen wie bij de computer van de server kan, kan dit gebruiken.
// Hier krijgt iemand docentrechten. Op de website zelf kan dat niet.
//
// Zo gebruik je het, in de map van English Hub:
//   node server/beheer.js                                  laat deze uitleg zien
//   node server/beheer.js overzicht                        alle scholen en docenten
//   node server/beheer.js school "Naam van de school"      een school toevoegen
//   node server/beheer.js docent jan.devries "Jan de Vries"   een docent toevoegen. Je krijgt een activatiecode.
//   node server/beheer.js maak-docent <account>            een bestaand account docent maken, bijvoorbeeld na inloggen met Microsoft
//   node server/beheer.js trek-in <account>                docentrechten weghalen
//   node server/beheer.js code <account>                   een nieuwe activatiecode
//   node server/beheer.js naam <account> "Nieuwe naam"     een naam verbeteren
//   node server/beheer.js inzage <account>                 alles wat er over iemand is bewaard, in één bestand
//   node server/beheer.js verwijder <account>              wat er weggaat. Met --echt gebeurt het ook echt.
//   node server/beheer.js bewaartermijn 24                 na hoeveel maanden werk weg mag
//   node server/beheer.js opruimen                         wat er te oud is. Met --echt gebeurt het ook echt.
//   node server/beheer.js microsoft <tenant-id>            de school koppelen aan Microsoft
//
// <account> is de gebruikersnaam, of het id uit het overzicht.
// Zet --school <id> erachter als er meer scholen zijn.

const fs = require('node:fs');
const path = require('node:path');

require('./pakketten').zetKlaar();
const instellingen = require('./instellingen');
const Inloggen = require('./inloggen');
const { werkBij, rij, rijen, doe, samen, noteer } = require('./database');

// Wat er achter de opdracht staat
let echt, schoolKeuze, eerste, tweede;
const stop = (tekst) => { throw new Error(tekst); };

function deSchool() {
  const scholen = rijen('SELECT * FROM scholen');
  if (schoolKeuze) return scholen.find((s) => s.id === schoolKeuze) ?? stop('Deze school bestaat niet.');
  if (scholen.length === 1) return scholen[0];
  return stop(scholen.length ? 'Er zijn meer scholen. Zet --school <id> erachter.' : 'Er is nog geen school. Maak er eerst een: node server/beheer.js school "Naam"');
}
const account = (wie) => rij('SELECT u.id, u.name AS naam, u.username AS gebruikersnaam, p.rol, p.school_id FROM user u JOIN profielen p ON p.gebruiker_id = u.id WHERE u.username = ? OR u.id = ?', String(wie ?? '').toLowerCase(), String(wie ?? '')) ?? stop('Dit account bestaat niet.');
const toonCode = ({ code, verloopt }) => console.log(`Activatiecode: ${code}\nGeldig tot: ${new Date(verloopt).toLocaleString('nl-NL')}\nDeze code zie je maar één keer. Geef hem persoonlijk door.`);

const OPDRACHTEN = {
  overzicht() {
    for (const s of rijen('SELECT * FROM scholen')) {
      console.log(`\n${s.naam}\n  id: ${s.id}\n  werk bewaren: ${s.bewaar_maanden} maanden\n  Microsoft: ${s.ms_tenant ?? 'niet gekoppeld'}`);
      console.log(`  leerlingen: ${rij("SELECT COUNT(*) AS n FROM profielen WHERE school_id = ? AND rol = 'leerling'", s.id).n}`);
      for (const d of rijen("SELECT u.id, u.name, u.username FROM user u JOIN profielen p ON p.gebruiker_id = u.id WHERE p.school_id = ? AND p.rol = 'docent'", s.id)) console.log(`  docent: ${d.name} (${d.username ?? d.id})`);
    }
  },
  async school() { console.log(`De school is toegevoegd. Id: ${await require('./voorbeeld').maakSchool(eerste || stop('Zet de naam van de school erachter.'))}`); },
  async docent() {
    if (!eerste || !tweede) stop('Gebruik: node server/beheer.js docent <gebruikersnaam> "<naam>"');
    if (rij('SELECT 1 FROM user WHERE username = ?', eerste.toLowerCase())) stop('Deze gebruikersnaam bestaat al.');
    const nieuw = await Inloggen.maakAccount({ naam: tweede, gebruikersnaam: eerste, schoolId: deSchool().id, rol: 'docent' });
    noteer('beheer', 'docent gemaakt', nieuw.id);
    console.log(`Docent toegevoegd: ${nieuw.naam}\nGebruikersnaam: ${nieuw.gebruikersnaam}`);
    toonCode(Inloggen.maakActivatiecode(nieuw.id, 'beheer'));
  },
  'maak-docent'() { const a = account(eerste); doe("UPDATE profielen SET rol = 'docent' WHERE gebruiker_id = ?", a.id); noteer('beheer', 'docentrechten gegeven', a.id); console.log(`${a.naam} is nu docent.`); },
  'trek-in'() { const a = account(eerste); samen(() => { doe("UPDATE profielen SET rol = 'leerling' WHERE gebruiker_id = ?", a.id); doe('DELETE FROM klas_docenten WHERE docent_id = ?', a.id); doe('DELETE FROM session WHERE userId = ?', a.id); noteer('beheer', 'docentrechten ingetrokken', a.id); }); console.log(`${a.naam} heeft geen docentrechten meer.`); },
  code() { const a = account(eerste); console.log(`Voor: ${a.naam} (${a.gebruikersnaam})`); toonCode(Inloggen.maakActivatiecode(a.id, 'beheer')); },
  naam() { const a = account(eerste); if (!tweede) stop('Zet de nieuwe naam erachter.'); doe('UPDATE user SET name = ? WHERE id = ?', tweede, a.id); console.log(`${a.naam} heet nu ${tweede}. Het werk blijft hetzelfde.`); },
  inzage() {
    const a = account(eerste);
    const alles = {
      gemaakt: new Date().toISOString(), account: a,
      klassen: rijen('SELECT k.naam, k.schooljaar, l.status, l.sinds FROM klasleden l JOIN klassen k ON k.id = l.klas_id WHERE l.leerling_id = ?', a.id),
      werk: rijen(`SELECT m.titel, m.ondertitel, p.nummer, p.soort, p.status, p.werk, p.begonnen_op, p.opgeslagen_op, p.ingeleverd_op, b.score, b.max, b.opmerking, b.volgende_stap, b.rubric, b.vrijgegeven_op
        FROM pogingen p JOIN materiaal m ON m.id = p.materiaal_id LEFT JOIN beoordelingen b ON b.poging_id = p.id WHERE p.leerling_id = ? ORDER BY p.gemaakt`, a.id).map((w) => ({ ...w, werk: JSON.parse(w.werk) })),
      anderVersies: rijen('SELECT c.werk, c.gemaakt FROM conflicten c JOIN pogingen p ON p.id = c.poging_id WHERE p.leerling_id = ?', a.id),
    };
    const bestand = path.join(instellingen.datamap, `inzage-${a.gebruikersnaam ?? a.id}-${new Date().toISOString().slice(0, 10)}.json`);
    fs.writeFileSync(bestand, JSON.stringify(alles, null, 2));
    noteer('beheer', 'inzage gemaakt', a.id);
    console.log(`Klaar. Het bestand staat hier: ${bestand}`);
  },
  verwijder() {
    const a = account(eerste);
    if (a.rol === 'docent' && rij('SELECT 1 FROM lessen WHERE docent_id = ?', a.id)) stop('Deze docent heeft nog lessen. Gebruik trek-in om de rechten weg te halen.');
    const { n } = rij('SELECT COUNT(*) AS n FROM pogingen WHERE leerling_id = ?', a.id);
    console.log(`${a.naam}: het account en ${n} ${n === 1 ? 'stuk' : 'stukken'} werk, met alle feedback.`);
    if (!echt) return console.log('Er is nog niets verwijderd. Zet --echt erachter om het echt te doen. Dit kun je niet terugdraaien.');
    doe('DELETE FROM user WHERE id = ?', a.id);
    noteer('beheer', 'account verwijderd');
    console.log('Verwijderd.');
  },
  bewaartermijn() { const m = Number(eerste); if (!Number.isInteger(m) || m < 1 || m > 120) stop('Kies een aantal maanden tussen 1 en 120.'); doe('UPDATE scholen SET bewaar_maanden = ? WHERE id = ?', m, deSchool().id); console.log(`Werk blijft nu ${m} maanden bewaard.`); },
  opruimen() {
    const school = deSchool();
    const grens = Temporal.Now.zonedDateTimeISO(school.tijdzone).subtract({ months: school.bewaar_maanden }).epochMilliseconds;
    const waar = 'leerling_id IN (SELECT gebruiker_id FROM profielen WHERE school_id = ?) AND COALESCE(ingeleverd_op, opgeslagen_op, gemaakt) < ?';
    const { n } = rij(`SELECT COUNT(*) AS n FROM pogingen WHERE ${waar}`, school.id, grens);
    console.log(`Ouder dan ${school.bewaar_maanden} maanden: ${n} ${n === 1 ? 'stuk' : 'stukken'} werk, met feedback.`);
    if (!echt) return console.log('Er is nog niets verwijderd. Zet --echt erachter om het echt te doen. Dit kun je niet terugdraaien.');
    samen(() => { doe(`DELETE FROM pogingen WHERE ${waar}`, school.id, grens); doe('DELETE FROM logboek WHERE op < ?', grens); doe('DELETE FROM activatiecodes WHERE verloopt < ?', grens); noteer('beheer', 'opgeruimd', String(n)); });
    console.log('Opgeruimd.');
  },
  microsoft() { if (!/^[0-9a-f-]{36}$/i.test(eerste ?? '')) stop('Zet het tenant-id van de school erachter.'); doe('UPDATE scholen SET ms_tenant = ? WHERE id = ?', eerste, deSchool().id); console.log('De school is gekoppeld. Vul ook MS_CLIENT_ID, MS_CLIENT_SECRET en MS_TENANT_ID in bij de server.'); },
};

async function voerUit(invoer) {
  let opdracht;
  echt = invoer.includes('--echt');
  schoolKeuze = invoer.includes('--school') ? invoer[invoer.indexOf('--school') + 1] : null;
  [opdracht, eerste, tweede] = invoer.filter((w, i) => !w.startsWith('--') && invoer[i - 1] !== '--school');
  if (!Object.hasOwn(OPDRACHTEN, opdracht ?? '')) return console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 24).map((r) => r.replace(/^\/\/ ?/, '')).join('\n'));
  await Inloggen.zetTabellenKlaar();
  werkBij();
  await OPDRACHTEN[opdracht]();
}

if (require.main === module) voerUit(process.argv.slice(2)).catch((fout) => { console.error(fout.message); process.exitCode = 1; });

module.exports = { voerUit };
