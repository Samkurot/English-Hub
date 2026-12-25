'use strict';

// Schoolserver: beheer. Alleen wie bij de computer van de server kan, kan dit gebruiken.
// Een beheerder kan bijna alles ook doen op de pagina School. Dit programma is er voor als dat niet lukt.
//
// Zo gebruik je het, in de map van English Hub:
//   node server/beheer.js                                  laat deze uitleg zien
//   node server/beheer.js overzicht                        alle scholen en docenten
//   node server/beheer.js school "Naam van de school"      een school toevoegen
//   node server/beheer.js docent jan.devries "Jan de Vries"   een docent toevoegen. Je krijgt een activatiecode.
//   node server/beheer.js maak-docent <account>            een bestaand account docent maken, bijvoorbeeld na inloggen met Microsoft
//   node server/beheer.js beheerder <account>              een docent ook beheerder maken
//   node server/beheer.js trek-in <account>                docentrechten weghalen
//   node server/beheer.js code <account>                   een nieuwe activatiecode
//   node server/beheer.js naam <account> "Nieuwe naam"     een naam verbeteren
//   node server/beheer.js inzage <account>                 alles wat er over iemand is bewaard, in één bestand
//   node server/beheer.js verwijder <account>              wat er weggaat. Met --echt gebeurt het ook echt.
//   node server/beheer.js bewaartermijn 24                 na hoeveel maanden werk weg mag
//   node server/beheer.js opruimen                         wat er te oud is. Met --echt gebeurt het ook echt.
//   node server/beheer.js microsoft <tenant-id>            de school koppelen aan Microsoft
//   node server/beheer.js back-up                          nu een back-up maken
//
// Voor het Admin Dashboard:
//   node server/beheer.js eigenaar <account>               een eenmalige code om dit account eigenaar te maken
//   node server/beheer.js tweestap-uit <account>           telefoon en herstelcodes kwijt? Dan stel je de tweede stap opnieuw in.
//   node server/beheer.js terugdraaien <versie>            de tabellen van het dashboard weghalen. Met --echt gebeurt het ook echt.
//
// <account> is de gebruikersnaam, of het id uit het overzicht.
// Zet --school <id> erachter als er meer scholen zijn.

const fs = require('node:fs');
const path = require('node:path');

require('./pakketten').zetKlaar();
const instellingen = require('./instellingen');
const Inloggen = require('./inloggen');
const School = require('./school');
const Kopie = require('./kopie');
const { werkBij, versieNu, draaiTerug, stappenNa, rij, rijen, doe, samen, noteer } = require('./database');

// Wat er achter de opdracht staat
let echt, schoolKeuze, eerste, tweede;
const stop = (tekst) => { throw new Error(tekst); };
const stukken = (n) => `${n} ${n === 1 ? 'stuk' : 'stukken'} werk`;

function deSchool() {
  const scholen = rijen('SELECT * FROM scholen');
  if (schoolKeuze) return scholen.find((s) => s.id === schoolKeuze) ?? stop('Deze school bestaat niet.');
  if (scholen.length === 1) return scholen[0];
  return stop(scholen.length ? 'Er zijn meer scholen. Zet --school <id> erachter.' : 'Er is nog geen school. Maak er eerst een: node server/beheer.js school "Naam"');
}
const account = (wie) => rij('SELECT u.id, u.name AS naam, u.username AS gebruikersnaam, p.rol, p.school_id FROM user u JOIN profielen p ON p.gebruiker_id = u.id WHERE u.username = ? OR u.id = ?', String(wie ?? '').toLowerCase(), String(wie ?? '')) ?? stop('Dit account bestaat niet.');
const alsBeheer = (schoolId) => ({ id: 'beheer', schoolId, platform: true });
// Ook een medewerker van English Hub zonder school
const elkAccount = (wie) => rij('SELECT id, name AS naam, username AS gebruikersnaam FROM user WHERE username = ? OR id = ?', String(wie ?? '').toLowerCase(), String(wie ?? '')) ?? stop('Dit account bestaat niet.');
const toonCode = ({ code, verloopt }) => console.log(`Activatiecode: ${code}\nGeldig tot: ${new Date(verloopt).toLocaleString('nl-NL')}\nDeze code zie je maar één keer. Geef hem persoonlijk door.`);

