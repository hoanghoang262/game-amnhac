import { useEffect, useState } from 'react'

/** Tiny hash router for the prototype: "#/gv/lop/2A3" -> ["gv", "lop", "2A3"]. */
function read(): string[] {
  const h = window.location.hash.replace(/^#\/?/, '')
  return h.split('?')[0]?.split('/').filter(Boolean).map(decodeURIComponent) ?? []
}

export function useHashRoute(): string[] {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => setRoute(read())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export function hrefTo(...parts: string[]): string {
  return `#/${parts.map(encodeURIComponent).join('/')}`
}

export function go(...parts: string[]): void {
  window.location.hash = hrefTo(...parts)
}
