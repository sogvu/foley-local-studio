# Kế hoạch triển khai: Natural Foley Quality (Spec 004)

**Phiên bản**: 0.5.0
**Ngày**: 2026-12-07
**Trạng thái**: Sẵn sàng triển khai

---

## 1. Tổng quan kiến trúc

Mở rộng 4 module cốt lõi + thêm 4 module mới, tuân thủ Constitution:

| Module hiện có | Thay đổi chính |
|----------------|----------------|
| `src/ai.cjs` | Adaptive frame sampling, motion vectors, enhanced prompt, bump PROMPT_VERSION |
| `src/vision.cjs` | Parse contact candidates, offset timing |
| `src/autosound.cjs` | Semantic search integration, audio-feature-aware choose(), bump VERSION |
| `src/core.cjs` | Per-event gain staging, EBU R128 loudnorm, material-aware fades, A/B preview |

| Module mới | Chức năng |
|------------|-----------|
| `src/audio-features.cjs` | FFmpeg astats/ebur128 → spectral centroid, RMS, ZCR, flux, MFCC |
| `src/embedding-search.cjs` | Ollama nomic-embed-text → query/asset embeddings, cosine similarity |
| `src/onset.cjs` | Cross-correlation + improved silencedetect onset alignment |
| `src/loudness.cjs` | EBU R128 measurement + dual-pass normalization |
| `src/mix.cjs` | Render mix with gain staging, A/B preview loudness-matched |

---

## 2. Phân tích tuân thủ Constitution

| Nguyên tắc | Đáp ứng | Ghi chú |
|------------|---------|---------|
| I. Âm tự nhiên, Editor duyệt | ✅ | Recall≥85%, Precision≥90%, unapproved default, A/B listening |
| II. Giữ media, nhớ kho | ✅ | Read-only media, incremental audio features, atomic writes |
| III. Khóa API, giới hạn lượt | ✅ | Local-only (Ollama + FFmpeg), Epidemic quota respected |
| IV. Máy phổ thông, xuất Premiere | ✅ | CPU-only, <1GB VRAM, WAV 24-bit/48kHz stereo |
| V. UI rõ ràng, test đúng mức | ✅ | 3S Media layout, metrics-defined, physical listening checklist |

---

## 3. Giai đoạn triển khai

### Giai đoạn A: Foundation (Tuần 1-2) - Không phụ thuộc lẫn nhau

| Task | Module | Mô tả | Definition of Done |
|------|--------|-------|-------------------|
| A1 | `audio-features.cjs` | Extract: spectral centroid, RMS, ZCR, spectral flux, MFCC(13) via FFmpeg `astats`+`ebur128`. Cache JSON per asset. | Unit test: extracts known features from fixture WAV; cache hit on second call |
| A2 | `embedding-search.cjs` | Ollama `nomic-embed-text` embed(query). Batch embed assets. Cosine similarity search. Cache embeddings. | Unit test: "footstep on wood" ranks wood-footstep > metal-footstep > wood-impact |
| A3 | `onset.cjs` | Cross-correlation (video has audio) + spectral-flux onset (silent video). Returns trimIn offset. | Unit test: 120ms leading silence → offset ≈0.120±0.050 |
| A4 | `loudness.cjs` | `measureLoudness()` via `ebur128`. `normalizeLoudness()` dual-pass `loudnorm`. `computeEventGain()`. | Unit test: -23 LUFS target ±1 LU; true peak ≤-1 dBTP |

**Integration Test A**: `node scripts/test-foundation.cjs` runs all 4 modules on fixture assets.

---

### Giai đoạn B: Video Analysis Enhancement (Tuần 2-3) - Phụ thuộc A

| Task | Module | Mô tả | Definition of Done |
|------|--------|-------|-------------------|
| B1 | `ai.cjs` + `vision.cjs` | Adaptive sampling: 8 frames/segment (up from 4). FFmpeg `minterpolate=mvp` → motion vectors. Detect contact spikes (magnitude drop/rise). | Unit test: motion vectors extracted; contact candidates at known impact times |
| B2 | `ai.cjs` | Enhanced prompt: include contact candidate timestamps + ROI descriptions. Bump `PROMPT_VERSION` to `local-natural-v050-smart-analysis`. | Unit test: model output includes `visibleCause: true` only for contact frames |
| B3 | `vision.cjs` | Parse contact candidates into event suggestions with precise timing. | Unit test: contact candidate at 2.1s → event.time ≈2.1 |

