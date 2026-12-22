// Pure 2D geometry helpers (no three.js): cam outline, belt loop. Tested in geom.test.ts.
export type Pt = [number, number]
export interface Circle {
  x: number
  y: number
  r: number
}

const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

/** Convex hull, counter-clockwise (Andrew's monotone chain). */
export function convexHull(points: readonly Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (p.length < 3) return p
  const lower: Pt[] = []
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0)
      lower.pop()
    lower.push(q)
  }
  const upper: Pt[] = []
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0)
      upper.pop()
    upper.push(q)
  }
  lower.pop()
  upper.pop()
  return [...lower, ...upper]
}

/** Outline of the convex hull of several circles (a belt wrapped round pulleys). */
export function circleHull(circles: readonly Circle[], perCircle = 180): Pt[] {
  const pts: Pt[] = []
  for (const c of circles)
    for (let i = 0; i < perCircle; i++) {
      const a = (i / perCircle) * Math.PI * 2
      pts.push([c.x + c.r * Math.cos(a), c.y + c.r * Math.sin(a)])
    }
  return convexHull(pts)
}

/**
 * Cam lobe for a flat follower, built from two circles: the base circle and a nose circle.
 * Valve lift at cam angle β from the lobe tip is max(0, c·cos β + rn − base); the lobe touches
 * the follower on the nose while that is positive.
 */
export function camNose(base: number, lift: number, halfAngle: number) {
  const c = lift / (1 - Math.cos(halfAngle))
  return { c, rn: base - c * Math.cos(halfAngle) }
}
export const camLift = (base: number, c: number, rn: number, beta: number) =>
  Math.max(0, c * Math.cos(beta) + rn - base)

/** The lobe outline with the tip pointing +Y, counter-clockwise. */
export function camOutline(base: number, c: number, rn: number, perCircle = 120): Pt[] {
  return circleHull(
    [
      { x: 0, y: 0, r: base },
      { x: 0, y: c, r: rn },
    ],
    perCircle,
  )
}

/** Furthest reach of an outline in direction `beta` (radians clockwise from +Y): the follower height. */
export function support(outline: readonly Pt[], beta: number): number {
  const dx = Math.sin(beta)
  const dy = Math.cos(beta)
  let best = -Infinity
  for (const [x, y] of outline) best = Math.max(best, x * dx + y * dy)
  return best
}

export interface Loop {
  length: number
  /** position and unit tangent at arc length s (wraps) */
  at(s: number): { x: number; y: number; tx: number; ty: number }
}

/** A closed polyline parametrised by arc length. */
export function makeLoop(pts: readonly Pt[]): Loop {
  const n = pts.length
  const cum = [0]
  for (let i = 0; i < n; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % n]
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]))
  }
  const length = cum[n]
  return {
    length,
    at(s) {
      const u = ((s % length) + length) % length
      let lo = 0
      let hi = n
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1
        if (cum[mid] <= u) lo = mid
        else hi = mid
      }
      const a = pts[lo]
      const b = pts[(lo + 1) % n]
      const seg = cum[lo + 1] - cum[lo] || 1
      const f = (u - cum[lo]) / seg
      return {
        x: a[0] + (b[0] - a[0]) * f,
        y: a[1] + (b[1] - a[1]) * f,
        tx: (b[0] - a[0]) / seg,
        ty: (b[1] - a[1]) / seg,
      }
    },
  }
}

/** Offset a convex counter-clockwise polygon outwards by `d`. */
export function offsetConvex(pts: readonly Pt[], d: number): Pt[] {
  const n = pts.length
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n]
    const b = pts[(i + 1) % n]
    const tx = b[0] - a[0]
    const ty = b[1] - a[1]
    const len = Math.hypot(tx, ty) || 1
    return [p[0] + (ty / len) * d, p[1] - (tx / len) * d] as Pt
  })
}
