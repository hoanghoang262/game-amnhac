import { type LiveEvent, type LiveSession, TEAM_IDS } from '@vonhac/contracts'

/** A `LiveEvent` before the per-connection `seq` is stamped on. */
export type LiveEventBody = LiveEvent extends infer E
  ? E extends unknown
    ? Omit<E, 'seq'>
    : never
  : never

/** The events that turn `prev` into `next` (after a command), in a stable order. */
export function diffEvents(prev: LiveSession, next: LiveSession): LiveEventBody[] {
  const out: LiveEventBody[] = []
  if (prev.stepIndex !== next.stepIndex) out.push({ type: 'step', stepIndex: next.stepIndex })
  if (prev.locked !== next.locked) out.push({ type: 'lock', locked: next.locked })
  if (prev.theme !== next.theme) out.push({ type: 'theme', theme: next.theme })
  for (const team of TEAM_IDS) {
    if (prev.teamScores[team] !== next.teamScores[team]) {
      out.push({ type: 'score', team, score: next.teamScores[team] })
    }
  }
  if (prev.spotlight?.submissionId !== next.spotlight?.submissionId) {
    out.push({ type: 'spotlight', spotlight: next.spotlight ?? null })
  }
  if (next.pushedAssignmentId && prev.pushedAssignmentId !== next.pushedAssignmentId) {
    out.push({ type: 'giao-bai', assignmentId: next.pushedAssignmentId })
  }
  if (!prev.ended && next.ended) {
    if (prev.locked && !next.locked && !out.some((e) => e.type === 'lock')) {
      out.push({ type: 'lock', locked: false })
    }
    out.push({ type: 'ended' })
  }
  return out
}
