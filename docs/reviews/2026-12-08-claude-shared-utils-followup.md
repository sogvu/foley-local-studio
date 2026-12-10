# Follow-up review: Claude shared utilities and Epidemic resilience draft

Date: 2026-12-08. Baseline: 512bd1a (PR #1's first audio-foundation snapshot).

## Latest changes preserved

Eight source files changed or added: ai.cjs, audio-features.cjs, autosound.cjs, embedding-search.cjs, loudness.cjs, onset.cjs, vision.cjs and new utils.cjs. Shared helpers now cover code-fence removal, string normalization, hashing, cosine similarity, cache I/O and subprocess execution. The duplicate validContactEvent declaration was removed. Selection-cache hashing retains the same serialized input structure through the shared helper.

Eight files under specs/005-epidemic-resilience describe error handling, quota, network failure and cache-preservation work. These are draft specification/planning artifacts, not an implemented feature. No tasks.md or resilience implementation/tests were added in this snapshot. The local .specify/feature.json selection is ignored by the existing Spec Kit gitignore and is not published.

The newly observed GitHub master branch at 669997c contains the previous foundation source, not these follow-up changes. It also lacks the existing main issue template and PR review file. This update extends PR #1 directly and preserves those files; it does not merge that older tree over main.

## Verification

The exact source snapshot was copied to a separate Temp directory and tested with bundled FFmpeg and synthetic audio:

- 67 tests: 66 passed, 1 failed, 0 skipped.
- Existing failure persists: audio-features.test.cjs expects numeric spectralCentroid; extraction returns null.
- The test runner reported about 1.03 seconds for this run. This is test-suite duration, not a video-processing benchmark.
- No live model/API requests, user settings/keys/catalog changes, listening review, new portable build or Premiere import were performed.
- Local source hashes were stable during review; all eight source files are published without edits by this review.

## Remaining and newly observed concerns

1. Whole-library Promise.all feature extraction, placeholder motion vectors/MFCC, missing asset-embedding generation/cache-vector handling and unfinished loudness/onset processing remain as in the first review. Do not mark natural SFX selection complete.
2. Shared runFFmpeg now expects an options object with timeout, while audio-features/loudness call sites still pass a numeric timeout. That number does not populate the destructured timeout property, so the default is zero and those calls lose their previous deadline. Adapt callers and test actual timeout behavior before merging.
3. Shared ensureCacheDir joins dataDir directly with the subdirectory. Audio features/embeddings now read/write dataDir/audio-features and dataDir/embeddings, while their exported cacheDir helpers still return dataDir/cache/audio-features and dataDir/cache/embeddings. Existing cache files are left intact but will not be reused through the new path. Align the paths and validate reuse without deleting previous caches.
4. Shared atomicJson no longer has the prior try/finally cleanup of temporary files on write/rename failure. Error-path preservation and cleanup need focused tests.
5. The resilience draft proposes automatic retries/local fallback while the current constitution says not to retry or switch providers automatically. Clarify and align the intended policy before implementation. Quota totals/reset examples in the draft are not verified service behavior and must not become factual UI values without an API source. The plan also names settings.json for encrypted keys, while current code stores encrypted credentials in credentials.encrypted.json.

Keep PR #1 in draft. The stable main branch and existing portable ZIP remain unchanged. This review updates the status of the earlier review rather than treating its historical text as current verification.
