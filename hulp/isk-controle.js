'use strict';

// ISK English: klopt alles nog?
//
// Heb je een les, een woord of een vertaling veranderd? Start dan:  node hulp/isk-controle.js
// Je ziet dan "Alles klopt", of een lijst met wat er mis is en in welk bestand.
// Dit programma leest alleen. Het verandert niets. De test server/proef/isk.test.js gebruikt het ook.

const fs = require('node:fs');
const path = require('node:path');
const N = require('../js/isk-nakijken');

const WEBSITE = path.join(__dirname, '..');
const HINTS = ['verschil', 'luister', 'woord', 'begin', 'tijd', 'tel', 'lees', 'reken', 'vraag', 'beleefd', 'weg', 'precies', 'past', 'paar', 'gat', 'opnieuw'];
const STATUS = ['bron', 'concept', 'gecontroleerd'];

function controleer(website = WEBSITE) {
  const map = path.join(website, 'isk'), fouten = [], mis = (waar, wat) => fouten.push(`${waar}: ${wat}`);
  const lees = (naam) => { try { return JSON.parse(fs.readFileSync(path.join(map, naam), 'utf8')); } catch (fout) { mis(naam, fout.code === 'ENOENT' ? 'dit bestand ontbreekt' : `dit bestand kan niet worden gelezen (${fout.message})`); return null; } };
  const vol = (waar, tekst) => { if (typeof tekst !== 'string' || !tekst.trim()) mis(waar, 'hier ontbreekt tekst'); else if (tekst !== tekst.trim()) mis(waar, 'er staat een spatie te veel aan het begin of eind'); };
  const uniek = (waar, ids) => { for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) mis(waar, `"${id}" staat er twee keer`); };

  const overzicht = lees('overzicht.json'), woordenlijst = lees('woorden.json'), beelden = lees('beelden.json'), letters = lees('letters.json'), opnames = lees('opnames/lijst.json');
  if (!overzicht || !woordenlijst || !beelden || !letters || !opnames) return { fouten, telling: {} };
  const { woorden } = woordenlijst, plaatjes = new Set(fs.readdirSync(path.join(map, 'plaatjes')).filter((n) => n.endsWith('.svg')).map((n) => n.slice(0, -4)));
  const plaat = (waar, naam) => { if (!plaatjes.has(naam)) mis(waar, `het plaatje "${naam}" bestaat niet`); }, woord = (waar, id) => { if (!woorden[id]) mis(waar, `het woord "${id}" staat niet in woorden.json`); return woorden[id]; };

  for (const [id, w] of Object.entries(woorden)) { vol(`woorden.json, ${id}`, w.en); for (const naam of [w.beeld, w.beeld2, w.zoom].filter((x) => typeof x === 'string')) plaat(`woorden.json, ${id}`, naam); }
  for (const [id, p] of Object.entries(beelden.personen)) { vol(`beelden.json, ${id}`, p.naam); plaat(`beelden.json, ${id}`, id); if (!['v', 'm'].includes(p.stem)) mis(`beelden.json, ${id}`, 'de stem moet "v" of "m" zijn'); }

  // ---------- De lessen ----------

  const regels = new Map(), hoortBij = (id, regel) => { if (!regels.has(id)) regels.set(id, { id, ...regel }); };
  let oefeningen = 0, extra = 0, taken = 0; const lesIds = [], takenlijst = [];

  function kijkVerwijzing(waar, les, ver) {
    if (ver.startsWith('woord:')) { woord(waar, ver.slice(6)); return; }
    if (ver.startsWith('letter:')) { if (!letters.letters.some((l) => l.id === ver.slice(7))) mis(waar, `de letter "${ver}" bestaat niet`); return; }
    const [stuk, regel] = ver.split('/'), tekst = les.teksten[stuk]; if (!tekst) mis(waar, `de tekst "${stuk}" bestaat niet in deze les`); else if (regel && !tekst.some((r) => r.id === regel)) mis(waar, `de regel "${ver}" bestaat niet`);
  }
  function kijkKaarten(waar, kaarten, meest = 8) {
    if (!Array.isArray(kaarten) || kaarten.length < 2 || kaarten.length > meest) { mis(waar, `er moeten 2 tot ${meest} keuzes zijn`); return []; }
    uniek(waar, kaarten.map((k) => k.id));
    for (const k of kaarten) { if (!k.id) mis(waar, 'een keuze heeft geen id'); if (k.woord) { const w = woord(`${waar}, ${k.id}`, k.woord); if (w && !k.beeld && !w.beeld) mis(`${waar}, ${k.id}`, 'dit woord heeft geen plaatje'); if (k.beeld) plaat(`${waar}, ${k.id}`, k.beeld); } else if (!k.zegWoord && !k.wie) vol(`${waar}, ${k.id}`, k.tekst); if (k.zegWoord) woord(waar, k.zegWoord); if (k.wie && !beelden.personen[k.wie]) mis(waar, `"${k.wie}" bestaat niet`); }
    const zelfde = kaarten.map((k) => k.tekst ?? k.beeld ?? k.woord ?? k.zegWoord ?? k.wie); uniek(`${waar} (dezelfde keuze)`, zelfde);
    return kaarten.map((k) => k.id);
  }

  function kijkStap(waar, les, stap, isExtra = false) {
    const ids = [], goedMoetIn = (rij) => { if (!rij.includes(stap.goed)) mis(waar, `het goede antwoord "${stap.goed}" is geen keuze`); };
    for (const ver of [...(stap.hoor ?? []), ...(stap.voor ?? []), ...(stap.hint?.regel ? [stap.hint.regel] : [])]) kijkVerwijzing(waar, les, ver);
    if (stap.vraag !== undefined) { vol(waar, stap.vraag); hoortBij(`${les.id}/${stap.id}/vraag`, { soort: 'vraag', tekst: stap.vraag }); }
    if (stap.hint && !HINTS.includes(stap.hint.soort)) mis(waar, `de tip "${stap.hint.soort}" bestaat niet`);
    if (!isExtra && !stap.hint) mis(waar, 'er is geen tip voor een fout antwoord'); if (!isExtra) woord(waar, stap.begrip);
    if (stap.bij && stap.bij !== 'menu' && stap.bij !== 'plattegrond' && !beelden.roosters[stap.bij.split(':')[1]]) mis(waar, `"${stap.bij}" bestaat niet`);

    if (['kies', 'wijs', 'dialoog', 'geef'].includes(stap.soort)) {
      goedMoetIn(kijkKaarten(waar, stap.opties, les.niveau === 'pre-a1' ? 3 : 4)); for (const o of stap.opties ?? []) if (o.tekst) hoortBij(`${les.id}/${stap.id}/${o.id}`, { soort: 'keuze', tekst: o.zeg ?? o.tekst });
      if (stap.hint?.soort === 'verschil' && !N.metPlaatjes(stap)) mis(waar, 'de tip "verschil" werkt alleen bij plaatjes');
      if (stap.soort === 'geef' && !stap.personen?.includes(stap.aan)) mis(waar, `"${stap.aan}" staat niet bij de personen`);
      if (['dialoog'].includes(stap.soort) && !beelden.personen[stap.wie]) mis(waar, `"${stap.wie}" bestaat niet`);
      if (['wijs', 'geef'].includes(stap.soort) && !stap.hoor?.length) mis(waar, 'er is niets om naar te luisteren'); if (stap.soort === 'kies' && !stap.hoor?.length && !stap.vraag) mis(waar, 'er is geen geluid en geen vraag');
    } else if (stap.soort === 'koppel') {
      const links = kijkKaarten(`${waar} links`, stap.links), rechts = kijkKaarten(`${waar} rechts`, stap.rechts); if (links.length !== rechts.length) mis(waar, 'links en rechts zijn niet even lang');
      for (const id of links) if (!rechts.includes(stap.paren?.[id])) mis(waar, `"${id}" heeft geen goede kaart aan de andere kant`); uniek(`${waar} paren`, Object.values(stap.paren ?? {}));
      for (const k of [...stap.links, ...stap.rechts]) if (k.tekst) hoortBij(`${les.id}/${stap.id}/${k.id}`, { soort: 'keuze', tekst: k.zeg ?? k.tekst });
    } else if (stap.soort === 'volgorde' || stap.soort === 'zin') {
      ids.push(...kijkKaarten(waar, stap.kaarten)); for (const rij of [stap.goed, ...(stap.ook ?? [])]) if (!Array.isArray(rij) || [...rij].sort().join() !== [...ids].sort().join()) mis(waar, 'in "goed" moet elke kaart precies één keer staan');
      if (stap.soort === 'zin') { if (ids.join() === stap.goed?.join()) mis(waar, 'de kaarten staan al in de goede volgorde'); hoortBij(`${les.id}/${stap.id}/zin`, { soort: 'zin', tekst: stap.goed.map((id) => stap.kaarten.find((k) => k.id === id)?.tekst).join(' ') }); }
    } else if (stap.soort === 'woordbank') {
      const gaten = stap.regels.flatMap((r) => r.delen.filter((d) => typeof d === 'object').map((d) => d.gat)), bank = stap.woorden.map((w) => w.id); uniek(waar, gaten); uniek(waar, bank); uniek(`${waar} goede woorden`, Object.values(stap.goed));
      if ([...gaten].sort().join() !== Object.keys(stap.goed).sort().join()) mis(waar, 'niet elke lege plek heeft een antwoord'); for (const id of Object.values(stap.goed)) if (!bank.includes(id)) mis(waar, `het woord "${id}" staat niet in de woordbank`);
      stap.regels.forEach((r, i) => { if (!beelden.personen[r.wie]) mis(waar, `"${r.wie}" bestaat niet`); hoortBij(`${les.id}/${stap.id}/r${i + 1}`, { soort: 'zin', wie: r.wie, tekst: r.delen.map((d) => (typeof d === 'string' ? d : stap.woorden.find((w) => w.id === stap.goed[d.gat])?.tekst)).join('') }); });
    } else if (stap.soort === 'rooster') { const r = beelden.roosters[stap.rooster]; if (!r) mis(waar, `het rooster "${stap.rooster}" bestaat niet`); else goedMoetIn(r.rijen.map((x) => x.id)); }
    else if (stap.soort === 'plattegrond') { const p = beelden.plattegrond; for (const id of stap.opties) if (!p.plekken[id]) mis(waar, `de plek "${id}" bestaat niet`); goedMoetIn(stap.opties); if (!p.routes[stap.goed]) mis(waar, `er is geen route naar "${stap.goed}"`); }
    else mis(waar, `de soort "${stap.soort}" bestaat niet`);
  }

  for (const thema of overzicht.themas) {
    vol(`overzicht.json, ${thema.id}`, thema.en); for (const b of thema.beelden) woord(`overzicht.json, ${thema.id}`, b); if (thema.lessen.length !== overzicht.niveaus.length) mis(`overzicht.json, ${thema.id}`, 'er hoort bij elk niveau één les');
    thema.lessen.forEach((id, i) => {
      const waar = `lessen/${id}.json`, les = lees(waar), niveau = overzicht.niveaus[i]?.id; lesIds.push(id); if (!les) return;
      if (les.id !== id) mis(waar, `het id is "${les.id}"`); if (les.thema !== thema.id || les.niveau !== niveau) mis(waar, 'het thema of het niveau klopt niet met overzicht.json'); if (!Number.isInteger(les.versie)) mis(waar, 'het versienummer ontbreekt');
      if (!(les.minuten >= 10 && les.minuten <= 15)) mis(waar, 'een les duurt 10 tot 15 minuten'); if (les.doelwoorden.length < 4 || les.doelwoorden.length > 8) mis(waar, 'een les heeft 4 tot 8 doelwoorden'); for (const w of [...les.doelwoorden, ...les.hulpwoorden]) woord(waar, w); uniek(`${waar} woorden`, [...les.doelwoorden, ...les.hulpwoorden]);
      uniek(waar, les.stappen.map((s) => s.id)); if (les.stappen[0]?.soort !== 'kijk') mis(waar, 'de eerste stap moet "kijk" zijn'); if (les.stappen.filter(N.isGesloten).length < 5) mis(waar, 'er zijn minder dan vijf oefeningen'); if (new Set(les.stappen.filter(N.isGesloten).map((s) => s.soort)).size < 3) mis(waar, 'er is te weinig afwisseling in de oefeningen');
      const taakStappen = les.stappen.filter((s) => s.soort === 'taak'); if (!taakStappen.length) mis(waar, 'er is geen eindtaak');
      for (const [naam, tekst] of Object.entries(les.teksten)) { uniek(`${waar}, ${naam}`, tekst.map((r) => r.id)); for (const r of tekst) { vol(`${waar}, ${naam}/${r.id}`, r.tekst); if (!beelden.personen[r.wie]) mis(`${waar}, ${naam}/${r.id}`, `"${r.wie}" bestaat niet`); hoortBij(`${id}/${naam}/${r.id}`, { soort: 'gesprek', wie: r.wie, tekst: r.tekst, regie: r.regie, tempo: r.tempo }); } }
      for (const stap of les.stappen) {
        const plek = `${waar}, ${stap.id}`;
        if (stap.soort === 'kijk') { kijkKaarten(plek, stap.kaarten); if (stap.situatie) { plaat(plek, stap.situatie.beeld); for (const ver of stap.situatie.hoor) kijkVerwijzing(plek, les, ver); } }
        else if (stap.soort === 'taak') {
          taken += 1; takenlijst.push(`${id}/${stap.id}`); if (les.niveau === 'pre-a1' && stap.vorm === 'schrijven') mis(plek, 'op Pre-A1 hoef je niets te typen'); if (!stap.zinnen?.length) mis(plek, 'er zijn geen hulpzinnen'); if (!stap.voorbeeld?.length) mis(plek, 'er is geen voorbeeld voor de docent');
          stap.zinnen?.forEach((z, n) => { vol(plek, z); hoortBij(`${id}/${stap.id}/zin${n + 1}`, { soort: 'hulpzin', tekst: z }); });
          if (stap.vorm === 'rollenspel') { stap.voorbeeld.forEach((b, n) => { vol(plek, b.tekst); hoortBij(`${id}/${stap.id}/voorbeeld${n + 1}`, { soort: 'voorbeeld', wie: b.rol === 'A' ? 'mia' : 'jay', tekst: b.tekst }); }); if (stap.rollen?.length !== 2) mis(plek, 'er moeten twee rollen zijn'); for (const b of stap.rollen.flatMap((r) => r.vakken).flatMap((v) => v.beelden ?? [])) plaat(plek, b); } else if (stap.vorm === 'schrijven') vol(plek, stap.aan); else mis(plek, `de vorm "${stap.vorm}" bestaat niet`);
        } else { oefeningen += 1; kijkStap(plek, les, stap); const nog = N.maakNog(stap, les, woorden); if (!nog) mis(plek, 'er is geen extra oefening te maken na twee fouten'); else { extra += 1; kijkStap(`${plek}, extra`, les, nog, true); } }
      }
    });
    const d = lees(`docent/${thema.id}.json`); if (!d) continue; const waar = `docent/${thema.id}.json`;
    for (const t of [d.doel, d.einde, d.leestip, d.letop, ...d.materialen, ...d.samen, ...overzicht.niveaus.flatMap((n) => [d.doelen[n.id], d.groepen[n.id], ...(d.reacties[n.id] ?? []).flatMap((r) => [r.leerling, r.docent])])]) vol(waar, t);
    for (const n of overzicht.niveaus) if (!(d.reacties[n.id]?.length >= 1)) mis(waar, `er zijn geen voorbeeldreacties voor ${n.naam}`); if (d.lesplan && d.lesplan.reduce((som, deel) => som + deel.minuten, 0) !== 45) mis(waar, 'het lesplan duurt geen 45 minuten');
  }
  uniek('overzicht.json', lesIds); for (const n of fs.readdirSync(path.join(map, 'lessen'))) if (!lesIds.includes(n.replace(/\.json$/, ''))) mis(`lessen/${n}`, 'deze les staat niet in overzicht.json');

  // ---------- Links naar gewone lessen ----------

  const gewoon = JSON.parse(fs.readFileSync(path.join(website, 'lessen/overzicht.json'), 'utf8')), dorp = JSON.parse(fs.readFileSync(path.join(website, 'taaldorp/overzicht.json'), 'utf8'));
  for (const { id, verder } of overzicht.themas) {
    const [pagina, vraag] = verder.adres.split('?'), wat = new URLSearchParams(vraag), waar = `overzicht.json, ${id}`; if (!fs.existsSync(path.join(website, pagina))) mis(waar, `${pagina} bestaat niet`);
    if (wat.has('les')) { const [niveau, les] = wat.get('les').split('/'); if (!gewoon.find((n) => n.map === niveau)?.groepen.flatMap((g) => g.lessen).some((l) => l.id === les)) mis(waar, `de les "${wat.get('les')}" bestaat niet`); } else if (!dorp.straten.flatMap((s) => s.plekken).some((p) => p.id === wat.get('plek'))) mis(waar, `de plek "${wat.get('plek')}" bestaat niet`);
  }

  // ---------- De letters ----------

  if (letters.letters.map((l) => l.id).join('') !== 'abcdefghijklmnopqrstuvwxyz') mis('letters.json', 'er moeten precies 26 letters zijn, van a tot z');
  for (const l of letters.letters) { if (l.groot !== l.id.toUpperCase() || l.klein !== l.id) mis(`letters.json, ${l.id}`, 'de hoofdletter of kleine letter klopt niet'); if (!l.los.toLowerCase().includes(l.id)) mis(`letters.json, ${l.id}`, `in "${l.los}" zit deze letter niet`); const w = woord(`letters.json, ${l.id}`, l.woord); if (w && !w.beeld) mis(`letters.json, ${l.id}`, 'dit woord heeft geen plaatje'); hoortBij(`letter/${l.id}`, { soort: 'letternaam', tekst: l.groot, regie: l.id === 'z' ? 'Brits: zed' : 'de naam van de letter, niet de klank' }); hoortBij(`letterwoord/${l.id}`, { soort: 'woord', tekst: l.los }); }
  for (const [naam, rijen] of [['paren', letters.paren], ['horen', letters.horen]]) if (rijen.flat().sort().join('') !== 'abcdefghijklmnopqrstuvwxyz') mis(`letters.json, ${naam}`, 'elke letter moet er precies één keer in staan');
  for (const naam of letters.namen) if (!/^[A-Z][a-z]+$/.test(naam) || naam.slice(1).includes(naam[0].toLowerCase())) mis(`letters.json, ${naam}`, 'kies een naam waarin de eerste letter niet nog een keer voorkomt');
  for (const [id, w] of Object.entries(woorden)) hoortBij(`woord/${id}`, { soort: 'woord', tekst: w.en });

  // ---------- De talen ----------

  const isk = fs.readFileSync(path.join(website, 'js/isk-taal.js'), 'utf8'), talen = [...isk.matchAll(/^ {4}\['([\w-]+)', '([^']+)', '(ltr|rtl)', '([^']+)'\],$/gm)].map(([, code, naam, richting, voorbeeld]) => ({ code, naam, richting, voorbeeld }));
  const bron = lees('talen/en.json'), gaten = (t) => [...(t?.matchAll(/\{\w+\}/g) ?? [])].map(String).sort().join();
  if (talen.length < 2) mis('js/isk-taal.js', 'de lijst met talen is niet te lezen'); uniek('js/isk-taal.js', talen.map((t) => t.code));
  for (const n of fs.readdirSync(path.join(map, 'talen'))) if (!talen.some((t) => `${t.code}.json` === n)) mis(`talen/${n}`, 'deze taal staat niet in js/isk-taal.js');
  for (const t of talen) {
    const waar = `talen/${t.code}.json`, d = lees(waar); if (!d || !bron) continue;
    for (const k of ['code', 'naam', 'richting', 'voorbeeld']) if (d[k] !== t[k]) mis(waar, `"${k}" is anders dan in js/isk-taal.js`); if (!STATUS.includes(d.status)) mis(waar, `de status "${d.status}" bestaat niet`);
    for (const k of Object.keys(bron.knoppen)) { vol(`${waar}, ${k}`, d.knoppen[k]); if (gaten(d.knoppen[k]) !== gaten(bron.knoppen[k])) mis(`${waar}, ${k}`, 'de stukjes tussen { } zijn anders dan in het Engels'); } for (const k of Object.keys(d.knoppen)) if (!(k in bron.knoppen)) mis(`${waar}, ${k}`, 'deze zin bestaat niet in het Engels');
    for (const { id } of overzicht.themas) for (const i of [0, 1]) vol(`${waar}, themas/${id}`, d.themas[id]?.[i]); for (const k of takenlijst) { if (d.taken[k]?.length !== 3) mis(`${waar}, ${k}`, 'er moeten drie zinnen zijn'); d.taken[k]?.forEach((x) => vol(`${waar}, ${k}`, x)); } for (const k of Object.keys(d.taken)) if (!takenlijst.includes(k)) mis(`${waar}, ${k}`, 'deze opdracht bestaat niet');
    if (t.code !== 'en') { for (const id of Object.keys(woorden)) vol(`${waar}, woorden/${id}`, d.woorden[id]); for (const id of Object.keys(d.woorden)) if (!woorden[id]) mis(`${waar}, woorden/${id}`, 'dit woord bestaat niet'); }
  }
  if (bron) for (const [k, tekst] of Object.entries(bron.knoppen)) if (k.startsWith('doe-')) hoortBij(`opdracht/${k}`, { soort: 'opdracht', tekst });

  // ---------- De opnames ----------

  for (const [id, bestand] of Object.entries(opnames.opnames)) { if (!regels.has(id)) mis('opnames/lijst.json', `"${id}" hoort nergens bij`); if (!/^[\w.-]+$/.test(bestand) || !fs.existsSync(path.join(map, 'opnames', bestand))) mis('opnames/lijst.json', `het bestand "${bestand}" ontbreekt`); }

  return { fouten, regels: [...regels.values()], telling: { themas: overzicht.themas.length, lessen: lesIds.length, oefeningen, extra, taken, woorden: Object.keys(woorden).length, letters: letters.letters.length, talen: talen.length, plaatjes: plaatjes.size, opnames: Object.keys(opnames.opnames).length } };
}

if (require.main === module) {
  const { fouten, telling } = controleer();
  console.log(Object.entries(telling).map(([wat, n]) => `${n} ${wat}`).join(', ')); for (const fout of fouten) console.log(` - ${fout}`);
  console.log(fouten.length ? `\n${fouten.length} ${fouten.length === 1 ? 'ding klopt' : 'dingen kloppen'} niet.` : '\nAlles klopt.'); process.exitCode = fouten.length ? 1 : 0;
}
module.exports = { controleer };
