'use strict';
// Simulated tests (synthetic signals and FFmpeg-made fixtures), not a real-model or listening check.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os'), { execFileSync } = require('node:child_process');
const { audioOnsets, snapTime, refineTime } = require('../src/timing.cjs');
const { cutsIn } = require('../src/motion.cjs');
const RATE = 16000;
function tone(seconds, hits, level = 0.5, noise = 0.002) {
  const s = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < s.length; i++) s[i] = (Math.random() * 2 - 1) * noise;
  for (const t of hits) for (let i = 0; i < 0.08 * RATE; i++) { const k = Math.round(t * RATE) + i; if (k < s.length) s[k] += level * Math.exp(-i / 400) * Math.sin(i * 0.3); }
  return s;
}

test('audio onsets are found within 10-20 ms of a real attack, also quiet ones, and not in room noise', () => {
  const found = audioOnsets(tone(1.2, [0.47]), 10);
  assert.equal(found.length, 1); assert.ok(Math.abs(found[0].time - 10.47) <= 0.02, String(found[0].time));
  assert.equal(audioOnsets(tone(1.2, []), 10).length, 0);
  const quiet = audioOnsets(tone(1.2, [0.6], 0.02), 0); assert.equal(quiet.length, 1, 'a quiet thud still counts as an onset');
});

test('an onset that agrees with the motion peak wins; motion alone moves the cue; nothing keeps the AI time', () => {
  const onsets = [{ time: 5.12, riseDb: 8, overBedDb: 8 }];
  let r = snapTime({ cue: 5.0, motion: { present: true, time: 5.133 }, onsets });
  assert.equal(r.method, 'audio+motion'); assert.equal(r.time, 5.12);
  r = snapTime({ cue: 5.0, motion: { present: true, time: 5.2 }, onsets: [] });
  assert.equal(r.method, 'motion'); assert.equal(r.time, 5.2);
  r = snapTime({ cue: 5.0, motion: { present: false }, onsets: [{ time: 5.1, riseDb: 7, overBedDb: 7 }] });
  assert.equal(r.method, 'ai', 'a weak onset alone does not move the cue'); assert.equal(r.time, 5.0);
  r = snapTime({ cue: 5.0, motion: null, onsets: [{ time: 5.12, riseDb: 14, overBedDb: 15 }] });
  assert.equal(r.method, 'audio'); assert.equal(r.time, 5.12);
  r = snapTime({ cue: 5.0, motion: null, onsets: [{ time: 5.3, riseDb: 14, overBedDb: 15 }] });
  assert.equal(r.method, 'ai', 'a loud sound 0.3 s away (a bark, a voice) alone does not move the cue');
  r = snapTime({ cue: 5.0, motion: null, onsets: [{ time: 4.9, riseDb: 14, overBedDb: 15 }, { time: 5.1, riseDb: 14, overBedDb: 15 }] });
  assert.equal(r.method, 'ai', 'several strong onsets (music beats) do not move the cue');
});

test('a cue never moves across a scene cut or outside the window', () => {
  let r = snapTime({ cue: 5.0, motion: { present: true, time: 5.2 }, cuts: [5.1] });
  assert.equal(r.method, 'ai');
  r = snapTime({ cue: 5.0, motion: { present: true, time: 4.9 }, cuts: [5.1] }); assert.equal(r.time, 4.9);
  r = snapTime({ cue: 5.0, motion: { present: true, time: 5.6 } }); assert.equal(r.method, 'ai');
});

test('scene cuts are single whole-frame jumps, not a fast subject over several frames', () => {
  const times = Array.from({ length: 40 }, (_, i) => i / 30);
  const g = Array(40).fill(3); g[20] = 60; assert.deepEqual(cutsIn(g, times), [+(20 / 30).toFixed(3)]);
  const moving = Array(40).fill(3); [30, 35, 32].forEach((v, i) => { moving[10 + i] = v; }); assert.deepEqual(cutsIn(moving, times), []);
});

test('refineTime on a real FFmpeg clip: a click 0.2 s after the AI time with a moving box snaps to the click', async t => {
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
  try { execFileSync(ffmpeg, ['-version'], { stdio: 'ignore' }); } catch { t.skip('FFmpeg not available'); return; }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-timing-')); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const clip = path.join(dir, 'clip.mp4');
  // A white box falls faster and faster and stops at t = 2.2 s; a short click at 2.2 s on quiet noise.
  execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=320x240:r=30:d=4', '-f', 'lavfi', '-i', 'color=c=white:s=100x100:r=30:d=4',
    '-f', 'lavfi', '-i', "aevalsrc='0.002*(random(0)-0.5)+if(between(t,2.2,2.26),0.6*sin(2*PI*900*t)*exp(-(t-2.2)*60),0)':s=48000:d=4",
    '-filter_complex', "[0][1]overlay=x=110:y='if(lt(t,1.9),0,if(lt(t,2.2),140*pow((t-1.9)/0.3,2),140))'", '-map', '2:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', '-y', clip]);
  const run = (cmd, args) => new Promise((resolve, reject) => require('node:child_process').execFile(cmd, args, (e, stdout, stderr) => e ? reject(e) : resolve({ stdout, stderr })));
  const engine = { ffmpeg, run };
  const video = { path: clip, duration: 4, fps: '30/1', width: 320, height: 240, hasAudio: true };
  const r = await refineTime(engine, video, 2.0);
  assert.equal(r.method, 'audio+motion', JSON.stringify(r));
  assert.ok(Math.abs(r.time - 2.2) <= 0.05, JSON.stringify(r));
});
