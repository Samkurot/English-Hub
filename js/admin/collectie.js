'use strict';

// Beheer van de docentenbibliotheek: Collectie controleren.
// Hier zie je of alle lessen van de website in de bibliotheek staan, en wat er per les nog aandacht vraagt.
// Je kunt een hele collectie in één keer online zetten, offline halen, bevestigen of een andere prijs geven.
// Ook lees je hier de lesmappen in: de luisterlessen, de spreekopdrachten, en de C1- en C2-lessen.

(() => {
  const { maak, icoon, knop, haal, stuur, pagina, adres, link, kop, kaart, stand, leeg, uitleg, letOp, opsomming, tabel, veld, invoer, datumveld, kies, formVenster, doe, meld, lijst, geld, moment, tel, getal, vinkje } = Beheer;
  const KLEUR = { online: 'goed', wijziging: 'let', concept: 'rustig', ingepland: 'bezig', ingetrokken: 'fout', archief: 'rustig', geen: 'let' }, INFO = ['punten'];
  const en = (titel, taal) => maak('span', { lang: taal }, titel), lesLink = (l, tekst = l.titel) => { const t = en(tekst, ['Listening', 'Speaking'].includes(l.collectie) ? 'nl' : 'en'); return l.les ? link(t, 'lespakket', l.les) : t; };
  const alleen = (filter) => adres('collectie', null, filter);

  // ---------- Klopt het aantal? ----------

  function telkaart(o) {
    const t = o.telling, verschil = (c) => (c.verschil === 0 ? stand('Klopt', 'goed') : stand(c.verschil < 0 ? `${-c.verschil} te weinig` : `${c.verschil} te veel`, 'let'));
    const oudGoed = t.oud === t.oudVerwacht, zin = oudGoed ? `Alle ${t.oud} lessen van de website zijn gevonden. ` : `Er zijn ${t.oud} lessen van de website gevonden. Je verwachtte er ${t.oudVerwacht}. `;
    return kaart('Klopt het aantal?', [
      tabel('Aantal lessen per collectie', ['Collectie', 'Jij verwacht', 'Gevonden', 'Klopt het?', 'In de bibliotheek', 'Online', 'Concept'], o.collecties.map((c) => [link(c.naam, 'collectie', null, { collectie: c.sleutel }), getal(c.verwacht), getal(c.gevonden), verschil(c), getal(c.ingelezen), getal(c.online), getal(c.concept)])),
      maak('p', {}, zin, t.nieuw > 0 && `Met de ${tel(t.nieuw, 'les', 'lessen')} uit een lesmap ${t.oud + t.nieuw === 1 ? 'is het er' : 'zijn het er'} ${t.oud + t.nieuw}. `, t.los.filter((c) => c.er < c.verwacht).map((c) => `Van ${c.naam} ${c.er === 1 ? 'is er 1' : `zijn er ${c.er}`} van de ${c.verwacht} ingelezen. `), `De ${tel(t.pakketten, 'lespakket telt', 'lespakketten tellen')} hier niet mee.`),
      uitleg('Deze aantallen komen uit de mappen en de database van nu. Bezoekers zien alleen wat online staat.'),
    ]);
  }

  // ---------- Wat vraagt aandacht? ----------

  function aandacht(o) {
    const som = Object.keys(o.puntnamen).map((p) => [p, o.collecties.reduce((n, c) => n + c.punten[p], 0)]).filter(([, n]) => n), echt = som.filter(([p]) => !INFO.includes(p)), rest = som.filter(([p]) => INFO.includes(p));
    const regel = ([p, n]) => maak('li', {}, maak('a', { href: alleen({ punt: p }) }, `${o.puntnamen[p]}: ${tel(n, 'les', 'lessen')}`));
    return kaart('Dit vraagt aandacht', [echt.length ? maak('ul', { class: 'opsomming' }, echt.map(regel)) : maak('p', {}, stand('Alles is in orde', 'goed')), rest.length > 0 && [maak('h3', {}, 'Goed om te weten'), maak('ul', { class: 'opsomming' }, rest.map(regel))]]);
  }

  // ---------- Iets doen met een hele collectie ----------

  function bulk(o) {
    const keuzes = o.collecties.filter((c) => c.ingelezen).map((c) => [c.sleutel, `${c.naam} (${tel(c.ingelezen, 'les', 'lessen')})`]);
    if (!keuzes.length) return null;
    const vak = kies('collectie', keuzes, keuzes[0][0]), welke = () => vak.value, naam = () => o.collecties.find((c) => c.sleutel === welke()).naam;
    const bevestig = () => { const akkoord = maak('input', { type: 'checkbox', autocomplete: 'off' }); return formVenster(`${naam()}: rechten en controle`, [veld('Wie heeft de lessen nagekeken?', invoer('door', '', { required: true, maxlength: 80 })), veld('Wanneer?', datumveld('op', Beheer.info.vandaag, { max: Beheer.info.vandaag, required: true })), maak('label', { class: 'vinkrij' }, akkoord, maak('span', {}, 'Ik mag dit materiaal verspreiden en verkopen. Er zit niets in van een uitgever, een examen of een andere maker zonder toestemming.'))], 'Bekijk de gevolgen', async (g) => { await doe('collectie-nakijken', { collectie: welke(), door: g.door, op: g.op, akkoord: akkoord.checked }); }, { uitleg: 'Doe dit alleen als je de lessen echt hebt nagekeken. Dit geldt voor alle lessen waar het nog niet bij staat.' }); };
    const prijs = () => formVenster(`${naam()}: prijs`, [veld('Prijs per losse les', invoer('prijs', '', { inputmode: 'decimal', maxlength: 8 }), `In euro’s. Laat dit leeg voor de standaardprijs. Die is nu ${geld(o.prijs)}.`)], 'Bekijk de gevolgen', async (g) => { await doe('collectie-prijs', { collectie: welke(), prijs: g.prijs }); });
    return kaart('Een hele collectie tegelijk', [uitleg('Je ziet eerst wat er gebeurt. Daarna bevestig je het. Alles is terug te zetten.'), maak('div', { class: 'formulier' }, veld('Kies een collectie', vak)),
      maak('div', { class: 'knoppen' }, knop('Zet online', 'knop', () => doe('collectie-publiceren', { collectie: welke() })), knop('Bevestig rechten en controle', 'knop lijn', bevestig), knop('Verander de prijs', 'knop lijn', prijs), knop('Haal offline', 'knop lijn', () => doe('collectie-terugtrekken', { collectie: welke() })))]);
  }

  // ---------- De lessen van de website inlezen ----------

  function inlezen(o, ctx) {
    const s = o.stand, regel = maak('p', { role: 'status' }), start = knop('Lees de website opnieuw in', 'knop lijn', async () => { await stuur('POST', 'winkel/collectie/inlezen', {}); volg(); });
    const zeg = (x) => { regel.textContent = x.bezig ? `Bezig: ${x.gedaan} van ${x.totaal} lessen. Je kunt intussen gewoon verder.` : x.klaar ? `Laatst ingelezen op ${moment(x.klaar)}: ${x.nieuw} nieuw, ${x.veranderd} veranderd, ${x.zelfde} hetzelfde${x.fouten.length ? `, ${x.fouten.length} niet gelukt` : ''}.` : ''; };
    async function volg() { start.disabled = true; while (regel.isConnected) { const x = await haal('winkel/collectie/stand').catch(() => null); if (!x) break; zeg(x); if (!x.bezig) { meld('Het inlezen is klaar.'); await ctx.ververs(); return; } await new Promise((r) => setTimeout(r, 1500)); } start.disabled = false; }
    zeg(s);
    if (s.bezig) setTimeout(volg, 300);
    return kaart('De lessen van de website', [uitleg(`Heb je een les op de website veranderd? Lees de collectie dan opnieuw in. Er komt nooit een les dubbel in. ${o.proef ? 'In deze testomgeving staan nieuwe lessen meteen online.' : 'Nieuwe lessen komen binnen als concept.'}`), regel, s.fouten.length > 0 && opsomming(s.fouten.map((f) => `${f.sleutel}: ${f.fout}`)), maak('div', { class: 'knoppen' }, start)]);
  }

  // ---------- De lesmap met C1 en C2 ----------

  function lesmap(o, ctx) {
    if (!o.startset) return null;
    const st = o.startset, pad = invoer('map', st.plekken[0] ?? '', { maxlength: 400, spellcheck: 'false', placeholder: st.advies }), uitslag = maak('div', { class: 'delenkaart', 'aria-live': 'polite' });
    const NAAM = { nieuw: ['Nieuw', 'bezig'], veranderd: ['Veranderd', 'let'], zelfde: ['Staat er al', 'goed'], fout: ['Klopt niet', 'fout'] };
    const kijk = async () => {
      uitslag.replaceChildren(maak('p', {}, 'Even kijken…'));
      let k; try { k = await stuur('POST', 'winkel/startset/kijk', { map: pad.value }); } catch (fout) { uitslag.replaceChildren(letOp(fout.nl ?? 'Dit is niet gelukt. Probeer het nog een keer.')); return; }
      const klaar = k.rijen.filter((r) => ['nieuw', 'veranderd'].includes(r.stand)).length;
      const lees = knop(`Lees ${tel(klaar, 'les', 'lessen')} in als concept`, 'knop', async () => { lees.textContent = 'Bezig. Dit duurt ongeveer een halve minuut…'; const uit = await stuur('POST', 'winkel/startset', { map: k.map }); meld(uit.tekst); await ctx.ververs(); });
      uitslag.replaceChildren(...[
        tabel('Lessen in deze map', ['Les', 'Niveau en onderdeel', 'Punten', 'Bestanden', 'Uitslag'], k.rijen.map((r) => [maak('div', {}, lesLink(r), maak('p', {}, r.id)), [r.niveau, r.vaardigheid].filter(Boolean).join(', ') || '–', r.punten ?? '–', tel(r.bestanden.length, 'bestand', 'bestanden'), maak('div', {}, stand(...NAAM[r.stand]), [...r.fout, ...r.let_op].map((t) => maak('p', {}, t)))])),
        k.mist.length > 0 && letOp(`Deze lessen ontbreken in de map: ${k.mist.map((m) => `${m.titel} (${m.id})`).join(', ')}.`),
        klaar ? maak('div', { class: 'knoppen' }, lees) : maak('p', {}, k.goed ? 'Alle goede lessen staan al in de bibliotheek.' : 'Er is geen les die we kunnen inlezen.'),
        k.start && uitleg(`Zelf oefenen? Open ${k.start} in de Verkenner. Dat bestand is alleen voor jou. Het gaat niet naar de website.`),
      ].filter(Boolean));
    };
    return kaart('C1- en C2-lessen inlezen', [
      maak('p', {}, st.aantal ? `Er ${st.aantal === 1 ? 'is' : 'zijn'} ${st.aantal} van de ${st.verwacht} lessen ingelezen.` : 'Er zijn nog geen C1- en C2-lessen ingelezen.', st.plekken.length ? ' We hebben een lesmap gevonden op deze computer.' : ' We hebben de lesmap nog niet gevonden op deze computer.'),
      !st.plekken.length && opsomming(['Pak de zip English-Hub-Startset uit.', maak('span', { class: 'breek' }, `Zet de map naast de projectmap: ${st.advies}`), 'Open deze pagina opnieuw, of vul hieronder zelf in waar de map staat.']),
      maak('div', { class: 'formulier' }, veld('Waar staat de lesmap?', pad, 'De map met het bestand catalogus.json. De map mag niet in de map van de website staan.')), maak('div', { class: 'knoppen' }, knop('Controleer deze map', 'knop lijn', kijk)), uitslag]);
  }

  // ---------- De lesmap met de luisterlessen ----------

  function luistermap(o, ctx) {
    if (!o.luisterlessen) return null;
    const st = o.luisterlessen, pad = invoer('luistermap', st.plekken[0] ?? '', { maxlength: 400, spellcheck: 'false', placeholder: st.advies }), uitslag = maak('div', { class: 'delenkaart', 'aria-live': 'polite' });
    const NAAM = { nieuw: ['Nieuw', 'bezig'], aanvullen: ['Er ontbreekt iets', 'let'], veranderd: ['Bron is veranderd', 'let'], zelfde: ['Staat er al', 'goed'], dubbel: ['Lijkt op een andere les', 'let'], fout: ['Klopt niet', 'fout'] };
    const kijk = async () => {
      uitslag.replaceChildren(maak('p', {}, 'Even kijken…'));
      let k; try { k = await stuur('POST', 'winkel/luisterlessen/kijk', { map: pad.value }); } catch (fout) { uitslag.replaceChildren(letOp(fout.nl ?? 'Dit is niet gelukt. Probeer het nog een keer.')); return; }
      const nieuw = k.rijen.filter((r) => r.stand === 'nieuw').length, aan = k.rijen.filter((r) => r.stand === 'aanvullen').length;
      const lees = knop(nieuw ? `Lees ${tel(nieuw, 'les', 'lessen')} in als concept` : 'Zet erbij wat ontbreekt', 'knop', async () => { lees.textContent = 'Bezig. Dit duurt ongeveer een halve minuut…'; const uit = await stuur('POST', 'winkel/luisterlessen', { map: k.map }); meld(uit.tekst); await ctx.ververs(); });
      uitslag.replaceChildren(tabel('Luisterlessen in deze map', ['Les', 'Voor wie', 'Opname', 'Bestanden', 'Uitslag'], k.rijen.map((r) => [r.les ? link(r.titel, 'lespakket', r.les) : r.titel, r.voor, r.opname || '–', tel(r.bestanden, 'bestand', 'bestanden'), maak('div', {}, stand(...NAAM[r.stand]), [...r.fout, ...r.let_op].map((t) => maak('p', {}, t)))])),
        nieuw || aan ? maak('div', { class: 'knoppen' }, lees) : maak('p', {}, k.goed ? 'Alle goede lessen staan al in de bibliotheek.' : 'Er is geen les die we kunnen inlezen.'));
    };
    return kaart('Luisterlessen inlezen', [
      maak('p', {}, st.aantal ? `Er ${st.aantal === 1 ? 'is' : 'zijn'} ${st.aantal} van de ${st.verwacht} luisterlessen ingelezen.` : 'Er zijn nog geen luisterlessen ingelezen.', st.plekken.length > 1 ? ` We hebben ${st.plekken.length} lesmappen gevonden op deze computer. Is er een map met nieuwe lessen? Dan staat die hieronder.` : st.plekken.length ? ' We hebben een lesmap gevonden op deze computer.' : ' We hebben geen lesmap gevonden op deze computer.', st.aantal > 0 && ' De lessen werken ook zonder lesmap.'),
      uitleg('De lessen komen binnen als concept. Lees je de map nog een keer in? Dan blijft alles wat je zelf hebt veranderd staan.'),
      maak('div', { class: 'formulier' }, veld('Waar staat de lesmap?', pad, 'De map met het bestand manifest.json, of de map met daarin Leerlingen en Docent. De map mag niet in de map van de website staan.')), maak('div', { class: 'knoppen' }, knop('Controleer deze map', 'knop lijn', kijk), st.aantal > 0 && link('Naar de luisterlessen', 'collectie', null, { collectie: 'listening' }, { class: 'knop lijn' })), uitslag]);
  }

  // ---------- De lesmap met de spreekopdrachten ----------

  function spreekmap(o, ctx) {
    if (!o.spreeklessen) return null;
    const st = o.spreeklessen, pad = invoer('spreekmap', st.plekken[0] ?? '', { maxlength: 400, spellcheck: 'false', placeholder: st.advies }), uitslag = maak('div', { class: 'delenkaart', 'aria-live': 'polite' }), online = vinkje('online', 'Zet de nieuwe opdrachten meteen online in deze testomgeving');
    const NAAM = { nieuw: ['Nieuw', 'bezig'], veranderd: ['Bron is veranderd', 'let'], zelfde: ['Staat er al', 'goed'], dubbel: ['Lijkt op een andere les', 'let'], fout: ['Klopt niet', 'fout'] };
    const kijk = async () => {
      uitslag.replaceChildren(maak('p', {}, 'Even kijken…'));
      let k; try { k = await stuur('POST', 'winkel/spreeklessen/kijk', { map: pad.value }); } catch (fout) { uitslag.replaceChildren(letOp(fout.nl ?? 'Dit is niet gelukt. Probeer het nog een keer.')); return; }
      const tel_ = (s) => k.rijen.filter((r) => r.stand === s).length, nieuw = tel_('nieuw'), anders = tel_('veranderd'), pakket = k.bundel, doen = nieuw || anders || ['nieuw', 'veranderd'].includes(pakket.stand) || k.goed;
      const lees = knop(nieuw ? `Lees ${tel(nieuw, 'opdracht', 'opdrachten')} in` : anders ? 'Zet de wijzigingen klaar' : 'Lees de map opnieuw in', 'knop', async () => { lees.textContent = 'Bezig met inlezen…'; const uit = await stuur('POST', 'winkel/spreeklessen', { map: k.map, online: online.querySelector('input').checked }); meld(uit.tekst); await ctx.ververs(); });
      uitslag.replaceChildren(...[tabel('Spreekopdrachten in deze map', ['Opdracht', 'Voor wie', 'Werkvorm', 'Bij de eerste keer', 'Uitslag'], k.rijen.map((r) => [r.les ? link(`${r.nummer} ${r.titel}`, 'lespakket', r.les) : `${r.nummer} ${r.titel}`, r.voor, r.vorm, r.start === 'gratis' ? 'Gratis' : 'Betaald', maak('div', {}, stand(...NAAM[r.stand]), [...r.fout, ...r.let_op].map((t) => maak('p', {}, t)))])),
        maak('p', {}, maak('b', {}, 'Lespakket: '), pakket.les ? link(pakket.titel, 'lespakket', pakket.les) : pakket.titel, ' ', stand(...NAAM[pakket.stand]), pakket.fout.map((t) => maak('span', {}, ` ${t}`))),
        k.logos > 0 && maak('p', {}, `Op ${tel(k.logos, 'bestand', 'bestanden')} zetten we bij het inlezen het logo van de website. De teksten blijven hetzelfde, en de lesmap verandert niet.`),
        k.wees.length > 0 && letOp(`Deze staan wel in de map, maar niet in de lijst: ${k.wees.join(', ')}.`),
        nieuw > 0 && online, doen ? maak('div', { class: 'knoppen' }, lees) : maak('p', {}, 'Er is geen opdracht die we kunnen inlezen.')].filter(Boolean));
    };
    return kaart('Spreekopdrachten inlezen', [
      maak('p', {}, st.aantal ? `Er ${st.aantal === 1 ? 'is' : 'zijn'} ${st.aantal} van de ${st.verwacht} spreekopdrachten ingelezen.` : 'Er zijn nog geen spreekopdrachten ingelezen.', st.plekken.length ? ' We hebben een lesmap gevonden op deze computer.' : ' We hebben geen lesmap gevonden op deze computer.', st.aantal > 0 && ' De opdrachten werken ook zonder lesmap.'),
      uitleg('Zonder vinkje komen de opdrachten binnen als concept. Lees je de map nog een keer in? Dan komt er niets dubbel in, en blijven je teksten, prijzen en keuzes staan.'),
      maak('div', { class: 'formulier' }, veld('Waar staat de lesmap?', pad, 'De map met het bestand catalogus.json en de map “prive”. De map mag niet in de map van de website staan.')), maak('div', { class: 'knoppen' }, knop('Controleer deze map', 'knop lijn', kijk), st.aantal > 0 && link('Naar de spreekopdrachten', 'collectie', null, { collectie: 'speaking' }, { class: 'knop lijn' }), st.pakket && link('Naar het lespakket', 'lespakket', st.pakket, {}, { class: 'knop lijn' })), uitslag]);
  }

  // ---------- Lijken er lessen op elkaar? ----------

  function dubbel(o, ctx) {
    const zeg = async (paar, oordeel) => { await stuur('POST', 'winkel/collectie/doublure', { paar, oordeel }); meld('Je keuze is bewaard.'); await ctx.ververs(); };
    return kaart('Lijken er lessen op elkaar?', o.doublures.length ? [uitleg('De computer vergelijkt de zinnen in de lessen. Jij beslist. Er wordt nooit iets vanzelf samengevoegd.'), tabel('Mogelijke doublures', ['Lessen', 'Waarom?', 'Jouw keuze', 'Actie'], o.doublures.map((d) => [maak('div', {}, d.lessen.map((l) => maak('p', {}, lesLink(l, `${l.titel} (${l.niveau})`)))), d.waarom, d.oordeel ? stand(d.oordeel === 'dubbel' ? 'Dubbel' : 'Twee verschillende lessen', d.oordeel === 'dubbel' ? 'let' : 'goed') : stand('Nog kiezen', 'let'), maak('div', { class: 'acties' }, d.oordeel !== 'verschillend' && knop('Twee verschillende lessen', 'link', () => zeg(d.paar, 'verschillend')), d.oordeel !== 'dubbel' && knop('Dit is dubbel', 'link', () => zeg(d.paar, 'dubbel')), d.oordeel && knop('Wis mijn keuze', 'link', () => zeg(d.paar, null)))]))] : maak('p', {}, 'Er zijn geen lessen die op elkaar lijken.'));
  }

  // ==================== DE PAGINA ====================

  const alsCsv = () => { const q = new URLSearchParams(location.hash.split('?')[1] ?? ''), f = new URLSearchParams([...q].filter(([k]) => ['collectie', 'niveau', 'stand', 'punt', 'zoek'].includes(k))), a = maak('a', { href: `/api/beheer/winkel/collectie/csv?${f}`, download: true }); document.body.append(a); a.click(); a.remove(); };
  pagina('collectie', { titel: 'Collectie controleren', recht: ['winkel'], school: false }, async (ctx) => {
    const o = await haal('winkel/collectie');
    return [
      kop('Collectie controleren', { onder: 'Staan alle losse lessen in de bibliotheek, en klopt alles?', acties: link('Naar alle lessen', 'lespakketten', null, { soort: 'les' }, { class: 'knop lijn' }) }),
      telkaart(o), aandacht(o), bulk(o), luistermap(o, ctx), spreekmap(o, ctx), lesmap(o, ctx), dubbel(o, ctx),
      kaart('Alle losse lessen', maak('div', { class: 'knoppen' }, knop([icoon('download'), 'Download deze lijst (csv voor Excel)'], 'knop lijn', alsCsv))),
      lijst(ctx, { pad: 'winkel/collectie/lijst', titel: 'Losse lessen', school: false, zoek: 'Zoek op titel',
        filters: [
          { naam: 'collectie', label: 'Collectie', keuzes: [['', 'Alle collecties'], ...o.collecties.map((c) => [c.sleutel, c.naam])] },
          { naam: 'punt', label: 'Wat vraagt aandacht?', keuzes: [['', 'Alles'], ...Object.entries(o.puntnamen), ['geen', 'Niets, alles is in orde']] },
          { naam: 'stand', label: 'Status', keuzes: [['', 'Alles'], ...Object.entries(o.standen)] },
          { naam: 'niveau', label: 'Niveau', keuzes: [['', 'Alle niveaus'], ...['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((n) => [n, n])] },
        ],
        kolommen: [
          { naam: 'Les', sorteer: 'titel', cel: (l) => maak('div', {}, lesLink(l), maak('p', { class: 'breek' }, l.id)) },
          { naam: 'Collectie', cel: (l) => l.collectie }, { naam: 'Niveau', sorteer: 'niveau', cel: (l) => l.niveau },
          { naam: 'Status', cel: (l) => maak('div', {}, stand(l.stand[1], KLEUR[l.stand[0]]), l.versie && maak('p', {}, `Versie ${l.versie}`)) },
          { naam: 'Prijs', cel: (l) => (l.les ? (l.gratis ? 'Gratis' : geld(l.prijs)) : '–') },
          { naam: 'Aandacht', cel: (l) => { const p = l.punten.filter(([, , s]) => !INFO.includes(s)); return p.length ? maak('details', {}, maak('summary', {}, tel(p.length, 'punt', 'punten')), opsomming(p.map(([naam, tekst]) => `${naam}. ${tekst}`))) : 'Niets'; } },
        ],
        leeg: 'Er zijn geen lessen bij deze keuze.' }),
      inlezen(o, ctx),
      kaart('Geschiedenis', o.historie.length ? tabel('Geschiedenis van de collecties', ['Wanneer', 'Wat', 'Collectie', 'Lessen', 'Door', 'Actie'], o.historie.map((h) => [moment(h.op), h.wat, h.collectie, getal(h.aantal), h.wie ?? '–', h.terug ? knop('Zet terug', 'link', () => doe('collectie-herstellen', { nr: h.nr }), { 'aria-label': `Zet terug: ${h.wat}, ${h.collectie}` }) : '–'])) : leeg('Je hebt nog niets met een hele collectie gedaan.')),
      (o.opdrachten.length > 0 || o.los.length > 0) && kaart('Wel op de website, niet in de bibliotheek', [o.opdrachten.length > 0 && [maak('p', {}, `${tel(o.opdrachten.length, 'schrijfopdracht hoort', 'schrijfopdrachten horen')} bij geen enkele les. Ze staan nog op de oude website.`), maak('details', {}, maak('summary', {}, 'Bekijk welke'), opsomming(o.opdrachten.map((x) => `${x.titel} (${x.niveau}, ${x.id})`)))], o.los.length > 0 && [maak('p', {}, `${tel(o.los.length, 'lesbestand hoort', 'lesbestanden horen')} bij geen enkele les:`), opsomming(o.los)]]),
    ].filter(Boolean);
  });
})();
