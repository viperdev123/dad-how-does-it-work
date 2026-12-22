import { describe, expect, it } from 'vitest'
import {
  advance,
  compStatus,
  copOf,
  createState,
  cycle,
  dadKey,
  evaluate,
  fanFactor,
  flowSet,
  heatMap,
  psat,
  setScene,
  stages,
  step,
  tintOf,
  toKelvin,
} from './model'
import { MODEL, PHYS } from './spec'

const tau = PHYS.roomC / PHYS.uaEnv

describe('refrigeration cycle', () => {
  it('COP is the Carnot fraction times T_evap / (T_cond − T_evap), in kelvin', () => {
    expect(copOf(10, 45)).toBeCloseTo((PHYS.eta * 283.15) / 35, 9)
    // a smaller lift is more efficient
    expect(copOf(10, 35)).toBeGreaterThan(copOf(10, 45))
    // and a colder evaporator is less efficient for the same condenser
    expect(copOf(0, 45)).toBeLessThan(copOf(10, 45))
  })

  it('the cycle returns the COP of its own evaporator and condenser temperatures', () => {
    for (const [r, o, f] of [
      [30, 35, 0.8],
      [24, 45, 1],
      [26, 25, 0.6],
    ] as const) {
      const c = cycle(r, o, f)
      expect(c.cop).toBeCloseTo(copOf(c.tEvap, c.tCond), 9)
      expect(c.cop).toBeCloseTo((PHYS.eta * toKelvin(c.tEvap)) / (c.tCond - c.tEvap), 9)
    }
  })

  it('electric power = Q_cool / COP and Q_hot = Q_cool + W (energy balance)', () => {
    for (const [r, o, f, sp] of [
      [30, 35, 0.8, 1],
      [24, 45, 1, 1],
      [26, 25, 0.6, 0.5],
      [22, 38, 0.8, 0.2],
    ] as const) {
      const c = cycle(r, o, f, sp)
      expect(c.w).toBeCloseTo(c.qCool / c.cop, 9)
      expect(c.qHot).toBeCloseTo(c.qCool + c.w, 9)
      expect(c.qHot).toBeGreaterThan(c.qCool)
    }
  })

  it('a nominal day gives realistic numbers (≈3.4 kW cooling for ≈1 kW electric, COP ≈3.5)', () => {
    const c = cycle(30, 35, fanFactor('2'))
    expect(c.qCool).toBeGreaterThan(3000)
    expect(c.qCool).toBeLessThan(3800)
    expect(c.w).toBeGreaterThan(800)
    expect(c.w).toBeLessThan(1200)
    expect(c.cop).toBeGreaterThan(3)
    expect(c.cop).toBeLessThan(4)
  })

  it('the coils obey their heat-exchanger equations and the evaporator is colder than the room', () => {
    const f = fanFactor('2')
    const c = cycle(27, 35, f)
    expect(c.tEvap).toBeLessThan(27)
    expect(c.tCond).toBeGreaterThan(35)
    expect(c.tEvap).toBeCloseTo(27 - c.qCool / (PHYS.uaEvap * f), 1)
    expect(c.tCond).toBeCloseTo(35 + c.qHot / PHYS.uaCond, 1)
  })

  it('a hotter day lowers the COP and the capacity', () => {
    const cool = cycle(26, 28, 0.8)
    const hot = cycle(26, 42, 0.8)
    expect(hot.cop).toBeLessThan(cool.cop)
    expect(hot.qCool).toBeLessThan(cool.qCool)
    expect(hot.tCond).toBeGreaterThan(cool.tCond)
  })

  it('a faster indoor fan warms the coil and improves the COP', () => {
    const low = cycle(27, 35, fanFactor('1'))
    const high = cycle(27, 35, fanFactor('3'))
    expect(high.tEvap).toBeGreaterThan(low.tEvap)
    expect(high.cop).toBeGreaterThan(low.cop)
  })

  it('a stopped compressor moves no heat', () => {
    const c = cycle(27, 35, 0.8, 0)
    expect(c).toMatchObject({ qCool: 0, qHot: 0, w: 0, cop: 0, tEvap: 27, tCond: 35 })
  })

  it('the pressure curve matches R32 data', () => {
    expect(psat(0)).toBeCloseTo(8.1, 0)
    expect(Math.abs(psat(20) - 14.8) / 14.8).toBeLessThan(0.03)
    expect(Math.abs(psat(50) - 31.3) / 31.3).toBeLessThan(0.03)
  })

  it('the gas leaves the compressor much hotter than the condenser, the liquid slightly below it', () => {
    const c = cycle(30, 35, 0.8)
    const st = stages(c.tEvap, c.tCond)
    expect(st.high).toBeGreaterThan(st.low * 2)
    expect(st.discharge).toBeGreaterThan(c.tCond + 20)
    expect(st.discharge).toBeLessThan(110)
    expect(st.liquid).toBeLessThan(c.tCond)
    expect(st.valveOut).toBe(c.tEvap)
    expect(st.suction).toBeGreaterThan(c.tEvap)
  })
})

