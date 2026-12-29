'use strict';

// Kijkt al het gratis materiaal van de website na.
//
// Zo gebruik je dit script, in de map English Hub:
//   node hulp/inhoudscontrole.js            een leesbaar overzicht
//   node hulp/inhoudscontrole.js --kort     alleen wat echt fout is
//   node hulp/inhoudscontrole.js --json     dezelfde uitkomst voor een ander programma (de beheerpagina gebruikt dit)
//
// Er zijn twee soorten uitkomsten:
//   fout     er ontbreekt iets of er klopt iets niet. Dat materiaal is dan ONVOLLEDIG.
//   let      het materiaal werkt, maar een mens moet er een keer naar kijken.
// Materiaal zonder fout is KLAAR. Dit script verandert zelf niets. Of een les goed is voor je klas, kan het niet zien.

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SOORTEN = {
  bestand: ['Bestand ontbreekt', 'Een bestand of pagina waar een les naar verwijst, is er niet.'],
  dubbel: ['Nummer komt twee keer voor', 'Twee lessen of vragen hebben hetzelfde nummer. Dan opent de verkeerde.'],
  antwoord: ['Antwoord ontbreekt', 'Een vraag heeft geen antwoord, of het antwoord staat niet tussen de keuzes.'],
  tijd: ['Tijdcode klopt niet', 'Een tijd bij een luistervraag valt buiten de opname, of het einde komt voor het begin.'],
  som: ['Optelsom klopt niet', 'De stappen van een les tellen niet op tot de beloofde tijd, of er staat een stap zonder tijd in.'],
  pagina: ['Pagina is niet af', 'Een pagina heeft geen titel of beschrijving, een link naar niets, of twee keer hetzelfde nummer.'],
  openbaar: ['Hoort niet openbaar te zijn', 'Dit bestand zou mee online gaan, maar het hoort bij de betaalde of besloten onderdelen.'],
  vakdocent: ['Een docent moet dit lezen', 'De computer ziet niet of het niveau en de uitleg goed zijn. Lees de les en zet dan je datum in het lesbestand.'],
  bron: ['Bron opnieuw bekijken', 'De bron is langer dan een jaar niet bekeken, heeft geen datum, of een feestdag heeft nog geen nieuwe datum.'],
  concept: ['Nog niet af', 'Dit staat bewust nog op concept en is daarom niet, of met een duidelijk label, te zien.'],
};
const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'], DAG = 86400000, OUD = 365;

// "bekeken op 29 december 2026" wordt een echte datum. Staan er meer datums, dan telt de laatste.
const datumIn = (tekst) => { const alle = [...String(tekst).matchAll(new RegExp(`(\\d{1,2}) (${MAANDEN.join('|')}) (\\d{4})`, 'g'))]; return alle.length ? new Date(Date.UTC(+alle.at(-1)[3], MAANDEN.indexOf(alle.at(-1)[2]), +alle.at(-1)[1])) : null; };
const tijdIn = (tekst) => { const m = /(\d+):(\d\d)/.exec(tekst ?? ''); return m ? (+m[1] * 60 + +m[2]) * 1000 : null; };
const leeg = (x) => x === null || x === undefined || x === '' || (typeof x === 'string' && !x.trim()) || (Array.isArray(x) && (!x.length || x.every(leeg)));

// Wat nooit mee online mag. Elke regel: hoe het bestand heet, en waarom het besloten is.
const BESLOTEN = [
  [/^server\/winkel\/generator\/|^server\/proef\/generator\.test/, 'De betaalde Grammaticagenerator hoort alleen op je eigen computer en server.'],
  [/(^|\/)\.env(\.|$)|(^|\/)geheim\.txt$|\.(pem|key|pfx)$/i, 'Hier kunnen geheime sleutels in staan.'],
  [/\.(db|db-\w+|sqlite3?)$|(^|\/)inzage-.*\.json$/i, 'Hier kunnen gegevens van mensen in staan.'],
  [/^(voortgang|nieuws-test)\/|^voorstel.*\.html$|^nakijken\.html$/, 'Dit is een werkdocument, niet voor bezoekers.'],
  [/\.(zip|7z|rar)$/i, 'In een zip kan materiaal voor docenten zitten. Zet losse bestanden neer.'],
  [/(docentversie|teacher[-_ ]?(guide|notes)|transcript|answer[-_ ]?key)[^/]*\.(pdf|docx|pptx)$/i, 'De naam klinkt als materiaal voor alleen de docent.'],
];

