'use strict';

// Beheer: de lijst met alle aanvragen van het Admin Dashboard. Zie ook ../wegen.js.
//
//   beheer   alleen voor wie beheerrechten heeft. Elke functie kijkt daarna zelf of dit recht, deze school en dit object kloppen.
//   lees     een POST die alleen iets uitrekent of laat zien. Die mag vaker.
//   rauw     hier komt een bestand binnen, geen JSON
//
// Elke andere POST heeft een eigen nummer uit de browser. Komt hetzelfde nummer nog een keer binnen, bijvoorbeeld door
// dubbel klikken of een slechte verbinding? Dan gebeurt het niet nog een keer, en krijg je hetzelfde antwoord.

const { rij, doe } = require('../database');
const { nietGevonden, nu } = require('../hulp');
const instellingen = require('../instellingen');
const { weiger, mis, vandaag } = require('./basis');
const Rechten = require('./rechten');
const Tweestap = require('./tweestap');
const Handelingen = require('./handelingen');
const Logboek = require('./logboek');
const Instellen = require('./instellen');
const Functies = require('./functies');
const Scholen = require('./scholen');
const Gebruikers = require('./gebruikers');
const Prijzen = require('./prijzen');
const Verkoop = require('./verkoop');
const Geld = require('./geld');
const Medewerkers = require('./medewerkers');
const Bestanden = require('./bestanden');
const Bibliotheek = require('./bibliotheek');
const Aanbod = require('./aanbod');
const Persoonlijk = require('../persoonlijk');
const Generators = require('./generators');
const Support = require('./support');
const Website = require('./website');
const Privacy = require('./privacy');
const Systeem = require('./systeem');
const Rapporten = require('./rapporten');
const Signalen = require('./signalen');
const { zoek } = require('./zoeken');
const Uitvoer = require('./uitvoer');
const Winkel = require('../winkel/beheer');
const Lespakketten = require('../winkel/materiaal');
const Collectie = require('../winkel/collectiebeheer');
const Inhoud = require('./inhoud');
const Werkbladen = require('../winkel/werkbladbeheer');
const Nieuws = require('../nieuws/beheer');
const Generatorbeheer = require('../winkel/generatorkoppeling').beheer();

// Geplande prijzen, contracten en lessen die vandaag ingaan
function bijwerken() { Verkoop.werkBij(); Bibliotheek.werkBij(); }

// ---------- Eén verzoek, één keer ----------

const GEHEIM = /"(code|codes|herstelcodes|geheim)":/;   // een activatiecode mag nergens blijven staan
async function eenKeer(ik, id, werk) {
  if (!/^[0-9a-f]{32}$/.test(String(id ?? ''))) throw mis('Dit verzoek mist een nummer. Laad de pagina opnieuw.');
  const al = rij('SELECT antwoord FROM verzoeken WHERE id = ? AND wie = ?', id, ik.id)?.antwoord;
  if (al === 'bezig') throw weiger(409, 'bezig', 'Dit is al bezig. Wacht even en ververs dan de lijst.');
  if (al === 'geheim') throw weiger(409, 'al-gedaan', 'Dit is al gelukt. De codes kun je maar één keer zien. Maak zo nodig een nieuwe code.');
  if (al) return JSON.parse(al);
  doe("INSERT INTO verzoeken (id, wie, antwoord, op) VALUES (?, ?, 'bezig', ?)", id, ik.id, nu());
  try {
    const uit = await werk(), tekst = JSON.stringify(uit ?? {});
    doe('UPDATE verzoeken SET antwoord = ? WHERE id = ? AND wie = ?', GEHEIM.test(tekst) ? 'geheim' : tekst, id, ik.id);
    return uit;
  } catch (fout) { doe('DELETE FROM verzoeken WHERE id = ? AND wie = ?', id, ik.id); throw fout; }
}


// ---------- Binnenkomen ----------

