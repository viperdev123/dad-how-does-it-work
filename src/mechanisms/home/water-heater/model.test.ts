import { describe, expect, it } from 'vitest'
import {
  advance,
  bodyCurrentMa,
  createState,
  currentOf,
  dadKey,
  deltaT,
  flowOf,
  flowSet,
  heatMap,
  idealOutlet,
  knobPower,
  leakageMa,
  liftOf,
  outletTemp,
  reedLift,
  resistanceOf,
  setScene,
  steadyChamber,
  tintOf,
  touchVolts,
  type HeaterState,
} from './model'
import { DIMS, PHYS } from './spec'

/** Run `seconds` of model time in one-second slices. */
const run = (s: HeaterState, seconds: number) => {
  for (let t = 0; t < seconds; t++) advance(s, 1, 0.01)
}
const scene = (p: Parameters<typeof setScene>[1]) => {
  const s = createState()
  setScene(s, p)
  return s
}

describe('water heater formulas', () => {
  it('ΔT = P / (ṁ c)', () => {
    // 4.5 kW into 4 L/min: ṁ = 1/15 kg/s
    expect(deltaT(4500, 4)).toBeCloseTo(4500 / ((4 / 60) * PHYS.cWater), 9)
    expect(deltaT(4500, 4)).toBeCloseTo(16.1, 1)
    expect(idealOutlet(4500, 4, 25)).toBeCloseTo(41.1, 1)
  })

  it('twice the flow gives half the rise, twice the power gives twice the rise', () => {
    expect(deltaT(4500, 8)).toBeCloseTo(deltaT(4500, 4) / 2, 9)
    expect(deltaT(4500, 4)).toBeCloseTo(2 * deltaT(2250, 4), 9)
  })

  it('no flow means an unbounded rise', () => {
    expect(deltaT(4500, 0)).toBe(Infinity)
  })

  it('current is P / 230 V and the elements match the knob', () => {
    expect(currentOf(4500)).toBeCloseTo(19.57, 2)
    expect(resistanceOf(1800) * currentOf(1800) ** 2).toBeCloseTo(1800, 6)
    expect(knobPower('off')).toBe(0)
    expect(knobPower('low')).toBe(1800)
    expect(knobPower('mid')).toBe(2700)
    expect(knobPower('high')).toBe(knobPower('low') + knobPower('mid'))
    expect(knobPower('nonsense')).toBe(0)
  })

  it('the tap sets the flow linearly and is clamped', () => {
    expect(flowOf(0)).toBe(0)
    expect(flowOf(50)).toBeCloseTo(PHYS.qMax / 2, 9)
    expect(flowOf(200)).toBe(PHYS.qMax)
    expect(flowOf(-1)).toBe(0)
  })

  it('the piston rises with flow up to its end stop and the reed sits where the switch closes', () => {
    expect(liftOf(0)).toBe(0)
    expect(liftOf(1)).toBeLessThan(liftOf(2))
    expect(liftOf(100)).toBe(DIMS.sensor.stroke)
    expect(reedLift()).toBeGreaterThan(0)
    expect(reedLift()).toBeLessThan(DIMS.sensor.stroke)
  })
})

describe('flow switch', () => {
  it('does not heat below the threshold flow and heats above it', () => {
    const low = scene({ tap: 15, knob: 'high' }) // 1.2 L/min
    expect(low.flow).toBeLessThan(PHYS.switchOn)
    expect(low.reed).toBe(false)
    expect(low.heating).toBe(false)
    expect(low.power).toBe(0)
    expect(low.current).toBe(0)
    run(low, 300)
    expect(Math.abs(low.chamberTemp - low.inletTemp)).toBeLessThan(1)

    const ok = scene({ tap: 25, knob: 'high' }) // 2 L/min
    expect(ok.reed).toBe(true)
    expect(ok.power).toBe(4500)
    expect(ok.chamberTemp).toBeGreaterThan(ok.inletTemp + 20)
  })

  it('has hysteresis: it closes at 1.5 L/min and only opens again below 1.2', () => {
    const s = scene({ tap: 0, knob: 'high' })
    const sweep = (tap: number) => {
      s.tap = tap
      advance(s, 1, 0.01)
      return s.reed
    }
    expect(sweep((100 * 1.4) / PHYS.qMax)).toBe(false)
    expect(sweep((100 * 1.5) / PHYS.qMax)).toBe(true)
    expect(sweep((100 * 1.3) / PHYS.qMax)).toBe(true) // between the two thresholds: stays closed
    expect(sweep((100 * 1.19) / PHYS.qMax)).toBe(false)
    expect(sweep((100 * 1.3) / PHYS.qMax)).toBe(false) // and stays open on the way up
  })

  it('shuts the heater off at once when the tap is closed', () => {
    const s = scene({ tap: 50, knob: 'high' })
    expect(s.heating).toBe(true)
    s.tap = 0
    advance(s, 1, 0.01)
    expect(s.heating).toBe(false)
    expect(s.power).toBe(0)
  })

  it('a jammed sensor keeps the switch closed with no flow', () => {
    const s = scene({ tap: 0, knob: 'high', jammed: true })
    expect(s.reed).toBe(true)
    expect(s.heating).toBe(true)
  })
})

