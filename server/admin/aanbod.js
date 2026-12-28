'use strict';

// Beheer: "Toegang & aanbod". Hier kiest de eigenaar wat gratis is en wat bij een pakket hoort.
//
//   lijst        alle zelfstandige onderdelen: tools, lessen, bestanden en wat er al op de website staat
//   bekijk       één onderdeel, met wie het kan openen, welke bijlagen er zijn en wat er eerder is veranderd
//   publiceren   een wijziging gaat pas in na een voorvertoning en een bevestiging
//   controleer   legt in gewone taal uit waarom iemand iets wel of niet kan openen
//
// De regels zelf staan in toegangsregels.js. Dit bestand verandert alleen de instelling, nooit de controle.
// De publicatiestatus van een les staat bij de les zelf (bibliotheek.js). Die twee hebben niets met elkaar te maken.

const { rij, rijen, doe } = require('../database');
const { nu, nietGevonden } = require('../hulp');
const { naarGetal, naarLokaal } = require('../tijd');
const { mis, weiger, veld, kies, eisRevisie, tel, vandaag, toonDag } = require('./basis');
const { eis } = require('./rechten');
const { voegToe } = require('./handelingen');
const Functies = require('./functies');
const Instellen = require('./instellen');
const Prijzen = require('./prijzen');
const R = require('./toegangsregels');
const Bibliotheek = require('./bibliotheek');

const ZONE = 'Europe/Amsterdam';
const toonTijd = (t) => `${new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONE }).format(t)} om ${new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: ZONE }).format(t)}`;
const kaal = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');


// ==================== ALLE ONDERDELEN OP EEN RIJ ====================

const SOORTEN = { tool: 'Tool', verzameling: 'Verzameling', les: 'Les', bestand: 'Bestand', website: 'Websiteles of -bestand', functie: 'Schoolfunctie' };
const LESTYPE = { lezen: 'Les', vragen: 'Oefening', schrijven: 'Schrijfopdracht', bestanden: 'Les met bestanden' };
const WEBTYPE = { grammar: 'Websiteles', reading: 'Websiteles', writing: 'Websiteles', powerpoint: 'PowerPoint', werkbladen: 'Werkbladen', leesbladen: 'Leesbladen', antwoorden: 'Antwoorden', schrijfbladen: 'Hand-out en presentatie' };

