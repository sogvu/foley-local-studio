# Research: Natural Foley Quality (Spec 004)

**Generated**: 2026-12-07
**Status**: Complete - All NEEDS CLARIFICATION resolved

---

## 1. Technical Context & Decisions

### 1.1 Embedding Model Choice

**Decision**: Use **Ollama `nomic-embed-text`** (local, 137M params) for semantic search embeddings.

**Rationale**:
- Runs fully local via existing Ollama infrastructure (no new dependencies)
- 768-dim vectors, good for cross-lingual (VI/EN) semantic similarity
- Fast inference (~50ms on i5-12400F), low VRAM (~1GB)
- Avoids Python/sentence-transformers dependency complexity

**Alternatives Considered**:
| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| `sentence-transformers/all-MiniLM-L6-v2` (Python) | Proven quality, 384-dim | Requires Python env, heavier | Rejected - dependency burden |
| `Ollama mxbai-embed-large` | 1024-dim, better quality | 334M params, slower, more VRAM | Rejected - overkill for 16GB RAM |
| FAISS + precomputed embeddings | Fast search | Need index rebuild on library change | Deferred to P2 (use flat search first) |

**Implementation**: Add `embeddingModel` setting (default: `nomic-embed-text`), embed query + asset metadata (name + tags + description) on-the-fly for search, cache embeddings per asset in library index.

---

### 1.2 Optical Flow / Motion Analysis

**Decision**: Use **FFmpeg `minterpolate` + `tblend`** for frame difference analysis, compute motion magnitude per region. No OpenCV dependency.

**Rationale**:
- FFmpeg already in pipeline, no new binary
- `minterpolate` can output motion vectors (MVP mode)
- Sufficient for detecting "contact events" (sudden motion stop/start)
- Runs on CPU, fits 16GB RAM constraint

**Alternatives Considered**:
| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| OpenCV `calcOpticalFlowFarneback` | Accurate, dense flow | New native dependency (node-opencv), build complexity | Rejected |
| TensorFlow.js MoveNet | Pose-based contact | Heavy, overkill for contact detection | Rejected |
| Frame difference (simple) | Trivial to implement | Misses fast motion, noisy | Baseline only |

**Implementation**: 
- Sample 8 frames/segment (up from 4), compute frame-to-frame difference magnitude
- Detect "contact spikes": sudden motion magnitude drop (impact) or rise (footstep push-off)
- Feed contact timestamps + regions to vision model as additional context

---

### 1.3 Audio Feature Extraction (FFmpeg)

**Decision**: Use **FFmpeg `astats` + `ebur128` + `showfreqs`** for audio features. Compute in Node.js from JSON output.

**Features to Extract** (per SFX asset, cached):
| Feature | FFmpeg Filter | Use Case |
|---------|---------------|----------|
| Spectral Centroid | `astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.Spectral_Centroid` | Brightness → material (metal=high, wood=mid, cloth=low) |
| RMS Energy | `ebur128=metadata=1` → `M` (momentary) | Loudness → impact force |
| Zero-Crossing Rate | `astats` → `Zero_Crossings` | Noisiness → friction vs impact |
| Spectral Flux | `astats` → `Spectral_Flux` | Transient density → attack sharpness |
| MFCC (13-coeff) | `showfreqs` → custom compute | Timbre fingerprint for dedupe |

**Implementation**: New module `src/audio-features.cjs` with `extractFeatures(assetPath)` → caches JSON in `%LOCALAPPDATA%\FoleyLocalStudio\cache\audio-features\{assetId}.json`

---

### 1.4 Loudness Normalization (EBU R128)

**Decision**: Use **FFmpeg `loudnorm` filter** in dual-pass mode for export. Per-event gain staging in mix.

**Rationale**:
- FFmpeg native, broadcast-standard
- Dual-pass: pass 1 measures, pass 2 normalizes
- Target: -23 LUFS integrated, -1 dBTP true peak
- Per-event: measure video segment loudness at event time, match SFX to local context

**Implementation**:
- `src/mix.cjs`: new `normalizeLoudness(input, targetLUFS)` using `loudnorm=I=-23:TP=-1:LRA=11:dual_mono=true:print_format=json`
- Gain staging: `gainDb = targetLUFS - measuredLUFS(eventSegment) + headroom`

---

### 1.5 Onset Alignment

**Decision**: **Cross-correlation** (FFmpeg `afir` + custom) when video has audio; **improved silencedetect** when video is silent.

**Rationale**:
- Cross-correlation: sub-sample accuracy (~1ms), robust to noise
- Silencedetect fallback: current -42dB/15ms too aggressive; use -50dB/5ms + spectral flux onset

