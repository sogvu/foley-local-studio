# Data Model: Epidemic Sound Resilience

**Feature**: 005-epidemic-resilience | **Date**: 2026-12-08

## Entities

### EpidemicKey
Stored in `credentials.encrypted.json` (encrypted via Windows DPAPI).

| Field | Type | Description | Validation |
|-------|------|-------------|------------|
| `encrypted` | string | Base64-encoded DPAPI ciphertext | Required, length ≤ 20000, base64 chars only |
| `tail` | string | Last 4 chars of plaintext for UI display | Optional, 4 chars |

**State Transitions**: None (opaque encrypted blob). Decryption only in main process via `settings.getKey('epidemic')`.

---

### EpidemicQuota
In-memory, updated from API responses. Optionally persisted to settings for UI pre-load.

| Field | Type | Description | Validation |
|-------|------|-------------|------------|
| `searchesRemaining` | number | Search calls remaining in current window | ≥ 0 |
| `downloadsRemaining` | number | Download calls remaining in current window | ≥ 0 |
| `resetsAt` | number | Unix ms when quota resets (midnight UTC) | > Date.now() |
| `lastFetchedAt` | number | Unix ms when quota was last refreshed | ≤ Date.now() |

**Derived**: `isExhausted = searchesRemaining === 0 || downloadsRemaining === 0`
**Refresh**: On each successful Epidemic RPC response (check headers/structuredContent). Client-side decrement as fallback.

---

### EpidemicHealth
Aggregated status for UI consumption. Emitted via `engine.onProgress({ epidemicHealth })`.

| Field | Type | Description |
|-------|------|-------------|
| `status` | `'connected' \| 'degraded' \| 'offline'` | Overall health |
| `quota` | `EpidemicQuota?` | Current quota (null if unknown) |
| `lastError` | `string?` | User-facing error message |
| `lastSuccessAt` | `number?` | Unix ms of last successful Epidemic call |

**Status Logic**:
- `offline`: No key, key invalid (401/403), or sustained network failure
- `degraded`: Quota low (<10%), or transient error recovered
- `connected`: Key valid, quota available, recent success

---

### SelectionCache (Existing — Unchanged)
File: `video.cache/agent-selection/<hash>.json`

| Field | Type | Description |
|-------|------|-------------|
| `version` | string | `VERSION` constant (`local-epidemic-natural-v2`) |
| `event` | `ContactEvent` | Full event data (id, time, query, reason, layer, kind, visibleCause, confidence) |
| `assetId` | string | Library asset ID |
| `assetPath` | string | Absolute path to SFX file |
| `source` | `'local' \| 'epidemic'` | Asset source |
| `selectionConfidence` | number | 0.8–1.0 |
| `onsetAdjustedSeconds` | number | Onset alignment offset |
| `timestamp` | number | Cache write time (Unix ms) |

**Validation on Read** (FR-008):
1. `version === VERSION`
2. `event` matches current event (id, time, query, reason, layer, kind, visibleCause)
3. `assetPath` exists (`fs.access`)
4. Asset duration matches cached duration
5. Asset source matches (`epidemic` assets require valid key or offline mode)
6. `selectionConfidence ≥ 0.8`
7. Contact event contract re-validated (`validContactEvent`)

---

### DownloadedAsset (Existing Library Entry — Unchanged)
Library asset with `source: 'epidemic'`.

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | `epidemic-<epidemicId>` |
| `epidemicId` | string | Original Epidemic track ID |
| `path` | string | Local file path (under `dataDir/epidemic-sfx/`) |
| `name` | string | Track title |
| `duration` | number | Duration in seconds |
| `size` | number | File size in bytes |
| `mtimeMs` | number | File modification time |
| `tags` | string | Comma-separated tags |
| `source` | `'epidemic'` | Constant |
| `acquiredAt` | string | ISO timestamp of download |
| `acquisition` | `'MCP DownloadSoundEffect'` | Constant |
| `reviewRequired` | `true` | Constant (Editor must approve) |

**Reuse Logic** (existing): Before download, check `engine.library.find(a => a.source === 'epidemic' && a.epidemicId === candidate.id)`. Verify file exists with `fs.access`.

---

## Relationships

```
EpidemicKey (1) ──────< (0..1) EpidemicQuota
    │
    └── EpidemicClient uses key for auth

EpidemicClient ──> EpidemicQuota (updates from responses)
EpidemicClient ──> EpidemicHealth (aggregated in autosound)

SelectionCache (N) ──────> DownloadedAsset (1) via assetId
    │
    └── Validated against current library on read
```

---

## Persistence

| Entity | Location | Persistence |
|--------|----------|-------------|
| `EpidemicKey` | `%LOCALAPPDATA%/FoleyLocalStudio/credentials.encrypted.json` | Encrypted, survives reinstall |
| `EpidemicQuota` | In-memory (optionally `settings.json`) | Session-only |
| `EpidemicHealth` | In-memory, emitted via IPC | Session-only |
| `SelectionCache` | `video.cache/agent-selection/*.json` | Atomic JSON, survives crash |
| `DownloadedAsset` | `dataDir/epidemic-sfx/epidemic-<id>.wav` + `library.json` | File + index |

---

## Validation Rules (from Requirements)

| Rule | Entity | Implementation |
|------|--------|----------------|
| FR-001: Key format validation on save | `EpidemicKey` | `settings.save()` validates length, no whitespace, base64 chars |
| FR-002: 401/403 → actionable error | `EpidemicHealth` | `classifyError()` maps to `INVALID_KEY`, UI shows Settings deep-link |
| FR-003: Quota header parsing | `EpidemicQuota` | `parseQuota(response)` checks headers + structuredContent |
| FR-004: Block when exhausted | `EpidemicQuota` | `isExhausted` checked before search/download |
| FR-005: Retry config | N/A | `withRetry({ maxRetries: 2, baseDelayMs: 1000 })` |
| FR-007: Cache preservation | `SelectionCache` | `atomicJson` writes, no deletion on error paths |
| FR-008: Cache validation on read | `SelectionCache` | `restoreChoice()` + new `validateCacheEntry()` |
| FR-012: Offline mode | `EpidemicHealth` | `status === 'offline'` skips Epidemic init |