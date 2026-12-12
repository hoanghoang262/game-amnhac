import {
  DEFAULT_BASE,
  keyToMidi,
  MIDI_C4,
  naturalIndex,
  noteColor,
  noteName,
  noteNameWithOctave,
  OCTAVE_DOWN_CODE,
  OCTAVE_UP_CODE,
  type PianoKey,
  pianoKeys,
  pitchClass,
  shiftBase,
  WHITE_KEY_COUNT,
} from '@vonhac/core'
import { type CSSProperties, memo, useEffect, useMemo, useRef } from 'react'
import type { LabelMode } from '@/entities/page'
import { subscribeLit } from '@/features/nb-playback'
import { audio, type Voice } from '@/shared/audio'
import { autoOctaves, type Octaves, usePrefs } from '@/shared/settings/prefs'

export interface PianoProps {
  labelMode: LabelMode
  coloredKeys: boolean
  /** Called when a key is pressed by pointer or computer keyboard (the sound already started). */
  onNotePlayed?: (midi: number) => void
  onNoteReleased?: (midi: number) => void
  keyboardEnabled?: boolean
}

const KEYS = pianoKeys()
const WHITE_W = 100 / WHITE_KEY_COUNT
const BLACK_W = WHITE_W * 0.62
const PARTICLE_CAP = 14
const GLYPHS = ['♪', '♫', '✦']

interface Held {
  midi: number
  voice: Voice | null
}

function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  if (!el?.tagName) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

function labelFor(k: PianoKey, mode: LabelMode): string {
  if (mode === 'none') return ''
  if (mode === 'letter') {
    return pitchClass(k.midi) === 0
      ? noteNameWithOctave(k.midi, 'letter')
      : noteName(k.midi, 'letter')
  }
  return noteName(k.midi, 'solfege')
}

declare global {
  interface Window {
    /** Input-to-sound latency samples (ms) of the last piano presses, for performance checks. */
    __pianoLatency?: number[]
  }
}

/**
 * Piano. Render once per setting change; pressing, gliding and lighting keys never touch React:
 * pointer events are native listeners and the pressed/lit state is a data-attribute on the key,
 * painted by CSS (transform/opacity only). Particles are pooled DOM nodes driven by WAAPI.
 */
