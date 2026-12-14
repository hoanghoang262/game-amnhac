import type { PercId } from '@vonhac/contracts'
import { type CSSProperties, useEffect, useRef } from 'react'
import { InstrumentArt } from '@/shared/ui'
import { PERCUSSION_PADS } from './keyboardMap'

export interface PercussionPadsProps {
  activePercs: readonly PercId[]
  onPadPress: (id: PercId, source: string) => void
  onPadRelease: (source: string) => void
}

/**
 * 8 large tactile illustrated percussion pads ("Bộ gõ lớp học"):
 * Supports simultaneous multi-touch drumming + keyboard keys 1–8.
 * Symmetric 4×2 grid on desktop & landscape tablets, 2×4 grid on narrow portrait screens.
 */
export function PercussionPads({ activePercs, onPadPress, onPadRelease }: PercussionPadsProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const onPressRef = useRef(onPadPress)
  onPressRef.current = onPadPress
  const onReleaseRef = useRef(onPadRelease)
  onReleaseRef.current = onPadRelease

  useEffect(() => {
    const gridEl = gridRef.current
    if (!gridEl) return

    const activePointers = new Set<number>()

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const pad = (e.target as HTMLElement).closest<HTMLElement>('[data-perc]')
      if (!pad || !gridEl.contains(pad)) return
      const percId = pad.dataset.perc as PercId | undefined
      if (!percId) return
      e.preventDefault()
      activePointers.add(e.pointerId)
      onPressRef.current(percId, `p${e.pointerId}`)
    }

    const onPointerEnd = (e: PointerEvent) => {
      if (!activePointers.delete(e.pointerId)) return
      onReleaseRef.current(`p${e.pointerId}`)
    }

    const releaseAll = () => {
      for (const pid of activePointers) {
        onReleaseRef.current(`p${pid}`)
      }
      activePointers.clear()
    }

    gridEl.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointerup', onPointerEnd)
    window.addEventListener('pointercancel', onPointerEnd)
    window.addEventListener('blur', releaseAll)

    return () => {
      gridEl.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerup', onPointerEnd)
      window.removeEventListener('pointercancel', onPointerEnd)
      window.removeEventListener('blur', releaseAll)
      releaseAll()
    }
  }, [])

  const activeSet = new Set(activePercs)

  return (
    <section className="fp-case fp-case-perc" data-surface="percussion" aria-label="Bộ gõ lớp học">
      <div className="fp-case-bar">
        <div className="fp-case-bar-left">
          <span className="fp-bezel-rivet" aria-hidden="true" />
          <span className="fp-case-title">Bộ gõ · Lớp học</span>
        </div>
        <div className="fp-case-bar-right">
          <span className="fp-case-range">Chạm nhiều mặt trống hoặc bấm phím 1 – 8</span>
          <span className="fp-bezel-rivet" aria-hidden="true" />
        </div>
      </div>

      <div
        ref={gridRef}
        className="fp-perc-grid"
        role="group"
        aria-label="Tám mặt gõ nhạc cụ"
        onContextMenu={(e) => e.preventDefault()}
      >
        {PERCUSSION_PADS.map((pad, idx) => {
          const isDown = activeSet.has(pad.id)
          return (
            <div
              key={pad.id}
              className="fp-perc-pad"
              data-perc={pad.id}
              data-row={idx < 4 ? 'top' : 'bottom'}
              data-down={isDown ? 'true' : undefined}
              role="button"
              tabIndex={-1}
              aria-label={`${pad.label} (phím ${pad.keyCap})`}
              style={
                {
                  ['--pad-accent' as string]: pad.accentColor,
                  ['--pad-tint' as string]: pad.tintBg,
                  ['--pad-rim' as string]: pad.rimColor,
                } as CSSProperties
              }
            >
              <span className="fp-perc-ring" aria-hidden="true" />
              <span className="fp-perc-cap" aria-hidden="true">
                {pad.keyCap}
              </span>
              <span className="fp-perc-art" aria-hidden="true">
                <InstrumentArt id={pad.id} size={46} />
              </span>
              <span className="fp-perc-label">{pad.label}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}
