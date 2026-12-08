## Mục đích

<!-- Thay đổi này giải quyết việc gì? Liên kết spec hoặc issue nếu có. -->

## Thay đổi chính

-

## Phạm vi ảnh hưởng

- [ ] Hành vi chọn âm, cache hoặc hợp đồng sự kiện (cần bump phiên bản liên quan)
- [ ] Kho SFX, dự án hoặc dữ liệu người dùng (đã giữ nguyên, không đổi định dạng ngầm)
- [ ] Giao diện (đã đọc `DESIGN.md`)
- [ ] Xuất WAV / XML
- [ ] Không ảnh hưởng các mục trên

## Kiểm chứng

<!-- Ghi rõ từng loại, không gộp chung. -->

- [ ] `node --test test/*.test.cjs` — kết quả: ___ đạt / ___ tổng
- [ ] `node scripts/api-smoke.cjs` (AI và MCP giả lập, FFmpeg thật) — nếu đụng tới luồng Agent
- [ ] UI smoke với `FOLEY_UI_SMOKE=1` và `FOLEY_DATA_DIR` riêng — nếu đụng tới giao diện
- [ ] Kiểm tra với API, model hoặc Epidemic thật — ghi rõ phạm vi đã dùng
- [ ] Nghe duyệt chất lượng âm thanh — ghi rõ clip đã dùng hoặc "chưa thực hiện"
- [ ] Kiểm tra trong Premiere thật — ghi rõ hoặc "chưa thực hiện"

## Bảo mật và dữ liệu

- [ ] Không có API key, token, video, file SFX riêng hoặc cache trong diff
- [ ] Không ghi key vào log, spec hoặc báo cáo

## Ghi chú cho người review

<!-- Rủi ro đã biết, giới hạn chưa giải quyết, hoặc điều cần nghe/kiểm tra thủ công. -->
