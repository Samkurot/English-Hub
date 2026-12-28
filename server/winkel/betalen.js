'use strict';

// Docentenbibliotheek: bestellen, betalen en opzeggen.
//
// De belangrijkste regels:
//   - De server bepaalt het product, de versie en de prijs. Wat de browser stuurt, telt niet.
//   - Alleen de betaaldienst vertelt of er is betaald. Terugkomen op onze website bewijst niets.
//   - Een melding van de betaaldienst bevat alleen een nummer. We vragen daarna zelf op wat de status is.
//     Komt een melding dubbel, te laat of in de verkeerde volgorde? Dan maakt dat dus niets uit.
//   - Elke betaling staat één keer in de database. Elk bericht heeft een eigen sleutel. Dubbel kan daarom niet.

const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nietGevonden } = require('../hulp');
const instellingen = require('../instellingen');
const { weiger, mis, kies, veld, dagVan, toonDag, volgNummer, tel } = require('../admin/basis');
const Instel = require('./instel');
const C = require('./catalogus');
const T = require('./toegang');
const Post = require('./post');
const Mollie = require('./mollie');
const Proefbank = require('./proefbank');
const Openbaar = require('./openbaar');
const Generator = require('./generatorkoppeling');
const { bestandRij } = require('./pakket');

const { tijd, euro } = Instel, { PROEF, DAG } = T;
const ZONE = instellingen.tijdzone;
const maandVerder = (begin, n) => Temporal.Instant.fromEpochMilliseconds(begin).toZonedDateTimeISO(ZONE).add({ months: n }).epochMilliseconds;

// ==================== IS DE VERKOOP OPEN? ====================

// Wat moet er nog gebeuren voordat iemand echt kan betalen? Zolang er iets op deze lijst staat, is de verkoop op een echte server dicht.
function nogDoen() {
  const w = Instel.winkel(), uit = [];
  if (instellingen.proef || !Mollie.past()) uit.push({ wat: 'betaaldienst', tekst: 'Zet bij de instellingen van de server de sleutel MOLLIE_KEY. Voor echte betalingen begint hij met live_.' });
  if (Post.mist().length) uit.push({ wat: 'mail', tekst: `Zet bij de instellingen van de server: ${Post.mist().join(', ')}.` });
  if (!Instel.contact().mail) uit.push({ wat: 'contact', tekst: 'Vul bij Instellingen een e-mailadres in waar klanten je kunnen bereiken.' });
  const vanWebsite = C.online().some((x) => !x.gratis && x.p.oefening);
  for (const [k, naam] of Object.entries(Instel.GOED)) if (!w.goedgekeurd[k] && (k !== 'openbaar' || vanWebsite)) uit.push({ wat: k, tekst: `Controleer en keur goed: ${naam.toLowerCase()}.` });
  return uit;
}
const dienst = () => (instellingen.proef && !Mollie.past() ? Proefbank : Mollie), dienstVan = (naam) => (naam === 'mollie' ? Mollie : Proefbank);
function verkoop() {
  const w = Instel.winkel();
  if (w.verkoopPauze) return { open: false, waarom: 'De verkoop staat op pauze.' };
  return !instellingen.proef && nogDoen().length ? { open: false, waarom: 'De verkoop is nog niet helemaal ingesteld.' } : { open: true, waarom: '' };
}

// ==================== WAT SPREKEN WE AF? ====================

