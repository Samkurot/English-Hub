'use strict';

// Test van Ten Past News in het beheer: rechten, vooruitkijken, aanpassen, pauzeren, verbeteren en intrekken.
//   node --test server/proef/nieuws-beheer.test.js
// De nieuwsmappen staan in een tijdelijke map. De echte website verandert niet.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const map = fs.mkdtempSync(path.join(os.tmpdir(), 'nieuwsbeheer-'));
process.env.ENGLISH_HUB_NIEUWSMAP = path.join(map, 'prive'); process.env.ENGLISH_HUB_NIEUWSOPENBAAR = path.join(map, 'website');
const { start } = require('./admin-omgeving');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { maakOpslag } = require('../nieuws/opslag');
const { maakTaak } = require('../nieuws/taak');
const Tijd = require('../nieuws/tijd');
const { maakLes, VOORBEELD } = require('./nieuws-les');

let hub, ik, red, web, opslag, doel, bestaand;
const goed = async () => ({ ok: true, status: 200 }), straks = () => maakTaak({ opslag, klok: () => doel.publiceren, haal: goed });
const velden = (e, anders = {}) => ({ titel: e.titel, kernvraagEn: e.kernvraag.en, kernvraagNl: e.kernvraag.nl, kopA: e.koppen.a, kopB: e.koppen.b, ...Object.fromEntries(Object.entries(e.niveaus).map(([n, x]) => [`tekst${n}`, x.alineas.join('\n\n')])), ...anders });

before(async () => {
  hub = await start(); ik = await hub.maakEigenaar('eigenaar'); red = await hub.maakMedewerker('rowan', 'redacteur', [{ recht: 'redactie' }]); web = await hub.maakMedewerker('wies', 'redacteur', [{ recht: 'website' }]);
  // De editie van morgen. Zo werkt de test op elke dag van het jaar.
  opslag = maakOpslag(); const morgen = Temporal.Now.plainDateISO('Europe/Amsterdam').add({ days: 1 }); opslag.zetInstel({ plan: { ...Tijd.STANDAARD, publiceerdag: morgen.dayOfWeek, concepttijd: '00:00' }, bronnenOphalen: false }); doel = Tijd.huidige(Date.now(), opslag.instel().plan); assert.equal(doel.dag, morgen.toString());
  opslag.zetInWachtrij('een', maakLes(doel.dag)); opslag.zetInWachtrij('twee', maakLes(doel.dag, { titel: 'Pupils give their view on phone-free breaks', thema: 'samenleving' })); await maakTaak({ opslag, haal: goed }).voorbereiden(); bestaand = opslag.dossier(doel.id);
});
after(async () => { await hub.sluit(); fs.rmSync(map, { recursive: true, force: true }); });

