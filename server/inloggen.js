'use strict';

// Schoolserver: accounts, inloggen en activatiecodes.
//
// Het echte inlogwerk doet de bibliotheek Better Auth: wachtwoorden versleutelen, sessies maken en
// de koppeling met Microsoft. Wij geven maar een paar deuren van die bibliotheek vrij.
// Een leerling kan zich dus niet zelf aanmelden als docent, en kan zijn rol niet veranderen.
//
// Zo komt iemand binnen:
//   1. met Microsoft, als de school dat heeft ingesteld. Bij de eerste keer ontstaat het profiel vanzelf.
//   2. met een gebruikersnaam en een eigen wachtwoord. De docent geeft de eerste keer een activatiecode.
//   3. met een gratis persoonlijk account (persoonlijk.js). Dat hoort bij geen enkele school.

const crypto = require('node:crypto');
const instellingen = require('./instellingen');
const { haalPakket } = require('./pakketten');
const { db, rij, doe, samen, noteer } = require('./database');
const { Fout, ongeldig, nieuwId, nu, stempel, maakCode, leesCode } = require('./hulp');

const { betterAuth } = haalPakket('better-auth');
const { username, twoFactor } = haalPakket('better-auth/plugins');
const { getMigrations } = haalPakket('better-auth/db/migration');

const DAG = 24 * 60 * 60 * 1000;
const { adres, microsoft } = instellingen;

// Microsoft stuurt meer mee dan we nodig hebben. We bewaren alleen de naam en het vaste nummer van het account.
// Het e-mailadres van school slaan we niet op.
function leesMicrosoft(profiel) {
  if (profiel.tid !== microsoft.tenantId) throw new Error('Dit Microsoft-account hoort niet bij deze school');
  return { name: String(profiel.name ?? 'Student').slice(0, 80), email: `${profiel.oid}@microsoft.invalid`, emailVerified: false, image: null };
}

// De bibliotheek kan zelf ook nummers maken. Bij het testen ging dat één keer mis toen er meer mensen tegelijk
// binnenkwamen. Daarom geven wij elke nieuwe rij zelf een nummer.
const eigenNummer = { before: async () => ({ data: { id: nieuwId() } }) };

const ZONDER_SLEUTELS = { accessToken: null, refreshToken: null, idToken: null };

const auth = betterAuth({
  appName: 'English Hub',
  baseURL: adres,
  basePath: '/api/auth',
  secret: instellingen.geheim,
  database: db,
  trustedOrigins: [adres],
  telemetry: { enabled: false },
  logger: { level: 'error' },
  rateLimit: { enabled: false },   // dat doen we zelf in toegang.js. Een hele klas heeft namelijk vaak hetzelfde internetadres.
  onAPIError: { errorURL: `${adres}/inloggen.html` },
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 8, maxPasswordLength: 128 },
  session: { expiresIn: 7 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
  advanced: { cookiePrefix: 'englishhub', useSecureCookies: adres.startsWith('https://') },
  account: { updateAccountOnSignIn: false, accountLinking: { enabled: true, trustedProviders: ['microsoft'], allowDifferentEmails: true } },
  // twoFactor is de tweede stap voor het beheer: een code uit een app op je telefoon
  plugins: [username({ minUsernameLength: 3, maxUsernameLength: 40 }), twoFactor({ issuer: 'English Hub' })],
  ...(microsoft && { socialProviders: { microsoft: {
    ...microsoft, prompt: 'select_account', disableDefaultScope: true, scope: ['openid', 'profile'],
    disableProfilePhoto: true, mapProfileToUser: leesMicrosoft,
  } } }),
  databaseHooks: {
    // De sleutels van Microsoft hebben we niet nodig. Die bewaren we dus niet.
    account: {
      create: { before: async () => ({ data: { id: nieuwId(), ...ZONDER_SLEUTELS } }) },
      update: { before: async () => ({ data: ZONDER_SLEUTELS }) },
    },
    // Inloggen met Microsoft gaat niet via logIn(). Daarom onthouden we hier dat het bij deze school is gelukt.
    session: { create: { ...eigenNummer, after: async (sessie, waar) => {
      if (!waar?.path?.startsWith('/callback')) return;
      telInlog(sessie.userId);
      doe('UPDATE scholen SET login_gelukt_op = ? WHERE ms_tenant = ?', nu(), microsoft.tenantId);
    } } },
    verification: { create: eigenNummer },
    // Logt iemand voor het eerst in met Microsoft? Dan maken we hier het profiel. Dat is altijd een leerling.
    // Docent word je alleen met server/beheer.js.
    user: { create: { ...eigenNummer, after: async (gebruiker, waar) => {
      if (!waar?.path?.startsWith('/callback')) return;
      const school = rij('SELECT id FROM scholen WHERE ms_tenant = ?', microsoft.tenantId);
      if (!school) throw new Error('Deze school staat nog niet in de database');
      maakProfiel(gebruiker.id, school.id, 'leerling');
    } } },
  },
});

