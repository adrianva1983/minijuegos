// Dibujo en «falso 3D»: el suelo se proyecta fila a fila desde una textura del circuito (vista cenital),
// a baja resolución y escalado con píxeles nítidos. Karts, cajas, monedas y decorado son sprites
// dibujados de lejos a cerca.
import { makeRng, angleDiff, clamp } from '../../core/math.js';
import { nearest } from './logic.js';

const TEX_SCALE = 0.5; // píxeles de textura por unidad del mundo
const CHECK = 64; // tamaño de las baldosas de la hierba (dan sensación de velocidad)
const CAM_DIST = 70;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const u32 = (hex) => {
  const [r, g, b] = rgb(hex);
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
};

function buildTexture(track) {
  const { bounds: b, pts, halfWidth: hw, theme } = track;
  const tw = Math.ceil((b.maxX - b.minX) * TEX_SCALE);
  const th = Math.ceil((b.maxY - b.minY) * TEX_SCALE);
  const c = document.createElement('canvas');
  c.width = tw;
  c.height = th;
  const g = c.getContext('2d');
  g.setTransform(TEX_SCALE, 0, 0, TEX_SCALE, -b.minX * TEX_SCALE, -b.minY * TEX_SCALE);
  // Hierba a cuadros
  for (let y = Math.floor(b.minY / CHECK) * CHECK; y < b.maxY; y += CHECK) {
    for (let x = Math.floor(b.minX / CHECK) * CHECK; x < b.maxX; x += CHECK) {
      g.fillStyle = theme.grass[((x / CHECK + y / CHECK) & 1) ? 0 : 1];
      g.fillRect(x, y, CHECK, CHECK);
    }
  }
  const path = new Path2D();
  pts.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
  path.closePath();
  g.lineJoin = 'round';
  // Bordillos a franjas, arcén y asfalto
  g.lineWidth = hw * 2 + 22;
  g.strokeStyle = theme.kerb[1];
  g.stroke(path);
  g.setLineDash([24, 24]);
  g.strokeStyle = theme.kerb[0];
  g.stroke(path);
  g.setLineDash([]);
  g.lineWidth = hw * 2;
  g.strokeStyle = theme.roadEdge;
  g.stroke(path);
  g.lineWidth = hw * 2 - 14;
  g.strokeStyle = theme.road;
  g.stroke(path);
  // Línea central discontinua
  g.lineWidth = 4;
  g.setLineDash([30, 40]);
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.stroke(path);
  g.setLineDash([]);
  // Meta a cuadros
  const p0 = pts[0], d0 = track.dirs[0];
  const cell = (hw * 2) / 8;
  g.save();
  g.translate(p0.x, p0.y);
  g.rotate(Math.atan2(d0.y, d0.x));
  for (let r = 0; r < 2; r++) {
    for (let k = 0; k < 8; k++) {
      g.fillStyle = (r + k) & 1 ? '#111' : '#fff';
      g.fillRect(r * cell - cell, -hw + k * cell, cell, cell);
    }
  }
  g.restore();
  const data = g.getImageData(0, 0, tw, th);
  return { tw, th, buf: new Uint32Array(data.data.buffer) };
}

function buildScenery(track, seed) {
  const rng = makeRng(seed);
  const items = [];
  const hw = track.halfWidth;
  for (let i = 0; i < track.n; i += 9) {
    for (const side of [-1, 1]) {
      if (rng() < 0.45) continue;
      const lat = side * (hw + 45 + rng() * 170);
      const p = track.pts[i], d = track.dirs[i];
      const x = p.x - d.y * lat, y = p.y + d.x * lat;
      if (nearest(track, x, y).dist < hw + 35) continue; // no sobre otra parte de la pista
      items.push({ kind: 'scenery', x, y, size: 0.8 + rng() * 0.6, v: rng() });
    }
  }
  return items;
}

/** Dibuja un kart visto desde la cámara. (x, y) es el punto en el suelo; s, la escala; rel, el ángulo relativo a la cámara. */
// Hoja de sprites (generada con Gemini): 6 karts vistos desde detrás, en este orden de colores:
// amarillo, rojo, morado, verde, azul, naranja.
const SHEET = typeof Image === 'undefined' ? null : Object.assign(new Image(), { src: new URL('./karts.png', import.meta.url).href });
const FRAME_W = 192, FRAME_H = 166;
const FRAME_OF_KART = [0, 1, 3, 4, 2, 5]; // id del kart -> fotograma (según KART_COLORS)