test('NB1 alleen wie de website mag beheren, komt erbij', async () => {
  assert.equal((await red.probeer.GET('nieuws')).status, 404); assert.equal((await red.probeer.GET(`nieuws/${doel.id}`)).status, 404); assert.equal((await red.probeer.PUT(`nieuws/${doel.id}`, {})).status, 404); assert.equal((await red.probeer.POST('handeling/nieuws-stand/kijk', { gegevens: { stand: 'aan' } })).status, 404);
  const gast = await fetch(`${hub.adres}/api/beheer/nieuws`); assert.notEqual(gast.status, 200); assert.ok(!(await gast.text()).includes('phone'));
  const o = await web.haal('nieuws'); assert.equal(o.stand.volgende.id, doel.id); assert.equal(o.stand.niveau, 'klaar'); assert.equal(o.wachtrij.length, 2); assert.equal(o.edities[0].status, 'gecontroleerd');
});
test('NB2 je ziet de les en elke controle voordat hij online staat', async () => {
  const d = await web.haal(`nieuws/${doel.id}`); assert.equal(d.editie.titel, bestaand.editie.titel); for (const n of ['A1', 'A2', 'B1', 'B2']) assert.ok(d.controles.punten.some((p) => p.niveau === n)); assert.equal(d.kandidaten.length, 2);
  assert.equal((await web.probeer.GET('nieuws/2027-w99')).status, 404); assert.equal((await web.probeer.GET('nieuws/..%2Finstel')).status, 404); assert.deepEqual(opslag.overzicht().edities, []);
});
test('NB3 een andere les kiezen en teksten aanpassen, met steeds een nieuwe controle', async () => {
  const nu = opslag.dossier(doel.id), ander = nu.kandidaten.find((k) => k.sleutel !== nu.kandidaat); await web.handel('nieuws-kiezen', { id: doel.id, kandidaat: ander.sleutel }); let d = opslag.dossier(doel.id); assert.equal(d.kandidaat, ander.sleutel);
  const mis = await web.zet(`nieuws/${doel.id}`, velden(d.editie, { tekstA1: 'Too short.\n\nReally.' })); assert.equal(mis.status, 'concept'); assert.match(mis.reden, /woorden/); assert.equal((await web.probeer.PUT(`nieuws/${doel.id}`, velden(d.editie, { titel: '' }))).status, 400);
  const uit = await web.zet(`nieuws/${doel.id}`, velden(d.editie, { titel: 'One school tries breaks without phones' })); assert.equal(uit.status, 'gecontroleerd'); d = opslag.dossier(doel.id); assert.equal(d.handmatig, true); assert.ok(d.versies.length >= 2);
});
test('NB4 aanzetten, pauzeren en de tijd aanpassen: eerst de gevolgen, dan pas gebeurt het', async () => {
  const kijk = await web.kijk('nieuws-stand', { stand: 'aan' }); assert.ok(kijk.gevolgen.some((g) => g.includes('precies één'))); assert.equal(opslag.instel().aan, false);
  await web.handel('nieuws-stand', { stand: 'aan' }); assert.equal(opslag.instel().aan, true); await web.handel('nieuws-stand', { stand: 'pauze' }); assert.equal(opslag.instel().pauze, true); assert.match((await straks().tik()).stil, /pauze/); await web.handel('nieuws-stand', { stand: 'verder' });
  const fout = await web.kijk('nieuws-plan', { publiceertijd: '05:00' }); assert.equal(fout.kan, false); assert.match(fout.waarom, /eerder/); await web.handel('nieuws-plan', { publiceertijd: '07:00' }); assert.equal(opslag.instel().plan.publiceertijd, '07:00'); await web.handel('nieuws-plan', { publiceertijd: '06:00' });
  assert.ok((await ik.haal('logboek')).rijen.some((r) => JSON.stringify(r).includes('Wekelijkse taak aanzetten')));
});
test('NB5 publiceren, verbeteren, terugzetten en intrekken', async () => {
  await straks().tik(); assert.deepEqual(opslag.overzicht().edities.map((e) => e.id), [doel.id]); const e = opslag.online(doel.id); assert.equal((await web.probeer.PUT(`nieuws/${doel.id}`, velden(e))).status, 400, 'een gepubliceerde les pas je alleen aan met een correctie');
  assert.equal((await web.kijk('nieuws-correctie', { id: doel.id, uitleg: '', tekst: velden(e) })).kan, false); await web.handel('nieuws-correctie', { id: doel.id, uitleg: 'De kernvraag is duidelijker.', tekst: velden(e, { kernvraagEn: 'What can we learn from one school?' }) }); const n = opslag.online(doel.id); assert.equal(n.versie, 2); assert.equal(n.correcties[0].tekst, 'De kernvraag is duidelijker.'); assert.equal(opslag.overzicht().edities.length, 1);
  const d = await web.haal(`nieuws/${doel.id}`); await web.handel('nieuws-terugzetten', { id: doel.id, versie: d.versies.at(-1).op }); assert.equal(opslag.online(doel.id).kernvraag.en, e.kernvraag.en); assert.equal(opslag.online(doel.id).versie, 3);
  await web.handel('nieuws-intrekken', { id: doel.id }); assert.deepEqual(opslag.overzicht().edities, []); assert.equal(opslag.online(doel.id).status, 'ingetrokken'); assert.equal(opslag.online(doel.id).niveaus, undefined);
});
test('NB6 de wachtrij neemt geen voorbeeldles, geen vreemde naam en geen ander bestand aan', async () => {
  const zet = (naam, les) => web.probeer.POST('nieuws-wachtrij', { naam, les }); assert.equal((await zet('voorbeeld', VOORBEELD)).status, 400); assert.equal((await zet('../../weg', maakLes(doel.dag))).status, 400); assert.equal((await zet('lijst', [1, 2])).status, 400);
  assert.equal((await zet('kapot', { titel: 'x' })).status, 200); assert.equal((await web.haal('nieuws')).wachtrij.find((l) => l.naam === 'kapot').stand, 'fout'); assert.equal((await zet('drie', maakLes(doel.dag, { titel: 'A third story' }))).status, 200);
});
