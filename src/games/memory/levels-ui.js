// Parejas · modo Mundos: cuadrícula de niveles, intro, tablero con cartas especiales,
// HUD (jugadas, tiempo o duelo), turnos del rival y tarjetas de final. Las reglas están en level-logic.js.
import {
  createLevel, flip, settle, tick, rivalPick, missionText, missionProgress, levelStars, levelPoints, PEEK_TIME,
} from './level-logic.js';
import { LEVELS, WORLDS, worldStart } from './levels.js';
import { createProgress } from '../../core/progress.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { sfx, vibrate } from '../../core/audio.js';
import { startLoop } from '../../core/loop.js';
import { confetti, layoutGrid } from './shared.js';
import { drawRival } from './rival-draw.js';

const progressStore = createProgress('mj:memory:levels');
export const WORLDS_TOTAL = LEVELS.length * 3;
export const worldsStars = () => progressStore.totalStars(progressStore.load());

const MISS_MS = 750;
const SWAP_MS = 550;
const RIVAL_MS = 700;
const SPECIAL_INTRO = {
  joker: '🃏 Comodín: hace pareja con la otra carta que levantes.',
  lupa: '🔍 Lupa: enseña todas las cartas un momento.',
  bomb: '💣 Bomba: cambia cartas de sitio. ¡Síguelas con la vista!',
};

const levelLabel = (i) => `${LEVELS[i].world + 1}-${i - worldStart(LEVELS[i].world) + 1}`;
const shortName = (def) => def.rival.name.split(' ')[0];
const el = (tag, cls) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  return e;
};

/** Cuadrícula de niveles por mundos: número, nombre, estrellas, candado y ⚔️ en los duelos. */
function showLevelGrid(root, progress, { onPick, onBack }) {
  const overlay = el('div', 'overlay');
  const card = el('div', 'overlay-card runner-stages-card catch-levels-card memory-levels-card');
  const h = el('h2');
  h.textContent = `🗺️ Mundos · ${progressStore.totalStars(progress)}/${WORLDS_TOTAL} ★`;
  card.appendChild(h);
  const close = () => overlay.remove();
  WORLDS.forEach((w, wi) => {
    const title = el('h3', 'catch-world');
    title.textContent = `${w.emoji} ${w.name}`;
    card.appendChild(title);
    const grid = el('div', 'runner-stages catch-levels');
    LEVELS.forEach((l, i) => {
      if (l.world !== wi) return;
      const open = progressStore.isUnlocked(i, progress, w.need);
      const stars = progress[i]?.stars ?? 0;
      const short = !open && (progress[i - 1]?.stars ?? 0) > 0 ? w.need - progressStore.totalStars(progress) : 0;
      const b = el('button', 'runner-stage' + (open ? '' : ' locked') + (stars === 3 ? ' perfect' : '') + (l.rival ? ' boss' : ''));
      b.disabled = !open;
      const starsText = short > 0 ? `Faltan ${short} ★` : '★'.repeat(stars) + '☆'.repeat(3 - stars);
      b.innerHTML = `<span class="num">${open ? '' : '🔒 '}${l.rival ? '⚔️ ' : ''}Nivel ${levelLabel(i)}</span><span class="name"></span><span class="stars">${starsText}</span>`;
      b.querySelector('.name').textContent = l.name;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        close();
        onPick(i);
      });
      grid.appendChild(b);
    });
    card.appendChild(grid);
  });
  const row = el('div', 'overlay-buttons');
  const back = el('button', 'btn');
  back.textContent = 'Volver';
  back.addEventListener('click', (e) => {
    e.stopPropagation();
    close();
    onBack();
  });
  row.appendChild(back);
  card.appendChild(row);
  overlay.appendChild(card);
  overlay.addEventListener('pointerdown', (e) => e.stopPropagation());
  root.appendChild(overlay);
  return close;
}

