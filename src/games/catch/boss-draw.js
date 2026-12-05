// Dibujo de los jefes de Cesta Loca y su barra de vida (diseño generado con Gemini y revisado).
// Rendimiento de móvil: sin shadowBlur y con los degradados cacheados por ctx en un WeakMap.
// boss: { kind, x, y, hp, max, angry }. Coordenadas del mundo (400 × 640).

const SCALE = 1.2; // el diseño mide ~100 px de envergadura; un poco más grande para que imponga

const gradCache = new WeakMap();

/** Obtiene o crea (y cachea) un degradado en coordenadas locales asociado al contexto. */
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

/** Traza un rectángulo con esquinas redondeadas. */
function pathRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/** Estrella de 5 puntas centrada en (0, 0). */
function pathStar(ctx, outerR, innerR) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Saco de fruta colgando del jefe, más lleno o más vacío según hp/max. */
function drawFruitSack(ctx, ratio, angry, t) {
  const r = Math.max(0, Math.min(1, ratio));
  // El saco encoge conforme se vacía, manteniendo un mínimo visible
  const scale = 0.58 + 0.48 * r;
  const sway = Math.sin(t * (angry ? 7 : 3.5)) * 0.08;

  ctx.save();
  ctx.translate(0, 17);
  ctx.rotate(sway);

  // Cuerdas de sujeción hacia las patas del ave
  ctx.strokeStyle = '#6d4323';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8, -5);
  ctx.lineTo(-2, 4);
  ctx.moveTo(8, -5);
  ctx.lineTo(2, 4);
  ctx.stroke();

  ctx.translate(0, 5);
  ctx.scale(scale, scale);

  // Frutas asomando por la boca del saco según cuánta vida quede
  ctx.strokeStyle = '#3b1c12';
  ctx.lineWidth = 1.6;
  if (r > 0.08) {
    // Manzana roja (izquierda)
    ctx.fillStyle = '#ff3b5c';
    ctx.beginPath();
    ctx.arc(-6, 1, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff9eb0';
    ctx.beginPath();
    ctx.arc(-7.8, -0.8, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (r > 0.35) {
    // Naranja (derecha)
    ctx.fillStyle = '#ff961f';
    ctx.beginPath();
    ctx.arc(6, 1.5, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd089';
    ctx.beginPath();
    ctx.arc(4.5, 0, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (r > 0.65) {
    // Lima central con hojita
    ctx.fillStyle = '#8ce02c';
    ctx.beginPath();
    ctx.arc(0, -1, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2d9e43';
    ctx.beginPath();
    ctx.ellipse(2.5, -6, 3.2, 1.6, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cuerpo del saco de arpillera con degradado cacheado
  const sackGrad = getCachedGradient(ctx, 'sack_body', (c) => {
    const g = c.createLinearGradient(-14, 2, 14, 24);
    g.addColorStop(0, '#e3ad68');
    g.addColorStop(0.65, '#c4833d');
    g.addColorStop(1, '#995d22');
    return g;
  });

  // La barriga del saco se abomba más cuando está lleno
  const bulge = 11 + r * 5;
  ctx.fillStyle = sackGrad;
  ctx.strokeStyle = '#4a280e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-6, 3);
  ctx.bezierCurveTo(-bulge - 2, 7, -bulge, 22, 0, 22);
  ctx.bezierCurveTo(bulge, 22, bulge + 2, 7, 6, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brillo plano en el saco
  ctx.fillStyle = 'rgba(255, 242, 214, 0.45)';
  ctx.beginPath();
  ctx.ellipse(-bulge * 0.45, 12, 2.3, 4.8, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Volante de la boca del saco
  ctx.fillStyle = '#d4964c';
  ctx.beginPath();
  ctx.moveTo(-8, 1);
  ctx.quadraticCurveTo(0, 4, 8, 1);
  ctx.lineTo(6, 4.5);
  ctx.lineTo(-6, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cuerda atando el cuello del saco
  ctx.strokeStyle = '#6d3914';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-6.5, 4);
  ctx.lineTo(6.5, 4);
  ctx.stroke();

  ctx.restore();
}

/** Ojos expresivos: parpadeo, pupilas y cejas de enfado. */
function drawEyes(ctx, eyeOffsetX, eyeY, radius, irisColor, angry, blink) {
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * eyeOffsetX, eyeY);

    if (blink && !angry) {
      // Ojo cerrado
      ctx.strokeStyle = '#1f1726';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.75, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      // Blanco del ojo (rosado si está enfadado)
      ctx.fillStyle = angry ? '#ffd6dc' : '#ffffff';
      ctx.strokeStyle = '#1f1726';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Iris
      ctx.fillStyle = angry ? '#ff2947' : irisColor;
      ctx.beginPath();
      ctx.arc(side * -0.5, 0.5, radius * 0.58, 0, Math.PI * 2);
      ctx.fill();

      // Pupila
      ctx.fillStyle = '#16111c';
      ctx.beginPath();
      ctx.arc(side * -0.5, 0.5, radius * 0.3, 0, Math.PI * 2);
      ctx.fill();

      // Brillo
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-radius * 0.28, -radius * 0.28, radius * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cejas de enfado
    if (angry) {
      ctx.strokeStyle = '#1f1726';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-side * (radius + 2), -radius * 0.35);
      ctx.lineTo(side * (radius + 1), -radius * 1.05);
      ctx.stroke();
    }

    ctx.restore();
  }
}

/** Nubecitas de vapor a los lados cuando el jefe está enfadado. */
function drawAngrySteam(ctx, t) {
  const cycle = (t * 2.2) % 1;
  ctx.save();
  ctx.globalAlpha *= 1 - cycle;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.strokeStyle = 'rgba(180, 70, 90, 0.6)';
  ctx.lineWidth = 1.2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * (22 + cycle * 11), -10 - cycle * 14, 3.2 + cycle * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Jefe 1: «Cuervo Glotón», morado oscuro y redondito, bufanda amarilla y mejillas glotonas. */
function drawCuervo(ctx, flapAngle, angry, blink) {
  // Alas
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 16, -2);
    ctx.rotate(side * flapAngle);
    ctx.fillStyle = angry ? '#5c1f4e' : '#331d4d';
    ctx.strokeStyle = '#1a0d29';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.bezierCurveTo(side * 22, -16, side * 36, -6, side * 33, 6);
    ctx.bezierCurveTo(side * 24, 12, side * 10, 10, 0, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brillo de plumas
    ctx.fillStyle = angry ? '#822b6b' : '#4f2f75';
    ctx.beginPath();
    ctx.ellipse(side * 18, -2, 8, 3, side * -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cuerpo redondito
  const bodyGrad = getCachedGradient(ctx, angry ? 'cuervo_body_angry' : 'cuervo_body', (c) => {
    const g = c.createRadialGradient(-5, -8, 4, 0, 0, 24);
    g.addColorStop(0, angry ? '#7d2864' : '#593682');
    g.addColorStop(1, angry ? '#3d1333' : '#291542');
    return g;
  });
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#1a0d29';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 1, 21, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Mechón despeinado
  ctx.fillStyle = angry ? '#5c1f4e' : '#331d4d';
  ctx.beginPath();
  ctx.moveTo(-4, -17);
  ctx.quadraticCurveTo(-7, -25, -1, -22);
  ctx.quadraticCurveTo(3, -27, 5, -17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brillo en la cabeza
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.ellipse(-6, -11, 6, 3, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Bufanda amarilla: cabo colgante y aro
  ctx.fillStyle = '#ffd426';
  ctx.strokeStyle = '#5c3c00';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(8, 8);
  ctx.lineTo(15, 18);
  ctx.lineTo(8, 20);
  ctx.lineTo(4, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  pathRoundRect(ctx, -17, 4, 34, 7.5, 3.8);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#e07a00';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8, 4.5);
  ctx.lineTo(-8, 11);
  ctx.moveTo(5, 4.5);
  ctx.lineTo(5, 11);
  ctx.stroke();

  // Mejillas glotonas
  ctx.fillStyle = angry ? '#ff5978' : '#8a52b5';
  ctx.beginPath();
  ctx.ellipse(-11, 0, 5.2, 3.8, 0, 0, Math.PI * 2);
  ctx.ellipse(11, 0, 5.2, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();

  drawEyes(ctx, 7.2, -5.5, 4.4, '#ffd426', angry, blink);

  // Pico corto y robusto
  ctx.fillStyle = '#ffaa1d';
  ctx.strokeStyle = '#472800';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-5.5, -2);
  ctx.quadraticCurveTo(0, -5, 5.5, -2);
  ctx.quadraticCurveTo(0, 5.5, -5.5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** Jefe 2: «Gaviota Ladrona», blanca y gris, gorro de marinero rayado y antifaz pequeño. */
function drawGaviota(ctx, flapAngle, angry, blink) {
  // Alas largas
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 14, -1);
    ctx.rotate(side * flapAngle);
    ctx.fillStyle = angry ? '#f5c6ce' : '#eef3f7';
    ctx.strokeStyle = '#263442';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.quadraticCurveTo(side * 18, -15, side * 35, -4);
    ctx.quadraticCurveTo(side * 24, 8, 0, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Puntas grises
    ctx.fillStyle = angry ? '#8c4656' : '#58697a';
    ctx.beginPath();
    ctx.moveTo(side * 22, -8.5);
    ctx.quadraticCurveTo(side * 30, -8, side * 35, -4);
    ctx.quadraticCurveTo(side * 29, 2, side * 21, 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Cuerpo blanco con sombreado gris
  const bodyGrad = getCachedGradient(ctx, angry ? 'gaviota_body_angry' : 'gaviota_body', (c) => {
    const g = c.createRadialGradient(-4, -7, 3, 0, 2, 22);
    g.addColorStop(0, angry ? '#fff0f2' : '#ffffff');
    g.addColorStop(1, angry ? '#e89aa8' : '#cfd9e3');
    return g;
  });
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#263442';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.ellipse(0, 1, 18, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pecho gris claro
  ctx.fillStyle = angry ? '#d98494' : '#b8c5d1';
  ctx.beginPath();
  ctx.ellipse(0, 8, 11, 7, 0, 0, Math.PI);
  ctx.fill();

  // Antifaz de ladrona
  ctx.fillStyle = '#232830';
  ctx.beginPath();
  ctx.moveTo(-14, -8);
  ctx.quadraticCurveTo(0, -6, 14, -8);
  ctx.quadraticCurveTo(15, -1, 7, -1);
  ctx.quadraticCurveTo(0, -3.5, -7, -1);
  ctx.quadraticCurveTo(-15, -1, -14, -8);
  ctx.closePath();
  ctx.fill();

  drawEyes(ctx, 6.5, -4.8, 3.8, '#38b6ff', angry, blink);

  // Pico amarillo con punta naranja
  ctx.fillStyle = '#ffcc29';
  ctx.strokeStyle = '#4a3200';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-4.5, -1);
  ctx.lineTo(4.5, -1);
  ctx.lineTo(0, 7.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff5938';
  ctx.beginPath();
  ctx.moveTo(-1.8, 4);
  ctx.lineTo(1.8, 4);
  ctx.lineTo(0, 7.5);
  ctx.closePath();
  ctx.fill();

  // Gorro de marinero rayado, ladeado
  ctx.save();
  ctx.translate(0, -15);
  ctx.rotate(-0.08);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1d3557';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 5.5, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(11, 3);
  ctx.lineTo(-11, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#2b6cb0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, -1);
  ctx.lineTo(10, -1);
  ctx.stroke();
  ctx.fillStyle = '#1d3557';
  pathRoundRect(ctx, -12, 1.5, 24, 3.2, 1.6);
  ctx.fill();
  ctx.restore();
}

/** Jefe 3: «Búho Brujo», marrón, sombrero de mago morado con estrellas y ojos enormes amarillos. */
function drawBuho(ctx, flapAngle, angry, blink) {
  // Alas anchas
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 16, 0);
    ctx.rotate(side * flapAngle);
    ctx.fillStyle = angry ? '#8f3932' : '#7a4b2a';
    ctx.strokeStyle = '#2e190b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.bezierCurveTo(side * 20, -15, side * 34, -4, side * 32, 9);
    ctx.bezierCurveTo(side * 22, 14, side * 10, 12, 0, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Plumas claras
    ctx.fillStyle = angry ? '#b85349' : '#9c663e';
    ctx.beginPath();
    ctx.ellipse(side * 17, 1, 8, 3.5, side * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cuerpo marrón
  const bodyGrad = getCachedGradient(ctx, angry ? 'buho_body_angry' : 'buho_body', (c) => {
    const g = c.createRadialGradient(-4, -5, 4, 0, 2, 23);
    g.addColorStop(0, angry ? '#b3473e' : '#9c6238');
    g.addColorStop(1, angry ? '#5e1e19' : '#573218');
    return g;
  });
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#2e190b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 2, 20, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Barriga crema con plumaje en V
  ctx.fillStyle = angry ? '#f5c4bc' : '#edd5b4';
  ctx.beginPath();
  ctx.ellipse(0, 8, 12, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = angry ? '#8f3932' : '#7a4b2a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-5, 6);
  ctx.lineTo(-3, 8.5);
  ctx.lineTo(-1, 6);
  ctx.moveTo(1, 6);
  ctx.lineTo(3, 8.5);
  ctx.lineTo(5, 6);
  ctx.stroke();

  // Disco facial
  ctx.fillStyle = angry ? '#d97b70' : '#c48a5a';
  ctx.beginPath();
  ctx.arc(-7.5, -3.5, 8.5, 0, Math.PI * 2);
  ctx.arc(7.5, -3.5, 8.5, 0, Math.PI * 2);
  ctx.fill();

  drawEyes(ctx, 7.5, -3.5, 6.2, '#ffe11d', angry, blink);

  // Pico pequeño
  ctx.fillStyle = '#ff9d1c';
  ctx.strokeStyle = '#3b2000';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-3, -0.5);
  ctx.lineTo(3, -0.5);
  ctx.lineTo(0, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sombrero de mago con estrellas
  ctx.save();
  ctx.translate(0, -13);
  ctx.fillStyle = '#5e2b97';
  ctx.strokeStyle = '#230d3d';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.ellipse(0, 0, 21, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#7338b5';
  ctx.beginPath();
  ctx.moveTo(-12, -1);
  ctx.quadraticCurveTo(-8, -16, 6, -22);
  ctx.quadraticCurveTo(8, -11, 12, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#ffd426';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-11.5, -2.5);
  ctx.quadraticCurveTo(0, -1, 11.5, -2.5);
  ctx.stroke();

  ctx.fillStyle = '#ffe853';
  ctx.save();
  ctx.translate(-2, -10);
  pathStar(ctx, 3.2, 1.4);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(4.5, -14.5);
  pathStar(ctx, 2.3, 1.0);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/** Dibuja al jefe centrado en (boss.x, boss.y). t en segundos. */
export function drawBoss(ctx, boss, t) {
  const { kind, x, y, hp = 1, max = 1, angry = false } = boss;
  const ratio = max > 0 ? Math.max(0, Math.min(1, hp / max)) : 0;

  const flapAngle = Math.sin(t * (angry ? 15 : 8.5)) * (angry ? 0.55 : 0.42);
  const bobY = Math.sin(t * (angry ? 6 : 3.2)) * (angry ? 3.5 : 2.5);
  const tilt = Math.cos(t * 2.6) * (angry ? 0.08 : 0.045);
  const blink = t % 3.4 > 3.22; // parpadeo cada ~3,4 s

  ctx.save();
  ctx.translate(x, y + bobY);
  ctx.rotate(tilt);
  ctx.scale(SCALE, SCALE);

  drawFruitSack(ctx, ratio, angry, t);

  if (kind === 'cuervo') drawCuervo(ctx, flapAngle, angry, blink);
  else if (kind === 'gaviota') drawGaviota(ctx, flapAngle, angry, blink);
  else drawBuho(ctx, flapAngle, angry, blink);

  if (angry) drawAngrySteam(ctx, t);

  ctx.restore();
}

/** Barra de vida del jefe (lo que le queda en el saco), con un iconito del saco a la izquierda. */
export function drawBossBar(ctx, boss, x, y, w) {
  const { hp = 0, max = 1, angry = false } = boss;
  const ratio = max > 0 ? Math.max(0, Math.min(1, hp / max)) : 0;

  const h = 14;
  const iconPad = 24;
  const barW = Math.max(20, w - iconPad);
  const radius = h * 0.5;

  ctx.save();
  ctx.translate(x + iconPad, y);

  // Halo claro para leerse sobre cielo oscuro
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 4.5;
  pathRoundRect(ctx, -1, -1, barW + 2, h + 2, radius + 1);
  ctx.stroke();

  // Fondo oscuro
  ctx.fillStyle = '#241b35';
  pathRoundRect(ctx, 0, 0, barW, h, radius);
  ctx.fill();

  // Relleno con degradado cacheado (coordenadas locales)
  if (ratio > 0) {
    const fillW = Math.max(h * 0.75, barW * ratio);
    const fillGrad = getCachedGradient(ctx, angry ? 'bar_fill_angry' : 'bar_fill_normal', (c) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      if (angry) {
        g.addColorStop(0, '#ff8fa3');
        g.addColorStop(0.55, '#ff5c7a');
        g.addColorStop(1, '#d92648');
      } else {
        g.addColorStop(0, '#fff078');
        g.addColorStop(0.55, '#ffd019');
        g.addColorStop(1, '#e09600');
      }
      return g;
    });

    ctx.save();
    pathRoundRect(ctx, 0, 0, barW, h, radius);
    ctx.clip();
    ctx.fillStyle = fillGrad;
    pathRoundRect(ctx, 0, 0, fillW, h, radius);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
    pathRoundRect(ctx, 3, 2, Math.max(0, fillW - 6), h * 0.34, 2.5);
    ctx.fill();
    ctx.restore();
  }

  // Contorno oscuro para leerse sobre cielo claro
  ctx.strokeStyle = '#1f142e';
  ctx.lineWidth = 2.2;
  pathRoundRect(ctx, 0, 0, barW, h, radius);
  ctx.stroke();

  // Iconito del saco
  ctx.translate(-12, h * 0.5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(0, 0.5, 10.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = angry ? '#ff5c7a' : '#ff3b5c';
  ctx.beginPath();
  ctx.arc(-2.2, -4.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7ed926';
  ctx.beginPath();
  ctx.arc(2.2, -4.5, 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d99848';
  ctx.strokeStyle = '#2b1608';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-4, -3);
  ctx.bezierCurveTo(-8.5, 0, -7.5, 8.5, 0, 8.5);
  ctx.bezierCurveTo(7.5, 8.5, 8.5, 0, 4, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#5c2e0e';
  ctx.beginPath();
  ctx.moveTo(-4, -2.5);
  ctx.lineTo(4, -2.5);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 245, 220, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-2.5, 3, 1.3, 2.6, -0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
