import { createGame, step, W, H, BASKET_Y, BASKET_W } from './logic.js';
import { createCanvas, fitWorld } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { createParticles, createShake } from '../../core/fx.js';
import { sfx, vibrate } from '../../core/audio.js';

const FRUIT_COLORS = ['#ff5c7a', '#ffcf3f', '#b18cff', '#4be3c1', '#ff9f43'];

function drawBasket(ctx, x, t, squash) {
  const w = BASKET_W, h = 46, y = BASKET_Y;
  const s = 1 + squash * 0.12;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, 1 / s);
  // Sombra
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, h + 8, w * 0.55, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cuerpo de mimbre
  ctx.fillStyle = '#c98a4b';
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.lineTo(w / 2, 0);
  ctx.lineTo(w / 2 - 10, h);
  ctx.lineTo(-w / 2 + 10, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#9a6332';
  ctx.lineWidth = 3;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-w / 2 + i * 2.5, (h / 4) * i);
    ctx.lineTo(w / 2 - i * 2.5, (h / 4) * i);
    ctx.stroke();
  }
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * (w / 8), 0);
    ctx.lineTo(i * (w / 8) * 0.78, h);
    ctx.stroke();
  }
  // Borde
  ctx.fillStyle = '#e0a463';
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 5, -6, w + 10, 10, 5);
  ctx.fill();
  ctx.restore();
}

