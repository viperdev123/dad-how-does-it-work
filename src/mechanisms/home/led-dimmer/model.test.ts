import { describe, expect, it } from 'vitest'
import {
  alphaOf,
  createState,
  currentAt,
  efficacy,
  flickerDepth,
  flowSet,
  frac,
  lightLm,
  mainsAt,
  oldBulbW,
  powerW,
  relPowerPhase,
  setScene,
  step,
  tempTarget,
  vrms,
} from './model'
import { BULBS, PHYS } from './spec'

const st = (p: Parameters<typeof setScene>[1] = {}) => {
  const s = createState()
  setScene(s, p)
  return s
}

describe('phase-cut power', () => {
  it('matches the closed form at 0, π/2 and π', () => {
    expect(relPowerPhase(0)).toBeCloseTo(1, 12)
    expect(relPowerPhase(Math.PI / 2)).toBeCloseTo(0.5, 12)
    expect(relPowerPhase(Math.PI)).toBeCloseTo(0, 12)
  })

  it('agrees with numerically integrating the cut sine squared', () => {
    for (const a of [0.3, 1, 1.7, 2.4]) {
      let sum = 0
      const n = 200000
      for (let i = 0; i < n; i++) {
        const v = mainsAt(((i + 0.5) / n) * 2 * Math.PI, a)
        sum += v * v
      }
      const rel = sum / n / 0.5
      expect(relPowerPhase(a)).toBeCloseTo(rel, 3)
    }
  })

  it('RMS is 230 V at full and 230/√2 at half power', () => {
    expect(vrms(st({ level: 1 }))).toBeCloseTo(PHYS.mainsV, 9)
    const s = st({ level: 0.5 })
    expect(vrms(s)).toBeCloseTo(PHYS.mainsV * Math.sqrt(relPowerPhase(alphaOf(s))), 9)
  })

  it('dims monotonically as the knob goes down', () => {
    let last = Infinity
    for (let l = 1; l >= 0; l -= 0.05) {
      const s = st({ level: l })
      expect(lightLm(s)).toBeLessThanOrEqual(last + 1e-9)
      expect(powerW(s)).toBeLessThanOrEqual(BULBS.led.ratedW + 1e-9)
      last = lightLm(s)
    }
    expect(lightLm(st({ level: 0 }))).toBeLessThan(0.1 * lightLm(st({ level: 1 })))
  })

  it('full knob = α 0, bottom of the knob = the latest firing', () => {
    expect(alphaOf(st({ level: 1 }))).toBe(0)
    expect(alphaOf(st({ level: 0 }))).toBeCloseTo(PHYS.alphaMax, 12)
  })
})

describe('PWM', () => {
  it('power equals duty and the mains stays at 230 V', () => {
    const s = st({ mode: 'pwm', level: 0.3 })
    expect(frac(s)).toBeCloseTo(0.3, 12)
    expect(vrms(s)).toBe(PHYS.mainsV)
    let on = 0
    const n = 10000
    for (let i = 0; i < n; i++) on += currentAt(i / n, 0, s)
    expect(on / n).toBeCloseTo(0.3, 1)
  })

  it('flickers at low frequency and not at high', () => {
    const lo = st({ mode: 'pwm', level: 0.5, pwmHz: 100 })
    const hi = st({ mode: 'pwm', level: 0.5, pwmHz: 2000 })
    expect(flickerDepth(lo)).toBeGreaterThan(0.9)
    expect(flickerDepth(hi)).toBe(0)
  })
})

describe('LED driver', () => {
  it('the average current is the dimmed share of full', () => {
    for (const l of [1, 0.7, 0.4, 0.2]) {
      const s = st({ level: l })
      let sum = 0
      const n = 20000
      for (let i = 0; i < n; i++) sum += currentAt(i / n, 0, s)
      expect(sum / n).toBeCloseTo(frac(s), 2)
    }
  })

  it('flickers more when dimmed deeper', () => {
    expect(flickerDepth(st({ level: 0.1 }))).toBeGreaterThan(flickerDepth(st({ level: 0.9 })))
    expect(flickerDepth(st({ level: 1 }))).toBeLessThan(0.06)
  })

  it('off gives no light, no power and no flow', () => {
    const s = st({ on: false })
    expect(lightLm(s)).toBe(0)
    expect(powerW(s)).toBe(0)
    expect(flowSet(s).size).toBe(0)
  })
})

describe('efficacy and heat', () => {
  it('LED ≈ 100 lm/W, CFL ≈ 60, filament ≈ 14 at full power', () => {
    expect(efficacy(st({ bulb: 'led', level: 1 }))).toBeCloseTo(100, 6)
    expect(efficacy(st({ bulb: 'cfl', level: 1 }))).toBeCloseTo(60, 6)
    expect(efficacy(st({ bulb: 'incandescent', level: 1 }))).toBeCloseTo(14, 6)
  })

  it('all three give about the same light at full power', () => {
    const l = (b: 'led' | 'cfl' | 'incandescent') => lightLm(st({ bulb: b, level: 1 }))
    expect(Math.abs(l('led') - l('incandescent'))).toBeLessThan(30)
    expect(Math.abs(l('cfl') - l('incandescent'))).toBeLessThan(30)
  })

  it('the LED needs far less power than a filament for the same light', () => {
    expect(powerW(st({ bulb: 'incandescent' }))).toBeGreaterThan(6 * powerW(st({ bulb: 'led' })))
    expect(oldBulbW(st({ bulb: 'led' }))).toBeGreaterThan(55)
  })

  it('a filament loses efficacy as it dims, an LED does not', () => {
    expect(efficacy(st({ bulb: 'incandescent', level: 0.4 }))).toBeLessThan(
      0.7 * efficacy(st({ bulb: 'incandescent', level: 1 })),
    )
    expect(efficacy(st({ bulb: 'led', level: 0.4 }))).toBeCloseTo(efficacy(st({ bulb: 'led' })), 6)
  })

  it('the hot spot warms toward its target, and rises with power', () => {
    const s = st({ level: 1 })
    s.tempC = PHYS.ambientC
    for (let i = 0; i < 2000; i++) step(s, 0.1)
    expect(s.tempC).toBeCloseTo(tempTarget(s), 1)
    expect(tempTarget(s)).toBeGreaterThan(tempTarget(st({ level: 0.3 })))
    expect(tempTarget(s)).toBeGreaterThan(60)
    expect(tempTarget(s)).toBeLessThan(110)
    expect(tempTarget(st({ on: false }))).toBe(PHYS.ambientC)
  })
})
