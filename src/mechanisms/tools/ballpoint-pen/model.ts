// Click ballpoint pen: the ratchet, the spring and the rolling ball (docs/mechanisms/ballpoint-pen.md §2).
// Pure logic: no three.js.
import { MODEL, PHYS } from './spec'

/** `seated`: lugs rest in a slot. `down`: pushed out of the slot, turning the first half step.
 *  `up`: bottomed out, returning and turning the second half step toward the next slot. */
export type Phase = 'seated' | 'down' | 'up'

export interface PenState {
  /** the finger is on the button */
  pressing: boolean
  /** slow-motion toggle */
  slow: boolean
  /** write slider: where the paper should be, mm */
  write: number
  /** plunger travel from the retracted position, mm */
  p: number
  /** index of the slot the lugs are in; even = deep (retracted), odd = shallow (locked) */
  m: number
  phase: Phase
  /** the lugs have gone into the next slot and the button has not arrived at its stop yet */
  landing: boolean
  /** how far the paper has moved under the pen, mm */
  writePos: number
  /** the ball's turn since the start, rad (negative: the paper moves one way) */
  ballAngle: number
  /** distance the ball has rolled on the paper, mm */
  rollMm: number
  /** ink runs on the paper, merged [start, end] in mm of paper */
  runs: [number, number][]
  /** presses that moved the cam one step */
  presses: number
  /** clicks heard (for the sound) */
  clicks: number
}

