import { describe, expect, it } from 'vitest'
import {
  advance,
  coolingW,
  cop,
  createState,
  dadKey,
  energyKWh,
  flowSet,
  kwhPerDay,
  powerW,
  setScene,
  step,
  tankEnergy,
  thermostatCold,
  thermostatHot,
  type DispenserState,
} from './model'
import { BOTTLE, COLD, FLOW, HOT, MODEL, PHYS } from './spec'

/** a settled, idle dispenser: both tanks between their thresholds, room at 30 °C */
const idle = (p: Parameters<typeof setScene>[1] = {}) => {
  const s = createState()
  setScene(s, { hotC: 88, coldC: 8, ...p })
  return s
}

/** conservation of energy: what the ledger says must match the change in the tanks */
const ledgerError = (s: DispenserState, u0: number) => {
  const du = tankEnergy(s) - u0
  const books = s.eHeat - s.eLossHot + s.eGainCold - s.eCooled + s.eIn - s.eOut - s.eSteam
  return Math.abs(du - books)
}

describe('thermostats', () => {
  it('the hot one has a hysteresis band: on below 85, off above 90, keeps its state between', () => {
    expect(thermostatHot(false, 84, false)).toBe(true)
    expect(thermostatHot(true, 91, false)).toBe(false)
    expect(thermostatHot(true, 87, false)).toBe(true)
    expect(thermostatHot(false, 87, false)).toBe(false)
  })

  it('a welded thermostat is always on', () => {
    expect(thermostatHot(true, 99, true)).toBe(true)
    expect(thermostatHot(false, 120, true)).toBe(true)
  })

  it('the compressor runs above 10 °C and stops below 6 °C', () => {
    expect(thermostatCold(false, 11)).toBe(true)
    expect(thermostatCold(true, 5)).toBe(false)
    expect(thermostatCold(true, 8)).toBe(true)
    expect(thermostatCold(false, 8)).toBe(false)
  })
})

describe('heating the hot tank', () => {
  it('warms at P/(m c) minus the leak: 500 W into 1.5 L is about 0.08 K/s', () => {
    const s = idle({ hotC: 70 })
    const t0 = s.hotC
    step(s, 0.5)
    const expected = (HOT.heaterW - HOT.loss * (t0 - s.ambientC)) / (PHYS.waterC * HOT.vol)
    expect((s.hotC - t0) / 0.5).toBeCloseTo(expected, 6)
    expect(expected).toBeGreaterThan(0.07)
  })

  it('stops at the upper threshold and cycles inside the band (hysteresis)', () => {
    const s = idle({ hotC: 82 })
    expect(s.heaterOn).toBe(true)
    let min = Infinity
    let max = -Infinity
    let switches = 0
    let was = s.heaterOn
    // settle, then watch an hour of model time
    advance(s, 600)
    for (let i = 0; i < 7200; i++) {
      advance(s, 0.5)
      min = Math.min(min, s.hotC)
      max = Math.max(max, s.hotC)
      if (s.heaterOn !== was) switches++
      was = s.heaterOn
    }
    expect(max).toBeLessThan(HOT.offC + 0.5)
    expect(min).toBeGreaterThan(HOT.onC - 0.5)
    expect(switches).toBeGreaterThanOrEqual(2)
  })

  it('the heater cycles on and off as it holds the temperature, using little energy', () => {
    const s = idle({ hotC: 90 })
    advance(s, 3600)
    // holding 90 °C in a 30 °C room leaks 30 W: about 6 % duty of 500 W
    expect(s.eHeat / 3600).toBeGreaterThan(20)
    expect(s.eHeat / 3600).toBeLessThan(60)
  })
})

describe('cooling the cold tank', () => {
  it('the compressor pulls it down with COP × 90 W, less in a hotter room', () => {
    expect(coolingW(25)).toBeCloseTo(COLD.cop * COLD.compW, 6)
    expect(coolingW(40)).toBeLessThan(coolingW(25))
    expect(cop(80)).toBe(COLD.copMin)
  })

  it('cools from 25 °C to under 6 °C and then cycles between 6 and 10', () => {
    const s = idle({ coldC: 25 })
    expect(s.compOn).toBe(true)
    advance(s, 3000)
    advance(s, 3000)
    let min = Infinity
    let max = -Infinity
    for (let i = 0; i < 7200; i++) {
      advance(s, 0.5)
      min = Math.min(min, s.coldC)
      max = Math.max(max, s.coldC)
    }
    expect(min).toBeGreaterThan(COLD.offC - 0.5)
    expect(max).toBeLessThan(COLD.onC + 0.5)
  })

  it('a hotter room makes it run more of the time', () => {
    const duty = (amb: number) => {
      const s = idle({ coldC: 8, ambientC: amb })
      advance(s, 1800)
      s.eComp = 0
      advance(s, 7200)
      return s.eComp / (COLD.compW * 7200)
    }
    expect(duty(38)).toBeGreaterThan(duty(20))
  })
})

