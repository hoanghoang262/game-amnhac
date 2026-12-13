import { MIDI_C4, noteColor, noteInk, noteNameWithOctave } from '@vonhac/core'
import { type CSSProperties, type ReactNode, type RefObject, useId } from 'react'
import {
  type FullLabelMode,
  type FullOctaveWindow,
  formatFullKeyLabel,
  formatKeyboardZoneRange,
  midiToKeyCap,
} from './keyboardMap'

export interface DanBauSurfaceProps {
  surfaceRef: RefObject<HTMLDivElement | null>
  win: FullOctaveWindow
  labelMode: FullLabelMode
  activeMidis: readonly number[]
  lastNote: { midi: number; seq: number } | null
  keyFocusOctave?: number
  showKeyHints?: boolean
  keyZoneLabel?: string
  bezelControls?: ReactNode
}

/**
 * Authentic Vietnamese Đàn Bầu (Monochord) surface:
 * Lacquered wooden soundbox + curved flexible bamboo rod (`vòi đàn`) + golden gourd resonator
 * (`bầu cộng hưởng`) + gleaming taut horizontal string that plucks & vibrates visually
 * + tactile rainbow pitch frets along the string (`Đô..Đô cao`).
 */
export function DanBauSurface({
  surfaceRef,
  win,
  labelMode,
  activeMidis,
  lastNote,
  keyFocusOctave = win.startOctave,
  showKeyHints = true,
  keyZoneLabel,
  bezelControls,
}: DanBauSurfaceProps) {
  const uid = useId().replace(/:/g, '')
  const zoneText = keyZoneLabel ?? formatKeyboardZoneRange(keyFocusOctave, win)
  const isVibrating = activeMidis.length > 0
  const latestActiveMidi = activeMidis.at(-1)
  const activeColor =
    latestActiveMidi !== undefined
      ? (noteColor(latestActiveMidi) ?? '#ffd166')
      : lastNote
        ? (noteColor(lastNote.midi) ?? '#ffd166')
        : '#ffd166'

  return (
    <section
      className="fp-case fp-case-danbau"
      data-surface="dan-bau"
      data-vibrating={isVibrating ? 'true' : undefined}
      aria-label="Đàn bầu Việt Nam"
      style={{ ['--db-glow' as string]: activeColor } as CSSProperties}
    >
      <div className="fp-case-bar">
        <div className="fp-case-bar-left">
          <span className="fp-bezel-rivet" aria-hidden="true" />
          <span className="fp-case-title">Đàn bầu · Việt Nam</span>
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

      <div className="fp-db-body">
        {/* Left: Curved flexible bamboo rod + golden gourd resonator (bầu cộng hưởng) */}
        <div className="fp-db-headstock" aria-hidden="true">
          <svg
            className="fp-db-gourd-svg"
            viewBox="0 0 96 184"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <radialGradient id={`db-gourd-${uid}`} cx="38%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#ffecaa" />
                <stop offset="65%" stopColor="#d99632" />
                <stop offset="100%" stopColor="#7f4c0c" />
              </radialGradient>
              <linearGradient id={`db-rod-${uid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f3d68b" />
                <stop offset="55%" stopColor="#c78a32" />
                <stop offset="100%" stopColor="#7c4e12" />
              </linearGradient>
            </defs>
            {/* Base socket on the lacquered soundbox */}
            <rect
              x="24"
              y="138"
              width="28"
              height="24"
              rx="6"
              fill="#471d0a"
              stroke="#c89444"
              strokeWidth="1.6"
            />
            {/* Curved flexible bamboo rod (vòi đàn) */}
            <path
              className="fp-db-rod"
              d="M38 148 C30 108 32 52 54 24"
              fill="none"
              stroke={`url(#db-rod-${uid})`}
              strokeWidth="8"
              strokeLinecap="round"
            />
            <path
              d="M36 146 C29 108 31 53 52 26"
              fill="none"
              stroke="#fff4cf"
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity="0.55"
            />
            {/* Gourd resonator (bầu cộng hưởng) */}
            <ellipse
              className="fp-db-gourd"
              cx="45"
              cy="64"
              rx="24"
              ry="21"
              fill={`url(#db-gourd-${uid})`}
              stroke="#6c3c08"
              strokeWidth="2.2"
            />
            <ellipse cx="52" cy="64" rx="11" ry="13" fill="#4a2606" opacity="0.68" />
            <ellipse cx="54" cy="64" rx="6" ry="8" fill="#261102" opacity="0.7" />
            {/* Brass ferrule at string anchor */}
            <circle cx="55" cy="24" r="5.5" fill="#f2c45a" stroke="#6c3c08" strokeWidth="1.5" />
            {/* Connecting string lead into fret deck */}
            <line x1="59" y1="24" x2="96" y2="30" stroke="#f7f2e8" strokeWidth="2.4" />
          </svg>
        </div>

        {/* Right: Lacquered soundbox with gleaming taut horizontal string + tactile rainbow frets */}
        <div className="fp-db-deck">
          {/* Taut horizontal string + GPU-animated harmonic vibration shimmer */}
          <div className="fp-db-string-track" aria-hidden="true">
            <span className="fp-db-string-core" />
            <span
              key={lastNote ? `w1-${lastNote.seq}` : 'w1-idle'}
              className="fp-db-string-wave fp-db-string-wave-a"
              data-pluck={lastNote ? 'true' : undefined}
            />
            <span
              key={lastNote ? `w2-${lastNote.seq}` : 'w2-idle'}
              className="fp-db-string-wave fp-db-string-wave-b"
              data-pluck={lastNote ? 'true' : undefined}
            />
            <span className="fp-db-bridge" />
          </div>

          <div
            ref={surfaceRef}
            className="fp-db-frets"
            role="group"
            aria-label="Phím cao độ đàn bầu"
            onContextMenu={(e) => e.preventDefault()}
          >
            {win.whites.map((k) => {
              const cap = showKeyHints ? midiToKeyCap(k.midi, keyFocusOctave) : null
              const color = noteColor(k.midi) ?? '#e53935'
              const ink = noteInk(k.midi)
              return (
                <div
                  key={k.midi}
                  className="fp-db-fret"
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
                    } as CSSProperties
                  }
                >
                  {/* Pluck node glowing right on the string line */}
                  <span className="fp-db-pluck-node" aria-hidden="true" />
                  {/* Tactile rainbow fret cushion */}
                  <div className="fp-db-fret-pad">
                    {cap && (
                      <span className="fp-db-cap" aria-hidden="true">
                        {cap}
                      </span>
                    )}
                    {k.midi === MIDI_C4 && <span className="fp-mid-dot" aria-hidden="true" />}
                    <span className="fp-db-name">{formatFullKeyLabel(k.midi, labelMode)}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
