import { createRace, stepRace, standings, raceScore, nearest, CUP_POINTS, MAX_SPEED, LAPS, KART_NAMES, DIFFICULTIES, lapClock, raceTime, KART_COLORS, COLOR_NAMES, KART_TYPES } from './logic.js';
import { packKart, unpackKart, pushSnapshot, sampleBuffer, applySnapshot, raceNames, normalizeCode, SEND_EVERY, INTERP_DELAY } from './net.js';
import { createRoom, joinRoom } from './room.js';
import { showOnlineMenu, showLobby, showCupMenu, showTrackMenu, showGarage } from './lobby.js';
import { createRecorder, sampleGhost, lapGap, gapText, validGhost, replayFrame, recordLines } from './ghost.js';
import { currentUser } from '../../core/online.js';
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

const NAME_KEY = 'mj:kart-name';
const savedName = () => {
  try { return localStorage.getItem(NAME_KEY) || currentUser()?.name || ''; } catch { return ''; }
};
const rememberName = (n) => { try { localStorage.setItem(NAME_KEY, n); } catch { /* sin almacenamiento */ } };
const PREFS_KEY = 'mj:kart-prefs';
const loadPrefs = () => {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}');
    return {
      cup: CUPS[p.cup] ? p.cup : 0,
      difficulty: DIFFICULTIES[p.difficulty] ? p.difficulty : 'normal',
      look: KART_COLORS[p.look] ? p.look : 0,
      kartType: KART_TYPES[p.kartType] ? p.kartType : 'classic',
    };
  } catch { return { cup: 0, difficulty: 'normal', look: 0, kartType: 'classic' }; }
};
const savePrefs = (p) => { try { localStorage.setItem(PREFS_KEY, JSON.stringify({ ...loadPrefs(), ...p })); } catch { /* sin almacenamiento */ } };
// Monedas juntadas en todas las carreras (para desbloquear karts en el garaje).
const BANK_KEY = 'mj:kart-bank';
const loadBank = () => { try { return Math.max(0, Number(localStorage.getItem(BANK_KEY)) || 0); } catch { return 0; } };
const addToBank = (n) => { try { localStorage.setItem(BANK_KEY, String(loadBank() + n)); } catch { /* sin almacenamiento */ } };
const r1 = (v) => Math.round(v * 10) / 10;
// Mejor vuelta de cada circuito en este dispositivo: { nombre: segundos }
const LAPS_KEY = 'mj:kart-laps';
const loadLapRecords = () => {
  try { return JSON.parse(localStorage.getItem(LAPS_KEY) ?? '{}') ?? {}; } catch { return {}; }
};
/** Guarda la vuelta si es la mejor del circuito; devuelve true si es récord. */
const saveLapRecord = (track, sec) => {
  const all = loadLapRecords();
  if (all[track] && all[track] <= sec) return false;
  all[track] = Math.round(sec * 100) / 100;
  try { localStorage.setItem(LAPS_KEY, JSON.stringify(all)); } catch { /* sin almacenamiento */ }
  return true;
};
// Contrarreloj: tu mejor carrera en cada circuito, para correr contra ella (fantasma).
const GHOST_KEY = (track) => `mj:kart-ghost:${track}`;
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

/** Cronómetro de vueltas, arriba a la izquierda: vuelta en curso y las ya hechas (★ la mejor). */
function drawLapTimes(ctx, k, now, x, y, record) {
  const done = k.lapTimes;
  const best = done.length ? Math.min(...done) : 0;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(20,18,43,0.85)';
  const line = (txt, size, color, yy) => {
    ctx.font = `800 ${size}px system-ui, sans-serif`;
    ctx.lineWidth = Math.max(3, size / 5);
    ctx.strokeText(txt, x, yy);
    ctx.fillStyle = color;
    ctx.fillText(txt, x, yy);
  };
  let yy = y;
  if (!k.finished) {
    line(`⏱ ${lapClock(now - k.lapStart)}`, 26, '#f4f1ff', yy);
    yy += 33;
  }
  done.forEach((v, i) => {
    const isBest = v === best && done.length > 1;
    line(`V${i + 1}  ${lapClock(v)}${isBest ? ' ★' : ''}`, 18, isBest ? '#ffcf3f' : '#d8d3f5', yy);
    yy += 23;
  });
  if (record) line(`Récord ${lapClock(record)}`, 15, '#9be7ff', yy + 2);
  ctx.restore();
}