const maakProfiel = (id, schoolId, rol) => doe('INSERT INTO profielen (gebruiker_id, school_id, rol, gemaakt) VALUES (?, ?, ?, ?)', id, schoolId, rol, nu());

// Maakt de tabellen van de bibliotheek
async function zetTabellenKlaar() {
  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();
}


// ==================== WIE IS DIT? ====================

// Leest de cookie en zoekt het profiel. Geeft niets terug als iemand niet is ingelogd.
async function wieIsDit(koppen) {
  if (!koppen.get('cookie')) return { ik: null, cookies: [] };
  const { headers, response } = await auth.api.getSession({ headers: koppen, returnHeaders: true });
  const cookies = headers?.getSetCookie() ?? [];
  if (!response) return { ik: null, cookies };
  const { id, sessie } = { id: response.user.id, sessie: response.session.id };
  const profiel = rij(`SELECT p.*, s.naam AS school, s.tijdzone, u.name AS naam, u.username AS gebruikersnaam
    FROM profielen p JOIN scholen s ON s.id = p.school_id JOIN user u ON u.id = p.gebruiker_id WHERE p.gebruiker_id = ? AND ${OPEN}`, id);
  // Een medewerker van het platform hoeft niet bij een school te horen. Die heeft dan geen rol, en kan alleen in het beheer.
  const medewerker = !profiel && rij('SELECT u.name AS naam, u.username AS gebruikersnaam FROM medewerkers m JOIN user u ON u.id = m.gebruiker_id WHERE m.gebruiker_id = ? AND m.actief = 1', id);
  const eigen = !profiel && !medewerker && rij('SELECT p.soort, u.username AS gebruikersnaam FROM persoonlijk p JOIN user u ON u.id = p.gebruiker_id WHERE p.gebruiker_id = ? AND p.geblokkeerd_op IS NULL', id);
  if (eigen) return { cookies, ik: { id, sessieId: sessie, naam: eigen.gebruikersnaam, gebruikersnaam: eigen.gebruikersnaam, rol: 'persoonlijk', soort: eigen.soort, schoolId: null, vestigingId: null, school: '', tijdzone: instellingen.tijdzone, nl: true, beheerder: false, beheer: null } };
  if (!profiel && !medewerker) return { ik: null, cookies };
  const ik = profiel ? {
    id, sessieId: sessie, naam: profiel.naam, gebruikersnaam: profiel.gebruikersnaam, rol: profiel.rol, schoolId: profiel.school_id, vestigingId: profiel.vestiging_id,
    school: profiel.school, tijdzone: profiel.tijdzone, nl: Boolean(profiel.nl_uitleg), beheerder: profiel.beheerder === 1,
  } : { id, sessieId: sessie, ...medewerker, rol: null, schoolId: null, vestigingId: null, school: '', tijdzone: instellingen.tijdzone, nl: true, beheerder: false };
  ik.beheer = require('./admin/rechten').laad(ik);   // bij elke aanvraag opnieuw, dus een ingetrokken recht werkt meteen
  return { cookies, ik };
}

