import { describe, expect, it } from 'vitest'
import {
  ROD_AREA,
  NET_AREA,
  advance,
  baseFlowLpm,
  blowOff,
  bodyTravel,
  createState,
  damperForce,
  dampRates,
  dampingRatio,
  dadKey,
  energy,
  flowSet,
  gasFraction,
  gasPressure,
  naturalHz,
  pistonFlowLpm,
  restPose,
  roadHeight,
  setScene,
  valveOpen,
  wheelTravel,
  REST,
  type ShockState,
} from './model'
import { DAMPER, GAS, MODEL, PHYS, ROAD } from './spec'

/** a still car on a smooth road */
const still = (over: Partial<ShockState> = {}) => {
  const s = createState()
  setScene(s, { roadType: 'smooth' })
  Object.assign(s, over)
  return s
}

/** run for t seconds, calling f after every 10 ms */
const run = (s: ShockState, t: number, f?: (s: ShockState) => void) => {
  const n = Math.round(t / 0.01)
  for (let i = 0; i < n; i++) {
    advance(s, 0.01)
    f?.(s)
  }
}

describe('equilibrium', () => {
  it('a car at rest on a smooth road stays at rest', () => {
    const s = still()
    run(s, 5)
    expect(Math.abs(bodyTravel(s))).toBeLessThan(1e-4)
    expect(Math.abs(s.vy)).toBeLessThan(1e-3)
    expect(Math.abs(wheelTravel(s))).toBeLessThan(1e-4)
  })

  it('at rest the spring and the gas carry the body weight, the tyre the whole corner', () => {
    const s = still()
    run(s, 0.1)
    expect(s.fs + s.fg).toBeCloseTo(PHYS.bodyKg * PHYS.g, 0)
    expect(s.ft).toBeCloseTo((PHYS.bodyKg + PHYS.wheelKg) * PHYS.g, 0)
    expect(s.fd).toBeCloseTo(0, 5)
  })

  it('more preload lifts the body, less preload lowers it (the spring is compressed less at rest)', () => {
    const lo = restPose(0)
    const mid = restPose(0.04)
    const hi = restPose(0.08)
    expect(hi.y).toBeGreaterThan(mid.y)
    expect(mid.y).toBeGreaterThan(lo.y)
    // about 1:1, a little less because the gas pushes back
    expect(hi.y - mid.y).toBeGreaterThan(0.036)
    expect(hi.y - mid.y).toBeLessThan(0.04)
    expect(mid.c).toBeGreaterThan(0)
    expect(lo.c).toBeLessThan(PHYS.bumpStopC)
  })

  it('changing the preload while parked makes the body rise and settle at the new height', () => {
    const s = still()
    s.preload = 80
    run(s, 8)
    expect(Math.abs(bodyTravel(s))).toBeLessThan(1e-3)
    expect(s.y - REST.y).toBeGreaterThan(0.03)
  })
})

