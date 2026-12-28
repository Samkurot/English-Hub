'use strict';

// Docentenbibliotheek: een luisterpakket met twee lijsten omzetten naar gewone luisterlessen.
//
// Het pakket English-Hub-A1-Lang ziet er anders uit dan de eerdere lesmappen. Er is geen manifest.json. Wel zijn er twee lijsten:
//   Leerlingen/Listening-A1-opdrachten.json   de vragen, zonder antwoorden
//   Docent/Listening-A1-antwoorden.json       de antwoorden, de luistertekst en de tijden
//
// Hier zetten we elke les om naar de vorm die de bibliotheek al kent. Het lezen van de bestanden en de controle staan in luisterlessen.js.
// We verzinnen niets: elke vraag, elke keuze, elk antwoord en elke tijd komt uit het pakket. De vaste zinnen hieronder staan ook in de uitleg bij het pakket.

const fs = require('node:fs');
const path = require('node:path');
const C = require('./catalogus');

const LEERLING = 'Leerlingen', DOCENT = 'Docent', NAAM = /^Listening-(A1|A2|B1|B2)-opdrachten\.json$/;
// In welke map een bestand hoort, wat voor bestand het is, en hoe we het noemen
const DELEN = { audio: [LEERLING, 'mp3', 'de opname'], worksheetPdf: [LEERLING, 'pdf', 'het werkblad (pdf)'], teacherPdf: [DOCENT, 'pdf', 'het docentenblad (pdf)'] };
// "Voor beginnende luisteraars Engels in het vmbo. Reken op 7 tot 10 minuten per opdracht." Voor welke klas staat er niet bij. Dat kiest de eigenaar.
const VOOR = { schoolType: 'vmbo', tracks: ['basis', 'kader', 'gl/tl'], year: null, durationMinutes: 10, werkvormen: ['Tweetallen', 'Klassikaal'] };
const STAPPEN = {
  start: 'Bespreek de startvraag en lees vraag 1.', eerste: 'Speel de opname af. Laat iedereen de hoofdvraag beantwoorden.',
  tweede: (n) => `Lees vraag 2 tot en met ${n}. Speel dezelfde opname opnieuw af. Pauzeer waar nodig.`, terug: 'Vergelijk de antwoorden. Gebruik de tijden bij de antwoorden om samen terug te luisteren.',
  oefen: (taak) => `Laat de leerlingen in tweetallen de spreektaak doen: ${taak}`,
};

// Zoekt de twee lijsten. Geeft [vragen, antwoorden] als paden in de map, of null als dit een andere soort map is.
function lijsten(map) {
  let namen; try { namen = fs.readdirSync(path.join(map, LEERLING)); } catch { return null; }
  for (const naam of namen) { const niveau = NAAM.exec(naam)?.[1], paar = niveau && [`${LEERLING}/${naam}`, `${DOCENT}/Listening-${niveau}-antwoorden.json`]; if (paar && paar.every((p) => { try { return fs.statSync(path.join(map, p)).isFile(); } catch { return false; } })) return paar; }
  return null;
}

const rij = (x) => (Array.isArray(x) ? x : []), ms = (x) => Math.round(Number(x) * 1000), letter = (i) => 'ABCDEF'[i], zonderPunt = (t) => String(t).trim().replace(/\.$/, '');

