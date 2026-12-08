'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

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

async function crossCorrelationOnset(ffmpeg, videoPath, sfxPath, eventTime, videoDuration, tolerance = 0.05) {
  // Extract video audio segment around event time (±200ms window)
  const windowStart = Math.max(0, eventTime - 0.2);
  const windowDuration = Math.min(0.4, videoDuration - windowStart);

  const videoAudioFile = path.join(path.dirname(videoPath), `video-audio-${crypto.randomUUID()}.wav`);
  const sfxAudioFile = path.join(path.dirname(sfxPath), `sfx-audio-${crypto.randomUUID()}.wav`);

  try {
    // Extract video audio segment
    await runFFmpeg(ffmpeg, [
      '-v', 'error',
      '-nostdin',
      '-ss', String(windowStart),
      '-t', String(windowDuration),
      '-i', videoPath,
      '-vn',
      '-ac', '1',
      '-ar', '16000',
      '-c:a', 'pcm_s16le',
      '-y', videoAudioFile
    ]);

    // Extract SFX audio (first 500ms for cross-correlation)
    await runFFmpeg(ffmpeg, [
      '-v', 'error',
      '-nostdin',
      '-i', sfxPath,
      '-t', '0.5',
      '-vn',
      '-ac', '1',
      '-ar', '16000',
      '-c:a', 'pcm_s16le',
      '-y', sfxAudioFile
    ]);

    // Cross-correlation using FFmpeg's afir or using a simple approach
    // We'll use the crosscorrelation filter
    const { stderr } = await runFFmpeg(ffmpeg, [
      '-v', 'error',
      '-nostdin',
      '-i', videoAudioFile,
      '-i', sfxAudioFile,
      '-filter_complex', '[0:a][1:a]crosscorrelation=size=65536:algorithm=fast',
      '-f', 'null', '-'
    ]);

    // Parse cross-correlation output to find peak
    const peakMatch = stderr.match(/max_correlation=([\d.-]+).*max_correlation_time=([\d.-]+)/);
    if (peakMatch) {
      const maxCorr = parseFloat(peakMatch[1]);
      const maxCorrTime = parseFloat(peakMatch[2]);

      if (maxCorr > 0.3) { // Threshold for meaningful correlation
        // maxCorrTime is the offset in the video audio where SFX best matches
        // Convert to trimIn offset for SFX
        const trimInOffset = Math.max(0, maxCorrTime);
        if (trimInOffset <= tolerance) {
          return { offset: trimInOffset, confidence: maxCorr, method: 'cross-correlation' };
        }
      }
    }

    return null;
  } finally {
    await fs.rm(videoAudioFile, { force: true }).catch(() => {});
    await fs.rm(sfxAudioFile, { force: true }).catch(() => {});
  }
}

async function silencedetectOnset(ffmpeg, sfxPath, thresholdDb = -42, minDuration = 0.015) {
  // Use FFmpeg silencedetect to find leading silence in SFX
  const { stderr } = await runFFmpeg(ffmpeg, [
    '-v', 'info',
    '-nostdin',
    '-i', sfxPath,
    '-af', `silencedetect=noise=${thresholdDb}dB:d=${minDuration}`,
    '-f', 'null', '-'
  ]);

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

async function spectralFluxOnset(ffmpeg, sfxPath, minFlux = 0.1) {
  // Use spectral flux to detect first significant transient
  const { stderr } = await runFFmpeg(ffmpeg, [
    '-v', 'error',
    '-nostdin',
    '-i', sfxPath,
    '-af', 'astats=metadata=1:reset=1,showfreqs=mode=line',
    '-f', 'null', '-'
  ]);

  // Parse spectral flux from astats
  let maxFlux = 0;
  let maxFluxTime = 0;

  for (const line of stderr.split('\n')) {
    const match = line.match(/lavfi\.astats\.(\d+)\.Spectral_flux=([\d.-]+)/);
    if (match) {
      const frame = parseInt(match[1]);
      const flux = parseFloat(match[2]);
      if (flux > maxFlux) {
        maxFlux = flux;
        maxFluxTime = frame * 0.01; // Approximate frame time
      }
    }
  }

  if (maxFlux > minFlux && maxFluxTime > 0) {
    return { offset: maxFluxTime, confidence: Math.min(maxFlux / 10, 1), method: 'spectral-flux' };
  }

  return { offset: 0, confidence: 0.5, method: 'spectral-flux-none' };
}

async function alignOnset(engine, videoPath, sfxPath, eventTime, videoHasAudio = true, videoDuration) {
  const tolerance = 0.05; // 50ms tolerance

  // Method 1: Cross-correlation (if video has audio)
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