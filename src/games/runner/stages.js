// Las etapas del Corredor. Cada etapa encadena «tramos» (fosos, cajas, drones…) separados por
// llanos; tests/runner-stages.test.js comprueba que todas se pueden pasar.
import { GROUND } from './logic.js';

const AIR_Y = 172; // cajas y cápsulas en el aire: se rompen de un cabezazo saltando debajo
const coinRow = (x, y, n, step = 28) => Array.from({ length: n }, (_, k) => ({ t: 'coin', x: x + k * step, y }));
const coinArc = (cx, y, n = 5, rise = 16) =>
  Array.from({ length: n }, (_, k) => {
    const d = k - (n - 1) / 2;
    return { t: 'coin', x: cx + d * 26, y: y - ((n - 1) / 2 - Math.abs(d)) * rise };
  });

// Cada tramo recibe la velocidad de la etapa y devuelve { w, items } con x relativas a su inicio.
const TRAMOS = {
  // Foso que se salta con un salto simple (ocupa algo más de la mitad del tiempo en el aire)
  foso: (v) => {
    const w = Math.round(v * 0.55);
    return { w, items: [{ t: 'pit', x: 0, w }, ...coinArc(w / 2, GROUND - 80)] };
  },
  // Dos fosos seguidos con una isla en medio
  fosos: (v) => {
    const w = Math.round(v * 0.5);
    const isla = Math.round(v * 0.9);
    return {
      w: w * 2 + isla,
      items: [
        { t: 'pit', x: 0, w }, ...coinArc(w / 2, GROUND - 80, 3),
        { t: 'pit', x: w + isla, w }, ...coinArc(w + isla + w / 2, GROUND - 80, 3),
      ],
    };
  },
  // Fila de cajas en el aire
  cajas: (v, n = 3) => ({
    w: n * 120,
    items: Array.from({ length: n }, (_, i) => [
      { t: 'crate', x: i * 120, y: AIR_Y },
      ...coinRow(i * 120 + 60, GROUND - 18, 2, 24),
    ]).flat(),
  }),
  // Cápsula de premio en el aire, con un arco de monedas detrás
  capsula: (v, reward = 'coins') => ({
    w: 220,
    items: [{ t: 'capsule', x: 0, y: AIR_Y, reward }, ...coinArc(150, GROUND - 70, 3)],
  }),
  // Muro de cajas en el suelo (1 o 2 de alto): hay que saltarlo o subirse encima
  muro: (v, alto = 1) => ({
    w: 32,
    items: [
      ...Array.from({ length: alto }, (_, k) => ({ t: 'crate', x: 0, y: GROUND - 32 * (k + 1) })),
      ...coinArc(16, GROUND - 32 * alto - 50, 3),
    ],
  }),
  // Escalera de plataformas con monedas encima
  escalera: () => ({
    w: 540,
    items: [
      { t: 'plat', x: 0, y: 240, w: 140 }, ...coinRow(25, 222, 4, 30),
      { t: 'plat', x: 200, y: 200, w: 140 }, ...coinRow(225, 182, 4, 30),
      { t: 'plat', x: 400, y: 160, w: 140 }, ...coinRow(425, 142, 4, 30),
    ],
  }),
  // Plataformas altas con cápsula encima y drones debajo
  terraza: (v, reward = 'shield') => ({
    w: 420,
    items: [
      { t: 'plat', x: 0, y: 230, w: 160 },
      { t: 'plat', x: 240, y: 200, w: 180 },
      { t: 'capsule', x: 314, y: 112, reward },
      ...coinRow(20, 212, 4, 30),
      ...coinRow(260, 182, 5, 30),
    ],
  }),
  // Drones a la altura de la cabeza: se pasa por debajo o se aplastan saltando encima
  drones: (v, n = 2) => ({
    w: n * 230,
    items: Array.from({ length: n }, (_, i) => [
      { t: 'drone', x: i * 230, y: GROUND - 74 },
      ...coinRow(i * 230 + 3, 168, 2, 28),
    ]).flat(),
  }),
  // Robots rodantes que vienen hacia ti
  rodillos: (v, n = 2) => ({
    w: n * 320,
    items: Array.from({ length: n }, (_, i) => [
      { t: 'roller', x: i * 320 + 120 },
      ...coinArc(i * 320 + 60, GROUND - 90, 3),
    ]).flat(),
  }),
  // Pinchos eléctricos: no se pueden pisar
  pinchos: (v) => {
    const w = Math.round(v * 0.35);
    return { w, items: [{ t: 'spikes', x: 0, w }, ...coinArc(w / 2, GROUND - 90)] };
  },
};

