'use strict';

// Beheer: wie werkt er mee aan English Hub? Alleen de eigenaar kan dit.
//
// Een medewerker krijgt losse rechten. Vóór het opslaan zie je wat erbij komt, wat weggaat en bij welke scholen.
// Iemand kan docent zijn op de ene school en beheerder op een andere. Die rechten staan los van elkaar.

const { rij, rijen, doe } = require('../database');
const { nieuwId, nu, nietGevonden } = require('../hulp');
const { mis, weiger, veld, kies } = require('./basis');
const Rechten = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');
const Inloggen = require('../inloggen');
const School = require('../school');

const { eisEigenaar, FUNCTIES, RECHTEN } = Rechten;
const persoon = (id) => rij('SELECT u.id, u.name AS naam, u.username AS gebruikersnaam, m.functie, m.eigenaar, m.actief, m.revisie FROM user u LEFT JOIN medewerkers m ON m.gebruiker_id = u.id WHERE u.id = ? AND NOT EXISTS (SELECT 1 FROM persoonlijk e WHERE e.gebruiker_id = u.id)', String(id ?? '')) ?? (() => { throw nietGevonden(); })();
const scholenIn = (rechten) => [...new Set(rechten.map((r) => (r.school === '*' ? 'alle scholen' : rij('SELECT naam FROM scholen WHERE id = ?', r.school).naam)))];

function lijst(ik) {
  eisEigenaar(ik);
  return { medewerkers: Rechten.medewerkers(), rechten: Object.entries(RECHTEN).map(([sleutel, [naam, uitleg]]) => ({ sleutel, naam, uitleg, platform: Rechten.ALLEEN_PLATFORM.includes(sleutel) })), functies: Object.entries(FUNCTIES).map(([sleutel, f]) => ({ sleutel, ...f })) };
}
// Een account opzoeken om rechten te geven. Je moet de precieze gebruikersnaam weten.
// Een gratis persoonlijk account kan nooit rechten krijgen.
function zoek(ik, naam) {
  eisEigenaar(ik);
  return rij('SELECT u.id, u.name AS naam, u.username AS gebruikersnaam, p.rol, s.naam AS school FROM user u LEFT JOIN profielen p ON p.gebruiker_id = u.id LEFT JOIN scholen s ON s.id = p.school_id WHERE u.username = ? AND NOT EXISTS (SELECT 1 FROM persoonlijk e WHERE e.gebruiker_id = u.id)', String(naam ?? '').trim().toLowerCase()) ?? (() => { throw weiger(404, 'niet-gevonden', 'Er is geen account met deze gebruikersnaam.'); })();
}

