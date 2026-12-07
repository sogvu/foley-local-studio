<div align="center">
  <img src="./docs/assets/readme-hero.svg" alt="Foley Local Studio — AI hỗ trợ dựng âm, Editor giữ quyền quyết định" width="100%" />

  <br />

  <p><strong>AI tìm âm phù hợp. Bạn nghe, chỉnh và giữ nhịp cho video.</strong></p>
  <p>Một không gian dựng Foley/SFX trên Windows, với AI local, thư viện riêng và Epidemic Sound.</p>

  <p>
    <a href="https://github.com/sogvu/foley-local-studio/releases/latest"><img src="https://img.shields.io/github/v/release/sogvu/foley-local-studio?style=flat-square&amp;color=137A85&amp;label=release" alt="Bản phát hành mới nhất" /></a>
    <img src="https://img.shields.io/badge/platform-Windows_x64-20383E?style=flat-square" alt="Windows x64" />
    <img src="https://img.shields.io/badge/AI-Ollama_local-137A85?style=flat-square" alt="AI chạy local qua Ollama" />
    <img src="https://img.shields.io/badge/output-WAV_24bit_%2F_48kHz-60BB46?style=flat-square" alt="WAV 24-bit / 48 kHz" />
    <img src="https://img.shields.io/badge/status-prototype-F99D24?style=flat-square" alt="Bản mẫu đang phát triển" />
  </p>

  <p>
    <a href="https://github.com/sogvu/foley-local-studio/releases/download/v0.5.0/Foley-Local-Studio-0.5.0-win-x64.zip"><strong>↓ Tải cho Windows</strong></a>
    &nbsp; · &nbsp;
    <a href="./docs/USER_GUIDE.vi.md">Hướng dẫn sử dụng</a>
    &nbsp; · &nbsp;
    <a href="#bat-dau">Bắt đầu nhanh</a>
    &nbsp; · &nbsp;
    <a href="#giao-dien">Xem giao diện</a>
    &nbsp; · &nbsp;
    <a href="https://github.com/sogvu/foley-local-studio/issues">Báo lỗi / góp ý</a>
  </p>
</div>

---

**Foley Local Studio** giúp Editor tạo bản dựng âm đầu tiên cho video: đọc hình trên máy, tìm SFX trong kho local hoặc Epidemic, đặt mốc rồi phát trộn để nghe và chỉnh ngay trong ứng dụng.

Dự án hướng tới video ngắn, funny animals và clip tổng hợp, nơi một tiếng bước chân, va chạm hay nước bắn đúng chỗ có thể làm khoảnh khắc rõ hơn. Ưu tiên là **ít âm, đúng hành động và giữ cảm giác tự nhiên**.

> **Editor duyệt bản cuối.** Đây là bản mẫu hỗ trợ dựng âm. AI có thể bỏ sót hoặc nhận nhầm; mọi mốc tự gắn đều cần nghe duyệt trước khi xuất.

<p align="center">
  <a href="#tinh-nang">Tính năng</a> ·
  <a href="#bat-dau">Cài đặt</a> ·
  <a href="#quy-trinh">Quy trình</a> ·
  <a href="#premiere">Xuất Premiere</a> ·
  <a href="#du-lieu">Dữ liệu & key</a> ·
  <a href="#phat-trien">Phát triển</a> ·
  <a href="#lo-trinh">Lộ trình</a>
</p>

<a id="tinh-nang"></a>

## Một luồng dựng âm, từ video đến WAV

| Bạn cần làm gì? | Foley Local Studio hỗ trợ |
| --- | --- |
| **Hiểu khoảnh khắc trong video** | Model thị giác local đề xuất hành động có khả năng cần Foley, kèm thời điểm và lý do. |
| **Tìm âm trong kho lớn** | Tìm theo tên file, tên mô tả, thẻ và nhóm từ Việt/Anh; lọc mâu thuẫn metadata về hành động, chủ thể, vật liệu. |
| **Dùng kho Epidemic** | Tìm SFX bằng mô tả, chọn ứng viên, tải WAV khi tài khoản có quyền và lưu để dùng lại. |
| **Nghe âm cùng hình** | Phát video trộn với Foley/SFX; bật/tắt **Âm thêm** để so sánh với âm gốc. |
| **Chỉnh đúng mốc** | Tua timeline, đổi thời điểm, gain, trim và thời lượng; bản nghe cập nhật theo thay đổi. |
| **Đưa bản âm sang Premiere** | Xuất các lớp WAV cùng điểm đầu và thời lượng video, stereo, PCM 24-bit / 48 kHz. |

