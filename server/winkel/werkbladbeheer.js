'use strict';

// Docentenbibliotheek, beheer: "Gratis werkbladen", en de keuze per bestand wie het mag openen.
//
// Een gratis werkblad kan door iedereen worden gedownload, ook door leerlingen. Daarom gaat er nooit vanzelf iets open:
//   1. de computer kijkt elke leerling-pdf na op antwoorden en verborgen inhoud (keuring.js)
//   2. dit overzicht laat per les zien wat er kan, en waarom iets niet kan
//   3. de eigenaar ziet eerst wat er verandert, en klikt dan zelf
// Elke handeling is terug te zetten. Koos de eigenaar bij een les zelf iets anders, dan slaat een handeling voor een hele collectie die over.

const { rij, rijen, doe } = require('../database');
const { nietGevonden, nu } = require('../hulp');
const { proef } = require('../instellingen');
const { mis, kies, tel, vandaag, maakCsv } = require('../admin/basis');
const Rechten = require('../admin/rechten');
const { leg } = require('../admin/logboek');
const { voegToe } = require('../admin/handelingen');
const Bronnen = require('./bronnen');
const Pakket = require('./pakket');
const Instel = require('./instel');
const Keuring = require('./keuring');
const C = require('./catalogus');

const eis = (ik) => Rechten.eis(ik, 'winkel');
const GROEPEN = { ...Object.fromEntries(Object.entries(Bronnen.COLLECTIES).map(([s, c]) => [s, c.naam])), eigen: 'Eigen losse lessen', pakket: 'Lespakketten' };
const UITKOMST = { gratis: 'Werkblad is gratis', klaar: 'Kan gratis', nakijken: 'Nog niet nagekeken', keuze: 'Je koos zelf iets anders', toets: 'Lijkt op een toets', gemengd: 'Leerling en docent in één pdf', verborgen: 'De pdf is niet goedgekeurd', geen: 'Geen aparte leerling-pdf' };
const DICHT = ['toets', 'gemengd', 'verborgen', 'geen'];
const LIJKT_TOETS = /toets(?!en)|proefwerk|examen|tentamen|vertrouwelijk/i;


// ==================== WAT KAN ER GRATIS? ====================

const leesWerk = (json) => { const w = JSON.parse(json); return { bestanden: w.bestanden ?? [], rollen: w.pakket?.rollen ?? {}, p: { ...Pakket.LEEG, ...w.pakket } }; };
const volgtBlad = (les, id) => Boolean(les.p.spreek && ['rol-a', 'rol-b'].includes(les.rollen[id]));
const zekerVan = (p) => Boolean(p.rechten?.akkoord && p.rechten?.maker);

