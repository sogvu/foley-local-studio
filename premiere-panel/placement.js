// Pure helpers shared by the Premiere panel and Node tests (no Premiere APIs here).

// A cue at `cueTime` seconds of the source file lands on the sequence at
// clipStart + (cueTime - clipIn). Cues outside the clip's used range are skipped.
function planPlacements(cues, clip) {
  const placed = [], skipped = [];
  for (const cue of cues) {
    const time = Number(cue.time), duration = Number(cue.duration) || 0;
    if (!Number.isFinite(time) || time < clip.inPoint - 1e-6 || time >= clip.outPoint) { skipped.push(cue); continue; }
    placed.push({ ...cue, sequenceTime: clip.start + (time - clip.inPoint), length: Math.min(duration, clip.outPoint - time) });
  }
  return { placed, skipped };
}

// Two new audio tracks after the existing ones: Foley first, then SFX.
function trackFor(layer, audioTrackCount) { return audioTrackCount + (layer === 'sfx' ? 1 : 0); }

function fileName(file) { return String(file).split(/[\\/]/).pop(); }
function baseName(file) { return fileName(file).replace(/\.[^.]+$/, ''); }

function bridgeUrl(port) {
  const n = Number(port);
  if (!Number.isInteger(n) || n < 47811 || n > 47820) throw new Error('Cổng kết nối Foley không hợp lệ (' + port + ').');
  return 'http://127.0.0.1:' + n;
}

module.exports = { planPlacements, trackFor, fileName, baseName, bridgeUrl };
