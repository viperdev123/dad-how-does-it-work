import { describe, expect, it } from 'vitest'
import {
  BELT_LENGTH,
  FINAL_RATIO,
  RATIO_LAUNCH,
  RATIO_TOP,
  SHIFT_MAX,
  SHOE_ENGAGE_OMEGA,
  advance,
  beltAt,
  beltGeom,
  beltLength,
  clutchCapacity,
  clutchState,
  createState,
  driveRadius,
  driveSlideOffset,
  drivenRadius,
  drivenSlideOffset,
  engageRpmAt,
  equilibriumRpm,
  equilibriumShift,
  flowSet,
  grooveWidth,
  newBeltPoint,
  radToRpm,
  ratioAt,
  rollerThrust,
  rpmFor,
  rpmToRad,
  setScene,
  speedFor,
  speedKmh,
  WHEEL_CIRCUMFERENCE,
} from './model'
import { BELT, GEARS, MODEL } from './spec'

const shifts = Array.from({ length: 41 }, (_, i) => (i / 40) * SHIFT_MAX)

describe('belt geometry', () => {
  it('keeps the belt length constant for every ratio', () => {
    for (const s of shifts) {
      const r = driveRadius(s)
      expect(Math.abs(beltLength(r, drivenRadius(r)) - BELT_LENGTH)).toBeLessThan(1e-6)
    }
  })

  it('sweeps the ratio from 2.5 : 1 down to about 0.8 : 1, steadily', () => {
    expect(RATIO_LAUNCH).toBeCloseTo(2.5, 9)
    expect(RATIO_TOP).toBeGreaterThan(0.75)
    expect(RATIO_TOP).toBeLessThan(0.85)
    let prev = Infinity
    for (const s of shifts) {
      const q = ratioAt(s)
      expect(q).toBeLessThan(prev)
      prev = q
    }
  })

  it('the groove is exactly as wide as the belt at the pitch radius on both pulleys', () => {
    for (const s of shifts) {
      const r = driveRadius(s)
      const R = drivenRadius(r)
      const t = Math.tan((BELT.faceHalfAngleDeg * Math.PI) / 180)
      // sliding surface (offset + tan·ρ) minus fixed surface at ρ = r
      const fixedD = -BELT.width / 2 - t * (r - 39)
      expect(driveSlideOffset(r) + t * r - fixedD).toBeCloseTo(BELT.width, 9)
      const fixedV = BELT.width / 2 + t * (R - 53)
      expect(fixedV - (drivenSlideOffset(R) - t * R)).toBeCloseTo(BELT.width, 9)
      expect(grooveWidth(r, r)).toBe(BELT.width)
    }
  })

  it('the belt path closes and its total length is the loop length', () => {
    const g = beltGeom(35, 55)
    const p = newBeltPoint()
    const a = { ...beltAt(g, 0, p) }
    const b = { ...beltAt(g, g.length, p) }
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-9)
    expect(g.length).toBeCloseTo(beltLength(35, 55), 9)
    // continuous: neighbouring samples are one step apart
    let prev = { ...beltAt(g, 0, p) }
    for (let i = 1; i <= 400; i++) {
      const q = beltAt(g, (i / 400) * g.length, p)
      expect(Math.hypot(q.x - prev.x, q.z - prev.z)).toBeLessThan((g.length / 400) * 1.001)
      prev = { ...q }
    }
  })
})

describe('rollers and the balance', () => {
  it('push harder as the engine speeds up (F = m ω² r / tan ramp)', () => {
    const f = (rpm: number) => rollerThrust(rpmToRad(rpm), 5)
    expect(f(6000) / f(3000)).toBeCloseTo(4, 9)
  })

  it('the equilibrium engine speed rises with shift, for every load', () => {
    for (const load of [0, 3, 10, 25]) {
      let prev = 0
      for (const s of shifts) {
        const rpm = equilibriumRpm(s, load)
        expect(rpm).toBeGreaterThan(prev)
        prev = rpm
      }
    }
  })

  it('equilibriumShift is monotonic in rpm and inverts equilibriumRpm', () => {
    let prev = -1
    for (let rpm = 2000; rpm <= 9000; rpm += 250) {
      const s = equilibriumShift(rpm, 8)
      expect(s).toBeGreaterThanOrEqual(prev)
      prev = s
    }
    const s = equilibriumShift(equilibriumRpm(7, 8), 8)
    expect(s).toBeCloseTo(7, 5)
  })

  it('a heavier load needs more revs to reach the same ratio (kick-down)', () => {
    expect(equilibriumRpm(8, 20)).toBeGreaterThan(equilibriumRpm(8, 2))
  })
})

