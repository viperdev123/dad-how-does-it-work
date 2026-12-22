// Air-conditioner physics (docs/mechanisms/air-conditioner.md §2). Pure logic: no three.js.
import { MODEL, PHYS, TINT } from './spec'

export interface AcState {
  power: boolean
  /** thermostat target, °C */
  setTemp: number
  /** outdoor air, °C */
  outTemp: number
  /** indoor fan step: '1' | '2' | '3' */
  fan: string
  /** room air, °C */
  roomTemp: number
  /** the thermostat wants the compressor running */
  compOn: boolean
  /** s since the compressor last stopped */
  offTime: number
  /** 0..1 compressor speed, ramps with the start and stop (model time) */
  run: number
  /** 0..1 fan speeds for the display */
  fanIn: number
  fanOut: number
  // ---- computed by evaluate() ----
  qCool: number
  qHot: number
  wElec: number
  cop: number
  tEvap: number
  tCond: number
  /** electric energy used by the compressor so far, kWh */
  energyKwh: number
  // ---- display ----
  angBlower: number
  angFanOut: number
  angComp: number
  swing: number
  /** relay clicks since the sound last asked */
  clicks: number
}

export function createState(): AcState {
  const s: AcState = {
    power: true,
    setTemp: MODEL.setDefault,
    outTemp: MODEL.outDefault,
    fan: '2',
    roomTemp: MODEL.roomDefault,
    compOn: false,
    offTime: PHYS.minOff,
    run: 0,
    fanIn: 0,
    fanOut: 0,
    qCool: 0,
    qHot: 0,
    wElec: 0,
    cop: 0,
    tEvap: MODEL.roomDefault,
    tCond: MODEL.outDefault,
    energyKwh: 0,
    angBlower: 0,
    angFanOut: 0,
    angComp: 0,
    swing: 0,
    clicks: 0,
  }
  evaluate(s)
  return s
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))
export const toKelvin = (c: number) => c + 273.15
export const fanFactor = (fan: string) => PHYS.fanFactor[fan] ?? PHYS.fanFactor['2']

// ---- the refrigerant cycle ----
/** Carnot-fraction COP of a cooling cycle between evaporating and condensing temperatures (°C in). */
export function copOf(tEvap: number, tCond: number) {
  const lift = Math.max(PHYS.minLift, tCond - tEvap)
  return (PHYS.eta * toKelvin(tEvap)) / lift
}
/** Saturation pressure of the refrigerant, bar absolute. */
export const psat = (tC: number) => Math.exp(PHYS.psatA - PHYS.psatB / toKelvin(tC))

export interface Cycle {
  /** heat taken from the room, W */
  qCool: number
  /** heat given to the outdoor air, W */
  qHot: number
  /** compressor electric power, W */
  w: number
  cop: number
  tEvap: number
  tCond: number
}

const IDLE = (tRoom: number, tOut: number): Cycle => ({
  qCool: 0,
  qHot: 0,
  w: 0,
  cop: 0,
  tEvap: tRoom,
  tCond: tOut,
})

/**
 * Steady state of the vapour-compression cycle at compressor speed `speed` (0..1).
 * The coils need a temperature difference to move heat: the evaporator sits below the room air and
 * the condenser above the outdoor air, and the compressor's capacity depends on both. Solved by iteration.
 */
export function cycle(tRoom: number, tOut: number, fan: number, speed = 1): Cycle {
  if (speed < 0.02) return IDLE(tRoom, tOut)
  const uaE = PHYS.uaEvap * fan
  let qc = speed * PHYS.qNom
  let tc = tOut + 12
  for (let i = 0; i < 40; i++) {
    const te = Math.max(PHYS.teMin, tRoom - qc / uaE)
    const cop = copOf(te, tc)
    tc = Math.min(PHYS.tcMax, tOut + (qc * (1 + 1 / cop)) / PHYS.uaCond)
    const cap =
      speed *
      PHYS.qNom *
      Math.max(0.2, 1 + PHYS.kTe * (te - PHYS.teRef)) *
      Math.max(0.2, 1 - PHYS.kTc * (tc - PHYS.tcRef))
    qc += 0.6 * (cap - qc)
  }
  const te = Math.max(PHYS.teMin, tRoom - qc / uaE)
  const cop = copOf(te, tc)
  const w = qc / cop
  return { qCool: qc, qHot: qc + w, w, cop, tEvap: te, tCond: tc }
}

