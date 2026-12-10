// Ventanas de la carrera online: entrar (crear o unirse a una sala) y la sala de espera.
import { KART_COLORS } from './logic.js';
import { TRACKS } from './tracks.js';
import { normalizeCode, MAX_PLAYERS } from './net.js';
import { validateName } from '../../core/ranking-logic.js';

function card(root, title) {
  const el = document.createElement('div');
  el.className = 'overlay';
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  const box = document.createElement('div');
  box.className = 'overlay-card';
  const h = document.createElement('h2');
  h.textContent = title;
  box.appendChild(h);
  el.appendChild(box);
  root.appendChild(el);
  return { el, box, h, close: () => el.remove() };
}

function button(label, primary, onClick) {
  const b = document.createElement('button');
  b.className = primary ? 'btn btn-primary' : 'btn';
  b.textContent = label;
  b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
  return b;
}

function para(text, cls) {
  const p = document.createElement('p');
  if (cls) p.className = cls;
  p.textContent = text;
  return p;
}

const ERRORS = {
  'bad-code': 'El código tiene 4 letras.',
  'no-room': 'No existe ninguna sala con ese código.',
  update: 'Actualiza la app para jugar en esta sala.',
  'old-room': 'Esta sala es de una versión anterior del juego. Pide a quien la creó que actualice la app.',
  full: 'La sala está llena (6 pilotos).',
  busy: 'No se ha podido crear la sala. Prueba otra vez.',
  'not-configured': 'El juego online no está configurado.',
};
export const errorText = (e) => ERRORS[e?.code] ?? 'Sin conexión. Inténtalo más tarde.';

/**
 * Crear o unirse a una sala. onCreate(nombre) y onJoin(código, nombre) devuelven promesas;
 * si fallan, se enseña el error y se puede reintentar.
 */
export function showOnlineMenu(root, { name, code = '', onCreate, onJoin, onBack }) {
  const c = card(root, '🌐 Carrera online');
  c.box.appendChild(para('Corre contra tus amigos: uno crea la sala y los demás entran con el código.'));
  const nameIn = document.createElement('input');
  nameIn.className = 'name-input';
  nameIn.maxLength = 20;
  nameIn.autocomplete = 'nickname';
  nameIn.placeholder = 'Tu nombre';
  nameIn.setAttribute('aria-label', 'Tu nombre');
  nameIn.value = name;
  const codeIn = document.createElement('input');
  codeIn.className = 'name-input code-input';
  codeIn.maxLength = 4;
  codeIn.autocomplete = 'off';
  codeIn.placeholder = 'CÓDIGO';
  codeIn.setAttribute('aria-label', 'Código de la sala');
  codeIn.value = code;
  codeIn.addEventListener('input', () => { codeIn.value = normalizeCode(codeIn.value); });
  const err = para('', 'form-error');
  err.setAttribute('role', 'alert');
  const row = document.createElement('div');
  row.className = 'overlay-buttons';
  let busy = false;
  const run = async (fn) => {
    if (busy) return;
    const v = validateName(nameIn.value);
    if (!v.ok) {
      err.textContent = v.error;
      nameIn.focus();
      return;
    }
    busy = true;
    err.textContent = 'Conectando…';
    try {
      await fn(v.name);
    } catch (e) {
      err.textContent = errorText(e);
    } finally {
      busy = false;
    }
  };
  const create = button('Crear sala', !code, () => run((n) => onCreate(n)));
  const join = button('Unirme', !!code, () => run((n) => onJoin(normalizeCode(codeIn.value), n)));
  const joinRow = document.createElement('div');
  joinRow.className = 'join-row';
  joinRow.append(codeIn, join);
  codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') join.click(); });
  row.append(create, joinRow, button('Volver', false, onBack));
  c.box.append(nameIn, row, err);
  (code ? join : nameIn).focus();
  return c.close;
}

/**
 * Sala de espera. Se actualiza con update(players, meta).
 * El anfitrión elige circuito y empieza; los demás esperan.
 */
