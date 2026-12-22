// Oscillometric blood-pressure monitor (docs/mechanisms/blood-pressure-monitor.md §2).
// Pure logic: no three.js. Pressures in mmHg, time in seconds.
import { DEVICE, MODEL, PHYS } from './spec'

export type Phase = 'idle' | 'inflate' | 'hold' | 'deflate' | 'release' | 'done'
export type Regime = 'occluded' | 'turbulent' | 'free'

export interface MeasureResult {
  sys: number
  dia: number
  map: number
  pulse: number
}

export interface BpState {
  // the "patient": true values
  sbp: number
  dbp: number
  hr: number
  /** how snug the cuff is, % */
  tight: number
  /** the user pressed start (the device clears it when it is done) */
  running: boolean
  armed: boolean
  phase: Phase
  /** time in the current phase, s */
  phaseT: number
  /** mean pressure in the cuff, mmHg */
  pBase: number
  /** the pulse riding on it, mmHg */
  osc: number
  /** what the sensor sees: pBase + osc */
  pCuff: number
  /** where we are in the heart beat, 0..1 */
  phi: number
  /** arterial pressure right now */
  pa: number
  /** 0 = artery squeezed shut, 1 = wide open */
  open: number
  /** blood speed factor now, 0..1 */
  flow: number
  /** distance travelled by the blood, scene units (wraps in the drawing) */
  flowPos: number
  /** 0..1 how turbulent the flow is now */
  turb: number
  /** the pump stops here */
  targetP: number
  /** recorded beats: mean cuff pressure, pulse height and time since the start of the bleed */
  beatsP: number[]
  beatsA: number[]
  beatsT: number[]
  // accumulators of the beat being measured
  beatValid: boolean
  beatMax: number
  beatMin: number
  beatPMax: number
  beatPMin: number
  result: MeasureResult | null
  /** the device finished and could not find the pressures */
  error: boolean
  /** a measurement ended (with a result or an error) and is being released */
  finished: boolean
  // moving parts and sounds
  pump: number
  valve: number
  crank: number
  thumps: number
  flash: number
  ding: number
  /** time spent bleeding, s */
  tBleed: number
}

