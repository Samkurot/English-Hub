'use strict';

// Tests voor het Admin Dashboard: de eerste eigenaar, rollen, rechten, het logboek en rechtstreekse links (deel F van het schoolvoorbeeld).

const { start } = require('./admin-omgeving');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let herstelcodes;
let hub, a, b, eigenaar, robin, kim, beheerder, redacteur, geld, support, leerlingB, D, T;
const ADRES = (url) => new URL(url.replace('otpauth://', 'https://'));

before(async () => {
  hub = await start();
  D = require('../database'); T = require('../admin/tweestap');
  a = await hub.maakSchool('School A (verzonnen)'); b = await hub.maakSchool('School B (verzonnen)');
  robin = hub.metBeheer(await hub.maakMens('robin', 'docent', a));
  kim = await hub.maakSchoolbeheerder('kim', b);
  leerlingB = await hub.maakMens('milo', 'leerling', b);
});
after(() => hub.sluit());

test('F1. de eerste eigenaar: alleen met een code van de server, een eigen login en een tweede stap', async () => {
  // Zonder code gebeurt er niets, ook niet als er nog geen eigenaar is
  assert.equal((await robin.doe('GET', '/api/beheer/begin')).stap, 'geen-toegang');
  assert.equal((await robin.vraag('POST', '/api/beheer/tweestap/begin', { wachtwoord: 'goed wachtwoord 1' })).status, 404);
  assert.equal((await hub.maakBrowser().doe('GET', '/api/beheer/begin')).stap, 'inloggen');

  const { code } = T.maakEigenaarcode(robin.id);
  assert.match(code, /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.equal((await robin.doe('GET', '/api/beheer/begin')).stap, 'instellen');
  assert.equal((await kim.doe('GET', '/api/beheer/begin')).stap, 'klaar');   // de schoolbeheerder heeft de eigen school, en verder niets
  assert.equal((await kim.vraag('POST', '/api/beheer/eigenaar', { code })).status, 403);

  // Eerst tweestapsverificatie, met het eigen wachtwoord
  assert.equal((await robin.vraag('POST', '/api/beheer/eigenaar', { code })).status, 403);
  assert.equal((await robin.vraag('POST', '/api/beheer/tweestap/begin', { wachtwoord: 'fout wachtwoord' })).status, 400);
  const stap = await robin.doe('POST', '/api/beheer/tweestap/begin', { wachtwoord: 'goed wachtwoord 1' });
  assert.equal(ADRES(stap.adres).searchParams.get('secret'), stap.geheim);
  assert.ok(stap.herstelcodes.length >= 8);
  ({ herstelcodes } = stap);
  assert.equal((await robin.vraag('POST', '/api/beheer/tweestap/bevestig', { code: '000000' })).status, 400);
  await robin.doe('POST', '/api/beheer/tweestap/bevestig', { code: await T.proefcode(robin.id) });
  assert.equal((await robin.doe('GET', '/api/beheer/begin')).stap, 'eigenaar');
  assert.equal((await robin.vraag('POST', '/api/beheer/eigenaar', { code: 'AAAA-BBBB-CCCC' })).status, 400);
  await robin.doe('POST', '/api/beheer/eigenaar', { code });
  assert.equal((await robin.doe('GET', '/api/beheer/begin')).stap, 'klaar');
  assert.equal((await robin.haal('start')).ik.functie, 'Eigenaar');
  assert.equal((await robin.doe('GET', '/api/ik')).ik.rol, 'docent');   // de eigen docentenomgeving blijft

  // Daarna kan dit nooit meer
  assert.throws(() => T.maakEigenaarcode(kim.id), /al een eigenaar/);
  assert.equal((await robin.vraag('POST', '/api/beheer/eigenaar', { code })).status, 400);
  eigenaar = robin;
});

test('F2. inloggen gaat in twee stappen, en een herstelcode werkt één keer', async () => {
  const nieuw = hub.maakBrowser();
  assert.equal((await nieuw.logIn('robin')).tweede, true);
  assert.equal((await nieuw.doe('GET', '/api/ik')).ik, null);   // na alleen het wachtwoord ben je nog niet binnen
  assert.equal((await nieuw.vraag('POST', '/api/inloggen/code', { code: '123456' })).status, 400);
  await nieuw.doe('POST', '/api/inloggen/code', { code: await T.proefcode(robin.id) });
  assert.equal((await nieuw.doe('GET', '/api/ik')).ik.beheer, true);
  assert.equal((await nieuw.vraag('GET', '/api/beheer/start')).status, 200);
  // Een sessie die ouder is dan 12 uur moet de code opnieuw geven
  D.doe('UPDATE beheersessies SET bevestigd_op = bevestigd_op - 13 * 3600000 WHERE sessie_id IN (SELECT id FROM session WHERE userId = ? ORDER BY createdAt DESC LIMIT 1)', robin.id);
  assert.equal((await nieuw.doe('GET', '/api/beheer/begin')).stap, 'code');
  assert.equal((await nieuw.vraag('GET', '/api/beheer/scholen')).status, 403);
  await nieuw.doe('POST', '/api/beheer/tweestap/bevestig', { code: await T.proefcode(robin.id) });
  assert.equal((await nieuw.vraag('GET', '/api/beheer/scholen')).status, 200);
  // Telefoon kwijt? Een herstelcode werkt één keer
  const kwijt = hub.maakBrowser();
  await kwijt.logIn('robin');
  await kwijt.doe('POST', '/api/inloggen/code', { herstelcode: herstelcodes[0] });
  assert.equal((await kwijt.vraag('GET', '/api/beheer/scholen')).status, 200);
  await kwijt.logIn('robin');
  assert.equal((await kwijt.vraag('POST', '/api/inloggen/code', { herstelcode: herstelcodes[0] })).status, 400);
});

test('F3. medewerkers uitnodigen, en vooraf zien wat er verandert', async () => {
  const gegevens = { naam: 'Bo Proef', gebruikersnaam: 'bo.proef', functie: 'beheerder', rechten: [{ recht: 'scholen', school: a }, { recht: 'gebruikers', school: a }] };
  const v = await eigenaar.kijk('medewerker-uitnodigen', gegevens);
  assert.ok(v.gevolgen.some((g) => g.includes('Scholen beheren: School A')));
  const uit = await eigenaar.handel('medewerker-uitnodigen', gegevens);
  assert.match(uit.code, /^[A-Z0-9]{5}-[A-Z0-9]{5}$/);
  assert.equal((await hub.maakBrowser().vraag('POST', '/api/activeren', { gebruikersnaam: 'bo.proef', code: uit.code, wachtwoord: 'tekort' })).status, 400);
  const bo = hub.metBeheer({ id: D.rij("SELECT id FROM user WHERE username = 'bo.proef'").id, ...hub.maakBrowser() });
  await bo.doe('POST', '/api/activeren', { gebruikersnaam: 'bo.proef', code: uit.code, wachtwoord: 'goed wachtwoord 1' });
  assert.equal((await bo.doe('GET', '/api/beheer/begin')).stap, 'instellen');   // een nieuwe medewerker moet eerst de tweede stap instellen
  assert.equal((await bo.vraag('GET', '/api/beheer/scholen')).status, 403);
  await T.zetProef(bo.id);
  await bo.doe('POST', '/api/beheer/tweestap/bevestig', { code: await T.proefcode(bo.id) });
  beheerder = bo;
  redacteur = await hub.maakMedewerker('rowan', 'redacteur', [{ recht: 'redactie' }]);
  geld = await hub.maakMedewerker('fenna', 'financieel', [{ recht: 'financien' }]);
  support = await hub.maakMedewerker('sam', 'support', [{ recht: 'support' }]);
});

test('F4. ieder ziet alleen het eigen deel, ook met een rechtstreekse link', async () => {
  // De schoolbeheerder van school B ziet school A nergens
  const van = await kim.haal('start');
  assert.deepEqual(van.scholen.map((s) => s.id), [b]);
  assert.equal(van.mag.prijzen, false);
  for (const pad of [`scholen/${a}`, `gebruikers/${robin.id}`, `scholen/${a}/logboek`, 'prijzen', 'financieel', 'medewerkers', 'bibliotheek', 'generators', 'systeem', 'instellingen', 'website', 'logboek']) assert.equal((await kim.probeer.GET(pad)).status, 404, pad);
  assert.deepEqual((await kim.haal('gebruikers?stand=alle')).rijen.map((g) => g.schoolId).filter((s) => s !== b), []);
  assert.equal((await kim.haal('gebruikers?school=' + a)).totaal, 0);
  assert.equal(JSON.stringify(await kim.haal('zoeken?zoek=robin')).includes(robin.id), false);
  assert.equal(JSON.stringify(await kim.haal('zoeken?zoek=School')).includes(a), false);
  assert.equal((await kim.probeer.POST('handeling/export-maken/kijk', { gegevens: { soort: 'facturen', filter: { school: a } } })).status, 404);
  assert.equal((await kim.probeer.POST('handeling/school-blokkeren/kijk', { gegevens: { school: a } })).status, 404);
  assert.equal((await kim.probeer.POST('handeling/gebruiker-blokkeren/kijk', { gegevens: { gebruiker: robin.id } })).status, 404);

  // De beperkte beheerder heeft alleen school A
  assert.deepEqual((await beheerder.haal('scholen')).rijen.map((s) => s.id), [a]);
  assert.equal((await beheerder.probeer.GET(`gebruikers/${leerlingB.id}`)).status, 404);
  assert.equal((await beheerder.probeer.GET('contracten')).uit.totaal, 0);
  for (const pad of ['prijzen', 'medewerkers', 'logboek', 'bibliotheek']) assert.equal((await beheerder.probeer.GET(pad)).status, 404, pad);

  // Een redacteur kan geen prijzen aanpassen en niet publiceren
  assert.equal((await redacteur.probeer.POST('prijzen', { naam: 'x', ingang: '2030-01-01' })).status, 404);
  assert.equal((await redacteur.haal('bibliotheek')).totaal, 0);
  const cat = (await redacteur.haal('bibliotheek-keuzes')).categorieen[0].id, les = await redacteur.maak('bibliotheek', { titel: 'Eigen les', categorie: cat, niveau: 'A2' });
  assert.equal((await redacteur.probeer.POST('handeling/les-publiceren/kijk', { gegevens: { les: les.id } })).status, 404);

  // Financieel mag geen contract activeren, en support ziet geen gewone lijsten
  assert.equal((await geld.probeer.GET('financieel')).status, 200);
  assert.equal((await geld.probeer.GET('gebruikers')).status, 404);
  assert.equal((await geld.haal('start')).mag.licenties, false);
  assert.equal((await support.probeer.GET('prijzen')).status, 404);
  assert.equal((await support.haal('tickets?status=alle')).totaal, 0);

  // Een gewone docent en een leerling komen er helemaal niet in
  const gewoon = await hub.maakMens('gewoon', 'docent', a);
  for (const wie of [gewoon, leerlingB]) for (const pad of ['start', 'scholen', 'zoeken?zoek=a', 'overzicht']) assert.equal((await wie.vraag('GET', `/api/beheer/${pad}`)).status, 404, pad);
});

test('F5. elke aanvraag van het beheer is dicht zonder rechten', async () => {
  const { WEGEN } = require('../wegen');
  const gewoon = hub.maakBrowser();
  await gewoon.logIn('gewoon');
  const alle = WEGEN.filter((w) => w.pad.startsWith('/api/beheer/') && w.rol === 'beheer');
  assert.ok(alle.length > 90);
  for (const w of alle) assert.equal((await gewoon.vraag(w.methode, w.pad.replace(/:\w+/g, 'x1'), { verzoekId: 'a'.repeat(32) })).status, 404, `${w.methode} ${w.pad}`);
});

test('F6. een ingetrokken recht werkt bij de volgende klik al niet meer', async () => {
  assert.equal((await beheerder.haal('scholen')).totaal, 1);
  const v = await eigenaar.kijk('medewerker-rechten', { gebruiker: beheerder.id, functie: 'beheerder', rechten: [{ recht: 'gebruikers', school: a }] });
  assert.ok(v.gevolgen.includes('Weg: Scholen beheren: School A (verzonnen)'));
  await eigenaar.handel('medewerker-rechten', { gebruiker: beheerder.id, functie: 'beheerder', rechten: [{ recht: 'gebruikers', school: a }] });
  assert.equal((await beheerder.probeer.PUT(`scholen/${a}`, { naam: 'Anders', revisie: 0 })).status, 404);
  await eigenaar.handel('medewerker-stoppen', { gebruiker: beheerder.id });
  assert.equal((await beheerder.probeer.GET('scholen')).status, 401);   // zonder rechten en zonder school is er geen account meer om mee binnen te zijn

  // Niemand geeft zichzelf rechten
  assert.equal((await redacteur.probeer.POST('handeling/medewerker-rechten/kijk', { gegevens: { gebruiker: redacteur.id, functie: 'beheerder', rechten: [{ recht: 'prijzen' }] } })).status, 404);
  assert.equal((await kim.probeer.POST('handeling/medewerker-uitnodigen/kijk', { gegevens: { gebruiker: kim.id, functie: 'beheerder', rechten: [{ recht: 'scholen' }] } })).status, 404);
});

test('F7. de laatste eigenaar kan niet verdwijnen', async () => {
  for (const [soort, gegevens] of [['medewerker-stoppen', { gebruiker: robin.id }], ['gebruiker-blokkeren', { gebruiker: robin.id }], ['gebruiker-verwijderen', { gebruiker: robin.id }], ['medewerker-rechten', { gebruiker: robin.id, functie: 'beheerder', rechten: [] }]]) assert.equal((await eigenaar.kijk(soort, gegevens)).kan, false, soort);
  assert.equal((await eigenaar.kijk('eigendom-geven', { gebruiker: robin.id, houd: false })).kan, false);
  // Overdragen vraagt opnieuw om de code
  const gegevens = { gebruiker: geld.id, houd: true }, v = await eigenaar.kijk('eigendom-geven', gegevens);
  assert.equal(v.opnieuw, true);
  assert.equal((await eigenaar.probeer.POST('handeling/eigendom-geven', { gegevens, merk: v.merk, reden: 'Test', code: '000000' })).status, 400);
  await eigenaar.handel('eigendom-geven', gegevens);
  assert.equal((await geld.haal('start')).ik.eigenaar, true);
  // Nu er twee zijn, kan er één stoppen. De laatste daarna weer niet.
  await geld.handel('medewerker-stoppen', { gebruiker: robin.id });
  assert.equal((await robin.probeer.GET('scholen')).status, 404);
  assert.equal((await geld.kijk('medewerker-stoppen', { gebruiker: geld.id })).kan, false);
  // Ook een geblokkeerde school sluit de eigenaar niet buiten
  await geld.handel('medewerker-uitnodigen', { gebruiker: robin.id, functie: 'beheerder', rechten: [{ recht: 'scholen' }] });
  eigenaar = geld;
});

test('F8. docent op de ene school, beheerder op de andere', async () => {
  const jip = hub.metBeheer(await hub.maakMens('jip', 'docent', a));
  await eigenaar.handel('medewerker-uitnodigen', { gebruiker: jip.id, functie: 'schoolbeheerder', rechten: [{ recht: 'schoolbeheerder', school: b }] });
  assert.equal((await jip.doe('GET', '/api/ik')).ik.rol, 'docent');
  assert.deepEqual((await jip.haal('start')).scholen.map((s) => s.id), [b]);
  assert.equal((await jip.haal('gebruikers')).rijen.some((g) => g.schoolId === a), false);
  assert.equal((await jip.probeer.GET(`gebruikers/${leerlingB.id}`)).status, 200);
  assert.equal((await jip.vraag('GET', '/api/school')).status, 404);   // op de eigen school is Jip een gewone docent
});

test('F9. het logboek klopt, en is niet te veranderen', async () => {
  const uit = await eigenaar.haal('logboek');
  assert.ok(uit.totaal > 8);
  assert.ok(uit.rijen.some((r) => r.handeling === 'Rechten wijzigen' && r.reden === 'Reden uit de test' && r.na.erbij));
  assert.equal(JSON.stringify(uit).match(/goed wachtwoord|[A-Z0-9]{5}-[A-Z0-9]{5}/), null);
  assert.equal(require('../admin/logboek').controleer().goed, true);
  assert.throws(() => D.doe("UPDATE beheerlogboek SET reden = 'x' WHERE nr = 1"));
  assert.throws(() => D.doe('DELETE FROM beheerlogboek WHERE nr = 1'));
});
