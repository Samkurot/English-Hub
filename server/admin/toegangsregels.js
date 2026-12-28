'use strict';

// Beheer: de toegangsregels. Wie mag een les, een bestand of een tool gebruiken?
//
// Dit is de enige plek waar dat wordt besloten. Alles vraagt het hier: de pagina's, de knoppen, de aanvragen,
// de downloads, het voorbeeld in het beheer en "Controleer toegang". Ze kunnen dus nooit iets anders zeggen.
//
// Elk onderdeel heeft een sleutel:
//   tool:<naam>                 een hulpmiddel, zoals Grade Studio. De lijst staat in gratis.json.
//   les:<id>                    een les uit de bibliotheek
//   bestand:<groep>             een bestand uit de bibliotheek, met al zijn versies
//   website:<soort>/<...>       één les of bestand dat al op de website staat
//   verzameling:<soort>         alle lessen of bestanden van die soort samen
//
// Een functie voor scholen, zoals "Toetsen", staat hier niet bij. Die hoort bij de prijslijst en het contract (functies.js).

const fs = require('node:fs');
const path = require('node:path');
const { rij, rijen, doe } = require('../database');
const { nu } = require('../hulp');
const { website } = require('../instellingen');
const { weiger } = require('./basis');
const Functies = require('./functies');

// Van ruim naar streng. De plek in deze rij telt.
const STANDEN = { open: 'Gratis zonder account', account: 'Gratis met account', essential: 'Vanaf Essential', professional: 'Vanaf Professional', premium: 'Alleen Premium' };
const VOLGORDE = Object.keys(STANDEN), plek = (stand) => VOLGORDE.indexOf(stand), PAKKET = plek('essential');
const DOELGROEPEN = { iedereen: 'Iedereen', docenten: 'Docenten', leerlingen: 'Leerlingen' };
const VAST = JSON.parse(fs.readFileSync(path.join(website, 'gratis.json'), 'utf8')), vast = new Map(VAST.map((x) => [x.sleutel, x]));


// ==================== DE REGEL VAN EEN ONDERDEEL ====================

// website:grammar/a2/as-as hoort bij verzameling:grammar
const verzamelingVan = (sleutel) => (sleutel.startsWith('website:') ? `verzameling:${sleutel.slice(8).split('/')[0]}` : null);
const isDocentbestand = (sleutel) => sleutel.startsWith('bestand:') && Boolean(rij("SELECT 1 FROM bestanden WHERE groep_id = ? AND doelgroep = 'docent'", sleutel.slice(8)));
const isAntwoord = (sleutel) => (verzamelingVan(sleutel) ?? sleutel) === 'verzameling:antwoorden';
// Een docentbestand of een antwoordenblad kun je nooit gratis maken
const ondergrens = (sleutel) => (isAntwoord(sleutel) || isDocentbestand(sleutel) ? 'essential' : 'open');

// Heb je zelf nog niets ingesteld? Dan geldt dit. Wat al open op de website stond, blijft open.
function standaard(sleutel) {
  const soort = sleutel.split(':')[0], v = vast.get(verzamelingVan(sleutel) ?? sleutel);
  const normaal = soort === 'les' ? 'essential' : soort === 'bestand' ? 'professional' : soort === 'website' ? 'volgt' : v?.toegang ?? 'open';
  return { sleutel, normaal, tijdelijk: null, van: null, tot: null, menu: v?.menu !== false, doelgroep: isDocentbestand(sleutel) || (soort === 'verzameling' || soort === 'website') && v?.voor === 'docenten' ? 'docenten' : 'iedereen', naam: '', revisie: 0 };
}
const netjes = ({ sleutel, normaal, tijdelijk, van, tot, menu, doelgroep, naam, revisie }) => ({ sleutel, normaal, tijdelijk, van, tot, menu: Boolean(menu), doelgroep, naam, revisie });
function regel(sleutel) { const r = rij('SELECT * FROM toegangsregels WHERE sleutel = ?', sleutel); return r ? netjes(r) : standaard(sleutel); }
// Hoe was de regel op een moment in het verleden? Elke wijziging bewaart wat er daarvoor gold.
function regelOp(sleutel, moment) {
  const later = rij('SELECT voor FROM toegangswijzigingen WHERE sleutel = ? AND gemaakt > ? ORDER BY gemaakt, nr LIMIT 1', sleutel, moment);
  return later ? { ...standaard(sleutel), ...JSON.parse(later.voor) } : regel(sleutel);
}
// De actie loopt vanaf het begin tot vlak voor het einde
const isTijdelijk = (r, moment) => Boolean(r.tijdelijk) && r.van <= moment && moment < r.tot;

