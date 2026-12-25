'use strict';

// Beheer: de functies van English Hub, en wie ze mag gebruiken.
//
// Eén functie (loop) kijkt stap voor stap of iemand iets mag. Twee plekken gebruiken die:
//   - de server zelf, elke keer als een docent of leerling iets wil doen
//   - het beheer, bij "Controleer toegang"
// Ze kunnen dus nooit iets anders zeggen.
//
// Inloggen en toegang zijn twee dingen. Zonder licentie kan iemand gewoon inloggen en oud werk bekijken.
// Alleen iets nieuws beginnen kan dan niet.

const { rij, rijen } = require('../database');
const { nu } = require('../hulp');
const { weiger, vandaag, toonDag, dagVan, beginVan, eindVan } = require('./basis');
const Instellen = require('./instellen');

// pakket = waar de functie in de eerste prijslijst bij hoort. "nog" = deze functie moet nog gebouwd worden.
const FUNCTIES = {
  lezen: { naam: 'Lezen', pakket: 'essential', voor: 'allebei' },
  schrijven: { naam: 'Schrijven', pakket: 'essential', voor: 'allebei' },
  luisteren: { naam: 'Luisteren', pakket: 'essential', voor: 'allebei', nog: true },
  spreken: { naam: 'Spreken', pakket: 'essential', voor: 'allebei', nog: true },
  grammatica: { naam: 'Grammatica', pakket: 'essential', voor: 'allebei' },
  woordenschat: { naam: 'Woordenschat', pakket: 'essential', voor: 'allebei', nog: true },
  lessen: { naam: 'Interactieve digitale lessen', pakket: 'essential', voor: 'allebei' },
  klasbeheer: { naam: 'Klasbeheer', pakket: 'essential', voor: 'docent' },
  opdrachten: { naam: 'Opdrachten klaarzetten', pakket: 'essential', voor: 'docent' },
  feedback: { naam: 'Gewone feedback', pakket: 'essential', voor: 'allebei' },
  voortgang: { naam: 'Basisvoortgang', pakket: 'essential', voor: 'allebei' },
  opslaan: { naam: 'Opslaan en hervatten', pakket: 'essential', voor: 'leerling' },
  schoollogin: { naam: 'Schoollogin (als die is ingesteld)', pakket: 'essential', voor: 'allebei' },
  werkbladen: { naam: 'Werkbladen om te downloaden', pakket: 'professional', voor: 'docent' },
  handouts: { naam: 'Hand-outs', pakket: 'professional', voor: 'docent' },
  powerpoints: { naam: 'PowerPoints', pakket: 'professional', voor: 'docent' },
  examen: { naam: 'Cambridge-examenvoorbereiding', pakket: 'professional', voor: 'allebei', nog: true },
  generators: { naam: 'Opdrachtgeneratoren', pakket: 'professional', voor: 'docent' },
  toetsen: { naam: 'Toetsen', pakket: 'professional', voor: 'docent' },
  rubrics: { naam: 'Rubrics', pakket: 'professional', voor: 'docent' },
  ai_schrijven: { naam: 'AI-schrijfbeoordeling', pakket: 'premium', voor: 'docent', ai: true },
  ai_differentiatie: { naam: 'AI-differentiatie', pakket: 'premium', voor: 'docent', ai: true, nog: true },
  analyses: { naam: 'Verdiepende analyses', pakket: 'premium', voor: 'docent', nog: true },
};
const VOLGORDE = ['essential', 'professional', 'premium'];
const PAKKETNAAM = { essential: 'Essential', professional: 'Professional', premium: 'Premium' };
// Welke functie hoort bij welk soort lesmateriaal?
const VAN_MODULE = { reading: 'lezen', text: 'generators', grammar: 'grammatica', worksheet: 'generators', 'writing-practice': 'schrijven', writing: 'schrijven', library: 'lessen' };
// Bij Instellingen kan de eigenaar een hele module uitzetten. Deze functies horen daarbij.
const MODULE_BIJ = { lezen: 'reading', schrijven: 'writing', grammatica: 'grammar', generators: 'generators', lessen: 'library' };
const staatUit = (functie) => Object.hasOwn(MODULE_BIJ, functie) && !Instellen.lees('modules').aan.includes(MODULE_BIJ[functie]);
// Bij zelf oefenen telt voor een leerling alleen de vaardigheid, ook als de tekst uit een generator komt
const VOOR_LEERLING = { ...VAN_MODULE, text: 'lezen', worksheet: 'grammatica' };


