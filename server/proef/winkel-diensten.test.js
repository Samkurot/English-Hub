'use strict';

// De docentenbibliotheek met een nagemaakte Mollie en een nagemaakte mailserver op deze computer.
// Er gaat niets naar buiten en er is geen echte sleutel. Zo controleren we wat onze server verstuurt en wat hij met het antwoord doet.
// Het echte Mollie-account en de echte mailserver zijn hiermee nog niet getest.

const http = require('node:http');
const tls = require('node:tls');
const crypto = require('node:crypto');
const test = require('node:test');
const assert = require('node:assert/strict');

const SLEUTEL = 'test_nagemaaktVoorDeTest123';
process.env.MOLLIE_KEY = SLEUTEL;
Object.assign(process.env, { MAIL_SERVER: '127.0.0.1', MAIL_NAAM: 'postbode', MAIL_WACHTWOORD: 'geheim-voor-de-test', MAIL_AFZENDER: 'winkel@voorbeeld.nl' });
const { start } = require('./winkel-omgeving');

let hub, bank, adres, ids = {};
const wereld = { betalingen: new Map(), abonnementen: new Map(), klanten: 0, vragen: [], stuk: false };
const willekeurig = (soort) => `${soort}_${crypto.randomBytes(8).toString('hex')}`;
const euro = (cent) => ({ currency: 'EUR', value: (cent / 100).toFixed(2) });
// Een kleine Mollie: alleen de aanvragen die wij gebruiken, met antwoorden zoals in de documentatie
function mollie(vraag, antwoord) {
  let lijf = '';
  vraag.on('data', (d) => { lijf += d; });
  vraag.on('end', () => {
    const pad = vraag.url.split('?')[0], body = lijf ? JSON.parse(lijf) : null, stuur = (code, inhoud) => { antwoord.writeHead(code, { 'content-type': 'application/hal+json' }); antwoord.end(JSON.stringify(inhoud)); };
    wereld.vragen.push({ methode: vraag.method, pad, body, sleutel: vraag.headers.authorization, keer: vraag.headers['idempotency-key'] });
    if (vraag.headers.authorization !== `Bearer ${SLEUTEL}`) return stuur(401, { status: 401 });
    if (wereld.stuk) return stuur(503, { status: 503, detail: 'geheim antwoord van de betaaldienst' });
    let m;
    if (vraag.method === 'POST' && pad === '/customers') return stuur(201, { id: willekeurig('cst') });
    if (vraag.method === 'POST' && pad === '/payments') {
      const p = { id: willekeurig('tr'), mode: 'test', status: 'open', amount: body.amount, metadata: body.metadata, customerId: body.customerId, createdAt: new Date().toISOString() };
      wereld.betalingen.set(p.id, p);
      return stuur(201, { ...p, _links: { checkout: { href: `https://betaal.voorbeeld.nl/${p.id}` } } });
    }
    if ((m = pad.match(/^\/payments\/(tr_\w+)$/))) { const p = wereld.betalingen.get(m[1]); return p ? stuur(200, p) : stuur(404, { status: 404 }); }
    if ((m = pad.match(/^\/payments\/(tr_\w+)\/refunds$/))) { const p = wereld.betalingen.get(m[1]); p.amountRefunded = euro(Math.round(Number(p.amountRefunded?.value ?? 0) * 100 + Number(body.amount.value) * 100)); return stuur(201, { id: willekeurig('re'), status: 'pending' }); }
    if (vraag.method === 'POST' && (m = pad.match(/^\/customers\/(cst_\w+)\/subscriptions$/))) { const a = { id: willekeurig('sub'), status: 'active', klant: m[1], ...body }; wereld.abonnementen.set(a.id, a); return stuur(201, a); }
    if ((m = pad.match(/^\/customers\/cst_\w+\/subscriptions\/(sub_\w+)$/))) { const a = wereld.abonnementen.get(m[1]); if (vraag.method === 'DELETE') { if (a.status === 'canceled') return stuur(422, { status: 422 }); a.status = 'canceled'; } return stuur(200, a); }
    if ((m = pad.match(/^\/customers\/cst_\w+\/subscriptions\/(sub_\w+)\/payments$/))) return stuur(200, { _embedded: { payments: [...wereld.betalingen.values()].filter((p) => p.subscriptionId === m[1]) } });
    return stuur(404, { status: 404 });
  });
}
const meld = (ref) => fetch(`${hub.adres}/api/winkel/melding`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ id: ref }) });
const betaal = (ref) => Object.assign(wereld.betalingen.get(ref), { status: 'paid', paidAt: new Date().toISOString() });
const laatste = () => [...wereld.betalingen.keys()].at(-1);
const slug = (id) => require('../winkel/catalogus').opId(id).slug, zip = (id) => `/download/${require('../winkel/catalogus').opId(id).versie}/pakket.zip`;

