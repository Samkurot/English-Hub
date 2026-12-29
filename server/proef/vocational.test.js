'use strict';

// Vocational English: de map vocational, met vocational.html (voor leerlingen) en vocational-docent.html (voor docenten).
// Klopt de inhoud, is elke opdracht op te lossen met de gegevens op papier, en is de toegang goed geregeld?

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./winkel-omgeving');
const { controleer } = require('../../hulp/vocational-controle');
const Script = require('../../hulp/vocational-opnamescript');
const K = require('../../js/vocational-kern');

const website = path.join(__dirname, '../..'), lees = (naam) => fs.readFileSync(path.join(website, naam), 'utf8'), leesJson = (naam) => JSON.parse(lees(`vocational/${naam}`));
const overzicht = leesJson('overzicht.json'), lessen = Object.fromEntries(overzicht.lessen.map((l) => [l.id, leesJson(`lessen/${l.id}.json`)])), docenten = Object.fromEntries(overzicht.lessen.map((l) => [l.id, leesJson(`docent/${l.id}.json`)]));
const alle = Object.values(lessen).flatMap((les) => Object.entries(les.versies).map(([niveau, v]) => ({ les, niveau, v, waar: `${les.id} ${niveau}` })));
let hub, ik; const tijdelijk = [];

before(async () => { hub = await start(); ({ ik } = hub); });
after(async () => { for (const map of tijdelijk) fs.rmSync(map, { recursive: true, force: true }); await hub.sluit(); });

function kopie() {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'eh-voc-')); tijdelijk.push(map); fs.cpSync(path.join(website, 'vocational'), map, { recursive: true });
  return { map, wijzig: (naam, doe) => { const bestand = path.join(map, naam), d = JSON.parse(fs.readFileSync(bestand, 'utf8')); doe(d); fs.writeFileSync(bestand, JSON.stringify(d)); } };
}

// ---------- Hulp om de werkdocumenten na te rekenen ----------
const doc = (les, niveau, id) => lessen[les].versies[niveau].documenten.find((d) => d.id === id);
const tekst = (vak) => (typeof vak === 'string' ? vak : vak.tekst), rijen = (...plek) => doc(...plek).rijen.map((rij) => rij.map(tekst));
const min = (t) => { const [, u, m] = t.match(/(\d{1,2}):(\d{2})/); return Number(u) * 60 + Number(m); }, vanTot = (t) => t.split('–').map(min), getal = (t) => Number(t.match(/\d+(?:\.\d+)?/)?.[0] ?? 0);
const goed = (les, niveau, ronde) => { const c = lessen[les].versies[niveau].rondes[ronde - 1].controle; return c.opties.find((o) => o.id === c.goed).tekst; };
const veld = (les, niveau, id, uitkomst = null) => K.bij(lessen[les].versies[niveau].taak.velden.find((f) => f.id === id).goed, uitkomst);
const een = (rij, waar) => { assert.equal(rij.length, 1, `${waar}: er moet precies één oplossing zijn, het zijn er ${rij.length}`); return rij[0]; };

test('V1. De inhoud klopt: 8 profielen, 3 niveaus, 24 complete routes', () => {
  const { fouten, telling } = controleer(); assert.deepEqual(fouten, []);
  assert.deepEqual([telling.profielen, telling.situaties, telling.routes, telling.rolkaarten], [8, 8, 24, 96]);
  assert.deepEqual(overzicht.profielen.map((p) => p.kort), ['D&P', 'PIE', 'Z&W', 'E&O', 'HBR', 'BWI', 'M&T', 'Groen']); assert.equal(overzicht.standaard.niveau, 'a2');
  assert.deepEqual([K.minuten(overzicht, '45'), K.minuten(overzicht, '15')], [45, 15]); assert.deepEqual(K.stappenVan(overzicht, '45').map((s) => s.min), [3, 7, 8, 5, 12, 7, 3]);
  for (const { v, waar } of alle) {
    for (const deel of ['woorden', 'luisteren', 'document']) assert.ok(v.vragen.some((x) => x.deel === deel), waar); assert.ok(v.vragen.length >= 6 && K.momenten(v.dialoog).length >= 2 && v.rondes.length === 2, waar);
    // Je kunt het goede antwoord niet raden: het staat niet steeds op dezelfde plek, en het is in de gesprekken niet steeds de langste zin
    const kies = v.vragen.filter((x) => x.soort === 'kies'); assert.ok(new Set(kies.map((x) => x.opties.findIndex((o) => o.id === x.goed))).size >= 2, `${waar}: het goede antwoord staat steeds op dezelfde plek`);
    const lengte = (p, soort) => Math.max(...p.opties.filter((o) => o.soort === soort).map((o) => o.tekst.length)), punten = [v.dialoog, v.solo].flatMap((g) => Object.values(g.punten)).filter((p) => p.opties), langst = punten.filter((p) => lengte(p, 'goed') > lengte(p, 'mis')).length;
    assert.ok(langst <= punten.length / 2, `${waar}: bij ${langst} van de ${punten.length} keuzes is het goede antwoord de langste zin`);
  }
});