export function createState(): BpState {
  return {
    sbp: MODEL.sbpDefault,
    dbp: MODEL.dbpDefault,
    hr: MODEL.hrDefault,
    tight: MODEL.tightDefault,
    running: false,
    armed: false,
    phase: 'idle',
    phaseT: 0,
    pBase: 0,
    osc: 0,
    pCuff: 0,
    phi: 0,
    pa: MODEL.dbpDefault,
    open: 1,
    flow: 1,
    flowPos: 0,
    turb: 0,
    targetP: 0,
    beatsP: [],
    beatsA: [],
    beatsT: [],
    beatValid: false,
    beatMax: -Infinity,
    beatMin: Infinity,
    beatPMax: 0,
    beatPMin: 0,
    result: null,
    error: false,
    finished: false,
    pump: 0,
    valve: 0,
    crank: 0,
    thumps: 0,
    flash: 0,
    ding: 0,
    tBleed: 0,
  }
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const approach = (v: number, t: number, rate: number, dt: number) =>
  v + (t - v) * (1 - Math.exp(-rate * dt))

// ---- the patient and the artery ----

/** mean arterial pressure */
export const mapOf = (sbp: number, dbp: number) => (sbp + 2 * dbp) / 3

/** share of cuff pressure that reaches the artery: a loose cuff wastes some of it */
export const pressureGain = (tight: number) => 1 - PHYS.looseLoss * (1 - clamp(tight, 0, 100) / 100)
/** how well the pulses reach the sensor */
export const coupling = (tight: number) =>
  PHYS.couplingBase + PHYS.couplingGain * (clamp(tight, 0, 100) / 100)

const sqrtLn = (r: number) => Math.sqrt(2 * Math.log(1 / r))
/** width of the bell on each side of MAP, chosen so it passes the fixed ratios at SBP and DBP */
export function bell(sbp: number, dbp: number) {
  const map = mapOf(sbp, dbp)
  return { map, up: (sbp - map) / sqrtLn(PHYS.ratioSys), lo: (map - dbp) / sqrtLn(PHYS.ratioDia) }
}

/** The envelope: pulse height (0..1 of the maximum) against the pressure the artery feels. */
export function envelope(pEff: number, sbp: number, dbp: number) {
  const { map, up, lo } = bell(sbp, dbp)
  const d = pEff - map
  const sigma = d >= 0 ? up : lo
  return Math.exp(-0.5 * (d / sigma) ** 2)
}

/** Pulse height on the cuff pressure (mmHg, peak to peak) when the cuff pressure is `p`. */
export function amplitudeAt(p: number, s: Pick<BpState, 'sbp' | 'dbp' | 'tight'>) {
  const quiet = clamp(p / PHYS.emptyBand, 0, 1)
  return PHYS.amp0 * coupling(s.tight) * envelope(p * pressureGain(s.tight), s.sbp, s.dbp) * quiet
}

/** one beat, 0 = start of the push of blood, a quick rise and a slow fall */
export const beatShape = (phi: number) =>
  Math.sin(Math.PI * Math.pow(clamp(phi, 0, 1), PHYS.beatK)) ** 2

const meanOf = (f: (x: number) => number, n = 4000) => {
  let sum = 0
  for (let i = 0; i < n; i++) sum += f((i + 0.5) / n)
  return sum / n
}
const SHAPE_MEAN = meanOf(beatShape)
/** the pulse on the cuff has no average: the base pressure is the mean */
export const beatOsc = (phi: number) => beatShape(phi) - SHAPE_MEAN

/** exponent that makes the arterial wave average one third of the pulse pressure (so the mean is MAP) */
const GAMMA = (() => {
  let lo = 0.2
  let hi = 12
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (meanOf((x) => Math.pow(beatShape(x), mid)) > 1 / 3) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
})()
export const arterialShape = (phi: number) => Math.pow(beatShape(phi), GAMMA)
export const arterialPressure = (phi: number, sbp: number, dbp: number) =>
  dbp + (sbp - dbp) * arterialShape(phi)

/** How open the artery is: 1 when the blood pushes harder than the cuff, 0 when the cuff wins. */
export const arteryOpen = (pa: number, pEff: number) =>
  1 / (1 + Math.exp(-(pa - pEff) / (PHYS.openBand / 2)))

export function regimeOf(pEff: number, sbp: number, dbp: number): Regime {
  if (pEff >= sbp) return 'occluded'
  if (pEff >= dbp) return 'turbulent'
  return 'free'
}
export const regimeNow = (s: BpState) => regimeOf(s.pBase * pressureGain(s.tight), s.sbp, s.dbp)

// ---- the algorithm in the microcontroller ----

/** Top of the envelope, by a parabola through the highest beat and its neighbours. */
function peakOf(p: number[], a: number[], i: number) {
  if (i <= 0 || i >= a.length - 1) return { p: p[i], a: a[i] }
  const [x0, x1, x2] = [p[i - 1], p[i], p[i + 1]]
  const [y0, y1, y2] = [a[i - 1], a[i], a[i + 1]]
  const f01 = (y1 - y0) / (x1 - x0)
  const f12 = (y2 - y1) / (x2 - x1)
  const f2 = (f12 - f01) / (x2 - x0)
  if (!(f2 < 0)) return { p: x1, a: y1 }
  const x = (x0 + x1 - f01 / f2) / 2
  if (x < Math.min(x0, x2) || x > Math.max(x0, x2)) return { p: x1, a: y1 }
  const y = y0 + f01 * (x - x0) + f2 * (x - x0) * (x - x1)
  return { p: x, a: Math.max(y, y1) }
}

/** The fixed-ratio oscillometric method on the recorded beats (time order: pressure falls). */
export function computeResult(
  p: readonly number[],
  a: readonly number[],
  t: readonly number[],
): MeasureResult | null {
  const n = a.length
  if (n < 5) return null
  let idx = 0
  for (let i = 1; i < n; i++) if (a[i] > a[idx]) idx = i
  const top = peakOf(p as number[], a as number[], idx)
  const thrSys = PHYS.ratioSys * top.a
  const thrDia = PHYS.ratioDia * top.a

  let sys: number | null = null
  for (let i = idx - 1; i >= 0; i--) {
    if (a[i] < thrSys) {
      const f = (thrSys - a[i]) / (a[i + 1] - a[i])
      sys = p[i] + f * (p[i + 1] - p[i])
      break
    }
  }
  let dia: number | null = null
  for (let j = idx + 1; j < n; j++) {
    if (a[j] < thrDia) {
      const f = (a[j - 1] - thrDia) / (a[j - 1] - a[j])
      dia = p[j - 1] + f * (p[j] - p[j - 1])
      break
    }
  }
  if (sys === null || dia === null) return null
  const span = t[n - 1] - t[0]
  const pulse = span > 0 ? (60 * (n - 1)) / span : 0
  return { sys, dia, map: top.p, pulse }
}

// ---- the device ----

/** a text row of the 7-segment screen: three characters wide */
export function displayRows(s: BpState): [string, string, string] {
  const fmt = (v: number) => String(Math.round(clamp(v, 0, 999))).padStart(3, ' ')
  if (s.finished && s.result) return [fmt(s.result.sys), fmt(s.result.dia), fmt(s.result.pulse)]
  if (s.finished && s.error) return ['Err', '   ', '   ']
  if (s.phase === 'idle') return ['---', '---', '---']
  return [fmt(s.pCuff), '   ', '   ']
}

/** bits a..g of a 7-segment character: a top, b top-right, c bottom-right, d bottom, e bottom-left, f top-left, g middle */
const SEGMENTS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g',
  E: 'adefg',
  r: 'eg',
  ' ': '',
}
export const SEGMENT_ORDER = 'abcdefg'
export const segmentsOf = (ch: string): boolean[] =>
  [...SEGMENT_ORDER].map((c) => (SEGMENTS[ch] ?? '').includes(c))

