'use strict';

// Losse lessen in de docentenbibliotheek: het inlezen, zoeken, kopen en de C1- en C2-map.
// De letters K, L en M zijn de acceptatietests uit de opdracht. De zes C1- en C2-lessen in deze test zijn verzonnen, met dezelfde nummers als de echte.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, inZip, pdf, docx, png } = require('./winkel-omgeving');

let hub, ik, D, C, Bronnen, Collectie, Startset, Instel, wie, plek;
const slug = (id) => D.rij('SELECT slug FROM winkel_aanbod WHERE les_id = ?', id).slug;
const versie = (id) => D.rij('SELECT versie_id AS v FROM bibliotheek WHERE id = ?', id).v;
const van = (sleutel) => D.rij('SELECT les_id FROM winkel_bronnen WHERE sleutel = ?', sleutel).les_id;
const zipVan = (v, soort = 'pakket') => `/download/${v}/${soort}.zip`;
const telling = () => ['bibliotheek', 'bibliotheekversies', 'bestanden', 'winkel_bronnen', 'winkel_aanbod'].map((t) => D.rij(`SELECT COUNT(*) AS n FROM ${t}`).n).join();
const lees = (sleutel) => Collectie.leesLes(wie, Bronnen.zoek(sleutel), { online: true });
const kaarten = (tekst) => [...tekst.split('</main>')[0].matchAll(/<h2[^>]*><a href="\/lesmateriaal\/([^"?]+)/g)].map((m) => m[1]);

// Een kleine keuze uit de echte lessen. Alle 354 inlezen duurt minuten, en gaat voor elke les op dezelfde manier.
const KEUZE = ['grammar/a2/state-verbs', 'grammar/a2/the-or-nothing', 'grammar/b1/past-perfect', 'reading/usa/halloween/a2', 'writing/a2-formeel', 'writing/b1-formeel', 'writing/b2-formeel', 'writing/b2-uitdaging'];

before(async () => {
  hub = await start(); ({ ik } = hub);
  D = require('../database'); C = require('../winkel/catalogus'); Bronnen = require('../winkel/bronnen'); Collectie = require('../winkel/collectie'); Startset = require('../winkel/startset'); Instel = require('../winkel/instel');
  const Rechten = require('../admin/rechten'), [baas] = Rechten.eigenaren(); wie = { id: baas, beheer: Rechten.laad({ id: baas }) };
  plek = fs.mkdtempSync(path.join(os.tmpdir(), 'eh-startset-'));
});
after(async () => { await hub.sluit(); fs.rmSync(plek, { recursive: true, force: true }); });

test('K1. De website heeft 301 grammaticalessen, 40 leeslessen en 13 schrijflessen, en van elke les zijn alle bestanden er', () => {
  const alle = Bronnen.alle(), tel = (c) => alle.filter((b) => b.collectie === c).length;
  assert.deepEqual([tel('grammar'), tel('reading'), tel('writing')], [301, 40, 13]);
  assert.equal(new Set(alle.map((b) => b.sleutel)).size, 354, 'elke les heeft een eigen sleutel');
  assert.deepEqual(alle.flatMap((b) => Bronnen.mist(b)), []);
  // De inhoud hoort bij de les. "Formal Letters: Challenge" kreeg ooit de vragen van "Formal Letters".
  assert.deepEqual(alle.filter((b) => Bronnen.leesJson(b.json[0]).titel !== b.titel).map((b) => b.sleutel), []);
  assert.deepEqual(Bronnen.doublures(alle.filter((b) => b.collectie !== 'grammar')), [], 'geen twee lessen met dezelfde zinnen');
});

test('K2. Twee keer inlezen geeft geen dubbele lessen, versies of bestanden', () => {
  for (const s of KEUZE) assert.equal(lees(s).gedaan, 'nieuw', s);
  const eerst = telling();
  for (const s of KEUZE) assert.equal(lees(s).gedaan, 'zelfde', s);
  assert.equal(telling(), eerst);
  const b = hub.bezoeker();
  assert.ok(C.lessen().length === KEUZE.length && C.pakketten().length === 0);
  return b.pagina('/lesmateriaal').then(({ tekst }) => { assert.equal(new Set(kaarten(tekst)).size, KEUZE.length); assert.equal(kaarten(tekst).length, KEUZE.length, 'elke les staat er één keer'); });
});

