import type { MelodyInstrument, PercId } from '@vonhac/contracts'
import { useId } from 'react'

export type InstrumentArtId = MelodyInstrument | PercId

export interface InstrumentArtProps {
  id: InstrumentArtId
  size?: number
  className?: string
}

/**
 * Richly shaded, multi-layered realistic SVG illustrations for all 11 classroom band instruments.
 * Zero emojis, zero flat stick icons, zero external URLs; unique gradient IDs via `useId()`.
 */
export function InstrumentArt({ id, size = 32, className }: InstrumentArtProps) {
  const uid = useId().replace(/:/g, '')
  const g = (name: string) => `ia-${uid}-${name}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className ? `inst-art ${className}` : 'inst-art'}
      aria-hidden="true"
      focusable="false"
    >
      {id === 'piano' && (
        <>
          <defs>
            <linearGradient id={g('body')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6b3e1f" />
              <stop offset="50%" stopColor="#462511" />
              <stop offset="100%" stopColor="#2c1609" />
            </linearGradient>
            <linearGradient id={g('lid')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#8d552c" />
              <stop offset="100%" stopColor="#4a2813" />
            </linearGradient>
            <linearGradient id={g('ivory')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fffef9" />
              <stop offset="85%" stopColor="#f4ecdc" />
              <stop offset="100%" stopColor="#dfd1b8" />
            </linearGradient>
            <linearGradient id={g('ebony')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4c433d" />
              <stop offset="25%" stopColor="#231c18" />
              <stop offset="100%" stopColor="#120d0a" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="56" rx="25" ry="4" fill="#3c2410" opacity="0.2" />
          {/* Polished upright wooden case */}
          <rect
            x="7"
            y="10"
            width="50"
            height="42"
            rx="7"
            fill={`url(#${g('body')})`}
            stroke="#2b1508"
            strokeWidth="1.6"
          />
          <rect x="10" y="12.5" width="44" height="14" rx="4" fill={`url(#${g('lid')})`} />
          {/* Brass name plate */}
          <rect x="26" y="17.5" width="12" height="3" rx="1.5" fill="#e6b85c" />
          {/* Music desk lip */}
          <rect x="10" y="27.5" width="44" height="2.2" rx="1" fill="#c89242" opacity="0.85" />
          {/* Recessed keybed */}
          <rect x="10" y="31" width="44" height="18" rx="3" fill="#231309" />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <rect
              key={i}
              x={11.5 + i * 5.9}
              y="32"
              width="5.2"
              height="16"
              rx="1.2"
              fill={`url(#${g('ivory')})`}
              stroke="#c9b89c"
              strokeWidth="0.6"
            />
          ))}
          {[0, 1, 3, 4, 5].map((i) => (
            <rect
              key={i}
              x={15.1 + i * 5.9}
              y="32"
              width="3.6"
              height="10"
              rx="1"
              fill={`url(#${g('ebony')})`}
            />
          ))}
        </>
      )}

      {id === 'sao' && (
        <>
          <defs>
            <linearGradient id={g('bamboo')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f5de98" />
              <stop offset="42%" stopColor="#d9a94c" />
              <stop offset="85%" stopColor="#a87624" />
              <stop offset="100%" stopColor="#7a5214" />
            </linearGradient>
            <linearGradient id={g('tassel')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ef5350" />
              <stop offset="100%" stopColor="#a31c1a" />
            </linearGradient>
          </defs>
          <ellipse cx="34" cy="54" rx="22" ry="3.5" fill="#3c2410" opacity="0.16" />
          <g transform="rotate(-24 32 32)">
            {/* Bamboo flute tube */}
            <rect
              x="5"
              y="26.5"
              width="54"
              height="10.5"
              rx="5.2"
              fill={`url(#${g('bamboo')})`}
              stroke="#6e4810"
              strokeWidth="1.5"
            />
            {/* Specular bamboo shine */}
            <line
              x1="9"
              y1="29.3"
              x2="55"
              y2="29.3"
              stroke="#fff9de"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.7"
            />
            {/* Bamboo node rings */}
            <line x1="18" y1="26.5" x2="18" y2="37" stroke="#855817" strokeWidth="2.2" />
            <line x1="46" y1="26.5" x2="46" y2="37" stroke="#855817" strokeWidth="2.2" />
            {/* Blow hole & finger holes */}
            <ellipse cx="13" cy="31.8" rx="2.4" ry="1.8" fill="#3d240b" />
            {[24, 29, 34, 39, 43.5].map((cx) => (
              <circle key={cx} cx={cx} cy="31.8" r="1.7" fill="#3d240b" />
            ))}
            {/* Decorative red silk knot & hanging tassel */}
            <rect x="50" y="26.2" width="3.2" height="11.1" rx="1" fill="#c62828" />
          </g>
          <path
            d="M51 25 C55 31 54 38 56 45"
            stroke="#c62828"
            strokeWidth="2.4"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M52 43 L59 44 L58 52 L53 52 Z"
            fill={`url(#${g('tassel')})`}
            stroke="#7f1514"
            strokeWidth="1"
          />
        </>
      )}

      {id === 'xylophone' && (
        <>
          <defs>
            <linearGradient id={g('frame')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c58442" />
              <stop offset="100%" stopColor="#7a4618" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="56" rx="25" ry="3.8" fill="#3c2410" opacity="0.18" />
          {/* Wooden resonator rails */}
          <path
            d="M7 22 L57 26 L55 48 L9 50 Z"
            fill={`url(#${g('frame')})`}
            stroke="#5a310e"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Graduated rainbow tone bars */}
          {[
            { x: 10, h: 30, c1: '#ff6b63', c2: '#c62828' },
            { x: 17.5, h: 28, c1: '#ffb142', c2: '#e65100' },
            { x: 25, h: 26, c1: '#ffe659', c2: '#f9a825' },
            { x: 32.5, h: 24, c1: '#66cc6a', c2: '#2e7d32' },
            { x: 40, h: 22, c1: '#4dd0e1', c2: '#00838f' },
            { x: 47.5, h: 20, c1: '#5ca8ff', c2: '#1565c0' },
          ].map((bar, idx) => (
            <g key={bar.x}>
              <rect
                x={bar.x}
                y={18 + idx * 1.1}
                width="6.2"
                height={bar.h}
                rx="2.6"
                fill={bar.c1}
                stroke={bar.c2}
                strokeWidth="1.2"
              />
              <circle cx={bar.x + 3.1} cy={21 + idx * 1.1} r="1.1" fill="#fffdf8" opacity="0.85" />
              <circle
                cx={bar.x + 3.1}
                cy={15 + idx * 1.1 + bar.h}
                r="1.1"
                fill="#fffdf8"
                opacity="0.85"
              />
            </g>
          ))}
          {/* Two wooden mallets */}
          <line
            x1="15"
            y1="8"
            x2="31"
            y2="23"
            stroke="#d4a056"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="31.5" cy="23.5" r="3.4" fill="#d93829" stroke="#7a1b12" strokeWidth="1.2" />
          <line
            x1="49"
            y1="8"
            x2="36"
            y2="20"
            stroke="#d4a056"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="35.5" cy="20.5" r="3.4" fill="#e6a817" stroke="#855a07" strokeWidth="1.2" />
        </>
      )}

      {id === 'dan-bau' && (
        <>
          <defs>
            <linearGradient id={g('box')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c4783e" />
              <stop offset="55%" stopColor="#8c481c" />
              <stop offset="100%" stopColor="#592a0d" />
            </linearGradient>
            <radialGradient id={g('gourd')} cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#ffe599" />
              <stop offset="70%" stopColor="#d49635" />
              <stop offset="100%" stopColor="#8c5a12" />
            </radialGradient>
          </defs>
          <ellipse cx="33" cy="54" rx="25" ry="3.5" fill="#3c2410" opacity="0.18" />
          {/* Wooden soundbox */}
          <path
            d="M9 39 L56 36 L58 49 L7 50 Z"
            fill={`url(#${g('box')})`}
            stroke="#472009"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M12 41 L54 38.5" stroke="#f2be85" strokeWidth="1.3" opacity="0.6" />
          {/* Curved flexible bamboo stem (vòi đàn) */}
          <path
            d="M16 40 C13 28 14 15 21 10"
            stroke="#c8933e"
            strokeWidth="3.2"
            fill="none"
            strokeLinecap="round"
          />
          {/* Gourd resonator (bầu đàn) */}
          <ellipse
            cx="16.5"
            cy="23.5"
            rx="7"
            ry="6.2"
            fill={`url(#${g('gourd')})`}
            stroke="#7a4c0e"
            strokeWidth="1.4"
          />
          <ellipse cx="18.2" cy="23.5" rx="3.4" ry="3.8" fill="#5e3609" opacity="0.55" />
          {/* Single taut steel string */}
          <line x1="19.5" y1="12" x2="52" y2="38.5" stroke="#eef4fa" strokeWidth="1.5" />
          <line
            x1="19.5"
            y1="12.8"
            x2="52"
            y2="39.3"
            stroke="#5a3414"
            strokeWidth="0.7"
            opacity="0.5"
          />
          {/* Tuning peg */}
          <circle cx="52.5" cy="38.5" r="2.6" fill="#d9a14a" stroke="#5a3414" strokeWidth="1.1" />
        </>
      )}

      {id === 'trong' && (
        <>
          <defs>
            <linearGradient id={g('shell')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#a61c17" />
              <stop offset="35%" stopColor="#e53935" />
              <stop offset="70%" stopColor="#c62828" />
              <stop offset="100%" stopColor="#7f1310" />
            </linearGradient>
            <radialGradient id={g('head')} cx="45%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#fffdf6" />
              <stop offset="75%" stopColor="#f3e1ba" />
              <stop offset="100%" stopColor="#d4b886" />
            </radialGradient>
          </defs>
          <ellipse cx="32" cy="56" rx="22" ry="4" fill="#3c2410" opacity="0.2" />
          {/* Lacquered red wooden drum body */}
          <path
            d="M12 24 C10 38 12 49 16 52 C24 56 40 56 48 52 C52 49 54 38 52 24 Z"
            fill={`url(#${g('shell')})`}
            stroke="#6e110d"
            strokeWidth="1.6"
          />
          {/* Stretched skin drumhead */}
          <ellipse
            cx="32"
            cy="24"
            rx="20.5"
            ry="9"
            fill={`url(#${g('head')})`}
            stroke="#8a6234"
            strokeWidth="1.6"
          />
          <ellipse
            cx="32"
            cy="24"
            rx="15"
            ry="6"
            fill="none"
            stroke="#c8a770"
            strokeWidth="1"
            opacity="0.65"
          />
          {/* Brass tacks around the rim */}
          {[15, 21, 28, 36, 43, 49].map((cx) => (
            <circle
              key={cx}
              cx={cx}
              cy="31.5"
              r="1.6"
              fill="#f5ca5c"
              stroke="#7d4f0a"
              strokeWidth="0.7"
            />
          ))}
          {/* Two wooden drumsticks */}
          <line
            x1="12"
            y1="9"
            x2="29"
            y2="22"
            stroke="#d9a45b"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="29.5" cy="22.5" r="2.6" fill="#f2cf88" stroke="#7a4d19" strokeWidth="1" />
          <line
            x1="52"
            y1="9"
            x2="36"
            y2="21.5"
            stroke="#d9a45b"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="35.5" cy="22" r="2.6" fill="#f2cf88" stroke="#7a4d19" strokeWidth="1" />
        </>
      )}

      {id === 'thanh-phach' && (
        <>
          <defs>
            <linearGradient id={g('stick1')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#d99752" />
              <stop offset="55%" stopColor="#9e5a24" />
              <stop offset="100%" stopColor="#693610" />
            </linearGradient>
            <linearGradient id={g('stick2')} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#c47d3b" />
              <stop offset="55%" stopColor="#854719" />
              <stop offset="100%" stopColor="#572c0c" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="54" rx="20" ry="3.5" fill="#3c2410" opacity="0.16" />
          {/* Crossed polished hardwood clappers */}
          <rect
            x="8"
            y="27"
            width="48"
            height="10"
            rx="5"
            transform="rotate(-28 32 32)"
            fill={`url(#${g('stick2')})`}
            stroke="#472108"
            strokeWidth="1.5"
          />
          <rect
            x="8"
            y="27"
            width="48"
            height="10"
            rx="5"
            transform="rotate(28 32 32)"
            fill={`url(#${g('stick1')})`}
            stroke="#472108"
            strokeWidth="1.5"
          />
          {/* Warm wooden highlight & crisp tap spark */}
          <path
            d="M32 10 L32 15 M25 13 L28 17 M39 13 L36 17"
            stroke="#e6a817"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      )}

      {id === 'song-loan' && (
        <>
          <defs>
            <radialGradient id={g('wood')} cx="38%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#d48948" />
              <stop offset="65%" stopColor="#8c481c" />
              <stop offset="100%" stopColor="#54270b" />
            </radialGradient>
            <linearGradient id={g('steel')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e8eff5" />
              <stop offset="60%" stopColor="#9aa7b2" />
              <stop offset="100%" stopColor="#5d6870" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="55" rx="20" ry="3.8" fill="#3c2410" opacity="0.18" />
          {/* Split round hardwood body */}
          <circle
            cx="30"
            cy="36"
            r="17"
            fill={`url(#${g('wood')})`}
            stroke="#471f08"
            strokeWidth="1.6"
          />
          <path d="M13 38 L46 34" stroke="#361604" strokeWidth="3.2" strokeLinecap="round" />
          {/* Curved spring-steel striker with wooden ball */}
          <path
            d="M16 42 C10 22 24 10 42 15"
            fill="none"
            stroke={`url(#${g('steel')})`}
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <circle
            cx="44"
            cy="17.5"
            r="5.5"
            fill={`url(#${g('wood')})`}
            stroke="#471f08"
            strokeWidth="1.4"
          />
          <circle cx="42.5" cy="16" r="1.5" fill="#f7d3a3" opacity="0.7" />
        </>
      )}

      {id === 'triangle' && (
        <>
          <defs>
            <linearGradient id={g('metal')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f2f6fa" />
              <stop offset="50%" stopColor="#aeb9c4" />
              <stop offset="100%" stopColor="#65727d" />
            </linearGradient>
          </defs>
          {/* Hanging cord */}
          <path d="M32 6 L32 14" stroke="#c93b2b" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="32" cy="7" r="2.2" fill="#e6a817" />
          {/* Open-corner brushed steel triangle */}
          <path
            d="M32 14 L53 50 L11 50 L28.5 20"
            fill="none"
            stroke="#4c5761"
            strokeWidth="6.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M32 14 L53 50 L11 50 L28.5 20"
            fill="none"
            stroke={`url(#${g('metal')})`}
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Steel beater wand */}
          <line
            x1="40"
            y1="16"
            x2="57"
            y2="33"
            stroke="#5a6570"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <line
            x1="40"
            y1="16"
            x2="57"
            y2="33"
            stroke="#eef4fa"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <rect
            x="52"
            y="28"
            width="7"
            height="4"
            rx="2"
            transform="rotate(45 55.5 30)"
            fill="#d93829"
          />
        </>
      )}

      {id === 'tambourine' && (
        <>
          <defs>
            <linearGradient id={g('hoop')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e0a255" />
              <stop offset="60%" stopColor="#b36d28" />
              <stop offset="100%" stopColor="#7a4412" />
            </linearGradient>
            <radialGradient id={g('skin')} cx="40%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#fffdf6" />
              <stop offset="80%" stopColor="#f2dfb8" />
              <stop offset="100%" stopColor="#d9be8c" />
            </radialGradient>
          </defs>
          <ellipse cx="32" cy="56" rx="20" ry="3.5" fill="#3c2410" opacity="0.18" />
          {/* Wooden hoop */}
          <circle
            cx="32"
            cy="32"
            r="22"
            fill={`url(#${g('hoop')})`}
            stroke="#61340c"
            strokeWidth="1.6"
          />
          <circle
            cx="32"
            cy="32"
            r="16.5"
            fill={`url(#${g('skin')})`}
            stroke="#9c682c"
            strokeWidth="1.4"
          />
          {/* Gleaming brass jingle pairs */}
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180
            const cx = 32 + Math.cos(rad) * 19.3
            const cy = 32 + Math.sin(rad) * 19.3
            return (
              <g key={deg}>
                <circle cx={cx} cy={cy} r="3.4" fill="#ffd666" stroke="#8c5f08" strokeWidth="1.1" />
                <circle cx={cx - 0.8} cy={cy - 0.8} r="1" fill="#fffbe6" />
              </g>
            )
          })}
        </>
      )}

      {id === 'maracas' && (
        <>
          <defs>
            <radialGradient id={g('mBlue')} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="65%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </radialGradient>
            <linearGradient id={g('mWood')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c58442" />
              <stop offset="100%" stopColor="#6b3e1a" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="56" rx="20" ry="3.4" fill="#3c2410" opacity="0.18" />
          {/* Left maraca tilted -28° (crossed pair matching SGK page 4 & page 28) */}
          <g transform="rotate(-26 26 32)">
            <rect
              x="21.5"
              y="32"
              width="5.2"
              height="22"
              rx="2.6"
              fill={`url(#${g('mWood')})`}
              stroke="#4a2810"
              strokeWidth="1.3"
            />
            <ellipse
              cx="24.1"
              cy="22"
              rx="10.2"
              ry="13"
              fill={`url(#${g('mBlue')})`}
              stroke="#172554"
              strokeWidth="1.5"
            />
            {/* Red & white geometric zigzag band across the shaker bulb */}
            <path d="M14.6 19.5h19v5h-19z" fill="#dc2626" opacity="0.92" />
            <path
              d="M15.2 19.5l4.5 5 4.5-5 4.5 5 4.5-5"
              fill="none"
              stroke="#fef2f2"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <ellipse cx="20.5" cy="15.5" rx="2.8" ry="4.2" fill="#ffffff" opacity="0.32" />
          </g>
          {/* Right maraca tilted +26° crossing in front */}
          <g transform="rotate(26 38 32)">
            <rect
              x="37.3"
              y="32"
              width="5.2"
              height="22"
              rx="2.6"
              fill={`url(#${g('mWood')})`}
              stroke="#4a2810"
              strokeWidth="1.3"
            />
            <ellipse
              cx="39.9"
              cy="22"
              rx="10.2"
              ry="13"
              fill={`url(#${g('mBlue')})`}
              stroke="#172554"
              strokeWidth="1.5"
            />
            <path d="M30.4 19.5h19v5h-19z" fill="#dc2626" opacity="0.92" />
            <path
              d="M31 19.5l4.5 5 4.5-5 4.5 5 4.5-5"
              fill="none"
              stroke="#fef2f2"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <ellipse cx="36.3" cy="15.5" rx="2.8" ry="4.2" fill="#ffffff" opacity="0.32" />
          </g>
        </>
      )}

      {id === 'vo-tay' && (
        <>
          <defs>
            <linearGradient id={g('hand1')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffdbb5" />
              <stop offset="100%" stopColor="#e5a673" />
            </linearGradient>
            <linearGradient id={g('hand2')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f7c899" />
              <stop offset="100%" stopColor="#d48e58" />
            </linearGradient>
          </defs>
          {/* Sound burst arcs */}
          <path
            d="M26 11 L24 6 M34 10 L36 5 M42 14 L47 10"
            stroke="#e6a817"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Back hand */}
          <path
            d="M30 48 C25 46 21 38 22 30 L26 19 C27 17 30 17.5 30 20 L29 28 L33 17 C34 15 37 15.5 37 18 L35 28 L39 19 C40 17 43 18 42.5 21 L39 32 L44 25 C46 23.5 48.5 25.5 47 28 L39 44 C37 48 33 49 30 48 Z"
            fill={`url(#${g('hand2')})`}
            stroke="#8c542b"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Front hand */}
          <path
            d="M28 53 C21 51 14 43 14 34 L16 23 C16.5 20.5 19.5 21 20 23.5 L20.5 31 L23 19.5 C23.5 17 26.5 17.5 26.5 20 L26 30 L30 21 C31 18.5 34 19.5 33.5 22 L31.5 33 L36 26 C37.8 24.5 40.5 26 39 28.5 L33 45 C31.5 50 30 53.5 28 53 Z"
            fill={`url(#${g('hand1')})`}
            stroke="#8c542b"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </>
      )}

      {id === 'giam-chan' && (
        <>
          <defs>
            <linearGradient id={g('shoe1')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#42a5f5" />
              <stop offset="100%" stopColor="#1565c0" />
            </linearGradient>
            <linearGradient id={g('shoe2')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ef5350" />
              <stop offset="100%" stopColor="#b71c1c" />
            </linearGradient>
          </defs>
          {/* Rhythm floor ripples */}
          <ellipse
            cx="22"
            cy="52"
            rx="14"
            ry="3.2"
            fill="none"
            stroke="#e6a817"
            strokeWidth="1.8"
            opacity="0.7"
          />
          <ellipse
            cx="44"
            cy="46"
            rx="12"
            ry="2.8"
            fill="none"
            stroke="#e6a817"
            strokeWidth="1.4"
            opacity="0.45"
          />
          {/* Left sneaker stepping down */}
          <path
            d="M11 33 C11 26 17 22 23 24 L27 32 L33 34 C36 35 37 39 36 43 L11 43 Z"
            fill={`url(#${g('shoe1')})`}
            stroke="#0d3c75"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect
            x="10"
            y="42"
            width="27"
            height="4.5"
            rx="2.2"
            fill="#fffdf8"
            stroke="#5a4532"
            strokeWidth="1.2"
          />
          {/* Right sneaker lifted slightly */}
          <path
            d="M32 23 C33 17 39 14 44 16 L47 23 L52 25 C55 26 56 30 54 33 L32 31 Z"
            fill={`url(#${g('shoe2')})`}
            stroke="#7a1212"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect
            x="31"
            y="30"
            width="24"
            height="4.2"
            rx="2"
            transform="rotate(5 43 32)"
            fill="#fffdf8"
            stroke="#5a4532"
            strokeWidth="1.2"
          />
        </>
      )}
    </svg>
  )
}
