# Agent local + Epidemic, bỏ Gemini
Yêu cầu: Editor không gọi Gemini; agent tự đọc video và tìm/gắn SFX từ kho local hoặc Epidemic. Giữ âm tự nhiên, không tự thêm tiếng con vật/cử chỉ thiếu căn cứ.
- Gỡ Gemini khỏi giao diện và luồng gọi; xóa key Gemini đã lưu, không tạo bản sao của key.
- AI thị giác chạy Ollama local. Không chuyển hình/âm sang dịch vụ AI cloud.
- Epidemic chỉ nhận câu mô tả âm, tìm ngữ nghĩa, tải file đủ quyền, lưu lại để dùng lại; key mã hóa main process.
- Có giới hạn tìm/tải theo lượt, hiển thị trước chạy; lỗi quota/quyền/key giữ cache và mốc hiện có; không retry/fallback cloud.
- Giữ player trộn, A/B, timeline, dự án và WAV Premiere.
- Kết nối API thật chỉ được xác nhận bằng phản hồi thật; chất lượng âm vẫn cần Editor nghe duyệt.
