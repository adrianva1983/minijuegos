// Circuitos de «Derrape Total». Cada circuito es una curva cerrada que pasa por los puntos de control
// (en unidades del mundo, sentido de la carrera = orden de los puntos). La meta está en el primer punto.
// Cada punto es [x, y, altura]; en estos circuitos la altura solo se ve (no cambia la física).
// pads: placas de turbo [fracción de la vuelta, carril (-1 izquierda .. 1 derecha)].
// hazards: trampas fijas [fracción, carril, tipo]: 'block' es un obstáculo sólido; 'mud' frena (barro, arena o charco).

export const TRACKS = [
  {
    name: 'Pradera Veloz',
    halfWidth: 75,
    points: [[500, 400, 6], [1300, 330, 16], [1900, 420, 36], [2250, 800, 51], [2050, 1250, 36], [1550, 1300, 21], [1200, 1050, 11], [800, 1250, 26], [420, 1350, 16], [250, 900, 6]],
    pads: [[0.12, 0.5], [0.7, -0.45]],
    hazards: [[0.28, -0.55, 'block'], [0.5, 0.55, 'block'], [0.62, 0.45, 'mud'], [0.86, 0, 'block'], [0.95, -0.5, 'mud']],
    theme: {
      kind: 'meadow', sky: ['#4aa3ff', '#c9ecff'], hills: ['#7cc0a0', '#4f9a7a'],
      grass: ['#4caf50', '#43a047'], road: '#5d5f6e', roadEdge: '#4a4c59', kerb: ['#e53935', '#f5f5f5'], fog: '#c9ecff',
    },
  },
  {
    name: 'Dunas Doradas',
    halfWidth: 70,
    points: [[400, 400, 16], [1000, 280, 31], [1500, 520, 46], [1950, 300, 26], [2500, 450, 41], [2550, 1000, 61], [2100, 1200, 41], [2350, 1650, 21], [1800, 1950, 36], [1250, 1650, 51], [800, 1900, 31], [300, 1600, 16], [450, 1050, 6]],
    pads: [[0.06, 0.4], [0.64, -0.4], [0.88, 0.4]],
    hazards: [[0.2, -0.45, 'mud'], [0.33, 0.5, 'block'], [0.58, -0.5, 'block'], [0.78, 0.45, 'mud'], [0.94, -0.45, 'block']],
    theme: {
      kind: 'desert', sky: ['#ff9a3c', '#ffe2a8'], hills: ['#e0a458', '#c47f3a'],
      grass: ['#e9c46a', '#e1b85c'], road: '#8d6e63', roadEdge: '#76574d', kerb: ['#ffffff', '#ff7043'], fog: '#ffe2a8',
    },
  },
  {
    name: 'Ciudad Neón',
    halfWidth: 70,
    points: [[700, 300, 20], [1700, 260, 20], [2350, 520, 35], [2300, 1000, 50], [1700, 1050, 50], [1400, 1350, 35], [1900, 1650, 20], [2400, 1900, 10], [2100, 2400, 10], [1300, 2350, 25], [650, 2400, 40], [300, 1900, 40], [700, 1400, 30], [350, 900, 20]]
      .map(([x, y, h]) => [Math.round(x * 0.88), Math.round(y * 0.88), h]),
    pads: [[0.08, -0.4], [0.4, 0.4], [0.61, -0.4]],
    hazards: [[0.18, 0.5, 'block'], [0.3, -0.45, 'mud'], [0.52, -0.5, 'block'], [0.72, 0.5, 'block'], [0.83, 0.45, 'mud'], [0.95, 0, 'block']],
    theme: {
      kind: 'neon', sky: ['#120b33', '#4a2a8a'], hills: ['#2a1b5c', '#1c1240'],
      grass: ['#1b1440', '#221a4f'], road: '#3a3560', roadEdge: '#2c2850', kerb: ['#ff3cac', '#38f9d7'], fog: '#4a2a8a',
    },
  },
  {
    name: 'Pico Nevado',
    halfWidth: 72,
    points: [[500, 350, 30], [1400, 300, 45], [2100, 500, 70], [2300, 1000, 95], [1900, 1300, 110], [1300, 1150, 90], [900, 1400, 70], [1200, 1800, 55], [1900, 1900, 75], [2000, 2300, 95], [1200, 2450, 80], [450, 2200, 60], [300, 1500, 40], [600, 1000, 25], [300, 700, 20]]
      .map(([x, y, h]) => [Math.round(x * 0.88), Math.round(y * 0.88), h]),
    pads: [[0.06, 0.4], [0.47, -0.4], [0.85, 0.4]],
    hazards: [[0.16, -0.5, 'mud'], [0.3, 0.5, 'block'], [0.62, 0, 'block'], [0.73, -0.5, 'mud'], [0.95, 0.5, 'block']],
    theme: {
      kind: 'snow', sky: ['#7fb2e5', '#e8f4ff'], hills: ['#dfeaf5', '#b8cde3'],
      grass: ['#f4f8fc', '#e6eef7'], road: '#5b6273', roadEdge: '#474d5c', kerb: ['#2f80ed', '#ffffff'], fog: '#e8f4ff',
    },
  },
  {
    name: 'Bahía Coral',
    halfWidth: 78,
    points: [[400, 500, 16], [1100, 350, 11], [1800, 450, 21], [2400, 300, 36], [2700, 700, 51], [2400, 1100, 36], [2700, 1500, 21], [2300, 1900, 11], [1600, 1700, 6], [1100, 2000, 16], [500, 1850, 31], [250, 1300, 26], [600, 1000, 21]],
    pads: [[0.04, -0.4], [0.41, 0.45], [0.74, -0.4]],
    hazards: [[0.16, 0.5, 'block'], [0.28, -0.5, 'mud'], [0.5, 0.5, 'mud'], [0.63, -0.45, 'block'], [0.86, 0.45, 'block']],
    theme: {
      kind: 'beach', sky: ['#29b6f6', '#e1f7ff'], hills: ['#6fbf73', '#1fb3d1'],
      grass: ['#f6dfa4', '#efd391'], road: '#6d6f7d', roadEdge: '#585a67', kerb: ['#ff7043', '#ffffff'], fog: '#e1f7ff',
    },
  },
  {
    name: 'Volcán Rugiente',
    halfWidth: 66,
    points: [[600, 300, 20], [1500, 250, 35], [2200, 400, 60], [2000, 850, 85], [2500, 1100, 110], [2400, 1650, 95], [1800, 1500, 75], [1500, 1900, 60], [2000, 2300, 80], [1300, 2500, 100], [600, 2300, 80], [800, 1800, 55], [400, 1400, 40], [700, 950, 30], [300, 650, 20]]
      .map(([x, y, h]) => [Math.round(x * 0.88), Math.round(y * 0.88), h]),
    pads: [[0.05, 0.4], [0.32, -0.4], [0.62, -0.4], [0.86, -0.4]],
    hazards: [[0.15, -0.5, 'mud'], [0.28, 0.5, 'block'], [0.42, -0.5, 'block'], [0.6, 0.45, 'mud'], [0.73, 0, 'block'], [0.94, 0.5, 'mud']],
    theme: {
      kind: 'volcano', sky: ['#3b0d0d', '#ff7a3d'], hills: ['#4a2a2a', '#2b1818'],
      grass: ['#3a302e', '#332a28'], road: '#55505a', roadEdge: '#433f48', kerb: ['#ffb300', '#1f1b1b'], fog: '#c2552c',
    },
  },
  {
    name: 'Selva Esmeralda',
    halfWidth: 70,
    points: [[500, 400, 15], [1200, 300, 25], [1700, 600, 10], [2300, 450, 30], [2600, 900, 45], [2200, 1300, 30], [2500, 1800, 15], [1900, 2100, 30], [1400, 1800, 45], [900, 2100, 30], [400, 1800, 15], [600, 1300, 5], [300, 900, 10]],
    pads: [[0.08, -0.4], [0.4, 0.4], [0.68, -0.4], [0.86, 0.4]],
    hazards: [[0.15, 0.5, 'mud'], [0.3, -0.5, 'block'], [0.47, 0.45, 'block'], [0.62, -0.45, 'mud'], [0.74, 0.5, 'block'], [0.92, -0.45, 'mud']],
    theme: {
      kind: 'jungle', sky: ['#2f9e8f', '#d4f5d0'], hills: ['#2e7d4f', '#1b5e3a'],
      grass: ['#2f8f3a', '#2a8235'], road: '#6b5a48', roadEdge: '#56473a', kerb: ['#ffd54f', '#2e7d32'], fog: '#bfe8c8',
    },
  },
  {
    name: 'Bosque de la Luna',
    halfWidth: 68,
    points: [[600, 350, 20], [1500, 300, 30], [2200, 550, 45], [2400, 1100, 60], [1900, 1300, 45], [1500, 1100, 30], [1100, 1300, 40], [1300, 1750, 55], [2000, 1800, 70], [2300, 2300, 55], [1500, 2500, 40], [700, 2350, 25], [350, 1800, 15], [600, 1300, 10], [300, 800, 15]]
      .map(([x, y, h]) => [Math.round(x * 0.88), Math.round(y * 0.88), h]),
    pads: [[0.06, 0.4], [0.36, -0.4], [0.64, 0.4], [0.9, -0.4]],
    hazards: [[0.14, -0.5, 'block'], [0.3, 0.5, 'mud'], [0.45, 0, 'block'], [0.6, -0.5, 'mud'], [0.72, 0.5, 'block'], [0.95, 0.45, 'mud']],
    theme: {
      kind: 'night', sky: ['#070b24', '#2b3a73'], hills: ['#1c2a4f', '#111a36'],
      grass: ['#1f3b2c', '#1b3527'], road: '#474a5c', roadEdge: '#363849', kerb: ['#e8eaf6', '#5c6bc0'], fog: '#2b3a73',
    },
  },
  {
    name: 'Islas del Cielo',
    halfWidth: 74,
    points: [[500, 500, 40], [1500, 350, 55], [2500, 450, 75], [2800, 1000, 95], [2300, 1400, 110], [1700, 1250, 95], [1200, 1500, 75], [1500, 1900, 90], [2400, 2000, 110], [2200, 2500, 95], [1200, 2600, 75], [400, 2300, 55], [250, 1500, 40], [600, 1000, 35]]
      .map(([x, y, h]) => [Math.round(x * 0.8), Math.round(y * 0.8), h]),
    pads: [[0.05, 0.4], [0.18, -0.4], [0.33, -0.4], [0.6, 0.4], [0.86, -0.4]],
    hazards: [[0.14, -0.5, 'mud'], [0.29, 0.5, 'block'], [0.44, -0.45, 'block'], [0.65, -0.45, 'mud'], [0.73, 0.5, 'block'], [0.95, 0.5, 'block']],
    theme: {
      kind: 'sky', sky: ['#6a5acd', '#ffc3a0'], hills: ['#ffffff', '#f3e5f5'],
      grass: ['#eef3ff', '#e3ebfb'], road: '#7a6f8f', roadEdge: '#625874', kerb: ['#ffb74d', '#ffffff'], fog: '#ffd9c4',
    },
  },
];

