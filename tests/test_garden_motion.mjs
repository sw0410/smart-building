import test from 'node:test';
import assert from 'node:assert/strict';
import { brightnessBurst, decayOrbitHold, easeToward, followTarget, ORBIT_DRAG, ORBIT_IDLE } from '../web/garden/motion.js';
import { stageMarkup } from '../web/stage_readout.js';

test('snow eases toward the dial instead of jumping', () => {
  let shown = 0;
  for (let i = 0; i < 4; i++) shown = easeToward(shown, 70, 0.05);
  assert.ok(shown > 8 && shown < 70, shown);
  for (let i = 0; i < 80; i++) shown = easeToward(shown, 70, 0.05);
  assert.equal(shown, 70);
  shown = easeToward(70, 0, 0.05);
  assert.ok(shown < 70 && shown > 40);
});

test('orbit hold stays while dragging and then counts down', () => {
  assert.equal(decayOrbitHold(ORBIT_DRAG, 0.05), ORBIT_DRAG);
  assert.equal(decayOrbitHold(ORBIT_IDLE, 0.05), 3.95);
  assert.equal(decayOrbitHold(0.02, 0.05), 0);
  assert.equal(decayOrbitHold(0, 0.05), 0);
});

test('a brightness step bursts and a fade tick does not', () => {
  assert.equal(brightnessBurst(0, 25), true);
  assert.equal(brightnessBurst(25, 27), false);
  assert.equal(brightnessBurst(50, 50), false);
  assert.equal(brightnessBurst(80, 40), false);
  assert.equal(brightnessBurst(0, 100), true);
});

test('bear follow keeps the audience height and only nudges with the bear', () => {
  const aim = followTarget({ x: 2, z: -3 }, 1.55, -0.6);
  assert.equal(aim.y, 1.55);
  assert.equal(aim.x, 0.44);
  assert.ok(Math.abs(aim.z - (-0.96)) < 1e-9);
});

test('status line names gate, tree, lights, snow, and carol', () => {
  const locked = stageMarkup({ open: false, jazz: '—', garden: '—', snow: 0, carolOn: false });
  assert.match(locked, /class="shut"/);
  assert.match(locked, /문 잠김/);
  assert.match(locked, /트리 —/);
  assert.match(locked, /조명 —/);
  assert.match(locked, /눈 0%/);
  assert.match(locked, /캐럴 꺼짐/);
  const open = stageMarkup({ open: true, jazz: '100%', garden: '75%', snow: 70, carolOn: true });
  assert.match(open, /class="open"/);
  assert.match(open, /문 열림/);
  assert.match(open, /트리 100%/);
  assert.match(open, /눈 70%/);
  assert.match(open, /캐럴 켜짐/);
});
