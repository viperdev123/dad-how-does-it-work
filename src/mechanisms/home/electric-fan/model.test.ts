import { describe, expect, it } from 'vitest'
import {
  GEAR_PHASE,
  PHASE_CENTER,
  SWING_MAX,
  advance,
  airSpeed,
  airflow,
  crankOmega,
  createState,
  dadKey,
  equilibriumOmega,
  flowSet,
  headRate,
  loadTorque,
  motorTorque,
  omegaOf,
  outAngle,
  pinionAngle,
  reduction,
  rpm,
  rpmOf,
  setScene,
  shaftPower,
  slipPct,
  stage1,
  stage2,
  step,
  swingAt,
  swingMaxDeg,
  swingPeriod,
  syncOmega,
  tapVoltage,
} from './model'
import { GEAR_R, MODEL, OSC, OUT_Z, PHYS, WHEEL_Z } from './spec'

const TAU = Math.PI * 2
const deg = (r: number) => (r * 180) / Math.PI

/** a fan that has settled at a speed, clutch as given */
const running = (level: string, oscillate = false) => {
  const s = createState()
  setScene(s, { level, oscillate })
  return s
}

describe('the motor', () => {
  it('settles at about 800, 1050 and 1300 rpm on taps 1, 2 and 3', () => {
    const want = [800, 1050, 1300]
    PHYS.taps.slice(1).forEach((v, i) => {
      const r = rpmOf(equilibriumOmega(v))
      expect(Math.abs(r - want[i]) / want[i]).toBeLessThan(0.02)
    })
    expect(equilibriumOmega(0)).toBe(0)
  })

  it('a lower coil tap gives less torque at the same speed and so a lower speed', () => {
    const w = omegaOf(600)
    expect(motorTorque(PHYS.taps[1], w)).toBeLessThan(motorTorque(PHYS.taps[2], w))
    expect(motorTorque(PHYS.taps[2], w)).toBeLessThan(motorTorque(PHYS.taps[3], w))
    expect(equilibriumOmega(PHYS.taps[1])).toBeLessThan(equilibriumOmega(PHYS.taps[2]))
    expect(equilibriumOmega(PHYS.taps[2])).toBeLessThan(equilibriumOmega(PHYS.taps[3]))
  })

  it('the rotor always runs below the speed of the magnetic field (slip), never at it', () => {
    expect(rpmOf(syncOmega)).toBeCloseTo(1500, 6)
    expect(motorTorque(1, syncOmega)).toBe(0)
    for (const v of PHYS.taps.slice(1)) {
      const w = equilibriumOmega(v)
      expect(w).toBeLessThan(syncOmega)
      expect(slipPct(w)).toBeGreaterThan(5)
    }
  })

  it('at the steady speed the coil torque equals the drag', () => {
    for (const v of PHYS.taps.slice(1)) {
      const w = equilibriumOmega(v)
      expect(motorTorque(v, w)).toBeCloseTo(loadTorque(w), 6)
    }
    // about 30 W reaches the air on high
    expect(shaftPower(equilibriumOmega(1))).toBeGreaterThan(20)
    expect(shaftPower(equilibriumOmega(1))).toBeLessThan(45)
  })
})