// ==================== WELK CONTRACT GELDT ER? ====================

// Alle contracten die vandaag gelden voor deze school en deze vestiging. Een contract voor één vestiging geldt nooit voor een andere.
function dekking(schoolId, vestigingId, dag = vandaag()) {
  return rijen(`SELECT * FROM contracten WHERE school_id = ? AND status = 'actief' AND start_op <= ? AND eind_op >= ? AND (vestiging_id IS NULL OR vestiging_id = ?)
    ORDER BY soort = 'betaald' DESC, vestiging_id IS NULL, start_op DESC`, schoolId, dag, dag, vestigingId ?? '');
}
const plaatsVan = (leerlingId, contracten) => contracten.find((c) => rij('SELECT 1 FROM plaatsen WHERE contract_id = ? AND leerling_id = ? AND vrij_op IS NULL', c.id, leerlingId));


// ==================== PAUZES EN LIMIETEN ====================

const GENERATOR = { 'generator-werkblad': 'Werkbladgenerator', 'generator-tekst': 'Tekstgenerator' };
const pauzeVan = (functie, schoolId) => rij("SELECT * FROM pauzes WHERE functie = ? AND gestopt_op IS NULL AND (tot IS NULL OR tot > ?) AND school_id IN ('*', ?) ORDER BY school_id = '*' DESC", functie, nu(), schoolId ?? '');