// Is dit account open? Niet gesloten, niet geblokkeerd, en de school ook niet.
const OPEN = 'p.actief = 1 AND p.geblokkeerd_op IS NULL AND s.geblokkeerd_op IS NULL AND s.gearchiveerd_op IS NULL';
function hoeStaatHet(id) {
  const p = rij(`SELECT p.rol, (${OPEN}) AS open, p.actief FROM profielen p JOIN scholen s ON s.id = p.school_id WHERE p.gebruiker_id = ?`, id);
  if (p?.open) return { rol: p.rol };
  if (rij('SELECT 1 FROM medewerkers WHERE gebruiker_id = ? AND actief = 1', id)) return { rol: 'medewerker' };
  const eigen = !p && rij('SELECT geblokkeerd_op AS dicht FROM persoonlijk WHERE gebruiker_id = ?', id);
  if (eigen && !eigen.dicht) return { rol: 'persoonlijk' };
  if (eigen) throw new Fout(403, 'geblokkeerd', 'This account is paused at the moment.', 'Dit account staat nu stil.');
  if (p?.actief) throw new Fout(403, 'geblokkeerd', 'Your access is paused at the moment. Ask your teacher or school administrator.', 'Je toegang staat nu even stil. Vraag je docent of schoolbeheerder.');
  return null;
}
// Onthoudt de dag. Zo kunnen we tellen hoeveel mensen er inlogden, zonder precies bij te houden wanneer.
function telInlog(id) {
  if (doe('UPDATE persoonlijk SET gezien_op = ? WHERE gebruiker_id = ?', nu(), id)) return;   // een persoonlijk account telt niet mee bij een school
  doe('UPDATE profielen SET gezien_op = ? WHERE gebruiker_id = ?', nu(), id);
  doe('INSERT OR IGNORE INTO inlogdagen (gebruiker_id, dag) VALUES (?, ?)', id, Temporal.Now.plainDateISO(instellingen.tijdzone).toString());
}

// Stuurt een aanvraag door naar de bibliotheek
const vraagAuth = (pad, koppen, inhoud) => {
  const door = new Headers({ 'content-type': 'application/json', origin: adres });
  for (const naam of ['cookie', 'user-agent']) if (koppen.get(naam)) door.set(naam, koppen.get(naam));
  return auth.handler(new Request(`${adres}/api/auth${pad}`, { method: 'POST', headers: door, body: JSON.stringify(inhoud) }));
};

async function logIn(koppen, gebruikersnaam, wachtwoord, onthoud) {
  const antwoord = await vraagAuth('/sign-in/username', koppen, { username: gebruikersnaam, password: wachtwoord, rememberMe: onthoud === true });
  if (!antwoord.ok) return null;
  const uit = await antwoord.json();
  if (uit.twoFactorRedirect) return { tweede: true, cookies: antwoord.headers.getSetCookie() };   // eerst nog de code uit de app
  const stand = hoeStaatHet(uit.user.id);
  if (stand) telInlog(uit.user.id);
  return stand && { ...stand, cookies: antwoord.headers.getSetCookie() };
}

// De tweede stap van het inloggen: de code uit de app, of een herstelcode
async function logInMetCode(koppen, { code, herstelcode }) {
  const antwoord = await vraagAuth(herstelcode ? '/two-factor/verify-backup-code' : '/two-factor/verify-totp', koppen, { code: herstelcode ? String(herstelcode).trim() : String(code ?? '').replace(/\D/g, '').slice(0, 6) });
  if (!antwoord.ok) return null;
  const { token, user } = await antwoord.json();
  const stand = hoeStaatHet(user.id);
  const sessie = rij('SELECT id FROM session WHERE token = ?', token);
  if (!stand || !sessie) return null;
  telInlog(user.id);
  require('./admin/tweestap').onthoud({ id: user.id }, sessie.id);   // het beheer hoeft de code nu niet nog eens te vragen
  return { ...stand, cookies: antwoord.headers.getSetCookie() };
}

async function logUit(koppen) {
  const antwoord = await vraagAuth('/sign-out', koppen, {});
  return antwoord.headers.getSetCookie();
}

// Naar Microsoft: om in te loggen, of om Microsoft te koppelen aan het account waarmee je nu bent ingelogd
async function naarMicrosoft(koppen, terug, koppel) {
  if (!microsoft) throw new Fout(404, 'geen-microsoft', 'Microsoft sign-in is not set up for this school.', 'Inloggen met Microsoft is op deze school niet ingesteld.');
  const antwoord = await vraagAuth(koppel ? '/link-social' : '/sign-in/social', koppen, { provider: 'microsoft', callbackURL: adres + terug, errorCallbackURL: `${adres}/inloggen.html` });
  const uit = await antwoord.json();
  if (!antwoord.ok || !uit.url) throw new Fout(502, 'microsoft', 'Microsoft sign-in does not work at the moment.', 'Inloggen met Microsoft lukt nu niet.');
  return { url: uit.url, cookies: antwoord.headers.getSetCookie() };
}


