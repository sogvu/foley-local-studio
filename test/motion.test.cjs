'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { impactAt } = require('../src/motion.cjs');
const times = n => Array.from({ length: n }, (_, i) => 10 + i / 30);

test('fast movement that stops sharply is an impact; the cue moves to the fastest frame', () => {
  const curve = Array(60).fill(2); [3, 6, 10, 15, 20, 18, 6, 4, 3].forEach((v, i) => { curve[20 + i] = v; });
  const r = impactAt(curve, times(60), 10.5);
  assert.equal(r.present, true); assert.ok(Math.abs(r.time - (10 + 24 / 30)) < 0.05, String(r.time));
});

test('calm frames, slow swells and single-frame spikes are not impacts', () => {
  assert.equal(impactAt(Array(60).fill(2.5), times(60), 10.5).present, false);
  const swell = Array.from({ length: 60 }, (_, i) => 2 + i * 0.3); assert.equal(impactAt(swell, times(60), 10.5).present, false);
  const spikes = Array(60).fill(2); for (let i = 5; i < 60; i += 5) spikes[i] = 9; assert.equal(impactAt(spikes, times(60), 10.5).present, false);
});

test('busy handheld footage needs a peak well above its own bed', () => {
  const busy = Array(60).fill(6); [9, 11, 12, 7, 5].forEach((v, i) => { busy[20 + i] = v; });
  assert.equal(impactAt(busy, times(60), 10.5).present, false, '12 is under 2.5 x the bed of 6');
});

test('an impact outside the search window (more than 0.25 s before or 1 s after the cue) does not count', () => {
  const curve = Array(90).fill(2); [10, 20, 18, 5].forEach((v, i) => { curve[2 + i] = v; });
  assert.equal(impactAt(curve, times(90), 11.5).present, false);
});
