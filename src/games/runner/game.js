import { createRun, step, score, W, H, GROUND } from './logic.js';
import { createCanvas, fitWorld } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { createParticles, createShake } from '../../core/fx.js';
import { sfx, vibrate } from '../../core/audio.js';

// Gráficos rediseñados con Gemini.
// Paletas del cielo: [arriba, horizonte, ciudad lejana, ciudad media, colinas cercanas, suelo, suelo oscuro]
const PHASES = [
  ['#2b7de9', '#b8e4ff', '#7cb3dc', '#5894c4', '#396f9e', '#262958', '#1b1d42'], // día
  ['#372668', '#ff9447', '#8e4575', '#673368', '#492556', '#261d4d', '#191236'], // atardecer
  ['#09071c', '#221b52', '#1d1847', '#16123a', '#100d2e', '#141136', '#0c0a24'], // noche
  ['#332463', '#ff8ab4', '#6d4c9c', '#50377d', '#382661', '#211b4a', '#151133'], // amanecer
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

// Degradados cacheados por lienzo (no se crean en cada fotograma)
const gradCache = new WeakMap();
function getCachedGradient(ctx, key, x0, y0, x1, y1, stops) {
  let m = gradCache.get(ctx);
  if (!m) gradCache.set(ctx, (m = new Map()));
  let g = m.get(key);
  if (!g) {
    g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [offset, color] of stops) g.addColorStop(offset, color);
    m.set(key, g);
  }
  return g;
}

