'use strict';

// Beheer: generators en AI.
//
// Twee soorten, die we altijd apart tellen:
//   generators   werkbladen en leesteksten. Die maakt English Hub met vaste bouwstenen. Er komt geen AI aan te pas en het kost niets.
//   AI           schrijfbeoordeling en differentiatie. Daarvoor is een dienst van buiten nodig. Die is NIET gekoppeld.
//                In de testomgeving geeft een nagemaakte dienst een vast antwoord. Zo kun je limieten en pauzes echt testen.
//
// Van een verzoek bewaren we alleen: welke school, welke functie, wanneer, en of het lukte. Nooit de tekst zelf.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { rij, rijen, doe, samen } = require('../database');
const { Fout, nieuwId, nu, nietGevonden } = require('../hulp');
const instellingen = require('../instellingen');
const { mis, weiger, veld, kies, getal, eisRevisie, blader, toonDag, dagVan, eindVan, dag, tel } = require('./basis');
const { eis, eisEen, eisGrens, mag } = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');
const { school } = require('./scholen');
const Functies = require('./functies');
const Regels = require('./toegangsregels');
const Materiaal = require('../materiaal');
const Tekstmaker = require('../../js/tekstmaker.js');

const lees = (pad) => JSON.parse(fs.readFileSync(path.join(instellingen.website, pad), 'utf8'));
const NIVEAUS = ['A1', 'A2', 'B1', 'B2'];
const GENERATORS = {
  'generator-werkblad': { naam: 'Werkbladgenerator', ai: false, uitleg: 'Maakt werkbladen bij de grammaticalessen, met vaste bouwstenen.', module: 'worksheet', vormen: { mix: 'Gemengd', kies: 'Kies het goede antwoord', 'vul-in': 'Invullen', 'zinnen-bouwen': 'Zinnen bouwen', 'zoek-de-fout': 'Zoek de fout' } },
  'generator-tekst': { naam: 'Tekstgenerator', ai: false, uitleg: 'Maakt leesteksten met vragen, met vaste bouwstenen.', module: 'text', vormen: { tekst: 'Leestekst met vragen' } },
  ai_schrijven: { naam: 'AI-schrijfbeoordeling', ai: true, uitleg: 'Stelt feedback voor bij een ingeleverde schrijfopdracht. De docent beslist en past aan.', vormen: { voorstel: 'Voorstel voor feedback' } },
};
const AI = Object.entries(Functies.FUNCTIES).filter(([, f]) => f.ai).map(([sleutel, f]) => ({ sleutel, naam: f.naam, nog: Boolean(f.nog) }));
const EERSTE = (g) => ({ pakketten: GENERATORS[g].ai ? ['premium'] : ['professional', 'premium'], niveaus: NIVEAUS, vormen: Object.keys(GENERATORS[g].vormen), onderwerpen: [], perKeer: GENERATORS[g].ai ? 1 : 20,
  instructie: GENERATORS[g].ai ? 'Give friendly feedback in simple British English. Name one strong point, one thing to improve and one next step. Do not give a grade. Do not rewrite the text.' : 'Lees de opdracht eerst zelf door voordat je hem aan je klas geeft.' });
function zetEerste() { for (const g of Object.keys(GENERATORS)) if (!rij('SELECT 1 FROM generatorversies WHERE generator = ?', g)) doe("INSERT INTO generatorversies (id, generator, versie, status, gegevens, reden, gemaakt, gepubliceerd_op) VALUES (?, ?, 1, 'gepubliceerd', ?, 'Eerste instelling', ?, ?)", nieuwId(), g, JSON.stringify(EERSTE(g)), nu(), nu()); }

const nuGeldig = (g) => { const v = rij("SELECT * FROM generatorversies WHERE generator = ? AND status = 'gepubliceerd'", g); return v ? { ...v, gegevens: JSON.parse(v.gegevens) } : { versie: 0, gegevens: EERSTE(g) }; };


// ==================== MAG DEZE GENERATOR GEBRUIKT WORDEN? ====================

