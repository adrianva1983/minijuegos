import { createRace, stepRace, standings, raceScore, nearest, CUP_POINTS, MAX_SPEED, LAPS, KART_NAMES, DIFFICULTIES, lapClock, raceTime, KART_COLORS, COLOR_NAMES, KART_TYPES, isWrongWay } from './logic.js';
import { packKart, unpackKart, pushSnapshot, sampleBuffer, applySnapshot, raceNames, normalizeCode, SEND_EVERY, INTERP_DELAY } from './net.js';
import { createRoom, joinRoom } from './room.js';
import { showOnlineMenu, showLobby, showCupMenu, showTrackMenu, showGarage } from './lobby.js';
import { createRecorder, sampleGhost, lapGap, gapText, validGhost, replayFrame, recordLines } from './ghost.js';
import { currentUser, trackRecords, submitTrackRecord } from '../../core/online.js';
import { recordMap, recordText, recordRows, shouldSubmitRecord, toMs } from '../../core/records-logic.js';
import { TRAILS, normalizeOwned, migrateOwned, buy, trailColor } from './shop.js';
import { botInput } from './bots.js';
import { createRenderer } from './render.js';
import { TRACKS, CUPS } from './tracks.js';
import { createCanvas } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { createParticles, createShake, createToasts } from '../../core/fx.js';
import { sfx, vibrate, createEngine } from '../../core/audio.js';
import { createMusic } from '../../core/music.js';
import { clamp, angleDiff } from '../../core/math.js';

const ITEM_ICON = { turbo: '⚡', oil: '🛢️', rocket: '🚀', shield: '🛡️', triple: '⚡', magnet: '🧲', storm: '🌩️' };
const ITEM_NAME = { turbo: 'Turbo', oil: 'Mancha de aceite', rocket: 'Cohete', shield: 'Escudo', triple: 'Triple turbo', magnet: 'Imán', storm: 'Tormenta' };
const ordinal = (n) => `${n}.º`;
const MEDAL = ['🥇', '🥈', '🥉'];
const PLACE_COLOR = ['#ffcf3f', '#dfe6f0', '#e09a5b'];
const CONFETTI = ['#ffcf3f', '#ff5c7a', '#4cd964', '#5cb8ff', '#b18cff', '#ff9f43'];

// Configuración del juego en marcha: Derrape Total (dibujo plano) o Derrape Total 3D.
// Los dos comparten este código; solo corre uno a la vez, así que basta con una variable de módulo.
const BASE = { id: 'kart', title: 'Derrape Total', emoji: '🏎️', prefix: 'mj:kart', tracks: TRACKS, cups: CUPS, room: 'kart', render3d: null };
let cfg = BASE;

const NAME_KEY = () => `${cfg.prefix}-name`;
const savedName = () => {
  try { return localStorage.getItem(NAME_KEY()) || currentUser()?.name || ''; } catch { return ''; }
};
const rememberName = (n) => { try { localStorage.setItem(NAME_KEY(), n); } catch { /* sin almacenamiento */ } };
const PREFS_KEY = () => `${cfg.prefix}-prefs`;
const loadPrefs = () => {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY()) ?? '{}');
    return {
      cup: cfg.cups[p.cup] ? p.cup : 0,
      difficulty: DIFFICULTIES[p.difficulty] ? p.difficulty : 'normal',
      look: KART_COLORS[p.look] ? p.look : 0,
      kartType: KART_TYPES[p.kartType] ? p.kartType : 'classic',
      trail: TRAILS[p.trail] ? p.trail : 'none',
    };
  } catch { return { cup: 0, difficulty: 'normal', look: 0, kartType: 'classic', trail: 'none' }; }
};
const savePrefs = (p) => { try { localStorage.setItem(PREFS_KEY(), JSON.stringify({ ...loadPrefs(), ...p })); } catch { /* sin almacenamiento */ } };
// Monedas: las que juntas en las carreras son un saldo que se gasta en el garaje (karts y estelas).
const BANK_KEY = () => `${cfg.prefix}-bank`;
const loadBank = () => { try { return Math.max(0, Number(localStorage.getItem(BANK_KEY())) || 0); } catch { return 0; } };
const setBank = (n) => { try { localStorage.setItem(BANK_KEY(), String(Math.max(0, Math.floor(n)))); } catch { /* sin almacenamiento */ } };
const addToBank = (n) => setBank(loadBank() + n);
// Lo comprado en el garaje. La primera vez, quien ya había juntado monedas conserva sus karts sin pagar.
const OWNED_KEY = () => `${cfg.prefix}-owned`;
const loadOwned = () => {
  try {
    const raw = localStorage.getItem(OWNED_KEY());
    if (raw === null) {
      const o = normalizeOwned(migrateOwned(loadBank(), KART_TYPES), KART_TYPES);
      localStorage.setItem(OWNED_KEY(), JSON.stringify(o));
      return o;
    }
    return normalizeOwned(JSON.parse(raw), KART_TYPES);
  } catch { return normalizeOwned(null, KART_TYPES); }
};
const saveOwned = (o) => { try { localStorage.setItem(OWNED_KEY(), JSON.stringify(o)); } catch { /* sin almacenamiento */ } };
const r1 = (v) => Math.round(v * 10) / 10;
// Mejor vuelta de cada circuito en este dispositivo: { nombre: segundos }
const LAPS_KEY = () => `${cfg.prefix}-laps`;
const loadLapRecords = () => {
  try { return JSON.parse(localStorage.getItem(LAPS_KEY()) ?? '{}') ?? {}; } catch { return {}; }
};
/** Guarda la vuelta si es la mejor del circuito; devuelve true si es récord. */
const saveLapRecord = (track, sec) => {
  const all = loadLapRecords();
  if (all[track] && all[track] <= sec) return false;
  all[track] = Math.round(sec * 100) / 100;
  try { localStorage.setItem(LAPS_KEY(), JSON.stringify(all)); } catch { /* sin almacenamiento */ }
  return true;
};
// Contrarreloj: tu mejor carrera en cada circuito, para correr contra ella (fantasma).
const GHOST_KEY = (track) => `${cfg.prefix}-ghost:${track}`;
const loadGhost = (track) => {
  try {
    const g = JSON.parse(localStorage.getItem(GHOST_KEY(track)) ?? 'null');
    return validGhost(g) ? g : null;
  } catch { return null; }
};
const saveGhost = (track, g) => { try { localStorage.setItem(GHOST_KEY(track), JSON.stringify(g)); } catch { /* sin almacenamiento */ } };

/** Tiempo total de un piloto; «≈» si aún no ha llegado (se calcula a su ritmo). */
const totalText = (race, k) => {
  const { time, estimated } = raceTime(race, k);
  return `${estimated ? '≈' : ''}${lapClock(time)}`;
};
/** Aclaración si alguien sigue en pista. */
const pendingNote = (order) => (order.some((k) => !k.finished) ? '\n≈ aún en pista: tiempo calculado a su ritmo' : '');
/** Línea de resultados con tus vueltas, la mejor marcada con ★. */
const lapsLine = (k) => {
  if (!k.lapTimes?.length) return '';
  const best = Math.min(...k.lapTimes);
  return '\n⏱ Tus vueltas: ' + k.lapTimes.map((v) => (v === best && k.lapTimes.length > 1 ? `★${lapClock(v)}` : lapClock(v))).join(' · ');
};

// ---- HUD (rediseñado con Gemini): degradados y trazado del minimapa cacheados ----
const hudGradCache = new WeakMap();

/** Degradado cacheado por lienzo y clave: los del HUD apenas cambian entre fotogramas. */
function hudGradient(ctx, key, make) {
  let m = hudGradCache.get(ctx);
  if (!m) hudGradCache.set(ctx, (m = new Map()));
  let g = m.get(key);
  if (!g) {
    if (m.size > 80) m.clear(); // al redimensionar cambian las claves
    g = make();
    m.set(key, g);
  }
  return g;
}

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

/**
 * Cronómetro de vueltas, arriba a la izquierda: vuelta en curso, las ya hechas (★ la mejor) y debajo la tabla
 * de récords (recordRows): el tuyo y el de la pista, de vuelta y de carrera (★ dorado si el de la pista es tuyo).
 */
