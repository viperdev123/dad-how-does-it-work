// Water dispenser physics (docs/mechanisms/water-dispenser.md §2). Pure logic: no three.js.
import { BOTTLE, COLD, FLOW, HOT, MODEL, PHYS } from './spec'

export interface DispenserState {
  // ---- what the user does ----
  /** cold tap held open */
  coldOpen: boolean
  /** hot tap held open (needs the child lock released) */
  hotOpen: boolean
  /** the child lock has been released */
  lockReleased: boolean
  /** "swap the bottle" held (acts on the press) */
  swap: boolean
  /** thermostat fault: its contacts are welded shut */
  stuck: boolean
  ambientC: number
  // ---- the water ----
  bottleL: number
  /** water now in the cold / hot tank, L */
  coldV: number
  hotV: number
  coldC: number
  hotC: number
  // ---- the machine ----
  heaterOn: boolean
  compOn: boolean
  fuseBlown: boolean
  /** 0 = locked, 1 = pin fully out */
  lockPos: number
  coldLever: number
  hotLever: number
  /** 0..1 how strongly the water runs (smoothed, for drawing) */
  coldFlow: number
  hotFlow: number
  /** 0..1 air is bubbling into the bottle (smoothed) */
  airIn: number
  /** bubbles that have entered so far (grows by bubblesPerL per litre) */
  bub: number
  /** seconds since the bottle swap began; 0 = no swap in progress */
  swapT: number
  prevSwap: boolean
  prevStuck: boolean
  /** 0..1 the heating element's glow */
  glow: number
  /** shaking phase of the compressor, rad */
  shakePhase: number
  // ---- ledger (J) and counters ----
  eHeat: number
  eComp: number
  eCooled: number
  eLossHot: number
  eGainCold: number
  eIn: number
  eOut: number
  eSteam: number
  time: number
  clicks: number
}

export function createState(): DispenserState {
  return {
    coldOpen: false,
    hotOpen: false,
    lockReleased: false,
    swap: false,
    stuck: false,
    ambientC: MODEL.ambientDefault,
    bottleL: BOTTLE.startL,
    coldV: COLD.vol,
    hotV: HOT.vol,
    coldC: COLD.startC,
    hotC: HOT.startC,
    heaterOn: thermostatHot(false, HOT.startC, false),
    compOn: thermostatCold(false, COLD.startC),
    fuseBlown: false,
    lockPos: 0,
    coldLever: 0,
    hotLever: 0,
    coldFlow: 0,
    hotFlow: 0,
    airIn: 0,
    bub: 0,
    swapT: 0,
    prevSwap: false,
    prevStuck: false,
    glow: 0,
    shakePhase: 0,
    eHeat: 0,
    eComp: 0,
    eCooled: 0,
    eLossHot: 0,
    eGainCold: 0,
    eIn: 0,
    eOut: 0,
    eSteam: 0,
    time: 0,
    clicks: 0,
  }
}

export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

const EPS = 1e-6

// ---- controllers ----

/** hot tank thermostat: on below onC, off above offC, otherwise keeps its state; a welded one is always on */
export function thermostatHot(on: boolean, tempC: number, stuck: boolean) {
  if (stuck) return true
  if (tempC < HOT.onC) return true
  if (tempC > HOT.offC) return false
  return on
}

/** cold side: the compressor runs above onC and stops below offC */
export function thermostatCold(on: boolean, tempC: number) {
  if (tempC > COLD.onC) return true
  if (tempC < COLD.offC) return false
  return on
}

/** coefficient of performance of the cooling cycle: a hotter room makes it work harder */
export const cop = (ambientC: number) =>
  Math.max(COLD.copMin, COLD.cop - COLD.copSlope * (ambientC - COLD.copRefC))

/** heat the compressor pumps out of the cold tank, W */
export const coolingW = (ambientC: number) => cop(ambientC) * COLD.compW

/** the float lets the heater run only while the hot tank is nearly full */
export const floatOk = (s: DispenserState) => s.hotV >= HOT.floatMinFrac * HOT.vol - EPS

/** hot water flows only with the lock pin out and the button held */
export const hotFlowing = (s: DispenserState) =>
  s.hotOpen && s.lockPos >= FLOW.lockOpenAt && s.hotV > EPS
export const coldFlowing = (s: DispenserState) => s.coldOpen && s.coldV > EPS

// ---- derived quantities ----
export const powerW = (s: DispenserState) =>
  (s.heaterOn ? HOT.heaterW : 0) + (s.compOn ? COLD.compW : 0)
export const energyKWh = (s: DispenserState) => (s.eHeat + s.eComp) / 3.6e6
/** energy used so far scaled to a day (0 until enough time has passed) */
export const kwhPerDay = (s: DispenserState) =>
  s.time >= MODEL.perDayAfter ? (energyKWh(s) / s.time) * 86400 : 0
