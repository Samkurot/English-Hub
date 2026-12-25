'use strict';

// Beheer: teksten van de website. De homepage, de veelgestelde vragen en een onderhoudsmelding.
//
// Je schrijft een concept, bekijkt het en publiceert het. De vorige versie blijft bewaard en kun je terugzetten.
// Bedragen en pakketten staan hier bewust niet. Die komen uit de prijslijst, dus ze kloppen altijd.
//
// Dit geldt voor de schoolserver. De openbare website op GitHub Pages heeft geen server. Die verandert alleen met een opslagpunt.

const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nu, nietGevonden } = require('../hulp');
const { mis, veld } = require('./basis');
const { eis } = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');
const Instellen = require('./instellen');

const ONDERDELEN = {
  home: { naam: 'Homepage', velden: [['kop', 'Grote kop', 120], ['intro', 'Tekst onder de kop', 400], ['klein', 'Kleine regel onder de knoppen', 200]], eerste: { kop: 'Engels leren en lesgeven op één plek', intro: 'Docenten vinden in de Teacher Hub lessen voor hun klas. Leerlingen oefenen in de Student Hub op hun eigen niveau.', klein: 'Nu al 301 grammaticalessen, van Pre-A1 tot en met B2.' } },
  vragen: { naam: 'Veelgestelde vragen', eerste: { lijst: [{ vraag: 'Hebben docenten een licentie nodig?', antwoord: 'Nee. Een school koopt plaatsen voor leerlingen. Docenten horen erbij.' }, { vraag: 'Kunnen we eerst proberen?', antwoord: 'Ja. Vraag een pilot aan voor een kleine groep. Een pilot kost niets en stopt vanzelf.' }, { vraag: 'Wat gebeurt er met het werk als de licentie stopt?', antwoord: 'Accounts en werk blijven bewaard. Leerlingen kunnen hun oude werk nog bekijken.' }] } },
  onderhoud: { naam: 'Onderhoudsmelding', eerste: { aan: false, nl: '', en: '' } },
};
function keur(onderdeel, b) {
  if (onderdeel === 'home') return Object.fromEntries(ONDERDELEN.home.velden.map(([k, naam, max]) => [k, veld(b[k], naam.toLowerCase(), { max })]));
  if (onderdeel === 'vragen') { const lijst = (Array.isArray(b.lijst) ? b.lijst : []).slice(0, 30).map((v, i) => ({ vraag: veld(v?.vraag, `vraag ${i + 1}`, { max: 200 }), antwoord: veld(v?.antwoord, `antwoord ${i + 1}`, { max: 1200 }) })); if (!lijst.length) throw mis('Houd minstens één vraag over.'); return { lijst }; }
  const aan = b.aan === true;
  return { aan, nl: veld(b.nl, 'Nederlandse melding', { max: 300, leeg: !aan }), en: veld(b.en, 'Engelse melding', { max: 300, leeg: !aan }) };
}
const eisOnderdeel = (o) => { if (!Object.hasOwn(ONDERDELEN, o)) throw nietGevonden(); return ONDERDELEN[o]; };
const nuOnline = (o) => { const v = rij("SELECT gegevens FROM webversies WHERE onderdeel = ? AND status = 'gepubliceerd'", o); return v ? JSON.parse(v.gegevens) : ONDERDELEN[o].eerste; };

