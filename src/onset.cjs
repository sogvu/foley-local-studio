'use strict';
const { runFFmpeg } = require('./utils.cjs');

const FFMPEG_TIMEOUT = 30000;

// FFmpeg hiện tại không có filter "crosscorrelation" (đã kiểm tra trên bản dựng Linux và danh sách filter),
// nên đường này luôn thất bại. Giữ hàm để tương thích API, nhưng trả null ngay mà không ghi file tạm.
// Muốn dùng lại phải hiện thực tương quan chéo bằng JavaScript trên PCM đã giải mã.
async function crossCorrelationOnset(ffmpeg, videoPath, sfxPath, eventTime, videoDuration, tolerance = 0.05) {
  void ffmpeg; void videoPath; void sfxPath; void eventTime; void videoDuration; void tolerance;
  return null;
}

async function silencedetectOnset(ffmpeg, sfxPath, thresholdDb = -42, minDuration = 0.015) {
  // Use FFmpeg silencedetect to find leading silence in SFX
  const { stderr } = await runFFmpeg(ffmpeg, [
    '-v', 'info',
    '-nostdin',
    '-i', sfxPath,
    '-af', `silencedetect=noise=${thresholdDb}dB:d=${minDuration}`,
    '-f', 'null', '-'
  ], { timeout: FFMPEG_TIMEOUT });

  // Parse silencedetect output
  const silenceStarts = [];
  const silenceEnds = [];

  for (const line of stderr.split('\n')) {
    const startMatch = line.match(/silence_start:\s*([\d.-]+)/);
    const endMatch = line.match(/silence_end:\s*([\d.-]+)/);
    if (startMatch) silenceStarts.push(parseFloat(startMatch[1]));
    if (endMatch) silenceEnds.push(parseFloat(endMatch[1]));
  }

  // Find leading silence (silence starting at or near 0)
  for (let i = 0; i < silenceStarts.length; i++) {
    if (silenceStarts[i] <= 0.02 && silenceEnds[i] && silenceEnds[i] > silenceStarts[i]) {
      const silenceDuration = silenceEnds[i] - silenceStarts[i];
      if (silenceDuration >= minDuration) {
        return { offset: silenceEnds[i], confidence: 0.8, method: 'silencedetect' };
      }
    }
  }

  return { offset: 0, confidence: 0.5, method: 'silencedetect-none' };
}

// Tìm frame có spectral flux nổi bật nhất so với mức nền của chính file.
// Heuristic chưa được kiểm chứng bằng nghe duyệt: chỉ đánh dấu khi đỉnh gấp ≥ 4 lần trung vị.
async function spectralFluxOnset(ffmpeg, sfxPath, minRatio = 4) {
  const { stdout } = await runFFmpeg(ffmpeg, [
    '-hide_banner',
    '-nostats',
    '-nostdin',
    '-i', sfxPath,
    '-vn',
    '-af', 'aspectralstats=win_size=2048:measure=flux,ametadata=mode=print:file=-',
    '-f', 'null', '-'
  ], { timeout: FFMPEG_TIMEOUT });

  const frames = [];
  let frameTime = null;
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const timeMatch = /pts_time:([\d.]+)/.exec(line);
    if (line.startsWith('frame:') && timeMatch) { frameTime = parseFloat(timeMatch[1]); continue; }
    const fluxMatch = /lavfi\.aspectralstats\.\d+\.flux=(\S+)/.exec(line);
    if (fluxMatch && frameTime !== null) {
      const flux = Number(fluxMatch[1]);
      if (Number.isFinite(flux)) frames.push({ time: frameTime, flux });
    }
  }

  if (frames.length < 3) return { offset: 0, confidence: 0.5, method: 'spectral-flux-none' };

  const sorted = frames.map(f => f.flux).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const peak = frames.reduce((best, f) => (f.flux > best.flux ? f : best), frames[0]);
  const ratio = median > 0 ? peak.flux / median : Infinity;

  if (ratio >= minRatio && peak.time > 0) {
    return { offset: peak.time, confidence: Math.min(ratio / (minRatio * 3), 1), method: 'spectral-flux' };
  }

  return { offset: 0, confidence: 0.5, method: 'spectral-flux-none' };
}

async function alignOnset(engine, videoPath, sfxPath, eventTime, videoHasAudio = true, videoDuration) {
  const tolerance = 0.05; // 50ms tolerance

  // Method 1: Cross-correlation (hiện luôn null vì filter không tồn tại; giữ thứ tự để dễ hiện thực lại)
  if (videoHasAudio) {
    try {
      const result = await crossCorrelationOnset(engine.ffmpeg, videoPath, sfxPath, eventTime, videoDuration, tolerance);
      if (result && result.offset > 0 && result.offset <= tolerance) {
        return result;
      }
    } catch (e) {
      // Fall through to next method
    }
  }

  // Method 2: Silencedetect on SFX (works for silent video too)
  try {
    const result = await silencedetectOnset(engine.ffmpeg, sfxPath);
    if (result && result.offset > 0) {
      return result;
    }
  } catch (e) {
    // Fall through to next method
  }

  // Method 3: Spectral flux onset detection
  try {
    const result = await spectralFluxOnset(engine.ffmpeg, sfxPath);
    if (result && result.offset > 0) {
      return result;
    }
  } catch (e) {
    // Fall through
  }

  // Default: no offset
  return { offset: 0, confidence: 0, method: 'none' };
}

module.exports = {
  crossCorrelationOnset,
  silencedetectOnset,
  spectralFluxOnset,
  alignOnset,
  runFFmpeg
};
