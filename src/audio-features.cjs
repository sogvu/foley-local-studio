'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { runFFmpeg, cosineSimilarity, atomicJson, ensureCacheDir: sharedEnsureCacheDir, loadCache, saveCache } = require('./utils.cjs');

const AUDIO_FEATURES_VERSION = 'v1';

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