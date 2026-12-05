// Parejas · modo Mundos: los 15 niveles (3 mundos de 5; el 5.º de cada mundo es un duelo).
// Calibrado con los bots de tests/memory-bot.js (3000 tableros por nivel):
// · parejas: límite = 2n − 1 + lupas + bombas, el máximo que necesita la memoria perfecta (nunca imposible);
// · tiempo: ese límite × 2,2 s por jugada + 8 s para mirar el tablero (las animaciones paran el reloj);
// · tríos: el máximo medido con memoria perfecta más margen para el buen jugador;
// · par (3.ª ★): la mediana de la memoria perfecta.

export const WORLDS = [
  { name: 'Granja', emoji: '🐮', need: 0, theme: 'granja' },
  { name: 'Fondo del mar', emoji: '🐙', need: 6, theme: 'mar' },
  { name: 'Espacio', emoji: '🚀', need: 18, theme: 'espacio' },
];

export const RIVALS = {
  raton: { id: 'raton', name: 'Ratón Despistado' },
  pulpo: { id: 'pulpo', name: 'Pulpo Listillo' },
  robot: { id: 'robot', name: 'Robot Memorión' },
};

const GRANJA = ['🐮', '🐷', '🐔', '🐑', '🐴', '🐰', '🦆', '🐐', '🐶', '🐱', '🍎', '🍐', '🌽', '🥕', '🍓', '🥚', '🌻', '🐝'];
const MAR = ['🐙', '🐠', '🐡', '🦀', '🐬', '🐳', '🦈', '🐢', '🦑', '🦐', '🐚', '🐟', '🦞', '🦭', '⚓', '⛵', '🌊', '🏝️'];
const ESPACIO = ['🚀', '🪐', '🌙', '⭐', '☄️', '👽', '🛸', '🌍', '☀️', '🔭', '🛰️', '🌌', '🤖', '👾'];

const rival = (id, p, f, margin) => ({ ...RIVALS[id], p, f, margin });

export const LEVELS = [
  // Mundo 1 · Granja: límite de jugadas, comodín y lupa
  { world: 0, name: 'Buenos días, granja', symbols: GRANJA, pairs: 6, group: 2, specials: {}, limit: { moves: 11 }, par: 9, mission: { type: 'combo', n: 2 } },
  { world: 0, name: 'El comodín', symbols: GRANJA, pairs: 8, group: 2, specials: { joker: 1 }, limit: { moves: 15 }, par: 12, mission: { type: 'combo', n: 3 } },
  { world: 0, name: 'La lupa', symbols: GRANJA, pairs: 9, group: 2, specials: { lupa: 1 }, limit: { moves: 18 }, par: 13, mission: { type: 'noSlip' } },
  { world: 0, name: 'Todo el corral', symbols: GRANJA, pairs: 10, group: 2, specials: { joker: 1, lupa: 1 }, limit: { moves: 20 }, par: 15, mission: { type: 'spare', n: 4 } },
  { world: 0, name: 'Duelo: Ratón Despistado', symbols: GRANJA, pairs: 9, group: 2, specials: { joker: 1 }, limit: {}, par: 0, mission: { type: 'combo', n: 3 }, rival: rival('raton', 0.5, 0.1, 3) },
  // Mundo 2 · Fondo del mar: límite de tiempo y bombas que cambian cartas de sitio
  { world: 1, name: 'Burbujas', symbols: MAR, pairs: 8, group: 2, specials: {}, limit: { time: 41 }, par: 12, mission: { type: 'combo', n: 3 } },
  { world: 1, name: 'Marea revuelta', symbols: MAR, pairs: 9, group: 2, specials: { bomb: 1 }, limit: { time: 48 }, par: 15, mission: { type: 'noSlip' } },
  { world: 1, name: 'Arrecife', symbols: MAR, pairs: 10, group: 2, specials: { bomb: 1, lupa: 1 }, limit: { time: 55 }, par: 15, mission: { type: 'fast', n: 36 } },
  { world: 1, name: 'Tormenta', symbols: MAR, pairs: 11, group: 2, specials: { bomb: 2, joker: 1 }, limit: { time: 59 }, par: 19, mission: { type: 'combo', n: 4 } },
  { world: 1, name: 'Duelo: Pulpo Listillo', symbols: MAR, pairs: 11, group: 2, specials: { bomb: 1 }, limit: {}, par: 0, mission: { type: 'noSlip' }, rival: rival('pulpo', 0.55, 0.07, 3) },
  // Mundo 3 · Espacio: tríos y cartas que se intercambian tras cada fallo
  { world: 2, name: 'Tres en órbita', symbols: ESPACIO, pairs: 5, group: 3, specials: {}, limit: { moves: 13 }, par: 10, mission: { type: 'combo', n: 2 } },
  { world: 2, name: 'Gravedad cero', symbols: ESPACIO, pairs: 10, group: 2, specials: {}, limit: { moves: 19 }, par: 16, mission: { type: 'noSlip' }, swapOnMiss: true },
  { world: 2, name: 'Constelación', symbols: ESPACIO, pairs: 6, group: 3, specials: { joker: 1 }, limit: { moves: 15 }, par: 11, mission: { type: 'spare', n: 3 } },
  { world: 2, name: 'Lluvia de meteoritos', symbols: ESPACIO, pairs: 7, group: 3, specials: { lupa: 1 }, limit: { moves: 20 }, par: 12, mission: { type: 'combo', n: 3 }, swapOnMiss: true },
  { world: 2, name: 'Duelo: Robot Memorión', symbols: ESPACIO, pairs: 13, group: 2, specials: {}, limit: {}, par: 0, mission: { type: 'combo', n: 4 }, rival: rival('robot', 0.62, 0.05, 3), swapOnMiss: true },
];

/** Índice del primer nivel de un mundo. */
export const worldStart = (w) => LEVELS.findIndex((l) => l.world === w);
