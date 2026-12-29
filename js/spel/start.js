'use strict';

// English Hub: start het spel op spel.html. Dit bestand staat als laatste, want dan kennen we alle spellen.
Spel.start(document.getElementById('spel')).catch((fout) => { console.error(fout); document.getElementById('spel').replaceChildren(Spel.p(fout.dicht ?? 'Het laden lukt nu niet. Kijk of je internet hebt en laad de pagina opnieuw.')); });
