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
const SIDE_UI = 220; // ancho libre a cada lado a partir del cual los botones y el marcador no tapan el tablero
const EDGE = 4;
const TRAIL = 8;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// ---- Gráficos (rediseñados con Gemini): fondo, halos y degradados cacheados ----
const gfx = { bg: null, bgKey: '', halos: new Map(), grads: new WeakMap() };

const makeCanvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
};

/** Halo radial de un color, hecho una vez (sustituye a shadowBlur, que es lento en móviles). */
const getHaloSprite = (color, radius) => {
  const r = Math.ceil(radius);
  const key = `${color}_${r}`;
  let sprite = gfx.halos.get(key);
  if (sprite) return sprite;
  const size = r * 2;
  sprite = makeCanvas(size, size);
  const g = sprite.getContext('2d');
  let rgb = '255,255,255';
  if (color.startsWith('#')) {
    let hex = color.slice(1);
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
    const num = parseInt(hex, 16);
    if (!Number.isNaN(num)) rgb = `${(num >> 16) & 255},${(num >> 8) & 255},${num & 255}`;
  }
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, `rgba(${rgb}, 0.85)`);
  grad.addColorStop(0.35, `rgba(${rgb}, 0.4)`);
  grad.addColorStop(0.7, `rgba(${rgb}, 0.12)`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  gfx.halos.set(key, sprite);
  return sprite;
};

/** Degradado vertical de 0 a h, cacheado por lienzo (se usa con ctx.translate al ladrillo). */
const getVGradient = (ctx, key, h, stops) => {
  let m = gfx.grads.get(ctx);
  if (!m) gfx.grads.set(ctx, (m = new Map()));
  const k = `${key}_${h}`;
  let g = m.get(k);
  if (!g) {
    g = ctx.createLinearGradient(0, 0, 0, h);
    for (const [o, c] of stops) g.addColorStop(o, c);
    m.set(k, g);
  }
  return g;
};

/** Fondo del campo (degradados, rejilla y marco), dibujado una vez a la resolución de la pantalla. */
const getBgCanvas = (w, h, scale) => {
  const s = Math.min(3, Math.max(1, Math.round(scale * 4) / 4));
  const key = `${w}x${h}@${s}`;
  if (gfx.bg && gfx.bgKey === key) return gfx.bg;
  const c = makeCanvas(w * s, h * s);
  const g = c.getContext('2d');
  g.scale(s, s);
  g.beginPath();
  g.roundRect(0, 0, w, h, 14);
  g.clip();

  const base = g.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#141136');
  base.addColorStop(0.55, '#1b1647');
  base.addColorStop(1, '#0d0b24');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  const topGlow = g.createRadialGradient(w * 0.5, h * 0.18, 10, w * 0.5, h * 0.18, w * 0.85);
  topGlow.addColorStop(0, 'rgba(98, 70, 234, 0.22)');
  topGlow.addColorStop(1, 'rgba(98, 70, 234, 0)');
  g.fillStyle = topGlow;
  g.fillRect(0, 0, w, h);
  const bottomGlow = g.createRadialGradient(w * 0.5, h * 0.96, 5, w * 0.5, h * 0.96, w * 0.65);
  bottomGlow.addColorStop(0, 'rgba(255, 207, 63, 0.10)');
  bottomGlow.addColorStop(1, 'rgba(255, 207, 63, 0)');
  g.fillStyle = bottomGlow;
  g.fillRect(0, 0, w, h);

  // Rejilla sutil con puntitos en los cruces
  const step = 24;
  g.strokeStyle = 'rgba(255, 255, 255, 0.032)';
  g.lineWidth = 1;
  g.beginPath();
  for (let x = step; x < w; x += step) {
    g.moveTo(x + 0.5, 0);
    g.lineTo(x + 0.5, h);
  }
  for (let y = step; y < h; y += step) {
    g.moveTo(0, y + 0.5);
    g.lineTo(w, y + 0.5);
  }
  g.stroke();
  g.fillStyle = 'rgba(184, 245, 255, 0.075)';
  for (let x = step; x < w; x += step * 2) {
    for (let y = step; y < h; y += step * 2) g.fillRect(x, y, 1.5, 1.5);
  }

  // Línea de peligro bajo la pala
  g.strokeStyle = 'rgba(255, 95, 126, 0.18)';
  g.setLineDash([4, 4]);
  g.beginPath();
  g.moveTo(16, 618);
  g.lineTo(w - 16, 618);
  g.stroke();
  g.setLineDash([]);

  // Marco interior
  g.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(1, 1, w - 2, h - 2, 13);
  g.stroke();

  gfx.bg = c;
  gfx.bgKey = key;
  return c;
};