test.before(async () => {
  bank = http.createServer(mollie); await new Promise((r) => bank.listen(0, '127.0.0.1', r));
  hub = await start();
  require('../winkel/mollie').zetBasis(`http://127.0.0.1:${bank.address().port}`);
  ids.los = await hub.maakPakket('A Parcel For Mollie'); ids.twee = await hub.maakPakket('Another Parcel');
});
test.after(async () => { await hub.sluit(); bank.closeAllConnections(); bank.close(); });

test('los kopen bij Mollie: het goede bedrag, en pas toegang als Mollie zelf “betaald” zegt', async () => {
  const b = hub.bezoeker(), a = await b.bestel('los', slug(ids.los), 'een@voorbeeld.nl'), ref = laatste(), v = wereld.vragen.find((x) => x.pad === '/payments');
  assert.equal(a.uit.naar, `https://betaal.voorbeeld.nl/${ref}`);
  assert.deepEqual([v.body.amount, v.body.sequenceType, 'customerId' in v.body, 'webhookUrl' in v.body], [{ currency: 'EUR', value: '3.95' }, 'oneoff', false, false]);
  assert.match(v.body.redirectUrl, /\/bestelling\/[\w-]+$/); assert.match(v.keer, /^betaling-/);
  // Een melding die van iemand anders komt, verandert niets: we vragen het altijd zelf na
  assert.equal((await meld(ref)).status, 200);
  assert.notEqual((await b.pak(zip(ids.los))).status, 200);
  assert.equal((await meld('tr_bestaatniet99')).status, 200); assert.equal((await meld("tr_1' OR 1=1")).status, 200);
  betaal(ref); await meld(ref); await meld(ref);
  assert.equal((await b.pak(zip(ids.los))).status, 200);
  assert.equal((await hub.post('een@voorbeeld.nl')).filter((m) => /klaar/.test(m.titel)).length, 1, 'één bevestiging, ook na twee meldingen');
});

test('klopt het bedrag of de munt niet, dan komt er geen toegang maar wel een signaal', async () => {
  const b = hub.bezoeker(); await b.bestel('los', slug(ids.twee), 'twee@voorbeeld.nl');
  const ref = laatste(), p = betaal(ref); p.amount = euro(1); await meld(ref);
  assert.notEqual((await b.pak(zip(ids.twee))).status, 200);
  assert.ok((await hub.ik.haal('winkel')).signalen.some((s) => /klopt niet/.test(s.tekst)));
});

test('Mollie doet het niet: niets besteld, een rustige uitleg en geen geheim in het logboek', async () => {
  const b = hub.bezoeker(), oud = console.error, regels = []; console.error = (...x) => regels.push(x.join(' '));
  wereld.stuk = true;
  try { const a = await b.bestel('los', slug(ids.twee), 'stuk@voorbeeld.nl'); assert.equal(a.status, 502); assert.match(a.uit.nl, /niets afgeschreven/); assert.equal((await meld(laatste())).status, 503); } finally { wereld.stuk = false; console.error = oud; }
  assert.ok(regels.length); assert.ok(!regels.join('\n').includes(SLEUTEL)); assert.ok(!/geheim antwoord/.test(regels.join('\n')));
});

test('abonnement bij Mollie: eerste betaling, elke maand daarna, opzeggen en terugbetalen', async () => {
  const b = hub.bezoeker(); wereld.vragen.length = 0;
  await b.bestel('maand', null, 'maand@voorbeeld.nl');
  const ref = laatste(), eerste = wereld.vragen.find((x) => x.pad === '/payments').body;
  assert.deepEqual([eerste.amount.value, eerste.sequenceType, /^cst_/.test(eerste.customerId)], ['9.95', 'first', true]);
  betaal(ref); await meld(ref); await require('../winkel/betalen').bijwerken();
  const abo = [...wereld.abonnementen.values()].at(-1), T = require('../winkel/betalen').maandVerder(Date.now(), 1), dag = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(T);
  assert.deepEqual([abo.amount.value, abo.interval, abo.startDate], ['9.95', '1 month', dag]);
  assert.equal(wereld.abonnementen.size, 1, 'nooit twee abonnementen bij één bestelling');
  assert.equal((await b.pak(zip(ids.los))).status, 200);
  // De volgende maand: Mollie maakt zelf een betaling en meldt die
  const p2 = { id: willekeurig('tr'), mode: 'test', status: 'paid', paidAt: new Date().toISOString(), amount: euro(995), customerId: abo.klant, subscriptionId: abo.id, createdAt: new Date().toISOString() };
  wereld.betalingen.set(p2.id, p2); assert.equal((await meld(p2.id)).status, 200);
  const rij = (await hub.ik.haal('winkel/abonnementen')).rijen[0], detail = await hub.ik.haal(`winkel/bestellingen/${rij.id}`);
  assert.equal(detail.betalingen.length, 2);
  // Een betaling van een vreemde klant hoort nergens bij
  const vreemd = { ...p2, id: willekeurig('tr'), customerId: 'cst_vreemd12345678', subscriptionId: 'sub_vreemd12345678' }; wereld.betalingen.set(vreemd.id, vreemd); await meld(vreemd.id);
  assert.equal((await hub.ik.haal(`winkel/bestellingen/${rij.id}`)).betalingen.length, 2);
  await hub.ik.handel('winkel-terugbetalen', { betaling: p2.id, bedrag: '9,95' });
  const terug = wereld.vragen.find((x) => x.pad.endsWith('/refunds')); assert.deepEqual([terug.body.amount.value, /^terug-tr_/.test(terug.keer)], ['9.95', true]);
  await hub.ik.handel('winkel-stop', { abonnement: rij.abonnement, meteen: false });
  assert.equal(abo.status, 'canceled');
  assert.ok(wereld.vragen.every((x) => x.sleutel === `Bearer ${SLEUTEL}`));
});

