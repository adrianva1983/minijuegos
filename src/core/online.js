// Única pieza que habla con Firebase (login con Google, ranking en Firestore y salas online).
// El SDK se descarga del CDN solo cuando hace falta, para que la app arranque y funcione sin conexión.
import { firebaseConfig } from '../firebase-config.js';
import { GAME_IDS, shouldSubmit, scoresToUpload } from './ranking-logic.js';
import { recordId, toMs, validRecord } from './records-logic.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.4.0';
const HAD_SESSION = 'mj:had-session';
const NAME_CACHE = 'mj:name:';
const SYNCED = 'mj:synced:';

let fb = null; // { app, auth, db, A: módulo auth, F: módulo firestore }
let loading = null;
let current = null; // { uid, name, googleName }
const remoteBest = new Map(); // gameId -> mejor puntuación en el servidor (del usuario actual)

const local = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } },
};

function fail(code, cause) {
  const e = new Error(code);
  e.code = code;
  e.cause = cause;
  return e;
}

export const isConfigured = () => !!firebaseConfig?.apiKey;
/** Descarga el SDK en segundo plano (sin errores si no hay red). */
export const preload = () => (isConfigured() ? load().then(() => true, () => false) : Promise.resolve(false));
export const hadSession = () => local.get(HAD_SESSION) === '1';
export const currentUser = () => current;

async function load() {
  if (!isConfigured()) throw fail('not-configured');
  if (fb) return fb;
  loading ??= (async () => {
    try {
      const [{ initializeApp }, A, F] = await Promise.all([
        import(`${SDK}/firebase-app.js`),
        import(`${SDK}/firebase-auth.js`),
        import(`${SDK}/firebase-firestore.js`),
      ]);
      const app = initializeApp(firebaseConfig);
      fb = { app, auth: A.getAuth(app), db: F.getFirestore(app), A, F };
      return fb;
    } catch (e) {
      loading = null; // se puede reintentar con red
      throw fail('offline', e);
    }
  })();
  return loading;
}

/** Llama a cb con { uid, name, googleName } o null cada vez que cambia la sesión. Devuelve la baja. */
export async function watchUser(cb) {
  if (!isConfigured()) {
    cb(null);
    return () => {};
  }
  const { auth, db, A, F } = await load();
  return A.onAuthStateChanged(auth, async (user) => {
    remoteBest.clear();
    if (!user) {
      current = null;
      cb(null);
      return;
    }
    local.set(HAD_SESSION, '1');
    let name = local.get(NAME_CACHE + user.uid);
    try {
      const snap = await F.getDoc(F.doc(db, 'players', user.uid));
      name = snap.exists() ? snap.data().name : null;
      if (name) local.set(NAME_CACHE + user.uid, name);
    } catch {
      /* sin red: usamos el nombre guardado en el dispositivo */
    }
    current = { uid: user.uid, name, googleName: user.displayName ?? '' };
    cb(current);
  });
}

/** Abre la ventana de Google. Lanza Error con code: popup-closed | popup-blocked | offline | not-configured | unknown. */
export async function signIn() {
  // Si el SDK ya está cargado no se espera nada antes de abrir la ventana: Safari solo permite
  // ventanas emergentes abiertas en el mismo toque del usuario.
  const { auth, A } = fb ?? (await load());
  try {
    const res = await A.signInWithPopup(auth, new A.GoogleAuthProvider());
    local.set(HAD_SESSION, '1');
    return { uid: res.user.uid, googleName: res.user.displayName ?? '' };
  } catch (e) {
    const c = e?.code ?? '';
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') throw fail('popup-closed', e);
    if (c === 'auth/popup-blocked') throw fail('popup-blocked', e);
    if (c === 'auth/network-request-failed') throw fail('offline', e);
    throw fail('unknown', e);
  }
}

export async function signOut() {
  local.del(HAD_SESSION);
  if (!fb) return;
  await fb.A.signOut(fb.auth);
}

/** Guarda el nombre visible y lo actualiza en las entradas del ranking que ya existan. */
export async function saveName(name) {
  if (!current) throw fail('no-user');
  const { db, F } = await load();
  const { uid } = current;
  await F.setDoc(F.doc(db, 'players', uid), { name, updatedAt: F.serverTimestamp() });
  current = { ...current, name };
  local.set(NAME_CACHE + uid, name);
  await Promise.all(GAME_IDS.map(async (gameId) => {
    const ref = F.doc(db, 'scores', gameId, 'entries', uid);
    const snap = await F.getDoc(ref);
    if (snap.exists()) await F.setDoc(ref, { name, score: snap.data().score, updatedAt: F.serverTimestamp() });
  }));
  // Y en los récords de circuito que sean tuyos.
  const mine = await F.getDocs(F.query(F.collection(db, 'trackRecords'), F.where('uid', '==', uid)));
  await Promise.all(mine.docs.map((d) => {
    const r = d.data();
    return F.setDoc(d.ref, { game: r.game, track: r.track, kind: r.kind, name, ms: r.ms, uid, updatedAt: F.serverTimestamp() });
  }));
}