**Integration Test B**: Analyze 6s fixture video with 3 footsteps → `detected≥3`, `matched≥3`, onset error ≤50ms.

---

### Giai đoạn C: SFX Search & Selection (Tuần 3-4) - Phụ thuộc A, B

| Task | Module | Mô tả | Definition of Done |
|------|--------|-------|-------------------|
| C1 | `autosound.cjs` | Integrate `semanticSearch()` before `buildJobs()`. Union local + Epidemic candidates. Dedupe by acoustic similarity (MFCC cosine >0.95). | Unit test: semantic results ranked above fuzzy; epidemic+local deduped |
| C2 | `autosound.cjs` | Enhanced `choose()`: prompt includes audio features vector. Model scores metadata (0.7) + audio (0.7) → combined ≥0.8. Bump `VERSION` to `local-epidemic-natural-v2`. | Unit test: sharp impact query chooses high-flux asset over low-flux |
| C3 | `autosound.cjs` | Cache audio features + embeddings in analysis cache. Invalidate on version bump. | Unit test: second analyze() uses cached features (no FFmpeg re-run) |

**Integration Test C**: Full `auto.analyze()` on fixture video → events have `audioMatchScore`, `metadataConfidence`, combined confidence ≥0.8.

---

### Giai đoạn D: Mix & Export (Tuần 4-5) - Phụ thuộc A, C

| Task | Module | Mô tả | Definition of Done |
|------|--------|-------|-------------------|
| D1 | `core.cjs` (export) | Per-event gain staging: measure video segment loudness at event time, match SFX to local context. Material-aware fade curves (wood=fast attack, metal=slower). | Unit test: event gainDb computed from loudness match; fade profile per material |
| D2 | `core.cjs` (export) | EBU R128 dual-pass on final mix: `loudnorm=I=-23:TP=-1:LRA=11`. Separate stems (A1/A2/A3) + preview. | Unit test: output WAV measures -23±1 LUFS, TP≤-1 dBTP |
| D3 | `mix.cjs` + `preview.cjs` | A/B preview: render original vs mixed, loudness-matched for instant switch. | Unit test: `|originalLUFS - mixedLUFS| ≤ 1 LU` |
| D4 | UI (`src/ui/app.js`) | A/B button in player. Yellow "Chưa duyệt" badge. Approve/Reject/Modify workflow. | Manual test: click A/B → no volume jump; approve → green badge |

**Integration Test D**: Export project → 3 WAV stems + preview all -23 LUFS; Premiere import sync verified.

---

### Giai đoạn E: Testing & Verification (Tuần 5-6)

| Task | Mô tả | Definition of Done |
|------|-------|-------------------|
| E1 | Ground-truth test set: 20 videos (footstep, impact, splash, door, vehicle, static) with annotated timestamps | `scripts/validate-spec004.cjs` runs all, outputs metrics.json |
| E2 | Physical listening checklist (Spec §9) documented for Editor | `docs/listening-checklist.md` created |
| E3 | Premiere round-trip test scripted | `scripts/premiere-roundtrip.cjs` (manual verify) |
| E4 | Blind A/B test protocol (P2) documented | `docs/blind-test-protocol.md` |

**Exit Criteria**: All success criteria (Spec §4) met on test set.

---

## 4. Version Bumps & Cache Invalidation

| Constant | File | Current | New | Invalidation |
|----------|------|---------|-----|--------------|
| `PROMPT_VERSION` | `src/ai.cjs` | `local-natural-v040-sheet-instruct4` | `local-natural-v050-smart-analysis` | Analysis cache auto-invalidated |
| `VERSION` | `src/autosound.cjs` | `local-epidemic-natural-v1` | `local-epidemic-natural-v2` | Agent-selection cache auto-invalidated |
| `AUDIO_FEATURES_VERSION` | `src/audio-features.cjs` | N/A | `v1` | Feature cache keyed by version |

