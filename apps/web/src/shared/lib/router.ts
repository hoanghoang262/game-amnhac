import { useSyncExternalStore } from 'react'

/** Tiny history-API router (no dependency): path matching, navigation, and a React hook. */

/** Split "/gv/lop/2A3/" into ["gv","lop","2A3"] (decoded). */
export function splitPath(path: string): string[] {
  return (
    path
      .split('?')[0]
      ?.split('/')
      .filter(Boolean)
      .map((s) => {
        try {
          return decodeURIComponent(s)
        } catch {
          return s
        }
      }) ?? []
  )
}

/**
 * Match a pattern such as "/tv/:code" or "/gv/*" against a path. Returns the params ("*" = the rest,
 * joined with "/") or null. A pattern without "*" must match the whole path.
 */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const pat = splitPath(pattern)
  const got = splitPath(path)
  const params: Record<string, string> = {}
  for (let i = 0; i < pat.length; i++) {
    const p = pat[i] as string
    if (p === '*') {
      params['*'] = got.slice(i).join('/')
      return params
    }
    const g = got[i]
    if (g === undefined) return null
    if (p.startsWith(':')) params[p.slice(1)] = g
    else if (p !== g) return null
  }
  return got.length === pat.length ? params : null
}

/** Where the router reads and writes the location; injectable so it can be tested without a browser. */
export interface LocationEnv {
  /** Current "path?search". */
  read(): string
  push(url: string): void
  replace(url: string): void
  /** Called when the user goes back/forward. */
  listen(cb: () => void): () => void
}

export interface LocationStore {
  get(): string
  subscribe(cb: () => void): () => void
  navigate(to: string, opts?: { replace?: boolean }): void
}

export function createLocationStore(env: LocationEnv): LocationStore {
  const subs = new Set<() => void>()
  const emit = () => {
    for (const s of subs) s()
  }
  let off: (() => void) | null = null
  return {
    get: () => env.read(),
    subscribe(cb) {
      subs.add(cb)
      if (subs.size === 1) off = env.listen(emit)
      return () => {
        subs.delete(cb)
        if (subs.size === 0) {
          off?.()
          off = null
        }
      }
    },
    navigate(to, opts) {
      if (to === env.read()) return
      if (opts?.replace) env.replace(to)
      else env.push(to)
      emit()
    },
  }
}

const browserEnv: LocationEnv = {
  read: () => window.location.pathname + window.location.search,
  push: (u) => window.history.pushState(null, '', u),
  replace: (u) => window.history.replaceState(null, '', u),
  listen(cb) {
    window.addEventListener('popstate', cb)
    return () => window.removeEventListener('popstate', cb)
  },
}

let browserStore: LocationStore | null = null
function store(): LocationStore {
  browserStore ??= createLocationStore(browserEnv)
  return browserStore
}

export interface Loc {
  path: string
  search: URLSearchParams
}

export function parseLocation(url: string): Loc {
  const i = url.indexOf('?')
  return {
    path: i < 0 ? url : url.slice(0, i),
    search: new URLSearchParams(i < 0 ? '' : url.slice(i + 1)),
  }
}

/** The current location; re-renders on navigation and on back/forward. */
export function useLocation(): Loc {
  const url = useSyncExternalStore(
    (cb) => store().subscribe(cb),
    () => store().get(),
    () => '/',
  )
  return parseLocation(url)
}

export const usePath = (): string => useLocation().path

export function navigate(to: string, opts?: { replace?: boolean }): void {
  store().navigate(to, opts)
  if (!opts?.replace) window.scrollTo?.(0, 0)
}

/**
 * Turn clicks on same-origin `<a href="/...">` into history navigation, so plain anchors in every
 * component work as router links. Modified clicks, `target`, `download` and `data-native` are left
 * to the browser. Returns the remover.
 */
export function installLinkInterceptor(): () => void {
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
    if (!a || a.target || a.hasAttribute('download') || a.dataset.native !== undefined) return
    const href = a.getAttribute('href') ?? ''
    if (!href.startsWith('/') || href.startsWith('//')) return
    e.preventDefault()
    navigate(href)
  }
  document.addEventListener('click', onClick)
  return () => document.removeEventListener('click', onClick)
}
