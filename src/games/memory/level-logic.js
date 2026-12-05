// Parejas · modo Mundos: reglas puras de un nivel (sin DOM). Tablero al azar con semilla,
// cartas especiales, límite de jugadas o de tiempo, misiones, estrellas y duelos por turnos.

export const SPECIAL_EMOJI = { joker: '🃏', lupa: '🔍', bomb: '💣' };
export const PEEK_TIME = 1.2; // segundos que la lupa enseña las cartas
export const SEC_PER_MOVE = 2.2; // ritmo humano con el que se calibran los niveles de tiempo
const MAX_DT = 0.25;

/** Aleatorio reproducible (mulberry32) guardado en el estado, para poder clonar y repetir. */
export function rand(g) {
  g.rs = (g.rs + 0x6d2b79f5) >>> 0;
  let t = g.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle(g, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(g) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Crea un nivel. def: ver levels.js. seed: el tablero sale distinto con cada semilla. */
export function createLevel(def, seed = 1) {
  const g = {
    def,
    rs: seed >>> 0,
    cards: [],
    open: [],
    moves: 0,
    time: 0,
    timeLeft: def.limit?.time ?? null,
    streak: 0,
    bestStreak: 0,
    slips: 0,
    busy: false,
    pending: null,
    status: 'run',
    turn: 'you',
    score: { you: 0, rival: 0 },
    events: [],
    rival: def.rival ? { memory: new Map() } : null,
  };
  const syms = shuffle(g, def.symbols.slice()).slice(0, def.pairs);
  for (const symbol of syms) {
    for (let k = 0; k < def.group; k++) g.cards.push({ symbol, special: null, faceUp: false, matched: false, owner: null, seen: false });
  }
  for (const [kind, n] of Object.entries(def.specials ?? {})) {
    for (let k = 0; k < n; k++) g.cards.push({ symbol: SPECIAL_EMOJI[kind], special: kind, faceUp: false, matched: false, owner: null, seen: false });
  }
  shuffle(g, g.cards);
  return g;
}

const isDuel = (g) => !!g.def.rival;
const normalLeft = (g) => g.cards.some((c) => !c.special && !c.matched);
/** Cartas normales boca abajo y sin resolver (las que se pueden enseñar o mover). */
const hidden = (g) => g.cards.reduce((a, c, i) => (!c.special && !c.matched && !c.faceUp ? (a.push(i), a) : a), []);

/** Se ha visto una carta: cuenta para los despistes y para la memoria del rival. */
function observe(g, i) {
  g.cards[i].seen = true;
  if (g.rival && rand(g) < g.def.rival.p) g.rival.memory.set(i, g.cards[i].symbol);
}

/** Intercambia n parejas de cartas boca abajo (visible en la interfaz con el evento swap). */
function swapHidden(g, n) {
  const pool = shuffle(g, hidden(g));
  const pairs = [];
  for (let k = 0; k + 1 < pool.length && pairs.length < n; k += 2) {
    const [x, y] = [pool[k], pool[k + 1]];
    [g.cards[x], g.cards[y]] = [g.cards[y], g.cards[x]];
    if (g.rival) {
      // El rival ve el intercambio: lo que recordaba se mueve con la carta
      const m = g.rival.memory, mx = m.get(x), my = m.get(y);
      m.delete(x);
      m.delete(y);
      if (my !== undefined) m.set(x, my);
      if (mx !== undefined) m.set(y, mx);
    }
    pairs.push([x, y]);
  }
  if (pairs.length) g.events.push({ type: 'swap', pairs });
}

/** Tras gastar una jugada: ¿se acabó el nivel por límite? */
function checkLimit(g) {
  if (g.status !== 'run') return;
  if (g.def.limit?.moves != null && g.moves >= g.def.limit.moves && normalLeft(g)) {
    g.status = 'lost';
    g.events.push({ type: 'lost', reason: 'moves' });
  }
}

function finish(g) {
  if (normalLeft(g)) return;
  const won = !isDuel(g) || g.score.you > g.score.rival;
  g.status = won ? 'won' : 'lost';
  g.events.push({ type: won ? 'won' : 'lost' });
}

/** Resuelve todas las cartas de un símbolo (y los comodines abiertos) para who. */
function resolve(g, symbol, who) {
  const idx = [];
  g.cards.forEach((c, i) => {
    if (!c.matched && ((!c.special && c.symbol === symbol) || (c.special === 'joker' && g.open.includes(i)))) {
      c.matched = c.faceUp = true;
      c.owner = who;
      idx.push(i);
      g.rival?.memory.delete(i);
    }
  });
  g.open = [];
  g.moves++;
  g.streak++;
  g.bestStreak = Math.max(g.bestStreak, g.streak);
  g.score[who]++;
  g.events.push({ type: 'match', idx, who });
  finish(g);
  checkLimit(g);
  return 'match';
}

/** Da la vuelta a la carta i. Devuelve 'ignored' | 'open' | 'match' | 'miss' | 'used'. */
export function flip(g, i, who = 'you') {
  const card = g.cards[i];
  if (g.status !== 'run' || g.busy || who !== g.turn || !card || card.faceUp || card.matched) return 'ignored';
  card.faceUp = true;
  g.events.push({ type: 'flip', i, who });
  const firstIdx = g.open[0];
  const first = firstIdx != null ? g.cards[firstIdx] : null;

  if (card.special === 'lupa' || card.special === 'bomb') {
    observe(g, i);
    card.matched = true; // se gasta y desaparece
    g.rival?.memory.delete(i);
    g.moves++;
    if (card.special === 'lupa') {
      const idx = hidden(g).filter((k) => !g.open.includes(k));
      for (const k of idx) observe(g, k);
      g.events.push({ type: 'peek', idx });
    } else {
      swapHidden(g, 2);
    }
    g.busy = true;
    g.pending = 'used';
    checkLimit(g);
    return 'used';
  }

  if (card.special === 'joker') {
    observe(g, i);
    if (!first) {
      g.open.push(i);
      return 'open';
    }
    g.open.push(i);
    return resolve(g, first.symbol, who);
  }

  observe(g, i);
  if (!first) {
    g.open.push(i);
    return 'open';
  }
  if (first.special === 'joker') {
    g.open.push(i);
    return resolve(g, card.symbol, who);
  }
  if (card.symbol === first.symbol) {
    g.open.push(i);
    if (g.open.length === g.def.group) return resolve(g, card.symbol, who);
    return 'open';
  }

  // Fallo. ¿Despiste? La compañera de la primera ya se había visto y sigue sin resolver.
  const partnerSeen = g.cards.some((c, k) => k !== i && !g.open.includes(k) && !c.matched && !c.special && c.symbol === first.symbol && c.seen);
  if (partnerSeen && who === 'you') g.slips++;
  g.open.push(i);
  g.moves++;
  g.streak = 0;
  g.busy = true;
  g.pending = 'miss';
  g.events.push({ type: 'miss', idx: g.open.slice() });
  checkLimit(g);
  return 'miss';
}

/** Termina lo pendiente: pone boca abajo lo fallado, intercambia si toca y pasa el turno. */
export function settle(g) {
  if (!g.busy) return;
  for (const k of g.open) if (!g.cards[k].matched) g.cards[k].faceUp = false;
  g.open = [];
  if (g.pending === 'miss' && g.def.swapOnMiss && g.status === 'run') swapHidden(g, 1);
  if (isDuel(g) && g.status === 'run') {
    g.turn = g.turn === 'you' ? 'rival' : 'you';
    if (g.turn === 'rival') forget(g);
    g.events.push({ type: 'turn', who: g.turn });
  }
  g.busy = false;
  g.pending = null;
}

/** Al empezar su turno, el rival olvida cada carta recordada con probabilidad f. */
function forget(g) {
  for (const i of [...g.rival.memory.keys()]) if (rand(g) < g.def.rival.f) g.rival.memory.delete(i);
}

/**
 * Siguiente carta que levanta el rival (también la usan los bots con su propia memoria):
 * un grupo completo que recuerde; si hay carta abierta, su compañera recordada o el comodín;
 * si no, una desconocida al azar. Evita la lupa y la bomba que recuerde.
 */
export function rivalPick(g, memory = g.rival.memory) {
  const known = (i) => memory.has(i);
  const avoid = (i) => { const s = memory.get(i); return s === SPECIAL_EMOJI.lupa || s === SPECIAL_EMOJI.bomb; };
  const avail = [];
  g.cards.forEach((c, i) => { if (!c.faceUp && !c.matched) avail.push(i); });
  const choose = (list) => list[Math.floor(rand(g) * list.length)];
  const unknown = avail.filter((i) => !known(i));
  const fallback = () => {
    if (unknown.length) return choose(unknown);
    const safe = avail.filter((i) => !avoid(i));
    return choose(safe.length ? safe : avail);
  };
  const jokerIdx = avail.find((i) => memory.get(i) === SPECIAL_EMOJI.joker);

  if (!g.open.length) {
    const bySym = new Map();
    for (const i of avail) {
      const s = memory.get(i);
      if (s === undefined || g.cards[i].special) continue;
      bySym.set(s, [...(bySym.get(s) ?? []), i]);
    }
    for (const idx of bySym.values()) if (idx.length >= g.def.group) return idx[0];
    // Con el comodín conocido y una pareja a medias, empieza por la carta conocida
    if (jokerIdx !== undefined && bySym.size) return [...bySym.values()][0][0];
    return fallback();
  }
  const first = g.cards[g.open[0]];
  if (first.special === 'joker') {
    const normalKnown = avail.find((i) => known(i) && !g.cards[i].special);
    return normalKnown ?? fallback();
  }
  const partner = avail.find((i) => memory.get(i) === first.symbol);
  if (partner !== undefined) return partner;
  if (jokerIdx !== undefined) return jokerIdx;
  return fallback();
}

/** Avanza el reloj. En los niveles de tiempo, se pierde al llegar a 0. Se para con busy. */
export function tick(g, dt) {
  if (g.status !== 'run' || g.busy) return;
  const d = Math.min(dt, MAX_DT);
  g.time += d;
  if (g.timeLeft == null) return;
  g.timeLeft -= d;
  if (g.timeLeft <= 0) {
    g.timeLeft = 0;
    g.status = 'lost';
    g.events.push({ type: 'lost', reason: 'time' });
  }
}

const spare = (g) => (g.def.limit?.moves ?? 0) - g.moves;

export function missionText(def) {
  const m = def.mission;
  switch (m.type) {
    case 'combo': return `Haz un combo de ${m.n}`;
    case 'noSlip': return 'Sin despistes';
    case 'spare': return `Que te sobren ${m.n} jugadas`;
    case 'fast': return `Termina en ${m.n} s`;
    default: return '';
  }
}

export function missionProgress(g) {
  const m = g.def.mission;
  const won = g.status === 'won';
  switch (m.type) {
    case 'combo': return { done: g.bestStreak >= m.n, text: `Combo ${Math.min(g.bestStreak, m.n)}/${m.n}` };
    case 'noSlip': return { done: won && g.slips === 0, text: g.slips ? `${g.slips} despistes ✗` : 'Sin despistes ✓' };
    case 'spare': return { done: won && spare(g) >= m.n, text: `Sobran ${spare(g)}` };
    case 'fast': return { done: won && g.time <= m.n, text: `${Math.floor(g.time)}/${m.n} s` };
    default: return { done: false, text: '' };
  }
}

/** 1 por ganar, 1 por la misión y 1 por el par (o, en los duelos, por la ventaja). */
export function levelStars(g) {
  if (g.status !== 'won') return 0;
  const third = isDuel(g) ? g.score.you - g.score.rival >= g.def.rival.margin : g.moves <= g.def.par;
  return 1 + (missionProgress(g).done ? 1 : 0) + (third ? 1 : 0);
}

export function levelPoints(g) {
  if (g.status !== 'won') return 0;
  const groups = g.def.pairs;
  let pts = groups * 100 - Math.max(0, g.moves - groups) * 10 + g.bestStreak * 20;
  if (g.def.limit?.moves != null) pts += spare(g) * 15;
  if (g.timeLeft != null) pts += Math.floor(g.timeLeft) * 5;
  if (isDuel(g)) pts += (g.score.you - g.score.rival) * 50;
  return Math.max(10, pts);
}
