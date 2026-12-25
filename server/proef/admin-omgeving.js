'use strict';

// Voor de tests van het Admin Dashboard: mensen met beheerrechten, en korte hulpjes voor de aanvragen.
// Alles is verzonnen en staat alleen in het geheugen.

const crypto = require('node:crypto');
const hub = require('./omgeving');

const nummer = () => crypto.randomBytes(16).toString('hex');

// Een browser met hulpjes voor het beheer. "handel" doet een ingrijpende handeling in twee stappen, net als het scherm.
function metBeheer(mens) {
  const stuur = (methode) => (pad, body = {}) => mens.vraag(methode, `/api/beheer/${pad}`, methode === 'POST' ? { verzoekId: nummer(), ...body } : body);
  const goed = (methode) => async (pad, body) => { const a = await stuur(methode)(pad, body); if (a.status !== 200) throw new Error(`${methode} ${pad}: ${a.status} ${a.tekst.slice(0, 400)}`); return a.uit; };
  const kijk = goed('POST');
  const code = () => require('../admin/tweestap').proefcode(mens.id);
  return Object.assign(mens, {
    haal: goed('GET'), maak: goed('POST'), zet: goed('PUT'), probeer: { GET: stuur('GET'), POST: stuur('POST'), PUT: stuur('PUT') }, code,
    kijk: (soort, gegevens) => kijk(`handeling/${soort}/kijk`, { gegevens }),
    async handel(soort, gegevens, extra = {}) {
      const v = await kijk(`handeling/${soort}/kijk`, { gegevens });
      if (!v.kan) throw new Error(`${soort} kan niet: ${v.waarom}`);
      return goed('POST')(`handeling/${soort}`, { gegevens, merk: v.merk, reden: 'Reden uit de test', ...(v.opnieuw && { code: await code() }), ...extra });
    },
  });
}

async function start(opties) {
  const omgeving = await hub.startServer(opties);
  const Inloggen = require('../inloggen'), Tweestap = require('../admin/tweestap'), Rechten = require('../admin/rechten'), { doe } = require('../database');
  // Een medewerker van het platform, met tweestapsverificatie
  async function maakMedewerker(gebruikersnaam, functie, rechten, { eigenaar = false, school = null } = {}) {
    const account = await Inloggen.maakAccount({ naam: `${gebruikersnaam} Proef`, gebruikersnaam, rol: school && 'docent', schoolId: school });
    await Inloggen.zetWachtwoord(account.id, 'goed wachtwoord 1');
    doe('INSERT INTO medewerkers (gebruiker_id, functie, eigenaar, gemaakt) VALUES (?, ?, ?, ?)', account.id, functie, eigenaar ? 1 : 0, Date.now());
    Rechten.zetRechten(account.id, rechten.map((r) => ({ school: '*', vestiging: '*', ...r })));
    await Tweestap.zetProef(account.id);
    const browser = omgeving.maakBrowser(), mens = metBeheer({ ...account, ...browser });
    mens.binnen = async () => { const een = await browser.logIn(gebruikersnaam); if (!een.tweede) throw new Error('De tweede stap ontbreekt'); return browser.doe('POST', '/api/inloggen/code', { code: await mens.code() }); };
    await mens.binnen();
    return mens;
  }
  async function maakSchoolbeheerder(gebruikersnaam, schoolId) { const mens = await omgeving.maakMens(gebruikersnaam, 'docent', schoolId); doe('UPDATE profielen SET beheerder = 1 WHERE gebruiker_id = ?', mens.id); return metBeheer(mens); }
  return { ...omgeving, maakMedewerker, maakSchoolbeheerder, metBeheer, maakEigenaar: (naam, school) => maakMedewerker(naam, 'eigenaar', [], { eigenaar: true, school }) };
}

module.exports = { start, metBeheer, nummer };