describe('clutch', () => {
  it('engages at 3,500 rpm at the launch ratio and not before', () => {
    expect(engageRpmAt(RATIO_LAUNCH)).toBeCloseTo(3500, 6)
    expect(clutchCapacity(SHOE_ENGAGE_OMEGA * 0.999)).toBe(0)
    expect(clutchCapacity(SHOE_ENGAGE_OMEGA * 1.2)).toBeGreaterThan(0)
  })

  it('idling leaves the clutch open and the scooter still', () => {
    const s = createState()
    setScene(s, { speed: 0, throttle: 0 })
    advance(s, 3)
    expect(clutchState(s)).toBe('open')
    expect(s.speed).toBe(0)
    expect(radToRpm(rpmToRad(s.rpm))).toBeCloseTo(1500, -1)
    expect(flowSet(s).has('final')).toBe(false)
  })

  it('full throttle: slips, then locks, then the ratio comes down as speed rises', () => {
    const s = createState()
    setScene(s, { speed: 0, throttle: 0 })
    s.boost = true
    const seen = new Set<string>()
    let minRatio = Infinity
    for (let i = 0; i < 400; i++) {
      advance(s, 0.1)
      seen.add(clutchState(s))
      minRatio = Math.min(minRatio, ratioAt(s.shift))
    }
    expect(seen.has('slipping')).toBe(true)
    expect(clutchState(s)).toBe('locked')
    expect(minRatio).toBeLessThan(0.82)
    expect(speedKmh(s)).toBeGreaterThan(70)
    expect(speedKmh(s)).toBeLessThan(120)
    expect(s.rpm).toBeLessThan(9000)
  })

  it('a steep hill keeps the ratio lower than the flat', () => {
    const run = (slope: number) => {
      const s = createState()
      setScene(s, { speed: 0, throttle: 100, slope })
      advance(s, 25)
      return ratioAt(s.shift)
    }
    expect(run(15)).toBeGreaterThan(run(0))
  })
})

describe('speed', () => {
  it('wheel speed = engine rpm ÷ (ratio × final reduction) × circumference', () => {
    expect(FINAL_RATIO).toBeCloseTo((GEARS.z2 / GEARS.z1) * (GEARS.z4 / GEARS.z3), 12)
    const v = speedFor(6000, 1.2)
    expect(v).toBeCloseTo((6000 / 60 / (1.2 * FINAL_RATIO)) * WHEEL_CIRCUMFERENCE, 9)
    expect(rpmFor(v, 1.2)).toBeCloseTo(6000, 6)
  })

  it('setScene settles a cruising state that obeys the speed formula', () => {
    const s = createState()
    setScene(s, { speed: 60, throttle: 40 })
    expect(speedKmh(s)).toBeCloseTo(60, 9)
    expect(s.rpm).toBeCloseTo(rpmFor(60 / 3.6, ratioAt(s.shift)), 6)
    expect(clutchState(s)).toBe('locked')
  })

  it('never rolls backwards on a hill when stopped', () => {
    const s = createState()
    setScene(s, { speed: 0, throttle: 0, slope: MODEL.slopeMax })
    advance(s, 4)
    expect(s.speed).toBe(0)
  })

  it('every dad line key exists as a finite state (no NaN after a long run)', () => {
    const s = createState()
    s.boost = true
    for (let i = 0; i < 100; i++) advance(s, 0.3)
    for (const v of [s.rpm, s.speed, s.shift, s.clutchNm, s.angleCrank])
      expect(Number.isFinite(v)).toBe(true)
  })
})
