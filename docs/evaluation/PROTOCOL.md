# Đánh giá AI chọn hành động và SFX

Tài liệu này mô tả cách đo chất lượng khâu AI đọc hình và đề xuất mốc âm. Mục tiêu là biết hệ thống **có tìm đúng tiếp xúc, có bỏ qua cảnh không cần âm, và đặt mốc đúng thời điểm hay không**. Đánh giá này **không** đo chất lượng âm thanh. Âm được nghe riêng theo mục "Nghe duyệt".

## 1. Phạm vi và nguyên tắc

- Chỉ dùng clip mà Editor đã cho phép trong phiên làm việc. Không tự mở, upload hay gửi media của người dùng.
- Manifest và media **không** nằm trong repository. Báo cáo chỉ ghi mã clip, không ghi đường dẫn.
- Chạy trên máy có Ollama và model đang dùng thật. Kết quả trên máy khác không được gộp chung.
- Đây là bộ đo tự động và ghi nhận. Không dùng để thay đổi ngưỡng confidence hay ép model tăng số mốc.

## 2. Bộ clip

Ít nhất gồm ba nhóm, mỗi nhóm nên có 10 clip trở lên trước khi đưa ra kết luận:

| Nhóm | Nội dung | Kỳ vọng |
| --- | --- | --- |
| `contact` | Có tiếp xúc vật lý rõ: bước chân, đóng cửa, va chạm, nước bắn | Tìm được mốc đúng thời điểm |
| `silent` | Không cần âm: con vật đứng yên hoặc nhìn quanh, cử chỉ thường, vật thể không chạm | Không đặt mốc nào |
| `mixed` | Vừa có tiếp xúc vừa có vùng không cần âm | Cả hai kỳ vọng |

Ưu tiên các cảnh gây nhầm lẫn: con vật xuất hiện nhưng không kêu, tay chạm nhẹ, ánh sáng yếu, camera rung.

## 3. Gắn nhãn

- Mỗi clip có **nhãn đầy đủ**: liệt kê mọi tiếp xúc cần âm trong clip. Dự đoán không khớp nhãn nào sẽ tính là dương tính giả.
- `events`: cửa sổ thời gian `start`–`end` của tiếp xúc. Cửa sổ nên bao trọn hành động, không cần chính xác từng mili giây.
- `negatives`: vùng mà AI **không được** đặt mốc, ví dụ cảnh con vật đứng yên.
- Người thứ hai kiểm tra ngẫu nhiên khoảng 20% số clip. Nếu hai người bất đồng, ghi chú trong `note` và không dùng clip đó cho ngưỡng.

Mẫu manifest: [manifest.example.json](./manifest.example.json). Đường dẫn thật viết trong file riêng ngoài repository.

## 4. Chạy đánh giá

```bash
node scripts/eval-agent.cjs <đường-dẫn-manifest> --out <thư-mục-báo-cáo>
```

- Mặc định dùng `qwen3-vl:2b-instruct` và dung sai 0,5 giây quanh cửa sổ nhãn. Ghi rõ model và dung sai trong báo cáo nếu đổi.
- Mỗi clip chạy trong thư mục dữ liệu riêng. Không dùng `--reuse-cache` khi so sánh hai phiên bản.
- Ghi lại commit của mã nguồn, tên model và `PROMPT_VERSION` cùng báo cáo.
- Chạy hai lần trên cùng bộ clip để xem độ ổn định của model.

Mã thoát: `2` nếu Ollama chưa chạy, `3` nếu model chưa được tải, `1` nếu manifest sai hoặc có clip lỗi.

## 5. Chỉ số

Tính tự động trong `src/eval.cjs`:

| Chỉ số | Ý nghĩa |
| --- | --- |
| Recall | Tỷ lệ mốc có nhãn được tìm thấy trong dung sai |
| Precision | Tỷ lệ dự đoán khớp nhãn trong tổng số dự đoán |
| Lệch thời điểm (median, p90) | Khoảng cách từ mốc dự đoán đến cửa sổ nhãn |
| Dương tính giả trên clip im lặng | Số mốc trên một phút ở nhóm `silent` |
| Vi phạm vùng cấm | Dự đoán rơi vào `negatives` |

Ngưỡng đề xuất để thảo luận, **chưa được thống nhất**: recall ≥ 0,8; precision ≥ 0,7; lệch thời điểm median ≤ 0,25 giây; dương tính giả nhóm im lặng ≤ 0,5 mốc/phút. Các ngưỡng này nằm trong `PROPOSED_TARGETS`. Báo cáo ghi rõ đây là ngưỡng đề xuất, không phải tiêu chí đã duyệt.

## 6. Nghe duyệt

Tự động không đo được việc âm có hợp hành động hay không. Sau khi chạy, mở `listening-sheet.csv`:

1. Chọn ngẫu nhiên 20 mốc, ưu tiên mốc khớp nhãn và mốc dương tính giả.
2. Người nghe không biết mốc là khớp hay không, và không biết điểm confidence.
3. Chấm `rating_sfx_fit_1_5` (âm có khớp hành động không) và `rating_timing_1_5` (có đúng lúc không).
4. Ghi các trường hợp "không nên có âm" vào `notes`.

Điểm nghe duyệt là căn cứ quyết định chính. Chỉ số tự động chỉ dùng để theo dõi.

## 7. Dữ liệu và quyền riêng tư

- `test-output/eval/clips/<id>/data` chứa khung hình trích từ video. Xóa thư mục này khi clip là dữ liệu nhạy cảm.
- Không đưa manifest, clip, khung hình hoặc key vào repository, issue, PR hay báo cáo công khai.
- Báo cáo `summary.json` không chứa đường dẫn media; kiểm tra lại trước khi chia sẻ.

## 8. Báo cáo

Tách rõ từng loại kết quả:

- Đo tự động (recall, precision, thời điểm) trên bao nhiêu clip và model nào.
- Nghe duyệt: ai nghe, bao nhiêu mốc, điểm trung bình.
- Chưa kiểm chứng: Premiere thật, clip ngoài bộ đã chọn, các model khác.
