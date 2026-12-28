'use strict';

// Spreekopdrachten: de lesmap inlezen, de kaarten op het scherm, en wie welk deel mag openen.
// De zes opdrachten in deze test zijn verzonnen, met dezelfde bestanden als de echte lesmap.
// In alles wat alleen voor de docent is, staat het woord GEHEIM. Op elke kaart staat een eigen woord. Zo zien we meteen of er iets lekt.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, pdf, docx, inZip } = require('./winkel-omgeving');
const Knip = require('../winkel/pdfknip');

let hub, ik, D, C, S, Spreek, Bestanden, Keuring, wie, plek, map;
const COLLECTIE = 'english-hub-speaking-proef', TITEL = 'Speaking A2 • Proefklas';
const LES = [
  { woord: 'zwembad', titel: 'Kaartjes voor het zwembad', vorm: 'Gesprek', begint: 'A', thema: 'Vrije tijd', soort: 'tabel' },
  { woord: 'huisdier', titel: 'Mijn lievelingsdier', vorm: 'Kort vertellen', begint: 'B', thema: 'Dieren' },
  { woord: 'taart', titel: 'De verkeerde taart', vorm: 'Gesprek', begint: 'A', thema: 'Winkelen', gratis: true },
  { woord: 'vlag', titel: 'Teken de vlag', vorm: 'Kort vertellen', begint: 'A', thema: 'Tekenen', soort: 'logo' },
  { woord: 'hostel', titel: 'Een kamer in het hostel', vorm: 'Gesprek', begint: 'B', thema: 'Reizen' },
  { woord: 'letters', titel: 'De geheime letters', vorm: 'Gesprek', begint: 'A', thema: 'Spel', soort: 'spel', gratis: true },
].map((l, n) => ({ ...l, nr: `0${n + 1}`, id: `eh-proef-spreken-0${n + 1}` }));
const [ZWEMBAD, HUISDIER, TAART, VLAG, HOSTEL, LETTERS] = LES;
const GEHEIM = /GEHEIM/, KAART_A = /kaart-a-woord/, KAART_B = /kaart-b-woord/;

// ---------- Een verzonnen lesmap ----------

// Dezelfde pdf, maar dan ingepakt in gewone letters (ASCII85). Zo komen de kaarten uit het programma waarmee de echte map is gemaakt.
function letters85(inhoud) {
  let uit = '';
  for (let n = 0; n < inhoud.length; n += 4) { const stuk = inhoud.subarray(n, n + 4), vol = Buffer.alloc(4); stuk.copy(vol); let x = vol.readUInt32BE(0), w = ''; for (let k = 0; k < 5; k++) { w = String.fromCharCode(33 + (x % 85)) + w; x = Math.floor(x / 85); } uit += stuk.length === 4 && w === '!!!!!' ? 'z' : w.slice(0, stuk.length + 1); }
  return `${uit}~>`;
}
function ingepakt(tekst, logo = '') {
  const inhoud = letters85(zlib.deflateSync(Buffer.from(`${logo}BT /F1 12 Tf 40 760 Td (${tekst.replace(/[()\\]/g, ' ')}) Tj ET`, 'latin1')));
  const delen = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Filter [ /ASCII85Decode /FlateDecode ] /Length ${inhoud.length} >>\nstream\n${inhoud}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let uit = '%PDF-1.4\n';
  const plekken = delen.map((d, i) => { const p = uit.length; uit += `${i + 1} 0 obj\n${d}\nendobj\n`; return p; }), begin = uit.length;
  return Buffer.from(`${uit}xref\n0 6\n0000000000 65535 f \n${plekken.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${begin}\n%%EOF\n`, 'latin1');
}
const LEEG = [[null, null, null], [null, null, null], [null, null, null]];
function rol(l, letter) {
  const a = letter === 'A', eigen = `${l.woord} kaart-${letter.toLowerCase()}-woord`;
  const r = { rol: letter, rolnaam: `${a ? 'Klant' : 'Medewerker'} bij ${l.woord}`, informatie: [`Naam • ${eigen}`, `Je weet alles over ${eigen}`], stappen: [`Begroet de ander over ${eigen}.`, `Vraag iets over ${eigen}.`, `Sluit af met ${eigen}.`], taalsteun: ['Good morning!', 'Can I ask you something?', 'How much is it?', 'Thank you, bye!'], woordenhulp: [{ nl: 'vragen', en: 'to ask' }, { nl: 'betalen', en: 'to pay' }] };
  if (l.soort === 'tabel') { r.informatie = []; r.tabel = a ? { kolommen: ['Tijd', 'Zaal'], rijen: [['10.15', 'kaart-a-woord noord'], ['11.45', 'zuid']] } : { kolommen: ['Tijd', 'Prijs'], rijen: [['10.15', 'kaart-b-woord £4'], ['11.45', '£6']] }; }
  if (l.soort === 'logo') r.logo = { voorbeeld: a ? [['cirkel', null, null], [null, 'driehoek', null], [null, null, 'vierkant']] : [[null, null, 'vierkant'], [null, 'cirkel', null], ['driehoek', null, null]], leegTekenrooster: LEEG, tekstalternatief: `Vlag met kaart-${letter.toLowerCase()}-woord.` };
  // A vindt DOG op het eigen veld, B vindt HAT
  if (l.soort === 'spel') r.spel = { letterveld: a ? [['O', 'X', 'G'], ['D', 'Q', 'Z'], ['•', 'W', 'V']] : [['A', 'J', 'T'], ['H', 'M', 'N'], ['•', 'P', 'R']], start: 'Stip linksonder', routeVoorDeAnder: '1 ↑   1 ↑   2 →', uitlegPijlen: 'Eén vakje omhoog, nog één omhoog, twee naar rechts.', aantalLegeAntwoordvakjes: 3 };
  return r;
}
function maakMap(doel, verander = {}, lessen = LES) {
  for (const m of ['lessen', 'print', 'rollen', 'bundel']) fs.mkdirSync(path.join(doel, 'prive', m), { recursive: true });
  const schrijf = (pad, inhoud) => { fs.writeFileSync(path.join(doel, pad), inhoud); return pad; }, index = [], lijst = [];
  for (const [n, l] of lessen.entries()) {
    const x = { id: l.id, nummer: l.nr, titel: l.titel, situatie: `Jullie praten samen. Situatie ${l.woord}.`, startvolgorde: `${l.begint} begint`, succescriterium: 'We weten allebei wat de ander wil.', afspraak: 'Spreek Engels. Houd je kaart voor jezelf.', hulpvraag: 'Can you say that again, please?', rollen: { A: rol(l, 'A'), B: rol(l, 'B') }, docent: { werkvorm: `GEHEIM aanpak ${l.woord}`, basis: `GEHEIM hulp ${l.woord}`, controle: `GEHEIM controle ${l.woord}`, ronde2: `GEHEIM ronde ${l.woord}`, kader: `GEHEIM extra ${l.woord}`, bladzijdeHandleiding: Number(l.nr) } };
    const op = (r) => [x.titel, x.situatie, r.rolnaam, ...r.informatie, ...r.stappen, ...(r.tabel ? r.tabel.rijen.flat() : [])].join(' | ');
    const les = { id: l.id, nummer: l.nr, slug: `proef-${l.nr}`, titel: l.titel, vaardigheid: 'Speaking', erk: 'A2', leerjaar: 3, schoolsoort: 'vmbo', leerwegen: ['basis', 'kader'], thema: l.thema, leerdoel: `Iets vragen over ${l.woord}`, omschrijving: `Twee leerlingen praten in het Engels met elkaar over ${l.woord}.`, werkvorm: l.vorm, groepsgrootte: 2, begint: l.begint, richttijdMinuten: 12, spreekbeurtSecondenPerLeerling: l.vorm === 'Gesprek' ? null : 30, toegangBijEersteImport: l.gratis ? 'gratis' : 'betaald' };
    const plekken = { id: l.id, nummer: l.nr, inhoud: `prive/lessen/${l.nr}.json`, printblad: `prive/print/${l.nr}.pdf`, rolA: `prive/rollen/${l.nr}-A.pdf`, rolB: `prive/rollen/${l.nr}-B.pdf` }, vel = { print: `${op(x.rollen.A)} | ${op(x.rollen.B)}`, A: op(x.rollen.A), B: op(x.rollen.B) };
    verander.inhoud?.(x, n); verander.vel?.(vel, n, x);
    schrijf(`prive/lessen/${l.nr}.json`, JSON.stringify(x)); schrijf(`prive/print/${l.nr}.pdf`, ingepakt(vel.print)); schrijf(`prive/rollen/${l.nr}-A.pdf`, ingepakt(vel.A)); schrijf(`prive/rollen/${l.nr}-B.pdf`, ingepakt(vel.B));
    verander.les?.(les, n); verander.index?.(plekken, n); lijst.push(les); index.push(plekken);
  }
  const bundel = { spreekkaarten: schrijf('prive/bundel/Kaarten.pdf', pdf('GEHEIM alle kaarten')), bewerkbareSpreekkaarten: schrijf('prive/bundel/Kaarten.docx', docx('GEHEIM alle kaarten')), docentenhandleiding: schrijf('prive/bundel/Handleiding.pdf', pdf('GEHEIM handleiding')) };
  // De lijst staat expres andersom. Op de website is de volgorde toch 1 tot en met 6.
  fs.writeFileSync(path.join(doel, 'catalogus.json'), JSON.stringify({ versie: 1, collectieId: COLLECTIE, titel: TITEL, lessen: lijst.reverse() })); fs.writeFileSync(path.join(doel, 'prive', 'index.json'), JSON.stringify({ versie: 1, collectieId: COLLECTIE, bundel, lessen: index }));
  return doel;
}