**Implementation**: 
- `src/onset.cjs`: `alignOnset(videoPath, sfxPath, eventTime)` → returns `trimIn` offset
- Cache onset per (videoKey, sfxId, eventTime) tuple

---

### 1.6 Cache Strategy & Versioning

**Decision**: Bump versions for schema changes:
- `PROMPT_VERSION` (ai.cjs): `local-natural-v040-sheet-instruct4` → `local-natural-v050-smart-analysis`
- `VERSION` (autosound.cjs): `local-epidemic-natural-v1` → `local-epidemic-natural-v2`
- New: `AUDIO_FEATURES_VERSION` = `v1`

**Cache Invalidation**: 
- Library scan → recompute audio features for new/changed files
- Model/embedding change → invalidate vision cache + search embeddings
- Prompt version change → invalidate analysis cache (existing mechanism)

---

### 1.7 Constitution Compliance Check

| Principle | Spec 004 Alignment | Notes |
|-----------|-------------------|-------|
| I. Natural sound, Editor approval | ✅ Core goal: recall≥85%, precision≥90%, approval≥80% | Mandatory unapproved state, A/B listening |
| II. Preserve media, library memory | ✅ Read-only media, incremental index, cache audio features | No full re-scan, atomic writes |
| III. API keys protected, rate limits | ✅ Local-only (Ollama + FFmpeg), no cloud keys | Epidemic quota respected (maxSearches/Downloads) |
| IV. Windows i5-12400F/16GB/GTX1650 | ✅ CPU-only features, <1GB VRAM, FFmpeg native | No GPU compute, no large models |
| V. Clear UI, proper testing | ✅ 3S Media layout, metrics-defined, blind test protocol | Ground-truth test set, physical listening checklist |

**No violations** - all principles satisfied or enhanced.

---

## 2. Research Tasks Completed

| Unknown | Resolution | Artifact |
|---------|------------|----------|
| Embedding model | Ollama `nomic-embed-text` | research.md §1.1 |
| Motion analysis | FFmpeg minterpolate motion vectors | research.md §1.2 |
| Audio features | FFmpeg astats/ebur128 + Node.js | research.md §1.3 |
| Loudness norm | FFmpeg loudnorm dual-pass | research.md §1.4 |
| Onset alignment | Cross-correlation + improved silencedetect | research.md §1.5 |
| Cache versioning | Bump PROMPT_VERSION, VERSION, new AUDIO_FEATURES_VERSION | research.md §1.6 |

---

## 3. Implementation Sequence (Dependency Order)

```
Phase A: Foundation (no deps)
  ├─ A1: Audio features extraction module (src/audio-features.cjs)
  ├─ A2: Embedding search module (src/embedding-search.cjs)
  ├─ A3: Onset alignment module (src/onset.cjs)
  └─ A4: Loudness normalization module (src/loudness.cjs)

Phase B: Video Analysis Enhancement (depends on A)
  ├─ B1: Adaptive frame sampling + motion vectors (src/ai.cjs + src/vision.cjs)
  ├─ B2: Enhanced prompt with contact context (src/ai.cjs)
  └─ B3: Bump PROMPT_VERSION

Phase C: SFX Search & Selection (depends on A, B)
  ├─ C1: Semantic search integration (src/autosound.cjs)
  ├─ C2: Audio-feature-aware choose() (src/autosound.cjs)
  └─ C3: Bump VERSION (autosound)

Phase D: Mix & Export (depends on A, C)
  ├─ D1: Per-event gain staging + EBU R128 (src/core.cjs export)
  ├─ D2: Material-aware fade curves (src/core.cjs)
  └─ D3: A/B preview loudness-matched (src/preview.cjs + UI)

Phase E: Testing & Verification
  ├─ E1: Ground-truth test set (20 videos) + metrics
  ├─ E2: Physical listening checklist
  ├─ E3: Premiere round-trip test
  └─ E4: Blind A/B test protocol (P2)
```

---

## 4. Risk Register Updates

| Risk | Mitigation Status |
|------|-------------------|
| Model 2B misses fast action | Optical Flow pre-filter reduces search space; dense sampling at motion spikes |
| Embedding search slow >10k assets | Start with flat cosine similarity (O(n)); add FAISS index in P2 if needed |
| Audio features don't distinguish similar materials | Combine: metadata match (0.7) + audio match (0.7) → combined ≥0.8 |
| Loudness norm kills Foley dynamics | Per-event gain staging, not whole-clip normalization; preserve transient peaks |

---

**All clarifications resolved. Ready for Phase 1: Design & Contracts.**