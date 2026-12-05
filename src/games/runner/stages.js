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

// Alturas de los drones: «a» a la altura de la cabeza (se pasa corriendo, pero castiga saltar
// debajo... a medias), «b» bajo (hay que saltarlo o aplastarlo), «c» en el cielo (castiga saltar).
const DRONE_Y = { a: GROUND - 74, b: GROUND - 42, c: GROUND - 130 };
const DRONE_STEP = 200;

// Cada tramo recibe la velocidad de la etapa y devuelve { w, items } con x relativas a su inicio.
const TRAMOS = {
  // Foso de salto simple (k: ancho en segundos de carrera; un salto simple cubre ~0,69 s)
  foso: (v, k = 0.55) => {
    const w = Math.round(v * k);
    return { w, items: [{ t: 'pit', x: 0, w }, ...coinArc(w / 2, GROUND - 80)] };
  },
  // Foso ancho: solo se pasa con doble salto; las monedas van altas
  abismo: (v) => {
    const w = Math.round(v * 0.82);
    return { w, items: [{ t: 'pit', x: 0, w }, ...coinArc(w / 2, GROUND - 150, 5, 22)] };
  },
  // Dos fosos seguidos con una isla corta en medio
  fosos: (v) => {
    const w = Math.round(v * 0.5);
    const isla = Math.round(v * 0.6);
    return {
      w: w * 2 + isla,
      items: [
        { t: 'pit', x: 0, w }, ...coinArc(w / 2, GROUND - 80, 3),
        { t: 'pit', x: w + isla, w }, ...coinArc(w + isla + w / 2, GROUND - 80, 3),
      ],
    };
  },
  // Foso largo con pasarelas flotantes: hay que ir saltando de una a otra
  puente: (v, n = 3) => {
    const g = Math.round(v * 0.45);
    const pw = 100;
    const w = (n + 1) * g + n * pw;
    const items = [{ t: 'pit', x: 0, w }];
    for (let i = 0; i < n; i++) {
      const x = g + i * (g + pw);
      items.push({ t: 'plat', x, y: GROUND - 55, w: pw }, ...coinRow(x + 22, GROUND - 75, 3, 28));
    }
    return { w, items };
  },
  // Foso y, al otro lado, un robot rodante que viene a por ti
  fosorodillo: (v) => {
    const w = Math.round(v * 0.55);
    return {
      w: w + Math.round(v * 0.6) + 220,
      items: [{ t: 'pit', x: 0, w }, ...coinArc(w / 2, GROUND - 80, 3), { t: 'roller', x: w + Math.round(v * 0.6) + 190 }],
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
  // Muro de cajas en el suelo (1 a 3 de alto): hay que saltarlo o subirse encima
  muro: (v, alto = 1) => ({
    w: 32,
    items: [
      ...Array.from({ length: alto }, (_, k) => ({ t: 'crate', x: 0, y: GROUND - 32 * (k + 1) })),
      ...coinArc(16, GROUND - 32 * alto - 50, 3),
    ],
  }),
  // Muro de dos cajas con pinchos justo detrás
  muropinchos: (v) => {
    const sw = Math.round(v * 0.3);
    return {
      w: 32 + sw,
      items: [
        { t: 'crate', x: 0, y: GROUND - 32 }, { t: 'crate', x: 0, y: GROUND - 64 },
        { t: 'spikes', x: 32, w: sw }, ...coinArc(32 + sw / 2, GROUND - 120, 3),
      ],
    };
  },
  // Escalera de plataformas; con foso debajo, caerse cuesta un corazón
  escalera: (v, foso = false) => ({
    w: foso ? 560 : 540,
    items: [
      ...(foso ? [{ t: 'pit', x: 150, w: 410 }] : []),
      { t: 'plat', x: 0, y: 240, w: 140 }, ...coinRow(25, 222, 4, 30),
      { t: 'plat', x: 200, y: 200, w: 140 }, ...coinRow(225, 182, 4, 30),
      { t: 'plat', x: 400, y: 160, w: 140 }, ...coinRow(425, 142, 4, 30),
    ],
  }),
  // Plataformas altas con cápsula encima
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
  // Drones según un patrón de alturas, p. ej. 'bcb'
  drones: (v, patron = 'a') => ({
    w: patron.length * DRONE_STEP,
    items: [...patron].flatMap((h, i) => {
      const x = i * DRONE_STEP;
      const coins =
        h === 'b' ? coinArc(x + 17, GROUND - 95, 3) : h === 'a' ? coinRow(x + 3, 168, 2, 28) : coinRow(x + 3, GROUND - 18, 2, 28);
      return [{ t: 'drone', x, y: DRONE_Y[h] }, ...coins];
    }),
  }),
  // Robots rodantes que vienen hacia ti
  rodillos: (v, n = 2, paso = 320) => ({
    w: n * paso,
    items: Array.from({ length: n }, (_, i) => [
      { t: 'roller', x: i * paso + 120 },
      ...coinArc(i * paso + 60, GROUND - 90, 3),
    ]).flat(),
  }),
  // Pinchos eléctricos: no se pueden pisar (k: ancho en segundos de carrera)
  pinchos: (v, k = 0.35) => {
    const w = Math.round(v * k);
    return { w, items: [{ t: 'spikes', x: 0, w }, ...coinArc(w / 2, GROUND - 90)] };
  },
};

/**
 * Monta una etapa a partir de su receta. Cada paso es [tramo, ...args].
 * Entre tramos hay un llano de speed * gap px (gap en segundos); al final, un llano hasta la meta.
 * need: estrellas en total que hacen falta para abrirla.
 */
function build({ name, speed, gap, need = 0, palette, mission, receta }) {
  const items = [];
  const tramos = []; // [nombre, inicio, fin] para depurar y para los tests
  let x = 600; // llano inicial
  for (const [tramo, ...args] of receta) {
    const t = TRAMOS[tramo](speed, ...args);
    for (const it of t.items) items.push({ ...it, x: Math.round(it.x + x) });
    tramos.push([tramo, x, x + t.w]);
    x += t.w + Math.round(speed * gap);
  }
  const length = x + 500;
  return { name, speed, gap, need, palette, mission, length, items, tramos };
}

export const STAGES = [
  build({
    name: 'Amanecer en la azotea',
    speed: 270,
    gap: 0.8,
    palette: 3,
    mission: { type: 'crates', n: 5 },
    receta: [
      ['cajas', 2], ['foso'], ['drones', 'b'], ['capsula', 'coins'], ['muro', 1], ['cajas', 2], ['escalera'],
      ['foso'], ['drones', 'ab'], ['capsula', 'energy'], ['muro', 2], ['cajas', 3], ['pinchos'], ['fosos'],
      ['escalera'], ['drones', 'b'], ['muropinchos'], ['capsula', 'magnet'], ['foso'], ['cajas', 2], ['abismo'],
      ['muro', 1], ['cajas', 2], ['foso'], ['drones', 'ab'], ['pinchos'],
    ],
  }),
  build({
    name: 'Muelle de carga',
    speed: 300,
    gap: 0.65,
    palette: 0,
    mission: { type: 'stomp', n: 6 },
    receta: [
      ['drones', 'b'], ['foso'], ['rodillos', 2], ['muro', 2], ['drones', 'bb'], ['capsula', 'shield'], ['fosos'],
      ['fosorodillo'], ['abismo'], ['drones', 'ac'], ['pinchos'], ['muropinchos'], ['capsula', 'coins'],
      ['rodillos', 2, 240], ['puente', 2], ['drones', 'bab'], ['foso'], ['cajas', 2], ['fosorodillo'], ['muro', 2],
      ['abismo'], ['escalera'], ['drones', 'b'], ['fosos'], ['rodillos', 2], ['muro', 2],
    ],
  }),
  build({
    name: 'Avenida de drones',
    speed: 325,
    gap: 0.55,
    need: 2,
    palette: 0,
    mission: { type: 'stomp', n: 9 },
    receta: [
      ['drones', 'bb'], ['foso'], ['drones', 'cbc'], ['capsula', 'magnet'], ['pinchos'], ['drones', 'bab'],
      ['terraza', 'shield'], ['abismo'], ['rodillos', 2, 240], ['drones', 'bcb'], ['muropinchos'], ['puente', 3],
      ['drones', 'bb'], ['fosorodillo'], ['pinchos', 0.45], ['capsula', 'energy'], ['drones', 'cbcb'], ['abismo'],
      ['escalera', true], ['drones', 'bab'], ['fosos'], ['drones', 'b'], ['muro', 3], ['drones', 'cbc'], ['foso'],
    ],
  }),
  build({
    name: 'Tejados al atardecer',
    speed: 350,
    gap: 0.5,
    need: 4,
    palette: 1,
    mission: { type: 'capsules' },
    receta: [
      ['capsula', 'coins'], ['abismo'], ['terraza', 'shield'], ['fosos'], ['muro', 3], ['capsula', 'magnet'],
      ['drones', 'bc'], ['escalera', true], ['puente', 3], ['capsula', 'coins'], ['pinchos', 0.45], ['fosorodillo'],
      ['terraza', 'coins'], ['abismo'], ['cajas', 3], ['drones', 'bab'], ['capsula', 'shield'], ['muropinchos'],
      ['puente', 2], ['drones', 'cbc'], ['escalera', true], ['abismo'], ['capsula', 'coins'], ['pinchos', 0.45],
      ['fosos'], ['rodillos', 2, 240], ['abismo'],
    ],
  }),
  build({
    name: 'Fábrica de noche',
    speed: 375,
    gap: 0.45,
    need: 7,
    palette: 2,
    mission: { type: 'nohit' },
    receta: [
      ['foso'], ['muro', 2], ['drones', 'bb'], ['capsula', 'shield'], ['pinchos', 0.45], ['fosos'],
      ['rodillos', 3, 220], ['escalera', true], ['abismo'], ['muro', 3], ['drones', 'cbc'], ['muropinchos'],
      ['puente', 3], ['fosorodillo'], ['pinchos', 0.5], ['drones', 'bab'], ['terraza', 'magnet'], ['abismo'],
      ['rodillos', 2, 220], ['muropinchos'], ['fosos'], ['drones', 'bcb'], ['puente', 3], ['abismo'], ['muro', 3],
      ['escalera', true], ['drones', 'bcbc'], ['fosos'],
    ],
  }),
  build({
    name: 'Torre de neón',
    speed: 400,
    gap: 0.4,
    need: 10,
    palette: 2,
    mission: { type: 'crates', n: 14 },
    receta: [
      ['cajas', 3], ['fosos'], ['drones', 'bcb'], ['cajas', 3], ['pinchos', 0.5], ['terraza', 'shield'],
      ['fosorodillo'], ['abismo'], ['cajas', 3], ['muropinchos'], ['drones', 'cbcb'], ['puente', 3], ['cajas', 3],
      ['rodillos', 3, 200], ['escalera', true], ['abismo'], ['muro', 3], ['drones', 'bab'], ['pinchos', 0.5],
      ['puente', 4], ['cajas', 2], ['fosorodillo'], ['muropinchos'], ['abismo'], ['drones', 'bcbc'], ['fosos'],
      ['cajas', 3], ['abismo'], ['muro', 3], ['puente', 3], ['cajas', 3],
    ],
  }),
];
