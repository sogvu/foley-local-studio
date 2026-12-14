# Đóng góp cho Foley Local Studio

Cảm ơn bạn đã quan tâm. Dự án là bản mẫu hỗ trợ dựng âm cho Editor, nên mọi thay đổi cần giữ ba nguyên tắc: **ít âm, đúng hành động, quyền duyệt thuộc về Editor**.

## Trước khi bắt đầu

1. Đọc [AGENTS.md](../AGENTS.md) và [constitution](../.specify/memory/constitution.md).
2. Với thay đổi hành vi, đọc spec liên quan trong `specs/`. Thay đổi nhiều module nên đi qua spec, plan và tasks.
3. Khi sửa giao diện, đọc [DESIGN.md](../DESIGN.md).

## Chạy và kiểm thử

```bash
node scripts/setup.cjs            # chuẩn bị runtime và FFmpeg (Windows)
node --test test/*.test.cjs       # kiểm thử hành vi
node scripts/api-smoke.cjs        # AI/MCP giả lập + FFmpeg thật
```

- UI smoke phải dùng `FOLEY_UI_SMOKE=1` và `FOLEY_DATA_DIR` riêng. Không chạy smoke với thư mục dữ liệu thật.
- Không thêm kiểm thử chỉ để lặp lại một thay đổi giao diện nhỏ.

## Quy tắc khi đóng góp

- **Không commit** API key, token, video, file SFX, cache, kho đã lập chỉ mục hoặc dự án người dùng.
- Không ghi key đầy đủ vào log, spec, báo cáo hay gói phát hành.
- Thay đổi ảnh hưởng cache hoặc cách chọn âm phải tăng phiên bản tương ứng; không xóa cache người dùng.
- Báo cáo kết quả phải tách rõ: giả lập, API thật, kiểm tra kỹ thuật và nghe duyệt. Chạy được pipeline không đồng nghĩa âm đã tự nhiên.

## Pull request

Điền đủ [mẫu PR](./pull_request_template.md). Nếu một mục chưa thực hiện, ghi rõ "chưa thực hiện" thay vì bỏ trống.
