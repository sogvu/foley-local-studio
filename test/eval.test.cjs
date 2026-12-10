'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ev = require('../src/eval.cjs');

const clipContact = {
  id: 'door-01', path: 'ignored.mp4', duration: 12, category: 'contact',
  events: [{ start: 3.0, end: 3.6, note: 'cửa đóng' }, { start: 7.0, end: 7.4 }],
  negatives: [{ start: 9.5, end: 12, note: 'con mèo nhìn' }]
};
const clipSilent = { id: 'quiet-01', path: 'x.mp4', duration: 60, category: 'silent', events: [], negatives: [] };

test('validateManifest accepts a well-formed manifest and normalizes it', () => {
  const m = ev.validateManifest({ version: 1, clips: [clipContact, clipSilent] });
  assert.equal(m.clips.length, 2);
  assert.equal(m.clips[0].events[0].note, 'cửa đóng');
});

test('validateManifest rejects bad versions, ids, windows and category rules', () => {
  const base = { version: 1, clips: [clipContact] };
  assert.throws(() => ev.validateManifest({ ...base, version: 2 }), /version/);
  assert.throws(() => ev.validateManifest({ version: 1, clips: [] }), /không rỗng/);
  assert.throws(() => ev.validateManifest({ version: 1, clips: [{ ...clipContact, id: 'bad id!' }] }), /id/);
  assert.throws(() => ev.validateManifest({ version: 1, clips: [clipContact, clipContact] }), /trùng/);
  assert.throws(() => ev.validateManifest({ version: 1, clips: [{ ...clipContact, events: [{ start: 11, end: 13 }] }] }), /nằm ngoài/);
  assert.throws(() => ev.validateManifest({ version: 1, clips: [{ ...clipContact, events: [{ start: 2, end: 2 }] }] }), /nằm ngoài|end <= start/);
  assert.throws(() => ev.validateManifest({ version: 1, clips: [{ ...clipContact, events: [] }] }), /ít nhất một mốc/);
  assert.throws(() => ev.validateManifest({ version: 1, clips: [{ ...clipSilent, events: [{ start: 1, end: 2 }] }] }), /silent/);
  assert.throws(() => ev.validateManifest({ version: 1, clips: [{ ...clipContact, category: 'other' }] }), /category/);
});

test('matchClip pairs each label with its nearest prediction inside tolerance', () => {
  const r = ev.matchClip([{ time: 3.2 }, { time: 8.0 }, { time: 20 }], clipContact.events, 0.5);
  assert.equal(r.matches.length, 1);
  assert.equal(r.matches[0].prediction.time, 3.2);
  assert.ok(Math.abs(r.matches[0].error - 0.2) < 1e-9);
  assert.equal(r.missed.length, 1);
  assert.equal(r.missed[0].start, 7.0);
  assert.equal(r.unmatched.length, 2);
});

test('matchClip uses each prediction at most once', () => {
  const labels = [{ start: 3, end: 3.6 }, { start: 3.4, end: 4 }];
  const r = ev.matchClip([{ time: 3.3 }], labels, 0.5);
  assert.equal(r.matches.length, 1);
  assert.equal(r.missed.length, 1);
});

test('scoreClip counts false positives and forbidden hits separately', () => {
  const preds = [{ time: 3.1, query: 'door' }, { time: 7.2 }, { time: 10.5, query: 'cat' }, { time: 30 }];
  const s = ev.scoreClip(clipContact, preds, { tolerance: 0.5 });
  assert.equal(s.matched, 2);
  assert.equal(s.missed, 0);
  assert.equal(s.falsePositives, 2);
  assert.equal(s.forbiddenHits, 1);
  assert.deepEqual(s.annotated.map(p => p.matched), [true, true, false, false]);
});

test('scoreClip with no predictions misses every label', () => {
  const s = ev.scoreClip(clipContact, [], {});
  assert.equal(s.missed, 2);
  assert.equal(s.predicted, 0);
});

test('aggregate computes recall, precision, timing and silent false-positive rate', () => {
  const results = [
    ev.scoreClip(clipContact, [{ time: 3.1 }, { time: 7.1 }], {}),          // 2/2 đúng, lệch 0.1 và 0.1
    ev.scoreClip(clipSilent, [{ time: 10 }, { time: 40 }], {}),              // 2 dương tính giả trong 1 phút
  ];
  const a = ev.aggregate(results);
  assert.equal(a.metrics.recall, 1);
  assert.equal(a.metrics.labeledEvents, 2);
  assert.equal(a.metrics.predictedEvents, 4);
  assert.equal(a.metrics.falsePositives, 2);
  assert.equal(a.metrics.precision, 0.5);
  assert.ok(Math.abs(a.metrics.medianAbsTimingError - 0.1) < 1e-9);
  assert.equal(a.metrics.silentFalsePositivesPerMinute, 2);
  assert.equal(a.checks.recall, true);
  assert.equal(a.checks.precision, false);
  assert.equal(a.checks.silent, false);
});

test('aggregate reports null rather than zero when a denominator is empty', () => {
  const a = ev.aggregate([ev.scoreClip(clipSilent, [], {})]);
  assert.equal(a.metrics.recall, null);
  assert.equal(a.metrics.precision, null);
  assert.equal(a.metrics.silentFalsePositivesPerMinute, 0);
  assert.equal(a.checks.recall, false);
  assert.equal(a.checks.silent, true);
});

test('listeningSheet writes a CSV with blank rating columns and escapes commas', () => {
  const s = ev.scoreClip(clipContact, [{ time: 3.1, query: 'door, wood "old"', confidence: 0.9 }], {});
  const csv = ev.listeningSheet([s]);
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'clip_id,time_seconds,query,confidence,matched_label,rating_sfx_fit_1_5,rating_timing_1_5,notes');
  assert.equal(lines[1], 'door-01,3.1,"door, wood ""old""",0.9,yes,,,');
});
