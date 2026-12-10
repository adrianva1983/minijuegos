/** Shows a centered card over the game. Returns close(). */
export function showOverlay(root, { title, text = '', buttons = [] }) {
  const el = document.createElement('div');
  el.className = 'overlay';
  const card = document.createElement('div');
  card.className = 'overlay-card';
  const h = document.createElement('h2');
  h.textContent = title;
  card.appendChild(h);
  if (text) {
    for (const line of String(text).split('\n')) {
      const p = document.createElement('p');
      p.textContent = line;
      if (/^[★☆]+$/.test(line)) p.className = 'stars';
      card.appendChild(p);
    }
  }
  const row = document.createElement('div');
  row.className = 'overlay-buttons';
  const close = () => el.remove();
  buttons.forEach((b, i) => {
    const btn = document.createElement('button');
    btn.className = i === 0 ? 'btn btn-primary' : 'btn';
    btn.textContent = b.label;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      close();
      b.onClick?.();
    });
    row.appendChild(btn);
  });
  card.appendChild(row);
  el.appendChild(card);
  // Keep taps on the overlay from reaching the game below.
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  root.appendChild(el);
  card.querySelector('.btn-primary')?.focus({ preventScroll: true });
  return close;
}

/** Small text bar at the top of the game screen. */
export function createHud(root) {
  const el = document.createElement('div');
  el.className = 'hud';
  root.appendChild(el);
  let last = '';
  return {
    set(text) {
      if (text !== last) {
        el.textContent = text;
        last = text;
      }
    },
    destroy() { el.remove(); },
  };
}
