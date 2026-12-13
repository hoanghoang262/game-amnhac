export interface SerializedSvg {
  markup: string
  width: number
  height: number
}

const STYLE_PROPS = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-opacity',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'letter-spacing',
  'visibility',
  'display',
] as const

/** Extract reliable logical dimensions from an `SVGSVGElement`. */
export function measureSvgDimensions(svg: SVGSVGElement): { width: number; height: number } {
  const vb = svg.viewBox?.baseVal
  if (vb && vb.width > 0 && vb.height > 0) {
    return { width: vb.width, height: vb.height }
  }
  const rect = svg.getBoundingClientRect?.()
  if (rect && rect.width > 0 && rect.height > 0) {
    return { width: rect.width, height: rect.height }
  }
  const w = Number.parseFloat(svg.getAttribute('width') ?? '')
  const h = Number.parseFloat(svg.getAttribute('height') ?? '')
  return {
    width: Number.isFinite(w) && w > 0 ? w : 960,
    height: Number.isFinite(h) && h > 0 ? h : 480,
  }
}

/**
 * Clone an `SVGSVGElement` and inline resolved computed styles on every element so CSS custom
 * properties (`var(--note-do)`, `var(--ink)`, etc.) render faithfully when rasterized offline.
 */
export function cloneSvgWithInlinedStyles(svgElement: SVGSVGElement): SerializedSvg {
  const { width, height } = measureSvgDimensions(svgElement)
  const clone = svgElement.cloneNode(true) as SVGSVGElement

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))

  const canCompute = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
  const srcQueue: Element[] = [svgElement]
  const dstQueue: Element[] = [clone]

  while (srcQueue.length > 0 && dstQueue.length > 0) {
    const src = srcQueue.shift()
    const dst = dstQueue.shift()
    if (!src || !dst) break

    // Strip any unsafe or external URL references so rasterization stays 100% offline.
    for (const attr of ['href', 'xlink:href']) {
      const val = dst.getAttribute(attr)
      if (val && /^https?:\/\//i.test(val.trim())) {
        dst.removeAttribute(attr)
      }
    }

    if (canCompute) {
      const computed = window.getComputedStyle(src)
      const styleTarget = (dst as unknown as SVGElement).style
      if (styleTarget) {
        for (const prop of STYLE_PROPS) {
          const val = computed.getPropertyValue(prop)
          if (val) styleTarget.setProperty(prop, val)
        }
      }
    }

    const srcChildren = Array.from(src.children)
    const dstChildren = Array.from(dst.children)
    const count = Math.min(srcChildren.length, dstChildren.length)
    for (let i = 0; i < count; i++) {
      const sc = srcChildren[i]
      const dc = dstChildren[i]
      if (sc && dc) {
        srcQueue.push(sc)
        dstQueue.push(dc)
      }
    }
  }

  // Remove any script nodes defensively.
  for (const script of Array.from(clone.querySelectorAll('script'))) {
    script.remove()
  }

  const serializer = new XMLSerializer()
  const markup = serializer.serializeToString(clone)
  return { markup, width, height }
}
