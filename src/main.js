import { games } from './games/registry.js';
import { getBest } from './core/storage.js';
import { isMuted, setMuted, onMuteChange } from './core/audio.js';
import { accountButton, openRanking, initAccount } from './account.js';

let offMute = null;
/** Round button that toggles sound and vibration. */
function soundButton() {
  const btn = document.createElement('button');
  btn.className = 'pill-btn sound-btn';
  const paint = (muted) => {
    btn.textContent = muted ? '🔇' : '🔊';
    btn.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar');
    btn.title = btn.getAttribute('aria-label');
  };
  paint(isMuted());
  btn.addEventListener('click', () => setMuted(!isMuted()));
  offMute?.();
  offMute = onMuteChange(paint);
  return btn;
}

const app = document.getElementById('app');
let current = null; // { destroy }

function renderMenu() {
  app.replaceChildren();
  const menu = document.createElement('main');
  menu.className = 'menu';
  menu.innerHTML = `
    <header class="menu-header">
      <div class="menu-title">
        <h1>Mini<span>Juegos</span></h1>
        <p>Elige un juego y bate tu récord.</p>
      </div>
    </header>
    <div class="game-grid"></div>`;
  const actions = document.createElement('div');
  actions.className = 'header-actions';
  actions.append(accountButton(), soundButton());
  menu.querySelector('.menu-header').appendChild(actions);
  const grid = menu.querySelector('.game-grid');
  for (const g of games) {
    const tile = document.createElement('div');
    tile.className = 'game-tile';
    const card = document.createElement('button');
    card.className = 'game-card';
    const best = getBest(g.id);
    card.innerHTML = `
      <span class="emoji" aria-hidden="true"></span>
      <h2></h2>
      <p></p>
      <span class="best"></span>`;
    card.querySelector('.emoji').textContent = g.emoji;
    card.querySelector('h2').textContent = g.title;
    card.querySelector('p').textContent = g.description;
    card.querySelector('.best').textContent = best ? `Récord: ${best}` : 'Sin récord todavía';
    card.addEventListener('click', () => openGame(g.id, true));
    const rank = document.createElement('button');
    rank.className = 'pill-btn rank-btn';
    rank.textContent = '🏆 Ranking';
    rank.setAttribute('aria-label', `Ranking de ${g.title}`);
    rank.addEventListener('click', () => openRanking(g));
    tile.append(card, rank);
    grid.appendChild(tile);
  }
  app.appendChild(menu);
}

function closeGame() {
  if (current) {
    current.destroy();
    current = null;
  }
}

function openGame(id, push) {
  const game = games.find((g) => g.id === id);
  if (!game) return renderMenu();
  closeGame();
  if (push) history.pushState({ game: id }, '', '#' + id);
  app.replaceChildren();
  const screen = document.createElement('section');
  screen.className = 'game-screen';
  const bar = document.createElement('div');
  bar.className = 'topbar';
  const back = document.createElement('button');
  back.className = 'pill-btn back-btn';
  back.textContent = '← Menú';
  back.addEventListener('click', () => history.back());
  bar.append(back, soundButton());
  screen.appendChild(bar);
  app.appendChild(screen);
  const destroy = game.start(screen, { exit: () => history.back() });
  current = { destroy };
}

window.addEventListener('popstate', (e) => {
  const id = e.state?.game;
  if (id) openGame(id, false);
  else {
    closeGame();
    renderMenu();
  }
});

// Start at the menu; a deep link (#id) opens the game with the menu behind it.
const initial = location.hash.slice(1);
history.replaceState(null, '', location.pathname + location.search);
renderMenu();
initAccount();
if (initial && games.some((g) => g.id === initial)) openGame(initial, true);

// Permite instalar la app y jugar sin conexión.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