const weigerTweetalig = (code, en, nl) => new Fout(403, code, en, nl);
function pakketVan(ik) { const s = rij('SELECT aanbod FROM scholen WHERE id = ?', ik.schoolId); return s?.aanbod === 'gratis' ? 'gratis' : Functies.dekking(ik.schoolId, ik.vestigingId).map((c) => c.pakket); }
// Wordt gebruikt bij elke opdracht die een docent met een generator maakt
function eisGenerator(ik, g, { niveau, vorm, onderwerp } = {}) {
  const pauze = Functies.pauzeVan(g, ik.schoolId), { gegevens: i } = nuGeldig(g), pakket = pakketVan(ik);
  if (pauze) throw weigerTweetalig('pauze', 'This generator is paused at the moment. Other lessons still work.', 'Deze generator staat nu even stil. Andere lessen werken gewoon.');
  if (pakket !== 'gratis' && !pakket.some((p) => i.pakketten.includes(p))) throw weigerTweetalig('geen-toegang', 'This generator is not part of your school’s package.', 'Deze generator hoort niet bij het pakket van je school.');
  if ((niveau && !i.niveaus.includes(niveau)) || (vorm && !i.vormen.includes(vorm)) || (onderwerp && i.onderwerpen.length && !i.onderwerpen.includes(onderwerp))) throw weigerTweetalig('uitgezet', 'This choice is switched off for this generator.', 'Deze keuze staat uit bij deze generator.');
}
// Telt het gebruik. Bij een pagina in de browser weet de server alleen wat er wordt klaargezet of bewaard.
const boek = (schoolId, wie, functie, status, extra = {}) => doe('INSERT INTO verbruik (id, school_id, gebruiker_id, functie, status, kosten, schatting, gemaakt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', extra.id ?? nieuwId(), schoolId, wie, functie, status, extra.kosten ?? null, extra.schatting ? 1 : 0, nu());
const VAN_BRON = { worksheet: ['generator-werkblad', (b) => ({ vorm: b.soort, onderwerp: b.les })], text: ['generator-tekst', () => ({ vorm: 'tekst' })] };
// Hoeveel opdrachten uit één generator passen er in een les? Een les die al langer was, mag blijven zoals hij is.
function eisAantal(varianten, eerder) {
  for (const [module, [g]] of Object.entries(VAN_BRON)) {
    const tel = (lijst) => Math.max(0, ...lijst.map((v) => v.filter((m) => m === module).length)), n = tel(varianten), grens = nuGeldig(g).gegevens.perKeer;
    if (n > grens && n > tel(eerder)) throw new Fout(400, 'te-veel', `You can add ${grens} exercises from this generator to one lesson.`, `Je kunt ${grens} opdrachten uit deze generator in één les zetten.`);
  }
}
function metGenerator(ik, bron, werk) {
  const [g, lezen] = VAN_BRON[bron?.module] ?? [];
  if (!g) return werk();
  let uit;
  try { const m = Materiaal.maak(bron); eisGenerator(ik, g, { niveau: m.niveau, ...lezen(bron) }); const eerder = rij('SELECT COUNT(*) AS n FROM materiaal').n; uit = werk(); boek(ik.schoolId, ik.id, g, rij('SELECT COUNT(*) AS n FROM materiaal').n === eerder ? 'dubbel' : 'gelukt'); } catch (fout) { if (fout.status === 400) boek(ik.schoolId, ik.id, g, 'ongeldig'); else if (!fout.status) boek(ik.schoolId, ik.id, g, 'mislukt'); throw fout; }
  return uit;
}
// Voor de generatorpagina's in de browser
const voorPagina = (ik, g) => { if (!Object.hasOwn(GENERATORS, g) || GENERATORS[g].ai) throw nietGevonden(); const { gegevens: i } = nuGeldig(g); let dicht = null;
  try {
    Regels.eis(ik, `tool:${g}`);
    // Staat de generator op "gratis"? Dan mag je de pagina gebruiken, ook als het pakket van je school lager is. Een pauze geldt wel voor iedereen.
    try { eisGenerator(ik, g); } catch (fout) { if (fout.code !== 'geen-toegang' || !Regels.isGratis(`tool:${g}`)) throw fout; }
  } catch (fout) { dicht = { en: fout.message, nl: fout.nl }; }
  return { dicht, niveaus: i.niveaus, instructie: i.instructie, perKeer: i.perKeer, vormen: i.vormen, onderwerpen: i.onderwerpen }; };


// ==================== DE AI-DIENST ====================
// Alleen hier zou ooit een echte dienst komen. Nu is er één: de nagemaakte dienst van de testomgeving.