Kho thêm một lần được ghi nhớ qua các lần mở app. Chạy lại có cache; các mốc đã chỉnh hoặc đã duyệt được giữ theo cơ chế ghép mốc hiện có.

<a id="giao-dien"></a>

## Không gian làm việc

**Video và timeline ở trung tâm.** Các bước được chia riêng để dễ tập trung: chọn nguồn, để AI tìm âm, nghe chỉnh, rồi xuất.

![Màn Nghe và chỉnh của Foley Local Studio 0.5.0](./docs/images/studio-editor.png)

<p align="center"><sub>Ảnh giao diện 0.5.0 từ phiên kiểm thử với video và âm tổng hợp; không phải minh chứng chất lượng trên video sản xuất.</sub></p>

<details>
<summary><strong>Xem màn Agent tự tìm và gắn SFX</strong></summary>

<br />

![Màn AI chọn SFX với nguồn Epidemic Sound](./docs/images/agent-workflow.png)

Chọn toàn clip hoặc một khoảng, đặt giới hạn tìm/tải, rồi chạy Agent. Có thể chuyển sang kho local hoặc kết hợp hai nguồn.

</details>

<a id="bat-dau"></a>

## Bắt đầu trong vài bước

**[Mở hướng dẫn sử dụng có ảnh →](./docs/USER_GUIDE.vi.md)** — cài đặt, chạy Agent, chỉnh mốc, lưu dự án, xuất Premiere và xử lý lỗi.

### 1. Mở bản portable