describe('damper force', () => {
  it('pushes the body up when compressing and pulls it down when extending', () => {
    for (const set of ['soft', 'medium', 'firm'] as const) {
      expect(damperForce(0.1, set)).toBeGreaterThan(0)
      expect(damperForce(-0.1, set)).toBeLessThan(0)
      expect(damperForce(0, set)).toBe(0)
    }
  })

  it('resists rebound harder than compression at the same speed', () => {
    for (const v of [0.05, 0.15, 0.3, 0.8])
      expect(-damperForce(-v, 'medium')).toBeGreaterThan(damperForce(v, 'medium'))
    const { cC, cR } = dampRates('medium')
    expect(cR / cC).toBeGreaterThan(2)
  })

  it('is linear below the blow-off speed and flatter above it, with no jump at the knee', () => {
    const { cC } = dampRates('medium')
    expect(damperForce(0.1, 'medium')).toBeCloseTo(cC * 0.1, 6)
    const k = DAMPER.kneeComp
    const eps = 1e-6
    expect(damperForce(k + eps, 'medium')).toBeCloseTo(damperForce(k - eps, 'medium'), 2)
    const slopeBelow = (damperForce(k - 0.01, 'medium') - damperForce(k - 0.02, 'medium')) / 0.01
    const slopeAbove = (damperForce(k + 0.11, 'medium') - damperForce(k + 0.1, 'medium')) / 0.01
    expect(slopeAbove / slopeBelow).toBeCloseTo(DAMPER.blowSlope, 4)
    // rebound has the same shape: continuous at its own knee, flatter above it
    const kr = DAMPER.kneeReb
    expect(-damperForce(-kr - 1e-6, 'medium')).toBeCloseTo(-damperForce(-kr + 1e-6, 'medium'), 2)
    expect(-damperForce(-2, 'medium')).toBeLessThan(2 * -damperForce(-kr, 'medium'))
  })

  it('firm is stiffer than medium, medium stiffer than soft', () => {
    for (const v of [0.1, 0.5]) {
      expect(damperForce(v, 'firm')).toBeGreaterThan(damperForce(v, 'medium'))
      expect(damperForce(v, 'medium')).toBeGreaterThan(damperForce(v, 'soft'))
    }
  })

  it('with the damper switched off there is no damper force at all', () => {
    const s = still({ damperOn: false })
    s.y += 0.03
    run(s, 2, (st) => expect(st.fd).toBe(0))
  })
})

describe('free oscillation (spring only)', () => {
  it('the body bounces at √(k_eff/m)', () => {
    const s = still({ damperOn: false })
    s.y += 0.01
    s.prevX = bodyTravel(s)
    // find upward zero crossings of the body travel
    const times: number[] = []
    let prev = bodyTravel(s)
    let t = 0
    for (let i = 0; i < 1500; i++) {
      advance(s, 0.01)
      t += 0.01
      const x = bodyTravel(s)
      if (prev < 0 && x >= 0) times.push(t)
      prev = x
    }
    expect(times.length).toBeGreaterThan(10)
    const period = (times[times.length - 1] - times[0]) / (times.length - 1)
    expect(1 / period).toBeGreaterThan(naturalHz() * 0.96)
    expect(1 / period).toBeLessThan(naturalHz() * 1.04)
  })

  it('without a damper the total energy stays constant', () => {
    const s = still({ damperOn: false })
    s.y += 0.015
    advance(s, 0.001)
    const e0 = energy(s)
    let worst = 0
    run(s, 10, (st) => (worst = Math.max(worst, Math.abs(energy(st) - e0))))
    const swing = 0.5 * PHYS.springK * 0.015 ** 2
    expect(worst).toBeLessThan(0.03 * swing)
  })

  it('without a damper the bounce does not die out (amplitude after 20 s still ≥ 90%)', () => {
    const s = still({ damperOn: false })
    s.y += 0.02
    let first = 0
    run(s, 2, (st) => (first = Math.max(first, Math.abs(bodyTravel(st)))))
    run(s, 16)
    let late = 0
    run(s, 2, (st) => (late = Math.max(late, Math.abs(bodyTravel(st)))))
    expect(late).toBeGreaterThan(0.9 * first)
  })
})

