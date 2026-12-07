'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const AUDIO_FEATURES_VERSION = 'v1';
const CACHE_DIR_NAME = 'audio-features';

function cacheKey(assetPath, assetSize, assetMtime, version = AUDIO_FEATURES_VERSION) {
  const hash = crypto.createHash('sha256').update(JSON.stringify([version, assetPath, assetSize, assetMtime])).digest('hex');
  return hash;
}

function cacheDir(dataDir) {
  return path.join(dataDir, 'cache', CACHE_DIR_NAME);
}

async function ensureCacheDir(dataDir) {
  const dir = cacheDir(dataDir);
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

async function loadCachedFeatures(dataDir, assetPath, assetSize, assetMtime) {
  const dir = await ensureCacheDir(dataDir);
  const key = cacheKey(assetPath, assetSize, assetMtime);
  const file = path.join(dir, `${key}.json`);
  try {
    const content = await fs.readFile(file, 'utf8');
    const data = JSON.parse(content);
    if (data.version === AUDIO_FEATURES_VERSION) return data.features;
  } catch {}
  return null;
}

async function saveCachedFeatures(dataDir, assetPath, assetSize, assetMtime, features) {
  const dir = await ensureCacheDir(dataDir);
  const key = cacheKey(assetPath, assetSize, assetMtime);
  const file = path.join(dir, `${key}.json`);
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(temp, JSON.stringify({ version: AUDIO_FEATURES_VERSION, features }, null, 2));
    await fs.rename(temp, file);
  } finally {
    await fs.rm(temp, { force: true }).catch(() => {});
  }
}

function runFFmpeg(ffmpeg, args, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, args, { windowsHide: true, shell: false });
    let stdout = '', stderr = '';
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    child.on('error', error => reject(new Error(`Không khởi chạy được ${path.basename(ffmpeg)}: ${error.message}`)));
    child.on('close', code => {
      if (code !== 0) reject(new Error(`${path.basename(ffmpeg)} thất bại (${code}): ${stderr.slice(-2000)}`));
      else resolve({ stdout, stderr });
    });
    if (timeout) setTimeout(() => { child.kill(); reject(new Error('Tác vụ vượt thời gian chờ.')); }, timeout);
  });
}

async function extractAudioFeatures(ffmpeg, filePath, timeout = 30000) {
  const args = [
    '-v', 'error',
    '-nostdin',
    '-i', filePath,
    '-af', 'astats=metadata=1:reset=1,ebur128=metadata=1',
    '-f', 'null', '-'
  ];
  const { stderr } = await runFFmpeg(ffmpeg, args, timeout);

  const features = {
    spectralCentroid: null,
    rms: null,
    zcr: null,
    spectralFlux: null,
    mfcc: null,
    loudness: null,
    truePeak: null,
    lra: null
  };

  // Parse astats output for spectral centroid, RMS, ZCR, spectral flux
  const astatsLines = stderr.split('\n').filter(line => line.includes('lavfi.astats'));
  for (const line of astatsLines) {
    if (line.includes('Overall')) continue;
    const match = line.match(/lavfi\.astats\.(\w+)=([\d.-]+)/);
    if (match) {
      const [, key, value] = match;
      const num = parseFloat(value);
      if (!isNaN(num)) {
        switch (key) {
          case 'Peak_level':
          case 'RMS_level':
            features.rms = num;
            break;
          case 'Zero_crossings':
            features.zcr = num;
            break;
          case 'Spectral_centroid':
            features.spectralCentroid = num;
            break;
          case 'Spectral_flux':
            features.spectralFlux = num;
            break;
        }
      }
    }
  }

  // Parse ebur128 output for loudness, true peak, LRA
  const eburLines = stderr.split('\n').filter(line => line.includes('lavfi.ebur128'));
  for (const line of eburLines) {
    const match = line.match(/lavfi\.ebur128\.(\w+)=([\d.-]+)/);
    if (match) {
      const [, key, value] = match;
      const num = parseFloat(value);
      if (!isNaN(num)) {
        switch (key) {
          case 'I':
            features.loudness = num;
            break;
          case 'TP':
            features.truePeak = num;
            break;
          case 'LRA':
            features.lra = num;
            break;
        }
      }
    }
  }

  // Extract MFCC using showfreqs + a simpler approach
  // FFmpeg doesn't have native MFCC, so we approximate with spectral features
  // For now, return a basic 13-dim vector based on available spectral data
  // A proper MFCC would need external tool or more complex processing
  features.mfcc = computeMFCCApprox(features);

  return features;
}

function computeMFCCApprox(features) {
  // Simple approximation: use available spectral features to create a 13-dim vector
  // This is a placeholder - real MFCC needs DCT of mel-frequency log powers
  const centroid = features.spectralCentroid || 0;
  const flux = features.spectralFlux || 0;
  const rms = features.rms || 0;
  const zcr = features.zcr || 0;

  // Normalize and create a basic feature vector
  // In production, this should use proper MFCC extraction
  const mfcc = new Array(13).fill(0);
  mfcc[0] = Math.log1p(centroid / 1000); // 0th coefficient ~ energy
  mfcc[1] = Math.log1p(flux);
  mfcc[2] = Math.log1p(rms * 1000);
  mfcc[3] = Math.log1p(zcr);
  // Fill remaining with spectral derivatives approximations
  for (let i = 4; i < 13; i++) {
    mfcc[i] = (centroid / 10000) * Math.sin(i * 0.5) + (flux / 100) * Math.cos(i * 0.3);
  }
  return mfcc;
}

function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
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