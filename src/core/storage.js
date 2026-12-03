const PREFIX = 'mj:best:';

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function getBest(gameId, store = defaultStore()) {
  try {
    const v = Number(store?.getItem(PREFIX + gameId));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

/** Saves score if it beats the stored best. Returns true when it is a new record. */
export function saveBest(gameId, score, store = defaultStore()) {
  try {
    if (!store) return false;
    if (score <= getBest(gameId, store)) return false;
    store.setItem(PREFIX + gameId, String(Math.floor(score)));
    return true;
  } catch {
    return false;
  }
}
