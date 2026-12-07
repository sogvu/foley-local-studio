# Feature Specification: Epidemic Sound và SFX tự nhiên theo hành động

**Feature Branch**: master — giữ nguyên nhánh hiện hành; không có hook tạo nhánh.
**Created**: 2026-12-07
**Status**: Draft — sẵn sàng lập kế hoạch, chưa triển khai.
**Input**: User description: "Tích hợp Epidemic Sound bằng key tôi đã gửi để AI tự tìm và gắn SFX phù hợp, ưu tiên âm tự nhiên, tránh chèn hiệu ứng quá đà."
**Feature Directory**: specs/001-epidemic-natural-sfx

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Kết nối kho Epidemic bằng key đã cung cấp (Priority: P1)

Editor kết nối tài khoản Epidemic Sound một lần, biết rõ có thể tìm, nghe thử
và tải âm hay không, rồi tiếp tục dùng kết nối khi mở lại ứng dụng.

**Why this priority**: Đây là điều kiện để dùng nguồn âm đã yêu cầu; lỗi xác thực
hoặc thiếu quyền phải được phân biệt với lỗi chọn âm, tránh yêu cầu nhập lại key vô ích.

**Independent Test**: Kết nối với các trường hợp khóa hợp lệ, khóa không hợp lệ
và tài khoản chỉ nghe thử; đóng/mở ứng dụng và kiểm tra trạng thái, không cần dựng video.

**Acceptance Scenarios**:

1. **Given** Editor đã cung cấp key và key có thể được lưu an toàn,
   **When** thiết lập kết nối, **Then** ứng dụng dùng key đó, chỉ hiển thị trạng thái
   hoặc thông tin đã che và không yêu cầu nhập lại chỉ vì đổi phiên bản ứng dụng.
2. **Given** key hợp lệ nhưng tài khoản không có quyền tải,
   **When** kiểm tra kết nối, **Then** ứng dụng phân biệt tìm/nghe thử được với tải
   được; không báo toàn bộ luồng dựng âm đã sẵn sàng.
3. **Given** key sai, hết hiệu lực hoặc không phù hợp loại kết nối,
   **When** kết nối, **Then** Editor nhận hướng xử lý cụ thể; key của nguồn khác,
   dự án và kho local không bị xóa hoặc ghi đè.
4. **Given** kết nối đã lưu hợp lệ,
   **When** mở ứng dụng ba lần liên tiếp, **Then** Editor không phải nhập lại key.

---

### User Story 2 - Tự tìm và gắn âm tự nhiên vào video (Priority: P1)

Editor chọn video và đoạn cần xử lý, bắt đầu một lượt tự động; AI nhận diện hành
động cần âm, tìm âm thích hợp trong kho đã lưu và Epidemic, rồi gắn vào bản nháp.
Editor không phải tự tạo mốc, nhập từ khóa và gắn từng file để có bản nháp đầu tiên.

**Why this priority**: Giá trị chính là giảm thao tác chọn âm nhưng vẫn giữ cảm
giác thật; số lượng âm gắn được không phải thước đo chất lượng.

**Independent Test**: Dùng clip có hành động rõ và nguồn âm phù hợp đã xác nhận
sẵn có; kiểm tra file, vị trí, đoạn dùng và lý do lựa chọn mà không tìm/gắn bằng tay.

**Acceptance Scenarios**:

1. **Given** clip có bước chân tiếp xúc mặt đường và có âm đúng loại,
   **When** chạy tự động, **Then** hệ thống tự chọn âm khớp chủ thể, hành động,
   bề mặt và khoảng cách thể hiện trong hình, căn theo thời điểm tiếp xúc.
2. **Given** kho local có âm phù hợp đã lưu,
   **When** chạy tự động, **Then** hệ thống tái sử dụng âm đó; nếu kho local thiếu
   hoặc không đạt yêu cầu thì tìm Epidemic, không dùng âm local kém phù hợp chỉ
   để tránh tìm nguồn khác.