test('V2. De controle vindt ook echt fouten', () => {
  const { map, wijzig } = kopie(); assert.deepEqual(controleer(map).fouten, [], 'de kopie is eerst goed'); const dp = 'lessen/dp-school-event.json', pie = 'lessen/pie-missing-parts.json';
  const probeer = (naam, bestand, doe, patroon) => { const plek = path.join(map, bestand), oud = fs.readFileSync(plek, 'utf8'); wijzig(bestand, doe); const { fouten } = controleer(map); fs.writeFileSync(plek, oud); assert.ok(fouten.some((f) => patroon.test(f)), `${naam}: ${fouten.slice(0, 3).join(' | ') || 'geen fout gevonden'}`); };
  probeer('verkeerd antwoord', dp, (d) => { d.versies.a2.vragen[0].goed = 'z'; }, /is geen keuze/);
  probeer('leeg antwoord', dp, (d) => { d.versies.a2.vragen[0].opties[0].tekst = ' '; }, /ontbreekt tekst/);
  probeer('dubbel id', dp, (d) => { d.versies.a2.vragen[1].id = d.versies.a2.vragen[0].id; }, /staat er twee keer/);
  probeer('dubbele versie', pie, (d) => { d.versies.a1.id = d.versies.a2.id; }, /staat er twee keer/);
  probeer('verwijzing naar niets', pie, (d) => { d.versies.a2.toon = ['bon']; }, /het document "bon" bestaat niet/);
  probeer('keuze naar niets', dp, (d) => { d.versies.a2.dialoog.punten.m1.opties[0].naar = 'weg'; }, /"weg" bestaat niet/);
  probeer('foute keuze zonder herstel', dp, (d) => { d.versies.a2.dialoog.punten.m1.opties[0].naar = 'm2'; }, /de klant reageren of moet je het kunnen herstellen/);
  probeer('gesprek zonder einde', dp, (d) => { const { punten } = d.versies.a2.solo; punten.s3.opties.find((o) => o.soort === 'goed').naar = 's1'; }, /kom je niet bij een einde/);
  probeer('plaatje weg', pie, (d) => { Object.values(d.woorden).find((w) => w.beeld).beeld = 'geen-plaatje'; }, /plaatje "geen-plaatje" bestaat niet/);
  probeer('eindtaak weg', dp, (d) => { delete d.versies.b1.taak; }, /"taak" ontbreekt/);
  probeer('te kort voorbeeld', 'docent/dp-school-event.json', (d) => { d.versies.a2.model = 'Hi Alex, see you!'; }, /modelbericht/);
  probeer('uitleg voor de docent weg', 'docent/pie-missing-parts.json', (d) => { delete d.versies.b1; }, /geen uitleg voor de docent/);
  probeer('andere titel', 'overzicht.json', (d) => { d.lessen[0].titel = 'Iets anders'; }, /anders dan in overzicht\.json/);
  probeer('route is geen 45 minuten', 'overzicht.json', (d) => { d.stappen[0].min['45'] = 4; }, /samen 46 minuten/);
  fs.renameSync(path.join(map, pie), path.join(map, 'weg.json')); assert.ok(controleer(map).fouten.some((f) => /pie-missing-parts\.json: dit bestand ontbreekt/.test(f)));
});

test('V3. Een les en een niveau toevoegen werkt, zoals LEES-MIJ.md het uitlegt', () => {
  const { map, wijzig } = kopie(), id = 'dp-lost-bag'; for (const [van, naar] of [['sjabloon/les.json', 'lessen'], ['sjabloon/docent.json', 'docent']]) fs.copyFileSync(path.join(map, van), path.join(map, naar, `${id}.json`));
  wijzig(`docent/${id}.json`, (d) => { d.id = id; }); let les; wijzig(`lessen/${id}.json`, (d) => { d.id = id; d.versies.a2.id = `${id}-a2`; les = d; });
  wijzig('overzicht.json', (d) => { const { titel, nl, taak, eind, werkplek, profiel } = les; d.lessen.push({ id, profiel, titel, nl, taak, eind, werkplek, niveaus: ['a2'] }); d.profielen[0].lessen.push(id); });
  let uit = controleer(map); assert.deepEqual(uit.fouten, []); assert.deepEqual([uit.telling.situaties, uit.telling.routes], [9, 25]);
  // Een les zonder A1 komt niet in beeld als je op A1 zoekt
  const nieuw = JSON.parse(fs.readFileSync(path.join(map, 'overzicht.json'), 'utf8')); assert.equal(K.zoek(nieuw, { profiel: 'dp', niveau: 'a1' }).length, 1); assert.equal(K.zoek(nieuw, { profiel: 'dp', niveau: 'a2' }).length, 2);
  // En later B2: een extra niveau bij één les
  wijzig('overzicht.json', (d) => { d.niveaus.push({ ...d.niveaus.at(-1), id: 'b2', naam: 'B2' }); d.lessen.find((l) => l.id === id).niveaus.push('b2'); });
  wijzig(`lessen/${id}.json`, (d) => { d.versies.b2 = { ...d.versies.a2, id: `${id}-b2` }; }); wijzig(`docent/${id}.json`, (d) => { d.versies.b2 = d.versies.a2; });
  uit = controleer(map); assert.deepEqual(uit.fouten, []); assert.equal(uit.telling.routes, 26); assert.equal(K.zoek(JSON.parse(fs.readFileSync(path.join(map, 'overzicht.json'), 'utf8')), { niveau: 'b2' }).length, 1);
});

