'use strict';

// English Hub: de pagina van Ten Past News (ten-past-news.html).
//
//   ten-past-news.html                          de nieuwste editie. Is die er nog niet? Dan de voorbeeldles, met een duidelijk label.
//   ten-past-news.html?editie=2027-w01&niveau=a2     één editie, op een niveau
//   ten-past-news.html?editie=2027-w01&bord=1        voor de klas: één stap tegelijk, met een klok die de docent bedient
//   ten-past-news.html?concept=2027-w02              alleen voor het beheer op de schoolserver: een editie die nog niet online staat
//
// Wissel je van niveau, dan blijven de stap en de gekozen steun staan. Open antwoorden gaan dan weer dicht.

(() => {
  const vind = (id) => document.getElementById(id), adres = new URLSearchParams(location.search), PLEK = 'eh-nieuws';
  const isConcept = Nieuwsles.isId(adres.get('concept') ?? '') && adres.get('concept') !== 'voorbeeld';
  let reeks, overzicht, e, les, niveau, steun, stap = 0, klok = null, opBord = adres.get('bord') === '1';
  const NAAM = () => reeks.naam, SAMEN = 'Werk je met groepen op verschillende niveaus? Doe Discuss en Your ten seconds dan samen. Elke groep heeft dezelfde twee koppen.';

  const knop = (tekst, beeld, doe, stijl = 'knop lijn') => { const el = maak('button', { type: 'button', class: stijl }, ...(beeld ? [icoon(beeld)] : []), maak('span', {}, tekst)); el.addEventListener('click', doe); return el; };
  const merk = () => maak('p', { class: 'tpnmerk', lang: 'en' }, maak('img', { src: 'nieuws/merk.svg', alt: '', width: '44', height: '44' }), maak('b', {}, NAAM()), maak('span', {}, reeks.afzender));
  const wanneer = () => (isConcept ? `Voorvertoning van week ${e.week}. Deze les staat nog niet online.` : e.demo ? 'Voorbeeldles met een verzonnen bericht' : `Week ${e.week} · ${Nieuwsles.datum(e.gepubliceerd)}`);

  function zetAdres() {
    const q = new URLSearchParams(); if (isConcept) q.set('concept', e.id); else if (adres.get('editie') || !e.demo) q.set('editie', e.id); q.set('niveau', niveau.toLowerCase()); if (steun !== 'gewoon') q.set('steun', steun); if (opBord) q.set('bord', '1');
    history.replaceState(null, '', `${location.pathname}?${q}`); try { localStorage.setItem(PLEK, JSON.stringify({ niveau, steun })); } catch { /* dan niet */ }
  }
  const maakLes = () => { les = Blad.maak(Nieuwsles.maak(e, niveau, steun)); };

  // ---------- De keuzes: niveau en steun ----------
  function schakelaars() {
    const rij = (naam, titel, keuzes, nu, doe) => maak('fieldset', { class: 'invalkeuze' }, maak('legend', opBord ? { class: 'verborgen' } : {}, titel), maak('div', {}, ...keuzes.map(([w, t]) => { const el = maak('input', { type: 'radio', name: naam, value: w, autocomplete: 'off' }); el.checked = nu === w; el.addEventListener('change', () => { doe(w); maakLes(); zetAdres(); toon(); document.querySelector(`[name="${naam}"][value="${w}"]`)?.focus(); }); return maak('label', {}, el, maak('span', {}, t)); })));
    return maak('div', { class: 'tpnkeuzes' }, rij('niveau', 'Niveau', Nieuwsles.NIVEAUS.map((n) => [n, n]), niveau, (w) => { niveau = w; }), ...(opBord ? [] : [rij('steun', 'Steun', Object.entries(Nieuwsles.STEUN), steun, (w) => { steun = w; })]));
  }

  // ---------- Eén stap ----------
  function inhoud(i, { metAntwoord = false } = {}) {
    return les.blokken.filter((b) => b.stap === i).map((b) => maak('div', { class: 'lesstof', lang: 'en' }, maak(opBord ? 'h1' : 'h3', { class: 'tpnkop' }, ...b.kop),
      ...(b.vragen ? [...(b.opdracht(0).length ? [maak('p', { class: 'opdracht', lang: b.opdrachttaal ?? 'en' }, ...b.opdracht(0))] : []), maak('ol', { class: 'vragenlijst' }, ...b.vragen(0).map((v) => {
        const vak = maak('div', { class: 'toonvak geenprint' }), k = maak('button', { type: 'button', class: 'knop lijn geenprint', 'aria-expanded': 'false', lang: 'nl' }, 'Toon het antwoord');
        k.addEventListener('click', () => { const open = k.getAttribute('aria-expanded') !== 'true'; k.setAttribute('aria-expanded', `${open}`); k.textContent = open ? 'Verberg het antwoord' : 'Toon het antwoord'; vak.replaceChildren(...(open ? [maak('p', {}, ...v.antwoord()), ...(opBord ? [] : [maak('p', { lang: 'nl' }, ...v.uitleg())])] : [])); });
        return maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}`), maak('div', {}, ...v.maak(), ...(metAntwoord ? [] : [k, vak])));
      }))] : b.maak())));
  }

  // ---------- Voor de klas ----------
  function toonBord() {
    document.body.classList.add('tpnbord'); const s = Nieuwsles.STAPPEN[stap], begin = Nieuwsles.STAPPEN.slice(0, stap).reduce((som, x) => som + x.min, 0);
    klok ??= Klok.maak(600);
    const ga = (n) => { stap = Math.min(4, Math.max(0, n)); toonBord(); vind('tpnvlak').focus({ preventScroll: true }); scrollTo(0, 0); };
    const vorige = knop('Vorige', 'pijl', () => ga(stap - 1)), volgende = knop(stap === 4 ? 'Klaar' : 'Volgende', stap === 4 ? 'vink' : 'pijl', () => (stap === 4 ? sluit() : ga(stap + 1)), 'knop'); vorige.disabled = stap === 0;
    const vol = knop('Volledig scherm', 'scherm', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {})), 'knop lijn tpnvol');
    vind('bord').replaceChildren(maak('header', { class: 'tpnbalk' }, merk(), ...(e.demo ? [maak('p', { class: 'tpndemo', lang: 'en' }, 'Practice story. This news is invented.')] : []), schakelaars(), Leesstand.maakKnop(), vol, knop('Sluit', 'sluit', sluit)),
      maak('main', { class: 'tpnvlak', id: 'tpnvlak', tabindex: '-1' }, maak('div', { class: 'tpnbinnen' }, maak('p', { class: 'tpnstap', lang: 'en' }, maak('b', {}, `${stap + 1} · ${s.kop}`), maak('span', {}, `${begin}–${begin + s.min} min`)), ...inhoud(stap))),
      maak('footer', { class: 'tpnvoet' }, vorige, klok.element, volgende));
  }
  function sluit() { opBord = false; klok?.stop(); klok = null; if (document.fullscreenElement) document.exitFullscreen(); document.body.classList.remove('tpnbord'); vind('bord').replaceChildren(); zetAdres(); toon(); }

  // ---------- Voor de docent ----------
  const uitklap = (titel, ...kinderen) => maak('details', { class: 'tpnmeer' }, maak('summary', {}, maak('h3', {}, titel)), maak('div', {}, ...kinderen));
  function docentdeel() {
    const k = e.koppen, ander = k.goed === 'a' ? 'b' : 'a', u = e.uitbreiding, w = e.woordVanDeWeek, bronnen = e.bronnen ?? [];
    const bewaar = knop('Zet in mijn woordenlijst', 'plus', () => { const nieuw = Woordenlijst.voegToe(NAAM(), [w[0], w[2], w[1]]); bewaar.querySelector('span:last-child').textContent = nieuw ? 'Staat in je woordenlijst' : 'Stond al in je woordenlijst'; bewaar.disabled = true; });
    return [
      uitklap('Antwoorden en uitleg bij de koppen', maak('p', {}, maak('b', {}, `Kop ${k.goed.toUpperCase()} past bij het bewijs. `), Nieuwsles.kopuitleg(e)), maak('p', {}, `Wat is er te sterk aan kop ${ander.toUpperCase()}?`), maak('ul', { class: 'punten' }, ...k.teSterk.map(([woord, uitleg]) => maak('li', {}, maak('b', { lang: 'en' }, woord), `: ${uitleg}`))), ...antwoorden(), maak('p', {}, maak('b', {}, 'Voorbeeld van tien seconden: '), maak('q', { lang: 'en' }, e.niveaus[niveau].tien.voorbeeld)), maak('p', {}, maak('b', {}, 'Vraag voor de hele klas: '), maak('span', { lang: 'en' }, e.burgerschap.en), ` ${e.burgerschap.nl}`)),
      uitklap('Woord van de week', maak('p', { class: 'tpnwoord', lang: 'en' }, maak('b', {}, w[0]), ` · ${w[1]} · `, maak('span', { lang: 'nl' }, w[2])), bewaar),
      ...(e.isk || e.beroep ? [uitklap('ISK en beroepsgericht Engels', ...(e.isk ? [maak('p', {}, maak('b', {}, 'ISK: '), e.isk.tip), maak('p', {}, 'Praat door met: ', maak('q', { lang: 'en' }, e.isk.vraag))] : []), ...(e.beroep ? [maak('p', {}, maak('b', {}, `Beroepsgericht (${e.beroep.sector}): `), maak('span', { lang: 'en' }, e.beroep.vraag), ` ${e.beroep.nl}`), maak('p', {}, 'Voorbeeld: ', maak('q', { lang: 'en' }, e.beroep.voorbeeld))] : []))] : []),
      ...(u ? [uitklap(`Extra: ${u.minuten} minuten erbij`, maak('p', {}, maak('b', { lang: 'en' }, u.titel), ` · ${u.nl}. Dit hoort niet bij de tien minuten.`), maak('ol', { class: 'pakstappen' }, ...u.stappen.map((s) => maak('li', {}, maak('b', {}, `${s.min} min · ${s.kop}`), maak('p', {}, s.doe), maak('p', {}, 'Zeg: ', maak('q', { lang: 'en' }, s.zeg))))), maak('div', { class: 'lesstof', lang: 'en' }, ...Blad.teken([{ rollen: u.rollen }], 'standard')))] : []),
      uitklap('Bronnen en feiten', ...(e.demo ? [maak('p', {}, e.noot)] : [maak('p', {}, `Gebeurtenis: ${Nieuwsles.datum(e.gebeurtenis)}. ${e.aanleiding !== e.gebeurtenis ? `Nieuwsaanleiding: ${Nieuwsles.datum(e.aanleiding)}. ` : ''}${e.gepubliceerd ? `Gepubliceerd: ${Nieuwsles.datum(e.gepubliceerd)}.` : 'Nog niet gepubliceerd.'}`), ...(e.aanleidingtekst ? [maak('p', {}, e.aanleidingtekst)] : []), ...(e.gemaaktDoor === 'ai' ? [maak('p', {}, maak('b', {}, 'Gemaakt met AI. '), 'Een computerprogramma schreef deze les en controleerde hem met vaste regels. Kijk hem zelf na voordat je hem gebruikt.')] : [])]), maak('ul', { class: 'punten' }, ...e.feiten.map((f) => maak('li', {}, maak('span', { lang: 'en' }, f.tekst), ...(f.zekerheid === 'zeker' ? [] : [` (${f.zekerheid})`])))), ...(bronnen.length ? [maak('ul', { class: 'punten' }, ...bronnen.map((b) => maak('li', {}, maak('a', { href: /^https:\/\//.test(b.adres) ? b.adres : '#', rel: 'noopener', target: '_blank' }, b.titel), ` · ${b.uitgever}, ${Nieuwsles.datum(b.datum)}. Bekeken op ${Nieuwsles.datum(b.geraadpleegd)}.`)))] : []), maak('p', { class: 'zacht' }, 'De tekst en de opdrachten zijn zelf geschreven, op basis van deze feiten.')),
    ];
  }
  const antwoorden = () => les.blokken.filter((b) => b.vragen).flatMap((b) => [maak('ol', { class: 'vragenlijst' }, ...b.vragen(0).map((v) => maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}`), maak('div', {}, maak('p', { lang: 'en' }, ...v.antwoord()), maak('p', { class: 'zacht' }, ...v.uitleg())))))]);

  function print_(soort) {
    const vak = vind('pakket'), kop = maak('header', { class: 'pakkop' }, maak('p', { class: 'pakmerk' }, maak('img', { src: 'nieuws/merk.svg', alt: '', width: '32', height: '32' }), maak('b', {}, NAAM()), ` ${reeks.afzender}`, maak('span', {}, `${niveau} · ${soort === 'klas' ? 'Leerlingblad' : 'Docentblad'}`)), maak('p', { class: 'zacht' }, wanneer()), ...(soort === 'klas' ? [maak('p', { class: 'paknaam' }, 'Naam: ', maak('i', {}), ' Klas: ', maak('i', {}))] : [maak('h1', { lang: 'en' }, e.titel)]));
    const stukken = soort === 'klas' ? les.blokken.map((b) => maak('section', { class: 'pakblok' }, maak('h2', { lang: 'en' }, ...b.kop), maak('div', { class: 'lesstof', lang: 'en' }, ...(b.vragen ? [maak('p', { class: 'opdracht', lang: b.opdrachttaal }, ...b.opdracht(0)), maak('ol', { class: 'vragenlijst' }, ...b.vragen(0).map((v) => maak('li', { class: 'lesvraag' }, maak('span', { class: 'nr' }, `${v.nr}`), maak('div', {}, ...v.maak(), ...(v.ruimte ? [maak('div', { class: 'schrijflijnen' }, maak('i', {}))] : [])))))] : [...b.maak(), ...(['discuss', 'tien'].includes(b.sleutel) ? [maak('div', { class: 'schrijflijnen' }, maak('i', {}), maak('i', {}))] : [])]))))
      : [maak('h2', {}, 'Tien minuten'), maak('ol', { class: 'pakstappen' }, ...stappenlijst()), maak('p', {}, SAMEN), ...docentdeel().flatMap((d) => [maak('h2', {}, d.querySelector('summary').textContent), ...d.querySelector('div').childNodes])];
    vak.replaceChildren(kop, ...stukken); document.body.dataset.pakket = soort; document.title = `${NAAM()} - ${e.id} - ${niveau} - ${soort === 'klas' ? 'leerlingblad' : 'docentblad'}`; for (const k of vak.querySelectorAll('button')) k.remove(); print();
  }
  addEventListener('afterprint', () => { vind('pakket').replaceChildren(); delete document.body.dataset.pakket; document.title = `${NAAM()} - English Hub`; });
  const stappenlijst = () => { let nu = 0; return Nieuwsles.STAPPEN.map((s) => { const a = nu; nu += s.min; return maak('li', {}, maak('b', {}, `${a}–${nu} min · ${s.kop}`), maak('p', {}, s.doe), maak('p', {}, 'Zeg: ', maak('q', { lang: 'en' }, s.zeg))); }); };

  function toevoegen() {
    if (isConcept) return null;
    const x = { id: `nieuws/${e.id}`, titel: e.titel }, k = knop('Voeg 10 minuten toe', 'plus', () => { if (e.demo) MijnLes.voegToe({ eigen: `${NAAM()}: ${e.titel} (voorbeeld)`, min: 10, wissel: 0, groep: '', noot: 'Open de voorbeeldles op de pagina van Ten Past News.' }); else MijnLes.voegToe({ id: x.id, min: 10, wissel: 0, groep: '', noot: `Niveau ${niveau}` }); k.querySelector('span:last-child').textContent = 'Staat in je les'; k.disabled = true; });
    return k;
  }

  function toon() {
    if (opBord) { toonBord(); return; }
    let nu = 0; const anders = overzicht.edities.filter((x) => x.id !== e.id);
    vind('vlak').replaceChildren(
      maak('section', { class: 'tpnheld' }, merk(), maak('p', { class: 'tpndatum' }, wanneer()), ...(overzicht.actief && !e.demo && !isConcept ? [maak('p', {}, reeks.toelichtingActief)] : []), ...(e.demo ? [maak('p', { class: 'tpndemo' }, 'Dit is geen echt nieuws. De school en de getallen zijn verzonnen, om te laten zien hoe de les werkt.')] : []),
        maak('h1', { lang: 'en' }, e.titel), maak('p', { class: 'tpnkern' }, maak('span', { lang: 'en' }, e.kernvraag.en), ' ', maak('span', { class: 'zacht' }, e.kernvraag.nl)),
        ...(e.correcties?.length ? [maak('div', { class: 'tpncorrectie' }, maak('b', {}, 'Verbeterd'), ...e.correcties.map((c) => maak('p', {}, `${Nieuwsles.datum(c.datum)}: ${c.tekst}`)))] : []),
        schakelaars(), maak('div', { class: 'knoppen' }, knop('Start op het bord', 'scherm', () => { opBord = true; stap = 0; zetAdres(); toon(); }, 'knop'), knop('Print werkblad', 'print', () => print_('klas')), knop('Print docentblad', 'print', () => print_('docent')), ...[toevoegen()].filter(Boolean))),
      maak('h2', { class: 'tpnh2' }, 'Tien minuten, vijf stappen'),
      maak('ol', { class: 'tpnstappen' }, ...Nieuwsles.STAPPEN.map((s, i) => { const a = nu; nu += s.min; return maak('li', {}, maak('div', { class: 'tpnuitleg' }, maak('p', { class: 'tpnstap', lang: 'en' }, maak('b', {}, `${i + 1} · ${s.kop}`), maak('span', {}, `${a}–${nu} min`)), maak('p', {}, s.doe), maak('p', { class: 'zacht' }, 'Zeg: ', maak('q', { lang: 'en' }, s.zeg))), maak('div', { class: 'tpnklas' }, ...inhoud(i))); })),
      maak('p', { class: 'tpnsamen' }, SAMEN),
      maak('h2', { class: 'tpnh2' }, 'Voor jou als docent'), ...docentdeel(),
      ...(anders.length ? [maak('h2', { class: 'tpnh2' }, 'Eerdere edities'), maak('ul', { class: 'tpnarchief' }, ...anders.map((x) => maak('li', {}, maak('a', { href: `ten-past-news.html?editie=${x.id}` }, maak('span', { class: 'zacht' }, `Week ${x.week} · ${Nieuwsles.datum(x.gepubliceerd)}`), maak('b', { lang: 'en' }, x.titel)))))] : []),
      ...(!overzicht.edities.length ? [maak('p', { class: 'tpnleeg' }, 'Er is nog geen echte editie verschenen. Wil je nu iets korts voor de klas? ', maak('a', { href: 'starters.html' }, 'Kies een starter'), '.')] : []));
    document.title = `${NAAM()} - English Hub`;
  }

  async function start() {
    [reeks, overzicht] = await Promise.all([haal('nieuws/reeks.json'), haal('nieuws/overzicht.json')]);
    let bewaard = {}; try { bewaard = JSON.parse(localStorage.getItem(PLEK)) ?? {}; } catch { /* geen opslag */ }
    const wens = (adres.get('niveau') ?? bewaard.niveau ?? 'A2').toUpperCase(); niveau = Nieuwsles.NIVEAUS.includes(wens) ? wens : 'A2'; const s = adres.get('steun') ?? bewaard.steun; steun = Object.hasOwn(Nieuwsles.STEUN, s) ? s : 'gewoon';
    const id = adres.get('editie'), kies = id && Nieuwsles.isId(id) ? id : overzicht.edities[0]?.id ?? 'voorbeeld';
    try { e = isConcept ? (await haal(`/api/beheer/nieuws/${adres.get('concept')}`)).editie : await haal(Nieuwsles.adresVan(kies)); if (!e) throw new Error('leeg'); } catch (fout) { if (!id && !isConcept) throw fout; vind('laden').replaceChildren(maak('h1', {}, 'Deze editie is er niet'), maak('p', {}, 'Misschien is hij teruggetrokken. ', maak('a', { href: 'ten-past-news.html' }, 'Bekijk de laatste editie'), '.')); return; }
    if (e.status === 'ingetrokken') { vind('laden').replaceChildren(maak('h1', {}, 'Deze editie is teruggetrokken'), maak('p', {}, e.reden ?? 'Er klopte iets niet aan dit bericht.'), maak('p', {}, maak('a', { href: 'ten-past-news.html' }, 'Bekijk de laatste editie'), '.')); return; }
    maakLes(); vind('laden').hidden = true; const printen = adres.get('print'); zetAdres(); toon(); if (['klas', 'docent'].includes(printen)) setTimeout(() => print_(printen), 300);
    document.addEventListener('keydown', (g) => { if (!opBord || /^(INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(g.target.tagName)) return; if (['ArrowRight', 'PageDown'].includes(g.key) && stap < 4) { stap += 1; toonBord(); } else if (['ArrowLeft', 'PageUp'].includes(g.key) && stap > 0) { stap -= 1; toonBord(); } else if (g.key === 'Escape' && !document.fullscreenElement) sluit(); });
  }
  addEventListener('pageshow', (g) => { if (g.persisted) toon(); });   // terug naar deze pagina: open antwoorden zijn weer dicht
  start().catch((fout) => { console.error(fout); vind('laden').hidden = false; vind('laden').replaceChildren(maak('p', {}, 'Het laden lukt nu niet. Kijk of je internet hebt en laad de pagina opnieuw.')); });
})();
