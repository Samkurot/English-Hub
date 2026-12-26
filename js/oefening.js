// English Hub: een oefening die je opent vanuit de docentenbibliotheek.
//
// De oefening maakt zelf ook links, zoals "Alle lessen van A2". In de bibliotheek hoort bij een oefening maar één les.
// Een link naar een andere les wordt daarom een link terug naar de les. Links binnen de oefening blijven zoals ze zijn.

(function () {
  'use strict';
  const { terug, start } = document.documentElement.dataset;
  const EIGEN = new Set([start, 'schrijfopdracht.html', 'schrijfblad.html', 'fotos.html']);

  function kijkNa() {
    let eerste = true;
    for (const a of document.querySelectorAll('a[href]')) {
      const adres = new URL(a.getAttribute('href'), location.href);
      if (adres.origin !== location.origin || !adres.pathname.startsWith('/oefening/')) { if (a.classList.contains('knop') && a.dataset.thuis) eerste = false; continue; }
      if (EIGEN.has(adres.pathname.split('/').pop())) continue;
      a.href = terug;
      a.dataset.thuis = '1';
      if (a.id === 'alle-lessen') continue;
      // Eén knop terug is genoeg
      if (a.classList.contains('knop') && eerste) { a.replaceChildren('Terug naar de les'); eerste = false; } else if (a.classList.contains('knop')) a.hidden = true;
    }
  }
  kijkNa();
  new MutationObserver(kijkNa).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
}());
