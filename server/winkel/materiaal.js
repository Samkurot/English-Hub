'use strict';

// Docentenbibliotheek, beheer: de losse lessen en lespakketten maken, nakijken en publiceren.
//
// Een losse les of lespakket is een gewone les in de bibliotheek. Bewaren, versies, inplannen en het logboek komen dus uit
// server/admin/bibliotheek.js. Hier staat alleen wat er voor de docentenbibliotheek bij komt.

const fs = require('node:fs');
const path = require('node:path');
const { rij, rijen } = require('../database');
const { nietGevonden } = require('../hulp');
const { website } = require('../instellingen');
const { mis, veld, kies, tel, alsPatroon } = require('../admin/basis');
const Rechten = require('../admin/rechten');
const Bestanden = require('../admin/bestanden');
const Bibliotheek = require('../admin/bibliotheek');
const Pakket = require('./pakket');
const Openbaar = require('./openbaar');
const Instel = require('./instel');
const C = require('./catalogus');
const D = require('./downloads');
const T = require('./toegang');
const Inlezen = require('./inlezen');
const Keuring = require('./keuring');
const Werkbladen = require('./werkbladbeheer');

const { IS_PAKKET } = Bibliotheek, RECHT = ['redactie', 'publicatie'];
const werkVan = (b) => ({ ...Bibliotheek.LEEG, ...JSON.parse(b.werk) }), pakketVan = (w) => ({ ...Pakket.LEEG, ...w.pakket });

// Wie heeft deze les los gekocht, en geldt die koop nog?
const kopersVan = (lesId) => rijen(`SELECT b.id, b.koper_id, b.versie_id FROM winkel_bestellingen b JOIN winkel_betalingen p ON p.ref = b.betaal_ref WHERE b.les_id = ? AND b.status = 'betaald' AND b.proef = ${T.PROEF} AND ${T.GELDT}`, lesId);
const lopend = () => rijen("SELECT * FROM winkel_abonnementen WHERE status <> 'gestopt'").filter((a) => T.abonnementStand(a).actief);


// ==================== DE LIJST ====================

