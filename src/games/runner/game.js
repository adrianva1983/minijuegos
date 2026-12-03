import { createRun, step, score, W, H, GROUND } from './logic.js';
import { createCanvas, fitWorld } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { createParticles, createShake } from '../../core/fx.js';
import { sfx, vibrate } from '../../core/audio.js';

// Paletas del cielo: [arriba, horizonte, colinas lejanas, colinas cercanas, suelo]
const PHASES = [
  ['#3d8be0', '#bfe6ff', '#7fb7d9', '#4f8fb8', '#2b2a5c'], // día
  ['#40306f', '#ff9f43', '#9a4f7a', '#6b3a6b', '#2b2152'], // atardecer
  ['#0e0b26', '#2c2360', '#2c2360', '#211c4a', '#1a1640'], // noche
  ['#3b2a6b', '#ff8fb8', '#6d4f9a', '#4b3a7b', '#241d4f'], // amanecer
];
const PHASE_LEN = 400; // metros por fase

const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, f) => {
  const A = hexToRgb(a), B = hexToRgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * f)).join(',')})`;
};

function palette(distance) {
  const u = (distance / PHASE_LEN) % PHASES.length;
  const i = Math.floor(u);
  const raw = u - i;
  const f = raw < 0.7 ? 0 : (raw - 0.7) / 0.3; // cada fase se mantiene y luego transita
  const a = PHASES[i], b = PHASES[(i + 1) % PHASES.length];
  const night = i === 2 ? 1 - f : i === 1 ? f : 0;
  return { colors: a.map((c, k) => mix(c, b[k], f * f * (3 - 2 * f))), night };
}

function drawRobot(ctx, p, t, alive, squash, spin) {
  const { x, y, w, h } = p;
  const onGround = p.jumps === 0;
  ctx.save();
  ctx.translate(x + w / 2, y + h);
  const rising = !onGround && p.vy < 0;
  const sx = 1 + squash * 0.25 - (rising ? 0.08 : 0);
  const sy = 1 - squash * 0.22 + (rising ? 0.1 : 0);
  ctx.scale(sx, sy);
  if (spin > 0) {
    ctx.translate(0, -h / 2);
    ctx.rotate((1 - spin) * Math.PI * 2);
    ctx.translate(0, h / 2);
  }
  ctx.translate(-w / 2, -h);

  const legSwing = onGround && alive ? Math.sin(t * 22) * 4 : 2;
  ctx.fillStyle = '#2a2550';
  ctx.fillRect(6 + legSwing, h - 8, 6, 8);
  ctx.fillRect(w - 12 - legSwing, h - 8, 6, 8);
  // Cuerpo con brillo
  const g = ctx.createLinearGradient(0, 8, 0, h - 6);
  g.addColorStop(0, '#ffe58a');
  g.addColorStop(1, '#f5b72a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(0, 8, w, h - 14, 7);
  ctx.fill();
  // Visor
  ctx.fillStyle = '#14122b';
  ctx.beginPath();
  ctx.roundRect(4, 12, w - 8, 10, 5);
  ctx.fill();
  const blink = Math.sin(t * 2.3) > 0.97;
  ctx.fillStyle = alive ? '#4be3c1' : '#ff5c7a';
  if (!blink) {
    ctx.fillRect(8, 14, 5, 6);
    ctx.fillRect(w - 13, 14, 5, 6);
  } else {
    ctx.fillRect(8, 17, 5, 2);
    ctx.fillRect(w - 13, 17, 5, 2);
  }
  // Brazo que se balancea
  ctx.fillStyle = '#e0a11e';
  ctx.fillRect(w - 4, 22 + (onGround ? Math.sin(t * 22 + 1) * 2 : -4), 6, 4);
  // Antena
  ctx.strokeStyle = '#ffcf3f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2, 8);
  ctx.lineTo(w / 2 + Math.sin(t * 9) * 2, 0);
  ctx.stroke();
  ctx.fillStyle = '#ff5c7a';
  ctx.beginPath();
  ctx.arc(w / 2 + Math.sin(t * 9) * 2, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBlock(ctx, o) {
  const g = ctx.createLinearGradient(o.x, o.y, o.x + o.w, o.y);
  g.addColorStop(0, '#ff7a93');
  g.addColorStop(1, '#e2405f');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(o.x, o.y, o.w, o.h, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let yy = o.y + 8; yy < o.y + o.h - 4; yy += 10) ctx.fillRect(o.x + 4, yy, o.w - 8, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(o.x + 3, o.y + 3, o.w - 6, 2);
}

function drawDrone(ctx, o, t) {
  const cx = o.x + o.w / 2;
  const bob = Math.sin(t * 6 + o.x * 0.05) * 2;
  ctx.save();
  ctx.translate(0, bob);
  ctx.fillStyle = '#b18cff';
  ctx.beginPath();
  ctx.roundRect(o.x + 6, o.y + 8, o.w - 12, o.h - 8, 6);
  ctx.fill();
  ctx.fillStyle = '#14122b';
  ctx.fillRect(cx - 5, o.y + 13, 10, 5);
  ctx.fillStyle = Math.sin(t * 10) > 0 ? '#ff5c7a' : '#4be3c1';
  ctx.fillRect(cx - 2, o.y + 14, 4, 3);
  ctx.strokeStyle = '#e6dcff';
  ctx.lineWidth = 2;
  const spin = Math.abs(Math.sin(t * 30)) * 9 + 3;
  for (const px of [o.x + 6, o.x + o.w - 6]) {
    ctx.beginPath();
    ctx.moveTo(px - spin, o.y + 4);
    ctx.lineTo(px + spin, o.y + 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCoin(ctx, c, t) {
  const wob = Math.abs(Math.cos(t * 5 + c.x * 0.03));
  ctx.fillStyle = '#ffcf3f';
  ctx.shadowColor = '#ffcf3f';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, Math.max(1.5, c.r * wob), c.r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.ellipse(c.x - c.r * 0.25 * wob, c.y - c.r * 0.25, Math.max(0.8, c.r * 0.3 * wob), c.r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
}

export default {
  id: 'runner',
  title: 'Corredor sin fin',
  description: 'Tu robot corre solo. Salta (¡con doble salto!), esquiva y recoge monedas mientras cae la noche.',
  emoji: '🤖',
  start(root, { exit }) {
    const view = createCanvas(root);
    const input = createInput(root);
    const hud = createHud(root);
    const particles = createParticles();
    const shake = createShake();
    let run = createRun(Date.now() >>> 0);
    if (location.search.includes('debug')) window.__runnerRun = () => run; // solo para pruebas
    let started = false;
    let paused = false;
    let jumpQueued = false;
    let t = 0;
    let squash = 0;
    let spin = 0;
    let dustTimer = 0;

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
        sfx('lose');
        showOverlay(root, {
          title: '¡Choque!',
          text: `Distancia: ${Math.floor(run.distance)} m · Monedas: ${run.coinCount}\nPuntos: ${pts}` +
            (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('runner')}`),
          buttons: [
            { label: 'Correr otra vez', onClick: () => { run = createRun(Date.now() >>> 0); started = false; paused = false; particles.clear(); } },
            { label: 'Volver al menú', onClick: exit },
          ],
        });
      }, 600);
    };

    const handleEvents = () => {
      for (const e of run.events) {
        if (e.type === 'jump') {
          sfx('jump');
          particles.burst(e.x, e.y, { count: 6, color: 'rgba(230,220,255,0.8)', speed: 80, life: 0.3, size: 3, angle: Math.PI, spread: Math.PI });
        } else if (e.type === 'doubleJump') {
          sfx('doubleJump');
          spin = 1;
          particles.burst(e.x, e.y, { count: 10, color: '#4be3c1', speed: 140, life: 0.35, size: 2.5 });
        } else if (e.type === 'land') {
          sfx('land');
          squash = Math.min(1, e.speed / 700);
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
        }
      }
    };

    const update = (dt) => {
      t += dt;
      particles.update(dt);
      shake.update(dt);
      squash = Math.max(0, squash - dt * 5);
      spin = Math.max(0, spin - dt / 0.45);
      if (!started || paused) {
        jumpQueued = false;
        return;
      }
      step(run, dt, jumpQueued);
      jumpQueued = false;
      handleEvents();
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
    };

    const render = () => {
      const { ctx, width, height } = view;
      // En vertical se amplía: se ve menos mundo por delante (≥ 420 px), pero todo es más grande.
      let f = fitWorld(width, height, W, H);
      if (height > width) {
        const scale = Math.min(width / 420, height / H);
        f = { scale, ox: 0, oy: (height - H * scale) / 2 };
      }
      const { colors, night } = palette(run.distance);
      const [skyTop, skyLow, hillFar, hillNear, ground] = colors;
      const sky = ctx.createLinearGradient(0, 0, 0, f.oy + GROUND * f.scale);
      sky.addColorStop(0, skyTop);
      sky.addColorStop(1, skyLow);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      const sh = shake.offset();
      ctx.save();
      ctx.translate(f.ox + sh.x, f.oy + sh.y);
      ctx.scale(f.scale, f.scale);
      const left = -f.ox / f.scale;
      const right = (width - f.ox) / f.scale;
      const top = -f.oy / f.scale;
      const bottom = (height - f.oy) / f.scale;
      const scroll = run.distance * 10;

      // Sol y luna
      const sunX = right - 120, sunY = top + 90;
      if (night < 1) {
        ctx.globalAlpha = 1 - night;
        ctx.fillStyle = '#fff1b0';
        ctx.shadowColor = '#ffe066';
        ctx.shadowBlur = 40;
        ctx.beginPath();
        ctx.arc(sunX, sunY + night * 60, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      if (night > 0) {
        ctx.globalAlpha = night;
        ctx.fillStyle = '#f4f1ff';
        ctx.beginPath();
        ctx.arc(sunX - 40, sunY, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = skyTop;
        ctx.beginPath();
        ctx.arc(sunX - 30, sunY - 6, 20, 0, Math.PI * 2);
        ctx.fill();
        // Estrellas
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 50; i++) {
          const sx = ((i * 97 - scroll * 0.05) % 900 + 900) % 900 + left - 80;
          const tw = 0.5 + 0.5 * Math.sin(t * 3 + i);
          ctx.globalAlpha = night * (0.4 + tw * 0.6);
          ctx.fillRect(sx, top + ((i * 53) % 220), 2, 2);
        }
      }
      ctx.globalAlpha = 1;

      // Colinas en dos capas de paralaje
      ctx.fillStyle = hillFar;
      for (let i = -1; i < 9; i++) {
        const hx = i * 180 - ((scroll * 0.15) % 180) + left;
        ctx.beginPath();
        ctx.ellipse(hx, GROUND, 150, 110 + (i % 3) * 25, 0, Math.PI, 0);
        ctx.fill();
      }
      ctx.fillStyle = hillNear;
      for (let i = -1; i < 9; i++) {
        const hx = i * 160 - ((scroll * 0.35) % 160) + left + 60;
        ctx.beginPath();
        ctx.ellipse(hx, GROUND, 110, 60 + (i % 2) * 25, 0, Math.PI, 0);
        ctx.fill();
      }

      // Suelo
      ctx.fillStyle = '#4be3c1';
      ctx.fillRect(left, GROUND, right - left, 4);
      ctx.fillStyle = ground;
      ctx.fillRect(left, GROUND + 4, right - left, bottom - GROUND);
      ctx.fillStyle = 'rgba(75,227,193,0.25)';
      for (let gx = -(scroll % 40) + Math.floor(left / 40) * 40; gx < right; gx += 40) ctx.fillRect(gx, GROUND + 14, 18, 3);

      // Zona de juego recortada a la anchura del mundo
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, -1000, W, 2000);
      ctx.clip();
      for (const c of run.coins) drawCoin(ctx, c, t);
      for (const o of run.obstacles) (o.kind === 'bird' ? drawDrone(ctx, o, t) : drawBlock(ctx, o));
      ctx.restore();
      particles.draw(ctx);
      drawRobot(ctx, run.player, t, run.alive, squash, spin);

      if (!started) {
        const cx = (left + right) / 2;
        const maxW = (right - left) * 0.9;
        const fit = (text, size, weight) => {
          ctx.font = `${weight} ${size}px system-ui, sans-serif`;
          const w = ctx.measureText(text).width;
          if (w > maxW) ctx.font = `${weight} ${Math.floor((size * maxW) / w)}px system-ui, sans-serif`;
        };
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20,18,43,0.6)';
        ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 4);
        fit('Toca o pulsa espacio para empezar', 22, 800);
        ctx.strokeText('Toca o pulsa espacio para empezar', cx, 150);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('Toca o pulsa espacio para empezar', cx, 150);
        ctx.globalAlpha = 1;
        fit('Salta los bloques · pasa bajo los drones · coge monedas', 15, 600);
        ctx.strokeText('Salta los bloques · pasa bajo los drones · coge monedas', cx, 180);
        ctx.fillStyle = '#f4f1ff';
        ctx.fillText('Salta los bloques · pasa bajo los drones · coge monedas', cx, 180);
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
