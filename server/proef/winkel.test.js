'use strict';

// De docentenbibliotheek vanuit de bezoeker: zoeken, gratis downloaden, kopen, een abonnement en terugkomen via de mail.
// De letters zijn de acceptatietests uit de opdracht. Betalen en mailen is hier nagemaakt.

const { start, inZip, pdf } = require('./winkel-omgeving');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const DAG = 24 * 3600000;
let hub, ik, D, C, T, Instel, Betalen, Bank, ids;
const slug = (id) => D.rij('SELECT slug FROM winkel_aanbod WHERE les_id = ?', id).slug;
const versie = (id) => D.rij('SELECT versie_id AS v FROM bibliotheek WHERE id = ?', id).v;
const zipVan = (id, soort = 'pakket') => `/download/${versie(id)}/${soort}.zip`;
const aantal = (tabel, waar = '1 = 1') => D.rij(`SELECT COUNT(*) AS n FROM ${tabel} WHERE ${waar}`).n;
// Zet de klok verder, laat de testbank afschrijven en laat de server bijwerken. Precies wat de knop in het beheer doet.
const verder = (dagen) => ik.maak('winkel/test/klok', { dagen });

before(async () => {
  hub = await start(); ({ ik } = hub);
  D = require('../database'); C = require('../winkel/catalogus'); T = require('../winkel/toegang'); Instel = require('../winkel/instel'); Betalen = require('../winkel/betalen'); Bank = require('../winkel/proefbank');
  ids = { tas: await hub.maakPakket('The Lost Umbrella', { gratis: true }), stad: await hub.maakPakket('A Quiet Street', { gratis: true, vaardigheden: ['Reading'], schoolsoorten: ['havo'], erk: ['B1'], duur: 50, fasen: [{ naam: 'Lezen', min: 50, wat: 'Lees de tekst.', les: 1 }], onderwerpen: ['verkeer'], taalonderdeel: '' }), feest: await hub.maakPakket('Join Our Quiz Night', { gratis: true, vaardigheden: ['Writing'], schoolsoorten: ['isk'], leerjaren: [], erk: ['A1'], onderwerpen: ['uitnodiging'], taalonderdeel: '' }), baan: await hub.maakPakket('My First Shift', { vaardigheden: ['Speaking'], onderwerpen: ['werk'], taalonderdeel: '' }), klacht: await hub.maakPakket('A Broken Lamp', { vaardigheden: ['Writing'], schoolsoorten: ['vmbo-gt'], erk: ['B1'], onderwerpen: ['klacht'], taalonderdeel: '' }) };
});
after(() => hub.sluit());

