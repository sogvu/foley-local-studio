# Hợp đồng sự kiện, cache và chọn Foley tự nhiên

Phạm vi tiếp tục từ HANDOFF_CLAUDE_CODE.md: giữ các động từ và từ tìm kho đã bổ sung, hoàn tất hợp đồng `kind: contact`, sau đó giảm lựa chọn SFX sai hành động/vật liệu/chủ thể.

- Sự kiện trực tiếp và cache phân tích phải qua cùng điều kiện thời gian, hành động, confidence và kind. Tên đối tượng/vật liệu riêng lẻ không đủ.
- Đổi phiên bản cache khi thay chính sách; kết quả rỗng cũ cũng cần xét lại. Giữ nguyên file cache cũ, media, chỉ mục và dự án Editor.
- Cache chọn âm phải phụ thuộc dữ kiện sự kiện và metadata ảnh hưởng lựa chọn; khi đọc phải kiểm tra lại file/độ dài/nguồn và không tin đường dẫn, trạng thái duyệt đã lưu trong cache.
- Tìm kiếm rộng chỉ tạo ứng viên. Loại mâu thuẫn vật liệu/chủ thể/hành động rõ ràng trước khi model chọn; vẫn có thể bỏ qua toàn bộ.
- Giữ connector Epidemic, UI, phiên bản app và portable hiện có. Chỉ kiểm thử giả lập/media tổng hợp, không gọi model/API hoặc mở media người dùng trong lượt này.
- Chất lượng thực tế cần ca video được phép dùng và Editor nghe duyệt, ghi riêng phần chưa được xác nhận.
