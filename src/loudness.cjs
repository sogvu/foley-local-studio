'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

function runFFmpeg(ffmpeg, args, timeout = 60000) {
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

async function measureLoudness(ffmpeg, filePath, timeout = 30000) {
  const { stderr } = await runFFmpeg(ffmpeg, [
    '-v', 'error',
    '-nostdin',
    '-i', filePath,
    '-af', 'ebur128=metadata=1',
    '-f', 'null', '-'
  ], timeout);

  const result = {
    integrated: null,    // I (Integrated loudness)
    truePeak: null,      // TP (True Peak)
    lra: null,           // LRA (Loudness Range)
    threshold: null,     // Threshold
    target: -23          // Default target
  };

  for (const line of stderr.split('\n')) {
    const match = line.match(/lavfi\.ebur128\.(\w+)=([\d.-]+)/);
    if (match) {
      const [, key, value] = match;
      const num = parseFloat(value);
      if (!isNaN(num)) {
        switch (key) {
          case 'I':
            result.integrated = num;
            break;
          case 'TP':
            result.truePeak = num;
            break;
          case 'LRA':
            result.lra = num;
            break;
          case 'Threshold':
            result.threshold = num;
            break;
        }
      }
    }
  }

  return result;
}

async function normalizeLoudness(ffmpeg, inputPath, outputPath, options = {}) {
  const {
    targetI = -23,
    targetTP = -1,
    targetLRA = 11,
    dualPass = true,
    printFormat = 'json'
  } = options;

  if (dualPass) {
    // First pass: measure
    const measured = await measureLoudness(ffmpeg, inputPath);

    // Second pass: normalize with measured values
    const args = [
      '-v', 'error',
      '-nostdin',
      '-i', inputPath,
      '-af', `loudnorm=I=${targetI}:TP=${targetTP}:LRA=${targetLRA}:measured_I=${measured.integrated || targetI}:measured_TP=${measured.truePeak || targetTP}:measured_LRA=${measured.lra || targetLRA}:measured_Threshold=${measured.threshold || -999}:offset=${measured.integrated ? (targetI - measured.integrated) : 0}:linear=true:print_format=${printFormat}`,
      '-c:a', 'pcm_s24le',
      '-ar', '48000',
      '-ac', '2',
      '-y', outputPath
    ];

    await runFFmpeg(ffmpeg, args, 60000);

    // Verify result
    const verified = await measureLoudness(ffmpeg, outputPath);
    return { ...verified, targetI, targetTP, targetLRA };
  } else {
    // Single pass
    const args = [
      '-v', 'error',
      '-nostdin',
      '-i', inputPath,
      '-af', `loudnorm=I=${targetI}:TP=${targetTP}:LRA=${targetLRA}:linear=true:print_format=${printFormat}`,
      '-c:a', 'pcm_s24le',
      '-ar', '48000',
      '-ac', '2',
      '-y', outputPath
    ];

    await runFFmpeg(ffmpeg, args, 60000);
    return await measureLoudness(ffmpeg, outputPath);
  }
}

function computeEventGain(videoSegmentLoudness, sfxLoudness, targetLoudness = -23, maxGainDb = 12, minGainDb = -60) {
  // Compute gain to match SFX loudness to video segment loudness
  // If video segment is -30 LUFS and SFX is -20 LUFS, we need -10 dB gain
  if (videoSegmentLoudness === null || sfxLoudness === null) {
    return -12; // Default fallback
  }

  const gainDb = videoSegmentLoudness - sfxLoudness;

  // Clamp to reasonable range
  return Math.max(minGainDb, Math.min(maxGainDb, gainDb));
}

async function measureSegmentLoudness(ffmpeg, videoPath, startTime, duration, timeout = 30000) {
  const segmentFile = path.join(path.dirname(videoPath), `segment-${crypto.randomUUID()}.wav`);

  try {
    await runFFmpeg(ffmpeg, [
      '-v', 'error',
      '-nostdin',
      '-ss', String(startTime),
      '-t', String(duration),
      '-i', videoPath,
      '-vn',
      '-ac', '2',
      '-ar', '48000',
      '-c:a', 'pcm_s24le',
      '-y', segmentFile
    ]);

    return await measureLoudness(ffmpeg, segmentFile);
  } finally {
    await fs.rm(segmentFile, { force: true }).catch(() => {});
  }
}

async function processMixLoudness(engine, inputPath, outputPath, options = {}) {
  const {
    targetI = -23,
    targetTP = -1,
    targetLRA = 11,
    printFormat = 'json'
  } = options;

  const args = [
    '-v', 'error',
    '-nostdin',
    '-i', inputPath,
    '-af', `loudnorm=I=${targetI}:TP=${targetTP}:LRA=${targetLRA}:linear=true:print_format=${printFormat}`,
    '-c:a', 'pcm_s24le',
    '-ar', '48000',
    '-ac', '2',
    '-y', outputPath
  ];

  await runFFmpeg(engine.ffmpeg, args, 120000);
  return await measureLoudness(engine.ffmpeg, outputPath);
}

module.exports = {
  runFFmpeg,
  measureLoudness,
  normalizeLoudness,
  computeEventGain,
  measureSegmentLoudness,
  processMixLoudness
};