// Polvo al salirse de la pista y salpicaduras en el barro, según el tema del circuito
const DUST = { meadow: ['#7cb342', '#8a6440'], desert: ['#e9c46a', '#e9c46a'], neon: ['#38f9d7', '#38f9d7'], snow: ['#ffffff', '#cfe6ff'], beach: ['#f6dfa4', '#fff3d1'], volcano: ['#6b5a55', '#ff7a2f'], jungle: ['#4caf50', '#7d6a3e'], night: ['#2e5a3c', '#9fb4ff'], sky: ['#ffffff', '#e3ebfb'] };
const SPLASH = { meadow: '#6b4a2b', desert: '#c48a3f', neon: '#5cb8ff', snow: '#bfe6ff', beach: '#4fc3f7', volcano: '#ff7a2f', jungle: '#7d6a3e', night: '#9fb4ff', sky: '#ffffff' };

const KMH = 0.4; // unidades del mundo por segundo -> km/h que se muestran (300 -> 120 km/h)
const GAUGE_MAX = 200;

/** Velocímetro de aguja con la cifra en el centro. */
function drawSpeedo(ctx, cx, cy, r, kmh, boost, offroad, t) {
  const a0 = Math.PI * 0.75, sweep = Math.PI * 1.5;
  const f = clamp(kmh / GAUGE_MAX, 0, 1);
  const warn = offroad && Math.sin(t * 14) > 0;
  ctx.save();
  ctx.fillStyle = 'rgba(20,18,43,0.82)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.14;
  ctx.strokeStyle = warn ? '#7a1f2e' : '#3a3560';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, a0, a0 + sweep);
  ctx.stroke();
  ctx.strokeStyle = offroad ? '#ff3b4f' : boost ? '#ff9f43' : '#4be3c1';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, a0, a0 + sweep * Math.max(0.001, f));
  ctx.stroke();
  // Marcas cada 20 km/h
  ctx.strokeStyle = 'rgba(244,241,255,0.55)';
  ctx.lineWidth = Math.max(1, r * 0.03);
  for (let v = 0; v <= GAUGE_MAX; v += 20) {
    const a = a0 + sweep * (v / GAUGE_MAX), big = v % 100 === 0;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * (big ? 0.52 : 0.58), cy + Math.sin(a) * r * (big ? 0.52 : 0.58));
    ctx.lineTo(cx + Math.cos(a) * r * 0.66, cy + Math.sin(a) * r * 0.66);
    ctx.stroke();
  }
  // Aguja
  const an = a0 + sweep * f;
  ctx.strokeStyle = '#ff5c7a';
  ctx.lineWidth = Math.max(2, r * 0.06);
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(an) * r * 0.12, cy - Math.sin(an) * r * 0.12);
  ctx.lineTo(cx + Math.cos(an) * r * 0.72, cy + Math.sin(an) * r * 0.72);
  ctx.stroke();
  ctx.fillStyle = '#f4f1ff';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
  // Cifra
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = offroad ? '#ff8a99' : boost ? '#ffcf3f' : '#f4f1ff';
  ctx.font = `900 ${Math.round(r * 0.42)}px system-ui, sans-serif`;
  ctx.fillText(String(Math.round(kmh)), cx, cy + r * 0.42);
  ctx.font = `700 ${Math.round(r * 0.2)}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(244,241,255,0.7)';
  ctx.fillText('km/h', cx, cy + r * 0.72);
  if (offroad) {
    // Aviso encima del velocímetro
    const fs = Math.round(clamp(r * 0.32, 12, 17));
    ctx.font = `800 ${fs}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,18,43,0.9)';
    const txt = '⚠ Fuera de pista';
    const tx = cx + r * 0.75, ty = cy - r - fs * 0.9;
    ctx.strokeText(txt, tx, ty);
    ctx.fillStyle = warn ? '#ff3b4f' : '#ffcf3f';
    ctx.fillText(txt, tx, ty);
  }
  ctx.restore();
}

