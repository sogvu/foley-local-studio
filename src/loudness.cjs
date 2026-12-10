'use strict';
const path = require('node:path');
const { runFFmpeg, withTempDir } = require('./utils.cjs');

// Đọc phần Summary do filter ebur128 in ra khi kết thúc (mức log mặc định, không dùng -v error).
// Trả về null cho từng trường không đọc được thay vì ném lỗi, để gọi lại vẫn an toàn.
function parseEbur128Summary(stderr) {
  const text = String(stderr || '');
  const pick = (re) => {
    const match = re.exec(text);
    if (!match) return null;
    const value = Number(match[1]);
    return Number.isFinite(value) ? value : null;
  };
  return {
    integrated: pick(/Integrated loudness:[\s\S]*?\bI:\s+(\S+)\s+LUFS/),
    threshold: pick(/Integrated loudness:[\s\S]*?Threshold:\s+(\S+)\s+LUFS/),
    lra: pick(/Loudness range:[\s\S]*?LRA:\s+(\S+)\s+LU/),
    truePeak: pick(/True peak:[\s\S]*?Peak:\s+(\S+)\s+dBFS/)
  };
}

async function measureLoudness(ffmpeg, filePath, timeout = 30000) {
  const { stderr } = await runFFmpeg(ffmpeg, [
    '-hide_banner',
    '-nostats',
    '-nostdin',
    '-i', filePath,
    '-af', 'ebur128=peak=true',
    '-f', 'null', '-'
  ], { timeout });

  return {
    ...parseEbur128Summary(stderr),
    target: -23 // Mức mục tiêu mặc định
  };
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

    await runFFmpeg(ffmpeg, args, { timeout: 60000 });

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

    await runFFmpeg(ffmpeg, args, { timeout: 60000 });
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
  // File WAV tạm được tạo trong thư mục tạm của hệ thống và xóa sau khi đo.
  return withTempDir('foley-segment-', async (dir) => {
    const segmentFile = path.join(dir, 'segment.wav');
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
    ], { timeout });

    return measureLoudness(ffmpeg, segmentFile, timeout);
  });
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

  await runFFmpeg(engine.ffmpeg, args, { timeout: 120000 });
  return await measureLoudness(engine.ffmpeg, outputPath);
}

module.exports = {
  parseEbur128Summary,
  measureLoudness,
  normalizeLoudness,
  computeEventGain,
  measureSegmentLoudness,
  processMixLoudness,
  runFFmpeg
};