test('A. Een bezoeker ziet de slogan, vindt de les met een gewone zin en downloadt zonder iets in te vullen', async () => {
  const b = hub.bezoeker(), home = await b.pagina('/');
  assert.equal(home.status, 200);
  assert.match(home.tekst, /<h1[^>]*>Plan less\. Teach more\.<\/h1>/);
  assert.doesNotMatch(home.tekst, /inloggen|registreren|wachtwoord|per leerling|schoolprijs/i);
  // Het menu links: vaste volgorde, elke link werkt, en waar nog niets is staat "Later" zonder link
  const menu = home.tekst.match(/<nav id="hoofdmenu"[\s\S]*?<\/nav>/)[0], namen = [...menu.matchAll(/<li>.*?<\/span><span>([^<]+)/g)].map((m) => m[1]);
  assert.deepEqual(namen, ['Al het lesmateriaal', 'Bekijk de lessen', 'Voor je klas', 'Bekijk de lessen', 'Voor je klas', 'Bekijk het dorp', 'Printen voor je klas', 'Grammatica', 'PowerPoints', 'Werkbladen', 'Generator', 'Grade Studio', 'Toetsen', 'Lezen', 'Schrijven', 'Luisteren', 'Spreken', 'Meer', 'Lespakketten', 'Prijzen', 'Mijn toegang']);
  const later = [...menu.matchAll(/<span class="nogniet">.*?<\/span><span>([^<]+)/g)].map((m) => m[1]);
  assert.deepEqual(later.filter((x) => ['Toetsen', 'Meer', 'Grammatica', 'Lezen', 'Schrijven', 'Spreken'].includes(x)), ['Grammatica', 'Toetsen', 'Lezen', 'Schrijven', 'Spreken', 'Meer'], 'hier zijn nog geen losse lessen');
  for (const [, naar] of menu.matchAll(/href="([^"]+)"/g)) assert.equal((await b.pagina(naar)).status, 200, naar);
  const lijst = await b.pagina('/lesmateriaal?zoek=klas+3+kader+past+simple+45+minuten');
  assert.match(lijst.tekst, /The Lost Umbrella/);
  assert.doesNotMatch(lijst.tekst.split('</main>')[0], /A Quiet Street|My First Shift/);
  assert.equal((await b.pagina(`/lesmateriaal/${slug(ids.tas)}`)).status, 200);
  const alles = await b.pak(zipVan(ids.tas)), leerling = await b.pak(zipVan(ids.tas, 'leerling'));
  assert.deepEqual([alles.status, leerling.status, b.koekjes.size], [200, 200, 0]);
  assert.match(alles.koppen.get('content-disposition'), /The_Lost_Umbrella_v1\.zip/);
  assert.equal(inZip(alles.inhoud).length, 6);
  assert.ok(inZip(alles.inhoud).some((n) => n.startsWith('Voor de docent/') && n.includes('antwoorden')));
  assert.ok(!inZip(leerling.inhoud).some((n) => /antwoorden|handleiding|dias/.test(n)), 'de leerlingzip bevat geen docentbestand');
});

// De map met de generator staat niet op GitHub. Deze test klopt met en zonder die map: de website belooft alleen wat er echt is.
test('De Grammaticagenerator staat er helemaal, of wordt nergens beloofd', async () => {
  const { aanwezig } = require('../winkel/generatorkoppeling'), b = hub.bezoeker(), paden = ['/', '/prijzen', '/vragen', '/afrekenen?soort=maand', '/gebruiksvoorwaarden', '/verkoopvoorwaarden', '/privacy', '/mijn-toegang'];
  for (const pad of paden) {
    const { status, tekst } = await b.pagina(pad), rest = tekst.replace(/<nav id="hoofdmenu"[\s\S]*?<\/nav>/, '');
    if (!aanwezig) { assert.doesNotMatch(rest, /grammaticagenerator|oefenbladen maken/i, pad); assert.ok(!tekst.includes('href="/grammaticagenerator"'), pad); }
    assert.ok([200, 404].includes(status), pad);
  }
  assert.equal((await b.pagina('/grammaticagenerator')).status, aanwezig ? 200 : 404);
  assert.equal((await b.pagina('/prijzen')).tekst.includes('Grammaticagenerator'), aanwezig);
  const kaart = await b.pagina('/sitemap.xml'); assert.equal(kaart.status, 200); assert.equal(kaart.tekst.includes('/grammaticagenerator'), aanwezig);
  const beheer = await ik.haal('winkel/generator'); assert.equal(beheer.ontbreekt === true, !aanwezig);
  if (!aanwezig) await assert.rejects(ik.maak('winkel/generator/kostentest', {}), /staat niet op deze server/);
});

