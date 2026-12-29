'use strict';

// Ten Past News: de wekelijkse taak. Eén programma voor voorbereiden, controleren en publiceren.
//
//   node server/nieuws/taak.js stand                 hoe staat het ervoor? Verandert niets.
//   node server/nieuws/taak.js tik                   doe wat er nu moet gebeuren. Dit is de opdracht voor een geplande taak.
//   node server/nieuws/taak.js voorbereiden          kies nu een les voor de eerstvolgende editie
//   node server/nieuws/taak.js controleren           kijk de les nog een keer na, met de bronnen
//   node server/nieuws/taak.js publiceren            zet de editie online, als hij is goedgekeurd en het tijd is
//   node server/nieuws/taak.js aan | uit | pauze | verder
//   node server/nieuws/taak.js server | zelf         wie voert "tik" uit: de schoolserver, of een geplande taak van Windows of je hosting
// Achter elke opdracht kan:
//   --droog                    doe alsof. Er wordt niets geschreven en niets gepubliceerd.
//   --nu=2027-01-04T06:00      doe alsof het dit moment is. Werkt alleen samen met --droog.
//
// De status van een editie:
//   concept, gecontroleerd, ingepland, gepubliceerd, tegengehouden of ingetrokken
//
// Een editie heeft één vaste sleutel: het weekjaar en het weeknummer. Twee keer starten geeft dus nooit twee edities.

const Tijd = require('./tijd');
const { maakOpslag } = require('./opslag');
const { controleer, kijkBronnen, afdruk } = require('./controle');
const Maker = require('./maker');

const KLAAR = ['gepubliceerd', 'ingetrokken'];
const HOOGSTENS_VERSIES = 10;

