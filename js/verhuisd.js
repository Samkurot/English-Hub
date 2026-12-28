'use strict';

// English Hub: oude pagina's sturen door naar de nieuwe plek.
//
// Vroeger had de website een Teacher Hub en een Student Hub. Nu is de hele website voor docenten. Een oude link of een
// bladwijzer blijft werken: je komt vanzelf op de goede pagina, met hetzelfde niveau of dezelfde les.
//
// Op de schoolserver blijven deze pagina's staan zoals ze waren. Daar werken klassen met een account.
// Dit bestand staat bovenaan de pagina, in <body>. Zo zie je de oude pagina niet eerst nog even.

(() => {
  if (document.querySelector('script[src$="js/school.js"]')) return;   // de schoolserver
  const pagina = location.pathname.split('/').pop(), vraag = new URLSearchParams(location.search);
  const niveau = ['a1', 'a2', 'b1', 'b2'].includes(vraag.get('niveau')) ? `?niveau=${vraag.get('niveau')}` : '';

  const naar = {
    // teacher.html?les=pre-a1/to-be  ->  de docentpagina van die les
    'teacher.html': () => {
      const les = vraag.get('les')?.match(/^(?:pre-)?(a1|a2|b1|b2)\/([a-z0-9-]+)$/);
      if (les) return `materiaal.html?id=grammar/${les[1]}/${les[2]}`;
      return { '#grammatica': 'grammar.html', '#vaardigheden': 'resources.html' }[location.hash] ?? 'index.html';
    },
    'student.html': () => `resources.html${niveau}`,
    'lezen.html': () => `reading.html${niveau}`,
    'luisteren.html': () => `listening.html${niveau}`,
    'schrijven.html': () => `writing.html${niveau}`,
  }[pagina]?.();
  if (!naar) return;
  document.documentElement.hidden = true;
  location.replace(naar);   // zo werkt de terugknop van de browser ook gewoon
})();