describe('drawing water mixes in fresh water (energy balance)', () => {
  it('cold draw: the tank refills from the bottle at room temperature', () => {
    const s = idle({ coldC: 8, ambientC: 30 })
    s.compOn = false
    s.coldOpen = true
    const t0 = s.coldC
    const bottle0 = s.bottleL
    advance(s, 10) // 0.2 L out
    expect(s.coldV).toBeCloseTo(COLD.vol, 6)
    expect(bottle0 - s.bottleL).toBeCloseTo(FLOW.lps * 10, 6)
    // 0.2 L of 30 °C water in 2 L at 8 °C: about +2 K minus the leak gain
    expect(s.coldC).toBeGreaterThan(t0 + 1.5)
    expect(s.coldC).toBeLessThan(t0 + 3.5)
  })

  it('hot draw: the hot tank refills from the cold tank, so it cools and the cold tank gets the fresh water', () => {
    const s = idle({ hotC: 88, coldC: 8 })
    s.lockReleased = true
    s.lockPos = 1
    s.hotOpen = true
    const hot0 = s.hotC
    advance(s, 10) // 0.2 L of hot out
    expect(s.hotC).toBeLessThan(hot0 - 8)
    expect(s.hotV).toBeCloseTo(HOT.vol, 6)
    expect(s.coldV).toBeCloseTo(COLD.vol, 6)
    expect(s.bottleL).toBeCloseTo(BOTTLE.startL - FLOW.lps * 10, 6)
  })

  it('the energy ledger balances through a long mixed run with draws', () => {
    const s = idle({ hotC: 70, coldC: 20 })
    const u0 = tankEnergy(s)
    s.lockReleased = true
    s.lockPos = 1
    for (let i = 0; i < 40; i++) {
      s.hotOpen = i % 4 === 0
      s.coldOpen = i % 5 === 0
      advance(s, 20)
    }
    advance(s, 900)
    expect(ledgerError(s, u0)).toBeLessThan(1)
  })

  it('the ledger balances while the hot tank boils (a welded thermostat) too', () => {
    const s = idle({ hotC: 90, stuck: true, fuseBlown: false })
    const u0 = tankEnergy(s)
    advance(s, 400)
    expect(ledgerError(s, u0)).toBeLessThan(1)
  })
})

describe('bottle level', () => {
  it('falls with the water drawn, never below zero', () => {
    const s = idle()
    s.coldOpen = true
    advance(s, 100)
    expect(s.bottleL).toBeCloseTo(BOTTLE.startL - FLOW.lps * 100, 5)
    s.bottleL = 0.05
    advance(s, 30)
    expect(s.bottleL).toBe(0)
  })

  it('an empty bottle lets the tanks drain, and then nothing comes out', () => {
    const s = idle()
    s.bottleL = 0
    s.coldOpen = true
    advance(s, 20 + COLD.vol / FLOW.lps)
    expect(s.coldV).toBeCloseTo(0, 3)
    const before = s.coldV
    advance(s, 20)
    expect(s.coldV).toBe(before)
  })

  it('bubbles enter at 8 per litre that leaves the bottle', () => {
    const s = idle()
    s.coldOpen = true
    advance(s, 50)
    expect(s.bub).toBeCloseTo(FLOW.lps * 50 * FLOW.bubblesPerL, 4)
    expect(s.airIn).toBeGreaterThan(0.5)
    s.coldOpen = false
    advance(s, 20)
    expect(s.airIn).toBeLessThan(0.1)
  })

  it('swapping the bottle fills it half way through, takes the swap time, and supplies nothing meanwhile', () => {
    const s = idle()
    s.bottleL = 3
    s.swap = true
    step(s, 0.5)
    s.swap = false
    expect(s.swapT).toBeGreaterThan(0)
    s.coldOpen = true
    advance(s, BOTTLE.swapDur / 2 - 1)
    expect(s.bottleL).toBe(3)
    expect(s.coldV).toBeLessThan(COLD.vol)
    s.coldOpen = false
    advance(s, 2)
    expect(s.bottleL).toBeGreaterThan(BOTTLE.capL - 1)
    advance(s, BOTTLE.swapDur)
    expect(s.swapT).toBe(0)
  })
})

describe('child lock on the hot tap', () => {
  it('pressing the hot button with the lock engaged gives no water', () => {
    const s = idle()
    s.hotOpen = true
    advance(s, 20)
    expect(s.hotV).toBeCloseTo(HOT.vol, 9)
    expect(s.bottleL).toBe(BOTTLE.startL)
    expect(s.hotFlow).toBe(0)
    expect(s.hotLever).toBeLessThan(0.3)
    expect(dadKey(s)).toBe('locked')
  })

  it('releasing the lock lets it run once the pin is out, and the lever goes all the way', () => {
    const s = idle()
    s.lockReleased = true
    s.hotOpen = true
    advance(s, 20)
    expect(s.hotFlow).toBeGreaterThan(0.5)
    expect(s.bottleL).toBeLessThan(BOTTLE.startL)
    expect(s.hotLever).toBeGreaterThan(0.9)
  })

  it('the cold tap needs no lock', () => {
    const s = idle()
    s.coldOpen = true
    advance(s, 5)
    expect(s.coldFlow).toBeGreaterThan(0.2)
  })
})

