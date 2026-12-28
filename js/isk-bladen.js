'use strict';

// ISK English: de bladen die je kunt printen.
// Van elke les maken we vier soorten bladen: een oefenblad, rolkaartjes, woordkaarten en een antwoordenblad.
// Op een blad voor leerlingen staat nooit een antwoord. De antwoorden staan alleen op het antwoordenblad.

const IskBladen = (() => {
  const O = IskOefeningen, N = IskNakijken, { en, plaat } = O;
  const LETTERS = 'ABCDEFGH';
  const woord = (id) => O.gegevens().woorden[id];
  const merk = () => maak('p', { class: 'isk-merk', lang: 'en' }, maak('span', { 'aria-hidden': 'true' }), 'English Hub');

  // Op papier staan de antwoorden door elkaar, maar elke keer op dezelfde manier. Zo past het antwoordenblad er altijd bij.
  function schud(rij, zaad) {
    let getal = 7; for (const teken of zaad) getal = (getal * 31 + teken.codePointAt(0)) % 100003;
    const uit = [...rij]; for (let i = uit.length - 1; i > 0; i -= 1) { getal = (getal * 1103 + 12345) % 100003; const j = getal % (i + 1); [uit[i], uit[j]] = [uit[j], uit[i]]; }
    return uit;
  }
  const opties = (stap, les) => schud(stap.opties, `${les.id}/${stap.id}`);
  const rechts = (stap, les) => schud(stap.rechts, `${les.id}/${stap.id}/r`);
  function kaarten(stap, les) {   // liggen ze per ongeluk goed? Dan draaien we de rij om
    const uit = schud(stap.kaarten, `${les.id}/${stap.id}`); return uit.every((k, i) => k.id === stap.goed[i]) ? uit.reverse() : uit;
  }
  const wieOfWat = (kaart) => (kaart.wie ? O.naam(kaart.wie) : kaart.zegWoord ? woord(kaart.zegWoord).en : O.engelsVan(kaart));

  // Welke zin legt uit wat je op papier moet doen?
  function papierDoe(stap) {
    if (stap.soort === 'taak') return `doe-${stap.vorm}`;
    if (stap.soort === 'volgorde' || (stap.soort === 'koppel' && stap.links.some((k) => k.zegWoord))) return 'papier-nummer';
    if (stap.soort === 'wijs') return 'papier-plaat';
    if (stap.soort === 'kies') return N.metPlaatjes(stap) ? 'papier-plaat' : stap.hoor?.length ? 'papier-antwoord' : 'papier-lees';
    return `papier-${stap.soort}`;
  }

  // Het goede antwoord in gewone woorden, met dezelfde letters als op het oefenblad
  function antwoord(stap, les) {
    if (['kies', 'wijs', 'dialoog'].includes(stap.soort)) { const i = opties(stap, les).findIndex((o) => o.id === stap.goed); return [`${LETTERS[i]}. ${O.engelsVan(opties(stap, les)[i])}`]; }
    if (stap.soort === 'geef') return [`${O.engelsVan(stap.opties.find((o) => o.id === stap.goed))} → ${O.naam(stap.aan)}`];
    if (stap.soort === 'koppel') return stap.links.map((links, i) => { const j = rechts(stap, les).findIndex((r) => r.id === stap.paren[links.id]); return `${i + 1}. ${wieOfWat(links)} → ${LETTERS[j]}${links.zegWoord ? '' : `. ${O.engelsVan(rechts(stap, les)[j])}`}`; });
    if (stap.soort === 'volgorde') return stap.goed.map((id, i) => `${i + 1}. ${O.engelsVan(stap.kaarten.find((k) => k.id === id))}`);
    if (stap.soort === 'zin') return [stap.goed, ...(stap.ook ?? [])].map((rij) => rij.map((id) => O.engelsVan(stap.kaarten.find((k) => k.id === id))).join(' '));
    if (stap.soort === 'woordbank') return Object.values(stap.goed).map((id, i) => `${i + 1}. ${stap.woorden.find((w) => w.id === id).tekst}`);
    if (stap.soort === 'rooster') { const r = O.gegevens().beelden.roosters[stap.rooster], rij = r.rijen.find((x) => x.id === stap.goed); return [(rij.cellen ?? rij.woorden.map((id) => woord(id).en)).join(' - ')]; }
    if (stap.soort === 'plattegrond') return [O.gegevens().beelden.plattegrond.plekken[stap.goed].en];
    return [];
  }

  // Wat de docent voorleest bij deze stap: { wie, tekst }. De naam en de regie lees je niet voor.
  function voorlezen(stap, les) {
    const uit = O.regelsVan(les, stap.hoor ?? stap.voor ?? stap.situatie?.hoor ?? []);
    if (stap.soort === 'koppel') uit.push(...stap.links.filter((k) => k.zegWoord).map((k, i) => ({ id: `woord/${k.zegWoord}`, tekst: woord(k.zegWoord).en, nr: i + 1 })));
    return uit;
  }


  // ==================== HET OEFENBLAD ====================

  const vakje = () => maak('span', { class: 'isk-pvak', 'aria-hidden': 'true' });
  const metLetter = (i, ...binnen) => maak('li', {}, maak('b', { class: 'isk-pletter' }, LETTERS[i]), ...binnen);
  const plaatrij = (dingen, metVakje) => maak('ul', { class: 'isk-pplaten' }, ...dingen.map((k, i) => metLetter(i, plaat(O.beeldVan(k)), ...(metVakje ? [vakje()] : []))));
  const regels = (rijen) => maak('ol', { class: 'isk-pregels', lang: 'en', dir: 'ltr' }, ...rijen.map((r) => maak('li', {}, ...(r.wie ? [maak('b', {}, `${O.naam(r.wie)}: `)] : []), r.tekst)));

  const TEKEN = {
    kijk: (stap) => [maak('ul', { class: 'isk-pplaten woorden' }, ...stap.kaarten.map((k) => maak('li', {}, plaat(O.beeldVan(k)), en('span', O.engelsVan(k)))))],
    kies: (stap, les) => (N.metPlaatjes(stap) ? [plaatrij(opties(stap, les))] : [maak('ul', { class: 'isk-popties' }, ...opties(stap, les).map((o, i) => metLetter(i, vakje(), en('span', o.tekst))))]),
    wijs: (stap, les) => TEKEN.kies(stap, les), dialoog: (stap, les) => TEKEN.kies(stap, les),
    geef: (stap, les) => [plaatrij(opties(stap, les)), maak('ul', { class: 'isk-pplaten mensen' }, ...stap.personen.map((p) => maak('li', {}, plaat(p), en('span', O.naam(p)))))],
    koppel(stap, les) {
      if (stap.links.some((k) => k.zegWoord)) return [plaatrij(rechts(stap, les), true)];
      return [maak('div', { class: 'isk-pkoppel' }, maak('ol', {}, ...stap.links.map((k, i) => maak('li', {}, maak('b', { class: 'isk-pletter' }, `${i + 1}`), en('span', wieOfWat(k))))), maak('ul', {}, ...rechts(stap, les).map((k, i) => metLetter(i, k.woord ? plaat(O.beeldVan(k)) : en('span', O.engelsVan(k))))))];
    },
    volgorde: (stap, les) => [plaatrij(kaarten(stap, les), true)],
    zin: (stap, les) => [maak('ul', { class: 'isk-pwoorden', lang: 'en' }, ...kaarten(stap, les).map((k) => maak('li', {}, k.tekst))), maak('p', { class: 'isk-plijn' })],
    woordbank: (stap) => [maak('ul', { class: 'isk-pwoorden', lang: 'en' }, ...stap.woorden.map((w) => maak('li', {}, w.tekst))),
      maak('ol', { class: 'isk-pregels', lang: 'en', dir: 'ltr' }, ...stap.regels.map((r) => maak('li', {}, ...(r.wie ? [maak('b', {}, `${O.naam(r.wie)}: `)] : []), ...r.delen.map((d) => (typeof d === 'string' ? d : maak('span', { class: 'isk-pgat' }, `${Object.keys(stap.goed).indexOf(d.gat) + 1}`))))))],
    rooster: (stap) => [O.maakRooster(stap.rooster).el],
    plattegrond: () => [O.maakPlattegrond().el],
    taak: (stap, les, zin) => [maak('ol', { class: 'isk-ptaak' }, ...[0, 1, 2].map((i) => zin(`taken/${les.id}/${stap.id}/${i}`, 'li'))),
      ...(stap.vorm === 'schrijven' ? [maak('div', { class: 'isk-pbrief' }, en('b', `To: ${stap.aan}`), ...Array.from({ length: 6 }, () => maak('p', { class: 'isk-plijn' })))] : [])],
  };

  // zin(sleutel, soort) geeft de uitleg in het Engels en in de gekozen taal. metTekst: ook de luistertekst staat op het blad.
  function maakOefenblad({ les, thema, niveau, zin, metTekst }) {
    let nr = 0;
    const stappen = les.stappen.map((stap) => {
      const hoor = voorlezen(stap, les).filter((r) => !r.nr), bij = stap.bij && stap.soort !== 'rooster' ? O.maakBij(stap.bij) : null; nr += 1;
      return maak('section', { class: `isk-pstap p-${stap.soort}` }, maak('div', { class: 'isk-pkop' }, maak('b', { class: 'isk-pnr' }, `${nr}`), zin(papierDoe(stap), 'div'), ...(N.isLuisteren(stap) || stap.situatie ? [O.teken('luisteren')] : [])),
        ...(metTekst && hoor.length ? [regels(hoor)] : []), ...(stap.vraag ? [en('p', stap.vraag, { class: 'isk-pvraag' })] : []), ...(bij ? [bij.el] : []), ...TEKEN[stap.soort](stap, les, zin));
    });
    return maak('article', { class: 'isk-blad oefenblad', dir: 'ltr' }, maak('header', { class: 'isk-pbladkop' }, maak('div', { lang: 'en' }, maak('h3', {}, thema.en), maak('p', {}, `${niveau.naam}: ${niveau.en}`)), maak('p', { class: 'isk-pnaam', lang: 'en' }, 'Name: ', maak('span')), merk()), ...stappen);
  }


  // ==================== KAARTJES OM TE KNIPPEN ====================

  const maakVak = (v) => maak('div', { class: 'isk-rolvak' }, maak('b', {}, v.titel), ...(v.beelden ? [maak('div', { class: 'isk-rolbeelden' }, ...v.beelden.map((b) => plaat(b, woord(b.replace(/-b$/, ''))?.en ?? O.naam(b))))] : []), ...(v.tekst ? v.tekst.split('\n').map((r) => maak('p', {}, r)) : []));
  const helpzinnen = (stap) => maak('div', { class: 'isk-rolvak zinnen' }, maak('b', {}, 'You can say'), ...stap.zinnen.map((z) => maak('p', {}, z)));

  // Op Pre-A1 en A1 staan de zinnen op de kaart. Op A2 zijn het losse hulpkaartjes. Die geef je pas als iemand erom vraagt.
  function maakRolkaarten({ les, thema, niveau }) {
    return les.stappen.filter((s) => s.soort === 'taak' && s.vorm === 'rollenspel').map((stap) => {
      const a2 = les.niveau === 'a2', kop = `${thema.en} · ${niveau.naam}`, bij = stap.bij ? O.maakBij(stap.bij) : null;
      return maak('article', { class: 'isk-blad rolblad', lang: 'en', dir: 'ltr' },
        ...stap.rollen.map((rol) => maak('section', { class: `isk-pkaart r-${rol.id}` }, maak('header', {}, maak('h3', {}, rol.kop), maak('span', {}, kop)), maak('div', { class: 'isk-pkaartvak' }, maak('div', {}, ...rol.vakken.map(maakVak)), a2 ? '' : helpzinnen(stap)), merk())),
        ...(a2 ? [maak('div', { class: 'isk-phulp' }, ...stap.rollen.map((rol) => maak('section', { class: 'isk-pkaart hulp' }, maak('header', {}, maak('h3', {}, 'Help card'), maak('span', {}, rol.kop)), helpzinnen(stap))))] : []),
        ...(bij ? [maak('section', { class: 'isk-pbij' }, bij.el)] : []));
    });
  }

  function maakWoordkaarten({ les, thema, niveau }) {
    const ids = [...new Set([...les.doelwoorden, ...les.hulpwoorden, ...les.stappen.flatMap((s) => (s.soort === 'kijk' ? s.kaarten.map((k) => k.woord) : []))])].filter((id) => woord(id).beeld), uit = [];
    for (let i = 0; i < ids.length; i += 9) uit.push(maak('article', { class: 'isk-blad woordblad', lang: 'en', dir: 'ltr' }, maak('header', { class: 'isk-pbladkop' }, maak('div', {}, maak('h3', {}, thema.en), maak('p', {}, `${niveau.naam}: words`)), merk()), maak('ul', { class: 'isk-pwoordkaarten' }, ...ids.slice(i, i + 9).map((id) => maak('li', {}, plaat(woord(id).beeld), maak('b', {}, woord(id).en))))));
    return uit;
  }


  // ==================== VOOR DE DOCENT ====================

  const maakTekst = (rijen) => maak('ol', { class: 'isk-dtekst' }, ...rijen.map((r) => maak('li', {}, ...(r.nr ? [`${r.nr}. `] : []), ...(r.wie ? [maak('span', { class: 'isk-dwie' }, O.naam(r.wie))] : []), en('span', r.tekst))));
  const maakVoorbeeld = (stap) => (typeof stap.voorbeeld === 'string' ? maak('div', { class: 'isk-dbrief', lang: 'en', dir: 'ltr' }, ...stap.voorbeeld.split('\n').map((r) => maak('p', {}, r))) : maak('ol', { class: 'isk-dtekst' }, ...stap.voorbeeld.map((b) => maak('li', {}, maak('span', { class: 'isk-dwie' }, b.rol), en('span', b.tekst)))));

  function maakAntwoorden(les) {
    const rijen = les.stappen.map((stap, i) => maak('tr', {}, maak('th', { scope: 'row' }, `${i + 1}`), maak('td', {}, voorlezen(stap, les).length ? maakTekst(voorlezen(stap, les)) : maak('span', { class: 'zacht' }, 'Niets')),
      maak('td', {}, ...(stap.vraag ? [en('p', stap.vraag, { class: 'zacht' })] : []), ...(N.isGesloten(stap) ? antwoord(stap, les).map((a) => en('p', a, { class: 'isk-dgoed' })) : stap.soort === 'taak' ? [maak('p', {}, 'Een mogelijk voorbeeld. Andere goede antwoorden tellen ook.'), maakVoorbeeld(stap)] : [maak('p', {}, 'Kijken en luisteren. Er is geen antwoord.')]))));
    return maak('table', { class: 'isk-dtabel' }, maak('thead', {}, maak('tr', {}, ...['Nr', 'Lees dit voor als er geen geluid is', 'Goed antwoord'].map((k) => maak('th', { scope: 'col' }, k)))), maak('tbody', {}, ...rijen));
  }
  const maakAntwoordblad = ({ les, thema, niveau }) => maak('article', { class: 'isk-blad antwoordblad' }, maak('header', { class: 'isk-pbladkop' }, maak('div', {}, maak('h3', {}, 'Antwoorden: ', en('span', thema.en), ` ${niveau.naam}`), maak('p', {}, 'Alleen voor de docent. Lees de namen van de sprekers niet voor.')), merk()), maakAntwoorden(les));

  return { maakOefenblad, maakRolkaarten, maakWoordkaarten, maakAntwoordblad, maakAntwoorden, maakVoorbeeld, voorlezen, antwoord };
})();