/**
 * Monta una etapa a partir de su receta. Cada paso es [tramo, ...args].
 * Entre tramos hay un llano de speed * 1.2 px; al final, un llano hasta la meta.
 */
function build({ name, speed, palette, mission, receta }) {
  const items = [];
  let x = 600; // llano inicial
  for (const [tramo, ...args] of receta) {
    const t = TRAMOS[tramo](speed, ...args);
    for (const it of t.items) items.push({ ...it, x: Math.round(it.x + x) });
    x += t.w + Math.round(speed * 1.2);
  }
  const length = x + 500;
  return { name, speed, palette, mission, length, items };
}


export const STAGES = [
  build({
    name: 'Amanecer en la azotea',
    speed: 260,
    palette: 3,
    mission: { type: 'crates', n: 4 },
    receta: [
      ['cajas', 2], ['foso'], ['capsula', 'coins'], ['muro', 1], ['cajas', 2], ['escalera'], ['foso'],
      ['capsula', 'energy'], ['muro', 1], ['cajas', 3], ['foso'], ['pinchos'], ['escalera'], ['muro', 2],
      ['capsula', 'magnet'], ['foso'], ['cajas', 2], ['fosos'], ['muro', 1], ['escalera'], ['cajas', 2], ['foso'],
    ],
  }),
  build({
    name: 'Muelle de carga',
    speed: 285,
    palette: 0,
    mission: { type: 'stomp', n: 4 },
    receta: [
      ['drones', 1], ['foso'], ['muro', 1], ['rodillos', 1], ['cajas', 2], ['drones', 2], ['capsula', 'shield'],
      ['fosos'], ['rodillos', 2], ['muro', 2], ['escalera'], ['drones', 2], ['pinchos'], ['capsula', 'coins'],
      ['foso'], ['rodillos', 1], ['cajas', 2], ['muro', 1], ['drones', 1], ['foso'], ['escalera'],
    ],
  }),
  build({
    name: 'Avenida de drones',
    speed: 305,
    palette: 0,
    mission: { type: 'stomp', n: 6 },
    receta: [
      ['drones', 2], ['foso'], ['drones', 3], ['capsula', 'magnet'], ['pinchos'], ['drones', 2], ['terraza', 'shield'],
      ['fosos'], ['rodillos', 2], ['drones', 3], ['muro', 2], ['cajas', 2], ['foso'], ['drones', 2], ['pinchos'],
      ['capsula', 'energy'], ['rodillos', 1], ['drones', 2], ['foso'], ['escalera'], ['drones', 1],
    ],
  }),
  build({
    name: 'Tejados al atardecer',
    speed: 330,
    palette: 1,
    mission: { type: 'capsules' },
    receta: [
      ['capsula', 'coins'], ['foso'], ['terraza', 'shield'], ['fosos'], ['muro', 2], ['capsula', 'magnet'],
      ['drones', 2], ['escalera'], ['foso'], ['capsula', 'energy'], ['pinchos'], ['rodillos', 2], ['terraza', 'coins'],
      ['fosos'], ['cajas', 3], ['foso'], ['capsula', 'shield'], ['muro', 1], ['drones', 2], ['escalera'], ['foso'],
      ['capsula', 'coins'], ['pinchos'],
    ],
  }),
  build({
    name: 'Fábrica de noche',
    speed: 355,
    palette: 2,
    mission: { type: 'nohit' },
    receta: [
      ['foso'], ['muro', 1], ['drones', 2], ['capsula', 'shield'], ['pinchos'], ['fosos'], ['rodillos', 2],
      ['escalera'], ['muro', 2], ['foso'], ['cajas', 3], ['pinchos'], ['drones', 3], ['terraza', 'energy'],
      ['fosos'], ['rodillos', 2], ['muro', 1], ['foso'], ['pinchos'], ['capsula', 'magnet'], ['drones', 2],
      ['fosos'], ['muro', 2], ['escalera'],
    ],
  }),
  build({
    name: 'Torre de neón',
    speed: 380,
    palette: 2,
    mission: { type: 'crates', n: 8 },
    receta: [
      ['cajas', 3], ['fosos'], ['drones', 2], ['cajas', 3], ['pinchos'], ['terraza', 'shield'], ['rodillos', 2],
      ['cajas', 2], ['foso'], ['muro', 2], ['drones', 3], ['capsula', 'energy'], ['fosos'], ['cajas', 3],
      ['pinchos'], ['escalera'], ['rodillos', 2], ['foso'], ['cajas', 2], ['muro', 1], ['drones', 2], ['fosos'],
      ['capsula', 'magnet'], ['pinchos'], ['cajas', 2],
    ],
  }),
];

