import { describe, expect, it } from 'vitest'
import {
  accelG,
  advance,
  airPower,
  collectionEfficiency,
  createState,
  cutSizeFor,
  cutSizeUm,
  dadKey,
  dustSizeAt,
  efficiency,
  fanPressure,
  flowLps,
  flowSet,
  fullPenalty,
  gradeEfficiency,
  inletSpeed,
  nozzleKPa,
  operating,
  operatingAt,
  restriction,
  setScene,
  suctionKPa,
  type VacState,
} from './model'
import { PHYS } from './spec'

const settled = (patch: Partial<VacState> & { level?: string } = {}) => {
  const s = createState()
  setScene(s, { level: '3', ...patch })
  return s
}

describe('the fan curve', () => {
  it('falls as a straight line from P0 at no flow to zero at Qmax', () => {
    expect(fanPressure(0, 1)).toBeCloseTo(PHYS.fanP0, 6)
    expect(fanPressure(PHYS.fanQmax, 1)).toBeCloseTo(0, 6)
    const mid = fanPressure(PHYS.fanQmax / 2, 1)
    expect(mid).toBeCloseTo(PHYS.fanP0 / 2, 6)
    expect(fanPressure(PHYS.fanQmax / 4, 1) - mid).toBeCloseTo(
      mid - fanPressure((3 * PHYS.fanQmax) / 4, 1),
      6,
    )
  })

  it('scales with the speed: pressure with n², flow with n', () => {
    expect(fanPressure(0, 0.5)).toBeCloseTo(PHYS.fanP0 * 0.25, 6)
    expect(fanPressure(PHYS.fanQmax * 0.5, 0.5)).toBeCloseTo(0, 6)
  })
})

describe('the operating point', () => {
  it('sits where the fan curve meets the system curve', () => {
    for (const n of [0.6, 0.8, 1]) {
      const s = settled()
      const o = operatingAt(n, s)
      const r = restriction(s)
      expect(o.dp).toBeCloseTo((r.front + r.back) * o.q * o.q, 3)
      expect(o.dp).toBeCloseTo(fanPressure(o.q, n), 3)
    }
  })

  it('has the rated numbers on a clean machine at full power: about 25 L/s and 5.7 kPa', () => {
    const s = settled()
    expect(flowLps(s)).toBeGreaterThan(23)
    expect(flowLps(s)).toBeLessThan(27)
    expect(suctionKPa(s)).toBeGreaterThan(5)
    expect(suctionKPa(s)).toBeLessThan(6.5)
  })

  it('is zero with the motor off', () => {
    const s = createState()
    expect(operating(s)).toEqual({ q: 0, dp: 0 })
  })

  it('gives less flow on a lower setting', () => {
    const q = (lvl: string) => flowLps(settled({ level: lvl }))
    expect(q('1')).toBeLessThan(q('2'))
    expect(q('2')).toBeLessThan(q('3'))
  })

  it('a clogged filter raises the suction at the fan and lowers the flow and the suction at the nozzle', () => {
    const clean = settled({ clog: 0 })
    const dirty = settled({ clog: 100 })
    expect(flowLps(dirty)).toBeLessThan(flowLps(clean) * 0.8)
    expect(suctionKPa(dirty)).toBeGreaterThan(suctionKPa(clean) * 1.4)
    expect(nozzleKPa(dirty)).toBeLessThan(nozzleKPa(clean))
  })

  it('more clogging always means less flow', () => {
    let last = Infinity
    for (let c = 0; c <= 100; c += 10) {
      const q = flowLps(settled({ clog: c }))
      expect(q).toBeLessThan(last)
      last = q
    }
  })

  it('a blocked hose: suction goes to the most the fan can make and the flow almost stops', () => {
    const s = settled({ blocked: true })
    expect(flowLps(s)).toBeLessThan(1.5)
    expect(suctionKPa(s)).toBeGreaterThan(PHYS.fanP0 / 1000 - 1)
    expect(suctionKPa(s)).toBeLessThanOrEqual(PHYS.fanP0 / 1000)
    expect(suctionKPa(s)).toBeGreaterThan(suctionKPa(settled()) * 3)
    // all of that suction is at the blockage, at the front of the machine
    expect(nozzleKPa(s)).toBeGreaterThan(suctionKPa(s) * 0.99)
  })

  it('carpet restricts the air more than a hard floor', () => {
    expect(flowLps(settled({ floor: 'carpet' }))).toBeLessThan(flowLps(settled({ floor: 'hard' })))
    expect(suctionKPa(settled({ floor: 'carpet' }))).toBeGreaterThan(
      suctionKPa(settled({ floor: 'hard' })),
    )
  })
})

