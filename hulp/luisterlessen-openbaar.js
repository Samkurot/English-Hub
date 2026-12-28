'use strict';

// English Hub: het leerlingdeel van de luisterlessen klaarzetten voor de openbare website.
//
//   node hulp/luisterlessen-openbaar.js "C:\pad\naar\de\map"
//
// Dit maakt de map luisteren/ met per les drie bestanden: de vragen (json), de opname (mp3) en het werkblad (pdf).
// Iedereen kan die bestanden ophalen. Daarom leest dit programma de map "docent" nooit, en neemt het alleen de velden over
// die hieronder met naam staan. Antwoorden, uitleg en de luistertekst kunnen er dus niet per ongeluk in komen.

const fs = require('node:fs');
const path = require('node:path');
const { maakGelijk, duur } = require('../server/winkel/mp3');
const Logo = require('../server/winkel/logo');

const bron = process.argv[2], doel = path.join(__dirname, '..', 'luisteren');
if (!bron || !fs.existsSync(path.join(bron, 'manifest.json'))) { console.error('Geef de map mee waar manifest.json in staat.'); process.exit(1); }

const leesJson = (pad) => JSON.parse(fs.readFileSync(path.join(bron, pad), 'utf8').replace(/^\ufeff/, ''));
const klok = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const eis = (goed, tekst) => { if (!goed) throw new Error(tekst); };
// Alleen deze drie soorten, en alleen uit de mappen voor leerlingen
function pak(pad, patroon) { eis(typeof pad === 'string' && patroon.test(pad), `Dit bestand mag niet openbaar: ${pad}`); return pad; }

const lessen = leesJson('manifest.json').lessons.map((l) => {
  const slug = l.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const s = leesJson(pak(l.files.studentData, /^leerling\/[\w-]+\.json$/)), a = s.after;
  eis(s.lessonId === l.id, `${l.title}: de vragen horen bij een andere les.`);
  eis(s.instructions.length === 2, `${l.title}: de pagina is gemaakt voor twee luisterrondes.`);
  const opname = fs.readFileSync(path.join(bron, pak(l.files.audio, /^audio\/[\w-]+\.mp3$/)));
  // Hetzelfde geluid, maar zo ingepakt dat de speler precies kan springen. Zie server/winkel/mp3.js.
  const gelijk = maakGelijk(opname);
  eis(gelijk && Math.abs(duur(gelijk) - l.audioDurationMs) < 500, `${l.title}: de opname klopt niet.`);

  const les = {
    titel: l.title, niveau: l.cefr, voor: `vmbo ${l.tracks.join(' en ')}, klas ${l.year}`, minuten: l.durationMinutes, opname: klok(l.audioDurationMs),
    doel: l.objective, stemmen: l.accentLabel, vooraf: s.before,
    rondes: s.instructions.map((r) => ({ opdracht: r.text, vragen: r.questionNumbers })),
    // "van" en "tot" zeggen welk stukje je terugluistert, in duizendsten van een seconde
    vragen: s.questions.map((q) => ({ nr: q.number, vraag: q.question, ...(q.kind === 'single-choice' && { keuzes: q.options }), van: q.replay.startMs, tot: q.replay.endMs })),
    na: { titel: a.title, basis: a.task, hulp: a.help, extra: a.extra, slotvraag: a.exitQuestion, terugblik: a.reflection },
  };
  fs.mkdirSync(doel, { recursive: true });
  fs.writeFileSync(path.join(doel, `${slug}.json`), `${JSON.stringify(les, null, 2)}\n`);
  fs.writeFileSync(path.join(doel, `${slug}.mp3`), gelijk);
  // Op het werkblad komt het logo van de website. De rest van het blad blijft precies gelijk.
  const blad = fs.readFileSync(path.join(bron, pak(l.files.worksheetPdf, /^leerling\/[\w-]+\.pdf$/)));
  fs.writeFileSync(path.join(doel, `${slug}-werkblad.pdf`), Logo.zet(blad, 'pdf').inhoud);
  console.log(`${les.titel}: ${les.vragen.length} vragen, opname ${les.opname} (${(gelijk.length / 1e6).toFixed(1)} MB)`);
  return { id: slug, titel: les.titel, uitleg: l.summary, niveau: les.niveau, voor: les.voor, minuten: les.minuten, opname: les.opname, vragen: les.vragen.length };
});
fs.writeFileSync(path.join(doel, 'overzicht.json'), `${JSON.stringify({ lessen }, null, 2)}\n`);
console.log(`Klaar: ${lessen.length} luisterlessen in de map luisteren.`);
