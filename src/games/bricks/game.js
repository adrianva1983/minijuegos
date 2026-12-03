import { createGame, step, nextLevel, DROP_RADIUS } from './logic.js';
import { createCanvas, fitWorld } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';

const DROP_LOOK = {
  wide: { color: '#4be3c1', label: '↔' },
  multi: { color: '#b18cff', label: '✦' },
  life: { color: '#ff5c7a', label: '♥' },
};
const TOP_UI = 64; // espacio para el botón de menú y el marcador

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export default {
  id: 'bricks',
  title: 'Rompebloques',
  description: 'Mueve la pala, rebota la bola y rompe todos los ladrillos. Atrapa las mejoras que caen.',
  emoji: '🧱',
  start(root, { exit }) {
    const view = createCanvas(root);
    const input = createInput(root);
    const hud = createHud(root);
    let state = createGame(0, (Date.now() & 0xffff) + 1);
    let paused = false;
    let launchQueued = false;
    let targetX = state.w / 2;
    let usingKeys = false;
    let pointerSeen = false; // no seguir al puntero hasta que se mueva o toque
    let t = 0;

    const toWorld = () => {
      const f = fitWorld(view.width, view.height - TOP_UI, state.w, state.h);
      return { ...f, oy: f.oy + TOP_UI };
    };

    input.onPress(() => {
      if (!paused) launchQueued = true;
    });

    const endOverlay = () => {
      paused = true;
      const record = saveBest('bricks', state.score);
      showOverlay(root, {
        title: 'Fin de la partida',
        text: `Puntos: ${state.score}` + (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('bricks')}`),
        buttons: [
          { label: 'Jugar otra vez', onClick: () => { state = createGame(0, (Date.now() & 0xffff) + 1); paused = false; } },
          { label: 'Volver al menú', onClick: exit },
        ],
      });
    };

    const clearedOverlay = () => {
      paused = true;
      saveBest('bricks', state.score);
      showOverlay(root, {
        title: '¡Nivel completado!',
        text: `Puntos: ${state.score}`,
        buttons: [{ label: 'Siguiente nivel', onClick: () => { state = nextLevel(state); paused = false; } }],
      });
    };

    const update = (dt) => {
      t += dt;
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
      hud.set(`Nivel ${state.level + 1} · ${'♥'.repeat(state.lives)} · ${state.score} pts`);
      if (state.status === 'lost') endOverlay();
      else if (state.status === 'cleared') clearedOverlay();
    };

    const render = () => {
      const { ctx, width, height } = view;
      ctx.clearRect(0, 0, width, height);
      const f = toWorld();
      ctx.save();
      ctx.translate(f.ox, f.oy);
      ctx.scale(f.scale, f.scale);

      // Campo
      ctx.fillStyle = '#17143a';
      roundRect(ctx, 0, 0, state.w, state.h, 12);
      ctx.fill();

      for (const b of state.bricks) {
        ctx.fillStyle = b.color;
        roundRect(ctx, b.x, b.y, b.w, b.h, 4);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(b.x + 3, b.y + 3, b.w - 6, 3);
        if (b.maxHp > 1) {
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          for (let i = 0; i < b.hp; i++) ctx.fillRect(b.x + b.w / 2 - (b.hp * 6) / 2 + i * 6 + 1, b.y + b.h - 6, 4, 3);
        }
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px system-ui, sans-serif';
      for (const d of state.drops) {
        const look = DROP_LOOK[d.kind];
        ctx.fillStyle = look.color;
        ctx.beginPath();
        ctx.arc(d.x, d.y, DROP_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#14122b';
        ctx.fillText(look.label, d.x, d.y + 1);
      }

      const p = state.paddle;
      const grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
      grad.addColorStop(0, '#fff3c4');
      grad.addColorStop(1, '#ffcf3f');
      ctx.fillStyle = grad;
      roundRect(ctx, p.x, p.y, p.w, p.h, p.h / 2);
      ctx.fill();

      for (const b of state.balls) {
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      if (state.status === 'ready' && !paused) {
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4);
        ctx.fillStyle = '#f4f1ff';
        ctx.font = '600 16px system-ui, sans-serif';
        ctx.fillText('Toca o pulsa espacio para lanzar', state.w / 2, 470);
        ctx.globalAlpha = 1;
      }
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