describe('room and thermostat', () => {
  it('with the power off the room follows a first-order curve to T_out + q/UA with τ = C/UA', () => {
    const s = createState()
    setScene(s, { power: false, compOn: false, roomTemp: 24, outTemp: 36 })
    const tInf = 36 + PHYS.qInt / PHYS.uaEnv
    advance(s, tau)
    const expected = tInf + (24 - tInf) * Math.exp(-1)
    expect(Math.abs(s.roomTemp - expected)).toBeLessThan(0.02)
    advance(s, 4 * tau)
    expect(Math.abs(s.roomTemp - tInf)).toBeLessThan(0.1)
  })

  it('the first-order rate with the compressor on matches (gain − Q_cool) / C', () => {
    const s = createState()
    setScene(s, { power: true, compOn: true, roomTemp: 30, setTemp: 16, outTemp: 35 })
    const gain = PHYS.uaEnv * (35 - 30) + PHYS.qInt
    const t0 = s.roomTemp
    step(s, 1)
    expect((s.roomTemp - t0) / 1).toBeCloseTo((gain - s.qCool) / PHYS.roomC, 6)
    expect(s.roomTemp).toBeLessThan(t0)
  })

  it('cools monotonically towards the set point', () => {
    const s = createState()
    setScene(s, { power: true, compOn: true, roomTemp: 32, setTemp: 24, outTemp: 35 })
    let prev = s.roomTemp
    for (let i = 0; i < 4000; i++) {
      advance(s, 1)
      if (!s.compOn) break
      expect(s.roomTemp).toBeLessThanOrEqual(prev + 1e-9)
      prev = s.roomTemp
    }
    expect(s.compOn).toBe(false)
    expect(s.roomTemp).toBeLessThanOrEqual(24 - PHYS.hyst + 0.05)
    expect(s.roomTemp).toBeGreaterThan(24 - PHYS.hyst - 0.5)
  })

  it('the thermostat has hysteresis: off at set − 1, on again only at set + 1', () => {
    const s = createState()
    setScene(s, { power: true, compOn: true, roomTemp: 24.5, setTemp: 24, outTemp: 35 })
    step(s, 1)
    expect(s.compOn).toBe(true) // 24.5 is inside the band: keeps running
    setScene(s, { roomTemp: 23.05 })
    step(s, 1)
    expect(s.compOn).toBe(true) // still above set − 1
    setScene(s, { roomTemp: 22.95 })
    step(s, 1)
    expect(s.compOn).toBe(false)
    setScene(s, { roomTemp: 24.5, compOn: false })
    step(s, 1)
    expect(s.compOn).toBe(false) // inside the band: stays off
    setScene(s, { roomTemp: 25.05 })
    step(s, 1)
    expect(s.compOn).toBe(true)
  })

  it('cycles on and off around the set point in a long run, never leaving the band by much', () => {
    const s = createState()
    setScene(s, { power: true, compOn: true, roomTemp: 26, setTemp: 24, outTemp: 35 })
    let switches = 0
    let was = s.compOn
    let lo = 99
    let hi = -99
    for (let i = 0; i < 4 * 3600; i++) {
      advance(s, 1)
      if (s.compOn !== was) switches++
      was = s.compOn
      if (i > 1800) {
        lo = Math.min(lo, s.roomTemp)
        hi = Math.max(hi, s.roomTemp)
      }
    }
    expect(switches).toBeGreaterThanOrEqual(6)
    expect(lo).toBeGreaterThan(24 - PHYS.hyst - 0.6)
    expect(hi).toBeLessThan(24 + PHYS.hyst + 0.6)
  })

  it('the compressor waits the minimum off time before restarting', () => {
    const s = createState()
    setScene(s, { power: true, compOn: true, roomTemp: 22.9, setTemp: 24, outTemp: 35 })
    step(s, 1)
    expect(s.compOn).toBe(false)
    s.roomTemp = 30 // far too warm
    for (let t = 0; t < PHYS.minOff - 5; t += 1) step(s, 1)
    expect(s.compOn).toBe(false)
    expect(compStatus(s)).toBe('wait')
    for (let t = 0; t < 10; t += 1) step(s, 1)
    expect(s.compOn).toBe(true)
  })

  it('switching the power off stops the compressor and the run ramps to zero', () => {
    const s = createState()
    setScene(s, { power: true, compOn: true, roomTemp: 30 })
    s.power = false
    advance(s, 400)
    expect(s.compOn).toBe(false)
    expect(s.run).toBe(0)
    expect(s.qCool).toBe(0)
    expect(compStatus(s)).toBe('off')
  })

  it('electric energy adds up power × time', () => {
    const s = createState()
    setScene(s, { power: true, compOn: true, roomTemp: 32, setTemp: 16 })
    const w = s.wElec
    advance(s, 60)
    expect(s.energyKwh).toBeGreaterThan((w * 55) / 3.6e6)
    expect(s.energyKwh).toBeLessThan((w * 65) / 3.6e6)
  })

  it('advance in one go equals the same time in small steps', () => {
    const a = createState()
    const b = createState()
    setScene(a, { compOn: true, roomTemp: 31 })
    setScene(b, { compOn: true, roomTemp: 31 })
    advance(a, 40)
    for (let i = 0; i < 20; i++) advance(b, 2)
    expect(a.roomTemp).toBeCloseTo(b.roomTemp, 9)
    expect(a.energyKwh).toBeCloseTo(b.energyKwh, 12)
  })

  it('setScene jumps to a settled situation and recomputes the cycle', () => {
    const s = createState()
    setScene(s, { power: true, setTemp: 20, outTemp: 40, fan: '3', roomTemp: 28, compOn: true })
    expect(s.compOn).toBe(true)
    expect(s.run).toBe(1)
    expect(s.qCool).toBeGreaterThan(2500)
    expect(s.tCond).toBeGreaterThan(40)
    setScene(s, { compOn: false })
    expect(s.run).toBe(0)
    expect(s.qCool).toBe(0)
  })

  it('the default animation speed makes one real second about a model minute', () => {
    expect(MODEL.timeBase * MODEL.animDefault).toBe(60)
  })
})

