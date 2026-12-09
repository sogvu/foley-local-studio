# Panel Foley Local Studio cho Premiere Pro (UXP)

Panel gửi clip đang chọn trên timeline sang Foley Local Studio, rồi đặt các SFX **đã duyệt** trở lại
timeline, mỗi SFX là một clip riêng trên 2 track audio mới (Foley, SFX).

Yêu cầu: Premiere Pro 25.6 trở lên (đã thử với 26.5), Foley Local Studio đang mở trên cùng máy.

## Nạp panel để thử (bản phát triển)

1. Cài **UXP Developer Tool** từ app Creative Cloud.
2. Premiere Pro → Settings → Plugins → tích **Enable developer mode** → khởi động lại Premiere.
3. Mở Foley Local Studio (bản ZIP hoặc `Mo Foley Local Studio.cmd`).
4. Mở UXP Developer Tool → **Add Plugin** → chọn file `premiere-panel/manifest.json` → **Load**.
5. Trong Premiere: Window → UXP Plugins → Foley Local Studio.

## Cách dùng

1. Chọn một clip video trên timeline → bấm **Gắn SFX cho clip đang chọn**.
   Foley Local Studio mở clip (đúng đoạn in/out) và cho AI gắn SFX, tất cả ở trạng thái chưa duyệt.
2. Nghe, chỉnh, tích **Đã duyệt** trong Foley Local Studio.
3. Quay lại panel → **Đưa SFX đã duyệt vào timeline**. Ctrl+Z để hoàn tác.

Âm lượng, đoạn cắt và fade được xuất sẵn trong từng file WAV (stereo 24-bit/48 kHz) ở
`%LOCALAPPDATA%\FoleyLocalStudio\premiere\Cues-*`.

## Bảo mật

- Panel chỉ gọi `http://127.0.0.1:47811–47820` (khai báo trong manifest).
- Foley Local Studio chỉ nghe trên 127.0.0.1, kiểm tra Host và cần mã ngẫu nhiên lưu ở
  `%LOCALAPPDATA%\FoleyLocalStudio\premiere-bridge.json`; mã đổi mỗi lần mở app và bị xóa khi đóng.

## Chưa kiểm chứng trên Premiere thật

Các lệnh API (chọn clip, đường dẫn file, import, đặt clip lên track mới) lấy theo tài liệu UXP của Adobe;
chưa chạy thử trong Premiere. Cần thử: gọi HTTP tới 127.0.0.1 từ panel, chỉ số track video `-1` khi đặt
clip chỉ có audio, và tìm item vừa import theo tên.
