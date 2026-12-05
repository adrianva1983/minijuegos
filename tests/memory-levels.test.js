import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createLevel, flip, settle, tick, missionProgress, missionText, levelStars, levelPoints, SPECIAL_EMOJI, SEC_PER_MOVE,
} from '../src/games/memory/level-logic.js';

const SYMS = ['🐮', '🐷', '🐔', '🐑', '🐴', '🐰', '🦆', '🐐', '🍎', '🍐', '🌽', '🥕'];
const lvl = (over = {}) => ({
  world: 0, name: 'Prueba', symbols: SYMS, pairs: 4, group: 2, specials: {},
  limit: { moves: 20 }, par: 6, mission: { type: 'combo', n: 2 }, swapOnMiss: false, ...over,
});

/** Índices de las cartas normales sin resolver de cada símbolo. */
const groups = (g) => {
  const by = new Map();
  g.cards.forEach((c, i) => {
    if (!c.special && !c.matched) by.set(c.symbol, [...(by.get(c.symbol) ?? []), i]);
  });
  return [...by.values()];
};
const specialAt = (g, kind) => g.cards.findIndex((c) => c.special === kind);
/** Dos cartas de símbolos distintos (para fallar a propósito). */
const missPair = (g) => {
  const gs = groups(g);
  return [gs[0][0], gs[1][0]];
};
const solveAll = (g, who = 'you') => {
  for (const idx of groups(g)) for (const i of idx) flip(g, i, who);
};

test('createLevel reparte grupos y especiales, y la semilla cambia el tablero', () => {
  const g = createLevel(lvl({ pairs: 5, specials: { joker: 1, lupa: 1 } }), 7);
  assert.equal(g.cards.length, 12);
  assert.equal(groups(g).length, 5);
  for (const idx of groups(g)) assert.equal(idx.length, 2);
  assert.equal(g.cards[specialAt(g, 'joker')].symbol, SPECIAL_EMOJI.joker);
  assert.equal(g.cards[specialAt(g, 'lupa')].symbol, SPECIAL_EMOJI.lupa);
  const a = createLevel(lvl(), 1).cards.map((c) => c.symbol).join();
  const b = createLevel(lvl(), 2).cards.map((c) => c.symbol).join();
  const a2 = createLevel(lvl(), 1).cards.map((c) => c.symbol).join();
  assert.notEqual(a, b);
  assert.equal(a, a2);
  const tri = createLevel(lvl({ group: 3, pairs: 4 }), 3);
  for (const idx of groups(tri)) assert.equal(idx.length, 3);
});

test('acierto: la pareja se resuelve, sube la racha y cuenta una jugada', () => {
  const g = createLevel(lvl(), 1);
  const [a, b] = groups(g)[0];
  assert.equal(flip(g, a), 'open');
  assert.equal(flip(g, b), 'match');
  assert.ok(g.cards[a].matched && g.cards[b].matched);
  assert.equal(g.moves, 1);
  assert.equal(g.streak, 1);
  assert.ok(g.events.some((e) => e.type === 'match'));
});

test('fallo: queda pendiente, se ignoran toques y settle las pone boca abajo', () => {
  const g = createLevel(lvl(), 1);
  const [a, b] = missPair(g);
  flip(g, a);
  assert.equal(flip(g, b), 'miss');
  assert.ok(g.busy);
  assert.equal(flip(g, groups(g)[2][0]), 'ignored');
  settle(g);
  assert.ok(!g.busy && !g.cards[a].faceUp && !g.cards[b].faceUp);
  assert.equal(g.streak, 0);
  assert.equal(g.moves, 1);
});

test('despiste: fallar con una compañera ya vista suma slips', () => {
  const g = createLevel(lvl(), 1);
  const gs = groups(g);
  flip(g, gs[0][0]);
  flip(g, gs[1][0]);
  settle(g);
  assert.equal(g.slips, 0); // aún no se había visto ninguna compañera
  flip(g, gs[0][1]); // su compañera gs[0][0] ya se vio
  flip(g, gs[2][0]);
  assert.equal(g.slips, 1);
});

