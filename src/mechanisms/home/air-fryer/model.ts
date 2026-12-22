// Air fryer physics (docs/mechanisms/air-fryer.md §2). Pure logic: no three.js.
import { MODEL, PHYS } from './spec'

export interface FryerState {
  /** the user pressed start (stays true while the basket is out: the timer just waits) */
  running: boolean
  /** thermostat setting, °C */
  setC: number
  /** timer setting, minutes */
  timerMin: number
  /** the user's basket switch */
  basketIn: boolean
  /** 0 = home, 1 = fully pulled out (follows basketIn smoothly) */
  basketPos: number
  /** 0..1 of full speed */
  fan: number
  /** chamber air temperature, °C */
  airC: number
  /** heating element temperature, °C */
  coilC: number
  /** food surface layer, °C */
  surfC: number
  /** food core, °C */
  coreC: number
  /** free water still on the food surface, kg */
  moisture: number
  /** 0..1 how browned the surface is */
  brown: number
  elementOn: boolean
  /** timer left, s (0 = not counting) */
  timeLeft: number
  /** the timer ran out (until the next start) */
  finished: boolean
  /** a start has been seen: used to detect the press and the cancel */
  armed: boolean
  /** 0..1 the bell, fading */
  ding: number
  /** spin of the fan for display, rad */
  angle: number
  /** energy ledger since the last reset, J */
  eIn: number
  eLoss: number
  eFood: number
  eEvap: number
  /** latent heat flow now, W */
  evapW: number
  /** thermostat switchings counted since the last reset (clicks for the sound) */
  clicks: number
}

export function createState(): FryerState {
  return {
    running: false,
    setC: MODEL.tempDefault,
    timerMin: MODEL.timerDefault,
    basketIn: true,
    basketPos: 0,
    fan: 0,
    airC: PHYS.ambientC,
    coilC: PHYS.ambientC,
    surfC: PHYS.ambientC,
    coreC: PHYS.ambientC,
    moisture: PHYS.moisture0,
    brown: 0,
    elementOn: false,
    timeLeft: 0,
    finished: false,
    armed: false,
    ding: 0,
    angle: 0,
    eIn: 0,
    eLoss: 0,
    eFood: 0,
    eEvap: 0,
    evapW: 0,
    clicks: 0,
  }
}

export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

// ---- derived quantities ----

/** convection coefficient, W/(m²·K): the faster the air moves, the thinner the cool layer on the food */
export const hCoef = (fan: number) =>
  PHYS.hNatural + (PHYS.hForced - PHYS.hNatural) * Math.pow(clamp(fan, 0, 1), 0.8)
export const hAW = (fan: number) => hCoef(fan) * PHYS.foodArea
/** the safety switch is closed only while the basket is home */
export const switchClosed = (s: FryerState) => s.basketPos < MODEL.switchClosedBelow
/** power reaches the fan and the element: started, basket home, timer not out */
export const powered = (s: FryerState) => s.running && switchClosed(s) && s.timeLeft > 0

/** thermostat with hysteresis: switches on below set − hyst, off above set + hyst, otherwise keeps its state */
export function thermostat(on: boolean, airC: number, setC: number, power: boolean) {
  if (!power) return false
  if (airC < setC - PHYS.hyst) return true
  if (airC > setC + PHYS.hyst) return false
  return on
}

/** browning rate (1/s) at surface temperature T: nothing below 150 °C, full above 200 °C */
export function brownRate(T: number) {
  const k = clamp((T - PHYS.brownStartC) / (PHYS.brownFullC - PHYS.brownStartC), 0, 1.2)
  return k / PHYS.brownTau
}

/** 0..1 how much of the surface water has boiled off */
export const dryness = (s: FryerState) => 1 - s.moisture / PHYS.moisture0
/** 0..1: half dryness, half browning (both only ever grow) */
export const doneness = (s: FryerState) =>
  MODEL.dryWeight * dryness(s) + (1 - MODEL.dryWeight) * s.brown
/** 0..1 how brightly the element glows */
export const glow = (s: FryerState) =>
  clamp((s.coilC - MODEL.glowStartC) / (MODEL.glowFullC - MODEL.glowStartC), 0, 1)
export const timerSeconds = (s: FryerState) =>
  s.armed || s.timeLeft > 0 ? s.timeLeft : s.timerMin * 60
/** average electrical power now, W */
export const elementPower = (s: FryerState) => (s.elementOn ? PHYS.elementW : 0)
export const energyWh = (s: FryerState) => s.eIn / 3600

