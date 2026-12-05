// Pilotos rivales: siguen la línea central con su propio carril, frenan antes de las curvas,
// esquivan aceite, obstáculos y barro, y usan sus objetos al rato de cogerlos.
import { clamp, angleDiff } from '../../core/math.js';
import { MAX_SPEED, KART_R, DIFFICULTIES, sameLevel } from './logic.js';

export function botInput(race, k) {
  const t = race.track;
  const level = race.difficulty ?? DIFFICULTIES.normal;
  const N = t.n;
  const hw = t.halfWidth;

  // Carril propio que ondula un poco, y apartarse de lo que haya por delante (aceite, obstáculos, barro).
  let lane = k.lane * hw * 0.55 + Math.sin(race.time * 0.4 + k.id * 1.7) * hw * 0.15;
  // Del obstáculo más cercano que esté en su trayectoria, pasa por el lado que menos le obliga a moverse
  // y mira más cerca para llegar a tiempo a ese carril.
  let closest = Infinity, lookCap = Infinity;
  const p0 = t.pts[k.idx], d0 = t.dirs[k.idx];
  const avoid = (o, r) => {
    if (t.layers && o.z !== undefined && !sameLevel(o, k)) return; // está en otro nivel (puente)
    const dx = o.x - k.x, dy = o.y - k.y;
    const ahead = dx * Math.cos(k.angle) + dy * Math.sin(k.angle);
    if (ahead < -5 || ahead > 260 || ahead >= closest || dx * dx + dy * dy > 280 * 280) return;
    const lat = d0.x * (o.y - p0.y) - d0.y * (o.x - p0.x);
    const clear = r + KART_R + 12;
    if (Math.abs(lat - lane) >= clear && Math.abs(lat - k.lateral) >= clear) return;
    closest = ahead;
    let side = k.lateral >= lat ? 1 : -1;
    if (Math.abs(lat + side * clear) > hw * 0.9) side = -side;
    lane = lat + side * clear;
    lookCap = Math.max(3, Math.floor(ahead / t.spacing));
  };
  for (const o of race.oils) avoid(o, 10);
  for (const h of race.hazards ?? []) avoid(h, h.r);
  // En Difícil van a por las placas de turbo que tengan delante (si no están esquivando algo).
  if (level.seekPads && closest === Infinity) {
    for (const pad of race.pads) {
      const di = (pad.idx - k.idx + N) % N;
      if (di >= 3 && di <= 26) {
        lane = pad.lat;
        lookCap = Math.max(3, di - 1);
        break;
      }
    }
  }
  lane = clamp(lane, -hw * 0.9, hw * 0.9);

  const look = Math.min(7 + Math.floor(k.speed * 0.05), lookCap);
  const i = (k.idx + look) % N;
  const p = t.pts[i], d = t.dirs[i];
  const tx = p.x - d.y * lane, ty = p.y + d.x * lane;
  const steer = clamp(angleDiff(Math.atan2(ty - k.y, tx - k.x), k.angle) * 2.4, -1, 1);

  // Velocidad objetivo: su habilidad, menos en curvas cerradas; algo de «goma» respecto al jugador.
  let curve = 0;
  for (let s = 0; s < 32; s += 2) curve = Math.max(curve, Math.abs(t.curv[(k.idx + s) % N]));
  let target = MAX_SPEED * k.skill * (1 - clamp(curve * 55, 0, level.corner ?? 0.45));
  const player = race.karts.find((q) => q.isPlayer);
  if (player && !k.isPlayer) {
    const gap = player.progress - k.progress; // > 0: el jugador va por delante
    if (gap > N * 0.12) target *= level.catchUp;
    else if (gap < -N * 0.18) target *= level.slowLead;
  }
  const throttle = k.speed < target ? 1 : k.speed > target + 35 ? -1 : 0;

  // Objetos: los usa al rato de cogerlos (antes cuanto más difícil).
  const [wait0, wait1] = level.itemDelay;
  if (!k.item) k.itemAt = null;
  else if (k.itemAt === null) k.itemAt = race.time + wait0 + race.rng() * (wait1 - wait0);
  const useItem = !!k.item && race.time >= k.itemAt;

  return { steer, throttle, useItem };
}