---

## 5. Dependencies & Risks

| Dependency | Version | Risk | Mitigation |
|------------|---------|------|------------|
| FFmpeg | ≥6.0 | `ebur128`, `astats`, `minterpolate`, `loudnorm` filters required | Check at startup; graceful fallback |
| Ollama | Latest | `nomic-embed-text` model pull needed | Auto-pull on first use |
| Node.js | ≥20 | Native fetch, AbortSignal, crypto | Already satisfied |

**Risks**:
1. **Model 2B misses fast actions** → Optical Flow pre-filter reduces search space
2. **Embedding search slow >10k assets** → Start flat O(n); add FAISS index P2
3. **Audio features insufficient for similar materials** → Combined metadata(0.7)+audio(0.7) threshold
4. **Loudness norm kills dynamics** → Per-event gain staging, not whole-clip

---

## 6. File Manifest (New/Modified)

### New Files
```
src/audio-features.cjs
src/embedding-search.cjs
src/onset.cjs
src/loudness.cjs
src/mix.cjs
test/audio-features.test.cjs
test/embedding-search.test.cjs
test/onset.test.cjs
test/loudness.test.cjs
test/mix.test.cjs
scripts/test-foundation.cjs
scripts/validate-spec004.cjs
docs/listening-checklist.md
docs/blind-test-protocol.md
```

### Modified Files
```
src/ai.cjs              # Adaptive frames, motion vectors, enhanced prompt, PROMPT_VERSION bump
src/vision.cjs          # Contact candidate parsing
src/autosound.cjs       # Semantic search, audio-aware choose, VERSION bump
src/core.cjs            # Per-event gain, EBU R128 export, material fades
src/preview.cjs         # A/B preview loudness-matched
src/ui/app.js           # A/B button, approval workflow badges
src/ui/index.html       # UI structure for new controls
src/settings.cjs        # New settings: embeddingModel, loudnessTarget, materialFadeProfiles
package.json            # Version 0.5.0
```

---

## 7. Testing Strategy

| Layer | Tool | Scope |
|-------|------|-------|
| Unit | `node --test test/*.test.cjs` | Each new module + modified functions |
| Integration | `scripts/test-foundation.cjs` | Foundation modules together |
| Integration | `scripts/api-smoke.cjs` | Full pipeline (mock AI/MCP) |
| Integration | `scripts/validate-spec004.cjs` | Ground-truth metrics |
| E2E | Manual + `scripts/preview-smoke.cjs` | UI, A/B, Premiere import |

**Test Data**: Fixture videos in `test/fixtures/` (generated by `scripts/api-smoke.cjs`), ground-truth annotations in `test/fixtures/ground-truth.json`.

---

## 8. Rollout Plan

| Phase | Branch | Validation |
|-------|--------|------------|
| Dev | `feature/004-natural-foley-quality` | All unit + integration tests pass |
| Staging | Merge to `master` | `validate-spec004.cjs` metrics meet targets |
| Release | Tag `v0.5.0` | Package portable, checksum, verify |

---

## 9. Effort Estimate

| Giai đoạn | Task | Estimate (dev-days) |
|-----------|------|---------------------|
| A | Foundation (4 modules) | 8 |
| B | Video Analysis | 5 |
| C | Search & Selection | 5 |
| D | Mix & Export | 6 |
| E | Testing & Verification | 4 |
| **Total** | | **~28 dev-days** |

---

## 10. Handoff Notes

- **Không đổi connector Epidemic** - chỉ dùng union candidate set
- **Không đọc/gọi API thật** trong dev/test - chỉ mock/fixture
- **Giữ backward compatibility** - cache version bump tự invalidate
- **Editor approval mandatory** - mọi mốc AI đều `approved: false` mặc định
- **Physical listening** - chỉ đánh giá chất lượng khi Editor đã nghe duyệt

---

**Sẵn sàng cho `$speckit-tasks` để chia task chi tiết.**