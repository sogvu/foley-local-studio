'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { audioFeatures } = require('../src/audio-features.cjs');

const FIXTURE_DIR = path.join(__dirname, 'fixtures');
const FIXTURE_WAV = path.join(FIXTURE_DIR, 'test-tone.wav');

// Create a simple test WAV file for testing
async function createTestWav() {
  await fs.mkdir(FIXTURE_DIR, { recursive: true });
  // Generate a simple 1kHz tone WAV using ffmpeg
  const { spawn } = require('node:child_process');
  return new Promise((resolve, reject) => {
    const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
    const child = spawn(ffmpeg, [
      '-v', 'error',
      '-f', 'lavfi',
      '-i', 'sine=frequency=1000:duration=2:sample_rate=48000',
      '-c:a', 'pcm_s24le',
      '-ar', '48000',
      '-ac', '2',
      '-y', FIXTURE_WAV
    ], { windowsHide: true });
    child.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg failed with code ${code}`));
    });
    child.on('error', reject);
  });
}

test.before(async () => {
  try {
    await createTestWav();
  } catch (e) {
    console.warn('Could not create test WAV:', e.message);
  }
});

test('audio-features: extractAudioFeatures returns expected feature structure', async () => {
  const { extractAudioFeatures } = await import('../src/audio-features.cjs');
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';

  try {
    const features = await extractAudioFeatures(ffmpeg, FIXTURE_WAV);

    assert.ok(features, 'Features object should exist');
    assert.ok(typeof features.spectralCentroid === 'number', 'spectralCentroid should be a number');
    assert.ok(typeof features.rms === 'number', 'rms should be a number');
    assert.strictEqual(features.zcr, null, 'zcr is not measured yet and must stay null');
    assert.ok(typeof features.spectralFlux === 'number', 'spectralFlux should be a number');
    assert.strictEqual(features.mfcc, null, 'mfcc must stay null until a real MFCC is implemented');
    assert.ok(typeof features.loudness === 'number' || features.loudness === null, 'loudness should be number or null');
    assert.ok(typeof features.truePeak === 'number' || features.truePeak === null, 'truePeak should be number or null');
    assert.ok(typeof features.lra === 'number' || features.lra === null, 'lra should be number or null');
  } catch (e) {
    if (e.message.includes('ENOENT') || e.message.includes('ffmpeg')) {
      console.warn('Skipping: ffmpeg not available');
      return;
    }
    throw e;
  }
});

test('audio-features: cosineSimilarity computes correctly', () => {
  const { cosineSimilarity } = require('../src/audio-features.cjs');

  // Identical vectors
  assert.strictEqual(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1);

  // Orthogonal vectors
  assert.strictEqual(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0);

  // Opposite vectors
  assert.strictEqual(cosineSimilarity([1, 0, 0], [-1, 0, 0]), -1);

  // Different lengths
  assert.strictEqual(cosineSimilarity([1, 2], [1, 2, 3]), 0);

  // Null/undefined
  assert.strictEqual(cosineSimilarity(null, [1, 2, 3]), 0);
  assert.strictEqual(cosineSimilarity([1, 2, 3], null), 0);
});

test('audio-features: mfccSimilarity uses cosineSimilarity', () => {
  const { mfccSimilarity } = require('../src/audio-features.cjs');

  assert.strictEqual(mfccSimilarity([1, 0, 0], [1, 0, 0]), 1);
  assert.strictEqual(mfccSimilarity([1, 0, 0], [0, 1, 0]), 0);
});

test('audio-features: cacheKey generates consistent keys', () => {
  const { cacheKey } = require('../src/audio-features.cjs');

  const key1 = cacheKey('/path/file.wav', 1000, 1234567890);
  const key2 = cacheKey('/path/file.wav', 1000, 1234567890);
  const key3 = cacheKey('/path/file.wav', 2000, 1234567890);

  assert.strictEqual(key1, key2, 'Same inputs should produce same key');
  assert.notStrictEqual(key1, key3, 'Different size should produce different key');
  assert.ok(key1.length === 64, 'Key should be 64-char hex (sha256)');
});

test('audio-features: cacheDir returns correct path', () => {
  const { cacheDir } = require('../src/audio-features.cjs');

  const dir = cacheDir('/data/dir');
  assert.ok(dir.endsWith(path.join('cache', 'audio-features')), 'Cache dir should end with cache/audio-features');
});

test('audio-features: version v2 marks the measured feature set', () => {
  const audioFeatures = require('../src/audio-features.cjs');
  assert.strictEqual(audioFeatures.AUDIO_FEATURES_VERSION, 'v2');
});

test('audio-features: parseSpectralMetadata averages finite centroid and flux values', () => {
  const { parseSpectralMetadata } = require('../src/audio-features.cjs');
  const stdout = [
    'frame:0    pts:0       pts_time:0',
    'lavfi.aspectralstats.1.centroid=1000',
    'lavfi.aspectralstats.1.flux=0.2',
    'frame:1    pts:1024    pts_time:0.02',
    'lavfi.aspectralstats.1.centroid=3000',
    'lavfi.aspectralstats.1.flux=nan',
    ''
  ].join('\n');
  const result = parseSpectralMetadata(stdout);
  assert.strictEqual(result.spectralCentroid, 2000);
  assert.strictEqual(result.spectralFlux, 0.2);
});

test('audio-features: parseAstatsOverall reads overall RMS and peak in dB', () => {
  const { parseAstatsOverall } = require('../src/audio-features.cjs');
  const stderr = [
    '[Parsed_astats_0 @ 0x1] Overall',
    '[Parsed_astats_0 @ 0x1] Peak level dB: -18.621234',
    '[Parsed_astats_0 @ 0x1] RMS level dB: -31.250338'
  ].join('\n');
  assert.deepStrictEqual(parseAstatsOverall(stderr), { rms: -31.250338, peakDb: -18.621234 });
});