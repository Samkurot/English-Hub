'use strict';

// English Hub: een lesmap met luisterlessen inlezen, zoals English-Hub-Listening-3BK, English-Hub-Listening-A2-19-21 of English-Hub-A1-Lang.
//
//   node hulp/luisterlessen-lezen.js                       zoekt de map zelf, naast de projectmap en op de gewone plekken in Windows
//   node hulp/luisterlessen-lezen.js "C:\pad\naar\de\map"  leest precies deze map
//   node hulp/luisterlessen-lezen.js --alleen-kijken       controleert alles en verandert niets
//   node hulp/luisterlessen-lezen.js --logo                zet het logo op luisterlessen die al in de bibliotheek staan (ook met --alleen-kijken)
//
// De lessen komen binnen als concept. Niemand ziet ze, tot jij ze in het beheer publiceert.
// Nog een keer starten geeft nooit een dubbele les, en verandert niets aan wat jij zelf hebt aangepast. De map zelf verandert niet.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const woorden = process.argv.slice(2), vlag = (naam) => woorden.includes(naam), invoer = woorden.find((w) => !w.startsWith('--')) ?? null;
const Luisterlessen = require('../server/winkel/luisterlessen');

// ---------- Plaatjes van het werkblad, voor op de lespagina ----------

async function maakVoorbeelden(werk) {
  const { MAP, LIJST, browser, maakPlaten, alsJpg } = require('./collectie-maken');
  if (!werk.length || process.platform !== 'win32') return 0;
  fs.mkdirSync(path.join(MAP, 'voorbeelden'), { recursive: true });
  const { kijkInInhoud } = require('../server/winkel/pakket'), regels = [], nieuw = [], kladmap = fs.mkdtempSync(path.join(os.tmpdir(), 'eh-voorbeeld-'));
  for (const l of werk) {
    // Is het logo op de kopie vervangen? Dan maken we het plaatje van die kopie, en niet van het bestand in de lesmap.
    const bron = l.met ? path.join(kladmap, `${l.id}.pdf`) : l.pad; if (l.met) fs.writeFileSync(bron, l.met);
    const aantal = kijkInInhoud(fs.readFileSync(bron), 'pdf').paginas ?? 1, platen = [];
    for (let n = 1; n <= Math.min(2, aantal); n++) { const bestand = `${l.id}-${n}.jpg`; regels.push(`${path.win32.normalize(bron)}|${n}|${path.join(MAP, 'voorbeelden', bestand)}`); platen.push({ bestand, tekst: `${n === 1 ? 'De eerste' : 'De tweede'} bladzijde van het werkblad` }); }
    nieuw.push([l.sleutel, { van: { pdf: l.afdruk }, platen }]);
  }
  try { await maakPlaten(regels); } finally { fs.rmSync(kladmap, { recursive: true, force: true }); }
  const scherm = await browser();
  try { for (const r of regels) { const pad = r.split('|')[2]; fs.writeFileSync(pad, Buffer.from(await scherm.js(alsJpg(fs.readFileSync(pad), 'jpeg', 760, 0.74)), 'base64')); } } finally { await scherm.sluit(); }
  let klaar = {}; try { klaar = JSON.parse(fs.readFileSync(LIJST, 'utf8')); } catch { /* er was nog geen lijst */ }
  for (const [sleutel, v] of nieuw) klaar[sleutel] = v;
  fs.writeFileSync(LIJST, JSON.stringify(klaar, null, 1));
  return regels.length;
}

