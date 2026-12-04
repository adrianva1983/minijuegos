import { GAME_IDS } from './ranking-logic.js';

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

const listeners = new Set();

/** Avisa de cada puntuación final que pasa por saveBest (para subirla al ranking). Devuelve la baja. */
export function onScore(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(gameId, score) {
  for (const fn of listeners) {
    try {
      fn(gameId, score);
    } catch {
      /* un oyente roto no debe estropear la partida */
    }
  }
}

/** Saves score if it beats the stored best. Returns true when it is a new record. */
export function saveBest(gameId, score, store = defaultStore()) {
  let record = false;
  try {
    if (store && score > getBest(gameId, store)) {
      store.setItem(PREFIX + gameId, String(Math.floor(score)));
      record = true;
    }
  } catch {
    record = false;
  }
  notify(gameId, Math.floor(score));
  return record;
}

/** Récords locales de los cuatro juegos. */
export function allBests(store = defaultStore()) {
  return Object.fromEntries(GAME_IDS.map((id) => [id, getBest(id, store)]));
}
