# Implementation Plan: Epidemic Sound Resilience

**Branch**: `005-epidemic-resilience` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-epidemic-resilience/spec.md`

## Summary

Add robust error handling and resilience to the existing Epidemic Sound integration in Foley Local Studio. The feature covers: (1) invalid/missing API key detection with actionable user guidance, (2) API quota tracking and exhaustion handling with clear UI feedback, (3) network failure retry logic with exponential backoff and graceful fallback to local library, (4) cache preservation across all failure scenarios, and (5) real-time Epidemic health status in the step-by-step UI. Implementation builds on existing `epidemic.cjs` (MCP client), `autosound.cjs` (integration), `settings.cjs` (encrypted key storage), and shared cache utilities in `utils.cjs`.

## Technical Context

**Language/Version**: JavaScript (Node.js/CommonJS), Electron main + renderer

**Primary Dependencies**: 
- Existing: `epidemic.cjs` (EpidemicClient), `autosound.cjs` (analyze/choose/align), `settings.cjs` (encrypted key storage, atomicJson), `utils.cjs` (runFFmpeg, cache, atomicJson), `core.cjs` (engine, library)
- Node built-ins: `crypto`, `fs/promises`, `path`, `child_process`, `events`

**Storage**: 
- Encrypted API key in `%LOCALAPPDATA%/FoleyLocalStudio/settings.json` (via settings.cjs)
- Selection cache in `video.cache/agent-selection/` (VERSION='local-epidemic-natural-v2')
- Downloaded Epidemic assets cached locally in library with `source: 'epidemic'`
- Quota/health state in-memory (EpidemicHealth entity), optionally persisted to settings

**Testing**: `node --test test/*.test.cjs` (67 existing tests); new tests in `test/epidemic-resilience.test.cjs` with mocked fetch

**Target Platform**: Windows 10/11 (Electron portable), i5-12400F, 16GB RAM, GTX 1650 4GB

**Project Type**: Desktop app (Electron) with local media processing

**Performance Goals**: 
- Key validation <2s on first API call
- Quota check + fallback <500ms
- Network retry completion (success or fallback) <10s (3s timeout × 2 retries + backoff)
- UI status update latency <1s

**Constraints**: 
- No cloud fallback (Principle III: no auto provider switch)
- Keys encrypted in main process only (Principle III)
- Cache must survive crashes/power loss (Principle II)
- Offline mode = skip Epidemic entirely, not queue for sync
- Existing cache version (VERSION) and structure unchanged
- 67 existing tests must continue passing

**Scale/Scope**: 
- Affects: `epidemic.cjs`, `autosound.cjs`, `settings.cjs`, UI renderer (step 2: AI chọn SFX)
- New: `test/epidemic-resilience.test.cjs`, types for EpidemicQuota/EpidemicHealth
- UI: Status indicator in step-by-step header (Video → AI chọn SFX → Nghe và chỉnh → Xuất)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
|-----------|-------|--------|
| I. Natural sound & Editor approval | Resilience doesn't change selection logic; only error paths. Editor approval unchanged. | ✅ Pass |
| II. Preserve media & library memory | Cache preservation is explicit requirement (FR-007, FR-008). No index loss on errors. | ✅ Pass |
| III. API keys protected & calls limited | Keys stay encrypted in main process. Quota tracking added. No auto retry on 4xx/5xx (except 429). No cloud fallback. | ✅ Pass |
| IV. Windows hardware & Premiere output | No media processing changes. WAV export unchanged. | ✅ Pass |
| V. Clear UI & proper testing | Status indicator in step UI (FR-009). New tests for each error scenario with mocks. | ✅ Pass |

**No violations** — all principles satisfied. No complexity tracking needed.

## Project Structure

### Documentation (this feature)

```text
specs/005-epidemic-resilience/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output (internal interfaces)
└── tasks.md             # Phase 2 output ($speckit-tasks command)
```

### Source Code (repository root)

```text
src/
├── epidemic.cjs         # MCP client — ADD: retry logic, quota parsing, error classification
├── autosound.cjs        # Integration — ADD: key validation, fallback orchestration, health events
├── settings.cjs         # Key storage — ADD: key validation on save, lastError tracking
├── utils.cjs            # Shared — ADD: retry helper, error classification (if needed)
└── core.cjs             # Engine — MINOR: propagate health events to renderer

test/
├── epidemic-resilience.test.cjs   # NEW: mocked fetch tests for all error scenarios
└── *.test.cjs           # Existing 67 tests (must pass)

# UI (renderer) - separate from src/
# Status indicator in step 2 (AI chọn SFX) header
```

**Structure Decision**: Single-project Electron structure. Changes concentrated in existing `src/` modules. No new directories needed.

## Complexity Tracking

> No Constitution Check violations — no tracking table needed.

---

## Phase 0: Research (Output: research.md)

### Unknowns to Resolve

| Unknown | Research Task |
|---------|---------------|
| Epidemic API exact error response format (401, 429, 5xx body structure) | Research: Inspect actual Epidemic MCP responses or docs for error body schema |
| Quota header names (X-RateLimit-Remaining vs custom) | Research: Confirm header names from API responses or MCP connector spec |
| Retry-after header support on 429 | Research: Check if Epidemic returns Retry-After or uses reset timestamp |
| Existing fetch wrapper in epidemic.cjs (node-fetch? undici? built-in?) | Research: Read epidemic.cjs to understand current HTTP client |
| UI event channel for health status (ipcMain/ipcRenderer pattern) | Research: Check core.cjs and renderer for existing progress/event patterns |

### Dependencies & Best Practices

| Area | Task |
|------|------|
| Exponential backoff implementation | Best practices: jitter, max retries, retryable error codes |
| Encrypted settings pattern | Verify settings.cjs encryption/decryption flow for key validation |
| Cache atomic write pattern | Confirm utils.cjs atomicJson usage for cache preservation |
| Electron IPC for status updates | Review existing engine → renderer communication in core.cjs |

---

## Phase 1: Design & Contracts (Output: data-model.md, contracts/, quickstart.md)

### Entities (from spec FR-001–FR-012)

| Entity | Fields | Source |
|--------|--------|--------|
| **EpidemicKey** | `encryptedValue: string`, `lastValidatedAt: number?`, `lastError: string?` | settings.cjs |
| **EpidemicQuota** | `searchesRemaining: number`, `downloadsRemaining: number`, `resetsAt: number (epoch ms)`, `lastFetchedAt: number` | epidemic.cjs response headers |
| **EpidemicHealth** | `status: 'connected' \| 'degraded' \| 'offline'`, `quota: EpidemicQuota?`, `lastError: string?`, `lastSuccessAt: number?` | Aggregated in autosound.cjs/engine |
| **SelectionCache** | `version: string`, `event: ContactEvent`, `assetId: string`, `assetPath: string`, `source: 'local' \| 'epidemic'`, `selectionConfidence: number`, `onsetAdjustedSeconds: number`, `timestamp: number` | Existing cacheFile (unchanged) |
| **DownloadedAsset** | `epidemicId: string`, `localPath: string`, `downloadedAt: number`, `licenseInfo: object` | Existing library entry with source='epidemic' |

### Internal Contracts (TypeScript-style for clarity)

```typescript
// epidemic.cjs exports
interface EpidemicClient {
  search(query: string): Promise<EpidemicTrack[]>;
  download(track: EpidemicTrack, engine): Promise<{asset: LibraryAsset, reused: boolean}>;
  // NEW
  validateKey(): Promise<{valid: boolean, error?: string}>;
  getQuota(): Promise<EpidemicQuota>;
}

interface EpidemicError extends Error {
  code: 'INVALID_KEY' | 'QUOTA_EXCEEDED' | 'NETWORK_ERROR' | 'SERVER_ERROR' | 'UNKNOWN';
  statusCode?: number;
  retryable: boolean;
  quota?: Partial<EpidemicQuota>;
}

// autosound.cjs — analyze options extension
interface AnalyzeOptions {
  // ...existing
  epidRetry?: { maxRetries: number; baseDelayMs: number }; // default {2, 1000}
  forceLocalOnly?: boolean;
}

// Engine progress event extension
interface EngineProgress {
  // ...existing
  epidemicHealth?: EpidemicHealth;
}
```

### Quickstart Validation Guide

**Prerequisites**: 
- Foley Local Studio built/installed
- Test video clip in project
- Epidemic API key (valid, invalid, or none for different scenarios)

**Test Scenarios**:

1. **Invalid Key**: Set malformed key in Settings → Run Auto-Sound (combined) → Verify "Epidemic API key invalid" message, local results work, cache preserved
2. **Valid Key → 401**: Use expired/revoked key → Run Auto-Sound → Verify "Epidemic API rejected your key" message, fallback works
3. **Quota Exhausted (Search)**: Mock 429 with quota headers → Run Auto-Sound → Verify quota display, local fallback <500ms
4. **Quota Exhausted (Download)**: Mock 429 on download → Select uncached Epidemic track → Verify download blocked, cached tracks still work
5. **Network Failure**: Mock fetch rejection (ECONNREFUSED) → Run Auto-Sound → Verify retry (2x), then fallback message, local works
6. **Cache Preservation**: Induce crash mid-run (kill process) → Restart → Verify completed events retain SFX from cache
7. **UI Status**: Open Auto-Sound step → Verify status shows "Connected • Searches: 87/100 • Downloads: 12/20" (or appropriate state)
8. **Offline Mode**: Disconnect network → Start app → Run Auto-Sound (combined) → Verify skips Epidemic init, uses local only
9. **Force Local Only**: Set `forceLocalOnly: true` → Run Auto-Sound → Verify no Epidemic calls attempted

**Expected Outcomes**: All 67 existing tests pass + 9 new scenario tests pass. No cache files corrupted. UI updates within 1s.

---

## Phase 2: Tasks (Output: tasks.md — generated by $speckit-tasks)

*Not created in this phase. Will be generated after plan approval.*