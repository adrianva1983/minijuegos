import { createRun, step, score, GROUND } from './logic.js';
import { createStage, stepStage, stageStars, stagePoints, missionText, missionProgress, PLAYER_X, HEARTS } from './stage-logic.js';
import { STAGES } from './stages.js';
import { loadProgress, recordStage, isUnlocked, totalStars } from './progress.js';
import { PHASES, palette, drawScene, drawRobot, drawBlock, drawDrone, drawCoin } from './scene.js';
import { drawStageItems, drawShieldRing, REWARD_ICON } from './stage-draw.js';
import { createCanvas } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { createParticles, createShake } from '../../core/fx.js';
import { sfx, vibrate } from '../../core/audio.js';

const REWARD_TEXT = { energy: '+1 ❤️', shield: '¡Escudo!', magnet: '¡Imán!', coins: '+5 🪙' };
const NIGHT = [0, 0.35, 1, 0]; // cuánta noche tiene cada paleta (día, atardecer, noche, amanecer)

/** Cuadrícula para elegir etapa: número, nombre, estrellas y candado. */
function showStageGrid(root, progress, { onPick, onBack }) {
  const el = document.createElement('div');
  el.className = 'overlay';
  const card = document.createElement('div');
  card.className = 'overlay-card runner-stages-card';
  const h = document.createElement('h2');
  h.textContent = '🗺️ Etapas';
  card.appendChild(h);
  const grid = document.createElement('div');
  grid.className = 'runner-stages';
  const close = () => el.remove();
  STAGES.forEach((st, i) => {
    const open = isUnlocked(i, progress, st.need);
    const stars = progress[i]?.stars ?? 0;
    // Cerrada solo por falta de estrellas: se dice cuántas faltan
    const short = !open && (progress[i - 1]?.stars ?? 0) > 0 ? st.need - totalStars(progress) : 0;
    const b = document.createElement('button');
    b.className = 'runner-stage' + (open ? '' : ' locked') + (stars === 3 ? ' perfect' : '');
    b.disabled = !open;
    const starsText = short > 0 ? `Faltan ${short} ★` : '★'.repeat(stars) + '☆'.repeat(3 - stars);
    b.innerHTML = `<span class="num">${open ? '' : '🔒 '}Etapa ${i + 1}</span><span class="name"></span><span class="stars">${starsText}</span>`;
    b.querySelector('.name').textContent = st.name;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      close();
      onPick(i);
    });
    grid.appendChild(b);
  });
  card.appendChild(grid);
  const row = document.createElement('div');
  row.className = 'overlay-buttons';
  const back = document.createElement('button');
  back.className = 'btn';
  back.textContent = 'Volver';
  back.addEventListener('click', (e) => {
    e.stopPropagation();
    close();
    onBack();
  });
  row.appendChild(back);
  card.appendChild(row);
  el.appendChild(card);
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  root.appendChild(el);
  (grid.querySelector('button:not([disabled])') ?? back).focus({ preventScroll: true });
  return close;
}

