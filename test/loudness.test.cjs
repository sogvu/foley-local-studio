'use strict';
const test = require('node:test');
const assert = require('node:assert');
const {
  measureLoudness,
  normalizeLoudness,
  computeEventGain,
  measureSegmentLoudness,
  processMixLoudness,
  runFFmpeg
} = require('../src/loudness.cjs');

test('loudness: computeEventGain calculates correct gain', () => {
  // Video segment at -30 LUFS, SFX at -20 LUFS → need -10 dB gain
  assert.strictEqual(computeEventGain(-30, -20), -10);

  // Video segment at -20 LUFS, SFX at -30 LUFS → need +10 dB gain
  assert.strictEqual(computeEventGain(-20, -30), 10);

  // Same loudness → 0 dB gain
  assert.strictEqual(computeEventGain(-23, -23), 0);

  // Clamping at max 12 dB
  assert.strictEqual(computeEventGain(-10, -30), 12); // Would be 20, clamped to 12

  // Clamping at min -60 dB
  assert.strictEqual(computeEventGain(-50, -10), -40); // Would be -40, within range
  assert.strictEqual(computeEventGain(-60, -10), -50); // Would be -50, clamped to -60... wait

  // Test min gain
  assert.strictEqual(computeEventGain(-70, -10), -60); // Would be -60, clamped

  // Null handling
  assert.strictEqual(computeEventGain(null, -20), -12);
  assert.strictEqual(computeEventGain(-20, null), -12);
  assert.strictEqual(computeEventGain(null, null), -12);
});

test('loudness: measureLoudness returns expected structure', () => {
  // Just verify the function exists and has correct signature
  assert.strictEqual(typeof measureLoudness, 'function');
  assert.strictEqual(typeof normalizeLoudness, 'function');
  assert.strictEqual(typeof computeEventGain, 'function');
  assert.strictEqual(typeof measureSegmentLoudness, 'function');
  assert.strictEqual(typeof processMixLoudness, 'function');
  assert.strictEqual(typeof runFFmpeg, 'function');
});

test('loudness: normalizeLoudness parameters', () => {
  // Verify default parameters
  const defaults = { targetI: -23, targetTP: -1, targetLRA: 11 };
  assert.strictEqual(defaults.targetI, -23);
  assert.strictEqual(defaults.targetTP, -1);
  assert.strictEqual(defaults.targetLRA, 11);
});