import type { PercId } from '@vonhac/contracts'
import { barTickX, type ScoreLayout } from '@vonhac/core'
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { onEditorFx } from '@/entities/score'
import { subscribePlayhead } from '@/features/playback'
import { type Fit, G } from './fit'
import { reduced, SCROLL_TOP_PAD_PX } from './scoreGeometry'

/**
 * Zero-React-render playback synchronization (DOM data attributes + GPU `translate3d` playhead beam
 * + pooled Web Animations API percussion ripple bursts) plus editor place/refusal micro-animations.
 */
export function useScorePlaybackSync({
  fit,
  layout,
  shown,
  paginated,
  hasStaff,
  onPage,
  stageRef,
  scrollRef,
  canvasRef,
  fxRef,
  playheadRef,
}: {
  fit: Fit | null
  layout: ScoreLayout | undefined
  shown: number
  paginated: boolean
  hasStaff: boolean
  onPage: ((page: number) => void) | undefined
  stageRef: RefObject<HTMLDivElement | null>
  scrollRef: RefObject<HTMLDivElement | null>
  canvasRef: RefObject<HTMLDivElement | null>
  fxRef: RefObject<HTMLDivElement | null>
  playheadRef: RefObject<HTMLDivElement | null>
}) {
  const lastBar = useRef<number | null>(null)
  const lastSystem = useRef<number>(-1)
  const barHiMapRef = useRef<Map<number, Element>>(new Map())
  const noteMapRef = useRef<Map<string, Element>>(new Map())
  const lyricMapRef = useRef<Map<string, Element[]>>(new Map())
  const hitMapRef = useRef<Map<string, { x: number; y: number; inst: PercId }>>(new Map())
  const badgeMapRef = useRef<Map<string, HTMLElement[]>>(new Map())

  const rebuildDomCaches = useCallback(() => {
    const canvas = canvasRef.current
    const barMap = new Map<number, Element>()
    const noteMap = new Map<string, Element>()
    const lyricMap = new Map<string, Element[]>()
    const hitMap = new Map<string, { x: number; y: number; inst: PercId }>()
    const badgeMap = new Map<string, HTMLElement[]>()

    if (canvas) {
      for (const el of canvas.querySelectorAll('.bar-hi[data-hi]')) {
        barMap.set(Number(el.getAttribute('data-hi')), el)
      }
      for (const el of canvas.querySelectorAll('.note[data-n]')) {
        const k = el.getAttribute('data-n')
        if (k) noteMap.set(k, el)
      }
      for (const el of canvas.querySelectorAll('.lyric[data-lyric]')) {
        const k = el.getAttribute('data-lyric')
        if (!k) continue
        const list = lyricMap.get(k)
        if (list) list.push(el)
        else lyricMap.set(k, [el])
      }
      for (const el of canvas.querySelectorAll('.hit[data-h]')) {
        const k = el.getAttribute('data-h')
        const x = Number(el.getAttribute('data-px'))
        const y = Number(el.getAttribute('data-py'))
        const inst = el.getAttribute('data-inst') as PercId | null
        if (k && inst && Number.isFinite(x) && Number.isFinite(y)) {
          hitMap.set(k, { x, y, inst })
        }
      }
    }
    if (stageRef.current) {
      for (const el of stageRef.current.querySelectorAll<HTMLElement>('[data-track-badge]')) {
        const id = el.dataset.trackBadge
        if (!id) continue
        const list = badgeMap.get(id)
        if (list) list.push(el)
        else badgeMap.set(id, [el])
      }
    }
    barHiMapRef.current = barMap
    noteMapRef.current = noteMap
    lyricMapRef.current = lyricMap
    hitMapRef.current = hitMap
    badgeMapRef.current = badgeMap
  }, [canvasRef, stageRef])

  const placeHi = useCallback(() => {
    for (const el of barHiMapRef.current.values()) {
      if (el.hasAttribute('data-on')) el.removeAttribute('data-on')
    }
    const bar = lastBar.current
    if (bar !== null) {
      barHiMapRef.current.get(bar)?.setAttribute('data-on', 'true')
    }
  }, [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuild DOM caches when staff visibility changes
  useLayoutEffect(() => {
    if (layout) {
      rebuildDomCaches()
      placeHi()
    }
  }, [layout, hasStaff, rebuildDomCaches, placeHi])

  useEffect(() => {
    let lastBeamH = -1
    let lastBeamX = Number.NaN
    let lastBeamY = Number.NaN
    let beamVisible = false
    let burstCursor = 0
    const soundingCounts = new Map<string, number>()

    const pool: HTMLDivElement[] = []
    if (fxRef.current) {
      for (let i = 0; i < 6; i++) {
        const d = document.createElement('div')
        d.className = 'pic-burst'
        fxRef.current.appendChild(d)
        pool.push(d)
      }
    }

    const setTrackSounding = (trackId: string, delta: 1 | -1) => {
      const prev = soundingCounts.get(trackId) ?? 0
      const next = Math.max(0, prev + delta)
      soundingCounts.set(trackId, next)
      if (prev > 0 === next > 0) return
      const badges = badgeMapRef.current.get(trackId)
      if (!badges) return
      const curSys = String(Math.max(0, lastSystem.current))
      for (const badge of badges) {
        if (next > 0 && badge.dataset.sysBadge === curSys) badge.dataset.sounding = 'true'
        else if (badge.hasAttribute('data-sounding')) badge.removeAttribute('data-sounding')
      }
    }

    let scrollRafId: number | null = null
    let pendingScrollSys: { y: number; height: number } | null = null

    const cancelPendingScroll = () => {
      pendingScrollSys = null
      if (scrollRafId !== null) {
        cancelAnimationFrame(scrollRafId)
        scrollRafId = null
      }
    }

    const scheduleSystemScroll = (sysLayout: { y: number; height: number }) => {
      pendingScrollSys = sysLayout
      if (scrollRafId !== null) return
      scrollRafId = requestAnimationFrame(() => {
        scrollRafId = null
        const target = pendingScrollSys
        pendingScrollSys = null
        const sc = scrollRef.current
        if (!target || !sc || !fit || sc.clientHeight === 0) return
        if (stageRef.current?.closest('[aria-hidden="true"], [inert]')) return
        const top = Math.max(0, target.y * fit.s)
        const bottom = SCROLL_TOP_PAD_PX + (target.y + target.height) * fit.s
        if (top < sc.scrollTop || bottom > sc.scrollTop + sc.clientHeight - 32) {
          sc.scrollTo({ top, behavior: reduced() ? 'auto' : 'smooth' })
        }
      })
    }

    const unsub = subscribePlayhead((ev) => {
      const beam = playheadRef.current
      if (ev.kind === 'bar') {
        lastBar.current = ev.bar
        placeHi()
        const barLayout = layout?.bars[ev.bar]
        if (paginated && onPage && barLayout && barLayout.page !== shown) {
          onPage(barLayout.page)
        } else if (!paginated && barLayout && barLayout.system !== lastSystem.current) {
          lastSystem.current = barLayout.system
          const sysLayout = layout?.systems[barLayout.system]
          if (sysLayout && fit) {
            scheduleSystemScroll(sysLayout)
          }
        }
        return
      }
      if (ev.kind === 'start' || ev.kind === 'stop') {
        cancelPendingScroll()
        lastBar.current = null
        lastSystem.current = -1
        lastBeamH = -1
        lastBeamX = Number.NaN
        lastBeamY = Number.NaN
        soundingCounts.clear()
        for (const el of noteMapRef.current.values()) {
          if (el.hasAttribute('data-on')) el.removeAttribute('data-on')
        }
        for (const list of lyricMapRef.current.values()) {
          for (const el of list) {
            if (el.hasAttribute('data-on')) el.removeAttribute('data-on')
          }
        }
        for (const list of badgeMapRef.current.values()) {
          for (const el of list) el.removeAttribute('data-sounding')
        }
        if (beam && beamVisible) {
          beam.style.opacity = '0'
          beamVisible = false
        }
        placeHi()
        return
      }
      const e = ev.e

      if (ev.kind === 'on' && beam && layout && fit) {
        const barLayout = layout.bars[e.bar]
        const sysLayout = barLayout ? layout.systems[barLayout.system] : undefined
        if (barLayout && sysLayout && (!paginated || barLayout.page === shown)) {
          const tickInBar = Math.max(0, Math.min(barLayout.ticks, e.tick - barLayout.startTick))
          const vx = barLayout.innerX + layout.metrics.headInset + barTickX(barLayout, tickInBar)
          const pxX = Math.round(vx * fit.s)
          const bandTop = layout.melodyHidden
            ? sysLayout.y + G * 0.5
            : Math.max(sysLayout.y + G * 1.5, sysLayout.staff.topY - G * 2.15)
          const pxY = Math.round(bandTop * fit.s)
          const pxH = Math.round(
            Math.max(40, sysLayout.y + sysLayout.height - layout.metrics.systemGap - bandTop) *
              fit.s,
          )
          if (pxH !== lastBeamH) {
            beam.style.height = `${pxH}px`
            lastBeamH = pxH
          }
          if (pxX !== lastBeamX || pxY !== lastBeamY) {
            beam.style.transform = `translate3d(${pxX - 13}px, ${pxY}px, 0)`
            lastBeamX = pxX
            lastBeamY = pxY
          }
          if (!beamVisible) {
            beam.style.opacity = '1'
            beamVisible = true
          }
        }
      }

      if (!e.rest) {
        setTrackSounding(e.track, ev.kind === 'on' ? 1 : -1)
      }

      if (e.midi !== null || e.track === 'melody' || e.track.startsWith('m')) {
        if (e.rest) return
        const key = e.track === 'melody' ? `${e.bar}:${e.index}` : `${e.track}:${e.bar}:${e.index}`
        const el = noteMapRef.current.get(key)
        if (ev.kind === 'on') el?.setAttribute('data-on', 'true')
        else el?.removeAttribute('data-on')
        if (e.track === 'melody') {
          const lyricEls = lyricMapRef.current.get(`${e.bar}:${e.index}`)
          if (lyricEls) {
            for (const le of lyricEls) {
              if (ev.kind === 'on') le.setAttribute('data-on', 'true')
              else le.removeAttribute('data-on')
            }
          }
        }
        return
      }

      if (ev.kind !== 'on' || e.rest || reduced() || !fit || pool.length === 0) return
      const hit = hitMapRef.current.get(`${e.track}:${e.bar}:${e.index}`)
      if (!hit) return
      const fx = pool[burstCursor % pool.length] as HTMLDivElement
      burstCursor += 1
      const cx = Math.round(hit.x * fit.s - 14)
      const cy = Math.round(hit.y * fit.s - 14)
      fx.animate(
        [
          { transform: `translate3d(${cx}px, ${cy}px, 0) scale(0.7)`, opacity: 0.9 },
          { transform: `translate3d(${cx}px, ${cy}px, 0) scale(1.65)`, opacity: 0 },
        ],
        { duration: 240, easing: 'ease-out' },
      )
    })

    return () => {
      cancelPendingScroll()
      unsub()
      for (const d of pool) d.remove()
    }
  }, [layout, shown, onPage, placeHi, fit, paginated, fxRef, playheadRef, scrollRef, stageRef])

  // ---- fx: pop on place, wiggle on refusal ----
  useEffect(() => {
    return onEditorFx((fx) => {
      if (reduced()) return
      requestAnimationFrame(() => {
        const svg = canvasRef.current
        if (!svg) return
        if (fx.kind === 'placed') {
          const sel = fx.row
            ? `[data-h="${fx.row}:${fx.bar}:${fx.index}"] .pop`
            : fx.trackId && fx.trackId !== 'melody'
              ? `[data-n="${fx.trackId}:${fx.bar}:${fx.index}"] .pop`
              : `[data-n="${fx.bar}:${fx.index}"] .pop`
          svg
            .querySelector(sel)
            ?.animate(
              [
                { transform: 'scale(0.4)', opacity: 0.2 },
                { transform: 'scale(1.15)', opacity: 1 },
                { transform: 'scale(1)' },
              ],
              { duration: 240, easing: 'ease-out' },
            )
        } else if (fx.bar !== null) {
          for (const el of svg.querySelectorAll(`[data-bar="${fx.bar}"]`)) {
            el.animate(
              [
                { transform: 'translateX(0)' },
                { transform: 'translateX(-5px)' },
                { transform: 'translateX(5px)' },
                { transform: 'translateX(-3px)' },
                { transform: 'translateX(0)' },
              ],
              { duration: 300 },
            )
          }
        }
      })
    })
  }, [canvasRef])
}
