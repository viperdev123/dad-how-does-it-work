// Four-stroke engine model (docs/mechanisms/four-stroke-engine.md §2). Pure logic: no three.js.
import { camLift } from './geom'
import {
  AREA,
  CAM,
  CLEARANCE_VOL,
  CYCLE_DEG,
  ENGINE,
  GAS,
  MODEL,
  PHYS,
  PIN_TDC_Y,
  STROKE,
  STROKES,
  STROKE_DEG,
  TIMING,
  UNIT_M,
  type StrokeId,
} from './spec'

export type ValveId = 'intake' | 'exhaust'
export type RunMode = 'run' | 'step'

export interface EngineState {
  /** engine speed, rpm */
  rpm: number
  /** throttle opening, 0–100 % */
  throttle: number
  /** spark on/off */
  ignition: boolean
  mode: RunMode
  /** crank angle in the 720° cycle */
  angle: number
  /** degrees still to turn before the engine holds (step mode) */
  stepLeft: number
  /** the "next stroke" button is held */
  next: boolean
  /** internal: the button was already counted */
  latch: boolean
  /** internal: the mode last seen by advance() */
  modeSeen: RunMode
}

export function createState(): EngineState {
  return {
    rpm: MODEL.rpmDefault,
    throttle: MODEL.throttleDefault,
    ignition: true,
    mode: 'run',
    angle: MODEL.startAngle,
    stepLeft: 0,
    next: false,
    latch: false,
    modeSeen: 'run',
  }
}

export const rad = (d: number) => (d * Math.PI) / 180
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const wrap720 = (a: number) => ((a % CYCLE_DEG) + CYCLE_DEG) % CYCLE_DEG
export const wrap360 = (a: number) => ((a % 360) + 360) % 360

// ---------- kinematics ----------

/** Wrist pin height for crank angle θ (deg, 0 = TDC). */
export function pinY(angle: number): number {
  const t = rad(angle)
  const { crankR: r, rodLen: l } = ENGINE
  return r * Math.cos(t) + Math.sqrt(l * l - (r * Math.sin(t)) ** 2)
}
/** How far the piston is below TDC. */
export const pistonDrop = (angle: number) => PIN_TDC_Y - pinY(angle)
/** Angle of the connecting rod from the cylinder axis (rad). */
export const rodAngle = (angle: number) =>
  Math.asin((ENGINE.crankR * Math.sin(rad(angle))) / ENGINE.rodLen)
/** Crank pin position (x right, y up); the crank turns clockwise seen from the camera. */
export function crankPin(angle: number): [number, number] {
  const t = rad(angle)
  return [ENGINE.crankR * Math.sin(t), ENGINE.crankR * Math.cos(t)]
}
/** Cylinder volume above the piston, scene units³. */
export const volume = (angle: number) => CLEARANCE_VOL + AREA * pistonDrop(angle)
export const volumeM3 = (angle: number) => volume(angle) * UNIT_M ** 3
/** dV/dθ in m³ per radian. */
export function dVolume(angle: number): number {
  const t = rad(angle)
  const { crankR: r, rodLen: l } = ENGINE
  const root = Math.sqrt(l * l - (r * Math.sin(t)) ** 2)
  return AREA * r * Math.sin(t) * (1 + (r * Math.cos(t)) / root) * UNIT_M ** 3
}

// ---------- strokes and valves ----------

export const strokeIndex = (angle: number) => Math.floor(wrap720(angle) / STROKE_DEG) % 4
export const strokeId = (angle: number): StrokeId => STROKES[strokeIndex(angle)]

/** Camshaft angle in degrees: half the crank angle (the 2:1 drive). */
export const camAngle = (angle: number) => wrap360(angle / 2)
/** Where the valve is fully open, in crank degrees. */
export const valveCentre = (v: ValveId) => TIMING[v].open + TIMING[v].duration / 2

/** Valve opening in scene units, straight from the cam lobe (flat follower). */
export function valveLift(v: ValveId, angle: number): number {
  const d = ((((angle - valveCentre(v)) % 720) + 1080) % 720) - 360 // −360..360
  return camLift(CAM.base, CAM.noseDist, CAM.noseR, rad(d / 2))
}
export const valveOpen = (v: ValveId, angle: number) => valveLift(v, angle) > 1e-9

// ---------- gas ----------

export const IVC = wrap720(TIMING.intake.open + TIMING.intake.duration)
export const IVO = TIMING.intake.open
export const EVO = TIMING.exhaust.open
export const EVC = wrap720(TIMING.exhaust.open + TIMING.exhaust.duration)

/** Mass fraction burned: Wiebe curve, normalised to reach exactly 1 at the end of the burn. */
export function burned(angle: number): number {
  const a = wrap720(angle)
  if (a < TIMING.spark || a > TIMING.spark + GAS.burnDur) return a > TIMING.spark ? 1 : 0
  const x = (a - TIMING.spark) / GAS.burnDur
  return (1 - Math.exp(-GAS.wiebeA * x ** (GAS.wiebeM + 1))) / (1 - Math.exp(-GAS.wiebeA))
}