test('B. Een betaald pakket laat echte voorbeelden en twee prijzen zien, maar geeft nergens het bestand', async () => {
  const b = hub.bezoeker(), { tekst } = await b.pagina(`/lesmateriaal/${slug(ids.baan)}`), item = C.opId(ids.baan);
  assert.match(tekst, /Koop dit lespakket voor €\u00a03,95/);
  assert.match(tekst, /Neem het abonnement voor €\u00a09,95 per maand/);
  assert.match(tekst, /Al betaald\?/);
  assert.equal((await b.pak(`/voorbeeld/${item.voorbeelden[0].id}`)).status, 200);
  // Elk adres dat iemand kan proberen: de zip, losse bestanden, het beheer, een map, en een ander nummer
  const paden = [zipVan(ids.baan), zipVan(ids.baan, 'leerling'), ...item.bestanden.flatMap((x) => [`/download/${item.versie}/${x.id}`, `/voorbeeld/${x.id}`, `/api/bestanden/${x.id}`, `/api/beheer/bestanden/${x.id}/download`, `/bestanden/${x.id}`, `/startcollectie/${x.naam}`, `/server/${x.naam}`]), `/download/${item.versie}/..%2fpakket.zip`, `/download/niets/pakket.zip`, `/voorvertoning/${ids.baan}`, `/api/beheer/lespakketten/${ids.baan}/zip`];
  for (const pad of paden) { const a = await b.pak(pad); assert.ok([401, 403, 404].includes(a.status), `${pad} geeft ${a.status}`); assert.ok(!a.inhoud.includes('GEHEIM'), pad); }
  // De scripts waarmee de vorige website materiaal maakt: ook niet met een hoofdletter of een extra streepje
  for (const pad of ['/js/werkbladmaker.js', '/js/Werkbladmaker.js', '/js//generator.js', '/js/%5Cwordmaker.js', '/JS/puzzels.js', '/server/winkel/generator/maker.js']) assert.equal((await b.pak(pad)).status, 404, pad);
  for (const pad of ['/js/winkel.js', '/js/oefenblad.js', '/js/cijfer.js']) assert.equal((await b.pak(pad)).status, 200, pad);
  // De drie gratis lessen blijven voor iedereen werken
  for (const id of [ids.tas, ids.stad, ids.feest]) assert.equal((await b.pak(zipVan(id))).status, 200);
});

test('C. Los kopen geeft alleen die les, en werkt later ook op een ander apparaat', async () => {
  const b = hub.bezoeker(), { id } = await b.koop('los', slug(ids.baan), 'docent.een@voorbeeld.nl');
  const kijk = await b.doe('GET', `/api/winkel/bestelling/${id}`);
  assert.equal(kijk.status, 'betaald');
  assert.equal(kijk.naar, `/lesmateriaal/${slug(ids.baan)}#gelukt`);
  assert.equal((await b.pak(zipVan(ids.baan))).status, 200);
  assert.equal((await b.pak(zipVan(ids.klacht))).status, 403, 'een andere betaalde les blijft dicht');
  const b1 = D.rij('SELECT * FROM winkel_bestellingen WHERE id = ?', id);
  assert.deepEqual([b1.bedrag, b1.valuta, b1.soort, b1.status], [395, 'EUR', 'los', 'betaald']);
  const [mail] = await hub.post('docent.een@voorbeeld.nl');
  assert.match(mail.tekst, new RegExp(b1.nummer)); assert.match(mail.tekst, /My First Shift/); assert.match(mail.tekst, /3,95/); assert.match(mail.tekst, /mijn-toegang/);
  // Een ander apparaat: alleen het adres typen geeft niets
  const ander = hub.bezoeker(), a = await ander.doe('POST', '/api/winkel/link', { email: 'Docent.Een@voorbeeld.nl ' });
  assert.match(a.tekst, /Hoort er een aankoop/);
  assert.equal((await ander.pak(zipVan(ids.baan))).status, 403);
  const code = await hub.codeUit('docent.een@voorbeeld.nl');
  await ander.doe('POST', '/api/winkel/open', { code, onthoud: true });
  assert.equal((await ander.pak(zipVan(ids.baan))).status, 200);
  assert.match((await ander.pagina('/mijn-toegang')).tekst, /My First Shift/);
  // Nog een keer bestellen kan niet, en kost dus ook niets
  const nog = await ander.bestel('los', slug(ids.baan), 'docent.een@voorbeeld.nl');
  assert.deepEqual([nog.status, nog.uit.code], [409, 'al-toegang']);
  const derde = hub.bezoeker(), dubbel = await derde.bestel('los', slug(ids.baan), 'docent.een@voorbeeld.nl');
  assert.equal(dubbel.uit.dubbel, true); assert.equal(dubbel.uit.naar, undefined);
  assert.equal((await derde.pak(zipVan(ids.baan))).status, 403);
  assert.equal(aantal('winkel_bestellingen', "status = 'betaald' AND les_id = '" + ids.baan + "'"), 1);
  // Toegang op dit apparaat beëindigen
  await ander.doe('POST', '/api/winkel/vergeet');
  assert.equal((await ander.pak(zipVan(ids.baan))).status, 403);
  assert.equal((await b.pak(zipVan(ids.baan))).status, 200, 'het andere apparaat houdt toegang');
});