let celestial = null;
function getSunMoonSprites() {
  if (celestial) return celestial;
  // Sol con halo suave pre-renderizado
  const sunC = document.createElement('canvas');
  sunC.width = sunC.height = 160;
  const sctx = sunC.getContext('2d');
  const sg = sctx.createRadialGradient(80, 80, 18, 80, 80, 78);
  sg.addColorStop(0, 'rgba(255, 245, 190, 1)');
  sg.addColorStop(0.32, 'rgba(255, 224, 102, 0.85)');
  sg.addColorStop(0.6, 'rgba(255, 190, 80, 0.25)');
  sg.addColorStop(1, 'rgba(255, 190, 80, 0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 160, 160);
  sctx.fillStyle = '#fff8d6';
  sctx.beginPath();
  sctx.arc(80, 80, 26, 0, Math.PI * 2);
  sctx.fill();

  // Luna creciente con cráteres y brillo, sin shadowBlur
  const moonC = document.createElement('canvas');
  moonC.width = moonC.height = 110;
  const mctx = moonC.getContext('2d');
  const mg = mctx.createRadialGradient(55, 55, 14, 55, 55, 52);
  mg.addColorStop(0, 'rgba(230, 225, 255, 0.45)');
  mg.addColorStop(0.55, 'rgba(190, 185, 255, 0.14)');
  mg.addColorStop(1, 'rgba(190, 185, 255, 0)');
  mctx.fillStyle = mg;
  mctx.fillRect(0, 0, 110, 110);
  const crescent = document.createElement('canvas');
  crescent.width = crescent.height = 60;
  const cctx = crescent.getContext('2d');
  cctx.fillStyle = '#f5f2ff';
  cctx.beginPath();
  cctx.arc(30, 30, 20, 0, Math.PI * 2);
  cctx.fill();
  cctx.fillStyle = '#dcd6ff';
  cctx.beginPath();
  cctx.arc(22, 26, 3.5, 0, Math.PI * 2);
  cctx.arc(26, 37, 2.5, 0, Math.PI * 2);
  cctx.arc(18, 34, 2, 0, Math.PI * 2);
  cctx.fill();
  cctx.globalCompositeOperation = 'destination-out';
  cctx.beginPath();
  cctx.arc(39, 24, 18, 0, Math.PI * 2);
  cctx.fill();
  mctx.drawImage(crescent, 25, 25);

  celestial = { sun: sunC, moon: moonC };
  return celestial;
}

function drawGroundShadow(ctx, cx, groundY, objY, objH, baseW) {
  const dist = Math.max(0, groundY - (objY + objH));
  const factor = Math.max(0.2, 1 - dist / 180);
  ctx.fillStyle = `rgba(12, 10, 30, ${(0.36 * factor).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(cx, groundY + 2, baseW * 0.55 * factor, 3.5 * factor, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawRobot(ctx, p, t, alive, squash, spin) {
  const { x, y, w, h } = p;
  const onGround = p.jumps === 0;

  // Sombra proyectada en el suelo
  drawGroundShadow(ctx, x + w / 2, GROUND, y, h, w);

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

  const cycle = t * 22;
  const legSwing = onGround && alive ? Math.sin(cycle) * 4.5 : 2.5;
  const legLiftL = onGround && alive ? Math.max(0, -Math.cos(cycle) * 2.5) : 1;
  const legLiftR = onGround && alive ? Math.max(0, Math.cos(cycle) * 2.5) : 0;

  // Mochila propulsora trasera + llama al saltar
  ctx.fillStyle = '#383269';
  ctx.beginPath();
  ctx.roundRect(-4, 13, 6, 13, 2.5);
  ctx.fill();
  ctx.fillStyle = '#5a529c';
  ctx.fillRect(-3, 15, 2, 9);
  if (!onGround && alive && (p.vy < 120 || spin > 0)) {
    const flameLen = 8 + Math.sin(t * 55) * 4;
    ctx.fillStyle = '#ff5c7a';
    ctx.beginPath();
    ctx.moveTo(-4, 26);
    ctx.lineTo(2, 26);
    ctx.lineTo(-1, 26 + flameLen);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe58a';
    ctx.beginPath();
    ctx.moveTo(-3, 26);
    ctx.lineTo(1, 26);
    ctx.lineTo(-1, 26 + flameLen * 0.55);
    ctx.closePath();
    ctx.fill();
  }

  // Pierna trasera y pie articulado
  ctx.fillStyle = '#231e45';
  ctx.beginPath();
  ctx.roundRect(w - 13 - legSwing, h - 9 - legLiftR, 6, 9, 2);
  ctx.fill();
  ctx.fillStyle = '#4be3c1';
  ctx.fillRect(w - 13 - legSwing, h - 3 - legLiftR, 7, 2.5);

  // Pierna delantera y pie articulado
  ctx.fillStyle = '#352e66';
  ctx.beginPath();
  ctx.roundRect(6 + legSwing, h - 9 - legLiftL, 6, 9, 2);
  ctx.fill();
  ctx.fillStyle = '#4be3c1';
  ctx.fillRect(6 + legSwing, h - 3 - legLiftL, 7, 2.5);

  // Chasis principal con volumen y bisel
  ctx.fillStyle = getCachedGradient(ctx, 'robot_body', 0, 8, 0, h - 6, [
    [0, '#fff0a6'],
    [0.45, '#ffd452'],
    [1, '#e89d18'],
  ]);
  ctx.beginPath();
  ctx.roundRect(0, 8, w, h - 14, 7);
  ctx.fill();
  ctx.strokeStyle = '#c47d0e';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.roundRect(3, 9.5, w - 6, 2.5, 1.5);
  ctx.fill();

  // Panel pectoral con núcleo energético
  ctx.fillStyle = 'rgba(20, 18, 43, 0.16)';
  ctx.beginPath();
  ctx.roundRect(5, 24, w - 10, 6, 2.5);
  ctx.fill();
  ctx.fillStyle = alive ? '#4be3c1' : '#ff5c7a';
  ctx.fillRect(w / 2 - 4, 25.5, 8, 3);

  // Visor oscuro
  ctx.fillStyle = '#14122b';
  ctx.beginPath();
  ctx.roundRect(3.5, 11.5, w - 7, 10.5, 5);
  ctx.fill();

  // Ojos
  const blink = Math.sin(t * 2.3) > 0.97;
  ctx.fillStyle = alive ? '#4be3c1' : '#ff5c7a';
  if (!blink) {
    ctx.beginPath();
    ctx.roundRect(7.5, 14, 5, 5.5, 1.5);
    ctx.roundRect(w - 12.5, 14, 5, 5.5, 1.5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(8.5, 14.8, 2, 2);
    ctx.fillRect(w - 11.5, 14.8, 2, 2);
  } else {
    ctx.fillRect(7.5, 16.5, 5, 2);
    ctx.fillRect(w - 12.5, 16.5, 5, 2);
  }

  // Brillo cristalino en el visor
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(6, 12);
  ctx.lineTo(12, 12);
  ctx.lineTo(9, 21.5);
  ctx.lineTo(4.5, 21.5);
  ctx.closePath();
  ctx.fill();

  // Hombro y brazo articulado
  const armY = 21 + (onGround && alive ? Math.sin(cycle + 1) * 2.2 : -4);
  ctx.fillStyle = '#383269';
  ctx.beginPath();
  ctx.arc(w - 2, armY + 2, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5b72a';
  ctx.beginPath();
  ctx.roundRect(w - 3, armY, 7, 4.5, 2);
  ctx.fill();

  // Antena flexible con baliza
  const antX = w / 2 + Math.sin(t * 9) * 2.2;
  ctx.strokeStyle = '#ffcf3f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2, 8);
  ctx.lineTo(antX, 1);
  ctx.stroke();
  ctx.fillStyle = '#ff5c7a';
  ctx.beginPath();
  ctx.arc(antX, 1, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd1dc';
  ctx.beginPath();
  ctx.arc(antX - 1, 0, 1.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBlock(ctx, o) {
  const { x, y, w, h } = o;
  // Contenedor de carga blindado
  ctx.fillStyle = '#d9385a';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = '#ff6b8b';
  ctx.beginPath();
  ctx.roundRect(x + 1.5, y + 1.5, w - 5, h - 4, 4);
  ctx.fill();

  const pad = 5;
  if (w > 14 && h > 14) {
    ctx.fillStyle = '#381633';
    ctx.beginPath();
    ctx.roundRect(x + pad, y + pad, w - pad * 2, h - pad * 2, 2.5);
    ctx.fill();
    // Franjas diagonales de advertencia
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + pad, y + pad, w - pad * 2, h - pad * 2, 2.5);
    ctx.clip();
    ctx.fillStyle = '#ff8fa8';
    for (let sx = x - h; sx < x + w + h; sx += 10) {
      ctx.beginPath();
      ctx.moveTo(sx, y + h);
      ctx.lineTo(sx + 5, y + h);
      ctx.lineTo(sx + 5 + h * 0.6, y);
      ctx.lineTo(sx + h * 0.6, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Bisel superior y remaches en las esquinas
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(x + 3, y + 2, w - 7, 2);
  ctx.fillStyle = '#ffe3ea';
  ctx.fillRect(x + 2.5, y + 2.5, 2, 2);
  ctx.fillRect(x + w - 4.5, y + 2.5, 2, 2);
  ctx.fillRect(x + 2.5, y + h - 4.5, 2, 2);
  ctx.fillRect(x + w - 4.5, y + h - 4.5, 2, 2);
}

function drawDrone(ctx, o, t) {
  const { x, y, w, h } = o;
  const cx = x + w / 2;
  const bob = Math.sin(t * 6 + x * 0.05) * 2.5;

  drawGroundShadow(ctx, cx, GROUND, y + bob, h, w * 0.85);

  ctx.save();
  ctx.translate(0, bob);

  // Soportes de los rotores
  ctx.fillStyle = '#473b78';
  ctx.fillRect(x + 4, y + 5, 4, 6);
  ctx.fillRect(x + w - 8, y + 5, 4, 6);

  // Hélices girando (disco translúcido + aspa)
  const spinW = Math.abs(Math.sin(t * 32)) * 9 + 3;
  for (const px of [x + 6, x + w - 6]) {
    ctx.fillStyle = 'rgba(230, 220, 255, 0.25)';
    ctx.beginPath();
    ctx.ellipse(px, y + 4.5, 11, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f2ecff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - spinW, y + 4.5);
    ctx.lineTo(px + spinW, y + 4.5);
    ctx.stroke();
    ctx.fillStyle = '#ffcf3f';
    ctx.fillRect(px - 1.5, y + 3, 3, 3);
  }

  // Fuselaje con volumen
  ctx.fillStyle = '#7e5cc9';
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 8, w - 10, h - 8, 7);
  ctx.fill();
  ctx.fillStyle = '#b494ff';
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 8.5, w - 12, h - 11, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.beginPath();
  ctx.roundRect(x + 9, y + 10, w - 18, 2, 1);
  ctx.fill();

  // Visor y sensor que parpadea
  ctx.fillStyle = '#14122b';
  ctx.beginPath();
  ctx.roundRect(cx - 7, y + 12.5, 14, 6, 3);
  ctx.fill();
  ctx.fillStyle = Math.sin(t * 11 + x * 0.1) > 0 ? '#ff5c7a' : '#4be3c1';
  ctx.beginPath();
  ctx.arc(cx, y + 15.5, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx - 1, y + 14.5, 1.2, 1.2);

  // Patines
  ctx.strokeStyle = '#3b3066';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 10, y + h);
  ctx.lineTo(x + 8, y + h + 3);
  ctx.lineTo(x + 15, y + h + 3);
  ctx.moveTo(x + w - 10, y + h);
  ctx.lineTo(x + w - 8, y + h + 3);
  ctx.lineTo(x + w - 15, y + h + 3);
  ctx.stroke();

  ctx.restore();
}

function drawCoin(ctx, c, t) {
  const wob = Math.cos(t * 5 + c.x * 0.03);
  const absWob = Math.abs(wob);
  const rx = Math.max(1.8, c.r * absWob);

  // Halo sutil sin shadowBlur
  ctx.fillStyle = 'rgba(255, 215, 75, 0.22)';
  ctx.beginPath();
  ctx.arc(c.x, c.y, c.r * 1.38, 0, Math.PI * 2);
  ctx.fill();

  // Canto al girar
  const edgeShift = (wob >= 0 ? 1 : -1) * (1 - absWob) * 2.6;
  ctx.fillStyle = '#d98a16';
  ctx.beginPath();
  ctx.ellipse(c.x + edgeShift, c.y, rx, c.r, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cara dorada
  ctx.fillStyle = '#ffd43b';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rx, c.r, 0, 0, Math.PI * 2);
  ctx.fill();

  if (rx > 3.2) {
    ctx.strokeStyle = '#e69d19';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx * 0.68, c.r * 0.68, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff5c2';
    ctx.fillRect(c.x - rx * 0.14, c.y - c.r * 0.35, Math.max(1, rx * 0.28), c.r * 0.7);
  }

  // Brillo
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(c.x - rx * 0.32, c.y - c.r * 0.32, Math.max(0.8, rx * 0.22), c.r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawParallaxCity(ctx, left, right, baseY, scroll, speed, segW, color, lightColor, night, seed) {
  const startIdx = Math.floor((left + scroll * speed) / segW) - 1;
  const endIdx = Math.ceil((right + scroll * speed) / segW) + 1;
  ctx.fillStyle = color;
  for (let idx = startIdx; idx <= endIdx; idx++) {
    const bx = idx * segW - scroll * speed;
    const h1 = (Math.abs(idx * 73 + seed * 19) % 5) * 18 + 42;
    const w1 = segW * 0.62;
    const by = baseY - h1;
    ctx.fillRect(bx, by, w1, h1);

    // Tejado escalonado o antena en algunos edificios
    const variant = Math.abs(idx + seed) % 3;
    if (variant === 0) {
      ctx.fillRect(bx + w1 * 0.2, by - 10, w1 * 0.6, 10);
      ctx.fillRect(bx + w1 * 0.48, by - 24, 2, 14);
      if (night > 0.05) {
        ctx.fillStyle = '#ff5c7a';
        ctx.globalAlpha = night * (0.5 + 0.5 * Math.sin(scroll * 0.02 + idx));
        ctx.fillRect(bx + w1 * 0.48 - 1, by - 26, 4, 3);
        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
      }
    } else if (variant === 1) {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + w1, by - 14);
      ctx.lineTo(bx + w1, by);
      ctx.closePath();
      ctx.fill();
    }

    // Ventanas que se encienden de noche
    if (night > 0.08 && seed > 1) {
      ctx.fillStyle = lightColor;
      ctx.globalAlpha = night * 0.75;
      for (let wy = by + 8; wy < baseY - 12; wy += 11) {
        for (let wx = bx + 6; wx < bx + w1 - 8; wx += 9) {
          if (((idx * 13 + wy + wx) & 3) !== 0) ctx.fillRect(wx, wy, 4, 5);
        }
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
    }
  }
}

function drawClouds(ctx, left, right, top, scroll, night) {
  const alpha = Math.max(0.18, 0.85 - night * 0.6);
  ctx.fillStyle = night > 0.5 ? `rgba(140, 130, 210, ${alpha.toFixed(2)})` : `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
  const span = 260;
  const start = Math.floor((left + scroll * 0.08) / span) - 1;
  const end = Math.ceil((right + scroll * 0.08) / span) + 1;
  for (let i = start; i <= end; i++) {
    const cx = i * span - scroll * 0.08;
    const cy = top + 48 + (Math.abs(i * 37) % 3) * 26;
    const scale = 0.85 + (Math.abs(i * 19) % 3) * 0.2;
    ctx.beginPath();
    ctx.roundRect(cx - 32 * scale, cy, 64 * scale, 14 * scale, 7 * scale);
    ctx.arc(cx - 12 * scale, cy, 13 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 8 * scale, cy - 3 * scale, 16 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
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
      const [skyTop, skyLow, cityFar, cityMid, hillNear, ground, groundDark] = colors;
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

      // Estrellas (de noche y al atardecer)
      if (night > 0.05) {
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 45; i++) {
          const sx = (((i * 97 - scroll * 0.04) % 900) + 900) % 900 + left - 80;
          const tw = 0.5 + 0.5 * Math.sin(t * 3.2 + i);
          ctx.globalAlpha = night * (0.3 + tw * 0.7);
          const sz = i % 5 === 0 ? 2.5 : 1.5;
          ctx.fillRect(sx, top + ((i * 53) % 190), sz, sz);
        }
        ctx.globalAlpha = 1;
      }

      // Sol con halo y luna creciente (sprites hechos una sola vez)
      const { sun, moon } = getSunMoonSprites();
      const sunX = right - 125;
      const sunY = top + 85;
      if (night < 0.98) {
        ctx.globalAlpha = 1 - night;
        ctx.drawImage(sun, sunX - 80, sunY + night * 65 - 80);
      }
      if (night > 0.02) {
        ctx.globalAlpha = night;
        ctx.drawImage(moon, sunX - 95, sunY - 50 + (1 - night) * 45);
      }
      ctx.globalAlpha = 1;

      drawClouds(ctx, left, right, top, scroll, night);
      // Ciudad en dos capas de paralaje; la cercana enciende ventanas de noche
      drawParallaxCity(ctx, left, right, GROUND, scroll, 0.12, 74, cityFar, '#ffe58a', night, 1);
      drawParallaxCity(ctx, left, right, GROUND, scroll, 0.24, 92, cityMid, '#ffd166', night, 2);

      // Colinas cercanas
      ctx.fillStyle = hillNear;
      const hillStep = 150;
      const hStart = Math.floor((left + scroll * 0.4) / hillStep) - 1;
      const hEnd = Math.ceil((right + scroll * 0.4) / hillStep) + 1;
      for (let i = hStart; i <= hEnd; i++) {
        const hx = i * hillStep - scroll * 0.4;
        const hr = 52 + (Math.abs(i * 29) % 3) * 18;
        ctx.beginPath();
        ctx.arc(hx, GROUND + 10, hr, Math.PI, 0);
        ctx.fill();
      }

      // Resplandor en el horizonte
      ctx.fillStyle = 'rgba(75, 227, 193, 0.12)';
      ctx.fillRect(left, GROUND - 6, right - left, 6);

      // Suelo de placas con borde iluminado
      ctx.fillStyle = '#4be3c1';
      ctx.fillRect(left, GROUND, right - left, 3.5);
      ctx.fillStyle = '#a8fff0';
      ctx.fillRect(left, GROUND, right - left, 1.2);
      ctx.fillStyle = ground;
      ctx.fillRect(left, GROUND + 3.5, right - left, bottom - GROUND);
      ctx.fillStyle = groundDark;
      ctx.fillRect(left, GROUND + 22, right - left, bottom - GROUND);
      const tileW = 48;
      const firstTile = Math.floor((left + scroll) / tileW) * tileW - scroll;
      for (let gx = firstTile; gx < right; gx += tileW) {
        ctx.fillStyle = groundDark;
        ctx.fillRect(gx, GROUND + 4, 2, 18);
        ctx.fillStyle = 'rgba(75, 227, 193, 0.22)';
        ctx.fillRect(gx + 2, GROUND + 5, 1.5, 16);
        ctx.fillStyle = 'rgba(75, 227, 193, 0.18)';
        ctx.fillRect(gx + 8, GROUND + 12, 22, 2.5);
      }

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
