'use strict';

// English Hub: World Desk (world-desk.html).
//
// De docent kiest twee landen, een thema, een niveau en een tijd. Alles wat je kunt kiezen, is helemaal uitgewerkt.
// Onder de opdracht staat de lijst met alle landenparen. Een link naar één paar: world-desk.html?land=Kenya&land2=Tanzania&niveau=b1
// De opdrachten staan in activiteiten/worlddesk, met onder "boekjes" het landenboek, de bladzijde en de kopjes.
// De lespagina, het digibord en Mijn les gebruiken dezelfde bestanden.
// Wat je kunt kiezen, staat in materiaal.json. De opdracht zelf wordt pas geladen als je hem kiest.
//
// Printen: rol A en rol B krijgen elk een eigen blad. Op het blad van rol A staat niets uit de bron van rol B.
// Antwoorden en tips staan alleen in het Teacher pack. Ze komen nooit op het scherm van deze pagina.

(() => {
  const vind = (id) => document.getElementById(id), HULP = { A2: 'support', B1: 'standard', B2: 'challenge' }, NIVEAUS = ['A1', 'A2', 'B1', 'B2'];
  let desks = [], keuze = {}, beurt = 0; const geladen = new Map();
  const en = (soort, kenmerken, ...rest) => maak(soort, { lang: 'en', ...kenmerken }, ...rest);

  // ---------- Kiezen ----------
  const zet = (veld, rij, waarde) => { const goed = rij.some(([w]) => w === waarde) ? waarde : rij[0]?.[0] ?? ''; vind(veld).replaceChildren(...rij.map(([w, t]) => maak('option', { value: w }, t))); vind(veld).value = goed; return goed; };
  const uniek = (rij) => [...new Set(rij)];
  const met = (...landen) => desks.filter((x) => landen.every((l) => !l || x.desk.landen.includes(l)));
  const tijden = (x) => (x.lesuren ? [['lessen', `${x.lesuren} lessen van 45 minuten`]] : x.minuten.map((m) => [`${m}`, `${m} minuten`]));

  async function kies(nieuw = {}) {
    keuze = { ...keuze, ...nieuw };
    keuze.a = zet('land-a', uniek(desks.flatMap((x) => x.desk.landen)).sort().map((l) => [l, l]), keuze.a);
    keuze.b = zet('land-b', uniek(met(keuze.a).flatMap((x) => x.desk.landen)).filter((l) => l !== keuze.a).sort().map((l) => [l, l]), keuze.b);
    let rij = met(keuze.a, keuze.b);
    keuze.thema = zet('thema', uniek(rij.map((x) => x.desk.thema)).map((t) => [t, t]), keuze.thema); rij = rij.filter((x) => x.desk.thema === keuze.thema);
    const wens = keuze.niveau, elders = met(keuze.a, keuze.b).find((x) => x.niveaus.includes(wens)), niveaus = NIVEAUS.filter((n) => rij.some((x) => x.niveaus.includes(n))); keuze.niveau = zet('niveau', niveaus.map((n) => [n, n]), wens);
    rij = rij.filter((x) => x.niveaus.includes(keuze.niveau)); const alle = rij.flatMap((x) => tijden(x).map(([w, t]) => [w, t, x])); keuze.tijd = zet('tijd', alle, keuze.tijd);
    const x = alle.find(([w]) => w === keuze.tijd)[2];
    vind('keuzemelding').textContent = wens && wens !== keuze.niveau ? `Voor ${wens} is er bij dit thema geen eigen versie. Je ziet nu ${keuze.niveau}.${elders ? ` Bij ${elders.desk.thema} is er wel een versie voor ${wens}.` : ''}` : '';
    // De opdracht ophalen. Kiest de docent intussen iets anders? Dan telt alleen de laatste keuze.
    const nr = beurt += 1; if (!geladen.has(x.id)) { vind('opdracht').replaceChildren(maak('h2', { id: 'opdracht-kop' }, 'Even laden…')); try { geladen.set(x.id, await haal(`activiteiten/${x.id}.json`)); } catch (fout) { console.error(fout); if (nr === beurt) vind('opdracht').replaceChildren(maak('h2', { id: 'opdracht-kop' }, 'Dat lukte niet'), maak('p', {}, 'Deze opdracht kon niet laden. Kijk of je internet hebt en kies de opdracht opnieuw.')); return; } }
    if (nr !== beurt) return;
    const d = { x, les: geladen.get(x.id) }; vind('lesveld').hidden = !d.les.lessen; if (d.les.lessen) keuze.les = zet('lesnr', d.les.lessen.map((l, i) => [`${i + 1}`, `Les ${i + 1}: ${l.naam}`]), keuze.les);
    toon(d);
    const adres = new URL(location.href); for (const [k, w] of Object.entries({ land: keuze.a, land2: keuze.b, thema: keuze.thema, niveau: keuze.niveau, tijd: keuze.tijd, les: d.les.lessen ? keuze.les : '' })) if (w) adres.searchParams.set(k, w); else adres.searchParams.delete(k); history.replaceState(null, '', adres);
  }

  // De lijst met alle landenparen. Een klik kiest het paar. Het niveau en de tijd blijven staan als dat kan.
  function parenlijst() {
    const paren = new Map(); for (const { desk: { landen, thema }, titel, niveaus } of desks) { const sleutel = [...landen, thema].join('|'); paren.set(sleutel, { landen, thema, titel, niveaus: uniek([...(paren.get(sleutel)?.niveaus ?? []), ...niveaus]) }); }
    vind('landenparen').replaceChildren(...[...paren.values()].sort((a, b) => a.landen[0].localeCompare(b.landen[0])).map(({ landen: [a, b], thema, titel, niveaus }) => {
      const link = maak('a', { href: `world-desk.html?${new URLSearchParams({ land: a, land2: b, thema })}`, lang: 'en' }, `${a} + ${b}`);
      link.addEventListener('click', async (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); await kies({ a, b, thema }); vind('opdracht').scrollIntoView(); vind('opdracht').focus({ preventScroll: true }); });
      return maak('li', {}, link, en('span', {}, `${thema}: ${titel.replace(/^World Desk: /, '')}`), maak('span', { class: 'zacht' }, NIVEAUS.filter((n) => niveaus.includes(n)).join(', ')));
    }));
  }

  // De keuzes zoals de lespagina en het digibord ze kennen
  const instelling = (d) => (d.les.lessen ? { les: keuze.les, hulp: HULP[keuze.niveau] } : { tijd: keuze.tijd });
  const boeken = (d) => (d.les.boekjes ?? []).filter((b) => (!b.hulp || b.hulp.includes(HULP[keuze.niveau])) && (!b.les || keuze.les === '3' || `${b.les}` === keuze.les));
  const boekadres = (b) => `${b.bestand}#page=${b.pagina}`;

  // ---------- De opdracht ----------
  function toon(d) {
    const stand = instelling(d), les = Blad.maak(d.les, stand), { desk } = d.les, lesuur = d.les.lessen?.[keuze.les - 1], feit = (naam, ...waarde) => maak('div', {}, maak('dt', {}, naam), maak('dd', {}, ...waarde)), rollen = les.blokken.some((b) => rolVan(d, b) === 'A') || Boolean(d.les.blokken.flits && keuze.tijd === '10');
    const knop = (tekst, teken, doe) => { const el = maak('button', { type: 'button', class: 'knop lijn' }, icoon(teken), en('span', {}, tekst)); el.addEventListener('click', doe); return el; };
    const stellingen = [...new Set(les.blokken.filter((b) => /^kop/.test(b.sleutel)).flatMap((b) => d.les.blokken[b.sleutel].inhoud.filter((i) => i.groot).map((i) => i.groot)))];
    vind('opdracht').replaceChildren(
      maak('h2', { id: 'opdracht-kop' }, '2. Dit ga je doen: ', en('span', {}, lesuur ? `${d.x.titel}, ${lesuur.naam}` : d.x.titel)), maak('p', {}, d.x.zin),
      maak('p', { class: 'deskvraag', lang: 'en' }, stellingen.length ? `${desk.vraag} ${stellingen.join(' ')}` : desk.vraag),
      maak('div', { class: 'deskdelen' },
        maak('div', {}, maak('h3', {}, 'In het kort'), maak('dl', { class: 'deskfeiten' }, feit('Voorbereiding', `ongeveer ${desk.voorbereiding[lesuur ? 45 : keuze.tijd]} minuten`), feit('Werkvorm', keuze.les === '3' && lesuur ? 'groepen van vier' : 'tweetallen, met een extra rol bij drie'), feit('Aan het eind', ...Blad.opmaak(lesuur?.product ?? les.product)), feit('Lesduur', `${les.minuten} minuten (schatting)`))),
        maak('div', {}, maak('h3', {}, 'Leerdoelen'), maak('ul', { class: 'punten' }, ...les.doelen.map((t) => maak('li', {}, ...Blad.opmaak(t))))),
        maak('div', {}, maak('h3', {}, 'Deze bladzijden gebruik je'), maak('ul', { class: 'punten' }, ...boeken(d).map((b) => maak('li', {}, en('span', {}, `${b.land}, ${b.hoofdstuk}`), `: bladzijde ${b.pagina}`))), maak('p', { class: 'zacht' }, 'Het stukje dat leerlingen nodig hebben, staat al op de rolkaart. Het hele boekje is niet nodig.'))),
      maak('div', { class: 'deskactie' },
        maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: Materiaal.metKeuze(Materiaal.bord(d.x), stand) }, icoon('scherm'), en('span', {}, 'Present')), Materiaal.toevoegknop(d.x, { naam: 'Add to lesson', keuze: () => ({ ...(d.les.lessen ? { les: Number(keuze.les), ...(stand.hulp !== 'standard' && { hulp: stand.hulp }) } : { tijd: les.minuten }) }) })),
        maak('h3', {}, 'Printen'),
        maak('div', { class: 'knoppen' }, ...(rollen ? ['A', 'B', ...(d.les.blokken.rolC && keuze.tijd !== '10' ? ['C'] : [])].map((r) => knop(r === 'C' ? 'Print role C (fact checker)' : `Print role ${r}`, 'print', () => print_(rolblad(d, les, r)))) : [knop('Print group sheet', 'print', () => print_(rolblad(d, les, null)))]), knop('Teacher pack', 'werkblad', () => print_(docentblad(d, les)))),
        maak('p', { class: 'zacht' }, 'In het Teacher pack staan de antwoorden. Print dat dus apart. ', maak('a', { href: Materiaal.metKeuze(Materiaal.pagina(d.x), stand) }, 'Bekijk de hele lesopzet'), '.'),
        maak('h3', {}, 'Zonder printer'), maak('p', {}, rollen && keuze.tijd !== '10' ? 'Klik op Present. De bronkaarten komen na elkaar op het bord. Laat bij kaart A alleen rol A kijken, en bij kaart B alleen rol B. Leerlingen schrijven op eigen papier.' : 'Klik op Present. Alles wat de klas nodig heeft, staat op het bord. Leerlingen schrijven op eigen papier.'),
        maak('h3', {}, 'Het hele landenboek'), maak('div', { class: 'knoppen' }, ...boeken(d).map((b) => maak('a', { class: 'knop lijn', href: boekadres(b), target: '_blank', rel: 'noopener' }, icoon('lezen'), en('span', {}, `Open original booklet: ${b.land}, page ${b.pagina}`), maak('span', { class: 'verborgen' }, ' (pdf, in een nieuw tabblad)'))))));
  }

  // ---------- De bladen ----------
  const rolVan = (d, b) => d.les.blokken[b.sleutel]?.rol ?? null;
  const kopregel = (tekst, metNaam) => maak('div', { class: 'bladkop' }, maak('img', { src: 'icoon.svg', alt: '', width: '28', height: '28' }), en('b', {}, 'English Hub · World Desk'), maak('span', {}, tekst), ...(metNaam ? [en('span', { class: 'naam' }, 'Name: ', maak('i', {}), ' Class: ', maak('i', {}))] : []));
  const vragen = (b) => maak('ol', { class: 'vragenlijst' }, ...b.vragen(0).map((v) => maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}.`), maak('div', {}, ...v.maak()))));
  const deel = (b) => en('section', { class: 'bladdeel' }, maak('h2', {}, ...b.kop.map((k) => (typeof k === 'string' ? k : k.cloneNode(true)))), ...(b.vragen ? [vragen(b)] : b.maak()));

  // Het blad voor één rol. Eerst de eigen bronkaart, daarna het werkblad dat voor iedereen hetzelfde is.
  function rolblad(d, les, rol) {
    const uniekeBlokken = les.blokken.filter((b) => !b.herhaling), kort = rol && keuze.tijd === '10', plek = `${keuze.niveau}${d.les.lessen ? ` · Lesson ${keuze.les}` : ''}`;
    if (kort) {   // de korte versie: alleen het eigen leesvak van de dia
      const { rollen } = d.les.blokken.flits.inhoud.find((i) => i.rollen), eigen = rollen[rol === 'A' ? 0 : 1];
      return [kopregel(plek, true), en('section', { class: 'bladdeel' }, maak('h2', {}, `Role ${rol}`), ...Blad.teken([{ vak: { kop: eigen.naam, inhoud: eigen.inhoud } }], 'standard')), ...uniekeBlokken.filter((b) => !['kop', 'flits'].includes(b.sleutel)).map((b) => deel(b))];
    }
    const eigen = uniekeBlokken.filter((b) => rol && rolVan(d, b) === rol), samen = uniekeBlokken.filter((b) => !rolVan(d, b) && !/^kop\d?$/.test(b.sleutel));
    return [kopregel(plek, true), ...eigen.map((b) => deel(b)), ...samen.map((b) => deel(b))];
  }

  // Het Teacher pack: het draaiboek, de antwoorden, de rubric en de voorbeelden
  function docentblad(d, les) {
    const nl = (kop, ...inhoud) => maak('section', { class: 'bladdeel', lang: 'nl' }, maak('h2', {}, kop), ...inhoud), punten = (rij) => maak('ul', { class: 'punten' }, ...rij.map((t) => maak('li', {}, ...Blad.opmaak(t)))); let nu = 0;
    const metAntwoord = les.blokken.filter((b) => b.vragen && !b.herhaling);
    return [kopregel(`Teacher pack · ${keuze.niveau} · ${les.minuten} minuten${d.les.lessen ? ` · les ${keuze.les}` : ''} · alleen voor de docent`),
      nl('Voorbereiden', punten([...les.nodig, ...boeken(d).map((b) => `${b.land}: *${b.hoofdstuk}*, bladzijde ${b.pagina} (gedrukt en in de pdf). Kopjes: ${b.kopjes.join(', ')}.`)]), maak('h4', {}, 'Goed om te weten'), punten([...les.letop, les.drietal])),
      nl('Draaiboek', maak('table', { class: 'tijdtabel' }, maak('thead', {}, maak('tr', {}, ...['Minuten', 'Wat doe je?', 'Zeg'].map((t) => maak('th', { scope: 'col' }, t)))), maak('tbody', {}, ...les.stappen.map((s) => { const van = nu; nu += s.min; return maak('tr', {}, maak('td', {}, `${van}–${nu}`), maak('td', {}, maak('b', {}, `${s.kop}. `), ...Blad.opmaak(s.doe)), en('td', {}, ...Blad.opmaak(s.zeg ?? ''))); })))),
      ...(metAntwoord.length ? [nl('Antwoorden', ...metAntwoord.map((b) => maak('div', {}, en('h4', {}, b.kopnaam), maak('ol', { class: 'vragenlijst' }, ...b.vragen(0).filter((v) => v.antwoord).map((v) => maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}.`), maak('div', {}, ...(v.open ? ['Voorbeeld: '] : []), ...v.antwoord(), maak('p', {}, ...v.uitleg()))))))))] : []),
      ...les.nakijken.map((n) => nl(n.kop, ...n.maak()))];
  }

  function print_(blad) { vind('blad').replaceChildren(...blad); vind('blad').hidden = false; print(); }
  addEventListener('afterprint', () => { vind('blad').replaceChildren(); vind('blad').hidden = true; });

  async function start() {
    desks = (await Materiaal.laad()).filter((x) => x.soort === 'worlddesk' && x.desk);
    const wens = new URLSearchParams(location.search); vind('laden').hidden = true; vind('desk').hidden = false;
    // Een onbekend land of thema in het adres? Dan begint de pagina gewoon met New Zealand en de Verenigde Staten.
    const land = wens.get('land'), land2 = wens.get('land2'), thema = wens.get('thema') ?? (land || land2 ? null : 'Climate and weather'), past = (t) => met(land, land2).find((x) => !t || x.desk.thema === t), begin = (past(thema) ?? past(null) ?? desks.find((x) => x.desk.thema === 'Climate and weather')).desk;
    const a = begin.landen.includes(land) ? land : begin.landen.find((l) => l !== land2); parenlijst();
    const klaar = kies({ a, b: begin.landen.find((l) => l !== a), thema: begin.thema, niveau: wens.get('niveau')?.toUpperCase() ?? 'A2', tijd: wens.get('tijd') ?? '45', les: wens.get('les') ?? '1' });
    for (const [veld, naam] of [['land-a', 'a'], ['land-b', 'b'], ['thema', 'thema'], ['niveau', 'niveau'], ['tijd', 'tijd'], ['lesnr', 'les']]) vind(veld).addEventListener('change', (e) => { const oud = keuze.a; kies(naam === 'a' && e.target.value === keuze.b ? { a: keuze.b, b: oud } : { [naam]: e.target.value }); });
    vind('deskkeuze').addEventListener('submit', (e) => e.preventDefault()); await klaar;
  }
  start().catch((fout) => { console.error(fout); vind('laden').replaceChildren(maak('p', {}, 'World Desk kon niet laden. Kijk of je internet hebt en laad de pagina opnieuw.')); });
})();
