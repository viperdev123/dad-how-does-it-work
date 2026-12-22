// Water-heater physics (docs/mechanisms/water-heater.md §2). Pure logic: no three.js.
import { DIMS, KNOB_IDS, MODEL, PHYS, TINT, type KnobId } from './spec'

export interface HeaterState {
  // ---- inputs (controls and tour) ----
  /** how far the tap is open, % */
  tap: number
  knob: string
  /** cold water temperature, °C */
  inletTemp: number
  /** the earth leakage breaker is switched on (it drops by itself when it trips) */
  elcbOn: boolean
  /** the earth wire is connected */
  earthed: boolean
  /** an insulation fault: the element leaks into the water */
  fault: boolean
  /** the flow sensor is stuck in the "water is flowing" position (scale, dirt) */
  jammed: boolean
  /** the test button is held down */
  testHeld: boolean
  // ---- model ----
  /** L/min through the heater */
  flow: number
  /** the reed switch is closed */
  reed: boolean
  /** the bimetal thermal cut-out is open (tripped) */
  cutoutOpen: boolean
  heating: boolean
  /** electric power, W */
  power: number
  current: number
  /** water temperature in the chamber, which is also the outlet temperature, °C */
  chamberTemp: number
  /** leakage current seen by the breaker, mA */
  leakMa: number
  /** voltage on the body of the heater and the shower pipe, V */
  touchV: number
  relief: boolean
  /** clicks since the sound last asked */
  clicks: number
  /** display seconds left of the earth-wire glow after a leak trips the breaker */
  leakTimer: number
  // ---- display ----
  tapShown: number
  /** piston lift above its rest position, scene units */
  piston: number
  reedAnim: number
  discAnim: number
  glow: number
  knobAng: number
  lever: number
  testAnim: number
  reliefAnim: number
  dropPhase: number
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))

export const isKnob = (v: string): v is KnobId => (KNOB_IDS as readonly string[]).includes(v)
export const knobPower = (knob: string) => (isKnob(knob) ? PHYS.knobPower[knob] : 0)
export const maxPower = Math.max(...Object.values(PHYS.knobPower))

// ---- pure formulas ----
/** Flow through the heater, L/min. */
export const flowOf = (tap: number) => (PHYS.qMax * clamp(tap, 0, 100)) / 100
/** Temperature rise of water heated by `power` W at `flow` L/min, K: ΔT = P / (ṁ c), no losses. */
export function deltaT(power: number, flow: number) {
  if (flow <= 0) return Infinity
  return power / ((flow / 60) * PHYS.cWater)
}
/** Outlet temperature with no losses, °C. */
export const idealOutlet = (power: number, flow: number, inlet: number) =>
  inlet + deltaT(power, flow)
/** Steady chamber temperature with the heat loss to the housing, °C (before the boiling limit). */
export function steadyChamber(power: number, flow: number, inlet: number) {
  const mc = (flow / 60) * PHYS.cWater
  return (power + mc * inlet + PHYS.loss * PHYS.ambient) / (mc + PHYS.loss)
}
export const currentOf = (power: number) => power / PHYS.volts
/** Resistance of an element that draws `power` at mains voltage, Ω. */
export const resistanceOf = (power: number) =>
  power > 0 ? (PHYS.volts * PHYS.volts) / power : Infinity
/** Piston lift for a given flow: proportional up to the end stop. */
export const liftOf = (flow: number) => DIMS.sensor.stroke * clamp(flow / DIMS.sensor.qSat, 0, 1)
/** Where the reed switch sits: the piston lift at which the flow switch closes. */
export const reedLift = () => liftOf(PHYS.switchOn)

/** Current that leaks to earth and reaches the breaker, mA. */
export function leakageMa(s: Pick<HeaterState, 'elcbOn' | 'fault' | 'earthed' | 'testHeld'>) {
  if (!s.elcbOn) return 0
  const path = s.fault && s.earthed ? (1000 * PHYS.volts) / (PHYS.faultOhm + PHYS.earthOhm) : 0
  return path + (s.testHeld ? PHYS.testMa : 0)
}
/** Voltage between the body of the heater (and the water) and the floor, V. */
export function touchVolts(s: Pick<HeaterState, 'elcbOn' | 'fault' | 'earthed'>) {
  if (!s.elcbOn || !s.fault) return 0
  return s.earthed ? (PHYS.volts * PHYS.earthOhm) / (PHYS.faultOhm + PHYS.earthOhm) : PHYS.volts
}
/** Current through a person who touches a live body, mA. */
export const bodyCurrentMa = (volts: number) => (1000 * volts) / PHYS.bodyOhm

