'use strict';

// Schoolserver: hulpjes die alle bestanden gebruiken.

const crypto = require('node:crypto');
const { geheim } = require('./instellingen');

// Een fout die de gebruiker mag zien. De Engelse tekst is voor op het scherm, de Nederlandse staat eronder.
class Fout extends Error {
  constructor(status, code, en, nl, extra = {}) {
    super(en);
    Object.assign(this, { status, code, nl, extra });
  }
}

// Mag iets niet, of bestaat het niet? Dan geven we hetzelfde antwoord. Zo verklapt de server niets.
const nietGevonden = () => new Fout(404, 'niet-gevonden', 'This page does not exist, or you do not have access.', 'Deze pagina bestaat niet, of je hebt geen toegang.');
const ongeldig = (en, nl) => new Fout(400, 'ongeldig', en, nl);

const nieuwId = () => crypto.randomUUID();
const nu = () => Date.now();

// Maakt van een geheim en een tekst een code die niemand kan namaken
const stempel = (soort, tekst) => crypto.createHmac('sha256', geheim).update(`${soort}:${tekst}`).digest();

// Een korte code die goed leesbaar is: zonder 0, O, 1, I, L, U en V.
const LETTERS = 'ABCDEFGHJKMNPQRSTWXYZ23456789';
const maakCode = (bytes, lengte) => Array.from({ length: lengte }, (_, i) => LETTERS[bytes[i] % LETTERS.length]).join('');
const leesCode = (tekst) => String(tekst ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Leest een tekst uit een aanvraag. Is hij te lang of leeg, dan stopt het hier.
function tekst(waarde, { naam = 'text', max = 200, leeg = false } = {}) {
  const uit = typeof waarde === 'string' ? waarde.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim() : '';
  if (!uit && !leeg) throw ongeldig(`Please fill in: ${naam}.`, 'Er is nog iets niet ingevuld.');
  if (uit.length > max) throw ongeldig(`This is too long: ${naam}.`, `Dit is te lang. Er passen ${max} tekens in.`);
  return uit;
}

const keuze = (waarde, opties, standaard) => (opties.includes(waarde) ? waarde : standaard);
const NIVEAUS = ['A1', 'A2', 'B1', 'B2'];

module.exports = { Fout, nietGevonden, ongeldig, nieuwId, nu, stempel, maakCode, leesCode, tekst, keuze, NIVEAUS };