function overzicht(ik) {
  eis(ik, 'website');
  return { onderdelen: Object.entries(ONDERDELEN).map(([sleutel, o]) => ({ sleutel, naam: o.naam, velden: o.velden, online: nuOnline(sleutel), versies: rijen('SELECT v.id, v.versie, v.status, v.gegevens, v.gemaakt, v.gepubliceerd_op AS gepubliceerd, u.name AS door FROM webversies v LEFT JOIN user u ON u.id = v.gemaakt_door WHERE v.onderdeel = ? ORDER BY v.versie DESC', sleutel).map((v) => ({ ...v, gegevens: JSON.parse(v.gegevens) })) })), contact: contact() };
}
function bewaar(ik, onderdeel, body) {
  eis(ik, 'website');
  eisOnderdeel(onderdeel);
  const w = JSON.stringify(keur(onderdeel, body)), oud = rij("SELECT id FROM webversies WHERE onderdeel = ? AND status = 'concept'", onderdeel), id = oud?.id ?? nieuwId();
  samen(() => { if (oud) doe('UPDATE webversies SET gegevens = ?, gemaakt = ?, gemaakt_door = ? WHERE id = ?', w, nu(), ik.id, id); else doe("INSERT INTO webversies (id, onderdeel, versie, status, gegevens, gemaakt, gemaakt_door) VALUES (?, ?, COALESCE((SELECT MAX(versie) FROM webversies WHERE onderdeel = ?), 0) + 1, 'concept', ?, ?, ?)", id, onderdeel, onderdeel, w, nu(), ik.id); leg(ik, { handeling: 'concept van websitetekst bewaard', soort: 'website', id: onderdeel }); });
  return { id };
}
voegToe({
  'website-publiceren': {
    reden: false,
    kijk(ik, { versie }) { eis(ik, 'website'); const v = rij('SELECT * FROM webversies WHERE id = ?', String(versie ?? '')); if (!v) throw nietGevonden(); const terug = v.status === 'oud'; return { titel: terug ? 'Eerdere tekst terugzetten' : 'Websitetekst publiceren', knop: terug ? 'Zet terug' : 'Publiceer', object: { soort: 'website', id: v.onderdeel, naam: `${ONDERDELEN[v.onderdeel].naam}, versie ${v.versie}` }, gevolgen: ['Bezoekers van deze server zien de tekst meteen.', 'De openbare website op GitHub verandert hier niet door.'], herstel: 'Ja. De vorige tekst blijft bewaard.', kan: v.status !== 'gepubliceerd', waarom: 'Deze tekst staat al online.' }; },
    doe(ik, { versie }) { const v = rij('SELECT * FROM webversies WHERE id = ?', versie); doe("UPDATE webversies SET status = 'oud' WHERE onderdeel = ? AND status = 'gepubliceerd'", v.onderdeel); if (v.status === 'concept') doe("UPDATE webversies SET status = 'gepubliceerd', gepubliceerd_op = ? WHERE id = ?", nu(), v.id); else doe("INSERT INTO webversies (id, onderdeel, versie, status, gegevens, gemaakt, gemaakt_door, gepubliceerd_op) VALUES (?, ?, (SELECT MAX(versie) + 1 FROM webversies WHERE onderdeel = ?), 'gepubliceerd', ?, ?, ?, ?)", nieuwId(), v.onderdeel, v.onderdeel, v.gegevens, nu(), ik.id, nu()); return { na: { onderdeel: v.onderdeel, stand: 'gepubliceerd' } }; },
  },
});
const contact = () => { const a = Instellen.lees('algemeen'); return { mail: a.contactmail, telefoon: a.contacttelefoon, adres: a.contactadres }; };
// Welke tools en verzamelingen zijn nu open zonder account? Daarmee kloppen de teksten over gratis gebruik altijd.
const vrij = () => { const Regels = require('./toegangsregels'); return Regels.VAST.map((v) => v.sleutel).filter((sleutel) => Regels.standVan(sleutel).stand === 'open'); };
// Wat elke bezoeker mag zien
const openbaar = () => ({ home: nuOnline('home'), vragen: nuOnline('vragen').lijst, onderhoud: nuOnline('onderhoud').aan ? nuOnline('onderhoud') : null, contact: contact(), naam: Instellen.lees('huisstijl').naam, kleur: Instellen.lees('huisstijl').kleur, modules: Instellen.lees('modules').aan, vrij: vrij(), gradeStudio: require('./toegangsregels').regel('tool:grade-berekenen').naam || 'Grade Studio' });

module.exports = { ONDERDELEN, overzicht, bewaar, openbaar };
