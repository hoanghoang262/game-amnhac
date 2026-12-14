/**
 * Shared keyboard-target focus guards for mode-scoped shortcut handlers (`app/shortcuts.ts`,
 * `widgets/full-piano`, `widgets/creative-book`).
 */

export function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type
    return !['range', 'checkbox', 'radio', 'button', 'file'].includes(type)
  }
  return tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true
}

/** Controls that act on Space / Enter themselves. */
const CONTROL =
  'button, a[href], select, summary, input, [role="button"], [role="radio"], [role="menuitem"], [role="menuitemcheckbox"], [role="switch"], [role="checkbox"], [role="option"], [role="tab"], [role="slider"]'
/** Controls whose arrow keys always belong to them (native value changes). */
const ARROWS_NATIVE = 'input[type="range"], select, [role="slider"]'

/**
 * Does the focused element own this key? A control that got focus without a pointer (Tab, or a
 * panel moving focus) keeps Space and the arrows: Space presses a button, arrows move inside a
 * group. A control that only got focus from a click or tap does not, so a teacher can click a
 * chip and press Space to play. Sliders and selects always keep their arrows.
 */
export function keyBelongsToTarget(
  t: EventTarget | null,
  key: string,
  focusedByPointer: boolean,
): boolean {
  const el = t as Element | null
  if (!el || typeof el.matches !== 'function') return false
  const arrow = key.startsWith('Arrow')
  if (arrow && el.matches(ARROWS_NATIVE)) return true
  if (key !== ' ' && !arrow) return false
  return el.matches(CONTROL) && !focusedByPointer
}