// Het oordeel over één werkblad. We kijken hier niet opnieuw in de pdf, dat doet "Kijk de werkbladen na".
function oordeel(b, les, regel) {
  const keuze = regel?.toegang ?? null, u = Keuring.uitslag(b.afdruk);
  if (keuze && keuze !== 'gratis') return { soort: 'keuze', tekst: `Je koos “${Keuring.TOEGANG[keuze]}”.` };
  if (keuze === 'gratis' && u?.goed) return { soort: 'gratis', tekst: 'Iedereen kan deze pdf openen.' };
  if (LIJKT_TOETS.test(`${les.titel} ${b.naam}`)) return { soort: 'toets', tekst: 'In de naam staat “toets”, “examen” of zoiets. Kies dit alleen zelf, bij de les.' };
  if (!u) return { soort: 'nakijken', tekst: 'De computer heeft deze pdf nog niet nagekeken.' };
  if (u.goed) return { soort: 'klaar', tekst: 'Alleen leerlingpagina’s, en er zit niets in verborgen.' };
  return { soort: u.redenen.some((r) => ['docentblad', 'zelfdeblad'].includes(r)) ? 'gemengd' : 'verborgen', tekst: Keuring.redenen(u).join(' ') };
}
// Alle lessen en pakketten die niet in het archief staan
function alles() {
  const regels = Keuring.alleRegels(), leeg = new Map(), uit = [];
  for (const r of rijen("SELECT b.id, b.titel, b.niveau, b.status, b.werk, v.gegevens, s.collectie, a.gratis, a.slug, a.ingetrokken_op FROM bibliotheek b LEFT JOIN bibliotheekversies v ON v.id = b.versie_id LEFT JOIN winkel_bronnen s ON s.les_id = b.id LEFT JOIN winkel_aanbod a ON a.les_id = b.id WHERE json_extract(b.werk, '$.vorm') = 'pakket' AND b.status <> 'gearchiveerd' ORDER BY b.titel, b.rowid")) {
    const nuOnline = r.status === 'gepubliceerd' && r.gegevens ? leesWerk(r.gegevens) : null, werk = leesWerk(r.werk), hier = regels.get(r.id) ?? leeg, plaatsen = [nuOnline, werk].filter(Boolean);
    // Het werkblad dat online staat, en het werkblad in je werkversie. Meestal is dat hetzelfde bestand.
    const bladen = new Map(); for (const l of plaatsen) for (const id of l.bestanden) if (l.rollen[id] === 'werkblad-pdf' && !bladen.has(id)) { const b = Pakket.bestandRij(id); if (b && b.doelgroep === 'leerling') bladen.set(id, { b, ...oordeel(b, r, hier.get(id)), was: hier.get(id)?.toegang ?? null }); }
    const lijst = [...bladen.values()], eerste = lijst.find((x) => x.soort !== 'gratis') ?? lijst[0], toon = nuOnline ?? werk;
    // Wat blijft er te koop als het werkblad gratis is?
    // De kaarten van een spreekopdracht volgen het printblad. Wat daar altijd te koop blijft, zijn de docentaanwijzingen.
    const rest = [...toon.bestanden.filter((id) => !bladen.has(id) && !volgtBlad(toon, id) && (hier.get(id)?.toegang ?? 'los') === 'los').map((id) => Pakket.ROLLEN[toon.rollen[id]]?.[0]).filter(Boolean), ...(toon.p.spreek ? ['Docentaanwijzingen op het scherm'] : [])];
    uit.push({
      les: r.id, titel: r.titel, niveau: werk.p.erk[0] ?? r.niveau ?? '', groep: Object.hasOwn(GROEPEN, r.collectie ?? '') ? r.collectie : Pakket.isLespakket(werk.p) ? 'pakket' : 'eigen', online: Boolean(nuOnline) && !r.ingetrokken_op, slug: r.slug, allesGratis: r.gratis === 1,
      uitkomst: eerste?.soort ?? 'geen', tekst: eerste?.tekst ?? 'Er is geen pdf met alleen de leerlingpagina’s. Zet er eerst een bij, op het tabblad “Bestanden”.', bladen: lijst, bestand: eerste ? { id: eerste.b.id, naam: eerste.b.naam } : null, zeker: zekerVan(werk.p), spreek: Boolean(toon.p.spreek), rest, over: rest.length > 0 || (werk.p.bevat ?? []).length > 0,
    });
  }
  return uit;
}
const telUit = (lessen) => Object.fromEntries(Object.keys(UITKOMST).map((u) => [u, lessen.filter((l) => l.uitkomst === u).length]));

