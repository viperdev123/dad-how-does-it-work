import { describe, expect, it } from 'vitest'
import {
  addRun,
  advance,
  ballCircumference,
  ballTurns,
  camAngle,
  createState,
  depth,
  dadKey,
  inContact,
  inkLength,
  inkVolume,
  penLabel,
  setPen,
  slotStep,
  springForce,
  springRate,
  stopOf,
  tipOut,
  type PenState,
} from './model'
import { MODEL, PHYS } from './spec'

/** hold the button for `hold` seconds, then let go and wait until nothing moves */
function click(s: PenState, hold = 0.6) {
  s.pressing = true
  advance(s, hold)
  s.pressing = false
  advance(s, 1)
}

describe('spring', () => {
  it('has the rate of a coil spring: k = G d⁴ / (8 D³ n)', () => {
    const { shearModulus: G, wireD: d, meanD: D, activeCoils: n } = PHYS.spring
    expect(springRate()).toBeCloseTo((G * d ** 4) / (8 * D ** 3 * n), 12)
    // a soft pen spring: roughly 0.1 N/mm
    expect(springRate()).toBeGreaterThan(0.05)
    expect(springRate()).toBeLessThan(0.25)
  })

  it('pushes with the preload at rest and more when pressed (Hooke)', () => {
    const k = springRate()
    expect(springForce(0)).toBeCloseTo(k * PHYS.spring.preload, 12)
    expect(springForce(PHYS.pressTravel)).toBeCloseTo(k * (PHYS.spring.preload + 6.5), 12)
    expect(springForce(5) - springForce(2)).toBeCloseTo(k * 3, 12)
    expect(springForce(0)).toBeGreaterThan(0)
  })
})

describe('ratchet', () => {
  it('starts retracted, with the tip hidden', () => {
    const s = createState()
    expect(penLabel(s)).toBe('retracted')
    expect(tipOut(s.p)).toBeLessThan(0)
    expect(inContact(s)).toBe(false)
  })

  it('locks on the first click and retracts on the second', () => {
    const s = createState()
    click(s)
    expect(penLabel(s)).toBe('locked')
    expect(s.p).toBe(PHYS.lockTravel)
    expect(tipOut(s.p)).toBeCloseTo(PHYS.lockTravel - PHYS.hide, 12)
    expect(tipOut(s.p)).toBeGreaterThan(0)
    expect(s.presses).toBe(1)
    click(s)
    expect(penLabel(s)).toBe('retracted')
    expect(s.p).toBe(PHYS.restTravel)
    expect(s.presses).toBe(2)
  })

  it('stays locked while you hold it, and still drops back on release', () => {
    const s = createState()
    s.pressing = true
    advance(s, 1)
    expect(s.p).toBe(PHYS.pressTravel)
    expect(penLabel(s)).toBe('pressing')
    s.pressing = false
    advance(s, 1)
    expect(penLabel(s)).toBe('locked')
  })

  it('alternates for 1000 clicks and the cam turns one slot step each time', () => {
    const s = createState()
    const step = slotStep()
    expect(step).toBeCloseTo((Math.PI * 2) / 8, 12)
    let turned = 0
    for (let i = 1; i <= 1000; i++) {
      click(s, 0.4)
      expect(penLabel(s)).toBe(i % 2 === 1 ? 'locked' : 'retracted')
      expect(s.p).toBe(stopOf(i))
      const a = camAngle(s)
      expect(a / step).toBeCloseTo(Math.round(a / step), 9)
      expect(Math.round(a / step) % 8).toBe(i % 8)
      turned += step
    }
    expect(s.presses).toBe(1000)
    // 1000 steps of 45° is 125 whole turns
    expect(turned / (Math.PI * 2)).toBeCloseTo(125, 9)
    // the fixed teeth have eight slots, so the pattern repeats every 8 clicks
    expect(s.m).toBe(1000 % 8)
  })

  it('does nothing for a half press that does not clear the slot walls', () => {
    const s = createState()
    s.pressing = true
    advance(s, 3 / PHYS.fingerSpeed) // p = 3 mm, still inside the slot
    expect(s.p).toBeCloseTo(3, 6)
    s.pressing = false
    advance(s, 1)
    expect(s.presses).toBe(0)
    expect(penLabel(s)).toBe('retracted')
    // a press that gets past the walls but not to the bottom does not count either
    s.pressing = true
    advance(s, 5.75 / PHYS.fingerSpeed)
    expect(depth(s.p)).toBeGreaterThan(0)
    expect(depth(s.p)).toBeLessThan(1)
    s.pressing = false
    advance(s, 1)
    expect(s.presses).toBe(0)
    expect(camAngle(s)).toBe(0)
    expect(penLabel(s)).toBe('retracted')
  })

  it('turns the cam half a step on the way down and half on the way up, never backwards', () => {
    const s = createState()
    const step = slotStep()
    s.pressing = true
    let last = camAngle(s)
    let maxDown = 0
    for (let i = 0; i < 400; i++) {
      advance(s, 0.002)
      if (i === 100) s.pressing = false
      const a = camAngle(s)
      expect(a).toBeGreaterThanOrEqual(last - 1e-9)
      last = a
      if (s.phase === 'down') maxDown = Math.max(maxDown, a)
    }
    expect(maxDown).toBeLessThanOrEqual(step / 2 + 1e-9)
    expect(last).toBeCloseTo(step, 9)
  })

  it('keeps the button between its stop and the bottom', () => {
    const s = createState()
    for (let i = 0; i < 20; i++) {
      s.pressing = i % 3 !== 0
      for (let k = 0; k < 40; k++) {
        advance(s, 0.007)
        expect(s.p).toBeGreaterThanOrEqual(PHYS.restTravel)
        expect(s.p).toBeLessThanOrEqual(PHYS.pressTravel)
      }
    }
  })

  it('clicks twice per press (bottom and landing)', () => {
    const s = createState()
    click(s)
    expect(s.clicks).toBe(2)
    click(s)
    expect(s.clicks).toBe(4)
  })

  it('the slot walls end before the bottom and after the lock position', () => {
    expect(PHYS.lockTravel).toBeLessThan(PHYS.wallTravel)
    expect(PHYS.wallTravel).toBeLessThan(PHYS.pressTravel)
    expect(PHYS.hide).toBeLessThan(PHYS.lockTravel)
  })

  it('setPen gives a settled pen', () => {
    const s = createState()
    setPen(s, 'locked')
    expect(penLabel(s)).toBe('locked')
    expect(dadKey(s)).toBe('locked')
    click(s)
    expect(penLabel(s)).toBe('retracted')
    setPen(s, 'retracted')
    expect(s.p).toBe(0)
  })

  it('takes the same time in one big step as in many small ones', () => {
    const a = createState()
    const b = createState()
    a.pressing = b.pressing = true
    advance(a, 0.5)
    for (let i = 0; i < 500; i++) advance(b, 0.001)
    expect(a.p).toBeCloseTo(b.p, 6)
    a.pressing = b.pressing = false
    advance(a, 0.05)
    for (let i = 0; i < 50; i++) advance(b, 0.001)
    expect(a.p).toBeCloseTo(b.p, 3)
  })

  it('slow motion runs the same sequence more slowly', () => {
    const a = createState()
    const b = createState()
    b.slow = true
    a.pressing = b.pressing = true
    advance(a, 0.05)
    advance(b, 0.05)
    expect(b.p).toBeCloseTo(a.p * MODEL.slowFactor, 6)
  })
})

