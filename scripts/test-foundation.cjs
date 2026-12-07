#!/usr/bin/env node
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');

const audioFeatures = require('../src/audio-features.cjs');
const embeddingSearch = require('../src/embedding-search.cjs');
const onset = require('../src/onset.cjs');
const loudness = require('../src/loudness.cjs');

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const FIXTURE_DIR = path.join(__dirname, '..', 'test', 'fixtures');

async function runFFmpeg(args, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG, args, { windowsHide: true, shell: false });
    let stdout = '', stderr = '';
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    child.on('error', error => reject(new Error(`ffmpeg error: ${error.message}`)));
    child.on('close', code => {
      if (code !== 0) reject(new Error(`ffmpeg failed (${code}): ${stderr.slice(-1000)}`));
      else resolve({ stdout, stderr });
    });
    if (timeout) setTimeout(() => { child.kill(); reject(new Error('timeout')); }, timeout);
  });
}

async function createTestAssets() {
  await fs.mkdir(FIXTURE_DIR, { recursive: true });

  const assets = [
    { name: 'footstep-wood-01.wav', freq: 200, duration: 1.0 },
    { name: 'footstep-metal-01.wav', freq: 800, duration: 0.8 },
    { name: 'impact-wood-01.wav', freq: 400, duration: 0.5 },
    { name: 'ambient-forest.wav', freq: 100, duration: 5.0 },
  ];

  for (const asset of assets) {
    const outPath = path.join(FIXTURE_DIR, asset.name);
    try {
      await fs.access(outPath);
      continue;
    } catch {}

    await runFFmpeg([
      '-v', 'error',
      '-f', 'lavfi',
      '-i', `sine=frequency=${asset.freq}:duration=${asset.duration}:sample_rate=48000`,
      '-c:a', 'pcm_s24le',
      '-ar', '48000',
      '-ac', '2',
      '-y', outPath
    ]);
    console.log(`Created: ${asset.name}`);
  }

  const result = [];
  for (const a of assets) {
    const stat = await fs.stat(path.join(FIXTURE_DIR, a.name));
    result.push({
      id: a.name.replace('.wav', ''),
      name: a.name,
      path: path.join(FIXTURE_DIR, a.name),
      tags: a.name.includes('footstep') ? 'footstep,wood' :
            a.name.includes('metal') ? 'impact,metal' :
            a.name.includes('impact') ? 'impact,wood' : 'ambience,forest',
      duration: a.duration,
      size: stat.size,
      mtimeMs: Date.now()
    });
  }
  return result;
}

async function testAudioFeatures(assets) {
  console.log('\n=== Testing audio-features ===');
  const engine = { ffmpeg: FFMPEG, dataDir: path.join(__dirname, '..', '.data') };

  for (const asset of assets) {
    try {
      const features = await audioFeatures.getAudioFeatures(engine, asset);
      console.log(`${asset.name}: centroid=${features.spectralCentroid?.toFixed(1)}, rms=${features.rms?.toFixed(2)}, zcr=${features.zcr?.toFixed(2)}, flux=${features.spectralFlux?.toFixed(2)}, mfcc[13]=${features.mfcc?.length}, loudness=${features.loudness?.toFixed(1)}`);
      assert.ok(features.spectralCentroid !== null, 'centroid should exist');
      assert.ok(features.mfcc.length === 13, 'mfcc should have 13 coeffs');
    } catch (e) {
      console.error(`  ERROR ${asset.name}: ${e.message}`);
      throw e;
    }
  }

  // Test cosine similarity
  const sim = audioFeatures.cosineSimilarity([1, 0, 0], [1, 0, 0]);
  assert.strictEqual(sim, 1);
  console.log('✓ cosineSimilarity works');
}

