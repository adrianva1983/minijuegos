// Retratos animados de los rivales de Parejas (diseño de Gemini, revisado).
// drawRival(ctx, id, mood, t): retrato en un lienzo lógico de 96 × 96.
// id: 'raton' | 'pulpo' | 'robot'. mood: 'idle' | 'think' | 'happy' | 'sad'.

const OUTLINE = '#1b1636';
const PI2 = Math.PI * 2;
const gradCache = new WeakMap();
// Halo de la antena del robot: 11 niveles precalculados para no crear cadenas cada fotograma.
const HALO = Array.from({ length: 11 }, (_, i) => `rgba(255, 220, 70, ${(0.25 + (0.55 + 0.45 * (i / 5 - 1)) * 0.35).toFixed(3)})`);

/** Degradados fijos del retrato (coordenadas 0..96), uno por contexto. */
function getGradients(ctx) {
  let g = gradCache.get(ctx);
  if (g) return g;

  const ratonFur = ctx.createLinearGradient(0, 26, 0, 86);
  ratonFur.addColorStop(0, '#a399bc');
  ratonFur.addColorStop(1, '#796f94');

  const ratonEar = ctx.createRadialGradient(30, 32, 2, 30, 32, 18);
  ratonEar.addColorStop(0, '#ffb8cf');
  ratonEar.addColorStop(1, '#e67ea2');

  const pulpoSkin = ctx.createLinearGradient(0, 22, 0, 88);
  pulpoSkin.addColorStop(0, '#ff8e88');
  pulpoSkin.addColorStop(1, '#dc4c56');

  const robotMetal = ctx.createLinearGradient(0, 22, 0, 90);
  robotMetal.addColorStop(0, '#7ba4cc');
  robotMetal.addColorStop(1, '#44688f');

  const robotScreen = ctx.createLinearGradient(0, 34, 0, 66);
  robotScreen.addColorStop(0, '#13283d');
  robotScreen.addColorStop(1, '#091522');

  const bubble = ctx.createLinearGradient(0, 6, 0, 26);
  bubble.addColorStop(0, '#ffffff');
  bubble.addColorStop(1, '#dce3f5');

  g = { ratonFur, ratonEar, pulpoSkin, robotMetal, robotScreen, bubble };
  gradCache.set(ctx, g);
  return g;
}

/** Parpadeo breve cada ~3,2 s. */
function isBlinking(t) {
  const cycle = t % 3.2;
  return cycle > 2.95 && cycle < 3.12;
}