export function showLobby(root, { room, track, tracks = TRACKS, game = 'kart', title = 'Derrape Total', onTrack, difficulties, difficulty, onDifficulty, onStart, onLeave }) {
  const c = card(root, `Sala ${room.code}`);
  c.h.classList.add('lobby-title');
  const share = para('Pasa el código a tus amigos: entran en 🌐 Carrera online → Unirme.');
  const list = document.createElement('ul');
  list.className = 'lobby-list';
  const info = para('');
  const row = document.createElement('div');
  row.className = 'overlay-buttons';
  const link = `${location.origin}${location.pathname}?sala=${room.code}#${game}`;
  const copy = button('🔗 Compartir enlace', false, async () => {
    try {
      if (navigator.share) await navigator.share({ title, text: `¡Echamos una carrera! Sala ${room.code}`, url: link });
      else {
        await navigator.clipboard.writeText(link);
        copy.textContent = '✓ Enlace copiado';
      }
    } catch { /* cancelado */ }
  });
  let trackIdx = track;
  const trackBtn = button('', false, () => {
    trackIdx = (trackIdx + 1) % tracks.length;
    paintTrack();
    onTrack?.(trackIdx);
  });
  // Sin 3D, quien entra en una sala del juego 3D puede no tener el circuito elegido en su lista (Copa Cometa).
  const paintTrack = () => { trackBtn.textContent = `Circuito: ${tracks[trackIdx]?.name ?? '—'} ▸`; };
  paintTrack();
  // Dificultad de los pilotos de la máquina: la elige el anfitrión.
  const diffIds = Object.keys(difficulties ?? {});
  let diffSel = difficulties?.[difficulty] ? difficulty : diffIds[0];
  const diffLabel = (id) => (difficulties?.[id] ? `${difficulties[id].emoji} ${difficulties[id].name}` : '');
  const diffBtn = button('', false, () => {
    diffSel = diffIds[(diffIds.indexOf(diffSel) + 1) % diffIds.length];
    paintDiff();
    onDifficulty?.(diffSel);
  });
  const paintDiff = () => { diffBtn.textContent = `Máquina: ${diffLabel(diffSel)} ▸`; };
  paintDiff();
  const start = button('¡Empezar carrera!', true, () => {
    start.disabled = true;
    onStart(trackIdx);
  });
  if (room.isHost) row.append(start, trackBtn);
  if (room.isHost && diffIds.length) row.append(diffBtn);
  row.append(copy, button('Salir de la sala', !room.isHost, onLeave));
  c.box.append(share, list, info, row);
  (room.isHost ? start : row.querySelector('.btn-primary'))?.focus({ preventScroll: true });

  return {
    close: c.close,
    update(players, meta) {
      const bySlot = new Map(Object.values(players ?? {}).map((p) => [Number(p.slot), p.name]));
      list.textContent = '';
      for (let n = 0; n < MAX_PLAYERS; n++) {
        const li = document.createElement('li');
        const dot = document.createElement('span');
        dot.className = 'lobby-dot';
        dot.style.background = KART_COLORS[n];
        li.appendChild(dot);
        const name = bySlot.get(n);
        li.append(name ? `${name}${n === 0 ? ' 👑' : ''}${n === room.slot ? ' (tú)' : ''}` : 'Piloto de la máquina');
        if (!name) li.className = 'bot';
        list.appendChild(li);
      }
      if (room.isHost) {
        start.disabled = false;
        info.textContent = bySlot.size < 2 ? 'Esperando a que entre alguien… (puedes empezar ya contra la máquina)' : `${bySlot.size} pilotos listos.`;
      } else {
        const d = meta?.diff && difficulties?.[meta.diff] ? ` (máquina en ${diffLabel(meta.diff)})` : '';
        info.textContent = meta?.state === 'racing' ? `Hay una carrera en marcha${d}: entrarás en la siguiente.` : `Esperando a que el anfitrión empiece…${d}`;
      }
    },
  };
}

