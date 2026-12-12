import { LEVELS, parsePageJson, serializePage } from '@vonhac/core'
import { useRef, useState } from 'react'
import { actions, toPage, useApp } from '@/entities/page'
import { showToast } from '@/shared/lib/toast'
import { Button, ConfirmDialog, Dialog } from '@/shared/ui'
import { EXAMPLES } from './examples'
import { sortedPages } from './library'
import {
  deleteSaved,
  newBlankPage,
  openPage,
  openSaved,
  renameSaved,
  useLibrary,
} from './persistence'

function slug(title: string): string {
  const s = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return s || 'trang-nhac'
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const dateFmt = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

interface Props {
  onClose: () => void
  onPrint: () => void
}

/** "Các trang": saved pages, new page, rename, delete, examples, export / import, print. */
export function PagesPanel({ onClose, onPrint }: Props) {
  const lib = useLibrary()
  const currentId = useApp((s) => s.pageId)
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null)
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const pages = sortedPages(lib)

  const close = () => {
    setError(null)
    onClose()
  }

  const onImport = async (f: File | undefined) => {
    if (!f) return
    setError(null)
    if (f.size > 2_000_000)
      return setError('Tệp quá lớn. Hãy chọn tệp .json do Vở nhạc sáng tạo xuất ra.')
    const text = await f.text()
    const r = parsePageJson(text)
    if (!r.ok) return setError(`Chưa mở được tệp "${f.name}". ${r.error}`)
    openPage(r.page, true)
    showToast(`Đã mở "${r.page.title}".`)
    close()
  }

  return (
    <>
      <div>
        <div className="grid gap-5">
          <section>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h3 className="m-0 text-lg font-bold text-(--ink-primary)">Trang của em</h3>
              <Button
                size="sm"
                className="ml-auto"
                onClick={() => {
                  newBlankPage()
                  close()
                }}
              >
                + Trang mới
              </Button>
            </div>
            {pages.length === 0 ? (
              <p className="m-0 rounded-2xl bg-(--surface-well) p-3 text-sm">
                Chưa có trang nào được lưu. Vở tự lưu mỗi khi em thay đổi, nên em cứ sáng tác nhé!
              </p>
            ) : (
              <ul className="m-0 grid list-none gap-2 p-0">
                {pages.map((p) =>
                  p.broken ? (
                    <li key={p.id} className="page-row" data-broken="true">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold text-(--ink-primary)">
                          {p.title} <span className="badge">trang lỗi</span>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="neutral"
                        onClick={() =>
                          download(`${slug(p.title)}.json`, JSON.stringify(p.data ?? null))
                        }
                      >
                        Xuất tệp
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setDeleting({ id: p.id, title: p.title })}
                      >
                        Xoá
                      </Button>
                    </li>
                  ) : (
                    <li key={p.id} className="page-row" data-current={p.id === currentId}>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold text-(--ink-primary)">
                          {p.title} {p.id === currentId && <span className="badge">đang mở</span>}
                        </div>
                        <div className="text-sm text-(--ink-muted)">
                          {LEVELS[p.level].name} · {dateFmt.format(p.updatedAt)}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="neutral"
                        onClick={() => {
                          if (openSaved(p.id)) close()
                          else setError('Không mở được trang này.')
                        }}
                      >
                        Mở
                      </Button>
                      <Button
                        size="sm"
                        variant="neutral"
                        onClick={() => setRenaming({ id: p.id, title: p.title })}
                      >
                        Đổi tên
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setDeleting({ id: p.id, title: p.title })}
                      >
                        Xoá
                      </Button>
                    </li>
                  ),
                )}
              </ul>
            )}
          </section>

          <section>
            <h3 className="m-0 mb-2 text-lg font-bold text-(--ink-primary)">Bài mẫu</h3>
            <ul className="m-0 grid list-none gap-2 p-0">
              {EXAMPLES.map((e) => (
                <li key={e.id} className="page-row">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-(--ink-primary)">{e.page.title}</div>
                    <div className="text-sm text-(--ink-muted)">{e.blurb}</div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      openPage(e.page, false)
                      close()
                    }}
                  >
                    Mở bài mẫu
                  </Button>
                </li>
              ))}
            </ul>
            <p className="m-0 mt-2 text-sm text-(--ink-muted)">
              Bài mẫu không bị ghi đè: khi em sửa, vở sẽ lưu thành một trang mới của em.
            </p>
          </section>

          <section>
            <h3 className="m-0 mb-2 text-lg font-bold text-(--ink-primary)">
              Lưu thành tệp, mở tệp, in
            </h3>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="neutral"
                onClick={() => {
                  const s = actions.getState()
                  download(`${slug(s.title)}.json`, serializePage(toPage(s)))
                }}
              >
                Xuất tệp .json
              </Button>
              <Button size="sm" variant="neutral" onClick={() => file.current?.click()}>
                Mở tệp .json
              </Button>
              <Button
                size="sm"
                variant="neutral"
                onClick={() => {
                  close()
                  setTimeout(onPrint, 150)
                }}
              >
                In trang
              </Button>
              <input
                ref={file}
                type="file"
                accept=".json,application/json"
                hidden
                data-testid="import-file"
                onChange={(e) => {
                  void onImport(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
            {error && (
              <p
                role="alert"
                className="m-0 mt-3 rounded-2xl bg-(--color-danger-tint) p-3 font-semibold text-(--topic-ink)"
              >
                {error}
              </p>
            )}
          </section>
        </div>
      </div>

      <Dialog
        open={renaming !== null}
        title="Đổi tên trang"
        onClose={() => setRenaming(null)}
        actions={
          <>
            <Button variant="neutral" onClick={() => setRenaming(null)}>
              Huỷ
            </Button>
            <Button
              onClick={() => {
                if (renaming?.title.trim()) renameSaved(renaming.id, renaming.title)
                setRenaming(null)
              }}
            >
              Lưu tên
            </Button>
          </>
        }
      >
        <input
          className="title-input w-full"
          data-autofocus
          aria-label="Tên mới"
          value={renaming?.title ?? ''}
          maxLength={80}
          onChange={(e) => setRenaming((r) => (r ? { ...r, title: e.target.value } : r))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && renaming?.title.trim()) {
              e.preventDefault()
              e.stopPropagation()
              renameSaved(renaming.id, renaming.title)
              setRenaming(null)
            }
          }}
        />
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        title="Xoá trang này?"
        message={`Trang "${deleting?.title ?? ''}" sẽ bị xoá khỏi máy này. Việc này không hoàn tác được.`}
        confirmLabel="Xoá trang"
        danger
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) deleteSaved(deleting.id)
          setDeleting(null)
        }}
      />
    </>
  )
}
