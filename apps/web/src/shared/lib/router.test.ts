import { describe, expect, it, vi } from 'vitest'
import {
  createLocationStore,
  type LocationEnv,
  matchPath,
  parseLocation,
  splitPath,
} from './router'

function fakeEnv(start = '/') {
  let url = start
  const history: string[] = [start]
  let cb: (() => void) | null = null
  const env: LocationEnv = {
    read: () => url,
    push: (u) => {
      url = u
      history.push(u)
    },
    replace: (u) => {
      url = u
      history[history.length - 1] = u
    },
    listen(c) {
      cb = c
      return () => {
        cb = null
      }
    },
  }
  return {
    env,
    history,
    back() {
      history.pop()
      url = history[history.length - 1] ?? '/'
      cb?.()
    },
    listening: () => cb !== null,
  }
}

describe('splitPath', () => {
  it('splits, decodes and drops empty segments and the query', () => {
    expect(splitPath('/gv/lop/2A3/')).toEqual(['gv', 'lop', '2A3'])
    expect(splitPath('/')).toEqual([])
    expect(splitPath('/tv/a%20b?x=1')).toEqual(['tv', 'a b'])
  })
  it('keeps a malformed escape instead of throwing', () => {
    expect(splitPath('/x/%E0%A4%A')).toEqual(['x', '%E0%A4%A'])
  })
})

describe('matchPath', () => {
  it('matches literals and params', () => {
    expect(matchPath('/tv/:code', '/tv/ABC123')).toEqual({ code: 'ABC123' })
    expect(matchPath('/gv/lop/:id', '/gv/lop/c-1')).toEqual({ id: 'c-1' })
    expect(matchPath('/', '/')).toEqual({})
  })
  it('requires the whole path unless the pattern ends in *', () => {
    expect(matchPath('/tv/:code', '/tv')).toBeNull()
    expect(matchPath('/tv/:code', '/tv/a/b')).toBeNull()
    expect(matchPath('/thiet-ke', '/thiet-ke/x')).toBeNull()
    expect(matchPath('/gv/*', '/gv')).toEqual({ '*': '' })
    expect(matchPath('/gv/*', '/gv/lop/2A3')).toEqual({ '*': 'lop/2A3' })
    expect(matchPath('/gv/*', '/hs/lop')).toBeNull()
  })
})

describe('parseLocation', () => {
  it('separates the path and the query', () => {
    const l = parseLocation('/?ma=SQV-2058&x=1')
    expect(l.path).toBe('/')
    expect(l.search.get('ma')).toBe('SQV-2058')
    expect(parseLocation('/gv').search.get('ma')).toBeNull()
  })
})

describe('location store', () => {
  it('pushes, replaces and notifies subscribers', () => {
    const f = fakeEnv('/')
    const s = createLocationStore(f.env)
    const cb = vi.fn()
    const off = s.subscribe(cb)
    s.navigate('/gv/lop')
    expect(s.get()).toBe('/gv/lop')
    expect(cb).toHaveBeenCalledTimes(1)
    s.navigate('/gv/lop')
    expect(cb).toHaveBeenCalledTimes(1)
    s.navigate('/gv', { replace: true })
    expect(f.history).toEqual(['/', '/gv'])
    off()
  })
  it('follows back navigation and detaches the listener when nobody listens', () => {
    const f = fakeEnv('/')
    const s = createLocationStore(f.env)
    const cb = vi.fn()
    const off = s.subscribe(cb)
    expect(f.listening()).toBe(true)
    s.navigate('/a')
    f.back()
    expect(s.get()).toBe('/')
    expect(cb).toHaveBeenCalledTimes(2)
    off()
    expect(f.listening()).toBe(false)
  })
})
