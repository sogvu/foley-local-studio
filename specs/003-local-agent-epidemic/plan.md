# Kế hoạch
1. Cài runtime và model thị giác nhỏ cho máy hiện tại, chỉ phục vụ loopback; không gói model vào ZIP portable.
2. Migration cấu hình sang Ollama local, xóa Gemini; giữ credentials khác không được yêu cầu xóa nhưng không đưa vào UI/luồng mới.
3. Connector Epidemic MCP cá nhân theo tài liệu chính thức (key tài khoản xác thực được MCP; Developer REST trả 401), metadata/search/download có giới hạn, không gửi key đến CDN; lưu provenance và cache tải.
4. Agent local tạo nhu cầu âm cụ thể, tìm/rank bằng model local, ưu tiên tự nhiên và bỏ qua khi không chắc; kiểm tra khoảng im lặng để căn onset.
5. UI chỉ AI local và Epidemic, kiểm tra model/key, giới hạn và xác nhận quyền tải theo tài khoản.
6. Kiểm thử mock có ý nghĩa, kiểm tra tài khoản thật giới hạn một tìm và tối đa một tải nếu được phép; đóng gói 0.4.0.
