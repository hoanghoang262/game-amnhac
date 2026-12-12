# vonhac · Vở nhạc sáng tạo

Công cụ âm nhạc cho cô giáo dạy **lớp 1, 2, 3**, dùng trên laptop và chiếu lên tivi của lớp. Các em lên đặt nốt như xếp lego, gõ tiết tấu; cả lớp nghe bản nhạc cùng đàn piano cầu vồng và nhạc cụ gõ. Không cần đăng nhập, không cần mạng: `bun run build` tạo ra một tệp `index.html` duy nhất.

*English:* vonhac is an offline classroom music tool for Vietnamese primary grades 1 to 3. The teacher places notes and rhythm hits on a staff, the class hears the melody with a percussion "band" and a rainbow piano. It builds to one self-contained HTML file; it comes with a few public-domain example pieces.

![vonhac](docs/screens/v4-song-1920x1080.png)

## Phát triển / Development

```bash
export PATH="$HOME/.bun/bin:$PATH"
bun install
bun run dev            # web dev server (vite)
bun run check          # lint + typecheck + depcheck + unit tests
bun run build          # single-file offline app -> apps/web/dist/index.html
bun run e2e            # build, then Playwright on the classroom tool
bun run e2e:parked     # parked notebook prototype + platform shells
bun run dev:api        # API dev server (port 4000)
```

Quy tắc kiến trúc và hướng dẫn chi tiết nằm trong [AGENTS.md](AGENTS.md) và thư mục [docs/](docs/) (bắt đầu từ `docs/architecture.md`, `docs/design/classroom-tool.md`, `docs/roadmap.md`). Bản quyền bên thứ ba: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
