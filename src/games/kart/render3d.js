// Dibujo en 3D real (WebGL con three.js) para «Derrape Total 3D». Misma interfaz que render.js
// (cam, resize, follow, project, draw) más setTrack, shake y dispose. Un solo WebGLRenderer por sesión:
// al cambiar de circuito solo se rehace la escena. El canvas WebGL va debajo del canvas 2D del juego,
// que sigue dibujando partículas, aura, chispas y el marcador en un sistema de coordenadas de baja
// resolución (como render.js), para que project() y las partículas funcionen igual.
import * as THREE from '../../vendor/three/three.module.js';
import { makeRng, angleDiff, clamp } from '../../core/math.js';
import { nearest, MUD_R } from './logic.js';
import { roadStrip, groundAt, rampLift, layeredTerrain, roadBelow, curveBoards, DECK, RAMP_LEN, RAMP_H } from './track-geo.js';
import { DECOR, DECOR_F, ITEMS, ITEM_F, BLOCK_OF, buildScenery, drawItemBubble, drawAura, drawKart, ready } from './render.js';

// Los karts son los mismos dibujos que en el 2D (drawKart), pintados en un lienzo pequeño por kart
// que se pone en un sprite que mira a la cámara. El kart mide 25 de ancho, como en el 2D.
const KART_W = 25;
const KART_CANVAS = [256, 192]; // lienzo del kart (con margen para el humo, el turbo y la inclinación)
const KART_PX = 150; // ancho en píxeles del kart dentro del lienzo
const KART_BASE = 185; // fila del lienzo donde apoya el kart

const CAM_DIST = 70; // como en render.js: la cámara va 70 por detrás del kart
const KERB = 8;
const TILE = 128; // unidades del mundo por repetición de la textura del suelo (cuadros de 64)
const ROAD_V = 1 / 140; // repetición de la textura de la carretera a lo largo
const CELL = 36; // lado de la cuadrícula del terreno
const MARGIN = 900; // terreno alrededor del circuito
const FOG_NEAR = 520, FOG_FAR = 2300;
const SKY_R = 2000; // radio del cilindro de colinas lejanas
const SKY_H = 640; // alto del cilindro (el horizonte queda en medio)
// Altura de las colinas que se levantan lejos de la pista, por tema (negativo: el suelo cae, islas en el cielo).
const HILLS = { meadow: 70, desert: 45, neon: 0, snow: 120, beach: 22, volcano: 110, jungle: 90, night: 60, sky: -170, canyon: 170, harbor: -20, tower: 45 };
const MUD_COL = { meadow: ['#6b4a2b', '#8a6440', '#4e3520'], desert: ['#c48a3f', '#dba55a', '#9c6a2c'], neon: ['#173a73', '#2a62b8', '#38f9d7'],
  snow: ['#9fd3f0', '#e3f6ff', '#6fb3dc'], beach: ['#2f9ed8', '#8fe0f8', '#1f7fb5'], volcano: ['#ff5a1f', '#ffc04d', '#b3260f'],
  jungle: ['#5a4a2a', '#7d6a3e', '#3e3018'], night: ['#1c2b52', '#3b5998', '#c5d3ff'], sky: ['#8fa6d9', '#d5e0ff', '#6f86c4'],
    canyon: ['#8a4a2a', '#a8643c', '#6a351c'], harbor: ['#2f9ed8', '#8fe0f8', '#1f7fb5'], tower: ['#4a3a5a', '#6a5a7a', '#2e2440'] };
// Motitas del suelo por tema: [color, tamaño].
const SPECKS = {
  meadow: [['rgba(20,80,20,0.25)', 6], ['#fff6a8', 4], ['#ffffff', 4], ['#ff8fb1', 4]],
  desert: [['rgba(120,80,30,0.35)', 5], ['rgba(255,240,200,0.4)', 5]],
  snow: [['rgba(120,160,210,0.22)', 7], ['#ffffff', 4], ['rgba(90,130,190,0.35)', 5]],
  beach: [['#ffffff', 4], ['#ff9e9e', 4], ['#ffd27f', 4], ['rgba(150,110,60,0.35)', 5]],
  volcano: [['rgba(0,0,0,0.25)', 6], ['rgba(120,90,80,0.35)', 6], ['rgba(255,110,30,0.7)', 3]],
  jungle: [['rgba(10,60,20,0.32)', 8], ['rgba(120,200,80,0.3)', 7], ['#ff5c8a', 4], ['#ffd54f', 4]],
  night: [['rgba(0,0,0,0.25)', 7], ['rgba(120,170,255,0.25)', 5], ['#e8f08a', 3]],
  sky: [['rgba(160,140,220,0.18)', 12], ['rgba(255,255,255,0.85)', 10]],
  canyon: [['rgba(90,30,10,0.3)', 7], ['rgba(255,220,180,0.35)', 5], ['rgba(60,20,10,0.25)', 9]],
  harbor: [['rgba(255,255,255,0.55)', 6], ['rgba(20,80,140,0.3)', 9]],
  tower: [['rgba(20,60,20,0.3)', 6], ['#ffd54f', 4], ['#ff8fb1', 4], ['#ffffff', 4]],
  neon: [],
};

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const hillNoise = (x, y) => (Math.sin(x * 0.0021 + 1.3) * Math.sin(y * 0.0017 + 0.4) + Math.sin((x + y) * 0.0009) * 0.6 + 1.6) / 3.2;

function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

