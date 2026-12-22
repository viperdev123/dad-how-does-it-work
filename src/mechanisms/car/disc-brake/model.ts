// Brake physics (docs/mechanisms/disc-brake.md §2). Pure logic: no three.js.
import { MODEL, PHYS } from './spec'

export interface BrakeState {
  /** the driver holds the pedal */
  hold: boolean
  /** pedal force while held, N */
  force: number
  /** speed the driver is cruising at, km/h */
  cruise: number
  /** 0..1 of the full pedal force */
  pedalPos: number
  /** m/s */
  speed: number
  /** disc temperature, °C */
  temp: number
  /** metres travelled since the pedal went down (kept after stopping) */
  stopDist: number
  /** spin of the wheel for display, rad */
  angle: number
  /** last computed deceleration, m/s² (positive = slowing) */
  decel: number
  /** heat flowing into the disc, W */
  heatW: number
  braking: boolean
}

export function createState(): BrakeState {
  return {
    hold: false,
    force: MODEL.forceDefault,
    cruise: MODEL.cruiseDefault,
    pedalPos: 0,
    speed: kmhToMs(MODEL.cruiseDefault),
    temp: PHYS.ambientC,
    stopDist: 0,
    angle: 0,
    decel: 0,
    heatW: 0,
    braking: false,
  }
}

export const kmhToMs = (k: number) => k / 3.6
export const msToKmh = (v: number) => v * 3.6
export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

const area = (bore: number) => Math.PI * (bore / 2) ** 2
export const masterArea = area(PHYS.masterBoreM)
export const pistonArea = area(PHYS.pistonBoreM)
/** pedal force → clamp force: lever × (piston area / master area) */
export const hydraulicGain = PHYS.pedalLever * (pistonArea / masterArea)

// ---- the chain from the foot to the disc ----
export const pedalForce = (s: BrakeState) => s.pedalPos * PHYS.pedalMaxN
/** Pa; nothing happens below the return-spring preload */
export const linePressure = (s: BrakeState) => {
  const f = pedalForce(s)
  return f < PHYS.preloadN ? 0 : (f * PHYS.pedalLever) / masterArea
}
export const clampForce = (s: BrakeState) => linePressure(s) * pistonArea
/** 0 = pads clear of the disc, 1 = pads touching (gap closed) */
export const padContact = (s: BrakeState) => clamp(pedalForce(s) / PHYS.contactN, 0, 1)
export const bar = (pa: number) => pa / 1e5

/** friction coefficient at disc temperature T (brake fade) */
export function muAt(T: number) {
  const k = clamp((T - PHYS.fadeStartC) / (PHYS.fadeEndC - PHYS.fadeStartC), 0, 1)
  return PHYS.mu * (1 - PHYS.fadeLoss * k)
}
export const brakeTorque = (s: BrakeState) =>
  contact(s) * 2 * muAt(s.temp) * clampForce(s) * PHYS.padR
/** clamp force only grips once the pads touch */
const contact = (s: BrakeState) => (padContact(s) >= 1 ? 1 : 0)

/** One physics step. Keep dt <= MODEL.maxStep (use `advance` for larger steps). */
export function step(s: BrakeState, dt: number) {
  const wasDown = s.pedalPos > 0.02
  const target = s.hold ? clamp(s.force / PHYS.pedalMaxN, 0, 1) : 0
  s.pedalPos = approach(
    s.pedalPos,
    target,
    target > s.pedalPos ? MODEL.pedalPressRate : MODEL.pedalReleaseRate,
    dt,
  )
  if (!wasDown && s.pedalPos > 0.02) s.stopDist = 0

  const v = s.speed
  const tb = brakeTorque(s)
  s.braking = tb > 0
  let a: number
  if (s.braking) {
    const fTyre = Math.min(tb / PHYS.wheelR, PHYS.muTyre * PHYS.massKg * PHYS.g)
    // never brake past standstill within one step
    const f = Math.min(fTyre, (PHYS.massKg * v) / dt)
    s.decel = f / PHYS.massKg
    a = -s.decel
    s.heatW = f * v
  } else {
    s.decel = 0
    s.heatW = 0
    a = clamp(PHYS.cruiseRate * (kmhToMs(s.cruise) - v), -PHYS.accelMax, PHYS.accelMax)
  }
  s.speed = Math.max(0, v + a * dt)
  if (s.pedalPos > 0.02) s.stopDist += v * dt // kept after release: the last braking distance

  const cool = PHYS.coolBase + PHYS.coolAir * Math.pow(s.speed, 0.8)
  s.temp += ((s.heatW - cool * (s.temp - PHYS.ambientC)) / PHYS.heatCapacity) * dt
}

/** Advance by any dt using fixed sub-steps, then accumulate the display angle. */
export function advance(s: BrakeState, dt: number) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  for (let i = 0; i < n; i++) step(s, h)
  s.angle += (s.speed / PHYS.wheelR) * MODEL.visualFactor * dt
}

/** Jump to a settled situation (tour steps must open from any state). */
export function setScene(
  s: BrakeState,
  p: { speed?: number; cruise?: number; temp?: number; force?: number; hold?: boolean },
) {
  if (p.cruise !== undefined) s.cruise = p.cruise
  if (p.force !== undefined) s.force = p.force
  if (p.speed !== undefined) s.speed = kmhToMs(p.speed)
  if (p.temp !== undefined) s.temp = p.temp
  if (p.hold !== undefined) {
    s.hold = p.hold
    if (!p.hold) s.pedalPos = 0
  }
  s.stopDist = 0
}

// ---- readouts ----
export const speedKmh = (s: BrakeState) => msToKmh(s.speed)
export const decelG = (s: BrakeState) => s.decel / PHYS.g
export const torqueNm = (s: BrakeState) => brakeTorque(s)
export const heatKw = (s: BrakeState) => s.heatW / 1000
/** 0..1: how hot the disc glows */
export const glow = (s: BrakeState) =>
  clamp((s.temp - MODEL.glowStartC) / (MODEL.glowFullC - MODEL.glowStartC), 0, 1)
export const fading = (s: BrakeState) => s.braking && s.temp > PHYS.fadeStartC

// ---- power flow (docs §3) ----
export function flowSet(s: BrakeState): Set<string> {
  const on = new Set<string>()
  if (pedalForce(s) >= PHYS.preloadN) {
    on.add('pedal')
    on.add('hyd')
    on.add('clamp')
  }
  return on
}

// ---- dad's line in free play (i18n key suffix) ----
export type DadKey = 'rest' | 'cruise' | 'brake' | 'fade' | 'hot' | 'stopped'

export function dadKey(s: BrakeState): DadKey {
  if (fading(s)) return 'fade'
  if (s.braking && s.speed < MODEL.stopSpeed) return 'stopped'
  if (s.braking) return 'brake'
  if (s.temp > MODEL.hotC) return 'hot'
  return s.speed > 0.5 ? 'cruise' : 'rest'
}
