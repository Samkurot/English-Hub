'use strict';

// Docentenbibliotheek: het goede logo van English Hub in een pdf of een Word-bestand zetten.
//
// Op de spreekkaarten uit de lesmap staat een ander logo dan op de website: twee tekstballonnen. Bij het inlezen vervangen we dat door
// icoon.svg, het logo dat ook in het menu staat. Verder verandert er niets: elke letter, elk getal en elke lijn blijft op zijn plek.
// Staat het oude logo er niet in, dan komt het bestand er precies zo uit als het erin ging. De lesmap zelf verandert nooit.

const fs = require('node:fs');
const path = require('node:path');
const Bestanden = require('../admin/bestanden');
const { maakZip } = require('./downloads');
const Knip = require('./pdfknip');

const VERSIE = 'logo-1';   // hoort bij de afdruk van een bron: krijgt het logo later een nieuwe vorm, dan staat die vanzelf klaar als wijziging

// ---------- In een pdf ----------

// Het oude logo is een tekening van drie stukjes, met daarachter de woorden "English Hub". Die woorden zeggen ons waar het hoort.
const G = '-?[\\d.]+', VORM = `n\\n(?:${G} ${G} [ml]\\n|(?:${G} ){6}c\\n|h\\n)+`;
const OUD = new RegExp(`q\\n\\.098039 \\.298039 \\.619608 rg\\n${VORM}f\\*\\nQ\\nq\\n0 \\.423529 \\.388235 rg\\n1 1 1 RG\\n1 w\\n${VORM}B\\*\\nQ\\nq\\n1 1 1 RG\\n1\\.3 w\\nn ${G} ${G} m ${G} ${G} l S\\nQ\\n(?=\\.066667 \\.176471 \\.278431 rg\\nBT 1 0 0 1 (${G}) (${G}) Tm \\S+ 12\\.4 Tf 14\\.88 TL \\(English Hub\\) Tj)`, 'g');
const MAAT = 18, getal = (x) => String(Math.round(x * 10000) / 10000);
// icoon.svg, in de taal van een pdf. "links" en "boven" zijn de hoek linksboven, in punten.
function teken(links, boven) {
  const s = MAAT / 32, k = 8 * 0.5523;
  const vlak = `8 0 m 24 0 l ${24 + k} 0 32 ${8 - k} 32 8 c 32 24 l 32 ${24 + k} ${24 + k} 32 24 32 c 8 32 l ${8 - k} 32 0 ${24 + k} 0 24 c 0 8 l 0 ${8 - k} ${8 - k} 0 8 0 c h`, r = 5.6, q = r * 0.5523;
  const rond = `${16 + r} 16 m ${16 + r} ${16 + q} ${16 + q} ${16 + r} 16 ${16 + r} c ${16 - q} ${16 + r} ${16 - r} ${16 + q} ${16 - r} 16 c ${16 - r} ${16 - q} ${16 - q} ${16 - r} 16 ${16 - r} c ${16 + q} ${16 - r} ${16 + r} ${16 - q} ${16 + r} 16 c h`;
  const kort = (t) => t.replace(/-?\d+\.\d+/g, (x) => getal(Number(x)));
  return `q\n${getal(s)} 0 0 ${getal(-s)} ${getal(links)} ${getal(boven)} cm\n.145098 .376471 .768627 rg\n${kort(vlak)} f\n3.6 w 1 J 1 j\n.639216 .760784 .941176 RG\n4.5 24 m 8.5 24 l 23.5 8 l 27.5 8 l S\n1 1 1 RG\n4.5 8 m 8.5 8 l 23.5 24 l 27.5 24 l S\n1 1 1 rg\n.145098 .376471 .768627 RG\n2.2 w\n${kort(rond)} B\nQ\n`;
}
function inPdf(inhoud) {
  let aantal = 0;
  const uit = Knip.vervang(Knip.open(inhoud), (tekst) => tekst.replace(OUD, (_, x, y) => { aantal++; return teken(Number(x) - 26, Number(y) + 13.35); }));
  return { inhoud: aantal ? uit : inhoud, aantal };
}

// ---------- In een Word-bestand ----------

// In Word staan alleen de woorden "English Hub" boven een kaart. Daar zetten we het logo voor. Het past in de regel, dus er verschuift niets.
const KOP = '<w:r><w:rPr><w:b/><w:color w:val="112D47"/><w:sz w:val="24"/></w:rPr><w:t>English Hub</w:t></w:r>', PLAATJE = 'word/media/english-hub-logo.png', RID = 'rIdEnglishHubLogo', MATEN = 14 * 12700;
const plaatje = (nr) => `<w:r><w:rPr><w:position w:val="-6"/></w:rPr><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${MATEN}" cy="${MATEN}"/><wp:docPr id="${9000 + nr}" name="Logo ${nr}" descr="Logo van English Hub"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${9000 + nr}" name="english-hub-logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${RID}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${MATEN}" cy="${MATEN}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r><w:r><w:rPr><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve"> </w:t></w:r>`;
function inWord(inhoud) {
  const delen = new Map([...Bestanden.leesZip(inhoud)].map(([naam, haal]) => [naam, haal()])), tekst = (naam) => delen.get(naam).toString('utf8'), RELS = 'word/_rels/document.xml.rels', SOORTEN = '[Content_Types].xml';
  if (delen.has(PLAATJE) || !delen.has(RELS)) return { inhoud, aantal: 0 };
  let aantal = 0; const document = tekst('word/document.xml').replaceAll(KOP, () => plaatje(++aantal) + KOP);
  if (!aantal) return { inhoud, aantal };
  delen.set('word/document.xml', Buffer.from(document, 'utf8'));
  delen.set(RELS, Buffer.from(tekst(RELS).replace('</Relationships>', () => `<Relationship Id="${RID}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/english-hub-logo.png"/></Relationships>`), 'utf8'));
  if (!/Extension="png"/i.test(tekst(SOORTEN))) delen.set(SOORTEN, Buffer.from(tekst(SOORTEN).replace(/<Default /, () => '<Default Extension="png" ContentType="image/png"/><Default '), 'utf8'));
  delen.set(PLAATJE, fs.readFileSync(path.join(__dirname, 'logo.png')));
  return { inhoud: maakZip([...delen].map(([naam, stuk]) => ({ naam, inhoud: stuk })), Date.UTC(2026, 11, 28), true), aantal };
}

// Geeft het bestand met het goede logo, en hoe vaak het logo is vervangen
const zet = (inhoud, soort) => (soort === 'pdf' ? inPdf(inhoud) : soort === 'docx' ? inWord(inhoud) : { inhoud, aantal: 0 });

module.exports = { VERSIE, zet };