export function createState(): PenState {
  return {
    pressing: false,
    slow: false,
    write: 0,
    p: PHYS.restTravel,
    m: 0,
    phase: 'seated',
    landing: false,
    writePos: 0,
    ballAngle: 0,
    rollMm: 0,
    runs: [],
    presses: 0,
    clicks: 0,
  }
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// ---------- the spring ----------
/** k = G d⁴ / (8 D³ n), N/mm */
export function springRate() {
  const { shearModulus: G, wireD: d, meanD: D, activeCoils: n } = PHYS.spring
  return (G * d ** 4) / (8 * D ** 3 * n)
}
/** force of the spring at a plunger travel, N (it is already compressed by the preload at rest) */
export function springForce(p: number) {
  return springRate() * (PHYS.spring.preload + p)
}
/** how much the spring is compressed, mm */
export const springCompression = (p: number) => PHYS.spring.preload + p

// ---------- the ratchet ----------
/** the angle between two slots, rad */
export const slotStep = () => (Math.PI * 2) / PHYS.slots
/** where the plunger stops when the lugs are in slot `m`: deep slots retract, shallow ones lock */
export const stopOf = (m: number) => (Math.abs(m) % 2 === 0 ? PHYS.restTravel : PHYS.lockTravel)
/** 0 while the lugs are held by the slot walls, 1 when the button bottoms out */
export const depth = (p: number) =>
  clamp((p - PHYS.wallTravel) / (PHYS.pressTravel - PHYS.wallTravel), 0, 1)
/** the plunger stop of the slot the lugs are going to land in */
export const targetStop = (s: Pick<PenState, 'm' | 'phase'>) =>
  stopOf(s.phase === 'up' ? s.m + 1 : s.m)

/** angle of the cam, rad. Each press and release turns it by one slot step, half on the way down, half on the way up. */
export function camAngle(s: PenState) {
  const step = slotStep()
  const u = depth(s.p)
  if (s.phase === 'down') return s.m * step + (step / 2) * u
  if (s.phase === 'up') return s.m * step + step / 2 + (step / 2) * (1 - u)
  return s.m * step
}

/** the settled pens a tour can start from; `bottom-*` is the button held down at the bottom, about to be let go */
export type PenKind = 'retracted' | 'locked' | 'bottom-from-retracted' | 'bottom-from-locked'

/** jump to a settled pen (tours open at any step) */
export function setPen(s: PenState, pen: PenKind) {
  const bottom = pen.startsWith('bottom')
  s.m = pen === 'locked' || pen === 'bottom-from-locked' ? 1 : 0
  s.phase = bottom ? 'up' : 'seated'
  s.p = bottom ? PHYS.pressTravel : stopOf(s.m)
  s.landing = false
  s.pressing = bottom
}

/** put the whole scene in a given state at once (tour steps, tests) */
export function setScene(
  s: PenState,
  patch: { pen?: PenKind; write?: number; pressing?: boolean; slow?: boolean },
) {
  if (patch.pen !== undefined) {
    setPen(s, patch.pen)
    s.runs.length = 0
    s.rollMm = 0
    s.ballAngle = 0
    s.presses = 0
  }
  if (patch.write !== undefined) {
    s.write = patch.write
    s.writePos = patch.write
  }
  if (patch.pressing !== undefined) s.pressing = patch.pressing
  if (patch.slow !== undefined) s.slow = patch.slow
}

/** how far the tip sticks out of the nose cone, mm (negative: hidden inside) */
export const tipOut = (p: number) => p - PHYS.hide
/** the ball touches the paper (the locked position, or pressed further) */
export const inContact = (s: PenState) => s.p >= PHYS.lockTravel - PHYS.contactTol

/** merge the ink run [a, b] into the sorted list */
export function addRun(runs: [number, number][], a: number, b: number) {
  let lo = Math.min(a, b)
  let hi = Math.max(a, b)
  const out: [number, number][] = []
  for (const r of runs) {
    if (r[1] < lo || r[0] > hi) out.push(r)
    else {
      lo = Math.min(lo, r[0])
      hi = Math.max(hi, r[1])
    }
  }
  out.push([lo, hi])
  out.sort((x, y) => x[0] - y[0])
  // a pen lifted many times: keep the most recent runs only
  while (out.length > PHYS.maxRuns) out.shift()
  runs.splice(0, runs.length, ...out)
}
export const inkLength = (runs: readonly [number, number][]) =>
  runs.reduce((sum, r) => sum + (r[1] - r[0]), 0)
/** ink laid on the paper, mm³ */
export const inkVolume = (s: PenState) => inkLength(s.runs) * PHYS.ball.lineW * PHYS.ball.film

// ---------- the ball ----------
export const ballCircumference = () => Math.PI * PHYS.ball.d
/** turns of the ball for a distance rolled on the paper */
export const ballTurns = (distanceMm: number) => distanceMm / ballCircumference()

// ---------- time ----------
function step(s: PenState, h: number) {
  // --- the plunger ---
  const target = targetStop(s)
  if (s.pressing) {
    s.p = Math.min(PHYS.pressTravel, Math.max(s.p, target) + PHYS.fingerSpeed * h)
  } else if (s.p > target) {
    s.p = Math.max(target, s.p - (springForce(s.p) / PHYS.returnDrag) * h)
  } else {
    s.p = target
  }

  // --- the ratchet ---
  const u = depth(s.p)
  if (s.phase === 'seated' && u > 0) s.phase = 'down'
  if (s.phase === 'down') {
    if (u >= 1) {
      s.phase = 'up'
      s.clicks++
    } else if (u <= 0) s.phase = 'seated'
  }
  if (s.phase === 'up' && u <= 0) {
    s.m += 1
    s.m %= PHYS.slots
    s.phase = 'seated'
    s.presses++
    s.landing = true
  }
  if (s.landing && !s.pressing && s.p <= stopOf(s.m) + MODEL.eps) {
    s.landing = false
    s.clicks++
  }
  if (s.landing && s.pressing && s.phase === 'down') s.landing = false

  // --- the paper and the ball ---
  const dx = clamp(s.write - s.writePos, -PHYS.writeSpeed * h, PHYS.writeSpeed * h)
  if (dx !== 0) {
    const from = s.writePos
    s.writePos += dx
    if (inContact(s)) {
      s.rollMm += Math.abs(dx)
      s.ballAngle -= dx / (PHYS.ball.d / 2)
      addRun(s.runs, from, s.writePos)
    }
  }
}

/** advance by dt seconds of model time (the slow toggle is applied here) */
export function advance(s: PenState, dt: number) {
  let left = dt * (s.slow ? MODEL.slowFactor : 1)
  while (left > 1e-9) {
    const h = Math.min(left, MODEL.maxStep)
    step(s, h)
    left -= h
  }
}

// ---------- for the readouts ----------
export type PenLabel = 'retracted' | 'locked' | 'pressing' | 'releasing'
export function penLabel(s: PenState): PenLabel {
  if (s.phase === 'seated' && Math.abs(s.p - stopOf(s.m)) < 1e-3)
    return s.m % 2 === 0 ? 'retracted' : 'locked'
  return s.pressing ? 'pressing' : 'releasing'
}
/** the ball turns while the paper moves and the tip is on it */
export const isWriting = (s: PenState) => inContact(s) && Math.abs(s.write - s.writePos) > 1e-3
/** the paper moves but the tip is hidden */
export const isDry = (s: PenState) => !inContact(s) && Math.abs(s.write - s.writePos) > 1e-3

export type DadKey = 'retracted' | 'locked' | 'down' | 'bottom' | 'up' | 'writing' | 'dry'
export function dadKey(s: PenState): DadKey {
  if (isWriting(s)) return 'writing'
  if (isDry(s)) return 'dry'
  const label = penLabel(s)
  if (label === 'retracted') return 'retracted'
  if (label === 'locked') return 'locked'
  if (s.phase === 'up' && depth(s.p) >= 0.999) return 'bottom'
  if (s.phase === 'up') return 'up'
  return 'down'
}
