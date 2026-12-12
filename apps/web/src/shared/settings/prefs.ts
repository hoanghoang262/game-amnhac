import {
  DEFAULT_PREFS,
  type Octaves,
  PREFS_KEY,
  type Prefs,
  SESSION_PREF_KEYS,
  sanitizePrefs,
} from '@vonhac/contracts'
import { useSyncExternalStore } from 'react'
import { audio } from '@/shared/audio'

export type { Octaves, Prefs }

function load(): Prefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (raw) return sanitizePrefs(JSON.parse(raw))
  } catch {
    /* private mode or bad data: use defaults */
  }
  return { ...DEFAULT_PREFS }
}

let prefs: Prefs = load()
const listeners = new Set<() => void>()

function apply(p: Prefs) {
  audio.setInstrument(p.instrument)
  audio.setVolume(p.volume)
  audio.setMetronomeVolume(p.metroVolume)
  audio.setSustain(p.sustain)
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.contrast = p.highContrast ? 'high' : 'normal'
  }
}
apply(prefs)

export function setPrefs(patch: Partial<Prefs>): void {
  prefs = { ...prefs, ...patch }
  apply(prefs)
  try {
    const save: Partial<Prefs> = { ...prefs }
    for (const k of SESSION_PREF_KEYS) delete save[k]
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(save))
  } catch {
    /* ignore */
  }
  for (const l of listeners) l()
}

export const getPrefs = (): Prefs => prefs

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => prefs,
  )
}

/** Octaves to show: the explicit choice or an automatic one from the viewport width. */
export function autoOctaves(width: number): Octaves {
  return width >= 1200 ? 3 : width >= 700 ? 2 : 1.5
}
