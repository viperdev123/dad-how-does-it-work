// The gas path as functions of x, shared by the scene builder and the air streaks. No three.js.
import { CASE, CASE_WALL, HUB, NACELLE, STREAKS } from './spec'

type Pts = readonly (readonly [number, number])[]

/** Piecewise-linear lookup that holds the end values outside the range. */
export function lookup(pts: Pts, x: number): number {
  if (x <= pts[0][0]) return pts[0][1]
  for (let i = 1; i < pts.length; i++)
    if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1]
      const [x1, y1] = pts[i]
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
    }
  return pts[pts.length - 1][1]
}

export const hubR = (x: number) => lookup(HUB, x)
export const caseR = (x: number) => lookup(CASE, x)
/** outside of the core casing: the inner wall of the bypass duct */
export const coreOuterR = (x: number) => caseR(x) + CASE_WALL
export const nacelleInnerR = (x: number) => lookup(NACELLE.inner, x)

/** `n + 1` points of a profile between x0 and x1. */
export function sample(pts: Pts, x0: number, x1: number, n: number): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / n
    return [x, lookup(pts, x)]
  })
}

const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * Radius of an air streak at x. `lane` 0 is the core stream, 1 the bypass stream; `f` is 0..1 across
 * its lane. Before the splitter both streams share the inlet circle (core on the inside).
 */
export function streakRadius(lane: 0 | 1, f: number, x: number): number {
  const u = STREAKS.inset + f * (1 - 2 * STREAKS.inset)
  const post = lane === 0 ? lerp(hubR(x), caseR(x), u) : lerp(coreOuterR(x), nacelleInnerR(x), u)
  const inner = hubR(x)
  const outer = nacelleInnerR(x)
  const share = STREAKS.coreShare
  const g = lane === 0 ? u * share : share + u * (1 - share)
  const pre = lerp(inner, outer, g)
  return lerp(pre, post, smooth((x - (STREAKS.splitX - 0.8)) / 0.8))
}
