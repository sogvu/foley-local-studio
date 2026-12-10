# Bàn giao Foley Local Studio cho chat Codex chính và Claude Code

Lần cập nhật mới nhất: **07/12/2026, 15:50, Asia/Saigon**. Phiên bản mã nguồn tại lần kiểm tra này: **0.4.0**.

Tài liệu này được tạo theo yêu cầu bàn giao hiện trạng, không phải yêu cầu tự thực hiện toàn bộ backlog. Đọc lại nguồn trước khi sửa vì có thể có phiên làm việc khác đang cập nhật dự án.

## Cập nhật mới nhất — chat Codex chính đọc phần này trước

### Bàn giao toàn bộ nguồn sang Claude — 08/12/2026

**Đọc phần này thay cho số liệu lịch sử phía dưới.** Người dùng yêu cầu đẩy full code để chuyển sang Claude đọc và sửa. Nhánh đầy đủ là **codex/claude-audio-foundation-20261208**, PR: https://github.com/sogvu/foley-local-studio/pull/1. main vẫn là bản ổn định cũ hơn; master trên remote là snapshot foundation trước các sửa đổi shared utils.

Đã đối chiếu toàn bộ cây nguồn local với checkout xuất bản; mã app, test, scripts, specs, Spec Kit và tài liệu cần thiết đều có trên nhánh bàn giao. File chọn feature local của Spec Kit được gitignore; runtime/binary có script setup riêng. Không đưa key, kho SFX, video, dự án hay cache lên GitHub.

Mã nguồn gần nhất trước lần bàn giao tài liệu: commit 2288861. Các sửa đổi mới nhất của Claude gồm utils.cjs và refactor 7 module, bỏ hàm validator trùng, cùng 8 tài liệu draft specs/005-epidemic-resilience. Không có bằng chứng resilience đã được triển khai. Bản ZIP 0.5.1-preview.1 đã gửi trước đó dùng snapshot 512bd1a, **chưa chứa refactor mới**.

**Kiểm chứng gần nhất: 66/67 test đạt, 1 lỗi, 0 skip**, với FFmpeg thật và âm thanh tổng hợp trên dữ liệu riêng. Lỗi: spectralCentroid vẫn null trong audio-features.test.cjs. Không chạy lại toàn bộ test chỉ cho thay đổi bàn giao tài liệu này; nguồn đã được đối chiếu không đổi từ lần kiểm thử đó.

Ưu tiên sửa: (1) không chạy Promise.all FFmpeg cho toàn bộ kho; (2) trích đặc tính âm thật, không dùng MFCC/vector placeholder làm bằng chứng chất lượng; (3) hợp đồng embedding/cache và vị trí cache; (4) timeout dạng options object và cleanup ghi file lỗi; (5) giải thích điều kiện khóa nút Agent, cập nhật trạng thái Ollama phù hợp. Giữ connector Epidemic và kiểm thử contact/cache đã có. Xem docs/reviews/2026-12-08-claude-shared-utils-followup.md và CLAUDE.md để tiếp tục.

Người dùng đã xác nhận Claude dừng sửa trong lần đồng bộ gần nhất. Codex chỉ bổ sung tài liệu bàn giao ở lượt hiện tại; Claude có thể tiếp tục sau khi kết thúc bàn giao. Không coi kết quả test giả lập là nghiệm thu model/Epidemic/nghe/Premiere thật.


### Phát hành được người dùng yêu cầu — 0.5.0

Sau khi phát hiện có phiên sửa đồng thời, đã chờ người dùng xác nhận Claude Code dừng. Người dùng cập nhật package.json thành 0.5.0; đã giữ nguồn mới nhất, gồm settings bổ sung và fixture annotation, không thay về 0.4.1. Bản 0.5.0 đã build lại và UI smoke riêng đạt, tổng unit test 49/49. Launcher đã trỏ tới dist/Foley-Local-Studio-0.5.0-win-x64. Dữ liệu thật được đối chiếu không thay đổi; bản sao catalog khôi phục đủ 2.974 SFX/2 thư mục, không probe. Không kiểm thử API/model/loa/Premiere thật.

