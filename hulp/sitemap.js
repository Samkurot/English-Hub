'use strict';

// Maakt sitemap.xml: de lijst met pagina's voor zoekmachines zoals Google.
//
// Je hoeft dit script niet zelf te starten. hulp/materiaal-lijst.js doet dat vanzelf mee.
// In de lijst staan alleen openbare pagina's. Beheer, het digibord en Mijn les staan er bewust niet in.
//
// Krijgt de website een eigen adres? Verander dan ADRES hieronder en start: node hulp/materiaal-lijst.js

const fs = require('node:fs');
const path = require('node:path');

const ADRES = 'https://samkurot.github.io/English-Hub/';
const VAST = ['index.html', 'resources.html', 'grammar.html', 'reading.html', 'listening.html', 'writing.html', 'speaking.html', 'vocabulary.html', 'starters.html', 'inval.html', 'film.html', 'literatuur.html', 'kalender.html', 'landen.html', 'world-desk.html', 'projecten.html', 'examens.html', 'spellen.html', 'tools.html', 'grade-studio.html', 'ten-past-news.html', 'isk.html', 'vocational.html', 'taaldorp.html', 'prijzen.html', 'fotos.html'];

function maak(lijst) {
  const veilig = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), regel = (adres, sinds) => `  <url><loc>${veilig(new URL(adres === 'index.html' ? './' : adres, ADRES).href)}</loc>${sinds ? `<lastmod>${sinds}</lastmod>` : ''}</url>`;
  const adressen = new Map(VAST.map((f) => [f, null])); for (const x of lijst) { const adres = x.delen ? `materiaal.html?id=${x.id}` : x.adres; if (adres && !/#|^(mijn-les|present)\.html/.test(adres) && !adressen.has(adres)) adressen.set(adres, x.sinds); }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...adressen].map(([a, s]) => regel(a, s)).join('\n')}\n</urlset>\n`;
}
const schrijf = (wortel, lijst) => fs.writeFileSync(path.join(wortel, 'sitemap.xml'), maak(lijst));

module.exports = { ADRES, VAST, maak, schrijf };
