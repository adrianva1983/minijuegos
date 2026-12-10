// Reglas del ranking sin red ni Firebase, para poder probarlas.

export const GAME_IDS = ['snake', 'bricks', 'runner', 'memory', 'kart', 'kart3d', 'catch', 'slide', 'tower', 'thread'];

/** Tope de puntuación por juego. Debe coincidir con maxScore() de firestore.rules. */
export const MAX_SCORE = { snake: 100000, bricks: 1000000, runner: 1000000, memory: 1000000, kart: 100000, kart3d: 100000, catch: 1000000, slide: 1000000, tower: 100000, thread: 1000000 };

const NAME_MAX = 20;
const chars = (s) => [...s].length;

/** Valida el nombre visible: 1–20 caracteres tras quitar espacios (un emoji cuenta como 1). */
export function validateName(raw) {
  const name = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!name) return { ok: false, error: 'Escribe un nombre.' };
  if (chars(name) > NAME_MAX) return { ok: false, error: `Como mucho ${NAME_MAX} caracteres.` };
  return { ok: true, name };
}

/** Nombre propuesto a partir del nombre de Google: el de pila, o «Jugador». */
export function defaultName(displayName) {
  const first = String(displayName ?? '').trim().split(/\s+/)[0] ?? '';
  return first ? [...first].slice(0, NAME_MAX).join('') : 'Jugador';
}

/** ¿Merece la pena subir esta puntuación? Solo juegos válidos y mejoras reales dentro del tope. */
export function shouldSubmit(gameId, score, remoteBest = 0) {
  if (!GAME_IDS.includes(gameId) || !Number.isFinite(score)) return false;
  const s = Math.floor(score);
  return s > 0 && s <= MAX_SCORE[gameId] && s > remoteBest;
}

/** Récords locales que superan lo que ya hay en el servidor. */
export function scoresToUpload(localBests, remoteBests) {
  return GAME_IDS
    .filter((id) => shouldSubmit(id, localBests[id] ?? 0, remoteBests[id] ?? 0))
    .map((id) => ({ gameId: id, score: Math.floor(localBests[id]) }));
}
