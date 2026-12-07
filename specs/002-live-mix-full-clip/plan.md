# Kế hoạch
1. Thêm cache preview local theo đoạn 12 giây, xác thực cue từ thư viện và video hiện tại trong main process; không nhận đường dẫn tùy ý.
2. Web Audio dùng đồng hồ video, tải quanh đầu phát, giới hạn cache giải mã, hủy lịch cũ khi seek/edit/pause; âm gốc tiếp tục từ player.
3. Điều khiển Phát/Tạm dừng và Âm thêm trong vùng transport, trạng thái sẵn sàng/cập nhật/lỗi rõ ràng.
4. Range toàn clip và giới hạn tối đa đủ cho clip 24 giờ, mặc định giữ ngân sách đã lưu; có nút áp dụng dự kiến chỉ khi Editor chọn.
5. Kiểm thử Node, media thật tổng hợp và Electron UI với dữ liệu riêng; đóng gói 0.3.4.
Không gửi SFX/âm gốc lên cloud. Không gọi API thật để kiểm tra UI.
