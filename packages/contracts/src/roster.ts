/** Pure roster-paste helpers: split raw text into names and plan which ones are new. */

export const MAX_NAME_LENGTH = 60

/** Normal form used to detect duplicate names: single spaces, lower case. */
export function normalizeName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().toLowerCase()
}

/**
 * Split pasted text (one name per line; also `;` separated) into display names. Strips list
 * numbering ("1.", "2)", "- "), collapses spaces, drops blank lines and over-long lines' excess.
 */
export function splitRosterText(text: string): string[] {
  const out: string[] = []
  for (const line of text.split(/[\r\n;]+/)) {
    const name = line
      .replace(/^\s*(?:\d+\s*[.)\-:]|[-*•])\s*/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_NAME_LENGTH)
    if (name) out.push(name)
  }
  return out
}

export interface RosterPlan {
  toCreate: string[]
  /** Names skipped because they already exist in the class or appeared earlier in the paste. */
  skipped: string[]
}

export function planRoster(existing: readonly string[], names: readonly string[]): RosterPlan {
  const seen = new Set(existing.map(normalizeName))
  const toCreate: string[] = []
  const skipped: string[] = []
  for (const raw of names) {
    const name = raw.replace(/\s+/g, ' ').trim()
    if (!name) continue
    const key = normalizeName(name)
    if (seen.has(key)) skipped.push(name)
    else {
      seen.add(key)
      toCreate.push(name)
    }
  }
  return { toCreate, skipped }
}
