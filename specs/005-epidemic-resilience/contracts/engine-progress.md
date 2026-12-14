# Contract: Engine Progress Event (Extended)

**Feature**: 005-epidemic-resilience | **Version**: 1.0.0

## IPC Channel: `progress` (Main → Renderer)

Existing channel extended with optional `epidemicHealth` field.

### Payload
```typescript
interface ProgressEvent {
  message: string;           // Existing: human-readable status
  percent: number | null;    // Existing: 0-100 or null
  epidemicHealth?: EpidemicHealth; // NEW: Optional Epidemic status
}
```

### EpidemicHealth
```typescript
interface EpidemicHealth {
  status: 'connected' | 'degraded' | 'offline';
  quota?: {
    searchesRemaining: number;
    downloadsRemaining: number;
    resetsAt: number;        // Unix ms
    lastFetchedAt: number;   // Unix ms
  };
  lastError?: string;        // User-facing message
  lastSuccessAt?: number;    // Unix ms
}
```

### Status Definitions

| Status | When | UI Presentation |
|--------|------|-----------------|
| `connected` | Key valid, quota > 0, recent success | Green indicator: "Epidemic: Connected • Searches: 87/100 • Downloads: 12/20" |
| `degraded` | Quota ≤ 10%, or recovered from transient error | Yellow indicator: "Epidemic: Quota low (5 searches left)" |
| `offline` | No key, key invalid (401/403), sustained network failure | Red indicator: "Epidemic: Offline • Click to open Settings" |

### Emission Points

1. **Auto-Sound Start** (`autosound.analyze`): Initial health from key validation
2. **Pre-Search**: Before each Epidemic search
3. **Post-Search/Download**: After each Epidemic RPC (quota updated)
4. **Error/Fallback**: When falling back to local library
5. **Completion**: Final health at end of analyze

### Renderer Consumption (Step 2: AI chọn SFX)

```javascript
// In renderer step 2 component
ipcRenderer.on('progress', (event, payload) => {
  if (payload.epidemicHealth) {
    updateEpidemicStatusIndicator(payload.epidemicHealth);
  }
  // ... existing progress handling
});
```

### Click Handler
When user clicks status indicator in `offline` or `degraded` state:
- Open Settings modal
- Focus Epidemic key input
- Pre-fill error context from `lastError`