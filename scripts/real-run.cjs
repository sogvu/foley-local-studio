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

function option(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
}
function positional() {
  const takesValue = new Set(['--data', '--out', '--sfx', '--model', '--source', '--max-searches', '--max-downloads']), out = [];
  for (let i = 2; i < process.argv.length; i++) {
    if (takesValue.has(process.argv[i])) { i++; continue; }
    if (!process.argv[i].startsWith('--')) out.push(process.argv[i]);
  }
  return out;
}
// Electron reads Local State (the safeStorage key) from userData when the browser process starts, so the
// path must be set synchronously at load time. Setting it later decrypts with the default profile's key.
if (process.versions.electron && option('--data', '')) require('electron').app.setPath('userData', path.join(path.resolve(option('--data', '')), 'runtime'));

// Explain why the live contract rejects a raw detection entry (reporting only; the filter itself is ai.parseEvents).
function rejectionReasons(e, segment, timestamps) {
  if (!e || typeof e !== 'object') return ['not an object'];
  if (vision.parseEvents(JSON.stringify({ events: [e] }), segment, timestamps).length) return [];
  const r = [];
  if (!Number.isInteger(e.frame) || e.frame < 1 || e.frame > timestamps.length) r.push(`frame ${e.frame} not cited/invalid`);
  if (typeof e.confidence !== 'number' || !(e.confidence >= 0.8 && e.confidence <= 1)) r.push(`confidence ${e.confidence} < 0.8`);
  const probe = { time: 0, kind: 'contact', visibleCause: true, confidence: 0.9, query: e.query, action: e.action };
  if (!vision.validContactEvent(probe, 1)) r.push('not a sound-making contact action (generic hold/pet/look, no contact verb, or non-contact sound)');
  return r.length ? r : ['rejected by contact contract'];
}

function recordingFetch(log) {
  return async (url, init) => {
    const started = Date.now();
    if (!String(url).startsWith('http://127.0.0.1:11434/')) {
      // Epidemic MCP / CDN: record only destination, status and timing. Never headers (key) or bodies.
      let response, error = null;
      try { response = await fetch(url, init); } catch (e) { error = e.message; }
      const u = new URL(url); log.epidemic.push({ host: u.host, path: u.pathname, status: response?.status ?? null, ms: Date.now() - started, error });
      if (error) throw new Error(error);
      return response;
    }
    let body = {}; try { body = JSON.parse(init.body); } catch {}
    const kind = String(url).includes('/api/embeddings') ? 'embed' : body.format?.properties?.activity ? 'verify' : body.messages?.some(m => m.images?.length) ? 'vision' : 'choose';
    const response = await fetch(url, init);
    if (kind === 'embed') { log.embedCalls++; log.embedMs += Date.now() - started; return response; }
    const text = await response.clone().text();
    let content = null, promptTokens = null; try { const json = JSON.parse(text); content = json.message?.content ?? null; promptTokens = json.prompt_eval_count ?? null; } catch {}
    const prompt = body.messages?.[0]?.content || '';
    log.calls.push({ kind, segment: log.segment, ms: Date.now() - started, status: response.status, promptTokens, content, promptExcerpt: kind === 'choose' ? prompt.slice(prompt.indexOf('DATA_JSON')).slice(0, 1500) : kind === 'verify' ? prompt.slice(0, 400) : undefined });
    return response;
  };
}

