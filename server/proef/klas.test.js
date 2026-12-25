'use strict';

// Test: de hele weg van klaarzetten tot feedback, met verzonnen accounts.
// De nummers horen bij de tien controles uit de opdracht. Elke persoon heeft een eigen browser met eigen cookies.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { startServer } = require('./omgeving');   // altijd als eerste
const { BRIEF } = require('../voorbeeld');

const opslagId = () => crypto.randomUUID();
const wacht = (ms) => new Promise((klaar) => setTimeout(klaar, ms));
const LEZEN = { module: 'reading', thema: 'uk/windrush-day', niveau: 'a1', delen: [0, 1] };
const BRIEF_A2 = { module: 'writing', opdracht: 'A2-I-01', kader: true, controle: true };
const BRIEF_B1 = { module: 'writing', opdracht: 'B1-I-01' };

let hub, school, andereSchool, docent, andereDocent, vreemdeDocent, noor, sem, yara, lio, vreemd, klas, andereKlas;

async function maakLes(wie, varianten, kop = {}) {
  const uit = [];
  for (const v of varianten) {
    const onderdelen = [];
    for (const [bron, verplicht = true] of v.delen) onderdelen.push({ materiaalId: (await wie.doe('POST', '/api/materiaal', bron)).id, verplicht });
    uit.push({ naam: v.naam, niveau: v.niveau, onderdelen });
  }
  return wie.doe('POST', '/api/lessen', { titel: 'Windrush Day', leerdoel: 'I can read and write.', instructie: 'Read first.', niveau: 'A2', varianten: uit, ...kop });
}
const zetKlaar = async (wie, les, doelen, meer = {}) => (await wie.doe('POST', `/api/lessen/${les.id}/klaarzetten`, { doelen, wanneer: 'nu', ...meer })).uitgaven;
async function kiesDeel(leerling, uitgaveId, nummer) {
  const les = await leerling.doe('GET', `/api/mijn/lessen/${uitgaveId}`);
  return (await leerling.doe('POST', `/api/onderdelen/${les.delen[nummer].id}/begin`)).pogingId;
}

test.before(async () => {
  hub = await startServer();
  school = await hub.maakSchool('Testschool');
  andereSchool = await hub.maakSchool('Andere school');
  docent = await hub.maakMens('docent', 'docent', school);
  andereDocent = await hub.maakMens('docent.twee', 'docent', school);
  vreemdeDocent = await hub.maakMens('docent.ver', 'docent', andereSchool);
  [noor, sem, yara, lio] = await Promise.all(['noor', 'sem', 'yara', 'lio'].map((n) => hub.maakMens(n, 'leerling', school)));
  vreemd = await hub.maakMens('vreemd', 'leerling', andereSchool);
  klas = (await docent.doe('POST', '/api/klassen', { naam: '2K', schooljaar: '2026-2027', niveau: 'A2' })).id;
  andereKlas = (await andereDocent.doe('POST', '/api/klassen', { naam: '3M', schooljaar: '2026-2027' })).id;
});
test.after(() => hub.sluit());

test('2. een klasuitnodiging werkt voor meer leerlingen, maar nooit dubbel', async () => {
  const uitnodiging = await docent.doe('POST', `/api/klassen/${klas}/uitnodiging`, { minuten: 30 });
  const link = uitnodiging.link.split('#')[1];
  assert.match(uitnodiging.code, /^[A-Z2-9]{3}-[A-Z2-9]{4}$/);
  assert.match(link, /^[0-9a-f]{64}$/);
  // Zonder inloggen zie je niets, ook niet de naam van de klas
  assert.equal((await hub.maakBrowser().vraag('POST', '/api/uitnodiging', { link })).status, 401);
  // De klasnaam ter controle, en dan meedoen: met de link of met de code
  assert.deepEqual(await noor.doe('POST', '/api/uitnodiging', { link }), { naam: '2K', schooljaar: '2026-2027', status: 'nieuw' });
  assert.equal((await noor.doe('POST', '/api/uitnodiging/meedoen', { link })).status, 'wacht');
  assert.equal((await sem.doe('POST', '/api/uitnodiging/meedoen', { code: uitnodiging.code.toLowerCase().replace('-', ' ') })).status, 'wacht');
  assert.equal((await noor.doe('POST', '/api/uitnodiging/meedoen', { link })).status, 'wacht');   // nog een keer klikken
  await yara.doe('POST', '/api/uitnodiging/meedoen', { link });

  let stand = await docent.doe('GET', `/api/klassen/${klas}`);
  assert.equal(stand.wachten.length, 3);
  assert.equal(stand.leerlingen.length, 0);
  assert.deepEqual((await noor.doe('GET', '/api/mijn')).lessen, []);
  for (const l of stand.wachten) await docent.doe('POST', `/api/klassen/${klas}/leden/${l.id}`, { actie: 'toelaten' });
  assert.equal((await noor.doe('POST', '/api/uitnodiging/meedoen', { link })).status, 'lid');
  stand = await docent.doe('GET', `/api/klassen/${klas}`);
  assert.equal(stand.leerlingen.length, 3);

  // Een andere school komt niet binnen en krijgt geen klasnaam te zien
  const geweigerd = await vreemd.vraag('POST', '/api/uitnodiging', { link });
  assert.equal(geweigerd.status, 410);
  assert.ok(!geweigerd.tekst.includes('2K'));

  // Een nieuwe uitnodiging maakt de oude ongeldig. Wie al lid is, komt nog wel binnen.
  const nieuw = await docent.doe('POST', `/api/klassen/${klas}/uitnodiging`, { minuten: 30 });
  assert.notEqual(nieuw.code, uitnodiging.code);
  assert.equal((await lio.vraag('POST', '/api/uitnodiging', { link })).status, 410);
  assert.equal((await noor.doe('POST', '/api/uitnodiging', { link })).status, 'lid');
  assert.equal((await lio.doe('POST', '/api/uitnodiging', { code: nieuw.code })).status, 'nieuw');
  // Gesloten en verlopen
  await docent.doe('DELETE', `/api/klassen/${klas}/uitnodiging`);
  assert.equal((await lio.vraag('POST', '/api/uitnodiging', { code: nieuw.code })).status, 410);
  const derde = await docent.doe('POST', `/api/klassen/${klas}/uitnodiging`, { minuten: 30 });
  require('../database').doe('UPDATE uitnodigingen SET verloopt = ? WHERE gesloten_op IS NULL', Date.now() - 1);
  assert.equal((await lio.vraag('POST', '/api/uitnodiging', { code: derde.code })).status, 410);
  assert.ok((await noor.logIn('noor')).rol);

  // Verwijderd: met de oude uitnodiging kom je niet terug. Met een nieuwe moet de docent je weer toelaten.
  const vierde = await docent.doe('POST', `/api/klassen/${klas}/uitnodiging`, { minuten: 30 });
  await lio.doe('POST', '/api/uitnodiging/meedoen', { code: vierde.code });
  await docent.doe('POST', `/api/klassen/${klas}/leden/${lio.id}`, { actie: 'toelaten' });
  await wacht(5);
  await docent.doe('POST', `/api/klassen/${klas}/leden/${lio.id}`, { actie: 'verwijderen' });
  assert.equal((await lio.vraag('POST', '/api/uitnodiging/meedoen', { code: vierde.code })).status, 403);
  await wacht(5);
  const vijfde = await docent.doe('POST', `/api/klassen/${klas}/uitnodiging`, { minuten: 30 });
  assert.equal((await lio.doe('POST', '/api/uitnodiging/meedoen', { code: vijfde.code })).status, 'wacht');
  await docent.doe('POST', `/api/klassen/${klas}/leden/${lio.id}`, { actie: 'afwijzen' });
});

