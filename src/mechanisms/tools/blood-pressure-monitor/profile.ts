// Radii of the soft shapes (arm, cuff, artery) as functions of x. Pure numbers: no three.js.
// build.ts uses them to create the surfaces and pose.ts to deform them as the pressure changes.
import { ARM, ARTERY, CUFF, GRAPH } from './spec'

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** 0..1 bump over [x0, x1]: 1 in the middle, 0 outside, rounded ends (super-ellipse of exponent `pow`) */
export function bump(x: number, x0: number, x1: number, pow: number) {
  const t = Math.abs((2 * (x - (x0 + x1) / 2)) / (x1 - x0))
  return t >= 1 ? 0 : Math.pow(1 - Math.pow(t, pow), 1 / pow)
}

/** n+1 values from a to b, crowded toward both ends (so rounded caps are smooth) */
export function cosineRows(n: number, a: number, b: number) {
  return Array.from(
    { length: n + 1 },
    (_, i) => a + (b - a) * (0.5 - 0.5 * Math.cos((Math.PI * i) / n)),
  )
}

/** how hard the cuff squeezes, 0..1 */
export const squeezeOf = (p: number) => clamp(p / ARM.squeezeP, 0, 1)
export const cuffBump = (x: number) => bump(x, CUFF.x[0], CUFF.x[1], CUFF.endPow)

/** radius of the skin: tapered, round at both ends, pressed in under the cuff */
export function armRadius(x: number, p: number) {
  const [x0, x1] = ARM.x
  const base = ARM.rShoulder + (ARM.rElbow - ARM.rShoulder) * ((x - x0) / (x1 - x0))
  const dEnd = Math.min(x - x0, x1 - x)
  const cap = dEnd >= ARM.cap ? 1 : Math.sqrt(Math.max(0, 1 - ((ARM.cap - dEnd) / ARM.cap) ** 2))
  const dent = ARM.squeeze * squeezeOf(p) * bump(x, CUFF.x[0], CUFF.x[1], 3)
  return base * cap * (1 - dent)
}

/** the air chamber of the cuff gets thicker as it fills */
export const bladderThickness = (p: number) =>
  CUFF.bladderMin + (CUFF.bladderMax - CUFF.bladderMin) * squeezeOf(p)
export const bladderInner = (x: number, p: number) => armRadius(x, p) + CUFF.gap
export const bladderOuter = (x: number, p: number) =>
  bladderInner(x, p) + bladderThickness(p) * cuffBump(x)

export const clothX = [CUFF.x[0] - CUFF.clothMargin, CUFF.x[1] + CUFF.clothMargin] as const
export const clothInner = (x: number, p: number) => bladderOuter(x, p) + CUFF.gap
export const clothOuter = (x: number, p: number) =>
  clothInner(x, p) + CUFF.clothThick * bump(x, clothX[0], clothX[1], CUFF.endPow)

/** Cross-section of the artery at x: `open` 0..1 under the cuff, `pulse` 0..1 the swing of the beat. */
export function arteryRadii(x: number, open: number, pulse: number) {
  const under = bump(x, CUFF.x[0] - 0.2, CUFF.x[1] + 0.2, 3)
  const lumen = 1 - under * (1 - Math.max(ARTERY.minOpen, open))
  const swell = 1 + ARTERY.pulseSwell * pulse * (1 - under)
  return { ry: ARTERY.r * swell * lumen, rz: ARTERY.r * swell * (1 + ARTERY.flatten * (1 - lumen)) }
}

// ---- the graph: cuff pressure to x (high on the left, falling to the right) and pulse height to y ----

export const graphX = (p: number) =>
  GRAPH.x[0] +
  clamp((GRAPH.pLeft - p) / (GRAPH.pLeft - GRAPH.pRight), 0, 1) * (GRAPH.x[1] - GRAPH.x[0])
export const graphY = (a: number) =>
  GRAPH.y[0] + clamp(a / GRAPH.ampTop, 0, 1.04) * (GRAPH.y[1] - GRAPH.y[0])