Repository riêng tư theo người dùng chọn: sogvu/foley-local-studio. Git không ghi được lock trong Documents nên commit/push được chuẩn bị từ snapshot nguồn riêng trong Temp; repository nguồn gốc không reset/clean và .git vẫn được giữ. Chỉ đẩy source/docs/test và checksum, không runtime/media/key/cache/dự án; ZIP portable được cung cấp riêng. Xem docs/releases/0.5.0.md và 0.5.0-verification.json. Các phần 0.4.0 bên dưới là lịch sử trước lần phát hành này.


Người dùng đã xác nhận **Claude Code dừng sửa dự án**, cho Codex tiếp tục. Codex đã đọc nguồn hiện tại và chạy lại baseline **35/35 đạt** trước khi sửa; không reset/clean, không dùng mã cũ trong context để ghi đè.

**Kết quả nguồn hiện tại: 49/49 test đạt, 0 lỗi, 0 bỏ qua.** Lệnh: `rtk proxy node --test --test-reporter=spec test/*.test.cjs`. Fixture full clip có `kind: 'contact'` và kỳ vọng **31 mốc** được giữ nguyên từng byte so với lúc tiếp quản.

Đã hoàn tất phần hợp đồng/cache và tiếp tục một bước chất lượng SFX có phạm vi:

| File | Thay đổi mới |
| --- | --- |
| `src/ai.cjs` | Dùng chung điều kiện sự kiện trực tiếp/cache: thời gian, kind contact, visibleCause, confidence, hành động. Cache khác policy hoặc có mục sai là cache miss, không tự biến thành kết quả rỗng hợp lệ. Cache hợp lệ được chuẩn hóa thành mốc chưa duyệt/chưa gắn file. Policy mới `local-natural-v040-contact5`; không xóa file cache cũ. |
| `src/ai.cjs` | Giữ động từ đã mở rộng; tên door/wood/metal/paper… riêng lẻ không đủ. Nhận dạng gerund như slamming/creaking; cho phép truy vấn tiếp xúc của động vật thay vì cấm riêng từ animal/bird. Schema cho phép model báo confidence thấp/visibleCause false; bộ lọc quyết định nhận, không ép model tự chấm cao. |
| `src/autosound.cjs` | Cache chọn âm v2 phụ thuộc policy phân tích, dữ kiện sự kiện và metadata tên/duration/path/nguồn của asset. Đọc lại cache kiểm tra ID/thời gian/khoảng phát/nguồn; lấy path từ catalog, luôn chưa duyệt. |
| `src/sfx-policy.cjs` | Lọc mâu thuẫn rõ về vật liệu, chủ thể và nhóm hành động trước model, cho cả kho local và kết quả Epidemic. Metadata chưa biết không phải bằng chứng khớp; model và Editor vẫn phải đánh giá. |
| `src/core.cjs` | Giữ nguyên nhóm từ Claude Code đã mở rộng. Tìm kiếm thêm tên mô tả catalog bên cạnh tên file: SFX có filename dạng ID vẫn tìm được bằng tên đã lưu. |
| `test/event-cache.test.cjs`, `test/sfx-quality.test.cjs`, `test/core.test.cjs` | Thêm 14 test hồi quy: cache cũ/rỗng/hỏng, hợp đồng, đường dẫn/approval cache, metadata đổi, ca sai vật liệu/chủ thể/hành động và tên file ID. |
| `test/autosound.test.cjs` | Fixture agent giả lập bổ sung kind/confidence để tuân theo hợp đồng; không sửa fixture full clip đã được bàn giao. |

**Connector `src/epidemic.cjs` không thay đổi**, đã đối chiếu với snapshot trước sửa. Không sửa UI, settings/key thật hoặc media của người dùng. Không thay phiên bản app (**vẫn 0.4.0**), không build/copy vào portable hay cập nhật ZIP.