test('D en E. Een abonnement geeft alles, ook nieuwe lessen, en stopt aan het einde van de betaalde maand', async () => {
  const b = hub.bezoeker(), mail = 'docent.twee@voorbeeld.nl';
  await b.koop('los', slug(ids.klacht), mail);
  assert.equal((await b.pak(zipVan(ids.baan))).status, 403);
  await b.koop('maand', null, mail);
  assert.equal((await b.pak(zipVan(ids.baan))).status, 200);
  const nieuw = await hub.maakPakket('The Night Train', { vaardigheden: ['Listening'], onderwerpen: ['reizen'], taalonderdeel: '' });
  assert.equal((await b.pak(zipVan(nieuw))).status, 200, 'een nieuwe les hoort er meteen bij');
  const a = D.rij('SELECT * FROM winkel_abonnementen'), betaald = () => aantal('winkel_betalingen', `abonnement_id = '${a.id}' AND status = 'betaald'`);
  assert.equal(a.bedrag, 995); assert.equal(betaald(), 1);
  // Verlengen: na een maand komt er precies één betaling bij, op de goede dag
  await verder(33);
  assert.equal(betaald(), 2);
  const [eerste, tweede] = D.rijen('SELECT * FROM winkel_betalingen WHERE abonnement_id = ? ORDER BY van', a.id);
  assert.equal(tweede.van, eerste.tot); assert.equal(tweede.van, Betalen.maandVerder(a.begin, 1)); assert.equal(tweede.tot, Betalen.maandVerder(a.begin, 2));
  assert.equal((await b.pak(zipVan(ids.baan))).status, 200);
  await Betalen.bijwerken(); await Betalen.verwerk(tweede.ref, 'proefbank');
  assert.equal(betaald(), 2, 'nog een keer kijken verandert niets');
  assert.equal((await hub.post(mail)).filter((p) => p.soort === 'verlengd').length, 1);
  // Opzeggen kan pas na een link uit de mail
  assert.equal((await b.vraag('POST', '/api/winkel/opzeggen', { id: a.id })).status, 403);
  await b.doe('POST', '/api/winkel/link', { email: mail });
  await b.doe('POST', '/api/winkel/open', { code: await hub.codeUit(mail), onthoud: true });
  const uit = await b.doe('POST', '/api/winkel/opzeggen', { id: a.id });
  assert.equal(uit.tot, tweede.tot);
  assert.equal(Bank.alles().find((x) => x.soort === 'abonnement').status, 'canceled');
  assert.equal((await b.pak(zipVan(ids.baan))).status, 200, 'de betaalde maand blijft open');
  await verder(31);
  assert.equal(betaald(), 2, 'na het opzeggen wordt niets meer afgeschreven');
  assert.equal((await b.pak(zipVan(ids.baan))).status, 403); assert.equal((await b.pak(zipVan(nieuw))).status, 403);
  assert.equal((await b.pak(zipVan(ids.klacht))).status, 200, 'de losse koop blijft werken');
  assert.equal((await b.pak(zipVan(ids.tas))).status, 200, 'gratis blijft gratis');
});