const lesId = (l) => D.rij('SELECT les_id FROM winkel_bronnen WHERE sleutel = ?', `speaking/${l.id}`)?.les_id ?? null, pakketId = () => D.rij("SELECT les_id FROM winkel_bronnen WHERE collectie = 'speaking-bundel'")?.les_id ?? null;
const werkVan = (id) => JSON.parse(D.rij('SELECT werk FROM bibliotheek WHERE id = ?', id).werk), bestandVan = (l, wat) => { const w = werkVan(lesId(l)); return w.bestanden.find((id) => w.pakket.rollen[id] === wat); };
const item = (l) => C.opId(lesId(l)), slug = (l) => item(l).slug, pakket = () => C.opId(pakketId());
const TABELLEN = ['bibliotheek', 'bibliotheekversies', 'bestanden', 'winkel_bronnen', 'winkel_aanbod', 'winkel_bestandstoegang'], telling = () => TABELLEN.map((t) => D.rij(`SELECT COUNT(*) AS n FROM ${t}`).n).join();
const hoofd = (tekst) => tekst.split('<main')[1].split('</main>')[0], kaarten = (tekst) => [...hoofd(tekst).matchAll(/<h2[^>]*><a href="\/lesmateriaal\/([^"?]+)/g)].map((m) => m[1]);
const metKop = (mens, pad, koppen = {}, method = 'GET') => fetch(hub.adres + pad, { method, redirect: 'manual', headers: { cookie: [...mens.koekjes].map(([n, w]) => `${n}=${w}`).join('; '), ...koppen } }).then(async (a) => ({ status: a.status, koppen: a.headers, naar: a.headers.get('location'), inhoud: Buffer.from(await a.arrayBuffer()) }));
const DELEN = ['print.pdf', 'rol-a', 'rol-b', 'rol-a.pdf', 'rol-b.pdf', 'docent'], open = async (mens, l) => { const uit = []; for (const d of DELEN) uit.push((await mens.pak(`/spreekles/${slug(l)}/${d}`)).status === 200 ? d : null); return uit.filter(Boolean); };
const tekstVan = (inhoud) => { const p = Knip.open(inhoud), l = new Map(); return p.paginas.map((x) => Knip.tekstVan(p, x, l)).join(' '); };

// De eigenaar bevestigt de rechten en de controle, en kan meteen iets aan de teksten veranderen
const bevestig = async (id, anders = {}, titel = null) => { const nu = await ik.haal(`lespakketten/${id}`); await ik.zet(`lespakketten/${id}`, { titel: titel ?? nu.titel, revisie: nu.revisie, bestanden: nu.bestanden.map((b) => b.id), pakket: { ...nu.pakket, ...anders, rechten: { maker: 'English Hub', bron: 'Verzonnen voor de test.', akkoord: true }, nagekeken: { op: '2026-01-05', door: 'Robin Proef' } } }); };

before(async () => {
  hub = await start(); ({ ik } = hub);
  D = require('../database'); C = require('../winkel/catalogus'); S = require('../winkel/spreek'); Spreek = require('../winkel/spreeklessen'); Bestanden = require('../admin/bestanden'); Keuring = require('../winkel/keuring');
  const Rechten = require('../admin/rechten'), [baas] = Rechten.eigenaren(); wie = { id: baas, beheer: Rechten.laad({ id: baas }) };
  plek = fs.mkdtempSync(path.join(os.tmpdir(), 'eh-spreek-')); map = maakMap(path.join(plek, 'goed'));
});
after(async () => { await hub.sluit(); fs.rmSync(plek, { recursive: true, force: true }); });

// ==================== INLEZEN ====================

test('S1. Eerst kijken: elke opdracht wordt gecontroleerd en er verandert niets', async () => {
  const eerst = telling(), k = await ik.maak('winkel/spreeklessen/kijk', { map });
  assert.deepEqual(k.rijen.map((r) => [r.nummer, r.titel, r.stand, r.vorm, r.start, r.bestanden, r.voor]), LES.map((l) => [l.nr, l.titel, 'nieuw', l.vorm, l.gratis ? 'gratis' : 'betaald', 4, 'A2, vmbo, basis/kader, klas 3']));
  assert.deepEqual([k.goed, k.bundel.stand, k.bundel.bestanden, k.wees, telling()], [6, 'nieuw', 3, [], eerst]);
  assert.equal((await ik.maak('winkel/spreeklessen/kijk', { map: path.join(map, 'catalogus.json') })).goed, 6, 'je mag ook het bestand catalogus.json aanwijzen');
  for (const fout of ['', 'lessen', path.join(plek, 'bestaat-niet'), path.join(__dirname, '..')]) assert.equal((await ik.probeer.POST('winkel/spreeklessen/kijk', { map: fout })).status, 400, fout);
  // Alleen de beheerder kan dit
  for (const pad of ['winkel/spreeklessen/kijk', 'winkel/spreeklessen']) assert.ok([401, 403, 404].includes((await hub.bezoeker().vraag('POST', `/api/beheer/${pad}`, { map })).status), pad);
  assert.equal(telling(), eerst);
});