// Precies welke bestanden je koopt. Dit staat op de betaalpagina, in de mail en bij de bestelling.
const soortNaam = (b) => `${b.wat || b.naam} (${C.NAAM[b.soort] ?? b.soort})`;
function watKrijgJe(item) {
  const vrij = item.bestanden.filter((b) => b.toegang === 'gratis'), abo = item.bestanden.filter((b) => b.toegang === 'abonnement'), n = C.bevat(item).length;
  return [
    `Je krijgt van versie ${item.nummer}: ${C.lijstje([...item.extra.map(soortNaam), ...(item.p.oefening ? ['de oefening op het scherm'] : []), ...(item.p.spreek ? ['de docentaanwijzingen op het scherm'] : []), ...(n ? [`${tel(n, 'losse les', 'losse lessen')} met de bestanden die daarbij horen`] : [])])}. Die versie kun je opnieuw downloaden.`,
    ...(vrij.length ? [`${C.lijstje(vrij.map(soortNaam))} ${vrij.length === 1 ? 'is' : 'zijn'} al gratis. Daar betaal je dus niet voor.`] : []), ...(abo.length ? [`Niet in deze aankoop, wel in het abonnement: ${C.lijstje(abo.map(soortNaam))}.`] : []),
  ];
}
// De bestanden die bij deze koop horen, per versie. Verandert er later iets aan de toegang, dan houdt de koper deze lijst.
const inhoudNu = (item) => Object.fromEntries([item, ...C.bevat(item)].map((x) => [x.versie, x.bestanden.filter((b) => ['gratis', 'los'].includes(b.toegang)).map((b) => b.id)]));
function aanbod(soort, item) {
  const w = Instel.winkel(), bedrag = soort === 'los' ? item.prijs : Instel.prijs('maand'), volgende = maandVerder(tijd(), 1);
  const regels = soort === 'los'
    ? [`Je betaalt één keer ${euro(bedrag)}. Er volgt nooit vanzelf een nieuwe betaling.`, ...watKrijgJe(item), 'Je kunt meteen na de betaling downloaden.', 'Je vraagt ons om meteen te leveren. Daarom heb je na het downloaden geen 14 dagen bedenktijd meer.']
    : [`Je betaalt ${euro(bedrag)} per maand. De eerste maand betaal je nu.`, `Het abonnement wordt elke maand vanzelf verlengd. De volgende betaling is op ${toonDag(dagVan(volgende))}.`, 'Je kunt alle gepubliceerde lessen en lespakketten downloaden, ook nieuwe.', ...Generator.regels(), 'Opzeggen kan elke dag, online, via “Abonnement beheren”. Je houdt toegang tot het einde van de maand die je hebt betaald.', 'Je hebt 14 dagen bedenktijd. Herroepen kan online, via “Koop ongedaan maken”.', 'Bestanden die je hebt gedownload, blijven van jou als het abonnement stopt.'];
  return { soort, bedrag, titel: soort === 'los' ? item.naam : 'Maandabonnement: alle lessen en lespakketten', regels, volgende, btw: w.btw.bevestigd ? w.btw.tekst : '' };
}
// De vinkjes op de controlepagina. Ze staan nooit van tevoren aan.
const VINKJES = {
  los: { voorwaarden: 'Ik ga akkoord met de verkoopvoorwaarden.', direct: 'Ik wil de bestanden meteen krijgen. Ik weet dat ik daarna geen 14 dagen bedenktijd meer heb.' },
  maand: { voorwaarden: 'Ik ga akkoord met de verkoopvoorwaarden en met een betaling elke maand, tot ik opzeg.', direct: 'Ik wil meteen beginnen. Ik kan het abonnement 14 dagen lang herroepen.' },
};


// ==================== BESTELLEN ====================

const bestellingVan = (id) => rij('SELECT * FROM winkel_bestellingen WHERE id = ? AND proef = ?', String(id ?? ''), PROEF);
const opApparaat = (apparaat, bestellingId) => Boolean(apparaat && rij('SELECT 1 FROM winkel_apparaat_bestellingen WHERE apparaat = ? AND bestelling_id = ?', apparaat.merk, bestellingId));
const DUBBEL = 'Kijk eerst in je mail. We hebben een bericht gestuurd waarmee je verder kunt. Er is niets afgeschreven.';

