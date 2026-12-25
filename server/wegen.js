'use strict';

// Schoolserver: de lijst met alle aanvragen. Links staat het adres, dan wie erbij mag, dan wat er gebeurt.
//   docent     alleen voor docenten
//   beheerder  alleen voor een docent die ook de school regelt
//   leerling   alleen voor leerlingen
//   null       iedereen die is ingelogd op een school
//   account    een docent, of iemand met een gratis persoonlijk account
//   open       ook zonder inloggen
//   beheer     alleen voor het Admin Dashboard. Die lijst staat in admin/wegen.js.

const { doe } = require('./database');
const { Fout, tekst } = require('./hulp');
const { eisRol, magNog, telFout, vergeetFouten } = require('./toegang');
const instellingen = require('./instellingen');
const Inloggen = require('./inloggen');
const Klassen = require('./klassen');
const Lessen = require('./lessen');
const Werk = require('./werk');
const Overzicht = require('./overzicht');
const Materiaal = require('./materiaal');
const School = require('./school');
const Kopie = require('./kopie');
const Admin = require('./admin/wegen');
const Prijzen = require('./admin/prijzen');
const Verkoop = require('./admin/verkoop');
const Bibliotheek = require('./admin/bibliotheek');
const Bestanden = require('./admin/bestanden');
const Generators = require('./admin/generators');
const Support = require('./admin/support');
const Website = require('./admin/website');
const Aanbod = require('./admin/aanbod');
const Persoonlijk = require('./persoonlijk');

// Voert iets uit, en telt mee als het mislukt. Na te veel fouten moet je even wachten.
async function metGrens(sleutels, werk) {
  for (const [sleutel, grens] of sleutels) magNog(sleutel, grens);
  try {
    const uit = await werk();
    vergeetFouten(sleutels[0][0]);
    return uit;
  } catch (fout) {
    if (fout.telt !== false) for (const [sleutel] of sleutels) telFout(sleutel);
    throw fout;
  }
}