const nakijkstand = () => ({ ...Keuring.stand, open: Keuring.stand.bezig ? Keuring.stand.totaal - Keuring.stand.klaar : Keuring.teDoen().length });
function overzicht(ik) {
  eis(ik);
  const lessen = alles(), groepen = Object.entries(GROEPEN).map(([sleutel, naam]) => { const hier = lessen.filter((l) => l.groep === sleutel); return { sleutel, naam, lessen: hier.length, pdf: hier.filter((l) => l.bladen.length).length, onzeker: hier.filter((l) => !l.zeker).length, ...telUit(hier) }; }).filter((g) => g.lessen);
  return {
    groepen, uitkomsten: UITKOMST, dicht: DICHT, totaal: { lessen: lessen.length, pdf: lessen.filter((l) => l.bladen.length).length, onzeker: lessen.filter((l) => !l.zeker).length, ...telUit(lessen) }, stand: nakijkstand(), proef, bibliotheek: Instel.isBibliotheek(),
    historie: rijen("SELECT w.*, u.name AS wie FROM winkel_wijzigingen w LEFT JOIN user u ON u.id = w.door WHERE w.sleutel LIKE 'werkblad:%' ORDER BY w.nr DESC LIMIT 20").map((w) => { const v = JSON.parse(w.voor); return { nr: w.nr, op: w.gemaakt, wie: w.wie, wat: WAT[w.wat] ?? w.wat, waar: v.naam, aantal: v.regels.length, terug: w.wat !== 'herstel' && !JSON.parse(w.na).teruggezet }; }),
  };
}
function kiesUit(vraag) {
  const zoek = String(vraag.zoek ?? '').trim().toLowerCase().slice(0, 80);
  return alles().filter((l) => (!vraag.groep || l.groep === vraag.groep) && (!vraag.niveau || l.niveau === vraag.niveau) && (!vraag.uitkomst || (vraag.uitkomst === 'dicht' ? DICHT.includes(l.uitkomst) : l.uitkomst === vraag.uitkomst)) && (!vraag.rechten || l.zeker === (vraag.rechten === 'ja')) && (!zoek || l.titel.toLowerCase().includes(zoek)));
}
function lijst(ik, vraag) {
  eis(ik);
  const goed = kiesUit(vraag), [, wat, af] = String(vraag.sorteer ?? '').match(/^([a-z]+)(-af)?$/) ?? [], per = 25, blad = Math.min(Math.max(Number(vraag.blad) || 1, 1), Math.max(1, Math.ceil(goed.length / per)));
  if (['titel', 'niveau'].includes(wat)) goed.sort((a, b) => a[wat].localeCompare(b[wat], 'en', { numeric: true }) * (af ? -1 : 1));
  return { totaal: goed.length, blad, per, rijen: goed.slice((blad - 1) * per, blad * per).map(({ bladen: _b, ...l }) => ({ ...l, id: l.les, groep: GROEPEN[l.groep], uitkomst: [l.uitkomst, UITKOMST[l.uitkomst]] })) };
}
function csv(ik, vraag) {
  eis(ik);
  const ja = (x) => (x ? 'ja' : 'nee'), regels = kiesUit(vraag).map((l) => [l.les, l.titel, GROEPEN[l.groep], l.niveau, ja(l.online), UITKOMST[l.uitkomst], l.tekst, l.bestand?.naam ?? '', ja(l.zeker), l.rest.join(' | '), l.slug ? `/lesmateriaal/${l.slug}` : '']);
  return { bestand: { naam: `werkbladen-${vandaag()}.csv`, soort: 'text/csv; charset=utf-8', inhoud: Buffer.from(maakCsv(['Les-ID', 'Titel', 'Collectie', 'Niveau', 'Online', 'Uitkomst', 'Uitleg', 'Werkblad', 'Rechten bevestigd', 'Blijft betaald', 'Webadres'], regels), 'utf8') } };
}
const stand = (ik) => { eis(ik); return nakijkstand(); };
function kijkNa(ik) { eis(ik); Keuring.start(); return nakijkstand(); }


// ==================== PER BESTAND, VOOR HET TABBLAD “BESTANDEN” ====================