test('V4. D&P is op te lossen, in beide rondes, en op B1 is 10:45 nu vol voor drie mensen', () => {
  const les = 'dp-school-event', past = (lijst, groep, weg) => lijst.filter(([tijd, , plek]) => getal(plek) >= groep && vanTot(tijd)[1] <= min(weg)), a2 = rijen(les, 'a2', 'lijst');
  assert.deepEqual(a2, [['10:30–11:00', 'Room 12', '0 places left'], ['10:45–11:15', 'Room 14', '3 places left'], ['11:00–11:30', 'Room 12', '2 places left'], ['11:15–11:45', 'Room 14', '6 places left']]);
  const een1 = een(past(a2, 3, '11:30'), 'ronde 1'), twee = een(past(a2, 4, '12:00'), 'ronde 2'); assert.deepEqual([een1[0], twee[0]], ['10:45–11:15', '11:15–11:45']);
  assert.match(goed(les, 'a2', 1), /10:45–11:15 in lokaal 14/); assert.match(goed(les, 'a2', 2), /11:15–11:45 in lokaal 14/); assert.deepEqual(['aantal', 'tijd', 'lokaal', 'er-zijn'].map((v) => veld(les, 'a2', v)), ['3', '10:45', '14', '10:40']);
  const model = docenten[les].versies.a2.model; for (const x of ['three places', 'Friday 14 May', '10:45', 'Room 14', '10:40', 'plain white T-shirt']) assert.ok(model.includes(x), x);
  // Ronde 2 (ook alleen oefenen) eindigt met de nieuwe afspraak, zonder iets van ronde 1
  const { solo } = lessen[les].versies.a2, eind = Object.values(solo.punten).find((p) => p.einde).zegt; assert.match(eind, /ten past eleven/); assert.match(eind, /four of us/); assert.doesNotMatch(eind, /10:4|quarter to|three/);
  // A1: alleen de eerste twee tijden
  assert.deepEqual(rijen(les, 'a1', 'lijst').map((r) => r[0]), ['10:30–11:00', '10:45–11:15']); assert.equal(een(past(rijen(les, 'a1', 'lijst'), 3, '23:00'), 'A1')[1], 'Room 14'); assert.equal(een(past(rijen(les, 'a1', 'lijst-2'), 2, '23:00'), 'A1, ronde 2')[1], 'Room 12');
  for (const zin of ['Can we book …?', 'There are … of us.', 'Which room?']) assert.ok(lessen[les].versies.a1.zinnen.some(([en]) => en.replace(/[.?]/g, '') === zin.replace(/[.?]/g, '')), zin);
  // B1: geen enkele T-shirtworkshop past nog. Wel Poster design, of de wachtlijst zonder garantie
  const b1 = rijen(les, 'b1', 'lijst'), extra = rijen(les, 'b1', 'extra'); assert.deepEqual(past(b1, 3, '11:30'), []); assert.equal(b1[1][2], '2 places left'); assert.match(extra[0].join(' '), /No guarantee/); assert.match(extra[1].join(' '), /Poster design 10:45–11:15, Room 9, 4 places left/);
  assert.deepEqual(Object.keys(lessen[les].versies.b1.taak.uitkomsten).sort(), ['poster', 'wachtlijst']); assert.equal(veld(les, 'b1', 'status', 'wachtlijst'), 'Not confirmed yet'); assert.equal(veld(les, 'b1', 'status', 'poster'), 'Confirmed'); assert.match(een(past(b1, 2, '11:20'), 'B1, ronde 2')[0], /^10:45/);
  assert.doesNotMatch(lessen[les].versies.b1.taak.model.wachtlijst, /\bbooked\b(?! (?:yet|you on))/, 'een wachtlijst is geen reservering');
});

