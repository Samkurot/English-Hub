'use strict';

// Schoolserver: de database. Dat is één bestand op de computer: englishhub.db.
// Alle onderdelen gebruiken dezelfde database. Er is dus maar één plek met accounts en voortgang.
//
// De tabellen user, session, account en verification horen bij de inlogbibliotheek.
// Alle andere tabellen maken we hier. Verandert er later iets? Dan komt er een stap bij in STAPPEN.
// Een oude database wordt dan vanzelf bijgewerkt, zonder dat er werk verdwijnt.

const { DatabaseSync } = require('node:sqlite');
const { database } = require('./instellingen');

require('./herstel').zetTerug();   // alleen als iemand om een back-up heeft gevraagd
const db = new DatabaseSync(database);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');

const STAPPEN = [`
CREATE TABLE scholen (
  id TEXT PRIMARY KEY, naam TEXT NOT NULL, tijdzone TEXT NOT NULL,
  ms_tenant TEXT UNIQUE,                        -- het nummer van de school bij Microsoft
  bewaar_maanden INTEGER NOT NULL DEFAULT 24,   -- hoe lang werk blijft staan. De school kiest dit.
  gemaakt INTEGER NOT NULL
) STRICT;

-- Wie is iemand op school? De rol staat hier en niet bij de inloggegevens. Zo kan niemand zichzelf docent maken.
CREATE TABLE profielen (
  gebruiker_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  school_id TEXT NOT NULL REFERENCES scholen(id),
  rol TEXT NOT NULL CHECK (rol IN ('leerling', 'docent')),
  actief INTEGER NOT NULL DEFAULT 1,
  nl_uitleg INTEGER NOT NULL DEFAULT 1,         -- staat de Nederlandse uitleg aan?
  gemaakt INTEGER NOT NULL
) STRICT;

-- Met een activatiecode kiest een leerling zelf een wachtwoord. De code zelf bewaren we niet, alleen een afdruk.
CREATE TABLE activatiecodes (
  id TEXT PRIMARY KEY, gebruiker_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  afdruk BLOB NOT NULL, verloopt INTEGER NOT NULL, gebruikt_op INTEGER, ingetrokken_op INTEGER,
  gemaakt_door TEXT, gemaakt INTEGER NOT NULL
) STRICT;
CREATE INDEX activatiecodes_wie ON activatiecodes (gebruiker_id);

CREATE TABLE klassen (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL REFERENCES scholen(id),
  naam TEXT NOT NULL, schooljaar TEXT NOT NULL, niveau TEXT, gemaakt INTEGER NOT NULL, gearchiveerd_op INTEGER
) STRICT;
CREATE TABLE klas_docenten (
  klas_id TEXT NOT NULL REFERENCES klassen(id) ON DELETE CASCADE, docent_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  PRIMARY KEY (klas_id, docent_id)
) STRICT;
CREATE TABLE klasleden (
  klas_id TEXT NOT NULL REFERENCES klassen(id) ON DELETE CASCADE, leerling_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('wacht', 'lid', 'afgewezen', 'verwijderd')),
  niveau TEXT, sinds INTEGER, gewijzigd INTEGER NOT NULL,
  PRIMARY KEY (klas_id, leerling_id)            -- een leerling staat nooit twee keer in dezelfde klas
) STRICT;
CREATE INDEX klasleden_wie ON klasleden (leerling_id, status);
CREATE TABLE groepen (id TEXT PRIMARY KEY, klas_id TEXT NOT NULL REFERENCES klassen(id) ON DELETE CASCADE, naam TEXT NOT NULL, gemaakt INTEGER NOT NULL) STRICT;
CREATE TABLE groepsleden (
  groep_id TEXT NOT NULL REFERENCES groepen(id) ON DELETE CASCADE, leerling_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  PRIMARY KEY (groep_id, leerling_id)
) STRICT;

-- De link en de korte code staan niet in de database. De server rekent ze uit met het id en het geheim.
CREATE TABLE uitnodigingen (
  id TEXT PRIMARY KEY, klas_id TEXT NOT NULL REFERENCES klassen(id) ON DELETE CASCADE,
  code_afdruk BLOB NOT NULL, gemaakt INTEGER NOT NULL, verloopt INTEGER NOT NULL, gesloten_op INTEGER, gemaakt_door TEXT NOT NULL
) STRICT;
CREATE INDEX uitnodigingen_code ON uitnodigingen (code_afdruk);

-- Te veel foute pogingen? Dan even wachten.
CREATE TABLE tempo (sleutel TEXT PRIMARY KEY, aantal INTEGER NOT NULL, tot INTEGER NOT NULL) STRICT;

-- Een vaste kopie van een oefening of opdracht. Deze rij verandert nooit meer.
-- "inhoud" mag naar de leerling. "sleutel" zijn de antwoorden: die blijven op de server.
CREATE TABLE materiaal (
  id TEXT PRIMARY KEY, vingerafdruk TEXT NOT NULL UNIQUE, soort TEXT NOT NULL CHECK (soort IN ('vragen', 'schrijven')),
  module TEXT NOT NULL, titel TEXT NOT NULL, ondertitel TEXT NOT NULL, niveau TEXT NOT NULL,
  bron TEXT NOT NULL, inhoud TEXT NOT NULL, sleutel TEXT NOT NULL,
  aantal INTEGER NOT NULL, punten INTEGER NOT NULL, gemaakt INTEGER NOT NULL
) STRICT;

-- De les zoals de docent hem voorbereidt. "inhoud" is een lijst met varianten en hun onderdelen.
CREATE TABLE lessen (
  id TEXT PRIMARY KEY, docent_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  titel TEXT NOT NULL, instructie TEXT NOT NULL, leerdoel TEXT NOT NULL, niveau TEXT, inhoud TEXT NOT NULL,
  revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gewijzigd INTEGER NOT NULL, verwijderd_op INTEGER
) STRICT;

-- Een les die is klaargezet voor een klas. Titel, varianten en onderdelen liggen vanaf dan vast.
CREATE TABLE uitgaven (
  id TEXT PRIMARY KEY, les_id TEXT NOT NULL REFERENCES lessen(id), klas_id TEXT NOT NULL REFERENCES klassen(id) ON DELETE CASCADE,
  titel TEXT NOT NULL, instructie TEXT NOT NULL, leerdoel TEXT NOT NULL,
  start_op INTEGER NOT NULL, streef_op INTEGER, sluit_op INTEGER,
  vrijgave TEXT NOT NULL CHECK (vrijgave IN ('direct', 'docent')),   -- wanneer ziet de leerling de uitslag?
  toon_antwoorden INTEGER NOT NULL, gemaakt_door TEXT NOT NULL, gemaakt INTEGER NOT NULL, ingetrokken_op INTEGER
) STRICT;
CREATE INDEX uitgaven_klas ON uitgaven (klas_id);
CREATE TABLE varianten (
  id TEXT PRIMARY KEY, uitgave_id TEXT NOT NULL REFERENCES uitgaven(id) ON DELETE CASCADE, volgorde INTEGER NOT NULL,
  naam TEXT NOT NULL, niveau TEXT, hele_klas INTEGER NOT NULL, voor TEXT NOT NULL
) STRICT;
CREATE TABLE variant_leerlingen (
  uitgave_id TEXT NOT NULL REFERENCES uitgaven(id) ON DELETE CASCADE, leerling_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  variant_id TEXT NOT NULL REFERENCES varianten(id) ON DELETE CASCADE,
  PRIMARY KEY (uitgave_id, leerling_id)         -- een leerling krijgt altijd één variant
) STRICT;
CREATE TABLE onderdelen (
  id TEXT PRIMARY KEY, variant_id TEXT NOT NULL REFERENCES varianten(id) ON DELETE CASCADE, volgorde INTEGER NOT NULL,
  verplicht INTEGER NOT NULL, materiaal_id TEXT NOT NULL REFERENCES materiaal(id)
) STRICT;
CREATE INDEX onderdelen_variant ON onderdelen (variant_id);
CREATE TABLE verlengingen (
  uitgave_id TEXT NOT NULL REFERENCES uitgaven(id) ON DELETE CASCADE, leerling_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  streef_op INTEGER, sluit_op INTEGER, gegeven_door TEXT NOT NULL, gemaakt INTEGER NOT NULL,
  PRIMARY KEY (uitgave_id, leerling_id)
) STRICT;

-- Het werk van een leerling. Elke poging en elke verbeterde versie is een eigen rij.
-- Is een versie ingeleverd? Dan verandert die rij niet meer.
-- Zelf oefenen staat in dezelfde tabel, maar dan zonder onderdeel. Een docent ziet dat niet.
CREATE TABLE pogingen (
  id TEXT PRIMARY KEY, leerling_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  onderdeel_id TEXT REFERENCES onderdelen(id) ON DELETE CASCADE, materiaal_id TEXT NOT NULL REFERENCES materiaal(id),
  nummer INTEGER NOT NULL, soort TEXT NOT NULL CHECK (soort IN ('eerste', 'verbetering', 'opnieuw')),
  status TEXT NOT NULL CHECK (status IN ('bezig', 'ingeleverd')),
  werk TEXT NOT NULL,                           -- de antwoorden of de tekst
  gedaan INTEGER NOT NULL DEFAULT 0,            -- hoeveel vragen zijn beantwoord, of hoeveel woorden er staan
  stap TEXT NOT NULL DEFAULT '',                -- waar de leerling is, bijvoorbeeld vraag 7
  revisie INTEGER NOT NULL DEFAULT 0,           -- gaat bij elke opslag met één omhoog
  opslagen TEXT NOT NULL DEFAULT '',            -- de laatste opslagverzoeken. Komt er een twee keer binnen, dan telt hij één keer.
  begonnen_op INTEGER, opgeslagen_op INTEGER, ingeleverd_op INTEGER, inlever_id TEXT,
  gedeeld INTEGER NOT NULL DEFAULT 0, gemaakt INTEGER NOT NULL,
  UNIQUE (onderdeel_id, leerling_id, nummer)
) STRICT;
CREATE INDEX pogingen_wie ON pogingen (leerling_id, onderdeel_id);
CREATE TABLE conflicten (
  id TEXT PRIMARY KEY, poging_id TEXT NOT NULL REFERENCES pogingen(id) ON DELETE CASCADE,
  op_revisie INTEGER NOT NULL, werk TEXT NOT NULL, gemaakt INTEGER NOT NULL, opgelost_op INTEGER, keuze TEXT
) STRICT;
CREATE TABLE beoordelingen (
  poging_id TEXT PRIMARY KEY REFERENCES pogingen(id) ON DELETE CASCADE,
  docent_id TEXT, score INTEGER, max INTEGER, vragen TEXT, doelen TEXT, rubric TEXT,
  opmerking TEXT NOT NULL DEFAULT '', volgende_stap TEXT NOT NULL DEFAULT '',
  actie TEXT NOT NULL CHECK (actie IN ('klaar', 'verbeter')), gewijzigd INTEGER NOT NULL, vrijgegeven_op INTEGER
) STRICT;

-- Wie deed wat, en wanneer? Zonder wachtwoorden, codes of teksten van leerlingen.
CREATE TABLE logboek (op INTEGER NOT NULL, wie TEXT, wat TEXT NOT NULL, over TEXT) STRICT;
`, `
-- Een beheerder is een docent die ook de school mag regelen: collega's toevoegen, accounts verwijderen en opruimen.
ALTER TABLE profielen ADD COLUMN beheerder INTEGER NOT NULL DEFAULT 0;
`];
// Alles voor het Admin Dashboard staat in een eigen bestand. Die stappen kun je ook weer terugdraaien.
const BEHEER = require('./admin/tabellen');
const BASIS = STAPPEN.length;
STAPPEN.push(...BEHEER.map((stap) => stap.heen));

