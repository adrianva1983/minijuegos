import { createWorld, stepWorld, playerScore, bodyRadius } from './logic.js';
import { createCanvas } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { clamp } from '../../core/math.js';

const GRID = 64;

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function rankOf(world) {
  const sorted = world.snakes.filter((s) => s.alive || s.id === world.playerId).sort((a, b) => b.length - a.length);
  return { sorted, rank: sorted.findIndex((s) => s.id === world.playerId) + 1 };
}

export default {
  id: 'snake',
  title: 'Serpiente en la arena',
  description: 'Come puntos de luz para crecer y haz que las demás serpientes choquen contra ti.',
  emoji: '🐍',
  start(root, { exit }) {
    const view = createCanvas(root);
    const input = createInput(root);
    const hud = createHud(root);
    let world = createWorld({ bots: 10, orbs: 500, seed: Date.now() >>> 0 });
    let targetAngle = 0;
    let paused = false;
    let deadTimer = 0;
    let zoom = 1;
    let t = 0;
    let cam = { x: 0, y: 0 };

    const player = () => world.snakes[world.playerId];

    const gameOver = () => {
      paused = true;
      const len = playerScore(world);
      const record = saveBest('snake', len);
      showOverlay(root, {
        title: '¡Te han cortado el paso!',
        text: `Longitud: ${len}` + (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('snake')}`),
        buttons: [
          {
            label: 'Jugar otra vez',
            onClick: () => {
              world = createWorld({ bots: 10, orbs: 500, seed: Date.now() >>> 0 });
              targetAngle = 0;
              deadTimer = 0;
              paused = false;
            },
          },
          { label: 'Volver al menú', onClick: exit },
        ],
      });
    };

    const update = (dt) => {
      t += dt;
      const p = player();
      // Dirección: hacia el puntero (relativo al centro de pantalla) o con flechas.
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

      if (!paused || !p.alive) stepWorld(world, dt, { angle: targetAngle, boost });

      if (p.alive) {
        cam.x = p.segments[0].x;
        cam.y = p.segments[0].y;
      } else if (!paused) {
        deadTimer += dt;
        if (deadTimer > 1) gameOver();
      }

      const base = clamp(Math.min(view.width, view.height) / 650, 0.55, 1.3);
      const target = base * clamp(1.15 - Math.min(p.length, 900) / 1300, 0.45, 1.15);
      zoom += (target - zoom) * Math.min(1, dt * 2);

      const { rank, sorted } = rankOf(world);
      hud.set(`Longitud ${playerScore(world)} · Puesto ${rank}/${sorted.length}`);
    };

    const render = () => {
      const { ctx, width, height } = view;
      ctx.fillStyle = '#0f0d24';
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-cam.x, -cam.y);
      const halfW = width / 2 / zoom, halfH = height / 2 / zoom;
      const vx0 = cam.x - halfW, vx1 = cam.x + halfW, vy0 = cam.y - halfH, vy1 = cam.y + halfH;
      const visible = (x, y, m) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;

      // Suelo de la arena
      ctx.fillStyle = '#17143a';
      ctx.beginPath();
      ctx.arc(0, 0, world.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(177,140,255,0.08)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = Math.floor(vx0 / GRID) * GRID; x < vx1; x += GRID) { ctx.moveTo(x, vy0); ctx.lineTo(x, vy1); }
      for (let y = Math.floor(vy0 / GRID) * GRID; y < vy1; y += GRID) { ctx.moveTo(vx0, y); ctx.lineTo(vx1, y); }
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = '#ff5c7a';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(0, 0, world.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Orbes
      for (const o of world.orbs) {
        if (!visible(o.x, o.y, 20)) continue;
        const pulse = 1 + Math.sin(t * 4 + o.x * 0.01) * 0.15;
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = o.color;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r * 2.2 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Serpientes (la del jugador encima)
      const order = world.snakes.filter((s) => s.alive).sort((a, b) => (a.id === world.playerId) - (b.id === world.playerId));
      for (const s of order) {
        const r = bodyRadius(s.length);
        const segs = s.segments;
        const dark = shade(s.color, -50);
        for (let i = segs.length - 1; i >= 0; i--) {
          const g = segs[i];
          if (!visible(g.x, g.y, r)) continue;
          ctx.fillStyle = Math.floor(i / 3) % 2 ? dark : s.color;
          ctx.beginPath();
          ctx.arc(g.x, g.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        const h = segs[0];
        if (s.boosting) {
          ctx.globalAlpha = 0.35;
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(h.x, h.y, r + 5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        // Ojos
        const ex = Math.cos(s.angle), ey = Math.sin(s.angle);
        for (const side of [-1, 1]) {
          const ox = h.x + ex * r * 0.35 - ey * r * 0.45 * side;
          const oy = h.y + ey * r * 0.35 + ex * r * 0.45 * side;
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(ox, oy, r * 0.32, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#14122b';
          ctx.beginPath();
          ctx.arc(ox + ex * r * 0.12, oy + ey * r * 0.12, r * 0.16, 0, Math.PI * 2);
          ctx.fill();
        }
        if (s.isBot && visible(h.x, h.y, 60)) {
          ctx.fillStyle = 'rgba(244,241,255,0.7)';
          ctx.font = `600 ${Math.round(13 / zoom)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(s.name, h.x, h.y - r - 10 / zoom);
        }
      }
      ctx.restore();

      // Ranking
      const { sorted } = rankOf(world);
      const top = 60;
      ctx.textAlign = 'right';
      ctx.font = '600 13px system-ui, sans-serif';
      sorted.slice(0, 5).forEach((s, i) => {
        ctx.fillStyle = s.id === world.playerId ? '#ffcf3f' : 'rgba(244,241,255,0.75)';
        ctx.fillText(`${i + 1}. ${s.name} — ${Math.floor(s.length)}`, width - 14, top + 14 + i * 18);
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
        ctx.arc(mx + (h.x / world.radius) * mr, my + (h.y / world.radius) * mr, isP ? 3.5 : 2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (t < 6) {
        ctx.globalAlpha = Math.min(1, 6 - t);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f4f1ff';
        ctx.font = `600 ${width < 500 ? 14 : 16}px system-ui, sans-serif`;
        const lines = input.pointer.type === 'mouse'
          ? ['Mueve el ratón para guiar a tu serpiente', 'Mantén pulsado el botón (o espacio): turbo']
          : ['Arrastra el dedo para guiar', 'Segundo dedo en pantalla: turbo'];
        lines.forEach((l, i) => ctx.fillText(l, width / 2, height * 0.28 + i * 22));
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
