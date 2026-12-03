/**
 * Creates a canvas that fills `root`, sharp on high-DPI screens.
 * `ctx` is pre-scaled so drawing uses CSS pixels (width/height).
 */
export function createCanvas(root) {
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  root.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let width = 0, height = 0;
  const listeners = [];

  const resize = () => {
    const rect = root.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const cb of listeners) cb(width, height);
  };

  const ro = new ResizeObserver(resize);
  ro.observe(root);
  resize();

  return {
    canvas,
    ctx,
    get width() { return width; },
    get height() { return height; },
    onResize(cb) { listeners.push(cb); },
    destroy() {
      ro.disconnect();
      canvas.remove();
    },
  };
}

/**
 * Computes a transform to fit a logical world (w×h) into the screen, centered.
 * Returns { scale, ox, oy } — screen = world * scale + offset.
 */
export function fitWorld(screenW, screenH, worldW, worldH) {
  const scale = Math.min(screenW / worldW, screenH / worldH);
  return { scale, ox: (screenW - worldW * scale) / 2, oy: (screenH - worldH * scale) / 2 };
}