/** Temperatures around the loop, °C (detail mode, and the colours). */
export interface Stages {
  /** gas leaving the evaporator, slightly superheated */
  suction: number
  /** gas leaving the compressor */
  discharge: number
  /** liquid leaving the condenser, slightly subcooled */
  liquid: number
  /** cold mixture after the expansion valve */
  valveOut: number
  low: number
  high: number
}

export function stages(tEvap: number, tCond: number): Stages {
  const low = psat(tEvap)
  const high = psat(Math.max(tCond, tEvap))
  const t1 = toKelvin(tEvap + PHYS.superheat)
  const ratio = Math.max(1, high / low)
  const ideal = t1 * Math.pow(ratio, (PHYS.gamma - 1) / PHYS.gamma)
  const discharge = t1 + (ideal - t1) / PHYS.etaIs - 273.15
  return {
    suction: tEvap + PHYS.superheat,
    discharge,
    liquid: tCond - PHYS.subcool,
    valveOut: tEvap,
    low,
    high,
  }
}

// ---- the thermostat and the room ----
export type CompStatus = 'off' | 'running' | 'standby' | 'wait'

export function compStatus(s: AcState): CompStatus {
  if (!s.power) return 'off'
  if (s.compOn) return 'running'
  return s.roomTemp >= s.setTemp + PHYS.hyst && s.offTime < PHYS.minOff ? 'wait' : 'standby'
}

function setComp(s: AcState, on: boolean) {
  if (s.compOn === on) return
  s.compOn = on
  if (!on) s.offTime = 0
  s.clicks++
}

/** Recompute the cycle numbers from the current state. */
export function evaluate(s: AcState) {
  const c = cycle(s.roomTemp, s.outTemp, fanFactor(s.fan), s.run)
  s.qCool = c.qCool
  s.qHot = c.qHot
  s.wElec = c.w
  s.cop = c.cop
  s.tEvap = c.tEvap
  s.tCond = c.tCond
}

/** One physics step. Keep dt <= MODEL.maxStep (use `advance` for larger steps). dt in model seconds. */
export function step(s: AcState, dt: number) {
  // thermostat with hysteresis
  if (!s.power) setComp(s, false)
  else if (s.compOn) {
    if (s.roomTemp <= s.setTemp - PHYS.hyst) setComp(s, false)
  } else {
    s.offTime += dt
    if (s.roomTemp >= s.setTemp + PHYS.hyst && s.offTime >= PHYS.minOff) setComp(s, true)
  }
  s.run = approach(s.run, s.compOn ? 1 : 0, 1 / MODEL.runTau, dt)
  if (s.run < 0.005 && !s.compOn) s.run = 0
  evaluate(s)

  // first-order room: leaks and internal gains in, the evaporator takes heat out
  const gain = PHYS.uaEnv * (s.outTemp - s.roomTemp) + PHYS.qInt
  s.roomTemp += ((gain - s.qCool) / PHYS.roomC) * dt
  s.energyKwh += (s.wElec * dt) / 3.6e6
}

/** Advance by any model-time dt using fixed sub-steps; `dtVis` (display seconds) drives the spin. */
export function advance(s: AcState, dt: number, dtVis = dt / MODEL.timeBase) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  for (let i = 0; i < n; i++) step(s, h)
  s.fanIn = approach(s.fanIn, s.power ? 1 : 0, MODEL.fanRate, dtVis)
  s.fanOut = approach(s.fanOut, s.run, MODEL.fanRate, dtVis)
  const fanSpin = s.fanIn * (0.5 + 0.5 * fanFactor(s.fan))
  s.angBlower += fanSpin * MODEL.wBlower * dtVis
  s.angFanOut += s.fanOut * MODEL.wFanOut * dtVis
  s.angComp += s.run * MODEL.wComp * dtVis
  s.swing += s.fanIn * MODEL.wSwing * dtVis
}

