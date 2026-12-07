# Hướng dẫn sử dụng Foley Local Studio

**Dành cho bản 0.5.0 trên Windows.** Đi từ mở video đến nghe, chỉnh và xuất WAV cho Premiere.

[← Về README](../README.md) · [Tải bản portable](https://github.com/sogvu/foley-local-studio/releases/tag/v0.5.0)

> Bắt đầu với một đoạn ngắn để nghe kiểm tra cách Agent chọn âm. Khi phù hợp, bạn có thể xử lý toàn clip. AI hỗ trợ bản dựng đầu tiên; Editor duyệt bản cuối.

## Nội dung

1. [Cài app và chuẩn bị AI local](#cai-dat)
2. [Kết nối Epidemic hoặc thêm kho local](#nguon-sfx)
3. [Mở video và tự tìm SFX](#tu-dong)
4. [Nghe A/B và chỉnh mốc](#nghe-chinh)
5. [Gắn hoặc thay âm thủ công](#thu-cong)
6. [Lưu và mở lại dự án](#du-an)
7. [Xuất WAV và đưa vào Premiere](#xuat)
8. [Nâng cấp và giữ dữ liệu](#nang-cap)
9. [Xử lý các tình huống thường gặp](#xu-ly-loi)

<a id="cai-dat"></a>

## 1. Cài app và chuẩn bị AI local

### Mở portable

1. Tải file **Foley-Local-Studio-0.5.0-win-x64.zip** từ [Releases](https://github.com/sogvu/foley-local-studio/releases/tag/v0.5.0).
2. Giải nén toàn bộ.
3. Mở **Foley Local Studio.exe** trong thư mục vừa giải nén.

Không chỉ chép riêng file EXE: app cần runtime và các file đi kèm. Bản portable đã kèm FFmpeg/FFprobe, không cần cài Python hay Node.js để sử dụng.

Nếu bạn đang dùng bộ dự án đã có portable trong thư mục `dist/`, nút **Mo Foley Local Studio.cmd** ở gốc dự án cũng mở bản app. File này không thay thế việc tải hoặc build portable khi mới clone mã nguồn.

### Chuẩn bị model

Để Agent tự đọc video, cần **Ollama và model thị giác**. Nếu chưa có:

1. Cài [Ollama cho Windows](https://docs.ollama.com/windows).
2. Mở Ollama.
3. Chạy lệnh tải model trong terminal:

```powershell
ollama pull qwen3-vl:2b-instruct
```

4. Trong Foley, mở **AI local & Epidemic**.
5. Chọn hoặc nhập đúng `qwen3-vl:2b-instruct`, bấm **Kiểm tra model đã cài**, rồi **Lưu Agent & Epidemic**.

Model không nằm trong ZIP app. Với máy đã được chuẩn bị runtime/model riêng trước đó, app tiếp tục dùng lại cấu hình hiện có. Không cần tải thêm model embedding chỉ để chạy luồng Agent hiện hành.

Khi model chưa sẵn sàng, các thao tác dựng mốc thủ công, nghe file local và xuất âm vẫn có thể dùng.

<a id="nguon-sfx"></a>

## 2. Chọn nguồn SFX

Có ba lựa chọn tại màn **AI chọn SFX**:

| Lựa chọn | Khi nào dùng? |
| --- | --- |
| **Epidemic Sound** | Muốn Agent tìm trên kho Epidemic và tải file khi tài khoản có quyền. |
| **Kho local + Epidemic** | Ưu tiên kho đã lưu; tìm thêm trên Epidemic nếu chưa chọn được âm. |
| **Chỉ kho local** | Dùng file âm trên PC, không tìm/tải Epidemic. Phù hợp khi không có mạng. |

### Kết nối Epidemic

1. Mở tài khoản Epidemic của bạn và tạo **MCP Server API key** tại **Account → API keys**.
2. Trong app, mở **AI local & Epidemic**.
3. Nhập key vào ô **Epidemic API key**.
4. Bấm **Lưu Agent & Epidemic**.
5. Bấm **Kiểm tra kết nối MCP**.

Dùng key MCP cá nhân đúng sản phẩm, theo [hướng dẫn của Epidemic](https://developers.epidemicsound.com/docs/mcp/). Không dùng chung key cá nhân cho người khác.

Sau lưu, app xóa nội dung đầy đủ khỏi ô nhập và chỉ hiện trạng thái/phần đã che. Để trống ô khi lưu lần sau sẽ giữ key hiện có. Nút **Xóa key Epidemic** mới thực hiện việc xóa.

**Kết nối thành công chưa đồng nghĩa mọi file đều tải được.** Nút kiểm tra xác nhận MCP và công cụ; quyền tải, gói tài khoản hoặc hạn mức được kiểm tra khi lấy SFX.

### Thêm kho trên PC

1. Vào **AI chọn SFX**.
2. Mở **Quản lý kho SFX & nghe thử thủ công**.
3. Bấm **Thêm thư mục SFX**, hoặc mở phần nhập đường dẫn và bấm **Lưu thư mục này**.
4. Chờ lập chỉ mục lần đầu.

App nhớ kho qua các lần mở. Khi có file mới hoặc file được sửa, dùng **Cập nhật**; không cần thêm lại cùng thư mục.

Trong từng kết quả âm thanh, mở **Thêm thẻ tìm kiếm** và bấm **Lưu thẻ** nếu tên file chưa rõ. Mô tả cả hành động và chất liệu, chẳng hạn `dog footsteps grass` hoặc `wood door slam`. Chỉ đặt thẻ theo nội dung đã nghe, tránh gán vật liệu/chủ thể không có trong âm.

<a id="tu-dong"></a>

## 3. Mở video và để Agent tự tìm âm

### Chọn nguồn hình

1. Ở bước **Video**, bấm **Chọn video trên máy**.
2. Chờ app đọc thông số và tạo ảnh xem nhanh.
3. Kiểm tra hình và âm gốc trước khi dựng.

Nếu file không phát tốt, dùng **Tạo bản xem nhẹ**. File nguồn vẫn được giữ; khi xuất âm, app lấy từ nguồn ban đầu.

### Chạy Agent

![Màn AI chọn SFX](./images/agent-workflow.png)

*Ảnh từ phiên kiểm thử với media tổng hợp và kết nối giả lập, dùng để minh họa giao diện.*

1. Sang **AI chọn SFX**.
2. Chọn nguồn SFX.
3. Nhập **Từ giây / Đến giây**, hoặc bấm **Chọn toàn bộ clip**.
4. Mở **Giới hạn tìm / tải Epidemic** nếu muốn đổi ngân sách.
5. Bấm **Agent tự tìm & gắn SFX**.
6. Theo dõi tiến trình và đọc kết quả: hành động, âm đã gắn, mục bỏ qua, lượt tìm/tải và cache.

Giới hạn mặc định là **10 lượt tìm / 5 file tải mới mỗi lần chạy**. App không tự tăng các giới hạn này. File đã có và kết quả cache hợp lệ có thể được dùng lại.

Agent đọc ảnh lấy mẫu theo đoạn tối đa 12 giây, không xem chuyển động từng frame. Nó chọn từ hình và metadata, chưa nghe hiểu file SFX hoặc âm gốc.

Nếu chỉ hoàn tất một phần, các kết quả đã làm được giữ. Kiểm tra thông báo, điều chỉnh nguyên nhân rồi chủ động chạy lại với cache. Có thể bấm **Hủy tác vụ** để dừng lượt hiện tại.

**Không tìm được âm là kết quả hợp lệ.** Hãy kiểm tra hành động và ứng viên trước khi thử lại; không cần thêm hiệu ứng chỉ để có nhiều mốc.

<a id="nghe-chinh"></a>

## 4. Nghe A/B và chỉnh mốc

![Màn Nghe và chỉnh](./images/studio-editor.png)

### Nghe bản dựng

1. Sang **Nghe & chỉnh**.
2. Bấm **Phát bản dựng** để nghe video cùng âm gốc và các SFX đã gắn.
3. Tắt **Âm thêm** để so sánh với chỉ âm gốc.
4. Bật lại **Âm thêm** để nghe bản dựng.

Công tắc này chỉ ảnh hưởng nghe thử, không xóa mốc và không quyết định nội dung WAV xuất. Các mốc chưa duyệt cũng được nghe trong player, nên hãy duyệt sau khi đã kiểm tra.

### Chỉnh mốc đang chọn

Bấm một mốc trên timeline để mở **Mốc âm thanh**. Các trường chính:

| Trường | Ý nghĩa | Ví dụ thao tác |
| --- | --- | --- |
| **Vị trí (giây)** | Thời điểm SFX bắt đầu trên video. | Âm đến muộn thì giảm vị trí; đến sớm thì tăng. |
| **Âm lượng (dB)** | Gain của SFX. | Giảm nếu âm thêm lấn tiếng gốc. |
| **Cắt đầu SFX (giây)** | Điểm bắt đầu đọc trong file SFX. | Bỏ đoạn im lặng hoặc phần mở đầu không cần. |
| **Độ dài (giây)** | Độ dài phần SFX được dùng. | Giữ đúng đoạn cần cho một tiếp xúc. |
| **Foley / SFX** | Lớp WAV sẽ nhận mốc này. | Tiếp xúc tự nhiên thường đặt vào Foley. |

**Vị trí** và **Cắt đầu SFX** là hai việc khác nhau: một trường đổi chỗ phát trên video, trường còn lại đổi điểm đọc trong file âm.

Sửa gain/trim/thời lượng/thời điểm sẽ cập nhật bản nghe và đưa mốc về trạng thái cần duyệt. Bấm **Nghe SFX** để nghe riêng file; bấm nút **×** của mốc để bỏ âm không dùng.

### Làm âm bớt nhân tạo

- Kiểm tra âm gốc trước: khoảnh khắc đã rõ có thể không cần thêm lớp mới.
- Ghép đúng chủ thể và bề mặt: bước chân trên gỗ khác trên kim loại; tiếng người không mặc nhiên thay cho tiếng chân con vật.
- Căn tiếng tiếp xúc vào lúc hành động xảy ra, rồi nghe cùng hình thay vì chỉ nhìn con số.
- Giảm độ dài và âm lượng nếu SFX làm khoảnh khắc bị nhấn quá mạnh.
- Bỏ âm thừa. Một cử động hoặc một con vật xuất hiện không tự động cần hiệu ứng.

Khi hài lòng, đánh dấu **Đã duyệt** cho mốc. Điểm phù hợp do model tự chấm không thay thế bước này.

<a id="thu-cong"></a>

## 5. Thêm hoặc đổi âm thủ công

### Thêm một mốc

1. Tua video đến hành động cần dựng.
2. Bấm **Thêm mốc**.
3. Nhập mô tả âm cần tìm.
4. Chuyển sang tab **Đổi SFX**.
5. Nghe ứng viên bằng **Nghe thử**.
6. Bấm **Gắn vào mốc** cho file muốn dùng.
7. Chỉnh vị trí/trim/gain, nghe cùng video và duyệt.

Nếu không tìm thấy, thử mô tả cụ thể hơn hoặc bổ sung thẻ cho kho. Điểm từ khóa chỉ giúp sắp xếp kết quả, không phải xác suất đúng.

### Thay một âm Agent đã chọn

Chọn mốc → **Đổi SFX** → tìm và nghe file khác → **Gắn vào mốc**. Sau khi thay file, kiểm tra lại trim/thời lượng và duyệt lại.

Nút **AI gợi ý mốc** chỉ phân tích hình để tạo đề xuất hành động, chưa tự gắn file. Muốn có bản dựng tự động đầy đủ, dùng **Agent tự tìm & gắn SFX** ở bước 2.

<a id="du-an"></a>

## 6. Lưu và mở lại dự án

- **Lưu dự án** ở thanh trên để lưu file `.foley.json`.
- **Mở dự án** để tiếp tục từ file đã lưu.
- Lưu sau khi chỉnh các mốc trước khi đóng app hoặc mở video khác.

Dự án tham chiếu video và SFX, không sao chép toàn bộ media vào một gói. Giữ ổ đĩa/thư mục nguồn ở vị trí cũ. Nếu báo thiếu file, kiểm tra ổ đĩa đã kết nối chưa và file có bị di chuyển/đổi tên không.

Dữ liệu mặc định của ứng dụng nằm ở:

```text
%LOCALAPPDATA%\FoleyLocalStudio
```

File dự án bạn chọn lưu ở thư mục khác vẫn ở nguyên vị trí đó; mở lại bằng **Mở dự án**.

<a id="xuat"></a>

## 7. Xuất WAV và đưa vào Premiere

### Trong Foley

1. Nghe và duyệt tất cả mốc sẽ dùng; xóa các mốc chưa muốn giữ.
2. Sang **Xuất Premiere**.
3. Chọn **Giữ âm gốc trong track riêng** nếu cần.
4. Bấm **Chọn thư mục & xuất âm thanh**.
5. Chọn thư mục cha và chờ app tạo thư mục kết quả mới.
6. Bấm **Mở thư mục** để xem các file.

Nút xuất chưa sẵn sàng hoặc báo mốc chưa duyệt? Quay lại màn dựng, gắn file và duyệt từng mốc còn lại.

### Trong Premiere

1. Đưa video vào sequence.
2. Import `A1_Am-goc.wav`, `A2_Foley.wav`, `A3_SFX.wav` theo nhu cầu.
3. Đặt các WAV tại **cùng điểm bắt đầu của video**.
4. Nghe lại đồng bộ và mức âm trong sequence.

Các WAV có cùng thời lượng video, stereo, PCM 24-bit / 48 kHz. Nếu Premiere đã có âm gốc từ video, chỉ dùng một nguồn âm gốc để tránh nhân đôi. `Nghe-thu_Tong-hop.wav` là bản nghe kiểm tra; không cần đặt chồng lên ba lớp riêng.

WAV đã trộn các mốc theo lớp. Muốn sửa từng SFX, quay lại dự án trong Foley và xuất lại. XML đi kèm vẫn là thử nghiệm; workflow WAV là đầu ra chính.

<a id="nang-cap"></a>

## 8. Nâng cấp mà vẫn giữ dữ liệu

1. Lưu dự án và đóng app cũ.
2. Giải nén bản mới vào một thư mục riêng.
3. Giữ thư mục dữ liệu LocalAppData, video và kho âm ở vị trí cũ.
4. Mở EXE của bản mới và kiểm tra phiên bản ở thanh bên.
5. Dùng lại kho đã lưu, key và mở dự án như bình thường.

Key đã mã hóa gắn với môi trường Windows hiện có. Khi chuyển sang tài khoản hoặc máy khác, có thể cần nhập lại key và cài model; bản ZIP không chứa key/model của người dùng.

<a id="xu-ly-loi"></a>

## 9. Xử lý các tình huống thường gặp

| Hiện tượng | Kiểm tra theo thứ tự |
| --- | --- |
| **Nút Agent bị mờ** | Đã mở video chưa → model local đã được nhận chưa → nguồn Epidemic đã có key đã lưu hoặc nguồn local đã có kho chưa → khoảng đầu/cuối có hợp lệ không. |
| **Không nhận model** | Ollama có đang chạy không → model đã tải chưa → tên có đúng `qwen3-vl:2b-instruct` không → bấm Kiểm tra model đã cài. |
| **Kiểm tra MCP được nhưng không tải được** | Đọc thông báo gói tài khoản, quyền tải hoặc hạn mức. Kết nối và quyền tải là hai kiểm tra khác nhau. |
| **Đạt giới hạn tìm/tải** | Xem phần đã hoàn tất, rồi chủ động đổi giới hạn hoặc chọn đoạn nhỏ hơn cho lượt tiếp theo. App không tự vượt mức. |
| **Không có mốc nào** | Xem video có tiếp xúc rõ hay không, kiểm tra nguồn kho/thẻ và thử đoạn khác. Không ép thêm âm chỉ vì kết quả đang rỗng. |
| **Âm không khớp hoặc bị quá đà** | Kiểm tra chủ thể/bề mặt, đổi file, chỉnh thời điểm/trim/gain hoặc xóa mốc. Nghe A/B với âm gốc. |
| **Âm nghe thử chưa phát được** | Kiểm tra file/ổ đĩa nguồn và thông báo tại player. Đoạn nghe đầu tiên có thể cần chuẩn bị. |
| **Mở lại dự án báo thiếu file** | Kiểm tra video/SFX có bị chuyển vị trí hoặc ổ đĩa chưa kết nối. Dự án chỉ lưu tham chiếu media. |
| **Vẫn thấy phần Gemini/OpenAI cũ** | Kiểm tra đang mở đúng portable 0.5.0 và đã đóng cửa sổ bản cũ. |
| **Không xuất được** | Hoàn tất gắn SFX, duyệt các mốc còn lại và chọn thư mục đầu ra có quyền ghi. |

Nếu cần báo lỗi, mở [GitHub Issues](https://github.com/sogvu/foley-local-studio/issues), ghi phiên bản, thao tác gây lỗi, kết quả mong đợi và thông báo hiện ra. Không đăng key hoặc media riêng lên issue công khai.

---

[← Về README](../README.md) · [Bản phát hành 0.5.0](https://github.com/sogvu/foley-local-studio/releases/tag/v0.5.0)
