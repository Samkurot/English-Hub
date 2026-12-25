'use strict';

// Voor de tests: een eigen server met een lege database in het geheugen.
// De tests komen dus nooit aan echte gegevens, en ze laten geen bestanden achter.

const crypto = require('node:crypto');

// Dit gebeurt meteen bij het laden, dus nog voor een ander bestand de database opent.
if (require.cache[require.resolve('../instellingen')]) throw new Error('Laad omgeving.js als eerste. Anders gebruikt de test misschien een echte database.');
maakOmgeving();

function maakOmgeving() {
  process.env.ENGLISH_HUB_STAND = 'proef';
  process.env.ENGLISH_HUB_DATABASE = ':memory:';
  process.env.ENGLISH_HUB_GEHEIM = crypto.randomBytes(32).toString('hex');
  process.env.ENGLISH_HUB_POORT ??= String(crypto.randomInt(20000, 45000));
}

// Start de server en geeft een paar hulpjes terug
// De tests van de scholen en de accounts gaan over de vorige weergave. De tests van de docentenbibliotheek kiezen zelf de nieuwe.
async function startServer({ weergave = 'vorig' } = {}) {
  process.argv.push('--zonder-voorbeeld');
  const { maakServer } = require('../start');
  const { adres, poort, database } = require('../instellingen');
  if (database !== ':memory:') throw new Error('De test gebruikt niet de lege database');
  const server = await maakServer();
  require('../winkel/instel').zet('weergave', { keuze: weergave });
  await new Promise((klaar) => server.listen(poort, '127.0.0.1', klaar));
  const Inloggen = require('../inloggen');
  const { maakSchool } = require('../voorbeeld');

  // Iemand met een eigen browser: alleen de cookies van deze persoon, en verder niets
  function maakBrowser() {
    const koekjes = new Map();
    async function vraag(methode, pad, inhoud, koppen = {}) {
      const antwoord = await fetch(adres + pad, { method: methode, redirect: 'manual', headers: { cookie: [...koekjes].map(([n, w]) => `${n}=${w}`).join('; '), ...(methode !== 'GET' && { 'content-type': 'application/json', 'x-english-hub': '1', origin: adres }), ...koppen }, ...(methode !== 'GET' && { body: JSON.stringify(inhoud ?? {}) }) });
      for (const koek of antwoord.headers.getSetCookie()) {
        const [, naam, waarde] = koek.match(/^([^=]+)=([^;]*)/);
        if (!waarde || /max-age=0/i.test(koek)) koekjes.delete(naam); else koekjes.set(naam, waarde);
      }
      const tekst = await antwoord.text();
      let uit;
      try { uit = JSON.parse(tekst); } catch { uit = tekst; }
      return { status: antwoord.status, uit, koppen: antwoord.headers, tekst };
    }
    // Voor aanvragen die moeten lukken
    const doe = async (methode, pad, inhoud) => { const a = await vraag(methode, pad, inhoud); if (a.status !== 200) throw new Error(`${methode} ${pad}: ${a.status} ${a.tekst.slice(0, 300)}`); return a.uit; };
    return { vraag, doe, koekjes, logIn: (gebruikersnaam, wachtwoord = 'goed wachtwoord 1') => doe('POST', '/api/inloggen', { gebruikersnaam, wachtwoord }) };
  }

  async function maakMens(gebruikersnaam, rol, schoolId) {
    const account = await Inloggen.maakAccount({ naam: `${gebruikersnaam} Proef`, gebruikersnaam, rol, schoolId });
    await Inloggen.zetWachtwoord(account.id, 'goed wachtwoord 1');
    const browser = maakBrowser();
    await browser.logIn(gebruikersnaam);
    return { ...account, ...browser };
  }
  return { server, adres, maakBrowser, maakMens, maakSchool, sluit: () => new Promise((klaar) => { server.closeAllConnections(); server.close(klaar); }) };
}

module.exports = { maakOmgeving, startServer };
