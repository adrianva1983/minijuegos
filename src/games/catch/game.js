import { createGame, step, W, H, BASKET_Y, BASKET_W, LIVES } from './logic.js';
import { createLevel, stepLevel, levelStars, levelPoints, missionText, missionProgress, basketWidth, POWER_EMOJI } from './level-logic.js';
import { WORLDS, LEVELS, BOSS_NAMES } from './levels.js';
import { drawBoss, drawBossBar } from './boss-draw.js';
import { createProgress } from '../../core/progress.js';
import { createCanvas, fitWorld } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { createParticles, createShake } from '../../core/fx.js';
import { sfx, vibrate } from '../../core/audio.js';

const FRUIT_COLORS = ['#ff5c7a', '#ffcf3f', '#b18cff', '#4be3c1', '#ff9f43'];

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function createSkySprites() {
  const day = makeCanvas(2, 256);
  const dCtx = day.getContext('2d');
  const dGrad = dCtx.createLinearGradient(0, 0, 0, 256);
  dGrad.addColorStop(0, '#3a9bff');
  dGrad.addColorStop(0.55, '#82d1ff');
  dGrad.addColorStop(1, '#d8f3ff');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 2, 256);

  const sunset = makeCanvas(2, 256);
  const sCtx = sunset.getContext('2d');
  const sGrad = sCtx.createLinearGradient(0, 0, 0, 256);
  sGrad.addColorStop(0, '#46389c');
  sGrad.addColorStop(0.5, '#b65b8c');
  sGrad.addColorStop(0.85, '#ff9d72');
  sGrad.addColorStop(1, '#ffd08a');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 2, 256);

  const night = makeCanvas(2, 256);
  const nCtx = night.getContext('2d');
  const nGrad = nCtx.createLinearGradient(0, 0, 0, 256);
  nGrad.addColorStop(0, '#0b0a24');
  nGrad.addColorStop(0.6, '#1e1b4f');
  nGrad.addColorStop(1, '#3a3170');
  nCtx.fillStyle = nGrad;
  nCtx.fillRect(0, 0, 2, 256);

  return { day, sunset, night };
}

function createGlowSprite(inner, mid, size = 64) {
  const c = makeCanvas(size, size);
  const gCtx = c.getContext('2d');
  const r = size / 2;
  const g = gCtx.createRadialGradient(r, r, r * 0.08, r, r, r);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, mid);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  gCtx.fillStyle = g;
  gCtx.fillRect(0, 0, size, size);
  return c;
}

function createSunSprite() {
  const size = 180;
  const c = makeCanvas(size, size);
  const sCtx = c.getContext('2d');
  const cx = size / 2;
  const halo = sCtx.createRadialGradient(cx, cx, 24, cx, cx, 88);
  halo.addColorStop(0, 'rgba(255, 246, 190, 0.9)');
  halo.addColorStop(0.45, 'rgba(255, 224, 120, 0.35)');
  halo.addColorStop(1, 'rgba(255, 200, 90, 0)');
  sCtx.fillStyle = halo;
  sCtx.beginPath();
  sCtx.arc(cx, cx, 88, 0, Math.PI * 2);
  sCtx.fill();

  sCtx.fillStyle = 'rgba(255, 244, 184, 0.55)';
  sCtx.beginPath();
  sCtx.arc(cx, cx, 42, 0, Math.PI * 2);
  sCtx.fill();

  sCtx.fillStyle = '#fff5c8';
  sCtx.beginPath();
  sCtx.arc(cx, cx, 32, 0, Math.PI * 2);
  sCtx.fill();
  return c;
}

