// Vacuum cleaner physics (docs/mechanisms/vacuum-cleaner.md §2). Pure logic: no three.js.
import { MODEL, PHYS } from './spec'

export type Floor = 'hard' | 'carpet'

export interface VacState {
  /** power switch as the string the segmented control writes: '0' off, '1' low, '2' medium, '3' max */
  level: string
  /** the hose is blocked */
  blocked: boolean
  /** how clogged the pre-motor filter is, 0–100 % */
  clog: number
  /** 'hard' | 'carpet' (a string because the segmented control writes strings) */
  floor: string
  /** motor speed as a fraction of full speed, 0–1 */
  speed: number
  /** on-screen spin of the impeller, rad */
  angle: number
  /** on-screen spin of the brush roll, rad */
  brush: number
  /** advances with the airflow (a turn of the whole air path = 1): drives the streaks and dust */
  flow: number
  /** dust bin, 0 = empty, 1 = full */
  binFill: number
}

const TAU = Math.PI * 2
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))
export const rpmOf = (omega: number) => (omega * 60) / TAU

export function createState(): VacState {
  return {
    level: '0',
    blocked: false,
    clog: 0,
    floor: 'hard',
    speed: 0,
    angle: 0,
    brush: 0,
    flow: 0,
    binFill: 0,
  }
}

/** the speed the switch asks for, as a fraction of full speed */
export const targetSpeed = (s: Pick<VacState, 'level'>) => PHYS.levels[Number(s.level)] ?? 0
export const motorRpm = (s: Pick<VacState, 'speed'>) => s.speed * PHYS.maxRpm
export const isCarpet = (s: Pick<VacState, 'floor'>) => s.floor === 'carpet'

// ---------- the fan and the air path ----------

/** Suction the fan makes at flow `q` (m³/s) and speed fraction `n`: a straight line falling with flow. */
export function fanPressure(q: number, n: number): number {
  return Math.max(0, PHYS.fanP0 * n * n - ((PHYS.fanP0 * n) / PHYS.fanQmax) * q)
}

export interface Restriction {
  /** nozzle, wand and hose (and the blockage): where the dirt is picked up */
  front: number
  /** cyclone, filters and exhaust */
  back: number
}

type Air = Pick<VacState, 'blocked' | 'clog' | 'floor'>

export function restriction(s: Air): Restriction {
  const clog = clamp(s.clog, 0, MODEL.clogMax) / MODEL.clogMax
  return {
    front:
      PHYS.rNozzle * (s.floor === 'carpet' ? PHYS.carpetNozzle : 1) +
      PHYS.rHose +
      (s.blocked ? PHYS.rBlock : 0),
    back: PHYS.rCyclone + PHYS.rPre * (1 + PHYS.clogGain * clog) + PHYS.rHepa + PHYS.rExhaust,
  }
}

export interface Operating {
  /** airflow, m³/s */
  q: number
  /** suction made by the fan, Pa */
  dp: number
}

/**
 * Where the fan curve meets the system curve: dp = a − b·Q = R·Q². Solved in the numerically stable form.
 */
export function operatingAt(n: number, s: Air): Operating {
  if (n < 1e-6) return { q: 0, dp: 0 }
  const r = restriction(s)
  const R = r.front + r.back
  const a = PHYS.fanP0 * n * n
  const b = (PHYS.fanP0 * n) / PHYS.fanQmax
  const q = (2 * a) / (b + Math.sqrt(b * b + 4 * R * a))
  return { q, dp: fanPressure(q, n) }
}
export const operating = (s: VacState) => operatingAt(s.speed, s)

export const flowLps = (s: VacState) => operating(s).q * 1000
export const suctionKPa = (s: VacState) => operating(s).dp / 1000
/** what the fan gives to the air, W */
export const airPower = (s: VacState) => {
  const o = operating(s)
  return o.dp * o.q
}
/** suction at the nozzle: the drop across nozzle, wand and hose, kPa */
export const nozzleKPa = (s: VacState) => (restriction(s).front * operating(s).q ** 2) / 1000

// ---------- the cyclone ----------

/** air speed in the tangential inlet, m/s */
export const inletSpeed = (q: number) => q / PHYS.inletArea
/** acceleration of the spinning air at the wall, m/s²: a = v²/R */
export const centrifugalAccel = (v: number) => (v * v) / PHYS.cycloneR
export const accelG = (q: number) => centrifugalAccel(inletSpeed(q)) / PHYS.g
/** time a bit of air spends going round the chamber, s */
export const residenceTime = (v: number) =>
  v > 0 ? (TAU * PHYS.cycloneR * PHYS.turns) / v : Infinity

/**
 * Size (µm) of the particle that is caught half the time. A particle drifts out through the swirl at the
 * Stokes speed v = d²·Δρ·a/(18 µ); it has to cross about half the gap in the time it spends going round:
 * d50 = √(9 µ b / (Δρ · a · τ)). At the same residence time d50 ∝ 1/√a.
 */