describe('damped oscillation', () => {
  it('energy only goes down, and the body stops within 3 s', () => {
    const s = still()
    s.y += 0.03
    advance(s, 0.001)
    let last = energy(s)
    let rises = 0
    run(s, 3, (st) => {
      const e = energy(st)
      if (e > last + 1e-3) rises++
      last = e
    })
    expect(rises).toBe(0)
    expect(Math.abs(bodyTravel(s))).toBeLessThan(0.0015)
  })

  it('the damper absorbs about what the body gave up', () => {
    const s = still()
    s.y += 0.03
    advance(s, 0.001)
    const e0 = energy(s)
    run(s, 6)
    const lost = e0 - energy(s)
    expect(s.eDamp).toBeGreaterThan(0.9 * lost)
    expect(s.eDamp).toBeLessThan(1.1 * lost)
  })

  it('the measured decay matches the damping ratio ζ for small swings', () => {
    const s = still()
    s.y += 0.008
    s.prevX = bodyTravel(s)
    // successive upward-going maxima of the body travel
    const peaks: number[] = []
    let prev = bodyTravel(s)
    let prev2 = prev
    run(s, 3, (st) => {
      const x = bodyTravel(st)
      if (prev > prev2 && prev >= x && prev > 0) peaks.push(prev)
      prev2 = prev
      prev = x
    })
    expect(peaks.length).toBeGreaterThanOrEqual(2)
    const delta = Math.log(peaks[0] / peaks[1])
    const zeta = delta / Math.sqrt(4 * Math.PI ** 2 + delta ** 2)
    const want = dampingRatio(s)
    expect(zeta).toBeGreaterThan(want * 0.8)
    expect(zeta).toBeLessThan(want * 1.2)
  })

  it('firm damps more than soft: fewer bounces after a kick', () => {
    const bounces = (setting: 'soft' | 'firm') => {
      const s = still({ setting })
      s.y += 0.03
      s.prevX = bodyTravel(s)
      run(s, 6)
      return s.osc
    }
    expect(bounces('firm')).toBeLessThanOrEqual(bounces('soft'))
    expect(dampingRatio({ damperOn: true, setting: 'firm' })).toBeGreaterThan(
      dampingRatio({ damperOn: true, setting: 'soft' }),
    )
    expect(dampingRatio({ damperOn: false, setting: 'firm' })).toBe(0)
  })
})

describe('road', () => {
  it('has the right profiles', () => {
    expect(roadHeight('smooth', 12)).toBe(0)
    const mid = ROAD.startM + ROAD.bump.w / 2
    expect(roadHeight('bump', mid)).toBeCloseTo(ROAD.bump.h, 9)
    expect(roadHeight('bump', ROAD.startM - 0.1)).toBe(0)
    expect(roadHeight('bump', ROAD.startM + ROAD.bump.w + 0.1)).toBe(0)
    expect(roadHeight('bump', mid + ROAD.period)).toBeCloseTo(ROAD.bump.h, 9)
    expect(roadHeight('pothole', ROAD.startM + ROAD.pothole.w / 2)).toBeCloseTo(-ROAD.pothole.d, 9)
    const q = ROAD.washboard.wavelength / 4
    expect(roadHeight('washboard', q)).toBeCloseTo(ROAD.washboard.amp, 9)
    expect(roadHeight('washboard', 3 * q)).toBeCloseTo(-ROAD.washboard.amp, 9)
  })

  it('the wheel climbs the bump and the body follows more gently', () => {
    const s = still({ roadType: 'bump', speedKmh: 25 })
    setScene(s, { roadType: 'bump', speedKmh: 25, lead: 1 })
    let wheel = 0
    let body = 0
    run(s, 2.5, (st) => {
      wheel = Math.max(wheel, wheelTravel(st))
      body = Math.max(body, bodyTravel(st))
    })
    expect(wheel).toBeGreaterThan(0.05)
    expect(wheel).toBeLessThan(ROAD.bump.h * 1.3)
    expect(body).toBeGreaterThan(0.005)
    expect(body).toBeLessThan(wheel)
  })

  it('a pothole makes the wheel drop and the body dips less than the wheel', () => {
    const s = still()
    setScene(s, { roadType: 'pothole', speedKmh: 25, lead: 1 })
    let wheel = 0
    let body = 0
    run(s, 2, (st) => {
      wheel = Math.min(wheel, wheelTravel(st))
      body = Math.min(body, bodyTravel(st))
    })
    expect(wheel).toBeLessThan(-0.04)
    expect(wheel).toBeGreaterThan(-ROAD.pothole.d * 1.4)
    expect(body).toBeLessThan(-0.005)
    expect(body).toBeGreaterThan(wheel)
  })

  it('driving a washboard near resonance shakes the car far more without a damper', () => {
    const swing = (damperOn: boolean) => {
      const s = createState()
      setScene(s, { roadType: 'washboard', speedKmh: 18, damperOn })
      let peak = 0
      run(s, 20)
      run(s, 5, (st) => (peak = Math.max(peak, Math.abs(bodyTravel(st)))))
      return peak
    }
    expect(swing(false)).toBeGreaterThan(3 * swing(true))
  })
})