test('30 leerlingen loggen op hetzelfde moment in', async () => {
  const namen = Array.from({ length: 30 }, (_, i) => `klas.${i + 10}`);
  await Promise.all(namen.map((n) => hub.maakMens(n, 'leerling', school)));
  const wie = await Promise.all(namen.map(async (n) => { const b = hub.maakBrowser(); await b.logIn(n); return (await b.doe('GET', '/api/ik')).ik.gebruikersnaam; }));
  assert.deepEqual(wie, namen);
});

test('2. te veel foute codes: even wachten', async () => {
  const raadster = await hub.maakMens('raadster', 'leerling', school);
  let status;
  for (let i = 0; i < 11; i++) ({ status } = await raadster.vraag('POST', '/api/uitnodiging', { code: 'AAAAAAA' }));
  assert.equal(status, 429);
});

test('1. concept bewaren, opnieuw openen en plannen', async () => {
  const les = await maakLes(docent, [{ naam: 'A2', niveau: 'A2', delen: [[LEZEN], [BRIEF_A2]] }, { naam: 'B1', niveau: 'B1', delen: [[BRIEF_B1]] }]);
  // Het concept staat op het account: een tweede browser van dezelfde docent ziet het ook
  const thuis = hub.maakBrowser();
  await thuis.logIn('docent');
  const open = await thuis.doe('GET', `/api/lessen/${les.id}`);
  assert.equal(open.varianten[0].onderdelen.length, 2);
  const gewijzigd = await thuis.doe('PUT', `/api/lessen/${les.id}`, { ...open, titel: 'Windrush Day 2', varianten: open.varianten });
  assert.equal(gewijzigd.revisie, 2);
  assert.equal((await docent.vraag('PUT', `/api/lessen/${les.id}`, { ...les })).status, 409);   // een oud venster schrijft niets over
  assert.equal((await andereDocent.vraag('GET', `/api/lessen/${les.id}`)).status, 404);

  const { id: groep } = await docent.doe('POST', `/api/klassen/${klas}/groepen`, { naam: 'B1 group', leden: [yara.id] });
  const [a2, b1] = open.varianten.map((v) => v.id);
  const straks = Temporal.Now.zonedDateTimeISO('Europe/Amsterdam').add({ hours: 2 }).toPlainDateTime().toString({ smallestUnit: 'minute' });
  const doelen = [{ variant: a2, klasId: klas, soort: 'leerlingen', leerlingen: [noor.id] }, { variant: b1, klasId: klas, soort: 'groep', groepId: groep }];
  const [uitgave] = await zetKlaar(docent, les, doelen, { wanneer: 'later', start: straks });
  // Voor de starttijd ziet niemand de les, ook niet met een directe link
  assert.equal((await noor.doe('GET', '/api/mijn')).lessen.length, 0);
  assert.equal((await noor.vraag('GET', `/api/mijn/lessen/${uitgave.id}`)).status, 404);
  const { varianten } = await docent.doe('GET', `/api/uitgaven/${uitgave.id}`);
  assert.equal((await noor.vraag('POST', `/api/onderdelen/${varianten[0].delen[0].id}/begin`)).status, 404);
  // De starttijd is voorbij. De docent hoeft daar niet voor ingelogd te zijn.
  require('../database').doe('UPDATE uitgaven SET start_op = ? WHERE id = ?', Date.now() - 1, uitgave.id);
  assert.equal((await noor.doe('GET', '/api/mijn')).lessen[0].delen.length, 2);
  const vanYara = (await yara.doe('GET', '/api/mijn')).lessen[0];
  assert.deepEqual(vanYara.delen.map((d) => d.niveau), ['B1']);
  assert.ok(!('variant' in vanYara));
  assert.equal((await sem.doe('GET', '/api/mijn')).lessen.length, 0);
  // De andere variant blijft dicht, ook met een directe link
  assert.equal((await noor.vraag('POST', `/api/onderdelen/${varianten[1].delen[0].id}/begin`)).status, 404);
  assert.equal((await sem.vraag('POST', `/api/onderdelen/${varianten[0].delen[0].id}/begin`)).status, 404);
  assert.equal((await vreemd.vraag('GET', `/api/mijn/lessen/${uitgave.id}`)).status, 404);

  // Dezelfde leerling via twee groepen: eerst een waarschuwing
  const { id: groep2 } = await docent.doe('POST', `/api/klassen/${klas}/groepen`, { naam: 'Extra', leden: [yara.id, sem.id] });
  const dubbel = await docent.vraag('POST', `/api/lessen/${les.id}/klaarzetten`, { wanneer: 'nu', doelen: [{ variant: b1, klasId: klas, soort: 'groep', groepId: groep }, { variant: a2, klasId: klas, soort: 'groep', groepId: groep2 }] });
  assert.equal(dubbel.status, 409);
  assert.deepEqual(new Set(dubbel.uit.dubbel.map((d) => d.waarom)), new Set(['groepen', 'eerder']));
  // Klaarzetten voor een klas van iemand anders kan niet
  assert.equal((await docent.vraag('POST', `/api/lessen/${les.id}/klaarzetten`, { wanneer: 'nu', doelen: [{ variant: a2, klasId: andereKlas, soort: 'klas' }] })).status, 404);
  await docent.doe('PUT', `/api/uitgaven/${uitgave.id}`, { ingetrokken: true });
  assert.equal((await noor.doe('GET', '/api/mijn')).lessen.length, 0);
});

