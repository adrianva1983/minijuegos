// Dibujo en «falso 3D»: el suelo se proyecta fila a fila desde una textura del circuito (vista cenital),
// a baja resolución y escalado con píxeles nítidos. Karts, cajas, monedas y decorado son sprites
// dibujados de lejos a cerca.
import { makeRng, angleDiff, clamp } from '../../core/math.js';
import { nearest, pointAt, MUD_R } from './logic.js';

const TEX_SCALE = 0.5; // píxeles de textura por unidad del mundo
const CHECK = 64; // tamaño de las baldosas de la hierba (dan sensación de velocidad)
const CAM_DIST = 70;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const u32 = (hex) => {
  const [r, g, b] = rgb(hex);
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
};

function buildTexture(track) {
  const { bounds: b, pts, dirs, halfWidth: hw, theme, n } = track;
  const tw = Math.ceil((b.maxX - b.minX) * TEX_SCALE);
  const th = Math.ceil((b.maxY - b.minY) * TEX_SCALE);
  const c = document.createElement('canvas');
  c.width = tw;
  c.height = th;
  const g = c.getContext('2d');
  const rng = makeRng(99);
  g.setTransform(TEX_SCALE, 0, 0, TEX_SCALE, -b.minX * TEX_SCALE, -b.minY * TEX_SCALE);
  // Suelo a cuadros (da sensación de velocidad) con detalle según el tema
  for (let y = Math.floor(b.minY / CHECK) * CHECK; y < b.maxY; y += CHECK) {
    for (let x = Math.floor(b.minX / CHECK) * CHECK; x < b.maxX; x += CHECK) {
      g.fillStyle = theme.grass[((x / CHECK + y / CHECK) & 1) ? 0 : 1];
      g.fillRect(x, y, CHECK, CHECK);
    }
  }
  const area = (b.maxX - b.minX) * (b.maxY - b.minY);
  if (theme.kind === 'meadow') {
    for (let i = 0; i < area / 900; i++) {
      const x = b.minX + rng() * (b.maxX - b.minX), y = b.minY + rng() * (b.maxY - b.minY);
      const r = rng();
      g.fillStyle = r < 0.7 ? 'rgba(20,80,20,0.25)' : r < 0.85 ? '#fff6a8' : r < 0.95 ? '#ffffff' : '#ff8fb1';
      g.fillRect(x, y, r < 0.7 ? 6 : 5, r < 0.7 ? 6 : 5);
    }
  } else if (theme.kind === 'desert') {
    g.strokeStyle = 'rgba(160,110,40,0.28)';
    g.lineWidth = 4;
    for (let y = b.minY; y < b.maxY; y += 46) {
      g.beginPath();
      for (let x = b.minX; x <= b.maxX; x += 30) g.lineTo(x, y + Math.sin(x * 0.012 + y) * 12);
      g.stroke();
    }
    for (let i = 0; i < area / 2500; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(120,80,30,0.35)' : 'rgba(255,240,200,0.4)';
      g.fillRect(b.minX + rng() * (b.maxX - b.minX), b.minY + rng() * (b.maxY - b.minY), 5, 5);
    }
  } else if (theme.kind === 'snow') {
    // Nieve con sombras azuladas y montoncitos
    for (let i = 0; i < area / 1100; i++) {
      const x = b.minX + rng() * (b.maxX - b.minX), y = b.minY + rng() * (b.maxY - b.minY);
      const r = rng();
      g.fillStyle = r < 0.6 ? 'rgba(120,160,210,0.22)' : r < 0.9 ? '#ffffff' : 'rgba(90,130,190,0.35)';
      g.beginPath();
      g.ellipse(x, y, r < 0.6 ? 7 : 4, r < 0.6 ? 4 : 3, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else if (theme.kind === 'beach') {
    // Arena con ondas suaves y conchas
    g.strokeStyle = 'rgba(200,160,90,0.25)';
    g.lineWidth = 3;
    for (let y = b.minY; y < b.maxY; y += 58) {
      g.beginPath();
      for (let x = b.minX; x <= b.maxX; x += 30) g.lineTo(x, y + Math.sin(x * 0.01 + y) * 10);
      g.stroke();
    }
    for (let i = 0; i < area / 2200; i++) {
      const r = rng();
      g.fillStyle = r < 0.4 ? '#ffffff' : r < 0.7 ? '#ff9e9e' : r < 0.85 ? '#ffd27f' : 'rgba(150,110,60,0.35)';
      g.fillRect(b.minX + rng() * (b.maxX - b.minX), b.minY + rng() * (b.maxY - b.minY), 5, 4);
    }
  } else if (theme.kind === 'volcano') {
    // Roca oscura con grietas de lava
    for (let i = 0; i < area / 1500; i++) {
      g.fillStyle = rng() < 0.6 ? 'rgba(0,0,0,0.25)' : 'rgba(120,90,80,0.35)';
      g.fillRect(b.minX + rng() * (b.maxX - b.minX), b.minY + rng() * (b.maxY - b.minY), 6, 5);
    }
    g.lineCap = 'round';
    for (let i = 0; i < area / 60000; i++) {
      let x = b.minX + rng() * (b.maxX - b.minX), y = b.minY + rng() * (b.maxY - b.minY), a = rng() * Math.PI * 2;
      g.strokeStyle = 'rgba(255,110,30,0.75)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        a += (rng() - 0.5) * 1.4;
        x += Math.cos(a) * 26;
        y += Math.sin(a) * 26;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  } else if (theme.kind === 'jungle') {
    // Hojarasca, helechos y alguna flor tropical
    for (let i = 0; i < area / 800; i++) {
      const x = b.minX + rng() * (b.maxX - b.minX), y = b.minY + rng() * (b.maxY - b.minY);
      const r = rng();
      g.fillStyle = r < 0.55 ? 'rgba(10,60,20,0.32)' : r < 0.85 ? 'rgba(120,200,80,0.3)' : r < 0.94 ? '#ff5c8a' : '#ffd54f';
      g.beginPath();
      g.ellipse(x, y, r < 0.85 ? 8 : 4, r < 0.85 ? 3 : 4, rng() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
  } else if (theme.kind === 'night') {
    // Hierba oscura con setas y luciérnagas
    for (let i = 0; i < area / 1000; i++) {
      const x = b.minX + rng() * (b.maxX - b.minX), y = b.minY + rng() * (b.maxY - b.minY);
      const r = rng();
      g.fillStyle = r < 0.7 ? 'rgba(0,0,0,0.25)' : r < 0.9 ? 'rgba(120,170,255,0.25)' : r < 0.96 ? '#e8f08a' : '#ff8a80';
      g.fillRect(x, y, r < 0.7 ? 7 : 4, r < 0.7 ? 5 : 4);
    }
  } else if (theme.kind === 'sky') {
    // Suelo de nubes: bultos blancos y sombras lilas
    for (let i = 0; i < area / 1400; i++) {
      const x = b.minX + rng() * (b.maxX - b.minX), y = b.minY + rng() * (b.maxY - b.minY);
      const r = rng();
      g.fillStyle = r < 0.5 ? 'rgba(160,140,220,0.18)' : 'rgba(255,255,255,0.85)';
      g.beginPath();
      g.ellipse(x, y, 10 + r * 12, 6 + r * 6, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else if (theme.kind === 'neon') {
    g.strokeStyle = 'rgba(56,249,215,0.22)';
    g.lineWidth = 3;
    for (let x = Math.floor(b.minX / 128) * 128; x < b.maxX; x += 128) { g.beginPath(); g.moveTo(x, b.minY); g.lineTo(x, b.maxY); g.stroke(); }
    for (let y = Math.floor(b.minY / 128) * 128; y < b.maxY; y += 128) { g.beginPath(); g.moveTo(b.minX, y); g.lineTo(b.maxX, y); g.stroke(); }
  }
  const path = new Path2D();
  pts.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
  path.closePath();
  g.lineJoin = 'round';
  // Sombra del borde, bordillos a franjas, arcén, línea blanca y asfalto
  g.lineWidth = hw * 2 + 48;
  g.strokeStyle = 'rgba(0,0,0,0.18)';
  g.stroke(path);
  g.lineWidth = hw * 2 + 24;
  g.strokeStyle = theme.kerb[1];
  g.stroke(path);
  g.setLineDash([24, 24]);
  g.strokeStyle = theme.kerb[0];
  g.stroke(path);
  g.setLineDash([]);
  g.lineWidth = hw * 2;
  g.strokeStyle = theme.roadEdge;
  g.stroke(path);
  g.lineWidth = hw * 2 - 10;
  g.strokeStyle = theme.kind === 'neon' ? '#38f9d7' : 'rgba(255,255,255,0.85)';
  g.stroke(path);
  g.lineWidth = hw * 2 - 18;
  g.strokeStyle = theme.road;
  g.stroke(path);
  // Grano del asfalto y marcas de neumáticos en la trazada
  for (let i = 0; i < n; i++) {
    const p = pts[i], d = dirs[i];
    for (let k = 0; k < 7; k++) {
      const lat = (rng() * 2 - 1) * (hw - 12), along = (rng() - 0.5) * 10;
      g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,255,255,0.07)';
      g.fillRect(p.x + d.x * along - d.y * lat, p.y + d.y * along + d.x * lat, 4, 4);
    }
  }
  g.lineWidth = 10;
  g.strokeStyle = 'rgba(0,0,0,0.08)';
  for (const off of [-hw * 0.3, hw * 0.3]) {
    g.beginPath();
    pts.forEach((p, i) => g.lineTo(p.x - dirs[i].y * off, p.y + dirs[i].x * off));
    g.closePath();
    g.stroke();
  }
  // Línea central discontinua
  g.lineWidth = 4;
  g.setLineDash([30, 40]);
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.stroke(path);
  g.setLineDash([]);
  const onTrack = (i, lat, fn) => {
    const p = pointAt(track, i, lat), d = dirs[((i % n) + n) % n];
    g.save();
    g.translate(p.x, p.y);
    g.rotate(Math.atan2(d.y, d.x));
    fn();
    g.restore();
  };
  // Meta a cuadros y casillas de salida
  const cell = (hw * 2) / 8;
  onTrack(0, 0, () => {
    for (let r = 0; r < 2; r++) {
      for (let k = 0; k < 8; k++) {
        g.fillStyle = (r + k) & 1 ? '#111' : '#fff';
        g.fillRect(r * cell - cell, -hw + k * cell, cell, cell);
      }
    }
  });
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 3;
  for (let slot = 0; slot < 6; slot++) {
    const idx = n - 3 - Math.floor(slot / 2) * 4 - (slot % 2) * 2;
    onTrack(idx, (slot % 2 ? -1 : 1) * hw * 0.4, () => {
      g.beginPath();
      g.moveTo(-14, -13); g.lineTo(14, -13); g.lineTo(14, 13); g.lineTo(-14, 13);
      g.stroke();
    });
  }
  // Placas de turbo: flechas brillantes en el sentido de la marcha
  for (const [f, l] of track.padDefs) {
    onTrack(Math.floor(n * f), l * hw, () => {
      g.fillStyle = '#1b1640';
      g.fillRect(-26, -22, 52, 44);
      g.strokeStyle = '#38f9d7';
      g.lineWidth = 3;
      g.strokeRect(-26, -22, 52, 44);
      for (let k = 0; k < 3; k++) {
        g.fillStyle = k === 1 ? '#ffcf3f' : '#ff9f43';
        const x = -18 + k * 13;
        g.beginPath();
        g.moveTo(x, -16); g.lineTo(x + 8, -16); g.lineTo(x + 18, 0); g.lineTo(x + 8, 16); g.lineTo(x, 16); g.lineTo(x + 10, 0);
        g.closePath();
        g.fill();
      }
    });
  }
  // Barro (prado), arena movediza (desierto) o charco (neón)
  const mudCol = { meadow: ['#6b4a2b', '#8a6440', '#4e3520'], desert: ['#c48a3f', '#dba55a', '#9c6a2c'], neon: ['#173a73', '#2a62b8', '#38f9d7'],
    snow: ['#9fd3f0', '#e3f6ff', '#6fb3dc'], beach: ['#2f9ed8', '#8fe0f8', '#1f7fb5'], volcano: ['#ff5a1f', '#ffc04d', '#b3260f'],
    jungle: ['#5a4a2a', '#7d6a3e', '#3e3018'], night: ['#1c2b52', '#3b5998', '#c5d3ff'], sky: ['#8fa6d9', '#d5e0ff', '#6f86c4'],
    canyon: ['#8a4a2a', '#a8643c', '#6a351c'], harbor: ['#2f9ed8', '#8fe0f8', '#1f7fb5'], tower: ['#4a3a5a', '#6a5a7a', '#2e2440'] }[theme.kind];
  for (const [f, l, kind] of track.hazardDefs) {
    if (kind !== 'mud') continue;
    onTrack(Math.floor(n * f), l * hw, () => {
      g.fillStyle = mudCol[0];
      g.beginPath();
      for (let a = 0; a < Math.PI * 2; a += 0.4) {
        const r = MUD_R * (0.85 + 0.25 * Math.sin(a * 3 + f * 20));
        g.lineTo(Math.cos(a) * r * 1.2, Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
      g.strokeStyle = mudCol[1];
      g.lineWidth = 4;
      for (const r of [0.35, 0.65]) {
        g.beginPath();
        g.ellipse(0, 0, MUD_R * r * 1.1, MUD_R * r * 0.8, 0.3, 0.3, Math.PI * 1.6);
        g.stroke();
      }
      g.fillStyle = mudCol[2];
      for (let k = 0; k < 6; k++) g.fillRect(Math.cos(k * 2.1) * MUD_R * 0.6, Math.sin(k * 2.1) * MUD_R * 0.5, 6, 5);
    });
  }
  const data = g.getImageData(0, 0, tw, th);
  return { tw, th, buf: new Uint32Array(data.data.buffer) };
}

// Hojas de sprites generadas con Gemini (fondo quitado y recortadas): [x, y, ancho, alto] de cada dibujo.
const loadSheet = (file) => (typeof Image === 'undefined' ? null : Object.assign(new Image(), { src: new URL(file, import.meta.url).href }));
export const ready = (img) => !!img && img.complete && img.naturalWidth > 0;
export const DECOR = loadSheet('./decor.webp');
export const DECOR_F = [[0, 0, 171, 200], [173, 0, 153, 200], [328, 70, 200, 130], [530, 34, 200, 166], [732, 0, 137, 200], [871, 0, 169, 200], [1042, 51, 200, 149], [1244, 41, 200, 159], [1446, 0, 79, 200], [1527, 0, 138, 200], [1667, 0, 162, 200], [1831, 59, 200, 141]];
export const ITEMS = loadSheet('./items.webp');
export const ITEM_F = { tires: [0, 0, 118, 160], barrel: [120, 0, 100, 160], cone: [222, 0, 139, 160], concrete: [363, 56, 160, 104], box: [525, 0, 142, 160], rocket: [669, 70, 160, 90], coin: [831, 3, 160, 157], oil: [993, 21, 160, 139] };
export const BLOCK_OF = { meadow: 'tires', desert: 'barrel', neon: 'concrete', snow: 'tires', beach: 'barrel', volcano: 'concrete', jungle: 'box', night: 'tires', sky: 'box', canyon: 'barrel', harbor: 'box', tower: 'concrete' };
/** Decorado de cada tema: fotograma, altura en el mundo y peso al sortear. */
const DECOR_SET = {
  meadow: [[0, 120, 5], [1, 145, 4], [2, 42, 3], [3, 48, 2]],
  desert: [[4, 100, 4], [5, 145, 3], [6, 62, 2], [7, 40, 3]],
  neon: [[8, 300, 5], [10, 140, 3], [11, 95, 2]],
  snow: [[1, 150, 6], [3, 50, 3], [1, 110, 3]],
  beach: [[5, 150, 6], [2, 42, 2], [3, 40, 2]],
  volcano: [[3, 55, 4], [6, 70, 4], [7, 42, 3]],
  jungle: [[5, 160, 5], [2, 50, 4], [0, 130, 3], [5, 110, 2]],
  night: [[1, 160, 6], [1, 120, 3], [3, 50, 2], [2, 40, 2]],
  sky: [[2, 44, 3], [5, 130, 2], [0, 110, 1]],
  canyon: [[6, 75, 5], [3, 55, 3], [7, 40, 3], [4, 100, 1]],
  harbor: [[5, 150, 4], [3, 45, 3], [2, 40, 2]],
  tower: [[1, 140, 4], [0, 120, 3], [3, 50, 2]],
};

/** Dibuja el fotograma f de una hoja con la base en (x, y) y altura h (px de pantalla). */
function blit(g, sheet, f, x, y, h, flip = false) {
  const w = (h * f[2]) / f[3];
  if (flip) {
    g.save();
    g.translate(x, 0);
    g.scale(-1, 1);
    g.drawImage(sheet, f[0], f[1], f[2], f[3], -w / 2, y - h, w, h);
    g.restore();
  } else g.drawImage(sheet, f[0], f[1], f[2], f[3], x - w / 2, y - h, w, h);
}

// Color de la burbuja según el objeto que lleva dentro.
const BUBBLE_TINT = { turbo: '255,207,63', rocket: '255,92,122', oil: '177,140,255', shield: '92,220,255', triple: '255,159,67', magnet: '255,92,180', storm: '190,200,255' };
// Objetos especiales: sin dibujo en la hoja de sprites, se pintan con su emoji.
const BUBBLE_EMOJI = { shield: '🛡️', triple: '⚡', magnet: '🧲', storm: '🌩️' };

/** Rayo del turbo, centrado en (0, 0) y de alto 2·r. */
function boltPath(g, r) {
  g.beginPath();
  g.moveTo(0.2 * r, -r);
  g.lineTo(-0.5 * r, 0.12 * r);
  g.lineTo(-0.02 * r, 0.12 * r);
  g.lineTo(-0.22 * r, r);
  g.lineTo(0.52 * r, -0.2 * r);
  g.lineTo(0.04 * r, -0.2 * r);
  g.closePath();
}

/** Caja de objeto: burbuja translúcida que deja ver el objeto que vas a coger. */
/** Escudo (burbuja azul que parpadea al acabarse) e imán (anillo rosa que gira) alrededor del kart. */
export function drawAura(g, x, y, s, k, t) {
  const r = 22 * s;
  if (r < 2) return;
  g.save();
  if (k.shield > 0) {
    const fade = k.shield < 2 ? 0.5 + 0.5 * Math.abs(Math.sin(t * 12)) : 1;
    g.globalAlpha = 0.85 * fade;
    const grad = g.createRadialGradient(x, y - r * 0.7, r * 0.3, x, y - r * 0.7, r * 1.1);
    grad.addColorStop(0, 'rgba(92,220,255,0.05)');
    grad.addColorStop(0.8, 'rgba(92,220,255,0.25)');
    grad.addColorStop(1, 'rgba(180,240,255,0.7)');
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(x, y - r * 0.7, r * 1.15, r * 0.95, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (k.magnet > 0) {
    g.globalAlpha = 0.8;
    g.strokeStyle = '#ff5cb4';
    g.lineWidth = Math.max(1, 2.2 * s);
    g.setLineDash([5 * s, 4 * s]);
    g.lineDashOffset = -t * 30 * s;
    g.beginPath();
    g.ellipse(x, y - 1 * s, r * 1.3, r * 0.35, 0, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

export function drawItemBubble(g, x, y, r, item, t, itemsOk) {
  const tint = BUBBLE_TINT[item] ?? '255,255,255';
  const pulse = 1 + Math.sin(t * 5) * 0.04;
  g.save();
  g.translate(x, y);
  g.scale(pulse, pulse);
  const grad = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  grad.addColorStop(0, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.55, `rgba(${tint},0.28)`);
  grad.addColorStop(1, `rgba(${tint},0.6)`);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  // Objeto dentro, girando un poco
  g.save();
  g.rotate(Math.sin(t * 2) * 0.25);
  if (BUBBLE_EMOJI[item]) {
    g.font = `${Math.round(r * 1.15)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(BUBBLE_EMOJI[item], 0, r * 0.05);
    if (item === 'triple') {
      g.font = `900 ${Math.round(r * 0.6)}px system-ui, sans-serif`;
      g.lineWidth = Math.max(1, r * 0.12);
      g.strokeStyle = '#3a2400';
      g.strokeText('×3', r * 0.45, r * 0.5);
      g.fillStyle = '#fff';
      g.fillText('×3', r * 0.45, r * 0.5);
    }
  } else if (item === 'turbo' || !itemsOk) {
    boltPath(g, r * 0.62);
    g.fillStyle = item === 'turbo' ? '#ffe14a' : item === 'rocket' ? '#ff5c7a' : '#2a2140';
    g.fill();
    g.lineWidth = Math.max(0.6, r * 0.1);
    g.strokeStyle = '#3a2400';
    g.stroke();
  } else {
    const fr = ITEM_F[item];
    const h = item === 'rocket' ? r * 0.85 : r * 1.25;
    blit(g, ITEMS, fr, 0, h / 2, h);
  }
  g.restore();
  // Borde y brillo de la burbuja
  g.lineWidth = Math.max(0.6, r * 0.09);
  g.strokeStyle = `rgba(${tint},0.95)`;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.beginPath();
  g.ellipse(-r * 0.38, -r * 0.45, r * 0.24, r * 0.13, -0.6, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function buildScenery(track, seed) {
  const rng = makeRng(seed);
  const items = [];
  const hw = track.halfWidth;
  const set = DECOR_SET[track.theme.kind] ?? DECOR_SET.meadow;
  const total = set.reduce((a, s) => a + s[2], 0);
  const pick = () => {
    let r = rng() * total;
    for (const s of set) if ((r -= s[2]) < 0) return s;
    return set[0];
  };
  const place = (i, lat, extra) => {
    const p = track.pts[i % track.n], d = track.dirs[i % track.n];
    const x = p.x - d.y * lat, y = p.y + d.x * lat;
    if (nearest(track, x, y).dist < hw + 30) return; // no sobre otra parte de la pista
    items.push({ kind: 'scenery', x, y, v: rng(), ...extra });
  };
  for (let i = 0; i < track.n; i += 8) {
    for (const side of [-1, 1]) {
      if (rng() < 0.4) continue;
      const [frame, h] = pick();
      const far = h > 200 ? 150 : 45;
      place(i, side * (hw + far + rng() * 170), { frame, h: h * (0.8 + rng() * 0.4), size: 0.8 + rng() * 0.6, flip: rng() < 0.5 });
    }
  }
  // Farolas de neón a los lados, o conos en las curvas cerradas de los otros circuitos
  for (let i = 0; i < track.n; i += 14) {
    if (track.theme.kind === 'neon' || (track.theme.kind === 'night' && (i / 14) % 2 === 0)) place(i, (i / 14) % 2 ? hw + 30 : -(hw + 30), { frame: 9, h: 115, size: 1, flip: (i / 14) % 2 === 0 });
    else if (Math.abs(track.curv[i]) > 0.004) place(i, -Math.sign(track.curv[i]) * (hw + 26), { cone: true, h: 24, size: 0.3 });
  }
  return items;
}

/** Dibuja un kart visto desde la cámara. (x, y) es el punto en el suelo; s, la escala; rel, el ángulo relativo a la cámara. */
// Hoja de sprites (generada con Gemini): 6 karts vistos desde detrás, en este orden de colores:
// amarillo, rojo, morado, verde, azul, naranja.
const SHEET = typeof Image === 'undefined' ? null : Object.assign(new Image(), { src: new URL('./karts.png', import.meta.url).href });
const FRAME_W = 192, FRAME_H = 166;
const FRAME_OF_KART = [0, 1, 3, 4, 2, 5]; // id del kart -> fotograma (según KART_COLORS)

/** shadow = false: sin la mancha del suelo (el dibujo 3D pone la suya). */
export function drawKart(g, x, y, s, k, rel, t, shadow = true) {
  if (SHEET?.complete && SHEET.naturalWidth) return drawKartSprite(g, x, y, s, k, rel, t, shadow);
  const w = 20 * s, h = 11 * s;
  if (w < 1.5) return;
  const side = Math.sin(rel); // -1..1: cuánto se ve el lateral
  const turn = side * w * 0.22;
  // Sombra
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(x, y, w * 0.62, w * 0.16, 0, 0, Math.PI * 2);
  g.fill();
  // Ruedas
  g.fillStyle = '#1a1a24';
  const wy = y - h * 0.38;
  g.fillRect(x - w * 0.55, wy, w * 0.26, h * 0.42);
  g.fillRect(x + w * 0.29, wy, w * 0.26, h * 0.42);
  // Chasis
  g.fillStyle = k.color;
  g.beginPath();
  g.roundRect(x - w * 0.45 + turn * 0.3, y - h * 0.95, w * 0.9, h * 0.62, Math.max(1, h * 0.18));
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(x - w * 0.45 + turn * 0.3, y - h * 0.45, w * 0.9, h * 0.12);
  // Alerón
  g.fillStyle = '#2b2550';
  g.fillRect(x - w * 0.5 + turn * 0.2, y - h * 1.08, w, h * 0.16);
  // Piloto (casco con visera)
  const hx = x + turn, hy = y - h * 1.32;
  g.fillStyle = '#f4f1ff';
  g.beginPath();
  g.arc(hx, hy, w * 0.2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = k.color;
  g.fillRect(hx - w * 0.2, hy - w * 0.03, w * 0.4, w * 0.07);
  if (Math.abs(side) > 0.25) {
    g.fillStyle = '#14122b';
    g.fillRect(hx + Math.sign(side) * w * 0.06, hy - w * 0.08, w * 0.12, w * 0.1);
  }
  // Llama del turbo
  if (k.boost > 0 && Math.cos(rel) > 0) {
    const f = 0.7 + Math.sin(t * 50) * 0.3;
    g.fillStyle = '#ffcf3f';
    g.beginPath();
    g.moveTo(x - w * 0.18, y - h * 0.5);
    g.lineTo(x, y - h * 0.5 + h * 0.9 * f);
    g.lineTo(x + w * 0.18, y - h * 0.5);
    g.fill();
  }
  // Chispas del derrape (azules y luego naranjas)
  if (k.drift > 0.25) {
    g.fillStyle = k.drift >= 1.4 ? '#ff9f43' : k.drift >= 0.7 ? '#5cb8ff' : 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 4; i++) {
      const sx = x + (i < 2 ? -1 : 1) * w * (0.45 + Math.random() * 0.15);
      g.fillRect(sx, y - Math.random() * h * 0.5, Math.max(1, s * 2), Math.max(1, s * 2));
    }
  }
}

// El casco del dibujo original se borra y se pinta encima uno propio que gira con el volante.
const HELMET = { x: 96, y: 40, r: 38, cut: 58 }; // en píxeles del fotograma
let BODY = null; // la hoja sin cascos
const HELMET_RGB = [];
function prepareBody() {
  if (BODY || !ready(SHEET)) return BODY;
  const c = document.createElement('canvas');
  c.width = SHEET.naturalWidth;
  c.height = SHEET.naturalHeight;
  const g = c.getContext('2d');
  g.drawImage(SHEET, 0, 0);
  for (let f = 0; f * FRAME_W < c.width; f++) {
    const d = g.getImageData(f * FRAME_W + HELMET.x - 20, HELMET.y - 7, 1, 1).data;
    HELMET_RGB[f] = [d[0], d[1], d[2]];
    g.clearRect(f * FRAME_W, 0, FRAME_W, HELMET.cut);
  }
  BODY = c;
  return BODY;
}

const shade = ([r, g, b], k) => `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;

/** Casco visto desde detrás. yaw > 0: el piloto mira a su derecha (asoma la visera por la derecha). */
function drawHelmet(g, cx, cy, R, rgb, yaw, tilt) {
  const sy = Math.sin(yaw), cyw = Math.cos(yaw);
  g.save();
  g.translate(cx, cy);
  g.rotate(tilt);
  // Cuello y hombros oscuros
  g.fillStyle = '#14122b';
  g.beginPath();
  g.ellipse(0, R * 0.95, R * 0.62, R * 0.32, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.fillStyle = shade(rgb, 1);
  g.fill();
  g.save();
  g.clip();
  // Sombra en la parte baja
  g.fillStyle = shade(rgb, 0.78);
  g.beginPath();
  g.ellipse(0, R * 0.95, R * 1.2, R * 0.55, 0, 0, Math.PI * 2);
  g.fill();
  // Franja de carreras por la nuca: se desplaza al girar la cabeza
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.beginPath();
  g.ellipse(-sy * R * 0.85, -R * 0.05, Math.max(0.5, R * 0.17 * cyw), R * 1.1, 0, 0, Math.PI * 2);
  g.fill();
  // Visera: aparece por el lado hacia el que mira
  const vs = Math.abs(sy);
  if (vs > 0.12) {
    const vx = Math.sign(sy) * R * (1.05 - 0.5 * vs);
    g.fillStyle = '#1b2a4a';
    g.beginPath();
    g.ellipse(vx, R * 0.08, R * 0.95 * vs, R * 0.42, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(140,200,255,0.55)';
    g.beginPath();
    g.ellipse(vx + Math.sign(sy) * R * 0.1 * vs, -R * 0.06, R * 0.35 * vs, R * 0.09, -0.3 * Math.sign(sy), 0, Math.PI * 2);
    g.fill();
  }
  // Brillo
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.beginPath();
  g.ellipse(-R * 0.38 - sy * R * 0.15, -R * 0.52, R * 0.26, R * 0.14, -0.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.lineWidth = Math.max(1, R * 0.11);
  g.strokeStyle = '#14122b';
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

function drawKartSprite(g, x, y, s, k, rel, t, shadow = true) {
  const w = 25 * s, h = (w * FRAME_H) / FRAME_W;
  if (w < 1.5) return;
  const side = Math.sin(rel), back = Math.cos(rel);
  // Giro suavizado: en derrape se mantiene girado hacia el lado del derrape.
  const want = k.driftDir ? k.driftDir : k.steer ?? 0;
  k.visSteer = (k.visSteer ?? 0) + (want - (k.visSteer ?? 0)) * 0.18;
  const vs = k.visSteer;
  const moving = k.speed > 30;

  if (shadow) {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(x + vs * w * 0.05, y, w * 0.55, w * 0.13, 0, 0, Math.PI * 2);
    g.fill();
  }

  // El kart va pegado al suelo (sin botes). Al derrapar se cruza: la parte de delante se va hacia
  // dentro de la curva y la de atrás hacia fuera, como en los juegos de karts.
  const drifting = k.drift > 0 && k.driftDir ? k.driftDir : 0;
  k.visDrift = (k.visDrift ?? 0) + (drifting - (k.visDrift ?? 0)) * 0.15;
  const vd = k.visDrift;
  const flip = back < 0 ? -1 : 1;
  const frame = FRAME_OF_KART[(k.look ?? k.id) % FRAME_OF_KART.length];
  const body = prepareBody();
  g.save();
  g.translate(x + vs * w * 0.05 - vd * w * 0.1, y + h * 0.04);
  // Inclinación hacia fuera de la curva; el sesgo lleva el morro (arriba) hacia donde gira.
  g.rotate(-vs * 0.06 - vd * 0.04);
  g.transform(flip, 0, -(side * 0.22 + vs * 0.1 + vd * 0.12), 1, 0, 0);
  g.scale(0.82 + 0.18 * Math.abs(back) - Math.abs(vd) * 0.06, 1);
  if (body) {
    g.drawImage(body, frame * FRAME_W, 0, FRAME_W, FRAME_H, -w / 2, -h, w, h);
    // Ruedas traseras girando: rayas que bajan por los neumáticos
    if (moving && w > 14) {
      const ph = (t * k.speed * 0.02) % 1;
      g.fillStyle = 'rgba(255,255,255,0.16)';
      for (const tx of [0.02, 0.85]) {
        for (let i = 0; i < 3; i++) {
          const ty = 0.64 + (((ph + i / 3) % 1) * 0.3);
          g.fillRect(-w / 2 + w * tx, -h + h * ty, w * 0.13, Math.max(1, h * 0.025));
        }
      }
    }
    const kx = FRAME_W / w, ky = FRAME_H / h;
    const yaw = clamp(vs * 1.15 + side * 0.9 * flip, -1.35, 1.35);
    drawHelmet(g, -w / 2 + HELMET.x / kx, -h + HELMET.y / ky, HELMET.r / kx, HELMET_RGB[frame] ?? [255, 207, 63], yaw * flip, vs * 0.22);
  } else g.drawImage(SHEET, frame * FRAME_W, 0, FRAME_W, FRAME_H, -w / 2, -h, w, h);
  g.restore();

  // Humo de los escapes al acelerar
  if (moving && back > 0 && w > 10) {
    for (let i = 0; i < 3; i++) {
      const p = (t * 2.2 + i / 3 + k.id * 0.37) % 1;
      g.fillStyle = `rgba(210,210,225,${0.35 * (1 - p)})`;
      for (const dx of [-0.09, 0.09]) {
        g.beginPath();
        g.arc(x + w * dx + vs * w * 0.06 - vs * p * w * 0.15, y - h * 0.3 + p * h * 0.35, w * (0.025 + p * 0.07), 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // Llama del turbo (sale de los escapes)
  if (k.boost > 0 && back > 0) {
    const f = 0.7 + Math.sin(t * 50) * 0.3;
    for (const dx of [-0.09, 0.09]) {
      g.fillStyle = '#ff9f43';
      g.beginPath();
      g.ellipse(x + w * dx + vs * w * 0.06, y - h * 0.3, w * 0.06, h * 0.12 * f + h * 0.05, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffe08a';
      g.beginPath();
      g.ellipse(x + w * dx + vs * w * 0.06, y - h * 0.3, w * 0.03, h * 0.07 * f + h * 0.03, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (k.drift > 0.25) {
    g.fillStyle = k.drift >= 1.4 ? '#ff9f43' : k.drift >= 0.7 ? '#5cb8ff' : 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 6; i++) {
      const sx = x + (i % 2 ? -1 : 1) * w * (0.4 + Math.random() * 0.15);
      const r = Math.max(1, s * (1.2 + Math.random() * 1.6));
      g.beginPath();
      g.arc(sx, y - Math.random() * h * 0.2, r, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function drawScenery(g, x, y, s, item, theme, t) {
  const h = 70 * s * item.size;
  if (h < 2) return;
  if (theme.kind === 'desert') {
    g.fillStyle = '#3f8f4f';
    g.fillRect(x - h * 0.08, y - h, h * 0.16, h);
    g.fillRect(x - h * 0.3, y - h * 0.65, h * 0.12, h * 0.3);
    g.fillRect(x - h * 0.3, y - h * 0.45, h * 0.25, h * 0.08);
    g.fillRect(x + h * 0.18, y - h * 0.8, h * 0.12, h * 0.35);
    g.fillRect(x + h * 0.05, y - h * 0.5, h * 0.25, h * 0.08);
  } else if (theme.kind === 'neon') {
    const hue = Math.floor(item.v * 360);
    g.fillStyle = '#2a2350';
    g.fillRect(x - h * 0.25, y - h * 1.4, h * 0.5, h * 1.4);
    g.fillStyle = `hsl(${hue} 100% ${60 + Math.sin(t * 3 + item.v * 9) * 10}%)`;
    for (let r = 0; r < 4; r++) g.fillRect(x - h * 0.18, y - h * 1.3 + r * h * 0.3, h * 0.36, h * 0.08);
  } else {
    g.fillStyle = '#6d4c2f';
    g.fillRect(x - h * 0.06, y - h * 0.45, h * 0.12, h * 0.45);
    g.fillStyle = item.v > 0.5 ? '#2e7d32' : '#388e3c';
    g.beginPath();
    g.arc(x, y - h * 0.68, h * 0.32, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.beginPath();
    g.arc(x - h * 0.1, y - h * 0.78, h * 0.12, 0, Math.PI * 2);
    g.fill();
  }
}

export function createRenderer(track, seed = 1) {
  const tex = buildTexture(track);
  const scenery = buildScenery(track, seed);
  const theme = track.theme;
  const g0 = u32(track.theme.grass[0]), g1 = u32(track.theme.grass[1]);
  const low = document.createElement('canvas');
  const lg = low.getContext('2d');
  let W = 0, H = 0, hy = 0, F = 0, baseF = 0, camH = 0, camHF = 0, img = null, out = null;
  const cam = { x: 0, y: 0, angle: 0, ready: false, kick: 0 };

  function resize(screenW, screenH) {
    const px = clamp(Math.round(Math.sqrt(screenW * screenH) / 260), 2, 5);
    W = Math.max(80, Math.round(screenW / px));
    H = Math.max(80, Math.round(screenH / px));
    low.width = W;
    low.height = H;
    const portrait = H > W;
    hy = Math.round(H * (portrait ? 0.42 : 0.38));
    F = baseF = Math.min(W * 0.9, H * 1.1);
    camH = ((H * 0.86 - hy) * CAM_DIST) / F;
    camHF = camH * F;
    img = lg.createImageData(W, H);
    out = new Uint32Array(img.data.buffer);
  }

  const project = (wx, wy) => {
    const fx = Math.cos(cam.angle), fy = Math.sin(cam.angle);
    const dx = wx - cam.x, dy = wy - cam.y;
    const z = dx * fx + dy * fy;
    if (z < 8) return null;
    const lx = dx * -fy + dy * fx;
    return { x: W / 2 + (lx * F) / z, y: hy + (camH * F) / z, s: F / z, z };
  };

  /** Sigue al kart con un poco de retraso en el giro (la cámara no gira con los trompos). */
  function follow(k, dt) {
    if (!cam.ready) {
      cam.angle = k.angle;
      cam.ready = true;
    } else if (k.spin <= 0) {
      cam.angle += angleDiff(k.angle, cam.angle) * Math.min(1, dt * 7);
    }
    // Con turbo la cámara abre el ángulo: sensación de más velocidad.
    cam.kick += ((k.boost > 0 ? 1 : 0) - cam.kick) * Math.min(1, dt * 4);
    cam.x = k.x - Math.cos(cam.angle) * CAM_DIST;
    cam.y = k.y - Math.sin(cam.angle) * CAM_DIST;
  }

  function drawFloor() {
    const fx = Math.cos(cam.angle), fy = Math.sin(cam.angle);
    const rx = -fy, ry = fx;
    const { tw, th, buf } = tex;
    const bx = track.bounds.minX, by = track.bounds.minY;
    for (let y = hy + 1; y < H; y++) {
      const dist = (camH * F) / (y - hy);
      const k = dist / F;
      let wx = cam.x + fx * dist - rx * (W / 2) * k;
      let wy = cam.y + fy * dist - ry * (W / 2) * k;
      const sx = rx * k, sy = ry * k;
      let o = y * W;
      for (let x = 0; x < W; x++, o++, wx += sx, wy += sy) {
        const u = ((wx - bx) * TEX_SCALE) | 0, v = ((wy - by) * TEX_SCALE) | 0;
        out[o] = u >= 0 && v >= 0 && u < tw && v < th ? buf[v * tw + u] : ((Math.floor(wx / CHECK) + Math.floor(wy / CHECK)) & 1 ? g0 : g1);
      }
    }
    lg.putImageData(img, 0, 0, 0, hy, W, H - hy);
  }

  function drawSky(t) {
    const sky = lg.createLinearGradient(0, 0, 0, hy);
    sky.addColorStop(0, track.theme.sky[0]);
    sky.addColorStop(1, track.theme.sky[1]);
    lg.fillStyle = sky;
    lg.fillRect(0, 0, W, hy + 1);
    if (theme.kind === 'neon') {
      lg.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 40; i++) {
        const x = ((i * 97.3 - cam.angle * 160) % W + W) % W;
        lg.fillRect(x, (i * 37) % (hy * 0.7), 1, 1);
      }
    } else if (theme.kind === 'volcano') {
      // Volcán al fondo con lava en la cima y humo
      const vx = ((W * 0.5 - cam.angle * 90) % (W * 2) + W * 2) % (W * 2) - W * 0.5;
      const top = hy * 0.32, base = hy + 1, half = W * 0.32;
      lg.fillStyle = '#2a1414';
      lg.beginPath();
      lg.moveTo(vx - half, base);
      lg.lineTo(vx - W * 0.05, top);
      lg.lineTo(vx + W * 0.05, top);
      lg.lineTo(vx + half, base);
      lg.fill();
      lg.fillStyle = '#ff6a1f';
      lg.beginPath();
      lg.moveTo(vx - W * 0.05, top);
      lg.lineTo(vx + W * 0.05, top);
      lg.lineTo(vx + W * 0.02, top + hy * 0.12);
      lg.lineTo(vx - W * 0.01, top + hy * 0.06);
      lg.lineTo(vx - W * 0.03, top + hy * 0.14);
      lg.fill();
      for (let i = 0; i < 4; i++) {
        const p = (t * 0.15 + i / 4) % 1;
        lg.fillStyle = `rgba(60,40,40,${0.5 * (1 - p)})`;
        lg.beginPath();
        lg.arc(vx + Math.sin(i * 2 + t * 0.3) * W * 0.02 + p * W * 0.06, top - p * hy * 0.3, Math.max(2, W * (0.02 + p * 0.04)), 0, Math.PI * 2);
        lg.fill();
      }
    } else if (theme.kind === 'night') {
      // Estrellas que titilan y luna creciente
      for (let i = 0; i < 60; i++) {
        const x = ((i * 89.7 - cam.angle * 160) % W + W) % W;
        lg.fillStyle = `rgba(255,255,255,${0.45 + 0.4 * Math.sin(t * 2 + i)})`;
        lg.fillRect(x, (i * 41) % (hy * 0.85), 1.5, 1.5);
      }
      const mx = ((W * 0.7 - cam.angle * 120) % (W * 2) + W * 2) % (W * 2) - W * 0.25;
      const mr = Math.max(4, Math.min(W, H) * 0.055);
      lg.fillStyle = '#fff6d6';
      lg.beginPath();
      lg.arc(mx, hy * 0.28, mr, 0, Math.PI * 2);
      lg.fill();
      lg.fillStyle = track.theme.sky[0];
      lg.beginPath();
      lg.arc(mx + mr * 0.45, hy * 0.28 - mr * 0.2, mr * 0.85, 0, Math.PI * 2);
      lg.fill();
    } else if (theme.kind === 'sky') {
      // Sol de atardecer grande y nubes sueltas que pasan
      const sx = ((W * 0.6 - cam.angle * 120) % (W * 2) + W * 2) % (W * 2) - W * 0.25;
      lg.fillStyle = 'rgba(255,170,110,0.35)';
      lg.beginPath();
      lg.arc(sx, hy * 0.62, Math.max(6, Math.min(W, H) * 0.14), 0, Math.PI * 2);
      lg.fill();
      lg.fillStyle = '#ffe3b0';
      lg.beginPath();
      lg.arc(sx, hy * 0.62, Math.max(4, Math.min(W, H) * 0.08), 0, Math.PI * 2);
      lg.fill();
      lg.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 6; i++) {
        const cx = ((i * W * 0.37 + t * 8 - cam.angle * 140) % (W * 1.4) + W * 1.4) % (W * 1.4) - W * 0.2;
        const cy = hy * (0.15 + (i % 3) * 0.14);
        const cw = W * (0.05 + (i % 2) * 0.03);
        lg.beginPath();
        lg.ellipse(cx, cy, cw, cw * 0.3, 0, 0, Math.PI * 2);
        lg.ellipse(cx + cw * 0.5, cy - cw * 0.15, cw * 0.55, cw * 0.3, 0, 0, Math.PI * 2);
        lg.fill();
      }
    } else {
      lg.fillStyle = theme.kind === 'desert' ? '#fff3c4' : theme.kind === 'snow' ? '#fffbe6' : '#ffffff';
      const sx = ((W * 0.75 - cam.angle * 120) % (W * 2) + W * 2) % (W * 2) - W * 0.25;
      lg.beginPath();
      lg.arc(sx, hy * 0.3, Math.max(3, Math.min(W, H) * 0.06), 0, Math.PI * 2);
      lg.fill();
    }
    // Dos capas de colinas que se desplazan al girar
    // En la playa, la capa de delante es el mar (casi plana).
    // En las islas del cielo, las colinas son nubes (bultos más seguidos).
    const layers = theme.kind === 'beach' ? [[0, 0.28, 3, 90], [1, 0.035, 9, 150]]
      : theme.kind === 'sky' ? [[0, 0.22, 11, 90], [1, 0.12, 17, 150]] : [[0, 0.32, 3, 90], [1, 0.2, 5, 150]];
    for (const [layer, amp, freq, speed] of layers) {
      lg.fillStyle = track.theme.hills[layer];
      lg.beginPath();
      lg.moveTo(0, hy + 1);
      for (let x = 0; x <= W; x += 2) {
        const a = (x / W) * Math.PI * 2 + cam.angle * (speed / 60);
        const y = hy - hy * amp * (0.55 + 0.45 * Math.sin(a * freq * 0.5) * Math.sin(a * freq * 0.23 + layer));
        lg.lineTo(x, y);
      }
      lg.lineTo(W, hy + 1);
      lg.fill();
    }
    // Neblina en el horizonte
    const fog = lg.createLinearGradient(0, hy - 2, 0, hy + (H - hy) * 0.3);
    const [r, gg, b] = rgb(track.theme.fog);
    fog.addColorStop(0, `rgba(${r},${gg},${b},0.85)`);
    fog.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    lg.fillStyle = fog;
    lg.fillRect(0, hy - 2, W, (H - hy) * 0.3 + 2);
  }

  // Arco de meta: dos postes a los lados de la línea y una pancarta a cuadros.
  const arch = (() => {
    const off = track.halfWidth + 16;
    return { x: track.pts[0].x, y: track.pts[0].y, l: pointAt(track, 0, -off), r: pointAt(track, 0, off) };
  })();

  function drawArch(g, t) {
    const L = project(arch.l.x, arch.l.y), R = project(arch.r.x, arch.r.y);
    if (!L || !R) return;
    const hL = 95 * L.s, hR = 95 * R.s, wL = 7 * L.s, wR = 7 * R.s;
    g.fillStyle = '#3a3560';
    g.fillRect(L.x - wL / 2, L.y - hL, wL, hL);
    g.fillRect(R.x - wR / 2, R.y - hR, wR, hR);
    const bh = 22 * (L.s + R.s) / 2;
    const top = (L.y - hL + R.y - hR) / 2;
    g.fillStyle = '#14122b';
    g.fillRect(L.x, top - 2, R.x - L.x, bh + 4);
    const cells = 16, cw = (R.x - L.x) / cells;
    for (let r = 0; r < 2; r++) {
      for (let k = 0; k < cells; k++) {
        if ((k + r) & 1) continue;
        g.fillStyle = '#ffffff';
        g.fillRect(L.x + k * cw, top + (r * bh) / 2, cw, bh / 2);
      }
    }
    g.fillStyle = 'rgba(20,18,43,0.85)';
    const tx = (L.x + R.x) / 2, tw = Math.abs(R.x - L.x) * 0.5;
    g.fillRect(tx - tw / 2, top - bh * 0.15, tw, bh * 1.3);
    g.fillStyle = Math.sin(t * 4) > 0 ? '#ffcf3f' : '#ff9f43';
    g.font = `800 ${Math.max(4, bh * 0.75)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('DERRAPE TOTAL', tx, top + bh / 2, tw * 0.92);
  }

  function shadow(g, x, y, w) {
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.beginPath();
    g.ellipse(x, y, w * 0.5, w * 0.12, 0, 0, Math.PI * 2);
    g.fill();
  }

  function drawSprites(g, race, t, particles) {
    const list = [];
    const add = (o, kind) => {
      const p = project(o.x, o.y);
      if (p && p.z < 2600 && p.x > -W && p.x < W * 2) list.push({ p, o, kind });
    };
    for (const s of scenery) add(s, 'scenery');
    for (const b of race.boxes) if (b.active) add(b, 'box');
    for (const c of race.coins) if (c.active) add(c, 'coin');
    for (const o of race.oils) add(o, 'oil');
    for (const r of race.rockets) add(r, 'rocket');
    for (const h of race.hazards ?? []) if (h.kind === 'block') add(h, 'block');
    for (const k of race.karts) add(k, 'kart');
    if (race.ghost) add(race.ghost, 'ghost'); // contrarreloj: tu mejor carrera
    add(arch, 'arch');
    list.sort((a, b) => b.p.z - a.p.z);
    const decorOk = ready(DECOR), itemsOk = ready(ITEMS);
    for (const { p, o, kind } of list) {
      const { x, y, s } = p;
      if (kind === 'scenery') {
        if (o.cone) {
          if (itemsOk) blit(g, ITEMS, ITEM_F.cone, x, y, o.h * s);
        } else if (decorOk && o.frame !== undefined) {
          shadow(g, x, y, o.h * s * 0.6);
          blit(g, DECOR, DECOR_F[o.frame], x, y, o.h * s, o.flip);
        } else drawScenery(g, x, y, s, o, theme, t);
      } else if (kind === 'kart') {
        const rel = angleDiff(o.angle + (o.spin > 0 ? o.spin * 14 : 0), cam.angle);
        drawKart(g, x, y, s, o, rel, t);
        if (o.shield > 0 || o.magnet > 0) drawAura(g, x, y, s, o, t);
      } else if (kind === 'ghost') {
        g.save();
        g.globalAlpha = 0.42;
        drawKart(g, x, y, s, o, angleDiff(o.angle, cam.angle), t);
        g.restore();
      } else if (kind === 'arch') drawArch(g, t);
      else if (kind === 'block') {
        const name = BLOCK_OF[theme.kind] ?? 'tires';
        shadow(g, x, y, 40 * s);
        if (itemsOk) blit(g, ITEMS, ITEM_F[name], x, y, (name === 'concrete' ? 26 : 38) * s);
        else {
          g.fillStyle = '#1a1a24';
          g.fillRect(x - 16 * s, y - 30 * s, 32 * s, 30 * s);
        }
      } else if (kind === 'box') {
        const r = 10 * s, bob = Math.sin(t * 3 + o.x) * 2 * s;
        shadow(g, x, y, 20 * s);
        drawItemBubble(g, x, y - 15 * s + bob, r, o.item, t + o.x, itemsOk);
      } else if (kind === 'coin') {
        const h = 15 * s, wobble = Math.max(0.15, Math.abs(Math.cos(t * 4 + o.x * 0.1)));
        if (itemsOk) {
          g.save();
          g.translate(x, 0);
          g.scale(wobble, 1);
          blit(g, ITEMS, ITEM_F.coin, 0, y - 4 * s, h);
          g.restore();
        } else {
          g.fillStyle = '#ffcf3f';
          g.beginPath();
          g.ellipse(x, y - h, Math.max(0.5, (h / 2) * wobble), h / 2, 0, 0, Math.PI * 2);
          g.fill();
        }
      } else if (kind === 'oil') {
        const r = 16 * s;
        g.fillStyle = '#14122b';
        g.beginPath();
        g.ellipse(x, y, r, r * 0.3, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(120,200,255,0.35)';
        g.beginPath();
        g.ellipse(x - r * 0.3, y - r * 0.05, r * 0.35, r * 0.08, 0, 0, Math.PI * 2);
        g.fill();
        if (itemsOk) blit(g, ITEMS, ITEM_F.oil, x + r * 0.4, y, 10 * s);
      } else if (kind === 'rocket') {
        const rel = angleDiff(o.angle, cam.angle);
        if (itemsOk) blit(g, ITEMS, ITEM_F.rocket, x, y - 6 * s, 14 * s, Math.sin(rel) < 0);
        else {
          g.fillStyle = '#ff5c7a';
          g.beginPath();
          g.arc(x, y - 9 * s, 6 * s, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#ffcf3f';
        g.beginPath();
        g.arc(x, y - 6 * s, s * (2 + Math.random() * 2), 0, Math.PI * 2);
        g.fill();
      }
    }
    particles.draw(g);
  }

  return {
    cam,
    resize,
    follow,
    project,
    get lowW() { return W; },
    get lowH() { return H; },
    /** Suelo y cielo en baja resolución (estilo retro); karts y objetos a resolución completa. */
    draw(ctx, screenW, screenH, race, t, particles) {
      if (!img || low.width !== W) resize(screenW, screenH);
      // El turbo abre el ángulo solo a lo ancho: el kart no se mueve en la pantalla.
      F = baseF * (1 - 0.1 * cam.kick);
      camH = camHF / F;
      drawFloor();
      drawSky(t);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(low, 0, 0, screenW, screenH);
      // Los objetos se dibujan nítidos encima, con las mismas coordenadas de baja resolución.
      ctx.save();
      ctx.scale(screenW / W, screenH / H);
      ctx.imageSmoothingEnabled = true;
      drawSprites(ctx, race, t, particles);
      ctx.restore();
    },
  };
}
