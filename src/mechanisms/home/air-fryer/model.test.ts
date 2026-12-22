import { describe, expect, it } from 'vitest'
import {
  advance,
  brownRate,
  createState,
  dadKey,
  doneness,
  dryness,
  flowSet,
  glow,
  hAW,
  hCoef,
  setScene,
  step,
  thermostat,
  timerSeconds,
  type FryerState,
} from './model'
import { MODEL, PHYS } from './spec'

/** a started fryer with a long timer */
const started = (p: Parameters<typeof setScene>[1] = {}) => {
  const s = createState()
  setScene(s, { running: true, timerMin: MODEL.timerMax, setC: 180, ...p })
  return s
}
const run = (s: FryerState, seconds: number, each?: (s: FryerState) => void) => {
  const n = Math.round(seconds / 0.1)
  for (let i = 0; i < n; i++) {
    step(s, 0.1)
    each?.(s)
  }
}

describe('heating curve', () => {
  it('starts at P / C and slows down as the losses grow', () => {
    const s = started({ setC: 200 })
    run(s, 5)
    expect((s.airC - PHYS.ambientC) / 5).toBeGreaterThan((PHYS.elementW / PHYS.airHeatCap) * 0.85)
    expect((s.airC - PHYS.ambientC) / 5).toBeLessThan(PHYS.elementW / PHYS.airHeatCap)
    const a = s.airC
    run(s, 30)
    const b = s.airC
    run(s, 30)
    const c = s.airC
    expect(b - a).toBeGreaterThan(c - b) // concave: the slope falls
    expect(c - b).toBeGreaterThan(0)
  })

  it('preheats to 180 °C in about three minutes', () => {
    const s = started()
    let t = 0
    while (s.airC < 175 && t < 600) {
      step(s, 0.1)
      t += 0.1
    }
    expect(t).toBeGreaterThan(140)
    expect(t).toBeLessThan(240)
  })

  it('could never pass the steady state P / losses', () => {
    const s = started({ setC: 200 })
    s.setC = 1000 // thermostat out of the way
    s.timeLeft = 1e6
    run(s, 4000)
    const eq = PHYS.ambientC + PHYS.elementW / PHYS.lossBase
    expect(s.airC).toBeLessThan(eq)
    expect(s.airC).toBeGreaterThan(eq - 12)
  })

  it('a fan makes the same air heat the food faster', () => {
    expect(hCoef(0)).toBe(PHYS.hNatural)
    expect(hCoef(1)).toBe(PHYS.hForced)
    expect(hCoef(1) / hCoef(0)).toBeGreaterThan(4)
    expect(hCoef(0.6)).toBeGreaterThan(hCoef(0.3))
    expect(hAW(1)).toBeCloseTo(PHYS.hForced * PHYS.foodArea, 9)
  })
})

describe('thermostat', () => {
  it('switches on below set − hyst, off above set + hyst and holds in between', () => {
    expect(thermostat(false, 170, 180, true)).toBe(true)
    expect(thermostat(true, 186, 180, true)).toBe(false)
    expect(thermostat(true, 183, 180, true)).toBe(true)
    expect(thermostat(false, 183, 180, true)).toBe(false)
    expect(thermostat(true, 100, 180, false)).toBe(false)
  })

  it('keeps the air within the band and cycles the element', () => {
    const s = started()
    run(s, 300) // preheat
    let lo = Infinity
    let hi = -Infinity
    let onTime = 0
    const clicks0 = s.clicks
    run(s, 900, (st) => {
      lo = Math.min(lo, st.airC)
      hi = Math.max(hi, st.airC)
      if (st.elementOn) onTime += 0.1
    })
    expect(lo).toBeGreaterThan(180 - PHYS.hyst - 0.6)
    expect(hi).toBeLessThan(180 + PHYS.hyst + 0.6)
    expect(s.clicks - clicks0).toBeGreaterThanOrEqual(8)
    expect(onTime / 900).toBeGreaterThan(0.2)
    expect(onTime / 900).toBeLessThan(0.8)
  })

  it('a higher setting gives hotter air', () => {
    const a = started({ setC: 120 })
    const b = started({ setC: 200 })
    run(a, 600)
    run(b, 600)
    expect(b.airC).toBeGreaterThan(a.airC + 40)
  })
})

