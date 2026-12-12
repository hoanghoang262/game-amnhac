# Vở Nhạc Sáng Tạo: thiết kế hệ thống dạy học (v3)

> Bản đề xuất ngày 11/12/2026, **chờ chủ dự án duyệt**. Tài liệu này mở rộng `docs/VISION.md` từ "một học liệu" thành **ứng dụng hỗ trợ giáo viên dạy học**. Các mockup chỉ dùng để chọn **phong cách**, không phải bố cục để sao chép. Bố cục trong tài liệu này được suy ra từ nhu cầu của từng vai trò.

## 1. Quyết định đã chốt (11/12/2026)
| # | Quyết định |
|---|---|
| D1 | Giáo viên đăng nhập bằng **Gmail qua Cloudflare Access**. |
| D2 | Học sinh không có tài khoản: vào lớp bằng **mã lớp hoặc QR, rồi chọn tên mình** trong danh sách lớp. Có thêm mã hình 4 con vật để chống nhầm (tuỳ lớp bật/tắt). |
| D3 | Giáo viên quản lý **tiết học trên TV**, **giao bài và chấm**, **kho bài hát và học liệu**. |
| D4 | Tương tác **cả trên lớp và ở nhà**. |
| D5 | Vẫn xuất được **gói học liệu một file chạy không cần mạng** (vở + đàn, không có phần quản lý) để nộp Sở trước 15/4/2027. |
| D6 | Hệ thống **độc lập với app amnhac** (LXC 30023 `vonhac`, tên miền `vonhac.hoangnh.online`). |

**Do mình tự quyết, bạn duyệt giúp:** D2 cần có danh sách học sinh. Vì vậy hệ thống có một màn **quản lý lớp tối giản**: dán danh sách tên vào là xong, in thẻ QR. Đây không phải một phân hệ lớn.

## 2. Ba vai trò, ba "vỏ" giao diện
Mỗi vai trò có một vỏ (shell) riêng. Cả ba chung một hệ thiết kế (màu nốt, chữ, chất liệu giấy và gỗ), nhưng **mật độ và giọng điệu khác nhau**:

| Vỏ | Ai dùng | Thiết bị | Tinh thần |
|---|---|---|---|
| **Học sinh** | Trẻ 6–9 tuổi | Máy tính bảng, laptop ở nhà | Như trò chơi: ít chữ, nút to, linh vật chim dẫn đường, phong cách sổ vẽ màu nước |
| **Giáo viên** | Cô/thầy âm nhạc | Laptop | Gọn, hiệu quả, như một công cụ chuyên nghiệp: thanh điều hướng bên, bảng và danh sách, tìm và lọc nhanh; vẫn ấm áp (giấy kem, điểm nhấn màu nốt) nhưng **không trang trí rườm rà** |
| **Màn hình lớp (TV)** | Cả lớp nhìn, giáo viên điều khiển | TV hoặc máy chiếu 720p, điều khiển từ laptop hoặc điện thoại của giáo viên | Chữ và hình cực to, tương phản cao, ít chi tiết; một việc mỗi lúc |

## 3. Bản đồ màn hình

### 3.1 Học sinh
```
Vào lớp (quét QR hoặc nhập mã) → chọn tên mình (ảnh đại diện con vật) → [mã hình nếu lớp bật]
└─ Trang chính của em
   ├─ Bài cô giao        (thẻ bài: hạn nộp, sao nhận được, trạng thái Chưa làm / Đã nộp / Cô đã xem)
   ├─ Vở sáng tạo        (vở 3 cấp độ như hiện tại, kèm bút vẽ)
   ├─ Đàn cầu vồng       (chơi tự do; chơi theo bài hát)
   ├─ Bài hát của lớp    (bảng chơi theo, xếp câu nhạc, hạt màu)
   └─ Bộ sưu tập của em  (bài đã làm, sticker và sao đã nhận)
Khi lớp đang có tiết học trực tiếp: một dải "Cô đang gọi!" mời em vào tiết.
```