async function runClip(engine, file, { model, sfxSource = 'local', key, maxSearches = 10, maxDownloads = 5 }) {
  const log = { calls: [], epidemic: [], embedCalls: 0, embedMs: 0, progress: [], segment: -1 };
  const t0 = Date.now();
  engine.onProgress = p => { if (p.message.startsWith('AI local: xem')) log.segment++; log.progress.push({ ms: Date.now() - t0, message: p.message }); };
  const video = await engine.video(file);
  const tVideo = Date.now() - t0;
  const p = await vision.plan(video, { model, useCache: false });
  const tAnalyze = Date.now();
  let result, error = null;
  try {
    result = await autosound.analyze(engine, video, { sfxSource, maxSearches, maxDownloads, model, useCache: false }, new AbortController().signal, { fetcher: recordingFetch(log), key });
  } catch (e) { error = e.message; }
  const totalMs = Date.now() - tAnalyze;
  const segStarts = log.progress.filter(x => x.message.startsWith('AI local: xem')).map(x => x.ms);
  const firstAfter = log.progress.find(x => x.message.startsWith('Agent local'));
  const segments = p.segments.map((s, i) => {
    const fps = Number(String(video.fps || 30).split('/')[0]) || 30, n = Math.max(1, Math.min(p.frames, Math.round(s.duration * fps)));
    const timestamps = Array.from({ length: n }, (_, k) => Number(((k + 0.5) * s.duration / n).toFixed(3)));
    const detection = log.calls.find(c => c.kind === 'vision' && c.segment === i), verifies = log.calls.filter(c => c.kind === 'verify' && c.segment === i);
    let raw = null, parseError = null;
    if (detection) { try { raw = JSON.parse(detection.content); } catch (e) { parseError = 'JSON: ' + e.message; } }
    let v = 0;
    const events = (Array.isArray(raw?.events) ? raw.events : []).map(e => {
      const reasons = rejectionReasons(e, s, timestamps), passed = reasons.length === 0;
      let verification = null;
      if (passed && v < verifies.length) { verification = { ...vision.parseVerification(verifies[v].content), ms: verifies[v].ms }; v++; }
      const time = Number.isInteger(e?.frame) && e.frame >= 1 && e.frame <= n ? Number((s.start + timestamps[e.frame - 1]).toFixed(3)) : null;
      return { frame: e?.frame, absTime: time, subject: e?.subject, action: e?.action, surface: e?.surface, query: e?.query, evidence: e?.evidence, confidence: e?.confidence,
        passedFilter: passed, filterRejectedBecause: reasons, verification, kept: passed && verification?.answer === 'yes' };
    });
    const a = segStarts[i], b = segStarts[i + 1] ?? (firstAfter ? firstAfter.ms : totalMs + (tAnalyze - t0));
    return { index: i, start: s.start, duration: s.duration, frames: n, wallMs: a != null ? b - a : null, detectionMs: detection?.ms ?? null, detectionPromptTokens: detection?.promptTokens ?? null,
      verifyMs: verifies.map(c => c.ms), rawContent: detection?.content ?? null, parseError, events };
  });
  return {
    file: path.basename(file), duration: video.duration, fps: video.fps, size: `${video.width}x${video.height}`, hasAudio: video.hasAudio,
    probeAndThumbsMs: tVideo, preSegmentMs: segStarts.length ? segStarts[0] - (tAnalyze - t0) : null, totalAnalyzeMs: totalMs,
    segments, error,
    detected: result?.detected ?? null, matched: result?.matched ?? null, partial: result?.partial ?? null, warning: result?.warning || null,
    epidemicRequests: log.epidemic,
    placed: (result?.events || []).map(e => ({ time: e.time, frame: e.frame, query: e.query, check: e.verificationStatus, checkNote: e.verification, source: e.source, sfx: e.name, relative: engine.library.find(a => a.id === e.sfxId)?.relative, trimIn: e.trimIn, duration: e.duration, gainDb: e.gainDb, fadeMs: e.fadeMs, selectionConfidence: e.selectionConfidence, approved: e.approved })),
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
  if (!option('--data') || !option('--out') || !sfx || !clips.length) { console.error('Dùng: node scripts/real-run.cjs --data DIR --out DIR --sfx DIR [--model TÊN] [--source local|combined] [--max-searches N] [--max-downloads N] [--export] <video>...'); process.exit(64); }
  await fs.mkdir(out, { recursive: true });
  // One search/download budget for the whole run, not per clip.
  const sfxSource = option('--source', 'local'); let searchesLeft = Number(option('--max-searches', '10')), downloadsLeft = Number(option('--max-downloads', '5')), key;
  if (!['local', 'combined', 'epidemic'].includes(sfxSource) || ![searchesLeft, downloadsLeft].every(n => Number.isInteger(n) && n >= 0 && n <= 50)) { console.error('Nguồn hoặc giới hạn không hợp lệ.'); process.exit(64); }
  if (sfxSource !== 'local') {
    // The Epidemic key is decrypted only through the app's own Settings + Electron safeStorage, from --data.
    if (!process.versions.electron) { console.error('Nguồn Epidemic cần chạy bằng Electron (dùng safeStorage để giải mã key).'); process.exit(64); }
    const { app, safeStorage } = require('electron'), { Settings, windowsProtection } = require('../src/settings.cjs');
    await app.whenReady();
    const settings = new Settings(dataDir, windowsProtection(safeStorage)); await settings.init();
    try { key = await settings.getKey('epidemic'); } catch (e) { console.error('Không dùng được key Epidemic: ' + e.message); process.exit(3); }
  }
  const engine = new Engine({ dataDir, ...binaries, onProgress: () => {} });
  await engine.init();
  let lastPrint = 0;
  engine.onProgress = p => { if (Date.now() - lastPrint > 15000) { lastPrint = Date.now(); console.log('  ' + p.message); } };
  const tScan = Date.now();
  const scan = await engine.scan(sfx);
  const scanReport = { ms: Date.now() - tScan, count: scan.count, added: scan.added, updated: scan.updated, unchanged: scan.unchanged, errors: scan.errors.length, errorSamples: scan.errors.slice(0, 5) };
  console.log(`Kho SFX: ${scan.count} file (${scan.added} mới, ${scan.unchanged} giữ nguyên, ${scan.errors.length} lỗi) trong ${(scanReport.ms / 1000).toFixed(1)} s`);
  const tEmbed = Date.now(), embedding = await autosound.ensureEmbeddings(engine, undefined, fetch);
  scanReport.embeddings = { ms: Date.now() - tEmbed, ...(embedding || {}), error: engine.embeddingIndexError || null };
  console.log(`Embedding: ${JSON.stringify(scanReport.embeddings)}`);

  const results = [];
  for (const clip of clips) {
    console.log(`\nClip: ${path.basename(clip)}`);
    try {
      const source = sfxSource !== 'local' && searchesLeft > 0 && downloadsLeft > 0 ? sfxSource : 'local';
      const r = await runClip(engine, clip, { model, sfxSource: source, key, maxSearches: Math.max(1, searchesLeft), maxDownloads: Math.max(1, downloadsLeft) });
      searchesLeft -= r.usage?.searches || 0; downloadsLeft -= r.usage?.downloads || 0;
      if (downloadsLeft <= 0) downloadsLeft = 0;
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
  const report = { generatedAt: new Date().toISOString(), model, sfxSource, budgetLeft: { searches: searchesLeft, downloads: downloadsLeft }, scan: scanReport, clips: results.map(({ _video, _events, ...r }) => r), exported };
  await fs.writeFile(path.join(out, 'real-run-report.json'), JSON.stringify(report, null, 2));
  console.log(`\nBáo cáo: ${path.join(out, 'real-run-report.json')}`);
}
main().catch(e => { console.error(e.stack || e.message); process.exitCode = 1; }).finally(() => { if (process.versions.electron) require('electron').app.exit(process.exitCode || 0); });
