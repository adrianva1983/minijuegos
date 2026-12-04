import { createRace, stepRace, standings, raceScore, CUP_POINTS, MAX_SPEED, LAPS, KART_NAMES } from './logic.js';
import { botInput } from './bots.js';
import { createRenderer } from './render.js';
import { TRACKS } from './tracks.js';
import { createCanvas } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { createParticles, createShake, createToasts } from '../../core/fx.js';
import { sfx, vibrate, createEngine } from '../../core/audio.js';
import { clamp } from '../../core/math.js';

const ITEM_ICON = { turbo: '⚡', oil: '🛢️', rocket: '🚀' };
const ITEM_NAME = { turbo: 'Turbo', oil: 'Mancha de aceite', rocket: 'Cohete' };
const ordinal = (n) => `${n}.º`;
const MEDAL = ['🥇', '🥈', '🥉'];
const PLACE_COLOR = ['#ffcf3f', '#dfe6f0', '#e09a5b'];
const CONFETTI = ['#ffcf3f', '#ff5c7a', '#4cd964', '#5cb8ff', '#b18cff', '#ff9f43'];
const ICONS = Object.values(ITEM_ICON);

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
  description: 'Carreras de karts en 3 circuitos. Derrapa para coger turbo, recoge objetos y gana la copa.',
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

    const itemBtn = document.createElement('button');
    itemBtn.className = 'kart-item';
    itemBtn.setAttribute('aria-label', 'Usar objeto');
    root.appendChild(itemBtn);

    const debug = location.search.includes('debug');
    const startTrack = debug ? clamp(Number(new URLSearchParams(location.search).get('track')) || 0, 0, TRACKS.length - 1) : 0;

    let raceIdx = startTrack;
    let race = null, renderer = null;
    let state = 'intro'; // intro | racing | results
    let t = 0, finishTimer = 0, steerKey = 0, useQueued = false, flash = 0, flashColor = '92,184,255';
    let goTimer = 0, rollTick = 0, wasRolling = false;
    const cup = { points: KART_NAMES.map(() => 0), score: 0 };
    if (debug) window.__kartRace = () => race; // solo para pruebas

    const paintItem = () => {
      const item = race?.karts[0].item;
      itemBtn.textContent = item ? ITEM_ICON[item] : '';
      itemBtn.classList.toggle('empty', !item);
      itemBtn.title = item ? `Usar: ${ITEM_NAME[item]} (espacio)` : 'Sin objeto';
    };
    itemBtn.tabIndex = -1;
    // pointerdown (no click): no roba el foco, así las flechas siguen funcionando.
    itemBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); useQueued = true; });

    input.onPress((e) => {
      if (e.type === 'key' && (e.code === 'Space' || e.code === 'Enter')) useQueued = true;
    });

    function startRace(i) {
      raceIdx = i;
      race = createRace({ trackIndex: i, seed: (Date.now() ^ (i * 7919)) >>> 0 });
      renderer = createRenderer(race.track, i + 1);
      renderer.resize(view.width, view.height);
      renderer.follow(race.karts[0], 0);
      particles.clear();
      ui.clear();
      finishTimer = 0;
      goTimer = 0;
      wasRolling = false;
      state = 'racing';
      toasts.show(`Carrera ${i + 1}/3 · ${race.track.name}`, '#ffcf3f', 2.6);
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
      const brake = input.isKey('ArrowDown') || input.isKey('KeyS');
      const useItem = useQueued;
      useQueued = false;
      return { steer, throttle: brake ? -1 : 1, useItem };
    }

    const burstAt = (x, y, opts) => {
      const p = renderer.project(x, y);
      if (p) particles.burst(p.x, p.y - 4 * p.s, { ...opts, size: Math.max(1, (opts.size ?? 2) * Math.min(2, p.s)) });
    };

    function handleEvents() {
      const me = race.karts[0];
      for (const e of race.events) {
        if (e.type === 'count') sfx('count');
        else if (e.type === 'go') { sfx('go'); goTimer = 1; }
        else if (e.type === 'item' && e.id === 0) sfx('item');
        else if (e.type === 'item') burstAt(e.x, e.y, { count: 8, color: '#b18cff', speed: 40, life: 0.4 });
        else if (e.type === 'useItem' && e.item === 'rocket') sfx('rocket');
        else if (e.type === 'useItem' && e.id === 0 && e.item === 'turbo') sfx('miniTurbo');
        else if (e.type === 'miniTurbo' && e.id === 0) { sfx('miniTurbo'); flash = 0.15; flashColor = e.big ? '255,159,67' : '92,184,255'; }
        else if (e.type === 'pad' && e.id === 0) { sfx('pad'); flash = 0.12; flashColor = '56,249,215'; }
        else if (e.type === 'crash') {
          burstAt(e.x, e.y, { count: 12, color: '#ffe08a', speed: 80, life: 0.35 });
          if (e.id === 0) { sfx('crash'); shake.add(10); vibrate(80); }
        } else if (e.type === 'mud' && e.id === 0) sfx('mud', 0.3);
        else if (e.type === 'coin' && e.id === 0) { sfx('coin'); burstAt(e.x, e.y, { count: 6, color: '#ffcf3f', speed: 50, life: 0.35 }); }
        else if (e.type === 'spin') {
          burstAt(e.x, e.y, { count: 14, color: '#ff9f43', speed: 70, life: 0.5 });
          if (e.id === 0) { sfx('spin'); vibrate(60); shake.add(6); }
        } else if (e.type === 'boom') burstAt(e.x, e.y, { count: 18, color: '#ff5c7a', speed: 90, life: 0.5 });
        else if (e.type === 'bump' && (e.a === 0 || e.b === 0)) sfx('bump', 0.25);
        else if (e.type === 'lap' && e.id === 0 && e.lap < race.laps) {
          sfx('lap');
          toasts.show(e.lap === race.laps - 1 ? '¡Última vuelta!' : `Vuelta ${e.lap + 1}`, '#ffcf3f', 1.8);
        } else if (e.type === 'finish' && e.id === 0) {
          sfx(e.place <= 3 ? 'win' : 'lose');
          toasts.show(`¡Meta! ${ordinal(e.place)}`, '#4be3c1', 3);
          if (e.place <= 3) {
            for (let i = 0; i < 8; i++) {
              ui.burst(view.width * (i + 0.5) / 8, -10, { count: 14, color: CONFETTI[i % CONFETTI.length], speed: 160, life: 2.2, size: 5, gravity: 260, angle: Math.PI / 2, spread: 1.6, drag: 1 });
            }
          }
        }
      }
      if (race.events.some((e) => e.type === 'useItem' && e.id === 0)) paintItem();
      // Ruleta del objeto: cambia de icono hasta que se puede usar.
      if (me.item && me.itemRoll > 0) {
        wasRolling = true;
        rollTick -= dtLast;
        if (rollTick <= 0) {
          rollTick = 0.08;
          itemBtn.textContent = ICONS[Math.floor(Math.random() * ICONS.length)];
          itemBtn.classList.remove('empty');
          itemBtn.classList.add('rolling');
          sfx('roll', 0.06);
        }
      } else if (wasRolling) {
        wasRolling = false;
        itemBtn.classList.remove('rolling');
        paintItem();
        if (me.item) {
          sfx('powerup');
          toasts.show(`${ITEM_ICON[me.item]} ${ITEM_NAME[me.item]}`, '#f4f1ff', 1.4);
          itemBtn.classList.add('pop');
          setTimeout(() => itemBtn.classList.remove('pop'), 350);
        }
      }
    }

    function showResults() {
      state = 'results';
      engine.set(0);
      const order = standings(race);
      order.forEach((k, i) => { cup.points[k.id] += CUP_POINTS[i]; });
      const me = race.karts[0];
      const place = order.indexOf(me) + 1;
      const pts = raceScore(place, me.coins);
      cup.score += pts;
      const lines = order.map((k, i) => `${MEDAL[i] ?? ordinal(i + 1)} ${k.isPlayer ? 'Tú' : k.name} +${CUP_POINTS[i]}`);
      if (raceIdx < TRACKS.length - 1) {
        showOverlay(root, {
          title: `${ordinal(place)} en ${race.track.name}`,
          text: `${lines.join('\n')}\n+${pts} puntos (${me.coins} 🪙) · Total: ${cup.score}`,
          buttons: [
            { label: 'Siguiente carrera', onClick: () => startRace(raceIdx + 1) },
            { label: 'Volver al menú', onClick: exit },
          ],
        });
        return;
      }
      const ranking = KART_NAMES.map((name, id) => ({ id, name, pts: cup.points[id] })).sort((a, b) => b.pts - a.pts);
      const cupPlace = ranking.findIndex((r) => r.id === 0) + 1;
      const record = saveBest('kart', cup.score);
      sfx(cupPlace === 1 ? 'win' : 'lose');
      showOverlay(root, {
        title: cupPlace === 1 ? '🏆 ¡Copa ganada!' : `Copa: ${ordinal(cupPlace)} puesto`,
        text: ranking.slice(0, 3).map((r, i) => `${MEDAL[i]} ${r.id === 0 ? 'Tú' : r.name} · ${r.pts} pts`).join('\n') +
          `\nPuntos de la copa: ${cup.score}` + (record ? '\n¡Nuevo récord!' : `\nRécord: ${getBest('kart')}`),
        buttons: [
          { label: 'Jugar otra copa', onClick: () => { cup.points.fill(0); cup.score = 0; startRace(0); } },
          { label: 'Volver al menú', onClick: exit },
        ],
      });
    }

    let dtLast = 1 / 60;
    const update = (dt) => {
      dtLast = dt;
      t += dt;
      particles.update(dt);
      ui.update(dt);
      toasts.update(dt);
      shake.update(dt);
      flash = Math.max(0, flash - dt);
      goTimer = Math.max(0, goTimer - dt);
      if (state !== 'racing') return;
      const me = race.karts[0];
      const inputs = {};
      for (const k of race.karts) inputs[k.id] = k.isPlayer && !k.finished ? playerInput() : botInput(race, k);
      stepRace(race, inputs, dt);
      handleEvents();
      renderer.follow(me, dt);
      // Humo y chispas al derrapar, salpicaduras en el barro
      if (race.phase === 'race' && me.speed > 60) {
        const bx = me.x - Math.cos(me.angle) * 10, by = me.y - Math.sin(me.angle) * 10;
        const sx = -Math.sin(me.angle) * 9, sy = Math.cos(me.angle) * 9;
        if (me.drift > 0.1) {
          const col = me.drift >= 1.4 ? '#ff9f43' : me.drift >= 0.7 ? '#5cb8ff' : 'rgba(235,235,245,0.8)';
          for (const side of [-1, 1]) burstAt(bx + sx * side, by + sy * side, { count: 1, color: col, speed: 30, life: 0.3, size: 0.9, gravity: -30 });
        }
        if (me.inMud && Math.random() < 0.5) {
          const mud = race.track.theme.kind === 'neon' ? '#5cb8ff' : race.track.theme.kind === 'desert' ? '#c48a3f' : '#6b4a2b';
          burstAt(bx, by, { count: 2, color: mud, speed: 50, life: 0.4, size: 1.4, gravity: 120, angle: -Math.PI / 2, spread: 2 });
        }
      }
      engine.set(clamp(me.speed / (MAX_SPEED * 1.45), 0, 1), me.boost > 0);
      if (me.finished) {
        finishTimer += dt;
        if (finishTimer > 2.8) showResults();
      }
      const place = standings(race).indexOf(me) + 1;
      hud.set(race.phase === 'countdown' ? race.track.name : `Vuelta ${clamp(me.lapsDone + 1, 1, LAPS)}/${LAPS} · ${ordinal(place)}/6 · 🪙 ${me.coins}`);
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
      const me = race.karts[0];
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
      // Puesto en grande, abajo a la izquierda
      if (race.phase === 'race') {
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
          ? ['Toca a la izquierda o derecha para girar', 'Mantén el giro para derrapar y coger turbo']
          : ['← → para girar · ↓ frenar · Espacio: objeto', 'Mantén el giro para derrapar y coger turbo'];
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

    showOverlay(root, {
      title: '🏎️ Derrape Total',
      text: 'Copa de 3 circuitos contra 5 rivales.\nEl 1.º suma 15 puntos, el 2.º 12, el 3.º 10…\nDerrapa en las curvas para coger turbo.',
      buttons: [
        { label: '¡A correr!', onClick: () => startRace(startTrack) },
        { label: 'Volver al menú', onClick: exit },
      ],
    });

    return () => {
      stop();
      engine.stop();
      input.destroy();
      hud.destroy();
      itemBtn.remove();
      view.destroy();
      if (debug) delete window.__kartRace;
    };
  },
};