/** Elegir copa y dificultad antes de correr. onStart(copa, dificultad). */
export function showCupMenu(root, { cups, tracks, difficulties, cup, difficulty, onStart, onBack }) {
  const c = card(root, '🏁 Elige copa');
  let cupSel = cup, diffSel = difficulty;
  const cupRow = document.createElement('div');
  cupRow.className = 'choice-col';
  const cupBtns = cups.map((cp, i) => {
    const b = document.createElement('button');
    b.className = 'choice cup-choice';
    b.innerHTML = '<strong></strong><small></small>';
    b.querySelector('strong').textContent = `${cp.emoji} ${cp.name}`;
    b.querySelector('small').textContent = cp.tracks.map((t) => tracks[t].name).join(' · ');
    b.addEventListener('click', (e) => { e.stopPropagation(); cupSel = i; paint(); });
    cupRow.appendChild(b);
    return b;
  });
  const diffLabel = para('Dificultad');
  diffLabel.className = 'choice-label';
  const diffRow = document.createElement('div');
  diffRow.className = 'choice-row';
  const ids = Object.keys(difficulties);
  const diffBtns = ids.map((id) => {
    const b = document.createElement('button');
    b.className = 'choice';
    b.textContent = `${difficulties[id].emoji} ${difficulties[id].name}`;
    b.addEventListener('click', (e) => { e.stopPropagation(); diffSel = id; paint(); });
    diffRow.appendChild(b);
    return b;
  });
  const hint = para('', 'choice-hint');
  const paint = () => {
    cupBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === cupSel)));
    diffBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(ids[i] === diffSel)));
    const mul = difficulties[diffSel].scoreMul;
    hint.textContent = mul === 1 ? 'Puntos normales para el ranking.' : `Puntos de la copa ×${String(mul).replace('.', ',')} en el ranking.`;
  };
  paint();
  const row = document.createElement('div');
  row.className = 'overlay-buttons';
  const go = button('¡A correr!', true, () => { c.close(); onStart(cupSel, diffSel); });
  row.append(go, button('Volver', false, () => { c.close(); onBack(); }));
  c.box.append(cupRow, diffLabel, diffRow, hint, row);
  go.focus({ preventScroll: true });
  return c.close;
}

/** Contrarreloj: elegir circuito. records[i] = mejor tiempo (texto) o null. onStart(circuito). */
export function showTrackMenu(root, { tracks, records, worlds = [], selected = 0, onStart, onBack }) {
  const c = card(root, '⏱ Contrarreloj');
  c.box.appendChild(para('Corre solo contra tu fantasma: tu mejor carrera en cada circuito.', 'choice-hint'));
  let sel = selected;
  const grid = document.createElement('div');
  grid.className = 'choice-grid';
  const btns = tracks.map((tr, i) => {
    const b = document.createElement('button');
    b.className = 'choice cup-choice';
    b.innerHTML = '<strong></strong><small></small><small class="world"></small>';
    b.querySelector('strong').textContent = tr.name;
    b.querySelector('small').textContent = records[i] ? `👻 ${records[i]}` : 'Sin tiempo';
    const w = b.querySelector('.world');
    if (worlds[i]) w.textContent = `🌍 ${worlds[i]}`; else w.remove();
    b.addEventListener('click', (e) => { e.stopPropagation(); sel = i; paint(); });
    // Doble toque o doble clic: empezar ya
    b.addEventListener('dblclick', (e) => { e.stopPropagation(); c.close(); onStart(i); });
    grid.appendChild(b);
    return b;
  });
  const paint = () => btns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === sel)));
  paint();
  const row = document.createElement('div');
  row.className = 'overlay-buttons';
  const go = button('¡A correr!', true, () => { c.close(); onStart(sel); });
  row.append(go, button('Volver', false, () => { c.close(); onBack(); }));
  c.box.append(grid, row);
  go.focus({ preventScroll: true });
  return c.close;
}

/** Barra de 4 puntos para comparar karts: «●●●○». v: 0..1 */
const dots = (v) => '●'.repeat(Math.max(1, Math.round(v * 4))).padEnd(4, '○');

/**
 * Garaje: color, tipo de kart y estela. Los karts y las estelas con precio se compran con las monedas (bank):
 * un toque en uno bloqueado lo compra (si llegan las monedas) y lo deja elegido.
 * onBuy(tipo 'type' | 'trail', id) → { bank, owned } o null si no se pudo. onDone(look, tipo, estela) al cerrar con «Listo».
 */
