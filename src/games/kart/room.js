// Salas online de Derrape Total sobre Firebase Realtime Database.
// Estructura de {ruta}/{CÓDIGO}, con ruta kart (Derrape Total) o kart3d (Derrape Total 3D); reglas en database.rules.json:
//   meta     { host, proto, state: 'lobby' | 'racing', track, diff, seed, startAt, race, at }  (solo el anfitrión; proto: net.js PROTO)
//   slots/n  uid de quien ocupa el kart n (0 = anfitrión)
//   players/{uid} { name, slot, proto }
//   karts/n  estado del kart n (net.js: packKart), 10 veces por segundo; los de la máquina los manda el anfitrión
//   fx/{id}  manchas y cohetes lanzados { k, r: carrera, o: kart, x, y, a, tg }
import { realtime } from '../../core/online.js';
import { makeCode, freeSlot, CODE_RE, PROTO, roomVersionError } from './net.js';

const STALE = 6 * 3600 * 1000; // una sala abandonada se puede reutilizar a las 6 h

function fail(code, cause) {
  const e = new Error(code);
  e.code = code;
  e.cause = cause;
  return e;
}

async function connect() {
  const rt = await realtime();
  const { db, D } = rt;
  let offset = 0;
  const stopOffset = D.onValue(D.ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() ?? 0; });
  return { ...rt, serverNow: () => Date.now() + offset, stopOffset };
}

function makeRoom(c, code, slot, isHost, path) {
  const { db, D, uid } = c;
  const base = `${path}/${code}`;
  const r = (p = '') => D.ref(db, p ? `${base}/${p}` : base);
  const unsubs = [c.stopOffset];
  const ownFx = new Set();
  let closed = false;

  return {
    code, uid, slot, isHost,
    serverNow: c.serverNow,
    onMeta(cb) { unsubs.push(D.onValue(r('meta'), (s) => cb(s.val()), () => cb(null))); },
    onPlayers(cb) { unsubs.push(D.onValue(r('players'), (s) => cb(s.val() ?? {}))); },
    /** cb(n, paquete) cada vez que llega el estado de un kart. */
    onKart(cb) {
      const f = (s) => cb(Number(s.key), s.val());
      unsubs.push(D.onChildAdded(r('karts'), f), D.onChildChanged(r('karts'), f));
    },
    /** Manchas y cohetes de los demás: add(id, datos) y remove(id). */
    onFx(add, remove) {
      unsubs.push(
        D.onChildAdded(r('fx'), (s) => { if (!ownFx.has(s.key)) add(s.key, s.val()); }),
        D.onChildRemoved(r('fx'), (s) => remove(s.key)),
      );
    },
    /** Estado de los karts de este dispositivo: { n: paquete }. */
    sendKarts(map) {
      if (closed) return;
      if (isHost) D.update(r('karts'), map).catch(() => {});
      else for (const [n, v] of Object.entries(map)) D.set(r(`karts/${n}`), v).catch(() => {});
    },
    sendFx(data) {
      const ref = D.push(r('fx'));
      ownFx.add(ref.key);
      D.set(ref, data).catch(() => {});
      return ref.key;
    },
    removeFx(id) { D.remove(r(`fx/${id}`)).catch(() => {}); },
    /** Solo el anfitrión: cambia la dificultad de la máquina (los demás la ven en la sala). */
    setDiff(diff) {
      return D.update(r(), { 'meta/diff': diff, 'meta/at': D.serverTimestamp() }).catch(() => {});
    },
    /** Solo el anfitrión: empieza una carrera para todos dentro de 4 s. */
    startRace({ track, seed, race, diff = 'normal' }) {
      return D.update(r(), {
        'meta/state': 'racing', 'meta/track': track, 'meta/diff': diff, 'meta/seed': seed, 'meta/race': race,
        'meta/startAt': c.serverNow() + 4000, 'meta/at': D.serverTimestamp(), karts: null, fx: null,
      });
    },
    async leave() {
      if (closed) return;
      closed = true;
      for (const u of unsubs) u();
      try {
        if (isHost) {
          await D.onDisconnect(r()).cancel();
          await D.remove(r());
        } else {
          for (const p of [`karts/${slot}`, `players/${uid}`, `slots/${slot}`]) {
            await D.onDisconnect(r(p)).cancel();
            await D.remove(r(p));
          }
        }
      } catch { /* sin red: ya lo limpiará onDisconnect */ }
    },
  };
}

/** Crea una sala nueva y entra como anfitrión (kart 0). */
export async function createRoom(name, path = 'kart') {
  const c = await connect();
  const { db, D, uid } = c;
  for (let i = 0; i < 8; i++) {
    const code = makeCode();
    const meta = (await D.get(D.ref(db, `${path}/${code}/meta`))).val();
    if (meta && c.serverNow() - (meta.at ?? 0) < STALE) continue;
    const ref = D.ref(db, `${path}/${code}`);
    // Si otro la acaba de crear con el mismo código, las reglas lo rechazan: se prueba otro código.
    const ok = await D.set(ref, {
      meta: { host: uid, proto: PROTO, state: 'lobby', track: 0, seed: 0, startAt: 0, race: 0, at: D.serverTimestamp() },
      slots: { 0: uid },
      players: { [uid]: { name, slot: '0', proto: PROTO } },
    }).then(() => true, () => false);
    if (!ok) continue;
    await D.onDisconnect(ref).remove();
    return makeRoom(c, code, 0, true, path);
  }
  throw fail('busy');
}

/** Entra en una sala por su código. Lanza Error con code: bad-code | no-room | update | old-room | full | offline. */
export async function joinRoom(code, name, path = 'kart') {
  if (!CODE_RE.test(code)) throw fail('bad-code');
  const c = await connect();
  const { db, D, uid } = c;
  const base = `${path}/${code}`;
  const meta = (await D.get(D.ref(db, `${base}/meta`))).val();
  if (!meta || c.serverNow() - (meta.at ?? 0) > STALE) throw fail('no-room');
  const version = roomVersionError(meta);
  if (version) throw fail(version);
  for (let tries = 0; tries < 6; tries++) {
    const slots = (await D.get(D.ref(db, `${base}/slots`))).val();
    const n = freeSlot(slots);
    if (n < 0) throw fail('full');
    try {
      await D.set(D.ref(db, `${base}/slots/${n}`), uid); // si otro lo cogió a la vez, las reglas lo rechazan
    } catch {
      continue;
    }
    try {
      await D.onDisconnect(D.ref(db, `${base}/slots/${n}`)).remove();
      await D.set(D.ref(db, `${base}/players/${uid}`), { name, slot: String(n), proto: PROTO });
      // Al cerrar la pestaña o perder la conexión se libera el sitio. Las reglas de cada borrado se comprueban
      // al apuntarlo, así que van después de existir el jugador (y el kart antes que el jugador).
      await D.onDisconnect(D.ref(db, `${base}/karts/${n}`)).remove();
      await D.onDisconnect(D.ref(db, `${base}/players/${uid}`)).remove();
    } catch (e) {
      await D.remove(D.ref(db, `${base}/players/${uid}`)).catch(() => {});
      await D.remove(D.ref(db, `${base}/slots/${n}`)).catch(() => {});
      throw e;
    }
    return makeRoom(c, code, n, false, path);
  }
  throw fail('full');
}
