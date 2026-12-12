# Vở Nhạc Sáng Tạo (`vonhac`) — Tầm nhìn & định hướng hệ thống

> Cập nhật: 11/12/2026 · Trạng thái: v1 chạy được; v2 đang thiết kế lại · Tài liệu nguồn cho người thiết kế, người phát triển và AI agent.

---

## 1. Tóm tắt

**Vở Nhạc Sáng Tạo** là học liệu số âm nhạc cho học sinh **lớp 1–3**. Các em tự lắp một trang nhạc như chơi xếp hình: ghép dòng nhạc, khóa Son, số chỉ nhịp, rồi đặt nốt. Sau đó các em nghe bài của mình trên một **cây đàn cầu vồng 3 quãng tám** và **vẽ trang trí** trang nhạc.

- **Cho ai:** học sinh 6–9 tuổi và giáo viên âm nhạc. Người dùng đầu tiên là Team cô Thúy, Trường Tiểu học Lê Chân, Hải Phòng. Về sau có thể thêm phụ huynh.
- **Vì sao:** học khuông nhạc, cao độ và tiết tấu bằng cách **tự làm**, không chỉ nhìn sách. Giáo viên có học liệu số **đạt chuẩn nộp kho dùng chung** của Sở GD&ĐT Hải Phòng.
- **Điểm khác biệt:**
  - Trang trắng, các em tự ghép mọi thứ.
  - Ít chữ, nhiều hình.
  - Chạy được khi không có mạng.
  - Có AI hỗ trợ sáng tạo, nhưng **AI không bao giờ quyết định thay giáo viên**.
- **Tầm xa:** trở thành **nền tảng tài nguyên dạy học âm nhạc**. Đây là nơi giáo viên tạo, chỉnh và chia sẻ bài; học sinh chơi, sáng tác và vẽ.

---

## 2. Tầm nhìn & mục tiêu

### 2.1 Tầm nhìn
> *"Mỗi em nhỏ đều là một nhạc sĩ: tự xếp bản nhạc của mình, nghe nó vang lên và tô màu cho nó."*

Âm nhạc tiểu học cần được **chạm, nghe, nhìn và tạo ra**. Hệ thống biến các khái niệm khô khan thành những trò chơi lắp ghép có âm thanh và màu sắc. Các khái niệm đó gồm khuông nhạc, khóa Son, số chỉ nhịp, trường độ và cao độ.

### 2.2 Mục tiêu
| # | Mục tiêu | Thước đo thành công |
|---|---|---|
| G1 | Học sinh tự tạo được một đoạn nhạc 4–8 ô nhịp và nghe lại | Một em lớp 2 tự làm được trong 5 phút, không cần đọc chữ hướng dẫn |
| G2 | Giáo viên dùng được trên lớp (TV/máy chiếu 720p) và giao về nhà | Chạy mượt trên máy cấu hình yếu; mở bằng một file không cần mạng |
| G3 | Đạt chuẩn học liệu số theo Công văn 6633/SGDĐT | Qua được 3 vòng thẩm định: tổ chuyên môn, nhà trường, Sở |
| G4 | Khơi gợi sáng tạo hội hoạ song song với âm nhạc | Học sinh trang trí trang nhạc; dùng đũa thần AI khi có mạng |
| G5 | Nền tảng mở rộng thành kho tài nguyên dạy học | Kiến trúc sạch, có thể thêm "không gian" mới mà không phải viết lại |

### 2.3 Không làm (non-goals)
- Không làm phần mềm chép nhạc chuyên nghiệp: không có hợp âm, khóa Fa, dấu hoá trên khuông, dấu nối hay dấu chấm dôi.
- Không có tài khoản hay mạng xã hội cho trẻ em.
- Không sao chép SGK: không dùng ảnh chụp, giai điệu có bản quyền hay clipart không rõ nguồn.
- Không để AI tự quyết nội dung học. Mọi kết quả AI tạo ra đều phải được giáo viên duyệt.

