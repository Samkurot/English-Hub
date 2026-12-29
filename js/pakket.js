'use strict';

// English Hub: maakt van een les uit Mijn les een pakket om te printen of als pdf te bewaren.
//   klas     alle opdrachten achter elkaar, met schrijfruimte. Nooit antwoorden, ook niet verborgen op de pagina.
//   docent   de tijdlijn, wat je klaarlegt, wat je zegt, de antwoorden en je eigen aantekeningen
//   kaart    één korte instructie om te lezen vanaf je scherm of papier, voor als er geen printer is voor de klas
//   inval    de invalkaart: het docentpakket, met erbij wat je op het bord zet en hoe je de klas verdeelt
//
// Sommige lessen hebben hun eigen bladen, zoals Vocational English en ISK English. Daarvan zetten we eerlijk de link erbij.

const Pakket = (() => {
  const EIGEN_BLADEN = ['writing', 'isk', 'vocational', 'nieuws', 'los', 'eigen', 'tool'];
  const o = (t) => Blad.opmaak(t);
  const vraagrij = (v) => maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}`), maak('div', {}, ...v.maak(), ...(v.ruimte ? [maak('div', { class: 'schrijflijnen', 'aria-hidden': 'true' }, maak('i', {}))] : [])));
  const antwoordrij = (v) => maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}`), maak('div', {}, maak('p', {}, ...(v.open ? ['Voorbeeld: '] : []), ...v.antwoord(), ...(v.punten ? [` (${v.punten} ${v.punten === 1 ? 'punt' : 'punten'})`] : [])), ...(v.uitleg().length ? [maak('p', { class: 'zacht' }, ...v.uitleg())] : [])));
  const blokKlas = (b) => maak('section', { class: 'pakblok' }, maak('h3', b.taal ? { lang: b.taal } : {}, b.kopnaam),
    b.vragen ? maak('div', { class: 'lesstof', ...((b.stoftaal ?? b.taal) && { lang: b.stoftaal ?? b.taal }) }, ...(b.opdracht(0).length ? [maak('p', { class: 'opdracht', lang: b.opdrachttaal ?? b.taal ?? 'nl' }, ...b.opdracht(0))] : []), maak('ol', { class: `vragenlijst ${b.compact ? 'compact' : ''}`.trim() }, ...b.vragen(0).map(vraagrij))) : maak('div', { class: 'lesstof', ...((b.stoftaal ?? b.taal) && { lang: b.stoftaal ?? b.taal }) }, ...b.maak()));

  // Hoort een blok bij twee stappen? Dan staat het maar één keer op papier.
  const eenKeer = (blokken) => blokken.filter((b) => !b.herhaling);

  const kopregel = (les, naam) => maak('header', { class: 'pakkop' }, maak('p', { class: 'pakmerk' }, maak('img', { src: 'icoon.svg', alt: '', width: '28', height: '28' }), maak('b', {}, 'English Hub'), maak('span', {}, naam)), maak(naam === 'Invalkaart' ? 'h2' : 'h1', { class: 'paktitel' }, les.titel), maak('p', { class: 'zacht' }, [les.klas, `${MijnLes.tijdlijn(les).totaal} minuten`].filter(Boolean).join(' · ')));

  async function maakPakket(soort, les, alles, { groep, oneven } = {}) {
    const { rij } = MijnLes.tijdlijn(les), uit = [kopregel(les, { klas: 'Leerlingpakket', docent: 'Docentpakket', kaart: 'Instructie zonder printen', inval: 'Invalkaart' }[soort])], los = [];
    if (soort === 'klas') uit[0].append(maak('p', { class: 'paknaam' }, 'Naam: ', maak('i', {}), ' Klas: ', maak('i', {})));
    const docent = soort === 'docent' || soort === 'inval';
    if (soort !== 'klas' && les.doel) uit.push(maak('p', {}, maak('b', {}, 'Doel: '), les.doel));
    let nr = 0;
    for (const { deel, van, tot, samen } of rij) {
      const x = deel.id && alles.find((y) => y.id === deel.id), tijd = `${van}–${tot} min`, naam = x?.titel ?? deel.eigen ?? 'Dit onderdeel bestaat niet meer'; if (x) nr += 1;   // zo zijn de nummers bij de docent en de klas gelijk
      const kop = maak('h2', x ? { lang: Materiaal.taalVan(x) } : {}, x ? `${nr}. ${naam}` : naam), extra = [maak('p', { class: 'zacht' }, `${tijd}${samen ? ` · tegelijk, groep ${deel.groep}` : ''}`), ...(deel.noot ? [maak('p', { class: 'paknoot' }, maak('b', {}, 'Mijn aantekening: '), deel.noot)] : [])];
      if (!x || EIGEN_BLADEN.includes(x.soort)) {
        if (x) los.push(x);
        if (soort === 'klas') { if (x) uit.push(maak('section', { class: 'pakdeel' }, kop, maak('p', {}, 'Bij dit onderdeel hoort een eigen blad. Dat print je apart.'))); } else uit.push(maak('section', { class: 'pakdeel' }, kop, ...extra, ...(x ? [maak('p', {}, x.zin), maak('p', {}, 'Dit onderdeel heeft een eigen docentblad. Open het op de pagina van de les.')] : [])));
        continue;
      }
      const inhoud = await Lesinhoud.laad(x, { tijd: deel.route, hulp: deel.hulp, les: deel.les }), versie = inhoud.hulpsoorten?.length > 1 ? ` · ${inhoud.versienaam[inhoud.hulp]}` : '';
      if (soort === 'klas') { uit.push(maak('section', { class: 'pakdeel' }, kop, ...(versie ? [maak('p', { class: 'zacht' }, versie.slice(3))] : []), ...eenKeer(inhoud.blokken).map(blokKlas))); continue; }
      const stappen = inhoud.tijdlijn ? (() => { let nu = van; return maak('ol', { class: 'pakstappen' }, ...inhoud.stappen.map((s) => { const a = nu; nu += s.min ?? 0; return maak('li', {}, maak('b', {}, `${s.min ? `${a}–${nu} min · ` : ''}${s.kop}`), ...(s.doe ? [maak('p', {}, ...o(s.doe))] : []), ...(s.zeg ? [maak('p', {}, 'Zeg: ', maak('q', { lang: 'en' }, ...o(s.zeg)))] : [])); })); })() : maak('ol', { class: 'punten' }, ...inhoud.stappen.map((s) => maak('li', {}, s)));
      const deelstuk = maak('section', { class: 'pakdeel' }, ...(soort === 'inval' && rij.length === 1 ? [] : [kop, ...extra]), ...(soort === 'docent' && inhoud.doelen.length ? [maak('h3', {}, 'Doel'), maak('ul', { class: 'punten' }, ...inhoud.doelen.map((d) => maak('li', {}, ...o(d))))] : []), ...(docent && inhoud.nodig.length ? [maak('h3', {}, 'Klaarleggen'), maak('ul', { class: 'punten' }, ...inhoud.nodig.map((d) => maak('li', {}, ...o(d))))] : []), ...(groep ? [maak('h3', {}, 'Zo verdeel je de klas'), maak('p', {}, groep, ...(oneven && inhoud.drietal ? [' ', ...o(inhoud.drietal)] : []))] : []), maak('h3', {}, 'Zo geef je het'), stappen);
      for (const [k, t] of [['Bij een oneven aantal', groep ? '' : inhoud.drietal], ['Voor snelle leerlingen', inhoud.snelle]]) if (t) deelstuk.append(maak('p', {}, maak('b', {}, `${k}: `), ...o(t)));
      const metAntwoord = eenKeer(inhoud.blokken).filter((b) => b.vragen && b.vragen(0).some((v) => v.antwoord));
      if (soort === 'inval') deelstuk.append(maak('h3', {}, 'Dit zet je op het bord'), ...eenKeer(inhoud.blokken).map(blokKlas));
      if (docent) { for (const b of metAntwoord) deelstuk.append(maak('h3', {}, 'Antwoorden: ', maak('span', { lang: b.taal ?? 'nl' }, b.kopnaam)), maak('ol', { class: 'vragenlijst' }, ...b.vragen(0).filter((v) => v.antwoord).map(antwoordrij))); for (const n of inhoud.nakijken) deelstuk.append(maak('h3', {}, n.kop), maak('div', { class: 'lesstof' }, ...n.maak())); } else if (metAntwoord.length) deelstuk.append(maak('p', {}, maak('b', {}, 'Antwoorden: '), ...metAntwoord.flatMap((b, i) => [...(i ? [' — '] : []), b.kopnaam, ': ', ...b.vragen(0).filter((v) => v.antwoord).flatMap((v, j) => [`${j ? '; ' : ''}${v.nr}) `, ...v.antwoord()])])));
      uit.push(deelstuk);
    }
    return { stukken: uit, los };
  }
  return { maak: maakPakket, EIGEN_BLADEN };
})();
