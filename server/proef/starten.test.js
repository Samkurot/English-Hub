'use strict';

// Twee keer op klas-starten klikken: de tweede keer zegt alleen dat English Hub al aan staat. Staat er een ander programma op de poort, dan blijft het een fout.
// De server draait hier als een echt programma, met een database in het geheugen.

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const draait = new Set();
after(() => { for (const p of draait) p.kill(); });
const vrij = () => new Promise((goed) => { const s = http.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => goed(port)); }); });
function start(poort) {
  const p = spawn(process.execPath, [path.join(__dirname, '..', 'start.js'), '--geen-browser'], { env: { ...process.env, ENGLISH_HUB_STAND: 'proef', ENGLISH_HUB_DATABASE: ':memory:', ENGLISH_HUB_POORT: String(poort), ENGLISH_HUB_ADRES: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  draait.add(p); let uitvoer = ''; const wachters = [];
  for (const kant of [p.stdout, p.stderr]) kant.on('data', (d) => { uitvoer += d; for (const [wat, goed] of wachters) if (uitvoer.includes(wat)) goed(); });
  const klaar = new Promise((goed) => p.on('exit', (code) => { draait.delete(p); goed({ code, uitvoer }); }));
  return { klaar, zegt: (wat) => Promise.race([new Promise((goed) => { wachters.push([wat, goed]); if (uitvoer.includes(wat)) goed(); }), klaar.then(() => { throw Error(`gestopt voordat hij “${wat}” zei: ${uitvoer}`); })]), stop: () => { p.kill(); return klaar; } };
}

test('Draait English Hub al, dan stopt de tweede netjes en blijft de eerste aan', async () => {
  const poort = await vrij(), een = start(poort); await een.zegt('Laat dit venster open');
  const twee = await start(poort).klaar;
  assert.equal(twee.code, 0, twee.uitvoer); assert.match(twee.uitvoer, /English Hub staat al aan/); assert.doesNotMatch(twee.uitvoer, /bezet|De database staat in/);
  assert.equal((await fetch(`http://127.0.0.1:${poort}/`)).status, 200);
  await een.stop();
});

test('Staat er een ander programma op de poort, dan zegt hij dat de poort bezet is', async () => {
  const ander = http.createServer((v, a) => a.end('{"iets":"anders"}')); await new Promise((goed) => ander.listen(0, '127.0.0.1', goed));
  try { const uit = await start(ander.address().port).klaar; assert.equal(uit.code, 1); assert.match(uit.uitvoer, /is al bezet/); assert.doesNotMatch(uit.uitvoer, /staat al aan\. Je hoeft/); } finally { ander.close(); }
});
