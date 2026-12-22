import { describe, expect, it } from 'vitest'
import {
  advance,
  createState,
  dadKey,
  flowSet,
  kmh,
  ratioAbs,
  requestGear,
  rpmToW,
  step,
  type GearboxState,
} from './model'
import { A, GEARS, GEAR_SYNC, K, M, RATIO, SYNCS, TOTAL_TEETH, syncSuffix, type Gear } from './spec'

const DT = 1 / 60
const run = (s: GearboxState, seconds: number, each?: (s: GearboxState) => void) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    step(s, DT)
    each?.(s)
  }
}

describe('gear ratios (spec §2.3)', () => {
  const expected: Record<Exclude<Gear, 'N'>, number> = {
    '1': 3.584,
    '2': 2.036,
    '3': 1.326,
    '4': 1.0,
    '5': 0.805,
    R: -3.348,
  }
  for (const [g, v] of Object.entries(expected))
    it(`gear ${g} = ${v}`, () => {
      expect(Math.abs(RATIO[g as keyof typeof RATIO] - v)).toBeLessThan(0.001)
    })
  it('drive pair K = 32/25', () => expect(K).toBeCloseTo(1.28, 10))
  it('every forward pair has one centre distance', () => {
    for (const g of ['1', '2', '3', '5'] as const) {
      expect(GEARS[g].zm + GEARS[g].zc).toBe(TOTAL_TEETH)
      expect((M * (GEARS[g].zm + GEARS[g].zc)) / 2).toBeCloseTo(A, 10)
    }
  })
})

describe('shift state machine', () => {
  it('shifting from N to 1 locks the gear and releases the clutch by itself', () => {
    const s = createState()
    run(s, 1)
    requestGear(s, '1')
    expect(s.autoClutch).toBe(true)
    run(s, 4)
    expect(s.engaged).toBe('1')
    expect(s.autoClutch).toBe(false)
    expect(s.clutch).toBeLessThan(0.05)
  })

  it('holding the clutch yourself keeps it pressed after the gear is in', () => {
    const s = createState()
    s.hold = true
    requestGear(s, '2')
    run(s, 4)
    expect(s.engaged).toBe('2')
    expect(s.autoClutch).toBe(false)
    expect(s.clutch).toBeGreaterThan(0.85)
    s.hold = false
    run(s, 2)
    expect(s.clutch).toBeLessThan(0.05)
  })

  it('does not move the new sleeve until the old sleeve is back at 0 (skip shift 5 → 2)', () => {
    const s = createState()
    requestGear(s, '5')
    run(s, 4)
    expect(s.engaged).toBe('5')
    requestGear(s, '2')
    let saw = false
    run(s, 4, (st) => {
      if (Math.abs(st.syncPos.s5R) > 0.01) {
        saw = true
        expect(st.syncPos.s12).toBe(0)
      }
    })
    expect(saw).toBe(true)
    expect(s.engaged).toBe('2')
    expect(s.syncPos.s5R).toBe(0)
  })

  it('a skip shift 5 → 2 at speed completes within 3 s (no endless blocker hunting)', () => {
    const s = createState()
    requestGear(s, '5')
    run(s, 4)
    requestGear(s, '2')
    run(s, 3)
    expect(s.engaged).toBe('2')
  })

  it('the sleeve stays at or below 0.5 while speeds differ by more than 4 rad/s', () => {
    const s = createState()
    s.wOut = rpmToW(2500) / RATIO['1'] // car already rolling
    s.wIn = 0 // input shaft stopped: speeds differ
    requestGear(s, '1')
    let held = false
    let ok = true
    for (let i = 0; i < 3 / DT; i++) {
      // the model decides from the state *before* the step, so check that state
      const diff = Math.abs(s.wIn - s.wOut * RATIO['1'])
      const before = s.syncPos.s12
      step(s, DT)
      if (s.syncing) held = true
      if (diff > 4 && Math.abs(s.syncPos.s12) > 0.5 + 1e-9 && Math.abs(before) <= 0.5) ok = false
    }
    expect(held).toBe(true)
    expect(ok).toBe(true)
    expect(s.engaged).toBe('1')
  })

  it('first gear at 1500 rpm gives 12 ± 0.5 km/h after 5 s', () => {
    const s = createState()
    requestGear(s, '1')
    run(s, 5)
    expect(s.engaged).toBe('1')
    expect(Math.abs(kmh(s) - 12)).toBeLessThan(0.5)
  })

  it('reverse brings the car to a stop first', () => {
    const s = createState()
    requestGear(s, '3')
    run(s, 8)
    expect(kmh(s)).toBeGreaterThan(5)
    requestGear(s, 'R')
    expect(dadKey(s)).toBe('stopFirst')
    run(s, 6)
    expect(s.engaged).toBe('R')
    expect(kmh(s)).toBeLessThan(0)
  })

  it('advance() with a big dt settles like many small steps', () => {
    const a = createState()
    const b = createState()
    requestGear(a, '3')
    requestGear(b, '3')
    for (let i = 0; i < 360; i++) advance(a, 1 / 60)
    advance(b, 6)
    expect(b.engaged).toBe('3')
    expect(a.engaged).toBe('3')
    expect(b.wOut).toBeCloseTo(a.wOut, 1)
    expect(b.aOut).toBeGreaterThan(0)
  })

  it('every gear can be reached and reports the right ratio', () => {
    for (const g of ['1', '2', '3', '4', '5', 'R'] as const) {
      const s = createState()
      requestGear(s, g)
      run(s, 6)
      expect(s.engaged).toBe(g)
      expect(ratioAbs(g)).toBeCloseTo(Math.abs(RATIO[g]), 12)
    }
  })

  it('sleeve positions and gear table agree', () => {
    for (const [, [k]] of Object.entries(GEAR_SYNC)) expect(SYNCS[k]).toBeDefined()
  })
})