const PAGINA = /^\/[a-z-]+\.html(#[\w/-]*)?$/;
const terugNaar = (adres, standaard) => (PAGINA.test(adres ?? '') ? adres : standaard);
const kortProfiel = (ik) => ik && { naam: ik.naam, gebruikersnaam: ik.gebruikersnaam, rol: ik.rol, school: ik.school, tijdzone: ik.tijdzone, nl: ik.nl, id: ik.id, ...(ik.soort && { soort: ik.soort }), beheerder: ik.beheerder, beheer: Boolean(ik.beheer) };
// Een openbaar formulier: van één internetadres komen er per kwartier niet meer dan dit aantal binnen
const telMee = (sleutel, grens) => { magNog(sleutel, grens); telFout(sleutel); };

// In de docentenbibliotheek maakt niemand een nieuw account of een aanvraag voor een school. Bestaande accounts blijven werken.
const alleenVorig = () => { if (require('./winkel/instel').isBibliotheek()) throw new Fout(409, 'dicht', 'New accounts are closed at the moment.', 'Dit kan op dit moment niet. Voor het lesmateriaal heb je geen account nodig.'); };

function zetMateriaal(ik, body) {
  if (body.module === 'library') Bibliotheek.eisOnline(String(body.versie ?? ''));
  Materiaal.eisToegang(ik, body);
  return Generators.metGenerator(ik, body, () => Lessen.materiaalKort(Materiaal.bewaar(body)));
}

const WEGEN = [
  // ---------- Inloggen ----------
  ['GET /api/ik', 'open', ({ ik }) => ({ ik: kortProfiel(ik), microsoft: Boolean(instellingen.microsoft), proef: instellingen.proef, begin: School.isLeeg(), nu: Date.now() })],
  ['GET /api/proef', 'open', () => { if (!instellingen.proef) throw new Fout(404, 'niet-gevonden', 'Not found.', 'Niet gevonden.'); return require('./voorbeeld').metCodes(); }],
  ['POST /api/inloggen', 'open', async ({ body, koppen, ip, zetCookies }) => {
    const naam = tekst(body.gebruikersnaam, { naam: 'username', max: 60 }).toLowerCase();
    const uit = await metGrens([[`inloggen:${naam}`, 8], [`inloggen-ip:${ip}`, 300]], async () => {
      const gelukt = typeof body.wachtwoord === 'string' && body.wachtwoord.length <= 128 ? await Inloggen.logIn(koppen, naam, body.wachtwoord, body.onthoud) : null;
      if (!gelukt) throw new Fout(401, 'inloggen', 'The username or password is not correct.', 'De gebruikersnaam of het wachtwoord klopt niet.');
      return gelukt;
    });
    zetCookies(uit.cookies);
    return uit.tweede ? { tweede: true } : { rol: uit.rol };
  }],
  // De tweede stap, voor wie dat heeft aangezet: de code uit de app
  ['POST /api/inloggen/code', 'open', async ({ body, koppen, ip, zetCookies }) => {
    const uit = await metGrens([[`tweede-ip:${ip}`, 40]], async () => { const gelukt = await Inloggen.logInMetCode(koppen, body); if (!gelukt) throw new Fout(400, 'code', 'This code is not correct. A code works for 30 seconds.', 'Deze code klopt niet. Een code werkt 30 seconden.'); return gelukt; });
    zetCookies(uit.cookies);
    return { rol: uit.rol };
  }],
  // De eerste keer: de school en de beheerder maken, met de startcode uit de instellingen van de server
  ['POST /api/begin', 'open', async ({ body, koppen, ip, zetCookies }) => {
    const naam = await metGrens([[`begin-ip:${ip}`, 10], ['begin', 50]], () => School.begin(body).catch((fout) => { fout.telt = fout.code === 'startcode'; throw fout; }));
    const uit = await Inloggen.logIn(koppen, naam, body.wachtwoord, false);
    zetCookies(uit.cookies);
    return { rol: uit.rol };
  }],
  ['POST /api/uitloggen', 'open', async ({ koppen, zetCookies }) => { zetCookies(await Inloggen.logUit(koppen)); return { ok: true }; }],
  ['POST /api/activeren', 'open', async ({ body, koppen, ip, zetCookies }) => {
    const naam = tekst(body.gebruikersnaam, { naam: 'username', max: 60 }).toLowerCase();
    const wie = await metGrens([[`activeren:${naam}`, 8], [`activeren-ip:${ip}`, 200]], () => Inloggen.activeer(naam, body.code, body.wachtwoord).catch((fout) => { fout.telt = fout.code === 'code'; throw fout; }));
    vergeetFouten(`inloggen:${naam}`);
    const uit = await Inloggen.logIn(koppen, naam, body.wachtwoord, false);
    zetCookies(uit.cookies);
    return { rol: uit.rol, ...(wie.rol === 'persoonlijk' && { code: Persoonlijk.herstelcode(wie.id) }) };   // een herstelcode werkt één keer, dus er komt meteen een nieuwe
  }],
  ['POST /api/microsoft', 'open', async ({ body, koppen, zetCookies }) => { const uit = await Inloggen.naarMicrosoft(koppen, terugNaar(body.terug, '/inloggen.html#klaar'), false); zetCookies(uit.cookies); return { url: uit.url }; }],
  ['POST /api/microsoft/koppelen', null, async ({ koppen, zetCookies }) => { const uit = await Inloggen.naarMicrosoft(koppen, '/inloggen.html#gekoppeld', true); zetCookies(uit.cookies); return { url: uit.url }; }],
  ['POST /api/taal', null, ({ ik, body }) => { doe('UPDATE profielen SET nl_uitleg = ? WHERE gebruiker_id = ?', body.nl ? 1 : 0, ik.id); return { nl: Boolean(body.nl) }; }],

  // ---------- Voor iedereen: prijzen, aanvraag en teksten van de website ----------
  ['GET /api/prijzen', 'open', () => Prijzen.openbaar()],
  ['POST /api/prijzen/bereken', 'open', ({ body }) => Prijzen.rekenOpenbaar(body)],
  ['POST /api/aanvraag', 'open', ({ body, ip }) => { alleenVorig(); telMee(`aanvraag-ip:${ip}`, 20); return Verkoop.vraagAan(body); }],
  ['GET /api/website', 'open', () => Website.openbaar()],
  ['GET /api/mededelingen', null, ({ ik }) => ({ mededelingen: Support.voorMij(ik) })],
  // Een vrijgegeven bestand is er voor iedereen. Ben je niet ingelogd, dan is het antwoord bij al het andere hetzelfde: log eerst in.
  ['GET /api/bestand/:id', 'open', ({ ik, deel }) => { try { return Bestanden.download(ik, deel.id); } catch (fout) { if (!ik && fout.status === 404) eisRol(null, null); throw fout; } }],

  // ---------- Gratis tools en lessen, en het gratis account ----------
  ['GET /api/gratis', 'open', ({ ik }) => ({ ...Aanbod.openbaar(ik), ik: ik && { rol: ik.rol, soort: ik.soort ?? null, gebruikersnaam: ik.gebruikersnaam }, account: Aanbod.accountHeeftZin() })],
  ['GET /api/gratis/les/:id', 'open', ({ ik, deel }) => Aanbod.bekijkLes(ik, deel.id)],
  ['POST /api/gratis/les/:id/nakijken', 'open', ({ ik, deel, body }) => Aanbod.kijkNa(ik, deel.id, body)],
  ['POST /api/account', 'open', async ({ ik, body, koppen, ip, zetCookies }) => {
    alleenVorig();
    if (ik) throw new Fout(409, 'al-ingelogd', 'You are already signed in.', 'Je bent al ingelogd. Log eerst uit.');
    telMee(`account-ip:${ip}`, 40);
    const { naam, code } = await Persoonlijk.maak(body), uit = await Inloggen.logIn(koppen, naam, body.wachtwoord, false);
    zetCookies(uit.cookies);
    return { rol: uit.rol, code };
  }],
  ['GET /api/account', 'account', ({ ik }) => Persoonlijk.bekijk(ik)],
  ['POST /api/account/code', 'persoonlijk', ({ ik, body }) => metGrens([[`wachtwoord:${ik.id}`, 8]], () => Persoonlijk.nieuweCode(ik, body))],
  ['DELETE /api/account', 'persoonlijk', ({ ik, body }) => metGrens([[`wachtwoord:${ik.id}`, 8]], () => Persoonlijk.verwijder(ik, body))],
  ['PUT /api/favorieten', 'account', ({ ik, body }) => Persoonlijk.favoriet(ik, body)],

  // ---------- Docent: bibliotheek, generators en hulp ----------
  ['GET /api/bibliotheek', 'docent', ({ ik }) => Bibliotheek.voorDocent(ik)],
  ['GET /api/generator/:id', 'docent', ({ ik, deel }) => Generators.voorPagina(ik, deel.id)],
  ['GET /api/nakijken/:id/ai', 'docent', ({ ik }) => Generators.knopVoor(ik)],
  ['POST /api/nakijken/:id/ai', 'docent', ({ ik, deel, body }) => Generators.beoordeel(ik, deel.id, body)],
  ['GET /api/vragen', 'docent', ({ ik }) => Support.mijn(ik)],
  ['POST /api/vragen', 'docent', ({ ik, body }) => Support.vraag(ik, body)],
  ['POST /api/vragen/:id', 'docent', ({ ik, deel, body }) => Support.reageer(ik, deel.id, body)],

  // ---------- Docent: klassen ----------
  ['GET /api/klassen', 'docent', ({ ik }) => ({ klassen: Klassen.lijst(ik), nakijken: Overzicht.nakijklijst(ik) })],
  ['POST /api/klassen', 'docent', ({ ik, body }) => Klassen.maak(ik, body)],
  ['GET /api/klassen/:id', 'docent', ({ ik, deel }) => ({ ...Klassen.bekijk(ik, deel.id), lessen: Overzicht.lessenVanKlas(ik, deel.id), inzicht: Overzicht.klasInzicht(ik, deel.id), nu: Date.now() })],
  ['PUT /api/klassen/:id', 'docent', ({ ik, deel, body }) => Klassen.wijzig(ik, deel.id, body)],
  ['POST /api/klassen/:id/archief', 'docent', ({ ik, deel, body }) => Klassen.archiveer(ik, deel.id, body.aan === true)],
  ['POST /api/klassen/:id/uitnodiging', 'docent', ({ ik, deel, body }) => Klassen.nodigUit(ik, deel.id, body)],
  ['DELETE /api/klassen/:id/uitnodiging', 'docent', ({ ik, deel }) => Klassen.sluitUitnodiging(ik, deel.id)],
  ['POST /api/klassen/:id/leerlingen', 'docent', ({ ik, deel, body }) => Klassen.maakLeerlingen(ik, deel.id, body)],
  ['POST /api/klassen/:id/leden/:lid', 'docent', ({ ik, deel, body }) => Klassen.wijzigLid(ik, deel.id, deel.lid, body)],
  ['POST /api/klassen/:id/groepen', 'docent', ({ ik, deel, body }) => Klassen.bewaarGroep(ik, deel.id, null, body)],
  ['PUT /api/klassen/:id/groepen/:groep', 'docent', ({ ik, deel, body }) => Klassen.bewaarGroep(ik, deel.id, deel.groep, body)],
  ['DELETE /api/klassen/:id/groepen/:groep', 'docent', ({ ik, deel }) => Klassen.wisGroep(ik, deel.id, deel.groep)],
  ['POST /api/leerlingen/:id/code', 'docent', ({ ik, deel }) => Klassen.nieuweCode(ik, deel.id)],

  // ---------- Docent: lessen maken en klaarzetten ----------
  ['GET /api/lessen', 'docent', ({ ik }) => ({ lessen: Lessen.lijst(ik) })],
  ['POST /api/lessen', 'docent', ({ ik, body }) => Lessen.maak(ik, body)],
  ['GET /api/lessen/:id', 'docent', ({ ik, deel }) => Lessen.bekijk(ik, deel.id)],
  ['PUT /api/lessen/:id', 'docent', ({ ik, deel, body }) => Lessen.bewaar(ik, deel.id, body)],
  ['DELETE /api/lessen/:id', 'docent', ({ ik, deel }) => Lessen.wis(ik, deel.id)],
  ['POST /api/lessen/:id/kopie', 'docent', ({ ik, deel }) => Lessen.kopieer(ik, deel.id)],
  ['POST /api/lessen/:id/klaarzetten', 'docent', ({ ik, deel, body }) => Lessen.publiceer(ik, deel.id, body)],
  ['GET /api/materiaal/keuzes', null, ({ zoek }) => Materiaal.keuzes({ module: zoek.get('module'), id: zoek.get('id'), niveau: zoek.get('niveau') })],
  ['POST /api/materiaal', 'docent', ({ ik, body }) => zetMateriaal(ik, body)],
  ['GET /api/materiaal/:id', 'docent', ({ ik, deel }) => { const { inhoud, soort, module, titel, ondertitel, niveau, aantal, sleutel, bron } = Materiaal.haal(deel.id); if (module === 'library') Bibliotheek.eisMateriaal(ik, bron.versie); return { materiaal: { inhoud, soort, module, titel, ondertitel, niveau, aantal }, sleutel }; }],

  // ---------- Docent: volgen en nakijken ----------
  ['GET /api/uitgaven/:id', 'docent', ({ ik, deel }) => Overzicht.lesOverzicht(ik, deel.id)],
  ['PUT /api/uitgaven/:id', 'docent', ({ ik, deel, body }) => Lessen.wijzigUitgave(ik, deel.id, body)],
  ['POST /api/uitgaven/:id/verlenging', 'docent', ({ ik, deel, body }) => Lessen.verleng(ik, deel.id, body)],
  ['POST /api/uitgaven/:id/poging', 'docent', ({ ik, deel, body }) => Werk.geefNieuwePoging(ik, deel.id, body)],
  ['POST /api/uitgaven/:id/vrijgeven', 'docent', ({ ik, deel }) => Werk.geefVrij(ik, deel.id)],
  ['GET /api/nakijken/:id', 'docent', ({ ik, deel }) => Werk.bekijkAlsDocent(ik, deel.id)],
  ['POST /api/nakijken/:id', 'docent', ({ ik, deel, body }) => Werk.beoordeel(ik, deel.id, body)],

  // ---------- Beheerder: de school regelen ----------
  ['GET /api/school', 'beheerder', ({ ik }) => School.bekijk(ik)],
  ['PUT /api/school', 'beheerder', ({ ik, body }) => School.wijzig(ik, body)],
  ['POST /api/school/opruimen', 'beheerder', ({ ik }) => School.ruimOp(ik)],
  ['POST /api/school/back-up', 'beheerder', () => ({ kopie: Kopie.maakKopie() })],
  ['POST /api/school/docenten', 'beheerder', ({ ik, body }) => School.voegDocentToe(ik, body)],
  ['POST /api/school/zoeken', 'beheerder', ({ ik, body }) => ({ accounts: School.zoek(ik, body.woord) })],
  ['PUT /api/school/accounts/:id', 'beheerder', ({ ik, deel, body }) => School.hernoem(ik, deel.id, body.naam)],
  ['POST /api/school/accounts/:id/code', 'beheerder', ({ ik, deel }) => School.nieuweCode(ik, deel.id)],
  ['POST /api/school/accounts/:id/docent', 'beheerder', ({ ik, deel }) => School.maakDocent(ik, deel.id)],
  ['POST /api/school/accounts/:id/beheerder', 'beheerder', ({ ik, deel, body }) => School.zetBeheerder(ik, deel.id, body.aan === true)],
  ['POST /api/school/accounts/:id/stop', 'beheerder', ({ ik, deel, body }) => School.stopDocent(ik, deel.id, body.naar)],
  ['POST /api/school/accounts/:id/inzage', 'beheerder', ({ ik, deel }) => School.inzage(ik, deel.id)],
  ['DELETE /api/school/accounts/:id', 'beheerder', ({ ik, deel }) => School.verwijder(ik, deel.id)],

  // ---------- Leerling ----------
  ['POST /api/uitnodiging', 'leerling', ({ ik, body, ip }) => Klassen.bekijkUitnodiging(ik, body, ip)],
  ['POST /api/uitnodiging/meedoen', 'leerling', ({ ik, body, ip }) => Klassen.doeMee(ik, body, ip)],
  ['GET /api/mijn', 'leerling', ({ ik }) => Overzicht.mijn(ik)],
  ['GET /api/mijn/lessen/:id', 'leerling', ({ ik, deel }) => Overzicht.mijnLes(ik, deel.id)],
  ['GET /api/mijn/feedback', 'leerling', ({ ik }) => ({ feedback: Overzicht.mijnFeedback(ik) })],
  ['GET /api/mijn/voortgang', 'leerling', ({ ik }) => Overzicht.mijnVoortgang(ik)],
  ['POST /api/onderdelen/:id/begin', 'leerling', ({ ik, deel }) => Werk.begin(ik, deel.id)],
  ['POST /api/oefenen', 'leerling', ({ ik, body }) => Werk.oefen(ik, body)],
  ['GET /api/werk/:id', 'leerling', ({ ik, deel }) => Werk.bekijk(ik, deel.id)],
  ['PUT /api/werk/:id', 'leerling', ({ ik, deel, body }) => Werk.bewaar(ik, deel.id, body)],
  ['POST /api/werk/:id/conflict', 'leerling', ({ ik, deel, body }) => Werk.losConflictOp(ik, deel.id, body)],
  ['POST /api/werk/:id/delen', 'leerling', ({ ik, deel, body }) => Werk.deel(ik, deel.id, body.aan === true)],
  ['POST /api/werk/:id/inleveren', 'leerling', ({ ik, deel, body }) => Werk.leverIn(ik, deel.id, body)],

  ...Admin.WEGEN,
  ...require('./winkel/wegen').WEGEN,
].map(([adres, rol, wat, extra]) => {
  const [methode, pad] = adres.split(' ');
  return { methode, pad, rol, doe: wat, patroon: new RegExp(`^${pad.replace(/:(\w+)/g, '(?<$1>[A-Za-z0-9_-]{1,64})')}$`), ...extra };
});

function find(methode, pad) {
  for (const weg of WEGEN) {
    const past = weg.methode === methode && pad.match(weg.patroon);
    if (past) return { ...weg, deel: past.groups ?? {} };
  }
  return null;
}

const eis = (ik, rol) => { if (rol !== 'open') eisRol(ik, rol); };

module.exports = { find, eis, WEGEN };
