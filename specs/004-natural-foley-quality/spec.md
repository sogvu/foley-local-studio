# Spec: Natural Foley Quality

**Feature ID**: 004
**Status**: Draft
**Created**: 2026-12-07
**Owner**: Foley Local Studio Team

---

## 1. Feature Summary

Cải thiện chất lượng Foley tự nhiên đến mức người xem khó nhận ra là AI thêm âm. Bốn trụ cột: (1) Phân tích video thông minh hơn; (2) Tìm kiếm SFX ngữ nghĩa; (3) Chọn SFX dựa trên nội dung âm thực tế; (4) Trộn âm tự nhiên theo tiêu chuẩn broadcast.

---

## 2. User Scenarios & Testing

### Primary User Flow

1. **Editor mở video** → App phân tích video và đề xuất SFX
2. **Editor nghe thử (A/B)** so sánh âm gốc vs âm đã thêm
3. **Editor duyệt/chỉnh** gain/trim/timing từng mốc
4. **Editor xuất WAV** → Import vào Premiere, đồng bộ tự động

### Acceptance Scenarios

| Scenario | Given | When | Then |
|----------|-------|------|------|
| Hành động nhanh được bắt | Video có bước chân 0.3s | Phân tích | Đề xuất ít nhất 1 mốc footstep đúng thời điểm ±0.1s |
| Không thêm âm khi không cần | Cảnh đẹp yên tĩnh 10s | Phân tích | `events: []` (không đề xuất SFX) |
| SFX khớp vật liệu | Đập bàn gỗ | Tìm kiếm + chọn | SFX gỗ (không phải kim loại/giấy) |
| Trộn âm tự nhiên | Editor nghe A/B | So sánh | Không nhận ra điểm nối, gain cân bằng, không "nhảy" âm lượng |

### Edge Cases

- Video không có audio track → Tạo silence track, chỉ xuất Foley/SFX
- SFX có silence đầu >200ms → Tự động trim onset
- Nhiều hành động cùng lúc → Tách layer Foley/SFX, gain staging

---

## 3. Functional Requirements

### FR-01: Phân tích video thông minh (Smart Video Analysis)

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-01.1 | Lấy frame thích ứng: dense sampling tại chuyển động (Optical Flow), sparse tại đoạn tĩnh | P1 |
| FR-01.2 | Phân tích motion vector giữa các frame để phát hiện tiếp xúc (contact events) | P1 |
| FR-01.3 | Prompt vision model có context: vật thể, bề mặt, hướng chuyển động, lực tác động | P1 |
| FR-01.4 | Output có `visibleCause: true` chỉ khi thấy rõ va chạm/chạm trong frame | P1 |
| FR-01.5 | Bump `PROMPT_VERSION` khi thay đổi schema/output semantics | P1 |

### FR-02: Tìm kiếm SFX ngữ nghĩa (Semantic SFX Search)

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-02.1 | Embedding-based search: encode query + asset metadata (tags, name, description) vào vector space | P1 |
| FR-02.2 | Match theo hierarchy: Action → Subject → Material → Surface (ví dụ: "footstep on wet wood" > "footstep" > "wood") | P1 |
| FR-02.3 | Hỗ trợ query tiếng Việt và tiếng Anh, cross-lingual embedding | P1 |
| FR-02.4 | Filter `natural()` áp dụng trước search: loại cartoon/meme/ambience | P1 |
| FR-02.5 | Kết hợp local + Epidemic: union candidate set, dedupe by acoustic similarity | P2 |

### FR-03: Chọn SFX dựa trên nội dung âm (Audio-Content-Based Selection)

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-03.1 | Phân tích file SFX: Spectral Centroid (brightness), RMS (energy), Zero-Crossing Rate (noisiness), Spectral Flux (transient) | P1 |
| FR-03.2 | Match đặc tính âm: hành động "nhẹ" → low centroid, low flux; "mạnh" → high centroid, high flux | P1 |
| FR-03.3 | Model chọn (choose) nhận thêm audio features vector, không chỉ metadata | P1 |
| FR-03.4 | Cache audio features cho kho local và Epidemic (tính 1 lần khi index/tải) | P1 |
| FR-03.5 | Confidence threshold điều chỉnh: metadata match 0.7 + audio match 0.7 → combined ≥0.8 | P1 |

### FR-04: Trộn âm tự nhiên (Natural Mix/Mastering)

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-04.1 | Loudness normalization theo EBU R128: target -23 LUFS integrated, true peak ≤ -1 dBTP | P1 |
| FR-04.2 | Onset alignment: cross-correlation giữa video audio (nếu có) và SFX, hoặc FFmpeg silencedetect cải tiến | P1 |
| FR-04.3 | Fade curves: equal-power crossfade, attack/decay theo material (gỗ: fast attack, kim loại: slower) | P1 |
| FR-04.4 | Spatial matching: stereo width, distance modeling (high-frequency rolloff cho SFX xa) | P2 |
| FR-04.5 | Gain staging: auto-gain per event dựa trên loudness của video segment tại thời điểm đó | P1 |
| FR-04.6 | A/B preview: instant switch giữa original vs mixed, loudness-matched | P1 |