async function bestel(body, koppen, ip) {
  const v = verkoop();
  if (!v.open) throw weiger(409, 'dicht', 'Online kopen kan op dit moment niet. Er is niets besteld. Het gratis lesmateriaal kun je gewoon openen.');
  if (!/^[0-9a-f]{32}$/.test(String(body.verzoek ?? ''))) throw mis('Deze bestelling mist een nummer. Laad de pagina opnieuw.');
  const soort = kies(body.soort, ['los', 'maand'], 'wat je wilt kopen'), item = body.les ? C.opSlug(String(body.les)) : null;
  if (soort === 'los' && !item) throw nietGevonden();
  const rechten = T.rechtenVan(koppen);

  // Dezelfde knop twee keer ingedrukt? Dan is dit dezelfde bestelling.
  const al = rij('SELECT * FROM winkel_bestellingen WHERE verzoek = ?', body.verzoek);
  if (al) { if (!opApparaat(rechten.apparaat, al.id)) throw nietGevonden(); return { uit: verder(al), cookie: null }; }

  const email = T.netEmail(body.email);
  for (const k of Object.keys(VINKJES[soort])) if (body.akkoord?.[k] !== true) throw mis('Zet eerst de twee vinkjes. Zonder die vinkjes kunnen we je bestelling niet uitvoeren.');
  if (soort === 'los' && item.gratis) throw weiger(409, 'gratis', 'Dit materiaal is gratis. Je kunt het meteen downloaden.', { naar: `/lesmateriaal/${item.slug}` });
  if (soort === 'los' && !item.teKoop) throw weiger(409, 'niet-los', 'Dit materiaal is niet los te koop. Er is niets besteld.', { naar: `/lesmateriaal/${item.slug}` });
  // Staat een betaald bestand ook gratis op een openbare plek? Dan vragen we er geen geld voor.
  if (soort === 'los' && Openbaar.telt(item.p) && item.extra.some((x) => Openbaar.plekVan(bestandRij(x.id)))) throw weiger(409, 'openbaar', 'Dit materiaal is nu niet te koop. Er is niets besteld.', { naar: `/lesmateriaal/${item.slug}` });
  if (soort === 'los' ? T.beoordeel(rechten, item).mag : rechten.abonnement) throw weiger(409, 'al-toegang', 'Je hebt hier al toegang toe. Je hoeft niet nog een keer te betalen.', { naar: item ? `/lesmateriaal/${item.slug}` : '/mijn-toegang' });
  if (!T.telPoging('bestel-ip', ip, 20)) throw T.teVaak();
  const wat = aanbod(soort, item);
  if (Number(body.verwacht) !== wat.bedrag) throw weiger(409, 'prijs', 'De prijs is net veranderd. Er is niets besteld. Laad de pagina opnieuw en bekijk de nieuwe prijs.');

  // Heeft dit e-mailadres dit al gekocht? Dan sturen we een link, in plaats van nog een keer geld te vragen.
  const oudeKoper = rij('SELECT * FROM winkel_kopers WHERE email = ?', email);
  if (oudeKoper) {
    const eerder = rijen("SELECT * FROM winkel_bestellingen WHERE koper_id = ? AND proef = ? AND soort = ? AND status = 'betaald'", oudeKoper.id, PROEF, soort);
    const heeft = soort === 'los' ? eerder.some((b) => (b.versie_id === item.versie || T.inPakket(b.versie_id).some((x) => x.versie === item.versie)) && T.losGeldig(b.id)) : eerder.some((b) => { const a = rij('SELECT * FROM winkel_abonnementen WHERE bestelling_id = ?', b.id); return a && T.abonnementStand(a).actief; });
    if (heeft) { if (T.telPoging('link-mail', email, 3)) Post.zetKlaar(oudeKoper.id, 'dubbel', { titel: wat.titel, terug: item ? `/lesmateriaal/${item.slug}` : '' }); return { uit: { dubbel: true, tekst: DUBBEL }, cookie: null }; }
    // Nog bezig met dezelfde bestelling, op ditzelfde apparaat? Dan gaan we daarmee verder.
    const open = rijen("SELECT * FROM winkel_bestellingen WHERE koper_id = ? AND proef = ? AND soort = ? AND status = 'open' AND bedrag = ? AND (versie_id IS ?) AND betaal_ref IS NOT NULL ORDER BY gemaakt DESC", oudeKoper.id, PROEF, soort, wat.bedrag, soort === 'los' ? item.versie : null).find((b) => opApparaat(rechten.apparaat, b.id));
    if (open) { await verwerk(open.betaal_ref, open.aanbieder); const nu = bestellingVan(open.id); if (['open', 'betaald'].includes(nu.status)) return { uit: verder(nu), cookie: null }; }
  }

  const D = dienst(), id = nieuwId(), { apparaat, cookie } = T.maakApparaat(koppen);
  const b = samen(() => {
    doe('INSERT OR IGNORE INTO winkel_kopers (id, email, gemaakt) VALUES (?, ?, ?)', nieuwId(), email, tijd());
    const koper = rij('SELECT id FROM winkel_kopers WHERE email = ?', email), nummer = volgNummer('EH');
    const afspraken = { regels: wat.regels, btw: wat.btw, vinkjes: VINKJES[soort], voorwaarden: Instel.winkel().voorwaarden, akkoordOp: tijd(), ...(soort === 'maand' && Generator.afspraak()) };
    doe("INSERT INTO winkel_bestellingen (id, nummer, koper_id, soort, les_id, versie_id, titel, bedrag, valuta, afspraken, status, aanbieder, verzoek, proef, terug, gemaakt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'EUR', ?, 'open', ?, ?, ?, ?, ?)", id, nummer, koper.id, soort, soort === 'los' ? item.id : null, soort === 'los' ? item.versie : null, wat.titel, wat.bedrag, JSON.stringify(afspraken), D.naam, body.verzoek, PROEF, item ? `/lesmateriaal/${item.slug}` : '', tijd());
    if (soort === 'los') doe('INSERT INTO winkel_bestelinhoud (bestelling_id, bestanden) VALUES (?, ?)', id, JSON.stringify(inhoudNu(item)));
    T.koppelBestelling(apparaat, id);
    return bestellingVan(id);
  });
  try {
    const { ref, adres } = await D.maakBetaling({ bestelling: b, eerste: soort === 'maand', omschrijving: `English Hub ${b.nummer}: ${b.titel}`.slice(0, 200) });
    doe('UPDATE winkel_bestellingen SET betaal_ref = ?, betaal_adres = ? WHERE id = ?', ref, adres, id);
    return { uit: { naar: adres }, cookie };
  } catch (fout) {
    console.error(`Betaling klaarzetten is niet gelukt: ${fout.message}`);
    doe("UPDATE winkel_bestellingen SET status = 'mislukt' WHERE id = ?", id);
    throw weiger(502, 'betaaldienst', 'De betaaldienst is nu niet bereikbaar. Er is niets afgeschreven. Probeer het over een paar minuten nog een keer.');
  }
}
// Waar gaat iemand verder met deze bestelling?
function verder(b) { const p = b.betaal_ref && rij('SELECT status FROM winkel_betalingen WHERE ref = ?', b.betaal_ref); return { naar: b.status === 'open' && p?.status !== 'bezig' && b.betaal_adres ? b.betaal_adres : `/bestelling/${b.id}` }; }


