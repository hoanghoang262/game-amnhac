import { useRef } from 'react'
import { Icon } from './icon'

interface StarRatingProps {
  value: number
  onChange?: (n: number) => void
  max?: number
  size?: 'sm' | 'md' | 'lg'
  label?: string
  /** Display-only outline (a suggestion that is not the real rating). */
  suggestion?: boolean
}

/** 1..3 stars. Interactive radio group (arrows move and select) when `onChange` is given. Clearing is the caller's explicit action. */
export function StarRating({
  value,
  onChange,
  max = 3,
  size = 'md',
  label = 'Số sao',
  suggestion,
}: StarRatingProps) {
  const px = size === 'lg' ? 48 : size === 'sm' ? 18 : 28
  const stars = Array.from({ length: max }, (_, i) => i + 1)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  if (!onChange) {
    return (
      <span
        className="sh-stars"
        data-suggestion={suggestion || undefined}
        role="img"
        aria-label={`${suggestion ? 'Gợi ý ' : ''}${value} trên ${max} sao`}
      >
        {stars.map((n) => (
          <span key={n} data-on={n <= value}>
            <Icon name="sao" size={px} />
          </span>
        ))}
      </span>
    )
  }
  const go = (n: number) => {
    const to = Math.max(1, Math.min(max, n))
    onChange(to)
    refs.current[to - 1]?.focus()
  }
  return (
    <span className="sh-stars" role="radiogroup" aria-label={label}>
      {stars.map((n) => (
        <button
          key={n}
          ref={(el) => {
            refs.current[n - 1] = el
          }}
          type="button"
          role="radio"
          aria-checked={n === value}
          aria-label={`${n} sao`}
          tabIndex={n === (value || 1) ? 0 : -1}
          data-on={n <= value}
          className="sh-star-btn"
          onClick={() => onChange(n)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') go((value || 0) + 1)
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') go((value || 2) - 1)
            else return
            e.preventDefault()
          }}
        >
          <Icon name="sao" size={px} />
        </button>
      ))}
    </span>
  )
}
