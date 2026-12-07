# Spec Kit cho Foley Local Studio

Spec Kit được khởi tạo ở thư mục gốc, áp dụng cho toàn bộ mã nguồn dự án.

## Cài đặt

- Specify CLI: **1.4.8**, cài từ `github/spec-kit`, tag `v1.4.8`.
- Commit nguồn: `4ffb98d96e958f51492544e31a6edeee2f029cfd`.
- Python của CLI: **3.12.10**; môi trường công cụ do uv quản lý.
- Tích hợp: **Codex**; script: **PowerShell**.
- Nguyên tắc dự án: `.specify/memory/constitution.md`, phiên bản **1.0.0**.
- Không cần cài Spec Kit trên máy chỉ dùng bản portable của ứng dụng.

## Sử dụng trong Codex

Mở chat Codex trong đúng workspace này. Nếu danh sách skill chưa cập nhật,
mở một chat mới trong cùng dự án rồi dùng một skill mỗi lần:

```text
$speckit-specify Mô tả một tính năng cụ thể cần xây dựng
$speckit-plan Thiết kế phù hợp Electron, FFmpeg và mã nguồn hiện có
$speckit-tasks
$speckit-analyze
$speckit-implement
$speckit-converge
```

Các skill khác đã cài: `$speckit-constitution`, `$speckit-clarify`,
`$speckit-checklist`. Đây là lệnh trong chat, không phải lệnh PowerShell.

## Kiểm tra bằng terminal

Chạy từ thư mục gốc:

```powershell
specify version
specify integration status
specify check
specify artifact list
```

Nếu terminal cũ chưa thấy `specify`, mở terminal mới hoặc dùng
`& "$env:USERPROFILE\.local\bin\specify.exe" version`.

Nếu dùng preset có ghép template và Python không nằm trong PATH, có thể chọn
Python đã có PyYAML trong môi trường của CLI cho phiên terminal hiện tại:

```powershell
$env:SPECKIT_PYTHON_EXECUTABLE = Join-Path $env:USERPROFILE '.local\share\spec-kit\tools\specify-cli\Scripts\python.exe'
```

## Bảo trì

Các skill, script và template chính thức được giữ nguyên. Quy tắc riêng của
dự án nằm trong constitution và `AGENTS.md`. Chưa tạo spec hồi tố cho toàn bộ
ứng dụng hoặc tự chạy implementation. Workflow `speckit` đã cài, chưa thực thi.

Lần cài này dùng `UV_TOOL_DIR` tại
`%USERPROFILE%\.local\share\spec-kit\tools` và executable trong
`%USERPROFILE%\.local\bin`. Khi nâng cấp qua uv, đặt lại `UV_TOOL_DIR` này và
`UV_TOOL_BIN_DIR=%USERPROFILE%\.local\bin`; dùng thư mục cache có quyền ghi
thay cho cache uv mặc định nếu Windows chặn truy cập.

Nguồn hướng dẫn chính thức:
[Installation](https://github.github.io/spec-kit/installation.html),
[Codex integration](https://github.github.io/spec-kit/integrations/codex.html).
