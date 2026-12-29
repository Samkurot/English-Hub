'use strict';

// English Hub: de pagina Film en series (film.html). De lessen staan in activiteiten/film.
// Je ziet hier vooraf hoelang het kijken duurt, wat gevoelig kan liggen en waar je zelf voor zorgt.

(async () => {
  const vind = (id) => document.getElementById(id), feit = (kop, ...inhoud) => maak('div', {}, maak('dt', {}, kop), maak('dd', {}, ...inhoud));
  try {
    const lessen = (await Materiaal.laad()).filter((x) => x.soort === 'film').sort((a, b) => (b.kijktijd ?? 0) - (a.kijktijd ?? 0) || a.titel.localeCompare(b.titel, 'en'));
    vind('filmlijst').replaceChildren(...lessen.map((x) => maak('li', { class: 'kaart filmkaart' },
      maak('p', { class: 'niveaus' }, ...x.niveaus.map((n) => maak('span', { class: 'niveau' }, n))), maak('h2', { lang: 'en' }, x.titel), maak('p', { class: 'zacht' }, x.nl), maak('p', {}, x.zin),
      maak('dl', { class: 'filmfeiten' }, feit('Thema', (x.themas ?? []).filter((t) => t !== 'film').join(', ')), feit('Kijken', x.kijktijd ? `${x.kijktijd} minuten` : 'Niet nodig'), feit('Opdrachten', Materiaal.tijd(x)), feit('Voor', [Materiaal.doelgroep(x), Materiaal.klassen(x)].filter(Boolean).join(', ')), feit('Gevoelig', x.gevoelig ?? ''), feit('Zelf regelen', x.toegang ?? '')),
      maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: Materiaal.pagina(x) }, 'Bekijk de les', icoon('pijl')), Materiaal.toevoegknop(x)))));
    vind('laden').hidden = true;
  } catch { vind('laden').replaceChildren(maak('p', {}, 'De filmlessen konden niet laden. Laad de pagina opnieuw.')); }
})();
