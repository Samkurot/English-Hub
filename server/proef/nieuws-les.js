'use strict';

// Voor de tests van Ten Past News: een verzonnen les die wel door de controles komt.
// De bronnen wijzen naar example.org. Dat adres bestaat alleen voor voorbeelden en tests.

const fs = require('node:fs');
const path = require('node:path');

const VOORBEELD = JSON.parse(fs.readFileSync(path.join(__dirname, '../../nieuws/voorbeeld/telefoonvrije-pauze.json'), 'utf8'));
const plus = (dag, n) => Temporal.PlainDate.from(dag).add({ days: n }).toString();

function maakLes(dag, anders = {}) {
  const { demo, id, status, noot, ...les } = structuredClone(VOORBEELD);
  const bron = (nr, uitgever, herkomst) => ({ id: nr, titel: `Test ${nr}`, uitgever, herkomst, adres: `https://${nr}.example.org/bericht`, datum: plus(dag, -4), geraadpleegd: plus(dag, -1) });
  return { ...les, titel: `${les.titel} (${dag})`, gebeurtenis: plus(dag, -30), aanleiding: plus(dag, -4), aanleidingtekst: 'De school maakte de uitslag deze week bekend.', kernfeit: 'f1', bronnen: [bron('b1', 'Testschool', 'school'), bron('b2', 'Testkrant', 'testkrant')], feiten: les.feiten.map((f) => ({ ...f, bronnen: ['b1', 'b2'] })), ...anders };
}

module.exports = { VOORBEELD, maakLes, plus };
