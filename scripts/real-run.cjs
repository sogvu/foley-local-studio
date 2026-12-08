'use strict';
// Headless check of the real pipeline: video -> local Ollama analysis -> local SFX selection -> optional WAV export.
// Uses the existing engine unchanged; a recording fetch wrapper captures raw model output before the contact filter.
// Dùng: node scripts/real-run.cjs --data DIR --out DIR --sfx THƯ_MỤC_SFX [--model TÊN] [--export] <video> [<video> ...]
// Không gọi Epidemic (sfxSource local). Chỉ đọc video và kho SFX; mọi file ghi vào --data và --out.
const fs = require('node:fs/promises');
const path = require('node:path');
const { Engine } = require('../src/core.cjs');
const autosound = require('../src/autosound.cjs');
const vision = require('../src/ai.cjs');
const binaries = require('../src/binaries.cjs').paths();

const CONTACT_ACTION_SOURCE = /footsteps?|impact|hit|thud|tap|splash|rustl|crunch|snap|scrap|drag|click|clack|slam|knock|squeak|creak|flap|roll|rattl|scratch|slap|bang|thump|clunk|bump|pat|grind|crush|pop|clang|ding/i;

function option(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
}
function positional() {
  const takesValue = new Set(['--data', '--out', '--sfx', '--model']), out = [];
  for (let i = 2; i < process.argv.length; i++) {
    if (takesValue.has(process.argv[i])) { i++; continue; }
    if (!process.argv[i].startsWith('--')) out.push(process.argv[i]);
  }
  return out;
}

// Explain why the existing validContactEvent would reject a raw entry. Mirrors its checks, for reporting only.
function rejectionReasons(e, duration) {
  if (!e || typeof e !== 'object') return ['not an object'];
  const r = [];
  if (typeof e.time !== 'number' || !Number.isFinite(e.time) || e.time < 0 || e.time >= duration) r.push(`time ${e.time} outside 0..${duration}`);
  if (e.kind !== 'contact') r.push(`kind=${e.kind}`);
  if (e.visibleCause !== true) r.push(`visibleCause=${e.visibleCause}`);
  if (typeof e.confidence !== 'number' || !(e.confidence >= 0.8 && e.confidence <= 1)) r.push(`confidence ${e.confidence} < 0.8`);
  if (typeof e.query !== 'string' || !e.query.trim()) r.push('empty query');
  else {
    if (!CONTACT_ACTION_SOURCE.test(e.query)) r.push('query has no contact-action word');
    if (/\b(?:boing\w*|bonk\w*|cartoon\w*|memes?|whoosh\w*|swish\w*|chirp\w*|bark\w*|meow\w*|vocal\w*|speech|laugh\w*|ambien\w*|atmospher\w*|wind)\b/i.test(e.query)) r.push('query has non-contact sound word');
    if (/^(?:no|not|without)\b|\b(?:no sound|no contact|silent(?:ly)?)\b/i.test(e.query)) r.push('negated query');
    if (/specific English|short visible evidence|description of a natural|return JSON|example query/i.test(e.query)) r.push('echoed instructions');
  }
  if (!r.length && !vision.validContactEvent(e, duration)) r.push('rejected by validContactEvent (word-boundary contact regex)');
  return r;
}

function recordingFetch(log) {
  return async (url, init) => {
    const started = Date.now();
    let body = {}; try { body = JSON.parse(init.body); } catch {}
    const kind = String(url).includes('/api/embeddings') ? 'embed' : body.messages?.some(m => m.images?.length) ? 'vision' : 'choose';
    const response = await fetch(url, init);
    if (kind === 'embed') { log.embedCalls++; log.embedMs += Date.now() - started; return response; }
    const text = await response.clone().text();
    let content = null; try { content = JSON.parse(text).message?.content ?? null; } catch {}
    const prompt = body.messages?.[0]?.content || '';
    log.calls.push({ kind, ms: Date.now() - started, status: response.status, content, promptExcerpt: kind === 'choose' ? prompt.slice(prompt.indexOf('DATA_JSON')) .slice(0, 1500) : undefined });
    return response;
  };
}

