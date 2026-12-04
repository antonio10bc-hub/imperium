// Campaña de Roma: cinco capítulos con mapa, nombres, ejércitos, héroes históricos, eventos y píldoras de historia propios.
// Se apoya en la partida normal (mismo generador, misma IA y la misma condición de victoria: derribar la fortaleza rival)
// y la ajusta con ganchos en S.campRun (los llaman game.js, map.js, ambient.js y behavior.js). El progreso se guarda en el navegador.
import * as THREE from 'three';
import { duckFor, sfx } from './audio.js';
import { addLandmarks } from './ambient.js';
import { setOwner, wallLevelLook } from './buildings.js';
import { CIVS, civIdx, civPick } from './civs.js';
import { applyRank, nearestEnemy, strike, unassign } from './combat.js';
import { DIFF, MD, MW, NEU, UNITS } from './config.js';
import { burst } from './effects.js';
import { banner, elapsed, fields, newGame } from './game.js';
import { forts, spots } from './map.js';
import { bfs, cellX, cellZ, nearestNode } from './nav.js';
import { part, world } from './render.js';
import { $, S, track } from './state.js';
import { SKINS, alive, followField, sel, setMax, sideState, spawnAt, spd, stepToward, units } from './units.js';

// ---------- Modelos propios ----------
const CP_SKIN = 0xffd2a0;
// elefante de guerra con torre (mira hacia +z, como el resto de tropas)
function cpElephant(P, T, gray = 0x8a8680, gray2 = 0x76726c, rider = true) {
  P(1, .8, 1.5, gray, 0, 1.05, 0); for (const [a, b] of [[-.32, -.5], [.32, -.5], [-.32, .5], [.32, .5]]) P(.3, .7, .3, gray2, a, .35, b);
  P(.62, .62, .5, gray, 0, 1.3, .92); P(.2, .75, .2, gray2, 0, .85, 1.2); for (const s of [-1, 1]) { P(.07, .07, .45, 0xf0e8d8, s * .2, .95, 1.28); P(.08, .55, .5, gray2, s * .38, 1.35, .78); }
  P(.14, .4, .14, gray2, 0, 1.05, -.8);
  if (!rider) return 2.2;
  P(1.06, .3, 1.02, T.c, 0, 1.38, -.1); P(.84, .46, .74, 0x8a5a34, 0, 1.68, -.15); P(.9, .08, .8, T.d, 0, 1.95, -.15);
  P(.3, .34, .24, T.c, 0, 2.15, -.15); P(.22, .22, .22, CP_SKIN, 0, 2.43, -.15); P(.05, .9, .05, 0x8a5a34, .2, 2.4, 0);
  return 2.75;
}
SKINS.elephant = (P, T) => cpElephant(P, T);
const CP_LM = {
  tent(g) { const c = 0xe8dcc0; part(g, 1.8, .9, 1.4, c, 0, .45, 0); part(g, 1.4, .4, 1.5, 0xd8ccb0, 0, 1.05, 0); part(g, .7, .3, 1.5, 0xc8bca0, 0, 1.35, 0); part(g, .06, 1.8, .06, 0x6a4224, .95, .9, .8); part(g, .5, .3, .05, 0xa8282a, 1.2, 1.6, .8); },
  stakes(g) { for (let k = 0; k < 7; k++) { const s = part(g, .22, 1.2 + (k % 2) * .3, .22, 0x8a5a34, -2.1 + k * .7, .6, (k % 2) * .3); s.rotation.x = .35; } part(g, 4.6, .14, .14, 0x6a4224, 0, .7, .1); },
};
const CP_GRAND = {
  lupa(g) {   // la loba capitolina con los gemelos sobre un pedestal de mármol
    const b = 0x9a6a30, b2 = 0x7a5224; part(g, 4.4, 1.6, 2.6, 0xe8e2d4, 0, .8, 0); part(g, 4.8, .3, 3, 0xd8d0bc, 0, 1.75, 0);
    for (const [x, z] of [[-1.2, -.35], [-1.2, .35], [1, -.35], [1, .35]]) part(g, .32, 1, .32, b2, x, 2.4, z);
    part(g, 2.8, .9, 1, b, 0, 3.3, 0); part(g, .8, .8, .8, b, 1.6, 3.95, 0); part(g, .55, .35, .45, b2, 2.15, 3.8, 0);
    for (const z of [-.22, .22]) part(g, .16, .34, .16, b2, 1.45, 4.5, z); part(g, 1, .22, .22, b2, -1.8, 3.6, 0).rotation.z = .5;
    for (const z of [-.3, .3]) { part(g, .36, .4, .36, 0xb87a3a, -.1, 2.1, z); part(g, .24, .24, .24, 0xb87a3a, -.1, 2.42, z); }
  },
  surus(g) {   // monumento de piedra al elefante de Aníbal, sobre un túmulo nevado
    for (const [x, z, s] of [[0, 0, 4.2], [1.6, 1, 2], [-1.8, -.8, 2.2]]) part(g, s, 1.1, s * .8, 0x8a8478, x, .55, z); part(g, 4.4, .25, 3.4, 0xf4f8fa, 0, 1.2, 0, false);
    const e = new THREE.Group(); e.position.set(0, 1.25, 0); e.scale.setScalar(2.4); g.add(e); cpElephant((...a) => part(e, ...a, true), null, 0x9a968c, 0x86827a, false);
  },
  alesia(g) {   // empalizada circular con dos torres de vigía (el cerco de César)
    const w = 0x8a5a34, w2 = 0x6a4224;
    for (let k = 0; k < 22; k++) { const a = k / 22 * 6.28; if (k % 11 === 5) continue; const s = part(g, .4, 2.2 + (k % 3) * .25, .4, w, Math.cos(a) * 4, 1.1, Math.sin(a) * 4); s.rotation.y = -a; }
    for (const s of [-1, 1]) { const x = s * 4.2; for (const [a, b] of [[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]]) part(g, .22, 4, .22, w2, x + a, 2, b); part(g, 1.8, .2, 1.8, w, x, 4, 0); part(g, 2, .5, 2, 0x9a7a4a, x, 4.6, 0); part(g, .08, 1.4, .08, w2, x, 5.4, 0); part(g, .7, .4, .05, 0xa8282a, x + .38, 5.8, 0); }
  },
  pharos(g) {   // el Faro de Alejandría: tres cuerpos y el fuego en lo alto
    const s = 0xe8e2d4, s2 = 0xd8d0bc; part(g, 4.4, .6, 4.4, s2, 0, .3, 0); part(g, 3.4, 4, 3.4, s, 0, 2.6, 0); part(g, 3.8, .3, 3.8, s2, 0, 4.7, 0);
    part(g, 2.2, 3, 2.2, s, 0, 6.3, 0); part(g, 2.5, .3, 2.5, s2, 0, 7.9, 0); part(g, 1.3, 1.8, 1.3, s, 0, 8.9, 0); part(g, 1, .9, 1, 0xffb030, 0, 10.2, 0, false); part(g, .5, .7, .5, 0xffe070, 0, 10.9, 0, false);
    for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) part(g, .4, .7, .4, 0xc8a040, x, 5.2, z);
  },
  colosseum(g) {   // anfiteatro en ruinas: un anillo de arcos, más alto por un lado y derrumbado por el otro
    const s = 0xd8cdb4, s2 = 0xc8bca4;
    for (let k = 0; k < 24; k++) { const a = k / 24 * 6.28, h = 1.2 + Math.max(0, Math.cos(a - .6)) * 5.2, r = 4.6; const p = part(g, .7, h, .9, s, Math.cos(a) * r, h / 2, Math.sin(a) * r * .8); p.rotation.y = -a;
      if (h > 3.5) { const t = part(g, 1.3, .5, .9, s2, Math.cos(a + .13) * r, h - .4, Math.sin(a + .13) * r * .8); t.rotation.y = -a - .13; } }
    part(g, 6.4, .2, 4.8, 0xc8b896, 0, .1, 0, false); for (const [x, z] of [[-1, 1], [1.4, -.6], [.2, 2]]) part(g, .9, .5, .7, s2, x, .25, z);
  },
};
addLandmarks(CP_LM, CP_GRAND, { tent: 1.3, stakes: 2.6, lupa: 2.8, surus: 2.6, alesia: 4.8, pharos: 2.6, colosseum: 5 });

