# Foley Local Studio — Claude Code entry point

Đọc [AGENTS.md](AGENTS.md), [.specify/memory/constitution.md](.specify/memory/constitution.md) và mục bàn giao mới nhất trong [HANDOFF_CLAUDE_CODE.md](HANDOFF_CLAUDE_CODE.md) trước khi sửa.

## Bản nguồn cần sửa

Nhánh bàn giao đầy đủ: codex/claude-audio-foundation-20261208, PR #1. Đây là bản phát triển còn lỗi; main là bản ổn định cũ hơn. Nhánh master được thấy trên remote chứa snapshot foundation cũ, không phải bộ mã mới nhất đã rà soát.

Yêu cầu hiện tại của người dùng: đọc toàn bộ mã hiện tại và sửa lại các vấn đề đã phát hiện. Không reset/clean repository, không ghi đè thay đổi chưa commit, không triển khai toàn bộ backlog chỉ vì có trong spec. Nếu có phiên khác đang sửa cùng checkout, chốt quyền sửa với người dùng trước.

## Bắt đầu ở đây

1. Xác nhận nhánh, trạng thái Git và mã hiện tại. Đọc src/autosound.cjs, src/audio-features.cjs, src/embedding-search.cjs, src/utils.cjs cùng test liên quan.
2. Đọc [bản rà soát mới nhất](docs/reviews/2026-12-08-claude-shared-utils-followup.md). Bản rà soát foundation trước đó là lịch sử, không phải tất cả vấn đề đều đã sửa.
3. Ưu tiên sửa xử lý toàn kho SFX đồng thời, dữ liệu đặc tính âm không hợp lệ, hợp đồng cache và timeout. Giữ bộ lọc contact-only, quyền nghe duyệt của Editor và connector Epidemic hiện có.
4. Chạy test liên quan trên dữ liệu riêng. Kết quả mới nhất đã kiểm chứng trên snapshot nguồn trước lần bàn giao tài liệu: 67 test, 66 đạt, 1 lỗi spectralCentroid. Đây không phải chứng nhận chất lượng nghe hoặc API thật.
5. Nếu sửa UI, đọc DESIGN.md. Nút Agent chỉ được bật khi có video, model local sẵn sàng, nguồn SFX sẵn sàng và kế hoạch khoảng clip hợp lệ; phải giải thích rõ lý do khi khóa nút.

## Chạy dự án

Ứng dụng dùng JavaScript/CommonJS, Electron, FFmpeg/FFprobe. Không có dependency npm cần cài theo package.json hiện tại; scripts/setup.cjs chuẩn bị runtime Electron và FFmpeg, có tải mạng và xác minh checksum. Không tự chạy các script cấu hình key hoặc API thật chỉ để khảo sát.

- Chuẩn bị runtime khi cần: node scripts/setup.cjs
- Test: node --test test/*.test.cjs (cần FFmpeg khả dụng cho test âm; có thể đặt FFMPEG_PATH tới binary phù hợp).
- App: node scripts/run.cjs. Trước khi chạy thử phải đặt FOLEY_DATA_DIR tới thư mục test riêng.
- UI smoke: dùng scripts/run-packaged-smoke.cjs sau đóng gói; script đặt FOLEY_UI_SMOKE=1 và tạo FOLEY_DATA_DIR trong Temp.
- Nếu môi trường có RTK, tuân theo hướng dẫn RTK trong AGENTS.md; máy mới không có đường dẫn C:/Users/Admin/.codex/RTK.md thì không suy ra mã nguồn dự án bị thiếu.

Ollama/model thị giác được cài riêng. Source ZIP không chứa runtime, model, key, video, SFX hay cache. Dùng README và docs/USER_GUIDE.vi.md để xem luồng sử dụng.

## Những điều phải giữ

- Ít âm, đúng hành động; không tự tạo tiếng vì thấy động vật/vật thể. AI gắn mốc chưa duyệt.
- Giữ nguồn video/SFX, chỉ mục thư viện, key mã hóa và dự án người dùng. Không in key vào log hay commit.
- WAV stereo 24-bit/48 kHz là đầu ra Premiere chính; chưa xác nhận import Premiere thật.
- Không bật retry/fallback mới theo spec 005 trước khi giải quyết mâu thuẫn với constitution. Spec 005 mới là draft, chưa có implementation/tasks.
- Mọi báo cáo phải tách test giả lập, model/API thật, nghe duyệt và Premiere thật.
