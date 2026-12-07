# Foley Local Studio 0.5.0 — AI local + Epidemic Sound

Ứng dụng Windows đọc video, tự chọn SFX và đặt vào timeline để nghe, chỉnh và xuất WAV cho Premiere. Bản 0.4.0 bỏ Gemini/API AI cloud; model thị giác chạy trên máy qua Ollama. Key Gemini đã lưu được xóa khi nâng cấp. Epidemic là nguồn SFX mặc định; có thể chọn kho local hoặc kết hợp.

## Bản 0.5.0

Đồng bộ hợp đồng sự kiện và cache, xét lại cache cũ theo policy mới mà không xóa file cũ. Giữ các động từ tiếp xúc đã thêm, nhận dạng slamming/creaking, lọc mâu thuẫn metadata về vật liệu/chủ thể/hành động và tìm SFX bằng tên mô tả catalog. Mốc tự gắn luôn cần nghe duyệt.

Nâng cấp giữ cùng thư mục dữ liệu và tài khoản Windows: kho SFX, key Epidemic mã hóa và dự án không nằm trong thư mục portable, không cần nhập lại. Các dự án đã lưu bên ngoài thư mục mặc định được giữ ở vị trí cũ. Model Ollama đã cài trên máy vẫn được dùng lại.

## Mở ứng dụng

Chạy **Mo Foley Local Studio.cmd** ở gốc dự án hoặc **Foley Local Studio.exe** trong thư mục portable 0.5.0. Portable có Electron và FFmpeg/FFprobe; không cần Python/Node để sử dụng.

Trên máy này đã chuẩn bị Ollama và **qwen3-vl:2b-instruct** trong `%LOCALAPPDATA%\FoleyLocalStudio\local-ai`. App tự khởi động runtime này khi cần. Runtime/model nằm riêng, không nhúng vào ZIP portable. Nếu chuyển sang PC khác, cần cài Ollama và tải model thị giác phù hợp. Không tự tải model khi mở app.

Thiết kế cho i5-12400F, RAM 16 GB, GTX 1650 4 GB. Lần đầu nạp model có thể chậm; thời gian phụ thuộc clip. Công cụ dựng thủ công vẫn dùng khi AI local chưa sẵn sàng.

## Dựng tự động

1. **Video:** mở video trên máy. App đọc thông số và tạo ảnh xem nhanh; giữ nguyên nguồn.
2. **AI chọn SFX:** chọn nguồn Epidemic, toàn clip hoặc khoảng đầu/cuối. Mặc định tối đa 10 lượt tìm và 5 file tải mới mỗi lần; có thể chỉnh trước khi chạy.
3. Bấm **Agent tự tìm & gắn SFX**. Model local đọc ảnh lấy mẫu theo đoạn tối đa 12 giây. Chỉ mô tả âm gửi tới Epidemic; video, ảnh và SFX không gửi tới AI cloud.
4. Agent lọc âm thiết kế/hoạt hình, tìm ứng viên, chọn ID có thật, tải WAV nếu tài khoản có quyền và đặt mốc. Đoạn chưa đủ phù hợp được bỏ qua. Mốc tự gắn luôn chưa duyệt.
5. **Nghe & chỉnh:** Phát bản dựng để nghe video cùng các mốc. Bật/tắt Âm thêm để so sánh âm gốc. Tua, đổi gain/trim/độ dài hoặc xóa mốc cập nhật bản nghe trực tiếp.
6. Nghe và duyệt từng mốc rồi **Xuất Premiere**. Đưa các WAV vào cùng điểm bắt đầu video trong Premiere.

Chạy lại dùng cache và file đã tải. Mốc đã chỉnh/duyệt được giữ, tránh thêm trùng. Lỗi hoặc hủy không tự gọi lặp; phần hoàn tất được giữ.

## Key và kho đã lưu

Trong **AI local & Epidemic**, nhập key MCP cá nhân từ Epidemic Account → API keys, Lưu rồi Kiểm tra kết nối MCP. Nút kiểm tra xác thực kết nối/công cụ, không tải âm; quyền tải kiểm tra khi lấy file. Không dùng bản preview thay file được phép tải.

Key được mã hóa Windows trong main process. Sau lưu chỉ hiện trạng thái/phần đã che. Không gửi key tới Ollama hoặc CDN. Không còn chỗ nhập Gemini/OpenAI.

Kho local thêm một lần, lưu chỉ mục; mở app không quét lại. Cập nhật chỉ đọc file mới/thay đổi. File Epidemic đã tải nằm trong dữ liệu app và dùng lại. Dữ liệu tại `%LOCALAPPDATA%\FoleyLocalStudio`; giữ vị trí nguồn để tham chiếu dự án đúng.

## Giới hạn bản mẫu

Model nhỏ có thể bỏ sót hành động nhanh, nhầm vật thể hoặc thời điểm. Bộ lọc giảm đề xuất chung chung và hiệu ứng quá đà, chưa bảo đảm đúng cho mọi video. Ảnh lấy mẫu không thay thế phân tích chuyển động từng frame.

Chọn SFX dựa trên hình và tên/thẻ; model chưa nghe hiểu file, chưa phục hồi được âm gốc thật và chưa tự xác định lúc âm gốc đã đủ tốt. Dò im lặng đầu SFX để căn onset; vẫn cần nghe chỉnh độ tự nhiên, mức âm và thời điểm. Điểm model tự chấm không phải xác suất đã đo.

WAV chính: stereo, PCM 24-bit, 48 kHz, cùng thời lượng/điểm bắt đầu video. XML thử nghiệm; chưa xác nhận trong Premiere thật. Âm thêm chỉ ảnh hưởng player. Demo/smoke dùng media tổng hợp để kiểm tra kỹ thuật, không chứng minh chất lượng funny animals.

## Phát triển

- `node --test test/*.test.cjs`: key/migration, MCP, hạn mức/cache, full clip, kho, preview, byte range.
- `node scripts/api-smoke.cjs`: model/MCP giả lập + FFmpeg thật, không gọi API thật.
- `node scripts/preview-smoke.cjs`: full clip >300 giây và preview SFX sau giây 60, quyết định AI giả lập.
- `node scripts/smoke.cjs`: nguồn, WAV, thời điểm, batch export.
- UI smoke phải có `FOLEY_UI_SMOKE=1` và `FOLEY_DATA_DIR` riêng; không dùng dữ liệu thật.
- `node scripts/package.cjs`: đóng gói runtime, src/vendor/package và tài liệu; không key/media/model/cache cá nhân.

Giao diện sáng theo 3S Media, từng bước, ưu tiên video/timeline; tham khảo Dashboard v63. Ghi nhận tài nguyên ở src/ui/assets và THIRD-PARTY-NOTICES.txt. Spec Kit/awesome-design-md là tài liệu phát triển, không vào portable.

Nguồn kỹ thuật: [Epidemic MCP](https://developers.epidemicsound.com/docs/mcp/), [Ollama Windows](https://docs.ollama.com/windows), [Qwen3-VL 2B Instruct](https://ollama.com/library/qwen3-vl:2b-instruct).

Cấu hình 0.5.0 có thêm các trường chuẩn bị cho embedding/loudness/fade theo vật liệu. Việc có trường cấu hình và bộ annotation mẫu không có nghĩa toàn bộ pipeline này đã tích hợp hoặc đã kiểm chứng trên video thật.