voegToe({
  // Een nieuw account voor een medewerker, of rechten voor een account dat er al is
  'medewerker-uitnodigen': {
    wacht: true,
    kijk(ik, { gebruiker, naam, gebruikersnaam, functie, rechten }) {
      eisEigenaar(ik);
      kies(functie, [...Object.keys(FUNCTIES), 'schoolbeheerder'], 'functie');
      const lijstje = Rechten.leesRechten(rechten), bestaand = gebruiker ? persoon(gebruiker) : null;
      if (!lijstje.length) throw mis('Kies minstens één recht.');
      if ((functie === 'schoolbeheerder') !== lijstje.every((r) => r.recht === 'schoolbeheerder')) throw mis('Schoolbeheer en platformrechten horen niet in één uitnodiging. Kies één van de twee.');
      const nieuw = bestaand ? null : { naam: veld(naam, 'naam', { max: 60 }), gebruikersnaam: School.keurNaam(gebruikersnaam) };
      return { titel: 'Medewerker toevoegen', knop: bestaand ? 'Geef de rechten' : 'Maak de uitnodiging', object: { soort: 'medewerker', id: bestaand?.id ?? null, naam: bestaand ? `${bestaand.naam} (${bestaand.gebruikersnaam ?? bestaand.id})` : `${nieuw.naam} (${nieuw.gebruikersnaam})` },
        gevolgen: [...lijstje.map((r) => `Erbij: ${Rechten.noemRecht(r)}`), bestaand ? 'Het bestaande account blijft hetzelfde. Er komen alleen rechten bij.' : 'Er komt een nieuw account, met een activatiecode die één keer werkt.', functie === 'schoolbeheerder' ? 'Deze persoon beheert alleen de gekozen school.' : 'Deze persoon moet eerst tweestapsverificatie instellen.'], aantallen: [['Rechten', lijstje.length], ['Scholen', scholenIn(lijstje).join(', ')]], herstel: 'Ja, je kunt de rechten altijd aanpassen of intrekken.', kan: !bestaand?.actief && !bestaand?.eigenaar, waarom: 'Deze persoon is al medewerker. Pas de rechten daar aan.' };
    },
    async doe(ik, { gebruiker, naam, gebruikersnaam, functie, rechten }) {
      const lijstje = Rechten.leesRechten(rechten);
      const account = gebruiker ? persoon(gebruiker) : await Inloggen.maakAccount({ naam: veld(naam, 'naam', { max: 60 }), gebruikersnaam: School.keurNaam(gebruikersnaam) });
      Rechten.samen(() => {
        // Alleen schoolbeheer? Dan is iemand geen medewerker van het platform. Zonder profiel kan het account anders niet inloggen.
        if (functie !== 'schoolbeheerder' || !gebruiker) doe('INSERT INTO medewerkers (gebruiker_id, functie, gemaakt, gemaakt_door) VALUES (?, ?, ?, ?) ON CONFLICT (gebruiker_id) DO UPDATE SET functie = excluded.functie, actief = 1, revisie = revisie + 1', account.id, functie, nu(), ik.id);
        Rechten.zetRechten(account.id, [...(functie === 'schoolbeheerder' ? Rechten.rechtenVan(account.id) : []), ...lijstje].filter((r, i, alle) => alle.findIndex((x) => JSON.stringify(x) === JSON.stringify(r)) === i));
      });
      return { na: { functie, rechten: lijstje.map(Rechten.noemRecht) }, uit: { ok: true, ...(!gebruiker && { naam: account.naam, gebruikersnaam: account.gebruikersnaam, ...Inloggen.maakActivatiecode(account.id, ik.id) }) } };
    },
  },
  'medewerker-rechten': {
    kijk(ik, { gebruiker, functie, rechten }) {
      eisEigenaar(ik);
      const p = persoon(gebruiker), nieuw = Rechten.leesRechten(rechten), v = Rechten.verschil(p.id, nieuw);
      kies(functie, [...Object.keys(FUNCTIES), 'schoolbeheerder'], 'functie');
      return { titel: 'Rechten wijzigen', knop: 'Sla de rechten op', object: { soort: 'medewerker', id: p.id, naam: `${p.naam} (${p.gebruikersnaam ?? p.id})` }, gevolgen: [...v.erbij.map((r) => `Erbij: ${r}`), ...v.weg.map((r) => `Weg: ${r}`), ...v.blijft.map((r) => `Blijft: ${r}`), 'Dit geldt meteen, ook als deze persoon nu is ingelogd.'], aantallen: [['Erbij', v.erbij.length], ['Weg', v.weg.length], ['Scholen daarna', scholenIn(nieuw).join(', ') || 'geen']], herstel: 'Ja.', kan: !p.eigenaar && (v.erbij.length + v.weg.length > 0 || functie !== p.functie), waarom: p.eigenaar ? 'Een eigenaar heeft altijd alle rechten.' : 'Er verandert niets.' };
    },
    doe(ik, { gebruiker, functie, rechten }) { const nieuw = Rechten.leesRechten(rechten), v = Rechten.verschil(gebruiker, nieuw); Rechten.zetRechten(gebruiker, nieuw); doe('UPDATE medewerkers SET functie = ?, revisie = revisie + 1 WHERE gebruiker_id = ?', functie, gebruiker); return { voor: { weg: v.weg }, na: { erbij: v.erbij } }; },
  },
  'medewerker-stoppen': {
    kijk(ik, { gebruiker }) {
      eisEigenaar(ik);
      const p = persoon(gebruiker), rechten = Rechten.rechtenVan(p.id), laatste = Rechten.eigenaren().length === 1 && Rechten.eigenaren()[0] === p.id;
      return { titel: 'Toegang tot het beheer intrekken', knop: 'Trek alles in', object: { soort: 'medewerker', id: p.id, naam: `${p.naam} (${p.gebruikersnaam ?? p.id})` }, gevolgen: ['Alle beheerrechten vervallen bij de volgende klik van deze persoon.', 'Is deze persoon ook docent? Dan blijft dat gewoon zo.', ...rechten.map((r) => `Weg: ${Rechten.noemRecht(r)}`)], aantallen: [['Rechten', p.eigenaar ? 'alles' : rechten.length]], herstel: 'Ja, je kunt opnieuw rechten geven.', kan: !laatste && (p.actief === 1 || rechten.length > 0), waarom: laatste ? 'Dit is de laatste actieve eigenaar. Draag het eigendom eerst over.' : 'Deze persoon heeft geen beheerrechten.' };
    },
    doe(ik, { gebruiker }) { Rechten.eisNietLaatste(gebruiker); const weg = Rechten.rechtenVan(gebruiker).map(Rechten.noemRecht); doe('DELETE FROM medewerker_rechten WHERE gebruiker_id = ?', gebruiker); doe('UPDATE medewerkers SET actief = 0, eigenaar = 0, revisie = revisie + 1 WHERE gebruiker_id = ?', gebruiker); doe('DELETE FROM beheersessies WHERE gebruiker_id = ?', gebruiker); return { voor: { rechten: weg }, na: { rechten: [] } }; },
  },
  'eigendom-geven': {
    opnieuw: true,
    kijk(ik, { gebruiker, houd = true }) {
      eisEigenaar(ik);
      const p = persoon(gebruiker), klaar = rij('SELECT twoFactorEnabled AS aan FROM user WHERE id = ?', p.id).aan === 1;
      return { titel: houd ? 'Een tweede eigenaar maken' : 'Eigendom overdragen', knop: houd ? 'Maak eigenaar' : 'Draag het eigendom over', object: { soort: 'medewerker', id: p.id, naam: `${p.naam} (${p.gebruikersnaam ?? p.id})` }, gevolgen: ['Deze persoon mag daarna alles: scholen, prijzen, geld, rechten en publicaties.', houd ? 'Jij blijft zelf ook eigenaar.' : 'Jij bent daarna geen eigenaar meer. Alleen de nieuwe eigenaar kan jou weer rechten geven.'], aantallen: [['Eigenaren daarna', Rechten.eigenaren().length + (houd ? 1 : 0)]], herstel: houd ? 'Ja, je kunt de rechten weer intrekken.' : 'Alleen de nieuwe eigenaar kan dit terugdraaien.', alternatieven: ['Geef alleen de rechten die iemand nodig heeft.'], kan: p.actief === 1 && !p.eigenaar && klaar && p.id !== ik.id, waarom: !klaar ? 'Deze persoon heeft nog geen tweestapsverificatie ingesteld.' : 'Kies een actieve medewerker die nog geen eigenaar is.' };
    },
    doe(ik, { gebruiker, houd = true }) { doe('UPDATE medewerkers SET eigenaar = 1, revisie = revisie + 1 WHERE gebruiker_id = ?', gebruiker); if (!houd) { Rechten.eisNietLaatste(ik.id); doe("UPDATE medewerkers SET eigenaar = 0, functie = 'beheerder', revisie = revisie + 1 WHERE gebruiker_id = ?", ik.id); } return { na: { eigenaren: Rechten.eigenaren().length } }; },
  },
});
// Een nieuwe activatiecode voor een medewerker die nog niet binnen is geweest
function nieuweCode(ik, id) {
  eisEigenaar(ik);
  const p = persoon(id);
  if (p.id === ik.id) throw mis('Dit is je eigen account.');
  if (!p.actief) throw mis('Deze persoon heeft geen toegang tot het beheer.');
  const uit = Inloggen.nieuweToegang(p.id, ik.id);
  leg(ik, { handeling: 'uitnodiging van medewerker vernieuwd', soort: 'medewerker', id: p.id });
  return { naam: p.naam, gebruikersnaam: p.gebruikersnaam, ...uit };
}

module.exports = { lijst, zoek, nieuweCode, rijen, nieuwId };
