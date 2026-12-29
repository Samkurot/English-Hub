'use strict';

// English Hub: maakt van één editie van Ten Past News een les van tien minuten, op één niveau.
//
// Een editie is één bestand: nieuws/edities/<jaar>-w<week>.json. Daarin staan de feiten één keer, en de vier niveaus.
// De les heeft altijd dezelfde vijf stappen: Pick, Read, Prove, Discuss en Your ten seconds.
// De vorm is dezelfde als bij andere lessen, zodat js/blad.js er blokken van kan maken voor scherm, bord en papier.

const Nieuwsles = (() => {
  const NIVEAUS = ['A1', 'A2', 'B1', 'B2'];
  // gewoon: Nederlandse uitleg bij A1 en A2. steun: ook bij B1 en B2, met zinnen die helpen. isk: zo min mogelijk Nederlands.
  const STEUN = { gewoon: 'Gewoon', steun: 'Met extra steun', isk: 'ISK: weinig Nederlands' };
  const STAPPEN = [
    { min: 1, kop: 'Pick', doe: 'Lees de twee koppen voor. De klas kiest met de hand omhoog. Zeg nog niet wat goed is.', zeg: 'You are the editor. Which headline would you publish? Hands up for A. Hands up for B.' },
    { min: 3, kop: 'Read', doe: 'Lees de tekst een keer voor, of laat de klas stil lezen. Bespreek de drie woorden kort.', zeg: 'Read the news. Find the three words in the text.' },
    { min: 3, kop: 'Prove', doe: 'Tweetallen beantwoorden de drie vragen. Vraag bij elk antwoord: in welk stukje staat dat?', zeg: 'Answer the questions. Show me the paragraph.', kern: true },
    { min: 2, kop: 'Discuss', doe: 'De klas kiest opnieuw. Leerlingen leggen aan hun buur uit welk woord in de andere kop te sterk is.', zeg: 'Choose again. Which word is too strong? Tell your partner.', kern: true },
    { min: 1, kop: 'Your ten seconds', doe: 'In tweetallen. Iedereen praat tien seconden, dan wisselen. Laat één voorbeeld horen.', zeg: 'Ten seconds each. Go!', kern: true },
  ];

  // Deze zin mag een leerling altijd gebruiken in de laatste stap. Hij is elke week hetzelfde.
  const SLOTZIN = 'I’d choose headline … because …';

  const nederlands = (niveau, steun) => (steun === 'isk' ? false : steun === 'steun' || niveau === 'A1' || niveau === 'A2');

  // De drie woorden staan vet in de tekst, in de vorm waarin ze daar staan. Dat is het vierde stukje bij een woord.
  const metWoorden = (n) => { const over = n.woorden.map((w) => w[3] ?? w[0]); return n.alineas.map((a) => { for (const w of [...over]) if (a.includes(w)) { a = a.replace(w, `*${w}*`); over.splice(over.indexOf(w), 1); } return a; }); };

  function maakLes(e, niveau, steun = 'gewoon') {
    const n = e.niveaus[niveau], nl = nederlands(niveau, steun), help = steun !== 'gewoon' || niveau === 'A1' || niveau === 'A2', bij = (tekst) => (nl && tekst ? [{ nl: tekst }] : []), koppen = { abc: [e.koppen.a, e.koppen.b] };
    const vraag = (v) => ({ vraag: v.vraag, nl: nl ? v.nl : undefined, keuzes: v.keuzes, antwoord: v.antwoord, ook: v.ook, uitleg: `${v.uitleg} Bewijs: stukje ${v.bewijs.join(' en ')}.` });
    return {
      titel: e.titel, taal: 'en',
      stappen: STAPPEN.map((s, i) => ({ ...s, blok: ['pick', 'read', 'prove', 'discuss', 'tien'][i] })),
      blokken: {
        pick: { kop: 'Which headline would you publish?', inhoud: [koppen, ...bij('Welke kop zou jij plaatsen? Dit zijn oefenkoppen. Eén ervan gaat te ver.')] },
        read: { kop: e.titel, inhoud: [{ tekst: { alineas: metWoorden(n) } }, { woorden: n.woorden.map(([en, uitleg, vertaling]) => (steun === 'isk' || (!nl && !help) ? [en, '', uitleg] : [en, vertaling, uitleg])) }] },
        prove: { kop: 'Find the proof', opdracht: nl ? { nl: 'Beantwoord de vragen. Wijs in de tekst aan waar het staat.' } : 'Answer the questions. Which paragraph gives you the answer?', perScherm: 3, vragen: [n.hoofd, ...n.details].map(vraag) },
        discuss: { kop: 'Choose again', inhoud: [koppen, { groot: n.bespreek.vraag }, ...bij(n.bespreek.nl), ...(help ? [{ lijst: n.bespreek.steun }] : []), { toon: { knop: 'Show the supported headline', inhoud: [`*${e.koppen.goed.toUpperCase()}*: ${e.koppen[e.koppen.goed]}`] } }] },
        tien: { kop: 'Your ten seconds', inhoud: [{ groot: n.tien.vraag }, ...bij(n.tien.nl), ...(help ? [{ lijst: [n.tien.steun, ...(steun === 'isk' ? e.isk?.zinnen ?? [] : []), SLOTZIN] }] : []), { toon: { knop: 'Show an example', inhoud: [{ citaat: n.tien.voorbeeld }] } }] },
      },
    };
  }

  // De goede kop staat de ene week op A en de andere week op B. In de uitleg staan daarom {goed} en {ander}.
  const kopuitleg = (e) => e.koppen.uitleg.replaceAll('{goed}', e.koppen.goed.toUpperCase()).replaceAll('{ander}', e.koppen.goed === 'a' ? 'B' : 'A');
  const datum = (dag) => new Date(`${dag.slice(0, 10)}T12:00:00Z`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' });
  const adresVan = (id) => (id === 'voorbeeld' ? 'nieuws/voorbeeld/telefoonvrije-pauze.json' : `nieuws/edities/${id}.json`);
  const isId = (id) => id === 'voorbeeld' || /^\d{4}-w(0[1-9]|[1-4]\d|5[0-3])$/.test(id);
  return { NIVEAUS, STEUN, STAPPEN, maak: maakLes, kopuitleg, datum, adresVan, isId };
})();

if (typeof module !== 'undefined') module.exports = Nieuwsles;   // voor server/nieuws en de tests
