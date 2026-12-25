'use strict';

// Beheer: de centrale bibliotheek met lessen.
//
//   werkversie   waar je nu aan schrijft. Niemand anders ziet hem.
//   versie       een gepubliceerde les. Die verandert nooit meer.
//
// Een verbetering aan een gepubliceerde les is altijd een nieuwe versie. Een leerling die al bezig is, houdt de versie
// waarmee die begon. De privélessen van docenten staan ergens anders (de tabel "lessen") en komen hier nooit vanzelf in.

const fs = require('node:fs');
const path = require('node:path');
const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nu, nietGevonden } = require('../hulp');
const { website } = require('../instellingen');
const { naarGetal } = require('../tijd');
const { mis, veld, schoon, kies, getal, dag, eisRevisie, blader, tel, toonDag, dagVan } = require('./basis');
const { mag, eis, eisEen, heeft } = require('./rechten');
const { leg } = require('./logboek');
const { voegToe } = require('./handelingen');
const Functies = require('./functies');
const Regels = require('./toegangsregels');
const Instellen = require('./instellen');
const Bestanden = require('./bestanden');

const NIVEAUS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const STATUS = { concept: 'Concept', controle: 'Ter controle', ingepland: 'Ingepland', gepubliceerd: 'Gepubliceerd', gearchiveerd: 'Gearchiveerd' };
const VORMEN = { lezen: 'Tekst met vragen', vragen: 'Alleen vragen', schrijven: 'Schrijfopdracht', bestanden: 'Presentatie, hand-out of ander bestand', pakket: 'Lespakket voor de docentenbibliotheek' };
// Een lespakket heeft een eigen plek in het beheer (server/winkel). Hier komt het alleen langs voor versies en publiceren.
const IS_PAKKET = "json_extract(b.werk, '$.vorm') = 'pakket'", Pakket = () => require('../winkel/pakket');
const VAARDIGHEDEN = ['Lezen', 'Schrijven', 'Luisteren', 'Spreken', 'Grammatica', 'Woordenschat'];
const DOELEN = ['Main idea', 'Finding information', 'Understanding details', 'Words in context', 'Reference words', 'Reading between the lines', 'Opinion and tone', 'Purpose of a text', 'Text structure', 'Grammar in a text'];
const EERSTE = ['Reading & Citizenship', 'Writing Academy', 'Listening', 'Speaking', 'Grammar', 'Vocabulary', 'Exam preparation', 'Themes', 'Presentations', 'Hand-outs', 'Worksheets', 'Tests', 'Rubrics'];
function zetEerste() { if (!rij('SELECT 1 FROM categorieen')) EERSTE.forEach((naam, i) => doe('INSERT INTO categorieen (id, naam, volgorde) VALUES (?, ?, ?)', nieuwId(), naam, i + 1)); }

const LEEG = { vorm: 'lezen', leerdoel: '', instructie: '', onderwijssoort: '', leerjaar: '', duur: null, vaardigheden: [], onderwerp: '', land: '', datum: null, bronnen: '', taal: 'en', tekst: { kop: '', genre: '', inhoud: '' }, vragen: [], punten: null, schrijf: { situatie: '', taak: '', punten: [], min: null, max: null }, model: '', docent: '', links: [], bestanden: [] };


// ==================== LEZEN WAT ER IS INGEVULD ====================

const lang = (waarde, naam, max) => veld(waarde, naam, { max, leeg: true });
function leesVraag(v, i) {
  const naam = `vraag ${i + 1}`, soort = kies(v?.soort, ['kies', 'waar', 'typ'], `soort van ${naam}`);
  const uit = { id: /^[a-z0-9-]{1,40}$/i.test(v.id ?? '') ? v.id : nieuwId(), soort, vraag: lang(v.vraag, naam, 500), uitleg: lang(v.uitleg, `uitleg van ${naam}`, 800), punten: getal(v.punten ?? 1, `Punten van ${naam}`, { min: 0, max: 20 }), doel: DOELEN.includes(v.doel) ? v.doel : 'Understanding details' };
  if (soort === 'kies') return { ...uit, opties: (Array.isArray(v.opties) ? v.opties : []).slice(0, 8).map((o, n) => lang(o, `antwoord ${n + 1} van ${naam}`, 300)), goed: Number.isInteger(v.goed) ? v.goed : null };
  if (soort === 'waar') return { ...uit, goed: [0, 1].includes(v.goed) ? v.goed : null };
  return { ...uit, goed: (Array.isArray(v.goed) ? v.goed : String(v.goed ?? '').split('\n')).map((g) => schoon(g).slice(0, 200)).filter(Boolean).slice(0, 12) };
}
function leesWerk(w = {}) {
  const lijst = (x, max) => (Array.isArray(x) ? x : []).slice(0, max);
  if (w.vorm === 'pakket') { const bestanden = [...new Set(lijst(w.bestanden, 40).map(String))].filter((id) => rij('SELECT 1 FROM bestanden WHERE id = ?', id)); return { ...LEEG, vorm: 'pakket', bestanden, pakket: Pakket().lees(w.pakket, bestanden) }; }
  return {
    vorm: kies(w.vorm ?? 'lezen', Object.keys(VORMEN), 'soort les'), leerdoel: lang(w.leerdoel, 'leerdoel', 400), instructie: lang(w.instructie, 'instructie', 1500), onderwijssoort: lang(w.onderwijssoort, 'onderwijssoort', 60), leerjaar: lang(w.leerjaar, 'leerjaar', 40),
    duur: w.duur === null || w.duur === undefined || w.duur === '' ? null : getal(w.duur, 'Tijdsduur', { min: 1, max: 600 }), vaardigheden: VAARDIGHEDEN.filter((v) => lijst(w.vaardigheden, 10).includes(v)), onderwerp: lang(w.onderwerp, 'onderwerp', 120), land: lang(w.land, 'land', 60), datum: dag(w.datum, 'datum', true),
    bronnen: lang(w.bronnen, 'bronnen', 2000), taal: kies(w.taal ?? 'en', ['en', 'nl'], 'taal van de instructie'),
    tekst: { kop: lang(w.tekst?.kop, 'kop van de tekst', 160), genre: lang(w.tekst?.genre, 'soort tekst', 60), inhoud: lang(w.tekst?.inhoud, 'tekst', 12000) }, vragen: lijst(w.vragen, 60).map(leesVraag), punten: w.punten === null || w.punten === undefined || w.punten === '' ? null : getal(w.punten, 'Puntentotaal', { min: 0, max: 1200 }),
    schrijf: { situatie: lang(w.schrijf?.situatie, 'situatie', 1500), taak: lang(w.schrijf?.taak, 'schrijftaak', 800), punten: lijst(w.schrijf?.punten, 8).map((p, i) => lang(p, `punt ${i + 1}`, 200)).filter(Boolean), min: w.schrijf?.min ? getal(w.schrijf.min, 'Minimum aantal woorden', { min: 5, max: 1000 }) : null, max: w.schrijf?.max ? getal(w.schrijf.max, 'Maximum aantal woorden', { min: 5, max: 2000 }) : null },
    model: lang(w.model, 'modelantwoord', 5000), docent: lang(w.docent, 'docentmateriaal', 5000), links: lijst(w.links, 10).map((l) => ({ naam: lang(l?.naam, 'naam van de link', 120), adres: lang(l?.adres, 'adres van de link', 300) })).filter((l) => l.naam || l.adres),
    bestanden: [...new Set(lijst(w.bestanden, 20).map(String))].filter((id) => rij('SELECT 1 FROM bestanden WHERE id = ?', id)),
  };
}


// ==================== CONTROLE VOOR PUBLICATIE ====================

