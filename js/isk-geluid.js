'use strict';

// ISK English: het geluid.
// Vocational English gebruikt ditzelfde bestand, met een eigen map voor opnames.
// Is er een eigen opname (isk/opnames/lijst.json)? Dan hoor je die. Anders leest een computerstem van je apparaat voor.
// Er praat altijd maar één stem tegelijk. Geluid begint alleen na een klik, en stopt als je ergens anders heen gaat.
//
// Een regel is { id, wie, tekst, zeg, tempo, taal }. Alleen 'zeg' of anders 'tekst' wordt uitgesproken.
// Namen van sprekers en aanwijzingen voor de stem (regie) komen hier nooit binnen.

const IskGeluid = (() => {
  const praat = window.speechSynthesis ?? null, TE_LANG = 5000;   // zo lang wachten we op het eerste geluid
  const VROUW = /hazel|susan|sonia|libby|maisie|zira|aria|jenny|kate|serena|female|martha|stephanie/i, MAN = /george|ryan|thomas|david|mark|guy|daniel|arthur|oliver|\bmale|james/i;
  let map = 'isk', opnames = {}, personen = {}, aan = true, keuze = '', stuk = false, nu = null;
  const luisteraars = new Set(), meld = () => { for (const doe of luisteraars) doe(); };

  // ---------- Welke stem? ----------
  // Eerst een Britse stem op het apparaat zelf, dan een andere Engelse stem op het apparaat, dan pas een stem via internet.

  const taalVan = (stem) => stem.lang.replace('_', '-').toLowerCase();
  const engels = () => (praat?.getVoices() ?? []).filter((s) => taalVan(s).startsWith('en'));
  function besteStemmen() {
    const alle = engels(), brits = alle.filter((s) => taalVan(s) === 'en-gb');
    return [brits.filter((s) => s.localService), alle.filter((s) => s.localService), brits, alle].find((rij) => rij.length) ?? [];
  }
  function stemVoor(wie) {
    const vast = engels().find((s) => s.voiceURI === keuze); if (vast) return vast;
    const rij = besteStemmen(), soort = personen[wie]?.stem, past = rij.filter((s) => (soort === 'v' ? VROUW : soort === 'm' ? MAN : /./).test(s.name));
    const kan = past.length ? past : rij; return kan[Object.keys(personen).indexOf(wie) % kan.length] ?? kan[0] ?? null;
  }
  // Uitleg in de gekozen taal lezen we voor als er een stem voor is. Voor Dari gebruiken we geen Iraanse stem.
  const stemInTaal = (taal) => (praat?.getVoices() ?? []).find((s) => (taal === 'fa-AF' ? taalVan(s) === 'fa-af' : taalVan(s).split('-')[0] === taal)) ?? null;

  // Kan er nu geluid zijn? Zijn er wel stemmen, maar geen Engelse? Dan niet: een andere stem leest Engels verkeerd voor.
  const heeftStem = () => Boolean(praat) && !stuk && (praat.getVoices().length === 0 || engels().length > 0);
  const kan = (regels = []) => aan && (heeftStem() || (regels.length > 0 && regels.every((r) => opnames[r.id])));

  // ---------- Afspelen ----------

  function stop() {
    if (!nu) { praat?.cancel(); return; }
    const oud = nu; nu = null; clearTimeout(oud.klok); if (oud.band) { oud.band.pause(); oud.band.src = ''; } praat?.cancel(); oud.opStand?.('stil');
  }
  function volgende() {
    if (!nu) return;
    nu.plek += 1;
    if (nu.plek >= nu.regels.length) { const oud = nu; nu = null; oud.opStand?.('stil'); oud.klaar?.(); return; }
    zeg();
  }
  function mislukt() { stuk = true; const oud = nu; stop(); oud?.mislukt?.(); meld(); }

  function zeg() {
    const beurt = nu, regel = beurt.regels[beurt.plek], tempo = (regel.tempo ?? 1) * (beurt.traag ? 0.7 : 1);
    beurt.opStand?.('speelt', beurt.plek); const isNu = () => nu === beurt && !beurt.wacht;
    if (opnames[regel.id]) {
      const band = beurt.band = new Audio(`${map}/opnames/${opnames[regel.id]}`); band.playbackRate = tempo;
      band.addEventListener('ended', () => { if (isNu()) volgende(); });
      band.addEventListener('error', () => { if (isNu()) { delete opnames[regel.id]; if (heeftStem()) zeg(); else mislukt(); } });
      band.play().catch(() => {}); return;
    }
    const zin = beurt.zin = new SpeechSynthesisUtterance(regel.zeg ?? regel.tekst), eigen = regel.taal && regel.taal !== 'en' ? stemInTaal(regel.taal) : stemVoor(regel.wie);
    if (eigen) zin.voice = eigen;
    zin.lang = eigen?.lang ?? 'en-GB'; zin.pitch = personen[regel.wie]?.toon ?? 1; zin.rate = 0.9 * tempo;
    // Hoor je na een paar seconden nog niets? Dan doet de stem het niet en krijg je de tekst.
    beurt.klok = setTimeout(() => { if (isNu()) mislukt(); }, TE_LANG);
    zin.onstart = () => { clearTimeout(beurt.klok); if (isNu()) beurt.klok = setTimeout(() => { if (isNu()) volgende(); }, 6000 + regel.tekst.length * 220); };   // soms vergeet een browser het einde te melden
    zin.onend = () => { clearTimeout(beurt.klok); if (isNu() && beurt.zin === zin) volgende(); };
    zin.onerror = (gebeurtenis) => { clearTimeout(beurt.klok); if (isNu() && beurt.zin === zin && !['canceled', 'interrupted'].includes(gebeurtenis.error)) mislukt(); };
    praat.speak(zin);
  }

  function speel(regels, { traag = false, opStand, klaar, mislukt: bijFout } = {}) {
    stop();
    if (!kan(regels)) { bijFout?.(); return false; }
    nu = { regels, traag, opStand, klaar, mislukt: bijFout, plek: 0, wacht: false }; zeg(); return true;
  }
  // Pauze: we onthouden de zin. Daarna begint die zin opnieuw. Dat werkt op elk apparaat hetzelfde.
  function pauze() { if (!nu || nu.wacht) return; nu.wacht = true; clearTimeout(nu.klok); if (nu.band) nu.band.pause(); praat?.cancel(); nu.opStand?.('pauze', nu.plek); }
  function verder() { if (!nu?.wacht) return; nu.wacht = false; if (nu.band && opnames[nu.regels[nu.plek].id]) { nu.opStand?.('speelt', nu.plek); nu.band.play().catch(() => {}); } else zeg(); }

  async function begin(mensen, waar = 'isk') {
    personen = mensen ?? {}; map = waar;
    try { opnames = (await haal(`${map}/opnames/lijst.json`)).opnames ?? {}; } catch { opnames = {}; }
    praat?.addEventListener?.('voiceschanged', meld);
    addEventListener('pagehide', stop);
  }

  return {
    begin, speel, pauze, verder, stop, kan, zetMensen(mensen) { personen = mensen ?? {}; },
    isOpname: (regel) => Boolean(opnames[regel?.id]), stemInTaal, stemmen: engels,
    zetAan(waarde) { aan = waarde; stuk = false; if (!waarde) stop(); meld(); }, zetStem(waarde) { keuze = waarde; stuk = false; meld(); },
    bijVerandering(doe) { luisteraars.add(doe); return () => luisteraars.delete(doe); },
  };
})();