3. **Given** kết quả tìm có tên liên quan chung nhưng mô tả chức năng khác,
   chẳng hạn âm bộ phận thanh toán trong xe,
   **When** cần tiếng động cơ, **Then** hệ thống không tự gắn chỉ vì tên có chữ xe.
4. **Given** có khoảng im lặng đầu file được chọn,
   **When** gắn âm cho một hành động ngắn, **Then** thời điểm âm nghe được được
   căn với hành động; đặt đầu file đúng mốc nhưng để âm phát muộn không được coi là đạt.
5. **Given** không có âm đủ phù hợp hoặc chưa xác minh được nội dung âm,
   **When** kết thúc lượt chạy, **Then** hệ thống bỏ qua mục đó và nêu lý do,
   không lấy bừa kết quả đầu tiên để đủ số mốc.

---

### User Story 3 - Giữ sự tự nhiên và nghe duyệt bản nháp (Priority: P1)

Editor nhận bản dựng có ít âm cần thiết, nghe bản trộn theo hình, so sánh với âm
gốc và duyệt/chỉnh từng mốc trước khi xuất sang Premiere.

**Why this priority**: Người dùng đã đánh giá bản trước nghe nhân tạo. Cần kiểm
soát cả nguyên nhân thêm âm, độ nổi của âm và sự phù hợp với âm gốc.

**Independent Test**: Dùng clip chỉ có con vật đứng nhìn, cử chỉ tay bình thường,
clip đã có âm gốc đầy đủ và clip có va chạm rõ; so sánh bản gốc với bản có âm thêm.

**Acceptance Scenarios**:

1. **Given** con bò chỉ đứng hoặc đi trong hình, không có bằng chứng đang phát tiếng,
   **When** chạy ở chế độ mặc định, **Then** không tự thêm tiếng bò kêu vì thấy bò.
2. **Given** người vẫy tay hoặc quay đầu bình thường, không có tiếp xúc tạo âm rõ,
   **When** chạy mặc định, **Then** không tự thêm swish, boing, bonk hoặc tiếng phản ứng.
3. **Given** âm gốc đã thể hiện môi trường liên quan,
   **When** dựng tự động, **Then** không chồng thêm một lớp môi trường trùng lặp;
   nếu chưa đánh giá được âm gốc, ưu tiên giữ nguyên thay vì tự thay thế.
4. **Given** âm mới đã gắn, **When** Editor nghe bản nháp, **Then** có thể bật/tắt
   âm thêm để so sánh, chọn mốc, nghe file được dùng, chỉnh mức âm, thời điểm và
   đoạn dùng, rồi duyệt hoặc bỏ âm.
5. **Given** tất cả âm đề xuất đều không cần thiết, **When** kết thúc phân tích,
   **Then** bản nháp giữ âm gốc, báo không cần thêm âm và không tự sinh hiệu ứng thay thế.
6. **Given** có mốc chưa duyệt, **When** xuất gói cuối, **Then** ứng dụng yêu cầu
   hoàn tất hoặc bỏ mốc đó; xuất bản nghe thử không tự đánh dấu đã duyệt.

---

### User Story 4 - Dùng lại âm đã lưu, kiểm soát hạn mức và phục hồi lỗi (Priority: P2)

Editor mở lại dự án, chạy lại đoạn đã làm hoặc gặp lỗi mạng mà không phải tải
lại toàn bộ kho, mất chỉnh sửa hoặc tiêu tốn thêm lượt gọi không được thông báo.

**Why this priority**: Duy trì yêu cầu lưu kho lâu dài và giới hạn chi phí khi dùng
đồng thời AI và nguồn âm trực tuyến.

**Independent Test**: Chạy lại cùng đoạn, mở lại dự án, làm hết hạn liên kết nghe
thử, mô phỏng hết hạn mức và hủy khi đang tải; đối chiếu số lượt mới và các mốc đã có.

**Acceptance Scenarios**:

1. **Given** file đã tải để dùng trong dự án vẫn hợp lệ và được phép tái sử dụng,
   **When** mở lại hoặc chạy lại cùng đầu vào, **Then** không tải lại file đó và
   không yêu cầu Editor chọn lại kho.