// ---------- Capítulos ----------
// t: segundos de partida · los ejércitos se dan como [tipo, número, rango]
const CHAPTERS = [
  { title: 'LA LOBA Y LAS SIETE COLINAS', years: '753 – 390 a. C.', geo: 'afluentes', size: 'p', seed: 753, rival: 'galos', leader: 'BRENO', diff: 'easy', inc: .75, gold: 300,
    goal: 'Expulsa a los galos: derriba la fortaleza de Breno.',
    intro: ['Año 753 a. C. Según la leyenda, Rómulo traza con un arado el surco sagrado del Palatino, junto al Tíber. Dos siglos y medio después, Roma expulsa a su último rey, Tarquinio el Soberbio, y nace la República: dos cónsules elegidos cada año y un Senado de patricios.',
      'Año 390 a. C. Una horda de galos senones baja de los Alpes. Su caudillo, Breno, ha aplastado a las legiones junto al río Alia y marcha hacia la ciudad.',
      'Marco Furio Camilo, el general desterrado, vuelve a casa. Reúne a los romanos, defiende las siete colinas y lleva la guerra hasta el campamento galo.'],
    outro: 'Camilo es llamado «segundo fundador de Roma». La ciudad se rodea de la Muralla Serviana y, en el siglo siguiente, somete a latinos, etruscos y samnitas. Hacia el 270 a. C., toda Italia al sur del Po obedece a Roma.',
    towns: [['PALATINO', 'CAPITOLIO', 'AVENTINO', 'QUIRINAL', 'VIMINAL', 'ESQUILINO', 'CELIO', 'OSTIA', 'ALBA LONGA'], ['ALIA', 'VEYES', 'CLUSIUM', 'FIDENAS', 'TÍBUR', 'CERE', 'TARQUINIA', 'VOLSINIOS', 'SENA GÁLICA']],
    grand: ['lupa', 'land'], places: [['shrine', 'land', 2], ['columns', 'land', 1], ['haystack', 'land', 3], ['boat', 'water', 2]],
    me: { heroes: ['CAMILO'], army: [['sword', 6], ['bow', 3]] }, foe: { heroes: ['BRENO'], army: [['sword', 8, 1], ['horse', 3]], towns: 1 },
    neutral: { name: 'LATINOS', towns: 2, army: [['sword', 3], ['bow', 2]] },
    pills: [[15, 'SPQR', '«Senatus Populusque Romanus»: el Senado y el Pueblo de Roma. La firma de la República en estandartes, monedas y monumentos durante más de mil años.'],
      [140, 'LOS GANSOS DEL CAPITOLIO', 'Durante el asedio galo, los gansos sagrados de Juno graznaron al oír a los asaltantes que trepaban de noche y despertaron a la guarnición. Desde entonces, Roma los honró cada año.'],
      [300, 'VAE VICTIS', 'Breno pesó el oro del rescate con pesas trucadas y, ante las quejas, echó su espada en la balanza: «¡Ay de los vencidos!». Camilo respondió que Roma se salva con hierro, no con oro.'],
      [480, 'LAS SIETE COLINAS', 'Palatino, Capitolio, Quirinal, Viminal, Esquilino, Celio y Aventino. Las primeras aldeas de pastores ocupaban sus cimas, por encima de los pantanos del valle.'],
      [660, 'LA CLOACA MÁXIMA', 'Los reyes etruscos de Roma la construyeron hacia el 600 a. C. para desecar el pantano del Foro. Es una de las alcantarillas más antiguas del mundo y una parte sigue en uso.']],
    events: [[140, K => { K.say('¡ASALTO NOCTURNO!', 'LOS GALOS TREPAN HACIA TU FORTALEZA. LOS GANSOS DAN LA ALARMA', '#d83a4a'); K.march(K.army(1, [['sword', 6, 1]], K.edge(0)), 0); }],
      [300, K => { K.say('NO CON ORO, SINO CON HIERRO', 'CAMILO ARMA A LOS CIUDADANOS: OCHO LEGIONARIOS VETERANOS', '#3a6ad8'); K.army(0, [['sword', 8, 2]], K.front(0, 26)); }]] },

  { title: 'ANÍBAL ANTE LAS PUERTAS', years: '218 – 202 a. C.', geo: 'cordillera', size: 'n', seed: 218, rival: 'cartago', leader: 'ANÍBAL', diff: 'normal', inc: .88, gold: 280,
    goal: 'Frena la invasión cartaginesa y arrasa la fortaleza de Aníbal.',
    intro: ['Roma y Cartago se disputan el Mediterráneo. En la primera guerra púnica (264–241 a. C.), Roma, que nunca había tenido flota, aprende a luchar en el mar y le arrebata Sicilia.',
      'Año 218 a. C. Aníbal Barca parte de Hispania con unos 50.000 soldados, 9.000 jinetes y 37 elefantes de guerra. Cruza los Pirineos y, a las puertas del invierno, los Alpes.',
      'En Trebia, Trasimeno y Cannas destroza a los ejércitos romanos. Pero un joven general, Publio Cornelio Escipión, ha estudiado a su enemigo. Las montañas serán su tumba.'],
    outro: 'En Zama (202 a. C.), Escipión vence a Aníbal con la ayuda de la caballería númida y recibe el sobrenombre de «el Africano». En el 146 a. C., tras una tercera guerra, Cartago es arrasada. El Mediterráneo es ya «Mare Nostrum», nuestro mar.',
    towns: [['PLACENCIA', 'CREMONA', 'TREBIA', 'TRASIMENO', 'CANNAS', 'CAPUA', 'TARENTO', 'NOLA', 'SIRACUSA'], ['SAGUNTO', 'CARTAGO NOVA', 'ILIBERIS', 'ARELATE', 'TAURASIA', 'ÚTICA', 'ZAMA', 'HADRUMETO', 'GADES']],
    grand: ['surus', 'high'], places: [['shrine', 'peak', 2], ['menhirs', 'high', 1], ['tent', 'land', 3]],
    me: { heroes: ['ESCIPIÓN'], army: [['sword', 8], ['bow', 4], ['horse', 2]] }, foe: { heroes: ['ANÍBAL'], army: [['sword', 6], ['horse', 6, 1], ['bow', 2]], elephants: 4, towns: 2 },
    neutral: { name: 'TRIBUS ALPINAS', towns: 2, army: [['sword', 3], ['bow', 3]] },
    pills: [[20, 'LOS ELEFANTES DE ANÍBAL', 'De los 37 elefantes que cruzaron los Alpes casi todos murieron el primer invierno. Se dice que solo sobrevivió uno, Surus, la montura del propio Aníbal.'],
      [200, 'CANNAS, 216 a. C.', 'Aníbal cedió en el centro y cerró sus alas sobre ocho legiones. Murieron unos 50.000 romanos en una tarde: la maniobra aún se estudia en las academias militares.'],
      [340, 'FABIO, EL CONTEMPORIZADOR', 'Quinto Fabio Máximo evitó las batallas campales y desgastó a Aníbal con escaramuzas y hambre. Le llamaron «Cunctator», el que retrasa.'],
      [460, 'MASINISA', 'El rey númida Masinisa cambió de bando y puso sus jinetes al servicio de Escipión. En Zama, su caballería decidió la batalla.'],
      [640, 'CARTHAGO DELENDA EST', 'Catón el Viejo terminaba todos sus discursos en el Senado, hablase de lo que hablase, con la misma frase: «Cartago debe ser destruida».']],
    events: [[200, K => { K.say('¡LOS ELEFANTES CRUZAN LOS ALPES!', 'LA VANGUARDIA DE ANÍBAL MARCHA SOBRE TU FORTALEZA', '#d83a4a'); const at = K.front(1, 30); K.march([...K.elephants(1, 3, at), ...K.army(1, [['horse', 6, 1]], at)], 0); }],
      [460, K => { K.say('¡MASINISA SE UNE A ROMA!', 'OCHO JINETES NÚMIDAS A TUS ÓRDENES', '#3a6ad8'); K.army(0, [['horse', 8, 1]], K.front(0, 30)); }]] },

  { title: 'ALESIA', years: '58 – 52 a. C.', geo: 'bosque', size: 'n', seed: 52, rival: 'galos', leader: 'VERCINGETÓRIX', diff: 'normal', inc: 1, gold: 260,
    goal: 'Resiste en el bosque y toma la fortaleza de Vercingetórix.',
    intro: ['Año 58 a. C. Cayo Julio César, procónsul y deudor de media Roma, entra en la Galia con seis legiones. En seis años conquista un territorio más grande que Italia.',
      'Año 52 a. C. El joven rey arverno Vercingetórix consigue lo que nadie había logrado: unir a las tribus galas contra Roma. Quema sus propias aldeas para matar de hambre a las legiones.',
      'César lo persigue por los bosques hasta el oppidum de Alesia. Pero el galo no está solo: de toda la Galia llegan guerreros a socorrerlo.'],
    outro: 'Vercingetórix se rinde y arroja sus armas a los pies de César. La Galia es romana. Tres años después, César cruza el Rubicón con una legión —«alea iacta est», la suerte está echada— y estalla la guerra civil que acabará con la República.',
    towns: [['NARBONA', 'VESONTIO', 'AGEDINCO', 'BIBRACTE', 'LUTECIA', 'SAMAROBRIVA', 'DUROCORTORO', 'LUGDUNO', 'GENABO'], ['GERGOVIA', 'AVARICO', 'UXELODUNO', 'NOVIODUNO', 'DECECIA', 'ANDEMATUNO', 'VELAUNODUNO', 'BIBRAX', 'MONTE AUXOIS']],
    grand: ['alesia', 'land'], places: [['totem', 'clearing', 2], ['tent', 'land', 3], ['stakes', 'land', 3]],
    me: { heroes: ['JULIO CÉSAR'], army: [['sword', 8, 3, 'LEGIO X'], ['bow', 4], ['horse', 2], ['ram', 1]] }, foe: { heroes: ['VERCINGETÓRIX'], army: [['sword', 12, 1], ['bow', 6], ['horse', 2]], towns: 1, wall: 1 },
    neutral: { name: 'GERMANOS', towns: 3, army: [['sword', 4, 1], ['horse', 2]] },
    pills: [[20, 'LA DÉCIMA LEGIÓN', 'La legión favorita de César. Al desembarcar en Britania, su aquilífero saltó el primero al agua con el águila para avergonzar a los que dudaban.'],
      [170, 'DE BELLO GALLICO', 'César escribió él mismo la crónica de la guerra, hablando de sí mismo en tercera persona. Era también propaganda para el público de Roma.'],
      [330, 'EL EJÉRCITO DE SOCORRO', 'César habla de 250.000 galos acudiendo a liberar Alesia. Los historiadores creen que eran bastantes menos, pero aun así superaban a los romanos.'],
      [480, 'LA DOBLE EMPALIZADA', 'César levantó unos 15 km de muro hacia la ciudad y otros 21 km hacia fuera, con fosos inundados, estacas afiladas y trampas que sus soldados llamaban «lirios».'],
      [640, 'JINETES GERMANOS', 'César contrató jinetes germanos de más allá del Rin. En Alesia, su carga rompió a la caballería gala en el momento decisivo.']],
    events: [[330, K => { K.say('¡EL EJÉRCITO DE SOCORRO!', 'MILES DE GALOS LLEGAN DESDE FUERA: PROTEGE TU FORTALEZA', '#d83a4a'); const at = K.edge(0, true); K.march([K.hero(1, 'VERCASIVELAUNO', at), ...K.army(1, [['sword', 12], ['horse', 6], ['bow', 4]], at)], 0); }],
      [640, K => { K.say('JINETES GERMANOS', 'MERCENARIOS DE MÁS ALLÁ DEL RIN LUCHAN POR CÉSAR', '#3a6ad8'); K.army(0, [['horse', 8, 2]], K.front(0, 28)); }]] },

  { title: 'ACTIUM Y EL NILO', years: '44 – 30 a. C.', geo: 'delta', size: 'n', seed: 31, rival: 'egipto', leader: 'MARCO ANTONIO', diff: 'normal', inc: 1.08, gold: 260,
    goal: 'Persigue a Antonio y Cleopatra por el delta y toma su fortaleza.',
    intro: ['Idus de marzo del 44 a. C.: Julio César cae apuñalado en el Senado. Su heredero, Octavio, de solo dieciocho años, y su lugarteniente, Marco Antonio, se reparten el mundo romano.',
      'Antonio se instala en Alejandría junto a Cleopatra VII, la última reina de la dinastía ptolemaica, y reparte provincias romanas entre sus hijos. Para Roma, es un traidor.',
      'En el 31 a. C., la flota de Octavio, mandada por su amigo Agripa, vence en Actium. Queda la última batalla: el delta del Nilo.'],
    outro: 'Antonio y Cleopatra se quitan la vida en Alejandría. Egipto pasa a ser propiedad personal de Octavio, que en el 27 a. C. recibe del Senado el título de Augusto. La República ha muerto: nace el Imperio, y con él la Pax Romana, dos siglos de paz casi continua.',
    towns: [['ACTIUM', 'PELUSIO', 'CANOPO', 'NAUCRATIS', 'SAIS', 'BUTO', 'BUBASTIS', 'TANIS', 'PARETONIO'], ['MENFIS', 'HELIÓPOLIS', 'GIZA', 'LEONTÓPOLIS', 'ABIDOS', 'DENDERA', 'TEBAS', 'ASUÁN', 'FILAE']],
    grand: ['pharos', 'bank'], places: [['hut', 'bank', 3], ['boat', 'water', 3], ['pyramid', 'land', 1], ['columns', 'land', 1]],
    me: { heroes: ['OCTAVIO', 'AGRIPA'], army: [['sword', 8], ['bow', 6], ['horse', 2], ['catapult', 1]], towns: 1 }, foe: { heroes: ['MARCO ANTONIO', 'CLEOPATRA'], army: [['sword', 10, 1], ['bow', 6], ['horse', 6]], towns: 2, wall: 1 },
    neutral: { name: 'NÓMADAS', towns: 2, army: [['horse', 3], ['bow', 3]] },
    pills: [[20, 'ALEJANDRÍA', 'Fundada por Alejandro Magno en el 331 a. C., tenía la mayor biblioteca del mundo antiguo y el Faro, una de las siete maravillas, de más de cien metros de altura.'],
      [240, 'LA HUIDA DE ACTIUM', 'En plena batalla de Actium, las sesenta naves de Cleopatra izaron velas y se marcharon. Antonio abandonó a su flota para seguirla.'],
      [430, 'LEGIONES SIN GENERAL', 'Tras Actium, las legiones de Antonio esperaron una semana a su general. Al ver que no volvía, se pasaron a Octavio casi sin combatir.'],
      [600, 'CLEOPATRA', 'Hablaba al menos nueve lenguas y fue la primera de su dinastía, de origen macedonio, que aprendió egipcio. Vivió más cerca de nuestra época que de la construcción de la Gran Pirámide.'],
      [760, 'EL MES DE AGOSTO', 'El Senado cambió el nombre del mes «sextilis» por «augustus» en honor del primer emperador. Julio ya llevaba el de César.']],
    events: [[240, K => { const c = K.named('CLEOPATRA'); if (!c) return; K.say('¡CLEOPATRA SE RETIRA!', 'SUS NAVES HUYEN Y PARTE DE SU EJÉRCITO LA SIGUE', '#e8c870');
        const near = units.filter(u => u.side === 1 && u !== c && u.type !== 'hero' && !u.def.siege && u.pos.distanceTo(c.pos) < 22).slice(0, 6); K.leave([c, ...near], K.edge(1)); }],
      [430, K => { const l = units.filter(u => u.side === 1 && u.type === 'sword' && !u.cmp).slice(0, 6); if (!l.length) return; K.say('¡LAS LEGIONES DE ANTONIO SE PASAN A OCTAVIO!', `${l.length} SOLDADOS RIVALES AHORA SON TUYOS`, '#3a6ad8'); for (const u of l) K.turn(u, 0); }]] },

  { title: 'EL OCASO DE OCCIDENTE', years: '395 – 476 d. C.', geo: 'ruinas', size: 'n', seed: 451, rival: 'mongoles', rivalName: 'HUNOS', leader: 'ATILA', diff: 'hard', inc: 1.12, gold: 280,
    goal: 'Detén a la horda de Atila y destruye su campamento.',
    intro: ['Han pasado cuatro siglos. En el 395 el Imperio se parte en dos: Oriente, gobernado desde Constantinopla, y Occidente, cada vez más débil. En el 410, los visigodos de Alarico saquean Roma, algo que no ocurría desde Breno.',
      'Año 451. Atila, rey de los hunos, el «azote de Dios», cruza el Rin con una horda de jinetes y pueblos sometidos y arrasa las ciudades de la Galia.',
      'El general Flavio Aecio, «el último de los romanos», reúne las legiones que quedan y pide ayuda a un antiguo enemigo: Teodorico, rey de los visigodos.'],
    outro: 'En los Campos Cataláunicos, Atila es detenido por primera vez. Muere dos años después. Pero Occidente ya no se recupera: en el 476, el caudillo Odoacro depone al último emperador, un niño llamado Rómulo Augústulo, y envía las insignias imperiales a Constantinopla. El Imperio de Oriente resistirá casi mil años más, hasta 1453.',
    towns: [['AURELIANO', 'CATALAUNO', 'TRECAS', 'LUTECIA', 'TOLOSA', 'ARELATE', 'LUGDUNO', 'AUGUSTODUNO', 'MASILIA'], ['DIVODURO', 'TRÉVERIS', 'COLONIA', 'MOGONTIACO', 'ARGENTORATO', 'BORBETOMAGO', 'DUROCORTORO', 'AQUINCO', 'NAISO']],
    grand: ['colosseum', 'land'], places: [['columns', 'land', 3], ['statue', 'land', 2], ['tent', 'land', 2]],
    me: { heroes: ['FLAVIO AECIO'], army: [['sword', 10, 1], ['bow', 6], ['horse', 4]], towns: 1 }, foe: { heroes: ['ATILA'], army: [['horse', 14, 1], ['harcher', 10], ['sword', 6]], towns: 3, wall: 2 },
    neutral: { name: 'BAGAUDAS', towns: 2, army: [['sword', 3], ['bow', 2], ['horse', 1]] },
    pills: [[20, 'DOS IMPERIOS', 'Teodosio I fue el último emperador que gobernó todo el Imperio. A su muerte, en el 395, lo dividió entre sus hijos: Arcadio en Oriente y Honorio en Occidente.'],
      [150, 'ALARICO, 410', 'Los visigodos de Alarico saquearon Roma durante tres días. San Agustín escribió «La ciudad de Dios» para responder a quienes culpaban del desastre al abandono de los viejos dioses.'],
      [340, 'ATILA Y EL PAPA', 'En el 452, el papa León I salió al encuentro de Atila junto al río Mincio y lo convenció de no atacar Roma. Nadie sabe qué le dijo.'],
      [540, 'VÁNDALOS', 'En el 455, los vándalos de Genserico saquearon Roma durante catorce días. De ellos viene la palabra «vandalismo».'],
      [740, 'BIZANCIO', 'El Imperio romano de Oriente, que hoy llamamos bizantino, siguió en pie hasta 1453. Sus habitantes nunca dejaron de llamarse a sí mismos «romanos».']],
    events: [[150, K => { K.say('¡LLEGAN LOS VISIGODOS!', 'TEODORICO SE UNE A AECIO CONTRA LOS HUNOS', '#3a6ad8'); const at = K.edge(0); K.hero(0, 'TEODORICO', at, 2); K.army(0, [['sword', 8, 1], ['horse', 4], ['bow', 4]], at, 2); }],
      [340, K => { K.say('¡LA HORDA DE ATILA!', 'UNA OLA DE JINETES CABALGA HACIA TU FORTALEZA', '#d83a4a'); K.march(K.army(1, [['horse', 12, 1], ['harcher', 8]], K.front(1, 30)), 0); }],
      [540, K => { const t = spots.findIndex(s => s.kind === 'town' && s.owner === 0); if (t < 0) return; K.say('¡LOS VÁNDALOS!', 'SAQUEADORES ASALTAN TUS PUEBLOS', '#d83a4a');
        const s = spots[t], a = Math.atan2(MD / 2 - s.z, MW / 2 - s.x); for (const u of K.army(NEU, [['sword', 5, 1], ['horse', 3]], [s.x + Math.cos(a) * 24, s.z + Math.sin(a) * 24])) { u.raid = 0; u.raidAt = t; } }]] },
];