// ==================== WAT ZEGT DE BETAALDIENST? ====================

// Twee meldingen tegelijk over dezelfde betaling? Dan wacht de tweede op de eerste.
const rijtje = new Map();
function verwerk(ref, aanbieder = null) {
  const naam = aanbieder ?? rij('SELECT aanbieder FROM winkel_bestellingen WHERE betaal_ref = ?', ref)?.aanbieder ?? dienst().naam;
  const beurt = (rijtje.get(ref) ?? Promise.resolve()).catch(() => {}).then(async () => {
    const p = await dienstVan(naam).haalBetaling(ref);
    if (!p) return { onbekend: true };
    const uit = samen(() => boek(p, naam));
    if (uit.nieuwAbonnement) await regelAbonnement(uit.nieuwAbonnement);
    return uit;
  });
  rijtje.set(ref, beurt);
  return beurt.finally(() => { if (rijtje.get(ref) === beurt) rijtje.delete(ref); });
}

function boek(p, naam) {
  const a = p.abonnement ? rij('SELECT * FROM winkel_abonnementen WHERE abonnement_ref = ? AND aanbieder = ?', p.abonnement, naam) : null;
  let b = a ? bestellingVan(a.bestelling_id) : rij('SELECT * FROM winkel_bestellingen WHERE betaal_ref = ? AND aanbieder = ?', p.ref, naam);
  // De server viel uit precies toen de betaling werd gemaakt? Dan vinden we de bestelling terug met het nummer dat de betaaldienst bewaarde.
  if (!b && !p.abonnement && p.bestelling) { b = rij('SELECT * FROM winkel_bestellingen WHERE id = ? AND aanbieder = ? AND betaal_ref IS NULL', p.bestelling, naam); if (b) doe('UPDATE winkel_bestellingen SET betaal_ref = ? WHERE id = ?', p.ref, b.id); }
  if (!b) return { onbekend: true };
  // Een testbetaling telt nooit op een echte server, en andersom
  if (p.proef !== Boolean(PROEF) || b.proef !== PROEF) return { geweigerd: true };

  const oud = rij('SELECT * FROM winkel_betalingen WHERE ref = ?', p.ref), nu = tijd();
  const klopt = p.valuta === b.valuta && (a ? p.bedrag === a.bedrag && p.klant === a.klant_ref : p.bedrag === b.bedrag && p.bestelling === b.id);
  const status = oud?.status === 'betaald' ? 'betaald' : klopt ? p.status : 'afwijking', betaald = status === 'betaald';
  let van = oud?.van ?? null, tot = oud?.tot ?? null;
  if (b.soort === 'maand' && van === null && (a || betaald)) {
    if (a) { let n = 1; while (maandVerder(a.begin, n + 1) <= p.gemaakt + 3 * DAG) n++; van = maandVerder(a.begin, n); tot = maandVerder(a.begin, n + 1); } else { van = p.betaaldOp ?? nu; tot = maandVerder(van, 1); }
  }
  doe(`INSERT INTO winkel_betalingen (ref, bestelling_id, abonnement_id, status, bedrag, valuta, van, tot, terugbetaald, teruggeboekt, proef, gemaakt, betaald_op, gewijzigd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (ref) DO UPDATE SET status = excluded.status, van = excluded.van, tot = excluded.tot, terugbetaald = excluded.terugbetaald, teruggeboekt = excluded.teruggeboekt, betaald_op = excluded.betaald_op, gewijzigd = excluded.gewijzigd`,
  p.ref, b.id, a?.id ?? null, status, p.bedrag, p.valuta, van, tot, p.terugbetaald, p.teruggeboekt, PROEF, p.gemaakt ?? nu, betaald ? oud?.betaald_op ?? p.betaaldOp ?? nu : null, nu);
  // Ging er geld terug? Dan schrijven we alleen het verschil op, met de dag erbij
  for (const [soort, nieuwBedrag, oudBedrag] of [['terugbetaling', p.terugbetaald, oud?.terugbetaald ?? 0], ['terugboeking', p.teruggeboekt, oud?.teruggeboekt ?? 0]]) if (nieuwBedrag !== oudBedrag) doe('INSERT INTO winkel_terug (ref, soort, bedrag, op) VALUES (?, ?, ?, ?)', p.ref, soort, nieuwBedrag - oudBedrag, nu);
  doe('UPDATE winkel_bestellingen SET nagekeken_op = ? WHERE id = ?', Date.now(), b.id);

  let nieuwAbonnement = null;
  if (!a && betaald && b.status !== 'betaald') {
    doe("UPDATE winkel_bestellingen SET status = 'betaald', betaald_op = ? WHERE id = ?", p.betaaldOp ?? nu, b.id);
    if (b.soort === 'maand') {
      nieuwAbonnement = nieuwId();
      doe("INSERT INTO winkel_abonnementen (id, koper_id, bestelling_id, bedrag, valuta, aanbieder, klant_ref, begin, status, gemaakt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'loopt', ?)", nieuwAbonnement, b.koper_id, b.id, b.bedrag, b.valuta, naam, p.klant, van, nu);
      doe('UPDATE winkel_betalingen SET abonnement_id = ? WHERE ref = ?', nieuwAbonnement, p.ref);
    }
    Post.zetKlaar(b.koper_id, `bevestiging-${b.soort}`, { bestelling: b.id }, `bevestiging:${b.id}`);
  } else if (!a && b.status !== 'betaald' && ['geannuleerd', 'mislukt', 'verlopen'].includes(status)) doe('UPDATE winkel_bestellingen SET status = ? WHERE id = ?', status, b.id);
  if (a && betaald && oud?.status !== 'betaald') Post.zetKlaar(b.koper_id, 'verlengd', { bestelling: b.id, betaling: p.ref }, `verlengd:${p.ref}`);
  if (a && status === 'mislukt' && a.status === 'loopt') Post.zetKlaar(b.koper_id, 'verlengen-mislukt', { bestelling: b.id }, `mislukt:${p.ref}`);
  if (betaald && p.terugbetaald > (oud?.terugbetaald ?? 0)) Post.zetKlaar(b.koper_id, 'terugbetaald', { bestelling: b.id, bedrag: p.terugbetaald - (oud?.terugbetaald ?? 0), alles: p.terugbetaald >= p.bedrag }, `terug:${p.ref}:${p.terugbetaald}`);
  return { status, bestelling: b.id, nieuwAbonnement };
}