2. **Given** liên kết nghe thử hết hạn nhưng file đã lưu còn dùng được,
   **When** phát lại, **Then** ứng dụng không coi file đã lưu là mất và không tự
   tải bản âm thanh mới chỉ vì liên kết tạm hết hạn.
3. **Given** Editor đã sửa hoặc duyệt mốc,
   **When** chạy lại tự động, **Then** mốc đó được giữ nguyên; cùng hành động và
   cùng âm không bị thêm trùng tại cùng thời điểm.
4. **Given** dịch vụ quá tải, hết hạn mức, mất mạng hoặc Editor bấm Hủy,
   **When** dừng lượt xử lý, **Then** giữ các phần đã xong, nêu phần còn thiếu,
   không tự gọi lặp, không tự đổi nguồn và không tự tăng hạn mức.
5. **Given** quyền tải không cho phép dùng một ứng viên,
   **When** hoàn tất bản nháp, **Then** không gắn liên kết chỉ nghe thử thành âm
   dùng để xuất; Editor nhận lý do bỏ qua hoặc yêu cầu xử lý quyền truy cập.

### Edge Cases

- Video không có âm gốc, có luồng âm nhưng im lặng, hoặc có nhạc/lời nói che hành động.
- Thấy con vật nhưng không thấy rõ dấu hiệu phát tiếng; há miệng có thể là ăn/ngáp.
- Nhiều hành động chồng nhau; cùng hành động xuất hiện ở ranh giới hai đoạn phân tích.
- Không cần thêm âm; có âm liên quan về chủ đề nhưng không đúng hành động thực tế.
- Tên âm không rõ; mô tả ghi âm chỉ một bộ phận hoặc bối cảnh khác với nhu cầu.
- File có im lặng đầu, nhiều tiếng rời, đỉnh âm lớn, đoạn lỗi hoặc dài hơn hành động.
- Key được chấp nhận nhưng thiếu quyền tải; quyền tài khoản hoặc nội dung thay đổi.
- Liên kết nghe/tải hết hạn, dịch vụ trả dữ liệu không phải âm thanh, tải dở dang.
- Ổ chứa file đã lưu tạm mất kết nối; file bị đổi tên hoặc xóa ngoài ứng dụng.
- Hủy sau khi một phần đã tải hoặc gắn xong; chạy lại sau lỗi nhưng không lặp chi phí phần đã xong.
- File local và Epidemic cùng đại diện một âm; không tạo bản trùng chỉ vì có hai nguồn.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống MUST hỗ trợ dùng key Epidemic người dùng đã cung cấp,
  lưu an toàn để dùng lại và không đưa key đầy đủ vào giao diện sau lưu, nội dung
  gửi AI, báo cáo, tài liệu, dự án hoặc gói xuất.
- **FR-002**: Hệ thống MUST cho Editor kiểm tra, thay và xóa kết nối Epidemic;
  phân biệt quyền tìm, nghe thử và tải, đồng thời giữ các kết nối khác nguyên vẹn.
- **FR-003**: Editor MUST có thể chọn nguồn âm trong kho local, Epidemic hoặc
  kết hợp. Mặc định kết hợp, ưu tiên tái sử dụng âm đã lưu khi đạt chất lượng.
- **FR-004**: Hệ thống MUST chỉ xử lý đoạn video Editor đã chọn, hiển thị nguồn
  tham gia và dự kiến lượt sử dụng trước khi bắt đầu; không tự chạy phần còn lại.
- **FR-005**: Hệ thống MUST tự xác định hành động có khả năng cần âm, diễn đạt
  nhu cầu đủ rõ về chủ thể, bề mặt, cự ly và môi trường khi quan sát được, rồi
  tự tìm, chọn file và gắn mốc; không bắt Editor thao tác từng bước thủ công.
- **FR-006**: Hệ thống MUST đối chiếu nội dung đoạn âm dùng với hành động,
  không chỉ tên file hoặc thứ hạng tìm kiếm. Ứng viên chưa đủ căn cứ phù hợp
  MUST được bỏ qua hoặc đưa ra để duyệt bổ sung, không tự gắn như lựa chọn đạt.