test('F. Geen betaling is geen toegang, en een melding die dubbel of te laat komt doet geen kwaad', async () => {
  for (const keuze of ['geannuleerd', 'mislukt', 'verlopen']) {
    const b = hub.bezoeker(), { id } = await b.koop('los', slug(ids.baan), `${keuze}@voorbeeld.nl`, keuze);
    assert.equal((await b.doe('GET', `/api/winkel/bestelling/${id}`)).status, keuze);
    assert.equal((await b.pak(zipVan(ids.baan))).status, 403, keuze);
    assert.equal((await hub.post(`${keuze}@voorbeeld.nl`)).length, 0);
  }
  // Alleen terugkomen op de pagina is geen bewijs
  const b = hub.bezoeker(), { ref, id } = await b.koop('los', slug(ids.baan), 'laat@voorbeeld.nl', null);
  assert.match((await b.pagina(`/bestelling/${id}`)).tekst, /We controleren je betaling\. Je hoeft niet opnieuw te betalen\./);
  assert.equal((await b.pak(zipVan(ids.baan))).status, 403);
  await b.doe('POST', `/api/winkel/proefbank/${ref}`, { keuze: 'bezig' });
  assert.equal((await b.doe('GET', `/api/winkel/bestelling/${id}`)).status, 'bezig');
  // De docent sluit de browser. De bank bevestigt later, en de betaaldienst meldt dat drie keer tegelijk.
  Bank.kies(ref, 'betaald');
  const meld = () => fetch(`${hub.adres}/api/winkel/melding`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `id=${ref}` });
  assert.deepEqual((await Promise.all([meld(), meld(), meld()])).map((a) => a.status), [200, 200, 200]);
  assert.equal(aantal('winkel_betalingen', `ref = '${ref}'`), 1);
  assert.equal((await hub.post('laat@voorbeeld.nl')).length, 1, 'één bevestiging');
  assert.equal((await b.pak(zipVan(ids.baan))).status, 200);
  // Dezelfde knop twee keer: één bestelling
  const c = hub.bezoeker(), verzoek = require('./winkel-omgeving').nummer(), [een, twee] = [await c.bestel('maand', null, 'snel@voorbeeld.nl', { verzoek }), await c.bestel('maand', null, 'snel@voorbeeld.nl', { verzoek })];
  assert.equal(een.uit.naar, twee.uit.naar);
  const ref2 = een.uit.naar.slice(11); await c.doe('POST', `/api/winkel/proefbank/${ref2}`, { keuze: 'betaald' });
  await Promise.all([Betalen.verwerk(ref2, 'proefbank'), Betalen.verwerk(ref2, 'proefbank')]);
  assert.equal(aantal('winkel_abonnementen a JOIN winkel_kopers k ON k.id = a.koper_id', "k.email = 'snel@voorbeeld.nl'"), 1);
  // Een onbekend nummer, of een ander bedrag dan afgesproken
  assert.equal((await fetch(`${hub.adres}/api/winkel/melding`, { method: 'POST', body: new URLSearchParams({ id: 'tr_bestaatniet' }) })).status, 200);
  const d = hub.bezoeker(), koop = await d.koop('los', slug(ids.baan), 'bedrag@voorbeeld.nl', null), g = JSON.parse(D.rij('SELECT gegevens FROM winkel_testbank WHERE ref = ?', koop.ref).gegevens);
  D.doe('UPDATE winkel_testbank SET gegevens = ? WHERE ref = ?', JSON.stringify({ ...g, status: 'betaald', bedrag: 1 }), koop.ref);
  await Betalen.verwerk(koop.ref, 'proefbank');
  assert.equal((await d.pak(zipVan(ids.baan))).status, 403, 'een verkeerd bedrag geeft geen toegang');
  assert.ok((await ik.haal('winkel')).signalen.some((s) => s.sleutel === `winkel:afwijking:${koop.ref}`));
  // Een verkeerde prijs uit de browser wordt geweigerd
  assert.equal((await hub.bezoeker().bestel('los', slug(ids.baan), 'x@voorbeeld.nl', { prijs: 1 })).uit.code, 'prijs');
});

