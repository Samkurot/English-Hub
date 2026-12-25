'use strict';

// Voor de tests: een echte server in een eigen programma, met een database op schijf in een tijdelijke map.
// Daarna is er niets meer van over. Deze tests komen dus nooit aan jouw eigen gegevens.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn, execFile } = require('node:child_process');

const ADRES = 'https://engels.school.example';

const map = fs.mkdtempSync(path.join(os.tmpdir(), 'englishhub-proef-'));
const pakketten = require('../instellingen').hoofdmap;
const draait = new Set();
let poort = 46000 + (process.pid % 2000);

// Start de server zoals bij een hosting. "extra" zijn de instellingen.
async function startEcht(naam, extra = {}) {
  const data = path.join(map, naam);
  fs.mkdirSync(data, { recursive: true });
  // De inlogbibliotheek hoeft niet voor elke test opnieuw te worden opgehaald
  if (fs.existsSync(path.join(pakketten, 'pakketten')) && !fs.existsSync(path.join(data, 'pakketten'))) fs.symlinkSync(path.join(pakketten, 'pakketten'), path.join(data, 'pakketten'), 'junction');
  const mijn = poort++;
  const schoon = Object.fromEntries(Object.entries(process.env).filter(([n]) => !/^(ENGLISH_HUB|MS_|PORT$|NODE_TEST)/.test(n)));
  const programma = spawn(process.execPath, [path.join(__dirname, '..', 'start.js')], { env: { ...schoon, ENGLISH_HUB_STAND: 'school', ENGLISH_HUB_DATA: data, ENGLISH_HUB_PROXY: '1', PORT: String(mijn), ...extra } });
  let uitvoer = '';
  for (const kant of [programma.stdout, programma.stderr]) kant.on('data', (d) => { uitvoer += d; });
  const klaar = new Promise((goed) => programma.on('exit', (code) => { draait.delete(programma); goed(code); }));
  draait.add(programma);
  const koekjes = new Map();
  // Vraagt iets zoals een browser dat via de hosting doet
  const vraag = (methode, pad, inhoud, { host = extra.ENGLISH_HUB_STAND === 'proef' ? `127.0.0.1:${mijn}` : 'engels.school.example', ip = '203.0.113.7', koppen = {} } = {}) => new Promise((goed, mis) => {
    const lijf = methode === 'GET' ? null : JSON.stringify(inhoud ?? {});
    const q = http.request({ port: mijn, host: '127.0.0.1', method: methode, path: pad, headers: { host, 'x-forwarded-for': ip, cookie: [...koekjes].map(([n, w]) => `${n}=${w}`).join('; '), ...(lijf && { 'content-type': 'application/json', 'content-length': Buffer.byteLength(lijf), 'x-english-hub': '1', origin: extra.ENGLISH_HUB_STAND === 'proef' ? `http://127.0.0.1:${mijn}` : ADRES }), ...koppen } }, (a) => {
      const stukken = [];
      a.on('data', (d) => stukken.push(d));
      a.on('end', () => {
        for (const koek of a.headers['set-cookie'] ?? []) { const [, n, w] = koek.match(/^([^=]+)=([^;]*)/); if (w) koekjes.set(n, w); else koekjes.delete(n); }
        const blok = Buffer.concat(stukken);
        let uit = blok.toString('utf8');
        try { uit = JSON.parse(uit); } catch { /* geen JSON */ }
        goed({ status: a.statusCode, koppen: a.headers, uit, blok });
      });
    });
    q.on('error', mis);
    q.end(lijf);
  });
  for (let i = 0; i < 200 && draait.has(programma); i++) { try { await vraag('GET', '/gezond'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  return { vraag, koekjes, data, klaar, uitvoer: () => uitvoer, stop: async () => { programma.kill(); await klaar; } };
}
async function opruimen() {
  for (const programma of draait) programma.kill();
  await new Promise((r) => setTimeout(r, 300));
  for (const naam of fs.readdirSync(map)) try { fs.unlinkSync(path.join(map, naam, 'pakketten')); } catch { /* geen koppeling */ }
  fs.rmSync(map, { recursive: true, force: true, maxRetries: 5 });
}

// Een opdracht van server/beheer.js, zoals je die in PowerShell typt
const typ = (naam, opdracht, extra = {}) => new Promise((klaar) => {
  const schoon = Object.fromEntries(Object.entries(process.env).filter(([n]) => !/^(ENGLISH_HUB|MS_|PORT$|NODE_TEST)/.test(n)));
  execFile(process.execPath, [path.join(__dirname, '..', 'beheer.js'), ...opdracht], { env: { ...schoon, ENGLISH_HUB_STAND: 'school', ENGLISH_HUB_DATA: path.join(map, naam), ...extra } }, (fout, uit, mis) => klaar({ gelukt: !fout, tekst: uit + mis }));
});

module.exports = { ADRES, map, startEcht, typ, opruimen };
