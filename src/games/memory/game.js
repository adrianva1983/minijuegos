import { createBoard, flip, hideMisses, isComplete, levelPairs, scoreFor, starsFor } from './logic.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { sfx, vibrate } from '../../core/audio.js';
import { confetti, layoutGrid } from './shared.js';
import { startWorlds, worldsStars, WORLDS_TOTAL } from './levels-ui.js';

export default {
  id: 'memory',
  title: 'Parejas',
  description: 'Da la vuelta a las cartas y encuentra todas las parejas. Mundos con rivales o Clásico.',
  emoji: '🃏',
  start(root, { exit }) {
    let cleanup = null;
    let closeMenu = null;
    const params = new URLSearchParams(location.search);
    const debugLevel = params.has('debug') ? Number(params.get('level')) : 0;

    const showMenu = () => {
      cleanup?.();
      cleanup = null;
      closeMenu = showOverlay(root, {
        title: '🃏 Parejas',
        text: `Mundos: ${worldsStars()}/${WORLDS_TOTAL} ★
Clásico: récord ${getBest('memory')}`,
        buttons: [
          { label: '🗺️ Mundos', onClick: () => { cleanup = startWorlds(root, { exit, onMenu: showMenu }); } },
          { label: '🃏 Clásico', onClick: () => { cleanup = startClassic(root, { exit }); } },
          { label: 'Volver al menú', onClick: exit },
        ],
      });
    };
    if (debugLevel >= 1) cleanup = startWorlds(root, { exit, onMenu: showMenu, level: debugLevel - 1 });
    else showMenu();

    return () => {
      closeMenu?.();
      cleanup?.();
    };
  },
};

/** Modo Clásico: el juego de siempre, nivel tras nivel, y su total va al ranking. */
function startClassic(root, { exit }) {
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
    if (board) layoutGrid(wrap, grid, cardEls);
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
}