const plaatNaam = (v) => v.tekst || 'Voorbeeld zonder tekst';
function vanLes(lesId, werk, p) {
  const regels = Keuring.regelsVan(lesId);
  return (id) => {
    const b = Pakket.bestandRij(id), r = regels.get(id), u = b?.soort === 'pdf' && b.doelgroep === 'leerling' ? Keuring.uitslag(b.afdruk) : null;
    const item = C.alsItem({ les_id: lesId, id: 'werk', nummer: 0, gegevens: JSON.stringify({ titel: '', bestanden: werk.bestanden, pakket: p }), gemaakt: 0 }, C.aanbodVan(lesId)).bestanden.find((x) => x.id === id);
    return { toegang: item?.toegang ?? 'los', gekozen: r?.toegang ?? null, dichtDoor: r?.toegang === 'gratis' && item?.toegang !== 'gratis', volgt: volgtBlad({ p, rollen: p.rollen }, id), plaat: r?.voorbeeld ?? null, plaatNu: item?.voorbeeld ? plaatNaam(item.voorbeeld) : '', keuring: u ? { goed: u.goed, redenen: Keuring.redenen(u) } : null };
  };
}
// Welk openbaar plaatje hoort bij dit bestand? null = de website zoekt het zelf, '' = geen plaatje
function zetVoorbeeld(ik, lesId, { bestand, plaat }) {
  Rechten.eisEen(ik, ['redactie', 'publicatie']);
  const { b, werk } = haalBestand(lesId, bestand), keuze = plaat === null || plaat === undefined ? null : String(plaat);
  if (keuze && !werk.p.voorbeelden.some((v) => v.id === keuze)) throw mis('Dit voorbeeld hoort niet bij de les. Voeg het eerst toe bij “Voorbeeldplaatjes”.');
  const oud = Keuring.regelsVan(lesId).get(b.id)?.voorbeeld ?? null;
  Keuring.zet(lesId, b.id, { voorbeeld: keuze }, ik.id);
  leg(ik, { handeling: 'voorbeeld bij bestand gekozen', soort: 'les', id: lesId, voor: { voorbeeld: oud }, na: { voorbeeld: keuze } });
  return { ok: true };
}
function haalBestand(lesId, bestandId) {
  const r = rij("SELECT b.*, v.gegevens FROM bibliotheek b LEFT JOIN bibliotheekversies v ON v.id = b.versie_id WHERE b.id = ? AND json_extract(b.werk, '$.vorm') = 'pakket'", String(lesId ?? ''));
  if (!r) throw nietGevonden();
  const werk = leesWerk(r.werk), nuOnline = r.status === 'gepubliceerd' && r.gegevens ? leesWerk(r.gegevens) : null, plek = [werk, nuOnline].find((l) => l?.bestanden.includes(String(bestandId ?? ''))), b = plek && Pakket.bestandRij(String(bestandId));
  if (!b) throw nietGevonden();
  return { r, b, werk, nuOnline, plek, live: Boolean(nuOnline?.bestanden.includes(b.id)) };
}


// ==================== HANDELINGEN ====================

const WAT = { gratis: 'Gratis gemaakt', betaald: 'Weer betaald gemaakt', bestand: 'Toegang van één bestand', herstel: 'Teruggezet' };
const schrijf = (ik, waar, wat, naam, regels, na) => doe('INSERT INTO winkel_wijzigingen (sleutel, wat, voor, na, gemaakt, door) VALUES (?, ?, ?, ?, ?, ?)', `werkblad:${waar}`, wat, JSON.stringify({ naam, regels }), JSON.stringify(na), nu(), ik.id);
const actie = (kijk, uitvoer) => ({ reden: false, kijk(ik, g) { eis(ik); return kijk(g); }, doe(ik, g) { eis(ik); return uitvoer(ik, g); } });
const enkele = (l, n = 5) => [...l.slice(0, n).map((x) => `“${x.titel}”${x.niveau ? ` (${x.niveau})` : ''}`), ...(l.length > n ? [`en nog ${l.length - n}`] : [])].join(', ');
const object = (groep) => ({ soort: 'winkel', id: `werkbladen-${groep}`, naam: groep === 'alles' ? 'Alle lessen en pakketten' : GROEPEN[groep] });
const HERSTEL = 'Ja. In de geschiedenis op deze pagina staat een knop om dit terug te zetten. Wat iemand al heeft gedownload, blijft wel bij diegene.';

function selectie(g) {
  const groep = kies(g.groep ?? 'alles', ['alles', ...Object.keys(GROEPEN)], 'collectie'), hier = alles().filter((l) => groep === 'alles' || l.groep === groep);
  return { groep, hier };
}
// Op een echte website moet eerst vaststaan dat je het materiaal mag verspreiden. In de testomgeving zeggen we het er alleen bij.
const magOpen = (l) => proef || l.zeker;
function voorGratis(g) {
  const { groep, hier } = selectie(g), kan = hier.filter((l) => l.uitkomst === 'klaar'), klaar = kan.filter(magOpen);
  return { groep, hier, klaar, wachtRechten: kan.filter((l) => !magOpen(l)), niet: hier.filter((l) => DICHT.includes(l.uitkomst)), open: hier.filter((l) => l.uitkomst === 'nakijken'), keuze: hier.filter((l) => l.uitkomst === 'keuze'), al: hier.filter((l) => l.uitkomst === 'gratis') };
}
const TOEGANG_UITLEG = {
  gratis: 'Iedereen kan deze pdf openen en printen, ook leerlingen. Zonder account en zonder e-mailadres.',
  opname: 'Iedereen kan de opname horen en downloaden, ook leerlingen. Zonder account en zonder e-mailadres. De antwoorden en de luistertekst blijven bij het docentpakket.',
  los: 'Alleen wie de les koopt of een abonnement heeft, kan dit bestand openen.',
  abonnement: 'Alleen wie een abonnement heeft, kan dit bestand openen. Het hoort niet meer bij een losse aankoop.',
  intern: 'Niemand op de website kan dit bestand openen. De naam staat ook niet meer op de lespagina.',
};

