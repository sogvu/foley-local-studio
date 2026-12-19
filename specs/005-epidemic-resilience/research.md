# Research: Epidemic Sound Resilience

**Feature**: 005-epidemic-resilience | **Date**: 2026-12-08

## Decisions & Rationale

### 1. Epidemic API Error Response Format

**Decision**: Use existing `failure(status)` function in `epidemic.cjs:4` which maps HTTP status codes to Vietnamese messages. Extend it to return structured error objects with `code`, `retryable`, and `quota` fields.

**Rationale**: The current implementation already handles 401, 403, 402, 429 with user-friendly messages. We need to preserve these messages while adding machine-readable error codes for retry logic.

**Alternatives Considered**: 
- Parse response body for error details — MCP protocol wraps errors in JSON-RPC, current `unwrap()` handles this
- Custom error classes — adds complexity; structured plain objects sufficient

### 2. Quota Header Names

**Decision**: Epidemic MCP uses JSON-RPC over HTTP, not REST. Quota info likely in MCP response `structuredContent` or custom headers. Since we can't confirm without live API, implement dual approach:
- Check response headers for `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After`
- Parse MCP `structuredContent` for quota fields if present
- Fallback: track quota client-side from successful responses (decrement on each call)

**Rationale**: MCP protocol doesn't standardize quota headers. Client-side tracking works as fallback.

**Alternatives Considered**: 
- Assume specific headers — risky without confirmation
- Skip quota tracking — violates FR-003/FR-004

### 3. Retry-After Header Support

**Decision**: Check for `Retry-After` header on 429 responses. If present, use it for backoff delay. If absent, use exponential backoff (1s, 2s, 4s) with max 2 retries.

**Rationale**: Standard HTTP practice. Exponential backoff with jitter is industry standard for API retries.

**Alternatives Considered**:
- Fixed delay — less adaptive
- No retry on 429 — poor UX when quota resets soon

### 4. Current HTTP Client in epidemic.cjs

**Finding**: Uses global `fetch` (passed as `fetcher` option, defaults to `fetch`). No wrapper library. Timeout handled via `AbortSignal.timeout(45000)` for RPC, `120000` for downloads.

**Decision**: Keep using `fetch` with `AbortSignal`. Add retry wrapper in `epidemic.cjs` around `rpc()` and `downloadUrl()` calls.

**Rationale**: Minimal change, leverages existing pattern. `fetcher` option allows test mocking.

### 5. UI Event Channel for Health Status

**Finding**: Engine uses `this.progress(message, percent)` → `this.onProgress({ message, percent })` → IPC `progress` event to renderer (preload.cjs:6). Renderer receives via `ipcRenderer.on('progress', callback)`.

**Decision**: Extend progress payload with optional `epidemicHealth` field. Renderer step 2 (AI chọn SFX) reads this for status indicator.

**Rationale**: Reuses existing progress channel. No new IPC handlers needed.

**Alternatives Considered**:
- New IPC channel `epidemic:health` — more work, no benefit
- Poll from renderer — inefficient

### 6. Key Validation on Save

**Finding**: `settings.cjs:40` validates key length (16-512 chars, no whitespace) and encrypts via Windows DPAPI. No format validation beyond length.

**Decision**: Add format validation (Epidemic MCP keys appear to be base64-like tokens). On save, optionally validate by making a lightweight `initialize` RPC call (async, non-blocking UI).

**Rationale**: Catches invalid keys early. Non-blocking validation doesn't slow Settings UI.

### 7. Cache Preservation Strategy

**Finding**: `autosound.cjs` uses `atomicJson` (from settings.cjs/utils.cjs) for cache writes. Cache key includes `VERSION`, `PROMPT_VERSION`, video key, model, source, event data, and library signature. Reads validate version and re-check file existence, duration, source.

**Decision**: No changes to cache structure. Ensure all error paths in `analyze()` preserve existing cache files (they already do via `continue`/`try-catch`). Add explicit cache validation on read (FR-008).

