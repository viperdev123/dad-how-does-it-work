import { describe, expect, it } from 'vitest'
import {
  advance,
  createState,
  dadKey,
  flowSet,
  holds,
  magnetPull,
  phase,
  refill,
  setScene,
  step,
  type CookerState,
} from './model'
import { MAGNET, MODEL, PHYS, TRIP_C } from './spec'

/** a fresh pot with the lever pressed, run until the lever pops (or the time limit) */
function cookUntilClick(
  water: number = MODEL.waterDefault,
  rice: number = MODEL.riceDefault,
  limit = 20000,
) {
  const s = createState()
  s.waterG = water
  s.riceG = rice
  step(s, 0.01)
  s.cook = true
  let t = 0
  let boil = 0
  let maxWhileWet = 0
  while (t < limit && !s.tripped) {
    advance(s, 1)
    t++
    if (s.freeG > 1e-9) maxWhileWet = Math.max(maxWhileWet, s.tempC)
    if (phase(s) === 'boiling') boil++
  }
  return { s, t, boil, maxWhileWet }
}

describe('magnet and Curie point', () => {
  it('pulls less and less as it warms, and not at all at the Curie point', () => {
    let prev = Infinity
    for (let T = 20; T <= MAGNET.curieC; T += 5) {
      const p = magnetPull(T)
      expect(p).toBeLessThan(prev)
      prev = p
    }
    expect(magnetPull(MAGNET.curieC)).toBe(0)
    expect(magnetPull(MAGNET.curieC + 20)).toBe(0)
  })

  it('lets go a little above boiling point, below the Curie point', () => {
    expect(TRIP_C).toBeGreaterThan(PHYS.boilC)
    expect(TRIP_C).toBeLessThan(MAGNET.curieC)
    expect(TRIP_C).toBeGreaterThan(101.5)
    expect(TRIP_C).toBeLessThan(102.5)
    expect(holds(PHYS.boilC)).toBe(true)
    expect(holds(TRIP_C + 0.05)).toBe(false)
  })
})

describe('pressing the lever', () => {
  it('latches on a cold pot and the heater comes on', () => {
    const s = createState()
    s.cook = true
    step(s, 0.1)
    expect(s.latched).toBe(true)
    expect(s.powerW).toBe(PHYS.cookW)
    expect(flowSet(s).has('mains')).toBe(true)
    expect(flowSet(s).has('sense')).toBe(true)
  })

  it('pops straight back up when the pot is still too hot to hold', () => {
    const s = createState()
    setScene(s, { tempC: 104 })
    s.cook = true
    step(s, 0.1)
    expect(s.latched).toBe(false)
    expect(s.cook).toBe(false)
    expect(s.powerW).toBe(0)
  })

  it('lifting the lever by hand switches to keep-warm', () => {
    const s = createState()
    s.cook = true
    advance(s, 5)
    s.cook = false
    advance(s, 1)
    expect(s.latched).toBe(false)
    expect(s.warmMode).toBe(true)
  })

  it('the lever animation follows the latch', () => {
    const s = createState()
    s.cook = true
    advance(s, 20)
    expect(s.lever).toBeGreaterThan(0.99)
    s.cook = false
    advance(s, 20)
    expect(s.lever).toBeLessThan(0.01)
  })
})

describe('boiling and the click', () => {
  it('the temperature never goes above 100 while there is free water', () => {
    const { maxWhileWet } = cookUntilClick()
    expect(maxWhileWet).toBeLessThanOrEqual(PHYS.boilC + 1e-9)
    expect(maxWhileWet).toBeGreaterThan(PHYS.boilC - 1e-6)
  })

  it('the lever pops only after the water is gone, close to the trip temperature', () => {
    const { s } = cookUntilClick()
    expect(s.tripped).toBe(true)
    expect(s.freeG).toBeLessThan(1e-6)
    expect(s.tripC).toBeGreaterThan(TRIP_C - 0.1)
    expect(s.tripC).toBeLessThan(TRIP_C + 0.5)
    expect(s.tempC).toBeGreaterThan(PHYS.boilC)
    expect(s.latched).toBe(false)
    expect(s.warmMode).toBe(true)
    expect(s.powerW === 0 || s.powerW === PHYS.warmW).toBe(true)
  })

  it('every gram of boiled water costs its latent heat (energy ledger)', () => {
    const { s } = cookUntilClick()
    const boiled = MODEL.waterDefault - s.freeG - s.absorbedG
    expect(boiled).toBeGreaterThan(20)
    expect(s.eVap).toBeCloseTo(boiled * PHYS.latent, 6)
    // heat in = heat lost + heat stored + steam
    expect(Math.abs(s.eIn - (s.eLoss + s.eHeat + s.eVap))).toBeLessThan(1e-6 * s.eIn)
  })

  it('the default load comes out cooked', () => {
    const { s } = cookUntilClick()
    expect(s.gel).toBeGreaterThanOrEqual(MODEL.doneAt * 0.95)
    expect(s.absorbedG).toBeGreaterThan(0.95 * PHYS.absorbRatio * s.riceG)
  })

  it('too little water leaves the rice under-cooked and the click comes sooner', () => {
    const ok = cookUntilClick(450, 300)
    const dry = cookUntilClick(250, 300)
    expect(dry.s.gel).toBeLessThan(ok.s.gel - 0.2)
    expect(dry.t).toBeLessThan(ok.t)
  })

  it('more water boils for longer', () => {
    const a = cookUntilClick(450, 300)
    const b = cookUntilClick(700, 300)
    expect(b.boil).toBeGreaterThan(a.boil + 200)
    expect(b.t).toBeGreaterThan(a.t)
  })

  it('more rice with the same water ends sooner', () => {
    const a = cookUntilClick(500, 200)
    const b = cookUntilClick(500, 400)
    expect(b.t).toBeLessThan(a.t)
  })

  it('rice only soaks water when it is warm', () => {
    const s = createState()
    advance(s, 30)
    expect(s.absorbedG).toBe(0)
    s.cook = true
    advance(s, 300)
    expect(s.tempC).toBeGreaterThan(PHYS.soakStartC)
    expect(s.absorbedG).toBeGreaterThan(0)
  })

  it('the temperature curve rises, flattens at 100 and then rises again', () => {
    const s = createState()
    s.cook = true
    let last = s.tempC
    let rose = 0
    for (let i = 0; i < 200 && s.tempC < 99.5; i++) {
      advance(s, 2)
      expect(s.tempC).toBeGreaterThanOrEqual(last - 1e-9)
      last = s.tempC
      rose++
    }
    expect(rose).toBeGreaterThan(50)
    advance(s, 120)
    expect(s.tempC).toBeCloseTo(PHYS.boilC, 3)
    expect(phase(s)).toBe('boiling')
  })

  it('an open lid loses more heat', () => {
    const run = (lid: boolean) => {
      const s = createState()
      s.lidOpen = lid
      s.cook = true
      advance(s, 200)
      return s.tempC
    }
    expect(run(true)).toBeLessThan(run(false) - 5)
  })
})

