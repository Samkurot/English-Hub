'use strict';

// Beheer: de tabellen die erbij komen voor het Admin Dashboard.
//
// Elke stap heeft twee kanten:
//   heen    maakt de nieuwe tabellen en kolommen
//   terug   haalt ze weer weg. De oude gegevens (accounts, klassen, werk) blijven dan gewoon staan.
//
// Terugdraaien doe je met:  node server/beheer.js terugdraaien 2          (laat zien wat er weggaat)
//                           node server/beheer.js terugdraaien 2 --echt   (maakt eerst een back-up)
//
// Bedragen staan altijd in hele eurocenten. Een dag staat als tekst: 2027-07-31. Een tijdstip is een getal.

module.exports = [

  // ==================== STAP 3: EIGENAAR, RECHTEN, SCHOLEN EN LOGBOEK ====================
  { naam: 'Beheer: eigenaar, rechten, scholen en logboek', heen: `
CREATE TABLE besturen (id TEXT PRIMARY KEY, naam TEXT NOT NULL, revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL) STRICT;
ALTER TABLE scholen ADD COLUMN bestuur_id TEXT;
ALTER TABLE scholen ADD COLUMN plaats TEXT NOT NULL DEFAULT '';
ALTER TABLE scholen ADD COLUMN soort TEXT NOT NULL DEFAULT '';
-- 'gratis' is het bestaande gratis account. 'contract' heeft een pilot of een licentie nodig.
ALTER TABLE scholen ADD COLUMN aanbod TEXT NOT NULL DEFAULT 'gratis';
ALTER TABLE scholen ADD COLUMN geblokkeerd_op INTEGER;
ALTER TABLE scholen ADD COLUMN gearchiveerd_op INTEGER;
ALTER TABLE scholen ADD COLUMN login_gelukt_op INTEGER;      -- de laatste keer dat inloggen met Microsoft lukte
ALTER TABLE scholen ADD COLUMN fictief INTEGER NOT NULL DEFAULT 0;
ALTER TABLE scholen ADD COLUMN revisie INTEGER NOT NULL DEFAULT 1;
CREATE TABLE vestigingen (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL REFERENCES scholen(id) ON DELETE CASCADE,
  naam TEXT NOT NULL, plaats TEXT NOT NULL DEFAULT '', gearchiveerd_op INTEGER, gemaakt INTEGER NOT NULL
) STRICT;
CREATE TABLE contactpersonen (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL REFERENCES scholen(id) ON DELETE CASCADE,
  naam TEXT NOT NULL, functie TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', telefoon TEXT NOT NULL DEFAULT '',
  gearchiveerd_op INTEGER, gemaakt INTEGER NOT NULL
) STRICT;

ALTER TABLE profielen ADD COLUMN vestiging_id TEXT;
ALTER TABLE profielen ADD COLUMN kenmerk TEXT;               -- het nummer van de school zelf. Zo herkent een import dezelfde leerling.
ALTER TABLE profielen ADD COLUMN geblokkeerd_op INTEGER;
ALTER TABLE profielen ADD COLUMN gezien_op INTEGER;          -- de laatste keer ingelogd
CREATE UNIQUE INDEX profielen_kenmerk ON profielen (school_id, kenmerk) WHERE kenmerk IS NOT NULL;
ALTER TABLE klassen ADD COLUMN vestiging_id TEXT;
CREATE TABLE inlogdagen (gebruiker_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, dag TEXT NOT NULL, PRIMARY KEY (gebruiker_id, dag)) STRICT;

-- Wie werkt er voor English Hub zelf? Dit staat los van de rol op een school.
CREATE TABLE medewerkers (
  gebruiker_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  functie TEXT NOT NULL, eigenaar INTEGER NOT NULL DEFAULT 0, actief INTEGER NOT NULL DEFAULT 1,
  revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gemaakt_door TEXT
) STRICT;
-- Een recht geldt voor alle scholen (*), voor één school, of voor één vestiging
CREATE TABLE medewerker_rechten (
  gebruiker_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, recht TEXT NOT NULL,
  school_id TEXT NOT NULL DEFAULT '*', vestiging_id TEXT NOT NULL DEFAULT '*',
  PRIMARY KEY (gebruiker_id, recht, school_id, vestiging_id)
) STRICT;
-- De eenmalige code om de eerste eigenaar te maken. Alleen een afdruk, nooit de code zelf.
CREATE TABLE eigenaarcodes (gebruiker_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE, afdruk BLOB NOT NULL, verloopt INTEGER NOT NULL) STRICT;
-- Welke sessies hebben de tweede stap gedaan, en wanneer?
CREATE TABLE beheersessies (sessie_id TEXT PRIMARY KEY, gebruiker_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, bevestigd_op INTEGER NOT NULL) STRICT;

-- Het beschermde logboek. Elke regel krijgt een afdruk die ook over de vorige regel gaat.
-- Veranderen of weghalen kan niet: daar zorgen de twee regels met TRIGGER voor.
CREATE TABLE beheerlogboek (
  nr INTEGER PRIMARY KEY, op INTEGER NOT NULL, wie TEXT, school_id TEXT, soort TEXT NOT NULL, object_id TEXT, handeling TEXT NOT NULL,
  reden TEXT NOT NULL DEFAULT '', resultaat TEXT NOT NULL CHECK (resultaat IN ('gelukt', 'geweigerd', 'mislukt')),
  voor TEXT, na TEXT, afdruk TEXT NOT NULL
) STRICT;
CREATE INDEX beheerlogboek_school ON beheerlogboek (school_id, nr);
CREATE INDEX beheerlogboek_object ON beheerlogboek (object_id);
CREATE TRIGGER beheerlogboek_vast BEFORE UPDATE ON beheerlogboek BEGIN SELECT RAISE(ABORT, 'Het logboek kan niet worden veranderd'); END;
CREATE TRIGGER beheerlogboek_blijft BEFORE DELETE ON beheerlogboek BEGIN SELECT RAISE(ABORT, 'Het logboek kan niet worden gewist'); END;

-- Elk verzoek om iets te maken heeft een eigen nummer. Komt het twee keer binnen, dan gebeurt het één keer.
CREATE TABLE verzoeken (id TEXT NOT NULL, wie TEXT NOT NULL, antwoord TEXT NOT NULL, op INTEGER NOT NULL, PRIMARY KEY (id, wie)) STRICT;
CREATE TABLE instellingen (sleutel TEXT PRIMARY KEY, waarde TEXT NOT NULL, revisie INTEGER NOT NULL DEFAULT 1, gewijzigd INTEGER NOT NULL, door TEXT) STRICT;
CREATE TABLE nummers (soort TEXT NOT NULL, jaar INTEGER NOT NULL, laatste INTEGER NOT NULL, PRIMARY KEY (soort, jaar)) STRICT;
`, terug: `
DROP TABLE nummers; DROP TABLE instellingen; DROP TABLE verzoeken;
DROP TRIGGER beheerlogboek_vast; DROP TRIGGER beheerlogboek_blijft; DROP TABLE beheerlogboek;
DROP TABLE beheersessies; DROP TABLE eigenaarcodes; DROP TABLE medewerker_rechten; DROP TABLE medewerkers; DROP TABLE inlogdagen;
ALTER TABLE klassen DROP COLUMN vestiging_id;
DROP INDEX profielen_kenmerk;
ALTER TABLE profielen DROP COLUMN gezien_op; ALTER TABLE profielen DROP COLUMN geblokkeerd_op; ALTER TABLE profielen DROP COLUMN kenmerk; ALTER TABLE profielen DROP COLUMN vestiging_id;
DROP TABLE contactpersonen; DROP TABLE vestigingen;
ALTER TABLE scholen DROP COLUMN revisie; ALTER TABLE scholen DROP COLUMN fictief; ALTER TABLE scholen DROP COLUMN login_gelukt_op; ALTER TABLE scholen DROP COLUMN gearchiveerd_op;
ALTER TABLE scholen DROP COLUMN geblokkeerd_op; ALTER TABLE scholen DROP COLUMN aanbod; ALTER TABLE scholen DROP COLUMN soort; ALTER TABLE scholen DROP COLUMN plaats; ALTER TABLE scholen DROP COLUMN bestuur_id;
DROP TABLE besturen;
` },

  // ==================== STAP 4: PRIJZEN, OFFERTES, CONTRACTEN EN BETALINGEN ====================
  { naam: 'Verkoop: prijzen, aanvragen, offertes, contracten, plaatsen, facturen en betalingen', heen: `
-- Een prijslijst. Zodra hij "vast" is, verandert hij niet meer. "pakketten" is een lijst met naam, uitleg, functies, prijs en minimum.
CREATE TABLE prijslijsten (
  id TEXT PRIMARY KEY, naam TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('concept', 'vast', 'ingetrokken')), ingang TEXT NOT NULL,
  pakketten TEXT NOT NULL, reden TEXT NOT NULL DEFAULT '', revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gemaakt_door TEXT, vastgelegd_op INTEGER
) STRICT;
CREATE TABLE aanvragen (
  id TEXT PRIMARY KEY, nummer TEXT NOT NULL UNIQUE, soort TEXT NOT NULL CHECK (soort IN ('pilot', 'offerte', 'uitbreiding', 'vraag')),
  school_naam TEXT NOT NULL, plaats TEXT NOT NULL DEFAULT '', school_id TEXT REFERENCES scholen(id),
  contact_naam TEXT NOT NULL, contact_email TEXT NOT NULL DEFAULT '', contact_telefoon TEXT NOT NULL DEFAULT '',
  leerlingen INTEGER, pakket TEXT, bericht TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('nieuw', 'bezig', 'wacht', 'afgehandeld', 'afgewezen')),
  behandelaar_id TEXT, volgende_actie TEXT NOT NULL DEFAULT '', vervolg_op TEXT, bron TEXT NOT NULL, revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gewijzigd INTEGER NOT NULL
) STRICT;
-- Een offerte neemt de prijs over. Verandert de prijslijst later, dan blijft de offerte zoals hij was.
CREATE TABLE offertes (
  id TEXT PRIMARY KEY, nummer TEXT NOT NULL, versie INTEGER NOT NULL, school_id TEXT NOT NULL REFERENCES scholen(id), vestiging_id TEXT, aanvraag_id TEXT, contact_id TEXT,
  prijslijst_id TEXT NOT NULL REFERENCES prijslijsten(id), pakket TEXT NOT NULL, pakket_naam TEXT NOT NULL, functies TEXT NOT NULL,
  gevraagd INTEGER NOT NULL, plaatsen INTEGER NOT NULL, minimum INTEGER NOT NULL, lijstprijs INTEGER NOT NULL, prijs INTEGER NOT NULL, bedrag INTEGER NOT NULL,
  afwijking TEXT NOT NULL DEFAULT '', afwijking_door TEXT, start_op TEXT NOT NULL, eind_op TEXT NOT NULL, geldig_tot TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('concept', 'verstuurd', 'akkoord', 'afgewezen', 'vervangen')), akkoord_op TEXT, akkoord_door TEXT NOT NULL DEFAULT '', opmerking TEXT NOT NULL DEFAULT '',
  revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gemaakt_door TEXT, UNIQUE (nummer, versie)
) STRICT;
CREATE INDEX offertes_school ON offertes (school_id);
-- Een contract hoort bij één school, of bij één vestiging. Nooit bij een heel bestuur.
CREATE TABLE contracten (
  id TEXT PRIMARY KEY, nummer TEXT NOT NULL UNIQUE, soort TEXT NOT NULL CHECK (soort IN ('pilot', 'betaald', 'docent')),
  school_id TEXT NOT NULL REFERENCES scholen(id), vestiging_id TEXT, offerte_id TEXT UNIQUE REFERENCES offertes(id), vorige_id TEXT,
  pakket TEXT NOT NULL, pakket_naam TEXT NOT NULL, functies TEXT NOT NULL, plaatsen INTEGER NOT NULL, prijs INTEGER NOT NULL, bedrag INTEGER NOT NULL,
  start_op TEXT NOT NULL, eind_op TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('concept', 'goedgekeurd', 'actief', 'beeindigd', 'geannuleerd')),
  groep TEXT NOT NULL DEFAULT '', evaluatie_op TEXT, geactiveerd_op INTEGER, geactiveerd_door TEXT, revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gemaakt_door TEXT
) STRICT;
CREATE INDEX contracten_school ON contracten (school_id, status);
CREATE TABLE contractwijzigingen (
  id TEXT PRIMARY KEY, contract_id TEXT NOT NULL REFERENCES contracten(id), soort TEXT NOT NULL CHECK (soort IN ('uitbreiding', 'vermindering', 'pakket', 'einde')),
  gegevens TEXT NOT NULL, ingang TEXT NOT NULL, bedrag INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL CHECK (status IN ('gepland', 'uitgevoerd', 'geannuleerd', 'vastgelopen')),
  melding TEXT NOT NULL DEFAULT '', reden TEXT NOT NULL, gemaakt INTEGER NOT NULL, gemaakt_door TEXT, uitgevoerd_op INTEGER
) STRICT;
CREATE INDEX contractwijzigingen_wacht ON contractwijzigingen (status, ingang);
-- Eén leerling heeft per contract hooguit één plaats, ook met twee klassen of drie apparaten
CREATE TABLE plaatsen (
  contract_id TEXT NOT NULL REFERENCES contracten(id), leerling_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  sinds INTEGER NOT NULL, vrij_op INTEGER, PRIMARY KEY (contract_id, leerling_id)
) STRICT;
CREATE INDEX plaatsen_wie ON plaatsen (leerling_id);
CREATE TABLE facturen (
  id TEXT PRIMARY KEY, nummer TEXT NOT NULL UNIQUE, school_id TEXT NOT NULL REFERENCES scholen(id), contract_id TEXT NOT NULL REFERENCES contracten(id),
  bedrag INTEGER NOT NULL, btw INTEGER, datum TEXT NOT NULL, verval_op TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('verstuurd', 'geannuleerd')),
  opmerking TEXT NOT NULL DEFAULT '', revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gemaakt_door TEXT
) STRICT;
-- Een betaling verandert nooit. Een correctie is een nieuwe regel, met een verwijzing naar de oude.
CREATE TABLE betalingen (
  id TEXT PRIMARY KEY, factuur_id TEXT NOT NULL REFERENCES facturen(id), bedrag INTEGER NOT NULL, op TEXT NOT NULL,
  bron TEXT NOT NULL CHECK (bron IN ('handmatig', 'provider')), kenmerk TEXT NOT NULL, corrigeert TEXT REFERENCES betalingen(id), reden TEXT NOT NULL DEFAULT '',
  gemaakt INTEGER NOT NULL, gemaakt_door TEXT, UNIQUE (factuur_id, kenmerk)
) STRICT;
`, terug: `
DROP TABLE betalingen; DROP TABLE facturen; DROP TABLE plaatsen; DROP TABLE contractwijzigingen; DROP TABLE contracten; DROP TABLE offertes; DROP TABLE aanvragen; DROP TABLE prijslijsten;
` },

  // ==================== STAP 5: LESSEN, BESTANDEN, GENERATORS EN AI ====================
  { naam: 'Lesmateriaal: bibliotheek, versies, bestanden, generators en AI-verbruik', heen: `
CREATE TABLE categorieen (id TEXT PRIMARY KEY, naam TEXT NOT NULL, volgorde INTEGER NOT NULL, uit INTEGER NOT NULL DEFAULT 0) STRICT;
-- "werk" is het concept waar je nu aan schrijft. Een gepubliceerde versie staat in bibliotheekversies en verandert nooit meer.
CREATE TABLE bibliotheek (
  id TEXT PRIMARY KEY, titel TEXT NOT NULL, categorie_id TEXT NOT NULL REFERENCES categorieen(id), niveau TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('concept', 'controle', 'ingepland', 'gepubliceerd', 'gearchiveerd')), werk TEXT NOT NULL,
  versie_id TEXT, gepland_op INTEGER, toegewezen_aan TEXT, herkomst TEXT NOT NULL DEFAULT '', volgorde INTEGER NOT NULL DEFAULT 0, eerder TEXT,
  revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gemaakt_door TEXT, gewijzigd INTEGER NOT NULL
) STRICT;
CREATE TABLE bibliotheekversies (
  id TEXT PRIMARY KEY, les_id TEXT NOT NULL REFERENCES bibliotheek(id), nummer INTEGER NOT NULL, gegevens TEXT NOT NULL,
  notitie TEXT NOT NULL DEFAULT '', gemaakt INTEGER NOT NULL, gemaakt_door TEXT, UNIQUE (les_id, nummer)
) STRICT;
-- Een nieuw bestand met dezelfde groep is een nieuwe versie. Het oude bestand blijft staan.
CREATE TABLE bestanden (
  id TEXT PRIMARY KEY, groep_id TEXT NOT NULL, versie INTEGER NOT NULL, naam TEXT NOT NULL, soort TEXT NOT NULL, grootte INTEGER NOT NULL, afdruk TEXT NOT NULL,
  doelgroep TEXT NOT NULL CHECK (doelgroep IN ('docent', 'leerling')), controle TEXT NOT NULL, gearchiveerd_op INTEGER, gemaakt INTEGER NOT NULL, gemaakt_door TEXT, UNIQUE (groep_id, versie)
) STRICT;
CREATE TABLE generatorversies (
  id TEXT PRIMARY KEY, generator TEXT NOT NULL, versie INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('concept', 'gepubliceerd', 'oud')), gegevens TEXT NOT NULL,
  reden TEXT NOT NULL DEFAULT '', gemaakt INTEGER NOT NULL, gemaakt_door TEXT, gepubliceerd_op INTEGER, UNIQUE (generator, versie)
) STRICT;
CREATE TABLE pauzes (
  id TEXT PRIMARY KEY, functie TEXT NOT NULL, school_id TEXT NOT NULL DEFAULT '*', reden TEXT NOT NULL, tot INTEGER, gemaakt INTEGER NOT NULL, gemaakt_door TEXT, gestopt_op INTEGER
) STRICT;
CREATE TABLE limieten (
  school_id TEXT NOT NULL REFERENCES scholen(id) ON DELETE CASCADE, functie TEXT NOT NULL, aantal INTEGER NOT NULL, periode TEXT NOT NULL CHECK (periode IN ('maand', 'schooljaar')),
  waarschuwing INTEGER NOT NULL DEFAULT 80, revisie INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (school_id, functie)
) STRICT;
-- Eén rij per verzoek. Zonder de tekst die iemand heeft ingevoerd.
CREATE TABLE verbruik (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL REFERENCES scholen(id) ON DELETE CASCADE, gebruiker_id TEXT, functie TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('bezig', 'gelukt', 'dubbel', 'ongeldig', 'mislukt')), kosten INTEGER, schatting INTEGER NOT NULL DEFAULT 0, gemaakt INTEGER NOT NULL
) STRICT;
CREATE INDEX verbruik_school ON verbruik (school_id, functie, gemaakt);
ALTER TABLE uitgaven ADD COLUMN toets INTEGER NOT NULL DEFAULT 0;
`, terug: `
ALTER TABLE uitgaven DROP COLUMN toets;
DROP TABLE verbruik; DROP TABLE limieten; DROP TABLE pauzes; DROP TABLE generatorversies; DROP TABLE bestanden; DROP TABLE bibliotheekversies; DROP TABLE bibliotheek; DROP TABLE categorieen;
` },

  // ==================== STAP 6: SUPPORT, WEBSITE, PRIVACY EN TAKEN ====================
  { naam: 'Support, mededelingen, websiteteksten, privacy en taken', heen: `
CREATE TABLE tickets (
  id TEXT PRIMARY KEY, nummer TEXT NOT NULL UNIQUE, school_id TEXT REFERENCES scholen(id), melder_id TEXT, over_id TEXT, functie TEXT,
  categorie TEXT NOT NULL, prioriteit TEXT NOT NULL CHECK (prioriteit IN ('laag', 'normaal', 'hoog')), onderwerp TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('nieuw', 'bezig', 'wacht', 'opgelost')), behandelaar_id TEXT, vervolg_op TEXT,
  revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gewijzigd INTEGER NOT NULL
) STRICT;
CREATE TABLE ticketberichten (
  id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE, door TEXT, van_team INTEGER NOT NULL, intern INTEGER NOT NULL, tekst TEXT NOT NULL, gemaakt INTEGER NOT NULL
) STRICT;
CREATE TABLE mededelingen (
  id TEXT PRIMARY KEY, titel TEXT NOT NULL, tekst TEXT NOT NULL, soort TEXT NOT NULL CHECK (soort IN ('les', 'service', 'aanbod')), taal TEXT NOT NULL CHECK (taal IN ('nl', 'en')),
  voor TEXT NOT NULL CHECK (voor IN ('docenten', 'leerlingen', 'iedereen')), school_id TEXT, pakket TEXT, start_op INTEGER NOT NULL, eind_op INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('concept', 'geplaatst', 'gestopt')), revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gemaakt_door TEXT
) STRICT;
CREATE TABLE webversies (
  id TEXT PRIMARY KEY, onderdeel TEXT NOT NULL, versie INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('concept', 'gepubliceerd', 'oud')), gegevens TEXT NOT NULL,
  gemaakt INTEGER NOT NULL, gemaakt_door TEXT, gepubliceerd_op INTEGER, UNIQUE (onderdeel, versie)
) STRICT;
-- Heb je een signaal op het overzicht afgehandeld of uitgesteld? Dat staat hier.
CREATE TABLE signaalkeuzes (sleutel TEXT PRIMARY KEY, keuze TEXT NOT NULL CHECK (keuze IN ('klaar', 'later')), tot INTEGER, door TEXT, op INTEGER NOT NULL) STRICT;
CREATE TABLE privacyverzoeken (
  id TEXT PRIMARY KEY, nummer TEXT NOT NULL UNIQUE, school_id TEXT NOT NULL REFERENCES scholen(id), gebruiker_id TEXT, soort TEXT NOT NULL CHECK (soort IN ('inzage', 'correctie', 'export', 'verwijdering')),
  status TEXT NOT NULL CHECK (status IN ('nieuw', 'bezig', 'afgerond', 'afgewezen')), uiterlijk_op TEXT NOT NULL, toelichting TEXT NOT NULL DEFAULT '', uitkomst TEXT NOT NULL DEFAULT '',
  revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gemaakt_door TEXT
) STRICT;
CREATE TABLE verwerkersafspraken (
  school_id TEXT PRIMARY KEY REFERENCES scholen(id) ON DELETE CASCADE, status TEXT NOT NULL CHECK (status IN ('geen', 'gestuurd', 'getekend')), getekend_op TEXT, kenmerk TEXT NOT NULL DEFAULT '',
  afspraken TEXT NOT NULL DEFAULT '', revisie INTEGER NOT NULL DEFAULT 1, gewijzigd INTEGER NOT NULL
) STRICT;
-- Uitzondering: het werk van één leerling bekijken voor één supportvraag. Altijd met een doel en een einde.
CREATE TABLE inzagen (
  id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets(id), gebruiker_id TEXT NOT NULL, wie TEXT NOT NULL, doel TEXT NOT NULL, toestemming TEXT NOT NULL, verloopt INTEGER NOT NULL, gemaakt INTEGER NOT NULL
) STRICT;
CREATE TABLE taken (
  id TEXT PRIMARY KEY, soort TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('bezig', 'gelukt', 'mislukt')), melding TEXT NOT NULL DEFAULT '', uitkomst TEXT,
  gemaakt INTEGER NOT NULL, gemaakt_door TEXT, klaar_op INTEGER
) STRICT;
-- Een privédownload werkt kort, en alleen voor degene die hem heeft gemaakt
CREATE TABLE downloads (id TEXT PRIMARY KEY, wie TEXT NOT NULL, soort TEXT NOT NULL, vraag TEXT NOT NULL, verloopt INTEGER NOT NULL) STRICT;
`, terug: `
DROP TABLE downloads; DROP TABLE taken; DROP TABLE inzagen; DROP TABLE verwerkersafspraken; DROP TABLE privacyverzoeken; DROP TABLE signaalkeuzes; DROP TABLE webversies; DROP TABLE mededelingen; DROP TABLE ticketberichten; DROP TABLE tickets;
` },

  // ==================== STAP 7: TOEGANG EN AANBOD ====================
  { naam: 'Toegang en aanbod: regels per onderdeel, gratis accounts en favorieten', heen: `
-- Wie mag een onderdeel gebruiken? Eén regel per onderdeel, bijvoorbeeld les:<id>, bestand:<groep> of website:grammar/a2/as-as.
-- Staat er geen regel? Dan geldt de vaste regel uit toegangsregels.js.
CREATE TABLE toegangsregels (
  sleutel TEXT PRIMARY KEY, normaal TEXT NOT NULL CHECK (normaal IN ('volgt', 'open', 'account', 'essential', 'professional', 'premium')),
  tijdelijk TEXT CHECK (tijdelijk IN ('open', 'account')), van INTEGER, tot INTEGER,          -- een tijdelijke actie. "tot" telt zelf niet meer mee.
  menu INTEGER NOT NULL DEFAULT 1, doelgroep TEXT NOT NULL DEFAULT 'iedereen' CHECK (doelgroep IN ('iedereen', 'docenten', 'leerlingen')), naam TEXT NOT NULL DEFAULT '',
  revisie INTEGER NOT NULL DEFAULT 1, gewijzigd INTEGER NOT NULL, door TEXT,
  CHECK ((tijdelijk IS NULL AND van IS NULL AND tot IS NULL) OR (tijdelijk IS NOT NULL AND van < tot))
) STRICT;
-- Elke wijziging, met de regel van ervoor en erna. Hiermee zet je een vorige instelling terug.
CREATE TABLE toegangswijzigingen (
  nr INTEGER PRIMARY KEY, sleutel TEXT NOT NULL, voor TEXT NOT NULL, na TEXT NOT NULL, notitie TEXT NOT NULL DEFAULT '', herstelt INTEGER, gemaakt INTEGER NOT NULL, door TEXT
) STRICT;
CREATE INDEX toegangswijzigingen_sleutel ON toegangswijzigingen (sleutel, gemaakt);
-- Welke bestanden gingen mee toen een les werd klaargezet? Die houdt de klas, ook als de toegang later verandert.
CREATE TABLE uitgavebestanden (
  uitgave_id TEXT NOT NULL REFERENCES uitgaven(id) ON DELETE CASCADE, bestand_id TEXT NOT NULL REFERENCES bestanden(id) ON DELETE CASCADE, PRIMARY KEY (uitgave_id, bestand_id)
) STRICT;
-- Een gratis persoonlijk account hoort niet bij een school en heeft geen rol op een school.
CREATE TABLE persoonlijk (
  gebruiker_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE, soort TEXT NOT NULL CHECK (soort IN ('docent', 'leerling')),
  geblokkeerd_op INTEGER, gezien_op INTEGER, gemaakt INTEGER NOT NULL
) STRICT;
CREATE TABLE favorieten (gebruiker_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, sleutel TEXT NOT NULL, gemaakt INTEGER NOT NULL, PRIMARY KEY (gebruiker_id, sleutel)) STRICT;

-- De bestaande lessen houden het pakket dat ze hadden. Een les wordt hier nooit openbaar.
INSERT INTO toegangsregels (sleutel, normaal, gewijzigd)
  SELECT 'les:' || b.id, CASE WHEN json_extract(COALESCE(v.gegevens, b.werk), '$.gratis') THEN 'essential' ELSE COALESCE(json_extract(COALESCE(v.gegevens, b.werk), '$.pakket'), 'essential') END, b.gewijzigd
  FROM bibliotheek b LEFT JOIN bibliotheekversies v ON v.id = b.versie_id;
-- Een bestand krijgt het laagste pakket van de gepubliceerde lessen waar het in zit
INSERT INTO toegangsregels (sleutel, normaal, gewijzigd)
  SELECT 'bestand:' || f.groep_id, CASE MIN(CASE WHEN json_extract(v.gegevens, '$.gratis') THEN 0 WHEN json_extract(v.gegevens, '$.pakket') = 'premium' THEN 2 WHEN json_extract(v.gegevens, '$.pakket') = 'professional' THEN 1 ELSE 0 END) WHEN 0 THEN 'essential' WHEN 1 THEN 'professional' ELSE 'premium' END, MAX(f.gemaakt)
  FROM bestanden f JOIN bibliotheekversies v ON EXISTS (SELECT 1 FROM json_each(v.gegevens, '$.bestanden') x WHERE x.value = f.id) JOIN bibliotheek b ON b.versie_id = v.id GROUP BY f.groep_id;
-- Klassen waar een les al klaarstaat, houden de leerlingbestanden
INSERT OR IGNORE INTO uitgavebestanden (uitgave_id, bestand_id)
  SELECT u.id, f.id FROM uitgaven u JOIN varianten r ON r.uitgave_id = u.id JOIN onderdelen o ON o.variant_id = r.id JOIN materiaal m ON m.id = o.materiaal_id AND m.module = 'library'
  JOIN bibliotheekversies v ON v.id = json_extract(m.bron, '$.versie') JOIN bestanden f ON f.doelgroep = 'leerling' AND EXISTS (SELECT 1 FROM json_each(v.gegevens, '$.bestanden') x WHERE x.value = f.id);
`, terug: `
-- Stap 6 las het pakket bij de les zelf. We zetten het daar terug. Een les die gratis was, wordt dan "Vanaf Essential", nooit andersom.
UPDATE bibliotheek SET werk = json_set(werk, '$.gratis', json('false'), '$.pakket', COALESCE((SELECT CASE WHEN t.normaal IN ('professional', 'premium') THEN t.normaal END FROM toegangsregels t WHERE t.sleutel = 'les:' || bibliotheek.id), 'essential'));
UPDATE bibliotheekversies SET gegevens = json_set(gegevens, '$.gratis', json('false'), '$.pakket', COALESCE((SELECT CASE WHEN t.normaal IN ('professional', 'premium') THEN t.normaal END FROM toegangsregels t WHERE t.sleutel = 'les:' || bibliotheekversies.les_id), 'essential'));
-- Een gratis account kan zonder deze tabel niet meer inloggen. Daarom gaat het helemaal weg.
DELETE FROM user WHERE id IN (SELECT gebruiker_id FROM persoonlijk);
DROP TABLE favorieten; DROP TABLE persoonlijk; DROP TABLE uitgavebestanden; DROP TABLE toegangswijzigingen; DROP TABLE toegangsregels;
` },

  // ==================== STAP 8: DE DOCENTENBIBLIOTHEEK ====================
  // Alles van de verkoop begint met "winkel_". Zo loopt het nooit door de offertes, contracten en facturen van scholen heen.
  // Een koper is alleen een e-mailadres. Het is geen account, en het heeft niets te maken met de tabel "user".
  { naam: 'Docentenbibliotheek: aanbod, prijzen, bestellingen, abonnementen en toegang', heen: `
-- Per lespakket: is het gratis, en heeft het een eigen prijs? Zonder eigen prijs geldt de standaardprijs.
CREATE TABLE winkel_aanbod (
  les_id TEXT PRIMARY KEY REFERENCES bibliotheek(id) ON DELETE CASCADE, slug TEXT NOT NULL UNIQUE, gratis INTEGER NOT NULL DEFAULT 0, plek INTEGER NOT NULL DEFAULT 0, prijs INTEGER,
  online_op INTEGER, ingetrokken_op INTEGER, intrekreden TEXT NOT NULL DEFAULT '', revisie INTEGER NOT NULL DEFAULT 1, gewijzigd INTEGER NOT NULL, door TEXT
) STRICT;
-- Oude webadressen blijven werken, ook als de titel verandert
CREATE TABLE winkel_adressen (slug TEXT PRIMARY KEY, les_id TEXT NOT NULL REFERENCES bibliotheek(id) ON DELETE CASCADE) STRICT;
-- De standaardprijzen. Een nieuwe prijs geldt vanaf een moment, en verandert nooit een oude bestelling.
CREATE TABLE winkel_prijzen (id TEXT PRIMARY KEY, soort TEXT NOT NULL CHECK (soort IN ('los', 'maand')), bedrag INTEGER NOT NULL CHECK (bedrag > 0), vanaf INTEGER NOT NULL, gemaakt INTEGER NOT NULL, door TEXT, vervallen_op INTEGER) STRICT;
CREATE TABLE winkel_wijzigingen (nr INTEGER PRIMARY KEY, sleutel TEXT NOT NULL, wat TEXT NOT NULL, voor TEXT NOT NULL, na TEXT NOT NULL, gemaakt INTEGER NOT NULL, door TEXT) STRICT;

CREATE TABLE winkel_kopers (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, gemaakt INTEGER NOT NULL) STRICT;
-- De prijs, de titel en de voorwaarden van het moment van bestellen. Die veranderen daarna niet meer.
CREATE TABLE winkel_bestellingen (
  id TEXT PRIMARY KEY, nummer TEXT NOT NULL UNIQUE, koper_id TEXT NOT NULL REFERENCES winkel_kopers(id), soort TEXT NOT NULL CHECK (soort IN ('los', 'maand')),
  les_id TEXT REFERENCES bibliotheek(id), versie_id TEXT REFERENCES bibliotheekversies(id), titel TEXT NOT NULL, bedrag INTEGER NOT NULL, valuta TEXT NOT NULL, afspraken TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'betaald', 'geannuleerd', 'mislukt', 'verlopen')), aanbieder TEXT NOT NULL, verzoek TEXT NOT NULL UNIQUE, betaal_ref TEXT, betaal_adres TEXT,
  proef INTEGER NOT NULL, terug TEXT NOT NULL DEFAULT '', gemaakt INTEGER NOT NULL, betaald_op INTEGER, nagekeken_op INTEGER
) STRICT;
CREATE INDEX winkel_bestellingen_koper ON winkel_bestellingen (koper_id, gemaakt);
CREATE TABLE winkel_abonnementen (
  id TEXT PRIMARY KEY, koper_id TEXT NOT NULL REFERENCES winkel_kopers(id), bestelling_id TEXT NOT NULL UNIQUE REFERENCES winkel_bestellingen(id), bedrag INTEGER NOT NULL, valuta TEXT NOT NULL, aanbieder TEXT NOT NULL,
  klant_ref TEXT, abonnement_ref TEXT, begin INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('loopt', 'opgezegd', 'gestopt')), opgezegd_op INTEGER, stop_nodig INTEGER NOT NULL DEFAULT 0, reden TEXT NOT NULL DEFAULT '', gemaakt INTEGER NOT NULL
) STRICT;
-- Elke betaling staat hier één keer, met het nummer van de betaaldienst. Komt een melding twee keer binnen, dan verandert er niets.
CREATE TABLE winkel_betalingen (
  ref TEXT PRIMARY KEY, bestelling_id TEXT NOT NULL REFERENCES winkel_bestellingen(id), abonnement_id TEXT REFERENCES winkel_abonnementen(id), status TEXT NOT NULL, bedrag INTEGER NOT NULL, valuta TEXT NOT NULL,
  van INTEGER, tot INTEGER, terugbetaald INTEGER NOT NULL DEFAULT 0, teruggeboekt INTEGER NOT NULL DEFAULT 0, proef INTEGER NOT NULL, gemaakt INTEGER NOT NULL, betaald_op INTEGER, gewijzigd INTEGER NOT NULL
) STRICT;
CREATE INDEX winkel_betalingen_abonnement ON winkel_betalingen (abonnement_id, van);
-- Geld dat terugging, met de dag erbij. Zo klopt een overzicht per maand ook als het later gebeurde dan de betaling zelf.
CREATE TABLE winkel_terug (nr INTEGER PRIMARY KEY, ref TEXT NOT NULL REFERENCES winkel_betalingen(ref), soort TEXT NOT NULL CHECK (soort IN ('terugbetaling', 'terugboeking')), bedrag INTEGER NOT NULL, op INTEGER NOT NULL) STRICT;
-- Van een toegangslink en van een apparaat bewaren we alleen een afdruk. Met de database alleen kom je dus nergens binnen.
CREATE TABLE winkel_links (merk TEXT PRIMARY KEY, koper_id TEXT NOT NULL REFERENCES winkel_kopers(id) ON DELETE CASCADE, terug TEXT NOT NULL DEFAULT '', gemaakt INTEGER NOT NULL, verloopt INTEGER NOT NULL, gebruikt_op INTEGER) STRICT;
CREATE TABLE winkel_apparaten (merk TEXT PRIMARY KEY, koper_id TEXT REFERENCES winkel_kopers(id) ON DELETE CASCADE, gemaakt INTEGER NOT NULL, verloopt INTEGER NOT NULL) STRICT;
CREATE TABLE winkel_apparaat_bestellingen (apparaat TEXT NOT NULL REFERENCES winkel_apparaten(merk) ON DELETE CASCADE, bestelling_id TEXT NOT NULL REFERENCES winkel_bestellingen(id) ON DELETE CASCADE, PRIMARY KEY (apparaat, bestelling_id)) STRICT;
-- Berichten die nog weg moeten. "sleutel" zorgt dat een bericht nooit dubbel gaat. De geheime link maken we pas bij het versturen.
CREATE TABLE winkel_post (
  id TEXT PRIMARY KEY, sleutel TEXT NOT NULL UNIQUE, koper_id TEXT NOT NULL REFERENCES winkel_kopers(id) ON DELETE CASCADE, soort TEXT NOT NULL, gegevens TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('wacht', 'bezig', 'verstuurd', 'mislukt')),
  pogingen INTEGER NOT NULL DEFAULT 0, melding TEXT NOT NULL DEFAULT '', proefbericht TEXT, gemaakt INTEGER NOT NULL, verstuurd_op INTEGER
) STRICT;
CREATE TABLE winkel_pogingen (wat TEXT NOT NULL, wie TEXT NOT NULL, op INTEGER NOT NULL) STRICT;
CREATE INDEX winkel_pogingen_wie ON winkel_pogingen (wat, wie, op);
CREATE TABLE winkel_herroepingen (id TEXT PRIMARY KEY, nummer TEXT NOT NULL UNIQUE, bestelling_id TEXT NOT NULL REFERENCES winkel_bestellingen(id), naam TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('nieuw', 'afgehandeld')), uitkomst TEXT NOT NULL DEFAULT '', gemaakt INTEGER NOT NULL, klaar_op INTEGER, door TEXT) STRICT;
-- Alleen aantallen per dag. Hier staat nooit wie iets heeft gedaan.
CREATE TABLE winkel_tellingen (dag TEXT NOT NULL, soort TEXT NOT NULL, sleutel TEXT NOT NULL, aantal INTEGER NOT NULL, PRIMARY KEY (dag, soort, sleutel)) STRICT;
CREATE TABLE winkel_zoekmissers (woorden TEXT PRIMARY KEY, aantal INTEGER NOT NULL, laatst TEXT NOT NULL) STRICT;
-- De testbank: verzonnen betalingen, alleen in de testomgeving
CREATE TABLE winkel_testbank (ref TEXT PRIMARY KEY, soort TEXT NOT NULL CHECK (soort IN ('betaling', 'abonnement')), gegevens TEXT NOT NULL, gemaakt INTEGER NOT NULL) STRICT;
`, terug: `
DROP TABLE winkel_testbank; DROP TABLE winkel_zoekmissers; DROP TABLE winkel_tellingen; DROP TABLE winkel_herroepingen; DROP TABLE winkel_pogingen; DROP TABLE winkel_post; DROP TABLE winkel_apparaat_bestellingen; DROP TABLE winkel_apparaten; DROP TABLE winkel_links;
DROP TABLE winkel_terug; DROP TABLE winkel_betalingen; DROP TABLE winkel_abonnementen; DROP TABLE winkel_bestellingen; DROP TABLE winkel_kopers; DROP TABLE winkel_wijzigingen; DROP TABLE winkel_prijzen; DROP TABLE winkel_adressen; DROP TABLE winkel_aanbod;
DELETE FROM instellingen WHERE sleutel IN ('winkel', 'weergave', 'testklok');
-- De lespakketten zelf blijven als les in de bibliotheek staan. Het oude beheer kent deze vorm niet, daarom worden het lessen met bestanden.
UPDATE bibliotheek SET werk = json_set(werk, '$.vorm', 'bestanden'), status = CASE status WHEN 'gearchiveerd' THEN 'gearchiveerd' ELSE 'concept' END, versie_id = NULL, gepland_op = NULL WHERE json_extract(werk, '$.vorm') = 'pakket';
` },
  // Losse lessen naast de lespakketten. Er komt alleen iets bij: aan de tabellen hierboven verandert niets.
  { naam: 'Docentenbibliotheek: losse lessen uit een bron, en hun eigen prijs', heen: `
-- Waar komt een les vandaan? De sleutel van de bron verandert nooit. Daarom komt een les er bij een tweede keer inlezen niet nog een keer in.
CREATE TABLE winkel_bronnen (sleutel TEXT PRIMARY KEY, collectie TEXT NOT NULL, les_id TEXT NOT NULL UNIQUE REFERENCES bibliotheek(id) ON DELETE CASCADE, afdruk TEXT NOT NULL, bestanden TEXT NOT NULL, gemaakt INTEGER NOT NULL, gezien INTEGER NOT NULL) STRICT;
CREATE INDEX winkel_bronnen_collectie ON winkel_bronnen (collectie);
-- Wat de eigenaar zegt over twee lessen die op elkaar lijken
CREATE TABLE winkel_doublures (paar TEXT PRIMARY KEY, oordeel TEXT NOT NULL CHECK (oordeel IN ('verschillend', 'dubbel')), op INTEGER NOT NULL, door TEXT) STRICT;
-- De standaardprijs van een losse les. Die van een compleet lespakket en het abonnement staan in winkel_prijzen.
CREATE TABLE winkel_lesprijzen (id TEXT PRIMARY KEY, soort TEXT NOT NULL DEFAULT 'les' CHECK (soort = 'les'), bedrag INTEGER NOT NULL CHECK (bedrag > 0), vanaf INTEGER NOT NULL, gemaakt INTEGER NOT NULL, door TEXT, vervallen_op INTEGER) STRICT;
`, terug: `
DROP TABLE winkel_lesprijzen; DROP TABLE winkel_doublures; DROP TABLE winkel_bronnen;
` },
  // Eén les kan een gratis werkblad en betaalde bestanden hebben. Ook hier komt er alleen iets bij.
  { naam: 'Docentenbibliotheek: toegang per bestand, en de grammaticagenerator', heen: `
-- Wie mag welk bestand? Staat een bestand hier niet in, of is de toegang leeg, dan is het betaald. Een nieuw of vervangen bestand is dus nooit vanzelf openbaar.
CREATE TABLE winkel_bestandstoegang (les_id TEXT NOT NULL REFERENCES bibliotheek(id) ON DELETE CASCADE, bestand_id TEXT NOT NULL REFERENCES bestanden(id) ON DELETE CASCADE, toegang TEXT CHECK (toegang IN ('gratis', 'los', 'abonnement', 'intern')), voorbeeld TEXT, gewijzigd INTEGER NOT NULL, door TEXT, PRIMARY KEY (les_id, bestand_id)) STRICT;
-- Welke bestanden hoorden bij een losse bestelling? Per versie een lijst. Een oude bestelling zonder regel houdt alle bestanden.
CREATE TABLE winkel_bestelinhoud (bestelling_id TEXT PRIMARY KEY REFERENCES winkel_bestellingen(id), bestanden TEXT NOT NULL) STRICT;
-- De controle van een pdf op verborgen inhoud. Dezelfde inhoud hoeft maar één keer.
CREATE TABLE winkel_pdfkeuring (afdruk TEXT PRIMARY KEY, regels INTEGER NOT NULL, goed INTEGER NOT NULL, uitslag TEXT NOT NULL, op INTEGER NOT NULL) STRICT;
-- Oefenbladen uit de grammaticagenerator. Ze horen bij één koper en komen nooit in de bibliotheek.
CREATE TABLE winkel_oefenbladen (id TEXT PRIMARY KEY, koper_id TEXT NOT NULL REFERENCES winkel_kopers(id) ON DELETE CASCADE, keuzes TEXT NOT NULL, inhoud TEXT NOT NULL, bevestigd INTEGER, revisie INTEGER NOT NULL DEFAULT 1, gemaakt INTEGER NOT NULL, gewijzigd INTEGER NOT NULL) STRICT;
CREATE INDEX winkel_oefenbladen_koper ON winkel_oefenbladen (koper_id, gewijzigd);
-- Elke gelukte opdracht staat hier één keer. Het nummer van de opdracht komt uit de browser, dus dubbel verzonden telt niet dubbel.
CREATE TABLE winkel_generaties (verzoek TEXT PRIMARY KEY, koper_id TEXT NOT NULL REFERENCES winkel_kopers(id) ON DELETE CASCADE, abonnement_id TEXT NOT NULL, soort TEXT NOT NULL, telt INTEGER NOT NULL, blad_id TEXT, periode INTEGER NOT NULL, op INTEGER NOT NULL) STRICT;
CREATE INDEX winkel_generaties_periode ON winkel_generaties (abonnement_id, periode);
`, terug: `
DROP TABLE winkel_generaties; DROP TABLE winkel_oefenbladen; DROP TABLE winkel_pdfkeuring; DROP TABLE winkel_bestelinhoud; DROP TABLE winkel_bestandstoegang;
` },
];
