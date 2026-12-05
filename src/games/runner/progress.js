// Progreso del modo Etapas, solo en el dispositivo. No pasa por saveBest: no va al ranking.
export const PROGRESS_KEY = 'mj:runner:stages';

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** { [índice]: { stars, best } } de las etapas jugadas. */
export function loadProgress(store = defaultStore()) {
  try {
    const data = JSON.parse(store?.getItem(PROGRESS_KEY) ?? '{}');
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

/** Guarda el resultado de una etapa si mejora las estrellas o la puntuación. */
export function recordStage(i, stars, points, store = defaultStore()) {
  const progress = loadProgress(store);
  const prev = progress[i] ?? { stars: 0, best: 0 };
  const newBest = points > prev.best;
  progress[i] = { stars: Math.max(prev.stars, stars), best: Math.max(prev.best, points) };
  try {
    store?.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* sin espacio o sin almacenamiento: se juega igual */
  }
  return { newBest, progress };
}

/** La primera etapa siempre está abierta; cada una se abre al terminar (≥ 1 ★) la anterior. */
export function isUnlocked(i, progress) {
  return i === 0 || (progress[i - 1]?.stars ?? 0) > 0;
}