const TOEGANG = { gratis: (r) => r.gratis, betaald: (r) => !r.gratis, intrek: (r) => Boolean(r.ingetrokken) };
function lijst(ik, vraag) {
  Rechten.eisEen(ik, RECHT);
  const waar = [IS_PAKKET], waarden = [], filter = (sql, ...w) => { waar.push(sql); waarden.push(...w); };
  if (!Rechten.mag(ik, 'publicatie')) filter('(b.toegewezen_aan = ? OR b.gemaakt_door = ?)', ik.id, ik.id);
  if (Object.hasOwn(Bibliotheek.STATUS, vraag.status ?? '')) filter('b.status = ?', vraag.status); else if (vraag.status !== 'alle') filter("b.status <> 'gearchiveerd'");
  const woord = String(vraag.zoek ?? '').trim().slice(0, 80);
  if (woord) filter("(b.titel LIKE ? ESCAPE '\\' OR json_extract(b.werk, '$.pakket.onderwerpen') LIKE ? ESCAPE '\\' OR json_extract(b.werk, '$.pakket.taalonderdeel') LIKE ? ESCAPE '\\')", ...Array(3).fill(alsPatroon(woord)));
  // Is een les compleet? Dat nakijken kost tijd. We doen het alleen voor de lessen die je ook echt ziet, of als je erop filtert.
  const nakijken = (r) => { const b = r.b, k = Bibliotheek.keur(b.titel, werkVan(b), b.id); return { ...r, fouten: k.fout.length, letop: k.let_op.length }; };
  let alle = rijen(`SELECT b.*, v.nummer AS versie, u.name AS voor FROM bibliotheek b LEFT JOIN bibliotheekversies v ON v.id = b.versie_id LEFT JOIN user u ON u.id = b.toegewezen_aan WHERE ${waar.join(' AND ')} ORDER BY b.gewijzigd DESC`, ...waarden).map((b) => {
    const w = werkVan(b), p = pakketVan(w), a = C.aanbodVan(b.id);
    return { b, id: b.id, titel: b.titel, pakket: Pakket.isLespakket(p), soort: Pakket.SOORTEN[p.soort], status: b.status, versie: b.versie, veranderd: Bibliotheek.isVeranderd(b), gepland: b.gepland_op, wie: b.voor, gewijzigd: b.gewijzigd, voor: C.voorWie(p), scholen: p.schoolsoorten, leerjaren: p.leerjaren, erk: p.erk, niveau: C.niveauVan(p), vaardigheden: p.vaardigheden, duur: C.hoeLang(p), bestanden: w.bestanden.length, gratis: a.gratis === 1, prijs: a.gratis ? 0 : a.prijs ?? Instel.standaard(p), ingetrokken: a.ingetrokken_op };
  });
  if (['les', 'pakket'].includes(vraag.soort)) alle = alle.filter((r) => r.pakket === (vraag.soort === 'pakket'));
  if (vraag.niveau) alle = alle.filter((r) => r.erk.includes(vraag.niveau) || r.scholen.includes(vraag.niveau));
  if (vraag.leerjaar) alle = alle.filter((r) => r.leerjaren.includes(Number(vraag.leerjaar)));
  if (vraag.vaardigheid) alle = alle.filter((r) => r.vaardigheden.includes(vraag.vaardigheid));
  if (Object.hasOwn(TOEGANG, vraag.toegang ?? '')) alle = alle.filter(TOEGANG[vraag.toegang]);
  if (vraag.compleet) alle = alle.map(nakijken).filter((r) => (vraag.compleet === 'nee' ? r.fouten > 0 : !r.fouten));
  const [, sleutel, af] = String(vraag.sorteer ?? '').match(/^(titel|gewijzigd)(-af)?$/) ?? [];
  if (sleutel) alle.sort((a, b) => (sleutel === 'titel' ? a.titel.localeCompare(b.titel) : a.gewijzigd - b.gewijzigd) * (af ? -1 : 1));
  const per = 25, blad = Math.min(Math.max(Number(vraag.blad) || 1, 1), Math.max(1, Math.ceil(alle.length / per)));
  return { rijen: alle.slice((blad - 1) * per, blad * per).map((r) => { const { b, ...uit } = r.fouten === undefined ? nakijken(r) : r; return uit; }), totaal: alle.length, blad, per };
}
const keuzes = () => ({ soorten: Object.entries(Pakket.SOORTEN), vaardigheden: Pakket.VAARDIGHEDEN, schoolsoorten: Object.entries(Pakket.SCHOOLSOORTEN), leerjaren: [1, 2, 3, 4, 5, 6], erk: Pakket.ERK, themas: Object.entries(Pakket.THEMAS), werkvormen: Pakket.WERKVORMEN, kern: Pakket.KERN, registers: Pakket.REGISTERS, rollen: Object.entries(Pakket.ROLLEN).map(([sleutel, [naam, voor, soort]]) => ({ sleutel, naam, voor, soort })) });


// ==================== EEN LES OF LESPAKKET ====================

// Welke losse lessen zitten er in dit pakket? Een pakket verwijst naar een versie. Zo verandert het niet vanzelf mee.
const inPakket = (p) => p.bevat.map((id) => { const x = C.versie(id), nu = x && C.opId(x.id); return x && { id, les: x.id, titel: x.naam, nummer: x.nummer, nieuwer: nu && nu.nummer > x.nummer ? { id: nu.versie, nummer: nu.nummer } : null }; }).filter(Boolean);
// Zoeken naar een losse les om in een pakket te doen
function losseLessen(ik, { zoek = '' }) {
  Rechten.eisEen(ik, RECHT);
  const tekst = String(zoek).trim().slice(0, 100), { rijen: gevonden } = require('./zoeken').zoek({ plek: '/lesmateriaal', tekst, filters: {}, sorteer: tekst ? 'beste' : 'titel' });
  return { rijen: gevonden.slice(0, 12).map(({ item: x }) => ({ id: x.versie, les: x.id, titel: x.naam, nummer: x.nummer, wat: [x.p.vaardigheden[0], C.niveauVan(x.p)].filter(Boolean).join(', ') })) };
}