### 2.4 Thất bại nếu…
- Sai kiến thức âm nhạc: nốt sai vị trí trên khuông, sai trường độ, ô nhịp tràn.
- Trẻ 6 tuổi không dùng được trên màn hình cảm ứng: nút nhỏ, chỉ kéo thả được, quá nhiều chữ.
- Bắt buộc phải có mạng mới chạy.
- Vi phạm bản quyền hoặc thu thập dữ liệu của trẻ.

### 2.5 Bối cảnh: Công văn 6633/SGDĐT-GDMN&GDTH (07/10/2026)
- Học liệu được phân loại theo **chức năng sư phạm**. Vở Nhạc Sáng Tạo thuộc nhóm **mô phỏng** và **hỗ trợ tự học**; về sau có thể thêm bài giảng số và kiểm tra đánh giá.
- **Bài giảng số bắt buộc phải có tương tác và tiến trình học.** Chuyển PPT hoặc PDF sang dạng số thì không được tính.
- Mỗi học liệu phải có đủ:
  - Thông tin định danh.
  - Yêu cầu cần đạt.
  - Hướng dẫn khai thác.
  - Nguồn và bản quyền.
  - **Ghi nhận việc dùng AI.**
- **Thẩm định 3 vòng:** tổ chuyên môn, rồi nhà trường, rồi Sở. Nộp tại https://hoclieuso.haiphong.edu.vn/.
- **Hạn nộp:** Đợt 1 trước 15/12/2026; **Đợt 2 trước 15/4/2027** (đợt mục tiêu).

---

## 3. Người dùng & bối cảnh sử dụng

| Vai | Họ là ai | Họ cần | Thiết bị điển hình |
|---|---|---|---|
| **Học sinh lớp 1** | 6 tuổi, mới tập đọc | Hình, màu, âm thanh; hầu như không chữ; nút rất to | Máy tính bảng, TV cảm ứng trên lớp |
| **Học sinh lớp 2–3** | 7–9 tuổi, đọc được chữ ngắn | Thử thách vừa sức, khen thưởng, được tự sáng tạo | Máy tính bảng, laptop ở nhà |
| **Giáo viên âm nhạc** | Dạy nhiều lớp, ít thời gian | Mở nhanh, trình chiếu rõ, bài mẫu sẵn, tự tạo bài từ một bài hát | Laptop nối máy chiếu 720p hoặc TV |
| **Tổ chuyên môn / Sở** | Người thẩm định | Thông tin học liệu đầy đủ, đúng chương trình, rõ bản quyền | Máy tính văn phòng |
| **Phụ huynh** (về sau) | Xem con làm gì | Xem và nghe bài con làm, ảnh để chia sẻ | Điện thoại |

**Môi trường thực tế:**
- Lớp học ồn, nhiều trẻ cùng chạm.
- Máy chiếu độ phân giải thấp.
- Mạng trường không ổn định.
- Máy tính trường cấu hình yếu.
- iPad đang gạt nút im lặng.
- Giáo viên dạy 3 khối cùng lúc.

---

## 4. Nguyên tắc sản phẩm & thiết kế

1. **Ít chữ, nhiều hình.**
   - Màn hình chính không có câu hướng dẫn nào.
   - Chỉ dùng biểu tượng kèm nhãn tối đa 2 chữ.
   - Giải thích nằm trong chú thích (tooltip), bảng bên (side panel) hoặc hướng dẫn lần đầu.
2. **Chỉ hiện cái cần lúc này** (hiện dần theo nhu cầu, progressive disclosure):
   - Luôn hiện: cái chính.
   - Một chạm: cái phụ.
   - Tự xuất hiện: cái theo ngữ cảnh, ví dụ thùng rác chỉ hiện khi đang kéo.
   - Phần còn lại nằm trong bảng bên.