let hoofdles, uitgaveId, leesId, briefId;

test('3. verder op een tweede apparaat: vraag zeven en precies 72 woorden', async () => {
  hoofdles = await maakLes(docent, [{ naam: 'Everyone', niveau: 'A2', delen: [[LEZEN], [BRIEF_A2]] }]);
  [{ id: uitgaveId }] = await zetKlaar(docent, hoofdles, [{ variant: hoofdles.varianten[0].id, klasId: klas, soort: 'klas' }]);
  leesId = await kiesDeel(noor, uitgaveId, 0);
  const open = await noor.doe('GET', `/api/werk/${leesId}`);
  assert.equal(open.materiaal.aantal, 10);
  for (const verboden of ['"goed"', '"uitleg"', '"toon"', '"model"', '"sleutel"', '"plek"']) assert.ok(!JSON.stringify(open).includes(verboden), `${verboden} gaat mee naar de browser`);

  const antwoorden = {};
  let revisie = 0;
  for (let n = 1; n <= 6; n++) {
    antwoorden[n] = 0;
    ({ revisie } = await noor.doe('PUT', `/api/werk/${leesId}`, { revisie, opslagId: opslagId(), werk: { antwoorden, stap: n } }));
  }
  ({ revisie } = await noor.doe('PUT', `/api/werk/${leesId}`, { revisie, opslagId: opslagId(), werk: { antwoorden, stap: 7 } }));
  await noor.doe('POST', '/api/uitloggen');
  assert.equal((await noor.vraag('GET', `/api/werk/${leesId}`)).status, 401);

  const thuis = hub.maakBrowser();   // een ander apparaat: geen enkel gedeeld gegeven
  await thuis.logIn('noor');
  const { verder } = await thuis.doe('GET', '/api/mijn');
  assert.deepEqual([verder.deel.titel, verder.deel.stap, verder.deel.gedaan, verder.deel.aantal, verder.deel.actie], ['Windrush Day', '7', 6, 10, 'continue']);
  const verdergaan = await thuis.doe('GET', `/api/werk/${verder.deel.pogingId}`);
  assert.equal(verdergaan.werk.stap, 7);
  assert.deepEqual(verdergaan.werk.antwoorden, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 });

  briefId = await kiesDeel(thuis, uitgaveId, 1);
  await thuis.doe('PUT', `/api/werk/${briefId}`, { revisie: 0, opslagId: opslagId(), werk: { tekst: BRIEF, onderwerp: '', plan: {}, stap: 'write' } });
  await noor.logIn('noor');
  const later = await noor.doe('GET', '/api/mijn');
  assert.equal(later.verder.deel.gedaan, 72);
  assert.equal((await noor.doe('GET', `/api/werk/${briefId}`)).werk.tekst, BRIEF);   // letter voor letter hetzelfde
});

