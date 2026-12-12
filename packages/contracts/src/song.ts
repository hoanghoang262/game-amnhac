import { at, id, oneOf, type Parsed, rec, run, str } from './validate'

/** Song library (minimal for now): summaries only; the melody format arrives with node P6. */

export const SONG_SOURCES = ['musicxml', 'midi', 'abc', 'tay'] as const
export type SongSourceKind = (typeof SONG_SOURCES)[number]
export const SONG_SOURCE_LABELS: Record<SongSourceKind, string> = {
  musicxml: 'MusicXML',
  midi: 'MIDI',
  abc: 'ABC',
  tay: 'Nhập tay',
}

export type SongStatus = 'nhap-ai' | 'da-duyet'
export const SONG_STATUSES: readonly SongStatus[] = ['nhap-ai', 'da-duyet']

export interface SongSummary {
  id: string
  title: string
  source: SongSourceKind
  /** Author and copyright line, e.g. "Dân ca". Empty when unknown. */
  author: string
  status: SongStatus
}

export function readSong(v: unknown, path = 'song'): SongSummary {
  const o = rec(v, path)
  return {
    id: id(o.id, at(path, 'id')),
    title: str(o.title, at(path, 'title'), 120),
    source: oneOf(o.source, at(path, 'source'), SONG_SOURCES),
    author: str(o.author, at(path, 'author'), 200, 0),
    status: oneOf(o.status, at(path, 'status'), SONG_STATUSES),
  }
}

export const parseSongSummary = (d: unknown): Parsed<SongSummary> => run(() => readSong(d))
