# Chính sách bảo mật

## Báo cáo lỗ hổng

Vui lòng **không** mở issue công khai cho lỗ hổng bảo mật. Gửi báo cáo riêng qua tính năng *Report a vulnerability* của GitHub (tab Security của repository), hoặc liên hệ người quản lý dự án.

Trong báo cáo, nêu:

- Phiên bản đang dùng và Windows đang chạy.
- Các bước tái hiện và tác động có thể xảy ra.
- Không đính kèm API key thật. Nếu key đã lộ, hãy thu hồi trước khi báo cáo.

## Phạm vi quan tâm

- Lưu trữ và sử dụng API key (mã hóa bằng cơ chế Windows, chỉ xử lý trong main process).
- Giao tiếp IPC giữa giao diện và main process.
- Gửi media hoặc mô tả âm ra dịch vụ bên ngoài ngoài phạm vi người dùng đã cho phép.
- Ghi file ngoài thư mục đầu ra hoặc thư mục dữ liệu của ứng dụng.

## Dữ liệu không nên gửi

Video, file SFX riêng, cache, kho đã lập chỉ mục và dự án người dùng không nên xuất hiện trong báo cáo công khai.
