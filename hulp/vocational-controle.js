'use strict';

// Vocational English: klopt alles nog?
//
// Heb je een les veranderd of toegevoegd? Start dan:  node hulp/vocational-controle.js
// Je ziet dan "Alles klopt", of een lijst met wat er mis is en in welk bestand.
// Dit programma leest alleen. Het verandert niets. De test server/proef/vocational.test.js gebruikt het ook.

const fs = require('node:fs');
const path = require('node:path');
const K = require('../js/vocational-kern');

const WEBSITE = path.join(__dirname, '..'), DELEN = ['woorden', 'luisteren', 'document'];
const isDing = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

// Kijkt een map na. Met 'map' kun je ook een andere map controleren, bijvoorbeeld het sjabloon.
function controleer(map = path.join(WEBSITE, 'vocational')) {
  const fouten = [], mis = (waar, wat) => fouten.push(`${waar}: ${wat}`), regels = [];
  const lees = (naam) => { try { return JSON.parse(fs.readFileSync(path.join(map, naam), 'utf8')); } catch (fout) { mis(naam, fout.code === 'ENOENT' ? 'dit bestand ontbreekt' : `dit bestand kan niet worden gelezen (${fout.message})`); return null; } };
  const telling = { profielen: 0, situaties: 0, routes: 0, vragen: 0, beslismomenten: 0, velden: 0, berichten: 0, rolkaarten: 0, woorden: 0 };
  const overzicht = lees('overzicht.json'), opnames = lees('opnames/lijst.json'); if (!overzicht || !opnames) return { fouten, telling, regels };
  const platen = new Set(fs.existsSync(path.join(map, 'plaatjes')) ? fs.readdirSync(path.join(map, 'plaatjes')).filter((n) => n.endsWith('.svg')).map((n) => n.slice(0, -4)) : []);
  const hulp = { mis, platen, regels, telling, niveaus: overzicht.niveaus.map((n) => n.id) };

  uniek(mis, 'overzicht.json, profielen', overzicht.profielen.map((p) => p.id)); uniek(mis, 'overzicht.json, lessen', overzicht.lessen.map((l) => l.id)); uniek(mis, 'overzicht.json, niveaus', hulp.niveaus);
  if (!hulp.niveaus.includes(overzicht.standaard.niveau)) mis('overzicht.json', 'het standaardniveau bestaat niet');
  for (const d of overzicht.duren) if (K.minuten(overzicht, d.id) !== Number(d.id)) mis('overzicht.json', `de stappen van de route van ${d.id} minuten zijn samen ${K.minuten(overzicht, d.id)} minuten`);
  if (overzicht.rubric.length !== 4 || overzicht.rubric.some((r) => r.punten.length !== 3 || r.punten.some((t) => !t.trim()))) mis('overzicht.json, rubric', 'er moeten vier onderdelen zijn, met uitleg bij 0, 1 en 2 punten');
  for (const p of overzicht.profielen) { telling.profielen += 1; plaat(hulp, `overzicht.json, ${p.id}`, p.plaat); if (!p.lessen.length) mis(`overzicht.json, ${p.id}`, 'dit profiel heeft nog geen les'); for (const id of p.lessen) if (overzicht.lessen.find((l) => l.id === id)?.profiel !== p.id) mis(`overzicht.json, ${p.id}`, `de les "${id}" staat niet bij de lessen van dit profiel`); }

  const versies = [];
  for (const meta of overzicht.lessen) {
    const naam = `lessen/${meta.id}.json`, les = lees(naam), docent = lees(`docent/${meta.id}.json`); if (!les || !docent) continue;
    telling.situaties += 1; if (!overzicht.profielen.some((p) => p.lessen.includes(meta.id))) mis('overzicht.json', `de les "${meta.id}" hoort bij geen profiel`);
    for (const k of ['id', 'profiel', 'titel', 'nl', 'taak', 'eind', 'werkplek']) if (les[k] !== meta[k]) mis(naam, `"${k}" is anders dan in overzicht.json`);
    if (Object.keys(les.versies).join() !== meta.niveaus.join()) mis(naam, `overzicht.json noemt de niveaus ${meta.niveaus.join(', ')}, maar in de les staan ${Object.keys(les.versies).join(', ')}`);
    kijkLes(hulp, naam, les, docent); versies.push(...Object.values(les.versies).map((v) => v.id));
  }
  uniek(mis, 'lessen', versies); uniek(mis, 'geluid', regels.map((r) => r.id));
  const opSchijf = fs.existsSync(path.join(map, 'lessen')) ? fs.readdirSync(path.join(map, 'lessen')) : []; for (const n of opSchijf) if (!overzicht.lessen.some((l) => `${l.id}.json` === n)) mis(`lessen/${n}`, 'deze les staat niet in overzicht.json');
  for (const [id, bestand] of Object.entries(opnames.opnames)) { if (!regels.some((r) => r.id === id)) mis('opnames/lijst.json', `"${id}" hoort bij geen zin`); if (!fs.existsSync(path.join(map, 'opnames', bestand))) mis('opnames/lijst.json', `het bestand "${bestand}" ontbreekt`); }
  return { fouten, telling, regels };
}

