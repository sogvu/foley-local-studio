# Quickstart: Natural Foley Quality (Spec 004)

**Purpose**: Runnable validation scenarios proving the feature works end-to-end.
**Prerequisites**: See [Development Setup](#development-setup) below.

---

## Development Setup

```powershell
# 1. Clone / open repository
cd "C:\Users\Admin\Documents\ChatGPT\Tạo AI Agent cho Edit"

# 2. Install dependencies
npm install

# 3. Start Ollama (if not running)
ollama serve
ollama pull qwen3-vl:2b-instruct
ollama pull nomic-embed-text

# 4. Verify FFmpeg ≥6.0
ffmpeg -version

# 5. Run test suite (baseline)
rtk proxy node --test test/*.test.cjs
# Expected: 35 pass, 0 fail
```

---

## Validation Scenarios

### Scenario 1: Smart Video Analysis Detects Fast Actions

**Goal**: Verify adaptive frame sampling + motion analysis catches sub-second contacts.

**Setup**:
```javascript
// Create test video: 6s clip with 3 footstep impacts at 1.2s, 2.8s, 4.5s (each 0.15s contact)
// Use scripts/api-smoke.cjs fixture generator or record real footage
```

**Run**:
```powershell
# Analyze with new smart analysis (cache disabled)
$env:FOLEY_DATA_DIR = "C:\temp\foley-test-001"
node -e "
const auto = require('./src/autosound.cjs');
const ai = require('./src/ai.cjs');
// ... setup engine, video, options with useCache: false
const result = await auto.analyze(engine, video, options, signal, deps);
console.log('Detected:', result.detected, 'Matched:', result.matched);
console.log('Events:', result.events.map(e => ({time: e.time, query: e.query})));
"
```

**Expected**:
- `detected ≥ 3` (all 3 footsteps found)
- `matched ≥ 3` (all 3 get SFX assigned)
- Event times within ±0.1s of ground truth (1.2, 2.8, 4.5)
- No events for static frames

**Pass Criteria**: All 3 detected + matched, onset error ≤50ms median.

---

### Scenario 2: Semantic Search Finds Correct Material

**Goal**: Verify embedding search ranks "footstep on wood" > "footstep" > "wood" for wood footstep query.

**Setup**:
```javascript
// Library contains:
// - wood-footstep-01.wav (tags: footstep,wood)
// - metal-footstep-01.wav (tags: footstep,metal)
// - wood-impact-01.wav (tags: impact,wood)
// - ambient-forest.wav (tags: ambience,forest) - should be filtered by natural()
```

**Run**:
```powershell
node -e "
const { semanticSearch } = require('./src/embedding-search.cjs');
const assets = [...]; // load test assets with embeddings
const results = await semanticSearch('footstep on wet wood', assets, 5);
console.log(results.map(r => ({id: r.assetId, score: r.score, metadata: r.metadataScore, audio: r.audioScore})));
"
```

**Expected**:
1. `wood-footstep-01.wav` - highest combined score (metadata + audio match)
2. `wood-impact-01.wav` - lower (action mismatch)
3. `metal-footstep-01.wav` - lower (material mismatch)
4. `ambient-forest.wav` - excluded by `natural()` filter

**Pass Criteria**: Top result is correct material+action; ambience excluded.

---

### Scenario 3: Audio-Feature-Aware Selection

**Goal**: Verify `choose()` uses audio features (centroid, flux) to distinguish similar metadata.

**Setup**:
```javascript
// Two assets with similar tags but different audio:
// A: "wood impact" - low centroid, high flux (sharp transient)
// B: "wood scrape" - mid centroid, low flux (sustained friction)
```

**Run**:
```powershell
node -e "
const auto = require('./src/autosound.cjs');
// Event: {query: 'sharp wood impact', reason: 'hammer hits wood'}
// Candidates: [A, B] with audioFeatures
const chosen = await auto.choose(event, candidates, options, signal, fetcher);
console.log('Chosen:', chosen?.asset?.name, 'Reason:', chosen?.reason);
"
```

**Expected**: Chooses A (sharp impact) over B (scrape) because spectral flux matches "sharp".

**Pass Criteria**: Correct asset chosen with `audioMatchScore ≥ 0.7`.

---

### Scenario 4: Onset Alignment Accuracy

**Goal**: Verify SFX onset aligned to video contact within 50ms.

**Setup**:
```javascript
// Video has audible footstep at 2.000s (ground truth)
// SFX file has 120ms leading silence
```

**Run**:
```powershell
node -e "
const { alignOnset } = require('./src/onset.cjs');
const offset = await alignOnset(engine, videoPath, sfxPath, 2.0, true);
console.log('TrimIn offset:', offset, 'Expected: ~0.120');
"
```

**Expected**: `trimInOffset ≈ 0.120` (removes leading silence)

**Pass Criteria**: `|offset - 0.120| ≤ 0.050` (50ms tolerance)

---

### Scenario 5: Loudness Normalization (EBU R128)

**Goal**: Verify export WAV meets -23 LUFS ±1 LU, true peak ≤ -1 dBTP.

**Run**:
```powershell
# Export a project with mixed Foley/SFX
node -e "
const engine = ...;
const result = await engine.export(video, events, outputDir, {keepOriginal: true});
console.log('Output:', result.output);
"

# Measure with FFmpeg
ffmpeg -i "output/Nghe-thu_Tong-hop.wav" -af ebur128=metadata=1 -f null -
```

**Expected Output**:
```
Integrated loudness: -23.0 LUFS (target)
True peak: -1.0 dBTP (limit)
LRA: ≤ 11 LU
```

**Pass Criteria**: Integrated LUFS ∈ [-24, -22], True Peak ≤ -1 dBTP.

---

### Scenario 6: A/B Preview Loudness-Matched

**Goal**: Verify instant A/B switch with matched loudness (no volume jump).

**Run**:
```powershell
# In UI: Click "A/B" button during playback
# Or via API:
node -e "
const { renderABPreview } = require('./src/mix.cjs');
const result = await renderABPreview(engine, video, events, outputPath);
console.log('Original LUFS:', result.originalLUFS, 'Mixed LUFS:', result.mixedLUFS);
"
```

**Expected**: `|originalLUFS - mixedLUFS| ≤ 1 LU`

**Pass Criteria**: Loudness difference ≤1 LU (imperceptible jump).

---

### Scenario 7: Editor Approval Workflow

**Goal**: Verify events start unapproved, Editor can approve/reject/modify.

**Run**:
```powershell
# 1. Analyze video → events autoAssigned=true, approved=false
# 2. UI: Timeline shows yellow badges "Chưa duyệt"
# 3. Editor clicks "Duyệt" → approved=true, badge green
# 4. Editor clicks "Từ chối" → event removed, unmatched++
# 5. Editor modifies gain/trim → approved=false (re-review)
```

**Pass Criteria**: 
- All AI events start `approved: false`
- Approve → `approved: true`
- Reject → event removed from timeline
- Modify → `approved: false` (requires re-approval)

---

### Scenario 8: Premiere Round-Trip

**Goal**: Verify exported WAV + XML import correctly in Premiere Pro.

**Setup**: Adobe Premiere Pro installed.

**Run**:
1. Export project from app → `output/` folder
2. Open Premiere, create new project
3. Import `A1_Am-goc.wav`, `A2_Foley.wav`, `A3_SFX.wav`
4. Drag all 3 to timeline at same start timecode
5. Verify: sync, duration match video, stereo 24-bit/48kHz
6. (Optional) Import `Premiere_Thu-nghiem.xml` → verify sequence

**Pass Criteria**:
- All 3 WAV files same duration as video
- No drift over 10-minute clip
- Stereo, 24-bit, 48kHz confirmed in Premiere
- XML import creates correct sequence (experimental)

---

### Scenario 9: Physical Listening Checklist

**Goal**: Human validation protocol for "naturalness".

**Checklist** (Editor performs per event):
- [ ] **Gain**: SFX sits naturally in mix, not louder/quieter than context
- [ ] **Timing**: Onset matches visual contact (no early/late feel)
- [ ] **Fade**: Attack/decay feels natural for material (no "pop" or "cut")
- [ ] **Material**: Sounds like the seen surface (wood≠metal≠cloth)
- [ ] **No artifacts**: No clicks, pops, aliasing, phase issues
- [ ] **A/B blind**: Cannot reliably identify which is AI-added in 10-switch test

**Pass Criteria**: ≥80% events pass all checklist items without modification.

---

## Metrics Collection (Automated)

Run after each scenario to collect success criteria data:

```powershell
# Run full validation suite
node scripts/validate-spec004.cjs
# Outputs: metrics.json with all measurements
```

**Target Metrics** (from spec):

| Metric | Target | Measurement |
|--------|--------|-------------|
| Action Detection Recall | ≥85% | Scenario 1 |
| Action Detection Precision | ≥90% | Scenario 1 |
| Material Match Accuracy | ≥80% | Scenario 2 |
| Onset Alignment Error | ≤50ms median | Scenario 4 |
| Loudness Consistency | ±1 LU | Scenario 5, 6 |
| Editor Approval Rate | ≥80% | Scenario 7, 9 |

---

## Regression Tests (Must Stay Green)

```powershell
# 1. All existing unit tests
rtk proxy node --test test/*.test.cjs
# 35 pass, 0 fail

# 2. API smoke (mock AI/MCP)
node scripts/api-smoke.cjs
# Completes without error, outputs to test-output/

# 3. Preview smoke (long clip)
FOLEY_UI_SMOKE=1 node scripts/preview-smoke.cjs
# Completes, preview seeks past 60s work

# 4. Library integrity
node -e "
const { Engine } = require('./src/core.cjs');
const engine = new Engine({dataDir: '...', ffmpeg: 'ffmpeg', ffprobe: 'ffprobe'});
await engine.init();
console.log('Library:', engine.libraryInfo());
"
# Loads without error, catalog intact
```

---

## Troubleshooting

| Issue | Check |
|-------|-------|
| `ollama: connection refused` | `ollama serve` running? Port 11434 free? |
| `PROMPT_VERSION` cache not invalidating | Bump version in `src/ai.cjs`, delete `cache/analysis/` |
| `VERSION` (autosound) cache stale | Bump in `src/autosound.cjs`, delete `cache/agent-selection/` |
| Audio features not computed | Check FFmpeg `astats`/`ebur128` filters available |
| Embedding search slow | First run builds embeddings; subsequent uses cache |
| Onset alignment fails | Video must have audio for cross-correlation; silent video uses silencedetect fallback |

---

## Next Steps After Validation

1. **All scenarios pass** → Proceed to `$speckit-tasks` for implementation breakdown
2. **Any scenario fails** → Debug, fix, re-run; update spec if requirements change
3. **Metrics below target** → Analyze failure mode, iterate on model/prompt/parameters

---

**Reference Artifacts**:
- [spec.md](spec.md) - Full requirements
- [research.md](research.md) - Technical decisions
- [data-model.md](data-model.md) - Entity schemas
- [contracts/](contracts/) - Interface contracts