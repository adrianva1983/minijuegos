// Interfaz de la cuenta (entrar con Google, nombre visible) y ventana del ranking.
import * as online from './core/online.js';
import { onScore, allBests } from './core/storage.js';
import { validateName, defaultName } from './core/ranking-logic.js';

let user = null; // { uid, name, googleName } | null
let ready = null; // promesa: primera respuesta de la sesión
const painters = new Set();

const NOT_CONFIGURED = 'El ranking aún no está configurado.';
const OFFLINE = 'Sin conexión. Inténtalo más tarde.';

/** Deja rastro en la consola de los fallos al guardar (sin molestar al jugador). */
const warn = (what) => (e) => console.warn(`[ranking] ${what}:`, e?.code ?? '', e);

/** Arranca la sesión (carga Firebase). Resuelve cuando se sabe si hay usuario. */
function start() {
  ready ??= new Promise((resolve) => {
    online
      .watchUser((u) => {
        user = u;
        repaint();
        if (u && !u.name) askName(u.googleName, true);
        if (u?.name) online.syncLocalBests(allBests()).catch(warn('sync'));
        resolve();
      })
      .catch(() => {
        ready = null; // sin red: se reintentará
        resolve();
      });
  });
  return ready;
}

function repaint() {
  for (const paint of painters) {
    if (!paint.el.isConnected) painters.delete(paint);
    else paint();
  }
}

// Cada partida terminada pasa por saveBest; si hay sesión, se sube si mejora.
onScore((gameId, score) => {
  if (user?.name) online.submitScore(gameId, score).catch(warn('submit'));
});

/** Al abrir la app: si ya hubo sesión en este dispositivo, se recupera sola. */
export function initAccount() {
  if (!online.isConfigured()) return;
  if (online.hadSession()) start();
  // Sin sesión: se precarga Firebase en reposo para que «Entrar» abra la ventana de Google al instante.
  else setTimeout(() => online.preload(), 1500);
}

/** Ventana modal sobre cualquier pantalla. Devuelve close(). */
function modal({ title, body, buttons = [] }) {
  const el = document.createElement('div');
  el.className = 'overlay modal';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  const card = document.createElement('div');
  card.className = 'overlay-card';
  const h = document.createElement('h2');
  h.textContent = title;
  card.appendChild(h);
  if (typeof body === 'string') {
    const p = document.createElement('p');
    p.textContent = body;
    card.appendChild(p);
  } else if (body) card.appendChild(body);
  const row = document.createElement('div');
  row.className = 'overlay-buttons';
  for (const [i, b] of buttons.entries()) {
    const btn = document.createElement('button');
    btn.className = i === 0 ? 'btn btn-primary' : 'btn';
    btn.textContent = b.label;
    btn.addEventListener('click', () => (b.onClick ? b.onClick(close) : close()));
    row.appendChild(btn);
  }
  card.appendChild(row);
  el.appendChild(card);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function close() {
    el.remove();
    document.removeEventListener('keydown', onKey);
  }
  el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(el);
  (card.querySelector('input') ?? row.querySelector('button'))?.focus();
  return close;
}

const notice = (text, title = 'Ranking') => modal({ title, body: text, buttons: [{ label: 'Vale' }] });

function askName(googleName, first) {
  const form = document.createElement('form');
  form.className = 'name-form';
  form.innerHTML = `
    <p>${first ? 'Es el nombre que verán los demás en el ranking.' : 'Escribe tu nuevo nombre.'}</p>
    <input class="name-input" maxlength="40" autocomplete="nickname" aria-label="Nombre visible">
    <p class="form-error" role="alert"></p>`;
  const input = form.querySelector('input');
  const error = form.querySelector('.form-error');
  input.value = user?.name || defaultName(googleName);
  const save = async (close) => {
    const v = validateName(input.value);
    if (!v.ok) {
      error.textContent = v.error;
      return;
    }
    error.textContent = 'Guardando…';
    try {
      await online.saveName(v.name);
      user = online.currentUser();
      repaint();
      close();
      online.syncLocalBests(allBests()).catch(warn('sync'));
    } catch (e) {
      warn('saveName')(e);
      error.textContent = e?.code === 'permission-denied' ? 'No se ha podido guardar ese nombre. Prueba con otro.' : OFFLINE;
    }
  };
  const close = modal({
    title: first ? '¿Cómo te llamas?' : 'Cambiar nombre',
    body: form,
    buttons: [{ label: 'Guardar', onClick: (c) => { save(c); } }, { label: 'Cancelar' }],
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); save(close); });
  input.select();
}

