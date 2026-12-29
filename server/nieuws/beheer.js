'use strict';

// Ten Past News in het beheer: vooruitkijken, een andere les kiezen, aanpassen, pauzeren, verbeteren en intrekken.
//
// Dit bestand controleert alleen wie iets mag en laat zien wat er gebeurt. Het echte werk staat in taak.js.
// Zodra de schoolserver draait, kijkt houdBij() elke minuut of er iets moet gebeuren. Dat gaat dus door als niemand de
// website bezoekt en als jouw laptop uit is, zolang de server zelf maar aanstaat.

const { nietGevonden } = require('../hulp');
const { mis, veld, schoon, toonDag } = require('../admin/basis');
const { eis } = require('../admin/rechten');
const { leg } = require('../admin/logboek');
const { voegToe } = require('../admin/handelingen');
const instellingen = require('../instellingen');
const Tijd = require('./tijd');
const { maakOpslag, ID, NAAM } = require('./opslag');
const { maakTaak } = require('./taak');
const { controleer, NIVEAUS } = require('./controle');

const RECHT = 'website';
let vast = null;
const alles = () => { if (!vast) { const opslag = maakOpslag(); vast = { opslag, taak: maakTaak({ opslag }) }; } return vast; };
const STATUS = { concept: 'Concept', gecontroleerd: 'Gecontroleerd', ingepland: 'Ingepland', gepubliceerd: 'Gepubliceerd', tegengehouden: 'Tegengehouden', ingetrokken: 'Ingetrokken' };

function dossierVan(ik, id) { eis(ik, RECHT); if (!ID.test(String(id ?? ''))) throw nietGevonden(); const d = alles().opslag.dossier(id); if (!d) throw nietGevonden(); return d; }

// ---------- Bekijken ----------
function standTekst() {
  const s = alles().taak.stand(), hier = instellingen.proef;
  return { ...s, tekst: hier && s.niveau === 'actief' ? 'Actief op deze computer. Zet je de computer of English Hub uit, dan stopt het. Voor elke maandag is een server nodig die altijd aanstaat.' : s.tekst, computer: hier };
}
function overzicht(ik) {
  eis(ik, RECHT); const { opslag, taak } = alles(), v = Tijd.volgende(Date.now(), opslag.instel().plan), gebruikt = new Set(opslag.dossiers().map((d) => d.kandidaat).filter(Boolean));
  return {
    stand: standTekst(), map: opslag.prive, edities: opslag.dossiers().slice(0, 15).map((d) => ({ id: d.id, dag: d.dag, status: d.status, naam: STATUS[d.status], titel: d.editie?.titel ?? null, thema: d.editie?.thema ?? null, reden: d.reden ?? '', versie: d.editie?.versie ?? null, bronnen: d.controles?.bronnen ?? null, handmatig: Boolean(d.handmatig) })),
    wachtrij: opslag.wachtrij().map(({ naam, inhoud }) => { if (!inhoud) return { naam, titel: naam, stand: 'fout', uitleg: 'Dit bestand is niet te lezen.' }; const { geldigVan, geldigTot, ...les } = inhoud, uit = controleer({ id: v.id, ...les }, { dag: v.dag }); return { naam, titel: les.titel, thema: les.thema, geldigVan, geldigTot, gebruikt: gebruikt.has(`wachtrij/${naam}`), stand: uit.goed ? 'goed' : uit.mens ? 'mens' : 'fout', uitleg: uit.punten.filter((p) => ['fout', 'mens'].includes(p.stand)).slice(0, 2).map((p) => p.tekst).join(' ') }; }),
    verslag: opslag.verslagen(20), taak: taak.editieVan(v.id).id,
  };
}
function toon(ik, id) {
  const d = dossierVan(ik, id), e = d.editie, doel = alles().taak.editieVan(id);
  return { id, dag: d.dag, status: d.status, naam: STATUS[d.status], reden: d.reden ?? '', handmatig: Boolean(d.handmatig), kandidaat: d.kandidaat ?? null, kandidaten: d.kandidaten ?? [], publiceren: doel.publiceren, einde: doel.einde, editie: e, controles: d.controles && { op: d.controles.op, punten: d.controles.punten, bronnen: d.controles.bronnen ?? null }, versies: (d.versies ?? []).map((v) => ({ versie: v.versie, op: v.op, titel: v.editie.titel })), geschiedenis: [...(d.geschiedenis ?? [])].reverse() };
}