const haal = (ik, id) => { const les = Bibliotheek.bekijk(ik, id); if (les.werk.vorm !== 'pakket') throw nietGevonden(); return les; };
function bestandMeer(id) {
  const b = Pakket.bestandRij(id), r = b && rij('SELECT groep_id AS groep, controle FROM bestanden WHERE id = ?', id);
  if (!b) return null;
  const { paginas, dias, verborgen, links } = Pakket.kijkIn(b);
  return { id: b.id, groep: r.groep, naam: b.naam, soort: b.soort, grootte: b.grootte, versie: b.versie, doelgroep: b.doelgroep, controle: JSON.parse(r.controle), paginas, dias, verborgen, links, openbaar: Openbaar.plekVan(b), nieuwer: rij('SELECT id FROM bestanden WHERE groep_id = ? AND versie > ? ORDER BY versie DESC', r.groep, b.versie)?.id ?? null };
}
function bekijk(ik, id) {
  const les = haal(ik, id), a = C.aanbodVan(id), p = pakketVan(les.werk), kopers = kopersVan(id), open = Werkbladen.vanLes(id, les.werk, p);
  return {
    id: les.id, titel: les.titel, status: les.status, revisie: les.revisie, gepland: les.gepland, toegewezen: les.toegewezen, herkomst: les.herkomst, veranderd: les.veranderd, keur: les.keur, pakket: p, bestanden: les.werk.bestanden.map((b) => { const m = bestandMeer(b); return m && { ...m, ...open(b) }; }).filter(Boolean), voorbeelden: p.voorbeelden.map((v) => ({ ...v, naam: Pakket.bestandRij(v.id)?.naam ?? '' })), bevat: inPakket(p), ookIn: C.opId(id) ? C.ookIn(C.opId(id)).map((x) => ({ id: x.id, titel: x.titel })) : [],
    versies: les.versies.map((v) => ({ ...v, gebruik: undefined, kopers: kopers.filter((k) => k.versie_id === v.id).length, bestanden: JSON.parse(rij('SELECT gegevens FROM bibliotheekversies WHERE id = ?', v.id).gegevens).bestanden.length })),
    aanbod: { gratis: a.gratis === 1, prijs: a.prijs, geldt: a.gratis ? 0 : a.prijs ?? Instel.standaard(p), standaard: Instel.standaard(p), maand: Instel.prijs('maand'), slug: a.slug, vast: Boolean(a.online_op), ingetrokken: a.ingetrokken_op, intrekreden: a.intrekreden },
    kopers: kopers.length, abonnees: lopend().length, bibliotheek: Instel.isBibliotheek(), zip: D.naamVan({ titel: les.titel }), keuzes: { ...keuzes(), redacteuren: les.keuzes.redacteuren, magPubliceren: les.keuzes.magPubliceren, magAanbod: Rechten.mag(ik, 'winkel'), toegang: Object.entries(Keuring.TOEGANG) },
  };
}
function maak(ik, body) {
  Rechten.eisEen(ik, RECHT);
  const soort = kies(body.soort ?? 'pakket', Object.keys(Pakket.SOORTEN), 'soort materiaal'), { id } = Bibliotheek.maak(ik, { titel: body.titel, vorm: 'pakket', categorie: Bibliotheek.eersteCategorie('Worksheets'), niveau: 'A2' });
  if (soort !== 'pakket') { const w = werkVan(rij('SELECT werk FROM bibliotheek WHERE id = ?', id)); require('../database').doe('UPDATE bibliotheek SET werk = ? WHERE id = ?', JSON.stringify({ ...w, pakket: { ...pakketVan(w), soort } }), id); }
  C.aanbodVan(id);
  return { id };
}
function bewaar(ik, id, body) {
  const oud = haal(ik, id), p = body.pakket ?? {}, erk = Pakket.ERK.find((n) => (Array.isArray(p.erk) ? p.erk : []).includes(n));
  const b = rij('SELECT categorie_id, volgorde, niveau FROM bibliotheek WHERE id = ?', oud.id);
  // De les op het scherm komt uit de bron. Die kan niemand vanuit de browser veranderen, dus we houden wat er al stond.
  p.oefening = pakketVan(oud.werk).oefening; p.luister = pakketVan(oud.werk).luister; p.spreek = pakketVan(oud.werk).spreek;
  return Bibliotheek.bewaar(ik, id, { revisie: body.revisie, titel: body.titel, categorie: b.categorie_id, volgorde: b.volgorde, niveau: erk ?? b.niveau, toegewezen: body.toegewezen, werk: { vorm: 'pakket', bestanden: body.bestanden, pakket: p } });
}
function kopieer(ik, id) {
  haal(ik, id);
  const uit = Bibliotheek.kopieer(ik, id), w = werkVan(rij('SELECT werk FROM bibliotheek WHERE id = ?', uit.id));
  // Een kopie is een nieuwe les. Rechten en controle bevestig je dus opnieuw.
  w.pakket = { ...pakketVan(w), rechten: { ...pakketVan(w).rechten, akkoord: false }, nagekeken: { op: null, door: '' } };
  require('../database').doe('UPDATE bibliotheek SET werk = ? WHERE id = ?', JSON.stringify(w), uit.id);
  C.aanbodVan(uit.id);
  return uit;
}
// Hoort een bestand bij de docent of bij de leerling? Veranderen maakt een nieuwe versie. Een gepubliceerde les houdt de oude.
function zetDoelgroep(ik, id, { doelgroep }) {
  Rechten.eisEen(ik, RECHT);
  const b = rij('SELECT * FROM bestanden WHERE id = ?', String(id)), inhoud = b && Bestanden.lees(b.afdruk);
  if (!inhoud) throw nietGevonden();
  return { id: Bestanden.upload(ik, new URLSearchParams({ naam: b.naam, doelgroep: kies(doelgroep, ['docent', 'leerling'], 'voor wie dit bestand is'), groep: b.groep_id }), inhoud).id };
}

