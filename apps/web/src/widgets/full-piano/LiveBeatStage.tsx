import type { PercId } from '@vonhac/contracts'
import type { CSSProperties } from 'react'
import { InstrumentArt } from '@/shared/ui'
import { percIdToMeta } from './keyboardMap'

export interface PercHitRecord {
  readonly id: PercId
  readonly seq: number
}

export interface LiveBeatStageProps {
  lastHit: PercHitRecord | null
  activePercs: readonly PercId[]
  recentHits: readonly PercHitRecord[]
}

/**
 * Interactive middle feedback stage when `Bộ gõ` (Percussion) is selected.
 * Displays an animated illustrated medallion of the struck instrument, expanding ripple rings,
 * Vietnamese name + sound word, and a recent rhythm hit trail.
 */
export function LiveBeatStage({ lastHit, activePercs, recentHits }: LiveBeatStageProps) {
  const activeMeta = lastHit ? percIdToMeta(lastHit.id) : null
  const stageStyle = activeMeta
    ? ({
        ['--beat-accent' as string]: activeMeta.accentColor,
        ['--beat-tint' as string]: activeMeta.tintBg,
        ['--beat-rim' as string]: activeMeta.rimColor,
      } as CSSProperties)
    : undefined

  return (
    <section
      className="fp-stage fp-beat-stage"
      aria-label="Sân khấu gõ nhịp trực tiếp"
      style={stageStyle}
    >
      <div className="fp-beat-hero" aria-live="polite">
        {activeMeta && lastHit ? (
          <>
            <div key={lastHit.seq} className="fp-beat-medallion">
              <span className="fp-beat-ring fp-beat-ring-1" aria-hidden="true" />
              <span className="fp-beat-ring fp-beat-ring-2" aria-hidden="true" />
              <span className="fp-beat-disc">
                <InstrumentArt id={activeMeta.id} size={68} />
              </span>
            </div>
            <div key={`lbl-${lastHit.seq}`} className="fp-beat-readout">
              <span className="fp-beat-word">{activeMeta.soundWord}</span>
              <strong className="fp-beat-name">{activeMeta.label}</strong>
              {activePercs.length > 1 && (
                <span className="fp-beat-combo">Gõ cùng lúc {activePercs.length} nhạc cụ</span>
              )}
            </div>
          </>
        ) : (
          <div className="fp-beat-empty">
            <span className="fp-beat-empty-art" aria-hidden="true">
              <InstrumentArt id="trong" size={56} />
            </span>
            <div className="fp-beat-empty-copy">
              <strong className="fp-empty-title">Chạm mặt trống để gõ nhịp!</strong>
              <span className="fp-empty-hint">Chạm nhiều mặt cùng lúc hoặc bấm phím 1 – 7</span>
            </div>
          </div>
        )}
      </div>

      <div className="fp-beat-trail-panel">
        <span className="fp-beat-trail-title">Nhịp vừa gõ</span>
        {recentHits.length > 0 ? (
          <ol className="fp-beat-trail" aria-label="Chuỗi nhịp vừa gõ">
            {recentHits.map((hit, idx) => {
              const meta = percIdToMeta(hit.id)
              const isLatest = idx === recentHits.length - 1
              return (
                <li
                  key={hit.seq}
                  className="fp-beat-trail-item"
                  data-latest={isLatest ? 'true' : undefined}
                  style={
                    {
                      ['--trail-accent' as string]: meta.accentColor,
                      ['--trail-tint' as string]: meta.tintBg,
                    } as CSSProperties
                  }
                >
                  <InstrumentArt id={hit.id} size={26} />
                  <span className="fp-beat-trail-label">{meta.label}</span>
                </li>
              )
            })}
          </ol>
        ) : (
          <div className="fp-beat-trail-empty">
            <span className="fp-beat-dot" aria-hidden="true" />
            <span className="fp-beat-dot" aria-hidden="true" />
            <span className="fp-beat-dot" aria-hidden="true" />
            <span className="fp-beat-dot" aria-hidden="true" />
          </div>
        )}
      </div>
    </section>
  )
}
