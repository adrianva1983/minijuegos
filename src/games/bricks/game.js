import { createGame, step, nextLevel, DROP_RADIUS } from './logic.js';
import { LEVELS } from './levels.js';
import { createCanvas, fitWorld } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { createParticles, createShake, createToasts } from '../../core/fx.js';
import { sfx, vibrate } from '../../core/audio.js';

const DROP_LOOK = {
  wide: { color: '#4be3c1', label: '↔', name: '¡Pala ancha!' },
  multi: { color: '#b18cff', label: '✦', name: '¡Multibola!' },
  life: { color: '#ff5c7a', label: '♥', name: '¡Vida extra!' },
};
const TOP_UI = 64; // espacio para los botones y el marcador
const TRAIL = 8;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export default {
  id: 'bricks',
  title: 'Rompebloques',
  description: 'Rebota la bola y rompe los ladrillos. Cuidado con el metal y aprovecha los explosivos. 10 niveles.',
  emoji: '🧱',
  start(root, { exit }) {
    const view = createCanvas(root);
    const input = createInput(root);
    const hud = createHud(root);
    const particles = createParticles();
    const shake = createShake();
    const toasts = createToasts();
    // Solo para pruebas: ?debug&level=N empieza en el nivel N (1-10).
    const params = new URLSearchParams(location.search);
    const firstLevel = params.has('debug') ? Math.max(0, (Number(params.get('level')) || 1) - 1) : 0;
    let state = createGame(firstLevel, (Date.now() & 0xffff) + 1);
    let paused = false;
    let launchQueued = false;
    let targetX = state.w / 2;
    let usingKeys = false;
    let pointerSeen = false; // no seguir al puntero hasta que se mueva o toque
    let squash = 0;
    let flash = 0;
    let t = 0;
    const trails = new WeakMap();

    const toWorld = () => {
      const f = fitWorld(view.width, view.height - TOP_UI, state.w, state.h);
      return { ...f, oy: f.oy + TOP_UI };
    };

    input.onPress(() => {
      if (!paused) launchQueued = true;
    });

    const newGame = () => {
      state = createGame(0, (Date.now() & 0xffff) + 1);
      particles.clear();
      paused = false;
    };

    const endOverlay = () => {
      paused = true;
      const record = saveBest('bricks', state.score);
      sfx('lose');
      showOverlay(root, {
        title: 'Fin de la partida',
        text: `Nivel ${state.level + 1} · ${state.score} puntos` + (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('bricks')}`),
        buttons: [
          { label: 'Jugar otra vez', onClick: newGame },
          { label: 'Volver al menú', onClick: exit },
        ],
      });
    };

    const clearedOverlay = () => {
      paused = true;
      saveBest('bricks', state.score);
      sfx('win');
      const lap = state.level + 1 === LEVELS.length;
      showOverlay(root, {
        title: lap ? '¡Has superado los 10 niveles!' : '¡Nivel completado!',
        text: `Puntos: ${state.score}` + (lap ? '\nAhora vuelven a empezar, pero más rápido.' : ''),
        buttons: [{ label: 'Siguiente nivel', onClick: () => { state = nextLevel(state); particles.clear(); paused = false; } }],
      });
    };

    const handleEvents = () => {
      for (const e of state.events) {
        switch (e.type) {
          case 'brick':
            particles.burst(e.x, e.y, { count: 14, color: e.color, speed: 220, life: 0.6, size: 3, gravity: 500 });
            shake.add(2);
            sfx('brick');
            break;
          case 'hit':
            particles.burst(e.x, e.y, { count: 5, color: e.color, speed: 120, life: 0.4, size: 2 });
            sfx('brick');
            break;
          case 'metal':
            particles.burst(e.x, e.y, { count: 6, color: '#e6e8ff', speed: 160, life: 0.25, size: 2 });
            sfx('metal');
            break;
          case 'explode':
            particles.burst(e.x, e.y, { count: 36, color: '#ff9f43', speed: 380, life: 0.7, size: 4 });
            particles.burst(e.x, e.y, { count: 18, color: '#fff3c4', speed: 220, life: 0.4, size: 3 });
            shake.add(10);
            flash = 0.25;
            sfx('explode', 0.08);
            vibrate(60);
            break;
          case 'paddle':
            squash = 1;
            sfx('bounce');
            break;
          case 'wall':
            sfx('wall');
            break;
          case 'powerup':
            toasts.show(DROP_LOOK[e.kind].name, DROP_LOOK[e.kind].color, 1.4);
            particles.burst(e.x, e.y, { count: 16, color: DROP_LOOK[e.kind].color, speed: 200, life: 0.5, size: 3, angle: -Math.PI / 2, spread: Math.PI });
            sfx('powerup');
            break;
          case 'lifeLost':
            shake.add(14);
            sfx('lifeLost');
            vibrate(200);
            break;
          case 'launch':
            sfx('bounce');
            break;
        }
      }
    };

    const update = (dt) => {
      t += dt;
      particles.update(dt);
      shake.update(dt);
      toasts.update(dt);
      squash = Math.max(0, squash - dt * 6);
      flash = Math.max(0, flash - dt);
      if (paused) return;
      const left = input.isKey('ArrowLeft') || input.isKey('KeyA');
      const right = input.isKey('ArrowRight') || input.isKey('KeyD');
      if (left || right) {
        usingKeys = true;
        targetX += (right - left) * 520 * dt;
      } else if (input.pointer.moved) {
        usingKeys = false;
        pointerSeen = true;
      }
      if (!usingKeys && pointerSeen) {
        const f = toWorld();
        targetX = (input.pointer.x - f.ox) / f.scale;
      }
      targetX = Math.max(0, Math.min(state.w, targetX));
      input.pointer.moved = false;

      step(state, dt, targetX, launchQueued);
      launchQueued = false;
      handleEvents();
      for (const b of state.balls) {
        const tr = trails.get(b) ?? [];
        tr.unshift({ x: b.x, y: b.y });
        if (tr.length > TRAIL) tr.pop();
        trails.set(b, tr);
      }
      hud.set(`Nivel ${state.level + 1} · ${'♥'.repeat(state.lives)} · ${state.score} pts`);
      if (state.status === 'lost') endOverlay();
      else if (state.status === 'cleared') clearedOverlay();
    };

    const drawBrick = (ctx, b) => {
      if (b.kind === 'metal') {
        const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
        g.addColorStop(0, '#c9cde8');
        g.addColorStop(0.5, '#8a8fb5');
        g.addColorStop(1, '#5d6187');
        ctx.fillStyle = g;
        roundRect(ctx, b.x, b.y, b.w, b.h, 3);
        ctx.fill();
        ctx.fillStyle = '#3d4063';
        for (const [dx, dy] of [[4, 4], [b.w - 4, 4], [4, b.h - 4], [b.w - 4, b.h - 4]]) {
          ctx.beginPath();
          ctx.arc(b.x + dx, b.y + dy, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }
      ctx.fillStyle = b.color;
      if (b.kind === 'explosive') {
        ctx.shadowColor = '#ff9f43';
        ctx.shadowBlur = 8 + Math.sin(t * 8) * 5;
      }
      roundRect(ctx, b.x, b.y, b.w, b.h, 4);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(b.x + 3, b.y + 3, b.w - 6, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(b.x + 3, b.y + b.h - 4, b.w - 6, 2);
      if (b.kind === 'explosive') {
        ctx.fillStyle = '#2a1500';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✸', b.x + b.w / 2, b.y + b.h / 2 + 1);
      } else if (b.maxHp > 1) {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        for (let i = 0; i < b.hp; i++) ctx.fillRect(b.x + b.w / 2 - (b.hp * 6) / 2 + i * 6 + 1, b.y + b.h - 7, 4, 3);
      }
    };

    const render = () => {
      const { ctx, width, height } = view;
      ctx.clearRect(0, 0, width, height);
      const f = toWorld();
      const sh = shake.offset();
      ctx.save();
      ctx.translate(f.ox + sh.x, f.oy + sh.y);
      ctx.scale(f.scale, f.scale);

      // Campo con un leve degradado
      const bg = ctx.createLinearGradient(0, 0, 0, state.h);
      bg.addColorStop(0, '#1d1848');
      bg.addColorStop(1, '#120f2e');
      ctx.fillStyle = bg;
      roundRect(ctx, 0, 0, state.w, state.h, 12);
      ctx.fill();

      for (const b of state.bricks) drawBrick(ctx, b);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px system-ui, sans-serif';
      for (const d of state.drops) {
        const look = DROP_LOOK[d.kind];
        ctx.shadowColor = look.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = look.color;
        ctx.beginPath();
        ctx.arc(d.x, d.y, DROP_RADIUS + Math.sin(t * 10) * 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#14122b';
        ctx.fillText(look.label, d.x, d.y + 1);
      }

      // Pala (se aplasta un instante al golpear)
      const p = state.paddle;
      const sq = squash * 3;
      const grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
      grad.addColorStop(0, '#fff3c4');
      grad.addColorStop(1, '#ffcf3f');
      ctx.fillStyle = grad;
      ctx.shadowColor = '#ffcf3f';
      ctx.shadowBlur = 10 + squash * 14;
      roundRect(ctx, p.x - sq, p.y + sq / 2, p.w + sq * 2, p.h - sq / 2, (p.h - sq / 2) / 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Estela y bolas
      for (const b of state.balls) {
        const tr = trails.get(b) ?? [];
        tr.forEach((pt, i) => {
          ctx.globalAlpha = 0.35 * (1 - i / TRAIL);
          ctx.fillStyle = '#b8f5ff';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, b.r * (1 - i / (TRAIL * 1.5)), 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      particles.draw(ctx);

      if (flash > 0) {
        ctx.fillStyle = `rgba(255,220,160,${flash * 0.8})`;
        ctx.fillRect(0, 0, state.w, state.h);
      }

      if (state.status === 'ready' && !paused) {
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4);
        ctx.fillStyle = '#f4f1ff';
        ctx.font = '600 16px system-ui, sans-serif';
        ctx.fillText('Toca o pulsa espacio para lanzar', state.w / 2, 470);
        ctx.globalAlpha = 1;
      }
      toasts.draw(ctx, state.w / 2, 420, 20);
      ctx.restore();
    };

    const stop = startLoop(update, render);
    return () => {
      stop();
      input.destroy();
      hud.destroy();
      view.destroy();
    };
  },
};