const DIENSTEN = {
  proef: { naam: 'Nagemaakte AI voor de testomgeving', echt: false, vraag: async ({ woorden, taak }) => ({ tekst: `[Testantwoord, geen echte AI]\nStrong point: you wrote ${woorden} words about the task${taak ? ` “${taak.slice(0, 80)}”` : ''}.\nTo improve: read your text aloud and check the end of every sentence.\nNext step: add one example to your second paragraph.`, kosten: null }) },
};
const dienst = () => (instellingen.proef ? DIENSTEN.proef : null);
const dienstStand = () => (dienst() ? { gekoppeld: false, proef: true, uitleg: 'Er is geen echte AI-dienst gekoppeld. De testomgeving gebruikt een nagemaakte dienst die altijd bijna hetzelfde antwoordt. Er gaat niets naar buiten.' } : { gekoppeld: false, proef: false, uitleg: 'Niet gekoppeld. Er is nog geen AI-dienst gekozen. Daarvoor zijn eerst een dienst, een verwerkersovereenkomst en de toestemming van de school nodig.' });

// Vraagt een voorstel voor feedback. "verzoek" is een nummer uit de browser: hetzelfde nummer telt nooit twee keer.
async function beoordeel(ik, pogingId, { verzoekId }) {
  const { pogingVanDocent } = require('../toegang');
  const poging = pogingVanDocent(ik, pogingId), m = Materiaal.haal(poging.materiaal_id), functie = 'ai_schrijven';
  if (poging.status !== 'ingeleverd' || m.soort !== 'schrijven') throw nietGevonden();
  if (!/^[0-9a-f-]{16,40}$/.test(String(verzoekId ?? ''))) throw mis('Dit verzoek klopt niet.');
  Functies.eis(ik, functie);
  eisGenerator(ik, functie, { niveau: m.niveau });
  const kan = dienst();
  if (!kan) throw new Fout(503, 'niet-gekoppeld', 'AI feedback is not connected. You can still write your own feedback.', 'AI-feedback is niet gekoppeld. Je kunt gewoon zelf feedback schrijven.');
  const id = `${ik.schoolId}:${verzoekId}`;
  // Tellen en vastleggen in één stap. Zo kunnen twee verzoeken tegelijk nooit samen over de limiet gaan.
  samen(() => {
    if (rij('SELECT 1 FROM verbruik WHERE id = ?', id)) throw new Fout(409, 'dubbel', 'This request was already handled.', 'Dit verzoek is al verwerkt. Het telt niet nog een keer.');
    const l = Functies.limietVan(ik.schoolId, functie);
    if (!l || l.over < 1) throw new Fout(403, 'limiet', 'The limit for this period has been reached. You can still write your own feedback.', 'De limiet voor deze periode is bereikt. Je kunt gewoon zelf feedback schrijven.');
    boek(ik.schoolId, ik.id, functie, 'bezig', { id });
  });
  try {
    const { telWoorden } = require('../../js/briefcontrole.js');
    const uit = await kan.vraag({ woorden: telWoorden(JSON.parse(poging.werk).tekst), taak: m.inhoud.taak, instructie: nuGeldig(functie).gegevens.instructie });
    doe("UPDATE verbruik SET status = 'gelukt', kosten = ? WHERE id = ?", uit.kosten, id);
    const l = Functies.limietVan(ik.schoolId, functie);
    return { voorstel: uit.tekst, over: l?.over ?? null, proef: !kan.echt };
  } catch (fout) { doe("UPDATE verbruik SET status = 'mislukt' WHERE id = ?", id); throw fout; }
}
// Mag de knop "AI" er staan bij het nakijken? Zo niet: waarom niet
function knopVoor(ik) { const uit = Functies.loop(ik.id, 'ai_schrijven'); if (uit.mag && !dienst()) return { mag: false, en: 'AI feedback is not connected.', nl: 'AI-feedback is niet gekoppeld.' }; if (uit.mag) return { mag: true, over: Functies.limietVan(ik.schoolId, 'ai_schrijven').over, proef: true }; try { Functies.eis(ik, 'ai_schrijven'); } catch (fout) { return { mag: false, stap: uit.oorzaak.stap, en: fout.message, nl: fout.nl }; } return { mag: false }; }


// ==================== INSTELLEN ====================