export const bottleFrac = (s: DispenserState) => clamp(s.bottleL / BOTTLE.capL, 0, 1)
export const hotFill = (s: DispenserState) => clamp(s.hotV / HOT.vol, 0, 1)
export const coldFill = (s: DispenserState) => clamp(s.coldV / COLD.vol, 0, 1)
/** thermal energy in the two tanks, J (measured from 0 °C) */
export const tankEnergy = (s: DispenserState) => PHYS.waterC * (s.hotV * s.hotC + s.coldV * s.coldC)

/** One physics step. Keep dt <= MODEL.maxStep (use `advance` for larger steps). */
export function step(s: DispenserState, dt: number) {
  const c = PHYS.waterC
  const Ta = s.ambientC

  // ---- user-facing mechanics ----
  s.lockPos = approach(s.lockPos, s.lockReleased ? 1 : 0, FLOW.lockRate, dt)
  s.coldLever = approach(s.coldLever, s.coldOpen ? 1 : 0, FLOW.leverRate, dt)
  const hotTarget = s.hotOpen ? (s.lockPos >= FLOW.lockOpenAt ? 1 : FLOW.blockedLever) : 0
  s.hotLever = approach(s.hotLever, hotTarget, FLOW.leverRate, dt)

  // swapping the bottle: it comes off, a full one goes on at the half-way point
  if (s.swap && !s.prevSwap && s.swapT <= 0) s.swapT = EPS
  s.prevSwap = s.swap
  if (s.swapT > 0) {
    const before = s.swapT
    s.swapT += dt
    const half = BOTTLE.swapDur / 2
    if (before < half && s.swapT >= half) s.bottleL = BOTTLE.capL
    if (s.swapT >= BOTTLE.swapDur) s.swapT = 0
  }

  // fixing the thermostat resets the fuse (a service job)
  if (s.prevStuck && !s.stuck) s.fuseBlown = false
  s.prevStuck = s.stuck

  // ---- controllers, decided from the state at the start of the step ----
  if (s.heaterOn && s.hotC >= HOT.fuseC) s.fuseBlown = true
  const heaterWas = s.heaterOn
  s.heaterOn = !s.fuseBlown && floatOk(s) && thermostatHot(s.heaterOn, s.hotC, s.stuck)
  const compWas = s.compOn
  s.compOn = thermostatCold(s.compOn, s.coldC)
  if (s.heaterOn !== heaterWas) s.clicks++
  if (s.compOn !== compWas) s.clicks++

  // ---- heat in the two tanks (flows from the state at the start of the step) ----
  const P = s.heaterOn ? HOT.heaterW : 0
  const lossHot = HOT.loss * (s.hotC - Ta)
  if (s.hotV > EPS) s.hotC += ((P - lossHot) / (c * s.hotV)) * dt
  s.eHeat += P * dt
  s.eLossHot += lossHot * dt
  if (s.hotC > PHYS.boilC) {
    // it boils: any more energy leaves as steam
    s.eSteam += c * s.hotV * (s.hotC - PHYS.boilC)
    s.hotC = PHYS.boilC
  }

  const Qc = s.compOn ? coolingW(Ta) : 0
  const gain = COLD.loss * (Ta - s.coldC)
  if (s.coldV > EPS) s.coldC += ((gain - Qc) / (c * s.coldV)) * dt
  s.eComp += s.compOn ? COLD.compW * dt : 0
  s.eCooled += Qc * dt
  s.eGainCold += gain * dt
  if (s.coldC < PHYS.minColdC) s.coldC = PHYS.minColdC

  // ---- drawing water ----
  const dVc = coldFlowing(s) ? Math.min(FLOW.lps * dt, s.coldV) : 0
  const dVh = hotFlowing(s) ? Math.min(FLOW.lps * dt, s.hotV) : 0
  if (dVc > 0) {
    s.coldV -= dVc
    s.eOut += c * dVc * s.coldC
  }
  if (dVh > 0) {
    s.hotV -= dVh
    s.eOut += c * dVh * s.hotC
  }
  // the hot tank refills from the bottom of the cold tank (cold water mixes in)
  const needHot = HOT.vol - s.hotV
  const take = Math.min(needHot, s.coldV)
  if (take > 0) {
    s.hotC = (s.hotC * s.hotV + s.coldC * take) / (s.hotV + take)
    s.hotV += take
    s.coldV -= take
  }
  // the cold tank refills from the bottle, with room-temperature water
  const supply = s.swapT > 0 ? 0 : s.bottleL
  const fromBottle = Math.min(COLD.vol - s.coldV, supply)
  if (fromBottle > 0) {
    s.coldC = (s.coldC * s.coldV + Ta * fromBottle) / (s.coldV + fromBottle)
    s.coldV += fromBottle
    s.bottleL -= fromBottle
    s.eIn += c * fromBottle * Ta
    s.bub += fromBottle * FLOW.bubblesPerL
  }
  if (s.bottleL < EPS) s.bottleL = 0

  // ---- what you see ----
  s.coldFlow = approach(s.coldFlow, dVc > 0 ? 1 : 0, FLOW.flowRate, dt)
  s.hotFlow = approach(s.hotFlow, dVh > 0 ? 1 : 0, FLOW.flowRate, dt)
  s.airIn = approach(s.airIn, fromBottle > 0 ? 1 : 0, FLOW.airRate, dt)
  s.glow = approach(s.glow, s.heaterOn ? 1 : 0, 0.15, dt)
  if (s.compOn) s.shakePhase += MODEL.shakeRate * dt
  s.time += dt
}