function PianoBase({
  labelMode,
  coloredKeys,
  onNotePlayed,
  onNoteReleased,
  keyboardEnabled = true,
}: PianoProps) {
  const prefs = usePrefs()
  const octaves: Octaves = prefs.octaves === 0 ? autoOctaves(window.innerWidth) : prefs.octaves
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const keysEl = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const mapWin = useRef<HTMLDivElement>(null)
  const played = useRef(onNotePlayed)
  played.current = onNotePlayed
  const released = useRef(onNoteReleased)
  released.current = onNoteReleased
  const showName = useRef(prefs.showName)
  showName.current = prefs.showName
  const base = useRef(DEFAULT_BASE)

  useEffect(() => {
    const keys = keysEl.current
    const sc = scroller.current
    if (!keys || !sc) return
    const el = new Map<number, HTMLElement>()
    for (const n of keys.querySelectorAll<HTMLElement>('[data-midi]'))
      el.set(Number(n.dataset.midi), n)
    const held = new Map<string, Held>()
    const counts = new Map<number, number>()
    let live = 0

    const paint = (midi: number, on: boolean) => {
      const n = el.get(midi)
      if (n) n.dataset.down = on ? 'true' : 'false'
    }
    const particles = (midi: number) => {
      const n = el.get(midi)
      if (!n || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const r = n.getBoundingClientRect()
      const host = root.current?.getBoundingClientRect()
      if (!host) return
      const color = noteColor(midi) ?? '#ffb703'
      for (let i = 0; i < 3 && live < PARTICLE_CAP; i++) {
        live += 1
        const p = document.createElement('span')
        p.className = 'key-particle'
        p.textContent = GLYPHS[i % GLYPHS.length] as string
        p.style.color = color
        p.style.left = `${r.left - host.left + r.width / 2}px`
        p.style.top = `${r.top - host.top}px`
        root.current?.appendChild(p)
        const dx = (i - 1) * 18 + (Math.random() - 0.5) * 10
        const anim = p.animate(
          [
            { transform: 'translate(-50%,0) scale(.6)', opacity: 1 },
            { transform: `translate(calc(-50% + ${dx}px),-46px) scale(1.1)`, opacity: 0 },
          ],
          { duration: 700 + i * 90, easing: 'ease-out' },
        )
        anim.onfinish = () => {
          p.remove()
          live -= 1
        }
      }
    }
    const showBubble = (midi: number | null) => {
      const b = bubble.current
      const n = midi === null ? null : el.get(midi)
      if (!b) return
      if (!n || !showName.current) {
        b.dataset.show = 'false'
        return
      }
      const r = n.getBoundingClientRect()
      const host = root.current?.getBoundingClientRect()
      if (!host) return
      b.textContent = noteName(midi as number)
      b.style.transform = `translate(${r.left - host.left + r.width / 2}px, 0) translate(-50%, -100%)`
      b.dataset.show = 'true'
    }

    const press = (source: string, midi: number, t0: number) => {
      if (held.has(source)) return
      held.set(source, { midi, voice: audio.noteOn(midi) })
      counts.set(midi, (counts.get(midi) ?? 0) + 1)
      paint(midi, true)
      const lat = performance.now() - t0
      window.__pianoLatency ??= []
      const log = window.__pianoLatency
      log.push(lat)
      if (log.length > 50) log.shift()
      particles(midi)
      showBubble(midi)
      played.current?.(midi)
    }
    const release = (source: string) => {
      const h = held.get(source)
      if (!h) return
      held.delete(source)
      h.voice?.release()
      const c = (counts.get(h.midi) ?? 1) - 1
      counts.set(h.midi, c)
      if (c <= 0) paint(h.midi, false)
      if (held.size === 0) showBubble(null)
      released.current?.(h.midi)
    }
    const releaseAll = () => {
      for (const s of [...held.keys()]) release(s)
    }
    const hit = (x: number, y: number): number | null => {
      const t = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-midi]')
      return t ? Number(t.dataset.midi) : null
    }

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const midi = hit(e.clientX, e.clientY)
      if (midi === null) return
      keys.setPointerCapture(e.pointerId)
      press(`p${e.pointerId}`, midi, e.timeStamp)
    }
    const onMove = (e: PointerEvent) => {
      const cur = held.get(`p${e.pointerId}`)
      if (!cur) return
      const midi = hit(e.clientX, e.clientY)
      if (midi === null || midi === cur.midi) return
      release(`p${e.pointerId}`)
      press(`p${e.pointerId}`, midi, performance.now())
    }
    const onEnd = (e: PointerEvent) => release(`p${e.pointerId}`)
    keys.addEventListener('pointerdown', onDown)
    keys.addEventListener('pointermove', onMove)
    keys.addEventListener('pointerup', onEnd)
    keys.addEventListener('pointercancel', onEnd)
    keys.addEventListener('lostpointercapture', onEnd)

    const lit = subscribeLit((set) => {
      for (const [m, n] of el) {
        const on = set.has(m)
        if ((n.dataset.lit === 'true') !== on) n.dataset.lit = on ? 'true' : 'false'
      }
    })

    // keyboard
    let kd: ((e: KeyboardEvent) => void) | null = null
    let ku: ((e: KeyboardEvent) => void) | null = null
    if (keyboardEnabled) {
      kd = (e) => {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return
        if (e.code === OCTAVE_DOWN_CODE || e.code === OCTAVE_UP_CODE) {
          base.current = shiftBase(base.current, e.code === OCTAVE_UP_CODE ? 1 : -1)
          return
        }
        const midi = keyToMidi(e.code, base.current)
        if (midi === null) return
        e.preventDefault()
        press(`k${e.code}`, midi, performance.now())
      }
      ku = (e) => release(`k${e.code}`)
      window.addEventListener('keydown', kd)
      window.addEventListener('keyup', ku)
    }
    window.addEventListener('blur', releaseAll)

    // mini-map window follows the scroll without React
    const updateMap = () => {
      const w = mapWin.current
      if (!w) return
      const total = sc.scrollWidth || 1
      w.style.width = `${Math.min(100, (sc.clientWidth / total) * 100)}%`
      w.style.transform = `translateX(${(sc.scrollLeft / sc.clientWidth) * 100}%)`
    }
    sc.addEventListener('scroll', updateMap, { passive: true })
    // The window also changes size when the zoom or the screen changes, not only on scroll.
    const ro = new ResizeObserver(updateMap)
    ro.observe(sc)
    ro.observe(keys)
    updateMap()

    return () => {
      keys.removeEventListener('pointerdown', onDown)
      keys.removeEventListener('pointermove', onMove)
      keys.removeEventListener('pointerup', onEnd)
      keys.removeEventListener('pointercancel', onEnd)
      keys.removeEventListener('lostpointercapture', onEnd)
      if (kd) window.removeEventListener('keydown', kd)
      if (ku) window.removeEventListener('keyup', ku)
      window.removeEventListener('blur', releaseAll)
      sc.removeEventListener('scroll', updateMap)
      ro.disconnect()
      lit()
      releaseAll()
    }
  }, [keyboardEnabled])

  // start with middle C at the left edge when the window is narrower than the keyboard
  useEffect(() => {
    const sc = scroller.current
    if (!sc) return
    if (octaves >= 3) {
      sc.scrollLeft = 0
      return
    }
    if (sc.scrollWidth <= sc.clientWidth + 1) return
    const c4 = sc.querySelector<HTMLElement>(`[data-midi="${MIDI_C4}"]`)
    sc.scrollLeft = Math.max(0, (c4?.offsetLeft ?? 0) - 4)
  }, [octaves])

  const jump = (octaveIndex: number) => {
    const sc = scroller.current
    const c = sc?.querySelector<HTMLElement>(`[data-midi="${48 + octaveIndex * 12}"]`)
    if (sc && c) sc.scrollTo({ left: c.offsetLeft - 4, behavior: 'smooth' })
  }

  const keyEls = useMemo(
    () =>
      KEYS.map((k) => {
        if (k.black) {
          return (
            <div
              key={k.midi}
              role="button"
              aria-label={`${noteName(k.midi, 'solfege')} (${noteName(k.midi, 'letter')})`}
              data-midi={k.midi}
              data-down="false"
              data-lit="false"
              className="key-black"
              style={{
                left: `${(k.whiteIndex + 1) * WHITE_W - BLACK_W / 2}%`,
                width: `${BLACK_W}%`,
              }}
            />
          )
        }
        const color = noteColor(k.midi)
        return (
          <div
            key={k.midi}
            role="button"
            aria-label={noteNameWithOctave(k.midi, 'solfege')}
            data-midi={k.midi}
            data-down="false"
            data-lit="false"
            data-snap={naturalIndex(k.midi) === 0}
            data-colored={coloredKeys}
            className="key-white"
            style={coloredKeys && color ? ({ '--kc': color } as CSSProperties) : undefined}
          >
            {k.midi === MIDI_C4 && <span className="mid-c-dot" aria-hidden="true" />}
            <span className="key-label">{labelFor(k, labelMode)}</span>
          </div>
        )
      }),
    [coloredKeys, labelMode],
  )

  return (
    <div ref={root} className="piano" style={{ '--vis': octaves * 7 } as CSSProperties}>
      <div ref={bubble} className="key-bubble" data-show="false" aria-hidden="true" />
      <div ref={scroller} className="piano-scroll">
        <div ref={keysEl} className="piano-keys" onContextMenu={(e) => e.preventDefault()}>
          {keyEls.filter((_, i) => !KEYS[i]?.black)}
          {keyEls.filter((_, i) => KEYS[i]?.black)}
        </div>
      </div>
      <div className="piano-map" role="group" aria-label="Quãng tám">
        <div ref={mapWin} className="piano-map-win" aria-hidden="true" />
        {[0, 1, 2].map((o) => (
          <button
            key={o}
            type="button"
            className="piano-map-btn"
            aria-label={`Quãng tám ${o + 1}`}
            onClick={() => jump(o)}
          >
            {noteNameWithOctave(48 + o * 12, 'solfege')}
          </button>
        ))}
      </div>
    </div>
  )
}

export const Piano = memo(PianoBase)
