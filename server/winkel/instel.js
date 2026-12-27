'use strict';

// Docentenbibliotheek: de instellingen, de prijzen en de klok.
//
//   weergave    welke website zien bezoekers? "bibliotheek" of "vorig". Dit is de ene schakelaar uit het beheer.
//   winkel      teksten, vragen, contact, en wat jij al hebt goedgekeurd voor de verkoop
//   testklok    alleen in de testomgeving: hoeveel tijd is er vooruitgezet? Zo test je een verlenging zonder een maand te wachten.
//
// Geheimen (zoals de sleutel van Mollie) staan hier nooit. Die vul je in bij de instellingen van de server.

const { rij, rijen, doe } = require('../database');
const { nieuwId } = require('../hulp');
const { proef } = require('../instellingen');
const { mis, veld, email, getal, schoon, eisRevisie, toonGeld } = require('../admin/basis');

const { aanwezig } = require('./generatorkoppeling');

const LEEG = '[Nog in te vullen door de eigenaar]', alsGenerator = (tekst) => (aanwezig ? tekst : '');   // staat de generator niet op deze server, dan noemen de eerste teksten hem niet
const EERSTE = {
  gratisAantal: 3, uitstelDagen: 5, categorieen: [], uitgelicht: [],
  over: 'English Hub is een bibliotheek met lesmateriaal voor docenten Engels in het voortgezet onderwijs. Bij veel lessen is het werkblad voor leerlingen gratis. Wil je ook de antwoorden, de PowerPoint of een versie die je kunt aanpassen? Dan koop je het docentpakket, of je neemt een abonnement.\n\nAlle lessen worden voor English Hub zelf geschreven. De uitleg is in het Nederlands. Het lesmateriaal is in Brits Engels.',
  vragen: [
    { vraag: 'Heb ik een account nodig?', antwoord: 'Nee. Je kunt alles bekijken en een gratis werkblad meteen openen. Ook als je iets koopt, maak je geen account en geen wachtwoord.' },
    { vraag: 'Wat is gratis en waar betaal ik voor?', antwoord: 'Zie je bij een les de knop “Gratis werkblad”? Die pdf mag iedereen openen en printen. Je betaalt voor het docentpakket. Op de lespagina staat precies welke bestanden daarin zitten en wat het kost.' },
    { vraag: 'Kunnen leerlingen een gratis werkblad ook vinden?', antwoord: 'Ja. Een gratis werkblad is openbaar. Er staan geen antwoorden in. Wil je een toets geven? Gebruik dan geen gratis werkblad.' },
    ...(aanwezig ? [{ vraag: 'Hoe werkt de Grammaticagenerator?', antwoord: 'Met een abonnement kies je een onderwerp, een niveau en een thema. Je krijgt een oefenblad met een apart antwoordblad, als pdf en als Word-bestand. Je kunt elke vraag veranderen. Met een losse aankoop kun je de generator niet gebruiken.' }] : []),
    { vraag: 'Ik heb al betaald, maar ik zit nu op een andere computer. Wat nu?', antwoord: 'Klik bovenaan op “Mijn toegang”. Vul het e-mailadres in dat je bij de bestelling gebruikte. Je krijgt dan een link waarmee je materiaal weer opengaat.' },
    { vraag: 'Mag ik de bestanden aanpassen?', antwoord: 'Ja, voor je eigen lessen. Op de lespagina zie je of er een Word-bestand of een PowerPoint bij zit die je kunt bewerken.' },
    { vraag: 'Mag ik een les delen met collega’s?', antwoord: 'De link naar een lespagina mag je delen met iedereen. Het gekochte bestand is voor jouw eigen lessen. In de gebruiksvoorwaarden staat precies wat mag.' },
    { vraag: 'Hoe zeg ik mijn abonnement op?', antwoord: 'Klik onderaan op “Abonnement beheren”. Je kunt elke maand stoppen. Je houdt toegang tot het einde van de maand die je al hebt betaald.' },
    { vraag: 'Wat gebeurt er met mijn lessen als ik stop met het abonnement?', antwoord: `Bestanden die je al hebt gedownload, blijven van jou. Lessen die je los hebt gekocht, kun je opnieuw blijven downloaden.${alsGenerator(' Je kunt daarna geen nieuwe oefenbladen maken.')}` },
  ],
  bedrijf: { naam: '', adres: '', kvk: '', btwnummer: '' }, btw: { bevestigd: false, tekst: '' },
  gebruik: `CONCEPT. Deze tekst is nog niet gecontroleerd.\n\nWat mag je met het materiaal?\n- Je mag het gebruiken in je eigen lessen, op papier en op het digibord.\n- Je mag het aanpassen voor je eigen klassen.\n- Je mag kopieën maken voor je eigen leerlingen.\n- Een gratis werkblad mag je delen met een link naar English Hub.\n\nWat mag niet?\n- Je mag de bestanden niet openbaar op internet zetten.\n- Je mag het materiaal niet verkopen of onder een andere naam verspreiden.\n\nGekocht of met een abonnement gedownload? Dan zijn de bestanden voor één docent.${alsGenerator(' Dat geldt ook voor oefenbladen uit de Grammaticagenerator. Op het antwoordblad daarvan staat een klein nummer. Dat nummer hoort bij je abonnement.')} ${LEEG}`,
  voorwaarden: `CONCEPT. Deze tekst is nog niet gecontroleerd.\n\nWie verkoopt?\n${LEEG}\n\nLosse les of compleet lespakket\n- Je betaalt één keer. Er volgt nooit vanzelf een nieuwe betaling.\n- Je krijgt de bestanden die op de betaalpagina staan, in de versie van dat moment. Die kun je opnieuw downloaden.${alsGenerator('\n- Bij een losse aankoop hoort de Grammaticagenerator niet.')}\n- Je krijgt de bestanden meteen na de betaling.\n\nMaandabonnement\n- Je betaalt elke maand vooruit. Het abonnement wordt elke maand verlengd, tot je het opzegt.\n- Opzeggen kan elke dag, online. Je houdt toegang tot het einde van de betaalde maand.\n- Tijdens het abonnement kun je alle gepubliceerde losse lessen en lespakketten downloaden${alsGenerator(', en de Grammaticagenerator gebruiken. Is er een maximum per maand? Dan staat dat op de betaalpagina')}.\n- Stopt het abonnement?${alsGenerator(' Dan kun je geen nieuwe oefenbladen maken en je bewaarde oefenbladen niet meer openen.')} Wat je hebt gedownload, houd je.\n- Verandert de prijs? Een lopend abonnement houdt de prijs die je hebt afgesproken. ${LEEG}\n\nBedenktijd\n- Bij een aankoop op internet heb je 14 dagen bedenktijd.\n- Bij een losse les of een lespakket vervalt de bedenktijd zodra je de download krijgt. Daar vragen we voor de betaling je toestemming voor.\n- Bij het maandabonnement kun je binnen 14 dagen herroepen. ${LEEG}\n\nKlachten\n${LEEG}`,
  privacy: `CONCEPT. Deze tekst is nog niet gecontroleerd.\n\nRondkijken en gratis downloaden\n- Je hoeft niets in te vullen. We houden alleen aantallen bij, zoals hoe vaak een les is gedownload. Daar staat niet bij wie dat deed.\n- We plaatsen geen cookies voor reclame.\n\nAls je iets koopt\n- We bewaren je e-mailadres, je bestellingen en of er is betaald. Dat is nodig om je materiaal te geven en voor de administratie.\n- Je betaalt bij een betaaldienst. Wij zien en bewaren je bankgegevens of kaartgegevens niet.\n- Op je apparaat staat één cookie. Die zorgt dat je je aankopen kunt openen. Je kunt hem zelf verwijderen met “Toegang op dit apparaat beëindigen”.${alsGenerator('\n\nAls je de Grammaticagenerator gebruikt\n- We bewaren je oefenbladen, zodat je ze later weer kunt openen. Alleen jij kunt ze zien. Je kunt ze zelf verwijderen. Na 12 maanden zonder gebruik gaan ze vanzelf weg.\n- We tellen hoeveel oefenbladen er per abonnement zijn gemaakt.\n- Zet geen namen of gegevens van leerlingen in een oefenblad.')}\n\nBewaartermijnen, je rechten en contact\n${LEEG}`,
  verkoopPauze: false,
  goedgekeurd: { prijzen: null, bedrijf: null, btw: null, voorwaarden: null, gebruik: null, privacy: null, openbaar: null, generator: null },
};
const GOED = { prijzen: 'De prijzen die een klant betaalt', bedrijf: 'De bedrijfsgegevens', btw: 'De btw-instelling', voorwaarden: 'De verkoopvoorwaarden, met bedenktijd en opzeggen', gebruik: 'De gebruiksvoorwaarden', privacy: 'De privacytekst', openbaar: 'Het betaalde materiaal staat niet meer gratis op de oude website', ...(aanwezig && { generator: 'De grens van de Grammaticagenerator, na de kostentest' }) };

