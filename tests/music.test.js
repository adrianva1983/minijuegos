import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, songPattern, BAR, BARS, createMusic } from '../src/core/music.js';
import { TRACKS } from '../src/games/kart/tracks.js';

test('every circuit theme has its own song', () => {
  for (const t of TRACKS) assert.ok(SONGS[t.theme.kind], t.name);
  const kinds = new Set(TRACKS.map((t) => t.theme.kind));
  const firstBars = new Set([...kinds].map((k) => songPattern(k).lead.slice(0, BAR * 2).join(',')));
  assert.equal(firstBars.size, kinds.size, 'cada tema suena distinto');
});

test('a song is an 8-bar loop of playable notes and drums', () => {
  for (const kind of Object.keys(SONGS)) {
    const s = songPattern(kind);
    assert.equal(s.steps, BAR * BARS);
    for (const arr of [s.lead, s.bass, s.drum]) assert.equal(arr.length, s.steps);
    const notes = s.lead.filter(Boolean);
    assert.ok(notes.length >= 30, `${kind}: ${notes.length} notas`);
    for (const m of notes) assert.ok(m >= 45 && m <= 90, `${kind}: ${m}`);
    for (const m of s.bass.filter(Boolean)) assert.ok(m >= 28 && m <= 66, `${kind}: bajo ${m}`);
    assert.ok(s.drum.every((d) => d === null || ['k', 's', 'h'].includes(d)));
    assert.equal(s.drum[0], 'k', 'el compás empieza con bombo');
  }
});

test('songs are always the same (no randomness between plays)', () => {
  assert.deepEqual(songPattern('neon'), songPattern('neon'));
  assert.equal(songPattern('nope').kind, 'meadow');
});

test('the player is silent and harmless without Web Audio', () => {
  const m = createMusic();
  m.play('meadow');
  assert.equal(m.playing, true);
  m.stop();
  assert.equal(m.playing, false);
  m.stop();
});
