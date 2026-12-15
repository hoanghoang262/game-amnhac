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

/** Crisp full-color Semi-3D Pixar storybook meadow footer (zero blur, sits strictly below the last phrase). */
export function TextbookFooterIllustration() {
  return (
    <div className="sv-textbook-footer" aria-hidden="true">
      <img
        src={ART.v10MeadowFooter}
        alt=""
        width={1280}
        height={510}
        className="sv-textbook-footer-art sv-footer-bird"
        decoding="async"
      />
    </div>
  )
}

/** Illustrated transparent SGK Page 22 Kodály Solfège Hand Sign below pitched notes. */
export function KodalyHandGlyph({ midi, x, y }: { midi: number; x: number; y: number }) {
  const spec = kodalyHandForMidi(midi)
  const w = 62
  const h = 48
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
  size = 40,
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