1. Tải **[Foley Local Studio 0.5.0 cho Windows x64](https://github.com/sogvu/foley-local-studio/releases/download/v0.5.0/Foley-Local-Studio-0.5.0-win-x64.zip)**.
2. Giải nén toàn bộ thư mục.
3. Chạy **Foley Local Studio.exe** và giữ các file đi kèm cùng vị trí.

Portable đã có Electron, FFmpeg và FFprobe. Bạn không cần Node.js hoặc Python để mở bản này.

[Bản phát hành](https://github.com/sogvu/foley-local-studio/releases/latest) · [Checksum SHA-256](https://github.com/sogvu/foley-local-studio/releases/download/v0.5.0/Foley-Local-Studio-0.5.0-win-x64.sha256) · [Ghi chú 0.5.0](./docs/releases/0.5.0.md)

### 2. Chuẩn bị AI local

Để tự động đọc video và chọn âm, cài **[Ollama cho Windows](https://docs.ollama.com/windows)**, mở Ollama và tải model mặc định:

```powershell
ollama pull qwen3-vl:2b-instruct
```

Trong app, mở **AI local & Epidemic → Kiểm tra model đã cài**.

- Model mặc định: **[qwen3-vl:2b-instruct](https://ollama.com/library/qwen3-vl:2b-instruct)**.
- Ollama được truy cập qua `127.0.0.1:11434`.
- Model được tải riêng, không nằm trong ZIP portable.
- Khi AI chưa sẵn sàng, bạn vẫn có thể dựng mốc thủ công, nghe và xuất từ file local.

Cấu hình dùng khi phát triển: **i5-12400F · RAM 16 GB · GTX 1650 4 GB**. Đây là cấu hình tham chiếu, chưa phải benchmark cho mọi độ dài video hoặc model.

<details>
<summary>Đã có bản cũ trên máy?</summary>

Giữ cùng tài khoản Windows và thư mục dữ liệu hiện có. Thay bản portable không yêu cầu thêm lại kho SFX hoặc nhập lại key đã lưu. Các dự án tham chiếu file nguồn, vì vậy hãy giữ video và SFX ở vị trí cũ.

Nếu đang dùng bộ dự án có sẵn portable trong `dist/`, có thể mở bằng **Mo Foley Local Studio.cmd** ở gốc dự án. Bản clone từ GitHub không kèm `dist/`; hãy tải Release hoặc chạy từ mã nguồn.

Với runtime local đã được chuẩn bị riêng trong thư mục dữ liệu của app, ứng dụng có thể tự khởi động runtime đó khi cần.

</details>

### 3. Chọn nguồn SFX

| Nguồn | Thiết lập một lần |
| --- | --- |
| **Kho local** | Thêm thư mục SFX trên PC. App lưu chỉ mục; bấm **Cập nhật** khi thêm hoặc sửa file. |
| **Epidemic Sound** | Nhập key MCP cá nhân trong **AI local & Epidemic**, bấm **Lưu**, rồi **Kiểm tra kết nối MCP**. |
| **Kết hợp** | Dùng kho đã lưu trước; tìm thêm trên Epidemic khi chưa chọn được âm phù hợp. |

Key MCP cá nhân lấy tại **Epidemic Account → API keys**. Mỗi người sử dụng tài khoản và key của mình. Xem [hướng dẫn MCP chính thức của Epidemic](https://developers.epidemicsound.com/docs/mcp/).

Nút kiểm tra kết nối xác thực MCP và công cụ; quyền tải được kiểm tra lúc lấy file. Quyền sử dụng âm phụ thuộc tài khoản và từng nguồn SFX.

<a id="quy-trinh"></a>

## Từ video đến bản âm có thể nghe duyệt

**① Mở video**  
Chọn video trên máy và xem trước. Nếu codec khó phát, tạo bản xem nhẹ; khi xuất app vẫn dùng nguồn ban đầu.

**② Để Agent tìm âm**  
Chọn toàn clip hoặc điểm đầu/cuối, nguồn SFX và giới hạn tìm/tải. Mặc định mỗi lượt tối đa **10 lần tìm Epidemic / 5 file tải mới**.

**③ Tạo bản dựng đầu tiên**  
AI đọc các ảnh lấy mẫu theo đoạn tối đa 12 giây, đề xuất hành động và chọn ứng viên từ metadata. App đặt mốc, cắt đoạn và dò im lặng đầu SFX để hỗ trợ căn onset. Không đủ phù hợp thì bỏ qua.

**④ Nghe cùng hình**  
Bấm **Phát bản dựng**. Tắt **Âm thêm** để nghe riêng âm gốc, bật lại để đối chiếu. Các mốc chưa duyệt cũng có thể nghe trong player.

**⑤ Chỉnh và duyệt**  
Sửa gain, điểm vào, độ dài hoặc thời điểm. Chỉ duyệt những mốc bạn muốn giữ; xóa phần không dùng.

**⑥ Xuất WAV**  
Đưa các lớp âm vào Premiere tại cùng điểm đầu video.

**Muốn thử nhanh trước?** Bấm **Mở demo 6 giây**. Demo được tạo bằng media tổng hợp để thử player, timeline và export, không dùng API hoặc tải footage ngoài.

<a id="premiere"></a>

## Đầu ra dành cho Premiere

| File | Dùng để làm gì? |
| --- | --- |
| `A1_Am-goc.wav` | Lớp âm gốc theo lựa chọn giữ âm gốc khi xuất. |
| `A2_Foley.wav` | Lớp Foley đã trộn từ các mốc được duyệt. |
| `A3_SFX.wav` | Lớp hiệu ứng đã trộn từ các mốc được duyệt. |
| `Nghe-thu_Tong-hop.wav` | Nghe kiểm tra toàn bộ bản trộn. |
| `Danh-sach-SFX.csv` · `project.foley.json` | Danh sách mốc và dữ liệu để tiếp tục chỉnh trong ứng dụng. |
| `Premiere_Thu-nghiem.xml` | XML thử nghiệm; chưa xác nhận tương thích trong Premiere thật. |

Các WAV chính đều là **stereo · PCM 24-bit · 48 kHz**, cùng thời lượng và điểm bắt đầu với video.

Các lớp WAV là bản đã trộn. Muốn đổi từng SFX, mở lại dự án trong app và xuất lại. Nếu timeline Premiere đã có âm gốc, chỉ dùng một bản âm gốc để tránh chồng âm; bản nghe tổng hợp cũng không cần đặt chồng lên các lớp riêng.

<a id="du-lieu"></a>

## Video ở máy bạn. Key được mã hóa.

- **Hình và âm:** khung hình được gửi tới Ollama trên máy; luồng AI hiện tại không dùng Gemini hoặc OpenAI.
- **Epidemic:** nhận mô tả âm để tìm SFX. Key chỉ được xử lý ở main process, không gửi tới model local hoặc CDN tải file.
- **Key đã lưu:** mã hóa bằng cơ chế Windows; giao diện chỉ nhận trạng thái và phần đã che.
- **Kho âm:** mở app nạp chỉ mục đã lưu, không quét lại toàn bộ. File Epidemic đã tải được giữ để dùng lại.
- **Nguồn:** video/SFX nguồn được giữ; mỗi lượt kết xuất tạo một thư mục đầu ra mới.

Dữ liệu mặc định:

```text
%LOCALAPPDATA%\FoleyLocalStudio
```

Kho, key, cache và dự án của người dùng không nằm trong repository hoặc ZIP phát hành. Dự án lưu tham chiếu media, không tự đóng gói toàn bộ video/SFX.

<details>
<summary><strong>Luồng xử lý bên trong</strong></summary>

```mermaid
flowchart TB
    V["Video trên máy"] --> A["Nhận diện hành động · Ollama local"]
    A --> C["Lọc và chọn từ metadata"]
    L["Kho SFX local đã lưu"] --> C
    A -->|"Mô tả âm cần tìm"| E["Tìm kiếm Epidemic"]
    E --> C
    C --> F["Dùng file local / tải WAV được phép"]
    F --> T["Timeline · nghe · chỉnh · duyệt"]
    T --> W["Các lớp WAV cho Premiere"]
```

</details>

## Điểm mới ở 0.5.0

- Kết quả trực tiếp và cache cùng tuân theo hợp đồng tiếp xúc vật lý.
- Cache cũ được xét lại theo phiên bản mới, kể cả kết quả rỗng; không xóa toàn bộ cache người dùng.
- Giảm ứng viên mâu thuẫn vật liệu, chủ thể hoặc nhóm hành động.
- Tìm được bằng tên mô tả catalog khi tên file tải về là ID.
- Nhận thêm dạng động từ như **slamming / creaking**, giữ các nhóm từ tìm kho đã mở rộng.
- Giữ dữ liệu kho, key và dự án khi thay bản portable.

[Chi tiết phát hành →](./docs/releases/0.5.0.md)

## Đã kiểm chứng đến đâu?

Kết quả của bản phát hành **0.5.0 · 07/12/2026**:

| Kiểm tra | Kết quả / phạm vi |
| --- | --- |
| Unit và integration | **49/49 đạt**. |
| Player, A/B, tua, gain/trim, dự án và export | UI smoke portable đạt, dùng dữ liệu và API giả lập riêng. |
| Chuẩn WAV, thời điểm, batch và bảo toàn nguồn | FFmpeg smoke đạt với media tổng hợp. |
| Luồng Agent | 3 đoạn / 3 mốc; chạy lại không phát sinh lượt model/tìm/tải mới, với AI/MCP giả lập. |
| Độ tự nhiên trên video sản xuất | **Còn cần nghe duyệt thực tế**. |
| Nhập XML vào Premiere thật | **Chưa xác nhận**. |

[Thông tin kiểm chứng của bản phát hành](./docs/releases/0.5.0-verification.json)

Model hiện đọc **4 ảnh lấy mẫu cho mỗi đoạn**, chưa phân tích chuyển động từng frame hoặc nghe hiểu nội dung SFX. Nó có thể bỏ sót tiếp xúc nhanh, nhầm vật thể và chọn chưa đúng thời điểm. Metadata và điểm confidence không chứng minh file âm đã phù hợp. Ứng dụng cũng chưa phục hồi được âm gốc đã mất hay tự kết luận âm gốc hiện có đã đủ tốt.

<a id="phat-trien"></a>

## Chạy từ mã nguồn

Cần Git và Node.js trên Windows. Script setup tải và kiểm tra checksum runtime cùng FFmpeg/FFprobe.

```powershell
git clone https://github.com/sogvu/foley-local-studio.git
cd foley-local-studio
node scripts/setup.cjs
node scripts/run.cjs
```

<details>
<summary><strong>Kiểm thử và đóng gói</strong></summary>

| Lệnh | Phạm vi |
| --- | --- |
| `node --test test/*.test.cjs` | Hợp đồng sự kiện, cache, key, MCP, kho, preview và byte range. |
| `node scripts/api-smoke.cjs` | AI/MCP giả lập + FFmpeg thật. |
| `node scripts/preview-smoke.cjs` | Clip tổng hợp trên 300 giây, preview sau giây 60; quyết định AI giả lập. |
| `node scripts/smoke.cjs` | WAV, thời điểm và export batch. |
| `node scripts/package.cjs` | Tạo portable từ runtime đã setup. |

UI smoke phải dùng `FOLEY_UI_SMOKE=1` và một `FOLEY_DATA_DIR` riêng. Không dùng thư mục dữ liệu thật để chạy smoke.

</details>

<details>
<summary><strong>Bản đồ dự án</strong></summary>

```text
src/
  ai.cjs              # Hành động, hợp đồng sự kiện và cache phân tích
  autosound.cjs       # Chọn, căn và đặt SFX
  sfx-policy.cjs      # Lọc mâu thuẫn metadata
  epidemic.cjs        # Connector MCP Epidemic
  core.cjs            # Media, kho và kết xuất FFmpeg
  settings.cjs        # Cấu hình và key mã hóa
  ui/                 # Video, timeline và player trộn
test/                 # Kiểm thử hành vi
scripts/              # Setup, smoke và đóng gói
specs/                # Đặc tả tính năng
docs/                 # Tài liệu và ghi chú phát hành
```

Đọc [AGENTS.md](./AGENTS.md) và [constitution](./.specify/memory/constitution.md) trước khi thay hành vi; xem [DESIGN.md](./DESIGN.md) khi sửa UI. Spec Kit và bộ tham khảo thiết kế phục vụ phát triển, không phải dependency của portable.

</details>

<a id="lo-trinh"></a>

## Hướng phát triển

- [ ] Nghiệm thu bằng clip có tiếp xúc rõ, cảnh không cần âm và nghe A/B.
- [ ] Đánh giá nhận diện hành động nhanh và căn thời điểm chính xác hơn.
- [ ] Hoàn thiện, tích hợp và kiểm chứng embedding, loudness, fade theo vật liệu.
- [ ] Kiểm tra workflow nhập WAV/XML trong Premiere thật.

Các trường cấu hình và annotation mẫu đã có là phần chuẩn bị; chưa đồng nghĩa toàn bộ pipeline trong lộ trình đã hoạt động.

## Câu hỏi thường gặp

<details>
<summary><strong>Có cần Gemini hoặc OpenAI API không?</strong></summary>

Không. Luồng hiện tại dùng Ollama local. Nếu chọn nguồn Epidemic, bạn cần kết nối mạng và key MCP của tài khoản Epidemic.

</details>

<details>
<summary><strong>Có dùng được khi không có Internet?</strong></summary>

Có thể dựng, nghe và xuất từ file local với runtime đã có. Nếu dùng AI, cần model đã tải và Ollama đang chạy. Chọn nguồn **Chỉ kho local** khi không dùng tìm/tải Epidemic.

</details>

<details>
<summary><strong>Vì sao Agent không thêm âm?</strong></summary>

Có thể model chưa thấy tiếp xúc đủ rõ, truy vấn chưa có ứng viên tốt hoặc metadata mâu thuẫn. Kiểm tra model, nguồn SFX và thông báo của lượt chạy. Không thêm âm là kết quả hợp lệ; có thể chỉnh mốc thủ công hoặc bổ sung thẻ cho kho.

</details>

<details>
<summary><strong>Update bản portable có mất kho hoặc key không?</strong></summary>

App dùng lại dữ liệu trong LocalAppData. Giữ cùng tài khoản Windows, thư mục dữ liệu và vị trí media nguồn. Dự án chỉ tham chiếu media; chuyển file nguồn đi nơi khác có thể làm dự án báo thiếu file.

</details>

## Góp ý và ghi nhận nguồn

Gửi lỗi hoặc đề xuất tại **[GitHub Issues](https://github.com/sogvu/foley-local-studio/issues)**, kèm phiên bản, bước tái hiện và kết quả mong đợi. Với lỗi chọn âm, mô tả rõ hành động, bề mặt và âm bạn kỳ vọng; không đưa API key hoặc media riêng vào issue công khai.

Cảm hứng trình bày tài liệu và công cụ phát triển: [GitHub Spec Kit](https://github.com/github/spec-kit), [VoltAgent awesome-design-md](https://github.com/VoltAgent/awesome-design-md). Tham khảo bố cục UI: [CodeXr Dashboard v63](https://codexrui.com/components/dashboard-v63).

Thông tin Electron, FFmpeg/FFprobe, logo 3S Media và tài nguyên tham khảo được ghi tại [THIRD-PARTY-NOTICES.txt](./THIRD-PARTY-NOTICES.txt). Repository không cung cấp footage, kho SFX hoặc quyền sử dụng thay cho các nguồn đó.

---

<p align="center">
  <strong>Foley Local Studio · 3S Media</strong><br />
  <sub>Âm thanh theo hành động. Bản dựng theo quyết định của Editor.</sub>
</p>
