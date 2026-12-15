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

/**
 * Full-width edge-to-edge Living Flowerbed Garden Strip at the bottom of the unified white music sheet.
 * - Seamless 100%-wide transparent botanical flowerbed (`ART.v10MeadowFooter`) with zero side cutoffs.
 * - Live GPU-only animated critters: singing songbird + floating notes, fluttering butterfly,
 *   buzzing golden honeybee, and Bé Nốt hopping cheerfully along the flowerbed (dances livelier when playing!).
 * - Zero layout reflow; all animations pause cleanly under `prefers-reduced-motion: reduce`.
 */
export function TextbookFooterIllustration({ playing = false }: { playing?: boolean }) {
  return (
    <div
      className="sv-textbook-footer"
      data-playing={playing ? 'true' : undefined}
      aria-hidden="true"
    >
      <div className="sv-garden-actors">
        {/* Singing songbird perched on the left blossoms with floating golden musical notes */}
        <span className="sv-garden-bird-wrap">
          <img
            src={ART.stickers.bird}
            alt=""
            width={44}
            height={44}
            className="sv-garden-bird sv-footer-bird"
            decoding="async"
          />
          <svg
            className="sv-garden-notes sv-footer-notes"
            width="28"
            height="28"
            viewBox="0 0 28 28"
            aria-hidden="true"
          >
            <path
              d="M9 19V7l11-2v11"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <ellipse cx="6.8" cy="19.8" rx="3.1" ry="2.2" fill="#f59e0b" />
            <ellipse cx="17.8" cy="17.2" rx="3.1" ry="2.2" fill="#0ea5e9" />
          </svg>
        </span>

        {/* Fluttering pink-gold butterfly gliding smoothly over the flowers */}
        <span className="sv-garden-butterfly">
          <img
            src={ART.stickers.butterfly}
            alt=""
            width={42}
            height={36}
            className="sv-garden-butterfly-img"
            decoding="async"
          />
        </span>

        {/* Bé Nốt Semi-3D hopping & strolling playfully along the meadow strip */}
        <span className="sv-garden-mascot">
          <img
            src={ART.v10MascotNote}
            alt=""
            width={54}
            height={54}
            className="sv-garden-mascot-img"
            decoding="async"
          />
        </span>

        {/* Smiling golden honeybee buzzing cheerfully around the right blossoms */}
        <span className="sv-garden-bee">
          <img
            src={ART.stickers.bee}
            alt=""
            width={36}
            height={36}
            className="sv-garden-bee-img"
            decoding="async"
          />
        </span>
      </div>

      {/* Seamless 100%-width edge-to-edge lush flowerbed grass strip */}
      <div className="sv-garden-bed" style={{ backgroundImage: `url(${ART.v10MeadowFooter})` }} />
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