// Wat moet deze persoon nog doen voordat het beheer opengaat?
function begin(ik) {
  if (!ik) return { stap: 'inloggen' };
  const word = Tweestap.magWorden(ik);   // er ligt een eenmalige code voor dit account klaar
  if (!ik.beheer && !word) return { stap: 'geen-toegang', naam: ik.naam };
  if (word || ik.beheer.medewerker) {
    if (!Tweestap.isAan(ik.id)) return { stap: 'instellen', naam: ik.naam, eigenaar: word };
    if (!Rechten.bevestigd(ik)) return { stap: 'code', naam: ik.naam, eigenaar: word };
  }
  return { stap: word ? 'eigenaar' : 'klaar', naam: ik.naam };
}
const eisStap = (ik) => { if (!ik || (!ik.beheer && !Tweestap.magWorden(ik))) throw nietGevonden(); };

const kort = (recht, ik) => (Rechten.heeft(ik, recht) ? (Rechten.mag(ik, recht) ? 'alles' : 'deel') : false);
function schil(ik) {
  const b = ik.beheer;
  return {
    ik: { id: ik.id, naam: ik.naam, gebruikersnaam: ik.gebruikersnaam, docent: ik.rol === 'docent', functie: b.eigenaar ? 'Eigenaar' : Rechten.FUNCTIES[b.functie]?.naam ?? 'Schoolbeheerder', eigenaar: b.eigenaar, medewerker: b.medewerker, tweestap: Tweestap.isAan(ik.id) },
    mag: { ...Object.fromEntries(Object.keys(Rechten.RECHTEN).map((r) => [r, kort(r, ik)])), schoolzicht: kort('schoolzicht', ik), eigenaar: b.eigenaar },
    scholen: Scholen.keuze(ik), schooltypes: Scholen.SOORTEN, talen: Instellen.lees('algemeen').talen, schooljaren: Instellen.schooljaren(), schooljaar: Instellen.schooljaarVan(vandaag()).naam, vandaag: vandaag(), proef: instellingen.proef, huisstijl: Instellen.lees('huisstijl'), modules: Instellen.lees('modules').aan,
    functies: Object.entries(Functies.FUNCTIES).map(([sleutel, f]) => ({ sleutel, naam: f.naam, voor: f.voor, nog: Boolean(f.nog), ai: Boolean(f.ai) })), pakketten: Functies.VOLGORDE.map((p) => [p, Functies.PAKKETNAAM[p]]),
  };
}

const INSTELLINGEN = ['schooljaren', 'algemeen', 'btw', 'modules', 'huisstijl'];
function bewaarInstelling(ik, sleutel, body) {
  Rechten.eis(ik, 'instellingen');
  if (!INSTELLINGEN.includes(sleutel)) throw nietGevonden();
  return Rechten.samen(() => { const { voor, na } = Instellen.bewaar(ik, sleutel, body); Logboek.leg(ik, { handeling: 'instelling gewijzigd', soort: 'instelling', id: sleutel, voor, na }); return na; });
}

const lijst = (functie) => ({ ik, vraag }) => functie(ik, vraag);

