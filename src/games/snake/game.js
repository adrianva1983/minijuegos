import { createWorld, stepWorld, playerScore, bodyRadius } from './logic.js';
import { createCanvas } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { clamp } from '../../core/math.js';
import { createParticles, createShake, createToasts } from '../../core/fx.js';
import { sfx, vibrate } from '../../core/audio.js';

const GRID = 64;

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

// Sprites de orbe pre-dibujados (un brillo radial por color): mucho más rápido que gradientes por frame.
const orbSprites = new Map();
function orbSprite(color) {
  let c = orbSprites.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.18, color);
  grad.addColorStop(0.4, color + '88');
  grad.addColorStop(1, color + '00');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  orbSprites.set(color, c);
  return c;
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

function drawSnake(ctx, s, lookAngle, t) {
  const segs = s.segments;
  const r = bodyRadius(s.length);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Contorno (y brillo si va con turbo)
  tracePath(ctx, segs);
  if (s.boosting) {
    ctx.shadowColor = s.color;
    ctx.shadowBlur = 18 + Math.sin(t * 30) * 6;
  }
  ctx.strokeStyle = shade(s.color, -90);
  ctx.lineWidth = r * 2 + 3;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Cuerpo
  ctx.strokeStyle = s.color;
  ctx.lineWidth = r * 2;
  ctx.stroke();

  // Manchas a lo largo del lomo
  const spot = shade(s.color, -45);
  ctx.fillStyle = spot;
  for (let i = 4; i < segs.length - 1; i += 4) {
    ctx.beginPath();
    ctx.arc(segs[i].x, segs[i].y, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brillo superior (luz que viene de arriba a la izquierda)
  ctx.save();
  ctx.translate(-r * 0.22, -r * 0.3);
  tracePath(ctx, segs);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = r * 0.7;
  ctx.stroke();
  ctx.restore();

  // Cabeza
  const h = segs[0];
  const hr = r * 1.1;
  ctx.fillStyle = s.color;
  ctx.beginPath();
  ctx.arc(h.x, h.y, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shade(s.color, -90);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Ojos que miran hacia donde quiere ir
  const ex = Math.cos(s.angle), ey = Math.sin(s.angle);
  const lx = Math.cos(lookAngle), ly = Math.sin(lookAngle);
  for (const side of [-1, 1]) {
    const ox = h.x + ex * hr * 0.3 - ey * hr * 0.48 * side;
    const oy = h.y + ey * hr * 0.3 + ex * hr * 0.48 * side;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ox, oy, hr * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14122b';
    ctx.beginPath();
    ctx.arc(ox + lx * hr * 0.15, oy + ly * hr * 0.15, hr * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ox + lx * hr * 0.15 - hr * 0.06, oy + ly * hr * 0.15 - hr * 0.07, hr * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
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

      // Suelo de la arena con cuadrícula
      ctx.fillStyle = '#17143a';
      ctx.beginPath();
      ctx.arc(0, 0, world.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(177,140,255,0.07)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = Math.floor(vx0 / GRID) * GRID; x < vx1; x += GRID) { ctx.moveTo(x, vy0); ctx.lineTo(x, vy1); }
      for (let y = Math.floor(vy0 / GRID) * GRID; y < vy1; y += GRID) { ctx.moveTo(vx0, y); ctx.lineTo(vx1, y); }
      ctx.stroke();
      ctx.restore();
      // Borde que brilla
      ctx.shadowColor = '#ff5c7a';
      ctx.shadowBlur = 30;
      ctx.strokeStyle = '#ff5c7a';
      ctx.lineWidth = 8 + Math.sin(t * 3) * 2;
      ctx.beginPath();
      ctx.arc(0, 0, world.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;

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