test('5. twee tabbladen en dubbel inleveren', async () => {
  const { poging } = await noor.doe('GET', `/api/werk/${briefId}`);
  const nieuw = `${BRIEF}? Tab one.`, oud = 'Tab two has an older text.';
  const eenId = opslagId();
  const een = await noor.doe('PUT', `/api/werk/${briefId}`, { revisie: poging.revisie, opslagId: eenId, werk: { tekst: nieuw, stap: 'write' } });
  // Hetzelfde verzoek komt vertraagd nog een keer binnen: er verandert niets
  assert.equal((await noor.doe('PUT', `/api/werk/${briefId}`, { revisie: poging.revisie, opslagId: eenId, werk: { tekst: nieuw, stap: 'write' } })).revisie, een.revisie);
  // Het tweede tabblad loopt achter. De server overschrijft niets en bewaart allebei.
  const botsing = await noor.vraag('PUT', `/api/werk/${briefId}`, { revisie: poging.revisie, opslagId: opslagId(), werk: { tekst: oud, stap: 'write' } });
  assert.equal(botsing.status, 409);
  assert.equal(botsing.uit.server.werk.tekst, nieuw);
  const open = await noor.doe('GET', `/api/werk/${briefId}`);
  assert.equal(open.werk.tekst, nieuw);
  assert.equal(open.conflict.werk.tekst, oud);
  // De leerling kiest de andere versie, en daarna weer de eerste
  const gekozen = await noor.doe('POST', `/api/werk/${briefId}/conflict`, { conflictId: open.conflict.id, keuze: 'mijn', revisie: open.poging.revisie });
  assert.equal(gekozen.werk.tekst, oud);
  assert.equal(gekozen.conflict, null);
  const { n } = require('../database').rij('SELECT COUNT(*) AS n FROM conflicten WHERE poging_id = ? AND werk LIKE ?', briefId, '%Tab one%');
  assert.equal(n, 1);   // de niet gekozen versie is er ook nog
  await noor.doe('PUT', `/api/werk/${briefId}`, { revisie: gekozen.poging.revisie, opslagId: opslagId(), werk: { tekst: nieuw, stap: 'check' } });

  // Vier keer tegelijk inleveren geeft één inzending
  const { poging: nu } = await noor.doe('GET', `/api/werk/${briefId}`);
  const inleverId = opslagId();
  const keren = await Promise.all([1, 2, 3, 4].map(() => noor.vraag('POST', `/api/werk/${briefId}/inleveren`, { revisie: nu.revisie, opslagId: opslagId(), inleverId, werk: { tekst: nieuw, stap: 'check' } })));
  assert.deepEqual(keren.map((k) => k.status), [200, 200, 200, 200]);
  assert.equal(keren.filter((k) => !k.uit.al).length, 1);
  assert.equal(new Set(keren.map((k) => k.uit.ingeleverd)).size, 1);
  // Ingeleverd werk is op slot
  assert.equal((await noor.vraag('PUT', `/api/werk/${briefId}`, { revisie: nu.revisie, opslagId: opslagId(), werk: { tekst: 'Changed', stap: 'write' } })).status, 409);
});