/**
 * Closed part of the cycle (intake valve shut to exhaust valve open), pressure relative to the
 * pressure at intake close. With q = p·V^γ, heat Q raises it by dq = Λ·V^(γ−1)·dx (Λ = heatRatio).
 */
function buildShape(fired: boolean): Float64Array {
  const step = MODEL.tableStep
  const n = Math.round((EVO - IVC) / step)
  const out = new Float64Array(n + 1)
  const v0 = volume(IVC)
  let q = 1
  let xPrev = 0
  out[0] = 1
  for (let i = 1; i <= n; i++) {
    const a = IVC + i * step
    const x = fired ? burned(a) : 0
    q += GAS.heatRatio * (volume(a - step / 2) / v0) ** (GAS.gamma - 1) * (x - xPrev)
    xPrev = x
    out[i] = q / (volume(a) / v0) ** GAS.gamma
  }
  return out
}
const SHAPE = { fired: buildShape(true), motored: buildShape(false) }

function shape(angle: number, fired: boolean): number {
  const t = SHAPE[fired ? 'fired' : 'motored']
  const f = (clamp(angle, IVC, EVO) - IVC) / MODEL.tableStep
  const i = Math.min(t.length - 2, Math.floor(f))
  return t[i] + (t[i + 1] - t[i]) * (f - i)
}

export const manifoldPressure = (throttle: number) =>
  GAS.pAtm * (GAS.mapIdle + (1 - GAS.mapIdle) * clamp(throttle / 100, 0, 1))

/** Cylinder pressure in Pa at crank angle θ. */
export function pressure(angle: number, throttle: number, fired: boolean): number {
  const a = wrap720(angle)
  const pm = manifoldPressure(throttle)
  if (a >= IVC && a <= EVO) return pm * shape(a, fired)
  if (a > EVO && a < IVO) {
    const p0 = pm * shape(EVO, fired)
    return GAS.pExhaust + (p0 - GAS.pExhaust) * Math.exp(-(a - EVO) / GAS.blowdownTau)
  }
  // intake: the pressure moves from the exhaust level to the manifold level around TDC
  const aa = a >= IVO ? a - CYCLE_DEG : a // −10 … 220
  const hand = smooth(-GAS.overlapRamp / 2, GAS.overlapRamp / 2, aa)
  const dip = aa > 0 && aa < STROKE_DEG ? 1 - GAS.intakeDip * Math.sin(rad(aa)) : 1
  return (GAS.pExhaust + (pm - GAS.pExhaust) * hand) * dip
}
export const bar = (pa: number) => pa / 1e5

/** Gas temperature in K from the ideal gas law, p·V = n·R·T with a fixed charge. */
export function gasTemp(angle: number, throttle: number, fired: boolean): number {
  const a = wrap720(angle)
  const pm = manifoldPressure(throttle)
  const nr = (pm * volumeM3(IVC)) / GAS.tIntake // n·R of the trapped charge
  if (a >= IVC && a <= EVO) return (pressure(a, throttle, fired) * volumeM3(a)) / nr
  const tEvo = (pressure(EVO, throttle, fired) * volumeM3(EVO)) / nr
  if (a > EVO && a < IVO) {
    // what stays in the cylinder expands without heat exchange: T ∝ p^((γ−1)/γ)
    const p0 = pressure(EVO, throttle, fired)
    return tEvo * (pressure(a, throttle, fired) / p0) ** ((GAS.gamma - 1) / GAS.gamma)
  }
  return GAS.tIntake
}

const workCache = new Map<string, number>()
/** Work of the gas on the piston over one cycle, J (pumping included). */
export function indicatedWork(throttle: number, fired: boolean): number {
  const key = `${Math.round(throttle * 2)}|${fired}`
  const hit = workCache.get(key)
  if (hit !== undefined) return hit
  let w = 0
  for (let a = 0; a < CYCLE_DEG; a++) {
    const dv = volumeM3(a + 1) - volumeM3(a)
    w += pressure(a + 0.5, throttle, fired) * dv
  }
  workCache.set(key, w)
  return w
}
export const displacementM3 = () => AREA * STROKE * UNIT_M ** 3
/** Mean indicated pressure, Pa. */
export const imep = (throttle: number, fired: boolean) =>
  indicatedWork(throttle, fired) / displacementM3()
/** Mean torque at the crankshaft in N·m: indicated work per cycle over 4π, less friction. */
export const meanTorque = (throttle: number, fired: boolean) =>
  (indicatedWork(throttle, fired) - PHYS.fmep * displacementM3()) / (4 * Math.PI)
export const powerKw = (rpm: number, throttle: number, fired: boolean) =>
  (meanTorque(throttle, fired) * ((rpm * 2 * Math.PI) / 60)) / 1000
