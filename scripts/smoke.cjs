'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { Engine, searchLibrary, id } = require('../src/core.cjs');
const { makeDemo } = require('../src/demo.cjs');
const binaries = require('../src/binaries.cjs').paths();
const root = path.resolve(__dirname, '..', 'test-output');
async function main() {
  const engine = new Engine({ dataDir: path.join(root, 'data'), ...binaries, onProgress: p => console.log(p.message) });
  await engine.init();
  const demo = await engine.job(() => makeDemo(engine, path.join(root, 'media tiếng Việt & spaces')));
  const before = await fs.readFile(demo.hit);
  await fs.writeFile(path.join(demo.library, 'broken.wav'), 'broken audio');
  const scan = await engine.job(() => engine.scan(demo.library));
  assert.equal(scan.count, 2); assert.equal(scan.errors.length, 1);
  const hit = searchLibrary(engine.library, 'va chạm')[0], splash = searchLibrary(engine.library, 'nước')[0];
  assert.equal(hit.path, demo.hit); assert.equal(splash.path, demo.splash);
  const video = await engine.job(() => engine.video(demo.video));
  assert.equal(video.hasAudio, false); assert.equal(video.duration, 6); assert.equal(video.thumbnails.length, 8);
  const events = [{ id: 'impact', time: 2, sfxId: hit.id, layer: 'sfx', gainDb: -6, trimIn: .03, duration: .3, fadeMs: 5 }, { id: 'splash', time: 4, sfxId: splash.id, layer: 'foley', gainDb: -9, trimIn: 0, duration: .8, fadeMs: 10 }];
  const result = await engine.job(() => engine.export(video, events, path.join(root, 'export'), {}));
  for (const stem of result.stems) {
    const p = await engine.probe(stem.path); assert.equal(p.channels, 2); assert.equal(p.sampleRate, 48000); assert.equal(p.audioCodec, 'pcm_s24le'); assert.ok(Math.abs(p.duration - 6) < 1 / 48000 + 1e-6);
  }
  // Analyze decoded samples rather than trusting generated metadata.
  const raw = path.join(root, 'sfx.f32');
  await engine.run(engine.ffmpeg, ['-v', 'error', '-i', result.stems[2].path, '-f', 'f32le', '-ac', '1', '-y', raw]);
  const b = await fs.readFile(raw);
  function peak(start, end) { let max = 0; for (let i = Math.floor(start * 48000); i < Math.min(b.length / 4, Math.floor(end * 48000)); i++) max = Math.max(max, Math.abs(b.readFloatLE(i * 4))); return max; }
  assert.equal(peak(0, 1.99), 0); assert.ok(peak(2.01, 2.25) > .01); assert.equal(peak(2.31, 6), 0);
  const foleyRaw = path.join(root, 'foley.f32'); await engine.run(engine.ffmpeg, ['-v', 'error', '-i', result.stems[1].path, '-f', 'f32le', '-ac', '1', '-y', foleyRaw]);
  const foleyBytes = await fs.readFile(foleyRaw); assert.equal(foleyBytes.readFloatLE(3 * 48000 * 4), 0); assert.ok(Math.abs(foleyBytes.readFloatLE(Math.round(4.2 * 48000) * 4)) > 1e-5);
  assert.deepEqual(await fs.readFile(demo.hit), before);
  // Exercise batching across 24 inputs, overlapping effects, and tail clipping.
  const many = Array.from({ length: 26 }, (_, i) => ({ ...events[0], id: `overlap-${i}`, time: i === 25 ? 5.9 : .5, trimIn: 0, duration: .4, gainDb: 6 }));
  const batched = await engine.job(() => engine.export(video, many, path.join(root, 'batch'), { keepOriginal: false }));
  const check = await engine.run(engine.ffmpeg, ['-hide_banner', '-i', batched.stems[2].path, '-af', 'volumedetect', '-f', 'null', '-']);
  const maxDb = Number(/max_volume: ([\d.-]+) dB/.exec(check.stderr)?.[1]); assert.ok(maxDb <= -.9 && maxDb >= -1.2, `peak ${maxDb}`);
  // Verify original audio offset remains aligned to the first video frame.
  const offsetVideo = path.join(root, 'offset.mp4');
  await engine.run(engine.ffmpeg, ['-v', 'error', '-i', demo.video, '-itsoffset', '1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3:sample_rate=48000', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-y', offsetVideo]);
  const originalMeta = await engine.job(() => engine.video(offsetVideo));
  const originalResult = await engine.job(() => engine.export(originalMeta, [], path.join(root, 'original'), { keepOriginal: true }));
  const offsetRaw = path.join(root, 'offset.f32'); await engine.run(engine.ffmpeg, ['-v', 'error', '-i', originalResult.stems[0].path, '-f', 'f32le', '-ac', '1', '-y', offsetRaw]);
  const offsetBytes = await fs.readFile(offsetRaw); let early = 0, late = 0;
  for (let i = 0; i < .85 * 48000; i++) early = Math.max(early, Math.abs(offsetBytes.readFloatLE(i * 4)));
  for (let i = Math.round(1.1 * 48000); i < Math.round(1.2 * 48000); i++) late = Math.max(late, Math.abs(offsetBytes.readFloatLE(i * 4)));
  assert.equal(early, 0); assert.ok(late > .01);
  const cuts = await engine.job(() => engine.scenes(video)); assert.deepEqual(cuts.silence, [{ start: 0, end: 6 }]);
  const audition = await engine.job(() => engine.audition(hit.id)); assert.equal((await engine.probe(audition.path)).audioCodec, 'pcm_s16le');
  await engine.job(() => engine.tags(hit.id, 'tiếng va chạm được duyệt'));
  const restarted = new Engine({ dataDir: engine.dataDir, ...binaries }); await restarted.init(); assert.equal(restarted.library.find(a => a.id === hit.id).tags, 'tiếng va chạm được duyệt');
  const cancellation = engine.job(() => engine.run(engine.ffmpeg, ['-v', 'error', '-re', '-f', 'lavfi', '-i', 'anullsrc', '-t', '30', '-f', 'null', '-']));
  setTimeout(() => engine.cancel(), 200); await assert.rejects(cancellation, /hủy/); assert.equal(engine.busy, false); assert.equal(engine.cancelled, false);
  await engine.job(() => engine.probe(demo.hit));
  await assert.rejects(engine.job(() => engine.export(video, [{ ...events[0], sfxId: 'missing' }], root)), /chưa chọn/);
  const summary = { ok: true, checks: ['scan and corrupt-file recovery', 'Vietnamese keyword lookup', 'Unicode paths', 'video metadata and 8 thumbnails', 'stereo PCM24 48k exact duration', 'SFX onset and trim timing', 'independent Foley stem', '26 overlapping events in batches and limiter', 'source unchanged', 'delayed original audio alignment', 'scene/silence scan', 'audition transcode', 'catalog persistence', 'cancellation and subsequent task', 'missing source validation'], output: result.output, xmlImportVerified: false, localVisionVerified: false };
  await fs.writeFile(path.join(root, 'verification.json'), JSON.stringify(summary, null, 2)); console.log(JSON.stringify(summary, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
