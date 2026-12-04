import { createRace, stepRace, standings, raceScore, CUP_POINTS, MAX_SPEED, LAPS, KART_NAMES } from './logic.js';
import { botInput } from './bots.js';
import { createRenderer } from './render.js';
import { TRACKS } from './tracks.js';
import { createCanvas } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { createParticles, createToasts } from '../../core/fx.js';
import { sfx, vibrate, createEngine } from '../../core/audio.js';
import { clamp } from '../../core/math.js';

const ITEM_ICON = { turbo: '⚡', oil: '🛢️', rocket: '🚀' };
const ITEM_NAME = { turbo: 'Turbo', oil: 'Mancha de aceite', rocket: 'Cohete' };
const ordinal = (n) => `${n}.º`;
const MEDAL = ['🥇', '🥈', '🥉'];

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
    let t = 0, finishTimer = 0, steerKey = 0, useQueued = false, flash = 0;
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
      finishTimer = 0;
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
        else if (e.type === 'go') { sfx('go'); toasts.show('¡YA!', '#4be3c1', 1.2); }
        else if (e.type === 'item' && e.id === 0) { sfx('item'); toasts.show(`${ITEM_ICON[e.item]} ${ITEM_NAME[e.item]}`, '#f4f1ff', 1.6); }
        else if (e.type === 'item') burstAt(e.x, e.y, { count: 8, color: '#b18cff', speed: 40, life: 0.4 });
        else if (e.type === 'useItem' && e.item === 'rocket') sfx('rocket');
        else if (e.type === 'useItem' && e.id === 0 && e.item === 'turbo') sfx('miniTurbo');
        else if (e.type === 'miniTurbo' && e.id === 0) { sfx('miniTurbo'); flash = 0.15; }
        else if (e.type === 'coin' && e.id === 0) { sfx('coin'); burstAt(e.x, e.y, { count: 6, color: '#ffcf3f', speed: 50, life: 0.35 }); }
        else if (e.type === 'spin') {
          burstAt(e.x, e.y, { count: 14, color: '#ff9f43', speed: 70, life: 0.5 });
          if (e.id === 0) { sfx('spin'); vibrate(60); }
        } else if (e.type === 'boom') burstAt(e.x, e.y, { count: 18, color: '#ff5c7a', speed: 90, life: 0.5 });
        else if (e.type === 'bump' && (e.a === 0 || e.b === 0)) sfx('bump', 0.25);
        else if (e.type === 'lap' && e.id === 0 && e.lap < race.laps) {
          sfx('lap');
          toasts.show(e.lap === race.laps - 1 ? '¡Última vuelta!' : `Vuelta ${e.lap + 1}`, '#ffcf3f', 1.8);
        } else if (e.type === 'finish' && e.id === 0) {
          sfx(e.place <= 3 ? 'win' : 'lose');
          toasts.show(`¡Meta! ${ordinal(e.place)}`, '#4be3c1', 3);
        }
      }
      if (race.events.some((e) => (e.type === 'item' || e.type === 'useItem') && e.id === 0)) paintItem();
      void me;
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
      toasts.update(dt);
      flash = Math.max(0, flash - dt);
      if (state !== 'racing') return;
      const me = race.karts[0];
      const inputs = {};
      for (const k of race.karts) inputs[k.id] = k.isPlayer && !k.finished ? playerInput() : botInput(race, k);
      stepRace(race, inputs, dt);
      handleEvents();
      renderer.follow(me, dt);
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
      renderer.draw(ctx, w, h, race, t, particles);
      if (flash > 0) {
        ctx.fillStyle = `rgba(92,184,255,${flash * 2})`;
        ctx.fillRect(0, 0, w, h);
      }
      const mm = Math.min(150, Math.min(w, h) * 0.3);
      drawMinimap(ctx, race, w - mm - 14, 64, mm);
      if (race.phase === 'countdown') {
        const n = Math.ceil(race.countdown);
        ctx.save();
        ctx.font = `800 ${Math.round(Math.min(w, h) * 0.22)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 8;
        ctx.strokeStyle = 'rgba(20,18,43,0.8)';
        ctx.strokeText(String(n), w / 2, h * 0.3);
        ctx.fillStyle = '#ffcf3f';
        ctx.fillText(String(n), w / 2, h * 0.3);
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
      toasts.draw(ctx, w / 2, h * 0.22, Math.round(clamp(w / 22, 16, 28)));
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