test('8. nakijken, teruggeven en verbeteren', async () => {
  let stand = await docent.doe('GET', `/api/uitgaven/${uitgaveId}`);
  const vanNoor = () => stand.leerlingen.find((l) => l.id === noor.id);
  assert.deepEqual([vanNoor().stand, vanNoor().verplicht, vanNoor().delen.map((d) => d.stand)], ['progress', { klaar: 1, totaal: 2 }, ['bezig', 'wacht']]);
  assert.equal(stand.nakijken, 1);
  assert.equal(vanNoor().delen[1].uitslag, null);   // nog geen beoordeling is geen nul
  assert.ok(!JSON.stringify(stand).includes('Dear Rhys'));

  // De docent ziet een concept niet, tot de leerling het deelt of inlevert
  const semBrief = await kiesDeel(sem, uitgaveId, 1);
  await sem.doe('PUT', `/api/werk/${semBrief}`, { revisie: 0, opslagId: opslagId(), werk: { tekst: 'My secret draft', stap: 'write' } });
  assert.equal((await docent.doe('GET', `/api/nakijken/${semBrief}`)).werk, null);
  await sem.doe('POST', `/api/werk/${semBrief}/delen`, { aan: true });
  assert.equal((await docent.doe('GET', `/api/nakijken/${semBrief}`)).werk.tekst, 'My secret draft');
  await sem.doe('POST', `/api/werk/${semBrief}/delen`, { aan: false });

  // Inleveren met open vragen: eerst een waarschuwing
  const { poging, werk } = await noor.doe('GET', `/api/werk/${leesId}`);
  const inzending = { revisie: poging.revisie, opslagId: opslagId(), inleverId: opslagId(), werk };
  assert.equal((await noor.vraag('POST', `/api/werk/${leesId}/inleveren`, inzending)).uit.code, 'open-vragen');
  await noor.doe('POST', `/api/werk/${leesId}/inleveren`, { ...inzending, metOpen: true });
  const uitslag = (await noor.doe('GET', `/api/werk/${leesId}`)).feedback;
  assert.equal(uitslag.max, 10);
  assert.ok(uitslag.uitslag[1].juist && uitslag.uitslag[1].uitleg.length);
  let les = await noor.doe('GET', `/api/mijn/lessen/${uitgaveId}`);
  assert.deepEqual([les.stand, les.verplicht], ['submitted', { klaar: 2, totaal: 2 }]);

  // Een concept van de feedback ziet de leerling nog niet
  const rubric = { 0: 2, 1: 3, 2: 2, 3: 3 };
  await docent.doe('POST', `/api/nakijken/${briefId}`, { actie: 'bewaar', opmerking: 'Good start.', rubric });
  assert.equal((await noor.doe('GET', `/api/werk/${briefId}`)).feedback, null);
  assert.equal((await docent.vraag('POST', `/api/nakijken/${briefId}`, { actie: 'terug' })).status, 400);   // zonder uitleg kan een leerling niets verbeteren
  await docent.doe('POST', `/api/nakijken/${briefId}`, { actie: 'terug', opmerking: 'Good start. Add an ending.', volgendeStap: 'Write a goodbye.', rubric });
  les = await noor.doe('GET', `/api/mijn/lessen/${uitgaveId}`);
  assert.deepEqual([les.stand, les.delen[1].actie, les.delen[1].poging], ['revision', 'improve', 2]);
  const tweede = await noor.doe('GET', `/api/werk/${les.delen[1].pogingId}`);
  assert.equal(tweede.werk.tekst, `${BRIEF}? Tab one.`);
  const eerste = await noor.doe('GET', `/api/werk/${briefId}`);
  assert.deepEqual([eerste.feedback.opmerking, eerste.feedback.score, eerste.feedback.max, eerste.feedback.model], ['Good start. Add an ending.', 10, 12, undefined]);

  const beter = `${BRIEF}?\n\nBest wishes,\nNoor`;
  await noor.doe('POST', `/api/werk/${tweede.poging.id}/inleveren`, { revisie: 0, opslagId: opslagId(), inleverId: opslagId(), werk: { tekst: beter, stap: 'check' } });
  await docent.doe('POST', `/api/nakijken/${tweede.poging.id}`, { actie: 'publiceer', opmerking: 'Well done!', rubric: { 0: 3, 1: 3, 2: 3, 3: 3 } });
  les = await noor.doe('GET', `/api/mijn/lessen/${uitgaveId}`);
  stand = await docent.doe('GET', `/api/uitgaven/${uitgaveId}`);
  assert.equal(les.stand, 'completed');
  assert.equal(vanNoor().stand, 'completed');   // allebei de overzichten zeggen hetzelfde
  assert.deepEqual([vanNoor().delen[1].uitslag.poging, vanNoor().delen[1].uitslag.score], [2, 12]);
  // De eerste versie en de feedback daarop zijn er nog
  const terug = await noor.doe('GET', `/api/werk/${briefId}`);
  assert.equal(terug.werk.tekst, `${BRIEF}? Tab one.`);
  assert.equal(terug.feedback.opmerking, 'Good start. Add an ending.');
  assert.ok((await noor.doe('GET', `/api/werk/${tweede.poging.id}`)).feedback.model.length);
  const voortgang = await noor.doe('GET', '/api/mijn/voortgang');
  assert.ok(voortgang.rijtjes.some((r) => r.vaardigheid === 'Writing' && r.resultaten.length === 2));
  assert.ok(stand.inzicht.every((d) => d.leerlingen === 1 && d.totaal > 0));

  // Uitslagen pas vrijgeven als de docent dat wil
  const [{ id: later }] = await zetKlaar(docent, hoofdles, [{ variant: hoofdles.varianten[0].id, klasId: klas, soort: 'leerlingen', leerlingen: [yara.id] }], { vrijgave: 'docent', bevestigd: true });
  const vanYara = await kiesDeel(yara, later, 0);
  await yara.doe('POST', `/api/werk/${vanYara}/inleveren`, { revisie: 0, opslagId: opslagId(), inleverId: opslagId(), metOpen: true, werk: { antwoorden: { 1: 0 }, stap: 2 } });
  assert.equal((await yara.doe('GET', `/api/werk/${vanYara}`)).feedback, null);
  assert.equal((await yara.doe('GET', `/api/mijn/lessen/${later}`)).delen[0].uitslag, null);
  await docent.doe('POST', `/api/uitgaven/${later}/vrijgeven`);
  assert.equal((await yara.doe('GET', `/api/werk/${vanYara}`)).feedback.max, 10);
});

test('6. niemand komt bij het werk van een ander', async () => {
  const paden = [['GET', `/api/werk/${briefId}`], ['PUT', `/api/werk/${briefId}`], ['POST', `/api/werk/${briefId}/inleveren`], ['POST', `/api/werk/${briefId}/conflict`], ['POST', `/api/werk/${briefId}/delen`]];
  for (const wie of [sem, vreemd]) for (const [methode, pad] of paden) assert.equal((await wie.vraag(methode, pad, { werk: {}, opslagId: opslagId() })).status, 404, pad);
  const vanDocent = [['GET', `/api/nakijken/${briefId}`], ['POST', `/api/nakijken/${briefId}`], ['GET', `/api/uitgaven/${uitgaveId}`], ['PUT', `/api/uitgaven/${uitgaveId}`], ['POST', `/api/uitgaven/${uitgaveId}/vrijgeven`], ['POST', `/api/uitgaven/${uitgaveId}/verlenging`],
    ['GET', `/api/klassen/${klas}`], ['PUT', `/api/klassen/${klas}`], ['POST', `/api/klassen/${klas}/archief`], ['POST', `/api/klassen/${klas}/uitnodiging`], ['DELETE', `/api/klassen/${klas}/uitnodiging`], ['POST', `/api/klassen/${klas}/leerlingen`], ['POST', `/api/klassen/${klas}/leden/${noor.id}`], ['POST', `/api/klassen/${klas}/groepen`], ['POST', `/api/leerlingen/${noor.id}/code`]];
  for (const wie of [andereDocent, vreemdeDocent, noor, vreemd]) for (const [methode, pad] of vanDocent) assert.equal((await wie.vraag(methode, pad, { actie: 'publiceer', opmerking: 'x', namen: ['x'] })).status, 404, `${methode} ${pad}`);
  // Zonder inloggen is alles dicht
  const { WEGEN } = require('../wegen');
  const niemand = hub.maakBrowser();
  for (const weg of WEGEN.filter((w) => w.rol !== 'open')) assert.equal((await niemand.vraag(weg.methode, weg.pad.replace(/:\w+/g, 'x1'))).status, 401, weg.pad);
  // Verwijderd uit de klas: ook het eigen werk van die klas is dan dicht
  const semWerk = (await sem.doe('GET', `/api/mijn/lessen/${uitgaveId}`)).delen[1].pogingId;
  await docent.doe('POST', `/api/klassen/${klas}/leden/${sem.id}`, { actie: 'verwijderen' });
  assert.equal((await sem.vraag('GET', `/api/werk/${semWerk}`)).status, 404);
  assert.equal((await docent.vraag('GET', `/api/nakijken/${semWerk}`)).status, 404);
  // De bestanden van de server en verborgen bestanden zijn niet op te vragen
  for (const pad of ['/server/start.js', '/server/instellingen.js', '/SERVER/start.js', '/.git/config', '/js/../server/start.js', '/js/..%2fserver/start.js', '/%2e%2e/x.html', '/server%5Cstart.js', '/klas-starten.cmd']) assert.equal((await niemand.vraag('GET', pad)).status, 404, pad);
  // Pagina's en antwoorden blijven niet in de browser staan
  assert.equal((await noor.vraag('GET', '/student.html')).koppen.get('cache-control'), 'no-store');
  assert.equal((await noor.vraag('GET', '/api/mijn')).koppen.get('cache-control'), 'no-store');
});