export function showGarage(root, { colors, colorNames, types, trails, look, kartType, trail, bank, owned, onBuy, onDone }) {
  const c = card(root, '🔧 Garaje');
  let lookSel = look, typeSel = kartType, trailSel = trail;
  const coins = para('', 'choice-hint');
  c.box.appendChild(coins);
  const colorLabel = para('Color');
  colorLabel.className = 'choice-label';
  const colorRow = document.createElement('div');
  colorRow.className = 'swatch-row';
  const swatches = colors.map((col, i) => {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.style.background = col;
    b.setAttribute('aria-label', colorNames[i]);
    b.title = colorNames[i];
    b.addEventListener('click', (e) => { e.stopPropagation(); lookSel = i; paint(); });
    colorRow.appendChild(b);
    return b;
  });
  const typeLabel = para('Kart');
  typeLabel.className = 'choice-label';
  const typeCol = document.createElement('div');
  typeCol.className = 'choice-col';
  const ids = Object.keys(types);
  // Escala de las barras: del peor al mejor de cada característica.
  const range = (key) => {
    const v = ids.map((id) => types[id][key]);
    return [Math.min(...v), Math.max(...v)];
  };
  const bar = (key, v) => {
    const [lo, hi] = range(key);
    return dots(hi === lo ? 0.75 : 0.25 + 0.75 * ((v - lo) / (hi - lo)));
  };
  // Un toque en algo que no tienes lo compra; si no llegan las monedas, no hace nada.
  const pick = (kind, id, set) => {
    const have = (kind === 'type' ? owned.types : owned.trails).includes(id);
    if (!have) {
      const r = onBuy(kind, id);
      if (!r) return;
      bank = r.bank;
      owned = r.owned;
    }
    set(id);
    paint();
  };
  const priceTag = (item, have) => (have ? '' : ` · ${item.price <= bank ? '🛒' : '🔒'} ${item.price} 🪙`);
  const typeBtns = ids.map((id) => {
    const tp = types[id];
    const b = document.createElement('button');
    b.className = 'choice cup-choice';
    b.innerHTML = '<strong></strong><small></small>';
    b.querySelector('small').textContent = `Punta ${bar('top', tp.top)} · Aceleración ${bar('accel', tp.accel)} · Giro ${bar('turn', tp.turn)}`;
    b.addEventListener('click', (e) => { e.stopPropagation(); pick('type', id, (v) => { typeSel = v; }); });
    typeCol.appendChild(b);
    return b;
  });
  const trailLabel = para('Estela (solo la ves tú)');
  trailLabel.className = 'choice-label';
  const trailGrid = document.createElement('div');
  trailGrid.className = 'choice-grid';
  const trailIds = Object.keys(trails);
  const trailBtns = trailIds.map((id) => {
    const b = document.createElement('button');
    b.className = 'choice cup-choice';
    b.innerHTML = '<strong></strong>';
    b.addEventListener('click', (e) => { e.stopPropagation(); pick('trail', id, (v) => { trailSel = v; }); });
    trailGrid.appendChild(b);
    return b;
  });
  function paint() {
    coins.textContent = `Tienes ${bank} 🪙. Toca un artículo con precio para comprarlo.`;
    swatches.forEach((b, i) => b.setAttribute('aria-pressed', String(i === lookSel)));
    typeBtns.forEach((b, i) => {
      const tp = types[ids[i]], have = owned.types.includes(ids[i]);
      b.querySelector('strong').textContent = `${tp.emoji} ${tp.name}${priceTag(tp, have)}`;
      b.disabled = !have && tp.price > bank;
      b.setAttribute('aria-pressed', String(ids[i] === typeSel));
    });
    trailBtns.forEach((b, i) => {
      const tr = trails[trailIds[i]], have = owned.trails.includes(trailIds[i]);
      b.querySelector('strong').textContent = `${tr.emoji} ${tr.name}${priceTag(tr, have)}`;
      b.disabled = !have && tr.price > bank;
      b.setAttribute('aria-pressed', String(trailIds[i] === trailSel));
    });
  }
  paint();
  const row = document.createElement('div');
  row.className = 'overlay-buttons';
  const done = button('Listo', true, () => { c.close(); onDone(lookSel, typeSel, trailSel); });
  row.append(done);
  c.box.append(colorLabel, colorRow, typeLabel, typeCol, trailLabel, trailGrid, row);
  done.focus({ preventScroll: true });
  return c.close;
}