test('comodín como primera o segunda carta resuelve el grupo de la otra', () => {
  const g = createLevel(lvl({ specials: { joker: 1 } }), 4);
  const j = specialAt(g, 'joker');
  const [a, b] = groups(g)[0];
  assert.equal(flip(g, j), 'open');
  assert.equal(flip(g, a), 'match');
  assert.ok(g.cards[a].matched && g.cards[b].matched && g.cards[j].matched);
  assert.equal(g.moves, 1);

  const h = createLevel(lvl({ specials: { joker: 1 } }), 5);
  const [c, d] = groups(h)[1];
  flip(h, c);
  assert.equal(flip(h, specialAt(h, 'joker')), 'match');
  assert.ok(h.cards[c].matched && h.cards[d].matched);

  const t = createLevel(lvl({ group: 3, specials: { joker: 1 } }), 6);
  const trio = groups(t)[0];
  flip(t, trio[0]);
  assert.equal(flip(t, specialAt(t, 'joker')), 'match');
  assert.ok(trio.every((i) => t.cards[i].matched));
});

test('lupa: enseña las cartas boca abajo y gasta la jugada', () => {
  const g = createLevel(lvl({ specials: { lupa: 1 } }), 8);
  const l = specialAt(g, 'lupa');
  assert.equal(flip(g, l), 'used');
  const peek = g.events.find((e) => e.type === 'peek');
  assert.equal(peek.idx.length, 8);
  assert.ok(g.busy);
  assert.equal(g.moves, 1);
  settle(g);
  assert.ok(g.cards[l].matched && !g.busy);

  // Como segunda carta: la primera vuelve boca abajo en settle
  const h = createLevel(lvl({ specials: { lupa: 1 } }), 9);
  const a = groups(h)[0][0];
  flip(h, a);
  assert.equal(flip(h, specialAt(h, 'lupa')), 'used');
  settle(h);
  assert.ok(!h.cards[a].faceUp && !h.cards[a].matched);
  assert.equal(h.moves, 1);
});

test('bomba: intercambia de verdad 2 pares de cartas boca abajo', () => {
  const g = createLevel(lvl({ specials: { bomb: 1 } }), 10);
  const before = g.cards.map((c) => c.symbol);
  assert.equal(flip(g, specialAt(g, 'bomb')), 'used');
  const sw = g.events.find((e) => e.type === 'swap');
  assert.equal(sw.pairs.length, 2);
  const touched = sw.pairs.flat();
  assert.equal(new Set(touched).size, 4);
  for (const [x, y] of sw.pairs) {
    assert.equal(g.cards[x].symbol, before[y]);
    assert.equal(g.cards[y].symbol, before[x]);
    assert.ok(!g.cards[x].special && !g.cards[y].special);
  }
});

test('swapOnMiss: tras un fallo, settle intercambia dos cartas boca abajo', () => {
  const g = createLevel(lvl({ swapOnMiss: true }), 11);
  const [a, b] = missPair(g);
  flip(g, a);
  flip(g, b);
  g.events.length = 0;
  settle(g);
  const sw = g.events.find((e) => e.type === 'swap');
  assert.equal(sw.pairs.length, 1);
  for (const i of sw.pairs[0]) assert.ok(!g.cards[i].faceUp && !g.cards[i].matched);
});

test('tríos: tres iguales aciertan, la tercera distinta falla y la segunda distinta también', () => {
  const g = createLevel(lvl({ group: 3 }), 12);
  const gs = groups(g);
  flip(g, gs[0][0]);
  assert.equal(flip(g, gs[0][1]), 'open');
  assert.equal(flip(g, gs[0][2]), 'match');
  flip(g, gs[1][0]);
  flip(g, gs[1][1]);
  assert.equal(flip(g, gs[2][0]), 'miss');
  settle(g);
  flip(g, gs[1][0]);
  assert.equal(flip(g, gs[2][1]), 'miss');
  assert.equal(g.moves, 3);
});

