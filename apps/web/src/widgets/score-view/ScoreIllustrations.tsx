import type { PercId } from '@vonhac/contracts'
import { ART, kodalyHandForMidi } from '@/shared/assets/art'
import { InstrumentArt } from '@/shared/ui'

export function BlankStaffIllustration() {
  return (
    <div className="sv-blank-hero" aria-hidden="true">
      <div className="sv-blank-mascot-halo">
        <img
          src={ART.v10MascotNote}
          alt=""
          width={92}
          height={92}
          className="sv-blank-mascot"
          decoding="async"
        />
      </div>
      <div className="sv-blank-icons">
        <span className="sv-blank-mini-staff">
          <svg width="46" height="28" viewBox="0 0 46 28" aria-hidden="true">
            {[4, 9, 14, 19, 24].map((y) => (
              <line key={y} x1="3" x2="43" y1={y} y2={y} stroke="#0284c7" strokeWidth="1.45" />
            ))}
          </svg>
        </span>
        <span className="sv-blank-plus">+</span>
        <span className="sv-blank-inst-pill">
          <InstrumentArt id="piano" size={24} />
        </span>
        <span className="sv-blank-inst-pill">
          <InstrumentArt id="sao" size={24} />
        </span>
        <span className="sv-blank-inst-pill">
          <InstrumentArt id="trong" size={24} />
        </span>
      </div>
    </div>
  )
}

/** Delicate colorful Vietnamese elementary textbook watercolor-style meadow + singing bird footer. */
export function TextbookFooterIllustration() {
  return (
    <div className="sv-textbook-footer" aria-hidden="true">
      <svg
        className="sv-textbook-footer-svg"
        viewBox="0 0 1200 76"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 54 C 180 28, 370 66, 590 46 C 820 24, 1020 58, 1200 36 L 1200 76 L 0 76 Z"
          fill="#e7f7df"
          opacity="0.72"
        />
        <path
          d="M0 64 C 240 44, 460 72, 720 54 C 940 38, 1090 62, 1200 50 L 1200 76 L 0 76 Z"
          fill="#d3f0c4"
          opacity="0.78"
        />
      </svg>
      <div className="sv-footer-scenery">
        <svg
          className="sv-footer-flowers"
          viewBox="0 0 140 42"
          width="124"
          height="38"
          aria-hidden="true"
        >
          <path
            d="M22 40 Q20 26 16 18M22 40 Q24 25 29 16"
            stroke="#4d9e3f"
            strokeWidth="2"
            fill="none"
          />
          <circle cx="16" cy="17" r="5.5" fill="#fb7185" />
          <circle cx="16" cy="17" r="2.1" fill="#fde047" />
          <circle cx="29" cy="15" r="5" fill="#38bdf8" />
          <circle cx="29" cy="15" r="2" fill="#fef08a" />
          <path d="M72 40 Q70 28 67 21" stroke="#4d9e3f" strokeWidth="1.9" fill="none" />
          <circle cx="67" cy="19" r="4.8" fill="#facc15" />
          <circle cx="67" cy="19" r="1.9" fill="#ea580c" />
        </svg>

        <div className="sv-footer-bird-wrap">
          <svg
            className="sv-footer-notes"
            viewBox="0 0 44 28"
            width="38"
            height="24"
            aria-hidden="true"
          >
            <g fill="#0284c7" opacity="0.82">
              <ellipse cx="10" cy="20" rx="3.4" ry="2.4" transform="rotate(-22 10 20)" />
              <path d="M12.8 19.5V8l10-2.5v11.5" stroke="#0284c7" strokeWidth="1.8" fill="none" />
              <ellipse cx="20" cy="17.5" rx="3.4" ry="2.4" transform="rotate(-22 20 17.5)" />
            </g>
          </svg>
          <svg
            className="sv-footer-bird"
            viewBox="0 0 56 44"
            width="46"
            height="36"
            aria-hidden="true"
          >
            <ellipse
              cx="27"
              cy="25"
              rx="13"
              ry="10.5"
              fill="#38bdf8"
              stroke="#0369a1"
              strokeWidth="1.5"
            />
            <ellipse cx="29" cy="28" rx="8.5" ry="6" fill="#e0f2fe" />
            <path d="M15 24 C8 20, 7 28, 15 29 Z" fill="#0284c7" />
            <path d="M21 23 C24 18, 31 19, 28 26 Z" fill="#0ea5e9" />
            <circle cx="34" cy="21.5" r="2" fill="#1e293b" />
            <circle cx="34.6" cy="20.9" r="0.7" fill="#ffffff" />
            <path
              d="M39.5 22 L46 20.5 L40.5 25 Z"
              fill="#f59e0b"
              stroke="#b45309"
              strokeWidth="1"
            />
            <path
              d="M24 35 L22 41M30 35 L31 41"
              stroke="#b45309"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </div>
  )
}

/** Illustrated transparent SGK Page 22 Kodály Solfège Hand Sign below pitched notes. */
export function KodalyHandGlyph({ midi, x, y }: { midi: number; x: number; y: number }) {
  const spec = kodalyHandForMidi(midi)
  const w = 46
  const h = 35.8
  return (
    <g
      className="kodaly-hand-g"
      data-hand-sign={spec.stickerKind}
      transform={`translate(${x} ${y})`}
      pointerEvents="none"
    >
      <image
        href={spec.imgUrl}
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        preserveAspectRatio="xMidYMid meet"
      />
    </g>
  )
}

/**
 * Rich, shaded textbook percussion beat icon rendered cleanly below struck rhythm beats (SGK p.22/28).
 * Reuses the studio-grade `<InstrumentArt />` illustration at crisp virtual units (default 28px)
 * positioned by its top edge (`topY`) so drumsticks/rims NEVER pierce the rhythm notehead above.
 */
export function PercBeatIcon({
  id,
  x,
  topY,
  size = 28,
}: {
  id: PercId
  x: number
  topY: number
  size?: number
}) {
  return (
    <g
      className="perc-beat-icon"
      data-perc-icon={id}
      transform={`translate(${x - size / 2} ${topY})`}
      pointerEvents="none"
    >
      <InstrumentArt id={id} size={size} />
    </g>
  )
}
