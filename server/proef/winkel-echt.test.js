'use strict';

// De docentenbibliotheek op een server die niet de testomgeving is. De verkoop moet dan dicht blijven tot alles is ingesteld,
// de testbank mag niet bestaan, en de gratis lessen moeten gewoon werken. Alles in een tijdelijke map, met verzonnen gegevens.

const { pdf, docx, pptx, png, inZip } = require('./winkel-omgeving');
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ADRES, map, startEcht, typ, opruimen } = require('./echt');

test.after(opruimen);
const nummer = () => crypto.randomBytes(16).toString('hex'), wachtwoord = 'een lang geheim 5', STARTCODE = 'groene trein in Assen';
const goed = (a) => { assert.equal(a.status, 200, JSON.stringify(a.uit).slice(0, 400)); return a.uit; };
function telefoon(geheim, stap = 0) {
  const bits = [...geheim.replace(/=+$/, '')].map((t) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(t).toString(2).padStart(5, '0')).join(''), sleutel = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const teller = Buffer.alloc(8); teller.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + stap));
  const h = crypto.createHmac('sha1', sleutel).update(teller).digest(), plek = h[19] & 15;
  return String((h.readUInt32BE(plek) & 0x7fffffff) % 1000000).padStart(6, '0');
}
function zetCollectie(data) {
  for (const [nr, titel] of [[1, 'A Free Parcel'], [2, 'A Paid Parcel']]) {
    const m = path.join(data, 'startcollectie', titel.toLowerCase().replaceAll(' ', '-')); fs.mkdirSync(path.join(m, 'voorbeelden'), { recursive: true });
    const zet = { 'worksheet.pdf': ['werkblad-pdf', pdf(`${titel} sheet`)], 'worksheet.docx': ['werkblad-docx', docx(`${titel} sheet`)], 'slides.pptx': ['dias', pptx(titel)], 'guide.pdf': ['handleiding', pdf(`${titel} guide`)], 'answers.pdf': ['antwoorden', pdf(`${titel} answers`)] };
    for (const [naam, [, inhoud]] of Object.entries(zet)) fs.writeFileSync(path.join(m, naam), inhoud);
    fs.writeFileSync(path.join(m, 'voorbeelden', 'een.png'), png());
    fs.writeFileSync(path.join(m, 'pakket.json'), JSON.stringify({ nr, titel, gratis: nr === 1, bestanden: Object.entries(zet).map(([naam, [rol]]) => ({ naam, rol })), voorbeelden: [{ bestand: 'een.png', tekst: 'Een voorbeeld' }], pakket: { soort: 'pakket', samenvatting: 'Een verzonnen les om te testen of de echte server veilig is.', doelen: ['Ik kan dit testen.'], schoolsoorten: ['vmbo-kb'], leerjaren: [3], erk: ['A2'], vaardigheden: ['Grammar'], onderwerpen: ['past simple'], taalonderdeel: '', themas: [], werkvormen: [], lessen: 1, duur: 45, voorbereiding: 'Print het werkblad.', nodig: '', fasen: [{ naam: 'Start', min: 45, wat: 'Alles.', les: 1 }], steun: '', uitdaging: '', uitzondering: '', rechten: { maker: 'English Hub', bron: 'Zelf geschreven.', akkoord: true } } }));
  }
}

