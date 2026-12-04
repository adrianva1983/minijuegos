// Circuitos de «Derrape Total». Cada circuito es una curva cerrada que pasa por los puntos de control
// (en unidades del mundo, sentido de la carrera = orden de los puntos). La meta está en el primer punto.
// pads: placas de turbo [fracción de la vuelta, carril (-1 izquierda .. 1 derecha)].
// hazards: trampas fijas [fracción, carril, tipo]: 'block' es un obstáculo sólido; 'mud' frena (barro, arena o charco).

export const TRACKS = [
  {
    name: 'Pradera Veloz',
    halfWidth: 75,
    points: [[500, 400], [1300, 330], [1900, 420], [2250, 800], [2050, 1250], [1550, 1300], [1200, 1050], [800, 1250], [420, 1350], [250, 900]],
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
    points: [[400, 400], [1000, 280], [1500, 520], [1950, 300], [2500, 450], [2550, 1000], [2100, 1200], [2350, 1650], [1800, 1950], [1250, 1650], [800, 1900], [300, 1600], [450, 1050]],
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
    points: [[700, 300], [1700, 260], [2350, 520], [2300, 1000], [1700, 1050], [1400, 1350], [1900, 1650], [2400, 1900], [2100, 2400], [1300, 2350], [650, 2400], [300, 1900], [700, 1400], [350, 900]]
      .map(([x, y]) => [Math.round(x * 0.88), Math.round(y * 0.88)]),
    pads: [[0.08, -0.4], [0.4, 0.4], [0.61, -0.4]],
    hazards: [[0.18, 0.5, 'block'], [0.3, -0.45, 'mud'], [0.52, -0.5, 'block'], [0.72, 0.5, 'block'], [0.83, 0.45, 'mud'], [0.95, 0, 'block']],
    theme: {
      kind: 'neon', sky: ['#120b33', '#4a2a8a'], hills: ['#2a1b5c', '#1c1240'],
      grass: ['#1b1440', '#221a4f'], road: '#3a3560', roadEdge: '#2c2850', kerb: ['#ff3cac', '#38f9d7'], fog: '#4a2a8a',
    },
  },
];
