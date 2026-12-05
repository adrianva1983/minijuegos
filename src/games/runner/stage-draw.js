// Dibujo de los elementos del modo Etapas (coordenadas del mundo; el ctx ya va trasladado a -camX).
// Gráficos diseñados con Gemini.
import { GROUND } from './logic.js';
import { drawBlock, drawDrone, drawCoin } from './scene.js';

const REWARD_ICON = { energy: '🔋', shield: '🛡️', magnet: '🧲', coins: '🪙' };

// Caché de degradados por contexto (ninguno se crea en cada fotograma); se usan con ctx.translate
const gradCache = new WeakMap();
function getCachedGrad(ctx, key, factory) {
  let map = gradCache.get(ctx);
  if (!map) {
    map = new Map();
    gradCache.set(ctx, map);
  }
  let g = map.get(key);
  if (!g) {
    g = factory(ctx);
    map.set(key, g);
  }
  return g;
}

/** Pasarela metálica flotante con raíles neón y ranuras de ventilación. */
function drawPlatform(ctx, b) {
  const { x, y, w, h } = b;
  const bodyGrad = getCachedGrad(ctx, 'platBody', (c) => {
    const g = c.createLinearGradient(0, 0, 0, 14);
    g.addColorStop(0, '#363078');
    g.addColorStop(0.55, '#2b2660');
    g.addColorStop(1, '#14122b');
    return g;
  });

  ctx.save();
  ctx.translate(x, y);

  // Halo inferior sutil
  ctx.fillStyle = 'rgba(75, 227, 193, 0.14)';
  ctx.fillRect(4, h - 1, w - 8, 4);

  // Estructura principal biselada
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 4);
  ctx.fill();

  // Contorno metálico oscuro
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#14122b';
  ctx.stroke();

  // Raíl superior neón verde agua con brillo celeste central
  ctx.fillStyle = '#4be3c1';
  ctx.fillRect(3, 0.5, w - 6, 3);
  ctx.fillStyle = '#9be7ff';
  ctx.fillRect(6, 1, w - 12, 1.2);

  // Tapa inferior de refuerzo
  ctx.fillStyle = '#14122b';
  ctx.fillRect(5, h - 3.5, w - 10, 2.5);

  // Remaches laterales en los extremos
  ctx.fillStyle = '#9be7ff';
  ctx.fillRect(4, 5.5, 2.5, 2.5);
  ctx.fillRect(w - 6.5, 5.5, 2.5, 2.5);

  // Ranuras iluminadas en el cuerpo de la viga
  for (let rx = 13; rx < w - 16; rx += 20) {
    ctx.fillStyle = '#14122b';
    ctx.fillRect(rx, 5.5, 11, 4);
    ctx.fillStyle = 'rgba(75, 227, 193, 0.45)';
    ctx.fillRect(rx + 1, 6.5, 9, 2);
  }

  ctx.restore();
}

