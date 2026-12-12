# shared/audio

Web Audio engine, all synthesised (no samples). Import from `@/shared/audio`.

## Band (classroom tool)

```ts
import { band, previewPerc, PERCUSSION, MELODY_TIMBRES } from '@/shared/audio'

band.play({
  // call from a user gesture (unlocks audio)
  events, // PlayEvent[] (local structural type; ticks = sixteenths, quarter = 4)
  bpm: 90,
  loop: { from: 16, to: 48 }, // optional, ticks, [from, to)
  startTick: 0,
  countInBeats: 2,
  isAccent: (e) => e.tick % 16 === 0, // strong-beat percussion; omit = all hits full level
  tracks: { melody: { instrument: 'dan-bau', volume: 0.8 }, r1: { volume: 0.6 } },
  onEvent,
  onEventEnd,
  onBar,
  onCountIn,
  onEnd,
})
band.setBpm(110) // live, affects notes not yet scheduled (<150 ms ahead)
band.setTrack('r1', { muted: true }) // also volume 0..1, solo, instrument; live
band.setLoop({ from: 0, to: 32 }) / band.setLoop(null)
band.stop()
previewPerc('trong') // single hit for pads / pickers
```

- `midi` must already include key and transpose. `time`/`duration` of events are ignored: timing comes
  from `tick`/`ticks` and the current bpm.
- Track ids = `PlayEvent.track` ('melody' or a rhythm row id). `instrument` applies to melody events.
  Percussion events carry `perc`; a silent percussion step can set `rest: true` (a null-midi event
  with no `perc` is also a rest). Rests still fire `onEvent`/`onBar`.
- Solo wins over mute state of others; muted/non-solo tracks keep running silently (gain 0).
- Callbacks run from the look-ahead timer (<= ~25 ms after the audio time). Write to refs / data
  attributes, never React state per note. `onEventEnd` is also fired for lit events on `stop()`.
- `onBar` fires on the first event of each bar per pass (so emit rest events for empty bars).
- Timing: the first note sounds `START_DELAY` (0.2 s) after `play`; the look-ahead ramps from
  0.25 s to `LOOKAHEAD_SECONDS` (0.35 s) over the first ~0.1 s so no step schedules a burst of
  voices. `band.prepare(trackIds)` makes the track buses ahead of Play; `audio.prewarm()` builds the
  (suspended) context while idle. `bandTiming` / `window.__vonhacBand` counts late sounds.
- Timbres: `piano`, `sao`, `xylophone`, `dan-bau` (+ notebook `musicbox`, `flute`). Percussion ids:
  `PERC_IDS`. Picker data (icon + Vietnamese label): `MELODY_TIMBRES`, `PERCUSSION`.
- Tests / custom sinks: `new BandPlayer(sink, clock)`, see `band.test.ts`.

## Notebook

`transport` (Scheduler on the eighth-note `Timeline`), `audio.noteOn`, `previewNote`: unchanged.