//   s   de les uit de lijst met vragen
//   d   dezelfde les uit de lijst met antwoorden
// Geeft de gegevens van de les, en apart daarvan wat de leerling ziet en wat alleen de docent ziet.
function zetOm(s, d, niveau) {
  const fout = [], vragen = rij(s.questions), n = vragen.length, id = String(s.id ?? '').toLowerCase(), duur = ms(s.durationSeconds);
  if (!d) return { l: { id, title: s.title }, leerling: null, docent: null, fout: ['Deze les staat niet in de lijst met antwoorden.'] };
  if (d.title !== s.title) fout.push('In de twee lijsten staat een andere titel.');
  const tekst = rij(d.transcript).map((r) => ({ speaker: r?.speaker, text: r?.text, startMs: ms(r?.begin), endMs: ms(r?.end) }));
  // Bij een antwoord staat alleen waar het begint. Het stukje duurt tot die zin is uitgesproken, met een klein beetje extra als daar ruimte voor is.
  const zinBij = (seconden) => { const k = tekst.findIndex((r) => r.startMs === ms(seconden)), r = tekst[k]; return r ? { zin: r.text, stuk: { startMs: r.startMs, endMs: Math.max(r.endMs, Math.min(r.endMs + 300, tekst[k + 1]?.startMs ?? duur, duur)) } } : null; };
  const uit = [], antwoorden = [];
  let gezegd = false;
  for (const q of vragen) {
    const nr = `Vraag ${q?.number}`, a = rij(d.answers).filter((x) => x?.number === q?.number), bij = a.length === 1 ? zinBij(a[0].startSeconds) : null, keuzes = q?.kind === 'match' ? rij(s.bank) : rij(q?.options), keuze = q?.kind === 'choice' || q?.kind === 'match';
    if (!['choice', 'match', 'short', 'order'].includes(q?.kind)) { fout.push(`${nr} is een soort vraag die we niet kennen.`); continue; }
    if (!bij) { fout.push(`${nr}: het antwoord ontbreekt, of de tijd hoort niet bij een zin uit de luistertekst.`); continue; }
    const vraag = { id: `${id}-v${q.number}`, number: q.number, points: 1, question: q.prompt, kind: keuze ? 'single-choice' : 'short-answer', replay: bij.stuk }, antwoord = { questionId: vraag.id, explanation: `Je hoort: “${bij.zin}”` }, goed = String(a[0].solution ?? '');
    if (keuze) {
      const m = /^([A-F])\. (.+)$/.exec(goed), k = m ? 'ABCDEF'.indexOf(m[1]) : -1;
      if (keuzes.length > 6 || k < 0 || zonderPunt(keuzes[k]) !== zonderPunt(m[2])) { fout.push(`${nr}: het goede antwoord past niet bij de keuzes.`); continue; }
      vraag.options = Object.fromEntries(keuzes.map((t, i) => [letter(i), t])); antwoord.correctChoice = m[1];
    } else {
      // Bij een volgorde hoort één aanwijzing voor alle vragen samen. Die staat boven de eerste.
      if (q.kind === 'order') { if (!gezegd) vraag.note = s.order; gezegd = true; vraag.placeholder = 'Nummer'; }
      antwoord.modelAnswer = goed; antwoord.acceptedAnswers = [];
    }
    uit.push(vraag); antwoorden.push(antwoord);
  }
  const toon = d.tone ?? {}, toonBij = zinBij(toon.time);
  if (!toonBij || toon.prompt !== s.tonePrompt) fout.push('De extra vraag over de toon klopt niet.');
  return {
    fout,
    l: {
      id, title: s.title, skill: 'listening', cefr: niveau, language: 'nl', audioLanguage: 'en', ...VOOR, audioDurationMs: duur, maxScore: n, objective: s.aim,
      summary: `Een Engels gesprek van ${C.klok(duur)} minuten, met een hoofdvraag, ${n - 1} vragen over details en een spreektaak in tweetallen.`, searchTerms: [s.target],
      files: { audio: `${LEERLING}/${s.audio}`, worksheetPdf: `${LEERLING}/${s.worksheet}`, teacherPdf: `${DOCENT}/${d.teacherSheet}` },
    },
    leerling: {
      lessonId: id, before: s.starter, questions: uit,
      instructions: [{ round: 1, questionNumbers: [1], text: 'Lees vraag 1. Luister dan naar het hele gesprek en kies één antwoord.' }, { round: 2, questionNumbers: vragen.slice(1).map((q) => q?.number), text: `Lees vraag 2 tot en met ${n}. Luister dan nog een keer. ${s.tactic}` }],
      after: { target: s.target, meaning: s.help, task: s.transfer, tone: s.tonePrompt, toneReplay: toonBij?.stuk },
    },
    docent: {
      lessonId: id, answers: antwoorden, transcript: tekst, floorTimes: true,   // op het docentenblad is 0:35,6 geschreven als 0:35
      teacherNotes: { start: STAPPEN.start, eerste: STAPPEN.eerste, tweede: STAPPEN.tweede(n), terug: STAPPEN.terug, toon: `${toon.prompt} ${toon.example}`, toonSeconds: toonBij ? [toonBij.stuk.startMs / 1000, toonBij.stuk.endMs / 1000] : null, oefen: STAPPEN.oefen(s.transfer) },
    },
  };
}
// Alle lessen van het pakket. Een antwoord zonder les is ook een fout: dan missen er vragen.
function lees(vragen, antwoorden) {
  if (!vragen || !antwoorden || vragen.skill !== 'listening' || vragen.level !== antwoorden.level || !rij(vragen.lessons).length || !Array.isArray(antwoorden.lessons)) return null;
  return vragen.lessons.map((s) => { const d = antwoorden.lessons.filter((x) => x?.id && x.id === s?.id); return { bron: s ?? {}, ...zetOm(s ?? {}, d.length === 1 ? d[0] : null, vragen.level) }; });
}
const ids = (vragen) => rij(vragen?.lessons).map((l) => String(l?.id ?? '').toLowerCase());

module.exports = { DELEN, LEERLING, DOCENT, lijsten, lees, ids };
