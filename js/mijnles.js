'use strict';

// English Hub: Mijn les en je favorieten. Dit bestand bewaart, telt en controleert. De pagina zelf is mijn-les.html.
//
// Alles blijft in deze browser. Er gaat niets naar ons toe. In een les staan alleen nummers van lesmateriaal, minuten en je
// eigen aantekeningen. Nooit antwoorden, bestanden of namen van leerlingen.
//
// Een les ziet er zo uit:
//   { versie: 1, id, titel, klas, doel, tijd, delen: [ ... ] }
// Een onderdeel is materiaal van de website of iets van jezelf:
//   { k: 'x1', id: 'starter/odd-one-out/a2', min: 5, wissel: 1, groep: '', noot: '' }     groep: 'A' = tegelijk met andere onderdelen met een A
//   { k: 'x2', eigen: 'Absentie en huiswerk', min: 3, wissel: 0, groep: '', noot: '' }

const MijnLes = (() => {
  const PLEK = 'eh-mijnles', FAVORIET = 'eh-favorieten', RECENT = 'eh-recent', VERSIE = 1, MAX = 40, GROEPEN = ['', 'A', 'B', 'C'];
  let geheugen = {};   // als de browser niets wil bewaren, werkt alles nog tot je de pagina sluit
  let kanBewaren = true;

  const lees = (sleutel, anders) => { try { const t = localStorage.getItem(sleutel); return t === null ? geheugen[sleutel] ?? anders : JSON.parse(t); } catch { return geheugen[sleutel] ?? anders; } };
  const schrijf = (sleutel, waarde) => { geheugen[sleutel] = waarde; try { localStorage.setItem(sleutel, JSON.stringify(waarde)); kanBewaren = true; } catch { kanBewaren = false; } };
  const kort = (t, n) => String(t ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, n);
  const getal = (n, van, tot, anders) => (Number.isFinite(Number(n)) && n !== '' && n !== null ? Math.min(tot, Math.max(van, Math.round(Number(n)))) : anders);
  const nieuwId = () => `l${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  let teller = 0;
  const nieuweSleutel = () => `x${Date.now().toString(36)}${(teller += 1)}`;

  // ---------- Controleren ----------
  // Wat uit een bestand of uit de browser komt, kijken we helemaal na. Alles wat we niet kennen, valt weg.
  function schoonDeel(d) {
    if (!d || typeof d !== 'object') return null;
    const uit = { k: nieuweSleutel(), min: getal(d.min, 0, 300, 10), wissel: getal(d.wissel, 0, 15, 0), groep: GROEPEN.includes(d.groep) ? d.groep : '', noot: kort(d.noot, 1000) };
    if (typeof d.k === 'string' && /^x[a-z0-9]{1,24}$/.test(d.k)) uit.k = d.k;
    if (typeof d.id === 'string' && /^[a-z0-9/-]{3,120}$/.test(d.id)) uit.id = d.id;
    else if (d.eigen !== undefined) uit.eigen = kort(d.eigen, 200) || 'Eigen onderdeel';
    else return null;
    if (uit.id && d.route !== undefined && getal(d.route, 1, 300, 0)) uit.route = getal(d.route, 1, 300, 0);
    if (uit.id && d.les !== undefined && getal(d.les, 1, 12, 0)) uit.les = getal(d.les, 1, 12, 0);   // welke les van een project
    if (uit.id && ['support', 'standard', 'challenge'].includes(d.hulp)) uit.hulp = d.hulp;
    if (d.kern === true) uit.kern = true;
    return uit;
  }
  function schoonLes(l) {
    if (!l || typeof l !== 'object' || !Array.isArray(l.delen)) return null;
    if (l.versie !== undefined && l.versie > VERSIE) return null;   // gemaakt met een nieuwere versie van de website
    const gezien = new Set(), delen = l.delen.slice(0, MAX).map(schoonDeel).filter(Boolean);
    for (const d of delen) { if (gezien.has(d.k)) d.k = nieuweSleutel(); gezien.add(d.k); }
    return { versie: VERSIE, id: typeof l.id === 'string' && /^l[a-z0-9]{3,40}$/.test(l.id) ? l.id : nieuwId(), titel: kort(l.titel, 120) || 'Mijn les', klas: kort(l.klas, 80), doel: kort(l.doel, 300), tijd: getal(l.tijd, 5, 300, 45), delen };
  }

  // ---------- Bewaren ----------
  function alles() {
    const ruw = lees(PLEK, null), lessen = (Array.isArray(ruw?.lessen) ? ruw.lessen : []).map(schoonLes).filter(Boolean);
    if (!lessen.length) lessen.push(schoonLes({ titel: 'Mijn les', delen: [] }));
    return { lessen, nu: lessen.some((l) => l.id === ruw?.nu) ? ruw.nu : lessen[0].id };
  }
  const meld = () => { if (typeof dispatchEvent === 'function') dispatchEvent(new CustomEvent('mijnles')); };
  const bewaar = (staat) => { schrijf(PLEK, { versie: VERSIE, ...staat }); meld(); };
  const huidig = () => { const s = alles(); return s.lessen.find((l) => l.id === s.nu); };
  function wijzig(doe) { const s = alles(), i = s.lessen.findIndex((l) => l.id === s.nu), nieuw = structuredClone(s.lessen[i]); doe(nieuw); s.lessen[i] = schoonLes(nieuw); bewaar(s); return s.lessen[i]; }
  const kies = (id) => { const s = alles(); if (s.lessen.some((l) => l.id === id)) { s.nu = id; bewaar(s); } };
  function nieuw(les = {}) { const s = alles(), l = schoonLes({ delen: [], ...les, id: nieuwId() }); s.lessen.unshift(l); s.nu = l.id; bewaar(s); return l; }
  function verwijder(id) { const s = alles(); s.lessen = s.lessen.filter((l) => l.id !== id); if (s.nu === id) s.nu = s.lessen[0]?.id; bewaar(s); }
  const zet = (les) => { const s = alles(), i = s.lessen.findIndex((l) => l.id === les.id), schoon = schoonLes(les); if (i < 0) s.lessen.unshift(schoon); else s.lessen[i] = schoon; s.nu = schoon.id; bewaar(s); };
  const voegToe = (deel) => wijzig((l) => { if (l.delen.length < MAX) l.delen.push(deel); });

  // ---------- Tellen ----------
  // Onderdelen met dezelfde letter die onder elkaar staan, gebeuren tegelijk. Dan telt alleen de langste mee.
  // Wisseltijd telt alleen tussen twee onderdelen. Na het laatste onderdeel is de les klaar.
  function tijdlijn(les) {
    const rij = []; let nu = 0, wissels = 0;
    for (let i = 0; i < les.delen.length;) {
      let j = i + 1; const { groep } = les.delen[i];
      if (groep) while (j < les.delen.length && les.delen[j].groep === groep) j += 1;
      const samen = les.delen.slice(i, j), duur = Math.max(...samen.map((d) => d.min)), wissel = j < les.delen.length ? Math.max(...samen.map((d) => d.wissel)) : 0;
      for (const d of samen) rij.push({ deel: d, van: nu, tot: nu + d.min, samen: samen.length > 1 });
      nu += duur + wissel; wissels += wissel; i = j;
    }
    return { rij, totaal: nu, wissels };
  }

  // ---------- Delen met jezelf op een andere computer ----------
  const naarBestand = (les) => JSON.stringify({ soort: 'english-hub-les', ...schoonLes(les) }, null, 2);
  function uitBestand(tekst) {
    if (String(tekst).length > 200000) return { fout: 'Dit bestand is te groot voor een les van English Hub.' };
    let ruw; try { ruw = JSON.parse(tekst); } catch { return { fout: 'Dit is geen les van English Hub. Kies het bestand dat je hier eerder hebt opgeslagen.' }; }
    if (ruw?.soort !== 'english-hub-les') return { fout: 'Dit is geen les van English Hub. Kies het bestand dat je hier eerder hebt opgeslagen.' };
    if (ruw.versie > VERSIE) return { fout: 'Deze les is gemaakt met een nieuwere versie van de website. Laad de pagina opnieuw en probeer het nog een keer.' };
    const les = schoonLes(ruw); if (!les) return { fout: 'In dit bestand staat geen les die we kunnen lezen.' };
    return { les: { ...les, id: nieuwId() }, weg: Math.max(0, ruw.delen.length - les.delen.length) };
  }

  // ---------- Favorieten en laatst bekeken ----------
  const rijVan = (sleutel) => { const r = lees(sleutel, []); return (Array.isArray(r) ? r : []).filter((id) => typeof id === 'string' && /^[a-z0-9/-]{3,120}$/.test(id)); };
  const favorieten = () => rijVan(FAVORIET);
  const isFavoriet = (id) => favorieten().includes(id);
  function wisselFavoriet(id) { const r = favorieten(), had = r.includes(id); schrijf(FAVORIET, had ? r.filter((x) => x !== id) : [id, ...r].slice(0, 300)); meld(); return !had; }
  const recent = () => rijVan(RECENT);
  const bekeken = (id) => schrijf(RECENT, [id, ...recent().filter((x) => x !== id)].slice(0, 12));
  const wisRecent = () => { schrijf(RECENT, []); meld(); };

  return { alles, huidig, wijzig, kies, nieuw, verwijder, zet, voegToe, tijdlijn, naarBestand, uitBestand, schoonLes, favorieten, isFavoriet, wisselFavoriet, recent, bekeken, wisRecent, kanBewaren: () => { schrijf('eh-proef', 1); const ok = kanBewaren; try { localStorage.removeItem('eh-proef'); } catch { /* al goed */ } return ok; }, GROEPEN };
})();

if (typeof module !== 'undefined') module.exports = MijnLes;   // voor de tests
