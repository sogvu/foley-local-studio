# Nghe trộn trực tiếp và tự gắn SFX toàn clip
Ngày: 2026-12-07. Phạm vi bản 0.3.4.
- Editor phát video kèm Foley/SFX đã gắn, kể cả mốc chưa duyệt, ngay trong app.
- Bật/tắt âm thêm khi đang phát để so sánh với âm gốc, không sửa dữ liệu dự án.
- Tạm dừng, tua, đổi tốc độ, đổi video, xóa/sửa mốc phải dừng âm cũ và căn lại đúng điểm.
- Giữ trim, thời lượng hữu hiệu, gain và fade; không phát quá cuối file/video.
- Thiếu file phải báo mốc lỗi và tiếp tục nghe phần còn lại, không treo player.
- Mặc định chọn toàn clip; bỏ giới hạn 300 giây, chia đoạn xử lý tuần tự, không kéo dài từng hiệu ứng để phủ clip.
- Hiển thị dự kiến và giới hạn lượt API; chỉ nâng theo thao tác của Editor; hủy/lỗi giữ cache và kết quả đã xong.
Nghiệm thu: kiểm tra tín hiệu âm thực qua graph, mute/unmute, pause/seek/rate/edit, đoạn âm sau 60 giây và cuối clip >300 giây; kiểm tra cache, ngân sách và hủy bằng transport giả lập. Không suy từ pipeline thành chất lượng âm tự nhiên.
