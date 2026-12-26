'use strict';

// English Hub: zet klaar wat een server niet zelf kan maken voor de lessen in de bibliotheek.
//
//   voorbeelden   plaatjes van echte bladzijden voor de leerling, en van een dia
//   leerling      de handouts van Writing zonder de antwoorden (pdf en Word)
//
// Starten:  node hulp/collectie-maken.js
// Alleen op Windows: we gebruiken de browser Edge en de pdf-lezer die in Windows zitten. Er wordt niets geïnstalleerd en niets verstuurd.
// Alles komt in de map <gegevens van English Hub>\collectie. Dat is nooit een map van de website.
// Heb je een les veranderd? Start dit dan opnieuw. Alleen wat is veranderd, wordt opnieuw gemaakt.

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const Bronnen = require('../server/winkel/bronnen');
const { website, hoofdmap } = require('../server/instellingen');

const MAP = path.join(hoofdmap, 'collectie'), LIJST = path.join(MAP, 'collectie.json');
const EDGE = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].map((m) => path.join(m ?? '', 'Microsoft/Edge/Application/msedge.exe')).find((p) => fs.existsSync(p));
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
const naam = (b) => b.sleutel.replaceAll('/', '-');

// ---------- Een klein servertje, alleen voor deze computer, zodat de browser de bladen kan openen ----------

const SOORT = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const servertje = () => new Promise((goed) => {
  const s = http.createServer((vraag, antwoord) => {
    const pad = path.normalize(path.join(website, decodeURIComponent(new URL(vraag.url, 'http://x').pathname)));
    if (!pad.startsWith(website + path.sep) || !SOORT[path.extname(pad)] || !fs.existsSync(pad)) return antwoord.writeHead(404).end();
    antwoord.writeHead(200, { 'Content-Type': SOORT[path.extname(pad)] }).end(fs.readFileSync(pad));
  }).listen(0, '127.0.0.1', () => goed(s));
});

// ---------- Een onzichtbare browser ----------

async function browser() {
  if (!EDGE) throw new Error('Microsoft Edge is niet gevonden op deze computer.');
  const profiel = fs.mkdtempSync(path.join(os.tmpdir(), 'englishhub-'));
  const proces = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profiel}`, '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const adres = await new Promise((goed, fout) => { let t = ''; proces.stderr.on('data', (d) => { t += d; const m = t.match(/DevTools listening on (ws:\S+)/); if (m) goed(m[1]); }); setTimeout(() => fout(new Error('De browser start niet.')), 20000).unref(); });
  const lijn = new WebSocket(adres), open = new Map(); let teller = 0;
  await new Promise((r) => lijn.addEventListener('open', r, { once: true }));
  lijn.addEventListener('message', ({ data }) => { const b = JSON.parse(data); if (!b.id) return; const { goed, fout } = open.get(b.id); open.delete(b.id); if (b.error) fout(new Error(b.error.message)); else goed(b.result); });
  const stuur = (method, params = {}, sessionId) => new Promise((goed, fout) => { open.set(++teller, { goed, fout }); lijn.send(JSON.stringify({ id: teller, method, params, sessionId })); });
  const { targetId } = await stuur('Target.createTarget', { url: 'about:blank' }), { sessionId } = await stuur('Target.attachToTarget', { targetId, flatten: true });
  const doe = (m, p) => stuur(m, p, sessionId);
  await doe('Runtime.enable'); await doe('Page.enable');
  const js = async (code) => { const r = await doe('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'fout in de browser'); return r.result.value; };
  return {
    doe, js,
    async naar(url, klaar) { await doe('Page.navigate', { url }); for (let i = 0; i < 300; i++) { await wacht(50); if (await js(`document.readyState === 'complete' && (${klaar})`).catch(() => false)) return; } throw new Error(`Deze bladzijde laadt niet: ${url}`); },
    async sluit() { await stuur('Browser.close').catch(() => {}); await Promise.race([new Promise((r) => proces.on('exit', r)), wacht(5000)]); try { fs.rmSync(profiel, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows ruimt deze tijdelijke map later zelf op */ } },
  };
}

// ---------- De handouts van Writing, zonder antwoorden ----------

// De knop "Word" op het blad maakt het bestand. Wij vangen het op in plaats van het te downloaden.
const VANG_WORD = `new Promise((goed) => { const oud = URL.createObjectURL; URL.createObjectURL = (blob) => { URL.createObjectURL = oud; const lees = new FileReader(); lees.onload = () => goed(lees.result.split(',')[1]); lees.readAsDataURL(blob); return 'about:blank#'; }; HTMLAnchorElement.prototype.click = function () {}; [...document.querySelectorAll('.schermbalk button')].at(-1).click(); })`;
async function maakLeerling(b, scherm, basis) {
  await scherm.naar(`${basis}hulp/schrijfblad.html?les=${b.module}&antwoorden=uit`, 'document.body.dataset.klaar === "ja" && document.fonts.status === "loaded"');
  if (/Possible answers/i.test(await scherm.js('document.body.innerText'))) throw new Error('In de leerlingversie staan toch antwoorden.');
  const word = Buffer.from(await scherm.js(VANG_WORD), 'base64');
  const { data } = await scherm.doe('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, generateTaggedPDF: true });
  fs.writeFileSync(path.join(MAP, 'leerling', `${b.module}.docx`), word); fs.writeFileSync(path.join(MAP, 'leerling', `${b.module}.pdf`), Buffer.from(data, 'base64'));
}

// ---------- De plaatjes ----------

// De eerste twee bladzijden voor de leerling. Bij grammatica slaan we het voorblad over, en kiezen we twee verschillende werkbladen.
function bladen(b) {
  if (b.collectie !== 'grammar') return { pad: b.collectie === 'writing' ? path.join(MAP, 'leerling', `${b.module}.pdf`) : Bronnen.op(b.bestanden[0].pad), nummers: [1, 2] };
  const pad = Bronnen.op(b.bestanden[0].pad), nummers = Bronnen.leerlingBladen(fs.readFileSync(pad)).map((i) => i + 1);
  return { pad, nummers: [nummers[0], nummers[2]] };
}
const bijschrift = (b, i) => (b.collectie === 'grammar' ? `Een bladzijde uit de werkbladen (${i + 1} van 2)` : b.collectie === 'reading' ? ['De eerste bladzijde van de leesles', 'De tweede bladzijde van de leesles'][i] : ['De eerste bladzijde van de handout', 'De tweede bladzijde van de handout'][i]);
// Een plaatje klein maken voor op de website. Zo laadt de bibliotheek snel, ook op een telefoon.
const alsJpg = (inhoud, soort, breed, kwaliteit) => `(async () => { const p = new Image(); p.src = ${JSON.stringify(`data:image/${soort};base64,${inhoud.toString('base64')}`)}; await p.decode(); const c = document.createElement('canvas'), deel = Math.min(1, ${breed} / p.naturalWidth); c.width = Math.round(p.naturalWidth * deel); c.height = Math.round(p.naturalHeight * deel); const k = c.getContext('2d'); k.fillStyle = '#fff'; k.fillRect(0, 0, c.width, c.height); k.imageSmoothingQuality = 'high'; k.drawImage(p, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', ${kwaliteit}).split(',')[1]; })()`;
const maakPlaten = (regels) => new Promise((goed, fout) => {
  const lijst = path.join(MAP, `lijst-${process.pid}-${regels[0].split('|')[2].split(/[\\/]/).pop()}.txt`);
  fs.writeFileSync(lijst, regels.join('\r\n'));
  const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'collectie-platen.ps1'), '-lijst', lijst], { stdio: ['ignore', 'ignore', 'pipe'] });
  let t = ''; p.stderr.on('data', (d) => { t += d; });
  p.on('exit', (code) => { fs.unlinkSync(lijst); if (code) fout(new Error(t.slice(0, 400))); else goed(); });
});

