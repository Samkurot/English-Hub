'use strict';

// English Hub: slaat het werk van een leerling vanzelf op.
//
// De afspraken:
//   - "Saved" staat er pas als de server heeft gezegd dat het gelukt is.
//   - Er is altijd maar één verzoek tegelijk onderweg. Zo kan een oud verzoek een nieuw verzoek nooit inhalen.
//   - Elk verzoek heeft een eigen nummer. Komt het antwoord niet aan, dan sturen we precies hetzelfde nog een keer.
//     De server ziet aan het nummer dat het om dezelfde opslag gaat.
//   - Zonder verbinding blijft het werk op het scherm staan. We bewaren niets op de computer zelf,
//     want op school gebruikt daarna misschien iemand anders deze laptop.
//
//   adres       het adres van dit werk op de server
//   revisie     het versienummer waar we mee beginnen
//   lees        geeft het werk zoals het nu op het scherm staat
//   bijStand    krijgt de stand: 'saved', 'saving', 'offline' of 'error', met de tijd of de fout erbij
//   bijStop     er is iets waardoor opslaan niet meer kan: een andere versie, al ingeleverd, gesloten

function maakBewaarder({ adres, revisie, lees, bijStand, bijStop }) {
  const PAUZE = 1000;        // zo lang wachten we na de laatste toets
  const LANGST = 8000;       // typ je steeds door? Dan slaan we toch na deze tijd op
  const OPNIEUW = [2000, 4000, 8000, 15000, 30000];

  let versie = 0;            // telt elke verandering op het scherm
  let bewaard = 0;           // tot en met deze verandering heeft de server alles
  let open = null;           // het verzoek waar nog geen antwoord op is
  let onderweg = null;       // de belofte van het verzoek dat nu loopt
  let klok = null, begin = 0, mislukt = 0, gestopt = false;

  const allesBewaard = () => versie === bewaard && !open;

  // Er is iets veranderd. Met meteen: true slaan we direct op, zoals bij een gekozen antwoord.
  function wijzig({ meteen = false } = {}) {
    if (gestopt) return;
    if (allesBewaard()) begin = Date.now();
    versie += 1;
    if (!mislukt) bijStand('saving');
    plan(meteen ? 0 : Math.min(PAUZE, Math.max(0, begin + LANGST - Date.now())));
  }

  function plan(wacht) {
    clearTimeout(klok);
    klok = setTimeout(() => { stuur().catch(() => {}); }, mislukt && !wacht ? Math.max(wacht, 500) : wacht);
  }

  // Stuurt het werk naar de server. Loopt er al een verzoek, dan wachten we daarop en gaan we daarna verder.
  async function stuur() {
    if (onderweg) { await onderweg.catch(() => {}); if (allesBewaard() || gestopt) return; if (onderweg) return stuur(); }
    if (allesBewaard() || gestopt) return;
    clearTimeout(klok);
    open ??= { versie, inhoud: { revisie, opslagId: School.nieuwNummer(), werk: structuredClone(lees()) } };
    onderweg = verstuur(open).finally(() => { onderweg = null; });
    await onderweg;
    if (!allesBewaard()) plan(PAUZE);
  }

  async function verstuur(verzoek) {
    bijStand('saving');
    try {
      const uit = await School.vraag('PUT', adres, verzoek.inhoud);
      revisie = uit.revisie;
      bewaard = verzoek.versie;
      open = null;
      mislukt = 0;
      begin = Date.now();
      if (allesBewaard()) bijStand('saved', uit.opgeslagen); else bijStand('saving');
    } catch (fout) {
      if ([409, 423, 404, 413, 400].includes(fout.status)) {   // opnieuw proberen heeft geen zin
        open = null;
        if (fout.status !== 413 && fout.status !== 400) stop();
        else { mislukt = 0; bijStand('error', fout); }
        bijStop(fout);
        throw fout;
      }
      mislukt += 1;
      bijStand(fout.status === 0 ? 'offline' : 'error', fout);
      if (fout.status !== 401) plan(OPNIEUW[Math.min(mislukt, OPNIEUW.length) - 1]);
      throw fout;
    }
  }

  // Slaat nu alles op en wacht tot de server dat heeft bevestigd. Lukt het niet, dan krijg je een fout.
  async function leegmaken() {
    for (let keer = 0; !allesBewaard() && !gestopt; keer++) {
      if (keer > 20) throw new Error('Opslaan blijft bezig');
      if (onderweg) await onderweg; else await stuur();
    }
  }

  const stop = () => { gestopt = true; clearTimeout(klok); };
  const nogEens = () => { if (!allesBewaard()) { plan(0); } };

  window.addEventListener('online', nogEens);
  window.addEventListener('offline', () => { if (!gestopt && !allesBewaard()) bijStand('offline', { status: 0 }); });
  document.addEventListener('visibilitychange', () => { if (!allesBewaard()) plan(0); });   // ga je naar een ander tabblad? Dan slaan we meteen op
  window.addEventListener('beforeunload', (gebeurtenis) => { if (!gestopt && !allesBewaard()) gebeurtenis.preventDefault(); });
  window.addEventListener('school-uit', stop);

  return {
    wijzig, leegmaken, stop, nogEens, allesBewaard, revisie: () => revisie,
    zetRevisie(nieuw) { revisie = nieuw; versie = bewaard = 0; open = null; mislukt = 0; gestopt = false; },
  };
}
