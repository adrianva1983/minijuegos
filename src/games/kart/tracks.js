// Circuitos de «Derrape Total». Cada circuito es una curva cerrada que pasa por los puntos de control
// (en unidades del mundo, sentido de la carrera = orden de los puntos). La meta está en el primer punto.

export const TRACKS = [
  {
    name: 'Pradera Veloz',
    halfWidth: 75,
    points: [[500, 400], [1300, 330], [1900, 420], [2250, 800], [2050, 1250], [1550, 1300], [1200, 1050], [800, 1250], [420, 1350], [250, 900]],
    theme: {
      kind: 'meadow', sky: ['#4aa3ff', '#c9ecff'], hills: ['#7cc0a0', '#4f9a7a'],
      grass: ['#4caf50', '#43a047'], road: '#5d5f6e', roadEdge: '#4a4c59', kerb: ['#e53935', '#f5f5f5'], fog: '#c9ecff',
    },
  },
  {
    name: 'Dunas Doradas',
    halfWidth: 70,
    points: [[400, 400], [1000, 280], [1500, 520], [1950, 300], [2500, 450], [2550, 1000], [2100, 1200], [2350, 1650], [1800, 1950], [1250, 1650], [800, 1900], [300, 1600], [450, 1050]],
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
    theme: {
      kind: 'neon', sky: ['#120b33', '#4a2a8a'], hills: ['#2a1b5c', '#1c1240'],
      grass: ['#1b1440', '#221a4f'], road: '#3a3560', roadEdge: '#2c2850', kerb: ['#ff3cac', '#38f9d7'], fog: '#4a2a8a',
    },
  },
];
