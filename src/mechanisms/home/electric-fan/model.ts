// Fan physics (docs/mechanisms/electric-fan.md §2). Pure logic: no three.js.
import { GEAR_R, MODEL, OSC, OUT_Z, PHYS, WHEEL_Z } from './spec'

export type Level = '0' | '1' | '2' | '3'

export interface FanState {
  /** speed switch, as the string the segmented control writes: '0' off, '1' low, '2' medium, '3' high */
  level: string
  /** the oscillation clutch is pushed down */
  oscillate: boolean
  /** head tilt, degrees (up is positive) */
  tilt: number
  /** rotor speed, rad/s */
  omega: number
  /** on-screen spin of the rotor and blades, rad */
  angle: number
  /** crank angle in the horizontal plane (x → z), rad */
  phase: number
  /** head angle about the vertical swivel axis, rad (0 = facing front) */
  swing: number
  /** 0 = knob up (gear out of mesh), 1 = knob down (engaged) */
  clutch: number
  /** advances with the air speed: drives the air streaks */
  flow: number
}

const TAU = Math.PI * 2
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))
export const rpmOf = (omega: number) => (omega * 60) / TAU
export const omegaOf = (rpm: number) => (rpm * TAU) / 60

/** the head angle for a given crank angle (closed form of the four-bar linkage) */
export function swingAt(phase: number): number {
  const cx = OSC.cx + OSC.crankR * Math.cos(phase)
  const cz = OSC.cz + OSC.crankR * Math.sin(phase)
  // |R(θ)·C − A|² = L², with R the turn about the vertical axis: x' = x cosθ + z sinθ, z' = −x sinθ + z cosθ
  const p = OSC.ax * cx + OSC.az * cz
  const q = OSC.ax * cz - OSC.az * cx
  const rho = Math.hypot(p, q)
  const psi = Math.atan2(q, p)
  const k = (cx * cx + cz * cz + OSC.ax ** 2 + OSC.az ** 2 - OSC.rodLen ** 2) / 2
  const c = k / rho
  if (Math.abs(c) > 1) return NaN
  const d = Math.acos(c)
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
  const t1 = wrap(psi + d)
  const t2 = wrap(psi - d)
  return Math.abs(t1) < Math.abs(t2) ? t1 : t2
}

/** the crank angle at which the head faces front and is about to swing towards +θ */
export const PHASE_CENTER = (() => {
  const n = 7200
  let best = 0
  let bestAbs = Infinity
  for (let i = 0; i < n; i++) {
    const p = (i / n) * TAU
    const a = swingAt(p)
    if (Math.abs(a) < bestAbs && swingAt(p + 1e-3) > a) {
      bestAbs = Math.abs(a)
      best = p
    }
  }
  return best
})()

/** peak head angle either side of the front, rad (found by scanning one crank turn) */
export const SWING_MAX = (() => {
  let m = 0
  for (let i = 0; i < 3600; i++) m = Math.max(m, Math.abs(swingAt((i / 3600) * TAU)))
  return m
})()

export function createState(): FanState {
  return {
    level: '0',
    oscillate: false,
    tilt: 0,
    omega: 0,
    angle: 0,
    phase: PHASE_CENTER,
    swing: swingAt(PHASE_CENTER),
    clutch: 0,
    flow: 0,
  }
}

// ---- the motor ----
export const syncOmega = (TAU * PHYS.supplyHz) / PHYS.polePairs
export const levelOf = (s: FanState) =>
  clamp(Math.round(Number(s.level)) || 0, 0, PHYS.taps.length - 1)
export const tapVoltage = (s: FanState) => PHYS.taps[levelOf(s)]
/** coil torque, N·m: nothing at the synchronous speed, none when the switch is off */
export const motorTorque = (v: number, omega: number) =>
  PHYS.motorK * v * v * Math.max(0, syncOmega - omega)
export const loadTorque = (omega: number) =>
  omega > 0 ? PHYS.dragK * omega * omega + PHYS.frictionNm : 0

/** the steady speed for a tap voltage (bisection: the net torque falls as ω rises) */
export function equilibriumOmega(v: number): number {
  if (v <= 0) return 0
  let lo = 0
  let hi = syncOmega
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2
    if (motorTorque(v, m) - loadTorque(m) > 0) lo = m
    else hi = m
  }
  return lo
}

// ---- blades and air ----
export const bladeArea = Math.PI * PHYS.bladeR ** 2
const pitch = (PHYS.bladePitchDeg * Math.PI) / 180
/** m/s, pushed along the blade slope: proportional to the speed */
export const airSpeed = (omega: number) => PHYS.airEff * omega * PHYS.bladeR * Math.tan(pitch)
/** m³/min */
export const airflow = (omega: number) => airSpeed(omega) * bladeArea * 60
/** shaft power taken by the air, W */
export const shaftPower = (omega: number) => loadTorque(omega) * omega
export const slipPct = (omega: number) => (1 - omega / syncOmega) * 100