/** Textura de un canvas, en sRGB. */
function canvasTex(c, { repeat = false, nearest: crisp = false, flipY = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = flipY;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (crisp) t.magFilter = THREE.NearestFilter;
  return t;
}

/** ¿Hay WebGL? (sin crear un renderer de three). */
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function createRenderer3d(container) {
  if (typeof document === 'undefined' || !hasWebGL()) return null;
  const canvas = document.createElement('canvas');
  canvas.className = 'kart-3d';
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  container.insertBefore(canvas, container.querySelector('.game-canvas'));
  const basePR = Math.min(globalThis.devicePixelRatio || 1, 1.5);
  let quality = 1;
  // Píxeles que se pintan como mucho (en una pantalla grande, pintar todo es lo que hace ir a tirones).
  const MAX_PIXELS = 1.1e6;
  let sw = 0, sh = 0;
  function applyPixelRatio() {
    const cap = Math.sqrt(MAX_PIXELS / Math.max(1, sw * sh));
    renderer.setPixelRatio(Math.max(0.5, Math.min(basePR, cap)) * quality);
  }
  renderer.setPixelRatio(basePR);
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 2, 3000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6a6a7a, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(0.4, 1, 0.3);
  scene.add(sun);

  // ---------- Recursos de toda la sesión ----------
  const session = []; // cosas que se liberan en dispose()
  const keep = (x) => { session.push(x); return x; };

  // Mancha de sombra (degradado radial), compartida por karts, decorado y cajas.
  const blobTex = keep((() => {
    const [c, g] = canvas2d(64, 64);
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(0,0,0,0.5)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0.3)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return canvasTex(c);
  })());
  const blobMat = keep(new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  const kartShadowGeo = keep(new THREE.PlaneGeometry(30, 20).rotateX(-Math.PI / 2));

  // Hojas de sprites: una textura (y un material) por fotograma, que comparten la imagen.
  const sheetMats = new Map(); // `${sheet}:${key}` -> SpriteMaterial
  const pendingSheets = [];
  function sheetMat(img, key, rect) {
    const id = `${img === DECOR ? 'd' : 'i'}:${key}`;
    let m = sheetMats.get(id);
    if (m) return m;
    const tex = keep(new THREE.Texture(img ?? undefined));
    tex.colorSpace = THREE.SRGBColorSpace;
    m = keep(new THREE.SpriteMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }));
    const apply = () => {
      const W = img.naturalWidth, H = img.naturalHeight;
      tex.repeat.set(rect[2] / W, rect[3] / H);
      tex.offset.set(rect[0] / W, 1 - (rect[1] + rect[3]) / H);
      tex.needsUpdate = true;
      m.visible = true;
    };
    if (ready(img)) apply();
    else {
      m.visible = false;
      if (img) {
        const on = () => apply();
        img.addEventListener('load', on, { once: true });
        pendingSheets.push([img, on]);
      }
    }
    sheetMats.set(id, m);
    return m;
  }
  const spriteAspect = (rect) => rect[2] / rect[3];

  // Burbujas de las cajas de objeto: una textura por objeto, pintada con el mismo dibujo que en 2D.
  const bubbleMats = new Map();
  const bubbleCanvases = [];
  function paintBubble(g, item) {
    g.clearRect(0, 0, 128, 128);
    drawItemBubble(g, 64, 64, 54, item, 0, ready(ITEMS));
  }
  function bubbleMat(item) {
    let m = bubbleMats.get(item);
    if (m) return m;
    const [c, g] = canvas2d(128, 128);
    paintBubble(g, item);
    const tex = keep(canvasTex(c));
    m = keep(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    bubbleCanvases.push([g, item, tex]);
    bubbleMats.set(item, m);
    return m;
  }
  const repaintBubbles = () => {
    for (const [g, item, tex] of bubbleCanvases) {
      paintBubble(g, item);
      tex.needsUpdate = true;
    }
  };
  if (ITEMS && !ready(ITEMS)) ITEMS.addEventListener('load', repaintBubbles, { once: true });

  const flameMat = keep((() => {
    const [c, g] = canvas2d(32, 32);
    const grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0, '#fff6c0');
    grad.addColorStop(0.4, '#ffcf3f');
    grad.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    return new THREE.SpriteMaterial({ map: keep(canvasTex(c)), transparent: true, depthWrite: false });
  })());

  // Charco de aceite (mancha plana) para los que sueltan los karts.
  const oilMat = keep((() => {
    const [c, g] = canvas2d(64, 32);
    g.fillStyle = '#14122b';
    g.beginPath();
    g.ellipse(32, 16, 30, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(120,200,255,0.35)';
    g.beginPath();
    g.ellipse(22, 12, 10, 4, 0, 0, Math.PI * 2);
    g.fill();
    return new THREE.MeshBasicMaterial({ map: keep(canvasTex(c)), alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  })());
  const oilGeo = keep(new THREE.PlaneGeometry(34, 22).rotateX(-Math.PI / 2));

  // ---------- Estado de la cámara y de la vista ----------
  const cam = { x: 0, y: 0, z: 0, gz: 0, angle: 0, ready: false, kick: 0 };
  let W = 0, H = 0, hy = 0, F = 0, baseF = 0, camHF = 0, camH = 0;
  let shakeX = 0, shakeY = 0;
  let bgTex = null;

  // ---------- Escena del circuito ----------
  let track = null, theme = null;
  let world = null; // Group con todo lo del circuito
  let trackRes = []; // geometrías, materiales y texturas del circuito
  let hcache = new WeakMap();
  let slope = null;
  let skyCyl = null;
  let baseH = 0;

  /** Altura del suelo cerca del punto i de la pista, a `lat` del centro: carretera con peralte y colinas lejos. */
  function surface(i, lat, x, y) {
    const edge = track.halfWidth + KERB;
    const l = clamp(lat, -edge, edge);
    // Entre un punto de la pista y el siguiente la carretera es una rampa recta: se interpola (si no, el kart sube a saltitos).
    const p = track.pts[i], dr = track.dirs[i];
    const u = ((x - p.x) * dr.x + (y - p.y) * dr.y) / track.spacing;
    const a = Math.min(1, Math.abs(u));
    const base = a < 1e-4 ? groundAt(track, i, l) : groundAt(track, i, l) + (groundAt(track, u > 0 ? i + 1 : i - 1, l) - groundAt(track, i, l)) * a;
    const d = Math.abs(lat) - edge;
    if (d <= 0) return base;
    return base + (HILLS[theme.kind] ?? 60) * hillNoise(x, y) * smooth((d - 50) / 420);
  }

  /** Altura del terreno en (x, y). En pistas a varios niveles, bajo un puente es la del tramo de abajo. */
  function terrainAt(x, y) {
    if (track.layers) {
      const g = layeredTerrain(track, x, y);
      return g.h + (HILLS[theme.kind] ?? 60) * hillNoise(x, y) * smooth((g.beyond - 50) / 420);
    }
    const nr = nearest(track, x, y);
    return surface(nr.i, nr.lateral, x, y);
  }

  /** Altura a la que se dibuja un kart u objeto. Con varios niveles manda su z (si la tiene). */
  function heightOf(o) {
    let c = hcache.get(o);
    const z = track.layers && typeof o.z === 'number' ? o.z : null;
    if (c && c.x === o.x && c.y === o.y && c.z === z) return c.h;
    const nr = track.layers
      ? nearest(track, o.x, o.y, c ? c.i : (o.idx ?? null), 30, z ?? cam.gz)
      : nearest(track, o.x, o.y, c ? c.i : (o.idx ?? null));
    const h = z ?? surface(nr.i, nr.lateral, o.x, o.y);
    if (!c) {
      c = { x: 0, y: 0, z: null, i: 0, h: 0, lat: 0 };
      hcache.set(o, c);
    }
    c.z = z;
    c.x = o.x;
    c.y = o.y;
    c.i = nr.i;
    c.h = h;
    c.lat = nr.lateral;
    return h;
  }

  function own(x) {
    trackRes.push(x);
    return x;
  }

  function groundTexture() {
    const [c, g] = canvas2d(128, 128);
    for (let k = 0; k < 4; k++) {
      g.fillStyle = theme.grass[(k === 0 || k === 3) ? 1 : 0];
      g.fillRect((k % 2) * 64, (k >> 1) * 64, 64, 64);
    }
    const rng = makeRng(99);
    const specks = SPECKS[theme.kind] ?? [];
    if (specks.length) {
      for (let i = 0; i < 70; i++) {
        const [col, s] = specks[Math.floor(rng() * specks.length)];
        g.fillStyle = col;
        g.fillRect(rng() * 128, rng() * 128, s, s * 0.8);
      }
    }
    if (theme.kind === 'neon') {
      g.fillStyle = 'rgba(56,249,215,0.35)';
      g.fillRect(0, 0, 128, 2);
      g.fillRect(0, 0, 2, 128);
    }
    const t = own(canvasTex(c, { repeat: true, nearest: true }));
    t.anisotropy = maxAniso;
    return t;
  }

  function roadTexture() {
    const [c, g] = canvas2d(128, 256);
    g.fillStyle = theme.road;
    g.fillRect(0, 0, 128, 256);
    const rng = makeRng(7);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,255,255,0.07)';
      g.fillRect(rng() * 128, rng() * 256, 2, 2);
    }
    g.fillStyle = 'rgba(0,0,0,0.08)';
    g.fillRect(128 * 0.33, 0, 6, 256);
    g.fillRect(128 * 0.67 - 6, 0, 6, 256);
    g.fillStyle = theme.roadEdge;
    g.fillRect(0, 0, 5, 256);
    g.fillRect(123, 0, 5, 256);
    g.fillStyle = theme.kind === 'neon' ? '#38f9d7' : 'rgba(255,255,255,0.85)';
    g.fillRect(5, 0, 4, 256);
    g.fillRect(119, 0, 4, 256);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    for (let y = 0; y < 256; y += 128) g.fillRect(62, y, 4, 55);
    const t = own(canvasTex(c, { repeat: true }));
    t.anisotropy = maxAniso;
    return t;
  }

  function kerbTexture() {
    const [c, g] = canvas2d(8, 48);
    for (let k = 0; k < 6; k++) {
      g.fillStyle = theme.kerb[k % 2];
      g.fillRect(0, k * 8, 8, 8);
    }
    const t = own(canvasTex(c, { repeat: true, nearest: true }));
    t.anisotropy = maxAniso;
    return t;
  }

  /** Malla con posiciones, uvs, colores (opcional) e índices. */
  function mesh(positions, uvs, index, material, colors = null) {
    const geo = own(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (colors) geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const m = new THREE.Mesh(geo, material);
    m.matrixAutoUpdate = false;
    world.add(m);
    return m;
  }

  function buildTerrain() {
    const b = track.bounds;
    const x0 = b.minX - MARGIN, y0 = b.minY - MARGIN;
    const nx = Math.ceil((b.maxX - b.minX + MARGIN * 2) / CELL) + 1;
    const ny = Math.ceil((b.maxY - b.minY + MARGIN * 2) / CELL) + 1;
    const { pts, dirs, n } = track;
    const PX = new Float32Array(n), PY = new Float32Array(n);
    for (let i = 0; i < n; i++) { PX[i] = pts[i].x; PY[i] = pts[i].y; }
    const edge = track.halfWidth + KERB;
    const heights = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      const y = y0 + j * CELL;
      for (let i = 0; i < nx; i++) {
        const x = x0 + i * CELL;
        let best = 0, lat = 0, h;
        if (track.layers) {
          const g = layeredTerrain(track, x, y, 0.35, 3);
          lat = g.lateral;
          h = g.h + (HILLS[theme.kind] ?? 60) * hillNoise(x, y) * smooth((g.beyond - 50) / 420);
          if (g.beyond === 0) h -= 3; // bajo la carretera, un poco por debajo
        } else {
          let bd = Infinity;
          for (let k = 0; k < n; k++) {
            const dx = PX[k] - x, dy = PY[k] - y;
            const d = dx * dx + dy * dy;
            if (d < bd) { bd = d; best = k; }
          }
          const d = dirs[best];
          lat = d.x * (y - PY[best]) - d.y * (x - PX[best]);
          h = surface(best, lat, x, y);
          // Bajo la carretera, el terreno queda un poco por debajo (la carretera es otra malla).
          const out = Math.abs(lat) - edge;
          h -= 3 * (1 - smooth(out / 30));
        }
        // En el borde de la cuadrícula, el terreno llega a la altura del suelo lejano.
        const border = Math.min(i, j, nx - 1 - i, ny - 1 - j) * CELL;
        heights[j * nx + i] = h + (baseH - h) * (1 - smooth((border - CELL) / 380));
      }
    }
    const positions = new Float32Array(nx * ny * 3), uvs = new Float32Array(nx * ny * 2), colors = new Float32Array(nx * ny * 3);
    const L = [0.35, 0.85, 0.4], ll = Math.hypot(...L);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const v = j * nx + i, x = x0 + i * CELL, y = y0 + j * CELL, h = heights[v];
        positions.set([x, h, y], v * 3);
        uvs.set([x / TILE, y / TILE], v * 2);
        const hl = heights[j * nx + Math.max(0, i - 1)], hr = heights[j * nx + Math.min(nx - 1, i + 1)];
        const hd = heights[Math.max(0, j - 1) * nx + i], hu = heights[Math.min(ny - 1, j + 1) * nx + i];
        const gx = (hl - hr) / (2 * CELL), gz = (hd - hu) / (2 * CELL);
        const dot = (gx * L[0] + L[1] + gz * L[2]) / (Math.hypot(gx, 1, gz) * ll);
        const s = 0.7 + 0.36 * Math.max(0, dot);
        colors.set([s, s, s], v * 3);
      }
    }
    const index = new Uint32Array((nx - 1) * (ny - 1) * 6);
    let o = 0;
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const v00 = j * nx + i, v10 = v00 + 1, v01 = v00 + nx, v11 = v01 + 1;
        index[o++] = v00; index[o++] = v01; index[o++] = v10;
        index[o++] = v10; index[o++] = v01; index[o++] = v11;
      }
    }
    const tex = groundTexture();
    mesh(positions, uvs, index, own(new THREE.MeshBasicMaterial({ map: tex, vertexColors: true })), colors);
    // Suelo lejano: un plano enorme a la altura del borde
    const farTex = own(tex.clone());
    farTex.repeat.set(30000 / TILE, 30000 / TILE);
    const far = new THREE.Mesh(own(new THREE.PlaneGeometry(30000, 30000).rotateX(-Math.PI / 2)), own(new THREE.MeshBasicMaterial({ map: farTex, color: 0xd8d8d8 })));
    far.position.set((b.minX + b.maxX) / 2, baseH - 2, (b.minY + b.maxY) / 2);
    world.add(far);
  }

  function buildRoad() {
    const { road, kerb } = roadStrip(track, { kerb: KERB, vScale: ROAD_V });
    const off = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
    mesh(road.positions, road.uvs, road.index, own(new THREE.MeshBasicMaterial({ map: roadTexture(), ...off })));
    mesh(kerb.positions, kerb.uvs, kerb.index, own(new THREE.MeshBasicMaterial({ map: kerbTexture(), ...off })));
    // Faldón bajo los bordillos: tapa el hueco entre la carretera y el terreno.
    const n = track.n, P = kerb.positions;
    const pos = new Float32Array(n * 4 * 3), uv = new Float32Array(n * 4 * 2), idx = new Uint32Array(n * 12);
    for (let i = 0; i < n; i++) {
      for (const [s, src] of [[0, 0], [1, 3]]) {
        const v = i * 4 + s * 2;
        const x = P[i * 12 + src * 3], y = P[i * 12 + src * 3 + 1], z = P[i * 12 + src * 3 + 2];
        pos.set([x, y, z, x, y - 14, z], v * 3);
      }
      const j = (i + 1) % n, a = i * 4, c = j * 4;
      // Lado izquierdo (mira hacia fuera, a la izquierda) y derecho; se dibujan por las dos caras.
      idx.set([a, a + 1, c, a + 1, c + 1, c, a + 2, a + 3, c + 2, a + 3, c + 3, c + 2], i * 12);
    }
    mesh(pos, uv, idx, own(new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.roadEdge).multiplyScalar(0.7), side: THREE.DoubleSide })));
    if (track.layers) buildLayers(road);
  }

  /** Pistas a varios niveles: tablero por debajo, barandillas en los muros, pilares, rampas y torre. */
  function buildLayers(road) {
    const n = track.n, hw = track.halfWidth, edge = hw + KERB;
    const dark = new THREE.Color(theme.roadEdge).multiplyScalar(0.55);
    // Cara de abajo del tablero (se ve al pasar por debajo de un puente).
    {
      const pos = new Float32Array(road.positions);
      for (let v = 1; v < pos.length; v += 3) pos[v] -= DECK;
      const idx = new Uint32Array(road.index.length);
      for (let t = 0; t < idx.length; t += 3) idx.set([road.index[t], road.index[t + 2], road.index[t + 1]], t);
      mesh(pos, road.uvs, idx, own(new THREE.MeshBasicMaterial({ color: dark })));
    }
    // Barandillas en los tramos con muro: una tira vertical a cada lado.
    const walled = [];
    for (let i = 0; i < n; i++) if (track.wall[i] && track.wall[(i + 1) % n]) walled.push(i);
    if (walled.length) {
      const [c, g] = canvas2d(32, 32);
      g.fillStyle = theme.kerb[0];
      g.fillRect(0, 0, 32, 6);
      g.fillRect(0, 16, 32, 4);
      g.fillStyle = theme.kerb[1];
      g.fillRect(0, 0, 5, 32);
      const tex = own(canvasTex(c, { repeat: true, nearest: true, flipY: false }));
      const RH = 12;
      const pos = new Float32Array(walled.length * 2 * 4 * 3), uv = new Float32Array(walled.length * 2 * 4 * 2), idx = new Uint32Array(walled.length * 2 * 6);
      let q = 0;
      for (const i of walled) {
        for (const side of [-1, 1]) {
          const lat = side * edge;
          [i, (i + 1) % n].forEach((j, e) => {
            const p = track.pts[j], d = track.dirs[j], h = groundAt(track, j, lat);
            const x = p.x - d.y * lat, y = p.y + d.x * lat;
            pos.set([x, h, y, x, h + RH, y], (q * 4 + e * 2) * 3);
            uv.set([e * track.spacing / 32, 1, e * track.spacing / 32, 0], (q * 4 + e * 2) * 2);
          });
          const o = q * 4;
          idx.set([o, o + 1, o + 2, o + 1, o + 3, o + 2], q * 6);
          q++;
        }
      }
      mesh(pos, uv, idx, own(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide })));
    }
    // Pilares donde la carretera va por encima del terreno (y no hay otra carretera debajo).
    const spots = [];
    for (let i = 0; i < n; i += 8) {
      const p = track.pts[i];
      if (roadBelow(track, i)) continue;
      for (const side of [-0.6, 0.6]) {
        const lat = side * hw, d = track.dirs[i];
        const x = p.x - d.y * lat, y = p.y + d.x * lat;
        const top = groundAt(track, i, lat) - DECK, bottom = terrainAt(x, y) - 4;
        if (top - bottom > 14) spots.push([x, y, bottom, top]);
      }
    }
    if (spots.length) {
      const geo = own(new THREE.BoxGeometry(12, 1, 12).translate(0, 0.5, 0));
      const mat = own(new THREE.MeshLambertMaterial({ color: new THREE.Color(theme.roadEdge).lerp(new THREE.Color('#d8d0c8'), 0.45) }));
      const inst = new THREE.InstancedMesh(geo, mat, spots.length);
      const m = new THREE.Matrix4();
      spots.forEach(([x, y, b, t], k) => inst.setMatrixAt(k, m.makeScale(1, t - b, 1).setPosition(x, b, y)));
      world.add(inst);
    }
    // Rampas: cuña con flechas que sube hasta la punta del salto.
    if (track.jumps.length) {
      const [c, g] = canvas2d(64, 64);
      g.fillStyle = '#ffcf3f';
      g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#1b1640';
      for (let k = 0; k < 2; k++) {
        const y = 6 + k * 32;
        g.beginPath();
        g.moveTo(8, y + 20); g.lineTo(32, y); g.lineTo(56, y + 20); g.lineTo(46, y + 26); g.lineTo(32, y + 14); g.lineTo(18, y + 26);
        g.closePath();
        g.fill();
      }
      const tex = own(canvasTex(c, { repeat: true, flipY: false }));
      const L = RAMP_LEN + 1, per = L * 4;
      const pos = new Float32Array(track.jumps.length * per * 3), uv = new Float32Array(track.jumps.length * per * 2);
      const index = [];
      track.jumps.forEach((j, r) => {
        const base = r * per;
        for (let s = 0; s < L; s++) {
          const i = (j - RAMP_LEN + s + n) % n;
          for (const [e, lat] of [[0, -hw], [1, hw]]) {
            const p = track.pts[i], d = track.dirs[i], h = groundAt(track, i, lat);
            const x = p.x - d.y * lat, y = p.y + d.x * lat;
            const lift = rampLift(track, i, 0) + 0.3;
            // Arriba (2 vértices) y abajo (2 vértices) por punto.
            pos.set([x, h + lift, y], (base + s * 4 + e) * 3);
            pos.set([x, h, y], (base + s * 4 + 2 + e) * 3);
            uv.set([e * 3, -s / 4], (base + s * 4 + e) * 2);
            uv.set([e * 3, -s / 4], (base + s * 4 + 2 + e) * 2);
          }
          if (s < L - 1) {
            const a = base + s * 4, b = a + 4;
            index.push(a, a + 1, b, a + 1, b + 1, b); // cara de arriba
            index.push(a, b, a + 2, b, b + 2, a + 2, a + 1, a + 3, b + 1, b + 1, a + 3, b + 3); // lados
          }
        }
        const e = base + (L - 1) * 4;
        index.push(e, e + 2, e + 1, e + 1, e + 2, e + 3); // frente
      });
      mesh(pos, uv, new Uint32Array(index), own(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })));
    }
    // Torre en el centro de la espiral.
    const tw = theme.tower;
    if (tw) {
      const ground = terrainAt(tw.x, tw.y) - 10;
      const [c, g] = canvas2d(64, 64);
      g.fillStyle = theme.hills[1];
      g.fillRect(0, 0, 64, 64);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(0, 0, 64, 4);
      g.fillStyle = '#ffd36e';
      for (let k = 0; k < 4; k++) g.fillRect(8 + (k % 2) * 32, 14 + (k >> 1) * 32, 10, 14);
      const tex = own(canvasTex(c, { repeat: true, nearest: true }));
      tex.repeat.set(12, Math.round((tw.h - ground) / 40));
      const body = new THREE.Mesh(own(new THREE.CylinderGeometry(tw.r, tw.r, tw.h - ground, 28, 1, true)), own(new THREE.MeshLambertMaterial({ map: tex })));
      body.position.set(tw.x, (tw.h + ground) / 2, tw.y);
      const roof = new THREE.Mesh(own(new THREE.ConeGeometry(tw.r * 1.15, tw.r * 0.9, 28)), own(new THREE.MeshLambertMaterial({ color: new THREE.Color(theme.kerb[1]) })));
      roof.position.set(tw.x, tw.h + tw.r * 0.45, tw.y);
      world.add(body, roof);
    }
  }

  /** Calcomanías planas sobre la pista (placas, barro, meta): una malla por textura. */
  function decals(list, tex, lift) {
    const pos = new Float32Array(list.length * 12), uv = new Float32Array(list.length * 8), idx = new Uint32Array(list.length * 6);
    list.forEach(([i0, lat, a, b], q) => {
      const n = track.n, i = ((i0 % n) + n) % n;
      const p = track.pts[i], d = track.dirs[i];
      const corners = [[-a, -b, 0, 0], [-a, b, 0, 1], [a, -b, 1, 0], [a, b, 1, 1]];
      corners.forEach(([al, la, u, v], k) => {
        const l = lat + la;
        const x = p.x + d.x * al - d.y * l, y = p.y + d.y * al + d.x * l;
        pos.set([x, groundAt(track, i, l) + slope[i] * al + lift, y], (q * 4 + k) * 3);
        uv.set([u, v], (q * 4 + k) * 2);
      });
      const o = q * 4;
      idx.set([o, o + 1, o + 2, o + 1, o + 3, o + 2], q * 6);
    });
    mesh(pos, uv, idx, own(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.3, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })));
  }

  function buildDecals() {
    const n = track.n, w = track.halfWidth;
    // Meta a cuadros
    {
      const [c, g] = canvas2d(2, 8);
      for (let r = 0; r < 2; r++) for (let k = 0; k < 8; k++) { g.fillStyle = (r + k) & 1 ? '#111' : '#fff'; g.fillRect(r, k, 1, 1); }
      decals([[0, 0, (w * 2) / 8, w]], own(canvasTex(c, { nearest: true, flipY: false })), 0.25);
    }
    // Casillas de salida
    {
      const [c, g] = canvas2d(32, 32);
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(31, 2); g.lineTo(2, 2); g.lineTo(2, 30); g.lineTo(31, 30);
      g.stroke();
      const list = [];
      for (let slot = 0; slot < 6; slot++) list.push([n - 3 - Math.floor(slot / 2) * 4 - (slot % 2) * 2, (slot % 2 ? -1 : 1) * w * 0.4, 14, 13]);
      decals(list, own(canvasTex(c, { flipY: false })), 0.25);
    }
    // Placas de turbo
    if (track.padDefs.length) {
      const [c, g] = canvas2d(104, 88);
      g.translate(52, 44);
      g.scale(2, 2);
      g.fillStyle = '#1b1640';
      g.fillRect(-26, -22, 52, 44);
      g.strokeStyle = '#38f9d7';
      g.lineWidth = 3;
      g.strokeRect(-24.5, -20.5, 49, 41);
      for (let k = 0; k < 3; k++) {
        g.fillStyle = k === 1 ? '#ffcf3f' : '#ff9f43';
        const x = -18 + k * 13;
        g.beginPath();
        g.moveTo(x, -16); g.lineTo(x + 8, -16); g.lineTo(x + 18, 0); g.lineTo(x + 8, 16); g.lineTo(x, 16); g.lineTo(x + 10, 0);
        g.closePath();
        g.fill();
      }
      decals(track.padDefs.map(([f, l]) => [Math.floor(n * f), l * w, 26, 22]), own(canvasTex(c, { flipY: false })), 0.35);
    }
    // Barro, arena movediza o charco
    const muds = track.hazardDefs.filter((h) => h[2] === 'mud');
    if (muds.length) {
      const col = MUD_COL[theme.kind] ?? MUD_COL.meadow;
      const R = 40;
      const [c, g] = canvas2d(R * 2.6, R * 2.2);
      g.translate(R * 1.3, R * 1.1);
      g.fillStyle = col[0];
      g.beginPath();
      for (let a = 0; a < Math.PI * 2; a += 0.4) {
        const r = R * (0.85 + 0.2 * Math.sin(a * 3));
        g.lineTo(Math.cos(a) * r * 1.2, Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
      g.strokeStyle = col[1];
      g.lineWidth = 4;
      for (const r of [0.35, 0.65]) {
        g.beginPath();
        g.ellipse(0, 0, R * r * 1.1, R * r * 0.8, 0.3, 0.3, Math.PI * 1.6);
        g.stroke();
      }
      g.fillStyle = col[2];
      for (let k = 0; k < 6; k++) g.fillRect(Math.cos(k * 2.1) * R * 0.6, Math.sin(k * 2.1) * R * 0.5, 6, 5);
      decals(muds.map(([f, l]) => [Math.floor(n * f), l * w, MUD_R * 1.3, MUD_R * 1.1]), own(canvasTex(c, { flipY: false })), 0.3);
    }
  }

  /** Sombras planas (manchas) de muchos objetos quietos en una sola malla. */
  function blobs(list) {
    if (!list.length) return;
    const pos = new Float32Array(list.length * 12), uv = new Float32Array(list.length * 8), idx = new Uint32Array(list.length * 6);
    list.forEach(([x, y, h, r], q) => {
      [[-1, -1, 0, 0], [-1, 1, 0, 1], [1, -1, 1, 0], [1, 1, 1, 1]].forEach(([dx, dy, u, v], k) => {
        pos.set([x + dx * r, h + 0.6, y + dy * r * 0.7], (q * 4 + k) * 3);
        uv.set([u, v], (q * 4 + k) * 2);
      });
      const o = q * 4;
      idx.set([o, o + 1, o + 2, o + 1, o + 3, o + 2], q * 6);
    });
    mesh(pos, uv, idx, blobMat);
  }

  function sprite(mat, x, y, h, height, w) {
    const s = new THREE.Sprite(mat);
    s.center.set(0.5, 0);
    s.position.set(x, h, y);
    s.scale.set(w, height, 1);
    world.add(s);
    return s;
  }

  function buildScenery3d(seed) {
    const shadows = [];
    for (const o of buildScenery(track, seed)) {
      const h = track.layers ? terrainAt(o.x, o.y) : heightOf(o);
      if (o.cone) {
        sprite(sheetMat(ITEMS, 'cone', ITEM_F.cone), o.x, o.y, h, o.h, o.h * spriteAspect(ITEM_F.cone));
        continue;
      }
      const rect = DECOR_F[o.frame];
      const w = o.h * spriteAspect(rect);
      sprite(sheetMat(DECOR, o.frame, rect), o.x, o.y, h - 1, o.h, o.flip ? -w : w);
      shadows.push([o.x, o.y, h, o.h * 0.32]);
    }
    // Obstáculos sólidos del circuito (neumáticos, barriles, bloques…)
    const name = BLOCK_OF[theme.kind] ?? 'tires';
    const rect = ITEM_F[name], bh = name === 'concrete' ? 26 : 38;
    for (const [f, l, kind] of track.hazardDefs) {
      if (kind === 'mud') continue;
      const i = Math.floor(track.n * f), lat = l * track.halfWidth;
      const p = track.pts[i], d = track.dirs[i];
      const x = p.x - d.y * lat, y = p.y + d.x * lat, h = groundAt(track, i, lat);
      sprite(sheetMat(ITEMS, name, rect), x, y, h, bh, bh * spriteAspect(rect));
      shadows.push([x, y, h, 20]);
    }
    blobs(shadows);
  }

  /** Carteles con flechas por fuera de las curvas cerradas: avisan de hacia dónde gira la carretera. Una sola malla. */
  function buildBoards() {
    const list = curveBoards(track);
    if (!list.length) return;
    const [c, g] = canvas2d(64, 64);
    g.fillStyle = '#5a5a6e';
    g.fillRect(14, 36, 5, 28);
    g.fillRect(45, 36, 5, 28);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 64, 40);
    g.fillStyle = '#14122b';
    g.fillRect(3, 3, 58, 34);
    g.fillStyle = '#ffcf3f';
    for (let k = 0; k < 3; k++) {
      const x = 8 + k * 17;
      g.beginPath();
      g.moveTo(x, 8); g.lineTo(x + 7, 8); g.lineTo(x + 16, 20); g.lineTo(x + 7, 32); g.lineTo(x, 32); g.lineTo(x + 9, 20);
      g.closePath();
      g.fill();
    }
    const tex = own(canvasTex(c, { flipY: false }));
    tex.anisotropy = maxAniso;
    const BW = 46, BH = 42;
    const pos = new Float32Array(list.length * 12), uv = new Float32Array(list.length * 8), idx = new Uint32Array(list.length * 6);
    list.forEach(({ i, lat, side }, q) => {
      const p = track.pts[i], d = track.dirs[i];
      const x = p.x - d.y * lat, y = p.y + d.x * lat;
      const h = terrainAt(x, y) - 1;
      // El cartel mira a los que llegan: va a lo ancho de la pista (lateral positivo, a la derecha).
      const lx = -d.y * (BW / 2), ly = d.x * (BW / 2);
      const u0 = side > 0 ? 0 : 1, u1 = 1 - u0;
      pos.set([x - lx, h + BH, y - ly, x + lx, h + BH, y + ly, x - lx, h, y - ly, x + lx, h, y + ly], q * 12);
      uv.set([u0, 0, u1, 0, u0, 1, u1, 1], q * 8);
      const o = q * 4;
      idx.set([o, o + 2, o + 1, o + 1, o + 2, o + 3], q * 6);
    });
    mesh(pos, uv, idx, own(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide })));
  }

  function buildArch() {
    const off = track.halfWidth + 16, d = track.dirs[0], p = track.pts[0];
    const group = new THREE.Group();
    group.position.set(p.x, track.pts[0].h, p.y);
    group.rotation.y = Math.atan2(-d.x, -d.y); // el eje X local va a lo ancho de la pista
    const postMat = own(new THREE.MeshLambertMaterial({ color: 0x3a3560 }));
    const postGeo = own(new THREE.BoxGeometry(7, 110, 7));
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(s * off, 55 - 12 + s * -Math.sin(track.bank[0]) * off, 0);
      group.add(post);
    }
    const [c, g] = canvas2d(512, 64);
    g.fillStyle = '#14122b';
    g.fillRect(0, 0, 512, 64);
    for (let r = 0; r < 2; r++) for (let k = 0; k < 16; k++) if (!((k + r) & 1)) { g.fillStyle = '#fff'; g.fillRect(k * 32, r * 32, 32, 32); }
    g.fillStyle = 'rgba(20,18,43,0.9)';
    g.fillRect(128, 4, 256, 56);
    g.fillStyle = '#ffcf3f';
    g.font = '800 38px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('DERRAPE TOTAL', 256, 34, 240);
    const face = own(new THREE.MeshBasicMaterial({ map: own(canvasTex(c)) }));
    const dark = own(new THREE.MeshBasicMaterial({ color: 0x14122b }));
    const banner = new THREE.Mesh(own(new THREE.BoxGeometry(off * 2 + 7, 24, 3)), [dark, dark, dark, dark, face, face]);
    banner.position.set(0, 110 - 12 - 12, 0);
    group.add(banner);
    world.add(group);
  }

  function skyTexture() {
    const [c, g] = canvas2d(1024, 256);
    const horizon = 128;
    const rng = makeRng(5);
    // El cilindro estira la textura a lo ancho: lo redondo se dibuja K veces más estrecho.
    const K = (2 * Math.PI * SKY_R / 1024) / (SKY_H / 256);
    const disc = (x, y, r) => { g.beginPath(); g.ellipse(x, y, r / K, r, 0, 0, Math.PI * 2); g.fill(); };
    // Estrellas, sol o luna (arriba, por encima de las colinas)
    if (theme.kind === 'neon' || theme.kind === 'night') {
      for (let i = 0; i < 160; i++) {
        g.fillStyle = `rgba(255,255,255,${0.4 + rng() * 0.5})`;
        g.fillRect(rng() * 1024, rng() * (horizon - 30), 1.5, 1.5);
      }
    }
    if (theme.kind === 'night') {
      g.fillStyle = '#fff6d6';
      disc(700, 40, 16);
      g.fillStyle = theme.sky[0];
      disc(700 + 7 / K, 36, 14);
    } else if (theme.kind === 'sky') {
      g.fillStyle = 'rgba(255,170,110,0.35)';
      disc(600, 92, 34);
      g.fillStyle = '#ffe3b0';
      disc(600, 92, 20);
      g.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 12; i++) {
        const x = rng() * 1024, y = 20 + rng() * 60, w = (30 + rng() * 40) * 2.5 / K;
        g.beginPath(); g.ellipse(x, y, w, w * 0.3, 0, 0, Math.PI * 2); g.ellipse(x + w * 0.5, y - w * 0.15, w * 0.55, w * 0.3, 0, 0, Math.PI * 2); g.fill();
      }
    } else if (theme.kind === 'tower') {
      // Sol de atardecer grande y bajo
      g.fillStyle = 'rgba(255,220,140,0.35)';
      disc(420, 100, 46);
      g.fillStyle = '#ffe9a8';
      disc(420, 100, 30);
    } else if (theme.kind !== 'neon') {
      g.fillStyle = theme.kind === 'desert' || theme.kind === 'canyon' ? '#fff3c4' : theme.kind === 'snow' ? '#fffbe6' : '#ffffff';
      disc(300, 40, 14);
    }
    // Volcán al fondo
    if (theme.kind === 'volcano') {
      g.save();
      g.translate(505, 0);
      g.scale(2.4 / K, 1);
      g.fillStyle = '#2a1414';
      g.beginPath(); g.moveTo(-125, horizon); g.lineTo(-25, 24); g.lineTo(25, 24); g.lineTo(135, horizon); g.fill();
      g.fillStyle = '#ff6a1f';
      g.beginPath(); g.moveTo(-25, 24); g.lineTo(25, 24); g.lineTo(10, 50); g.lineTo(-5, 36); g.lineTo(-17, 56); g.fill();
      g.restore();
    }
    // Dos capas de colinas (en la playa, la de delante es el mar; en el cielo, nubes)
    const layers = theme.kind === 'beach' || theme.kind === 'harbor' ? [[0, 0.9, 3], [1, 0.12, 9]]
      : theme.kind === 'sky' ? [[0, 0.7, 11], [1, 0.4, 17]] : [[0, 1, 3], [1, 0.62, 5]];
    for (const [layer, amp, freq] of layers) {
      g.fillStyle = theme.hills[layer];
      g.beginPath();
      g.moveTo(0, horizon + 24);
      for (let x = 0; x <= 1024; x += 4) {
        const a = (x / 1024) * Math.PI * 2;
        g.lineTo(x, horizon - 88 * amp * (0.55 + 0.45 * Math.sin(a * freq) * Math.sin(a * freq * 0.46 + layer + 1)));
      }
      g.lineTo(1024, horizon + 24);
      g.fill();
    }
    // Neblina en el horizonte y, debajo, el color de la niebla
    const fog = g.createLinearGradient(0, horizon - 30, 0, horizon + 24);
    fog.addColorStop(0, `${theme.fog}00`);
    fog.addColorStop(1, theme.fog);
    g.fillStyle = fog;
    g.fillRect(0, horizon - 30, 1024, 54);
    g.fillStyle = theme.fog;
    g.fillRect(0, horizon + 24, 1024, 256);
    const t = own(canvasTex(c));
    t.wrapS = THREE.RepeatWrapping;
    return t;
  }

  function buildSky() {
    const mat = own(new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, alphaTest: 0.5 }));
    skyCyl = new THREE.Mesh(own(new THREE.CylinderGeometry(SKY_R, SKY_R, SKY_H, 40, 1, true)), mat);
    world.add(skyCyl);
    scene.fog = new THREE.Fog(theme.fog, FOG_NEAR, FOG_FAR);
    paintBackground();
  }

  /** Fondo: degradado del cielo hasta el horizonte y color de niebla por debajo. */
  function paintBackground() {
    if (!theme || !H) return;
    bgTex?.dispose();
    const [c, g] = canvas2d(2, 256);
    const f = clamp(hy / H, 0.05, 0.95);
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, theme.sky[0]);
    grad.addColorStop(f, theme.sky[1]);
    grad.addColorStop(Math.min(1, f + 0.001), theme.fog);
    grad.addColorStop(1, theme.fog);
    g.fillStyle = grad;
    g.fillRect(0, 0, 2, 256);
    bgTex = canvasTex(c);
    scene.background = bgTex;
  }

  function clearWorld() {
    if (world) scene.remove(world);
    for (const r of trackRes) r.dispose?.();
    trackRes = [];
    world = null;
    skyCyl = null;
    pools.box.length = pools.coin.length = pools.oil.length = pools.rocket.length = 0;
  }

  // Grupos de objetos que se mueven: se reutilizan entre fotogramas.
  const pools = { box: [], coin: [], oil: [], rocket: [] };

  function setTrack(t, seed = 1) {
    clearWorld();
    track = t;
    theme = t.theme;
    hcache = new WeakMap();
    world = new THREE.Group();
    scene.add(world);
    const n = t.n;
    slope = new Float32Array(n);
    let minH = Infinity;
    for (let i = 0; i < n; i++) {
      slope[i] = (t.pts[(i + 1) % n].h - t.pts[(i - 1 + n) % n].h) / (2 * t.spacing);
      minH = Math.min(minH, t.pts[i].h);
    }
    baseH = minH + Math.min(0, HILLS[theme.kind] ?? 0) - 12;
    buildTerrain();
    buildRoad();
    buildDecals();
    buildScenery3d(seed);
    buildBoards();
    buildArch();
    buildSky();
    for (const e of kartEntries.values()) hideEntry(e);
    if (ghostEntry) hideEntry(ghostEntry);
    cam.ready = false;
  }

  // ---------- Karts ----------
  const kartEntries = new Map(); // id -> { look, outer, spr, mat, tex, g }
  let ghostEntry = null;

  function makeEntry(look, ghost) {
    const outer = new THREE.Group();
    outer.rotation.order = 'YZX';
    const [cw, ch] = KART_CANVAS;
    const [c, g] = canvas2d(cw, ch);
    const tex = canvasTex(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.02 });
    if (ghost) {
      mat.opacity = 0.42;
      mat.depthWrite = false;
    }
    const spr = new THREE.Sprite(mat);
    spr.center.set(0.5, (ch - KART_BASE) / ch);
    scene.add(spr); // suelto en la escena: se coloca en el mundo, no gira con el kart
    if (!ghost) {
      const shadow = new THREE.Mesh(kartShadowGeo, blobMat);
      shadow.position.y = 0.5;
      outer.add(shadow);
    }
    scene.add(outer);
    return { look, outer, spr, mat, tex, g };
  }

  // El sprite del kart es vertical y la cámara mira en horizontal: la carretera (con peralte, cuestas o rampas)
  // le corta las ruedas. Se acerca a la cámara por su misma línea de visión (se ve igual de grande y en el mismo
  // sitio) hasta que la carretera queda detrás de las ruedas.
  const SPRITE_PULL = 9;

  function hideEntry(e) {
    e.outer.visible = false;
    e.spr.visible = false;
  }

  function removeEntry(e) {
    scene.remove(e.outer);
    scene.remove(e.spr);
    e.mat.dispose();
    e.tex.dispose();
  }

  function placeKart(e, k, t) {
    const h = heightOf(k);
    const c = hcache.get(k);
    const i = c.i;
    const yaw = k.angle + (k.spin > 0 ? k.spin * 14 : 0);
    const rel = Math.cos(angleDiff(k.angle, track.ang[i]));
    e.outer.visible = true;
    e.spr.visible = true;
    e.outer.position.set(k.x, h, k.y);
    const cp = camera.position;
    const dx = k.x - cp.x, dy = h - cp.y, dz = k.y - cp.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const f = 1 - Math.min(SPRITE_PULL, dist * 0.4) / dist;
    e.spr.position.set(cp.x + dx * f, cp.y + dy * f, cp.z + dz * f);
    e.spr.scale.set(((KART_CANVAS[0] * KART_W) / KART_PX) * f, ((KART_CANVAS[1] * KART_W) / KART_PX) * f, 1);
    const onRoad = Math.abs(c.lat) <= track.halfWidth + KERB;
    // La mancha de sombra sigue el suelo: la cuesta, la rampa o, en el aire, hacia donde va el kart.
    let pitch = Math.atan(slope[i] * rel);
    if (k.air) pitch = clamp((k.vz ?? 0) / Math.max(k.speed ?? 0, 60), -0.45, 0.45) * 0.7;
    else if (track.layers && rampLift(track, i, c.lat) > 0) pitch += Math.atan(RAMP_H / (RAMP_LEN * track.spacing)) * rel;
    e.outer.rotation.set(onRoad ? track.bank[i] * rel : 0, -yaw, pitch);
    // El dibujo del kart es el del 2D (con su casco que gira, humo y turbo), visto desde donde mira la cámara.
    const [cw, ch] = KART_CANVAS;
    e.g.clearRect(0, 0, cw, ch);
    drawKart(e.g, cw / 2, KART_BASE - 5, KART_PX / KART_W, k, angleDiff(yaw, cam.angle), t, false);
    e.tex.needsUpdate = true;
  }

  function updateKarts(race, t) {
    for (const k of race.karts) {
      let e = kartEntries.get(k.id);
      const look = k.look ?? k.id;
      if (e && e.look !== look) {
        removeEntry(e);
        e = null;
      }
      if (!e) {
        e = makeEntry(look, false);
        kartEntries.set(k.id, e);
      }
      placeKart(e, k, t);
    }
    for (const [id, e] of kartEntries) if (!race.karts[id]) hideEntry(e);
    const gk = race.ghost;
    if (gk) {
      const look = gk.look ?? 0;
      if (ghostEntry && ghostEntry.look !== look) {
        removeEntry(ghostEntry);
        ghostEntry = null;
      }
      ghostEntry ??= makeEntry(look, true);
      placeKart(ghostEntry, gk, t);
    } else if (ghostEntry) hideEntry(ghostEntry);
  }

  // ---------- Objetos de la carrera ----------
  function pooled(list, i, make) {
    if (!list[i]) list[i] = make();
    return list[i];
  }

  function updateItems(race, t) {
    const boxes = race.boxes ?? [];
    for (let i = 0; i < Math.max(boxes.length, pools.box.length); i++) {
      const b = boxes[i];
      const e = pooled(pools.box, i, () => {
        const s = new THREE.Sprite(bubbleMat('turbo'));
        const sh = new THREE.Mesh(kartShadowGeo, blobMat);
        sh.scale.set(0.7, 1, 0.9);
        world.add(s, sh);
        return { s, sh };
      });
      const on = !!b && b.active;
      e.s.visible = e.sh.visible = on;
      if (!on) continue;
      const h = heightOf(b);
      e.s.material = bubbleMat(b.item);
      const pulse = 1 + Math.sin(t * 5 + b.x) * 0.04;
      e.s.scale.set(22 * pulse, 22 * pulse, 1);
      e.s.position.set(b.x, h + 15 + Math.sin(t * 3 + b.x) * 2, b.y);
      e.sh.position.set(b.x, h + 0.5, b.y);
    }
    const coins = race.coins ?? [];
    const coinMat = sheetMat(ITEMS, 'coin', ITEM_F.coin);
    for (let i = 0; i < Math.max(coins.length, pools.coin.length); i++) {
      const c = coins[i];
      const s = pooled(pools.coin, i, () => {
        const sp = new THREE.Sprite(coinMat);
        sp.center.set(0.5, 0);
        world.add(sp);
        return sp;
      });
      s.visible = !!c && c.active;
      if (!s.visible) continue;
      const wobble = Math.max(0.15, Math.abs(Math.cos(t * 4 + c.x * 0.1)));
      s.scale.set(15 * spriteAspect(ITEM_F.coin) * wobble, 15, 1);
      s.position.set(c.x, heightOf(c) + 4, c.y);
    }
    const oils = race.oils ?? [];
    const canMat = sheetMat(ITEMS, 'oil', ITEM_F.oil);
    for (let i = 0; i < Math.max(oils.length, pools.oil.length); i++) {
      const o = oils[i];
      const e = pooled(pools.oil, i, () => {
        const m = new THREE.Mesh(oilGeo, oilMat);
        const can = new THREE.Sprite(canMat);
        can.center.set(0.5, 0);
        can.scale.set(10 * spriteAspect(ITEM_F.oil), 10, 1);
        world.add(m, can);
        return { m, can };
      });
      e.m.visible = e.can.visible = !!o;
      if (!o) continue;
      const h = heightOf(o);
      e.m.position.set(o.x, h + 0.4, o.y);
      e.m.rotation.y = -(o.angle ?? 0);
      e.can.position.set(o.x + 6, h, o.y + 4);
    }
    const rockets = race.rockets ?? [];
    const rocketMat = sheetMat(ITEMS, 'rocket', ITEM_F.rocket);
    for (let i = 0; i < Math.max(rockets.length, pools.rocket.length); i++) {
      const r = rockets[i];
      const e = pooled(pools.rocket, i, () => {
        const s = new THREE.Sprite(rocketMat);
        s.center.set(0.5, 0);
        const f = new THREE.Sprite(flameMat);
        world.add(s, f);
        return { s, f };
      });
      e.s.visible = e.f.visible = !!r;
      if (!r) continue;
      const h = heightOf(r);
      const flip = Math.sin(angleDiff(r.angle ?? 0, cam.angle)) < 0;
      const w = 14 * spriteAspect(ITEM_F.rocket);
      e.s.scale.set(flip ? -w : w, 14, 1);
      e.s.position.set(r.x, h + 3, r.y);
      const fs = 5 + Math.random() * 4;
      e.f.scale.set(fs, fs, 1);
      e.f.position.set(r.x - Math.cos(r.angle ?? 0) * 8, h + 8, r.y - Math.sin(r.angle ?? 0) * 8);
    }
  }

  // ---------- Vista ----------
  function resize(screenW, screenH) {
    sw = screenW;
    sh = screenH;
    const px = clamp(Math.round(Math.sqrt(screenW * screenH) / 260), 2, 5);
    W = Math.max(80, Math.round(screenW / px));
    H = Math.max(80, Math.round(screenH / px));
    hy = Math.round(H * (H > W ? 0.42 : 0.38));
    F = baseF = Math.min(W * 0.9, H * 1.1);
    camHF = ((H * 0.86 - hy) * CAM_DIST);
    camH = camHF / F;
    applyPixelRatio();
    renderer.setSize(screenW, screenH, false);
    paintBackground();
  }

  function follow(k, dt) {
    if (!track) return;
    const gz = heightOf(k);
    if (!cam.ready) {
      cam.angle = k.angle;
      cam.gz = gz;
      cam.ready = true;
    } else {
      if (k.spin <= 0) cam.angle += angleDiff(k.angle, cam.angle) * Math.min(1, dt * 7);
      cam.gz += (gz - cam.gz) * Math.min(1, dt * 6);
    }
    cam.kick += ((k.boost > 0 ? 1 : 0) - cam.kick) * Math.min(1, dt * 4);
    cam.x = k.x - Math.cos(cam.angle) * CAM_DIST;
    cam.y = k.y - Math.sin(cam.angle) * CAM_DIST;
  }

  /** Punto del mundo -> coordenadas de baja resolución (las mismas que usan las partículas). */
  function project(wx, wy, wz) {
    const fx = Math.cos(cam.angle), fy = Math.sin(cam.angle);
    const dx = wx - cam.x, dy = wy - cam.y;
    const z = dx * fx + dy * fy;
    if (z < 8) return null;
    const lx = dx * -fy + dy * fx;
    if (wz === undefined) {
      if (!track) return null;
      const nr = track.layers ? nearest(track, wx, wy, null, 30, cam.gz) : nearest(track, wx, wy);
      wz = surface(nr.i, nr.lateral, wx, wy);
    }
    return { x: W / 2 + (lx * F) / z, y: hy + ((cam.z - wz) * F) / z, s: F / z, z };
  }

  function updateCamera() {
    F = baseF * (1 - 0.1 * cam.kick);
    camH = camHF / F;
    cam.z = cam.gz + camH;
    const fx = Math.cos(cam.angle), fy = Math.sin(cam.angle);
    camera.position.set(cam.x, cam.z, cam.y);
    camera.lookAt(cam.x + fx, cam.z, cam.y + fy);
    // Proyección descentrada: la cámara mira en horizontal y el horizonte queda en hy (como en Mode 7).
    const fullH = 2 * (H - hy);
    camera.fov = (2 * Math.atan((H - hy) / F) * 180) / Math.PI;
    camera.aspect = W / fullH;
    camera.setViewOffset(W, fullH, (-shakeX * W) / (sw || 1), H - 2 * hy - (shakeY * H) / (sh || 1), W, H);
    if (skyCyl) skyCyl.position.set(cam.x, cam.z, cam.y);
  }

  // Calidad automática: si va a tirones (menos de ~28 fps de media en 2 s), baja la resolución interna.
  // No se mira si baja de 60: hay pantallas y modos de ahorro que limitan a 30 fps.
  let lastNow = 0, acc = 0, frames = 0;
  function measure() {
    const now = performance.now();
    if (lastNow) {
      const d = now - lastNow;
      if (d < 100) { acc += d; frames++; }
    }
    lastNow = now;
    if (acc < 1500) return;
    // Por debajo de unos 45 fps de media se baja la resolución (hasta la mitad).
    if (acc / frames > 22 && quality > 0.5) {
      quality = Math.max(0.5, quality * 0.85);
      applyPixelRatio();
      renderer.setSize(sw, sh, false);
    }
    acc = 0;
    frames = 0;
  }

  let lastT = null;
  function drawOverlay(g, race, t, particles) {
    for (const k of race.karts) {
      const c = hcache.get(k);
      const h = c ? c.h : 0;
      if (k.shield > 0 || k.magnet > 0) {
        const p = project(k.x, k.y, h);
        if (p) drawAura(g, p.x, p.y, p.s, k, t);
      }
      if (k.drift > 0.25) {
        g.fillStyle = k.drift >= 1.4 ? '#ff9f43' : k.drift >= 0.7 ? '#5cb8ff' : 'rgba(255,255,255,0.75)';
        const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
        for (const side of [-1, 1]) {
          const p = project(k.x - fx * 8 - fy * side * 8, k.y - fy * 8 + fx * side * 8, h);
          if (!p) continue;
          for (let i = 0; i < 3; i++) {
            g.beginPath();
            g.arc(p.x + (Math.random() - 0.5) * 6 * p.s, p.y - Math.random() * 3 * p.s, Math.max(1, p.s * (1.2 + Math.random() * 1.6)), 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    }
    particles.draw(g);
  }

  return {
    cam,
    setTrack,
    resize,
    follow,
    project,
    get lowW() { return W; },
    get lowH() { return H; },
    /** Para pruebas: memoria y llamadas de dibujo de three. */
    get info() { return renderer.info; },
    /** Temblor de pantalla (px de pantalla): mueve también la cámara 3D. */
    shake(dx, dy) {
      shakeX = dx;
      shakeY = dy;
    },
    draw(ctx, screenW, screenH, race, t, particles) {
      if (screenW !== sw || screenH !== sh || !W) resize(screenW, screenH);
      if (!track) return;
      const dt = lastT === null ? 0 : clamp(t - lastT, 0, 0.1);
      lastT = t;
      measure();
      updateCamera();
      updateKarts(race, t);
      updateItems(race, t);
      renderer.render(scene, camera);
      // El canvas 2D queda transparente encima: solo efectos.
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
      ctx.save();
      ctx.scale(screenW / W, screenH / H);
      drawOverlay(ctx, race, t, particles);
      ctx.restore();
    },
    dispose() {
      clearWorld();
      for (const e of kartEntries.values()) removeEntry(e);
      kartEntries.clear();
      if (ghostEntry) removeEntry(ghostEntry);
      ghostEntry = null;
      for (const r of session) r.dispose?.();
      bgTex?.dispose();
      for (const [img, on] of pendingSheets) img.removeEventListener('load', on);
      ITEMS?.removeEventListener('load', repaintBubbles);
      renderer.dispose();
      canvas.remove();
    },
  };
}