function resetBeat(s: BpState) {
  s.beatMax = -Infinity
  s.beatMin = Infinity
  s.beatPMax = 0
  s.beatPMin = 0
}

function clearRecord(s: BpState) {
  s.beatsP.length = 0
  s.beatsA.length = 0
  s.beatsT.length = 0
  s.beatValid = false
  resetBeat(s)
  s.tBleed = 0
}

function startMeasurement(s: BpState) {
  clearRecord(s)
  s.result = null
  s.error = false
  s.finished = false
  s.targetP = s.sbp + DEVICE.targetMargin
  s.phase = 'inflate'
  s.phaseT = 0
}

function finishMeasurement(s: BpState) {
  s.result = computeResult(s.beatsP, s.beatsA, s.beatsT)
  s.error = s.result === null
  s.finished = true
  s.running = false
  s.armed = false
  s.ding = 1
  s.phase = 'release'
  s.phaseT = 0
}

/** a beat is complete: store it, and decide whether the device has seen enough */
function endOfBeat(s: BpState) {
  const regime = regimeNow(s)
  s.flash = 1
  if (regime === 'turbulent') s.thumps++
  if (s.phase !== 'deflate') return
  if (s.beatValid && Number.isFinite(s.beatMax)) {
    const m = SHAPE_MEAN
    s.beatsA.push(s.beatMax - s.beatMin)
    s.beatsP.push(s.beatPMax * (1 - m) + s.beatPMin * m)
    s.beatsT.push(s.tBleed)
    if (s.beatsA.length > DEVICE.maxBeats) {
      s.beatsA.shift()
      s.beatsP.shift()
      s.beatsT.shift()
    }
    const n = s.beatsA.length
    let idx = 0
    for (let i = 1; i < n; i++) if (s.beatsA[i] > s.beatsA[idx]) idx = i
    const top = s.beatsA[idx]
    if (top >= DEVICE.minAmp && idx <= n - 3 && s.beatsA[n - 1] < DEVICE.endRatio * top) {
      finishMeasurement(s)
    }
  }
  s.beatValid = true
  resetBeat(s)
}