describe('colours, flow and dad', () => {
  it('the evaporator side runs cold and the outdoor side hot while cooling', () => {
    const s = createState()
    setScene(s, { compOn: true, roomTemp: 30, outTemp: 35 })
    const h = heatMap(s)
    expect(h['evaporator-coil']).toBeLessThan(-0.5)
    expect(h['suction-line']).toBeLessThan(0)
    expect(h['expansion-valve']).toBeLessThan(-0.5)
    expect(h['discharge-line']).toBeGreaterThan(0.9)
    expect(h['condenser-coil']).toBeGreaterThan(0.2)
    expect(h['liquid-line']).toBeGreaterThan(0)
    expect(h.compressor).toBeGreaterThan(0.5)
  })

  it('everything is neutral when the compressor is stopped', () => {
    const s = createState()
    setScene(s, { compOn: false })
    for (const v of Object.values(heatMap(s))) expect(Math.abs(v)).toBeLessThan(1e-9)
  })

  it('tint is signed and clamped', () => {
    expect(tintOf(0)).toBe(0)
    expect(tintOf(1000)).toBe(1)
    expect(tintOf(-1000)).toBe(-1)
  })

  it('the refrigerant circulates only while the compressor runs', () => {
    const s = createState()
    setScene(s, { compOn: true })
    const on = flowSet(s)
    for (const id of ['evap', 'suction', 'discharge', 'cond', 'liquid', 'valve'])
      expect(on.has(id)).toBe(true)
    setScene(s, { compOn: false })
    expect(flowSet(s).size).toBe(0)
  })

  it("dad's line follows the situation", () => {
    const s = createState()
    setScene(s, { power: false, compOn: false })
    expect(dadKey(s)).toBe('off')
    setScene(s, { power: true, compOn: true, outTemp: 35 })
    expect(dadKey(s)).toBe('cooling')
    setScene(s, { outTemp: 44 })
    expect(dadKey(s)).toBe('hotday')
    setScene(s, { compOn: false, roomTemp: 24, setTemp: 24 })
    expect(dadKey(s)).toBe('idle')
    evaluate(s)
  })
})
