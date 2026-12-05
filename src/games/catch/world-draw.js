// Fondos de los mundos de Cesta Loca (Playa y Jardín de noche) y burbujas de los poderes.
// Diseño generado con Gemini y revisado. Rendimiento de móvil: sin shadowBlur ni filter,
// degradados cacheados por ctx en un WeakMap y nada de arrays u objetos creados en cada fotograma.
// El ctx llega en coordenadas del mundo (400 × 640); v = { left, right, top, bottom, t, px, ground, W }.

const gradCache = new WeakMap();

/** Obtiene o crea (y cachea) un degradado asociado al contexto. */
function getCachedGradient(ctx, key, factory) {
  let map = gradCache.get(ctx);
  if (!map) {
    map = new Map();
    gradCache.set(ctx, map);
  }
  let grad = map.get(key);
  if (!grad) {
    grad = factory(ctx);
    map.set(key, grad);
  }
  return grad;
}

// --- Datos precalculados y deterministas ---

// Destellos del sol en el agua
const SEA_SPARKLES = Array.from({ length: 24 }, (_, i) => {
  const k = i / 23;
  return { y: 438 + k * 144, spread: 14 + k * 72, w: 14 + k * 34, phase: i * 1.37, speed: 1.8 + (i % 5) * 0.45 };
});

// Olas suaves en el mar
const SEA_WAVES = Array.from({ length: 14 }, (_, i) => ({
  baseX: ((i * 97) % 520) - 60,
  y: 446 + i * 10.2,
  w: 26 + (i % 4) * 14,
  phase: i * 0.9,
}));

// Conchas (0) y estrellitas de mar (1) sobre la arena
const BEACH_SHELLS = [
  { x: -75, dy: 14, type: 0, rot: 0.3, color: '#f7b2c4' },
  { x: 35, dy: 22, type: 1, rot: -0.4, color: '#ffe39f' },
  { x: 145, dy: 12, type: 0, rot: 0.8, color: '#ffd1a8' },
  { x: 265, dy: 25, type: 1, rot: 0.2, color: '#f7b2c4' },
  { x: 370, dy: 15, type: 0, rot: -0.6, color: '#ffe39f' },
  { x: 465, dy: 20, type: 1, rot: 0.5, color: '#ffd1a8' },
];

// Hojas de la palmera
const FRONDS = [
  { ang: -2.55, len: 68, droop: 22, color: '#26473b' },
  { ang: -1.95, len: 74, droop: 18, color: '#2f5949' },
  { ang: -1.15, len: 72, droop: 16, color: '#26473b' },
  { ang: -0.45, len: 66, droop: 24, color: '#2f5949' },
  { ang: 0.25, len: 58, droop: 26, color: '#213d33' },
  { ang: 2.85, len: 60, droop: 25, color: '#213d33' },
];

// Estrellas del cielo nocturno: en el centro solo en la franja alta, para dejar limpia la zona de caída
const NIGHT_STARS = Array.from({ length: 42 }, (_, i) => {
  const sx = ((i * 173 + 29) % 720) - 160;
  const inCenter = sx > 55 && sx < 345;
  const sy = inCenter ? -40 + ((i * 61) % 175) : -40 + ((i * 89) % 410);
  return { x: sx, y: sy, r: 0.9 + (i % 3) * 0.55, phase: i * 1.15, speed: 1.5 + (i % 4) * 0.55, cross: i % 6 === 0 };
});

// Luciérnagas, sobre todo en los laterales
const FIREFLIES = Array.from({ length: 16 }, (_, i) => {
  const baseX = i % 2 === 0 ? -45 + ((i * 43) % 135) : 310 + ((i * 47) % 145);
  return {
    x: baseX,
    y: 230 + ((i * 53) % 330),
    ampX: 10 + (i % 4) * 5,
    ampY: 7 + (i % 3) * 4,
    phase: i * 1.42,
    speed: 0.9 + (i % 5) * 0.22,
  };
});