describe('energy balance', () => {
  it('electricity in = air heating + wall losses + heat into the food', () => {
    const s = started({ setC: 200 })
    run(s, 480)
    const dAir = PHYS.airHeatCap * (s.airC - PHYS.ambientC)
    expect(s.eIn).toBeGreaterThan(100_000)
    expect(Math.abs(s.eIn - (dAir + s.eLoss + s.eFood)) / s.eIn).toBeLessThan(1e-9)
  })

  it('heat into the food = surface + core warming + water boiled off', () => {
    const s = started({ setC: 200 })
    run(s, 480)
    const dFood =
      PHYS.surfaceCap * (s.surfC - PHYS.ambientC) + PHYS.coreCap * (s.coreC - PHYS.ambientC)
    expect(s.eEvap).toBeGreaterThan(10_000)
    expect(Math.abs(s.eFood - (dFood + s.eEvap)) / s.eFood).toBeLessThan(1e-9)
    // and the water boiled off equals the latent heat
    expect(s.eEvap).toBeCloseTo((PHYS.moisture0 - s.moisture) * PHYS.latent, 3)
  })

  it('has the element power at 1500 W while on', () => {
    const s = started()
    step(s, 0.1)
    expect(s.eIn).toBeCloseTo(PHYS.elementW * 0.1, 9)
  })
})

describe('food: water, browning and doneness', () => {
  it('the surface waits at 100 °C while water boils off, then climbs', () => {
    const s = started({ setC: 200 })
    let maxWhileWet = 0
    let dryAt = -1
    run(s, 900, (st) => {
      if (st.moisture > 0) maxWhileWet = Math.max(maxWhileWet, st.surfC)
      else if (dryAt < 0) dryAt = st.surfC
    })
    expect(maxWhileWet).toBeLessThanOrEqual(PHYS.boilC + 1e-9)
    expect(s.moisture).toBe(0)
    expect(s.surfC).toBeGreaterThan(150)
  })

  it('doneness never goes down and stays at zero until the surface reaches 100 °C', () => {
    const s = started({ setC: 200 })
    let prev = 0
    let firstRise = -1
    run(s, 1200, (st) => {
      const d = doneness(st)
      expect(d).toBeGreaterThanOrEqual(prev - 1e-12)
      if (d > 0 && firstRise < 0) firstRise = st.surfC
      prev = d
    })
    expect(firstRise).toBeGreaterThanOrEqual(PHYS.boilC - 1e-6)
    expect(prev).toBeGreaterThan(MODEL.doneAt)
    expect(prev).toBeLessThanOrEqual(1)
  })

  it('no browning below 150 °C, and browning is faster when hotter', () => {
    expect(brownRate(149)).toBe(0)
    expect(brownRate(160)).toBeGreaterThan(0)
    expect(brownRate(200)).toBeGreaterThan(brownRate(170))
    const mild = started({ setC: 130 })
    run(mild, 1500)
    expect(mild.brown).toBe(0)
    expect(dryness(mild)).toBeGreaterThan(0.95) // dried, still pale
    expect(doneness(mild)).toBeLessThanOrEqual(MODEL.dryWeight + 1e-9)
  })

  it('a cool oven (80 °C) never boils the water', () => {
    const s = started({ setC: 80 })
    run(s, 1500)
    expect(s.moisture).toBe(PHYS.moisture0)
    expect(doneness(s)).toBe(0)
  })

  it('hotter air cooks faster', () => {
    const a = started({ setC: 160 })
    const b = started({ setC: 200 })
    run(a, 420)
    run(b, 420)
    expect(doneness(b)).toBeGreaterThan(doneness(a))
  })
})

