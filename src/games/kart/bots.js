// Pilotos rivales: siguen la línea central con su propio carril, frenan antes de las curvas,
// esquivan manchas de aceite y usan sus objetos al rato de cogerlos.
import { clamp, angleDiff } from '../../core/math.js';
import { MAX_SPEED } from './logic.js';

export function botInput(race, k) {
  const t = race.track;
  const N = t.n;
  const hw = t.halfWidth;

  // Carril propio que ondula un poco, y apartarse de manchas de aceite cercanas por delante.
  let lane = k.lane * hw * 0.55 + Math.sin(race.time * 0.4 + k.id * 1.7) * hw * 0.15;
  for (const o of race.oils) {
    const dx = o.x - k.x, dy = o.y - k.y;
    const ahead = dx * Math.cos(k.angle) + dy * Math.sin(k.angle);
    if (ahead > 0 && ahead < 220 && dx * dx + dy * dy < 240 * 240) {
      const p = t.pts[k.idx], d = t.dirs[k.idx];
      const oilLat = d.x * (o.y - p.y) - d.y * (o.x - p.x);
      lane = oilLat > 0 ? oilLat - hw * 0.7 : oilLat + hw * 0.7;
    }
  }
  lane = clamp(lane, -hw * 0.75, hw * 0.75);

  const look = 7 + Math.floor(k.speed * 0.05);
  const i = (k.idx + look) % N;
  const p = t.pts[i], d = t.dirs[i];
  const tx = p.x - d.y * lane, ty = p.y + d.x * lane;
  const steer = clamp(angleDiff(Math.atan2(ty - k.y, tx - k.x), k.angle) * 2.4, -1, 1);

  // Velocidad objetivo: su habilidad, menos en curvas cerradas; algo de «goma» respecto al jugador.
  let curve = 0;
  for (let s = 0; s < 32; s += 2) curve = Math.max(curve, Math.abs(t.curv[(k.idx + s) % N]));
  let target = MAX_SPEED * k.skill * (1 - clamp(curve * 55, 0, 0.45));
  const player = race.karts.find((q) => q.isPlayer);
  if (player && !k.isPlayer) {
    const gap = player.progress - k.progress; // > 0: el jugador va por delante
    if (gap > N * 0.12) target *= 1.06;
    else if (gap < -N * 0.18) target *= 0.94;
  }
  const throttle = k.speed < target ? 1 : k.speed > target + 35 ? -1 : 0;

  // Objetos: los usa entre 1 y 4 s después de cogerlos.
  if (!k.item) k.itemAt = null;
  else if (k.itemAt === null) k.itemAt = race.time + 1 + race.rng() * 3;
  const useItem = !!k.item && race.time >= k.itemAt;

  return { steer, throttle, useItem };
}