test('V5. PIE: de aantallen op de bestelbon en de pakbon kloppen met elk antwoord', () => {
  const les = 'pie-missing-parts', mist = (niveau, besteld, pakbon, code) => { const er = Object.fromEntries(rijen(les, niveau, pakbon).map((r) => [r[code], getal(r[2])])); return rijen(les, niveau, besteld).map((r) => [r[code], getal(r[2]) - er[r[code]]]).filter(([, n]) => n !== 0); };
  assert.deepEqual(mist('a1', 'bestelbon', 'pakbon', 1), [['SW-04', 2]]); assert.deepEqual(mist('a1', 'bestelbon-2', 'pakbon-2', 1), [['LB-12', 3]]);
  assert.deepEqual(mist('a2', 'bestelbon', 'pakbon', 0), [['SW-04', 4]]); assert.deepEqual(mist('a2', 'bestelbon-2', 'pakbon-2', 0), [['GL-08', 3]]);
  assert.deepEqual(rijen(les, 'b1', 'bonnen').map((r) => [r[0], getal(r[2]) - getal(r[3])]).filter(([, n]) => n), [['SW-04', 4], ['GL-08', 2]]);
  // De bon en de pakbon van een ronde horen bij elkaar: hetzelfde nummer
  for (const niveau of ['a1', 'a2']) for (const n of ['', '-2']) assert.equal(doc(les, niveau, `bestelbon${n}`).titel.match(/\d+/)[0], doc(les, niveau, `pakbon${n}`).titel.match(/\d+/)[0], `${niveau} ronde ${n || 1}`);
  assert.match(goed(les, 'a1', 1), /2 × SW-04, op woensdag/); assert.match(goed(les, 'a1', 2), /3 × LB-12, op donderdag/); assert.match(goed(les, 'a2', 1), /4 × SW-04, woensdag 9:00–11:00/); assert.match(goed(les, 'a2', 2), /3 × GL-08, donderdag 10:00–12:00/);
  assert.deepEqual(['order', 'code', 'aantal', 'dag'].map((v) => veld(les, 'a2', v)), ['2047', 'SW-04', '4', 'Wednesday 12 May']); assert.deepEqual([veld(les, 'b1', 'schakelaars'), veld(les, 'b1', 'handschoenen')], ['4', '2']);
  for (const x of ['SW-04', 'four', 'Wednesday 12 May', '9:00']) assert.ok(docenten[les].versies.a2.model.includes(x), x);
  // Bezorgen: binnen de openingstijd en voor de les. Er blijft steeds één moment over
  const momenten = (ronde) => [...lessen[les].versies.a2.rondes[ronde - 1].a.tekst.join(' ').matchAll(/(Tuesday|Wednesday|Thursday|Friday) (\d+:\d+–\d+:\d+)/g)].map(([, dag, tijd]) => ({ dag: ['Tuesday', 'Wednesday', 'Thursday', 'Friday'].indexOf(dag), tijd: vanTot(tijd), naam: dag }));
  for (const [ronde, lesdag, naam] of [[1, 2, 'Wednesday'], [2, 3, 'Thursday']]) { const op = momenten(ronde); assert.equal(op.length, 3); assert.equal(een(op.filter((m) => m.tijd[0] >= min('8:30') && m.tijd[1] <= min('12:00') && m.dag < lesdag), `ronde ${ronde}`).naam, naam); }
});

test('V6. Z&W, E&O en HBR zijn op te lossen met het programma, de voorraad en het tafelplan', () => {
  const zw = rijen('zw-activity-centre', 'a2', 'programma'), rustig = (rij, van, tot) => rij.filter(([, tijd, , wat]) => /quiet/i.test(wat) && /chair/.test(wat) && vanTot(tijd)[0] >= min(van) && vanTot(tijd)[1] <= min(tot));
  assert.equal(een(rustig(zw, '10:15', '12:15'), 'Z&W ronde 1')[0], 'Painting'); assert.equal(een(rustig(zw, '13:00', '15:30'), 'Z&W ronde 2')[0], 'Reading circle'); assert.match(goed('zw-activity-centre', 'a2', 1), /Painting, 10:30, Room 3/); assert.match(goed('zw-activity-centre', 'a2', 2), /Reading circle, 14:00/);
  assert.deepEqual(['activiteit', 'begin', 'einde', 'plek'].map((v) => veld('zw-activity-centre', 'a2', v)), ['Painting', '10:30', '11:30', '3']); assert.equal(rijen('zw-activity-centre', 'b1', 'programma').find((r) => r[0] === 'Painting')[4], '1', 'op B1 is er nog één plek bij Painting');

  const eo = 'eo-wrong-size', heeft = (niveau, id, maat) => { const d = doc(eo, niveau, id), k = d.kop.indexOf(maat); return d.rijen.filter((r) => getal(tekst(r[k])) > 0).map((r) => tekst(r[0])); };
  assert.deepEqual(heeft('a1', 'voorraad', 'Size L'), ['Black']); assert.deepEqual(heeft('a1', 'voorraad-2', 'Size S'), ['Blue']); assert.deepEqual(heeft('a2', 'voorraad', 'L').filter((k) => k !== 'Green'), ['Black']); assert.deepEqual(heeft('a2', 'voorraad', 'XL').filter((k) => k !== 'Blue'), ['Green']);
  assert.match(goed(eo, 'a1', 1), /Black, size L, op zaterdag/); assert.match(goed(eo, 'a1', 2), /Blue, size S, op maandag/); assert.match(goed(eo, 'a2', 1), /Zwart, maat L, zaterdag om 11:00/); assert.match(goed(eo, 'a2', 2), /Groen, maat XL, maandag om 17:00/);
  assert.ok(!heeft('b1', 'voorraad', 'L').includes('Blue') && heeft('b1', 'voorraad', 'L').includes('Black')); assert.match(rijen(eo, 'b1', 'voorraad').find((r) => r[0] === 'Blue')[4], /Tuesday 18 May/);

  const hbr = 'hbr-table-for-six', tafel = (rij, groep, van, tot) => rij.filter(([tijd, , stoelen]) => getal(stoelen) >= groep && vanTot(tijd)[0] >= min(van) && vanTot(tijd)[0] <= min(tot)), a2 = rijen(hbr, 'a2', 'tafels');
  assert.equal(een(rijen(hbr, 'a1', 'tafels').filter((r) => getal(r[2]) >= 6), 'HBR A1')[1], 'Table 8'); assert.deepEqual(een(tafel(a2, 6, '18:00', '19:30'), 'HBR ronde 1').slice(0, 2), ['18:00–20:00', '8']); assert.deepEqual(een(tafel(a2, 5, '20:00', '22:00'), 'HBR ronde 2').slice(0, 2), ['20:30–22:30', '8']);
  assert.match(goed(hbr, 'a2', 1), /Tafel 8 om 18:00, voor zes/); assert.match(goed(hbr, 'a2', 2), /Tafel 8 om 20:30, voor vijf/); assert.deepEqual(['tijd', 'personen', 'tafel'].map((v) => veld(hbr, 'a2', v)), ['18:00', '6', '8']);
});