- **FR-007**: Chế độ mặc định MUST ưu tiên tự nhiên, không bắt buộc có mốc ở
  mọi cảnh và không tự dùng hiệu ứng cường điệu để nhấn cử chỉ thông thường.
- **FR-008**: Hệ thống MUST không suy ra tiếng kêu của loài vật chỉ từ sự có mặt
  của nó. Chỉ đề xuất tiếng kêu khi có bằng chứng hành vi liên quan đủ rõ;
  phải thể hiện lý do và sự chưa chắc chắn nếu có.
- **FR-009**: Hệ thống MUST giữ âm gốc và đánh giá sự cần thiết trước khi thêm
  lớp môi trường liên tục; không tự chồng âm trùng, thay nhạc hoặc thay lời nói.
- **FR-010**: Mỗi hành động riêng MUST có tối đa một âm nổi bật được gắn tự động; các lớp đồng thời khác chỉ được dùng khi có nguyên nhân âm học riêng
  có thể giải thích. Không lặp tiếng mẫu chỉ để phủ kín đoạn video.
- **FR-011**: Mốc MUST bám thời điểm âm thực sự nghe được. Đoạn dùng MUST không
  chứa im lặng đầu gây lệch mốc, tràn cuối video hoặc điểm cắt gây tiếng bật rõ.
  Âm thêm không được che lời nói hay chi tiết quan trọng đang có trong âm gốc.
- **FR-012**: Hệ thống MUST chỉ gắn file đã lấy thành công và có quyền sử dụng
  tương ứng; không biến bản chỉ nghe thử bị hạn chế thành file dùng để xuất.
- **FR-013**: Trước khi chạy, Editor MUST thấy và điều chỉnh được giới hạn tìm,
  nghe thử, tải mới và phân tích AI. Mặc định một lượt giới hạn 10 lần tìm,
  10 lần nghe thử, 5 file tải mới và giữ giới hạn phân tích AI hiện có.
  Hệ thống không tự nâng giới hạn hoặc che giấu lượt đã sử dụng.
- **FR-014**: Hệ thống MUST ghi nhớ âm đã lấy để dùng trong dự án, thông tin
  nguồn và đoạn đã phân tích; tái sử dụng khi file còn hợp lệ và được cho phép.
  Làm mới thông tin/liên kết tạm không đồng nghĩa tải lại nội dung âm.
- **FR-015**: Editor MUST xem được mỗi mốc: file và nguồn, hành động liên quan,
  lý do chọn, thời điểm, đoạn dùng, thời lượng, mức âm và trạng thái duyệt.
- **FR-016**: Editor MUST nghe bản trộn đồng bộ với hình trước khi duyệt cuối,
  có thể so sánh có/không có âm thêm, nghe riêng, chỉnh, thay hoặc bỏ từng mốc.
- **FR-017**: Mốc tự gắn MUST ở trạng thái chưa duyệt. Mốc đã chỉnh/duyệt MUST
  được giữ khi chạy lại; không tạo trùng cùng âm cho cùng hành động tại cùng mốc.
- **FR-018**: Hệ thống MUST nêu riêng số hành động phát hiện, âm đã gắn, mục bỏ
  qua và lý do. Không tìm được âm đủ phù hợp là kết quả hợp lệ, không phải lý do
  tự chèn một âm bất kỳ.
- **FR-019**: Khi lỗi, mất mạng hoặc hủy, hệ thống MUST giữ phần đã hoàn tất và
  chỉ mục tốt trước đó; không tự lặp yêu cầu, đổi nhà cung cấp hay xóa file đã dùng.
- **FR-020**: Hệ thống MUST tiếp tục luồng lưu/mở dự án và xuất các track Premiere
  hiện có, giữ video/SFX nguồn và tạo gói xuất mới thay vì ghi đè.