function uniek(mis, waar, ids) { for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) mis(waar, `"${id}" staat er twee keer`); }
const plaat = ({ mis, platen }, waar, naam) => { if (!platen.has(naam)) mis(waar, `het plaatje "${naam}" bestaat niet`); };

function kijkLes(hulp, naam, les, docent) {
  const { mis, regels, telling } = hulp, vol = (waar, tekst) => { if (typeof tekst !== 'string' || !tekst.trim()) mis(waar, 'hier ontbreekt tekst'); else if (tekst !== tekst.trim() || /\s{3}/.test(tekst)) mis(waar, 'er staat een spatie te veel'); };
  const zeg = (id, soort, wie, tekst, regie = '') => regels.push({ id, les: les.id, soort, wie: les.personen[wie], tekst, regie });
  if (!/^[a-z0-9-]+$/.test(les.id)) mis(naam, 'een id heeft alleen kleine letters, cijfers en streepjes'); if (!(les.versie >= 1)) mis(naam, 'het getal bij "versie" ontbreekt');
  if (Object.keys(les.personen).length !== 2 || !les.personen[les.jij]) mis(naam, 'er moeten twee personen zijn, en "jij" is een van hen');
  for (const [id, p] of Object.entries(les.personen)) { vol(`${naam}, ${id}`, p.naam); vol(`${naam}, ${id}`, p.rol); if (!['v', 'm'].includes(p.stem)) mis(`${naam}, ${id}`, 'de stem moet "v" of "m" zijn'); }
  if (new Set(Object.values(les.personen).map((p) => p.stem)).size < 2) mis(naam, 'geef de twee personen een verschillende stem');
  for (const [id, w] of Object.entries(les.woorden)) {
    telling.woorden += 1; for (const k of ['en', 'nl', 'zin', 'zinNl']) vol(`${naam}, woord ${id}`, w[k]); if (w.beeld) plaat(hulp, `${naam}, woord ${id}`, w.beeld);
    if (!Object.values(les.versies).some((v) => v.woorden.includes(id))) mis(`${naam}, woord ${id}`, 'dit woord wordt in geen enkele versie gebruikt');
    zeg(`woord/${les.id}/${id}`, 'Woord', null, w.en.replace(/\s*…$/, '')); zeg(`zin/${les.id}/${id}`, 'Voorbeeldzin', null, w.zin);
  }

  for (const [niveau, v] of Object.entries(les.versies)) {
    const waar = `${naam}, ${niveau}`; telling.routes += 1; if (!hulp.niveaus.includes(niveau)) mis(waar, 'dit niveau staat niet in overzicht.json');
    for (const k of ['id', 'shift', 'woorden', 'zinnen', 'documenten', 'toon', 'gesprek', 'vragen', 'dialoog', 'solo', 'rondes', 'taak', 'exit']) if (v[k] === undefined) { mis(waar, `"${k}" ontbreekt`); return; }
    for (const k of ['rol', 'probleem', 'klaar', 'nl']) vol(`${waar}, shift`, v.shift[k]);
    uniek(mis, `${waar}, woorden`, v.woorden); if (v.woorden.length < 6 || v.woorden.length > 10) mis(waar, `er zijn ${v.woorden.length} woorden. Het moeten er 6 tot 10 zijn`); for (const id of v.woorden) if (!les.woorden[id]) mis(waar, `het woord "${id}" bestaat niet in deze les`);
    if (niveau === 'a1') for (const id of v.woorden) if (!les.woorden[id]?.beeld) mis(waar, `het woord "${id}" heeft geen plaatje. Bij A1 is dat nodig`);
    v.zinnen.forEach(([en, nl], i) => { vol(`${waar}, zinnen`, en); vol(`${waar}, zinnen`, nl); zeg(`${v.id}/zin${i + 1}`, 'Handige zin', null, en); });

    // De documenten
    uniek(mis, `${waar}, documenten`, v.documenten.map((d) => d.id));
    const heeft = (plek, ids) => { if (!Array.isArray(ids) || !ids.length) mis(plek, 'hier hoort een document bij'); else for (const id of ids) if (!v.documenten.some((d) => d.id === id)) mis(plek, `het document "${id}" bestaat niet`); };
    heeft(`${waar}, toon`, v.toon); heeft(`${waar}, solo`, v.solo.toon);
    for (const d of v.documenten) kijkDocument(hulp, `${waar}, document ${d.id}`, d, vol);

    // Het gesprek om naar te luisteren
    if (v.gesprek.length < 5) mis(waar, 'het gesprek is te kort'); uniek(mis, `${waar}, gesprek`, v.gesprek.map((r) => r.id));
    for (const r of v.gesprek) { vol(`${waar}, gesprek ${r.id}`, r.tekst); vol(`${waar}, regie bij ${r.id}`, r.regie); if (!les.personen[r.wie]) mis(`${waar}, gesprek ${r.id}`, `de persoon "${r.wie}" bestaat niet`); if (/^\s*\[|^\w+:/.test(r.tekst)) mis(`${waar}, gesprek ${r.id}`, 'zet een naam of regie niet in de tekst: die wordt voorgelezen'); zeg(`${v.id}/${r.id}`, 'Gesprek', r.wie, r.tekst, r.regie); }
    if (new Set(v.gesprek.map((r) => r.wie)).size < 2) mis(waar, 'in het gesprek praten twee personen');

    // De vragen die de computer nakijkt
    const extra = v.rondes.map((x) => x.controle); uniek(mis, `${waar}, vragen`, [...v.vragen, ...extra].map((x) => x.id)); telling.vragen += v.vragen.length + extra.length;
    if (v.vragen.length < 6) mis(waar, `er zijn ${v.vragen.length} vragen. Het moeten er minstens 6 zijn`); for (const deel of DELEN) if (!v.vragen.some((x) => x.deel === deel)) mis(waar, `er is geen vraag bij "${deel}"`);
    if (v.vragen.filter((x) => x.hoofd).length !== 1 || v.vragen.find((x) => x.deel === 'luisteren')?.hoofd !== true) mis(waar, 'de eerste luistervraag moet de hoofdvraag zijn ("hoofd": true)');
    for (const x of [...v.vragen, ...extra]) kijkVraag(mis, `${waar}, vraag ${x.id}`, x, vol, v);

    // De gesprekken met keuzes
    const klant = Object.keys(les.personen).find((id) => id !== les.jij);
    for (const [soort, g] of [['dialoog', v.dialoog], ['solo', v.solo]]) {
      const eindes = kijkGesprek(mis, `${waar}, ${soort}`, g, vol, klant); if (soort === 'dialoog') telling.beslismomenten += K.momenten(g).length;
      const uit = v.taak.uitkomsten ? Object.keys(v.taak.uitkomsten) : ['afspraak']; if (soort === 'dialoog' && [...eindes].sort().join() !== [...uit].sort().join()) mis(`${waar}, dialoog`, `de eindes (${[...eindes].join(', ')}) passen niet bij de uitkomsten van de taak (${uit.join(', ')})`);
      const kop = soort === 'solo' ? `${v.id}/solo-` : `${v.id}/`;
      for (const [id, p] of Object.entries(g.punten)) { zeg(`${kop}${id}`, soort === 'solo' ? 'Zelf oefenen' : 'Keuzegesprek', p.wie, p.zegt); for (const o of p.opties ?? []) if (o.reactie) zeg(`${kop}${id}-${o.id}`, 'Reactie van de klant', p.wie, o.reactie); }
    }
    vol(`${waar}, solo`, v.solo.nl);

    // Het rollenspel
    if (v.rondes.length !== 2) mis(waar, 'er moeten twee rondes zijn');
    v.rondes.forEach((ronde, i) => { for (const rol of ['a', 'b']) { telling.rolkaarten += 1; const kaart = ronde[rol]; if (!kaart?.tekst?.length) { mis(`${waar}, ronde ${i + 1}`, `rol ${rol.toUpperCase()} heeft geen tekst`); continue; } kaart.tekst.forEach((t) => vol(`${waar}, ronde ${i + 1}, rol ${rol.toUpperCase()}`, t)); if (niveau === 'a1') vol(`${waar}, ronde ${i + 1}, rol ${rol.toUpperCase()}, nl`, kaart.nl); } if (ronde.a.toon) mis(`${waar}, ronde ${i + 1}`, 'rol A mag het document niet zien: dan is er geen informatieverschil'); heeft(`${waar}, ronde ${i + 1}, rol B`, ronde.b.toon); });
    if (JSON.stringify(v.rondes[0].a.tekst) === JSON.stringify(v.rondes[1].a.tekst)) mis(waar, 'in ronde 2 moet er iets veranderd zijn');

    kijkTaak(mis, `${waar}, taak`, niveau, v, docent.versies?.[niveau], vol, telling); if (v.taak.mondeling) zeg(`${v.id}/voorbeeld`, 'Voorbeeld', les.jij, v.taak.mondeling);
    vol(`${waar}, exit`, v.exit.nl); if (!(v.exit.check?.length >= 3)) mis(`${waar}, exit`, 'er moeten minstens drie punten zijn om te controleren');
    kijkDocent(mis, `docent/${les.id}.json, ${niveau}`, docent.versies?.[niveau], vol, v.rondes.length);
  }
}

function kijkDocument(hulp, waar, d, vol) {
  const { mis } = hulp; vol(waar, d.titel); vol(waar, d.nl);
  if (d.soort === 'tabel') { for (const rij of d.rijen) { if (rij.length !== d.kop.length) mis(waar, `een rij heeft ${rij.length} vakjes, maar er zijn ${d.kop.length} kolommen`); for (const c of rij) if (isDing(c)) { vol(waar, c.tekst); if (c.beeld) plaat(hulp, waar, c.beeld); } else if (typeof c !== 'string') mis(waar, 'een vakje is leeg'); } }
  else if (d.soort === 'regels') for (const rij of d.regels) { if (rij.length !== 2) mis(waar, 'elke regel heeft een naam en een waarde'); rij.forEach((t) => vol(waar, t)); }
  else if (d.soort === 'kaarten') { uniek(mis, waar, d.kaarten.map((k) => k.kop)); for (const k of d.kaarten) { plaat(hulp, waar, k.beeld); vol(waar, k.kop); k.regels.flat().forEach((t) => vol(waar, t)); } }
  else if (d.soort === 'beeld') { plaat(hulp, waar, d.plaat); vol(waar, d.alt); }
  else mis(waar, `de soort "${d.soort}" bestaat niet`);
}

function kijkVraag(mis, waar, x, vol, versie) {
  vol(waar, x.vraag); vol(waar, x.uitleg); if (x.woord && !versie.woorden.includes(x.woord)) mis(waar, `het woord "${x.woord}" hoort niet bij deze versie`); if (x.deel === 'woorden' && !x.woord) mis(waar, 'zet erbij om welk woord het gaat ("woord")');
  if (x.soort === 'kies') {
    uniek(mis, waar, x.opties.map((o) => o.id)); uniek(mis, `${waar} (hetzelfde antwoord)`, x.opties.map((o) => o.tekst)); if (x.opties.length < 2 || x.opties.length > 4) mis(waar, 'er moeten 2 tot 4 antwoorden zijn'); if (!x.opties.some((o) => o.id === x.goed)) mis(waar, `het goede antwoord "${x.goed}" is geen keuze`);
    for (const o of x.opties) { vol(waar, o.tekst); if (o.id !== x.goed) vol(`${waar}, uitleg bij ${o.id}`, o.uitleg); }
  } else if (x.soort === 'bouw') { uniek(mis, waar, x.delen.map((d) => d.id)); x.delen.forEach((d) => vol(waar, d.tekst)); if (!x.goed?.length || x.goed.some((id) => !x.delen.some((d) => d.id === id))) mis(waar, 'het goede antwoord gebruikt een kaartje dat niet bestaat'); }
  else mis(waar, `de soort "${x.soort}" bestaat niet`);
}

// Kan elk punt bereikt worden, en kom je altijd bij een einde? Leidt een foute keuze naar herstel?
function kijkGesprek(mis, waar, g, vol, klant) {
  const eindes = new Set(), gezien = new Set(), rij = [g.start]; if (!g.punten[g.start]) { mis(waar, `het begin "${g.start}" bestaat niet`); return eindes; }
  while (rij.length) {
    const id = rij.pop(); if (gezien.has(id)) continue; gezien.add(id); const p = g.punten[id]; if (!p) { mis(waar, `het punt "${id}" bestaat niet`); continue; }
    vol(`${waar}, ${id}`, p.zegt); if (p.wie !== klant) mis(`${waar}, ${id}`, 'hier hoort de klant te praten'); if (p.einde) { eindes.add(p.einde); continue; }
    vol(`${waar}, ${id}`, p.vraag); uniek(mis, `${waar}, ${id}`, p.opties.map((o) => o.id)); if (!p.opties.some((o) => o.soort === 'goed') || !p.opties.some((o) => o.soort === 'mis')) mis(`${waar}, ${id}`, 'er moet een goede en een minder goede keuze zijn');
    for (const o of p.opties) {
      vol(`${waar}, ${id}, ${o.id}`, o.tekst); if (!['goed', 'mis'].includes(o.soort)) mis(`${waar}, ${id}, ${o.id}`, 'de soort is "goed" of "mis"'); rij.push(o.naar); const daar = g.punten[o.naar]; if (!daar) continue;
      if (o.soort === 'mis' && !(o.naar === id ? o.reactie : daar.herstel)) mis(`${waar}, ${id}, ${o.id}`, 'na een minder goede keuze moet de klant reageren of moet je het kunnen herstellen');
      if (o.soort === 'goed' && (o.naar === id || daar.herstel)) mis(`${waar}, ${id}, ${o.id}`, 'een goede keuze moet verder gaan');
    }
  }
  for (const id of Object.keys(g.punten)) if (!gezien.has(id)) mis(waar, `bij "${id}" kun je nooit komen`);
  // Vanaf elk punt moet een goede keuze steeds dichter bij het einde komen
  const komtUit = (id, weg = []) => { const p = g.punten[id]; return Boolean(p) && (Boolean(p.einde) || (!weg.includes(id) && p.opties.filter((o) => o.soort === 'goed').every((o) => komtUit(o.naar, [...weg, id])))); };
  for (const id of gezien) if (g.punten[id] && !komtUit(id)) mis(waar, `vanaf "${id}" kom je niet bij een einde`);
  if (K.momenten(g).length < 2) mis(waar, 'er moeten minstens twee beslismomenten zijn');
  return eindes;
}

function kijkTaak(mis, waar, niveau, v, d, vol, telling) {
  const { taak } = v, uit = taak.uitkomsten ? Object.keys(taak.uitkomsten) : [null]; for (const k of ['titel', 'nl', 'aan']) vol(waar, taak[k]);
  uniek(mis, waar, taak.velden.map((f) => f.id)); telling.velden += taak.velden.length; if (taak.velden.length < 2) mis(waar, 'er moeten minstens twee velden zijn');
  for (const f of taak.velden) for (const u of uit) { vol(`${waar}, ${f.id}`, f.label); vol(`${waar}, ${f.id}`, f.tip); const goed = K.bij(f.goed, u); vol(`${waar}, ${f.id}`, goed); if (f.opties && !f.opties.includes(goed)) mis(`${waar}, ${f.id}`, `het goede antwoord "${goed}" is geen keuze`); if (goed && !K.veldGoed(f, goed, u)) mis(`${waar}, ${f.id}`, 'het goede antwoord wordt niet goed gerekend'); if (f.opties?.filter((o) => K.veldGoed(f, o, u)).length > 1) mis(`${waar}, ${f.id}`, 'er zijn twee goede keuzes'); }
  if (niveau === 'a1') { vol(`${waar}, mondeling`, taak.mondeling); return; }
  telling.berichten += 1; const b = taak.bericht; if (!b) { mis(waar, 'er is geen bericht om te schrijven'); return; }
  vol(`${waar}, bericht`, b.opdracht); if (!b.starters?.length) mis(`${waar}, bericht`, 'er zijn geen zinsstarters'); if (!(b.check?.length >= 3)) mis(`${waar}, bericht`, 'er moeten minstens drie punten zijn om te controleren');
  const modellen = taak.uitkomsten ? uit.map((u) => [u, taak.model?.[u]]) : [['model', d?.model]];
  for (const [u, tekst] of modellen) { vol(`${waar}, modelbericht ${u}`, tekst); const n = K.telWoorden(tekst); if (n < b.woorden[0] || n > b.woorden[1]) mis(`${waar}, modelbericht ${u}`, `het heeft ${n} woorden. De leerling krijgt ${b.woorden.join(' tot ')} als richtlijn`); }
}

function kijkDocent(mis, waar, d, vol, rondes) {
  if (!d) { mis(waar, 'er is geen uitleg voor de docent'); return; }
  if (d.doelen?.length !== 3 || d.doelen.some((t) => !t.startsWith('Ik kan '))) mis(waar, 'er moeten drie doelen zijn die beginnen met "Ik kan"'); if (d.oplossing?.length !== rondes) mis(waar, 'er moet bij elke ronde een oplossing staan');
  for (const k of ['woorden', 'luisteren', 'gesprek', 'rollenspel', 'taak']) vol(`${waar}, fouten, ${k}`, d.fouten?.[k]); vol(waar, d.lichter); vol(waar, d.zwaarder); (d.oplossing ?? []).forEach((t) => vol(waar, t));
}

if (require.main === module) {
  const { fouten, telling: t, regels } = controleer();
  if (fouten.length) { console.log(`Er ${fouten.length === 1 ? 'is 1 ding' : `zijn ${fouten.length} dingen`} niet goed:\n`); for (const f of fouten) console.log(` - ${f}`); process.exitCode = 1; }
  else console.log(`Alles klopt. ${t.profielen} profielen, ${t.situaties} situaties, ${t.routes} lesroutes, ${t.vragen} vragen, ${t.beslismomenten} beslismomenten, ${t.velden} invulvelden, ${t.berichten} schrijfopdrachten, ${t.rolkaarten} rolkaarten en ${regels.length} zinnen met geluid.`);
}
module.exports = { controleer };