/** Grietas de un ladrillo dañado (más cuanto menos vida le queda). */
const drawBrickCracks = (ctx, b, damageRatio) => {
  ctx.save();
  roundRect(ctx, b.x, b.y, b.w, b.h, 4);
  ctx.clip();
  const seed = ((Math.floor(b.x) * 73 + Math.floor(b.y) * 37) % 100) / 100;
  const cx = b.x + b.w * (0.28 + seed * 0.44);
  const cy = b.y + b.h * 0.45;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lines = (off) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + off);
    ctx.lineTo(cx - b.w * 0.14, b.y + 1 + off);
    ctx.moveTo(cx, cy + off);
    ctx.lineTo(cx + b.w * 0.18, b.y + b.h - 1 + off);
    if (damageRatio > 0.5) {
      ctx.moveTo(cx - b.w * 0.06, cy - b.h * 0.1 + off);
      ctx.lineTo(cx - b.w * 0.28, b.y + b.h * 0.75 + off);
      ctx.moveTo(cx + b.w * 0.08, cy + b.h * 0.12 + off);
      ctx.lineTo(cx + b.w * 0.32, b.y + b.h * 0.25 + off);
    }
    ctx.stroke();
  };
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.6;
  lines(0.8);
  ctx.strokeStyle = 'rgba(18, 12, 36, 0.72)';
  ctx.lineWidth = 1.25;
  lines(0);
  ctx.restore();
};

