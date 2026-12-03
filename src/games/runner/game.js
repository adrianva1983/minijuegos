import { createRun, step, score, W, H, GROUND } from './logic.js';
import { createCanvas, fitWorld } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';

function drawRobot(ctx, p, t, alive) {
  const { x, y, w, h } = p;
  const onGround = p.jumps === 0;
  const legSwing = onGround && alive ? Math.sin(t * 22) * 4 : 2;
  ctx.fillStyle = '#2a2550';
  ctx.fillRect(x + 6 + legSwing, y + h - 8, 6, 8);
  ctx.fillRect(x + w - 12 - legSwing, y + h - 8, 6, 8);
  ctx.fillStyle = '#ffcf3f';
  ctx.beginPath();
  ctx.roundRect(x, y + 8, w, h - 14, 6);
  ctx.fill();
  ctx.fillStyle = '#14122b';
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 13, w - 10, 9, 4);
  ctx.fill();
  ctx.fillStyle = alive ? '#4be3c1' : '#ff5c7a';
  ctx.fillRect(x + 9, y + 15, 4, 5);
  ctx.fillRect(x + w - 13, y + 15, 4, 5);
  ctx.strokeStyle = '#ffcf3f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 8);
  ctx.lineTo(x + w / 2, y);
  ctx.stroke();
  ctx.fillStyle = '#ff5c7a';
  ctx.beginPath();
  ctx.arc(x + w / 2, y, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawBlock(ctx, o) {
  ctx.fillStyle = '#ff5c7a';
  ctx.beginPath();
  ctx.roundRect(o.x, o.y, o.w, o.h, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let yy = o.y + 8; yy < o.y + o.h - 4; yy += 10) ctx.fillRect(o.x + 4, yy, o.w - 8, 3);
}

function drawDrone(ctx, o, t) {
  const cx = o.x + o.w / 2;
  ctx.fillStyle = '#b18cff';
  ctx.beginPath();
  ctx.roundRect(o.x + 6, o.y + 8, o.w - 12, o.h - 8, 6);
  ctx.fill();
  ctx.fillStyle = '#14122b';
  ctx.fillRect(cx - 4, o.y + 13, 8, 5);
  ctx.strokeStyle = '#e6dcff';
  ctx.lineWidth = 2;
  const spin = Math.abs(Math.sin(t * 30)) * 9 + 3;
  for (const px of [o.x + 6, o.x + o.w - 6]) {
    ctx.beginPath();
    ctx.moveTo(px - spin, o.y + 4);
    ctx.lineTo(px + spin, o.y + 4);
    ctx.stroke();
  }
}

export default {
  id: 'runner',
  title: 'Corredor sin fin',
  description: 'Tu robot corre solo. Salta (¡también doble salto!) para esquivar obstáculos cada vez más rápidos.',
  emoji: '🤖',
  start(root, { exit }) {
    const view = createCanvas(root);
    const input = createInput(root);
    const hud = createHud(root);
    let run = createRun(Date.now() >>> 0);
    let started = false;
    let paused = false;
    let jumpQueued = false;
    let t = 0;

    input.onPress(() => {
      if (paused) return;
      if (!started) started = true;
      else jumpQueued = true;
    });

    const gameOver = () => {
      paused = true;
      const pts = score(run);
      const record = saveBest('runner', pts);
      setTimeout(() => {
        showOverlay(root, {
          title: '¡Choque!',
          text: `Distancia: ${pts} m` + (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('runner')} m`),
          buttons: [
            { label: 'Correr otra vez', onClick: () => { run = createRun(Date.now() >>> 0); started = false; paused = false; } },
            { label: 'Volver al menú', onClick: exit },
          ],
        });
      }, 400);
    };

    const update = (dt) => {
      t += dt;
      if (!started || paused) {
        jumpQueued = false;
        return;
      }
      step(run, dt, jumpQueued);
      jumpQueued = false;
      const best = getBest('runner');
      hud.set(best ? `${score(run)} m · Récord ${best} m` : `${score(run)} m`);
      if (!run.alive) gameOver();
    };

    const render = () => {
      const { ctx, width, height } = view;
      // En vertical se amplía: se ve menos mundo por delante (≥ 420 px), pero todo es más grande.
      let f = fitWorld(width, height, W, H);
      if (height > width) {
        const scale = Math.min(width / 420, height / H);
        f = { scale, ox: 0, oy: (height - H * scale) / 2 };
      }
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#1a1640');
      sky.addColorStop(1, '#3b2a6b');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(f.ox, f.oy);
      ctx.scale(f.scale, f.scale);
      const left = -f.ox / f.scale;
      const right = (width - f.ox) / f.scale;
      const bottom = (height - f.oy) / f.scale;
      const scroll = run.distance * 10;

      // Estrellas y colinas en paralaje
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < 40; i++) {
        const sx = ((i * 97 - scroll * 0.05) % 800 + 800) % 800 + left - 80;
        ctx.fillRect(sx, (i * 53) % 200 - 30, 2, 2);
      }
      ctx.fillStyle = '#2c2360';
      for (let i = -1; i < 8; i++) {
        const hx = i * 160 - ((scroll * 0.3) % 160) + left;
        ctx.beginPath();
        ctx.ellipse(hx, GROUND, 120, 70 + (i % 3) * 20, 0, Math.PI, 0);
        ctx.fill();
      }

      // Suelo
      ctx.fillStyle = '#4be3c1';
      ctx.fillRect(left, GROUND, right - left, 4);
      ctx.fillStyle = '#211c4a';
      ctx.fillRect(left, GROUND + 4, right - left, bottom - GROUND);
      ctx.fillStyle = 'rgba(75,227,193,0.25)';
      for (let gx = -((scroll) % 40); gx < right; gx += 40) ctx.fillRect(gx, GROUND + 14, 18, 3);

      // Zona de juego recortada a la anchura del mundo
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, -1000, W, 2000);
      ctx.clip();
      for (const o of run.obstacles) (o.kind === 'bird' ? drawDrone(ctx, o, t) : drawBlock(ctx, o));
      ctx.restore();
      drawRobot(ctx, run.player, t, run.alive);

      if (!started) {
        const cx = (left + right) / 2;
        const maxW = (right - left) * 0.9;
        const fit = (text, size, weight) => {
          ctx.font = `${weight} ${size}px system-ui, sans-serif`;
          const w = ctx.measureText(text).width;
          if (w > maxW) ctx.font = `${weight} ${Math.floor((size * maxW) / w)}px system-ui, sans-serif`;
        };
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f4f1ff';
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4);
        fit('Toca o pulsa espacio para empezar', 22, 700);
        ctx.fillText('Toca o pulsa espacio para empezar', cx, 150);
        ctx.globalAlpha = 1;
        fit('Salta los bloques · pasa por debajo de los drones', 15, 400);
        ctx.fillStyle = '#a9a3d6';
        ctx.fillText('Salta los bloques · pasa por debajo de los drones', cx, 180);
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