test('S2. Een map met fouten: je ziet wat er mis is, en die opdracht komt er niet in', () => {
  const geteld = telling(), eerste = (doe) => (x, n, y) => { if (n === 0) doe(x, y); }, spel = (doe) => (x, n) => { if (n === 5) doe(x); };
  const stuk = (naam, verander, tekst, n = 0) => { const r = Spreek.kijk(maakMap(path.join(plek, naam), verander)).rijen[n]; assert.equal(r.stand, 'fout', naam); assert.ok(r.fout.some((f) => tekst.test(f)), `${naam}: ${r.fout.join(' | ')}`); };
  stuk('buiten', { index: eerste((x) => { x.rolA = '../goed/prive/rollen/01-A.pdf'; }) }, /verwijzing die niet klopt/);
  stuk('plek', { index: eerste((x) => { x.printblad = 'prive/bundel/Handleiding.pdf'; }) }, /verwijzing die niet klopt/);
  stuk('weg', { index: eerste((x) => { x.rolB = 'prive/rollen/99-B.pdf'; }) }, /staat niet in de map/);
  stuk('zelfde', { index: eerste((x) => { x.rolB = 'prive/rollen/02-B.pdf'; }) }, /ook bij een andere opdracht/);
  stuk('nummer', { index: eerste((x) => { x.nummer = '09'; }) }, /het nummer is anders/);
  stuk('leeg', { les: eerste((l) => { l.leerdoel = ' '; }) }, /leerdoel of de omschrijving ontbreekt/);
  stuk('toegang', { les: eerste((l) => { l.toegangBijEersteImport = 'open'; }) }, /gratis of betaald/);
  stuk('ander', { inhoud: eerste((x) => { x.id = LES[1].id; }) }, /hoort bij een andere opdracht/);
  stuk('stap', { inhoud: eerste((x) => { x.rollen.A.stappen.pop(); }) }, /precies drie stappen/);
  stuk('zin', { inhoud: eerste((x) => { x.rollen.B.taalsteun.push('One more.'); }) }, /precies vier Engelse zinnen/);
  stuk('lek', { inhoud: eerste((x) => { x.rollen.A.controle = 'het antwoord'; }) }, /niet op een leerlingkaart hoort/);
  stuk('docent', { inhoud: eerste((x) => { delete x.docent.ronde2; }) }, /docentaanwijzingen zijn niet compleet/);
  stuk('tabel', { inhoud: eerste((x) => { x.rollen.A.tabel.rijen[0].pop(); }) }, /de tabel klopt niet/);
  stuk('route', { inhoud: spel((x) => { x.rollen.A.spel.routeVoorDeAnder = '3 ↑   1 ↑   2 →'; }) }, /route past niet/, 5);
  // Staat er op een pdf iets van de ander, iets voor de docent, of een andere opdracht? Dan blijft hij buiten.
  stuk('pdf-ander', { vel: eerste((v) => { [v.A, v.B] = [v.B, v.A]; }) }, /niet de goede rol|informatie van de andere rol/);
  stuk('pdf-mee', { vel: (v, n) => { if (n === 1) v.A += ` | ${v.B}`; } }, /ook informatie van de andere rol/, 1);
  stuk('pdf-docent', { vel: eerste((v, x) => { v.print += ` | ${x.docent.controle}`; }) }, /aanwijzingen voor de docent/);
  stuk('pdf-titel', { vel: eerste((v) => { v.print = v.print.replaceAll('Kaartjes voor het zwembad', 'Iets anders'); }) }, /titel van een andere opdracht/);
  fs.writeFileSync(path.join(plek, 'leeg', 'catalogus.json'), '{"versie":1,"collectieId":"iets-anders","lessen":[{}]}'); assert.throws(() => Spreek.kijk(path.join(plek, 'leeg')), (f) => /geen lesmap met spreekopdrachten/.test(f.nl));
  assert.equal(telling(), geteld);
  assert.deepEqual([Spreek.volgRoute('1 ↑   1 ↑   2 →', rol(LETTERS, 'B').spel.letterveld), Spreek.volgRoute('1 ↑   1 ↑   2 →', rol(LETTERS, 'A').spel.letterveld), Spreek.volgRoute('1 ↓', rol(LETTERS, 'A').spel.letterveld)], [['H', 'A', 'T'], ['D', 'O', 'G'], null]);
});

test('S3. Een concept lekt nergens. De eigenaar ziet alles in de voorvertoning', async () => {
  // Eerst zonder "online": zo gaat het op een echte server altijd
  const een = [ZWEMBAD, LETTERS], losse = maakMap(path.join(plek, 'concept'), {}, een), uit = await ik.maak('winkel/spreeklessen', { map: losse });
  assert.deepEqual([uit.nieuw.length, uit.fouten.length, uit.online, uit.bundel.erbij], [2, 0, false, 0]); assert.deepEqual(uit.nieuw.flatMap((x) => x.let_op), []); assert.match(uit.bundel.let_op.join(), /nog niet in het pakket/);
  for (const l of een) assert.deepEqual([D.rij('SELECT status, versie_id FROM bibliotheek WHERE id = ?', lesId(l)).status, C.opId(lesId(l)) ?? null], ['concept', null]);
  const b = hub.bezoeker(), [l] = een, id = lesId(l), namen = werkVan(id).bestanden;
  for (const pad of ['/', '/lesmateriaal', '/lesmateriaal?vaardigheid=Speaking', '/lesmateriaal?zoek=zwembad', '/gratis', '/prijzen', '/sitemap.xml']) { const { tekst } = await b.pagina(pad); assert.ok(!/GEHEIM|Kaartjes voor|kaart-[ab]-woord|eh-proef/.test(tekst), pad); assert.ok(!tekst.includes(id), pad); }
  const dicht = [...DELEN.flatMap((d) => [`/spreekles/kaartjes-voor-het-zwembad-a2/${d}`, `/spreekles/${id}/${d}`, `/voorvertoning/${id}/spreekles/${d}`]), `/voorvertoning/${id}`, `/voorvertoning/${lesId(LETTERS)}/spreekles/rol-a`, ...namen.flatMap((x) => [`/api/beheer/bestanden/${x}/download`, `/download/${id}/${x}`, `/voorbeeld/${x}`]), `/api/beheer/lespakketten/${id}`];
  for (const pad of dicht) for (const method of ['GET', 'HEAD']) { const a = await metKop(b, pad, {}, method); assert.ok([302, 303, 401, 403, 404].includes(a.status), `${method} ${pad}: ${a.status}`); assert.ok(!/GEHEIM|kaart-[ab]-woord/.test(a.inhoud.toString('latin1')), pad); }
  for (const d of DELEN) { const a = await metKop(ik, `/voorvertoning/${id}/spreekles/${d}`); assert.equal(a.status, 200, d); assert.match(a.koppen.get('cache-control'), /no-store/); }
  assert.match((await metKop(ik, `/voorvertoning/${id}/spreekles/docent`)).inhoud.toString('utf8'), /GEHEIM controle zwembad/);
  // Publiceren kan alleen als jij de rechten en de controle bevestigt. Voorbeeldplaatjes zijn niet nodig: daar zou je een betaalde kaart op kunnen lezen.
  await assert.rejects(ik.handel('les-publiceren', { les: id }));
  for (const x of een) { await bevestig(lesId(x)); await ik.handel('les-publiceren', { les: lesId(x) }); }
  assert.ok(werkVan(id).pakket.spreek, 'de kaarten blijven bij de opdracht als je de teksten bewaart');
  assert.deepEqual([await open(b, ZWEMBAD), await open(b, LETTERS)], [[], DELEN.slice(0, 5)], 'gratis of betaald is meteen goed, vanaf de eerste seconde');
});