Kiểm chứng mới, đều dùng dữ liệu riêng trong Temp:
- Unit/integration: **49/49**.
- `scripts/api-smoke.cjs`: FFmpeg thật, model/MCP giả lập; 3 đoạn / 3 mốc, 1 lượt tải file giả lập, chạy lại 0 lượt model/tìm/tải.
- `scripts/preview-smoke.cjs`: clip tổng hợp 360,25 giây, 31 mốc; mốc cuối 360,1 giây, preview sau giây 60, nguồn giữ nguyên. Quyết định AI giả lập.
- Không gọi Ollama/Epidemic thật, không nghe duyệt mới, không kiểm tra Premiere thật. Không chạy UI smoke vì không thay UI.

Bằng chứng mới: `artifacts/contact-cache-review/verification.json`. Spec phạm vi: `specs/004-contact-cache-quality/`. Báo cáo 0.4.0 cũ chỉ là bằng chứng lịch sử, không đại diện nguồn mới.

**Việc tiếp theo là P1 chất lượng trên ca video được phép dùng và nghe A/B.** Các rule hiện chỉ chống mâu thuẫn metadata rõ ràng; chưa chứng minh nhận diện tiếp xúc thật, độ tự nhiên hay timing đã đạt. Không ép tăng mốc hoặc hạ confidence; chưa chạy clip/model/API thật trong lượt này. Bản portable hiện có chưa chứa sửa đổi mới.


## 1. Đọc trước và xác định đúng dự án

- Thư mục nguồn: `C:\Users\Admin\Documents\ChatGPT\Tạo AI Agent cho Edit`.
- Đọc `AGENTS.md`, tài liệu được dẫn trong đó, và `.specify/memory/constitution.md` trước khi thay đổi hành vi. Nếu có hướng dẫn RTK ở cấp người dùng, đọc `C:\Users\Admin\.codex\RTK.md`.
- Đọc `README.md`, `package.json`, và spec liên quan. Khi sửa UI, đọc `DESIGN.md`; chỉ đọc mẫu thiết kế cần thiết qua `docs/design/README.md` và `docs/design/CATALOG.md`.
- Kiểm tra Git trước khi sửa. Tại thời điểm bàn giao: nhánh `master` **chưa có commit**, mã nguồn/tài liệu và các thư mục portable xuất hiện là **untracked**. Không coi chúng là file thừa. Không dùng reset/clean để tạo trạng thái sạch; không tự commit/push.
- Chỉ sửa nguồn chính trong `src/`, `test/`, `scripts/` và tài liệu liên quan. Không sửa trực tiếp bản sao trong thư mục portable.

## 2. Mục tiêu sản phẩm và yêu cầu phải giữ

Ứng dụng Windows giúp Editor mở video, tự đề xuất/chọn SFX, nghe trộn theo hình, chỉnh và duyệt các mốc rồi xuất WAV sang Premiere. Vấn đề người dùng đã phản ánh là âm thêm nghe nhân tạo; mục tiêu là **ít âm, đúng hành động, đúng thời điểm**, không phải tăng số lượng mốc.

- Chỉ nhìn thấy con vật/vật thể không đủ để phát tiếng của nó. Cử chỉ thông thường không mặc nhiên cần âm hoạt hình. Cho phép không thêm âm khi chưa đủ căn cứ.
- AI tạo mốc ở trạng thái **chưa duyệt**. Điểm confidence và tên/thẻ file không thay thế nghe duyệt.
- Giữ nguyên video/SFX nguồn, chỉ mục kho đã lưu, cache còn tốt và chỉnh sửa của Editor. Lưu dự án hiện chủ yếu là tham chiếu media, không đồng nghĩa đóng gói media.
- API key xử lý trong main process, mã hóa bằng Windows; UI sau lưu chỉ nhận trạng thái/key đã che. Không đọc, in hoặc chép key thật vào mã, tài liệu, spec, log hay gói phát hành.
- Thiết kế cho i5-12400F, RAM 16 GB, GTX 1650 4 GB. Giữ luồng thủ công dùng được khi AI local không sẵn sàng.
- Giao diện sáng, tiếng Việt, nhận diện 3S Media; luồng Video → AI chọn SFX → Nghe và chỉnh → Xuất. Dashboard v63 chỉ là tham khảo, không phải chỉ thị đổi sang dashboard đỏ rượu vang/kính mờ.
- WAV chính: stereo, PCM 24-bit, 48 kHz, cùng thời lượng và điểm bắt đầu video. XML vẫn thử nghiệm; chưa xác nhận import trong Premiere thật.