const haal = (sleutel) => { const r = rij('SELECT waarde, revisie FROM instellingen WHERE sleutel = ?', sleutel); return r ? { waarde: JSON.parse(r.waarde), revisie: r.revisie } : { waarde: null, revisie: 0 }; };
function zet(sleutel, waarde, door = null) { doe('INSERT INTO instellingen (sleutel, waarde, gewijzigd, door) VALUES (?, ?, ?, ?) ON CONFLICT (sleutel) DO UPDATE SET waarde = excluded.waarde, revisie = revisie + 1, gewijzigd = excluded.gewijzigd, door = excluded.door', sleutel, JSON.stringify(waarde), Date.now(), door); }
const winkel = () => { const { waarde, revisie } = haal('winkel'); return { ...EERSTE, ...waarde, goedgekeurd: { ...EERSTE.goedgekeurd, ...waarde?.goedgekeurd }, revisie }; };

// De openbare weergave. In de testomgeving begint die op de nieuwe bibliotheek, op een bestaande schoolserver blijft alles zoals het was.
const weergave = () => haal('weergave').waarde?.keuze ?? (proef ? 'bibliotheek' : 'vorig');
const isBibliotheek = () => weergave() === 'bibliotheek';

// Alles in de docentenbibliotheek vraagt hier hoe laat het is
const vooruit = () => (proef ? haal('testklok').waarde?.vooruit ?? 0 : 0);
const tijd = () => Date.now() + vooruit();
function zetKlok(ms) { if (!proef) throw mis('De testklok bestaat alleen in de testomgeving.'); zet('testklok', { vooruit: ms }); }