// De eerste betaling dekt de eerste maand. Daarna vragen we de betaaldienst om elke maand af te schrijven, vanaf de tweede maand.
async function regelAbonnement(id) {
  const a = rij('SELECT * FROM winkel_abonnementen WHERE id = ?', id);
  if (!a || a.abonnement_ref || a.status !== 'loopt') return;
  try {
    const { ref } = await dienstVan(a.aanbieder).maakAbonnement({ klant: a.klant_ref, bedrag: a.bedrag, valuta: a.valuta, start: dagVan(maandVerder(a.begin, 1)), omschrijving: `English Hub maandabonnement ${bestellingVan(a.bestelling_id).nummer}`, sleutel: a.id });
    doe('UPDATE winkel_abonnementen SET abonnement_ref = ?, stop_nodig = CASE status WHEN ? THEN 0 ELSE 1 END WHERE id = ?', ref, 'loopt', id);
    await stopBijDienst(id);   // iemand kan in de tussentijd hebben opgezegd
  } catch (fout) { console.error(`Abonnement klaarzetten is niet gelukt, we proberen het later opnieuw: ${fout.message}`); }
}


// ==================== BEKIJKEN, OPZEGGEN EN ONGEDAAN MAKEN ====================

// De pagina na het betalen vraagt hier steeds of het al is bevestigd. Alleen het apparaat van de bestelling krijgt antwoord.
async function kijk(id, koppen) {
  const rechten = T.rechtenVan(koppen);
  let b = rechten.bestellingen.find((x) => x.id === id);
  if (!b) throw nietGevonden();
  if (b.status === 'open' && b.betaal_ref && (b.nagekeken_op ?? 0) < Date.now() - 2000) { doe('UPDATE winkel_bestellingen SET nagekeken_op = ? WHERE id = ?', Date.now(), id); try { await verwerk(b.betaal_ref, b.aanbieder); } catch (fout) { console.error(`Status opvragen is niet gelukt: ${fout.message}`); } b = bestellingVan(id); }
  const p = b.betaal_ref && rij('SELECT * FROM winkel_betalingen WHERE ref = ?', b.betaal_ref);
  return { nummer: b.nummer, soort: b.soort, titel: b.titel, status: p?.status === 'afwijking' ? 'bezig' : b.status === 'open' && p?.status === 'bezig' ? 'bezig' : b.status, terug: b.terug, opnieuw: b.status === 'open' ? b.betaal_adres : null, naar: b.status === 'betaald' ? `${b.terug || '/lesmateriaal'}${b.terug ? '#gelukt' : ''}` : null };
}