describe('air power', () => {
  it('is suction times flow', () => {
    const s = settled()
    const o = operating(s)
    expect(airPower(s)).toBeCloseTo(o.dp * o.q, 6)
    expect(airPower(s)).toBeGreaterThan(100)
    expect(airPower(s)).toBeLessThan(180)
  })

  it('is biggest in the middle of the fan curve, small when blocked and when free', () => {
    const peak = (PHYS.fanP0 * PHYS.fanQmax) / 4
    let best = 0
    for (let i = 1; i < 100; i++) {
      const q = (i / 100) * PHYS.fanQmax
      best = Math.max(best, fanPressure(q, 1) * q)
    }
    expect(best).toBeCloseTo(peak, -1)
    expect(airPower(settled({ blocked: true }))).toBeLessThan(peak * 0.2)
    expect(airPower(settled())).toBeGreaterThan(peak * 0.6)
    expect(airPower(settled())).toBeLessThanOrEqual(peak + 1e-6)
  })
})

describe('the cyclone', () => {
  it('inlet speed and centrifugal acceleration', () => {
    const q = operating(settled()).q
    const v = inletSpeed(q)
    expect(v).toBeGreaterThan(8)
    expect(v).toBeLessThan(20)
    expect(accelG(q)).toBeCloseTo(v ** 2 / PHYS.cycloneR / PHYS.g, 6)
    expect(accelG(q)).toBeGreaterThan(50)
  })

  it('the cut size is a few micrometres at full flow', () => {
    const d50 = cutSizeUm(operating(settled()).q)
    expect(d50).toBeGreaterThan(3)
    expect(d50).toBeLessThan(8)
  })

  it('the cut size falls as the flow rises (monotonic)', () => {
    let last = Infinity
    for (let q = 0.002; q <= PHYS.fanQmax; q += 0.002) {
      const d = cutSizeUm(q)
      expect(d).toBeLessThan(last)
      last = d
    }
    expect(cutSizeUm(0)).toBe(Infinity)
  })

  it('at the same residence time the cut size goes as 1/√acceleration', () => {
    const a = cutSizeFor(1000, 0.1)
    expect(cutSizeFor(4000, 0.1)).toBeCloseTo(a / 2, 9)
    expect(cutSizeFor(9000, 0.1)).toBeCloseTo(a / 3, 9)
    // and longer in the chamber helps the same way
    expect(cutSizeFor(1000, 0.4)).toBeCloseTo(a / 2, 9)
  })

  it('catches more of the big particles: efficiency rises with size, is 50% at the cut size', () => {
    const d50 = 5
    expect(gradeEfficiency(d50, d50)).toBeCloseTo(0.5, 9)
    let last = -1
    for (const d of [0.3, 1, 2, 5, 10, 30, 100, 300]) {
      const e = gradeEfficiency(d, d50)
      expect(e).toBeGreaterThan(last)
      last = e
    }
    expect(gradeEfficiency(100, d50)).toBeGreaterThan(0.99)
    expect(gradeEfficiency(0.5, d50)).toBeLessThan(0.02)
  })

  it('the dust sizes follow the lognormal: median at 50%, wider tails', () => {
    expect(dustSizeAt(0.5)).toBeCloseTo(PHYS.dustMedianUm, 1)
    expect(dustSizeAt(0.1)).toBeLessThan(dustSizeAt(0.5))
    expect(dustSizeAt(0.9)).toBeGreaterThan(dustSizeAt(0.5))
    expect(dustSizeAt(0.8413) / dustSizeAt(0.5)).toBeCloseTo(PHYS.dustSigma, 1)
  })

  it('keeps most of the dust at full flow and much less when the air barely moves', () => {
    const good = efficiency(settled())
    expect(good).toBeGreaterThan(0.85)
    expect(good).toBeLessThan(1)
    expect(efficiency(settled({ blocked: true }))).toBeLessThan(good - 0.3)
    expect(collectionEfficiency(Infinity)).toBe(0)
    expect(collectionEfficiency(0.01)).toBeGreaterThan(0.99)
  })

  it('a clogged filter slows the air and lets more dust through', () => {
    expect(efficiency(settled({ clog: 100 }))).toBeLessThan(efficiency(settled({ clog: 0 })))
  })

  it('a full bin blows dust back', () => {
    expect(fullPenalty(0.5)).toBe(1)
    expect(fullPenalty(1)).toBeCloseTo(1 - PHYS.fullLoss, 9)
    expect(efficiency(settled({ binFill: 1 }))).toBeLessThan(efficiency(settled({ binFill: 0.5 })))
  })
})