(async () => {
  if (vlag('--alleen-voorbeelden')) { await maakVoorbeelden(Luisterlessen.voorVoorbeelden(invoer)); return; }
  // Dezelfde database als de server. Die moet al een keer gestart zijn, anders is er nog geen eigenaar.
  const Rechten = require('../server/admin/rechten');
  let eigenaar = null; try { eigenaar = Rechten.eigenaren()[0]; } catch { /* de database is nog leeg */ }
  if (!eigenaar) { console.log('Start eerst een keer de schoolserver. Dan is er een eigenaar bij wie de lessen horen.'); process.exitCode = 1; return; }

  if (vlag('--logo')) {
    const werk = Luisterlessen.zonderLogo();
    for (const l of werk) console.log(`  ${l.titel}: ${l.delen.length} bestanden${l.online ? l.klaar ? ', staat online' : ', staat online en er staat nog een wijziging open' : ', concept'}`);
    if (!werk.length) { console.log('Op alle luisterlessen in de bibliotheek staat het logo al.'); return; }
    if (vlag('--alleen-kijken')) { console.log('Er is niets veranderd.'); return; }
    const bladen = werk.map((l) => [l, l.delen.find((d) => d.rol === 'werkblad-pdf')]).filter(([, d]) => d).map(([l, d]) => ({ sleutel: l.sleutel, id: l.sleutel.split('/').pop(), titel: l.titel, met: d.inhoud, afdruk: d.afdruk }));
    try { const n = await maakVoorbeelden(bladen); if (n) console.log(`${n} voorbeeldplaatjes gemaakt.`); } catch (fout) { console.log(`De voorbeeldplaatjes zijn niet gelukt (${fout.message.slice(0, 120)}). De oude blijven staan.`); }
    const uit = Luisterlessen.zetLogos({ id: eigenaar });
    console.log(`Klaar: het logo staat op ${uit.reduce((n, l) => n + l.bestanden, 0)} bestanden van ${uit.length} lessen.`);
    for (const l of uit) if (l.open) console.log(`  ${l.titel}: hier stond nog een wijziging van jou open. Publiceer deze les zelf in het beheer.`);
    return;
  }

  const gevonden = invoer ? [invoer] : Luisterlessen.stand().plekken;
  if (!gevonden.length) { console.log(`Er is geen lesmap gevonden.\nPak de zip uit naast de projectmap, of in Downloads. Zo heet de map bijvoorbeeld:\n  ${Luisterlessen.stand().advies}\nOf geef de plek mee: node hulp/luisterlessen-lezen.js "C:\\pad\\naar\\${Luisterlessen.NAAM}"`); process.exitCode = 1; return; }
  if (gevonden.length > 1) { console.log(`Er zijn meer lesmappen gevonden. Kies er zelf een:\n${gevonden.map((m) => `  node hulp/luisterlessen-lezen.js "${m}"`).join('\n')}`); process.exitCode = 1; return; }

  const WAT = { nieuw: 'nieuw', aanvullen: 'er ontbreekt iets', veranderd: 'de bron is anders', zelfde: 'staat er al', dubbel: 'lijkt op een andere les', fout: 'NIET GOED' };
  const k = Luisterlessen.kijk(gevonden[0]);
  console.log(`Lesmap: ${k.map}`);
  for (const l of k.rijen) { console.log(`  ${l.titel}  (${l.voor}, opname ${l.opname}, ${l.bestanden} bestanden): ${WAT[l.stand]}`); for (const f of [...l.fout, ...l.let_op.map((t) => `Let op: ${t}`)]) console.log(`      ${f}`); }
  if (k.logos) console.log(`  Logo: op ${k.logos} bestanden zetten we bij het inlezen het logo van de website. De lesmap verandert niet.`);
  if (vlag('--alleen-kijken')) { console.log('Er is niets veranderd.'); return; }
  if (!k.goed) { console.log('Er is geen les die we kunnen inlezen.'); process.exitCode = 1; return; }

  try { const n = await maakVoorbeelden(Luisterlessen.voorVoorbeelden(k.map)); if (n) console.log(`${n} voorbeeldplaatjes gemaakt.`); } catch (fout) { console.log(`De voorbeeldplaatjes zijn niet gelukt (${fout.message.slice(0, 120)}). Je kunt ze zelf toevoegen in het beheer.`); }
  const uit = Luisterlessen.lees({ id: eigenaar }, k.map);
  console.log(`Klaar: ${Luisterlessen.zin(uit)}.${uit.nieuw.length ? ' Bekijk ze in het beheer, bij “Lessen en pakketten”.' : ''}`);
  for (const l of [...uit.nieuw, ...uit.aangevuld]) for (const t of l.let_op) console.log(`  ${l.titel}: ${t}`);
  if (uit.fouten.length) process.exitCode = 1;
})().catch((fout) => { console.error(fout.nl ?? fout.message); process.exitCode = 1; });
