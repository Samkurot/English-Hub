'use strict';

// Vocational English: de regels van de lessen.
// Dit bestand weet of een antwoord goed is, waar een gesprek heen gaat en hoe de score tot stand komt.
// Het tekent niets en het bewaart niets. De test (server/proef/vocational.test.js) en hulp/vocational-controle.js gebruiken ditzelfde bestand.

const VocKern = (() => {
  // ---------- Is het antwoord goed? ----------

  function kijkNa(vraag, antwoord) {
    if (vraag.soort === 'bouw') return antwoord.length === vraag.goed.length && antwoord.every((id, i) => id === vraag.goed[i]);
    return antwoord === vraag.goed;
  }

  // Een leerling typt een tijd of een prijs op zijn eigen manier. 10.45 en 10:45 zijn allebei goed, net als €158 en 158 euros.
  function maakGelijk(tekst) {
    const t = `${tekst ?? ''}`.toLowerCase().replaceAll('’', "'").replace(/(\d),(\d)/g, '$1.$2').replace(/€|\beuros?\b/g, ' ').replace(/^\s*(room|table|size|shelf)\s+/, '').replace(/\s+/g, ' ').trim().replace(/[.!]$/, '');
    const tijd = t.match(/^(\d{1,2})[.:](\d{2})$/); if (tijd) return `${Number(tijd[1])}:${tijd[2]}`;
    return t.replace(/^(\d{3,})\.00$/, '$1');
  }
  // Op B1 hangt het goede antwoord af van wat je hebt afgesproken: de uitkomst.
  const bij = (waarde, uitkomst) => (waarde && typeof waarde === 'object' && !Array.isArray(waarde) ? waarde[uitkomst] : waarde);
  function veldGoed(veld, antwoord, uitkomst = null) {
    const goed = [bij(veld.goed, uitkomst), ...(bij(veld.ook, uitkomst) ?? [])].filter((x) => x !== undefined).map(maakGelijk);
    return Boolean(maakGelijk(antwoord)) && goed.includes(maakGelijk(antwoord));
  }


  // ---------- Het gesprek met keuzes ----------
  // Een gesprek bestaat uit punten. Bij elk punt zegt de klant iets en kies jij een reactie.
  // Een foute keuze gaat naar een punt waar je het kunt herstellen, of de klant reageert en je kiest opnieuw.

  function kies(gesprek, punt, optieId) {
    const hier = gesprek.punten[punt], optie = hier?.opties?.find((o) => o.id === optieId); if (!optie) return null;
    const daar = gesprek.punten[optie.naar];
    return { optie, goed: optie.soort === 'goed', opnieuw: optie.naar === punt, reactie: optie.reactie ?? null, naar: optie.naar, einde: daar?.einde ?? null };
  }
  // De echte beslismomenten: de punten waar je niet bezig bent met herstellen.
  const momenten = (gesprek) => Object.entries(gesprek.punten).filter(([, p]) => p.opties && !p.herstel).map(([id]) => id);


  // ---------- De route: 45 of 15 minuten ----------

  const stappenVan = (overzicht, duur) => overzicht.stappen.filter((s) => s.min[duur]).map((s) => ({ ...s, min: s.min[duur] }));
  const minuten = (overzicht, duur) => stappenVan(overzicht, duur).reduce((som, s) => som + s.min, 0);
  // In de korte route is er geen losse stap met woorden. De twee woordvragen staan dan bij de eerste stap.
  const vragenBij = (versie, stap, duur) => versie.vragen.filter((v) => (v.deel === 'woorden' ? stap === (duur === '15' ? 'shift' : 'woorden') : stap === 'luisteren'));
  // Bestaat een stap niet in de andere route? Dan ga je naar de stap die er het dichtst voor ligt.
  function stapIn(overzicht, duur, stap) {
    const rij = overzicht.stappen, hier = rij.findIndex((s) => s.id === stap); if (hier < 0) return stap === 'klaar' ? 'klaar' : rij[0].id;
    return [...rij.slice(0, hier + 1)].reverse().find((s) => s.min[duur])?.id ?? rij[0].id;
  }


  // ---------- Zoeken op profiel, niveau, tijd en vaardigheid ----------

  // Waar in de les oefen je een vaardigheid? null betekent: niet in deze route.
  function waarOefenJe(vaardigheid, niveau, duur) {
    const kort = duur === '15';
    return { woorden: kort ? 'shift' : 'woorden', luisteren: 'luisteren', lezen: 'luisteren', spreken: kort ? null : 'rollen', schrijven: kort || niveau === 'a1' ? null : 'afronden' }[vaardigheid] ?? null;
  }
  function zoek(overzicht, { profiel = '', niveau = '', duur = '', vaardigheid = '' } = {}) {
    const niveaus = niveau ? [niveau] : overzicht.niveaus.map((n) => n.id), duren = duur ? [duur] : overzicht.duren.map((d) => d.id);
    return overzicht.lessen.filter((les) => (!profiel || les.profiel === profiel) && niveaus.some((n) => les.niveaus.includes(n) && (!vaardigheid || duren.some((d) => waarOefenJe(vaardigheid, n, d)))));
  }


  // ---------- De score ----------
  // Een vraag telt als goed wanneer hij in één keer goed was. 'm' is hoe je een luistervraag deed:
  // gehoord, gelezen of voorgelezen (door de docent). Alleen gehoord telt als luisteren.

  function score(versie, vragen = {}) {
    const uit = { goed: 0, gedaan: 0, totaal: versie.vragen.length, delen: {}, gehoord: 0, gelezen: 0, voorgelezen: 0 };
    for (const v of versie.vragen) {
      const deel = uit.delen[v.deel] ??= { goed: 0, gedaan: 0, totaal: 0 }, r = vragen[v.id]; deel.totaal += 1; if (!r) continue;
      deel.gedaan += 1; uit.gedaan += 1; if (r.g) { deel.goed += 1; uit.goed += 1; }
      if (v.deel === 'luisteren' && r.m in uit) uit[r.m] += 1;
    }
    return uit;
  }
  // Mag de computer dit een geslaagde luisteroefening noemen? Alleen als je alle luistervragen op je gehoor deed.
  const isGeluisterd = (versie, vragen = {}) => versie.vragen.filter((v) => v.deel === 'luisteren').every((v) => vragen[v.id]?.g && vragen[v.id].m === 'gehoord');

  // De docent geeft per onderdeel 0, 1 of 2 punten. Is nog niet alles ingevuld? Dan is er nog geen totaal.
  function rubricTotaal(rubric, punten = {}) {
    const rij = rubric.map((r) => punten[r.id]), klaar = rij.every((p) => [0, 1, 2].includes(p));
    return { klaar, totaal: rij.reduce((som, p) => som + ([0, 1, 2].includes(p) ? p : 0), 0), meest: rubric.length * 2 };
  }


  // ---------- Woorden opnieuw oefenen ----------

  const voegToe = (lijst, les, woord) => [{ les, woord }, ...lijst.filter((x) => x.les !== les || x.woord !== woord)].slice(0, 60);
  const haalWeg = (lijst, les, woord) => lijst.filter((x) => x.les !== les || x.woord !== woord);
  // Maakt van een woord een vraag met drie Nederlandse antwoorden. De plek van het goede antwoord wisselt.
  function maakWoordvraag(woorden, id, anderen) {
    const nl = woorden[id].nl, fout = [...new Set(anderen.filter((x) => x !== id).map((x) => woorden[x].nl))].filter((x) => x !== nl), begin = [...id].reduce((som, c) => som + c.charCodeAt(0), 0);
    const twee = [0, 1].map((n) => fout[(begin + n) % fout.length]).filter((x, i, rij) => x && rij.indexOf(x) === i), opties = [...twee]; opties.splice(begin % (twee.length + 1), 0, nl);
    return { id: `woord-${id}`, woord: id, opties, goed: nl };
  }

  const telWoorden = (tekst) => (`${tekst ?? ''}`.trim().match(/\S*[\p{L}\p{N}]\S*/gu) ?? []).length;

  // De les waar je gebleven was: begonnen en nog niet klaar. De laatste staat vooraan.
  const openLes = (lessen = {}) => Object.entries(lessen).filter(([, x]) => x.stap && !x.klaar).sort((a, b) => (b[1].laatst ?? 0) - (a[1].laatst ?? 0))[0]?.[0] ?? null;

  return { kijkNa, maakGelijk, bij, veldGoed, kies, momenten, stappenVan, minuten, vragenBij, stapIn, waarOefenJe, zoek, score, isGeluisterd, rubricTotaal, voegToe, haalWeg, maakWoordvraag, telWoorden, openLes };
})();

if (typeof module !== 'undefined') module.exports = VocKern;
