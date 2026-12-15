'use strict';
// Where in a SFX file does "the hit" happen? Each library file gets an anchor (seconds from the file start):
//  - impacts, steps, knocks: the attack onset (the sound starts on the frame of contact),
//  - whooshes / swishes: the loudest point (the object passes the camera at the peak),
//  - risers / build-ups: the end of the build (the climax lands on the cue).
// The cue is then placed at  actionTime - (anchor - trimIn),  with the leading silence trimmed off.
// Anchors are measured once per file and kept in the SFX index (library.json) with the file's size and mtime,
// so only new or changed files are measured again. One FFmpeg read per file, only for files the Agent picks.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { frameDb, RATE, FRAME } = require('./original-audio.cjs');

const ANCHOR_VERSION = 1;
const STEP = FRAME / RATE; // 10 ms
const MAX_READ_SECONDS = 15;

function anchorKind(asset) {
  const text = `${asset?.name || asset?.title || ''} ${asset?.tags || ''}`.toLowerCase();
  if (/\b(riser|rise|rising|build ?ups?|uplifter|upsweep|reverse[ds]?|suck ?back)\b/.test(text)) return 'end';
  if (/\b(whoosh|swoosh|swish|swoop|swipe|pass ?by|fly ?by|zip|whip)\b/.test(text)) return 'peak';
  return 'onset';
}

// db: 10 ms frame levels of the file from 0 s. Returns seconds.
function envelopeAnchor(db, kind = 'onset') {
  if (!db.length) return null;
  let peakIndex = 0; for (let i = 1; i < db.length; i++) if (db[i] > db[peakIndex]) peakIndex = i;
  const peakDb = db[peakIndex];
  if (peakDb < -70) return null; // silent file
  const floor = Math.max(peakDb - 40, -70), attack = Math.max(peakDb - 20, -65);
  const head = Math.max(0, db.findIndex(v => v >= floor) - 1);
  let onset = db.findIndex(v => v >= attack); if (onset < 0) onset = peakIndex;
  onset = Math.max(head, onset - 1);
  let last = db.length - 1; while (last > peakIndex && db[last] < peakDb - 6) last--;
  const at = { onset, peak: peakIndex, end: last }[kind] ?? onset;
  return { kind, anchorSec: +(at * STEP).toFixed(3), headSec: +(head * STEP).toFixed(3), onsetSec: +(onset * STEP).toFixed(3), peakSec: +(peakIndex * STEP).toFixed(3), endSec: +(last * STEP).toFixed(3), peakDb: +peakDb.toFixed(1) };
}

function cachedAnchor(asset) {
  const a = asset?.anchor;
  return a && a.v === ANCHOR_VERSION && a.size === asset.size && a.mtimeMs === asset.mtimeMs && a.kind === anchorKind(asset) && Number.isFinite(a.anchorSec) ? a : null;
}

async function measure(engine, asset) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-anchor-'));
  try {
    const file = path.join(dir, 'a.raw');
    await engine.run(engine.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-t', String(MAX_READ_SECONDS), '-i', asset.path, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-y', file]);
    const raw = await fs.readFile(file), samples = new Float32Array(raw.length >> 1);
    for (let i = 0; i < samples.length; i++) samples[i] = raw.readInt16LE(i * 2) / 32768;
    return envelopeAnchor(frameDb(samples), anchorKind(asset));
  } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

// Returns the anchor (cached or freshly measured) or null when the file can't be read or is silent.
async function assetAnchor(engine, asset, dependencies = {}) {
  const hit = cachedAnchor(asset); if (hit) return hit;
  let found; try { found = await (dependencies.measure || measure)(engine, asset); } catch { return null; }
  if (!found) return null;
  const anchor = { v: ANCHOR_VERSION, size: asset.size, mtimeMs: asset.mtimeMs, ...found };
  const entry = engine.library?.find(a => a.id === asset.id);
  if (entry) { entry.anchor = anchor; try { await engine.saveLibrary?.(); } catch {} }
  asset.anchor = anchor;
  return anchor;
}

// Where the cue starts and which part of the file it plays, so the anchor lands on actionTime.
// pickIn: the file offset the model chose (usually 0). Uses the file anchor only when the pick starts at or
// before the sound itself; a pick from later in a long file keeps its own start (lead 0).
// An anchor far into the file (a long take with many hits, a loud bit late in a clip) is not trusted:
// the cue then starts on the action with the leading silence trimmed (lead 0).
const MAX_LEAD = Object.freeze({ onset: 0.5, peak: 1.5, end: 10 });
function placement(anchor, pickIn, actionTime) {
  if (!anchor || pickIn > anchor.headSec + 0.05 || anchor.anchorSec < pickIn) return null;
  let trimIn = Math.max(pickIn, anchor.headSec), lead = Math.max(0, anchor.anchorSec - trimIn);
  if (lead > (MAX_LEAD[anchor.kind] ?? MAX_LEAD.onset)) lead = 0;
  let start = actionTime - lead;
  if (start < 0) { trimIn += -start; lead += start; start = 0; }
  return { time: +start.toFixed(3), trimIn: +trimIn.toFixed(3), lead: +lead.toFixed(3) };
}

module.exports = { MAX_LEAD, ANCHOR_VERSION, anchorKind, envelopeAnchor, cachedAnchor, assetAnchor, placement, measure };
