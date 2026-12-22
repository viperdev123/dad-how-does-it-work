// 2D outlines of the escapement parts, shared by the scene and the tests. Pure: no three.js.
import { D_EF, ESC, ESC_D, FORK_D, LEVER, POS, deg, type V2 } from './spec'

const TAU = Math.PI * 2

/**
 * Escape wheel outline (CCW polygon), tooth 0 centred on +X. Club-tipped teeth with a nearly radial
 * locking face on the leading side (the wheel turns counter-clockwise).
 */
export function escapeWheelOutline(): [number, number][] {
  const { teeth, rRoot, rTip } = ESC
  const { back, tipBack, tipFront, face } = ESC_D
  const pitch = TAU / teeth
  const pts: [number, number][] = []
  const P = (r: number, a: number) => pts.push([r * Math.cos(a), r * Math.sin(a)])
  const mid = rRoot + (rTip - rRoot) * 0.55
  for (let i = 0; i < teeth; i++) {
    const c = i * pitch
    P(rRoot, c - deg(back))
    P(mid, c - deg((back + tipBack) * 0.5 + 1.5))
    P(rTip, c - deg(tipBack))
    P(rTip, c + deg(tipFront))
    P(rTip - 0.012, c + deg(tipFront + 1.1))
    P(rRoot, c + deg(face))
    // the root between this tooth and the next one
    const gap0 = c + deg(face)
    const gap1 = c + pitch - deg(back)
    P(rRoot, gap0 + (gap1 - gap0) * 0.5)
  }
  return pts
}

/** A pallet stone as a rectangle in the fork's frame (origin: fork pivot, +x towards the escape wheel). */
export function stoneLocal(side: 1 | -1): V2[] {
  const h = LEVER.halfSpan
  const cx = D_EF - FORK_D.stoneR * Math.cos(h)
  const cy = side * FORK_D.stoneR * Math.sin(h)
  const rx = -Math.cos(h)
  const ry = side * Math.sin(h)
  const tx = -ry
  const ty = rx
  const hl = FORK_D.stoneLen / 2
  const hw = FORK_D.stoneW / 2
  return [
    [cx + rx * hl + tx * hw, cy + ry * hl + ty * hw],
    [cx + rx * hl - tx * hw, cy + ry * hl - ty * hw],
    [cx - rx * hl - tx * hw, cy - ry * hl - ty * hw],
    [cx - rx * hl + tx * hw, cy - ry * hl + ty * hw],
  ]
}

/** Direction (rad) of the fork's local +x axis in the scene at rest: from the fork pivot to the escape wheel. */
export const FORK_BASE = LEVER.axisAngle + Math.PI

/** A point in the fork's frame, with the fork turned by `psi`, expressed relative to the escape wheel. */
export function forkPointToWheel(p: V2, psi: number): V2 {
  const a = FORK_BASE + psi
  const c = Math.cos(a)
  const s = Math.sin(a)
  const x = POS.fork[0] + p[0] * c - p[1] * s - POS.escape[0]
  const y = POS.fork[1] + p[0] * s + p[1] * c - POS.escape[1]
  return [x, y]
}

/** Rotate a polygon about the origin. */
export const rotatePoly = (poly: readonly V2[], a: number): V2[] => {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return poly.map(([x, y]) => [x * c - y * s, x * s + y * c] as V2)
}

export const pointInPoly = (p: V2, poly: readonly V2[]) => {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
      inside = !inside
  }
  return inside
}

/** Smallest distance from a point to the polygon outline. */
export const distToPoly = (p: V2, poly: readonly V2[]) => {
  let best = Infinity
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l2 = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
  }
  return best
}

/** Signed clearance between two polygons: positive = gap, negative = deepest vertex penetration. */
export function clearance(a: readonly V2[], b: readonly V2[]) {
  let best = Infinity
  for (const p of a) {
    const d = distToPoly(p, b)
    best = Math.min(best, pointInPoly(p, b) ? -d : d)
  }
  for (const p of b) {
    const d = distToPoly(p, a)
    best = Math.min(best, pointInPoly(p, a) ? -d : d)
  }
  return best
}