test('V7. BWI, M&T en Groen zijn op te lossen met de catalogus, de agenda en de kaartjes', () => {
  const bwi = 'bwi-new-look', prijs = (niveau, id, k) => Object.fromEntries(rijen(bwi, niveau, id).map((r) => [r[0], getal(r[k])])), a1 = prijs('a1', 'prijzen', 1), a2 = prijs('a2', 'catalogus', 2), b1 = prijs('b1', 'catalogus', 2), dagen = Object.fromEntries(rijen(bwi, 'a2', 'catalogus').map((r) => [r[0], /stock/i.test(r[3]) ? 0 : getal(r[3])])), breed = Object.fromEntries(rijen(bwi, 'a2', 'catalogus').map((r) => [r[0], getal(r[1])]));
  assert.deepEqual([a1['Green paint'] + a1['Grey rug'], a1['Green paint'] + a1['Green rug']], [69, 83]); assert.match(goed(bwi, 'a1', 1), /€69/); assert.match(goed(bwi, 'a1', 2), /€83/);
  const samen = (budget, dagenTijd) => ['Oak desk', 'White desk'].flatMap((bureau) => ['Grey rug', 'Green rug'].map((kleed) => ({ bureau, kleed, som: a2['Soft green paint'] + a2[bureau] + a2[kleed], dagen: Math.max(dagen['Soft green paint'], dagen[bureau], dagen[kleed]) }))).filter((x) => breed[x.bureau] <= 110 && x.som <= budget && x.dagen <= dagenTijd);
  assert.deepEqual(een(samen(160, 7), 'BWI ronde 1'), { bureau: 'White desk', kleed: 'Grey rug', som: 158, dagen: 3 }); assert.deepEqual(samen(180, 14).map((x) => x.som).sort(), [158, 172]); assert.match(goed(bwi, 'a2', 1), /€158/); assert.match(goed(bwi, 'a2', 2), /€172/); assert.equal(veld(bwi, 'a2', 'totaal'), '158');
  assert.deepEqual([veld(bwi, 'b1', 'totaal', 'spoed'), veld(bwi, 'b1', 'totaal', 'wit')], [`${b1['Dark blue paint'] + b1['Oak desk'] + b1['Grey rug'] + 25}`, `${b1['Dark blue paint'] + b1['White desk'] + b1['Grey rug']}`]); assert.match(goed(bwi, 'b1', 2), new RegExp(`€${b1['Dark blue paint'] + b1['Oak desk'] + b1['Grey rug']}`));

  const mt = 'mt-at-the-garage', vrij = rijen(mt, 'a2', 'agenda').filter((r) => r[1] === 'Free'), tussen = (van, tot) => vrij.filter(([tijd]) => vanTot(tijd)[0] >= min(van) && vanTot(tijd)[1] <= min(tot)); for (const [tijd] of vrij) assert.equal(vanTot(tijd)[1] - vanTot(tijd)[0], 90, 'een controle duurt 90 minuten');
  assert.equal(een(tussen('12:00', '15:00'), 'M&T ronde 1')[0], '13:00–14:30'); assert.equal(een(tussen('8:00', '12:30'), 'M&T ronde 2')[0], '8:30–10:00'); assert.match(goed(mt, 'a2', 1), /13:00 tot 14:30/); assert.match(goed(mt, 'a2', 2), /8:30 tot 10:00/); assert.deepEqual([veld(mt, 'a2', 'brengen'), veld(mt, 'a2', 'klaar')], ['13:00', '14:30']);
  // B1: met de leenauto brengt mevrouw Carter haar auto zodra de leenauto er is. Dat moet vóór de afspraak zijn, en vóór 15:00, want dan haalt ze haar dochter op.
  const plekB1 = rijen(mt, 'b1', 'agenda').filter((r) => r[2] === 'Free'), leenVanaf = min(/from (\d+:\d+)/.exec(plekB1[0][3])[1]), brengen = (uitkomst) => min(veld(mt, 'b1', 'brengen', uitkomst));
  assert.deepEqual([brengen('leenauto'), brengen('vrijdag')], [leenVanaf, vanTot(plekB1[1][1])[0]]); assert.ok(leenVanaf < min('15:00') && leenVanaf <= vanTot(plekB1[0][1])[0]); assert.deepEqual(plekB1.map((r) => vanTot(r[1])[1]), [min(veld(mt, 'b1', 'klaar', 'leenauto')), min(veld(mt, 'b1', 'klaar', 'vrijdag'))]);

  const groen = 'groen-garden-centre', kaart = (niveau) => doc(groen, niveau, 'kaartjes').kaarten.map((k) => ({ naam: k.kop, ...Object.fromEntries(k.regels) })), weinig = (k) => /Little light|Dark/.test(k.Light), vaak = (k) => /month|week|ten days/.test(k.Water) && !/Three/.test(k.Water), eur = (k) => getal(k.Price);
  assert.equal(een(kaart('a1').filter(weinig), 'Groen A1')['naam'], 'Fern'); assert.equal(een(kaart('a1').filter((k) => k.Light === 'Sun' && eur(k) <= 8), 'Groen A1, ronde 2').naam, 'Cactus');
  assert.equal(een(kaart('a2').filter((k) => weinig(k) && eur(k) <= 15 && vaak(k)), 'Groen ronde 1').naam, 'Cast-iron plant'); assert.equal(een(kaart('a2').filter((k) => k.Light === 'Full sun' && eur(k) <= 10), 'Groen ronde 2').naam, 'Cactus'); assert.equal(veld(groen, 'a2', 'prijs'), '13.50');
  assert.deepEqual(kaart('b1').filter((k) => /^Safe/.test(k.Pets)).map((k) => k.naam), ['Cast-iron plant', 'Boston fern']); assert.equal(Number(veld(groen, 'b1', 'prijs', 'varen')), eur(kaart('b1').find((k) => k.naam === 'Boston fern')) + 4);
});

