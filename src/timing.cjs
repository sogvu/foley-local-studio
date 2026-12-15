'use strict';
// When does a contact happen? The AI says WHAT happens and roughly when (often the time of a sampled frame).
// The app decides the exact moment from signals it can measure itself, inside a small window around the AI time:
//  1. an onset in the clip's own audio (sample-accurate, the thud/step that is really there, even if quiet),
//  2. the motion peak in the picture (fast movement that stops sharply, see motion.cjs),
//  3. scene cuts, which a cue never crosses: the action belongs to the shot the AI pointed at.
// When nothing qualifies, the AI time is kept. All of this is a heuristic, not proof; cues stay unapproved.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { motionAt } = require('./motion.cjs');
const { frameDb, RATE, FRAME } = require('./original-audio.cjs');

const DEFAULTS = Object.freeze({
  before: 0.35, after: 0.35,   // search window around the AI time (s)
  agree: 0.1,                  // an audio onset this close to the motion peak confirms it
  minRiseDb: 6, minDb: -55, minOverBedDb: 6, // a (possibly quiet) audio onset
  aloneRiseDb: 10, aloneOverBedDb: 10,        // an onset strong enough to move a cue without motion ...
  aloneWindow: 0.15,                          // ... but only this close: a bark or a voice 0.3 s away is not the contact
  pad: 0.6,                    // audio decoded around the AI time (s)
});
const STEP = FRAME / RATE; // 10 ms

// samples: Float32 mono at 16 kHz starting at `start` seconds (absolute). Returns onsets in absolute seconds.
function audioOnsets(samples, start = 0, options = {}) {
  const o = { ...DEFAULTS, ...options }, db = frameDb(samples), out = [];
  if (db.length < 5) return out;
  const sorted = [...db].sort((a, b) => a - b), bed = sorted[Math.floor(sorted.length * 0.3)];
  const rise = db.map((v, i) => i < 3 ? 0 : v - Math.min(db[i - 1], db[i - 2], db[i - 3]));
  for (let i = 3; i < db.length; i++) {
    if (rise[i] < o.minRiseDb || db[i] < o.minDb || db[i] - bed < o.minOverBedDb) continue;
    if (rise[i] < (rise[i - 1] ?? 0) || rise[i] < (rise[i + 1] ?? 0)) continue; // steepest frame of this attack
    if (out.length && i * STEP + start - out[out.length - 1].time < 0.05) continue; // one onset per attack
    // The attack starts in the frame before the steepest rise.
    out.push({ time: +(start + (i - 1) * STEP).toFixed(3), riseDb: +rise[i].toFixed(1), db: +db[i].toFixed(1), overBedDb: +(db[i] - bed).toFixed(1) });
  }
  return out;
}

// Pure decision. cue: AI time. motion: {present, time, peak, base} or null. onsets: [{time, riseDb, overBedDb}]. cuts: [seconds].
function snapTime({ cue, motion = null, onsets = [], cuts = [], duration = Infinity }, options = {}) {
  const o = { ...DEFAULTS, ...options };
  let lo = Math.max(0, cue - o.before), hi = Math.min(duration, cue + o.after);
  // Never cross a scene cut: keep to the shot that holds the AI time.
  for (const c of cuts) { if (c <= cue && c > lo) lo = c; if (c > cue && c < hi) hi = c - 0.001; }
  const inside = t => Number.isFinite(t) && t >= lo && t <= hi;
  const keep = reason => ({ time: cue, from: cue, shift: 0, method: 'ai', reason });
  const moved = (time, method, reason) => ({ time: +time.toFixed(3), from: cue, shift: +(time - cue).toFixed(3), method, reason });
  const heard = onsets.filter(x => inside(x.time));
  const peak = motion?.present && inside(motion.time) ? motion.time : null;
  if (peak !== null) {
    const near = heard.filter(x => Math.abs(x.time - peak) <= o.agree).sort((a, b) => Math.abs(a.time - peak) - Math.abs(b.time - peak))[0];
    if (near) return moved(near.time, 'audio+motion', `Khớp tiếng bật trong âm gốc (${near.riseDb} dB) trùng đỉnh chuyển động.`);
    return moved(peak, 'motion', 'Khớp đỉnh chuyển động trong hình (chuyển động nhanh rồi dừng).');
  }
  const strong = heard.filter(x => x.riseDb >= o.aloneRiseDb && x.overBedDb >= o.aloneOverBedDb && Math.abs(x.time - cue) <= o.aloneWindow);
  if (strong.length === 1) return moved(strong[0].time, 'audio', `Khớp tiếng bật rõ trong âm gốc (${strong[0].riseDb} dB); hình không có đỉnh chuyển động.`);
  if (strong.length > 1) return keep('Âm gốc có nhiều tiếng bật quanh mốc (có thể là nhạc); giữ thời điểm AI.');
  return keep('Không thấy tiếng bật hay đỉnh chuyển động rõ quanh mốc; giữ thời điểm AI.');
}

async function decodeAudio(engine, video, start, length) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-timing-'));
  try {
    const file = path.join(dir, 'a.raw');
    await engine.run(engine.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-ss', String(start), '-t', String(length), '-i', video.path, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-y', file]);
    const raw = await fs.readFile(file), samples = new Float32Array(raw.length >> 1);
    for (let i = 0; i < samples.length; i++) samples[i] = raw.readInt16LE(i * 2) / 32768;
    return samples;
  } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

// Two short FFmpeg reads per cue, one after the other (never in parallel). Any failure keeps the AI time.
async function refineTime(engine, video, cue, options = {}, dependencies = {}) {
  const o = { ...DEFAULTS, ...options };
  let motion = null, onsets = [];
  try { motion = await (dependencies.motion || motionAt)(engine, video, cue, { searchBefore: o.before, searchAfter: o.after }); } catch { motion = null; }
  if (video.hasAudio) try {
    const start = Math.max(0, cue - o.pad), length = Math.min(video.duration, cue + o.pad) - start;
    onsets = dependencies.onsets ? await dependencies.onsets(engine, video, cue) : audioOnsets(await decodeAudio(engine, video, start, length), start, o);
  } catch { onsets = []; }
  return { ...snapTime({ cue, motion, onsets, cuts: motion?.cuts || [], duration: video.duration }, o), cuts: motion?.cuts || [] };
}

module.exports = { audioOnsets, snapTime, refineTime, DEFAULTS };
