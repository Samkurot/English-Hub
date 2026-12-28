'use strict';

// Beheer van de docentenbibliotheek: overzicht, gratis en betaald, prijzen, bestellingen, abonnementen, cijfers,
// de teksten voor bezoekers, en de schakelaar tussen de nieuwe en de vorige website.
// De lessen en pakketten zelf staan in lespakketten.js. De controle van de collectie staat in collectie.js.

(() => {
  const { maak, knop, haal, stuur, mag, pagina, adres, ga, link, kop, kaart, tabs, gegevens, stand, leeg, uitleg, letOp, opsomming, tabel, veld, invoer, gebied, datumveld, getalveld, kies, rij, formulier, formVenster, doe, meld, lijst, geld, getal, bedragVeld, dag, moment, tel } = Beheer;
  const RECHT = ['winkel'], echt = () => !Beheer.info.proef;
  const web = (tekst, naar, klas = 'knop lijn') => maak('a', { class: klas, href: naar, target: '_blank', rel: 'noopener' }, tekst);
  const cijfer = (naam, waarde, tekst, naar) => maak('div', { class: 'cijfer' }, maak('h3', {}, naam), naar ? maak('a', { href: naar, 'aria-label': `${naam}: ${waarde}. Bekijk de lijst.` }, maak('b', {}, waarde)) : maak('b', {}, waarde), tekst && maak('p', {}, tekst));
  const testmelding = () => Beheer.info.proef && letOp('Dit is de testomgeving. Alle bestellingen en bedragen zijn verzonnen. Ze staan nooit bij de echte cijfers.');
  const WAAR = { prijzen: 'gratis-lessen', generator: 'oefenbladen', bedrijf: ['winkelservice', 'verkoop'], btw: ['winkelservice', 'verkoop'], voorwaarden: ['winkelservice', 'teksten'], gebruik: ['winkelservice', 'teksten'], privacy: ['winkelservice', 'teksten'], contact: 'instellingen' };
  const nogDoen = (punten) => opsomming(punten.map((p) => { const w = WAAR[p.wat]; return w ? link(p.tekst, [w].flat()[0], [w].flat()[1] ? [[w].flat()[1]] : null) : p.tekst; }));

  // ==================== OVERZICHT ====================

  pagina('winkel', { titel: 'Docentenbibliotheek', recht: RECHT, school: false }, async (ctx) => {
    const o = await haal('winkel'), a = o.aantallen, m = o.maand;
    return [
      kop('Docentenbibliotheek', { onder: 'Lesmateriaal voor docenten Engels. Zonder account, gratis of betaald.', acties: [maak('a', { class: 'knop lijn', href: 'handleiding-bibliotheek.html' }, 'Handleiding'), web('Bekijk de website', '/'), link('Naar de lessen en pakketten', 'lespakketten', null, {}, { class: 'knop' })] }),
      testmelding(),
      o.weergave === 'vorig' && kaart('Bezoekers zien nog de vorige website', [maak('p', {}, 'De docentenbibliotheek is klaar, maar staat nog uit. Jij kunt hem hier wel vullen.'), maak('div', { class: 'knoppen' }, link('Bekijk de schakelaar', 'openbare-weergave', null, {}, { class: 'knop' }))]),
      kaart('Dit vraagt aandacht', o.signalen.length ? maak('ul', { class: 'actielijst' }, o.signalen.map((s) => maak('li', {}, maak('div', {}, maak('p', { class: 'kopregel' }, maak('b', {}, s.soort), s.datum && maak('span', {}, dag(s.datum))), maak('p', {}, s.tekst)), maak('div', { class: 'knoppen' }, link(s.actie, s.naar.pagina, s.naar.id, {}, { class: 'knop lijn' }))))) : maak('p', {}, stand('Alles is in orde', 'goed'))),
      o.concepten.length > 0 && kaart('Je concepten', [maak('p', {}, `Bezoekers van de docentenbibliotheek zien ${a.concept === 1 ? 'deze les' : 'deze lessen'} nog niet. Jij kunt ze hier al bekijken en beluisteren.`),
        maak('ul', { class: 'actielijst' }, o.concepten.map((x) => maak('li', {}, maak('p', {}, link(maak('span', { lang: x.taal ?? 'en' }, x.titel), 'lespakket', x.id)), maak('div', { class: 'knoppen' }, web(x.luister ? 'Open de luisterles' : x.spreek ? 'Bekijk de opdracht' : 'Bekijk de les', `/voorvertoning/${x.id}${x.luister ? '/luisterles' : ''}`))))),
        maak('div', { class: 'knoppen' }, web('Bekijk de website met je concepten', '/voorvertoning/lesmateriaal'), a.concept > o.concepten.length && link(`Alle ${getal(a.concept)} concepten`, 'lespakketten', null, { status: 'concept' }, { class: 'knop lijn' }))]),
      maak('section', { class: 'cijfers', 'aria-label': 'Cijfers' },
        cijfer('Lessen online', getal(a.online), `${getal(a.gratis)} helemaal gratis, ${getal(a.betaald)} met een betaald deel.`, adres('lespakketten', null, { status: 'gepubliceerd' })),
        cijfer('Gratis werkbladen', getal(a.werkbladen), 'Lessen met een pdf die iedereen kan openen.', adres('gratis-werkbladen')),
        cijfer('Concepten', getal(a.concept), 'Alleen jij en je redactie zien deze.', adres('lespakketten', null, { status: 'concept' })),
        cijfer('Abonnementen', getal(a.abonnees), `Lopen nu, voor ${geld(o.prijzen.maand)} per maand.`, adres('abonnementen', null, { stand: 'loopt' })),
        cijfer('Eén keer verkocht', getal(m.losAantal), 'In de laatste 30 dagen.', adres('losse-bestellingen')),
        cijfer('Ontvangen', geld(m.over), 'In de laatste 30 dagen, min wat terugging.', adres('winkelcijfers')),
        cijfer('Downloads', getal(m.gratis + m.los + m.abonnement), 'In de laatste 30 dagen.', adres('winkelcijfers'))),
      a.gratis !== o.gratisAantal && kaart(null, letOp(`Er staan ${tel(a.gratis, 'gratis les', 'gratis lessen')} online. Je wilde er ${o.gratisAantal}. `, link('Kies de gratis lessen', 'gratis-lessen'))),
      kaart('De verkoop', [maak('p', {}, o.verkoop.open ? stand('Open', 'goed') : stand('Dicht', 'let'), ` ${o.verkoop.open ? `Betalen gaat via ${o.dienst === 'proefbank' ? 'de testbank. Er gaat geen echt geld om' : o.dienst}.` : `${o.verkoop.waarom} De gratis lessen werken gewoon.`}`),
        o.nogDoen.length > 0 && [maak('h3', {}, echt() ? 'Dit moet nog, voordat je kunt verkopen' : 'Dit moet je later nog doen op de echte server'), nogDoen(o.nogDoen)],
        maak('div', { class: 'knoppen' }, knop(o.pauze ? 'Open de verkoop weer' : 'Zet de verkoop op pauze', 'knop lijn', () => doe('winkel-pauze', { aan: !o.pauze })))]),
      o.startcollectie.length > 0 && kaart('Er staan startlessen klaar', [maak('p', {}, `Op deze computer staan ${tel(o.startcollectie.length, 'les', 'lessen')} klaar die nog niet zijn ingelezen: ${o.startcollectie.map((p) => p.titel).join(', ')}.`), maak('div', { class: 'knoppen' }, knop('Lees ze in als concept', 'knop lijn', async () => { await stuur('POST', 'lespakketten-startcollectie'); meld('De lessen staan klaar als concept.'); ga('lespakketten'); }))]),
    ].filter(Boolean);
  });

  // ==================== GRATIS EN PRIJZEN ====================

  const SOORT = { les: 'Losse les', los: 'Compleet lespakket', maand: 'Maandabonnement' }, PRIJSSTAND = { nu: ['Geldt nu', 'goed'], eerder: ['Eerder', 'rustig'], gepland: ['Gepland', 'bezig'], vervallen: ['Weggehaald', 'rustig'] };
  pagina('gratis-lessen', { titel: 'Gratis en prijzen', recht: RECHT, school: false }, async (ctx) => {
    const o = await haal('winkel/aanbod'), titel = (x) => maak('span', { lang: 'en' }, x.titel);

    // Eerst kiezen, dan bekijken wat er verandert, en pas daarna opslaan
    let keuze = o.gratis.map((x) => x.id), zoekt = '';
    const kaal = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const alle = [...o.gratis, ...o.betaald], opId = new Map(alle.map((x) => [x.id, x])), vak = maak('div', { class: 'delenkaart' }), aantal = getalveld('aantal', o.aantal, { min: 1, max: 50 }), melding = maak('p', { role: 'status' });
    const zelfde = () => JSON.stringify(keuze) === JSON.stringify(o.gratis.map((x) => x.id)) && Number(aantal.value) === o.aantal;
    const telling = () => { const n = Number(aantal.value) || 0; melding.textContent = keuze.length === n ? (zelfde() ? 'Dit staat nu online.' : 'Je hebt iets veranderd. Bekijk eerst wat dat betekent.') : `Je koos ${tel(keuze.length, 'les', 'lessen')}. Het moeten er ${n} zijn.`; };
    const teken = (focus) => {
      // Er staan honderden lessen online. Daarom zoekt de beheerder op naam en komen er hooguit acht tegelijk in beeld.
      const rest = alle.filter((x) => !keuze.includes(x.id)), erbij = invoer('erbij', zoekt, { type: 'search', maxlength: 80, placeholder: 'past simple A2' }), treffers = maak('ul', { class: 'plekkenlijst' }), hoeveel = maak('p', { role: 'status' });
      const zoek = () => {
        zoekt = erbij.value; const woorden = kaal(zoekt).split(/\s+/).filter(Boolean), raak = woorden.length ? rest.filter((x) => { const t = kaal(`${x.titel} ${x.voor} ${x.niveau} ${x.vaardigheden.join(' ')} ${x.soort}`); return woorden.every((w) => t.includes(w)); }) : [];
        hoeveel.textContent = !woorden.length ? '' : !raak.length ? 'Geen betaalde les gevonden met deze woorden.' : raak.length > 8 ? `${raak.length} lessen gevonden. Dit zijn de eerste acht. Typ meer om te kiezen.` : `${tel(raak.length, 'les', 'lessen')} gevonden.`;
        treffers.replaceChildren(...raak.slice(0, 8).map((x) => maak('li', {}, maak('div', {}, maak('b', {}, titel(x)), maak('span', {}, [x.soort, x.voor, x.niveau].filter(Boolean).join(', '))), knop('Maak gratis', 'link', () => { keuze.push(x.id); zoekt = ''; teken('erbij'); }, { 'aria-label': `Maak ${x.titel} gratis` }))));
      };
      erbij.addEventListener('input', zoek);
      const schuif = (i, d) => { [keuze[i], keuze[i + d]] = [keuze[i + d], keuze[i]]; teken(`${i + d}:${d}`); };
      vak.replaceChildren(keuze.length ? maak('ol', { class: 'plekkenlijst' }, keuze.map((id, i) => { const x = opId.get(id); return maak('li', {}, maak('div', {}, maak('b', {}, titel(x)), maak('span', {}, [x.voor, x.niveau].filter(Boolean).join(', '))), maak('div', { class: 'acties' }, knop('Omhoog', 'link', () => schuif(i, -1), { disabled: i === 0, 'data-f': `${i}:-1`, 'aria-label': `Zet ${x.titel} hoger` }), knop('Omlaag', 'link', () => schuif(i, 1), { disabled: i === keuze.length - 1, 'data-f': `${i}:1`, 'aria-label': `Zet ${x.titel} lager` }), knop('Maak betaald', 'link', () => { keuze = keuze.filter((k) => k !== id); teken('erbij'); }, { 'aria-label': `Maak ${x.titel} betaald` }))); })) : leeg('Er is nog geen gratis les gekozen.'), ...(rest.length ? [maak('div', { class: 'formulier' }, veld('Zoek een les om gratis te maken', erbij)), hoeveel, treffers] : [uitleg('Alle lessen die online staan, zijn nu gratis.')]));
      zoek(); telling();
      if (focus) (vak.querySelector(`[data-f="${focus}"]:not(:disabled), [name="${focus}"]`) ?? vak.querySelector('button:not(:disabled), select'))?.focus();
    };
    aantal.addEventListener('input', telling);
    teken();
    Beheer.bewaak(() => vak.isConnected && !zelfde());

    const nieuwePrijs = (soort) => formVenster(`${SOORT[soort]}: nieuwe prijs`, [veld('Nieuwe prijs in euro’s', invoer('bedrag', bedragVeld(o.prijzen[soort]), { inputmode: 'decimal', required: true, maxlength: 8 }), soort === 'maand' ? 'Dit is de prijs per maand.' : 'Dit is de standaardprijs. Wat een eigen prijs heeft, verandert niet mee.'), veld('Gaat in op', datumveld('vanaf', o.nu, { min: o.nu, required: true }), 'De nieuwe prijs geldt alleen voor bestellingen vanaf deze dag.')], 'Bekijk de gevolgen', async ({ bedrag, vanaf }) => { await doe('winkel-prijs', { soort, bedrag, vanaf }); });
    // Alleen de lessen waar iets bijzonders mee is. De hele lijst staat bij “Lessen en pakketten”.
    const bijzonder = o.betaald.filter((x) => x.eigenPrijs !== null || x.kopers > 0).sort((a, b) => b.kopers - a.kopers);
    const betaaldUitleg = () => { const los = o.betaald.filter((x) => x.soort === 'Losse les').length, heel = o.betaald.length - los; return maak('p', {}, `Er ${o.betaald.length === 1 ? 'staat' : 'staan'} nu ${tel(los, 'betaalde losse les', 'betaalde losse lessen')} en ${tel(heel, 'betaald pakket', 'betaalde pakketten')} online. `, link('Bekijk ze allemaal', 'lespakketten', null, { status: 'gepubliceerd', toegang: 'betaald' }), '. ', link('Geef veel lessen één prijs', 'collectie'), '.'); };
    const prijsvak = (soort, tekst) => maak('div', { class: 'cijfer' }, maak('h3', {}, SOORT[soort]), maak('b', {}, geld(o.prijzen[soort])), maak('p', {}, tekst), maak('div', { class: 'knoppen' }, knop('Verander de prijs', 'knop lijn', () => nieuwePrijs(soort), { 'aria-label': `Verander de prijs: ${SOORT[soort].toLowerCase()}` })));
    return [
      kop('Gratis en prijzen', { onder: 'Wat je hier kiest, geldt meteen op elke plek: homepage, leskaart, lespagina, zip en betaalpagina.', acties: web('Bekijk de homepage', '/') }),
      !o.bibliotheek && kaart(null, letOp('Bezoekers zien nu nog de vorige website. ', link('Bekijk de schakelaar', 'openbare-weergave'))),
      kaart('Lessen die helemaal gratis zijn', [uitleg('Deze lessen zijn helemaal gratis, ook de antwoorden. Ze staan in deze volgorde op de homepage. Een les die je hier weghaalt, wordt betaald.'), maak('p', {}, 'Wil je bij een les alleen het werkblad gratis weggeven? Dat doe je bij ', link('Gratis werkbladen', 'gratis-werkbladen'), '.'), vak, maak('div', { class: 'formulier' }, veld('Hoeveel gratis lessen wil je?', aantal, 'We beginnen met drie.')), melding, maak('div', { class: 'knoppen' }, knop('Bekijk wat er verandert', 'knop', () => doe('winkel-gratis', { lessen: keuze, aantal: Number(aantal.value) })), knop('Begin opnieuw', 'knop lijn', () => { keuze = o.gratis.map((x) => x.id); aantal.value = o.aantal; teken('erbij'); }))]),
      kaart('De prijzen', maak('div', { class: 'cijfers' }, prijsvak('les', 'De koper betaalt één keer, voor één les.'), prijsvak('los', 'De koper betaalt één keer, voor een heel pakket.'), prijsvak('maand', `Per maand, tot de klant opzegt. Er ${o.abonnees === 1 ? 'loopt nu 1 abonnement' : `lopen nu ${o.abonnees} abonnementen`}.`))),
      kaart('De betaalde lessen', [bijzonder.length ? tabel('Betaalde lessen met een eigen prijs of een koper', ['Les', 'Soort', 'Voor', 'Prijs', 'Kopers', 'Actie'], bijzonder.slice(0, 50).map((x) => [link(titel(x), 'lespakket', x.id), x.soort, [x.voor, x.niveau].filter(Boolean).join(', '), `${geld(x.prijs)}${x.eigenPrijs === null ? '' : ' (eigen prijs)'}`, getal(x.kopers), link('Verander', 'lespakket', [x.id, 'toegang'], {}, { class: 'link', 'aria-label': `Verander toegang of prijs van ${x.titel}` })])) : uitleg('Geen betaalde les heeft een eigen prijs of een koper.'), betaaldUitleg()]),
      kaart('Alle prijzen', tabel('Alle prijzen', ['Soort', 'Prijs', 'Vanaf', 'Door', 'Status', 'Actie'], o.prijslijst.map((p) => [SOORT[p.soort], geld(p.bedrag), p.vanaf ? moment(p.vanaf) : 'Het begin', p.wie ?? 'Startprijs', stand(...PRIJSSTAND[p.stand]), p.stand === 'gepland' ? knop('Haal weg', 'link', () => doe('winkel-prijs-weg', { prijs: p.id })) : p.stand === 'eerder' && p.bedrag !== o.prijzen[p.soort] ? knop('Gebruik weer', 'link', () => doe('winkel-prijs', { soort: p.soort, bedrag: p.bedrag })) : null]))),
      kaart('Geschiedenis van gratis en betaald', o.wijzigingen.length ? tabel('Geschiedenis', ['Wanneer', 'Wat', 'Eerst', 'Daarna', 'Door', 'Actie'], o.wijzigingen.map((w) => [moment(w.op), w.wat, w.voor, w.na, w.wie ?? '–', knop('Zet terug', 'link', () => doe(w.herstel.soort, w.herstel.gegevens), { 'aria-label': `Zet de keuze van voor ${moment(w.op)} terug` })])) : leeg('Er is nog niets veranderd.')),
    ].filter(Boolean);
  });

  // ==================== BESTELLINGEN EN ABONNEMENTEN ====================

  const datumfilter = (ctx) => { const vakje = (naam, label) => { const v = datumveld(naam, ctx.filter[naam] ?? ''); v.addEventListener('change', () => { const f = { ...ctx.filter }; if (v.value) f[naam] = v.value; else delete f[naam]; delete f.blad; ctx.zet(f); ctx.ververs(); }); return veld(label, v); }; return maak('div', { class: 'formulier' }, rij(vakje('van', 'Van'), vakje('tot', 'Tot en met'))); };
  pagina('losse-bestellingen', { titel: 'Losse bestellingen', recht: RECHT, school: false }, (ctx) => [
    kop('Losse bestellingen', { onder: 'Lessen en pakketten die iemand één keer kocht. Abonnementen staan apart.', acties: link('Naar de abonnementen', 'abonnementen', null, {}, { class: 'knop lijn' }) }), testmelding(),
    kaart(null, maak('details', { open: Boolean(ctx.filter.van || ctx.filter.tot) }, maak('summary', {}, 'Kies een periode'), datumfilter(ctx))),
    lijst(ctx, { pad: 'winkel/bestellingen', titel: 'Losse bestellingen', school: false, zoek: 'Zoek op bestelnummer, e-mailadres of les', extra: { van: 'Vanaf', tot: 'Tot en met' },
      filters: [{ naam: 'stand', label: 'Betaling', keuzes: [['', 'Alles'], ['betaald', 'Betaald'], ['open', 'Nog niet betaald'], ['niet', 'Niet doorgegaan'], ['terug', 'Geld terug'], ['afwijking', 'Klopt niet']] }],
      kolommen: [{ naam: 'Bestelling', sorteer: 'nummer', cel: (r) => link(r.nummer, 'bestelling', r.id) }, { naam: 'E-mailadres', cel: (r) => maak('span', { class: 'breek' }, r.email) }, { naam: 'Les', cel: (r) => maak('div', {}, maak('span', { lang: 'en' }, r.titel), maak('p', {}, `Versie ${r.versie ?? '?'}`)) }, { naam: 'Bedrag', sorteer: 'bedrag', rechts: true, cel: (r) => geld(r.bedrag) }, { naam: 'Betaling', cel: (r) => stand(...r.stand) }, { naam: 'Besteld', sorteer: 'datum', cel: (r) => moment(r.gemaakt) }],
      leeg: 'Er zijn nog geen losse bestellingen.' }),
  ].filter(Boolean));

  pagina('abonnementen', { titel: 'Abonnementen', recht: RECHT, school: false }, (ctx) => [
    kop('Abonnementen', { onder: 'Docenten die elke maand betalen voor alle lessen.', acties: link('Naar de losse bestellingen', 'losse-bestellingen', null, {}, { class: 'knop lijn' }) }), testmelding(),
    lijst(ctx, { pad: 'winkel/abonnementen', titel: 'Abonnementen', school: false, zoek: 'Zoek op bestelnummer of e-mailadres', filters: [{ naam: 'stand', label: 'Status', keuzes: [['', 'Alles'], ['loopt', 'Loopt'], ['opgezegd', 'Opgezegd'], ['mislukt', 'Betaling mislukt'], ['gestopt', 'Geen toegang meer']] }],
      kolommen: [{ naam: 'Bestelling', cel: (r) => link(r.nummer, 'bestelling', r.id) }, { naam: 'E-mailadres', cel: (r) => maak('span', { class: 'breek' }, r.email) }, { naam: 'Per maand', rechts: true, cel: (r) => geld(r.bedrag) }, { naam: 'Status', cel: (r) => stand(...r.stand) }, { naam: 'Begon op', cel: (r) => dag(r.begin) }, { naam: 'Betaald tot', cel: (r) => (r.tot ? dag(r.tot) : '–') }, { naam: 'Volgende betaling', cel: (r) => (r.volgende ? dag(r.volgende) : 'Geen') }],
      leeg: 'Er zijn nog geen abonnementen.' }),
  ].filter(Boolean));

  pagina('bestelling', { titel: 'Bestelling', menu: 'losse-bestellingen', recht: RECHT, school: false }, async (ctx) => {
    const b = await haal(`winkel/bestellingen/${ctx.id}`), a = b.abonnement, maand = b.soort === 'maand';
    const terug = (p) => formVenster('Geld terugbetalen', [veld('Hoeveel gaat er terug?', invoer('bedrag', bedragVeld(p.bedrag - p.terugbetaald), { inputmode: 'decimal', required: true }), `Hoogstens ${geld(p.bedrag - p.terugbetaald)}. Betaal je alles terug, dan stopt de toegang van deze betaling.`)], 'Bekijk de gevolgen', async ({ bedrag }) => { await doe('winkel-terugbetalen', { betaling: p.ref, bedrag }); });
    const beslis = (h, keuze) => formVenster(keuze === 'ja' ? 'Herroeping toekennen' : 'Herroeping afwijzen', [veld('Bericht aan de koper', gebied('tekst', keuze === 'ja' ? 'Je herroeping is in orde. We betalen het bedrag terug.' : '', { rows: 4, maxlength: 1000, required: true }), 'De koper krijgt dit per mail. Leg rustig uit wat je doet en waarom.')], 'Bekijk de gevolgen', async ({ tekst }) => { await doe('winkel-herroeping', { herroeping: h.id, keuze, tekst }); }, { uitleg: 'Weet je niet zeker of iemand recht heeft op herroeping? Vraag het eerst na bij een deskundige.' });
    return [
      kop(b.nummer, { terug: maand ? ['Alle abonnementen', adres('abonnementen')] : ['Alle losse bestellingen', adres('losse-bestellingen')], onder: maak('span', { class: 'standrij' }, stand(...(maand && a ? a.stand : b.stand)), maak('span', {}, `${maand ? 'Maandabonnement' : 'Eén keer gekocht'}, ${geld(b.bedrag)}${maand ? ' per maand' : ''}`)), acties: [knop('Stuur een nieuwe toegangslink', 'knop', () => doe('winkel-link', { bestelling: b.id })), b.ref && knop('Vraag de betaling opnieuw na', 'knop lijn', async () => { await stuur('POST', `winkel/bestellingen/${b.id}/controleer`); meld('De betaaldienst heeft geantwoord. De gegevens zijn bijgewerkt.'); await ctx.ververs(); })] }),
      testmelding(),
      ...b.herroepingen.map((h) => kaart(h.status === 'nieuw' ? 'De koper wil de koop ongedaan maken' : 'Herroeping', [gegevens([['Nummer', h.nummer], ['Naam', h.naam || 'Niet ingevuld'], ['Gevraagd op', moment(h.gemaakt)], h.klaar && ['Afgehandeld op', moment(h.klaar)], h.uitkomst && ['Uitkomst', h.uitkomst === 'toegekend' ? 'Toegekend' : 'Afgewezen']]), h.status === 'nieuw' && [uitleg('Heb je de herroeping ontvangen? Dan heeft de koper vanzelf een ontvangstmail gekregen. Beslis binnen 14 dagen.'), maak('div', { class: 'knoppen' }, knop('Ken toe', 'knop', () => beslis(h, 'ja')), knop('Wijs af', 'knop lijn', () => beslis(h, 'nee')))]])),
      maak('div', { class: 'tegelrij' },
        kaart('De bestelling', gegevens([['Koper', maak('span', { class: 'breek' }, b.email)], ['Gekocht', maand ? 'Alle lessen, per maand' : maak('span', {}, b.les ? link(b.titel, 'lespakket', b.les) : b.titel, `, versie ${b.versie ?? '?'}`)], ['Besteld op', moment(b.gemaakt)], ['Betaald op', b.betaald ? moment(b.betaald) : 'Nog niet'], ['Betaald via', b.dienst], ['Kenmerk bij de betaaldienst', b.ref ? maak('span', { class: 'breek' }, b.ref) : 'Nog geen'], ['Toegang', b.toegang ? stand('Ja', 'goed') : stand('Nee', 'rustig')]])),
        a && kaart('Het abonnement', [gegevens([['Begon op', dag(a.begin)], ['Betaald tot', a.tot ? dag(a.tot) : 'Nog niet betaald'], ['Volgende betaling', a.volgende ? dag(a.volgende) : 'Geen'], a.opgezegd && ['Opgezegd op', moment(a.opgezegd)], a.reden && ['Reden', a.reden]]), a.stopNodig && letOp('Het opzeggen is nog niet doorgegeven aan de betaaldienst. We proberen het elk uur.'), a.status !== 'gestopt' && maak('div', { class: 'knoppen' }, a.status === 'loopt' && knop('Zeg op voor de klant', 'knop lijn', () => doe('winkel-stop', { abonnement: a.id, meteen: false })), knop('Stop meteen', 'knop lijn', () => doe('winkel-stop', { abonnement: a.id, meteen: true })))])),
      kaart('Betalingen', b.betalingen.length ? tabel('Betalingen', ['Datum', 'Bedrag', 'Status', ...(maand ? ['Voor de periode'] : []), 'Teruggegaan', 'Actie'], b.betalingen.map((p) => [moment(p.betaald ?? p.gemaakt), geld(p.bedrag), stand(...p.stand), ...(maand ? [p.van ? `${dag(p.van)} tot ${dag(p.tot)}` : '–'] : []), geld(p.terugbetaald + p.teruggeboekt), p.status === 'betaald' && !p.teruggeboekt && p.terugbetaald < p.bedrag ? knop('Betaal terug', 'link', () => terug(p), { 'aria-label': `Betaal terug, betaling van ${dag(p.betaald ?? p.gemaakt)}` }) : null])) : leeg('Er is nog geen betaling begonnen.')),
      kaart('Mails aan deze koper', b.post.length ? tabel('Mails', ['Mail', 'Status', 'Wanneer', 'Actie'], b.post.map((p) => [p.naam, maak('div', {}, stand(...p.stand), p.melding && maak('p', {}, p.melding)), moment(p.verstuurd ?? p.gemaakt), p.status === 'mislukt' ? knop('Probeer opnieuw', 'link', async () => { const uit = await stuur('POST', `winkel/post/${p.id}`); meld(uit.gelukt ? 'De mail is verstuurd.' : `Weer niet gelukt. ${uit.melding ?? ''}`); await ctx.ververs(); }) : null])) : leeg('Er zijn nog geen mails.')),
      kaart('Wat de koper heeft goedgekeurd', [gegevens([b.afspraken.akkoordOp && ['Akkoord op', moment(b.afspraken.akkoordOp)], b.afspraken.btw && ['Btw', b.afspraken.btw]].filter(Boolean)), opsomming(b.afspraken.regels ?? [])]),
      b.anders.length > 0 && kaart('Andere bestellingen van deze koper', opsomming(b.anders.map((x) => link(`${x.nummer}: ${x.soort === 'maand' ? 'maandabonnement' : x.titel}, ${dag(x.gemaakt)}`, 'bestelling', x.id)))),
    ].filter(Boolean);
  });

  // ==================== CIJFERS ====================

  pagina('winkelcijfers', { titel: 'Cijfers', recht: RECHT, school: false }, async (ctx) => {
    const { van = '', tot = '' } = ctx.filter, c = await haal('winkel/cijfers', { van, tot }), t = c.totaal;
    const kiezer = (naam, waarde) => { const v = datumveld(naam, waarde); v.addEventListener('change', () => { ctx.zet({ van: c.van, tot: c.tot, [naam]: v.value }); ctx.ververs(); }); return v; };
    const verkocht = c.lessen.filter((l) => l.verkocht);
    return [
      kop('Cijfers', { onder: `Van ${dag(c.van)} tot en met ${dag(c.tot)}.` }), testmelding(),
      kaart('Kies een periode', maak('div', { class: 'formulier' }, rij(veld('Van', kiezer('van', c.van)), veld('Tot en met', kiezer('tot', c.tot))))),
      kaart('Geld', [maak('div', { class: 'cijfers' }, cijfer('Lessen en pakketten', geld(t.losSom), tel(t.losAantal, 'betaling', 'betalingen')), cijfer('Abonnementen', geld(t.maandSom), tel(t.maandAantal, 'betaling', 'betalingen')), cijfer('Terugbetaald', geld(t.terugSom), `${tel(t.terugAantal, 'keer', 'keer')} door jou${t.bankAantal ? `. Via de bank teruggehaald: ${geld(t.bankSom)}, ${t.bankAantal} keer` : ''}.`), cijfer('Ontvangen min terug', geld(t.over), 'Kosten van de betaaldienst en btw zijn hier niet af.')), uitleg('Elke betaling heeft één nummer en telt dus één keer. Een terugbetaling telt op de dag waarop je hem deed. Dit is geen boekhouding.')]),
      kaart('Downloads en abonnementen', maak('div', { class: 'cijfers' }, cijfer('Gratis', getal(t.gratis), 'keer gedownload'), cijfer('Los gekocht', getal(t.los), 'keer gedownload'), cijfer('Met abonnement', getal(t.abonnement), 'keer gedownload'), cijfer('Nieuwe abonnementen', getal(t.nieuweAbonnees), 'in deze periode'), cijfer('Opgezegd', getal(t.opgezegd), 'in deze periode'))),
      kaart('Best verkochte lessen', verkocht.length ? tabel('Best verkochte lessen', ['Les', 'Verkocht', 'Bedrag'], verkocht.map((l) => [link(maak('span', { lang: 'en' }, l.titel), 'lespakket', l.id), getal(l.verkocht), geld(l.omzet)])) : leeg('In deze periode is er geen les los verkocht.')),
      kaart('Downloads per les', c.lessen.length ? tabel('Downloads per les', ['Les', 'Gratis', 'Los gekocht', 'Met abonnement'], [...c.lessen].sort((x, y) => (y.gratis + y.los + y.abonnement) - (x.gratis + x.los + x.abonnement)).map((l) => [link(maak('span', { lang: 'en' }, l.titel), 'lespakket', l.id), getal(l.gratis), getal(l.los), getal(l.abonnement)])) : leeg('In deze periode is er niets gedownload.')),
      kaart('Gezocht, maar niet gevonden', [uitleg('Hier zie je wat docenten zoeken en wat jij nog niet hebt. We bewaren alleen de woorden en het aantal, niet wie er zocht.'), c.missers.length ? tabel('Gezocht, maar niet gevonden', ['Gezocht op', 'Aantal keer', 'Laatst'], c.missers.map((m) => [m.woorden, getal(m.aantal), dag(m.laatst)])) : leeg('Iedereen vond iets.')]),
    ].filter(Boolean);
  });

  // ==================== HOMEPAGE EN SERVICE ====================

  const SERVICETABS = [['homepage', 'Homepage'], ['vragen', 'Veelgestelde vragen'], ['teksten', 'Teksten'], ['verkoop', 'Bedrijf en verkoop']];
  pagina('winkelservice', { titel: 'Homepage en service', recht: RECHT, school: false }, async (ctx) => {
    // Het tabblad staat hier op de plek van het nummer, want er is maar één homepage
    const tab = SERVICETABS.some(([s]) => s === ctx.id) ? ctx.id : 'homepage', w = await haal('winkel/instellingen');
    const bewaar = async (soort, g, tekst) => { const uit = await stuur('PUT', `winkel/instellingen/${soort}`, { ...g, revisie: w.revisie }); w.revisie = uit.revisie; meld(tekst); };
    const DELEN = { homepage, vragen, teksten, verkoop };
    return [kop('Homepage en service', { onder: 'Dit zien bezoekers van de docentenbibliotheek.', acties: web('Bekijk de homepage', '/') }), maak('nav', { class: 'schakel tabs', 'aria-label': 'Onderdelen' }, SERVICETABS.map(([s, n]) => maak('a', { href: adres('winkelservice', s), 'aria-current': s === tab ? 'page' : null }, n))), ...DELEN[tab](w, bewaar, ctx)].filter(Boolean);
  });

  // Een lijstje dat je op volgorde zet. Geeft het vak terug, en een functie die de volgorde vertelt.
  function volgorde(items, naamVan, { weg = false, opAnders = () => {} } = {}) {
    const vak = maak('ol', { class: 'plekkenlijst' });
    const teken = (focus) => { vak.replaceChildren(...items.map((x, i) => { const naam = naamVan(x), schuif = (d) => { [items[i], items[i + d]] = [items[i + d], items[i]]; opAnders(); teken(`${i + d}:${d}`); }; return maak('li', {}, maak('div', {}, maak('b', { lang: 'en' }, naam)), maak('div', { class: 'acties' }, knop('Omhoog', 'link', () => schuif(-1), { disabled: i === 0, 'data-f': `${i}:-1`, 'aria-label': `Zet ${naam} hoger` }), knop('Omlaag', 'link', () => schuif(1), { disabled: i === items.length - 1, 'data-f': `${i}:1`, 'aria-label': `Zet ${naam} lager` }), weg && knop('Haal weg', 'link', () => { items.splice(i, 1); opAnders(); teken('0:1'); }, { 'aria-label': `Haal ${naam} weg` }))); })); if (focus) (vak.querySelector(`[data-f="${focus}"]:not(:disabled)`) ?? vak.querySelector('button:not(:disabled)'))?.focus(); };
    teken();
    return { vak, teken };
  }

  function homepage(w, bewaar, ctx) {
    const lesNaam = Object.fromEntries(w.lessen.map((l) => [l.id, l.titel])), uitgelicht = w.uitgelicht.filter((id) => lesNaam[id]), soorten = [...new Set([...w.categorieen, ...w.vaardigheden.map((v) => v.naam)])].filter((n) => w.vaardigheden.some((v) => v.naam === n)), aantal = Object.fromEntries(w.vaardigheden.map((v) => [v.naam, v.aantal]));
    const lessen = volgorde(uitgelicht, (id) => lesNaam[id], { weg: true, opAnders: () => vulKeuze() }), rijen = volgorde(soorten, (n) => `${n} (${tel(aantal[n], 'les', 'lessen')})`), erbij = kies('erbij', [['', 'Kies een les']], ''), leegtekst = uitleg('');
    const vulKeuze = () => { erbij.replaceChildren(maak('option', { value: '' }, 'Kies een les'), ...w.lessen.filter((l) => !uitgelicht.includes(l.id)).map((l) => maak('option', { value: l.id }, l.titel))); leegtekst.textContent = uitgelicht.length ? 'Deze lessen staan op de homepage, in deze volgorde.' : 'Je hebt niets gekozen. De homepage laat dan de nieuwste lessen zien.'; };
    erbij.addEventListener('change', () => { if (erbij.value && uitgelicht.length < 12) { uitgelicht.push(erbij.value); vulKeuze(); lessen.teken(); } });
    vulKeuze();
    return [
      kaart('Lessen op de homepage', [leegtekst, lessen.vak, veld('Zet een les op de homepage', erbij)]),
      kaart('Volgorde van de vaardigheden', [uitleg('Zo staan de vaardigheden op de homepage en in de filters. Een vaardigheid zonder lessen zien bezoekers niet.'), rijen.vak]),
      kaart('Gratis lessen', maak('p', {}, 'Welke lessen gratis zijn, kies je bij ', link('Gratis en prijzen', 'gratis-lessen'), '.')),
      maak('div', { class: 'plakbalk' }, knop('Opslaan', 'knop', async () => { await bewaar('homepage', { uitgelicht, categorieen: soorten, gratisAantal: w.gratisAantal }, 'De homepage is bijgewerkt.'); await ctx.ververs(); })),
    ];
  }

  function vragen(w, bewaar) {
    const items = w.vragen.map((v) => ({ ...v })), vak = maak('div', { class: 'delenkaart' });
    let vuil = false;
    Beheer.bewaak(() => vuil && vak.isConnected);
    const teken = (focus) => {
      vak.replaceChildren(...items.map((v, i) => {
        const a = invoer(`vraag-${i}`, v.vraag, { maxlength: 200 }), b = gebied(`antwoord-${i}`, v.antwoord, { rows: 3, maxlength: 1500 }), schuif = (d) => { [items[i], items[i + d]] = [items[i + d], items[i]]; vuil = true; teken(`${i + d}:${d}`); };
        a.addEventListener('input', () => { v.vraag = a.value; vuil = true; }); b.addEventListener('input', () => { v.antwoord = b.value; vuil = true; });
        return maak('fieldset', { class: 'vraagkaart' }, maak('legend', { class: 'verborgen' }, `Vraag ${i + 1}`), maak('div', { class: 'kaartkop' }, maak('h3', {}, `Vraag ${i + 1}`), maak('div', { class: 'acties' }, knop('Omhoog', 'link', () => schuif(-1), { disabled: i === 0, 'data-f': `${i}:-1` }), knop('Omlaag', 'link', () => schuif(1), { disabled: i === items.length - 1, 'data-f': `${i}:1` }), knop('Haal weg', 'link', () => { items.splice(i, 1); vuil = true; teken('0:1'); }, { 'aria-label': `Haal vraag ${i + 1} weg` }))), veld('Vraag', a), veld('Antwoord', b));
      }), knop('Vraag toevoegen', 'knop lijn', () => { items.push({ vraag: '', antwoord: '' }); vuil = true; teken(`vraag-${items.length - 1}`); }));
      if (focus) (vak.querySelector(`[name="${focus}"], [data-f="${focus}"]:not(:disabled)`) ?? vak.querySelector('button'))?.focus();
    };
    teken();
    return [kaart('Veelgestelde vragen', [uitleg('Schrijf kort. Begin met de vraag die je het vaakst krijgt.'), vak]), maak('div', { class: 'plakbalk' }, knop('Opslaan', 'knop', async () => { await bewaar('vragen', { vragen: items }, 'De vragen staan online.'); vuil = false; }), web('Bekijk de pagina', '/vragen', 'link'))];
  }

  const keurregel = (w, sleutel, ctx) => { const k = w.keuren.find((x) => x.sleutel === sleutel); return maak('div', { class: 'keurregel' }, k.op ? stand(`Goedgekeurd op ${dag(k.op)}`, 'goed') : stand('Nog niet goedgekeurd', 'let'), knop(k.op ? 'Haal de goedkeuring weg' : 'Keur goed', 'link', () => doe('winkel-keuren', { wat: sleutel, aan: !k.op }), { 'aria-label': `${k.op ? 'Haal de goedkeuring weg' : 'Keur goed'}: ${k.naam}` })); };
  function teksten(w, bewaar, ctx) {
    const TEKST = [['over', 'Over English Hub', '/over', 6], ['gebruik', 'Gebruiksvoorwaarden', '/gebruiksvoorwaarden', 12], ['voorwaarden', 'Verkoopvoorwaarden', '/verkoopvoorwaarden', 16], ['privacy', 'Privacy', '/privacy', 12]], velden = {};
    let vuil = false;
    const delen = TEKST.map(([s, naam, pad, hoog]) => { velden[s] = gebied(s, w[s], { rows: hoog, maxlength: 12000, spellcheck: 'true' }); velden[s].addEventListener('input', () => { vuil = true; }); return kaart(naam, [s !== 'over' && w[s].includes(w.leeg) && letOp(`In deze tekst staat nog “${w.leeg}”. Vul dat eerst in.`), veld(`Tekst van de pagina “${naam}”`, velden[s], 'Laat een lege regel tussen twee stukken. Begin een regel met een streepje voor een lijst.'), s !== 'over' && keurregel(w, s, ctx), web('Bekijk de pagina', pad, 'link')]); });
    Beheer.bewaak(() => vuil && velden.over.isConnected);
    return [kaart(null, letOp('De voorwaarden en de privacytekst zijn een eerste opzet. Laat ze nakijken door iemand die dit goed kent, voordat je echt gaat verkopen.')), ...delen, maak('div', { class: 'plakbalk' }, knop('Opslaan', 'knop', async () => { await bewaar('winkelteksten', Object.fromEntries(Object.entries(velden).map(([s, v]) => [s, v.value])), 'De teksten zijn opgeslagen. Veranderde je een goedgekeurde tekst? Keur hem dan opnieuw goed.'); vuil = false; await ctx.ververs(); }))];
  }

  function verkoop(w, bewaar, ctx) {
    const c = w.contact;
    return [
      kaart('Contactgegevens', [gegevens([['E-mailadres', c.mail || 'Nog niet ingevuld'], ['Telefoon', c.telefoon || 'Nog niet ingevuld'], ['Adres', c.adres || 'Nog niet ingevuld']]), uitleg('Deze gegevens staan op de pagina Contact. Ze staan op één plek, bij de algemene instellingen.'), w.magContact && maak('div', { class: 'knoppen' }, link('Verander de contactgegevens', 'instellingen', null, {}, { class: 'knop lijn' }))]),
      kaart('Bedrijf en btw', [formulier([rij(veld('Bedrijfsnaam', invoer('naam', w.bedrijf.naam, { maxlength: 120 })), veld('KvK-nummer', invoer('kvk', w.bedrijf.kvk, { maxlength: 20 }))), rij(veld('Adres', invoer('adres', w.bedrijf.adres, { maxlength: 200 })), veld('Btw-nummer', invoer('btwnummer', w.bedrijf.btwnummer, { maxlength: 30 }))), veld('Btw-tekst bij de prijs', invoer('btw', w.btw.tekst, { maxlength: 160 }), 'Bijvoorbeeld: Inclusief 21% btw. Weet je niet welke regel voor jou geldt? Vraag het aan je boekhouder.')], 'Opslaan', async (g) => { await bewaar('bedrijf', { bedrijf: { naam: g.naam, adres: g.adres, kvk: g.kvk, btwnummer: g.btwnummer }, btw: { tekst: g.btw } }, 'De gegevens zijn opgeslagen.'); await ctx.ververs(); }), maak('h3', {}, 'Bedrijfsgegevens'), keurregel(w, 'bedrijf', ctx), maak('h3', {}, 'Btw'), keurregel(w, 'btw', ctx)]),
      kaart('De prijzen', [maak('p', {}, `Losse les: ${geld(w.prijzen.les)}. Compleet lespakket: ${geld(w.prijzen.los)}. Maandabonnement: ${geld(w.prijzen.maand)} per maand. `, link('Verander de prijzen', 'gratis-lessen')), keurregel(w, 'prijzen', ctx)]),
      kaart('Als een maandbetaling te laat komt', formulier([veld('Hoeveel dagen houdt de klant nog toegang?', getalveld('uitstelDagen', w.uitstelDagen, { min: 0, max: 14 }), 'Een automatische betaling kan een paar dagen duren. De klant houdt zolang toegang. Mislukt de betaling, dan stopt de toegang.')], 'Opslaan', async (g) => { await bewaar('verlengen', { uitstelDagen: Number(g.uitstelDagen) }, 'Dit is opgeslagen.'); await ctx.ververs(); })),
      kaart('Klaar om te verkopen?', w.nogDoen.length ? [maak('p', {}, echt() ? 'De verkoop gaat pas open als dit klaar is. De gratis lessen werken nu al.' : 'In de testomgeving kun je nu al nep-aankopen doen. Op de echte server moet dit eerst klaar zijn.'), nogDoen(w.nogDoen)] : maak('p', {}, stand('Alles is ingesteld', 'goed'))),
    ];
  }

  // ==================== DE SCHAKELAAR ====================

  const WEERGAVE = { bibliotheek: ['Docentenbibliotheek', 'Bezoekers zoeken, bekijken, downloaden en kopen lesmateriaal. Zonder account.'], vorig: ['Vorige weergave', 'De website zoals die was: Grammar, Reading, Writing, Teacher Hub en Student Hub.'] };
  pagina('openbare-weergave', { titel: 'Openbare weergave', recht: RECHT, school: false }, async () => {
    const o = await haal('winkel/weergave'), k = o.klanten, ander = o.keuze === 'bibliotheek' ? 'vorig' : 'bibliotheek';
    return [
      kop('Openbare weergave', { onder: 'Met één schakelaar kies je welke website bezoekers zien. Er wordt nooit iets verwijderd.' }),
      kaart(`Nu te zien: ${WEERGAVE[o.keuze][0]}`, [maak('p', {}, WEERGAVE[o.keuze][1]), maak('div', { class: 'knoppen' }, web('Bekijk de website', '/'), knop(ander === 'vorig' ? 'Terug naar de vorige weergave' : 'Open de docentenbibliotheek', 'knop', () => doe('winkel-weergave', { keuze: ander })))]),
      kaart('Dit blijft altijd werken', [opsomming(['Docenten en leerlingen met een account loggen in via /inloggen.html.', 'Klassen, klascodes, QR-codes, opdrachten en resultaten.', 'Grade Studio, de generators en de dashboards, voor wie is ingelogd.', 'Scholen, contracten, facturen en dit beheer.', 'De pagina “Mijn toegang” en lopende abonnementen, ook in de vorige weergave.']), k.contracten + k.klassen > 0 && letOp(`Er ${k.contracten === 1 ? 'is 1 school' : `zijn ${k.contracten} scholen`} met een lopend contract en ${tel(k.klassen, 'klas', 'klassen')}. Laat hen weten dat de homepage verandert, voordat je dit op de echte website doet.`)]),
      kaart('Wie merkt er iets van?', gegevens([['Lespakketten online', getal(o.online)], ['Kopers', getal(o.kopers)], ['Scholen met een lopend contract', getal(k.contracten)], ['Klassen', getal(k.klassen)], ['Docenten met een account', getal(k.docenten)], ['Leerlingen met een account', getal(k.leerlingen)]])),
      kaart('Eerder gewisseld', o.historie.length ? tabel('Eerder gewisseld', ['Wanneer', 'Naar', 'Door'], o.historie.map((h) => [moment(h.op), WEERGAVE[h.naar][0], h.wie ?? '–'])) : leeg('Er is nog niet gewisseld.')),
    ];
  });

  // ==================== TESTOMGEVING ====================

  // Deze pagina bestaat alleen op je eigen computer. De server weigert alles hieronder op een echte schoolserver.
  pagina('testomgeving', { titel: 'Testen zonder geld', recht: RECHT, school: false, proef: true }, async (ctx) => {
    const t = await haal('winkel/test'), dagen = Math.round(t.vooruit / 864e5), KEUS = { betaald: 'Betaald', bezig: 'De bank is nog bezig', geannuleerd: 'Geannuleerd', mislukt: 'Mislukt', verlopen: 'Verlopen', terugboeking: 'Haal terug via de bank' }, STAND = { open: ['Nog open', 'rustig'], betaald: ['Betaald', 'goed'], bezig: ['Bezig', 'bezig'], teruggeboekt: ['Teruggehaald', 'fout'], mislukt: ['Mislukt', 'fout'], geannuleerd: ['Geannuleerd', 'rustig'], verlopen: ['Verlopen', 'rustig'] };
    const klok = async (n) => { const uit = await stuur('POST', 'winkel/test/klok', { dagen: n }); meld(n ? `Het is nu ${tel(n, 'dag', 'dagen')} later. ${uit.nieuw ? `Er ${uit.nieuw === 1 ? 'is 1 maandbetaling' : `zijn ${uit.nieuw} maandbetalingen`} afgeschreven.` : 'Er is niets afgeschreven.'}` : 'De klok staat weer op vandaag.'); await ctx.ververs(); };
    return [
      kop('Testen zonder geld', { onder: 'Hier speel je de betaaldienst, de mail en de kalender na. Er gaat nooit echt geld om.' }),
      kaart('Zo test je een aankoop', maak('ol', { class: 'opsomming' }, ['Open de website en kies een betaalde les.', 'Kies “Koop deze les”. Vul een verzonnen e-mailadres in dat eindigt op .test.', 'Kies op de testbank wat er gebeurt: betaald, geannuleerd of mislukt.', 'Download de les. Open daarna de testpostbus en lees de bevestiging.'].map((x) => maak('li', {}, x))), maak('div', { class: 'knoppen' }, web('Open de website', '/', 'knop'), web(`Open de testpostbus (${t.post})`, '/proefpost'))),
      kaart('De klok', [maak('p', {}, dagen ? `De winkel denkt dat het ${dag(t.nu)} is. Dat is ${tel(dagen, 'dag', 'dagen')} later dan nu.` : `De winkel denkt dat het ${dag(t.nu)} is. Dat klopt.`), uitleg('Zo zie je wat er gebeurt als een abonnement wordt verlengd. Je hoeft geen maand te wachten.'), maak('div', { class: 'knoppen' }, knop('1 dag verder', 'knop lijn', () => klok(1)), knop('1 week verder', 'knop lijn', () => klok(7)), knop('31 dagen verder', 'knop lijn', () => klok(31)), dagen > 0 && knop('Terug naar vandaag', 'knop lijn', () => klok(0)))]),
      kaart('Abonnementen bij de testbank', t.abonnementen.length ? [uitleg('Kies wat er gebeurt bij de volgende maandbetaling. Zet daarna de klok 31 dagen verder.'), tabel('Abonnementen', ['Bestelling', 'Bedrag', 'Volgende betaling', 'De volgende keer'], t.abonnementen.map((a) => { const v = kies(`scenario-${a.ref}`, [['goed', 'Gaat goed'], ['mislukt', 'Mislukt'], ['bezig', 'De bank blijft bezig']], a.scenario, { 'aria-label': `Volgende betaling van ${a.nummer}` }); v.addEventListener('change', () => stuur('POST', 'winkel/test/scenario', { ref: a.ref, scenario: v.value }).then(() => meld('Onthouden voor de volgende betaling.'), Beheer.toonFout)); return [a.nummer ?? '–', geld(a.bedrag), a.status === 'loopt' && a.volgende ? dag(a.volgende) : 'Gestopt', a.status === 'loopt' ? v : '–']; }))] : leeg('Er zijn nog geen abonnementen.')),
      kaart('Betalingen bij de testbank', t.betalingen.length ? tabel('Betalingen', ['Wat', 'Bedrag', 'Status', 'Verander naar'], t.betalingen.map((b) => [maak('div', {}, b.wat, maak('p', {}, moment(b.gemaakt))), geld(b.bedrag), stand(...(STAND[b.status] ?? [b.status, 'rustig'])), b.kan.length ? maak('div', { class: 'acties' }, b.kan.map((k) => knop(KEUS[k], 'link', async () => { await stuur('POST', 'winkel/test/betaling', { ref: b.ref, keuze: k }); meld('De testbank heeft het doorgegeven.'); await ctx.ververs(); }))) : '–'])) : leeg('Er zijn nog geen betalingen.')),
      kaart('De mail', [maak('p', {}, t.storing ? stand('Kapot', 'fout') : stand('Werkt', 'goed'), t.storing ? ' Mails blijven nu liggen. Kijk bij het overzicht wat je dan ziet.' : ' Mails gaan naar de testpostbus. Niemand anders krijgt ze.'), maak('div', { class: 'knoppen' }, knop(t.storing ? 'Maak de mail weer heel' : 'Doe alsof de mail kapot is', 'knop lijn', async () => { await stuur('POST', 'winkel/test/storing', { aan: !t.storing }); meld(t.storing ? 'De mail werkt weer. Wat bleef liggen, is verstuurd.' : 'De mail doet het nu niet.'); await ctx.ververs(); }))]),
    ];
  });
})();