// ---------- Progreso ----------
const CP_KEY = 'imperium-campaign-roma';
let cpDone = [];
const cpLoad = () => { try { cpDone = JSON.parse(localStorage.getItem(CP_KEY)) || []; } catch (e) {} };   // se relee al abrir la lista (otra pestaña pudo avanzar)
const cpSave = () => { try { localStorage.setItem(CP_KEY, JSON.stringify(cpDone)); } catch (e) {} };
const cpOpen = i => i === 0 || !!cpDone[i - 1];   // un capítulo se abre al ganar el anterior

// ---------- Partida de campaña ----------
let cpPrefs = null, cpCivName = null;
function cpRestoreCiv() { if (cpCivName) { cpCivName.civ.name = cpCivName.name; cpCivName = null; } }
// lanza el capítulo i: fija mapa, civilizaciones y dificultad sin tocar las preferencias del menú (vuelven al salir)
function cpStart(i) {
  const ch = CHAPTERS[i];
  if (!cpPrefs) cpPrefs = { scen: S.wantScen, size: S.mapSize, players: S.players, diff: S.diff, c0: civPick[0], c1: civPick[1], code: S.codeSeed };
  cpRestoreCiv();
  S.campRun = cpRun(i, ch);
  S.wantScen = ch.geo; S.mapSize = ch.size; S.players = 2; S.diff = ch.diff; S.codeSeed = null; civPick[0] = 'roma'; civPick[1] = ch.rival;
  $('camp').hidden = true; $('brief').hidden = true; $('pill').hidden = true; cpHush();
  track('campaign_start', { chapter: i + 1 });
  S.campLaunch = true; S.pendingStart = true; newGame(ch.seed);
}
function cpExit() {
  cpRestoreCiv(); $('pill').hidden = true; cpHush();
  if (cpPrefs) { const p = cpPrefs; S.wantScen = p.scen; S.mapSize = p.size; S.players = p.players; S.diff = p.diff; civPick[0] = p.c0; civPick[1] = p.c1; S.codeSeed = p.code; cpPrefs = null; }
  S.campRun = null;
}
// conductas propias de las tropas del guion (u.cmp): mantener un puesto, marchar hacia una fortaleza o retirarse del mapa
const cpGone = [];
function cpUnit(u, dt) {
  const c = u.cmp;
  if (c.kind === 'leave') {
    c.g.f ||= bfs([c.g.dest]);
    if (c.g.f[u.node] <= 2 || !followField(u, c.g.f, dt)) cpGone.push(u);
    return true;
  }
  if ((u.think -= dt) <= 0) { u.think = .35; const e = nearestEnemy(u, u.def.aggro + 2); u.enemy = e && (c.kind !== 'hold' || Math.hypot(e.pos.x - c.g.x, e.pos.z - c.g.z) < c.g.r) ? e : null; }
  if (alive(u.enemy) && strike(u, u.enemy, dt)) return true;
  if (c.kind === 'march') {
    const f = fields[c.g.k];
    if (f[u.node] <= 14) { if (u.side === NEU) u.cmp = { kind: 'hold', g: { x: u.pos.x, z: u.pos.z, r: 16 }, px: u.pos.x, pz: u.pos.z }; else u.cmp = null; return true; }   // al llegar, la IA del bando toma el mando
    followField(u, f, dt); return true;
  }
  const d = Math.hypot(u.pos.x - c.px, u.pos.z - c.pz);   // mantener el puesto: vuelven a su sitio cuando no hay enemigos cerca
  if (d > .5 && (d > 6 || !stepToward(u, c.px, c.pz, spd(u) * .8, dt))) followField(u, c.g.f ||= bfs([nearestNode(c.px, c.pz)]), dt);
  return true;
}
S.cmpUnit = cpUnit;
function cpVanish(u) {
  if (u.dead) return; u.dead = true; const i = units.indexOf(u); if (i >= 0) units.splice(i, 1);
  sel.delete(u); for (const e of [...u.escort]) unassign(e); unassign(u); if (u.home) u.home.guards--; world.remove(u.g);
  burst(u.pos, [0xffffff, 0xd8d0bc], 6, 1.5, 2, .4, .16);
}
function cpRun(i, ch) {
  const fired = new Set(), named = [];
  const say = (t, sub, col) => { banner(t, sub, col); sfx(col === '#d83a4a' ? 'alarm' : 'hero'); };
  // punto a d casillas de la fortaleza del bando sd, hacia la otra (lat: desplazamiento lateral)
  const front = (sd, d, lat = 0) => { const a = forts[sd], b = forts[1 - sd], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L; return [a.x + ux * d - uz * lat, a.z + uz * d + ux * lat]; };
  // borde del mapa detrás de la fortaleza del bando sd (o arriba/abajo, a su lado, con top)
  const edge = (sd, top = false) => { const f = forts[sd]; if (top) { const z = f.z < MD / 2 ? MD - 10 : 10; return [f.x + (MW / 2 - f.x) * .35, z]; } return [f.x < MW / 2 ? 8 : MW - 8, f.z]; };
  const titled = (u, t) => { u.title = t; return u; };
  function army(side, list, at, civ = side) {
    const out = []; let k = 0; const total = list.reduce((a, l) => a + l[1], 0), cols = Math.ceil(Math.sqrt(total));
    for (const [type, n, rank = 0, title] of list) for (let j = 0; j < n; j++, k++) {
      const x = at[0] + (k % cols - cols / 2) * 1.4, z = at[1] + (Math.floor(k / cols) - cols / 2) * 1.4, nd = nearestNode(x, z);
      const u = spawnAt(side, type, cellX(nd), cellZ(nd), Math.random() * 6.28, side === NEU ? side : civ);
      if (rank) { u.rank = rank; setMax(u); u.hp = u.maxHp; applyRank(u); }
      if (title) u.tag = title; out.push(u);
    }
    return out;
  }
  function hero(side, name, at, civ = side) {
    const nd = nearestNode(at[0], at[1]), u = spawnAt(side, 'hero', cellX(nd), cellZ(nd), 0, civ);
    u.def = { ...u.def, hp: Math.round(u.def.hp * 1.25), dmg: u.def.dmg * 1.1 }; setMax(u); u.hp = u.maxHp; titled(u, name); u.bounty = 150;
    named.push({ u, side, name, told: false }); burst(u.pos, [0xffd23f, 0xffffff], 16, 3, 5, .9, .24);
    return u;
  }
  function elephants(side, n, at) {
    const out = [];
    for (let k = 0; k < n; k++) { const nd = nearestNode(at[0] + (k - n / 2) * 2.6, at[1] - 3), u = spawnAt(side, 'titan', cellX(nd), cellZ(nd), 0, side, 'elephant');
      u.def = { ...UNITS.titan, name: 'ELEFANTE', hp: 1100, dmg: 30, speed: 2.7, aggro: 9, vs: { sword: 1.3, horse: 1.3 } }; setMax(u); u.hp = u.maxHp; titled(u, 'ELEFANTE'); out.push(u); }
    return out;
  }
  const march = (list, k) => { const g = { k }; for (const u of list) u.cmp = { kind: 'march', g }; return list; };
  const leave = (list, at) => { const g = { dest: nearestNode(at[0], at[1]) }; for (const u of list) { u.cmp = { kind: 'leave', g }; sel.delete(u); } };
  const turn = (u, side) => { const v = spawnAt(side, u.type, u.pos.x, u.pos.z, Math.atan2(u.fwd.x, u.fwd.z)); if (u.rank) { v.rank = u.rank; setMax(v); v.hp = v.maxHp; applyRank(v); } burst(v.pos, [0xffffff, 0x8ad8f0], 10, 2, 3, .6, .2); cpVanish(u); return v; };
  const namedOf = n => named.find(e => e.name === n && !e.u.dead)?.u || null;
  const K = { say, front, edge, army, hero, elephants, march, leave, turn, named: namedOf };
  const towns = () => spots.filter(s => s.kind === 'town' && !s.camp && !s.keep && !s.watch && !s.fortified);
  const byDist = (sd, l) => l.slice().sort((a, b) => Math.hypot(a.x - forts[sd].x, a.z - forts[sd].z) - Math.hypot(b.x - forts[sd].x, b.z - forts[sd].z));
  return {
    ch, i,
    // nombres históricos: los pueblos de tu mitad llevan los de Roma y los de la otra mitad, los del rival
    names(sp, fs) {
      const T = sp.filter(s => s.kind === 'town'), mine = T.filter(s => Math.hypot(s.x - fs[0].x, s.z - fs[0].z) <= Math.hypot(s.x - fs[1].x, s.z - fs[1].z));
      const lists = [[...ch.towns[0]], [...ch.towns[1]]];
      for (const s of byDist(0, T)) { const l = lists[mine.includes(s) ? 0 : 1]; if (!l.length) continue; const n = l.shift();
        s.name = s.keep ? 'CIUDADELA DE ' + n : s.camp ? 'CAMPAMENTO ' + n : s.watch ? 'ATALAYA DE ' + n : n; }
    },
    built() {
      fired.clear(); named.length = 0; cpGone.length = 0;
      if (ch.rivalName) { const c = CIVS[civIdx[1]]; cpCivName = { civ: c, name: c.name }; c.name = ch.rivalName; }
      civIdx[2] = CIVS.findIndex(c => c.id === 'vikingos');   // aliados: visigodos con el aspecto de los pueblos del norte
      sideState[0].gold = ch.gold; if (sideState[1].ai) sideState[1].ai.inc = ch.inc;
      const me = ch.me, foe = ch.foe;
      me.heroes.forEach((n, k) => hero(0, n, front(0, 30, (k - (me.heroes.length - 1) / 2) * 4)));
      army(0, me.army, front(0, 26));
      foe.heroes.forEach((n, k) => hero(1, n, front(1, 32, (k - (foe.heroes.length - 1) / 2) * 4)));
      army(1, foe.army, front(1, 28));
      if (foe.elephants) elephants(1, foe.elephants, front(1, 34, 6));
      if (foe.wall) { spots[1].wallLvl = foe.wall; wallLevelLook(forts[1], foe.wall); }
      for (const s of byDist(1, towns()).slice(0, foe.towns || 0)) setOwner(s, 1);
      for (const s of byDist(0, towns()).slice(0, me.towns || 0)) setOwner(s, 0);
      // neutrales: guardan los pueblos libres más céntricos; hay que vencerlos para conquistarlos
      const N = ch.neutral, mid = towns().filter(s => s.owner < 0).sort((a, b) => Math.abs(a.x - MW / 2) - Math.abs(b.x - MW / 2)).slice(0, N.towns);
      for (const s of mid) { s.cg = true; const g = { x: s.x, z: s.z, r: 15 }, l = army(NEU, N.army, [s.x, s.z + 1]);
        l.forEach((u, k) => { const a = k / l.length * 6.28; u.home = s; s.guards = (s.guards || 0) + 1; u.tag = N.name; u.cmp = { kind: 'hold', g, px: s.x + Math.cos(a) * 4.5, pz: s.z + Math.sin(a) * 4.5 }; }); }
    },
    begin() { say(`CAPÍTULO ${['I', 'II', 'III', 'IV', 'V'][i]}`, ch.title, '#e8c870'); },
    tick() {
      for (const [t, fn] of ch.events) if (elapsed >= t && !fired.has(fn)) { fired.add(fn); try { fn(K); } catch (e) { console.error(e); } }
      for (const [t, title, text] of ch.pills) if (elapsed >= t && !fired.has(title)) { fired.add(title); cpPill(title, text); }
      for (const e of named) if (e.u.dead && !e.told) { e.told = true; if (!cpGone.includes(e.u)) say(`¡HA CAÍDO ${e.name}!`, e.side === 0 ? 'ROMA PIERDE A UNO DE SUS GENERALES' : 'EL ENEMIGO PIERDE A SU CAUDILLO', e.side === 0 ? '#d83a4a' : '#3a6ad8'); }
      while (cpGone.length) cpVanish(cpGone.pop());
    },
    end(win) {
      $('pill').hidden = true;
      const last = i === CHAPTERS.length - 1, box = $('endCamp');
      if (win) { cpDone[i] = true; cpSave(); track('campaign_win', { chapter: i + 1 }); }
      box.innerHTML = win ? `<p><b class="b">${last ? '¡CAMPAÑA COMPLETADA!' : 'EPÍLOGO'}</b></p><p>${ch.outro}</p>` : '<p>Roma no puede caer así. Reúne de nuevo a tus legiones.</p>';
      const btn = (id, txt, alt) => `<button type="button" id="${id}"${alt ? ' class="alt"' : ''}>${txt}</button>`;
      box.innerHTML += win ? (last ? btn('cpMenu', 'MENÚ PRINCIPAL') : btn('cpMenu', 'MENÚ PRINCIPAL', true) + btn('cpNext', 'SIGUIENTE CAPÍTULO')) : btn('cpMenu', 'MENÚ PRINCIPAL', true) + btn('cpRetry', 'REINTENTAR');
      $('cpMenu').onclick = () => newGame(1 + Math.floor(Math.random() * 99999));
      if ($('cpNext')) $('cpNext').onclick = () => cpBrief(i + 1);
      if ($('cpRetry')) $('cpRetry').onclick = () => cpStart(i);
      cpHush(); if (win) setTimeout(() => { if (S.campRun?.i === i && !$('end').hidden) { sfx('tale'); setTimeout(() => cpSpeak([last ? 'Campaña completada.' : 'Epílogo.', ch.outro]), 1100); } }, 3200);   // tras la fanfarria de victoria
    },
    exit: cpExit,
  };
}
// ---------- Narrador ----------
// voz del navegador (Web Speech) en español para la presentación, el epílogo y las píldoras; la música baja mientras habla
let cpVoiceOn = true; try { cpVoiceOn = localStorage.getItem('imperium-voz') !== '0'; } catch (e) {}
const cpCanSpeak = () => 'speechSynthesis' in window;
const cpPickVoice = () => { const v = window.speechSynthesis.getVoices(); return v.find(x => /^es[-_]ES/i.test(x.lang)) || v.find(x => /^es/i.test(x.lang)) || null; };
function cpHush() { if (cpCanSpeak()) try { window.speechSynthesis.cancel(); } catch (e) {} duckFor(0); }
function cpSpeak(texts) {
  cpHush(); if (!cpVoiceOn || !S.soundOn || !cpCanSpeak()) return;
  const v = cpPickVoice();
  texts.forEach((t, k) => { const u = new window.SpeechSynthesisUtterance(t); u.lang = 'es-ES'; if (v) u.voice = v; u.rate = .95; u.pitch = .9;
    u.onstart = () => duckFor(40); if (k === texts.length - 1) u.onend = () => duckFor(0); window.speechSynthesis.speak(u); });
}
function cpVoiceBtn() { const b = $('briefVoice'); if (!b) return; b.hidden = !cpCanSpeak(); b.textContent = cpVoiceOn ? '🔊 NARRADOR: SÍ' : '🔇 NARRADOR: NO'; b.setAttribute('aria-pressed', String(cpVoiceOn)); }
// ---------- Píldoras de historia ----------
let cpPillT = 0;
function cpPill(title, text) {
  $('pillT').textContent = title; $('pillP').textContent = text; const p = $('pill'); p.hidden = true; void p.offsetWidth; p.hidden = false;
  sfx('notice'); cpSpeak([title + '.', text]); clearTimeout(cpPillT); cpPillT = setTimeout(() => { p.hidden = true; }, 16000);
}
// ---------- Pantallas: capítulos y presentación ----------
const CP_ROMAN = ['I', 'II', 'III', 'IV', 'V'];
function cpList() {
  cpLoad();
  const next = CHAPTERS.findIndex((_, i) => !cpDone[i]);
  $('campList').innerHTML = CHAPTERS.map((c, i) => { const open = cpOpen(i), done = !!cpDone[i];
    return `<button type="button" class="chap${done ? ' done' : ''}${i === next ? ' next' : ''}" data-ch="${i}" ${open ? '' : 'disabled'}><span class="num">${CP_ROMAN[i]}</span>${open ? `<b>${c.title}</b><em>${c.years}</em><em>DIFICULTAD: ${DIFF[c.diff].label}</em>` : '<b>???</b><em>Gana el capítulo anterior</em>'}<span class="st">${done ? '✓ COMPLETADO' : open ? '▶ JUGAR' : 'BLOQUEADO'}</span></button>`; }).join('');
}
function cpBrief(i) {
  const c = CHAPTERS[i]; if (!c || !cpOpen(i)) return;
  $('briefN').textContent = `CAPÍTULO ${CP_ROMAN[i]} DE ${CHAPTERS.length}`; $('briefT').textContent = c.title; $('briefY').textContent = c.years;
  $('briefP').innerHTML = c.intro.map(t => `<p>${t}</p>`).join(''); $('briefG').textContent = 'OBJETIVO: ' + c.goal.toUpperCase();
  $('briefGo').onclick = () => { sfx('ui'); cpStart(i); };
  $('start').hidden = true; $('camp').hidden = true; $('end').hidden = true; $('brief').hidden = false;
  cpVoiceBtn(); sfx('tale'); setTimeout(() => { if (!$('brief').hidden) cpSpeak([`Capítulo ${i + 1}. ${c.title.toLowerCase()}.`, ...c.intro, 'Objetivo: ' + c.goal]); }, 1300);
}
export function init() {
  $('campBtn').addEventListener('click', () => { sfx('ui'); cpList(); $('start').hidden = true; $('camp').hidden = false; });
  $('campBack').addEventListener('click', () => { sfx('ui'); $('camp').hidden = true; $('start').hidden = false; });
  $('campList').addEventListener('click', e => { const b = e.target.closest('[data-ch]'); if (b && !b.disabled) { sfx('ui'); cpBrief(+b.dataset.ch); } });
  $('briefBack').addEventListener('click', () => { sfx('ui'); cpHush(); $('brief').hidden = true; if (S.campRun && !$('ui').classList.contains('hidden-ui')) return; if (S.campRun) newGame(1 + Math.floor(Math.random() * 99999)); else { cpList(); $('camp').hidden = false; } });
  $('campReset').addEventListener('click', () => { cpDone = []; cpSave(); sfx('ui'); cpList(); });
  $('pill').addEventListener('click', () => { $('pill').hidden = true; cpHush(); });
  $('briefVoice').addEventListener('click', () => { cpVoiceOn = !cpVoiceOn; try { localStorage.setItem('imperium-voz', cpVoiceOn ? '1' : '0'); } catch (e) {} cpVoiceBtn(); sfx('ui'); if (!cpVoiceOn) cpHush(); });
  if (cpCanSpeak()) window.speechSynthesis.getVoices();   // algunos navegadores cargan las voces al pedirlas por primera vez
}
