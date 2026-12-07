# Công việc

- [x] Xác nhận không sửa đồng thời, đọc nguồn hiện tại và baseline 35/35.
- [x] Đồng bộ hợp đồng sự kiện trực tiếp/cache và vô hiệu hóa cache cũ theo version.
- [x] Rà cache chọn SFX và mâu thuẫn metadata theo hành động/vật liệu/chủ thể.
- [x] Kiểm thử có kiểm soát và mock smoke phù hợp; giữ kỳ vọng 31 mốc full clip.
- [x] Ghi rõ kết quả mới, giới hạn và trạng thái nguồn/portable trong handoff.

Kết quả: 49/49 test; mock agent FFmpeg 3/3 đoạn và 31/31 mốc clip dài. Không gọi API/model thật, không nghe duyệt/Premiere, không đổi version/portable. P1 trên video thực tế còn chờ phép dùng clip và nghe A/B.
