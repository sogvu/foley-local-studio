'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { transientAt } = require('../src/original-audio.cjs');
const RATE = 16000;
function signal(seconds, fill) { const s = new Float32Array(Math.round(seconds * RATE)); for (let i = 0; i < s.length; i++) s[i] = fill(i / RATE); return s; }
const noise = (amp, seed = 1) => { let x = seed; return () => { x = (x * 16807) % 2147483647; return amp * ((x / 2147483647) * 2 - 1); }; };

test('a sharp bark/thump over a quiet bed at the cue counts as original sound', () => {
  const bed = noise(0.003), hit = noise(0.3, 7);
  const s = signal(1.25, t => bed() + (t >= 1.0 && t < 1.12 ? hit() : 0));
  const r = transientAt(s, 1.0); assert.equal(r.present, true, JSON.stringify(r));
});

test('steady music or voice-over without a transient at the cue does not block an added SFX', () => {
  const s = signal(1.25, t => 0.2 * Math.sin(2 * Math.PI * 220 * t));
  assert.equal(transientAt(s, 1.0).present, false);
});

test('silence or a sound outside ±0.1 s of the cue does not count', () => {
  const hit = noise(0.3, 3), bed = noise(0.002);
  assert.equal(transientAt(signal(1.25, () => bed()), 1.0).present, false);
  assert.equal(transientAt(signal(1.25, t => bed() + (t >= 0.5 && t < 0.6 ? hit() : 0)), 1.0).present, false);
});

test('a very quiet transient (below -45 dBFS) is not treated as an existing sound', () => {
  const bed = noise(0.0002), hit = noise(0.004, 5);
  assert.equal(transientAt(signal(1.25, t => bed() + (t >= 1.0 && t < 1.1 ? hit() : 0)), 1.0).present, false);
});