// ==================== ACCOUNTS MAKEN ====================

// Maakt van "Noor el Amrani" een gebruikersnaam zoals noor.e47
function bedenkNaam(naam) {
  const [voor = '', ...rest] = naam.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  const begin = `${(voor || 'leerling').slice(0, 14)}.${rest[0]?.[0] ?? ''}`;
  for (let poging = 0; ; poging++) {
    const kandidaat = `${begin}${crypto.randomInt(...(poging < 20 ? [10, 100] : [1000, 10000]))}`;
    if (!rij('SELECT 1 FROM user WHERE username = ?', kandidaat)) return kandidaat;
  }
}

async function maakAccount({ naam, gebruikersnaam, schoolId, rol }) {
  const { internalAdapter } = await auth.$context;
  const gebruiker = await internalAdapter.createUser({ name: naam, email: `${nieuwId()}@englishhub.invalid`, emailVerified: false, username: gebruikersnaam ?? bedenkNaam(naam) });
  if (schoolId) maakProfiel(gebruiker.id, schoolId, rol);   // een medewerker van het platform hoort niet bij een school
  return { id: gebruiker.id, naam: gebruiker.name, gebruikersnaam: gebruiker.username };
}

async function zetWachtwoord(gebruikerId, wachtwoord) {
  const { internalAdapter, password } = await auth.$context;
  const versleuteld = await password.hash(wachtwoord);
  if (rij("SELECT 1 FROM account WHERE userId = ? AND providerId = 'credential'", gebruikerId)) await internalAdapter.updatePassword(gebruikerId, versleuteld);
  else await internalAdapter.linkAccount({ userId: gebruikerId, providerId: 'credential', accountId: gebruikerId, password: versleuteld });
}


// Weet deze persoon het eigen wachtwoord nog? Dat vragen we voor iets dat je niet kunt terugdraaien.
async function kloptWachtwoord(gebruikerId, wachtwoord) {
  const { password } = await auth.$context, opgeslagen = rij("SELECT password FROM account WHERE userId = ? AND providerId = 'credential'", gebruikerId)?.password;
  return Boolean(opgeslagen) && await password.verify({ hash: opgeslagen, password: String(wachtwoord ?? '').slice(0, 128) });
}


// ==================== ACTIVATIECODES ====================

const CODE_DAGEN = 7;
const codeAfdruk = (gebruikerId, code) => stempel('activatie', `${gebruikerId}:${code}`);

// Maakt een nieuwe code. Alle oude codes van deze persoon werken dan niet meer.
// De code zelf zie je één keer. De database bewaart alleen een afdruk.
function maakActivatiecode(gebruikerId, doorWie, dagen = CODE_DAGEN) {
  const code = maakCode(crypto.randomBytes(10), 10);
  const verloopt = nu() + dagen * DAG;
  samen(() => {
    doe('UPDATE activatiecodes SET ingetrokken_op = ? WHERE gebruiker_id = ? AND gebruikt_op IS NULL AND ingetrokken_op IS NULL', nu(), gebruikerId);
    doe('INSERT INTO activatiecodes (id, gebruiker_id, afdruk, verloopt, gemaakt_door, gemaakt) VALUES (?, ?, ?, ?, ?, ?)', nieuwId(), gebruikerId, codeAfdruk(gebruikerId, code), verloopt, doorWie, nu());
    noteer(doorWie, 'activatiecode gemaakt', gebruikerId);
  });
  return { code: `${code.slice(0, 5)}-${code.slice(5)}`, verloopt };
}

