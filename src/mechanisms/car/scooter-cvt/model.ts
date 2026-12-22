// Scooter CVT physics (docs/mechanisms/scooter-cvt.md §2). Pure logic: no three.js.
import { BELT, CLUTCH, DRIVEN, ENGINE, FACES, GEARS, MODEL, ROLLER, VEHICLE } from './spec'

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))
export const kmhToMs = (k: number) => k / 3.6
export const msToKmh = (v: number) => v * 3.6
export const rpmToRad = (rpm: number) => (rpm * Math.PI) / 30
export const radToRpm = (w: number) => (w * 30) / Math.PI

// ---------------------------------------------------------------- belt geometry
/** tan of the cone half-angle */
export const TAN_FACE = Math.tan((BELT.faceHalfAngleDeg * Math.PI) / 180)

/**
 * Length of an open belt around two circles (radii r1, r2) whose centres are `c` apart.
 * Exact: two tangent strands plus the arcs that wrap the pulleys.
 */
export function beltLength(r1: number, r2: number, c: number = BELT.centre): number {
  const d = Math.asin((r2 - r1) / c)
  return 2 * c * Math.cos(d) + r1 * (Math.PI - 2 * d) + r2 * (Math.PI + 2 * d)
}

/** The belt never stretches: this is its length. It rides at the largest driven radius when the drive radius is smallest. */
export const BELT_LENGTH = beltLength(BELT.driveMin, BELT.drivenAtLaunch)