// openbaar: een eigen lijst met bestanden, voor de tests. Anders vragen we het aan Git.
function controleer(wortel, { nu = new Date(), openbaar = null } = {}) {
  const punten = [], lees = (f) => JSON.parse(fs.readFileSync(path.join(wortel, f), 'utf8')), maten = new Map();
  const zet = (soort, ernst, id, wat, bestand = '') => punten.push({ soort, ernst, id, wat, bestand });
  const maat = (f) => { if (!maten.has(f)) { let n = -1; try { const s = fs.statSync(path.join(wortel, f)); n = s.isFile() ? s.size : -1; } catch { /* staat er niet */ } maten.set(f, n); } return maten.get(f); };
  // Een verwijzing als "spel.html?spel=taboo#kaarten": alleen het deel voor ? en # is een bestand.
  const kijkBestand = (id, adres, wat) => { if (!adres || /^(https?:|mailto:|#)/.test(adres)) return; const f = decodeURI(adres.split(/[?#]/)[0]); if (!f) return; const n = maat(f); if (n < 0) zet('bestand', 'fout', id, `${wat}: ${f} is er niet.`); else if (n === 0) zet('bestand', 'fout', id, `${wat}: ${f} is leeg.`); };
  const alleJson = (map) => { const uit = []; const loop = (m) => { for (const e of fs.readdirSync(path.join(wortel, m), { withFileTypes: true })) { const p = `${m}/${e.name}`; if (e.isDirectory()) loop(p); else if (p.endsWith('.json')) uit.push(p); } }; if (fs.existsSync(path.join(wortel, map))) loop(map); return uit; };
  // Bronnen zonder datum tellen we per les op. Anders staat dezelfde les tien keer in de lijst.
  const zonderDatum = new Map(), bronOud = (id, bron, naam) => { const op = datumIn(JSON.stringify(bron)); if (!op) zonderDatum.set(id, [...(zonderDatum.get(id) ?? []), naam]); else if (nu - op > OUD * DAG) zet('bron', 'let', id, `${naam}: voor het laatst bekeken op ${op.getUTCDate()} ${MAANDEN[op.getUTCMonth()]} ${op.getUTCFullYear()}.`); };

  // 1. De lijst waar de zoekfunctie mee werkt
  const lijst = lees('materiaal.json'), perId = new Map();
  for (const m of lijst) {
    if (perId.has(m.id)) zet('dubbel', 'fout', m.id, `Het nummer ${m.id} staat twee keer in de materiaallijst.`); perId.set(m.id, m);
    if (m.adres) kijkBestand(m.id, m.adres, 'De pagina'); for (const [, naam, adres] of m.delen ?? []) kijkBestand(m.id, adres, naam);
  }

  // 2. Vragen en antwoorden, in alle lesbestanden
  const naarId = [
    [/^lessen\/(.+)\.json$/, 'grammar/$1'], [/^teksten\/((?:uk|usa)\/.+)\.json$/, 'reading/$1'], [/^activiteiten\/(.+)\.json$/, '$1'], [/^luisteren\/(.+)\.json$/, 'listening/$1'],
    [/^isk\/lessen\/(.+?)-((?:pre-)?a\d)\.json$/, 'isk/$1/$2'], [/^vocational\/lessen\/(.+)\.json$/, 'vocational/$1'], [/^taaldorp\/(.+)\.json$/, 'speaking/taaldorp/$1'], [/^schrijven\/(\w\d)\/([a-z]+?)(?:-dias)?\.json$/, 'writing/$1/$2'],
  ];
  const idVan = (f) => { for (const [re, naar] of naarId) if (re.test(f)) { const id = f.replace(re, naar); return perId.has(id) ? id : f; } return f; };
  const kijkVraag = (id, f, v) => {
    const vraag = String(v.vraag ?? v.nl ?? v.zin ?? v.kop ?? v.id ?? '').slice(0, 70);
    for (const sleutel of ['antwoord', 'goed', 'antwoorden']) if (Object.hasOwn(v, sleutel) && leeg(v[sleutel])) zet('antwoord', 'fout', id, `Geen antwoord bij “${vraag}”.`, f);
    const keuzes = v.keuzes ?? v.opties, goed = v.antwoord ?? v.goed; if (!keuzes || leeg(goed)) return;
    const woorden = (Array.isArray(keuzes) ? keuzes : Object.values(keuzes)).map((k) => (typeof k === 'string' ? k : k?.tekst ?? k?.nl ?? k?.en ?? null)).filter((k) => typeof k === 'string').map((k) => k.replace(/\s+/g, ' ').trim());
    if (new Set(woorden).size !== woorden.length) zet('antwoord', 'fout', id, `Twee keuzes zijn precies hetzelfde bij “${vraag}”.`, f);
    if (Array.isArray(keuzes)) {
      if (typeof goed === 'number' && !(goed in keuzes)) zet('antwoord', 'fout', id, `Keuze ${goed + 1} bestaat niet bij “${vraag}”.`, f);
      else if (/^[A-H]$/.test(goed) && !keuzes['ABCDEFGH'.indexOf(goed)]) zet('antwoord', 'fout', id, `Keuze ${goed} bestaat niet bij “${vraag}”.`, f);
      else if (typeof goed === 'string' && keuzes.every((k) => k && typeof k === 'object' && k.id) && !keuzes.some((k) => k.id === goed)) zet('antwoord', 'fout', id, `Het goede antwoord staat niet tussen de keuzes bij “${vraag}”.`, f);
    } else if (typeof goed === 'string' && /^[A-H]$/.test(goed) && !Object.hasOwn(keuzes, goed)) zet('antwoord', 'fout', id, `Keuze ${goed} bestaat niet bij “${vraag}”.`, f);
  };
  let vragen = 0; const gelezen = new Map(), lijstMinuten = (id) => perId.get(id)?.minuten;
  // "fout" bevat bewust verkeerde antwoorden met uitleg, "knoppen" zijn woorden van de website. Die slaan we over.
  const loop = (id, f, x) => { if (Array.isArray(x)) { for (const y of x) loop(id, f, y); return; } if (!x || typeof x !== 'object') return; if ('antwoord' in x || 'goed' in x || 'antwoorden' in x) { vragen++; kijkVraag(id, f, x); } for (const [k, y] of Object.entries(x)) if (k !== 'fout' && k !== 'ookGoed' && k !== 'knoppen') loop(id, f, y); };
  const bestanden = ['lessen', 'teksten/uk', 'teksten/usa', 'activiteiten', 'isk/lessen', 'vocational/lessen', 'taaldorp', 'schrijven'].flatMap(alleJson);
  for (const f of bestanden) {
    const id = idVan(f); let d; try { d = lees(f); } catch { zet('bestand', 'fout', id, `${f} is niet te lezen.`, f); continue; }
    loop(id, f, d);
    if (f.startsWith('activiteiten/')) {
      for (const [naam, blok] of Object.entries(d.blokken ?? {})) for (const v of blok.vragen ?? []) if (!('antwoord' in v)) zet('antwoord', 'fout', id, `Geen antwoord bij “${String(v.vraag ?? v.nl).slice(0, 70)}” (${naam}).`, f);
      const soort = f.split('/')[1], groep = gelezen.get(soort) ?? { alle: 0, klaar: 0 }; groep.alle++; if (datumIn(d.gelezen ?? '')) groep.klaar++; gelezen.set(soort, groep);
      for (const [i, r] of (d.lessen ?? d.routes ?? (d.stappen ? [d] : [])).entries()) {
        const som = r.stappen.reduce((s, x) => s + (Number.isFinite(x.min) && x.min > 0 ? x.min : NaN), 0), beloofd = d.lessen ? 45 : r.min ?? null;
        if (Number.isNaN(som)) zet('som', 'fout', id, `In ${d.lessen ? 'les' : 'route'} ${i + 1} heeft een stap geen tijd.`, f); else if (beloofd && som !== beloofd) zet('som', 'fout', id, `De stappen van ${d.lessen ? 'les' : 'route'} ${i + 1} duren samen ${som} minuten, maar er staat ${beloofd}.`, f);
        else if (!d.lessen && lijstMinuten(id) && !lijstMinuten(id).includes(som)) zet('som', 'fout', id, `De stappen van route ${i + 1} duren samen ${som} minuten. In de zoeklijst staat ${lijstMinuten(id).join(', ')}.`, f);
      }
      for (const b of d.bron ?? []) if (b.adres && !/^Kaart:/.test(b.naam)) bronOud(id, b, b.naam); // een landkaart veroudert niet
    }
    if (f.endsWith('/bronnen.json')) for (const b of d.bronnen ?? []) bronOud(f.replace(/^teksten\/(.+)\/bronnen\.json$/, 'reading/$1'), b, Array.isArray(b) ? b.slice(0, 2).join(', ') : b.naam ?? 'Bron');
  }

  for (const [id, namen] of zonderDatum) zet('bron', 'let', id, `Bij ${namen.length === 1 ? 'één bron' : `${namen.length} bronnen`} staat niet wanneer die is bekeken: ${namen.slice(0, 3).join('; ')}${namen.length > 3 ? ' en meer' : ''}.`);

  // 3. Tijdcodes bij de luisterlessen. De antwoorden van deze lessen staan bewust niet op de openbare website.
  let mp3 = null; try { mp3 = require('../server/winkel/mp3'); } catch { /* dan rekenen we met de opgeschreven tijd */ }
  for (const f of alleJson('luisteren')) {
    if (f.endsWith('overzicht.json')) continue;
    const d = lees(f), id = idVan(f), geluid = f.replace(/\.json$/, '.mp3'), nrs = new Set(), echt = maat(geluid) > 0 && mp3 ? mp3.duur(fs.readFileSync(path.join(wortel, geluid))) : null, duur = echt ?? tijdIn(d.opname);
    if (maat(geluid) <= 0) zet('bestand', 'fout', id, `De opname ${geluid} is er niet.`, f);
    if (echt && tijdIn(d.opname) !== null && Math.abs(echt - tijdIn(d.opname)) > 1500) zet('tijd', 'fout', id, `De opname duurt ${Math.round(echt / 1000)} seconden, maar er staat ${d.opname}.`, f);
    for (const v of d.vragen ?? []) {
      vragen++; if (nrs.has(v.nr)) zet('dubbel', 'fout', id, `Vraag ${v.nr} staat er twee keer in.`, f); nrs.add(v.nr);
      if (!Number.isFinite(v.van) || !Number.isFinite(v.tot)) zet('tijd', 'fout', id, `Vraag ${v.nr} heeft geen tijd.`, f); else if (v.van < 0 || v.tot <= v.van || (duur && v.tot > duur + 1000)) zet('tijd', 'fout', id, `De tijd bij vraag ${v.nr} valt buiten de opname.`, f);
    }
    for (const r of d.rondes ?? []) for (const n of r.vragen ?? []) if (!nrs.has(n)) zet('dubbel', 'fout', id, `Een luisterronde vraagt om vraag ${n}, maar die bestaat niet.`, f);
  }

  // 4. Feestdagen die elk jaar op een andere dag vallen, moeten een datum hebben voor de volgende keer
  if (maat('js/kalendergegevens.js') > 0) {
    const KALENDER = new Function(`${fs.readFileSync(path.join(wortel, 'js/kalendergegevens.js'), 'utf8')};return KALENDER;`)(), vandaag = nu.toISOString().slice(0, 10);
    for (const k of KALENDER) { if (k.data && !Object.values(k.data).some((d) => d >= vandaag)) zet('bron', 'let', 'kalender', `${k.naam}: vul de nieuwe datum in. De laatste datum is voorbij.`, 'js/kalendergegevens.js'); if (k.data && k.nagekeken) bronOud('kalender', k.nagekeken, k.naam); }
  }

  // 5. Wat bewust nog niet af is
  for (const f of alleJson('isk/talen')) { const d = lees(f); if (d.status === 'concept') zet('concept', 'let', 'isk', `Vertaling ${d.code}: nog niet nagekeken door een moedertaalspreker.`, f); }
  for (const f of alleJson('nieuws').filter((x) => x.startsWith('nieuws/voorbeeld/'))) { const d = lees(f); if (d.status === 'concept') zet('concept', 'let', 'nieuws', `De voorbeeldles “${d.titel}” is verzonnen en staat er als voorbeeld.`, f); }
  for (const m of lijst) if (m.stand === 'concept') zet('concept', 'let', m.id, 'Deze les staat op concept.');

  // 6. Wat een computer niet kan zien. Zet na het lezen "gelezen": "30 december 2026" in het lesbestand.
  const SOORTNAAM = { starter: 'starters en afsluiters', inval: 'invallessen', spel: 'spellen', project: 'projecten', film: 'filmlessen', literatuur: 'lessen literatuur', woorden: 'woordenlessen', examen: 'examenlessen', land: 'lessen over landen', les: 'complete lessen' };
  for (const [soort, n] of gelezen) if (n.klaar < n.alle) zet('vakdocent', 'let', soort, `${n.klaar} van de ${n.alle} ${SOORTNAAM[soort] ?? soort} zijn door een docent gelezen.`, `activiteiten/${soort}`);

  // 7. De pagina's zelf. Schetsen en proefpagina's doen niet mee.
  const paginas = fs.readdirSync(wortel).filter((f) => f.endsWith('.html') && !/^(voorstel|nakijken)/.test(f)), titels = new Map();
  for (const f of paginas) {
    const t = fs.readFileSync(path.join(wortel, f), 'utf8').replace(/<!--[\s\S]*?-->/g, ''), meld = (wat) => zet('pagina', 'fout', f, wat, f), titel = /<title>([^<]*)<\/title>/.exec(t)?.[1].trim();
    if (!/<html[^>]*\slang="[a-z]{2}/.test(t)) meld('Er staat niet in welke taal de pagina is.'); if (!titel) meld('De pagina heeft geen titel.');
    if (!/<meta name="description" content="[^"]{20,}"/.test(t)) meld('De pagina heeft geen beschrijving voor zoekmachines.'); if (!/<meta name="viewport"/.test(t)) meld('De pagina past zich niet aan een telefoon aan.');
    if (titel && !/noindex/.test(t) && !/js\/verhuisd\.js/.test(t)) { if (titels.has(titel)) zet('pagina', 'let', f, `Heeft dezelfde titel als ${titels.get(titel)}: “${titel}”.`, f); else titels.set(titel, f); }
    const nummers = [...t.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]); for (const n of new Set(nummers.filter((n, i) => nummers.indexOf(n) !== i))) zet('dubbel', 'fout', f, `Het nummer “${n}” staat twee keer op deze pagina.`, f);
    for (const [, adres] of t.matchAll(/\s(?:href|src)="([^"]*)"/g)) { if (adres.startsWith('#')) { if (adres.length > 1 && !nummers.includes(adres.slice(1)) && !/hub\.js|verhuisd\.js/.test(t) && !/<script/.test(t)) meld(`De link ${adres} gaat nergens heen.`); } else if (!/^(data:|\/)/.test(adres)) kijkBestand(f, adres, 'De link'); }
    for (const [beeld] of t.matchAll(/<img\b[^>]*>/g)) if (!/\salt="/.test(beeld)) meld('Een afbeelding heeft geen beschrijving (alt).');
  }

  // 8. Gaat er niets mee online dat besloten is? Git weet welke bestanden meegaan. Zonder Git slaan we deze stap over.
  let mee = null; try { mee = execFileSync('git', ['-c', 'core.quotepath=false', 'ls-files', '-co', '--exclude-standard'], { cwd: wortel, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).split('\n').filter(Boolean); } catch { /* geen Git */ }
  for (const f of new Set(openbaar ?? mee ?? [])) for (const [regel, waarom] of BESLOTEN) if (regel.test(f)) { zet('openbaar', 'fout', f, waarom, f); break; }

  const fout = new Set(punten.filter((p) => p.ernst === 'fout').map((p) => p.id)), let_ = new Set(punten.filter((p) => p.ernst === 'let').map((p) => p.id)), onvolledig = lijst.filter((m) => fout.has(m.id)).length;
  return {
    op: nu.toISOString(), git: Boolean(mee), soorten: Object.fromEntries(Object.entries(SOORTEN).map(([k, [naam, uitleg]]) => [k, { naam, uitleg, aantal: punten.filter((p) => p.soort === k).length }])),
    telling: { materiaal: lijst.length, klaar: lijst.length - onvolledig, onvolledig, letop: let_.size, lesbestanden: bestanden.length, vragen, bestanden: maten.size },
    // Een leesthema heeft vier niveaus. Een punt over het hele thema wijst naar het eerste niveau.
    punten: punten.map((p) => { const m = perId.get(p.id) ?? lijst.find((x) => x.id.startsWith(`${p.id}/`) && p.id.includes('/')); return { ...p, titel: m?.titel ?? { kalender: 'Kalender', isk: 'ISK English', nieuws: 'Ten Past News' }[p.id] ?? SOORTNAAM[p.id] ?? p.id, adres: m ? (m.delen ? `materiaal.html?id=${m.id}` : m.adres ?? '') : '' }; }),
  };
}

if (require.main === module) {
  const uit = controleer(path.join(__dirname, '..')), t = uit.telling;
  if (process.argv.includes('--json')) process.stdout.write(JSON.stringify(uit));
  else {
    console.log(`Nagekeken: ${t.materiaal} stukken materiaal, ${t.vragen} vragen, ${t.bestanden} bestanden en pagina’s.\nKlaar: ${t.klaar}. Onvolledig: ${t.onvolledig}.${uit.git ? '' : ' Git is er niet: welke bestanden online gaan, is niet gecontroleerd.'}`);
    if (process.argv.includes('--kort')) for (const p of uit.punten.filter((x) => x.ernst === 'fout').slice(0, 25)) console.log(`FOUT  ${p.id}: ${p.wat}`);
    else for (const [k, s] of Object.entries(uit.soorten)) { const hier = uit.punten.filter((p) => p.soort === k); console.log(`\n${s.naam}: ${hier.length || 'niets gevonden'}`); for (const p of hier.slice(0, 15)) console.log(`  ${p.ernst === 'fout' ? 'FOUT  ' : 'let op'} ${p.id}: ${p.wat}`); if (hier.length > 15) console.log(`  … en nog ${hier.length - 15}`); }
  }
  // Zo kan een ander programma zien of er een echte fout is.
  if (t.onvolledig || uit.punten.some((p) => p.ernst === 'fout')) process.exitCode = 1;
}

module.exports = { controleer, SOORTEN };
