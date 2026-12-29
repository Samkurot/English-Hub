'use strict';

// English Hub: je eigen woordenlijsten. Ten Past News, de woordenschatpagina, de spellen en de hulpmiddelen gebruiken ze.
//
// Een lijst is { id, naam, woorden: [[Engels, Nederlands, voorbeeld of uitleg], ...] }. Alles blijft in deze browser.
// lees() maakt van geplakte tekst of een CSV-bestand een lijst, en zegt per regel wat er niet klopt.

const Woordenlijst = (() => {
  const PLEK = 'eh-woordenlijsten', MAX = 300; let geheugen = [];
  const kort = (t, n = 200) => String(t ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const zelfde = (a, b) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase();
  const schoon = (l) => (l && typeof l === 'object' && Array.isArray(l.woorden) ? { id: /^w[a-z0-9]{3,30}$/.test(l.id) ? l.id : `w${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, naam: kort(l.naam, 80) || 'Mijn woorden', woorden: l.woorden.slice(0, MAX).filter((w) => Array.isArray(w) && kort(w[0])).map((w) => [kort(w[0], 80), kort(w[1], 80), kort(w[2])]) } : null);
  function alles() { try { const t = JSON.parse(localStorage.getItem(PLEK)); return (Array.isArray(t) ? t : geheugen).map(schoon).filter(Boolean); } catch { return geheugen; } }
  function bewaar(lijsten) { geheugen = lijsten; try { localStorage.setItem(PLEK, JSON.stringify(lijsten)); return true; } catch { return false; } }
  function zet(lijst) { const l = schoon(lijst), rij = alles(), i = rij.findIndex((x) => x.id === l.id); if (i < 0) rij.unshift(l); else rij[i] = l; bewaar(rij); return l; }
  const verwijder = (id) => bewaar(alles().filter((l) => l.id !== id));
  // Eén woord erbij, in de lijst met deze naam. Geeft false terug als het woord er al in staat.
  function voegToe(naam, woord) { const l = alles().find((x) => x.naam === naam) ?? { naam, woorden: [] }; if (l.woorden.some(([en]) => zelfde(en, woord[0]))) return false; l.woorden.push(woord); zet(l); return true; }

  // ---------- Plakken en CSV ----------
  // Tussen Engels en Nederlands mag een tab, een puntkomma, een komma, een is-teken of een streepje met spaties staan. We kijken welk teken het vaakst voorkomt.
  const TEKENS = [['\t', 'een tab'], [';', 'een puntkomma'], [',', 'een komma'], ['=', 'een is-teken'], [' - ', 'een streepje'], [' – ', 'een streepje']];
  function knip(regel, teken) {   // let op aanhalingstekens, zoals in een CSV-bestand
    const uit = ['']; let binnen = false;
    for (let i = 0; i < regel.length; i += 1) {
      if (regel[i] === '"') { if (binnen && regel[i + 1] === '"') { uit[uit.length - 1] += '"'; i += 1; } else binnen = !binnen; } else if (!binnen && regel.startsWith(teken, i)) { uit.push(''); i += teken.length - 1; } else uit[uit.length - 1] += regel[i];
    }
    return uit.map((d) => d.trim());
  }
  function lees(tekst, { teken } = {}) {
    const regels = String(tekst ?? '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/), woorden = [], fouten = [], dubbel = [];
    const gebruikt = teken ?? TEKENS.map(([t]) => [t, regels.filter((r) => r.includes(t)).length]).sort((a, b) => b[1] - a[1])[0];
    const scheiding = Array.isArray(gebruikt) ? (gebruikt[1] ? gebruikt[0] : null) : gebruikt;
    regels.forEach((ruw, i) => {
      const regel = ruw.trim(); if (!regel) return; const nr = i + 1, [en = '', nl = '', vb = ''] = scheiding ? knip(ruw, scheiding) : [regel];
      if (i === 0 && /^(engels|english|en|word|woord)$/i.test(en) && /^(nederlands|dutch|nl|vertaling|translation)$/i.test(nl)) return;   // een kopregel
      if (!en) { fouten.push([nr, 'Het Engelse woord ontbreekt.']); return; } if (!nl) { fouten.push([nr, scheiding ? `Bij “${kort(en, 30)}” ontbreekt het Nederlandse woord.` : `Zet een tab, puntkomma of is-teken tussen het Engelse en het Nederlandse woord.`]); return; }
      if (en.length > 80 || nl.length > 80) { fouten.push([nr, 'Deze regel is te lang. Een woord mag hoogstens 80 tekens hebben.']); return; }
      const al = woorden.find((w) => zelfde(w[0], en)); if (al) { if (!al[1].split(' / ').some((n) => zelfde(n, nl))) { al[1] = `${al[1]} / ${nl}`; dubbel.push([nr, `“${en}” stond er al. We hebben “${nl}” erbij gezet.`]); } else dubbel.push([nr, `“${en}” staat er dubbel in. We gebruiken het één keer.`]); return; }
      if (woorden.length >= MAX) { if (!fouten.some(([, t]) => t.startsWith('Er passen'))) fouten.push([nr, `Er passen ${MAX} woorden in één lijst. De rest is overgeslagen.`]); return; }
      woorden.push([en, nl, vb]);
    });
    return { woorden, fouten, dubbel, scheiding: TEKENS.find(([t]) => t === scheiding)?.[1] ?? null };
  }
  const alsCsv = (l) => `\uFEFFEngels;Nederlands;Voorbeeld\r\n${l.woorden.map((w) => w.map((d) => { const veilig = /^[=+\-@]/.test(d) ? `'${d}` : d; return /[";\r\n]/.test(veilig) ? `"${veilig.replace(/"/g, '""')}"` : veilig; }).join(';')).join('\r\n')}\r\n`;
  return { alles, zet, verwijder, voegToe, lees, alsCsv, MAX };
})();

if (typeof module !== 'undefined') module.exports = Woordenlijst;   // voor de tests
