# Icon set (`@vonhac/ui-icons`)

Contract: [docs/contracts/icons.md](../contracts/icons.md). Gallery: [icon-gallery.html](icon-gallery.html), screenshots `docs/screens/p0-icons-*.png`.
Regenerate both with `cd packages/ui-icons && bun run gallery` (headless Chromium from `~/.cache/ms-playwright`, override with `CHROMIUM_PATH`).

## Use
```tsx
import { Icon, ICONS } from '@vonhac/ui-icons'
<Icon name="phat" size={48} title="Phát" />   // title => role=img + accessible name
<Icon name="xoa" tone="on-dark" />             // no title => aria-hidden (decorative)
```
`tone`: `ink` (default, brown pencil + pastel fills), `on-dark` (cream pencil, soft cream wash, for dark or coloured chips), `note` (stronger fills, darker ink). `ICONS[name]` gives `label`, `keywords`, `group` (tooltips, search, gallery). Colour comes from the icon, not CSS `color`.

## Style rules
- 24x24 viewBox, content inside 2px safe padding; the same shapes serve 24px (teacher) and 48px (kids, TV).
- Ink: warm dark brown `#4a3426`, stroke 1.75 at 24px (scales with size), round caps and joins, no filters.
- Hand feel is baked into the path data (slightly uneven corners and curves, no perfect circles/rects). Never use SVG filters (blur at 24px, slow).
- One or two soft fills from the note palette (Đô, Rê, Mi, Pha, Son, La, Si), drawn first and nudged by (0.55, 0.65) grid units so they sit off the outline like colouring. Fills carry meaning only together with shape, never alone.
- Solid ink shapes (`solid: true`) only for tiny details (black keys, beams, pupils).
- Music icons are musically correct (real eighth note and beamed pair, metronome, keyboard, record dot, turtle and rabbit for speed).
- `compact` art: `toc-do` and `lop-hoc` have a simplified drawing used at size <= 28 (24px); the full drawing is used above.
- Mirrored pairs use `flip: true` (lam-lai from hoan-tac, buoc-truoc from buoc-tiep, xuong is len flipped vertically); tilted tools use `transform`.

## Add an icon
1. Add the name to `docs/contracts/icons.md` (contract first).
2. Add `m(group, 'Nhãn', ...keywords)` to `src/meta.ts`.
3. Add its `IconArt` (`fills` + `ink`) to the group file in `src/art/`. Helpers `star`, `gear`, `blob` live in `src/art/helpers.ts`.
4. `bun run gallery`, look at 24px and 48px, then `bun run check` (tests enforce art, label, keywords, uniqueness).

## Icons

### teacher
| Name | Label |
|---|---|
| `tong-quan` | Tổng quan |
| `lop-hoc` | Lớp học |
| `tiet-hoc` | Tiết học |
| `bai-tap` | Bài tập |
| `kho-bai-hat` | Kho bài hát |
| `hoc-lieu` | Học liệu |
| `cai-dat` | Cài đặt |
| `dang-xuat` | Đăng xuất |
| `tim-kiem` | Tìm kiếm |
| `them` | Thêm |
| `sua` | Sửa |
| `xoa` | Xoá |
| `in` | In |
| `qr` | Mã QR |
| `sao-chep` | Sao chép |
| `tai-xuong` | Tải xuống |
| `tai-len` | Tải lên |
| `loc` | Lọc |
| `lich` | Hạn nộp |
| `thong-bao` | Thông báo |
| `hoc-sinh` | Học sinh |
| `nhan-xet` | Nhận xét |
| `day-bai` | Đẩy bài |
| `len` | Lên |
| `xuong` | Xuống |
| `keo-tha` | Kéo thả |
| `dong` | Đóng |

### student
| Name | Label |
|---|---|
| `ghep` | Ghép |
| `not-nhac` | Nốt |
| `ve` | Vẽ |
| `dan` | Đàn |
| `nghe` | Nghe |
| `phat` | Phát |
| `dung` | Dừng |
| `hoan-tac` | Hoàn tác |
| `lam-lai` | Làm lại |
| `nhip-may` | Nhịp máy |
| `lap-lai` | Lặp lại |
| `toc-do` | Tốc độ |
| `am-luong` | Âm lượng |
| `ghi-am` | Ghi từ đàn |
| `dua-than` | Đũa thần |
| `hinh-dan` | Hình dán |
| `tay` | Tẩy |
| `menu` | Menu |
| `bo-suu-tap` | Bộ sưu tập |
| `bai-hat` | Bài hát |
| `trang-chu` | Trang chính |
| `goi-y` | Gợi ý |
| `quay-lai` | Quay lại |

### status
| Name | Label |
|---|---|
| `chua-lam` | Chưa làm |
| `da-nop` | Đã nộp |
| `da-xem` | Cô đã xem |
| `sao` | Sao |
| `khoa` | Khoá |
| `mo-khoa` | Mở khoá |
| `canh-bao` | Cần chú ý |
| `xong` | Hoàn thành |

### tv
| Name | Label |
|---|---|
| `toan-man-hinh` | Toàn màn hình |
| `chieu-tv` | Chiếu lên TV |
| `doi` | Đội |
| `dong-ho` | Đồng hồ |
| `buoc-tiep` | Bước tiếp |
| `buoc-truoc` | Bước trước |
| `goi-lop` | Gọi cả lớp |
| `phong-toi` | Phòng tối |

### instruments
| Name | Label |
|---|---|
| `trong` | Trống |
| `thanh-phach` | Thanh phách |
| `song-loan` | Song loan |
| `triangle` | Kẻng tam giác |
| `tambourine` | Trống lắc |
| `vo-tay` | Vỗ tay |
| `giam-chan` | Giậm chân |
| `sao-truc` | Sáo |
| `moc-cam` | Mộc cầm |
| `dan-bau` | Đàn bầu |

Credits: all geometry is original; metaphors (gear, funnel, trash) are common conventions.
