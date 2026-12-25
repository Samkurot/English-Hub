'use strict';

// Beheer: facturen, betalingen en het financiële overzicht.
// Er is geen facturatieprogramma en geen betaalprovider gekoppeld. Je registreert dus zelf wat er buiten English Hub gebeurt.

(() => {
  const { maak, icoon, knop, haal, stuur, mag, pagina, adres, adresVan, ga, link, kop, kaart, gegevens, stand, leeg, uitleg, letOp, tabel, veld, invoer, gebied, datumveld, kies, rij, formVenster, doe, meld, lijst, lijsten, geld, dag, moment, plusDagen, bedragVeld, getal, hoofdletter } = Beheer;

  const FACTUUR = { open: ['Open', 'bezig'], 'deels betaald': ['Deels betaald', 'bezig'], 'te laat': ['Te laat', 'let'], betaald: ['Betaald', 'goed'], geannuleerd: ['Geannuleerd', 'rustig'] };
  lijsten.FACTUUR = new Proxy(FACTUUR, { get: (doel, naam) => doel[naam] ?? [String(naam), 'rustig'] });

  pagina('facturen', { titel: 'Facturen', recht: ['financien'], jaar: true }, (ctx) => [
    kop('Facturen', { onder: 'Er is geen facturatieprogramma gekoppeld. Je registreert hier facturen die je zelf hebt gemaakt.' }),
    lijst(ctx, { pad: 'facturen', titel: 'Facturen', jaar: 'van', zoek: 'Zoek op factuurnummer, contract of school', uitvoer: 'facturen', extra: { van: 'Vanaf', tot: 'Tot en met' }, som: (n) => `samen ${geld(n)}${ctx.filter.stand === 'openstaand' || ctx.filter.stand === 'telaat' ? ' nog open' : ' zonder btw'}`,
      filters: [{ naam: 'stand', label: 'Status', keuzes: [['', 'Alle facturen'], ['openstaand', 'Nog niet helemaal betaald'], ['telaat', 'Te laat'], ['betaald', 'Betaald'], ['geldig', 'Alles behalve geannuleerd'], ['geannuleerd', 'Geannuleerd']] }],
      kolommen: [{ naam: 'Factuurnummer', sorteer: 'nummer', cel: (f) => link(f.nummer, 'factuur', f.id) }, { naam: 'School', sorteer: 'school', cel: (f) => f.school }, { naam: 'Contract', cel: (f) => link(f.contract, 'contract', f.contractId) }, { naam: 'Vervaldatum', sorteer: 'verval', cel: (f) => dag(f.verval) }, { naam: 'Bedrag zonder btw', sorteer: 'bedrag', rechts: true, cel: (f) => geld(f.bedrag) }, { naam: 'Betaald', rechts: true, cel: (f) => geld(f.betaald) }, { naam: 'Nog open', rechts: true, cel: (f) => geld(f.open) }, { naam: 'Status', cel: (f) => stand(...lijsten.FACTUUR[f.stand]) }],
      leeg: 'Er zijn nog geen facturen geregistreerd.', leegActie: maak('p', {}, 'Open een ', link('contract', 'contracten'), ' en kies “Factuur registreren”.') }),
  ]);
  lijsten.nieuweFactuur = (c) => {
    const vandaag = Beheer.info.vandaag, al = (c.facturen ?? []).filter((f) => f.stand !== 'geannuleerd').reduce((som, f) => som + f.bedrag, 0);
    formVenster('Factuur registreren', [veld('Factuurnummer', invoer('nummer', '', { required: true, maxlength: 60 }), 'Het nummer uit je eigen boekhouding.'), veld('Bedrag zonder btw', invoer('bedrag', bedragVeld(Math.max(0, c.waarde - al)), { required: true, inputmode: 'decimal' }), al ? `Er staat al voor ${geld(al)} aan facturen bij dit contract.` : null), rij(veld('Factuurdatum', datumveld('datum', vandaag, { required: true })), veld('Vervaldatum', datumveld('verval', plusDagen(vandaag, 30), { required: true }))), veld('Opmerking', gebied('opmerking', '', { rows: 2, maxlength: 300 }))],
      'Registreer de factuur', async (g, { nummer }) => { const { id } = await stuur('POST', 'facturen', { ...g, contract: c.id }, nummer); meld('De factuur is geregistreerd. Er is niets verstuurd.'); ga('factuur', id); }, { uitleg: 'Dit verstuurt niets. De betaalstatus verandert pas als je een betaling registreert.' });
  };

  pagina('factuur', { titel: 'Factuur', menu: 'facturen', recht: ['financien'] }, async (ctx) => {
    const f = await haal(`facturen/${ctx.id}`), geldig = f.stand !== 'geannuleerd';
    const betaal = () => formVenster('Betaling registreren', [rij(veld('Bedrag', invoer('bedrag', bedragVeld(f.open), { required: true, inputmode: 'decimal' })), veld('Betaald op', datumveld('op', Beheer.info.vandaag, { required: true, max: Beheer.info.vandaag }))), veld('Kenmerk', invoer('kenmerk', '', { required: true, maxlength: 100 }), 'Bijvoorbeeld het nummer op je bankafschrift. Hetzelfde kenmerk kan maar één keer.')], 'Registreer de betaling', async (g, { nummer }) => { await stuur('POST', `facturen/${f.id}/betaling`, g, nummer); meld('De betaling is geregistreerd.'); ctx.ververs(); });
    const corrigeer = (b) => formVenster('Betaling corrigeren', [veld('Wat was het goede bedrag?', invoer('bedrag', '0,00', { required: true, inputmode: 'decimal' }), 'Was er helemaal geen betaling? Vul dan 0 in.')], 'Bekijk de gevolgen', async ({ bedrag }) => { await doe('betaling-corrigeren', { betaling: b.id, bedrag }); });
    return [
      kop(`Factuur ${f.nummer}`, { terug: ['Alle facturen', adres('facturen')], onder: [maak('a', { href: `#school/${f.schoolId}` }, f.school), ' · contract ', link(f.contract, 'contract', f.contractId)], acties: geldig && [f.open > 0 && knop('Betaling registreren', 'knop', betaal), knop('Factuur annuleren', 'knop lijn', () => doe('factuur-annuleren', { factuur: f.id }))] }),
      kaart('Bedragen', [gegevens([['Status', stand(...lijsten.FACTUUR[f.stand])], ['Bedrag zonder btw', geld(f.bedrag)], ['Btw', f.btw === null ? 'Nog niet ingesteld' : geld(f.btw)], [f.btw === null ? 'Totaal zonder btw' : 'Totaal met btw', geld(f.totaal)], ['Betaald', geld(f.betaald)], ['Nog open', geld(f.open)], ['Factuurdatum', dag(f.datum)], ['Vervaldatum', dag(f.verval)], ['Opmerking', f.opmerking]]),
        f.btw === null && uitleg('Er is nog geen btw bevestigd. Dat doe je bij Instellingen, samen met je boekhouder.')]),
      kaart('Betalingen', [f.betalingen.length ? tabel('Betalingen', ['Datum', 'Bedrag', 'Kenmerk', 'Hoe geregistreerd', 'Door', 'Actie'], f.betalingen.map((b) => [dag(b.op), geld(b.bedrag), [b.kenmerk, b.reden && ` (${b.reden})`].filter(Boolean).join(''), b.corrigeert ? 'Correctie met de hand' : b.bron === 'handmatig' ? 'Met de hand' : `Bevestigd door ${b.bron}`, b.door, !b.corrigeert && b.stand > 0 && geldig ? knop('Corrigeer', 'link', () => corrigeer(b), { 'aria-label': `Corrigeer de betaling van ${geld(b.bedrag)}` }) : '–'])) : leeg('Er is nog geen betaling geregistreerd.'), uitleg(f.provider.uitleg)]),
    ];
  });

  pagina('betalingen', { titel: 'Betalingen', recht: ['financien'], jaar: true }, (ctx) => [
    kop('Betalingen', { onder: 'Alle betalingen en correcties. Een correctie is een eigen regel, dus je ziet altijd wat er is veranderd.' }),
    lijst(ctx, { pad: 'betalingen', titel: 'Betalingen', jaar: 'van', zoek: 'Zoek op kenmerk, factuur of school', uitvoer: 'betalingen', extra: { van: 'Vanaf', tot: 'Tot en met' }, som: (n) => `samen ${geld(n)} ontvangen`,
      kolommen: [{ naam: 'Datum', sorteer: 'op', cel: (b) => dag(b.op) }, { naam: 'School', sorteer: 'school', cel: (b) => b.school }, { naam: 'Factuur', cel: (b) => link(b.factuur, 'factuur', b.factuurId) }, { naam: 'Kenmerk', cel: (b) => b.kenmerk }, { naam: 'Hoe geregistreerd', cel: (b) => (b.corrigeert ? `Correctie: ${b.reden}` : b.bron === 'handmatig' ? 'Met de hand' : `Bevestigd door ${b.bron}`) }, { naam: 'Bedrag', sorteer: 'bedrag', rechts: true, cel: (b) => geld(b.bedrag) }],
      leeg: 'Er zijn nog geen betalingen geregistreerd.' }),
  ]);

  pagina('financieel', { titel: 'Financieel overzicht', recht: ['financien'], jaar: true }, async (ctx) => {
    const o = await haal('financieel', { school: ctx.filter.school, periode: ctx.filter.periode ?? (ctx.filter.schooljaar ? `schooljaar:${ctx.filter.schooljaar}` : undefined) });
    const periode = kies('periode', o.keuzes, o.periode.sleutel);
    periode.addEventListener('change', () => ga('financieel', null, { schooljaar: '', periode: periode.value }));
    return [
      kop('Financieel overzicht', { onder: `Dit gaat over ${o.periode.naam}: ${dag(o.periode.van)} tot en met ${dag(o.periode.tot)}.` }),
      kaart(null, [veld('Periode', periode, 'Een schooljaar loopt van augustus tot en met juli. Een kalenderjaar loopt van januari tot en met december.')]),
      kaart('Vijf aparte bedragen', [letOp('Tel deze bedragen niet bij elkaar op. Eén afspraak kan in elke regel staan: eerst als offerte, dan als contract, dan als factuur en dan als betaling.'),
        tabel('Bedragen per fase', ['Fase', 'Wat telt mee', 'Aantal', 'Bedrag', 'Btw'], o.regels.map((r) => [maak('a', { href: adres(r.naar.pagina, null, { schooljaar: '', ...r.naar.filter }) }, r.naam), r.uitleg, r.aantal, geld(r.bedrag), hoofdletter(r.bedragen)])),
        uitleg('Klik op een fase. Dan zie je precies de regels waar het bedrag uit komt. Die lijst kun je ook exporteren.'), !o.btw.bevestigd && uitleg('Er is nog geen btw bevestigd. Daarom zie je alleen bedragen zonder btw.')]),
    ];
  });
})();