test('V8. Elke keuze in elk gesprek leidt verder, of geeft de kans om het te herstellen', () => {
  let keuzes = 0; for (const { v, waar } of alle) for (const g of [v.dialoog, v.solo]) for (const [punt, p] of Object.entries(g.punten)) for (const o of p.opties ?? []) {
    keuzes += 1; const uit = K.kies(g, punt, o.id), daar = g.punten[uit.naar], plek = `${waar} ${punt} ${o.id}`; assert.ok(daar, plek);
    if (o.soort === 'goed') { assert.ok(uit.goed && !uit.opnieuw && !daar.herstel, plek); continue; }
    assert.ok(!uit.goed && uit.einde === null, plek); assert.ok(uit.opnieuw ? uit.reactie : daar.herstel, plek);
    // Na een foute keuze is er altijd een goede keuze die je weer op weg helpt
    assert.ok((daar.opties ?? []).some((x) => x.soort === 'goed' && !g.punten[x.naar].herstel), plek);
  }
  assert.ok(keuzes > 400, `${keuzes} keuzes`); assert.equal(K.kies(lessen['dp-school-event'].versies.a2.dialoog, 'm1', 'bestaat-niet'), null);
  // Het voorbeeld uit de opdracht: elf uur aanbieden, meenemen vergeten, en het daarna goed maken
  const d = lessen['dp-school-event'].versies.a2.dialoog; assert.equal(d.punten[K.kies(d, 'm1', 'a').naar].zegt, 'Great! Are there three places?'); assert.match(d.punten[K.kies(d, 'm1', 'c').naar].zegt, /leave at half past eleven/); assert.equal(d.punten.m2.opties.find((o) => o.id === K.kies(d, 'm2', 'b').optie.id).tekst, 'No, everything’s included.');
});

test('V9. Nakijken: elke vraag en elk veld, en 10.45 of €158 is ook goed', () => {
  for (const { v, waar } of alle) {
    for (const x of [...v.vragen, ...v.rondes.map((r) => r.controle)]) { if (x.soort === 'kies') for (const o of x.opties) assert.equal(K.kijkNa(x, o.id), o.id === x.goed, `${waar} ${x.id}`); else { assert.ok(K.kijkNa(x, x.goed), `${waar} ${x.id}`); assert.ok(!K.kijkNa(x, [...x.goed].reverse()), `${waar} ${x.id}`); } }
    for (const u of v.taak.uitkomsten ? Object.keys(v.taak.uitkomsten) : [null]) for (const f of v.taak.velden) { assert.ok(K.veldGoed(f, K.bij(f.goed, u), u), `${waar} ${f.id}`); assert.ok(!K.veldGoed(f, '', u) && !K.veldGoed(f, 'iets anders', u), `${waar} ${f.id}`); for (const o of f.opties ?? []) assert.equal(K.veldGoed(f, o, u), o === K.bij(f.goed, u), `${waar} ${f.id} ${o}`); }
  }
  const tijd = { goed: '10:45' }, som = { goed: '158' }; for (const x of ['10:45', '10.45', ' 10:45 ']) assert.ok(K.veldGoed(tijd, x), x); assert.ok(!K.veldGoed(tijd, '11:45')); for (const x of ['158', '€158', '€ 158', '158 euros', '158,00']) assert.ok(K.veldGoed(som, x), x); assert.ok(!K.veldGoed(som, '15'));
});

