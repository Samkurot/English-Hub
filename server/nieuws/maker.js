'use strict';

// Ten Past News: waar komt een les vandaan?
//
// Een "maker" geeft een lijst met kandidaten. Daarna kiest taak.js de beste die door alle controles komt.
//   wachtrij   lessen die al geschreven zijn en klaarliggen in de privémap. Dit werkt zonder AI en kost niets.
//   claude     laat Claude het nieuws opzoeken en de les schrijven. Staat UIT. Zie maker-claude.js.
//
// De maker beslist nooit zelf of iets online gaat.

const { THEMAS, dagen } = require('./controle');

// Lessen uit de wachtrij die nog niet zijn gebruikt en die nu geldig zijn
function wachtrij({ opslag, editie, gebruikt }) {
  return opslag.wachtrij().filter(({ naam }) => !gebruikt.has(`wachtrij/${naam}`)).map(({ naam, inhoud }) => {
    const sleutel = `wachtrij/${naam}`; if (!inhoud) return { sleutel, les: null, reden: 'Dit bestand is niet te lezen.' };
    const { geldigVan, geldigTot, ...les } = inhoud;
    if (geldigVan && editie.dag < geldigVan) return { sleutel, les, reden: `Deze les mag pas vanaf ${geldigVan}.`, later: true };
    if (geldigTot && editie.dag > geldigTot) return { sleutel, les, reden: `Deze les mocht tot en met ${geldigTot}.` };
    return { sleutel, les };
  });
}

const MAKERS = { wachtrij, claude: (alles) => require('./maker-claude').kandidaten(alles) };
async function kandidaten(alles) {
  const maker = MAKERS[alles.maker ?? 'wachtrij']; if (!maker) throw new Error('Deze maker bestaat niet.');
  return maker(alles);
}

// Hoe goed past een les bij deze week? Meer variatie, verser nieuws en meer bronnen geven meer punten.
function score(les, { dag, eerdere }) {
  const plek = eerdere.findIndex((x) => x.thema === les.thema), variatie = plek < 0 ? THEMAS.length : plek;
  return variatie * 3 + Math.max(0, 8 - dagen(les.aanleiding, dag)) + Math.min(4, les.bronnen.length) + (les.beroep ? 1 : 0) + (les.isk ? 1 : 0);
}

module.exports = { kandidaten, score, MAKERS: Object.keys(MAKERS) };
