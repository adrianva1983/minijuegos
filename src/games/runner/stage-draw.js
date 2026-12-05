// Dibujo de los elementos del modo Etapas (coordenadas del mundo; el ctx ya va trasladado a -camX).
import { GROUND } from './logic.js';
import { drawBlock, drawDrone, drawCoin } from './scene.js';

function drawPlatform(ctx, b) {
  ctx.fillStyle = '#2b2660';
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 5);
  ctx.fill();
  ctx.fillStyle = '#4be3c1';
  ctx.fillRect(b.x + 4, b.y, b.w - 8, 3);
  ctx.fillStyle = 'rgba(75, 227, 193, 0.25)';
  for (let x = b.x + 14; x < b.x + b.w - 10; x += 24) ctx.fillRect(x, b.y + 6, 10, 3);
}

const REWARD_ICON = { energy: '🔋', shield: '🛡️', magnet: '🧲', coins: '🪙' };

function drawCapsule(ctx, b, t) {
  const glow = b.used ? 0 : 0.5 + 0.5 * Math.sin(t * 4 + b.x * 0.01);
  ctx.fillStyle = b.used ? '#3a3560' : '#1d1a45';
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 8);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = b.used ? '#5c5690' : `rgba(255, 207, 63, ${0.6 + glow * 0.4})`;
  ctx.stroke();
  if (!b.used) {
    ctx.fillStyle = `rgba(75, 227, 193, ${0.25 + glow * 0.3})`;
    ctx.beginPath();
    ctx.arc(b.x + b.w / 2, b.y + b.h / 2, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000';
    ctx.fillText('⚡', b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
}

function drawRoller(ctx, e, t) {
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2 + 1;
  ctx.fillStyle = '#ff5c7a';
  ctx.beginPath();
  ctx.arc(cx, cy, e.h / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-t * 8);
  ctx.strokeStyle = '#14122b';
  ctx.lineWidth = 3;
  for (let k = 0; k < 3; k++) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(e.h / 2 - 2, 0);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#ffcf3f';
  ctx.fillRect(cx - 8, e.y - 2, 5, 4);
}

function drawSpikes(ctx, e, t) {
  const n = Math.max(2, Math.round(e.w / 12));
  const step = e.w / n;
  ctx.fillStyle = '#3a3560';
  ctx.fillRect(e.x, GROUND - 4, e.w, 4);
  ctx.fillStyle = Math.sin(t * 20) > 0 ? '#9be7ff' : '#4be3c1';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    ctx.moveTo(e.x + i * step, GROUND - 3);
    ctx.lineTo(e.x + i * step + step / 2, e.y);
    ctx.lineTo(e.x + (i + 1) * step, GROUND - 3);
  }
  ctx.fill();
}

function drawGoal(ctx, x, t) {
  const top = GROUND - 150;
  ctx.fillStyle = '#2b2660';
  ctx.fillRect(x - 6, top, 12, 150);
  ctx.fillRect(x + 94, top, 12, 150);
  ctx.strokeStyle = `rgba(255, 207, 63, ${0.7 + 0.3 * Math.sin(t * 5)})`;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(x + 50, top + 10, 56, Math.PI, 0);
  ctx.stroke();
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf3f';
  ctx.fillText('META', x + 50, top - 14);
}

/** Dibuja lo que se ve entre x0 y x1 (mundo). */
export function drawStageItems(ctx, s, t, x0, x1) {
  const visible = (o) => o.x + (o.w ?? 0) > x0 - 40 && o.x < x1 + 40;
  for (const b of s.solids) {
    if (!b.alive || !visible(b)) continue;
    if (b.kind === 'plat') drawPlatform(ctx, b);
    else if (b.kind === 'crate') drawBlock(ctx, b);
    else drawCapsule(ctx, b, t);
  }
  for (const c of s.coins) if (!c.taken && visible(c)) drawCoin(ctx, c, t);
  for (const e of s.enemies) {
    if (!e.alive || !visible(e)) continue;
    if (e.kind === 'drone') drawDrone(ctx, e, t);
    else if (e.kind === 'roller') drawRoller(ctx, e, t);
    else drawSpikes(ctx, e, t);
  }
  if (s.length > x0 - 120 && s.length < x1 + 120) drawGoal(ctx, s.length, t);
}

/** Aro del escudo alrededor del robot (coordenadas de pantalla del mundo). */
export function drawShieldRing(ctx, p, x, t) {
  ctx.strokeStyle = `rgba(155, 231, 255, ${0.55 + 0.25 * Math.sin(t * 6)})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x + p.w / 2, p.y + p.h / 2, p.w * 0.95, p.h * 0.75, 0, 0, Math.PI * 2);
  ctx.stroke();
}

export { REWARD_ICON };