/** Driven pitch radius that keeps the belt length constant for a given drive pitch radius (exact, by bisection). */
export function drivenRadius(rDrive: number): number {
  let lo = 8
  let hi = BELT.drivenAtLaunch + 12
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (beltLength(rDrive, mid) < BELT_LENGTH) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** The sliding face of the drive pulley travels 0 … SHIFT_MAX (mm) toward the fixed face. */
export const SHIFT_MAX = 2 * TAN_FACE * (BELT.driveMax - BELT.driveMin)
export const driveRadius = (shift: number) => BELT.driveMin + shift / (2 * TAN_FACE)
export const ratioAt = (shift: number) => {
  const r = driveRadius(shift)
  return drivenRadius(r) / r
}
export const RATIO_LAUNCH = BELT.drivenAtLaunch / BELT.driveMin
export const RATIO_TOP = ratioAt(SHIFT_MAX)

/** axial gap of a pulley's V groove at radius rho when the belt rides at radius r: W + 2·tan·(rho − r) */
export const grooveWidth = (rho: number, r: number) => BELT.width + 2 * TAN_FACE * (rho - r)

/** Axial position (mm) of the belt's centre on the drive pulley (fixed face below) and on the driven pulley (fixed face above). */
export const driveBeltY = (r: number) => -TAN_FACE * (r - FACES.driveRef)
export const drivenBeltY = (r: number) => TAN_FACE * (r - FACES.drivenRef)

/** how far the driven sliding face has moved away from the fixed face (spring compression, mm) */
export const springCompression = (shift: number) =>
  2 * TAN_FACE * (BELT.drivenAtLaunch - drivenRadius(driveRadius(shift)))

/** Offsets of the sliding faces from their reference, mm (the face surface is at offset ± tan·ρ): the groove is exactly the belt width at the belt's pitch radius. */
export const driveSlideOffset = (r: number) =>
  BELT.width / 2 + TAN_FACE * FACES.driveRef - 2 * TAN_FACE * r
export const drivenSlideOffset = (r: number) =>
  -BELT.width / 2 - TAN_FACE * FACES.drivenRef + 2 * TAN_FACE * r

export interface BeltGeom {
  r1: number
  r2: number
  c: number
  delta: number
  a0: number
  arc1: number
  strand: number
  arc2: number
  length: number
}
export interface BeltPoint {
  /** point in the pulley plane (x along the centre line, z across) */
  x: number
  z: number
  /** outward unit normal */
  nx: number
  nz: number
  /** unit tangent, along the direction of increasing s */
  tx: number
  tz: number
  /** 0 drive arc, 1 lower strand, 2 driven arc, 3 upper strand; u = 0..1 within it */
  seg: 0 | 1 | 2 | 3
  u: number
}

/** Outline of a loop around two circles; same maths as the belt, also used for the cover. */
export function beltGeom(r1: number, r2: number, c: number = BELT.centre): BeltGeom {
  const delta = Math.asin((r2 - r1) / c)
  const strand = c * Math.cos(delta)
  const arc1 = r1 * (Math.PI - 2 * delta)
  const arc2 = r2 * (Math.PI + 2 * delta)
  return {
    r1,
    r2,
    c,
    delta,
    a0: Math.PI / 2 + delta,
    arc1,
    strand,
    arc2,
    length: arc1 + arc2 + 2 * strand,
  }
}

/** Point at arc length s along the loop (counter-clockwise in the x–z plane; s is taken modulo the length). */
export function beltAt(g: BeltGeom, sIn: number, out: BeltPoint): BeltPoint {
  const L = g.length
  const s = ((sIn % L) + L) % L
  const { r1, r2, delta, strand } = g
  if (s < g.arc1) {
    const psi = g.a0 + s / r1
    out.x = r1 * Math.cos(psi)
    out.z = r1 * Math.sin(psi)
    out.nx = Math.cos(psi)
    out.nz = Math.sin(psi)
    out.tx = -Math.sin(psi)
    out.tz = Math.cos(psi)
    out.seg = 0
    out.u = s / g.arc1
    return out
  }
  if (s < g.arc1 + strand) {
    const t = s - g.arc1
    const psi = 1.5 * Math.PI - delta
    out.nx = Math.cos(psi)
    out.nz = Math.sin(psi)
    out.tx = -Math.sin(psi)
    out.tz = Math.cos(psi)
    out.x = r1 * out.nx + t * out.tx
    out.z = r1 * out.nz + t * out.tz
    out.seg = 1
    out.u = t / strand
    return out
  }
  if (s < g.arc1 + strand + g.arc2) {
    const t = s - g.arc1 - strand
    const psi = -Math.PI / 2 - delta + t / r2
    out.x = g.c + r2 * Math.cos(psi)
    out.z = r2 * Math.sin(psi)
    out.nx = Math.cos(psi)
    out.nz = Math.sin(psi)
    out.tx = -Math.sin(psi)
    out.tz = Math.cos(psi)
    out.seg = 2
    out.u = t / g.arc2
    return out
  }
  const t = s - g.arc1 - strand - g.arc2
  const psi = Math.PI / 2 + delta
  out.nx = Math.cos(psi)
  out.nz = Math.sin(psi)
  out.tx = -Math.sin(psi)
  out.tz = Math.cos(psi)
  out.x = g.c + r2 * out.nx + t * out.tx
  out.z = r2 * out.nz + t * out.tz
  out.seg = 3
  out.u = t / strand
  return out
}

export const newBeltPoint = (): BeltPoint => ({
  x: 0,
  z: 0,
  nx: 0,
  nz: 0,
  tx: 0,
  tz: 0,
  seg: 0,
  u: 0,
})

// ---------------------------------------------------------------- the variator
const rad = (m: number) => m / 1000
const NM = ROLLER.count * ROLLER.massKg

/** radius of the rollers (mm): they ride up the ramp as the sliding face closes */
export const rollerRadius = (shift: number) => ROLLER.rho0 + shift / ROLLER.tanRamp

/** Axial thrust the rollers put on the sliding face, N: F_c / tan(ramp) with F_c = m ω² r per roller. */
export function rollerThrust(omega: number, shift: number): number {
  return (NM * omega * omega * rad(rollerRadius(shift))) / ROLLER.tanRamp
}

/** Axial force of the torque cam at the driven shaft torque `tNm`, N. */
export const camThrust = (tNm: number) =>
  Math.min(Math.abs(tNm), DRIVEN.camTorqueMax) / (DRIVEN.camR * DRIVEN.camTan)

/** Spring force on the driven sliding face, N. */
export const springThrust = (shift: number) =>
  DRIVEN.springPreloadN + DRIVEN.springRateNmm * springCompression(shift)

/** What the belt asks the drive pulley to match, N: spring + torque cam. */
export const resistThrust = (shift: number, tNm: number) =>
  DRIVEN.thrustGain * (springThrust(shift) + camThrust(tNm))

/** Engine speed (rpm) at which the rollers balance the driven side at this shift, for a driven torque tNm. */
export function equilibriumRpm(shift: number, tNm: number): number {
  const w2 = (resistThrust(shift, tNm) * ROLLER.tanRamp) / (NM * rad(rollerRadius(shift)))
  return radToRpm(Math.sqrt(w2))
}

/** Where the sliding face settles for a given engine speed and driven torque (monotonic inverse of equilibriumRpm). */
export function equilibriumShift(rpm: number, tNm: number): number {
  if (rpm <= equilibriumRpm(0, tNm)) return 0
  if (rpm >= equilibriumRpm(SHIFT_MAX, tNm)) return SHIFT_MAX
  let lo = 0
  let hi = SHIFT_MAX
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (equilibriumRpm(mid, tNm) < rpm) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

// ---------------------------------------------------------------- clutch
/** Shoe speed (rad/s) at which the shoes overcome their springs. The shoes turn with the driven pulley, so this is the crank speed at launch ratio ÷ the ratio. */
export const SHOE_ENGAGE_OMEGA = rpmToRad(CLUTCH.engageRpm) / RATIO_LAUNCH
const SHOE_K = CLUTCH.shoes * CLUTCH.mu * CLUTCH.drumRM * CLUTCH.shoeMassKg * CLUTCH.shoeCgM
/** Spring force of one shoe spring, N (= m r ω² at the engagement speed) */
export const SHOE_SPRING_N = CLUTCH.shoeMassKg * CLUTCH.shoeCgM * SHOE_ENGAGE_OMEGA ** 2
/** Clutch torque capacity at the driven shaft for shoe speed ω (rad/s), N·m */
export const clutchCapacity = (omegaShoe: number) =>
  Math.max(0, SHOE_K * (omegaShoe * omegaShoe - SHOE_ENGAGE_OMEGA ** 2))
/** crank rpm at which the shoes engage at the given ratio */
export const engageRpmAt = (ratio: number) => radToRpm(SHOE_ENGAGE_OMEGA * ratio)
/** 0..1: how far out the shoes have moved (1 = touching the drum) */
export const shoeExtension = (omegaShoe: number) =>
  clamp(((omegaShoe / SHOE_ENGAGE_OMEGA) ** 2 - MODEL.shoeStart) / (1 - MODEL.shoeStart), 0, 1)

// ---------------------------------------------------------------- engine, road, drivetrain
export const FINAL_RATIO = (GEARS.z2 / GEARS.z1) * (GEARS.z4 / GEARS.z3)
export const WHEEL_CIRCUMFERENCE = 2 * Math.PI * VEHICLE.wheelRadiusM

/** Full-throttle torque curve, N·m (with a soft rev limiter) */
export function wotTorque(rpm: number): number {
  const x = (rpm - ENGINE.peakRpm) / ENGINE.spanRpm
  const base = ENGINE.peakTorqueNm * Math.max(0.12, 1 - x * x)
  const fade = clamp((ENGINE.limitRpm + 400 - rpm) / 400, 0, 1)
  return base * fade
}
/** Torque fraction at throttle opening θ: the engine gives more than θ of its torque at part opening. */
export const throttleTorqueFraction = (theta: number) => 1 - (1 - clamp(theta, 0, 1)) ** 2
const friction = (rpm: number) => ENGINE.frictionBaseNm + ENGINE.frictionPerRpmNm * rpm
/** Net crank torque, N·m (negative = engine braking). The governor keeps it idling at idleRpm. */
export function engineTorque(rpm: number, throttle: number): number {
  const gov = Math.max(0, friction(rpm) + ENGINE.idleGain * (ENGINE.idleRpm - rpm))
  return throttleTorqueFraction(throttle) * wotTorque(rpm) - friction(rpm) + gov
}

export const gradeSin = (slopePct: number) => Math.sin(Math.atan(slopePct / 100))
/** Resistance at the tyre, N (rolling + air + hill) */
export const roadForce = (v: number, slopePct: number) =>
  VEHICLE.crr * VEHICLE.massKg * VEHICLE.g +
  0.5 * VEHICLE.airDensity * VEHICLE.cdA * v * Math.abs(v) +
  VEHICLE.massKg * VEHICLE.g * gradeSin(slopePct)

/** vehicle speed (m/s) for engine speed and ratio, when the clutch is locked */
export const speedFor = (rpm: number, ratio: number) =>
  ((rpm / 60) * WHEEL_CIRCUMFERENCE) / (ratio * FINAL_RATIO)
export const rpmFor = (v: number, ratio: number) =>
  (v / WHEEL_CIRCUMFERENCE) * 60 * ratio * FINAL_RATIO

// ---------------------------------------------------------------- state
export interface CvtState {
  /** twist-grip slider, 0..100 % */
  throttle: number
  /** hold the grip at full (Space) */
  boost: boolean
  /** hill gradient, % */
  slope: number
  /** the throttle opening the engine sees, 0..1 */
  opening: number
  rpm: number
  /** m/s */
  speed: number
  /** sliding-face travel of the drive pulley, mm */
  shift: number
  /** torque through the clutch at the driven shaft, N·m (negative = engine braking) */
  clutchNm: number
  engineNm: number
  /** display angles, rad */
  angleCrank: number
  angleDriven: number
  angleShaft: number
  /** how far the belt has run, mm (display) */
  beltRun: number
  accel: number
}

export function createState(): CvtState {
  const s: CvtState = {
    throttle: MODEL.throttleDefault,
    boost: false,
    slope: 0,
    opening: 0,
    rpm: ENGINE.idleRpm,
    speed: 0,
    shift: 0,
    clutchNm: 0,
    engineNm: 0,
    angleCrank: 0,
    angleDriven: 0,
    angleShaft: 0,
    beltRun: 0,
    accel: 0,
  }
  setScene(s, { speed: MODEL.speedDefault, throttle: MODEL.throttleDefault })
  return s
}

export const throttleTarget = (s: CvtState) => (s.boost ? 1 : clamp(s.throttle / 100, 0, 1))

/** Pieces of one instant, derived from the state. */
export interface Snapshot {
  ratio: number
  rDrive: number
  rDriven: number
  omegaCrank: number
  omegaShoe: number
  omegaShaft: number
  capacity: number
}
export function snapshot(s: CvtState): Snapshot {
  const rDrive = driveRadius(s.shift)
  const rDriven = drivenRadius(rDrive)
  const ratio = rDriven / rDrive
  const omegaCrank = rpmToRad(s.rpm)
  return {
    ratio,
    rDrive,
    rDriven,
    omegaCrank,
    omegaShoe: omegaCrank / ratio,
    omegaShaft: (s.speed / VEHICLE.wheelRadiusM) * FINAL_RATIO,
    capacity: 0,
  }
}

/** One physics step. Keep dt <= MODEL.maxStep (use `advance` for larger steps). */
export function step(s: CvtState, dt: number) {
  s.opening = approach(s.opening, throttleTarget(s), ENGINE.throttleRate, dt)
  const k = snapshot(s)
  const cap = clutchCapacity(k.omegaShoe)
  const slip = k.omegaShoe - k.omegaShaft
  const tCl = cap > 0 ? clamp(CLUTCH.slipStiffness * slip, -cap, cap) : 0
  const tEng = engineTorque(s.rpm, s.opening)
  s.engineNm = tEng
  s.clutchNm = tCl

  // crank: the engine torque minus what the belt carries back from the clutch
  const wdot = (tEng - tCl / (k.ratio * VEHICLE.beltEfficiency)) / ENGINE.inertia
  s.rpm = Math.max(ENGINE.idleRpm * 0.6, s.rpm + radToRpm(wdot) * dt)

  // vehicle
  const fWheel = (tCl * FINAL_RATIO * VEHICLE.gearEfficiency) / VEHICLE.wheelRadiusM
  let a = (fWheel - roadForce(s.speed, s.slope)) / VEHICLE.massKg
  if (s.speed <= 0 && a < 0) a = 0 // parked: it does not roll backwards
  s.accel = a
  s.speed = Math.max(0, s.speed + a * dt)

  // variator: the sliding face follows the roller balance with some lag
  const target = equilibriumShift(s.rpm, tCl)
  s.shift = clamp(s.shift + ((target - s.shift) / MODEL.shiftLag) * dt, 0, SHIFT_MAX)

  // display angles
  const vis = MODEL.visualFactor * dt
  s.angleCrank += k.omegaCrank * vis
  s.angleDriven += k.omegaShoe * vis
  s.angleShaft += k.omegaShaft * vis
  s.beltRun += k.omegaCrank * k.rDrive * vis
}

/** Advance by any dt using fixed sub-steps. */
export function advance(s: CvtState, dt: number) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  for (let i = 0; i < n; i++) step(s, h)
}

/**
 * Jump to a settled situation (tour steps must open from any state): the scooter is held at `speed`
 * and the sliding face and engine speed settle to the balance for that speed and hill. With the
 * clutch open (speed 0) the engine just idles.
 */
export function setScene(
  s: CvtState,
  p: { speed?: number; throttle?: number; slope?: number; boost?: boolean; rpm?: number },
) {
  if (p.throttle !== undefined) s.throttle = p.throttle
  if (p.slope !== undefined) s.slope = p.slope
  if (p.boost !== undefined) s.boost = p.boost
  s.opening = throttleTarget(s)
  const v = Math.max(0, kmhToMs(p.speed ?? msToKmh(s.speed)))
  s.speed = v
  if (v < MODEL.stopSpeed) {
    s.speed = 0
    s.shift = 0
    s.rpm = p.rpm ?? ENGINE.idleRpm + (s.opening > MODEL.thrFloor ? 0 : 0)
    s.clutchNm = 0
    s.engineNm = 0
    s.accel = 0
    return
  }
  // balance at constant speed: the clutch carries the road load; find the shift where rollers and
  // spring balance at the engine speed the wheels force on it
  const tDriven =
    (roadForce(v, s.slope) * VEHICLE.wheelRadiusM) / (FINAL_RATIO * VEHICLE.gearEfficiency)
  let lo = 0
  let hi = SHIFT_MAX
  const f = (sh: number) => rpmFor(v, ratioAt(sh)) - equilibriumRpm(sh, tDriven)
  if (f(lo) <= 0) hi = lo
  else if (f(hi) >= 0) lo = hi
  else
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2
      if (f(mid) > 0) lo = mid
      else hi = mid
    }
  s.shift = (lo + hi) / 2
  s.rpm = rpmFor(v, ratioAt(s.shift))
  s.clutchNm = tDriven
  s.accel = 0
}