describe('chamber temperature', () => {
  it('settles on the steady state, close to ΔT = P/(ṁc) plus the inlet temperature', () => {
    const s = scene({ tap: 50, knob: 'high', inletTemp: 25 })
    const target = steadyChamber(4500, 4, 25)
    s.chamberTemp = 25
    run(s, 400)
    expect(s.chamberTemp).toBeCloseTo(target, 2)
    // the loss to the housing is small, so the ideal formula is within 1 K
    expect(Math.abs(s.chamberTemp - idealOutlet(4500, 4, 25))).toBeLessThan(1)
    expect(outletTemp(s)).toBe(s.chamberTemp)
  })

  it('heat balance: electric power = water heating + loss', () => {
    const s = scene({ tap: 50, knob: 'high' })
    const mc = (s.flow / 60) * PHYS.cWater
    const water = mc * (s.chamberTemp - s.inletTemp)
    const loss = PHYS.loss * (s.chamberTemp - PHYS.ambient)
    expect(water + loss).toBeCloseTo(s.power, 3)
  })

  it('opening the tap more makes the water cooler at the same power', () => {
    const a = scene({ tap: 30, knob: 'high' })
    const b = scene({ tap: 90, knob: 'high' })
    expect(a.chamberTemp).toBeGreaterThan(b.chamberTemp + 10)
  })

  it('a hotter knob setting gives hotter water, a warmer inlet shifts it up', () => {
    const lo = scene({ tap: 40, knob: 'low' })
    const hi = scene({ tap: 40, knob: 'high' })
    expect(hi.chamberTemp).toBeGreaterThan(lo.chamberTemp)
    const warm = scene({ tap: 40, knob: 'high', inletTemp: 32 })
    expect(warm.chamberTemp - hi.chamberTemp).toBeGreaterThan(5)
  })

  it('with the knob off the water stays at inlet temperature', () => {
    const s = scene({ tap: 50, knob: 'off', inletTemp: 20 })
    expect(Math.abs(s.chamberTemp - 20)).toBeLessThan(1)
    expect(s.power).toBe(0)
  })

  it('never exceeds the boiling limit, and the temperature is monotonic when heating from cold', () => {
    const s = scene({ tap: 20, knob: 'high', jammed: true, inletTemp: 35 })
    let max = 0
    for (let t = 0; t < 600; t++) {
      advance(s, 1, 0.01)
      max = Math.max(max, s.chamberTemp)
    }
    expect(max).toBeLessThanOrEqual(PHYS.boil)
    const m = scene({ tap: 50, knob: 'high' })
    m.chamberTemp = 25
    let prev = m.chamberTemp
    for (let t = 0; t < 60; t++) {
      advance(m, 1, 0.01)
      expect(m.chamberTemp).toBeGreaterThanOrEqual(prev - 1e-9)
      prev = m.chamberTemp
    }
  })

  it('advance does not depend on the size of the step', () => {
    const a = scene({ tap: 40, knob: 'high' })
    const b = scene({ tap: 40, knob: 'high' })
    a.chamberTemp = b.chamberTemp = 25
    advance(a, 30, 0.1)
    for (let i = 0; i < 30; i++) advance(b, 1, 0.1 / 30)
    expect(a.chamberTemp).toBeCloseTo(b.chamberTemp, 6)
  })
})

