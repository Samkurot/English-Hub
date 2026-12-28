'use strict';

// Docentenbibliotheek: de pagina's van een spreekopdracht.
//
//   rol A en rol B   voor de leerling: de situatie, de eigen informatie, drie stappen, vier Engelse zinnen en woordhulp. Verder niets.
//   docent           alleen voor de docent: de opbouw, hulp en extra uitdaging. De controlepunten en de tweede ronde staan dichtgeklapt.
//
// Het zijn drie aparte pagina's met elk een eigen controle op de server (spreek.js). Op een leerlingkaart staat dus nergens een antwoord,
// en ook geen knop naar de kaart van de ander. Alles werkt zonder JavaScript.

const C = require('./catalogus');
const S = require('./spreek');
const { bouw: { bijVak, h, i, pagina } } = require('./paginas');

const STIJL = '/css/spreek.css', { PRINTREGEL, wieBegint } = S;

// Waar staat deze opdracht? "plek" is het begin van alle adressen, "concept" is alleen gevuld in het beheer.
const vanBuiten = (item) => ({ plek: `/spreekles/${C.opId(item.id)?.versie === item.versie ? item.slug : item.versie}`, thuis: `/lesmateriaal/${item.slug}`, concept: null });
const vanConcept = (item) => ({ plek: `/voorvertoning/${item.id}/spreekles`, thuis: `/voorvertoning/${item.id}`, concept: `/admin.html#lespakket/${item.id}/bestanden` });
const conceptregel = (item, waar) => waar.concept && h`<p class="melding wproefdruk"><span><strong>${C.opId(item.id) ? 'Voorvertoning van je werkversie.' : 'Dit is een concept.'}</strong> Alleen jij ziet deze pagina.</span> <a href="${waar.concept}">Naar de bestanden in het beheer</a></p>`;

// ==================== DE KAART VAN EEN LEERLING ====================

// "Loon • £8 per uur" wordt een dik woord met de rest erachter
const regel = (tekst) => { const [kop, ...rest] = tekst.split(' • '); return h`<li>${rest.length ? h`<strong>${kop}<span class="verborgen">:</span></strong> ${rest.join(' • ')}` : tekst}</li>`; };
const lijst = (regels) => h`<ul class="sinfo">${regels.map(regel)}</ul>`;
// Bij "Een bericht voor de balie" ben je beller én baliemedewerker. Dan zetten we die twee uit elkaar, in de volgorde van de kaart.
function informatie(regels) {
  const begin = regels.findIndex((r) => r.startsWith('Jouw balie'));
  if (begin < 0) return regels.length > 0 && lijst(regels);
  let eind = begin + 1; while (/^Nr\. \d/.test(regels[eind] ?? '')) eind++;
  const beller = [...regels.slice(0, begin), ...regels.slice(eind)], vakken = [['Als beller', beller], ['Als baliemedewerker', regels.slice(begin, eind)]];
  return h`<div class="stwee">${(begin === 0 ? vakken.reverse() : vakken).map(([kop, r]) => h`<div class="svak"><h3>${kop}</h3>${lijst(r)}</div>`)}</div>`;
}
const tabel = (t) => h`<table class="stabel"><caption class="verborgen">De gegevens op jouw kaart</caption><thead><tr>${t.kolommen.map((k) => h`<th scope="col">${k}</th>`)}</tr></thead><tbody>${t.rijen.map(([eerste, ...rest]) => h`<tr><th scope="row">${eerste}</th>${rest.map((x) => h`<td>${x}</td>`)}</tr>`)}</tbody></table>`;

