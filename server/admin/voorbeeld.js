'use strict';

// Beheer: verzonnen gegevens voor de testomgeving. In de echte stand (ENGLISH_HUB_STAND=school) gebeurt hier niets.
//
//   School A   de Testschool die er al was, met Robin (docent) en Noor, Sem, Yara en Lio. Er ligt een aanvraag voor een pilot.
//   School B   Proefschool De Beuk, met een contract voor één van de twee vestigingen, een factuur en een vraag aan support.
//
// Alles gaat via dezelfde functies als in het beheer zelf. Je vindt elke stap dus terug in het logboek.

const instellingen = require('../instellingen');
const { rij, rijen, doe, samen } = require('../database');
const { nieuwId, nu } = require('../hulp');
const { vandaag, plusDagen, getal, mis, tel } = require('./basis');
const Inloggen = require('../inloggen');
const Klassen = require('../klassen');
const Rechten = require('./rechten');
const Tweestap = require('./tweestap');
const Handelingen = require('./handelingen');
const Instellen = require('./instellen');
const Scholen = require('./scholen');
const Verkoop = require('./verkoop');
const Geld = require('./geld');
const Support = require('./support');
const Bibliotheek = require('./bibliotheek');
const Bestanden = require('./bestanden');
const Wordmaker = require('../../js/wordmaker.js');

const LES = {
  titel: 'The Saturday repair café', niveau: 'B1',
  werk: {
    vorm: 'lezen', leerdoel: 'I can understand the main points and details of a newspaper article about a project at school.', instructie: 'Read the article first. Then answer the questions. You can go back to the text at any time.', onderwijssoort: 'vmbo-tl, havo', leerjaar: '3 en 4', duur: 30,
    vaardigheden: ['Lezen', 'Woordenschat'], onderwerp: 'Repairing things together', land: 'UK', bronnen: 'De school, de personen en de aantallen zijn verzonnen.',
    tekst: { kop: 'A second life for a broken radio', genre: 'School newspaper article', inhoud: `On the first Saturday of every month, the dining hall of Hillbrook School smells of coffee and warm metal. Twelve tables are full of lamps, radios and bicycles. Nobody is here to buy anything. People come to have their broken things repaired.

The idea came from Amira, a Year 10 pupil. Last winter her grandmother’s radio stopped working. A new one was cheap, so everyone told her to throw the old one away. “But my gran had listened to it every morning for thirty years,” says Amira. “I thought: somebody must know how to fix this.”

Somebody did. Mr Doyle, the school caretaker, found the problem in ten minutes. It was one loose wire. After that, Amira asked him to teach her, and soon eight other pupils joined. They now work together with six retired volunteers from the town.

Not everything can be saved. Of the forty things that people brought in last month, the team repaired twenty-six. The rest went to a recycling centre. “That is fine,” says Mr Doyle. “Our visitors still learn why it broke, and they buy better next time.”

The café is free, but there is one rule: you have to sit next to the person who repairs your things. You may hold the torch, pass the screws or make the tea. You may not just leave your toaster and walk away.` },
    vragen: [
      { soort: 'kies', vraag: 'What do people come to the dining hall for on Saturdays?', opties: ['To buy second-hand lamps and radios.', 'To have their broken things repaired.', 'To learn how to make good coffee.'], goed: 1, uitleg: 'The first paragraph says: “People come to have their broken things repaired.”', punten: 1, doel: 'Main idea' },
      { soort: 'kies', vraag: 'Why did Amira want to repair the radio?', opties: ['It was important to her grandmother.', 'A new radio was too expensive.', 'She needed it for a school project.'], goed: 0, uitleg: 'Her gran had listened to it every morning for thirty years. A new one was cheap.', punten: 1, doel: 'Reading between the lines' },
      { soort: 'typ', vraag: 'What was wrong with the radio? Write two or three words from the text.', goed: ['one loose wire', 'loose wire', 'a loose wire'], uitleg: 'Paragraph 3: “It was one loose wire.”', punten: 1, doel: 'Finding information' },
      { soort: 'waar', vraag: 'The team repairs everything that people bring in.', goed: 1, uitleg: 'Last month the team repaired twenty-six of the forty things.', punten: 1, doel: 'Understanding details' },
      { soort: 'kies', vraag: '“They now work together with six retired volunteers.” Who are “they”?', opties: ['Amira and Mr Doyle’s family', 'Amira and the eight other pupils', 'The visitors of the café'], goed: 1, uitleg: 'The sentence before this one is about Amira and eight other pupils.', punten: 1, doel: 'Reference words' },
      { soort: 'typ', vraag: 'How many things went to the recycling centre last month? Write a number.', goed: ['14', 'fourteen'], uitleg: 'People brought in forty things and twenty-six were repaired. That leaves fourteen.', punten: 1, doel: 'Understanding details' },
      { soort: 'waar', vraag: 'Visitors have to stay while somebody repairs their things.', goed: 0, uitleg: 'The one rule is that you sit next to the person who repairs your things.', punten: 1, doel: 'Finding information' },
    ],
    punten: 7, docent: 'Start with one question for the whole class: “What did you last throw away that was broken?” Pre-teach caretaker, loose wire and volunteer. Early finishers write their own rule for the café and explain it in two sentences.',
  },
};
const blad = (titel, blokken) => Buffer.from(Wordmaker.maak([{ b: 'h1', t: titel }, ...blokken], { titel }));