export function createState(): HeaterState {
  const s: HeaterState = {
    tap: MODEL.tapDefault,
    knob: 'high',
    inletTemp: MODEL.inletDefault,
    elcbOn: true,
    earthed: true,
    fault: false,
    jammed: false,
    testHeld: false,
    flow: 0,
    reed: false,
    cutoutOpen: false,
    heating: false,
    power: 0,
    current: 0,
    chamberTemp: PHYS.ambient,
    leakMa: 0,
    touchV: 0,
    relief: false,
    clicks: 0,
    leakTimer: 0,
    tapShown: 0,
    piston: 0,
    reedAnim: 0,
    discAnim: 0,
    glow: 0,
    knobAng: 0,
    lever: 0,
    testAnim: 0,
    reliefAnim: 0,
    dropPhase: 0,
  }
  setScene(s, {})
  return s
}

/** The heater runs only when every switch in the series circuit is closed. */
export const isHeating = (s: HeaterState) =>
  s.elcbOn && s.reed && !s.cutoutOpen && knobPower(s.knob) > 0

/** Derived values that depend only on the inputs and the switch states. */
export function evaluate(s: HeaterState) {
  s.flow = flowOf(s.tap)
  s.leakMa = leakageMa(s)
  s.touchV = touchVolts(s)
  s.heating = isHeating(s)
  s.power = s.heating ? knobPower(s.knob) : 0
  s.current = currentOf(s.power)
  s.relief = s.chamberTemp >= PHYS.reliefTemp
}

/** One thermal sub-step, dt in model seconds. */
function step(s: HeaterState, dt: number) {
  evaluate(s)
  if (s.jammed || s.flow >= PHYS.switchOn) s.reed = true
  else if (s.flow < PHYS.switchOff) s.reed = false

  evaluate(s)
  if (s.elcbOn && s.leakMa >= PHYS.elcbTripMa) {
    s.elcbOn = false
    s.clicks++
  }
  if (!s.cutoutOpen && s.chamberTemp >= PHYS.cutoutOpen) {
    s.cutoutOpen = true
    s.clicks++
  } else if (s.cutoutOpen && s.chamberTemp <= PHYS.cutoutClose) {
    s.cutoutOpen = false
    s.clicks++
  }
  evaluate(s)

  const mc = (s.flow / 60) * PHYS.cWater
  const tInf = (s.power + mc * s.inletTemp + PHYS.loss * PHYS.ambient) / (mc + PHYS.loss)
  const k = (mc + PHYS.loss) / PHYS.chamberC
  s.chamberTemp = Math.min(PHYS.boil, tInf + (s.chamberTemp - tInf) * Math.exp(-k * dt))
  evaluate(s)
}

/** Advance by any model-time dt using fixed sub-steps; `dtVis` (display seconds) drives the animation. */
export function advance(s: HeaterState, dt: number, dtVis = dt / MODEL.timeBase) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  const wasOn = s.elcbOn
  for (let i = 0; i < n; i++) step(s, h)
  if (wasOn && !s.elcbOn && s.fault && s.earthed) s.leakTimer = MODEL.leakFlash
  s.leakTimer = Math.max(0, s.leakTimer - dtVis)
  animate(s, dtVis)
}

export function animate(s: HeaterState, dtVis: number) {
  s.tapShown = approach(s.tapShown, s.tap, MODEL.rateTap, dtVis)
  const target = s.jammed ? Math.max(liftOf(s.flow), reedLift()) : liftOf(s.flow)
  s.piston = approach(s.piston, target, MODEL.ratePiston, dtVis)
  s.reedAnim = approach(s.reedAnim, s.reed ? 1 : 0, MODEL.rateReed, dtVis)
  s.discAnim = approach(s.discAnim, s.cutoutOpen ? 1 : 0, MODEL.rateDisc, dtVis)
  s.glow = approach(s.glow, s.power / maxPower, MODEL.rateGlow, dtVis)
  s.knobAng = approach(s.knobAng, knobAngle(s.knob), MODEL.rateKnob, dtVis)
  s.lever = approach(s.lever, s.elcbOn ? 0 : 1, MODEL.rateLever, dtVis)
  s.testAnim = approach(s.testAnim, s.testHeld ? 1 : 0, MODEL.rateLever, dtVis)
  s.reliefAnim = approach(s.reliefAnim, s.relief ? 1 : 0, MODEL.rateRelief, dtVis)
  s.dropPhase = (s.dropPhase + dtVis * (0.35 + s.flow / PHYS.qMax)) % 1000
}

export const knobAngle = (knob: string) => (isKnob(knob) ? DIMS.knobAngle[knob] : 0)

