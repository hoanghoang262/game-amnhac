import { MIDI_C4, noteColor, noteNameWithOctave } from '@vonhac/core'
import { type CSSProperties, type ReactNode, type RefObject, useId } from 'react'
import {
  type FullLabelMode,
  type FullOctaveWindow,
  formatFullKeyLabel,
  formatKeyboardZoneRange,
  graduatedRatio,
  midiToKeyCap,
} from './keyboardMap'

export interface XylophoneSurfaceProps {
  surfaceRef: RefObject<HTMLDivElement | null>
  win: FullOctaveWindow
  labelMode: FullLabelMode
  keyFocusOctave?: number
  showKeyHints?: boolean
  keyZoneLabel?: string
  bezelControls?: ReactNode
}

/**
 * Authentic wooden Xylophone ("Mộc cầm") surface:
 * Trapezoidal wooden resonator frame with graduated rainbow hardwood bars
 * (longest low note on the left to shortest high note on the right),
 * brass mounting pins, and tactile mallet-strike feedback.
 */
export function XylophoneSurface({
  surfaceRef,
  win,
  labelMode,
  keyFocusOctave = win.startOctave,
  showKeyHints = true,
  keyZoneLabel,
  bezelControls,
}: XylophoneSurfaceProps) {
  const uid = useId().replace(/:/g, '')
  const railGradId = `xylo-rail-${uid}`
  const count = win.whites.length
  const zoneText = keyZoneLabel ?? formatKeyboardZoneRange(keyFocusOctave, win)

  return (
    <section
      className="fp-case fp-case-xylophone"
      data-surface="xylophone"
      aria-label="Mộc cầm cầu vồng"
    >
      <div className="fp-case-bar">
        <div className="fp-case-bar-left">
          <span className="fp-bezel-rivet" aria-hidden="true" />
          <span className="fp-case-title">Mộc cầm · Gỗ cầu vồng</span>
          {showKeyHints && (
            <span className="fp-key-zone-pill" data-focus-octave={keyFocusOctave}>
              Phím máy tính: {zoneText} (Z / X đổi quãng)
            </span>
          )}
        </div>
        <div className="fp-case-bar-right">
          {bezelControls ?? <span className="fp-case-range">{win.rangeLabel}</span>}
          <span className="fp-bezel-rivet" aria-hidden="true" />
        </div>
      </div>

      <div className="fp-xylo-stage">
        {/* Trapezoidal wooden resonator cradle & felt strips */}
        <svg
          className="fp-xylo-frame-svg"
          viewBox="0 0 1000 220"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={railGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9c5b28" />
              <stop offset="50%" stopColor="#6f3b14" />
              <stop offset="100%" stopColor="#4c250a" />
            </linearGradient>
          </defs>
          {/* Tapered upper and lower hardwood rails */}
          <polygon points="10,24 990,54 990,74 10,48" fill={`url(#${railGradId})`} />
          <polygon points="10,194 990,164 990,184 10,214" fill={`url(#${railGradId})`} />
          {/* Soft crimson resonator felt cushions */}
          <polygon points="14,34 986,62 986,68 14,42" fill="#b72b21" opacity="0.82" />
          <polygon points="14,200 986,172 986,178 14,206" fill="#b72b21" opacity="0.82" />
          {/* End cross braces */}
          <rect x="8" y="24" width="16" height="190" rx="6" fill="#5b2f0e" />
          <rect x="976" y="54" width="16" height="130" rx="6" fill="#5b2f0e" />
        </svg>

        <div
          ref={surfaceRef}
          className="fp-xylo-bars"
          role="group"
          aria-label="Thanh gỗ mộc cầm"
          onContextMenu={(e) => e.preventDefault()}
        >
          {win.whites.map((k, idx) => {
            const cap = showKeyHints ? midiToKeyCap(k.midi, keyFocusOctave) : null
            const heightPct = graduatedRatio(idx, count, 62, 100)
            const color = noteColor(k.midi) ?? '#e53935'
            return (
              <div
                key={k.midi}
                className="fp-xylo-bar"
                data-midi={k.midi}
                data-mid-c={k.midi === MIDI_C4 ? 'true' : undefined}
                data-key-zone={cap ? 'true' : undefined}
                role="button"
                tabIndex={-1}
                aria-label={noteNameWithOctave(k.midi, 'solfege')}
                style={
                  {
                    ['--key' as string]: color,
                    ['--bar-h' as string]: `${heightPct.toFixed(1)}%`,
                  } as CSSProperties
                }
              >
                <span className="fp-xylo-pin fp-xylo-pin-top" aria-hidden="true" />
                <span className="fp-xylo-strike" aria-hidden="true" />
                <div className="fp-xylo-center">
                  {cap && (
                    <span className="fp-xylo-cap" aria-hidden="true">
                      {cap}
                    </span>
                  )}
                  {k.midi === MIDI_C4 && <span className="fp-mid-dot" aria-hidden="true" />}
                  <span className="fp-xylo-name">{formatFullKeyLabel(k.midi, labelMode)}</span>
                </div>
                <span className="fp-xylo-pin fp-xylo-pin-bot" aria-hidden="true" />
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
