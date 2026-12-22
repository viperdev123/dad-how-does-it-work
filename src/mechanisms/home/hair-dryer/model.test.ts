import { describe, expect, it } from 'vitest'
import {
  advance,
  capacityRate,
  coilOn,
  coilPower,
  createState,
  current,
  dadKey,
  equilibriumOmega,
  flowSet,
  glowOf,
  heatExchange,
  idealOutlet,
  loadTorque,
  massFlow,
  motorPower,
  motorTorque,
  motorVoltage,
  setScene,
  step,
  totalPower,
  airSpeed,
  rpmOf,
  type DryerState,
} from './model'
import { MODEL, PHYS } from './spec'

const settled = (p: Parameters<typeof setScene>[1]): DryerState => {
  const s = createState()
  setScene(s, p)
  return s
}
const run = (s: DryerState, seconds: number, dt = 0.05) => {
  for (let t = 0; t < seconds; t += dt) advance(s, dt)
}

describe('the DC motor', () => {
  it('settles where the motor torque equals the fan drag', () => {
    for (const v of [0.5, 1]) {
      const w = equilibriumOmega(v)
      expect(motorTorque(v, w)).toBeCloseTo(loadTorque(w), 6)
    }
  })

  it('runs at about 16,000 rpm on high and clearly slower on low', () => {
    const hi = equilibriumOmega(1)
    const lo = equilibriumOmega(0.5)
    expect(rpmOf(hi)).toBeGreaterThan(14000)
    expect(rpmOf(hi)).toBeLessThan(18000)
    expect(lo).toBeLessThan(hi * 0.65)
    expect(lo).toBeGreaterThan(hi * 0.4)
  })

  it('never drives backwards through the diodes, even when slowed down while spinning fast', () => {
    expect(motorTorque(0.5, equilibriumOmega(1))).toBe(0)
    expect(motorTorque(0, 100)).toBe(0)
  })

  it('reaches 95% of the high speed in 0.3–3 s and coasts to a stop after switch-off', () => {
    const s = createState()
    s.speed = '2'
    let t = 0
    const target = equilibriumOmega(1)
    while (s.omega < 0.95 * target && t < 10) {
      step(s, 0.01)
      t += 0.01
    }
    expect(t).toBeGreaterThan(0.3)
    expect(t).toBeLessThan(3)
    expect(s.omega).toBeLessThan(target * 1.0001)
    s.speed = '0'
    run(s, 0.5)
    expect(s.omega).toBeGreaterThan(0) // still spinning on inertia
    run(s, 30)
    expect(s.omega).toBe(0)
  })

  it('draws about 30 W on high and its power is voltage × speed × torque', () => {
    const s = settled({ speed: '2', heat: '0' })
    expect(motorPower(s)).toBeGreaterThan(20)
    expect(motorPower(s)).toBeLessThan(45)
    expect(motorVoltage(s)).toBe(1)
    const lo = settled({ speed: '1', heat: '0' })
    expect(motorVoltage(lo)).toBe(0.5)
    expect(motorPower(lo)).toBeLessThan(motorPower(s))
  })
})