/** Cápsula de suministro energético (32x32) que late antes de abrirse desde abajo. */
function drawCapsule(ctx, b, t) {
  const { x, y, w, h, used } = b;
  const cx = w / 2;
  const cy = h / 2;
  const pulse = used ? 0 : 0.5 + 0.5 * Math.sin(t * 5.2 + x * 0.025);

  const shellGrad = getCachedGrad(ctx, 'capShell', (c) => {
    const g = c.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, '#3a3480');
    g.addColorStop(1, '#14122b');
    return g;
  });

  const coreGrad = getCachedGrad(ctx, 'capCore', (c) => {
    const g = c.createRadialGradient(16, 16, 2, 16, 16, 12);
    g.addColorStop(0, '#9be7ff');
    g.addColorStop(0.55, '#4be3c1');
    g.addColorStop(1, 'rgba(75, 227, 193, 0)');
    return g;
  });

  ctx.save();
  ctx.translate(x, y);

  // Aura exterior pulsante cuando está cargada
  if (!used) {
    ctx.fillStyle = `rgba(255, 207, 63, ${0.14 + pulse * 0.16})`;
    ctx.beginPath();
    ctx.roundRect(-3 - pulse * 1.5, -3 - pulse * 1.5, w + 6 + pulse * 3, h + 6 + pulse * 3, 11);
    ctx.fill();
  }

  // Carcasa redondeada con esquinas blindadas
  ctx.fillStyle = used ? '#232046' : shellGrad;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 8);
  ctx.fill();

  ctx.lineWidth = 2;
  ctx.strokeStyle = used ? '#433e70' : '#ffcf3f';
  ctx.stroke();

  // Abrazaderas metálicas en las 4 esquinas
  ctx.fillStyle = used ? '#34305c' : '#2b2660';
  ctx.fillRect(1, 1, 7, 5);
  ctx.fillRect(w - 8, 1, 7, 5);
  ctx.fillRect(1, h - 6, 7, 5);
  ctx.fillRect(w - 8, h - 6, 7, 5);

  // Visor central de contención
  ctx.fillStyle = '#14122b';
  ctx.beginPath();
  ctx.arc(cx, cy, 10.5, 0, Math.PI * 2);
  ctx.fill();

  if (!used) {
    // Plasma interno palpitante
    ctx.save();
    ctx.translate(cx, cy);
    const scale = 0.88 + pulse * 0.22;
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Anillo giratorio segmentado de energía
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 2.6);
    ctx.strokeStyle = '#ffcf3f';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, 8.2, i * ((Math.PI * 2) / 3), i * ((Math.PI * 2) / 3) + 1.15);
      ctx.stroke();
    }
    ctx.restore();

    // Núcleo en forma de rayo luminoso
    ctx.fillStyle = '#14122b';
    ctx.beginPath();
    ctx.moveTo(cx + 1.5, cy - 6);
    ctx.lineTo(cx - 4, cy + 0.5);
    ctx.lineTo(cx - 0.5, cy + 0.5);
    ctx.lineTo(cx - 1.5, cy + 6);
    ctx.lineTo(cx + 4, cy - 0.5);
    ctx.lineTo(cx + 0.5, cy - 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath();
    ctx.moveTo(cx + 1.2, cy - 5);
    ctx.lineTo(cx - 3.2, cy + 0.4);
    ctx.lineTo(cx - 0.3, cy + 0.4);
    ctx.lineTo(cx - 1.2, cy + 5);
    ctx.lineTo(cx + 3.2, cy - 0.4);
    ctx.lineTo(cx + 0.3, cy - 0.4);
    ctx.closePath();
    ctx.fill();

    // Placa inferior de impacto (indica que se golpea desde abajo)
    ctx.fillStyle = `rgba(255, 207, 63, ${0.65 + pulse * 0.35})`;
    ctx.fillRect(8, h - 3.5, w - 16, 2.5);
  } else {
    // Apagada: núcleo vacío con líneas de descarga
    ctx.strokeStyle = '#3b3668';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - 4, cy);
    ctx.lineTo(cx + 4, cy);
    ctx.stroke();
  }

  ctx.restore();
}