async function runClip(engine, file, { model, out }) {
  const log = { calls: [], embedCalls: 0, embedMs: 0, progress: [] };
  const t0 = Date.now();
  engine.onProgress = p => log.progress.push({ ms: Date.now() - t0, message: p.message });
  const video = await engine.video(file);
  const tVideo = Date.now() - t0;
  const p = await vision.plan(video, { model, useCache: false });
  const tAnalyze = Date.now();
  let result, error = null;
  try {
    result = await autosound.analyze(engine, video, { sfxSource: 'local', model, useCache: false }, new AbortController().signal, { fetcher: recordingFetch(log) });
  } catch (e) { error = e.message; }
  const totalMs = Date.now() - tAnalyze;

  // Segment timing: from the "AI local: xem" progress line to the end of that segment's vision call.
  const segStarts = log.progress.filter(x => x.message.startsWith('AI local: xem')).map(x => x.ms + t0);
  const visionCalls = log.calls.filter(c => c.kind === 'vision');
  const segments = p.segments.map((s, i) => {
    const call = visionCalls[i];
    let raw = null, parseError = null;
    if (call) { try { raw = JSON.parse(call.content); } catch (e) { parseError = 'JSON: ' + e.message; } }
    const entries = Array.isArray(raw?.events) ? raw.events : [];
    const evaluated = entries.map(e => {
      const reasons = rejectionReasons(e, s.duration);
      return { relTime: e?.time, absTime: typeof e?.time === 'number' ? Number((s.start + e.time).toFixed(3)) : null, query: e?.query, reason: e?.reason, confidence: e?.confidence, kind: e?.kind, visibleCause: e?.visibleCause, accepted: reasons.length === 0, rejectedBecause: reasons };
    });
    return { index: i, start: s.start, duration: s.duration, visionCallMs: call?.ms ?? null, rawContent: call?.content ?? null, parseError, events: evaluated };
  });
  // Wall time per segment = gap between consecutive "AI local: xem" progress lines (last one ends at first choose/finish).
  const firstAfter = log.progress.find(x => x.message.startsWith('Agent local'));
  for (let i = 0; i < segments.length; i++) {
    const a = segStarts[i], b = segStarts[i + 1] ?? (firstAfter ? firstAfter.ms + t0 : tAnalyze + totalMs);
    segments[i].wallMs = a ? b - a : null;
  }
  const firstSeg = segStarts[0];
  return {
    file: path.basename(file), duration: video.duration, fps: video.fps, size: `${video.width}x${video.height}`, hasAudio: video.hasAudio,
    probeAndThumbsMs: tVideo, preSegmentMs: firstSeg ? firstSeg - tAnalyze : null, totalAnalyzeMs: totalMs,
    segments, error,
    detected: result?.detected ?? null, matched: result?.matched ?? null, partial: result?.partial ?? null, warning: result?.warning || null,
    placed: (result?.events || []).map(e => ({ time: e.time, query: e.query, sfx: e.name, relative: engine.library.find(a => a.id === e.sfxId)?.relative, trimIn: e.trimIn, duration: e.duration, gainDb: e.gainDb, selectionConfidence: e.selectionConfidence, approved: e.approved })),
    unmatched: result?.unmatched || [],
    chooseCalls: log.calls.filter(c => c.kind === 'choose').map(c => ({ ms: c.ms, content: c.content, promptExcerpt: c.promptExcerpt })),
    embedCalls: log.embedCalls, embedMs: log.embedMs,
    usage: result?.usage || null,
    _video: video, _events: result?.events || []
  };
}

async function main() {
  const dataDir = path.resolve(option('--data', '')), out = path.resolve(option('--out', '')), sfx = option('--sfx', ''), model = option('--model', 'qwen3-vl:2b-instruct');
  const clips = positional();
  if (!option('--data') || !option('--out') || !sfx || !clips.length) { console.error('Dùng: node scripts/real-run.cjs --data DIR --out DIR --sfx DIR [--model TÊN] [--export] <video>...'); process.exit(64); }
  await fs.mkdir(out, { recursive: true });
  const engine = new Engine({ dataDir, ...binaries, onProgress: () => {} });
  await engine.init();
  let lastPrint = 0;
  engine.onProgress = p => { if (Date.now() - lastPrint > 15000) { lastPrint = Date.now(); console.log('  ' + p.message); } };
  const tScan = Date.now();
  const scan = await engine.scan(sfx);
  const scanReport = { ms: Date.now() - tScan, count: scan.count, added: scan.added, updated: scan.updated, unchanged: scan.unchanged, errors: scan.errors.length, errorSamples: scan.errors.slice(0, 5) };
  console.log(`Kho SFX: ${scan.count} file (${scan.added} mới, ${scan.unchanged} giữ nguyên, ${scan.errors.length} lỗi) trong ${(scanReport.ms / 1000).toFixed(1)} s`);

  const results = [];
  for (const clip of clips) {
    console.log(`\nClip: ${path.basename(clip)}`);
    try {
      const r = await runClip(engine, clip, { model, out });
      console.log(`  ${r.duration.toFixed(2)} s, ${r.segments.length} đoạn, phát hiện ${r.detected}, gắn ${r.matched}${r.error ? ', lỗi: ' + r.error : ''}`);
      results.push(r);
    } catch (e) { console.error(`  Lỗi: ${e.message}`); results.push({ file: path.basename(clip), error: e.message }); }
  }

  let exported = null;
  if (process.argv.includes('--export')) {
    const best = results.filter(r => r._video).sort((a, b) => (b.matched || 0) - (a.matched || 0))[0];
    if (best) {
      const engineExport = await engine.export(best._video, best._events, path.join(out, 'export'));
      exported = { clip: best.file, events: engineExport.events, output: engineExport.output, stems: engineExport.stems.map(s => s.path) };
      console.log(`\nĐã xuất ${best.file}: ${engineExport.output}`);
    }
  }
  const report = { generatedAt: new Date().toISOString(), model, sfxSource: 'local', scan: scanReport, clips: results.map(({ _video, _events, ...r }) => r), exported };
  await fs.writeFile(path.join(out, 'real-run-report.json'), JSON.stringify(report, null, 2));
  console.log(`\nBáo cáo: ${path.join(out, 'real-run-report.json')}`);
}
main().catch(e => { console.error(e.stack || e.message); process.exitCode = 1; });