// Zo ziet de les eruit met de werkversie van nu. Voor de voorvertoning en voor de proefzip.
function alsNu(ik, id) {
  const b = rij(`SELECT b.* FROM bibliotheek b WHERE b.id = ? AND ${IS_PAKKET}`, String(id ?? ''));
  if (!b || !(Rechten.mag(ik, 'publicatie') || (Rechten.mag(ik, 'redactie') && [b.toegewezen_aan, b.gemaakt_door].includes(ik.id)))) throw nietGevonden();
  return werkversie(b);
}
// Alles wat nog niet online staat, voor de voorbeeldweergave. Wie alleen redactie heeft, ziet zijn eigen lessen.
function concepten(ik, hoogste = 500) {
  const alles = Rechten.mag(ik, 'publicatie');
  return rijen(`SELECT b.* FROM bibliotheek b WHERE ${IS_PAKKET} AND b.status IN ('concept', 'controle', 'ingepland') AND (? = 1 OR b.toegewezen_aan = ? OR b.gemaakt_door = ?) ORDER BY b.gewijzigd DESC, b.titel LIMIT ?`, alles ? 1 : 0, ik.id, ik.id, hoogste).map((b) => ({ ...werkversie(b), versie: `werk-${b.id}-${b.revisie}`, concept: true, sinds: b.gewijzigd }));
}
function werkversie(b) {
  const laatste = rij('SELECT MAX(nummer) AS n FROM bibliotheekversies WHERE les_id = ?', b.id).n ?? 0;
  return C.alsItem({ les_id: b.id, id: 'werk', nummer: laatste + 1, gegevens: JSON.stringify({ titel: b.titel, ...JSON.parse(b.werk) }), gemaakt: b.gewijzigd }, C.aanbodVan(b.id));
}
function zip(ik, id, { wat = 'pakket', versie = 'werk' }) {
  haal(ik, id);
  const soort = kies(wat, ['pakket', 'leerling'], 'soort zip'), oud = versie !== 'werk' && rij('SELECT 1 FROM bibliotheekversies WHERE id = ? AND les_id = ?', String(versie), id);
  if (versie !== 'werk' && !oud) throw nietGevonden();
  const uit = D.maakPakketzip(oud ? C.versie(versie) : alsNu(ik, id), soort);
  return { bestand: oud ? uit : { ...uit, naam: uit.naam.replace(/\.zip$/, '_concept.zip') } };
}
function zetAdres(ik, id, { slug }) {
  Rechten.eis(ik, 'publicatie');
  const les = haal(ik, id), oud = C.aanbodVan(id).slug, nieuw = veld(slug, 'webadres', { max: 80 });
  C.zetSlug(id, nieuw);
  const na = C.aanbodVan(id).slug;
  if (na !== oud) require('../admin/logboek').leg(ik, { handeling: 'webadres van lespakket veranderd', soort: 'les', id: les.id, voor: { adres: oud }, na: { adres: na } });
  return { slug: na };
}


