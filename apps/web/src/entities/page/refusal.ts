import { showToast } from '@/shared/lib/toast'
import { type HintPiece, hintPiece, wiggleMeasure } from './feedback'
import { actions } from './store'

const MESSAGES = {
  full: 'Ô nhịp này đầy rồi!',
  invalid: 'Chưa đặt được ở đây',
  limit: 'Hết chỗ rồi',
  'not-found': '',
  'no-row': '',
  'no-clef': '',
  'no-sig': '',
} as const

const MISSING: Record<'no-row' | 'no-clef' | 'no-sig', HintPiece> = {
  'no-row': 'row',
  'no-clef': 'clef',
  'no-sig': 'sig',
}

/**
 * Turn a refused action into feedback: a small sad-face toast, a wiggle for a full measure, and for a
 * missing building piece a glow + wiggle on that piece in the tray (the hint is motion, not a sentence).
 */
export function reportRefusal(reason: keyof typeof MESSAGES, measure?: number): void {
  if (reason === 'no-row' || reason === 'no-clef' || reason === 'no-sig') {
    actions.setTrayTab('build')
    hintPiece(MISSING[reason])
    showToast('😟', 1200)
    return
  }
  const m = MESSAGES[reason]
  if (m) showToast(`😟 ${m}`)
  if (reason === 'full' && measure !== undefined) wiggleMeasure(measure)
}