describe('the air and the heat', () => {
  it('air speed and mass flow are proportional to the fan speed, zero at rest', () => {
    expect(airSpeed(0)).toBe(0)
    expect(airSpeed(1000)).toBeCloseTo(airSpeed(500) * 2, 9)
    expect(massFlow(1000)).toBeCloseTo(massFlow(500) * 2, 9)
    expect(airSpeed(equilibriumOmega(1))).toBeGreaterThan(12)
    expect(airSpeed(equilibriumOmega(1))).toBeLessThan(16)
  })

  it('a blocked intake lets only a small share of the air through', () => {
    expect(airSpeed(1000, true)).toBeCloseTo(airSpeed(1000) * PHYS.blockedFlow, 9)
    // the fan is less loaded, so it speeds up a little
    expect(equilibriumOmega(1, true)).toBeGreaterThan(equilibriumOmega(1))
  })

  it('at steady state the heat in the coil goes to the air: Tout = Tin + P/(ṁ c) (minus the small housing leak)', () => {
    for (const [speed, heat] of [
      ['2', '2'],
      ['2', '1'],
      ['1', '2'],
      ['1', '1'],
    ]) {
      const s = settled({ speed, heat })
      const mdot = massFlow(s.omega)
      const ex = heatExchange(s.coilC, mdot)
      // energy balance on the coil: P = to air + leak
      expect(coilPower(s)).toBeCloseTo(ex.toAir + ex.leak, 0)
      // the air carries away toAir: Tout − Tin = toAir / (ṁ c)
      expect(s.outC - PHYS.ambientC).toBeCloseTo(ex.toAir / capacityRate(mdot), 3)
      const ideal = idealOutlet(coilPower(s), mdot)
      expect(s.outC).toBeLessThan(ideal)
      expect(s.outC).toBeGreaterThan(PHYS.ambientC + 0.9 * (ideal - PHYS.ambientC))
    }
  })

  it('high heat at full speed gives about 70 °C air and a dull red coil', () => {
    const s = settled({ speed: '2', heat: '2' })
    expect(s.outC).toBeGreaterThan(60)
    expect(s.outC).toBeLessThan(80)
    expect(s.coilC).toBeGreaterThan(400)
    expect(s.coilC).toBeLessThan(650)
    expect(s.tripped).toBe(false)
  })

  it('less air makes hotter air for the same power', () => {
    const hi = settled({ speed: '2', heat: '2' })
    const lo = settled({ speed: '1', heat: '2' })
    expect(lo.outC).toBeGreaterThan(hi.outC)
    expect(lo.coilC).toBeGreaterThan(hi.coilC)
    expect(lo.tripped).toBe(false)
  })

  it('warm heat is half the power of hot heat', () => {
    const w = settled({ speed: '2', heat: '1' })
    const h = settled({ speed: '2', heat: '2' })
    expect(coilPower(w)).toBe(coilPower(h) / 2)
    expect(w.outC - PHYS.ambientC).toBeCloseTo((h.outC - PHYS.ambientC) / 2, 0)
  })

  it('cool shot and cold setting give room-temperature air and a cold coil', () => {
    const c = settled({ speed: '2', heat: '0' })
    expect(c.outC).toBeCloseTo(PHYS.ambientC, 6)
    expect(c.coilC).toBeCloseTo(PHYS.ambientC, 6)
    const s = settled({ speed: '2', heat: '2' })
    s.cool = true
    expect(coilOn(s)).toBe(false)
    run(s, 40)
    expect(s.coilC).toBeLessThan(PHYS.ambientC + 20)
    expect(s.outC).toBeLessThan(PHYS.ambientC + 5)
  })

  it('the coil heats up over several seconds, not instantly, and stays above ambient while cooling', () => {
    const s = createState()
    s.speed = '2'
    s.heat = '2'
    run(s, 1)
    expect(s.coilC).toBeGreaterThan(80)
    expect(s.coilC).toBeLessThan(0.7 * settled({ speed: '2', heat: '2' }).coilC)
    s.speed = '0'
    run(s, 5)
    expect(s.coilC).toBeGreaterThan(PHYS.ambientC + 20)
  })

  it('the coil glows only when hot: 0 cold, monotonic, 1 at the top', () => {
    expect(glowOf(25)).toBe(0)
    expect(glowOf(MODEL.glowStartC)).toBe(0)
    let prev = 0
    for (let t = MODEL.glowStartC; t <= MODEL.glowFullC; t += 25) {
      expect(glowOf(t)).toBeGreaterThanOrEqual(prev)
      prev = glowOf(t)
    }
    expect(glowOf(MODEL.glowFullC)).toBe(1)
    expect(glowOf(2000)).toBe(1)
  })
})

describe('mains power', () => {
  it('total power is coil + motor and the current is P / 230 V', () => {
    const s = settled({ speed: '2', heat: '2' })
    expect(totalPower(s)).toBeCloseTo(coilPower(s) + motorPower(s), 9)
    expect(current(s)).toBeCloseTo(totalPower(s) / 230, 9)
    expect(current(s)).toBeGreaterThan(7)
    expect(current(s)).toBeLessThan(9)
  })

  it('nothing is drawn when switched off', () => {
    const s = settled({ speed: '0', heat: '2' })
    expect(totalPower(s)).toBe(0)
    expect(coilOn(s)).toBe(false)
  })
})