// Beheren mag alleen als dit apparaat via een link in de mail is geopend
const eisKoper = (rechten) => { if (!rechten.koper) throw weiger(403, 'mail-nodig', 'Open eerst een link uit je mail. Zo weten we zeker dat dit abonnement van jou is.', { naar: '/al-betaald' }); };
async function zegOp(id, rechten) {
  eisKoper(rechten);
  const a = rij('SELECT * FROM winkel_abonnementen WHERE id = ? AND koper_id = ?', String(id ?? ''), rechten.koper.id);
  if (!a) throw nietGevonden();
  await stop(a, 'opgezegd', '');
  const nu = rij('SELECT * FROM winkel_abonnementen WHERE id = ?', a.id);
  return { ok: true, tot: T.abonnementStand(nu).tot };
}
// De opzegging geldt meteen, ook als de betaaldienst op dit moment niet bereikbaar is. Dan proberen we het later nog een keer.
async function stop(a, status, reden) {
  samen(() => {
    if (doe("UPDATE winkel_abonnementen SET status = ?, opgezegd_op = ?, reden = ?, stop_nodig = CASE WHEN abonnement_ref IS NULL THEN 0 ELSE 1 END WHERE id = ? AND status = 'loopt'", status, tijd(), reden, a.id)) Post.zetKlaar(a.koper_id, 'opgezegd', { bestelling: a.bestelling_id }, `opgezegd:${a.id}`);
    else if (status === 'gestopt') doe("UPDATE winkel_abonnementen SET status = 'gestopt', reden = ? WHERE id = ?", reden, a.id);
  });
  await stopBijDienst(a.id);
}
async function stopBijDienst(id) {
  const a = rij('SELECT * FROM winkel_abonnementen WHERE id = ? AND stop_nodig = 1 AND abonnement_ref IS NOT NULL', id);
  if (!a) return;
  try { await dienstVan(a.aanbieder).stopAbonnement(a.klant_ref, a.abonnement_ref); doe('UPDATE winkel_abonnementen SET stop_nodig = 0 WHERE id = ?', id); } catch (fout) { console.error(`Stoppen bij de betaaldienst is niet gelukt, we proberen het later opnieuw: ${fout.message}`); }
}