### 3.2 Giáo viên
```
Đăng nhập Gmail (Cloudflare Access)
└─ Thanh điều hướng bên trái
   ├─ Tổng quan     việc cần làm hôm nay: bài mới nộp chờ chấm, tiết học sắp tới, lớp nào chưa nộp
   ├─ Lớp học       danh sách lớp → một lớp: học sinh (dán danh sách tên), in thẻ QR, mã lớp, bật/tắt mã hình
   ├─ Tiết học      soạn kịch bản tiết (các bước) → "Bắt đầu trên TV" → bảng điều khiển trực tiếp
   ├─ Bài tập       tạo bài từ mẫu → giao cho lớp, đặt hạn → hộp bài nộp → nghe, xem, cho sao, nhận xét, chiếu lên TV
   ├─ Kho bài hát   nhập MusicXML/MIDI/ABC (về sau mp3) → AI đơn giản hoá → GV duyệt → dùng trong tiết/bài tập
   ├─ Học liệu      xuất gói offline nộp Sở; thông tin học liệu (YCCĐ, tác giả, bản quyền, ghi nhận AI)
   └─ Cài đặt       hồ sơ GV, trường, mặc định cho lớp
```

### 3.3 Màn hình lớp (TV) và bảng điều khiển của giáo viên
- **TV** hiển thị đúng **một "bước"** tại một thời điểm. Các loại bước:
  - Chào lớp.
  - Đàn lớn để cô làm mẫu.
  - Bài hát chơi theo.
  - Thử thách ("Nghe và đoán nốt").
  - Chiếu bài hay của bạn.
  - Bảng thi đua đội.
  - Đồng hồ đếm ngược.
- **Bảng điều khiển của giáo viên**, trên laptop hoặc điện thoại:
  - Chuyển bước, xem trước bước kế tiếp.
  - Khoá hoặc mở máy học sinh ("Tất cả nhìn lên bảng").
  - Đẩy một bài lên máy học sinh.
  - Xem ai đã nộp.
  - Cộng điểm đội.
- **Thời gian thực:** dùng Server-Sent Events (SSE). App amnhac đang dùng cách này và nó đủ cho luồng "cô điều khiển, TV và học sinh nghe theo".

## 4. Loại bài tập (mẫu cho giáo viên)
| Mẫu | Học sinh làm gì | Giáo viên chấm gì | Lớp |
|---|---|---|---|
| Sáng tác tự do | Ghép khuông và viết 4–8 ô nhịp, có thể vẽ trang trí | Nghe, cho 1–3 sao, nhận xét bằng chữ hoặc giọng nói | 1–3 |
| Ghép đúng khuông nhạc | Ghép đủ các mảnh (dòng nhạc, khóa Son, số chỉ nhịp) theo yêu cầu | Hệ thống tự kiểm tra; giáo viên xem lại | 2–3 |
| Chép lại câu nhạc | Nghe hoặc nhìn một câu rồi viết lại | Hệ thống so khớp từng nốt; giáo viên duyệt | 2–3 |
| Chơi theo bài hát | Chơi bài trên đàn cầu vồng (chế độ chờ) | Tỉ lệ đúng và nhịp do hệ thống tính | 1–3 |
| Xếp câu nhạc | Nghe rồi xếp các câu theo đúng thứ tự | Tự chấm | 1–3 |
| Hạt màu (Lớp 1) | Xâu chuỗi hạt theo mẫu hoặc tự do | Tự chấm hoặc giáo viên xem | 1 |

**Nguyên tắc chấm:** hệ thống chỉ **gợi ý** điểm, giáo viên luôn là người quyết. Lời khen hiện ra cho học sinh bằng hình (sao, sticker, chim reo) chứ không bằng con số.

## 5. Hệ biểu tượng và quản lý giao diện
- **Bộ biểu tượng riêng** (`packages/ui-icons`): khoảng 40 biểu tượng, chia 3 nhóm:
  - Điều hướng giáo viên: tổng quan, lớp, tiết học, bài tập, kho bài hát, học liệu, cài đặt.
  - Công cụ học sinh: ghép, nốt, vẽ, đàn, nghe, xoá, hoàn tác…
  - Trạng thái: chưa làm, đã nộp, đã xem, sao, khoá…
  - Phong cách thống nhất: nét bút chì màu nâu ấm, đầu nét tròn, tô màu pastel.
  - Mỗi biểu tượng có 2 cỡ (24px cho giáo viên, 48px cho học sinh và TV).
  - Biểu tượng vẽ thủ công bằng SVG theo một lưới chuẩn; có thể dựa trên nét vẽ do Gemini gợi ý. Mỗi biểu tượng có tên, nhãn tiếng Việt và từ khoá, xem được hết trên một trang "icon gallery".