async function maakAlles() {
  for (const m of ['voorbeelden', 'leerling']) fs.mkdirSync(path.join(MAP, m), { recursive: true });
  let klaar = {}; try { klaar = JSON.parse(fs.readFileSync(LIJST, 'utf8')); } catch { /* de eerste keer is er nog geen lijst */ }
  const van = (b) => Object.fromEntries([...(b.collectie === 'writing' ? b.json.slice(0, 1) : []), b.bestanden[0].pad, b.plaat].filter((p) => p && Bronnen.is(p)).map((p) => [p, Bronnen.afdrukVan(p)]));
  const werk = Bronnen.alle().map((b) => ({ b, van: van(b) })).filter(({ b, van: v }) => JSON.stringify(klaar[b.sleutel]?.van) !== JSON.stringify(v) || !klaar[b.sleutel].platen.every((p) => fs.existsSync(path.join(MAP, 'voorbeelden', p.bestand))));
  if (!werk.length) return console.log('Alles stond al klaar.');
  console.log(`${werk.length} lessen hebben nieuwe voorbeelden nodig. Dit duurt een paar minuten.`);

  const server = await servertje(), basis = `http://127.0.0.1:${server.address().port}/`, scherm = await browser();
  try {
    const nieuw = [], regels = [];
    for (const { b, van: v } of werk) {
      if (b.collectie === 'writing') await maakLeerling(b, scherm, basis);
      const { pad, nummers } = bladen(b), platen = [];
      nummers.forEach((n, i) => { const bestand = `${naam(b)}-${i + 1}.jpg`; regels.push(`${path.win32.normalize(pad)}|${n}|${path.join(MAP, 'voorbeelden', bestand)}`); platen.push({ bestand, tekst: bijschrift(b, i) }); });
      if (b.plaat && Bronnen.is(b.plaat)) {
        // Van elke PowerPoint hebben we al een dia als plaatje. We maken er een jpg van, want dat soort bestand kent de bibliotheek.
        const bestand = `${naam(b)}-dia.jpg`, jpg = await scherm.js(alsJpg(fs.readFileSync(Bronnen.op(b.plaat)), 'webp', 760, 0.86));
        fs.writeFileSync(path.join(MAP, 'voorbeelden', bestand), Buffer.from(jpg, 'base64')); platen.push({ bestand, tekst: 'Een dia uit de PowerPoint' });
      }
      nieuw.push([b.sleutel, { van: v, platen }]);
    }
    // Vier tegelijk gaat sneller. Regels van dezelfde pdf blijven bij elkaar.
    const delen = [[], [], [], []]; regels.forEach((r, i) => delen[Math.floor(i / 2) % 4].push(r));
    await Promise.all(delen.filter((d) => d.length).map(maakPlaten));
    for (const r of regels) { const pad = r.split('|')[2]; fs.writeFileSync(pad, Buffer.from(await scherm.js(alsJpg(fs.readFileSync(pad), 'jpeg', 760, 0.74)), 'base64')); }
    for (const [sleutel, v] of nieuw) klaar[sleutel] = v;
    fs.writeFileSync(LIJST, JSON.stringify(klaar, null, 1));
    console.log(`Klaar: ${regels.length} plaatjes van bladzijden, bij ${nieuw.length} lessen. Ze staan in ${MAP}`);
  } finally { await scherm.sluit(); server.close(); }
}

module.exports = { MAP, LIJST, browser, maakPlaten, alsJpg };
if (require.main === module) maakAlles().catch((fout) => { console.error(fout.message); process.exitCode = 1; });
