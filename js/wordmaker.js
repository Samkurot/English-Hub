'use strict';

// English Hub: maakt een echt Word-bestand (.docx), helemaal in je browser.
//
// Een Word-bestand is eigenlijk een zip-map met tekstbestanden erin (XML).
// Dit bestand maakt die tekstbestanden en doet ze in een zip-map. Er is geen pakket of server voor nodig.
// Wat er in het bestand komt, staat in "blokken": koppen, alinea's, lijsten, tabellen en brieven.
// Die blokken komen uit js/schrijfbladen.js.

const Wordmaker = (() => {
  // ---------- De zip-map ----------

  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

  // Schrijft getallen achter elkaar in 2 of 4 bytes, zoals een zip-bestand dat wil
  function kop(teken, velden) {
    const bytes = new Uint8Array(velden.reduce((som, [n]) => som + n, 4)), blik = new DataView(bytes.buffer);
    blik.setUint32(0, teken, true);
    let plek = 4;
    for (const [n, waarde] of velden) { if (n === 2) blik.setUint16(plek, waarde, true); else blik.setUint32(plek, waarde, true); plek += n; }
    return bytes;
  }

  function maakZip(bestanden) {
    const tekst = new TextEncoder(), delen = [], lijst = [];
    let plek = 0;
    for (const [naam, inhoudstekst] of Object.entries(bestanden)) {
      const n = tekst.encode(naam), d = tekst.encode(inhoudstekst);
      const vast = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc32(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
      lijst.push([kop(0x02014b50, [[2, 20], ...vast, [2, 0], [2, 0], [2, 0], [4, 0], [4, plek]]), n]);
      const begin = kop(0x04034b50, vast);
      delen.push(begin, n, d);
      plek += begin.length + n.length + d.length;
    }
    const start = plek;
    for (const [k, n] of lijst) { delen.push(k, n); plek += k.length + n.length; }
    delen.push(kop(0x06054b50, [[2, 0], [2, 0], [2, lijst.length], [2, lijst.length], [4, plek - start], [4, start], [2, 0]]));
    const uit = new Uint8Array(delen.reduce((som, deel) => som + deel.length, 0));
    let p = 0;
    for (const deel of delen) { uit.set(deel, p); p += deel.length; }
    return uit;
  }


  // ---------- De tekst ----------

  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const veilig = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const BREED = 9638;   // de breedte van de tekst op A4, in twintigsten van een punt

  // Een stukje tekst. *Woorden tussen sterretjes* worden vet. Een nieuwe regel blijft een nieuwe regel.
  function stukken(tekst, { taal = 'en', vet, schuin, kleur, maat } = {}) {
    return String(tekst).split(/(\*[^*]+\*)/).filter(Boolean).map((stuk) => {
      const nadruk = stuk.startsWith('*') && stuk.length > 2;
      const opmaak = [nadruk || vet ? '<w:b/>' : '', schuin ? '<w:i/>' : '', kleur ? `<w:color w:val="${kleur}"/>` : '', maat ? `<w:sz w:val="${maat * 2}"/>` : '', `<w:lang w:val="${taal === 'nl' ? 'nl-NL' : 'en-GB'}"/>`].join('');
      const regels = (nadruk ? stuk.slice(1, -1) : stuk).split('\n').map((regel) => `<w:t xml:space="preserve">${veilig(regel)}</w:t>`).join('<w:br/>');
      return `<w:r><w:rPr>${opmaak}</w:rPr>${regels}</w:r>`;
    }).join('');
  }

  const alinea = (inhoudXml, eigenschappen = '') => `<w:p>${eigenschappen ? `<w:pPr>${eigenschappen}</w:pPr>` : ''}${inhoudXml}</w:p>`;
  const metStijl = (stijl, extra = '') => `<w:pStyle w:val="${stijl}"/>${extra}`;

  // Bij elke Engelse tekst kan een Nederlandse regel staan, klein en grijs
  const vertaling = (nl) => (nl ? `<w:r><w:br/></w:r>${stukken(nl, { taal: 'nl', kleur: '4B5B73', maat: 9.5 })}` : '');

  function vakje(inhoudXml, breed, { kleur, vet } = {}) {
    return `<w:tc><w:tcPr><w:tcW w:w="${breed}" w:type="dxa"/>${kleur ? `<w:shd w:val="clear" w:color="auto" w:fill="${kleur}"/>` : ''}</w:tcPr>${inhoudXml || alinea('')}</w:tc>`;
  }

  function tabel(kolommen, rijen, { randen = 'B9C4D4', heleRij = true } = {}) {
    const rand = randen ? ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((kant) => `<w:${kant} w:val="single" w:sz="6" w:space="0" w:color="${randen}"/>`).join('') : '';
    return `<w:tbl><w:tblPr><w:tblW w:w="${BREED}" w:type="dxa"/>${rand ? `<w:tblBorders>${rand}</w:tblBorders>` : ''}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar></w:tblPr>`
      + `<w:tblGrid>${kolommen.map((b) => `<w:gridCol w:w="${b}"/>`).join('')}</w:tblGrid>`
      + rijen.map((rij) => `<w:tr><w:trPr>${heleRij ? '<w:cantSplit/>' : ''}${rij.hoog ? `<w:trHeight w:val="${rij.hoog}" w:hRule="atLeast"/>` : ''}${rij.kop ? '<w:tblHeader/>' : ''}</w:trPr>${rij.vakken.join('')}</w:tr>`).join('')
      + '</w:tbl>' + alinea('', '<w:spacing w:after="60" w:line="120" w:lineRule="exact"/>');
  }

  const verdeel = (verhouding) => { const som = verhouding.reduce((a, b) => a + b, 0); return verhouding.map((deel) => Math.floor((BREED * deel) / som)); };


  // ---------- Elk soort blok ----------

  const SOORT = {
    boven: ({ niveau, t, code, docent }) => alinea(stukken(`English Hub  ·  ${niveau.toUpperCase()}  ·  ${t}${code ? `  ·  ${code}` : ''}${docent ? '  ·  Voor de docent' : ''}`, { vet: true, kleur: '1B4A9C', maat: 9.5 }), '<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="0C2340"/></w:pBdr><w:spacing w:after="160"/>'),
    naam: () => alinea(stukken('Naam: ______________________    Klas: __________    Datum: __________', { taal: 'nl', maat: 9.5 })),
    h1: ({ t, taal }) => alinea(stukken(t, { taal }), metStijl('Heading1')),
    h2: ({ t, taal, nl }) => alinea(stukken(t, { taal }) + vertaling(nl), metStijl('Heading2')),
    h3: ({ t, taal, nl }) => alinea(stukken(t, { taal }) + vertaling(nl), metStijl('Heading3')),
    p: ({ t, taal, nl, klein }) => alinea(stukken(t, { taal, ...(klein && { kleur: '4B5B73', maat: 9.5 }) }) + vertaling(nl)),
    ul: ({ items, taal }) => items.map((item) => lijstregel(item, taal, 1)).join(''),
    ol: ({ items, taal }, boek) => { boek.lijsten += 1; const nummer = 10 + boek.lijsten; return items.map((item) => lijstregel(item, taal, nummer)).join(''); },
    vink: ({ items, taal }) => items.map((item) => alinea(`<w:r><w:rPr><w:rFonts w:ascii="Segoe UI Symbol" w:hAnsi="Segoe UI Symbol" w:cs="Segoe UI Symbol" w:eastAsia="Segoe UI Symbol"/></w:rPr><w:t xml:space="preserve">☐  </w:t></w:r>${stukken(tekstVan(item), { taal })}${vertaling(item.nl)}`, '<w:spacing w:after="80"/><w:ind w:left="425" w:hanging="425"/>')).join(''),
    feiten: ({ rijen }) => { const breed = verdeel([1, 2.6]); return tabel(breed, rijen.map(([naam, waarde, taal]) => ({ vakken: [vakje(alinea(stukken(naam, { taal: 'nl', vet: true }), '<w:spacing w:after="0"/>'), breed[0], { kleur: 'F5F8FC' }), vakje(alinea(stukken(waarde, { taal }), '<w:spacing w:after="0"/>'), breed[1])] }))); },
    tabel: ({ kop: koppen, rijen, breed, taal, taalKop, zonderkop, hoog, hoger, smal }) => {
      const maten = verdeel(breed ?? koppen.map(() => 1));
      return tabel(maten, [
        ...(zonderkop ? [] : [{ kop: true, vakken: koppen.map((naam, i) => vakje(alinea(stukken(naam || ' ', { taal: taalKop ?? taal, vet: true, kleur: 'FFFFFF' }), '<w:keepNext/><w:spacing w:after="0"/>'), maten[i], { kleur: '0C2340' })) }]),
        ...rijen.map((rij) => ({ hoog: hoger ? 1900 : hoog ? 900 : 0, vakken: rij.map((vak, i) => vakje(alinea(stukken(tekstVan(vak), { taal: vak?.taal ?? taal, vet: vak?.vet, ...(smal && { maat: 9 }) }) + vertaling(vak?.nl), '<w:spacing w:after="0"/>'), maten[i])) }))]);
    },
    vak: ({ kop: naam, blokken, taal }, boek) => tabel([BREED], [{ vakken: [vakje((naam ? alinea(stukken(naam, { taal, vet: true, kleur: '1B4A9C' }), '<w:keepNext/><w:spacing w:after="60"/>') : '') + blokken.map((blok) => SOORT[blok.b](blok, boek)).join(''), BREED, { kleur: 'F5F8FC' })] }], { heleRij: false }),
    lijnen: ({ n }) => Array.from({ length: n }, () => alinea('', '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="7E8DA3"/><w:between w:val="single" w:sz="4" w:space="1" w:color="7E8DA3"/></w:pBdr><w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="exact"/>')).join('') + alinea('', '<w:spacing w:after="60"/>'),
    brief: ({ delen, noten }) => {
      const tekstVanDeel = (deel, smal) => alinea(
        (deel.s === 'onderwerp' ? stukken('Subject: ', { vet: true }) : '') + stukken(deel.t, { vet: ['kopregel', 'titel', 'tussenkop'].includes(deel.s), ...(deel.s === 'titel' && { maat: 14 }) }),
        `<w:spacing w:after="${smal ? 0 : deel.s === 'tussenkop' ? 40 : 200}"/>${deel.s === 'afzender' ? `<w:ind w:left="${smal ? 1600 : 6200}"/>` : ''}`);
      if (!noten) return tabel([BREED], [{ vakken: [vakje(delen.map((deel) => tekstVanDeel(deel)).join(''), BREED)] }], { heleRij: false });
      const breed = verdeel([1.45, 1]);
      return tabel(breed, delen.map((deel) => ({ vakken: [
        vakje(tekstVanDeel(deel, true), breed[0]),
        vakje(alinea(stukken(deel.kop, { vet: true, kleur: '1B4A9C', maat: 9.5 }), '<w:keepNext/><w:spacing w:after="20"/>') + alinea(stukken(deel[noten], { taal: noten, maat: 9.5 }), '<w:spacing w:after="0"/>'), breed[1], { kleur: 'F5F8FC' })] })));
    },
    pagina: () => alinea('<w:r><w:br w:type="page"/></w:r>'),
    // Een blok dat al helemaal is opgemaakt, bijvoorbeeld door de Grammaticagenerator op de server. Zulke blokken mogen één doorlopende nummering delen.
    klaar: ({ xml, nummers }, boek) => { if (nummers) boek.lijsten = Math.max(boek.lijsten, 1); return xml; },
  };

  const tekstVan = (item) => (item && typeof item === 'object' ? item.t : item);
  const lijstregel = (item, taal, nummer) => alinea(stukken(tekstVan(item), { taal: item?.taal ?? taal }) + vertaling(item?.nl), metStijl('ListParagraph', `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${nummer}"/></w:numPr>`));


  // ---------- Het hele bestand ----------

  const stijl = (id, naam, rest, basis = 'Normal') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${naam}"/>${basis ? `<w:basedOn w:val="${basis}"/><w:next w:val="Normal"/>` : ''}<w:qFormat/>${rest}</w:style>`;
  const kopstijl = (id, naam, niveau, maat, voor, na) => stijl(id, naam, `<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="${voor}" w:after="${na}"/><w:outlineLvl w:val="${niveau}"/></w:pPr><w:rPr><w:b/><w:color w:val="0C2340"/><w:sz w:val="${maat * 2}"/></w:rPr>`);

  function maak(blokken, { titel, onder = 'English Hub' }) {
    const boek = { lijsten: 0 };
    const tekst = blokken.map((blok) => SOORT[blok.b](blok, boek)).join('');
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', SOORTEN = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
    const relaties = (rijen) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rijen.map(([id, soort, doel]) => `<Relationship Id="${id}" Type="${soort}" Target="${doel}"/>`).join('')}</Relationships>`;
    const nummering = (id, vorm, teken, letter = '') => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${vorm}"/><w:lvlText w:val="${teken}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="425" w:hanging="425"/></w:pPr>${letter}</w:lvl></w:abstractNum>`;

    return maakZip({
      '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${SOORTEN}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${SOORTEN}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${SOORTEN}.numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="${SOORTEN}.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
      '_rels/.rels': relaties([['rId1', `${REL}/officeDocument`, 'word/document.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml']]),
      'docProps/core.xml': `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${veilig(titel)}</dc:title><dc:creator>English Hub</dc:creator><dc:language>en-GB</dc:language></cp:coreProperties>`,
      'word/_rels/document.xml.rels': relaties([['rId1', `${REL}/styles`, 'styles.xml'], ['rId2', `${REL}/numbering`, 'numbering.xml'], ['rId3', `${REL}/footer`, 'footer1.xml']]),
      'word/styles.xml': `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Verdana" w:hAnsi="Verdana" w:cs="Verdana" w:eastAsia="Verdana"/><w:sz w:val="21"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="130" w:line="290" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
        + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${kopstijl('Heading1', 'heading 1', 0, 19, 0, 140)}${kopstijl('Heading2', 'heading 2', 1, 14, 300, 100)}${kopstijl('Heading3', 'heading 3', 2, 11.5, 200, 60)}${stijl('ListParagraph', 'List Paragraph', '<w:pPr><w:spacing w:after="70"/><w:ind w:left="425"/></w:pPr>')}</w:styles>`,
      'word/numbering.xml': `${XML}<w:numbering ${W}>${nummering(0, 'bullet', '•', '<w:rPr><w:color w:val="2560C4"/></w:rPr>')}${nummering(1, 'decimal', '%1.', '<w:rPr><w:b/><w:color w:val="1B4A9C"/></w:rPr>')}<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${Array.from({ length: boek.lijsten }, (_, i) => `<w:num w:numId="${11 + i}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`,
      'word/footer1.xml': `${XML}<w:ftr ${W}>${alinea(`${stukken(`${onder}  ·  `, { kleur: '4B5B73', maat: 8.5 })}<w:r><w:rPr><w:color w:val="4B5B73"/><w:sz w:val="17"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:color w:val="4B5B73"/><w:sz w:val="17"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:color w:val="4B5B73"/><w:sz w:val="17"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:color w:val="4B5B73"/><w:sz w:val="17"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:color w:val="4B5B73"/><w:sz w:val="17"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>`, '<w:spacing w:after="0"/>')}</w:ftr>`,
      'word/document.xml': `${XML}<w:document ${W}><w:body>${tekst}<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1134" w:bottom="1000" w:left="1134" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    });
  }

  // Zet het bestand in de map Downloads van de bezoeker
  function download(blokken, { titel, naam }) {
    const adres = URL.createObjectURL(new Blob([maak(blokken, { titel })], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    const link = document.createElement('a');
    link.href = adres;
    link.download = `${naam}.docx`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(adres), 10000);
  }

  return { maak, download };
})();

if (typeof module === 'object') module.exports = Wordmaker;
