// Hair dryer physics (docs/mechanisms/hair-dryer.md §2). Pure logic: no three.js.
import { MODEL, NOZZLE_AREA, PHYS } from './spec'

export interface DryerState {
  /** speed switch, the string the segmented control writes: '0' off, '1' low, '2' high */
  speed: string
  /** heat switch: '0' cool, '1' warm, '2' hot */
  heat: string
  /** the cool-shot button is held down */
  cool: boolean
  /** the air intake is covered */
  blocked: boolean
  /** motor speed, rad/s */
  omega: number
  /** on-screen spin of the armature and fan, rad */
  angle: number
  /** coil temperature, °C */
  coilC: number
  /** the thermostat's sensor (lags the outlet air), °C */
  sensorC: number
  /** air temperature leaving the coil, °C */
  outC: number
  /** the bimetal thermostat has opened the coil circuit */
  tripped: boolean
  /** the thermal fuse has melted (for good) */
  fuseBlown: boolean
  /** number of thermostat switchings so far (drives the click sound) */
  clicks: number
  /** advances with the air speed: drives the air streaks */
  flow: number
}

const TAU = Math.PI * 2
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))
export const rpmOf = (omega: number) => (omega * 60) / TAU

export function createState(): DryerState {
  return {
    speed: '0',
    heat: '0',
    cool: false,
    blocked: false,
    omega: 0,
    angle: 0,
    coilC: PHYS.ambientC,
    sensorC: PHYS.ambientC,
    outC: PHYS.ambientC,
    tripped: false,
    fuseBlown: false,
    clicks: 0,
    flow: 0,
  }
}

// ---- switches ----
const level = (v: string, n: number) => clamp(Math.round(Number(v)) || 0, 0, n - 1)
export const speedLevel = (s: DryerState) => level(s.speed, PHYS.motorV.length)
export const heatLevel = (s: DryerState) => level(s.heat, PHYS.coilW.length)
/** the fuse sits in the line: once it has melted nothing gets power */
export const livePower = (s: DryerState) => speedLevel(s) > 0 && !s.fuseBlown
/** fraction of the full voltage that reaches the motor */
export const motorVoltage = (s: DryerState) => (livePower(s) ? PHYS.motorV[speedLevel(s)] : 0)
/** does current flow through the coil? */
export const coilOn = (s: DryerState) => livePower(s) && heatLevel(s) > 0 && !s.cool && !s.tripped
/** electric power in the coil, W */
export const coilPower = (s: DryerState) => (coilOn(s) ? PHYS.coilW[heatLevel(s)] : 0)

// ---- the motor ----
/** torque of the DC motor, N·m: falls linearly with speed; the diodes never let it drive backwards */
export const motorTorque = (v: number, omega: number) =>
  v <= 0 ? 0 : Math.max(0, PHYS.stallNm * (v - omega / PHYS.noLoadOmega))
export const loadTorque = (omega: number, blocked = false) =>
  omega > 0 ? PHYS.dragK * (blocked ? PHYS.blockedDrag : 1) * omega * omega + PHYS.frictionNm : 0

/** the steady speed for a voltage fraction (bisection: net torque falls as ω rises) */
export function equilibriumOmega(v: number, blocked = false): number {
  if (v <= 0) return 0
  let lo = 0
  let hi = PHYS.noLoadOmega * v
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2
    if (motorTorque(v, m) - loadTorque(m, blocked) > 0) lo = m
    else hi = m
  }
  return lo
}
/** electrical power taken by the motor, W */
export const motorPower = (s: DryerState) => {
  const v = motorVoltage(s)
  return v * PHYS.noLoadOmega * motorTorque(v, s.omega)
}
export const rpm = (s: DryerState) => rpmOf(s.omega)

// ---- air ----
/** air speed at the nozzle, m/s */
export const airSpeed = (omega: number, blocked = false) =>
  PHYS.airK * omega * (blocked ? PHYS.blockedFlow : 1)
/** mass flow, kg/s */
export const massFlow = (omega: number, blocked = false) =>
  PHYS.airDensity * NOZZLE_AREA * airSpeed(omega, blocked)
/** heat capacity rate of the air stream, W/K */
export const capacityRate = (mdot: number) => mdot * PHYS.airCp
/** the flow part of hA (the housing leak is separate) */
const hAForcedPart = (mdot: number) => PHYS.hAForced * (mdot / PHYS.mdotRef) ** 0.6

/** The coil → air exchange for a coil temperature: heat given to the air and the housing leak, W. */
export function heatExchange(coilC: number, mdot: number, inC = PHYS.ambientC) {
  const cm = Math.max(capacityRate(mdot), 1e-6)
  const eps = 1 - Math.exp(-hAForcedPart(mdot) / cm)
  const toAir = eps * cm * (coilC - inC)
  const leak = PHYS.hANatural * (coilC - inC)
  return { eps, toAir, leak, outC: inC + eps * (coilC - inC) }
}