- **FR-021**: Hệ thống MUST không tự gửi file SFX hoặc âm gốc sang dịch vụ phân
  tích khác. Nếu cần loại dữ liệu mới, phải thông báo và có sự cho phép tương ứng;
  key Epidemic chỉ dùng cho kết nối Epidemic.
- **FR-022**: Hệ thống MUST trình bày nguồn âm, lựa chọn tự nhiên và kết quả ở
  đúng bước trong giao diện hiện có; cài đặt kết nối nằm riêng, thông tin nâng cao
  chỉ mở khi cần, tránh đưa toàn bộ công cụ lên một trang.

### Key Entities *(include if feature involves data)*

- **Kết nối Epidemic**: Tham chiếu khóa được bảo vệ, trạng thái xác thực và quyền
  tìm/nghe/tải; không chứa khóa đầy đủ trong các dữ liệu chia sẻ hoặc xuất.
- **Nhu cầu âm theo hành động**: Khoảng thời gian, chủ thể, hành động, bề mặt,
  cự ly, bằng chứng cần thêm âm và tình trạng âm gốc liên quan.
- **Ứng viên âm thanh**: Định danh nguồn, tiêu đề ghi âm đầy đủ, thời lượng,
  khả năng nghe/tải/dùng lại, bản lưu nếu có và tình trạng truy cập.
- **Đánh giá phù hợp**: Quan hệ giữa nhu cầu và đoạn âm, căn cứ kiểm tra nội dung,
  lý do chấp nhận/từ chối và mức độ chưa chắc chắn.
- **Mốc âm trong bản dựng**: Âm được dùng, vị trí âm nghe được, đoạn nguồn,
  thời lượng, mức âm, nguồn gốc tự động/thủ công và trạng thái Editor duyệt.
- **Lượt dựng tự động**: Đoạn video đã chọn, nguồn âm cho phép, hạn mức/dùng thực tế,
  phần đã hoàn tất, mục bỏ qua, trạng thái lỗi/hủy và kết quả có thể dùng lại.

### Scope Boundaries

Trong phạm vi: kết nối Epidemic cho Editor trên máy hiện tại; tìm/nghe/lấy âm,
tự chọn và gắn âm tự nhiên, nghe duyệt, dùng lại và tiếp tục đầu ra Premiere hiện có.

Ngoài phạm vi: tải hoặc sao chép toàn bộ danh mục Epidemic; mua gói dịch vụ;
quản trị nhiều người dùng; tự xuất bản video; tạo nhạc/giọng nói hoặc tự sinh âm
mới; thay hệ thống biên tập video; tự động thêm phong cách hoạt hình/hài cường điệu.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Sau một lần kết nối hợp lệ, Editor mở lại ứng dụng ba lần mà không
  nhập lại key. Không có khóa đầy đủ trong dự án, gói xuất, thông báo hoặc báo cáo.
- **SC-002**: Trong bộ nghiệm thu có tám clip cần thêm âm và có âm phù hợp sẵn
  trong nguồn được phép dùng, ít nhất bảy clip có một mốc tự gắn được Editor
  xác nhận đúng mà không phải tự tìm và gắn file để tạo bản nháp đầu tiên.
- **SC-003**: Trên toàn bộ mốc tự gắn của bộ nghiệm thu, ít nhất 90% được Editor
  chấp nhận về đúng loại âm và hành động; ít nhất 10/12 bản trộn được Editor chấm
  từ 4/5 về cảm giác tự nhiên. Các tiêu chí này là mục tiêu nghiệm thu, chưa phải kết quả.
- **SC-004**: Cả bốn clip đối chứng không cần thêm âm đều không bị chèn tiếng kêu
  suy diễn, hiệu ứng cho cử chỉ thông thường hoặc lớp môi trường trùng lặp.
- **SC-005**: Ít nhất 90% mốc cho hành động ngắn trong bộ nghiệm thu có chênh lệch
  giữa thời điểm hành động mục tiêu và lúc âm bắt đầu nghe được không quá 0,15 giây.
- **SC-006**: Khi mở lại dự án và chạy lại cùng đầu vào với các file còn hợp lệ
  được phép dùng lại, số tải âm mới bằng 0, số mốc trùng thêm vào bằng 0 và mọi
  chỉnh sửa/duyệt của Editor được giữ nguyên.