// klok, haal en opslag kun je vervangen. Zo testen we een heel jaar in een paar seconden, zonder internet.
function maakTaak({ opslag = maakOpslag(), klok = () => Date.now(), haal = fetch, zeg = () => {} } = {}) {
  const nu = () => klok(), plan = () => opslag.instel().plan;
  const noteer = (d, wat, door = 'de taak') => { d.geschiedenis = [...(d.geschiedenis ?? []), { op: nu(), wat, door }].slice(-60); opslag.verslag({ op: nu(), id: d.id, wat, status: d.status, door }); zeg(`${d.id}: ${wat}`); };
  const dagVan = (id) => { const [jaar, week] = id.split('-w').map(Number); return Temporal.PlainDate.from({ year: jaar, month: 1, day: 4 }).add({ weeks: week - 1 }).subtract({ days: Temporal.PlainDate.from({ year: jaar, month: 1, day: 4 }).dayOfWeek - plan().publiceerdag }); };
  const editieVan = (id) => Tijd.editieOp(dagVan(id), plan());
  const eerdere = (id) => opslag.dossiers().filter((d) => d.status === 'gepubliceerd' && d.id < id).map((d) => d.editie).slice(0, 12);
  const bewaar = (d, wat, door) => { if (wat) noteer(d, wat, door); opslag.bewaar(d); return d; };
  const mislukt = (d) => d.controles.punten.filter((p) => p.stand === 'fout' || p.stand === 'mens').map((p) => `${p.onderdeel}${p.niveau ? ` ${p.niveau}` : ''}: ${p.tekst}`).join(' ');

  // De goede kop staat niet altijd op dezelfde plek, en nooit drie keer achter elkaar op dezelfde
  function verdeelKoppen(les, id, vorige) {
    const som = [...id].reduce((n, t) => (n * 31 + t.charCodeAt(0)) >>> 0, 7); let goed = som % 2 ? 'a' : 'b';
    if (vorige.length >= 2 && vorige[0].koppen.goed === goed && vorige[1].koppen.goed === goed) goed = goed === 'a' ? 'b' : 'a';
    if (les.koppen.goed === goed) return les;
    return { ...les, koppen: { ...les.koppen, a: les.koppen.b, b: les.koppen.a, goed } };
  }
  const maakEditie = (les, doel, vorige) => { const { status, versie, id, jaar, week, gepubliceerd, ...rest } = les; const e = rest.koppen?.a && rest.koppen.b ? verdeelKoppen(rest, doel.id, vorige) : rest; return { id: doel.id, jaar: doel.jaar, week: doel.week, reeks: 'ten-past-news', versie: 1, ...e, correcties: les.correcties ?? [] }; };

  // ---------- 1. Voorbereiden ----------
  // keuze: de sleutel van een andere kandidaat. weg: kandidaten die net zijn afgekeurd.
  async function voorbereiden({ id, keuze = null, weg = [], door } = {}) {
    const doel = id ? editieVan(id) : Tijd.huidige(nu(), plan()), oud = opslag.dossier(doel.id);
    if (oud && KLAAR.includes(oud.status)) return oud;
    if (oud?.handmatig && !keuze) return oud;   // een les die je zelf hebt bewerkt, overschrijven we nooit vanzelf
    const vorige = eerdere(doel.id), gebruikt = new Set(opslag.dossiers().filter((d) => d.id !== doel.id && d.status !== 'tegengehouden').map((d) => d.kandidaat).filter(Boolean));
    const lijst = await Maker.kandidaten({ maker: opslag.instel().maker, opslag, editie: doel, eerdere: vorige, gebruikt, haal });
    const beoordeeld = lijst.map(({ sleutel, les, reden }) => {
      if (!les || reden) return { sleutel, titel: les?.titel ?? sleutel, thema: les?.thema, goed: false, reden: reden ?? 'Onbekende fout.' };
      const editie = maakEditie(les, doel, vorige), uit = controleer(editie, { dag: doel.dag, eerdere: vorige });
      return { sleutel, titel: les.titel, thema: les.thema, goed: uit.goed && !weg.includes(sleutel), mens: uit.mens, punten: uit.goed ? Maker.score(les, { dag: doel.dag, eerdere: vorige }) : 0, reden: weg.includes(sleutel) ? 'Net afgekeurd bij de laatste controle.' : uit.goed ? '' : uit.punten.filter((p) => ['fout', 'mens'].includes(p.stand)).slice(0, 3).map((p) => p.tekst).join(' '), editie, uit };
    }).sort((a, b) => b.goed - a.goed || (b.punten ?? 0) - (a.punten ?? 0));
    const beste = keuze ? beoordeeld.find((k) => k.sleutel === keuze && k.editie) : beoordeeld.find((k) => k.goed);
    if (keuze && !beste) throw new Error('Deze les kan nu niet gekozen worden.');
    const d = { ...(oud ?? { id: doel.id, dag: doel.dag, gemaakt: nu(), geschiedenis: [], versies: [] }), pogingen: 0, volgendePoging: null, handmatig: false, kandidaten: beoordeeld.map(({ editie, uit, ...rest }) => rest).slice(0, 20) };
    if (!beste) return bewaar({ ...d, status: 'tegengehouden', editie: null, controles: null, kandidaat: null, reden: beoordeeld.length ? 'Geen van de lessen die klaarliggen, komt door de controles.' : 'Er ligt geen les klaar in de wachtrij.' }, 'Geen geschikte les gevonden. Er verschijnt niets.', door);
    const n = { ...d, kandidaat: beste.sleutel, editie: beste.editie, controles: { ...beste.uit, op: nu() } };
    return bewaar({ ...n, status: beste.goed || beste.uit.goed ? 'gecontroleerd' : 'tegengehouden', reden: beste.uit.goed ? '' : mislukt(n) }, `Concept gemaakt van ${beste.sleutel}.`, door);
  }

  // Gaat het maken zelf mis, bijvoorbeeld door een storing? Dan proberen we het later nog een keer.
  async function maakVeilig(doel) {
    try { return await voorbereiden({ id: doel.id }); } catch (fout) { return herkans(opslag.dossier(doel.id) ?? { id: doel.id, dag: doel.dag, gemaakt: nu(), status: 'concept', editie: null, kandidaten: [], versies: [], geschiedenis: [] }, `Het maken van een les lukte niet: ${fout.message.slice(0, 160)}`); }
  }

  // ---------- 2. De laatste controle ----------
  async function controleren({ id, door, vervang = true } = {}) {
    const doel = id ? editieVan(id) : Tijd.huidige(nu(), plan()), d = opslag.dossier(doel.id); if (!d?.editie || KLAAR.includes(d.status)) return d;
    const uit = { ...controleer(d.editie, { dag: doel.dag, eerdere: eerdere(doel.id) }), op: nu() };
    if (uit.goed && opslag.instel().bronnenOphalen) {
      uit.bronnen = await kijkBronnen(d.editie, haal); const weg = uit.bronnen.filter((b) => b.stand === 'weg'), los = new Set(uit.bronnen.filter((b) => b.stand === 'goed').map((b) => d.editie.bronnen.find((x) => x.id === b.id).herkomst));
      if (weg.length) { uit.goed = false; uit.punten.push({ onderdeel: 'Bronnen', stand: 'fout', tekst: `Deze bron bestaat niet meer: ${weg.map((b) => b.uitgever).join(', ')}.` }); }
      else if (los.size < 2) { uit.goed = false; uit.tijdelijk = true; uit.punten.push({ onderdeel: 'Bronnen', stand: 'fout', tekst: 'Minder dan twee losse bronnen gaven antwoord. We proberen het zo nog een keer.' }); }
    }
    const n = { ...d, controles: uit };
    if (uit.goed) return bewaar({ ...n, status: 'ingepland', reden: '', pogingen: 0, volgendePoging: null }, 'De laatste controle is goed. De editie is ingepland.', door);
    if (uit.tijdelijk) return herkans(n, 'De bronnen waren even niet te bereiken.', door);
    bewaar({ ...n, status: 'tegengehouden', reden: mislukt(n) }, 'Tegengehouden bij de laatste controle.', door);
    if (!vervang || d.handmatig) return opslag.dossier(doel.id);
    // De les is afgekeurd. Is er een andere die wel goed is? Dan nemen we die, één keer.
    const ander = await voorbereiden({ id: doel.id, weg: [d.kandidaat], door });
    return ander.status === 'gecontroleerd' ? controleren({ id: doel.id, door, vervang: false }) : ander;
  }
  // Iets lukt tijdelijk niet. We proberen het nog een paar keer, met steeds wat tijd ertussen. Daarna stoppen we.
  function herkans(d, reden, door) {
    const p = plan(), pogingen = (d.pogingen ?? 0) + 1, op = pogingen >= p.maxPogingen;
    return bewaar({ ...d, pogingen, reden, volgendePoging: op ? null : nu() + p.pogingNaMinuten * Tijd.MINUUT * pogingen, status: op ? 'tegengehouden' : d.status }, op ? `${reden} Na ${pogingen} keer stoppen we. Kies in het beheer "Probeer opnieuw".` : `${reden} Poging ${pogingen} van ${p.maxPogingen}.`, door);
  }

  // ---------- 3. Publiceren ----------
  function publiceren({ id, door } = {}) {
    const doel = id ? editieVan(id) : Tijd.huidige(nu(), plan()), d = opslag.dossier(doel.id);
    if (!d) return null; if (d.status === 'gepubliceerd') return d;   // al gedaan: er komt geen tweede
    if (d.status !== 'ingepland') return d;
    if (nu() < doel.publiceren) return d; if (nu() >= doel.einde) return bewaar({ ...d, status: 'tegengehouden', reden: 'Het is te laat voor deze week. Er komt geen oude editie achteraf.' }, 'Te laat om nog te publiceren.', door);
    if (afdruk(d.editie) !== d.controles?.afdruk) return bewaar({ ...d, status: 'concept', reden: 'De les is veranderd na de controle. Hij moet eerst opnieuw worden nagekeken.' }, 'Veranderd na de controle.', door);
    const dag = Tijd.dagVan(nu(), plan().tijdzone).toString(), editie = { ...d.editie, status: 'gepubliceerd', gepubliceerd: dag };
    // "actief" zegt op de website: elke week komt er vanzelf een les. Dat zeggen we pas als de taak zelf al twee weken achter elkaar publiceerde.
    const instel = opslag.instel(), vorige = opslag.dossier(Tijd.editieOp(Temporal.PlainDate.from(doel.dag).subtract({ days: 7 }), plan()).id), actief = instel.aan && !instel.pauze && !door && vorige?.status === 'gepubliceerd' && vorige.vanzelf === true;
    try {
      opslag.zetOnline(editie, { actief });
      if (!opslag.droog && opslag.online(doel.id)?.versie !== editie.versie) throw new Error('De website laat nog een andere versie zien.');
    } catch (fout) { return herkans(d, `Het publiceren lukte niet: ${fout.message.slice(0, 160)}`, door); }
    return bewaar({ ...d, status: 'gepubliceerd', editie, gepubliceerdOp: nu(), vanzelf: !door, reden: '', pogingen: 0, volgendePoging: null }, `Gepubliceerd, versie ${editie.versie}.`, door);
  }

  // ---------- De planning ----------
  // Doet alles wat nu moet gebeuren, in de goede volgorde. Elke minuut aanroepen mag: is er niets te doen, dan gebeurt er niets.
  async function tik({ alsof = false } = {}) {
    const instel = opslag.instel(); if (!instel.aan && !alsof) return { stil: 'De wekelijkse taak staat uit.' }; if (instel.pauze) return { stil: 'De wekelijkse taak staat op pauze.' };
    return opslag.metSlot(async () => {
      if (!opslag.droog && (!instel.laatsteTik || nu() - instel.laatsteTik > 4 * Tijd.MINUUT)) opslag.zetInstel({ laatsteTik: nu() });
      const doel = Tijd.huidige(nu(), plan()); let d = opslag.dossier(doel.id);
      if (d && KLAAR.includes(d.status)) return d;
      if (nu() >= doel.einde) return d ?? bewaar({ id: doel.id, dag: doel.dag, gemaakt: nu(), status: 'tegengehouden', editie: null, kandidaten: [], versies: [], geschiedenis: [], reden: 'De server stond uit toen deze editie moest verschijnen. We slaan deze week over.' }, 'Gemist. We halen geen oude edities in.');
      if (d?.volgendePoging && nu() < d.volgendePoging) return d;
      // Zondag lag er geen goede les klaar? Dan kijken we vlak voor het publiceren nog één keer. Misschien heb jij er een klaargezet.
      if (d?.status === 'tegengehouden' && !d.editie && !d.laatsteKans && nu() >= doel.controle) { opslag.bewaar({ ...d, laatsteKans: true }); d = await maakVeilig(doel); }
      if (d?.status === 'tegengehouden') return d;   // wacht op jou, of op volgende week
      if (!d || !d.editie) d = await maakVeilig(doel);
      if (d.status === 'concept' && nu() < doel.controle) return d;
      if (['concept', 'gecontroleerd'].includes(d.status) && nu() >= doel.controle) d = await controleren();
      if (d.status === 'ingepland' && nu() >= doel.publiceren) d = publiceren();
      return d;
    });
  }

  // ---------- Handelingen van de eigenaar ----------
  const eis = (id) => { const d = opslag.dossier(id); if (!d) throw new Error('Deze editie bestaat niet.'); return d; };
  const metVersie = (d) => [...(d.versies ?? []), ...(d.editie ? [{ versie: d.editie.versie, op: nu(), editie: d.editie }] : [])].slice(-HOOGSTENS_VERSIES);
  const vast = (d, nieuw) => ({ ...nieuw, id: d.id, jaar: d.editie?.jaar ?? editieVan(d.id).jaar, week: d.editie?.week ?? editieVan(d.id).week, reeks: 'ten-past-news' });
  // Een concept aanpassen. Daarna zijn alle controles opnieuw nodig.
  function bewerk(id, nieuw, door) {
    const d = eis(id); if (KLAAR.includes(d.status)) throw new Error('Deze editie is al gepubliceerd. Gebruik een correctie.');
    const editie = { ...vast(d, nieuw), versie: d.editie?.versie ?? 1 }, uit = { ...controleer(editie, { dag: d.dag, eerdere: eerdere(id) }), op: nu() };
    return bewaar({ ...d, versies: metVersie(d), editie, handmatig: true, controles: uit, status: uit.goed ? 'gecontroleerd' : 'concept', reden: uit.goed ? '' : mislukt({ controles: uit }), pogingen: 0, volgendePoging: null }, 'Met de hand aangepast.', door);
  }
  // Een mens heeft een gevoelig onderwerp gelezen en vindt het goed
  const keurGoed = (id, door) => { const d = eis(id); return bewerk(id, { ...d.editie, goedgekeurdDoor: 'eigenaar' }, door); };
  // Een fout in een gepubliceerde editie: dezelfde editie, een nieuwe versie, en een zichtbare regel op de pagina.
  function corrigeer(id, nieuw, tekst, door) {
    const d = eis(id); if (d.status !== 'gepubliceerd') throw new Error('Alleen een gepubliceerde editie krijgt een correctie.'); if (!tekst || tekst.trim().length < 5) throw new Error('Schrijf op wat er is verbeterd. Lezers zien die zin.');
    const dag = Tijd.dagVan(nu(), plan().tijdzone).toString(), editie = { ...vast(d, nieuw), status: 'gepubliceerd', gepubliceerd: d.editie.gepubliceerd, versie: d.editie.versie + 1, correcties: [...(d.editie.correcties ?? []), { datum: dag, tekst: tekst.trim().slice(0, 300) }] };
    const uit = { ...controleer(editie, { dag: d.dag, eerdere: eerdere(id) }), op: nu() }; if (!uit.goed) throw Object.assign(new Error(`De nieuwe tekst komt niet door de controles. ${mislukt({ controles: uit })}`), { controles: uit });
    opslag.zetOnline(editie); return bewaar({ ...d, versies: metVersie(d), editie, controles: uit }, `Correctie, versie ${editie.versie}.`, door);
  }
  function terugzetten(id, versie, door) {
    const d = eis(id), oud = [...(d.versies ?? [])].reverse().find((v) => v.versie === Number(versie) || String(v.op) === String(versie)); if (!oud) throw new Error('Deze versie is er niet meer.');
    return d.status === 'gepubliceerd' ? corrigeer(id, oud.editie, `We hebben versie ${oud.versie} van deze les teruggezet.`, door) : bewerk(id, oud.editie, door);
  }
  function intrekken(id, reden, door) { const d = eis(id); if (d.status === 'gepubliceerd') opslag.haalOffline(id, reden || 'Er klopte iets niet aan dit bericht.'); return bewaar({ ...d, status: 'ingetrokken', reden: reden ?? '' }, 'Ingetrokken.', door); }
  // Opnieuw proberen, bijvoorbeeld na een storing of als er een nieuwe les in de wachtrij staat
  async function opnieuw(id, door) {
    let d = eis(id); if (KLAAR.includes(d.status)) return d; const doel = editieVan(id); if (nu() >= doel.einde) throw new Error('Deze week is voorbij. We publiceren geen oude edities.');
    opslag.bewaar({ ...d, pogingen: 0, volgendePoging: null, status: d.editie ? 'gecontroleerd' : d.status });
    d = d.editie ? await controleren({ id, door }) : await voorbereiden({ id, door });
    return d;
  }

  // ---------- Hoe staat het ervoor? ----------
  function stand() {
    const instel = opslag.instel(), p = plan(), v = Tijd.volgende(nu(), p), bezig = Tijd.huidige(nu(), p), ligtKlaar = opslag.wachtrij().length, draait = instel.laatsteTik && nu() - instel.laatsteTik < 15 * Tijd.MINUUT;
    const niveau = !instel.aan ? (ligtKlaar || instel.maker !== 'wachtrij' ? 'klaar' : 'getest') : instel.pauze ? 'pauze' : draait ? 'actief' : 'stil';
    const TEKST = { getest: 'Lokaal getest. De wekelijkse taak staat uit en er ligt nog geen les klaar.', klaar: 'Klaar om te activeren. De wekelijkse taak staat nog uit.', pauze: 'Op pauze. Er verschijnt niets tot je hem weer aanzet.', actief: 'Actief. De taak draait en kijkt elke paar minuten of er iets moet gebeuren.', stil: 'De taak staat aan, maar heeft zich de laatste vijftien minuten niet gemeld. Draait de server wel?' };
    return { niveau, tekst: TEKST[niveau], nu: nu(), volgende: { id: v.id, week: v.week, jaar: v.jaar, publiceren: v.publiceren, tekst: Tijd.toon(v.publiceren, p.tijdzone) }, bezig: { id: bezig.id, status: opslag.dossier(bezig.id)?.status ?? null }, instel, ligtKlaar, laatste: opslag.verslagen(1)[0] ?? null };
  }

  return { voorbereiden, controleren, publiceren, tik, bewerk, keurGoed, corrigeer, terugzetten, intrekken, opnieuw, stand, editieVan };
}