export function cutSizeFor(accel: number, tau: number): number {
  if (!(accel > 0) || !(tau > 0) || !Number.isFinite(tau)) return Infinity
  return Math.sqrt((9 * PHYS.airMu * PHYS.gap) / (PHYS.dustRho * accel * tau)) * 1e6
}
/** d50 (µm) of the cyclone at flow q (m³/s) */
export function cutSizeUm(q: number): number {
  const v = inletSpeed(q)
  return cutSizeFor(centrifugalAccel(v), residenceTime(v))
}

/** share of the particles of size d (µm) that end up in the bin: 50% at d50, → 1 for big, → 0 for small */
export const gradeEfficiency = (d: number, d50: number): number => {
  if (!Number.isFinite(d50)) return 0
  return 1 / (1 + (d50 / d) ** 2)
}

const Z_A = [2.515517, 0.802853, 0.010328]
const Z_B = [1.432788, 0.189269, 0.001308]
/** inverse of the normal distribution (Abramowitz & Stegun 26.2.23, error < 5e-4) */
export function normalQuantile(p: number): number {
  const pp = clamp(p, 1e-6, 1 - 1e-6)
  const q = pp < 0.5 ? pp : 1 - pp
  const t = Math.sqrt(-2 * Math.log(q))
  const z =
    t - (Z_A[0] + Z_A[1] * t + Z_A[2] * t * t) / (1 + Z_B[0] * t + Z_B[1] * t * t + Z_B[2] * t ** 3)
  return pp < 0.5 ? -z : z
}
/** the size (µm) below which a fraction p of the dust mass lies */
export const dustSizeAt = (p: number) =>
  PHYS.dustMedianUm * Math.exp(Math.log(PHYS.dustSigma) * normalQuantile(p))

const BINS = 60
/** share of the dust, by mass, that the cyclone keeps, for a cut size d50 (µm) */
export function collectionEfficiency(d50: number): number {
  if (!Number.isFinite(d50)) return 0
  let sum = 0
  for (let i = 0; i < BINS; i++) sum += gradeEfficiency(dustSizeAt((i + 0.5) / BINS), d50)
  return sum / BINS
}
/** bin full: the heap reaches the cone and the dust blows back */
export const fullPenalty = (fill: number) =>
  1 - PHYS.fullLoss * clamp((fill - PHYS.fullStart) / (1 - PHYS.fullStart), 0, 1)
export const efficiency = (s: VacState) =>
  collectionEfficiency(cutSizeUm(operating(s).q)) * fullPenalty(s.binFill)

/** fraction of the bin that fills each second */
export function fillRate(s: VacState): number {
  const load = isCarpet(s) ? PHYS.carpetLoad : 1
  return PHYS.fillRate * load * (operating(s).q / PHYS.qRef) * efficiency(s)
}

// ---------- time ----------

export function advance(s: VacState, dt: number) {
  let left = Math.min(dt, 0.25)
  while (left > 1e-9) {
    const h = Math.min(left, MODEL.maxStep)
    left -= h
    s.speed = clamp(approach(s.speed, targetSpeed(s), 1 / PHYS.spinTau, h), 0, 1)
    if (s.speed < 1e-3 && targetSpeed(s) === 0) s.speed = 0
    const omega = (motorRpm(s) * TAU) / 60
    s.angle = (s.angle + omega * MODEL.visualFactor * h) % (TAU * 1000)
    s.brush =
      (s.brush + ((s.speed * PHYS.brushRpm * TAU) / 60) * MODEL.brushFactor * h) % (TAU * 1000)
    const q = operating(s).q
    if (q > 0) {
      s.flow += (q / PHYS.qRef) * (h / MODEL.cycleSeconds)
      s.binFill = clamp(s.binFill + fillRate(s) * h, 0, 1)
    }
  }
}

/** Set the controls (and settle the motor) in one go, used when a tour step opens from cold. */
export function setScene(
  s: VacState,
  p: { level?: string; blocked?: boolean; clog?: number; floor?: string; binFill?: number },
) {
  if (p.level !== undefined) s.level = p.level
  if (p.blocked !== undefined) s.blocked = p.blocked
  if (p.clog !== undefined) s.clog = clamp(p.clog, 0, MODEL.clogMax)
  if (p.floor !== undefined) s.floor = p.floor
  if (p.binFill !== undefined) s.binFill = clamp(p.binFill, 0, 1)
  s.speed = targetSpeed(s)
}

export const emptyBin = (s: VacState) => {
  s.binFill = 0
}

// ---------- what the interface shows ----------

/** flow ids that glow */
export function flowSet(s: VacState): Set<string> {
  const out = new Set<string>()
  if (s.speed > 0.02) {
    out.add('spin')
    out.add('air')
    if (targetSpeed(s) > 0) out.add('power')
  }
  return out
}

export const isClogged = (s: VacState) => s.clog >= 60
export const isFull = (s: VacState) => s.binFill >= PHYS.fullStart

/** key under `dad.` for the line that fits the moment */
export function dadKey(s: VacState): string {
  const on = targetSpeed(s) > 0
  if (!on) return s.speed > 0.02 ? 'coast' : 'rest'
  if (Math.abs(s.speed - targetSpeed(s)) > 0.06) return 'spinup'
  if (s.blocked) return 'blocked'
  if (isFull(s)) return 'full'
  if (isClogged(s)) return 'clogged'
  if (isCarpet(s)) return 'carpet'
  return 'run'
}