describe('spin-up and spin-down', () => {
  it('spins up to 95% of the steady speed in a couple of seconds, without overshoot', () => {
    const s = createState()
    s.level = '3'
    const target = equilibriumOmega(1)
    let t95 = -1
    for (let i = 0; i < 120 * 10; i++) {
      step(s, 1 / 120)
      expect(s.omega).toBeLessThanOrEqual(target * 1.001)
      if (t95 < 0 && s.omega >= 0.95 * target) t95 = i / 120
    }
    expect(t95).toBeGreaterThan(0.5)
    expect(t95).toBeLessThan(4)
  })

  it('coasts down slowly after the switch is turned off, and then stops for good', () => {
    const s = running('3')
    s.level = '0'
    const w0 = s.omega
    advance(s, 5)
    expect(s.omega).toBeLessThan(w0)
    expect(s.omega).toBeGreaterThan(0.4 * w0)
    advance(s, 60)
    expect(s.omega).toBe(0)
    advance(s, 5)
    expect(s.omega).toBe(0)
  })

  it('a bigger tap change takes longer than a small one, and the speed never goes negative', () => {
    const s = running('1')
    s.level = '3'
    let prev = s.omega
    for (let i = 0; i < 120 * 6; i++) {
      step(s, 1 / 120)
      expect(s.omega).toBeGreaterThanOrEqual(prev - 1e-9)
      prev = s.omega
    }
    s.level = '0'
    for (let i = 0; i < 120 * 60; i++) {
      step(s, 1 / 120)
      expect(s.omega).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('blades and air', () => {
  it('the air speed and the airflow are proportional to the rotor speed', () => {
    const w = omegaOf(1000)
    expect(airSpeed(2 * w)).toBeCloseTo(2 * airSpeed(w), 12)
    expect(airflow(2 * w)).toBeCloseTo(2 * airflow(w), 12)
    expect(airflow(0)).toBe(0)
  })

  it('moves a believable amount of air on high: about 7 m³/min at about 2 m/s', () => {
    const w = equilibriumOmega(1)
    expect(airflow(w)).toBeGreaterThan(5)
    expect(airflow(w)).toBeLessThan(10)
    expect(airSpeed(w)).toBeGreaterThan(1.2)
    expect(airSpeed(w)).toBeLessThan(3)
    expect(airflow(equilibriumOmega(0.35))).toBeLessThan(airflow(w) * 0.7)
  })
})

describe('the gear train', () => {
  it('worm 1 → 24 and 8 → 48 reduce the rotor speed 144 times', () => {
    expect(stage1).toBe(24)
    expect(stage2).toBe(6)
    expect(reduction).toBe(144)
    expect(crankOmega(omegaOf(1440))).toBeCloseTo(omegaOf(10), 9)
    expect(swingPeriod(omegaOf(1300))).toBeCloseTo((144 * 60) / 1300, 9)
    expect(swingPeriod(0)).toBe(Infinity)
  })

  it('a swing every 6 to 12 seconds across the three speeds', () => {
    for (const v of PHYS.taps.slice(1)) {
      const p = swingPeriod(equilibriumOmega(v))
      expect(p).toBeGreaterThan(6)
      expect(p).toBeLessThan(12)
    }
  })

  it('the wheel touches the worm and the pinion touches the output gear at their pitch circles', () => {
    expect(Math.abs(WHEEL_Z)).toBeCloseTo(GEAR_R.wheel + 0.1, 12)
    expect(OUT_Z - WHEEL_Z).toBeCloseTo(GEAR_R.pinion + GEAR_R.out, 12)
    expect(GEAR_R.out / GEAR_R.pinion).toBeCloseTo(PHYS.outputTeeth / PHYS.pinionTeeth, 12)
  })

  it('the pinion teeth stay in the output gear gaps for every crank angle', () => {
    const delta = Math.PI / 2
    const np = PHYS.pinionTeeth
    const ng = PHYS.outputTeeth
    expect(GEAR_PHASE.pinion0).toBeCloseTo(delta + Math.PI / 2, 12)
    for (let i = 0; i < 40; i++) {
      const phase = (i / 40) * TAU * 1.37
      const psiP = pinionAngle(phase)
      const psiG = outAngle(phase)
      for (let k = 0; k < np; k++) {
        const beta = -Math.PI / 2 - (TAU * k) / np + psiP
        let d = beta - delta
        d = Math.atan2(Math.sin(d), Math.cos(d))
        if (Math.abs(d) > Math.PI / np) continue
        // arc offset of this tooth along the contact tangent, and the gap that must meet it
        const want = delta + Math.PI - (d * GEAR_R.pinion) / GEAR_R.out
        let best = Infinity
        for (let j = 0; j < ng; j++) {
          const gap = -Math.PI / 2 - (TAU * j) / ng - Math.PI / ng + psiG
          const e = Math.atan2(Math.sin(gap - want), Math.cos(gap - want))
          best = Math.min(best, Math.abs(e))
        }
        expect(best).toBeLessThan(1e-9)
      }
    }
  })
})

describe('the crank and rod', () => {
  it('keeps the rod length for every crank angle', () => {
    for (let i = 0; i < 100; i++) {
      const phase = (i / 100) * TAU
      const th = swingAt(phase)
      const cx = OSC.cx + OSC.crankR * Math.cos(phase)
      const cz = OSC.cz + OSC.crankR * Math.sin(phase)
      const x = cx * Math.cos(th) + cz * Math.sin(th)
      const z = -cx * Math.sin(th) + cz * Math.cos(th)
      expect(Math.hypot(x - OSC.ax, z - OSC.az)).toBeCloseTo(OSC.rodLen, 9)
    }
  })

  it('swings the head about 42° either side of the front, evenly', () => {
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < 3600; i++) {
      const a = swingAt((i / 3600) * TAU)
      lo = Math.min(lo, a)
      hi = Math.max(hi, a)
    }
    expect(deg(hi)).toBeGreaterThan(38)
    expect(deg(hi)).toBeLessThan(46)
    expect(Math.abs(hi + lo)).toBeLessThan(0.01)
    expect(swingMaxDeg()).toBeCloseTo(deg(SWING_MAX), 9)
  })

  it('the head moves smoothly and the crank has no dead jump', () => {
    let prev = swingAt(0)
    for (let i = 1; i <= 3600; i++) {
      const a = swingAt((i / 3600) * TAU)
      expect(Math.abs(a - prev)).toBeLessThan(0.01)
      prev = a
    }
  })

  it('faces front at the start phase and turns right first', () => {
    expect(Math.abs(swingAt(PHASE_CENTER))).toBeLessThan(2e-3)
    expect(swingAt(PHASE_CENTER + 0.1)).toBeGreaterThan(swingAt(PHASE_CENTER))
  })

  it('one crank turn is one swing there and back: the head angle repeats after 144 rotor turns', () => {
    const s = running('3', true)
    const t0 = s.swing
    const period = swingPeriod(s.omega)
    advance(s, period)
    expect(s.swing).toBeCloseTo(t0, 2)
    advance(s, period / 4)
    expect(Math.abs(s.swing - t0)).toBeGreaterThan(0.3)
  })

  it('the head turns fastest at the front and slowest at the ends', () => {
    const s = running('3', true)
    expect(Math.abs(headRate(s))).toBeGreaterThan(0.3)
    s.phase = PHASE_CENTER
    const mid = Math.abs(headRate(s))
    let atEnd = Infinity
    for (let i = 0; i < 720; i++) {
      s.phase = (i / 720) * TAU
      if (Math.abs(swingAt(s.phase)) > 0.98 * SWING_MAX)
        atEnd = Math.min(atEnd, Math.abs(headRate(s)))
    }
    expect(atEnd).toBeLessThan(mid * 0.2)
  })
})

describe('the clutch', () => {
  it('with the knob up the gears do not drive the head, even while the blades spin', () => {
    const s = running('3', false)
    const p0 = s.phase
    advance(s, 20)
    expect(s.phase).toBe(p0)
    expect(s.swing).toBeCloseTo(swingAt(p0), 12)
    expect(s.omega).toBeGreaterThan(100)
  })

  it('pressing the knob down engages after a short travel, and the crank then turns at ω/144', () => {
    const s = running('3', false)
    s.oscillate = true
    step(s, 1 / 120)
    expect(s.clutch).toBeGreaterThan(0)
    expect(s.clutch).toBeLessThan(MODEL.clutchEngaged)
    expect(s.phase).toBe(PHASE_CENTER)
    advance(s, 1)
    expect(s.clutch).toBeGreaterThan(MODEL.clutchEngaged)
    const p = s.phase
    const w = s.omega
    advance(s, 2)
    expect((s.phase - p + TAU) % TAU).toBeCloseTo(((w / reduction) * 2) % TAU, 2)
  })

  it('no swing without power: a stopped rotor cannot turn the crank', () => {
    const s = running('0', true)
    advance(s, 10)
    expect(s.phase).toBe(PHASE_CENTER)
    expect(flowSet(s).has('osc')).toBe(false)
  })
})

describe('state helpers', () => {
  it('setScene jumps to a settled situation', () => {
    const s = createState()
    setScene(s, { level: '2', oscillate: true, tilt: 12 })
    expect(rpm(s)).toBeCloseTo(rpmOf(equilibriumOmega(PHYS.taps[2])), 9)
    expect(s.clutch).toBe(1)
    expect(s.tilt).toBe(12)
    setScene(s, { level: '0', oscillate: false, tilt: 99 })
    expect(s.omega).toBe(0)
    expect(s.tilt).toBe(MODEL.tiltMax)
    expect(tapVoltage(s)).toBe(0)
  })

  it('accepts a level written as a string and ignores junk', () => {
    const s = createState()
    s.level = '2'
    expect(tapVoltage(s)).toBe(PHYS.taps[2])
    s.level = 'x'
    expect(tapVoltage(s)).toBe(0)
  })

  it('advance equals many small steps', () => {
    const a = running('2', true)
    const b = running('2', true)
    a.level = b.level = '3'
    advance(a, 1)
    for (let i = 0; i < 120; i++) step(b, 1 / 120)
    expect(a.omega).toBeCloseTo(b.omega, 9)
    expect(a.phase).toBeCloseTo(b.phase, 9)
  })

  it('the blades turn on screen slower than the real speed so they do not strobe', () => {
    const s = running('3')
    const a0 = s.angle
    advance(s, 1)
    expect(s.angle - a0).toBeCloseTo(s.omega * MODEL.visualFactor, 6)
    expect(s.angle - a0).toBeLessThan(TAU * 1.5)
  })

  it('lights the power path only while the switch is on, and the spin while it coasts', () => {
    const off = createState()
    expect(flowSet(off).size).toBe(0)
    const on = running('2')
    expect([...flowSet(on)].sort()).toEqual(['air', 'power', 'spin'])
    expect([...flowSet(running('2', true))].sort()).toEqual(['air', 'osc', 'power', 'spin'])
    const coast = running('3')
    coast.level = '0'
    expect([...flowSet(coast)].sort()).toEqual(['air', 'spin'])
  })
})

describe("dad's line", () => {
  it('follows the situation', () => {
    const s = createState()
    expect(dadKey(s)).toBe('rest')
    s.level = '3'
    expect(dadKey(s)).toBe('spinup')
    const r = running('3')
    expect(dadKey(r)).toBe('run')
    r.tilt = 10
    expect(dadKey(r)).toBe('tilt')
    r.oscillate = true
    r.clutch = 1
    expect(dadKey(r)).toBe('swing')
    r.level = '0'
    expect(dadKey(r)).toBe('coast')
  })
})
