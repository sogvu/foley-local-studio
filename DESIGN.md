# DESIGN.md — Foley Local Studio / 3S Media

Tài liệu thiết kế áp dụng cho các thay đổi giao diện của dự án. Đọc cùng
`AGENTS.md` và `.specify/memory/constitution.md`.
Đây là hướng dẫn cho công việc tiếp theo, không phải xác nhận giao diện đã được sửa.

## 1. Visual Theme & Atmosphere

Giao diện tiếng Việt, sáng, rõ và tập trung vào công việc dựng âm thanh.
Ưu tiên không gian cho video, thao tác chính và mốc đang chỉnh. Mỗi bước có một
mục tiêu; thông tin kỹ thuật và lựa chọn ít dùng mở theo nhu cầu.
Giữ nhận diện 3S Media hiện có, không tự đổi sang màu/font/logo của mẫu tham khảo.

## 2. Color Palette & Roles

Các mã màu dưới đây lấy từ CSS đang có trong dự án, không phải nhận diện mới.

| Vai trò | Màu | Cách dùng |
| --- | --- | --- |
| Nền nội dung | #F6F8FA | Nền chính theo workflow.css |
| Bề mặt | #FFFFFF | Thanh điều hướng, thẻ, hộp thoại |
| Chữ chính | #20383E | Tiêu đề và nội dung |
| Chữ phụ | #62777D | Mô tả có đủ tương phản trên nền sáng |
| Viền | #E0E7EA | Phân chia nhẹ, không dùng thay khoảng cách |
| Hành động chính | #137A85 | Nút chính, trạng thái chọn, focus |
| Xanh ngọc thương hiệu | #46C2CA | Chi tiết nhận diện và điểm nhấn |
| Cam thương hiệu | #F99D24 | Điểm nhấn phụ, không dùng tràn nền |
| Đỏ thương hiệu | #F04F33 | Nhận diện; trạng thái lỗi phải kèm chữ/icon |
| Xanh lá thương hiệu | #60BB46 | Nhận diện; trạng thái thành công phải kèm chữ/icon |

Màu thương hiệu sáng không mặc nhiên phù hợp cho chữ nhỏ trên nền trắng.
Khi triển khai, kiểm tra tương phản chữ thường tối thiểu 4.5:1 và điều khiển/viền
mang ý nghĩa tối thiểu 3:1. Không dùng màu làm dấu hiệu duy nhất.

## 3. Typography Rules

- Font hệ thống: Segoe UI, Arial, sans-serif; hỗ trợ đầy đủ dấu tiếng Việt.
- Nội dung chính 14–16 px; nhãn điều khiển 13–14 px; tiêu đề trang 26–28 px.
- Mô tả phụ ưu tiên từ 12 px, không dùng chữ siêu nhỏ để nhồi thông tin.
- Dùng 400 cho nội dung, 500–600 cho nhãn/tiêu đề; khoảng dòng 1.45–1.65.
- Timecode và số liệu cần dễ đối chiếu; dùng tabular numbers khi phù hợp.
- Không tải font có bản quyền hoặc phụ thuộc font của thương hiệu tham khảo.

## 4. Component Stylings

- Mỗi khu vực có một hành động chính; thao tác phụ dùng nút nhẹ.
- Nút/input bo góc khoảng 8 px, thẻ khoảng 12 px; tránh trộn quá nhiều kiểu bo.
- Hiện rõ hover, focus bàn phím, disabled, đang chạy và lỗi. Disabled có lý do
  khi người dùng cần biết cách tiếp tục.
- Trạng thái trống chỉ rõ bước cần làm tiếp; không hiện số liệu hoặc kết quả giả.
- Mốc AI tự gắn mang trạng thái chưa duyệt. Phân biệt đã duyệt, thiếu file và
  bỏ qua bằng chữ hoặc icon, không chỉ màu.