/** One physics step. Keep dt <= MODEL.maxStep (use `advance` for larger steps). */
export function step(s: BpState, dt: number) {
  s.dbp = Math.min(s.dbp, s.sbp - PHYS.minPulsePressure)

  // pressing start / cancelling
  if (s.running && !s.armed) {
    s.armed = true
    startMeasurement(s)
  } else if (!s.running && s.armed) {
    s.armed = false
    if (s.phase === 'inflate' || s.phase === 'hold' || s.phase === 'deflate') {
      s.phase = 'release'
      s.phaseT = 0
      s.finished = false
    }
  }

  s.phaseT += dt
  let pumpTarget = 0
  let valveTarget = 0
  switch (s.phase) {
    case 'inflate':
      pumpTarget = 1
      s.pBase += DEVICE.inflateRate * dt
      if (s.pBase >= s.targetP) {
        s.pBase = s.targetP
        s.phase = 'hold'
        s.phaseT = 0
      }
      break
    case 'hold':
      if (s.phaseT >= DEVICE.holdTime) {
        s.phase = 'deflate'
        s.phaseT = 0
        s.beatValid = false
        resetBeat(s)
      }
      break
    case 'deflate':
      valveTarget = 0.35
      s.pBase = Math.max(0, s.pBase - DEVICE.bleedRate * dt)
      s.tBleed += dt
      if (s.pBase <= DEVICE.floorP) finishMeasurement(s)
      break
    case 'release':
      valveTarget = 1
      s.pBase *= Math.exp(-dt / DEVICE.releaseTau)
      if (s.pBase < DEVICE.releaseDone) {
        s.pBase = 0
        s.phase = s.finished ? 'done' : 'idle'
        s.phaseT = 0
      }
      break
    default:
      if (s.pBase > 0) s.pBase = Math.max(0, s.pBase - 60 * dt)
  }
  s.pump = approach(s.pump, pumpTarget, DEVICE.pumpRate, dt)
  s.valve = approach(s.valve, valveTarget, DEVICE.valveRate, dt)
  s.crank += s.pump * MODEL.crankSpin * dt

  // the heart and the pulse on the cuff
  s.phi += (s.hr / 60) * dt
  const wrapped = s.phi >= 1
  if (wrapped) s.phi -= 1
  s.osc = amplitudeAt(s.pBase, s) * beatOsc(s.phi)
  s.pCuff = s.pBase + s.osc
  if (s.phase === 'deflate') {
    if (s.osc > s.beatMax) {
      s.beatMax = s.osc
      s.beatPMax = s.pBase
    }
    if (s.osc < s.beatMin) {
      s.beatMin = s.osc
      s.beatPMin = s.pBase
    }
  }
  if (wrapped) endOfBeat(s)

  // the artery
  const pEff = s.pBase * pressureGain(s.tight)
  s.pa = arterialPressure(s.phi, s.sbp, s.dbp)
  s.open = arteryOpen(s.pa, pEff)
  s.flow = s.open * (0.55 + 0.45 * arterialShape(s.phi))
  s.flowPos += s.flow * MODEL.bloodSpeed * dt
  s.turb = regimeOf(pEff, s.sbp, s.dbp) === 'turbulent' ? s.open : 0

  s.flash = Math.max(0, s.flash - MODEL.flashRate * dt)
  s.ding = Math.max(0, s.ding - dt / DEVICE.dingDecay)
}

