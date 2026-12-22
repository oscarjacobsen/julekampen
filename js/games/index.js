import * as Q from './quiz.js';
import * as T from './touch.js';
import * as C from './canvas.js';
// how: kort forklaring. kid: forklaring som leses høyt for de minste.
export const TASKS = [
  { id: 'smekk', name: 'Nissesmekk', icon: '🎅', secs: 30, run: T.smekk, how: 'Trykk på nissene som titter opp av pipa. La katten være i fred!', kid: 'Trykk på nissene! Ikke trykk på katten.' },
  { id: 'quiz', name: 'Julequizen', icon: '🧠', secs: 70, run: Q.quiz, how: 'Seks spørsmål. Riktig og raskt gir flest poeng.', kid: 'Hør på spørsmålet og trykk på riktig bilde.' },
  { id: 'fangst', name: 'Pakkefangst', icon: '🛷', secs: 35, run: C.fangst, how: 'Dra sleden og fang gavene. Styr unna steinene.', kid: 'Dra sleden og fang gavene!' },
  { id: 'finn', name: 'Finn nissen', icon: '🔍', secs: 35, run: T.finn, how: 'Én av figurene er annerledes. Finn den raskest mulig.', kid: 'Finn den som er annerledes!' },
  { id: 'grot', name: 'Rør i grøten', icon: '🥣', secs: 22, run: C.grot, how: 'Rør rundt og rundt i gryta så fort du kan.', kid: 'Rør rundt og rundt i grøten!' },
  { id: 'sant', name: 'Sant eller tull', icon: '🤔', secs: 60, run: Q.truth, how: 'Åtte påstander. Stemmer de, eller er det bare tull?', kid: 'Er det ja eller nei?' },
  { id: 'snoball', name: 'Snøballkrigen', icon: '❄️', secs: 35, run: C.snoball, how: 'Trykk der du vil kaste. De som er lengst unna gir mest. Ikke treff katten!', kid: 'Trykk på snømennene og kast snøball!' },
  { id: 'memory', name: 'Julememory', icon: '🃏', secs: 50, run: T.memory, how: 'Finn alle parene før tida går ut.', kid: 'Finn to som er like.' },
  { id: 'sang', name: 'Gjett julesangen', icon: '🎵', secs: 4 * Q.SONG_SECS + 1, run: Q.songs, how: 'Fire melodier spilles høyt. Hvilken sang er det?', kid: 'Hør på musikken. Hvilken sang er det?' },
  { id: 'lop', name: 'Reinsdyrløpet', icon: '🦌', secs: 20, run: T.lop, how: 'Trykk venstre, høyre, venstre, høyre så fort du kan.', kid: 'Trykk så fort du kan!' },
  { id: 'tegn', name: 'Tegnekampen', icon: '🎨', secs: 60, run: C.tegn, vote: true, how: 'Tegn det du får beskjed om. Etterpå stemmer alle på favoritten.', kid: 'Tegn en fin tegning!' },
  { id: 'reaksjon', name: 'Lyktevakta', icon: '🏮', secs: 40, run: T.reaksjon, how: 'Trykk i det øyeblikket lykta tennes. Ikke før!', kid: 'Trykk når lykta lyser!' },
  { id: 'rebus', name: 'Julerebus', icon: '🧩', secs: 65, run: Q.rebus, how: 'Bildene danner et ord. Hvilket?', kid: 'Hvem gjemmer seg i skyggen?' },
  { id: 'taarn', name: 'Gavetårnet', icon: '🎁', secs: 40, run: C.taarn, how: 'Trykk for å slippe gaven. Bygg tårnet så høyt du klarer.', kid: 'Trykk for å slippe gaven. Bygg et høyt tårn!' },
  { id: 'lys', name: 'Tenn lysene', icon: '🕯️', secs: 45, run: T.lys, how: 'Husk rekkefølgen lysene blinker i, og gjenta den.', kid: 'Se hvilket lys som blinker, og trykk på det samme.' },
  { id: 'tell', name: 'Kakeboksen', icon: '🍪', secs: 45, run: T.tell, how: 'Du får se kakene et lite øyeblikk. Hvor mange var det?', kid: 'Tell kakene. Hvor mange er det?' },
  { id: 'klokka', name: 'Midnattsklokka', icon: '🕛', secs: 35, run: C.klokka, how: 'Stopp viseren nøyaktig på tolv. Fem forsøk.', kid: 'Trykk når den røde viseren peker rett opp!' },
  { id: 'frost', name: 'Frostruta', icon: '🪟', secs: 25, run: C.frost, how: 'Gni bort frosten på vinduene så fort du kan.', kid: 'Gni bort frosten med fingeren!' },
  { id: 'sorter', name: 'Nissens verksted', icon: '🏭', secs: 30, run: T.sorter, how: 'Rød gave til venstre, grønn gave til høyre.', kid: 'Rød gave i rød sekk. Grønn gave i grønn sekk.' },
  { id: 'flukt', name: 'Sledeferden', icon: '🌟', secs: 40, run: C.flukt, how: 'Hold fingeren nede for å stige, slipp for å synke. Samle stjerner.', kid: 'Hold fingeren på skjermen for å fly opp!' },
];
export const OWN = { id: 'egne', name: 'Familiequizen', icon: '👨‍👩‍👧‍👦', secs: 80, run: Q.own, how: 'Spørsmål laget av familien selv.', kid: 'Hør på spørsmålet og velg et svar.' };
export const byId = (id) => (id === 'egne' ? OWN : TASKS.find((t) => t.id === id));