/** Jump to a settled situation (tour steps must open from any state). */
export function setScene(
  s: AcState,
  p: {
    power?: boolean
    setTemp?: number
    outTemp?: number
    fan?: string
    roomTemp?: number
    compOn?: boolean
  },
) {
  if (p.power !== undefined) s.power = p.power
  if (p.setTemp !== undefined) s.setTemp = p.setTemp
  if (p.outTemp !== undefined) s.outTemp = p.outTemp
  if (p.fan !== undefined && p.fan in PHYS.fanFactor) s.fan = p.fan
  if (p.roomTemp !== undefined) s.roomTemp = p.roomTemp
  if (p.compOn !== undefined) {
    s.compOn = p.compOn && s.power
    s.run = s.compOn ? 1 : 0
    s.offTime = s.compOn ? 0 : PHYS.minOff
  }
  s.fanIn = s.power ? 1 : 0
  s.fanOut = s.run
  evaluate(s)
}

// ---- readouts ----
export const qCoolKw = (s: AcState) => s.qCool / 1000
export const qHotKw = (s: AcState) => s.qHot / 1000
export const wElecKw = (s: AcState) => s.wElec / 1000
/** best possible COP between the same two temperatures (a cycle with eta = 1) */
export const carnotCop = (s: AcState) =>
  toKelvin(s.tEvap) / Math.max(PHYS.minLift, s.tCond - s.tEvap)
export const stagesOf = (s: AcState) => stages(s.tEvap, s.tCond)

// ---- colours: signed temperature tint of each part, −1 (cold) … +1 (hot) ----
export type HeatId =
  | 'evaporator-coil'
  | 'condenser-coil'
  | 'compressor'
  | 'suction-line'
  | 'discharge-line'
  | 'liquid-line'
  | 'expansion-valve'

export const HEAT_IDS: HeatId[] = [
  'evaporator-coil',
  'condenser-coil',
  'compressor',
  'suction-line',
  'discharge-line',
  'liquid-line',
  'expansion-valve',
]

/** Signed tint for a surface `dev` kelvin above (+) or below (−) the air around it. */
export const tintOf = (dev: number) =>
  dev >= 0 ? clamp(dev / TINT.hotSpan, 0, 1) : -clamp(-dev / TINT.coldSpan, 0, 1)

export function heatMap(s: AcState): Record<HeatId, number> {
  const st = stages(s.tEvap, s.tCond)
  const hot = (t: number) => tintOf((t - s.outTemp) * s.run)
  const cold = (t: number) => tintOf((t - s.roomTemp) * Math.min(1, s.run * 4))
  return {
    'evaporator-coil': cold(s.tEvap),
    'suction-line': cold(st.suction),
    'expansion-valve': cold(st.valveOut),
    'condenser-coil': hot(s.tCond),
    'discharge-line': hot(st.discharge),
    'liquid-line': hot(st.liquid),
    compressor: hot((st.discharge + st.suction) / 2),
  }
}

// ---- power flow (docs §3) ----
export function flowSet(s: AcState): Set<string> {
  const on = new Set<string>()
  if (s.run > 0.05) {
    for (const id of ['evap', 'suction', 'discharge', 'cond', 'liquid', 'valve', 'power'])
      on.add(id)
  }
  return on
}

// ---- dad's line in free play (i18n key suffix) ----
export type DadKey = 'off' | 'cooling' | 'hotday' | 'idle' | 'wait'

export function dadKey(s: AcState): DadKey {
  if (!s.power) return 'off'
  if (s.compOn) return s.outTemp >= 40 ? 'hotday' : 'cooling'
  return compStatus(s) === 'wait' ? 'wait' : 'idle'
}
