# Claude audio foundation update — review 2026-12-08

This branch preserves the 12 source/test/script files found locally after the last published README commit (0c9ad93). It is an unfinished development snapshot, not a release. The source version remains 0.5.0. No portable package is rebuilt or replaced.

## Changes found

- src/ai.cjs: motion-analysis scaffold, adaptive 4/8-frame contact sheets, additional helpers. A duplicate validContactEvent declaration was also added.
- src/vision.cjs: new parseContactCandidates helper (not used by the current analysis path).
- src/autosound.cjs: asynchronous candidate building, optional semantic candidates and acoustic deduplication; extracts features across the library before selecting events.
- New modules: audio-features.cjs, embedding-search.cjs, loudness.cjs, onset.cjs.
- Four new test files and scripts/test-foundation.cjs.

The Epidemic connector, UI, settings, README and user guide have no new local changes relative to the published documentation commit. Local media, credentials, catalogs and caches are excluded from this branch.

## Verification

A separate Temp snapshot was tested with Node's test runner and the existing bundled FFmpeg, using synthetic audio only. No user catalog, projects, credentials, Ollama service or live Epidemic API was used.

- 67 tests, 66 passed, 1 failed, 0 skipped.
- Failure: test/audio-features.test.cjs, extractAudioFeatures returns expected feature structure. Assertion: spectralCentroid should be a number. Actual spectralCentroid remains null.
- The first sandbox attempt was blocked from spawning FFmpeg; the result above is the subsequent run with the actual FFmpeg binary available, which confirms a code failure rather than a missing binary.
- Several new onset/loudness tests only check exports or constant values; their success does not validate DSP behavior.
- No live model/API, listening assessment, UI smoke or Premiere acceptance was performed in this review.

## Problems to resolve before merging

1. **Audio extraction does not produce the promised measurements.** The command uses log level error and does not print filter metadata, while the parser expects lavfi metadata lines on stderr. astats does not supply the advertised centroid/flux extraction this way. MFCC is explicitly a placeholder derived from other fields, not actual MFCC. Do not use these vectors as proven acoustic similarity.
2. **Unbounded work over the entire SFX library.** autosound.analyze runs Promise.all over every library asset before processing events, even when no events were detected or only Epidemic was requested. There is no concurrency cap or cancellation check in that stage. This can create thousands of FFmpeg processes on the target PC. Limit work to relevant candidates and reuse validated feature caches before enabling it.
3. **Embedding generation/cache contracts are incomplete.** embedAssets is imported but never called by the Agent. Cached embeddings are saved as objects but consumed as vectors. With no asset vectors, the metadata contribution is capped at 0.4 while the acceptance threshold is greater than 0.5, so the semantic path cannot add those candidates. Model configuration and cache invalidation for changed metadata also need review.
4. **Motion extraction is a scaffold.** minterpolate runs but its output is not parsed; vectors and spikes are always empty. The dense sampling path therefore has no motion evidence. Interpolation adds work without implementing motion detection, and this stage currently runs before cancellation handling.
5. **Loudness/onset helpers are unfinished and not wired into the main export/selection pipeline.** Validate actual FFmpeg filter names, metadata/measurement output, normalization statistics and failure reporting before using them. Their child-process timeout handles are not cleared on completion, retaining timers and contributing to a roughly 30-second unit run.
6. **Source-directory temporary files.** New onset and segment-loudness helpers write temporary audio beside input video/SFX. Move temporary processing to the app data/temp area and test read-only media directories before integration.
7. **Confidence and cache policy.** The new unused parseContactCandidates helper raises missing/low confidence to at least 0.8. It must not be integrated without preserving uncertainty. Analysis/selection cache policies also need versioning when the implemented algorithm changes.
8. **Foundation script is not acceptance evidence.** scripts/test-foundation.cjs references assert without importing it and catches some failures without failing the run. It was preserved unchanged and was not run as an acceptance test.

Keep this branch as a draft until these issues are resolved. The last published portable release remains the recommended runnable build.