// Doet een ingrijpende handeling precies zoals het scherm dat doet: eerst kijken, dan uitvoeren met een reden
async function voer(ik, soort, gegevens, reden) { const { merk } = Handelingen.kijk(ik, soort, gegevens); return Handelingen.voerUit(ik, soort, { gegevens, merk, reden }, new Headers(), () => {}); }
function wie(id) {
  const p = rij('SELECT p.*, s.naam AS school, u.name AS naam FROM user u LEFT JOIN profielen p ON p.gebruiker_id = u.id LEFT JOIN scholen s ON s.id = p.school_id WHERE u.id = ?', id);
  const ik = { id, naam: p.naam, rol: p.rol, schoolId: p.school_id, vestigingId: p.vestiging_id, school: p.school, tijdzone: instellingen.tijdzone, beheerder: p.beheerder === 1 };
  return { ...ik, beheer: Rechten.laad(ik) };
}

// Geeft de nieuwe accounts terug, voor de lijst op de inlogpagina
async function zetKlaar(wachtwoord) {
  if (!instellingen.proef || rij('SELECT 1 FROM medewerkers')) return [];
  const accounts = [], a = rij('SELECT s.id FROM scholen s ORDER BY s.gemaakt').id, robin = rij("SELECT id FROM user WHERE username = 'docent.proef'")?.id;
  const maak = async (naam, gebruikersnaam, uitleg, { school = null, rol = null, vestiging = null, open = true } = {}) => {
    const { id } = await Inloggen.maakAccount({ naam, gebruikersnaam, rol, schoolId: school });
    if (open) await Inloggen.zetWachtwoord(id, wachtwoord);
    if (vestiging) doe('UPDATE profielen SET vestiging_id = ? WHERE gebruiker_id = ?', vestiging, id);
    if (uitleg) accounts.push({ naam, gebruikersnaam, rol: rol ?? 'beheer', uitleg });
    return id;
  };
  const personeel = async (id, functie, rechten, eigenaar = 0) => {
    doe('INSERT INTO medewerkers (gebruiker_id, functie, eigenaar, gemaakt) VALUES (?, ?, ?, ?)', id, functie, eigenaar, nu());
    Rechten.zetRechten(id, rechten.map(([recht, school = '*']) => ({ recht, school, vestiging: '*' })));
    await Tweestap.zetProef(id);
  };

  // De mensen van het platform. De eigenaar is zelf ook docent op school A.
  const eigenaarId = await maak('Alex Eigenaar', 'eigenaar.proef', 'eigenaar van English Hub, en ook docent', { school: a, rol: 'docent' });
  await personeel(eigenaarId, 'eigenaar', [], 1);
  await personeel(await maak('Bo Beheer', 'beheer.proef', 'beperkte beheerder: alleen school A'), 'beheerder', [['scholen', a], ['gebruikers', a]]);
  const redacteur = await maak('Rowan Redactie', 'redactie.proef', 'redacteur: mag lessen maken, niet publiceren');
  await personeel(redacteur, 'redacteur', [['redactie']]);
  await personeel(await maak('Fenna Financieel', 'geld.proef', 'financieel medewerker: offertes en betalingen'), 'financieel', [['financien']]);
  const support = await maak('Sam Support', 'support.proef', 'support: alleen meldingen die aan Sam zijn toegewezen');
  await personeel(support, 'support', [['support']]);
  const ik = wie(eigenaarId);

  // Twee scholen onder één bestuur. Een contract van school B geeft school A dus geen toegang.
  const bestuur = Scholen.maakBestuur(ik, { naam: 'Stichting Proefonderwijs (verzonnen)' }).id;
  doe("UPDATE scholen SET fictief = 1, bestuur_id = ?, plaats = CASE plaats WHEN '' THEN 'Oefenstad' ELSE plaats END, soort = CASE soort WHEN '' THEN 'vmbo' ELSE soort END, revisie = revisie + 1 WHERE id = ?", bestuur, a);
  const { id: b } = Scholen.maak(ik, { naam: 'Proefschool De Beuk (verzonnen)', plaats: 'Voorbeeldhaven', soort: 'vmbo/havo', bestuur, tochNieuw: true });
  const hoofd = Scholen.bewaarVestiging(ik, b, null, { naam: 'Hoofdlocatie', plaats: 'Voorbeeldhaven' }).id, noord = Scholen.bewaarVestiging(ik, b, null, { naam: 'Locatie Noord', plaats: 'Voorbeeldhaven' }).id;
  const contact = Scholen.bewaarContact(ik, b, null, { naam: 'Kim Beuk', functie: 'Teamleider Engels', email: 'kim.beuk@school.example' }).id;

  // School B: een contract dat over 24 dagen afloopt, met een factuur die te laat is
  const jaar = Instellen.schooljaarVan(vandaag());
  const offerte = Verkoop.maakOfferte(ik, { school: b, vestiging: hoofd, contact, pakket: 'essential', gevraagd: 65, start: jaar.start < vandaag() ? jaar.start : plusDagen(vandaag(), -60), eind: plusDagen(vandaag(), 24) }).id;
  Verkoop.zetOfferteStatus(ik, offerte, { status: 'verstuurd', revisie: 1 });
  Verkoop.zetOfferteStatus(ik, offerte, { status: 'akkoord', door: 'Kim Beuk (verzonnen)', revisie: 2 });
  const contract = Verkoop.maakContract(ik, offerte).id;
  await voer(ik, 'contract-activeren', { contract }, 'Voorbeeld voor de testomgeving');
  const factuur = Geld.registreer(ik, { contract, nummer: 'VOORBEELD-001', bedrag: '795,00', datum: plusDagen(vandaag(), -45), verval: plusDagen(vandaag(), -15), opmerking: 'Verzonnen factuur' }).id;
  Geld.betaal(ik, factuur, { bedrag: '300,00', op: plusDagen(vandaag(), -20), kenmerk: 'VOORBEELD-A' });

  // De mensen van school B. Milo kan werken, Zoe zit op een vestiging zonder contract, en Finn heeft nog geen wachtwoord.
  const kim = await maak('Kim Beuk', 'beheer.beuk', 'schoolbeheerder van school B', { school: b, rol: 'docent', vestiging: hoofd });
  doe('UPDATE profielen SET beheerder = 1 WHERE gebruiker_id = ?', kim);
  const docent = await maak('Jip Beuk', 'docent.beuk', 'docent op school B', { school: b, rol: 'docent', vestiging: hoofd });
  const milo = await maak('Milo Beuk', 'milo.beuk', 'leerling op school B, met een leerlingplaats', { school: b, rol: 'leerling', vestiging: hoofd });
  const zoe = await maak('Zoe Beuk', 'zoe.beuk', 'leerling op school B, vestiging zonder contract', { school: b, rol: 'leerling', vestiging: noord });
  const finn = await maak('Finn Beuk', 'finn.beuk', '', { school: b, rol: 'leerling', vestiging: hoofd, open: false });
  samen(() => {
    for (const [naam, vestiging, leden] of [['3K Beuk', hoofd, [milo, finn]], ['2B Noord', noord, [zoe]]]) {
      const id = nieuwId();
      doe('INSERT INTO klassen (id, school_id, vestiging_id, naam, schooljaar, niveau, gemaakt) VALUES (?, ?, ?, ?, ?, ?, ?)', id, b, vestiging, naam, jaar.naam, 'A2', nu());
      doe('INSERT INTO klas_docenten (klas_id, docent_id) VALUES (?, ?)', id, docent);
      for (const lid of leden) Klassen.zetLid(id, lid, 'lid');
    }
  });

  // Wat er op je ligt te wachten: een aanvraag, een vraag en een les
  Verkoop.vraagAan({ soort: 'pilot', school: rij('SELECT naam FROM scholen WHERE id = ?', a).naam, plaats: 'Oefenstad', naam: 'Robin Proef', email: 'robin.proef@school.example', leerlingen: 25, pakket: 'professional', bericht: 'We willen het graag proberen met één klas van 25 leerlingen. Kunnen we na de vakantie beginnen?' });
  const vraag = Support.vraag(wie(docent), { categorie: 'toegang', onderwerp: 'Zoe cannot start a lesson', tekst: 'Zoe can sign in, but she cannot start the lesson for her class. Milo can. Could you have a look?' });
  doe("UPDATE tickets SET over_id = ?, functie = 'lezen', behandelaar_id = ? WHERE id = ?", zoe, support, vraag.id);
  if (robin) Support.vraag(wie(robin), { categorie: 'les', onderwerp: 'Can I make a test?', tekst: 'I would like to give my class a short reading test next week. Is that possible with our package?' });

  const schrijver = wie(redacteur);
  const vragenblad = Bestanden.upload(schrijver, new URLSearchParams({ naam: 'Repair cafe - worksheet.docx', doelgroep: 'leerling' }), blad('The Saturday repair café: worksheet', [{ b: 'naam' }, { b: 'p', t: 'Match each word from the text with its meaning. Write the letter behind the word.' }, { b: 'ol', items: ['caretaker', 'loose', 'retired', 'volunteer', 'torch'] }, { b: 'ul', items: ['a: a small light that you hold in your hand', 'b: somebody who looks after a building', 'c: not fixed in the right place', 'd: somebody who helps and is not paid for it', 'e: no longer working, because of your age'] }, { b: 'h2', t: 'Now you' }, { b: 'p', t: 'Use three of the words in your own sentences.' }, { b: 'lijnen', n: 4 }]));
  const antwoorden = Bestanden.upload(schrijver, new URLSearchParams({ naam: 'Repair cafe - answers.docx', doelgroep: 'docent' }), blad('The Saturday repair café: answers', [{ b: 'p', t: 'For the teacher only.' }, { b: 'ol', items: ['caretaker: b', 'loose: c', 'retired: e', 'volunteer: d', 'torch: a'] }]));
  const { id: les } = Bibliotheek.zetNieuw(schrijver, { titel: LES.titel, categorie: Bibliotheek.eersteCategorie('Reading & Citizenship'), niveau: LES.niveau, werk: Bibliotheek.leesWerk({ ...LES.werk, bestanden: [vragenblad.id, antwoorden.id] }), herkomst: 'voorbeeld voor de testomgeving' });
  Bibliotheek.terControle(schrijver, les, {});
  return accounts;
}

