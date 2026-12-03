import { createBoard, flip, hideMisses, isComplete, levelPairs, scoreFor, starsFor } from './logic.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { sfx, vibrate } from '../../core/audio.js';
import { createParticles } from '../../core/fx.js';
import { startLoop } from '../../core/loop.js';

const CONFETTI = ['#ffcf3f', '#4be3c1', '#ff5c7a', '#b18cff', '#5cb8ff', '#ffffff'];

/** Lanza confeti sobre la pantalla durante unos segundos. Devuelve una función para pararlo. */
function confetti(root) {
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

/** Picks the column count that makes the biggest square cards fit in w×h. */
function bestGrid(n, w, h, gap) {
  let best = { cols: n, size: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const size = Math.min((w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows);
    if (size > best.size) best = { cols, size };
  }
  return best;
}

export default {
  id: 'memory',
  title: 'Parejas',
  description: 'Da la vuelta a las cartas y encuentra todas las parejas. Cada nivel tiene más cartas.',
  emoji: '🃏',
  start(root, { exit }) {
    const hud = createHud(root);
    const wrap = document.createElement('div');
    wrap.className = 'memory-wrap';
    const grid = document.createElement('div');
    grid.className = 'memory-grid';
    wrap.appendChild(grid);
    root.appendChild(wrap);

    let level = 1;
    let total = 0;
    let board, startTime, hideTimer = 0, tick = 0;
    let cardEls = [];
    let stopConfetti = null;

    const layout = () => {
      if (!board) return;
      const r = wrap.getBoundingClientRect();
      const gap = r.width < 500 ? 8 : 12;
      const { cols, size } = bestGrid(board.cards.length, r.width, r.height, gap);
      const s = Math.floor(Math.min(size, 150));
      grid.style.gridTemplateColumns = `repeat(${cols}, ${s}px)`;
      grid.style.gap = gap + 'px';
      grid.style.fontSize = Math.floor(s * 0.5) + 'px';
      for (const el of cardEls) {
        el.style.width = el.style.height = s + 'px';
      }
    };
    const ro = new ResizeObserver(layout);
    ro.observe(wrap);

    const seconds = () => (performance.now() - startTime) / 1000;
    const updateHud = () =>
      hud.set(`Nivel ${level} · ${total} pts · ${board.moves} jugadas · ${Math.floor(seconds())} s`);

    const sync = () => {
      board.cards.forEach((c, i) => {
        const el = cardEls[i];
        el.classList.toggle('up', c.faceUp || c.matched);
        el.classList.toggle('matched', c.matched);
        el.setAttribute('aria-label', c.faceUp || c.matched ? c.symbol : 'Carta boca abajo');
      });
      updateHud();
    };

    const animate = (indices, cls, ms) => {
      for (const k of indices) {
        const el = cardEls[k];
        el.classList.remove(cls);
        void el.offsetWidth; // reinicia la animación
        el.classList.add(cls);
        setTimeout(() => el.classList.remove(cls), ms);
      }
    };

    const showCombo = (text) => {
      const el = document.createElement('div');
      el.className = 'combo-pop';
      el.textContent = text;
      wrap.appendChild(el);
      setTimeout(() => el.remove(), 1100);
    };

    const onCard = (i) => {
      const prevFirst = board.first;
      const result = flip(board, i);
      if (result === 'ignored') return;
      sync();
      if (result === 'first') {
        sfx('flip');
      } else if (result === 'miss') {
        sfx('miss');
        vibrate(30);
        animate([prevFirst, i], 'shake', 450);
        hideTimer = setTimeout(() => {
          hideMisses(board);
          sync();
        }, 750);
      } else if (result === 'match') {
        sfx('match');
        animate([prevFirst, i], 'pop', 450);
        if (board.streak >= 2) showCombo(`¡Combo x${board.streak}! +${20 * (board.streak - 1)}`);
      }
      if (result === 'match' && isComplete(board)) {
        const pairs = board.cards.length / 2;
        const base = scoreFor(pairs, board.moves, seconds());
        const gained = base + board.bonus;
        const stars = starsFor(pairs, board.moves);
        total += gained;
        const record = saveBest('memory', total);
        clearInterval(tick);
        setTimeout(() => {
          sfx('win');
          stopConfetti = confetti(root);
          showOverlay(root, {
            title: '¡Nivel superado!',
            text: '★'.repeat(stars) + '☆'.repeat(3 - stars) + `\n+${base} puntos en ${board.moves} jugadas` + (board.bonus ? ` · +${board.bonus} por combos` : '') +
              `\nTotal: ${total}` +
              (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('memory')}`),
            buttons: [
              { label: 'Siguiente nivel', onClick: () => { level++; newLevel(); } },
              { label: 'Volver al menú', onClick: exit },
            ],
          });
        }, 450);
      }
    };

    const newLevel = () => {
      board = createBoard(levelPairs(level), (Date.now() ^ (level * 7919)) >>> 0);
      grid.replaceChildren();
      cardEls = board.cards.map((c, i) => {
        const el = document.createElement('button');
        el.className = 'memory-card';
        el.innerHTML = '<span class="face back"></span><span class="face front"></span>';
        el.querySelector('.front').textContent = c.symbol;
        el.addEventListener('click', () => onCard(i));
        grid.appendChild(el);
        return el;
      });
      startTime = performance.now();
      clearInterval(tick);
      tick = setInterval(updateHud, 500);
      layout();
      sync();
    };

    newLevel();

    return () => {
      stopConfetti?.();
      clearTimeout(hideTimer);
      clearInterval(tick);
      ro.disconnect();
      wrap.remove();
      hud.destroy();
    };
  },
};