// ---------- Prijzen ----------

//   les     een losse les. Dit is een voorstel voor de testomgeving. De eigenaar kiest de echte prijs.
//   los     een compleet lespakket
//   maand   het abonnement voor alles
const START = { les: 195, los: 395, maand: 995 }, tabel = (soort) => (soort === 'les' ? 'winkel_lesprijzen' : 'winkel_prijzen');
function zetEerste() { for (const [soort, bedrag] of Object.entries(START)) if (!rij(`SELECT 1 FROM ${tabel(soort)} WHERE soort = ?`, soort)) doe(`INSERT INTO ${tabel(soort)} (id, soort, bedrag, vanaf, gemaakt) VALUES (?, ?, ?, 0, ?)`, nieuwId(), soort, bedrag, Date.now()); }
const prijs = (soort, moment = tijd()) => rij(`SELECT bedrag FROM ${tabel(soort)} WHERE soort = ? AND vanaf <= ? AND vervallen_op IS NULL ORDER BY vanaf DESC, gemaakt DESC LIMIT 1`, soort, moment)?.bedrag ?? START[soort];
const prijslijst = () => rijen('SELECT p.*, u.name AS wie FROM (SELECT * FROM winkel_prijzen UNION ALL SELECT * FROM winkel_lesprijzen) p LEFT JOIN user u ON u.id = p.door ORDER BY p.vanaf DESC, p.gemaakt DESC');
const zetPrijs = (soort, bedrag, vanaf, door) => doe(`INSERT INTO ${tabel(soort)} (id, soort, bedrag, vanaf, gemaakt, door) VALUES (?, ?, ?, ?, ?, ?)`, nieuwId(), soort, bedrag, vanaf, Date.now(), door);
const prijsRij = (id) => rij('SELECT * FROM (SELECT * FROM winkel_prijzen UNION ALL SELECT * FROM winkel_lesprijzen) WHERE id = ?', String(id ?? ''));
const vervalPrijs = (p) => doe(`UPDATE ${tabel(p.soort)} SET vervallen_op = ? WHERE id = ?`, Date.now(), p.id);
// Een losse les heeft een andere standaardprijs dan een compleet lespakket
const standaard = (p) => prijs(['pakket', 'reeks'].includes(p?.soort) ? 'los' : 'les');
const euro = (cent) => toonGeld(cent).replace(' ', '\u00a0');

// ---------- Teksten bewaren ----------

