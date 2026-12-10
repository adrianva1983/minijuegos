// Geometría de la pista para el dibujo en 3D, sin three.js (se prueba en Node).
// Coordenadas del espacio 3D: X = x del mundo, Y = altura, Z = y del mundo.

export const CAM_H = 34; // altura de la cámara sobre el kart
export const CAM_BACK = 70; // distancia de la cámara por detrás del kart
export const DECK = 8; // grosor del tablero de un puente

/** Altura del suelo en el punto i de la pista, a `lateral` del centro (con peralte). */
export function groundAt(track, i, lateral) {
  const n = track.n;
  const j = ((i % n) + n) % n;
  return track.pts[j].h - lateral * Math.sin(track.bank[j]);
}

/**
 * Mallas de la carretera y de los bordillos.
 * road: 2 vértices por punto (izquierda, derecha); kerb: 4 por punto (bandas a los dos lados).
 * Cada una: { positions: Float32Array (x,y,z), uvs: Float32Array (u,v), index: Uint32Array }.
 */
export function roadStrip(track, { kerb = 8, vScale = 1 / 40 } = {}) {
  const { pts, dirs, n, halfWidth: hw, spacing } = track;
  const vertex = (out, o, i, lat, lift) => {
    const p = pts[i], d = dirs[i];
    out[o] = p.x - d.y * lat;
    out[o + 1] = groundAt(track, i, lat) + lift;
    out[o + 2] = p.y + d.x * lat;
  };
  const road = { positions: new Float32Array(n * 6), uvs: new Float32Array(n * 4), index: new Uint32Array(n * 6) };
  const kb = { positions: new Float32Array(n * 12), uvs: new Float32Array(n * 8), index: new Uint32Array(n * 12) };
  for (let i = 0; i < n; i++) {
    const v = i * spacing * vScale;
    vertex(road.positions, i * 6, i, -hw, 0);
    vertex(road.positions, i * 6 + 3, i, hw, 0);
    road.uvs.set([0, v, 1, v], i * 4);
    vertex(kb.positions, i * 12, i, -hw - kerb, 0.3);
    vertex(kb.positions, i * 12 + 3, i, -hw, 0.3);
    vertex(kb.positions, i * 12 + 6, i, hw, 0.3);
    vertex(kb.positions, i * 12 + 9, i, hw + kerb, 0.3);
    kb.uvs.set([0, v, 1, v, 0, v, 1, v], i * 8);
    const j = (i + 1) % n;
    // Triángulos con la cara hacia arriba: (derecha − izquierda) × (delante − izquierda) apunta a +Y.
    const a = i * 2, b = i * 2 + 1, c = j * 2, d = j * 2 + 1;
    road.index.set([a, b, c, b, d, c], i * 6);
    const A = i * 4, C = j * 4;
    kb.index.set([A, A + 1, C, A + 1, C + 1, C, A + 2, A + 3, C + 2, A + 3, C + 3, C + 2], i * 12);
  }
  return { road, kerb: kb };
}

export const RAMP_LEN = 12; // puntos de pista que ocupa una rampa (termina en el punto del salto)
export const RAMP_H = 8; // altura de la rampa en su punta

/** Cuánto levanta la rampa el suelo en el punto i, a `lateral` del centro (0 fuera de las rampas). */
export function rampLift(track, i, lateral) {
  if (!track.jumps?.length || Math.abs(lateral) > track.halfWidth) return 0;
  const n = track.n;
  for (const j of track.jumps) {
    const back = (((j - i) % n) + n) % n; // puntos que faltan para la punta
    if (back < RAMP_LEN) return RAMP_H * (1 - back / RAMP_LEN);
  }
  return 0;
}

/**
 * Pistas a varios niveles: altura del terreno en (x, y) sin colinas. Desde cada tramo de carretera el
 * suelo sube como mucho `rise` por unidad de distancia, y se queda con la más baja: nunca tapa una
 * carretera, bajo un puente sigue a la de abajo y no hay paredes (los tramos altos van sobre pilares).
 * Devuelve { h, i, lateral, beyond }: punto de la pista más cercano, a qué distancia lateral, y cuánto
 * queda fuera de su borde. step > 1 mira solo uno de cada `step` puntos (más rápido, casi igual).
 */
