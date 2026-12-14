'use strict';
// Chấm điểm đánh giá AI chọn hành động. Không gọi mạng, không đọc media; chỉ làm việc trên nhãn và dự đoán.
// Quy ước: nhãn phải đầy đủ cho mỗi clip. Dự đoán không khớp mốc nào đều tính là dương tính giả.

const CATEGORIES = new Set(['contact', 'silent', 'mixed']);
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function fail(message) {
  throw new Error(`Manifest không hợp lệ: ${message}`);
}

function validateWindow(window, duration, where) {
  if (!window || typeof window !== 'object') fail(`${where} phải là object {start, end}`);
  const { start, end } = window;
  if (!Number.isFinite(start) || !Number.isFinite(end)) fail(`${where} thiếu start/end số`);
  if (start < 0 || end <= start || end > duration + 1e-6) fail(`${where} nằm ngoài clip hoặc end <= start`);
}

// Kiểm tra và chuẩn hóa manifest. Trả về bản sao đã chuẩn hóa.
function validateManifest(manifest) {
  if (!manifest || typeof manifest !== 'object') fail('gốc phải là object');
  if (manifest.version !== 1) fail('version phải là 1');
  if (!Array.isArray(manifest.clips) || manifest.clips.length === 0) fail('clips phải là mảng không rỗng');
  const seen = new Set();
  const clips = manifest.clips.map((clip, index) => {
    const where = `clips[${index}]`;
    if (!clip || typeof clip !== 'object') fail(`${where} phải là object`);
    if (typeof clip.id !== 'string' || !ID_PATTERN.test(clip.id)) fail(`${where}.id chỉ gồm chữ, số, "_" hoặc "-"`);
    if (seen.has(clip.id)) fail(`id trùng: ${clip.id}`);
    seen.add(clip.id);
    if (typeof clip.path !== 'string' || !clip.path.trim()) fail(`${clip.id}: thiếu path`);
    if (!Number.isFinite(clip.duration) || clip.duration <= 0) fail(`${clip.id}: duration phải > 0`);
    if (!CATEGORIES.has(clip.category)) fail(`${clip.id}: category phải là contact, silent hoặc mixed`);
    const events = Array.isArray(clip.events) ? clip.events : fail(`${clip.id}: events phải là mảng`);
    events.forEach((event, i) => validateWindow(event, clip.duration, `${clip.id}.events[${i}]`));
    const negatives = clip.negatives === undefined ? [] : clip.negatives;
    if (!Array.isArray(negatives)) fail(`${clip.id}: negatives phải là mảng`);
    negatives.forEach((window, i) => validateWindow(window, clip.duration, `${clip.id}.negatives[${i}]`));
    if (clip.category === 'contact' && events.length === 0) fail(`${clip.id}: clip contact cần ít nhất một mốc`);
    if (clip.category === 'silent' && events.length > 0) fail(`${clip.id}: clip silent không được có mốc`);
    return {
      id: clip.id,
      path: clip.path,
      duration: clip.duration,
      category: clip.category,
      events: events.map(e => ({ start: e.start, end: e.end, note: String(e.note || '') })),
      negatives: negatives.map(w => ({ start: w.start, end: w.end, note: String(w.note || '') }))
    };
  });
  return { version: 1, clips };
}

// Khoảng cách từ một thời điểm đến cửa sổ [start, end]; 0 nếu nằm trong cửa sổ.
function distanceToWindow(time, window) {
  if (time < window.start) return window.start - time;
  if (time > window.end) return time - window.end;
  return 0;
}

function inAnyWindow(time, windows, tolerance = 0) {
  return windows.some(w => time >= w.start - tolerance && time <= w.end + tolerance);
}

// Ghép tham lam: mỗi nhãn nhận dự đoán gần nhất trong cửa sổ (mở rộng tolerance), mỗi dự đoán chỉ dùng một lần.
function matchClip(predictions, labels, tolerance = 0.5) {
  const used = new Set();
  const matches = [];
  const missed = [];
  const ordered = [...labels].sort((a, b) => a.start - b.start);
  for (const label of ordered) {
    let best = -1, bestDistance = Infinity;
    predictions.forEach((prediction, index) => {
      if (used.has(index) || !Number.isFinite(prediction.time)) return;
      const distance = distanceToWindow(prediction.time, label);
      if (distance <= tolerance && distance < bestDistance) { best = index; bestDistance = distance; }
    });
    if (best === -1) { missed.push(label); continue; }
    used.add(best);
    const prediction = predictions[best];
    matches.push({ label, prediction, error: prediction.time - label.start });
  }
  const unmatched = predictions.filter((_, index) => !used.has(index));
  return { matches, missed, unmatched, matchedIndices: [...used] };
}