/** Copas: tres circuitos cada una (índices de TRACKS). */
export const CUPS = [
  { name: 'Copa Sol', emoji: '☀️', tracks: [0, 1, 2] },
  { name: 'Copa Luna', emoji: '🌙', tracks: [3, 4, 5] },
  { name: 'Copa Estrella', emoji: '⭐', tracks: [6, 7, 8] },
];

// Copa Cometa: circuitos a varios niveles, solo para Derrape Total 3D.
// layers: la altura cuenta (cuestas, puentes); walls: tramos con muro; jumps: rampas.
const CANYON = {
  name: 'Cañón del Eco',
  halfWidth: 70,
  layers: true,
  // Ocho: cruza por abajo hacia 1/4 de vuelta y por el puente (con muros) hacia 3/4.
  points: [[2800, 1000, 75], [2701, 576, 48], [2419, 400, 26], [1997, 576, 10], [1500, 1000, 5], [1003, 1424, 10], [581, 1600, 26], [299, 1424, 48], [200, 1000, 75], [299, 576, 102], [581, 400, 124], [1003, 576, 140], [1500, 1000, 145], [1997, 1424, 140], [2419, 1600, 124], [2701, 1424, 102]],
  walls: [[0.58, 0.92]],
  pads: [[0.1, 0.4], [0.36, -0.4], [0.6, 0.4], [0.86, -0.4]],
  hazards: [[0.16, -0.5, 'block'], [0.32, 0.5, 'mud'], [0.46, 0, 'block'], [0.54, -0.5, 'mud'], [0.66, 0.5, 'block'], [0.9, 0.45, 'mud']],
  theme: {
    kind: 'canyon', sky: ['#ff8c5a', '#ffd9b0'], hills: ['#b5523b', '#8f3b2a'],
    grass: ['#c8714a', '#bf6943'], road: '#6b5a55', roadEdge: '#584843', kerb: ['#ffffff', '#d84315'], fog: '#ffd9b0',
  },
};

