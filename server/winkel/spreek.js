'use strict';

// Docentenbibliotheek: een spreekopdracht op het scherm. Wie mag wat?
//
// Een spreekopdracht heeft vier delen, elk met een eigen slot:
//   print      één blad met de twee kaarten           hoort bij het bestand "Werkblad om te printen"
//   rol-a      de kaart voor rol A                    volgt het printblad: jij kiest dus één keer, voor de hele opdracht
//   rol-b      de kaart voor rol B                    volgt het printblad
//   docent     aanpak, hulp en controlepunten         hoort bij de les: gekocht, een abonnement, of een les die helemaal gratis is
//
// De server kijkt dit bij elke aanvraag opnieuw na. De kaarten en de docentaanwijzingen staan in drie aparte bestanden. Voor de pagina van
// rol A openen we alleen het bestand van rol A. Zo kan er nooit iets van de ander of voor de docent meekomen.

const Bestanden = require('../admin/bestanden');
const C = require('./catalogus');
const T = require('./toegang');

const DICHT = { print: false, 'rol-a': false, 'rol-b': false, docent: false }, ALLES = { print: true, 'rol-a': true, 'rol-b': true, docent: true };
const ROL = { print: 'werkblad-pdf', 'rol-a': 'rol-a', 'rol-b': 'rol-b' };
const bestand = (item, wat) => item.bestanden.find((b) => b.rol === ROL[wat] && b.soort === 'pdf') ?? null;

function toegang(rechten, item) {
  if (!item?.p.spreek || item.ingetrokken) return DICHT;
  const mag = T.bestandenVoor(rechten, item), blad = bestand(item, 'print'), kan = (wat) => { const b = bestand(item, wat); return Boolean(b && mag.has(b.id)); };
  // Zet jij het printblad op "Intern", dan is de hele opdracht dicht. Wie hem al kocht, houdt wat er is gekocht.
  return { print: kan('print'), 'rol-a': kan('rol-a'), 'rol-b': kan('rol-b'), docent: T.beoordeel(rechten, item).mag && (blad?.toegang !== 'intern' || rechten.los.has(item.versie)) };
}
// Welk deel hoort bij dit adres? "rol-a" is de kaart op het scherm, "rol-a.pdf" is hetzelfde om te printen.
function deelVan(staart) {
  const [, wat, pdf] = /^(print|rol-a|rol-b|docent)(\.pdf)?$/.exec(staart) ?? [];
  return !wat || (wat === 'print' && !pdf) || (wat === 'docent' && pdf) ? null : { wat, pdf: Boolean(pdf) };
}
// Zoekt de opdracht bij een adres, voor dit deel. Eerst de versie die nu online staat, daarna de versie die iemand heeft gekocht.
//   naam   het webadres van de les, of het nummer van een versie
// Geeft { item, mag }, of null als deze bezoeker dit deel niet mag openen.
function vind(rechten, naam, wat) {
  const eerste = C.opSlug(naam) ?? C.versie(naam);
  if (!eerste?.p.spreek) return null;
  for (const item of [eerste, T.besteVersie(rechten, eerste)]) { const mag = toegang(rechten, item); if (mag[wat]) return { item, mag }; }
  return null;
}
// Het bestand bij een deel, met de inhoud pas als we die nodig hebben
const bestandVan = (item, wat) => { const b = bestand(item, wat); return b && { ...b, soort_: Bestanden.SOORTEN[b.soort], inhoud: () => Bestanden.lees(b.afdruk) }; };

const PRINTREGEL = 'Print één exemplaar per tweetal, enkelzijdig. Knip op de stippellijn.';
const wieBegint = ({ begint, vorm, spreektijd }, letter = null) => [letter === begint ? 'Jij begint.' : `Rol ${begint} begint.`, vorm === 'Kort vertellen' && `${letter === begint || !letter ? `Daarna is rol ${begint === 'A' ? 'B' : 'A'} aan de beurt.` : 'Daarna ben jij aan de beurt.'} ${letter ? 'Praat' : 'Elke leerling praat per beurt'} ongeveer ${spreektijd} seconden.`].filter(Boolean).join(' ');

// ---------- De drie losse bestanden ----------

const gelezen = new Map();   // zo'n bestand verandert nooit
function lees(merk) {
  if (!gelezen.has(merk)) { const inhoud = Bestanden.lees(merk); if (!inhoud) return null; if (gelezen.size > 300) gelezen.clear(); gelezen.set(merk, JSON.parse(inhoud.toString('utf8'))); }
  return gelezen.get(merk);
}
const kaart = (item, wat) => lees(item.p.spreek[wat === 'rol-b' ? 'b' : 'a']), docent = (item) => lees(item.p.spreek.docent);

module.exports = { ALLES, toegang, deelVan, vind, bestandVan, kaart, docent, PRINTREGEL, wieBegint };