### 8. Offline Mode Detection

**Finding**: No current network detection. `epidemic.cjs` throws on connection failure.

**Decision**: In `autosound.cjs.analyze()`, catch network errors during `client.connect()` and set a flag `epidemicOffline = true`. Skip Epidemic searches/downloads for remainder of run. Emit health status `offline`.

**Rationale**: Simple, matches spec "offline mode = skip Epidemic entirely".

---

## Technical Details

### EpidemicClient Extensions Needed

```javascript
// In epidemic.cjs
class EpidemicClient {
  // ...existing
  
  // NEW: Validate key with lightweight RPC
  async validateKey() {
    try {
      await this.rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'FoleyLocalStudio', version: '0.5.0' } });
      return { valid: true };
    } catch (e) {
      return { valid: false, error: e.message, code: e.httpStatus || 'NETWORK_ERROR' };
    }
  }

  // NEW: Extract quota from response headers/body
  parseQuota(response) {
    // Check headers
    const remaining = response.headers.get('X-RateLimit-Remaining');
    const reset = response.headers.get('X-RateLimit-Reset');
    const retryAfter = response.headers.get('Retry-After');
    if (remaining !== null) {
      return {
        searchesRemaining: parseInt(remaining),
        resetsAt: reset ? parseInt(reset) * 1000 : Date.now() + 86400000,
        retryAfter: retryAfter ? parseInt(retryAfter) * 1000 : null
      };
    }
    // Fallback: check structuredContent
    return null;
  }

  // NEW: Classify error for retry logic
  classifyError(error) {
    if (error.httpStatus === 401 || error.httpStatus === 403) return { code: 'INVALID_KEY', retryable: false };
    if (error.httpStatus === 429) return { code: 'QUOTA_EXCEEDED', retryable: true, retryAfter: error.retryAfter };
    if (error.httpStatus >= 500) return { code: 'SERVER_ERROR', retryable: true };
    if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT' || error.code === 'ENOTFOUND') return { code: 'NETWORK_ERROR', retryable: true };
    return { code: 'UNKNOWN', retryable: false };
  }
}
```

### Retry Wrapper (utils.cjs or epidemic.cjs)

```javascript
async function withRetry(fn, { maxRetries = 2, baseDelayMs = 1000, retryableCodes = ['NETWORK_ERROR', 'SERVER_ERROR', 'QUOTA_EXCEEDED'] } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (e) {
      lastError = e;
      const classification = classifyError(e);
      if (!classification.retryable || !retryableCodes.includes(classification.code) || attempt === maxRetries) {
        throw e;
      }
      const delay = classification.retryAfter || baseDelayMs * Math.pow(2, attempt) + Math.random() * 200;
      await new Promise(r => setTimeout(r, delay));
    }
  }
  throw lastError;
}
```

### Health Status Aggregation (autosound.cjs)

```javascript
function buildEpidemicHealth({ keyValid, quota, lastError, lastSuccessAt }) {
  if (!keyValid) return { status: 'offline', lastError: 'Invalid API key', quota: null };
  if (lastError) return { status: 'degraded', lastError, quota };
  return { status: 'connected', quota, lastSuccessAt: Date.now() };
}
```

---

## Test Strategy

| Scenario | Mock Approach | Assertions |
|----------|---------------|------------|
| Invalid key (401) | `fetcher` returns 401 response | Error message shown, fallback to local, cache preserved |
| Quota exceeded (429) | `fetcher` returns 429 with headers | Quota displayed, fallback <500ms, cached Epidemic tracks work |
| Network error (ECONNREFUSED) | `fetcher` throws `ECONNREFUSED` | Retry 2x, then fallback, local works |
| Cache preservation | Kill process mid-write | On restart, completed events have SFX from cache |
| UI status | Emit progress with epidemicHealth | Renderer shows correct status text |

All tests use mocked `fetch` — no live API calls (per Constitution Principle III).