- **Hệ thiết kế** (`docs/frontend/DESIGN.md`, mã nằm ở `apps/web/src/shared/ui`):
  - Token: màu, chữ, khoảng cách, bo góc, bóng, lớp chồng (z), chuyển động. Có 3 bộ mật độ: học sinh, giáo viên, TV.
  - Thành phần dùng chung: nút, chip, thẻ, bảng, ngăn kéo, hộp thoại, chú thích, thông báo, trạng thái rỗng, khung tải.
  - Bố cục: mỗi vỏ có các vùng cố định (thanh trên, điều hướng, nội dung, bảng phụ, khay công cụ).
  - Mỗi tầng thông tin chỉ có một chỗ đặt: luôn hiện, một chạm, theo ngữ cảnh, ngăn kéo, lần đầu.
- **Trang "Hệ thiết kế"** chỉ dành cho nhà phát triển: hiển thị mọi token, biểu tượng và thành phần, để kiểm tra độ thống nhất.

## 6. Kiến trúc kỹ thuật
```
Trình duyệt
 ├─ /            web (vỏ học sinh, công khai): vào lớp bằng mã
 ├─ /tv/:code    vỏ TV (công khai, chỉ xem, cần mã tiết học)
 └─ /gv/*        vỏ giáo viên  ← Cloudflare Access (Google) chỉ bảo vệ đường dẫn /gv và /api/gv
Cloudflare Tunnel → LXC 30023 vonhac
 └─ apps/api (Bun + Hono)
     ├─ /api/gv/*     kiểm JWT của Cloudflare Access (header Cf-Access-Jwt-Assertion, đối chiếu khoá công khai của Access)
     ├─ /api/hs/*     phiên học sinh (cookie ký, gắn với lớp và học sinh; không có email)
     ├─ /api/live/*   SSE cho TV và học sinh
     ├─ /api/doodle   đũa thần (gọi LiteLLM, qwen4)
     └─ SQLite (bun:sqlite, một file trong LXC, sao lưu hằng đêm bằng nestops)
```
- **Vì sao chọn SQLite:**
  - Một trường, vài trăm học sinh: đủ dùng.
  - Không cần thêm máy chủ cơ sở dữ liệu.
  - Sao lưu cả container là có luôn dữ liệu.
  - Nếu sau này cần nhiều trường thì chuyển sang Postgres (LXC 15010 `db` đã có), vì các module đã tách theo kiểu ielst-v2.
- **Các module backend**, chia theo kiểu ielst-v2 (vòng 2):
  - `identity`: giáo viên qua Access; phiên học sinh.
  - `classroom`: lớp, học sinh, mã, QR.
  - `lesson`: tiết học, các bước, trạng thái trực tiếp.
  - `assignment`: bài tập, giao bài, bài nộp, chấm.
  - `library`: bài hát, học liệu, xuất gói.
  - `ai`: đũa thần, đơn giản hoá bài hát.
- **Logic chấm điểm và nhạc lý** nằm ở `packages/core` (thuần). **Định dạng dữ liệu** nằm ở `packages/contracts`.
- **Gói học liệu offline** vẫn build từ `apps/web` ở chế độ "standalone", bỏ hết phần giáo viên và phần mạng.

## 7. Dữ liệu (tóm tắt)
| Bảng | Trường chính |
|---|---|
| teacher | id, email (từ Access), tên, trường |
| class | id, teacherId, tên (2A3), khối (1–3), mã lớp, bật mã hình |
| student | id, classId, tên hiển thị, con vật đại diện, mã hình (băm) |
| lesson | id, teacherId, tiêu đề, danh sách bước (JSON) |
| live_session | id, lessonId, classId, bước hiện tại, mã TV, khoá máy học sinh |
| assignment | id, teacherId, classId, mẫu bài, nội dung mẫu (Page hoặc Song), hạn, cấp độ |
| submission | id, assignmentId, studentId, nội dung (Page JSON), điểm gợi ý, sao, nhận xét, trạng thái |
| song | id, teacherId, nguồn, tác giả/bản quyền, giai điệu (Song JSON), trạng thái duyệt |