test('mail: het gesprek met de mailserver klopt, en zonder veilige verbinding gaat er niets weg', async () => {
  const gezien = [], psk = crypto.randomBytes(32), veilig = { ciphers: 'PSK-AES128-GCM-SHA256', minVersion: 'TLSv1.2', maxVersion: 'TLSv1.2' };
  let weiger = false;
  const server = tls.createServer({ ...veilig, pskCallback: () => psk }, (lijn) => {
    let inhoud = false, rest = ''; lijn.on('error', () => {});
    lijn.write('220 post.voorbeeld.nl\r\n');
    lijn.on('data', (d) => { rest += d; for (let i; (i = rest.indexOf('\r\n')) >= 0;) { const r = rest.slice(0, i); rest = rest.slice(i + 2); gezien.push(r); if (inhoud) { if (r === '.') { inhoud = false; lijn.write('250 aangenomen\r\n'); } } else if (r.startsWith('EHLO')) lijn.write('250-post.voorbeeld.nl\r\n250 AUTH PLAIN\r\n'); else if (r.startsWith('AUTH')) lijn.write('235 goed\r\n'); else if (r.startsWith('RCPT')) lijn.write(weiger ? '550 dit adres bestaat niet\r\n' : '250 goed\r\n'); else if (r === 'DATA') { inhoud = true; lijn.write('354 toe maar\r\n'); } else if (r === 'QUIT') lijn.end('221 dag\r\n'); else lijn.write('250 goed\r\n'); } });
  });
  server.on('tlsClientError', () => {});
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { stuurEcht } = require('../winkel/post'), poort = server.address().port, opties = { ...veilig, port: poort, pskCallback: () => ({ psk, identity: 'test' }), checkServerIdentity: () => undefined, servername: 'post.voorbeeld.nl' };
  test.after(() => server.close());
  await stuurEcht('docent@voorbeeld.nl', { titel: 'Je lespakket staat klaar: één les', tekst: 'Hoi,\n\n.Een regel met een punt vooraan.\nMet vriendelijke groet' }, opties);
  const alles = gezien.join('\n'), lijf = Buffer.from(gezien.slice(gezien.indexOf('') + 1, gezien.lastIndexOf('.')).join(''), 'base64').toString('utf8');
  assert.match(alles, /MAIL FROM:<winkel@voorbeeld\.nl>/); assert.match(alles, /RCPT TO:<docent@voorbeeld\.nl>/); assert.match(alles, /^Subject: =\?utf-8\?/im); assert.match(alles, /^To: .*docent@voorbeeld\.nl/im);
  assert.ok(/Een regel met een punt vooraan/.test(lijf) || /Een regel met een punt vooraan/.test(alles), alles.slice(0, 900));
  // Een adres met een extra regel erin wordt geweigerd voordat er iets weggaat
  await assert.rejects(stuurEcht('docent@voorbeeld.nl\r\nBcc: iemand@voorbeeld.nl', { titel: 'x', tekst: 'x' }, opties), /adres klopt niet/);
  weiger = true; await assert.rejects(stuurEcht('weg@voorbeeld.nl', { titel: 'x', tekst: 'x' }, opties), /ontvanger, code 550/);
  // Zonder een vertrouwd certificaat verbinden we niet
  await assert.rejects(stuurEcht('docent@voorbeeld.nl', { titel: 'x', tekst: 'x' }, { port: poort, servername: 'post.voorbeeld.nl' }));
  assert.ok(!gezien.slice(gezien.lastIndexOf('QUIT') + 1).some((r) => r.startsWith('AUTH') && gezien.filter((x) => x.startsWith('AUTH')).length > 2));
});
