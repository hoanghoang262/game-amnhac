import type { LevelId } from '@vonhac/core'
import { actions } from './store'

/** Test helper: build a full page (row, clef, time signature, end bar) on a fresh page of `level`. */
export function buildFullPage(level: LevelId): void {
  actions.setLevel(level)
  actions.placeRow()
  if (level !== 1) {
    actions.placeClef(0)
    actions.placeSig('2/4')
    actions.placeEnd()
  }
}
