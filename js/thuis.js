'use strict';

// English Hub: de homepage.
//   1. Zoeken: onder de zoekbalk staan meteen de beste resultaten. Met Enter zie je ze allemaal, met filters.
//   2. Mijn les: staat er al een les klaar in deze browser? Dan ga je daarmee verder.
//   3. Vandaag te gebruiken: een korte starter, een complete les en iets dat zonder printer kan. Elke dag andere.
//   4. Van jou: je favorieten en wat je laatst hebt bekeken. Zonder die twee blijft dit stuk weg.

(() => {
  const vind = (id) => document.getElementById(id), zoek = vind('zoek'), doos = vind('voorstellen'), wis = vind('zoekwis');
  let index = null;

  // ---------- Voorstellen onder de zoekbalk ----------

  const adresVan = (tekst) => `resources.html?q=${encodeURIComponent(tekst).replace(/%20/g, '+')}`;
  function toonVoorstellen() {
    const tekst = zoek.value.trim(); wis.hidden = !zoek.value;
    if (!index || tekst.length < 2) { doos.hidden = true; return; }
    const { vraag, gevonden } = Zoeken.zoek(index, tekst);
    const rij = (adres, naam, taal, rechts) => maak('li', {}, maak('a', { href: adres }, maak('span', { lang: taal }, naam), maak('span', {}, rechts)));
    const onderwerpen = (vraag.vergelijking ?? Zoeken.zoekOnderwerpen(GRAMMATICA, vraag)).slice(0, 2).map((o) => rij(`grammar.html?onderwerp=${o.id}`, o.naam, 'en', 'alle lessen'));
    const rijen = [...onderwerpen, ...gevonden.slice(0, 5 - onderwerpen.length).map((x) => rij(Materiaal.pagina(x), x.titel, Materiaal.taalVan(x), x.soort === 'tool' ? 'hulpmiddel' : `${x.niveaus.join(', ')} · ${Materiaal.soortnaam(x)}`))];
    const melding = vraag.fouten?.length ? [maak('li', { class: 'verbeterd' }, `Bedoel je “${vraag.tekst}”?`)] : [];
    doos.replaceChildren(maak('ul', {}, ...melding, ...rijen, maak('li', {}, maak('a', { class: 'alles', href: adresVan(tekst) }, maak('span', {}, gevonden.length ? `Toon ${gevonden.length === 1 ? 'het resultaat' : `alle ${gevonden.length} resultaten`}` : 'Niets gevonden. Bekijk wat je kunt proberen.'), icoon('pijl')))));
    doos.hidden = false;
  }
  zoek.addEventListener('input', toonVoorstellen); zoek.addEventListener('focus', toonVoorstellen);
  wis.addEventListener('click', () => { zoek.value = ''; toonVoorstellen(); zoek.focus(); });
  vind('zoekvorm').addEventListener('submit', (e) => { e.preventDefault(); location.href = zoek.value.trim() ? adresVan(zoek.value.trim()) : 'resources.html'; });
  vind('zoekvorm').addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !doos.hidden) { e.preventDefault(); zoek.focus(); doos.hidden = true; return; }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key) || doos.hidden) return;
    const rij = [zoek, ...doos.querySelectorAll('a')], nu = rij.indexOf(document.activeElement); e.preventDefault(); rij[(nu + (e.key === 'ArrowDown' ? 1 : -1) + rij.length) % rij.length].focus();
  });
  vind('zoekvorm').addEventListener('focusout', ({ relatedTarget }) => { if (!vind('zoekvorm').contains(relatedTarget)) setTimeout(() => { if (!vind('zoekvorm').contains(document.activeElement)) doos.hidden = true; }, 150); });

  // ---------- Ga verder met mijn les ----------

  function toonMijn() {
    const les = MijnLes.huidig(), n = les.delen.length; if (!n) return;
    vind('mijnroute-kop').textContent = 'Ga verder met mijn les';
    vind('mijnroute-uitleg').textContent = `${les.titel}: ${n} ${n === 1 ? 'onderdeel' : 'onderdelen'}, ${MijnLes.tijdlijn(les).totaal} minuten.`;
  }

  // ---------- Vandaag te gebruiken ----------
  // De keuze hangt af van de datum in Nederland. Zo ziet iedereen op dezelfde dag hetzelfde, en morgen iets anders.

  const dagnummer = () => { const [j, m, d] = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date()).split('-').map(Number); return Math.floor(Date.UTC(j, m - 1, d) / 864e5); };
  function vanVandaag(lijst) {
    const dag = dagnummer(), beurt = (rij, stap = 7) => rij[(dag * stap) % rij.length], kort = (x) => x.minuten?.some((m) => m <= 10);
    const starters = lijst.filter((x) => x.soort === 'starter' && kort(x)), lessen = lijst.filter((x) => ['les', 'listening', 'inval'].includes(x.soort) && !(x.lesuren > 1)), printvrij = lijst.filter((x) => x.printer === 'nee' && !['starter', 'les', 'inval', 'grammar', 'listening', 'tool'].includes(x.soort) && x.minuten?.length);
    return [[beurt(starters), 'Een korte start van je les'], [beurt(lessen, 5), 'Een complete les'], [beurt(printvrij, 11), 'Zonder printer']].filter(([x]) => x);
  }

  async function start() {
    toonMijn();
    const lijst = await Materiaal.laad(); index = Zoeken.maakIndex(lijst, GRAMMATICA);
    const vandaag = vanVandaag(lijst);
    if (vandaag.length) {
      vind('vandaag-uitleg').textContent = `Onze keuze voor ${new Date().toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Amsterdam' })}. Morgen staat hier iets anders.`;
      vind('vandaag-lijst').replaceChildren(...vandaag.map(([x, reden]) => Materiaal.kaart(x, { reden }))); vind('vandaag').hidden = false;
    }
    const tip = Kalender.tip(lijst);
    if (tip) {
      const w = Kalender.wanneer(tip.thema); vind('maandtip-kop').replaceChildren('Past bij deze tijd: ', maak('span', { lang: 'en' }, tip.thema.naam)); vind('maandtip-uitleg').textContent = w.tekst ? `${w.tekst[0].toUpperCase()}${w.tekst.slice(1)}. ${tip.thema.uitleg}` : tip.thema.uitleg;
      vind('maandtip-les').replaceChildren(Materiaal.kaart(tip.les)); vind('maandtip').hidden = false;
    }
    for (const [id, nummers] of [['favorieten', MijnLes.favorieten()], ['recent', MijnLes.recent()]]) {
      const rij = nummers.map((nr) => lijst.find((x) => x.id === nr)).filter(Boolean).slice(0, 5); if (!rij.length) continue;
      vind(id).querySelector('ul').replaceChildren(...rij.map((x) => maak('li', {}, maak('a', { href: Materiaal.pagina(x) }, maak('span', { class: 'niveau' }, (x.niveaus ?? [])[0] ?? 'Tool'), maak('span', { lang: Materiaal.taalVan(x) }, x.titel), icoon('pijl'))))); vind(id).hidden = false; vind('van-jou').hidden = false;
    }
    if (!vind('recent').hidden) { const knop = maak('button', { type: 'button', class: 'link' }, 'Wis wat ik heb bekeken'); knop.addEventListener('click', () => { MijnLes.wisRecent(); vind('recent').hidden = true; vind('van-jou').hidden = vind('favorieten').hidden; }); vind('recent').append(knop); }
    if (document.activeElement === zoek) toonVoorstellen();
  }
  start().catch((fout) => console.error(fout));   // zoeken met Enter en alle links blijven dan gewoon werken
})();
