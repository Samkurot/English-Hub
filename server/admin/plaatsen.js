'use strict';

// Beheer: de leerlingplaatsen van een contract.
//
//   - Eén leerling heeft per contract hooguit één plaats. Dat bewaakt de database zelf.
//   - Tellen en uitgeven gebeurt in één stap. Vragen twee leerlingen tegelijk om de laatste plaats? Dan krijgt precies één hem.
//   - Een plaats komt niet vanzelf vrij. Een beheerder geeft hem bewust vrij.

const { rij, rijen, doe, samen } = require('../database');
const { Fout, nu } = require('../hulp');
const Functies = require('./functies');

const bezet = (contractId) => rij('SELECT COUNT(*) AS n FROM plaatsen WHERE contract_id = ? AND vrij_op IS NULL', contractId).n;
const heeft = (contractId, leerlingId) => Boolean(rij('SELECT 1 FROM plaatsen WHERE contract_id = ? AND leerling_id = ? AND vrij_op IS NULL', contractId, leerlingId));
const zet = (contractId, leerlingId) => doe('INSERT INTO plaatsen (contract_id, leerling_id, sinds) VALUES (?, ?, ?) ON CONFLICT (contract_id, leerling_id) DO UPDATE SET vrij_op = NULL, sinds = CASE WHEN vrij_op IS NULL THEN sinds ELSE excluded.sinds END', contractId, leerlingId, nu());

const vol = () => new Fout(409, 'vol', 'There are no free pupil places left. Ask your school administrator to extend the licence.', 'Er zijn geen vrije leerlingplaatsen meer. Vraag je schoolbeheerder om de licentie uit te breiden.');

// Geeft een leerling een plaats in het geldige contract van de school. Zonder geldig contract gebeurt er niets:
// de leerling mag dan wel in de klas, maar krijgt nog geen toegang.
function geef(leerlingId) {
  return samen(() => {
    const p = rij("SELECT p.school_id, p.vestiging_id, s.aanbod FROM profielen p JOIN scholen s ON s.id = p.school_id WHERE p.gebruiker_id = ? AND p.rol = 'leerling'", leerlingId);
    if (!p || p.aanbod !== 'contract') return null;
    const contracten = Functies.dekking(p.school_id, p.vestiging_id);
    if (!contracten.length) return null;
    const al = Functies.plaatsVan(leerlingId, contracten);
    if (al) return al.id;
    const ruimte = contracten.find((c) => bezet(c.id) < c.plaatsen);
    if (!ruimte) throw vol();
    zet(ruimte.id, leerlingId);
    return ruimte.id;
  });
}

const geefVrij = (contractId, leerlingId) => doe('UPDATE plaatsen SET vrij_op = ? WHERE contract_id = ? AND leerling_id = ? AND vrij_op IS NULL', nu(), contractId, leerlingId);

// Leerlingen in een actieve klas die nog geen plaats hebben in dit contract
function zonderPlaats(contract) {
  return rijen(`SELECT DISTINCT p.gebruiker_id AS id FROM profielen p JOIN klasleden l ON l.leerling_id = p.gebruiker_id AND l.status = 'lid' JOIN klassen k ON k.id = l.klas_id AND k.gearchiveerd_op IS NULL
    WHERE p.school_id = ? AND p.rol = 'leerling' AND p.actief = 1 AND (? IS NULL OR p.vestiging_id = ?) AND NOT EXISTS (SELECT 1 FROM plaatsen x WHERE x.contract_id = ? AND x.leerling_id = p.gebruiker_id AND x.vrij_op IS NULL)
    ORDER BY l.sinds`, contract.school_id, contract.vestiging_id, contract.vestiging_id, contract.id).map((r) => r.id);
}
// Vult de vrije plaatsen met leerlingen die al in een klas zitten. Geeft terug wie er geen plek meer kreeg.
function vul(contract) {
  const wachtend = zonderPlaats(contract);
  const ruimte = Math.max(0, contract.plaatsen - bezet(contract.id));
  for (const id of wachtend.slice(0, ruimte)) zet(contract.id, id);
  return { gegeven: Math.min(ruimte, wachtend.length), zonder: Math.max(0, wachtend.length - ruimte) };
}
// Bij een nieuw contract verhuizen de plaatsen van het vorige mee. De accounts en het werk veranderen niet.
function neemOver(vanId, naar) {
  let mee = 0;
  for (const { id } of rijen('SELECT leerling_id AS id FROM plaatsen WHERE contract_id = ? AND vrij_op IS NULL ORDER BY sinds', vanId)) {
    if (heeft(naar.id, id) || bezet(naar.id) >= naar.plaatsen) continue;
    zet(naar.id, id);
    mee += 1;
  }
  return mee;
}

module.exports = { bezet, heeft, geef, geefVrij, zonderPlaats, vul, neemOver, zet, vol };