/** Aviso de cohete que viene a por ti: cartel rojo que parpadea, con una flecha hacia su lado. */
function drawRocketWarning(ctx, w, h, t, side) {
  const size = Math.round(clamp(w / 24, 15, 24));
  const y = h * 0.6;
  const blink = 0.55 + 0.45 * Math.abs(Math.sin(t * 9));
  ctx.save();
  ctx.globalAlpha = blink;
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  const txt = `${side < 0 ? '◀ ' : ''}🚀 ¡Cohete!${side > 0 ? ' ▶' : ''}`;
  const tw = ctx.measureText(txt).width + size * 1.4;
  ctx.fillStyle = 'rgba(255,59,79,0.88)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - tw / 2, y - size, tw, size * 2, size);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, w / 2, y + 1);
  ctx.restore();
}

/** Semáforo de salida: se encienden las rojas una a una y al final todas en verde. */
function drawLights(ctx, w, h, lit, green) {
  const r = clamp(Math.min(w, h) * 0.045, 14, 30), gap = r * 0.6;
  const pw = r * 6 + gap * 4, ph = r * 2 + gap * 2;
  const x = w / 2 - pw / 2, y = h > w ? h * 0.2 : h * 0.1; // en vertical, por debajo del minimapa
  ctx.save();
  ctx.fillStyle = 'rgba(20,18,43,0.9)';
  ctx.beginPath();
  ctx.roundRect(x, y, pw, ph, r * 0.6);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const on = green || i < lit;
    const cx = x + gap + r + i * (r * 2 + gap), cy = y + ph / 2;
    ctx.fillStyle = on ? (green ? '#4cd964' : '#ff3b4f') : '#3a3560';
    if (on) {
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = r;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function drawMinimap(ctx, race, x, y, size) {
  const t = race.track, b = t.bounds;
  const scale = size / Math.max(b.maxX - b.minX, b.maxY - b.minY);
  const tx = (px) => x + (px - b.minX) * scale, ty = (py) => y + (py - b.minY) * scale;
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, t.halfWidth * 2 * scale);
  ctx.strokeStyle = 'rgba(20,18,43,0.65)';
  ctx.beginPath();
  t.pts.forEach((p, i) => (i ? ctx.lineTo(tx(p.x), ty(p.y)) : ctx.moveTo(tx(p.x), ty(p.y))));
  ctx.closePath();
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.stroke();
  if (race.ghost) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(tx(race.ghost.x), ty(race.ghost.y), 4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const k of [...race.karts].reverse()) {
    ctx.fillStyle = k.color;
    ctx.beginPath();
    ctx.arc(tx(k.x), ty(k.y), k.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (k.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export default {
  id: 'kart',
  title: 'Derrape Total',
  description: 'Carreras de karts: 3 copas, 9 circuitos, 3 dificultades y contrarreloj contra tu fantasma. Corre online con amigos.',
  emoji: '🏎️',
  start(root, { exit }) {
    const view = createCanvas(root);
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
    const startTrack = debug ? clamp(Number(new URLSearchParams(location.search).get('track')) || 0, 0, TRACKS.length - 1) : 0;

    // Copa en juego: cupIdx (CUPS) y raceIdx = carrera dentro de la copa (0..2).
    const prefs = loadPrefs();
    let cupIdx = debug ? CUPS.findIndex((c) => c.tracks.includes(startTrack)) : prefs.cup;
    let raceIdx = debug ? CUPS[cupIdx].tracks.indexOf(startTrack) : 0;
    let difficulty = prefs.difficulty;
    let look = prefs.look, kartType = prefs.kartType;
    // Un tipo de kart que aún no se puede pagar (p. ej. preferencias de otra versión) vuelve al clásico.
    if (loadBank() < KART_TYPES[kartType].price) kartType = 'classic';
    let race = null, renderer = null;
    let state = 'intro'; // intro | racing | results | replay
    let replay = null, lastRun = null, trialSummary = null, replaySkip = false; // repetición de la contrarreloj
    let lapRecord = null;
    let trialIdx = 0, ghost = null, recorder = null; // contrarreloj
    let paused = false, closePause = null;
    let threat = null, warnT = 0; // aviso de cohete
    let t = 0, finishTimer = 0, steerKey = 0, useQueued = false, flash = 0, flashColor = '92,184,255';
    let goTimer = 0, shownKmh = 0, wasOff = false;
    let meId = 0; // kart que maneja este dispositivo
    let net = null; // partida online: { room, players, meta, raceNo, humans, bufs, sendT, lobby, closeOverlay, track, waited }
    const cup = { points: KART_NAMES.map(() => 0), score: 0, time: 0 };
    if (debug) {
      window.__kartRace = () => race; // solo para pruebas
      window.__kartNet = () => net;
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
      recorder = null;
      const trackIndex = CUPS[cupIdx].tracks[i];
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
      renderer = createRenderer(race.track, i + 1);
      renderer.resize(view.width, view.height);
      renderer.follow(race.karts[meId], 0);
      particles.clear();
      ui.clear();
      finishTimer = 0;
      goTimer = 0;
      lapRecord = loadLapRecords()[race.track.name] ?? null;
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
          if (race.trial) toasts.show(best ? `🏁 ¡Récord! ${lapClock(me.finishTime)}` : `🏁 ${lapClock(me.finishTime)} (${gapText(me.finishTime - ghost.time)})`, best ? '#4be3c1' : '#ff8a99', 3);
          else toasts.show(`¡Meta! ${ordinal(e.place)}`, '#4be3c1', 3);
          if (good) {
            for (let i = 0; i < 8; i++) {
              ui.burst(view.width * (i + 0.5) / 8, -10, { count: 14, color: CONFETTI[i % CONFETTI.length], speed: 160, life: 2.2, size: 5, gravity: 260, angle: Math.PI / 2, spread: 1.6, drag: 1 });
            }
          }
        }
      }
      if (race.events.some((e) => e.type === 'useItem' && e.id === meId)) paintItem();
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
      trialSummary = { title: `${best ? '🏆 ' : ''}${lapClock(me.finishTime)}`, text: `Contrarreloj · ${name}\n${vs}${lapsLine(me)}` };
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
      me.speed = clamp(Math.hypot(me.x - px, me.y - py) / Math.max(dt, 1e-3), 0, MAX_SPEED * 1.6);
      race.time = Math.min(replay.time, replay.run.time);
      const gs = sampleGhost(ghost, replay.time);
      if (gs && !gs.done) {
        race.ghost ??= { id: me.id, look: me.look, color: me.color, drift: 0, driftDir: 0, boost: 0, spin: 0, speed: 240 };
        Object.assign(race.ghost, { x: gs.x, y: gs.y, angle: gs.angle, steer: gs.steer });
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
      if (raceIdx < CUPS[cupIdx].tracks.length - 1) {
        showOverlay(root, {
          title: `${ordinal(place)} en ${race.track.name}`,
          text: `${lines.join('\n')}${pendingNote(order)}${lapsLine(me)}\n+${pts} puntos (${me.coins} 🪙) · Total: ${cup.score}`,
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
      const record = saveBest('kart', final);
      sfx(cupPlace === 1 ? 'win' : 'lose');
      showOverlay(root, {
        title: cupPlace === 1 ? `🏆 ¡${CUPS[cupIdx].name} ganada!` : `${CUPS[cupIdx].name}: ${ordinal(cupPlace)} puesto`,
        text: `${race.track.name}: ${ordinal(place)} · ${lapClock(me.finishTime)}${lapsLine(me)}\n\n` + ranking.slice(0, 3).map((r, i) => `${MEDAL[i]} ${r.id === 0 ? 'Tú' : r.name} · ${r.pts} pts`).join('\n') +
          `\n⏱ Tiempo de la copa: ${lapClock(cup.time)}` +
          `\nPuntos de la copa: ${final}` + (level.scoreMul === 1 ? '' : ` (${cup.score} ×${String(level.scoreMul).replace('.', ',')}, ${level.name})`) +
          (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('kart')}`),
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
      if (race.trial) {
        // Grabar tu carrera y mover el fantasma a donde iba en este mismo momento.
        if (race.phase === 'race' && !me.finished) recorder.add(race.time, me);
        const gs = race.phase === 'race' ? sampleGhost(ghost, race.time) : null;
        if (gs && !gs.done) {
          race.ghost ??= { id: me.id, look: me.look, color: me.color, drift: 0, driftDir: 0, boost: 0, spin: 0, speed: 240 };
          Object.assign(race.ghost, { x: gs.x, y: gs.y, angle: gs.angle, steer: gs.steer });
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
      const place = standings(race).indexOf(me) + 1;
      // En pantallas estrechas, texto corto para no tapar los botones de arriba a la izquierda.
      const lap = `${view.width < 480 ? '🏁 ' : 'Vuelta '}${clamp(me.lapsDone + 1, 1, race.laps)}/${race.laps}`;
      if (race.trial) {
        hud.set(`${lap}${ghost ? ` · 👻 ${lapClock(ghost.time)}` : ''}`);
        return;
      }
      // El puesto ya sale en grande abajo a la izquierda: en móvil no se repite aquí.
      const pos = view.width < 480 ? '' : ` · ${ordinal(place)}/6`;
      hud.set(race.phase === 'countdown' ? race.track.name : `${lap}${pos} · 🪙 ${me.coins}`);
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
      if (race.phase === 'race') drawLapTimes(ctx, me, race.time, 16, 70, lapRecord);
      if (threat) drawRocketWarning(ctx, w, h, t, threat.side);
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
      showOverlay(root, {
        title: '🏎️ Derrape Total',
        text: '3 copas de 3 circuitos contra 5 rivales, en Fácil, Normal o Difícil.\nEl 1.º suma 15 puntos, el 2.º 12, el 3.º 10…\nDerrapa en las curvas para coger turbo.',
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
    function showRecords() {
      const names = TRACKS.map((tr) => tr.name);
      const races = Object.fromEntries(names.map((n) => [n, loadGhost(n)?.time]).filter(([, v]) => v));
      showOverlay(root, {
        title: '🏅 Tus récords',
        text: [...recordLines(names, loadLapRecords(), races, lapClock), `🪙 Monedas juntadas: ${loadBank()}`].join('\n'),
        buttons: [{ label: 'Volver', onClick: showIntro }],
      });
    }

    function openGarage() {
      showGarage(root, {
        colors: KART_COLORS, colorNames: COLOR_NAMES, types: KART_TYPES, look, kartType, bank: loadBank(),
        onDone: (l, tp) => {
          look = l;
          kartType = tp;
          savePrefs({ look, kartType });
          showIntro();
        },
      });
    }

    function openTrial() {
      state = 'intro';
      showTrackMenu(root, {
        tracks: TRACKS,
        records: TRACKS.map((tr) => { const g = loadGhost(tr.name); return g ? lapClock(g.time) : null; }),
        selected: trialIdx,
        onStart: startTrial,
        onBack: showIntro,
      });
    }

    function openCups() {
      showCupMenu(root, {
        cups: CUPS, tracks: TRACKS, difficulties: DIFFICULTIES, cup: cupIdx, difficulty,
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
          const room = await createRoom(name);
          close();
          enterRoom(room);
        },
        onJoin: async (c, name) => {
          rememberName(name);
          const room = await joinRoom(c, name);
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
            { label: 'Otra carrera', onClick: () => hostStart((net.track + 1) % TRACKS.length) },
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
      view.destroy();
      if (debug) delete window.__kartRace;
    };
  },
};
