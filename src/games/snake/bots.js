import { bodyRadius } from './logic.js';

const ORB_SEARCH = 450;
const FLEE_RANGE = 260;

/** Decides where a computer-controlled snake goes. Always returns finite values. */
export function botInput(world, snake) {
  const h = snake.segments[0];
  const dirX = Math.cos(snake.angle), dirY = Math.sin(snake.angle);
  const r = bodyRadius(snake.length);
  const sight = 90 + r * 3;

  // 1) Lejos del borde.
  if (Math.hypot(h.x, h.y) > world.radius - 160 - r * 3) {
    return { angle: Math.atan2(-h.y, -h.x), boost: false };
  }

  // 2) Esquivar cuerpos que tenga delante.
  let threat = null;
  let best = sight * sight;
  for (const other of world.snakes) {
    if (other === snake || !other.alive) continue;
    const segs = other.segments;
    const step = segs.length > 60 ? 2 : 1;
    const rr = bodyRadius(other.length) + r;
    for (let i = 0; i < segs.length; i += step) {
      const dx = segs[i].x - h.x, dy = segs[i].y - h.y;
      const d2 = dx * dx + dy * dy - rr * rr;
      if (d2 >= best) continue;
      // Solo lo que queda por delante (cono de ~120°).
      if (dx * dirX + dy * dirY < 0.5 * Math.sqrt(Math.max(dx * dx + dy * dy, 1e-6))) continue;
      best = d2;
      threat = { dx, dy };
    }
  }
  if (threat) {
    const side = threat.dx * dirY - threat.dy * dirX; // >0: el obstáculo está a la derecha
    const turn = side > 0 ? 1.6 : -1.6;
    return { angle: snake.angle + turn, boost: snake.length > 40 && best < 900 };
  }

  // 3) Huir de cabezas mucho más grandes que estén cerca.
  for (const other of world.snakes) {
    if (other === snake || !other.alive || other.length < snake.length * 1.5) continue;
    const oh = other.segments[0];
    const dx = h.x - oh.x, dy = h.y - oh.y;
    if (dx * dx + dy * dy < FLEE_RANGE * FLEE_RANGE) {
      return { angle: Math.atan2(dy, dx), boost: snake.length > 60 && dx * dx + dy * dy < 120 * 120 };
    }
  }

  // 4) Ir a por el orbe más apetecible cercano (valor / distancia).
  let target = null;
  let bestScore = 0;
  const lim2 = ORB_SEARCH * ORB_SEARCH;
  for (const o of world.orbs) {
    const dx = o.x - h.x, dy = o.y - h.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > lim2) continue;
    const score = o.value / (Math.sqrt(d2) + 20);
    if (score > bestScore) {
      bestScore = score;
      target = o;
    }
  }
  if (target) {
    // Esprintar hacia un festín (orbes grandes de una serpiente muerta).
    const boost = snake.length > 80 && target.value >= 3 && bestScore > 0.02;
    return { angle: Math.atan2(target.y - h.y, target.x - h.x), boost };
  }

  // 5) Pasear con una curva suave.
  return { angle: snake.angle + Math.sin(world.time * 0.7 + snake.id) * 0.6, boost: false };
}