// Welke toegang geldt er op dit moment? "normaal" is de vaste instelling, "stand" wat er nu geldt.
function standVan(sleutel, moment = nu(), r = regel(sleutel)) {
  const boven = r.normaal === 'volgt' ? standVan(verzamelingVan(sleutel), moment) : null;
  const uit = { normaal: boven?.normaal ?? r.normaal, stand: boven?.stand ?? r.normaal, tot: boven?.tot ?? null, volgt: Boolean(boven) };
  if (isTijdelijk(r, moment) && plek(r.tijdelijk) < plek(uit.stand)) Object.assign(uit, { stand: r.tijdelijk, tot: r.tot });
  if (sleutel.startsWith('bestand:')) { const g = ondergrens(sleutel); for (const k of ['normaal', 'stand']) if (plek(uit[k]) < plek(g)) uit[k] = g; }
  return uit;
}
// Alleen de vaste instelling, op een moment in het verleden
function normaalOp(sleutel, moment) { const r = regelOp(sleutel, moment); return r.normaal === 'volgt' ? regelOp(verzamelingVan(sleutel), moment).normaal : r.normaal; }
const isGratis = (sleutel, moment) => plek(standVan(sleutel, moment).stand) < PAKKET;


// ==================== WIE KIJKT ER? ====================

// Wat heeft deze persoon? Het pakket komt uit het contract, met dezelfde controle als bij de functies.
// Een leerling telt alleen mee bij een contract waar die leerling een plaats heeft.
function kijkerVan(ik) {
  if (!ik) return { in: false, docent: false, school: false, rang: -1, afspraken: [] };
  const docent = ik.rol === 'docent' || ik.rol === null || ik.soort === 'docent', basis = { in: true, docent, school: Boolean(ik.schoolId), rang: -1, afspraken: [] };
  if (!ik.schoolId) return basis;
  const s = rij('SELECT aanbod, gemaakt FROM scholen WHERE id = ?', ik.schoolId);
  // Het bestaande gratis aanbod telt als Professional. Alles wat er toen al was, blijft daarbij horen.
  if (s?.aanbod === 'gratis') return { ...basis, rang: 1, afspraken: [{ rang: 1, sinds: s.gemaakt, alles: true, naam: 'het bestaande gratis aanbod van de school' }] };
  const contracten = Functies.dekking(ik.schoolId, ik.vestigingId).filter((c) => ik.rol !== 'leerling' || Functies.plaatsVan(ik.id, [c]));
  const afspraken = contracten.map((c) => ({ rang: Functies.VOLGORDE.indexOf(c.pakket), sinds: c.geactiveerd_op ?? c.gemaakt, naam: `${c.soort === 'pilot' ? 'pilot' : 'contract'} ${c.nummer}`, pakket: c.pakket_naam }));
  return { ...basis, rang: Math.max(-1, ...afspraken.map((a) => a.rang)), afspraken };
}
// Vanaf wanneer konden scholen dit onderdeel gebruiken? Een les telt pas mee vanaf de eerste publicatie.
function openbaarSinds(sleutel) {
  if (sleutel.startsWith('les:')) return rij('SELECT MIN(gemaakt) AS t FROM bibliotheekversies WHERE les_id = ?', sleutel.slice(4)).t;
  if (sleutel.startsWith('bestand:')) return rij("SELECT MIN(v.gemaakt) AS t FROM bestanden f JOIN bibliotheekversies v ON EXISTS (SELECT 1 FROM json_each(v.gegevens, '$.bestanden') x WHERE x.value = f.id) WHERE f.groep_id = ?", sleutel.slice(8)).t;
  return 0;
}
// Hoorde dit onderdeel bij het pakket toen de afspraak werd gemaakt, of toen het daarna verscheen?
// Dan blijft dat zo, zolang de afspraak loopt.
function afspraakBij(kijker, sleutel) {
  const vanaf = kijker.afspraken.length ? openbaarSinds(sleutel) : null;
  if (vanaf === null) return null;
  return kijker.afspraken.find((a) => { const toen = plek(normaalOp(sleutel, Math.max(a.sinds, vanaf))); return toen <= PAKKET + a.rang && (a.alles || toen >= PAKKET); }) ?? null;
}

