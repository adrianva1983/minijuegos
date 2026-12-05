import { createWorld, stepWorld, playerScore, bodyRadius } from './logic.js';
import { createCanvas } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { clamp } from '../../core/math.js';
import { createParticles, createShake, createToasts } from '../../core/fx.js';
import { sfx, vibrate } from '../../core/audio.js';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

/** Traces a smooth path through the body (tail → head) using midpoints. */
function tracePath(ctx, segs) {
  ctx.beginPath();
  const n = segs.length;
  ctx.moveTo(segs[n - 1].x, segs[n - 1].y);
  for (let i = n - 2; i > 0; i--) {
    const a = segs[i], b = segs[i - 1];
    ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  ctx.lineTo(segs[0].x, segs[0].y);
}

// ---- Gráficos (rediseñados con Gemini): todo lo caro se cachea por color o por lienzo ----
const orbCache = new Map();
const snakePalettes = new Map();
let arenaTile = null;
const arenaPatterns = new WeakMap();
let arenaVignette = null;

function rgbaOf(hex, a) {
  const c = hex.startsWith('#') ? parseInt(hex.slice(1), 16) : 0;
  if (!hex.startsWith('#')) {
    const m = hex.match(/\d+/g) || [255, 255, 255];
    return `rgba(${m[0]},${m[1]},${m[2]},${a})`;
  }
  return `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
}

function snakePalette(color) {
  let p = snakePalettes.get(color);
  if (p) return p;
  p = {
    outline: shade(color, -105),
    shadow: shade(color, -60),
    band: shade(color, -38),
    bandLight: shade(color, 26),
    rim: rgbaOf(shade(color, 95), 0.32),
    boostOuter: rgbaOf(color, 0.14),
    boostMid: rgbaOf(shade(color, 45), 0.28),
    boostCore: rgbaOf(shade(color, 110), 0.48),
    iris: shade(color, -30),
  };
  snakePalettes.set(color, p);
  return p;
}

function drawSnake(ctx, s, lookAngle, t) {
  const segs = s.segments;
  const len = segs.length;
  if (!len) return;
  const r = bodyRadius(s.length);
  const pal = snakePalette(s.color);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Turbo: trazos aditivos y pulsos que recorren el cuerpo (sin shadowBlur)
  if (s.boosting) {
    const pulse = Math.sin(t * 24) * 0.14 + 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    tracePath(ctx, segs);
    ctx.strokeStyle = pal.boostOuter;
    ctx.lineWidth = r * 3.5 * pulse;
    ctx.stroke();
    ctx.strokeStyle = pal.boostMid;
    ctx.lineWidth = r * 2.55 * pulse;
    ctx.stroke();
    ctx.strokeStyle = pal.boostCore;
    ctx.lineWidth = r * 2.12;
    ctx.stroke();
    const flow = (t * 14) % 4;
    ctx.fillStyle = pal.boostCore;
    for (let i = Math.floor(flow) + 2; i < len - 1; i += 4) {
      ctx.beginPath();
      ctx.arc(segs[i].x, segs[i].y, r * 1.38 * (1 - (i / len) * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Sombra sobre el suelo
  ctx.save();
  ctx.translate(r * 0.18, r * 0.28);
  tracePath(ctx, segs);
  ctx.strokeStyle = 'rgba(6, 5, 18, 0.34)';
  ctx.lineWidth = r * 2.15;
  ctx.stroke();
  ctx.restore();

  // Contorno y volumen: base oscura y cuerpo desplazado hacia la luz
  tracePath(ctx, segs);
  ctx.strokeStyle = pal.outline;
  ctx.lineWidth = r * 2 + 3.5;
  ctx.stroke();
  ctx.strokeStyle = pal.shadow;
  ctx.lineWidth = r * 2;
  ctx.stroke();
  ctx.save();
  ctx.translate(-r * 0.13, -r * 0.16);
  tracePath(ctx, segs);
  ctx.strokeStyle = s.color;
  ctx.lineWidth = r * 1.72;
  ctx.stroke();
  ctx.restore();

  // Escamas y bandas (como mucho unas 90 por serpiente, para no pesar en el móvil)
  const step = Math.max(r > 18 ? 3 : 2, Math.ceil(len / 90));
  for (let i = len - 2; i >= 2; i -= step) {
    const curr = segs[i], prev = segs[i - 1];
    const ang = Math.atan2(prev.y - curr.y, prev.x - curr.x);
    const sr = r * Math.max(0.58, 1 - (i / (len + 8)) * 0.38);
    ctx.save();
    ctx.translate(curr.x, curr.y);
    ctx.rotate(ang);
    ctx.fillStyle = ((i / step) | 0) % 3 === 0 ? pal.band : pal.bandLight;
    ctx.beginPath();
    ctx.ellipse(-sr * 0.08, 0, sr * 0.56, sr * 0.84, 0, -Math.PI * 0.62, Math.PI * 0.62);
    ctx.fill();
    ctx.fillStyle = pal.rim;
    ctx.beginPath();
    ctx.ellipse(-sr * 0.02, -sr * 0.32, sr * 0.34, sr * 0.22, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Reflejo continuo en el lomo
  ctx.save();
  ctx.translate(-r * 0.28, -r * 0.34);
  tracePath(ctx, segs);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = r * 0.42;
  ctx.stroke();
  ctx.restore();

  // Cabeza con hocico hacia donde va
  const h = segs[0];
  const hr = r * 1.16;
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(s.angle);
  ctx.fillStyle = 'rgba(6, 5, 18, 0.34)';
  ctx.beginPath();
  ctx.ellipse(hr * 0.22, hr * 0.24, hr * 1.32, hr * 0.98, 0, 0, Math.PI * 2);
  ctx.fill();
  const headShape = () => {
    ctx.beginPath();
    ctx.moveTo(hr * 1.35, 0);
    ctx.bezierCurveTo(hr * 1.35, hr * 0.52, hr * 0.65, hr * 1.02, -hr * 0.15, hr * 0.98);
    ctx.bezierCurveTo(-hr * 0.78, hr * 0.94, -hr * 1.05, hr * 0.52, -hr * 1.05, 0);
    ctx.bezierCurveTo(-hr * 1.05, -hr * 0.52, -hr * 0.78, -hr * 0.94, -hr * 0.15, -hr * 0.98);
    ctx.bezierCurveTo(hr * 0.65, -hr * 1.02, hr * 1.35, -hr * 0.52, hr * 1.35, 0);
    ctx.closePath();
  };
  headShape();
  ctx.fillStyle = pal.shadow;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = pal.outline;
  ctx.stroke();
  ctx.save();
  ctx.scale(0.88, 0.85);
  ctx.translate(-hr * 0.04, -hr * 0.08);
  headShape();
  ctx.fillStyle = s.color;
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.ellipse(hr * 0.36, -hr * 0.26, hr * 0.52, hr * 0.22, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.outline;
  ctx.beginPath();
  ctx.arc(hr * 0.98, -hr * 0.22, Math.max(1.1, hr * 0.065), 0, Math.PI * 2);
  ctx.arc(hr * 0.98, hr * 0.22, Math.max(1.1, hr * 0.065), 0, Math.PI * 2);
  ctx.fill();

  // Ojos que miran hacia donde quiere ir (cejas fruncidas con turbo)
  const relLook = lookAngle - s.angle;
  const lx = Math.cos(relLook), ly = Math.sin(relLook);
  for (const side of [-1, 1]) {
    const ex = hr * 0.22, ey = hr * 0.54 * side, eyeR = hr * 0.36;
    ctx.fillStyle = pal.outline;
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR * 1.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8f9ff';
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
    ctx.fill();
    const px = ex + lx * eyeR * 0.38, py = ey + ly * eyeR * 0.38;
    ctx.fillStyle = pal.iris;
    ctx.beginPath();
    ctx.arc(px, py, eyeR * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0e0c21';
    ctx.beginPath();
    ctx.arc(px + lx * eyeR * 0.08, py + ly * eyeR * 0.08, eyeR * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px - eyeR * 0.18, py - eyeR * 0.2, eyeR * 0.18, 0, Math.PI * 2);
    ctx.arc(px + eyeR * 0.16, py + eyeR * 0.16, eyeR * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = Math.max(1.5, hr * 0.11);
    ctx.beginPath();
    if (s.boosting) {
      ctx.moveTo(ex + eyeR * 0.72, ey - side * eyeR * 0.35);
      ctx.lineTo(ex - eyeR * 0.55, ey - side * eyeR * 0.85);
    } else {
      ctx.arc(ex, ey, eyeR * 1.06, side > 0 ? 0.15 : -Math.PI + 0.35, side > 0 ? Math.PI - 0.35 : -0.15);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// Orbe tipo gema con halo, pre-dibujado una vez por color
function orbSprite(color) {
  let c = orbCache.get(color);
  if (c) return c;
  const size = 64, half = 32;
  c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const halo = g.createRadialGradient(half, half, 2, half, half, half);
  halo.addColorStop(0, rgbaOf(shade(color, 90), 0.95));
  halo.addColorStop(0.26, rgbaOf(color, 0.72));
  halo.addColorStop(0.55, rgbaOf(color, 0.22));
  halo.addColorStop(1, rgbaOf(color, 0));
  g.fillStyle = halo;
  g.fillRect(0, 0, size, size);
  g.strokeStyle = rgbaOf(shade(color, 75), 0.45);
  g.lineWidth = 1.4;
  g.beginPath();
  g.arc(half, half, 11.5, 0, Math.PI * 2);
  g.stroke();
  const core = g.createRadialGradient(half - 2, half - 2.5, 0.5, half, half, 8.5);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.45, shade(color, 85));
  core.addColorStop(0.85, color);
  core.addColorStop(1, shade(color, -35));
  g.fillStyle = core;
  g.beginPath();
  g.arc(half, half, 8.2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.85)';
  g.beginPath();
  g.ellipse(half - 2.6, half - 2.8, 2.6, 1.5, -0.6, 0, Math.PI * 2);
  g.fill();
  orbCache.set(color, c);
  return c;
}

// Suelo de hexágonos (una loseta repetida) y viñeta hacia el borde
function arenaPattern(ctx) {
  let p = arenaPatterns.get(ctx);
  if (p) return p;
  if (!arenaTile) {
    const r = 32;
    const w = r * 3;
    const h = Math.round(r * Math.sqrt(3) * 3);
    arenaTile = document.createElement('canvas');
    arenaTile.width = w;
    arenaTile.height = h;
    const g = arenaTile.getContext('2d');
    g.fillStyle = '#12102c';
    g.fillRect(0, 0, w, h);
    const dx = r * 1.5, dy = r * Math.sqrt(3);
    const hex = (cx, cy, rad, fill, stroke, lw) => {
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        if (i === 0) g.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
        else g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      }
      g.closePath();
      if (fill) {
        g.fillStyle = fill;
        g.fill();
      }
      g.strokeStyle = stroke;
      g.lineWidth = lw;
      g.stroke();
    };
    for (let col = -1; col <= 3; col++) {
      for (let row = -1; row <= 4; row++) {
        const cx = col * dx;
        const cy = row * dy + (col & 1 ? dy * 0.5 : 0);
        const checker = (((col + row) % 3) + 3) % 3;
        const cellFill = checker === 0 ? 'rgba(138, 114, 255, 0.032)' : checker === 1 ? 'rgba(42, 210, 201, 0.018)' : null;
        hex(cx, cy, r - 1, cellFill, 'rgba(155, 132, 255, 0.075)', 1.2);
        if (checker === 0) hex(cx, cy, r * 0.52, null, 'rgba(155, 132, 255, 0.045)', 1);
        g.fillStyle = 'rgba(180, 160, 255, 0.11)';
        g.beginPath();
        g.arc(cx + r, cy, 1.3, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  p = ctx.createPattern(arenaTile, 'repeat');
  arenaPatterns.set(ctx, p);
  return p;
}

function arenaVignetteSprite() {
  if (arenaVignette) return arenaVignette;
  const size = 1024, half = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(half, half, half * 0.35, half, half, half);
  grad.addColorStop(0, 'rgba(8, 6, 22, 0)');
  grad.addColorStop(0.62, 'rgba(8, 6, 22, 0.16)');
  grad.addColorStop(0.86, 'rgba(18, 8, 36, 0.48)');
  grad.addColorStop(0.96, 'rgba(55, 12, 48, 0.72)');
  grad.addColorStop(1, 'rgba(95, 18, 58, 0.88)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(half, half, half, 0, Math.PI * 2);
  g.fill();
  arenaVignette = c;
  return c;
}

function drawArena(ctx, world, t, vx0, vx1, vy0, vy1) {
  const R = world.radius;
  ctx.fillStyle = '#090718';
  ctx.fillRect(vx0 - 20, vy0 - 20, vx1 - vx0 + 40, vy1 - vy0 + 40);

  // Suelo recortado al círculo (solo el trozo visible)
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.clip();
  const x0 = Math.max(-R, vx0), y0 = Math.max(-R, vy0), x1 = Math.min(R, vx1), y1 = Math.min(R, vy1);
  if (x1 > x0 && y1 > y0) {
    ctx.fillStyle = arenaPattern(ctx);
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  // Anillos concéntricos para saber lo lejos que está el borde
  ctx.strokeStyle = 'rgba(155, 132, 255, 0.055)';
  ctx.lineWidth = 2;
  for (const frac of [0.35, 0.68, 0.9]) {
    ctx.beginPath();
    ctx.arc(0, 0, R * frac, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.drawImage(arenaVignetteSprite(), -R, -R, R * 2, R * 2);
  ctx.restore();

  // Muro de energía: trazos concéntricos con alfa y pulso (sin shadowBlur)
  const pulse = Math.sin(t * 3.2), pulseFast = Math.sin(t * 7.5);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 56, 104, 0.11)';
  ctx.lineWidth = 46 + pulse * 6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 72, 118, 0.22)';
  ctx.lineWidth = 24 + pulse * 4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 110, 148, 0.45)';
  ctx.lineWidth = 11 + pulseFast * 1.5;
  ctx.stroke();
  ctx.strokeStyle = '#ff5c84';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 225, 235, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.rotate(t * 0.18);
  ctx.strokeStyle = 'rgba(255, 190, 210, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([42, 78, 14, 78]);
  ctx.beginPath();
  ctx.arc(0, 0, R - 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function rankOf(world) {
  const sorted = world.snakes.filter((s) => s.alive || s.id === world.playerId).sort((a, b) => b.length - a.length);
  return { sorted, rank: sorted.findIndex((s) => s.id === world.playerId) + 1 };
}

export default {
  id: 'snake',
  title: 'Serpiente en la arena',
  description: 'Come puntos de luz para crecer y engordar, y haz que las demás serpientes choquen contra ti.',
  emoji: '🐍',
  start(root, { exit }) {
    const view = createCanvas(root);
    const input = createInput(root);
    const hud = createHud(root);
    const particles = createParticles();
    const shake = createShake();
    const toasts = createToasts();
    let world = createWorld({ bots: 10, orbs: 500, seed: Date.now() >>> 0 });
    let targetAngle = 0;
    let paused = false;
    let deadTimer = 0;
    let zoom = 1;
    let t = 0;
    let boostSound = 0;
    let killedBy = null;
    const cam = { x: 0, y: 0 };

    const player = () => world.snakes[world.playerId];
    if (location.search.includes('debug')) window.__snakeWorld = () => world; // solo para pruebas

    const gameOver = () => {
      paused = true;
      const p = player();
      const len = playerScore(world);
      const record = saveBest('snake', len);
      sfx('lose');
      showOverlay(root, {
        title: killedBy ? `Te ha eliminado ${killedBy}` : 'Te has salido de la arena',
        text: `Longitud: ${len} · Eliminaciones: ${p.kills}` + (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('snake')}`),
        buttons: [
          {
            label: 'Jugar otra vez',
            onClick: () => {
              world = createWorld({ bots: 10, orbs: 500, seed: Date.now() >>> 0 });
              targetAngle = 0;
              deadTimer = 0;
              killedBy = null;
              particles.clear();
              paused = false;
            },
          },
          { label: 'Volver al menú', onClick: exit },
        ],
      });
    };

    const handleEvents = () => {
      const p = player();
      const vw = view.width / zoom, vh = view.height / zoom;
      const near = (x, y) => Math.abs(x - cam.x) < vw && Math.abs(y - cam.y) < vh;
      for (const e of world.events) {
        if (e.type === 'eat') {
          if (e.snakeId === p.id) {
            sfx('eat', 0.05);
            particles.burst(e.x, e.y, { count: 4, color: e.color, speed: 90, life: 0.35, size: 2.5 });
          }
        } else if (e.type === 'death') {
          if (near(e.x, e.y)) {
            particles.burst(e.x, e.y, { count: 40, color: e.color, speed: 320, life: 0.9, size: 4 });
            particles.burst(e.x, e.y, { count: 16, color: '#ffffff', speed: 200, life: 0.5, size: 3 });
          }
          if (e.snakeId === p.id) {
            const killer = world.snakes.find((s) => s.id === e.killerId);
            killedBy = killer ? killer.name : null;
            shake.add(18);
            sfx('die');
            vibrate([80, 40, 160]);
          } else if (e.killerId === p.id) {
            toasts.show(`¡Has eliminado a ${e.name}!`, '#ffcf3f');
            shake.add(6);
            sfx('kill');
            vibrate(40);
          } else if (near(e.x, e.y)) {
            shake.add(3);
            sfx('explode', 0.3);
          }
        }
      }
    };

    const update = (dt) => {
      t += dt;
      const p = player();
      const left = input.isKey('ArrowLeft') || input.isKey('KeyA');
      const right = input.isKey('ArrowRight') || input.isKey('KeyD');
      if (left || right) {
        targetAngle = p.angle + (right - left) * 1.2;
        input.pointer.moved = false;
      } else if (input.pointer.moved || input.pointer.down) {
        const dx = input.pointer.x - view.width / 2, dy = input.pointer.y - view.height / 2;
        if (dx * dx + dy * dy > 64) targetAngle = Math.atan2(dy, dx);
      }
      const boost =
        input.isKey('Space') || input.isKey('ArrowUp') || input.altDown ||
        (input.pointer.type === 'mouse' && input.pointer.down);

      if (!paused || !p.alive) {
        stepWorld(world, dt, { angle: targetAngle, boost });
        handleEvents();
      }

      if (p.alive) {
        cam.x = p.segments[0].x;
        cam.y = p.segments[0].y;
        if (p.boosting) {
          boostSound -= dt;
          if (boostSound <= 0) { sfx('boost'); boostSound = 0.14; }
          const tail = p.segments[p.segments.length - 1];
          if (Math.random() < 0.5) particles.burst(tail.x, tail.y, { count: 1, color: p.color, speed: 40, life: 0.4, size: 3 });
        }
      } else if (!paused) {
        deadTimer += dt;
        if (deadTimer > 1.2) gameOver();
      }

      particles.update(dt);
      shake.update(dt);
      toasts.update(dt);

      const r = bodyRadius(p.length);
      const base = clamp(Math.min(view.width, view.height) / 600, 0.62, 1.3);
      const targetZoom = base * clamp(1.15 - (r - 7) / 45, 0.75, 1.15);
      zoom += (targetZoom - zoom) * Math.min(1, dt * 2);

      const { rank, sorted } = rankOf(world);
      hud.set(`📏 ${playerScore(world)} · Puesto ${rank}/${sorted.length}`);
    };

    const render = () => {
      const { ctx, width, height } = view;
      ctx.fillStyle = '#0b0a1d';
      ctx.fillRect(0, 0, width, height);

      const sh = shake.offset();
      ctx.save();
      ctx.translate(width / 2 + sh.x, height / 2 + sh.y);
      ctx.scale(zoom, zoom);
      ctx.translate(-cam.x, -cam.y);
      const halfW = width / 2 / zoom, halfH = height / 2 / zoom;
      const vx0 = cam.x - halfW, vx1 = cam.x + halfW, vy0 = cam.y - halfH, vy1 = cam.y + halfH;
      const visible = (x, y, m) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;

      // Suelo de hexágonos, viñeta y muro de energía
      drawArena(ctx, world, t, vx0, vx1, vy0, vy1);

      // Orbes
      for (const o of world.orbs) {
        if (!visible(o.x, o.y, 30)) continue;
        const pulse = 1 + Math.sin(t * 5 + o.x * 0.05 + o.y * 0.03) * 0.15;
        const size = o.r * 4.2 * pulse;
        ctx.drawImage(orbSprite(o.color), o.x - size / 2, o.y - size / 2, size, size);
      }

      // Serpientes (la del jugador encima)
      const p = player();
      const order = world.snakes.filter((s) => s.alive).sort((a, b) => (a.id === world.playerId) - (b.id === world.playerId));
      for (const s of order) {
        const r = bodyRadius(s.length);
        let inView = false;
        for (let i = 0; i < s.segments.length; i += 4) {
          if (visible(s.segments[i].x, s.segments[i].y, r * 2)) { inView = true; break; }
        }
        if (!inView) continue;
        drawSnake(ctx, s, s.id === p.id ? targetAngle : s.angle, t);
        if (s.isBot) {
          const h = s.segments[0];
          ctx.fillStyle = 'rgba(244,241,255,0.75)';
          ctx.font = `700 ${Math.round(13 / zoom)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(s.name, h.x, h.y - r * 1.1 - 10 / zoom);
        }
      }
      particles.draw(ctx);
      ctx.restore();

      // Ranking (top 5 + tu puesto si no estás)
      const { sorted, rank } = rankOf(world);
      const rows = sorted.slice(0, 5).map((s, i) => [i + 1, s]);
      if (rank > 5) rows.push([rank, p]);
      ctx.textAlign = 'right';
      ctx.font = '600 13px system-ui, sans-serif';
      rows.forEach(([n, s], i) => {
        const y = 74 + i * 18;
        ctx.fillStyle = s.id === world.playerId ? '#ffcf3f' : 'rgba(244,241,255,0.75)';
        const label = `${n}. ${s.name} — ${Math.floor(s.length)}`;
        ctx.fillText(label, width - 14, y);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(width - 22 - ctx.measureText(label).width, y - 4, 4, 0, Math.PI * 2);
        ctx.fill();
      });

      // Minimapa
      const mr = Math.min(56, Math.min(width, height) * 0.12);
      const mx = width - mr - 14, my = height - mr - 14;
      ctx.fillStyle = 'rgba(20,18,43,0.75)';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,92,122,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (const s of world.snakes) {
        if (!s.alive) continue;
        const h = s.segments[0];
        const isP = s.id === world.playerId;
        ctx.fillStyle = isP ? '#ffcf3f' : 'rgba(244,241,255,0.45)';
        ctx.beginPath();
        ctx.arc(mx + (h.x / world.radius) * mr, my + (h.y / world.radius) * mr, isP ? 3.5 : 1.5 + Math.min(3, bodyRadius(s.length) / 8), 0, Math.PI * 2);
        ctx.fill();
      }

      toasts.draw(ctx, width / 2, height * 0.22, width < 500 ? 17 : 22);

      if (t < 6) {
        ctx.globalAlpha = Math.min(1, 6 - t);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f4f1ff';
        ctx.font = `600 ${width < 500 ? 14 : 16}px system-ui, sans-serif`;
        const lines = input.pointer.type === 'mouse'
          ? ['Mueve el ratón para guiar a tu serpiente', 'Mantén pulsado el botón (o espacio): turbo']
          : ['Arrastra el dedo para guiar', 'Segundo dedo en pantalla: turbo'];
        lines.forEach((l, i) => ctx.fillText(l, width / 2, height * 0.32 + i * 22));
        ctx.globalAlpha = 1;
      }
    };

    const stop = startLoop(update, render);
    return () => {
      stop();
      input.destroy();
      hud.destroy();
      view.destroy();
    };
  },
};
