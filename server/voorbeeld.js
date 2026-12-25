'use strict';

// Schoolserver: verzonnen accounts en een voorbeeldklas, alleen voor de testomgeving.
// In de echte stand (ENGLISH_HUB_STAND=school) gebeurt hier niets.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const instellingen = require('./instellingen');
const { rij, doe } = require('./database');
const Inloggen = require('./inloggen');
const Klassen = require('./klassen');
const Lessen = require('./lessen');
const Werk = require('./werk');
const Materiaal = require('./materiaal');
const { maakSchool } = require('./school');

const LIJST = path.join(instellingen.datamap, 'testaccounts.json');
let gemaakt = null;   // de accounts die deze server net zelf heeft gemaakt

// Een brief van precies 72 woorden, om het hervatten mee te testen
const BRIEF = `Dear Rhys,

My name is Noor and I am fourteen, like you. I live in Zwolle, a town in the east of the Netherlands. I live with my mum and my two little brothers.

In my free time I play the drums. My neighbours do not like it, but I still practise every single day! You like drawing comics. That is so cool. What are your comics about? I would love to`;

async function zetKlaar() {
  // De docent van de testomgeving mag ook de school regelen, zodat je die pagina kunt bekijken
  const beheerder = () => doe("UPDATE profielen SET beheerder = 1 WHERE rol = 'docent' AND NOT EXISTS (SELECT 1 FROM profielen WHERE beheerder = 1)");
  if (rij('SELECT 1 FROM scholen')) { beheerder(); return vulAan(); }
  const wachtwoord = `proef-${crypto.randomInt(1000, 10000)}`;
  const schoolId = await maakSchool('Testschool (verzonnen)');
  const accounts = [];
  const maak = async (naam, gebruikersnaam, rol, uitleg) => {
    const account = await Inloggen.maakAccount({ naam, gebruikersnaam, rol, schoolId });
    await Inloggen.zetWachtwoord(account.id, wachtwoord);
    accounts.push({ naam, gebruikersnaam, rol, uitleg });
    return { ...account, schoolId, tijdzone: instellingen.tijdzone };
  };
  const docent = await maak('Robin Proef', 'docent.proef', 'docent', 'docent met een voorbeeldklas, en schoolbeheerder van school A');
  beheerder();
  const noor = await maak('Noor Proef', 'noor.proef', 'leerling', 'is bezig: vraag 7 en een brief van 72 woorden');
  const sem = await maak('Sem Proef', 'sem.proef', 'leerling', 'heeft alles ingeleverd');
  const yara = await maak('Yara Proef', 'yara.proef', 'leerling', 'is nog niet begonnen');
  await maak('Lio Proef', 'lio.proef', 'leerling', 'zit nog niet in een klas: test hiermee de uitnodiging');

  const jaar = new Date().getMonth() >= 7 ? new Date().getFullYear() : new Date().getFullYear() - 1;
  const { id: klasId } = Klassen.maak(docent, { naam: 'Voorbeeldklas 2K', schooljaar: `${jaar}-${jaar + 1}`, niveau: 'A2' });
  for (const leerling of [noor, sem, yara]) Klassen.zetLid(klasId, leerling.id, 'lid');

  const les = Lessen.maak(docent, {
    titel: 'Windrush Day and a letter', leerdoel: 'I can read a short text and write a friendly letter.', instructie: 'First read the text and answer the questions. Then write your letter.', niveau: 'A2',
    varianten: [{ naam: 'Everyone', niveau: 'A2', onderdelen: [
      { materiaalId: Materiaal.bewaar({ module: 'reading', thema: 'uk/windrush-day', niveau: 'a1', delen: [0, 1] }), verplicht: true },
      { materiaalId: Materiaal.bewaar({ module: 'writing', opdracht: 'A2-I-01', kader: true, controle: true }), verplicht: true }] }],
  });
  const { uitgaven: [uitgave] } = Lessen.publiceer(docent, les.id, { doelen: [{ variant: les.varianten[0].id, klasId, soort: 'klas' }], wanneer: 'nu', vrijgave: 'direct' });
  const delen = require('./overzicht').lesOverzicht(docent, uitgave.id).varianten[0].delen;

  const opslag = () => ({ opslagId: crypto.randomUUID() });
  const lees = Werk.begin(noor, delen[0].id).pogingId;
  Werk.bewaar(noor, lees, { revisie: 0, ...opslag(), werk: { antwoorden: { 1: 0, 2: 1, 3: 2, 4: 0, 5: 1, 6: 0 }, stap: 7 } });
  const brief = Werk.begin(noor, delen[1].id).pogingId;
  Werk.bewaar(noor, brief, { revisie: 0, ...opslag(), werk: { tekst: BRIEF, onderwerp: '', plan: {}, stap: 'write' } });

  const lees2 = Werk.begin(sem, delen[0].id).pogingId;
  Werk.leverIn(sem, lees2, { revisie: 0, ...opslag(), inleverId: crypto.randomUUID(), werk: { antwoorden: { 1: 0, 2: 1, 3: 1, 4: 2, 5: 0, 6: 0, 7: 0, 8: 1, 9: 1, 10: 0 }, stap: 11 } });
  const brief2 = Werk.begin(sem, delen[1].id).pogingId;
  Werk.leverIn(sem, brief2, { revisie: 0, ...opslag(), inleverId: crypto.randomUUID(), werk: { tekst: `${BRIEF.replace('Noor', 'Sem')} read one. Do you play rugby at school too?\n\nWrite back soon!\n\nBest wishes,\nSem`, onderwerp: '', plan: {}, stap: 'check' } });

  gemaakt = { wachtwoord, accounts };
  await vulAan();
}