// Por pista: x, y, altura, dirección y seno del peralte de cada punto en arrays planos (el terreno los recorre mucho).
const flat = new WeakMap();
function flatPoints(track) {
  let f = flat.get(track);
  if (!f) {
    const n = track.n;
    f = { X: new Float64Array(n), Y: new Float64Array(n), H: new Float64Array(n), DX: new Float64Array(n), DY: new Float64Array(n), SB: new Float64Array(n) };
    for (let k = 0; k < n; k++) {
      f.X[k] = track.pts[k].x; f.Y[k] = track.pts[k].y; f.H[k] = track.pts[k].h;
      f.DX[k] = track.dirs[k].x; f.DY[k] = track.dirs[k].y; f.SB[k] = Math.sin(track.bank[k]);
    }
    flat.set(track, f);
  }
  return f;
}

export function layeredTerrain(track, x, y, rise = 0.35, step = 1) {
  const { n, halfWidth } = track;
  const { X, Y, H, DX, DY, SB } = flatPoints(track);
  const edge = halfWidth + 8;
  let h = Infinity, nd2 = Infinity, ni = 0;
  for (let k = 0; k < n; k += step) {
    const dx = x - X[k], dy = y - Y[k];
    const d2 = dx * dx + dy * dy;
    if (d2 < nd2) { nd2 = d2; ni = k; }
    // El peralte mueve el borde como mucho edge·|seno|: si ni así baja de h, este punto no cuenta.
    const reach = H[k] - edge * Math.abs(SB[k]);
    if (reach >= h) continue;
    const d = Math.sqrt(d2);
    if (reach + rise * (d - edge) >= h) continue;
    let lat = DX[k] * dy - DY[k] * dx;
    if (lat > edge) lat = edge;
    else if (lat < -edge) lat = -edge;
    const g = H[k] - lat * SB[k] + (d > edge ? rise * (d - edge) : 0);
    if (g < h) h = g;
  }
  const dx = x - X[ni], dy = y - Y[ni];
  return { h, i: ni, lateral: DX[ni] * dy - DY[ni] * dx, beyond: Math.max(0, Math.sqrt(nd2) - edge) };
}

/** ¿Pasa otro tramo de carretera por debajo del punto i? (Ahí no se pueden poner pilares.) */
export function roadBelow(track, i, margin = 20) {
  const { pts, n, halfWidth } = track;
  const p = pts[i], reach = (halfWidth * 2 + margin) ** 2;
  for (let k = 0; k < n; k++) {
    if (pts[k].h < p.h - 30 && (pts[k].x - p.x) ** 2 + (pts[k].y - p.y) ** 2 < reach) return true;
  }
  return false;
}

export const BOARD_OFF = 40; // distancia del cartel de curva al borde de la carretera
const BOARD_CURV = 0.005; // curvatura a partir de la que se pone cartel
const BOARD_GAP = 5; // puntos de pista entre dos carteles

/**
 * Carteles de curva (flechas) por fuera de las curvas cerradas: [{ i, lat, side }]. side es hacia dónde
 * gira la carretera (+1 hacia el lado de lateral positivo). Nunca encima de otro tramo de carretera, ni en
 * un tablero con muro o colgados en el aire (pistas a varios niveles).
 */
export function curveBoards(track) {
  const { n, pts, dirs, curv, halfWidth } = track;
  const off = halfWidth + BOARD_OFF;
  const clear = (off + 4) ** 2;
  const out = [];
  let last = -Infinity;
  for (let i = 0; i < n; i++) {
    if (Math.abs(curv[i]) < BOARD_CURV || i - last < BOARD_GAP) continue;
    const side = Math.sign(curv[i]);
    const lat = -side * off, p = pts[i], d = dirs[i];
    const x = p.x - d.y * lat, y = p.y + d.x * lat;
    let free = true;
    for (let k = 0; k < n && free; k++) {
      const gap = Math.min(Math.abs(k - i), n - Math.abs(k - i));
      if (gap > 12 && (pts[k].x - x) ** 2 + (pts[k].y - y) ** 2 < clear) free = false;
    }
    if (!free) continue;
    if (track.layers && (track.wall[i] || Math.abs(layeredTerrain(track, x, y).h - groundAt(track, i, -side * (halfWidth + 8))) > 6)) continue;
    out.push({ i, lat, side });
    last = i;
  }
  return out;
}