// "Koop ongedaan maken". We vragen alleen wat nodig is om de bestelling te vinden. Het antwoord verklapt niet of die bestaat.
const HERROEPEN = 'We hebben je verzoek ontvangen. Kloppen het bestelnummer en het e-mailadres? Dan krijg je meteen een mail met de datum en de tijd. Geen mail gekregen? Neem dan contact met ons op.';
function herroep(body, koppen, ip) {
  const naam = veld(body.naam, 'je naam', { max: 100 }), nummer = veld(body.nummer, 'je bestelnummer', { max: 30 }).toUpperCase().replace(/\s/g, ''), email = T.netEmail(body.email);
  if (!T.telPoging('herroep-ip', ip, 10)) throw T.teVaak();
  const b = rij("SELECT b.* FROM winkel_bestellingen b JOIN winkel_kopers k ON k.id = b.koper_id WHERE b.nummer = ? AND k.email = ? AND b.proef = ? AND b.status = 'betaald'", nummer, email, PROEF);
  if (b && !rij("SELECT 1 FROM winkel_herroepingen WHERE bestelling_id = ? AND status = 'nieuw'", b.id)) samen(() => {
    const id = nieuwId(), op = tijd();
    doe("INSERT INTO winkel_herroepingen (id, nummer, bestelling_id, naam, status, gemaakt) VALUES (?, ?, ?, ?, 'nieuw', ?)", id, volgNummer('HR'), b.id, naam, op);
    Post.zetKlaar(b.koper_id, 'herroeping', { bestelling: b.id, moment: new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeStyle: 'short', timeZone: ZONE }).format(op) }, `herroeping:${id}`);
  });
  return { ok: true, tekst: HERROEPEN };
}


