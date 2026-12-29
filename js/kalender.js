'use strict';

// English Hub: het rekenwerk van de themakalender, voor de pagina kalender.html en voor de tip op de homepage.
// De thema's staan in js/kalendergegevens.js. De tijd is altijd die van Nederland (Europe/Amsterdam).

const Kalender = (() => {
  const MAANDEN = ['', 'januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'], SCHOOLJAAR = [9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8];
  const twee = (n) => String(n).padStart(2, '0'), iso = (j, m, d) => `${j}-${twee(m)}-${twee(d)}`;
  const vandaag = (nu = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(nu);   // bijvoorbeeld 2026-12-29
  const dagnummer = (datum) => Math.round(Date.parse(`${datum}T00:00:00Z`) / 864e5);

  // De datum van een thema in een bepaald jaar, of niets als we die niet zeker weten
  function datumIn(t, jaar) {
    if (t.dag) return iso(jaar, t.maand, t.dag);
    if (t.regel) { const eerste = new Date(Date.UTC(jaar, t.maand - 1, 1)).getUTCDay(); return iso(jaar, t.maand, 1 + ((t.regel.weekdag - eerste + 7) % 7) + (t.regel.nummer - 1) * 7); }
    const d = t.data?.[jaar]; return /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') ? d : null;
  }
  // De eerstvolgende keer, vandaag meegeteld
  const volgende = (t, nu = vandaag()) => { const jaar = Number(nu.slice(0, 4)); return [jaar, jaar + 1].map((j) => datumIn(t, j)).find((d) => d && d >= nu) ?? null; };
  const schrijf = (datum, metJaar = true) => { const [j, m, d] = datum.split('-').map(Number); return `${d} ${MAANDEN[m]}${metJaar ? ` ${j}` : ''}`; };

  // De tekst bij een thema: hele maand, vaste datum of een datum die elk jaar anders is
  function wanneer(t, nu = vandaag()) {
    if (t.soort === 'maand') return { naam: 'Hele maand', tekst: '' };
    if (t.soort === 'vast') return { naam: 'Vaste datum', tekst: `${t.dag} ${MAANDEN[t.maand]}` };
    const d = volgende(t, nu);
    return { naam: 'Elk jaar anders', tekst: d ? `${t.wat ? `${t.wat}: ` : ''}${schrijf(d)}${t.regeltekst ? `, ${t.regeltekst}` : ''}` : 'De nieuwe datum staat hier nog niet.' };
  }

  // De lessen bij een thema. Een reeks (reading/uk/christmas/*) wordt één regel met een knop per niveau.
  function lessenVan(t, alles) {
    return t.lessen.map((nr) => { const rij = nr.endsWith('/*') ? alles.filter((x) => x.id.startsWith(nr.slice(0, -1))) : alles.filter((x) => x.id === nr); return rij.length ? { reeks: nr.endsWith('/*'), lessen: rij } : null; }).filter(Boolean);
  }

  // De tip voor vandaag: een thema dat deze maand nog komt. Is alles voorbij, dan kijken we naar de volgende maand. Elke dag schuift de keuze één plek op.
  function tip(alles, nu = vandaag()) {
    const maand = Number(nu.slice(5, 7)), dag = dagnummer(nu);
    for (const m of [maand, (maand % 12) + 1]) {
      const keuzes = KALENDER.filter((t) => t.maand === m).filter((t) => { if (t.soort === 'maand' || m !== maand) return true; const d = datumIn(t, Number(nu.slice(0, 4))); return Boolean(d && d >= nu); })
        .flatMap((t) => lessenVan(t, alles).map((l) => ({ thema: t, les: l.lessen[dag % l.lessen.length] })));
      // Komt er binnen tien dagen een feestdag aan? Dan gaat die voor.
      const bijna = m === maand ? keuzes.filter(({ thema: t }) => t.soort !== 'maand' && dagnummer(datumIn(t, Number(nu.slice(0, 4)))) - dag <= 10) : [], rij = bijna.length ? bijna : keuzes;
      if (rij.length) return rij[dag % rij.length];
    }
    return null;
  }
  return { MAANDEN, SCHOOLJAAR, vandaag, datumIn, volgende, schrijf, wanneer, lessenVan, tip };
})();