test('een echte server zonder sleutels: gratis werkt, verkopen kan niet, en de testbank bestaat niet', async () => {
  const instellingen = { ENGLISH_HUB_ADRES: ADRES, ENGLISH_HUB_STARTCODE: STARTCODE, MOLLIE_KEY: 'test_deSleutelVanDeTestomgeving' };
  zetCollectie(path.join(map, 'winkel'));
  const s = await startEcht('winkel', instellingen), post = (pad, body = {}) => s.vraag('POST', `/api/beheer/${pad}`, { verzoekId: nummer(), ...body });
  // Zonder dat jij iets doet, ziet een bezoeker de vorige website
  const oud = await s.vraag('GET', '/'); assert.ok(!/Plan less/.test(oud.uit)); assert.match(oud.uit, /Wat geef je vandaag?/);
  goed(await s.vraag('POST', '/api/begin', { startcode: STARTCODE, school: 'Proefschool', naam: 'Kim Proef', gebruikersnaam: 'kim.proef', wachtwoord }));
  const code = (await typ('winkel', ['eigenaar', 'kim.proef'], instellingen)).tekst.match(/[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/)[0], { geheim } = goed(await post('tweestap/begin', { wachtwoord }));
  goed(await post('tweestap/bevestig', { code: telefoon(geheim) })); goed(await post('eigenaar', { code }));
  let stap = 1;   // elke code werkt één keer, dus we nemen steeds de volgende
  const handel = async (soort, gegevens) => { const v = goed(await post(`handeling/${soort}/kijk`, { gegevens })); assert.ok(v.kan, `${soort}: ${v.waarom}`); return goed(await post(`handeling/${soort}`, { gegevens, merk: v.merk, reden: 'Voor de test', ...(v.opnieuw && { code: telefoon(geheim, stap++) }) })); };

  // De startlessen komen binnen als concept, en gaan pas online als de eigenaar ze heeft nagekeken
  assert.deepEqual(goed(await post('lespakketten-startcollectie')).nieuw.length, 2);
  const { rijen } = goed(await s.vraag('GET', '/api/beheer/lespakketten')); assert.ok(rijen.every((r) => r.status === 'concept'));
  for (const r of rijen) {
    assert.equal(goed(await post('handeling/les-publiceren/kijk', { gegevens: { les: r.id } })).kan, false);
    const les = goed(await s.vraag('GET', `/api/beheer/lespakketten/${r.id}`));
    goed(await s.vraag('PUT', `/api/beheer/lespakketten/${r.id}`, { titel: les.titel, revisie: les.revisie, bestanden: les.bestanden.map((b) => b.id), pakket: { ...les.pakket, nagekeken: { door: 'Kim Proef', op: '2026-01-05' } } }));
    if (/Free/.test(r.titel)) await handel('winkel-toegang', { les: r.id, gratis: true });
    await handel('les-publiceren', { les: r.id });
  }
  await handel('winkel-weergave', { keuze: 'bibliotheek' });

  // Een bezoeker: nieuwe koekjes, dus niet ingelogd
  s.koekjes.clear();
  const vind = async (slug) => { const p = (await s.vraag('GET', `/lesmateriaal/${slug}`)).uit; return [p, p.split('Past ook bij deze klas')[0].match(/\/download\/[\w-]+\/pakket\.zip/)?.[0]]; };
  assert.match((await s.vraag('GET', '/')).uit, /Plan less/);
  const [, zip] = await vind('a-free-parcel'), z = await s.vraag('GET', zip); assert.equal(z.status, 200); assert.ok(inZip(z.blok).length >= 5);
  const [betaald, geen] = await vind('a-paid-parcel'); assert.ok(!geen); assert.match(betaald, /Online kopen kan op dit moment niet/); assert.ok(!/MOLLIE|MAIL_/.test(betaald));
  const bestel = await s.vraag('POST', '/api/winkel/bestel', { soort: 'los', les: 'a-paid-parcel', email: 'een@voorbeeld.nl', verwacht: 395, verzoek: nummer(), akkoord: { voorwaarden: true, direct: true } });
  assert.deepEqual([bestel.status, bestel.uit.code], [409, 'dicht']);
  // Alles van de testomgeving bestaat hier niet
  for (const pad of ['/proefpost', '/proefbank/tr_test123456']) assert.equal((await s.vraag('GET', pad)).status, 404, pad);
  assert.equal((await s.vraag('POST', '/api/winkel/proefbank/tr_test123456', { keuze: 'betaald' })).status, 404);
  for (const pad of ['winkel/test', 'winkel', 'winkel/bestellingen']) assert.notEqual((await s.vraag('GET', `/api/beheer/${pad}`)).status, 200, pad);
  goed(await s.vraag('POST', '/api/inloggen', { gebruikersnaam: 'kim.proef', wachtwoord })); goed(await s.vraag('POST', '/api/inloggen/code', { code: telefoon(geheim, stap++) }).then((a) => (a.status === 200 ? a : s.vraag('POST', '/api/inloggen/code', { code: telefoon(geheim, 0) }))));
  assert.equal((await s.vraag('GET', '/api/beheer/winkel/test')).status, 404); assert.equal((await post('winkel/test/klok', { dagen: 31 })).status, 404);
  const o = goed(await s.vraag('GET', '/api/beheer/winkel')); assert.equal(o.verkoop.open, false); assert.ok(o.nogDoen.some((n) => n.wat === 'betaaldienst') && o.nogDoen.some((n) => n.wat === 'mail') && o.nogDoen.some((n) => n.wat === 'voorwaarden'));
  // Een tekst die nog niet af is, kun je niet goedkeuren
  const keur = await post('handeling/winkel-keuren/kijk', { gegevens: { wat: 'voorwaarden' } }); if (keur.status === 200 && keur.uit.kan) assert.equal((await post('handeling/winkel-keuren', { gegevens: { wat: 'voorwaarden' }, merk: keur.uit.merk })).status, 400);
  assert.ok(!s.uitvoer().includes('deSleutelVanDeTestomgeving'));
  await s.stop();
});
