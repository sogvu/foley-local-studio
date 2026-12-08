# Epidemic Sound Resilience: Error Handling, Quota, Network Failures, Cache Preservation

**Feature Branch**: `005-epidemic-resilience`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "Epidemic Sound resilience: robust error handling for invalid API keys, quota exhaustion, network failures, and cache preservation. The feature must gracefully handle: (1) invalid or missing Epidemic Sound API keys with clear user guidance, (2) API quota limits (search/download limits) with informative feedback, (3) network failures (timeouts, DNS errors, connection refused) with retry logic and fallback to local library, (4) cache preservation - never lose cached selections during failures, and (5) UI feedback showing current Epidemic status (connected, quota remaining, errors) in the step-by-step UI. This builds on existing epidemic.cjs MCP client and autosound.cjs integration."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Invalid or Missing API Key Handling (Priority: P1)

When a user enters an invalid Epidemic Sound API key or leaves it unset, the system must provide clear, actionable guidance without crashing or losing progress.

**Why this priority**: An invalid key blocks all Epidemic functionality. Users must be able to correct it immediately and resume work without re-analyzing video or losing local SFX selections.

**Independent Test**: Can be fully tested by entering an invalid key format, attempting a search, and verifying the error message guides the user to Settings > Epidemic to fix it, while existing local library results remain available.

**Acceptance Scenarios**:

1. **Given** no Epidemic key is configured, **When** user runs auto-sound with source "epidemic" or "combined", **Then** system shows "Epidemic key not configured. Open Settings to add your API key." and falls back to local library.
2. **Given** an invalid/malformed Epidemic key is stored, **When** user runs auto-sound, **Then** system shows "Epidemic API key invalid. Please re-enter a valid key in Settings." and falls back to local library.
3. **Given** a previously valid key is now rejected by API (401/403), **When** user runs auto-sound, **Then** system shows "Epidemic API rejected your key. It may have expired or been revoked. Update it in Settings." and preserves all cached selections.

---

### User Story 2 - API Quota Limit Handling (Priority: P1)

When Epidemic Sound API returns quota exhaustion errors (search or download limits), the system must inform the user of remaining quota and gracefully fall back to local library.

**Why this priority**: Quota limits are expected during normal usage. Users need to know their remaining quota to plan work, and the system must not lose progress when limits are hit.

**Independent Test**: Can be fully tested by mocking API responses with quota-exceeded errors and verifying quota info is displayed, local fallback works, and cache is preserved.

**Acceptance Scenarios**:

1. **Given** search quota is exhausted (API returns 429 with quota info), **When** user runs auto-sound, **Then** system shows "Epidemic search quota exceeded. Remaining: 0/100 today. Using local library." and continues with local results.
2. **Given** download quota is exhausted, **When** user selects an Epidemic SFX not yet cached, **Then** system shows "Epidemic download quota exceeded. Remaining: 0/20 today. This track cannot be downloaded." and allows using already-cached Epidemic tracks.
3. **Given** quota resets at midnight UTC, **When** user runs auto-sound next day, **Then** system detects new quota and resumes Epidemic searches/downloads automatically.

---

### User Story 3 - Network Failure Resilience (Priority: P1)

When network failures occur (timeout, DNS error, connection refused, TLS errors), the system must retry with exponential backoff, then gracefully fall back to local library without losing cached data.

**Why this priority**: Network issues are transient but frequent. Retry logic improves success rate; fallback ensures work continues; cache preservation prevents re-work.

**Independent Test**: Can be fully tested by simulating network failures (mock fetch to fail with ECONNREFUSED, ETIMEDOUT, ENOTFOUND) and verifying retry attempts, eventual fallback, and cache integrity.

**Acceptance Scenarios**:

1. **Given** temporary network blip (first request fails with ETIMEDOUT, second succeeds), **When** user runs auto-sound, **Then** system retries once (configurable) and succeeds silently.
2. **Given** sustained network outage (all retries fail), **When** user runs auto-sound, **Then** system shows "Epidemic unavailable: network error. Using local library." after exhausting retries, and all local results work.
3. **Given** DNS resolution fails for Epidemic API, **When** user runs auto-sound, **Then** system shows "Epidemic unavailable: cannot reach API server. Using local library." without hanging.
4. **Given** TLS certificate error, **When** user runs auto-sound, **Then** system shows "Epidemic unavailable: secure connection failed. Using local library." without crashing.

---

### User Story 4 - Cache Preservation During Failures (Priority: P1)

All cached SFX selections (local and Epidemic) must survive any failure scenario and remain valid for future runs.

**Why this priority**: Re-analyzing video and re-selecting SFX is expensive. Cache must be the source of truth that survives all error paths.

**Independent Test**: Can be fully tested by inducing various failures (key error, quota, network) mid-analysis and verifying cache files are intact, readable, and produce identical results on re-run.

**Acceptance Scenarios**:

1. **Given** cached Epidemic selections exist, **When** API key becomes invalid, **Then** cached Epidemic tracks remain playable and selectable (offline mode).
2. **Given** auto-sound crashes mid-run due to unhandled exception, **When** user restarts, **Then** previously completed events retain their SFX assignments from cache.
3. **Given** quota exceeded during download of new track, **When** user retries later, **Then** previously downloaded tracks are still in cache and usable.

