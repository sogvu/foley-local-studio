# Hướng dẫn dùng SFX cho video tổng hợp funny animals — phong cách "Tự nhiên"

> Từ 2026-12-15, phong cách mặc định là **Hoạt hình**: xem [sfx-style-cartoon.md](sfx-style-cartoon.md).
> Tài liệu này mô tả phong cách "Tự nhiên", vẫn chọn được trong ứng dụng.

> Nguồn: **một video tham khảo** do chủ dự án gửi: “These Big Dogs Are Basically Oversized Toddlers!”
> (kênh Funny Pet's Life, 11:15, xem ngày 2026-12-09). Chỉ có một video, nên đây là quan sát về **một
> phong cách**, chưa phải quy tắc chung. Video chỉ được tải về Temp để phân tích, không lưu trong repo.

## Cách phân tích

- Âm thanh: dò điểm âm nổi bật bằng spectral flux trên toàn bộ 675 giây, được 750 điểm (263 điểm tăng
  ≥12 dB so với nền 0,3 giây trước đó). Tách cảnh bằng FFmpeg (ngưỡng scene 0,32). Đọc thêm phụ đề tự động.
- Hình: với 35 điểm tiêu biểu (to nhất và cách nhau ≥6 giây), tôi cắt 6 khung hình từ −0,5 đến +0,75 giây
  kèm phổ âm 3 giây, rồi xem từng ảnh.
- Giới hạn:
  - Tôi không nghe trực tiếp. Phân loại dựa vào phổ âm: tiếng sủa/tiếng người có các vạch hài âm, tiếng
    whoosh là dải nhiễu rộng, tiếng trượt/boing là vạch âm đi lên/xuống, tiếng pop là vệt sáng ngắn.
  - “Âm gốc” hay “âm thêm” là phỏng đoán từ phổ và hình, chưa có nghe duyệt.

## Kết luận chính

1. **Âm gốc của clip là lớp chính.** Gần như mọi điểm âm nổi bật trong các clip là âm gốc:
   - chó sủa, rên, “hát”;
   - người nói, cười;
   - tiếng va chạm thật: chân lên kệ bếp, móng/vòng cổ, cửa.

   Trong 35 điểm đã xem, tôi không thấy SFX hoạt hình (boing, record scratch, meme) chèn lên hành động
   của con vật.
2. **SFX thiết kế chỉ nằm ở đoạn chuyển cảnh có logo kênh** (bumper, ví dụ 0:47–0:51):
   - whoosh đúng khung hình lúc gạt cảnh;
   - âm trượt đi lên theo chuyển động bóng bay;
   - nhạc hiệu ngắn;
   - tiếng pop/lấp lánh đúng lúc trái tim hiện ra.

   Mật độ khoảng 4 âm trong 5 giây, khớp đúng khung hình (lệch dưới khoảng 1 khung).
3. **Lời dẫn (giọng đọc) và nhạc nền nhẹ** được thêm ở đầu một số clip, ví dụ khoảng 3:36:
   - nhạc nền có các nốt ngân đều bắt đầu cùng clip;
   - giọng đọc nói 1–2 câu, kiểu “Folks, remember, the bigger the dog…”;
   - âm gốc vẫn nghe được bên dưới.
4. Tiếng cười trong phụ đề tự động (“[laughter]”, khoảng 16 lần) phần lớn trùng lúc người trong clip cười.
   Chưa thấy bằng chứng có chèn tiếng cười sitcom.

## Bảng ví dụ (một video tham khảo)

| Thời điểm | Hình | Âm | Gốc hay thêm (ước đoán) | Khớp thời gian / độ dài |
|---|---|---|---|---|
| 0:12.9 | Cận cảnh chó, tay người | tiếng sột soạt/click ngắn | gốc | ~0,05 s |
| 0:35.4 | Chó đen đi qua bàn tròn | tiếng động phòng, người nói | gốc | ~0,2 s |
| 0:39.6–0:43.0 | Chó nằm trên sofa | nhịp đều mỗi ~0,47 s | không rõ (thở hổn hển hoặc nhịp nhạc) | lặp |
| 0:47.0 | Gạt cảnh sang bumper vàng | whoosh | **thêm** | đúng khung gạt, ~0,4 s |
| 0:48.4 | Bóng bay bay lên | âm trượt đi lên | **thêm** | theo chuyển động, ~0,5 s |
| 0:49–0:51 | Băng rôn “Funny Pet's Life” | nhạc hiệu ngắn | **thêm** | ~2 s |
| 0:51.0 | Trái tim hiện ra | pop/lấp lánh | **thêm** | đúng khung xuất hiện, ~0,3 s |
| 0:54.5 | Chó mastiff sủa trên đường mòn | tiếng sủa | gốc | ~0,5 s |
| 1:37.2 | Chó trong phòng tắm | tiếng kêu có hài âm | gốc | ~1,5 s |
| 2:20.1 | Chó ở lan can hiên nhà | tiếng hú/kêu | gốc | ~0,2 s |
| 2:52.8 | Chó to ngồi lên lòng người | người cười nói | gốc | — |
| 3:04.4 | Hai chó rottweiler ở cửa | tiếng gầm gừ/rên | gốc | — |
| 3:34–3:46 | Đổi clip sang chó trên bãi cỏ | nhạc nền nhẹ + giọng đọc | **thêm** | bắt đầu cùng clip, giọng đọc ~5 s |
| 5:41.9 | Chó con trên sofa cạnh người | click ngắn (vòng cổ/móng) | gốc | ~0,08 s |
| 7:43.9 | Chó trên sofa “hát” | tiếng hú dài có hài âm | gốc | ~0,6 s |
| 9:01.1 | Chó trèo lên kệ bếp | tiếng thịch khi chạm kệ | gốc | ngắn, theo từng lần chạm |
| 9:45.9 | Chó Bernese ở cửa sủa | tiếng sủa | gốc | ~0,3 s |

## Quy tắc rút ra cho dạng video này

- **Không che âm gốc.** Nếu âm gốc đã có tiếng va chạm hoặc tiếng kêu ở đúng lúc đó, không thêm SFX.
  Chỉ thêm khi âm gốc bị mất, bị nhạc đè hoặc quá nhỏ so với hành động thấy rõ.
- **Foley va chạm thật (lớp A2) phải ít.** Chỉ dùng cho va chạm rõ trên hình: đáp xuống, va vào, cào, gõ.
  Không thêm vì chỉ thấy con vật đứng hay ngồi.
- **SFX thiết kế (lớp A3) thuộc về phần dựng, không thuộc về con vật.** Đó là chuyển cảnh, logo, chữ
  hiện lên. Đặt đúng khung hình của chuyển động đồ họa: whoosh khi gạt, pop khi xuất hiện, âm trượt theo
  vật bay. Dài 0,2–0,5 giây.
- **Không dùng âm hoạt hình cho hành động thật** (boing, trượt, meme), trừ khi người dựng chủ động muốn.
  Video tham khảo không dùng.
- **Nhạc nền và giọng đọc là các lớp riêng.** Nhạc nhỏ, bắt đầu cùng clip; giọng đọc 1–2 câu ở đầu clip.
  Ứng dụng hiện chưa làm hai lớp này.

## Áp dụng vào Foley Local Studio

1. **Đã làm (0.6.0-preview.3):** chỉ gắn mốc mà AI xem lại khung hình và xác nhận đúng; mỗi hành động một
   âm. Cách này hợp với quy tắc “ít và đúng hành động”.
2. **Nên làm tiếp: kiểm tra âm gốc trước khi gắn.** Nếu âm gốc tại mốc (±100 ms) đã có một điểm âm rõ, mốc
   chuyển thành “âm gốc đã có”, không chèn thêm. Ứng dụng đã có sẵn mã dò điểm âm (onset), nên làm được
   với chi phí thấp.
3. **Tách 2 loại trong danh mục SFX:**
   - Foley va chạm thật cho con vật/đồ vật (AI tự tìm, chưa duyệt);
   - SFX chuyển cảnh/đồ họa (whoosh, pop, sparkle). Loại này người dựng chọn theo mẫu, AI không gắn vào
     con vật.

   Lời nhắc (prompt) nhận diện chỉ hỏi va chạm vật lý nhìn thấy, như hiện nay.
4. **Không chèn tiếng kêu con vật** (sủa, meo…) khi âm gốc đã có tiếng đó. Đây là âm gốc quan trọng nhất
   của dạng video này.