const HARBOR = {
  name: 'Puerto Rampa',
  halfWidth: 72,
  layers: true,
  points: [[300, 600, 15], [900, 520, 15], [1500, 500, 15], [2100, 520, 15], [2650, 600, 20], [3000, 900, 30], [2900, 1300, 30], [2500, 1350, 25], [2250, 1650, 20], [1700, 1700, 15], [1100, 1700, 15], [550, 1650, 15], [220, 1300, 15], [180, 900, 15]],
  jumps: [0.1, 0.22, 0.68],
  pads: [[0.34, 0.4], [0.5, -0.4], [0.78, 0.4], [0.9, -0.4]],
  hazards: [[0.28, 0.5, 'block'], [0.4, -0.5, 'mud'], [0.46, 0.45, 'block'], [0.58, -0.45, 'block'], [0.84, 0.5, 'mud'], [0.94, -0.45, 'block']],
  theme: {
    kind: 'harbor', sky: ['#3ba7e8', '#d6f1ff'], hills: ['#5f8fa8', '#3f6d85'],
    grass: ['#2f8fd0', '#2b86c4'], road: '#8a6a4a', roadEdge: '#6e5238', kerb: ['#ffd54f', '#37474f'], fog: '#d6f1ff',
  },
};

// Dos vueltas de espiral (radio 270, sube 19 cada octavo de vuelta), cruza por arriba y baja.
const SPIRAL = Array.from({ length: 16 }, (_, k) => {
  const a = Math.PI + (k * Math.PI) / 4;
  return [1500 + 270 * Math.cos(a), 1250 + 270 * Math.sin(a), 10 + 19 * k];
});
const TOWER = {
  name: 'Torre Espiral',
  halfWidth: 66,
  layers: true,
  points: [[300, 1900, 10], [800, 1900, 10], [1150, 1800, 10], [1230, 1550, 10], ...SPIRAL, [1190, 900, 300], [1000, 600, 280], [650, 520, 255], [400, 780, 228], [380, 1250, 195], [450, 1650, 165], [500, 1900, 145], [520, 2200, 118], [350, 2450, 88], [50, 2450, 60], [-100, 2200, 35], [0, 1950, 15]]
    .map(([x, y, h]) => [Math.round(x * 0.9), Math.round(y * 0.9), h]),
  walls: [[0.19, 0.93]],
  pads: [[0.08, 0.4], [0.62, -0.4], [0.76, 0.4], [0.88, -0.4]],
  hazards: [[0.1, -0.5, 'mud'], [0.6, 0.5, 'block'], [0.68, -0.45, 'mud'], [0.72, 0.45, 'block'], [0.84, -0.5, 'block'], [0.92, 0.45, 'mud']],
  theme: {
    // tower: torre del centro de la espiral (solo para el dibujo).
    tower: { x: 1350, y: 1125, r: 160, h: 330 },
    kind: 'tower', sky: ['#ff7e5f', '#feb47b'], hills: ['#7b4f8f', '#5a3a70'],
    grass: ['#6b8f5a', '#62844f'], road: '#4b4660', roadEdge: '#3b3650', kerb: ['#ffcf3f', '#7e57c2'], fog: '#ffc29a',
  },
};

/** Circuitos de Derrape Total 3D: los 9 de siempre (mismos índices) y los de la Copa Cometa. */
export const TRACKS_3D = [...TRACKS, CANYON, HARBOR, TOWER];

/** Copas de Derrape Total 3D. needs3d: solo aparece si hay WebGL. */
export const CUPS_3D = [...CUPS, { name: 'Copa Cometa', emoji: '☄️', tracks: [9, 10, 11], needs3d: true }];
