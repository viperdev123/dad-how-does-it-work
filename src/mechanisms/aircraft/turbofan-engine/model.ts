// Turbofan cycle and spool model (docs/mechanisms/turbofan-engine.md §2). Pure logic: no three.js.
import { DESIGN, MODEL, PHYS, SPOOL, STATION_X } from './spec'

export interface EngineState {
  /** pilot's lever, 0..100 % */
  throttle: number
  /** low-pressure spool (fan) and high-pressure spool speed, fractions of 100% */
  n1: number
  n2: number
  /** spin of each spool for display, rad */
  angle1: number
  angle2: number
  /** advance of the air streaks along their path (turns of the path) */
  flowCore: number
  flowBypass: number
  highlightBypass: boolean
  showAirflow: boolean
}

export function createState(): EngineState {
  const t = targets(MODEL.throttleDefault)
  return {
    throttle: MODEL.throttleDefault,
    n1: t.n1,
    n2: t.n2,
    angle1: 0,
    angle2: 0,
    flowCore: 0,
    flowBypass: 0,
    highlightBypass: false,
    showAirflow: true,
  }
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const toK = (c: number) => c + 273.15
export const toC = (k: number) => k - 273.15

const kCold = (PHYS.gammaCold - 1) / PHYS.gammaCold
const kHot = (PHYS.gammaHot - 1) / PHYS.gammaHot

// ---------- compressors ----------
/** Temperature ratio of a compressor of pressure ratio `pr` and efficiency `eta`. */
export const tauOfPr = (pr: number, eta: number) => 1 + (pr ** kCold - 1) / eta
/** Pressure ratio that a temperature ratio gives. */
export const prOfTau = (tau: number, eta: number) => (1 + eta * (tau - 1)) ** (1 / kCold)
/** Temperature ratio at speed n: the temperature rise grows with the square of the tip speed. */
export const tauAt = (tauDesign: number, n: number) => 1 + (tauDesign - 1) * n * n

const TAU = {
  fan: tauOfPr(DESIGN.fanPr, PHYS.etaFan),
  lpc: tauOfPr(DESIGN.lpcPr, PHYS.etaLpc),
  hpc: tauOfPr(DESIGN.hpcPr, PHYS.etaHpc),
}

// ---------- throttle → spool speeds ----------
export function targets(throttle: number) {
  const t = clamp(throttle, 0, 100) / 100
  return {
    n1: SPOOL.n1Idle + (1 - SPOOL.n1Idle) * t ** SPOOL.n1Exp,
    n2: SPOOL.n2Idle + (1 - SPOOL.n2Idle) * t,
  }
}

export interface Cycle {
  mdotFan: number
  mdotCore: number
  mdotBypass: number
  bpr: number
  /** pressure ratios */
  fanPr: number
  lpcPr: number
  hpcPr: number
  hptPr: number
  lptPr: number
  opr: number
  /** total temperature (K) and pressure (kPa) at each station */
  t0: number
  t13: number
  t25: number
  t3: number
  t4: number
  t45: number
  t5: number
  p0: number
  p13: number
  p25: number
  p3: number
  p4: number
  p45: number
  p5: number
  /** fuel-air ratio */
  far: number
  /** fuel flow, kg/s */
  fuel: number
  /** specific work per kg of core air, J/kg */
  workHpc: number
  workHpt: number
  workLp: number
  workLpt: number
  vBypass: number
  vCore: number
  thrustBypass: number
  thrustCore: number
  thrust: number
}

/** Jet speed from a nozzle that expands fully to ambient. */
export function jetSpeed(cp: number, tt: number, pt: number, gamma: number, p0: number) {
  const k = (gamma - 1) / gamma
  const drop = 1 - (p0 / pt) ** k
  if (pt <= p0 || drop <= 0) return 0
  return Math.sqrt(2 * cp * tt * PHYS.etaNozzle * drop)
}

/**
 * The whole cycle at given spool speeds. `boostK` is the extra turbine inlet temperature while the
 * engine is accelerating (fuel runs ahead of the spool).
 */
export function cycle(n1: number, n2: number, boostK = 0): Cycle {
  const { t0, p0, cpCold: cpc, cpHot: cph } = PHYS
  const mdotFan = DESIGN.mdotFan * n1
  const mdotCore = Math.min(
    (DESIGN.mdotFan / (1 + DESIGN.bpr)) * n2 ** DESIGN.coreFlowExp,
    mdotFan * 0.5,
  )
  const mdotBypass = mdotFan - mdotCore

  // fan: both streams
  const tauFan = tauAt(TAU.fan, n1)
  const t13 = t0 * tauFan
  const p13 = p0 * prOfTau(tauFan, PHYS.etaFan)
  // booster on the low-pressure spool, core stream only
  const tauLpc = tauAt(TAU.lpc, n1)
  const t25 = t13 * tauLpc
  const p25 = p13 * prOfTau(tauLpc, PHYS.etaLpc)
  // high-pressure compressor on the high-pressure spool
  const tauHpc = tauAt(TAU.hpc, n2)
  const t3 = t25 * tauHpc
  const p3 = p25 * prOfTau(tauHpc, PHYS.etaHpc)
  const p4 = p3 * (1 - PHYS.burnerLoss)

  // HPT: its work is what the HPC takes; the turbine is nearly choked, so its pressure ratio follows N2
  const workHpc = cpc * (t3 - t25)
  const hptPr = 1 + (DESIGN.hptPr - 1) * n2 ** DESIGN.hptExp
  const hptDrop = 1 - hptPr ** -kHot
  let far = 0.02
  let t4 = t3
  let dtHpt = 0
  for (let i = 0; i < 12; i++) {
    dtHpt = workHpc / (PHYS.etaMech * (1 + far) * cph)
    t4 = dtHpt / (PHYS.etaHpt * hptDrop) + boostK
    // combustor energy balance: f·LHV·η = (1+f)·cp_h·T4 − cp_c·T3
    far = (cph * t4 - cpc * t3) / (PHYS.lhv * PHYS.etaBurner - cph * t4)
  }
  const workHpt = (1 + far) * cph * dtHpt
  const t45 = t4 - dtHpt
  const p45 = p4 / hptPr

  // LPT: drives the fan (all the air) and the booster (core air)
  const workLp = (mdotFan * cpc * (t13 - t0) + mdotCore * cpc * (t25 - t13)) / mdotCore
  const dtLpt = workLp / (PHYS.etaMech * (1 + far) * cph)
  const t5 = t45 - dtLpt
  const lptDrop = dtLpt / (PHYS.etaLpt * t45)
  const lptPr = (1 - lptDrop) ** (-1 / kHot)
  const p5 = p45 / lptPr

  const vBypass = jetSpeed(cpc, t13, p13, PHYS.gammaCold, p0)
  const vCore = jetSpeed(cph, t5, p5, PHYS.gammaHot, p0)
  const thrustBypass = mdotBypass * vBypass
  const thrustCore = mdotCore * (1 + far) * vCore

  return {
    mdotFan,
    mdotCore,
    mdotBypass,
    bpr: mdotBypass / mdotCore,
    fanPr: p13 / p0,
    lpcPr: p25 / p13,
    hpcPr: p3 / p25,
    hptPr,
    lptPr,
    opr: p3 / p0,
    t0,
    t13,
    t25,
    t3,
    t4,
    t45,
    t5,
    p0,
    p13,
    p25,
    p3,
    p4,
    p45,
    p5,
    far,
    fuel: far * mdotCore,
    workHpc,
    workHpt,
    workLp,
    workLpt: (1 + far) * cph * dtLpt,
    vBypass,
    vCore,
    thrustBypass,
    thrustCore,
    thrust: thrustBypass + thrustCore,
  }
}

/** How far the spools are behind the throttle, 0..1 (negative when slowing down is clamped to 0..-1). */
export const lag = (s: EngineState) => {
  const t = targets(s.throttle)
  return clamp((t.n2 - s.n2) / SPOOL.accelFullLag, -1, 1)
}

export const engine = (s: EngineState): Cycle => cycle(s.n1, s.n2, SPOOL.accelBoostK * lag(s))

// ---------- time ----------
/** Move a spool toward its target with a time constant that depends on the direction. */
function spool(n: number, target: number, tau: readonly number[], dt: number) {
  const k = target > n ? tau[0] : tau[1]
  return n + (target - n) * (1 - Math.exp(-dt / k))
}

/** One physics step. Keep dt <= MODEL.maxStep (use `advance` for larger steps). */
export function step(s: EngineState, dt: number) {
  const t = targets(s.throttle)
  s.n1 = spool(s.n1, t.n1, SPOOL.tauN1, dt)
  s.n2 = spool(s.n2, t.n2, SPOOL.tauN2, dt)
  s.angle1 += s.n1 * MODEL.rev1 * Math.PI * 2 * dt
  s.angle2 += s.n2 * MODEL.rev2 * Math.PI * 2 * dt
  s.flowBypass = (s.flowBypass + s.n1 * MODEL.streakRate * dt) % 1
  s.flowCore = (s.flowCore + s.n2 * MODEL.streakRate * dt) % 1
}

export function advance(s: EngineState, dt: number) {
  let left = dt
  while (left > 1e-9) {
    const h = Math.min(left, MODEL.maxStep)
    step(s, h)
    left -= h
  }
}

/** Jump to a settled situation (tour steps must open from any state). */
export function setScene(
  s: EngineState,
  p: { throttle?: number; highlightBypass?: boolean; showAirflow?: boolean },
) {
  if (p.highlightBypass !== undefined) s.highlightBypass = p.highlightBypass
  if (p.showAirflow !== undefined) s.showAirflow = p.showAirflow
  if (p.throttle !== undefined) {
    s.throttle = clamp(p.throttle, 0, 100)
    const t = targets(s.throttle)
    s.n1 = t.n1
    s.n2 = t.n2
  }
}

// ---------- readouts ----------
export const pct = (n: number) => n * 100
export const thrustKn = (s: EngineState) => engine(s).thrust / 1000
export const egtC = (s: EngineState) => toC(engine(s).t5)
export const titC = (s: EngineState) => toC(engine(s).t4)
export const oprOf = (s: EngineState) => engine(s).opr
export const fuelFlow = (s: EngineState) => engine(s).fuel
export const bypassShare = (s: EngineState) => {
  const c = engine(s)
  return (100 * c.thrustBypass) / c.thrust
}

export const spoolingUp = (s: EngineState) => targets(s.throttle).n2 - s.n2 > MODEL.lagLimit
export const spoolingDown = (s: EngineState) => s.n2 - targets(s.throttle).n2 > MODEL.lagLimit
export const hotExhaust = (s: EngineState) => engine(s).t5 > MODEL.hotExhaustK

/** 0..1 glow of a hot section at gas temperature `tK`. */
export const glow = (tK: number) =>
  clamp((tK - MODEL.glowStartK) / (MODEL.glowFullK - MODEL.glowStartK), 0, 1)

// ---------- the air along the engine (for the streak colours) ----------
const ST = STATION_X
/** Total temperature of the core air at x. */
export function coreTempAt(c: Cycle, x: number): number {
  const pts: [number, number][] = [
    [ST.inlet, c.t0],
    [ST.fanFace, c.t0],
    [ST.fanExit, c.t13],
    [ST.lpcExit, c.t25],
    [ST.hpcExit, c.t3],
    [ST.burnerExit, c.t4],
    [ST.hptExit, c.t45],
    [ST.lptExit, c.t5],
    [ST.tail, c.t0 + (c.t5 - c.t0) * 0.55],
  ]
  return interp(pts, x)
}

/** Total temperature of the bypass air at x. */
export function bypassTempAt(c: Cycle, x: number): number {
  return interp(
    [
      [ST.inlet, c.t0],
      [ST.fanFace, c.t0],
      [ST.fanExit, c.t13],
      [ST.tail, c.t13],
    ],
    x,
  )
}

function interp(pts: readonly (readonly [number, number])[], x: number) {
  if (x <= pts[0][0]) return pts[0][1]
  for (let i = 1; i < pts.length; i++)
    if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1]
      const [x1, y1] = pts[i]
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
    }
  return pts[pts.length - 1][1]
}

// ---------- power flow ----------
export function flowSet(s: EngineState): Set<string> {
  const on = new Set<string>()
  // the spools and the fuel light up only while power is being added or taken away
  if (s.n2 > 0.1 && (spoolingUp(s) || spoolingDown(s))) {
    on.add('lp')
    on.add('hp')
    on.add('fuel')
  }
  if (s.highlightBypass) on.add('bypass')
  return on
}

// ---------- dad's line in free play (i18n key suffix) ----------
export type DadKey = 'idle' | 'spoolUp' | 'spoolDown' | 'full' | 'steady' | 'bypass'

export function dadKey(s: EngineState): DadKey {
  if (spoolingUp(s)) return 'spoolUp'
  if (spoolingDown(s)) return 'spoolDown'
  if (s.highlightBypass) return 'bypass'
  if (s.throttle >= MODEL.fullThrottle) return 'full'
  if (s.throttle < 5) return 'idle'
  return 'steady'
}
