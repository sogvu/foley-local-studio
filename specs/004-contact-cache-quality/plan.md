# Kế hoạch sửa có phạm vi

1. Đối chiếu handoff, xác nhận Claude Code dừng sửa, chạy baseline 35 test và lưu bản đối chiếu nguồn ở Temp.
2. Dùng chung điều kiện sự kiện trong `src/ai.cjs`; bump cache và không nhận cache thiếu hợp đồng mới. Chuẩn hóa cache về mốc chưa duyệt, chưa gắn file.
3. Rà `src/autosound.cjs`: signature/cache lựa chọn, kiểm tra lại cue với thư viện, lọc mâu thuẫn metadata. Giữ các nhóm tìm kiếm thủ công trong core; bổ sung chấm tên mô tả catalog bên cạnh tên file vì file tải có thể mang ID. Không sửa connector.
4. Test cache version cũ/mới/rỗng/hỏng, full clip, không ghi đè mốc Editor; ca tiếp xúc rõ và ca chỉ hiện diện/cử chỉ, âm sai vật liệu/chủ thể. Chạy mock smoke FFmpeg từ staging riêng nếu phù hợp.
5. Cập nhật handoff và kết quả; không phát hành/đóng gói hay tuyên bố nghe duyệt thành công.