describe('power flow (spec §6)', () => {
  const settle = (g: Gear) => {
    const s = createState()
    requestGear(s, g)
    run(s, 6)
    return s
  }
  it('always glows the flywheel', () => {
    expect(flowSet(createState()).has('fly')).toBe(true)
  })
  it('neutral: flywheel and input only', () => {
    expect([...flowSet(settle('N'))].sort()).toEqual(['fly', 'in'])
  })
  for (const g of ['1', '2', '3', '5'] as const)
    it(`gear ${g}: through the countershaft`, () => {
      const k = GEAR_SYNC[g][0]
      expect([...flowSet(settle(g))].sort()).toEqual(
        ['fly', 'in', 'cs', 'cs' + g, 'g' + g, 'sync' + syncSuffix(k), 'out'].sort(),
      )
    })
  it('gear 4: direct drive, countershaft not glowing', () => {
    expect([...flowSet(settle('4'))].sort()).toEqual(['fly', 'in', 'out', 'sync34'].sort())
  })
  it('reverse: through the idler', () => {
    expect([...flowSet(settle('R'))].sort()).toEqual(
      ['fly', 'in', 'cs', 'csR', 'idler', 'gR', 'sync5R', 'out'].sort(),
    )
  })
  it('clutch pressed: only the flywheel (plus blocker while syncing)', () => {
    const s = settle('3')
    s.hold = true
    run(s, 1)
    expect([...flowSet(s)]).toEqual(['fly'])
  })
})

describe("dad's line", () => {
  it('follows the state', () => {
    const s = createState()
    expect(dadKey(s)).toBe('N')
    requestGear(s, '1')
    expect(dadKey(s)).toBe('shift')
    run(s, 4)
    expect(dadKey(s)).toBe('1')
    s.rpm = 5500
    expect(dadKey(s)).toBe('highRpm')
  })
})