function periodeVan(soort) {
  const d = Temporal.PlainDate.from(vandaag());
  if (soort === 'maand') return { van: beginVan(d.with({ day: 1 }).toString()), tot: eindVan(d.with({ day: d.daysInMonth }).toString()), naam: new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric' }).format(new Date(`${d}T12:00:00Z`)) };
  const jaar = require('./instellen').schooljaarVan(vandaag());
  return { van: beginVan(jaar.start), tot: eindVan(jaar.eind), naam: `schooljaar ${jaar.naam}` };
}
// Een verzoek dat al tien minuten "bezig" is, is blijven hangen. Dat telt niet meer mee.
function verbruikVan(schoolId, functie, periode) {
  const { van, tot } = periodeVan(periode);
  return rij("SELECT COUNT(*) AS n FROM verbruik WHERE school_id = ? AND functie = ? AND gemaakt BETWEEN ? AND ? AND (status = 'gelukt' OR (status = 'bezig' AND gemaakt > ?))", schoolId, functie, van, tot, nu() - 600000).n;
}
function limietVan(schoolId, functie) {
  const l = rij('SELECT * FROM limieten WHERE school_id = ? AND functie = ?', schoolId, functie);
  if (!l) return null;
  const gebruikt = verbruikVan(schoolId, functie, l.periode);
  return { aantal: l.aantal, periode: l.periode, naam: periodeVan(l.periode).naam, waarschuwing: l.waarschuwing, gebruikt, over: Math.max(0, l.aantal - gebruikt), revisie: l.revisie };
}


// ==================== STAP VOOR STAP ====================

// Loopt alle stappen af. "alles" gaat door na een fout, voor het scherm "Controleer toegang".
// klaargezet: hoort dit bij werk dat al klaarstaat? Dan telt een module die daarna is uitgezet niet mee.
function loop(gebruikerId, functie, { alles = false, klaargezet = false } = {}) {
  const f = FUNCTIES[functie];
  const stappen = [];
  let fout = null;
  const zet = (naam, stand, uitleg, oplossing = '') => { stappen.push({ naam, stand, uitleg, oplossing }); if (stand === 'fout') fout ??= { stap: naam, uitleg, oplossing }; return stand !== 'fout' || alles; };
  const klaar = (extra = {}) => ({ mag: !fout, oorzaak: fout, stappen, ...extra });

  const g = rij(`SELECT u.id, u.username, p.*, s.naam AS school, s.aanbod, s.geblokkeerd_op AS school_dicht, s.gearchiveerd_op AS school_archief, v.naam AS vestiging
    FROM user u LEFT JOIN profielen p ON p.gebruiker_id = u.id LEFT JOIN scholen s ON s.id = p.school_id LEFT JOIN vestigingen v ON v.id = p.vestiging_id WHERE u.id = ?`, gebruikerId);
  if (!g) { zet('Inloggen', 'fout', 'Dit account bestaat niet.', 'Controleer het gebruikers-ID.'); return klaar(); }

  // 1. Inloggen
  const inlog = rijen('SELECT providerId FROM account WHERE userId = ?', gebruikerId).map((a) => a.providerId);
  const gezien = g.gezien_op ? `Laatst ingelogd op ${toonDag(dagVan(g.gezien_op))}.` : 'Er is nog niet ingelogd sinds we dat bijhouden.';
  const inlogGoed = !g.rol ? zet('Inloggen', 'fout', 'Dit account hoort niet bij een school.', 'Koppel het account aan een school.')
    : !g.actief ? zet('Inloggen', 'fout', 'Dit account is gesloten.', 'Maak een nieuw account, of maak de persoon opnieuw docent.')
      : g.geblokkeerd_op ? zet('Inloggen', 'fout', `Dit account is tijdelijk geblokkeerd sinds ${toonDag(dagVan(g.geblokkeerd_op))}.`, 'Hef de blokkade op bij het gebruikersdossier.')
        : !inlog.length ? zet('Inloggen', 'fout', 'Deze persoon heeft nog nooit een wachtwoord gekozen.', 'Maak een nieuwe activatiecode en geef die persoonlijk door.')
          : zet('Inloggen', 'goed', `${inlog.includes('microsoft') ? 'Logt in met het schoolaccount van Microsoft.' : 'Heeft een eigen wachtwoord.'} ${gezien}`);
  if (!inlogGoed || !g.rol) return klaar();

  // 2. School
  if (!(g.school_archief ? zet('School', 'fout', `${g.school} staat in het archief.`, 'Haal de school uit het archief.') : g.school_dicht ? zet('School', 'fout', `${g.school} is geblokkeerd sinds ${toonDag(dagVan(g.school_dicht))}.`, 'Hef de blokkade van de school op.')
    : zet('School', 'goed', `Hoort bij ${g.school}${g.vestiging ? `, vestiging ${g.vestiging}` : ''}.`))) return klaar();

  // 3. Rol
  const rolNaam = g.rol === 'docent' ? 'docent' : 'leerling';
  if (!(f.voor === 'allebei' || f.voor === g.rol ? zet('Rol', 'goed', `Is ${rolNaam}${g.beheerder ? ' en schoolbeheerder' : ''}.`)
    : zet('Rol', 'fout', `Is ${rolNaam}. “${f.naam}” is alleen voor ${f.voor === 'docent' ? 'docenten' : 'leerlingen'}.`, f.voor === 'docent' ? 'Geef de docentrol alleen als deze persoon echt docent is.' : 'Test dit met een leerlingaccount.'))) return klaar();

  // 4. Klas
  if (g.rol === 'leerling') {
    const klassen = rijen("SELECT k.naam, l.status FROM klasleden l JOIN klassen k ON k.id = l.klas_id WHERE l.leerling_id = ? AND k.gearchiveerd_op IS NULL AND l.status IN ('lid', 'wacht')", gebruikerId);
    const lid = klassen.filter((k) => k.status === 'lid').map((k) => k.naam), wacht = klassen.filter((k) => k.status === 'wacht').map((k) => k.naam);
    if (lid.length) zet('Klas', 'goed', `Zit in ${lid.join(', ')}.`);
    else if (!zet('Klas', g.aanbod === 'gratis' ? 'let op' : 'fout', wacht.length ? `Wacht op toelating bij ${wacht.join(', ')}.` : 'Zit niet in een actieve klas.', wacht.length ? 'De docent moet deze leerling toelaten.' : 'Zet de leerling in een klas, of geef de uitnodiging van de docent.')) return klaar();
  } else {
    const { n } = rij('SELECT COUNT(*) AS n FROM klas_docenten d JOIN klassen k ON k.id = d.klas_id WHERE d.docent_id = ? AND k.gearchiveerd_op IS NULL', gebruikerId);
    zet('Klas', n ? 'goed' : 'let op', n ? `Heeft ${n} ${n === 1 ? 'actieve klas' : 'actieve klassen'}.` : 'Heeft nog geen klas.', n ? '' : 'Een docent maakt zelf een klas bij “My classes”.');
  }

  // 5 en 6. Periode en pakket
  let contract = null;
  if (g.aanbod === 'gratis') {
    zet('Periode', 'goed', 'De school gebruikt het bestaande gratis aanbod. Daar hoort geen einddatum bij.');
    if (!(f.ai ? zet('Pakket', 'fout', `“${f.naam}” hoort niet bij het gratis aanbod.`, `Dit valt onder ${PAKKETNAAM[f.pakket]}. Maak een offerte voor de school.`) : zet('Pakket', 'goed', `“${f.naam}” hoort bij het gratis aanbod.`))) return klaar();
  } else {
    const contracten = dekking(g.school_id, g.vestiging_id);
    contract = (g.rol === 'leerling' && plaatsVan(gebruikerId, contracten)) || contracten.find((c) => JSON.parse(c.functies).includes(functie)) || contracten[0] || null;
    if (!contract) {
      const ander = rij("SELECT * FROM contracten WHERE school_id = ? AND status IN ('actief', 'goedgekeurd', 'beeindigd') ORDER BY eind_op DESC", g.school_id);
      const waarom = !ander ? 'Deze school heeft nog geen pilot of licentie.' : ander.vestiging_id && ander.vestiging_id !== g.vestiging_id && ander.status === 'actief' ? `Contract ${ander.nummer} geldt voor een andere vestiging.`
        : ander.eind_op < vandaag() || ander.status === 'beeindigd' ? `Contract ${ander.nummer} liep af op ${toonDag(ander.eind_op)}.` : ander.start_op > vandaag() ? `Contract ${ander.nummer} begint pas op ${toonDag(ander.start_op)}.` : `Contract ${ander.nummer} is nog niet geactiveerd.`;
      zet('Periode', 'fout', `${waarom} Oud werk blijft te bekijken. Iets nieuws beginnen kan niet.`, !ander ? 'Start een pilot of maak een offerte.' : ander.status === 'goedgekeurd' ? 'Activeer het contract.' : 'Leg een verlenging vast of start een nieuw contract.');
      return klaar();
    }
    zet('Periode', 'goed', `${contract.soort === 'pilot' ? 'Pilot' : 'Contract'} ${contract.nummer} loopt van ${toonDag(contract.start_op)} tot en met ${toonDag(contract.eind_op)}.`);
    if (!(JSON.parse(contract.functies).includes(functie) ? zet('Pakket', 'goed', `De school heeft ${contract.pakket_naam}. “${f.naam}” hoort daarbij.`)
      : zet('Pakket', 'fout', `De school heeft ${contract.pakket_naam}. ${f.naam} valt onder ${PAKKETNAAM[f.pakket]}.`, `Plan een overgang naar ${PAKKETNAAM[f.pakket]}.`))) return klaar();
  }

  // 7. Plaats
  if (contract && g.rol === 'leerling') {
    const vrij = contract.plaatsen - rij('SELECT COUNT(*) AS n FROM plaatsen WHERE contract_id = ? AND vrij_op IS NULL', contract.id).n;
    if (!(plaatsVan(gebruikerId, [contract]) ? zet('Plaats', 'goed', 'Heeft een leerlingplaats.')
      : zet('Plaats', 'fout', `Heeft geen leerlingplaats. Er ${vrij === 1 ? 'is nog 1 plaats' : `zijn nog ${Math.max(0, vrij)} plaatsen`} vrij.`, vrij > 0 ? 'Wijs een plaats toe bij het contract.' : 'Maak een plaats vrij, of breid het contract uit.'))) return klaar();
  } else zet('Plaats', 'n.v.t.', g.rol === 'docent' ? 'Docenten hebben geen plaats nodig.' : 'Het gratis aanbod werkt zonder plaatsen.');

  // 8. Werkt het nu? Een pauze, een limiet, of een functie die nog niet bestaat
  const pauze = pauzeVan(functie, g.school_id);
  if (f.nog) { if (!zet('Beschikbaar', 'fout', `“${f.naam}” is nog niet gebouwd in English Hub.`, 'Dit komt later. Beloof het nog niet aan de school.')) return klaar(); } else if (!klaargezet && staatUit(functie)) { if (!zet('Beschikbaar', 'fout', `De module “${Instellen.MODULES[MODULE_BIJ[functie]]}” staat uit voor alle scholen. Werk dat al klaarstaat, gaat wel door.`, 'Zet de module weer aan bij Instellingen.')) return klaar(); } else if (pauze) { if (!zet('Beschikbaar', 'fout', `Deze functie staat tijdelijk uit: ${pauze.reden}`, 'Zet de functie weer aan bij Generators en AI.')) return klaar(); } else {
    const stil = functie === 'generators' ? Object.entries(GENERATOR).filter(([sleutel]) => pauzeVan(sleutel, g.school_id)) : [];
    zet('Beschikbaar', stil.length ? 'let op' : 'goed', stil.length ? `Deze generator staat nu stil: ${stil.map(([, naam]) => naam).join(', ')}.` : 'De functie staat aan.', stil.length ? 'Zet de generator weer aan bij Generators en AI.' : '');
  }
  if (f.ai) {
    const l = limietVan(g.school_id, functie);
    if (!l) zet('Limiet', 'fout', 'Er is voor deze school nog geen limiet ingesteld. Zonder limiet blijft de AI-functie dicht.', 'Stel een limiet in bij Generators en AI.');
    else zet('Limiet', l.over > 0 ? 'goed' : 'fout', `${l.gebruikt} van ${l.aantal} gebruikt in ${l.naam}.`, l.over > 0 ? '' : 'De limiet is bereikt. Verhoog de limiet of wacht op de volgende periode. Handmatige feedback blijft werken.');
  } else zet('Limiet', 'n.v.t.', 'Voor deze functie geldt geen limiet.');
  return klaar({ contract });
}

// Engelse teksten voor de docent en de leerling. De stappen zelf zijn voor de beheerder.
const VOOR_SCHERM = {
  Klas: ['You are not in a class yet. Ask your teacher.', 'Je zit nog niet in een klas. Vraag het aan je docent.'],
  Periode: ['Your school has no active licence at the moment. You can still see your earlier work.', 'Je school heeft nu geen geldige licentie. Je eerdere werk kun je nog wel bekijken.'],
  Pakket: ['This is not part of your school’s package. Ask your school administrator.', 'Dit hoort niet bij het pakket van je school. Vraag het aan je schoolbeheerder.'],
  Plaats: ['There is no pupil place for you yet. Ask your teacher.', 'Er is nog geen leerlingplaats voor je. Vraag het aan je docent.'],
  Beschikbaar: ['This is switched off at the moment. Please try again later.', 'Dit staat nu even uit. Probeer het later nog eens.'],
  Limiet: ['The limit for this period has been reached. You can still do this by hand.', 'De limiet voor deze periode is bereikt. Met de hand kan het nog wel.'],
};
// Mag deze docent of leerling dit doen? Zo niet, dan stopt het hier.
function eis(ik, functie, keuzes) {
  const { mag, oorzaak, contract } = loop(ik.id, functie, keuzes);
  if (mag) return contract ?? null;
  const [en, nl] = VOOR_SCHERM[oorzaak.stap] ?? ['You cannot use this at the moment.', 'Je kunt dit nu niet gebruiken.'];
  const fout = weiger(403, 'geen-toegang', nl, { stap: oorzaak.stap });
  fout.message = en;
  throw fout;
}

module.exports = { FUNCTIES, VOLGORDE, PAKKETNAAM, VAN_MODULE, VOOR_LEERLING, GENERATOR, dekking, plaatsVan, pauzeVan, limietVan, verbruikVan, periodeVan, loop, eis };