const VORM = { cirkel: (x, y) => h`<circle cx="${x}" cy="${y}" r="26"/>`, driehoek: (x, y) => h`<path d="M${x} ${y - 27}l29 53h-58z"/>`, vierkant: (x, y) => h`<rect x="${x - 25}" y="${y - 25}" width="50" height="50"/>` };
const rooster = (vlak, tekst) => h`<svg class="srooster" viewBox="0 0 244 244" role="img" aria-label="${tekst}"><path class="slijn" d="M2 2h240v240h-240zM82 2v240M162 2v240M2 82h240M2 162h240"/>${vlak.flatMap((rij, r) => rij.map((v, k) => v && VORM[v](42 + k * 80, 42 + r * 80)))}</svg>`;
const logo = (l) => h`<div class="stwee"><figure><figcaption>Dit is jouw logo</figcaption>${rooster(l.voorbeeld, l.tekstalternatief)}<p class="zacht">${l.tekstalternatief}</p></figure>
      <figure><figcaption>Het lege vak</figcaption>${rooster(l.leegTekenrooster, 'Een leeg vak van drie bij drie om in te tekenen.')}<p class="zacht">Teken op je printblad, of neem het vak over op papier.</p></figure></div>`;
function spel(s, letter) {
  const ander = letter === 'A' ? 'B' : 'A';
  return h`<div class="stwee"><div><h3>Jouw speelveld</h3><p>Start op de stip linksonder.</p><table class="sveld"><caption class="verborgen">Jouw speelveld van drie bij drie vakjes</caption><tbody>${s.letterveld.map((rij) => h`<tr>${rij.map((x) => (x === '•' ? h`<td class="sstart"><span aria-hidden="true"></span><span class="verborgen">start</span></td>` : h`<td>${x}</td>`))}</tr>`)}</tbody></table></div>
      <div><h3>Jouw route voor rol ${ander}</h3><ol class="sroute" aria-hidden="true">${[...s.routeVoorDeAnder.matchAll(/(\d)\s*([↑↓←→])/g)].map(([, n, p]) => h`<li>${n} <span>${p}</span></li>`)}</ol><p>${s.uitlegPijlen}</p>
      <fieldset class="sletters"><legend>De letters die jij vindt</legend>${Array.from({ length: s.aantalLegeAntwoordvakjes }, (_, n) => h`<label><span class="verborgen">Letter ${n + 1}</span><input type="text" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>`)}</fieldset><p class="zacht">Wat je hier invult, wordt niet bewaard.</p></div></div>`;
}

function kaart(item, wat, rechten, waar) {
  const k = S.kaart(item, wat), { letter, rol: r } = k, s = item.p.spreek;
  return pagina({ titel: `Rol ${letter}: ${item.titel} | English Hub`, beschrijving: `De kaart voor rol ${letter}.`, pad: `${waar.plek}/${wat}`, noindex: true, rechten, klas: 'wspreek', stijl: STIJL, actief: bijVak('Speaking'), inhoud: h`<div class="breed" id="spreekles">
    ${conceptregel(item, waar)}
    <header class="skop"><span class="sletter" aria-hidden="true">${letter}</span><div><p class="sopdracht">Opdracht ${s.nummer}: ${item.titel}</p><h1><span class="verborgen">Rol ${letter}: </span>${r.rolnaam}</h1></div></header>
    <p class="sbegin"><strong>${wieBegint(s, letter)}</strong> ${k.afspraak}</p>
    <div class="skaart">
      <section class="kaart sbreed" aria-labelledby="k-situatie"><h2 id="k-situatie">De situatie</h2><p>${k.situatie}</p></section>
      <section class="kaart sbreed" aria-labelledby="k-info"><h2 id="k-info">Jouw informatie</h2>${informatie(r.informatie)}${r.tabel && tabel(r.tabel)}${r.logo && logo(r.logo)}${r.spel && spel(r.spel, letter)}</section>
      <section class="kaart" aria-labelledby="k-stappen"><h2 id="k-stappen">Zo doe je het</h2><ol class="sstappen">${r.stappen.map((x) => h`<li>${x}</li>`)}</ol></section>
      <section class="kaart" aria-labelledby="k-zinnen"><h2 id="k-zinnen">Deze zinnen helpen je</h2><ul class="szinnen" lang="en">${r.taalsteun.map((x) => h`<li>${x}</li>`)}</ul></section>
      <section class="kaart" aria-labelledby="k-woorden"><h2 id="k-woorden">Woordhulp</h2><dl class="swoorden">${r.woordenhulp.map((w) => h`<div><dt>${w.nl}</dt><dd lang="en">${w.en}</dd></div>`)}</dl><p class="shulp">Versta je iets niet? Vraag: <strong lang="en">${k.hulpvraag}</strong></p></section>
      <section class="kaart sgelukt" aria-labelledby="k-gelukt"><h2 id="k-gelukt">Gelukt?</h2><p>${k.succescriterium}</p></section>
    </div>
    ${S.bestandVan(item, wat) && h`<p class="sdown"><a class="knop lijn" href="${waar.plek}/${wat}.pdf" download>${i('download')}Download deze kaart (pdf)</a></p>`}
  </div>` });
}