// Maakt de tabellen, of voegt toe wat er nog mist. De tabel "user" moet er dan al zijn.
function werkBij() {
  const { user_version: versie } = db.prepare('PRAGMA user_version').get();
  for (let stap = versie; stap < STAPPEN.length; stap++) {
    samen(() => db.exec(`${STAPPEN[stap]} PRAGMA user_version = ${stap + 1};`));
  }
}

// Haalt de laatste stappen weer weg, tot en met de versie die je kiest. Alleen de stappen van het beheer kunnen terug.
const versieNu = () => db.prepare('PRAGMA user_version').get().user_version;
function draaiTerug(naar) {
  if (!Number.isInteger(naar) || naar < BASIS || naar >= versieNu()) throw new Error(`Kies een versie van ${BASIS} tot en met ${versieNu() - 1}. De database heeft nu versie ${versieNu()}.`);
  samen(() => { for (let versie = versieNu(); versie > naar; versie--) db.exec(`${BEHEER[versie - BASIS - 1].terug} PRAGMA user_version = ${versie - 1};`); });
}
const stappenNa = (naar) => BEHEER.map((stap, i) => ({ versie: BASIS + i + 1, naam: stap.naam })).filter((stap) => stap.versie > naar && stap.versie <= versieNu());

// ---------- Korte namen om de database te gebruiken ----------