describe('thermal cut-out', () => {
  it('opens at 85 °C when the sensor is jammed and there is no water, and resets at 60 °C', () => {
    const s = scene({ tap: 0, knob: 'high', jammed: true })
    expect(s.cutoutOpen).toBe(false)
    let opened = false
    let peak = 0
    let closedAfter = false
    for (let t = 0; t < 800; t++) {
      advance(s, 1, 0.01)
      peak = Math.max(peak, s.chamberTemp)
      if (s.cutoutOpen) {
        opened = true
        expect(s.power).toBe(0)
        expect(s.heating).toBe(false)
      } else if (opened) closedAfter = true
    }
    expect(opened).toBe(true)
    expect(closedAfter).toBe(true)
    // the sheath overshoots a little within one sub-step, never by much
    expect(peak).toBeGreaterThanOrEqual(PHYS.cutoutOpen)
    expect(peak).toBeLessThan(PHYS.cutoutOpen + 5)
  })

  it('stays open until the water has cooled below the reset temperature', () => {
    const s = scene({ tap: 0, knob: 'high', jammed: true })
    for (let t = 0; t < 200 && !s.cutoutOpen; t++) advance(s, 1, 0.01)
    expect(s.cutoutOpen).toBe(true)
    while (s.chamberTemp > PHYS.cutoutClose + 1) {
      expect(s.cutoutOpen).toBe(true)
      advance(s, 1, 0.01)
    }
    run(s, 5)
    expect(s.cutoutOpen).toBe(false)
  })

  it('normal use never trips it', () => {
    for (const tap of [20, 30, 50, 100]) {
      const s = scene({ tap, knob: 'high', inletTemp: 5 })
      run(s, 500)
      expect(s.cutoutOpen, `tap ${tap}`).toBe(false)
      expect(s.chamberTemp).toBeLessThan(PHYS.cutoutOpen)
    }
  })

  it('the relief valve only opens near boiling', () => {
    expect(scene({ tap: 50 }).relief).toBe(false)
    const s = scene({ tap: 50 })
    s.chamberTemp = PHYS.reliefTemp + 1
    advance(s, 0.01, 0.01)
    expect(s.relief).toBe(true)
  })
})

describe('earth leakage breaker and earth wire', () => {
  it('the test button injects 35 mA and trips the breaker, which cuts the heater', () => {
    const s = scene({ tap: 50, knob: 'high' })
    expect(s.elcbOn).toBe(true)
    expect(s.heating).toBe(true)
    s.testHeld = true
    expect(PHYS.testMa).toBeGreaterThanOrEqual(PHYS.elcbTripMa)
    advance(s, 1, 0.01)
    expect(s.elcbOn).toBe(false)
    expect(s.heating).toBe(false)
    expect(s.power).toBe(0)
    expect(s.clicks).toBeGreaterThan(0)
  })

  it('does not trip on its own in normal use', () => {
    const s = scene({ tap: 50, knob: 'high' })
    run(s, 200)
    expect(s.elcbOn).toBe(true)
    expect(s.leakMa).toBe(0)
  })

  it('a fault with the earth wire connected trips at once and leaves almost no voltage on the body', () => {
    const s = scene({ tap: 50, knob: 'high', fault: true, earthed: true })
    expect(leakageMa(createStateWith({ fault: true, earthed: true }))).toBeGreaterThan(1000)
    expect(touchVolts({ elcbOn: true, fault: true, earthed: true })).toBeLessThan(5)
    advance(s, 1, 0.01)
    expect(s.elcbOn).toBe(false)
    expect(s.touchV).toBe(0)
    expect(s.leakTimer).toBeGreaterThan(0)
    expect(flowSet(s).has('earth')).toBe(true)
  })

  it('a fault without the earth wire does not trip and the body stays at 230 V', () => {
    const s = scene({ tap: 50, knob: 'high', fault: true, earthed: false })
    run(s, 50)
    expect(s.elcbOn).toBe(true)
    expect(s.leakMa).toBe(0)
    expect(s.touchV).toBe(PHYS.volts)
    expect(s.touchV).toBeGreaterThan(PHYS.safeTouchV)
    expect(dadKey(s)).toBe('danger')
    // whoever touches it gets far more than the breaker rating, about 150 mA
    expect(bodyCurrentMa(s.touchV)).toBeGreaterThan(5 * PHYS.elcbTripMa)
  })

  it('connecting the earth wire to a faulty heater trips the breaker straight away', () => {
    const s = scene({ tap: 50, knob: 'high', fault: true, earthed: false })
    s.earthed = true
    advance(s, 1, 0.01)
    expect(s.elcbOn).toBe(false)
  })

  it('switching the breaker back on while the fault remains trips it again', () => {
    const s = scene({ tap: 50, knob: 'high', fault: true, earthed: true, elcbOn: false })
    s.elcbOn = true
    advance(s, 1, 0.01)
    expect(s.elcbOn).toBe(false)
    s.fault = false
    s.elcbOn = true
    advance(s, 1, 0.01)
    expect(s.elcbOn).toBe(true)
    expect(s.heating).toBe(true)
  })

  it('with the breaker off nothing heats and nothing is live', () => {
    const s = scene({ tap: 50, knob: 'high', elcbOn: false, fault: true, earthed: false })
    expect(s.heating).toBe(false)
    expect(s.touchV).toBe(0)
    expect(s.leakMa).toBe(0)
  })
})