- **SC-007**: Các tình huống khóa sai, thiếu quyền tải, hết hạn mức, dịch vụ tạm
  ngừng, liên kết hết hạn và hủy đều giữ nguyên công việc trước đó; số lượt tự
  lặp ngoài yêu cầu và số lần tự vượt giới hạn đều bằng 0.
- **SC-008**: Với clip nghiệm thu 30 giây khi dịch vụ sẵn sàng và còn hạn mức,
  Editor nhận bản nháp có thể nghe hoặc thông báo không cần thêm âm trong ba
  phút trên máy hiện tại. Sau khi bấm Hủy, không bắt đầu thêm lượt tìm/tải mới
  sau quá một giây; kết quả đã hoàn tất vẫn truy cập được.

## Assumptions

- Tính năng phục vụ Editor làm video funny animals trên máy hiện tại; mặc định
  là tự nhiên và tiết chế, không tự hiểu nội dung funny là phải thêm âm hoạt hình.
- Người dùng đã cung cấp key cho mục đích tích hợp. Chưa có bằng chứng xác thực,
  quyền tải hoặc quyền sử dụng thực tế; các quyền này phải được kiểm tra khi triển khai,
  không được suy ra từ định dạng key hoặc việc đã viết đặc tả.
- Khả năng giữ lại và dùng âm từ Epidemic phụ thuộc quyền tài khoản và điều kiện
  của nguồn. Tính năng chỉ tái sử dụng bản lưu khi được phép, không xây kho sao chép vô hạn.
- Tài khoản phù hợp, nguồn âm có quyền sử dụng, kết nối mạng và dịch vụ sẵn sàng
  là điều kiện của các chỉ tiêu thời gian/chất lượng; khi thiếu, áp dụng luồng lỗi đã định.
- Giới hạn mặc định 10 lần tìm, 10 lần nghe thử và 5 file tải mới là mức kiểm
  soát sử dụng ban đầu của ứng dụng, không phải hạn mức do Epidemic cam kết.
  Editor có thể điều chỉnh trước lượt chạy.
- Các quyền gửi dữ liệu đã có được giữ theo phạm vi người dùng cho phép; không
  coi việc cung cấp key Epidemic là cho phép gửi mọi video/âm thanh sang bên khác.
- Bộ nghiệm thu do Editor chọn trước, gồm 12 clip thật dài 10–60 giây: tám clip
  có hành động cần âm với nguồn phù hợp đã xác nhận sẵn có, bốn clip không cần
  thêm âm hoặc chỉ có đối tượng/cử chỉ/âm gốc đầy đủ. Bắt buộc có các trường hợp
  con vật không phát tiếng, vẫy tay, âm trong xe dễ nhầm chức năng, file có im lặng đầu,
  clip câm và clip có lời nói. Editor là người quyết định chấp nhận chất lượng nghe.
- So sánh với bản dựng trước trên cùng clip và mức nghe tương đương; đo chất lượng
  theo đúng âm, thời điểm và tự nhiên, không theo số file được chèn.

### Thang đánh giá cảm giác tự nhiên

Editor chấm sau khi nghe bản trộn đồng bộ với hình ở cùng mức nghe:

- **1/5**: Âm sai hành động hoặc cường điệu đến mức làm hỏng cảm giác của cảnh.
- **2/5**: Có âm liên quan nhưng nhiều mốc sai, lệch hoặc che âm gốc.
- **3/5**: Đúng phần lớn ý đồ nhưng cần sửa rõ về loại âm, thời điểm hoặc mức âm.
- **4/5**: Không có âm sai hành động, hiệu ứng thừa hoặc âm thêm che chi tiết quan
  trọng; tối đa hai chỉnh sửa nhỏ về thời điểm/mức âm trong clip để sẵn sàng dùng.
- **5/5**: Đạt các điều kiện của mức 4 và Editor sẵn sàng dùng mà không chỉnh thêm.
