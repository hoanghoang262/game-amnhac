import { noteColor, noteName, noteNameWithOctave, pianoKeys, WHITE_KEY_COUNT } from '@vonhac/core'
import { type KeyboardEvent, useEffect, useRef } from 'react'
import { getEditor } from '@/entities/score'
import { getPlayback, subscribePlayhead, usePlayback } from '@/features/playback'
import { audio } from '@/shared/audio'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { Icon } from '@/shared/ui'
import './piano-strip.css'

const KEYS = pianoKeys()
const WHITE = KEYS.filter((k) => !k.black)
const BLACK = KEYS.filter((k) => k.black)
const ORDER = KEYS.map((k) => k.midi).sort((a, b) => a - b)
const keyLabel = (midi: number) => noteNameWithOctave(midi)
const blackLeft = (whiteIndex: number) =>
  `calc(${((whiteIndex + 1) / WHITE_KEY_COUNT) * 100}% - var(--bw) / 2)`

/**
 * The keys never change: built once, so React never re-renders them (playing, opening the piano)
 * and the roving tab stop set by the keyboard handler stays where it is.
 */
const KEY_NODES = (
  <>
    {WHITE.map((k) => (
      <div
        key={k.midi}
        className="pkey pkey-white"
        data-midi={k.midi}
        role="button"
        tabIndex={k.midi === 60 ? 0 : -1}
        aria-label={keyLabel(k.midi)}
        style={{ ['--key' as string]: noteColor(k.midi) ?? '#ccc' }}
      >
        <span className="pkey-name">{noteName(k.midi)}</span>
      </div>
    ))}
    {BLACK.map((k) => (
      <div
        key={k.midi}
        className="pkey pkey-black"
        data-midi={k.midi}
        role="button"
        tabIndex={-1}
        aria-label={keyLabel(k.midi)}
        style={{ left: blackLeft(k.whiteIndex) }}
      />
    ))}
  </>
)
const SLIM_NODES = (
  <>
    {WHITE.map((k) => (
      <div
        key={k.midi}
        className="ps-key"
        data-midi={k.midi}
        style={{ ['--key' as string]: noteColor(k.midi) ?? '#ccc' }}
      />
    ))}
    {BLACK.map((k) => (
      <div
        key={k.midi}
        className="ps-key ps-black"
        data-midi={k.midi}
        style={{ left: blackLeft(k.whiteIndex) }}
      />
    ))}
  </>
)

/**
 * Rainbow piano C3..C6 under the dock: click/touch to hear (the score's melody instrument), lights
 * up on playback. Press and lit state are `data-down` / `data-lit` attributes painted by CSS.
 */
export function PianoStrip() {
  const open = usePrefs().dockOpen
  const playing = usePlayback((p) => p.playing)
  /** The piano keys (pointer input). */
  const ref = useRef<HTMLDivElement>(null)
  /** The whole strip: playback lights the key and its slim-strip twin. */
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const lit = new Map<number, number>()
    return subscribePlayhead((ev) => {
      if (ev.kind === 'start' || ev.kind === 'stop') {
        lit.clear()
        for (const el of root.querySelectorAll('[data-lit]')) el.removeAttribute('data-lit')
        return
      }
      if ((ev.kind !== 'on' && ev.kind !== 'off') || ev.e.track !== 'melody' || ev.e.midi === null)
        return
      const m = ev.e.midi
      const n = (lit.get(m) ?? 0) + (ev.kind === 'on' ? 1 : -1)
      lit.set(m, Math.max(0, n))
      for (const el of root.querySelectorAll<HTMLElement>(`[data-midi="${m}"]`)) {
        if (n > 0) el.dataset.lit = 'true'
        else el.removeAttribute('data-lit')
      }
    })
  }, [])

  useEffect(() => {
    const root = ref.current
    if (!root || !open) return
    const down = new Map<number, HTMLElement>()
    const press = (e: PointerEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-midi]')
      if (!el || getPlayback().playing) return // the keys are folded away while playing
      e.preventDefault()
      const midi = Number(el.dataset.midi)
      el.dataset.down = 'true'
      down.set(e.pointerId, el)
      const s = getEditor().score
      void audio.unlock()
      audio.noteWith(s.melody.instrument, midi, audio.now() + 0.005, 0.9)
    }
    const release = (e: PointerEvent) => {
      const el = down.get(e.pointerId)
      if (!el) return
      down.delete(e.pointerId)
      el.removeAttribute('data-down')
    }
    root.addEventListener('pointerdown', press)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      root.removeEventListener('pointerdown', press)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
  }, [open])

  // Keyboard: Tab reaches the piano (one stop), ← → move between keys, Enter or Space plays.
  const onKeysKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-midi]')
    if (!el) return
    const midi = Number(el.dataset.midi)
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      void audio.unlock()
      audio.noteWith(getEditor().score.melody.instrument, midi, audio.now() + 0.005, 0.9)
      el.dataset.down = 'true'
      setTimeout(() => el.removeAttribute('data-down'), 160)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const i = ORDER.indexOf(midi) + (e.key === 'ArrowRight' ? 1 : -1)
      const next = ORDER[i]
      const to =
        next === undefined ? null : ref.current?.querySelector<HTMLElement>(`[data-midi="${next}"]`)
      if (!to) return
      el.tabIndex = -1
      to.tabIndex = 0
      to.focus()
    }
  }

  return (
    <div
      ref={rootRef}
      className="piano-strip"
      data-open={open ? 'true' : 'false'}
      data-playing={playing ? 'true' : 'false'}
    >
      <button
        type="button"
        className="piano-toggle"
        aria-expanded={open}
        aria-label={open ? 'Thu nhỏ đàn' : 'Mở đàn'}
        onClick={() => setPrefs({ dockOpen: !open })}
      >
        <Icon name="dan" size={28} />
      </button>
      {open && (
        <div className="piano-board">
          <div className="piano-keys" ref={ref} role="group" aria-label="Đàn" onKeyDown={onKeysKey}>
            {KEY_NODES}
          </div>
          {/* while playing, the piano rests as a slim strip of coloured key tops that light up */}
          <div className="piano-slim" aria-hidden="true">
            {SLIM_NODES}
          </div>
        </div>
      )}
    </div>
  )
}
