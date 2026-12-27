'use strict';

// Docentenbibliotheek: staat een bestand ook in een openbare map van de website?
//
// Dan kan iedereen het ophalen zonder te betalen. Zo'n bestand verkopen we niet. We vergelijken de inhoud, niet de naam.
// Een bestand dat ook maar een beetje is veranderd, herkennen we niet. Daar kijk je dus zelf naar. Eén uitzondering: de opname van
// een luisterles staat op de website in een andere verpakking, met precies hetzelfde geluid (mp3.js). Die herkennen we wel.

const fs = require('node:fs');
const path = require('node:path');
const { website, proef } = require('../instellingen');
const Bestanden = require('../admin/bestanden');
const Mp3 = require('./mp3');

const SOORT = /\.(pdf|docx|pptx|mp3|zip)$/i, NIET = new Set(['server', 'node_modules']), GELDIG = 10 * 60 * 1000;

// Eerst alleen de grootte van elk bestand. De inhoud lezen we pas als de grootte precies gelijk is.
let lijst = null;
function openbaar() {
  if (lijst && lijst.op > Date.now() - GELDIG) return lijst.opGrootte;
  const opGrootte = new Map();
  const loop = (map) => {
    for (const d of fs.readdirSync(map, { withFileTypes: true })) {
      if (d.name.startsWith('.') || (map === website && NIET.has(d.name))) continue;
      const pad = path.join(map, d.name);
      if (d.isDirectory()) loop(pad); else if (SOORT.test(d.name)) { const { size } = fs.statSync(pad); if (!opGrootte.has(size)) opGrootte.set(size, []); opGrootte.get(size).push(pad); }
    }
  };
  loop(website);
  lijst = { op: Date.now(), opGrootte };
  return opGrootte;
}
const gezien = new Map();
// Geeft de plek in de website, of null. "b" is een rij uit de tabel bestanden.
function plekVan(b) {
  const opGrootte = openbaar(), isOpname = b.soort === 'mp3';
  if (!opGrootte.has(b.grootte) && !isOpname) return null;
  const sleutel = `${b.afdruk}:${lijst.op}`;
  if (!gezien.has(sleutel)) {
    const inhoud = Bestanden.lees(b.afdruk), zoek = (x) => x && opGrootte.get(x.length)?.find((p) => { try { return fs.readFileSync(p).equals(x); } catch { return false; } });
    const pad = zoek(inhoud) || (inhoud && isOpname && zoek(Mp3.maakGelijk(inhoud)));
    gezien.set(sleutel, pad ? path.relative(website, pad).split(path.sep).join('/') : null);
  }
  return gezien.get(sleutel);
}
// Een les die uit de oude website komt, staat daar altijd ook. In de testomgeving is dat geen probleem: daar gaat geen echt geld om.
// Op een echte server telt het wel, tot de eigenaar bevestigt dat het oude materiaal daar weg is.
const telt = (p) => (p?.oefening ? !proef && !require('./instel').winkel().goedgekeurd.openbaar : true);
const vergeet = () => { lijst = null; gezien.clear(); };

module.exports = { plekVan, telt, vergeet };