// ---- the oscillation gear train ----
/** worm → wheel → pinion → output gear */
export const stage1 = PHYS.wheelTeeth / PHYS.wormStarts
export const stage2 = PHYS.outputTeeth / PHYS.pinionTeeth
export const reduction = stage1 * stage2
/** crank speed, rad/s */
export const crankOmega = (omega: number) => omega / reduction
/** seconds for one full swing there and back (infinity when stopped) */
export const swingPeriod = (omega: number) => (omega > 0 ? TAU / crankOmega(omega) : Infinity)

/** wheel and pinion share an axle: they turn at this multiple of the crank (opposite way) */
export const WHEEL_PER_CRANK = PHYS.outputTeeth / PHYS.pinionTeeth

/**
 * Where the pinion and the output gear start so that a tooth meets a gap along the line of centres.
 * Angles are polar angles in the (x, z) plane, like `phase`. The gears keep meshing for any crank angle.
 */
export const GEAR_PHASE = (() => {
  const delta = Math.atan2(OUT_Z - WHEEL_Z, 0) // pinion → output gear
  return {
    pinion0: delta + Math.PI / 2,
    out0: delta + (3 * Math.PI) / 2 + Math.PI / PHYS.outputTeeth,
  }
})()
/** polar rotation of the output gear and of the pinion (and wheel) for a crank angle */
export const outAngle = (phase: number) => phase + GEAR_PHASE.out0
export const pinionAngle = (phase: number) => -WHEEL_PER_CRANK * phase + GEAR_PHASE.pinion0

/** pitch-circle speeds match where the pinion meets the output gear */
export const pitchSpeedRatio = GEAR_R.out / GEAR_R.pinion

// ---- one physics step ----
const engaged = (s: FanState) => s.clutch >= MODEL.clutchEngaged

/** Keep dt <= MODEL.maxStep (use `advance` for larger steps). */
export function step(s: FanState, dt: number) {
  const v = tapVoltage(s)
  const net = motorTorque(v, s.omega) - loadTorque(s.omega)
  s.omega = Math.max(0, s.omega + (net / PHYS.inertia) * dt)
  if (s.omega < 0.05 && v === 0) s.omega = 0

  s.clutch = approach(s.clutch, s.oscillate ? 1 : 0, MODEL.clutchRate, dt)
  if (!s.oscillate && s.clutch < 0.001) s.clutch = 0
  if (engaged(s)) {
    s.phase = (s.phase + crankOmega(s.omega) * dt) % TAU
    s.swing = swingAt(s.phase)
  }
}

export function advance(s: FanState, dt: number) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  for (let i = 0; i < n; i++) step(s, h)
  s.angle = (s.angle + s.omega * MODEL.visualFactor * dt) % (TAU * 1000)
  s.flow += airSpeed(s.omega) * MODEL.streakSpeed * dt
}

/** Jump to a settled situation (tour steps must open from any state). */
export function setScene(s: FanState, p: { level?: string; oscillate?: boolean; tilt?: number }) {
  if (p.level !== undefined) s.level = p.level
  if (p.oscillate !== undefined) s.oscillate = p.oscillate
  if (p.tilt !== undefined) s.tilt = clamp(p.tilt, MODEL.tiltMin, MODEL.tiltMax)
  s.omega = equilibriumOmega(tapVoltage(s))
  s.clutch = s.oscillate ? 1 : 0
  s.phase = PHASE_CENTER
  s.swing = swingAt(PHASE_CENTER)
}

// ---- readouts ----
export const rpm = (s: FanState) => rpmOf(s.omega)
export const isStopped = (s: FanState) => s.omega < MODEL.stopOmega
export const isSwinging = (s: FanState) => engaged(s) && s.omega > MODEL.oscOmega
export const swingDeg = (s: FanState) => (s.swing * 180) / Math.PI
export const swingMaxDeg = () => (SWING_MAX * 180) / Math.PI
/** rad/s of the head about the swivel axis, now (numerical derivative of the linkage) */
export function headRate(s: FanState): number {
  if (!isSwinging(s)) return 0
  const e = 1e-4
  return ((swingAt(s.phase + e) - swingAt(s.phase - e)) / (2 * e)) * crankOmega(s.omega)
}

// ---- power flow (docs §3) ----
export function flowSet(s: FanState): Set<string> {
  const on = new Set<string>()
  if (tapVoltage(s) > 0) {
    on.add('power')
    on.add('spin')
    on.add('air')
  } else if (!isStopped(s)) {
    on.add('spin')
    on.add('air')
  }
  if (isSwinging(s)) on.add('osc')
  return on
}

// ---- dad's line in free play (i18n key suffix) ----
export type DadKey = 'rest' | 'spinup' | 'run' | 'swing' | 'coast' | 'tilt'

export function dadKey(s: FanState): DadKey {
  const v = tapVoltage(s)
  if (v === 0) return isStopped(s) ? 'rest' : 'coast'
  if (s.omega < 0.95 * equilibriumOmega(v)) return 'spinup'
  if (isSwinging(s)) return 'swing'
  if (Math.abs(s.tilt) > 3) return 'tilt'
  return 'run'
}