const BEHEER = [
  ['GET start', ({ ik }) => schil(ik)],
  ['GET overzicht', lijst(Signalen.overzicht)],
  ['POST overzicht/actie', ({ ik, body }) => Signalen.zet(ik, body)],
  ['GET zoeken', ({ ik, vraag }) => zoek(ik, vraag.zoek)],
  ['POST handeling/:soort/kijk', ({ ik, body, deel }) => Handelingen.kijk(ik, deel.soort, body.gegevens), 'lees'],
  ['POST handeling/:soort', ({ ik, body, deel, koppen, zetCookies }) => Handelingen.voerUit(ik, deel.soort, body, koppen, zetCookies)],
  ['GET download/:id', ({ ik, deel }) => Uitvoer.download(ik, deel.id)],

  // Scholen
  ['GET scholen', lijst(Scholen.lijst)],
  ['POST scholen', ({ ik, body }) => Scholen.maak(ik, body)],
  ['GET scholen/:id', ({ ik, deel }) => Scholen.dossier(ik, deel.id)],
  ['PUT scholen/:id', ({ ik, deel, body }) => Scholen.wijzig(ik, deel.id, body)],
  ['PUT scholen/:id/microsoft', ({ ik, deel, body }) => Scholen.koppelMicrosoft(ik, deel.id, body)],
  ['POST scholen/:id/vestigingen', ({ ik, deel, body }) => Scholen.bewaarVestiging(ik, deel.id, null, body)],
  ['PUT scholen/:id/vestigingen/:wat', ({ ik, deel, body }) => Scholen.bewaarVestiging(ik, deel.id, deel.wat, body)],
  ['POST scholen/:id/contactpersonen', ({ ik, deel, body }) => Scholen.bewaarContact(ik, deel.id, null, body)],
  ['PUT scholen/:id/contactpersonen/:wat', ({ ik, deel, body }) => Scholen.bewaarContact(ik, deel.id, deel.wat, body)],
  ['GET scholen/:id/logboek', ({ ik, deel, vraag }) => { const s = Scholen.school(ik, deel.id, ['logboek']); return Logboek.lijst(Rechten.grens(ik, 'logboek'), vraag, { school: s.id }); }],
  ['GET scholen/:id/bestanden', ({ ik, deel }) => { const s = Scholen.school(ik, deel.id, ['financien', 'scholen', 'logboek']); return { offertes: Rechten.mag(ik, 'financien', s.id) ? Verkoop.offertes(ik, { school: s.id, alles: true }).rijen : null, facturen: Rechten.mag(ik, 'financien', s.id) ? Geld.facturen(ik, { school: s.id, alles: true }).rijen : null }; }],
  ['GET besturen', ({ ik }) => ({ besturen: Scholen.besturen(ik) })],
  ['POST besturen', ({ ik, body }) => Scholen.maakBestuur(ik, body)],

  // Gebruikers en klassen
  ['GET gebruikers', lijst(Gebruikers.lijst)],
  ['POST gebruikers', ({ ik, body }) => Gebruikers.nodigUit(ik, body)],
  ['GET gebruikers/:id', ({ ik, deel }) => Gebruikers.dossier(ik, deel.id)],
  ['PUT gebruikers/:id', ({ ik, deel, body }) => Gebruikers.wijzig(ik, deel.id, body)],
  ['POST gebruikers/:id/herstel', ({ ik, deel }) => Gebruikers.herstel(ik, deel.id)],
  ['GET toegang/:id', ({ ik, deel, vraag }) => Gebruikers.controleerToegang(ik, deel.id, vraag.functie)],
  ['GET klassen', lijst(Gebruikers.klassen)],
  ['POST klassen', ({ ik, body }) => Gebruikers.maakKlas(ik, body)],
  ['GET klassen/:id', ({ ik, deel }) => Gebruikers.klas(ik, deel.id)],
  ['POST klassen/:id/code-sluiten', ({ ik, deel }) => Gebruikers.sluitUitnodiging(ik, deel.id)],
  ['GET import/sjabloon', ({ ik }) => { if (!Rechten.heeft(ik, 'gebruikers')) throw nietGevonden(); return { bestand: { naam: 'klassenlijst-sjabloon.csv', soort: 'text/csv; charset=utf-8', inhoud: Buffer.from(Gebruikers.sjabloon()) } }; }],
  ['POST import/kijk', ({ ik, body }) => Gebruikers.kijkLijst(ik, body), 'lees'],

  // Aanvragen, offertes, contracten
  ['GET aanvragen', lijst(Verkoop.aanvragen)],
  ['POST aanvragen', ({ ik, body }) => Verkoop.maakAanvraag(ik, body)],
  ['GET aanvragen/:id', ({ ik, deel }) => Verkoop.toonAanvraag(ik, deel.id)],
  ['PUT aanvragen/:id', ({ ik, deel, body }) => Verkoop.wijzigAanvraag(ik, deel.id, body)],
  ['POST uitbreiding', ({ ik, body }) => Verkoop.vraagUitbreiding(ik, body)],
  ['GET offertes', lijst(Verkoop.offertes)],
  ['POST offertes/bereken', ({ ik, body }) => Verkoop.berekenOfferte(ik, body), 'lees'],
  ['POST offertes', ({ ik, body }) => Verkoop.maakOfferte(ik, body)],
  ['GET offertes/:id', ({ ik, deel }) => Verkoop.toonOfferte(ik, deel.id)],
  ['POST offertes/:id/versie', ({ ik, deel, body }) => Verkoop.nieuweVersie(ik, deel.id, body)],
  ['POST offertes/:id/status', ({ ik, deel, body }) => Verkoop.zetOfferteStatus(ik, deel.id, body)],
  ['POST offertes/:id/contract', ({ ik, deel }) => Verkoop.maakContract(ik, deel.id)],
  ['GET contracten', lijst(Verkoop.contracten)],
  ['GET contracten/:id', ({ ik, deel }) => Verkoop.toonContract(ik, deel.id)],
  ['GET contracten/:id/plaatsen', ({ ik, deel, vraag }) => Verkoop.plaatsenVan(ik, deel.id, vraag)],
  ['POST pilots', ({ ik, body }) => Verkoop.maakPilot(ik, body)],

  // Geld en prijzen
  ['GET facturen', lijst((ik, vraag) => Geld.facturen(ik, vraag))],
  ['POST facturen', ({ ik, body }) => Geld.registreer(ik, body)],
  ['GET facturen/:id', ({ ik, deel }) => Geld.toon(ik, deel.id)],
  ['POST facturen/:id/betaling', ({ ik, deel, body }) => Geld.betaal(ik, deel.id, body)],
  ['GET betalingen', lijst(Geld.betalingen)],
  ['GET financieel', lijst(Geld.overzicht)],
  ['GET prijzen', ({ ik }) => Prijzen.overzicht(ik)],
  ['POST prijzen', ({ ik, body }) => Prijzen.maakConcept(ik, body)],
  ['PUT prijzen/:id', ({ ik, deel, body }) => Prijzen.bewaarConcept(ik, deel.id, body)],

  // Lesmateriaal
  ['GET inhoud', ({ ik, vraag }) => Inhoud.overzicht(ik, vraag)],
  ['GET inhoud/csv', ({ ik, vraag }) => Inhoud.csv(ik, vraag)],
  ['GET bibliotheek', lijst(Bibliotheek.lijst)],
  ['POST bibliotheek', ({ ik, body }) => Bibliotheek.maak(ik, body)],
  ['GET bibliotheek-keuzes', ({ ik }) => { Rechten.eisEen(ik, ['redactie', 'publicatie']); return Bibliotheek.keuzes(ik); }],
  ['GET websitelessen', lijst(Bibliotheek.websitelijst)],
  ['POST websitelessen/kopie', ({ ik, body }) => Bibliotheek.kopieVanWebsite(ik, body)],
  ['GET bibliotheek/:id', ({ ik, deel }) => Bibliotheek.bekijk(ik, deel.id)],
  ['PUT bibliotheek/:id', ({ ik, deel, body }) => Bibliotheek.bewaar(ik, deel.id, body)],
  ['POST bibliotheek/:id/kopie', ({ ik, deel }) => Bibliotheek.kopieer(ik, deel.id)],
  ['POST bibliotheek/:id/controle', ({ ik, deel, body }) => Bibliotheek.terControle(ik, deel.id, body)],
  ['GET bibliotheek/:id/voorbeeld', ({ ik, deel, vraag }) => Bibliotheek.voorbeeld(ik, deel.id, vraag.wie)],
  ['GET bibliotheek/:id/vergelijk', ({ ik, deel, vraag }) => Bibliotheek.vergelijk(ik, deel.id, vraag.van, vraag.naar)],
  ['PUT categorieen', ({ ik, body }) => Bibliotheek.bewaarCategorieen(ik, body)],
  // Toegang en aanbod. Een sleutel heeft tekens zoals : en /. Daarom staat hij achter het vraagteken en niet in het adres.
  ['GET aanbod', lijst(Aanbod.lijst)],
  ['GET aanbod/onderdeel', ({ ik, vraag }) => Aanbod.bekijk(ik, vraag.sleutel)],
  ['POST aanbod/voorbeeld', ({ ik, body }) => Aanbod.voorbeeld(ik, body), 'lees'],
  ['GET aanbod/controle', ({ ik, vraag }) => Aanbod.controleer(ik, vraag.sleutel, vraag.wie)],
  ['GET startindeling', ({ ik }) => Aanbod.startindeling(ik)],
  ['GET gratis-accounts', lijst(Persoonlijk.lijst)],

  ['GET bestanden', lijst(Bestanden.lijst)],
  ['POST bestanden', ({ ik, zoek: z, rauw }) => Bestanden.upload(ik, z, rauw), 'rauw'],
  ['GET bestanden/:id', ({ ik, deel }) => Bestanden.bekijk(ik, deel.id)],
  ['GET bestanden/:id/download', ({ ik, deel }) => { Rechten.eisEen(ik, ['redactie', 'publicatie']); return Bestanden.download(ik, deel.id); }],

  // Generators en AI
  ['GET generators', ({ ik }) => Generators.overzicht(ik)],
  ['GET generators/:id', ({ ik, deel }) => Generators.bekijk(ik, deel.id)],
  ['PUT generators/:id', ({ ik, deel, body }) => Generators.bewaarConcept(ik, deel.id, body)],
  ['POST generators/:id/voorbeeld', ({ ik, deel, body }) => Generators.voorbeeld(ik, deel.id, body), 'lees'],
  ['POST generator-tekst/bibliotheek', ({ ik, body }) => Generators.naarBibliotheek(ik, body)],
  ['GET limieten', lijst(Generators.limieten)],
  ['PUT limieten', ({ ik, body }) => Generators.zetLimiet(ik, body)],
  ['GET verbruik', lijst(Generators.verbruik)],
  ['GET casussen', ({ ik }) => Generators.casussen(ik)],

  // Support, mededelingen en website
  ['GET tickets', lijst(Support.lijst)],
  ['POST tickets', ({ ik, body }) => Support.maak(ik, body)],
  ['GET tickets/:id', ({ ik, deel }) => Support.bekijk(ik, deel.id)],
  ['PUT tickets/:id', ({ ik, deel, body }) => Support.wijzig(ik, deel.id, body)],
  ['POST tickets/:id/bericht', ({ ik, deel, body }) => Support.antwoord(ik, deel.id, body)],
  ['GET mededelingen', lijst(Support.mededelingen)],
  ['POST mededelingen', ({ ik, body }) => Support.bewaarMededeling(ik, null, body)],
  ['PUT mededelingen/:id', ({ ik, deel, body }) => Support.bewaarMededeling(ik, deel.id, body)],
  ['GET website', ({ ik }) => Website.overzicht(ik)],
  ['PUT website/:id', ({ ik, deel, body }) => Website.bewaar(ik, deel.id, body)],

  // Gebruik, systeem, privacy en logboek
  ['GET rapport', lijst(Rapporten.overzicht)],
  ['GET rapport/scholen', lijst(Rapporten.perSchool)],
  ['GET systeem', ({ ik }) => Systeem.gezondheid(ik)],
  ['GET taken', lijst(Systeem.taken)],
  ['POST taken', ({ ik, body }) => Systeem.start(ik, body.soort)],
  ['GET instellingen', ({ ik }) => { Rechten.eis(ik, 'instellingen'); return { ...Object.fromEntries(INSTELLINGEN.map((s) => [s, Instellen.metRevisie(s)])), moduleNamen: Instellen.MODULES }; }],
  ['PUT instellingen/:id', ({ ik, deel, body }) => bewaarInstelling(ik, deel.id, body)],
  ['GET privacy', lijst(Privacy.verzoeken)],
  ['POST privacy', ({ ik, body }) => Privacy.maakVerzoek(ik, body)],
  ['PUT privacy/:id', ({ ik, deel, body }) => Privacy.wijzigVerzoek(ik, deel.id, body)],
  ['GET afspraken', lijst(Privacy.afspraken)],
  ['PUT afspraken/:id', ({ ik, deel, body }) => Privacy.bewaarAfspraak(ik, deel.id, body)],
  ['GET inzage/:id', ({ ik, deel }) => Privacy.inzage(ik, deel.id)],
  ['GET logboek', ({ ik, vraag }) => { const g = Rechten.grens(ik, 'logboek'); if (g.leeg) throw nietGevonden(); return Logboek.lijst(g, vraag); }],

  // Docentenbibliotheek: het materiaal
  ['GET lespakketten', lijst(Lespakketten.lijst)],
  ['POST lespakketten', ({ ik, body }) => Lespakketten.maak(ik, body)],
  ['GET lespakketten-keuzes', ({ ik }) => { Rechten.eisEen(ik, Lespakketten.RECHT); return { ...Lespakketten.keuzes(), startcollectie: Lespakketten.startcollectie() }; }],
  ['POST lespakketten-startcollectie', ({ ik }) => Lespakketten.leesAlles(ik)],
  ['GET lespakketten-losse-lessen', lijst(Lespakketten.losseLessen)],
  ['GET lespakketten-bestaand', lijst(Lespakketten.bestaand)],
  ['POST lespakketten-bestaand', ({ ik, body }) => Lespakketten.maakConcept(ik, body)],
  ['GET lespakketten/:id', ({ ik, deel }) => Lespakketten.bekijk(ik, deel.id)],
  ['PUT lespakketten/:id', ({ ik, deel, body }) => Lespakketten.bewaar(ik, deel.id, body)],
  ['POST lespakketten/:id/kopie', ({ ik, deel }) => Lespakketten.kopieer(ik, deel.id)],
  ['PUT lespakketten/:id/adres', ({ ik, deel, body }) => Lespakketten.zetAdres(ik, deel.id, body)],
  ['GET lespakketten/:id/zip', ({ ik, deel, vraag }) => Lespakketten.zip(ik, deel.id, vraag)],
  ['POST lespakketten-bestand/:id', ({ ik, deel, body }) => Lespakketten.zetDoelgroep(ik, deel.id, body)],

  ['PUT lespakketten/:id/voorbeeld', ({ ik, deel, body }) => Werkbladen.zetVoorbeeld(ik, deel.id, body)],

  // Docentenbibliotheek: gratis werkbladen, en de generator
  ['GET winkel/werkbladen', ({ ik }) => Werkbladen.overzicht(ik)],
  ['GET winkel/werkbladen/lijst', lijst(Werkbladen.lijst)],
  ['GET winkel/werkbladen/csv', lijst(Werkbladen.csv)],
  ['GET winkel/werkbladen/stand', ({ ik }) => Werkbladen.stand(ik)],
  ['POST winkel/werkbladen/nakijken', ({ ik }) => Werkbladen.kijkNa(ik)],
  ['GET winkel/generator', ({ ik }) => Generatorbeheer.overzicht(ik)],
  ['POST winkel/generator/kostentest', ({ ik }) => Generatorbeheer.test(ik)],
  ['POST winkel/generator/licentie', ({ ik, body }) => Generatorbeheer.zoekLicentie(ik, body)],

  // Docentenbibliotheek: aanbod, verkoop en instellingen
  ['GET winkel', ({ ik }) => Winkel.overzicht(ik)],
  ['GET winkel/aanbod', ({ ik }) => Winkel.aanbod(ik)],
  ['GET winkel/bestellingen', lijst(Winkel.bestellingen)],
  ['GET winkel/bestellingen/:id', ({ ik, deel }) => Winkel.bestelling(ik, deel.id)],
  ['POST winkel/bestellingen/:id/controleer', ({ ik, deel }) => Winkel.controleer(ik, deel.id)],
  ['GET winkel/abonnementen', lijst(Winkel.abonnementen)],
  ['POST winkel/post/:id', ({ ik, deel }) => Winkel.postOpnieuw(ik, deel.id)],
  ['GET winkel/cijfers', ({ ik, vraag }) => Winkel.cijfers(ik, vraag)],
  ['GET winkel/instellingen', ({ ik }) => Winkel.instellingen(ik)],
  ['PUT winkel/instellingen/:id', ({ ik, deel, body }) => Winkel.bewaar(ik, deel.id, body)],
  ['GET winkel/weergave', ({ ik }) => Winkel.weergave(ik)],

  // Docentenbibliotheek: klopt de verzameling losse lessen?
  ['GET winkel/collectie', ({ ik }) => Collectie.overzicht(ik)],
  ['GET winkel/collectie/lijst', lijst(Collectie.lijst)],
  ['GET winkel/collectie/csv', lijst(Collectie.csv)],
  ['GET winkel/collectie/stand', ({ ik }) => Collectie.stand(ik)],
  ['POST winkel/collectie/inlezen', ({ ik, body }) => Collectie.leesIn(ik, body)],
  ['POST winkel/collectie/doublure', ({ ik, body }) => Collectie.oordeel(ik, body)],
  ['POST winkel/startset/kijk', ({ ik, body }) => Collectie.kijkStartset(ik, body)],
  ['POST winkel/startset', ({ ik, body }) => Collectie.leesStartset(ik, body)],
  ['POST winkel/luisterlessen/kijk', ({ ik, body }) => Collectie.kijkLuister(ik, body)],
  ['POST winkel/luisterlessen', ({ ik, body }) => Collectie.leesLuister(ik, body)],
  ['POST winkel/spreeklessen/kijk', ({ ik, body }) => Collectie.kijkSpreek(ik, body)],
  ['POST winkel/spreeklessen', ({ ik, body }) => Collectie.leesSpreek(ik, body)],
  ...(instellingen.proef ? [
    ['GET winkel/test', ({ ik }) => Winkel.testomgeving(ik)],
    ['POST winkel/test/klok', ({ ik, body }) => Winkel.testKlok(ik, body)],
    ['POST winkel/test/betaling', ({ ik, body }) => Winkel.testBetaling(ik, body)],
    ['POST winkel/test/scenario', ({ ik, body }) => Winkel.testScenario(ik, body)],
    ['POST winkel/test/storing', ({ ik, body }) => Winkel.testStoring(ik, body)],
  ] : []),

  // Ten Past News: de wekelijkse nieuwsles
  ['GET nieuws', ({ ik }) => Nieuws.overzicht(ik)],
  ['POST nieuws-wachtrij', ({ ik, body }) => Nieuws.inWachtrij(ik, body)],
  ['GET nieuws/:id', ({ ik, deel }) => Nieuws.toon(ik, deel.id)],
  ['PUT nieuws/:id', ({ ik, deel, body }) => Nieuws.bewerk(ik, deel.id, body)],

  // Medewerkers: alleen de eigenaar
  ['GET medewerkers', ({ ik }) => Medewerkers.lijst(ik)],
  ['GET medewerkers-zoeken', ({ ik, vraag }) => Medewerkers.zoek(ik, vraag.naam)],
  ['POST medewerkers/:id/code', ({ ik, deel }) => Medewerkers.nieuweCode(ik, deel.id)],
].map(([adres, werk, soort]) => {
  const [methode, pad] = adres.split(' ');
  const uitvoer = async (alles) => {
    const door = { ...alles, vraag: Object.fromEntries([...alles.zoek].filter(([k]) => k !== 'alles').map(([k, w]) => [k, w.slice(0, 200)])) };
    bijwerken();
    if (methode !== 'POST' || soort) return werk(door);
    return eenKeer(alles.ik, alles.body.verzoekId, () => werk(door));
  };
  return [`${methode} /api/beheer/${pad}`, 'beheer', uitvoer, soort === 'rauw' ? { rauw: Bestanden.GROOTST } : {}];
});