## 3. Hiện trạng 0.4.0: khác với thông tin cũ trong chat

**Không tiếp tục theo giả định “mới chuẩn bị lưu key Epidemic, chưa có connector”.** Mã hiện tại và báo cáo 0.4.0 đã đi xa hơn. Ghi chú cũ trong AGENTS/spec 001 về việc chưa kết nối là bối cảnh trước lần triển khai sau, không phải chứng nhận hiện trạng mới.

| Phần | Mã hiện tại | Giới hạn/bằng chứng cần phân biệt |
| --- | --- | --- |
| AI trong ứng dụng | Ollama loopback; model mặc định `qwen3-vl:2b-instruct` | Không phải model NVIDIA dùng để hỗ trợ viết code. Chưa kiểm tra dịch vụ/model đang chạy lại trong lượt bàn giao này. |
| Gemini/cloud AI | Luồng 0.4.0 bỏ cloud AI; settings có migration loại Gemini | Không tự khôi phục provider cũ. Migration có thể ghi dữ liệu, không chạy script migration trên dữ liệu thật chỉ để kiểm tra. |
| Xem video | Chia đoạn tối đa 12 giây, lấy 4 frame ghép contact sheet, yêu cầu JSON từ model local | Không phân tích chuyển động từng frame, chưa nghe hiểu âm gốc. |
| Chọn SFX | Kho local / Epidemic / kết hợp; chọn ID thực theo metadata; bỏ qua khi không phù hợp | Chưa nghe hiểu nội dung file để xác nhận độ khớp. Confidence là heuristic. |
| Epidemic | Connector MCP cá nhân đã có tìm, lấy quyền tải WAV, tải và lưu provenance/cache | Báo cáo cũ ghi tìm/tải thật thành công; lượt bàn giao không gọi lại dịch vụ hoặc đọc key. |
| Ngân sách | Mặc định tối đa 10 lượt tìm và 5 file tải mới mỗi lượt | Không tự tăng hạn mức hoặc tự retry/fallback khi lỗi/quota. |
| Căn âm | FFmpeg dò khoảng im lặng đầu đoạn SFX để chỉnh trim/onset | Không chứng minh thời điểm hành động đã được xác định chính xác. |
| Nghe/chỉnh | Web Audio trộn theo player; A/B âm thêm; chỉnh gain/trim/thời lượng, tua, cache PCM | Kiểm tra tín hiệu khác với nghiệm thu bằng tai/loa. |
| Thư viện/dự án | Nhớ kho, cập nhật tăng dần, khôi phục, lưu/mở dự án và kiểm tra file thiếu | Không quét lại cả kho khi mở app. Giữ mốc đã chỉnh/duyệt và tránh trùng. |
| Portable | Có thư mục bản 0.4.0 và báo cáo đóng gói | Không coi sự tồn tại của thư mục là bằng chứng bản app đang mở là bản mới nhất. |

`README.md` mô tả runtime/model Ollama được chuẩn bị riêng tại `%LOCALAPPDATA%\FoleyLocalStudio\local-ai`; không nhúng model vào ZIP. Không tự tải model lớn khi mở app. Dữ liệu thật nằm ở `%LOCALAPPDATA%\FoleyLocalStudio`; đây là nơi cần bảo toàn, không phải nơi chạy smoke.

## 4. Bản đồ mã để đọc có chọn lọc