test('G. Een oude link werkt niet, en niemand ziet de bestelling van een ander', async () => {
  const mail = 'docent.vijf@voorbeeld.nl', b = hub.bezoeker();
  await hub.bezoeker().koop('los', slug(ids.baan), mail);
  await b.doe('POST', '/api/winkel/link', { email: mail });
  const oud = await hub.codeUit(mail);
  Instel.zetKlok(Instel.vooruit() + 31 * 60000);
  assert.equal((await b.vraag('POST', '/api/winkel/open', { code: oud })).status, 410, 'na 30 minuten is de link verlopen');
  await b.doe('POST', '/api/winkel/link', { email: mail });
  const vers = await hub.codeUit(mail);
  assert.notEqual(vers, oud);
  await b.doe('POST', '/api/winkel/open', { code: vers });
  const c = hub.bezoeker();
  assert.equal((await c.vraag('POST', '/api/winkel/open', { code: vers })).status, 410, 'een link werkt één keer');
  assert.equal((await c.vraag('POST', '/api/winkel/open', { code: 'x'.repeat(43) })).status, 410);
  // De code staat nergens in de database, en een onbekend adres krijgt hetzelfde antwoord
  assert.ok(!JSON.stringify(D.rijen('SELECT merk FROM winkel_links')).includes(vers));
  const [ken, onbekend] = [await c.doe('POST', '/api/winkel/link', { email: 'docent.twee@voorbeeld.nl' }), await c.doe('POST', '/api/winkel/link', { email: 'niemand@voorbeeld.nl' })];
  assert.deepEqual(ken, onbekend);
  assert.equal((await hub.post('niemand@voorbeeld.nl')).length, 0);
  // Bestelnummer en e-mailadres zijn geen sleutel
  const { id, nummer } = D.rij("SELECT b.id, b.nummer FROM winkel_bestellingen b JOIN winkel_kopers k ON k.id = b.koper_id WHERE k.email = ? AND b.status = 'betaald'", mail);
  assert.equal((await c.vraag('GET', `/api/winkel/bestelling/${id}`)).status, 404);
  const pagina = (await c.pagina(`/bestelling/${id}`)).tekst;
  assert.ok(!pagina.includes(nummer) && !pagina.includes(mail) && !pagina.includes('My First Shift'));
  assert.doesNotMatch((await c.pagina('/mijn-toegang')).tekst, new RegExp(nummer));
  const h = await c.doe('POST', '/api/winkel/herroep', { naam: 'Iemand', nummer, email: 'verkeerd@voorbeeld.nl' }), goed = await c.doe('POST', '/api/winkel/herroep', { naam: 'Iemand', nummer: 'EH-2026-9999', email: mail });
  assert.deepEqual(h, goed); assert.equal(aantal('winkel_herroepingen'), 0);
  // Te vaak proberen stopt vanzelf
  const statussen = [];
  for (let i = 0; i < 12; i++) statussen.push((await c.vraag('POST', '/api/winkel/link', { email: `gok${i}@voorbeeld.nl` })).status);
  assert.ok(statussen.includes(429));
});

test('De oude website is dicht voor bezoekers, en de vorige weergave komt met één schakelaar terug', async () => {
  const b = hub.bezoeker(), tabellen = ['winkel_bestellingen', 'winkel_betalingen', 'winkel_abonnementen', 'bibliotheek', 'bibliotheekversies', 'bestanden', 'user'], tel = () => tabellen.map((t) => aantal(t)), voor = tel();
  for (const pad of ['/teacher.html', '/klassen.html', '/lessen/overzicht.json', '/powerpoints/a2/adjective-order.pptx', '/server/start.js', '/.env']) assert.equal((await b.pak(pad)).status, 404, pad);
  assert.equal((await b.pak('/inloggen.html')).status, 200, 'wie al een account heeft, kan inloggen');
  await ik.handel('winkel-weergave', { keuze: 'vorig' });
  assert.match((await b.pagina('/')).tekst, /Teacher Hub|Grammar/);
  assert.equal((await b.pak('/lesmateriaal')).status, 302);
  assert.equal((await b.pak('/powerpoints/a2/adjective-order.pptx')).status, 200);
  assert.equal((await b.pagina('/al-betaald')).status, 200, 'wie iets kocht, kan er nog bij');
  await ik.handel('winkel-weergave', { keuze: 'bibliotheek' });
  assert.match((await b.pagina('/')).tekst, /Plan less\. Teach more\./);
  assert.deepEqual(tel(), voor, 'er is niets verwijderd');
  assert.equal(pdf('x').subarray(0, 5).toString(), '%PDF-');
});
