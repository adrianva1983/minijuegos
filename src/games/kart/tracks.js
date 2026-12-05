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
  {
    name: 'Pico Nevado',
    halfWidth: 72,
    points: [[500, 350], [1400, 300], [2100, 500], [2300, 1000], [1900, 1300], [1300, 1150], [900, 1400], [1200, 1800], [1900, 1900], [2000, 2300], [1200, 2450], [450, 2200], [300, 1500], [600, 1000], [300, 700]]
      .map(([x, y]) => [Math.round(x * 0.88), Math.round(y * 0.88)]),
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
    points: [[400, 500], [1100, 350], [1800, 450], [2400, 300], [2700, 700], [2400, 1100], [2700, 1500], [2300, 1900], [1600, 1700], [1100, 2000], [500, 1850], [250, 1300], [600, 1000]],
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
    points: [[600, 300], [1500, 250], [2200, 400], [2000, 850], [2500, 1100], [2400, 1650], [1800, 1500], [1500, 1900], [2000, 2300], [1300, 2500], [600, 2300], [800, 1800], [400, 1400], [700, 950], [300, 650]]
      .map(([x, y]) => [Math.round(x * 0.88), Math.round(y * 0.88)]),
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
    points: [[500, 400], [1200, 300], [1700, 600], [2300, 450], [2600, 900], [2200, 1300], [2500, 1800], [1900, 2100], [1400, 1800], [900, 2100], [400, 1800], [600, 1300], [300, 900]],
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
    points: [[600, 350], [1500, 300], [2200, 550], [2400, 1100], [1900, 1300], [1500, 1100], [1100, 1300], [1300, 1750], [2000, 1800], [2300, 2300], [1500, 2500], [700, 2350], [350, 1800], [600, 1300], [300, 800]]
      .map(([x, y]) => [Math.round(x * 0.88), Math.round(y * 0.88)]),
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
    points: [[500, 500], [1500, 350], [2500, 450], [2800, 1000], [2300, 1400], [1700, 1250], [1200, 1500], [1500, 1900], [2400, 2000], [2200, 2500], [1200, 2600], [400, 2300], [250, 1500], [600, 1000]]
      .map(([x, y]) => [Math.round(x * 0.8), Math.round(y * 0.8)]),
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