test('S4. De hele map inlezen, en dan nog een keer: precies zes opdrachten en één pakket', () => {
  const een = Spreek.lees(wie, map, { online: true }); assert.deepEqual([een.nieuw.length, een.zelfde.length, een.fouten.length, een.conflicten.length], [4, 2, 0, 0]); assert.equal(een.bundel.erbij, 6, 'nu alles online staat, gaan alle zes de opdrachten het pakket in');
  const eerst = telling(), twee = Spreek.lees(wie, map, { online: true }), drie = Spreek.lees(wie, map); assert.deepEqual([twee.zelfde.length, twee.nieuw.length, twee.veranderd.length, twee.bundel.stand, twee.bundel.erbij, drie.zelfde.length], [6, 0, 0, 'zelfde', 0, 6]); assert.equal(telling(), eerst);
  assert.equal(D.rij("SELECT COUNT(*) AS n FROM winkel_bronnen WHERE collectie = 'speaking'").n, 6); assert.equal(werkVan(pakketId()).pakket.bevat.length, 6);
  for (const l of LES) {
    const { p, bestanden } = item(l), x = JSON.parse(fs.readFileSync(path.join(map, `prive/lessen/${l.nr}.json`))), a = JSON.parse(Bestanden.lees(p.spreek.a)), b = JSON.parse(Bestanden.lees(p.spreek.b)), d = JSON.parse(Bestanden.lees(p.spreek.docent));
    assert.deepEqual([p.erk, p.vaardigheden, p.schoolsoorten, p.leerjaren, p.duur, p.werkvormen, p.spreek.nummer, p.spreek.begint], [['A2'], ['Speaking'], ['vmbo-bb', 'vmbo-kb'], [3], 12, ['Tweetallen', l.vorm], Number(l.nr), l.begint]); assert.equal(p.fasen.reduce((n, f) => n + f.min, 0), 12); assert.equal(p.punten, null);
    // De teksten zijn precies die uit de bron, en ze staan in drie losse bestanden
    assert.deepEqual([a.rol, b.rol], [x.rollen.A, x.rollen.B]); assert.deepEqual(d, { id: x.id, nummer: x.nummer, titel: x.titel, werkvorm: x.docent.werkvorm, basis: x.docent.basis, controle: x.docent.controle, ronde2: x.docent.ronde2, kader: x.docent.kader });
    assert.ok(!GEHEIM.test(JSON.stringify(a)) && !GEHEIM.test(JSON.stringify(b)) && !KAART_B.test(JSON.stringify(a)) && !KAART_A.test(JSON.stringify(b)));
    // Elke pdf is precies het bestand uit de map
    for (const [r, pad] of [['werkblad-pdf', `print/${l.nr}.pdf`], ['rol-a', `rollen/${l.nr}-A.pdf`], ['rol-b', `rollen/${l.nr}-B.pdf`]]) assert.ok(Bestanden.lees(bestanden.find((y) => y.rol === r).afdruk).equals(fs.readFileSync(path.join(map, 'prive', pad))), r);
    assert.deepEqual(Object.fromEntries(bestanden.map((y) => [y.rol, y.toegang])), l.gratis ? { 'werkblad-pdf': 'gratis', 'rol-a': 'gratis', 'rol-b': 'gratis' } : { 'werkblad-pdf': 'los', 'rol-a': 'los', 'rol-b': 'los' });
  }
  assert.ok(!JSON.stringify(D.rijen('SELECT werk FROM bibliotheek')).includes(plek.replaceAll('\\', '\\\\').replaceAll('\\', '\\\\')) && !JSON.stringify(D.rijen('SELECT * FROM winkel_bronnen')).includes('eh-spreek-'), 'er staat geen adres van deze computer in de database');
});

test('S5. Het pakket staat pas online als jij het publiceert. De bestanden ervan zijn nooit gratis', async () => {
  const id = pakketId(); assert.equal(C.opId(id) ?? null, null);
  await bevestig(id); await ik.handel('les-publiceren', { les: id });
  assert.deepEqual(pakket().bestanden.map((b) => [b.rol, b.toegang]).sort(), [['handleiding', 'los'], ['werkblad-docx', 'los'], ['werkblad-pdf', 'los']]); assert.equal(C.bevat(pakket()).length, 6); assert.deepEqual(C.bevat(pakket()).map((x) => x.p.spreek.nummer), [1, 2, 3, 4, 5, 6]);
  const { tekst } = await hub.bezoeker().pagina(`/lesmateriaal/${pakket().slug}`); assert.match(tekst, /6 opdrachten in dit pakket/); assert.match(tekst, /4 gesprekken en 2 opdrachten/); assert.ok(!/GEHEIM|kaart-[ab]-woord/.test(tekst));
});

// ==================== ZOEKEN EN KIEZEN ====================

