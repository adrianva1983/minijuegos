import { createPuzzle, slide, slideDir, isSolved, sizeFor, scoreFor, starsFor } from './logic.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { sfx, vibrate } from '../../core/audio.js';

const KEY_DIR = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' };

export default {
  id: 'slide',
  title: 'Desliza',
  description: 'Ordena las fichas numeradas deslizándolas hacia el hueco. Del 3×3 al 5×5.',
  emoji: '🔢',
  start(root, { exit }) {
    const hud = createHud(root);
    const wrap = document.createElement('div');
    wrap.className = 'slide-wrap';
    const board = document.createElement('div');
    board.className = 'slide-board';
    wrap.appendChild(board);
    root.appendChild(wrap);

    let level = 1, total = 0;
    let puzzle, tileEls = new Map(), startTime = 0, tick = 0, done = false, cell = 60;
    if (location.search.includes('debug')) window.__slidePuzzle = () => puzzle; // solo para pruebas

    const seconds = () => (performance.now() - startTime) / 1000;
    const updateHud = () => hud.set(`Nivel ${level} · ${puzzle.size}×${puzzle.size} · ${puzzle.moves} jugadas · ${Math.floor(seconds())} s · ${total} pts`);

    /** Coloca cada ficha en su casilla (la transición de CSS hace el deslizamiento). */
    const place = () => {
      const { size, tiles } = puzzle;
      tiles.forEach((v, i) => {
        if (!v) return;
        const el = tileEls.get(v);
        el.style.transform = `translate(${(i % size) * cell}px, ${Math.floor(i / size) * cell}px)`;
        el.classList.toggle('home', v === i + 1);
      });
    };

    const layout = () => {
      if (!puzzle) return;
      const r = wrap.getBoundingClientRect();
      // Se descuentan el relleno del contenedor (2×6 px) y el marco del tablero (2×4 px).
      const side = Math.floor(Math.min(r.width, r.height, 560)) - 20;
      cell = Math.floor(side / puzzle.size);
      board.style.width = board.style.height = `${cell * puzzle.size}px`;
      board.style.fontSize = `${Math.floor(cell * 0.42)}px`;
      for (const el of tileEls.values()) el.style.width = el.style.height = `${cell}px`;
      place();
    };
    const ro = new ResizeObserver(layout);
    ro.observe(wrap);

    const win = () => {
      done = true;
      clearInterval(tick);
      const secs = seconds();
      const gained = scoreFor(puzzle.size, puzzle.moves, secs);
      const stars = starsFor(puzzle.size, puzzle.moves);
      total += gained;
      const record = saveBest('slide', total);
      board.classList.add('solved');
      setTimeout(() => {
        sfx('win');
        showOverlay(root, {
          title: '¡Ordenado!',
          text: '★'.repeat(stars) + '☆'.repeat(3 - stars) +
            `\n+${gained} puntos · ${puzzle.moves} jugadas en ${Math.floor(secs)} s` +
            `\nTotal: ${total}` + (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('slide')}`),
          buttons: [
            { label: 'Siguiente nivel', onClick: () => { level++; newLevel(); } },
            { label: 'Volver al menú', onClick: exit },
          ],
        });
      }, 500);
    };

    const after = (moved) => {
      if (!moved.length) {
        sfx('wall');
        return;
      }
      sfx('flip');
      vibrate(8);
      place();
      updateHud();
      if (isSolved(puzzle)) win();
    };

    const onKey = (e) => {
      const dir = KEY_DIR[e.code];
      if (!dir || done || document.querySelector('.overlay')) return;
      e.preventDefault();
      after(slideDir(puzzle, dir));
    };
    window.addEventListener('keydown', onKey);

    const newLevel = () => {
      done = false;
      board.classList.remove('solved');
      const size = sizeFor(level);
      puzzle = createPuzzle(size, (Date.now() ^ (level * 7919)) >>> 0);
      board.replaceChildren();
      tileEls = new Map();
      for (let v = 1; v < size * size; v++) {
        const el = document.createElement('button');
        el.className = 'slide-tile';
        el.textContent = String(v);
        // Color según la fila en la que debe acabar: ayuda a ver qué va dónde.
        const row = Math.floor((v - 1) / size);
        el.style.setProperty('--h', String(Math.round(200 + (row / Math.max(1, size - 1)) * 140)));
        el.addEventListener('click', () => {
          if (done) return;
          after(slide(puzzle, puzzle.tiles.indexOf(v)));
        });
        board.appendChild(el);
        tileEls.set(v, el);
      }
      startTime = performance.now();
      clearInterval(tick);
      tick = setInterval(updateHud, 500);
      layout();
      updateHud();
    };

    newLevel();

    return () => {
      clearInterval(tick);
      window.removeEventListener('keydown', onKey);
      ro.disconnect();
      wrap.remove();
      hud.destroy();
      if (location.search.includes('debug')) delete window.__slidePuzzle;
    };
  },
};
