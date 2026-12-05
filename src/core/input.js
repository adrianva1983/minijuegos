const PRESS_KEYS = new Set(['Space', 'ArrowUp', 'KeyW', 'Enter']);

/**
 * Unified mouse/touch/keyboard input for a game surface.
 * pointer: last pointer position in CSS px relative to target, and whether any pointer is down.
 * activePointers: how many pointers are down (two fingers = alt action on mobile).
 */
export function createInput(target) {
  const coarse = globalThis.matchMedia?.('(pointer: coarse)').matches;
  const pointer = { x: 0, y: 0, down: false, moved: false, type: coarse ? 'touch' : 'mouse' };
  const active = new Map();
  const keys = new Set();
  const pressCbs = [];

  const pos = (e) => {
    const r = target.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
    pointer.moved = true;
    pointer.type = e.pointerType || 'mouse';
  };

  const emitPress = (e) => {
    for (const cb of pressCbs) cb(e);
  };

  const onDown = (e) => {
    if (e.target.closest?.('button')) return;
    e.preventDefault();
    try {
      target.setPointerCapture?.(e.pointerId);
    } catch {
      /* puntero ya liberado: no pasa nada */
    }
    active.set(e.pointerId, e.button);
    // Solo el primer dedo mueve el puntero; los demás son acciones extra (turbo).
    if (active.size === 1) pos(e);
    pointer.down = true;
    emitPress({ type: 'pointer', x: pointer.x, y: pointer.y, button: e.button });
  };
  const onMove = (e) => {
    // Un dedo que empezó en un botón (no está en active) no mueve el puntero.
    if (!active.has(e.pointerId) && (active.size > 0 || e.pointerType !== 'mouse')) return;
    // With several fingers, the first one steers.
    if (active.size > 1 && e.pointerId !== active.keys().next().value) return;
    pos(e);
  };
  const onUp = (e) => {
    active.delete(e.pointerId);
    pointer.down = active.size > 0;
  };
  const onKeyDown = (e) => {
    // Let focused buttons and text fields (overlays) handle their own keys.
    if (e.target instanceof Element && e.target.closest('button, input, textarea')) return;
    if (keys.has(e.code)) return; // ignore auto-repeat
    keys.add(e.code);
    if (PRESS_KEYS.has(e.code)) {
      e.preventDefault();
      emitPress({ type: 'key', code: e.code });
    }
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  };
  const onKeyUp = (e) => keys.delete(e.code);
  const onBlur = () => {
    keys.clear();
    active.clear();
    pointer.down = false;
  };
  const noMenu = (e) => e.preventDefault();

  target.addEventListener('pointerdown', onDown);
  target.addEventListener('pointermove', onMove);
  target.addEventListener('pointerup', onUp);
  target.addEventListener('pointercancel', onUp);
  target.addEventListener('contextmenu', noMenu);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    pointer,
    get activePointers() { return active.size; },
    /** true when the right mouse button or 2+ fingers are down */
    get altDown() {
      if (active.size >= 2) return true;
      for (const b of active.values()) if (b === 2) return true;
      return false;
    },
    isKey: (code) => keys.has(code),
    onPress(cb) { pressCbs.push(cb); },
    destroy() {
      target.removeEventListener('pointerdown', onDown);
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      target.removeEventListener('contextmenu', noMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