const lang = (waarde, naam) => { const t = schoon(waarde); if (t.length > 12000) throw mis(`Dit is te lang: ${naam}.`); return t; };
const KEUR = {
  winkelteksten: (b) => ({ over: lang(b.over, 'Over English Hub'), gebruik: lang(b.gebruik, 'gebruiksvoorwaarden'), voorwaarden: lang(b.voorwaarden, 'verkoopvoorwaarden'), privacy: lang(b.privacy, 'privacytekst') }),
  vragen(b) { const lijst = (Array.isArray(b.vragen) ? b.vragen : []).slice(0, 40).map((v, i) => ({ vraag: veld(v?.vraag, `vraag ${i + 1}`, { max: 200 }), antwoord: veld(v?.antwoord, `antwoord ${i + 1}`, { max: 1500 }) })); return { vragen: lijst }; },
  bedrijf: (b) => ({ bedrijf: { naam: veld(b.bedrijf?.naam, 'bedrijfsnaam', { max: 120, leeg: true }), adres: veld(b.bedrijf?.adres, 'adres', { max: 200, leeg: true }), kvk: veld(b.bedrijf?.kvk, 'KvK-nummer', { max: 20, leeg: true }), btwnummer: veld(b.bedrijf?.btwnummer, 'btw-nummer', { max: 30, leeg: true }) }, btw: { bevestigd: Boolean(schoon(b.btw?.tekst)), tekst: veld(b.btw?.tekst, 'btw-tekst', { max: 160, leeg: true }) } }),
  homepage: (b) => ({ uitgelicht: (Array.isArray(b.uitgelicht) ? b.uitgelicht : []).map(String).slice(0, 12), categorieen: (Array.isArray(b.categorieen) ? b.categorieen : []).map(String).slice(0, 20), gratisAantal: getal(b.gratisAantal, 'Aantal gratis lessen', { min: 1, max: 50 }) }),
  verlengen: (b) => ({ uitstelDagen: getal(b.uitstelDagen, 'Dagen uitstel', { min: 0, max: 14 }) }),
};
// Verander je een tekst die je al had goedgekeurd? Dan moet je hem opnieuw goedkeuren.
const HOORT = { voorwaarden: 'voorwaarden', gebruik: 'gebruik', privacy: 'privacy', bedrijf: 'bedrijf', btw: 'btw' };
function bewaar(ik, soort, body) {
  const oud = winkel(); eisRevisie(oud, body.revisie);
  if (!Object.hasOwn(KEUR, soort)) throw mis('Deze instelling bestaat niet.');
  const nieuw = KEUR[soort](body), { revisie: _r, ...basis } = oud, goedgekeurd = { ...oud.goedgekeurd };
  for (const [k, g] of Object.entries(HOORT)) if (k in nieuw && JSON.stringify(nieuw[k]) !== JSON.stringify(oud[k])) goedgekeurd[g] = null;
  zet('winkel', { ...basis, ...nieuw, goedgekeurd }, ik.id);
  return { voor: Object.fromEntries(Object.keys(nieuw).map((k) => [k, oud[k]])), na: nieuw };
}
function keurGoed(ik, wat, aan) {
  if (!Object.hasOwn(GOED, wat)) throw mis('Dit onderdeel bestaat niet.');
  const { revisie: _r, ...basis } = winkel(), tekst = { voorwaarden: basis.voorwaarden, gebruik: basis.gebruik, privacy: basis.privacy }[wat];
  if (aan && tekst !== undefined && (tekst.includes(LEEG) || /^CONCEPT/.test(tekst) || tekst.length < 80)) throw mis('In deze tekst staat nog “CONCEPT” of “Nog in te vullen”. Maak hem eerst af.');
  if (aan && wat === 'bedrijf' && (!basis.bedrijf.naam || !basis.bedrijf.adres || !basis.bedrijf.kvk)) throw mis('Vul eerst de naam, het adres en het KvK-nummer in.');
  if (aan && wat === 'btw' && !basis.btw.tekst) throw mis('Schrijf eerst op welke btw-regel geldt, bijvoorbeeld “Inclusief 21% btw”.');
  if (aan && wat === 'generator' && !haal('generator').waarde?.kostentest) throw mis('Doe eerst de kostentest bij Grammaticagenerator.');
  zet('winkel', { ...basis, goedgekeurd: { ...basis.goedgekeurd, [wat]: aan ? Date.now() : null } }, ik.id);
}
const contact = () => { const a = require('../admin/instellen').lees('algemeen'); return { mail: a.contactmail, telefoon: a.contacttelefoon, adres: a.contactadres }; };

module.exports = { LEEG, GOED, winkel, weergave, isBibliotheek, haal, zet, tijd, vooruit, zetKlok, zetEerste, prijs, prijslijst, prijsRij, zetPrijs, vervalPrijs, standaard, euro, bewaar, keurGoed, contact, email };