const onderwerpen = (g) => (g === 'generator-werkblad' ? lees('lessen/overzicht.json').flatMap((n) => n.groepen.flatMap((x) => x.lessen.map((l) => ({ id: `${n.map}/${l.id}`, naam: l.titel, niveau: n.naam })))) : []);
function overzicht(ik) {
  eisEen(ik, ['generators']);
  return {
    dienst: dienstStand(), functies: [...Object.entries(GENERATORS).map(([sleutel, x]) => ({ sleutel, naam: x.naam, ai: x.ai })), ...AI.filter((a) => !GENERATORS[a.sleutel]).map((a) => ({ ...a, ai: true }))],
    generators: Object.entries(GENERATORS).map(([sleutel, x]) => { const v = nuGeldig(sleutel); return { sleutel, naam: x.naam, uitleg: x.uitleg, ai: x.ai, versie: v.versie, gepubliceerd: v.gepubliceerd_op, gegevens: v.gegevens, concept: Boolean(rij("SELECT 1 FROM generatorversies WHERE generator = ? AND status = 'concept'", sleutel)) }; }),
    pauzes: rijen("SELECT p.id, p.functie, p.school_id AS schoolId, s.naam AS school, p.reden, p.tot, p.gemaakt FROM pauzes p LEFT JOIN scholen s ON s.id = p.school_id WHERE p.gestopt_op IS NULL AND (p.tot IS NULL OR p.tot > ?) ORDER BY p.gemaakt DESC", nu()).filter((p) => mag(ik, 'generators', p.schoolId === '*' ? null : p.schoolId)).map((p) => ({ ...p, naam: naamVan(p.functie) })),
  };
}
const naamVan = (f) => GENERATORS[f]?.naam ?? Functies.FUNCTIES[f]?.naam ?? f;
function bekijk(ik, g) {
  eis(ik, 'generators');
  if (!Object.hasOwn(GENERATORS, g)) throw nietGevonden();
  const x = GENERATORS[g];
  return { sleutel: g, naam: x.naam, uitleg: x.uitleg, ai: x.ai, dienst: dienstStand(), keuzes: { pakketten: Functies.VOLGORDE.map((p) => [p, Functies.PAKKETNAAM[p]]), niveaus: NIVEAUS, vormen: Object.entries(x.vormen), onderwerpen: onderwerpen(g) },
    versies: rijen('SELECT v.id, v.versie, v.status, v.gegevens, v.reden, v.gemaakt, v.gepubliceerd_op AS gepubliceerd, u.name AS door FROM generatorversies v LEFT JOIN user u ON u.id = v.gemaakt_door WHERE v.generator = ? ORDER BY v.versie DESC', g).map((v) => ({ ...v, gegevens: JSON.parse(v.gegevens) })) };
}
function leesInstelling(g, b) {
  const x = GENERATORS[g], uit = (lijst, mogelijk) => mogelijk.filter((m) => (Array.isArray(lijst) ? lijst : []).includes(m));
  const w = { pakketten: uit(b.pakketten, Functies.VOLGORDE), niveaus: uit(b.niveaus, NIVEAUS), vormen: uit(b.vormen, Object.keys(x.vormen)), onderwerpen: uit(b.onderwerpen, onderwerpen(g).map((o) => o.id)), perKeer: getal(b.perKeer, 'Aantal opdrachten per les', { min: 1, max: 20 }), instructie: veld(b.instructie, 'instructietekst', { max: 1500 }) };
  if (!w.pakketten.length || !w.niveaus.length || !w.vormen.length) throw mis('Kies minstens één pakket, één niveau en één opdrachtvorm.');
  return w;
}
// Eén concept per generator. Pas bij publiceren gaat het gelden.
function bewaarConcept(ik, g, body) {
  eis(ik, 'generators');
  if (!Object.hasOwn(GENERATORS, g)) throw nietGevonden();
  const w = leesInstelling(g, body), oud = rij("SELECT id FROM generatorversies WHERE generator = ? AND status = 'concept'", g), id = oud?.id ?? nieuwId();
  samen(() => { if (oud) doe('UPDATE generatorversies SET gegevens = ?, gemaakt_door = ? WHERE id = ?', JSON.stringify(w), ik.id, id); else doe("INSERT INTO generatorversies (id, generator, versie, status, gegevens, gemaakt, gemaakt_door) VALUES (?, ?, (SELECT MAX(versie) + 1 FROM generatorversies WHERE generator = ?), 'concept', ?, ?, ?)", id, g, g, JSON.stringify(w), nu(), ik.id); leg(ik, { handeling: 'concept van generator bewaard', soort: 'generator', id: g }); });
  return { id };
}
const NAMEN = { pakketten: 'Pakketten', niveaus: 'Niveaus', vormen: 'Opdrachtvormen', onderwerpen: 'Onderwerpen', perKeer: 'Opdrachten per les', instructie: 'Instructietekst' };
const verschil = (oud, nieuw) => Object.entries(NAMEN).filter(([k]) => JSON.stringify(oud[k]) !== JSON.stringify(nieuw[k])).map(([k, naam]) => ({ wat: naam, oud: Array.isArray(oud[k]) ? oud[k].join(', ') || 'alles' : String(oud[k]), nieuw: Array.isArray(nieuw[k]) ? nieuw[k].join(', ') || 'alles' : String(nieuw[k]) }));
voegToe({
  'generator-publiceren': {
    kijk(ik, { versie }) { eis(ik, 'generators'); const v = rij('SELECT * FROM generatorversies WHERE id = ?', String(versie ?? '')); if (!v) throw nietGevonden(); const oud = nuGeldig(v.generator), d = verschil(oud.gegevens, JSON.parse(v.gegevens)), terug = v.status === 'oud'; return { titel: terug ? 'Eerdere instelling herstellen' : 'Instelling publiceren', knop: terug ? 'Zet terug' : 'Publiceer', object: { soort: 'generator', id: v.generator, naam: `${naamVan(v.generator)}, versie ${v.versie}` }, gevolgen: [...d.map((x) => `${x.wat}: van “${x.oud.slice(0, 160)}” naar “${x.nieuw.slice(0, 160)}”`), 'Dit geldt meteen voor alle scholen. Opdrachten die al klaarstaan, veranderen niet.'], herstel: `Ja. Je kunt versie ${oud.versie} terugzetten.`, kan: v.status !== 'gepubliceerd' && d.length > 0, waarom: 'Er is geen verschil met de instelling die nu geldt.' }; },
    doe(ik, { versie }, reden) { const v = rij('SELECT * FROM generatorversies WHERE id = ?', versie); doe("UPDATE generatorversies SET status = 'oud' WHERE generator = ? AND status = 'gepubliceerd'", v.generator); if (v.status === 'concept') doe("UPDATE generatorversies SET status = 'gepubliceerd', gepubliceerd_op = ?, reden = ? WHERE id = ?", nu(), reden, v.id); else doe("INSERT INTO generatorversies (id, generator, versie, status, gegevens, reden, gemaakt, gemaakt_door, gepubliceerd_op) VALUES (?, ?, (SELECT MAX(versie) + 1 FROM generatorversies WHERE generator = ?), 'gepubliceerd', ?, ?, ?, ?, ?)", nieuwId(), v.generator, v.generator, v.gegevens, `Terug naar versie ${v.versie}. ${reden}`, nu(), ik.id, nu()); return { na: { versie: nuGeldig(v.generator).versie } }; },
  },
  'functie-pauzeren': {
    kijk(ik, { functie, school: schoolId, tot }) {
      if (!GENERATORS[functie] && !Functies.FUNCTIES[functie]?.ai) throw mis('Kies een generator of AI-functie.');
      const s = schoolId ? school(ik, schoolId, ['generators']) : null;
      eis(ik, 'generators', s?.id ?? null);
      const eind = tot ? eindVan(dag(tot, 'Einde van de pauze')) : null, week = nu() - 7 * 86400000;
      const g = rij('SELECT COUNT(*) AS n, COUNT(DISTINCT school_id) AS scholen FROM verbruik WHERE functie = ? AND gemaakt > ? AND (? IS NULL OR school_id = ?)', functie, week, s?.id ?? null, s?.id ?? null);
      return { titel: s ? 'Functie pauzeren voor één school' : 'Functie pauzeren voor alle scholen', knop: 'Pauzeer', opnieuw: !s, school: s && { id: s.id, naam: s.naam }, object: { soort: 'functie', id: functie, naam: naamVan(functie) }, gevolgen: [`${naamVan(functie)} werkt niet meer voor ${s ? s.naam : 'alle scholen'}${eind ? ` tot en met ${toonDag(dagVan(eind))}` : ', tot je hem weer aanzet'}.`, 'Gewone opdrachten, opslaan, hervatten en handmatige feedback blijven werken.', 'Opdrachten die al klaarstaan, blijven staan.'], aantallen: [['Keer gebruikt in de laatste 7 dagen', g.n], ['Scholen die hem gebruikten', g.scholen]], herstel: 'Ja, je kunt hem elk moment weer aanzetten.', alternatieven: s ? ['Verlaag alleen de limiet van deze school.'] : ['Pauzeer de functie voor één school.'], kan: !rij("SELECT 1 FROM pauzes WHERE functie = ? AND school_id = ? AND gestopt_op IS NULL AND (tot IS NULL OR tot > ?)", functie, s?.id ?? '*', nu()), waarom: 'Deze functie staat al stil.' };
    },
    doe(ik, { functie, school: schoolId, tot }, reden) { doe('INSERT INTO pauzes (id, functie, school_id, reden, tot, gemaakt, gemaakt_door) VALUES (?, ?, ?, ?, ?, ?, ?)', nieuwId(), functie, schoolId || '*', reden, tot ? eindVan(dag(tot, 'Einde van de pauze')) : null, nu(), ik.id); return { voor: { stand: 'aan' }, na: { stand: 'gepauzeerd' } }; },
  },
  'pauze-stoppen': {
    kijk(ik, { pauze }) { const p = rij('SELECT * FROM pauzes WHERE id = ?', String(pauze ?? '')); if (!p) throw nietGevonden(); eis(ik, 'generators', p.school_id === '*' ? null : p.school_id); const s = p.school_id === '*' ? null : rij('SELECT id, naam FROM scholen WHERE id = ?', p.school_id); return { titel: 'Functie weer aanzetten', knop: 'Zet weer aan', school: s, object: { soort: 'functie', id: p.functie, naam: naamVan(p.functie) }, gevolgen: [`${naamVan(p.functie)} werkt weer voor ${s?.naam ?? 'alle scholen'}, als het pakket en de limiet dat toelaten.`], herstel: 'Ja, je kunt opnieuw pauzeren.', kan: !p.gestopt_op, waarom: 'Deze pauze is al gestopt.' }; },
    doe(ik, { pauze }) { doe('UPDATE pauzes SET gestopt_op = ? WHERE id = ?', nu(), pauze); return { voor: { stand: 'gepauzeerd' }, na: { stand: 'aan' } }; },
  },
});

