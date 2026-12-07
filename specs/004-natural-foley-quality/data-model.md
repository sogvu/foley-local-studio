# Data Model: Natural Foley Quality (Spec 004)

**Generated**: 2026-12-07
**Status**: Draft

---

## 1. Entity Definitions

### 1.1 VideoSegment (Enhanced)

Represents a time segment of video with enriched analysis data.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `start` | number | Yes | Segment start time (seconds, relative to video) |
| `duration` | number | Yes | Segment duration (seconds, max 12) |
| `key` | string | Yes | Cache key: hash(PROMPT_VERSION, videoKey, model, start, duration) |
| `file` | string | Yes | Path to cached analysis JSON |
| `cached` | Event[] \| null | Yes | Cached events if available, null if needs analysis |
| `frames` | FrameData[] | Yes | Sampled frames with timestamps |
| `motionVectors` | MotionVector[] | No | Optical flow motion vectors (MVP mode) |
| `contactCandidates` | ContactCandidate[] | No | Detected contact spikes from motion analysis |

### 1.2 FrameData (Enhanced)

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `time` | number | Yes | Frame timestamp (relative to segment start) |
| `path` | string | Yes | Path to JPEG frame |
| `base64` | string | No | Base64 encoded (for model input) |
| `motionMagnitude` | number | No | Frame-to-frame difference magnitude |
| `regionsOfInterest` | ROI[] | No | Bounding boxes of high motion |

### 1.3 MotionVector

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `x` | number | Yes | Horizontal motion component |
| `y` | number | Yes | Vertical motion component |
| `magnitude` | number | Yes | Vector magnitude |
| `blockX` | number | Yes | Block X coordinate |
| `blockY` | number | Yes | Block Y coordinate |

### 1.4 ContactCandidate

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `time` | number | Yes | Timestamp of contact spike (relative to segment) |
| `magnitude` | number | Yes | Motion magnitude change (drop for impact, rise for push-off) |
| `type` | 'impact' \| 'push_off' \| 'slide' \| 'unknown' | Yes | Inferred contact type |
| `confidence` | number | Yes | 0-1 confidence |
| `roi` | ROI | No | Region of interest |

### 1.5 ROI (Region of Interest)

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `x` | number | Yes | Left (0-1 normalized) |
| `y` | number | Yes | Top (0-1 normalized) |
| `width` | number | Yes | Width (0-1 normalized) |
| `height` | number | Yes | Height (0-1 normalized) |

---

### 1.6 SFXAsset (Enhanced)

Represents a sound effect file in the library.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | SHA256 hash of path (20 chars) |
| `path` | string | Yes | Absolute file path |
| `name` | string | Yes | Filename without extension |
| `relative` | string | No | Relative path from library root |
| `root` | string | No | Library root path |
| `duration` | number | Yes | Duration in seconds |
| `size` | number | Yes | File size in bytes |
| `mtimeMs` | number | Yes | Modification time (ms) |
| `tags` | string | No | User tags (comma-separated) |
| `source` | 'local' \| 'epidemic' | Yes | Source type |
| `epidemicId` | string | No | Epidemic Sound ID if source=epidemic |
| `acquiredAt` | string | No | ISO timestamp when added |
| `acquisition` | string | No | Provenance: 'local-scan' \| 'MCP DownloadSoundEffect' |
| `reviewRequired` | boolean | No | True for Epidemic assets |
| `audioFeatures` | AudioFeatures | No | Cached audio analysis |
| `embedding` | number[] | No | Semantic embedding vector (768-dim) |

### 1.7 AudioFeatures

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `version` | string | Yes | AUDIO_FEATURES_VERSION (e.g., 'v1') |
| `spectralCentroid` | number | Yes | Mean spectral centroid (Hz) - brightness |
| `rmsEnergy` | number | Yes | Mean RMS energy (0-1) - loudness |
| `zeroCrossingRate` | number | Yes | Mean ZCR (0-1) - noisiness |
| `spectralFlux` | number | Yes | Mean spectral flux - transient density |
| `mfcc` | number[13] | No | MFCC coefficients (timbre fingerprint) |
| `duration` | number | Yes | Audio duration analyzed |
| `computedAt` | string | Yes | ISO timestamp |

### 1.8 FoleyEvent (Enhanced)