describe('bump response: damper versus none', () => {
  const hit = (damperOn: boolean) => {
    const s = createState()
    setScene(s, { roadType: 'bump', speedKmh: 25, lead: 0.5, damperOn })
    let fCompMax = 0
    let fRebMax = 0
    run(s, 1.4, (st) => {
      fCompMax = Math.max(fCompMax, st.fd)
      fRebMax = Math.max(fRebMax, -st.fd)
    })
    const afterBump = s.osc
    run(s, 6.5)
    return { s, fCompMax, fRebMax, afterBump }
  }

  it('with a damper the body bounces a few times and stops', () => {
    const { s } = hit(true)
    expect(s.osc).toBeLessThanOrEqual(3)
    expect(Math.abs(bodyTravel(s))).toBeLessThan(0.003)
  })

  it('without a damper it is still bouncing many times later', () => {
    const { s } = hit(false)
    expect(s.osc).toBeGreaterThanOrEqual(8)
    expect(Math.abs(bodyTravel(s)) + Math.abs(s.vy)).toBeGreaterThan(0.001)
  })

  it('the rebound force is larger than the compression force', () => {
    const { fCompMax, fRebMax } = hit(true)
    expect(fCompMax).toBeGreaterThan(100)
    expect(fRebMax).toBeGreaterThan(fCompMax)
  })

  it('a hard hit opens the blow-off valve', () => {
    const s = createState()
    setScene(s, { roadType: 'bump', speedKmh: 60, lead: 0.5 })
    let blown = false
    run(s, 1.5, (st) => (blown ||= blowOff(st)))
    expect(blown).toBe(true)
    expect(blowOff(still({ damperOn: false }))).toBe(false)
  })
})

describe('valves, oil flow and gas', () => {
  it('compression opens the compression stack and rebound the rebound stack, never both', () => {
    expect(valveOpen(0.2, false, true)).toBeGreaterThan(0)
    expect(valveOpen(0.2, true, true)).toBe(0)
    expect(valveOpen(-0.2, true, true)).toBeGreaterThan(0)
    expect(valveOpen(-0.2, false, true)).toBe(0)
    expect(valveOpen(0, false, true)).toBe(0)
  })

  it('opens further the faster the oil moves, fully after blow-off', () => {
    let last = 0
    for (const v of [0.05, 0.15, 0.3, 0.6, 1.2]) {
      const o = valveOpen(v, false, true)
      expect(o).toBeGreaterThanOrEqual(last)
      last = o
    }
    expect(valveOpen(2, false, true)).toBeLessThanOrEqual(1)
    expect(valveOpen(-2, true, true)).toBeCloseTo(1, 9)
  })

  it('oil through the piston = net piston area × speed; the rod volume goes through the base valve', () => {
    const s = still()
    s.vc = 0.5
    expect(pistonFlowLpm(s)).toBeCloseTo(NET_AREA * 0.5 * 60000, 6)
    expect(baseFlowLpm(s)).toBeCloseTo(ROD_AREA * 0.5 * 60000, 6)
    // together they are the swept volume of the bore
    expect(pistonFlowLpm(s) + baseFlowLpm(s)).toBeCloseTo(
      Math.PI * DAMPER.boreR ** 2 * 0.5 * 60000,
      6,
    )
    s.vc = -0.5
    expect(pistonFlowLpm(s)).toBeCloseTo(NET_AREA * 0.5 * 60000, 6)
  })

  it('the gas is squeezed as the rod goes in (Boyle)', () => {
    expect(gasPressure(0)).toBeCloseTo(GAS.p0, 3)
    expect(gasPressure(0.1)).toBeGreaterThan(gasPressure(0.05))
    const c = 0.12
    expect(gasPressure(c) * (GAS.v0 - ROD_AREA * c)).toBeCloseTo(GAS.p0 * GAS.v0, 3)
    const s = still()
    expect(gasFraction(s)).toBeLessThan(1)
    expect(gasFraction(s)).toBeGreaterThan(0.5)
  })

  it('flow set: force on while the damper works, comp/reb by direction', () => {
    const s = still()
    expect(flowSet(s).size).toBe(0)
    s.vc = 0.4
    s.fd = 500
    expect([...flowSet(s)].sort()).toEqual(['comp', 'force'])
    s.vc = -0.4
    s.fd = -900
    expect([...flowSet(s)].sort()).toEqual(['force', 'reb'])
  })
})

