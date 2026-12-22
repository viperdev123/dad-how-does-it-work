// Quarter-car model with an asymmetric hydraulic damper (docs/mechanisms/shock-absorber.md §2).
// Pure logic, no three.js, runs in Node. Heights in metres above the road datum, positive up.
import { DAMPER, FLOW, GAS, MODEL, PHYS, ROAD, TUBE, UNITS_PER_M } from './spec'

export type RoadType = 'smooth' | 'bump' | 'pothole' | 'washboard'
export type Setting = 'soft' | 'medium' | 'firm'

export const ROAD_TYPES: RoadType[] = ['smooth', 'bump', 'pothole', 'washboard']
export const SETTINGS: Setting[] = ['soft', 'medium', 'firm']

/** gap between the body mount and the wheel centre at full droop, m */
export const L_FULL = TUBE.lFull / UNITS_PER_M

export interface ShockState {
  roadType: RoadType
  speedKmh: number
  damperOn: boolean
  setting: Setting
  /** spring preload, mm (how much the perch squeezes the spring at full droop) */
  preload: number
  /** a hand pushing the body down */
  push: boolean
  /** body height and speed */
  y: number
  vy: number
  /** wheel height and speed */
  u: number
  vu: number
  /** distance travelled, m */
  s: number
  /** current road height under the tyre, m */
  road: number
  /** compression, m, and its speed (positive = shortening) */
  c: number
  vc: number
  /** forces on the body, N: damper (positive = pushes the body up), spring, gas */
  fd: number
  fs: number
  fg: number
  /** tyre force, N */
  ft: number
  /** bounces since the last bump, and the biggest swing since the last zero crossing, m */
  osc: number
  oscPeak: number
  /** body travel one step ago, to find the zero crossings */
  prevX: number
  /** energy the damper has absorbed, J */
  eDamp: number
  /** wheel spin, rad */
  angle: number
  /** how far the oil dots have travelled along their lanes (lane lengths) */
  phase: number
  /** bump-stop / droop-strap hits (for sound) */
  clicks: number
  /** whether the stops were engaged one step ago */
  stopped: boolean
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const kmhToMs = (kmh: number) => kmh / 3.6

// ---------------------------------------------------------------- road

/** road height at distance s, m */
export function roadHeight(type: RoadType, s: number): number {
  if (type === 'smooth') return 0
  if (type === 'washboard') {
    const { amp, wavelength } = ROAD.washboard
    return amp * Math.sin((2 * Math.PI * s) / wavelength)
  }
  const local = (((s % ROAD.period) + ROAD.period) % ROAD.period) - ROAD.startM
  const { w } = type === 'bump' ? ROAD.bump : ROAD.pothole
  if (local < 0 || local > w) return 0
  const hump = 0.5 * (1 - Math.cos((2 * Math.PI * local) / w))
  return type === 'bump' ? ROAD.bump.h * hump : -ROAD.pothole.d * hump
}

// ---------------------------------------------------------------- spring, gas and damper

/** spring (and stops) force on the body, N. c0 = preload in metres */
export function springForce(c: number, c0: number): number {
  let f = PHYS.springK * (c0 + c)
  if (c < 0) f += PHYS.droopK * c
  if (c > PHYS.bumpStopC) f += PHYS.bumpK * (c - PHYS.bumpStopC)
  return f
}

const rodArea = Math.PI * DAMPER.rodR ** 2
const boreArea = Math.PI * DAMPER.boreR ** 2
export const ROD_AREA = rodArea
export const NET_AREA = boreArea - rodArea

/** gas volume, m³ */
export const gasVolume = (c: number) => GAS.v0 - rodArea * Math.max(0, c)
/** absolute gas pressure, Pa (Boyle: P V = const) */
export const gasPressure = (c: number) => (GAS.p0 * GAS.v0) / gasVolume(c)
/** the gas pushes the rod out, N */
export const gasForce = (c: number) => (gasPressure(c) - GAS.atm) * rodArea

export function dampRates(setting: Setting) {
  const k = DAMPER.scale[setting]
  return { cC: DAMPER.cComp * k, cR: DAMPER.cReb * k }
}

/**
 * Damper force on the body, N, from the compression speed vc (m/s, positive = shortening).
 * Linear until the blow-off valve opens, then a much flatter slope. Positive pushes the body up.
 */
export function damperForce(vc: number, setting: Setting): number {
  const { cC, cR } = dampRates(setting)
  const a = Math.abs(vc)
  const [c, knee] = vc >= 0 ? [cC, DAMPER.kneeComp] : [cR, DAMPER.kneeReb]
  const f = a <= knee ? c * a : c * knee + DAMPER.blowSlope * c * (a - knee)
  return vc >= 0 ? f : -f
}

/** the force at which the blow-off valve opens, N (positive for compression) */
export function blowOffForce(setting: Setting, rebound: boolean): number {
  const { cC, cR } = dampRates(setting)
  return rebound ? cR * DAMPER.kneeReb : cC * DAMPER.kneeComp
}

/** damping ratio of the body, small oscillations: average of the two rates, ζ = c / (2 √(k m)) */
export function dampingRatio(s: Pick<ShockState, 'damperOn' | 'setting'>): number {
  if (!s.damperOn) return 0
  const { cC, cR } = dampRates(s.setting)
  return (cC + cR) / 2 / (2 * Math.sqrt(PHYS.springK * PHYS.bodyKg))
}

/** body natural frequency (spring and tyre in series), Hz */
export function naturalHz(): number {
  const kEff = (PHYS.springK * PHYS.tyreK) / (PHYS.springK + PHYS.tyreK)
  return Math.sqrt(kEff / PHYS.bodyKg) / (2 * Math.PI)
}

// ---------------------------------------------------------------- equilibrium

/** compression at rest for a preload c0 (m): solves  m g = k (c0 + c) + gas */
export function restCompression(c0: number): number {
  let c = Math.max(0, (PHYS.bodyKg * PHYS.g) / PHYS.springK - c0)
  for (let i = 0; i < 20; i++) {
    const f = springForce(c, c0) + gasForce(c) - PHYS.bodyKg * PHYS.g
    const h = 1e-6
    const df = (springForce(c + h, c0) + gasForce(c + h) - springForce(c, c0) - gasForce(c)) / h
    c -= f / df
  }
  return c
}

/** heights at rest on a flat road for a preload c0 (m) */
export function restPose(c0: number) {
  const c = restCompression(c0)
  const u = -((PHYS.bodyKg + PHYS.wheelKg) * PHYS.g) / PHYS.tyreK
  return { c, u, y: u + L_FULL - c }
}

export const preloadM = (s: Pick<ShockState, 'preload'>) => s.preload / 1000
/** the reference pose the scene is built in */
export const REST = restPose(MODEL.preloadDefault / 1000)

/** body travel from its rest height for the current preload, m */
export const bodyTravel = (s: ShockState) => s.y - restPose(preloadM(s)).y
/** wheel travel from its rest height, m */
export const wheelTravel = (s: ShockState) => s.u - REST.u

// ---------------------------------------------------------------- state

export function createState(): ShockState {
  const rest = REST
  return {
    roadType: 'bump',
    speedKmh: MODEL.speedDefault,
    damperOn: true,
    setting: 'medium',
    preload: MODEL.preloadDefault,
    push: false,
    y: rest.y,
    vy: 0,
    u: rest.u,
    vu: 0,
    s: 0,
    road: 0,
    c: rest.c,
    vc: 0,
    fd: 0,
    fs: 0,
    fg: 0,
    ft: 0,
    osc: 0,
    oscPeak: 0,
    prevX: 0,
    eDamp: 0,
    angle: 0,
    phase: 0,
    clicks: 0,
    stopped: false,
  }
}

export interface ScenePatch {
  roadType?: RoadType
  speedKmh?: number
  damperOn?: boolean
  setting?: Setting
  preload?: number
  /** seconds before the first bump/pothole arrives (the car stands on a flat road before it) */
  lead?: number
  /** start with the body this far above its rest height, mm */
  kickMm?: number
}

/** Put the car at rest for the given settings (used by the tour so any step opens from cold). */
export function setScene(s: ShockState, p: ScenePatch) {
  if (p.roadType !== undefined) s.roadType = p.roadType
  if (p.speedKmh !== undefined) s.speedKmh = p.speedKmh
  if (p.damperOn !== undefined) s.damperOn = p.damperOn
  if (p.setting !== undefined) s.setting = p.setting
  if (p.preload !== undefined) s.preload = p.preload
  const lead = p.lead ?? 2
  s.s = ROAD.startM - kmhToMs(s.speedKmh) * lead
  if (s.roadType === 'washboard') s.s = 0
  s.s = ((s.s % ROAD.period) + ROAD.period) % ROAD.period
  const rest = restPose(preloadM(s))
  s.road = roadHeight(s.roadType, s.s)
  s.u = rest.u + s.road
  s.y = rest.y + s.road + (p.kickMm ?? 0) / 1000
  s.vy = 0
  s.vu = 0
  s.push = false
  s.osc = 0
  s.oscPeak = 0
  s.eDamp = 0
  s.fd = 0
  s.vc = 0
  s.stopped = false
  s.prevX = bodyTravel(s)
  readForces(s)
}

/** Move the car so the next bump or pothole arrives in `lead` seconds (the body keeps moving as it was). */
export function approach(s: ShockState, lead = 1.5) {
  if (s.roadType === 'bump' || s.roadType === 'pothole')
    s.s = (((ROAD.startM - kmhToMs(s.speedKmh) * lead) % ROAD.period) + ROAD.period) % ROAD.period
  s.osc = 0
  s.oscPeak = 0
}

function readForces(s: ShockState) {
  const c0 = preloadM(s)
  s.c = L_FULL - (s.y - s.u)
  s.fs = springForce(s.c, c0)
  s.fg = gasForce(s.c)
  s.ft = PHYS.tyreK * Math.max(0, s.road - s.u)
}

/** One integration step of h seconds (symplectic Euler). */
function step(s: ShockState, h: number) {
  const c0 = preloadM(s)
  const prevS = s.s
  s.s += kmhToMs(s.speedKmh) * h
  s.road = roadHeight(s.roadType, s.s)
  s.angle += kmhToMs(s.speedKmh) * MODEL.spinFactor * h

  s.c = L_FULL - (s.y - s.u)
  s.vc = s.vu - s.vy
  s.fs = springForce(s.c, c0)
  s.fg = gasForce(s.c)
  s.fd = s.damperOn ? damperForce(s.vc, s.setting) : 0
  s.ft = PHYS.tyreK * Math.max(0, s.road - s.u)
  const fSus = s.fs + s.fg + s.fd
  const ay = (fSus - PHYS.bodyKg * PHYS.g - (s.push ? PHYS.pushN : 0)) / PHYS.bodyKg
  const au = (s.ft - fSus - PHYS.wheelKg * PHYS.g) / PHYS.wheelKg
  s.vy += ay * h
  s.vu += au * h
  s.y += s.vy * h
  s.u += s.vu * h
  s.eDamp += Math.abs(s.fd * s.vc) * h
  s.phase += Math.abs(s.vc) * FLOW.speedGain * h

  // the stops make a sound when they start to work
  const stopped = s.c > PHYS.bumpStopC || s.c < 0
  if (stopped && !s.stopped) s.clicks++
  s.stopped = stopped

  // count the bounces: upward zero crossings after a real swing; a new bump or pothole starts over
  if (s.roadType === 'bump' || s.roadType === 'pothole') {
    const was = prevS % ROAD.period
    const now = s.s % ROAD.period
    if (was < ROAD.startM && now >= ROAD.startM) {
      s.osc = 0
      s.oscPeak = 0
    }
  }
  const x = bodyTravel(s)
  s.oscPeak = Math.max(s.oscPeak, Math.abs(x))
  if (s.prevX < 0 && x >= 0) {
    if (s.oscPeak > MODEL.oscThreshold) s.osc++
    s.oscPeak = 0
  }
  s.prevX = x
}

/** Advance the model by dt model-seconds. */
export function advance(s: ShockState, dt: number) {
  let left = Math.min(dt, 1)
  while (left > 1e-9) {
    const h = Math.min(MODEL.maxStep, left)
    step(s, h)
    left -= h
  }
}

// ---------------------------------------------------------------- what the viewer reads and sees

/** total mechanical energy of the corner (J), for the energy tests */
export function energy(s: ShockState): number {
  const c0 = preloadM(s)
  const c = L_FULL - (s.y - s.u)
  const k = PHYS.springK
  let us = 0.5 * k * (c0 + c) ** 2
  if (c < 0) us += 0.5 * PHYS.droopK * c * c
  if (c > PHYS.bumpStopC) us += 0.5 * PHYS.bumpK * (c - PHYS.bumpStopC) ** 2
  const ug =
    c >= 0
      ? GAS.p0 * GAS.v0 * Math.log(GAS.v0 / gasVolume(c)) - GAS.atm * rodArea * c
      : gasForce(0) * c
  const ut = 0.5 * PHYS.tyreK * Math.max(0, s.road - s.u) ** 2
  return (
    0.5 * PHYS.bodyKg * s.vy ** 2 +
    0.5 * PHYS.wheelKg * s.vu ** 2 +
    PHYS.bodyKg * PHYS.g * s.y +
    PHYS.wheelKg * PHYS.g * s.u +
    us +
    ug +
    ut
  )
}

/** Oil through the piston ports, litres per minute. */
export const pistonFlowLpm = (s: ShockState) => NET_AREA * Math.abs(s.vc) * 60000
/** Oil displaced by the rod through the base valve, litres per minute. */
export const baseFlowLpm = (s: ShockState) => ROD_AREA * Math.abs(s.vc) * 60000

/** how far a valve stack is open, 0–1: the discs flex, then the blow-off valve opens them wide */
export function valveOpen(vc: number, rebound: boolean, damperOn: boolean): number {
  const v = rebound ? -vc : vc
  if (v <= MODEL.moveMin * 0.25) return 0
  if (!damperOn) return 1
  const knee = rebound ? DAMPER.kneeReb : DAMPER.kneeComp
  return clamp(0.6 * clamp(v / knee, 0, 1) + 0.4 * clamp((v - knee) / (2 * knee), 0, 1), 0, 1)
}

/** the blow-off valve is open */
export function blowOff(s: ShockState): boolean {
  if (!s.damperOn) return false
  return s.vc > 0 ? s.vc > DAMPER.kneeComp : -s.vc > DAMPER.kneeReb
}

export const gasBar = (s: ShockState) => (gasPressure(Math.max(0, s.c)) - GAS.atm) / 1e5
/** how much of the gas space is left, 1 at full droop */
export const gasFraction = (s: ShockState) => gasVolume(s.c) / GAS.v0

export function flowSet(s: ShockState): Set<string> {
  const on = new Set<string>()
  if (Math.abs(s.fd) > DAMPER.activeN) on.add('force')
  if (s.vc > MODEL.moveMin) on.add('comp')
  if (s.vc < -MODEL.moveMin) on.add('reb')
  return on
}

/** i18n key (under `dad.`) for dad's line for the current state */
export function dadKey(s: ShockState): string {
  const x = Math.abs(bodyTravel(s))
  if (s.push) return 'push'
  if (!s.damperOn && x > MODEL.bigTravel) return 'noDamper'
  if (blowOff(s)) return 'blowOff'
  if (s.damperOn && s.vc < -MODEL.moveMin * 4 && Math.abs(s.fd) > 3 * DAMPER.activeN)
    return 'rebound'
  if (s.damperOn && s.vc > MODEL.moveMin * 4 && Math.abs(s.fd) > 3 * DAMPER.activeN)
    return 'compress'
  if (x < MODEL.restTravel && Math.abs(s.vc) < MODEL.moveMin) {
    if (!s.damperOn) return 'noDamperRest'
    return s.road !== 0 ? 'road' : 'rest'
  }
  if (!s.damperOn) return 'noDamper'
  return s.osc > 0 ? 'settling' : 'road'
}