| File | Vai trò / điểm cần xem |
| --- | --- |
| `src/main.cjs` | Electron main, IPC, settings, điều phối agent và export; `FOLEY_DATA_DIR`, `FOLEY_UI_SMOKE`; export yêu cầu mốc đã duyệt. |
| `src/preload.cjs` | Danh sách IPC được phép; giữ context isolation, không mở bridge tùy ý. |
| `src/settings.cjs` | Provider local, model hợp lệ, mặc định ngân sách, mã hóa/key masking, migration Gemini. |
| `src/local-runtime.cjs` | Kiểm tra/khởi động Ollama đã có; endpoint local `127.0.0.1:11434`. |
| `src/ai.cjs` | `plan`, `prepareMedia`, `prompt`, `parseEvents`, `chat`, `analyze`; cache version `PROMPT_VERSION`. |
| `src/vision.cjs` | Chuẩn hóa gợi ý/mốc, offset thời gian, mặc định chưa duyệt. |
| `src/autosound.cjs` | `natural`, `choose`, `align`, `analyze`; giới hạn tìm/tải, lọc ứng viên, cache chọn âm, giữ kết quả một phần. |
| `src/epidemic.cjs` | MCP initialize/tools/search/download, xử lý JSON/SSE, URL tải HTTPS được phép, không gửi Authorization tới CDN. |
| `src/core.cjs` | Engine FFmpeg/FFprobe, tìm kiếm/kho, thời gian/trim, xuất WAV và XML. |
| `src/preview.cjs`, `src/ui/live-audio.js` | PCM chunk/cache và bộ lịch nghe trộn. |
| `src/media-protocol.cjs` | Phục vụ media local, HTTP byte ranges cho seek. |
| `src/ui/app.js`, `src/ui/index.html`, CSS trong `src/ui/` | Workflow, cài đặt, timeline, duyệt, nghe và xuất. Đối chiếu CSS đang được nạp trước khi sửa. |
| `src/providers.cjs`, `src/ui/smoke.js`, `test/` | Transport giả lập, UI smoke, kiểm thử hành vi. |

Các tài liệu tính năng cần ưu tiên:

- `specs/003-local-agent-epidemic/spec.md`, `plan.md`, `tasks.md`: triển khai local AI + MCP hiện hành; tasks đã đánh dấu xong nhưng có ghi giới hạn chất lượng.
- `specs/002-live-mix-full-clip/`: player trộn trực tiếp và toàn clip đã triển khai; các yêu cầu đếm cloud API trong tài liệu/báo cáo 0.3.4 phải đối chiếu lại với 0.4.0 local-only.
- `specs/001-epidemic-natural-sfx/spec.md`: yêu cầu chất lượng/acceptance hữu ích, nhưng trạng thái Draft là lịch sử; không lấy đó làm lý do viết lại connector đã có. Không tự đánh dấu mọi acceptance là đạt.

## 5. Bằng chứng: đã chạy lại và báo cáo đã lưu

### Kiểm tra trước khi tiếp quản — 14:46 ngày 07/12/2026

- Chạy `rtk proxy node --test --test-reporter=spec test/*.test.cjs`: **35 đạt, 0 lỗi, 0 bỏ qua**. Test clip dài và hai test parser mới đều đạt.
- Đọc lại `src/ai.cjs`, phần tìm kho trong `src/core.cjs`, fixture clip dài, các test parser mới và các fixture liên quan trong smoke/provider giả lập.
- Git vẫn là `master` chưa có commit; các thư mục nguồn/test tiếp tục untracked. Không có diff từ HEAD để kết luận đầy đủ ai sửa từng dòng.
- Không sửa mã ứng dụng/test, không mở app trên dữ liệu thật, không đọc key, không gọi API/model thật, không đóng gói trong lượt cập nhật tài liệu.
- Trạng thái này thay thế kết quả 32/33 trong lần chẩn đoán trước. Nếu phiên khác tiếp tục sửa sau mốc này, cần kiểm tra lại phần bị ảnh hưởng.

### Kiểm tra trong lần tạo bàn giao ban đầu — dữ liệu lịch sử cùng ngày