// Het besluit. Hier staat de hele regel, van boven naar beneden.
function pas(kijker, { normaal, stand }, doelgroep, afspraak = () => null) {
  if (stand === 'open') return { mag: true, reden: 'open' };                                                   // iedereen, ook wie is ingelogd
  if (!kijker.in) return { mag: false, reden: 'inloggen' };
  if (doelgroep === 'docenten' && !kijker.docent) return { mag: false, reden: 'doelgroep' };                   // een docent mag wel bij leerlingmateriaal kijken
  if (stand === 'account') return { mag: true, reden: 'account' };                                             // zonder contract of leerlingplaats
  if (kijker.rang >= 0 && PAKKET + kijker.rang >= plek(normaal)) return { mag: true, reden: 'pakket' };
  const a = afspraak();
  if (a) return { mag: true, reden: 'afspraak', afspraak: a };
  return { mag: false, reden: !kijker.school ? 'school' : kijker.rang < 0 ? 'licentie' : 'pakket' };
}
function beoordeel(ik, sleutel, { moment = nu(), kijker = kijkerVan(ik) } = {}) {
  const r = regel(sleutel), s = standVan(sleutel, moment, r);
  return { ...pas(kijker, s, r.doelgroep, () => afspraakBij(kijker, sleutel)), ...s, doelgroep: r.doelgroep };
}
// Antwoorden en aanwijzingen voor de docent. Die gaan nooit mee als een les gratis is: daar hoort altijd een licentie bij.
function volledig(ik, sleutel, kijker = kijkerVan(ik)) {
  if (ik?.rol !== 'docent') return false;
  const { normaal } = standVan(sleutel), nodig = plek(normaal) < PAKKET ? 'essential' : normaal;
  return ['pakket', 'afspraak'].includes(pas(kijker, { normaal: nodig, stand: nodig }, 'docenten', () => afspraakBij(kijker, sleutel)).reden);
}


// ==================== NEE ZEGGEN ====================

// Een leerling ziet nooit iets over pakketten of betalen
function maakFout(ik, uit) {
  const zeg = (code, en, nl) => { const fout = weiger(403, code, nl, { reden: uit.reden }); fout.message = en; return fout; };
  if (uit.reden === 'inloggen') return uit.stand === 'account' ? zeg('account-nodig', 'You need a free account for this part.', 'Voor dit onderdeel heb je een gratis account nodig.') : zeg('niet-vrij', 'This part is not open to everyone at the moment. Sign in if your school uses English Hub.', 'Dit onderdeel is nu niet vrij te gebruiken. Log in als jouw school English Hub gebruikt.');
  if (uit.reden === 'doelgroep') return zeg('geen-toegang', 'This part is for teachers.', 'Dit onderdeel is voor docenten.');
  if (ik?.rol === 'leerling') return zeg('geen-toegang', 'You cannot open this part. Ask your teacher.', 'Je kunt dit onderdeel niet openen. Vraag het aan je docent.');
  if (uit.reden === 'school') return zeg('geen-toegang', 'This part is for schools that use English Hub.', 'Dit onderdeel is voor scholen die English Hub gebruiken.');
  if (uit.reden === 'licentie') return zeg('geen-toegang', 'Your school has no active licence at the moment. You can still see your earlier work.', 'Je school heeft nu geen geldige licentie. Je eerdere werk kun je nog wel bekijken.');
  const naam = Functies.PAKKETNAAM[uit.normaal];
  return zeg('geen-toegang', `This part belongs to ${naam}. Ask your school administrator.`, `Dit onderdeel hoort bij ${naam}. Vraag het aan je schoolbeheerder.`);
}
function eis(ik, sleutel) { const uit = beoordeel(ik, sleutel); if (!uit.mag) throw maakFout(ik, uit); return uit; }


// ==================== VAN EEN ADRES OF EEN OPDRACHT NAAR EEN SLEUTEL ====================