/** Robot rodante enemigo (30x26) que avanza hacia la izquierda con rueda motriz y visor. */
function drawRoller(ctx, e, t) {
  const { x, y, w, h } = e;
  const cx = x + w * 0.52;
  const wheelY = y + h - 9.5;
  const wheelR = 9.5;
  const bob = Math.sin(t * 16 + x * 0.05) * 1.1;

  ctx.save();

  // Sombra de contacto en el suelo
  ctx.fillStyle = 'rgba(20, 18, 43, 0.55)';
  ctx.beginPath();
  ctx.ellipse(cx, y + h, 11, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rueda motriz (gira hacia la izquierda)
  ctx.save();
  ctx.translate(cx, wheelY);
  ctx.rotate(-t * 9.5);

  // Neumático oscuro con banda rosa neón
  ctx.fillStyle = '#14122b';
  ctx.beginPath();
  ctx.arc(0, 0, wheelR, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ff5c7a';
  ctx.stroke();

  // Muescas de tracción
  ctx.fillStyle = '#ff5c7a';
  for (let k = 0; k < 6; k++) {
    ctx.save();
    ctx.rotate((k * Math.PI) / 3);
    ctx.fillRect(-1.5, -wheelR - 0.8, 3, 2.5);
    ctx.restore();
  }

  // Radios interiores y buje amarillo
  ctx.strokeStyle = '#4be3c1';
  ctx.lineWidth = 1.6;
  for (let k = 0; k < 3; k++) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(wheelR - 3, 0);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffcf3f';
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Cabezal del robotito (rebota un poco al rodar)
  const headY = y + 1 + bob;

  // Antena trasera con luz parpadeante
  ctx.strokeStyle = '#9be7ff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx + 6, headY + 2);
  ctx.lineTo(cx + 11, headY - 3);
  ctx.stroke();
  ctx.fillStyle = Math.sin(t * 12) > 0 ? '#ff5c7a' : '#ffcf3f';
  ctx.beginPath();
  ctx.arc(cx + 11.5, headY - 3.5, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Casco redondeado
  ctx.fillStyle = '#2b2660';
  ctx.beginPath();
  ctx.roundRect(cx - 13, headY, 24, 13.5, [8, 8, 4, 4]);
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#ff5c7a';
  ctx.stroke();

  // Franja superior de advertencia
  ctx.fillStyle = '#ff5c7a';
  ctx.fillRect(cx - 8, headY + 1, 14, 2.5);

  // Visor frontal mirando a la izquierda (hacia donde avanza)
  ctx.fillStyle = '#14122b';
  ctx.beginPath();
  ctx.roundRect(cx - 12, headY + 4, 17, 6.5, 3);
  ctx.fill();

  // Ojos LED fruncidos (simpáticos pero decididos)
  ctx.fillStyle = '#ffcf3f';
  ctx.beginPath();
  ctx.moveTo(cx - 10, headY + 5.5);
  ctx.lineTo(cx - 5.5, headY + 6.8);
  ctx.lineTo(cx - 5.5, headY + 9);
  ctx.lineTo(cx - 10, headY + 9);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 2, headY + 5.5);
  ctx.lineTo(cx - 2.5, headY + 6.8);
  ctx.lineTo(cx - 2.5, headY + 9);
  ctx.lineTo(cx + 2, headY + 9);
  ctx.closePath();
  ctx.fill();

  // Parachoques frontal
  ctx.fillStyle = '#9be7ff';
  ctx.fillRect(cx - 14.5, headY + 9.5, 3.5, 3);

  ctx.restore();
}

/** Pinchos eléctricos en el suelo (ancho e.w, alto 14) con arco voltaico y chispas. */
function drawSpikes(ctx, e, t) {
  const { x, y, w } = e;
  const n = Math.max(2, Math.round(w / 13));
  const step = w / n;
  const baseTop = GROUND - 4;
  const flicker = 0.5 + 0.5 * Math.sin(t * 28 + x * 0.1);

  // Resplandor en la base
  ctx.fillStyle = `rgba(255, 92, 122, ${0.16 + flicker * 0.14})`;
  ctx.fillRect(x - 2, y + 2, w + 4, GROUND - y - 2);

  // Dientes de plasma
  for (let i = 0; i < n; i++) {
    const sx = x + i * step;
    const mid = sx + step * 0.5;
    const alt = Math.sin(t * 22 + i * 1.9) > 0;
    // Exterior rosa peligro
    ctx.fillStyle = '#ff5c7a';
    ctx.beginPath();
    ctx.moveTo(sx + 1, baseTop);
    ctx.lineTo(mid, y);
    ctx.lineTo(sx + step - 1, baseTop);
    ctx.closePath();
    ctx.fill();
    // Filo interior celeste o amarillo
    ctx.fillStyle = alt ? '#9be7ff' : '#ffcf3f';
    ctx.beginPath();
    ctx.moveTo(sx + step * 0.28, baseTop);
    ctx.lineTo(mid, y + 3.2);
    ctx.lineTo(sx + step * 0.72, baseTop);
    ctx.closePath();
    ctx.fill();
  }

  // Arco eléctrico entre las puntas
  ctx.strokeStyle = flicker > 0.45 ? '#9be7ff' : '#4be3c1';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const px = x + (i + 0.5) * step;
    const jitter = Math.sin(t * 37 + i * 4.3) * 2.2;
    if (i === 0) ctx.moveTo(px, y + jitter);
    else ctx.lineTo(px, y + jitter);
  }
  ctx.stroke();

  // Chispas que suben
  for (let i = 0; i < n; i++) {
    const phase = (t * 2.4 + i * 0.37 + x * 0.01) % 1;
    const sparkX = x + (i + 0.5) * step + Math.sin(t * 15 + i * 3) * 3;
    const sparkY = y - phase * 9;
    const alpha = (1 - phase) * 0.9;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255, 207, 63, ${alpha})` : `rgba(155, 231, 255, ${alpha})`;
    ctx.fillRect(sparkX - 1.2, sparkY - 1.2, 2.4, 2.4);
  }

  // Zócalo generador metálico
  ctx.fillStyle = '#14122b';
  ctx.fillRect(x, baseTop, w, 4);
  ctx.fillStyle = '#2b2660';
  ctx.fillRect(x + 1, baseTop + 0.5, w - 2, 2);

  // Nodos aislantes bajo cada pincho
  ctx.fillStyle = '#ffcf3f';
  for (let i = 0; i < n; i++) ctx.fillRect(x + (i + 0.5) * step - 1.5, baseTop + 0.5, 3, 2);
}

/** Arco de meta neón (ancho ~100, alto 150 desde GROUND) con letrero «META» y cortina de luz. */
function drawGoal(ctx, x, t) {
  const top = GROUND - 150;
  const cx = x + 50;
  const pulse = 0.5 + 0.5 * Math.sin(t * 4.5);

  const beamGrad = getCachedGrad(ctx, 'goalBeam', (c) => {
    const g = c.createLinearGradient(0, 0, 0, 140);
    g.addColorStop(0, 'rgba(75, 227, 193, 0.32)');
    g.addColorStop(0.6, 'rgba(155, 231, 255, 0.12)');
    g.addColorStop(1, 'rgba(255, 207, 63, 0.26)');
    return g;
  });
  const pillarGrad = getCachedGrad(ctx, 'goalPillar', (c) => {
    const g = c.createLinearGradient(0, 0, 14, 0);
    g.addColorStop(0, '#14122b');
    g.addColorStop(0.5, '#2b2660');
    g.addColorStop(1, '#14122b');
    return g;
  });

  // Cortina holográfica
  ctx.save();
  ctx.translate(x + 8, top + 10);
  ctx.fillStyle = beamGrad;
  ctx.fillRect(0, 0, 84, 140);
  // Líneas de escaneo que suben
  ctx.fillStyle = 'rgba(155, 231, 255, 0.35)';
  for (let k = 0; k < 4; k++) {
    const scanY = 136 - ((t * 55 + k * 35) % 134);
    ctx.fillRect(6, scanY, 72, 2);
  }
  ctx.restore();

  // Pilares
  for (const px of [x - 4, x + 90]) {
    ctx.save();
    ctx.translate(px, top + 12);
    ctx.fillStyle = pillarGrad;
    ctx.beginPath();
    ctx.roundRect(0, 0, 14, 138, 3);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#4be3c1';
    ctx.stroke();
    // Tira neón vertical
    ctx.fillStyle = '#4be3c1';
    ctx.fillRect(5.5, 8, 3, 122);
    // Anillos baliza
    ctx.fillStyle = '#ffcf3f';
    ctx.fillRect(-1.5, 16, 17, 4);
    ctx.fillRect(-1.5, 76, 17, 4);
    // Base anclada al suelo
    ctx.fillStyle = '#14122b';
    ctx.fillRect(-3, 130, 20, 8);
    ctx.fillStyle = '#ffcf3f';
    ctx.fillRect(-1, 132, 16, 3);
    ctx.restore();
  }

  // Arco superior doble
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#14122b';
  ctx.beginPath();
  ctx.arc(cx, top + 24, 49, Math.PI, 0);
  ctx.stroke();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = '#4be3c1';
  ctx.beginPath();
  ctx.arc(cx, top + 24, 49, Math.PI, 0);
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = `rgba(255, 207, 63, ${0.7 + pulse * 0.3})`;
  ctx.beginPath();
  ctx.arc(cx, top + 24, 43, Math.PI, 0);
  ctx.stroke();

  // Letrero «META»
  const signW = 74;
  const signH = 26;
  const signX = cx - signW / 2;
  const signY = top - 24;
  ctx.fillStyle = `rgba(255, 207, 63, ${0.15 + pulse * 0.15})`;
  ctx.beginPath();
  ctx.roundRect(signX - 3, signY - 3, signW + 6, signH + 6, 9);
  ctx.fill();
  ctx.fillStyle = '#14122b';
  ctx.beginPath();
  ctx.roundRect(signX, signY, signW, signH, 6);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffcf3f';
  ctx.stroke();
  ctx.font = '900 16px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ff5c7a';
  ctx.fillText('META', cx + 1, signY + signH / 2 + 1.5);
  ctx.fillStyle = '#ffcf3f';
  ctx.fillText('META', cx, signY + signH / 2 + 0.5);
  // Pilotos a los lados
  ctx.fillStyle = pulse > 0.5 ? '#4be3c1' : '#9be7ff';
  ctx.fillRect(signX + 5, signY + signH / 2 - 2, 4, 4);
  ctx.fillRect(signX + signW - 9, signY + signH / 2 - 2, 4, 4);
  ctx.textBaseline = 'alphabetic';
}

/** Dibuja lo que se ve entre x0 y x1 (mundo). */
export function drawStageItems(ctx, s, t, x0, x1) {
  const visible = (o) => o.x + (o.w ?? 0) > x0 - 40 && o.x < x1 + 40;
  for (const b of s.solids) {
    if (!b.alive || !visible(b)) continue;
    if (b.kind === 'plat') drawPlatform(ctx, b);
    else if (b.kind === 'crate') drawBlock(ctx, b);
    else drawCapsule(ctx, b, t);
  }
  for (const c of s.coins) if (!c.taken && visible(c)) drawCoin(ctx, c, t);
  for (const e of s.enemies) {
    if (!e.alive || !visible(e)) continue;
    if (e.kind === 'drone') drawDrone(ctx, e, t);
    else if (e.kind === 'roller') drawRoller(ctx, e, t);
    else drawSpikes(ctx, e, t);
  }
  if (s.length > x0 - 120 && s.length < x1 + 120) drawGoal(ctx, s.length, t);
}

/** Escudo de energía alrededor del robot (coordenadas de pantalla del mundo). */
export function drawShieldRing(ctx, p, x, t) {
  const cx = x + p.w / 2;
  const cy = p.y + p.h / 2;
  const rx = p.w * 0.98;
  const ry = p.h * 0.78;
  const pulse = 0.5 + 0.5 * Math.sin(t * 6.5);

  ctx.save();
  ctx.translate(cx, cy);

  // Membrana translúcida
  ctx.fillStyle = `rgba(75, 227, 193, ${0.1 + pulse * 0.08})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Contorno celeste
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = `rgba(155, 231, 255, ${0.65 + pulse * 0.3})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Arcos que giran
  const a1 = t * 3.4;
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#4be3c1';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx + 3, ry + 3, 0, a1, a1 + 1.35);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx + 3, ry + 3, 0, a1 + Math.PI, a1 + Math.PI + 1.35);
  ctx.stroke();

  // Nodos de energía en órbita
  for (let i = 0; i < 2; i++) {
    const ang = a1 + i * Math.PI + 0.68;
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * (rx + 3), Math.sin(ang) * (ry + 3), 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export { REWARD_ICON };
