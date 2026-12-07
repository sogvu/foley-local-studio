'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const {localModels}=require('./local-runtime.cjs');

function parseSuggestions(content, start, duration) {
  const clean = String(content).replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  let data; try { data = JSON.parse(clean); } catch { throw new Error('Mô hình trả kết quả không đúng JSON. Hãy dùng mốc thủ công hoặc thử lại đoạn ngắn hơn.'); }
  const entries = Array.isArray(data) ? data : data?.events;
  if (!Array.isArray(entries)) throw new Error('Kết quả AI thiếu danh sách events.');
  return entries.slice(0, 12).filter(e => e && typeof e.time === 'number' && Number.isFinite(e.time) && e.time >= 0 && e.time < duration && typeof e.query === 'string' && e.query.trim()).map(e => ({ id: crypto.randomUUID(), time: start + e.time, query: e.query.slice(0, 300), layer: e.layer === 'foley' ? 'foley' : 'sfx', gainDb: -9, trimIn: 0, duration: null, fadeMs: 35, sfxId: '', approved: false, origin: 'vision', reason: String(e.reason || '').slice(0, 500) }));
}

/**
 * Parse contact candidates from vision model output into event suggestions
 * with precise timing based on frame indices and motion analysis
 */
function parseContactCandidates(visionOutput, segment) {
  const clean = String(visionOutput).replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  let data;
  try { data = JSON.parse(clean); } catch { return []; }

  const entries = Array.isArray(data) ? data : data?.events;
  if (!Array.isArray(entries)) return [];

  return entries
    .filter(e => e && typeof e.time === 'number' && Number.isFinite(e.time) && e.time >= 0 && e.time < segment.duration && typeof e.query === 'string' && e.query.trim() && e.visibleCause === true)
    .slice(0, 2)
    .map((e, index) => ({
      id: segment.key.slice(0, 20) + '-' + index,
      time: segment.start + e.time,
      query: e.query.slice(0, 120),
      layer: 'foley',
      reason: String(e.reason || '').slice(0, 160),
      confidence: typeof e.confidence === 'number' ? Math.max(0.8, Math.min(1, e.confidence)) : 0.85,
      visibleCause: true,
      kind: 'contact',
      analysisSource: 'AI local',
      approved: false,
      frameIndex: e.frameIndex || null,
      motionMagnitude: e.motionMagnitude || null
    }));
}

module.exports = { localModels, parseSuggestions, parseContactCandidates };