// Welk onderdeel hoort bij dit bestand van de website? "pad" is het echte pad op de schijf, met kleine letters en gewone strepen.
const PADEN = [
  [/^lessen\/([a-z0-9-]+\/[a-z0-9-]+)\.json$/, (m) => `website:grammar/${m[1]}`],
  [/^powerpoints\/([a-z0-9-]+\/[a-z0-9-]+)\.pptx$/, (m) => `website:powerpoint/${m[1]}`],
  [/^werkbladen\/([a-z0-9-]+\/[a-z0-9-]+)\/[^/]+\.pdf$/, (m) => `website:werkbladen/${m[1]}`],
  [/^teksten\/((?:uk|usa)\/[a-z0-9-]+\/[abc][12])\.json$/, (m) => `website:reading/${m[1]}`],
  [/^teksten\/((?:uk|usa)\/[a-z0-9-]+\/[a-z0-9]+)-antwoorden\.pdf$/, (m) => `website:antwoorden/${m[1]}`],
  [/^teksten\/((?:uk|usa)\/[a-z0-9-]+\/[a-z0-9]+)-[a-z]+\.pdf$/, (m) => `website:leesbladen/${m[1]}`],
  [/^schrijven\/[a-z0-9]+\/([a-z0-9]+-[a-z]+)-(?:handout|presentatie)\.(?:docx|pdf|pptx)$/, (m) => `website:schrijfbladen/${m[1]}`],
  [/^schrijven\/([a-z0-9]+)\/(?:modelbrieven|opdrachten|rubric)\.json$/, () => 'verzameling:writing'],
  [/^schrijven\/([a-z0-9]+)\/([a-z]+)(?:-dias)?\.json$/, (m) => `website:writing/${m[1]}-${m[2]}`],
  [/^luisteren\/(?!overzicht\.)[a-z0-9-]+\.(?:json|mp3|pdf)$/, () => 'verzameling:listening'],
  [/^taaldorp\/(?!overzicht\.)[a-z-]+\.json$/, () => 'verzameling:taaldorp'],
  [/^isk\/(?:lessen|docent)\/[a-z0-9-]+\.json$/, () => 'verzameling:isk'],
  [/^vocational\/(?:lessen|docent)\/[a-z0-9-]+\.json$/, () => 'verzameling:vocational'],
  [/^(?:generator\.html|js\/generator\.js)$/, () => 'tool:generator-werkblad'],
  [/^(?:generator-tekst\.html|js\/tekstgenerator\.js)$/, () => 'tool:generator-tekst'],
];
function vanPad(pad) { for (const [patroon, maak] of PADEN) { const m = pad.match(patroon); if (m) return maak(m); } return null; }
// Welk onderdeel hoort bij lesmateriaal dat een docent klaarzet, of waarmee een leerling zelf oefent?
// Een les uit de bibliotheek gaat via bibliotheek.js, want daar horen ook de versies bij.
function vanBron(bron, leerling = false) {
  if (bron.module === 'reading') return `website:reading/${bron.thema}/${bron.niveau}`;
  if (bron.module === 'grammar') return `website:grammar/${bron.les}`;
  if (bron.module === 'worksheet') return leerling ? `website:grammar/${bron.les}` : 'tool:generator-werkblad';
  if (bron.module === 'text') return leerling ? null : 'tool:generator-tekst';
  if (bron.module === 'writing-practice') return `website:writing/${bron.les}`;
  return bron.module === 'writing' ? 'verzameling:writing' : null;
}
// Een kopie van een les krijgt hetzelfde pakket als het origineel. Een gratis les wordt bij het kopiëren nooit vanzelf ook gratis.
function erf(van, naar, door) { const { normaal } = regel(van); if (plek(normaal) > PAKKET) doe('INSERT OR IGNORE INTO toegangsregels (sleutel, normaal, gewijzigd, door) VALUES (?, ?, ?, ?)', naar, normaal, nu(), door); }
const alles = () => new Map(rijen('SELECT * FROM toegangsregels').map((r) => [r.sleutel, netjes(r)]));

module.exports = { STANDEN, DOELGROEPEN, VAST, vast, PAKKET, plek, verzamelingVan, ondergrens, isDocentbestand, isAntwoord, standaard, regel, regelOp, alles, isTijdelijk, standVan, isGratis, kijkerVan, afspraakBij, pas, beoordeel, volledig, maakFout, eis, vanPad, vanBron, erf };