const OPEN = [
  ['GET /api/beheer/begin', 'open', ({ ik }) => begin(ik)],
  ['POST /api/beheer/tweestap/begin', 'open', ({ ik, body, koppen }) => { eisStap(ik); return Tweestap.begin(ik, koppen, body.wachtwoord); }],
  ['POST /api/beheer/tweestap/bevestig', 'open', async ({ ik, body, koppen, zetCookies }) => { eisStap(ik); const { cookies } = await Tweestap.bevestig(ik, koppen, body); if (cookies.length) zetCookies(cookies); return { ok: true }; }],
  ['POST /api/beheer/eigenaar', 'open', ({ ik, body }) => { eisStap(ik); if (!Rechten.bevestigd(ik)) throw weiger(403, 'tweede-stap', 'Bevestig eerst dat jij het bent, met de code uit je app.'); Tweestap.wordEigenaar(ik, body.code); return { ok: true }; }],
];

// De eerste prijslijst, categorieën en instellingen van de generators. Daarna alleen nog wat jij in het beheer verandert.
function zetKlaar() { Prijzen.zetEerste(); Bibliotheek.zetEerste(); Generators.zetEerste(); bijwerken(); }

module.exports = { WEGEN: [...OPEN, ...BEHEER], bijwerken, zetKlaar };
