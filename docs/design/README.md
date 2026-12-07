# Bộ tham khảo thiết kế cho Foley Local Studio

Đã cài bộ [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md)
vào dự án ngày **2026-12-07**, tại commit
`7bbe41f49bf73c902d5825b4374976c3be3f3f62`.

## Cách dùng trong dự án

1. Đọc [DESIGN.md của ứng dụng](../../DESIGN.md) để giữ giao diện sáng,
   màu 3S Media, tiếng Việt và bố cục theo từng bước.
2. Mở [danh mục local](CATALOG.md), chọn một hoặc hai tài liệu phù hợp với
   màn hình đang làm; không nạp toàn bộ thư viện vào prompt.
3. Yêu cầu agent áp dụng cách tổ chức, khoảng cách hoặc trạng thái thành phần
   phù hợp, đồng thời tuân thủ spec, constitution và DESIGN.md của dự án.
4. Khi có thay đổi UI thực tế, kiểm tra màn hình liên quan và ghi nhận kết quả.

Ví dụ: “Dùng DESIGN.md của dự án để làm gọn màn chọn SFX, tham khảo cách phân
cấp bề mặt từ mẫu Loom; giữ màu 3S Media và không thay đổi hành vi chọn âm.”

## Nội dung đã cài

- **134 tài liệu DESIGN.md** cùng các file đi kèm trong thư mục
  [awesome-design-md/design-md](awesome-design-md/design-md/).
- Bản nguyên gốc [README](awesome-design-md/README.md),
  [LICENSE](awesome-design-md/LICENSE) và
  [CONTRIBUTING](awesome-design-md/CONTRIBUTING.md).
- [installation.json](installation.json) ghi nguồn, commit, kích thước và
  SHA-256 cho **220 file** nguồn. Nội dung nguồn được giữ nguyên.
- Các file cài đặt tổng cộng khoảng **4,2 MB**. Không có thư mục Git lồng nhau,
  script chạy tự động hoặc dependency runtime được thêm.

Đây là snapshot dùng offline. Không tự tải lại khi mở ứng dụng.
Bộ tài liệu nằm ngoài `vendor/` để không bị script đóng gói hiện tại chép vào
bản portable. Việc cài tài liệu chưa thay đổi giao diện hay tính năng âm thanh.

## Mẫu tham khảo gợi ý

- [Loom](awesome-design-md/design-md/loom/DESIGN.md): tham khảo phân cấp bề mặt
  và cách dành không gian cho nội dung video; giữ màu và font của dự án.
- [Apple](awesome-design-md/design-md/apple/DESIGN.md): tham khảo khoảng trống
  và phân cấp nội dung, không áp dụng bố cục quảng cáo hay font riêng vào app.
- Các mẫu khác có trong danh mục; chọn theo nhiệm vụ cụ thể, không trộn nhiều
  hệ thiết kế hoặc tự biến giao diện sáng thành giao diện tối.

## Nguồn, ghi nhận và cập nhật

Giữ nguyên LICENSE ở gốc upstream và các dòng tác giả, nguồn, license riêng
trong từng tài liệu. Một số tài liệu có phần ghi nhận/license riêng; không suy
ra mọi tài sản thương hiệu hoặc font đều được cấp theo LICENSE ở gốc kho.

Khi người dùng yêu cầu cập nhật, tải bản mới vào thư mục tạm, ghi nhận commit,
so sánh thay đổi và bảo toàn các ghi nhận của nguồn. Không ghi đè
`DESIGN.md` riêng của ứng dụng bằng mẫu của thương hiệu khác.