export default {
  id: 'runner',
  title: 'Corredor',
  description: 'Tu robot corre solo. Supera etapas con meta: aplasta drones, rompe cajas, abre cápsulas y cumple misiones. O corre sin fin.',
  emoji: '🤖',
  start(root, { exit }) {
    const view = createCanvas(root);
    const input = createInput(root);
    const hud = createHud(root);
    const particles = createParticles();
    const shake = createShake();
    const debug = location.search.includes('debug');

    let mode = null; // null = menú, 'endless' o 'stage'
    let run = createRun(Date.now() >>> 0);
    let srun = null;
    let stageIdx = 0;
    let started = false;
    let paused = true;
    let jumpQueued = false;
    let t = 0;
    let squash = 0;
    let spin = 0;
    let dustTimer = 0;
    let popups = []; // textos flotantes de premios (mundo)
    let closeMenu = null;
    if (debug) {
      window.__runnerRun = () => run; // solo para pruebas
      window.__stageRun = () => srun;
    }

    const resetFx = () => {
      particles.clear();
      popups = [];
      squash = 0;
      spin = 0;
    };

    const showModeMenu = () => {
      mode = null;
      paused = true;
      hud.set('');
      const best = getBest('runner');
      const progress = loadProgress();
      const starsTotal = STAGES.reduce((n, _, i) => n + (progress[i]?.stars ?? 0), 0);
      closeMenu = showOverlay(root, {
        title: '🤖 Corredor',
        text: `Etapas: ${starsTotal}/${STAGES.length * 3} ★\nInfinito: récord ${best}`,
        buttons: [
          { label: '🗺️ Etapas', onClick: openStageGrid },
          { label: '♾️ Infinito', onClick: startEndless },
          { label: 'Volver al menú', onClick: exit },
        ],
      });
    };

    const openStageGrid = () => {
      mode = null;
      paused = true;
      hud.set('');
      closeMenu = showStageGrid(root, loadProgress(), { onPick: startStage, onBack: showModeMenu });
    };

    const startEndless = () => {
      mode = 'endless';
      run = createRun(Date.now() >>> 0);
      started = false;
      paused = false;
      resetFx();
    };

    const startStage = (i) => {
      mode = 'stage';
      stageIdx = i;
      srun = createStage(STAGES[i]);
      started = false;
      paused = false;
      resetFx();
    };

    input.onPress(() => {
      if (paused || !mode) return;
      if (!started) started = true;
      else jumpQueued = true;
    });

    // ---------- Modo infinito ----------
    const gameOver = () => {
      paused = true;
      const pts = score(run);
      const record = saveBest('runner', pts);
      setTimeout(() => {
        sfx('lose');
        closeMenu = showOverlay(root, {
          title: '¡Choque!',
          text: `Distancia: ${Math.floor(run.distance)} m · Monedas: ${run.coinCount}\nPuntos: ${pts}` +
            (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('runner')}`),
          buttons: [
            { label: 'Correr otra vez', onClick: startEndless },
            { label: 'Otro modo', onClick: showModeMenu },
            { label: 'Volver al menú', onClick: exit },
          ],
        });
      }, 600);
    };

    // ---------- Modo Etapas ----------
    const stageEnd = (won) => {
      paused = true;
      const s = srun;
      const stars = stageStars(s);
      const pts = stagePoints(s);
      const { newBest, progress } = won ? recordStage(stageIdx, stars, pts) : { newBest: false, progress: loadProgress() };
      const m = missionProgress(s);
      const last = stageIdx === STAGES.length - 1;
      const nextOpen = !last && isUnlocked(stageIdx + 1, progress, STAGES[stageIdx + 1].need);
      const gate = won && !last && !nextOpen
        ? `\n🔒 Para la etapa ${stageIdx + 2} necesitas ${STAGES[stageIdx + 1].need} ★ (tienes ${totalStars(progress)})`
        : '';
      setTimeout(() => {
        sfx(won ? 'win' : 'lose');
        const st = s.stats;
        const detail = `🪙 ${st.coinsPicked}/${st.coinsTotal} · 👾 ${st.stomps} · 📦 ${st.crates} · ❤️ ${s.hearts}`;
        const mission = `🎯 ${missionText(s)}${m.done ? ' ✓' : ''}`;
        if (won) {
          closeMenu = showOverlay(root, {
            title: last ? '¡Todas las etapas superadas!' : '¡Etapa superada!',
            text: `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}\n${STAGES[stageIdx].name}\nPuntos: ${pts}${newBest ? ' · ¡Mejor marca!' : ''}\n${detail}\n${mission}${gate}`,
            buttons: [
              ...(!nextOpen ? [] : [{ label: 'Siguiente etapa', onClick: () => startStage(stageIdx + 1) }]),
              { label: 'Repetir', onClick: () => startStage(stageIdx) },
              { label: 'Etapas', onClick: openStageGrid },
            ],
          });
        } else {
          closeMenu = showOverlay(root, {
            title: '¡Sin energía!',
            text: `${STAGES[stageIdx].name}\n${detail}\n${mission}`,
            buttons: [
              { label: 'Reintentar', onClick: () => startStage(stageIdx) },
              { label: 'Etapas', onClick: openStageGrid },
            ],
          });
        }
      }, won ? 900 : 700);
    };

    // ---------- Efectos de los eventos (comunes a los dos modos) ----------
    const handleEvents = (events) => {
      for (const e of events) {
        if (e.type === 'jump') {
          sfx('jump');
          particles.burst(e.x, e.y, { count: 6, color: 'rgba(230,220,255,0.8)', speed: 80, life: 0.3, size: 3, angle: Math.PI, spread: Math.PI });
        } else if (e.type === 'doubleJump') {
          sfx('doubleJump');
          spin = 1;
          particles.burst(e.x, e.y, { count: 10, color: '#4be3c1', speed: 140, life: 0.35, size: 2.5 });
        } else if (e.type === 'land') {
          sfx('land');
          squash = Math.min(1, e.speed / 700 + 0.3);
          particles.burst(e.x, e.y, { count: 10, color: 'rgba(230,220,255,0.7)', speed: 120, life: 0.4, size: 3, angle: -Math.PI / 2, spread: Math.PI * 0.9 });
        } else if (e.type === 'coin') {
          sfx('coin', 0.03);
          particles.burst(e.x, e.y, { count: 8, color: '#ffcf3f', speed: 120, life: 0.35, size: 2.5 });
        } else if (e.type === 'crash') {
          sfx('crash');
          vibrate([60, 30, 120]);
          shake.add(16);
          particles.burst(e.x, e.y, { count: 30, color: '#ffcf3f', speed: 300, life: 0.8, size: 3.5, gravity: 900 });
          particles.burst(e.x, e.y, { count: 14, color: '#ff5c7a', speed: 240, life: 0.6, size: 3, gravity: 900 });
        } else if (e.type === 'stomp') {
          sfx('kill');
          vibrate(25);
          shake.add(5);
          particles.burst(e.x, e.y, { count: 18, color: e.kind === 'drone' ? '#9be7ff' : '#ff5c7a', speed: 220, life: 0.5, size: 3, gravity: 700 });
          popups.push({ x: e.x, y: e.y - 10, text: '+25', color: '#4be3c1', life: 0.9 });
        } else if (e.type === 'break') {
          sfx('brick');
          shake.add(4);
          particles.burst(e.x, e.y, { count: 16, color: '#ff6b8b', speed: 200, life: 0.7, size: 4, gravity: 900 });
          particles.burst(e.x, e.y, { count: 8, color: '#ffcf3f', speed: 160, life: 0.5, size: 2.5, gravity: 900 });
        } else if (e.type === 'reward') {
          sfx('powerup');
          particles.burst(e.x, e.y, { count: 20, color: '#4be3c1', speed: 180, life: 0.6, size: 3, angle: -Math.PI / 2, spread: 1.6 });
          popups.push({ x: e.x, y: e.y - 14, text: `${REWARD_ICON[e.reward]} ${REWARD_TEXT[e.reward]}`, color: '#ffcf3f', life: 1.3 });
        } else if (e.type === 'bump') {
          sfx('bump');
        } else if (e.type === 'hurt' || e.type === 'fall') {
          sfx(e.type === 'fall' ? 'lifeLost' : 'crash');
          vibrate([50, 30, 80]);
          shake.add(12);
          particles.burst(e.x, e.y, { count: 20, color: '#ff5c7a', speed: 220, life: 0.6, size: 3, gravity: 800 });
        } else if (e.type === 'shieldBreak') {
          sfx('metal');
          shake.add(6);
          particles.burst(e.x, e.y, { count: 22, color: '#9be7ff', speed: 240, life: 0.5, size: 2.5 });
        } else if (e.type === 'goal') {
          particles.burst(e.x, e.y, { count: 40, color: '#ffcf3f', speed: 260, life: 1, size: 3.5, gravity: 300 });
          particles.burst(e.x, e.y, { count: 30, color: '#4be3c1', speed: 220, life: 1, size: 3, gravity: 300 });
        }
      }
    };

    const update = (dt) => {
      t += dt;
      particles.update(dt);
      shake.update(dt);
      squash = Math.max(0, squash - dt * 5);
      spin = Math.max(0, spin - dt / 0.45);
      for (const p of popups) {
        p.life -= dt;
        p.y -= 40 * dt;
      }
      popups = popups.filter((p) => p.life > 0);
      if (!mode || !started || paused) {
        jumpQueued = false;
        return;
      }
      if (mode === 'endless') {
        step(run, dt, jumpQueued);
        jumpQueued = false;
        handleEvents(run.events);
        const p = run.player;
        if (run.alive && p.jumps === 0) {
          dustTimer -= dt;
          if (dustTimer <= 0) {
            dustTimer = 0.09;
            particles.burst(p.x + 4, GROUND - 2, { count: 1, color: 'rgba(230,220,255,0.45)', speed: 60, life: 0.35, size: 2.5, angle: Math.PI + 0.3, spread: 0.6 });
          }
        }
        hud.set(`${Math.floor(run.distance)} m · 🪙 ${run.coinCount}`);
        if (!run.alive) gameOver();
        return;
      }
      // Etapa
      stepStage(srun, dt, jumpQueued);
      jumpQueued = false;
      handleEvents(srun.events);
      const p = srun.player;
      if (srun.status === 'run' && p.jumps === 0 && p.y + p.h >= GROUND - 1) {
        dustTimer -= dt;
        if (dustTimer <= 0) {
          dustTimer = 0.09;
          particles.burst(p.x + 4, GROUND - 2, { count: 1, color: 'rgba(230,220,255,0.45)', speed: 60, life: 0.35, size: 2.5, angle: Math.PI + 0.3, spread: 0.6 });
        }
      }
      updateStageHud();
      if (srun.status === 'won') stageEnd(true);
      else if (srun.status === 'lost') stageEnd(false);
    };

    const updateStageHud = () => {
      const s = srun;
      const hearts = '❤️'.repeat(Math.max(0, s.hearts)) + '🤍'.repeat(Math.max(0, HEARTS - s.hearts));
      const extras = (s.shield ? ' 🛡️' : '') + (s.magnet > 0 ? ` 🧲${Math.ceil(s.magnet)}` : '');
      hud.set(`Etapa ${stageIdx + 1} · ${hearts}${extras} · 🪙 ${s.stats.coinsPicked}/${s.stats.coinsTotal} · 🎯 ${missionText(s)}`);
    };

    // Texto con borde, centrado y ajustado al ancho
    const banner = (ctx, text, cx, y, size, weight, maxW, color = '#ffffff') => {
      ctx.font = `${weight} ${size}px system-ui, sans-serif`;
      const w = ctx.measureText(text).width;
      if (w > maxW) ctx.font = `${weight} ${Math.floor((size * maxW) / w)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(20,18,43,0.6)';
      ctx.strokeText(text, cx, y);
      ctx.fillStyle = color;
      ctx.fillText(text, cx, y);
    };

    const renderEndless = () => {
      const { ctx, width, height } = view;
      const { colors, night } = palette(run.distance);
      const { left, right } = drawScene(ctx, width, height, { colors, night, scroll: run.distance * 10, t, sh: shake.offset() });
      // Zona de juego recortada a la anchura del mundo
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, -1000, 640, 2000);
      ctx.clip();
      for (const c of run.coins) drawCoin(ctx, c, t);
      for (const o of run.obstacles) (o.kind === 'bird' ? drawDrone(ctx, o, t) : drawBlock(ctx, o));
      ctx.restore();
      particles.draw(ctx);
      drawRobot(ctx, run.player, t, run.alive, squash, spin);
      if (mode === 'endless' && !started) {
        const cx = (left + right) / 2;
        const maxW = (right - left) * 0.9;
        ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 4);
        banner(ctx, 'Toca o pulsa espacio para empezar', cx, 150, 22, 800, maxW);
        ctx.globalAlpha = 1;
        banner(ctx, 'Salta los bloques · pasa bajo los drones · coge monedas', cx, 180, 15, 600, maxW, '#f4f1ff');
      }
      ctx.restore();
    };

    const renderStage = () => {
      const { ctx, width, height } = view;
      const s = srun;
      const pal = s.layout.palette;
      const holes = s.pits.map((q) => [q.x - s.camX, q.x + q.w - s.camX]);
      const { left, right } = drawScene(ctx, width, height, { colors: PHASES[pal], night: NIGHT[pal], scroll: s.camX, t, sh: shake.offset(), holes });

      ctx.save();
      ctx.translate(-s.camX, 0);
      drawStageItems(ctx, s, t, left + s.camX, right + s.camX);
      particles.draw(ctx);
      ctx.textAlign = 'center';
      ctx.font = '800 15px system-ui, sans-serif';
      for (const p of popups) {
        ctx.globalAlpha = Math.min(1, p.life * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(20,18,43,0.7)';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // Robot: parpadea mientras es invulnerable
      const p = s.player;
      const blink = s.invuln > 0 && s.status === 'run' && Math.floor(t * 14) % 2 === 0;
      if (!blink) drawRobot(ctx, { ...p, x: PLAYER_X }, t, s.status !== 'lost', squash, spin);
      if (s.shield) drawShieldRing(ctx, p, PLAYER_X, t);

      if (!started) {
        const cx = (left + right) / 2;
        const maxW = (right - left) * 0.9;
        banner(ctx, `Etapa ${stageIdx + 1}: ${s.layout.name}`, cx, 120, 24, 900, maxW, '#ffcf3f');
        banner(ctx, `🎯 ${missionText(s)}`, cx, 152, 17, 700, maxW, '#f4f1ff');
        ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 4);
        banner(ctx, 'Toca o pulsa espacio para empezar', cx, 190, 18, 800, maxW);
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      // Barra de progreso hasta la meta (pantalla)
      const frac = Math.max(0, Math.min(1, (p.x - PLAYER_X) / (s.length - PLAYER_X)));
      const bw = Math.min(width - 32, 420);
      const bx = (width - bw) / 2;
      const by = height - 16; // abajo, sobre el suelo oscuro: no choca con el HUD
      ctx.fillStyle = 'rgba(20, 18, 43, 0.55)';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#4be3c1';
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(6, bw * frac), 6, 3);
      ctx.fill();
      ctx.fillStyle = '#ffcf3f';
      ctx.fillRect(bx + bw - 3, by - 3, 3, 12);
    };

    const render = () => (mode === 'stage' && srun ? renderStage() : renderEndless());

    // ?debug&stage=N entra directamente en la etapa N
    const debugStage = debug ? Number(new URLSearchParams(location.search).get('stage')) : 0;
    if (debugStage >= 1 && debugStage <= STAGES.length) startStage(debugStage - 1);
    else showModeMenu();

    const stop = startLoop(update, render);
    return () => {
      stop();
      closeMenu?.();
      input.destroy();
      hud.destroy();
      view.destroy();
      if (debug) {
        delete window.__runnerRun;
        delete window.__stageRun;
      }
    };
  },
};