function drawTree(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // Tronco con pequeña rama
  ctx.fillStyle = '#7b5034';
  ctx.beginPath();
  ctx.moveTo(-6, 4);
  ctx.lineTo(-4, -36);
  ctx.lineTo(4, -36);
  ctx.lineTo(7, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#946546';
  ctx.fillRect(-3, -34, 3, 36);
  // Copa con volumen en tres tonos planos
  ctx.fillStyle = '#388747';
  ctx.beginPath();
  ctx.arc(0, -48, 24, 0, Math.PI * 2);
  ctx.arc(-16, -40, 16, 0, Math.PI * 2);
  ctx.arc(17, -41, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#4ea65a';
  ctx.beginPath();
  ctx.arc(-2, -52, 21, 0, Math.PI * 2);
  ctx.arc(-15, -43, 13, 0, Math.PI * 2);
  ctx.arc(14, -44, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6ec473';
  ctx.beginPath();
  ctx.arc(-6, -58, 13, 0, Math.PI * 2);
  ctx.arc(8, -53, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function createLandscapeLayers() {
  const layerW = 1200;
  const originX = 400; // cubre [-400 .. W + 400] en mundo lógico

  // Colinas lejanas
  const far = makeCanvas(layerW, 200);
  const fCtx = far.getContext('2d');
  fCtx.fillStyle = '#7ec89e';
  fCtx.beginPath();
  fCtx.moveTo(0, 200);
  fCtx.lineTo(0, 115);
  for (let x = 0; x <= layerW; x += 150) {
    const peak = 68 + Math.sin(x * 0.012) * 26;
    fCtx.quadraticCurveTo(x + 75, peak, x + 150, 110 + Math.cos(x * 0.01) * 14);
  }
  fCtx.lineTo(layerW, 200);
  fCtx.closePath();
  fCtx.fill();

  // Colinas medias + árboles con volumen
  const mid = makeCanvas(layerW, 220);
  const mCtx = mid.getContext('2d');
  mCtx.fillStyle = '#5bb567';
  mCtx.beginPath();
  mCtx.moveTo(0, 220);
  mCtx.lineTo(0, 145);
  for (let x = 0; x <= layerW; x += 120) {
    const peak = 112 + Math.cos(x * 0.018 + 1) * 18;
    mCtx.quadraticCurveTo(x + 60, peak, x + 120, 145 + Math.sin(x * 0.015) * 10);
  }
  mCtx.lineTo(layerW, 220);
  mCtx.closePath();
  mCtx.fill();

  for (let x = 40; x < layerW - 40; x += 108) {
    const jitter = Math.sin(x * 0.7) * 14;
    const baseY = 152 + Math.cos(x * 0.02) * 8;
    const sc = 0.85 + ((Math.abs(Math.sin(x * 1.3)) * 0.35));
    drawTree(mCtx, x + jitter, baseY, sc);
  }

  return { far, mid, originX, layerW };
}

function drawCloud(ctx, cx, cy, scale, k) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  // Sombra suave inferior que se tiñe cálida al atardecer
  ctx.fillStyle = k > 0.4 ? 'rgba(255, 222, 208, 0.82)' : 'rgba(225, 243, 255, 0.85)';
  ctx.beginPath();
  ctx.roundRect(-42, -4, 84, 20, 10);
  ctx.fill();
  // Copos esponjosos
  ctx.fillStyle = k > 0.5 ? 'rgba(255, 246, 240, 0.92)' : 'rgba(255, 255, 255, 0.93)';
  ctx.beginPath();
  ctx.arc(-22, 0, 15, 0, Math.PI * 2);
  ctx.arc(-4, -9, 20, 0, Math.PI * 2);
  ctx.arc(17, -4, 16, 0, Math.PI * 2);
  ctx.arc(31, 3, 12, 0, Math.PI * 2);
  ctx.arc(-33, 4, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBasket(ctx, x, t, squash, w = BASKET_W) {
  const h = 46, y = BASKET_Y;
  const s = 1 + squash * 0.12;
  ctx.save();
  ctx.translate(x, y);
  // Sombra en el suelo
  ctx.fillStyle = 'rgba(20, 35, 18, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, h + 8, (w * 0.54) * s, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(s, 1 / s);

  // Asas laterales de mimbre
  ctx.strokeStyle = '#9b5e29';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * (w / 2 - 1), 10, 11, side < 0 ? Math.PI * 0.55 : -Math.PI * 0.45, side < 0 ? Math.PI * 1.45 : Math.PI * 0.45);
    ctx.stroke();
    ctx.strokeStyle = '#d99a58';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#9b5e29';
    ctx.lineWidth = 6;
  }

  // Interior oscuro visible en la parte superior
  ctx.fillStyle = '#683c19';
  ctx.beginPath();
  ctx.ellipse(0, -1, w / 2 - 2, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cuerpo de mimbre con silueta redondeada en la base
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.lineTo(w / 2, 0);
  ctx.lineTo(w / 2 - 9, h - 8);
  ctx.quadraticCurveTo(w / 2 - 11, h, w / 2 - 20, h);
  ctx.lineTo(-w / 2 + 20, h);
  ctx.quadraticCurveTo(-w / 2 + 11, h, -w / 2 + 9, h - 8);
  ctx.closePath();
  ctx.fillStyle = '#c88746';
  ctx.fill();
  ctx.clip();

  // Sombreado lateral plano para dar volumen
  ctx.fillStyle = 'rgba(110, 58, 18, 0.18)';
  ctx.fillRect(w * 0.16, 0, w * 0.4, h);
  ctx.fillStyle = 'rgba(255, 224, 175, 0.16)';
  ctx.fillRect(-w * 0.45, 0, w * 0.28, h);

  // Trenzado de mimbre alternado
  const rows = 4;
  const rowH = h / rows;
  for (let r = 0; r < rows; r++) {
    const ry = r * rowH;
    // Línea divisoria horizontal
    ctx.fillStyle = '#945a26';
    ctx.fillRect(-w / 2, ry + rowH - 2, w, 2);
    // Piezas entrelazadas
    const stepW = 14;
    const offset = (r % 2) * (stepW / 2);
    for (let wx = -w / 2 - stepW; wx < w / 2 + stepW; wx += stepW) {
      ctx.fillStyle = '#df9f5d';
      ctx.beginPath();
      ctx.roundRect(wx + offset + 1.5, ry + 2, stepW - 3, rowH - 5, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 232, 194, 0.32)';
      ctx.fillRect(wx + offset + 3, ry + 3, stepW - 6, 2);
    }
  }
  ctx.restore();

  // Contorno suave del cuerpo
  ctx.strokeStyle = '#8b5322';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.lineTo(w / 2, 0);
  ctx.lineTo(w / 2 - 9, h - 8);
  ctx.quadraticCurveTo(w / 2 - 11, h, w / 2 - 20, h);
  ctx.lineTo(-w / 2 + 20, h);
  ctx.quadraticCurveTo(-w / 2 + 11, h, -w / 2 + 9, h - 8);
  ctx.closePath();
  ctx.stroke();

  // Borde trenzado superior
  ctx.fillStyle = '#e3a562';
  ctx.strokeStyle = '#8b5322';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 5, -6, w + 10, 11, 5.5);
  ctx.fill();
  ctx.stroke();

  // Muescas diagonales del borde
  ctx.strokeStyle = '#b47438';
  ctx.lineWidth = 2;
  for (let bx = -w / 2 + 4; bx < w / 2 - 2; bx += 12) {
    ctx.beginPath();
    ctx.moveTo(bx, -5);
    ctx.lineTo(bx + 5, 4);
    ctx.stroke();
  }
  // Brillo superior del borde
  ctx.fillStyle = 'rgba(255, 238, 206, 0.5)';
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 1, -4.5, w + 2, 3, 1.5);
  ctx.fill();

  ctx.restore();
}

function drawItem(ctx, it, t, glows) {
  // Estela leve proporcional a la velocidad de caída
  const trailLen = Math.min(28, Math.max(8, it.vy * 0.065));
  const trailColor =
    it.kind === 'star' ? 'rgba(255, 224, 102, 0.34)' :
    it.kind === 'bomb' ? 'rgba(65, 60, 82, 0.24)' :
    it.kind === 'heart' ? 'rgba(255, 130, 175, 0.3)' :
    'rgba(255, 255, 255, 0.28)';
  ctx.fillStyle = trailColor;
  for (let i = 1; i <= 3; i++) {
    const frac = i / 3;
    ctx.beginPath();
    ctx.arc(it.x, it.y - trailLen * frac, it.r * (0.48 - frac * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(it.x, it.y);

  // Brillo o sombra suave cacheada (sin shadowBlur)
  if (it.kind === 'star' && glows) {
    const pulse = 1 + 0.14 * Math.sin(t * 7 + it.x);
    const sz = it.r * 3.4 * pulse;
    ctx.drawImage(glows.star, -sz / 2, -sz / 2, sz, sz);
    // Destellos girando alrededor de la estrella
    ctx.fillStyle = '#fff9c4';
    for (let i = 0; i < 4; i++) {
      const a = t * 2.4 + (i * Math.PI) / 2 + it.x;
      const dist = it.r * 1.15 + Math.sin(t * 6 + i) * 3;
      const sx = Math.cos(a) * dist;
      const sy = Math.sin(a) * dist;
      const sr = 2.2 + Math.sin(t * 9 + i * 2) * 1;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(0.8, sr), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (it.kind === 'heart' && glows) {
    const pulse = 1 + 0.1 * Math.sin(t * 5 + it.x);
    const sz = it.r * 3 * pulse;
    ctx.drawImage(glows.heart, -sz / 2, -sz / 2, sz, sz);
  } else if (it.kind === 'power') {
    // Burbuja del poder (provisional hasta el diseño de Gemini)
    const pulse = 1 + 0.08 * Math.sin(t * 6 + it.x);
    ctx.fillStyle = 'rgba(155, 231, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, it.r * 1.35 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else if (it.kind === 'bomb' && glows) {
    const pulse = 0.9 + 0.15 * Math.sin(t * 10 + it.x);
    const sz = it.r * 2.8 * pulse;
    ctx.drawImage(glows.bomb, -sz / 2, -sz / 2, sz, sz);
  } else {
    // Sombra suave bajo la fruta
    ctx.fillStyle = 'rgba(20, 18, 43, 0.15)';
    ctx.beginPath();
    ctx.arc(2, 4, it.r * 0.78, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.rotate(Math.sin(t * 2 + it.x) * 0.25 + it.spin * t * 0.1);
  ctx.font = `${it.r * 2}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Opaco: Chrome aplica a los emojis la transparencia del color de relleno (la sombra de arriba la dejaba al 15 %).
  ctx.fillStyle = '#000';
  ctx.fillText(it.emoji, 0, 2);

  // Mecha chispeante en la bomba
  if (it.kind === 'bomb') {
    const fx = it.r * 0.44;
    const fy = -it.r * 0.62;
    const flicker = 0.75 + 0.35 * Math.sin(t * 30 + it.x);
    ctx.fillStyle = '#ff8a2b';
    ctx.beginPath();
    ctx.arc(fx, fy, 4.8 * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6b0';
    ctx.beginPath();
    ctx.arc(fx, fy, 2.5 * flicker, 0, Math.PI * 2);
    ctx.fill();
    // Chispitas saltando
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 4; i++) {
      const phase = ((t * 5 + i * 0.25 + it.x * 0.1) % 1);
      const ang = -Math.PI * 0.75 + i * 0.55 + Math.sin(t * 12 + i) * 0.25;
      const dist = 4 + phase * 11;
      ctx.globalAlpha = 1 - phase;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(ang) * dist, fy + Math.sin(ang) * dist, 1.8 * (1 - phase * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

const progressStore = createProgress('mj:catch:levels');
const POWER_NAME = { wide: '¡Cesta ancha!', magnet: '¡Imán!', slow: '¡Cámara lenta!', shield: '¡Escudo!' };
const levelLabel = (i) => {
  const l = LEVELS[i];
  return `${l.world + 1}-${i - LEVELS.findIndex((x) => x.world === l.world) + 1}`;
};

/** Cuadrícula de niveles por mundos: número, nombre, estrellas, candado y 👑 en los jefes. */
function showLevelGrid(root, progress, { onPick, onBack }) {
  const el = document.createElement('div');
  el.className = 'overlay';
  const card = document.createElement('div');
  card.className = 'overlay-card runner-stages-card catch-levels-card';
  const h = document.createElement('h2');
  h.textContent = `🗺️ Mundos · ${progressStore.totalStars(progress)}/${LEVELS.length * 3} ★`;
  card.appendChild(h);
  const close = () => el.remove();
  WORLDS.forEach((w, wi) => {
    const title = document.createElement('h3');
    title.className = 'catch-world';
    title.textContent = `${w.emoji} ${w.name}`;
    card.appendChild(title);
    const grid = document.createElement('div');
    grid.className = 'runner-stages catch-levels';
    LEVELS.forEach((l, i) => {
      if (l.world !== wi) return;
      const open = progressStore.isUnlocked(i, progress, w.need);
      const stars = progress[i]?.stars ?? 0;
      const short = !open && (progress[i - 1]?.stars ?? 0) > 0 ? w.need - progressStore.totalStars(progress) : 0;
      const b = document.createElement('button');
      b.className = 'runner-stage' + (open ? '' : ' locked') + (stars === 3 ? ' perfect' : '') + (l.boss ? ' boss' : '');
      b.disabled = !open;
      const starsText = short > 0 ? `Faltan ${short} ★` : '★'.repeat(stars) + '☆'.repeat(3 - stars);
      b.innerHTML = `<span class="num">${open ? '' : '🔒 '}${l.boss ? '👑 ' : ''}Nivel ${levelLabel(i)}</span><span class="name"></span><span class="stars">${starsText}</span>`;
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
  return close;
}

export default {
  id: 'catch',
  title: 'Cesta Loca',
  description: 'Recoge la fruta y esquiva las bombas: 3 mundos con jefes, o el modo infinito de siempre.',
  emoji: '🧺',
  start(root, { exit }) {
    const view = createCanvas(root);
    const input = createInput(root);
    const hud = createHud(root);
    const particles = createParticles();
    const shake = createShake();
    const sky = createSkySprites();
    const sunSprite = createSunSprite();
    const landscape = createLandscapeLayers();
    const glows = {
      star: createGlowSprite('rgba(255, 248, 175, 0.9)', 'rgba(255, 224, 102, 0.4)'),
      heart: createGlowSprite('rgba(255, 175, 205, 0.8)', 'rgba(255, 110, 160, 0.25)'),
      bomb: createGlowSprite('rgba(255, 95, 65, 0.45)', 'rgba(255, 70, 50, 0.12)'),
    };
    const debug = location.search.includes('debug');
    let mode = null; // null (menú) | 'endless' | 'level'
    let game = createGame(Date.now() >>> 0); // modo infinito
    let lvl = null; // modo Mundos
    let levelIdx = 0;
    let closeMenu = null;
    if (debug) {
      window.__catchGame = () => game; // solo para pruebas
      window.__catchLevel = () => lvl;
    }
    let started = false, over = false;
    let t = 0, squash = 0, hurt = 0;
    const pops = []; // textos de puntos que suben
    const cur = () => (mode === 'level' ? lvl : game);

    input.onPress(() => {
      if (mode && !started && !over) started = true;
    });

    const toWorld = (sx) => {
      const f = fitWorld(view.width, view.height, W, H);
      return (sx - f.ox) / f.scale;
    };

    const reset = () => {
      started = false;
      over = false;
      particles.clear();
      pops.length = 0;
      hurt = 0;
    };

    const restart = () => {
      mode = 'endless';
      game = createGame(Date.now() >>> 0);
      reset();
    };

    const showModeMenu = () => {
      mode = null;
      const best = getBest('catch');
      const stars = progressStore.totalStars(progressStore.load());
      closeMenu = showOverlay(root, {
        title: '🧺 Cesta Loca',
        text: `Mundos: ${stars}/${LEVELS.length * 3} ★\nInfinito: récord ${best}`,
        buttons: [
          { label: '🗺️ Mundos', onClick: openLevelGrid },
          { label: '♾️ Infinito', onClick: restart },
          { label: 'Volver al menú', onClick: exit },
        ],
      });
    };

    const openLevelGrid = () => {
      mode = null;
      closeMenu = showLevelGrid(root, progressStore.load(), { onPick: startLevel, onBack: showModeMenu });
    };

    const startLevel = (i) => {
      mode = 'level';
      levelIdx = i;
      lvl = createLevel(LEVELS[i]);
      reset();
    };

    const gameOver = () => {
      over = true;
      const record = saveBest('catch', game.score);
      setTimeout(() => {
        sfx('lose');
        closeMenu = showOverlay(root, {
          title: '¡Se acabó!',
          text: `Puntos: ${game.score} · Fruta: ${game.caught}\nMejor racha: ${game.best}` +
            (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('catch')}`),
          buttons: [
            { label: 'Otra vez', onClick: restart },
            { label: 'Volver', onClick: showModeMenu },
          ],
        });
      }, 700);
    };

    const levelEnd = (won) => {
      over = true;
      const g = lvl;
      const stars = levelStars(g);
      const pts = levelPoints(g);
      const { newBest, progress } = won ? progressStore.record(levelIdx, stars, pts) : { newBest: false, progress: progressStore.load() };
      const last = levelIdx === LEVELS.length - 1;
      const next = LEVELS[levelIdx + 1];
      const nextOpen = !last && progressStore.isUnlocked(levelIdx + 1, progress, WORLDS[next.world].need);
      const gate = won && !last && !nextOpen
        ? `\n🔒 Para el mundo ${next.world + 1} necesitas ${WORLDS[next.world].need} ★ (tienes ${progressStore.totalStars(progress)})`
        : '';
      const l = LEVELS[levelIdx];
      const detail = g.boss
        ? `👑 ${BOSS_NAMES[g.boss.kind]}: ${g.boss.max - g.boss.hp}/${g.boss.max} · ❤️ ${g.lives}`
        : `🍎 ${g.stats.fruits}/${l.target} · racha ${g.best} · ❤️ ${g.lives}`;
      const mission = `🎯 ${missionText(g)}${missionProgress(g).done ? ' ✓' : ''}`;
      setTimeout(() => {
        sfx(won ? 'win' : 'lose');
        closeMenu = showOverlay(root, won
          ? {
            title: last ? '¡Has salvado los tres mundos!' : g.boss ? `¡${BOSS_NAMES[g.boss.kind]} derrotado!` : '¡Nivel superado!',
            text: `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}\nNivel ${levelLabel(levelIdx)}: ${l.name}\nPuntos: ${pts}${newBest ? ' · ¡Mejor marca!' : ''}\n${detail}\n${mission}${gate}`,
            buttons: [
              ...(nextOpen ? [{ label: 'Siguiente nivel', onClick: () => startLevel(levelIdx + 1) }] : []),
              { label: 'Repetir', onClick: () => startLevel(levelIdx) },
              { label: 'Niveles', onClick: openLevelGrid },
            ],
          }
          : {
            title: '¡Sin vidas!',
            text: `Nivel ${levelLabel(levelIdx)}: ${l.name}\n${detail}\n${mission}`,
            buttons: [
              { label: 'Reintentar', onClick: () => startLevel(levelIdx) },
              { label: 'Niveles', onClick: openLevelGrid },
            ],
          });
      }, 800);
    };

    const handleEvents = (events) => {
      for (const e of events) {
        if (e.type === 'catch' || e.type === 'star') {
          sfx(e.type === 'star' ? 'powerup' : 'eat', 0.02);
          squash = 1;
          particles.burst(e.x, e.y, { count: e.type === 'star' ? 18 : 8, color: e.type === 'star' ? '#ffe066' : FRUIT_COLORS[e.combo % FRUIT_COLORS.length], speed: 160, life: 0.45, size: 3, angle: -Math.PI / 2, spread: Math.PI });
          pops.push({ x: e.x, y: e.y - 20, text: `+${e.pts}`, life: 0.8, color: e.type === 'star' ? '#ffe066' : '#ffffff' });
          if (e.type === 'catch' && e.combo > 0 && e.combo % 5 === 0) pops.push({ x: W / 2, y: H * 0.4, text: `¡Racha de ${e.combo}!`, life: 1.1, color: '#4be3c1', big: true });
        } else if (e.type === 'heart') {
          sfx('powerup');
          pops.push({ x: e.x, y: e.y - 20, text: '+❤️', life: 0.9, color: '#ff8fb8' });
        } else if (e.type === 'power') {
          sfx('powerup');
          squash = 1;
          particles.burst(e.x, e.y, { count: 16, color: '#9be7ff', speed: 180, life: 0.5, size: 3, angle: -Math.PI / 2, spread: Math.PI });
          pops.push({ x: W / 2, y: H * 0.42, text: POWER_NAME[e.power], life: 1.1, color: '#9be7ff', big: true });
        } else if (e.type === 'shieldBreak') {
          sfx('hit');
          shake.add(6);
          particles.burst(e.x, e.y, { count: 20, color: '#9be7ff', speed: 220, life: 0.5, size: 3 });
          pops.push({ x: e.x, y: e.y - 24, text: '¡Escudo!', life: 0.9, color: '#9be7ff' });
        } else if (e.type === 'split') {
          particles.burst(e.x, e.y, { count: 10, color: '#fff176', speed: 120, life: 0.4, size: 2.5 });
        } else if (e.type === 'bossHit') {
          particles.burst(e.x, e.y, { count: 8, color: '#ffcf3f', speed: 140, life: 0.4, size: 2.5 });
        } else if (e.type === 'bossAngry') {
          sfx('hit');
          shake.add(8);
          pops.push({ x: W / 2, y: H * 0.3, text: '¡Se ha enfadado!', life: 1.4, color: '#ff5c7a', big: true });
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
        else if (e.type === 'won') levelEnd(true);
        else if (e.type === 'lost') levelEnd(false);
      }
    };

    const levelHud = () => {
      const g = lvl;
      const l = LEVELS[levelIdx];
      const hearts = '❤️'.repeat(Math.max(0, g.lives)) + '🤍'.repeat(Math.max(0, LIVES - g.lives));
      const goal = g.boss ? `👑 ${g.boss.hp}` : `🍎 ${g.stats.fruits}/${l.target}`;
      const pw = g.powers;
      const powers = [
        pw.wide > 0 ? `${POWER_EMOJI.wide}${Math.ceil(pw.wide)}` : '',
        pw.magnet > 0 ? `${POWER_EMOJI.magnet}${Math.ceil(pw.magnet)}` : '',
        pw.slow > 0 ? `${POWER_EMOJI.slow}${Math.ceil(pw.slow)}` : '',
        pw.shield ? POWER_EMOJI.shield : '',
      ].filter(Boolean).join(' ');
      return `${levelLabel(levelIdx)} · ${hearts} · ${goal} · 🎯 ${missionText(g)}${powers ? ` · ${powers}` : ''}`;
    };

    const update = (dt) => {
      t += dt;
      particles.update(dt);
      shake.update(dt);
      squash = Math.max(0, squash - dt * 6);
      hurt = Math.max(0, hurt - dt * 2);
      for (const p of pops) { p.life -= dt; p.y -= dt * 50; }
      for (let i = pops.length - 1; i >= 0; i--) if (pops[i].life <= 0) pops.splice(i, 1);
      if (!mode) {
        hud.set('');
        return;
      }
      hud.set(mode === 'level' ? levelHud() : `${game.score} pts · ${'❤️'.repeat(Math.max(0, game.lives))}${game.combo >= 3 ? ` · racha ${game.combo}` : ''}`);
      if (!started || over) return;
      const left = input.isKey('ArrowLeft') || input.isKey('KeyA');
      const right = input.isKey('ArrowRight') || input.isKey('KeyD');
      const dir = (right ? 1 : 0) - (left ? 1 : 0);
      // El ratón manda aunque no esté pulsado; el dedo, solo mientras toca la pantalla.
      const follow = !dir && input.pointer.moved && (input.pointer.down || input.pointer.type === 'mouse');
      const ctl = follow ? { targetX: toWorld(input.pointer.x) } : { dir };
      if (mode === 'level') {
        stepLevel(lvl, dt, ctl);
        handleEvents(lvl.events);
      } else {
        step(game, dt, ctl);
        handleEvents(game.events);
      }
    };

    const render = () => {
      const { ctx, width, height } = view;
      const f = fitWorld(width, height, W, H);
      const g = cur();
      const world = mode === 'level' ? LEVELS[levelIdx].world : 0;
      const night = mode === 'level' && world === 2;
      // Cielo: en el infinito se va poniendo de atardecer; en Mundos, cada mundo tiene el suyo
      const k = mode === 'level' ? (world === 1 ? 1 : 0) : Math.min(1, game.time / 120);
      ctx.drawImage(night ? sky.night : sky.day, 0, 0, width, height);
      if (k > 0 && !night) {
        ctx.globalAlpha = k;
        ctx.drawImage(sky.sunset, 0, 0, width, height);
        ctx.globalAlpha = 1;
      }

      const sh = shake.offset();
      ctx.save();
      ctx.translate(f.ox + sh.x, f.oy + sh.y);
      ctx.scale(f.scale, f.scale);
      const left = -f.ox / f.scale, right = (width - f.ox) / f.scale, bottom = (height - f.oy) / f.scale;
      const px = g.basket.x - W / 2;
      const top = -f.oy / f.scale;
      if (night) {
        // Estrellas que titilan (provisional hasta el fondo de Gemini)
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 40; i++) {
          ctx.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.5 + i * 1.7));
          ctx.fillRect(left + ((i * 97) % (right - left)), top + ((i * 53) % 260), i % 4 ? 1.5 : 2.5, i % 4 ? 1.5 : 2.5);
        }
        ctx.globalAlpha = 1;
      }

      // Sol con halo (de noche, una luna)
      const sunX = W - 70 - px * 0.03;
      const sunY = 90 + k * 75;
      if (night) {
        ctx.fillStyle = '#fff6c9';
        ctx.beginPath();
        ctx.arc(sunX, 90, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1e1b4f';
        ctx.beginPath();
        ctx.arc(sunX + 11, 84, 22, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.drawImage(sunSprite, sunX - 90, sunY - 90);

      // Nubes esponjosas con parallax suave
      const cloudSpan = right - left + 220;
      for (let i = 0; i < 4; i++) {
        const cx = (((i * 175 + t * (8 + i * 3) - px * (0.04 + i * 0.01)) % cloudSpan) + cloudSpan) % cloudSpan + left - 110;
        const cy = 58 + i * 52;
        if (!night) drawCloud(ctx, cx, cy, 0.78 + (i % 2) * 0.22, k);
      }

      // Colinas en capas y árboles con parallax suave
      ctx.drawImage(landscape.far, -landscape.originX - px * 0.07, BASKET_Y - 154);
      if (k > 0.05) {
        ctx.fillStyle = `rgba(255, 175, 130, ${k * 0.2})`;
        ctx.fillRect(left, BASKET_Y - 70, right - left, 115);
      }
      ctx.drawImage(landscape.mid, -landscape.originX - px * 0.14, BASKET_Y - 172);

      // Prado en primer plano
      ctx.fillStyle = '#4aad50';
      ctx.fillRect(left, BASKET_Y + 40, right - left, bottom - BASKET_Y);
      ctx.fillStyle = '#5ec260';
      ctx.fillRect(left, BASKET_Y + 38, right - left, 8);
      const grassOffset = -px * 0.22;
      const gxStart = Math.floor((left - grassOffset) / 36) * 36;
      for (let gx = gxStart; gx < right - grassOffset; gx += 36) {
        const x = gx + grassOffset;
        const row = Math.abs(Math.round(gx / 36)) % 2;
        const gy = BASKET_Y + 50 + row * 8;
        ctx.fillStyle = '#3d9643';
        ctx.beginPath();
        ctx.roundRect(x, gy, 12, 4, 2);
        ctx.fill();
        if (Math.abs(Math.round(gx / 36)) % 4 === 0) {
          ctx.fillStyle = '#fff59d';
          ctx.beginPath();
          ctx.arc(x + 20, gy + 5, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (night) {
        ctx.fillStyle = 'rgba(14, 12, 48, 0.55)'; // el paisaje, a oscuras
        ctx.fillRect(left, BASKET_Y - 180, right - left, bottom - BASKET_Y + 180);
      }

      if (mode === 'level' && lvl.boss) drawBoss(ctx, lvl.boss, t);
      for (const it of g.items) drawItem(ctx, it, t, glows);
      const bw = mode === 'level' ? basketWidth(lvl) : BASKET_W;
      if (mode === 'level' && lvl.powers.shield) {
        ctx.strokeStyle = `rgba(155, 231, 255, ${0.55 + 0.25 * Math.sin(t * 6)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(g.basket.x, BASKET_Y + 18, bw * 0.62, 38, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawBasket(ctx, g.basket.x, t, squash, bw);
      particles.draw(ctx);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const p of pops) {
        const popScale = p.life > 0.65 ? 1 + Math.max(0, 0.8 - p.life) * 0.9 : 1;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(popScale, popScale);
        ctx.globalAlpha = Math.min(1, p.life * 2);
        ctx.font = `900 ${p.big ? 30 : 20}px system-ui, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20,18,43,0.75)';
        ctx.strokeText(p.text, 0, 0);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, 0, 0);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      // Barra de objetivo (o de vida del jefe) arriba del mundo
      if (mode === 'level') {
        if (lvl.boss) drawBossBar(ctx, lvl.boss, 40, top + 46, W - 80);
        else {
          const kk = Math.min(1, lvl.stats.fruits / LEVELS[levelIdx].target);
          ctx.fillStyle = 'rgba(20, 18, 43, 0.45)';
          ctx.beginPath();
          ctx.roundRect(40, top + 46, W - 80, 10, 5);
          ctx.fill();
          ctx.fillStyle = '#4be3c1';
          ctx.beginPath();
          ctx.roundRect(42, top + 48, Math.max(0, (W - 84) * kk), 6, 3);
          ctx.fill();
        }
      }
      if (mode === 'level' && !started) {
        const l = LEVELS[levelIdx];
        ctx.fillStyle = 'rgba(20, 18, 43, 0.5)';
        ctx.beginPath();
        ctx.roundRect(W / 2 - 182, H * 0.3, 364, 150, 16);
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(20,18,43,0.65)';
        const lines = [
          [`${WORLDS[l.world].emoji} Nivel ${levelLabel(levelIdx)}`, '800 16px', '#ffcf3f'],
          [l.name, '900 24px', '#ffffff'],
          [l.boss ? `Coge la fruta que lanza ${BOSS_NAMES[l.boss.kind]} para vaciarle el saco` : `Coge ${l.target} frutas`, '600 14px', '#f4f1ff'],
          [`🎯 ${missionText(lvl)}`, '700 15px', '#9be7ff'],
          ['Toca para empezar', '800 18px', '#ffffff'],
        ];
        lines.forEach(([text, font, color], i) => {
          ctx.font = `${font} system-ui, sans-serif`;
          if (i === 4) ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 4);
          ctx.strokeText(text, W / 2, H * 0.3 + 24 + i * 26, 344);
          ctx.fillStyle = color;
          ctx.fillText(text, W / 2, H * 0.3 + 24 + i * 26, 344);
          ctx.globalAlpha = 1;
        });
      } else if (mode === 'endless' && !started) {
        ctx.fillStyle = 'rgba(20, 18, 43, 0.28)';
        ctx.beginPath();
        ctx.roundRect(W / 2 - 182, H * 0.415, 364, 92, 16);
        ctx.fill();

        ctx.font = '800 24px system-ui, sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(20,18,43,0.65)';
        ctx.globalAlpha = 0.78 + 0.22 * Math.sin(t * 4);
        ctx.strokeText('Toca para empezar', W / 2, H * 0.37);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('Toca para empezar', W / 2, H * 0.37);
        ctx.globalAlpha = 1;
        ctx.font = '600 15px system-ui, sans-serif';
        ctx.lineWidth = 4;
        for (const [i, line] of ['Mueve la cesta con el dedo, el ratón o las flechas', 'Coge la fruta 🍎 · ⭐ vale 50 · ❤️ da una vida', 'Las bombas 💣 y la fruta perdida quitan vida'].entries()) {
          ctx.strokeText(line, W / 2, H * 0.445 + i * 26);
          ctx.fillStyle = '#f4f1ff';
          ctx.fillText(line, W / 2, H * 0.445 + i * 26);
        }
      }
      ctx.restore();
      if (hurt > 0) {
        ctx.fillStyle = `rgba(255,60,90,${hurt * 0.25})`;
        ctx.fillRect(0, 0, width, height);
      }
    };

    const stop = startLoop(update, render);
    const debugLevel = Number(new URLSearchParams(location.search).get('level'));
    if (debug && debugLevel >= 1 && debugLevel <= LEVELS.length) startLevel(debugLevel - 1);
    else showModeMenu();
    return () => {
      stop();
      closeMenu?.();
      input.destroy();
      hud.destroy();
      view.destroy();
      if (debug) {
        delete window.__catchGame;
        delete window.__catchLevel;
      }
    };
  },
};
