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

const crypto = require('node:crypto');
const instellingen = require('./instellingen');
const { haalPakket } = require('./pakketten');
const { db, rij, doe, samen, noteer } = require('./database');
const { Fout, ongeldig, nieuwId, nu, stempel, maakCode, leesCode } = require('./hulp');

const { betterAuth } = haalPakket('better-auth');
const { username } = haalPakket('better-auth/plugins');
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
  plugins: [username({ minUsernameLength: 3, maxUsernameLength: 40 })],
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
    session: { create: eigenNummer },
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
  const profiel = rij(`SELECT p.*, s.naam AS school, s.tijdzone, u.name AS naam, u.username AS gebruikersnaam
    FROM profielen p JOIN scholen s ON s.id = p.school_id JOIN user u ON u.id = p.gebruiker_id WHERE p.gebruiker_id = ? AND p.actief = 1`, response.user.id);
  if (!profiel) return { ik: null, cookies };
  return { cookies, ik: {
    id: profiel.gebruiker_id, naam: profiel.naam, gebruikersnaam: profiel.gebruikersnaam, rol: profiel.rol,
    schoolId: profiel.school_id, school: profiel.school, tijdzone: profiel.tijdzone, nl: Boolean(profiel.nl_uitleg), beheerder: profiel.beheerder === 1,
  } };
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
  const { user } = await antwoord.json();
  const profiel = rij('SELECT rol, actief FROM profielen WHERE gebruiker_id = ?', user.id);
  return profiel?.actief ? { rol: profiel.rol, cookies: antwoord.headers.getSetCookie() } : null;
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
  maakProfiel(gebruiker.id, schoolId, rol);
  return { id: gebruiker.id, naam: gebruiker.name, gebruikersnaam: gebruiker.username };
}

async function zetWachtwoord(gebruikerId, wachtwoord) {
  const { internalAdapter, password } = await auth.$context;
  const versleuteld = await password.hash(wachtwoord);
  if (rij("SELECT 1 FROM account WHERE userId = ? AND providerId = 'credential'", gebruikerId)) await internalAdapter.updatePassword(gebruikerId, versleuteld);
  else await internalAdapter.linkAccount({ userId: gebruikerId, providerId: 'credential', accountId: gebruikerId, password: versleuteld });
}


// ==================== ACTIVATIECODES ====================

const CODE_DAGEN = 7;
const codeAfdruk = (gebruikerId, code) => stempel('activatie', `${gebruikerId}:${code}`);

// Maakt een nieuwe code. Alle oude codes van deze persoon werken dan niet meer.
// De code zelf zie je één keer. De database bewaart alleen een afdruk.
function maakActivatiecode(gebruikerId, doorWie) {
  const code = maakCode(crypto.randomBytes(10), 10);
  const verloopt = nu() + CODE_DAGEN * DAG;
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
const LENGTE = { leerling: 8, docent: 12 };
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
  const gebruiker = rij('SELECT u.id, u.username, p.rol FROM user u JOIN profielen p ON p.gebruiker_id = u.id AND p.actief = 1 WHERE u.username = ?', String(gebruikersnaam).toLowerCase());
  const rauw = leesCode(code);
  if (!gebruiker || !rauw) throw codeFout();
  const gevonden = rij('SELECT id, afdruk, verloopt FROM activatiecodes WHERE gebruiker_id = ? AND gebruikt_op IS NULL AND ingetrokken_op IS NULL ORDER BY gemaakt DESC', gebruiker.id);
  if (!gevonden || gevonden.verloopt < nu() || !crypto.timingSafeEqual(gevonden.afdruk, codeAfdruk(gebruiker.id, rauw))) throw codeFout();
  keurWachtwoord(wachtwoord, gebruiker.username, gebruiker.rol);
  if (!doe('UPDATE activatiecodes SET gebruikt_op = ? WHERE id = ? AND gebruikt_op IS NULL AND ingetrokken_op IS NULL', nu(), gevonden.id)) throw codeFout();   // een code werkt één keer
  await zetWachtwoord(gebruiker.id, wachtwoord);
  doe('DELETE FROM session WHERE userId = ?', gebruiker.id);   // op andere apparaten moet je opnieuw inloggen
  noteer(gebruiker.id, 'wachtwoord gekozen met activatiecode');
}

module.exports = { auth, zetTabellenKlaar, wieIsDit, logIn, logUit, naarMicrosoft, maakAccount, maakProfiel, zetWachtwoord, keurWachtwoord, maakActivatiecode, nieuweToegang, activeer };
