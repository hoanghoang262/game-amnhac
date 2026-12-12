import type { Timeline } from '@vonhac/core'
import { audio } from './engine'
import { type PlayOptions, Scheduler } from './scheduler'

/** Shared playback transport: the look-ahead scheduler wired to the audio engine and its clock. */
class Transport {
  private readonly scheduler = new Scheduler(audio, { now: () => audio.now() })

  get playing(): boolean {
    return this.scheduler.playing
  }

  /** Start playing a timeline. Must be called from a user gesture the first time (unlocks audio). */
  play(options: PlayOptions): void {
    void audio.unlock()
    this.scheduler.start(options)
  }

  stop(): void {
    this.scheduler.stop()
    audio.allOff()
  }

  setBpm(bpm: number): void {
    this.scheduler.setBpm(bpm)
  }

  setLoop(loop: boolean): void {
    this.scheduler.setLoop(loop)
  }

  setMetronome(on: boolean): void {
    this.scheduler.setMetronome(on)
  }
}

export const transport = new Transport()
export type { PlayOptions, Timeline }
