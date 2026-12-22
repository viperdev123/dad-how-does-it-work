// Lock cylinder logic (docs/mechanisms/lock-cylinder.md §2). Pure: no three.js.
import {
  BOLT,
  KEY,
  KEYS,
  KEY_TIP_FULL,
  MODEL,
  PICK,
  PINS,
  REST_Y,
  SHEAR_Y,
  SPRING,
  TOL,
  type KeyId,
} from './spec'

export type Mode = 'key' | 'pick'

export interface LockState {
  mode: Mode
  keyId: KeyId
  /** where the user wants the key, %: 0 = out, 100 = all the way in */
  insert: number
  /** where the key really is (follows `insert`) */
  insertPos: number
  /** how far the user turns the key or the wrench, deg */
  turn: number
  /** "unlock" switch: turn all the way */
  openCmd: boolean
  /** real plug angle, deg */
  plug: number
  /** pin the pick works on, 1..5 */
  pickPin: number
  /** how high the pick pushes, % of its travel */
  pickLift: number
  /** how high each key pin is lifted above its rest position */
  lift: number[]
  /** pin is held at the shear line by the ledge (picking) */
  set: boolean[]
  /** pin was pushed past the shear line and is stuck there (picking) */
  over: boolean[]
  /** short clicks counted since the start (for the sound) */
  clicks: number
  /** 0..1 the clunk of the bolt, fading */
  thunk: number
  /** last mode seen: a change resets the lock */
  seenMode: Mode
}

export const rad = (deg: number) => (deg * Math.PI) / 180
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export function createState(): LockState {
  return {
    mode: 'key',
    keyId: 'correct',
    insert: 0,
    insertPos: 0,
    turn: 0,
    openCmd: false,
    plug: 0,
    pickPin: 1,
    pickLift: 0,
    lift: Array.from({ length: PINS.count }, () => 0),
    set: Array.from({ length: PINS.count }, () => false),
    over: Array.from({ length: PINS.count }, () => false),
    clicks: 0,
    thunk: 0,
    seenMode: 'key',
  }
}

// ---------- the pins and the key ----------

/** Length of key pin `i`. */
export const keyPinLen = (i: number) => PINS.keyMin + PINS.code[i] * PINS.step

/** Lift at which key pin `i` meets the driver pin exactly at the shear line. */
export const pinTarget = (i: number) => (PINS.cMax + 1 - PINS.code[i]) * PINS.step

/** Depth of the key's cuts at distance `u` from the tip (scene units, 0 = uncut). */
export function keyDepth(cuts: readonly number[], u: number): number {
  let d = 0
  for (let i = 0; i < PINS.count; i++) {
    const depth = cuts[i] * PINS.step
    if (depth <= 0) continue
    const ui = KEY_TIP_FULL - PINS.x[i]
    const flank = Math.max(0, Math.abs(u - ui) - KEY.flatHalf)
    d = Math.max(d, depth - flank)
  }
  return Math.max(0, d)
}

/** Height a key pin is pushed up (above rest) when it rides on the key at distance `u` from the tip. */
export function keyLift(cuts: readonly number[], u: number): number {
  if (u <= 0) return 0
  const top = (PINS.cMax + 1) * PINS.step - keyDepth(cuts, u)
  return top * clamp(u / KEY.tipRamp, 0, 1)
}

/** World x of the key tip for an insertion 0..1. */
export const tipX = (p: number) => KEY.tipOut + clamp(p, 0, 1) * (KEY_TIP_FULL - KEY.tipOut)

/** Key tip → breakpoints of the blade's top edge: [u from the tip, height above REST_Y]. */
export function keyProfile(cuts: readonly number[]): [number, number][] {
  const us = new Set<number>([0, KEY.tipRamp, KEY.length])
  // the chamfer at the tip multiplies the cuts, so sample it more densely
  for (let n = 1; n < 5; n++) us.add((KEY.tipRamp * n) / 5)
  for (let i = 0; i < PINS.count; i++) {
    const d = cuts[i] * PINS.step
    if (d <= 0) continue
    const ui = KEY_TIP_FULL - PINS.x[i]
    for (const u of [
      ui - KEY.flatHalf - d,
      ui - KEY.flatHalf,
      ui + KEY.flatHalf,
      ui + KEY.flatHalf + d,
    ])
      if (u > 0 && u < KEY.length) us.add(Math.round(u * 1e6) / 1e6)
  }
  // where the flank of one cut meets the flank of the next one there is a kink too
  for (let i = 0; i < PINS.count; i++)
    for (let j = i + 1; j < PINS.count; j++) {
      const dA = cuts[i] * PINS.step
      const dB = cuts[j] * PINS.step
      const uA = KEY_TIP_FULL - PINS.x[j]
      const uB = KEY_TIP_FULL - PINS.x[i]
      // (cut j is nearer the tip: smaller u)
      const u = (dB - dA + uA + uB) / 2
      if (dA > 0 && dB > 0 && u > uA + KEY.flatHalf && u < uB - KEY.flatHalf)
        us.add(Math.round(u * 1e6) / 1e6)
    }
  return [...us].sort((a, b) => a - b).map((u) => [u, u === 0 ? 0 : keyLift(cuts, u)])
}

