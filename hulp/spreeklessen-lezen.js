'use strict';

// English Hub: een lesmap met spreekopdrachten inlezen, zoals English-Hub-Speaking-A2.
//
//   node hulp/spreeklessen-lezen.js                       zoekt de map zelf, naast de projectmap en op de gewone plekken in Windows
//   node hulp/spreeklessen-lezen.js "C:\pad\naar\de\map"  leest precies deze map
//   node hulp/spreeklessen-lezen.js --alleen-kijken       controleert alles en verandert niets
//   node hulp/spreeklessen-lezen.js --online              zet nieuwe opdrachten meteen online. Dat kan alleen in de testomgeving.
//
// Zonder --online komen de opdrachten binnen als concept. Niemand ziet ze, tot jij ze in het beheer publiceert.
// Nog een keer starten geeft nooit een dubbele opdracht, en verandert niets aan wat jij zelf hebt aangepast. De map zelf verandert niet.

const path = require('node:path');

const woorden = process.argv.slice(2), vlag = (naam) => woorden.includes(naam), invoer = woorden.find((w) => !w.startsWith('--')) ?? null;
const { proef } = require('../server/instellingen');
const Spreeklessen = require('../server/winkel/spreeklessen');

function start() {
  const vreemd = woorden.filter((w) => w.startsWith('--') && !['--alleen-kijken', '--online'].includes(w));
  if (vreemd.length) { console.log(`Dit kennen we niet: ${vreemd.join(', ')}. Je kunt kiezen uit --alleen-kijken en --online.`); return 1; }
  const gevonden = invoer ? [path.resolve(invoer)] : Spreeklessen.stand().plekken;
  if (!gevonden.length) { console.log(`Er is geen lesmap gevonden.\nPak de zip uit, zodat dit bestand bestaat:\n  ${path.join(Spreeklessen.stand().advies, Spreeklessen.LIJST)}\nOf geef de plek mee: node hulp/spreeklessen-lezen.js "C:\\pad\\naar\\${Spreeklessen.NAAM}"`); return 1; }
  if (gevonden.length > 1) { console.log(`Er zijn meer lesmappen gevonden. Kies er zelf een:\n${gevonden.map((m) => `  node hulp/spreeklessen-lezen.js "${m}"`).join('\n')}`); return 1; }

  const WAT = { nieuw: 'nieuw', veranderd: 'de bron is anders', zelfde: 'staat er al', dubbel: 'lijkt op een andere les', fout: 'NIET GOED' }, k = Spreeklessen.kijk(gevonden[0]);
  console.log(`Lesmap: ${k.map}`);
  for (const l of k.rijen) { console.log(`  ${l.nummer} ${l.titel}  (${l.vorm}, begint ${l.start}): ${WAT[l.stand]}`); for (const f of [...l.fout, ...l.let_op.map((t) => `Let op: ${t}`)]) console.log(`      ${f}`); }
  console.log(`  Lespakket ${k.bundel.titel}: ${WAT[k.bundel.stand]}`); for (const f of k.bundel.fout) console.log(`      ${f}`);
  if (k.logos) console.log(`  Logo: op ${k.logos} bestanden zetten we bij het inlezen het logo van de website. De lesmap verandert niet.`);
  if (k.wees.length) console.log(`  Let op: wel in de map, niet in de lijst: ${k.wees.join(', ')}`);
  if (vlag('--alleen-kijken')) { console.log('Er is niets veranderd.'); return k.rijen.some((l) => l.stand === 'fout') ? 1 : 0; }
  if (!k.goed) { console.log('Er is geen opdracht die we kunnen inlezen.'); return 1; }
  if (vlag('--online') && !proef) { console.log('Meteen online zetten kan alleen in de testomgeving. Lees de opdrachten in zonder --online, en publiceer ze in het beheer.'); return 1; }

  // Dezelfde database als de server. Die moet al een keer gestart zijn, anders is er nog geen eigenaar.
  let eigenaar = null; try { eigenaar = require('../server/admin/rechten').eigenaren()[0]; } catch { /* de database is nog leeg */ }
  if (!eigenaar) { console.log('Start eerst een keer de schoolserver. Dan is er een eigenaar bij wie de opdrachten horen.'); return 1; }
  const uit = Spreeklessen.lees({ id: eigenaar }, k.map, { online: vlag('--online') });
  console.log(`Klaar: ${Spreeklessen.zin(uit)}.${uit.nieuw.length && !uit.online ? ' Bekijk ze in het beheer, bij “Lessen en pakketten”.' : ''}`);
  for (const l of [...uit.nieuw, ...uit.veranderd, ...(uit.bundel ? [uit.bundel] : [])]) for (const t of l.let_op) console.log(`  ${l.titel}: ${t}`);
  return uit.fouten.length ? 1 : 0;
}
try { process.exitCode = start(); } catch (fout) { console.error(fout.nl ?? fout.message); process.exitCode = 1; }
