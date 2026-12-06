import test from 'node:test';
import assert from 'node:assert/strict';
import { CAROLS, createCarolState, advanceCarol } from '../web/carols.js';

test('carols are the three public-domain tunes and the player loops', () => {
  const state = createCarolState();
  assert.deepEqual(state.songs.map(song => song.title), [
    'Jingle Bells', 'Silent Night', 'We Wish You a Merry Christmas',
  ]);
  assert.equal(CAROLS.length, 3);
  for (const song of state.songs) {
    assert.ok(song.length > 12);
    assert.ok(song.bpm >= 60 && song.bpm <= 200);
    assert.ok(song.notes.length > 8);
    for (const note of song.notes) {
      assert.ok(note.midi >= 43 && note.midi <= 84);
      assert.ok(note.dur > 0);
    }
  }
  const opening = advanceCarol(state, 0.01);
  assert.equal(opening[0].midi, 64);
  assert.equal(opening[0].title, 'Jingle Bells');

  const fresh = createCarolState();
  const played = [];
  for (let i = 0; i < 3; i++) {
    played.push(fresh.title);
    advanceCarol(fresh, fresh.songs[fresh.index].length - fresh.beat);
  }
  assert.deepEqual(played, [
    'Jingle Bells', 'Silent Night', 'We Wish You a Merry Christmas',
  ]);
  assert.equal(fresh.title, 'Jingle Bells');
  assert.equal(fresh.index, 0);
  assert.equal(fresh.beat, 0);
  assert.equal(advanceCarol(fresh, 0.01)[0].midi, 64);
});

test('silent night and the wish carol keep their opening notes', () => {
  const state = createCarolState();
  advanceCarol(state, state.songs[state.index].length - state.beat);
  assert.equal(advanceCarol(state, 0.01)[0].midi, 67);
  advanceCarol(state, state.songs[state.index].length - state.beat);
  assert.equal(advanceCarol(state, 0.01)[0].midi, 60);
});