**Quyền riêng tư:**
- Không lưu email học sinh.
- Tên học sinh chỉ là tên hiển thị; giáo viên có thể dùng biệt danh.
- Có chức năng xoá dữ liệu lớp cuối năm.

## 8. Lộ trình mới (thay N5–N9)
| Bước | Nội dung |
|---|---|
| P0 | Duyệt tài liệu này. Thiết kế bộ biểu tượng và 3 vỏ giao diện (bản mẫu nhanh để duyệt giao diện trước khi làm thật) |
| P1 | Hệ thiết kế và bộ biểu tượng; tách vỏ học sinh khỏi phần vở hiện tại; trang "Hệ thiết kế" |
| P2 | Backend nền: `apps/api`, SQLite, identity (Access và phiên học sinh), classroom (lớp, dán danh sách, QR); triển khai lên LXC 30023 kèm Cloudflare Access |
| P3 | Bài tập: mẫu "Sáng tác tự do" và "Ghép đúng khuông"; học sinh nộp; giáo viên nghe, chấm, nhận xét; trang chính của học sinh |
| P4 | Tiết học trên TV: soạn bước, SSE, bảng điều khiển, khoá máy học sinh, chiếu bài hay, thi đua đội |
| P5 | Bút vẽ, hình dán, đũa thần AI |
| P6 | Kho bài hát: nhập MusicXML/MIDI/ABC, đơn giản hoá, giáo viên duyệt; bài tập "Chơi theo" và "Xếp câu nhạc" |
| P7 | Xuất gói học liệu offline để nộp Sở; thông tin học liệu đầy đủ |
| sau | Nhận nốt từ mp3 trên GPU; đọc bản nhạc từ ảnh |

## 9. Rủi ro đã biết
- **Mất dữ liệu khi chạy offline:** khi mở file trực tiếp (`file://`), Chromium đôi khi làm mất lần ghi localStorage nếu trang bị tải lại ngay sau đó trong lúc máy đang bận (đo được 13/96 lần). Bản online không bị. Bản offline cần ghi chắc chắn hơn: ghi ngay khi có thao tác quan trọng, và cân nhắc dùng IndexedDB.
- **Cloudflare Access:** cần cấu hình một ứng dụng Access cho `vonhac.hoangnh.online/gv*` với Google làm nguồn đăng nhập, kèm danh sách email giáo viên được phép. Việc này làm trên dashboard Cloudflare hoặc qua nestops, sẽ xác minh ở P2.
- **Trẻ chọn nhầm tên bạn:** dùng mã hình 4 con vật; giáo viên xem được lịch sử đăng nhập theo máy.

## 10. Quyết định giao diện sau vòng duyệt P0 (11/12/2026; do người dẫn dắt dự án chốt, chủ dự án có thể đổi)
- **Màu nút:** nút chính của giáo viên màu **xanh dịu**. Màu đỏ chỉ dành cho nút Phát, hành động nguy hiểm và linh vật; không dùng đỏ cho các ô của học sinh.
- **Số sao gợi ý:**
  - Chỉ hiện dưới dạng **nhãn** ("Gợi ý: 2 sao"), sao viền rỗng, có phím tắt để chấp nhận nhanh.
  - **Không bao giờ tự điền hay tự lưu.**
- **Khoá máy học sinh** bấm là khoá ngay, không hỏi lại. Khi đang khoá, trạng thái phải hiện thật rõ, và lớp phủ che **toàn bộ app học sinh**. **Kết thúc tiết** thì phải xác nhận.
- **Trang chính học sinh:** ô "Bài cô giao" rộng hết hàng ở trên cùng, 4 ô còn lại xếp lưới 2×2.
- **TV:**
  - **Mặc định nền sáng** (giấy kem, chữ đậm), vì máy chiếu trong phòng sáng làm nền tối bạc màu. Có tuỳ chọn "phòng tối".
  - Tên lớp chỉ hiện ở bước Chào lớp. Giờ chỉ hiện ở bước đồng hồ đếm ngược.
  - Giữ các chấm chỉ bước, bỏ bộ đếm "4/6".
- **Mỗi học sinh trong lớp có một cặp con vật + màu riêng, không trùng nhau.** Có nút "Không phải em" và "Đổi bạn" cho máy dùng chung.