const bewaard = new Map();   // elke opdracht aan de database hoeft maar één keer gelezen te worden
function zin(sql) {
  if (!bewaard.has(sql)) {
    if (bewaard.size >= 1500) bewaard.delete(bewaard.keys().next().value);   // lijsten met filters geven steeds een andere zin
    bewaard.set(sql, db.prepare(sql));
  }
  return bewaard.get(sql);
}
const rij = (sql, ...waarden) => zin(sql).get(...waarden);      // één rij, of niets
const rijen = (sql, ...waarden) => zin(sql).all(...waarden);    // alle rijen
const doe = (sql, ...waarden) => zin(sql).run(...waarden).changes;   // iets veranderen. Geeft terug hoeveel rijen er zijn veranderd.

// Alles lukt, of er verandert niets
function samen(werk) {
  if (db.isTransaction) return werk();
  db.exec('BEGIN IMMEDIATE');
  try {
    const uit = werk();
    db.exec('COMMIT');
    return uit;
  } catch (fout) {
    db.exec('ROLLBACK');
    throw fout;
  }
}

const noteer = (wie, wat, over = null) => doe('INSERT INTO logboek (op, wie, wat, over) VALUES (?, ?, ?, ?)', Date.now(), wie, wat, over);

module.exports = { db, werkBij, draaiTerug, stappenNa, versieNu, rij, rijen, doe, samen, noteer };
