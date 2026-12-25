'use strict';

// English Hub: de lessen, de voortgang en de feedback van de leerling (mijn-lessen.html).
//   mijn-lessen.html               alle lessen
//   mijn-lessen.html#les/<nummer>  één les met alle onderdelen
//   mijn-lessen.html#voortgang     resultaten per vaardigheid en leerdoel
//   mijn-lessen.html#feedback      alle feedback van de docent

(() => {
  const { maak, icoon, t, vraag, tel, wanneer, datum, label, termijn, ACTIE } = School;
  const inhoud = document.getElementById('inhoud');
  let ik;

  const TABS = [['', 'My lessons'], ['voortgang', 'My progress'], ['feedback', 'Feedback']];
  const kopregel = (en, nl, hier) => maak('div', { class: 'werkkop' }, maak('h1', {}, t(en, nl)),
    maak('nav', { class: 'schakel tabs', 'aria-label': 'My work' }, TABS.map(([deel, naam]) => maak('a', { href: `mijn-lessen.html${deel && `#${deel}`}`, 'aria-current': deel === hier && 'page' }, naam))));
  const kaart = (kop, nl, ...kinderen) => maak('section', { class: 'kaart' }, maak('h2', {}, t(kop, nl)), kinderen);
  const onder = () => School.taalknop(ik);

  const PAGINAS = { voortgang: toonVoortgang, feedback: toonFeedback };
  async function route() {
    const [soort, id] = location.hash.slice(1).split('/');
    const delen = await (soort === 'les' ? toonLes(id) : (PAGINAS[soort] ?? toonLessen)());
    inhoud.replaceChildren(...delen.filter(Boolean), onder());
    document.title = `${inhoud.querySelector('h1').firstChild.textContent} - English Hub`;
  }


  // ==================== ALLE LESSEN ====================

  async function toonLessen() {
    const { verder, lessen, klassen, oefenen } = await vraag('GET', '/api/mijn');
    const open = (les) => ['new', 'progress', 'revision'].includes(les.stand) && !les.tijden.gesloten;
    const groepen = [
      ['To do', 'Nog te doen', lessen.filter(open)],
      ['Handed in', 'Ingeleverd', lessen.filter((les) => les.stand === 'submitted')],
      ['Completed', 'Klaar', lessen.filter((les) => les.stand === 'completed')],
      ['Closed', 'Gesloten', lessen.filter((les) => !open(les) && !['submitted', 'completed'].includes(les.stand))],
    ].filter(([, , lijst]) => lijst.length);
    const wacht = klassen.filter((k) => k.status === 'wacht');
    return [
      kopregel('My lessons', 'Mijn lessen', ''),
      verder && School.verderkaart(verder),
      wacht.length > 0 && maak('p', { class: 'waarschuwing' }, t(`Your teacher still has to let you in to ${wacht.map((k) => k.naam).join(' and ')}.`, 'Je docent moet je nog toelaten.')),
      ...groepen.map(([kop, nl, lijst]) => kaart(kop, nl, maak('ul', { class: 'takenlijst' }, lijst.map(School.lesrij)))),
      !lessen.length && maak('section', { class: 'kaart leegvak' }, maak('h2', {}, t('There are no lessons for you yet', 'Er staan nog geen lessen voor je klaar')), maak('p', {}, t(klassen.length ? 'Your teacher has not published a lesson yet. You can practise by yourself.' : 'Join your class first. Your teacher gives you a link or a code.', klassen.length ? 'Je docent heeft nog geen les klaargezet. Je kunt wel zelf oefenen.' : 'Doe eerst mee met je klas. Je krijgt een link of een code van je docent.')),
        maak('div', { class: 'knoppen' }, klassen.length ? maak('a', { class: 'knop', href: 'student.html' }, 'Practise') : maak('a', { class: 'knop', href: 'meedoen.html' }, 'Join a class'))),
      oefenen.length > 0 && kaart('My own practice', 'Zelf geoefend', maak('p', { class: 'zacht' }, t('Only you can see this.', 'Alleen jij ziet dit.')), maak('ul', { class: 'takenlijst' }, oefenen.map((o) => maak('li', {}, maak('div', { class: 'taak' }, maak('h3', {}, `${o.titel} · ${o.niveau}`),
        maak('p', { class: 'zacht' }, `${o.ondertitel} · ${o.status === 'bezig' ? School.hoeveel(o) : o.score !== null ? `${o.score} of ${o.max} points` : 'finished'}${o.opgeslagen ? ` · ${wanneer(o.opgeslagen)}` : ''}`)),
      maak('a', { class: 'knop lijn', href: `speler.html#werk/${o.id}` }, o.status === 'bezig' ? 'Continue' : 'View', maak('span', { class: 'verborgen' }, `: ${o.titel}`)))))),
      klassen.length > 0 && maak('p', { class: 'mijnklassen' }, t(`Your class: ${klassen.filter((k) => k.status === 'lid').map((k) => k.naam).join(', ') || 'none yet'}`, null), ' · ', maak('a', { class: 'link', href: 'meedoen.html' }, 'Join another class')),
    ];
  }


  // ==================== ÉÉN LES ====================

  async function toonLes(id) {
    const les = await vraag('GET', `/api/mijn/lessen/${id}`);
    const tijd = termijn(les.tijden, les.telaat);
    const { verplicht, extra } = les;
    const teller = verplicht.totaal ? verplicht : extra;
    return [
      maak('div', { class: 'werkkop' }, maak('div', {}, maak('a', { class: 'link terug', href: 'mijn-lessen.html' }, icoon('pijl'), 'My lessons'), maak('h1', {}, les.titel),
        maak('p', { class: 'taakkop' }, label(les.stand), ` ${les.klas}`, tijd && maak('span', {}, tijd[0])), tijd?.[1] && maak('p', {}, t('', tijd[1]))),
      ),
      (les.instructie || les.leerdoel) && maak('section', { class: 'kaart' }, les.leerdoel && maak('p', {}, maak('b', {}, 'Goal: '), les.leerdoel), les.instructie && maak('p', { class: 'opmerking' }, les.instructie)),
      maak('section', { class: 'kaart' }, maak('h2', {}, `${teller.klaar} of ${tel(teller.totaal, verplicht.totaal ? 'part' : 'extra part')} handed in`),
        maak('div', { class: 'vulbalk', role: 'presentation' }, maak('span', { style: `width: ${teller.totaal ? Math.round((teller.klaar / teller.totaal) * 100) : 0}%` })),
        maak('p', { class: 'zacht' }, t(`This shows how much you have done. It is not a score.${verplicht.totaal && extra.totaal ? ` Extra parts: ${extra.klaar} of ${extra.totaal}.` : ''}`, 'Dit laat zien hoeveel je hebt gedaan. Het is geen score.'))),
      maak('ol', { class: 'delenrij' }, les.delen.map((deel, i) => maak('li', { class: 'kaart' }, maak('span', { class: 'vakje' }, deel.stand === 'klaar' ? icoon('vink') : `${i + 1}`),
        maak('div', {}, maak('h2', {}, `${deel.titel} `, maak('span', { class: 'niveau' }, deel.niveau)), maak('p', { class: 'zacht' }, `${deel.ondertitel}${deel.verplicht ? '' : ' · Extra: you can choose'}`),
          maak('p', {}, maak('b', {}, School.standTekst(deel)), deel.opgeslagen && !deel.ingeleverd && maak('span', { class: 'zacht' }, ` · saved ${wanneer(deel.opgeslagen)}`), deel.telaat && deel.stand !== 'klaar' && maak('span', { class: 'telaat' }, ' · Late')),
          deel.uitslag && deel.uitslag.score !== null && maak('p', { class: 'score-regel' }, `Score: ${deel.uitslag.score} of ${deel.uitslag.max}${deel.pogingen > 1 ? ` · version ${deel.uitslag.poging}` : ''}`)),
        deel.actie === 'closed' ? maak('span', { class: 'straks' }, 'Closed') : maak('a', { class: `knop ${['view', 'feedback'].includes(deel.actie) ? 'lijn' : ''}`.trim(), href: School.naarDeel(deel) }, ACTIE[deel.actie][0], maak('span', { class: 'verborgen' }, `: ${deel.titel}`))))),
    ];
  }


  // ==================== VOORTGANG ====================

  const UITLEG = { Reading: 'Lezen', Writing: 'Schrijven', Grammar: 'Grammatica' };

  async function toonVoortgang() {
    const { rijtjes, lessen } = await vraag('GET', '/api/mijn/voortgang');
    const vaardigheden = [...new Set(rijtjes.map((r) => r.vaardigheid))];
    return [
      kopregel('My progress', 'Mijn voortgang', 'voortgang'),
      lessen.totaal > 0 && maak('ul', { class: 'telkaarten' }, [[lessen.klaar, 'completed', 'klaar'], [lessen.wacht, 'awaiting feedback', 'wacht op feedback'], [lessen.totaal - lessen.klaar - lessen.wacht, 'still to do', 'nog te doen']].map(([n, en, nl]) => maak('li', {}, maak('b', {}, `${n}`), maak('span', {}, t(`${n === 1 ? 'lesson' : 'lessons'} ${en}`, nl))))),
      !rijtjes.length && maak('section', { class: 'kaart leegvak' }, maak('h2', {}, t('There are no results yet', 'Er zijn nog geen resultaten')), maak('p', {}, t('Hand in your work. When your teacher shows the result, you see here what goes well and what you can practise.', 'Lever je werk in. Als je docent de uitslag laat zien, zie je hier wat goed gaat en wat je kunt oefenen.')), maak('div', { class: 'knoppen' }, maak('a', { class: 'knop', href: 'mijn-lessen.html' }, 'My lessons'))),
      ...vaardigheden.map((vaardigheid) => maak('section', { class: 'kaart' }, maak('h2', {}, t(vaardigheid, UITLEG[vaardigheid])), maak('div', { class: 'doelen' }, rijtjes.filter((r) => r.vaardigheid === vaardigheid).map(doelkaart)))),
      rijtjes.length > 0 && maak('p', { class: 'zacht' }, t('The level is the level of the exercise. One test does not tell you what your own level is.', 'Het niveau is het niveau van de oefening. Eén toets zegt niet wat jouw eigen niveau is.')),
    ];
  }

  // Eén leerdoel, met de resultaten van oud naar nieuw
  function doelkaart({ doel, niveau, soort, resultaten, volgendeStap, hulp }) {
    const laatste = resultaten.slice(-6);
    return maak('article', { class: 'doelkaart' }, maak('h3', {}, `${doel} `, maak('span', { class: 'niveau' }, niveau)),
      maak('ul', { class: 'balkjes' }, laatste.map((r) => maak('li', {}, maak('a', { href: `speler.html#werk/${r.pogingId}` }, `${datum(r.op)} · ${r.les}${r.poging > 1 ? ` (version ${r.poging})` : ''}`), maak('b', {}, `${r.goed} of ${r.totaal}${soort === 'schrijven' ? ' points' : ''}`),
        maak('span', { class: 'balkje', role: 'presentation' }, maak('span', { style: `width: ${Math.round((r.goed / r.totaal) * 100)}%` }))))),
      resultaten.length === 1 && maak('p', { class: 'zacht' }, t('This is your first result. After more work you can compare.', 'Dit is je eerste resultaat. Na meer werk kun je vergelijken.')),
      laatste.at(-1).opmerking && maak('p', { class: 'opmerking' }, maak('b', {}, 'Feedback: '), laatste.at(-1).opmerking),
      volgendeStap && maak('div', { class: 'volgendestap' }, maak('b', {}, t('Next step', 'Volgende stap')), maak('p', {}, volgendeStap)),
      hulp && maak('p', {}, maak('a', { class: 'link', href: hulp }, icoon('uitleg'), 'Read the explanation')));
  }


  // ==================== FEEDBACK ====================

  async function toonFeedback() {
    const { feedback } = await vraag('GET', '/api/mijn/feedback');
    return [
      kopregel('Feedback', 'Feedback van je docent', 'feedback'),
      !feedback.length && maak('section', { class: 'kaart leegvak' }, maak('h2', {}, t('There is no feedback yet', 'Er is nog geen feedback')), maak('p', {}, t('You see it here when your teacher has looked at your work.', 'Je ziet het hier als je docent je werk heeft nagekeken.'))),
      ...feedback.map((f) => maak('article', { class: 'kaart feedbackkaart' }, maak('p', { class: 'zacht' }, `${wanneer(f.op)} · ${f.les}${f.poging > 1 || f.actie === 'verbeter' ? ` · version ${f.poging}` : ''}`),
        maak('h2', {}, `${f.titel} `, maak('span', { class: 'niveau' }, f.niveau)), maak('p', { class: 'zacht' }, f.ondertitel),
        f.actie === 'verbeter' && maak('p', {}, label('revision')), f.score !== null && maak('p', { class: 'score-regel' }, `Score: ${f.score} of ${f.max}`),
        f.opmerking && maak('p', { class: 'opmerking' }, f.opmerking), f.volgendeStap && maak('div', { class: 'volgendestap' }, maak('b', {}, t('Next step', 'Volgende stap')), maak('p', {}, f.volgendeStap)),
        maak('div', { class: 'knoppen' }, maak('a', { class: 'knop lijn', href: `speler.html#werk/${f.pogingId}` }, 'Open', maak('span', { class: 'verborgen' }, `: ${f.titel}`)), maak('a', { class: 'link', href: `#les/${f.lesId}` }, 'Go to the lesson')))),
    ];
  }

  School.start('leerling', async (alles) => {
    ({ ik } = alles);
    await route();
    window.addEventListener('hashchange', () => { scrollTo(0, 0); route().then(() => inhoud.focus({ preventScroll: true })).catch((fout) => (fout.status === 401 ? School.naarInloggen() : inhoud.replaceChildren(School.foutkaart(fout, 'mijn-lessen.html')))); });
  });
})();
