'use strict';

// Beheer: gewone instellingen. Je past ze aan in de browser, zonder code te veranderen.
// Geheimen (zoals de sleutel van Microsoft) staan hier nooit. Die vul je in bij de instellingen van de server.

const { rij, doe } = require('../database');
const { nu } = require('../hulp');
const { mis, veld, dag, getal, kies, email, vandaag, eisRevisie } = require('./basis');
const { NIVEAUS } = require('../hulp');

const jaarlijst = (begin, aantal) => Array.from({ length: aantal }, (_, i) => ({ naam: `${begin + i}-${begin + i + 1}`, start: `${begin + i}-08-01`, eind: `${begin + i + 1}-07-31` }));
const schoolJaarNu = () => { const d = Temporal.PlainDate.from(vandaag()); return d.month >= 8 ? d.year : d.year - 1; };

// De modules die een school kan zien. Een module die nog niet bestaat, kun je niet aanzetten.
const MODULES = { reading: 'Lezen', writing: 'Schrijven', grammar: 'Grammatica', generators: 'Generators', library: 'Centrale bibliotheek' };

const STANDAARD = {
  schooljaren: () => ({ jaren: jaarlijst(schoolJaarNu() - 1, 4) }),
  algemeen: () => ({ tijdzone: 'Europe/Amsterdam', talen: ['nl', 'en'], contactmail: '', contacttelefoon: '', contactadres: '', plaatsenGrens: 10, offerteDagen: 30, bewaarLogboek: 'Nog te bepalen' }),
  btw: () => ({ bevestigd: false, procent: null, tekst: '' }),
  modules: () => ({ aan: Object.keys(MODULES) }),
  huisstijl: () => ({ naam: 'English Hub', kleur: 'marine' }),
};

const lees = (sleutel) => { const r = rij('SELECT waarde FROM instellingen WHERE sleutel = ?', sleutel); return { ...STANDAARD[sleutel](), ...(r && JSON.parse(r.waarde)) }; };
const metRevisie = (sleutel) => ({ ...lees(sleutel), revisie: rij('SELECT revisie FROM instellingen WHERE sleutel = ?', sleutel)?.revisie ?? 0 });

// Keurt wat er is ingevuld. Alleen wat we kennen, komt in de database.
const KEUR = {
  schooljaren(b) {
    const jaren = (Array.isArray(b.jaren) ? b.jaren : []).slice(0, 20).map((j) => {
      const naam = veld(j.naam, 'schooljaar', { max: 9 });
      if (!/^\d{4}-\d{4}$/.test(naam)) throw mis('Een schooljaar ziet er zo uit: 2027-2028.');
      const start = dag(j.start, 'begin van het schooljaar'), eind = dag(j.eind, 'einde van het schooljaar');
      if (eind <= start) throw mis(`Schooljaar ${naam}: het einde moet na het begin liggen.`);
      return { naam, start, eind };
    }).sort((a, z) => (a.start < z.start ? -1 : 1));
    if (!jaren.length) throw mis('Houd minstens één schooljaar over.');
    jaren.forEach((j, i) => { if (i && j.start <= jaren[i - 1].eind) throw mis(`De schooljaren ${jaren[i - 1].naam} en ${j.naam} lopen door elkaar.`); });
    return { jaren };
  },
  algemeen(b) {
    const tijdzone = veld(b.tijdzone, 'tijdzone', { max: 60 });
    try { Temporal.Now.zonedDateTimeISO(tijdzone); } catch { throw mis('Deze tijdzone bestaat niet. Een voorbeeld is Europe/Amsterdam.'); }
    const talen = ['nl', 'en'].filter((x) => (Array.isArray(b.talen) ? b.talen : []).includes(x));
    if (!talen.length) throw mis('Kies minstens één taal.');
    return {
      tijdzone, talen, contactmail: email(b.contactmail, 'contactadres'), contacttelefoon: veld(b.contacttelefoon, 'telefoon', { max: 40, leeg: true }), contactadres: veld(b.contactadres, 'postadres', { max: 200, leeg: true }),
      plaatsenGrens: getal(b.plaatsenGrens, 'Waarschuwen bij weinig plaatsen', { min: 0, max: 1000 }), offerteDagen: getal(b.offerteDagen, 'Geldigheid van een offerte', { min: 1, max: 365 }), bewaarLogboek: veld(b.bewaarLogboek, 'bewaartermijn van het logboek', { max: 200, leeg: true }),
    };
  },
  btw(b) {
    if (b.bevestigd !== true) return { bevestigd: false, procent: null, tekst: veld(b.tekst, 'toelichting', { max: 200, leeg: true }) };
    return { bevestigd: true, procent: getal(b.procent, 'Btw-percentage', { min: 0, max: 100 }), tekst: veld(b.tekst, 'bron van de btw-instelling', { max: 200 }) };
  },
  modules(b) {
    const aan = Object.keys(MODULES).filter((m) => (Array.isArray(b.aan) ? b.aan : []).includes(m));
    if (!aan.length) throw mis('Laat minstens één module aanstaan.');
    return { aan };
  },
  huisstijl(b) { return { naam: veld(b.naam, 'naam van het platform', { max: 40 }), kleur: kies(b.kleur, ['marine', 'koningsblauw', 'staalblauw'], 'kleur') }; },
};

function bewaar(ik, sleutel, body) {
  const oud = metRevisie(sleutel);
  eisRevisie(oud, body.revisie);
  const waarde = KEUR[sleutel](body);
  doe('INSERT INTO instellingen (sleutel, waarde, gewijzigd, door) VALUES (?, ?, ?, ?) ON CONFLICT (sleutel) DO UPDATE SET waarde = excluded.waarde, revisie = revisie + 1, gewijzigd = excluded.gewijzigd, door = excluded.door', sleutel, JSON.stringify(waarde), nu(), ik.id);
  return { voor: oud, na: metRevisie(sleutel) };
}

// ---------- Schooljaren ----------

const schooljaren = () => lees('schooljaren').jaren;
function schooljaarVan(d) {
  const gevonden = schooljaren().find((j) => j.start <= d && d <= j.eind);
  if (gevonden) return gevonden;
  const datum = Temporal.PlainDate.from(d);
  return jaarlijst(datum.month >= 8 ? datum.year : datum.year - 1, 1)[0];
}
const schooljaarMet = (naam) => schooljaren().find((j) => j.naam === naam) ?? null;

module.exports = { MODULES, NIVEAUS, lees, metRevisie, bewaar, schooljaren, schooljaarVan, schooljaarMet };