voegToe({
  'werkbladen-gratis': actie((g) => {
    const { groep, klaar, wachtRechten, niet, open, keuze, al } = voorGratis(g), onzeker = klaar.filter((l) => !l.zeker), leeg = klaar.filter((l) => !l.over && !l.allesGratis), nogDicht = klaar.filter((l) => !l.online);
    const waarom = open.length ? 'Laat de computer eerst de werkbladen nakijken. Daarna zie je hier welke gratis kunnen.' : wachtRechten.length ? 'Bevestig eerst dat je dit materiaal mag verspreiden. Dat doe je bij “Collectie controleren”.' : 'Er is hier geen werkblad dat nog gratis kan worden.';
    return { titel: 'Werkbladen gratis maken', knop: `Maak ${tel(klaar.length, 'werkblad', 'werkbladen')} gratis`, object: object(groep),
      gevolgen: [...(klaar.length ? [`Dit gaat open: ${enkele(klaar)}.`, TOEGANG_UITLEG.gratis.replace('deze pdf', 'deze pdf’s'), 'Alleen het werkblad voor leerlingen gaat open. De antwoorden, de PowerPoint, het Word-bestand en de rest blijven betaald.', ...(klaar.some((l) => l.spreek) ? ['Bij een spreekopdracht gaan ook de kaarten voor rol A en rol B open. De docentaanwijzingen blijven betaald.'] : [])] : []),
        ...(leeg.length ? [`Bij ${tel(leeg.length, 'les', 'lessen')} zit verder niets. Daar valt dan niets meer te kopen: ${enkele(leeg, 3)}.`] : []), ...(nogDicht.length ? [`${tel(nogDicht.length, 'les staat', 'lessen staan')} nog niet online. Daar geldt het zodra je ze publiceert.`] : []),
        ...(onzeker.length ? [`Bij ${tel(onzeker.length, 'les', 'lessen')} is nog niet bevestigd dat je het materiaal mag verspreiden. Hier in de testomgeving kan het toch. Op een echte website blijven ze dicht tot je dat bevestigt.`] : []), ...(wachtRechten.length ? [`${tel(wachtRechten.length, 'werkblad blijft', 'werkbladen blijven')} dicht, want je hebt nog niet bevestigd dat je het mag verspreiden.`] : []),
        ...(niet.length ? [`${tel(niet.length, 'les blijft', 'lessen blijven')} dicht. Bijvoorbeeld “${niet[0].titel}”: ${niet[0].tekst}`] : []), ...(keuze.length ? [`${tel(keuze.length, 'les slaan', 'lessen slaan')} we over, want daar koos je zelf iets anders.`] : [])],
      aantallen: [['Wordt gratis', klaar.length], ['Is al gratis', al.length], ['Nog niet nagekeken', open.length], ['Blijft dicht', niet.length + wachtRechten.length + keuze.length]], herstel: HERSTEL, kan: klaar.length > 0, waarom };
  }, (ik, g) => {
    const { groep, klaar } = voorGratis(g), regels = klaar.flatMap((l) => l.bladen.filter((x) => x.soort === 'klaar').map((x) => ({ les: l.les, bestand: x.b.id, was: x.was })));
    for (const r of regels) Keuring.zet(r.les, r.bestand, { toegang: 'gratis' }, ik.id);
    schrijf(ik, groep, 'gratis', object(groep).naam, regels, { toegang: 'gratis' });
    return { na: { werkbladen: regels.length }, uit: { ok: true, aantal: regels.length } };
  }),
  'werkbladen-betaald': actie((g) => {
    const { groep, hier } = selectie(g), open = hier.filter((l) => l.bladen.some((x) => x.was === 'gratis'));
    return { titel: 'Werkbladen weer betaald maken', knop: `Maak ${tel(open.length, 'werkblad', 'werkbladen')} betaald`, object: object(groep), gevolgen: [`Dit gaat weer dicht: ${enkele(open)}.`, 'De knop “Gratis werkblad” verdwijnt bij deze lessen. De les blijft gewoon in de bibliotheek staan.', 'Oude links naar het gratis werkblad geven dan een nette melding.'], aantallen: [['Wordt betaald', open.length]], herstel: HERSTEL, kan: open.length > 0, waarom: 'Er is hier geen gratis werkblad.' };
  }, (ik, g) => {
    const { groep, hier } = selectie(g), regels = hier.flatMap((l) => l.bladen.filter((x) => x.was === 'gratis').map((x) => ({ les: l.les, bestand: x.b.id, was: 'gratis' })));
    for (const r of regels) Keuring.zet(r.les, r.bestand, { toegang: null }, ik.id);
    schrijf(ik, groep, 'betaald', object(groep).naam, regels, { toegang: null });
    return { na: { werkbladen: regels.length }, uit: { ok: true, aantal: regels.length } };
  }),
  // Eén bestand. Zonder "bestand" gaat het om het werkblad van de les.
  'bestand-toegang': actie((g) => {
    const x = voorBestand(g), { b, r, plek, live, toegang, oud, waarom } = x, naam = Pakket.ROLLEN[plek.rollen[b.id]]?.[0] ?? b.naam, item = C.opId(r.id), aanbod = C.aanbodVan(r.id), over = plek.bestanden.filter((id) => id !== b.id && (Keuring.regelsVan(r.id).get(id)?.toegang ?? 'los') === 'los').length + (toegang === 'los' ? 1 : 0) > 0 || plek.p.bevat.length > 0 || Boolean(plek.p.spreek && toegang === 'gratis');
    return { titel: `${naam}: ${naamVan(toegang, b).toLowerCase()}`, knop: 'Sla op', object: { soort: 'les', id: r.id, naam: r.titel },
      gevolgen: [TOEGANG_UITLEG[toegang === 'gratis' && b.soort === 'mp3' ? 'opname' : toegang], ...(plek.p.spreek && plek.rollen[b.id] === 'werkblad-pdf' ? ['Dit geldt ook voor de kaarten van rol A en rol B, op papier en op het scherm.', ...(toegang === 'gratis' && aanbod.gratis !== 1 ? ['De docentaanwijzingen blijven betaald.'] : [])] : []), ...(toegang === 'gratis' && LIJKT_TOETS.test(`${r.titel} ${b.naam}`) ? ['Let op: dit lijkt een toets. Ook leerlingen kunnen hem dan vooraf vinden.'] : []), ...(toegang === 'gratis' && !zekerVan(x.werk.p) ? ['Je hebt nog niet bevestigd dat je dit materiaal mag verspreiden. Dat doe je op het tabblad “Over de les”.'] : []),
        ...(aanbod.gratis === 1 && toegang === 'los' ? ['Deze hele les is gratis. Daarom kan toch iedereen dit bestand openen.'] : []), ...(!over && aanbod.gratis !== 1 ? ['Er is dan niets meer te koop bij deze les. De koopknop verdwijnt.'] : []),
        ...(toegang !== 'gratis' ? ['Wie dit bestand al kocht, houdt het.'] : []), live && item ? 'Dit geldt meteen op de website.' : 'Dit geldt zodra je de les publiceert.'],
      aantallen: [['Nu', naamVan(oud, b)], ['Straks', naamVan(toegang, b)]], herstel: HERSTEL.replace('op deze pagina', 'bij “Gratis werkbladen”'), kan: !waarom, waarom };
  }, (ik, g) => {
    const { b, r, plek, toegang, oud, was } = voorBestand(g);
    Keuring.zet(r.id, b.id, { toegang }, ik.id);
    schrijf(ik, `les-${r.id}`, 'bestand', `${r.titel}: ${(Pakket.ROLLEN[plek.rollen[b.id]]?.[0] ?? b.naam).toLowerCase()}`, [{ les: r.id, bestand: b.id, was }], { toegang });
    return { voor: { toegang: oud }, na: { toegang, bestand: b.naam } };
  }),
  'werkbladen-herstellen': actie((g) => {
    const { w, voor, na, kan, anders, dicht } = vanWijziging(g), klaar = na.teruggezet || w.wat === 'herstel';
    return { titel: `Terugzetten: ${(WAT[w.wat] ?? '').toLowerCase()}`, knop: 'Zet terug', object: { soort: 'winkel', id: w.sleutel.slice(0, 60), naam: voor.naam }, gevolgen: [`${tel(kan.length, 'bestand krijgt', 'bestanden krijgen')} weer de toegang van daarvoor.`, ...(anders.length ? [`${tel(anders.length, 'bestand is', 'bestanden zijn')} intussen door iemand veranderd. Die blijven zoals ze nu zijn.`] : []), ...(dicht.length ? [`${tel(dicht.length, 'bestand blijft', 'bestanden blijven')} dicht, want de pdf komt niet meer door de controle.`] : [])], aantallen: [['Teruggezet', kan.length], ['Blijft zoals het is', anders.length + dicht.length]], herstel: 'Ja. Je kunt de handeling zelf opnieuw doen.', kan: !klaar && kan.length > 0, waarom: klaar ? 'Dit is al teruggezet.' : 'Er is intussen alles veranderd. Er is niets om terug te zetten.' };
  }, (ik, g) => {
    const { w, voor, na, kan } = vanWijziging(g);
    for (const r of kan) Keuring.zet(r.les, r.bestand, { toegang: r.was }, ik.id);
    doe('UPDATE winkel_wijzigingen SET na = ? WHERE nr = ?', JSON.stringify({ ...na, teruggezet: true }), w.nr);
    schrijf(ik, 'herstel', 'herstel', voor.naam, kan.map((r) => ({ les: r.les, bestand: r.bestand, was: na.toegang })), { terug: w.nr });
    return { na: { bestanden: kan.length } };
  }),
});

