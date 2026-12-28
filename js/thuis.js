'use strict';

// English Hub: de homepage.
//   1. Zoeken: onder de zoekbalk staan meteen de beste resultaten. Met Enter zie je ze allemaal, met filters.
//   2. Een niveau kiezen: de vijf ingangen openen dan op dat niveau.
//   3. Ready in 10 minutes en Recently added: alleen echt materiaal, met een bekende lesduur of een bekende datum.

(() => {
  const vind = (id) => document.getElementById(id), zoek = vind('zoek'), doos = vind('voorstellen');
  let index = null, niveau = '';

  // ---------- Een niveau kiezen ----------

  const NAAM = { reading: ['a1', 'a2', 'b1', 'b2'], writing: ['a1', 'a2', 'b1', 'b2'], grammar: ['a1', 'a2', 'b1', 'b2'] };   // Listening en Speaking vullen we in als de lijst er is
  function kiesNiveau(nieuw) {
    niveau = nieuw;
    for (const knop of vind('kiesniveau').querySelectorAll('button')) knop.setAttribute('aria-pressed', `${knop.value === niveau}`);
    for (const link of document.querySelectorAll('[data-ingang]')) {
      const heeft = !niveau || !NAAM[link.dataset.ingang] || NAAM[link.dataset.ingang].includes(niveau);
      link.href = `${link.dataset.ingang}.html${niveau && heeft ? `?niveau=${niveau}` : ''}`;
      link.querySelector('.opniveau')?.remove();
      if (niveau) link.append(maak('span', { class: 'opniveau' }, heeft ? `Op ${niveau.toUpperCase()}` : `Nog niet op ${niveau.toUpperCase()}. Bekijk alle niveaus.`));
    }
  }
  vind('kiesniveau').addEventListener('click', ({ target }) => { const knop = target.closest('button'); if (knop) kiesNiveau(knop.value); });

  // ---------- Voorstellen onder de zoekbalk ----------

  const adresVan = (tekst) => `resources.html?q=${encodeURIComponent(tekst).replace(/%20/g, '+')}${niveau ? `&niveau=${niveau}` : ''}`;
  function toonVoorstellen() {
    const tekst = zoek.value.trim();
    if (!index || tekst.length < 2) { doos.hidden = true; return; }
    const { vraag, gevonden } = Zoeken.zoek(index, tekst), lijst = niveau ? gevonden.filter((x) => Zoeken.past(x, { niveau: [niveau] }) || x.soort === 'tool') : gevonden;
    const rij = (adres, naam, taal, rechts) => maak('li', {}, maak('a', { href: adres }, maak('span', { lang: taal }, naam), maak('span', {}, rechts)));
    const onderwerpen = Zoeken.zoekOnderwerpen(GRAMMATICA, vraag).map((o) => rij(`grammar.html?onderwerp=${o.id}${niveau ? `&niveau=${niveau}` : ''}`, o.naam, 'en', 'alle lessen'));
    const rijen = [...onderwerpen, ...lijst.slice(0, 5 - onderwerpen.length).map((x) => rij(Materiaal.pagina(x), x.titel, Materiaal.taalVan(x), x.soort === 'tool' ? 'hulpmiddel' : `${x.niveaus.join(', ')} · ${Materiaal.ONDERDELEN[x.onderdeel[0]][0]}`))];
    doos.replaceChildren(maak('ul', {}, ...rijen, maak('li', {}, maak('a', { class: 'alles', href: adresVan(tekst) }, maak('span', {}, lijst.length ? `Toon ${lijst.length === 1 ? 'het resultaat' : `alle ${lijst.length} resultaten`}` : 'Niets gevonden. Bekijk wat je kunt proberen.'), icoon('pijl')))));
    doos.hidden = false;
  }
  zoek.addEventListener('input', toonVoorstellen); zoek.addEventListener('focus', toonVoorstellen);
  vind('zoekvorm').addEventListener('submit', (e) => { e.preventDefault(); location.href = zoek.value.trim() ? adresVan(zoek.value.trim()) : `resources.html${niveau ? `?niveau=${niveau}` : ''}`; });
  vind('zoekvorm').addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !doos.hidden) { e.preventDefault(); doos.hidden = true; zoek.focus(); doos.hidden = true; return; }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key) || doos.hidden) return;
    const rij = [zoek, ...doos.querySelectorAll('a')], nu = rij.indexOf(document.activeElement); e.preventDefault(); rij[(nu + (e.key === 'ArrowDown' ? 1 : -1) + rij.length) % rij.length].focus();
  });
  vind('zoekvorm').addEventListener('focusout', ({ relatedTarget }) => { if (!vind('zoekvorm').contains(relatedTarget)) setTimeout(() => { if (!vind('zoekvorm').contains(document.activeElement)) doos.hidden = true; }, 150); });

  // ---------- Snel klaar en pas toegevoegd ----------

  // Van elke soort om en om één, zodat je de verschillende verzamelingen ziet
  function omEnOm(lijst, aantal) {
    const groepen = [...Map.groupBy ? Map.groupBy(lijst, (x) => x.soort).values() : [lijst]], uit = [];
    for (let i = 0; uit.length < aantal && groepen.some((g) => g[i]); i += 1) for (const groep of groepen) if (groep[i] && uit.length < aantal) uit.push(groep[i]);
    return uit;
  }
  const datum = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });

  async function start() {
    const lijst = await Materiaal.laad(); index = Zoeken.maakIndex(lijst, GRAMMATICA);
    for (const deel of ['listening', 'speaking']) NAAM[deel] = ['a1', 'a2', 'b1', 'b2'].filter((n) => lijst.some((x) => x.onderdeel?.includes(deel) && x.niveaus.some((m) => m.toLowerCase() === n)));
    kiesNiveau(niveau);

    const snel = lijst.filter((x) => x.minuten?.some((m) => m <= 10));
    if (snel.length) { vind('snelklaar-lijst').replaceChildren(...omEnOm(snel, 3).map((x) => Materiaal.kaart(x))); vind('snelklaar').hidden = false; if (snel.length > 3) vind('snelklaar').querySelector('.thuiskop').append(maak('a', { class: 'link', href: 'resources.html?tijd=10' }, `Alle ${snel.length} lessen`, icoon('pijl'))); }

    // Alleen de laatste zestig dagen heet "nieuw". Is er langer niets bij gekomen? Dan laten we dit stuk weg.
    const grens = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10), nieuw = lijst.filter((x) => x.soort !== 'tool' && x.sinds >= grens).sort((a, b) => b.sinds.localeCompare(a.sinds)), laatste = nieuw[0]?.sinds;
    const vers = omEnOm(nieuw.filter((x) => !snel.includes(x)), 6);
    if (vers.length) { vind('nieuw-uitleg').textContent = `Laatste aanvulling op ${datum(laatste)}.`; vind('nieuw-lijst').replaceChildren(...vers.map((x) => Materiaal.kaart(x))); vind('nieuw').hidden = false; vind('nieuw').querySelector('.thuiskop').append(maak('a', { class: 'link', href: 'resources.html' }, maak('span', { lang: 'en' }, 'All resources'), icoon('pijl'))); }
    if (document.activeElement === zoek) toonVoorstellen();
  }
  start().catch((fout) => console.error(fout));   // zoeken met Enter en alle links blijven dan gewoon werken
})();
