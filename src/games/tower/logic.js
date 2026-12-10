// «Rascacielos»: apila los pisos de un edificio, en 3D. Cada piso nuevo va y viene por encima del de abajo,
// un piso a lo ancho (eje x) y el siguiente a lo hondo (eje z). Al soltarlo, lo que sobresale se corta y cae.
// Si cae justo encima es «perfecto»: a partir de tres seguidos el piso recupera tamaño. Sin dibujo: solo reglas.
// Medidas en unidades del mundo; x, z son el centro del piso; w es su ancho (x) y d su fondo (z).

export const START = 100; // lado de la base y del primer piso
export const RANGE = 150; // hasta dónde se aleja el piso que se mueve, a cada lado del de abajo
export const PERFECT = 3; // margen para que cuente como perfecto
export const GROW = 6; // lo que crece el piso con una racha de perfectos
const STREAK = 3; // perfectos seguidos para empezar a crecer
const SIZE = { x: 'w', z: 'd' }; // qué medida corta cada eje

/** Velocidad del piso que se mueve (unidades/s) según los pisos ya puestos; con tope. */
export const speedFor = (floors) => Math.min(110 + floors * 4, 300);

export function createTower() {
  const s = { blocks: [{ x: 0, z: 0, w: START, d: START }], cur: null, floors: 0, score: 0, combo: 0, over: false };
  spawn(s);
  return s;
}

/** Nuevo piso del tamaño del de arriba, alineado con él, que entra por un lado de su eje. */
function spawn(s) {
  const top = s.blocks[s.blocks.length - 1];
  const axis = s.floors % 2 === 0 ? 'x' : 'z';
  s.cur = { ...top, axis, dir: 1 };
  s.cur[axis] = top[axis] - RANGE;
}

/** Mueve el piso de un lado a otro por encima del de abajo (rebota a RANGE de su centro). */
export function stepTower(s, dt) {
  if (s.over) return;
  const c = s.cur, mid = s.blocks[s.blocks.length - 1][c.axis];
  const lo = mid - RANGE, hi = mid + RANGE;
  let p = c[c.axis] + c.dir * speedFor(s.floors) * dt;
  if (p > hi) { p = hi - (p - hi); c.dir = -1; }
  if (p < lo) { p = lo + (lo - p); c.dir = 1; }
  c[c.axis] = Math.min(hi, Math.max(lo, p));
}

/**
 * Suelta el piso. Devuelve { kind: 'perfect' | 'cut' | 'miss' | 'over', piece } (piece: el trozo que cae,
 * { x, z, w, d, y } con y = número de piso).
 */
export function drop(s) {
  if (s.over) return { kind: 'over', piece: null };
  const top = s.blocks[s.blocks.length - 1], c = s.cur, ax = c.axis, sz = SIZE[ax];
  const y = s.blocks.length;
  const block = { x: c.x, z: c.z, w: c.w, d: c.d };
  const a = Math.max(c[ax] - c[sz] / 2, top[ax] - top[sz] / 2), b = Math.min(c[ax] + c[sz] / 2, top[ax] + top[sz] / 2);
  if (b - a <= 0) {
    s.over = true;
    return { kind: 'miss', piece: { ...block, y } };
  }
  let kind, piece = null;
  if (Math.abs(c[ax] - top[ax]) <= PERFECT) {
    kind = 'perfect';
    s.combo++;
    block[ax] = top[ax];
    if (s.combo >= STREAK) block[sz] = Math.min(START, block[sz] + GROW); // crece centrado
  } else {
    kind = 'cut';
    s.combo = 0;
    block[ax] = (a + b) / 2;
    block[sz] = b - a;
    piece = { ...block, y };
    const lo = c[ax] - c[sz] / 2, hi = c[ax] + c[sz] / 2;
    const [p0, p1] = c[ax] < top[ax] ? [lo, a] : [b, hi];
    piece[ax] = (p0 + p1) / 2;
    piece[sz] = p1 - p0;
  }
  s.blocks.push(block);
  s.floors++;
  s.score += 1 + (kind === 'perfect' ? Math.min(s.combo, 5) : 0);
  spawn(s);
  return { kind, piece };
}