// “Gratis leerling-pdf” past niet bij geluid
const naamVan = (toegang, b) => (toegang === 'gratis' && b.soort === 'mp3' ? 'Gratis voor iedereen' : Keuring.TOEGANG[toegang]);
function voorBestand(g) {
  const toegang = kies(g.toegang, Object.keys(Keuring.TOEGANG), 'wie het bestand mag openen'), lesId = String(g.les ?? ''), bestandId = g.bestand ?? alles().find((l) => l.les === lesId)?.bestand?.id, x = haalBestand(lesId, bestandId), oud = Keuring.regelsVan(lesId).get(x.b.id)?.toegang ?? null;
  let waarom = '';
  if (volgtBlad(x.plek, x.b.id)) return { ...x, toegang, oud: oud ?? 'los', was: oud, waarom: Keuring.VOLGT };
  if ((oud ?? Keuring.standaard({ soort: x.b.soort, rol: x.plek.rollen[x.b.id] }, x.plek.p)) === toegang) waarom = `Dit staat al op “${naamVan(toegang, x.b)}”.`;
  else if (toegang === 'gratis') waarom = Keuring.waaromNiet(x.b, x.plek) || (!proef && !zekerVan(x.werk.p) ? 'Bevestig eerst dat je dit materiaal mag verspreiden. Dat doe je op het tabblad “Over de les”.' : '');
  return { ...x, toegang, oud: oud ?? Keuring.standaard({ soort: x.b.soort, rol: x.plek.rollen[x.b.id] }, x.plek.p), was: oud, waarom };
}
function vanWijziging(g) {
  const w = rij("SELECT * FROM winkel_wijzigingen WHERE nr = ? AND sleutel LIKE 'werkblad:%'", Number(g.nr) || 0);
  if (!w) throw nietGevonden();
  const voor = JSON.parse(w.voor), na = JSON.parse(w.na), kan = [], anders = [], dicht = [], regels = Keuring.alleRegels();
  // Alleen terugzetten wat sindsdien niet door iemand anders is veranderd
  for (const r of voor.regels) { const b = Pakket.bestandRij(r.bestand), nuIs = regels.get(r.les)?.get(r.bestand)?.toegang ?? null; if (!b || nuIs !== (na.toegang ?? null)) anders.push(r); else if (r.was === 'gratis' && b.soort !== 'mp3' && !Keuring.isGoed(b.afdruk)) dicht.push(r); else kan.push(r); }
  return { w, voor, na, kan, anders, dicht };
}

module.exports = { GROEPEN, UITKOMST, alles, overzicht, lijst, csv, stand, kijkNa, vanLes, zetVoorbeeld };