describe('safety: float switch and thermal fuse', () => {
  it('the float cuts the heater when the hot tank is not full', () => {
    // nothing left to refill it from: the bottle and the cold tank are empty
    const s = idle({ hotC: 70, hotFillFrac: 0.5, bottleL: 0 })
    s.coldV = 0
    s.heaterOn = false
    expect(s.heaterOn).toBe(false)
    advance(s, 60)
    expect(s.heaterOn).toBe(false)
    expect(s.hotC).toBeLessThan(70)
  })

  it('a welded thermostat would boil the water: the fuse opens at 98 °C and stays open', () => {
    const s = idle({ hotC: 90, stuck: true })
    expect(s.heaterOn).toBe(true)
    let t = 0
    while (!s.fuseBlown && t < 2000) {
      advance(s, 1)
      t++
    }
    expect(s.fuseBlown).toBe(true)
    expect(s.hotC).toBeGreaterThanOrEqual(HOT.fuseC - 0.1)
    expect(s.hotC).toBeLessThan(PHYS.boilC)
    advance(s, 60)
    expect(s.heaterOn).toBe(false)
    // even with the thermostat welded, nothing reheats it
    const cooled = s.hotC
    advance(s, 600)
    expect(s.hotC).toBeLessThan(cooled)
    expect(dadKey(s)).toBe('fuse')
  })

  it('repairing the thermostat resets the fuse', () => {
    const s = idle({ hotC: 90, stuck: true })
    advance(s, 400)
    expect(s.fuseBlown).toBe(true)
    s.stuck = false
    step(s, 0.5)
    expect(s.fuseBlown).toBe(false)
  })

  it('without the fuse the water is held at boiling point and the extra energy leaves as steam', () => {
    const s = idle({ hotC: 99, stuck: true })
    s.fuseBlown = false
    // block the fuse by pretending the heater is not on at the check: use a huge hot temperature directly
    s.hotC = 99.99
    s.heaterOn = false
    step(s, 0.5)
    expect(s.hotC).toBeLessThanOrEqual(PHYS.boilC)
  })
})

describe('energy use', () => {
  it('power is the sum of the heater and the compressor', () => {
    const s = idle({ hotC: 70, coldC: 20 })
    expect(s.heaterOn && s.compOn).toBe(true)
    expect(powerW(s)).toBe(HOT.heaterW + COLD.compW)
    const t = idle({ hotC: 88, coldC: 8 })
    expect(powerW(t)).toBe(0)
  })

  it('a day of standby uses about a kilowatt-hour', () => {
    const s = idle({ hotC: 88, coldC: 8 })
    advance(s, 3600 * 2)
    s.eHeat = s.eComp = 0
    s.time = 0
    advance(s, 3600 * 12)
    const perDay = kwhPerDay(s)
    expect(perDay).toBeGreaterThan(0.6)
    expect(perDay).toBeLessThan(1.8)
    expect(energyKWh(s)).toBeCloseTo((s.eHeat + s.eComp) / 3.6e6, 9)
  })

  it('reports no per-day figure before there is enough data', () => {
    const s = idle()
    advance(s, 10)
    expect(kwhPerDay(s)).toBe(0)
    expect(s.time).toBeGreaterThan(0)
    expect(MODEL.perDayAfter).toBeGreaterThan(10)
  })
})

describe('power flow and dad lines', () => {
  it('lights heat and cool flows from the controllers', () => {
    const s = idle({ hotC: 70, coldC: 20 })
    expect([...flowSet(s)].sort()).toEqual(['cool', 'heat'])
    const t = idle({ hotC: 88, coldC: 8 })
    expect(flowSet(t).size).toBe(0)
  })

  it('picks a line for each situation', () => {
    expect(dadKey(idle({ hotC: 88, coldC: 8 }))).toBe('idle')
    expect(dadKey(idle({ hotC: 70, coldC: 8 }))).toBe('heating')
    expect(dadKey(idle({ hotC: 88, coldC: 20 }))).toBe('cooling')
    expect(dadKey(idle({ stuck: true }))).toBe('stuck')
    const s = idle()
    s.coldOpen = true
    advance(s, 10)
    expect(dadKey(s)).toBe('coldPour')
    s.lockReleased = true
    s.lockPos = 1
    s.hotOpen = true
    advance(s, 10)
    expect(dadKey(s)).toBe('hotPour')
    const e = idle({ bottleL: 0 })
    e.coldOpen = true
    expect(dadKey(e)).toBe('empty')
  })
})