const OPDRACHTEN = {
  overzicht() {
    for (const s of rijen('SELECT * FROM scholen')) {
      console.log(`\n${s.naam}\n  id: ${s.id}\n  werk bewaren: ${s.bewaar_maanden} maanden\n  Microsoft: ${s.ms_tenant ?? 'niet gekoppeld'}`);
      console.log(`  leerlingen: ${rij("SELECT COUNT(*) AS n FROM profielen WHERE school_id = ? AND rol = 'leerling'", s.id).n}`);
      for (const d of rijen("SELECT u.id, u.name, u.username, p.beheerder, p.actief FROM user u JOIN profielen p ON p.gebruiker_id = u.id WHERE p.school_id = ? AND p.rol = 'docent'", s.id)) console.log(`  docent: ${d.name} (${d.username ?? d.id})${d.beheerder ? ', beheerder' : ''}${d.actief ? '' : ', gestopt'}`);
    }
  },
  async school() { console.log(`De school is toegevoegd. Id: ${await School.maakSchool(eerste || stop('Zet de naam van de school erachter.'))}`); },
  async docent() {
    if (!eerste || !tweede) stop('Gebruik: node server/beheer.js docent <gebruikersnaam> "<naam>"');
    if (rij('SELECT 1 FROM user WHERE username = ?', eerste.toLowerCase())) stop('Deze gebruikersnaam bestaat al.');
    const nieuw = await School.voegDocentToe(alsBeheer(deSchool().id), { naam: tweede, gebruikersnaam: eerste });
    console.log(`Docent toegevoegd: ${nieuw.naam}\nGebruikersnaam: ${nieuw.gebruikersnaam}`);
    toonCode(nieuw);
  },
  'maak-docent'() { const a = account(eerste); School.maakDocent(alsBeheer(a.school_id), a.id); console.log(`${a.naam} is nu docent.`); },
  beheerder() { const a = account(eerste); School.zetBeheerder(alsBeheer(a.school_id), a.id, true); console.log(`${a.naam} is nu ook beheerder.`); },
  'trek-in'() { const a = account(eerste); samen(() => { doe("UPDATE profielen SET rol = 'leerling', beheerder = 0 WHERE gebruiker_id = ?", a.id); doe('DELETE FROM klas_docenten WHERE docent_id = ?', a.id); doe('DELETE FROM session WHERE userId = ?', a.id); noteer('beheer', 'docentrechten ingetrokken', a.id); }); console.log(`${a.naam} heeft geen docentrechten meer.`); },
  code() { const a = account(eerste); console.log(`Voor: ${a.naam} (${a.gebruikersnaam})`); toonCode(Inloggen.nieuweToegang(a.id, 'beheer')); },
  naam() { const a = account(eerste); if (!tweede) stop('Zet de nieuwe naam erachter.'); School.hernoem(alsBeheer(a.school_id), a.id, tweede); console.log(`${a.naam} heet nu ${tweede}. Het werk blijft hetzelfde.`); },
  inzage() {
    const a = account(eerste);
    const bestand = path.join(instellingen.datamap, `inzage-${a.gebruikersnaam ?? a.id}-${new Date().toISOString().slice(0, 10)}.json`);
    fs.writeFileSync(bestand, JSON.stringify(School.inzage(alsBeheer(a.school_id), a.id), null, 2));
    console.log(`Klaar. Het bestand staat hier: ${bestand}`);
  },
  verwijder() {
    const a = account(eerste);
    if (a.rol === 'docent' && rij('SELECT 1 FROM lessen WHERE docent_id = ?', a.id)) stop('Deze docent heeft nog lessen. Gebruik trek-in om de rechten weg te halen.');
    console.log(`${a.naam}: het account en ${stukken(School.watGaatWeg(alsBeheer(a.school_id), a.id).werk)}, met alle feedback.`);
    if (!echt) return console.log('Er is nog niets verwijderd. Zet --echt erachter om het echt te doen. Dit kun je niet terugdraaien.');
    School.verwijder(alsBeheer(a.school_id), a.id);
    console.log('Verwijderd.');
  },
  bewaartermijn() { const m = Number(eerste); const s = deSchool(); if (!Number.isInteger(m) || m < 1 || m > 120) stop('Kies een aantal maanden tussen 1 en 120.'); School.wijzig(alsBeheer(s.id), { naam: s.naam, maanden: m }); console.log(`Werk blijft nu ${m} maanden bewaard.`); },
  opruimen() {
    const school = deSchool();
    console.log(`Ouder dan ${school.bewaar_maanden} maanden: ${stukken(School.telOud(alsBeheer(school.id)))}, met feedback.`);
    if (!echt) return console.log('Er is nog niets verwijderd. Zet --echt erachter om het echt te doen. Dit kun je niet terugdraaien.');
    School.ruimOp(alsBeheer(school.id));
    console.log('Opgeruimd.');
  },
  microsoft() { if (!/^[0-9a-f-]{36}$/i.test(eerste ?? '')) stop('Zet het tenant-id van de school erachter.'); doe('UPDATE scholen SET ms_tenant = ? WHERE id = ?', eerste, deSchool().id); console.log('De school is gekoppeld. Vul ook MS_CLIENT_ID, MS_CLIENT_SECRET en MS_TENANT_ID in bij de server.'); },
  'back-up'() { const kopie = Kopie.maakKopie(); console.log(kopie ? `Klaar: ${kopie.naam}` : 'Deze database staat alleen in het geheugen. Daar maken we geen back-up van.'); },
  // De eerste eigenaar. Dit kan maar één keer, en de persoon moet daarna zelf inloggen met wachtwoord en tweede stap.
  eigenaar() {
    const a = elkAccount(eerste), { code, verloopt } = require('./admin/tweestap').maakEigenaarcode(a.id);
    console.log(`Eenmalige code voor ${a.naam} (${a.gebruikersnaam}): ${code}\nGeldig tot: ${new Date(verloopt).toLocaleTimeString('nl-NL', { timeStyle: 'short' })}\n\n1. Log in met dit account op ${instellingen.adres}/inloggen.html\n2. Open ${instellingen.adres}/admin\n3. Stel de tweede stap in met een app op je telefoon.\n4. Typ daarna deze code.\n\nWie deze code heeft, heeft ook het wachtwoord van dit account nodig. Deel hem met niemand.`);
  },
  'tweestap-uit'() {
    const a = elkAccount(eerste);
    samen(() => { doe('DELETE FROM twoFactor WHERE userId = ?', a.id); doe('UPDATE user SET twoFactorEnabled = 0 WHERE id = ?', a.id); doe('DELETE FROM session WHERE userId = ?', a.id); doe('DELETE FROM beheersessies WHERE gebruiker_id = ?', a.id); require('./admin/logboek').leg(null, { handeling: 'tweede stap uitgezet op de server', soort: 'medewerker', id: a.id }); });
    console.log(`De tweede stap van ${a.naam} staat uit. Bij het openen van /admin stel je hem opnieuw in.`);
  },
  // Haalt de tabellen van het dashboard weer weg. Scholen, schoolaccounts, klassen en werk van leerlingen blijven staan.
  terugdraaien() {
    const naar = Number(eerste), stappen = Number.isInteger(naar) ? stappenNa(naar) : [];
    if (!stappen.length) stop(`De database heeft versie ${versieNu()}. Kies een lager nummer, minstens 2. Versie 2 is van voor het dashboard.`);
    console.log(`Van versie ${versieNu()} terug naar ${naar}. Dit gaat weg:\n${stappen.map((s) => `  - ${s}`).join('\n')}\nScholen, schoolaccounts, klassen en werk van leerlingen blijven staan. Gratis persoonlijke accounts horen bij versie 7 en gaan dus ook weg.`);
    if (!echt) return console.log('Er is nog niets veranderd. Sluit eerst de server. Zet dan --echt erachter om het echt te doen.');
    const kopie = Kopie.maakKopie();
    if (kopie) console.log(`Eerst is er een back-up gemaakt: ${kopie.naam}`);
    draaiTerug(naar);
    console.log('Klaar. Let op: start je deze versie van de server weer, dan komen de tabellen terug, maar leeg.');
  },
};

async function voerUit(invoer) {
  let opdracht;
  echt = invoer.includes('--echt');
  schoolKeuze = invoer.includes('--school') ? invoer[invoer.indexOf('--school') + 1] : null;
  [opdracht, eerste, tweede] = invoer.filter((w, i) => !w.startsWith('--') && invoer[i - 1] !== '--school');
  if (!Object.hasOwn(OPDRACHTEN, opdracht ?? '')) return console.log(fs.readFileSync(__filename, 'utf8').split("\n\nconst fs")[0].split('\n').slice(2).map((r) => r.replace(/^\/\/ ?/, '')).join('\n'));
  await Inloggen.zetTabellenKlaar();
  werkBij();
  await OPDRACHTEN[opdracht]();
}

if (require.main === module) voerUit(process.argv.slice(2)).catch((fout) => { console.error(fout.nl ?? fout.message); process.exitCode = 1; });

module.exports = { voerUit };