// ---------- Aanpassen ----------
// Je kunt de titel, de koppen en de vier teksten zelf veranderen. Een lege regel begint een nieuw stukje.
function metTekst(editie, b) {
  if (!editie) throw mis('Er is nog geen les om aan te passen.');
  const nieuw = structuredClone(editie); nieuw.titel = veld(b.titel, 'titel', { max: 140 }); nieuw.kernvraag = { en: veld(b.kernvraagEn, 'kernvraag in het Engels', { max: 200 }), nl: veld(b.kernvraagNl, 'kernvraag in het Nederlands', { max: 200 }) }; nieuw.koppen = { ...nieuw.koppen, a: veld(b.kopA, 'kop A', { max: 140 }), b: veld(b.kopB, 'kop B', { max: 140 }) };
  for (const n of Object.keys(NIVEAUS)) nieuw.niveaus[n].alineas = veld(b[`tekst${n}`], `tekst ${n}`, { max: 2500 }).split(/\n\s*\n/).map((a) => a.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
  return nieuw;
}
const probeer = (werk) => { try { return werk(); } catch (fout) { if (fout.status) throw fout; throw mis(fout.message); } };
const samen = async (werk) => { const uit = await alles().opslag.metSlot(async () => { try { return await werk(); } catch (fout) { if (fout.status) throw fout; throw mis(fout.message); } }); if (uit?.overgeslagen) throw mis('De wekelijkse taak is net bezig. Probeer het over een minuut nog een keer.'); return uit; };
async function bewerk(ik, id, body) { const d = dossierVan(ik, id), uit = await samen(() => alles().taak.bewerk(id, metTekst(d.editie, body), ik.naam)); leg(ik, { handeling: 'nieuwsles aangepast', soort: 'nieuws', id }); return { status: uit.status, reden: uit.reden }; }
async function inWachtrij(ik, body) {
  eis(ik, RECHT); const naam = schoon(body.naam).toLowerCase(); if (!NAAM.test(naam)) throw mis('Kies een naam met kleine letters, cijfers en streepjes.');
  if (!body.les || typeof body.les !== 'object' || Array.isArray(body.les) || JSON.stringify(body.les).length > 120000) throw mis('Dit is geen lesbestand van Ten Past News.'); if (body.les.demo) throw mis('Dit is een voorbeeldles met een verzonnen bericht. Die mag niet in de wachtrij.');
  await samen(() => alles().opslag.zetInWachtrij(naam, body.les)); leg(ik, { handeling: 'nieuwsles in de wachtrij gezet', soort: 'nieuws', id: naam }); return { ok: true };
}

// ---------- Ingrijpende dingen: eerst de gevolgen zien ----------
const object = (d) => ({ soort: 'nieuws', id: d.id, naam: d.editie ? `${d.id}: ${d.editie.titel}` : d.id });
const STANDEN = {
  aan: { titel: 'Wekelijkse taak aanzetten', knop: 'Zet aan', zet: { aan: true, pauze: false }, gevolgen: ['Elke zondag kiest de server een les uit de wachtrij en kijkt die na.', 'Elke maandag om 06.00 uur gaat precies één goedgekeurde les online.', 'Is er geen goede les? Dan verschijnt er niets.'] },
  uit: { titel: 'Wekelijkse taak uitzetten', knop: 'Zet uit', zet: { aan: false }, gevolgen: ['Er verschijnt geen nieuwe editie meer.', 'Edities die online staan, blijven staan.'] },
  pauze: { titel: 'Pauzeren', knop: 'Pauzeer', zet: { pauze: true }, gevolgen: ['Er verschijnt niets tot je op “Ga verder” klikt.', 'Weken die je overslaat, halen we niet in.'] },
  verder: { titel: 'Verdergaan', knop: 'Ga verder', zet: { pauze: false }, gevolgen: ['De taak gaat verder met de editie van deze week.'] },
};
const handeling = (bouw, doe, extra = {}) => ({ wacht: true, kijk(ik, g) { return bouw(dossierVan(ik, g.id), g, ik); }, async doe(ik, g, waarom) { const uit = await samen(() => doe(g, ik.naam, waarom)); return { na: { status: uit?.status ?? null } }; }, ...extra });
voegToe({
  'nieuws-stand': { wacht: true, kijk(ik, { stand }) { eis(ik, RECHT); const s = Object.hasOwn(STANDEN, stand) && STANDEN[stand]; if (!s) throw nietGevonden(); return { titel: s.titel, knop: s.knop, gevolgen: [...s.gevolgen, ...(instellingen.proef && stand === 'aan' ? ['Dit is de testomgeving op je eigen computer. Het werkt alleen zolang English Hub hier openstaat.'] : [])], herstel: 'Ja, met dezelfde knoppen.', object: { soort: 'nieuws', id: 'taak', naam: 'Ten Past News' } }; },
    async doe(ik, { stand }) { const { opslag } = alles(), voor = opslag.instel(); await samen(() => { opslag.zetInstel(STANDEN[stand].zet); if (['uit', 'pauze'].includes(stand)) opslag.zetActief(false); }); return { voor: { aan: voor.aan, pauze: voor.pauze }, na: STANDEN[stand].zet }; } },
  'nieuws-plan': { wacht: true, kijk(ik, g) { eis(ik, RECHT); const p = leesPlan(g), fout = Tijd.keur(p), v = !fout && Tijd.volgende(Date.now(), p); return { titel: 'Dag en tijd aanpassen', knop: 'Bewaar de planning', gevolgen: fout ? [] : [`De eerstvolgende editie verschijnt op ${Tijd.toon(v.publiceren, p.tijdzone)}.`], kan: !fout, waarom: fout, reden: false, herstel: 'Ja, vul de oude tijden weer in.', object: { soort: 'nieuws', id: 'planning', naam: 'Ten Past News' } }; },
    async doe(ik, g) { const { opslag } = alles(), voor = opslag.instel().plan, na = leesPlan(g); await samen(() => opslag.zetInstel({ plan: na })); return { voor, na }; } },
  'nieuws-opnieuw': handeling((d) => ({ titel: 'Opnieuw proberen', knop: 'Probeer opnieuw', object: object(d), kan: !['gepubliceerd', 'ingetrokken'].includes(d.status) && Date.now() < alles().taak.editieVan(d.id).einde, waarom: 'Deze editie is al klaar, of de week is voorbij. We publiceren geen oude edities.', gevolgen: ['De server kiest zo nodig een les en doet alle controles opnieuw.', 'Er komt nooit een tweede editie bij voor dezelfde week.'], herstel: 'Ja. Er gaat pas iets online op het geplande moment.', reden: false }), (g, wie) => alles().taak.opnieuw(g.id, wie), { reden: false }),
  'nieuws-kiezen': handeling((d, g) => { const k = (d.kandidaten ?? []).find((x) => x.sleutel === g.kandidaat); if (!k) throw nietGevonden(); return { titel: 'Een andere les kiezen', knop: 'Kies deze les', object: object(d), kan: !['gepubliceerd', 'ingetrokken'].includes(d.status), waarom: 'Deze editie staat al online.', gevolgen: [`De editie wordt: ${k.titel}.`, ...(d.handmatig ? ['Je eigen aanpassingen aan de vorige les vervallen voor deze editie.'] : []), ...(k.goed ? [] : [`Let op: ${k.reden}`])], herstel: 'Ja, kies daarna weer de andere les.' }; }, (g, wie) => alles().taak.voorbereiden({ id: g.id, keuze: g.kandidaat, door: wie })),
  'nieuws-goedkeuren': handeling((d) => ({ titel: 'Een gevoelig onderwerp goedkeuren', knop: 'Ik heb hem gelezen, dit is goed', object: object(d), kan: Boolean(d.controles?.punten.some((p) => p.stand === 'mens')) && d.status !== 'gepubliceerd', waarom: 'Voor deze les is geen goedkeuring nodig.', gevolgen: ['Je zegt hiermee dat je de vier teksten en de bronnen zelf hebt gelezen.', 'De andere controles blijven gelden.'], herstel: 'Ja, zolang de editie nog niet online staat.' }), (g, wie) => alles().taak.keurGoed(g.id, wie)),
  'nieuws-correctie': handeling((d, g) => { probeer(() => metTekst(d.editie, g.tekst ?? {})); return { titel: 'Een fout verbeteren', knop: 'Zet de verbetering online', object: object(d), kan: d.status === 'gepubliceerd' && schoon(g.uitleg).length >= 5, waarom: 'Schrijf op wat er is verbeterd. Lezers zien die zin.', gevolgen: ['De verbeterde les komt meteen online, op hetzelfde adres.', `Boven de les staat: “${schoon(g.uitleg)}”`, `Versie ${d.editie.versie} blijft bewaard.`], herstel: 'Ja, je kunt een oude versie terugzetten.', reden: false }; }, (g, wie) => alles().taak.corrigeer(g.id, metTekst(alles().opslag.dossier(g.id).editie, g.tekst), schoon(g.uitleg), wie), { reden: false }),
  'nieuws-terugzetten': handeling((d, g) => { const v = (d.versies ?? []).find((x) => String(x.op) === String(g.versie)); if (!v) throw nietGevonden(); return { titel: 'Een eerdere versie terugzetten', knop: 'Zet terug', object: object(d), gevolgen: [`Versie ${v.versie} van ${toonDag(new Date(v.op).toISOString().slice(0, 10))} komt terug.`, d.status === 'gepubliceerd' ? 'Boven de les staat dat er iets is teruggezet.' : 'De controles worden opnieuw gedaan.'], herstel: 'Ja, de huidige versie blijft ook bewaard.' }; }, (g, wie) => alles().taak.terugzetten(g.id, g.versie, wie)),
  'nieuws-intrekken': handeling((d) => ({ titel: d.status === 'gepubliceerd' ? 'Editie intrekken' : 'Deze week overslaan', knop: d.status === 'gepubliceerd' ? 'Trek in' : 'Sla over', object: object(d), kan: d.status !== 'ingetrokken', waarom: 'Deze editie is al ingetrokken.', gevolgen: d.status === 'gepubliceerd' ? ['De les gaat meteen van de website. Wie de link heeft, leest dat hij is teruggetrokken.', 'Wat je hieronder als reden schrijft, zien bezoekers ook.'] : ['Er verschijnt deze week geen editie.'], herstel: 'Nee. Een ingetrokken editie komt niet terug.', alternatieven: d.status === 'gepubliceerd' ? ['Is het een kleine fout? Verbeter hem dan. De les blijft staan, met een zichtbare correctie.'] : [] }), (g, wie, waarom) => alles().taak.intrekken(g.id, waarom, wie)),
});
function leesPlan(g) { const oud = alles().opslag.instel().plan; return { ...oud, publiceerdag: Number(g.publiceerdag ?? oud.publiceerdag), publiceertijd: schoon(g.publiceertijd) || oud.publiceertijd, controletijd: schoon(g.controletijd) || oud.controletijd, concepttijd: schoon(g.concepttijd) || oud.concepttijd, tijdzone: schoon(g.tijdzone) || oud.tijdzone }; }

// ---------- De klok van de server ----------
function houdBij() {
  const { opslag, taak } = alles();
  try { const n = opslag.herstel(); if (n) console.log(`Ten Past News: ${n} gepubliceerde edities teruggezet.`); } catch (fout) { console.error(`Ten Past News terugzetten is niet gelukt: ${fout.message}`); }
  const kijk = () => { if (opslag.instel().eigenaar !== 'server') return; taak.tik().catch((fout) => console.error(`Ten Past News: ${fout.message}`)); };
  setTimeout(kijk, 8000).unref(); return setInterval(kijk, 60000).unref();
}

module.exports = { overzicht, toon, bewerk, inWachtrij, houdBij };
