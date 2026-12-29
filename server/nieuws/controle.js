'use strict';

// Ten Past News: klopt deze editie?
//
// Dit zijn vaste regels, zonder AI. Elke regel geeft een punt terug: { onderdeel, niveau, stand, tekst }.
//   stand 'goed'     in orde
//   stand 'fout'     hiermee publiceren we niet
//   stand 'mens'     een mens moet hier eerst naar kijken. De automatische route kiest dan een andere les.
//   stand 'let op'   goed om te weten, maar geen reden om te stoppen
//
// Een programma kan niet alles zien. Het weet bijvoorbeeld niet of een zin prettig leest. Daarom staat er bij een
// uitslag altijd wat er is nagekeken, en nooit alleen "goedgekeurd".

const crypto = require('node:crypto');

const NIVEAUS = {   // aantal woorden, gemiddelde lengte van een zin en de langste zin
  A1: { woorden: [45, 65], gemiddeld: 10, langste: 14 }, A2: { woorden: [70, 95], gemiddeld: 14, langste: 20 },
  B1: { woorden: [100, 135], gemiddeld: 20, langste: 30 }, B2: { woorden: [135, 175], gemiddeld: 25, langste: 40 },
};
const THEMAS = ['wetenschap', 'sport', 'technologie', 'natuur', 'cultuur', 'jongeren', 'samenleving', 'beroep'];
const DAGEN_OUD = 8;   // de aanleiding is hoogstens zo oud op de dag van publicatie: zeven dagen voor de zondag, en de maandag erbij
// Bij deze woorden kijkt eerst een mens
const GEVOELIG = /\b(kill(?:s|ed|ing)?|dead|deaths?|die[sd]?|dying|murder\w*|suicide|shoot(?:s|ing|ings)?|shot dead|stabb\w+|weapons?|guns?|bomb\w*|war|wars|terror\w*|abus\w+|rape\w*|sexual\w*|assault\w*|victims?|arrest\w*|accus\w+|suspect\w*|convict\w*|fraud|drugs?|cocaine|overdos\w+|gambl\w+|self-harm|anorexi\w+|refugees?|massacre|genocide|hostages?|crash(?:es|ed)?)\b/i;
// Woorden die iets zeker maken wat niet zeker is
const TE_ZEKER = /\b(proves?|proved|proven|definitely|certainly|always|never|everyone|everybody|nobody|no doubt|guarantees?|causes|caused)\b/gi, ONTKEND = /\b(not|n[’']t|no|whether|if|unclear|may have|might have|could have|possible|hard to say)\b[^.!?]*$/i;
const ONVEILIG = /<\s*\/?\s*[a-z!]|javascript:|data:text|on\w+\s*=\s*["']/i;
const ADRES = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s"'<>\\]*)?$/i, DAG = /^\d{4}-\d{2}-\d{2}$/;

const telWoorden = (t) => (t.match(/[\p{L}\p{N}]+(?:[’'.,-][\p{L}\p{N}]+)*/gu) ?? []).length;
const zinnen = (alineas) => alineas.flatMap((a) => a.replace(/[“”"]/g, '').split(/(?<=[.!?:])\s+(?=[A-Z0-9])/)).filter(Boolean);
const plat = (t) => String(t).toLowerCase().replace(/[’‘]/g, "'").replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim();
const getallen = (t) => (String(t).match(/\d[\d.,]*\d|\d/g) ?? []).map((g) => g.replace(/[.,](?=\d{3}\b)/g, ''));
const teksten = (x) => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(teksten) : x && typeof x === 'object' ? Object.values(x).flatMap(teksten) : []);
const dagen = (van, tot) => Math.round((Date.parse(`${tot}T12:00:00Z`) - Date.parse(`${van}T12:00:00Z`)) / 864e5);

// Een afdruk van de inhoud. Verandert er na de controle iets, dan is de afdruk anders en moet de controle opnieuw.
const afdruk = (e) => { const { status, geraadpleegd, ...rest } = e; return crypto.createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 24); };

// dag: de dag waarop de editie verschijnt. eerdere: de laatste edities, de nieuwste eerst.
function controleer(e, { dag, eerdere = [], maxDagen = DAGEN_OUD } = {}) {
  const punten = [], zet = (onderdeel, stand, tekst, niveau) => punten.push({ onderdeel, stand, tekst, ...(niveau && { niveau }) });
  const kijk = (onderdeel, goed, tekst, niveau, stand = 'fout') => { if (!goed) zet(onderdeel, stand, tekst, niveau); return goed; };
  const klaar = () => { const fouten = punten.filter((p) => p.stand === 'fout'), mens = punten.filter((p) => p.stand === 'mens'); return { goed: !fouten.length && !mens.length, fouten: fouten.length, mens: mens.length > 0, punten, afdruk: afdruk(e), op: null }; };

  // ---------- Is de les compleet? ----------
  if (!e || typeof e !== 'object') { punten.push({ onderdeel: 'Vorm', stand: 'fout', tekst: 'Dit bestand is geen les.' }); return { goed: false, fouten: 1, mens: false, punten, afdruk: '', op: null }; }
  kijk('Vorm', !e.demo, 'Dit is een voorbeeldles met een verzonnen bericht. Die publiceren we nooit.');
  const vol = kijk('Vorm', ['titel', 'thema', 'gebeurtenis', 'aanleiding'].every((v) => typeof e[v] === 'string' && e[v].trim()) && e.kernvraag?.en && e.kernvraag?.nl && Array.isArray(e.feiten) && e.feiten.length >= 3 && Array.isArray(e.bronnen) && e.koppen?.a && e.koppen?.b && ['a', 'b'].includes(e.koppen?.goed) && e.koppen.uitleg && e.koppen.teSterk?.length && e.woordVanDeWeek?.length === 3 && e.burgerschap?.en && e.burgerschap?.nl, 'Er ontbreekt een vast onderdeel: titel, thema, data, kernvraag, minstens drie feiten, bronnen, twee koppen met uitleg, woord van de week of burgerschapsvraag.');
  const heel = vol && kijk('Vorm', Object.keys(NIVEAUS).every((n) => { const x = e.niveaus?.[n]; return x?.alineas?.length >= 2 && x.woorden?.length === 3 && x.hoofd && x.details?.length === 2 && x.bespreek?.vraag && x.bespreek.nl && x.bespreek.steun?.length && x.tien?.vraag && x.tien.nl && x.tien.steun && x.tien.voorbeeld; }), 'Elk niveau heeft minstens twee stukjes tekst, drie woorden, één hoofdvraag, twee detailvragen, een gespreksvraag en een laatste vraag met voorbeeld.');
  if (!heel) return klaar();
  const alles = teksten(e);
  kijk('Veilig', !alles.some((t) => ONVEILIG.test(t)), 'In een tekst staat code. Dat mag niet.');
  kijk('Vorm', THEMAS.includes(e.thema), `Kies als thema: ${THEMAS.join(', ')}.`);

  // ---------- Is het nieuws, en kloppen de bronnen? ----------
  const data = kijk('Actualiteit', DAG.test(e.gebeurtenis) && DAG.test(e.aanleiding), 'Schrijf de datums als 2027-01-04.');
  if (data && dag) {
    const oud = dagen(e.aanleiding, dag);
    kijk('Actualiteit', oud >= 0, 'De aanleiding ligt in de toekomst.');
    kijk('Actualiteit', oud <= maxDagen, `De aanleiding is ${oud} dagen oud. Dat is te oud voor deze week.`);
    kijk('Actualiteit', dagen(e.gebeurtenis, e.aanleiding) >= 0, 'De gebeurtenis ligt na de aanleiding.');
    if (e.gebeurtenis !== e.aanleiding && dagen(e.gebeurtenis, dag) > maxDagen) kijk('Actualiteit', Boolean(e.aanleidingtekst), 'De gebeurtenis is ouder. Vertel in "aanleidingtekst" waarom het nu nieuws is.');
  }
  const ids = new Set(e.bronnen.map((b) => b.id));
  kijk('Bronnen', e.bronnen.every((b) => b.id && b.titel && b.uitgever && b.herkomst && ADRES.test(b.adres ?? '') && DAG.test(b.datum ?? '') && DAG.test((b.geraadpleegd ?? '').slice(0, 10))) && ids.size === e.bronnen.length, 'Elke bron heeft een eigen nummer, titel, uitgever, herkomst, https-adres, datum en de dag waarop hij is bekeken.');
  kijk('Bronnen', e.bronnen.every((b) => !DAG.test(b.datum ?? '') || !dag || dagen(b.datum, dag) >= 0), 'Een bron heeft een datum in de toekomst.');
  kijk('Bronnen', e.feiten.every((f) => f.id && f.tekst && f.zekerheid && f.bronnen?.length && f.bronnen.every((b) => ids.has(b))), 'Bij elk feit staat hoe zeker het is, en uit welke bron het komt.');
  const kern = e.feiten.find((f) => f.id === e.kernfeit) ?? e.feiten[0], herkomst = new Set((kern.bronnen ?? []).map((b) => e.bronnen.find((x) => x.id === b)?.herkomst).filter(Boolean).map(plat));
  kijk('Bronnen', herkomst.size >= 2, 'Het belangrijkste feit staat niet in twee bronnen die los van elkaar staan. Een overgenomen persbericht telt als dezelfde herkomst.');
  kijk('Bronnen', !e.feiten.some((f) => f.zekerheid === 'tegenstrijdig'), 'Bronnen spreken elkaar tegen over een feit.', undefined, 'mens');
  if (e.beeld) kijk('Beeld', e.beeld.alt && e.beeld.recht && e.beeld.maker, 'Bij de afbeelding ontbreekt de beschrijving, de maker of het gebruiksrecht.');

  // ---------- De koppen ----------
  const k = e.koppen, ander = k.goed === 'a' ? 'b' : 'a', feit = plat(e.feiten.map((f) => f.tekst).join(' '));
  kijk('Koppen', plat(e.titel) !== plat(k[ander]) && !/[!?]/.test(e.titel), 'De titel van de editie moet neutraal zijn. Gebruik niet de overdreven oefenkop, geen vraag en geen uitroepteken.');
  kijk('Koppen', k.teSterk.every(([w]) => plat(k[ander]).split(/[^\p{L}\p{N}'-]+/u).join(' ').includes(plat(w))), 'Bij "te sterk" staat een woord dat niet in de overdreven kop staat.');
  kijk('Koppen', plat(k.a) !== plat(k.b) && !/\bkop [AB]\b/i.test(k.uitleg), 'Schrijf in de uitleg {goed} en {ander} in plaats van kop A en kop B. De plek van de goede kop wisselt namelijk.');
  const stam = (w) => plat(w).replace(/[^\p{L}\p{N}]/gu, '').replace(/(ing|ed|es|s|e)$/, ''), feitstammen = new Set(feit.split(' ').map(stam)), kopwoorden = k[k.goed].split(/\s+/).filter((w) => stam(w).length > 3), gedekt = kopwoorden.filter((w) => feitstammen.has(stam(w)));
  kijk('Koppen', gedekt.length >= kopwoorden.length * 0.6 && getallen(k[k.goed]).every((g) => getallen(feit).includes(g)), 'De goede kop gebruikt woorden of getallen die niet bij de feiten staan.');
  kijk('Koppen', !feit.includes(plat(k[ander])), 'De overdreven kop staat ook bij de feiten.');

  // ---------- Elk niveau ----------
  const bekend = new Set([...e.feiten.flatMap((f) => [...getallen(f.tekst), ...(f.getallen ?? []).flatMap(getallen)])]), onzeker = e.feiten.some((f) => f.zekerheid !== 'zeker');
  const maten = {};
  for (const [n, grens] of Object.entries(NIVEAUS)) {
    const x = e.niveaus[n], tekst = x.alineas.join(' '), aantal = telWoorden(tekst), z = zinnen(x.alineas).map(telWoorden), gemiddeld = z.reduce((a, b) => a + b, 0) / z.length, langste = Math.max(...z);
    maten[n] = { aantal, gemiddeld };
    if (kijk('Taal', aantal >= grens.woorden[0] && aantal <= grens.woorden[1], `De tekst heeft ${aantal} woorden. Dat moeten er ${grens.woorden[0]} tot ${grens.woorden[1]} zijn.`, n)) zet('Taal', 'goed', `${aantal} woorden, gemiddeld ${gemiddeld.toFixed(1).replace('.', ',')} per zin.`, n);
    kijk('Taal', gemiddeld <= grens.gemiddeld && langste <= grens.langste, `De zinnen zijn te lang voor ${n}: gemiddeld ${gemiddeld.toFixed(1).replace('.', ',')} woorden, de langste heeft er ${langste}.`, n);
    kijk('Feiten', getallen(tekst).every((g) => bekend.has(g)), `Deze getallen staan niet bij de feiten: ${getallen(tekst).filter((g) => !bekend.has(g)).join(', ')}.`, n);
    if (onzeker) { const los = [...tekst.matchAll(TE_ZEKER)].filter((m) => !ONTKEND.test(tekst.slice(Math.max(0, m.index - 60), m.index))); kijk('Zekerheid', !los.length, `Dit woord klinkt zekerder dan de feiten: ${los.map((m) => m[0]).join(', ')}.`, n); }
    kijk('Koppen', !plat(tekst).includes(plat(k[ander])), 'De overdreven kop staat ook in de tekst.', n);
    kijk('Woorden', x.woorden.every(([w, uitleg, nl, vorm]) => w && uitleg && nl && tekst.includes(vorm ?? w)), 'Een van de drie woorden staat niet in de tekst.', n);
    let vragenGoed = true;
    for (const [i, v] of [x.hoofd, ...x.details].entries()) {
      const nr = i + 1, plekken = Array.isArray(v.bewijs) && v.bewijs.length > 0 && v.bewijs.every((p) => Number.isInteger(p) && p >= 1 && p <= x.alineas.length);
      const zeg = (goed, t) => { vragenGoed = kijk('Vragen', goed, `Vraag ${nr}: ${t}`, n) && vragenGoed; };
      zeg(v.vraag && v.nl && v.uitleg && v.antwoord, 'de vraag, de vertaling, het antwoord of de uitleg ontbreekt.');
      zeg(plekken, 'de bewijsplaats bestaat niet.');
      if (v.keuzes) zeg(v.keuzes.length >= 2 && new Set(v.keuzes.map(plat)).size === v.keuzes.length && /^[A-Z]$/.test(v.antwoord) && v.antwoord.charCodeAt(0) - 65 < v.keuzes.length, 'het goede antwoord hoort niet bij de keuzes, of twee keuzes zijn gelijk.');
      if (plekken) {
        const bewijs = plat(v.bewijs.map((p) => x.alineas[p - 1]).join(' ')), citaten = [...(v.uitleg ?? '').matchAll(/\*([^*]+)\*/g)].map((m) => plat(m[1]).replace(/[.…]+$/, ''));
        zeg(citaten.every((c) => bewijs.includes(c)), 'de uitleg noemt een stukje tekst dat niet op de bewijsplaats staat.');
        if (!v.keuzes) zeg(getallen(v.antwoord).every((g) => bewijs.includes(g)), 'er staat een getal in het antwoord dat niet op de bewijsplaats staat.');
      }
    }
    if (vragenGoed) zet('Vragen', 'goed', 'Drie vragen met een antwoord en een bewijsplaats.', n);
    if (['A1', 'A2'].includes(n)) kijk('Vragen', Boolean(x.hoofd.keuzes), 'De hoofdvraag is op dit niveau een keuzevraag.', n);
  }
  kijk('Niveaus', maten.A1.gemiddeld < maten.B1.gemiddeld && maten.A2.gemiddeld < maten.B2.gemiddeld && maten.A1.aantal < maten.A2.aantal && maten.A2.aantal < maten.B1.aantal && maten.B1.aantal < maten.B2.aantal, 'De niveaus lijken te veel op elkaar.');
  const eersteZinnen = Object.keys(NIVEAUS).map((n) => plat(e.niveaus[n].alineas.join(' ')));
  kijk('Niveaus', new Set(eersteZinnen).size === 4, 'Twee niveaus hebben dezelfde tekst.');

  // ---------- Past dit in een klas, en is het niet te veel van hetzelfde? ----------
  // Alleen in de Engelse teksten. Een Nederlands woord zoals "die" betekent iets anders.
  const gevoelig = [e.titel, k.a, k.b, ...e.feiten.map((f) => f.tekst), ...Object.values(e.niveaus).flatMap((x) => x.alineas)].map((t) => t.match(GEVOELIG)?.[0]).filter(Boolean);
  if ((gevoelig.length || e.gevoelig) && !e.goedgekeurdDoor) zet('Geschikt', 'mens', `Dit onderwerp kan gevoelig zijn${gevoelig.length ? ` (${[...new Set(gevoelig.map((w) => w.toLowerCase()))].slice(0, 5).join(', ')})` : ''}. Een mens moet het eerst lezen.`);
  kijk('Variatie', !eerdere.some((x) => plat(x.titel) === plat(e.titel)), 'Deze titel is al eerder verschenen.');
  if (eerdere[0]?.thema === e.thema) zet('Variatie', 'let op', 'Dit thema was er vorige week ook.');
  for (const onderdeel of ['Vorm', 'Actualiteit', 'Bronnen', 'Koppen', 'Feiten', 'Zekerheid', 'Woorden', 'Niveaus', 'Geschikt']) if (!punten.some((p) => p.onderdeel === onderdeel && p.stand !== 'goed')) zet(onderdeel, 'goed', { Vorm: 'Alle vaste onderdelen zijn er.', Actualiteit: 'De aanleiding is van de laatste week.', Bronnen: `${e.bronnen.length} bronnen. Het belangrijkste feit staat in ${herkomst.size} losse bronnen.`, Koppen: 'Eén kop past bij de feiten, de andere gaat te ver.', Feiten: 'Alle getallen staan bij de feiten.', Zekerheid: 'Wat onzeker is, staat er ook onzeker.', Woorden: 'De drie woorden staan op elk niveau in de tekst.', Niveaus: 'De niveaus verschillen in lengte en in zinnen.', Geschikt: 'Er staan geen woorden in die extra aandacht vragen.' }[onderdeel]);
  return klaar();
}

// Zijn de bronnen er nog? "haal" is fetch, of een nagemaakte versie in de tests. We lezen alleen of de pagina er is, en voeren niets uit.
async function kijkBronnen(e, haal = fetch) {
  return Promise.all(e.bronnen.map(async (b) => {
    try {
      const a = await haal(b.adres, { method: 'GET', redirect: 'follow', headers: { 'user-agent': 'weekly-lesson-check/1.0' }, signal: AbortSignal.timeout(15000) });
      a.body?.cancel?.().catch?.(() => {});
      return { id: b.id, uitgever: b.uitgever, stand: a.ok ? 'goed' : [404, 410].includes(a.status) ? 'weg' : 'tijdelijk', code: a.status };
    } catch { return { id: b.id, uitgever: b.uitgever, stand: 'tijdelijk', code: null }; }
  }));
}

module.exports = { controleer, kijkBronnen, afdruk, telWoorden, zinnen, dagen, NIVEAUS, THEMAS };
