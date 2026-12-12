# Icon contract (fixed before P0a/P0b run in parallel)

Package: `@vonhac/ui-icons` at `packages/ui-icons` (workspace package, React allowed — it is a UI package, not ring 0).
API:
```ts
export type IconName = /* union of the names below */;
export function Icon(props: { name: IconName; size?: 24 | 32 | 48 | number; title?: string; className?: string; tone?: 'ink' | 'on-dark' | 'note' }): JSX.Element;
export const ICONS: Record<IconName, { label: string; keywords: string[]; group: 'teacher' | 'student' | 'status' | 'tv' | 'instruments' }>;
```
`title` → accessible name (role="img"); without title the icon is aria-hidden (decorative).

Names (kebab-case; label = Vietnamese tooltip):
teacher: tong-quan (Tổng quan), lop-hoc (Lớp học), tiet-hoc (Tiết học), bai-tap (Bài tập), kho-bai-hat (Kho bài hát), hoc-lieu (Học liệu), cai-dat (Cài đặt), dang-xuat (Đăng xuất), tim-kiem (Tìm kiếm), them (Thêm), sua (Sửa), xoa (Xoá), in (In), qr (Mã QR), sao-chep (Sao chép), tai-xuong (Tải xuống), tai-len (Tải lên), loc (Lọc), lich (Hạn nộp), thong-bao (Thông báo), hoc-sinh (Học sinh), nhan-xet (Nhận xét), day-bai (Đẩy bài), len (Lên), xuong (Xuống), keo-tha (Kéo thả), dong (Đóng)
student: ghep (Ghép), not-nhac (Nốt), ve (Vẽ), dan (Đàn), nghe (Nghe), phat (Phát), dung (Dừng), hoan-tac (Hoàn tác), lam-lai (Làm lại), nhip-may (Nhịp máy), lap-lai (Lặp lại), toc-do (Tốc độ), am-luong (Âm lượng), ghi-am (Ghi từ đàn), dua-than (Đũa thần), hinh-dan (Hình dán), tay (Tẩy), menu (Menu), bo-suu-tap (Bộ sưu tập), bai-hat (Bài hát), trang-chu (Trang chính), goi-y (Gợi ý), quay-lai (Quay lại)
status: chua-lam (Chưa làm), da-nop (Đã nộp), da-xem (Cô đã xem), sao (Sao), khoa (Khoá), mo-khoa (Mở khoá), canh-bao (Cần chú ý), xong (Hoàn thành)
tv: toan-man-hinh (Toàn màn hình), chieu-tv (Chiếu lên TV), doi (Đội), dong-ho (Đồng hồ), buoc-tiep (Bước tiếp), buoc-truoc (Bước trước), goi-lop (Gọi cả lớp), phong-toi (Phòng tối)
instruments: trong (Trống), thanh-phach (Thanh phách), song-loan (Song loan), triangle (Kẻng tam giác), tambourine (Trống lắc), vo-tay (Vỗ tay), giam-chan (Giậm chân), sao-truc (Sáo), moc-cam (Mộc cầm), dan-bau (Đàn bầu)

Added in P0a follow-up: day-bai, len, xuong, keo-tha, dong (teacher), goi-y (student). `Icon` picks a simplified drawing at size <= 28 for toc-do and lop-hoc.
Also added: quay-lai (student), phong-toi (tv).
Added for the classroom tool rhythm rows: the `instruments` group (percussion ids equal the app's PercId values, so `<Icon name={percId}>` works); `sao-truc`, `moc-cam`, `dan-bau` are melody instruments for the sound picker.