test('K3. Zoeken en filteren: grammaticanamen, Nederlands, niveau en soort. Een filter dat niet past, geeft nul en een tip', async () => {
  const b = hub.bezoeker(), zoek = async (vraag) => kaarten((await b.pagina(`/lesmateriaal?${new URLSearchParams(vraag)}`)).tekst);
  const s = (sleutel) => slug(van(sleutel));
  assert.equal((await zoek({ zoek: 'state verbs' }))[0], s('grammar/a2/state-verbs'));
  assert.equal((await zoek({ zoek: 'lidwoorden' }))[0], s('grammar/a2/the-or-nothing'));
  assert.equal((await zoek({ zoek: 'formele brief B1' }))[0], s('writing/b1-formeel'));
  assert.deepEqual(await zoek({ vaardigheid: 'Reading' }), [s('reading/usa/halloween/a2')]);
  assert.deepEqual((await zoek({ vaardigheid: 'Writing', erk: 'B2' })).sort(), [s('writing/b2-formeel'), s('writing/b2-uitdaging')].sort());
  const niets = await b.pagina('/lesmateriaal?zoek=vliegende+pannenkoek'); assert.equal(niets.status, 200); assert.equal(kaarten(niets.tekst).length, 0); assert.match(niets.tekst, /Geen lesmateriaal/);
  assert.equal(kaarten((await b.pagina('/lespakketten')).tekst).length, 0, 'een losse les staat niet bij de pakketten');
});

test('K4. Een oude link gaat naar de les in de bibliotheek. Een onbekende link geeft een nette pagina', async () => {
  const b = hub.bezoeker(), naar = async (pad) => { const a = await b.pagina(pad); return [a.status, a.naar]; };
  assert.deepEqual(await naar('/les.html?les=a2/state-verbs'), [302, `/lesmateriaal/${slug(van('grammar/a2/state-verbs'))}`]);
  assert.deepEqual(await naar(`/${Bronnen.zoek('reading/usa/halloween/a2').adres}`), [302, `/lesmateriaal/${slug(van('reading/usa/halloween/a2'))}`]);
  assert.deepEqual(await naar('/schrijfles.html?les=b2-uitdaging'), [302, `/lesmateriaal/${slug(van('writing/b2-uitdaging'))}`]);
  assert.equal((await naar('/les.html?les=a2/bestaat-niet'))[0], 404);
});