Represents a placed SFX event on the timeline.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | UUID |
| `time` | number | Yes | Timeline position (seconds) |
| `query` | string | Yes | Search query used |
| `sfxId` | string | Yes | Reference to SFXAsset.id |
| `path` | string | Yes | Resolved file path (for export) |
| `name` | string | Yes | Asset display name |
| `layer` | 'foley' \| 'sfx' | Yes | Layer type |
| `trimIn` | number | Yes | Trim start in source (seconds) |
| `duration` | number | Yes | Duration to play (seconds) |
| `gainDb` | number | Yes | Gain in dB |
| `fadeMs` | number | Yes | Fade in/out duration (ms) |
| `approved` | boolean | Yes | Editor approval status |
| `autoAssigned` | boolean | Yes | True if AI-assigned |
| `confidence` | number | Yes | Combined confidence (0-1) |
| `metadataConfidence` | number | No | Metadata-only match score |
| `audioMatchScore` | number | No | Audio feature similarity score |
| `selectionReason` | string | No | Human-readable reason |
| `source` | 'local' \| 'epidemic' | Yes | Asset source |
| `onsetAdjustedSeconds` | number | No | Onset alignment offset applied |
| `loudnessLUFS` | number | No | Measured loudness of placed event |
| `analysisSource` | string | No | 'AI local' \| 'manual' |

---

### 1.9 AnalysisCache (Enhanced)

Cached vision analysis results per video.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `videoKey` | string | Yes | Video cache key |
| `modelVersion` | string | Yes | Ollama model name |
| `promptVersion` | string | Yes | PROMPT_VERSION |
| `embeddingModel` | string | No | Embedding model used for search |
| `segments` | VideoSegment[] | Yes | All segments |
| `embeddings` | EmbeddingCache[] | No | Cached query embeddings |

### 1.10 EmbeddingCache

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `query` | string | Yes | Original search query |
| `embedding` | number[] | Yes | 768-dim vector |
| `computedAt` | string | Yes | ISO timestamp |

---

### 1.11 MixSession

Represents an active mixing/export session.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `videoRef` | VideoRef | Yes | Reference to source video |
| `events` | FoleyEvent[] | Yes | All placed events |
| `loudnessProfile` | LoudnessProfile | No | Per-segment loudness measurements |
| `spatialProfile` | SpatialProfile | No | Stereo/distance settings |
| `exportSettings` | ExportSettings | Yes | Output configuration |

### 1.12 VideoRef

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `path` | string | Yes | Video file path |
| `key` | string | Yes | Video cache key |
| `duration` | number | Yes | Video duration |
| `fps` | number | Yes | Frame rate |
| `hasAudio` | boolean | Yes | Whether video has audio track |

### 1.13 LoudnessProfile

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `segments` | LoudnessSegment[] | Yes | Per-window loudness |
| `integratedLUFS` | number | Yes | Whole-clip integrated loudness |

### 1.14 LoudnessSegment

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `start` | number | Yes | Window start (seconds) |
| `duration` | number | Yes | Window duration (seconds) |
| `momentaryLUFS` | number | Yes | Momentary loudness |
| `shortTermLUFS` | number | Yes | Short-term loudness (3s) |
| `integratedLUFS` | number | Yes | Integrated up to this point |

### 1.15 SpatialProfile

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `stereoWidth` | number | Yes | 0-1 (1 = full stereo) |
| `distanceModel` | 'none' \| 'inverse' \| 'exponential' | Yes | Distance attenuation model |
| `referenceDistance` | number | Yes | Reference distance (meters) |

### 1.16 ExportSettings

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `keepOriginal` | boolean | Yes | Include original audio track |
| `outputFormat` | 'wav' \| 'xml' \| 'both' | Yes | Export formats |
| `sampleRate` | number | Yes | 48000 |
| `bitDepth` | number | Yes | 24 |
| `channels` | number | Yes | 2 |

---

## 2. Relationships

```
Video (1) ──> (N) VideoSegment
VideoSegment (1) ──> (N) FrameData
VideoSegment (1) ──> (N) ContactCandidate
VideoSegment (1) ──> (N) MotionVector

SFXAsset (1) ──> (1) AudioFeatures
SFXAsset (1) ──> (1) Embedding (optional)

FoleyEvent (N) ──> (1) SFXAsset
MixSession (1) ──> (N) FoleyEvent
MixSession (1) ──> (1) LoudnessProfile
MixSession (1) ──> (1) SpatialProfile
```

---

## 3. Validation Rules

| Entity | Rule |
|--------|------|
| `VideoSegment.duration` | ≤ 12 seconds |
| `FoleyEvent.time` | ≥ 0 && < video.duration |
| `FoleyEvent.trimIn` | ≥ 0 && < asset.duration |
| `FoleyEvent.duration` | > 0 && ≤ asset.duration - trimIn |
| `FoleyEvent.gainDb` | -60 to +12 dB |
| `FoleyEvent.fadeMs` | 0 to 2000 ms |
| `FoleyEvent.confidence` | 0 to 1 |
| `AudioFeatures.spectralCentroid` | > 0 Hz |
| `SFXAsset.duration` | > 0 && ≤ 30 seconds (SFX limit) |
| `EmbeddingCache.embedding.length` | 768 |

