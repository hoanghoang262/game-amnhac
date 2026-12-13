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
  onClearRecent?: () => void
}

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M3.2 4.5h9.6M6.2 4.5V3.1a.9.9 0 0 1 .9-.9h1.8a.9.9 0 0 1 .9.9v1.4M4.6 4.5l.6 8.3a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.6-8.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Interactive right feedback card when `Bộ gõ` (Percussion) is selected.
 * Displays a matching header strip, an animated illustrated medallion of the struck
 * instrument with expanding ripple rings, Vietnamese name + sound word, and recent hit trail.
 */
export function LiveBeatStage({
  lastHit,
  activePercs,
  recentHits,
  onClearRecent,
}: LiveBeatStageProps) {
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
      <div className="fp-stage-head">
        <div className="fp-stage-head-left">
          <span className="fp-stage-dot" aria-hidden="true" />
          <span className="fp-stage-title">Sân khấu gõ nhịp trực tiếp</span>
          {activeMeta && lastHit && (
            <span
              key={`beat-pill-${lastHit.seq}`}
              className="fp-stage-live-pill"
              aria-live="polite"
            >
              Vừa gõ: {activeMeta.label}
            </span>
          )}
        </div>

        {onClearRecent && (
          <button
            type="button"
            className="fp-stage-clear-btn"
            aria-label="Xoá chuỗi nhịp vừa gõ"
            disabled={recentHits.length === 0 && !lastHit}
            onClick={onClearRecent}
          >
            <TrashIcon />
            <span>Xoá</span>
          </button>
        )}
      </div>

      <div className="fp-beat-body">
        <div className="fp-beat-hero" aria-live="polite">
          {activeMeta && lastHit ? (
            <>
              <div key={lastHit.seq} className="fp-beat-medallion">
                <span className="fp-beat-ring fp-beat-ring-1" aria-hidden="true" />
                <span className="fp-beat-ring fp-beat-ring-2" aria-hidden="true" />
                <span className="fp-beat-disc">
                  <InstrumentArt id={activeMeta.id} size={58} />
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
                <InstrumentArt id="trong" size={50} />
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
                    <InstrumentArt id={hit.id} size={24} />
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
      </div>
    </section>
  )
}
