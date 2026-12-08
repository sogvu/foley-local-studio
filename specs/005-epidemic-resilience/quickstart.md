# Quickstart: Epidemic Sound Resilience Validation

**Feature**: 005-epidemic-resilience | **Date**: 2026-12-08

## Prerequisites

- Foley Local Studio built/installed (`npm run package` or portable)
- Test video clip in project (any short clip with visible contact events)
- Node.js test environment: `node --test test/*.test.cjs`

---

## Test Scenarios

### 1. Invalid API Key (401/403)

**Setup**:
1. Open Settings → Epidemic Sound
2. Enter invalid key: `invalid-key-12345` (too short) or `clearly-not-a-real-key-format`
3. Save settings
4. Load test video

**Run**:
1. Go to Step 2: AI chọn SFX
2. Set SFX Source = "Combined" (or "Epidemic")
3. Click "Phân tích và chọn âm"

**Expected**:
- ✅ Error toast/message: "Epidemic API key invalid. Please re-enter a valid key in Settings."
- ✅ Analysis completes using **local library only**
- ✅ No crash, no lost progress
- ✅ Cache files in `video.cache/agent-selection/` intact
- ✅ UI status shows "Epidemic: Offline • Click to open Settings"

---

### 2. Valid Key Rejected by API (401/403 at Runtime)

**Setup**:
1. Use a previously valid key that has been revoked/expired
2. Or mock fetch to return 401 (see unit tests)

**Run**: Same as Scenario 1

**Expected**:
- ✅ Error: "Epidemic API rejected your key. It may have expired or been revoked. Update it in Settings."
- ✅ Falls back to local library
- ✅ Previously cached Epidemic tracks still playable (offline mode)
- ✅ UI status shows "Epidemic: Offline" with key error context

---

### 3. Search Quota Exhausted (429)

**Setup**:
- Mock fetch to return 429 with headers:
  ```
  X-RateLimit-Remaining: 0
  X-RateLimit-Reset: <tomorrow midnight UTC>
  ```

**Run**: Auto-Sound with "Combined" source

**Expected**:
- ✅ Message: "Epidemic search quota exceeded. Remaining: 0/100 today. Using local library."
- ✅ Fallback to local completes in **<500ms**
- ✅ UI shows quota: "Searches: 0/100"
- ✅ Status: "degraded" (quota low)

---

### 4. Download Quota Exhausted (429 on Download)

**Setup**:
- Valid key, search quota available
- Mock download to return 429 with `X-RateLimit-Remaining: 0` for downloads

**Run**: 
1. Auto-Sound finds Epidemic candidate not yet cached
2. Attempts download

**Expected**:
- ✅ Message: "Epidemic download quota exceeded. Remaining: 0/20 today. This track cannot be downloaded."
- ✅ Already-cached Epidemic tracks still selectable
- ✅ Local alternatives offered

---

### 5. Network Failure (Retry → Fallback)

**Setup**:
- Mock fetch to throw `ECONNREFUSED` (or `ETIMEDOUT`, `ENOTFOUND`)
- Valid key, quota available

**Run**: Auto-Sound with "Combined" source

**Expected**:
- ✅ Retries **2 times** with exponential backoff (~1s, ~2s)
- ✅ After retries exhausted: "Epidemic unavailable: network error. Using local library."
- ✅ Total time **<10 seconds** (3s timeout × 2 retries + backoff)
- ✅ Local library results work normally
- ✅ UI status: "Epidemic: Offline" with network error

---

### 6. Cache Preservation Across Crashes

**Setup**:
1. Run Auto-Sound successfully (some events get Epidemic tracks)
2. Verify cache files exist in `video.cache/agent-selection/`
3. **Kill process** mid-run (Task Manager → End Task) during next run

**Run**: Restart app, load same video, run Auto-Sound again

**Expected**:
- ✅ Previously completed events retain SFX assignments from cache
- ✅ No duplicate cache entries
- ✅ Cache validation passes (version, file exists, duration, source)
- ✅ Unmatched events re-processed (not skipped incorrectly)

---

### 7. UI Status Indicator Updates

**Setup**: Valid key, quota available

**Run**: Open Step 2 (AI chọn SFX), watch header status

**Expected**:
- ✅ Shows: "Epidemic: Connected • Searches: 87/100 • Downloads: 12/20 today"
- ✅ Updates within **1 second** of quota change
- ✅ Click indicator → Opens Settings → Focuses Epidemic key field

**Quota Low** (<10% remaining):
- ✅ Shows warning: "Epidemic: Quota low (5 searches left)" (yellow)

**Offline** (no key / invalid / network fail):
- ✅ Shows: "Epidemic: Offline • Click to open Settings" (red)
- ✅ Tooltip shows specific error

---

### 8. Offline Mode (No Network at Startup)

**Setup**:
1. Disable network (Airplane mode or disconnect Ethernet)
2. Start Foley Local Studio
3. Load test video

**Run**: Auto-Sound with "Combined" source

**Expected**:
- ✅ Skips Epidemic initialization entirely (no connection attempt)
- ✅ Uses local library only
- ✅ No error toast for network (expected offline)
- ✅ UI status: "Epidemic: Offline" (not an error state)
- ✅ Completes normally

---

### 9. Force Local Only Mode

**Setup**: Valid key, network available

**Run**: Auto-Sound with option `forceLocalOnly: true` (or SFX Source = "Local")

**Expected**:
- ✅ Zero Epidemic API calls (no connect, search, download)
- ✅ Uses local library only
- ✅ UI status: "Epidemic: Offline" (user choice, not error)
- ✅ Fast completion (no network latency)

---

## Unit Tests (Automated)

Run: `node --test test/epidemic-resilience.test.cjs`

**Test Cases** (mocked fetch, no live API):

| Test | Mock | Assertions |
|------|------|------------|
| `invalid key format` | N/A (client-side) | Throws on construct, Settings shows error |
| `401 on connect` | 401 response | `validateKey()` returns `{valid: false, code: 'INVALID_KEY'}` |
| `429 with quota headers` | 429 + headers | `parseQuota()` extracts remaining/reset, `classifyError()` = QUOTA_EXCEEDED |
| `retry on ECONNREFUSED` | Throws ECONNREFUSED 2x then succeeds | `withRetry()` retries 2x, returns success |
| `retry exhausted → fallback` | Throws ECONNREFUSED 3x | `withRetry()` throws, analyze() falls back to local |
| `cache validation` | Corrupt cache file | `restoreChoice()` returns null, re-analyzes |
| `offline mode flag` | N/A | `analyze({forceLocalOnly: true})` skips EpidemicClient |

**All 67 existing tests must continue passing**.

---

## Manual Verification Checklist

- [ ] Scenario 1: Invalid key → local fallback, cache intact
- [ ] Scenario 2: Expired key → local fallback, cached Epidemic works
- [ ] Scenario 3: Search quota 429 → quota display, fast fallback
- [ ] Scenario 4: Download quota 429 → cached tracks work, new blocked
- [ ] Scenario 5: Network fail → retry 2x → fallback <10s
- [ ] Scenario 6: Kill mid-run → restart → cache valid
- [ ] Scenario 7: UI status updates correctly in all states
- [ ] Scenario 8: Offline startup → no Epidemic init
- [ ] Scenario 9: Force local → no API calls
- [ ] All 67 existing tests pass
- [ ] New unit tests pass
- [ ] No cache files corrupted in any scenario
- [ ] WAV export unchanged (stereo, 24-bit, 48kHz, same duration)