---

## 4. State Transitions

### FoleyEvent Approval Flow

```
autoAssigned=true, approved=false
       │
       ▼ (Editor reviews)
┌──────────────────┐
│ Editor approves  │ ──► approved=true, autoAssigned=false
└──────────────────┘
       │
       ▼ (Editor rejects)
┌──────────────────┐
│ Editor rejects   │ ──► Event removed, unmatched++
└──────────────────┘
       │
       ▼ (Editor modifies)
┌──────────────────┐
│ gain/trim/time   │ ──► Updated, approved=false (re-review)
└──────────────────┘
```

### SFXAsset Lifecycle

```
Local scan ──► Added to library (source='local')
       │
       ▼ (Epidemic download)
Downloaded ──► Added to library (source='epidemic', reviewRequired=true)
       │
       ▼ (Editor approves in project)
reviewRequired=false
       │
       ▼ (File deleted externally)
Missing ──► Kept in index, flagged missing, not removed on re-scan
```

---

## 5. Storage Schema Updates

### Library Index (library.json v3)

```json
{
  "version": 3,
  "roots": ["path/to/library"],
  "rootMeta": {...},
  "items": [
    {
      "id": "...",
      "path": "...",
      "name": "...",
      "relative": "...",
      "root": "...",
      "duration": 1.5,
      "size": 12345,
      "mtimeMs": 1234567890,
      "tags": "footstep,wood",
      "source": "local",
      "audioFeaturesVersion": "v1",
      "embeddingVersion": "nomic-embed-text"
    }
  ]
}
```

### Audio Features Cache

`%LOCALAPPDATA%\FoleyLocalStudio\cache\audio-features\{assetId}.json`

```json
{
  "version": "v1",
  "assetId": "...",
  "assetPath": "...",
  "assetMtimeMs": 1234567890,
  "features": { ...AudioFeatures },
  "computedAt": "2026-12-07T..."
}
```

### Analysis Cache (per video)

`%LOCALAPPDATA%\FoleyLocalStudio\cache\analysis\{videoKey}\{segmentKey}.json`

```json
{
  "version": "local-natural-v050-smart-analysis",
  "videoKey": "...",
  "segment": { ...VideoSegment },
  "events": [ ...FoleyEvent ],
  "motionAnalysis": { "contactCandidates": [...], "frameDiffs": [...] }
}
```

---

## 6. API Contracts (Internal Module Interfaces)

### audio-features.cjs

```javascript
// Extract and cache audio features
async function extractFeatures(engine, assetPath, assetId, force = false): Promise<AudioFeatures>
// Get cached features or extract
async function getFeatures(engine, asset): Promise<AudioFeatures | null>
// Batch extract for library scan
async function extractLibraryFeatures(engine, library): Promise<Map<assetId, AudioFeatures>>
```

### embedding-search.cjs

```javascript
// Get/query embedding for text
async function getEmbedding(text, model = 'nomic-embed-text'): Promise<number[]>
// Semantic search: query embedding vs asset embeddings
async function semanticSearch(query, assets, topK = 10): Promise<ScoredAsset[]>
// Build asset embeddings (batch)
async function buildAssetEmbeddings(assets, model): Promise<Map<assetId, number[]>>
```

### onset.cjs

```javascript
// Align SFX onset to video event time
async function alignOnset(engine, videoPath, sfxPath, eventTime, videoHasAudio): Promise<number> // returns trimIn offset
// Cross-correlation method
async function crossCorrelationAlign(engine, videoPath, sfxPath, eventTime): Promise<number>
// Improved silencedetect fallback
async function silenceDetectAlign(engine, sfxPath): Promise<number>
```

### loudness.cjs

```javascript
// Measure loudness of audio file/segment
async function measureLoudness(engine, audioPath, start, duration): Promise<LoudnessMeasurement>
// Normalize to target LUFS (dual-pass)
async function normalizeLoudness(engine, inputPath, outputPath, targetLUFS = -23): Promise<void>
// Per-event gain staging
function computeEventGain(videoLoudnessLUFS, eventLoudnessLUFS, headroomDb = 3): number
```

### mix.cjs (new module)

```javascript
// Render mix with loudness-aware gain staging
async function renderMix(engine, video, events, outputPath, settings): Promise<MixResult>
// A/B preview: original vs mixed (loudness-matched)
async function renderABPreview(engine, video, events, outputPath): Promise<ABPreviewResult>
```

---

**End of Data Model**