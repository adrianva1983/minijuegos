// Récords de circuito compartidos entre todos los jugadores (sin red ni Firebase, para poder probarlos).
// Un documento por circuito y tipo: `kart3d-race-4` = mejor carrera del circuito 4 de Derrape Total 3D.
// Los límites deben coincidir con las reglas de firestore.rules (colección trackRecords).

export const RECORD_GAMES = ['kart', 'kart3d'];
export const RECORD_KINDS = ['lap', 'race'];
export const MAX_TRACK = 11;
/** Tiempos posibles en milisegundos: por debajo es imposible (trampa) y por encima no merece ser récord. */
export const RECORD_MS = { lap: [8000, 600000], race: [30000, 1800000] };

export const recordId = (game, kind, track) => `${game}-${kind}-${track}`;

/** ¿Es un récord que se puede guardar? ms entero, circuito 0..11, juego y tipo conocidos. */
export function validRecord(game, kind, track, ms) {
  if (!RECORD_GAMES.includes(game) || !RECORD_KINDS.includes(kind)) return false;
  if (!Number.isInteger(track) || track < 0 || track > MAX_TRACK) return false;
  const [lo, hi] = RECORD_MS[kind];
  return Number.isInteger(ms) && ms >= lo && ms <= hi;
}

/** Segundos (con decimales) a milisegundos enteros. */
export const toMs = (seconds) => Math.round(seconds * 1000);

/** ¿Merece la pena subir este tiempo? Sí si es válido y mejora (estrictamente) el récord de todos, si lo hay. */
export const shouldSubmitRecord = (game, kind, track, ms, world) =>
  validRecord(game, kind, track, ms) && (!world || ms < world.ms);

/** Del resultado de la consulta [{ track, kind, name, ms, uid }] a un mapa `${kind}:${track}` → récord. */
export function recordMap(list) {
  const map = new Map();
  for (const r of list ?? []) {
    if (!r || !RECORD_KINDS.includes(r.kind) || !Number.isInteger(r.track) || !Number.isInteger(r.ms) || typeof r.name !== 'string') continue;
    const key = `${r.kind}:${r.track}`;
    const prev = map.get(key);
    if (!prev || r.ms < prev.ms) map.set(key, r);
  }
  return map;
}

/** «0:45,1 · Ana», o null si aún no hay récord. clock: formato del tiempo en segundos. */
export const recordText = (rec, clock) => (rec ? `${clock(rec.ms / 1000)} · ${rec.name}` : null);

/**
 * Filas del panel de récords de la carrera: tu récord y el de la pista, de vuelta y de carrera (en segundos).
 * mine = { lap, race } (segundos o null); world = { lap, race } (récords de todos o null); uid = tu usuario.
 * Se quitan las filas sin ningún tiempo.
 */
export function recordRows(mine, world, uid) {
  return [['lap', 'Vuelta'], ['race', 'Carrera']].map(([kind, label]) => {
    const rec = world?.[kind] ?? null;
    return { label, mine: mine?.[kind] ?? null, world: rec ? rec.ms / 1000 : null, holder: rec?.name ?? null, yours: !!uid && rec?.uid === uid };
  }).filter((r) => r.mine !== null || r.world !== null);
}
