import { NOTE_COLORS } from '@vonhac/core'
import { useEffect, useState } from 'react'
import { useBlooms, useCelebration, useSparks } from '@/shared/lib/fx'
import { Blossom } from './Flora'

const CONFETTI = 14
const PETALS = ['#f29aa8', '#ffd54f', '#ffb7c5', '#c5a3ff']

/** Short-lived effects above everything: sparkles, blooms, and the end-of-playback celebration. */
export function FxLayer() {
  const sparks = useSparks()
  const blooms = useBlooms()
  const nonce = useCelebration()
  const [show, setShow] = useState(0)
  useEffect(() => {
    if (nonce === 0) return
    setShow(nonce)
    const t = setTimeout(() => setShow(0), 2600)
    return () => clearTimeout(t)
  }, [nonce])
  return (
    <div className="fx-layer" aria-hidden="true">
      {sparks.map((s) => (
        <span
          key={s.id}
          className="spark"
          style={
            {
              left: s.x,
              top: s.y,
              color: s.color,
              '--dx': `${Math.cos((s.angle * Math.PI) / 180) * s.dist}px`,
              '--dy': `${Math.sin((s.angle * Math.PI) / 180) * s.dist}px`,
            } as React.CSSProperties
          }
        >
          {s.glyph}
        </span>
      ))}
      {blooms.map((b) => (
        <svg
          aria-hidden="true"
          key={b.id}
          className="bloom"
          style={{ left: b.x, top: b.y }}
          viewBox="-14 -14 28 28"
          width="44"
          height="44"
        >
          <Blossom x={0} y={0} r={9} petal={b.color} />
        </svg>
      ))}
      {show > 0 && (
        <div className="celebration" key={show} data-testid="celebration">
          <div className="cheer">Hay quá!</div>
          <div className="cheer-star">⭐</div>
          {Array.from({ length: CONFETTI }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: static decoration
              key={i}
              className="confetti"
              style={
                {
                  left: `${(i * 97) % 100}%`,
                  animationDelay: `${(i % 7) * 0.09}s`,
                  animationDuration: `${1.6 + (i % 5) * 0.2}s`,
                  color:
                    i % 3 === 0
                      ? (PETALS[i % PETALS.length] as string)
                      : (NOTE_COLORS[i % 7] as string),
                } as React.CSSProperties
              }
            >
              {i % 3 === 0 ? '✿' : i % 3 === 1 ? '♪' : '♫'}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
