<!--
Sync Impact Report (review scratch, remove before committing this adoption)
Version change: unconfigured template -> 1.0.0 (initial project governance)
Principles: five template slots replaced with project-specific principles below
Added sections: Technical boundaries; Development workflow
Removed sections: none
Deferred placeholders: none
-->
# Foley Local Studio Constitution

## Core Principles

### I. Âm thanh tự nhiên và quyền duyệt của Editor

Thay đổi mới MUST ưu tiên âm tự nhiên, đúng hành động và đúng thời điểm.
Không bắt buộc chèn âm nếu không có lựa chọn đủ phù hợp. Chỉ thấy một con vật
không đủ để kết luận nó đang kêu; cử động bình thường không mặc nhiên cần hiệu ứng
hoạt hình. AI tự gắn âm MUST để mốc ở trạng thái chưa duyệt.
Tên file, metadata và điểm do model tự đánh giá không thay thế việc nghe kiểm tra.
Lý do: người dùng đã xác nhận bản dựng chèn nhiều hiệu ứng nghe thiếu tự nhiên.

### II. Giữ nguyên media và ghi nhớ thư viện

Video và SFX nguồn MUST được dùng theo cơ chế đọc; kết xuất tạo thư mục mới.
Kho đã thêm MUST được nhớ qua lần mở app và khi đổi bản portable, không quét
lại toàn bộ khi khởi động. Cập nhật kho chỉ phân tích lại file mới hoặc thay đổi.
Lỗi ghi, hủy tác vụ hoặc mất kết nối ổ đĩa MUST không làm mất chỉ mục tốt trước đó.
Dự án tham chiếu media; không tuyên bố đã đóng gói media nếu chỉ lưu đường dẫn.

### III. Khóa API được bảo vệ và lượt gọi có giới hạn

Khóa đã lưu MUST được mã hóa bằng cơ chế Windows và xử lý trong main process;
không ghi khóa đầy đủ vào mã nguồn, log, spec, báo cáo, dự án hoặc bản ZIP.
Giao diện chỉ nhận trạng thái và khóa đã che sau khi lưu. Mỗi lượt phân tích MUST
hiển thị và tuân thủ giới hạn gọi API, gồm cả xem video và chọn SFX.
Giữ cache và kết quả đã hoàn tất khi lỗi; không tự gọi lặp hoặc tự đổi nhà cung cấp.
Media thật chỉ gửi khi thuộc phạm vi người dùng đã cho phép trong phiên làm việc.

### IV. Máy Windows phổ thông và đầu ra Premiere

Thiết kế MUST phù hợp máy hiện tại: i5-12400F, RAM 16 GB, GTX 1650 4 GB.
Giữ xử lý media và thư viện ở local khi phù hợp; AI cloud và Ollama là các lựa chọn
riêng, không bắt người dùng tải model lớn để chạy luồng thủ công.
Các lớp WAV xuất MUST cùng thời lượng và điểm bắt đầu của video, stereo,
PCM 24-bit, 48 kHz. XML hiện là thử nghiệm; chỉ xác nhận tương thích Premiere
khi đã kiểm tra trong Premiere thật.

### V. Giao diện rõ ràng và kiểm chứng đúng mức

Giao diện MUST giữ hướng sáng theo nhận diện 3S Media, chia các phần Video,
AI chọn SFX, Nghe và chỉnh, Xuất; cài đặt API nằm riêng.
Kiểm thử MUST tập trung vào hành vi bị thay đổi và các giới hạn quan trọng:
khôi phục kho, bảo vệ khóa, hạn mức, cache, không tạo mốc trùng và thời điểm xuất.
Không thêm kiểm thử chỉ để lặp lại một thay đổi giao diện nhỏ.
Báo cáo MUST phân biệt dữ liệu giả lập, API thật, kiểm tra kỹ thuật và duyệt chất
lượng âm thanh; chạy được pipeline không đồng nghĩa bản dựng đã tự nhiên.

## Technical Boundaries

Ứng dụng là Electron/JavaScript với FFmpeg và FFprobe. Tái sử dụng cấu trúc
src/, test/, scripts/; giữ API ngoài và khóa ở main process qua IPC giới hạn.
Dữ liệu người dùng nằm trong %LOCALAPPDATA%/FoleyLocalStudio.
Spec Kit là công cụ phát triển, không phải dependency của bản portable.
Không đưa kho âm, video, cache runtime hoặc credentials vào đặc tả.

## Development Workflow

Với thay đổi tính năng qua nhiều module, dùng spec có phạm vi cụ thể rồi plan,
tasks và implementation; dùng $speckit-specify, $speckit-plan, $speckit-tasks,
$speckit-implement và kiểm tra tương ứng khi phù hợp.
Thay đổi nhỏ có thể triển khai trực tiếp và xác minh tương xứng.
Đọc hiện trạng trước khi tiếp tục; giữ các chỉnh sửa chưa commit của người dùng.
Không tự triển khai các tính năng chỉ vì chúng xuất hiện trong tài liệu.
Giới hạn hiện tại phải được ghi nhận thành công việc còn lại, không khai báo là
đã đáp ứng nguyên tắc khi chưa có bằng chứng.

## Governance

Hiến chương này hướng dẫn thay đổi trong toàn bộ repository và tuân theo chỉ dẫn
hệ thống, developer và yêu cầu hiện hành của người dùng.
Khi sửa nguyên tắc, ghi lý do và tác động: MAJOR nếu thay đổi không tương thích,
MINOR nếu thêm hoặc mở rộng nguyên tắc, PATCH nếu chỉ làm rõ câu chữ.
Trong plan/review, kiểm tra các nguyên tắc liên quan; nêu ngoại lệ thực tế và
cách xử lý trong phạm vi đã được người dùng cho phép.
Đây là lần áp dụng đầu tiên, không phải chứng nhận mọi hành vi cũ đã tuân thủ.

**Version**: 1.0.0 | **Ratified**: 2026-12-07 | **Last Amended**: 2026-12-07