test('S6. Speaking is een gewone vaardigheid, met een teller, een vaste volgorde en de keuze Gesprek of Kort vertellen', async () => {
  const b = hub.bezoeker(), lijst = async (vraag) => (await b.pagina(`/lesmateriaal?${new URLSearchParams(vraag)}`)).tekst, alles = await lijst({ vaardigheid: 'Speaking' }), nrs = (tekst) => kaarten(tekst).map((s) => C.opSlug(s).p.spreek?.nummer ?? s);
  assert.deepEqual(nrs(alles), [1, 2, 3, 4, 5, 6], 'het pakket telt niet mee als opdracht'); assert.match(alles, /<span lang="en">Speaking<\/span> <span class="waantal">6<\/span>/); assert.match(alles, new RegExp(`Ook in dit lespakket: <a href="/lesmateriaal/${pakket().slug}"`));
  const vormen = Object.fromEntries([...alles.match(/<nav class="wvormen"[\s\S]*?<\/nav>/)[0].matchAll(/>([A-Z][a-z ]+) <span class="waantal">(\d+)/g)].map((m) => [m[1], Number(m[2])]));
  const gesprek = await lijst({ vaardigheid: 'Speaking', werkvorm: 'Gesprek' }), kort = await lijst({ vaardigheid: 'Speaking', werkvorm: 'Kort vertellen' });
  assert.deepEqual([nrs(gesprek), nrs(kort)], [[1, 3, 5, 6], [2, 4]]); assert.deepEqual(vormen, { Alles: 6, Gesprek: 4, 'Kort vertellen': 2 });
  // Eén knop per opdracht, het nummer, het leerdoel, en gratis of betaald
  const rij = (tekst, l) => tekst.split('<li class="wrij">').find((x) => x.includes(`/lesmateriaal/${slug(l)}"`)); assert.match(rij(alles, ZWEMBAD), /Betaald/); assert.match(rij(alles, TAART), /wlabel gratis">Gratis/); assert.match(rij(alles, ZWEMBAD), /Iets vragen over zwembad/); assert.match(rij(alles, ZWEMBAD), /Bekijk opdracht/); assert.match(rij(alles, ZWEMBAD), /Ongeveer 12 minuten/); assert.match(rij(alles, ZWEMBAD), /Vrije tijd/); assert.ok(!/<img/.test(rij(alles, ZWEMBAD)));
  // Zoeken op titel, thema en leerdoel, met de gewone filters erbij
  for (const [woord, l] of [['hostel', HOSTEL], ['dieren', HUISDIER], ['vragen over taart', TAART]]) assert.ok(kaarten(await lijst({ zoek: woord, vaardigheid: 'Speaking' })).includes(slug(l)), woord);
  assert.deepEqual(nrs(await lijst({ vaardigheid: 'Speaking', toegang: 'gratis' })), [3, 6]); assert.equal(nrs(await lijst({ vaardigheid: 'Speaking', erk: 'B1' })).length, 0); assert.equal(nrs(await lijst({ vaardigheid: 'Speaking', erk: 'A2', schoolsoort: 'vmbo-kb', leerjaar: '3' })).length, 6);
  const leeg = await lijst({ vaardigheid: 'Speaking', zoek: 'zxqwvb' }); assert.match(leeg, /Wis alle filters|Geen lesmateriaal/); assert.equal(kaarten(leeg).length, 0);
  // Ga je naar een ander tabblad, dan gaat de keuze Gesprek niet mee. De tab zelf bewaart je zoekwoord.
  const tabs = gesprek.match(/<nav class="wtabs"[\s\S]*?<\/nav>/)[0]; assert.ok(![...tabs.matchAll(/href="([^"]+)"/g)].some(([, x]) => /Gesprek/.test(x) && !/Speaking/.test(x)));
  assert.match(await lijst({ zoek: 'hostel' }), /vaardigheid=Speaking[^"]*zoek=hostel|zoek=hostel[^"]*vaardigheid=Speaking/);
});

// ==================== WIE MAG WAT? ====================

test('S7. Een bezoeker zonder account: gratis opdrachten helemaal, betaalde opdrachten nergens', async () => {
  const b = hub.bezoeker();
  for (const l of LES) assert.deepEqual(await open(b, l), l.gratis ? DELEN.slice(0, 5) : [], l.titel); assert.equal(b.koekjes.size, 0, 'er komt geen cookie bij');
  const gratis = (await b.pagina(`/lesmateriaal/${slug(TAART)}`)).tekst; assert.match(gratis, /Print voor twee/); assert.match(gratis, /Print één exemplaar per tweetal, enkelzijdig\. Knip op de stippellijn\./); assert.match(gratis, /Situatie taart/); assert.match(gratis, new RegExp(`/spreekles/${slug(TAART)}/rol-a"`)); assert.ok(!gratis.includes(`/spreekles/${slug(TAART)}/docent"`)); assert.ok(!/GEHEIM|kaart-[ab]-woord/.test(gratis)); assert.match(gratis, /Al betaald\?/);
  const dicht = (await b.pagina(`/lesmateriaal/${slug(ZWEMBAD)}`)).tekst; assert.match(dicht, /Iets vragen over zwembad/); assert.match(dicht, /Rol A begint/); assert.ok(!/GEHEIM|kaart-[ab]-woord|Situatie zwembad|\/spreekles\//.test(dicht), 'geen inhoud en geen knop die niet werkt'); assert.match(dicht, /Koop/); assert.match(dicht, /Al betaald\?/);
  const print = await b.pak(`/spreekles/${slug(TAART)}/print.pdf`); assert.equal(print.koppen.get('content-type'), 'application/pdf'); assert.match(tekstVan(print.inhoud), /De verkeerde taart/); const rolA = await b.pak(`/spreekles/${slug(TAART)}/rol-a.pdf`); assert.match(tekstVan(rolA.inhoud), KAART_A); assert.doesNotMatch(tekstVan(rolA.inhoud), KAART_B);
  // Elke andere weg naar een betaalde opdracht of naar het docentdeel is ook dicht
  const v = item(ZWEMBAD).versie, bundel = pakket(), wegen = [...DELEN.flatMap((d) => [`/spreekles/${v}/${d}`, `/spreekles/${ZWEMBAD.id}/${d}`]), ...item(ZWEMBAD).bestanden.flatMap((x) => [`/download/${v}/${x.id}`, `/download/werk/${x.id}`, `/api/bibliotheek/bestanden/${x.id}`, `/api/beheer/bestanden/${x.id}/download`, `/voorbeeld/${x.id}`, `/werkblad/${slug(ZWEMBAD)}/${x.id}.pdf`]), `/download/${v}/pakket.zip`, `/download/${v}/leerling.zip`, `/werkblad/${slug(ZWEMBAD)}.pdf`, ...bundel.bestanden.map((x) => `/download/${bundel.versie}/${x.id}`), `/download/${bundel.versie}/pakket.zip`, `/werkblad/${bundel.slug}.pdf`, `/spreekles/${slug(TAART)}/docent`, `/spreekles/${item(TAART).versie}/docent`, `/download/${item(TAART).versie}/pakket.zip`, `/download/${item(TAART).versie}/docent.zip`, ...['a', 'b', 'docent'].flatMap((k) => [item(ZWEMBAD).p.spreek[k], item(TAART).p.spreek.docent].flatMap((m) => [`/voorbeeld/${m}`, `/download/${v}/${m}`])), `/spreekles/${slug(ZWEMBAD)}`, `/spreekles/${slug(TAART)}/docent.pdf`, `/spreekles/${slug(TAART)}/../../server/winkel/spreek.js`, '/server/winkel/spreeklessen.js', '/prive/index.json', '/catalogus.json'];
  for (const pad of wegen) for (const [koppen, method] of [[{}, 'GET'], [{ range: 'bytes=0-99' }, 'GET'], [{}, 'HEAD']]) { const a = await metKop(b, pad, koppen, method); assert.ok([301, 302, 303, 401, 402, 403, 404].includes(a.status), `${method} ${pad}: ${a.status}`); assert.ok(!/GEHEIM|kaart-[ab]-woord/.test(a.inhoud.toString('latin1')) && !/pdf|zip/.test(a.koppen.get('content-type') ?? ''), pad); }
  assert.match((await b.pak(`/spreekles/${slug(ZWEMBAD)}/rol-a`)).naar, new RegExp(`^/lesmateriaal/${slug(ZWEMBAD)}`));
});

test('S8. Op de openbare pagina’s, in de zoekresultaten en in de sitemap staat niets wat betaald is', async () => {
  const b = hub.bezoeker(), paden = ['/', '/lesmateriaal', '/lesmateriaal?vaardigheid=Speaking', '/lesmateriaal?zoek=GEHEIM', '/lesmateriaal?zoek=controle+zwembad', '/lesmateriaal?zoek=kaart-a-woord', '/lespakketten', '/gratis', '/prijzen', '/mijn-toegang', '/sitemap.xml', '/robots.txt', '/js/winkel.js', '/css/spreek.css', ...LES.map((l) => `/lesmateriaal/${slug(l)}`), `/lesmateriaal/${pakket().slug}`];
  for (const pad of paden) {
    // Je eigen zoekwoord staat wel op de pagina. Dat tellen we niet mee.
    const { tekst, status } = await b.pagina(pad), gezocht = new URL(pad, 'http://proef').searchParams.get('zoek') ?? '\0', rest = tekst.replaceAll(gezocht, '').replaceAll(encodeURIComponent(gezocht), ''); assert.equal(status, 200, pad); assert.ok(!/GEHEIM|kaart-[ab]-woord|DOG|HAT|prive\//.test(rest), pad); for (const l of LES) for (const k of ['a', 'b', 'docent']) assert.ok(!tekst.includes(item(l).p.spreek[k]), `${pad} noemt een privébestand`); }
  const kaart = (await b.pagina('/sitemap.xml')).tekst; assert.ok(kaart.includes(`/lesmateriaal/${slug(ZWEMBAD)}`) && !kaart.includes('/spreekles/')); assert.match((await b.pagina('/robots.txt')).tekst, /Disallow/);
  // De kaarten zijn niet voor zoekmachines, en ze blijven niet hangen in een gedeelde cache
  for (const d of DELEN.slice(0, 5)) { const a = await b.pak(`/spreekles/${slug(TAART)}/${d}`); assert.match(a.koppen.get('cache-control'), /private|no-store/, d); assert.match(`${a.koppen.get('x-robots-tag')} ${a.inhoud.toString('latin1')}`, /noindex/, d); }
});

test('S9. Een rolkaart is compleet, en heeft niets van de ander of voor de docent', async () => {
  const b = hub.bezoeker(); await b.koop('maand', null, 'lid@voorbeeld.nl');
  for (const l of LES) for (const [letter, ander] of [['a', KAART_B], ['b', KAART_A]]) {
    const { tekst, status } = await b.pagina(`/spreekles/${slug(l)}/rol-${letter}`), r = rol(l, letter.toUpperCase()), m = hoofd(tekst).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); assert.equal(status, 200);
    assert.ok(!GEHEIM.test(tekst) && !ander.test(tekst), `${l.titel} ${letter}`); assert.ok(!new RegExp(`rol-${letter === 'a' ? 'b' : 'a'}|/docent|/lesmateriaal/${slug(l)}`).test(hoofd(tekst)), 'geen knop naar de ander of de docent');
    assert.ok(m.includes(l.titel) && m.includes(r.rolnaam) && m.includes(`Rol ${letter.toUpperCase()}`)); assert.ok(m.includes(l.begint === letter.toUpperCase() ? 'Jij begint.' : `Rol ${l.begint} begint.`), m.slice(0, 200)); for (const t of [...r.stappen, ...r.taalsteun, ...r.woordenhulp.flatMap((w) => [w.nl, w.en]), 'We weten allebei wat de ander wil.', 'Gelukt?', 'Can you say that again, please?']) assert.ok(m.includes(t.replace("'", '&#39;')), t);
    assert.match(tekst, new RegExp(`/spreekles/${slug(l)}/rol-${letter}\\.pdf"`)); assert.ok(!/<script(?![^>]*src=)/.test(tekst));
  }
  const zwem = (await b.pagina(`/spreekles/${slug(ZWEMBAD)}/rol-a`)).tekst; assert.equal([...zwem.matchAll(/<th scope="col">/g)].length, 2); assert.equal([...zwem.matchAll(/<th scope="row">/g)].length, 2); assert.ok(!/£4/.test(zwem));
  // De vormen staan op de goede plek: van boven naar beneden en van links naar rechts. Het tweede vak is leeg.
  const vlag = (await b.pagina(`/spreekles/${slug(VLAG)}/rol-a`)).tekst, [vol, leeg] = vlag.match(/<svg class="srooster"[\s\S]*?<\/svg>/g); assert.match(vol, /<circle cx="42" cy="42"/); assert.match(vol, /d="M122 95/); assert.match(vol, /<rect x="177" y="177"/); assert.ok(!/circle|rect|M122 95/.test(leeg)); assert.match(vol, /aria-label="Vlag met kaart-a-woord\."/);
  const spel = (await b.pagina(`/spreekles/${slug(LETTERS)}/rol-b`)).tekst, veld = [...spel.match(/<table class="sveld">[\s\S]*?<\/table>/)[0].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((x) => x[1].replace(/<[^>]+>/g, ' ').trim().split(/\s+/)); assert.deepEqual(veld, [['A', 'J', 'T'], ['H', 'M', 'N'], ['start', 'P', 'R']]); assert.equal([...spel.matchAll(/<input type="text"/g)].length, 3); assert.ok(!/DOG|HAT/.test(spel)); assert.deepEqual([...spel.matchAll(/<li>(\d) <span>(.)<\/span>/g)].map((x) => x[1] + x[2]), ['1↑', '1↑', '2→']);
  // Het docentdeel: de oplossingen zijn dichtgeklapt
  const doc = (await b.pagina(`/spreekles/${slug(LETTERS)}/docent`)).tekst, dicht = doc.match(/<details[\s\S]*?<\/details>/g).join(''); assert.match(dicht, /GEHEIM controle letters/); assert.match(dicht, /GEHEIM ronde letters/); assert.ok(!/<details[^>]* open/.test(doc)); assert.ok(!/GEHEIM (controle|ronde)/.test(doc.replace(/<details[\s\S]*?<\/details>/g, ''))); for (const t of ['aanpak', 'hulp', 'extra']) assert.ok(doc.includes(`GEHEIM ${t} letters`)); assert.deepEqual([...doc.matchAll(/class="wmin"><strong>(\d+)/g)].map((x) => Number(x[1])), [2, 3, 1, 4, 2]);
});

test('S10. Wie één opdracht koopt, heeft die ene opdracht. Niet de andere, en niet het pakket', async () => {
  const b = hub.bezoeker(), { id } = await b.koop('los', slug(ZWEMBAD), 'sam@voorbeeld.nl'), bundel = pakket();
  assert.deepEqual(await open(b, ZWEMBAD), DELEN); assert.deepEqual(await open(b, HOSTEL), []); assert.deepEqual(await open(b, TAART), DELEN.slice(0, 5), 'van een gratis opdracht blijft het docentdeel dicht');
  for (const x of [...bundel.bestanden.map((y) => y.id), 'pakket.zip']) assert.equal((await b.pak(`/download/${bundel.versie}/${x}`)).status, 403);
  const les = (await b.pagina(`/lesmateriaal/${slug(ZWEMBAD)}`)).tekst; assert.match(les, /Voor de docent/); assert.match(les, /Situatie zwembad/); assert.ok(les.includes(`/spreekles/${slug(ZWEMBAD)}/docent`)); assert.match((await b.pagina('/mijn-toegang')).tekst, /\/spreekles\/[^"]+\/docent/);
  const zip = await b.pak(`/download/${item(ZWEMBAD).versie}/pakket.zip`); assert.equal(zip.status, 200); assert.equal(inZip(zip.inhoud).filter((n) => /\.pdf$/.test(n)).length, 3);
  // Geld terug: dan gaat de opdracht meteen weer dicht
  const { betalingen: [p] } = await ik.haal(`winkel/bestellingen/${id}`); await ik.handel('winkel-terugbetalen', { betaling: p.ref }); assert.deepEqual(await open(b, ZWEMBAD), []);
  // Een bestelling zonder betaling geeft niets
  const c = hub.bezoeker(); await c.koop('los', slug(HOSTEL), 'kim@voorbeeld.nl', 'mislukt'); assert.deepEqual(await open(c, HOSTEL), []);
});

test('S11. Het pakket geeft alle opdrachten en de bundel. Een abonnement ook, maar alleen zolang het loopt', async () => {
  const bundel = pakket(), alles = async (mens) => { for (const l of LES) assert.deepEqual(await open(mens, l), DELEN, l.titel); for (const x of bundel.bestanden) assert.equal((await mens.pak(`/download/${bundel.versie}/${x.id}`)).status, 200, x.rol); };
  const koper = hub.bezoeker(); await koper.koop('los', bundel.slug, 'pakket@voorbeeld.nl'); await alles(koper); assert.match((await koper.pagina(`/lesmateriaal/${bundel.slug}`)).tekst, /Je hebt toegang/);
  const lid = hub.bezoeker(); await lid.koop('maand', null, 'noor@voorbeeld.nl'); await alles(lid);
  // Opzeggen, en dan de betaalde maand voorbij laten gaan
  await lid.doe('POST', '/api/winkel/link', { email: 'noor@voorbeeld.nl' }); await lid.doe('POST', '/api/winkel/open', { code: await hub.codeUit('noor@voorbeeld.nl'), onthoud: true });
  const abo = D.rij('SELECT a.id FROM winkel_abonnementen a JOIN winkel_bestellingen b ON b.id = a.bestelling_id JOIN winkel_kopers k ON k.id = b.koper_id ORDER BY a.begin DESC'); await lid.doe('POST', '/api/winkel/opzeggen', { id: abo.id }); await alles(lid);
  await ik.maak('winkel/test/klok', { dagen: 40 }); assert.deepEqual(await open(lid, ZWEMBAD), []); assert.deepEqual(await open(lid, TAART), DELEN.slice(0, 5), 'gratis blijft gratis'); assert.equal((await lid.pak(`/download/${bundel.versie}/pakket.zip`)).status, 403);
  await alles(koper);
});

// ==================== BEHEER ====================

test('S12. De eigenaar kiest per opdracht: gratis, betaald of intern. Eén keuze voor het printblad en de twee kaarten', async () => {
  const b = hub.bezoeker(), les = lesId(HOSTEL), blad = bestandVan(HOSTEL, 'werkblad-pdf'), zet = (toegang) => ik.handel('bestand-toegang', { les, bestand: blad, toegang });
  const k = await ik.kijk('bestand-toegang', { les, bestand: blad, toegang: 'gratis' }); assert.equal(k.kan, true); assert.match(JSON.stringify(k.gevolgen), /ook voor de kaarten van rol A en rol B/); assert.match(JSON.stringify(k.gevolgen), /docentaanwijzingen blijven betaald/);
  await zet('gratis'); assert.deepEqual(await open(b, HOSTEL), DELEN.slice(0, 5)); await zet('los'); assert.deepEqual(await open(b, HOSTEL), []);
  // De kaart zelf heeft geen eigen keuze
  assert.equal((await ik.kijk('bestand-toegang', { les, bestand: bestandVan(HOSTEL, 'rol-a'), toegang: 'gratis' }).catch(() => ({ kan: false }))).kan, false);
  const lid = hub.bezoeker(); await lid.koop('maand', null, 'juf@voorbeeld.nl'); await zet('intern'); assert.deepEqual(await open(lid, HOSTEL), [], 'intern is voor niemand'); await zet('los'); assert.deepEqual(await open(lid, HOSTEL), DELEN);
  // Offline halen, en een eigen prijs
  await ik.handel('winkel-toegang', { les, gratis: false, prijs: '1,25' }); assert.match((await b.pagina(`/lesmateriaal/${slug(HOSTEL)}`)).tekst, /€\u00a01,25/);
  const s = slug(HOSTEL); await ik.handel('les-terugtrekken', { les }); assert.equal((await b.pagina(`/lesmateriaal/${s}`)).status === 200 && (await b.pagina('/lesmateriaal?vaardigheid=Speaking')).tekst.includes(`/lesmateriaal/${s}"`), false); assert.deepEqual((await lid.pak(`/spreekles/${s}/rol-a`)).status === 200, false);
  // Nog een keer inlezen verandert niets aan jouw keuzes: offline blijft offline, en de prijs blijft staan
  const eerst = telling(); assert.equal(Spreek.lees(wie, map, { online: true }).zelfde.length, 6); assert.equal(telling(), eerst); assert.equal(C.opId(les) ?? null, null); assert.equal(D.rij('SELECT prijs FROM winkel_aanbod WHERE les_id = ?', les).prijs, 125);
  await assert.rejects(ik.handel('les-publiceren', { les }), /Bevestig dat je dit materiaal mag/); await bevestig(les); await ik.handel('les-publiceren', { les });
});

test('S13. Een veranderde bron staat klaar als wijziging. Jouw teksten, prijs en keuzes blijven staan', async () => {
  const id = lesId(HUISDIER); await ik.handel('bestand-toegang', { les: id, bestand: bestandVan(HUISDIER, 'werkblad-pdf'), toegang: 'gratis' });
  await bevestig(id, { samenvatting: 'Mijn eigen beschrijving van deze spreekopdracht over dieren.' }, 'Mijn lievelingsdier (mijn versie)');
  const vast = JSON.stringify(D.rijen('SELECT id, titel, status, versie_id FROM bibliotheek ORDER BY id')), b = hub.bezoeker(), oud = werkVan(id).bestanden;
  const anders = maakMap(path.join(plek, 'anders'), { inhoud: (x, n) => { if (n === 1) x.rollen.A.stappen[0] = 'Vertel iets nieuws over kaart-a-woord.'; }, vel: (v, n) => { if (n === 1) { v.A += ' | Vertel iets nieuws over kaart-a-woord.'; v.print += ' | nieuw'; } } });
  assert.deepEqual(Spreek.kijk(anders).rijen.map((r) => r.stand), ['zelfde', 'veranderd', 'zelfde', 'zelfde', 'zelfde', 'zelfde']); const uit = Spreek.lees(wie, anders, { online: true }); assert.deepEqual([uit.veranderd.length, uit.zelfde.length, uit.nieuw.length], [1, 5, 0]);
  assert.equal(JSON.stringify(D.rijen('SELECT id, titel, status, versie_id FROM bibliotheek ORDER BY id')), vast, 'niets gaat vanzelf online'); assert.equal(werkVan(id).pakket.samenvatting, 'Mijn eigen beschrijving van deze spreekopdracht over dieren.'); assert.notDeepEqual(werkVan(id).bestanden, oud);
  assert.ok(!(await b.pagina(`/spreekles/${slug(HUISDIER)}/rol-a`)).tekst.includes('iets nieuws'), 'bezoekers zien nog de oude kaart'); assert.match((await metKop(ik, `/voorvertoning/${id}/spreekles/rol-a`)).inhoud.toString('utf8'), /iets nieuws/);
  // Er is iets nieuws, dus je kijkt het eerst zelf na
  await assert.rejects(ik.handel('les-publiceren', { les: id }), /Vul in wie de inhoud heeft nagekeken/); await bevestig(id); await ik.handel('les-publiceren', { les: id }); assert.match((await b.pagina(`/spreekles/${slug(HUISDIER)}/rol-a`)).tekst, /iets nieuws/); assert.deepEqual(await open(b, HUISDIER), DELEN.slice(0, 5), 'de keuze gratis is meeverhuisd naar het nieuwe printblad'); assert.equal(item(HUISDIER).titel, 'Mijn lievelingsdier (mijn versie)');
  const geteld = telling(); assert.equal(Spreek.lees(wie, anders).zelfde.length, 6); assert.equal(telling(), geteld);
});

test('S14. Lijkt een opdracht op een andere les? Dan melden we het, en er komt geen tweede bij', () => {
  const kopie = maakMap(path.join(plek, 'dubbel'), { les: (l, n) => { if (n === 0) l.id = 'eh-ander-01'; }, inhoud: (x, n) => { if (n === 0) x.id = 'eh-ander-01'; }, index: (x, n) => { if (n === 0) x.id = 'eh-ander-01'; } }), geteld = telling(), k = Spreek.kijk(kopie);
  assert.equal(k.rijen[0].stand, 'dubbel'); assert.match(k.rijen[0].let_op[0], /al een les “Kaartjes voor het zwembad”/); assert.equal(Spreek.lees(wie, kopie).conflicten.length, 1); assert.equal(D.rij("SELECT COUNT(*) AS n FROM winkel_bronnen WHERE sleutel = 'speaking/eh-ander-01'").n, 0); assert.equal(telling().split(',')[0], geteld.split(',')[0]);
});

test('S15. Een pdf met een herkomstlabel mag, maar nooit gratis. Elke andere bijlage blijft verboden', async () => {
  const met = (kop, inhoud) => { const basis = pdf('Kaarten').toString('latin1').replace('/Type /Catalog', '/Type /Catalog /AF [9 0 R]'), blok = `9 0 obj\n${kop}\nstream\r\n${inhoud}\nendstream\nendobj\n`, k = basis.indexOf('xref\n'); return Buffer.from(`${basis.slice(0, k)}${blok}${basis.slice(k).replace(/startxref\n\d+/, `startxref\n${k + blok.length}`)}`, 'latin1'); };
  const label = '<< /Type /EmbeddedFile /Subtype /application#2Fc2pa /Length 40 >>', jumbf = '\0\0\0(jumb\0\0\0\x1ejumdc2pa\0\x11\0\x10', goed = met(label, jumbf);
  assert.equal(Bestanden.opent(goed, 'pdf').goed, true); assert.equal(Bestanden.opent(met(label, 'MZ een programma'), 'pdf').goed, false); assert.equal(Bestanden.opent(met('<< /Type /EmbeddedFile /Subtype /application#2Fpdf /Length 40 >>', jumbf), 'pdf').goed, false); assert.equal(Bestanden.opent(met(label, `${jumbf}\nendstream\nendobj\n8 0 obj\n<< /Type /EmbeddedFile >>`), 'pdf').goed, false);
  const { id } = await hub.upload('Kaarten met label.pdf', 'leerling', goed); assert.notEqual(Keuring.waaromNiet(require('../winkel/pakket').bestandRij(id), { bestanden: [id], rollen: { [id]: 'werkblad-pdf' } }), '');
});

test('S16. Op elke kaart komt het logo van de website. De tekst en de lesmap blijven hetzelfde', () => {
  const Logo = require('../winkel/logo');
  // Zo staat het oude logo in de echte bestanden: twee tekstballonnen, een lijntje, en dan de woorden English Hub
  const vorm = 'n\n1 2 m\n9 2 l\n9.5 2 10 2.5 10 3 c\nh\n', oud = (x, y) => `q\n.098039 .298039 .619608 rg\n${vorm}f*\nQ\nq\n0 .423529 .388235 rg\n1 1 1 RG\n1 w\n${vorm}B*\nQ\nq\n1 1 1 RG\n1.3 w\nn 3 4 m 8 4 l S\nQ\n.066667 .176471 .278431 rg\nBT 1 0 0 1 ${x} ${y} Tm /F1 12.4 Tf 14.88 TL (English Hub) Tj T* ET\n`;
  const eerst = ingepakt('Rol A en rol B', oud(56, 780) + oud(56, 360)), na = Logo.zet(eerst, 'pdf'), tekening = (b) => { let t; Knip.vervang(Knip.open(b), (x) => (t = x)); return t; };
  assert.equal(na.aantal, 2);
  assert.equal(tekstVan(na.inhoud), tekstVan(eerst), 'de tekst is precies hetzelfde');
  assert.match(tekening(eerst), /\.098039/); assert.doesNotMatch(tekening(na.inhoud), /\.098039|\.423529/); assert.equal(tekening(na.inhoud).split('.145098 .376471 .768627 rg').length, 3, 'twee keer het blauw van icoon.svg');
  assert.match(tekening(na.inhoud), /\n0\.5625 0 0 -0\.5625 30 793\.35 cm\n/, 'op dezelfde plek');
  // Nog een keer, of een bestand zonder dit logo: dan verandert er geen letter
  for (const b of [na.inhoud, ingepakt('Zonder logo')]) { const uit = Logo.zet(b, 'pdf'); assert.equal(uit.aantal, 0); assert.ok(uit.inhoud.equals(b)); }
  assert.ok(Logo.zet(docx('Zonder kop'), 'docx').inhoud.equals(docx('Zonder kop')));

  // In Word staan alleen de woorden. Daar komt het plaatje voor.
  const kop = '<w:p><w:r><w:rPr><w:b/><w:color w:val="112D47"/><w:sz w:val="24"/></w:rPr><w:t>English Hub</w:t></w:r></w:p>', { maakZip } = require('../winkel/downloads');
  const woord = maakZip([['[Content_Types].xml', '<Types><Default Extension="xml" ContentType="application/xml"/></Types>'], ['word/document.xml', `<w:document><w:body>${kop}${kop}</w:body></w:document>`], ['word/_rels/document.xml.rels', '<Relationships></Relationships>']].map(([naam, tekst]) => ({ naam, inhoud: Buffer.from(tekst) })), Date.UTC(2026, 0, 5));
  const met = Logo.zet(woord, 'docx'), delen = Bestanden.leesZip(met.inhoud), lees = (naam) => delen.get(naam)().toString('utf8');
  assert.equal(met.aantal, 2); assert.deepEqual([...lees('word/document.xml').matchAll(/descr="Logo van English Hub"/g)].length, 2); assert.ok(lees('word/document.xml').includes('English Hub</w:t>'));
  assert.match(lees('[Content_Types].xml'), /Extension="png"/); assert.match(lees('word/_rels/document.xml.rels'), /media\/english-hub-logo\.png/);
  assert.ok(delen.get('word/media/english-hub-logo.png')().equals(fs.readFileSync(path.join(__dirname, '../winkel/logo.png'))));
  assert.ok(Logo.zet(met.inhoud, 'docx').inhoud.equals(met.inhoud), 'nog een keer verandert niets');

  // En bij het inlezen gaat dat vanzelf
  const doel = maakMap(path.join(plek, 'logo'), {}, [{ ...HUISDIER, id: 'eh-proef-spreken-41', nr: '41', titel: 'Mijn konijn', woord: 'konijn' }]), op = path.join(doel, 'prive/print/41.pdf'), x = JSON.parse(fs.readFileSync(path.join(doel, 'prive/lessen/41.json'), 'utf8')), r = x.rollen;
  fs.writeFileSync(op, ingepakt([x.titel, r.A.rolnaam, ...r.A.informatie, ...r.A.stappen, r.B.rolnaam, ...r.B.informatie, ...r.B.stappen].join(' | '), oud(56, 780))); const bron = fs.readFileSync(op);
  assert.equal(Spreek.kijk(doel).logos, 1); const uit = Spreek.lees(wie, doel, {}); assert.equal(uit.nieuw.length, 1);
  const w = werkVan(uit.nieuw[0].les), b = D.rij('SELECT * FROM bestanden WHERE id = ?', w.bestanden.find((id) => w.pakket.rollen[id] === 'werkblad-pdf')), bewaard = Bestanden.lees(b.afdruk);
  assert.doesNotMatch(tekening(bewaard), /\.098039/); assert.ok(fs.readFileSync(op).equals(bron), 'de lesmap is niet veranderd');
  assert.deepEqual([Spreek.lees(wie, doel, {}).zelfde.length, Spreek.kijk(doel).rijen[0].stand, Spreek.kijk(doel).logos], [1, 'zelfde', 0], 'nog een keer inlezen verandert niets');
});