- Đọc package, tài liệu, spec, các module AI/agent/MCP/settings và các điểm nối liên quan.
- Kiểm tra trạng thái Git: nhánh chưa có commit, nhiều file/thư mục untracked.
- Chạy `rtk proxy node --test test/*.test.cjs`: **33 test đạt, 0 lỗi, 0 bỏ qua**.
- Các test dùng fixture/transport giả lập cho model/MCP. Kết quả này không phải phép thử API thật, không phải nghe duyệt âm thanh và không xác nhận trạng thái tài khoản hiện tại.
- Không mở app với dữ liệu thật, không đọc key, không gọi NVIDIA/Epidemic/Ollama thật, không chạy lại UI smoke hoặc đóng gói trong lượt này.

### Bằng chứng lịch sử tại `artifacts/local-agent-0.4.0/`

Đây là dữ liệu đã lưu, được đọc để bàn giao; chưa tái xác minh toàn bộ:

| Báo cáo | Nội dung đã ghi | Cách diễn giải đúng |
| --- | --- | --- |
| `verification.json` | 33 test; portable UI, tín hiệu âm, khôi phục kho và round-trip mã hóa đạt; 12 tổ hợp viewport/trang | Không coi là UI hiện tại vừa được kiểm tra lại. |
| `verification.json` | MCP Epidemic xác thực thật, 6 kết quả tìm, 1 file tải | Không ghi “Epidemic chưa từng nối được”; cũng không khẳng định key/quyền hiện nay còn hiệu lực. |
| `verification.json`, `real-local-video.json` | Ca video thật 6 giây chạy model local; **0 hành động được chấp nhận** | Model có trả đề xuất nhưng bị bộ lọc loại. Chưa phải ca video thật tự gắn âm thành công. |
| `real-local-selection.json` | Model thật chọn metadata với file đã tải trong tình huống kiểm soát; không gọi Epidemic mới | Chưa chứng minh pipeline tự động từ video sản xuất đến bản âm đạt chất lượng. |
| `mock-agent.json` | 3 đoạn, 3 mốc; cache chạy lại không gọi mới; FFmpeg thật, AI/MCP giả lập | Chứng minh plumbing/cache/ngân sách, không chứng minh chất lượng AI thật. |
| `full-clip.json` | Clip tổng hợp 360,25 giây; 31 mốc, mốc cuối 360,1 giây; preview đọc nguồn sau giây 60 | AI giả lập; không phải kết quả 31 hành động được nhận diện trên video thật. |
| `verification.json` | Gói phát hành đã được đối chiếu nguồn và rà dữ liệu riêng; model không nằm trong gói | Cần kiểm tra lại sau mọi thay đổi nguồn/gói. |

Hai cờ còn **false** trong báo cáo: `physicalListeningVerified`, `premiereImportVerified`.

## 6. Việc còn dở, theo thứ tự đề xuất

Danh sách dưới đây là hướng tiếp tục; không tự thực hiện tất cả trong một lượt.

### Đã hoàn tất trong lượt rà soát hợp đồng/cache

Baseline 35/35 được giữ, hiện 49/49. Các thay đổi và bằng chứng ở phần cập nhật mới nhất và specs/004-contact-cache-quality/. Không làm lại fixture thiếu kind hoặc viết lại connector. Phần tiếp theo là nghiệm thu P1 bằng clip được phép và nghe duyệt; các báo cáo giả lập chưa xác nhận chất lượng sản xuất.

### P1 — Chất lượng nhận diện và chọn âm trên video thực tế

Đây là khoảng trống lớn nhất. Đừng giải bằng cách ép model sinh thêm mốc hoặc hạ ngưỡng confidence hàng loạt.

