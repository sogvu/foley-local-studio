# Contract: EpidemicClient Interface

**Feature**: 005-epidemic-resilience | **Version**: 1.0.0

## Public Methods

### `constructor(key, options)`
Creates a new Epidemic MCP client.

**Parameters**:
- `key: string` — Epidemic API key (validated: length ≥ 16)
- `options: { fetcher?: Function, signal?: AbortSignal }` — Optional custom fetch and abort signal

**Throws**: `Error` if key invalid

---

### `async connect(): Promise<void>`
Initializes MCP session and verifies required tools (`SearchSoundEffects`, `DownloadSoundEffect`).

**Throws**: 
- `Error` with `httpStatus: 401` — Invalid/expired key
- `Error` with `httpStatus: 403` — Account lacks permission
- `Error` with `httpStatus: 429` — Rate limited
- `Error` — Network failure (classified as `NETWORK_ERROR`)

---

### `async search(term: string): Promise<EpidemicTrack[]>`
Searches Epidemic for sound effects matching the term.

**Parameters**:
- `term: string` — Search query (1-500 chars, trimmed)

**Returns**: Array of `EpidemicTrack`:
```typescript
interface EpidemicTrack {
  id: string;
  title: string;
  duration: number; // seconds
  tags: string[];
}
```

**Throws**: Same as `connect()` plus `Error` for invalid term

---

### `async downloadUrl(id: string): Promise<string>`
Gets direct download URL for a track.

**Parameters**:
- `id: string` — Track ID (alphanumeric + hyphen, 1-100 chars)

**Returns**: HTTPS URL on `epidemicsound.com` CDN

**Throws**: Same as `connect()` plus `Error` for invalid ID or missing asset URL

---

### `async download(candidate, engine): Promise<{ asset: LibraryAsset, reused: boolean }>`
Downloads track, validates, adds to engine library.

**Parameters**:
- `candidate: EpidemicTrack` — Track from search results
- `engine: Engine` — Core engine for library management and media probe

**Returns**: 
- `asset: LibraryAsset` — Library entry with `source: 'epidemic'`
- `reused: boolean` — `true` if already cached locally

**Throws**: Same as `connect()` plus download-specific errors (size limit, invalid file)

---

### `async validateKey(): Promise<{ valid: boolean, error?: string, code?: string }>`
Lightweight key validation via MCP `initialize`.

**Returns**: 
- `{ valid: true }` — Key accepted
- `{ valid: false, error: string, code: 'INVALID_KEY' | 'NETWORK_ERROR' | 'SERVER_ERROR' }` — Key rejected or connection failed

**Note**: Does not throw; returns structured result for UI handling.

---

### `parseQuota(response: Response): EpidemicQuota | null`
Extracts quota info from HTTP response.

**Parameters**:
- `response: Response` — Fetch Response object

**Returns**: `EpidemicQuota` or `null` if unavailable

---

### `classifyError(error: Error): EpidemicErrorClassification`
Classifies any error for retry/fallback decisions.

**Returns**:
```typescript
interface EpidemicErrorClassification {
  code: 'INVALID_KEY' | 'QUOTA_EXCEEDED' | 'NETWORK_ERROR' | 'SERVER_ERROR' | 'UNKNOWN';
  retryable: boolean;
  retryAfter?: number; // ms from Retry-After header
}
```