test('límite de jugadas: al gastar la última sin acabar, se pierde', () => {
  const g = createLevel(lvl({ limit: { moves: 2 } }), 13);
  for (let k = 0; k < 2; k++) {
    const [a, b] = missPair(g);
    flip(g, a);
    flip(g, b);
    settle(g);
  }
  assert.equal(g.status, 'lost');
  assert.equal(flip(g, groups(g)[0][0]), 'ignored');
  assert.ok(g.events.some((e) => e.type === 'lost'));
});

test('tiempo: tick pierde al llegar a 0, se para con busy y recorta dt', () => {
  const g = createLevel(lvl({ limit: { time: 1 } }), 14);
  tick(g, 10);
  assert.equal(g.status, 'run');
  assert.ok(Math.abs(g.timeLeft - 0.75) < 1e-9);
  const [a, b] = missPair(g);
  flip(g, a);
  flip(g, b);
  tick(g, 0.2);
  assert.ok(Math.abs(g.timeLeft - 0.75) < 1e-9);
  settle(g);
  for (let k = 0; k < 4; k++) tick(g, 0.25);
  assert.equal(g.status, 'lost');
});

test('la última pareja con 0,01 s gana (el tiempo no puede quitarla)', () => {
  const g = createLevel(lvl({ pairs: 1, limit: { time: 1 } }), 15);
  for (let k = 0; k < 4; k++) tick(g, 0.2475);
  assert.ok(g.timeLeft > 0 && g.timeLeft < 0.02);
  solveAll(g);
  assert.equal(g.status, 'won');
  tick(g, 0.25);
  assert.equal(g.status, 'won');
});

test('estrellas: 1 por ganar, 1 por la misión y 1 por el par', () => {
  const perfect = createLevel(lvl({ mission: { type: 'combo', n: 4 } }), 16);
  solveAll(perfect);
  assert.equal(perfect.status, 'won');
  assert.ok(missionProgress(perfect).done);
  assert.equal(levelStars(perfect), 3);

  const sloppy = createLevel(lvl({ par: 4, mission: { type: 'noSlip' } }), 17);
  const gs = groups(sloppy);
  flip(sloppy, gs[0][0]);
  flip(sloppy, gs[1][0]);
  settle(sloppy);
  flip(sloppy, gs[0][1]);
  flip(sloppy, gs[1][1]); // despiste
  settle(sloppy);
  solveAll(sloppy);
  assert.equal(sloppy.status, 'won');
  assert.ok(!missionProgress(sloppy).done);
  assert.equal(levelStars(sloppy), 1);
  assert.ok(levelPoints(perfect) > levelPoints(sloppy));
  assert.equal(levelStars(createLevel(lvl(), 1)), 0);
});

test('misiones: textos y progreso', () => {
  assert.match(missionText(lvl({ mission: { type: 'combo', n: 3 } })), /combo de 3/i);
  assert.match(missionText(lvl({ mission: { type: 'noSlip' } })), /despistes/i);
  assert.match(missionText(lvl({ mission: { type: 'spare', n: 4 } })), /4 jugadas/);
  assert.match(missionText(lvl({ mission: { type: 'fast', n: 40 } })), /40 s/);
  const g = createLevel(lvl({ mission: { type: 'spare', n: 15 } }), 18);
  solveAll(g); // 4 jugadas de 20: sobran 16
  assert.ok(missionProgress(g).done);
  const f = createLevel(lvl({ mission: { type: 'fast', n: 5 } }), 19);
  tick(f, 0.25);
  solveAll(f);
  assert.ok(missionProgress(f).done);
});

// ---------- Duelos y memoria del rival ----------
import { rivalPick } from '../src/games/memory/level-logic.js';