1. Rà soát chuỗi lấy frame → prompt/schema → parse/filter → query → ứng viên → chọn/trim. Xác định đề xuất bị loại vì không có hành động thật hay vì bộ lọc quá hẹp.
2. Các điểm cần điều tra, **chưa kết luận là lỗi**: chỉ 4 frame/12 giây có thể bỏ lỡ tiếp xúc nhanh; whitelist từ khóa tiếng Anh trong `parseEvents`; độ khớp chủ thể/bề mặt của metadata; `natural()` loại theo từ khóa có thể bỏ nhầm; cache có thể giữ kết quả bỏ qua cũ.
3. Tạo ca kiểm soát với tiếp xúc rõ, cảnh không nên thêm âm, hiện diện con vật không kêu, cử chỉ thông thường; tách kết quả nhận diện, bị loại, không có ứng viên, không tải được và căn onset.
4. Giữ chống âm hoạt hình quá đà, ID phải có thật, thời gian không vượt clip, trạng thái chưa duyệt. Nếu đổi ý nghĩa prompt/filter/cache thì xem xét bump `PROMPT_VERSION`/`VERSION`, không xóa toàn bộ cache người dùng.
5. Kiểm thử có ý nghĩa cho lỗi tìm được; sau đó mới dùng clip người dùng cho phép để nghe A/B và duyệt. Không tự mở/upload media thật hoặc gọi mạng chỉ vì báo cáo cũ có nhắc đến một clip.

Tiêu chí kết thúc: có bằng chứng một ca hành động thật được chọn âm phù hợp và căn đúng, một ca không cần âm được bỏ qua, không làm mất mốc cũ; chất lượng chỉ được ghi đạt khi Editor đã nghe duyệt. Nếu chưa có clip được phép dùng, ghi rõ phần còn chờ nghe duyệt.

### P2 — Kiểm chứng độ bền Epidemic, không viết lại từ đầu

- Connector MCP đã có. Đối chiếu UI kết nối với quyền tìm và quyền tải: nút kiểm tra hiện xác thực MCP/công cụ, quyền tải được xác nhận lúc tải.
- Rà trạng thái key sai, thiếu quyền, quota, hủy/mất mạng, file thiếu/hỏng và bảo toàn chỉ mục/cache. Một số đã có test; bổ sung khi tìm thấy thiếu sót cụ thể.
- Chỉ kiểm tra tài khoản thật trong phạm vi được người dùng cho phép, giới hạn tìm/tải rõ ràng. Không đọc key để đưa vào prompt; không đổi sang Developer REST hoặc lấy preview thay bản tải được phép chỉ để né lỗi.

### P2 — Nghe trộn và nghiệm thu Premiere

- Nghe trực tiếp bằng loa/tai nghe để đánh giá độ tự nhiên, gain, fade, onset và A/B với âm gốc. Phép đo RMS không thay thế bước này.
- Nhập WAV xuất vào Premiere thật, đặt cùng điểm đầu video, kiểm tra độ dài/đồng bộ và clip dài. Ghi riêng kết quả XML thử nghiệm; chưa quảng bá XML đã tương thích.

### P3 — Đồng bộ tài liệu và phát hành khi được yêu cầu

- Làm rõ ghi chú lịch sử AGENTS/spec 001 so với hiện trạng 003 nếu tác vụ có yêu cầu cập nhật tài liệu; không thay quy tắc dự án để né kiểm tra.
- Sau thay đổi, nếu được yêu cầu phát hành, chạy kiểm tra tương ứng, tăng phiên bản phù hợp, đóng gói từ nguồn chính, đối chiếu nguồn/gói và cập nhật checksum. Không tự đóng gói chỉ vì có script.

## 7. Cách chạy kiểm tra và các tác dụng phụ cần biết

Lệnh dưới đây chạy tại gốc repository; dùng RTK theo hướng dẫn cấp người dùng:

```powershell
rtk proxy node --test test/*.test.cjs
```

