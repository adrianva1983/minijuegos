// Piezas comunes de Parejas (modo Clásico y modo Mundos): confeti y tamaño de las cartas.
import { createParticles } from '../../core/fx.js';
import { startLoop } from '../../core/loop.js';

const CONFETTI = ['#ffcf3f', '#4be3c1', '#ff5c7a', '#b18cff', '#5cb8ff', '#ffffff'];

/** Lanza confeti sobre la pantalla durante unos segundos. Devuelve una función para pararlo. */
export function confetti(root) {
  const c = document.createElement('canvas');
  c.className = 'confetti';
  root.appendChild(c);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = root.clientWidth, h = root.clientHeight;
  c.width = w * dpr;
  c.height = h * dpr;
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const p = createParticles();
  for (const color of CONFETTI) {
    p.burst(w * 0.25, h * 0.75, { count: 14, color, speed: 900, life: 2.4, size: 5, gravity: 900, drag: 1.2, angle: -Math.PI * 0.38, spread: 0.9 });
    p.burst(w * 0.75, h * 0.75, { count: 14, color, speed: 900, life: 2.4, size: 5, gravity: 900, drag: 1.2, angle: -Math.PI * 0.62, spread: 0.9 });
  }
  let left = 2.6;
  const stop = startLoop((dt) => { p.update(dt); left -= dt; if (left <= 0) end(); }, () => { ctx.clearRect(0, 0, w, h); p.draw(ctx); });
  function end() { stop(); c.remove(); }
  return end;
}

/** Elige el número de columnas que deja las cartas cuadradas más grandes en w×h. */
export function bestGrid(n, w, h, gap) {
  let best = { cols: n, size: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const size = Math.min((w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows);
    if (size > best.size) best = { cols, size };
  }
  return best;
}

/** Coloca las cartas en la cuadrícula al tamaño que quepa (máx. 150 px). */
export function layoutGrid(wrap, grid, cardEls) {
  // Medimos el hueco interior: los temas de mundo le ponen relleno a la mesa
  const cs = getComputedStyle(wrap);
  const w = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = wrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const gap = w < 500 ? 8 : 12;
  const { cols, size } = bestGrid(cardEls.length, w, h, gap);
  const s = Math.floor(Math.min(size, 150));
  grid.style.gridTemplateColumns = `repeat(${cols}, ${s}px)`;
  grid.style.gap = gap + 'px';
  grid.style.fontSize = Math.floor(s * 0.5) + 'px';
  for (const el of cardEls) el.style.width = el.style.height = s + 'px';
}