---

### User Story 5 - Epidemic Status UI Feedback (Priority: P2)

The step-by-step UI must show real-time Epidemic connection status, quota remaining, and any active errors so users can make informed decisions.

**Why this priority**: Visibility into Epidemic health helps users decide when to wait, switch to local-only, or fix credentials.

**Independent Test**: Can be fully tested by running auto-sound and verifying status indicators update correctly for each state (connected, quota low, error, offline).

**Acceptance Scenarios**:

1. **Given** Epidemic is configured and reachable, **When** user opens auto-sound step, **Then** UI shows "Epidemic: Connected • Searches: 87/100 • Downloads: 12/20 today".
2. **Given** quota is below 10% remaining, **When** user opens auto-sound step, **Then** UI shows warning indicator: "Epidemic: Quota low (5 searches left)".
3. **Given** API key error or network failure, **When** user opens auto-sound step, **Then** UI shows "Epidemic: Offline • Click to open Settings" with error details in tooltip.
4. **Given** user clicks the status indicator, **When** Settings opens, **Then** Epidemic section is focused with error context pre-filled.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST validate Epidemic API key format on save and show immediate feedback if malformed.
- **FR-002**: System MUST catch 401/403 responses from Epidemic API and surface "Invalid or expired API key" with Settings deep-link.
- **FR-003**: System MUST parse quota headers (X-RateLimit-Remaining, X-RateLimit-Reset) from Epidemic responses and track remaining searches/downloads.
- **FR-004**: System MUST show quota remaining in UI and block new searches/downloads when quota is exhausted, with clear messaging.
- **FR-005**: System MUST implement retry logic for network requests: configurable max retries (default 2), exponential backoff (1s, 2s, 4s), retry on timeout/connection errors only (not 4xx/5xx except 429).
- **FR-006**: System MUST fall back to local library automatically when Epidemic is unavailable (key error, quota exhausted, network failure after retries).
- **FR-007**: System MUST preserve all cache files (analysis cache, selection cache, downloaded Epidemic assets) during any error path; no cache deletion on failure.
- **FR-008**: System MUST validate cache entries on read: verify file exists, duration matches, source matches, and re-validate contact event contract.
- **FR-009**: System MUST expose Epidemic health status (connected, quota remaining, last error, last successful request time) via engine progress/events for UI consumption.
- **FR-010**: System MUST allow user to force "local only" mode via options to bypass Epidemic entirely when desired.
- **FR-011**: System MUST log all Epidemic errors with context (operation, error code, retry count) for debugging without exposing secrets.
- **FR-012**: System MUST support offline mode: if no network at startup, skip Epidemic initialization and proceed with local library only.

### Key Entities

- **EpidemicKey**: Encrypted API key stored in settings; fields: encryptedValue, lastValidatedAt, lastError.
- **EpidemicQuota**: Tracks remaining searches/downloads; fields: searchesRemaining, downloadsRemaining, resetsAt, lastFetchedAt.
- **EpidemicHealth**: Aggregated status for UI; fields: status (connected/degraded/offline), quota, lastError, lastSuccessAt.
- **SelectionCache**: Cached SFX choices per event; fields: version, event, assetId, assetPath, source, selectionConfidence, onsetAdjustedSeconds, timestamp.
- **DownloadedAsset**: Epidemic track saved locally; fields: epidemicId, localPath, downloadedAt, licenseInfo.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Invalid key detection occurs within 2 seconds of first API call and shows actionable error message.
- **SC-002**: Quota exhaustion detected and displayed before user waits for failed request; fallback to local completes in <500ms.
- **SC-003**: Network retry logic completes (success or fallback) within 10 seconds for typical timeouts (3s default timeout × 2 retries + backoff).
- **SC-004**: Zero cache loss events across 100 simulated failure injections (key, quota, network, crash).
- **SC-005**: UI status updates reflect Epidemic state within 1 second of state change.
- **SC-006**: Auto-sound with "combined" source completes successfully using local library when Epidemic is fully offline, with no user intervention.
- **SC-007**: All 67 existing tests continue to pass; new tests cover each error scenario with mocked fetch.

---

## Assumptions

- Epidemic Sound API returns standard HTTP status codes: 401/403 for auth, 429 for quota, 5xx for server errors.
- Quota information is available in response headers (X-RateLimit-Remaining, X-RateLimit-Reset) or response body.
- Network errors manifest as fetch rejections with standard codes (ECONNREFUSED, ETIMEDOUT, ENOTFOUND, etc.).
- Existing cache structure (VERSION, atomicJson, cacheFile) remains unchanged; this spec only adds resilience around it.
- UI framework can consume engine events/progress for status updates (existing pattern in autosound.cjs).
- No changes to Epidemic Sound MCP connector protocol; resilience is implemented in the client wrapper (epidemic.cjs / autosound.cjs).
- Offline mode means "skip Epidemic entirely" not "queue for later sync" — sync is manual re-run.