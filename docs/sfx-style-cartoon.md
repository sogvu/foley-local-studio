# Phong cách SFX "Hoạt hình" cho video tổng hợp funny animals

> Từ 2026-12-15, đây là phong cách **mặc định** theo yêu cầu của chủ dự án. Phong cách "Tự nhiên"
> (xem [sfx-style-guide.md](sfx-style-guide.md)) vẫn giữ nguyên và chọn lại được ở bước "AI chọn SFX"
> hoặc trong ⚙ Cài đặt.

## Nguồn tham khảo và giới hạn

Chủ dự án gửi ảnh chụp 6 video cùng thể loại:

- "Dramatic Cats Bolting Like Crazy from Their First Winter!" (Funny And Cute Cat's Life)
- "Adorable Elephants Can't Stop Being BIG Comedians" (Funny Pet's Life)
- "Excited DOGS Get a Christmas Gift" (Ginger Cat)
- "When ANIMALS Think NO ONE'S Watching... Best Animal of 2026" (MAI PM)
- "Cuando los Animales se OBSESIONAN con sus Humanos" (Zona de Confort TV)
- "When Cats Make Friends with the Most Unexpected Animals" (Little Cat)

Cách xem (2026-12-15): phát video trong trình duyệt, đo phổ âm và lấy ảnh khung hình nhỏ ngay trong trang.
Không tải video hay âm thanh về máy. Đã xem:

- video mèo: 0:00–2:30;
- video MAI PM: 0:00–1:00.

Giới hạn:

- Claude **không nghe trực tiếp**, chỉ đọc phổ âm. Hai video có nhạc nền chạy suốt, nên phổ âm chưa đủ để xác
  định chắc từng tiếng boing/bonk gắn lên hành động của con vật.
- Danh sách loại âm bên dưới dựa trên cách dựng phổ biến của thể loại này cùng yêu cầu của chủ dự án.
  Chưa có số đo cho từng loại âm.
- Cần chủ dự án nghe duyệt: gửi tên video + giây có âm hoạt hình ưng ý để chỉnh danh sách.

## Quan sát đo được

| Video | Thời điểm | Hình | Âm (đọc từ phổ) |
|---|---|---|---|
| Mèo mùa đông | suốt 0:00–2:30 | các clip mèo | nhạc nền vui có giai điệu, âm gốc nằm dưới |
| Mèo mùa đông | 0:49.4–0:52.5 | bumper logo kênh, nền trời xanh | tiếng vút đi lên (~0:49.5–0:50.5), sau đó còi/tông trượt dài đi xuống (~0:50.5–0:52) |
| MAI PM | 0:00–0:12 | intro cắt nhanh nhiều clip | nhạc nhịp mạnh, cắt cảnh theo nhịp ~0,3 s |
| MAI PM | 0:24.0 | logo MAIPM hiện ra bằng vệt sơn trắng | tiếng whoosh/nhiễu dải rộng đúng khung hình |

So với video tham khảo trước (Funny Pet's Life, 2026-12-09), có hai điểm khác: nhạc nền chạy suốt, và SFX
thiết kế xuất hiện ở chuyển cảnh/logo nhiều hơn.

## Quy tắc của phong cách Hoạt hình

1. **Chỉ gắn khi có hành động thật, thấy rõ trên hình.** Thấy con vật đứng, nhìn, nằm, được vuốt ve hoặc
   ăn bình thường thì không gắn âm. Hành động ở xa hoặc sau kính cũng không gắn.
2. **Mỗi hành động một âm.** Chỉ chọn những nhịp buồn cười nhất, cách nhau ít nhất 1,5 s. Gemini đưa ra tối đa
   1 mốc cho mỗi 4 s clip.
3. **Âm hoạt hình chơi chồng lên âm gốc.** Âm gốc có tiếng rồi vẫn được gắn (khác phong cách Tự nhiên). Âm
   gốc không bị xóa.
4. **Âm hoạt hình nằm ở lớp A3 SFX**, cùng lớp với âm chuyển cảnh. Foley tự nhiên vẫn ở A2. Mức mặc định
   −10 dB, Foley tự nhiên −14 dB. Mỗi âm được cắt ngắn theo loại, xem bảng dưới.
5. **Va chạm thường vẫn dùng âm tự nhiên**, như chân đáp xuống, đồ rơi, nước bắn. Gemini có thể đánh dấu
   `none` để giữ âm tự nhiên.
6. **Mọi mốc AI gắn đều chưa duyệt.** Editor nghe rồi mới xuất.

## Bảng hành động → âm

| Loại (`cartoon`) | Hành động thấy trên hình | Mốc thời gian | Từ khóa tìm | Dài tối đa |
|---|---|---|---|---|
| `boing` | nhảy lên, phóng, vồ, nảy | khung bật khỏi mặt đất | cartoon boing jump spring | 1,2 s |
| `slide_down` | ngã, lăn, trượt chân rồi ngã, rơi khỏi chỗ | khung bắt đầu ngã | slide whistle down cartoon fall | 2 s |
| `bonk` | đầu/thân va vào tường, cửa, kính, con khác; bị vật rơi trúng | khung va chạm | cartoon bonk head hit | 1 s |
| `splat` | úp mặt/bụng xuống tuyết, bùn, nước, đồ ăn | khung chạm | cartoon splat | 1 s |
| `skid` | phanh gấp, trượt dừng trên sàn/băng | khung bắt đầu trượt | cartoon skid stop | 1,5 s |
| `zip` | phóng chạy mất, zoomies, lao ra khỏi khung | khung bắt đầu chạy | cartoon zip run away fast | 1,5 s |
| `sting` | giật mình, nhảy lùi, xù lông, đứng hình vì sốc | khung phản ứng | cartoon surprise sting | 1,5 s |
| `pop` | thò đầu ra khỏi hộp/túi/chăn, ló vào khung | khung đầu xuất hiện | cartoon pop | 0,6 s |
| `tiptoe` | rón rén, rình, bò chậm tới | khung bắt đầu rón rén | cartoon tiptoe sneak pizzicato | 3 s |
| `whoosh` | vung tay/chân nhanh, xoay, lộn, quay đầu cực nhanh | khung chuyển động nhanh nhất | fast whoosh swish | 1 s |

Không dùng tiếng người, tiếng cười, tiếng con vật, nhạc hay meme có lời. Tiếng con vật trong âm gốc là
phần quan trọng nhất của thể loại này.

## Kho SFX cần có

Ứng dụng chỉ nhận một file làm âm hoạt hình khi tên, thẻ hoặc thư mục của file **ghi đúng loại âm đó**. Ví dụ:

- `boing`, `spring`, `jaw harp` cho loại `boing`;
- `slide whistle` cho loại `slide_down`;
- `bonk`, `bong` cho loại `bonk`.

Nếu kho local `D:\VU\Project\Sound Effect` chưa có, mốc hiện "Chưa có âm" và nêu rõ loại âm còn thiếu. Ở nguồn
"Epidemic" hoặc "Kho local + Epidemic", ứng dụng tự tìm trên Epidemic bằng các từ khóa trên. Giới hạn mặc định
vẫn là 10 lượt tìm và 5 lượt tải mỗi lần chạy; file đã tải được dùng lại.

## Mã nguồn

- `src/sfx-style.cjs`: bảng loại âm, cách ánh xạ hành động → loại âm, bộ lọc file.
- `src/gemini.cjs`: lời nhắc riêng cho phong cách Hoạt hình, trường `cartoon` trong schema, lời nhắc chọn file.
- `src/ai.cjs`: nhận thêm hành động hài thấy rõ như nhảy, phóng, giật mình, rón rén. Bỏ qua cờ "âm gốc đã có"
  với âm hoạt hình. Cache Gemini tách riêng theo phong cách.
- `src/autosound.cjs`: đổi từ khóa tìm, đưa vào lớp A3, −10 dB, cắt ngắn theo loại.
  Không kiểm tra âm gốc với âm hoạt hình.
- Kiểm thử giả lập: `test/sfx-style.test.cjs`. Chưa chạy với Gemini thật và chưa nghe duyệt.