test('V10. De score: vragen, luisteren en de beoordeling staan los van elkaar', () => {
  const v = lessen['pie-missing-parts'].versies.a2, alles = (m) => Object.fromEntries(v.vragen.map((x) => [x.id, { g: true, m: x.deel === 'luisteren' ? m : undefined }]));
  const s = K.score(v, alles('gehoord')); assert.equal(s.goed, v.vragen.length); assert.equal(s.totaal, v.vragen.length); assert.deepEqual(Object.keys(s.delen).sort(), ['document', 'luisteren', 'woorden']);
  // Lezen of voorlezen telt nooit als een geslaagde luistertoets
  assert.ok(K.isGeluisterd(v, alles('gehoord'))); assert.ok(!K.isGeluisterd(v, alles('gelezen')) && !K.isGeluisterd(v, alles('voorgelezen')) && !K.isGeluisterd(v, {})); assert.ok(K.score(v, alles('gelezen')).gelezen > 0);
  // Vier onderdelen, samen hoogstens 8 punten
  const { rubric } = overzicht, geef = (rij) => Object.fromEntries(rubric.map((r, i) => [r.id, rij[i]])); assert.equal(rubric.length, 4); assert.ok(rubric.every((r) => r.punten.length === 3 && new Set(r.punten).size === 3));
  for (const [rij, som] of [[[0, 0, 0, 0], 0], [[2, 1, 0, 2], 5], [[1, 1, 1, 1], 4], [[2, 2, 2, 2], 8]]) assert.deepEqual(K.rubricTotaal(rubric, geef(rij)), { klaar: true, totaal: som, meest: 8 }); assert.equal(K.rubricTotaal(rubric, geef([2, 2])).klaar, false); assert.equal(K.rubricTotaal(rubric, geef([3, 9, 'x', 2])).klaar, false);
  // Zwakke woorden: niets dubbel, en een vraag met drie verschillende antwoorden
  let lijst = []; for (const w of ['compare', 'missing', 'compare']) lijst = K.voegToe(lijst, 'pie-missing-parts', w); assert.equal(lijst.length, 2); assert.equal(K.haalWeg(lijst, 'pie-missing-parts', 'compare').length, 1);
  for (const { les, v: versie, waar } of alle) for (const id of versie.woorden) { const q = K.maakWoordvraag(les.woorden, id, versie.woorden); assert.equal(new Set(q.opties).size, 3, `${waar} ${id}`); assert.ok(q.opties.includes(q.goed)); }
});

test('V11. Zoeken, de korte route en verdergaan', () => {
  assert.equal(K.zoek(overzicht).length, 8); assert.deepEqual(K.zoek(overzicht, { profiel: 'pie' }).map((l) => l.id), ['pie-missing-parts']); assert.equal(K.zoek(overzicht, { niveau: 'a1', vaardigheid: 'schrijven' }).length, 0); assert.equal(K.zoek(overzicht, { duur: '15', vaardigheid: 'spreken' }).length, 0); assert.equal(K.zoek(overzicht, { niveau: 'b1', duur: '45', vaardigheid: 'schrijven' }).length, 8);
  assert.deepEqual(K.stappenVan(overzicht, '15').map((s) => s.id), ['shift', 'luisteren', 'zeggen', 'afronden'].filter((id) => overzicht.stappen.find((s) => s.id === id).min['15'])); assert.equal(K.stapIn(overzicht, '15', 'rollen'), 'zeggen'); assert.equal(K.stapIn(overzicht, '45', 'rollen'), 'rollen'); assert.equal(K.stapIn(overzicht, '15', 'klaar'), 'klaar');
  assert.equal(K.openLes({}), null); assert.equal(K.openLes({ a: { stap: 'klaar', klaar: true, laatst: 9 } }), null); assert.equal(K.openLes({ a: { stap: 'zeggen', laatst: 2 }, b: { stap: 'shift', laatst: 5 } }), 'b');
});

test('V12. Wat een leerling krijgt, bevat geen oplossing van de docent en geen verraad op de rolkaart', () => {
  for (const { les, niveau, v, waar } of alle) {
    const d = docenten[les.id].versies[niveau], leerling = JSON.stringify(les); for (const t of d.oplossing) assert.ok(!leerling.includes(JSON.stringify(t).slice(1, -1)), `${waar}: de oplossing staat in de les`); if (niveau === 'a2') assert.ok(!leerling.includes(JSON.stringify(d.model).slice(1, -1)), `${waar}: het voorbeeld staat in de les`);
    // Elke rol mist iets wat de ander weet: rol A krijgt geen werkdocument van de medewerker
    for (const r of v.rondes) { assert.ok(!r.a.toon?.length, waar); assert.ok(r.b.toon.length, waar); assert.notDeepEqual(r.a.tekst, r.b.tekst, waar); }
  }
  // Het bestand met de antwoorden wordt alleen op de docentpagina geladen
  assert.doesNotMatch(lees('js/vocational.js'), /vocational\/docent/); assert.match(lees('js/vocational-docent.js'), /vocational\/docent/);
});

