import { audio } from '@/shared/audio'
import { getPrefs } from '@/shared/settings/prefs'

const rustleNoiseCache = new WeakMap<AudioContext, AudioBuffer>()

/** Deterministic 0.25s soft white-noise buffer for offline paper-rustle synthesis. */
function getPaperNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const cached = rustleNoiseCache.get(ctx)
  if (cached) return cached
  const rate = ctx.sampleRate || 44100
  const length = Math.max(1, Math.floor(rate * 0.26))
  const buf = ctx.createBuffer(1, length, rate)
  const data = buf.getChannelData(0)
  let seed = 73856093
  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    data[i] = seed / 2147483648 - 1
  }
  rustleNoiseCache.set(ctx, buf)
  return buf
}

/**
 * Play a gentle, offline Web Audio paper-rustle sound on page flip.
 * Respects muted volume, `prefers-reduced-motion: reduce`, and safe AudioContext availability.
 */
export function playPageFlipSound(dir: 'next' | 'prev' = 'next'): void {
  if (typeof window === 'undefined') return
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return
  }
  const prefs = getPrefs()
  if (!Number.isFinite(prefs.volume) || prefs.volume <= 0.01) return

  void audio.unlock()
  const g = audio.graph()
  if (g?.ctx.state !== 'running') return

  try {
    const { ctx, master } = g
    const now = ctx.currentTime
    const dur = 0.19

    const src = ctx.createBufferSource()
    src.buffer = getPaperNoiseBuffer(ctx)

    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.4
    const startFreq = dir === 'next' ? 1480 : 820
    const endFreq = dir === 'next' ? 680 : 1420
    bp.frequency.setValueAtTime(startFreq, now)
    bp.frequency.exponentialRampToValueAtTime(endFreq, now + dur)

    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 420

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.11, now + 0.028)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)

    src.connect(bp)
    bp.connect(hp)
    hp.connect(gain)
    gain.connect(master)

    src.onended = () => {
      src.disconnect()
      bp.disconnect()
      hp.disconnect()
      gain.disconnect()
    }
    src.start(now)
    src.stop(now + dur + 0.02)
  } catch {
    /* ignore Web Audio failure on constrained environments */
  }
}