export const tolerance = () => TOL
export const gapOf = (s: LockState, i: number) => s.lift[i] - pinTarget(i)
export const isAligned = (s: LockState, i: number) => Math.abs(gapOf(s, i)) <= TOL + 1e-9
export const alignedCount = (s: LockState) => s.lift.filter((_, i) => isAligned(s, i)).length

/** Pin order for binding while picking: the most offset one first. */
export const BIND_ORDER: readonly number[] = PINS.bindOffset
  .map((o, i) => [o, i] as const)
  .sort((a, b) => b[0] - a[0])
  .map(([, i]) => i)

export const setCount = (s: LockState) => s.set.filter(Boolean).length
export const tensioned = (s: LockState) => turnTarget(s) >= MODEL.tensionMin

/** The pin that binds next, or −1. */
export function bindingPin(s: LockState): number {
  if (!tensioned(s)) return -1
  return BIND_ORDER.find((i) => !s.set[i]) ?? -1
}

const fullyIn = (s: LockState) => s.insertPos >= MODEL.fullInsert

/** Can the plug turn right now? */
export function canTurn(s: LockState): boolean {
  if (s.mode === 'pick') return s.set.every(Boolean)
  return fullyIn(s) && alignedCount(s) === PINS.count
}

/** How far the plug is allowed to turn. */
export function plugLimit(s: LockState): number {
  if (canTurn(s)) return MODEL.turnMax
  if (s.mode === 'pick') return MODEL.pickLash + setCount(s) * MODEL.pickStep
  return MODEL.blockedLash
}

/** What the user is asking the plug to do, deg. */
export function turnTarget(s: LockState): number {
  return clamp(Math.max(s.turn, s.openCmd ? MODEL.turnMax : 0), 0, MODEL.turnMax)
}

// ---------- bolt ----------

/** 0 = bolt out (locked), 1 = fully withdrawn. */
export const boltFrac = (s: LockState) => Math.sin(rad(clamp(s.plug, 0, 90)))
/** How far the bolt has moved back, scene units. */
export const boltBack = (s: LockState) => BOLT.travel * boltFrac(s)
export const isOpen = (s: LockState) => s.plug >= MODEL.openAngle

// ---------- poses of each pin stack ----------

export interface StackPose {
  gap: number
  aligned: boolean
  keyBottom: number
  keyTop: number
  driverBottom: number
  driverTop: number
  /** length of the spring from the driver top to the top of the chamber */
  springLen: number
}

export function stackPose(
  s: LockState,
  i: number,
  chamberTop: number,
  driverLen: number,
): StackPose {
  const keyBottom = REST_Y + s.lift[i]
  const keyTop = keyBottom + keyPinLen(i)
  const gap = keyTop - SHEAR_Y
  const aligned = Math.abs(gap) <= TOL + 1e-9
  // the driver pin sits on the key pin, but once the plug has turned it rides the plug's surface
  const driverBottom = s.plug > 0.5 && aligned ? SHEAR_Y : keyTop
  const driverTop = driverBottom + driverLen
  const springLen = Math.max(SPRING.solid, chamberTop - driverTop)
  return { gap, aligned, keyBottom, keyTop, driverBottom, driverTop, springLen }
}

// ---------- time step ----------

const approach = (v: number, to: number, rate: number, dt: number) =>
  v < to ? Math.min(to, v + rate * dt) : Math.max(to, v - rate * dt)

function resetPins(s: LockState) {
  for (let i = 0; i < PINS.count; i++) {
    s.lift[i] = 0
    s.set[i] = false
    s.over[i] = false
  }
}

function stepKey(s: LockState, dt: number) {
  // the key cannot be pulled out of a turned plug
  if (s.plug > MODEL.trapAngle) s.insert = 100
  s.insertPos = approach(s.insertPos, clamp(s.insert / 100, 0, 1), MODEL.insertRate, dt)
  const cuts = KEYS[s.keyId]
  const tip = tipX(s.insertPos)
  for (let i = 0; i < PINS.count; i++) s.lift[i] = keyLift(cuts, tip - PINS.x[i])
}