// ==================== ELK UUR ====================

// Een melding gemist, of de server stond uit? Dan halen we hier alles in. Dit mag zo vaak als je wilt.
let loopt = null;
const bijwerken = () => (loopt ??= haalIn().finally(() => { loopt = null; }));
async function haalIn() {
  const probeer = async (werk) => { try { await werk(); } catch (fout) { console.error(`Bijwerken van de winkel: ${fout.message}`); } };
  for (const b of rijen("SELECT * FROM winkel_bestellingen WHERE status = 'open' AND betaal_ref IS NOT NULL AND proef = ? ORDER BY gemaakt DESC LIMIT 50", PROEF)) await probeer(() => verwerk(b.betaal_ref, b.aanbieder));
  for (const p of rijen("SELECT p.ref, b.aanbieder FROM winkel_betalingen p JOIN winkel_bestellingen b ON b.id = p.bestelling_id WHERE p.status IN ('open', 'bezig') AND p.abonnement_id IS NOT NULL AND p.proef = ? LIMIT 50", PROEF)) await probeer(() => verwerk(p.ref, p.aanbieder));
  // Geld kan tot ongeveer acht weken na een betaling worden teruggehaald. Daarom vragen we recente betalingen elke dag nog een keer na.
  for (const p of rijen("SELECT p.ref, b.aanbieder FROM winkel_betalingen p JOIN winkel_bestellingen b ON b.id = p.bestelling_id WHERE p.status = 'betaald' AND p.proef = ? AND p.betaald_op > ? AND p.gewijzigd < ? ORDER BY p.gewijzigd LIMIT 40", PROEF, tijd() - 60 * DAG, tijd() - DAG)) await probeer(() => verwerk(p.ref, p.aanbieder));
  for (const a of rijen("SELECT * FROM winkel_abonnementen WHERE status = 'loopt' AND abonnement_ref IS NULL")) await probeer(() => regelAbonnement(a.id));
  for (const a of rijen('SELECT * FROM winkel_abonnementen WHERE stop_nodig = 1')) await probeer(() => stopBijDienst(a.id));
  // Is een betaalde maand voorbij? Dan vragen we welke betalingen er zijn, en of het abonnement bij de betaaldienst nog loopt.
  for (const a of rijen("SELECT * FROM winkel_abonnementen WHERE status = 'loopt' AND abonnement_ref IS NOT NULL")) {
    if ((T.abonnementStand(a).tot ?? 0) > tijd()) continue;
    await probeer(async () => {
      const D = dienstVan(a.aanbieder);
      for (const ref of await D.betalingenVan(a.klant_ref, a.abonnement_ref)) if (rij('SELECT status FROM winkel_betalingen WHERE ref = ?', ref)?.status !== 'betaald') await verwerk(ref, a.aanbieder);
      const bij = await D.haalAbonnement(a.klant_ref, a.abonnement_ref);
      if (!bij || ['canceled', 'suspended', 'completed'].includes(bij.status)) doe("UPDATE winkel_abonnementen SET status = 'gestopt', opgezegd_op = COALESCE(opgezegd_op, ?), reden = 'gestopt bij de betaaldienst' WHERE id = ? AND status = 'loopt'", tijd(), a.id);
    });
  }
  await probeer(() => Post.opnieuw());
  T.ruimOp();
}

module.exports = { nogDoen, verkoop, dienst, dienstVan, aanbod, VINKJES, maandVerder, bestel, bestellingVan, verwerk, kijk, zegOp, stop, herroep, eisKoper, bijwerken };