// Flores nocturnas: dx desde el borde (negativo = desde la derecha) y altura sobre el suelo
const NIGHT_FLOWERS = [
  { dx: 24, h: 14, color: '#ff8fb1' },
  { dx: 46, h: 9, color: '#8ce8ff' },
  { dx: -26, h: 15, color: '#ffd670' },
  { dx: -48, h: 10, color: '#ff8fb1' },
];

// Briznas de césped en el borde del suelo
const GRASS_TUFTS = Array.from({ length: 48 }, (_, i) => ({
  x: -180 + i * 16,
  h: 5 + (i % 3) * 2.5,
  lean: ((i % 5) - 2) * 1.4,
}));

// Colores de cada burbuja de poder
const POWER_STYLES = {
  wide: { key: 'pb_wide', inner: 'rgba(130, 255, 195, 0.22)', mid: 'rgba(54, 219, 156, 0.46)', edge: 'rgba(28, 179, 122, 0.85)', rim: '#a6ffda' },
  magnet: { key: 'pb_magnet', inner: 'rgba(255, 150, 185, 0.22)', mid: 'rgba(255, 82, 134, 0.46)', edge: 'rgba(217, 38, 95, 0.85)', rim: '#ffc2d6' },
  slow: { key: 'pb_slow', inner: 'rgba(145, 225, 255, 0.22)', mid: 'rgba(64, 178, 255, 0.46)', edge: 'rgba(28, 126, 214, 0.85)', rim: '#c4efff' },
  shield: { key: 'pb_shield', inner: 'rgba(255, 232, 130, 0.22)', mid: 'rgba(255, 193, 46, 0.46)', edge: 'rgba(217, 145, 12, 0.85)', rim: '#fff0ad' },
};