function stepPick(s: LockState, dt: number) {
  s.insert = 0
  s.insertPos = 0
  const under = tensioned(s)
  if (!under) {
    for (let i = 0; i < PINS.count; i++) {
      s.set[i] = false
      s.over[i] = false
    }
  }
  const bind = bindingPin(s)
  const pin = clamp(Math.round(s.pickPin), 1, PINS.count) - 1
  for (let i = 0; i < PINS.count; i++) {
    const target = pinTarget(i)
    if (s.set[i]) {
      s.lift[i] = target
      continue
    }
    if (s.over[i]) continue
    const want = i === pin ? clamp(s.pickLift / 100, 0, 1) * PICK.liftMax : 0
    const rate = want > s.lift[i] ? PICK.liftRate : PICK.fallRate
    s.lift[i] = approach(s.lift[i], want, rate, dt)
    const gap = s.lift[i] - target
    if (i === bind && Math.abs(gap) <= TOL) {
      // the driver pin catches on the ledge: it stays at the shear line
      s.set[i] = true
      s.lift[i] = target
      s.clicks++
    } else if (under && s.plug >= MODEL.oversetAngle && gap > TOL) {
      s.over[i] = true
    }
  }
}

export function step(s: LockState, dt: number) {
  if (s.seenMode !== s.mode) {
    s.seenMode = s.mode
    resetPins(s)
    s.insert = 0
    s.insertPos = 0
    s.pickLift = 0
  }
  if (s.mode === 'key') stepKey(s, dt)
  else stepPick(s, dt)

  const limit = plugLimit(s)
  const want = s.mode === 'pick' && !tensioned(s) ? 0 : Math.min(turnTarget(s), limit)
  const before = s.plug
  s.plug = approach(s.plug, want, MODEL.plugRate, dt)
  if (before < MODEL.openAngle && s.plug >= MODEL.openAngle) {
    s.thunk = 1
    s.clicks++
  }
  s.thunk = Math.max(0, s.thunk - MODEL.thunkDecay * dt)
}

/** Advance by `dt` seconds in small steps. */
export function advance(s: LockState, dt: number) {
  let left = dt
  while (left > 1e-9) {
    const h = Math.min(MODEL.maxStep, left)
    step(s, h)
    left -= h
  }
}

/** Jump to a situation (tour): set what is given, then let everything settle. */
export function setScene(
  s: LockState,
  p: {
    mode?: Mode
    keyId?: KeyId
    insert?: number
    turn?: number
    openCmd?: boolean
    pickPin?: number
    pickLift?: number
  },
) {
  if (p.mode !== undefined) s.mode = p.mode
  if (s.seenMode !== s.mode) step(s, 0)
  if (p.keyId !== undefined) s.keyId = p.keyId
  if (p.insert !== undefined) {
    s.insert = p.insert
    s.insertPos = clamp(p.insert / 100, 0, 1)
  }
  if (p.pickPin !== undefined) s.pickPin = p.pickPin
  if (p.pickLift !== undefined) s.pickLift = p.pickLift
  // start from a lock at rest so that a step looks the same whatever came before
  s.plug = 0
  s.turn = 0
  s.openCmd = false
  for (let i = 0; i < PINS.count; i++) {
    s.set[i] = false
    s.over[i] = false
  }
  advance(s, 0.2)
  if (p.turn !== undefined) s.turn = p.turn
  if (p.openCmd !== undefined) s.openCmd = p.openCmd
  s.thunk = 0
  advance(s, 3)
  s.thunk = 0
}

/** The slider position (%) at which the pick holds pin `i` exactly at its target. */
export const pickPercent = (i: number) => (pinTarget(i) / PICK.liftMax) * 100

// ---------- words and flows ----------

export type DadKey =
  | 'rest'
  | 'inserting'
  | 'blocked'
  | 'worn'
  | 'ready'
  | 'turning'
  | 'open'
  | 'pickRest'
  | 'pickTension'
  | 'pickSet'
  | 'pickOver'
  | 'pickOpen'

export function dadKey(s: LockState): DadKey {
  if (s.mode === 'pick') {
    if (isOpen(s)) return 'pickOpen'
    if (s.over.some(Boolean)) return 'pickOver'
    if (!tensioned(s)) return 'pickRest'
    return setCount(s) > 0 ? 'pickSet' : 'pickTension'
  }
  if (isOpen(s)) return 'open'
  if (s.plug > 2) return 'turning'
  if (s.insertPos < 0.02) return 'rest'
  if (!fullyIn(s)) return 'inserting'
  if (alignedCount(s) === PINS.count) return 'ready'
  return s.keyId === 'worn' ? 'worn' : 'blocked'
}

/** Flow ids that carry the turning motion. */
export function flowSet(s: LockState): Set<string> {
  return s.plug > 1 ? new Set(['turn']) : new Set()
}
