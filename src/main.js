import { games } from './games/registry.js';
import { getBest } from './core/storage.js';

const app = document.getElementById('app');
let current = null; // { destroy }

function renderMenu() {
  app.replaceChildren();
  const menu = document.createElement('main');
  menu.className = 'menu';
  menu.innerHTML = `
    <header class="menu-header">
      <h1>Mini<span>Juegos</span></h1>
      <p>Elige un juego y bate tu récord.</p>
    </header>
    <div class="game-grid"></div>`;
  const grid = menu.querySelector('.game-grid');
  for (const g of games) {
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
    grid.appendChild(card);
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
  const back = document.createElement('button');
  back.className = 'back-btn';
  back.textContent = '← Menú';
  back.addEventListener('click', () => history.back());
  screen.appendChild(back);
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
history.replaceState(null, '', location.pathname);
renderMenu();
if (initial && games.some((g) => g.id === initial)) openGame(initial, true);

// Permite instalar la app y jugar sin conexión.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