module.exports = { maakTaak };

// ---------- Vanaf de opdrachtregel ----------
if (require.main === module) (async () => {
  const [wat = 'stand', ...rest] = process.argv.slice(2), droog = rest.includes('--droog'), alsof = rest.find((r) => r.startsWith('--nu='))?.slice(5);
  if (alsof && !droog) { console.log('De keuze --nu werkt alleen samen met --droog. Er is niets gedaan.'); process.exitCode = 1; return; }
  const klok = alsof ? (() => { const m = Temporal.PlainDateTime.from(alsof).toZonedDateTime(Tijd.STANDAARD.tijdzone).epochMilliseconds; return () => m; })() : () => Date.now();
  const opslag = maakOpslag({ droog }), taak = maakTaak({ opslag, klok, zeg: (t) => console.log(`  ${t}`) });
  if (droog) console.log('Dit is een proefrit. Er wordt niets geschreven en niets gepubliceerd.');
  const laat = (d) => { if (!d) return console.log('Er is nog geen editie voor deze week.'); if (d.stil || d.overgeslagen) return console.log(d.stil ?? d.overgeslagen); console.log(`Editie ${d.id}: ${d.status}.${d.editie ? ` ${d.editie.titel}` : ''}${d.reden ? `\n${d.reden}` : ''}`); };
  const zet = (instel, tekst) => { opslag.zetInstel(instel); if (instel.pauze || instel.aan === false) opslag.zetActief(false); opslag.verslag({ op: klok(), wat: tekst, door: 'opdrachtregel' }); console.log(tekst); };
  if (wat === 'stand') { const s = taak.stand(); console.log(`${s.tekst}\nEerstvolgende editie: ${s.volgende.id}, op ${s.volgende.tekst}.\nLessen in de wachtrij: ${s.ligtKlaar}.\nPrivémap: ${opslag.prive}`); }
  else if (wat === 'tik') { if (!droog && opslag.instel().aan && opslag.instel().eigenaar === 'server') console.log('De schoolserver voert deze taak al uit. Er mag er maar één zijn. Kies eerst: taak.js zelf'); else laat(await taak.tik({ alsof: droog })); }
  else if (['voorbereiden', 'controleren', 'publiceren'].includes(wat)) laat(await opslag.metSlot(() => taak[wat]({ door: 'opdrachtregel' })));
  else if (wat === 'aan') zet({ aan: true, pauze: false }, 'De wekelijkse taak staat aan.');
  else if (wat === 'uit') zet({ aan: false }, 'De wekelijkse taak staat uit.');
  else if (wat === 'zelf') zet({ eigenaar: 'taak' }, 'Vanaf nu voert een geplande taak dit uit, en niet de schoolserver.');
  else if (wat === 'server') zet({ eigenaar: 'server' }, 'Vanaf nu voert de schoolserver dit uit.');
  else if (wat === 'pauze') zet({ pauze: true }, 'De wekelijkse taak staat op pauze.');
  else if (wat === 'verder') zet({ pauze: false }, 'De wekelijkse taak gaat weer verder.');
  else { console.log('Deze opdracht ken ik niet. Kijk bovenaan in server/nieuws/taak.js.'); process.exitCode = 1; }
  if (droog && opslag.zouSchrijven.length) console.log(`Dit zou er veranderen: ${opslag.zouSchrijven.join(', ')}.`);
})().catch((fout) => { console.error(`Dit is niet gelukt: ${fout.message}`); process.exitCode = 1; });
