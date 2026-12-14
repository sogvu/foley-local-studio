'use strict';
// Chạy đánh giá AI chọn hành động trên các clip có nhãn gắn tay.
// Dùng: node scripts/eval-agent.cjs <manifest.json> [--out DIR] [--model TÊN] [--tolerance GIÂY] [--reuse-cache]
// Manifest và media nằm ngoài repository. Báo cáo chỉ ghi mã clip, không ghi đường dẫn media.
const fs = require('node:fs/promises');
const path = require('node:path');
const { Engine } = require('../src/core.cjs');
const vision = require('../src/ai.cjs');
const ev = require('../src/eval.cjs');
const binaries = require('../src/binaries.cjs').paths();

const DEFAULT_MODEL = 'qwen3-vl:2b-instruct';
const OLLAMA_TAGS = 'http://127.0.0.1:11434/api/tags';

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] && !process.argv[index + 1].startsWith('--') ? process.argv[index + 1] : fallback;
}

function usageAndExit() {
  console.error('Dùng: node scripts/eval-agent.cjs <manifest.json> [--out DIR] [--model TÊN] [--tolerance GIÂY] [--reuse-cache]');
  process.exit(64);
}

async function checkOllama(model) {
  let tags;
  try {
    const response = await fetch(OLLAMA_TAGS, { signal: AbortSignal.timeout(3000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    tags = await response.json();
  } catch (error) {
    console.error(`Ollama chưa sẵn sàng tại 127.0.0.1:11434 (${error.message}). Mở Ollama rồi chạy lại.`);
    process.exit(2);
  }
  const names = (tags.models || []).map(m => m.name);
  if (!names.includes(model) && !names.includes(`${model}:latest`)) {
    console.error(`Model ${model} chưa được tải. Chạy: ollama pull ${model}`);
    process.exit(3);
  }
}

async function evaluateClip(clip, { out, model, tolerance, reuse }) {
  const dir = path.join(out, 'clips', clip.id);
  if (!reuse) await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  const engine = new Engine({ dataDir: path.join(dir, 'data'), ...binaries });
  await engine.init();
  const video = await engine.video(clip.path);
  if (Math.abs(video.duration - clip.duration) > 0.5) {
    throw new Error(`thời lượng media ${video.duration.toFixed(2)} s khác nhãn ${clip.duration} s`);
  }
  const started = Date.now();
  const analyzed = await vision.analyze(engine, video, { model, provider: 'ollama' }, new AbortController().signal, {});
  const predictions = analyzed.events.map(e => ({
    time: e.time, query: e.query, confidence: e.confidence, visibleCause: e.visibleCause, kind: e.kind
  }));
  const scored = ev.scoreClip(clip, predictions, { tolerance });
  await fs.writeFile(path.join(dir, 'prediction.json'), JSON.stringify({
    id: clip.id, seconds: (Date.now() - started) / 1000, partial: !!analyzed.partial, warning: analyzed.warning || null,
    predictions, usage: analyzed.usage
  }, null, 2));
  return { ...scored, partial: !!analyzed.partial, seconds: (Date.now() - started) / 1000 };
}

async function main() {
  const manifestPath = process.argv[2];
  if (!manifestPath || manifestPath.startsWith('--')) usageAndExit();
  const model = option('--model', DEFAULT_MODEL);
  const tolerance = Number(option('--tolerance', '0.5'));
  const out = path.resolve(option('--out', path.join(__dirname, '..', 'test-output', 'eval')));
  const reuse = process.argv.includes('--reuse-cache');
  if (!Number.isFinite(tolerance) || tolerance < 0) usageAndExit();

  const manifest = ev.validateManifest(JSON.parse(await fs.readFile(manifestPath, 'utf8')));
  await checkOllama(model);
  await fs.mkdir(out, { recursive: true });

  const results = [];
  const errors = [];
  for (const clip of manifest.clips) {
    console.log(`Đánh giá ${clip.id} (${clip.category}, ${clip.duration} s)...`);
    try {
      results.push(await evaluateClip(clip, { out, model, tolerance, reuse }));
    } catch (error) {
      errors.push({ id: clip.id, message: error.message });
      console.error(`  Bỏ qua ${clip.id}: ${error.message}`);
    }
  }

  const aggregated = ev.aggregate(results);
  const summary = {
    generatedAt: new Date().toISOString(),
    model, tolerance, targets: ev.PROPOSED_TARGETS,
    clipsRequested: manifest.clips.length, clipsScored: results.length, errors,
    ...aggregated,
    perClip: results.map(({ annotated, matchedDetail, missedDetail, falsePositiveTimes, timingErrors, ...rest }) => ({
      ...rest,
      matchedDetail, missedDetail, falsePositiveTimes,
      timingErrors: timingErrors.map(e => Number(e.toFixed(3)))
    }))
  };
  await fs.writeFile(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2));
  await fs.writeFile(path.join(out, 'listening-sheet.csv'), '﻿' + ev.listeningSheet(results));

  const m = aggregated.metrics;
  console.log('\nKết quả (đo tự động; chưa có nghe duyệt):');
  console.log(`  Clip đã chấm: ${results.length}/${manifest.clips.length}; mốc có nhãn: ${m.labeledEvents}; dự đoán: ${m.predictedEvents}`);
  console.log(`  Recall: ${fmt(m.recall)}  Precision: ${fmt(m.precision)}  Lệch thời điểm (median): ${fmt(m.medianAbsTimingError)} s`);
  console.log(`  Dương tính giả trên clip im lặng: ${fmt(m.silentFalsePositivesPerMinute)} /phút`);
  console.log(`  Báo cáo: ${path.join(out, 'summary.json')}`);
  console.log(`  Bảng nghe duyệt: ${path.join(out, 'listening-sheet.csv')}`);
  process.exitCode = errors.length ? 1 : 0;
}

function fmt(value) {
  return value === null ? 'n/a' : Number(value).toFixed(3);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