function drawKart(g, x, y, s, k, rel, t) {
  if (SHEET?.complete && SHEET.naturalWidth) return drawKartSprite(g, x, y, s, k, rel, t);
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

function drawKartSprite(g, x, y, s, k, rel, t) {
  const w = 25 * s, h = (w * FRAME_H) / FRAME_W;
  if (w < 1.5) return;
  const side = Math.sin(rel), back = Math.cos(rel);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(x, y, w * 0.55, w * 0.13, 0, 0, Math.PI * 2);
  g.fill();
  // Una sola vista trasera: se estrecha y se inclina un poco según el ángulo para sugerir el giro.
  const bounce = k.speed > 40 ? Math.sin(t * 38 + k.id) * 0.25 * s : 0;
  g.save();
  g.translate(x, y + h * 0.04 + bounce);
  g.transform(back < 0 ? -1 : 1, 0, side * 0.22, 1, 0, 0);
  g.scale(0.82 + 0.18 * Math.abs(back), 1);
  const frame = FRAME_OF_KART[k.id % FRAME_OF_KART.length];
  g.drawImage(SHEET, frame * FRAME_W, 0, FRAME_W, FRAME_H, -w / 2, -h, w, h);
  g.restore();
  // Llama del turbo (sale de los escapes)
  if (k.boost > 0 && back > 0) {
    const f = 0.7 + Math.sin(t * 50) * 0.3;
    for (const dx of [-0.09, 0.09]) {
      g.fillStyle = '#ff9f43';
      g.beginPath();
      g.ellipse(x + w * dx, y - h * 0.3, w * 0.06, h * 0.12 * f + h * 0.05, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffe08a';
      g.beginPath();
      g.ellipse(x + w * dx, y - h * 0.3, w * 0.03, h * 0.07 * f + h * 0.03, 0, 0, Math.PI * 2);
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
  let W = 0, H = 0, hy = 0, F = 0, camH = 0, img = null, out = null;
  const cam = { x: 0, y: 0, angle: 0, ready: false };

  function resize(screenW, screenH) {
    const px = clamp(Math.round(Math.sqrt(screenW * screenH) / 260), 2, 5);
    W = Math.max(80, Math.round(screenW / px));
    H = Math.max(80, Math.round(screenH / px));
    low.width = W;
    low.height = H;
    const portrait = H > W;
    hy = Math.round(H * (portrait ? 0.42 : 0.38));
    F = Math.min(W * 0.9, H * 1.1);
    camH = ((H * 0.86 - hy) * CAM_DIST) / F;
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
    } else {
      lg.fillStyle = theme.kind === 'desert' ? '#fff3c4' : '#ffffff';
      const sx = ((W * 0.75 - cam.angle * 120) % (W * 2) + W * 2) % (W * 2) - W * 0.25;
      lg.beginPath();
      lg.arc(sx, hy * 0.3, Math.max(3, Math.min(W, H) * 0.06), 0, Math.PI * 2);
      lg.fill();
    }
    // Dos capas de colinas que se desplazan al girar
    for (const [layer, amp, freq, speed] of [[0, 0.32, 3, 90], [1, 0.2, 5, 150]]) {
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
    for (const k of race.karts) add(k, 'kart');
    list.sort((a, b) => b.p.z - a.p.z);
    for (const { p, o, kind } of list) {
      const { x, y, s } = p;
      if (kind === 'scenery') drawScenery(g, x, y, s, o, theme, t);
      else if (kind === 'kart') {
        const rel = angleDiff(o.angle + (o.spin > 0 ? o.spin * 14 : 0), cam.angle);
        drawKart(g, x, y, s, o, rel, t);
      } else if (kind === 'box') {
        const r = 9 * s, bob = Math.sin(t * 3 + o.x) * 2 * s;
        const hue = (t * 120 + o.x) % 360;
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.beginPath();
        g.ellipse(x, y, r, r * 0.25, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = `hsl(${hue} 90% 60%)`;
        g.beginPath();
        g.moveTo(x, y - r * 3.2 + bob);
        g.lineTo(x + r, y - r * 2 + bob);
        g.lineTo(x, y - r * 0.8 + bob);
        g.lineTo(x - r, y - r * 2 + bob);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.7)';
        g.fillRect(x - r * 0.25, y - r * 2.6 + bob, r * 0.3, r * 0.6);
      } else if (kind === 'coin') {
        const r = 6 * s;
        const wobble = Math.abs(Math.cos(t * 5 + o.x * 0.1));
        g.fillStyle = '#ffcf3f';
        g.beginPath();
        g.ellipse(x, y - r * 2, Math.max(0.5, r * wobble), r, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#c98a00';
        g.fillRect(x - Math.max(0.5, r * wobble * 0.3), y - r * 2.5, Math.max(1, r * wobble * 0.6), r);
      } else if (kind === 'oil') {
        const r = 16 * s;
        g.fillStyle = '#14122b';
        g.beginPath();
        g.ellipse(x, y, r, r * 0.3, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(180,140,255,0.35)';
        g.beginPath();
        g.ellipse(x - r * 0.3, y - r * 0.05, r * 0.35, r * 0.08, 0, 0, Math.PI * 2);
        g.fill();
      } else if (kind === 'rocket') {
        const r = 6 * s;
        g.fillStyle = '#ff9f43';
        g.beginPath();
        g.arc(x, y - r * 1.2, r * (0.9 + Math.random() * 0.4), 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ff5c7a';
        g.beginPath();
        g.arc(x, y - r * 1.6, r, 0, Math.PI * 2);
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
