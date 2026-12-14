'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os');
const { Engine } = require('../src/core.cjs'), binaries = require('../src/binaries.cjs').paths();

test('renderCues writes one trimmed stereo 24-bit/48 kHz WAV per cue with gain baked in', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-cues-')); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const engine = new Engine({ dataDir: path.join(dir, 'data'), ...binaries }); await engine.init();
  const source = path.join(dir, 'tone.wav');
  await engine.run(engine.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3:sample_rate=44100', '-ac', '1', '-y', source]);
  engine.library.push({ id: 'tone', name: 'tone.wav', path: source, duration: 3, size: 1 });
  const video = { duration: 10 };
  const result = await engine.renderCues(video, [
    { id: 'a', sfxId: 'tone', time: 1.25, trimIn: .5, duration: .8, gainDb: -6, fadeMs: 20, layer: 'foley', query: 'bước chân trên thảm' },
    { id: 'b', sfxId: 'tone', time: 4, trimIn: 0, duration: 2, gainDb: -18, fadeMs: 20, layer: 'sfx', query: 'impact' }
  ], path.join(dir, 'out'));
  assert.equal(result.cues.length, 2);
  assert.match(path.basename(result.cues[0].file), /^001_foley_1\.250s_buoc-chan-tren-tham\.wav$/);
  const peaks = [];
  for (const cue of result.cues) {
    const p = await engine.probe(cue.file);
    assert.deepEqual([p.channels, p.sampleRate, p.audioCodec], [2, 48000, 'pcm_s24le']);
    assert.ok(Math.abs(p.duration - cue.duration) < 0.01, `duration ${p.duration} vs ${cue.duration}`);
    const { stderr } = await engine.run(engine.ffmpeg, ['-hide_banner', '-i', cue.file, '-af', 'volumedetect', '-f', 'null', '-']);
    peaks.push(Number(/max_volume: (-?[\d.]+) dB/.exec(stderr)[1]));
  }
  assert.ok(Math.abs((peaks[0] - peaks[1]) - 12) < 1.5, 'gain difference is baked into the files: ' + peaks.join(' / '));
  await assert.rejects(engine.renderCues(video, [{ id: 'x', sfxId: 'missing', time: 1 }], path.join(dir, 'out')), /chưa chọn SFX/);
});