const METAL_STOPS = [[0, '#dfe3f7'], [0.45, '#989ec4'], [0.55, '#7a80a8'], [1, '#52567a']];
const VOLUME_STOPS = [[0, 'rgba(255, 255, 255, 0.34)'], [0.28, 'rgba(255, 255, 255, 0.06)'], [0.75, 'rgba(0, 0, 0, 0.08)'], [1, 'rgba(0, 0, 0, 0.30)']];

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

    // Si a los lados del tablero sobra sitio para los botones y el marcador (móvil en horizontal),
    // el tablero usa toda la altura; si no, deja la franja de arriba para ellos.
    const toWorld = () => {
      const full = fitWorld(view.width, view.height - 2 * EDGE, state.w, state.h);
      const top = full.ox >= SIDE_UI ? EDGE : TOP_UI;
      const f = top === EDGE ? full : fitWorld(view.width, view.height - TOP_UI, state.w, state.h);
      return { ...f, oy: f.oy + top };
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
      const r = 4;
      // Sombra para dar profundidad
      ctx.fillStyle = 'rgba(7, 5, 20, 0.45)';
      roundRect(ctx, b.x, b.y + 2.5, b.w, b.h, r);
      ctx.fill();

      if (b.kind === 'metal') {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.fillStyle = getVGradient(ctx, 'metal', b.h, METAL_STOPS);
        roundRect(ctx, 0, 0, b.w, b.h, r);
        ctx.fill();
        ctx.restore();
        // Reflejo metálico en diagonal
        ctx.save();
        roundRect(ctx, b.x, b.y, b.w, b.h, r);
        ctx.clip();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.beginPath();
        ctx.moveTo(b.x + b.w * 0.18, b.y);
        ctx.lineTo(b.x + b.w * 0.42, b.y);
        ctx.lineTo(b.x + b.w * 0.26, b.y + b.h);
        ctx.lineTo(b.x + b.w * 0.02, b.y + b.h);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1;
        roundRect(ctx, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, r);
        ctx.stroke();
        // Remaches con brillo
        for (const [dx, dy] of [[4.5, 4.5], [b.w - 4.5, 4.5], [4.5, b.h - 4.5], [b.w - 4.5, b.h - 4.5]]) {
          ctx.fillStyle = '#333654';
          ctx.beginPath();
          ctx.arc(b.x + dx, b.y + dy, 1.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
          ctx.beginPath();
          ctx.arc(b.x + dx - 0.5, b.y + dy - 0.5, 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }

      // Aura del explosivo que late (sprite cacheado)
      if (b.kind === 'explosive') {
        const pulse = 0.5 + 0.5 * Math.sin(t * 9);
        const halo = getHaloSprite('#ff9f43', Math.max(b.w, b.h) * 0.85);
        ctx.save();
        ctx.globalAlpha = 0.38 + pulse * 0.42;
        const hw = b.w * (1.35 + pulse * 0.25);
        const hh = b.h * (1.8 + pulse * 0.35);
        ctx.drawImage(halo, b.x + b.w / 2 - hw / 2, b.y + b.h / 2 - hh / 2, hw, hh);
        ctx.restore();
      }

      // Cuerpo con volumen: luz arriba, sombra abajo
      ctx.fillStyle = b.color;
      roundRect(ctx, b.x, b.y, b.w, b.h, r);
      ctx.fill();
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = getVGradient(ctx, 'volume', b.h, VOLUME_STOPS);
      roundRect(ctx, 0, 0, b.w, b.h, r);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      roundRect(ctx, b.x + 2.5, b.y + 2, b.w - 5, 2.5, 1.2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1;
      roundRect(ctx, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, r);
      ctx.stroke();

      if (b.hp < b.maxHp) drawBrickCracks(ctx, b, (b.maxHp - b.hp) / Math.max(1, b.maxHp - 1));

      if (b.kind === 'explosive') {
        const pulse = 0.5 + 0.5 * Math.sin(t * 9);
        ctx.fillStyle = 'rgba(42, 21, 0, 0.28)';
        ctx.fillRect(b.x + 3, b.y + 3, 4, b.h - 6);
        ctx.fillRect(b.x + b.w - 7, b.y + 3, 4, b.h - 6);
        ctx.fillStyle = `rgba(255, 248, 220, ${0.75 + pulse * 0.25})`;
        ctx.beginPath();
        ctx.arc(b.x + b.w / 2, b.y + b.h / 2, 6.2 + pulse * 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a1500';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✸', b.x + b.w / 2, b.y + b.h / 2 + 0.5);
      } else if (b.maxHp > 1) {
        // Indicadores de la vida que le queda
        const pipW = 5, gap = 2.5;
        const totalW = b.maxHp * pipW + (b.maxHp - 1) * gap;
        const startX = b.x + (b.w - totalW) / 2;
        const py = b.y + b.h - 5.5;
        for (let i = 0; i < b.maxHp; i++) {
          ctx.fillStyle = i < b.hp ? 'rgba(255, 255, 255, 0.85)' : 'rgba(15, 12, 32, 0.42)';
          roundRect(ctx, startX + i * (pipW + gap), py, pipW, 2.5, 1);
          ctx.fill();
        }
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

      ctx.drawImage(getBgCanvas(state.w, state.h, f.scale * (window.devicePixelRatio || 1)), 0, 0, state.w, state.h);

      for (const b of state.bricks) drawBrick(ctx, b);

      // Premios: cápsulas con halo, brillo e icono
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const d of state.drops) {
        const look = DROP_LOOK[d.kind];
        const bob = Math.sin(t * 8 + d.y * 0.05) * 0.8;
        const rx = DROP_RADIUS * 1.42 + bob;
        const ry = DROP_RADIUS * 0.96 + bob * 0.5;
        const capW = rx * 2, capH = ry * 2, capR = ry;
        const halo = getHaloSprite(look.color, DROP_RADIUS * 2.2);
        ctx.globalAlpha = 0.55 + 0.2 * Math.sin(t * 10);
        ctx.drawImage(halo, d.x - halo.width / 2, d.y - halo.height / 2);
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(8, 6, 22, 0.48)';
        roundRect(ctx, d.x - rx, d.y - ry + 2.5, capW, capH, capR);
        ctx.fill();
        ctx.fillStyle = look.color;
        roundRect(ctx, d.x - rx, d.y - ry, capW, capH, capR);
        ctx.fill();
        const capGrad = ctx.createLinearGradient(0, d.y - ry, 0, d.y + ry);
        capGrad.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
        capGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.05)');
        capGrad.addColorStop(1, 'rgba(0, 0, 0, 0.32)');
        ctx.fillStyle = capGrad;
        roundRect(ctx, d.x - rx, d.y - ry, capW, capH, capR);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = 1.2;
        roundRect(ctx, d.x - rx + 0.5, d.y - ry + 0.5, capW - 1, capH - 1, capR);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        roundRect(ctx, d.x - rx * 0.55, d.y - ry + 2, rx * 1.1, 2, 1);
        ctx.fill();
        ctx.fillStyle = 'rgba(16, 14, 36, 0.85)';
        roundRect(ctx, d.x - rx + 3.5, d.y - ry + 3.5, capW - 7, capH - 7, capR - 2.5);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.fillText(look.label, d.x, d.y + 0.5);
      }

      // Pala pulida con topes laterales (se aplasta un instante al golpear)
      const p = state.paddle;
      const sq = squash * 3;
      const px = p.x - sq, py = p.y + sq / 2, pw = p.w + sq * 2, ph = p.h - sq / 2, pr = ph / 2;
      ctx.globalAlpha = 0.35 + squash * 0.45;
      ctx.drawImage(getHaloSprite('#ffcf3f', 36), px - 14, py + ph / 2 - 22, pw + 28, 44);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(6, 4, 18, 0.55)';
      roundRect(ctx, px, py + 3, pw, ph, pr);
      ctx.fill();
      const grad = ctx.createLinearGradient(0, py, 0, py + ph);
      grad.addColorStop(0, '#fff9db');
      grad.addColorStop(0.35, '#ffe066');
      grad.addColorStop(0.75, '#f59f00');
      grad.addColorStop(1, '#c97200');
      ctx.fillStyle = grad;
      roundRect(ctx, px, py, pw, ph, pr);
      ctx.fill();
      ctx.save();
      roundRect(ctx, px, py, pw, ph, pr);
      ctx.clip();
      const capSize = Math.min(13, pw * 0.22);
      ctx.fillStyle = '#2b2559';
      ctx.fillRect(px, py, capSize, ph);
      ctx.fillRect(px + pw - capSize, py, capSize, ph);
      ctx.fillStyle = '#70e4ff';
      ctx.fillRect(px + capSize - 2.5, py, 2.5, ph);
      ctx.fillRect(px + pw - capSize, py, 2.5, ph);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      roundRect(ctx, px + capSize + 4, py + 1.8, pw - (capSize + 4) * 2, Math.max(2, ph * 0.26), 1.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.1;
      roundRect(ctx, px + 0.5, py + 0.5, pw - 1, ph - 1, pr);
      ctx.stroke();
      ctx.restore();

      // Bolas con estela en forma de cinta y aura
      const ballHalo = getHaloSprite('#7be8ff', 22);
      for (const b of state.balls) {
        const tr = trails.get(b) ?? [];
        if (tr.length > 1) {
          ctx.lineCap = 'round';
          for (let i = tr.length - 1; i >= 1; i--) {
            const p0 = tr[i], p1 = tr[i - 1];
            const ratio = 1 - i / tr.length;
            ctx.strokeStyle = i < 3 ? 'rgba(220, 252, 255, 0.55)' : 'rgba(94, 219, 255, 0.38)';
            ctx.globalAlpha = ratio * 0.55;
            ctx.lineWidth = Math.max(1.5, b.r * 1.85 * ratio);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        const auraSize = b.r * 4.4;
        ctx.globalAlpha = 0.75;
        ctx.drawImage(ballHalo, b.x - auraSize / 2, b.y - auraSize / 2, auraSize, auraSize);
        ctx.globalAlpha = 1;
        const ballGrad = ctx.createRadialGradient(b.x - b.r * 0.32, b.y - b.r * 0.35, b.r * 0.1, b.x, b.y, b.r);
        ballGrad.addColorStop(0, '#ffffff');
        ballGrad.addColorStop(0.6, '#e3fbff');
        ballGrad.addColorStop(1, '#79d8f5');
        ctx.fillStyle = ballGrad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }

      particles.draw(ctx);

      if (flash > 0) {
        ctx.fillStyle = `rgba(255,220,160,${flash * 0.8})`;
        ctx.fillRect(0, 0, state.w, state.h);
      }

      if (state.status === 'ready' && !paused) {
        ctx.save();
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * 4);
        ctx.fillStyle = 'rgba(13, 11, 36, 0.72)';
        roundRect(ctx, state.w / 2 - 134, 454, 268, 32, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(184, 245, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#f4f1ff';
        ctx.font = '600 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Toca o pulsa espacio para lanzar', state.w / 2, 470);
        ctx.restore();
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