test('7. rollen, accountherstel en veilige cookies', async () => {
  // Een leerling kan zichzelf geen docent maken
  for (const pad of ['/api/auth/update-user', '/api/auth/sign-up/email', '/api/auth/sign-in/username', '/api/auth/get-session', '/api/auth/change-password']) assert.equal((await noor.vraag('POST', pad, { rol: 'docent', role: 'docent', name: 'x', email: 'x@x.nl', password: 'goed wachtwoord 1', username: 'noor' })).status, 404, pad);
  await noor.doe('POST', '/api/taal', { nl: false, rol: 'docent' });
  await noor.doe('POST', '/api/inloggen', { gebruikersnaam: 'noor', wachtwoord: 'goed wachtwoord 1', rol: 'docent' });
  assert.equal((await noor.doe('GET', '/api/ik')).ik.rol, 'leerling');
  assert.equal((await noor.vraag('POST', '/api/klassen', { naam: 'x', schooljaar: '2026-2027' })).status, 404);

  // Herstel: een nieuwe code maakt de oude ongeldig, en het werk blijft hetzelfde
  const oud = await docent.doe('POST', `/api/leerlingen/${noor.id}/code`);
  const nieuw = await docent.doe('POST', `/api/leerlingen/${noor.id}/code`);
  assert.ok(!('wachtwoord' in nieuw));
  assert.equal((await noor.vraag('POST', '/api/inloggen', { gebruikersnaam: 'noor', wachtwoord: 'goed wachtwoord 1' })).status, 401);   // het oude wachtwoord stopt meteen
  const thuis = hub.maakBrowser();
  const activeer = (code, wachtwoord = 'een nieuw geheim 2') => thuis.vraag('POST', '/api/activeren', { gebruikersnaam: 'noor', code, wachtwoord });
  assert.equal((await activeer(oud.code)).status, 400);
  assert.equal((await activeer(nieuw.code, 'kort')).status, 400);   // een zwak wachtwoord kost je de code niet
  assert.equal((await activeer(nieuw.code)).status, 200);
  assert.equal((await activeer(nieuw.code)).status, 400);           // elke code werkt één keer
  assert.equal((await noor.vraag('GET', '/api/mijn')).status, 401);  // het oude apparaat is uitgelogd
  assert.equal((await noor.vraag('POST', '/api/inloggen', { gebruikersnaam: 'noor', wachtwoord: 'goed wachtwoord 1' })).status, 401);
  assert.equal((await thuis.doe('GET', `/api/mijn/lessen/${uitgaveId}`)).stand, 'completed');
  Object.assign(noor, thuis);

  // Een verlopen code
  const verlopen = await docent.doe('POST', `/api/leerlingen/${yara.id}/code`);
  require('../database').doe('UPDATE activatiecodes SET verloopt = ? WHERE gebruikt_op IS NULL', Date.now() - 1);
  assert.equal((await hub.maakBrowser().vraag('POST', '/api/activeren', { gebruikersnaam: 'yara', code: verlopen.code, wachtwoord: 'een nieuw geheim 2' })).status, 400);
  const vers = await docent.doe('POST', `/api/leerlingen/${yara.id}/code`);
  await yara.doe('POST', '/api/activeren', { gebruikersnaam: 'yara', code: vers.code, wachtwoord: 'goed wachtwoord 1' });

  // In de database staan geen codes, links of wachtwoorden die je kunt lezen
  const { rijen } = require('../database');
  const alles = JSON.stringify([rijen('SELECT * FROM logboek'), rijen('SELECT id, gemaakt_door FROM activatiecodes'), rijen('SELECT password FROM account')]);
  for (const geheim of [nieuw.code, nieuw.code.replace('-', ''), 'goed wachtwoord', 'een nieuw geheim', 'Dear Rhys']) assert.ok(!alles.includes(geheim), geheim);

  // Te vaak een fout wachtwoord
  const gok = hub.maakBrowser();
  let laatste;
  for (let i = 0; i < 9; i++) laatste = await gok.vraag('POST', '/api/inloggen', { gebruikersnaam: 'lio', wachtwoord: `gok ${i}` });
  assert.equal(laatste.status, 429);

  // Een andere website kan niets namens jou doen
  assert.equal((await noor.vraag('POST', '/api/taal', { nl: true }, { origin: 'https://ergens-anders.example' })).status, 403);
  assert.equal((await noor.vraag('POST', '/api/taal', { nl: true }, { 'x-english-hub': '' })).status, 403);
  const kaal = await fetch(`${hub.adres}/api/inloggen`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-english-hub': '1' }, body: JSON.stringify({ gebruikersnaam: 'yara', wachtwoord: 'goed wachtwoord 1' }) });
  assert.match(kaal.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(kaal.headers.get('set-cookie'), /SameSite=Lax/i);
  assert.ok(!(await kaal.text()).includes('token'));
});

test('7. nieuwe leerlingen krijgen een gebruikersnaam en een eigen code', async () => {
  const { leerlingen } = await docent.doe('POST', `/api/klassen/${klas}/leerlingen`, { namen: ['Zoë van Dam', 'Ömer Çelik', '  '] });
  assert.equal(leerlingen.length, 2);
  assert.match(leerlingen[0].gebruikersnaam, /^zoe\.v\d+$/);
  assert.match(leerlingen[1].gebruikersnaam, /^omer\.c\d+$/);
  const nieuw = hub.maakBrowser();
  assert.equal((await nieuw.doe('POST', '/api/activeren', { gebruikersnaam: leerlingen[0].gebruikersnaam, code: leerlingen[0].code.toLowerCase(), wachtwoord: 'mijn eigen geheim 3' })).rol, 'leerling');
  // Een nieuw klaslid krijgt de klassikale les die nog open is, maar niet de les voor Yara alleen
  assert.deepEqual((await nieuw.doe('GET', '/api/mijn')).lessen.map((l) => l.id), [uitgaveId]);
});

test('9. de klaargezette les verandert nooit meer', async () => {
  const voor = await noor.doe('GET', `/api/werk/${leesId}`);
  const open = await docent.doe('GET', `/api/lessen/${hoofdles.id}`);
  await docent.doe('PUT', `/api/lessen/${hoofdles.id}`, { ...open, titel: 'Something else', varianten: [{ ...open.varianten[0], onderdelen: [] }] });
  const na = await noor.doe('GET', `/api/werk/${leesId}`);
  assert.deepEqual(na.materiaal, voor.materiaal);
  assert.equal(na.les.titel, 'Windrush Day');
  // Zelfs als het bestand van de leesles op de website verandert, blijft de kopie gelijk
  const { doe, rij } = require('../database');
  const m = rij('SELECT m.* FROM materiaal m JOIN pogingen p ON p.materiaal_id = m.id WHERE p.id = ?', leesId);
  doe("UPDATE materiaal SET vingerafdruk = 'oud' WHERE id = ?", m.id);   // doet alsof de les op de website nu anders is
  const { id: nieuwId } = await docent.doe('POST', '/api/materiaal', LEZEN);
  assert.notEqual(nieuwId, m.id);
  assert.deepEqual((await noor.doe('GET', `/api/werk/${leesId}`)).materiaal, voor.materiaal);

  // Een kopie heeft geen klassen en geen resultaten
  const { id: kopie } = await docent.doe('POST', `/api/lessen/${hoofdles.id}/kopie`);
  assert.deepEqual((await docent.doe('GET', `/api/lessen/${kopie}`)).uitgaven, []);
  // Dezelfde les in een andere klas: ieder met eigen werk
  const klas2 = (await docent.doe('POST', '/api/klassen', { naam: '2L', schooljaar: '2026-2027' })).id;
  require('../klassen').zetLid(klas2, lio.id, 'lid');
  const les2 = await maakLes(docent, [{ naam: 'Everyone', delen: [[LEZEN]] }]);
  const [{ id: uitgave2 }] = await zetKlaar(docent, les2, [{ variant: les2.varianten[0].id, klasId: klas2, soort: 'klas' }]);
  assert.equal((await docent.doe('GET', `/api/uitgaven/${uitgave2}`)).aantallen.new, 1);
  assert.equal((await noor.doe('GET', `/api/mijn/lessen/${uitgaveId}`)).stand, 'completed');
});

test('tijden: streefdatum, sluiten, verlengen en een nieuwe poging', async () => {
  const { doe } = require('../database');
  const les = await maakLes(docent, [{ naam: 'Everyone', delen: [[LEZEN], [{ module: 'grammar', les: 'pre-a1/to-be', oefening: 0, slides: [0] }, false]] }]);
  const morgen = (uren) => Temporal.Now.zonedDateTimeISO('Europe/Amsterdam').add({ hours: uren }).toPlainDateTime().toString({ smallestUnit: 'minute' });
  const [{ id }] = await zetKlaar(docent, les, [{ variant: les.varianten[0].id, klasId: klas, soort: 'klas' }], { streef: morgen(2), sluit: morgen(4) });
  const poging = await kiesDeel(yara, id, 0);
  await yara.doe('PUT', `/api/werk/${poging}`, { revisie: 0, opslagId: opslagId(), werk: { antwoorden: { 1: 1 }, stap: 2 } });
  // Na de streefdatum kan het nog, maar dan is het te laat
  doe('UPDATE uitgaven SET streef_op = ? WHERE id = ?', Date.now() - 1000, id);
  assert.equal((await yara.doe('GET', `/api/mijn/lessen/${id}`)).delen[0].telaat, true);
  assert.equal((await yara.doe('PUT', `/api/werk/${poging}`, { revisie: 1, opslagId: opslagId(), werk: { antwoorden: { 1: 1, 2: 1 }, stap: 3 } })).revisie, 2);
  // Na het sluiten kan opslaan niet meer, maar het concept is er nog
  doe('UPDATE uitgaven SET sluit_op = ? WHERE id = ?', Date.now() - 500, id);
  assert.equal((await yara.vraag('PUT', `/api/werk/${poging}`, { revisie: 2, opslagId: opslagId(), werk: { antwoorden: {}, stap: 1 } })).status, 423);
  assert.deepEqual((await yara.doe('GET', `/api/werk/${poging}`)).werk.antwoorden, { 1: 1, 2: 1 });
  // Een verlenging voor één leerling
  await docent.doe('POST', `/api/uitgaven/${id}/verlenging`, { leerlingId: yara.id, streef: morgen(24), sluit: morgen(48) });
  const verlengd = await yara.doe('GET', `/api/mijn/lessen/${id}`);
  assert.deepEqual([verlengd.tijden.gesloten, verlengd.delen[0].telaat], [false, false]);
  assert.equal((await noor.doe('GET', `/api/mijn/lessen/${id}`)).tijden.gesloten, true);
  // Een optioneel onderdeel houdt de les niet tegen
  await yara.doe('POST', `/api/werk/${poging}/inleveren`, { revisie: 2, opslagId: opslagId(), inleverId: opslagId(), metOpen: true, werk: { antwoorden: { 1: 1, 2: 1 }, stap: 11 } });
  assert.deepEqual((({ stand, verplicht, extra }) => ({ stand, verplicht, extra }))(await yara.doe('GET', `/api/mijn/lessen/${id}`)), { stand: 'completed', verplicht: { klaar: 1, totaal: 1 }, extra: { klaar: 0, totaal: 1 } });
  // Een nieuwe poging: leeg, en de oude uitslag blijft staan met het nummer van de poging erbij
  const { varianten } = await docent.doe('GET', `/api/uitgaven/${id}`);
  await docent.doe('POST', `/api/uitgaven/${id}/poging`, { leerlingId: yara.id, onderdeelId: varianten[0].delen[0].id });
  const opnieuw = (await yara.doe('GET', `/api/mijn/lessen/${id}`)).delen[0];
  assert.deepEqual([opnieuw.poging, opnieuw.actie, opnieuw.gedaan, opnieuw.uitslag.poging], [2, 'start', 0, 1]);
});

test('tijden: zomertijd en wintertijd', () => {
  const { naarGetal, naarLokaal } = require('../tijd');
  const zone = 'Europe/Amsterdam';
  assert.equal(new Date(naarGetal('2027-01-11T08:30', zone)).toISOString(), '2027-01-11T07:30:00.000Z');
  assert.equal(new Date(naarGetal('2027-07-05T08:30', zone)).toISOString(), '2027-07-05T06:30:00.000Z');
  for (const t of ['2027-03-28T01:59', '2027-03-28T03:00', '2027-10-31T02:30', '2027-10-31T03:00']) assert.equal(naarLokaal(naarGetal(t, zone), zone), t);
  assert.throws(() => naarGetal('2027-03-28T02:30', zone), /clocks go forward/);
  for (const t of ['2027-02-30T10:00', 'morgen', '2027-01-01', 5]) assert.throws(() => naarGetal(t, zone));
});

test('zelf oefenen blijft buiten het overzicht van de klas', async () => {
  const { pogingId } = await noor.doe('POST', '/api/oefenen', { module: 'grammar', les: 'a2/will', oefening: 0, slides: [0] });
  await noor.doe('PUT', `/api/werk/${pogingId}`, { revisie: 0, opslagId: opslagId(), werk: { antwoorden: { 1: 0 }, stap: 2 } });
  assert.equal((await noor.doe('POST', '/api/oefenen', { module: 'grammar', les: 'a2/will', oefening: 0, slides: [0] })).pogingId, pogingId);
  assert.equal((await noor.doe('GET', '/api/mijn')).oefenen[0].gedaan, 1);
  assert.equal((await docent.vraag('GET', `/api/nakijken/${pogingId}`)).status, 404);
  await noor.doe('POST', `/api/werk/${pogingId}/inleveren`, { revisie: 1, opslagId: opslagId(), inleverId: opslagId(), metOpen: true, werk: { antwoorden: { 1: 0 }, stap: 2 } });
  assert.ok((await noor.doe('GET', `/api/werk/${pogingId}`)).feedback);
});

test('archief: alles blijft staan, maar er kan niets nieuws bij', async () => {
  await docent.doe('POST', `/api/klassen/${klas}/archief`, { aan: true });
  assert.equal((await noor.doe('GET', '/api/mijn')).lessen.length, 0);
  assert.equal((await noor.doe('GET', `/api/werk/${briefId}`)).feedback.opmerking, 'Good start. Add an ending.');
  assert.equal((await docent.vraag('POST', `/api/klassen/${klas}/uitnodiging`, {})).status, 409);
  await docent.doe('POST', `/api/klassen/${klas}/archief`, { aan: false });
  assert.ok((await noor.doe('GET', '/api/mijn')).lessen.length > 0);
});