// ==================== VOOR DE DOCENT ====================

function docent(item, mag, rechten, waar) {
  const d = S.docent(item), { p } = item, s = p.spreek;
  return pagina({ titel: `${item.titel}: voor de docent | English Hub`, beschrijving: 'De docentaanwijzingen bij een spreekopdracht.', pad: `${waar.plek}/docent`, noindex: true, rechten, klas: 'wspreek', stijl: STIJL, actief: bijVak('Speaking'), inhoud: h`<div class="breed" id="spreekles">
    ${conceptregel(item, waar)}
    <p class="wterug"><a href="${waar.thuis}">${i('terug')}<span>Terug naar de opdracht</span></a></p>
    <h1>Voor de docent: <span lang="${item.taal}">${item.titel}</span></h1>
    <p class="wintro">Deze pagina is alleen voor jou. Laat hem niet op het bord zien: onderaan staan de controlepunten en de tweede ronde.</p>
    <p class="sbegin"><strong>${wieBegint(s)}</strong></p>
    <div class="knoppen sknoppen">${mag.print && h`<a class="knop" href="${waar.plek}/print.pdf" target="_blank" rel="noopener">${i('print')}Print voor twee<span class="verborgen"> (pdf, opent in een nieuw tabblad)</span></a>`}${['A', 'B'].map((x) => mag[`rol-${x.toLowerCase()}`] && h`<a class="knop lijn" href="${waar.plek}/rol-${x.toLowerCase()}" target="_blank" rel="noopener">Rol ${x}<span class="verborgen"> (opent in een nieuw tabblad)</span></a>`)}</div>
    ${mag.print && h`<p class="zacht">${PRINTREGEL}</p>`}
    <section class="wsectie" aria-labelledby="k-aanpak"><h2 id="k-aanpak">Lesaanpak</h2><p>${d.werkvorm}</p></section>
    <section class="wsectie" aria-label="Hulp en extra uitdaging"><div class="stwee"><div class="kaart"><h2>Hulp voor basis</h2><p>${d.basis}</p></div><div class="kaart"><h2>Extra uitdaging voor kader</h2><p>${d.kader}</p></div></div></section>
    ${p.fasen.length > 0 && h`<section class="wsectie" aria-labelledby="k-opbouw"><h2 id="k-opbouw">Opbouw in ${p.duur} minuten</h2><p>Dit is een richttijd voor de hele activiteit.</p><ol class="wfasen">${p.fasen.map((f) => h`<li><span class="wmin"><strong>${f.min}</strong> min</span><div><h3>${f.naam}</h3><p>${f.wat}</p></div></li>`)}</ol></section>`}
    <section class="wsectie" aria-labelledby="k-antw"><h2 id="k-antw">Controlepunten en tweede ronde</h2><p>Hier staan de oplossingen. Klik om ze te openen.</p>
      <details class="kaart sdicht"><summary>Controlepunten</summary><p>${d.controle}</p></details>
      <details class="kaart sdicht"><summary>Tweede ronde</summary><p>${d.ronde2}</p></details></section>
  </div>` });
}

const toon = (item, wat, mag, rechten, waar) => (wat === 'docent' ? docent(item, mag, rechten, waar) : kaart(item, wat, rechten, waar));

module.exports = { toon, vanBuiten, vanConcept };
