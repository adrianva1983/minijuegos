export const MAX_DT = 0.05;

export const clampDt = (dt) => (dt < 0 ? 0 : dt > MAX_DT ? MAX_DT : dt);

/**
 * Runs update(dt) + render() every animation frame. Pauses while the tab is hidden
 * and never passes a dt larger than MAX_DT. Returns stop().
 */
export function startLoop(update, render) {
  let last = performance.now();
  let raf = 0;
  let running = true;

  const frame = (now) => {
    if (!running) return;
    const dt = clampDt((now - last) / 1000);
    last = now;
    update(dt);
    render();
    raf = requestAnimationFrame(frame);
  };

  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
    } else if (running) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };

  document.addEventListener('visibilitychange', onVisibility);
  raf = requestAnimationFrame(frame);

  return function stop() {
    running = false;
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