// Elke les op de website heeft eigen bestanden. Die staan hier los, want elk bestand heeft een eigen regel.
let website_items;
function websiteitems() {
  if (website_items) return website_items;
  const uit = new Map(), zet = (sleutel, l, naam, links, bijlagen = []) => uit.set(`website:${sleutel}`, { sleutel: `website:${sleutel}`, soort: 'website', type: WEBTYPE[sleutel.split('/')[0]], naam, extra: l.extra, niveau: l.niveau === 'Pre-A1' ? 'A1' : l.niveau, vaardigheid: l.soort, status: 'Op de website', links, bijlagen });
  for (const l of Bibliotheek.websitelessen()) {
    const [soort, ...rest] = l.sleutel.split('/'), p = rest.join('/').replace(/^pre-a1\//, 'a1/');
    if (soort === 'grammar') {
      zet(l.sleutel, l, l.titel, [['Open de les', l.adres]], [`website:powerpoint/${p}`, `website:werkbladen/${p}`]);
      zet(`powerpoint/${p}`, l, `PowerPoint: ${l.titel}`, [['PowerPoint', `powerpoints/${p}.pptx`]]);
      zet(`werkbladen/${p}`, l, `Werkbladen: ${l.titel}`, [['Alle werkbladen (pdf)', `werkbladen/${p}/alle-werkbladen.pdf`]]);
    } else if (soort === 'reading') {
      zet(l.sleutel, l, l.titel, [['Open de les', l.adres]], [`website:leesbladen/${p}`, `website:antwoorden/${p}`]);
      zet(`leesbladen/${p}`, l, `Leesbladen: ${l.titel}`, [['Tekst (pdf)', `teksten/${p}-tekst.pdf`], ['Opdrachten (pdf)', `teksten/${p}-opdrachten.pdf`], ['Lesplan (pdf)', `teksten/${p}-les.pdf`]]);
      zet(`antwoorden/${p}`, l, `Antwoorden: ${l.titel}`, [['Antwoorden (pdf)', `teksten/${p}-antwoorden.pdf`]]);
    } else {
      const map = `schrijven/${p.split('-')[0]}/${p}`;
      zet(l.sleutel, l, l.titel, [['Open de les', l.adres]], [`website:schrijfbladen/${p}`]);
      zet(`schrijfbladen/${p}`, l, `Hand-out en presentatie: ${l.titel}`, [['Hand-out (pdf)', `${map}-handout.pdf`], ['Hand-out (Word)', `${map}-handout.docx`], ['Presentatie (PowerPoint)', `${map}-presentatie.pptx`]]);
    }
  }
  return (website_items = uit);
}
const vastItem = (v) => ({ sleutel: v.sleutel, soort: v.sleutel.split(':')[0], type: v.sleutel.startsWith('tool:') ? 'Tool' : 'Verzameling', naam: v.wat && v.wat !== v.naam ? `${R.regel(v.sleutel).naam || v.naam}: ${v.wat.toLowerCase()}` : R.regel(v.sleutel).naam || v.naam, extra: v.uitleg, niveau: '', vaardigheid: v.vaardigheid ?? '', status: v.nog ? 'Nog niet gebouwd' : v.aantal ? `${v.aantal} op de website` : 'Werkt', nog: Boolean(v.nog), links: v.nog ? [] : [[v.knop, v.adres]], bijlagen: [], standaardnaam: v.naam });
function lesItem(b) {
  const w = JSON.parse(b.gegevens ?? b.werk);
  return { sleutel: `les:${b.id}`, soort: 'les', type: LESTYPE[w.vorm], naam: b.gegevens ? w.titel : b.titel, extra: w.onderwerp, niveau: b.niveau, vaardigheid: w.vaardigheden.join(', '), status: Bibliotheek.STATUS[b.status], online: Boolean(b.versie_id) && b.status !== 'gearchiveerd' && !b.uit, les: b.id, vorm: w.vorm, links: [], bijlagen: w.bestanden.map((id) => rij('SELECT groep_id AS g FROM bestanden WHERE id = ?', id)?.g).filter(Boolean).map((g) => `bestand:${g}`), notities: Boolean(w.docent), vragen: w.vragen.length > 0 };
}
// Lespakketten en hun bestanden staan hier niet bij. Die stel je in bij de docentenbibliotheek.
const LESSEN = `SELECT b.*, v.gegevens, c.uit FROM bibliotheek b JOIN categorieen c ON c.id = b.categorie_id AND NOT ${Bibliotheek.IS_PAKKET} LEFT JOIN bibliotheekversies v ON v.id = b.versie_id`;
const bestandItem = (b) => ({ sleutel: `bestand:${b.groep_id}`, soort: 'bestand', type: `Bestand (${b.soort})`, naam: b.naam, extra: b.doelgroep === 'docent' ? 'Alleen voor docenten' : 'Voor leerlingen', niveau: '', vaardigheid: '', status: b.gearchiveerd_op ? 'Gearchiveerd' : 'In gebruik', online: !b.gearchiveerd_op, bestand: b.id, docent: b.doelgroep === 'docent', links: [], bijlagen: [] });
const BESTANDEN = 'SELECT b.* FROM bestanden b WHERE b.versie = (SELECT MAX(x.versie) FROM bestanden x WHERE x.groep_id = b.groep_id)';
// Eén onderdeel. Bestaat de sleutel niet, dan is er ook niets in te stellen.
function item(sleutel) {
  const [soort] = String(sleutel ?? '').split(':'), id = String(sleutel ?? '').slice(soort.length + 1);
  if (R.vast.has(sleutel)) return vastItem(R.vast.get(sleutel));
  const uit = soort === 'website' ? websiteitems().get(sleutel) : soort === 'les' ? (() => { const b = rij(`${LESSEN} WHERE b.id = ?`, id); return b && lesItem(b); })() : soort === 'bestand' ? (() => { const b = rij(`${BESTANDEN} AND b.groep_id = ?`, id); return b && !Bibliotheek.inPakket(b.id) && bestandItem(b); })() : null;
  if (!uit) throw nietGevonden();
  return uit;
}
// De functies voor scholen horen bij de prijslijst. Je ziet ze hier wel, maar je verandert ze bij "Prijzen en pakketten".
function functieitems() {
  const { pakketten } = Prijzen.geldig();
  return Object.entries(Functies.FUNCTIES).map(([sleutel, f]) => { const eerste = Functies.VOLGORDE.find((p) => pakketten.find((x) => x.sleutel === p)?.functies.includes(sleutel)); return { sleutel: `functie:${sleutel}`, soort: 'functie', type: 'Schoolfunctie', naam: f.naam, extra: 'Via het contract van de school', niveau: '', vaardigheid: '', status: f.nog ? 'Nog niet gebouwd' : 'Werkt', nog: Boolean(f.nog), pakket: eerste ?? null, doelgroep: f.voor === 'docent' ? 'docenten' : f.voor === 'leerling' ? 'leerlingen' : 'iedereen' }; });
}

const kortTijdelijk = (r) => r.tijdelijk && r.tot > nu() ? { stand: r.tijdelijk, van: r.van, tot: r.tot, loopt: R.isTijdelijk(r, nu()) } : null;
function alsRij(i, r) {
  if (i.soort === 'functie') return { sleutel: i.sleutel, naam: i.naam, extra: i.extra, type: i.type, status: i.status, doelgroep: i.doelgroep, normaal: i.pakket, volgt: false, tijdelijk: null, vast: true };
  const s = R.standVan(i.sleutel, nu(), r);
  return { sleutel: i.sleutel, naam: i.naam, extra: i.extra, type: i.type, niveau: i.niveau, status: i.status, doelgroep: r.doelgroep, normaal: s.normaal, volgt: s.volgt, nu: s.stand, tijdelijk: kortTijdelijk(r), menu: r.menu, eigen: r.revisie > 0 };
}
const PER = 25;
function lijst(ik, vraag) {
  eis(ik, 'aanbod');
  const zoek = kaal(String(vraag.zoek ?? '').trim()).slice(0, 80), regels = R.alles(), soort = Object.hasOwn(SOORTEN, vraag.soort ?? '') ? vraag.soort : '';
  // De ruim 1300 losse onderdelen van de website zie je als je daarop filtert, als je zoekt, of als je er een eigen regel voor hebt gemaakt
  const bron = [
    ...(!soort || ['tool', 'verzameling'].includes(soort) ? R.VAST.map(vastItem) : []), ...(!soort || soort === 'les' ? rijen(`${LESSEN} ORDER BY b.titel COLLATE NOCASE`).map(lesItem) : []), ...(!soort || soort === 'bestand' ? rijen(`${BESTANDEN} ORDER BY b.naam COLLATE NOCASE`).filter((b) => !Bibliotheek.inPakket(b.id)).map(bestandItem) : []),
    ...(!soort || soort === 'website' ? [...websiteitems().values()].filter((i) => soort || zoek || regels.has(i.sleutel)) : []), ...(!soort || soort === 'functie' ? functieitems() : []),
  ];
  const alle = bron.filter((i) => (!soort || i.soort === soort) && (!zoek || kaal(`${i.naam} ${i.extra} ${i.type}`).includes(zoek)) && (vraag.status === 'archief' ? i.status === 'Gearchiveerd' : i.status !== 'Gearchiveerd')).map((i) => alsRij(i, i.soort === 'functie' ? null : regels.get(i.sleutel) ?? R.standaard(i.sleutel)))
    .filter((r) => (!vraag.toegang || (vraag.toegang === 'tijdelijk' ? r.tijdelijk : r.normaal === vraag.toegang)) && (!vraag.doelgroep || r.doelgroep === vraag.doelgroep));
  const blad = Math.min(Math.max(Number(vraag.blad) || 1, 1), Math.max(1, Math.ceil(alle.length / PER)));
  return { rijen: alle.slice((blad - 1) * PER, blad * PER), totaal: alle.length, blad, per: PER };
}


// ==================== EEN NIEUWE INSTELLING LEZEN ====================

// Welke keuzes zijn er bij dit onderdeel? Staat er een reden bij, dan kan die keuze niet.
function keuzes(i) {
  const dicht = R.ondergrens(i.sleutel) !== 'open' ? (R.isAntwoord(i.sleutel) ? 'Antwoorden kun je niet openbaar maken.' : 'Een docentbestand kun je niet openbaar maken.') : '';
  return [...(i.soort === 'website' ? [['volgt', `Zelfde als de hele verzameling (${R.STANDEN[R.standVan(R.verzamelingVan(i.sleutel)).normaal]})`, '']] : []), ...Object.entries(R.STANDEN).map(([stand, naam]) => [stand, naam, R.plek(stand) < R.plek('essential') ? dicht : ''])];
}
function leesRegel(i, body = {}) {
  const oud = R.regel(i.sleutel), mogelijk = keuzes(i);
  const kan = (stand, naam) => { const k = mogelijk.find(([s]) => s === stand); if (!k) throw mis(`Kies een geldige waarde bij: ${naam}.`); if (k[2]) throw mis(k[2]); return stand; };
  const normaal = body.normaal === oud.normaal ? oud.normaal : kan(body.normaal, 'normale toegang');
  const uit = { normaal, tijdelijk: null, van: null, tot: null, menu: body.menu !== false, doelgroep: kies(body.doelgroep ?? oud.doelgroep, Object.keys(R.DOELGROEPEN), 'doelgroep'), naam: ['tool', 'verzameling'].includes(i.soort) ? veld(body.naam, 'weergavenaam', { max: 40, leeg: true }) : '' };
  if (uit.naam === i.standaardnaam) uit.naam = '';
  if (R.isDocentbestand(i.sleutel)) uit.doelgroep = 'docenten';
  if (body.tijdelijk) {
    uit.tijdelijk = kan(kies(body.tijdelijk, ['open', 'account'], 'tijdelijke toegang'), 'tijdelijke toegang');
    const zelfde = oud.tijdelijk && body.van === naarLokaal(oud.van, ZONE);   // een actie die al loopt, houdt zijn begin
    uit.van = zelfde ? oud.van : body.van ? naarGetal(String(body.van), ZONE) : null;   // leeg betekent: meteen
    uit.tot = naarGetal(String(body.tot ?? ''), ZONE);
    if (!uit.tot) throw mis('Kies wanneer de tijdelijke actie stopt.');
    if (uit.tot <= nu()) throw mis('Het einde van de actie ligt al in het verleden. Kies een later moment.');
    if (uit.van !== null && !zelfde && uit.van < nu() - 60000) throw mis('Het begin van de actie ligt al in het verleden. Kies een later moment, of laat het leeg om meteen te beginnen.');
    if (uit.tot <= (uit.van ?? nu())) throw mis('Het einde van de actie moet na het begin liggen.');
    const vast = R.standVan(i.sleutel, nu(), { ...oud, ...uit, tijdelijk: null }).normaal;
    if (R.plek(uit.tijdelijk) >= R.plek(vast)) throw mis(`Een tijdelijke actie heeft geen zin: de normale toegang is al “${R.STANDEN[vast]}”.`);
  }
  return uit;
}
const VELDEN = ['normaal', 'tijdelijk', 'van', 'tot', 'menu', 'doelgroep', 'naam'];
const stukje = (r) => Object.fromEntries(VELDEN.map((k) => [k, r[k]]));
const isGelijk = (a, b) => JSON.stringify(stukje(a)) === JSON.stringify(stukje(b));
const noem = (sleutel, stand) => (stand === 'volgt' ? `Zelfde als de hele verzameling (${R.STANDEN[R.regel(R.verzamelingVan(sleutel)).normaal]})` : R.STANDEN[stand]);
const actie = (r) => (r.tijdelijk ? `${R.STANDEN[r.tijdelijk]} van ${r.van ? toonTijd(r.van) : 'nu'} tot ${toonTijd(r.tot)}` : 'Geen');
// Wat is er anders? Dit staat in de voorvertoning, in de bevestiging en in de geschiedenis.
function verschil(i, a, b) {
  const uit = [];
  if (a.normaal !== b.normaal) uit.push(['Normale toegang', noem(i.sleutel, a.normaal), noem(i.sleutel, b.normaal)]);
  if (actie(a) !== actie(b)) uit.push(['Tijdelijk gratis', actie(a), actie(b)]);
  if (a.doelgroep !== b.doelgroep) uit.push(['Doelgroep', R.DOELGROEPEN[a.doelgroep], R.DOELGROEPEN[b.doelgroep]]);
  if (a.menu !== b.menu) uit.push(['Op de pagina “Gratis tools & lessen”', a.menu ? 'Tonen als het gratis is' : 'Niet tonen', b.menu ? 'Tonen als het gratis is' : 'Niet tonen']);
  if (a.naam !== b.naam) uit.push(['Weergavenaam', a.naam || i.standaardnaam, b.naam || i.standaardnaam]);
  return uit;
}


// ==================== DE VOORVERTONING ====================

// Deze kijkers zijn verzonnen. De server gebruikt voor hen precies dezelfde regel als voor echte mensen.
const kijker = (naam, k) => ({ naam, k: { in: true, docent: false, school: false, rang: -1, afspraken: [], ...k } });
const KIJKERS = [
  kijker('Bezoeker zonder account', { in: false }), kijker('Gratis account, leerling', {}), kijker('Gratis account, docent', { docent: true }), kijker('Docent, school zonder licentie', { docent: true, school: true }),
  ...Functies.VOLGORDE.map((p, rang) => kijker(`Docent met ${Functies.PAKKETNAAM[p]}`, { docent: true, school: true, rang })), kijker('Leerling van een school met Essential', { school: true, rang: 0 }),
];
const NEE = { inloggen: (s) => (s.stand === 'account' ? 'Nee, eerst een account' : 'Nee, niet openbaar'), doelgroep: () => 'Nee, alleen voor docenten', school: () => 'Nee, alleen voor scholen', licentie: () => 'Nee, geen geldige licentie', pakket: (s) => `Nee, hoort bij ${Functies.PAKKETNAAM[s.normaal]}` };
const JA = { open: 'Ja, gratis', account: 'Ja, gratis met account', pakket: 'Ja, via het pakket' };
function cel(i, { naam, k }, r, moment) {
  const s = R.standVan(i.sleutel, moment, { sleutel: i.sleutel, ...r }), uit = R.pas(k, s, r.doelgroep);
  // Een les of bestand uit de bibliotheek krijgt een leerling van de docent, tenzij het gratis is
  if (uit.reden === 'pakket' && uit.mag && !k.docent && ['les', 'bestand'].includes(i.soort)) return { mag: false, tekst: 'Alleen als de docent het klaarzet' };
  return { mag: uit.mag, tekst: uit.mag ? JA[uit.reden] : NEE[uit.reden](s), naam };
}
function voorvertoning(i, oud, nieuw) {
  const t = nu(), kolommen = [['Nu', oud, t]];
  if (nieuw) { if (nieuw.tijdelijk) kolommen.push(['Tijdens de actie', { ...nieuw, van: t, tot: t + 1 }, t], [nieuw.van && nieuw.van > t ? 'Voor en na de actie' : 'Na de actie', { ...nieuw, tijdelijk: null }, t]); else kolommen.push(['Na publiceren', nieuw, t]); }
  const rijtjes = KIJKERS.map((k) => ({ wie: k.naam, cellen: kolommen.map(([, r, moment]) => cel(i, k, r, moment)) }));
  if (['les', 'bestand'].includes(i.soort)) rijtjes.push({ wie: 'Leerling met een klasopdracht', cellen: kolommen.map(() => ({ mag: true, tekst: i.docent ? 'Nee, alleen voor docenten' : 'Ja, wat klaarstaat blijft', ...(i.docent && { mag: false }) })) });
  return { kolommen: kolommen.map(([naam]) => naam), rijen: rijtjes, concept: ['les', 'bestand'].includes(i.soort) && !i.online ? `Dit onderdeel is nu “${i.status}”. Zolang dat zo is, kan niemand het openen. De tabel laat zien wat er geldt zodra het gepubliceerd is.` : i.nog ? 'Dit onderdeel is nog niet gebouwd. Bezoekers zien alleen dat het later komt.' : null };
}
// Welke bijlagen horen erbij, en gaan die mee? Het antwoord is altijd: alleen als je ze zelf ook vrijgeeft.
function bijlagen(i) {
  const uit = i.bijlagen.map((sleutel) => { const b = item(sleutel), s = R.standVan(sleutel), vrij = R.plek(s.stand) < R.plek('essential'); return { sleutel, naam: b.naam, stand: R.STANDEN[s.stand], mee: vrij, uitleg: vrij ? 'Dit staat zelf ook op gratis.' : b.docent || R.isAntwoord(sleutel) ? 'Blijft altijd dicht voor bezoekers.' : 'Gaat niet mee. Dit heeft een eigen instelling.' }; });
  if (i.soort === 'les' && i.vragen) uit.push({ naam: 'Antwoordsleutel', mee: false, stand: 'Alleen docenten met een licentie', uitleg: 'Blijft op de server. Een bezoeker ziet na het nakijken alleen goed of fout, met uitleg.' });
  if (i.notities) uit.push({ naam: 'Aanwijzingen voor de docent', mee: false, stand: 'Alleen docenten met een licentie', uitleg: 'Gaat nooit mee met een gratis les.' });
  return uit;
}
// Welke scholen houden toegang door een bestaande afspraak, als de normale toegang strenger wordt?
function afspraken(sleutel, normaal) {
  const uit = new Set();
  for (const s of rijen("SELECT s.id, s.naam FROM scholen s WHERE s.gearchiveerd_op IS NULL AND (s.aanbod = 'gratis' OR EXISTS (SELECT 1 FROM contracten c WHERE c.school_id = s.id AND c.status = 'actief' AND c.start_op <= ? AND c.eind_op >= ?)) ORDER BY s.naam", vandaag(), vandaag())) {
    for (const v of [null, ...rijen('SELECT id FROM vestigingen WHERE school_id = ?', s.id).map((x) => x.id)]) { const k = R.kijkerVan({ rol: 'docent', schoolId: s.id, vestigingId: v }); if (k.rang >= 0 && k.rang < R.plek(normaal) - R.PAKKET && R.afspraakBij(k, sleutel)) uit.add(s.naam); }
  }
  return [...uit];
}
const waarschuwing = (i) => [
  ...(['website', 'verzameling'].includes(i.soort) || i.sleutel.startsWith('tool:generator') ? ['Deze instelling werkt op de schoolserver. Dezelfde bestanden staan ook op je openbare website op GitHub Pages. Daar zijn ze voor iedereen te downloaden, wat je hier ook kiest. Wil je ze echt afschermen, dan moeten ze daar eerst weg.'] : []),
  ...(i.type === 'Websiteles' || ['verzameling:grammar', 'verzameling:reading', 'verzameling:writing'].includes(i.sleutel) ? ['Een websiteles kijkt zichzelf na in de browser. De antwoorden zitten daarom in het lesbestand.'] : []),
  ...(i.nog ? ['Dit onderdeel bestaat nog niet. Je kunt de naam en de toegang alvast instellen. Er staat nog geen werkende knop op de website.'] : []),
];

function bekijk(ik, sleutel) {
  eis(ik, 'aanbod');
  const i = item(sleutel), r = R.regel(i.sleutel), s = R.standVan(i.sleutel);
  return {
    sleutel: i.sleutel, soort: i.soort, type: i.type, naam: i.naam, extra: i.extra, status: i.status, online: i.online !== false, nog: Boolean(i.nog), les: i.les ?? null, bestandId: i.bestand ?? null, links: i.links, standaardnaam: i.standaardnaam ?? null, nu: s.stand, normaalNu: s.normaal,
    regel: { ...stukje(r), van: naarLokaal(r.van, ZONE), tot: naarLokaal(r.tot, ZONE), revisie: r.revisie }, tijdelijk: kortTijdelijk(r), verlopen: Boolean(r.tijdelijk) && r.tot <= nu(), keuzes: keuzes(i), doelgroepen: R.isDocentbestand(i.sleutel) ? [['docenten', 'Docenten']] : Object.entries(R.DOELGROEPEN),
    voorvertoning: voorvertoning(i, r), bijlagen: bijlagen(i), waarschuwingen: waarschuwing(i), geschiedenis: geschiedenis(i),
  };
}
// Wat gebeurt er als ik dit publiceer? Er verandert nog niets.
function voorbeeld(ik, { sleutel, regel }) {
  eis(ik, 'aanbod');
  const i = item(sleutel), oud = R.regel(i.sleutel), nieuw = leesRegel(i, regel);
  return { voorvertoning: voorvertoning(i, oud, nieuw), verschil: verschil(i, oud, nieuw), bijlagen: bijlagen(i) };
}
function geschiedenis(i) {
  return rijen('SELECT w.*, u.name AS naam FROM toegangswijzigingen w LEFT JOIN user u ON u.id = w.door WHERE w.sleutel = ? ORDER BY w.nr DESC LIMIT 50', i.sleutel).map((w) => { const voor = { ...R.standaard(i.sleutel), ...JSON.parse(w.voor) }, na = { ...R.standaard(i.sleutel), ...JSON.parse(w.na) }; return { nr: w.nr, op: w.gemaakt, door: w.naam ?? 'onbekend', notitie: w.notitie, herstelt: w.herstelt, verschil: verschil(i, voor, na) }; });
}


// ==================== PUBLICEREN EN TERUGDRAAIEN ====================

function gevolgenVan(i, oud, nieuw) {
  const uit = verschil(i, oud, nieuw).map(([wat, a, b]) => `${wat}: eerst “${a}”, straks “${b}”.`), wordt = R.standVan(i.sleutel, nu(), { sleutel: i.sleutel, ...nieuw, ...(nieuw.tijdelijk && { van: nieuw.van ?? nu() - 1 }) });
  const online = i.online !== false && !i.nog, straks = nieuw.tijdelijk === 'open' || wordt.normaal === 'open', was = R.standVan(i.sleutel, nu(), oud);
  if (straks && was.stand !== 'open') uit.push(online ? 'Iedereen op internet kan dit onderdeel dan openen, ook zonder account.' : `Dit onderdeel is nu “${i.status}”. Pas als het klaar en gepubliceerd is, kan iedereen het openen.`);
  if (nieuw.tijdelijk) uit.push('Na het einde geldt vanzelf weer de normale toegang. Daar hoef je niets voor te doen.');
  if (i.bijlagen.length || i.vragen || i.notities) uit.push('Bijlagen, antwoorden en aanwijzingen voor de docent gaan niet mee. Die hebben een eigen instelling.');
  if (i.soort === 'verzameling' && straks && was.normaal !== 'open') uit.push(`Dit geldt voor alle ${R.vast.get(i.sleutel).aantal} onderdelen in deze verzameling, behalve waar je zelf iets anders hebt gekozen.`);
  if (R.plek(wordt.normaal) > R.plek(was.normaal)) {
    const houden = R.plek(wordt.normaal) > R.PAKKET ? afspraken(i.sleutel, wordt.normaal) : [];
    if (houden.length) uit.push(`${tel(houden.length, 'school houdt', 'scholen houden')} toegang, omdat dit al bij hun afspraak hoorde: ${houden.slice(0, 5).join(', ')}${houden.length > 5 ? ' en andere' : ''}.`);
    uit.push('Opdrachten die al in een klas klaarstaan, en werk dat al is ingeleverd, blijven gewoon bestaan.');
  }
  uit.push('Prijzen, contracten en leerlingplaatsen veranderen niet.');
  return uit;
}
function schrijf(ik, i, oud, nieuw, notitie, herstelt = null) {
  const t = nu(), w = { ...stukje(oud), ...nieuw, ...(nieuw.tijdelijk && { van: nieuw.van ?? t }) }, revisie = oud.revisie + 1;
  doe(`INSERT INTO toegangsregels (sleutel, normaal, tijdelijk, van, tot, menu, doelgroep, naam, revisie, gewijzigd, door) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (sleutel) DO UPDATE SET normaal = excluded.normaal, tijdelijk = excluded.tijdelijk, van = excluded.van, tot = excluded.tot, menu = excluded.menu, doelgroep = excluded.doelgroep, naam = excluded.naam, revisie = excluded.revisie, gewijzigd = excluded.gewijzigd, door = excluded.door`,
  i.sleutel, w.normaal, w.tijdelijk, w.van, w.tot, w.menu ? 1 : 0, w.doelgroep, w.naam, revisie, t, ik.id);
  doe('INSERT INTO toegangswijzigingen (sleutel, voor, na, notitie, herstelt, gemaakt, door) VALUES (?, ?, ?, ?, ?, ?, ?)', i.sleutel, JSON.stringify(stukje(oud)), JSON.stringify(stukje(w)), notitie, herstelt, t, ik.id);
  return { voor: stukje(oud), na: stukje(w), uit: { ok: true, revisie } };
}
// Welke instelling zetten we terug? Standaard die van voor de laatste wijziging. Of een oudere, die je zelf kiest in de geschiedenis.
function teHerstellen(i, nr) {
  const w = nr ? rij('SELECT * FROM toegangswijzigingen WHERE sleutel = ? AND nr = ?', i.sleutel, Number(nr) || 0) : rij('SELECT * FROM toegangswijzigingen WHERE sleutel = ? ORDER BY nr DESC LIMIT 1', i.sleutel);
  if (!w) return null;
  const r = { ...stukje(R.standaard(i.sleutel)), ...JSON.parse(w.voor) }, voorbij = Boolean(r.tijdelijk) && r.tot <= nu();
  return { nr: w.nr, voorbij, regel: voorbij ? { ...r, tijdelijk: null, van: null, tot: null } : r };
}
voegToe({
  'toegang-wijzigen': {
    reden: false,
    kijk(ik, { sleutel, regel, revisie }) {
      eis(ik, 'aanbod');
      const i = item(sleutel), oud = R.regel(i.sleutel);
      eisRevisie(oud, revisie);
      const nieuw = leesRegel(i, regel), anders = !isGelijk(oud, nieuw);
      return { titel: 'Toegang wijzigen', knop: 'Wijziging publiceren', object: { soort: 'toegang', id: i.sleutel, naam: i.naam }, gevolgen: anders ? gevolgenVan(i, oud, nieuw) : [], herstel: 'Ja. Kies “Vorige instelling herstellen”.', kan: anders, waarom: 'Er is niets veranderd.' };
    },
    doe(ik, { sleutel, regel, notitie }) { const i = item(sleutel); return schrijf(ik, i, R.regel(i.sleutel), leesRegel(i, regel), veld(notitie, 'notitie', { max: 300, leeg: true })); },
  },
  'toegang-herstellen': {
    reden: false,
    kijk(ik, { sleutel, nr }) {
      eis(ik, 'aanbod');
      const i = item(sleutel), oud = R.regel(i.sleutel), h = teHerstellen(i, nr), dicht = h && R.ondergrens(i.sleutel) !== 'open' && [h.regel.normaal, h.regel.tijdelijk].some((s) => s && s !== 'volgt' && R.plek(s) < R.PAKKET);
      const kan = Boolean(h) && !dicht && !isGelijk(oud, h.regel);
      return { titel: 'Vorige instelling herstellen', knop: 'Herstel deze instelling', object: { soort: 'toegang', id: i.sleutel, naam: i.naam }, gevolgen: kan ? [...gevolgenVan(i, oud, h.regel), ...(h.voorbij ? ['De tijdelijke actie van toen is al voorbij. Die komt niet terug.'] : [])] : [], herstel: 'Ja. Deze stap komt ook in de geschiedenis te staan.', kan, waarom: !h ? 'Er is nog niets veranderd bij dit onderdeel.' : dicht ? 'Antwoorden en docentbestanden kunnen niet meer openbaar worden.' : 'De instelling is nu al hetzelfde.' };
    },
    doe(ik, { sleutel, nr, notitie }) { const i = item(sleutel), h = teHerstellen(i, nr); return schrijf(ik, i, R.regel(i.sleutel), h.regel, veld(notitie, 'notitie', { max: 300, leeg: true }), h.nr); },
  },
});


// ==================== CONTROLEER TOEGANG ====================

// Legt uit waarom iemand dit onderdeel wel of niet kan openen. "wie" is een gebruikersnaam, of leeg voor een bezoeker.
// Het antwoord komt uit dezelfde controle die de server bij een echte aanvraag gebruikt.
function controleer(ik, sleutel, naam) {
  eis(ik, 'aanbod');
  const i = item(sleutel), r = R.regel(i.sleutel), s = R.standVan(i.sleutel), stappen = [], zet = (stap, stand, uitleg, oplossing = '') => stappen.push({ naam: stap, stand, uitleg, oplossing });
  const zoek = String(naam ?? '').trim().toLowerCase(), u = zoek ? rij(`SELECT u.id, u.username AS gebruikersnaam, p.rol, p.school_id AS schoolId, p.vestiging_id AS vestigingId, s.naam AS school, (p.actief = 1 AND p.geblokkeerd_op IS NULL AND s.geblokkeerd_op IS NULL AND s.gearchiveerd_op IS NULL) AS open, e.soort, e.geblokkeerd_op AS dicht, m.actief AS medewerker
    FROM user u LEFT JOIN profielen p ON p.gebruiker_id = u.id LEFT JOIN scholen s ON s.id = p.school_id LEFT JOIN persoonlijk e ON e.gebruiker_id = u.id LEFT JOIN medewerkers m ON m.gebruiker_id = u.id WHERE u.username = ?`, zoek) : null;
  if (zoek && !u) throw weiger(404, 'niet-gevonden', 'Er is geen account met deze gebruikersnaam.');
  const inlog = !u ? null : u.rol ? Boolean(u.open) : u.soort ? !u.dicht : u.medewerker === 1;
  const wie = u && inlog ? { id: u.id, rol: u.rol ?? (u.soort ? 'persoonlijk' : null), soort: u.soort ?? undefined, schoolId: u.schoolId, vestigingId: u.vestigingId } : null, k = R.kijkerVan(wie), uit = R.beoordeel(wie, i.sleutel, { kijker: k });

  if (i.online === false) zet('Publicatie', 'fout', `Dit onderdeel is “${i.status}”. Niemand kan het openen.`, 'Publiceer het eerst.'); else if (i.nog) zet('Publicatie', 'fout', 'Dit onderdeel is nog niet gebouwd.', 'Dit komt later.'); else zet('Publicatie', 'goed', i.soort === 'les' ? 'De les is gepubliceerd.' : 'Dit onderdeel is beschikbaar.');
  const module = i.soort === 'les' || i.soort === 'bestand' ? 'library' : null, uitgezet = module && !Instellen.lees('modules').aan.includes(module);
  if (uitgezet) zet('Module', 'fout', 'De module “Bibliotheek” staat uit voor iedereen.', 'Zet de module weer aan bij Instellingen.');
  zet('Algemene instelling', 'goed', `Normaal: ${R.STANDEN[s.normaal]}.${s.volgt ? ' Dat komt van de hele verzameling.' : ''}${s.stand !== s.normaal ? ` Nu tijdelijk: ${R.STANDEN[s.stand]}, tot ${toonTijd(s.tot)}.` : ''}`);
  if (!u) zet('Account', s.stand === 'open' ? 'n.v.t.' : 'fout', s.stand === 'open' ? 'Een account is niet nodig.' : 'Deze bezoeker is niet ingelogd.', s.stand === 'account' ? 'Een gratis account is genoeg.' : s.stand === 'open' ? '' : 'Log in met een account van een school met het goede pakket.');
  else zet('Account', inlog ? 'goed' : s.stand === 'open' ? 'let op' : 'fout', !inlog ? 'Dit account is gesloten of geblokkeerd. Voor de server is dit een gewone bezoeker.' : u.rol ? `Is ${u.rol} op ${u.school}.` : u.soort ? `Is een gratis persoonlijk account (${u.soort}). Dit account hoort niet bij een school.` : 'Is een medewerker van het platform, zonder school.');
  zet('Doelgroep', uit.reden === 'doelgroep' ? 'fout' : 'goed', s.stand === 'open' ? `Bedoeld voor: ${R.DOELGROEPEN[r.doelgroep].toLowerCase()}. Bij “Gratis zonder account” kan iedereen het openen.` : `Bedoeld voor: ${R.DOELGROEPEN[r.doelgroep].toLowerCase()}.`);
  const vrij = R.plek(s.stand) < R.PAKKET, afspraak = u && !vrij && k.rang + R.PAKKET < R.plek(s.normaal) ? R.afspraakBij(k, i.sleutel) : null;
  if (vrij) zet('Pakket', 'n.v.t.', 'Er is geen pakket nodig. Dit gebruikt ook geen leerlingplaats.');
  else if (!u || !k.school) zet('Pakket', 'fout', `Hier hoort een schoolpakket bij: ${R.STANDEN[s.normaal]}.`);
  else if (k.rang < 0) zet('Pakket', 'fout', u.rol === 'leerling' ? 'Er is geen geldig contract, of deze leerling heeft geen leerlingplaats.' : 'De school heeft nu geen geldig contract.', 'Bekijk de contracten van de school.');
  else zet('Pakket', k.rang + R.PAKKET >= R.plek(s.normaal) ? 'goed' : afspraak ? 'let op' : 'fout', k.afspraken.some((a) => a.alles) ? 'De school gebruikt het bestaande gratis aanbod. Dat telt als Professional.' : `De school heeft ${k.afspraken.map((a) => a.pakket).join(' en ')}.`, k.rang + R.PAKKET >= R.plek(s.normaal) || afspraak ? '' : `Nodig is: ${R.STANDEN[s.normaal]}.`);
  if (afspraak) zet('Bestaande afspraak', 'goed', `Dit onderdeel hoorde al bij ${afspraak.naam}. Die afspraak gaat voor op de algemene instelling, zolang hij loopt.`);

  // De echte controle van de server
  let mag = uit.mag && i.online !== false && !i.nog && !uitgezet, via = '';
  if (i.soort === 'les' && wie?.rol === 'leerling') {
    const versie = rij('SELECT versie_id AS v FROM bibliotheek WHERE id = ?', i.les).v, klas = klasMet(wie, i.les);
    if (klas) { mag = true; via = 'klas'; } else { mag = false; try { if (versie) { Bibliotheek.eisOefenen(wie, versie); mag = !uitgezet; } } catch { /* dicht */ } }
    zet('Klasopdracht', klas ? 'goed' : mag ? 'n.v.t.' : 'fout', klas ? `De docent heeft deze les klaargezet in ${klas}. Het werk van deze leerling blijft bewaard, ook als de toegang later verandert.` : 'Deze les staat niet klaar in een klas van deze leerling.', klas || mag ? '' : 'De docent kan de les klaarzetten.');
  }
  if (i.soort === 'bestand') {
    mag = rijen('SELECT * FROM bestanden WHERE groep_id = ? ORDER BY versie DESC', i.sleutel.slice(8)).some((b) => { try { Bibliotheek.eisBestand(wie, b); return true; } catch { return false; } });
    if (mag !== uit.mag) zet('Les of klas', mag ? 'goed' : 'fout', mag ? 'Dit bestand ging mee toen de les in de klas werd klaargezet. Dat blijft zo.' : i.docent ? 'Een docentbestand hoort bij een les. Daar is een geldig pakket voor nodig.' : wie?.rol === 'leerling' ? 'Een leerling krijgt dit bestand pas als het bij een les in de klas hoort.' : 'Dit bestand hoort nog niet bij een gepubliceerde les die deze persoon mag gebruiken.');
  }
  const fout = stappen.find((x) => x.stand === 'fout');
  return { naam: i.naam, wie: u ? { id: u.rol ? u.id : null, gebruikersnaam: u.gebruikersnaam } : null, mag, uitslag: mag ? (via === 'klas' ? 'Ja, via een klasopdracht.' : uit.reden === 'afspraak' ? 'Ja, door een bestaande afspraak.' : uit.reden === 'open' ? 'Ja, dit is gratis zonder account.' : uit.reden === 'account' ? 'Ja, dit is gratis met een account.' : 'Ja.') : `Nee. ${fout?.uitleg ?? 'Dit onderdeel is dicht.'}`, stappen };
}
const klasMet = (wie, les) => rij(`SELECT k.naam FROM klasleden l JOIN klassen k ON k.id = l.klas_id JOIN uitgaven u ON u.klas_id = k.id AND u.ingetrokken_op IS NULL AND u.start_op <= ? JOIN varianten v ON v.uitgave_id = u.id JOIN onderdelen o ON o.variant_id = v.id JOIN materiaal m ON m.id = o.materiaal_id AND m.module = 'library' JOIN bibliotheekversies x ON x.id = json_extract(m.bron, '$.versie') WHERE l.leerling_id = ? AND l.status = 'lid' AND x.les_id = ?`, nu(), wie.id, les)?.naam ?? null;


// ==================== DE VOORGESTELDE INDELING ====================

// Dit komt uit de opdracht. Het is een voorstel: er verandert niets voordat je zelf een onderdeel aanpast.
const VOORSTEL = {
  'tool:grade-berekenen': 'open', 'tool:grade-normering': 'account', 'tool:generator-werkblad': 'professional', 'tool:generator-tekst': 'professional', 'verzameling:grammar': 'essential', 'verzameling:reading': 'essential', 'verzameling:writing': 'essential', 'verzameling:listening': 'open', 'verzameling:taaldorp': 'open', 'verzameling:isk': 'open', 'verzameling:vocational': 'open',
  'verzameling:powerpoint': 'professional', 'verzameling:werkbladen': 'professional', 'verzameling:leesbladen': 'professional', 'verzameling:schrijfbladen': 'professional', 'verzameling:antwoorden': 'professional',
};
const VOORSTEL_FUNCTIES = { klasbeheer: 'essential', lessen: 'essential', opdrachten: 'essential', opslaan: 'essential', feedback: 'essential', voortgang: 'essential', toetsen: 'professional', rubrics: 'professional', generators: 'professional', werkbladen: 'professional', handouts: 'professional', powerpoints: 'professional', ai_schrijven: 'premium', ai_differentiatie: 'premium', analyses: 'premium' };
const ONTBREEKT = [['Een toets becijferen', 'professional', 'Een toets geeft nu punten. Die reken je zelf om in Grade Studio. Het cijfer staat nog niet vanzelf bij de toets.'], ['Cijferexport', 'professional', 'De cijfertabel uit Grade Studio kun je al bewaren. Een lijst met de cijfers van een klas is er nog niet.'], ['Resultatenoverzicht', 'professional', 'Er is nu een voortgangsoverzicht per klas. Dat hoort bij basisvoortgang (Essential).']];
function startindeling(ik) {
  eis(ik, 'aanbod');
  const functies = new Map(functieitems().map((f) => [f.sleutel.slice(8), f]));
  const lessen = rijen(`${LESSEN} WHERE b.herkomst LIKE 'openbaar voorbeeld%' ORDER BY b.gemaakt`).map((b) => ({ sleutel: `les:${b.id}`, les: b.id, naam: b.titel, niveau: b.niveau, status: Bibliotheek.STATUS[b.status], nu: R.STANDEN[R.standVan(`les:${b.id}`).stand] }));
  // Deze lessen hadden vroeger het vinkje "gratis voorbeeld". Dat gold alleen voor docenten met een account op een school.
  const oud = rijen(LESSEN).filter((b) => { try { return JSON.parse(b.gegevens ?? b.werk).gratis === true; } catch { return false; } }).map((b) => ({ sleutel: `les:${b.id}`, naam: b.titel }));
  return {
    onderdelen: Object.entries(VOORSTEL).map(([sleutel, voorstel]) => { const i = item(sleutel), s = R.standVan(sleutel); return { sleutel, naam: i.naam, status: i.status, nu: s.normaal, voorstel, gelijk: s.normaal === voorstel }; }),
    functies: Object.entries(VOORSTEL_FUNCTIES).map(([sleutel, voorstel]) => { const f = functies.get(sleutel); return { naam: f.naam, status: f.status, nu: f.pakket, voorstel, gelijk: f.pakket === voorstel }; }),
    ontbreekt: ONTBREEKT.map(([naam, voorstel, uitleg]) => ({ naam, voorstel, uitleg })), voorbeelden: lessen, oud, magLessen: require('./rechten').mag(ik, 'publicatie'),
  };
}
voegToe({
  'voorbeeldlessen-maken': {
    reden: false,
    kijk(ik) { eis(ik, 'aanbod'); eis(ik, 'publicatie'); const al = startindeling(ik).voorbeelden.length; return { titel: 'Voorbeeldlessen klaarzetten', knop: 'Maak twee concepten', object: { soort: 'les', id: null, naam: 'Twee openbare voorbeeldlessen' }, gevolgen: ['Er komen twee nieuwe lessen bij: een oefening over grammatica (A2) en een leesles (B1).', 'Ze staan op “Gratis zonder account”, maar het zijn concepten. Niemand ziet ze.', 'Jij controleert ze en publiceert ze zelf, in de lesbibliotheek.'], herstel: 'Ja. Je kunt een concept in het archief zetten.', kan: !al, waarom: 'De voorbeeldlessen staan al klaar.' }; },
    doe(ik) {
      const gemaakt = require('./voorbeeldlessen').map(({ titel, niveau, categorie, werk }) => { const { id } = Bibliotheek.zetNieuw(ik, { titel, niveau, categorie: Bibliotheek.eersteCategorie(categorie), werk: Bibliotheek.leesWerk(werk), herkomst: 'openbaar voorbeeld van English Hub' }), i = item(`les:${id}`), oud = R.regel(i.sleutel); schrijf(ik, i, oud, { ...stukje(oud), normaal: 'open' }, 'Klaargezet als openbaar voorbeeld'); return id; });
      return { na: { lessen: gemaakt.length }, uit: { ok: true, lessen: gemaakt } };
    },
  },
});


// ==================== WAT EEN BEZOEKER ZIET ====================

const bibliotheekAan = () => Instellen.lees('modules').aan.includes('library');
const naamVan = (sleutel) => R.regel(sleutel).naam || R.vast.get(sleutel).naam;
// Alles wat nu gratis is en in het menu mag. Zet je iets terug op een pakket, dan is het hier meteen weg.
function openbaar(ik = null) {
  const t = nu(), regels = R.alles(), mijn = new Set(ik ? rijen('SELECT sleutel FROM favorieten WHERE gebruiker_id = ?', ik.id).map((f) => f.sleutel) : []), uit = [];
  const zet = (sleutel, r, gegevens) => { const s = R.standVan(sleutel, t, r); if (r.menu && R.plek(s.stand) < R.PAKKET) uit.push({ sleutel, toegang: s.stand, tot: s.tot, voor: r.doelgroep, ...gegevens, favoriet: mijn.has(sleutel) }); };
  for (const v of R.VAST) {
    const r = regels.get(v.sleutel) ?? R.standaard(v.sleutel), soort = v.sleutel.split(':')[0], kop = `website:${v.sleutel.slice(12)}/`;
    const dicht = soort === 'verzameling' ? [...regels.values()].filter((x) => x.sleutel.startsWith(kop) && !R.isGratis(x.sleutel, t)).length : 0;
    zet(v.sleutel, r, { soort, naam: r.naam || v.naam, uitleg: v.uitleg, knop: v.knop, adres: v.adres, nog: Boolean(v.nog), voor: r.doelgroep === 'iedereen' ? v.voor : r.doelgroep, vaardigheid: v.vaardigheid ?? '', niveaus: v.niveaus ?? [], aantal: v.aantal ? v.aantal - dicht : null });
  }
  if (bibliotheekAan()) for (const x of Bibliotheek.online()) {
    const g = JSON.parse(x.gegevens), sleutel = `les:${x.les}`, r = regels.get(sleutel) ?? R.standaard(sleutel);
    zet(sleutel, r, { soort: 'les', type: LESTYPE[g.vorm], naam: g.titel, uitleg: g.leerdoel, taal: 'en', knop: g.vorm === 'bestanden' ? 'Bekijk de les' : 'Start de les', adres: `gratis-les.html?les=${x.les}`, niveaus: [g.niveau], vaardigheid: g.vaardigheden.join(', '), duur: g.duur });
  }
  for (const r of regels.values()) {
    if (r.sleutel.startsWith('bestand:') && bibliotheekAan()) { const id = Bibliotheek.vrijeVersies(r.sleutel.slice(8))[0], b = id && Bibliotheek.kortBestand(id); if (b && b.doelgroep === 'leerling') zet(r.sleutel, r, { soort: 'bestand', type: `Bestand (${b.soort})`, naam: b.naam.replace(/\.[a-z]+$/, ''), uitleg: '', knop: 'Download', adres: `/api/bestand/${b.id}`, niveaus: [], vaardigheid: '', grootte: b.grootte }); }
    // Eén les van de website, als de hele verzameling niet gratis is
    if (r.sleutel.startsWith('website:') && !R.isGratis(R.verzamelingVan(r.sleutel), t)) { const i = websiteitems().get(r.sleutel); if (i) zet(r.sleutel, r, { soort: 'website', type: i.type, naam: i.naam, uitleg: i.extra, taal: 'en', knop: i.links[0][0], adres: i.links[0][1], links: i.links, niveaus: [i.niveau], vaardigheid: i.vaardigheid }); }
  }
  // Een favoriet die nu niet meer gratis is, blijft bewaard. We zeggen alleen dat hij er nu niet bij staat.
  return { onderdelen: uit, ...(ik && { favorietenWeg: [...mijn].filter((s) => !uit.some((o) => o.sleutel === s)).length }) };
}
// Is er iets waarvoor een gratis account zin heeft? Zo niet, dan kan niemand er een maken.
const accountHeeftZin = () => openbaar().onderdelen.some((o) => !o.nog && (o.toegang === 'account' || o.soort !== 'tool'));

// Eén gratis les. Alleen de les zelf en de vrijgegeven bestanden. De antwoorden blijven op de server.
function les(ik, id) {
  const x = bibliotheekAan() && Bibliotheek.online().find((l) => l.les === String(id));
  if (!x) throw nietGevonden();
  const uit = R.eis(ik, `les:${x.les}`);
  if (R.plek(uit.stand) >= R.PAKKET && ik?.rol === 'leerling') throw nietGevonden();   // een leerling opent een gewone les via de klas
  return { x, g: JSON.parse(x.gegevens), uit };
}
function bekijkLes(ik, id) {
  const { x, g, uit } = les(ik, id), m = g.vorm === 'bestanden' ? null : Bibliotheek.alsMateriaal(g);
  if (m) delete m.inhoud.rubric;
  const bestanden = g.bestanden.map(Bibliotheek.kortBestand).filter((b) => { if (b?.doelgroep !== 'leerling') return false; try { Bibliotheek.eisBestand(ik, { ...b, groep_id: b.groep }); return true; } catch { return false; } }).map(({ groep: _g, doelgroep: _d, ...b }) => b);
  return { id: x.les, versie: x.versie, titel: g.titel, niveau: g.niveau, leerdoel: g.leerdoel, duur: g.duur, vorm: g.vorm, tot: uit.tot, soort: m?.soort ?? 'bestanden', inhoud: m?.inhoud ?? null, bestanden };
}
// Kijkt de ingevulde vragen na. Er wordt niets bewaard, en er gaat niets naar het logboek.
function kijkNa(ik, id, { antwoorden, versie }) {
  const { x, g } = les(ik, id);
  if (versie && versie !== x.versie) throw weiger(409, 'nieuwe-versie', 'Deze les is intussen verbeterd. Laad de pagina opnieuw.');
  if (!['lezen', 'vragen'].includes(g.vorm)) throw nietGevonden();
  const Nakijken = require('../nakijken'), m = Bibliotheek.alsMateriaal(g), eigen = Nakijken.keurAntwoorden(m, antwoorden), alles = Nakijken.maakUitslag(m, eigen, Nakijken.kijkNa(m, eigen).vragen, true);
  const vragen = Object.fromEntries(m.inhoud.vragen.filter((v) => Nakijken.isBeantwoord(v, eigen[v.id])).map((v) => [v.id, { goed: alles[v.id].goed, uitleg: alles[v.id].uitleg }]));
  return { vragen, goed: Object.values(vragen).filter((v) => v.goed).length, ingevuld: Object.keys(vragen).length, totaal: m.inhoud.vragen.length };
}

module.exports = { SOORTEN, lijst, bekijk, voorbeeld, controleer, startindeling, openbaar, accountHeeftZin, bekijkLes, kijkNa, item, naamVan, ZONE, toonDag };
