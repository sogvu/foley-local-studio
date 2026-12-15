'use strict';
// Picture-motion check for a contact cue: a landing or a hit shows as fast movement that stops sharply.
// Handheld phone video moves all the time, so each frame difference is taken after the best global shift
// (±3 px on a small grey frame), and a 3-frame median removes single-frame spikes (duplicated or dropped frames).
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

const W = 96;
const DEFAULTS = Object.freeze({ before: 0.75, after: 1.25, searchBefore: 0.25, searchAfter: 1.0, minPeak: 8, peakOverBase: 2.5, dropRatio: 0.5, dropWithin: 0.3, blocks: 4 });

// Mean difference after the best global shift; with blocks > 0, the largest block mean instead, so a small
// subject in a wide shot (a person falling far from the camera) still shows up.
function shiftDiff(a, b, w, h, blocks = 0, out = null) {
  let best = Infinity, bestShift = [0, 0];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    let sum = 0, count = 0;
    for (let y = 4; y < h - 4; y += 2) for (let x = 4; x < w - 4; x += 2) { sum += Math.abs(a[y * w + x] - b[(y + dy) * w + x + dx]); count++; }
    if (sum / count < best) { best = sum / count; bestShift = [dx, dy]; }
  }
  if (out) out.global = best;
  if (!blocks) return best;
  const [dx, dy] = bestShift, cols = blocks, rows = Math.max(1, Math.round(blocks * h / w)), bw = (w - 8) / cols, bh = (h - 8) / rows;
  let top = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let sum = 0, count = 0;
    for (let y = Math.floor(4 + r * bh); y < 4 + (r + 1) * bh; y++) for (let x = Math.floor(4 + c * bw); x < 4 + (c + 1) * bw; x++) { sum += Math.abs(a[y * w + x] - b[(y + dy) * w + x + dx]); count++; }
    if (count) top = Math.max(top, sum / count);
  }
  return top;
}
function median3(values) { return values.map((_, i) => { const s = values.slice(Math.max(0, i - 1), i + 2).sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; }); }
function median(values) { const s = [...values].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; }

// A scene cut changes the whole picture between two frames, even after the best small shift, and only for
// that one frame pair. A fast subject changes part of the picture over several frames.
// global[i] is the whole-frame difference after the best shift between frame i and i+1, at times[i].
const CUT = Object.freeze({ minDiff: 28, overBase: 4 });
function cutsIn(global, times, options = {}) {
  const o = { ...CUT, ...options }, base = median(global), cuts = [];
  for (let i = 0; i < global.length; i++) {
    const v = global[i], prev = global[i - 1] ?? 0, next = global[i + 1] ?? 0;
    if (v >= o.minDiff && v >= o.overBase * Math.max(1, base) && v >= 2 * prev && v >= 2 * next) cuts.push(+times[i].toFixed(3));
  }
  return cuts;
}

// curve[i] is the motion between frame i and i+1, at times[i] (seconds, absolute).
function impactAt(curve, times, cue, options = {}) {
  const o = { ...DEFAULTS, ...options }, smooth = median3(curve), base = median(smooth);
  const threshold = Math.max(o.minPeak, o.peakOverBase * base);
  for (let i = 0; i < smooth.length; i++) {
    if (times[i] < cue - o.searchBefore || times[i] > cue + o.searchAfter) continue;
    // A local peak above the bed of this window ...
    if (smooth[i] < threshold || smooth[i] < (smooth[i - 1] ?? 0) || smooth[i] < (smooth[i + 1] ?? 0)) continue;
    // ... followed shortly by a sharp drop. The fastest frame is the touch-down (checked by eye on a real
    // landing: feet reach the floor at the peak; the drop comes ~0.2 s later as the body stops).
    for (let j = i + 1; j < smooth.length && times[j] - times[i] <= o.dropWithin; j++)
      if (smooth[j] <= smooth[i] * o.dropRatio) return { present: true, time: +times[i].toFixed(3), peak: +smooth[i].toFixed(1), base: +base.toFixed(1) };
  }
  return { present: false, time: null, peak: +Math.max(0, ...smooth).toFixed(1), base: +base.toFixed(1) };
}

async function motionAt(engine, video, cue, options = {}) {
  const o = { ...DEFAULTS, ...options };
  const rate = String(video.fps || '30/1').split('/').map(Number), fps = rate[0] / (rate[1] || 1) || 30;
  const start = Math.max(0, cue - o.before), length = Math.min(video.duration, cue + o.after) - start;
  const h = Math.max(16, Math.round(W * (video.height || 16) / (video.width || 9) / 2) * 2);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-motion-'));
  try {
    const file = path.join(dir, 'f.raw');
    await engine.run(engine.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-ss', String(start), '-t', String(length), '-i', video.path, '-an', '-vf', `scale=${W}:${h},format=gray`, '-f', 'rawvideo', '-threads', '2', '-y', file]);
    const raw = await fs.readFile(file), size = W * h, count = Math.floor(raw.length / size), curve = [], global = [], times = [];
    for (let i = 1; i < count; i++) { const d = {}; curve.push(shiftDiff(raw.subarray((i - 1) * size, i * size), raw.subarray(i * size, (i + 1) * size), W, h, o.blocks, d)); global.push(d.global); times.push(start + i / fps); }
    return { ...impactAt(curve, times, cue, o), cuts: cutsIn(global, times) };
  } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

module.exports = { impactAt, motionAt, cutsIn, DEFAULTS };