// ==================== WAT GEBEURT ER ALS JE PUBLICEERT, TERUGTREKT OF ARCHIVEERT? ====================

// De vensters uit bibliotheek.js praten over klassen en leerlingen. Bij een lespakket gaat het over bezoekers en kopers.
function gevolgen(titel, b, gegevens) {
  const kopers = kopersVan(b.id).length, abonnees = lopend().length, a = C.aanbodVan(b.id), versie = rij('SELECT nummer FROM bibliotheekversies WHERE id = ?', b.versie_id)?.nummer;
  const houden = kopers ? `${tel(kopers, 'koper houdt', 'kopers houden')} de versie die is gekocht. Die blijft te downloaden.` : 'Niemand heeft deze les los gekocht.';
  const extra = [['Kopers van deze les', kopers], ['Lopende abonnementen', abonnees]];
  if (titel === 'Les publiceren') return { gevolgen: [...(gegevens.wanneer ? ['De les verschijnt vanzelf op het moment dat je koos. Tot dan verandert er niets.'] : []), C.wieZietDit(b.id), ...(versie ? [`Dit wordt een nieuwe versie. Nu staat versie ${versie} online.`, houden, 'Abonnees krijgen de nieuwe versie.'] : ['Abonnees kunnen hem meteen downloaden.'])], aantallen: extra, ...(a.ingetrokken_op && { kan: false, waarom: 'Deze les is ingetrokken. Geef hem eerst weer vrij bij “Gratis of betaald”.' }) };
  if (titel === 'Les terugtrekken') return { gevolgen: ['De les verdwijnt meteen uit de bibliotheek. Bezoekers en abonnees kunnen hem niet meer openen.', houden, 'De les wordt weer een concept. Je kunt hem aanpassen en opnieuw publiceren.'], aantallen: extra, alternatieven: ['Is er iets mis met de rechten of de inhoud, en mag niemand het bestand meer gebruiken? Kies dan “Intrekken” bij “Gratis of betaald”.'] };
  if (titel === 'Les archiveren') return { gevolgen: ['De les verdwijnt uit de bibliotheek en uit je gewone lijst. Alle versies blijven bewaard.', houden], aantallen: extra, alternatieven: ['Mag niemand het bestand meer gebruiken, ook een koper niet? Kies dan “Intrekken” bij “Gratis of betaald”.'] };
  if (titel === 'Les uit het archief halen') return { gevolgen: ['De les komt terug als concept. Bezoekers zien hem nog niet.'] };
  if (titel === 'Eerdere versie terugzetten') {
    const v = rij('SELECT * FROM bibliotheekversies WHERE id = ? AND les_id = ?', String(gegevens.versie ?? ''), b.id), { titel: t, ...w } = JSON.parse(v.gegevens), { fout } = Pakket.keur(t, w, b.id), hoogste = rij('SELECT MAX(nummer) AS n FROM bibliotheekversies WHERE les_id = ?', b.id).n;
    return { gevolgen: [`De inhoud van versie ${v.nummer} wordt opnieuw gepubliceerd, als versie ${hoogste + 1}.`, 'Je werkversie krijgt dezelfde inhoud. Wat daar nog niet was gepubliceerd, gaat verloren.', houden], aantallen: extra, ...(fout.length && { kan: false, waarom: `Deze versie kan niet terug: ${fout[0]}` }) };
  }
  return {};
}


// ==================== MATERIAAL DAT AL OP DE WEBSITE STAAT ====================

