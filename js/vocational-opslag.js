'use strict';

// Vocational English: je voortgang bewaren.
// Alles staat in deze browser onder één eigen sleutel: 'eh-vocational'. Er gaat niets naar een server en er staat geen naam in.
//
// Wat je zelf typt (een bericht of een werkbon) staat nooit in de voortgang. Het blijft alleen in dit tabblad, tot je het sluit.
// Oefen je zonder opslaan? Dan staat alles alleen in het geheugen van deze pagina.
// Is de opslag van de browser geblokkeerd? Dan werkt de les gewoon, maar er wordt niets bewaard.

const VocOpslag = (() => {
  const SLEUTEL = 'eh-vocational', ZONDER = 'eh-vocational-zonder', TEKST = 'eh-vocational-tekst', VERSIE = 1;
  const leeg = () => ({ versie: VERSIE, teller: 0, instellingen: {}, lessen: {}, zwak: [] }), isDing = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

  function lees(bak, sleutel) { try { return JSON.parse(window[bak].getItem(sleutel)); } catch { return null; } }
  function schrijf(bak, sleutel, waarde) { try { window[bak].setItem(sleutel, JSON.stringify(waarde)); return true; } catch { return false; } }
  function haalWeg(bak, sleutel) { try { window[bak].removeItem(sleutel); } catch { /* dan stond er ook niets */ } }

  // Klopt wat we vinden niet, of is het van een andere versie? Dan beginnen we opnieuw. De pagina mag nooit stukgaan op oude gegevens.
  function haalStand() {
    const oud = lees('localStorage', SLEUTEL); if (!isDing(oud) || oud.versie !== VERSIE) return leeg();
    return { ...leeg(), teller: Number(oud.teller) || 0, instellingen: isDing(oud.instellingen) ? oud.instellingen : {}, lessen: isDing(oud.lessen) ? Object.fromEntries(Object.entries(oud.lessen).filter(([, x]) => isDing(x))) : {}, zwak: Array.isArray(oud.zwak) ? oud.zwak.filter((x) => isDing(x) && x.les && x.woord) : [] };
  }

  const inTab = lees('sessionStorage', ZONDER);
  let zonder = isDing(inTab), kan = true, stand = zonder ? { ...leeg(), instellingen: inTab } : haalStand(), teksten = zonder ? {} : lees('sessionStorage', TEKST) ?? {};
  if (!isDing(teksten)) teksten = {};

  function bewaar() { if (zonder) { schrijf('sessionStorage', ZONDER, stand.instellingen); return; } kan = schrijf('localStorage', SLEUTEL, stand); }
  // Kan deze browser bewaren? We proberen het één keer, zonder iets te veranderen.
  try { const proef = `${SLEUTEL}-proef`; localStorage.setItem(proef, '1'); localStorage.removeItem(proef); } catch { kan = false; }

  return {
    stand: () => stand, bewaar, kan: () => kan, zonder: () => zonder,
    les: (id) => (stand.lessen[id] ??= {}),
    // Elke keer dat je iets doet, gaat de teller één omhoog. Zo weten we welke les de laatste was, zonder datum of tijd.
    raakAan(id) { stand.teller += 1; const les = (stand.lessen[id] ??= {}); les.laatst = stand.teller; bewaar(); return les; },
    // Zonder opslaan begin je leeg. Wat iemand eerder op deze computer bewaarde, blijft staan maar zie je dan niet.
    zetZonder(aan) {
      if (aan === zonder) return; const instellingen = stand.instellingen; zonder = aan; teksten = {}; haalWeg('sessionStorage', TEKST);
      if (aan) stand = { ...leeg(), instellingen }; else { haalWeg('sessionStorage', ZONDER); stand = haalStand(); stand.instellingen = { ...stand.instellingen, ...instellingen }; }
      bewaar();
    },
    // Wist alleen de voortgang van Vocational English. Andere onderdelen van English Hub blijven staan.
    wis() { stand = { ...leeg(), instellingen: stand.instellingen }; teksten = {}; haalWeg('sessionStorage', TEKST); bewaar(); },
    wisLes(id) { delete stand.lessen[id]; delete teksten[id]; if (!zonder) schrijf('sessionStorage', TEKST, teksten); bewaar(); },
    tekst: (id, vak) => teksten[id]?.[vak] ?? '',
    zetTekst(id, vak, waarde) { (teksten[id] ??= {})[vak] = waarde; if (!zonder) schrijf('sessionStorage', TEKST, teksten); },
  };
})();