// De verzonnen gegevens voor het Admin Dashboard. Stond deze testomgeving er al? Dan komen ze er één keer bij.
async function vulAan() {
  const { wachtwoord, accounts: al } = accounts();
  gemaakt = { wachtwoord: wachtwoord || `proef-${crypto.randomInt(1000, 10000)}`, accounts: al };
  gemaakt.accounts.push(...await require('./admin/voorbeeld').zetKlaar(gemaakt.wachtwoord));
  // Iemand zonder school, met een gratis account
  if (!rij("SELECT 1 FROM user WHERE username = 'gratis.proef'") && require('./admin/aanbod').accountHeeftZin()) {
    await require('./persoonlijk').maak({ akkoord: true, soort: 'docent', gebruikersnaam: 'gratis.proef', wachtwoord: gemaakt.wachtwoord });
    gemaakt.accounts = [...gemaakt.accounts.filter((a) => a.gebruikersnaam !== 'gratis.proef'), { naam: 'Gratis account', gebruikersnaam: 'gratis.proef', rol: 'persoonlijk', uitleg: 'docent zonder school: bewaart alleen favorieten' }];
  }
  if (instellingen.database !== ':memory:') fs.writeFileSync(LIJST, JSON.stringify(gemaakt, null, 2));
}

// Voor het vak "Testaccounts" op de inlogpagina
function accounts() {
  if (gemaakt) return gemaakt;
  try { return JSON.parse(fs.readFileSync(LIJST, 'utf8')); } catch { return { wachtwoord: '', accounts: [] }; }
}

// De verzonnen beheerders hebben geen telefoon. Hun code van dit moment staat daarom op de inlogpagina van de testomgeving.
async function metCodes() {
  const { wachtwoord, accounts: lijst } = accounts();
  return { wachtwoord, accounts: await Promise.all(lijst.map(async (a) => { const id = rij('SELECT id FROM user WHERE username = ?', a.gebruikersnaam)?.id, code = id && await require('./admin/tweestap').proefcode(id); return { ...a, ...(code && { code }) }; })) };
}

module.exports = { zetKlaar, accounts, metCodes, maakSchool, BRIEF };