// Een voorbeeld met verzonnen gegevens. Dit telt niet mee als gebruik.
async function voorbeeld(ik, g, body) {
  eis(ik, 'generators');
  if (!Object.hasOwn(GENERATORS, g)) throw nietGevonden();
  const w = leesInstelling(g, body), niveau = w.niveaus[crypto.randomInt(w.niveaus.length)];
  if (g === 'ai_schrijven') { const d = dienst(); if (!d) throw weiger(503, 'niet-gekoppeld', 'Er is geen AI-dienst gekoppeld. Een voorbeeld maken kan daarom niet.'); return { titel: 'Voorstel bij een verzonnen brief van 72 woorden', regels: [`Instructie: ${w.instructie}`, ...(await d.vraag({ woorden: 72, taak: 'Write a letter to your new pen friend.' })).tekst.split('\n')], proef: true }; }
  const maak = () => { if (g === 'generator-tekst') { const { code, les } = nieuweTekst(niveau.toLowerCase()); return { code, titel: les.titel, regels: [les.teksten.main.alineas[0], ...les.delen[0].vragen.map((v, i) => `${i + 1}. ${v.vraag}`)].map((r) => (typeof r === 'string' ? r : r.t ?? '')), bewaar: code }; }
    const mogelijk = onderwerpen(g).filter((o) => o.niveau === niveau && (!w.onderwerpen.length || w.onderwerpen.includes(o.id))), o = mogelijk[crypto.randomInt(mogelijk.length || 1)]; if (!o) throw mis(`Bij ${niveau} is geen onderwerp gekozen.`); const code = `${Array.from({ length: 4 }, () => 'BCDFGHJKLMNPQRSTVWXZ'[crypto.randomInt(20)] + (2 + crypto.randomInt(8))).join('')}-3`, m = Materiaal.maak({ module: 'worksheet', les: o.id, soort: w.vormen[crypto.randomInt(w.vormen.length)], code }); return { titel: `${m.titel} (${m.ondertitel})`, regels: m.inhoud.vragen.slice(0, w.perKeer).map((v, i) => `${i + 1}. ${v.zin ?? v.vraag ?? v.opties?.join(' / ') ?? (v.regels ?? []).map((r) => r.tekst ?? r.woorden.map((x) => x.t).join(' ')).join(' ') ?? v.woorden?.join(' / ')}`.replaceAll('*', '')) }; };
  for (let keer = 0; ; keer++) { try { return { niveau, ...maak() }; } catch (fout) { if (keer > 8 || fout.status === 400 && g === 'generator-tekst') throw fout.status ? fout : mis('Dit voorbeeld lukte niet. Probeer het nog een keer.'); } }
}
function nieuweTekst(niveau) {
  const bron = lees(`teksten/generator/${niveau}.json`), code = `${niveau.toUpperCase()}-${bron.plannen[crypto.randomInt(bron.plannen.length)].code}-${Array.from({ length: 6 }, () => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[crypto.randomInt(31)]).join('')}`;
  return { code, ...Tekstmaker.maakLes(bron, Tekstmaker.leesCode(code)) };
}
// Een gemaakte tekst gaat nooit vanzelf de bibliotheek in. Hij komt daar "Ter controle" te staan.
function naarBibliotheek(ik, { code, categorie }) {
  eisEen(ik, ['redactie', 'publicatie']);
  const gelezen = Tekstmaker.leesCode(String(code ?? ''));
  if (!gelezen) throw mis('Deze tekstcode klopt niet. Een code ziet er zo uit: A2-R1-7KQ2M9.');
  let les; try { ({ les } = Tekstmaker.maakLes(lees(`teksten/generator/${gelezen.niveau}.json`), gelezen)); } catch { throw mis('Bij deze code hoort geen tekst.'); }
  const B = require('./bibliotheek');
  return B.zetNieuw(ik, { titel: les.titel, categorie: categorie || B.eersteCategorie('Reading & Citizenship'), niveau: gelezen.niveau.toUpperCase(), werk: B.vanLeesles(les, { onderwerp: '', bronnen: `Gemaakt met de tekstgenerator van English Hub, code ${code}. De personen zijn verzonnen.` }), herkomst: `tekstgenerator, code ${code}`, status: 'controle' });
}