// Chấm một clip. Dự đoán không khớp là dương tính giả; nếu rơi vào cửa sổ negatives thì ghi thêm forbiddenHits.
function scoreClip(clip, predictions, { tolerance = 0.5 } = {}) {
  const { matches, missed, unmatched, matchedIndices } = matchClip(predictions, clip.events, tolerance);
  const forbiddenHits = unmatched.filter(p => inAnyWindow(p.time, clip.negatives, tolerance));
  const matchedSet = new Set(matchedIndices);
  return {
    id: clip.id,
    annotated: predictions.map((p, i) => ({ ...p, matched: matchedSet.has(i) })),
    category: clip.category,
    duration: clip.duration,
    labeled: clip.events.length,
    predicted: predictions.length,
    matched: matches.length,
    missed: missed.length,
    falsePositives: unmatched.length,
    forbiddenHits: forbiddenHits.length,
    timingErrors: matches.map(m => m.error),
    matchedDetail: matches.map(m => ({ start: m.label.start, end: m.label.end, time: m.prediction.time, error: m.error })),
    missedDetail: missed.map(l => ({ start: l.start, end: l.end, note: l.note })),
    falsePositiveTimes: unmatched.map(p => p.time)
  };
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

// Tổng hợp các kết quả clip. Ngưỡng đề xuất chỉ để so sánh, chưa phải tiêu chí đã được thống nhất.
function aggregate(results, targets = PROPOSED_TARGETS) {
  const contact = results.filter(r => r.labeled > 0);
  const silent = results.filter(r => r.labeled === 0);
  const labeled = sum(contact, 'labeled');
  const matched = sum(contact, 'matched');
  const predicted = sum(results, 'predicted');
  const falsePositives = sum(results, 'falsePositives');
  const absErrors = results.flatMap(r => r.timingErrors.map(Math.abs));
  const silentMinutes = silent.reduce((total, r) => total + r.duration / 60, 0);
  const silentPredicted = sum(silent, 'predicted');
  const metrics = {
    clips: results.length,
    contactClips: contact.length,
    silentClips: silent.length,
    labeledEvents: labeled,
    matchedEvents: matched,
    recall: labeled ? matched / labeled : null,
    predictedEvents: predicted,
    falsePositives,
    precision: predicted ? (predicted - falsePositives) / predicted : null,
    forbiddenHits: sum(results, 'forbiddenHits'),
    medianAbsTimingError: median(absErrors),
    p90AbsTimingError: percentile(absErrors, 90),
    silentFalsePositivesPerMinute: silentMinutes ? silentPredicted / silentMinutes : null
  };
  const checks = {
    recall: metrics.recall !== null && metrics.recall >= targets.recallMin,
    precision: metrics.precision !== null && metrics.precision >= targets.precisionMin,
    timing: metrics.medianAbsTimingError !== null && metrics.medianAbsTimingError <= targets.medianAbsTimingErrorMaxSec,
    silent: metrics.silentFalsePositivesPerMinute === null || metrics.silentFalsePositivesPerMinute <= targets.silentFalsePositivesPerMinuteMax
  };
  return { metrics, targets, checks, note: 'Ngưỡng là đề xuất để thảo luận. Chưa có nghe duyệt chất lượng âm thanh.' };
}

function sum(rows, key) {
  return rows.reduce((total, row) => total + (row[key] || 0), 0);
}

const PROPOSED_TARGETS = Object.freeze({
  recallMin: 0.8,
  precisionMin: 0.7,
  medianAbsTimingErrorMaxSec: 0.25,
  silentFalsePositivesPerMinuteMax: 0.5
});

// Bảng để nghe duyệt. Cột điểm để trống cho người nghe điền.
function listeningSheet(results) {
  const header = ['clip_id', 'time_seconds', 'query', 'confidence', 'matched_label', 'rating_sfx_fit_1_5', 'rating_timing_1_5', 'notes'];
  const rows = [header];
  for (const result of results) {
    for (const p of result.annotated) {
      rows.push([result.id, p.time, p.query || '', p.confidence ?? '', p.matched ? 'yes' : 'no', '', '', '']);
    }
  }
  return rows.map(row => row.map(csvCell).join(',')).join('\n') + '\n';
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

module.exports = {
  validateManifest,
  distanceToWindow,
  matchClip,
  scoreClip,
  aggregate,
  listeningSheet,
  median,
  percentile,
  PROPOSED_TARGETS
};