describe('the safety parts', () => {
  it('a blocked intake makes the thermostat cut the coil in and out again and again', () => {
    const s = settled({ speed: '2', heat: '2' })
    s.blocked = true
    let max = 0
    let trips = 0
    let was = s.tripped
    for (let t = 0; t < 120; t += 0.05) {
      advance(s, 0.05)
      max = Math.max(max, s.outC)
      if (s.tripped && !was) trips++
      was = s.tripped
    }
    expect(trips).toBeGreaterThanOrEqual(3)
    expect(max).toBeLessThan(200)
    expect(s.fuseBlown).toBe(false)
    expect(s.clicks).toBeGreaterThanOrEqual(6)
  })

  it('the thermostat has a hysteresis: it opens at the trip point and shuts below the reset point', () => {
    const s = settled({ speed: '2', heat: '2', blocked: true })
    let lastOpen = Infinity
    let lastClose = -Infinity
    let was = s.tripped
    for (let t = 0; t < 120; t += 0.05) {
      advance(s, 0.05)
      if (s.tripped && !was) lastOpen = s.sensorC
      if (!s.tripped && was) lastClose = s.sensorC
      was = s.tripped
    }
    expect(lastOpen).toBeGreaterThanOrEqual(PHYS.tripC - 1)
    expect(lastClose).toBeLessThanOrEqual(PHYS.resetC + 1)
    expect(PHYS.resetC).toBeLessThan(PHYS.tripC)
  })

  it('while the thermostat is open the coil gets no power but the fan keeps running', () => {
    const s = createState()
    s.speed = '2'
    s.heat = '2'
    s.blocked = true
    let seen = false
    for (let t = 0; t < 60 && !seen; t += 0.05) {
      advance(s, 0.05)
      seen = s.tripped
    }
    expect(seen).toBe(true)
    expect(coilPower(s)).toBe(0)
    expect(s.omega).toBeGreaterThan(500)
  })

  it('normal settings never trip the thermostat', () => {
    for (const speed of ['1', '2'])
      for (const heat of ['0', '1', '2']) {
        const s = createState()
        s.speed = speed
        s.heat = heat
        run(s, 200)
        expect(s.clicks, `${speed}/${heat}`).toBe(0)
      }
  })

  it('the thermal fuse melts for good if the air somehow gets too hot, and then everything is dead', () => {
    const s = settled({ speed: '2', heat: '2' })
    s.coilC = 6000 // a thermostat that failed to open would let it get this far
    run(s, 10)
    expect(s.fuseBlown).toBe(true)
    expect(totalPower(s)).toBe(0)
    run(s, 40)
    expect(s.omega).toBe(0)
    expect(s.fuseBlown).toBe(true)
    expect(motorVoltage(s)).toBe(0)
  })
})

describe('scene, flow and dad', () => {
  it('advance equals many small steps', () => {
    const a = createState()
    a.speed = '2'
    a.heat = '2'
    const b = { ...a }
    advance(a, 3)
    for (let i = 0; i < 60; i++) advance(b, 0.05)
    expect(a.omega).toBeCloseTo(b.omega, 3)
    expect(a.coilC).toBeCloseTo(b.coilC, 3)
  })

  it('setScene opens settled, from any previous state, and does not count its clicks', () => {
    const s = settled({ speed: '2', heat: '2', blocked: true })
    expect(s.omega).toBeGreaterThan(1000)
    setScene(s, { speed: '2', heat: '2', blocked: false, cool: false })
    expect(s.tripped).toBe(false)
    expect(s.clicks).toBe(0)
    expect(s.outC).toBeGreaterThan(60)
    expect(s.coilC).toBeGreaterThan(400)
  })

  it('flowSet follows the power and the spinning', () => {
    const s = createState()
    expect(flowSet(s).size).toBe(0)
    s.speed = '2'
    expect([...flowSet(s)].sort()).toEqual(['air', 'power', 'spin'])
    s.speed = '0'
    s.omega = 800
    expect([...flowSet(s)].sort()).toEqual(['air', 'spin'])
  })

  it('dad has a line for each situation', () => {
    const s = createState()
    expect(dadKey(s)).toBe('rest')
    setScene(s, { speed: '2', heat: '0' })
    expect(dadKey(s)).toBe('cold')
    setScene(s, { speed: '2', heat: '1' })
    expect(dadKey(s)).toBe('warm')
    setScene(s, { speed: '2', heat: '2' })
    expect(dadKey(s)).toBe('hot')
    setScene(s, { speed: '1', heat: '2' })
    expect(dadKey(s)).toBe('lowSpeed')
    s.cool = true
    expect(dadKey(s)).toBe('coolshot')
    s.cool = false
    setScene(s, { speed: '2', heat: '2', blocked: true })
    expect(['blocked', 'tripped']).toContain(dadKey(s))
    s.speed = '0'
    expect(dadKey(s)).toBe('afterglow')
    s.fuseBlown = true
    expect(dadKey(s)).toBe('blown')
  })
})