// Wachtwoord vergeten, of weet iemand anders het? Dan stopt het oude wachtwoord meteen, en is er overal uitgelogd.
// Met de nieuwe code maakt de leerling of docent een nieuw wachtwoord. Het werk blijft in hetzelfde account.
const nieuweToegang = (gebruikerId, doorWie) => samen(() => {
  doe("DELETE FROM account WHERE userId = ? AND providerId = 'credential'", gebruikerId);
  doe('DELETE FROM session WHERE userId = ?', gebruikerId);
  return maakActivatiecode(gebruikerId, doorWie);
});

const MAKKELIJK = ['12345678', '123456789', '1234567890', 'password', 'wachtwoord', 'qwertyui', 'welkom01', 'welkom123', 'englishhub', 'password1'];
// Een docent kan bij het werk van de hele klas. Daarom moet dat wachtwoord langer zijn.
const LENGTE = { leerling: 8, persoonlijk: 10, docent: 12 };
function keurWachtwoord(wachtwoord, gebruikersnaam, rol = 'leerling') {
  const minstens = LENGTE[rol];
  if (typeof wachtwoord !== 'string' || wachtwoord.length < minstens) throw ongeldig(`Use at least ${minstens} characters.`, `Gebruik minstens ${minstens} tekens.`);
  if (wachtwoord.length > 128) throw ongeldig('Use fewer than 128 characters.', 'Gebruik minder dan 128 tekens.');
  const klein = wachtwoord.toLowerCase();
  if (MAKKELIJK.includes(klein) || /^(.)\1+$/.test(klein) || klein.includes(gebruikersnaam.toLowerCase())) throw ongeldig('This password is too easy to guess. Choose another one.', 'Dit wachtwoord is te makkelijk te raden. Kies een ander wachtwoord.');
}

const codeFout = () => new Fout(400, 'code', 'This username and code do not match, or the code is no longer valid. Ask your teacher for a new code.', 'Deze gebruikersnaam en code horen niet bij elkaar, of de code werkt niet meer. Vraag je docent om een nieuwe code.');

// De leerling kiest zelf een wachtwoord. Het account blijft hetzelfde, dus het werk blijft bewaard.
async function activeer(gebruikersnaam, code, wachtwoord) {
  const gebruiker = rij(`SELECT u.id, u.username, COALESCE(p.rol, CASE WHEN e.gebruiker_id IS NOT NULL THEN 'persoonlijk' END, 'docent') AS rol FROM user u LEFT JOIN profielen p ON p.gebruiker_id = u.id LEFT JOIN medewerkers m ON m.gebruiker_id = u.id LEFT JOIN persoonlijk e ON e.gebruiker_id = u.id
    WHERE u.username = ? AND (p.actief = 1 OR m.actief = 1 OR (e.gebruiker_id IS NOT NULL AND e.geblokkeerd_op IS NULL))`, String(gebruikersnaam).toLowerCase());
  const rauw = leesCode(code);
  if (!gebruiker || !rauw) throw codeFout();
  const gevonden = rij('SELECT id, afdruk, verloopt FROM activatiecodes WHERE gebruiker_id = ? AND gebruikt_op IS NULL AND ingetrokken_op IS NULL ORDER BY gemaakt DESC', gebruiker.id);
  if (!gevonden || gevonden.verloopt < nu() || !crypto.timingSafeEqual(gevonden.afdruk, codeAfdruk(gebruiker.id, rauw))) throw codeFout();
  keurWachtwoord(wachtwoord, gebruiker.username, gebruiker.rol);
  if (!doe('UPDATE activatiecodes SET gebruikt_op = ? WHERE id = ? AND gebruikt_op IS NULL AND ingetrokken_op IS NULL', nu(), gevonden.id)) throw codeFout();   // een code werkt één keer
  await zetWachtwoord(gebruiker.id, wachtwoord);
  doe('DELETE FROM session WHERE userId = ?', gebruiker.id);   // op andere apparaten moet je opnieuw inloggen
  noteer(gebruiker.id, 'wachtwoord gekozen met activatiecode');
  return { id: gebruiker.id, rol: gebruiker.rol };
}

module.exports = { auth, vraagAuth, zetTabellenKlaar, wieIsDit, logIn, logInMetCode, logUit, OPEN, naarMicrosoft, maakAccount, maakProfiel, zetWachtwoord, kloptWachtwoord, keurWachtwoord, maakActivatiecode, nieuweToegang, activeer };