function createStateWith(p: Partial<HeaterState>): HeaterState {
  return { ...createState(), ...p }
}

describe('scenes, colours, flow and dad', () => {
  it('setScene opens a settled scene from any state', () => {
    const s = createState()
    s.chamberTemp = 90
    s.cutoutOpen = true
    setScene(s, { tap: 50, knob: 'high', inletTemp: 25, elcbOn: true })
    expect(s.cutoutOpen).toBe(false)
    expect(s.chamberTemp).toBeCloseTo(steadyChamber(4500, 4, 25), 6)
    expect(s.heating).toBe(true)
    expect(s.glow).toBeCloseTo(1, 9)
    expect(s.piston).toBeCloseTo(liftOf(4), 9)
  })

  it('setScene without water starts the chamber at room temperature', () => {
    const s = scene({ tap: 0, knob: 'high', jammed: true })
    expect(s.chamberTemp).toBe(PHYS.ambient)
  })

  it('tints: cold water is negative, hot is positive, no water means a neutral pipe', () => {
    expect(tintOf(-10)).toBeLessThan(0)
    expect(tintOf(10)).toBeGreaterThan(0)
    expect(tintOf(1000)).toBe(1)
    expect(tintOf(-1000)).toBe(-1)
    const cold = heatMap(scene({ tap: 50, knob: 'off', inletTemp: 5 }))
    expect(cold['chamber-water']).toBeLessThan(0)
    expect(cold['inlet-pipe']).toBeLessThan(0)
    const hot = heatMap(scene({ tap: 30, knob: 'high' }))
    expect(hot['chamber-water']).toBeGreaterThan(0.2)
    expect(hot['outlet-pipe']).toBeGreaterThan(0)
    expect(heatMap(scene({ tap: 0, knob: 'off' }))['inlet-pipe']).toBeCloseTo(0, 9)
  })

  it('flow set: water while flowing, power while heating', () => {
    expect([...flowSet(scene({ tap: 50, knob: 'high' }))].sort()).toEqual(['power', 'water'])
    expect([...flowSet(scene({ tap: 50, knob: 'off' }))]).toEqual(['water'])
    expect([...flowSet(scene({ tap: 0, knob: 'high' }))]).toEqual([])
  })

  it('dad key follows the situation in priority order', () => {
    expect(dadKey(scene({ tap: 50, knob: 'high' }))).toBe('heating')
    expect(dadKey(scene({ tap: 15, knob: 'high' }))).toBe('lowflow')
    expect(dadKey(scene({ tap: 0, knob: 'high' }))).toBe('closed')
    expect(dadKey(scene({ tap: 50, knob: 'off' }))).toBe('cold')
    expect(dadKey(scene({ tap: 30, knob: 'high' }))).toBe('scald')
    expect(dadKey(scene({ tap: 50, knob: 'high', elcbOn: false }))).toBe('tripped')
    expect(dadKey(scene({ tap: 0, knob: 'high', jammed: true }))).toBe('jam')
    expect(dadKey(scene({ tap: 50, fault: true, earthed: false }))).toBe('danger')
    const c = scene({ tap: 0, knob: 'high', jammed: true })
    c.cutoutOpen = true
    c.chamberTemp = 80
    advance(c, 0.01, 0.01)
    expect(dadKey(c)).toBe('cutout')
  })
})
