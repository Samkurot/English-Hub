'use strict';

// ISK English: nakijken.
// Dit bestand weet alleen of een antwoord goed is en wat dat betekent. Het tekent niets en het bewaart niets.
// De tests (server/proef/isk.test.js) gebruiken ditzelfde bestand.

const IskNakijken = (() => {
  // Bij deze soorten kan de computer nakijken. Een stap 'kijk' of 'taak' kijken we niet na.
  const GESLOTEN = ['kies', 'wijs', 'geef', 'koppel', 'volgorde', 'zin', 'dialoog', 'woordbank', 'rooster', 'plattegrond'];
  const isGesloten = (stap) => GESLOTEN.includes(stap.soort);
  const metPlaatjes = (stap) => (stap.opties ?? stap.kaarten ?? []).some((optie) => optie.woord);

  // Hoor je iets bij deze stap? Alleen dan kan het een luisteroefening zijn.
  // Staat het antwoord ook in een rooster dat je ziet? Dan heeft de stap "lezen": true. Het telt dan niet als luisteren.
  const isLuisteren = (stap) => !stap.lezen && Boolean(stap.hoor?.length || stap.voor?.length || stap.links?.some((kaart) => kaart.zegWoord));

  // Welke zin legt uit wat je moet doen? Een stap mag ook een eigen zin hebben: "doe": "doe-tesnel".
  function doeVan(stap) {
    if (stap.doe) return stap.doe;
    if (stap.soort === 'taak') return `doe-${stap.vorm}`;
    if (stap.soort !== 'kies' || metPlaatjes(stap)) return `doe-${stap.soort}`;
    return stap.hoor?.length ? 'doe-antwoord' : 'doe-lees';
  }


  // ---------- Is het goed? ----------
  // Geeft { goed, fout, vast }. 'fout' zijn de plekken die niet kloppen, 'vast' is hoeveel kaarten vooraan al goed liggen.

  function kijkNa(stap, antwoord) {
    if (stap.soort === 'geef') {
      const ding = antwoord.ding === stap.goed, persoon = antwoord.persoon === stap.aan;
      return { goed: ding && persoon, fout: [...(ding ? [] : ['ding']), ...(persoon ? [] : ['persoon'])] };
    }
    if (stap.soort === 'koppel') { const goed = stap.paren[antwoord.links] === antwoord.rechts; return { goed, fout: goed ? [] : [antwoord.links] }; }
    if (stap.soort === 'volgorde' || stap.soort === 'zin') {
      // Staat er twee keer hetzelfde op een kaart, zoals de letter m in Emma? Dan maakt het niet uit welke je pakt.
      const wat = (id) => { const kaart = stap.kaarten.find((k) => k.id === id); return kaart?.tekst ?? kaart?.id; };
      const gelijk = (rij) => rij.length === antwoord.length && rij.every((id, i) => wat(id) === wat(antwoord[i]));
      let vast = 0; while (vast < antwoord.length && wat(antwoord[vast]) === wat(stap.goed[vast])) vast += 1;
      const goed = [stap.goed, ...(stap.ook ?? [])].some(gelijk);
      return { goed, vast, fout: goed ? [] : antwoord.slice(vast) };
    }
    if (stap.soort === 'woordbank') { const fout = Object.keys(stap.goed).filter((gat) => antwoord[gat] !== stap.goed[gat]); return { goed: fout.length === 0, fout }; }
    return { goed: antwoord === stap.goed, fout: antwoord === stap.goed ? [] : [antwoord] };
  }


  // ---------- Hoe ging het? ----------

  // zelf = in één keer goed, zonder hulp. hulp = met een tip of met andere hulp. oefenen = na twee fouten, met een voorbeeld.
  const uitkomst = ({ fouten = 0, hulp = false } = {}) => (fouten >= 2 ? 'oefenen' : fouten === 1 || hulp ? 'hulp' : 'zelf');

  // Hoe deed je een luisteroefening? Alleen 'luisteren' telt als luisteren.
  // Zag je de tekst, of las je zonder geluid? Dan is het lezen. Las de docent voor? Dan weten wij het niet: 'docent'.
  function manier(stap, { gehoord = false, tekst = false, docent = false } = {}) {
    if (!isLuisteren(stap)) return 'geen';
    if (docent) return 'docent';
    if (tekst) return gehoord ? 'samen' : 'lezen';
    return gehoord ? 'luisteren' : 'niets';
  }

  // Zet alle uitkomsten van één les op een rij voor de terugblik.
  function vatSamen(les, stand = {}) {
    const uit = { zelf: [], hulp: [], oefenen: [], eigen: [], geluisterd: 0, nietGeluisterd: 0 };
    for (const stap of les.stappen) {
      if (stap.soort === 'taak') { if (stand.zelfcheck?.[stap.id]) uit.eigen.push({ stap: stap.id, vorm: stap.vorm, oordeel: stand.zelfcheck[stap.id] }); continue; }
      const r = stand.stappen?.[stap.id]; if (!isGesloten(stap) || !r) continue;
      uit[r.u].push({ stap: stap.id, begrip: stap.begrip });
      if (r.m === 'luisteren') uit.geluisterd += 1; else if (['samen', 'lezen', 'niets'].includes(r.m)) uit.nietGeluisterd += 1;
    }
    return uit;
  }


  // ---------- Nog een keer oefenen ----------

  // De tip bij een extra opdracht hangt af van de soort. Sommige tips passen ook bij de extra opdracht en nemen we over.
  function tipVoor(nog, stap) {
    if (nog.soort === 'zin' || nog.soort === 'volgorde') return { soort: 'begin' };
    if (['beleefd', 'vraag', 'precies', 'reken', 'tijd', 'tel'].includes(stap.hint?.soort) && nog.soort === stap.soort) return { soort: stap.hint.soort };
    if (nog.soort === 'plattegrond') return { soort: 'weg' };
    if (nog.soort === 'dialoog') return { soort: 'past' };
    return { soort: metPlaatjes(nog) ? 'verschil' : 'opnieuw' };
  }

  // Maakt bij een stap een vergelijkbare opdracht. Staat er in de les een 'nog'? Dan nemen we die.
  // Anders maken we er een met hetzelfde woord, een ander plaatje en andere keuzes.
  function maakNog(stap, les, woorden) {
    const vast = { id: `nog-${stap.id}`, begrip: stap.begrip };
    if (stap.nog) return { hint: tipVoor(stap.nog, stap), ...stap.nog, ...vast };
    const begrip = woorden[stap.begrip]; if (!begrip?.beeld) return null;
    const kaart = (id) => ({ id, woord: id, ...(woorden[id].beeld2 && { beeld: woorden[id].beeld2 }) });
    const inLes = [...les.doelwoorden, ...les.hulpwoorden, ...les.stappen.flatMap((s) => (s.opties ?? s.kaarten ?? []).map((o) => o.woord).filter(Boolean))];
    const anders = [...new Set(inLes)].filter((id) => id !== stap.begrip && woorden[id]?.beeld);
    // Begin bij een andere plek in de lijst dan het woord zelf, zodat de keuzes wisselen
    const plek = les.stappen.indexOf(stap) % Math.max(anders.length, 1), twee = [...anders.slice(plek), ...anders.slice(0, plek)].slice(0, 2);
    const opties = [kaart(twee[0]), kaart(stap.begrip), ...(twee[1] ? [kaart(twee[1])] : [])];
    return { ...vast, soort: 'kies', hoor: [`woord:${stap.begrip}`], opties, goed: stap.begrip, hint: { soort: 'verschil' } };
  }

  // De lijst met wat moeilijk was. Elk begrip staat er één keer in, het nieuwste vooraan.
  const zetMoeilijk = (lijst, nieuw) => [nieuw, ...lijst.filter((x) => x.les !== nieuw.les || x.begrip !== nieuw.begrip)].slice(0, 60);
  const haalWeg = (lijst, weg) => lijst.filter((x) => x.les !== weg.les || x.begrip !== weg.begrip);
  const kiesHerhaling = (lijst, meest = 5) => lijst.slice(0, meest);


  // ---------- Welke les nu? ----------

  const alleLessen = (overzicht) => overzicht.niveaus.flatMap((niveau, i) => overzicht.themas.map((thema) => ({ id: thema.lessen[i], thema, niveau })));
  // De volgende les: eerst de rest van je eigen niveau, daarna het niveau erboven. Lessen die af zijn slaan we over.
  function volgendeLes(overzicht, lessen = {}, nu = null) {
    const rij = alleLessen(overzicht), hier = rij.findIndex((les) => les.id === nu);
    const later = [...rij.slice(hier + 1), ...rij.slice(0, Math.max(hier, 0))];
    return later.find((les) => !lessen[les.id]?.klaar) ?? later[0] ?? null;
  }
  // De les die nog openstaat: begonnen, niet af. Zijn het er meer? Dan de laatste waar je mee bezig was.
  function openLes(overzicht, lessen = {}) {
    return alleLessen(overzicht).filter((les) => lessen[les.id]?.plek && !lessen[les.id].af).sort((a, b) => (lessen[b.id].laatst ?? 0) - (lessen[a.id].laatst ?? 0))[0] ?? null;
  }

  return { GESLOTEN, isGesloten, isLuisteren, metPlaatjes, doeVan, kijkNa, uitkomst, manier, vatSamen, maakNog, zetMoeilijk, haalWeg, kiesHerhaling, alleLessen, volgendeLes, openLes };
})();

if (typeof module !== 'undefined') module.exports = IskNakijken;