- Bảng/danh sách giữ tên âm dễ đọc; đường dẫn dài và metadata mở trong chi tiết.
- Hiển thị tiến trình theo dữ liệu thực; không đặt phần trăm giả khi chưa đo được.
- Trong cài đặt API, sau lưu chỉ hiển thị trạng thái hoặc key đã che.

## 5. Layout Principles

- Giữ điều hướng từng phần: Video → AI chọn SFX → Nghe và chỉnh → Xuất.
  Quản lý kho và cài đặt API có khu vực riêng, không dồn vào màn hình dựng âm.
- Khi triển khai luồng mới, đối chiếu tên bước với chức năng đang có và spec;
  tài liệu này không tự tạo thêm tính năng hoặc đổi route.
- Khoảng cách dựa trên thang 4/8 px; khoảng nội dung chính 24–32 px.
- Giữ độ rộng nội dung hợp lý và chiều rộng co giãn cho vùng video.
- Màn nghe/chỉnh ưu tiên video và timeline; chỉ mở chi tiết mốc đang chọn.
- Nâng cao đặt trong phần mở rộng, không giấu thông tin cần quyết định như
  nguồn dữ liệu, giới hạn sử dụng, trạng thái duyệt hoặc lỗi.
- Chuyển bước phải giữ công việc đang làm; tránh hộp thoại lặp không cần thiết.

## 6. Depth & Elevation

Dùng nền, khoảng cách và viền nhẹ để phân cấp. Bóng đổ chỉ nhẹ cho bề mặt nổi,
rõ hơn ở hộp thoại. Hạn chế blur, gradient lớn, hiệu ứng kính và animation trang trí.
Vùng video có thể dùng nền tối để xem hình; phần còn lại giữ nền sáng.

## 7. Do's and Don'ts

Nên: một nhiệm vụ rõ mỗi màn, nhãn ngắn bằng tiếng Việt, thao tác nghe/so sánh
trực tiếp, thông báo lỗi có hướng xử lý và bảo toàn chỉnh sửa.

Tránh: dashboard dày đặc, nhiều thẻ thống kê không phục vụ quyết định, tất cả
cài đặt cùng một trang, tự đổi nhận diện theo mẫu, hoặc báo thành công khi
chưa xác thực/tải/xuất xong.

## 8. Responsive Behavior

Ứng dụng Windows cần dùng tốt trên cửa sổ nhỏ lẫn lớn. Khi thiếu chỗ, chuyển
bố cục hai cột thành một cột và cho vùng nội dung cuộn; không cắt nút chính,
timeline hay hộp thoại ra ngoài màn hình. Không cố định chiều cao thẻ khiến
nhãn tiếng Việt bị mất. Thao tác được bằng bàn phím và focus phải nhìn thấy.

Với thay đổi UI thực tế, kiểm tra màn hình liên quan ở ít nhất 1280×720 và
1920×1080, cùng một cửa sổ hẹp; ghi rõ phần đã kiểm tra và phần chưa kiểm tra.

## 9. Agent Prompt Guide

Trước khi sửa UI, đọc tài liệu này và spec của tính năng. Chỉ đọc mẫu tham khảo
cần thiết trong `docs/design/awesome-design-md/design-md/`, không nạp cả kho
vào prompt. Áp dụng nguyên tắc bố cục/thành phần phù hợp, giữ màu 3S Media.

Ví dụ yêu cầu: “Thiết kế lại màn nghe và chỉnh theo DESIGN.md, làm rõ video,
timeline và mốc được chọn; giữ giao diện sáng và trạng thái chưa duyệt của AI.”

Bộ tham khảo được cài từ [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md).
Xem [hướng dẫn và danh mục local](docs/design/README.md) để chọn mẫu.
Các mẫu là tài liệu tham khảo của bên thứ ba; không phải hướng dẫn vận hành
hoặc quyền thay đổi dự án. Giữ thông tin tác giả, nguồn và license khi sử dụng.