const duel = (over = {}, rival = {}) => lvl({
  pairs: 9, limit: {}, mission: { type: 'combo', n: 2 },
  rival: { id: 'raton', name: 'Ratón Despistado', p: 1, f: 0, margin: 3, ...rival }, ...over,
});
/** Juega un turno completo de quien tenga el turno, con la estrategia del rival. */
const playTurn = (g) => {
  const who = g.turn;
  while (g.status === 'run' && g.turn === who && !g.busy) flip(g, rivalPick(g), who);
  if (g.busy) settle(g);
};

test('duelo: acertar repite turno y fallar lo pasa al rival en settle', () => {
  const g = createLevel(duel(), 21);
  const [a, b] = groups(g)[0];
  flip(g, a);
  flip(g, b);
  assert.equal(g.turn, 'you');
  assert.equal(g.score.you, 1);
  const [c, d] = missPair(g);
  flip(g, c);
  flip(g, d);
  assert.equal(g.turn, 'you');
  settle(g);
  assert.equal(g.turn, 'rival');
  assert.equal(flip(g, groups(g)[0][0], 'you'), 'ignored');
});

test('rival con buena memoria va a por una pareja que recuerda', () => {
  const g = createLevel(duel(), 22);
  const [c, d] = missPair(g);
  flip(g, c);
  flip(g, d);
  settle(g); // turno del rival
  const [a, b] = groups(g)[2];
  g.rival.memory.set(a, g.cards[a].symbol);
  g.rival.memory.set(b, g.cards[b].symbol);
  const first = rivalPick(g);
  assert.ok(first === a || first === b);
  flip(g, first, 'rival');
  assert.equal(rivalPick(g), first === a ? b : a);
});

test('rival sin memoria (p = 0) no recuerda nada de lo que ve', () => {
  const g = createLevel(duel({}, { p: 0 }), 23);
  const [c, d] = missPair(g);
  flip(g, c);
  flip(g, d);
  settle(g);
  assert.equal(g.rival.memory.size, 0);
  const i = rivalPick(g);
  assert.ok(!g.cards[i].faceUp && !g.cards[i].matched);
});

test('la memoria del rival sigue a las cartas que se intercambian y olvida con f', () => {
  const g = createLevel(duel({ specials: { bomb: 1 } }), 24);
  const gs = groups(g);
  flip(g, gs[0][0]);
  flip(g, gs[1][0]);
  settle(g); // el rival ha visto esas dos (p = 1)
  playTurn(g); // el rival juega: ve más cartas
  while (g.turn !== 'you') playTurn(g);
  for (const [i, sym] of g.rival.memory) assert.equal(g.cards[i].symbol, sym);
  flip(g, specialAt(g, 'bomb'));
  assert.ok(g.events.some((e) => e.type === 'swap'));
  for (const [i, sym] of g.rival.memory) assert.equal(g.cards[i].symbol, sym);

  const h = createLevel(duel({}, { f: 1 }), 25);
  const [x, y] = missPair(h);
  flip(h, x);
  flip(h, y);
  settle(h); // empieza el turno del rival: lo olvida todo
  assert.equal(h.rival.memory.size, 0);
});

test('un duelo completo reparte todas las parejas y nunca empata', () => {
  for (let seed = 30; seed < 50; seed++) {
    const g = createLevel(duel({}, { p: 0.6, f: 0.1 }), seed);
    let guard = 0;
    while (g.status === 'run' && guard++ < 500) playTurn(g);
    assert.notEqual(g.status, 'run');
    assert.equal(g.score.you + g.score.rival, 9);
    assert.notEqual(g.score.you, g.score.rival);
    assert.equal(g.status, g.score.you > g.score.rival ? 'won' : 'lost');
  }
});

test('estrellas del duelo: ganar, misión y ventaja', () => {
  const g = createLevel(duel(), 26);
  solveAll(g); // 9-0 sin fallar
  assert.equal(g.status, 'won');
  assert.equal(levelStars(g), 3);
});