// De bestanden bij een bestaande les, met de rol die ze in een lespakket zouden krijgen
function bestandenVan({ sleutel, niveau }) {
  const [module, a, b, c] = sleutel.split('/'), uit = [], map = niveau.toLowerCase();
  if (module === 'grammar') uit.push([`powerpoints/${map}/${b}.pptx`, 'dias'], [`werkbladen/${map}/${b}/alle-werkbladen.pdf`, 'werkblad-pdf']);
  if (module === 'reading') uit.push([`teksten/${a}/${b}/${c}-les.pdf`, 'werkblad-pdf'], [`teksten/${a}/${b}/${c}-tekst.pdf`, 'extra-leerling'], [`teksten/${a}/${b}/${c}-antwoorden.pdf`, 'antwoorden']);
  if (module === 'writing') { const m = JSON.parse(fs.readFileSync(path.join(website, 'schrijven/overzicht.json'), 'utf8')).niveaus.flatMap((n) => n.modules ?? []).find((x) => x.id === a), d = m?.downloads ?? {}; for (const [k, rol] of [['pdf', 'werkblad-pdf'], ['word', 'werkblad-docx'], ['powerpoint', 'dias']]) if (d[k]) uit.push([d[k].adres, rol]); }
  return uit.filter(([pad]) => fs.existsSync(path.join(website, pad)));
}
const VAARDIG = { Lezen: 'Reading', Schrijven: 'Writing', Grammatica: 'Grammar' };
const herkomst = (sleutel) => `website: ${sleutel}`;
function bestaand(ik, vraag) {
  const uit = Bibliotheek.websitelijst(ik, vraag);
  return { ...uit, rijen: uit.rijen.map((l) => { const b = bestandenVan(l), rollen = b.map(([, rol]) => rol); return { ...l, id: l.sleutel, bestanden: b.length, mist: Pakket.KERN.filter((r) => !rollen.includes(r)).map((r) => Pakket.ROLLEN[r][0].toLowerCase()), les: rij('SELECT id FROM bibliotheek WHERE herkomst = ?', herkomst(l.sleutel))?.id ?? null }; }) };
}
// Neemt de bestanden over in een concept. Het origineel op de website blijft staan. Zolang dat zo is, kun je dit niet verkopen.
function maakConcept(ik, { sleutel }) {
  Rechten.eisEen(ik, RECHT);
  const l = Bibliotheek.websitelessen().find((x) => x.sleutel === String(sleutel)), er = l && rij('SELECT id FROM bibliotheek WHERE herkomst = ?', herkomst(l.sleutel));
  if (!l) throw nietGevonden();
  if (er) return { id: er.id };
  const paden = bestandenVan(l);
  if (!paden.length) throw mis('Bij deze les horen geen bestanden die je kunt downloaden.');
  const rollen = {}, bestanden = paden.map(([pad, rol]) => { const voor = Pakket.ROLLEN[rol][1], { id } = Bestanden.upload(ik, new URLSearchParams({ naam: `${C.alsSlug(l.titel)}-${path.basename(pad)}`, doelgroep: voor }), fs.readFileSync(path.join(website, pad))); rollen[id] = rol; return id; });
  const erk = /^(A1|A2|B1|B2)$/.test(l.niveau) ? [l.niveau] : ['A1'];
  const pakket = Pakket.lees({ soort: 'pakket', vaardigheden: [VAARDIG[l.soort]], erk, onderwerpen: [l.titel], taalonderdeel: l.soort === 'Grammatica' ? l.titel : '', rollen, rechten: { maker: 'English Hub', bron: `Overgenomen van de openbare website (${paden.map(([p]) => p).join(', ')}).`, akkoord: false } }, bestanden);
  const { id } = Bibliotheek.zetNieuw(ik, { titel: l.titel, categorie: Bibliotheek.eersteCategorie('Worksheets'), niveau: erk[0], werk: { ...Bibliotheek.LEEG, vorm: 'pakket', bestanden, pakket }, herkomst: herkomst(l.sleutel) });
  C.aanbodVan(id);
  return { id };
}

module.exports = { RECHT, lijst, keuzes, losseLessen, bekijk, maak, bewaar, kopieer, zetDoelgroep, alsNu, concepten, zip, zetAdres, gevolgen, bestaand, maakConcept, kopersVan, lopend, startcollectie: Inlezen.stand, leesAlles: (ik) => { Rechten.eisEen(ik, RECHT); return Inlezen.leesAlles(ik); } };