### FR-05: Quality Assurance & Verification

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-05.1 | Test suite: controlled videos với ground-truth timestamps (footstep, impact, splash, door, vehicle) | P1 |
| FR-05.2 | Metrics: Precision@1, Recall@1, Onset Error (ms), Loudness Error (LU) | P1 |
| FR-05.3 | Physical listening protocol: checklist cho Editor duyệt (gain, timing, naturalness, no artifacts) | P1 |
| FR-05.4 | Premiere round-trip test: import WAV/XML, verify sync, duration, channel config | P1 |

---

## 4. Success Criteria (Measurable, Technology-Agnostic)

| Metric | Target | Measurement |
|--------|--------|-------------|
| **Action Detection Recall** | ≥85% trên test set 20 video có ground-truth | So sánh detected vs annotated timestamps |
| **Action Detection Precision** | ≥90% (ít false positive: không thêm âm khi không cần) | Editor review: approved/rejected ratio |
| **Material Match Accuracy** | ≥80% (gỗ/kim loại/giấy/nước/...) | So sánh query material vs asset tags |
| **Onset Alignment Error** | ≤50ms median | Cross-correlation vs ground-truth |
| **Loudness Consistency** | ±1 LU trong toàn clip | EBU R128 measurement trên output WAV |
| **Editor Approval Rate** | ≥80% mốc được duyệt không chỉnh | Telemetry: approved/total events |
| **A/B Blind Test** | ≥70% listener không phân biệt AI vs manual Foley | Double-blind listening test (P2) |

---

## 5. Key Entities

| Entity | Attributes |
|--------|------------|
| **VideoSegment** | start, duration, frames[], motionVectors[], opticalFlow[] |
| **SFXAsset** | id, path, name, tags, duration, audioFeatures{centroid, rms, zcr, flux, mfcc[]}, source, provenance |
| **FoleyEvent** | time, query, sfxId, trimIn, duration, gainDb, fadeMs, layer, approved, confidence, audioMatchScore |
| **AnalysisCache** | videoKey, modelVersion, promptVersion, segments[], embeddings[] |
| **MixSession** | videoRef, events[], loudnessProfile, spatialProfile, exportSettings |

---

## 6. Assumptions

1. **Model vision**: Ollama qwen3-vl:2b-instruct đủ cho contact detection nếu prompt tốt và frame sampling đủ dense
2. **Embedding model**: Có thể dùng local sentence-transformers (all-MiniLM-L6-v2) hoặc Ollama embedding model
3. **Audio analysis**: FFmpeg `astats`, `ebur128`, `showfreqs` + Node.js processing đủ cho features
4. **Cache storage**: `%LOCALAPPDATA%\FoleyLocalStudio\cache\audio-features\` cho audio features
5. **Backward compatibility**: Bump `PROMPT_VERSION` và `VERSION` (autosound) khi thay đổi schema; cache cũ invalidate tự động
6. **No cloud dependency**: Tất cả chạy local (Ollama + FFmpeg + Node.js)

---

## 7. Dependencies

| Dependency | Version/Note |
|------------|--------------|
| FFmpeg | ≥6.0 (ebur128 filter, astats) |
| Ollama | qwen3-vl:2b-instruct + embedding model |
| Node.js | ≥20 (native fetch, AbortSignal) |
| sentence-transformers (optional) | all-MiniLM-L6-v2 via Python hoặc ONNX Runtime |

---

## 8. Out of Scope (v0.5)

- Training/fine-tune model vision riêng
- Real-time processing (live recording)
- Multi-language UI (chỉ tiếng Việt)
- Video export (chỉ audio WAV/XML)
- Cloud AI fallback

---

## 9. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Model vision quá nhỏ (2B) miss hành động nhanh | High | High | Optical Flow pre-filter + dense frame sampling |
| Embedding search chậm trên kho lớn (>10k) | Medium | Medium | FAISS/Annoy index, incremental update |
| Audio features không phân biệt được material tương tự | Medium | Medium | Combine metadata + audio features, human-in-loop |
| Loudness normalization làm mất dynamic range Foley | Low | High | Per-event gain staging, không normalize toàn clip |

---

## 10. Next Steps

1. `$speckit-clarify` - Giải quyết [NEEDS CLARIFICATION] nếu có
2. `$speckit-plan` - Tạo implementation plan
3. `$speckit-tasks` - Chia task chi tiết
4. `$speckit-implement` - Triển khai theo tasks