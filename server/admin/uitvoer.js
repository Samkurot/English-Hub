'use strict';

// Beheer: een lijst exporteren als CSV-bestand voor Excel.
//
//   - Je krijgt precies de lijst die je op het scherm ziet, met dezelfde filters.
//   - De link werkt tien minuten, en alleen voor degene die hem heeft gemaakt.
//   - Bij het downloaden kijkt de server opnieuw of je dit nog mag. Is je recht intussen weg? Dan krijg je niets.
//   - Een cel die Excel als formule zou uitvoeren, wordt gewone tekst.

const { rij, doe } = require('../database');
const { nieuwId, nu, nietGevonden } = require('../hulp');
const { mis, maakCsv, vandaag, dagVan, tel } = require('./basis');
const { heeft, grens } = require('./rechten');
const { voegToe } = require('./handelingen');
const { leg } = require('./logboek');

const euro = (cent) => (cent === null || cent === undefined ? '' : (cent / 100).toFixed(2).replace('.', ','));
const dagje = (tijd) => (tijd ? dagVan(tijd) : '');
const lui = (bestand, functie) => (ik, filter) => require(bestand)[functie](ik, filter);
// kop, waarde. "breed" vraagt om de code uit je app als er geen school is gekozen.
const SOORTEN = {
  scholen: { naam: 'Scholen', recht: ['scholen', 'gebruikers', 'schoolzicht', 'licenties', 'financien'], lijst: lui('./scholen', 'lijst'), kolommen: [['Naam', (r) => r.naam], ['Plaats', (r) => r.plaats], ['Schooltype', (r) => r.soort], ['Bestuur', (r) => r.bestuur], ['Stand', (r) => r.stand], ['Pakket', (r) => r.pakket], ['Plaatsen', (r) => r.plaatsen?.totaal], ['Bezet', (r) => r.plaatsen?.bezet], ['Loopt tot', (r) => r.eind]] },
  gebruikers: { naam: 'Gebruikers', recht: ['gebruikers'], breed: true, persoonlijk: true, lijst: lui('./gebruikers', 'lijst'), kolommen: [['Gebruikers-ID', (r) => r.id], ['Naam', (r) => r.naam], ['Gebruikersnaam', (r) => r.gebruikersnaam], ['Rol', (r) => (r.beheerder ? 'schoolbeheerder' : r.rol)], ['Stand', (r) => r.stand], ['School', (r) => r.school], ['Vestiging', (r) => r.vestiging], ['Laatst ingelogd', (r) => dagje(r.gezien)]] },
  klassen: { naam: 'Klassen', recht: ['gebruikers'], lijst: lui('./gebruikers', 'klassen'), kolommen: [['Klas', (r) => r.naam], ['Schooljaar', (r) => r.schooljaar], ['School', (r) => r.school], ['Vestiging', (r) => r.vestiging], ['Leerlingen', (r) => r.leerlingen], ['Docenten', (r) => r.docenten]] },
  aanvragen: { naam: 'Aanvragen', recht: ['financien', 'licenties'], lijst: lui('./verkoop', 'aanvragen'), kolommen: [['Nummer', (r) => r.nummer], ['Soort', (r) => r.soort], ['School', (r) => r.schoolNaam], ['Plaats', (r) => r.plaats], ['Contactpersoon', (r) => r.contact], ['Leerlingen', (r) => r.leerlingen], ['Pakket', (r) => r.pakket], ['Status', (r) => r.status], ['Volgende actie', (r) => r.actie], ['Vervolg op', (r) => r.vervolg]] },
  offertes: { naam: 'Offertes', recht: ['financien'], lijst: lui('./verkoop', 'offertes'), kolommen: [['Nummer', (r) => r.nummer], ['Versie', (r) => r.versie], ['School', (r) => r.school], ['Pakket', (r) => r.pakket], ['Plaatsen', (r) => r.plaatsen], ['Bedrag exclusief btw', (r) => euro(r.bedrag)], ['Geldig tot en met', (r) => r.geldig], ['Status', (r) => r.stand]] },
  contracten: { naam: 'Contracten en pilots', recht: ['licenties', 'financien', 'schoolzicht'], lijst: lui('./verkoop', 'contracten'), kolommen: [['Nummer', (r) => r.nummer], ['Soort', (r) => r.soort], ['School', (r) => r.school], ['Vestiging', (r) => r.vestiging], ['Pakket', (r) => r.pakket], ['Plaatsen', (r) => r.plaatsen], ['Bezet', (r) => r.bezet], ['Begin', (r) => r.start], ['Einde', (r) => r.eind], ['Status', (r) => r.stand], ['Bedrag exclusief btw', (r) => euro(r.bedrag)]] },
  facturen: { naam: 'Facturen', recht: ['financien'], lijst: lui('./geld', 'facturen'), kolommen: [['Nummer', (r) => r.nummer], ['School', (r) => r.school], ['Contract', (r) => r.contract], ['Bedrag exclusief btw', (r) => euro(r.bedrag)], ['Btw', (r) => (r.btw === null ? 'niet ingesteld' : euro(r.btw))], ['Totaal', (r) => euro(r.totaal)], ['Betaald', (r) => euro(r.betaald)], ['Open', (r) => euro(r.open)], ['Factuurdatum', (r) => r.datum], ['Vervaldatum', (r) => r.verval], ['Status', (r) => r.stand]] },
  betalingen: { naam: 'Betalingen', recht: ['financien'], lijst: lui('./geld', 'betalingen'), kolommen: [['Datum', (r) => r.op], ['Factuur', (r) => r.factuur], ['School', (r) => r.school], ['Bedrag', (r) => euro(r.bedrag)], ['Bron', (r) => r.bron], ['Kenmerk', (r) => r.kenmerk], ['Correctie', (r) => (r.corrigeert ? 'ja' : '')], ['Reden', (r) => r.reden]] },
  gebruik: { naam: 'Gebruik per school', recht: ['rapporten'], lijst: lui('./rapporten', 'perSchool'), kolommen: [['School', (r) => r.naam], ['Plaats', (r) => r.plaats], ['Actieve docenten', (r) => r.docenten], ['Actieve leerlingen', (r) => r.leerlingen], ['Ingelogd', (r) => r.inlog], ['Klaargezette lessen', (r) => r.klaargezet], ['Inzendingen', (r) => r.inzendingen], ['Wacht op nakijken', (r) => r.wacht], ['Ingekochte plaatsen', (r) => r.ingekocht], ['Bezette plaatsen', (r) => r.bezet]] },
  verbruik: { naam: 'Verbruik van generators en AI', recht: ['generators', 'rapporten'], lijst: lui('./generators', 'verbruik'), kolommen: [['School', (r) => r.school], ['Functie', (r) => r.naam], ['Soort', (r) => (r.ai ? 'AI' : 'generator')], ['Gelukt', (r) => r.gelukt], ['Dubbel', (r) => r.dubbel], ['Ongeldig', (r) => r.ongeldig], ['Mislukt', (r) => r.mislukt], ['Kosten', (r) => (r.kosten === null ? 'Geen kostengegevens' : euro(r.kosten))]] },
  logboek: { naam: 'Logboek', recht: ['logboek'], breed: true, persoonlijk: true, lijst: (ik, filter) => require('./logboek').lijst(grens(ik, 'logboek'), filter), kolommen: [['Nummer', (r) => r.nr], ['Tijdstip', (r) => new Date(r.op).toISOString()], ['Wie', (r) => r.wie], ['School', (r) => r.school], ['Handeling', (r) => r.handeling], ['Soort', (r) => r.soort], ['Object', (r) => r.object], ['Reden', (r) => r.reden], ['Resultaat', (r) => r.resultaat], ['Voor', (r) => r.voor && JSON.stringify(r.voor)], ['Na', (r) => r.na && JSON.stringify(r.na)]] },
};
const FILTERS = ['school', 'vestiging', 'zoek', 'sorteer', 'stand', 'status', 'soort', 'rol', 'klas', 'pakket', 'schooljaar', 'aflopend', 'weinig', 'van', 'tot', 'vanaf', 'periode', 'schooltype', 'vaardigheid', 'niveau', 'resultaat', 'bestuur'];
const filterUit = (f) => Object.fromEntries(FILTERS.filter((k) => typeof f?.[k] === 'string' && f[k]).map((k) => [k, f[k].slice(0, 80)]));
function haal(ik, soort, filter) {
  const s = Object.hasOwn(SOORTEN, soort ?? '') ? SOORTEN[soort] : null;
  if (!s || !s.recht.some((r) => heeft(ik, r))) throw nietGevonden();
  return { s, lijst: s.lijst(ik, { ...filter, alles: true }) };
}
voegToe({
  'export-maken': {
    reden: false,
    kijk(ik, { soort, filter }) {
      const f = filterUit(filter), { s, lijst } = haal(ik, soort, f), breed = Boolean(s.breed && !f.school && lijst.totaal > 50);
      return { titel: `${s.naam} exporteren`, knop: `Exporteer ${tel(lijst.totaal, 'regel', 'regels')}`, opnieuw: breed, reden: Boolean(s.persoonlijk), object: { soort: 'export', id: null, naam: s.naam }, gevolgen: ['Je krijgt een CSV-bestand dat je in Excel kunt openen.', Object.keys(f).length ? `Met deze filters: ${Object.entries(f).map(([k, w]) => `${k}${k === 'school' || k === 'klas' ? '' : ` = ${w}`}`).join(', ')}.` : 'Zonder filter: alles wat jij mag zien.', `Kolommen: ${s.kolommen.map(([k]) => k).join(', ')}.`, ...(s.persoonlijk ? ['Er staan persoonsgegevens in. Bewaar het bestand veilig en gooi het daarna weg.'] : []), 'De link werkt tien minuten, en alleen voor jou.'], aantallen: [['Regels', lijst.totaal]], herstel: 'Niet nodig. Er verandert niets in English Hub.', kan: lijst.totaal > 0, waarom: 'Deze lijst is leeg.' };
    },
    doe(ik, { soort, filter }) { const id = nieuwId(), f = filterUit(filter); doe('INSERT INTO downloads (id, wie, soort, vraag, verloopt) VALUES (?, ?, ?, ?, ?)', id, ik.id, soort, JSON.stringify(f), nu() + 600000); return { na: { soort, filter: Object.keys(f).join(', ') }, uit: { ok: true, download: id } }; },
  },
});
function download(ik, id) {
  const d = rij('SELECT * FROM downloads WHERE id = ? AND wie = ?', String(id ?? ''), ik.id);
  if (!d) throw nietGevonden();
  if (d.verloopt < nu()) throw mis('Deze download is verlopen. Maak de export opnieuw.');
  const vraag = JSON.parse(d.vraag);
  if (d.soort === 'persoon') { const inhoud = require('./privacy').exportPersoon(ik, vraag); leg(ik, { handeling: 'export gedownload', soort: 'export', id: vraag.gebruiker }); return { bestand: { naam: `gegevens-${vandaag()}.json`, soort: 'application/json; charset=utf-8', inhoud: Buffer.from(JSON.stringify(inhoud, null, 2)) } }; }
  const { s, lijst } = haal(ik, d.soort, vraag);
  leg(ik, { handeling: 'export gedownload', soort: 'export', na: { lijst: s.naam, regels: lijst.rijen.length } });
  return { bestand: { naam: `english-hub-${d.soort}-${vandaag()}.csv`, soort: 'text/csv; charset=utf-8', inhoud: Buffer.from(maakCsv(s.kolommen.map(([k]) => k), lijst.rijen.map((r) => s.kolommen.map(([, w]) => w(r))))) } };
}

module.exports = { SOORTEN, download };
