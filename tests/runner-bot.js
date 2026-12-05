// Bots para medir la dificultad de las etapas del Corredor (solo para los tests).
import { stepStage } from '../src/games/runner/stage-logic.js';
import { GROUND } from '../src/games/runner/logic.js';

const DT = 1 / 30;

/** Copia lo que cambia durante la partida (fosos, suelo y receta se comparten). */
function clone(s) {
  return {
    ...s,
    player: { ...s.player },
    enemies: s.enemies.map((e) => ({ ...e })),
    solids: s.solids.map((b) => ({ ...b })),
    coins: s.coins.map((c) => ({ ...c })),
    stats: { ...s.stats },
    events: [],
  };
}

const damage = (s) => s.hearts * 2 + (s.shield ? 1 : 0);

const STEP = 2; // ticks entre decisiones
const DEPTH = 22; // decisiones por delante (~1,5 s)
const BUDGET = 3000; // nodos como mucho por decisión

/**
 * Busca en profundidad una secuencia de «salto / no salto» sin daño para el próximo segundo y medio.
 * Devuelve la primera decisión de la mejor secuencia (la que aguanta más si ninguna es perfecta).
 */
function decide(s) {
  const start = damage(s);
  let nodes = 0;
  let best = { depth: -1, first: false };
  const dfs = (st, depth, first) => {
    if (depth > best.depth) best = { depth, first };
    if (depth === DEPTH || st.status === 'won') return true;
    if (++nodes > BUDGET) return false;
    for (const jump of st.player.jumps < 2 ? [false, true] : [false]) {
      const c = clone(st);
      let ok = true;
      for (let k = 0; k < STEP; k++) {
        stepStage(c, DT, jump && k === 0);
        if (c.status === 'won') break;
        if (c.status !== 'run' || damage(c) < start) { ok = false; break; }
      }
      if (ok && dfs(c, depth + 1, depth === 0 ? jump : first)) {
        if (depth === 0) best = { depth: DEPTH, first: jump };
        return true;
      }
    }
    return false;
  };
  dfs(s, 0, false);
  return best.first;
}

/** Jugador experto: antes de cada decisión busca una forma de seguir sin recibir daño. */
export function expertRun(s, maxTicks = 30 * 120) {
  for (let t = 0; t < maxTicks && s.status === 'run'; t += STEP) {
    const jump = decide(s);
    for (let k = 0; k < STEP && s.status === 'run'; k++) stepStage(s, DT, jump && k === 0);
  }
  return s;
}

/**
 * Jugador novato: corre y salta una sola vez cuando tiene un peligro del suelo justo delante
 * (foso, pinchos, caja en el suelo, robot rodante o dron bajo). Nunca usa el doble salto.
 */
export function naiveRun(s, maxTicks = 30 * 120) {
  for (let t = 0; t < maxTicks && s.status === 'run'; t++) {
    const p = s.player;
    const ahead = (x, w = 0) => x + w > p.x + p.w && x < p.x + p.w + s.speed * 0.08 + 10;
    const danger =
      s.pits.some((q) => ahead(q.x, q.w)) ||
      s.enemies.some((e) => e.alive && e.y + e.h > GROUND - p.h && ahead(e.x, e.w)) ||
      s.solids.some((b) => b.alive && b.y + b.h >= GROUND && ahead(b.x, b.w));
    stepStage(s, DT, danger && p.jumps === 0);
  }
  return s;
}