describe('bounce counter', () => {
  it('counts the swings after a kick and starts over at the next bump', () => {
    const s = still({ damperOn: false })
    s.y += 0.02
    s.prevX = bodyTravel(s)
    run(s, 4)
    // about 1.2 Hz → 4–5 upward crossings in 4 s
    expect(s.osc).toBeGreaterThanOrEqual(4)
    expect(s.osc).toBeLessThanOrEqual(6)

    const t = createState()
    setScene(t, { roadType: 'bump', speedKmh: 25, lead: 1, damperOn: false })
    t.osc = 7
    run(t, 1.3)
    expect(t.osc).toBeLessThanOrEqual(1)
  })

  it('ignores tiny wobbles', () => {
    const s = still()
    s.y += 0.0008
    s.prevX = bodyTravel(s)
    run(s, 3)
    expect(s.osc).toBe(0)
  })
})

describe('scene helpers', () => {
  it('setScene puts the car at rest before the first bump, kickMm lifts the body', () => {
    const s = createState()
    setScene(s, { roadType: 'bump', speedKmh: 40, lead: 2, kickMm: 25, damperOn: false })
    expect(s.road).toBe(0)
    expect(s.damperOn).toBe(false)
    expect(bodyTravel(s)).toBeCloseTo(0.025, 6)
    expect(s.vy).toBe(0)
    const dist = (((ROAD.startM - s.s) % ROAD.period) + ROAD.period) % ROAD.period
    expect(dist / (40 / 3.6)).toBeCloseTo(2, 3)
  })

  it('advance in one go equals many small steps', () => {
    const a = still()
    const b = still()
    a.y += 0.02
    b.y += 0.02
    advance(a, 0.8)
    for (let i = 0; i < 80; i++) advance(b, 0.01)
    expect(a.y).toBeCloseTo(b.y, 6)
    expect(a.u).toBeCloseTo(b.u, 6)
  })

  it('holding a push presses the body down by about F/k and lets go with a bounce', () => {
    const s = still()
    s.push = true
    run(s, 4)
    expect(bodyTravel(s)).toBeLessThan(-0.04)
    expect(bodyTravel(s)).toBeGreaterThan(-0.07)
    s.push = false
    s.prevX = bodyTravel(s)
    let top = -1
    run(s, 2, (st) => (top = Math.max(top, bodyTravel(st))))
    expect(top).toBeGreaterThan(0)
  })

  it('dad has something to say for the main situations', () => {
    const s = still()
    expect(dadKey(s)).toBe('rest')
    s.push = true
    expect(dadKey(s)).toBe('push')
    s.push = false
    const u = still({ damperOn: false })
    expect(dadKey(u)).toBe('noDamperRest')
    u.y += 0.03
    expect(dadKey(u)).toBe('noDamper')
    const c = still()
    c.vc = 0.3
    c.fd = 420
    expect(dadKey(c)).toBe('compress')
    c.vc = -0.2
    c.fd = -640
    expect(dadKey(c)).toBe('rebound')
    c.vc = 0.6
    c.fd = 500
    expect(dadKey(c)).toBe('blowOff')
  })

  it('the speed range and defaults make sense', () => {
    expect(MODEL.speedMin).toBeLessThan(MODEL.speedDefault)
    expect(MODEL.speedDefault).toBeLessThan(MODEL.speedMax)
    expect(MODEL.preloadDefault).toBeGreaterThan(MODEL.preloadMin)
    expect(MODEL.preloadDefault).toBeLessThan(MODEL.preloadMax)
  })
})
