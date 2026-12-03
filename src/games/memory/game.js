import { createBoard, flip, hideMisses, isComplete, levelPairs, scoreFor } from './logic.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';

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

    const onCard = (i) => {
      const result = flip(board, i);
      if (result === 'ignored') return;
      sync();
      if (result === 'miss') {
        hideTimer = setTimeout(() => {
          hideMisses(board);
          sync();
        }, 700);
      } else if (result === 'match' && isComplete(board)) {
        const pairs = board.cards.length / 2;
        const gained = scoreFor(pairs, board.moves, seconds());
        total += gained;
        const record = saveBest('memory', total);
        clearInterval(tick);
        setTimeout(() => {
          showOverlay(root, {
            title: '¡Nivel superado!',
            text: `+${gained} puntos en ${board.moves} jugadas\nTotal: ${total}` +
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
      clearTimeout(hideTimer);
      clearInterval(tick);
      ro.disconnect();
      wrap.remove();
      hud.destroy();
    };
  },
};