function drawLapTimes(ctx, k, now, x, y, recs = []) {
  const done = k.lapTimes;
  const best = done.length ? Math.min(...done) : 0;
  const padX = 14;
  const padY = 12;
  const hasCurrent = !k.finished;
  const nRec = recs.length;
  if (!hasCurrent && !done.length && !nRec) return;

  ctx.save();
  ctx.font = `900 22px ${MONO}`;
  const w = Math.max(nRec ? 196 : 164, ctx.measureText('00:00.00').width + padX * 2 + 46);
  const rows = (hasCurrent ? 1 : 0) + done.length + nRec;
  // Quién tiene los récords de la pista: «🌍 Ana», o «🌍 Vuelta: Ana · Carrera: Luis» si son distintos.
  const holders = recs.filter((r) => r.holder);
  const who = !holders.length ? ''
    : holders.every((r) => r.holder === holders[0].holder) ? `🌍 ${holders[0].yours ? 'Tuyos' : holders[0].holder}`
      : `🌍 ${holders.map((r) => `${r.label}: ${r.yours ? 'tú' : r.holder}`).join(' · ')}`;
  const h = padY * 2 + (hasCurrent ? 34 : 0) + done.length * 24 + (nRec ? 18 + nRec * 21 + (who ? 16 : 0) : 0) + (rows > 1 ? 6 : 0);

  // Panel translúcido con borde y acento lateral
  ctx.fillStyle = 'rgba(22, 20, 48, 0.9)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(75, 227, 193, 0.35)';
  ctx.stroke();
  ctx.fillStyle = '#4be3c1';
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 10, 3, h - 20, 2);
  ctx.fill();

  ctx.textBaseline = 'middle';
  let yy = y + padY;
  if (hasCurrent) {
    ctx.textAlign = 'left';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.fillStyle = '#4be3c1';
    ctx.fillText('VUELTA', x + padX, yy + 7);
    ctx.textAlign = 'right';
    ctx.font = `900 22px ${MONO}`;
    ctx.fillStyle = '#f4f1ff';
    ctx.fillText(lapClock(now - k.lapStart), x + w - padX, yy + 16);
    yy += 32;
    if (done.length || nRec) {
      ctx.strokeStyle = 'rgba(244, 241, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + padX, yy);
      ctx.lineTo(x + w - padX, yy);
      ctx.stroke();
      yy += 6;
    }
  }

  done.forEach((v, i) => {
    const isBest = v === best && done.length > 1;
    const rowY = yy + 11;
    if (isBest) {
      ctx.fillStyle = 'rgba(255, 207, 63, 0.14)';
      ctx.beginPath();
      ctx.roundRect(x + 8, yy + 1, w - 16, 20, 6);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillStyle = isBest ? '#ffcf3f' : 'rgba(216, 211, 245, 0.75)';
    ctx.fillText(`V${i + 1}${isBest ? ' ★' : ''}`, x + padX, rowY);
    ctx.textAlign = 'right';
    ctx.font = `${isBest ? '800' : '700'} 14px ${MONO}`;
    ctx.fillStyle = isBest ? '#ffcf3f' : '#e6e2ff';
    ctx.fillText(lapClock(v), x + w - padX, rowY);
    yy += 24;
  });

  if (nRec) {
    if (done.length) {
      ctx.strokeStyle = 'rgba(244, 241, 255, 0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + padX, yy + 1);
      ctx.lineTo(x + w - padX, yy + 1);
      ctx.stroke();
      yy += 4;
    }
    // Columnas: récord tuyo (azul) y de la pista 🌍 (blanco; dorado con ★ si es tuyo).
    const colWorld = x + w - padX, colMine = colWorld - 66;
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4be3c1';
    ctx.fillText('RÉCORDS', x + padX, yy + 8);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(155, 231, 255, 0.85)';
    ctx.fillText('TÚ', colMine, yy + 8);
    ctx.fillStyle = 'rgba(244, 241, 255, 0.85)';
    ctx.fillText('🌍 PISTA', colWorld, yy + 8);
    yy += 18;
    for (const r of recs) {
      const rowY = yy + 9;
      ctx.textAlign = 'left';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(216, 211, 245, 0.85)';
      ctx.fillText(r.label, x + padX, rowY);
      ctx.textAlign = 'right';
      ctx.font = `800 13px ${MONO}`;
      ctx.fillStyle = r.mine === null ? 'rgba(216, 211, 245, 0.4)' : '#9be7ff';
      ctx.fillText(r.mine === null ? '—' : lapClock(r.mine), colMine, rowY);
      ctx.fillStyle = r.world === null ? 'rgba(216, 211, 245, 0.4)' : r.yours ? '#ffcf3f' : '#f4f1ff';
      ctx.fillText(r.world === null ? '—' : `${r.yours ? '★' : ''}${lapClock(r.world)}`, colWorld, rowY);
      yy += 21;
    }
    if (who) {
      ctx.textAlign = 'right';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillStyle = holders.every((r) => r.yours) ? '#ffcf3f' : 'rgba(244, 241, 255, 0.7)';
      ctx.fillText(who, colWorld, yy + 7, w - padX * 2);
    }
  }
  ctx.restore();
}

const DUST = { meadow: ['#7cb342', '#8a6440'], desert: ['#e9c46a', '#e9c46a'], neon: ['#38f9d7', '#38f9d7'], snow: ['#ffffff', '#cfe6ff'], beach: ['#f6dfa4', '#fff3d1'], volcano: ['#6b5a55', '#ff7a2f'], jungle: ['#4caf50', '#7d6a3e'], night: ['#2e5a3c', '#9fb4ff'], sky: ['#ffffff', '#e3ebfb'] };
const SPLASH = { meadow: '#6b4a2b', desert: '#c48a3f', neon: '#5cb8ff', snow: '#bfe6ff', beach: '#4fc3f7', volcano: '#ff7a2f', jungle: '#7d6a3e', night: '#9fb4ff', sky: '#ffffff' };

const KMH = 0.4; // unidades del mundo por segundo -> km/h que se muestran (300 -> 120 km/h)
const GAUGE_MAX = 200;

/** Velocímetro de aguja con bisel, arco de color según el estado y la cifra abajo. */
function drawSpeedo(ctx, cx, cy, r, kmh, boost, offroad, t) {
  const a0 = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  const f = clamp(kmh / GAUGE_MAX, 0, 1);
  const warn = offroad && Math.sin(t * 14) > 0;
  const where = `${cx}|${cy}|${r}`;

  ctx.save();
  // Esfera con degradado radial
  ctx.fillStyle = hudGradient(ctx, `speedo-bg|${where}`, () => {
    const g = ctx.createRadialGradient(cx, cy - r * 0.2, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#231f49');
    g.addColorStop(0.78, '#14122b');
    g.addColorStop(1, '#0d0b1d');
    return g;
  });
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Bisel exterior y aro interior
  ctx.lineWidth = Math.max(2, r * 0.045);
  ctx.strokeStyle = offroad ? (warn ? '#ff5c7a' : '#ffcf3f') : boost ? '#ffcf3f' : 'rgba(75, 227, 193, 0.45)';
  ctx.beginPath();
  ctx.arc(cx, cy, r - ctx.lineWidth * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(244, 241, 255, 0.1)';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.89, 0, Math.PI * 2);
  ctx.stroke();

  // Pista del arco
  const arcR = r * 0.78;
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.12;
  ctx.strokeStyle = warn ? 'rgba(255, 92, 122, 0.25)' : 'rgba(58, 53, 96, 0.65)';
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, a0, a0 + sweep);
  ctx.stroke();

  // Arco activo: resplandor (trazo ancho translúcido, sin shadowBlur) y degradado según el estado
  const mode = offroad ? 'off' : boost ? 'boost' : 'normal';
  const activeColor = offroad ? '#ff5c7a' : boost ? '#ffcf3f' : '#4be3c1';
  const end = a0 + sweep * Math.max(0.002, f);
  ctx.lineWidth = r * 0.19;
  ctx.strokeStyle = offroad ? 'rgba(255, 92, 122, 0.22)' : boost ? 'rgba(255, 207, 63, 0.25)' : 'rgba(75, 227, 193, 0.2)';
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, a0, end);
  ctx.stroke();
  ctx.lineWidth = r * 0.11;
  ctx.strokeStyle = hudGradient(ctx, `speedo-arc|${mode}|${where}`, () => {
    const g = ctx.createLinearGradient(cx - r, cy + r * 0.5, cx + r, cy - r * 0.5);
    if (offroad) {
      g.addColorStop(0, '#ffcf3f');
      g.addColorStop(1, '#ff5c7a');
    } else if (boost) {
      g.addColorStop(0, '#4be3c1');
      g.addColorStop(0.55, '#ffcf3f');
      g.addColorStop(1, '#ff5c7a');
    } else {
      g.addColorStop(0, '#4be3c1');
      g.addColorStop(0.75, '#7ef5da');
      g.addColorStop(1, '#ffcf3f');
    }
    return g;
  });
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, a0, end);
  ctx.stroke();

  // Marcas cada 10 km/h (mayores cada 20, destacadas cada 100); las ya alcanzadas se encienden
  ctx.lineCap = 'butt';
  for (let v = 0; v <= GAUGE_MAX; v += 10) {
    const a = a0 + sweep * (v / GAUGE_MAX);
    const isMajor = v % 20 === 0;
    const isHundred = v % 100 === 0;
    const rOut = r * 0.67;
    const rIn = r * (isHundred ? 0.5 : isMajor ? 0.56 : 0.61);
    ctx.lineWidth = Math.max(1, r * (isHundred ? 0.032 : isMajor ? 0.022 : 0.012));
    ctx.strokeStyle = v / GAUGE_MAX <= f ? activeColor : isMajor ? 'rgba(244, 241, 255, 0.6)' : 'rgba(244, 241, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
    ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
    ctx.stroke();
  }

  // Aguja afilada con halo
  const an = a0 + sweep * f;
  const cos = Math.cos(an);
  const sin = Math.sin(an);
  const tipX = cx + cos * r * 0.71;
  const tipY = cy + sin * r * 0.71;
  const tailX = cx - cos * r * 0.14;
  const tailY = cy - sin * r * 0.14;
  const baseW = r * 0.042;
  const needle = (wd) => {
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tailX - sin * wd, tailY + cos * wd);
    ctx.lineTo(tailX + sin * wd, tailY - cos * wd);
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = 'rgba(255, 92, 122, 0.28)';
  needle(baseW * 1.9);
  ctx.fillStyle = '#ff5c7a';
  needle(baseW);
  ctx.strokeStyle = '#ffd6df';
  ctx.lineWidth = Math.max(1, r * 0.012);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + cos * r * 0.65, cy + sin * r * 0.65);
  ctx.stroke();

  // Eje central
  ctx.fillStyle = '#14122b';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.025);
  ctx.strokeStyle = '#ff5c7a';
  ctx.stroke();
  ctx.fillStyle = '#f4f1ff';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.045, 0, Math.PI * 2);
  ctx.fill();

  // Cifra
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = offroad ? '#ff5c7a' : boost ? '#ffcf3f' : '#f4f1ff';
  ctx.font = `900 ${Math.round(r * 0.4)}px ${MONO}`;
  ctx.fillText(String(Math.round(kmh)), cx, cy + r * 0.43);
  ctx.font = `800 ${Math.round(r * 0.16)}px system-ui, sans-serif`;
  ctx.fillStyle = boost ? '#ffcf3f' : '#4be3c1';
  ctx.fillText('KM/H', cx, cy + r * 0.69);

  // Aviso en pastilla encima del velocímetro
  if (offroad) {
    const fs = Math.round(clamp(r * 0.25, 11, 15));
    const txt = '⚠ Fuera de pista';
    ctx.font = `800 ${fs}px system-ui, sans-serif`;
    const tw = ctx.measureText(txt).width + 20;
    const th = fs + 10;
    const bx = cx + r * 0.85 - tw;
    const by = cy - r - th - 6;
    ctx.fillStyle = warn ? 'rgba(255, 92, 122, 0.92)' : 'rgba(20, 18, 43, 0.92)';
    ctx.beginPath();
    ctx.roundRect(bx, by, tw, th, th * 0.5);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = warn ? '#ffcf3f' : '#ff5c7a';
    ctx.stroke();
    ctx.fillStyle = warn ? '#14122b' : '#ffcf3f';
    ctx.fillText(txt, bx + tw / 2, by + th / 2 + 0.5);
  }
  ctx.restore();
}

