'use strict';
const crypto = require('node:crypto');
const path = require('node:path');
const { runFFmpeg, cosineSimilarity, ensureCacheDir: sharedEnsureCacheDir, loadCache, saveCache } = require('./utils.cjs');
const { measureLoudness } = require('./loudness.cjs');

// v2: đặc tính đo bằng aspectralstats (centroid, flux), astats (RMS/Peak dB) và ebur128 (LUFS, TP, LRA).
// MFCC v1 là placeholder không phải MFCC thật nên đã bỏ; cache v1 bị bỏ qua, file cũ vẫn giữ nguyên.
const AUDIO_FEATURES_VERSION = 'v2';
const SPECTRAL_WINDOW = 2048;

function cacheKey(assetPath, assetSize, assetMtime, version = AUDIO_FEATURES_VERSION) {
  return crypto.createHash('sha256').update(JSON.stringify([version, assetPath, assetSize, assetMtime])).digest('hex');
}

function cacheDir(dataDir) {
  return path.join(dataDir, 'cache', 'audio-features');
}

async function ensureCacheDir(dataDir) {
  return sharedEnsureCacheDir(dataDir, 'audio-features');
}

async function loadCachedFeatures(dataDir, assetPath, assetSize, assetMtime) {
  const dir = await ensureCacheDir(dataDir);
  const key = cacheKey(assetPath, assetSize, assetMtime);
  const file = path.join(dir, `${key}.json`);
  const data = await loadCache(file);
  if (data?.version === AUDIO_FEATURES_VERSION) return data.features;
  return null;
}

async function saveCachedFeatures(dataDir, assetPath, assetSize, assetMtime, features) {
  const dir = await ensureCacheDir(dataDir);
  const key = cacheKey(assetPath, assetSize, assetMtime);
  const file = path.join(dir, `${key}.json`);
  await saveCache(file, { version: AUDIO_FEATURES_VERSION, features });
}

function mean(values) {
  const finite = values.filter(Number.isFinite);
  return finite.length ? finite.reduce((sum, v) => sum + v, 0) / finite.length : null;
}

// aspectralstats in mỗi frame qua ametadata (ra stdout): lavfi.aspectralstats.<kênh>.<chỉ số>=<giá trị>
function parseSpectralMetadata(stdout) {
  const centroid = [], flux = [];
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const match = /lavfi\.aspectralstats\.\d+\.(centroid|flux)=(\S+)/.exec(line);
    if (!match) continue;
    const value = Number(match[2]);
    if (!Number.isFinite(value)) continue;
    (match[1] === 'centroid' ? centroid : flux).push(value);
  }
  return { spectralCentroid: mean(centroid), spectralFlux: mean(flux) };
}

// Phần "Overall" của astats in ra stderr ở cuối luồng, dạng "[Parsed_astats_0 @ ...] RMS level dB: -24.08"
function parseAstatsOverall(stderr) {
  const text = String(stderr || '');
  const readDb = (label) => {
    const match = new RegExp(`${label}:\\s*(\\S+)`).exec(text);
    const value = match ? Number(match[1]) : NaN;
    return Number.isFinite(value) ? value : null;
  };
  return { rms: readDb('RMS level dB'), peakDb: readDb('Peak level dB') };
}

async function extractAudioFeatures(ffmpeg, filePath, timeout = 30000) {
  const { stdout, stderr } = await runFFmpeg(ffmpeg, [
    '-hide_banner',
    '-nostats',
    '-nostdin',
    '-i', filePath,
    '-vn',
    '-af', `astats=measure_perchannel=none:measure_overall=all,aspectralstats=win_size=${SPECTRAL_WINDOW}:measure=centroid+flux,ametadata=mode=print:file=-`,
    '-f', 'null', '-'
  ], { timeout });

  const spectral = parseSpectralMetadata(stdout);
  const levels = parseAstatsOverall(stderr);
  const loudness = await measureLoudness(ffmpeg, filePath, timeout);

  return {
    spectralCentroid: spectral.spectralCentroid, // Hz, trung bình các frame
    rms: levels.rms,                              // RMS level dB (overall)
    zcr: null,                                    // Chưa đo: chế độ tổng hợp của astats không cung cấp
    spectralFlux: spectral.spectralFlux,          // Trung bình flux theo frame
    mfcc: null,                                   // Chưa có MFCC thật; không dùng vector thay thế
    loudness: loudness.integrated,                // LUFS tích hợp
    truePeak: loudness.truePeak,                  // dBFS
    lra: loudness.lra                             // LU
  };
}

function mfccSimilarity(a, b) {
  return cosineSimilarity(a, b);
}

async function getAudioFeatures(engine, asset) {
  // Try cache first
  const cached = await loadCachedFeatures(engine.dataDir, asset.path, asset.size, asset.mtimeMs);
  if (cached) return cached;

  // Extract using FFmpeg
  const features = await extractAudioFeatures(engine.ffmpeg, asset.path);

  // Save to cache
  await saveCachedFeatures(engine.dataDir, asset.path, asset.size, asset.mtimeMs, features);

  return features;
}

async function batchAudioFeatures(engine, assets, onProgress) {
  const results = new Map();
  for (let i = 0; i < assets.length; i++) {
    const asset = assets[i];
    if (onProgress) onProgress(`Phân tích đặc tính âm ${i + 1}/${assets.length}: ${asset.name}`, (i + 1) * 100 / assets.length);
    try {
      const features = await getAudioFeatures(engine, asset);
      results.set(asset.id, features);
    } catch (error) {
      if (onProgress) onProgress(`Lỗi ${asset.name}: ${error.message}`, null);
      results.set(asset.id, null);
    }
  }
  return results;
}

module.exports = {
  AUDIO_FEATURES_VERSION,
  parseSpectralMetadata,
  parseAstatsOverall,
  extractAudioFeatures,
  getAudioFeatures,
  batchAudioFeatures,
  cosineSimilarity,
  mfccSimilarity,
  loadCachedFeatures,
  saveCachedFeatures,
  cacheKey,
  cacheDir
};