3. **Học bằng tay.** Trẻ tự ghép từng thành phần của bản nhạc. Thiếu gì thì mảnh đó tự nhún nhảy gợi ý, không hiện chữ báo lỗi.
4. **Màu nốt là ngôn ngữ chung.** Đô đỏ, Rê cam, Mi vàng, Fa xanh lá, Son xanh ngọc, La xanh dương, Si tím. Bộ màu này dùng ở mọi nơi: hạt, nốt, phím đàn, hiệu ứng.
5. **Vừa tay trẻ em.**
   - Vùng chạm tối thiểu 56px cho thao tác chính.
   - Luôn có cả kéo thả và chạm để đặt.
   - Luôn hoàn tác được.
   - Thao tác xoá phải xác nhận bằng hình.
6. **Vui nhưng không rối.**
   - Có trang trí hoa lá cành và nốt nhạc bay.
   - Trang trí không bao giờ che khuông nhạc hay làm giảm độ tương phản.
   - Tôn trọng chế độ giảm chuyển động của máy (reduced motion).
7. **Không cần mạng là mặc định.** Mọi tính năng lõi chạy không cần mạng. AI chỉ là phần thêm, khi không có mạng thì tự ẩn.
8. **Đúng nhạc lý trước, đẹp sau.** Logic âm nhạc thuần tuý, có test, tách khỏi giao diện.
9. **Cùng một gia đình.** Phong cách ấm áp như app Thư viện Âm nhạc 4.0: giấy kem, đỏ lễ hội, Quicksand / Be Vietnam Pro. Dùng logo Team cô Thúy. Tươi sáng và thoáng hơn.

---

## 5. Bản đồ trải nghiệm

### 5.1 Các "không gian" (đích)
```
                        ┌─────────────────────────────┐
                        │   Màn chào (lần đầu)        │  logo lớn · chọn lớp 1/2/3 · 3 bong bóng hướng dẫn
                        └──────────────┬──────────────┘
                                       ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ Thanh trên: logo · Lớp 1 | Lớp 2 | Lớp 3 · [Bật tiếng?] · ☰ bảng bên    │
├───────────────┬──────────────────────────────────────────────────────────┤
│ HỘP BÚT       │  TRANG SÁNG TẠO (chiếm phần lớn màn hình)                │
│ [Ghép]        │   ô gợi ý ghép → dòng nhạc → khóa Son → số chỉ nhịp →   │
│ [Nốt]         │   ô nhịp → nốt · lớp vẽ trang trí phía sau khuông       │
│ [Vẽ]          │   ▶ nút Phát tròn lớn · thanh công cụ nổi theo ngữ cảnh │
├───────────────┴──────────────────────────────────────────────────────────┤
│ ĐÀN CẦU VỒNG (thu gọn được; tự mở khi phát hoặc ghi)                     │
└──────────────────────────────────────────────────────────────────────────┘
          Bảng bên (trượt từ phải): Các trang · Bài hát · Cách chơi · Thông tin học liệu · Cài đặt
```

| Không gian | Làm gì | Trạng thái |
|---|---|---|
| **Vở sáng tạo** | Ghép khuông, đặt nốt, nghe lại, lưu trang | v1 xong; v2 (ghép mảnh, giao diện mới) đang làm |
| **Đàn cầu vồng** | Chơi tự do, ghi từ đàn vào vở, sáng theo khi phát | v1 xong; v2 tối ưu hiệu năng, phóng to quãng tám, đổi tiếng nhạc cụ |
| **Bút vẽ & đũa thần** | Vẽ, đóng dấu sticker; AI biến nét vẽ nguệch ngoạc thành hình đẹp | Đã có thiết kế (N5) |
| **Bài hát → bảng chơi** | Giáo viên đưa bài vào; hệ thống tạo bảng chơi theo, xếp câu nhạc, bảng hạt màu | Đã nghiên cứu (N7–N9) |
| **Thư viện trang & bài** | Trang của em, bài mẫu, xuất/nhập, in, ảnh PNG | v1 có; v2 đưa vào bảng bên |
| **Góc giáo viên** (về sau) | Soạn bài, duyệt kết quả AI, giao bài cho lớp | Ý tưởng |