const kaal = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const alineas = (tekst) => tekst.split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean);
const totaalVan = (w) => w.vragen.reduce((som, v) => som + v.punten, 0);
function keur(titel, w, lesId = null) {
  if (w.vorm === 'pakket') return { ...Pakket().keur(titel, w, lesId), lijkt: rijen(`SELECT b.id, b.titel FROM bibliotheek b WHERE ${IS_PAKKET} AND b.id <> ? AND b.status <> 'gearchiveerd'`, lesId ?? '').filter((b) => kaal(b.titel) === kaal(titel)).map((b) => ({ ...b, waarom: 'dezelfde titel' })) };
  const fout = [], let_op = [];
  if (!titel) fout.push('De titel ontbreekt.');
  if (!w.leerdoel) fout.push('Het leerdoel ontbreekt.');
  if (!w.vaardigheden.length) fout.push('Kies minstens één vaardigheid.');
  if (!w.instructie && w.vorm !== 'bestanden') fout.push('De instructie voor de leerling ontbreekt.');
  if (w.vorm === 'lezen' && !w.tekst.inhoud) fout.push('De tekst ontbreekt.');
  if (['lezen', 'vragen'].includes(w.vorm)) {
    if (!w.vragen.length) fout.push('Er zijn nog geen vragen.');
    const gezien = new Map();
    w.vragen.forEach((v, i) => {
      const n = `Vraag ${i + 1}`;
      if (!v.vraag) fout.push(`${n}: de vraag is leeg.`);
      if (v.soort === 'kies') {
        if (v.opties.length < 2) fout.push(`${n}: geef minstens twee antwoorden om uit te kiezen.`);
        if (v.opties.some((o) => !o)) fout.push(`${n}: een van de antwoorden is leeg.`);
        if (new Set(v.opties.map(kaal)).size < v.opties.length) fout.push(`${n}: twee antwoorden zijn hetzelfde.`);
        if (v.goed === null || v.goed < 0 || v.goed >= v.opties.length) fout.push(`${n}: het goede antwoord is niet aangewezen.`);
      }
      if (v.soort === 'waar' && v.goed === null) fout.push(`${n}: kies of dit waar of niet waar is.`);
      if (v.soort === 'typ' && !v.goed.length) fout.push(`${n}: er staat geen goed antwoord bij.`);
      if (v.punten < 1) fout.push(`${n}: een vraag is minstens 1 punt waard.`);
      if (!v.uitleg) let_op.push(`${n}: er is nog geen uitleg bij het antwoord.`);
      const k = kaal(v.vraag);
      if (k && gezien.has(k)) fout.push(`${n} is dezelfde vraag als vraag ${gezien.get(k)}.`);
      gezien.set(k, i + 1);
    });
    if (w.punten !== null && w.punten !== totaalVan(w)) fout.push(`Het puntentotaal klopt niet. Er staat ${w.punten}, maar de vragen zijn samen ${totaalVan(w)} punten.`);
  }
  if (w.vorm === 'schrijven') {
    if (!w.schrijf.situatie || !w.schrijf.taak) fout.push('Vul de situatie en de schrijftaak in.');
    if (w.schrijf.min && w.schrijf.max && w.schrijf.min > w.schrijf.max) fout.push('Het minimum aantal woorden is hoger dan het maximum.');
    if (!w.model) fout.push('Het modelantwoord ontbreekt.');
  }
  if (w.vorm === 'bestanden' && !w.bestanden.length) fout.push('Kies minstens één bestand.');
  for (const l of w.links) {
    if (/^https:\/\//.test(l.adres)) { try { new URL(l.adres); let_op.push(`De link “${l.naam || l.adres}” gaat naar een andere website. Open hem zelf een keer: de server controleert dat niet.`); } catch { fout.push(`De link “${l.naam}” klopt niet.`); } } else {
      const pad = path.join(website, l.adres.split(/[?#]/)[0]);
      if (!/^[a-z0-9/_-]+\.(html|pdf|pptx|docx)([?#].*)?$/i.test(l.adres) || !pad.startsWith(website + path.sep) || !fs.existsSync(pad)) fout.push(`De link “${l.naam || l.adres}” verwijst naar een pagina die niet bestaat.`);
    }
  }
  for (const id of w.bestanden) {
    const b = rij('SELECT naam, afdruk, gearchiveerd_op FROM bestanden WHERE id = ?', id);
    if (!b || !Bestanden.lees(b.afdruk)) fout.push(`Het bestand ${b?.naam ?? id} ontbreekt op de server.`); else if (b.gearchiveerd_op) let_op.push(`Het bestand ${b.naam} staat in het archief.`);
  }
  if (!w.bronnen && w.vorm === 'lezen') let_op.push('Er staan geen bronnen bij. Gaat de tekst over echte feiten? Noteer dan waar je ze hebt gecontroleerd.');
  return { fout, let_op, lijkt: lijktOp(titel, w, lesId) };
}
// Lessen die veel op deze lijken. Jij beslist of het echt een dubbele is.
const drietallen = (t) => { const w = kaal(t).split(' '); return new Set(w.slice(0, 600).map((_, i) => w.slice(i, i + 3).join(' ')).filter((x) => x.split(' ').length === 3)); };
const inhoudVan = (w) => [w.tekst.inhoud, ...w.vragen.map((v) => v.vraag), w.schrijf.situatie, w.schrijf.taak].join(' ');
function lijktOp(titel, w, lesId) {
  const mijn = drietallen(inhoudVan(w)), uit = [];
  for (const b of rijen(`SELECT b.id, b.titel, b.werk FROM bibliotheek b WHERE b.id <> ? AND NOT ${IS_PAKKET}`, lesId ?? '')) {
    const ander = drietallen(inhoudVan(JSON.parse(b.werk))), samenN = [...mijn].filter((x) => ander.has(x)).length, deel = mijn.size ? samenN / Math.min(mijn.size, ander.size || 1) : 0;
    if (kaal(b.titel) === kaal(titel) || deel > 0.4) uit.push({ id: b.id, titel: b.titel, waarom: deel > 0.4 ? `${Math.round(Math.min(1, deel) * 100)}% van de tekst is gelijk` : 'dezelfde titel' });
  }
  for (const t of websitelessen().filter((x) => kaal(x.titel) === kaal(titel))) uit.push({ id: null, titel: t.titel, waarom: `er staat al een les met deze titel op de website (${t.niveau})` });
  return uit.slice(0, 6);
}


// ==================== DE LESSEN DIE AL OP DE WEBSITE STAAN ====================
// Die staan in bestanden van de website. Je kunt ze hier vinden en bekijken. Van een leesles kun je een bewerkbare kopie maken.

let website_lijst;
function websitelessen() {
  if (website_lijst) return website_lijst;
  const lees = (pad) => JSON.parse(fs.readFileSync(path.join(website, pad), 'utf8')), uit = [];
  for (const t of lees('teksten/overzicht.json').themas) for (const [n, l] of Object.entries(t.lessen ?? {})) uit.push({ sleutel: `reading/${t.land}/${t.id}/${n}`, soort: 'Lezen', titel: l.titel, extra: t.titel, niveau: n.toUpperCase(), adres: `leesles.html?thema=${t.land}/${t.id}&niveau=${n}`, kopie: true });
  for (const n of lees('lessen/overzicht.json')) for (const g of n.groepen) for (const l of g.lessen) uit.push({ sleutel: `grammar/${n.map}/${l.id}`, soort: 'Grammatica', titel: l.titel, extra: l.nl, niveau: n.naam, adres: `les.html?les=${n.map}/${l.id}`, kopie: false });
  for (const n of lees('schrijven/overzicht.json').niveaus) for (const m of n.modules ?? []) uit.push({ sleutel: `writing/${m.id}`, soort: 'Schrijven', titel: m.titel, extra: m.nl, niveau: n.naam, adres: `schrijfles.html?les=${m.id}`, kopie: false });
  return (website_lijst = uit);
}
function websitelijst(ik, vraag) {
  eisEen(ik, ['redactie', 'publicatie']);
  const zoek = kaal(String(vraag.zoek ?? ''));
  const alle = websitelessen().filter((l) => (!zoek || kaal(`${l.titel} ${l.extra}`).includes(zoek)) && (!vraag.soort || l.soort === vraag.soort) && (!vraag.niveau || l.niveau === vraag.niveau));
  const blad = Math.min(Math.max(Number(vraag.blad) || 1, 1), Math.max(1, Math.ceil(alle.length / 25)));
  return { rijen: alle.slice((blad - 1) * 25, blad * 25), totaal: alle.length, blad, per: 25 };
}
// Van een les in de vorm van js/leesles.js naar de vorm van de bibliotheek. Alleen de hoofdtekst met gewone vragen gaat mee.
function vanLeesles(les, extra = {}) {
  const goed = Object.fromEntries(Object.entries(require('../materiaal').LEESDOEL).map(([k, [naam]]) => [k, naam])), vragen = [];
  for (const deel of les.delen) if (deel.tekst === 'main') for (const v of deel.vragen) {
    const uitleg = Array.isArray(v.uitleg) ? v.uitleg[v.goed] ?? '' : v.uitleg ?? '';
    if (deel.soort === 'kies') vragen.push({ soort: 'kies', vraag: v.vraag, opties: v.opties, goed: v.goed, uitleg, punten: deel.punt, doel: goed[v.kan] });
    if (deel.soort === 'waar') vragen.push({ soort: 'waar', vraag: v.vraag, goed: v.goed, uitleg, punten: deel.punt, doel: goed[v.kan] });
    if (deel.soort === 'typ') vragen.push({ soort: 'typ', vraag: v.vraag, goed: v.goed, uitleg, punten: deel.punt, doel: goed[v.kan] });
  }
  return leesWerk({ ...LEEG, vorm: 'lezen', leerdoel: `I can understand a text about ${extra.onderwerp || les.titel}.`, instructie: 'Read the text first. Then answer the questions.', vaardigheden: ['Lezen'], tekst: { kop: les.teksten.main.kop, genre: les.teksten.main.genre, inhoud: les.teksten.main.alineas.map((a) => (typeof a === 'string' ? a : a.t ?? '')).join('\n\n') }, vragen, ...extra });
}
function kopieVanWebsite(ik, { sleutel, categorie }) {
  eisEen(ik, ['redactie', 'publicatie']);
  const [module, land, thema, niveau] = String(sleutel).split('/'), gevonden = module === 'reading' && websitelessen().find((l) => l.sleutel === sleutel);
  if (!gevonden) throw mis('Van dit soort les kan nog geen bewerkbare kopie worden gemaakt.');
  const les = JSON.parse(fs.readFileSync(path.join(website, `teksten/${land}/${thema}/${niveau}.json`), 'utf8'));
  return zetNieuw(ik, { titel: `${les.titel} (kopie)`, categorie: categorie || eersteCategorie('Reading & Citizenship'), niveau: gevonden.niveau, werk: vanLeesles(les, { onderwerp: gevonden.extra, land: land.toUpperCase() }), herkomst: `kopie van de websiteles ${gevonden.titel}` });
}


// ==================== LIJST EN BEWERKEN ====================

const eersteCategorie = (naam) => (rij('SELECT id FROM categorieen WHERE naam = ?', naam) ?? rij('SELECT id FROM categorieen WHERE uit = 0 ORDER BY volgorde')).id;
const magBewerken = (ik, b) => mag(ik, 'publicatie') || (mag(ik, 'redactie') && [b.toegewezen_aan, b.gemaakt_door].includes(ik.id));
function haal(ik, id) { const b = rij('SELECT * FROM bibliotheek WHERE id = ?', String(id ?? '')); if (!b || !magBewerken(ik, b)) throw nietGevonden(); return b; }
const versieRij = (id) => (id ? rij('SELECT * FROM bibliotheekversies WHERE id = ?', id) : null);
// In oude versies stond de naam van het licentiepakket nog bij de les zelf. Dat staat nu in de toegangsregels, dus we tellen het
// niet als verschil. De gegevens van een lespakket voor de docentenbibliotheek heten ook "pakket". Die horen er juist wel bij.
const zonderPakket = ({ pakket, gratis: _g, ...werk }) => (pakket && typeof pakket === 'object' ? { ...werk, pakket } : werk);
const isVeranderd = (b) => { const v = versieRij(b.versie_id); return Boolean(v) && JSON.stringify(zonderPakket(JSON.parse(v.gegevens))) !== alsVersie(b); };
const alsVersie = (b) => JSON.stringify({ titel: b.titel, niveau: b.niveau, ...zonderPakket(JSON.parse(b.werk)) });

function lijst(ik, vraag) {
  eisEen(ik, ['redactie', 'publicatie']);
  const waar = [`${vraag.pakketten ? '' : 'NOT '}${IS_PAKKET}`], waarden = [], filter = (sql, ...w) => { waar.push(sql); waarden.push(...w); };
  if (!mag(ik, 'publicatie')) filter('(b.toegewezen_aan = ? OR b.gemaakt_door = ?)', ik.id, ik.id);
  if (Object.hasOwn(STATUS, vraag.status ?? '')) filter('b.status = ?', vraag.status); else if (vraag.status !== 'alle') filter("b.status <> 'gearchiveerd'");
  if (vraag.categorie) filter('b.categorie_id = ?', vraag.categorie);
  if (vraag.niveau) filter('b.niveau = ?', vraag.niveau);
  if (Object.hasOwn(Regels.STANDEN, vraag.toegang ?? '')) filter("COALESCE((SELECT normaal FROM toegangsregels t WHERE t.sleutel = 'les:' || b.id), 'essential') = ?", vraag.toegang);
  const uit = blader(vraag, { kies: 'b.*, c.naam AS categorie, u.name AS voor, v.nummer AS versie', van: 'bibliotheek b JOIN categorieen c ON c.id = b.categorie_id LEFT JOIN user u ON u.id = b.toegewezen_aan LEFT JOIN bibliotheekversies v ON v.id = b.versie_id', waar, waarden, zoekIn: ['b.titel', "json_extract(b.werk, '$.onderwerp')", 'b.id'], sorteer: { titel: 'b.titel COLLATE NOCASE', gewijzigd: 'b.gewijzigd', niveau: 'b.niveau', volgorde: 'b.volgorde' }, standaard: 'gewijzigd af' });
  return { ...uit, rijen: uit.rijen.map((b) => { const w = JSON.parse(b.werk); return { id: b.id, titel: b.titel, categorie: b.categorie, niveau: b.niveau, vorm: VORMEN[w.vorm], toegang: Regels.standVan(`les:${b.id}`), status: b.status, versie: b.versie, veranderd: isVeranderd(b), gepland: b.gepland_op, voor: b.voor, gewijzigd: b.gewijzigd, volgorde: b.volgorde }; }) };
}
const keuzes = (ik) => ({ categorieen: categorieen(), niveaus: NIVEAUS, vormen: Object.entries(VORMEN).filter(([v]) => v !== 'pakket'), vaardigheden: VAARDIGHEDEN, doelen: DOELEN, toegang: Object.entries(Regels.STANDEN), redacteuren: rijen("SELECT DISTINCT u.id, u.name AS naam FROM medewerkers m JOIN user u ON u.id = m.gebruiker_id LEFT JOIN medewerker_rechten r ON r.gebruiker_id = u.id WHERE m.actief = 1 AND (m.eigenaar = 1 OR r.recht IN ('redactie', 'publicatie')) ORDER BY u.name"), magPubliceren: mag(ik, 'publicatie') });
function bekijk(ik, id) {
  const b = haal(ik, id), werk = { ...LEEG, ...JSON.parse(b.werk) };
  return {
    id: b.id, titel: b.titel, categorieId: b.categorie_id, niveau: b.niveau, status: b.status, revisie: b.revisie, volgorde: b.volgorde, gepland: b.gepland_op, toegewezen: b.toegewezen_aan, herkomst: b.herkomst, werk, veranderd: isVeranderd(b), keur: keur(b.titel, werk, b.id), puntenSom: totaalVan(werk),
    versies: rijen('SELECT v.id, v.nummer, v.notitie, v.gemaakt, u.name AS door FROM bibliotheekversies v LEFT JOIN user u ON u.id = v.gemaakt_door WHERE v.les_id = ? ORDER BY v.nummer DESC', b.id).map((v) => ({ ...v, nu: v.id === b.versie_id, gebruik: gebruikVan(v.id) })),
    bestanden: werk.bestanden.map((x) => rij('SELECT id, naam, soort, doelgroep, versie, groep_id AS groep FROM bestanden WHERE id = ?', x)).map((x) => ({ ...x, nieuwer: rij('SELECT id FROM bestanden WHERE groep_id = ? AND versie > ? ORDER BY versie DESC', x.groep, x.versie)?.id ?? null })), klassen: geraakt(b), keuzes: keuzes(ik), toegang: Regels.standVan(`les:${b.id}`),
  };
}
function zetNieuw(ik, { titel, categorie, niveau, werk, herkomst = '', status = 'concept' }) {
  const id = nieuwId();
  if (!rij('SELECT 1 FROM categorieen WHERE id = ?', categorie)) throw nietGevonden();
  samen(() => { doe('INSERT INTO bibliotheek (id, titel, categorie_id, niveau, status, werk, herkomst, gemaakt, gemaakt_door, gewijzigd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, titel.slice(0, 140), categorie, niveau, status, JSON.stringify(werk), herkomst, nu(), ik.id, nu()); leg(ik, { handeling: 'les in de bibliotheek gemaakt', soort: 'les', id, na: { titel, status } }); });
  return { id };
}
function maak(ik, body) {
  eisEen(ik, ['redactie', 'publicatie']);
  return zetNieuw(ik, { titel: veld(body.titel, 'titel', { max: 140 }), categorie: String(body.categorie ?? ''), niveau: kies(body.niveau, NIVEAUS, 'niveau'), werk: leesWerk({ ...LEEG, vorm: body.vorm ?? 'lezen' }) });
}
function bewaar(ik, id, body) {
  const oud = haal(ik, id);
  eisRevisie(oud, body.revisie);
  if (oud.status === 'gearchiveerd') throw mis('Deze les staat in het archief. Haal hem eerst terug.');
  const titel = veld(body.titel, 'titel', { max: 140 }), niveau = kies(body.niveau, NIVEAUS, 'niveau'), werk = leesWerk(body.werk);
  if (!rij('SELECT 1 FROM categorieen WHERE id = ?', String(body.categorie ?? ''))) throw nietGevonden();
  const wie = mag(ik, 'publicatie') ? body.toegewezen || null : oud.toegewezen_aan;
  if (wie && !rij('SELECT 1 FROM medewerkers WHERE gebruiker_id = ? AND actief = 1', String(wie))) throw nietGevonden();
  samen(() => {
    doe('UPDATE bibliotheek SET titel = ?, categorie_id = ?, niveau = ?, werk = ?, toegewezen_aan = ?, volgorde = ?, gewijzigd = ?, revisie = revisie + 1 WHERE id = ?', titel, body.categorie, niveau, JSON.stringify(werk), wie, getal(body.volgorde ?? 0, 'Volgorde', { min: 0, max: 9999 }), nu(), oud.id);
    if (oud.status === 'ingepland') doe("UPDATE bibliotheek SET status = 'controle', gepland_op = NULL WHERE id = ?", oud.id);   // wat je hebt gecontroleerd is veranderd, dus opnieuw kijken
    leg(ik, { handeling: 'werkversie van les bewaard', soort: 'les', id: oud.id });
  });
  return { revisie: oud.revisie + 1, keur: keur(titel, werk, oud.id), puntenSom: totaalVan(werk), ...(oud.status === 'ingepland' && { status: 'controle' }) };
}
function kopieer(ik, id) { const b = haal(ik, id), uit = zetNieuw(ik, { titel: `${b.titel} (kopie)`, categorie: b.categorie_id, niveau: b.niveau, werk: JSON.parse(b.werk), herkomst: `kopie van ${b.titel}` }); Regels.erf(`les:${b.id}`, `les:${uit.id}`, ik.id); return uit; }
// Een redacteur die niet mag publiceren, zet de les klaar voor controle
function terControle(ik, id, { terug = false }) {
  const b = haal(ik, id);
  if (!['concept', 'controle'].includes(b.status)) throw mis('Deze les is al gepubliceerd of ingepland.');
  samen(() => { doe('UPDATE bibliotheek SET status = ?, gewijzigd = ?, revisie = revisie + 1 WHERE id = ?', terug ? 'concept' : 'controle', nu(), b.id); leg(ik, { handeling: terug ? 'les teruggezet naar concept' : 'les ter controle aangeboden', soort: 'les', id: b.id }); });
  return { ok: true };
}


// ==================== PUBLICEREN EN VERSIES ====================

function maakVersie(b, wie, notitie, gegevens = alsVersie(b)) {
  const vorige = rij('SELECT * FROM bibliotheekversies WHERE les_id = ? ORDER BY nummer DESC', b.id), id = nieuwId();
  doe('INSERT INTO bibliotheekversies (id, les_id, nummer, gegevens, notitie, gemaakt, gemaakt_door) VALUES (?, ?, ?, ?, ?, ?, ?)', id, b.id, (vorige?.nummer ?? 0) + 1, gegevens, notitie, nu(), wie);
  doe("UPDATE bibliotheek SET versie_id = ?, status = 'gepubliceerd', gepland_op = NULL, gewijzigd = ?, revisie = revisie + 1 WHERE id = ?", id, nu(), b.id);
  if (isPakket(b.id)) require('../winkel/catalogus').naPublicatie(b.id);
  return { id, nummer: (vorige?.nummer ?? 0) + 1 };
}
// Hoe vaak is deze versie klaargezet, en hoeveel leerlingen zijn ermee bezig?
function gebruikVan(versieId) {
  const m = rijen("SELECT id FROM materiaal WHERE module = 'library' AND json_extract(bron, '$.versie') = ?", versieId).map((x) => x.id), ids = JSON.stringify(m);
  return { klassen: rij('SELECT COUNT(DISTINCT u.klas_id) AS n FROM onderdelen o JOIN varianten v ON v.id = o.variant_id JOIN uitgaven u ON u.id = v.uitgave_id WHERE u.ingetrokken_op IS NULL AND o.materiaal_id IN (SELECT value FROM json_each(?))', ids).n, bezig: rij("SELECT COUNT(*) AS n FROM pogingen WHERE status = 'bezig' AND materiaal_id IN (SELECT value FROM json_each(?))", ids).n };
}
// Klassen waar een oudere versie van deze les klaarstaat. Alleen aantallen, geen namen of werk van leerlingen.
function geraakt(b) {
  if (!b.versie_id) return [];
  return rijen(`SELECT o.id AS onderdeel, u.id AS uitgave, k.naam AS klas, s.naam AS school, x.nummer AS versie, (SELECT COUNT(*) FROM klasleden l WHERE l.klas_id = k.id AND l.status = 'lid') AS leden,
      (SELECT COUNT(DISTINCT p.leerling_id) FROM pogingen p WHERE p.onderdeel_id = o.id AND p.status = 'bezig') AS bezig, (SELECT COUNT(DISTINCT p.leerling_id) FROM pogingen p WHERE p.onderdeel_id = o.id) AS begonnen
    FROM onderdelen o JOIN varianten v ON v.id = o.variant_id JOIN uitgaven u ON u.id = v.uitgave_id JOIN klassen k ON k.id = u.klas_id JOIN scholen s ON s.id = k.school_id JOIN materiaal m ON m.id = o.materiaal_id JOIN bibliotheekversies x ON x.id = json_extract(m.bron, '$.versie')
    WHERE m.module = 'library' AND x.les_id = ? AND x.id <> ? AND u.ingetrokken_op IS NULL AND k.gearchiveerd_op IS NULL ORDER BY s.naam, k.naam`, b.id, b.versie_id);
}
const lesactie = (titel, knop, kijken, uitvoer) => ({
  kijk(ik, gegevens) { eis(ik, 'publicatie'); const b = haal(ik, gegevens.les); return { titel, knop, object: { soort: 'les', id: b.id, naam: b.titel }, ...kijken(b, ik, gegevens), ...(isPakket(b.id) && require('../winkel/materiaal').gevolgen(titel, b, gegevens)) }; },
  doe(ik, gegevens, reden) { return uitvoer(rij('SELECT * FROM bibliotheek WHERE id = ?', gegevens.les), ik, gegevens, reden); },
});
// Publiceren en toegang zijn twee dingen. Daarom staat er bij het publiceren altijd bij wie de les straks kan openen.
function wieZietDit(id) {
  if (isPakket(id)) return require('../winkel/catalogus').wieZietDit(id);
  const { stand, tot } = Regels.standVan(`les:${id}`), eind = tot ? ' Dat is een tijdelijke actie.' : '';
  return stand === 'open' ? `Let op: deze les staat op “Gratis zonder account”. Iedereen op internet kan hem straks openen.${eind}` : stand === 'account' ? `Deze les staat op “Gratis met account”. Iedereen met een account kan hem straks openen.${eind}` : `Docenten met het goede pakket kunnen deze les kiezen in de centrale bibliotheek (${Regels.STANDEN[stand].toLowerCase().replace(/essential|professional|premium/, (p) => Functies.PAKKETNAAM[p])}).`;
}
const planTijd = (wanneer) => { const t = wanneer ? naarGetal(String(wanneer), Instellen.lees('algemeen').tijdzone) : null; if (wanneer && (!t || t <= nu())) throw mis('Kies een moment in de toekomst.'); return t; };
voegToe({
  'les-publiceren': lesactie('Les publiceren', 'Publiceer', (b, ik, { wanneer }) => {
    const k = keur(b.titel, JSON.parse(b.werk), b.id), later = planTijd(wanneer), oud = versieRij(b.versie_id), g = geraakt({ ...b, versie_id: 'nieuw' });
    return { titel: later ? 'Les inplannen' : oud ? 'Nieuwe versie publiceren' : 'Les publiceren', knop: later ? 'Plan in' : 'Publiceer', gevolgen: [later ? `De les verschijnt vanzelf op ${new Date(later).toLocaleString('nl-NL', { dateStyle: 'long', timeStyle: 'short', timeZone: Instellen.lees('algemeen').tijdzone })}. Tot dan verandert er niets.` : wieZietDit(b.id), ...(oud ? [`Dit wordt versie ${oud.nummer + 1}. Versie ${oud.nummer} blijft bewaard.`, g.length ? `Deze les staat klaar in ${tel(new Set(g.map((x) => x.uitgave)).size, 'klas', 'klassen')}. Daar verandert niets: leerlingen gaan verder in hun eigen versie.` : 'Deze les staat nu in geen enkele klas klaar.'] : []), ...k.let_op.map((x) => `Let op: ${x}`), ...k.lijkt.map((x) => `Lijkt op “${x.titel}”: ${x.waarom}. Controleer of dit geen dubbele les is.`)],
      aantallen: [['Fouten', k.fout.length], ['Aandachtspunten', k.let_op.length + k.lijkt.length]], herstel: 'Ja. Je kunt de les terugtrekken, of een eerdere versie opnieuw publiceren.', reden: Boolean(oud), kan: !k.fout.length && b.status !== 'gearchiveerd' && (!oud || isVeranderd(b)), waarom: k.fout.length ? `Los eerst dit op: ${k.fout.join(' ')}` : b.status === 'gearchiveerd' ? 'Deze les staat in het archief.' : 'Er is niets veranderd sinds de laatste versie.' };
  }, (b, ik, { wanneer }, reden) => { const later = planTijd(wanneer); if (later) { doe("UPDATE bibliotheek SET status = 'ingepland', gepland_op = ?, eerder = ?, revisie = revisie + 1 WHERE id = ?", later, reden, b.id); return { na: { status: 'ingepland' } }; } const v = maakVersie(b, ik.id, reden); return { voor: { versie: versieRij(b.versie_id)?.nummer ?? null }, na: { versie: v.nummer }, uit: { ok: true, versie: v.nummer } }; }),
  'les-terugtrekken': lesactie('Les terugtrekken', 'Trek terug', (b) => { const g = geraakt({ ...b, versie_id: 'nieuw' }); return { gevolgen: ['Docenten kunnen deze les niet meer kiezen.', g.length ? `In ${tel(new Set(g.map((x) => x.uitgave)).size, 'klas staat hij al klaar. Daar blijft hij', 'klassen staat hij al klaar. Daar blijft hij')} gewoon werken.` : 'De les staat in geen enkele klas klaar.'], herstel: 'Ja, je kunt hem opnieuw publiceren.', kan: ['gepubliceerd', 'ingepland'].includes(b.status), waarom: 'Deze les is niet gepubliceerd.' }; },
    (b) => { doe("UPDATE bibliotheek SET status = 'concept', versie_id = NULL, gepland_op = NULL, revisie = revisie + 1 WHERE id = ?", b.id); return { voor: { status: b.status }, na: { status: 'concept' } }; }),
  'les-archiveren': lesactie('Les archiveren', 'Zet in het archief', (b) => ({ gevolgen: ['De les verdwijnt uit de bibliotheek. Alle versies blijven bewaard.', 'Klassen waar de les al klaarstaat, merken er niets van.'], herstel: 'Ja. Kies “Herstellen” in het archief.', kan: b.status !== 'gearchiveerd', waarom: 'Deze les staat al in het archief.' }), (b) => { doe("UPDATE bibliotheek SET status = 'gearchiveerd', eerder = ?, versie_id = NULL, gepland_op = NULL, revisie = revisie + 1 WHERE id = ?", b.status, b.id); return { voor: { status: b.status }, na: { status: 'gearchiveerd' } }; }),
  'les-herstellen': lesactie('Les uit het archief halen', 'Herstel', (b) => ({ gevolgen: ['De les komt terug als concept. Hij is dus nog niet zichtbaar voor docenten.'], herstel: 'Ja.', kan: b.status === 'gearchiveerd', waarom: 'Deze les staat niet in het archief.' }), (b) => { doe("UPDATE bibliotheek SET status = 'concept', revisie = revisie + 1 WHERE id = ?", b.id); return { na: { status: 'concept' } }; }),
  // Een oude versie terugzetten maakt een nieuwe versie met dezelfde inhoud. De historie blijft dus kloppen.
  'versie-herstellen': lesactie('Eerdere versie terugzetten', 'Publiceer deze versie opnieuw', (b, ik, { versie }) => { const v = rij('SELECT * FROM bibliotheekversies WHERE id = ? AND les_id = ?', String(versie ?? ''), b.id); if (!v) throw nietGevonden(); const hoogste = rij('SELECT MAX(nummer) AS n FROM bibliotheekversies WHERE les_id = ?', b.id).n; return { gevolgen: [`De inhoud van versie ${v.nummer} wordt opnieuw gepubliceerd, als versie ${hoogste + 1}.`, 'Je werkversie krijgt dezelfde inhoud. Wat daar nog niet was gepubliceerd, gaat verloren.', 'Leerlingen die al bezig zijn, houden hun eigen versie.'], herstel: `Ja. Versie ${hoogste} blijft bewaard.`, kan: v.id !== b.versie_id && b.status !== 'gearchiveerd', waarom: 'Dit is de versie die nu gepubliceerd is.' }; },
    (b, ik, { versie }, reden) => { const v = versieRij(versie), { titel, niveau, ...werk } = JSON.parse(v.gegevens); doe('UPDATE bibliotheek SET titel = ?, niveau = ?, werk = ? WHERE id = ?', titel, niveau, JSON.stringify(werk), b.id); const n = maakVersie(b, ik.id, `Terug naar versie ${v.nummer}. ${reden}`, v.gegevens); return { na: { versie: n.nummer, inhoudVan: v.nummer } }; }),
  // Een noodzakelijke correctie: wie nog niet begonnen is, krijgt de nieuwe versie. Wie bezig of klaar is, houdt de oude.
  'correctie-doorvoeren': lesactie('Correctie doorvoeren in klassen', 'Voer de correctie door', (b, ik, { onderdelen = [] }) => { const g = geraakt(b).filter((x) => onderdelen.includes(x.onderdeel)), som = (naam) => g.reduce((n, x) => n + x[naam], 0); return { gevolgen: [...g.map((x) => `${x.school}, ${x.klas}: ${x.leden - x.begonnen} van ${x.leden} leerlingen krijgen de nieuwe versie.`), `${tel(som('begonnen'), 'leerling is', 'leerlingen zijn')} al begonnen. Die houden hun eigen versie, met hun antwoorden en feedback.`], aantallen: [['Klassen', g.length], ['Al begonnen', som('begonnen')], ['Krijgt de nieuwe versie', som('leden') - som('begonnen')]], herstel: 'Je kunt de oude versie op dezelfde manier terugzetten.', kan: g.length > 0, waarom: 'Kies minstens één klas met een oudere versie.' }; },
    (b, ik, { onderdelen }) => { const id = require('../materiaal').bewaar({ module: 'library', versie: b.versie_id }); const g = geraakt(b).filter((x) => onderdelen.includes(x.onderdeel)); for (const x of g) { doe('UPDATE onderdelen SET materiaal_id = ? WHERE id = ?', id, x.onderdeel); geefMee(x.uitgave, b.versie_id); } return { na: { klassen: g.length, versie: versieRij(b.versie_id).nummer } }; }),
});
// Ingeplande lessen verschijnen vanzelf. Klopt er intussen iets niet meer? Dan gaat de les terug naar "Ter controle".
function werkBij() {
  for (const b of rijen("SELECT * FROM bibliotheek WHERE status = 'ingepland' AND gepland_op <= ?", nu())) samen(() => {
    const k = keur(b.titel, JSON.parse(b.werk), b.id);
    if (k.fout.length) { doe("UPDATE bibliotheek SET status = 'controle', gepland_op = NULL, revisie = revisie + 1 WHERE id = ?", b.id); doe("INSERT INTO taken (id, soort, status, melding, gemaakt, klaar_op) VALUES (?, 'les publiceren', 'mislukt', ?, ?, ?)", nieuwId(), `“${b.titel}” is niet gepubliceerd: ${k.fout[0]}`, nu(), nu()); } else maakVersie(b, b.gemaakt_door, b.eerder ?? 'Ingeplande publicatie');
    leg(null, { handeling: 'ingeplande les publiceren', soort: 'les', id: b.id, resultaat: k.fout.length ? 'mislukt' : 'gelukt' });
  });
}

const NAMEN = { titel: 'Titel', niveau: 'Niveau', vorm: 'Soort les', leerdoel: 'Leerdoel', instructie: 'Instructie', onderwijssoort: 'Onderwijssoort', leerjaar: 'Leerjaar', duur: 'Tijdsduur', vaardigheden: 'Vaardigheden', onderwerp: 'Onderwerp', land: 'Land', datum: 'Datum', bronnen: 'Bronnen', taal: 'Taal', tekst: 'Tekst', punten: 'Puntentotaal', schrijf: 'Schrijfopdracht', model: 'Modelantwoord', docent: 'Docentmateriaal', links: 'Links' };
function vergelijk(ik, id, vanId, naarId) {
  const b = haal(ik, id), pak = (x) => { if (x === 'werk') return JSON.parse(alsVersie(b)); const v = rij('SELECT gegevens FROM bibliotheekversies WHERE id = ? AND les_id = ?', String(x ?? ''), b.id); if (!v) throw nietGevonden(); return JSON.parse(v.gegevens); };
  const oud = pak(vanId), nieuw = pak(naarId), uit = [], toon = (w) => (w === null || w === undefined ? '' : typeof w === 'string' ? w : w === true ? 'ja' : w === false ? 'nee' : Array.isArray(w) ? w.map(toon).join(', ') : Object.values(w).map(toon).filter(Boolean).join('\n'));
  for (const [k, naam] of Object.entries(NAMEN)) if (JSON.stringify(oud[k]) !== JSON.stringify(nieuw[k])) uit.push({ wat: naam, oud: toon(oud[k]), nieuw: toon(nieuw[k]) });
  const zin = (v) => v && [v.vraag, ...(v.opties ?? []).map((o, i) => `${i === v.goed ? '✓' : '–'} ${o}`), ...(v.soort === 'waar' ? [v.goed === 0 ? '✓ True' : '✓ False'] : []), ...(v.soort === 'typ' ? [`✓ ${v.goed.join(' / ')}`] : []), `${v.punten} punt(en). ${v.uitleg}`].join('\n');
  const ids = [...new Set([...oud.vragen, ...nieuw.vragen].map((v) => v.id))];
  for (const v of ids) { const a = oud.vragen.findIndex((x) => x.id === v), z = nieuw.vragen.findIndex((x) => x.id === v); if (JSON.stringify(oud.vragen[a]) !== JSON.stringify(nieuw.vragen[z])) uit.push({ wat: `Vraag ${(z < 0 ? a : z) + 1}${a < 0 ? ' (nieuw)' : z < 0 ? ' (weg)' : ''}`, oud: zin(oud.vragen[a]) ?? '', nieuw: zin(nieuw.vragen[z]) ?? '' }); }
  const namen = (l) => l.bestanden.map((x) => { const f = rij('SELECT naam, versie FROM bestanden WHERE id = ?', x); return f ? `${f.naam} (versie ${f.versie})` : x; }).join(', ');
  if (namen(oud) !== namen(nieuw)) uit.push({ wat: 'Bestanden', oud: namen(oud), nieuw: namen(nieuw) });
  if (!uit.length && JSON.stringify(oud.vragen) !== JSON.stringify(nieuw.vragen)) uit.push({ wat: 'Volgorde van de vragen', oud: 'andere volgorde', nieuw: 'andere volgorde' });
  return { verschillen: uit };
}


// ==================== CATEGORIEËN ====================

const categorieen = () => rijen('SELECT id, naam, volgorde, uit, (SELECT COUNT(*) FROM bibliotheek b WHERE b.categorie_id = c.id) AS lessen FROM categorieen c ORDER BY volgorde, naam');
function bewaarCategorieen(ik, { lijst: nieuw }) {
  eis(ik, 'publicatie');
  const regels = (Array.isArray(nieuw) ? nieuw : []).slice(0, 60).map((c) => ({ id: c.id && rij('SELECT 1 FROM categorieen WHERE id = ?', String(c.id)) ? String(c.id) : null, naam: veld(c.naam, 'naam van de categorie', { max: 60 }), uit: c.uit ? 1 : 0 }));
  if (new Set(regels.map((r) => kaal(r.naam))).size < regels.length) throw mis('Twee categorieën hebben dezelfde naam.');
  if (!regels.some((r) => !r.uit)) throw mis('Laat minstens één categorie aanstaan.');
  const weg = categorieen().filter((c) => !regels.some((r) => r.id === c.id));
  if (weg.some((c) => c.lessen)) throw mis(`In “${weg.find((c) => c.lessen).naam}” staan nog lessen. Zet de categorie uit, of verplaats eerst de lessen.`);
  samen(() => { for (const c of weg) doe('DELETE FROM categorieen WHERE id = ?', c.id); regels.forEach((r, i) => (r.id ? doe('UPDATE categorieen SET naam = ?, volgorde = ?, uit = ? WHERE id = ?', r.naam, i + 1, r.uit, r.id) : doe('INSERT INTO categorieen (id, naam, volgorde, uit) VALUES (?, ?, ?, ?)', nieuwId(), r.naam, i + 1, r.uit))); leg(ik, { handeling: 'categorieën gewijzigd', soort: 'categorie' }); });
  return { categorieen: categorieen() };
}


// ==================== VOOR DOCENTEN EN LEERLINGEN ====================

// Van een versie naar de vaste vorm voor leerlingen (zie materiaal.js). De antwoorden gaan in de sleutel en blijven op de server.
function alsMateriaal(g) {
  const basis = { niveau: g.niveau, titel: g.titel, ondertitel: g.onderwerp || VORMEN[g.vorm] }, taal = g.taal;
  if (g.vorm === 'schrijven') {
    const pad = path.join(website, `schrijven/${g.niveau.toLowerCase()}/rubric.json`), rubric = fs.existsSync(pad) ? JSON.parse(fs.readFileSync(pad, 'utf8')) : null;
    return { ...basis, soort: 'schrijven', inhoud: { vorm: 'schrijven', taal, titel: g.titel, situatie: g.schrijf.situatie, situatieNl: '', taak: g.schrijf.taak, taakNl: '', punten: g.schrijf.punten.map((p) => [p, '']), woorden: g.schrijf.min ? [g.schrijf.min, g.schrijf.max ?? g.schrijf.min * 2] : null, onderwerp: false, controle: null, steun: null, ...(rubric && { rubric: { ...rubric, max: rubric.criteria.length * rubric.stappen[0] } }) }, sleutel: { model: alineas(g.model).map((t) => ({ s: 'alinea', t })), docent: g.docent, doel: g.titel } };
  }
  const vragen = [], sleutel = {};
  g.vragen.forEach((v, i) => {
    const id = `${i + 1}`, opties = v.soort === 'waar' ? ['True', 'False'] : v.opties;
    vragen.push({ id, deel: 0, vraag: v.vraag, ...(v.soort === 'typ' ? { type: 'typ' } : { type: 'kies', opties, ...(v.soort === 'kies' && { letters: true }) }) });
    sleutel[id] = { goed: v.goed, uitleg: v.uitleg, doel: v.doel, punten: v.punten, ...(v.soort === 'typ' ? { regels: 'kaal', toon: v.goed.slice(0, 4).join(' / ') } : { toon: `${v.soort === 'kies' ? `${'ABCDEFGH'[v.goed]} · ` : ''}${opties[v.goed]}` }) };
  });
  const lezen = g.vorm === 'lezen';
  return { ...basis, soort: 'vragen', inhoud: { vorm: lezen ? 'lezen' : 'schrijfoefening', taal, uitlegtaal: taal, titel: g.titel, ...(lezen && { teksten: { main: { kop: g.tekst.kop || g.titel, genre: g.tekst.genre || 'Text', alineas: alineas(g.tekst.inhoud), woorden: [] } } }), delen: [{ kop: 'Questions', opdracht: g.instructie, ...(lezen && { tekst: 'main', gaten: false }) }], vragen }, sleutel: { vragen: sleutel } };
}
function materiaalVan({ versie }) {
  const v = versieRij(String(versie ?? '')), g = v && JSON.parse(v.gegevens);
  if (!g || ['bestanden', 'pakket'].includes(g.vorm)) throw nietGevonden();
  return alsMateriaal(g);
}
// Een voorbeeld van de werkversie, voor wie eraan werkt. "leerling" laat precies zien wat een leerling krijgt.
function voorbeeld(ik, id, wie) { const b = haal(ik, id), m = alsMateriaal(JSON.parse(alsVersie(b))); return { titel: b.titel, soort: m.soort, inhoud: m.inhoud, ...(wie === 'docent' && { sleutel: m.sleutel }) }; }

// Wie een les of bestand mag gebruiken, staat in toegangsregels.js. Hier staat alleen wat er bij een les hoort.
const isPakket = (id) => Boolean(rij(`SELECT 1 FROM bibliotheek b WHERE b.id = ? AND ${IS_PAKKET}`, String(id)));
// Hoort dit bestand bij een lespakket? Dan gaat elke download via de docentenbibliotheek, en nooit langs de regels voor scholen.
const inPakket = (bestandId) => Boolean(rij(`SELECT 1 FROM bibliotheek b WHERE ${IS_PAKKET} AND (EXISTS (SELECT 1 FROM json_each(b.werk, '$.bestanden') x WHERE x.value = ?) OR EXISTS (SELECT 1 FROM bibliotheekversies v, json_each(v.gegevens, '$.bestanden') x WHERE v.les_id = b.id AND x.value = ?))`, bestandId, bestandId));
const lesVan = (versieId) => rij('SELECT les_id AS id FROM bibliotheekversies WHERE id = ?', String(versieId ?? ''))?.id ?? null;
const online = () => rijen(`SELECT b.id AS les, v.id AS versie, v.gegevens, c.naam AS categorie FROM bibliotheek b JOIN bibliotheekversies v ON v.id = b.versie_id JOIN categorieen c ON c.id = b.categorie_id WHERE b.status <> 'gearchiveerd' AND c.uit = 0 AND NOT ${IS_PAKKET} ORDER BY c.volgorde, b.volgorde, b.titel`);
const kortBestand = (id) => rij('SELECT id, naam, soort, grootte, doelgroep, groep_id AS groep FROM bestanden WHERE id = ?', id);
const zonderGroep = ({ doelgroep: _d, groep: _g, ...b }) => b;
function voorDocent(ik) {
  if (!Instellen.lees('modules').aan.includes('library')) return { lessen: [] };
  const kijker = Regels.kijkerVan(ik), mag = (sleutel) => Regels.beoordeel(ik, sleutel, { kijker });
  return { lessen: online().map(({ gegevens, ...x }) => {
    const g = JSON.parse(gegevens), les = `les:${x.les}`, uit = mag(les), heel = uit.mag && Regels.volledig(ik, les, kijker);
    const kort = { id: x.les, versie: x.versie, titel: g.titel, niveau: g.niveau, categorie: x.categorie, onderwerp: g.onderwerp, leerdoel: g.leerdoel, duur: g.duur, vorm: g.vorm, open: uit.mag };
    if (!uit.mag) return { ...kort, pakket: Functies.PAKKETNAAM[uit.normaal] };
    // Een bestand heeft een eigen regel. Mag de les wel en het bestand niet? Dan zie je alleen de naam.
    const bestanden = g.bestanden.map(kortBestand).filter((b) => b && (heel || b.doelgroep === 'leerling')).map((b) => ({ b, uit: mag(`bestand:${b.groep}`) }));
    return { ...kort, ...(heel && { docent: g.docent }), bestanden: bestanden.filter((x2) => x2.uit.mag).map(({ b: { groep: _g, ...b } }) => b), dicht: bestanden.filter((x2) => !x2.uit.mag).map((x2) => ({ naam: x2.b.naam, pakket: Functies.PAKKETNAAM[x2.uit.normaal] })) };
  }) };
}
// Een docent mag een versie klaarzetten als die nu gepubliceerd is, en bij het pakket past
function eisPakket(ik, versieId) {
  const les = lesVan(versieId);
  if (!les) throw nietGevonden();
  Regels.eis(ik, `les:${les}`);
}
const eisOnline = (versieId) => { if (!online().some((x) => x.versie === versieId)) throw nietGevonden(); };
// De docent of leerling heeft deze les in een eigen klas. Dan blijft hij te gebruiken, ook als de regels later veranderen.
function inEigenKlas(ik, les) {
  if (!ik || !['docent', 'leerling'].includes(ik.rol)) return false;
  const lid = ik.rol === 'docent' ? 'JOIN klas_docenten l ON l.klas_id = u.klas_id AND l.docent_id = ?' : "JOIN klasleden l ON l.klas_id = u.klas_id AND l.leerling_id = ? AND l.status = 'lid'";
  return Boolean(rij(`SELECT 1 FROM uitgaven u ${lid} JOIN varianten v ON v.uitgave_id = u.id JOIN onderdelen o ON o.variant_id = v.id JOIN materiaal m ON m.id = o.materiaal_id AND m.module = 'library' JOIN bibliotheekversies x ON x.id = json_extract(m.bron, '$.versie') WHERE x.les_id = ? AND u.ingetrokken_op IS NULL AND (? = 'docent' OR u.start_op <= ?)`, ik.id, les, ik.rol, nu()));
}
// Mag een docent het hele materiaal zien, dus met de antwoorden? En mag een leerling hiermee zelf oefenen?
function eisMateriaal(ik, versieId) { const les = lesVan(versieId); if (!les) throw nietGevonden(); if (!inEigenKlas(ik, les) && !Regels.volledig(ik, `les:${les}`)) throw Regels.maakFout(ik, { ...Regels.beoordeel(ik, `les:${les}`), reden: 'pakket' }); }
function eisOefenen(ik, versieId) { const les = lesVan(versieId); if (!les || (!inEigenKlas(ik, les) && !(online().some((x) => x.versie === versieId) && Regels.isGratis(`les:${les}`) && Regels.beoordeel(ik, `les:${les}`).mag))) throw nietGevonden(); }

// Welke versie van een los bestand is vrijgegeven? De versies in een gepubliceerde les, en anders de nieuwste van het moment
// waarop de regel werd ingesteld. Een nieuwe upload staat dus nooit vanzelf op internet.
function vrijeVersies(groep) {
  const alle = rijen('SELECT id, gemaakt FROM bestanden WHERE groep_id = ? AND gearchiveerd_op IS NULL ORDER BY versie DESC', groep), inLes = new Set(online().flatMap((x) => JSON.parse(x.gegevens).bestanden));
  const gebruikt = alle.filter((b) => inLes.has(b.id));
  if (gebruikt.length) return gebruikt.map((b) => b.id);
  const sinds = rij('SELECT gewijzigd FROM toegangsregels WHERE sleutel = ?', `bestand:${groep}`)?.gewijzigd ?? 0;
  return alle.filter((b) => b.gemaakt <= sinds).slice(0, 1).map((b) => b.id);
}
// Mag deze persoon dit bestand downloaden? Eén van deze drie moet kloppen:
//   1. het bestand zelf is vrijgegeven, en het is geen docentbestand
//   2. een docent: het hoort bij een gepubliceerde les, en de les en het bestand horen bij het eigen pakket
//   3. het ging mee toen de les in de eigen klas werd klaargezet
function eisBestand(ik, bestand) {
  const uit = Regels.beoordeel(ik, `bestand:${bestand.groep_id}`);
  if (uit.mag && Regels.plek(uit.stand) < Regels.PAKKET && bestand.doelgroep === 'leerling' && !inPakket(bestand.id) && vrijeVersies(bestand.groep_id).includes(bestand.id)) return;
  if (!ik || !['docent', 'leerling'].includes(ik.rol)) throw nietGevonden();
  if (ik.rol === 'docent' && uit.mag) {
    const kijker = Regels.kijkerVan(ik);
    if (online().some((x) => JSON.parse(x.gegevens).bestanden.includes(bestand.id) && (bestand.doelgroep === 'docent' ? Regels.volledig(ik, `les:${x.les}`, kijker) : Regels.beoordeel(ik, `les:${x.les}`, { kijker }).mag))) return;
  }
  if (bestand.doelgroep !== 'leerling') throw nietGevonden();
  const klas = ik.rol === 'docent' ? 'JOIN klas_docenten l ON l.klas_id = u.klas_id AND l.docent_id = ?' : "JOIN klasleden l ON l.klas_id = u.klas_id AND l.leerling_id = ? AND l.status = 'lid'";
  if (!rij(`SELECT 1 FROM uitgavebestanden b JOIN uitgaven u ON u.id = b.uitgave_id AND u.ingetrokken_op IS NULL AND (? = 'docent' OR u.start_op <= ?) ${klas} WHERE b.bestand_id = ?`, ik.rol, nu(), ik.id, bestand.id)) throw nietGevonden();
}
// Bij het klaarzetten gaan de leerlingbestanden mee die de docent op dat moment mag gebruiken. Dat blijft daarna zo.
function geefMee(uitgaveId, versieId) {
  const v = versieRij(versieId), u = rij('SELECT k.school_id AS schoolId, k.vestiging_id AS vestigingId, u.gemaakt_door AS id FROM uitgaven u JOIN klassen k ON k.id = u.klas_id WHERE u.id = ?', uitgaveId);
  if (!v || !u) return;
  const ik = { ...u, rol: 'docent' }, kijker = Regels.kijkerVan(ik), al = new Set(rijen('SELECT f.groep_id AS g FROM uitgavebestanden b JOIN bestanden f ON f.id = b.bestand_id WHERE b.uitgave_id = ?', uitgaveId).map((x) => x.g));
  for (const b of JSON.parse(v.gegevens).bestanden.map(kortBestand)) if (b?.doelgroep === 'leerling' && (al.has(b.groep) || Regels.beoordeel(ik, `bestand:${b.groep}`, { kijker }).mag)) doe('INSERT OR IGNORE INTO uitgavebestanden (uitgave_id, bestand_id) VALUES (?, ?)', uitgaveId, b.id);
}
// De bestanden bij het werk van een leerling: wat is meegegaan met de les, en wat voor deze leerling gratis is
function bestandenBij(ik, versieId, uitgaveId = null) {
  const v = versieRij(versieId), mee = new Set(uitgaveId ? rijen('SELECT bestand_id AS id FROM uitgavebestanden WHERE uitgave_id = ?', uitgaveId).map((x) => x.id) : []);
  return v ? JSON.parse(v.gegevens).bestanden.map(kortBestand).filter((b) => { if (b?.doelgroep !== 'leerling') return false; if (mee.has(b.id)) return true; try { eisBestand(ik, { ...b, groep_id: b.groep }); return true; } catch { return false; } }).map(zonderGroep) : [];
}

module.exports = { isPakket, inPakket, IS_PAKKET, LEEG, isVeranderd, zetEerste, STATUS, VORMEN, NIVEAUS, lijst, keuzes, bekijk, maak, bewaar, kopieer, terControle, vergelijk, categorieen, bewaarCategorieen, websitelijst, websitelessen, kopieVanWebsite, vanLeesles, zetNieuw, eersteCategorie, werkBij, voorbeeld, materiaalVan, voorDocent, eisPakket, eisOnline, eisMateriaal, eisOefenen, eisBestand, geefMee, vrijeVersies, bestandenBij, online, lesVan, alsMateriaal, kortBestand, keur, leesWerk, maakVersie, heeft, toonDag, dagVan };
