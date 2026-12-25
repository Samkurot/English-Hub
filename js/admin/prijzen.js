'use strict';

// Beheer: de prijslijsten. Eén prijslijst geldt nu. Een nieuwe begint als concept, en gaat pas in op de dag die je kiest.
// De prijspagina, de rekenhulp, de offertes en de toegang gebruiken allemaal dezelfde gegevens.

(() => {
  const { maak, knop, haal, stuur, mag, pagina, adres, ga, link, kop, kaart, gegevens, stand, uitleg, letOp, tabel, veld, invoer, gebied, datumveld, getalveld, vinken, rij, formulier, formVenster, doe, meld, geld, dag, bedragVeld, plusDagen, getal } = Beheer;
  const STAND = { geldig: ['Geldt nu', 'goed'], ingepland: ['Ingepland', 'bezig'], concept: ['Concept', 'rustig'], verlopen: ['Gold eerder', 'rustig'], ingetrokken: ['Ingetrokken', 'rustig'] };
  const wat = (s) => STAND[s] ?? [s, 'rustig'];

  // Twee prijslijsten naast elkaar: prijs, minimum, functies en drie voorbeelden
  function naastElkaar(functies, oud, nieuw) {
    const naam = (s) => functies.find((f) => f.sleutel === s)?.naam ?? s, zelfde = (a, b) => (a === b ? 'Blijft gelijk' : `${a} wordt ${b}`);
    return [
      tabel('Voorwaarden', ['Pakket', 'Prijs per plaats', 'Minimum', 'Functies'], nieuw.pakketten.map((p) => { const o = oud.pakketten.find((x) => x.sleutel === p.sleutel), erbij = p.functies.filter((f) => !o.functies.includes(f)), weg = o.functies.filter((f) => !p.functies.includes(f)); return [p.naam === o.naam ? p.naam : `${o.naam} wordt ${p.naam}`, zelfde(geld(o.prijs), geld(p.prijs)), zelfde(getal(o.minimum), getal(p.minimum)), [erbij.length && `Erbij: ${erbij.map(naam).join(', ')}. `, weg.length && `Vervalt: ${weg.map(naam).join(', ')}.`].filter(Boolean).join('') || 'Blijven gelijk']; })),
      maak('h3', {}, 'Wat kost een nieuwe offerte dan?'),
      tabel('Voorbeeldoffertes', ['Pakket', 'Leerlingen', 'Nu', 'Straks', 'Verschil'], nieuw.voorbeelden.flatMap((v) => v.bedragen.map((b, i) => { const o = oud.voorbeelden.find((x) => x.sleutel === v.sleutel).bedragen[i], d = b.bedrag - o.bedrag; return [v.naam, getal(b.gevraagd), geld(o.bedrag), geld(b.bedrag), d ? `${d > 0 ? '+' : '−'} ${geld(Math.abs(d))}` : 'Gelijk']; }))),
      uitleg('Alle bedragen zijn per schooljaar en exclusief btw.'),
    ];
  }

  pagina('prijzen', { titel: 'Prijzen en pakketten', recht: ['prijzen'], school: false }, async (ctx) => {
    const { functies, lijsten } = await haal('prijzen'), nu = lijsten.find((l) => l.stand === 'geldig'), rest = lijsten.filter((l) => l !== nu);
    const nieuw = () => formVenster('Prijswijziging voorbereiden', [veld('Naam', invoer('naam', '', { required: true, maxlength: 80, placeholder: 'Bijvoorbeeld: Prijzen 2027-2028' })), veld('Gaat in op', datumveld('ingang', Beheer.info.schooljaren.map((j) => j.start).find((d) => d > Beheer.info.vandaag) ?? plusDagen(Beheer.info.vandaag, 30), { required: true, min: Beheer.info.vandaag }))], 'Maak een concept', async (g, { nummer }) => { const { id } = await stuur('POST', 'prijzen', g, nummer); ga('prijslijst', id); }, { uitleg: 'We beginnen met een kopie van de prijzen van nu. Daarna pas je aan wat je wilt.' });
    return [
      kop('Prijzen en pakketten', { onder: 'Bedragen per leerlingplaats per schooljaar, exclusief btw.', acties: knop('Prijswijziging voorbereiden', 'knop', nieuw) }),
      kaart(`Geldt nu: ${nu.naam}`, [uitleg(`Sinds ${dag(nu.ingang)}. Dit staat ook op de prijspagina van de schoolserver.`), maak('div', { class: 'pakketrij' }, nu.pakketten.map((p) => maak('div', { class: 'pakketvak' }, maak('h3', {}, p.naam), maak('p', { class: 'som' }, maak('b', {}, geld(p.prijs)), ' per plaats'), maak('p', {}, p.uitleg), maak('p', {}, `Minimum: ${getal(p.minimum)} plaatsen`), maak('details', {}, maak('summary', {}, `${p.functies.length} functies`), maak('ul', { class: 'opsomming' }, p.functies.map((s) => { const f = functies.find((x) => x.sleutel === s); return maak('li', {}, f?.naam ?? s, f?.nog && ' (komt later)'); })))))),
        maak('h3', {}, 'Voorbeeldoffertes'), tabel('Voorbeeldoffertes', ['Pakket', ...nu.voorbeelden[0].bedragen.map((b) => `${getal(b.gevraagd)} leerlingen`)], nu.voorbeelden.map((v) => [v.naam, ...v.bedragen.map((b) => geld(b.bedrag))]))]),
      kaart('Andere prijslijsten', rest.length ? tabel('Prijslijsten', ['Naam', 'Gaat in op', 'Stand'], rest.map((l) => [link(l.naam, 'prijslijst', l.id), dag(l.ingang), stand(...wat(l.stand))])) : uitleg('Er staat geen prijswijziging klaar.')),
      kaart('Wat verandert er niet?', maak('ul', { class: 'opsomming' }, ['Offertes die je al hebt gemaakt.', 'Contracten die al lopen, met hun prijs en hun pakket.', 'Facturen en betalingen.', 'Gratis accounts. Die blijven een apart aanbod.'].map((x) => maak('li', {}, x)))),
    ];
  });

  pagina('prijslijst', { titel: 'Prijslijst', menu: 'prijzen', recht: ['prijzen'], school: false }, async (ctx) => {
    const { functies, lijsten } = await haal('prijzen'), l = lijsten.find((x) => x.id === ctx.id), nu = lijsten.find((x) => x.stand === 'geldig');
    if (!l) throw new Beheer.ServerFout(404, {});
    const concept = l.stand === 'concept', keuzes = functies.map((f) => [f.sleutel, `${f.naam}${f.nog ? ' (komt later)' : ''}`]);
    const bewaar = async (g, lijst) => { await stuur('PUT', `prijzen/${l.id}`, { naam: g.naam, ingang: g.ingang, reden: g.reden, revisie: l.revisie, pakketten: l.pakketten.map((p) => ({ sleutel: p.sleutel, naam: g[`naam-${p.sleutel}`], uitleg: g[`uitleg-${p.sleutel}`], prijs: g[`prijs-${p.sleutel}`], minimum: g[`minimum-${p.sleutel}`], functies: lijst(`functies-${p.sleutel}`) })) }); };
    return [
      kop(l.naam, { terug: ['Prijzen en pakketten', adres('prijzen')], onder: concept ? 'Dit is een concept. Niemand ziet dit nog.' : `Gaat in op ${dag(l.ingang)}.`, acties: stand(...wat(l.stand)) }),
      concept && kaart('Aanpassen', formulier([
        rij(veld('Naam', invoer('naam', l.naam, { required: true, maxlength: 80 })), veld('Gaat in op', datumveld('ingang', l.ingang, { required: true }), 'Tot die dag blijft de prijspagina zoals hij is.')),
        veld('Reden van de wijziging', invoer('reden', l.reden, { maxlength: 300 })),
        maak('div', { class: 'pakketrij' }, l.pakketten.map((p) => maak('fieldset', { class: 'pakketvak groepje' }, maak('legend', {}, p.naam), veld('Naam van het pakket', invoer(`naam-${p.sleutel}`, p.naam, { required: true, maxlength: 40 })), veld('Prijs per plaats', invoer(`prijs-${p.sleutel}`, bedragVeld(p.prijs), { required: true, inputmode: 'decimal' }), 'In euro, zonder btw.'), veld('Minimumafname', getalveld(`minimum-${p.sleutel}`, p.minimum, { min: 1, required: true })), veld('Uitleg op de prijspagina', gebied(`uitleg-${p.sleutel}`, p.uitleg, { rows: 4, maxlength: 400 })), maak('details', {}, maak('summary', {}, `Functies (${p.functies.length})`), vinken(`functies-${p.sleutel}`, 'Dit zit in het pakket', keuzes, p.functies))))),
      ], 'Bewaar het concept en vergelijk', async (g, { lijst }) => { await bewaar(g, lijst); meld('Het concept is opgeslagen.'); await ctx.ververs(); }, { vuilBewaken: true })),
      l !== nu && kaart('Oud en nieuw naast elkaar', naastElkaar(functies, nu, l)),
      l.stand !== 'geldig' && ['concept', 'ingepland'].includes(l.stand) && kaart(concept ? 'Inplannen' : 'Ingepland', [maak('p', {}, concept ? 'Klopt alles? Leg de prijslijst dan vast. Je ziet eerst nog wat er gebeurt.' : `Deze prijslijst gaat vanzelf in op ${dag(l.ingang)}.`), maak('div', { class: 'knoppen' }, concept && knop('Leg de prijslijst vast', 'knop', () => doe('prijslijst-vastleggen', { prijslijst: l.id })), knop(concept ? 'Gooi het concept weg' : 'Trek de prijslijst in', 'knop lijn', () => doe('prijslijst-intrekken', { prijslijst: l.id }, { klaar: () => ga('prijzen') })))]),
      l.stand === 'geldig' && letOp('Deze prijslijst geldt nu. Wil je iets veranderen? Bereid dan een prijswijziging voor.'),
    ];
  });
})();