| Script | Phạm vi | Lưu ý |
| --- | --- | --- |
| `scripts/api-smoke.cjs` | AI/MCP giả lập + FFmpeg thật; tải/cache/onset/chưa duyệt | Ghi media tổng hợp vào `test-output/`; không phải API thật. |
| `scripts/preview-smoke.cjs` | Clip tổng hợp >300 giây, preview sau giây 60 | AI giả lập; ghi `test-output/`. |
| `scripts/smoke.cjs` | FFmpeg, WAV, thời gian, export batch | Đọc script trước khi chạy; dùng fixture. |
| `scripts/run.cjs` | Mở app phát triển từ runtime trong `.cache/` | Không tự mở với dữ liệu thật để smoke; startup có settings migration. |
| `scripts/run-packaged-smoke.cjs` | Mở portable trong `dist/` với smoke flag | Script đang dùng thư mục Temp cố định. Kiểm tra đúng bản và dùng dữ liệu smoke riêng; không suy ra nó nhắm bản sao portable ở gốc. |
| `scripts/check-local-epidemic.cjs` | Đọc settings/key thật, gọi MCP tìm/tải và thử model với video tham chiếu | **Không chạy tự động khi bàn giao/rà soát.** Có gọi mạng và settings migration, cần phạm vi kiểm chứng thực tế phù hợp. |
| `scripts/configure-epidemic.cjs`, các script migration credentials | Thiết lập/migration dữ liệu nhạy cảm | Không chạy chỉ để xem có key hay không; không in dữ liệu credentials. |
| `scripts/package.cjs`, `scripts/build-in-temp.ps1` | Tạo portable; staging Temp khi Documents chặn | Đọc trước khi chạy; không đưa key/media/cache/model/tài liệu phát triển vào gói. |

UI smoke bắt buộc `FOLEY_UI_SMOKE=1` và `FOLEY_DATA_DIR` riêng. Không trỏ vào `%LOCALAPPDATA%\FoleyLocalStudio` thật. Chỉ chạy test liên quan; không lặp API thật hoặc quét kho vì tiện.

## 8. Phân biệt FCC với AI của ứng dụng

- Người dùng đã cài FCC 6.19.71, chọn tuyến NVIDIA NIM/Nemotron 3 Ultra trong giao diện và báo Claude Code trả lời được câu thử `2 + 2 = 4`.
- Đây là thông tin người dùng báo và ảnh cài đặt, chưa phải kiểm chứng độc lập nhà cung cấp được dùng cho từng request hoặc quyền đọc/sửa/chạy test dự án.
- FCC/model cloud phục vụ **viết code**. AI thị giác trong Foley 0.4.0 là **Ollama local**. Không tự nối FCC/NVIDIA vào pipeline phân tích video, không đưa key NVIDIA vào settings ứng dụng, không gửi video/SFX lên model code.
- Lệnh mở agent qua `rtk proxy fcc-claude` từng báo thiếu đầu vào ở chế độ print. Sau khi mở terminal riêng để launcher chạy tương tác, người dùng vào được Claude Code. Không sửa mã Foley để xử lý lỗi terminal này.
- Muốn tiếp tục ở Claude Code hoặc chat Codex chính, yêu cầu phiên đó đọc file bàn giao rõ ràng; không mặc định nó có lịch sử chat này. Không tự chép nguyên file này vào CLAUDE.md hoặc thay AGENTS.md.

## 9. Điểm bắt đầu cho chat Codex chính tiếp quản

Đọc phần cập nhật mới nhất trong file này trước, rồi các tài liệu bắt buộc; kiểm tra nguồn/Git hiện tại và tránh sửa đồng thời với Claude Code. Báo ngắn gọn phần đã có và khoảng trống bằng chứng. Khi được yêu cầu triển khai, chọn **một tác vụ nhỏ về hợp đồng sự kiện/cache còn dở**, sau đó tiếp tục P1 chất lượng nhận diện và chọn âm. Không viết lại connector Epidemic hay toàn bộ UI.

Nếu tác vụ qua nhiều module, dùng spec có phạm vi → plan → tasks theo hướng dẫn dự án. Không tự chạy toàn workflow hoặc tất cả backlog chỉ vì được liệt kê. Giữ sửa đổi của người dùng và không tự gọi API với dữ liệu thật.

Cuối mỗi tác vụ, báo file đã sửa, hành vi trước/sau, kiểm thử đã chạy và kết quả, phần chưa kiểm chứng. Tách rõ test giả lập, model local thật, Epidemic thật, nghe duyệt và Premiere thật.
