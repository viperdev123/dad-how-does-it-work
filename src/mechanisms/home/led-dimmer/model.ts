// LED bulb and dimmer physics (docs/mechanisms/led-dimmer.md §2). Pure logic: no three.js.
import { BULBS, MODEL, PHYS, type BulbType, type DimMode } from './spec'

export interface DimmerState {
  on: boolean
  /** knob position 0 (dark) .. 1 (full) */
  level: number
  mode: DimMode
  bulb: BulbType
  pwmHz: number
  /** hot-spot temperature, °C */
  tempC: number
  /** scrolling phase of the drawn waveform, rad */
  phase: number
  /** slow-motion flicker phase, rad */
  flickPhase: number
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export function createState(): DimmerState {
  const s: DimmerState = {
    on: true,
    level: MODEL.levelDefault,
    mode: 'phase',
    bulb: 'led',
    pwmHz: MODEL.pwmDefault,
    tempC: PHYS.ambientC,
    phase: 0,
    flickPhase: 0,
  }
  s.tempC = tempTarget(s)
  return s
}

// ---- pure formulas ----

/** relative power of a mains sine cut at firing angle α (rad, 0..π): (π − α + sin 2α / 2) / π */
export const relPowerPhase = (alpha: number) => {
  const a = clamp(alpha, 0, Math.PI)
  return (Math.PI - a + Math.sin(2 * a) / 2) / Math.PI
}

/** knob → firing angle */
export const alphaOf = (s: DimmerState) =>
  s.mode === 'phase' ? (1 - clamp(s.level, 0, 1)) * PHYS.alphaMax : 0
/** PWM duty (1 when the dimmer is the phase-cut kind) */
export const duty = (s: DimmerState) => (s.mode === 'pwm' ? clamp(s.level, 0, 1) : 1)
/** share of full power that gets through */
export const relPower = (s: DimmerState) =>
  s.mode === 'phase' ? relPowerPhase(alphaOf(s)) : duty(s)
export const vrms = (s: DimmerState) =>
  s.mode === 'phase' ? PHYS.mainsV * Math.sqrt(relPower(s)) : PHYS.mainsV

/** the lamp's average current as a share of full: 0 when it is switched off */
export const frac = (s: DimmerState) => (s.on ? relPower(s) : 0)

export const ratedLm = (b: BulbType) => BULBS[b].ratedW * BULBS[b].efficacy
export const lightLm = (s: DimmerState) => ratedLm(s.bulb) * Math.pow(frac(s), BULBS[s.bulb].lmExp)
export const powerW = (s: DimmerState) => BULBS[s.bulb].ratedW * frac(s)
export const efficacy = (s: DimmerState) =>
  powerW(s) > 1e-9 ? lightLm(s) / powerW(s) : BULBS[s.bulb].efficacy
export const heatW = (s: DimmerState) => powerW(s) * BULBS[s.bulb].heatFrac
/** what an old 60 W bulb would burn for the same light, W */
export const oldBulbW = (s: DimmerState) => lightLm(s) / BULBS.incandescent.efficacy
/** 0..1 of the bulb's own full brightness */
export const brightness = (s: DimmerState) => lightLm(s) / ratedLm(s.bulb)

/** how deep the light dips, 0..1 */
export function flickerDepth(s: DimmerState) {
  const k = BULBS[s.bulb].flickScale
  const f = frac(s)
  if (f <= 0) return 0
  if (s.mode === 'phase') return k * (PHYS.rippleBase + PHYS.rippleSpan * Math.pow(1 - f, 3))
  const g = clamp(1 - (s.pwmHz - PHYS.pwmVisibleHz) / (PHYS.pwmSmoothHz - PHYS.pwmVisibleHz), 0, 1)
  const d = duty(s)
  return k * g * 4 * d * (1 - d)
}

export function tempTarget(s: DimmerState) {
  return PHYS.ambientC + BULBS[s.bulb].rthKW * heatW(s)
}

// ---- waveforms (θ in rad of mains phase) ----

/** mains voltage after the dimmer, −1..1 */
export function mainsAt(theta: number, alpha: number) {
  const th = ((theta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  return th % Math.PI >= alpha ? Math.sin(th) : 0
}

/** PWM cycles drawn in the window */
export function pwmCycles(hz: number) {
  const k =
    Math.log(clamp(hz, MODEL.pwmMin, MODEL.pwmMax) / MODEL.pwmMin) /
    Math.log(MODEL.pwmMax / MODEL.pwmMin)
  return Math.round(MODEL.pwmCyclesMin + (MODEL.pwmCyclesMax - MODEL.pwmCyclesMin) * k)
}

/** the LED current (share of full) at window position u (0..1) */
export function currentAt(u: number, phase: number, s: DimmerState) {
  const f = frac(s)
  if (f <= 0) return 0
  if (s.mode === 'pwm') {
    const c = (u * pwmCycles(s.pwmHz)) % 1
    return c < duty(s) ? 1 : 0
  }
  const theta = 2 * Math.PI * MODEL.mainsCycles * u + phase
  // the capacitor recharges when the dimmer fires and drains until the next firing
  const a = alphaOf(s)
  const x = ((((theta - a) % Math.PI) + Math.PI) % Math.PI) / Math.PI
  const d = flickerDepth(s)
  return Math.max(0, f * (1 + d / 2 - d * x))
}

/** mains voltage at window position u as drawn: the dimmer's output */
export const mainsDrawn = (u: number, phase: number, s: DimmerState) =>
  mainsAt(2 * Math.PI * MODEL.mainsCycles * u + phase, alphaOf(s))

// ---- stepping ----

export function step(s: DimmerState, dt: number) {
  s.phase = (s.phase + dt * MODEL.scrollRate) % (2 * Math.PI * 1000)
  s.flickPhase = (s.flickPhase + dt * 2 * Math.PI * MODEL.flickHz) % (2 * Math.PI)
  const k = 1 - Math.exp(-(dt * MODEL.timeBase) / PHYS.thermalTau)
  s.tempC += (tempTarget(s) - s.tempC) * k
}

/** light now with the slow-motion flicker, 0..1 of the bulb's full */
export const shownBrightness = (s: DimmerState) =>
  brightness(s) * (1 - flickerDepth(s) * 0.5 * (1 + Math.cos(s.flickPhase)))

/** jump to a settled situation (tour steps open from any state) */
export function setScene(
  s: DimmerState,
  p: {
    on?: boolean
    level?: number
    mode?: DimMode
    bulb?: BulbType
    pwmHz?: number
  },
) {
  if (p.on !== undefined) s.on = p.on
  if (p.level !== undefined) s.level = clamp(p.level, 0, 1)
  if (p.mode !== undefined) s.mode = p.mode
  if (p.bulb !== undefined) s.bulb = p.bulb
  if (p.pwmHz !== undefined) s.pwmHz = clamp(p.pwmHz, MODEL.pwmMin, MODEL.pwmMax)
  s.tempC = tempTarget(s)
}

export function flowSet(s: DimmerState): Set<string> {
  const on = new Set<string>()
  if (s.on) on.add('ac')
  if (frac(s) > MODEL.dcMinFrac) on.add('dc')
  return on
}

export type DadKey = 'off' | 'full' | 'phase' | 'low' | 'pwm' | 'incandescent' | 'cfl'

export function dadKey(s: DimmerState): DadKey {
  if (!s.on) return 'off'
  if (s.bulb === 'incandescent') return 'incandescent'
  if (s.bulb === 'cfl') return 'cfl'
  if (s.mode === 'pwm') return 'pwm'
  if (frac(s) < MODEL.lowFrac) return 'low'
  return s.level >= 0.999 ? 'full' : 'phase'
}