test('K5. Zonder aankoop komt er niets mee: geen bestand, geen vragen, geen antwoorden en geen adres', async () => {
  const b = hub.bezoeker(), id = van('grammar/a2/state-verbs'), v = versie(id), item = C.opId(id), les = await b.pagina(`/lesmateriaal/${slug(id)}`);
  assert.equal(les.status, 200); assert.match(les.tekst, /Koop dit docentpakket voor €\u00a01,95/); assert.doesNotMatch(les.tekst, /\/download\/|\/oefening\//);
  const vraag = Bronnen.leesJson('lessen/a2/state-verbs.json').oefeningen[0].slides[0].vragen[0]; assert.ok(!les.tekst.includes(vraag.zin ?? vraag.antwoord), 'de vragen staan niet in de pagina');
  for (const pad of [zipVan(v), zipVan(v, 'leerling'), ...item.bestanden.map((x) => `/download/${v}/${x.id}`), `/oefening/${v}/lessen/a2/state-verbs.json`]) assert.ok([403, 404].includes((await b.pak(pad)).status), pad);
  assert.equal((await b.pagina(`/oefening/${v}/les.html?les=a2/state-verbs`)).naar, `/lesmateriaal/${slug(id)}`);
});

test('M1. Een losse les geeft alleen toegang tot die les, en leerlingmateriaal bevat nooit antwoorden', async () => {
  const b = hub.bezoeker(), id = van('grammar/a2/state-verbs'), v = versie(id), ander = versie(van('grammar/a2/the-or-nothing'));
  await b.koop('los', slug(id), 'los@voorbeeld.nl');
  const alles = await b.pak(zipVan(v)), leerling = await b.pak(zipVan(v, 'leerling')); assert.deepEqual([alles.status, leerling.status], [200, 200]);
  assert.ok(inZip(leerling.inhoud).length && !inZip(leerling.inhoud).some((n) => /answers|powerpoint|docent/i.test(n)), inZip(leerling.inhoud).join());
  const oefening = await b.pagina(`/oefening/${v}/lessen/a2/state-verbs.json`); assert.equal(oefening.status, 200);
  const lijst = JSON.parse((await b.pagina(`/oefening/${v}/lessen/overzicht.json`)).tekst).flatMap((n) => n.groepen.flatMap((g) => g.lessen.map((l) => l.id))); assert.deepEqual(lijst, ['state-verbs']);
  assert.equal((await b.pagina(`/oefening/${v}/lessen/a2/the-or-nothing.json`)).status, 404); assert.equal((await b.pak(zipVan(ander))).status, 403);
  assert.equal(D.rij("SELECT b.bedrag FROM winkel_bestellingen b JOIN winkel_kopers k ON k.id = b.koper_id WHERE k.email = 'los@voorbeeld.nl'").bedrag, 195);
});

test('M2. Een pakket geeft ook de losse lessen die erin zitten, in precies die versie. Een nieuwe versie verandert daar niets aan', async () => {
  const les = van('writing/b1-formeel'), oud = versie(les), pakket = await hub.maakConcept('Letter Week', { vaardigheden: ['Writing'] });
  const l = await ik.haal(`lespakketten/${pakket}`), gevonden = (await ik.haal('lespakketten-losse-lessen?zoek=formal+letters+b1')).rijen; assert.ok(gevonden.some((x) => x.id === oud));
  await ik.zet(`lespakketten/${pakket}`, { titel: l.titel, revisie: l.revisie, bestanden: l.bestanden.map((x) => x.id), pakket: { ...l.pakket, bevat: [oud] } }); await ik.handel('les-publiceren', { les: pakket });
  const b = hub.bezoeker(), pagina = await b.pagina(`/lesmateriaal/${slug(pakket)}`); assert.match(pagina.tekst, /Koop dit lespakket voor €\u00a03,95/); assert.match(pagina.tekst, /Formal Letters/);
  assert.equal((await b.pak(zipVan(oud))).status, 403); await b.koop('los', slug(pakket), 'pakket@voorbeeld.nl');
  assert.deepEqual([(await b.pak(zipVan(versie(pakket)))).status, (await b.pak(zipVan(oud))).status], [200, 200]);
  assert.ok(inZip((await b.pak(zipVan(versie(pakket)))).inhoud).some((n) => /Losse lessen\/Formal Letters/.test(n)), 'de losse les zit in de zip');
  // Wie alleen de losse les koopt, krijgt het pakket niet
  const klein = hub.bezoeker(); await klein.koop('los', slug(les), 'klein@voorbeeld.nl'); assert.deepEqual([(await klein.pak(zipVan(oud))).status, (await klein.pak(zipVan(versie(pakket)))).status], [200, 403]);
  // De bron verandert: er komt een nieuwe werkversie, en pas na publiceren een nieuwe versie voor bezoekers
  D.doe("UPDATE winkel_bronnen SET afdruk = 'oud' WHERE sleutel = 'writing/b1-formeel'"); assert.equal(lees('writing/b1-formeel').gedaan, 'veranderd'); assert.equal(versie(les), oud, 'online blijft de oude versie staan');
  require('../admin/bibliotheek').maakVersie(D.rij('SELECT * FROM bibliotheek WHERE id = ?', les), wie.id, 'Nieuwe versie'); const nieuw = versie(les); assert.notEqual(nieuw, oud);
  for (const mens of [b, klein]) assert.deepEqual([(await mens.pak(zipVan(oud))).status, (await mens.pak(zipVan(nieuw))).status], [200, 403]);
  assert.equal((await ik.haal(`lespakketten/${pakket}`)).bevat[0].nieuwer.id, nieuw, 'de eigenaar ziet dat er een nieuwere versie is');
});

test('M3. Een abonnement opent losse lessen en pakketten. Na het einde blijven aankopen staan', async () => {
  const b = hub.bezoeker(), mail = 'maand@voorbeeld.nl', los = versie(van('reading/usa/halloween/a2')), ander = versie(van('grammar/a2/the-or-nothing')), pakket = versie(D.rij("SELECT id FROM bibliotheek WHERE titel = 'Letter Week'").id);
  await b.koop('los', slug(van('reading/usa/halloween/a2')), mail); await b.koop('maand', null, mail);
  for (const v of [los, ander, pakket]) assert.equal((await b.pak(zipVan(v))).status, 200);
  // Opzeggen kan pas na een link uit de mail
  await b.doe('POST', '/api/winkel/link', { email: mail }); await b.doe('POST', '/api/winkel/open', { code: await hub.codeUit(mail), onthoud: true });
  await b.doe('POST', '/api/winkel/opzeggen', { id: D.rij('SELECT a.id FROM winkel_abonnementen a JOIN winkel_kopers k ON k.id = a.koper_id WHERE k.email = ?', mail).id });
  assert.equal((await b.pak(zipVan(ander))).status, 200, 'na het opzeggen loopt de betaalde maand gewoon door'); await ik.maak('winkel/test/klok', { dagen: 33 });
  assert.deepEqual([(await b.pak(zipVan(los))).status, (await b.pak(zipVan(ander))).status, (await b.pak(zipVan(pakket))).status], [200, 403, 403]);
});


// ==================== DE C1- EN C2-MAP ====================

// Maakt een verzonnen lesmap. "verander" mag de lijst aanpassen voordat hij wordt opgeslagen.
function maakMap(naam, verander = () => {}) {
  const map = path.join(plek, naam), lijst = [];
  for (const [id, l] of Object.entries(Startset.LESSEN)) {
    const files = {}; fs.mkdirSync(path.join(map, 'lessen', id), { recursive: true });
    for (const [voor, tekst] of [['student', 'questions'], ['teacher', 'answers']]) for (const [soort, inhoud] of [['docx', docx(`${id} ${tekst}`)], ['pdf', pdf(`${id} ${tekst}`)]]) { const pad = `lessen/${id}/${id}_${voor}.${soort}`; fs.writeFileSync(path.join(map, pad), inhoud); files[`${voor}_${soort}`] = pad; }
    lijst.push({ id, title: l.titel, level: l.erk, skill: l.vaardigheid, points: l.punten, files });
  }
  fs.writeFileSync(path.join(map, 'Start.html'), '<h1>Alles, ook de antwoorden</h1>'); verander(lijst, map);
  fs.writeFileSync(path.join(map, 'catalogus.json'), JSON.stringify({ lessons: lijst }));
  return map;
}

test('L1. De lesmap inlezen: zes lessen, 24 bestanden, als concept, en nooit dubbel', async () => {
  const map = maakMap('English-Hub-Startset'), k = Startset.kijk(map); assert.equal(k.goed, 6, JSON.stringify(k).slice(0, 600));
  Startset.lees(wie, map); const eerst = telling(), rijtjes = D.rijen("SELECT b.*, s.sleutel FROM winkel_bronnen s JOIN bibliotheek b ON b.id = s.les_id WHERE s.collectie = 'c1c2'");
  assert.deepEqual(rijtjes.map((r) => r.sleutel).sort(), Object.keys(Startset.LESSEN).map((id) => `c1c2/${id}`).sort()); assert.ok(rijtjes.every((r) => r.status === 'concept'));
  const werk = rijtjes.map((r) => JSON.parse(r.werk)); assert.equal(werk.reduce((n, w) => n + w.bestanden.length, 0), 24);
  for (const w of werk) { const voor = w.bestanden.map((id) => D.rij('SELECT doelgroep, naam FROM bestanden WHERE id = ?', id)); assert.deepEqual(voor.map((x) => x.doelgroep).sort(), ['docent', 'docent', 'leerling', 'leerling']); }
  Startset.lees(wie, map); assert.equal(telling(), eerst, 'de tweede keer verandert er niets');
  const b = hub.bezoeker(); assert.equal((await b.pagina('/c1-c2')).status, 404, 'zonder lessen online is er geen lege pagina'); assert.doesNotMatch((await b.pagina('/')).tekst, /href="\/c1-c2"/);
  assert.equal((await b.pagina('/Start.html')).status, 404); assert.equal((await b.pagina('/English-Hub-Startset/Start.html')).status, 404);
});

test('L2. Een map die niet klopt, wordt tegengehouden met een duidelijke reden', () => {
  const fout = (naam, verander, tekst) => { const k = Startset.kijk(maakMap(naam, verander)), l = k.rijen.find((x) => x.id === 'EH-C1-U01'); assert.ok(k.goed < 6, naam); assert.match(l.fout.join(' '), tekst, naam); };
  fout('weg', (l, map) => fs.rmSync(path.join(map, l[0].files.student_pdf)), /staat niet in de map/);
  fout('buiten', (l) => { l[0].files.teacher_pdf = '../../geheim.pdf'; }, /buiten de map/);
  fout('web', (l) => { l[0].files.teacher_pdf = 'https://voorbeeld.nl/a.pdf'; }, /buiten de map/);
  fout('gelijk', (l, map) => fs.copyFileSync(path.join(map, l[0].files.teacher_pdf), path.join(map, l[0].files.student_pdf)), /precies hetzelfde|hetzelfde/);
  fout('soort', (l, map) => { fs.writeFileSync(path.join(map, 'lessen/a_student.exe'), 'x'); l[0].files.student_pdf = 'lessen/a_student.exe'; }, /geen Word-bestand of pdf/);
  fout('kapot', (l, map) => fs.writeFileSync(path.join(map, l[0].files.student_docx), 'geen echte docx'), /Word|open|beschadigd/i);
  assert.throws(() => Startset.kijk(path.join(plek, 'bestaat-niet')), (f) => /catalogus\.json/.test(f.nl ?? f.message));
  assert.throws(() => Startset.kijk('relatief/pad'), (f) => /hele adres/.test(f.nl ?? f.message));
});

test('L3. Na jouw controle online: zoeken op CPE geeft de drie C2-lessen, Writing met C1 geeft één les, en elke les heeft een knop naar Grade Studio', async () => {
  const rijtjes = () => D.rijen("SELECT b.id, b.titel FROM winkel_bronnen s JOIN bibliotheek b ON b.id = s.les_id WHERE s.collectie = 'c1c2'"), b = hub.bezoeker();
  assert.equal((await ik.kijk('collectie-publiceren', { collectie: 'c1c2' })).kan, false, 'zonder controle gaat er niets online');
  for (const r of rijtjes()) { const l = await ik.haal(`lespakketten/${r.id}`), plaat = await hub.upload(`voorbeeld-${r.id}.png`, 'docent', png()); await ik.zet(`lespakketten/${r.id}`, { titel: l.titel, revisie: l.revisie, bestanden: l.bestanden.map((x) => x.id), pakket: { ...l.pakket, voorbeelden: [{ id: plaat.id, tekst: 'Bladzijde 1' }] } }); }
  await ik.handel('collectie-nakijken', { collectie: 'c1c2', door: 'Robin Proef', op: '2026-01-05', akkoord: true }); await ik.handel('collectie-publiceren', { collectie: 'c1c2' });
  const zoek = async (pad) => kaarten((await b.pagina(pad)).tekst).map((s) => C.opSlug(s).titel).sort();
  assert.deepEqual(await zoek('/lesmateriaal?zoek=CPE'), ['Can a city be too quiet?', 'The unsigned report', 'What the archive keeps']);
  assert.deepEqual(await zoek('/lesmateriaal?vaardigheid=Writing&erk=C1'), ['Who gets a say?']);
  assert.equal((await zoek('/c1-c2')).length, 6); assert.equal((await zoek('/c1-c2/c1-advanced')).length, 3); assert.equal((await zoek('/c1-c2/c2-proficiency')).length, 3);
  for (const [id, l] of Object.entries(Startset.LESSEN)) {
    const s = slug(van(`c1c2/${id}`)), { tekst } = await b.pagina(`/lesmateriaal/${s}`); assert.match(tekst, new RegExp(`href="/grade-studio\\?les=${s}"`), id);
    const cijfer = await b.pagina(`/grade-studio?les=${s}`); assert.equal(cijfer.status, 200); assert.match(cijfer.tekst, new RegExp(`data-max="${l.punten}"`), id);
  }
  assert.equal(new Set(rijtjes().map((r) => slug(r.id))).size, 6); assert.equal((await b.pagina('/grade-studio')).status, 200); assert.equal(b.koekjes.size, 0, 'Grade Studio werkt zonder account en zonder cookie');
  // Alles in één keer terug, en weer online
  await ik.handel('collectie-terugtrekken', { collectie: 'c1c2' }); assert.equal((await b.pagina('/c1-c2')).status, 404);
  const { historie } = await ik.haal('winkel/collectie'); await ik.handel('collectie-herstellen', { nr: historie.find((h) => h.terug).nr }); assert.equal((await zoek('/c1-c2')).length, 6);
});


// ==================== HET BEHEER ====================

test('De controlelijst: aantallen uit de database, filters en een csv die Excel goed opent', async () => {
  const o = await ik.haal('winkel/collectie'), g = o.collecties.find((c) => c.sleutel === 'grammar'); assert.deepEqual([g.verwacht, g.gevonden, g.ingelezen], [301, 301, 3]);
  const nieuw = await ik.haal('winkel/collectie/lijst?punt=nieuw'); assert.equal(nieuw.totaal, 354 - KEUZE.length);
  const csv = await ik.vraag('GET', '/api/beheer/winkel/collectie/csv'); assert.equal(csv.status, 200); assert.match(csv.koppen.get('content-type'), /text\/csv; ?charset=utf-8/i);
  const red = await hub.maakMedewerker('redactie', 'redacteur', []); assert.equal((await red.probeer.GET('winkel/collectie')).status, 404);
});

test('Drie prijzen: een losse les, een pakket en een maand veranderen los van elkaar', async () => {
  const b = hub.bezoeker(), les = `/lesmateriaal/${slug(van('grammar/a2/the-or-nothing'))}`, pakket = `/lesmateriaal/${slug(D.rij("SELECT id FROM bibliotheek WHERE titel = 'Letter Week'").id)}`, vandaag = new Date(Instel.tijd()).toISOString().slice(0, 10);
  assert.deepEqual([Instel.prijs('les'), Instel.prijs('los'), Instel.prijs('maand')], [195, 395, 995]);
  await ik.handel('winkel-prijs', { soort: 'les', bedrag: '2,25', vanaf: vandaag });
  assert.match((await b.pagina(les)).tekst, /Koop dit docentpakket voor €\u00a02,25/); assert.match((await b.pagina(pakket)).tekst, /Koop dit lespakket voor €\u00a03,95/);
  await ik.handel('collectie-prijs', { collectie: 'grammar', prijs: '1,50' }); assert.match((await b.pagina(les)).tekst, /Koop dit docentpakket voor €\u00a01,50/);
  const { historie } = await ik.haal('winkel/collectie'); await ik.handel('collectie-herstellen', { nr: historie.find((h) => h.terug).nr }); assert.match((await b.pagina(les)).tekst, /Koop dit docentpakket voor €\u00a02,25/);
  // Een nieuwe losse les en een nieuw pakket maak je allebei zelf
  const { id } = await ik.maak('lespakketten', { titel: 'Loose One', soort: 'les' }); assert.equal((await ik.haal(`lespakketten/${id}`)).pakket.soort, 'les');
  assert.equal((await ik.probeer.POST('lespakketten', { titel: 'Loose Two', soort: 'gek' })).status, 400);
});
