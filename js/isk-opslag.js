'use strict';

// ISK English: je voortgang bewaren.
// Alles staat in deze browser onder één eigen sleutel: 'eh-isk'. Er gaat niets naar een server en er staat geen naam in.
//
// Oefen je zonder opslaan? Dan staat alles alleen in het geheugen van deze pagina.
// Je taal en je leeshulp staan dan in dit tabblad. Sluit je het tabblad, dan is alles weg.
// Is de opslag van de browser geblokkeerd? Dan werkt alles gewoon, maar er wordt niets bewaard.

const IskOpslag = (() => {
  const SLEUTEL = 'eh-isk', TABBLAD = 'eh-isk-zonder', VERSIE = 1;
  const leeg = () => ({ versie: VERSIE, teller: 0, instellingen: {}, lessen: {}, moeilijk: [] });
  const isDing = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

  function lees(bak, sleutel) { try { return JSON.parse(window[bak].getItem(sleutel)); } catch { return null; } }
  function schrijf(bak, sleutel, waarde) { try { window[bak].setItem(sleutel, JSON.stringify(waarde)); return true; } catch { return false; } }
  function haalWeg(bak, sleutel) { try { window[bak].removeItem(sleutel); } catch { /* dan stond er ook niets */ } }

  // Klopt wat we vinden niet, of is het van een andere versie? Dan beginnen we opnieuw. De pagina mag nooit stukgaan op oude gegevens.
  function haalStand() {
    const oud = lees('localStorage', SLEUTEL);
    if (!isDing(oud) || oud.versie !== VERSIE) return leeg();
    return { ...leeg(), teller: Number(oud.teller) || 0, instellingen: isDing(oud.instellingen) ? oud.instellingen : {}, lessen: isDing(oud.lessen) ? oud.lessen : {}, moeilijk: Array.isArray(oud.moeilijk) ? oud.moeilijk.filter((x) => isDing(x) && x.les && x.begrip) : [] };
  }

  const inTab = lees('sessionStorage', TABBLAD);
  let zonder = isDing(inTab), kan = true, stand = zonder ? { ...leeg(), instellingen: inTab } : haalStand();

  function bewaar() {
    if (zonder) { schrijf('sessionStorage', TABBLAD, stand.instellingen); return; }
    kan = schrijf('localStorage', SLEUTEL, stand);
  }
  // Kan deze browser bewaren? We proberen het één keer, zonder iets te veranderen.
  try { const proef = `${SLEUTEL}-proef`; localStorage.setItem(proef, '1'); localStorage.removeItem(proef); } catch { kan = false; }

  return {
    stand: () => stand,
    bewaar,
    kan: () => kan,
    zonder: () => zonder,
    // Zonder opslaan begin je leeg. Wat iemand eerder op deze computer bewaarde, blijft staan maar zie je dan niet.
    zetZonder(aan) {
      if (aan === zonder) return;
      const instellingen = stand.instellingen; zonder = aan;
      if (aan) stand = { ...leeg(), instellingen }; else { haalWeg('sessionStorage', TABBLAD); stand = { ...haalStand() }; stand.instellingen = { ...stand.instellingen, ...instellingen }; }
      bewaar();
    },
    // Wist alleen de voortgang van ISK English. Je taal en je leeshulp blijven staan.
    wis() { stand = { ...leeg(), instellingen: stand.instellingen }; bewaar(); },
    tel() { stand.teller += 1; return stand.teller; },
  };
})();