### 5.2 Ba cấp độ
| | Lớp 1: Chuỗi hạt nhạc | Lớp 2: Khuông nhạc | Lớp 3: Nhạc sĩ nhí |
|---|---|---|---|
| Mảnh ghép | Sợi dây (4 ô nhịp × 2 hạt; tối đa 2 sợi) | Dòng nhạc, khóa Son, số chỉ nhịp 2/4, vạch kết thúc | Như Lớp 2, thêm 3/4 |
| Nốt | 8 hạt màu Đô…Đô cao (Đô cao có chấm phía trên) | Nốt đen, nốt trắng, dấu lặng đen | Thêm nốt móc đơn (nối dây theo cặp) |
| Tầm âm | C4–C5 | C4–C5 | C4–G5 |
| Phách | Hoa đỏ = phách mạnh, hoa vàng = phách nhẹ | Vạch nhịp tự hiện khi đặt số chỉ nhịp | Như Lớp 2 |

### 5.3 Các tầng thông tin (đích v2)
| Tầng | Chứa gì | Khi nào thấy |
|---|---|---|
| 1. Luôn hiện | Chọn lớp, hộp bút, trang sáng tạo, nút Phát, đàn | Luôn luôn |
| 2. Một chạm | Hoàn tác/làm lại, ghi từ đàn, nhịp máy, lặp, tốc độ (rùa ↔ thỏ), màu nốt, âm lượng | Nút biểu tượng kèm chú thích |
| 3. Theo ngữ cảnh | Thùng rác khi đang kéo; thanh công cụ nhỏ cạnh nốt đang chọn; ô gợi ý ghép | Khi cần |
| 4. Bảng bên | Các trang, bài hát, cách chơi, thông tin học liệu, cài đặt, phím tắt | Mở bằng ☰ |
| 5. Lần đầu | Màn chào và bong bóng hướng dẫn | Một lần; mở lại được trong bảng bên |

