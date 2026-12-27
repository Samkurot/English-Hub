'use strict';

// De enige deur naar de Grammaticagenerator.
//
// De generator is een betaald onderdeel. De map server/winkel/generator staat daarom niet in Git en niet op GitHub.
// Hij staat op de computer van de eigenaar, en later op de eigen server. Zet je de website bij een hosting? Neem die map dan zelf mee.
//
// Is de map er niet, dan werkt de rest van de bibliotheek gewoon door. De pagina's noemen de generator dan ook niet als iets wat je kunt gebruiken.

const fs = require('node:fs');
const path = require('node:path');

const aanwezig = fs.existsSync(path.join(__dirname, 'generator', 'wegen.js'));
// Pas laden als het nodig is. De generator gebruikt zelf ook delen van de bibliotheek, en die moeten dan klaar zijn.
const deel = (naam) => require(`./generator/${naam}`);

// Het beheer kijkt ook zonder generator eerst of je erbij mag
function zonderBeheer() {
  const { mis } = require('../admin/basis'), Rechten = require('../admin/rechten'), dicht = (ik) => { Rechten.eis(ik, 'winkel'); throw mis('De Grammaticagenerator staat niet op deze server.'); };
  return { overzicht(ik) { Rechten.eis(ik, 'winkel'); return { ontbreekt: true }; }, test: dicht, zoekLicentie: dicht };
}

module.exports = {
  aanwezig,
  // Voor de prijspagina, de betaalpagina en de bestelling
  regels: () => (aanwezig ? [deel('gebruik').regel()] : []),
  afspraak: () => (aanwezig ? { generator: deel('gebruik').afspraak() } : {}),
  // Voor Grade Studio en het opruimen
  maximumVoor: (rechten, blad) => (aanwezig ? deel('bladen').maximumVoor(rechten, blad) : null),
  ruimOp: () => (aanwezig ? deel('bladen').ruimOp() : undefined),
  // De pagina's en de adressen
  paginas: () => (aanwezig ? { '/grammaticagenerator': [(rechten, zoek) => deel('wegen').pagina(rechten, zoek), true, true] } : {}),
  toon: (pad, rechten, zoek) => (aanwezig ? deel('wegen').toon(pad, rechten, zoek) : null),
  wegen: () => (aanwezig ? deel('wegen').WEGEN : []),
  beheer: () => (aanwezig ? deel('beheer') : zonderBeheer()),
};
