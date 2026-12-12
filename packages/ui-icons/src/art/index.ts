import type { IconArt } from '../types'
import { instruments } from './instruments'
import { status } from './status'
import { student } from './student'
import { teacher } from './teacher'
import { tv } from './tv'

export const ART_BY_NAME: Record<string, IconArt> = {
  ...teacher,
  ...student,
  ...status,
  ...tv,
  ...instruments,
}