/** Torque the gas puts on the crank at this instant, N·m (the pulses a flywheel smooths out). */
export const gasTorque = (angle: number, throttle: number, fired: boolean) =>
  (pressure(angle, throttle, fired) - GAS.pCrankcase) * dVolume(angle)

/** Colour and glow of the gas in the cylinder, for the scene. */
export function gasLook(angle: number, throttle: number, fired: boolean) {
  const a = wrap720(angle)
  if (!fired) return { burnt: 0, glow: 0 }
  const peak = Math.max(...SHAPE.fired)
  let burnt = 0
  let glow = 0
  if (a >= TIMING.spark && a <= EVO) {
    burnt = burned(a)
    glow = burnt * Math.sqrt(shape(a, true) / peak)
  } else if (a > EVO) {
    burnt = 1
    glow = Math.sqrt(shape(EVO, true) / peak) * Math.exp(-(a - EVO) / 25)
  } else if (a <= EVC) {
    burnt = 1
  } else if (a < EVC + 30) {
    burnt = 1 - (a - EVC) / 30
  }
  void throttle
  return { burnt: clamp(burnt, 0, 1), glow: clamp(glow, 0, 1) }
}

export const sparkOn = (angle: number, fired: boolean) => {
  const a = wrap720(angle)
  return fired && a >= TIMING.spark && a < TIMING.spark + TIMING.sparkDur
}

// ---------- running ----------

/** Degrees the crank turns on screen in `dt` seconds of model time. */
export const crankRate = (rpm: number) => rpm * 6 * MODEL.visualFactor

const toBoundary = (angle: number) => {
  const r = wrap720(angle) % STROKE_DEG
  return r < 1e-9 ? 0 : STROKE_DEG - r
}

/** Jump to a settled situation (tour steps, tests). */
export function setScene(
  s: EngineState,
  p: {
    rpm?: number
    throttle?: number
    ignition?: boolean
    mode?: RunMode
    angle?: number
    stepLeft?: number
  },
) {
  if (p.rpm !== undefined) s.rpm = clamp(p.rpm, MODEL.rpmMin, MODEL.rpmMax)
  if (p.throttle !== undefined) s.throttle = clamp(p.throttle, 0, 100)
  if (p.ignition !== undefined) s.ignition = p.ignition
  if (p.angle !== undefined) s.angle = wrap720(p.angle)
  if (p.mode !== undefined) s.mode = p.mode
  s.modeSeen = s.mode
  if (p.stepLeft !== undefined) s.stepLeft = Math.max(0, p.stepLeft)
  else if (p.mode !== undefined) s.stepLeft = s.mode === 'step' ? toBoundary(s.angle) : 0
}

/** One fixed step. */
export function step(s: EngineState, dt: number) {
  // the "next stroke" button
  if (s.next && !s.latch) {
    s.latch = true
    if (s.mode === 'run') {
      s.mode = 'step'
      s.modeSeen = 'step'
      s.stepLeft = toBoundary(s.angle)
    } else {
      s.stepLeft = Math.min(s.stepLeft + STROKE_DEG, MODEL.maxQueuedStroke * STROKE_DEG)
    }
  }
  if (!s.next) s.latch = false

  if (s.mode !== s.modeSeen) {
    s.modeSeen = s.mode
    s.stepLeft = s.mode === 'step' ? toBoundary(s.angle) : 0
  }

  const turn = crankRate(s.rpm) * dt
  if (s.mode === 'run') {
    s.angle = wrap720(s.angle + turn)
    return
  }
  const move = Math.min(turn, s.stepLeft)
  s.angle = wrap720(s.angle + move)
  s.stepLeft -= move
  if (s.stepLeft < 1e-9) {
    s.stepLeft = 0
    // arrived: land exactly on the stroke boundary
    if (move > 0) s.angle = wrap720(Math.round(s.angle / STROKE_DEG) * STROKE_DEG)
  }
}

/** Advance by model time, in fixed sub-steps. */
export function advance(s: EngineState, dt: number) {
  let left = dt
  while (left > 1e-9) {
    const h = Math.min(left, MODEL.maxStep)
    step(s, h)
    left -= h
  }
}

export const isMoving = (s: EngineState) => s.mode === 'run' || s.stepLeft > 0

/** Flow ids that are active now (power-flow highlight). */
export function flowSet(s: EngineState): Set<string> {
  const out = new Set<string>()
  if (valveLift('intake', s.angle) > 0.02) out.add('intake')
  if (valveLift('exhaust', s.angle) > 0.02) out.add('exhaust')
  if (strokeId(s.angle) === 'power' && s.ignition) out.add('power')
  return out
}

/** Key of dad's line for the situation. */
export function dadKey(s: EngineState): string {
  const id = strokeId(s.angle)
  if (id === 'power' && !s.ignition) return 'misfire'
  return id
}