/** Juega el nivel i. Llama a onEnd(g) al ganar o perder. Devuelve la función de limpieza. */
function playLevel(root, i, { onEnd }) {
  const def = LEVELS[i];
  const g = createLevel(def, (Date.now() ^ (i * 7919)) >>> 0);
  const debug = new URLSearchParams(location.search).has('debug');
  if (debug) window.__memoryLevel = () => g;

  const hud = createHud(root);
  const withPanel = !!(def.rival || def.limit.time);
  const wrap = el('div', `memory-wrap memory-theme-${WORLDS[def.world].theme}` + (withPanel ? ' with-panel' : ''));
  const grid = el('div', 'memory-grid');
  wrap.appendChild(grid);

  // Panel de arriba: barra de tiempo o marcador del duelo con el retrato del rival
  let panel = null, timeFill = null, scoreEl = null, turnEl = null, portrait = null;
  if (def.limit.time) {
    panel = el('div', 'memory-panel');
    const bar = el('div', 'memory-timebar');
    timeFill = el('div', 'fill');
    bar.appendChild(timeFill);
    panel.appendChild(bar);
  } else if (def.rival) {
    panel = el('div', 'memory-panel memory-duel');
    portrait = el('canvas', 'memory-rival');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    portrait.width = portrait.height = 96 * dpr;
    portrait.getContext('2d').scale(dpr, dpr);
    const info = el('div', 'memory-duel-info');
    scoreEl = el('div', 'memory-duel-score');
    turnEl = el('div', 'memory-duel-turn');
    info.append(scoreEl, turnEl);
    panel.append(portrait, info);
  }
  if (panel) root.appendChild(panel);
  root.appendChild(wrap);

  const cardEls = g.cards.map((c, k) => {
    const b = el('button', 'memory-card');
    b.innerHTML = '<span class="face back"></span><span class="face front"></span>';
    b.addEventListener('click', () => onCard(k));
    grid.appendChild(b);
    return b;
  });
  const ro = new ResizeObserver(() => layoutGrid(wrap, grid, cardEls));
  ro.observe(wrap);

  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };
  let lock = false; // animación de intercambio en marcha
  let ended = false;
  let mood = 'idle';
  let moodTimer = 0;
  let t = 0;
  let lastCount = Infinity;
  let stopConfetti = null;

  const setMood = (m, secs = 1.2) => {
    mood = m;
    moodTimer = secs;
  };

  const animate = (idx, cls, ms) => {
    for (const k of idx) {
      const e = cardEls[k];
      e.classList.remove(cls);
      void e.offsetWidth; // reinicia la animación
      e.classList.add(cls);
      later(() => e.classList.remove(cls), ms);
    }
  };

  const showCombo = (text) => {
    const pop = el('div', 'combo-pop');
    pop.textContent = text;
    wrap.appendChild(pop);
    later(() => pop.remove(), 1100);
  };

  const sync = () => {
    g.cards.forEach((c, k) => {
      const e = cardEls[k];
      e.classList.toggle('up', c.faceUp || c.matched);
      e.classList.toggle('matched', c.matched && !c.special);
      e.classList.toggle('gone', c.matched && !!c.special);
      e.classList.toggle('special', !!c.special);
      e.querySelector('.front').textContent = c.symbol;
      e.setAttribute('aria-label', c.faceUp || c.matched || e.classList.contains('peek') ? c.symbol : 'Carta boca abajo');
    });
    updateHud();
  };

  const updateHud = () => {
    const parts = [`${WORLDS[def.world].emoji} ${levelLabel(i)}`];
    if (def.limit.moves != null) parts.push(`Jugadas ${g.moves}/${def.limit.moves}`);
    if (def.limit.time != null) parts.push(`⏱ ${Math.ceil(g.timeLeft)} s`);
    parts.push(missionProgress(g).text);
    hud.set(parts.join(' · '));
    if (timeFill) {
      const k = g.timeLeft / def.limit.time;
      timeFill.style.width = `${Math.max(0, k) * 100}%`;
      timeFill.classList.toggle('low', k < 0.25);
    }
    if (scoreEl) {
      scoreEl.textContent = `Tú ${g.score.you} – ${g.score.rival} ${shortName(def)}`;
      turnEl.textContent = g.status !== 'run' ? '' : g.turn === 'you' ? 'Te toca' : `Juega ${shortName(def)}…`;
      panel.classList.toggle('rival-turn', g.turn === 'rival');
    }
  };

  /** Intercambio de cartas boca abajo: se ven cruzarse y luego se recoloca el tablero. */
  const animateSwap = (pairs) => {
    lock = true;
    sfx('explode');
    for (const [x, y] of pairs) {
      const ex = cardEls[x], ey = cardEls[y];
      const rx = ex.getBoundingClientRect(), ry = ey.getBoundingClientRect();
      const dx = ry.left - rx.left, dy = ry.top - rx.top;
      for (const [e, sx, sy] of [[ex, dx, dy], [ey, -dx, -dy]]) {
        e.classList.add('swapping');
        e.style.transform = `translate(${sx}px, ${sy}px)`;
      }
    }
    later(() => {
      for (const [x, y] of pairs) {
        for (const e of [cardEls[x], cardEls[y]]) {
          e.classList.remove('swapping');
          e.style.transform = '';
        }
      }
      lock = false;
      sync();
    }, SWAP_MS);
  };

  const process = () => {
    for (const e of g.events) {
      if (e.type === 'flip') sfx('flip');
      else if (e.type === 'match') {
        sfx('match');
        animate(e.idx, 'pop', 450);
        if (e.who === 'you' && g.streak >= 2) showCombo(`¡Combo x${g.streak}!`);
        if (def.rival) setMood(e.who === 'rival' ? 'happy' : 'sad');
      } else if (e.type === 'miss') {
        sfx('miss');
        if (g.turn === 'you') vibrate(30);
        animate(e.idx, 'shake', 450);
        if (def.rival && g.turn === 'rival') setMood('sad');
      } else if (e.type === 'peek') {
        sfx('powerup');
        for (const k of e.idx) cardEls[k].classList.add('peek');
      } else if (e.type === 'swap') animateSwap(e.pairs);
      else if (e.type === 'turn' && e.who === 'rival') setMood('think', 99);
      else if (e.type === 'turn' && e.who === 'you' && mood === 'think') setMood('idle');
    }
    g.events.length = 0;
    sync();
    if (g.status !== 'run' && !ended) {
      ended = true;
      if (def.rival) setMood(g.status === 'won' ? 'sad' : 'happy', 99);
      later(() => onEnd(g, (s) => { stopConfetti = s; }), 700);
    }
  };

  /** Termina lo pendiente (fallo, lupa o bomba) y sigue con el turno que toque. */
  const settleNow = () => {
    for (const e of cardEls) e.classList.remove('peek');
    settle(g);
    const swapped = g.events.some((e) => e.type === 'swap');
    process();
    later(nextTurn, swapped ? SWAP_MS + 60 : 0);
  };

  const afterMove = (r) => {
    if (r === 'miss') later(settleNow, MISS_MS);
    else if (r === 'used') later(settleNow, cardEls.some((e) => e.classList.contains('peek')) ? PEEK_TIME * 1000 : SWAP_MS + 200);
    else if (g.turn === 'rival') later(rivalStep, RIVAL_MS);
  };

  const nextTurn = () => {
    if (g.status === 'run' && g.turn === 'rival') later(rivalStep, RIVAL_MS);
  };

  const rivalStep = () => {
    if (g.status !== 'run' || g.turn !== 'rival' || g.busy || lock) return;
    const r = flip(g, rivalPick(g), 'rival');
    process();
    afterMove(r);
  };

  function onCard(k) {
    if (lock || g.turn !== 'you') return;
    const r = flip(g, k, 'you');
    if (r === 'ignored') return;
    process();
    afterMove(r);
  }

  const stop = startLoop(
    (dt) => {
      t += dt;
      if (g.status === 'run') {
        tick(g, dt);
        if (g.events.length) process();
        if (def.limit.time != null) {
          const left = Math.ceil(g.timeLeft);
          if (left <= 5 && left < lastCount && g.status === 'run') sfx('count');
          lastCount = left;
        }
      }
      if (moodTimer > 0) {
        moodTimer -= dt;
        if (moodTimer <= 0 && mood !== 'think') mood = 'idle';
      }
    },
    () => {
      if (def.limit.time != null) updateHud();
      if (portrait) drawRival(portrait.getContext('2d'), def.rival.id, mood, t);
    },
  );

  layoutGrid(wrap, grid, cardEls);
  sync();

  return () => {
    stop();
    for (const id of timers) clearTimeout(id);
    timers.clear();
    stopConfetti?.();
    ro.disconnect();
    wrap.remove();
    panel?.remove();
    hud.destroy();
    if (debug) delete window.__memoryLevel;
  };
}

