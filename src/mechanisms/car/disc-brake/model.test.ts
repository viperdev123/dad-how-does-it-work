import { describe, expect, it } from 'vitest'
import {
  advance,
  brakeTorque,
  clampForce,
  createState,
  dadKey,
  decelG,
  flowSet,
  hydraulicGain,
  kmhToMs,
  linePressure,
  muAt,
  padContact,
  setScene,
  speedKmh,
  step,
  bar,
} from './model'
import { MODEL, PHYS } from './spec'

/** a steady pedal force from t=0 */
const braking = (force: number, kmh: number) => {
  const s = createState()
  setScene(s, { speed: kmh, cruise: kmh, force })
  s.hold = true
  s.pedalPos = force / PHYS.pedalMaxN // skip the pedal travel
  return s
}

describe('hydraulics', () => {
  it('multiplies the foot force by the lever and the piston/master area ratio', () => {
    expect(hydraulicGain).toBeCloseTo(4 * (54 / 22) ** 2, 9)
    expect(hydraulicGain).toBeCloseTo(24.1, 1)
    const s = braking(200, 80)
    expect(bar(linePressure(s))).toBeCloseTo(21.0, 1)
    expect(clampForce(s) / 1000).toBeCloseTo(4.83, 1)
    expect(clampForce(s)).toBeCloseTo(200 * hydraulicGain, 6)
  })

  it('does nothing below the return-spring preload, and the pads touch from 15 N', () => {
    const s = braking(PHYS.preloadN - 1, 80)
    expect(linePressure(s)).toBe(0)
    expect(flowSet(s).size).toBe(0)
    expect(padContact(braking(PHYS.contactN / 2, 80))).toBeCloseTo(0.5, 9)
    expect(padContact(braking(PHYS.contactN, 80))).toBe(1)
    // between preload and contact there is pressure, but the pads are not on the disc yet
    expect(brakeTorque(braking(10, 80))).toBe(0)
  })

  it('lights the whole force path while pressing', () => {
    expect([...flowSet(braking(100, 50))].sort()).toEqual(['clamp', 'hyd', 'pedal'])
  })
})

describe('braking', () => {
  it('torque is 2 μ N r and the deceleration follows, below the grip limit', () => {
    const s = braking(200, 80)
    const tb = 2 * PHYS.mu * clampForce(s) * PHYS.padR
    expect(brakeTorque(s)).toBeCloseTo(tb, 6)
    step(s, 1 / 120)
    expect(s.decel).toBeCloseTo(tb / PHYS.wheelR / PHYS.massKg, 6)
    expect(decelG(s)).toBeGreaterThan(0.3)
    expect(decelG(s)).toBeLessThan(0.5)
  })

  it('never decelerates harder than the tyre grip', () => {
    const s = braking(PHYS.pedalMaxN, 120)
    s.temp = 25
    step(s, 1 / 120)
    expect(s.decel).toBeLessThanOrEqual(PHYS.muTyre * PHYS.g + 1e-9)
  })

  it('stops in v²/2a with the pedal held (cold brakes), within 3%', () => {
    const s = braking(150, 100)
    s.cruise = 0
    const a = (2 * PHYS.mu * clampForce(s) * PHYS.padR) / PHYS.wheelR / PHYS.massKg
    const v0 = kmhToMs(100)
    // no heating: keep the disc cold so mu stays constant
    for (let i = 0; i < 120 * 60 && s.speed > 0; i++) {
      step(s, 1 / 120)
      s.temp = PHYS.ambientC
    }
    expect(s.speed).toBe(0)
    expect(Math.abs(s.stopDist - v0 ** 2 / (2 * a)) / (v0 ** 2 / (2 * a))).toBeLessThan(0.03)
  })

  it('never goes backwards and holds still once stopped', () => {
    const s = braking(300, 20)
    s.cruise = 0
    advance(s, 20)
    expect(s.speed).toBe(0)
    advance(s, 5)
    expect(s.speed).toBe(0)
    expect(s.stopDist).toBeGreaterThan(0)
  })

  it('accelerates back to the cruise speed after the pedal is released', () => {
    const s = braking(300, 80)
    s.cruise = 80
    advance(s, 3)
    const slow = speedKmh(s)
    s.hold = false
    advance(s, 25)
    expect(slow).toBeLessThan(80)
    expect(speedKmh(s)).toBeCloseTo(80, 0)
  })
})

describe('heat and fade', () => {
  it('the heat added to the disc plus what the air carries away equals the kinetic energy lost', () => {
    const s = braking(250, 90)
    s.cruise = 0
    const m = PHYS.massKg
    const e0 = 0.5 * m * s.speed ** 2
    let cooled = 0
    const dt = 1 / 240
    while (s.speed > 0.05) {
      const t0 = s.temp
      const v = s.speed
      step(s, dt)
      cooled += (PHYS.coolBase + PHYS.coolAir * Math.pow(s.speed, 0.8)) * (t0 - PHYS.ambientC) * dt
      void v
    }
    const heated = PHYS.heatCapacity * (s.temp - PHYS.ambientC) + cooled
    const lost = e0 - 0.5 * m * s.speed ** 2
    expect(heated / lost).toBeGreaterThan(0.98)
    expect(heated / lost).toBeLessThan(1.02)
  })

  it('friction falls past 300 °C and the same pedal slows the car less', () => {
    expect(muAt(25)).toBe(PHYS.mu)
    expect(muAt(300)).toBe(PHYS.mu)
    expect(muAt(450)).toBeCloseTo(PHYS.mu * (1 - PHYS.fadeLoss * 0.5), 9)
    expect(muAt(900)).toBeCloseTo(PHYS.mu * (1 - PHYS.fadeLoss), 9)
    const cold = braking(200, 80)
    const hot = braking(200, 80)
    hot.temp = 600
    step(cold, 1 / 120)
    step(hot, 1 / 120)
    expect(hot.decel).toBeLessThan(cold.decel * 0.6)
    expect(dadKey(hot)).toBe('fade')
  })

  it('heats up when braking hard from speed, and cools down slowly when parked', () => {
    const s = braking(300, 120)
    s.cruise = 0
    advance(s, 6)
    expect(s.temp).toBeGreaterThan(100)
    const hot = s.temp
    s.hold = false
    s.pedalPos = 0
    advance(s, 60)
    expect(s.temp).toBeLessThan(hot)
    expect(s.temp).toBeGreaterThan(PHYS.ambientC)
  })
})

describe('time stepping', () => {
  it('advance equals many small steps', () => {
    const a = braking(180, 90)
    const b = braking(180, 90)
    advance(a, 1)
    for (let i = 0; i < 120; i++) step(b, 1 / 120)
    expect(a.speed).toBeCloseTo(b.speed, 9)
    expect(a.temp).toBeCloseTo(b.temp, 9)
  })

  it('the pedal moves smoothly instead of jumping', () => {
    const s = createState()
    s.hold = true
    step(s, 1 / 120)
    expect(s.pedalPos).toBeGreaterThan(0)
    expect(s.pedalPos).toBeLessThan(0.2)
    advance(s, 1)
    expect(s.pedalPos).toBeCloseTo(MODEL.forceDefault / PHYS.pedalMaxN, 2)
  })
})

describe("dad's line", () => {
  it('follows the situation', () => {
    const s = createState()
    expect(dadKey(s)).toBe('cruise')
    s.speed = 0
    expect(dadKey(s)).toBe('rest')
    const b = braking(200, 60)
    step(b, 1 / 120)
    expect(dadKey(b)).toBe('brake')
    const h = createState()
    h.temp = 250
    expect(dadKey(h)).toBe('hot')
  })
})