describe('ball and ink', () => {
  it('rolls one circumference for one circumference of line', () => {
    expect(ballCircumference()).toBeCloseTo(Math.PI * 0.7, 12)
    expect(ballTurns(ballCircumference())).toBeCloseTo(1, 12)
    expect(ballTurns(100)).toBeCloseTo(100 / (Math.PI * 0.7), 9)
  })

  it('turns by distance / radius while writing, and the turn count matches', () => {
    const s = createState()
    click(s)
    s.write = 60
    advance(s, 3)
    expect(s.writePos).toBeCloseTo(60, 9)
    expect(s.rollMm).toBeCloseTo(60, 9)
    expect(Math.abs(s.ballAngle)).toBeCloseTo(60 / (PHYS.ball.d / 2), 9)
    expect(Math.abs(s.ballAngle) / (Math.PI * 2)).toBeCloseTo(ballTurns(60), 9)
    expect(inkLength(s.runs)).toBeCloseTo(60, 9)
    expect(inkVolume(s)).toBeCloseTo(60 * PHYS.ball.lineW * PHYS.ball.film, 12)
    expect(dadKey(s)).toBe('locked')
  })

  it('does not roll or leave ink when the tip is hidden', () => {
    const s = createState()
    s.write = 40
    advance(s, 2)
    expect(s.writePos).toBeCloseTo(40, 9)
    expect(s.rollMm).toBe(0)
    expect(s.ballAngle).toBe(0)
    expect(s.runs).toHaveLength(0)
  })

  it('writes ink only where the tip was down, and moving back does not add ink', () => {
    const s = createState()
    s.write = 20
    advance(s, 2) // tip up
    click(s)
    s.write = 50
    advance(s, 2) // tip down: 20..50
    expect(s.runs).toEqual([[20, 50]])
    s.write = 30
    advance(s, 2) // back over the same line
    expect(s.runs).toEqual([[20, 50]])
    expect(s.rollMm).toBeCloseTo(30 + 20, 9)
    click(s) // retract
    s.write = 70
    advance(s, 2)
    expect(s.runs).toEqual([[20, 50]])
  })

  it('merges ink runs and keeps only a few', () => {
    const runs: [number, number][] = []
    addRun(runs, 0, 10)
    addRun(runs, 20, 30)
    addRun(runs, 8, 22)
    expect(runs).toEqual([[0, 30]])
    for (let i = 0; i < 40; i++) addRun(runs, 100 + i * 5, 102 + i * 5)
    expect(runs.length).toBeLessThanOrEqual(PHYS.maxRuns)
  })

  it('follows the slider at a limited speed', () => {
    const s = createState()
    s.write = 80
    advance(s, 0.5)
    expect(s.writePos).toBeCloseTo(PHYS.writeSpeed * 0.5, 9)
  })
})