/** Modo Mundos completo. level: abre directamente ese nivel (para pruebas). Devuelve la limpieza. */
export function startWorlds(root, { onMenu, level }) {
  let closeOverlay = null;
  let stopLevel = null;
  const closeAll = () => {
    closeOverlay?.();
    closeOverlay = null;
    stopLevel?.();
    stopLevel = null;
  };

  const openGrid = () => {
    closeAll();
    closeOverlay = showLevelGrid(root, progressStore.load(), {
      onPick: intro,
      onBack: () => {
        closeAll();
        onMenu();
      },
    });
  };

  function intro(i) {
    closeAll();
    const def = LEVELS[i];
    const lines = [];
    if (def.rival) lines.push(`⚔️ Duelo por turnos contra ${def.rival.name}. Si aciertas, repites. Gana quien junte más parejas.`);
    else if (def.limit.time != null) lines.push(`⏱ Tienes ${def.limit.time} s para encontrarlas todas.`);
    else lines.push(`Tienes ${def.limit.moves} jugadas para encontrarlas todas.`);
    if (def.group === 3) lines.push('🔺 Tríos: busca las tres cartas iguales.');
    if (def.swapOnMiss) lines.push('🔀 Cada vez que falles, dos cartas cambiarán de sitio.');
    for (const kind of Object.keys(def.specials)) lines.push(SPECIAL_INTRO[kind]);
    lines.push(`🎯 Misión: ${missionText(def)}`);
    closeOverlay = showOverlay(root, {
      title: `${WORLDS[def.world].emoji} ${levelLabel(i)} · ${def.name}`,
      text: lines.join('\n'),
      buttons: [
        {
          label: '¡A jugar!',
          onClick: () => {
            closeOverlay = null;
            stopLevel = playLevel(root, i, { onEnd: (g, keepConfetti) => end(i, g, keepConfetti) });
          },
        },
        { label: 'Niveles', onClick: openGrid },
      ],
    });
  }

  function end(i, g, keepConfetti) {
    const def = LEVELS[i];
    const won = g.status === 'won';
    const stars = levelStars(g);
    const pts = levelPoints(g);
    let progress = progressStore.load();
    let newBest = false;
    if (won) ({ newBest, progress } = progressStore.record(i, stars, pts));
    sfx(won ? 'win' : 'lose');
    if (won) keepConfetti(confetti(root));

    let title;
    if (def.rival) title = won ? `¡Has ganado a ${def.rival.name}!` : `${def.rival.name} te ha ganado`;
    else if (won) title = '¡Nivel superado!';
    else title = def.limit.time != null ? '¡Se acabó el tiempo!' : '¡Sin jugadas!';

    const lines = [];
    if (won) lines.push('★'.repeat(stars) + '☆'.repeat(3 - stars));
    if (def.rival) lines.push(`Tú ${g.score.you} – ${g.score.rival} ${shortName(def)}`);
    lines.push(`${missionProgress(g).done ? '✓' : '✗'} Misión: ${missionText(def)}`);
    if (won) lines.push(`${pts} puntos` + (newBest ? ' · ¡Mejor marca!' : ''));

    const next = i + 1 < LEVELS.length ? i + 1 : -1;
    const nextOpen = won && next >= 0 && progressStore.isUnlocked(next, progress, WORLDS[LEVELS[next].world].need);
    if (won && next >= 0 && !nextOpen) {
      const need = WORLDS[LEVELS[next].world].need;
      lines.push(`🔒 Para el mundo ${LEVELS[next].world + 1} necesitas ${need} ★ (tienes ${progressStore.totalStars(progress)})`);
    }
    if (won && next < 0) lines.push('🏆 ¡Has completado todos los mundos!');

    const buttons = [];
    if (nextOpen) buttons.push({ label: 'Siguiente', onClick: () => intro(next) });
    buttons.push({ label: 'Repetir', onClick: () => intro(i) });
    buttons.push({ label: 'Niveles', onClick: openGrid });
    closeOverlay = showOverlay(root, { title, text: lines.join('\n'), buttons });
  }

  if (level != null && level >= 0 && level < LEVELS.length) intro(level);
  else openGrid();

  return closeAll;
}
