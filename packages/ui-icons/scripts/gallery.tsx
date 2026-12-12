/** Renders every icon into docs/frontend/icon-gallery.html (static, offline). Run: bun scripts/gallery.tsx */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import { ICONS, Icon, type IconGroup, type IconName } from '../src/index'

const out = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../docs/frontend/icon-gallery.html',
)
const groups: Array<[IconGroup, string]> = [
  ['teacher', 'Giáo viên (24px là cỡ chính)'],
  ['student', 'Học sinh (48px là cỡ chính)'],
  ['status', 'Trạng thái'],
  ['tv', 'TV lớp học'],
  ['instruments', 'Nhạc cụ (gõ nhịp, giai điệu)'],
]
const names = Object.keys(ICONS) as IconName[]

const svg = (name: IconName, size: number, tone: 'ink' | 'on-dark' | 'note' = 'ink') =>
  renderToStaticMarkup(<Icon name={name} size={size} tone={tone} />)

const rows = (group: IconGroup) =>
  names
    .filter((n) => ICONS[n].group === group)
    .map(
      (n) => `<tr>
  <th><b>${ICONS[n].label}</b><code>${n}</code></th>
  <td class="cream">${svg(n, 24)}${svg(n, 32)}${svg(n, 48)}</td>
  <td class="white">${svg(n, 24)}</td>
  <td class="big">${svg(n, 72)}</td>
  <td class="dark">${svg(n, 24, 'on-dark')}${svg(n, 48, 'on-dark')}</td>
  <td class="teal">${svg(n, 24, 'on-dark')}${svg(n, 48, 'on-dark')}</td>
  <td class="note">${svg(n, 24, 'note')}${svg(n, 48, 'note')}</td>
</tr>`,
    )
    .join('\n')

const html = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>Bộ biểu tượng Vở Nhạc Sáng Tạo</title>
<style>
body{margin:0;padding:24px 32px;background:#f7efdc;color:#4a3426;font:14px/1.3 system-ui,sans-serif}
h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:28px 0 8px}
p{margin:0 0 8px;opacity:.75}
table{border-collapse:separate;border-spacing:6px;width:100%}
thead th{font-size:11px;font-weight:600;text-align:left;opacity:.7;padding:0 6px}
th{text-align:left;width:150px;font-weight:400}th b{display:block}code{font-size:11px;opacity:.6}
td{padding:8px 12px;border-radius:12px;white-space:nowrap}
td svg{vertical-align:middle;margin-right:10px}
td.cream{background:#fbf3e0}td.white{background:#fff;width:60px}td.big{background:#fffaf0;width:90px}
td.dark{background:#3a2a22}td.teal{background:#00897b}td.note{background:#fff6dd}
</style></head><body>
<h1>Bộ biểu tượng — Vở Nhạc Sáng Tạo</h1>
<p>${names.length} biểu tượng. Cột: giấy kem 24/32/48 · trắng 24 · 72 phóng to · nền tối · nền màu (on-dark) · tone note.</p>
${groups
  .map(
    ([g, title]) => `<h2>${title}</h2>
<table><thead><tr><th></th><th>giấy kem 24 / 32 / 48</th><th>trắng 24</th><th>72</th><th>on-dark (tối)</th><th>on-dark (màu)</th><th>note</th></tr></thead><tbody>
${rows(g)}
</tbody></table>`,
  )
  .join('\n')}
</body></html>`

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, html)
console.log(`wrote ${out}`)
