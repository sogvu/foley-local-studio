'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const utils = require('../src/utils.cjs');
const loudness = require('../src/loudness.cjs');
const audio = require('../src/audio-features.cjs');
const onset = require('../src/onset.cjs');
const embeddings = require('../src/embedding-search.cjs');

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';

const createdDirs = [];

async function tempDir(name) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `foley-test-${name}-`));
  createdDirs.push(dir);
  return dir;
}

// Xóa mọi thư mục tạm sau khi file test kết thúc, kể cả khi test thất bại.
after(async () => {
  await Promise.all(createdDirs.map(dir => fs.rm(dir, { recursive: true, force: true }).catch(() => {})));
});

function ffmpegOrThrow(args) {
  const result = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args], { encoding: 'utf8' });
  assert.strictEqual(result.status, 0, result.stderr);
}

function makeTone(file) {
  ffmpegOrThrow(['-f', 'lavfi', '-i', 'sine=frequency=1000:duration=2:sample_rate=48000', '-ac', '2', '-c:a', 'pcm_s24le', file]);
  return file;
}

// --- runFFmpeg: tham số timeout ---

test('runFFmpeg rejects a bare numeric timeout instead of silently dropping it', async () => {
  await assert.rejects(utils.runFFmpeg(FFMPEG, ['-version'], 30000), TypeError);
});

test('runFFmpeg enforces the timeout given in the options object', async () => {
  const started = Date.now();
  await assert.rejects(
    utils.runFFmpeg(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], { timeout: 300 }),
    /vượt thời gian chờ/
  );
  assert.ok(Date.now() - started < 3000, 'the child must be stopped near the deadline');
});

// --- cache và file tạm ---

test('shared cache directories live under dataDir/cache, matching the released layout', async () => {
  const dataDir = await tempDir('cache');
  const dir = await utils.ensureCacheDir(dataDir, 'embeddings');
  assert.strictEqual(dir, path.join(dataDir, 'cache', 'embeddings'));
  assert.strictEqual(embeddings.cacheDir(dataDir), dir);
  assert.strictEqual(audio.cacheDir(dataDir), path.join(dataDir, 'cache', 'audio-features'));
  assert.ok((await fs.stat(dir)).isDirectory());
});

test('atomicJson leaves no temp file behind when the final rename fails', async () => {
  const dir = await tempDir('atomic');
  const target = path.join(dir, 'target');
  await fs.mkdir(target); // đổi tên file lên một thư mục sẽ thất bại
  await assert.rejects(utils.atomicJson(target, { a: 1 }));
  assert.deepStrictEqual(await fs.readdir(dir), ['target']);
});

test('withTempDir removes its directory even when the callback throws', async () => {
  let seen;
  await assert.rejects(
    utils.withTempDir('foley-test-wt-', async (dir) => {
      seen = dir;
      await fs.writeFile(path.join(dir, 'x.wav'), 'x');
      throw new Error('boom');
    }),
    /boom/
  );
  await assert.rejects(fs.stat(seen), { code: 'ENOENT' });
});

test('measureSegmentLoudness writes no temp file next to the source media', async () => {
  const dir = await tempDir('segment');
  const video = makeTone(path.join(dir, 'source.wav'));
  const before = (await fs.readdir(dir)).sort();
  const result = await loudness.measureSegmentLoudness(FFMPEG, video, 0, 1);
  assert.ok(Number.isFinite(result.integrated), 'integrated loudness should be measured');
  assert.deepStrictEqual((await fs.readdir(dir)).sort(), before);
});

test('crossCorrelationOnset is disabled and touches no files', async () => {
  const result = await onset.crossCorrelationOnset(FFMPEG, '/nonexistent/video.mp4', '/nonexistent/sfx.wav', 1, 5);
  assert.strictEqual(result, null);
});

// --- đo đặc tính và loudness ---

test('parseEbur128Summary reads integrated, threshold, LRA and true peak', () => {
  const summary = [
    '[Parsed_ebur128_0 @ 0x1] Summary:',
    '',
    '  Integrated loudness:',
    '    I:         -28.6 LUFS',
    '    Threshold: -38.6 LUFS',
    '',
    '  Loudness range:',
    '    LRA:         0.0 LU',
    '    Threshold:   0.0 LUFS',
    '',
    '  True peak:',
    '    Peak:      -18.6 dBFS'
  ].join('\n');
  assert.deepStrictEqual(loudness.parseEbur128Summary(summary), {
    integrated: -28.6, threshold: -38.6, lra: 0, truePeak: -18.6
  });
});

test('parseEbur128Summary returns nulls for missing or -inf fields', () => {
  assert.deepStrictEqual(loudness.parseEbur128Summary('no summary here'), {
    integrated: null, threshold: null, lra: null, truePeak: null
  });
  assert.strictEqual(loudness.parseEbur128Summary('Integrated loudness:\n    I:  -inf LUFS').integrated, null);
});

test('extractAudioFeatures measures the centroid of a 1 kHz tone near 1 kHz', async () => {
  const dir = await tempDir('tone');
  const file = makeTone(path.join(dir, 'tone.wav'));
  const features = await audio.extractAudioFeatures(FFMPEG, file);
  assert.ok(Math.abs(features.spectralCentroid - 1000) < 150, `centroid was ${features.spectralCentroid}`);
  assert.ok(Number.isFinite(features.rms) && features.rms < 0, 'RMS is reported in dB');
  assert.ok(Number.isFinite(features.loudness), 'integrated loudness is measured');
  assert.strictEqual(features.mfcc, null);
});

test('spectralFluxOnset finds a sudden click and reports a flux-based onset', async () => {
  const dir = await tempDir('click');
  const file = path.join(dir, 'click.wav');
  // Im lặng 1 giây rồi một tiếng gõ có tắt dần.
  ffmpegOrThrow([
    '-f', 'lavfi',
    '-i', "aevalsrc='if(lt(t,1),0,sin(2*PI*2000*t)*exp(-40*(t-1)))':d=2:s=48000",
    '-ac', '1', '-c:a', 'pcm_s24le', file
  ]);
  const result = await onset.spectralFluxOnset(FFMPEG, file);
  assert.strictEqual(result.method, 'spectral-flux');
  assert.ok(result.offset >= 0.9 && result.offset <= 1.2, `onset was ${result.offset}`);
});
