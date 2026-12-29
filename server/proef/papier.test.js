'use strict';

// Test van het printen: elke printknop geeft een blad met iets erop, en geen leeg blad.
//   node --test server/proef/papier.test.js
// De test opent de website in een onzichtbare Edge of Chrome, klikt op de knop en maakt een pdf. Er komt niets uit je printer.
// Staat er geen Edge of Chrome op de computer? Dan slaat de test zichzelf over.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const wortel = path.join(__dirname, '../..');
const programma = [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean).flatMap((m) => ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe'].map((p) => path.join(m, p))).find((p) => fs.existsSync(p));
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2' };
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
let server, proces, profiel, stuur, sessie, adres;

before(async () => {
  if (!programma) return;
  server = http.createServer((vraag, antwoord) => {   // alleen gewone bestanden uit de map van de website
    const pad = path.normalize(path.join(wortel, decodeURIComponent(new URL(vraag.url, 'http://x').pathname)));
    if (!pad.startsWith(wortel + path.sep) || !fs.existsSync(pad) || !fs.statSync(pad).isFile()) { antwoord.writeHead(404).end(); return; }
    antwoord.writeHead(200, { 'content-type': TYPE[path.extname(pad).slice(1)] ?? 'application/octet-stream' }); fs.createReadStream(pad).pipe(antwoord);
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); }); adres = `http://127.0.0.1:${server.address().port}/`;
  profiel = fs.mkdtempSync(path.join(os.tmpdir(), 'papier-'));
  proces = spawn(programma, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profiel}`, '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = new WebSocket(await new Promise((goed, mis) => { let t = ''; proces.stderr.on('data', (d) => { t += d; const m = /DevTools listening on (ws:\S+)/.exec(t); if (m) goed(m[1]); }); setTimeout(() => mis(new Error('De browser start niet.')), 20000).unref(); }));
  await new Promise((r) => { ws.addEventListener('open', r, { once: true }); }); let nr = 0; const open = new Map();
  ws.addEventListener('message', ({ data }) => { const b = JSON.parse(data), v = open.get(b.id); if (!v) return; open.delete(b.id); if (b.error) v.mis(new Error(b.error.message)); else v.goed(b.result); });
  stuur = (method, params = {}) => new Promise((goed, mis) => { nr += 1; open.set(nr, { goed, mis }); ws.send(JSON.stringify({ id: nr, method, params, sessionId: sessie })); });
  const { targetId } = await stuur('Target.createTarget', { url: 'about:blank' }); ({ sessionId: sessie } = await stuur('Target.attachToTarget', { targetId, flatten: true }));
  await stuur('Page.enable'); await stuur('Page.addScriptToEvaluateOnNewDocument', { source: 'window.geprint = 0; window.print = () => { window.geprint += 1; dispatchEvent(new Event("beforeprint")); };' });   // een lespagina vult het blad pas bij dat signaal
});
after(async () => {
  if (!proces) return; const weg = new Promise((r) => { proces.on('exit', r); }); sessie = undefined; stuur('Browser.close').catch(() => {}); await Promise.race([weg, wacht(5000)]); server.close(); server.closeAllConnections();
  try { fs.rmSync(profiel, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows houdt het mapje soms nog even vast */ }
});

const js = async (code) => (await stuur('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true })).result.value;
// Wacht tot de knop er staat, en klik. Zo hangt de test niet af van een snelle of trage computer.
async function klik(tekst) {
  const code = `(() => { const k = [...document.querySelectorAll('main button')].find((x) => x.offsetParent && !x.disabled && x.textContent.trim().startsWith(${JSON.stringify(tekst)})); k?.click(); return Boolean(k); })()`;
  for (let i = 0; i < 100; i += 1) { if (await js(code)) return; await wacht(60); } throw new Error(`De knop “${tekst}” is er niet.`);
}
async function drukAf(pagina, ...knoppen) {
  await stuur('Page.navigate', { url: 'about:blank' }); await stuur('Page.navigate', { url: adres + pagina });
  for (const k of knoppen) await klik(k);
  for (let i = 0; i < 100 && !(await js('window.geprint')); i += 1) await wacht(60);
  assert.equal(await js('window.geprint'), 1, `${pagina}: “${knoppen.at(-1)}” opent het printvenster`);
  await stuur('Emulation.setEmulatedMedia', { media: 'print' });
  const zicht = await js(`(() => { const zie = (e) => e.checkVisibility() && e.getBoundingClientRect().height > 2; const loop = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let tekst = ''; while (loop.nextNode()) if (loop.currentNode.data.trim() && zie(loop.currentNode.parentElement)) tekst += loop.currentNode.data.trim() + ' '; return { tekst, balken: [...document.querySelectorAll('header.kop, body > footer')].filter(zie).length }; })()`);
  await stuur('Emulation.setEmulatedMedia', { media: '' });
  assert.ok(zicht.tekst.length > 60, `${pagina}: het blad van “${knoppen.at(-1)}” is leeg`); assert.equal(zicht.balken, 0, `${pagina}: het menu of de onderste balk staat op papier`);
  return zicht.tekst;
}
const papier = (naam, werk) => test(naam, { skip: !programma && 'Er is geen Edge of Chrome gevonden.' }, werk);

papier('P1 de hulpmiddelen: leerlingblad en antwoordblad staan apart op papier', async () => {
  const VOORBEELD = 'Vul een voorbeeld in';
  for (const [tool, maak, leerling, docent] of [['crossword', 'Maak de puzzel', 'Print de puzzel', 'Print de oplossing'], ['word-search', 'Maak de puzzel', 'Print de puzzel', 'Print de oplossing'], ['cloze-test', 'Maak het blad', 'Print het leerlingblad', 'Print de antwoorden'], ['sentence-scrambler', 'Maak', 'Print het leerlingblad', 'Print de antwoorden'], ['bingo', 'Maak de kaarten', 'Print de kaarten', 'Print de afroeplijst']]) {
    const a = await drukAf(`tool.html?tool=${tool}`, VOORBEELD, maak, leerling), b = await drukAf(`tool.html?tool=${tool}`, VOORBEELD, maak, docent);
    assert.ok(!a.includes('Voor de docent'), `${tool}: het docentblad zit niet bij de leerlingen`); assert.ok(b.includes('Voor de docent'), `${tool}: op het docentblad staat voor wie het is`);
  }
  assert.match(await drukAf('tool.html?tool=rubric-builder', 'Voorbeeld voor spreken', 'Print de rubric'), /Criterion/);
});

papier('P2 woordenlijst, les, nieuwsles en Mijn les', async () => {
  assert.match(await drukAf('woordenlijst.html?lijst=idioms', 'Print de woordenlijst'), /a piece of cake/);
  const les = 'materiaal.html?id=les/technology-everyday-life', klas = await drukAf(les, 'Print het leerlingblad'), docent = await drukAf(les, 'Print het docentblad');
  assert.ok(!/Antwoorden|Voor de docent/.test(klas), 'geen antwoorden op het leerlingblad'); assert.notEqual(klas, docent);
  assert.match(await drukAf('ten-past-news.html', 'Print werkblad'), /Which headline would you publish/);
  await stuur('Page.navigate', { url: `${adres}mijn-les.html` }); for (let i = 0; i < 100 && !(await js('typeof MijnLes === "object" && Boolean(document.querySelector(".planresultaten"))')); i += 1) await wacht(60);
  await js('MijnLes.wijzig((l) => { l.titel = "Proefles"; l.delen = [{ id: "starter/emoji-challenge-a1", min: 5 }]; })');
  assert.match(await drukAf('mijn-les.html', 'Leerlingpakket'), /Proefles/); assert.match(await drukAf('mijn-les.html', 'Docentpakket'), /Proefles/);
});
