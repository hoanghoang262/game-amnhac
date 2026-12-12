import { type ReactNode, useRef, useState } from 'react'

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  /** CSS width, e.g. "120px". */
  width?: string
  align?: 'left' | 'right' | 'center'
  /** Makes the column sortable (header becomes a button with aria-sort). */
  sort?: (a: T, b: T) => number
}

interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  caption: string
  /** Click / Enter / Space on a row. Rows then form ONE tab stop; Up/Down/Home/End move between them. */
  onRowClick?: (row: T) => void
  /** The row that is open (marked `aria-current`, also the tab stop). */
  selectedKey?: string | null
  empty?: ReactNode
  loading?: boolean
}

/** Dense table. Clickable rows use a roving tab stop (not aria-selected, rows are plain rows). */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  onRowClick,
  selectedKey,
  empty,
  loading,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const refs = useRef<(HTMLTableRowElement | null)[]>([])
  const col = sort ? columns.find((c) => c.key === sort.key) : undefined
  const shown =
    col?.sort && sort ? [...rows].sort((a, b) => (col.sort?.(a, b) ?? 0) * sort.dir) : rows
  if (!loading && shown.length === 0 && empty) return <>{empty}</>
  const stop = Math.max(
    0,
    shown.findIndex((r) => rowKey(r) === selectedKey),
  )
  const focusRow = (i: number) => refs.current[Math.max(0, Math.min(shown.length - 1, i))]?.focus()
  return (
    <div className="sh-table-wrap" aria-busy={loading || undefined}>
      <table className="sh-table">
        <caption className="sr-only">{caption}</caption>
        <colgroup>
          {columns.map((c) => (
            <col key={c.key} style={c.width ? { width: c.width } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                style={{ textAlign: c.align ?? 'left' }}
                aria-sort={
                  sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined
                }
              >
                {c.sort ? (
                  <button
                    type="button"
                    className="sh-sortbtn"
                    onClick={() =>
                      setSort((s) =>
                        s?.key === c.key
                          ? { key: c.key, dir: s.dir === 1 ? -1 : 1 }
                          : { key: c.key, dir: 1 },
                      )
                    }
                  >
                    {c.header}
                    <span aria-hidden="true">
                      {sort?.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ' ↕'}
                    </span>
                  </button>
                ) : (
                  c.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: 6 }, (_, i) => (
                <tr key={`sk-${i.toString()}`} className="sh-skel-row">
                  {columns.map((c) => (
                    <td key={c.key}>
                      <span className="sh-skel" />
                    </td>
                  ))}
                </tr>
              ))
            : shown.map((row, i) => {
                const k = rowKey(row)
                return (
                  <tr
                    key={k}
                    ref={(el) => {
                      refs.current[i] = el
                    }}
                    aria-current={selectedKey === k ? 'true' : undefined}
                    data-selected={selectedKey === k ? 'true' : undefined}
                    data-clickable={onRowClick ? 'true' : undefined}
                    tabIndex={onRowClick ? (i === stop ? 0 : -1) : undefined}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    onKeyDown={
                      onRowClick
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') onRowClick(row)
                            else if (e.key === 'ArrowDown') focusRow(i + 1)
                            else if (e.key === 'ArrowUp') focusRow(i - 1)
                            else if (e.key === 'Home') focusRow(0)
                            else if (e.key === 'End') focusRow(shown.length - 1)
                            else return
                            e.preventDefault()
                          }
                        : undefined
                    }
                  >
                    {columns.map((c) => (
                      <td key={c.key} style={{ textAlign: c.align ?? 'left' }}>
                        {c.render(row)}
                      </td>
                    ))}
                  </tr>
                )
              })}
        </tbody>
      </table>
    </div>
  )
}