/** the steady outlet temperature for a coil power, °C: Tin + P / (ṁ c) (all heat goes to the air) */
export const idealOutlet = (power: number, mdot: number, inC = PHYS.ambientC) =>
  inC + power / Math.max(capacityRate(mdot), 1e-6)

// ---- one physics step ----
/** Keep dt <= MODEL.maxStep (use `advance` for larger steps). */
export function step(s: DryerState, dt: number) {
  const v = motorVoltage(s)
  const net = motorTorque(v, s.omega) - loadTorque(s.omega, s.blocked)
  s.omega = Math.max(0, s.omega + (net / PHYS.inertia) * dt)
  if (s.omega < 0.05 && v === 0) s.omega = 0

  const mdot = massFlow(s.omega, s.blocked)
  const ex = heatExchange(s.coilC, mdot)
  s.coilC += ((coilPower(s) - ex.toAir - ex.leak) / PHYS.coilCap) * dt
  s.coilC = Math.max(PHYS.ambientC, s.coilC)
  s.outC = ex.outC
  s.sensorC = approach(s.sensorC, s.outC, 1 / PHYS.sensorTau, dt)

  // the bimetal disc snaps open when hot and closes again when it has cooled (hysteresis)
  if (!s.tripped && s.sensorC >= PHYS.tripC) {
    s.tripped = true
    s.clicks++
  } else if (s.tripped && s.sensorC <= PHYS.resetC) {
    s.tripped = false
    s.clicks++
  }
  if (!s.fuseBlown && s.sensorC >= PHYS.fuseC) {
    s.fuseBlown = true
    s.clicks++
  }
}

export function advance(s: DryerState, dt: number) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  for (let i = 0; i < n; i++) step(s, h)
  s.angle = (s.angle + s.omega * MODEL.visualFactor * dt) % (TAU * 1000)
  s.flow += airSpeed(s.omega, s.blocked) * MODEL.streakSpeed * dt
}

/** Jump to a settled situation (tour steps must open from any state). Runs the model until it is steady. */
export function setScene(
  s: DryerState,
  p: { speed?: string; heat?: string; cool?: boolean; blocked?: boolean },
) {
  if (p.speed !== undefined) s.speed = p.speed
  if (p.heat !== undefined) s.heat = p.heat
  if (p.cool !== undefined) s.cool = p.cool
  if (p.blocked !== undefined) s.blocked = p.blocked
  s.omega = equilibriumOmega(motorVoltage(s), s.blocked)
  s.coilC = PHYS.ambientC
  s.sensorC = PHYS.ambientC
  s.outC = PHYS.ambientC
  s.tripped = false
  s.fuseBlown = false
  const clicks = s.clicks
  advance(s, MODEL.settleSeconds)
  s.clicks = clicks
}

// ---- readouts ----
export const isStopped = (s: DryerState) => s.omega < MODEL.stopOmega
export const totalPower = (s: DryerState) => coilPower(s) + (livePower(s) ? motorPower(s) : 0)
/** current from the 230 V socket, A */
export const current = (s: DryerState) => totalPower(s) / PHYS.mainsV
/** 0..1: how red the coil is */
export const glowOf = (coilC: number) =>
  clamp((coilC - MODEL.glowStartC) / (MODEL.glowFullC - MODEL.glowStartC), 0, 1)
export const isHot = (s: DryerState) => s.coilC > MODEL.hotC
export const outRise = (s: DryerState) => s.outC - PHYS.ambientC

// ---- power flow (docs §3) ----
export function flowSet(s: DryerState): Set<string> {
  const on = new Set<string>()
  if (livePower(s)) {
    on.add('power')
    on.add('spin')
    on.add('air')
  } else if (!isStopped(s)) {
    on.add('spin')
    on.add('air')
  }
  return on
}

// ---- dad's line in free play (i18n key suffix) ----
export type DadKey =
  | 'rest'
  | 'blown'
  | 'blocked'
  | 'tripped'
  | 'coolshot'
  | 'lowSpeed'
  | 'cold'
  | 'warm'
  | 'hot'
  | 'afterglow'

export function dadKey(s: DryerState): DadKey {
  if (s.fuseBlown) return 'blown'
  if (!livePower(s)) return isHot(s) ? 'afterglow' : 'rest'
  if (s.tripped) return 'tripped'
  if (s.blocked) return 'blocked'
  if (s.cool && heatLevel(s) > 0) return 'coolshot'
  if (heatLevel(s) === 0) return 'cold'
  if (speedLevel(s) === 1) return 'lowSpeed'
  return heatLevel(s) === 1 ? 'warm' : 'hot'
}