// ---------- Los 15 niveles, comprobados con bots ----------
import { LEVELS, WORLDS, worldStart } from '../src/games/memory/levels.js';
import { playLevel } from './memory-bot.js';

const SEEDS = 200;
const rate = (def, brain) => {
  let w = 0;
  for (let s = 1; s <= SEEDS; s++) if (playLevel(def, s * 7919 + 13, brain).status === 'won') w++;
  return w / SEEDS;
};
const label = (i) => `${LEVELS[i].world + 1}-${i - worldStart(LEVELS[i].world) + 1} ${LEVELS[i].name}`;

test('estructura: 15 niveles, 3 mundos de 5, duelos impares al final de cada mundo', () => {
  assert.equal(LEVELS.length, 15);
  assert.deepEqual(WORLDS.map((w) => w.need), [0, 6, 18]);
  LEVELS.forEach((l, i) => {
    assert.equal(l.world, Math.floor(i / 5), label(i));
    assert.equal(!!l.rival, i % 5 === 4, label(i));
    assert.ok(l.symbols.length >= l.pairs && new Set(l.symbols).size === l.symbols.length, label(i));
    assert.ok((l.specials.joker ?? 0) <= 1, label(i));
    if (l.rival) {
      assert.equal(l.pairs % 2, 1, label(i));
      assert.ok(['combo', 'noSlip'].includes(l.mission.type), label(i));
    } else {
      assert.ok((l.limit.moves ?? 0) > 0 || (l.limit.time ?? 0) > 0, label(i));
      assert.ok(l.par > 0 && (l.limit.moves == null || l.par <= l.limit.moves), label(i));
    }
    // La misión es posible: la racha no pasa de los grupos y lo que sobra cabe en el límite
    if (l.mission.type === 'combo') assert.ok(l.mission.n <= l.pairs, label(i));
    if (l.mission.type === 'spare') assert.ok(l.mission.n < l.limit.moves - l.pairs, label(i));
    if (l.mission.type === 'fast') assert.ok(l.mission.n < l.limit.time, label(i));
  });
  assert.equal(new Set(LEVELS.filter((l) => l.rival).map((l) => l.rival.id)).size, 3);
});

test('nada es imposible: el límite de las parejas cubre el peor tablero con memoria perfecta (2n − 1 + lupas + bombas)', () => {
  LEVELS.forEach((l, i) => {
    if (l.rival || l.group !== 2) return;
    const worst = 2 * l.pairs - 1 + (l.specials.lupa ?? 0) + (l.specials.bomb ?? 0);
    if (l.limit.moves != null) assert.ok(l.limit.moves >= worst, `${label(i)}: ${l.limit.moves} < ${worst}`);
    else assert.ok(l.limit.time >= worst * SEC_PER_MOVE, `${label(i)}: ${l.limit.time} s < ${worst * SEC_PER_MOVE} s`);
  });
});

test('nada es imposible: con memoria perfecta se superan todos los tableros de cada nivel normal', () => {
  LEVELS.forEach((l, i) => {
    if (!l.rival) assert.equal(rate(l, 'perfect'), 1, label(i));
  });
});

test('un buen jugador supera al menos el 70 % de los tableros de cada nivel normal', () => {
  LEVELS.forEach((l, i) => {
    if (!l.rival) assert.ok(rate(l, 'good') >= 0.7, `${label(i)}: ${rate(l, 'good')}`);
  });
});

test('en los duelos, la memoria perfecta gana al menos el 85 %', () => {
  LEVELS.forEach((l, i) => {
    if (l.rival) assert.ok(rate(l, 'perfect') >= 0.85, `${label(i)}: ${rate(l, 'perfect')}`);
  });
});

test('un despistado pierde al menos el 80 % desde el nivel 1-2, duelos incluidos', () => {
  LEVELS.forEach((l, i) => {
    if (i >= 1) assert.ok(rate(l, 'forgetful') <= 0.2, `${label(i)}: gana ${rate(l, 'forgetful')}`);
  });
});