function roundRectPath(ctx, x, y, w, h, r) {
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

/** Bocadillo con «…» cuando el rival piensa. */
function drawThinkBubble(ctx, g, t) {
  ctx.save();
  ctx.translate(0, Math.sin(t * 3.5) * 1.4);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = g.bubble;

  ctx.beginPath();
  ctx.arc(69, 28, 2.2, 0, PI2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(73, 23, 3.2, 0, PI2);
  ctx.fill();
  ctx.stroke();

  roundRectPath(ctx, 68, 5, 24, 15, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#332d59';
  for (let i = 0; i < 3; i++) {
    const pulse = Math.sin(t * 6 - i * 1.1) > 0.2 ? -1.2 : 0;
    ctx.beginPath();
    ctx.arc(75 + i * 5, 12.5 + pulse, 1.5, 0, PI2);
    ctx.fill();
  }
  ctx.restore();
}

/** Gotita de sudor cuando el rival está triste. */
function drawSweatDrop(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y + (t * 8) % 5);
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.bezierCurveTo(4, 0, 4, 5, 0, 5);
  ctx.bezierCurveTo(-4, 5, -4, 0, 0, -5);
  ctx.closePath();
  ctx.fillStyle = '#5ce1ff';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-1.2, 1.2, 1, 0, PI2);
  ctx.fill();
  ctx.restore();
}

/** Ratón Despistado: gris lila, orejas rosas, gafas torcidas y lápiz en la oreja. */
function drawRaton(ctx, g, mood, t) {
  const breath = Math.sin(t * 2.4) * 1.3;
  const tilt = Math.sin(t * 1.5) * 0.035;
  const pencilWobble = Math.sin(t * 3.1) * 0.06;
  const blink = isBlinking(t);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.8;

  // Jersey naranja
  ctx.fillStyle = '#ff9248';
  ctx.beginPath();
  ctx.moveTo(22, 95);
  ctx.quadraticCurveTo(24, 74, 48, 74);
  ctx.quadraticCurveTo(72, 74, 74, 95);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffe2b8';
  ctx.beginPath();
  ctx.ellipse(48, 75, 10, 4.5, 0, 0, Math.PI);
  ctx.fill();
  ctx.stroke();

  // Cabeza
  ctx.save();
  ctx.translate(48, 52 + breath);
  ctx.rotate(tilt);
  ctx.translate(-48, -52);

  // Lápiz detrás de la oreja derecha
  ctx.save();
  ctx.translate(68, 34);
  ctx.rotate(0.42 + pencilWobble);
  ctx.fillStyle = '#ffd13b';
  ctx.fillRect(-3, -18, 6, 26);
  ctx.strokeRect(-3, -18, 6, 26);
  ctx.fillStyle = '#ff7aa2';
  ctx.fillRect(-3, -23, 6, 5);
  ctx.strokeRect(-3, -23, 6, 5);
  ctx.fillStyle = '#f5cfa0';
  ctx.beginPath();
  ctx.moveTo(-3, 8);
  ctx.lineTo(3, 8);
  ctx.lineTo(0, 15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Orejas
  ctx.fillStyle = g.ratonFur;
  ctx.beginPath();
  ctx.arc(26, 31, 16, 0, PI2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = g.ratonEar;
  ctx.beginPath();
  ctx.arc(27, 32, 10.5, 0, PI2);
  ctx.fill();

  ctx.fillStyle = g.ratonFur;
  ctx.beginPath();
  ctx.arc(70, 31, 16, 0, PI2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f48fb1';
  ctx.beginPath();
  ctx.arc(69, 32, 10.5, 0, PI2);
  ctx.fill();

  // Cara
  ctx.fillStyle = g.ratonFur;
  ctx.beginPath();
  ctx.moveTo(48, 25);
  ctx.bezierCurveTo(68, 25, 72, 46, 67, 61);
  ctx.quadraticCurveTo(48, 72, 29, 61);
  ctx.bezierCurveTo(24, 46, 28, 25, 48, 25);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#c5bdd9';
  ctx.beginPath();
  ctx.ellipse(43, 31, 7, 3, -0.2, 0, PI2);
  ctx.fill();

  // Mechón
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(47, 25);
  ctx.quadraticCurveTo(44, 17, 51, 16);
  ctx.moveTo(49, 25);
  ctx.quadraticCurveTo(53, 18, 57, 20);
  ctx.stroke();

  // Bigotes
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(31, 56);
  ctx.lineTo(18, 53);
  ctx.moveTo(31, 60);
  ctx.lineTo(19, 62);
  ctx.moveTo(65, 56);
  ctx.lineTo(78, 53);
  ctx.moveTo(65, 60);
  ctx.lineTo(77, 62);
  ctx.stroke();

  // Ojos
  const lookX = mood === 'think' ? 2.2 : 0;
  const lookY = mood === 'think' ? -2.2 : 0;
  if (mood === 'happy') {
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(39, 47, 5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(57, 46, 5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (blink) {
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(34, 47);
    ctx.lineTo(44, 47);
    ctx.moveTo(52, 46);
    ctx.lineTo(62, 46);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(39, 46, 5.2, 0, PI2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(57, 45, 5.2, 0, PI2);
    ctx.fill();
    ctx.stroke();

    // Pupilas algo bizcas en reposo: despistado
    ctx.fillStyle = OUTLINE;
    const p1x = mood === 'idle' ? 40.2 : 39 + lookX;
    const p2x = mood === 'idle' ? 55.8 : 57 + lookX;
    ctx.beginPath();
    ctx.arc(p1x, 46 + lookY, 2.4, 0, PI2);
    ctx.arc(p2x, 45 + lookY, 2.4, 0, PI2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p1x - 0.8, 45 + lookY, 0.9, 0, PI2);
    ctx.arc(p2x - 0.8, 44 + lookY, 0.9, 0, PI2);
    ctx.fill();
  }

  // Cejas
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  if (mood === 'sad') {
    ctx.moveTo(33, 40);
    ctx.lineTo(43, 37);
    ctx.moveTo(53, 37);
    ctx.lineTo(63, 40);
  } else if (mood === 'think') {
    ctx.moveTo(34, 38);
    ctx.lineTo(43, 39);
    ctx.moveTo(53, 35);
    ctx.lineTo(62, 37);
  } else {
    ctx.moveTo(34, 38);
    ctx.lineTo(43, 37);
    ctx.moveTo(53, 36);
    ctx.lineTo(62, 38);
  }
  ctx.stroke();

  // Gafas redondas torcidas
  ctx.save();
  ctx.translate(48, 46);
  ctx.rotate(-0.08);
  ctx.strokeStyle = '#382c5c';
  ctx.lineWidth = 2.3;
  ctx.fillStyle = 'rgba(215, 245, 255, 0.25)';
  ctx.beginPath();
  ctx.arc(-9.5, 0.5, 8.2, 0, PI2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(9.5, -0.5, 8.2, 0, PI2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1.3, 0);
  ctx.lineTo(1.3, 0);
  ctx.moveTo(-17.7, 0);
  ctx.lineTo(-21, -2);
  ctx.moveTo(17.7, -1);
  ctx.lineTo(21, -3);
  ctx.stroke();
  ctx.restore();

  // Hocico
  ctx.fillStyle = '#ff85ad';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(48, 55, 4.2, 3, 0, 0, PI2);
  ctx.fill();
  ctx.stroke();

  // Boca
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (mood === 'happy') {
    ctx.fillStyle = '#d94862';
    ctx.arc(48, 59, 6.5, 0.05 * Math.PI, 0.95 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(46.2, 59.2, 3.6, 2.5);
  } else if (mood === 'sad') {
    ctx.arc(48, 65, 5.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (mood === 'think') {
    ctx.moveTo(44, 61);
    ctx.quadraticCurveTo(48, 60, 52, 62);
    ctx.stroke();
  } else {
    ctx.arc(48, 59.5, 4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  ctx.restore();

  if (mood === 'think') drawThinkBubble(ctx, g, t);
  if (mood === 'sad') drawSweatDrop(ctx, 73, 44, t);
}

/** Pulpo Listillo: coral, birrete de graduación, monóculo y tentáculos. */
function drawPulpo(ctx, g, mood, t) {
  const bob = Math.sin(t * 2.6) * 1.5;
  const wave = Math.sin(t * 3.4);
  const blink = isBlinking(t);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.8;

  // Tentáculos traseros
  ctx.fillStyle = '#d94854';
  ctx.beginPath();
  ctx.moveTo(27, 74);
  ctx.quadraticCurveTo(14 + wave * 3, 78, 17, 92);
  ctx.quadraticCurveTo(25, 93, 33, 81);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(69, 74);
  ctx.quadraticCurveTo(82 - wave * 3, 78, 79, 92);
  ctx.quadraticCurveTo(71, 93, 63, 81);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(0, bob);

  // Manto
  ctx.fillStyle = g.pulpoSkin;
  ctx.beginPath();
  ctx.moveTo(27, 66);
  ctx.bezierCurveTo(20, 42, 30, 22, 48, 22);
  ctx.bezierCurveTo(66, 22, 76, 42, 69, 66);
  ctx.quadraticCurveTo(48, 75, 27, 66);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffb5b0';
  ctx.beginPath();
  ctx.ellipse(37, 36, 5.5, 9, -0.35, 0, PI2);
  ctx.fill();

  // Birrete
  ctx.save();
  ctx.translate(48, 23);
  ctx.rotate(-0.07);
  ctx.fillStyle = '#2d2654';
  ctx.beginPath();
  ctx.moveTo(-14, 2);
  ctx.lineTo(-12, -5);
  ctx.lineTo(12, -5);
  ctx.lineTo(14, 2);
  ctx.quadraticCurveTo(0, 6, -14, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#3c336e';
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(24, -6);
  ctx.lineTo(0, 1);
  ctx.lineTo(-24, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Borla
  const tassel = Math.sin(t * 2.6 - 0.5) * 2;
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(16, -3);
  ctx.lineTo(17 + tassel, 8);
  ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(0, -6, 2.2, 0, PI2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;

  // Ojos
  const lookX = mood === 'think' ? 2 : 0;
  const lookY = mood === 'think' ? -2 : 0;
  if (mood === 'happy') {
    ctx.beginPath();
    ctx.arc(39, 49, 4.8, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(57, 49, 4.8, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (blink) {
    ctx.beginPath();
    ctx.moveTo(34, 49);
    ctx.lineTo(44, 49);
    ctx.moveTo(52, 49);
    ctx.lineTo(62, 49);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(39, 49, 5.2, 0, PI2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(57, 49, 5.4, 0, PI2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(39 + lookX, 49 + lookY, 2.5, 0, PI2);
    ctx.arc(57 + lookX, 49 + lookY, 2.5, 0, PI2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(38 + lookX, 48 + lookY, 1, 0, PI2);
    ctx.arc(56 + lookX, 48 + lookY, 1, 0, PI2);
    ctx.fill();
  }

  // Monóculo dorado
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 2.3;
  ctx.fillStyle = 'rgba(255, 248, 210, 0.2)';
  ctx.beginPath();
  ctx.arc(57, 49, 8.2, 0, PI2);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(65.2, 49);
  ctx.quadraticCurveTo(69, 58, 65, 67);
  ctx.stroke();

  // Cejas
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (mood === 'sad') {
    ctx.moveTo(33, 43);
    ctx.lineTo(43, 40);
    ctx.moveTo(52, 39);
    ctx.lineTo(63, 42);
  } else {
    ctx.moveTo(34, 41);
    ctx.lineTo(44, 42);
    ctx.moveTo(51, 38);
    ctx.quadraticCurveTo(57, 35, 63, 38);
  }
  ctx.stroke();

  // Boca
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  if (mood === 'happy') {
    ctx.fillStyle = '#8f1d2c';
    ctx.arc(48, 59, 6, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'sad') {
    ctx.moveTo(42, 63);
    ctx.quadraticCurveTo(48, 58, 54, 63);
    ctx.stroke();
  } else if (mood === 'think') {
    ctx.fillStyle = '#b52b3b';
    ctx.arc(50, 61, 3, 0, PI2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.moveTo(43, 60);
    ctx.quadraticCurveTo(49, 63, 55, 58);
    ctx.stroke();
  }

  // Tentáculos delanteros con ventosas
  ctx.fillStyle = g.pulpoSkin;
  ctx.beginPath();
  ctx.moveTo(32, 68);
  ctx.quadraticCurveTo(24, 82 + wave * 2, 34, 92);
  ctx.quadraticCurveTo(42, 92, 44, 73);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(64, 68);
  ctx.quadraticCurveTo(72, 82 - wave * 2, 62, 92);
  ctx.quadraticCurveTo(54, 92, 52, 73);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffc4be';
  ctx.beginPath();
  ctx.arc(33, 83, 2.1, 0, PI2);
  ctx.arc(36, 88, 1.8, 0, PI2);
  ctx.arc(63, 83, 2.1, 0, PI2);
  ctx.arc(60, 88, 1.8, 0, PI2);
  ctx.fill();

  ctx.restore();

  if (mood === 'think') drawThinkBubble(ctx, g, t);
  if (mood === 'sad') drawSweatDrop(ctx, 22, 42, t);
}

/** Robot Memorión: azul acero, antena luminosa, pantalla con ojos LED y tarjeta de memoria. */
function drawRobot(ctx, g, mood, t) {
  const hover = Math.sin(t * 3.0) * 1.4;
  const wobble = Math.sin(t * 5.0);
  const glow = 0.55 + 0.45 * wobble;
  const blink = isBlinking(t);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.8;

  // Hombros, cuello y pecho
  ctx.fillStyle = g.robotMetal;
  roundRectPath(ctx, 22, 74, 52, 20, 9);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#334c6b';
  ctx.fillRect(41, 67, 14, 9);
  ctx.strokeRect(41, 67, 14, 9);

  ctx.fillStyle = '#3ef2c8';
  roundRectPath(ctx, 38, 81, 20, 6, 3);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(0, hover);

  // Auriculares
  ctx.fillStyle = '#ff9f38';
  roundRectPath(ctx, 18, 41, 7, 18, 3);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, 71, 41, 7, 18, 3);
  ctx.fill();
  ctx.stroke();

  // Antena con halo (sin shadowBlur)
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(33, 26);
  ctx.lineTo(31, 14);
  ctx.stroke();

  ctx.fillStyle = HALO[Math.round((wobble + 1) * 5)];
  ctx.beginPath();
  ctx.arc(31, 12, 6 + glow * 2.5, 0, PI2);
  ctx.fill();

  ctx.fillStyle = glow > 0.65 ? '#fff078' : '#ffb703';
  ctx.beginPath();
  ctx.arc(31, 12, 4.3, 0, PI2);
  ctx.fill();
  ctx.stroke();

  // Tarjeta de memoria
  ctx.save();
  ctx.translate(60, 21);
  ctx.rotate(0.14);
  ctx.fillStyle = '#2ec4b6';
  ctx.beginPath();
  ctx.moveTo(-7, 7);
  ctx.lineTo(-7, -8);
  ctx.lineTo(3, -8);
  ctx.lineTo(7, -4);
  ctx.lineTo(7, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-4.5, -5.5, 2, 4);
  ctx.fillRect(-1.2, -5.5, 2, 4);
  ctx.fillRect(2.1, -5.5, 2, 4);
  ctx.restore();

  // Cabeza y pantalla
  ctx.fillStyle = g.robotMetal;
  roundRectPath(ctx, 23, 26, 50, 43, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#a8c9ea';
  roundRectPath(ctx, 28, 29, 40, 3.5, 2);
  ctx.fill();

  ctx.fillStyle = g.robotScreen;
  roundRectPath(ctx, 29, 34, 38, 29, 7);
  ctx.fill();
  ctx.stroke();

  let led = '#3ef2ff';
  if (mood === 'happy') led = '#4ef58c';
  else if (mood === 'sad') led = '#ff6b8b';
  else if (mood === 'think') led = '#ffd166';

  ctx.strokeStyle = led;
  ctx.fillStyle = led;
  ctx.lineWidth = 2.6;

  // Ojos LED
  const lookX = mood === 'think' ? 2.5 : 0;
  const lookY = mood === 'think' ? -1.8 : 0;
  if (mood === 'happy') {
    ctx.beginPath();
    ctx.moveTo(35, 48);
    ctx.lineTo(39.5, 43);
    ctx.lineTo(44, 48);
    ctx.moveTo(52, 48);
    ctx.lineTo(56.5, 43);
    ctx.lineTo(61, 48);
    ctx.stroke();
  } else if (mood === 'sad') {
    ctx.beginPath();
    ctx.moveTo(35, 44);
    ctx.lineTo(43, 47);
    ctx.lineTo(35, 49);
    ctx.moveTo(61, 44);
    ctx.lineTo(53, 47);
    ctx.lineTo(61, 49);
    ctx.stroke();
  } else if (blink) {
    ctx.beginPath();
    ctx.moveTo(35, 46);
    ctx.lineTo(44, 46);
    ctx.moveTo(52, 46);
    ctx.lineTo(61, 46);
    ctx.stroke();
  } else {
    roundRectPath(ctx, 36 + lookX, 42 + lookY, 7, 8, 2.5);
    ctx.fill();
    roundRectPath(ctx, 53 + lookX, 42 + lookY, 7, 8, 2.5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(37.5 + lookX, 43.5 + lookY, 2.2, 2.2);
    ctx.fillRect(54.5 + lookX, 43.5 + lookY, 2.2, 2.2);
  }

  // Boca LED
  ctx.strokeStyle = led;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  if (mood === 'happy') {
    ctx.arc(48, 53, 6, 0.1 * Math.PI, 0.9 * Math.PI);
  } else if (mood === 'sad') {
    ctx.moveTo(41, 57);
    ctx.lineTo(45, 55);
    ctx.lineTo(51, 55);
    ctx.lineTo(55, 57);
  } else if (mood === 'think') {
    ctx.moveTo(40, 55);
    ctx.lineTo(44, 53);
    ctx.lineTo(48, 57);
    ctx.lineTo(52, 53);
    ctx.lineTo(56, 55);
  } else {
    ctx.moveTo(42, 55);
    ctx.lineTo(54, 55);
  }
  ctx.stroke();

  ctx.restore();

  if (mood === 'think') drawThinkBubble(ctx, g, t);
  if (mood === 'sad') drawSweatDrop(ctx, 21, 35, t);
}

export function drawRival(ctx, id, mood = 'idle', t = 0) {
  ctx.clearRect(0, 0, 96, 96);
  ctx.save();
  const g = getGradients(ctx);
  if (id === 'pulpo') drawPulpo(ctx, g, mood, t);
  else if (id === 'robot') drawRobot(ctx, g, mood, t);
  else drawRaton(ctx, g, mood, t);
  ctx.restore();
}