/**
 * Aviso que late en una cápsula (cohete que viene a por ti, sentido contrario), con galones animados hacia
 * el lado del peligro si side ≠ 0. Va arriba, bajo el marcador, para no tapar el kart.
 */
function drawWarning(ctx, w, h, t, side, text = '🚀 ¡COHETE!') {
  const pulse = 0.5 + 0.5 * Math.sin(t * 14);
  const size = Math.round(clamp(w / 25, 14, 21));
  const y = Math.max(h * 0.3, 96);

  ctx.save();
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  const textW = ctx.measureText(text).width;
  const arrowSpace = side !== 0 ? size * 2.1 : 0;
  const padX = size * 1.1;
  const pillW = textW + padX * 2 + arrowSpace;
  const pillH = size * 2.15;
  const px = w / 2 - pillW / 2;
  const py = y - pillH / 2;

  // Halo exterior que late
  ctx.fillStyle = `rgba(255, 92, 122, ${0.14 + pulse * 0.18})`;
  ctx.beginPath();
  ctx.roundRect(px - 6, py - 6, pillW + 12, pillH + 12, (pillH + 12) * 0.5);
  ctx.fill();
  // Cápsula oscura con borde que alterna rosa y amarillo
  ctx.fillStyle = 'rgba(20, 18, 43, 0.92)';
  ctx.beginPath();
  ctx.roundRect(px, py, pillW, pillH, pillH * 0.5);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = pulse > 0.5 ? '#ff5c7a' : '#ffcf3f';
  ctx.stroke();

  const shiftText = side < 0 ? arrowSpace * 0.5 : side > 0 ? -arrowSpace * 0.5 : 0;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pulse > 0.5 ? '#ffffff' : '#ffcf3f';
  ctx.fillText(text, w / 2 + shiftText, y + 1);

  // Doble galón hacia el lado del cohete
  if (side !== 0) {
    const dir = side < 0 ? -1 : 1;
    const baseX = side < 0 ? px + size * 1.5 : px + pillW - size * 1.5;
    const shift = dir * pulse * 4;
    const s = size * 0.42;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.5, size * 0.18);
    for (let c = 0; c < 2; c++) {
      const ax = baseX + shift - dir * c * size * 0.55;
      ctx.strokeStyle = c === 0 ? '#ff5c7a' : '#ffcf3f';
      ctx.beginPath();
      ctx.moveTo(ax - dir * s * 0.6, y - s);
      ctx.lineTo(ax + dir * s * 0.6, y);
      ctx.lineTo(ax - dir * s * 0.6, y + s);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Semáforo de salida: carcasa con volumen; se encienden las rojas una a una y al final todas en verde. */
function drawLights(ctx, w, h, lit, green) {
  const r = clamp(Math.min(w, h) * 0.044, 14, 28);
  const gap = r * 0.65;
  const padX = r * 0.85;
  const padY = r * 0.7;
  const pw = r * 6 + gap * 2 + padX * 2;
  const ph = r * 2 + padY * 2;
  const x = w / 2 - pw / 2;
  const y = h > w ? h * 0.2 : h * 0.095; // en vertical, por debajo del minimapa

  ctx.save();
  // Soporte
  ctx.fillStyle = '#0e0c1f';
  ctx.fillRect(w / 2 - r * 0.35, Math.max(0, y - r * 0.7), r * 0.7, r * 0.75);
  // Carcasa
  ctx.fillStyle = hudGradient(ctx, `lights-body|${y}|${ph}`, () => {
    const g = ctx.createLinearGradient(0, y, 0, y + ph);
    g.addColorStop(0, '#272252');
    g.addColorStop(0.5, '#14122b');
    g.addColorStop(1, '#0c0a1b');
    return g;
  });
  ctx.beginPath();
  ctx.roundRect(x, y, pw, ph, r * 0.65);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = green ? 'rgba(75, 227, 193, 0.75)' : 'rgba(244, 241, 255, 0.2)';
  ctx.stroke();
  ctx.fillStyle = green ? '#4be3c1' : '#ffcf3f';
  ctx.beginPath();
  ctx.roundRect(x + padX, y + 4, pw - padX * 2, 2.5, 1.5);
  ctx.fill();

  for (let i = 0; i < 3; i++) {
    const on = green || i < lit;
    const cx = x + padX + r + i * (r * 2 + gap);
    const cy = y + ph / 2 + 1;
    // Hueco y visera de cada foco
    ctx.fillStyle = '#090814';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 241, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.14, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    const kind = on ? (green ? 'green' : 'red') : 'off';
    if (on) {
      // Halo sin shadowBlur
      ctx.fillStyle = green ? 'rgba(75, 227, 193, 0.35)' : 'rgba(255, 92, 122, 0.38)';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.38, 0, Math.PI * 2);
      ctx.fill();
    }
    // Lente con degradado radial
    ctx.fillStyle = hudGradient(ctx, `lights-lens|${kind}|${cx}|${cy}|${r}`, () => {
      const g = ctx.createRadialGradient(cx - r * 0.22, cy - r * 0.22, r * 0.1, cx, cy, r);
      if (kind === 'off') {
        g.addColorStop(0, '#3a3463');
        g.addColorStop(1, '#211d3d');
      } else {
        g.addColorStop(0, green ? '#d9fff6' : '#ffd1dc');
        g.addColorStop(0.55, green ? '#4be3c1' : '#ff5c7a');
        g.addColorStop(1, green ? '#1fa88a' : '#b82542');
      }
      return g;
    });
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // Reflejo del cristal
    ctx.fillStyle = on ? 'rgba(255, 255, 255, 0.45)' : 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.3, cy - r * 0.32, r * 0.28, r * 0.15, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Trazado del circuito (Path2D en coordenadas del mundo) y la línea de meta, hecho una vez por circuito. */
const trackShapes = new WeakMap();
function trackShape(track) {
  let shape = trackShapes.get(track);
  if (shape) return shape;
  const pts = track.pts;
  const path = new Path2D();
  pts.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
  path.closePath();
  const p0 = pts[0];
  const next = pts[1] ?? p0;
  const prev = pts[pts.length - 1] ?? p0;
  shape = { path, startX: p0.x, startY: p0.y, startAngle: Math.atan2(next.y - prev.y, next.x - prev.x) };
  trackShapes.set(track, shape);
  return shape;
}

/** Minimapa en una placa: pista con borde, línea de meta, rivales, fantasma y tu flecha. */
function drawMinimap(ctx, race, x, y, size) {
  const t = race.track;
  const b = t.bounds;
  const pad = 10;
  const inner = Math.max(20, size - pad * 2);
  const spanX = Math.max(1, b.maxX - b.minX);
  const spanY = Math.max(1, b.maxY - b.minY);
  const scale = inner / Math.max(spanX, spanY);
  // Circuito centrado en la placa
  const offX = x + pad + (inner - spanX * scale) * 0.5;
  const offY = y + pad + (inner - spanY * scale) * 0.5;
  const tx = (px) => offX + (px - b.minX) * scale;
  const ty = (py) => offY + (py - b.minY) * scale;
  const shape = trackShape(t);
  const roadW = Math.max(5, t.halfWidth * 2 * scale);

  ctx.save();
  // Placa
  ctx.fillStyle = 'rgba(22, 20, 48, 0.88)';
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, 14);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(75, 227, 193, 0.35)';
  ctx.stroke();

  // Pista: borde, asfalto y línea central discontinua
  ctx.save();
  ctx.translate(offX - b.minX * scale, offY - b.minY * scale);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = (roadW + 3) / scale;
  ctx.strokeStyle = 'rgba(75, 227, 193, 0.45)';
  ctx.stroke(shape.path);
  ctx.lineWidth = roadW / scale;
  ctx.strokeStyle = '#2d2859';
  ctx.stroke(shape.path);
  ctx.lineWidth = 1.2 / scale;
  ctx.setLineDash([4 / scale, 4 / scale]);
  ctx.strokeStyle = 'rgba(244, 241, 255, 0.25)';
  ctx.stroke(shape.path);
  ctx.setLineDash([]);
  ctx.restore();

  // Línea de meta
  ctx.save();
  ctx.translate(tx(shape.startX), ty(shape.startY));
  ctx.rotate(shape.startAngle + Math.PI / 2);
  const finishLen = roadW * 0.65;
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffcf3f';
  ctx.beginPath();
  ctx.moveTo(-finishLen, 0);
  ctx.lineTo(finishLen, 0);
  ctx.stroke();
  ctx.restore();

  // Fantasma (rombo translúcido)
  if (race.ghost) {
    const gx = tx(race.ghost.x);
    const gy = ty(race.ghost.y);
    ctx.fillStyle = 'rgba(244, 241, 255, 0.55)';
    ctx.strokeStyle = '#14122b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(gx, gy - 4.5);
    ctx.lineTo(gx + 4.5, gy);
    ctx.lineTo(gx, gy + 4.5);
    ctx.lineTo(gx - 4.5, gy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Rivales primero y el jugador encima
  let player = null;
  for (let i = race.karts.length - 1; i >= 0; i--) {
    const k = race.karts[i];
    if (k.isPlayer) {
      player = k;
      continue;
    }
    ctx.fillStyle = k.color;
    ctx.beginPath();
    ctx.arc(tx(k.x), ty(k.y), 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#14122b';
    ctx.stroke();
  }
  if (player) {
    const px = tx(player.x);
    const py = ty(player.y);
    ctx.fillStyle = 'rgba(255, 207, 63, 0.26)';
    ctx.beginPath();
    ctx.arc(px, py, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(px, py);
    ctx.rotate(Number.isFinite(player.angle) ? player.angle : 0);
    ctx.beginPath();
    ctx.moveTo(7.5, 0);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#14122b';
    ctx.stroke();
    ctx.fillStyle = player.color || '#ffcf3f';
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Crea un juego de karts con estas opciones (las que falten, como Derrape Total):
 * id, title, description, emoji, prefix (claves de guardado), tracks, cups, room (ruta de las salas online)
 * y render3d (función que crea el dibujo en 3D, o null para el dibujo plano).
 * tracks3d y cups3d: circuitos y copas que se usan en vez de tracks y cups si el dibujo 3D arranca.
 */
export function createKartGame(opts) {
  const c = { ...BASE, ...opts };
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    emoji: c.emoji,
    start(root, ctx) {
      cfg = c;
      return startKart(root, ctx);
    },
  };
}

export default createKartGame({
  title: 'Derrape Total',
  description: 'Carreras de karts: 3 copas, 9 circuitos, 3 dificultades y contrarreloj contra tu fantasma. Corre online con amigos.',
  emoji: '🏎️',
});

function startKart(root, { exit }) {
  const view = createCanvas(root);
  // Juego 3D: un solo dibujo WebGL para toda la sesión (null si no hay WebGL: se usa el plano).
  const r3d = cfg.render3d ? cfg.render3d(root) : null;
  // Con 3D hay circuitos de más (la Copa Cometa); sin él, solo los de siempre.
  if (r3d && cfg.tracks3d) cfg = { ...cfg, tracks: cfg.tracks3d, cups: cfg.cups3d };
  const input = createInput(root);
  const hud = createHud(root);
  const particles = createParticles(Math.random, 300);
  const ui = createParticles(Math.random, 250); // confeti y líneas de velocidad, en coordenadas de pantalla
  const shake = createShake();
  const toasts = createToasts();
  const engine = createEngine();
  const music = createMusic(); // una canción por tema de circuito; suena desde la salida

  const itemBtn = document.createElement('button');
  itemBtn.className = 'kart-item';
  itemBtn.setAttribute('aria-label', 'Usar objeto');
  root.appendChild(itemBtn);

  // Móvil: botones para frenar y derrapar (se mantienen pulsados), junto al del objeto.
  const touch = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
  const holdButton = (cls, label, icon) => {
    const b = document.createElement('button');
    b.className = `kart-hold ${cls}`;
    b.setAttribute('aria-label', label);
    b.innerHTML = `<span>${icon}</span><small>${label}</small>`;
    b.tabIndex = -1;
    b.hidden = true;
    b.held = false;
    const up = (e) => { e.stopPropagation(); b.held = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try { b.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
      b.held = true;
      b.classList.add('on');
    });
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    root.appendChild(b);
    return b;
  };
  const driftBtn = holdButton('kart-drift', 'Derrape', '↯');
  const brakeBtn = holdButton('kart-brake', 'Freno', '🛑');

  // Pausa: botón junto al del sonido, y Esc o P.
  const pauseBtn = document.createElement('button');
  pauseBtn.className = 'pill-btn sound-btn';
  pauseBtn.textContent = '⏸';
  pauseBtn.setAttribute('aria-label', 'Pausa');
  pauseBtn.title = 'Pausa (Esc)';
  pauseBtn.hidden = true;
  pauseBtn.tabIndex = -1;
  pauseBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  pauseBtn.addEventListener('click', (e) => { e.stopPropagation(); pause(); });
  (root.querySelector('.topbar') ?? root).appendChild(pauseBtn);

  const debug = location.search.includes('debug');
  const autopilot = debug && location.search.includes('auto'); // pruebas: tu kart lo lleva la máquina
  const startTrack = debug ? clamp(Number(new URLSearchParams(location.search).get('track')) || 0, 0, cfg.tracks.length - 1) : 0;

  // Copa en juego: cupIdx (cfg.cups) y raceIdx = carrera dentro de la copa (0..2).
  const prefs = loadPrefs();
  let cupIdx = debug ? cfg.cups.findIndex((c) => c.tracks.includes(startTrack)) : prefs.cup;
  let raceIdx = debug ? cfg.cups[cupIdx].tracks.indexOf(startTrack) : 0;
  let difficulty = prefs.difficulty;
  let look = prefs.look, kartType = prefs.kartType, trail = prefs.trail;
  // Un kart o una estela que no tienes (p. ej. preferencias de otra versión) vuelven a lo básico.
  const owned0 = loadOwned();
  if (!owned0.types.includes(kartType)) kartType = 'classic';
  if (!owned0.trails.includes(trail)) trail = 'none';
  let race = null, renderer = null;
  let state = 'intro'; // intro | racing | results | replay
  let replay = null, lastRun = null, trialSummary = null, replaySkip = false; // repetición de la contrarreloj
  let lapRecord = null, raceRecord = null; // tus récords de este circuito (vuelta y carrera)
  let trialIdx = 0, ghost = null, recorder = null; // contrarreloj
  // Récords de todos los jugadores (en Firebase): se bajan como mucho cada minuto y se suben cuando los bates.
  let world = new Map(), worldAt = 0, worldSynced = false;
  let recordNote = ''; // línea de los resultados sobre el récord de contrarreloj de la carrera que acabas de correr
  let paused = false, closePause = null;
  let threat = null, warnT = 0; // aviso de cohete
  let wrongT = 0; // tiempo seguido yendo en sentido contrario
  let t = 0, finishTimer = 0, steerKey = 0, useQueued = false, flash = 0, flashColor = '92,184,255';
  let goTimer = 0, shownKmh = 0, wasOff = false;
  let meId = 0; // kart que maneja este dispositivo
  let net = null; // partida online: { room, players, meta, raceNo, humans, bufs, sendT, lobby, closeOverlay, track, waited }
  const cup = { points: KART_NAMES.map(() => 0), score: 0, time: 0 };
  if (debug) {
    window.__kartRace = () => race; // solo para pruebas
    window.__kartNet = () => net;
    window.__kart3d = () => r3d;
  }

  const paintItem = () => {
    const item = race?.karts[meId].item;
    const k = race?.karts[meId];
    itemBtn.textContent = item ? `${ITEM_ICON[item]}${item === 'triple' ? `×${k.charges}` : ''}` : '';
    itemBtn.classList.toggle('triple', item === 'triple');
    itemBtn.classList.toggle('empty', !item);
    itemBtn.title = item ? `Usar: ${ITEM_NAME[item]} (espacio)` : 'Sin objeto';
  };
  itemBtn.tabIndex = -1;
  // pointerdown (no click): no roba el foco, así las flechas siguen funcionando.
  itemBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); useQueued = true; });

  input.onPress((e) => {
    if (state === 'replay') replaySkip = true; // cualquier tecla o toque corta la repetición
    if (e.type === 'key' && (e.code === 'Space' || e.code === 'Enter')) useQueued = true;
  });

  function startRace(i) {
    raceIdx = i;
    meId = 0;
    ghost = null;
    recorder = createRecorder(); // las carreras también graban: un buen tiempo vale como récord de contrarreloj
    recordNote = '';
    const trackIndex = cfg.cups[cupIdx].tracks[i];
    race = createRace({ trackIndex, seed: (Date.now() ^ (trackIndex * 7919)) >>> 0, difficulty, look, kartType });
    setupRace(trackIndex, `Carrera ${i + 1}/3 · ${race.track.name}`);
  }

  /** Contrarreloj en el circuito i: tú solo, sin objetos, contra tu mejor carrera. */
  function startTrial(i) {
    trialIdx = i;
    meId = 0;
    race = createRace({ trackIndex: i, seed: (Date.now() ^ (i * 7919)) >>> 0, trial: true, look, kartType });
    ghost = loadGhost(race.track.name);
    recorder = createRecorder();
    setupRace(i, `Contrarreloj · ${race.track.name}`);
    toasts.show(ghost ? `👻 Tiempo a batir: ${lapClock(ghost.time)}` : 'Tu primera carrera será tu fantasma', '#9be7ff', 2.6);
  }

  function setupRace(i, title) {
    if (r3d) {
      r3d.setTrack(race.track, i + 1);
      renderer = r3d;
    } else renderer = createRenderer(race.track, i + 1);
    renderer.resize(view.width, view.height);
    renderer.follow(race.karts[meId], 0);
    particles.clear();
    ui.clear();
    finishTimer = 0;
    goTimer = 0;
    lapRecord = loadLapRecords()[race.track.name] ?? null;
    raceRecord = loadGhost(race.track.name)?.time ?? null;
    refreshWorld(); // los récords de la pista (se bajan de la red como mucho cada minuto)
    shownKmh = 0;
    wasOff = false;
    state = 'racing';
    paused = false;
    itemBtn.hidden = !!race.trial;
    toasts.show(title, '#ffcf3f', 2.6);
    paintItem();
  }
  view.onResize((w, h) => renderer?.resize(w, h));

  function playerInput() {
    const left = input.isKey('ArrowLeft') || input.isKey('KeyA');
    const right = input.isKey('ArrowRight') || input.isKey('KeyD');
    const want = (right ? 1 : 0) - (left ? 1 : 0);
    steerKey += clamp(want - steerKey, -dtLast * 7, dtLast * 7);
    let steer = steerKey;
    if (input.pointer.down && !want) {
      // Táctil o ratón: la distancia al centro de la pantalla es el giro.
      steer = clamp((input.pointer.x - view.width / 2) / (view.width * 0.28), -1, 1);
    }
    const brake = input.isKey('ArrowDown') || input.isKey('KeyS') || brakeBtn.held;
    const drift = input.isKey('ShiftLeft') || input.isKey('ShiftRight') || driftBtn.held;
    const useItem = useQueued;
    useQueued = false;
    return { steer, throttle: brake ? -1 : 1, useItem, drift };
  }

  const burstAt = (x, y, opts) => {
    const p = renderer.project(x, y);
    if (p) particles.burst(p.x, p.y - 4 * p.s, { ...opts, size: Math.max(1, (opts.size ?? 2) * Math.min(2, p.s)) });
  };

  function handleEvents() {
    const me = race.karts[meId];
    for (const e of race.events) {
      if (e.type === 'count') sfx('count');
      else if (e.type === 'go') { sfx('go'); goTimer = 1; }
      else if (e.type === 'item' && e.id === meId) {
        sfx('item');
        paintItem();
        toasts.show(`${ITEM_ICON[e.item]} ${ITEM_NAME[e.item]}`, '#f4f1ff', 1.4);
        itemBtn.classList.add('pop');
        setTimeout(() => itemBtn.classList.remove('pop'), 350);
      }
      else if (e.type === 'item') burstAt(e.x, e.y, { count: 8, color: '#b18cff', speed: 40, life: 0.4 });
      else if (e.type === 'useItem' && e.item === 'rocket') sfx('rocket');
      else if (e.type === 'useItem' && e.id === meId && (e.item === 'turbo' || e.item === 'triple')) sfx('miniTurbo');
      else if (e.type === 'useItem' && e.item === 'storm') {
        // Tormenta: destello para todos; si la lanza otro, se dice quién.
        sfx('crash');
        flash = 0.3;
        flashColor = '210,220,255';
        shake.add(8);
        if (e.id !== meId) toasts.show(`🌩️ ¡Tormenta de ${race.karts[e.id].name}!`, '#d6dcff', 1.8);
      } else if (e.type === 'useItem' && e.id === meId && e.item === 'shield') toasts.show('🛡️ Escudo puesto', '#9be7ff', 1.4);
      else if (e.type === 'useItem' && e.id === meId && e.item === 'magnet') toasts.show('🧲 ¡Imán! Monedas y rebufo', '#ff9fd2', 1.6);
      else if (e.type === 'shield') {
        burstAt(e.x, e.y, { count: 16, color: '#9be7ff', speed: 90, life: 0.45 });
        if (e.id === meId) { sfx('bump'); toasts.show('🛡️ ¡Bloqueado!', '#9be7ff', 1.4); }
      }
      else if (e.type === 'miniTurbo' && e.id === meId) { sfx('miniTurbo'); flash = 0.15; flashColor = e.big ? '255,159,67' : '92,184,255'; }
      else if (e.type === 'pad' && e.id === meId) { sfx('pad'); flash = 0.12; flashColor = '56,249,215'; }
      else if (e.type === 'crash') {
        burstAt(e.x, e.y, { count: 12, color: '#ffe08a', speed: 80, life: 0.35 });
        if (e.id === meId) { sfx('crash'); shake.add(10); vibrate(80); }
      } else if (e.type === 'mud' && e.id === meId) sfx('mud', 0.3);
      else if (e.type === 'coin' && e.id === meId) { sfx('coin'); burstAt(e.x, e.y, { count: 6, color: '#ffcf3f', speed: 50, life: 0.35 }); }
      else if (e.type === 'spin') {
        burstAt(e.x, e.y, { count: 14, color: '#ff9f43', speed: 70, life: 0.5 });
        if (e.id === meId) { sfx('spin'); vibrate(60); shake.add(6); }
      } else if (e.type === 'boom') burstAt(e.x, e.y, { count: 18, color: '#ff5c7a', speed: 90, life: 0.5 });
      else if (e.type === 'bump' && (e.a === meId || e.b === meId)) sfx('bump', 0.25);
      else if (e.type === 'lap' && e.id === meId) {
        const had = lapRecord;
        if (saveLapRecord(race.track.name, e.time)) {
          lapRecord = e.time;
          // La primera vuelta que das en un circuito no es «récord»: no había nada que batir.
          if (had) toasts.show(`🏁 ¡Récord de vuelta! ${lapClock(e.time)}`, '#4be3c1', 2.2);
        }
        submitWorld('lap', race.track.name, e.time);
        const gap = race.trial ? lapGap(ghost, e.lap, race.time) : null;
        const vs = gap === null ? '' : ` (${gapText(gap)})`;
        if (e.lap < race.laps) {
          sfx('lap');
          const next = e.lap === race.laps - 1 ? '¡Última vuelta!' : `Vuelta ${e.lap + 1}`;
          toasts.show(`${next} · ${lapClock(e.time)}${vs}`, gap === null ? '#ffcf3f' : gap < 0 ? '#4be3c1' : '#ff8a99', 1.8);
        }
      } else if (e.type === 'finish' && e.id === meId) {
        // En contrarreloj «ganas» si bates a tu fantasma (o si es tu primer tiempo).
        const best = race.trial && (!ghost || me.finishTime < ghost.time);
        const good = race.trial ? best : e.place <= 3;
        sfx(good ? 'win' : 'lose');
        if (race.trial && best) {
          raceRecord = me.finishTime;
          submitWorld('race', race.track.name, me.finishTime);
        }
        if (race.trial) toasts.show(best ? `🏁 ¡Récord! ${lapClock(me.finishTime)}` : `🏁 ${lapClock(me.finishTime)} (${gapText(me.finishTime - ghost.time)})`, best ? '#4be3c1' : '#ff8a99', 3);
        else {
          toasts.show(`¡Meta! ${ordinal(e.place)}`, '#4be3c1', 3);
          if (saveRaceAsRecord()) toasts.show(`⏱ ¡Récord de contrarreloj! ${lapClock(me.finishTime)}`, '#9be7ff', 3);
        }
        if (good) {
          for (let i = 0; i < 8; i++) {
            ui.burst(view.width * (i + 0.5) / 8, -10, { count: 14, color: CONFETTI[i % CONFETTI.length], speed: 160, life: 2.2, size: 5, gravity: 260, angle: Math.PI / 2, spread: 1.6, drag: 1 });
          }
        }
      }
    }
    if (race.events.some((e) => e.type === 'useItem' && e.id === meId)) paintItem();
  }

  const trackNo = (name) => cfg.tracks.findIndex((tr) => tr.name === name);
  /** Los récords de todos: sin red se queda con los que hubiera. */
  async function refreshWorld(force = false) {
    if (!force && Date.now() - worldAt < 60000) return world;
    worldAt = Date.now();
    try { world = recordMap(await trackRecords(cfg.id)); } catch { worldAt = Date.now() - 45000; } // reintenta en 15 s
    return world;
  }
  /** Sube tu tiempo (segundos) como récord de todos si lo bate; con notify, avisa. true si lo subió. */
  async function submitWorld(kind, trackName, seconds, notify = true) {
    const i = trackNo(trackName), user = currentUser();
    if (i < 0 || !user?.name) return false;
    await refreshWorld();
    if (!shouldSubmitRecord(cfg.id, kind, i, toMs(seconds), world.get(`${kind}:${i}`))) return false;
    try {
      if (!(await submitTrackRecord(cfg.id, i, kind, seconds))) return false;
    } catch { return false; }
    world.set(`${kind}:${i}`, { track: i, kind, name: user.name, ms: toMs(seconds), uid: user.uid });
    if (notify) toasts.show(`🌍 ¡Récord de todos! ${kind === 'lap' ? 'vuelta' : 'carrera'} ${lapClock(seconds)}`, '#ffd166', 3.4);
    return true;
  }
  /** La primera vez que entras con tu cuenta, sube tus récords de este dispositivo que mejoren los de todos. */
  async function syncWorld() {
    if (worldSynced || !currentUser()?.name) return;
    worldSynced = true;
    const laps = loadLapRecords();
    for (const tr of cfg.tracks) {
      if (laps[tr.name]) await submitWorld('lap', tr.name, laps[tr.name], false);
      const g = loadGhost(tr.name);
      if (g) await submitWorld('race', tr.name, g.time, false);
    }
  }
  /** «🌍 Récord de todos: carrera 0:45,1 · Ana · vuelta 0:14,2 · Luis» (vacío si aún no hay). */
  function worldNote(trackName) {
    const i = trackNo(trackName);
    const race = recordText(world.get(`race:${i}`), lapClock), lap = recordText(world.get(`lap:${i}`), lapClock);
    const parts = [race && `carrera ${race}`, lap && `vuelta ${lap}`].filter(Boolean);
    return parts.length ? `🌍 Récord de todos: ${parts.join(' · ')}` : '';
  }

  /** Una carrera acabada vale como récord de contrarreloj (y como fantasma) si bate al que había. true si lo batió. */
  function saveRaceAsRecord() {
    const me = race.karts[meId];
    if (!recorder || !Number.isFinite(me.finishTime) || me.finishTime <= 0) return false;
    const name = race.track.name;
    const prev = loadGhost(name)?.time ?? null;
    if (prev !== null && me.finishTime >= prev) {
      recordNote = `⏱ Récord de contrarreloj: ${lapClock(prev)} (${gapText(me.finishTime - prev)} s)`;
      return false;
    }
    saveGhost(name, recorder.finish(me.finishTime, me.lapTimes));
    raceRecord = me.finishTime;
    submitWorld('race', name, me.finishTime);
    recordNote = prev === null ? `⏱ ¡Primer récord de contrarreloj! ${lapClock(me.finishTime)}` : `⏱ ¡Récord de contrarreloj! ${lapClock(me.finishTime)} (${gapText(me.finishTime - prev)} s)`;
    return true;
  }

  function showTrialResults() {
    state = 'results';
    engine.set(0);
    music.stop();
    const me = race.karts[meId];
    addToBank(me.coins);
    const name = race.track.name;
    const prev = ghost?.time ?? null;
    const best = prev === null || me.finishTime < prev;
    lastRun = recorder.finish(me.finishTime, me.lapTimes);
    if (best) saveGhost(name, lastRun);
    const vs = prev === null
      ? 'Primer tiempo: ya tienes fantasma en este circuito.'
      : best ? `👻 ¡Fantasma batido! ${gapText(me.finishTime - prev)} s` : `👻 ${gapText(me.finishTime - prev)} s respecto a tu récord (${lapClock(prev)})`;
    trialSummary = { title: `${best ? '🏆 ' : ''}${lapClock(me.finishTime)}`, text: `Contrarreloj · ${name}\n${vs}${lapsLine(me)}${worldNote(name) ? `\n${worldNote(name)}` : ''}` };
    showTrialOverlay();
  }
  function showTrialOverlay() {
    showOverlay(root, {
      ...trialSummary,
      buttons: [
        { label: 'Repetir', onClick: () => startTrial(trialIdx) },
        { label: '🎬 Ver repetición', onClick: startReplay },
        { label: 'Otro circuito', onClick: openTrial },
        { label: 'Volver al menú', onClick: exit },
      ],
    });
  }

  /** Repetición de la contrarreloj que acabas de correr (con tu fantasma de antes al lado). */
  function startReplay() {
    race = createRace({ trackIndex: trialIdx, seed: 1, trial: true, look, kartType });
    meId = 0;
    setupRace(trialIdx, '🎬 Repetición · toca para salir');
    race.phase = 'race';
    race.countdown = 0;
    race.coins.length = 0; // las monedas no se ven: no se sabe cuáles cogiste
    state = 'replay';
    replay = { run: lastRun, time: 0 };
    replaySkip = false;
    itemBtn.hidden = true;
  }

  function endReplay() {
    replay = null;
    music.stop();
    hud.set('');
    state = 'results';
    showTrialOverlay();
  }

  function updateReplay(dt) {
    replay.time += dt;
    const me = race.karts[meId];
    const f = replayFrame(replay.run, replay.time);
    if (!f || replaySkip || replay.time > replay.run.time + 1.5) return endReplay();
    const px = me.x, py = me.y;
    Object.assign(me, { x: f.x, y: f.y, angle: f.angle, steer: f.steer, lapTimes: f.lapTimes, lapStart: f.lapStart, lapsDone: f.lapTimes.length });
    if (f.z != null) me.z = f.z;
    me.speed = clamp(Math.hypot(me.x - px, me.y - py) / Math.max(dt, 1e-3), 0, MAX_SPEED * 1.6);
    race.time = Math.min(replay.time, replay.run.time);
    const gs = sampleGhost(ghost, replay.time);
    if (gs && !gs.done) {
      race.ghost ??= { id: me.id, look: me.look, color: me.color, drift: 0, driftDir: 0, boost: 0, spin: 0, speed: 240 };
      Object.assign(race.ghost, { x: gs.x, y: gs.y, z: gs.z, angle: gs.angle, steer: gs.steer });
    } else race.ghost = null;
    renderer.follow(me, dt);
    shownKmh += (me.speed * KMH - shownKmh) * Math.min(1, dt * 10);
    music.play(race.track.theme.kind);
    hud.set(`🎬 Repetición · ${lapClock(race.time)}`);
  }

  // ---------- Pausa ----------
  const canPause = () => state === 'racing' && !net && !paused && !!race && !race.karts[meId].finished;
  function pause() {
    if (!canPause()) return;
    paused = true;
    engine.set(0);
    music.stop();
    pauseBtn.hidden = driftBtn.hidden = brakeBtn.hidden = true;
    driftBtn.held = brakeBtn.held = false;
    const me = race.karts[meId];
    const where = race.phase === 'countdown' ? 'En la salida' : `Vuelta ${clamp(me.lapsDone + 1, 1, race.laps)}/${race.laps} · ${lapClock(race.time)}`;
    closePause = showOverlay(root, {
      title: '⏸ Pausa',
      text: `${race.trial ? 'Contrarreloj' : `Carrera ${raceIdx + 1}/3`} · ${race.track.name}\n${where}`,
      buttons: [
        { label: 'Seguir', onClick: resume },
        { label: 'Reiniciar carrera', onClick: () => { closePause = null; restartRace(); } },
        { label: 'Salir', onClick: () => { closePause = null; quitRace(); } },
      ],
    });
  }
  function resume() {
    closePause?.();
    closePause = null;
    paused = false;
    useQueued = false; // el espacio o el Enter que pulsó «Seguir» no gasta el objeto
  }
  function restartRace() {
    paused = false;
    if (race.trial) startTrial(trialIdx);
    else startRace(raceIdx);
  }
  function quitRace() {
    paused = false;
    state = 'intro';
    race = null;
    renderer = null;
    engine.set(0);
    music.stop();
    hud.set('');
    showIntro();
  }
  const onPauseKey = (e) => {
    if (e.code !== 'Escape' && e.code !== 'KeyP') return;
    if (e.target instanceof Element && e.target.closest('input, textarea')) return;
    if (paused) resume();
    else pause();
  };
  window.addEventListener('keydown', onPauseKey);
  // Al cambiar de pestaña o apagar la pantalla, la carrera se queda en pausa.
  const onHidden = () => {
    if (!document.hidden) return;
    music.stop(); // online no hay pausa: la música vuelve sola al volver a la pestaña
    pause();
  };
  document.addEventListener('visibilitychange', onHidden);

  function showResults() {
    if (race.trial) return showTrialResults();
    state = 'results';
    engine.set(0);
    music.stop();
    const order = standings(race);
    order.forEach((k, i) => { cup.points[k.id] += CUP_POINTS[i]; });
    const me = race.karts[meId];
    const place = order.indexOf(me) + 1;
    const pts = raceScore(place, me.coins);
    cup.score += pts;
    cup.time += me.finishTime;
    addToBank(me.coins);
    const lines = order.map((k, i) => `${MEDAL[i] ?? ordinal(i + 1)} ${k.isPlayer ? 'Tú' : k.name} · ${totalText(race, k)} · +${CUP_POINTS[i]}`);
    if (raceIdx < cfg.cups[cupIdx].tracks.length - 1) {
      showOverlay(root, {
        title: `${ordinal(place)} en ${race.track.name}`,
        text: `${lines.join('\n')}${pendingNote(order)}${lapsLine(me)}${recordNote ? `\n${recordNote}` : ''}${worldNote(race.track.name) ? `\n${worldNote(race.track.name)}` : ''}\n+${pts} puntos (${me.coins} 🪙) · Total: ${cup.score}`,
        buttons: [
          { label: 'Siguiente carrera', onClick: () => startRace(raceIdx + 1) },
          { label: 'Volver al menú', onClick: exit },
        ],
      });
      return;
    }
    const ranking = KART_NAMES.map((name, id) => ({ id, name, pts: cup.points[id] })).sort((a, b) => b.pts - a.pts);
    const cupPlace = ranking.findIndex((r) => r.id === 0) + 1;
    // La dificultad multiplica los puntos que van al ranking.
    const level = DIFFICULTIES[difficulty];
    const final = Math.round(cup.score * level.scoreMul);
    const record = saveBest(cfg.id, final);
    sfx(cupPlace === 1 ? 'win' : 'lose');
    showOverlay(root, {
      title: cupPlace === 1 ? `🏆 ¡${cfg.cups[cupIdx].name} ganada!` : `${cfg.cups[cupIdx].name}: ${ordinal(cupPlace)} puesto`,
      text: `${race.track.name}: ${ordinal(place)} · ${lapClock(me.finishTime)}${lapsLine(me)}${recordNote ? `\n${recordNote}` : ''}${worldNote(race.track.name) ? `\n${worldNote(race.track.name)}` : ''}\n\n` + ranking.slice(0, 3).map((r, i) => `${MEDAL[i]} ${r.id === 0 ? 'Tú' : r.name} · ${r.pts} pts`).join('\n') +
        `\n⏱ Tiempo de la copa: ${lapClock(cup.time)}` +
        `\nPuntos de la copa: ${final}` + (level.scoreMul === 1 ? '' : ` (${cup.score} ×${String(level.scoreMul).replace('.', ',')}, ${level.name})`) +
        (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest(cfg.id)}`),
      buttons: [
        { label: 'Jugar otra copa', onClick: openCups },
        { label: 'Volver al menú', onClick: exit },
      ],
    });
  }

  let dtLast = 1 / 60;
  const update = (dt) => {
    if (paused) return; // todo quieto; se sigue dibujando la última imagen
    dtLast = dt;
    t += dt;
    particles.update(dt);
    ui.update(dt);
    toasts.update(dt);
    shake.update(dt);
    flash = Math.max(0, flash - dt);
    goTimer = Math.max(0, goTimer - dt);
    const noPause = !canPause();
    if (pauseBtn.hidden !== noPause) pauseBtn.hidden = noPause;
    const noHold = !touch || noPause;
    if (driftBtn.hidden !== noHold) driftBtn.hidden = brakeBtn.hidden = noHold;
    if (state === 'replay') return updateReplay(dt);
    if (state !== 'racing') return;
    const me = race.karts[meId];
    const inputs = {};
    for (const k of race.karts) {
      if (race.remote.has(k.id)) continue;
      inputs[k.id] = k.isPlayer && !k.finished && !autopilot ? playerInput() : botInput(race, k);
    }
    if (net) netBefore();
    stepRace(race, inputs, dt);
    if (net) netAfter(dt);
    if (race.phase === 'race' && !me.finished) recorder?.add(race.time, me);
    if (race.trial) {
      // Mover el fantasma a donde iba en este mismo momento.
      const gs = race.phase === 'race' ? sampleGhost(ghost, race.time) : null;
      if (gs && !gs.done) {
        race.ghost ??= { id: me.id, look: me.look, color: me.color, drift: 0, driftDir: 0, boost: 0, spin: 0, speed: 240 };
        Object.assign(race.ghost, { x: gs.x, y: gs.y, z: gs.z, angle: gs.angle, steer: gs.steer });
      } else race.ghost = null;
    }
    handleEvents();
    renderer.follow(me, dt);
    shownKmh += (me.speed * KMH - shownKmh) * Math.min(1, dt * 10);
    // Humo y chispas al derrapar, salpicaduras en el barro
    if (race.phase === 'race' && me.speed > 60) {
      const bx = me.x - Math.cos(me.angle) * 10, by = me.y - Math.sin(me.angle) * 10;
      const sx = -Math.sin(me.angle) * 9, sy = Math.cos(me.angle) * 9;
      if (me.drift > 0.1) {
        const col = me.drift >= 1.4 ? '#ff9f43' : me.drift >= 0.7 ? '#5cb8ff' : 'rgba(235,235,245,0.8)';
        for (const side of [-1, 1]) burstAt(bx + sx * side, by + sy * side, { count: 1, color: col, speed: 30, life: 0.3, size: 0.9, gravity: -30 });
      }
      // Estela comprada en el garaje (solo la ves tú)
      const tcol = me.spin === 0 && !me.finished ? trailColor(trail, race.time) : null;
      if (tcol) {
        const tr = TRAILS[trail];
        burstAt(bx, by, { count: 2, color: tcol, speed: 24, life: tr.life, size: tr.size, gravity: tr.gravity });
      }
      // Fuera de la pista: polvo (o chispas en la ciudad), temblor y ruido de rodar por el suelo
      if (me.offroad && me.spin === 0) {
        const kind = race.track.theme.kind;
        const dust = DUST[kind]?.[Math.random() < 0.5 ? 0 : 1] ?? DUST.meadow[0];
        for (const side of [-1, 1]) {
          burstAt(bx + sx * side, by + sy * side, { count: 1, color: dust, speed: 45, life: 0.45, size: 1.5, gravity: 60, angle: -Math.PI / 2, spread: 2.4 });
        }
        sfx('rumble', 0.13);
        if (!wasOff) vibrate(40);
      }
      if (me.inMud && Math.random() < 0.5) {
        const mud = SPLASH[race.track.theme.kind] ?? SPLASH.meadow;
        burstAt(bx, by, { count: 2, color: mud, speed: 50, life: 0.4, size: 1.4, gravity: 120, angle: -Math.PI / 2, spread: 2 });
      }
    }
    // ¿Viene un cohete a por ti? (apuntado a ti o muy cerca). Pitido mientras dure.
    threat = null;
    if (race.phase === 'race' && !me.finished && me.spin === 0) {
      const r = race.rockets.find((q) => q.owner !== meId && (q.target === meId || Math.hypot(q.x - me.x, q.y - me.y) < 320));
      if (r) {
        const rel = angleDiff(Math.atan2(r.y - me.y, r.x - me.x), me.angle);
        threat = { side: Math.abs(Math.abs(rel) - Math.PI) < 0.35 ? 0 : Math.sign(rel) };
        warnT -= dt;
        if (warnT <= 0) { sfx('count', 0.35); warnT = 0.45; }
      }
    }
    // ¿Vas al revés? Se avisa tras un segundo seguido (un trompo o un giro rápido no cuentan).
    wrongT = race.phase === 'race' && isWrongWay(me, race.track) ? wrongT + dt : 0;
    engine.set(clamp(me.speed / (MAX_SPEED * 1.45), 0, 1), me.boost > 0);
    if (race.phase === 'race') music.play(race.track.theme.kind);
    wasOff = race.phase === 'race' && me.offroad;
    if (me.finished) {
      finishTimer += dt;
      if (!net && finishTimer > 2.8) showResults();
      else if (net && finishTimer > 2.8) {
        // Online: se espera a que lleguen los demás (como mucho 25 s).
        const allIn = [...net.humans].every((id) => race.karts[id].finished);
        if (allIn || finishTimer > 25) showOnlineResults();
        else if (!net.waited) {
          net.waited = true;
          toasts.show('Esperando a los demás…', '#f4f1ff', 3);
        }
      }
    }
    // En pantallas estrechas, texto corto para no tapar los botones de arriba a la izquierda.
    const lap = `${view.width < 480 ? '🏁 ' : 'Vuelta '}${clamp(me.lapsDone + 1, 1, race.laps)}/${race.laps}`;
    if (race.trial) {
      hud.set(`${lap}${ghost ? ` · 👻 ${lapClock(ghost.time)}` : ''}`);
      return;
    }
    // El puesto ya sale en grande abajo a la izquierda: aquí no se repite.
    hud.set(race.phase === 'countdown' ? race.track.name : `${lap} · 🪙 ${me.coins}`);
  };

  const render = () => {
    const { ctx, width: w, height: h } = view;
    if (!race) {
      ctx.fillStyle = '#1e1b3f';
      ctx.fillRect(0, 0, w, h);
      return;
    }
    const off = shake.offset();
    ctx.save();
    ctx.translate(off.x, off.y);
    renderer.shake?.(off.x, off.y);
    renderer.draw(ctx, w, h, race, t, particles);
    ctx.restore();
    const me = race.karts[meId];
    if (me.boost > 0 && race.phase === 'race') {
      // Líneas de velocidad desde el centro hacia los bordes
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 3;
      const R = Math.hypot(w, h) / 2;
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2, r1 = R * (0.55 + Math.random() * 0.25);
        ctx.beginPath();
        ctx.moveTo(w / 2 + Math.cos(a) * r1, h * 0.45 + Math.sin(a) * r1);
        ctx.lineTo(w / 2 + Math.cos(a) * (r1 + 40 + Math.random() * 60), h * 0.45 + Math.sin(a) * (r1 + 40 + Math.random() * 60));
        ctx.stroke();
      }
      ctx.restore();
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(${flashColor},${flash * 2})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (race.phase === 'race') {
      const r = clamp(Math.min(w, h) * 0.085, 34, 54);
      drawSpeedo(ctx, w - 54, h - 18 - 76 - 14 - r, r, shownKmh, me.boost > 0, me.offroad, t);
    }
    // Puesto en grande, abajo a la izquierda (en contrarreloj no hay puestos)
    if (race.phase === 'race' && !race.trial) {
      const place = standings(race).indexOf(me) + 1;
      const size = Math.round(clamp(Math.min(w, h) / 7, 38, 84));
      ctx.save();
      ctx.font = `900 italic ${size}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = Math.max(5, size / 9);
      ctx.strokeStyle = 'rgba(20,18,43,0.9)';
      const txt = ordinal(place);
      ctx.strokeText(txt, 18, h - 22);
      ctx.fillStyle = PLACE_COLOR[place - 1] ?? '#f4f1ff';
      ctx.fillText(txt, 18, h - 22);
      ctx.restore();
    }
    if (race.phase === 'race' || race.phase === 'countdown') {
      const i = trackNo(race.track.name);
      const recs = recordRows({ lap: lapRecord, race: raceRecord }, { lap: world.get(`lap:${i}`), race: world.get(`race:${i}`) }, currentUser()?.uid);
      drawLapTimes(ctx, me, race.phase === 'race' ? race.time : 0, 16, 70, recs);
    }
    if (threat) drawWarning(ctx, w, h, t, threat.side);
    else if (wrongT > 1) drawWarning(ctx, w, h, t, 0, '↩ ¡Sentido contrario!');
    ui.draw(ctx);
    const mm = Math.min(150, Math.min(w, h) * 0.3);
    drawMinimap(ctx, race, w - mm - 14, 64, mm);
    if (goTimer > 0) drawLights(ctx, w, h, 3, true);
    if (race.phase === 'countdown') {
      const n = Math.ceil(race.countdown);
      drawLights(ctx, w, h, 4 - n, false);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(20,18,43,0.8)';
      ctx.font = `600 ${Math.round(clamp(w / 28, 13, 18))}px system-ui, sans-serif`;
      ctx.lineWidth = 4;
      const hint = input.pointer.type === 'touch'
        ? ['Toca a la izquierda o derecha para girar', 'Mantén ↯ (o el giro a tope) para derrapar y coger turbo']
        : ['← → para girar · ↓ frenar · Espacio: objeto', 'Mantén Mayús (o el giro a tope) para derrapar y coger turbo'];
      hint.forEach((line, i) => {
        ctx.strokeText(line, w / 2, h * 0.48 + i * 26);
        ctx.fillStyle = '#f4f1ff';
        ctx.fillText(line, w / 2, h * 0.48 + i * 26);
      });
      ctx.restore();
    }
    toasts.draw(ctx, w / 2, h * 0.3, Math.round(clamp(w / 22, 16, 28)));
  };

  const stop = startLoop(update, render);

  // ---------- Carrera online ----------
  function showIntro() {
    refreshWorld().then(syncWorld).catch(() => {}); // récords de todos al día, y sube los tuyos la primera vez
    showOverlay(root, {
      title: `${cfg.emoji} ${cfg.title}`,
      text: `${cfg.cups.length} copas de 3 circuitos contra 5 rivales, en Fácil, Normal o Difícil.\nEl 1.º suma 15 puntos, el 2.º 12, el 3.º 10…\nDerrapa en las curvas para coger turbo.`,
      buttons: [
        { label: '¡A correr!', onClick: openCups },
        { label: '⏱ Contrarreloj', onClick: openTrial },
        { label: '🔧 Garaje', onClick: openGarage },
        { label: '🏅 Récords', onClick: showRecords },
        { label: '🌐 Carrera online', onClick: () => openOnline() },
        { label: 'Volver al menú', onClick: exit },
      ],
    });
  }

  /** Tus mejores tiempos en cada circuito: vuelta (en cualquier carrera) y carrera de contrarreloj. */
  async function showRecords() {
    const names = cfg.tracks.map((tr) => tr.name);
    const races = Object.fromEntries(names.map((n) => [n, loadGhost(n)?.time]).filter(([, v]) => v));
    const mine = [...recordLines(names, loadLapRecords(), races, lapClock), `🪙 Monedas: ${loadBank()} (se gastan en el Garaje)`].join('\n');
    // Los de todos se descargan antes de mostrar la pantalla (hasta 2 s de espera; sin red salen solo los tuyos).
    await Promise.race([refreshWorld(), new Promise((r) => setTimeout(r, 2000))]);
    const all = names.map((n) => worldNote(n).replace('🌍 Récord de todos: ', `${n}: `)).filter(Boolean);
    showOverlay(root, {
      title: '🏅 Récords',
      text: `Tus récords\n${mine}` + (all.length ? `\n\n🌍 Récords de todos los jugadores\n${all.join('\n')}` : ''),
      buttons: [{ label: 'Volver', onClick: showIntro }],
    });
  }

  function openGarage() {
    showGarage(root, {
      colors: KART_COLORS, colorNames: COLOR_NAMES, types: KART_TYPES, trails: TRAILS, look, kartType, trail,
      bank: loadBank(), owned: loadOwned(),
      // Compra un kart o una estela: gasta las monedas y guarda lo comprado. Devuelve el saldo y lo que tienes, o null.
      onBuy: (kind, id) => {
        const r = buy(kind, id, loadBank(), loadOwned(), KART_TYPES);
        if (!r.ok) return null;
        setBank(r.bank);
        saveOwned(r.owned);
        sfx('coin');
        return { bank: r.bank, owned: r.owned };
      },
      onDone: (l, tp, tr) => {
        look = l;
        kartType = tp;
        trail = tr;
        savePrefs({ look, kartType, trail });
        showIntro();
      },
    });
  }

  function openTrial() {
    state = 'intro';
    showTrackMenu(root, {
      tracks: cfg.tracks,
      records: cfg.tracks.map((tr) => { const g = loadGhost(tr.name); return g ? lapClock(g.time) : null; }),
      worlds: cfg.tracks.map((tr, i) => recordText(world.get(`race:${i}`), lapClock)),
      selected: trialIdx,
      onStart: startTrial,
      onBack: showIntro,
    });
  }

  function openCups() {
    showCupMenu(root, {
      cups: cfg.cups, tracks: cfg.tracks, difficulties: DIFFICULTIES, cup: cupIdx, difficulty,
      onStart: (c, d) => {
        const first = debug && c === cupIdx ? raceIdx : 0; // ?debug&track=N empieza en ese circuito
        cupIdx = c;
        difficulty = d;
        savePrefs({ cup: c, difficulty: d });
        cup.points.fill(0);
        cup.score = 0;
        cup.time = 0;
        startRace(first);
      },
      onBack: showIntro,
    });
  }

  function openOnline(code = '') {
    state = 'intro';
    const close = showOnlineMenu(root, {
      name: savedName(),
      code,
      onCreate: async (name) => {
        rememberName(name);
        const room = await createRoom(name, cfg.room);
        close();
        enterRoom(room);
      },
      onJoin: async (c, name) => {
        rememberName(name);
        const room = await joinRoom(c, name, cfg.room);
        close();
        enterRoom(room);
      },
      onBack: () => { close(); showIntro(); },
    });
  }

  function enterRoom(room) {
    net = { room, players: {}, meta: null, raceNo: 0, humans: new Set(), bufs: new Map(), sendT: 0, lobby: null, closeOverlay: null, track: 0, diff: difficulty, waited: false };
    const mine = net;
    room.onPlayers((p) => { if (net === mine) playersChanged(p); });
    room.onMeta((m) => { if (net === mine) metaChanged(m); });
    room.onKart((n, arr) => {
      const s = unpackKart(arr);
      if (net !== mine || !s || s.race !== net.raceNo || !race?.remote.has(n)) return;
      if (!net.bufs.has(n)) net.bufs.set(n, []);
      pushSnapshot(net.bufs.get(n), s);
    });
    room.onFx(addFx, removeFx);
    showRoomLobby();
  }

  function showRoomLobby() {
    net.closeOverlay?.();
    net.closeOverlay = null;
    net.lobby?.close();
    net.lobby = showLobby(root, {
      room: net.room,
      track: net.track,
      tracks: cfg.tracks,
      game: cfg.id,
      title: cfg.title,
      onTrack: (t) => { net.track = t; },
      difficulties: DIFFICULTIES,
      difficulty: net.diff,
      onDifficulty: (d) => {
        net.diff = d;
        net.room.setDiff(d);
      },
      onStart: (t) => hostStart(t),
      onLeave: leaveRoom,
    });
    net.lobby.update(net.players, net.meta);
  }

  function hostStart(track) {
    net.track = track;
    net.room.startRace({ track, diff: net.diff, seed: Math.floor(Math.random() * 2 ** 31), race: (net.meta?.race ?? 0) + 1 })
      .catch(() => toasts.show('Sin conexión', '#ff8a99', 2));
  }

  function playersChanged(p) {
    net.players = p;
    net.lobby?.update(p, net.meta);
    if (!race || state !== 'racing') return;
    const now = new Set(Object.values(p).map((q) => Number(q.slot)));
    for (const id of [...net.humans]) {
      if (now.has(id) || id === meId) continue;
      // Alguien se ha ido a mitad de carrera: su kart pasa a ser de la máquina (lo lleva el anfitrión).
      net.humans.delete(id);
      if (net.room.isHost) race.remote.delete(id);
      toasts.show(`${race.karts[id].name} ha salido`, '#f4f1ff', 2);
    }
  }

  function metaChanged(m) {
    if (!m) {
      // El anfitrión ha cerrado la sala (o se ha ido).
      const room = net.room;
      dropNet();
      room.leave();
      state = 'intro';
      showOverlay(root, { title: 'Sala cerrada', text: 'El anfitrión ha salido de la sala.', buttons: [{ label: 'Vale', onClick: showIntro }] });
      return;
    }
    const first = !net.meta;
    net.meta = m;
    net.track = m.track ?? net.track;
    if (DIFFICULTIES[m.diff]) net.diff = m.diff;
    // Quien entra con una carrera ya en marcha espera a la siguiente.
    if (first && m.state === 'racing' && !net.room.isHost) net.raceNo = m.race;
    if (m.state === 'racing' && m.race > net.raceNo) startOnline(m);
    else net.lobby?.update(net.players, m);
  }

  function startOnline(m) {
    net.raceNo = m.race;
    net.bufs.clear();
    net.sendT = 0;
    net.waited = false;
    net.lobby?.close();
    net.lobby = null;
    net.closeOverlay?.();
    net.closeOverlay = null;
    net.humans = new Set(Object.values(net.players).map((p) => Number(p.slot)));
    meId = net.room.slot;
    recorder = createRecorder();
    race = createRace({ trackIndex: m.track, seed: m.seed, playerId: meId, names: raceNames(net.players), difficulty: DIFFICULTIES[m.diff] ? m.diff : 'normal', items: 'classic' });
    // Aquí solo se simulan el kart propio y, en el anfitrión, los de la máquina.
    for (const k of race.karts) if (k.id !== meId && (net.humans.has(k.id) || !net.room.isHost)) race.remote.add(k.id);
    race.countdown = clamp((m.startAt - net.room.serverNow()) / 1000, 0.5, 6);
    setupRace(m.track, `Online · ${race.track.name} · ${race.difficulty.emoji}`);
  }

  /** Coloca los karts de los demás donde estaban hace un instante (entre dos paquetes recibidos). */
  function netBefore() {
    for (const id of race.remote) {
      const s = sampleBuffer(net.bufs.get(id) ?? [], race.time - INTERP_DELAY);
      if (s) applySnapshot(race, race.karts[id], s);
    }
  }

  /** Envía lo que ha pasado en este dispositivo: objetos lanzados, manchas pisadas y el estado de sus karts. */
  function netAfter(dt) {
    for (const e of race.events) {
      if (e.type === 'useItem' && e.obj && !race.remote.has(e.id)) {
        const o = e.obj;
        e.obj.key = net.room.sendFx(e.item === 'oil'
          ? { k: 'oil', r: net.raceNo, o: e.id, x: r1(o.x), y: r1(o.y) }
          : { k: 'rocket', r: net.raceNo, o: e.id, x: r1(o.x), y: r1(o.y), a: Math.round(o.angle * 1000) / 1000, tg: o.target ?? -1 });
      } else if (e.type === 'oilHit' && e.oil.key) net.room.removeFx(e.oil.key);
    }
    net.sendT -= dt;
    if (net.sendT <= 0) {
      net.sendT = SEND_EVERY;
      const map = {};
      for (const k of race.karts) if (!race.remote.has(k.id)) map[k.id] = packKart(k, race, net.raceNo);
      net.room.sendKarts(map);
    }
  }

  function addFx(key, d) {
    if (!net || !race || state !== 'racing' || d?.r !== net.raceNo || !race.remote.has(d.o)) return;
    if (d.k === 'oil') race.oils.push({ x: d.x, y: d.y, ttl: 20, owner: d.o, grace: 1, key });
    else if (d.k === 'rocket') {
      race.rockets.push({ x: d.x, y: d.y, angle: d.a, idx: nearest(race.track, d.x, d.y).i, owner: d.o, target: d.tg >= 0 ? d.tg : null, ttl: 5, key });
      sfx('rocket');
    }
  }

  function removeFx(key) {
    if (race) race.oils = race.oils.filter((o) => o.key !== key);
  }

  function showOnlineResults() {
    state = 'results';
    engine.set(0);
    music.stop();
    const order = standings(race);
    const lines = order.map((k, i) => `${MEDAL[i] ?? ordinal(i + 1)} ${k.isPlayer ? 'Tú' : k.name}${net.humans.has(k.id) ? '' : ' 🤖'} · ${totalText(race, k)}`);
    const place = order.indexOf(race.karts[meId]) + 1;
    const host = net.room.isHost;
    net.closeOverlay = showOverlay(root, {
      title: `${ordinal(place)} en ${race.track.name}`,
      text: lines.join('\n') + pendingNote(order) + lapsLine(race.karts[meId]) + (host ? '' : '\nEsperando a que el anfitrión empiece otra…'),
      buttons: host
        ? [
          { label: 'Otra carrera', onClick: () => hostStart((net.track + 1) % cfg.tracks.length) },
          { label: 'Sala de espera', onClick: showRoomLobby },
          { label: 'Salir de la sala', onClick: leaveRoom },
        ]
        : [{ label: 'Salir de la sala', onClick: leaveRoom }],
    });
  }

  function dropNet() {
    net.lobby?.close();
    net.closeOverlay?.();
    net = null;
    meId = 0;
  }

  function leaveRoom() {
    if (!net) return;
    const room = net.room;
    dropNet();
    room.leave();
    state = 'intro';
    engine.set(0);
    music.stop();
    showIntro();
  }

  const invite = normalizeCode(new URLSearchParams(location.search).get('sala'));
  if (invite) openOnline(invite);
  else showIntro();

  return () => {
    net?.room.leave();
    stop();
    engine.stop();
    music.stop();
    input.destroy();
    hud.destroy();
    itemBtn.remove();
    pauseBtn.remove();
    driftBtn.remove();
    brakeBtn.remove();
    window.removeEventListener('keydown', onPauseKey);
    document.removeEventListener('visibilitychange', onHidden);
    r3d?.dispose();
    view.destroy();
    if (debug) {
      delete window.__kartRace;
      delete window.__kart3d;
    }
  };
}
