// «Cesta Loca»: cae fruta del cielo y la recoges con la cesta. Las bombas restan una vida,
// y cada fruta que se cae al suelo también. Cuanto más aguantas, más rápido cae todo.
// Sin dibujo: solo reglas, para poder probarlas.
import { makeRng, clamp } from '../../core/math.js';

export const W = 400;
export const H = 640;
export const BASKET_Y = 555; // altura del borde de la cesta
export const BASKET_W = 84;
export const LIVES = 3;
export const MAX_LIVES = 5;
export const FRUITS = ['🍎', '🍌', '🍇', '🍓', '🍊', '🍐', '🍑', '🥝'];
export const ITEM_R = 18;
export const BASKET_SPEED = 900; // px/s con el teclado

/** Ritmo según los segundos jugados: cada cuánto cae algo, a qué velocidad y cuántas bombas. */
export function pace(time) {
  const k = clamp(time / 120, 0, 1); // a los 2 minutos, ritmo máximo
  return {
    every: 1.05 - k * 0.65, // s entre caída y caída
    speed: 170 + k * 260, // px/s
    bomb: 0.12 + k * 0.18, // probabilidad de bomba
  };
}

export function createGame(seed = 1) {
  return {
    rng: makeRng(seed),
    time: 0,
    spawnIn: 0.6,
    basket: { x: W / 2, vx: 0 },
    items: [],
    lives: LIVES,
    score: 0,
    combo: 0,
    best: 0, // mejor racha
    caught: 0,
    alive: true,
    events: [],
  };
}

/** Puntos de una fruta con la racha actual: 10, y +10 por cada 5 seguidas. */
export const fruitPoints = (combo) => 10 * (1 + Math.floor(combo / 5));

function spawn(g) {
  const p = pace(g.time);
  const r = g.rng();
  let kind = 'fruit';
  if (r < p.bomb) kind = 'bomb';
  else if (r < p.bomb + 0.04) kind = 'star';
  else if (r < p.bomb + 0.055 && g.lives < MAX_LIVES) kind = 'heart';
  g.items.push({
    kind,
    emoji: kind === 'fruit' ? FRUITS[Math.floor(g.rng() * FRUITS.length)] : kind === 'bomb' ? '💣' : kind === 'star' ? '⭐' : '❤️',
    x: ITEM_R + g.rng() * (W - ITEM_R * 2),
    y: -ITEM_R,
    vy: p.speed * (0.85 + g.rng() * 0.3),
    spin: (g.rng() - 0.5) * 4,
    r: ITEM_R,
  });
}

/** ¿El objeto entra en la cesta? (por arriba, dentro de su anchura) */
const inBasket = (g, it, prevY) =>
  prevY + it.r <= BASKET_Y + 4 && it.y + it.r >= BASKET_Y && Math.abs(it.x - g.basket.x) < BASKET_W / 2 + it.r * 0.5;

function lose(g, why, x) {
  g.lives--;
  g.combo = 0;
  g.events.push({ type: why, x, y: why === 'miss' ? H - 10 : BASKET_Y });
  if (g.lives <= 0) {
    g.alive = false;
    g.events.push({ type: 'over' });
  }
}

/**
 * Avanza la partida dt segundos. ctl: { targetX } (dedo o ratón: la cesta va hacia ahí)
 * o { dir } (-1, 0, 1: flechas). Deja los sucesos de este paso en g.events.
 */
export function step(g, dt, ctl = {}) {
  g.events = [];
  if (!g.alive) return;
  g.time += dt;
  const b = g.basket;
  const half = BASKET_W / 2;
  const prevX = b.x;
  if (Number.isFinite(ctl.targetX)) b.x += clamp(ctl.targetX - b.x, -BASKET_SPEED * 1.6 * dt, BASKET_SPEED * 1.6 * dt);
  else if (ctl.dir) b.x += ctl.dir * BASKET_SPEED * dt;
  b.x = clamp(b.x, half, W - half);
  b.vx = dt > 0 ? (b.x - prevX) / dt : 0;

  g.spawnIn -= dt;
  if (g.spawnIn <= 0) {
    spawn(g);
    g.spawnIn += pace(g.time).every;
  }

  for (const it of g.items) {
    const prevY = it.y;
    it.y += it.vy * dt;
    if (it.done) continue;
    if (inBasket(g, it, prevY)) {
      it.done = true;
      if (it.kind === 'bomb') lose(g, 'bomb', it.x);
      else if (it.kind === 'heart') {
        g.lives = Math.min(MAX_LIVES, g.lives + 1);
        g.events.push({ type: 'heart', x: it.x, y: BASKET_Y });
      } else {
        g.combo++;
        g.best = Math.max(g.best, g.combo);
        g.caught++;
        const pts = it.kind === 'star' ? 50 : fruitPoints(g.combo);
        g.score += pts;
        g.events.push({ type: it.kind === 'star' ? 'star' : 'catch', x: it.x, y: BASKET_Y, pts, combo: g.combo });
      }
    } else if (it.y - it.r > H) {
      it.done = true;
      if (it.kind === 'fruit') lose(g, 'miss', it.x); // la fruta perdida cuesta una vida; lo demás, no
    }
    if (!g.alive) break;
  }
  g.items = g.items.filter((it) => !it.done);
}