// Vult de testklassen aan tot een vast aantal leerlingen, om de telling van de plaatsen na te lopen
if (instellingen.proef) Handelingen.voegToe({
  'proef-vullen': {
    wacht: true, reden: false,
    kijk(ik, { school: id, aantal }) {
      Rechten.eisEigenaar(ik);
      const s = Scholen.school(ik, id), doel = getal(aantal, 'Aantal leerlingen', { min: 1, max: 1500 }), nuAantal = inKlas(s.id), erbij = Math.max(0, doel - nuAantal);
      const ruimte = Scholen.kortContract(s).plaatsen, vrij = ruimte ? ruimte.totaal - ruimte.bezet : null;
      return { titel: 'Testklassen aanvullen', knop: `Maak ${tel(erbij, 'leerling', 'leerlingen')}`, school: { id: s.id, naam: s.naam }, object: { soort: 'school', id: s.id, naam: s.naam }, gevolgen: [`Er zitten nu ${tel(nuAantal, 'leerling', 'leerlingen')} in een klas. Er komen ${erbij} verzonnen leerlingen bij, in klassen van 30.`, 'Deze accounts hebben geen wachtwoord. Je gebruikt ze alleen om te tellen.', vrij === null ? 'Er is geen geldig contract. De leerlingen krijgen dus geen plaats.' : `Er zijn nu ${vrij} plaatsen vrij.`], aantallen: [['Leerlingen erbij', erbij], ['Leerlingen daarna', nuAantal + erbij]], herstel: 'Archiveer de testklassen, en geef de plaatsen vrij.', kan: erbij > 0 && (vrij === null || erbij <= vrij), waarom: erbij ? `Er zijn maar ${vrij} plaatsen vrij.` : 'Er zitten al genoeg leerlingen in een klas.' };
    },
    async doe(ik, { school: id, aantal }) {
      const erbij = Number(aantal) - inKlas(id), jaar = Instellen.schooljaarVan(vandaag()).naam, docent = rij("SELECT gebruiker_id AS id FROM profielen WHERE school_id = ? AND rol = 'docent' AND actief = 1 ORDER BY beheerder DESC, gemaakt", id)?.id;
      const vestiging = rij('SELECT id FROM vestigingen WHERE school_id = ? AND gearchiveerd_op IS NULL ORDER BY gemaakt', id)?.id ?? null, begin = rij("SELECT COUNT(*) AS n FROM klassen WHERE school_id = ? AND naam LIKE 'Testklas %'", id).n;
      let klas;
      for (let i = 0; i < erbij; i++) {
        if (i % 30 === 0) { klas = nieuwId(); doe('INSERT INTO klassen (id, school_id, vestiging_id, naam, schooljaar, gemaakt) VALUES (?, ?, ?, ?, ?, ?)', klas, id, vestiging, `Testklas ${begin + i / 30 + 1}`, jaar, nu()); if (docent) doe('INSERT INTO klas_docenten (klas_id, docent_id) VALUES (?, ?)', klas, docent); }
        const nieuw = await Inloggen.maakAccount({ naam: `Testleerling ${String(i + 1).padStart(3, '0')}`, schoolId: id, rol: 'leerling' });
        if (vestiging) doe('UPDATE profielen SET vestiging_id = ? WHERE gebruiker_id = ?', vestiging, nieuw.id);
        samen(() => Klassen.zetLid(klas, nieuw.id, 'lid'));
      }
      return { na: { leerlingen: erbij }, uit: { ok: true, aantal: inKlas(id) } };
    },
  },
});
const inKlas = (id) => rij("SELECT COUNT(DISTINCT l.leerling_id) AS n FROM klasleden l JOIN klassen k ON k.id = l.klas_id WHERE k.school_id = ? AND k.gearchiveerd_op IS NULL AND l.status = 'lid'", id).n;

module.exports = { zetKlaar, LES, rijen };
