// Los mundos y niveles de Cesta Loca. tests/catch-levels.test.js comprueba con bots que un buen
// jugador los supera todos y que uno torpe no pasa de los primeros.
//
// Campos de un nivel:
//   target: frutas que hay que coger (en los jefes no cuenta: hay que vaciarles el saco)
//   every: segundos entre caída y caída · speed: px/s · bomb: probabilidad de bomba
//   kinds: pesos de las frutas (normal, grape, coconut, melon, lemon) · zigBombs: bombas en zigzag
//   powers: poderes que pueden caer · waves: { cada: s, tipos: { lluvia, cortina, rafaga } }
//   guard: probabilidad de bomba guardiana (cae en el sitio de la fruta justo antes que ella)
//   mission: ver missionText en level-logic.js · boss: { kind, hp, every, patterns }

export const WORLDS = [
  { name: 'Huerto', emoji: '🌳', need: 0 },
  { name: 'Playa', emoji: '🏖️', need: 6 },
  { name: 'Jardín de noche', emoji: '🌙', need: 18 },
];

export const BOSS_NAMES = { cuervo: 'Cuervo Glotón', gaviota: 'Gaviota Ladrona', buho: 'Búho Brujo' };

const W1 = { world: 0, kinds: { normal: 1 }, powers: ['wide', 'magnet'] };
const W2 = { world: 1, powers: ['wide', 'magnet', 'slow'] };
const W3 = { world: 2, zigBombs: true, powers: ['wide', 'magnet', 'slow', 'shield'] };

export const LEVELS = [
  // ---------- Mundo 1: Huerto ----------
  { ...W1, name: 'Primeras manzanas', seed: 101, guard: 0, target: 20, every: 0.85, speed: 210, bomb: 0.14, powers: [],
    waves: { cada: 11, tipos: { lluvia: 1 } }, mission: { type: 'combo', n: 8 } },
  { ...W1, name: 'Uvas traviesas', seed: 102, guard: 0.06, target: 25, every: 0.78, speed: 230, bomb: 0.16, kinds: { normal: 3, grape: 1 },
    powers: ['wide'], waves: { cada: 10, tipos: { lluvia: 1, rafaga: 1 } }, mission: { type: 'fruit', emoji: '🍇', n: 5 } },
  { ...W1, name: 'Cosecha rápida', seed: 103, guard: 0.2, target: 30, every: 0.7, speed: 250, bomb: 0.19, kinds: { normal: 3, grape: 2 },
    waves: { cada: 9, tipos: { lluvia: 1, rafaga: 1, cortina: 1 } }, mission: { type: 'nobomb' } },
  { ...W1, name: 'Tormenta en el huerto', seed: 104, guard: 0.25, target: 36, every: 0.62, speed: 270, bomb: 0.21, kinds: { normal: 2, grape: 2 },
    waves: { cada: 8, tipos: { lluvia: 1, rafaga: 2, cortina: 1 } }, mission: { type: 'combo', n: 15 } },
  { ...W1, name: 'El Cuervo Glotón', seed: 105, target: 0, every: 4, speed: 250, bomb: 0,
    boss: { kind: 'cuervo', hp: 20, every: 0.75, patterns: ['lluvia', 'lluvia', 'rafaga', 'abanico'], guard: 0.25 },
    mission: { type: 'nobomb' } },

  // ---------- Mundo 2: Playa ----------
  { ...W2, name: 'Cocos en la orilla', seed: 201, guard: 0.22, target: 30, every: 0.72, speed: 265, bomb: 0.18, kinds: { normal: 3, coconut: 1 },
    waves: { cada: 10, tipos: { lluvia: 1, rafaga: 1 } }, mission: { type: 'fruit', emoji: '🥥', n: 4 } },
  { ...W2, name: 'Sandías al sol', seed: 202, guard: 0.34, target: 34, every: 0.66, speed: 280, bomb: 0.2, kinds: { normal: 3, coconut: 1, melon: 1 },
    waves: { cada: 9, tipos: { lluvia: 1, rafaga: 1, cortina: 1 } }, mission: { type: 'powers', n: 2 } },
  { ...W2, name: 'Marea de fruta', seed: 203, guard: 0.3, target: 38, every: 0.6, speed: 295, bomb: 0.21, kinds: { normal: 3, coconut: 2, melon: 1, grape: 1 },
    waves: { cada: 8, tipos: { lluvia: 2, rafaga: 1, cortina: 1 } }, mission: { type: 'nomiss' } },
  { ...W2, name: 'Viento de levante', seed: 204, guard: 0.35, target: 42, every: 0.56, speed: 310, bomb: 0.23, kinds: { normal: 2, coconut: 2, melon: 1, grape: 2 },
    waves: { cada: 7, tipos: { lluvia: 1, rafaga: 2, cortina: 2 } }, mission: { type: 'combo', n: 20 } },
  { ...W2, name: 'La Gaviota Ladrona', seed: 205, target: 0, every: 4, speed: 285, bomb: 0,
    boss: { kind: 'gaviota', hp: 28, every: 0.65, patterns: ['lluvia', 'lluvia', 'rafaga', 'abanico', 'espiral'], guard: 0.35 },
    mission: { type: 'combo', n: 12 } },

  // ---------- Mundo 3: Jardín de noche ----------
  { ...W3, name: 'Limones a la luz de la luna', seed: 301, guard: 0.3, target: 35, every: 0.62, speed: 300, bomb: 0.2, kinds: { normal: 3, lemon: 1, grape: 1 },
    waves: { cada: 9, tipos: { lluvia: 1, rafaga: 1, cortina: 1 } }, mission: { type: 'fruit', emoji: '🍋', n: 6 } },
  { ...W3, name: 'Luciérnagas', seed: 302, guard: 0.35, target: 40, every: 0.57, speed: 315, bomb: 0.22, kinds: { normal: 3, lemon: 1, grape: 1, coconut: 1 },
    waves: { cada: 8, tipos: { lluvia: 1, rafaga: 1, cortina: 2 } }, mission: { type: 'nobomb' } },
  { ...W3, name: 'Huerto encantado', seed: 303, guard: 0.4, target: 44, every: 0.53, speed: 330, bomb: 0.24, kinds: { normal: 2, lemon: 1, grape: 2, coconut: 1, melon: 1 },
    waves: { cada: 7, tipos: { lluvia: 1, rafaga: 2, cortina: 2 } }, mission: { type: 'powers', n: 3 } },
  { ...W3, name: 'Medianoche', seed: 304, guard: 0.45, target: 50, every: 0.5, speed: 345, bomb: 0.26, kinds: { normal: 2, lemon: 2, grape: 2, coconut: 2, melon: 1 },
    waves: { cada: 6, tipos: { lluvia: 1, rafaga: 2, cortina: 2 } }, mission: { type: 'nomiss' } },
  { ...W3, name: 'El Búho Brujo', seed: 305, target: 0, every: 3.5, speed: 315, bomb: 0,
    boss: { kind: 'buho', hp: 36, every: 0.55, patterns: ['lluvia', 'lluvia', 'rafaga', 'abanico', 'cortina', 'espiral'], guard: 0.45 },
    mission: { type: 'nobomb' } },
];

/** Índice del primer nivel de cada mundo. */
export const worldStart = (w) => LEVELS.findIndex((l) => l.world === w);