async function bestOnServer(gameId) {
  if (remoteBest.has(gameId)) return remoteBest.get(gameId);
  const { db, F } = await load();
  const snap = await F.getDoc(F.doc(db, 'scores', gameId, 'entries', current.uid));
  const best = snap.exists() ? snap.data().score : 0;
  remoteBest.set(gameId, best);
  return best;
}

/** Sube la puntuación si mejora la del servidor. Devuelve true si la subió. */
export async function submitScore(gameId, score) {
  if (!current?.name) return false;
  const uid = current.uid;
  const best = await bestOnServer(gameId);
  if (!shouldSubmit(gameId, score, best) || current?.uid !== uid) return false;
  const { db, F } = await load();
  const s = Math.floor(score);
  await F.setDoc(F.doc(db, 'scores', gameId, 'entries', uid), { name: current.name, score: s, updatedAt: F.serverTimestamp() });
  remoteBest.set(gameId, s);
  return true;
}

/** La primera vez que este usuario entra en este dispositivo, sube los récords locales que mejoren los suyos. */
export async function syncLocalBests(localBests) {
  if (!current?.name || local.get(SYNCED + current.uid)) return;
  const uid = current.uid;
  const remote = {};
  for (const id of GAME_IDS) remote[id] = await bestOnServer(id);
  for (const { gameId, score } of scoresToUpload(localBests, remote)) await submitScore(gameId, score);
  if (current?.uid === uid) local.set(SYNCED + uid, '1');
}

/** Récords de circuito de todos los jugadores en un juego: [{ track, kind, name, ms, uid }]. No hace falta tener sesión. */
export async function trackRecords(gameId) {
  const { db, F } = await load();
  const snap = await F.getDocs(F.query(F.collection(db, 'trackRecords'), F.where('game', '==', gameId)));
  return snap.docs.map((d) => ({ track: d.data().track, kind: d.data().kind, name: d.data().name, ms: d.data().ms, uid: d.data().uid }));
}

/**
 * Sube tu tiempo (en segundos) como récord del circuito si es mejor que el de todos.
 * kind: 'lap' | 'race'. Devuelve true si lo subió; false si no hay sesión con nombre, no es válido o no lo mejora.
 */
export async function submitTrackRecord(gameId, track, kind, seconds) {
  if (!current?.name) return false;
  const uid = current.uid, name = current.name;
  const ms = toMs(seconds);
  if (!validRecord(gameId, kind, track, ms)) return false;
  const { db, F } = await load();
  const ref = F.doc(db, 'trackRecords', recordId(gameId, kind, track));
  const snap = await F.getDoc(ref);
  if (snap.exists() && snap.data().ms <= ms) return false;
  if (current?.uid !== uid) return false;
  await F.setDoc(ref, { game: gameId, track, kind, name, ms, uid, updatedAt: F.serverTimestamp() });
  return true;
}

/** Los n mejores de un juego: [{ uid, name, score }]. */
export async function topScores(gameId, n = 10) {
  const { db, F } = await load();
  const q = F.query(F.collection(db, 'scores', gameId, 'entries'), F.orderBy('score', 'desc'), F.limit(n));
  const snap = await F.getDocs(q);
  return snap.docs.map((d) => ({ uid: d.id, name: d.data().name, score: d.data().score }));
}

/** Tu puesto en un juego, o null si no tienes puntuación. */
export async function myRank(gameId) {
  if (!current) return null;
  const { db, F } = await load();
  const snap = await F.getDoc(F.doc(db, 'scores', gameId, 'entries', current.uid));
  if (!snap.exists()) return null;
  const score = snap.data().score;
  const q = F.query(F.collection(db, 'scores', gameId, 'entries'), F.where('score', '>', score));
  const count = await F.getCountFromServer(q);
  return { rank: count.data().count + 1, score };
}

let rt = null; // { app, auth, A, D }
let rtSession = null;

/**
 * Conexión para jugar online (Realtime Database). Usa una app de Firebase aparte con una cuenta anónima
 * que solo vive en esta pestaña: no toca la sesión de Google ni el ranking, y cada pestaña es un jugador.
 * Devuelve { db, D: módulo de la base de datos, uid }.
 */
export async function realtime() {
  if (!isConfigured() || !firebaseConfig.databaseURL) throw fail('not-configured');
  rtSession ??= (async () => {
    try {
      if (!rt) {
        const [{ initializeApp, getApps }, A, D] = await Promise.all([
          import(`${SDK}/firebase-app.js`),
          import(`${SDK}/firebase-auth.js`),
          import(`${SDK}/firebase-database.js`),
        ]);
        const app = getApps().find((a) => a.name === 'online') ?? initializeApp(firebaseConfig, 'online');
        rt = { app, auth: A.initializeAuth(app, { persistence: A.inMemoryPersistence }), A, D };
      }
      const cred = await rt.A.signInAnonymously(rt.auth);
      return { db: rt.D.getDatabase(rt.app, firebaseConfig.databaseURL), D: rt.D, uid: cred.user.uid };
    } catch (e) {
      rtSession = null; // se puede reintentar con red
      throw fail('offline', e);
    }
  })();
  return rtSession;
}