// ---------------------------------------------------------------- readouts
export const speedKmh = (s: CvtState) => msToKmh(s.speed)
export const currentRatio = (s: CvtState) => ratioAt(s.shift)
export const wheelRpm = (s: CvtState) => (s.speed / WHEEL_CIRCUMFERENCE) * 60
export const rollerThrustNow = (s: CvtState) => rollerThrust(rpmToRad(s.rpm), s.shift)
export const springThrustNow = (s: CvtState) => resistThrust(s.shift, s.clutchNm)

export type ClutchState = 'open' | 'slipping' | 'locked'
export function clutchState(s: CvtState): ClutchState {
  const k = snapshot(s)
  if (clutchCapacity(k.omegaShoe) <= 0) return 'open'
  const slip = Math.abs(k.omegaShoe - k.omegaShaft)
  return slip > MODEL.lockedSlip * k.omegaShoe ? 'slipping' : 'locked'
}

// ---------------------------------------------------------------- power flow (docs §3)
export function flowSet(s: CvtState): Set<string> {
  const on = new Set<string>()
  // power only flows where torque is really being carried
  if (clutchState(s) !== 'open' && Math.abs(s.clutchNm) > FLOW_MIN_NM) {
    for (const id of ['crank', 'belt', 'clutch', 'final']) on.add(id)
  }
  return on
}
/** below this clutch torque (N·m) nothing is lit up */
const FLOW_MIN_NM = 0.5

// ---------------------------------------------------------------- dad's line in free play
export const DAD_KEYS = ['idle', 'launch', 'accel', 'hill', 'cruise', 'top', 'coast'] as const
export type DadKey = (typeof DAD_KEYS)[number]

export function dadKey(s: CvtState): DadKey {
  const cs = clutchState(s)
  if (cs === 'open') return 'idle'
  if (cs === 'slipping') return 'launch'
  if (s.opening < MODEL.thrFloor * 5 && s.speed > MODEL.stopSpeed) return 'coast'
  if (s.shift > SHIFT_MAX * 0.98) return 'top'
  if (s.slope >= 8 && s.shift < SHIFT_MAX * 0.7) return 'hill'
  return s.accel > 0.3 ? 'accel' : 'cruise'
}