/** Advance by any dt using fixed sub-steps. */
export function advance(s: DispenserState, dt: number) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  for (let i = 0; i < n; i++) step(s, h)
}

/** Jump to a settled situation (tour steps must open from any state). */
export function setScene(
  s: DispenserState,
  p: {
    hotC?: number
    coldC?: number
    bottleL?: number
    ambientC?: number
    coldOpen?: boolean
    hotOpen?: boolean
    lockReleased?: boolean
    stuck?: boolean
    fuseBlown?: boolean
    /** share of the hot tank that holds water (0..1) */
    hotFillFrac?: number
  },
) {
  if (p.ambientC !== undefined) s.ambientC = clamp(p.ambientC, MODEL.ambientMin, MODEL.ambientMax)
  if (p.hotC !== undefined) s.hotC = p.hotC
  if (p.coldC !== undefined) s.coldC = p.coldC
  if (p.bottleL !== undefined) s.bottleL = clamp(p.bottleL, 0, BOTTLE.capL)
  if (p.coldOpen !== undefined) s.coldOpen = p.coldOpen
  if (p.hotOpen !== undefined) s.hotOpen = p.hotOpen
  if (p.lockReleased !== undefined) s.lockReleased = p.lockReleased
  if (p.stuck !== undefined) s.stuck = p.stuck
  s.fuseBlown = p.fuseBlown ?? false
  s.coldV = COLD.vol
  s.hotV = p.hotFillFrac !== undefined ? HOT.vol * clamp(p.hotFillFrac, 0, 1) : HOT.vol

  s.swap = false
  s.prevSwap = false
  s.prevStuck = s.stuck
  s.swapT = 0
  s.lockPos = s.lockReleased ? 1 : 0
  s.coldLever = s.coldOpen ? 1 : 0
  s.hotLever = s.hotOpen ? (s.lockReleased ? 1 : FLOW.blockedLever) : 0
  s.coldFlow = coldFlowing(s) ? 1 : 0
  s.hotFlow = hotFlowing(s) ? 1 : 0
  s.airIn = s.coldFlow || s.hotFlow ? 1 : 0
  s.bub = 0
  s.heaterOn = !s.fuseBlown && floatOk(s) && thermostatHot(false, s.hotC, s.stuck)
  s.compOn = thermostatCold(false, s.coldC)
  s.glow = s.heaterOn ? 1 : 0
  s.eHeat = s.eComp = s.eCooled = s.eLossHot = s.eGainCold = 0
  s.eIn = s.eOut = s.eSteam = 0
  s.time = 0
  s.clicks = 0
}

// ---- power flow ----
export function flowSet(s: DispenserState): Set<string> {
  const on = new Set<string>()
  if (s.heaterOn) on.add('heat')
  if (s.compOn) on.add('cool')
  return on
}

// ---- dad's line in free play (i18n key suffix) ----
export type DadKey =
  | 'fuse'
  | 'stuck'
  | 'swap'
  | 'empty'
  | 'locked'
  | 'hotPour'
  | 'coldPour'
  | 'heating'
  | 'cooling'
  | 'idle'

export function dadKey(s: DispenserState): DadKey {
  if (s.fuseBlown) return 'fuse'
  if (s.stuck) return 'stuck'
  if (s.swapT > 0) return 'swap'
  if (s.bottleL < 0.2 && (s.coldOpen || s.hotOpen)) return 'empty'
  if (s.hotOpen && s.lockPos < FLOW.lockOpenAt) return 'locked'
  if (s.hotFlow > 0.2) return 'hotPour'
  if (s.coldFlow > 0.2) return 'coldPour'
  if (s.heaterOn) return 'heating'
  if (s.compOn) return 'cooling'
  return 'idle'
}
