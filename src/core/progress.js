// Progreso de juegos por niveles (estrellas y mejor marca), solo en el dispositivo.
// No pasa por saveBest: no va al ranking.

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Estrellas conseguidas entre todos los niveles. */
export function totalStars(progress) {
  return Object.values(progress).reduce((n, r) => n + (Number(r?.stars) || 0), 0);
}

/**
 * El primer nivel siempre está abierto. Los demás se abren al terminar (≥ 1 ★) el anterior
 * y tener al menos need estrellas en total. Un nivel ya jugado no se vuelve a cerrar.
 */
export function isUnlocked(i, progress, need = 0) {
  if (i === 0 || progress[i]) return true;
  return (progress[i - 1]?.stars ?? 0) > 0 && totalStars(progress) >= need;
}

/** Progreso guardado en la clave key: { [índice]: { stars, best } }. */
export function createProgress(key) {
  const load = (store = defaultStore()) => {
    try {
      const data = JSON.parse(store?.getItem(key) ?? '{}');
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch {
      return {};
    }
  };

  /** Guarda el resultado de un nivel si mejora las estrellas o la puntuación. */
  const record = (i, stars, points, store = defaultStore()) => {
    const progress = load(store);
    const prev = progress[i] ?? { stars: 0, best: 0 };
    const newBest = points > prev.best;
    progress[i] = { stars: Math.max(prev.stars, stars), best: Math.max(prev.best, points) };
    try {
      store?.setItem(key, JSON.stringify(progress));
    } catch {
      /* sin espacio o sin almacenamiento: se juega igual */
    }
    return { newBest, progress };
  };

  return { key, load, record, isUnlocked, totalStars };
}