test('V13. Het script voor de studio is bij, en bevat alleen wat iemand mag uitspreken', () => {
  assert.equal(lees('vocational/opnames/studioscript.csv').replace(/\r/g, ''), Script.maak().tekst.replace(/\r/g, ''), 'start node hulp/vocational-opnamescript.js');
  const { regels } = controleer(), namen = new Set(Object.values(lessen).flatMap((l) => Object.values(l.personen).map((p) => p.naam))); assert.equal(new Set(regels.map((r) => Script.bestandVan(r.id))).size, regels.length, 'elk bestand heeft een eigen naam');
  for (const { id, tekst: zin, regie } of regels) { assert.ok(![...namen].some((naam) => zin.startsWith(`${naam}:`)), id); assert.doesNotMatch(zin, /[[\]()*]/, id); if (regie) assert.ok(!zin.toLowerCase().startsWith(regie.toLowerCase()), id); }
  for (const les of Object.values(lessen)) assert.equal(new Set(Object.values(les.personen).map((p) => p.stem)).size, 2, `${les.id}: twee verschillende stemmen`);
});

test('V14. De tekeningen zijn veilig, en de website haalt niets van buiten en neemt niets op', () => {
  for (const naam of fs.readdirSync(path.join(website, 'vocational/plaatjes'))) { const svg = lees(`vocational/plaatjes/${naam}`); assert.match(svg, /^<svg [^>]*viewBox=/, naam); assert.doesNotMatch(svg, /<script|<image|\son\w+=|https?:\/\/(?!www\.w3\.org)/, naam); }
  for (const naam of ['vocational.html', 'vocational-docent.html', ...fs.readdirSync(path.join(website, 'js')).filter((n) => /^vocational/.test(n)).map((n) => `js/${n}`)]) { const inhoud = lees(naam).replaceAll('http://www.w3.org/2000/svg', ''); assert.doesNotMatch(inhoud, /https?:\/\/(?!localhost)|getUserMedia|MediaRecorder|sendBeacon|XMLHttpRequest/, naam); assert.doesNotMatch(inhoud, /method: 'POST'/, naam); }
});

test('V15. Het menu wijst de weg naar Vocational English', () => {
  let aantal = 0; for (const naam of fs.readdirSync(website).filter((n) => n.endsWith('.html'))) {
    const nav = lees(naam).match(/<nav aria-label="Menu van de (?:Student|Teacher) Hub"[\s\S]*?<\/nav>/)?.[0]; if (!nav) continue; aantal += 1;
    assert.match(nav, />Vocational English</, naam); assert.match(nav, /Engels voor je profiel en stage/, naam); assert.match(nav, /href="vocational\.html"/, naam);
  }
  // De pagina's van de schoolserver hebben een zijmenu. Alle andere pagina's hebben de balk van js/kop.js.
  assert.ok(aantal >= 11, `${aantal} pagina's`); for (const naam of ['student.html', 'teacher.html']) assert.match(lees(naam), /class="[^"]*werkstrook/, naam);
  assert.ok(JSON.stringify(require('../../js/kop.js').MENU).includes('"adres":"vocational-docent.html"')); assert.match(lees('index.html'), /href="vocational-docent\.html"/);
});

test('V16. In de docentenbibliotheek werkt Vocational English ook', async () => {
  const b = hub.bezoeker(), les = await b.pagina('/vocational'), docent = await b.pagina('/vocational-docent'); assert.equal(les.status, 200); assert.equal(docent.status, 200);
  assert.match(les.tekst, /Engels voor je profiel en stage/); assert.doesNotMatch(les.tekst + docent.tekst, /href="vocational/); assert.equal((docent.tekst.match(/<h1/g) ?? []).length, 1);
  for (const pagina of [les, docent]) for (const [, adres] of pagina.tekst.matchAll(/(?:src|href)="(\/(?:js|css)\/[^"]+)"/g)) assert.equal((await b.pak(adres)).status, 200, adres);
  for (const pad of ['overzicht.json', 'lessen/dp-school-event.json', 'docent/pie-missing-parts.json', 'plaatjes/garage.svg', 'opnames/lijst.json', 'opnames/studioscript.csv'].map((p) => (p === 'plaatjes/garage.svg' ? `plaatjes/${overzicht.profielen[6].plaat}.svg` : p))) assert.equal((await b.pak(`/vocational/${pad}`)).status, 200, pad);
  const oud = await b.pak('/vocational.html?les=dp-school-event&niveau=a2'); assert.equal(oud.status, 301); assert.equal(oud.naar, '/vocational?les=dp-school-event&niveau=a2');
});

test('V17. Het is gratis. Zet de eigenaar het dicht, dan zijn de lessen en de antwoorden ook echt dicht', async () => {
  const [regel] = JSON.parse(lees('gratis.json')).filter((x) => x.sleutel === 'verzameling:vocational'); assert.equal(regel.aantal, overzicht.lessen.length); assert.equal(regel.adres, 'vocational.html');
  const { sleutel } = regel, b = hub.bezoeker(), status = async () => Promise.all(['lessen/dp-school-event.json', 'docent/dp-school-event.json', 'overzicht.json'].map(async (n) => (await b.pak(`/vocational/${n}`)).status));
  const zet = async (normaal) => { const nu = (await ik.haal(`aanbod/onderdeel?${new URLSearchParams({ sleutel })}`)).regel; await ik.handel('toegang-wijzigen', { sleutel, regel: { ...nu, normaal }, revisie: nu.revisie }); };
  assert.deepEqual(await status(), [200, 200, 200]); await zet('essential'); assert.deepEqual(await status(), [403, 403, 200]); await zet('open'); assert.deepEqual(await status(), [200, 200, 200]);
});