describe('time', () => {
  it('the motor speeds up gradually and reaches the setting', () => {
    const s = createState()
    s.level = '3'
    advance(s, 0.1)
    expect(s.speed).toBeGreaterThan(0)
    expect(s.speed).toBeLessThan(0.5)
    for (let i = 0; i < 100; i++) advance(s, 0.1)
    expect(s.speed).toBeCloseTo(1, 3)
  })

  it('switched off it coasts for a moment, then stops completely', () => {
    const s = settled()
    s.level = '0'
    advance(s, 0.05)
    expect(s.speed).toBeGreaterThan(0.5)
    for (let i = 0; i < 200; i++) advance(s, 0.1)
    expect(s.speed).toBe(0)
  })

  it('the bin fills with the air that flows, faster on carpet, never past 100%', () => {
    const fillAfter = (patch: Partial<VacState>, t: number) => {
      const s = settled(patch)
      for (let i = 0; i < t * 10; i++) advance(s, 0.1)
      return s.binFill
    }
    expect(fillAfter({}, 10)).toBeGreaterThan(0.08)
    expect(fillAfter({ floor: 'carpet' }, 10)).toBeGreaterThan(fillAfter({}, 10) * 1.5)
    expect(fillAfter({ blocked: true }, 10)).toBeLessThan(fillAfter({}, 10) * 0.05)
    expect(fillAfter({}, 600)).toBe(1)
  })

  it('advancing in one step equals advancing in many small ones', () => {
    const a = settled()
    const b = settled()
    advance(a, 0.2)
    for (let i = 0; i < 20; i++) advance(b, 0.01)
    expect(a.binFill).toBeCloseTo(b.binFill, 3)
    expect(a.flow).toBeCloseTo(b.flow, 3)
  })

  it('the streaks go round faster when more air flows', () => {
    const lo = settled({ level: '1' })
    const hi = settled({ level: '3' })
    advance(lo, 1)
    advance(hi, 1)
    expect(hi.flow).toBeGreaterThan(lo.flow)
    const off = createState()
    advance(off, 1)
    expect(off.flow).toBe(0)
  })
})

describe('what the interface shows', () => {
  it('flowSet', () => {
    expect(flowSet(createState()).size).toBe(0)
    expect([...flowSet(settled())].sort()).toEqual(['air', 'power', 'spin'])
    const coast = settled()
    coast.level = '0'
    expect([...flowSet(coast)].sort()).toEqual(['air', 'spin'])
  })

  it('dadKey picks the line that fits', () => {
    expect(dadKey(createState())).toBe('rest')
    const s = createState()
    s.level = '3'
    expect(dadKey(s)).toBe('spinup')
    setScene(s, { level: '3' })
    expect(dadKey(s)).toBe('run')
    setScene(s, { floor: 'carpet' })
    expect(dadKey(s)).toBe('carpet')
    setScene(s, { clog: 80 })
    expect(dadKey(s)).toBe('clogged')
    setScene(s, { binFill: 0.95 })
    expect(dadKey(s)).toBe('full')
    setScene(s, { blocked: true })
    expect(dadKey(s)).toBe('blocked')
    s.level = '0'
    expect(dadKey(s)).toBe('coast')
  })

  it('setScene settles the motor and clamps the numbers', () => {
    const s = createState()
    setScene(s, { level: '2', clog: 400, binFill: -1 })
    expect(s.speed).toBeCloseTo(0.8, 9)
    expect(s.clog).toBe(100)
    expect(s.binFill).toBe(0)
  })
})