async function signIn() {
  try {
    start(); // escucha la sesión; no se espera para no perder el toque del usuario
    await online.signIn();
  } catch (e) {
    if (e.code === 'popup-closed') return;
    if (e.code === 'popup-blocked') notice('El navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes e inténtalo otra vez.', 'Entrar');
    else if (e.code === 'not-configured') notice(NOT_CONFIGURED, 'Entrar');
    else if (e.code === 'offline') notice(OFFLINE, 'Entrar');
    else notice('No se ha podido entrar. Inténtalo otra vez.', 'Entrar');
  }
}

function accountMenu() {
  modal({
    title: user.name ?? 'Tu cuenta',
    body: 'Tus récords se suben solos al ranking cuando los superas.',
    buttons: [
      { label: user.name ? 'Cambiar nombre' : 'Elegir nombre', onClick: (c) => { c(); askName(user.googleName, !user.name); } },
      { label: 'Salir', onClick: (c) => { c(); online.signOut().then(() => { user = null; repaint(); }); } },
      { label: 'Cerrar' },
    ],
  });
}

/** Botón de la cabecera: «Entrar» o el nombre del jugador. */
export function accountButton() {
  const btn = document.createElement('button');
  btn.className = 'pill-btn account-btn';
  const paint = () => {
    btn.textContent = user ? `👤 ${user.name ?? 'Elige nombre'}` : 'Entrar';
    btn.setAttribute('aria-label', user ? `Cuenta de ${user.name ?? 'jugador sin nombre'}` : 'Entrar con Google');
  };
  paint.el = btn;
  painters.add(paint);
  paint();
  btn.addEventListener('click', () => {
    if (!online.isConfigured()) notice(NOT_CONFIGURED, 'Entrar');
    else if (user) accountMenu();
    else signIn();
  });
  return btn;
}

/** Abre la tabla de los 10 mejores de un juego. */
export async function openRanking(game) {
  const body = document.createElement('div');
  body.className = 'ranking';
  body.innerHTML = '<p class="rank-status">Cargando…</p>';
  modal({ title: `${game.emoji} ${game.title}`, body, buttons: [{ label: 'Cerrar' }] });
  const status = (text) => { body.innerHTML = '<p class="rank-status"></p>'; body.firstChild.textContent = text; };
  if (!online.isConfigured()) return status(NOT_CONFIGURED);
  try {
    await start();
    const [top, mine] = await Promise.all([online.topScores(game.id, 10), online.myRank(game.id).catch(() => null)]);
    if (!top.length) return status('Nadie ha jugado todavía. ¡Sé el primero!');
    const list = document.createElement('ol');
    list.className = 'rank-list';
    top.forEach((r, i) => {
      const li = document.createElement('li');
      li.className = 'rank-row' + (r.uid === user?.uid ? ' me' : '');
      const medal = ['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`;
      li.innerHTML = '<span class="rank-pos"></span><span class="rank-name"></span><span class="rank-score"></span>';
      li.querySelector('.rank-pos').textContent = medal;
      li.querySelector('.rank-name').textContent = r.name;
      li.querySelector('.rank-score').textContent = r.score.toLocaleString('es-ES');
      list.appendChild(li);
    });
    body.replaceChildren(list);
    const p = document.createElement('p');
    p.className = 'rank-foot';
    if (mine && !top.some((r) => r.uid === user?.uid)) p.textContent = `Tu puesto: ${mine.rank} (${mine.score.toLocaleString('es-ES')} puntos)`;
    else if (!user) p.textContent = 'Entra con Google para aparecer en el ranking.';
    else if (!mine) p.textContent = 'Juega una partida para aparecer aquí.';
    if (p.textContent) body.appendChild(p);
  } catch (e) {
    warn('ranking')(e);
    status(OFFLINE);
  }
}
