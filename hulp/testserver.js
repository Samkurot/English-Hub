// Kleine testserver, alleen voor je eigen computer. Hoort niet bij de website zelf.
// Start hem met een dubbelklik op test-starten.cmd.

const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const map = path.join(__dirname, '..');
const soorten = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

const server = http.createServer((vraag, antwoord) => {
  const nietGevonden = () => {
    antwoord.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    antwoord.end('Niet gevonden');
  };

  let pad;
  try {
    pad = decodeURIComponent(new URL(vraag.url, 'http://localhost').pathname);
  } catch {
    return nietGevonden();
  }
  if (pad.endsWith('/')) pad += 'index.html';

  // Alleen bestanden uit deze map, en geen verborgen bestanden zoals .git.
  const bestand = path.join(map, pad);
  if (!bestand.startsWith(map + path.sep) || /[\\/]\./.test(pad)) return nietGevonden();

  fs.readFile(bestand, (fout, inhoud) => {
    if (fout) return nietGevonden();
    antwoord.writeHead(200, {
      'Content-Type': soorten[path.extname(bestand).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    antwoord.end(inhoud);
  });
});

let poort = 8080;
server.on('error', (fout) => {
  if (fout.code === 'EADDRINUSE' && poort < 8090) return luister(poort + 1);
  console.log('De testserver kan niet starten:', fout.message);
  process.exitCode = 1;
});

function luister(nummer) {
  poort = nummer;
  server.listen(poort, '127.0.0.1');   // 127.0.0.1 = alleen deze computer
}

server.on('listening', () => {
  const adres = `http://127.0.0.1:${poort}/`;
  console.log('English Hub draait nu op deze computer.');
  console.log(`Adres: ${adres}`);
  console.log('');
  console.log('Laat dit venster open tijdens het testen.');
  console.log('Klaar met testen? Sluit dan dit venster.');
  if (!process.argv.includes('--geen-browser')) exec(`start "" "${adres}"`);
});

luister(poort);