// ==================== LIMIETEN EN VERBRUIK ====================

function limieten(ik, vraag) {
  const g = eisGrens(ik, 'generators'), waar = [g.sql('l.school_id')], waarden = [...g.waarden];
  if (vraag.school) { waar.push('l.school_id = ?'); waarden.push(vraag.school); }
  let uit = rijen(`SELECT l.school_id AS schoolId, l.functie, s.naam AS school FROM limieten l JOIN scholen s ON s.id = l.school_id WHERE ${waar.join(' AND ')} ORDER BY s.naam`, ...waarden).map((r) => { const l = Functies.limietVan(r.schoolId, r.functie), deel = l.aantal ? Math.round(l.gebruikt / l.aantal * 100) : 100; const k = rij("SELECT SUM(kosten) AS som, SUM(kosten IS NULL) AS onbekend, MAX(schatting) AS schatting FROM verbruik WHERE school_id = ? AND functie = ? AND status = 'gelukt' AND gemaakt BETWEEN ? AND ?", r.schoolId, r.functie, Functies.periodeVan(l.periode).van, Functies.periodeVan(l.periode).tot); return { ...r, ...l, functieNaam: naamVan(r.functie), deel, bijna: deel >= l.waarschuwing, periodeNaam: l.naam, kosten: k.onbekend || k.som === null ? null : k.som, schatting: k.schatting === 1 }; });
  if (vraag.bijna) uit = uit.filter((l) => l.bijna);
  return { rijen: uit, totaal: uit.length, blad: 1, per: Math.max(uit.length, 1) };
}
function zetLimiet(ik, body) {
  const s = school(ik, body.school, ['generators']), functie = kies(body.functie, AI.map((a) => a.sleutel), 'AI-functie');
  eis(ik, 'generators', s.id);
  const w = [getal(body.aantal, 'Limiet', { min: 0, max: 1000000 }), kies(body.periode, ['maand', 'schooljaar'], 'periode'), getal(body.waarschuwing ?? 80, 'Waarschuwen bij (procent)', { min: 1, max: 100 })];
  const oud = rij('SELECT * FROM limieten WHERE school_id = ? AND functie = ?', s.id, functie);
  if (oud) eisRevisie(oud, body.revisie);
  samen(() => { doe('INSERT INTO limieten (aantal, periode, waarschuwing, school_id, functie) VALUES (?, ?, ?, ?, ?) ON CONFLICT (school_id, functie) DO UPDATE SET aantal = excluded.aantal, periode = excluded.periode, waarschuwing = excluded.waarschuwing, revisie = revisie + 1', ...w, s.id, functie); leg(ik, { handeling: 'limiet ingesteld', soort: 'limiet', id: functie, school: s.id, voor: oud && { aantal: oud.aantal, periode: oud.periode }, na: { aantal: w[0], periode: w[1] } }); });
  return { ok: true };
}
// Per school en functie: wat lukte er, en wat niet? Zonder de ingevoerde tekst.
function verbruik(ik, vraag) {
  const g = eisGrens(ik, 'generators', 'rapporten'), waar = [g.sql('x.school_id')], waarden = [...g.waarden];
  if (vraag.school) { waar.push('x.school_id = ?'); waarden.push(vraag.school); }
  if (vraag.van) { waar.push('x.gemaakt >= ?'); waarden.push(require('./basis').beginVan(vraag.van)); }
  if (vraag.tot) { waar.push('x.gemaakt <= ?'); waarden.push(eindVan(vraag.tot)); }
  const telling = (st) => `SUM(x.status = '${st}')`;
  const uit = blader(vraag, { kies: '*', van: `(SELECT s.naam AS school, x.school_id AS schoolId, x.functie, ${telling('gelukt')} AS gelukt, ${telling('dubbel')} AS dubbel, ${telling('ongeldig')} AS ongeldig, ${telling('mislukt')} AS mislukt, SUM(x.kosten) AS kosten, SUM(x.status = 'gelukt' AND x.kosten IS NULL) AS onbekend, MAX(x.schatting) AS schatting FROM verbruik x JOIN scholen s ON s.id = x.school_id WHERE ${waar.join(' AND ')} GROUP BY x.school_id, x.functie)`, waarden, sorteer: { school: 'school COLLATE NOCASE', gelukt: 'gelukt' }, standaard: 'school' });
  return { ...uit, rijen: uit.rijen.map((r) => ({ ...r, naam: naamVan(r.functie), ai: Boolean(Functies.FUNCTIES[r.functie]?.ai), kosten: r.onbekend || r.kosten === null ? null : r.kosten })) };
}
// Zijn er genoeg verschillende schrijfcasussen, en lijken er twee te veel op elkaar?
function casussen(ik) {
  eis(ik, 'generators');
  const alle = NIVEAUS.flatMap((n) => { const pad = `schrijven/${n.toLowerCase()}/opdrachten.json`; return fs.existsSync(path.join(instellingen.website, pad)) ? lees(pad).map((o) => ({ id: o.id, titel: o.titel, niveau: n, soort: o.soort, tekst: new Set(`${o.situatie} ${o.taak}`.toLowerCase().match(/[a-z]{4,}/g)) })) : []; });
  const gebruikt = Object.fromEntries(rijen("SELECT json_extract(m.bron, '$.opdracht') AS id, COUNT(DISTINCT u.id) AS n FROM materiaal m JOIN onderdelen o ON o.materiaal_id = m.id JOIN varianten v ON v.id = o.variant_id JOIN uitgaven u ON u.id = v.uitgave_id WHERE m.module = 'writing' GROUP BY 1").map((r) => [r.id, r.n]));
  const lijkt = []; alle.forEach((a, i) => alle.slice(i + 1).forEach((b) => { const s = [...a.tekst].filter((w) => b.tekst.has(w)).length / Math.min(a.tekst.size, b.tekst.size); if (s > 0.6) lijkt.push({ een: `${a.id} ${a.titel}`, twee: `${b.id} ${b.titel}`, deel: Math.round(s * 100) }); }));
  return { casussen: alle.map(({ tekst: _t, ...c }) => ({ ...c, keer: gebruikt[c.id] ?? 0 })), lijkt };
}

module.exports = { GENERATORS, AI, zetEerste, eisGenerator, eisAantal, metGenerator, voorPagina, beoordeel, knopVoor, overzicht, bekijk, bewaarConcept, voorbeeld, naarBibliotheek, limieten, zetLimiet, verbruik, casussen, dienstStand, naamVan, nuGeldig, tel };
