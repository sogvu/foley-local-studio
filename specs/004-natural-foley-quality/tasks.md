---
description: "Task list for Natural Foley Quality (Spec 004)"
---

# Tasks: Natural Foley Quality

**Input**: Design documents from `specs/004-natural-foley-quality/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: Test tasks included per quickstart.md validation scenarios

**Organization**: Tasks grouped by user story (4 pillars + QA) to enable independent implementation and testing of each pillar.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3, US4, US5)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and version bump for cache invalidation

- [ ] T001 Update package.json version to 0.5.0
- [ ] T002 Bump `PROMPT_VERSION` in `src/ai.cjs` to `local-natural-v050-smart-analysis`
- [ ] T003 Bump `VERSION` in `src/autosound.cjs` to `local-epidemic-natural-v2`
- [ ] T004 [P] Add new settings keys in `src/settings.cjs`: `embeddingModel`, `loudnessTarget`, `materialFadeProfiles`, `audioFeaturesVersion`
- [ ] T005 [P] Create test fixtures directory `test/fixtures/` and `test/fixtures/ground-truth.json` for validation

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Four new core modules that ALL user stories depend on. **No user story work can begin until this phase is complete.**

- [ ] T006 [P] Implement `src/audio-features.cjs` — Extract spectral centroid, RMS, ZCR, spectral flux, MFCC(13) via FFmpeg `astats`+`ebur128`. Cache JSON per asset. Unit test: `test/audio-features.test.cjs`
- [ ] T007 [P] Implement `src/embedding-search.cjs` — Ollama `nomic-embed-text` embed(query), batch embed assets, cosine similarity search, cache embeddings. Unit test: `test/embedding-search.test.cjs`
- [ ] T008 [P] Implement `src/onset.cjs` — Cross-correlation (video has audio) + spectral-flux onset (silent video). Returns trimIn offset. Unit test: `test/onset.test.cjs`
- [ ] T009 [P] Implement `src/loudness.cjs` — `measureLoudness()` via `ebur128`, `normalizeLoudness()` dual-pass `loudnorm`, `computeEventGain()`. Unit test: `test/loudness.test.cjs`
- [ ] T010 [P] Create integration test script `scripts/test-foundation.cjs` running all 4 modules on fixture assets
- [ ] T011 Run foundation tests: `node --test test/audio-features.test.cjs test/embedding-search.test.cjs test/onset.test.cjs test/loudness.test.cjs` — all must pass
- [ ] T012 Run integration test: `node scripts/test-foundation.cjs` — must pass

**Checkpoint**: Foundation ready — all 4 modules work independently and together.

---

## Phase 3: User Story 1 - Smart Video Analysis (Priority: P1) 🎯 MVP

**Goal**: Adaptive frame sampling + motion vector analysis + enhanced vision prompts detect fast contact events (footsteps, impacts) with ≥85% recall, ≥90% precision.

**Independent Test**: Run Scenario 1 from quickstart.md — analyze 6s fixture with 3 footsteps at 1.2s, 2.8s, 4.5s → `detected≥3`, `matched≥3`, onset error ≤50ms median, no events for static frames.

### Tests for User Story 1

- [ ] T013 [P] [US1] Contract test: `test/contracts/ai-contract.test.cjs` — validates `parseEvents` output schema, `visibleCause` logic, motion vectors in response
- [ ] T014 [P] [US1] Integration test: `test/integration/smart-analysis.test.cjs` — runs `auto.analyze()` on fixture video, asserts detection metrics from quickstart Scenario 1

### Implementation for User Story 1

- [ ] T015 [P] [US1] Modify `src/ai.cjs` — Implement adaptive frame sampling: 8 frames/segment at motion spikes (FFmpeg `minterpolate=mvp`), 4 frames/segment static. Update `analyzeVideo()` to pass motion context.
- [ ] T016 [P] [US1] Modify `src/ai.cjs` — Extract motion vectors via FFmpeg `minterpolate=mvp` filter; parse into `motionVectors[]` per segment.
- [ ] T017 [P] [US1] Modify `src/ai.cjs` — Enhance prompt: include contact candidate timestamps + ROI descriptions. Bump `PROMPT_VERSION` constant.
- [ ] T018 [P] [US1] Modify `src/vision.cjs` — Parse contact candidates from vision output into event suggestions with precise timing (map frame index → timestamp).
- [ ] T019 [US1] Modify `src/autosound.cjs` — Wire smart analysis output into `buildJobs()`: use contact candidates as primary event triggers.
- [ ] T020 [US1] Run US1 integration test: `node --test test/integration/smart-analysis.test.cjs` — must meet detection targets

**Checkpoint**: US1 complete — Smart video analysis detects fast actions accurately.

---

## Phase 4: User Story 2 - Semantic SFX Search (Priority: P1)

**Goal**: Embedding-based search ranks "footstep on wet wood" > "footstep" > "wood" for wood footstep query; filters out cartoon/ambience via `natural()`.

**Independent Test**: Run Scenario 2 from quickstart.md — semantic search on test library returns wood-footstep-01.wav top, excludes ambient-forest.wav.

### Tests for User Story 2

- [ ] T021 [P] [US2] Contract test: `test/contracts/embedding-search-contract.test.cjs` — validates `semanticSearch` interface, cosine similarity ranking, `natural()` filter
- [ ] T022 [P] [US2] Integration test: `test/integration/semantic-search.test.cjs` — runs Scenario 2 from quickstart.md

### Implementation for User Story 2

- [ ] T023 [P] [US2] Modify `src/embedding-search.cjs` — Implement `embedQuery(text)` calling Ollama `nomic-embed-text` (or local fallback).
- [ ] T024 [P] [US2] Modify `src/embedding-search.cjs` — Implement `embedAssets(assets[])` batch processing with progress, cache to `%LOCALAPPDATA%\FoleyLocalStudio\cache\embeddings\`.
- [ ] T025 [P] [US2] Modify `src/embedding-search.cjs` — Implement `semanticSearch(query, assets, topK)` with cosine similarity, hierarchy weighting (Action→Subject→Material→Surface).
- [ ] T026 [P] [US2] Modify `src/embedding-search.cjs` — Implement `naturalFilter(assets)` to exclude cartoon/meme/ambience tags.
- [ ] T027 [US2] Modify `src/autosound.cjs` — Integrate `semanticSearch()` before `buildJobs()`. Union local + Epidemic candidates. Dedupe by acoustic similarity (MFCC cosine >0.95).
- [ ] T028 [US2] Run US2 integration test: `node --test test/integration/semantic-search.test.cjs` — must pass ranking and filter checks

**Checkpoint**: US2 complete — Semantic search finds correct material and action.

---

## Phase 5: User Story 3 - Audio-Content-Based Selection (Priority: P1)

**Goal**: `choose()` uses audio features (centroid, flux) to distinguish similar metadata — sharp impact chosen over scrape for "sharp wood impact" query.

**Independent Test**: Run Scenario 3 from quickstart.md — event with sharp impact query chooses high-flux asset over low-flux with `audioMatchScore ≥ 0.7`.

### Tests for User Story 3

- [ ] T029 [P] [US3] Contract test: `test/contracts/autosound-contract.test.cjs` — validates `choose()` receives audio features, combined confidence ≥0.8
- [ ] T030 [P] [US3] Integration test: `test/integration/audio-selection.test.cjs` — runs Scenario 3 from quickstart.md

### Implementation for User Story 3

- [ ] T031 [P] [US3] Modify `src/autosound.cjs` — Enhance `choose()`: prompt includes audio features vector (centroid, flux, rms, zcr, mfcc). Model scores metadata (0.7) + audio (0.7) → combined ≥0.8.
- [ ] T032 [P] [US3] Modify `src/autosound.cjs` — Bump `VERSION` to `local-epidemic-natural-v2` for cache invalidation.
- [ ] T033 [US3] Modify `src/autosound.cjs` — Cache audio features + embeddings in analysis cache keyed by `AUDIO_FEATURES_VERSION` (`v1`).
- [ ] T034 [US3] Run US3 integration test: `node --test test/integration/audio-selection.test.cjs` — must pass audio-aware selection

**Checkpoint**: US3 complete — SFX selection uses actual audio content, not just tags.

---

## Phase 6: User Story 4 - Natural Mix & Mastering (Priority: P1)

**Goal**: EBU R128 loudness (-23 LUFS ±1 LU, TP ≤ -1 dBTP), onset alignment ≤50ms, material-aware fades, per-event gain staging, A/B preview loudness-matched.

**Independent Test**: Run Scenarios 4, 5, 6 from quickstart.md — onset offset ≈0.120±0.050, output WAV measures -23±1 LUFS, TP≤-1 dBTP, `|originalLUFS - mixedLUFS| ≤ 1 LU`.

### Tests for User Story 4

- [ ] T035 [P] [US4] Contract test: `test/contracts/mix-contract.test.cjs` — validates `MixSettings`, `MaterialFadeProfile`, `ABPreviewResult` schemas
- [ ] T036 [P] [US4] Integration test: `test/integration/natural-mix.test.cjs` — runs Scenarios 4, 5, 6 from quickstart.md

### Implementation for User Story 4

- [ ] T037 [P] [US4] Implement `src/mix.cjs` — `renderMix(video, events, settings)` with per-event gain staging, material-aware fades, dual-pass loudnorm.
- [ ] T038 [P] [US4] Implement `src/preview.cjs` — `renderABPreview(engine, video, events, outputPath)` loudness-matched instant switch.
- [ ] T039 [P] [US4] Modify `src/core.cjs` (export) — Per-event gain: measure video segment loudness at event time, match SFX to local context. Material-aware fade curves (wood=fast attack, metal=slower).
- [ ] T040 [P] [US4] Modify `src/core.cjs` (export) — EBU R128 dual-pass on final mix: `loudnorm=I=-23:TP=-1:LRA=11`. Separate stems (A1/A2/A3) + preview.
- [ ] T041 [US4] Modify `src/ui/app.js` — A/B button in player. Yellow "Chưa duyệt" badge. Approve/Reject/Modify workflow.
- [ ] T042 [US4] Modify `src/ui/index.html` — UI structure for A/B controls, approval badges, gain/trim editors.
- [ ] T043 [US4] Run US4 integration test: `node --test test/integration/natural-mix.test.cjs` — must meet loudness, onset, A/B targets

**Checkpoint**: US4 complete — Mix sounds natural, meets broadcast loudness, A/B works.

---

## Phase 7: User Story 5 - Quality Assurance & Verification (Priority: P1)

**Goal**: Ground-truth test set, automated metrics, physical listening checklist, Premiere round-trip, blind test protocol.

**Independent Test**: Run `scripts/validate-spec004.cjs` — outputs `metrics.json` with all 6 success criteria from spec §4 met.

### Tests for User Story 5

- [ ] T044 [P] [US5] Create ground-truth test set: `test/fixtures/ground-truth.json` — 20 videos (footstep, impact, splash, door, vehicle, static) with annotated timestamps
- [ ] T045 [P] [US5] Implement `scripts/validate-spec004.cjs` — runs all scenarios, outputs `metrics.json` with Recall, Precision, Material Accuracy, Onset Error, Loudness Consistency, Approval Rate
- [ ] T046 [P] [US5] Create `docs/listening-checklist.md` — physical listening protocol per spec §9
- [ ] T047 [P] [US5] Create `docs/blind-test-protocol.md` — double-blind A/B test protocol (P2)
- [ ] T048 [US5] Create `scripts/premiere-roundtrip.cjs` — manual verification script for Premiere import sync
- [ ] T049 [US5] Run full validation: `node scripts/validate-spec004.cjs` — all success criteria must meet targets
- [ ] T050 [US5] Run regression tests: `node --test test/*.test.cjs` (35 pass), `node scripts/api-smoke.cjs`, `FOLEY_UI_SMOKE=1 node scripts/preview-smoke.cjs`

**Checkpoint**: US5 complete — All measurable success criteria validated.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Improvements affecting multiple user stories

- [ ] T051 [P] Update documentation: `README.md`, `docs/design/README.md` with new features
- [ ] T052 [P] Code cleanup: remove unused imports, standardize error handling across new modules
- [ ] T053 Performance: profile embedding search on >1k assets, add incremental index if needed (P2)
- [ ] T054 [P] Additional unit tests for edge cases: silent video, missing audio track, corrupted SFX file
- [ ] T055 Security: verify no API keys in logs, cache files don't contain secrets
- [ ] T056 Run quickstart.md validation scenarios 1-9 manually to confirm end-to-end flow

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion — **BLOCKS all user stories**
- **User Stories (Phase 3-7)**: All depend on Foundational phase completion
  - US1, US2, US3, US4 can proceed in parallel after Foundation (different module focus)
  - US5 depends on US1-US4 being functional (needs full pipeline for validation)
- **Polish (Phase 8)**: Depends on all desired user stories being complete

### User Story Dependencies

| Story | Priority | Depends On | Can Start After |
|-------|----------|------------|-----------------|
| US1: Smart Video Analysis | P1 | Phase 2 | Phase 2 complete |
| US2: Semantic SFX Search | P1 | Phase 2 | Phase 2 complete |
| US3: Audio-Content Selection | P1 | Phase 2 + US2 (for candidate set) | Phase 2 complete, US2 candidate flow ready |
| US4: Natural Mix | P1 | Phase 2 + US1/US3 (for events) | Phase 2 complete, events flowing |
| US5: QA & Verification | P1 | Phase 2 + US1-US4 | All stories functional |

### Within Each User Story

- Tests (if included) MUST be written and FAIL before implementation
- Models/modules before integration
- Core implementation before UI
- Story complete before moving to next priority (for sequential execution)

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel
- All Foundational tasks marked [P] can run in parallel (T006-T009 independent modules)
- Once Foundational phase completes, US1, US2, US3, US4 can start in parallel (if team capacity allows)
- All contract tests marked [P] can run in parallel
- All integration tests marked [P] can run in parallel

---

## Parallel Example: Foundational Phase

```bash
# Launch all 4 foundation modules in parallel:
Task T006: "Implement src/audio-features.cjs"
Task T007: "Implement src/embedding-search.cjs"
Task T008: "Implement src/onset.cjs"
Task T009: "Implement src/loudness.cjs"

# Then run integration test:
Task T010: "Create scripts/test-foundation.cjs"
Task T011: "Run unit tests"
Task T012: "Run integration test"
```

## Parallel Example: User Story 1 (Smart Video Analysis)

```bash
# Launch contract + integration tests in parallel (write first, fail):
Task T013: "Contract test in test/contracts/ai-contract.test.cjs"
Task T014: "Integration test in test/integration/smart-analysis.test.cjs"

# Launch implementation tasks in parallel (different files):
Task T015: "Modify src/ai.cjs — adaptive frame sampling"
Task T016: "Modify src/ai.cjs — motion vectors extraction"
Task T017: "Modify src/ai.cjs — enhanced prompt + PROMPT_VERSION"
Task T018: "Modify src/vision.cjs — contact candidate parsing"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories)
3. Complete Phase 3: User Story 1 (Smart Video Analysis)
4. **STOP and VALIDATE**: Test US1 independently with quickstart Scenario 1
5. Demo: "App now catches fast footsteps that were missed before"

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add User Story 1 → Test independently → Deploy/Demo (MVP!)
3. Add User Story 2 → Test independently → Deploy/Demo
4. Add User Story 3 → Test independently → Deploy/Demo
4. Add User Story 4 → Test independently → Deploy/Demo
5. Add User Story 5 → Full validation → Release v0.5.0
6. Each story adds value without breaking previous stories

### Parallel Team Strategy

With multiple developers:

1. Team completes Setup + Foundational together
2. Once Foundational is done:
   - Developer A: User Story 1 (ai.cjs, vision.cjs)
   - Developer B: User Story 2 (embedding-search.cjs, autosound.cjs search integration)
   - Developer C: User Story 3 (autosound.cjs choose, audio-features integration)
   - Developer D: User Story 4 (mix.cjs, preview.cjs, core.cjs export, UI)
3. Stories complete and integrate independently
4. Developer E: User Story 5 (validation, docs, test fixtures)

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Verify tests fail before implementing
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- Avoid: vague tasks, same file conflicts, cross-story dependencies that break independence
- **Constitution compliance**: All tasks respect I-V (natural sound, preserve media, local-only, Windows compat, clear UI/testing)
- **No real API/media**: All tests use fixtures/mocks; no Epidemic API calls; no real keys
- **Cache invalidation**: PROMPT_VERSION, VERSION, AUDIO_FEATURES_VERSION bumps auto-invalidate respective caches