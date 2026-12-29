'use strict';

// Ten Past News: waar alles staat.
//
//   privé     een map buiten de website, op Windows C:\Users\<jouw naam>\AppData\Local\EnglishHub\nieuws
//               wachtrij/<naam>.json   lessen die klaarliggen, nog zonder weeknummer
//               edities/<id>.json      één dossier per week: de les, de controles, de status en de oude versies
//               openbaar/<id>.json     een kopie van wat gepubliceerd is. Na een nieuwe installatie zetten we dat terug.
//               instel.json            de planning, of de taak aanstaat, en wie hem uitvoert: de schoolserver of een geplande taak
//               verslag.jsonl          wat er is gebeurd, regel voor regel
//   openbaar  de map nieuws van de website: overzicht.json en edities/<id>.json
//
// Schrijven gaat altijd eerst naar een tijdelijk bestand. Dat krijgt daarna in één keer de goede naam. Valt de stroom uit,
// dan staat er dus het oude of het nieuwe bestand, en nooit een half bestand.
//
// Met { droog: true } schrijven we niets. Alles wat er zou veranderen, blijft in het geheugen en staat in "zouSchrijven".

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Tijd = require('./tijd');

const { env } = process;
const PRIVE = () => env.ENGLISH_HUB_NIEUWSMAP || path.join(env.ENGLISH_HUB_DATA || path.join(env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share'), 'EnglishHub'), 'nieuws');
const OPENBAAR = env.ENGLISH_HUB_NIEUWSOPENBAAR || path.join(__dirname, '../../nieuws');   // die instelling is alleen voor de automatische tests
const ID = /^\d{4}-w(0[1-9]|[1-4]\d|5[0-3])$/, NAAM = /^[a-z0-9][a-z0-9-]{1,80}$/;
const SLOT_MINUTEN = 10;   // is een slot ouder? Dan is het programma gestopt zonder op te ruimen

function maakOpslag({ prive = PRIVE(), openbaar = OPENBAAR, droog = false, schijf = fs } = {}) {
  const geheugen = new Map(), zouSchrijven = [];
  const isId = (id) => { if (!ID.test(id)) throw new Error('Dit is geen weeknummer van een editie.'); return id; };

  function lees(pad, anders = null) {
    if (geheugen.has(pad)) return structuredClone(geheugen.get(pad));
    let tekst; try { tekst = schijf.readFileSync(pad, 'utf8'); } catch (fout) { if (fout.code === 'ENOENT') return anders; throw fout; }
    return JSON.parse(tekst);
  }
  function schrijf(pad, inhoud) {
    if (droog) { geheugen.set(pad, structuredClone(inhoud)); zouSchrijven.push(path.basename(pad)); return; }
    schijf.mkdirSync(path.dirname(pad), { recursive: true });
    const tijdelijk = `${pad}.${process.pid}.tijdelijk`, b = schijf.openSync(tijdelijk, 'w');
    try { schijf.writeSync(b, `${JSON.stringify(inhoud, null, 1)}\n`); schijf.fsyncSync(b); } finally { schijf.closeSync(b); }
    schijf.renameSync(tijdelijk, pad);
  }
  const namen = (map) => { const echt = (() => { try { return schijf.readdirSync(path.join(prive, map)).filter((n) => n.endsWith('.json')); } catch (fout) { if (fout.code === 'ENOENT') return []; throw fout; } })(), extra = [...geheugen.keys()].filter((p) => path.dirname(p) === path.join(prive, map)).map((p) => path.basename(p)); return [...new Set([...echt, ...extra])].map((n) => n.slice(0, -5)).sort(); };

  // ---------- Instellingen ----------
  const BEGIN = { aan: false, pauze: false, eigenaar: 'server', maker: 'wachtrij', bronnenOphalen: true, plan: Tijd.STANDAARD, laatsteTik: null };
  const instel = () => { const x = lees(path.join(prive, 'instel.json'), {}); return { ...BEGIN, ...x, plan: { ...Tijd.STANDAARD, ...x.plan } }; };
  const zetInstel = (nieuw) => { const x = { ...instel(), ...nieuw }; schrijf(path.join(prive, 'instel.json'), x); return x; };

  // ---------- Dossiers en de wachtrij ----------
  const dossier = (id) => lees(path.join(prive, 'edities', `${isId(id)}.json`));
  const bewaar = (d) => { schrijf(path.join(prive, 'edities', `${isId(d.id)}.json`), d); return d; };
  const dossiers = () => namen('edities').filter((n) => ID.test(n)).map(dossier).sort((a, b) => (a.id < b.id ? 1 : -1));
  // Een kapot bestand houdt de rest niet tegen. We melden het bij de kandidaten.
  const wachtrij = () => namen('wachtrij').map((naam) => { try { return { naam, inhoud: lees(path.join(prive, 'wachtrij', `${naam}.json`)) }; } catch { return { naam, inhoud: null }; } });
  const zetInWachtrij = (naam, inhoud) => { if (!NAAM.test(naam)) throw new Error('Kies een naam met kleine letters, cijfers en streepjes.'); schrijf(path.join(prive, 'wachtrij', `${naam}.json`), inhoud); };

  // ---------- Verslag ----------
  function verslag(regel) { if (droog) { zouSchrijven.push(`verslag: ${regel.wat}`); return; } schijf.mkdirSync(prive, { recursive: true }); schijf.appendFileSync(path.join(prive, 'verslag.jsonl'), `${JSON.stringify(regel)}\n`); }
  function verslagen(aantal = 30) { try { return schijf.readFileSync(path.join(prive, 'verslag.jsonl'), 'utf8').trim().split('\n').slice(-aantal).reverse().map((r) => { try { return JSON.parse(r); } catch { return null; } }).filter(Boolean); } catch { return []; } }

  // ---------- Eén tegelijk ----------
  // Een map maken kan maar één programma tegelijk. Zo kunnen twee programma's nooit samen publiceren.
  async function metSlot(werk, nu = Date.now()) {
    if (droog) return werk();
    const slot = path.join(prive, 'bezig'); schijf.mkdirSync(prive, { recursive: true });
    const pak = () => { try { schijf.mkdirSync(slot); return true; } catch (fout) { if (fout.code === 'EEXIST') return false; throw fout; } };
    if (!pak()) { let oud = false; try { oud = Date.now() - schijf.statSync(slot).mtimeMs > SLOT_MINUTEN * 60000; } catch { oud = true; } if (oud) { try { schijf.rmdirSync(slot); } catch { /* al weg */ } } if (!oud || !pak()) return { overgeslagen: 'Er is al een ander programma mee bezig.' }; }
    try { return await werk(); } finally { try { schijf.rmdirSync(slot); } catch { /* al weg */ } }
  }

  // ---------- De website ----------
  const overzichtPad = path.join(openbaar, 'overzicht.json');
  const overzicht = () => ({ actief: false, edities: [], ...lees(overzichtPad, {}) });
  const regelVan = (e) => ({ id: e.id, jaar: e.jaar, week: e.week, gepubliceerd: e.gepubliceerd, titel: e.titel, kernvraag: e.kernvraag.nl, thema: e.thema, versie: e.versie });
  // Eerst de hele les, en pas daarna de verwijzing ernaar. Bezoekers zien dus alles of niets.
  function zetOnline(e, { actief } = {}) {
    if (e.demo || !ID.test(e.id)) throw new Error('Een voorbeeldles gaat nooit online als nieuws.');
    schrijf(path.join(prive, 'openbaar', `${e.id}.json`), e); schrijf(path.join(openbaar, 'edities', `${e.id}.json`), e);
    const o = overzicht(); schrijf(overzichtPad, { actief: actief ?? o.actief, edities: [regelVan(e), ...o.edities.filter((x) => x.id !== e.id)].sort((a, b) => (a.id < b.id ? 1 : -1)) });
  }
  function haalOffline(id, reden) {
    const o = overzicht(); schrijf(overzichtPad, { ...o, edities: o.edities.filter((x) => x.id !== isId(id)) });
    const leeg = { id, status: 'ingetrokken', reden }; schrijf(path.join(openbaar, 'edities', `${id}.json`), leeg); schrijf(path.join(prive, 'openbaar', `${id}.json`), leeg);
  }
  const zetActief = (actief) => { const o = overzicht(); if (o.actief !== actief) schrijf(overzichtPad, { ...o, actief }); };
  // Na een nieuwe installatie is de map van de website leeg. Dan zetten we terug wat er al gepubliceerd was.
  function herstel() {
    let aantal = 0; const o = overzicht(), over = new Map(o.edities.map((x) => [x.id, x]));
    for (const id of namen('openbaar').filter((n) => ID.test(n))) { const e = lees(path.join(prive, 'openbaar', `${id}.json`)), er = lees(path.join(openbaar, 'edities', `${id}.json`)); if (er && (er.versie ?? 0) >= (e.versie ?? 0) && er.status === e.status && (e.status === 'ingetrokken' ? !over.has(id) : over.has(id))) continue; schrijf(path.join(openbaar, 'edities', `${id}.json`), e); if (e.status === 'ingetrokken') over.delete(id); else over.set(id, regelVan(e)); aantal += 1; }
    if (aantal) schrijf(overzichtPad, { ...o, edities: [...over.values()].sort((a, b) => (a.id < b.id ? 1 : -1)) });
    return aantal;
  }
  const online = (id) => lees(path.join(openbaar, 'edities', `${isId(id)}.json`));

  return { droog, zouSchrijven, prive, openbaar, instel, zetInstel, dossier, bewaar, dossiers, wachtrij, zetInWachtrij, verslag, verslagen, metSlot, overzicht, zetOnline, haalOffline, zetActief, herstel, online };
}

module.exports = { maakOpslag, ID, NAAM };
