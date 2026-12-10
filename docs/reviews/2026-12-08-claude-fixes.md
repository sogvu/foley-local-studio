# Sửa theo rà soát 2026-12-08 — đặc tính âm, timeout, cache và file tạm

Nền: nhánh `codex/claude-audio-foundation-20261208` (commit 66d8edf). Đây là bản phát triển, chưa phải bản phát hành; phiên bản app vẫn 0.5.0 và portable đã phát hành không thay đổi.

## Đã sửa

| Vấn đề | Thay đổi | Bằng chứng |
| --- | --- | --- |
| Timeout bị bỏ qua khi truyền số | `runFFmpeg` chỉ nhận object `{ timeout, onLine }` và ném `TypeError` nếu nhận số. Tất cả lời gọi trong `loudness.cjs`, `onset.cjs`, `audio-features.cjs` đã đổi sang object. | Trước: yêu cầu 500 ms, chạy 3.005 ms. Sau: test `runFFmpeg enforces the timeout…` đạt. |
| Đặc tính âm không đo được (`spectralCentroid` = null) | `-v error` làm FFmpeg không in metadata; `astats` không có khóa centroid/flux. Nay dùng `aspectralstats` + `ametadata print` (stdout) và `astats` Overall (RMS/Peak dB). | Sóng sin 1 kHz cho centroid ≈ 1009 Hz. |
| Loudness/true peak/LRA không đọc được | Parse phần Summary của `ebur128=peak=true` (log mức info). | `parseEbur128Summary` có test; đo nhiễu hồng cho I = -28,6 LUFS, TP = -18,6 dBFS. |
| MFCC là placeholder | Đặt `mfcc: null`, bỏ hàm xấp xỉ. Phiên bản cache `v1` → `v2`; file cache v1 vẫn giữ nguyên. | Test `version v2…` và test mfcc null. |
| Đặc tính cho toàn kho khi phân tích | Bỏ `Promise.all` trên mọi asset trong `autosound.analyze()`. Bỏ bước dedupe theo MFCC placeholder. Phiên bản chọn âm `local-epidemic-natural-v3`. | Mã không còn tham chiếu `libraryWithFeatures`. |
| Cache dời vị trí | `ensureCacheDir` giờ dùng `dataDir/cache/<subdir>`, khớp layout đã phát hành. Cache cũ không bị mất và được dùng lại. | Test `shared cache directories…`. |
| File tạm cạnh media nguồn | `measureSegmentLoudness` và `crossCorrelationOnset` dùng thư mục tạm của hệ thống (`withTempDir`) và xóa sau khi xong. | Test `writes no temp file next to the source media`. |
| `crosscorrelation` không tồn tại trong FFmpeg | `crossCorrelationOnset` trả null ngay, không ghi file. `alignOnset` đi tiếp sang silencedetect. | Đã kiểm tra `ffmpeg -filters`. |
| `spectralFluxOnset` tìm khóa không tồn tại | Dùng flux thật từ `aspectralstats`; đánh dấu khi đỉnh ≥ 4 lần trung vị (heuristic, chưa nghe duyệt). | Test click tổng hợp: onset ≈ 1,0 s. |
| `atomicJson` không dọn file tạm khi lỗi | Xóa file tạm trong `catch`, giữ nguyên file đích cũ. | Test `leaves no temp file behind…`. |
| Mock test ghi file tên `-` vào repo | Bốn mock trong `api`, `event-cache`, `full-clip` bỏ qua khi đối số cuối là `-`. | Chạy toàn bộ test không còn file `-`. |

## Chưa sửa, cần quyết định

- **Semantic search chưa có vector.** `embedAssets` không được gọi, nên điểm metadata tối đa là 0,4 và không vượt ngưỡng 0,5. Muốn bật cần quyết định chi phí: nhúng toàn kho qua Ollama trên GTX 1650 là đáng kể. Hiện nhánh này chỉ tốn một lượt gọi embedding cho truy vấn mỗi mốc, nhưng không đóng góp kết quả.
- **Zero-crossing rate** để `null`: chế độ tổng hợp của `astats` không cung cấp. Cần đo bằng metadata theo frame nếu thật sự dùng.
- **Dedupe theo âm học** đã bỏ hẳn cùng với MFCC placeholder. Nếu cần lại, phải có MFCC thật hoặc đặc tính khác đã kiểm chứng.
- **Spec 005 (retry, fallback, quota)** chưa triển khai; mâu thuẫn với constitution mục III vẫn cần giải quyết trước.
- **Nghe duyệt và Premiere thật** chưa thực hiện.

## Kiểm chứng

- `node --test test/*.test.cjs`: 80 test, 79 đạt, 0 lỗi, 1 bỏ qua. Test bỏ qua là kiểm tra thư mục Windows.
- `scripts/api-smoke.cjs` (FFmpeg thật, AI/MCP giả lập, chạy trong thư mục sao chép có symlink tới FFmpeg hệ thống): 3 đoạn, 3 mốc, lượt chạy lại 0 lượt model/tìm/tải.
- Không gọi Ollama, Epidemic hay API thật. Không nghe duyệt, không nhập Premiere.
