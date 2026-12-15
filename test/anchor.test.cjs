'use strict';
// Simulated tests (synthetic envelopes, FFmpeg-made WAVs, stubbed AI), not a real-model or listening check.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os'), { execFileSync, execFile } = require('node:child_process');
const { anchorKind, envelopeAnchor, assetAnchor, placement, ANCHOR_VERSION } = require('../src/anchor.cjs');
const auto = require('../src/autosound.cjs');
const db = (n, f) => Array.from({ length: n }, (_, i) => f(i * 0.01));

test('anchor kind comes from the file name and tags', () => {
  assert.equal(anchorKind({ name: 'Body Fall Wood 03.wav' }), 'onset');
  assert.equal(anchorKind({ name: 'Fast Whoosh Pass By.wav' }), 'peak');
  assert.equal(anchorKind({ name: 'Tension Riser 4s.wav' }), 'end');
  assert.equal(anchorKind({ name: 'x.wav', tags: 'swish, cloth' }), 'peak');
});

test('impact: anchor is the attack after leading silence; whoosh: the peak; riser: the end of the build', () => {
  const impact = envelopeAnchor(db(100, t => t < 0.25 ? -90 : -6 - (t - 0.25) * 60), 'onset');
  assert.ok(Math.abs(impact.anchorSec - 0.24) <= 0.011, JSON.stringify(impact)); assert.ok(impact.headSec <= impact.anchorSec);
  const whoosh = envelopeAnchor(db(120, t => -40 + 34 * Math.exp(-((t - 0.6) ** 2) / 0.02)), 'peak');
  assert.ok(Math.abs(whoosh.anchorSec - 0.6) <= 0.011, JSON.stringify(whoosh));
  const riser = envelopeAnchor(db(300, t => t < 2.8 ? -50 + t * 15 : -90), 'end');
  assert.ok(riser.anchorSec >= 2.6 && riser.anchorSec <= 2.8, JSON.stringify(riser));
  assert.equal(envelopeAnchor(db(50, () => -100), 'onset'), null, 'a silent file has no anchor');
});

test('placement puts the anchor on the action time and trims the head when the cue would start before 0', () => {
  const a = { anchorSec: 0.3, headSec: 0.25 };
  assert.deepEqual(placement(a, 0, 2.0), { time: 1.95, trimIn: 0.25, lead: 0.05 });
  const whoosh = { kind: 'peak', anchorSec: 0.6, headSec: 0.05 };
  assert.deepEqual(placement(whoosh, 0, 0.2), { time: 0, trimIn: 0.4, lead: 0.2 });
  assert.equal(placement(a, 3, 2.0), null, 'a pick from later in a long file keeps its own start');
  assert.deepEqual(placement({ kind: 'peak', anchorSec: 4.49, headSec: 0.73 }, 0, 10), { time: 10, trimIn: 0.73, lead: 0 }, 'a peak 3.8 s into the sound is not trusted');
});

test('anchors are cached in the SFX index and measured again only when the file changes', async () => {
  let measured = 0, saved = 0;
  const asset = { id: 'a', name: 'step.wav', path: '/x/step.wav', size: 10, mtimeMs: 1 };
  const engine = { library: [asset], saveLibrary: async () => { saved++; } };
  const measure = async () => { measured++; return { kind: 'onset', anchorSec: 0.1, headSec: 0.05 }; };
  const first = await assetAnchor(engine, asset, { measure });
  assert.equal(first.v, ANCHOR_VERSION); assert.equal(engine.library[0].anchor.anchorSec, 0.1); assert.equal(saved, 1);
  await assetAnchor(engine, engine.library[0], { measure }); assert.equal(measured, 1, 'cached');
  engine.library[0].mtimeMs = 2; await assetAnchor(engine, engine.library[0], { measure }); assert.equal(measured, 2, 'changed file is measured again');
});