describe('keep-warm', () => {
  it('holds the pot between the bimetal limits and switches the heater on and off', () => {
    const s = createState()
    setScene(s, { tempC: 90, absorb: 1, freeG: 0, gel: 1, warm: true })
    let on = 0
    let off = 0
    let lo = Infinity
    let hi = -Infinity
    let was = s.warmOn
    for (let i = 0; i < 20000; i++) {
      advance(s, 1)
      if (i < 4000) continue
      lo = Math.min(lo, s.tempC)
      hi = Math.max(hi, s.tempC)
      if (s.warmOn && !was) on++
      if (!s.warmOn && was) off++
      was = s.warmOn
    }
    expect(on).toBeGreaterThan(3)
    expect(off).toBeGreaterThan(3)
    expect(lo).toBeGreaterThan(PHYS.warmLowC - 2)
    expect(hi).toBeLessThan(PHYS.warmHighC + 2)
    expect(phase(s)).toBe('warm')
  })

  it('the warm heater is weak (60 W) and flows as `warm`', () => {
    const s = createState()
    setScene(s, { tempC: 50, absorb: 1, freeG: 0, warm: true })
    advance(s, 1)
    expect(s.powerW).toBe(PHYS.warmW)
    expect(flowSet(s).has('warm')).toBe(true)
  })
})

describe('refill, setScene, dad', () => {
  it('changing water or rice means a fresh cold pot', () => {
    const { s } = cookUntilClick()
    s.waterG = 600
    step(s, 0.1)
    expect(s.tempC).toBe(PHYS.ambientC)
    expect(s.freeG).toBe(600)
    expect(s.gel).toBe(0)
    expect(s.warmMode).toBe(false)
    expect(s.latched).toBe(false)
  })

  it('refill clears the ledger', () => {
    const s = createState()
    s.cook = true
    advance(s, 50)
    expect(s.eIn).toBeGreaterThan(0)
    refill(s)
    expect(s.eIn + s.eLoss + s.eHeat + s.eVap).toBe(0)
  })

  it('setScene with cook starts a latched pot', () => {
    const s = createState()
    setScene(s, { cook: true, tempC: 80, absorb: 0.5 })
    expect(s.latched).toBe(true)
    expect(s.lever).toBe(1)
    expect(s.absorbedG).toBeGreaterThan(100)
    expect(s.senseC).toBe(80)
  })

  it('setScene is idempotent for the same patch', () => {
    const a = createState()
    const b = createState()
    const p = { waterG: 450, riceG: 300, cook: true, tempC: 62, absorb: 0.25 }
    setScene(a, p)
    setScene(b, p)
    setScene(b, p)
    expect(b).toEqual(a)
  })

  it('advance equals many small steps', () => {
    const a = createState()
    const b = createState()
    a.cook = b.cook = true
    advance(a, 100)
    for (let i = 0; i < 400; i++) step(b, 0.25)
    expect(a.tempC).toBeCloseTo(b.tempC, 9)
    expect(a.absorbedG).toBeCloseTo(b.absorbedG, 9)
  })

  it('dad says something for each situation', () => {
    const s: CookerState = createState()
    expect(dadKey(s)).toBe('rest')
    s.cook = true
    advance(s, 20)
    expect(dadKey(s)).toBe('heating')
    advance(s, 600)
    expect(['boiling', 'dry']).toContain(dadKey(s))
    const { s: done } = cookUntilClick()
    expect(dadKey(done)).toBe('click')
  })
})