/** Advance by any dt using fixed sub-steps. */
export function advance(s: BpState, dt: number) {
  const n = Math.max(1, Math.ceil(dt / MODEL.maxStep))
  const h = dt / n
  for (let i = 0; i < n; i++) step(s, h)
}

/** Run a whole measurement for a patient and return the state (used by tests and the tour). */
export function measure(s: BpState, maxSeconds = 600) {
  s.running = true
  let t = 0
  while (!(s.phase === 'done' || (s.phase === 'idle' && t > 0.1)) && t < maxSeconds) {
    step(s, MODEL.maxStep)
    t += MODEL.maxStep
  }
  return s.result
}

function reset(s: BpState) {
  clearRecord(s)
  s.running = false
  s.armed = false
  s.phase = 'idle'
  s.phaseT = 0
  s.pBase = 0
  s.pump = 0
  s.valve = 0
  s.result = null
  s.error = false
  s.finished = false
  s.ding = 0
  s.thumps = 0
  s.flash = 0
}

/**
 * Jump to a settled situation (tour steps must open from any state). With `cuffP` the measurement is
 * run quickly up to that cuff pressure (still bleeding), so the graph already holds the beats so far.
 */
export function setScene(
  s: BpState,
  p: {
    sbp?: number
    dbp?: number
    hr?: number
    tight?: number
    cuffP?: number
    /** stop while the pump is still inflating (otherwise the run goes on to the bleed) */
    inflating?: boolean
    running?: boolean
  },
) {
  if (p.sbp !== undefined) s.sbp = clamp(p.sbp, MODEL.sbpMin, MODEL.sbpMax)
  if (p.dbp !== undefined) s.dbp = clamp(p.dbp, MODEL.dbpMin, MODEL.dbpMax)
  if (p.hr !== undefined) s.hr = clamp(p.hr, MODEL.hrMin, MODEL.hrMax)
  if (p.tight !== undefined) s.tight = clamp(p.tight, MODEL.tightMin, MODEL.tightMax)
  s.dbp = Math.min(s.dbp, s.sbp - PHYS.minPulsePressure)
  reset(s)
  s.phi = 0
  if (p.cuffP === undefined) return
  s.running = true
  const target = p.cuffP
  const limit = 100000
  for (let i = 0; i < limit; i++) {
    step(s, MODEL.maxStep)
    if (p.inflating && s.phase === 'inflate' && s.pBase >= target) break
    if (s.phase === 'hold' && target >= s.targetP) break
    if (s.phase === 'deflate' && s.pBase <= target) break
    if (s.phase === 'release' || s.phase === 'done' || s.phase === 'idle') break
  }
  if (p.running === false) {
    s.running = false
    s.armed = false
    s.phase = s.finished ? s.phase : 'idle'
  }
}

/** Flow ids that carry air now. */
export function flowSet(s: BpState): Set<string> {
  const on = new Set<string>()
  if (s.pump > 0.1) on.add('inflate')
  if (s.valve > 0.1) on.add('bleed')
  return on
}

/** Which of dad's lines fits the state: a key under `dad` in the i18n files. */
export function dadKey(s: BpState): string {
  switch (s.phase) {
    case 'idle':
      return 'rest'
    case 'inflate':
      return 'inflate'
    case 'hold':
      return 'squeezed'
    case 'release':
      return s.finished ? (s.error ? 'error' : 'done') : 'release'
    case 'done':
      return s.error ? 'error' : 'done'
    default: {
      const pEff = s.pBase * pressureGain(s.tight)
      const regime = regimeOf(pEff, s.sbp, s.dbp)
      if (regime === 'occluded') return 'bleed'
      if (regime === 'free') return 'open'
      const map = mapOf(s.sbp, s.dbp)
      if (pEff > map + 3) return 'pulses'
      if (pEff >= map - 3) return 'peak'
      return 'fade'
    }
  }
}

/** pulse height now, mmHg, as the sensor sees it (0 when nothing is bleeding) */
export const pulseHeight = (s: BpState) => amplitudeAt(s.pBase, s)
