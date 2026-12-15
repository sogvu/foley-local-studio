'use strict';
// Does the clip's own audio already carry a clear sound at a cue? Funny-animal compilations keep
// their original audio as the main layer (docs/sfx-style-guide.md): a bark, a thump or a claw
// click that is already there must not be covered by an added SFX.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

const RATE = 16000, FRAME = 160; // 10 ms frames
const DEFAULTS = Object.freeze({ before: 1.0, after: 0.25, window: 0.1, minPeakDb: -45, minJumpDb: 10, minRiseDb: 6 });

function frameDb(samples) {
  const out = [];
  for (let i = 0; i + FRAME <= samples.length; i += FRAME) {
    let sum = 0; for (let j = i; j < i + FRAME; j++) sum += samples[j] * samples[j];
    out.push(10 * Math.log10(sum / FRAME + 1e-12));
  }
  return out;
}
function median(values) { const s = [...values].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : -120; }

// samples: Float32 mono at 16 kHz; cue: seconds from the start of `samples`.
// A sound counts as present when, within ±window of the cue, the level is loud enough, clearly above
// the bed before it (music, voice-over, room tone) and rises sharply (a transient, not a slow swell).
function transientAt(samples, cue, options = {}) {
  const o = { ...DEFAULTS, ...options }, db = frameDb(samples), at = s => Math.round(s * RATE / FRAME);
  const lo = Math.max(0, at(cue - o.window)), hi = Math.min(db.length - 1, at(cue + o.window));
  const bed = db.slice(0, Math.max(1, at(cue - 0.15)));
  if (hi < lo) return { present: false, peakDb: -120, bedDb: median(bed), riseDb: 0 };
  let peak = -120, rise = 0;
  for (let i = lo; i <= hi; i++) {
    peak = Math.max(peak, db[i]);
    if (i >= 3) rise = Math.max(rise, db[i] - Math.min(db[i - 1], db[i - 2], db[i - 3]));
  }
  const bedDb = median(bed);
  return { present: peak >= o.minPeakDb && peak - bedDb >= o.minJumpDb && rise >= o.minRiseDb, peakDb: +peak.toFixed(1), bedDb: +bedDb.toFixed(1), riseDb: +rise.toFixed(1) };
}

async function originalSoundAt(engine, video, time, options = {}) {
  const o = { ...DEFAULTS, ...options };
  if (!video.hasAudio) return { present: false, skipped: 'no-audio' };
  const start = Math.max(0, time - o.before), length = time - start + o.after;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-orig-'));
  try {
    const file = path.join(dir, 'a.raw');
    await engine.run(engine.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-ss', String(start), '-t', String(length), '-i', video.path, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-y', file]);
    const raw = await fs.readFile(file), samples = new Float32Array(raw.length >> 1);
    for (let i = 0; i < samples.length; i++) samples[i] = raw.readInt16LE(i * 2) / 32768;
    return transientAt(samples, time - start, o);
  } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

module.exports = { transientAt, originalSoundAt, frameDb, RATE, FRAME, DEFAULTS };