function drawItem(ctx, it, t) {
  ctx.save();
  ctx.translate(it.x, it.y);
  ctx.rotate(Math.sin(t * 2 + it.x) * 0.25 + it.spin * t * 0.1);
  if (it.kind === 'star') {
    ctx.shadowColor = '#ffe066';
    ctx.shadowBlur = 18;
  }
  ctx.font = `${it.r * 2}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(it.emoji, 0, 2);
  ctx.restore();
}

export default {
  id: 'catch',
  title: 'Cesta Loca',
  description: 'Recoge la fruta que cae con tu cesta y esquiva las bombas. Cada vez cae más rápido.',
  emoji: '🧺',
  start(root, { exit }) {
    const view = createCanvas(root);
    const input = createInput(root);
    const hud = createHud(root);
    const particles = createParticles();
    const shake = createShake();
    let game = createGame(Date.now() >>> 0);
    if (location.search.includes('debug')) window.__catchGame = () => game; // solo para pruebas
    let started = false, over = false;
    let t = 0, squash = 0, hurt = 0;
    const pops = []; // textos de puntos que suben

    input.onPress(() => {
      if (!started && !over) started = true;
    });

    const toWorld = (sx) => {
      const f = fitWorld(view.width, view.height, W, H);
      return (sx - f.ox) / f.scale;
    };

    const restart = () => {
      game = createGame(Date.now() >>> 0);
      started = false;
      over = false;
      particles.clear();
      pops.length = 0;
    };

    const gameOver = () => {
      over = true;
      const record = saveBest('catch', game.score);
      setTimeout(() => {
        sfx('lose');
        showOverlay(root, {
          title: '¡Se acabó!',
          text: `Puntos: ${game.score} · Fruta: ${game.caught}\nMejor racha: ${game.best}` +
            (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('catch')}`),
          buttons: [
            { label: 'Otra vez', onClick: restart },
            { label: 'Volver al menú', onClick: exit },
          ],
        });
      }, 700);
    };

    const handleEvents = () => {
      for (const e of game.events) {
        if (e.type === 'catch' || e.type === 'star') {
          sfx(e.type === 'star' ? 'powerup' : 'eat', 0.02);
          squash = 1;
          particles.burst(e.x, e.y, { count: e.type === 'star' ? 18 : 8, color: e.type === 'star' ? '#ffe066' : FRUIT_COLORS[e.combo % FRUIT_COLORS.length], speed: 160, life: 0.45, size: 3, angle: -Math.PI / 2, spread: Math.PI });
          pops.push({ x: e.x, y: e.y - 20, text: `+${e.pts}`, life: 0.8, color: e.type === 'star' ? '#ffe066' : '#ffffff' });
          if (e.type === 'catch' && e.combo > 0 && e.combo % 5 === 0) pops.push({ x: W / 2, y: H * 0.4, text: `¡Racha de ${e.combo}!`, life: 1.1, color: '#4be3c1', big: true });
        } else if (e.type === 'heart') {
          sfx('powerup');
          pops.push({ x: e.x, y: e.y - 20, text: '+❤️', life: 0.9, color: '#ff8fb8' });
        } else if (e.type === 'bomb') {
          sfx('explode');
          vibrate([50, 30, 80]);
          shake.add(14);
          hurt = 1;
          particles.burst(e.x, e.y, { count: 30, color: '#ff9f43', speed: 300, life: 0.7, size: 3.5, gravity: 600 });
          particles.burst(e.x, e.y, { count: 16, color: '#5a5a6e', speed: 200, life: 0.8, size: 4 });
        } else if (e.type === 'miss') {
          sfx('miss');
          vibrate(25);
          hurt = 0.6;
          particles.burst(e.x, e.y, { count: 10, color: '#c9b8ff', speed: 120, life: 0.4, size: 2.5, angle: -Math.PI / 2, spread: 1.4 });
        } else if (e.type === 'over') gameOver();
      }
    };

    const update = (dt) => {
      t += dt;
      particles.update(dt);
      shake.update(dt);
      squash = Math.max(0, squash - dt * 6);
      hurt = Math.max(0, hurt - dt * 2);
      for (const p of pops) { p.life -= dt; p.y -= dt * 50; }
      for (let i = pops.length - 1; i >= 0; i--) if (pops[i].life <= 0) pops.splice(i, 1);
      if (!started || over) return;
      const left = input.isKey('ArrowLeft') || input.isKey('KeyA');
      const right = input.isKey('ArrowRight') || input.isKey('KeyD');
      const dir = (right ? 1 : 0) - (left ? 1 : 0);
      // El ratón manda aunque no esté pulsado; el dedo, solo mientras toca la pantalla.
      const follow = !dir && input.pointer.moved && (input.pointer.down || input.pointer.type === 'mouse');
      step(game, dt, follow ? { targetX: toWorld(input.pointer.x) } : { dir });
      handleEvents();
      hud.set(`${game.score} pts · ${'❤️'.repeat(Math.max(0, game.lives))}${game.combo >= 3 ? ` · racha ${game.combo}` : ''}`);
    };

    const render = () => {
      const { ctx, width, height } = view;
      const f = fitWorld(width, height, W, H);
      // Cielo que se va poniendo rojizo según avanza la partida
      const k = Math.min(1, game.time / 120);
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, k < 0.5 ? '#4aa3ff' : '#5a4fcf');
      sky.addColorStop(1, k < 0.5 ? '#c9ecff' : '#ffb38a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      const sh = shake.offset();
      ctx.save();
      ctx.translate(f.ox + sh.x, f.oy + sh.y);
      ctx.scale(f.scale, f.scale);
      const left = -f.ox / f.scale, right = (width - f.ox) / f.scale, bottom = (height - f.oy) / f.scale;
      // Sol y nubes
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(W - 70, 90 + k * 60, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 170 + t * (8 + i * 3)) % (right - left + 200)) + left - 100;
        const cy = 60 + i * 55;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 40, 14, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 22, cy - 8, 26, 14, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Árboles al fondo y hierba
      ctx.fillStyle = '#6fbf73';
      for (let i = -2; i < 8; i++) {
        ctx.beginPath();
        ctx.ellipse(i * 90 + 30, BASKET_Y + 40, 70, 55, 0, Math.PI, 0);
        ctx.fill();
      }
      ctx.fillStyle = '#4caf50';
      ctx.fillRect(left, BASKET_Y + 40, right - left, bottom - BASKET_Y);
      ctx.fillStyle = '#43a047';
      for (let x = Math.floor(left / 24) * 24; x < right; x += 24) ctx.fillRect(x, BASKET_Y + 48 + ((x / 24) % 2) * 6, 10, 4);

      for (const it of game.items) drawItem(ctx, it, t);
      drawBasket(ctx, game.basket.x, t, squash);
      particles.draw(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const p of pops) {
        ctx.globalAlpha = Math.min(1, p.life * 2);
        ctx.font = `900 ${p.big ? 30 : 20}px system-ui, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20,18,43,0.7)';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      }
      ctx.globalAlpha = 1;
      if (!started) {
        ctx.font = '800 24px system-ui, sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(20,18,43,0.6)';
        ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 4);
        ctx.strokeText('Toca para empezar', W / 2, H * 0.38);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('Toca para empezar', W / 2, H * 0.38);
        ctx.globalAlpha = 1;
        ctx.font = '600 16px system-ui, sans-serif';
        for (const [i, line] of ['Mueve la cesta con el dedo, el ratón o las flechas', 'Coge la fruta 🍎 · ⭐ vale 50 · ❤️ da una vida', 'Las bombas 💣 y la fruta perdida quitan vida'].entries()) {
          ctx.strokeText(line, W / 2, H * 0.45 + i * 26);
          ctx.fillStyle = '#f4f1ff';
          ctx.fillText(line, W / 2, H * 0.45 + i * 26);
        }
      }
      ctx.restore();
      if (hurt > 0) {
        ctx.fillStyle = `rgba(255,60,90,${hurt * 0.25})`;
        ctx.fillRect(0, 0, width, height);
      }
    };

    const stop = startLoop(update, render);
    return () => {
      stop();
      input.destroy();
      hud.destroy();
      view.destroy();
      if (location.search.includes('debug')) delete window.__catchGame;
    };
  },
};