/** One physics step. Keep dt <= MODEL.maxStep (use `advance` for larger steps). */
export function step(s: FryerState, dt: number) {
  // the basket slides
  s.basketPos = approach(s.basketPos, s.basketIn ? 0 : 1, PHYS.basketRate, dt)

  // pressing start / cancelling
  if (s.running && !s.armed) {
    s.armed = true
    s.finished = false
    if (s.timeLeft <= 0) s.timeLeft = s.timerMin * 60
  } else if (!s.running && s.armed) {
    s.armed = false
    s.timeLeft = 0
  }

  const power = powered(s)
  const wasOn = s.elementOn
  s.elementOn = thermostat(s.elementOn, s.airC, s.setC, power)
  if (s.elementOn !== wasOn) s.clicks++
  s.fan = approach(s.fan, power ? 1 : 0, PHYS.fanRate, dt)

  // heat flows, all from the state at the start of the step so the ledger balances exactly
  const P = s.elementOn ? PHYS.elementW : 0
  const loss = (PHYS.lossBase + PHYS.lossOpen * s.basketPos) * (s.airC - PHYS.ambientC)
  const qFood = hAW(s.fan) * (s.airC - s.surfC)
  const qCond = PHYS.condK * (s.surfC - s.coreC)

  s.airC += ((P - loss - qFood) / PHYS.airHeatCap) * dt
  let ts = s.surfC + ((qFood - qCond) / PHYS.surfaceCap) * dt
  s.coreC += (qCond / PHYS.coreCap) * dt

  // while the surface is wet, anything above boiling point goes into turning water to steam
  let evap = 0
  if (s.moisture > 0 && ts > PHYS.boilC) {
    evap = Math.min(((ts - PHYS.boilC) * PHYS.surfaceCap) / PHYS.latent, s.moisture)
    ts -= (evap * PHYS.latent) / PHYS.surfaceCap
    s.moisture -= evap
  }
  s.surfC = ts
  s.eIn += P * dt
  s.eLoss += loss * dt
  s.eFood += qFood * dt
  s.eEvap += evap * PHYS.latent
  s.evapW = (evap * PHYS.latent) / dt

  s.brown += brownRate(s.surfC) * (1 - s.brown) * dt

  const coilTarget = s.airC + (s.elementOn ? PHYS.coilRiseK * (1 - PHYS.coilFanCooling * s.fan) : 0)
  s.coilC = approach(s.coilC, coilTarget, PHYS.coilRate, dt)

  // timer
  if (power) {
    s.timeLeft -= dt
    if (s.timeLeft <= 0) {
      s.timeLeft = 0
      s.running = false
      s.armed = false
      s.finished = true
      s.ding = 1
    }
  }
  s.ding = Math.max(0, s.ding - MODEL.dingDecay * dt)
  s.angle += s.fan * MODEL.fanSpin * dt
}

/** Advance by any dt using fixed sub-steps. */
export function advance(s: FryerState, dt: number) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  for (let i = 0; i < n; i++) step(s, h)
}

/** Jump to a settled situation (tour steps must open from any state). */
export function setScene(
  s: FryerState,
  p: {
    running?: boolean
    setC?: number
    timerMin?: number
    basketIn?: boolean
    airC?: number
    foodC?: number
    dry?: number
    brown?: number
  },
) {
  if (p.setC !== undefined) s.setC = p.setC
  if (p.timerMin !== undefined) s.timerMin = p.timerMin
  if (p.basketIn !== undefined) {
    s.basketIn = p.basketIn
    s.basketPos = p.basketIn ? 0 : 1
  }
  if (p.running !== undefined) s.running = p.running
  if (p.airC !== undefined) s.airC = p.airC
  if (p.foodC !== undefined) {
    s.surfC = p.foodC
    s.coreC = p.foodC
  }
  if (p.dry !== undefined) s.moisture = PHYS.moisture0 * (1 - clamp(p.dry, 0, 1))
  if (p.brown !== undefined) s.brown = clamp(p.brown, 0, 1)

  s.armed = s.running
  s.finished = false
  s.timeLeft = s.running ? s.timerMin * 60 : 0
  s.ding = 0
  s.evapW = 0
  s.eIn = s.eLoss = s.eFood = s.eEvap = 0
  const power = powered(s)
  s.elementOn = thermostat(false, s.airC, s.setC, power)
  s.fan = power ? 1 : 0
  s.coilC = s.airC + (s.elementOn ? PHYS.coilRiseK * (1 - PHYS.coilFanCooling * s.fan) : 0)
}

// ---- power flow ----
export function flowSet(s: FryerState): Set<string> {
  const on = new Set<string>()
  if (s.elementOn) on.add('heat')
  if (s.fan > 0.15) on.add('air')
  return on
}

// ---- dad's line in free play (i18n key suffix) ----
export type DadKey = 'rest' | 'cooling' | 'out' | 'done' | 'preheat' | 'hold' | 'steam' | 'brown'

export function dadKey(s: FryerState): DadKey {
  if (s.running && s.basketPos > MODEL.switchClosedBelow) return 'out'
  if (s.finished && !s.running) return 'done'
  if (s.running) {
    if (s.brown > 0.05) return 'brown'
    if (s.moisture > 0 && s.surfC >= PHYS.boilC - 5) return 'steam'
    if (s.setC - s.airC > 2 * PHYS.hyst) return 'preheat'
    return 'hold'
  }
  return s.airC > MODEL.coolAirC ? 'cooling' : 'rest'
}