/** Palmera estilizada en un lateral (scaleX negativo la espeja). */
function drawPalmTree(ctx, baseX, baseY, scaleX, scaleY) {
  ctx.save();
  ctx.translate(baseX, baseY);
  ctx.scale(scaleX, scaleY);

  // Tronco curvado
  ctx.fillStyle = '#5c382c';
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.quadraticCurveTo(-22, -95, -6, -185);
  ctx.lineTo(6, -185);
  ctx.quadraticCurveTo(-6, -95, 10, 0);
  ctx.closePath();
  ctx.fill();

  // Anillos del tronco
  ctx.strokeStyle = '#45281f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 1; i <= 6; i++) {
    const ty = -i * 26;
    const tx = -7 + Math.sin(i * 0.5) * 3;
    ctx.moveTo(tx - 6, ty);
    ctx.quadraticCurveTo(tx, ty + 3, tx + 6, ty);
  }
  ctx.stroke();

  // Copa de hojas
  ctx.translate(-3, -185);
  for (let i = 0; i < FRONDS.length; i++) {
    const f = FRONDS[i];
    ctx.save();
    ctx.rotate(f.ang);
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(f.len * 0.55, -14, f.len, f.droop);
    ctx.quadraticCurveTo(f.len * 0.5, 4, 0, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Cocos
  ctx.fillStyle = '#3d2219';
  ctx.beginPath();
  ctx.arc(-4, 5, 5.5, 0, Math.PI * 2);
  ctx.arc(4, 6, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Roca costera redondeada. */
function drawBeachRock(ctx, x, y, w, h, shade) {
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.5, y);
  ctx.quadraticCurveTo(x - w * 0.45, y - h, x - w * 0.08, y - h * 0.95);
  ctx.quadraticCurveTo(x + w * 0.35, y - h * 0.9, x + w * 0.5, y);
  ctx.closePath();
  ctx.fill();
}

/** Fondo completo del mundo 2, «Playa» al atardecer. */
export function drawBeach(ctx, v) {
  const { left, right, top, bottom, t, px, ground, W } = v;
  const viewW = right - left;
  const horizonY = 430;
  const centerX = W * 0.5;

  ctx.save();

  // Cielo de atardecer: violeta → rosa → naranja → dorado en el horizonte
  ctx.fillStyle = getCachedGradient(ctx, 'beach_sky', (c) => {
    const g = c.createLinearGradient(0, 0, 0, horizonY);
    g.addColorStop(0, '#4d3a78');
    g.addColorStop(0.28, '#9e5485');
    g.addColorStop(0.62, '#e6846e');
    g.addColorStop(1, '#ffd485');
    return g;
  });
  ctx.fillRect(left, top, viewW, Math.max(0, horizonY - top + 2));

  // Nubes alargadas y suaves arriba
  const farParallax = -px * 0.04;
  ctx.fillStyle = 'rgba(255, 224, 178, 0.22)';
  ctx.beginPath();
  ctx.ellipse(centerX - 95 + farParallax, 95, 78, 12, 0, 0, Math.PI * 2);
  ctx.ellipse(centerX + 110 + farParallax, 125, 88, 13, 0, 0, Math.PI * 2);
  ctx.ellipse(centerX - 20 + farParallax, 62, 65, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sol grande poniéndose sobre el mar, con halo cálido
  const sunX = centerX - px * 0.05;
  const sunY = horizonY - 14 + Math.sin(t * 0.35) * 2.5;
  ctx.save();
  ctx.translate(sunX, sunY);
  ctx.fillStyle = getCachedGradient(ctx, 'beach_sun_halo', (c) => {
    const g = c.createRadialGradient(0, 0, 20, 0, 0, 125);
    g.addColorStop(0, 'rgba(255, 245, 196, 0.55)');
    g.addColorStop(0.45, 'rgba(255, 198, 112, 0.22)');
    g.addColorStop(1, 'rgba(255, 180, 100, 0)');
    return g;
  });
  ctx.beginPath();
  ctx.arc(0, 0, 125, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Mar desde el horizonte hasta el suelo
  ctx.fillStyle = getCachedGradient(ctx, 'beach_sea', (c) => {
    const g = c.createLinearGradient(0, horizonY, 0, 595);
    g.addColorStop(0, '#4f86a8');
    g.addColorStop(0.45, '#3b7396');
    g.addColorStop(1, '#2f6585');
    return g;
  });
  ctx.fillRect(left, horizonY, viewW, Math.max(0, ground - horizonY + 2));

  // Línea cálida del horizonte
  ctx.fillStyle = 'rgba(255, 232, 168, 0.45)';
  ctx.fillRect(left, horizonY, viewW, 2.5);

  // Reflejo del sol en el agua
  ctx.fillStyle = 'rgba(255, 240, 185, 0.34)';
  for (let i = 0; i < SEA_SPARKLES.length; i++) {
    const sp = SEA_SPARKLES[i];
    if (sp.y >= ground - 4) continue;
    const waveOffset = Math.sin(t * sp.speed + sp.phase) * (sp.spread * 0.25);
    const pulseW = sp.w * (0.82 + 0.25 * Math.sin(t * (sp.speed + 0.7) + sp.phase));
    ctx.fillRect(sunX + waveOffset - pulseW * 0.5, sp.y, pulseW, 2.2);
  }

  // Olas suaves
  const midParallax = -px * 0.08;
  ctx.strokeStyle = 'rgba(205, 238, 250, 0.24)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < SEA_WAVES.length; i++) {
    const wv = SEA_WAVES[i];
    if (wv.y >= ground - 6) continue;
    const wx = wv.baseX + midParallax + Math.sin(t * 1.1 + wv.phase) * 8;
    ctx.moveTo(wx, wv.y);
    ctx.quadraticCurveTo(wx + wv.w * 0.5, wv.y - 2, wx + wv.w, wv.y);
  }
  ctx.stroke();

  // Rocas y palmeras solo en los laterales
  const nearParallax = -px * 0.16;
  drawBeachRock(ctx, 18 + nearParallax * 0.85, horizonY + 14, 72, 26, '#574859');
  drawBeachRock(ctx, 386 + nearParallax * 0.85, horizonY + 16, 80, 30, '#574859');
  drawPalmTree(ctx, -18 + nearParallax, ground + 6, 0.92, 0.95);
  drawPalmTree(ctx, W + 18 + nearParallax, ground + 6, -0.96, 1.0);

  // Espuma de la orilla
  const foamShift = Math.sin(t * 2.1) * 3;
  ctx.fillStyle = 'rgba(255, 250, 240, 0.65)';
  ctx.beginPath();
  ctx.moveTo(left, ground - 3 + foamShift);
  for (let sx = left; sx <= right + 40; sx += 40) {
    const cy = ground - 4 + foamShift + Math.sin(sx * 0.04 + t * 2.4) * 2;
    ctx.quadraticCurveTo(sx + 20, cy - 3, sx + 40, cy);
  }
  ctx.lineTo(right + 40, ground + 8);
  ctx.lineTo(left, ground + 8);
  ctx.closePath();
  ctx.fill();

  // Arena
  ctx.fillStyle = getCachedGradient(ctx, 'beach_sand', (c) => {
    const g = c.createLinearGradient(0, 595, 0, 645);
    g.addColorStop(0, '#f2ca85');
    g.addColorStop(0.35, '#e3b268');
    g.addColorStop(1, '#c99349');
    return g;
  });
  ctx.fillRect(left, ground, viewW, Math.max(0, bottom - ground + 2));

  // Conchas y estrellitas de mar
  const fgParallax = -px * 0.2;
  for (let i = 0; i < BEACH_SHELLS.length; i++) {
    const sh = BEACH_SHELLS[i];
    const sy = ground + sh.dy;
    if (sy > bottom + 10) continue;
    ctx.save();
    ctx.translate(sh.x + fgParallax, sy);
    ctx.rotate(sh.rot);
    ctx.fillStyle = sh.color;
    ctx.beginPath();
    if (sh.type === 0) {
      ctx.arc(0, 2, 6, Math.PI, 0);
      ctx.lineTo(0, 5);
    } else {
      for (let p = 0; p < 10; p++) {
        const rad = p % 2 === 0 ? 6.5 : 2.6;
        const ang = (p * Math.PI) / 5 - Math.PI / 2;
        if (p === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

/** Farolillo cálido sobre un poste. */
function drawGardenLantern(ctx, x, y, t, phase) {
  ctx.save();
  ctx.translate(x, y);

  ctx.globalAlpha = 0.88 + 0.12 * Math.sin(t * 3.1 + phase);
  ctx.fillStyle = getCachedGradient(ctx, 'garden_lantern_halo', (c) => {
    const g = c.createRadialGradient(0, 0, 2, 0, 0, 28);
    g.addColorStop(0, 'rgba(255, 224, 130, 0.55)');
    g.addColorStop(0.55, 'rgba(255, 180, 75, 0.18)');
    g.addColorStop(1, 'rgba(255, 180, 75, 0)');
    return g;
  });
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#1b1830';
  ctx.beginPath();
  ctx.moveTo(-6, -7);
  ctx.lineTo(6, -7);
  ctx.lineTo(4, -10);
  ctx.lineTo(-4, -10);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-5.5, 5, 11, 3);
  ctx.fillStyle = '#ffdf78';
  ctx.fillRect(-4.5, -7, 9, 12);

  ctx.restore();
}

/** Fondo completo del mundo 3, «Jardín de noche». */
export function drawNightGarden(ctx, v) {
  const { left, right, top, bottom, t, px, ground, W } = v;
  const viewW = right - left;

  ctx.save();

  // Cielo nocturno azul-morado (no negro, para que las bombas se vean)
  ctx.fillStyle = getCachedGradient(ctx, 'night_sky', (c) => {
    const g = c.createLinearGradient(0, 0, 0, 595);
    g.addColorStop(0, '#22264d');
    g.addColorStop(0.45, '#343b70');
    g.addColorStop(0.85, '#464d87');
    g.addColorStop(1, '#525996');
    return g;
  });
  ctx.fillRect(left, top, viewW, Math.max(0, ground - top + 2));

  // Estrellas que titilan
  const farParallax = -px * 0.04;
  ctx.fillStyle = '#fff8d6';
  for (let i = 0; i < NIGHT_STARS.length; i++) {
    const st = NIGHT_STARS[i];
    const sx = st.x + farParallax;
    if (sx < left - 10 || sx > right + 10 || st.y < top - 10) continue;
    ctx.globalAlpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * st.speed + st.phase));
    ctx.beginPath();
    ctx.arc(sx, st.y, st.r, 0, Math.PI * 2);
    ctx.fill();
    if (st.cross) {
      ctx.fillRect(sx - st.r * 2.2, st.y - 0.5, st.r * 4.4, 1);
      ctx.fillRect(sx - 0.5, st.y - st.r * 2.2, 1, st.r * 4.4);
    }
  }
  ctx.globalAlpha = 1;

  // Luna creciente con halo
  ctx.save();
  ctx.translate(W - 76 - px * 0.05, 74);
  ctx.fillStyle = getCachedGradient(ctx, 'night_moon_halo', (c) => {
    const g = c.createRadialGradient(0, 0, 12, 0, 0, 68);
    g.addColorStop(0, 'rgba(255, 249, 214, 0.38)');
    g.addColorStop(0.5, 'rgba(196, 212, 255, 0.14)');
    g.addColorStop(1, 'rgba(196, 212, 255, 0)');
    return g;
  });
  ctx.beginPath();
  ctx.arc(0, 0, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6cc';
  ctx.beginPath();
  ctx.arc(0, 0, 22, -0.38 * Math.PI, 0.68 * Math.PI, false);
  ctx.arc(9, -5, 18, 0.62 * Math.PI, -0.32 * Math.PI, true);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Colinas lejanas, bajas
  const midParallax = -px * 0.07;
  ctx.fillStyle = '#2d3361';
  ctx.beginPath();
  ctx.moveTo(left, ground);
  ctx.lineTo(left, 535);
  ctx.quadraticCurveTo(95 + midParallax, 505, 210 + midParallax, 538);
  ctx.quadraticCurveTo(325 + midParallax, 512, right + 40, 535);
  ctx.lineTo(right + 40, ground);
  ctx.closePath();
  ctx.fill();

  // Setos y árboles en silueta, solo en los laterales
  const nearParallax = -px * 0.16;
  ctx.fillStyle = '#1f2547';
  ctx.beginPath();
  ctx.arc(-28 + nearParallax, 455, 58, 0, Math.PI * 2);
  ctx.arc(14 + nearParallax, 495, 44, 0, Math.PI * 2);
  ctx.arc(-15 + nearParallax, 545, 55, 0, Math.PI * 2);
  ctx.arc(38 + nearParallax, 565, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W + 28 + nearParallax, 450, 60, 0, Math.PI * 2);
  ctx.arc(W - 14 + nearParallax, 495, 45, 0, Math.PI * 2);
  ctx.arc(W + 15 + nearParallax, 545, 56, 0, Math.PI * 2);
  ctx.arc(W - 38 + nearParallax, 565, 36, 0, Math.PI * 2);
  ctx.fill();

  // Flores nocturnas con el centro luminoso
  ctx.lineWidth = 2.2;
  for (let i = 0; i < NIGHT_FLOWERS.length; i++) {
    const fl = NIGHT_FLOWERS[i];
    const fx = (fl.dx < 0 ? W + fl.dx : fl.dx) + nearParallax;
    const fy = ground - fl.h;
    ctx.strokeStyle = '#1b2140';
    ctx.beginPath();
    ctx.moveTo(fx, ground);
    ctx.lineTo(fx, fy);
    ctx.stroke();
    ctx.fillStyle = fl.color;
    ctx.beginPath();
    ctx.arc(fx - 3, fy, 2.6, 0, Math.PI * 2);
    ctx.arc(fx + 3, fy, 2.6, 0, Math.PI * 2);
    ctx.arc(fx, fy - 3, 2.6, 0, Math.PI * 2);
    ctx.arc(fx, fy + 3, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5b8';
    ctx.beginPath();
    ctx.arc(fx, fy, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Postes con farolillos en los extremos
  const leftLanternX = 28 + nearParallax;
  const rightLanternX = W - 28 + nearParallax;
  ctx.strokeStyle = '#181a33';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(leftLanternX, ground);
  ctx.lineTo(leftLanternX, ground - 68);
  ctx.moveTo(rightLanternX, ground);
  ctx.lineTo(rightLanternX, ground - 68);
  ctx.stroke();
  drawGardenLantern(ctx, leftLanternX, ground - 72, t, 0.4);
  drawGardenLantern(ctx, rightLanternX, ground - 72, t, 2.1);

  // Luciérnagas
  const fireflyHalo = getCachedGradient(ctx, 'garden_firefly_halo', (c) => {
    const g = c.createRadialGradient(0, 0, 0.5, 0, 0, 8);
    g.addColorStop(0, 'rgba(235, 255, 140, 0.95)');
    g.addColorStop(0.45, 'rgba(180, 245, 95, 0.35)');
    g.addColorStop(1, 'rgba(180, 245, 95, 0)');
    return g;
  });
  const ffParallax = -px * 0.12;
  ctx.fillStyle = fireflyHalo;
  for (let i = 0; i < FIREFLIES.length; i++) {
    const ff = FIREFLIES[i];
    const fx = ff.x + ffParallax + Math.sin(t * ff.speed + ff.phase) * ff.ampX;
    const fy = ff.y + Math.cos(t * (ff.speed * 0.85) + ff.phase) * ff.ampY;
    if (fx < left - 12 || fx > right + 12) continue;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.6 + ff.phase * 2));
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Césped oscuro
  ctx.fillStyle = getCachedGradient(ctx, 'night_grass', (c) => {
    const g = c.createLinearGradient(0, 595, 0, 645);
    g.addColorStop(0, '#22473e');
    g.addColorStop(0.35, '#193630');
    g.addColorStop(1, '#112622');
    return g;
  });
  ctx.fillRect(left, ground, viewW, Math.max(0, bottom - ground + 2));

  // Briznas en el borde del suelo
  const fgParallax = -px * 0.2;
  ctx.strokeStyle = '#2c594e';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < GRASS_TUFTS.length; i++) {
    const gr = GRASS_TUFTS[i];
    const gx = gr.x + fgParallax;
    if (gx < left - 10 || gx > right + 10) continue;
    ctx.moveTo(gx, ground + 1);
    ctx.lineTo(gx + gr.lean, ground - gr.h);
  }
  ctx.stroke();

  ctx.restore();
}

/** Burbuja translúcida de un poder que cae; el juego pinta el emoji encima. ctx ya en el centro. */
export function drawPowerBubble(ctx, power, r, t) {
  const style = POWER_STYLES[power] ?? POWER_STYLES.wide;
  const bubbleR = r * 1.4 * (1 + 0.065 * Math.sin(t * 5.2));

  // Degradado de radio 1, escalado con ctx.scale
  const bubbleGrad = getCachedGradient(ctx, style.key, (c) => {
    const g = c.createRadialGradient(-0.25, -0.25, 0.08, 0, 0, 1);
    g.addColorStop(0, style.inner);
    g.addColorStop(0.68, style.mid);
    g.addColorStop(1, style.edge);
    return g;
  });

  ctx.save();
  ctx.save();
  ctx.scale(bubbleR, bubbleR);
  ctx.fillStyle = bubbleGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Borde luminoso
  ctx.strokeStyle = style.rim;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, bubbleR - 0.8, 0, Math.PI * 2);
  ctx.stroke();

  // Reflejos
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.beginPath();
  ctx.ellipse(-bubbleR * 0.36, -bubbleR * 0.36, bubbleR * 0.28, bubbleR * 0.14, -0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.beginPath();
  ctx.arc(bubbleR * 0.38, bubbleR * 0.38, bubbleR * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