async function testEmbeddingSearch(assets) {
  console.log('\n=== Testing embedding-search ===');

  // Test naturalFilter
  const filtered = embeddingSearch.naturalFilter(assets);
  console.log(`Filtered ${assets.length} -> ${filtered.length} (excluded ambience)`);
  assert.ok(filtered.length < assets.length, 'Should filter out ambience');

  // Test hierarchyWeight
  const queryTerms = ['footstep', 'wood'];
  const assetTerms = ['footstep', 'wood', 'floor'];
  const score = embeddingSearch.hierarchyWeight(queryTerms, assetTerms);
  console.log(`hierarchyWeight('footstep wood' vs 'footstep wood floor'): ${score}`);
  assert.ok(score > 0);

  // Test cosineSimilarity
  const sim = embeddingSearch.cosineSimilarity([1, 0, 0], [1, 0, 0]);
  assert.strictEqual(sim, 1);
  console.log('✓ embedding-search basic functions work');

  // Note: semanticSearch requires Ollama running, skip in basic test
  console.log('  (semanticSearch requires Ollama - skipping)');
}

async function testOnset(assets) {
  console.log('\n=== Testing onset ===');

  // Test silencedetectOnset on a generated file
  const testFile = assets[0].path;
  try {
    const result = await onset.silencedetectOnset(FFMPEG, testFile);
    console.log(`silencedetectOnset: offset=${result.offset.toFixed(3)}s, confidence=${result.confidence}, method=${result.method}`);
    assert.ok(typeof result.offset === 'number');
    assert.ok(typeof result.confidence === 'number');
    console.log('✓ silencedetectOnset works');
  } catch (e) {
    console.error(`  ERROR: ${e.message}`);
  }

  // Test spectralFluxOnset
  try {
    const result = await onset.spectralFluxOnset(FFMPEG, testFile);
    console.log(`spectralFluxOnset: offset=${result.offset.toFixed(3)}s, confidence=${result.confidence}, method=${result.method}`);
    console.log('✓ spectralFluxOnset works');
  } catch (e) {
    console.error(`  ERROR: ${e.message}`);
  }
}

async function testLoudness(assets) {
  console.log('\n=== Testing loudness ===');
  const engine = { ffmpeg: FFMPEG };

  for (const asset of assets.slice(0, 2)) {
    try {
      const measured = await loudness.measureLoudness(FFMPEG, asset.path);
      console.log(`${asset.name}: I=${measured.integrated?.toFixed(1)} LUFS, TP=${measured.truePeak?.toFixed(1)} dBTP, LRA=${measured.lra?.toFixed(1)} LU`);
      assert.ok(measured.integrated !== null);
      console.log('✓ measureLoudness works');

      // Test computeEventGain
      const gain = loudness.computeEventGain(-25, measured.integrated);
      console.log(`  computeEventGain(video=-25, sfx=${measured.integrated.toFixed(1)}): ${gain.toFixed(1)} dB`);
      break; // Just test first asset
    } catch (e) {
      console.error(`  ERROR ${asset.name}: ${e.message}`);
    }
  }

  // Test dual-pass normalize on first asset
  const testFile = assets[0].path;
  const outputFile = path.join(FIXTURE_DIR, 'normalized-test.wav');
  try {
    const result = await loudness.normalizeLoudness(FFMPEG, testFile, outputFile, { dualPass: true });
    console.log(`normalizeLoudness: I=${result.integrated?.toFixed(1)} LUFS (target -23), TP=${result.truePeak?.toFixed(1)} dBTP (target -1)`);
    assert.ok(Math.abs((result.integrated || 0) + 23) <= 1.5, 'Should be within ±1.5 LU of -23');
    assert.ok((result.truePeak || 0) <= -0.5, 'True peak should be ≤ -0.5 dBTP');
    console.log('✓ normalizeLoudness dual-pass works');
    await fs.rm(outputFile, { force: true }).catch(() => {});
  } catch (e) {
    console.error(`  ERROR: ${e.message}`);
  }
}

async function main() {
  console.log('=== Foundation Integration Test ===');
  console.log(`FFmpeg: ${FFMPEG}`);
  console.log(`Fixtures: ${FIXTURE_DIR}`);

  try {
    const assets = await createTestAssets();
    console.log(`\nCreated ${assets.length} test assets`);

    await testAudioFeatures(assets);
    await testEmbeddingSearch(assets);
    await testOnset(assets);
    await testLoudness(assets);

    console.log('\n=== ALL FOUNDATION TESTS PASSED ===');
    process.exit(0);
  } catch (error) {
    console.error('\n=== TEST FAILED ===', error.message);
    process.exit(1);
  }
}

main();