describe('timer, start and safety', () => {
  it('starts the timer from the setting and counts down while powered', () => {
    const s = createState()
    s.timerMin = 5
    expect(timerSeconds(s)).toBe(300)
    s.running = true
    step(s, 0.1)
    expect(s.timeLeft).toBeCloseTo(299.9, 6)
    expect(s.elementOn).toBe(true)
    advance(s, 10)
    expect(s.timeLeft).toBeCloseTo(289.9, 6)
  })

  it('stops everything when the time is out and rings', () => {
    const s = started({ timerMin: 1 })
    advance(s, 61)
    expect(s.running).toBe(false)
    expect(s.finished).toBe(true)
    expect(s.timeLeft).toBe(0)
    expect(s.elementOn).toBe(false)
    expect(s.ding).toBeGreaterThan(0)
    expect(dadKey(s)).toBe('done')
    advance(s, 60)
    expect(s.fan).toBeLessThan(0.01)
    expect(s.airC).toBeLessThan(150)
  })

  it('pressing stop cancels the timer; starting again begins afresh', () => {
    const s = started({ timerMin: 10 })
    advance(s, 20)
    s.running = false
    step(s, 0.1)
    expect(s.timeLeft).toBe(0)
    expect(s.elementOn).toBe(false)
    s.running = true
    step(s, 0.1)
    expect(s.timeLeft).toBeCloseTo(599.9, 6)
  })

  it('cuts the power the moment the basket leaves, and the timer waits', () => {
    const s = started()
    advance(s, 120)
    expect(s.fan).toBeGreaterThan(0.99)
    const left = s.timeLeft
    s.basketIn = false
    advance(s, 20)
    expect(s.basketPos).toBeGreaterThan(0.99)
    expect(s.elementOn).toBe(false)
    expect(s.fan).toBeLessThan(0.01)
    expect(dadKey(s)).toBe('out')
    const t = s.timeLeft
    expect(left - t).toBeLessThan(5) // only until the switch opened
    advance(s, 30)
    expect(s.timeLeft).toBe(t)
    // the open chamber cools faster than a closed one
    expect(s.airC).toBeLessThan(150)
    // back in: it carries on
    s.basketIn = true
    advance(s, 20)
    expect(s.elementOn || s.fan > 0.9).toBe(true)
    expect(s.timeLeft).toBeLessThan(t)
  })

  it('the switch opens as soon as the basket moves away', () => {
    const s = started()
    advance(s, 60)
    s.basketIn = false
    let ticks = 0
    while (s.elementOn && ticks < 200) {
      step(s, 0.1)
      ticks++
    }
    expect(s.elementOn).toBe(false)
    expect(s.basketPos).toBeGreaterThanOrEqual(MODEL.switchClosedBelow)
    expect(s.basketPos).toBeLessThan(0.2)
  })
})

describe('element glow and fan', () => {
  it('the coil glows while the element is on and fades when it is off', () => {
    const s = started({ airC: 170 })
    advance(s, 3)
    expect(s.elementOn).toBe(true)
    expect(glow(s)).toBeGreaterThan(0.3)
    const hot = s.coilC
    s.running = false
    advance(s, 40)
    expect(s.coilC).toBeLessThan(hot)
    expect(glow(s)).toBe(0)
  })

  it('the fan spins up and spins the display angle', () => {
    const s = started({ airC: 25 })
    s.fan = 0
    const a0 = s.angle
    advance(s, 15)
    expect(s.fan).toBeGreaterThan(0.95)
    expect(s.angle).toBeGreaterThan(a0)
  })
})

describe('scenes, flows and time stepping', () => {
  it('setScene jumps to a settled situation', () => {
    const s = createState()
    setScene(s, {
      running: true,
      setC: 180,
      airC: 120,
      foodC: 40,
      dry: 0.5,
      brown: 0.2,
      basketIn: true,
    })
    expect(s.airC).toBe(120)
    expect(s.surfC).toBe(40)
    expect(s.coreC).toBe(40)
    expect(dryness(s)).toBeCloseTo(0.5, 9)
    expect(s.brown).toBe(0.2)
    expect(s.elementOn).toBe(true)
    expect(s.fan).toBe(1)
    expect(s.timeLeft).toBe(s.timerMin * 60)
    setScene(s, { running: false, basketIn: false })
    expect(s.elementOn).toBe(false)
    expect(s.fan).toBe(0)
    expect(s.basketPos).toBe(1)
  })

  it('lights heat and air flows from the element and the fan', () => {
    const s = started({ airC: 25 })
    expect([...flowSet(s)].sort()).toEqual(['air', 'heat'])
    s.airC = 200
    s.elementOn = thermostat(s.elementOn, s.airC, s.setC, true)
    expect([...flowSet(s)]).toEqual(['air'])
    expect(flowSet(createState()).size).toBe(0)
  })

  it('has a dad line for every situation', () => {
    expect(dadKey(createState())).toBe('rest')
    expect(dadKey(started({ airC: 60, foodC: 40 }))).toBe('preheat')
    expect(dadKey(started({ airC: 180, foodC: 100 }))).toBe('steam')
    expect(dadKey(started({ airC: 180, foodC: 170, dry: 1, brown: 0.3 }))).toBe('brown')
    expect(dadKey(started({ airC: 180, foodC: 150, dry: 1 }))).toBe('hold')
    const h = createState()
    h.airC = 120
    expect(dadKey(h)).toBe('cooling')
  })

  it('advance equals many small steps', () => {
    const a = started()
    const b = started()
    advance(a, 12)
    for (let i = 0; i < 120; i++) step(b, 0.1)
    expect(a.airC).toBeCloseTo(b.airC, 9)
    expect(a.surfC).toBeCloseTo(b.surfC, 9)
    expect(a.timeLeft).toBeCloseTo(b.timeLeft, 9)
  })
})