/** Put every animated value at its resting target. */
export function snap(s: HeaterState) {
  s.tapShown = s.tap
  s.piston = s.jammed ? Math.max(liftOf(s.flow), reedLift()) : liftOf(s.flow)
  s.reedAnim = s.reed ? 1 : 0
  s.discAnim = s.cutoutOpen ? 1 : 0
  s.glow = s.power / maxPower
  s.knobAng = knobAngle(s.knob)
  s.lever = s.elcbOn ? 0 : 1
  s.testAnim = s.testHeld ? 1 : 0
  s.reliefAnim = s.relief ? 1 : 0
}

export interface ScenePatch {
  tap?: number
  knob?: string
  inletTemp?: number
  elcbOn?: boolean
  earthed?: boolean
  fault?: boolean
  jammed?: boolean
  testHeld?: boolean
}

/** Jump to a settled situation (tour steps must open from any state). Water starts at its steady temperature. */
export function setScene(s: HeaterState, p: ScenePatch) {
  if (p.tap !== undefined) s.tap = clamp(p.tap, 0, 100)
  if (p.knob !== undefined && isKnob(p.knob)) s.knob = p.knob
  if (p.inletTemp !== undefined) s.inletTemp = clamp(p.inletTemp, MODEL.inletMin, MODEL.inletMax)
  if (p.elcbOn !== undefined) s.elcbOn = p.elcbOn
  if (p.earthed !== undefined) s.earthed = p.earthed
  if (p.fault !== undefined) s.fault = p.fault
  if (p.jammed !== undefined) s.jammed = p.jammed
  if (p.testHeld !== undefined) s.testHeld = p.testHeld
  s.flow = flowOf(s.tap)
  s.reed = s.jammed || s.flow >= PHYS.switchOn
  s.cutoutOpen = false
  s.leakTimer = 0
  s.clicks = 0
  s.chamberTemp = PHYS.ambient
  evaluate(s)
  if (s.flow > 0) s.chamberTemp = Math.min(PHYS.boil, steadyChamber(s.power, s.flow, s.inletTemp))
  evaluate(s)
  snap(s)
}

// ---- readouts ----
/** Outlet temperature, or null when no water comes out. */
export const outletTemp = (s: HeaterState) => (s.flow > 0 ? s.chamberTemp : null)
export const riseK = (s: HeaterState) => (s.flow > 0 ? s.chamberTemp - s.inletTemp : 0)
export const elementOhm = (s: HeaterState) => resistanceOf(knobPower(s.knob))

// ---- colours: signed temperature tint of each part, −1 (cold) … +1 (hot) ----
export type HeatId =
  | 'inlet-pipe'
  | 'connecting-pipe'
  | 'heating-chamber'
  | 'chamber-water'
  | 'outlet-pipe'
  | 'water-drops'

export const HEAT_IDS: HeatId[] = [
  'inlet-pipe',
  'connecting-pipe',
  'heating-chamber',
  'chamber-water',
  'outlet-pipe',
  'water-drops',
]

/** Signed tint for a surface `dev` kelvin above (+) or below (−) its neutral temperature. */
export const tintOf = (dev: number) =>
  dev >= 0 ? clamp(dev / TINT.hotSpan, 0, 1) : -clamp(-dev / TINT.coldSpan, 0, 1)

export function heatMap(s: HeaterState): Record<HeatId, number> {
  const water = tintOf(s.chamberTemp - TINT.waterNeutral)
  const wet = Math.min(1, s.flow / 0.5)
  const hot = tintOf(s.chamberTemp - PHYS.ambient)
  return {
    'inlet-pipe': tintOf(s.inletTemp - TINT.waterNeutral) * wet,
    'connecting-pipe': tintOf(s.inletTemp - TINT.waterNeutral) * wet,
    'heating-chamber': hot,
    'chamber-water': water,
    'outlet-pipe': hot * wet,
    'water-drops': clamp(water * 2, -1, 1),
  }
}

// ---- power flow ----
export function flowSet(s: HeaterState): Set<string> {
  const on = new Set<string>()
  if (s.flow > 0) on.add('water')
  if (s.heating) on.add('power')
  if (s.leakTimer > 0) on.add('earth')
  return on
}

// ---- dad's line in free play (i18n key suffix) and the status chips ----
export type DadKey =
  'danger' | 'tripped' | 'cutout' | 'jam' | 'closed' | 'cold' | 'lowflow' | 'scald' | 'heating'

export function dadKey(s: HeaterState): DadKey {
  if (s.touchV >= PHYS.safeTouchV) return 'danger'
  if (!s.elcbOn) return 'tripped'
  if (s.cutoutOpen) return 'cutout'
  if (s.jammed && s.flow < PHYS.switchOn && s.heating) return 'jam'
  if (s.flow <= 0) return 'closed'
  if (knobPower(s.knob) <= 0) return 'cold'
  if (!s.reed) return 'lowflow'
  return s.chamberTemp >= PHYS.scaldTemp ? 'scald' : 'heating'
}