test('real FFmpeg WAV: 0.3 s of silence then a hit gives an anchor at the hit', async t => {
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
  try { execFileSync(ffmpeg, ['-version'], { stdio: 'ignore' }); } catch { t.skip('FFmpeg not available'); return; }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-anchor-')); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'Wood Knock.wav');
  execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', "aevalsrc='if(gte(t,0.3),0.7*sin(2*PI*300*t)*exp(-(t-0.3)*25),0)':s=48000:d=1", '-c:a', 'pcm_s24le', '-y', file]);
  const stat = await fs.stat(file), asset = { id: 'k', name: 'Wood Knock.wav', path: file, size: stat.size, mtimeMs: stat.mtimeMs };
  const run = (cmd, args) => new Promise((resolve, reject) => execFile(cmd, args, (e, stdout, stderr) => e ? reject(e) : resolve({ stdout, stderr })));
  const a = await assetAnchor({ ffmpeg, run, library: [] }, asset);
  assert.equal(a.kind, 'onset'); assert.ok(Math.abs(a.anchorSec - 0.3) <= 0.02, JSON.stringify(a));
});

test('Agent run: the cue is placed so the file anchor lands on the refined action time; a cached pick is re-placed without asking the AI again', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-agent-anchor-')); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const source = path.join(dir, 'water splash.wav'); await fs.writeFile(source, 'fixture');
  const engine = { dataDir: dir, ffmpeg: 'mock', library: [{ id: 'w', name: 'water splash.wav', path: source, duration: 0.8, tags: 'water splash', size: 7, mtimeMs: 1 }], cancelled: false, progress() {}, saveLibrary: async () => {}, run: async () => ({ stderr: '' }) };
  const video = { key: 'v', cache: dir, duration: 6 };
  const event = { id: 'e', time: 2, query: 'water splash', reason: 'Water hits surface', layer: 'foley', visibleCause: true, kind: 'contact', confidence: 0.9 };
  let choices = 0;
  const dependencies = {
    vision: { analyze: async () => ({ events: [event], usage: { localCalls: 1, cacheHits: 0 }, partial: false }) },
    timing: async () => ({ time: 2.1, from: 2, shift: 0.1, method: 'audio+motion', reason: 'stub' }),
    anchor: async () => ({ kind: 'onset', anchorSec: 0.3, headSec: 0.25 }),
    fetcher: async (url, init) => { if (!String(url).includes('/api/chat')) throw Error('no embeddings in this test'); choices++; const data = JSON.parse(JSON.parse(init.body).messages[0].content.split('DATA_JSON\n')[1]); return Response.json({ message: { content: JSON.stringify({ assetId: data.candidates[0].assetId, confidence: 0.9, trimIn: 0, duration: 0.6, reason: 'fixture' }) } }); },
  };
  const options = { model: 'qwen3-vl:2b-instruct', sfxSource: 'local', maxSearches: 1, maxDownloads: 1 };
  const first = await auto.analyze(engine, video, options, new AbortController().signal, dependencies);
  const cue = first.events[0];
  assert.equal(cue.actionTime, 2.1); assert.equal(cue.aiTime, 2); assert.equal(cue.time, 2.05); assert.equal(cue.trimIn, 0.25); assert.equal(cue.anchorSec, 0.05);
  assert.equal(cue.approved, false); assert.match(cue.selectionReason, /Canh giờ/); assert.match(cue.selectionReason, /Điểm rơi/);
  assert.equal(choices, 1);
  dependencies.timing = async () => ({ time: 2.2, from: 2, shift: 0.2, method: 'motion', reason: 'stub' });
  const again = await auto.analyze(engine, video, options, new AbortController().signal, dependencies);
  assert.equal(choices, 1, 'the remembered pick is reused'); assert.equal(again.usage.cacheHits, 1);
  assert.equal(again.events[0].time, 2.15); assert.equal(again.events[0].actionTime, 2.2);
});