### 5.4 Tiện ích nhỏ (QoL) đã thống nhất
- **Tốc độ:** 3 mức sẵn (rùa / vừa / thỏ) và thanh trượt chỉnh tinh.
- **Phát nhạc:** đếm vào 1 ô nhịp trước khi phát; phát từ ô nhịp đang chọn; lặp lại một đoạn A–B.
- **Âm thanh:** chọn tiếng (piano, hộp nhạc, mộc cầm / t'rưng, sáo); âm lượng chung và âm lượng nhịp máy.
- **Màn hình:** toàn màn hình cho máy chiếu, phóng to/thu nhỏ khuông, chế độ tương phản cao.
- **Chỉnh sửa:** sao chép/nhân đôi ô nhịp; chạm nốt để nghe; dịch giọng cả trang.
- **Lưu và chia sẻ:** dấu "đã lưu"; xuất ảnh PNG; bảng phím tắt.
- **Đàn:**
  - Phóng to theo 1, 1½, 2 hoặc 3 quãng tám, có bản đồ nhỏ để nhảy nhanh giữa các quãng.
  - Có nút pedal ngân.
  - Hiện bong bóng tên nốt khi bấm.

---

## 6. Ngôn ngữ thiết kế

**Phong cách đã chốt (theo 3 mockup của chủ dự án, `docs/reference/mockups/`):** "sổ vẽ màu nước trên đồng cỏ", gồm:
- Trời màu nước, đồng cỏ hoa dại, bướm bay.
- Huy hiệu chim hoạ mi bằng nỉ đỏ làm linh vật.
- Chọn lớp bằng các tab kiểu bìa hồ sơ.
- Hộp bút gỗ có bản lề, ba ngăn Ghép · Nốt · Vẽ.
- Sổ vẽ gáy lò xo làm trung tâm màn hình, nút Phát tròn đỏ ở góc trang.
- Đàn cầu vồng màu pastel trong hộp gỗ.
- Màn chào có ba khung tranh gỗ.
- Mảnh ghép khuông nhạc trông như miếng ghép jigsaw.

Tên nốt theo SGK: Đô Rê Mi **Pha** Son La Si. Chi tiết ở `docs/redesign-v2.md` (Addendum C).

| Thành phần | Quy ước |
|---|---|
| **Màu nốt** | Đô #e53935 · Rê #fb8c00 · Mi #fdd835 (chữ tối) · Fa #43a047 · Son #00acc1 · La #1e88e5 · Si #8e24aa |
| **Màu thương hiệu** | Đỏ lễ hội #c93b2b (gờ #8f2418), hổ phách phụ, giấy kem #fffdf8, viền ấm #e1d1b7 (token lấy từ app Thư viện Âm nhạc 4.0, xem `docs/reference/theme-tokens.css`) |
| **Chữ** | Quicksand (tiêu đề), Be Vietnam Pro (nội dung), có dấu tiếng Việt, nhúng sẵn woff2, giấy phép SIL OFL |
| **Hình khối** | Bo góc 20/14/tròn hẳn; nút nổi có gờ dưới; thẻ giấy có bóng mềm |
| **Chiều sâu** | Nền trời hoặc vườn pastel; quyển vở nổi có bóng; các nút phụ dạng chip giấy hoặc kính |
| **Trang trí** | Hoa lá cành viền quyển vở; hoa nở khi ghép; bướm hoặc chim thỉnh thoảng bay ngang; cánh hoa và nốt nhạc khi hoàn thành bài. Tất cả là SVG tự vẽ |
| **Chuyển động** | Dùng framer-motion và CSS transform; nảy khi đặt; sáng và nhún khi phát; nốt bay lên từ phím đàn; lật trang khi đổi lớp; luôn tôn trọng chế độ giảm chuyển động |
| **Biểu tượng** | lucide-react hoặc SVG tự vẽ; luôn có chú thích và nhãn cho trình đọc màn hình (aria-label) |
| **Logo** | Huy hiệu tròn "Team cô Thúy" (`apps/web/src/shared/assets/brand/`): thanh trên ~44px, màn chào cỡ lớn, biểu tượng tab, đầu trang in |
| **Thứ tự lớp chồng** | nền và trang trí → giấy → lớp vẽ → khuông và mảnh ghép → nốt → lớp tương tác (ô gợi ý, đang chọn) → chú thích và hộp bật lên → bảng bên và hộp thoại → thông báo và hiệu ứng ăn mừng |

---

## 7. Kiến trúc kỹ thuật

### 7.1 Hiện tại (sau N4)
- React 19, TypeScript, Vite, Tailwind v4. Build ra **một file** `apps/web/dist/index.html` khoảng 1,4 MB (đã nhúng tranh), chạy không cần mạng.
- Đã là monorepo Bun (xem `docs/architecture.md` và `AGENTS.md`): `packages/contracts` (định dạng lưu, DTO), `packages/core` (logic nhạc thuần, dàn trang khuông), `apps/web` (chia lớp FSD), `apps/api` (chỉ `/api/health`).
- Có 177 unit test + 40 e2e. Lưu trang bằng localStorage, định dạng có số phiên bản.

### 7.2 Đích: monorepo sạch theo chuẩn `~/ielst-v2`
```
vonhac/
├─ architecture.yml          # các vòng phụ thuộc và luật import, kiểm tự động bằng dependency-cruiser
├─ AGENTS.md                 # luật cho người và agent
├─ docs/  (VISION.md · frontend/DESIGN.md · runbooks/ · roadmap.md)
├─ packages/
│  ├─ contracts/             # schema: Page, Song, Doodle API (zod), định dạng lưu có phiên bản
│  └─ core/                  # logic nhạc thuần: cao độ, khuông, ô nhịp, timeline, bộ đơn giản hoá bài hát
├─ apps/
│  ├─ web/                   # React, chia lớp app → pages → widgets → features → entities → shared
│  │                         # build 2 kiểu: (a) một file offline để nộp kho, (b) bản online có AI
│  └─ api/                   # Bun + Hono: /api/health, /api/doodle (gọi LiteLLM), sau này /api/songs
└─ services/
   └─ transcriber/           # (về sau) Python trên GPU: tách giọng → ra nốt → bắt phách → MusicXML
```
**Luật:**
- `packages/core` thuần tuý: không I/O, không dùng framework, không đọc đồng hồ hay số ngẫu nhiên.
- `apps/web` chỉ import từ `contracts` và `core`.
- Chỉ `apps/api` được gọi mạng.
- Một lệnh `bun run check` chạy lần lượt: lint, typecheck, depcheck, unit test, e2e.

### 7.3 Hạ tầng (Proxmox, quản lý bằng nestops)
```
Trình duyệt ──https──▶ Cloudflare Tunnel (LXC 30003 ingress-dmz)
                         └─▶ LXC 30023 "vonhac" (dmz, port 3000)
                               ├─ phục vụ apps/web
                               └─ /api/doodle ──▶ LXC 30010 llm-router (LiteLLM :4000)
                                                     └─▶ llama.cpp qwen4-35b-a3b (vision) trên GPU
```
- **Tạo máy:** commit 3 dòng vào repo `nest-design` (máy, sao lưu, route). Control tự tạo LXC, sao lưu và DNS `vonhac.hoangnh.online`.
- **Mở kết nối AI:** thêm một dòng firewall trên 30010, chỉ cho CT 30023 gọi cổng 4000 (chủ hệ thống đã duyệt).
- **Bảo vệ:** khoá LiteLLM chỉ nằm trên server; app tự giới hạn tần suất và kích thước ảnh; không lưu ảnh.
- **App amnhac (30022) là sản phẩm khác, không đụng tới.**

### 7.4 Dữ liệu
| Đối tượng | Nội dung | Lưu ở đâu |
|---|---|---|
| **Page** | Cấp độ, tiêu đề, cấu trúc đã ghép (dòng, khóa, số chỉ nhịp, vạch kết thúc), các ô nhịp, nét vẽ và sticker, phiên bản | localStorage; file .json; về sau đồng bộ lên server |
| **Song** | Nốt, nhịp, câu nhạc, lời, các phiên bản theo cấp độ, nguồn/tác giả, trạng thái duyệt của giáo viên | Đóng gói sẵn (bài dân ca) hoặc lưu riêng từng giáo viên |
| **Settings** | Tiếng nhạc cụ, âm lượng, chế độ hiển thị, đã xem hướng dẫn | localStorage |

---

## 8. AI trong hệ thống

| Tính năng | AI làm gì | AI KHÔNG làm gì |
|---|---|---|
| **Đũa thần** | Nhận nét vẽ nguệch ngoạc và chọn **1 nhãn trong thư viện sticker của mình**; nét vẽ biến thành sticker đẹp, giữ màu và kích thước em vẽ. Thử thực tế với Qwen 4 cục bộ: đúng, khoảng 0,15 giây mỗi lần | Không sinh ảnh tự do, không lưu ảnh, không nhận dữ liệu gì khác ngoài nét vẽ |
| **Bài hát → bảng chơi** | Từ file MusicXML/MIDI/ABC (hoặc mp3 về sau): rút giai điệu, đơn giản hoá cho trẻ, tạo bảng chơi | Không tự quyết nốt khi chưa có giáo viên duyệt; không đọc nốt từ ảnh bằng LLM (chỉ đọc tên bài và lời); không tạo bài từ tên bài hát |
| **Đọc ảnh trang nhạc** (về sau) | Audiveris đọc nốt; LLM đọc tên bài, tác giả, lời | Không dùng kết quả khi chưa được duyệt |

**Quy trình chung:**
1. AI tạo bản nháp, có đánh dấu chỗ không chắc.
2. Giáo viên xem bản gốc bên cạnh bản đơn giản hoá và sửa.
3. Giáo viên duyệt.
4. Học sinh mới được dùng.

**Pipeline "bài hát → bảng chơi"** (theo nghiên cứu 11/12/2026):
1. **Nhập bài:**
   - MusicXML, MIDI hoặc ABC: chạy ngay trên trình duyệt, không cần mạng (MVP).
   - mp3: server dùng GPU 2080 Ti. Tách giọng bằng RoFormer, ra nốt bằng SOME, Basic Pitch hoặc VocalParse, bắt phách bằng Beat This, rồi xuất MusicXML. Sẽ chạy thử trên 20 bài trước khi chọn model.
   - Ảnh bản nhạc: Audiveris, chạy thành dịch vụ riêng vì giấy phép AGPL.
2. **Đơn giản hoá cho trẻ** (thuần, trong `packages/core`):
   - Dò giọng rồi chuyển về Đô trưởng (hoặc La thứ).
   - Gói vào tầm C4–G5, chỉ phím trắng; nốt thăng giáng được đưa về phím trắng gần nhất và gắn cờ để giáo viên xem.
   - Lượng tử hoá trường độ về móc đơn, nốt đen, nốt trắng.
   - Đổi 4/4 thành 2/4; chia câu nhạc 2–4 ô nhịp.
   - Mỗi âm tiết lời ứng với một nốt.
   - Tạo phiên bản riêng cho từng lớp.
3. **Ba bảng chơi đề xuất:**
   - **Chơi theo trên đàn cầu vồng:** nốt rơi xuống phím, có chế độ chờ bấm đúng mới đi tiếp.
   - **Xếp hình câu nhạc:** nghe rồi xếp lại các câu cho đúng thứ tự, sau đó hát/chơi nhại từng câu.
   - **Bảng hạt màu Lớp 1.**

---

## 9. Tuân thủ: học liệu số, bản quyền, quyền riêng tư

- **Thông tin học liệu** (hộp ⓘ, theo đúng mục II.1 của công văn):
  - Tên, môn, lớp, chủ đề, tác giả.
  - Yêu cầu cần đạt: bản nháp, giáo viên đối chiếu với CT GDPT 2018.
  - Hướng dẫn cho giáo viên và học sinh, thiết bị cần có.
  - Nguồn và bản quyền.
  - Ghi nhận dùng AI.
- **Bản quyền:**
  - Hình vẽ tự vẽ bằng code; âm thanh tự tổng hợp; font giấy phép OFL; logo của trường.
  - Bài mẫu do nhóm tự soạn hoặc là dân ca (thường dùng tự do).
  - Bài hát SGK phần lớn của nhạc sĩ còn sống: chỉ lưu riêng cho từng giáo viên, ghi rõ tác giả, giới hạn trong lớp.
  - Cần hỏi ý kiến pháp lý về Điều 25 Luật SHTT và Nghị định 17/2023 trước khi chia sẻ ra toàn trường.
- **Quyền riêng tư** (Nghị định 13/2023):
  - Không tài khoản trẻ em; không thu dữ liệu cá nhân.
  - Ảnh vẽ và file âm thanh chỉ xử lý trên server của trường/chủ hệ thống, xoá ngay sau khi xử lý, không ghi log.
- **AI:** mọi nội dung AI hỗ trợ đều được giáo viên kiểm tra; ghi nhận trong thông tin học liệu.

---

## 10. Lộ trình & trạng thái

| Bước | Nội dung | Trạng thái |
|---|---|---|
| N1 | Nền tảng: đàn 3 quãng tám, âm thanh, logic nhạc, test | ✅ xong, đã kiểm tra |
| N2 | Vở sáng tạo v1: 3 cấp độ, phát nhạc đồng bộ, lưu, in, thông tin học liệu | ✅ xong, đã kiểm tra |
| N3 | Thiết kế lại v2:<br>• ít chữ, nhiều tầng<br>• trang trắng ghép mảnh, hộp bút<br>• đàn cầu vồng tối ưu, thu gọn được<br>• hoa lá cành, tiện ích nhỏ<br>• bộ test e2e | 🔄 đang làm |
| N4 | Tái cấu trúc thành monorepo sạch theo chuẩn ielst-v2 (không đổi hành vi) | ⏭ tiếp theo |
| N5 | Bút vẽ, sticker, đũa thần AI và `apps/api` | sau N4 |
| N6 | Triển khai `vonhac.hoangnh.online` qua nestops (LXC 30023, firewall tới LiteLLM) | sau N5 |
| N7 | Bài hát → bảng chơi (MVP không cần mạng): nhập MusicXML/MIDI/ABC, đơn giản hoá, giáo viên duyệt, 3 bảng chơi, 5–10 bài dân ca | sau N6 |
| N8 | Nhận nốt từ file mp3 trên GPU (sau khi chạy thử 20 bài) | về sau |
| N9 | Đọc bản nhạc từ ảnh (Audiveris) | về sau |
| — | Nộp kho học liệu Đợt 2 | trước 15/4/2027 |

---

## 11. Câu hỏi mở cho người thiết kế

1. ~~Phong cách minh hoạ~~ → **đã chốt:** sổ vẽ màu nước trên đồng cỏ (theo mockup).
2. ~~Linh vật~~ → **đã chốt:** chim hoạ mi trên huy hiệu nỉ đỏ. Logo Team cô Thúy đặt ở màn chào, bảng bên, thông tin học liệu và bản in.
3. ~~Kiểu mảnh ghép~~ → **đã chốt:** miếng ghép jigsaw; ghép xong thì liền thành một khuông.
4. **Máy tính bảng đặt dọc:** máy ngang thì hộp bút ở cạnh trái (theo mockup); máy dọc thì đặt ở cạnh dưới hay thu gọn thành ngăn kéo? (đề xuất: ngăn kéo từ cạnh dưới)
5. **Khen thưởng:** sao, huy hiệu, sticker sưu tầm? Có bảng thành tích của lớp không? Hiện chưa có tài khoản nên chỉ lưu trên máy.
6. **Góc giáo viên:** tách hẳn thành chế độ giáo viên (khoá bằng PIN) hay để chung trong bảng bên?
7. **Âm thanh:** chỉ dùng âm tổng hợp (nhẹ, không vướng bản quyền), hay thêm mẫu thu thật có giấy phép CC (hay hơn nhưng file nặng hơn)?
8. **Tên gọi chính thức và nhận diện:** "Vở Nhạc Sáng Tạo" đã chốt chưa, có cần logo riêng ngoài logo Team cô Thúy không?

---

## 12. Tài liệu tham chiếu

| Tài liệu | Đường dẫn |
|---|---|
| Đặc tả v1 | `docs/spec.md` |
| Bản thiết kế lại v2 (và Addendum A: ghép mảnh; Addendum B: bút vẽ và AI) | `docs/redesign-v2.md` |
| Lộ trình chi tiết | `docs/roadmap.md` |
| Token và ảnh app gốc | `docs/reference/` |
| Ảnh chụp màn hình các bản | `docs/screens/` |
| Logo | `apps/web/src/shared/assets/brand/` |
| Công văn 6633/SGDĐT | `~/Downloads/9.2026. Xay dung kho hoc lieu so dung chung.signed.pdf` (thiếu Phụ lục 1–5) |
| Tư liệu ý tưởng ban đầu | `~/Downloads/tài liệu làm piano số.docx` |
| Chuẩn cấu trúc mã | `~/ielst-v2` (architecture.yml, AGENTS.md, docs/frontend/DESIGN.md) |
| App cùng gia đình | https://amnhac.hoangnh.online (LXC 30022, sản phẩm khác) |
