import { MIDI_C4, noteColor, noteInk, noteNameWithOctave } from '@vonhac/core'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import {
  type FullLabelMode,
  type FullOctaveWindow,
  formatFullKeyLabel,
  formatKeyboardZoneRange,
  graduatedRatio,
  midiToKeyCap,
} from './keyboardMap'

export interface FluteSurfaceProps {
  surfaceRef: RefObject<HTMLDivElement | null>
  win: FullOctaveWindow
  labelMode: FullLabelMode
  keyFocusOctave?: number
  showKeyHints?: boolean
  keyZoneLabel?: string
  bezelControls?: ReactNode
}

/**
 * Authentic Vietnamese Bamboo Flute Pipes ("Sáo trúc") surface:
 * Graduated golden bamboo segments with authentic node rings, woven rattan cords across the pipes,
 * rainbow pitch bands with solfège labels, and warm golden breath-shimmer glow at each mouthpiece.
 */
export function FluteSurface({
  surfaceRef,
  win,
  labelMode,
  keyFocusOctave = win.startOctave,
  showKeyHints = true,
  keyZoneLabel,
  bezelControls,
}: FluteSurfaceProps) {
  const count = win.whites.length
  const zoneText = keyZoneLabel ?? formatKeyboardZoneRange(keyFocusOctave, win)

  return (
    <section className="fp-case fp-case-sao" data-surface="sao" aria-label="Sáo trúc đồng quê">
      <div className="fp-case-bar">
        <div className="fp-case-bar-left">
          <span className="fp-bezel-rivet" aria-hidden="true" />
          <span className="fp-case-title">Sáo trúc · Đồng quê</span>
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

      <div className="fp-sao-stage">
        {/* Horizontal woven rattan binding cords across all bamboo pipes */}
        <span className="fp-sao-cord fp-sao-cord-top" aria-hidden="true" />
        <span className="fp-sao-cord fp-sao-cord-bot" aria-hidden="true" />

        <div
          ref={surfaceRef}
          className="fp-sao-pipes"
          role="group"
          aria-label="Dàn ống sáo trúc"
          onContextMenu={(e) => e.preventDefault()}
        >
          {win.whites.map((k, idx) => {
            const cap = showKeyHints ? midiToKeyCap(k.midi, keyFocusOctave) : null
            const heightPct = graduatedRatio(idx, count, 58, 100)
            const color = noteColor(k.midi) ?? '#e53935'
            const ink = noteInk(k.midi)
            return (
              <div
                key={k.midi}
                className="fp-sao-pipe"
                data-midi={k.midi}
                data-mid-c={k.midi === MIDI_C4 ? 'true' : undefined}
                data-key-zone={cap ? 'true' : undefined}
                role="button"
                tabIndex={-1}
                aria-label={noteNameWithOctave(k.midi, 'solfege')}
                style={
                  {
                    ['--key' as string]: color,
                    ['--key-ink' as string]: ink,
                    ['--pipe-h' as string]: `${heightPct.toFixed(1)}%`,
                  } as CSSProperties
                }
              >
                {/* Golden breath shimmer glow at mouthpiece */}
                <span className="fp-sao-breath" aria-hidden="true" />
                {/* Dark hollow bamboo mouthpiece rim */}
                <span className="fp-sao-mouth" aria-hidden="true" />
                {/* Bamboo node joints */}
                <span className="fp-sao-node fp-sao-node-1" aria-hidden="true" />
                <span className="fp-sao-node fp-sao-node-2" aria-hidden="true" />
                {/* Rainbow pitch color band + label */}
                <div className="fp-sao-band">
                  {k.midi === MIDI_C4 && <span className="fp-mid-dot" aria-hidden="true" />}
                  <span className="fp-sao-name">{formatFullKeyLabel(k.midi, labelMode)}</span>
                </div>
                {cap && (
                  <span className="fp-sao-cap" aria-hidden="true">
                    {cap}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
